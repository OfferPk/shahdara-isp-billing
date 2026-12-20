// Move-house history note (Plan 357): one history entry per move
// (old mohalla/address note, new mohalla/address note, move date),
// kept as history on the profile. It is a history note only — not the
// move-house pause and transfer, and not the shift audit log that
// updates the active address and can charge a shifting fee. Recording
// a move never changes any bill, payment, or dues by itself; a move
// entry is never edited, only annotated.
//
// The module never reads storage, the clock, the network, or the page.
// Inputs are never mutated.

export const MOVE_HISTORY_STORE_KEY = 'shahdara_mvh_moves_v1';
export const MOVE_HISTORY_MOHALLA_MAX_LENGTH = 60;
export const MOVE_HISTORY_ADDRESS_MAX_LENGTH = 120;
export const MOVE_HISTORY_ANNOTATION_MAX_LENGTH = 200;

const MOVE_HISTORY_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const MOVE_HISTORY_PLACEHOLDERS = new Set(['', 'not set', 'not-set', 'n/a', 'na', '-', '--', 'unknown', 'none', 'null', 'undefined']);

function foldMoveHistoryDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function cleanMoveHistoryText(value) {
  return typeof value === 'string'
    ? foldMoveHistoryDigits(value.normalize('NFKC').replace(/\u200B/g, ' ').replace(/[\u200D-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u0640]/g, '')).replace(/\s+/g, ' ').trim()
    : '';
}

function cleanMoveHistoryId(value) {
  if (typeof value === 'number' && Number.isInteger(value)) value = String(value);
  return cleanMoveHistoryText(value);
}

function capMoveHistoryText(value, max) {
  return [...value].slice(0, max).join('');
}

function isMoveHistoryPlaceholder(value) {
  return MOVE_HISTORY_PLACEHOLDERS.has(cleanMoveHistoryNameKey(value));
}

function cleanMoveHistoryKey(value) {
  const key = cleanMoveHistoryId(value).replace(/\s+/g, '').toLowerCase();
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function cleanMoveHistoryNameKey(value) {
  return cleanMoveHistoryText(value).replace(/[\u200C\u200D]/g, '').toLowerCase();
}

function isMoveHistoryLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Strict YYYY-MM-DD validation against the real calendar (leap-aware). */
export function isStrictMoveHistoryDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldMoveHistoryDigits(cleanMoveHistoryText(value)));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let limit = MOVE_HISTORY_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isMoveHistoryLeapYear(year)) limit = 29;
  return day >= 1 && day <= limit;
}

function escapeMoveHistoryHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function normalizeMoveHistoryAnnotation(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const text = capMoveHistoryText(cleanMoveHistoryText(raw.text), MOVE_HISTORY_ANNOTATION_MAX_LENGTH);
  const date = cleanMoveHistoryText(raw.date);
  if (!text || isMoveHistoryPlaceholder(text)) return null;
  if (!isStrictMoveHistoryDate(date)) return null;
  return { text, date };
  } catch { return null; }
}

export function normalizeMoveHistoryEntry(raw) {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanMoveHistoryId(raw.id);
  const customerId = cleanMoveHistoryId(raw.customerId);
  const oldMohallaRaw = cleanMoveHistoryText(raw.oldMohalla);
  const oldMohalla = isMoveHistoryPlaceholder(oldMohallaRaw) ? '' : capMoveHistoryText(oldMohallaRaw, MOVE_HISTORY_MOHALLA_MAX_LENGTH);
  const oldAddressRaw = cleanMoveHistoryText(raw.oldAddress);
  const oldAddress = isMoveHistoryPlaceholder(oldAddressRaw) ? '' : capMoveHistoryText(oldAddressRaw, MOVE_HISTORY_ADDRESS_MAX_LENGTH);
  const newMohallaRaw = cleanMoveHistoryText(raw.newMohalla);
  const newMohalla = isMoveHistoryPlaceholder(newMohallaRaw) ? '' : capMoveHistoryText(newMohallaRaw, MOVE_HISTORY_MOHALLA_MAX_LENGTH);
  const newAddressRaw = cleanMoveHistoryText(raw.newAddress);
  const newAddress = isMoveHistoryPlaceholder(newAddressRaw) ? '' : capMoveHistoryText(newAddressRaw, MOVE_HISTORY_ADDRESS_MAX_LENGTH);
  const moveDate = cleanMoveHistoryText(raw.moveDate);
  if (!id || !customerId || isMoveHistoryPlaceholder(id) || isMoveHistoryPlaceholder(customerId)) return null;
  if (!oldMohalla && !oldAddress && !newMohalla && !newAddress) return null;
  if ((oldMohalla || oldAddress) && (newMohalla || newAddress)
    && cleanMoveHistoryNameKey(oldMohalla) === cleanMoveHistoryNameKey(newMohalla)
    && cleanMoveHistoryNameKey(oldAddress) === cleanMoveHistoryNameKey(newAddress)) return null;
  if (!isStrictMoveHistoryDate(moveDate)) return null;
  const annotations = [];
  if (Array.isArray(raw.annotations)) {
    const seenNotes = new Set();
    for (const rawNote of raw.annotations) {
      const note = normalizeMoveHistoryAnnotation(rawNote);
      if (!note) continue;
      const noteKey = note.text.toLowerCase() + '|' + note.date;
      if (seenNotes.has(noteKey)) continue;
      seenNotes.add(noteKey);
      annotations.push(note);
    }
  }
  return { id, customerId, oldMohalla, oldAddress, newMohalla, newAddress, moveDate, annotations };
  } catch { return null; }
}

export function normalizeMoveHistoryList(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const out = [];
  for (const raw of list) {
    const entry = normalizeMoveHistoryEntry(raw);
    if (!entry) continue;
    const idKey = cleanMoveHistoryKey(entry.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    out.push(entry);
  }
  return out;
}

export function recordMoveHistoryEntry(list, entry) {
  const normalized = normalizeMoveHistoryList(list);
  const fresh = normalizeMoveHistoryEntry(entry);
  if (!fresh) return normalized;
  if (normalized.some(existing => cleanMoveHistoryKey(existing.id) === cleanMoveHistoryKey(fresh.id))) return normalized;
  if (normalized.some(existing => cleanMoveHistoryKey(existing.customerId) === cleanMoveHistoryKey(fresh.customerId)
    && cleanMoveHistoryNameKey(existing.oldMohalla) === cleanMoveHistoryNameKey(fresh.oldMohalla)
    && cleanMoveHistoryNameKey(existing.oldAddress) === cleanMoveHistoryNameKey(fresh.oldAddress)
    && cleanMoveHistoryNameKey(existing.newMohalla) === cleanMoveHistoryNameKey(fresh.newMohalla)
    && cleanMoveHistoryNameKey(existing.newAddress) === cleanMoveHistoryNameKey(fresh.newAddress)
    && existing.moveDate === fresh.moveDate)) return normalized;
  return [...normalized, fresh];
}

/**
 * Add a note to a move entry. The entry itself is never edited: only an
 * annotation is appended, and the old/new mohalla, old/new address and
 * move date stay exactly as recorded. Returns the list unchanged when
 * the entry is unknown, the note is empty, or the note date is not a
 * real calendar date.
 */
export function annotateMoveHistoryEntry(list, id, text, date) {
  const note = normalizeMoveHistoryAnnotation({ text, date });
  if (!note) return list;
  const normalized = normalizeMoveHistoryList(list);
  const idKey = cleanMoveHistoryKey(id);
  const target = normalized.find(entry => cleanMoveHistoryKey(entry.id) === idKey);
  if (target && target.annotations.some(existing =>
    existing.text.toLowerCase() === note.text.toLowerCase() && existing.date === note.date)) return list;
  let changed = false;
  const out = normalized.map(entry => {
    if (cleanMoveHistoryKey(entry.id) !== idKey) return entry;
    changed = true;
    return { ...entry, annotations: [...entry.annotations, note] };
  });
  return changed ? out : list;
}

function compareMoveHistoryEntries(a, b) {
  if (a.moveDate !== b.moveDate) return a.moveDate < b.moveDate ? 1 : -1;
  return cleanMoveHistoryKey(a.id).localeCompare(cleanMoveHistoryKey(b.id));
}

export function moveHistoryForCustomer(list, customerId) {
  const key = cleanMoveHistoryKey(customerId);
  if (!key) return [];
  return normalizeMoveHistoryList(list)
    .filter(entry => cleanMoveHistoryKey(entry.customerId) === key)
    .sort(compareMoveHistoryEntries);
}

/**
 * The current address is always the latest entry: the new mohalla and
 * address of the newest move. Empty when no move is recorded.
 */
export function currentAddressForCustomer(list, customerId) {
  const moves = moveHistoryForCustomer(list, customerId);
  if (!moves.length) return { mohalla: '', address: '' };
  const latest = moves[0];
  return { mohalla: latest.newMohalla, address: latest.newAddress };
}

export function moveHistoryRowText(rawEntry) {
  const entry = normalizeMoveHistoryEntry(rawEntry);
  if (!entry) return '';
  const from = [entry.oldMohalla, entry.oldAddress].filter(Boolean).join(', ') || 'previous address not recorded';
  const to = [entry.newMohalla, entry.newAddress].filter(Boolean).join(', ') || 'new address not recorded';
  return `${to} — moved ${entry.moveDate} — from ${from}`;
}

export function moveHistorySummaryText(entries) {
  const list = normalizeMoveHistoryList(entries);
  if (list.length === 0) return 'No move recorded yet.';
  if (list.length === 1) return '1 move recorded.';
  return `${list.length} moves recorded.`;
}

export function moveHouseHistorySectionHtml(customer, entries) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return '';
  const moves = moveHistoryForCustomer(entries, customer.id);
  const current = currentAddressForCustomer(entries, customer.id);
  const currentLine = moves.length
    ? `<p class="mvh-current">Current address: ${escapeMoveHistoryHtml([current.mohalla, current.address].filter(Boolean).join(', ') || 'not recorded')} — from the latest move on ${escapeMoveHistoryHtml(moves[0].moveDate)}.</p>`
    : '<p class="mvh-current">No move recorded yet — the address on the profile is the current one.</p>';
  const listHtml = moves.length
    ? `<ul class="mvh-list">${moves.map(entry => {
      const annotationsHtml = entry.annotations.length
        ? `<ul class="mvh-annotations">${entry.annotations.map(note => `<li>${escapeMoveHistoryHtml(note.text)}<span class="mvh-annotation-date">noted ${escapeMoveHistoryHtml(note.date)}</span></li>`).join('')}</ul>`
        : '';
      return `<li><span class="mvh-move">${escapeMoveHistoryHtml(moveHistoryRowText(entry))}</span>${annotationsHtml}<form class="mvh-annotate" data-move-history-annotate="${escapeMoveHistoryHtml(entry.id)}"><label>Add a note to this move<span class="required-star" aria-hidden="true">*</span> <input type="text" maxlength="200" placeholder="e.g. keys handed over" required></label><label>Date<span class="required-star" aria-hidden="true">*</span> <input type="date" class="mvh-annotate-date" required></label><button type="submit" class="secondary-button">Add note</button></form></li>`;
    }).join('')}</ul>`
    : '<p class="mvh-none">No move recorded yet.</p>';
  const formHtml = `<form class="mvh-form" id="mvhForm"><label for="mvhOldMohalla">Old mohalla<input id="mvhOldMohalla" type="text" maxlength="60" placeholder="e.g. Mohalla A"></label><label for="mvhOldAddress">Old address<input id="mvhOldAddress" type="text" maxlength="120"></label><label for="mvhNewMohalla">New mohalla<input id="mvhNewMohalla" type="text" maxlength="60" placeholder="e.g. Mohalla B"></label><label for="mvhNewAddress">New address<input id="mvhNewAddress" type="text" maxlength="120"></label><label for="mvhDate">Move date<span class="required-star" aria-hidden="true">*</span> <input id="mvhDate" type="date" required></label><button type="submit" class="primary-button" id="mvhSaveBtn">Record move</button></form>`;
  return `<section class="profile-custody-section profile-move-house-history" aria-label="Move-house history"><h4>Move-house history</h4><p>When a customer moves within Shahdara, the old address is kept here as history, so the collector follows the person instead of a stale address. Recording a move never changes any bill, payment, or dues; a move entry is never edited, only annotated.</p>${currentLine}<p class="mvh-summary">${escapeMoveHistoryHtml(moveHistorySummaryText(moves))}</p>${listHtml}${formHtml}</section>`;
}
