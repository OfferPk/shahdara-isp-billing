// Plan 187 (Plan 101-202) — Data Retention and Archive Policy.
//
// Old records pile up with no written rule for how long each kind is
// kept, when it is archived, and when it may be removed, so decisions
// are made ad hoc. This module stores the policy only: one rule per
// record kind, with the keep period entered by the owner, the archive
// action, and a review date.
//
// What this module is NOT, stated plainly:
//   - It is not a deletion. Writing a rule never deletes any record.
//   - It is not an archive. Writing a rule never archives anything.
//   - It is not an edit of any record. Writing a rule never changes
//     any existing record, bill, or payment; it only records the
//     policy the owner wrote.
//   - It is not a second copy of any record type. No bill, payment,
//     or other record is read or rewritten here; the policy stands
//     on its own and any actual deletion or archiving, when the
//     owner decides it, happens through its own flow, never here.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every record,
//     and the module never reads storage, the clock, or the network,
//     and never touches another record type.
//   - Unknown fields are dropped, so no bill, payment, customer, or
//     sending field can ever creep into a rule.
//   - Every record kind has at most one current rule: a second rule
//     for the same kind (case-insensitive) is refused outright, so a
//     kind can never quietly carry two conflicting policies.
//   - There is no edit function and no delete/archive function at
//     all: a rule is recorded or removed, never silently rewritten,
//     and nothing is ever deleted or archived by this module.

function text(value) {
  return cleanField(value);
}

const PLACEHOLDER_KEYS = new Set(['', 'na', 'notset', 'none', 'null', 'undefined', 'unknown', 'tbd']);
function foldDigits(value) {
  return value
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}
function foldFullwidth(value) {
  return value.replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
const PLACEHOLDER_TOKENS = new Set(['na', 'none', 'null', 'undefined', 'unknown', 'tbd', 'not', 'set', 'missing', 'empty', 'blank']);
function isCompoundPlaceholder(clean) {
  const tokens = clean.toLowerCase().replace(/\bn\s*\/\s*a\b/g, ' na ').split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((token) => PLACEHOLDER_TOKENS.has(token));
}
function cleanField(value) {
  if (typeof value !== 'string') return '';
  const cleaned = foldDigits(foldFullwidth(value))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF\u0640\u00ad]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PLACEHOLDER_KEYS.has(cleaned.toLowerCase().replace(/[^a-z0-9]/g, '')) || isCompoundPlaceholder(cleaned) ? '' : cleaned;
}
function safeGet(raw, key) {
  try { return raw[key]; } catch { return undefined; }
}
function idText(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value !== 0 ? String(value) : '';
  const clean = cleanField(value);
  return /^[+-]?0+$/.test(clean) ? '' : clean;
}
function canonicalKey(value) {
  return cleanField(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/(^|\D)0+(?=\d)/g, '$1');
}
function cleanName(value) {
  const cleaned = cleanField(value);
  return cleaned.length < 2 ? '' : cleaned;
}
function csvGuard(value) {
  const s = String(value ?? '');
  return /^[=+\-@|%\t\r]/.test(s.trimStart()) ? `'${s}` : s;
}


function lower(value) {
  return text(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsv(value) {
  return `"${csvGuard(value).replace(/"/g, '""')}"`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})$/.exec(foldDigits(foldFullwidth(value).trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2199 || month < 1 || month > 12) return false;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= maxDay;
}

function normalizeRetentionRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idText(safeGet(raw, 'id'));
  const kind = text(safeGet(raw, 'kind'));
  const keepPeriod = text(safeGet(raw, 'keepPeriod'));
  const archiveAction = text(safeGet(raw, 'archiveAction'));
  const rawDate = safeGet(raw, 'reviewDate');
  const reviewDate = typeof rawDate === 'string' ? foldDigits(foldFullwidth(rawDate).trim()).replace(/[\/.]/g, '-') : '';
  if (!id || !kind || !keepPeriod || !archiveAction) return null;
  if (!isStrictDate(reviewDate)) return null;
  return { id, kind, keepPeriod, archiveAction, reviewDate, note: text(safeGet(raw, 'note')) };
}

function normalizeRetentionRuleList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seenIds = new Set();
  const seenKinds = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    let item; try { item = raw[i]; } catch { continue; }
    const rule = normalizeRetentionRule(item);
    if (!rule) continue;
    if (seenIds.has(canonicalKey(rule.id))) continue;
    if (seenKinds.has(canonicalKey(rule.kind))) continue;
    seenIds.add(canonicalKey(rule.id));
    seenKinds.add(canonicalKey(rule.kind));
    out.push(rule);
  }
  return out;
}

function findRetentionRule(list, id) {
  const rules = normalizeRetentionRuleList(list);
  const wanted = canonicalKey(idText(id));
  return wanted ? rules.find((rule) => canonicalKey(rule.id) === wanted) || null : null;
}

function findRuleForKind(list, kind) {
  const rules = normalizeRetentionRuleList(list);
  const wanted = canonicalKey(kind);
  return wanted ? rules.find((rule) => canonicalKey(rule.kind) === wanted) || null : null;
}

function recordRetentionRule(list, raw) {
  const rules = normalizeRetentionRuleList(list);
  const rule = normalizeRetentionRule(raw);
  if (!rule) return rules;
  if (rules.some((item) => canonicalKey(item.id) === canonicalKey(rule.id))) return rules;
  if (rules.some((item) => canonicalKey(item.kind) === canonicalKey(rule.kind))) return rules;
  return [...rules, rule];
}

function removeRetentionRule(list, id) {
  const wanted = canonicalKey(idText(id));
  return normalizeRetentionRuleList(list).filter((rule) => !wanted || canonicalKey(rule.id) !== wanted);
}

function retentionRulesSorted(list) {
  return normalizeRetentionRuleList(list).sort((a, b) =>
    lower(a.kind) < lower(b.kind) ? -1 : lower(a.kind) > lower(b.kind) ? 1 : a.id < b.id ? -1 : 1,
  );
}

function retentionKinds(list) {
  const seen = new Map();
  for (const rule of normalizeRetentionRuleList(list)) {
    const key = canonicalKey(rule.kind);
    if (!seen.has(key)) seen.set(key, rule.kind);
  }
  return [...seen.values()].sort((a, b) => (lower(a) < lower(b) ? -1 : 1));
}

function overdueRetentionRules(list, today) {
  const folded = typeof today === 'string' ? foldDigits(foldFullwidth(today).trim()).replace(/[\/.]/g, '-') : '';
  if (!isStrictDate(folded)) return [];
  return retentionRulesSorted(list)
    .filter((rule) => rule.reviewDate < folded)
    .sort((a, b) => (a.reviewDate < b.reviewDate ? -1 : a.reviewDate > b.reviewDate ? 1 : lower(a.kind) < lower(b.kind) ? -1 : lower(a.kind) > lower(b.kind) ? 1 : 0));
}

function retentionRuleText(rule) {
  const entry = normalizeRetentionRule(rule);
  if (!entry) return '';
  const note = entry.note ? ` Note: ${entry.note}.` : '';
  return `Keep ${entry.kind} for ${entry.keepPeriod}. Archive action: ${entry.archiveAction}. Review by ${entry.reviewDate}.${note}`;
}

function retentionRuleSummaryText(list, today) {
  const rules = normalizeRetentionRuleList(list);
  if (!rules.length) return 'No retention rules recorded';
  const foldedToday = typeof today === 'string' ? foldDigits(foldFullwidth(today).trim()).replace(/[\/.]/g, '-') : '';
  if (!isStrictDate(foldedToday)) return `${rules.length} retention rule${rules.length === 1 ? '' : 's'} recorded`;
  const overdue = overdueRetentionRules(rules, today);
  if (!overdue.length) return `${rules.length} retention rule${rules.length === 1 ? '' : 's'} recorded, none overdue for review`;
  return `${rules.length} retention rule${rules.length === 1 ? '' : 's'} recorded, ${overdue.length} overdue for review`;
}

function retentionRuleHtml(rule) {
  const entry = normalizeRetentionRule(rule);
  if (!entry) return '';
  return `<p><strong>${escapeHtml(entry.kind)}</strong> — keep ${escapeHtml(entry.keepPeriod)}; archive action: ${escapeHtml(entry.archiveAction)}; review by ${escapeHtml(entry.reviewDate)}.${entry.note ? ` ${escapeHtml(entry.note)}` : ''}</p>`;
}

function retentionRuleAllHtml(list) {
  return retentionRulesSorted(list).map((rule) => retentionRuleHtml(rule)).join('');
}

function retentionRuleCsv(list) {
  const rows = [['id', 'kind', 'keepPeriod', 'archiveAction', 'reviewDate', 'note']];
  for (const rule of retentionRulesSorted(list)) {
    rows.push([rule.id, rule.kind, rule.keepPeriod, rule.archiveAction, rule.reviewDate, rule.note]);
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

function retentionRuleFilename() {
  return 'retention-rules.csv';
}

export {
  isStrictDate,
  normalizeRetentionRule,
  normalizeRetentionRuleList,
  findRetentionRule,
  findRuleForKind,
  recordRetentionRule,
  removeRetentionRule,
  retentionRulesSorted,
  retentionKinds,
  overdueRetentionRules,
  retentionRuleText,
  retentionRuleSummaryText,
  retentionRuleHtml,
  retentionRuleAllHtml,
  retentionRuleCsv,
  retentionRuleFilename,
};
