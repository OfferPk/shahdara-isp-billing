/**
 * morning-briefing.js — SISP-145: Morning Operational Briefing Card
 * (آج کا خلاصہ / صبح کی بریفنگ).
 *
 * A compact 4-pill strip at the top of Home plus a bilingual
 * [📋 Copy Morning Briefing for WhatsApp] text. ONE pure aggregator,
 * `buildMorningBriefing(state, today, extras)`, derives every figure from
 * the app's real engines — nothing is computed twice and nothing is stored:
 *
 *   1. Today's Expiring Waadas — SISP-3 promises (waada-queue.js semantics:
 *      the promise lives on the customer record and is live only while the
 *      customer still owes money). "Expiring today" = a valid promiseDate
 *      equal to today (PKT) with an outstanding balance > 0 per the core
 *      allocation engine (the exact per-customer outstanding rule
 *      dashboard-top-defaulters.js uses). Promises already settled are dead
 *      by that outstanding rule — a full payment auto-clears the promise in
 *      the app, and any stale promiseDate left behind has no balance, so it
 *      is never counted.
 *   2. Open Complaints & Installs — SISP-15 register summary
 *      (buildComplaintSummary: Open + In Progress = not Resolved) plus the
 *      Installation Tracker's pending requests (install-tracker.js
 *      requestStatus: no recorded install date = 'Pending').
 *   3. Unsettled Shop Cash — buildShopSummaries (shop-settlement.js) over
 *      recorded payments. Shop names are DERIVED from the data; no shop
 *      name is hardcoded anywhere in this module.
 *   4. Backup Health — the exact derivation app.js's top-bar badge uses:
 *      the SISP-10 health record (read by the host and passed in as
 *      extras.backupRecord, because the record lives in localStorage, not
 *      in app state) fed through assessBackupHealth with the same
 *      payments-since-export math (count-based when the record carries a
 *      count, date-based fallback for legacy records).
 *
 * The side stores (complaints / shop settlements / install requests) do not
 * live on app state, so the host passes them in via `extras` — the same
 * enriched-extras pattern the dashboard already uses (app.js line ~1077).
 *
 * Rendering + text are read-only: building or copying a briefing mutates
 * nothing. The copy text NEVER includes phone numbers; it does list today's
 * waada customer names because the waada derivation already walks those
 * customers (name + connection number + promised amount when recorded).
 */

import { calculatePaymentAllocations, formatPKR, PAKISTAN_TIME_ZONE } from './core.js';
import { getWaadaTodayString, isValidWaadaDate } from './waada-queue.js';
import { buildComplaintSummary } from './complaint-register.js';
import { buildShopSummaries } from './shop-settlement.js';
import { requestStatus } from './install-tracker.js';
import { assessBackupHealth, countAllPayments, countPaymentsAfterDate } from './backup-health.js';
import { displayCustomerName } from './urdu-names.js';
import { t } from './nav-language.js';

/**
 * Sharafat 26 — local duplicate of app.js's `humanDate` one-liner (unexported
 * const in the 47k-line app.js bundle, so this module cannot import it; a
 * shared-module extraction was rejected by the parent — minimal, scoped copy
 * instead, same precedent as signal-history.js `formatSignalDate`).
 * Takes a YYYY-MM-DD string (the UTC date part of `lastExportAt`, sliced by
 * the callers) and returns the medium human date, e.g. "Oct 30, 2026".
 * Locale = humanDate parity: runtime-default locale, Latin digits in both
 * languages (NOT explicit 'ur-PK'). Timezone trap: the callers keep the
 * `.slice(0, 10)` date part and format THAT — never the full ISO timestamp
 * in PKT, which would move the displayed date for late-evening UTC exports.
 * Invalid input falls back to the raw string instead of throwing in a render.
 */
function formatBriefingBackupDate(dateStr) {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: PAKISTAN_TIME_ZONE }).format(new Date(`${dateStr}T00:00:00Z`));
  } catch {
    return String(dateStr ?? '');
  }
}

const foldDigits = (value) => String(value ?? '')
  .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const cleanLine = (value) => String(value ?? '')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
const safeCount = (value) => (Number.isFinite(Number(value)) && typeof value !== 'boolean'
  ? Math.max(0, Math.floor(Number(value))) : 0);
function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const clean = foldDigits(value).replace(/,/g, '').replace(/\s+/g, '').replace(/^(?:PKR|Rs\.?)/i, '');
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}
const isArchivedValue = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'archived'].includes(value.trim().toLowerCase()));

/** Accepts a Date, a YYYY-MM-DD string, or nothing (→ PKT today). */
export function morningBriefingDateStr(today) {
  if (typeof today === 'string' && isValidWaadaDate(foldDigits(today.trim()))) return foldDigits(today.trim());
  if (today instanceof Date && !Number.isNaN(today.getTime())) return getWaadaTodayString(today);
  return getWaadaTodayString(new Date());
}

// Per-customer outstanding in cents — mirrors dashboard-top-defaulters.js:
// allocation-engine balance per bill month, falling back to the bill's due
// amount when the engine has no priced balance for that month.
function customerOutstandingCents(allocations, customer) {
  let cents = 0;
  const seenMonths = new Set();
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    if (!bill || typeof bill !== 'object') continue;
    const monthKey = String(bill.month ?? '');
    if (monthKey && seenMonths.has(monthKey)) continue;
    if (monthKey) seenMonths.add(monthKey);
    const summary = allocations?.forMonth?.(customer.id, bill.month);
    const balance = typeof summary?.balanceDueCents === 'number' && Number.isFinite(summary.balanceDueCents)
      ? summary.balanceDueCents
      : Math.round((parseMoney(bill.dueAmount ?? bill.amount) ?? 0) * 100);
    if (balance > 0) cents += balance;
  }
  return cents;
}

/**
 * Pure aggregator. `today` = Date | 'YYYY-MM-DD' (PKT). `extras`:
 * { complaints, settlements, installRequests, backupRecord, now } — the
 * side-store rows + SISP-10 health record the host loaded; `now` is the
 * reference instant for the backup-age math (defaults to `today`/now).
 */
export function buildMorningBriefing(state = {}, today = new Date(), extras = {}) {
  const safeState = state && typeof state === 'object' ? state : {};
  const dateStr = morningBriefingDateStr(today);
  const now = extras?.now instanceof Date && !Number.isNaN(extras.now.getTime())
    ? extras.now
    : (today instanceof Date && !Number.isNaN(today.getTime()) ? today : new Date());

  // --- 1. Waadas expiring today -------------------------------------------
  const seenAllocCustomers = new Set();
  const allocationCustomers = (Array.isArray(safeState.customers) ? safeState.customers : [])
    .filter((customer) => {
      if (!customer || typeof customer !== 'object') return false;
      const key = customer.id !== null && customer.id !== undefined && String(customer.id) !== ''
        ? `id:${String(customer.id)}`
        : (customer.customerNumber !== null && customer.customerNumber !== undefined ? `num:${String(customer.customerNumber)}` : null);
      if (key && seenAllocCustomers.has(key)) return false;
      if (key) seenAllocCustomers.add(key);
      return true;
    })
    .map((customer) => {
      const seenMonths = new Set();
      const bills = (Array.isArray(customer.bills) ? customer.bills : []).filter((bill) => {
        if (!bill || typeof bill !== 'object') return false;
        const monthKey = String(bill.month ?? '');
        if (monthKey && seenMonths.has(monthKey)) return false;
        if (monthKey) seenMonths.add(monthKey);
        return true;
      });
      return bills.length === (Array.isArray(customer.bills) ? customer.bills.length : 0)
        ? customer : { ...customer, bills };
    });
  const allocations = calculatePaymentAllocations({ customers: allocationCustomers });
  const waadaEntries = [];
  const seenCustomers = new Set();
  for (const customer of Array.isArray(safeState.customers) ? safeState.customers : []) {
    if (!customer || typeof customer !== 'object' || isArchivedValue(customer.archived)) continue;
    const promiseDate = typeof customer.promiseDate === 'string' ? foldDigits(customer.promiseDate.trim()) : '';
    if (!promiseDate || !isValidWaadaDate(promiseDate) || promiseDate !== dateStr) continue;
    const dedupeKey = customer.id !== null && customer.id !== undefined && String(customer.id) !== ''
      ? `id:${String(customer.id)}`
      : (customer.customerNumber !== null && customer.customerNumber !== undefined ? `num:${String(customer.customerNumber)}` : null);
    if (dedupeKey && seenCustomers.has(dedupeKey)) continue;
    if (dedupeKey) seenCustomers.add(dedupeKey);
    if (customerOutstandingCents(allocations, customer) <= 0) continue;
    const amount = parseMoney(customer.promiseAmount);
    const number = parseMoney(customer.customerNumber);
    waadaEntries.push({
      customerId: customer.id,
      customerNumber: number !== null && Number.isInteger(number) ? number : null,
      name: cleanLine(customer.name),
      nameUrdu: cleanLine(customer.nameUrdu),
      promiseAmount: amount !== null && amount > 0 ? amount : null
    });
  }
  waadaEntries.sort((a, b) => (a.customerNumber ?? Number.MAX_SAFE_INTEGER) - (b.customerNumber ?? Number.MAX_SAFE_INTEGER)
    || a.name.localeCompare(b.name));
  const waadas = {
    count: waadaEntries.length,
    totalPromised: waadaEntries.reduce((sum, entry) => sum + (entry.promiseAmount ?? 0), 0),
    entries: waadaEntries
  };

  // --- 2. Open complaints & pending installs -------------------------------
  const complaintSummary = buildComplaintSummary(Array.isArray(extras?.complaints) ? extras.complaints : [], now);
  const seenInstalls = new Set();
  const pendingInstalls = (Array.isArray(extras?.installRequests) ? extras.installRequests : [])
    .filter((request) => {
      if (!request || typeof request !== 'object' || requestStatus(request) !== 'Pending') return false;
      const key = request.id !== null && request.id !== undefined && String(request.id) !== '' ? String(request.id) : null;
      if (key && seenInstalls.has(key)) return false;
      if (key) seenInstalls.add(key);
      return true;
    }).length;
  const work = {
    openComplaints: safeCount(complaintSummary?.open),
    inProgressComplaints: safeCount(complaintSummary?.inProgress),
    openTotal: safeCount(complaintSummary?.open) + safeCount(complaintSummary?.inProgress),
    pendingInstalls
  };

  // --- 3. Unsettled shop cash (shops derived from recorded payments) -------
  const shopSummaries = buildShopSummaries(safeState, Array.isArray(extras?.settlements) ? extras.settlements : [], now);
  const shopByFold = new Map();
  for (const summary of Array.isArray(shopSummaries) ? shopSummaries : []) {
    const unsettled = typeof summary?.unsettled === 'number' && Number.isFinite(summary.unsettled)
      ? Math.round(summary.unsettled * 100) / 100 : 0;
    if (unsettled <= 0) continue;
    const shop = cleanLine(summary.shop);
    if (!shop) continue;
    const fold = shop.toLowerCase();
    const existing = shopByFold.get(fold);
    if (existing) existing.unsettled = Math.round((existing.unsettled + unsettled) * 100) / 100;
    else shopByFold.set(fold, { shop, unsettled });
  }
  const shopLines = [...shopByFold.values()];
  const shops = {
    totalUnsettled: Math.round(shopLines.reduce((sum, line) => sum + line.unsettled, 0) * 100) / 100,
    lines: shopLines
  };

  // --- 4. Backup health (app.js top-bar badge derivation, unchanged) -------
  const rawRecord = extras?.backupRecord && typeof extras.backupRecord === 'object'
    ? extras.backupRecord
    : { lastExportAt: null, paymentCountAtExport: null };
  const exportStamp = typeof rawRecord.lastExportAt === 'string' ? rawRecord.lastExportAt.trim() : '';
  const exportDate = exportStamp ? new Date(exportStamp) : null;
  const record = {
    lastExportAt: exportDate && !Number.isNaN(exportDate.getTime()) && isValidWaadaDate(exportStamp.slice(0, 10))
      ? exportStamp : null,
    paymentCountAtExport: rawRecord.paymentCountAtExport
  };
  let paymentsSinceExport = null;
  if (Number.isSafeInteger(record.paymentCountAtExport) && record.paymentCountAtExport >= 0) {
    paymentsSinceExport = Math.max(0, countAllPayments(safeState) - record.paymentCountAtExport);
  } else if (record.lastExportAt) {
    paymentsSinceExport = countPaymentsAfterDate(safeState, String(record.lastExportAt).slice(0, 10));
  }
  const health = assessBackupHealth({ lastExportAt: record.lastExportAt ?? null, paymentsSinceExport, now });
  const backup = {
    status: health.status,
    stateKey: record.lastExportAt ? health.status : 'never',
    emoji: health.emoji,
    lastExportAt: record.lastExportAt ?? null,
    paymentsSinceExport
  };

  return { dateStr, waadas, work, shops, backup };
}

/** Localized short label for the backup state key (pill + copy text). */
export function morningBriefingBackupLabel(briefing, lang = null) {
  const key = {
    never: 'brief_backup_never',
    safe: 'brief_backup_safe',
    due: 'brief_backup_due',
    critical: 'brief_backup_critical'
  }[briefing?.backup?.stateKey] || 'brief_backup_never';
  return t(key, lang);
}

/**
 * Bilingual WhatsApp copy text: a full English block, then a full Urdu
 * block (the house bilingual-artifact precedent), figures identical in
 * both. Contains names + connection numbers for today's waadas and the
 * per-shop unsettled lines — never any phone number.
 */
function safeBriefing(briefing) {
  const b = briefing && typeof briefing === 'object' ? briefing : {};
  const waadas = b.waadas && typeof b.waadas === 'object' ? b.waadas : {};
  const work = b.work && typeof b.work === 'object' ? b.work : {};
  const shops = b.shops && typeof b.shops === 'object' ? b.shops : {};
  const backup = b.backup && typeof b.backup === 'object' ? b.backup : {};
  const stateKey = ['never', 'safe', 'due', 'critical'].includes(backup.stateKey) ? backup.stateKey : 'never';
  return {
    dateStr: cleanLine(b.dateStr),
    waadas: {
      count: safeCount(waadas.count),
      totalPromised: parseMoney(waadas.totalPromised) ?? 0,
      entries: (Array.isArray(waadas.entries) ? waadas.entries : [])
        .filter((entry) => entry && typeof entry === 'object')
        .map((entry) => ({
          customerNumber: entry.customerNumber ?? null,
          name: cleanLine(entry.name),
          nameUrdu: cleanLine(entry.nameUrdu),
          promiseAmount: parseMoney(entry.promiseAmount)
        }))
    },
    work: {
      openComplaints: safeCount(work.openComplaints),
      inProgressComplaints: safeCount(work.inProgressComplaints),
      openTotal: safeCount(work.openTotal),
      pendingInstalls: safeCount(work.pendingInstalls)
    },
    shops: {
      totalUnsettled: parseMoney(shops.totalUnsettled) ?? 0,
      lines: (Array.isArray(shops.lines) ? shops.lines : [])
        .filter((line) => line && typeof line === 'object' && cleanLine(line.shop))
        .map((line) => ({ shop: cleanLine(line.shop), unsettled: parseMoney(line.unsettled) ?? 0 }))
    },
    backup: {
      stateKey,
      lastExportAt: typeof backup.lastExportAt === 'string' && isValidWaadaDate(backup.lastExportAt.slice(0, 10))
        ? backup.lastExportAt : null
    }
  };
}

export function buildMorningBriefingText(briefing) {
  if (!briefing || typeof briefing !== 'object') return '';
  briefing = safeBriefing(briefing);
  const block = (lang) => {
    const lines = [t('brief_text_title', lang, { date: briefing.dateStr })];
    if (briefing.waadas.count > 0) {
      lines.push(t('brief_text_waada', lang, { count: briefing.waadas.count }));
      for (const entry of briefing.waadas.entries) {
        const name = displayCustomerName(entry, lang);
        lines.push(entry.promiseAmount !== null
          ? t('brief_text_waada_line', lang, { number: entry.customerNumber ?? '', name, amount: formatPKR(entry.promiseAmount) })
          : t('brief_text_waada_line_no_amount', lang, { number: entry.customerNumber ?? '', name }));
      }
    } else {
      lines.push(t('brief_text_waada_none', lang));
    }
    lines.push(t('brief_text_work', lang, { complaints: briefing.work.openTotal, installs: briefing.work.pendingInstalls }));
    if (briefing.shops.lines.length > 0) {
      lines.push(t('brief_text_shops', lang, { total: formatPKR(briefing.shops.totalUnsettled) }));
      for (const line of briefing.shops.lines) {
        lines.push(t('brief_text_shop_line', lang, { shop: line.shop, amount: formatPKR(line.unsettled) }));
      }
    } else {
      lines.push(t('brief_text_shops_none', lang));
    }
    const backupLine = t('brief_text_backup', lang, { state: morningBriefingBackupLabel(briefing, lang) });
    lines.push(briefing.backup.lastExportAt
      ? `${backupLine} · ${t('brief_text_backup_last', lang, { date: formatBriefingBackupDate(String(briefing.backup.lastExportAt).slice(0, 10)) })}`
      : backupLine);
    return lines.join('\n');
  };
  return `${block('en')}\n\n${block('ur')}`;
}

/**
 * Fills the strip's value elements by id (markup lives in index.html, the
 * renderHomeTodaySummary pattern). Returns false when the strip is absent.
 */
export function renderMorningBriefing(doc = document, briefing) {
  if (!doc || typeof doc.getElementById !== 'function' || !briefing || typeof briefing !== 'object') return false;
  briefing = safeBriefing(briefing);
  const root = doc.getElementById('morningBriefingSection');
  if (!root) return false;

  const setText = (id, value) => {
    const el = doc.getElementById(id);
    if (el) el.textContent = value;
  };

  setText('briefWaadaValue', String(briefing.waadas.count));
  setText('briefWaadaSub', briefing.waadas.count === 0
    ? t('brief_waada_none')
    : (briefing.waadas.totalPromised > 0
      ? t('brief_waada_promised', null, { amount: formatPKR(briefing.waadas.totalPromised) })
      : t('brief_waada_today')));

  setText('briefWorkValue', String(briefing.work.openTotal + briefing.work.pendingInstalls));
  setText('briefWorkSub', t('brief_work_sub', null, {
    complaints: briefing.work.openTotal,
    installs: briefing.work.pendingInstalls
  }));

  setText('briefShopValue', formatPKR(briefing.shops.totalUnsettled));
  setText('briefShopSub', briefing.shops.lines.length > 0
    ? t('brief_shop_pending', null, { count: briefing.shops.lines.length })
    : t('brief_shop_none'));

  // Home Dashboard polish (A3): the value is the label ONLY — the 3D
  // emoji is gone from the pill (a 10px CSS status dot beside the
  // value carries the state now). The emoji map in backup-health.js
  // and the top-bar badge still use the emoji; only this render drops it.
  setText('briefBackupValue', morningBriefingBackupLabel(briefing));
  setText('briefBackupSub', briefing.backup.lastExportAt
    ? t('brief_backup_last', null, { date: formatBriefingBackupDate(String(briefing.backup.lastExportAt).slice(0, 10)) })
    : t('brief_backup_never_sub'));

  const backupPill = doc.getElementById('briefPillBackup');
  if (backupPill) {
    backupPill.classList.remove('pill-safe', 'pill-due', 'pill-critical', 'pill-never');
    backupPill.classList.add(`pill-${briefing.backup.stateKey}`);
  }
  // Batch19 DASH3: real figures are in — the placeholder busy state
  // (static … pills, aria-busy in index.html) ends here.
  root.removeAttribute?.('aria-busy');
  return true;
}
