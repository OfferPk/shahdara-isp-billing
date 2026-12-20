// Plan 249 (Plan 203-350) — Pole ownership and permission note.
//
// Poles used for fibre belong to different owners or need different
// permissions, but that was remembered per pole by whoever strung
// the cable, so a repair crew could be challenged on site. This
// module adds only the missing piece: one note per pole — the pole
// reference, the route segment, the owner or authority as entered,
// the permission status, the date noted, and a note in plain words.
//
// The fences, stated plainly:
//   - This records ownership and permission only. It does not
//     replace the Plan 146 inspection round, which records
//     inspection results: no inspection record is read nor
//     rewritten here, and this module imports nothing.
//   - It is not an asset register and not a landmark directory:
//     the pole asset tracker and the pole landmark book are
//     neither read nor rewritten here. A note names a pole by
//     reference only and changes no asset or landmark.
//   - Poles list by permission status, and poles without a
//     recorded permission are flagged, so a crew can see before
//     a visit which poles still need permission confirmed.
//   - A note is never edited, only followed by a dated update:
//     there is no edit function, only record, update, and
//     remove. An update appends a dated entry and moves the
//     current permission and date forward; the earlier entries
//     stay in the note's history.
//   - Recording a note never changes any bill, payment,
//     customer, route, or inspection record by itself: the
//     module takes no bill, payment, customer, route, or
//     inspection object in, edits none, and returns none. It
//     holds pole permission notes only.
//   - Inputs are never mutated, and the module never reads
//     storage, the clock, the network, or the page.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const POLE_PERMISSION_STORE = 'shahdara_pole_permissions_v1';
export const POLE_PERMISSION_FILENAME = 'pole-permissions.csv';

const PERMISSION_STATUSES = ['granted', 'pending', 'refused', 'not recorded'];

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, ch => {
    const c = ch.codePointAt(0);
    return String(c >= 0xFF10 ? c - 0xFF10 : c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
  });
}
function foldFullwidth(value) {
  return String(value).replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}
function text(value) {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return foldFullwidth(foldDigits(raw)).normalize('NFC').replace(/[\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();
}
function isPlaceholder(value) {
  return /^(unknown|tbd|n\/?a|na|none|null|-|--|\?+)[.!]?$/i.test(value);
}
function foldKey(value) { return text(value).toLowerCase(); }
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
  const cleaned = text(value);
  return /^\d+\.\d+$/.test(cleaned) ? '' : cleaned;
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
function canonDate(value) {
  const t = text(value);
  return validPolePermissionDate(t) ? t : '';
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validPolePermissionDate(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldFullwidth(foldDigits(value)).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && isLeapYear(year)) limit = 29;
  return day <= limit;
}

// A permission status is one of the known words; anything else
// means no permission has been recorded for that pole yet.
function cleanPermission(value) {
  const status = text(value).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (PERMISSION_STATUSES.includes(status)) return status;
  const words = status.split(' ').filter(Boolean);
  const negated = words.some((word, i) => ['not', 'no', 'never', 'isn', 'aren', 'wasn', 'weren'].includes(word)
    && words.slice(i + 1, i + 3).some(next => ['granted', 'approved', 'pending', 'refused', 'denied', 'rejected', 'allowed'].includes(next)));
  if (negated) return 'not recorded';
  if (words.includes('refused') || words.includes('denied') || words.includes('rejected')) return 'refused';
  if (words.includes('pending') || words.includes('awaiting')) return 'pending';
  if (words.includes('granted') || words.includes('approved') || words.includes('allowed') || words.includes('permitted')) return 'granted';
  return 'not recorded';
}

function cleanUpdates(value, entryDate = '') {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const item of value) {
    try {
    if (!item || typeof item !== 'object' || isGone(item)) continue;
    const date = canonDate(item.date);
    const permission = cleanPermission(item.permission);
    const note = isPlaceholder(text(item.note)) ? '' : text(item.note);
    if (!date || (entryDate && date < entryDate)) continue;
    const key = `${date}|${permission}|${foldKey(note)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date, permission, note });
    } catch { continue; }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function normalizeEntry(entry) {
  try {
  if (!entry || typeof entry !== 'object' || isGone(entry)) return null;
  const id = cleanIdText(entry.id);
  const pole = cleanIdText(entry.pole);
  const segment = text(entry.segment);
  const owner = text(entry.owner);
  const permission = cleanPermission(entry.permission);
  const date = canonDate(entry.date);
  const note = text(entry.note);
  if (!id || !pole || !segment || !owner || !date || !note) return null;
  if ([id, pole, segment, owner, note].some(isPlaceholder)) return null;
  const updates = cleanUpdates(entry.updates, date);
  const latest = updates[updates.length - 1];
  const current = latest && latest.date >= date
    ? { permission: latest.permission, date: latest.date, note: latest.note || note }
    : { permission, date, note };
  return {
    id,
    pole,
    segment,
    owner,
    permission: current.permission,
    date: current.date,
    note: current.note,
    updates,
  };
  } catch { return null; }
}

export function normalizePolePermissionList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenPoles = new Set();
  const out = [];
  for (const entry of list) {
    const clean = normalizeEntry(entry);
    if (!clean) continue;
    if (seenIds.has(idKey(clean.id))) continue;
    const poleKey = idKey(clean.pole).replace(/[^a-z0-9]/g, '');
    if (seenPoles.has(poleKey)) continue;
    seenIds.add(idKey(clean.id));
    seenPoles.add(poleKey);
    out.push(clean);
  }
  return out;
}

// One note per pole: a second note for the same pole reference is
// refused, so a pole can never carry two different permission
// stories at once.
export function recordPolePermission(list, entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return null;
  const base = normalizePolePermissionList(list);
  if (base.some((item) => idKey(item.id) === idKey(clean.id))) return base;
  if (
    base.some((item) => idKey(item.pole).replace(/[^a-z0-9]/g, '') === idKey(clean.pole).replace(/[^a-z0-9]/g, ''))
  ) {
    return base;
  }
  return [...base, clean];
}

export function removePolePermission(list, id) {
  const base = normalizePolePermissionList(list);
  return base.filter((item) => idKey(item.id) !== idKey(id));
}

export function findPolePermission(list, id) {
  const base = normalizePolePermissionList(list);
  return base.find((item) => idKey(item.id) === idKey(id)) || null;
}

// A permission change is a dated update, never a silent overwrite:
// the update is appended to the note's history and the current
// permission, date, and note move forward with it.
export function updatePolePermission(list, id, update) {
  const base = normalizePolePermissionList(list);
  const untouched = list;
  const target = text(id);
  if (!update || typeof update !== 'object') return untouched;
  const date = canonDate(update.date);
  const permission = cleanPermission(update.permission);
  const note = isPlaceholder(text(update.note)) ? '' : text(update.note);
  if (!date) return untouched;
  const existing = base.find((item) => idKey(item.id) === idKey(target));
  const latest = existing
    ? existing.updates.reduce((max, entry) => (entry.date > max ? entry.date : max), existing.date)
    : '';
  if (!existing || date < latest) return untouched;
  return base.map((item) =>
    idKey(item.id) === idKey(target)
      ? {
          ...item,
          permission,
          date,
          note: note || item.note,
          updates: cleanUpdates([...item.updates, { date, permission, note }], ''),
        }
      : item,
  );
}

export function polePermissionsSorted(list) {
  const base = normalizePolePermissionList(list);
  return [...base].sort((a, b) => {
    const byPole = compareNatural(a.pole, b.pole);
    if (byPole !== 0) return byPole;
    return compareNatural(a.id, b.id);
  });
}

export function polesByPermission(list, status) {
  const wanted = cleanPermission(status);
  return polePermissionsSorted(list).filter(
    (item) => item.permission === wanted,
  );
}

export function polePermissionStatuses(list) {
  const base = normalizePolePermissionList(list);
  const found = new Set();
  for (const item of base) found.add(item.permission);
  return PERMISSION_STATUSES.filter((status) => found.has(status));
}

// Poles without a recorded permission are flagged: a crew should
// not be challenged at a pole whose permission was never written
// down.
export function polesWithoutPermission(list) {
  return polesByPermission(list, 'not recorded');
}

export function polePermissionSummaryText(list) {
  const base = normalizePolePermissionList(list);
  const unrecorded = polesWithoutPermission(base).length;
  const granted = base.filter((item) => item.permission === 'granted').length;
  const pending = base.filter((item) => item.permission === 'pending').length;
  const refused = base.filter((item) => item.permission === 'refused').length;
  const poleWord = base.length === 1 ? 'pole' : 'poles';
  const unrecordedText =
    unrecorded === 0
      ? 'Every pole has a recorded permission.'
      : `${unrecorded} pole${unrecorded === 1 ? '' : 's'} without a recorded permission.`;
  return (
    `${base.length} ${poleWord}: ${granted} granted, ${pending} pending, ` +
    `${refused} refused. ${unrecordedText}`
  );
}

export function polePermissionText(entry) {
  const clean = normalizeEntry(entry);
  if (!clean) return '';
  const updates =
    clean.updates.length === 0
      ? 'No dated updates yet.'
      : `${clean.updates.length} dated update${clean.updates.length === 1 ? '' : 's'}, latest ${clean.updates[clean.updates.length - 1].date}.`;
  return (
    `Pole ${clean.pole} (${clean.segment}): owned by ${clean.owner}, ` +
    `permission ${clean.permission}, noted ${clean.date}. ${clean.note} ${updates}`
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function polePermissionHtml(list) {
  const rows = polePermissionsSorted(list);
  if (rows.length === 0) return '<p>No pole permission notes recorded.</p>';
  const items = rows
    .map((item) => `<li>${escapeHtml(polePermissionText(item))}</li>`)
    .join('');
  return `<ul>${items}</ul>`;
}

function csvCell(value) {
  let cell = String(value).replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function polePermissionCsv(list) {
  const rows = polePermissionsSorted(list);
  const header = [
    'id',
    'pole',
    'segment',
    'owner',
    'permission',
    'date noted',
    'note',
    'dated updates',
  ]
    .map(csvCell)
    .join(',');
  const lines = rows.map((item) =>
    [
      item.id,
      item.pole,
      item.segment,
      item.owner,
      item.permission,
      item.date,
      item.note,
      item.updates
        .map((u) => `${u.date}: ${u.permission}${u.note ? ` (${u.note})` : ''}`)
        .join(' | '),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

export function polePermissionFilename() {
  return POLE_PERMISSION_FILENAME;
}
