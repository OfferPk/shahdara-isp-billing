// Data quality review round (Plan 347): one dated review round record per
// review, so data quality improves in visible rounds instead of scattered
// fixes. A round names its date and reviewer, the areas checked, the issues
// found with references, and the issues cleared. A round lists its issues
// found and cleared with counts that reconcile (found equals cleared plus
// still open), and issues never cleared in any round carry forward to the
// next round visibly. A round is a review event only: it never fixes data
// itself and never changes any customer, bill, or payment record. It is
// distinct from the warning shown while adding or editing a profile, which
// is untouched. Inputs are never mutated, and the module never reads
// storage, the clock, the network, or the page.

const DATA_QUALITY_REVIEW_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isDataQualityReviewLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validDataQualityReviewDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDataQualityReviewDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  let lastDay = DATA_QUALITY_REVIEW_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isDataQualityReviewLeapYear(year)) lastDay = 29;
  return day >= 1 && day <= lastDay;
}

const DATA_QUALITY_REVIEW_PLACEHOLDERS = new Set(['', 'n/a', 'na', '-', '--', 'not set', 'unknown', 'none', 'null', 'nil', 'tbd', '?', '.']);

function cleanDataQualityReviewText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

function isDataQualityReviewPlaceholder(value) {
  const text = cleanDataQualityReviewText(value).replace(/\u0640/g, '').toLowerCase();
  if (/^[\u2014\u2013-]+$/.test(text)) return true;
  const folded = text.replace(/[._]+/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[!?]+$/, '').trim();
  return DATA_QUALITY_REVIEW_PLACEHOLDERS.has(text) || DATA_QUALITY_REVIEW_PLACEHOLDERS.has(folded) || folded === 'n a';
}

function dataQualityReviewCanonicalKey(text) {
  const digits = text.replace(/,/g, '');
  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, '') : text.toLowerCase();
}

function dataQualityReviewIdText(value) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : cleanDataQualityReviewText(value);
  if (isDataQualityReviewPlaceholder(text)) return '';
  return dataQualityReviewCanonicalKey(text) === '0' ? '' : text;
}

function dataQualityReviewKey(value) {
  return dataQualityReviewCanonicalKey(dataQualityReviewIdText(value));
}

function normalizeDataQualityReviewDay(value) {
  const text = foldDataQualityReviewDigits(cleanDataQualityReviewText(value));
  const match = /^(\d{4})[-\/](\d{2})[-\/](\d{2})(?:[T ].*)?$/.exec(text);
  if (!match) return '';
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  const year = Number(match[1]);
  return year >= 1900 && year <= 2100 && validDataQualityReviewDay(day) ? day : '';
}

function foldDataQualityReviewDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function normalizeDataQualityReviewAreaList(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\n]/) : [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const text = cleanDataQualityReviewText(item);
    if (!text || isDataQualityReviewPlaceholder(text)) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export function normalizeDataQualityReviewIssue(raw) {
  try { return normalizeDataQualityReviewIssueInner(raw); } catch { return null; }
}

function normalizeDataQualityReviewIssueInner(raw) {
  if (typeof raw === 'string') {
    const text = cleanDataQualityReviewText(raw);
    if (!text) return null;
    const colon = text.indexOf(':');
    if (colon === -1) return isDataQualityReviewPlaceholder(text) || !dataQualityReviewIdText(text) ? null : { reference: text, description: '' };
    const reference = cleanDataQualityReviewText(text.slice(0, colon));
    if (!reference || !dataQualityReviewIdText(reference)) return null;
    const description = text.slice(colon + 1).trim();
    return { reference, description: isDataQualityReviewPlaceholder(description) ? '' : description };
  }
  if (!raw || typeof raw !== 'object') return null;
  const reference = dataQualityReviewIdText(raw.reference);
  if (!reference) return null;
  const description = cleanDataQualityReviewText(raw.description);
  return { reference, description: isDataQualityReviewPlaceholder(description) ? '' : description };
}

export function normalizeDataQualityReviewIssues(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split('\n') : [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = normalizeDataQualityReviewIssue(item);
    if (!clean) continue;
    const key = dataQualityReviewKey(clean.reference);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function normalizeDataQualityReviewCleared(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\n,]/) : [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    let reference = '';
    try {
      reference = typeof item === 'string' || typeof item === 'number'
        ? dataQualityReviewIdText(item)
        : dataQualityReviewIdText(item?.reference);
    } catch { continue; }
    if (!reference) continue;
    const key = dataQualityReviewKey(reference);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(reference);
  }
  return out;
}

export function normalizeDataQualityReview(raw) {
  try { return normalizeDataQualityReviewInner(raw); } catch { return null; }
}

function normalizeDataQualityReviewInner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = dataQualityReviewIdText(raw.id);
  const roundDate = normalizeDataQualityReviewDay(raw.roundDate);
  const reviewer = cleanDataQualityReviewText(raw.reviewer);
  const areasChecked = normalizeDataQualityReviewAreaList(raw.areasChecked);
  const issuesFound = normalizeDataQualityReviewIssues(raw.issuesFound);
  const issuesCleared = normalizeDataQualityReviewCleared(raw.issuesCleared);
  if (!id) return null;
  if (!roundDate) return null;
  if (!reviewer || isDataQualityReviewPlaceholder(reviewer)) return null;
  if (areasChecked.length === 0) return null;
  return { id, roundDate, reviewer, areasChecked, issuesFound, issuesCleared };
}

export function normalizeDataQualityReviewList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const clean = normalizeDataQualityReview(raw);
    if (!clean) continue;
    const key = dataQualityReviewKey(clean.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function recordDataQualityReview(list, round) {
  const known = normalizeDataQualityReviewList(list);
  const clean = normalizeDataQualityReview(round);
  if (!clean) return known;
  if (known.some((item) => dataQualityReviewKey(item.id) === dataQualityReviewKey(clean.id))) return known;
  return [...known, clean];
}

export function dataQualityReviewRoundFor(list, id) {
  const known = normalizeDataQualityReviewList(list);
  const wanted = dataQualityReviewKey(id);
  return wanted ? known.find((item) => dataQualityReviewKey(item.id) === wanted) ?? null : null;
}

export function dataQualityReviewCounts(round) {
  const clean = normalizeDataQualityReview(round);
  if (!clean) return { found: 0, cleared: 0, uncleared: 0 };
  const foundRefs = new Set(clean.issuesFound.map((issue) => dataQualityReviewKey(issue.reference)));
  let cleared = 0;
  for (const reference of clean.issuesCleared) {
    if (foundRefs.has(dataQualityReviewKey(reference))) cleared += 1;
  }
  return { found: clean.issuesFound.length, cleared, uncleared: clean.issuesFound.length - cleared };
}

function dataQualityReviewAllIssues(list) {
  const known = normalizeDataQualityReviewList(list);
  const out = [];
  const seen = new Set();
  for (const round of [...known].sort((a, b) => (a.roundDate < b.roundDate ? -1 : a.roundDate > b.roundDate ? 1 : a.id < b.id ? -1 : 1))) {
    for (const issue of round.issuesFound) {
      const key = dataQualityReviewKey(issue.reference);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ reference: issue.reference, description: issue.description, roundDate: round.roundDate, roundId: round.id });
    }
  }
  return out;
}

function dataQualityReviewClearedRefs(list) {
  const known = normalizeDataQualityReviewList(list);
  const cleared = new Set();
  for (const round of known) {
    for (const reference of round.issuesCleared) {
      cleared.add(dataQualityReviewKey(reference));
    }
  }
  return cleared;
}

export function dataQualityReviewCarriedForward(list) {
  const cleared = dataQualityReviewClearedRefs(list);
  return dataQualityReviewAllIssues(list).filter((issue) => !cleared.has(dataQualityReviewKey(issue.reference)));
}

export function dataQualityReviewCountsAll(list) {
  const found = dataQualityReviewAllIssues(list);
  const clearedRefs = dataQualityReviewClearedRefs(list);
  let cleared = 0;
  for (const issue of found) {
    if (clearedRefs.has(dataQualityReviewKey(issue.reference))) cleared += 1;
  }
  return { rounds: normalizeDataQualityReviewList(list).length, found: found.length, cleared, uncleared: found.length - cleared };
}

export function dataQualityReviewSummaryText(list) {
  const counts = dataQualityReviewCountsAll(list);
  if (counts.rounds === 0) return 'No data quality review rounds recorded.';
  return `${counts.rounds} review round${counts.rounds === 1 ? '' : 's'} recorded, ${counts.found} issue${counts.found === 1 ? '' : 's'} found, ${counts.cleared} cleared, ${counts.uncleared} still open.`;
}

export function dataQualityReviewText(round) {
  const clean = normalizeDataQualityReview(round);
  if (!clean) return '';
  const counts = dataQualityReviewCounts(clean);
  return `${clean.roundDate} — reviewed by ${clean.reviewer}: ${clean.areasChecked.join(', ')} checked, ${counts.found} found, ${counts.cleared} cleared, ${counts.uncleared} still open.`;
}

function escapeDataQualityReviewHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function dataQualityReviewRoundHtml(round) {
  const clean = normalizeDataQualityReview(round);
  if (!clean) return '';
  const issues = clean.issuesFound.map((issue) => {
    const detail = issue.description ? `: ${escapeDataQualityReviewHtml(issue.description)}` : '';
    return `<li>${escapeDataQualityReviewHtml(issue.reference)}${detail}</li>`;
  }).join('');
  const issuesPart = issues ? `<ul>${issues}</ul>` : '<p>No issues found in this round.</p>';
  return `<li>${escapeDataQualityReviewHtml(dataQualityReviewText(clean))}${issuesPart}</li>`;
}

function dataQualityReviewRoundCompare(a, b) {
  if (a.roundDate !== b.roundDate) return a.roundDate < b.roundDate ? 1 : -1;
  if (a.id !== b.id) return a.id < b.id ? 1 : -1;
  return 0;
}

export function dataQualityReviewRoundsHtml(list) {
  const known = normalizeDataQualityReviewList(list);
  const items = [...known].sort(dataQualityReviewRoundCompare).map(dataQualityReviewRoundHtml).join('');
  return `<ul>${items}</ul>`;
}

export function dataQualityReviewCarriedForwardHtml(list) {
  const items = dataQualityReviewCarriedForward(list).map((issue) => {
    const detail = issue.description ? `: ${escapeDataQualityReviewHtml(issue.description)}` : '';
    return `<li>${escapeDataQualityReviewHtml(issue.reference)}${detail} (found ${escapeDataQualityReviewHtml(issue.roundDate)})</li>`;
  }).join('');
  return `<ul>${items}</ul>`;
}

function dataQualityReviewCsvCell(value) {
  let text = String(value ?? '');
  const stripped = text.replace(/^[\s\t]+/, '');
  if (/^[=+@|%]/.test(stripped) && !/^\+?\d[\d\s-]*$/.test(stripped)) text = `'${stripped}`;
  else if (/^-/.test(stripped) && !/^-\d+(\.\d+)?$/.test(stripped)) text = `'${stripped}`;
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function dataQualityReviewCsv(list) {
  const known = normalizeDataQualityReviewList(list);
  const header = ['id', 'roundDate', 'reviewer', 'areasChecked', 'issuesFound', 'issuesCleared', 'found', 'cleared', 'uncleared'];
  const lines = [header.map(dataQualityReviewCsvCell).join(',')];
  for (const round of [...known].sort(dataQualityReviewRoundCompare)) {
    const counts = dataQualityReviewCounts(round);
    lines.push([
      round.id,
      round.roundDate,
      round.reviewer,
      round.areasChecked.join('; '),
      round.issuesFound.map((issue) => issue.reference).join('; '),
      round.issuesCleared.join('; '),
      counts.found,
      counts.cleared,
      counts.uncleared,
    ].map(dataQualityReviewCsvCell).join(','));
  }
  return lines.join('\n');
}

export function dataQualityReviewFilename() {
  return 'data-quality-review-rounds.csv';
}
