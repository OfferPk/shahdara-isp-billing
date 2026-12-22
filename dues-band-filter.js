/*
 * Plan 469 — Find customers by dues band.
 *
 * The owner wants the customers who owe a lot — everyone over
 * Rs 2,000, say — but the customer list could not be filtered by
 * how much is owed, so the big dues had to be found by opening
 * profiles one by one. This module is the missing piece: one
 * dues-band filter with four bands that lists every customer whose
 * dues fall inside the chosen band, with name, mohalla, and dues.
 *
 * The four bands, in plain words, with the boundary in exact cents
 * so a half-rupee never lands in the wrong band:
 *
 * - none: owes nothing (dues are zero).
 * - up-to-1000: owes up to Rs 1,000 (more than zero, at most
 *   Rs 1,000 — a customer owing exactly Rs 1,000 sits here).
 * - 1001-2000: owes Rs 1,001 to Rs 2,000 (more than Rs 1,000, at
 *   most Rs 2,000 — a customer owing exactly Rs 2,000 sits here).
 * - over-2000: owes more than Rs 2,000.
 *
 * The dues figure is the sheet's own figure — the allocation
 * engine's positive bill balances summed over the customer's bills,
 * read through the Plan 452 status filter's dues helper, never
 * re-derived here. A manual baqaya is a separate record the sheet
 * does not display, so it is not part of this figure; the card and
 * the band agree exactly, the same rule the status filter uses.
 * The band total is the sum of the listed customers' dues, in
 * cents, so the sheet's total and this module's total agree.
 *
 * The module is pure and reads only: it takes customer records and
 * the context the sheet already computes (the allocation engine)
 * and returns the band, the match, or the total. It never changes
 * any customer, bill, or payment record, adds no new field, and
 * keeps no store.
 */

// The dues figure the sheet shows, reused from the Plan 452 status
// filter — the allocation engine's positive balanceDueCents summed
// over the customer's bills.
import { customerStatusDuesCents } from './customer-status-filter.js';

// Plan 469: the four bands, in the order the sheet shows them.
export const DUES_BAND_FILTERS = Object.freeze([
  'none',
  'up-to-1000',
  '1001-2000',
  'over-2000',
]);

// Band edges in exact integer cents — a half-rupee due (Rs 1,000.50)
// sits above Rs 1,000, never in the up-to-1000 band.
const UP_TO_1000_MAX_CENTS = 100000;
const BAND_2000_MAX_CENTS = 200000;

const foldDigits = (s) => String(s).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
const cleanText = (v) => (typeof v === 'string' ? v.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u00ad]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');
// A pasted bracket wrapper is view only: '[C9001].' is C9001, while a
// name like '<House>' or 'House (Shop)' is never unwrapped.
const stripBracket = (s) => { let t = cleanText(s).replace(/[.!,،۔]+$/g, ''); while (/^[[({].*[\])}]$/.test(t)) t = t.slice(1, -1).trim().replace(/[.!,،۔]+$/g, ''); return t; };
// 'null/unknown' is one compound placeholder (n/a stays one token);
// a real Urdu or English name never is.
const PLACEHOLDER_WORDS = new Set(['null', 'undefined', 'unknown', 'none', 'na', 'n/a', '-', '--', '...']);
const isCompoundPlaceholder = (s) => { const parts = stripBracket(s).toLowerCase().replace(/n\/a/g, ' na ').split(/[\s/|,;]+/).map((w) => w.replace(/^[.!,،۔-]+|[.!,،۔-]+$/g, '')).filter(Boolean); return parts.length > 1 && parts.every((w) => PLACEHOLDER_WORDS.has(w)); };
const flagOn = (v) => v === true || v === 1 || v === 2 || (typeof v === 'string' && ['true', 'yes', 'y', '1', 'on', 'enabled', 'ہاں', 'haan'].includes(stripBracket(v).toLowerCase()));
// A damaged row whose fields throw on read is skipped, never a crash.
const safeGet = (o, key) => { try { return o?.[key]; } catch { return undefined; } };
// Deleted/cancelled/archived/opt-out customers are never listed or
// totalled in a band, whichever surface asks.
const isGone = (o) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return true;
  if (['deleted', 'cancelled', 'canceled', 'archived', 'optOut', 'optedOut', 'isDeleted'].some((key) => flagOn(safeGet(o, key)))) return true;
  const goneWords = ['deleted', 'cancelled', 'canceled', 'archived', 'opt-out', 'optout', 'opted-out', 'optedout', 'حذف-شدہ', 'منسوخ-شدہ'];
  const goneValue = (v) => { const t = stripBracket(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!,،۔]+$/g, ''); return goneWords.includes(t) || t.split(/[-/|]+/).some((w) => goneWords.includes(w)); };
  return ['status', 'state'].some((key) => goneValue(safeGet(o, key)));
};
// The cents figure is a number (Plan 469 pin: a string figure is
// unusable and reads as nothing owed); booleans are never money. A
// sub-cent fraction rounds to the nearest cent, as pinned.
const centsValue = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const wholeCents = (v) => { const c = centsValue(v); return c === null || c <= 0 ? 0 : Math.round(c); };
// A throwing allocation lookup reads as nothing owed, never a crash.
const safeDuesCents = (customer, allocations) => {
  try { return wholeCents(customerStatusDuesCents(customer, allocations)); }
  catch { return 0; }
};
// The same customer stored twice under a case/zero-width/Urdu-digit
// id variant is one customer, listed and totalled once.
const PLACEHOLDER_IDS = new Set(['null', 'undefined', 'n/a', 'na', '-', '--', '—', '–', '...', 'unknown', 'none']);
const idKey = (customer) => {
  let raw = safeGet(customer, 'id');
  const usable = (v) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && stripBracket(v) && !PLACEHOLDER_IDS.has(stripBracket(v).toLowerCase()) && !isCompoundPlaceholder(v));
  if (!usable(raw)) raw = usable(safeGet(customer, 'customerId')) ? safeGet(customer, 'customerId') : safeGet(customer, 'customer_id');
  const s = typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : stripBracket(raw);
  const folded = foldDigits(s).toLowerCase();
  if (PLACEHOLDER_IDS.has(folded.replace(/[.!,،۔]+$/g, '')) || isCompoundPlaceholder(s)) return '';
  // 7, 007 and 7.0 are the same stored customer, listed once.
  const numeric = /^(\d+)(?:\.0+)?$/.exec(folded);
  return numeric ? numeric[1].replace(/^0+(?=\d)/, '') : folded;
};

/** Unknown, blank, or missing values fall back to the full list. */
export function normalizeDuesBandFilter(value) {
  const raw = foldDigits(cleanText(typeof value === 'string' ? value.normalize('NFKC') : '')).replace(/[\u066c,]/g, '');
  // Urdu band words the sheet may paste back, digits folded first.
  if (/بقایا\s*نہیں|کوئی\s*بقایا/.test(raw)) return 'none';
  if (raw.includes('1001') && raw.includes('2000') && raw.includes('تا')) return '1001-2000';
  if (raw.includes('2000') && raw.includes('اوپر')) return 'over-2000';
  if (raw.includes('1000') && raw.includes('تک')) return 'up-to-1000';
  const id = stripBracket(raw.replace(/^["']+|["']+$/g, ''))
    .toLocaleLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/,/g, '').replace(/\/-$/g, '')
    .replace(/(^|[\s-])(rs\.?|pkr|rupees?|روپے)(?=[\s-]|$)/g, ' ').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (id === 'zero' || id === 'no-dues' || id === 'nothing' || id === 'owes-nothing') return 'none';
  if (id === 'under-1000' || id === 'below-1000') return 'up-to-1000';
  if (id === 'above-2000') return 'over-2000';
  if (id === 'upto-1000' || id === 'upto1000') return 'up-to-1000';
  if (id === 'over2000') return 'over-2000';
  if (id === '1001to2000') return '1001-2000';
  return DUES_BAND_FILTERS.includes(id) ? id : 'all';
}

/** The label the sheet shows for one band. */
export function duesBandFilterLabel(filter) {
  switch (normalizeDuesBandFilter(filter)) {
    case 'none': return 'Owes nothing';
    case 'up-to-1000': return 'Up to Rs 1,000';
    case '1001-2000': return 'Rs 1,001–2,000';
    case 'over-2000': return 'Over Rs 2,000';
    default: return 'All';
  }
}

/**
 * Which band does one dues figure fall in? The figure is in cents;
 * a missing or unusable figure is nothing owed. Zero (or less)
 * is the nothing band; the edges are inclusive at the top, so
 * exactly Rs 1,000 is up-to-1000 and exactly Rs 2,000 is
 * 1001-2000.
 */
export function duesBandForCents(duesCents) {
  const cents = wholeCents(duesCents);
  if (cents <= 0) return 'none';
  if (cents <= UP_TO_1000_MAX_CENTS) return 'up-to-1000';
  if (cents <= BAND_2000_MAX_CENTS) return '1001-2000';
  return 'over-2000';
}

/**
 * Does one customer belong to the chosen band? The context carries
 * what the sheet already computes: the allocation engine — never a
 * clock or storage. An unknown filter is the full list.
 */
export function duesBandFilterMatches(customer, filter, context = {}) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer) || isGone(customer)) return false;
  const wanted = normalizeDuesBandFilter(filter);
  if (wanted === 'all') return true;
  const duesCents = safeDuesCents(customer, safeGet(context, 'allocations') ?? null);
  return duesBandForCents(duesCents) === wanted;
}

/** The customers in the chosen band, in list order; a non-list is empty. */
export function filterCustomersByDuesBand(customers, filter, context = {}) {
  const raw = Array.isArray(customers) ? customers : [];
  const wanted = normalizeDuesBandFilter(filter);
  // Band match first, duplicate-id dedupe second: a duplicated row
  // outside the band must never hide its in-band copy, and the band
  // total still sums exactly the listed customers.
  const seen = new Set();
  return raw.filter((customer) => {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer) || isGone(customer)) return false;
    if (wanted !== 'all' && !duesBandFilterMatches(customer, wanted, context)) return false;
    const key = idKey(customer);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The band total: the sum of the listed customers' dues, in cents.
 * The total of a band equals the sum of the dues of exactly the
 * customers the band lists — a band with nobody in it totals zero,
 * never a blank.
 */
export function duesBandTotalCents(customers, filter, context = {}) {
  const listed = filterCustomersByDuesBand(customers, filter, context);
  let total = 0;
  for (const customer of listed) {
    total += safeDuesCents(customer, safeGet(context, 'allocations') ?? null);
    if (total > Number.MAX_SAFE_INTEGER) return Number.MAX_SAFE_INTEGER;
  }
  return total;
}
