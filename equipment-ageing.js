// Plan 197 (Plan 101-202) — Replacement Reserve and Equipment Ageing Tracker.
//
// Key shop equipment ages quietly, so replacement arrives as an
// emergency purchase instead of a planned one. This module writes
// down, per item, what it is, when it was bought, the expected life
// the owner entered, a condition note, and a reserve note — so
// replacements can be planned and budgeted for before a failure
// forces a rushed decision.
//
// What this module is NOT, stated plainly:
//   - It is not a purchase. Tracking an item never creates an
//     expense, a purchase, or a stock movement by itself, and
//     never changes any bill, payment, expense, or stock record.
//   - It is not the asset register. shop-asset.js (Plan 190:
//     purchase detail and insurance cover) is neither read nor
//     written here; this adds only the ageing and reserve-note
//     piece.
//   - It is not the equipment cycle. equipment-cycle.js (Plan
//     143: calibration and replacement-cycle checks) is neither
//     read nor written here; this tracker follows the owner's
//     entered expected life, not a check cycle.
//   - It is not an edit history. There is no edit function at
//     all: an item is recorded or removed — never silently
//     rewritten — so past entries stay exactly as the operator
//     first wrote them.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     record, and the module never reads storage, the clock,
//     or the network, and never touches another record type.
//   - Unknown fields are dropped, so no bill, payment, expense,
//     stock, purchase, or sending field can ever creep into an
//     ageing item.
//   - Duplicate ids are never rewritten.
//   - The replacement date is pure civil-date arithmetic:
//     purchase date plus the entered expected life in whole
//     years, with 29 February clamped to 28 February in a
//     non-leap year (the Plan 177 pattern).
//   - Inputs are never mutated: every function returns new
//     records.

function text(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function asciiDigits(value) {
  return value
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function idValue(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : '';
  return text(value);
}

function idKey(value) {
  const id = idValue(value);
  if (id === '') return '';
  const key = asciiDigits(String(id)).toLowerCase();
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key;
}

function isPlaceholder(value) {
  const word = foldKey(value).replace(/[.\s]+$/, '');
  return ['n/a', 'na', 'unknown', 'tbd', 'none', 'nil', '-', '--', 'not known', 'not applicable'].includes(word);
}

function foldKey(value) {
  return asciiDigits(text(value)).replace(/\u200c/g, '').toLowerCase();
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
  let cell = String(value ?? '').replace(/\r/g, ' ');
  if (/^\s*[=+\-@\t]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function normalizeDate(value) {
  const date = asciiDigits(text(value));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  if (year < 1 || month < 1 || month > 12) return null;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return null;
  return date;
}

// Expected life, in whole years, exactly as the owner entered it.
// Missing is allowed (the item is then tracked with no due date);
// a present value must be a positive whole number of years.
function normalizeExpectedLife(value) {
  if (value === undefined || value === null || value === '') return null;
  let years = null;
  if (typeof value === 'number') {
    years = value;
  } else if (typeof value === 'string') {
    const plain = asciiDigits(text(value));
    if (!/^\d+$/.test(plain)) return null;
    years = Number(plain);
  } else {
    return null;
  }
  if (!Number.isInteger(years) || years <= 0 || years > 200) return null;
  return years;
}

function normalizeAgeingItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idValue(raw.id);
  const item = text(raw.item);
  const purchaseDate = normalizeDate(raw.purchaseDate);
  if (id === '' || isPlaceholder(id) || !item || isPlaceholder(item) || !purchaseDate) return null;
  const rawLife = raw.expectedLifeYears;
  const lifePresent = !(rawLife === undefined || rawLife === null || (typeof rawLife === 'string' && rawLife.trim() === ''));
  const expectedLifeYears = normalizeExpectedLife(rawLife);
  if (lifePresent && expectedLifeYears === null) return null;
  if (expectedLifeYears !== null && Number(purchaseDate.slice(0, 4)) + expectedLifeYears > 9999) return null;
  return {
    id,
    item,
    purchaseDate,
    expectedLifeYears,
    conditionNote: isPlaceholder(raw.conditionNote) ? '' : text(raw.conditionNote),
    reserveNote: isPlaceholder(raw.reserveNote) ? '' : text(raw.reserveNote),
  };
}

function normalizeAgeingList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    const clean = normalizeAgeingItem(entry);
    if (!clean) continue;
    if (seen.has(idKey(clean.id))) continue;
    seen.add(idKey(clean.id));
    out.push(clean);
  }
  return out;
}

function findAgeingItem(list, id) {
  const wanted = idKey(id);
  if (!wanted) return null;
  return normalizeAgeingList(list).find((entry) => idKey(entry.id) === wanted) || null;
}

function recordAgeingItem(list, raw) {
  const items = normalizeAgeingList(list);
  const item = normalizeAgeingItem(raw);
  if (!item) return items;
  if (items.some((entry) => idKey(entry.id) === idKey(item.id))) return items;
  return [...items, item];
}

function removeAgeingItem(list, id) {
  const wanted = idKey(id);
  if (!wanted) return normalizeAgeingList(list);
  return normalizeAgeingList(list).filter((entry) => idKey(entry.id) !== wanted);
}

// Purchase date plus whole years, with 29 February clamped to
// 28 February when the target year is not a leap year. Null when
// the item carries no entered expected life.
function replacementDueDate(item) {
  const clean = normalizeAgeingItem(item);
  if (!clean || clean.expectedLifeYears === null) return null;
  const year = Number(clean.purchaseDate.slice(0, 4)) + clean.expectedLifeYears;
  if (year > 9999) return null;
  const month = clean.purchaseDate.slice(5, 7);
  let day = Number(clean.purchaseDate.slice(8, 10));
  if (month === '02' && day === 29 && !isLeapYear(year)) day = 28;
  return `${String(year).padStart(4, '0')}-${month}-${String(day).padStart(2, '0')}`;
}

// Past expected life means the replacement date is strictly
// before today; due today is not past, and an item with no due
// date is never flagged.
function isPastExpectedLife(item, today) {
  const due = replacementDueDate(item);
  const day = normalizeDate(today);
  if (!due || !day) return false;
  return due < day;
}

function ageingSorted(list) {
  return normalizeAgeingList(list).sort((a, b) => {
    const dueA = replacementDueDate(a);
    const dueB = replacementDueDate(b);
    if (dueA && dueB && dueA !== dueB) return dueA < dueB ? -1 : 1;
    if (dueA && !dueB) return -1;
    if (!dueA && dueB) return 1;
    if (a.purchaseDate !== b.purchaseDate) return a.purchaseDate < b.purchaseDate ? -1 : 1;
    const nameA = a.item.toLowerCase();
    const nameB = b.item.toLowerCase();
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    const idA = String(a.id);
    const idB = String(b.id);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
}

function pastLifeItems(list, today) {
  return ageingSorted(list).filter((item) => isPastExpectedLife(item, today));
}

function ageingForItem(list, query) {
  const wanted = foldKey(query);
  if (!wanted) return ageingSorted(list);
  return ageingSorted(list).filter((entry) => foldKey(entry.item).includes(wanted));
}

function ageingSummaryText(list, today) {
  const items = normalizeAgeingList(list);
  if (items.length === 0) return 'No equipment items recorded.';
  if (!normalizeDate(today)) return `${items.length} equipment items recorded, past-life check needs a real date.`;
  const past = pastLifeItems(list, today).length;
  if (past === 0) return `${items.length} equipment items recorded, none past expected life.`;
  return `${items.length} equipment items recorded, ${past} past expected life.`;
}

function ageingText(item, today) {
  const clean = normalizeAgeingItem(item);
  if (!clean) return '';
  const due = replacementDueDate(clean);
  const lines = [`${clean.item} — bought ${clean.purchaseDate}`];
  lines.push(due ? `Replacement due: ${due}` : 'Replacement due: no expected life entered.');
  if (isPastExpectedLife(clean, today)) lines.push('PAST EXPECTED LIFE — plan replacement.');
  if (clean.expectedLifeYears !== null) lines.push(`Expected life: ${clean.expectedLifeYears} years`);
  if (clean.conditionNote) lines.push(`Condition: ${clean.conditionNote}`);
  if (clean.reserveNote) lines.push(`Reserve note: ${clean.reserveNote}`);
  return lines.join('\n');
}

function ageingHtml(item, today) {
  const clean = normalizeAgeingItem(item);
  if (!clean) return '';
  const due = replacementDueDate(clean);
  const flag = isPastExpectedLife(clean, today)
    ? '<br><strong>PAST EXPECTED LIFE — plan replacement.</strong>'
    : '';
  const dueText = due ? `Replacement due: ${escapeHtml(due)}` : 'Replacement due: no expected life entered.';
  const condition = clean.conditionNote ? `<br>Condition: ${escapeHtml(clean.conditionNote)}` : '';
  const reserve = clean.reserveNote ? `<br>Reserve note: ${escapeHtml(clean.reserveNote)}` : '';
  return `<p>${escapeHtml(clean.item)} — bought ${escapeHtml(clean.purchaseDate)}<br>${dueText}${flag}${condition}${reserve}</p>`;
}

function ageingAllHtml(list, today) {
  return ageingSorted(list).map((item) => ageingHtml(item, today)).join('');
}

function equipmentAgeingCsv(list, today) {
  const rows = [['id', 'item', 'purchaseDate', 'expectedLifeYears', 'replacementDue', 'pastExpectedLife', 'conditionNote', 'reserveNote']];
  for (const item of ageingSorted(list)) {
    rows.push([
      item.id,
      item.item,
      item.purchaseDate,
      item.expectedLifeYears === null ? '' : item.expectedLifeYears,
      replacementDueDate(item) || '',
      normalizeDate(today) ? (isPastExpectedLife(item, today) ? 'yes' : 'no') : 'unknown',
      item.conditionNote,
      item.reserveNote,
    ]);
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

function equipmentAgeingFilename() {
  return 'equipment-ageing.csv';
}

export {
  normalizeDate,
  normalizeExpectedLife,
  normalizeAgeingItem,
  normalizeAgeingList,
  findAgeingItem,
  recordAgeingItem,
  removeAgeingItem,
  replacementDueDate,
  isPastExpectedLife,
  ageingSorted,
  pastLifeItems,
  ageingForItem,
  ageingSummaryText,
  ageingText,
  ageingHtml,
  ageingAllHtml,
  equipmentAgeingCsv,
  equipmentAgeingFilename,
};
