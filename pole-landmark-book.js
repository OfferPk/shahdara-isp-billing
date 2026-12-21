/**
 * pole-landmark-book.js — SISP-32: Street Pole, Landmark & Fiber Drop Wire
 * Color Directory.
 *
 * Problem (spec): a lineman needs an offline directory of which pole or
 * landmark carries which customer's fiber drop and media converter box, so
 * any new lineman can locate the box in 30 seconds.
 *
 * What it is:
 * - Three OPTIONAL fields on the customer record (core.js): poleNumber
 *   (e.g. "Pole #14 near Masjid Bilal"), boxLocationNote (e.g. "2nd Floor
 *   White Gate") and dropWireCoreColor (e.g. "Blue/Orange"). They are
 *   edited on the customer profile form and shown on the profile view.
 *   Older records without them read back as empty — nothing is seeded,
 *   nothing is guessed, and no existing field is touched.
 * - A Zone Lineman Cheat-Sheet: one dashboard card + modal that lists
 *   customers grouped by Zone, sorted by pole/landmark, with Customer
 *   Name, Phone, Upstream House, Pole/Landmark and Media Converter
 *   status — plus a 1-click TXT export (download) and a copy button.
 *
 * Deliberate decisions, stated so a later reader does not have to guess:
 * - "Upstream House" is the SISP-7 feeder link: the name of the customer
 *   in upstreamCustomerId, or "Direct feed" when there is none (the same
 *   wording the profile feeder select uses). It is derived live, never
 *   stored twice.
 * - "Media Converter status" is the SISP-19 custody ownership label
 *   (ISP Owned — Returnable / Customer Purchased / Not recorded) plus a
 *   "Recovered <date>" suffix when the converter was marked recovered.
 * - The cheat-sheet lists NON-ARCHIVED customers only (archived = the
 *   app's disconnect action; the field list is for live drops). The modal
 *   says so in its intro line.
 * - "Zone" is the customer's saved zone field. Blank zones group under
 *   "Zone not recorded". Within a zone, rows sort by pole/landmark
 *   (blank landmarks last), then by name — so a lineman walks the
 *   street in pole order.
 * - No new store, no new backup section: the three fields live on the
 *   customer record, so they travel with the existing validated JSON
 *   backup (explicitly listed in core.js validation + merge, like the
 *   SISP-19 custody fields).
 *
 * Pure functions only, except setupPoleLandmarkModal (DOM wiring, null
 * when the dialog is absent so Node tests can import this module). The
 * only import is custodyOwnershipLabel from hardware-custody.js, which is
 * itself pure and import-free. Tests use synthetic data only.
 */

import { custodyOwnershipLabel } from './hardware-custody.js';

export const ZONE_NOT_RECORDED = 'Zone not recorded';

const PLACEHOLDERS = new Set([
  'unknown', 'n/a', 'na', 'none', 'null', 'undefined', 'not recorded',
  'not set', 'tbd', '-', '--', '---', '?', '.',
  // Compound spellings of the same placeholder: "(unknown)",
  // "unknown job", "N/A.", "not-set" are still no value at all.
  'unknown job', 'unknown worker', 'unknown zone', 'unknown pole',
  'unknown customer', 'unknown name', 'n a', 'not available',
  'missing',
]);

function placeholderKey(clean) {
  return clean.toLowerCase()
    .replace(/[\u0640]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/^[([{'"]+|[)\]}.,!?;:'"]+$/g, '')
    .replace(/\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlaceholder(clean) {
  return PLACEHOLDERS.has(clean.toLowerCase()) ||
    PLACEHOLDERS.has(placeholderKey(clean));
}

// Urdu/Arabic-Indic/fullwidth digits and fullwidth letters fold to
// plain ASCII; invisible and bidi controls are stripped and every
// run of whitespace (newlines included) collapses to one space, so
// a stored field can never forge an extra cheat-sheet line.
function foldText(value) {
  return value
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u200b\u200e\u200f\u202a-\u202e\u2060\ufeff\u00ad]/g, '');
}

function cleanText(value) {
  return typeof value === 'string' ? foldText(value).replace(/\s+/g, ' ').trim() : '';
}

// A real field value: not blank, not a placeholder word, and with at
// least one letter or digit once invisible characters are gone.
// "unknown" as a pole note is not a mapped pole.
function realText(value) {
  const clean = cleanText(value);
  if (!clean || isPlaceholder(clean)) return '';
  return /[\p{L}\p{N}]/u.test(clean) ? clean : '';
}

function flagOn(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const clean = foldText(value).trim().toLowerCase().replace(/\.+$/, '').trim();
  // Written "1"/Urdu haan count; written "false"/"no"/"0" never do.
  return ['true', 'yes', '1', 'ہاں'].includes(clean);
}

// Archived/deleted in any stored shape (boolean, 'true', 1, 'yes')
// is off the live field list.
function isOffList(customer) {
  if (!customer || typeof customer !== 'object') return true;
  try {
    return flagOn(customer.archived) || flagOn(customer.deleted);
  } catch { return true; }
}

function idKey(value) {
  // Canonical id for matching only: 1, "001", "C1" and " c1 " are
  // the same house; a placeholder id matches nobody.
  const clean = (typeof value === 'number' && Number.isFinite(value)
    ? String(value) : cleanText(value)).toLowerCase();
  if (!clean || isPlaceholder(clean)) return '';
  return /^\d+$/.test(clean) ? String(Number(clean)) : clean;
}

// Live customers only, each id once (first copy wins): a duplicated
// record must not walk the lineman to the same house twice or
// inflate the mapped count.
function liveCustomers(customers) {
  const list = Array.isArray(customers) ? customers : [];
  const seen = new Set();
  const out = [];
  for (const customer of list) {
    if (isOffList(customer)) continue;
    let key;
    try { key = idKey(customer.id); } catch { continue; }
    // A record whose fields throw on read drops alone; the rest
    // of the street still lists.
    try {
      void customer.name; void customer.zone; void customer.phone;
      void customer.poleNumber; void customer.boxLocationNote;
      void customer.dropWireCoreColor; void customer.upstreamCustomerId;
      void customer.customerNumber; void customer.alternatePhone;
    } catch { continue; }
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(customer);
  }
  return out;
}

function strictCustomerNumber(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : '';
  }
  const clean = cleanText(value);
  if (!/^\d+$/.test(clean)) return '';
  const num = Number(clean);
  return Number.isSafeInteger(num) && num > 0 ? num : '';
}

function cleanPhone(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return realText(value);
}

function cleanName(value) {
  return realText(value) || 'Unknown';
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function strictDate(value) {
  const raw = cleanText(value);
  // Slash spelling YYYY/MM/DD is the same date, shown dashed.
  const slash = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(raw);
  const clean = slash ? `${slash[1]}-${slash[2]}-${slash[3]}` : raw;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) limit = 29;
  return day <= limit ? clean : '';
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The three SISP-32 fields, trimmed, defaulting to '' on old records. */
export function normalizePoleFields(customer) {
  const source = customer && typeof customer === 'object' ? customer : {};
  return {
    poleNumber: realText(source.poleNumber),
    boxLocationNote: realText(source.boxLocationNote),
    dropWireCoreColor: realText(source.dropWireCoreColor)
  };
}

/** "Pole #14 near Masjid Bilal" or "Not recorded" for an empty record. */
export function poleLandmarkDisplay(customer) {
  const fields = normalizePoleFields(customer);
  if (fields.poleNumber) return fields.poleNumber;
  if (fields.boxLocationNote) return fields.boxLocationNote;
  return 'Not recorded';
}

/** SISP-19 ownership label + recovery suffix for the media converter. */
export function converterStatus(customer) {
  const source = customer && typeof customer === 'object' ? customer : {};
  const label = custodyOwnershipLabel(source.mediaConverterOwnership);
  const recoveredRaw = source.hardwareRecovered && typeof source.hardwareRecovered === 'object'
    ? source.hardwareRecovered.mediaConverter
    : null;
  // Only a real calendar date earns the suffix; garbage or a boolean
  // flag never prints as "Recovered garbage".
  const recovered = strictDate(recoveredRaw);
  return recovered ? `${label} · Recovered ${recovered}` : label;
}

/** SISP-7 feeder link resolved to a house name, or "Direct feed". */
export function upstreamHouseName(customers, customer) {
  const upstreamId = customer && typeof customer === 'object' ? idKey(customer.upstreamCustomerId) : '';
  if (!upstreamId) return 'Direct feed';
  // A house cannot feed itself, and an archived/deleted or
  // placeholder-named upstream is no feeder house at all.
  if (customer && idKey(customer.id) === upstreamId) return 'Direct feed';
  const upstream = liveCustomers(customers).find((c) => idKey(c.id) === upstreamId);
  const name = upstream ? realText(upstream.name) : '';
  return name || 'Direct feed';
}

export function zoneLabel(customer) {
  const zone = customer && typeof customer === 'object' ? realText(customer.zone) : '';
  return zone || ZONE_NOT_RECORDED;
}

function zoneKey(zone) {
  return cleanText(zone).toLowerCase();
}

function comparePoleThenName(a, b) {
  const poleA = a.poleNumber;
  const poleB = b.poleNumber;
  if (poleA && !poleB) return -1;
  if (!poleA && poleB) return 1;
  if (poleA && poleB) {
    // Numeric-aware: "Pole #9" walks before "Pole #14" (plain string
    // order would put #14 first, which is wrong on a street).
    const byPole = poleA.localeCompare(poleB, undefined, { numeric: true, sensitivity: 'accent' });
    if (byPole !== 0) return byPole;
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'accent' });
}

/**
 * Build the cheat-sheet: [{ zone, rows }]. Rows carry exactly the spec
 * columns. Archived customers are excluded. zoneFilter 'all' keeps every
 * group; otherwise only the matching zone group is returned (including
 * ZONE_NOT_RECORDED). Groups sort alphabetically with ZONE_NOT_RECORDED
 * last; rows sort by pole/landmark, then name.
 */
export function buildCheatSheet(customers, zoneFilter = 'all') {
  const list = liveCustomers(customers);
  let wanted = typeof zoneFilter === 'string' ? zoneKey(zoneFilter) : '';
  wanted = wanted.replace(/\.+$/, '').trim();
  // "ALL." and a placeholder filter both mean every zone.
  if (wanted === 'all' || (wanted && isPlaceholder(wanted))) wanted = '';
  const byZone = new Map();
  for (const customer of list) {
    const zone = zoneLabel(customer);
    // Zone spelling variants (case, double spaces, fullwidth) are
    // one zone on the street, and the filter matches the same way.
    if (wanted && zoneKey(zone) !== wanted) continue;
    const fields = normalizePoleFields(customer);
    const row = {
      customerId: customer.id,
      customerNumber: strictCustomerNumber(customer.customerNumber),
      name: cleanName(customer.name),
      phone: cleanPhone(customer.phone) || cleanPhone(customer.alternatePhone) || 'Not set',
      upstreamHouse: upstreamHouseName(list, customer),
      poleNumber: fields.poleNumber,
      boxLocationNote: fields.boxLocationNote,
      poleLandmark: fields.poleNumber || fields.boxLocationNote || 'Not recorded',
      dropWireCoreColor: fields.dropWireCoreColor || 'Not recorded',
      converterStatus: converterStatus(customer)
    };
    const key = zoneKey(zone);
    if (!byZone.has(key)) byZone.set(key, { zone, rows: [] });
    byZone.get(key).rows.push(row);
  }
  const groups = [...byZone.values()].map(({ zone, rows }) => ({
    zone,
    rows: rows.sort(comparePoleThenName)
  }));
  groups.sort((a, b) => {
    if (a.zone === ZONE_NOT_RECORDED) return 1;
    if (b.zone === ZONE_NOT_RECORDED) return -1;
    return a.zone.localeCompare(b.zone, undefined, { sensitivity: 'accent' });
  });
  return groups;
}

/** Sorted zone names present on non-archived customers (for the filter). */
export function cheatSheetZones(customers) {
  const zones = new Map();
  for (const customer of liveCustomers(customers)) {
    const zone = realText(customer.zone);
    if (zone && !zones.has(zoneKey(zone))) zones.set(zoneKey(zone), zone);
  }
  return [...zones.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'accent' }));
}

/** Dashboard card numbers: live customers vs poles actually mapped. */
export function poleDirectorySummary(customers) {
  const live = liveCustomers(customers);
  const mapped = live.filter((c) => {
    const fields = normalizePoleFields(c);
    return fields.poleNumber !== '' || fields.boxLocationNote !== '';
  }).length;
  return { totalCustomers: live.length, mappedCount: mapped };
}

/** Plain-text export: one block per zone, one line per customer. */
export function cheatSheetText(groups) {
  const lines = ['Shahdara ISP — Zone Lineman Cheat-Sheet', ''];
  if (!Array.isArray(groups) || groups.length === 0) {
    lines.push('No customers in this zone.');
    return lines.join('\n');
  }
  for (const group of groups) {
    if (!group || typeof group !== 'object') continue;
    const rows = (Array.isArray(group.rows) ? group.rows : [])
      .filter((row) => row && typeof row === 'object');
    lines.push(`Zone: ${cleanText(group.zone) || ZONE_NOT_RECORDED}`);
    if (rows.length === 0) {
      lines.push('  (none)');
    } else {
      rows.forEach((row, index) => {
        const number = strictCustomerNumber(row.customerNumber);
        const namePart = number ? `${cleanName(row.name)} (#${number})` : cleanName(row.name);
        lines.push(`${index + 1}. ${namePart} — Phone: ${cleanPhone(row.phone) || 'Not set'} — Upstream house: ${realText(row.upstreamHouse) || 'Direct feed'} — Pole/Landmark: ${realText(row.poleLandmark) || 'Not recorded'} — Box: ${realText(row.boxLocationNote) || 'Not recorded'} — Drop color: ${realText(row.dropWireCoreColor) || 'Not recorded'} — Converter: ${cleanText(row.converterStatus) || 'Not recorded'}`);
      });
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Dashboard modal wiring, mirroring setupMonthlyComplaintReportModal. The
 * dialog uses the shared .billing-modal styling (theme tokens, dark-mode
 * safe) and renders customers as labeled cards — never a wide table, so
 * nothing overflows at ≤480px. Returns { open, refresh } or null when the
 * dialog is absent (Node tests).
 */
export function setupPoleLandmarkModal(getState, { onToast } = {}) {
  const dialog = typeof document !== 'undefined' ? document.getElementById('poleLandmarkModal') : null;
  if (!dialog) return null;
  const $ = (id) => dialog.querySelector(`#${id}`);
  const closeBtn = $('poleCheatCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());

  const render = () => {
    const state = getState();
    const customers = state && Array.isArray(state.customers) ? state.customers : [];
    const zoneSelect = $('poleCheatZoneSelect');
    const zoneFilter = zoneSelect ? zoneSelect.value : 'all';
    const groups = buildCheatSheet(customers, zoneFilter);
    const summary = poleDirectorySummary(customers);
    const summaryEl = $('poleCheatSummaryLine');
    if (summaryEl) {
      summaryEl.textContent = `${summary.mappedCount} of ${summary.totalCustomers} customers have a pole or box note recorded. Archived customers are not listed.`;
    }
    const listEl = $('poleCheatList');
    if (listEl) {
      if (groups.length === 0) {
        listEl.innerHTML = '<p>No customers in this zone.</p>';
      } else {
        listEl.innerHTML = groups.map((group) => `<h3>Zone: ${escapeHtml(group.zone)}</h3>${group.rows.map((row) => `<article><p><strong>${escapeHtml(row.name)}${row.customerNumber ? ` (#${escapeHtml(String(row.customerNumber))})` : ''}</strong></p><p>Phone: ${escapeHtml(row.phone)}</p><p>Upstream house: ${escapeHtml(row.upstreamHouse)}</p><p>Pole / landmark: ${escapeHtml(row.poleLandmark)}</p><p>Box location: ${escapeHtml(row.boxLocationNote || 'Not recorded')}</p><p>Drop wire color: ${escapeHtml(row.dropWireCoreColor)}</p><p>Media converter: ${escapeHtml(row.converterStatus)}</p></article>`).join('')}`).join('');
      }
    }
    const copyBtn = $('poleCheatCopyBtn');
    const downloadBtn = $('poleCheatDownloadBtn');
    const text = cheatSheetText(groups);
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            if (typeof onToast === 'function') onToast('Cheat-sheet copied.');
          } else if (typeof onToast === 'function') {
            onToast('Copy is not supported in this browser.');
          }
        } catch {
          if (typeof onToast === 'function') onToast('Could not copy the cheat-sheet.');
        }
      };
    }
    if (downloadBtn) {
      downloadBtn.onclick = () => {
        const zonePart = zoneFilter === 'all' ? 'all-zones' : zoneFilter.replace(/[^A-Za-z0-9-_]+/g, '-');
        downloadTextFile(`pole-cheat-sheet-${zonePart}.txt`, text);
        if (typeof onToast === 'function') onToast('Cheat-sheet downloaded.');
      };
    }
  };

  const zoneSelect = $('poleCheatZoneSelect');
  const fillZones = () => {
    if (!zoneSelect) return;
    const state = getState();
    const customers = state && Array.isArray(state.customers) ? state.customers : [];
    const current = zoneSelect.value;
    const zones = cheatSheetZones(customers);
    zoneSelect.innerHTML = '<option value="all">All zones</option>' + zones.map((zone) => `<option value="${escapeHtml(zone)}">${escapeHtml(zone)}</option>`).join('') + `<option value="${escapeHtml(ZONE_NOT_RECORDED)}">${escapeHtml(ZONE_NOT_RECORDED)}</option>`;
    zoneSelect.value = zones.includes(current) || current === 'all' || current === ZONE_NOT_RECORDED ? current : 'all';
  };
  if (zoneSelect) zoneSelect.addEventListener('change', render);
  const open = () => { fillZones(); render(); dialog.showModal(); };
  const openBtn = typeof document !== 'undefined' ? document.getElementById('openPoleLandmarkModalBtn') : null;
  if (openBtn) openBtn.addEventListener('click', open);
  return {
    open,
    refresh: () => { fillZones(); render(); }
  };
}
