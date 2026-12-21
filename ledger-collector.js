/*
 * Plan 462 — Search ledger by collector.
 *
 * When two people collect, the owner needs to see everything one
 * collector took in — but the ledger had no collector filter, so
 * one person's work had to be picked out entry by entry. This
 * module is the missing piece for the Transactions screen: one
 * collector filter over the whole ledger, listing every entry
 * recorded by that collector with date, customer, amount, and
 * method.
 *
 * The collector is the name recorded on the payment when it was
 * collected — the same name the Transactions list already shows
 * beside each entry — so the filter reads what is already there
 * and needs no new field. Matching is by name, case-insensitive:
 * choosing "saad" lists the entries recorded by "Saad", and an
 * entry with no collector recorded never belongs to any chosen
 * collector. The options on the screen come from the ledger
 * itself — every distinct collector name in the recorded entries,
 * in name order — so the owner can only choose a collector who
 * actually collected something, and a name typed with different
 * casing still finds the same person.
 *
 * Around the filter this module adds what the screen was still
 * missing: the list of collectors to choose from, a collector
 * line in the summary bar naming the collector with its count
 * and total in PKR (the generic "Filtered total" changes meaning
 * with every filter combination), and a plain message for a
 * collector with no entries — so the owner can tell a quiet
 * collector apart from another filter that matches nothing.
 *
 * The search reads entries only and changes nothing: it never
 * changes any bill, payment, or customer record, and the input
 * list and its entries are never mutated. The result keeps the
 * input order — the screen's own sort control still governs
 * display order afterwards, exactly as it does for the other
 * ledger filters. All money is PKR only, never converted. Voided
 * rows stay listed as history (they are ledger entries), so a
 * voided entry recorded by the collector appears in the results;
 * the count and total on the collector line follow the ledger's
 * own rule that voided rows are history, not collected cash, so
 * a voided entry counts towards neither.
 */

import { normalizeLedgerAmount } from './ledger-amount-range.js';

/** The collector name as chosen, trimmed — or '' when none is chosen. */

/** Placeholder spellings are not a collector person. */
const LEDGER_COLLECTOR_PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'not set', 'notset', 'none', 'null', 'unknown']);

/**
 * One collector name cleaned for display/matching: control and
 * bidi characters stripped (no forged summary lines), whitespace
 * runs (incl. NBSP/ZWSP) collapsed to one space.
 */
function cleanLedgerCollectorName(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[\u200b-\u200f\u0640\u00ad]/g, '')
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}

/** One recorded amount, or null when damaged (bool/hex/blank/object). */
function foldLedgerCollectorDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function ledgerCollectorEntryAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = ledgerCollectorAmountText(value);
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
/** Throwing-getter safe field read: damaged rows never crash a search. */
const ledgerCollectorThrow = Symbol('throw');
function ledgerCollectorSafe(entry, key) {
  try { return entry?.[key]; } catch { return ledgerCollectorThrow; }
}

/** Gone in any stored spelling: voided/deleted/archived flags, status
 * or state ('voided.'/'cancelled'), 'haan'/'1' — never 'false'/'nahi',
 * and a live status ('paid'/'partial') is never gone. */
function ledgerCollectorEntryGone(entry) {
  const truthy = (v) => v === true || v === 1 ||
    (typeof v === 'string' && /^(true|yes|haan|1|void|voided|cancelled|canceled|deleted|archived)[.!]?$/i.test(v.trim()));
  for (const k of ['voided', 'isVoided', 'deleted', 'isDeleted', 'archived', 'isArchived']) {
    const fv = ledgerCollectorSafe(entry, k);
    if (fv === ledgerCollectorThrow || truthy(fv)) return true;
  }
  for (const k of ['deletedAt', 'archivedAt', 'voidedAt']) {
    const v = ledgerCollectorSafe(entry, k);
    if (v === ledgerCollectorThrow) return true;
    if (typeof v === 'string' && v.trim() !== '') return true;
  }
  for (const k of ['status', 'state']) {
    const v = ledgerCollectorSafe(entry, k);
    if (v === ledgerCollectorThrow) return true;
    if (typeof v === 'string' && /^(void|voided|cancel|cancelled|canceled|deleted|archived|gone|reversed)[.!]?$/i.test(v.trim())) return true;
  }
  return false;
}

/** Canonical payment id: case/trailing-dot/leading-zero variants are
 * one row; a placeholder id is no id, so those rows are never merged. */
function ledgerCollectorEntryKey2(entry) {
  const id = ledgerCollectorSafe(entry, 'paymentId') ?? ledgerCollectorSafe(entry, 'id');
  if (typeof id === 'number') return Number.isFinite(id) ? String(id) : '';
  if (typeof id !== 'string') return '';
  const text = id.replace(/[\u200b-\u200f\u0640\u00ad]/g, '').trim().toLowerCase().replace(/\.+$/, '');
  if (['', '-', '--', '—', '–', 'n/a', 'na', 'n.a', 'none', 'null', 'unknown', 'not set', 'not-set'].includes(text)) return '';
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text.replace(/\s+/g, ' ');
}

/** Stored amount text cleaned: currency prefix/suffix, Arabic
 * thousands separator, spaces and tatweel/zero-width stripped. */
function ledgerCollectorAmountText(value) {
  let text = foldLedgerCollectorDigits(value.trim()).replace(/[\u200b-\u200f\u0640\u00ad]/g, '');
  text = text.replace(/\u066c/g, '').replace(/\u066b/g, '.');
  text = text.replace(/^(rs|pkr)[.:]?\s*/i, '').replace(/\s*\/-$/, '');
  return text.replace(/[,\s\u00a0]/g, '');
}


/** Voided/gone in any stored spelling or field, never 'false'. */
function ledgerCollectorEntryVoided(entry) {
  return ledgerCollectorEntryGone(entry);
}

/** Canonical payment id for duplicate rows, '' when none recorded. */
function ledgerCollectorEntryKey(entry) {
  return ledgerCollectorEntryKey2(entry);
}

/** Placeholder in any spelling: 'N.A.', 'not-set', '—', 'Unknown.'. */
function isLedgerCollectorPlaceholder(name) {
  const key = name.toLowerCase().replace(/[\s.\-_]+/g, '');
  return LEDGER_COLLECTOR_PLACEHOLDERS.has(name.toLowerCase()) ||
    ['', 'na', 'notset', 'none', 'null', 'unknown', '—', '–'].includes(key);
}

export function normalizeLedgerCollectorFilter(value) {
  const name = cleanLedgerCollectorName(value);
  return isLedgerCollectorPlaceholder(name) ? '' : name;
}

/** The recorded collector: collectedBy, else the fallback fields
 * when the first is a placeholder; '' when none is a real name. */
function ledgerCollectorRecordedName(entry) {
  for (const k of ['collectedBy', 'collectorName', 'recordedBy', 'collector']) {
    const name = cleanLedgerCollectorName(ledgerCollectorSafe(entry, k));
    if (name !== '' && !isLedgerCollectorPlaceholder(name)) return name;
  }
  return '';
}

/** True when a collector is chosen. */
export function ledgerCollectorActive(value) {
  return normalizeLedgerCollectorFilter(value) !== '';
}

/** One collector name, folded for a case-insensitive comparison. */
function foldLedgerCollectorName(value) {
  const name = cleanLedgerCollectorName(value);
  if (isLedgerCollectorPlaceholder(name)) return '';
  return name.normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f\u0640\u00ad]/g, '').toLocaleLowerCase();
}

/** Whole rupees, formatted the way the owner types them. */
function formatLedgerCollectorRupees(rupees) {
  return `Rs ${Math.round(ledgerCollectorEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/** The total, formatted the way the ledger's summary bar shows it. */
export function formatLedgerCollectorPkrTotal(rupees) {
  return `PKR ${Math.round(ledgerCollectorEntryAmount(rupees) ?? 0).toLocaleString('en-PK')}`;
}

/**
 * Does one ledger entry belong to the chosen collector? The
 * collector recorded on the entry must equal the chosen name,
 * case-insensitively. With no collector chosen every entry
 * belongs. An entry with no collector recorded belongs to none.
 */
export function ledgerCollectorMatches(entry, collector) {
  const chosen = normalizeLedgerCollectorFilter(collector);
  if (chosen === '') return true;
  const recorded = foldLedgerCollectorName(ledgerCollectorRecordedName(entry));
  if (recorded === '') return false;
  return recorded === foldLedgerCollectorName(chosen);
}

/**
 * The entries one collector recorded, in the same order they
 * arrived in. With no collector chosen every entry is kept, in
 * the same order. The input list and its entries are never
 * mutated — the result is a new array.
 */
export function searchLedgerByCollector(transactions, collector) {
  const list = Array.isArray(transactions) ? transactions : [];
  const chosen = normalizeLedgerCollectorFilter(collector);
  if (chosen === '') return [...list];
  const key = foldLedgerCollectorName(chosen);
  return list.filter((entry) => foldLedgerCollectorName(ledgerCollectorRecordedName(entry)) === key);
}

/**
 * Every distinct collector name in the entries, in name order —
 * the options for the collector select. Names that differ only
 * by casing are one collector and keep the first spelling seen,
 * so "Saad" and "saad" never appear as two options. Entries with
 * no collector recorded contribute nothing. The input list and
 * its entries are never mutated.
 */
export function ledgerCollectors(transactions) {
  const list = Array.isArray(transactions) ? transactions : [];
  const seen = new Map();
  for (const entry of list) {
    const name = ledgerCollectorRecordedName(entry);
    if (name === '') continue;
    const key = foldLedgerCollectorName(name);
    if (!seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Count and total of the entries, following the ledger's own rule:
 * voided rows are history, not collected cash, so they count
 * towards neither. A non-numeric amount contributes nothing to
 * the total. The total is in rupees.
 */
export function ledgerCollectorSummary(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let count = 0;
  let total = 0;
  const seen = new Set();
  for (const entry of list) {
    if (ledgerCollectorEntryVoided(entry)) continue;
    const key = ledgerCollectorEntryKey(entry);
    if (key !== '') {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    count += 1;
    total += ledgerCollectorEntryAmount(ledgerCollectorSafe(entry, 'amount')) ?? 0;
  }
  return { count, total };
}

/**
 * The collector line for the summary bar: the collector, the
 * count, and the total in PKR — "Saad: 3 entries · PKR 4,500
 * total". The count and total are over the entries passed in, so
 * on the screen they are the listed entries' own count and total.
 * With no collector chosen the line is empty.
 */
export function ledgerCollectorSummaryText(entries, collector) {
  const chosen = normalizeLedgerCollectorFilter(collector);
  if (chosen === '') return '';
  const summary = ledgerCollectorSummary(entries);
  const entriesWord = summary.count === 1 ? 'entry' : 'entries';
  return `${chosen}: ${summary.count} ${entriesWord} · ${formatLedgerCollectorPkrTotal(summary.total)} total`;
}

/** The plain message for a collector with no entries. */
export function ledgerCollectorEmptyText(collector) {
  const chosen = normalizeLedgerCollectorFilter(collector);
  if (chosen === '') return 'No recorded payments match these filters.';
  return `No entries collected by ${chosen}.`;
}

/**
 * The plain message for a collector with no entries inside the
 * amount range — the collector and the range both named, so the
 * owner can tell a quiet collector apart from a range that
 * matches nothing. The bounds parse the same way the amount-range
 * search parses them. With no usable bound it reads as the plain
 * collector message; with no collector chosen it reads as the
 * generic message.
 */
export function ledgerCollectorRangeEmptyText(collector, min, max) {
  const chosen = normalizeLedgerCollectorFilter(collector);
  if (chosen === '') return 'No recorded payments match these filters.';
  const low = normalizeLedgerAmount(min);
  const high = normalizeLedgerAmount(max);
  if (low !== null && high !== null) {
    const from = Math.min(low, high);
    const to = Math.max(low, high);
    return `No entries collected by ${chosen} between ${formatLedgerCollectorRupees(from)} and ${formatLedgerCollectorRupees(to)}.`;
  }
  if (low !== null) return `No entries collected by ${chosen} of ${formatLedgerCollectorRupees(low)} or more.`;
  if (high !== null) return `No entries collected by ${chosen} up to ${formatLedgerCollectorRupees(high)}.`;
  return `No entries collected by ${chosen}.`;
}
