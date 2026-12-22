// Plan 219 (Plan 203-350) — Waiver reason catalogue.
//
// Waivers are written in free words ("helped him out", "good
// customer"), so the same reason is written many ways and waiver
// patterns cannot be counted. Approval limits (Plan 110) control who
// may waive, not why. This module is the catalogue only: one entry
// per standard waiver reason — a short code, a plain-words meaning,
// and a category — so operators pick a reason from the catalogue
// when recording a waiver, and waivers can be filtered and counted
// by catalogue reason.
//
// What this module is NOT, stated plainly:
//   - It is not a waiver. It grants no waiver, waives no fee, and
//     never rewrites any past waiver: a waiver recorded in free
//     words before the catalogue stays exactly as written, and
//     adding the catalogue never rewrites any existing waiver,
//     bill, or payment.
//   - It is not the approval limit (Plan 110). The Plan 110
//     approval-limits module was checked first: it holds who may
//     waive and how much, and this module never reads or
//     rewrites it. A catalogue code is a reason, not permission.
//   - It is not the late-fee waiver record (late-fee-waiver.js).
//     That SISP module holds the waiver itself, and this module
//     never reads or rewrites it: the counting functions take a
//     waiver list supplied by the caller and only read each
//     waiver's reason code, never changing a waiver.
//   - It is not any SISP/MD module. The corresponding SISP/MD
//     material was checked first: no standard waiver-reason
//     catalogue exists there, so this module adds only the
//     missing piece and never reads or rewrites an SISP/MD record.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every entry
//     and every waiver list, and the module never reads storage,
//     the clock, or the network, and never mutates an input.
//   - A catalogue entry with no code, no meaning, or no category
//     is refused outright. Codes are stored upper-cased and
//     trimmed, so "hardship" and "HARDSHIP" are the same reason
//     and can never become two reasons. Unknown fields are
//     dropped, so an entry can never grow a bill, payment, or
//     waiver field.
//   - A duplicate code is never rewritten: a re-save with a
//     different meaning also leaves the catalogue unchanged.
//     There is no edit function; only recording an entry and
//     removal.
//   - Counting is by catalogue code only. A waiver whose reason
//     code matches no catalogue entry is counted separately as
//     uncatalogued, never silently folded into a catalogue
//     reason, so the pattern the owner sees is honest.

// Frozen: a caller mutating the starter catalogue must never rewrite
// the reasons every other screen counts by.
export const WAIVER_REASON_STARTERS = Object.freeze([
  Object.freeze({ code: 'HARDSHIP', meaning: 'Customer facing genuine financial hardship', category: 'hardship' }),
  Object.freeze({ code: 'GOODWILL', meaning: 'Goodwill gesture for a loyal customer', category: 'goodwill' }),
  Object.freeze({ code: 'ERROR', meaning: 'Correction of a billing error', category: 'error correction' }),
]);


// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit months and dates, tatweel/bracket canonical text,
// compound placeholders, fallback fields, Rs/PKR amounts and safe
// flag spellings read plainly. Canonical exact values win first,
// ambiguous text refuses, pure Urdu is never a placeholder, a
// stored spelling is never rewritten, and absurd years refuse.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks2(value) {
  return String(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}
function unwrapText(value) {
  const raw = stripMarks2(foldFullwidthAscii(value)).trim();
  const hadLead = /^[\[\({]/.test(raw);
  const noLead = raw.replace(/^[\[\({\s]+/, '');
  return (hadLead ? noLead.replace(/[\]\)\}\s.\u06d4]+$/, '') : noLead.replace(/[.\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function flagOn2(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', '1', 'yes', 'on', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(unwrapText(value).toLowerCase());
}

function cleanText(value) {
  // Control, bidi and zero-width marks fold away so stored text can
  // never break a one-line display or hide characters. NFKC folds
  // fullwidth code/category text to the same reason.
  return typeof value === 'string'
    ? stripMarks2(value.normalize('NFKC')).replace(/[\u200b\u200e\u200f\u2060\ufeff\u202a-\u202e\u2066-\u2069]+/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const PLACEHOLDERS = new Set(['', '-', '\u2014', 'unknown', 'tbd', 'n/a', 'na', 'null', 'undefined', 'none', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '?']);
function isPlaceholder(text) {
  return PLACEHOLDERS.has(String(text ?? '').toLowerCase()) || isCompoundPlaceholder(String(text ?? ''));
}
function capText(text, cap) {
  return text.slice(0, cap).replace(/[\ud800-\udbff]$/, '').trim();
}

// A catalogue code is a short token, never free words: spaces or
// symbols would make counting by code guesswork again.
const WAIVER_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;
function cleanWaiverCode(value) {
  const code = unwrapText(cleanText(value)).toUpperCase();
  return WAIVER_CODE_RE.test(code) ? code : '';
}

export function normalizeWaiverReason(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const code = cleanWaiverCode(safeGet(raw, 'code'));
  const meaning = capText(cleanText(safeGet(raw, 'meaning') ?? safeGet(raw, 'description')), 160);
  const category = capText(cleanText(safeGet(raw, 'category') ?? safeGet(raw, 'group')), 60);
  if (!code || isPlaceholder(code) || !meaning || isPlaceholder(meaning)
    || !category || isPlaceholder(category)) return null;
  return { code, meaning, category };
}

export function normalizeWaiverReasonList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const clean = normalizeWaiverReason(raw);
    if (!clean || seen.has(clean.code)) continue;
    seen.add(clean.code);
    out.push(clean);
  }
  return out;
}

export function findWaiverReason(list, code) {
  const clean = normalizeWaiverReasonList(list);
  const wanted = cleanWaiverCode(code);
  return clean.find((entry) => entry.code === wanted) ?? null;
}

export function recordWaiverReason(list, entry) {
  const clean = normalizeWaiverReasonList(list);
  const next = normalizeWaiverReason(entry);
  if (!next) return clean;
  if (clean.some((item) => item.code === next.code)) return clean;
  return [...clean, next];
}

export function removeWaiverReason(list, code) {
  const wanted = cleanWaiverCode(code);
  if (!wanted) return normalizeWaiverReasonList(list);
  return normalizeWaiverReasonList(list).filter((entry) => entry.code !== wanted);
}

export function waiverReasonsSorted(list) {
  return normalizeWaiverReasonList(list).sort((a, b) => a.code.localeCompare(b.code));
}

export function waiverReasonsForCategory(list, category) {
  const query = unwrapText(cleanText(category)).toLowerCase();
  if (!query || query.length < 2) return [];
  return waiverReasonsSorted(list).filter((entry) =>
    entry.category.toLowerCase().includes(query),
  );
}

// A waiver, for counting, is any record carrying a reasonCode
// string. Only the reason code is read; the waiver itself is
// never changed, and a record with no usable code counts as
// uncatalogued rather than being guessed into a reason.
function waiverReasonCodeOf(waiver) {
  if (!waiver || typeof waiver !== 'object') return '';
  return cleanWaiverCode(safeGet(waiver, 'reasonCode') ?? safeGet(waiver, 'reason'));
}

// The same waiver record listed twice (a re-imported backup) counts
// once, by canonical id; a waiver with no usable id still counts.
function uniqueWaivers(waivers) {
  const list = Array.isArray(waivers) ? waivers : [];
  const seen = new Set();
  const out = [];
  for (const waiver of list) {
    const rawId = safeGet(waiver, 'id');
    const id = typeof rawId === 'string' ? unwrapText(cleanText(rawId)).toLowerCase() : '';
    if (id && !isPlaceholder(id)) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(waiver);
  }
  return out;
}

export function waiversForReason(waivers, code) {
  const wanted = cleanWaiverCode(code);
  if (!wanted || !Array.isArray(waivers)) return [];
  return uniqueWaivers(waivers).filter((waiver) => waiverReasonCodeOf(waiver) === wanted);
}

export function waiverReasonCounts(catalogue, waivers) {
  const entries = waiverReasonsSorted(catalogue);
  const list = uniqueWaivers(waivers);
  return entries.map((entry) => ({
    code: entry.code,
    meaning: entry.meaning,
    category: entry.category,
    count: list.filter((waiver) => waiverReasonCodeOf(waiver) === entry.code).length,
  }));
}

export function waiverReasonUncataloguedCount(catalogue, waivers) {
  const known = new Set(waiverReasonsSorted(catalogue).map((entry) => entry.code));
  const list = uniqueWaivers(waivers);
  return list.filter((waiver) => !known.has(waiverReasonCodeOf(waiver))).length;
}

export function waiverReasonSummary(catalogue, waivers) {
  const counts = waiverReasonCounts(catalogue, waivers);
  const total = counts.reduce((sum, row) => sum + row.count, 0);
  const uncatalogued = waiverReasonUncataloguedCount(catalogue, waivers);
  const used = counts.filter((row) => row.count > 0).length;
  const uncataloguedText = uncatalogued === 0
    ? 'none uncatalogued'
    : `${uncatalogued} uncatalogued`;
  return `${total} waiver(s) across ${used} catalogue reason(s) (${counts.length} reason(s) in catalogue), ${uncataloguedText}.`;
}

export function waiverReasonText(entry) {
  const clean = normalizeWaiverReason(entry);
  if (!clean) return 'No waiver reason.';
  return `${clean.code}: ${clean.meaning} (${clean.category}).`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function waiverReasonHtml(entry) {
  if (!normalizeWaiverReason(entry)) return '<p>No waiver reason.</p>';
  return `<p>${escapeHtml(waiverReasonText(entry))}</p>`;
}

export function waiverReasonAllHtml(entries) {
  const clean = Array.isArray(entries) ? waiverReasonsSorted(entries) : [];
  if (!clean.length) return '<p>No waiver reasons in the catalogue yet.</p>';
  const rows = clean.map((entry) =>
    `<tr><td>${escapeHtml(entry.code)}</td><td>${escapeHtml(entry.meaning)}</td><td>${escapeHtml(entry.category)}</td></tr>`,
  ).join('');
  return `<table><thead><tr><th>Code</th><th>Meaning</th><th>Category</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function csvCell(value) {
  let text = stripMarks2(String(value ?? '').normalize('NFKC'));
  // Spreadsheet formula guard: a meaning or category starting with
  // =, +, -, @ or a tab (fullwidth forms included) is text, never a
  // formula to run on open.
  if (/^\s*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function waiverReasonCsv(entries) {
  const clean = Array.isArray(entries) ? waiverReasonsSorted(entries) : [];
  const header = 'Code,Meaning,Category';
  const rows = clean.map((entry) => [
    entry.code, entry.meaning, entry.category,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function waiverReasonFilename() {
  return 'waiver-reasons.csv';
}
