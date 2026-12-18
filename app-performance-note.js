// App performance note (Plan 335): one note per observation of a slow
// screen or a long wait, so slowness reported verbally is captured with
// evidence instead of being forgotten. A note carries the screen, the
// device it was seen on, the symptom in plain words, the date, and how
// often it happens. The note records observations only: it never
// optimises anything, never changes any screen, and recording a note
// never changes any bill, payment, or customer record by itself. The
// work that makes screens faster is separate and is neither read nor
// changed here. Duplicate notes (same id in any spelling) are
// counted once, and archived,
// cancelled or opt-out rows are not active notes: they are never
// counted or shown again. Inputs are never mutated, and the module
// never reads storage, the clock, the network, or the page.

const APP_PERFORMANCE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isAppPerformanceLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits fold to ASCII everywhere a
// date, id or phone number can be typed on a field phone.
function foldAppPerformanceDigits(value) {
  return String(value).replace(/[۰-۹٠-٩]/g, (ch) => {
    const code = ch.codePointAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function stripAppPerformanceInvisible(value) {
  return String(value).replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g, '');
}

function appPerformanceText(value) {
  if (typeof value !== 'string') return '';
  return stripAppPerformanceInvisible(foldAppPerformanceDigits(value))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function appPerformanceIdText(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : '';
  }
  return appPerformanceText(value);
}

// One identity per note however the id is spelled: case, Urdu digits,
// separators and leading zeros do not make a second note.
function appPerformanceIdKey(id) {
  return foldAppPerformanceDigits(String(id))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .replace(/\d+/g, (run) => String(Number(run)));
}

function validAppPerformanceParts(year, month, day) {
  if (year < 1 || month < 1 || month > 12) return false;
  let lastDay = APP_PERFORMANCE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isAppPerformanceLeapYear(year)) lastDay = 29;
  return day >= 1 && day <= lastDay;
}

export function validAppPerformanceDay(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldAppPerformanceDigits(value.trim()));
  if (!match) return false;
  return validAppPerformanceParts(Number(match[1]), Number(match[2]), Number(match[3]));
}

// Intake dates may arrive slash-separated, non-padded, in Urdu digits,
// or with a time of day; they canonicalise to one strict day. A bad
// calendar day or a bad time is refused, never guessed.
function canonicalAppPerformanceDay(value) {
  if (typeof value !== 'string') return '';
  const text = foldAppPerformanceDigits(value.trim());
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (!match) {
    // Day-first field entry (06/11/2026) and Urdu month names
    // (۶ نومبر ۲۰۲۶) are the same day, never a guessed swap.
    const dayFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
    const urduMonth = /^(\d{1,2})\s+(\S+)\s+(\d{4})$/.exec(text);
    const months = {
      'جنوری': 1, 'فروری': 2, 'مارچ': 3, 'اپریل': 4, 'مئی': 5, 'جون': 6,
      'جولائی': 7, 'اگست': 8, 'ستمبر': 9, 'اکتوبر': 10, 'نومبر': 11, 'دسمبر': 12,
    };
    if (dayFirst) match = [text, dayFirst[3], dayFirst[2], dayFirst[1]];
    else if (urduMonth && months[urduMonth[2]]) {
      match = [text, urduMonth[3], String(months[urduMonth[2]]), urduMonth[1]];
    } else return '';
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!validAppPerformanceParts(year, month, day)) return '';
  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);
    if (hour > 23 || minute > 59 || second > 59) return '';
  }
  const pad = (part) => String(part).padStart(2, '0');
  return `${match[1]}-${pad(month)}-${pad(day)}`;
}

const APP_PERFORMANCE_FREQUENCIES = new Map([
  ['once', 'once'],
  ['one time', 'once'],
  ['single', 'once'],
  ['ایک بار', 'once'],
  ['ایک دفعہ', 'once'],
  ['sometimes', 'sometimes'],
  ['occasionally', 'sometimes'],
  ['occasional', 'sometimes'],
  ['rarely', 'sometimes'],
  ['کبھی کبھی', 'sometimes'],
  ['often', 'often'],
  ['frequently', 'often'],
  ['frequent', 'often'],
  ['اکثر', 'often'],
  ['اکثر اوقات', 'often'],
  ['every time', 'every time'],
  ['each time', 'every time'],
  ['always', 'every time'],
  ['ہر بار', 'every time'],
  ['ہر دفعہ', 'every time'],
  ['ہمیشہ', 'every time'],
]);

export function foldAppPerformanceFrequency(value) {
  const text = appPerformanceText(value)
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[.!،۔]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return APP_PERFORMANCE_FREQUENCIES.get(text) || 'once';
}

const APP_PERFORMANCE_INACTIVE_STATUSES = new Set([
  'archived', 'archive', 'cancelled', 'canceled', 'deleted',
  'opt out', 'opted out', 'optout', 'withdrawn', 'dismissed', 'inactive',
]);

function appPerformanceFlag(value) {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  const text = appPerformanceText(value).toLowerCase();
  return text === 'true' || text === 'yes' || text === 'ہاں';
}

function isInactiveAppPerformanceNote(raw) {
  const status = appPerformanceText(raw.status)
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[.!]+$/g, '')
    .trim();
  if (APP_PERFORMANCE_INACTIVE_STATUSES.has(status)) return true;
  return appPerformanceFlag(raw.archived)
    || appPerformanceFlag(raw.cancelled)
    || appPerformanceFlag(raw.deleted)
    || appPerformanceFlag(raw.optOut)
    || appPerformanceFlag(raw.optedOut);
}

const APP_PERFORMANCE_DEVICE_PLACEHOLDERS = new Set([
  '', 'unknown', 'not recorded', 'device not recorded',
  'n/a', 'na', 'none', 'null', '-', '--', 'نامعلوم',
]);

function appPerformanceDevice(value) {
  const device = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : appPerformanceText(value);
  return APP_PERFORMANCE_DEVICE_PLACEHOLDERS.has(device.toLowerCase()) ? '' : device;
}

export function normalizeAppPerformanceNote(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isInactiveAppPerformanceNote(raw)) return null;
  const id = appPerformanceIdText(raw.id);
  const screen = appPerformanceText(raw.screen);
  const symptom = appPerformanceText(raw.symptom);
  const date = canonicalAppPerformanceDay(raw.date);
  if (!id || !screen || !symptom || !date) return null;
  const device = appPerformanceDevice(raw.device);
  const frequency = foldAppPerformanceFrequency(raw.frequency);
  return { id, screen, device, symptom, date, frequency };
}

// Screen identity ignores case, separators, extra spacing and the
// customers/customer plural, so "add-customer", "Add  Customers" and
// "Add Customer" are one screen in every view.
const APP_PERFORMANCE_SCREEN_ALIASES = new Map([
  ['کسٹمر شامل کریں', 'add customer'],
  ['نیا کسٹمر', 'add customer'],
  ['کسٹمرز', 'customer'],
  ['کسٹمر فہرست', 'customer'],
  ['فوری وصولی', 'quick collect'],
  ['بقایا فہرست', 'dues list'],
  ['تنصیب', 'installation'],
]);

function appPerformanceScreenKey(screen) {
  const alias = APP_PERFORMANCE_SCREEN_ALIASES.get(appPerformanceText(screen));
  if (alias) return alias;
  return appPerformanceText(screen)
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[.,'’]+/g, '')
    .replace(/\bcustomers\b/g, 'customer')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeAppPerformanceNoteList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
    const note = normalizeAppPerformanceNote(raw);
    if (!note) continue;
    const idKey = appPerformanceIdKey(note.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    out.push(note);
  }
  return out;
}

export function findAppPerformanceNote(list, id) {
  const clean = normalizeAppPerformanceNoteList(list);
  const wanted = appPerformanceIdText(id);
  if (!wanted) return null;
  const wantedKey = appPerformanceIdKey(wanted);
  return clean.find((note) => appPerformanceIdKey(note.id) === wantedKey) || null;
}

export function recordAppPerformanceNote(list, note) {
  const clean = normalizeAppPerformanceNoteList(list);
  const next = normalizeAppPerformanceNote(note);
  if (!next) return clean;
  const idKey = appPerformanceIdKey(next.id);
  if (clean.some((entry) => appPerformanceIdKey(entry.id) === idKey)) return clean;
  return [...clean, next];
}

function compareAppPerformanceIds(a, b) {
  const left = String(a).split(/(\d+)/);
  const right = String(b).split(/(\d+)/);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const l = left[index] || '';
    const r = right[index] || '';
    if (l === r) continue;
    if (/^\d+$/.test(l) && /^\d+$/.test(r)) return Number(l) - Number(r);
    return l.toLowerCase() < r.toLowerCase() ? -1 : 1;
  }
  return 0;
}

function compareAppPerformanceNotesNewestFirst(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return compareAppPerformanceIds(a.id, b.id);
}

export function appPerformanceNotesForScreen(list, screen) {
  const clean = normalizeAppPerformanceNoteList(list);
  const wanted = appPerformanceScreenKey(screen);
  if (!wanted) return [];
  return clean
    .filter((note) => appPerformanceScreenKey(note.screen) === wanted)
    .sort(compareAppPerformanceNotesNewestFirst);
}

export function appPerformanceScreens(list) {
  const clean = normalizeAppPerformanceNoteList(list);
  const seen = new Map();
  for (const note of clean) {
    const key = appPerformanceScreenKey(note.screen);
    if (!seen.has(key)) seen.set(key, note.screen);
  }
  return [...seen.values()].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
}

export function appPerformanceCountsByScreen(list, startDate, endDate) {
  const start = canonicalAppPerformanceDay(startDate);
  const end = canonicalAppPerformanceDay(endDate);
  if (!start || !end) return null;
  if (start > end) return null;
  const clean = normalizeAppPerformanceNoteList(list);
  const counts = new Map();
  for (const note of clean) {
    if (note.date < start || note.date > end) continue;
    const key = appPerformanceScreenKey(note.screen);
    if (!counts.has(key)) counts.set(key, { screen: note.screen, count: 0 });
    counts.get(key).count += 1;
  }
  return [...counts.values()].sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count;
    return a.screen.toLowerCase() < b.screen.toLowerCase() ? -1 : a.screen.toLowerCase() > b.screen.toLowerCase() ? 1 : 0;
  });
}

export function appPerformanceSummaryText(list) {
  const clean = normalizeAppPerformanceNoteList(list);
  if (!clean.length) return 'No app performance notes recorded.';
  const screens = appPerformanceScreens(clean);
  const counts = appPerformanceCountsByScreen(clean, '0001-01-01', '9999-12-31') || [];
  const most = counts.length ? counts[0] : null;
  const mostText = most ? ` Most reported: ${most.screen} (${most.count}).` : '';
  return `${clean.length} app performance note${clean.length === 1 ? '' : 's'} across ${screens.length} screen${screens.length === 1 ? '' : 's'}.${mostText}`;
}

export function appPerformanceFrequencyText(frequency) {
  const folded = foldAppPerformanceFrequency(frequency);
  if (folded === 'sometimes') return 'Sometimes';
  if (folded === 'often') return 'Often';
  if (folded === 'every time') return 'Every time';
  return 'Once';
}

function escapeAppPerformanceHtml(value) {
  return stripAppPerformanceInvisible(String(value))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function appPerformanceDeviceText(device) {
  return device ? device : 'Device not recorded';
}

export function appPerformanceNoteText(note) {
  const clean = normalizeAppPerformanceNote(note);
  if (!clean) return '';
  return `${clean.screen} — ${clean.symptom} (${appPerformanceFrequencyText(clean.frequency)}, ${appPerformanceDeviceText(clean.device)}, ${clean.date})`;
}

export function appPerformanceNoteHtml(note) {
  const clean = normalizeAppPerformanceNote(note);
  if (!clean) return '';
  return `<div><strong>${escapeAppPerformanceHtml(clean.screen)}</strong> — ${escapeAppPerformanceHtml(clean.symptom)}<br>${escapeAppPerformanceHtml(appPerformanceFrequencyText(clean.frequency))} · ${escapeAppPerformanceHtml(appPerformanceDeviceText(clean.device))} · ${escapeAppPerformanceHtml(clean.date)}</div>`;
}

export function appPerformanceNotesHtml(list) {
  const clean = normalizeAppPerformanceNoteList(list);
  if (!clean.length) return '<p>No app performance notes recorded.</p>';
  return appPerformanceScreens(clean).map((screen) => {
    const notes = appPerformanceNotesForScreen(clean, screen);
    const items = notes.map((note) => `<li>${escapeAppPerformanceHtml(appPerformanceNoteText(note))}</li>`).join('');
    return `<h4>${escapeAppPerformanceHtml(screen)} (${notes.length})</h4><ul>${items}</ul>`;
  }).join('');
}

export function appPerformanceCountsHtml(list, startDate, endDate) {
  const counts = appPerformanceCountsByScreen(list, startDate, endDate);
  if (!counts) return '<p>Give a valid from and to date, with from on or before to, to see counts.</p>';
  if (!counts.length) return '<p>No app performance notes in this period.</p>';
  const items = counts.map((entry) => `<li>${escapeAppPerformanceHtml(entry.screen)}: ${entry.count}</li>`).join('');
  return `<ul>${items}</ul>`;
}

function appPerformanceCsvCell(value) {
  let text = stripAppPerformanceInvisible(String(value ?? ''))
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Spreadsheet formula forge: a cell starting = + - @ (or | %) is
  // neutralised with a leading apostrophe, in every column.
  if (/^[=+\-@|%]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function appPerformanceCsv(list) {
  const clean = normalizeAppPerformanceNoteList(list);
  const header = ['id', 'screen', 'device', 'symptom', 'date', 'frequency'];
  const lines = [header.map(appPerformanceCsvCell).join(',')];
  for (const note of clean) {
    lines.push([
      note.id,
      note.screen,
      note.device,
      note.symptom,
      note.date,
      note.frequency,
    ].map(appPerformanceCsvCell).join(','));
  }
  return lines.join('\n');
}

export function appPerformanceFilename() {
  return 'app-performance-notes.csv';
}
