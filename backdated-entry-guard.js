/**
 * backdated-entry-guard.js — Chief Gemini HAAN 2027-01-02 (17:01):
 * Band-mahina backdated entry guard.
 *
 * Aakhri din-band/mahina snapshot ki tareekh se pehle (ya usi din)
 * ki payment ya bill entry save honay se pehle saaf warning, aur
 * mahina aggregate ginti kitni backdated entry roki gayin — sirf
 * aggregate board, zaati customer data board par kabhi nahi.
 * Band shuda mahine ka dues/munafa hisaab purani tareekh ki entry
 * se chupke badal jata hai; ye guard wohi rokta hai. Ye sirf
 * warning + ginti hai, sakht lock/PIN nahi (woh B3 ka kaam hai).
 *
 * Ek sach, mojooda record se khudkaar:
 * - Din-band snapshot (PR #3480): aakhri band din ki tareekh;
 *   us din ya pehle ki entry snapshot badal degi.
 * - Monthly closing (state.monthlyClosings): band mahina ya us
 *   se pehle ka bill/payment mahina.
 * - Mahina snapshot (Plan 68): frozen mahina ya us se pehle.
 * Koi snapshot hi na ho to warning nahi — andaza nahi lagta.
 * Warning par rokna ya wajah ke saath jaan boojh kar save dono
 * raastay; aggregate ginti mein sirf qism (payment/bill) jati hai.
 */
import { normalizeDinBandList, DIN_BAND_SNAPSHOTS_KEY } from './din-band-snapshot.js';
import { t } from './nav-language.js';
import { recordBackdatedEntryDecision } from './backdated-entry-log.js';
export * from './backdated-entry-log.js';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function validDate(value) {
  if (typeof value !== 'string') return null;
  const m = DATE_RE.exec(value.trim());
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return value.trim();
}
function validMonth(value) {
  return typeof value === 'string' && MONTH_RE.test(value.trim()) ? value.trim() : null;
}
function isRow(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Band hadd: aakhri din-band tareekh + band mahina, record se. */
export function closedBoundary({ dinBandSnapshots = [], monthlyClosings = [], monthSnapshots = [] } = {}) {
  const dinBand = normalizeDinBandList(dinBandSnapshots);
  const lastDinBandDate = dinBand.length ? dinBand[0].date : null;
  let lastClosedMonth = null;
  for (const row of Array.isArray(monthlyClosings) ? monthlyClosings : []) {
    const month = isRow(row) ? validMonth(row.month) : null;
    if (month && (!lastClosedMonth || month > lastClosedMonth)) lastClosedMonth = month;
  }
  for (const row of Array.isArray(monthSnapshots) ? monthSnapshots : []) {
    const month = isRow(row) ? validMonth(row.month) : null;
    if (month && (!lastClosedMonth || month > lastClosedMonth)) lastClosedMonth = month;
  }
  return { lastDinBandDate, lastClosedMonth };
}

function readStoredList(key, storage) {
  const store = storage && typeof storage.getItem === 'function'
    ? storage
    : (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } })();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

/** Phone par mojooda snapshot se hadd, state se monthly closing. */
export function loadClosedBoundary(state, storage) {
  return closedBoundary({
    dinBandSnapshots: readStoredList(DIN_BAND_SNAPSHOTS_KEY, storage),
    monthlyClosings: isRow(state) && Array.isArray(state.monthlyClosings) ? state.monthlyClosings : [],
    monthSnapshots: readStoredList('shahdara_month_snapshots_v1', storage),
  });
}

/**
 * Backdated jaanch. Candidate { entryKind:'payment'|'bill',
 * entryDate?, entryMonth?, boundary } — boundary na dein to
 * state/storage se khudkaar. Wapas null agar entry band hadd ke
 * baad hai ya hadd hi nahi; warna warning tafseel.
 */
export function findBackdatedEntry(candidate, state, storage) {
  if (!isRow(candidate)) return null;
  const entryKind = candidate.entryKind === 'bill' ? 'bill' : 'payment';
  const entryDate = validDate(candidate.entryDate);
  const entryMonth = validMonth(candidate.entryMonth) ?? (entryDate ? entryDate.slice(0, 7) : null);
  if (!entryDate && !entryMonth) return null;
  const boundary = isRow(candidate.boundary) ? candidate.boundary : loadClosedBoundary(state, storage);
  const lastDinBandDate = validDate(boundary.lastDinBandDate);
  const lastClosedMonth = validMonth(boundary.lastClosedMonth);
  let reason = null;
  if (entryDate && lastDinBandDate && entryDate <= lastDinBandDate) reason = 'din-band';
  else if (entryMonth && lastClosedMonth && entryMonth <= lastClosedMonth) reason = 'month-close';
  if (!reason) return null;
  return {
    kind: 'backdated',
    entryKind,
    entryDate,
    entryMonth,
    reason,
    lastDinBandDate,
    lastClosedMonth,
    // Aggregate ginti warning walay mahine mein jati hai.
    month: (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; })(),
  };
}

export function buildBackdatedConfirmOptions(warning, lang) {
  const row = isRow(warning) ? warning : {};
  const closedLabel = row.reason === 'din-band' ? (row.lastDinBandDate ?? '') : (row.lastClosedMonth ?? '');
  return {
    tone: 'warning',
    title: t('backdated_title', lang),
    subject: row.entryDate ?? row.entryMonth ?? '',
    message: t(row.entryKind === 'bill' ? 'backdated_message_bill' : 'backdated_message_payment', lang, {
      date: row.entryDate ?? row.entryMonth ?? '',
      closed: closedLabel,
    }),
    confirmLabel: t('backdated_save_anyway', lang),
    cancelLabel: t('backdated_cancel', lang),
  };
}

/** Warning poochhein; faisla aggregate ginti mein jata hai. */
export function askBackdatedEntry(warning) {
  let ask;
  try {
    ask = (typeof window !== 'undefined' && typeof window.appConfirm === 'function')
      ? window.appConfirm(buildBackdatedConfirmOptions(warning))
      : Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
  return Promise.resolve(ask)
    .then((result) => result === true || (typeof result === 'string' && result.trim().toLowerCase() === 'confirm'))
    .catch(() => false)
    .then((proceed) => {
      try { recordBackdatedEntryDecision(warning, proceed); } catch { /* ginti fail ho to flow nahi rukta */ }
      return proceed;
    });
}

/** Ek satar sahulat: jaanch + warning, true = aagay barhein. */
export async function confirmNotBackdated(candidate, state, storage) {
  const warning = findBackdatedEntry(candidate, state, storage);
  if (!warning) return true;
  return askBackdatedEntry(warning);
}
