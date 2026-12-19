// Plan 302 (Plan 203-350) — Licence renewal reminder queue.
//
// A licence or subscription renewal date sits in the tracker and is
// still missed, because nothing surfaces it as an upcoming action.
// This module builds a reminder queue from the tracker entries the
// caller supplies: it lists tracker entries by renewal date with a
// reminder status, and adds no licence fields of its own; the tracker
// remains the record of record.
//
// What this module is NOT, stated plainly:
//   - It is not the tracker. It never records, edits, or removes a
//     licence or subscription entry; the tracker stays the record of
//     record and is only read through the entries the caller passes in.
//   - It is not a reminder that sends anything. Marking a reminder
//     seen only records that the operator has seen it; nothing is sent
//     automatically, and no licence, subscription, bill, or payment
//     record is changed by that mark.
//   - It is not a renewal itself. A reminder being seen, or a renewal
//     being overdue, never renews anything; renewal still happens in
//     the tracker by hand.
//   - It is not an expense, bill, or payment record. No amount is
//     parsed, totalled, or written into any other record here.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every tracker
//     entry, the reference date, and the list of seen reminder ids,
//     and the module never reads storage, the clock, or the network,
//     and never touches another record type.
//   - A reminder links to its tracker entry by id only, so the queue
//     can never rewrite the entry it points at.
//   - Unknown fields are dropped, so no bill, payment, expense,
//     customer, or sending field can ever creep into a reminder.
//   - The seen list only ever grows by id: marking a reminder seen
//     never mutates the caller's list.

function text(value) {
  return typeof value === 'string' ? value.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '').trim() : '';
}

function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return text(value);
}

function idKey(value) {
  return idText(value).replace(/\s+/g, ' ').toLowerCase();
}

const PLACEHOLDER_NAMES = new Set(['-', '--', 'n/a', 'na', 'unknown', 'none', 'null', 'undefined', 'test', 'نامعلوم']);
function isPlaceholder(value) {
  return PLACEHOLDER_NAMES.has(text(value).replace(/\s+/g, ' ').toLowerCase());
}

function foldStatus(value) {
  return text(value).toLowerCase().replace(/[\s-]+/g, '_');
}

function cleanDaysUntil(value, status) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) return null;
  if (status === 'overdue' && value >= 0) return null;
  if (status === 'upcoming' && value < 0) return null;
  return value;
}

function foldDigits(value) {
  return String(value ?? '').replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return String(code - 0xff10);
  });
}


function lower(value) {
  return text(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsv(value) {
  let str = String(value);
  if (/^[=+@\t\r]/.test(str) || /^-[^0-9]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isStrictDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1000) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= maxDay;
}

function dateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value));
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function normalizeTrackerEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = idText(raw.id);
  const toolName = text(raw.toolName);
  const renewalDate = foldDigits(text(raw.renewalDate));
  if (!id || isPlaceholder(id) || !toolName || isPlaceholder(toolName)) return null;
  if (!isStrictDate(renewalDate)) return null;
  const foldedStatus = foldStatus(raw.status);
  if (['deleted', 'cancelled', 'canceled', 'archived', 'removed'].includes(foldedStatus)) return null;
  const status = foldedStatus === 'renewed' ? 'renewed' : 'active';
  const renewedDate = foldDigits(text(raw.renewedDate));
  if (renewedDate && !isStrictDate(renewedDate)) return null;
  return {
    id,
    toolName,
    provider: isPlaceholder(raw.provider) ? '' : text(raw.provider),
    renewalDate,
    status,
    renewedDate: status === 'renewed' ? renewedDate : '',
  };
}

function normalizeTrackerEntryList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seenIds = new Set();
  for (const item of raw) {
    const entry = normalizeTrackerEntry(item);
    if (!entry) continue;
    if (seenIds.has(idKey(entry.id))) continue;
    seenIds.add(idKey(entry.id));
    out.push(entry);
  }
  return out;
}

function reminderStatus(entry, today) {
  const item = normalizeTrackerEntry(entry);
  const ref = foldDigits(text(today));
  if (!item || !isStrictDate(ref)) return '';
  if (item.status === 'renewed') return 'renewed';
  return item.renewalDate < ref ? 'overdue' : 'upcoming';
}

function daysUntilRenewal(entry, today) {
  const item = normalizeTrackerEntry(entry);
  const ref = foldDigits(text(today));
  if (!item || !isStrictDate(ref)) return null;
  const [ry, rm, rd] = dateParts(item.renewalDate);
  const [ty, tm, td] = dateParts(ref);
  const renewalDay = Date.UTC(ry, rm - 1, rd) / 86400000;
  const todayDay = Date.UTC(ty, tm - 1, td) / 86400000;
  return renewalDay - todayDay;
}

function normalizeSeenList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const id = text(item);
    if (!id || isPlaceholder(id) || seen.has(idKey(id))) continue;
    seen.add(idKey(id));
    out.push(id);
  }
  return out;
}

function isReminderSeen(seenIds, licenceId) {
  return normalizeSeenList(seenIds).some((id) => idKey(id) === idKey(licenceId));
}

function markReminderSeen(seenIds, licenceId) {
  const seen = normalizeSeenList(seenIds);
  const id = idText(licenceId);
  if (!id || isPlaceholder(id) || seen.some((item) => idKey(item) === idKey(id))) return seen;
  return [...seen, id];
}

function compareText(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function buildReminder(entry, today, seenIds) {
  const item = normalizeTrackerEntry(entry);
  if (!item) return null;
  const status = reminderStatus(item, today);
  if (!status) return null;
  return {
    licenceId: item.id,
    toolName: item.toolName,
    provider: item.provider,
    renewalDate: item.renewalDate,
    status,
    seen: isReminderSeen(seenIds, item.id),
    daysUntil: daysUntilRenewal(item, today),
  };
}

function renewalReminderQueue(list, today, seenIds) {
  const entries = normalizeTrackerEntryList(list);
  const queue = [];
  for (const entry of entries) {
    const reminder = buildReminder(entry, today, seenIds);
    if (reminder) queue.push(reminder);
  }
  return queue.sort((a, b) =>
    compareText(a.renewalDate, b.renewalDate) ||
    compareText(lower(a.toolName), lower(b.toolName)) ||
    compareText(a.licenceId, b.licenceId));
}

function upcomingReminders(list, today, seenIds) {
  return renewalReminderQueue(list, today, seenIds).filter((reminder) => reminder.status === 'upcoming');
}

function overdueReminders(list, today, seenIds) {
  return renewalReminderQueue(list, today, seenIds).filter((reminder) => reminder.status === 'overdue');
}

function unseenReminders(queue) {
  if (!Array.isArray(queue)) return [];
  return queue.filter((reminder) => reminder && typeof reminder === 'object' && reminder.seen !== true);
}

function renewalReminderText(reminder) {
  if (!reminder || typeof reminder !== 'object') return '';
  const licenceId = idText(reminder.licenceId);
  const toolName = text(reminder.toolName);
  const renewalDate = foldDigits(text(reminder.renewalDate));
  const status = foldStatus(reminder.status);
  if (!licenceId || isPlaceholder(licenceId) || !toolName || isPlaceholder(toolName) || !isStrictDate(renewalDate)) return '';
  if (status !== 'upcoming' && status !== 'overdue' && status !== 'renewed') return '';
  const parts = [
    toolName,
    reminder.provider && !isPlaceholder(reminder.provider) ? `provider ${text(reminder.provider)}` : '',
    `renews ${renewalDate}`,
  ];
  const daysUntil = cleanDaysUntil(reminder.daysUntil, status);
  if (status === 'renewed') parts.push('renewed');
  else if (status === 'overdue') parts.push(daysUntil !== null ? `OVERDUE by ${-daysUntil} day${-daysUntil === 1 ? '' : 's'}` : 'OVERDUE');
  else parts.push(daysUntil !== null ? (daysUntil === 0 ? 'due today' : `due in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`) : 'upcoming');
  parts.push(reminder.seen === true ? 'seen' : 'unseen');
  return parts.filter(Boolean).join(' — ');
}

function renewalReminderSummaryText(queue) {
  const reminders = Array.isArray(queue) ? queue.filter((reminder) => reminder && typeof reminder === 'object') : [];
  const overdue = reminders.filter((reminder) => foldStatus(reminder.status) === 'overdue').length;
  const upcoming = reminders.filter((reminder) => foldStatus(reminder.status) === 'upcoming').length;
  const renewed = reminders.filter((reminder) => foldStatus(reminder.status) === 'renewed').length;
  const unseen = reminders.filter((reminder) => reminder.seen !== true).length;
  return `${reminders.length} renewal${reminders.length === 1 ? '' : 's'} in queue: ${overdue} overdue, ${upcoming} upcoming, ${renewed} renewed, ${unseen} unseen`;
}

function renewalReminderHtml(reminder) {
  if (!reminder || typeof reminder !== 'object') return '';
  const textLine = renewalReminderText(reminder);
  if (!textLine) return '';
  const status = foldStatus(reminder.status);
  const daysUntil = cleanDaysUntil(reminder.daysUntil, status);
  return `<p><strong>${escapeHtml(text(reminder.toolName))}</strong>${reminder.provider && !isPlaceholder(reminder.provider) ? ` — provider ${escapeHtml(text(reminder.provider))}` : ''}; renews ${escapeHtml(foldDigits(text(reminder.renewalDate)))}; ${escapeHtml(status)}${status === 'overdue' && daysUntil !== null ? ` by ${-daysUntil} day${-daysUntil === 1 ? '' : 's'}` : ''}${status === 'upcoming' && daysUntil !== null ? (daysUntil === 0 ? ' today' : ` in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`) : ''}; ${reminder.seen === true ? 'seen' : 'unseen'}. Tracker entry ${escapeHtml(idText(reminder.licenceId))}.</p>`;
}

function renewalReminderQueueHtml(queue) {
  if (!Array.isArray(queue)) return '';
  return queue.map((reminder) => renewalReminderHtml(reminder)).join('');
}

function renewalReminderCsv(queue) {
  const rows = [['licenceId', 'toolName', 'provider', 'renewalDate', 'status', 'daysUntil', 'seen']];
  const reminders = Array.isArray(queue) ? queue : [];
  for (const reminder of reminders) {
    if (!reminder || typeof reminder !== 'object') continue;
    const status = foldStatus(reminder.status);
    const daysUntil = cleanDaysUntil(reminder.daysUntil, status);
    rows.push([
      idText(reminder.licenceId),
      text(reminder.toolName),
      isPlaceholder(reminder.provider) ? '' : text(reminder.provider),
      foldDigits(text(reminder.renewalDate)),
      status,
      daysUntil !== null ? String(daysUntil) : '',
      reminder.seen === true ? 'yes' : 'no',
    ]);
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
}

function renewalReminderFilename() {
  return 'renewal-reminders.csv';
}

export {
  isStrictDate,
  normalizeTrackerEntry,
  normalizeTrackerEntryList,
  reminderStatus,
  daysUntilRenewal,
  normalizeSeenList,
  isReminderSeen,
  markReminderSeen,
  buildReminder,
  renewalReminderQueue,
  upcomingReminders,
  overdueReminders,
  unseenReminders,
  renewalReminderText,
  renewalReminderSummaryText,
  renewalReminderHtml,
  renewalReminderQueueHtml,
  renewalReminderCsv,
  renewalReminderFilename,
};
