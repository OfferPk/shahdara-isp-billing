// Plan 446 — Quick Collect mohalla filter for the customer list:
// the picker covers every mohalla at once, so on a day spent in
// one mohalla the operator scrolls past everyone else. One filter
// on that list: choose a mohalla, see exactly its customers with
// dues, in name order; clear it and the full list returns.
//
// What already exists, and what this plan does NOT rebuild: the
// canonical mohalla list already exists (the app's own list, the
// single source of truth — the caller passes it in, so it is never
// copied here), and the picker already lists customers with dues.
// This module adds only the missing piece: matching a picker entry
// to a chosen mohalla and narrowing the list to it. It filters
// only and it changes nothing: it never changes any bill, payment,
// or customer record, adds no new field, and holds no store of its
// own. Pure: the caller supplies the entries, the chosen mohalla
// and the list, and the module never reads storage, the clock, or
// the network, and never mutates an input.
//
// Matching is by cleaned key, so spelling variants fold together:
// "Bani", "BANII" and "MOHALLA BANI" are the same mohalla, and an
// entry whose record carries only the legacy area field is still
// found through that field. The three old-spelling foldings mirror
// the canonical list's own table, so a customer stored under an old
// spelling is still found. A blank mohalla means the full list —
// clearing the filter returns to every customer. An entry with no
// recorded mohalla or area never matches a chosen mohalla — except
// 'Unassigned' (QC-4), which is exactly the filter for mohalla-less
// entries: it matches entries with no recorded mohalla or area, as
// well as entries recorded under the literal 'Unassigned' area.

// Collapse whitespace and trim, so "  Bani  " and "Bani" compare
// equal. Lowercased throughout: this is the comparison key, not
// display text.
function cleanKey(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldMohallaDigits(String(value).normalize('NFKC'))
    // Arabic-script variants are the same letters in Urdu dress:
    // ي/ى for ی, ك for ک, ة for ہ — بني and بنی are one mohalla.
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ہ').replace(/ه/g, 'ہ')
    .replace(/[\u0640\u200C\u200D]/g, '')
    .replace(/[\u0000-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
    .replace(/\s+/gu, ' ').trim().toLocaleLowerCase('en');
}
const MOHALLA_PLACEHOLDERS = new Set([
  'n/a', 'na', 'unknown', 'tbd', '-', '--', '---', '...', 'none', 'null',
  'undefined', 'not set', 'not-set', 'n.a.', 'n.a', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not-recorded',
]);
function foldMohallaDigits(text) {
  return text.replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.codePointAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.codePointAt(0) - 0x09E6))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10));
}
// A dues figure counts only as a real number or strict grouped /
// Urdu-digit text: hex, exponent, boolean and array spellings are
// not rupees the picker ever recorded.
function mohallaStrictFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let folded = foldMohallaDigits(value).replace(/[．٫]/g, '.').replace(/\u0640/g, '')
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة|ه/g, 'ہ').trim();
  for (let i = 0; i < 3; i += 1) {
    folded = folded.replace(/^(?:pkr\s*(?:\/-)?|rs\.?|rupees?|روپے|روپیہ)\s*:?\s*/i, '')
      .replace(/[\s]*(?:pkr|rs\.?|rupees?|روپے|روپیہ|\/-)\s*:?\s*$/i, '').trim();
  }
  // A typed lakh/hazar figure is that many of the figure before
  // it; ڈیڑھ is one and a half of the unit.
  const word = /^(.+?)\s*(لاکھ|ہزار|سو|lakhs?|lac|hazar|thousands?|hundreds?)$/i.exec(folded);
  if (word) {
    const inner = word[1].trim() === 'ڈیڑھ' ? 1.5 : word[1].trim() === 'ڈھائی' ? 2.5 : mohallaStrictFigure(word[1]);
    const mult = /لاکھ|lakh|lac/i.test(word[2]) ? 100000 : /سو|hundred/i.test(word[2]) ? 100 : 1000;
    return inner === null ? null : inner * mult;
  }
  // Grouping must be western (1,500) or lakh (1,50,000) style; a
  // damaged grouping is not a figure the picker recorded.
  const grouped = /^[-+]?(\d[\d,\u066C\s]*\d|\d)(?:\.\d+)?$/.test(folded);
  if (/[,\u066C\s]/.test(folded.replace(/^[-+]/, ''))) {
    const intPart = folded.replace(/^[-+]/, '').split('.')[0];
    const parts = intPart.split(/[,\u066C\s]+/);
    const western = parts[0].length <= 3 && parts.slice(1).every((x) => x.length === 3);
    const lakh = parts[0].length <= 2 && parts[parts.length - 1].length === 3
      && parts.slice(1, -1).every((x) => x.length === 2);
    if (!grouped || !(western || lakh)) return null;
  }
  folded = folded.replace(/[,\u066C\s]/g, '');
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(folded)) return null;
  const n = Number(folded);
  return Number.isFinite(n) ? n : null;
}
function mohallaDuesFigure(value) {
  const n = mohallaStrictFigure(value);
  if (n === null || n <= 0 || n > 999999999) return 0;
  // Sub-paisa figures are damaged, never rounded into a total.
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 0;
  return n;
}
function mohallaIsPlaceholder(text) {
  const clean = String(text || '').replace(/[!.,:،۔;]+$/, '');
  if (MOHALLA_PLACEHOLDERS.has(clean)) return true;
  // A compound placeholder (N/A / نامعلوم) is still no value.
  const parts = (clean.includes(' / ') ? clean.split(/\s+\/\s+|\s+-\s+/) : clean.split(/\s*\/\s*|\s+-\s+/)).filter(Boolean);
  return parts.length > 1 && parts.every((part) => MOHALLA_PLACEHOLDERS.has(part.replace(/[!.,:،۔;]+$/, '')));
}
// The cents field is its own money field, read separately when the
// rupee dues figure is damaged or its getter throws; never added.
function mohallaEntryDues(entry) {
  const raw = mohallaReadAny(entry, ['totalDues', 'total_dues']);
  const strict = mohallaStrictFigure(raw);
  if (strict !== null && strict >= 0 && Math.abs(strict * 100 - Math.round(strict * 100)) <= 1e-6) {
    return mohallaDuesFigure(raw);
  }
  const cents = mohallaStrictFigure(mohallaReadAny(entry, ['totalDuesCents', 'total_dues_cents', 'duesCents', 'dues_cents']));
  if (cents === null || !Number.isInteger(cents) || cents <= 0 || cents > 99999999900) return 0;
  return cents / 100;
}
// A fresh copy that skips a throwing field instead of crashing the
// whole filtered list on one damaged record.
function mohallaSafeCopy(entry) {
  const copy = {};
  let keys = [];
  try { keys = Object.keys(entry); } catch { return copy; }
  for (const key of keys) {
    try { copy[key] = entry[key]; } catch { /* damaged field rides as absent */ }
  }
  return copy;
}
// Throwing field reads are missing fields, never a crash.
function mohallaSafeRead(entry, field) {
  try { return entry?.[field]; } catch { return undefined; }
}
// Alternate keys are read past a throwing or absent primary.
function mohallaReadAny(entry, fields) {
  for (const field of fields) {
    const v = mohallaSafeRead(entry, field);
    if (v === undefined || v === null || v === '') continue;
    // A placeholder primary is no value: the alternate key counts.
    if (typeof v === 'string' && mohallaIsPlaceholder(cleanKey(v))) continue;
    return v;
  }
  return undefined;
}
// A mohalla may ride as a plain name or as a { name } record from
// an import; both name the same mohalla, a throwing field is absent.
function mohallaNameOf(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const raw = mohallaReadAny(value, ['name', 'mohalla', 'mohalla_name', 'value', 'label']);
    if (typeof raw === 'string' || typeof raw === 'number') return String(raw).trim();
  }
  return '';
}
function mohallaArchived(entry) {
  for (const field of ['archived', 'isArchived', 'is_archived', 'deleted', 'isDeleted', 'is_deleted', 'cancelled', 'isCancelled', 'is_canceled', 'canceled', 'voided', 'isVoided', 'is_voided', 'void', 'gone', 'inactive', 'isInactive']) {
    const v = mohallaSafeRead(entry, field);
    if (v === true || v === 1) return true;
    if (typeof v === 'string' && ['true', 'yes', 'y', '1', 'archived', 'deleted', 'cancelled', 'voided', 'void', 'gone', 'inactive', 'ہاں', 'جی ہاں', 'منسوخ', 'ختم', 'بند'].includes(cleanKey(v).replace(/[!.,:،۔;]+$/, ''))) return true;
  }
  return ['archived', 'deleted', 'inactive', 'cancelled', 'canceled', 'void', 'voided', 'gone', 'removed', 'closed', 'منسوخ', 'حذف', 'ختم', 'بند']
    .some((word) => [mohallaSafeRead(entry, 'status'), mohallaSafeRead(entry, 'state')]
      .some((v) => cleanKey(v).replace(/[!.,:،۔;]+$/, '') === word));
}
// The dedupe identity of an entry, or '' for a ghost row: a
// placeholder id or name is no customer, and a leading-zero or
// bidi-wrapped numeric id is the same customer as the plain one.
function mohallaEntryIdentity(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return '';
  const id = cleanKey(mohallaReadAny(entry, ['id', 'customer_id', 'customerId']));
  const name = cleanKey(mohallaReadAny(entry, ['name', 'customer_name', 'customerName', 'fullName', 'full_name']));
  if (!id || !name || mohallaIsPlaceholder(id) || mohallaIsPlaceholder(name)) return '';
  // #12, 12, CUST-013 and cust_13 are the same customer twice over.
  return id.replace(/^#+/, '').replace(/[-_\s]+/g, '')
    .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
}

const MOHALLA_KEY_ALIASES = Object.freeze({ bani: 'banii', kishti: 'kishtii', chamyaa: 'chamyaaa' });

/**
 * Comparison key for a mohalla value: cleaned, lowercased, with
 * the leading generic "Mohalla" word stripped, since it is not
 * part of a mohalla's identity. Blank values give an empty key.
 */
export function quickCollectMohallaFilterKey(value) {
  const rawText = cleanKey(mohallaNameOf(value) || value);
  if (!rawText) return '';
  // A placeholder mohalla is no mohalla: it belongs to the
  // Unassigned filter, never to a mohalla of its own.
  if (mohallaIsPlaceholder(rawText)) return 'unassigned';
  // Punctuation wrapping a name — (Bani), Bani. — names the mohalla.
  const text = rawText.replace(/^[()\[\]{}<>.,!؟?۔،;:'"]+|[()\[\]{}<>.,!؟?۔،;:'"]+$/g, '').trim();
  if (!text) return 'unassigned';
  const stripped = text
    .replace(/^(?:mohalla|mohalaa|محلہ|محله)[\s:\-\/|،,]+/u, '')
    .replace(/[\s:\-\/|،,]+(?:mohalla|mohalaa|محلہ|محله)$/u, '');
  if (!stripped || ['mohalla', 'mohalaa', 'محلہ', 'محله'].includes(stripped)) return 'unassigned';
  const key = stripped;
  if (mohallaIsPlaceholder(key)) return 'unassigned';
  return MOHALLA_KEY_ALIASES[key] ?? key;
}

/**
 * The canonical list entry for a chosen mohalla value, or null
 * when the value is blank or matches no entry in the list. The
 * returned spelling is the list's own spelling, so the filter
 * always shows the standard form.
 */
export function resolveQuickCollectMohallaFilter(value, mohallaList) {
  const key = quickCollectMohallaFilterKey(value);
  if (!key) return null;
  const list = Array.isArray(mohallaList) ? mohallaList : [];
  for (const entry of list) {
    const name = mohallaNameOf(entry);
    if (!name) continue;
    if (quickCollectMohallaFilterKey(name) === key) return name;
  }
  return null;
}

// The mohalla an entry belongs to: the record's own mohalla first,
// the legacy area field second. The picker's own entries carry
// both; the lookup rows carry mohalla already resolved. An empty
// mohalla falls back to area — a blank field is no mohalla at all.
function entryMohalla(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return '';
  const mohalla = mohallaNameOf(mohallaReadAny(entry, ['mohalla', 'mohalla_name', 'mohallaName']));
  // A placeholder mohalla is no mohalla: the legacy area still counts.
  if (mohalla && quickCollectMohallaFilterKey(mohalla) !== 'unassigned') return mohalla;
  const area = mohallaNameOf(mohallaReadAny(entry, ['area', 'area_name', 'areaName']));
  if (area) return area;
  return mohalla;
}

/**
 * True when the entry belongs to the chosen mohalla — or when no
 * mohalla is chosen at all, in which case every entry passes.
 */
export function quickCollectMohallaFilterMatches(entry, mohalla) {
  const key = quickCollectMohallaFilterKey(mohalla);
  if (!key) return true;
  if (!entry || typeof entry !== 'object') return false;
  const entryKey = quickCollectMohallaFilterKey(entryMohalla(entry));
  // QC-4: 'Unassigned' is a real filter value — it matches entries
  // with no recorded mohalla or area, as well as entries recorded
  // under the literal 'Unassigned' area. Any other chosen mohalla
  // still never matches a mohalla-less entry.
  if (key === 'unassigned') return !entryKey || entryKey === 'unassigned';
  return entryKey === key;
}

function customerNumberOrZero(entry) {
  const rawNumber = mohallaReadAny(entry, ['customerNumber', 'customer_number']);
  const number = mohallaStrictFigure(typeof rawNumber === 'string' ? rawNumber.trim().replace(/^#/, '') : rawNumber);
  return number === null ? 0 : number;
}

function entryName(entry) {
  return cleanKey(mohallaReadAny(entry, ['name', 'customer_name', 'customerName', 'fullName', 'full_name']));
}

/**
 * Every entry in the chosen mohalla, in name order (same name
 * twice lists both, the lower customer number first). The picker
 * itself lists by dues first, so the filtered list is re-sorted
 * here: a mohalla round is worked name by name. Archived entries
 * never appear, and entries without a usable id or name are
 * skipped, never guessed. A blank mohalla returns the full list in
 * its own order — the picker's dues-first order is left alone.
 * The input list is never mutated and every returned entry is a
 * fresh object, so the caller's list — and each entry's dues
 * figure — rides through unchanged.
 */
export function filterQuickCollectByMohalla(entries, mohalla) {
  const key = quickCollectMohallaFilterKey(mohalla);
  const matches = [];
  const seenIds = new Set();
  const pool = Array.isArray(entries) ? entries : [];
  let poolCount = 0;
  try { poolCount = pool.length; } catch { poolCount = 0; }
  for (let i = 0; i < poolCount; i += 1) {
    let entry;
    try { entry = pool[i]; } catch { continue; }
    if (!entry || typeof entry !== 'object' || mohallaArchived(entry)) continue;
    const id = mohallaEntryIdentity(entry);
    if (!id || seenIds.has(id)) continue;
    if (key && !quickCollectMohallaFilterMatches(entry, mohalla)) continue;
    seenIds.add(id);
    matches.push(mohallaSafeCopy(entry));
  }
  if (!key) return matches;
  matches.sort((a, b) => {
    const byName = entryName(a).localeCompare(entryName(b), 'en', { numeric: true });
    if (byName !== 0) return byName;
    return customerNumberOrZero(a) - customerNumberOrZero(b);
  });
  return matches;
}

/** Summary line for the picker, as HTML: how many customers, and in
 *  which mohalla. The mohalla is operator data and is ESCAPED (it is
 *  interpolated into the string, so it must never reach the DOM raw).
 *  The pending PKR, when present, rides bold in a <strong> (QC list
 *  polish, 2026-12-05, item 6). Set with innerHTML, never textContent.
 *  No trailing period (same polish). */
export function quickCollectMohallaFilterSummaryText(matches, mohalla, pendingPkr, labels = {}) {
  const count = Array.isArray(matches) ? matches.length : 0;
  const rawPlace = mohallaNameOf(mohalla).normalize('NFKC')
    .replace(/\u0640/g, '')
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\uFEFF]/g, ' ')
    .replace(/\s+/gu, ' ').trim();
  const place = quickCollectMohallaFilterKey(rawPlace) === 'unassigned' ? (labels.unassigned || 'Unassigned') : rawPlace;
  // QC picker overflow item 2 (2026-11-19): the pending PKR rides here
  // now that the option labels are count-only ("All (8)" fits the
  // 154px select; "All (8 · PKR 13,500)" clipped at every readable
  // size). The PKR is the pool total when no mohalla is active, the
  // row's own total when one is. Omitted when absent or zero, so the
  // old callers' strings are unchanged.
  const pkr = mohallaDuesFigure(pendingPkr);
  const money = pkr > 0 ? ` · <strong>PKR ${Math.round(pkr).toLocaleString('en-PK')}</strong>` : '';
  const tpl = count === 0 ? (place ? labels.summaryNonePlace : labels.summaryNone)
    : count === 1 ? (place ? labels.summaryOnePlace : labels.summaryOne)
    : (place ? labels.summaryManyPlace : labels.summaryMany);
  const fallback = count === 0 ? (place ? 'No customers in {place}' : 'No customers')
    : count === 1 ? (place ? '1 customer in {place}' : '1 customer')
    : (place ? '{count} customers in {place}' : '{count} customers');
  return `${escapeHtml((tpl || fallback).replace('{count}', count).replace('{place}', place))}${money}`;
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * QC-4 — Pending counts per mohalla, from the same pool the picker
 * lists: one row per canonical mohalla (a row with nothing pending
 * reads 0, never disappears), plus an 'Unassigned' row when any entry
 * has no recorded mohalla or area (entries recorded under the literal
 * 'Unassigned' area fold into it), plus any non-canonical mohalla found
 * in the pool. The selected mohalla is always listed, at 0 when the
 * pool narrowed past it, so the option never vanishes under the
 * operator. Rows are ordered by dues first, not by the list (Quick
 * Collect CSS tightening, user instruction 2026-11-13; parent decision
 * D1): rows with pending dues first, highest PKR first, ties broken by
 * the fixed mohalla-number order; rows with no dues sit at the bottom,
 * in numbered order, with Unassigned last. A mohalla the pool has never
 * seen (an "extra") has no numbered rank: it sorts by PKR inside the
 * active group and by name inside the (0) group. The selected-if-missing
 * row is built with count 0, so it always lands in the (0) group under
 * the same rules. A row is { mohalla, key, count, pendingPkr };
 * pendingPkr is the sum of the row's entries' totalDues (rupees, bills
 * plus baqaya — the picker's own shared total). Archived entries and
 * entries without an id or name are skipped, exactly like the filter,
 * so the rows always add up to the pool: every entry counted exactly
 * once, and no count ever disagrees with the list its mohalla
 * produces. The input list is never mutated and every row is a fresh
 * object.
 *
 * @param {Array<Object>} entries - picker-pool entries
 * @param {Array<string>} mohallaList - the canonical mohalla list
 * @param {string} [selected=''] - the mohalla currently chosen
 * @returns {{ rows: Array<{mohalla: string, key: string, count: number, pendingPkr: number}>, totalCount: number, totalPendingPkr: number }}
 */
export function quickCollectMohallaPendingCounts(entries, mohallaList, selected = '') {
  const list = (Array.isArray(mohallaList) ? mohallaList : [])
    .map((entry) => mohallaNameOf(entry))
    .filter((entry) => entry !== '');
  const rowsByKey = new Map();
  const rows = [];
  for (const entry of list) {
    const key = quickCollectMohallaFilterKey(entry);
    if (!key || rowsByKey.has(key)) continue;
    const row = { mohalla: entry, key, count: 0, pendingPkr: 0 };
    rowsByKey.set(key, row);
    rows.push(row);
  }
  let unassigned = null;
  const extras = [];
  const extrasByKey = new Map();
  let totalCount = 0;
  let totalPendingPkr = 0;
  const countedIds = new Set();
  const pool = Array.isArray(entries) ? entries : [];
  let poolCount = 0;
  try { poolCount = pool.length; } catch { poolCount = 0; }
  for (let i = 0; i < poolCount; i += 1) {
    let entry;
    try { entry = pool[i]; } catch { continue; }
    if (!entry || typeof entry !== 'object' || mohallaArchived(entry)) continue;
    const id = mohallaEntryIdentity(entry);
    if (!id || countedIds.has(id)) continue;
    countedIds.add(id);
    totalCount += 1;
    const pkr = mohallaEntryDues(entry);
    totalPendingPkr += pkr;
    const key = quickCollectMohallaFilterKey(entryMohalla(entry));
    if (!key || key === 'unassigned') {
      if (!unassigned) {
        unassigned = { mohalla: 'Unassigned', key: 'unassigned', count: 0, pendingPkr: 0 };
      }
      unassigned.count += 1;
      unassigned.pendingPkr += pkr;
      continue;
    }
    if (rowsByKey.has(key)) {
      const row = rowsByKey.get(key);
      row.count += 1;
      row.pendingPkr += pkr;
      continue;
    }
    if (!extrasByKey.has(key)) {
      const row = { mohalla: String(entryMohalla(entry)).trim(), key, count: 0, pendingPkr: 0 };
      extrasByKey.set(key, row);
      extras.push(row);
    }
    const row = extrasByKey.get(key);
    row.count += 1;
    row.pendingPkr += pkr;
  }
  const allRows = [...rows];
  if (unassigned) allRows.push(unassigned);
  allRows.push(...extras);
  const selectedKey = quickCollectMohallaFilterKey(selected);
  if (selectedKey && !allRows.some((row) => row.key === selectedKey)) {
    const place = selectedKey === 'unassigned' ? 'Unassigned'
      : mohallaNameOf(selected).normalize('NFKC').replace(/\s+/gu, ' ').trim();
    allRows.push({ mohalla: place, key: selectedKey, count: 0, pendingPkr: 0 });
  }
  // Dues first (parent decision D1): active rows by pending PKR
  // descending, ties by the fixed mohalla-number order — the rows
  // array is built in that order, so its index IS the rank. Rows
  // with no dues sit at the bottom, in numbered order, Unassigned
  // last; extras (no rank) sort by PKR when active, by name when
  // at zero. The input order is never mutated: only this local
  // copy is sorted.
  const rankByKey = new Map();
  rows.forEach((row, index) => rankByKey.set(row.key, index));
  const rankOf = (row) => (rankByKey.has(row.key) ? rankByKey.get(row.key) : Number.POSITIVE_INFINITY);
  const byName = (a, b) => a.mohalla.localeCompare(b.mohalla, 'en');
  const byRankThenName = (a, b) => {
    const rankA = rankOf(a);
    const rankB = rankOf(b);
    if (rankA !== rankB) return rankA - rankB;
    return byName(a, b);
  };
  allRows.sort((a, b) => {
    const aActive = a.pendingPkr > 0;
    const bActive = b.pendingPkr > 0;
    if (aActive !== bActive) return aActive ? -1 : 1;
    if (aActive) {
      if (a.pendingPkr !== b.pendingPkr) return b.pendingPkr - a.pendingPkr;
      return byRankThenName(a, b);
    }
    const aUnassigned = a.key === 'unassigned';
    const bUnassigned = b.key === 'unassigned';
    if (aUnassigned !== bUnassigned) return aUnassigned ? 1 : -1;
    return byRankThenName(a, b);
  });
  return { rows: allRows, totalCount, totalPendingPkr };
}

/** A count label for one option: "12 · PKR 36,000", or just "12"
 *  when nothing is owed — a zero PKR figure is noise, never news. */
function quickCollectMohallaCountLabel(count, pendingPkr) {
  const pkr = Number(pendingPkr);
  if (Number.isFinite(pkr) && pkr > 0) return `${count} · PKR ${pkr.toLocaleString('en-PK')}`;
  return `${count}`;
}

/**
 * QC-4 — The mohalla filter options with their pending counts: "All"
 * first (shortest label, so it fits the native picker on one line —
 * Quick Collect CSS tightening, parent decision D2), carrying the whole
 * pool's count and PKR, then one option per counted row in row order.
 * The selected value is matched by key, so a variant spelling still
 * selects its canonical entry. Every value and label is escaped before
 * it reaches the page. A missing counts object renders only the All
 * option, never a crash.
 */
export function quickCollectMohallaFilterCountOptionsHtml(counts, selected, labels = {}) {
  const safe = counts && typeof counts === 'object' ? counts : {};
  const rawRows = mohallaSafeRead(safe, 'rows');
  const rows = Array.isArray(rawRows) ? rawRows : [];
  const totalCount = mohallaStrictFigure(mohallaReadAny(safe, ['totalCount', 'total_count'])) ?? 0;
  const totalPendingPkr = mohallaStrictFigure(mohallaReadAny(safe, ['totalPendingPkr', 'total_pending_pkr'])) ?? 0;
  const selectedKey = quickCollectMohallaFilterKey(selected);
  const safeTotal = Number.isFinite(totalCount) && totalCount > 0 ? Math.floor(totalCount) : 0;
  const options = [`<option value="">${escapeHtml((labels.allCount || 'All ({count})').replace('{count}', safeTotal))}</option>`];
  const seenOptionKeys = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const value = mohallaNameOf(mohallaReadAny(row, ['mohalla', 'name', 'mohalla_name']));
    if (!value) continue;
    const rowKey = quickCollectMohallaFilterKey(value);
    if (rowKey === 'unassigned' && value.toLowerCase() !== 'unassigned') continue;
    if (seenOptionKeys.has(rowKey)) continue;
    seenOptionKeys.add(rowKey);
    const rowCount = mohallaStrictFigure(mohallaSafeRead(row, 'count')) ?? 0;
    const safeCount = Number.isFinite(rowCount) && rowCount > 0 ? Math.floor(rowCount) : 0;
    const isSelected = selectedKey !== '' && rowKey === selectedKey;
    options.push(`<option value="${escapeHtml(value)}"${isSelected ? ' selected' : ''}>${escapeHtml(rowKey === 'unassigned' ? (labels.unassigned || value) : value)} (${safeCount})</option>`);
  }
  return options.join('');
}

/**
 * The mohalla filter options for the picker select, built from the
 * app's own mohalla list: "All mohallas" first, then one option
 * per list entry in list order. The selected value is matched by
 * key, so a variant spelling still selects its canonical entry.
 * Every value and label is escaped before it reaches the page.
 */
export function quickCollectMohallaFilterOptionsHtml(mohallaList, selected, labels = {}) {
  const list = Array.isArray(mohallaList) ? mohallaList : [];
  const selectedKey = quickCollectMohallaFilterKey(selected);
  const options = [`<option value="">${escapeHtml(labels.allMohallas || 'All mohallas')}</option>`];
  const seenKeys = new Set();
  for (const entry of list) {
    const value = mohallaNameOf(entry);
    if (!value) continue;
    const entryKey = quickCollectMohallaFilterKey(value);
    if (entryKey === 'unassigned' && value.toLowerCase() !== 'unassigned') continue;
    if (seenKeys.has(entryKey)) continue;
    seenKeys.add(entryKey);
    const isSelected = selectedKey !== '' && entryKey === selectedKey;
    options.push(`<option value="${escapeHtml(value)}"${isSelected ? ' selected' : ''}>${escapeHtml(entryKey === 'unassigned' ? (labels.unassigned || value) : value)}</option>`);
  }
  return options.join('');
}
