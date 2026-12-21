/*
 * Plan 467 — Search ledger by cheque or transfer reference number.
 *
 * A bank transfer or cheque arrives with only a reference number,
 * but the ledger could not be searched by that reference, so
 * matching the money to the customer meant reading through
 * pending-clearance entries by eye. This module is the missing
 * piece for the Transactions screen: one reference-number search
 * over the whole ledger, listing every entry carrying that
 * reference with date, customer, amount, and clearance state.
 *
 * The reference is read the way the ledger already reads it: the
 * payment's own method-detail reference — the transaction id
 * first, the older reference field second — exactly as given, so
 * a search for a fragment of the reference the operator was told
 * finds the payment that carries it. The clearance state is read
 * the way the clearance screen reads it: the clearance record for
 * the payment, if one exists — pending, cleared, or bounced — so
 * the operator sees at once whether the matched money has settled
 * or is still waiting. An entry with no clearance record carries
 * no clearance state at all — cash and wallet payments are never
 * tracked — never a guessed one.
 *
 * The search goes live at three or more characters, the same
 * threshold as the live search and the refine box on this screen;
 * a blank box, or one or two characters, is inactive and the full
 * ledger shows. It matches a case-insensitive substring of the
 * reference, so a typed fragment finds the entry and no other.
 *
 * The search reads entries only and changes nothing: it never
 * changes any bill, payment, or customer record, and the input
 * list and its entries are never mutated. The result keeps the
 * input order — the screen's own sort control still governs
 * display order afterwards, exactly as it does for the other
 * ledger filters. All money is PKR only, never converted. Voided
 * rows stay listed as history (they are ledger entries), so a
 * voided entry that matches appears in the results; the count
 * and total on the reference line follow the ledger's own rule
 * that voided rows are history, not collected cash, so a voided
 * entry counts towards neither.
 */

import { paymentMethodReferenceOf } from './payment-method-detail.js';
import { clearanceForPayment } from './payment-clearance.js';

/** The search goes live at three typed characters. */
export const LEDGER_REFERENCE_SEARCH_MIN_CHARS = 3;

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII, so a
// reference typed on an Urdu keyboard finds the printed one.
const foldDigits = (value) => value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));

// Zero-width and control characters go, whitespace collapses, digits
// fold: the typed text and the stored text meet in one shape.
function cleanText(value) {
  let text = '';
  if (typeof value === 'string') text = value;
  else if (typeof value === 'number' && Number.isFinite(value)) text = String(value);
  else if (typeof value === 'bigint') text = String(value);
  else return '';
  return foldDigits(text.normalize('NFKC'))
    .replace(/[\u0000-\u001f\u007f\u0640\u200b-\u200f\ufe00-\ufe0f\ufeff\u00ad]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A reference reads the same with or without its separators:
// 'TRF-2026 1101', 'TRF/2026/1101' and 'TRF20261101' are one
// reference, so only letters and digits compare.
const referenceKey = (value) => cleanText(value).toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  // Leading zeros in a number run never make a second reference:
  // 'TRF-0101' and 'trf101' are the same reference.
  .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));

// A placeholder is empty, not a reference: 'N/A', '---', 'unknown'
// and kin never match, however they were typed or stored.
const PLACEHOLDERS = new Set(['', '-', '--', '---', '.', 'n/a', 'na', 'none', 'null', 'undefined', 'unknown', 'not available', 'not set', 'tbd']);
// Compound placeholders ('N/A.', '(unknown)', 'not-set!', '- -') are
// still placeholders: edge punctuation and dash/underscore
// separators never turn one into a real name or reference.
function placeholderKey(value) {
  return cleanText(value).toLocaleLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const isPlaceholder = (value) => PLACEHOLDERS.has(placeholderKey(value)) || placeholderKey(value) === '';

// A damaged row must not break the summary: a throwing getter reads
// as a missing field.
function field(entry, key) {
  try { return entry?.[key]; } catch { return undefined; }
}

// A plain typed/stored figure only: grouped thousands and Urdu
// digits read; blank, boolean, array, hex and trailing junk do
// not — a blank amount is missing, never a measured zero.
function strictAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Currency words, space-grouped thousands and the '1500/-'
  // writing read the same as the plain figure.
  const cleaned = foldDigits(value.normalize('NFKC')).replace(/\u066c/g, ',').replace(/\u066b/g, '.').trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr)$/i, '')
    .replace(/\/-$/, '').trim();
  if (!/^-?(?:\d{1,3}(?:[, ]\d{3})+|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const amount = Number(cleaned.replace(/[, ]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

// Voided in every spelling damaged/imported storage uses; a written
// 'false' / 'no' / 0 is a live row, never a voided one.
function isVoided(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', 'haan', 'y', 'void', 'voided'].includes(placeholderKey(value));
}
// Gone in every field damaged/imported storage uses: the voided
// flag, a status/state naming a void/cancel/delete, or a
// voidedAt/deletedAt stamp. 'false' / 'nahi' / 'no' / 0 stay live.
const GONE_WORDS = new Set(['void', 'voided', 'cancelled', 'canceled', 'deleted', 'removed', 'reversed', 'annulled']);
function isGone(entry) {
  if (isVoided(field(entry, 'voided')) || isVoided(field(entry, 'deleted'))) return true;
  if (GONE_WORDS.has(placeholderKey(field(entry, 'status')))) return true;
  if (GONE_WORDS.has(placeholderKey(field(entry, 'state')))) return true;
  const stamp = (v) => typeof v === 'string' && v.trim() !== '' && !isPlaceholder(v);
  return stamp(field(entry, 'voidedAt')) || stamp(field(entry, 'deletedAt'));
}

/** The total, formatted the way the ledger's summary bar shows it. */
function formatLedgerReferencePkrTotal(rupees) {
  return `PKR ${Math.round(Number(rupees) || 0).toLocaleString('en-PK')}`;
}

/**
 * The typed reference search as { query, active }: the query is
 * the trimmed text, and the search is active once three or more
 * characters are typed. A blank box, one or two characters, or a
 * non-string value is inactive — the full ledger shows.
 */
export function normalizeLedgerReferenceSearch(query) {
  if (typeof query !== 'string') return { query: '', active: false };
  const text = cleanText(query);
  if (text.length < LEDGER_REFERENCE_SEARCH_MIN_CHARS) return { query: '', active: false };
  return { query: text, active: true };
}

/** True when the typed text is a reference search (three or more characters). */
export function ledgerReferenceSearchActive(query) {
  return normalizeLedgerReferenceSearch(query).active;
}

/**
 * Does one ledger entry carry the typed reference? A
 * case-insensitive substring of the payment's own reference —
 * the transaction id first, the older reference field second.
 * An inactive search matches every entry. An entry with no
 * reference never matches an active search — the reference is
 * never invented. A voided entry still matches — it stays listed
 * as history; only the count and total skip voided rows.
 */
export function ledgerReferenceSearchMatches(entry, query) {
  const search = normalizeLedgerReferenceSearch(query);
  if (!search.active) return true;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  const reference = paymentMethodReferenceOf(entry);
  if (!reference || isPlaceholder(reference)) return false;
  const needle = referenceKey(search.query);
  if (!needle) return false;
  return referenceKey(reference).includes(needle);
}

/**
 * The entries carrying the typed reference, in the same order
 * they arrived in. With an inactive search every entry is kept,
 * in the same order. The input list and its entries are never
 * mutated — the result is a new array.
 */
export function searchLedgerByReference(transactions, query) {
  const list = Array.isArray(transactions) ? transactions : [];
  const search = normalizeLedgerReferenceSearch(query);
  if (!search.active) return [...list];
  return list.filter((entry) => ledgerReferenceSearchMatches(entry, search.query));
}

/**
 * Count and total of the matched entries, following the ledger's
 * own rule: voided rows are history, not collected cash, so they
 * count towards neither. A non-numeric amount contributes
 * nothing to the total. The total is in rupees.
 */
export function ledgerReferenceSearchSummary(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let count = 0;
  let total = 0;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    if (isGone(entry)) continue;
    count += 1;
    total += strictAmount(field(entry, 'amount')) ?? 0;
  }
  return { count, total: Math.round(total * 100) / 100 };
}

/**
 * The reference line for the summary bar: the typed reference,
 * the count, and the total in PKR — '"TRF123": 2 entries ·
 * PKR 3,000 total'.
 */
export function ledgerReferenceSearchSummaryText(entries, query) {
  const summary = ledgerReferenceSearchSummary(entries);
  const search = normalizeLedgerReferenceSearch(query);
  const entriesWord = summary.count === 1 ? 'entry' : 'entries';
  return `"${search.query}": ${summary.count} ${entriesWord} · ${formatLedgerReferencePkrTotal(summary.total)} total`;
}

/** The plain message for a reference that matches nothing. */
export function ledgerReferenceSearchEmptyText(query) {
  const search = normalizeLedgerReferenceSearch(query);
  if (!search.active) return 'No recorded payments match these filters.';
  return `No entries with reference "${search.query}".`;
}

/**
 * The clearance state of one ledger entry, in plain words —
 * 'Pending clearance', 'Cleared', or 'Bounced' — from the
 * clearance record for the payment, if one exists. An entry with
 * no clearance record has no clearance state: '' — never a
 * guessed state.
 */
export function ledgerReferenceClearanceLabel(clearanceList, paymentId) {
  let record = clearanceForPayment(clearanceList, paymentId);
  if (!record && Array.isArray(clearanceList)) {
    // Damaged/imported clearance rows the strict normaliser drops
    // (punctuated status, state instead of status, canonical
    // payment id) still name their state plainly here.
    const wanted = referenceKey(paymentId);
    if (wanted) {
      record = clearanceList.find((item) => item && typeof item === 'object'
        && referenceKey(field(item, 'paymentId')) === wanted) || null;
    }
  }
  if (!record) return '';
  const status = placeholderKey(field(record, 'status') ?? field(record, 'state'));
  if (status === 'pending') return 'Pending clearance';
  if (status === 'cleared') return 'Cleared';
  if (status === 'bounced') return 'Bounced';
  return '';
}

/**
 * The clearance state as it appears on a matched row: a ' · …'
 * suffix for the payment-meta line, or '' when the entry has no
 * clearance record, so an entry without one shows only its
 * reference. The label is plain words; the caller escapes it
 * with the rest of the row, as the row's own markup does.
 */
export function ledgerReferenceClearanceSuffix(clearanceList, paymentId) {
  const label = ledgerReferenceClearanceLabel(clearanceList, paymentId);
  return label ? ` · Clearance: ${label}` : '';
}
