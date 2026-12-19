// Plan 24 (Plan 1-100) — Repeat-fault flag for chronic problems.
//
// A customer whose connection fails every few weeks is treated as a
// fresh case each time, so a weak cable, a faulty ONU, or a bad
// splitter segment is never recognised as a pattern. This module is
// the READ-ONLY flag for that pattern, computed from the Plan 21
// ticket log: a customer with a set number of tickets in the same
// category within an operator-set window (default 3 in 60 days) is
// flagged as repeat-fault, with the past tickets that caused the
// flag listed alongside it.
//
// Scope fence, stated plainly:
//   - The flag is computed, never stored on a ticket, a customer,
//     or any other record. Flagging changes no billing, no priority
//     rule, and no customer status by itself: this module holds no
//     bill, payment, priority, or customer-status field, and the
//     caller passes no such records in. A flagged customer is
//     still visited, billed, and prioritised exactly as before —
//     the operator simply sees the pattern first.
//   - It is not a second ticket system and it does not replace
//     Plan 21's log, Plan 22's outage grouping, or Plan 23's
//     dispatch queue. It reads the same ticket rows those panels
//     read and adds one derived view on top of them.
//   - The window is anchored at the caller-supplied today, so a
//     flag disappears on its own when the window passes without a
//     new ticket in that category: no ticket is ever deleted or
//     rewritten to make a flag go away.
//
// How the fence is kept in this module:
//   - It is import-free: the caller supplies every ticket, every
//     date, and today, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - A ticket without a customer, with a category outside Plan
//     21's five, or without a real reported date cannot be placed
//     inside a window, so it never causes a flag — it is dropped
//     from the computation, never invented. A ticket reported in
//     the future is likewise outside every window ending today.
//   - The window is inclusive on both ends: a ticket reported
//     exactly windowDays - 1 days before today still counts, and
//     a ticket reported exactly today counts. Anything older
//     than that is outside the window, even by one day.
//   - Invalid operator settings fall back to the defaults as a
//     whole (3 tickets in 60 days), so a bad threshold or window
//     can never silently flag every single ticket or flag none.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Plan 21's five categories, repeated here so this module stays
// import-free; the values must match ticket-log.js exactly.
export const REPEAT_FAULT_CATEGORIES = [
  'no_connection',
  'slow_speed',
  'billing_query',
  'device_fault',
  'relocation_request',
];

export const REPEAT_FAULT_CATEGORY_LABELS = {
  no_connection: 'No connection',
  slow_speed: 'Slow speed',
  billing_query: 'Billing query',
  device_fault: 'Device fault',
  relocation_request: 'Relocation request',
};

export const REPEAT_FAULT_DEFAULT_THRESHOLD = 3;
export const REPEAT_FAULT_DEFAULT_WINDOW_DAYS = 60;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Urdu/Arabic-Indic digits fold to ASCII so a date or setting typed
// on an Urdu keyboard lands in the same window as its ASCII twin.
function foldDigits(value) {
  return String(value ?? '').replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'none', 'unknown', 'not recorded', '.']);

// Display text: bidi marks stripped, whitespace collapsed, and a
// placeholder reads as empty instead of posing as a real name.
function displayText(value) {
  const clean = text(value).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ');
  return PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

// An id as text: numeric ids canonicalise to strings, placeholders
// read as no id at all.
function idText(value) {
  const clean = typeof value === 'number' && Number.isFinite(value) ? String(value) : displayText(value);
  return PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

// Alias key: case and separator spelling never split one customer
// or ticket into two ('C-1', 'c 1' and 'C1' are the same id).
function idKey(value) {
  return idText(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function foldCategory(value) {
  return text(value).toLowerCase().replace(/[\s-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

function truthyFlag(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['yes', 'true', '1'].includes(value.trim().toLowerCase());
}

function safeCount(value) {
  const num = typeof value === 'number' ? value : Number(foldDigits(text(value)));
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  // Spreadsheet formula guard: a text cell starting with =, +, - or
  // @ must never execute when the CSV is opened.
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(str.trimStart())) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// A real calendar date in YYYY-MM-DD form, or null. 2026-02-30 is
// rejected: the Date round-trip must reproduce the same string.
export function validRepeatFaultDate(value) {
  const str = foldDigits(text(value));
  if (!DATE_RE.test(str) || str.startsWith('0000-')) return null;
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === str ? str : null;
}

// Whole days from dateA to dateB (UTC calendar days), or null when
// either date is not a real calendar date.
export function wholeDaysBetweenRepeatFaultDates(dateA, dateB) {
  const a = validRepeatFaultDate(dateA);
  const b = validRepeatFaultDate(dateB);
  if (!a || !b) return null;
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

function dateMinusDays(date, days) {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() - days);
  return parsed.toISOString().slice(0, 10);
}

// Operator settings, normalised. A threshold below 2 would flag
// every single ticket, and a window below 1 day would flag nothing
// real, so either out-of-range value falls back to the defaults
// as a whole — the settings never silently collapse to a
// meaningless pair. Non-integer values are floored only when they
// stay in range; anything else is a default.
export function normalizeRepeatFaultSettings(input) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const parseSetting = (value) => (typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(foldDigits(value.trim())) : NaN);
  const threshold = parseSetting(raw.threshold);
  const windowDays = parseSetting(raw.windowDays);
  const thresholdOk = Number.isFinite(threshold)
    && Math.floor(threshold) === threshold && threshold >= 2 && threshold <= 99;
  const windowOk = Number.isFinite(windowDays)
    && Math.floor(windowDays) === windowDays && windowDays >= 1 && windowDays <= 365;
  if (!thresholdOk || !windowOk) {
    return {
      threshold: REPEAT_FAULT_DEFAULT_THRESHOLD,
      windowDays: REPEAT_FAULT_DEFAULT_WINDOW_DAYS,
    };
  }
  return { threshold, windowDays };
}

// One ticket row, normalised for window counting. Returns null for
// a ticket without a customer, with a category outside Plan 21's
// five, or without a real reported date — such a row cannot be
// placed inside a window, so it never causes a flag.
export function normalizeRepeatFaultTicket(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (truthyFlag(entry.deleted) || truthyFlag(entry.archived)) return null;
  if (['deleted', 'archived'].includes(foldCategory(entry.status))) return null;
  const customerId = idText(entry.customerId);
  if (!customerId) return null;
  const category = foldCategory(entry.category);
  if (!REPEAT_FAULT_CATEGORIES.includes(category)) return null;
  const reportedDate = validRepeatFaultDate(entry.reportedDate);
  if (!reportedDate) return null;
  return {
    id: idText(entry.id),
    customerId,
    customerName: displayText(entry.customerName),
    mohalla: displayText(entry.mohalla),
    category,
    reportedDate,
  };
}

// Every usable ticket row, normalised, with unusable entries
// dropped. Input order is preserved; inputs are never mutated.
export function normalizeRepeatFaultTicketList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  for (const entry of list) {
    const ticket = normalizeRepeatFaultTicket(entry);
    if (!ticket) continue;
    // The same ticket listed twice is one fault, never two.
    const key = idKey(ticket.id);
    if (key && seenIds.has(key)) continue;
    if (key) seenIds.add(key);
    out.push(ticket);
  }
  return out;
}

// The repeat-fault flags for one ticket list. One flag per
// (customer, category) pair that has at least `threshold` tickets
// inside the window ending at `today` (inclusive both ends, so
// the window starts windowDays - 1 days before today). Each flag
// links to exactly the tickets that caused it — the qualifying
// tickets inside the window, oldest first — and to nothing else.
// A flag carries no billing, priority, or status field, because
// flagging changes none of those. Sorted by customer name A–Z,
// then category label, then customer id. Inputs are never mutated.
export function buildRepeatFaultFlags(list, options = {}) {
  const today = validRepeatFaultDate(options.today);
  if (!today) return [];
  const settings = normalizeRepeatFaultSettings(options);
  const windowStart = dateMinusDays(today, settings.windowDays - 1);
  const groups = new Map();
  for (const ticket of normalizeRepeatFaultTicketList(list)) {
    if (ticket.reportedDate < windowStart || ticket.reportedDate > today) continue;
    const key = `${idKey(ticket.customerId)}\n${ticket.category}`;
    if (!groups.has(key)) {
      groups.set(key, {
        customerId: ticket.customerId,
        customerName: ticket.customerName,
        mohalla: ticket.mohalla,
        category: ticket.category,
        tickets: [],
      });
    }
    const group = groups.get(key);
    if (!group.customerName && ticket.customerName) group.customerName = ticket.customerName;
    if (!group.mohalla && ticket.mohalla) group.mohalla = ticket.mohalla;
    group.tickets.push(ticket);
  }
  const flags = [];
  for (const group of groups.values()) {
    if (group.tickets.length < settings.threshold) continue;
    const tickets = [...group.tickets].sort((a, b) => {
      if (a.reportedDate !== b.reportedDate) return a.reportedDate < b.reportedDate ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    flags.push({
      customerId: group.customerId,
      customerName: group.customerName,
      mohalla: group.mohalla,
      category: group.category,
      categoryLabel: REPEAT_FAULT_CATEGORY_LABELS[group.category] ?? group.category,
      count: tickets.length,
      threshold: settings.threshold,
      windowDays: settings.windowDays,
      windowStart,
      windowEnd: today,
      latestDate: tickets[tickets.length - 1].reportedDate,
      ticketIds: tickets.map((ticket) => ticket.id),
      tickets,
    });
  }
  return flags.sort((a, b) => {
    const name = (a.customerName || a.customerId).localeCompare(b.customerName || b.customerId);
    if (name !== 0) return name;
    const category = a.categoryLabel.localeCompare(b.categoryLabel);
    if (category !== 0) return category;
    return a.customerId.localeCompare(b.customerId);
  });
}

// Counts for a flag list: flagged customers and flags, and the
// largest ticket count on any single flag.
function cleanFlags(flags) {
  if (!Array.isArray(flags)) return [];
  return flags.filter((flag) => flag && typeof flag === 'object' && idText(flag.customerId));
}

export function repeatFaultSummary(flags) {
  const list = cleanFlags(flags);
  const customers = new Set(list.map((flag) => idKey(flag.customerId)));
  return {
    flags: list.length,
    customers: customers.size,
    largestCount: list.reduce((max, flag) => Math.max(max, safeCount(flag.count)), 0),
  };
}

export function repeatFaultSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return 'No repeat-fault flags';
  const flags = safeCount(summary.flags);
  const customers = safeCount(summary.customers);
  if (!flags) return 'No repeat-fault flags';
  return `${flags} repeat-fault flag${flags === 1 ? '' : 's'} on ${customers} customer${customers === 1 ? '' : 's'}`;
}

function flagLabel(flag) {
  const category = foldCategory(flag && flag.category);
  return Object.hasOwn(REPEAT_FAULT_CATEGORY_LABELS, category)
    ? REPEAT_FAULT_CATEGORY_LABELS[category]
    : displayText(flag && flag.category);
}

// One block per flag, escaped, naming the customer, the category,
// how many tickets in how many days, the window, and the ticket
// ids and dates that caused the flag — and nothing else.
export function repeatFaultHtml(flags, options = {}) {
  const list = cleanFlags(flags);
  if (!list.length) return '<p class="empty-state">No repeat-fault flags at these settings.</p>';
  const showTickets = !options || options.showTickets !== false;
  return list.map((flag) => {
    const tickets = Array.isArray(flag.tickets) ? flag.tickets.filter((t) => t && typeof t === 'object') : [];
    const ticketLines = showTickets && tickets.length
      ? `<div>Tickets: ${tickets.map((ticket) => `${escapeHtml(idText(ticket.id) || 'no id')} (${escapeHtml(displayText(ticket.reportedDate))})`).join(', ')}</div>`
      : '';
    const mohalla = displayText(flag.mohalla);
    return `<div class="repeat-fault-flag-row"><strong>${escapeHtml(displayText(flag.customerName) || idText(flag.customerId))}</strong> · ${escapeHtml(flagLabel(flag))} · ${escapeHtml(safeCount(flag.count))} tickets in ${escapeHtml(safeCount(flag.windowDays))} days (threshold ${escapeHtml(safeCount(flag.threshold))}) · Window: ${escapeHtml(displayText(flag.windowStart))} to ${escapeHtml(displayText(flag.windowEnd))} · Latest: ${escapeHtml(displayText(flag.latestDate))}${mohalla ? ` · ${escapeHtml(mohalla)}` : ''}${ticketLines}</div>`;
  }).join('');
}

export function repeatFaultCsv(flags) {
  const list = cleanFlags(flags);
  const header = ['Customer', 'Mohalla', 'Category', 'Ticket count', 'Threshold', 'Window days', 'Window start', 'Window end', 'Latest ticket date', 'Ticket ids'];
  const lines = [header.map(csvCell).join(',')];
  for (const flag of list) {
    const ticketIds = Array.isArray(flag.ticketIds)
      ? flag.ticketIds.map((id) => idText(id)).filter(Boolean)
      : (Array.isArray(flag.tickets) ? flag.tickets.map((t) => idText(t && t.id)).filter(Boolean) : []);
    lines.push([
      displayText(flag.customerName) || idText(flag.customerId), displayText(flag.mohalla),
      flagLabel(flag), safeCount(flag.count), safeCount(flag.threshold), safeCount(flag.windowDays),
      displayText(flag.windowStart), displayText(flag.windowEnd), displayText(flag.latestDate),
      ticketIds.join('; '),
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function repeatFaultFilename() {
  return 'repeat-fault-flags.csv';
}
