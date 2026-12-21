/*
 * Plan 460 — Live ledger search as you type.
 *
 * Searching the ledger used to need a full term typed somewhere else
 * (the header search) or a receipt number plus the Find button, so
 * checking a half-remembered name or amount took several tries and
 * the operator could not see the list narrowing as they typed. This
 * module is the missing piece for the Transactions screen: one live
 * search over the recorded payments, updating on every keystroke.
 *
 * A search goes live at three or more characters. It matches a name
 * fragment (the customer name or the payer name, case-insensitive,
 * plus the phonetic matcher for Roman-Urdu spelling variants, so a
 * typed "Fesal" still finds a "Faisal"), a phone fragment (digits
 * only, so "5277" finds the customer and "0301-234" works too), or
 * an amount fragment ("1000" finds a 1000 payment and a 10000 one;
 * "1,000" reads the same). The customer number matches too ("102"
 * finds #102, "#102" the same). The method, date, month, and status
 * are not searched here — each already has its own filter on the
 * screen — and the receipt-number search is left alone.
 *
 * The search reads entries only and changes nothing: it never
 * changes any bill, payment, or customer record, and the input list
 * and its entries are never mutated. The result keeps the input
 * order — the screen's own sort control still governs display order
 * afterwards, exactly as it does for the other ledger filters. All
 * money is PKR only, never converted. Voided rows stay listed as
 * history (they are ledger entries), so a voided entry that matches
 * appears in the results; the count and total on the live line
 * follow the ledger's own rule that voided rows are history, not
 * collected cash, so a voided entry counts towards neither.
 */

import { fuzzyCustomerNameMatches } from './fuzzy-alias-search.js';

/** The search goes live at three typed characters. */
export const LIVE_LEDGER_SEARCH_MIN_CHARS = 3;

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII, so a number
// typed on an Urdu keyboard finds the same entry as the printed one,
// and a stored Urdu-digit phone or amount reads the same way back.
const foldDigits = (value) => value.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));

// Only a plain string / finite number / bigint is text. An array,
// object, boolean or symbol from damaged storage is '' — never
// "Raja" out of ['Raja'], "true" out of true, or a thrown conversion.
// Zero-width and control characters go, whitespace collapses, and
// digits fold, so the typed text and the stored text meet in one shape.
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

const normalizedText = (value) => cleanText(value)
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase();

const digitsOnly = (value) => cleanText(value).replace(/\D/g, '');

// A placeholder is empty, not a name: 'N/A', '-', 'unknown' and kin
// never match a search, however they were typed or stored.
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

// A damaged row must not break the search: a throwing getter reads
// as a missing field, and the rest of the entry still searches.
function field(entry, key) {
  try { return entry?.[key]; } catch { return undefined; }
}

// A plain typed/stored figure only: grouped thousands, Urdu digits
// and the Urdu thousands/decimal separators read; blank, boolean,
// array, object, hex, exponent and trailing junk do not — a blank
// amount is missing, never a measured zero.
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
function formatLiveLedgerPkrTotal(rupees) {
  return `PKR ${Math.round(Number(rupees) || 0).toLocaleString('en-PK')}`;
}

/** One amount as the ledger shows it, commas and all. */
function formatLiveLedgerAmount(amount) {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}

/**
 * The typed live search as { query, active }: the query is the
 * trimmed text, and the search is active once three or more
 * characters are typed. A blank box, one or two characters, or a
 * non-string value is inactive — the full ledger shows.
 */
export function normalizeLiveLedgerSearch(query) {
  if (typeof query !== 'string') return { query: '', active: false };
  const text = cleanText(query);
  if (text.length < LIVE_LEDGER_SEARCH_MIN_CHARS) return { query: '', active: false };
  return { query: text, active: true };
}

/** True when the typed text is a live search (three or more characters). */
export function liveLedgerSearchActive(query) {
  return normalizeLiveLedgerSearch(query).active;
}

// A Pakistani phone in either written form: 0301… and +92 301… are
// the same number, so a fragment of one finds the other.
function phoneForms(digits) {
  const forms = [digits];
  if (digits.startsWith('92') && digits.length > 2) forms.push(`0${digits.slice(2)}`);
  if (digits.startsWith('0') && digits.length > 1) forms.push(`92${digits.slice(1)}`);
  return forms;
}

/**
 * Does one ledger entry match the live search? A name fragment
 * (customer or payer name, substring or phonetic variant), a phone
 * fragment, an amount fragment, or the customer number. An inactive
 * search matches every entry. A voided entry still matches — it
 * stays listed as history; only the count and total skip voided
 * rows.
 */
export function liveLedgerSearchMatches(entry, query) {
  const search = normalizeLiveLedgerSearch(query);
  if (!search.active) return true;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  const needle = normalizedText(search.query);
  const amount = strictAmount(field(entry, 'amount'));
  const textFields = [
    field(entry, 'customerName'),
    field(entry, 'paidBy'),
    field(entry, 'customerNumber'),
    `#${cleanText(field(entry, 'customerNumber'))}`,
    field(entry, 'customerPhone'),
    amount === null ? '' : String(amount),
    amount === null ? '' : formatLiveLedgerAmount(amount),
  ];
  if (textFields.some((value) => !isPlaceholder(value) && normalizedText(value).includes(needle))) return true;
  // The customer number as digits: '#102', '102' and a zero-padded
  // stored '0102' are the same number.
  const queryDigits = digitsOnly(search.query);
  const numberDigits = digitsOnly(field(entry, 'customerNumber')).replace(/^0+(?=\d)/, '');
  if (numberDigits && /^#?\d+$/.test(cleanText(search.query))
    && numberDigits === queryDigits.replace(/^0+(?=\d)/, '')) return true;
  // A digit fragment matches the digit-stripped phone and amount,
  // so "1,000" reads the same as "1000" and "5277" finds the phone.
  if (queryDigits.length >= LIVE_LEDGER_SEARCH_MIN_CHARS) {
    const phone = digitsOnly(field(entry, 'customerPhone'));
    if (phone && !isPlaceholder(field(entry, 'customerPhone'))
      && phoneForms(phone).some((form) => phoneForms(queryDigits).some((q) => form.includes(q)))) return true;
    if (amount !== null && digitsOnly(String(amount)).includes(queryDigits)) return true;
  }
  // The phonetic matcher for Roman-Urdu spelling variants, the same
  // one the ledger's own search already uses for names.
  const customerName = field(entry, 'customerName');
  if (typeof customerName === 'string' && !isPlaceholder(customerName)
    && fuzzyCustomerNameMatches({ name: customerName }, search.query)) return true;
  const paidBy = field(entry, 'paidBy');
  if (typeof paidBy === 'string' && paidBy && !isPlaceholder(paidBy)
    && fuzzyCustomerNameMatches({ name: paidBy }, search.query)) return true;
  return false;
}

/**
 * The entries matching the live search, in the same order they
 * arrived in. With an inactive search every entry is kept, in the
 * same order. The input list and its entries are never mutated —
 * the result is a new array.
 */
export function searchLedgerLive(transactions, query) {
  const list = Array.isArray(transactions) ? transactions : [];
  const search = normalizeLiveLedgerSearch(query);
  if (!search.active) return [...list];
  return list.filter((entry) => liveLedgerSearchMatches(entry, search.query));
}

/**
 * Count and total of the matched entries, following the ledger's own
 * rule: voided rows are history, not collected cash, so they count
 * towards neither. A non-numeric amount contributes nothing to the
 * total. The total is in rupees.
 */
export function ledgerLiveSearchSummary(entries) {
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
 * The live line for the summary bar: the typed text, the count, and
 * the total in PKR — '"raj": 3 entries · PKR 4,500 total'.
 */
export function ledgerLiveSearchSummaryText(entries, query) {
  const summary = ledgerLiveSearchSummary(entries);
  const search = normalizeLiveLedgerSearch(query);
  const entriesWord = summary.count === 1 ? 'entry' : 'entries';
  return `"${search.query}": ${summary.count} ${entriesWord} · ${formatLiveLedgerPkrTotal(summary.total)} total`;
}

/** The plain message for a live search that matches nothing. */
export function ledgerLiveSearchEmptyText(query) {
  const search = normalizeLiveLedgerSearch(query);
  if (!search.active) return 'No recorded payments match these filters.';
  return `No entries match "${search.query}".`;
}
