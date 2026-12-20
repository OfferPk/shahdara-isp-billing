// Plan 146 (Plan 101-202) — Pole/cabinet inspection round.
//
// Poles and cabinets are only looked at after something breaks, so
// loose, damaged, or water-affected hardware is missed. This module
// is the regular walk-round: one inspection round per area per
// date, listing every pole and cabinet checked, the condition of
// each item (good / watch / poor), and an action note. Watch and
// poor items stay on an action list until they are recorded as
// fixed, so a weak pole or a damp cabinet gets attention before
// weather or wear turns it into an outage.
//
// What this module is NOT, stated plainly:
//   - It is not a maintenance calendar. Plan 48's maintenance
//     calendar is neither read nor written here: a round never
//     creates, moves, or closes a maintenance window, and it
//     never changes any bill or payment.
//   - It is not an asset register. The pole-asset tracker and the
//     pole-landmark book are neither read nor written here: a
//     round names items by label only and changes no asset.
//   - It is not a fault ticket, a QA inspection, or a storm
//     report. The fault log, the QA inspection modules, and the
//     storm-inspection module are neither read nor written
//     here: a round only records what the walk-round observed.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock, or
//     the network, never imports another module, and never
//     mutates an input. Every function returns a new list or
//     new rows.
//   - Half-formed rounds are refused outright, never stored
//     half-formed: a round needs an id, an area, and a real
//     calendar date. A round with no date is refused, and so
//     is a round with no area or an impossible date. Unknown
//     fields are dropped, so a round can never grow a
//     maintenance, bill, or payment field.
//   - One round per area per date: an area cannot gain a
//     second round for the same date under a different id
//     (area match is case-insensitive). A duplicate id is
//     never rewritten: an identical re-save leaves the list
//     unchanged, and a re-save with different figures is
//     refused outright. There is no edit function; the only
//     later changes are recording an item as fixed and removal.
//   - Conditions are only good, watch, or poor. An unknown
//     condition is recorded as watch, never silently good, so
//     an unclear item stays visible. An unknown item kind is
//     recorded as other.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed; 2026-08-31, 2026-10-31 and
//     2026-12-31 are real and pass).

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, ch => {
    const c = ch.codePointAt(0);
    return String(c >= 0xFF10 ? c - 0xFF10 : c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
  });
}
export function validPoleInspectionDate(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldFullwidth(foldDigits(value)).trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > days[month - 1]) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function foldFullwidth(value) {
  return String(value).replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}
function cleanText(value) {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return foldFullwidth(foldDigits(raw)).normalize('NFC').replace(/[\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();
}
function isPlaceholder(value) {
  return /^(unknown|tbd|n\/?a|na|none|null|-+|\?+)[.!]*$/i.test(value);
}
function foldKey(value) { return cleanText(value).toLowerCase(); }
function idKey(value) {
  return foldKey(value).replace(/\d+/g, run => run.replace(/^0+(?=\d)/, ''));
}
function truthyFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && /^(true|1|yes|y|on|archived|deleted|voided|cancelled)[.!]*$/i.test(value.trim()));
}
function isGone(entry) {
  return truthyFlag(entry.archived) || truthyFlag(entry.deleted) || truthyFlag(entry.voided)
    || /^(archived|deleted|voided|cancelled)[.!]*$/i.test(String(entry.status ?? '').trim());
}
function cleanIdText(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
  const text = cleanText(value);
  return /^\d+\.\d+$/.test(text) ? '' : text;
}
function compareNatural(a, b) {
  const ax = String(a).toLowerCase().split(/(\d+)/);
  const bx = String(b).toLowerCase().split(/(\d+)/);
  for (let i = 0; i < Math.max(ax.length, bx.length); i += 1) {
    const x = ax[i] ?? '';
    const y = bx[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const xn = x.replace(/^0+(?=\d)/, '');
      const yn = y.replace(/^0+(?=\d)/, '');
      if (xn.length !== yn.length) return xn.length - yn.length;
      if (xn !== yn) return xn < yn ? -1 : 1;
      continue;
    }
    return x < y ? -1 : 1;
  }
  return 0;
}

export function cleanPoleInspectionCondition(value) {
  const words = cleanText(value).toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const negated = words.some((word, i) => ['not', 'no', 'never', 'isn', 'aren', 'wasn', 'weren', 'don', 'doesn', 'didn'].includes(word)
    && words.slice(i + 1, i + 3).some(next => next === 'good' || next === 'poor'));
  if (negated) return 'watch';
  if (words.includes('poor')) return 'poor';
  if (words.includes('good')) return 'good';
  return 'watch';
}

export function cleanPoleInspectionKind(value) {
  const words = cleanText(value).toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const negated = new Set();
  words.forEach((word, i) => {
    if (word === 'not' || word === 'no' || word === 'never') {
      const at = words.findIndex((next, j) => j > i && j <= i + 2 && (next === 'pole' || next === 'cabinet'));
      if (at >= 0) negated.add(at);
    }
  });
  const first = words.find((word, i) => (word === 'pole' || word === 'cabinet') && !negated.has(i));
  return first || 'other';
}

function normalizePoleInspectionItem(raw) {
  try {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const name = cleanText(raw.name);
  if (!name || isPlaceholder(name)) return null;
  const fixedDate = validPoleInspectionDate(raw.fixedDate);
  return {
    name,
    kind: cleanPoleInspectionKind(raw.kind),
    condition: cleanPoleInspectionCondition(raw.condition),
    note: isPlaceholder(cleanText(raw.note)) ? '' : cleanText(raw.note),
    fixed: truthyFlag(raw.fixed),
    fixedDate: truthyFlag(raw.fixed) ? (fixedDate || null) : null,
  };
  } catch { return null; }
}

/** Parse one item per line: "name | pole|cabinet | good|watch|poor | note". */
export function parsePoleInspectionItems(text) {
  if (typeof text !== 'string') return [];
  const items = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split('|').map(part => part.trim());
    const item = normalizePoleInspectionItem({
      name: parts[0] || '',
      kind: parts[1] || '',
      condition: parts[2] || '',
      note: parts.slice(3).join(' | '),
    });
    if (item && !items.some(existing => idKey(existing.name) === idKey(item.name))) items.push(item);
  }
  return items;
}

export function normalizePoleInspectionRound(raw) {
  try {
  if (!raw || typeof raw !== 'object' || isGone(raw)) return null;
  const id = cleanIdText(raw.id);
  const area = cleanText(raw.area);
  const date = validPoleInspectionDate(raw.date);
  if (!id || !area || !date || isPlaceholder(id) || isPlaceholder(area)) return null;
  const items = Array.isArray(raw.items)
    ? raw.items.map(normalizePoleInspectionItem).filter(Boolean)
    : [];
  const seen = new Set();
  const unique = [];
  for (const item of items) {
    const key = idKey(item.name);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return {
    id,
    area,
    date,
    inspector: isPlaceholder(cleanText(raw.inspector)) ? '' : cleanText(raw.inspector),
    items: unique.map(item => item.fixedDate && item.fixedDate < date ? { ...item, fixedDate: null } : item),
  };
  } catch { return null; }
}

export function normalizePoleInspectionList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenAreaDate = new Set();
  for (const raw of list) {
    const round = normalizePoleInspectionRound(raw);
    if (!round) continue;
    const roundIdKey = idKey(round.id);
    const areaKey = `${idKey(round.area)}|${round.date}`;
    if (seenIds.has(roundIdKey) || seenAreaDate.has(areaKey)) continue;
    seenIds.add(roundIdKey);
    seenAreaDate.add(areaKey);
    out.push(round);
  }
  return out;
}

function sameRound(a, b) {
  return a.id === b.id
    && a.area === b.area
    && a.date === b.date
    && a.inspector === b.inspector
    && JSON.stringify(a.items) === JSON.stringify(b.items);
}

export function findPoleInspectionRound(list, id) {
  const clean = normalizePoleInspectionList(list);
  return clean.find(round => idKey(round.id) === idKey(id)) || null;
}

export function upsertPoleInspectionRound(list, raw) {
  const clean = normalizePoleInspectionList(list);
  const round = normalizePoleInspectionRound(raw);
  if (!round) return clean;
  const byId = clean.findIndex(item => idKey(item.id) === idKey(round.id));
  if (byId >= 0) {
    if (sameRound(clean[byId], round)) return clean;
    return clean;
  }
  const sameAreaDate = clean.some(item =>
    idKey(item.area) === idKey(round.area) && item.date === round.date);
  if (sameAreaDate) return clean;
  return [...clean, round];
}

export function removePoleInspectionRound(list, id) {
  const clean = normalizePoleInspectionList(list);
  return clean.filter(round => idKey(round.id) !== idKey(id));
}

/** Record one checked item as fixed; it leaves the action list. */
export function markPoleInspectionItemFixed(list, roundId, itemName, fixedDate) {
  const clean = normalizePoleInspectionList(list);
  const name = cleanText(itemName);
  if (!name) return clean;
  return clean.map(round => {
    if (idKey(round.id) !== idKey(roundId)) return round;
    const given = validPoleInspectionDate(fixedDate);
    const date = given && given >= round.date ? given : round.date;
    return {
      ...round,
      items: round.items.map(item =>
        idKey(item.name) === idKey(name)
          ? { ...item, fixed: true, fixedDate: item.fixed && item.fixedDate ? item.fixedDate : date }
          : item),
    };
  });
}

export function poleInspectionConditionCounts(round) {
  const counts = { good: 0, watch: 0, poor: 0 };
  if (!round || !Array.isArray(round.items)) return counts;
  const seen = new Set();
  for (const item of round.items) {
    try {
    if (!item || typeof item !== 'object' || isGone(item)) continue;
    const name = cleanText(item.name);
    if (name) {
      if (seen.has(idKey(name))) continue;
      seen.add(idKey(name));
    }
    counts[cleanPoleInspectionCondition(item.condition)] += 1;
    } catch { continue; }
  }
  return counts;
}

/** Rounds newest first, then area A-Z, then id A-Z. */
export function poleInspectionRoundsSorted(list) {
  const clean = normalizePoleInspectionList(list);
  return [...clean].sort((a, b) =>
    b.date.localeCompare(a.date)
    || compareNatural(a.area, b.area)
    || compareNatural(a.id, b.id));
}

/** Watch/poor items not yet fixed: newest round first, then item A-Z. */
export function poleInspectionActionList(list) {
  const out = [];
  for (const round of poleInspectionRoundsSorted(list)) {
    const pending = round.items
      .filter(item => !item.fixed && (item.condition === 'watch' || item.condition === 'poor'))
      .sort((a, b) => compareNatural(a.name, b.name));
    for (const item of pending) {
      out.push({
        roundId: round.id,
        area: round.area,
        date: round.date,
        name: item.name,
        kind: item.kind,
        condition: item.condition,
        note: item.note,
      });
    }
  }
  return out;
}

export function poleInspectionSummaryText(list) {
  const clean = normalizePoleInspectionList(list);
  const areas = new Set(clean.map(round => round.area.toLowerCase())).size;
  const action = poleInspectionActionList(clean).length;
  const items = clean.reduce((sum, round) => sum + round.items.length, 0);
  return `${clean.length} rounds · ${areas} areas · ${items} items checked · ${action} actions open`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function poleInspectionRoundsHtml(list, areaFilter) {
  const filter = cleanText(areaFilter).toLowerCase();
  const rounds = poleInspectionRoundsSorted(list)
    .filter(round => !filter || round.area.toLowerCase().includes(filter));
  if (!rounds.length) return '<p>No inspection rounds recorded yet.</p>';
  const rows = rounds.map(round => {
    const counts = poleInspectionConditionCounts(round);
    const items = round.items.length
      ? round.items.map(item =>
        `<li>${escapeHtml(item.name)} (${escapeHtml(item.kind)}, ${escapeHtml(item.condition)}${item.fixed ? ', fixed' : ''}${item.note ? ` — ${escapeHtml(item.note)}` : ''})</li>`).join('')
      : '<li>No items listed.</li>';
    return `<div><strong>${escapeHtml(round.area)}</strong> · ${escapeHtml(round.date)}${round.inspector ? ` · ${escapeHtml(round.inspector)}` : ''} · good ${counts.good} · watch ${counts.watch} · poor ${counts.poor}<ul>${items}</ul></div>`;
  });
  return rows.join('');
}

export function poleInspectionActionHtml(list) {
  const actions = poleInspectionActionList(list);
  if (!actions.length) return '<p>No open actions — every watch/poor item is fixed.</p>';
  const rows = actions.map(item =>
    `<li>${escapeHtml(item.area)} · ${escapeHtml(item.date)} · ${escapeHtml(item.name)} (${escapeHtml(item.kind)}, ${escapeHtml(item.condition)})${item.note ? ` — ${escapeHtml(item.note)}` : ''}</li>`).join('');
  return `<ul>${rows}</ul>`;
}

function csvCell(value) {
  let text = String(value ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function poleInspectionCsv(list) {
  const clean = normalizePoleInspectionList(list);
  const lines = ['round_id,area,date,inspector,item,kind,condition,note,fixed,fixed_date'];
  for (const round of clean) {
    if (!round.items.length) {
      lines.push([round.id, round.area, round.date, round.inspector, '', '', '', '', 'no', ''].map(csvCell).join(','));
    }
    for (const item of round.items) {
      lines.push([round.id, round.area, round.date, round.inspector, item.name, item.kind, item.condition, item.note, item.fixed ? 'yes' : 'no', item.fixedDate || ''].map(csvCell).join(','));
    }
  }
  return lines.join('\n');
}

export function poleInspectionFilename() {
  return 'pole-inspections.csv';
}
