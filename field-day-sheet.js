/**
 * field-day-sheet.js — M10
 * Saad Field Day Sheet (printable, read-only).
 *
 * A one-page printed sheet for the field day, composed ONLY from the
 * derivations the app already runs for the Home surfaces — no list is
 * selected twice and no rule is re-invented here:
 *
 * - Pending installations: the Installation Tracker rows whose
 *   requestStatus (install-tracker.js) is 'Pending' — the exact set
 *   buildMorningBriefing (SISP-145) counts as pendingInstalls, in the
 *   requests' recorded order. Name/phone are the request's own recorded
 *   values; the mohalla comes from the linked customer record when the
 *   request names one.
 * - Open complaints: the rows buildComplaintSummary
 *   (complaint-register.js) counts as open — status 'Open' or
 *   'In Progress' (never 'Resolved') — in recorded order. The customer
 *   label is the register's own complaintCustomerLabel; mohalla/phone
 *   join from the customer record by customerId. Area-outage rows keep
 *   their zone as the location and carry no phone (there is no single
 *   customer to call).
 * - Waadas due today: buildMorningBriefing's waadas.entries verbatim —
 *   the SISP-145 derivation (promiseDate == today, customer not
 *   archived, outstanding balance > 0 per the core allocation engine,
 *   so a settled promise is already dead). Mohalla/phone join from the
 *   customer record by customerId.
 * - Expired vacation holds awaiting resume:
 *   buildExpiredVacationHoldQueue (pause-billing.js, SISP-186) verbatim
 *   — the same queue the Dashboard alert shows (vacationHoldState
 *   'expired', archived excluded, earliest auto-resume date first).
 *
 * The sheet is READ-ONLY: buildFieldDaySheet is a pure function of
 * (state, today, extras). It writes nothing, stores nothing and
 * mutates no state; the only side effect in this module is the print
 * window the owner explicitly opens from the Morning Briefing card.
 *
 * PHONE NUMBERS: the printed sheet shows each phone exactly as
 * recorded, because the paper never leaves the owner's hands — the
 * opposite of the SISP-145 WhatsApp copy text, which never carries a
 * number. This module deliberately has NO WhatsApp/text variant.
 */

import { buildMorningBriefing, morningBriefingDateStr } from './morning-briefing.js';
import { AREA_OUTAGE_CUSTOMER_ID, complaintCustomerLabel, loadComplaints } from './complaint-register.js';
import { loadInstallRequests, requestNameLabel, requestStatus } from './install-tracker.js';
import { buildExpiredVacationHoldQueue } from './pause-billing.js';
import { escapeHtml } from './owner-khata.js';
import { formatPKR } from './core.js';
import { displayCustomerName } from './urdu-names.js';
import { t } from './nav-language.js';

function text(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function strictDateText(value) {
  const t = text(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? t : '';
}

// Placeholder text is not a phone, mohalla, or name: a request phone
// of 'N/A' must fall back to the linked customer's real number, not
// print on the sheet as if it were callable. Canonical keys fold
// case, tatweel, and digit scripts for matching only.
const PLACEHOLDERS = new Set(['', '-', '--', '\u2014', 'n/a', 'na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'not set', 'not-set', '?', '.']);
function canonKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u0640]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
function cleanField(value) { const v = text(value); return PLACEHOLDERS.has(canonKey(v).replace(/\.+$/, '')) ? '' : v; }
// Customer join key: ' 01 ', '001', and 1 are the same customer;
// alpha ids fold case/tatweel. Display ids are never rewritten.
function joinKey(value) {
  const key = canonKey(value);
  return /^\d+$/.test(key) ? (key.replace(/^0+(?=\d)/, '')) : key;
}
function safeRow(row, fields) {
  try { for (const f of fields) void row[f]; return true; } catch { return false; }
}

function customerIndex(customers) {
  const byId = new Map();
  for (const customer of Array.isArray(customers) ? customers : []) {
    try {
      if (customer && customer.id != null && joinKey(customer.id) && !byId.has(joinKey(customer.id))) byId.set(joinKey(customer.id), customer);
    } catch { /* one damaged customer row never drops the sheet */ }
  }
  return byId;
}

function contactFields(customer) {
  try {
    return {
      nameUrdu: cleanField(customer?.nameUrdu),
      mohalla: cleanField(customer?.mohalla),
      phone: cleanField(customer?.phone)
    };
  } catch { return { nameUrdu: '', mohalla: '', phone: '' }; }
}

function dedupeById(rows, key) {
  const seen = new Set();
  return rows.filter((row) => {
    const id = row[key];
    if (id == null || id === '') return true;
    const k = canonKey(id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Pure: builds the field day sheet for `today` (Date | 'YYYY-MM-DD',
 * PKT — the Morning Briefing's own date rule). `extras` carries the
 * side stores exactly as the host loads them for the briefing:
 * { complaints, installRequests, settlements, backupRecord, now }.
 * Never mutates its inputs.
 */
export function buildFieldDaySheet(state = {}, today = new Date(), extras = {}) {
  const safeState = state && typeof state === 'object' ? state : {};
  const rawCustomers = Array.isArray(safeState.customers) ? safeState.customers : [];
  // A row whose fields throw on read is skipped locally; the stored
  // state itself is never touched.
  const customers = rawCustomers.filter((c) => c && typeof c === 'object' && safeRow(c, ['id', 'archived', 'bills', 'name', 'mohalla', 'phone']));
  const byId = customerIndex(customers);
  const dateStr = morningBriefingDateStr(today);

  // --- 1. Pending installations (install-tracker status rule) --------------
  const installRequests = (Array.isArray(extras?.installRequests) ? extras.installRequests : [])
    .filter((r) => r && typeof r === 'object' && safeRow(r, ['id', 'customerId', 'phone', 'requestDate', 'installDate', 'status']));
  const installs = dedupeById(installRequests
    .filter((request) => requestStatus(request) === 'Pending')
    .flatMap((request) => {
      try {
        const linked = request.customerId != null ? byId.get(joinKey(request.customerId)) : undefined;
        return [{
          requestId: request.id ?? null,
          customerId: request.customerId ?? null,
          customerNumber: request.customerNumber ?? linked?.customerNumber ?? null,
          name: cleanField(requestNameLabel(request)),
          nameUrdu: cleanField(linked?.nameUrdu),
          mohalla: cleanField(linked?.mohalla),
          phone: cleanField(request.phone) || cleanField(linked?.phone),
          requestDate: strictDateText(request.requestDate)
        }];
      } catch { return []; }
    }), 'requestId');

  // --- 2. Open complaints (buildComplaintSummary's open set) ---------------
  const complaintRows = (Array.isArray(extras?.complaints) ? extras.complaints : [])
    .filter((c) => c && typeof c === 'object' && safeRow(c, ['id', 'customerId', 'status', 'zone', 'issueCategory', 'reportedAt']));
  // Status shapes the operator actually types ('in-progress',
  // 'open.', Urdu open/in-progress) are the same open set the
  // register counts; an area-outage id with space/case/tatweel
  // variance is still an outage, never a customer to phone.
  const complaintStatus = (value) => {
    const key = canonKey(value).replace(/[-_]+/g, ' ').replace(/\.+$/, '').trim();
    if (key === 'open' || key === '\u06a9\u06be\u0644\u06cc' || key === '\u06a9\u06be\u0644\u0627') return 'Open';
    if (key === 'in progress' || key === '\u062c\u0627\u0631\u06cc') return 'In Progress';
    return '';
  };
  const complaints = dedupeById(complaintRows
    .filter((complaint) => complaintStatus(complaint.status))
    .flatMap((complaint) => {
      try {
        const isAreaOutage = canonKey(complaint.customerId).replace(/[\s-]+/g, '_') === canonKey(AREA_OUTAGE_CUSTOMER_ID);
        const customer = !isAreaOutage && complaint.customerId != null ? byId.get(joinKey(complaint.customerId)) : undefined;
        return [{
          complaintId: complaint.id ?? null,
          customerId: complaint.customerId ?? null,
          name: cleanField(complaintCustomerLabel(complaint)),
          nameUrdu: cleanField(customer?.nameUrdu),
          isAreaOutage,
          mohalla: isAreaOutage ? cleanField(complaint.zone) : cleanField(customer?.mohalla),
          phone: isAreaOutage ? '' : cleanField(customer?.phone),
          status: complaintStatus(complaint.status),
          issueCategory: cleanField(complaint.issueCategory),
          reportedAt: text(complaint.reportedAt)
        }];
      } catch { return []; }
    }), 'complaintId');

  // --- 3. Waadas due today (the Morning Briefing's own entries) ------------
  const briefing = buildMorningBriefing({ ...safeState, customers }, today, { ...extras, complaints: complaintRows, installRequests });
  const waadas = briefing.waadas.entries.map((entry) => {
    const customer = entry.customerId != null ? byId.get(joinKey(entry.customerId)) : undefined;
    return {
      customerId: entry.customerId,
      customerNumber: entry.customerNumber ?? null,
      name: cleanField(entry.name),
      ...contactFields(customer),
      promiseAmount: entry.promiseAmount ?? null
    };
  });

  // --- 4. Expired vacation holds (the SISP-186 queue, verbatim) ------------
  const holds = buildExpiredVacationHoldQueue(customers, dateStr).map((row) => ({
    customerId: row.id,
    customerNumber: row.customerNumber ?? null,
    name: cleanField(row.name),
    ...contactFields(row.customer),
    pauseStartDate: row.pauseStartDate,
    autoResumeDate: row.autoResumeDate
  }));

  return {
    dateStr,
    installs,
    complaints,
    waadas,
    holds,
    counts: {
      installs: installs.length,
      complaints: complaints.length,
      waadas: waadas.length,
      holds: holds.length,
      total: installs.length + complaints.length + waadas.length + holds.length
    }
  };
}

function sectionRows(rows, detailOf) {
  return rows.map((row) => `<tr><td>${escapeHtml(text(row.displayName) || '—')}</td><td>${escapeHtml(text(row.mohalla) || '—')}</td><td>${escapeHtml(text(row.phone) || '—')}</td><td>${escapeHtml(detailOf(row))}</td></tr>`).join('');
}

function safeRows(value) {
  return (Array.isArray(value) ? value : []).filter((row) => row && typeof row === 'object'
    && safeRow(row, ['name', 'nameUrdu', 'mohalla', 'phone', 'requestDate', 'issueCategory', 'status', 'promiseAmount', 'autoResumeDate']));
}

/** Standalone single-page printable field sheet HTML. Pure. */
export function buildFieldDaySheetPrintHtml(sheet, { lang = null } = {}) {
  if (!sheet || typeof sheet !== 'object') {
    return '<!doctype html><html><body><p>No field day sheet.</p></body></html>';
  }
  const L = (key, params) => t(key, lang, params);
  const withDisplayName = (row) => ({ ...row, name: text(row.name), nameUrdu: text(row.nameUrdu), displayName: text(displayCustomerName({ ...row, name: text(row.name), nameUrdu: text(row.nameUrdu) }, lang)) });
  const sections = [
    {
      title: L('fds_installs'), rows: safeRows(sheet.installs).map(withDisplayName),
      detail: (row) => (strictDateText(row.requestDate) ? L('fds_requested_on', { date: strictDateText(row.requestDate) }) : '—')
    },
    {
      title: L('fds_complaints'), rows: safeRows(sheet.complaints).map(withDisplayName),
      detail: (row) => [text(row.issueCategory), text(row.status)].filter(Boolean).join(' · ') || '—'
    },
    {
      title: L('fds_waadas'), rows: safeRows(sheet.waadas).map(withDisplayName),
      detail: (row) => (typeof row.promiseAmount === 'number' && Number.isFinite(row.promiseAmount) && row.promiseAmount >= 0 ? formatPKR(row.promiseAmount) : '—')
    },
    {
      title: L('fds_holds'), rows: safeRows(sheet.holds).map(withDisplayName),
      detail: (row) => (strictDateText(row.autoResumeDate) ? L('fds_resume_was', { date: strictDateText(row.autoResumeDate) }) : '—')
    }
  ];
  const sectionsHtml = sections.map((section) => `
  <h2>${escapeHtml(section.title)} (${escapeHtml(String(section.rows.length))})</h2>
  ${section.rows.length
    ? `<table><tr><th>${escapeHtml(L('fds_col_name'))}</th><th>${escapeHtml(L('fds_col_mohalla'))}</th><th>${escapeHtml(L('fds_col_phone'))}</th><th>${escapeHtml(L('fds_col_detail'))}</th></tr>${sectionRows(section.rows, section.detail)}</table>`
    : `<p>${escapeHtml(L('fds_none'))}</p>`}`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(L('fds_title'))} — ${escapeHtml(strictDateText(sheet.dateStr))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:16px auto;padding:0 12px;font-size:13px}
    h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:4px;border-bottom:1px solid #eee;vertical-align:top}
    .foot{color:#555;font-size:11px;margin-top:20px}
  </style></head><body>
  <h1>🗓️ ${escapeHtml(L('fds_title'))}</h1>
  <p><strong>Shahdara ISP</strong> · ${escapeHtml(strictDateText(sheet.dateStr))}</p>
  ${sectionsHtml}
  <p class="foot">${escapeHtml(L('fds_foot'))}</p>
  </body></html>`;
}

/**
 * Print-button controller for the Field Day Sheet. The entry button
 * lives on the Home Morning Briefing card (index.html); a tap builds
 * the sheet from the same side-store loaders the briefing itself
 * uses (app.js getBriefingExtras) and opens the print window —
 * following the Owner Month Report controller pattern. Returns
 * { print, buildSheet } or null when the button is absent (e.g.
 * unit-test DOM).
 */
export function setupFieldDaySheet(getState, { onToast } = {}) {
  const btn = typeof document !== 'undefined' ? document.getElementById('fieldDaySheetBtn') : null;
  if (!btn) return null;

  function buildSheet() {
    return buildFieldDaySheet(getState(), new Date(), {
      complaints: loadComplaints(),
      installRequests: loadInstallRequests()
    });
  }

  function print() {
    const html = buildFieldDaySheetPrintHtml(buildSheet());
    const printWindow = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (!printWindow) {
      if (onToast) onToast(t('fds_popup_blocked'));
      return null;
    }
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    return html;
  }

  btn.addEventListener('click', print);
  return { print, buildSheet };
}
