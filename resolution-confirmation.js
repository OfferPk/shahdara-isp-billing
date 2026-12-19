// Plan 25 (Plan 1-100) — Post-resolution confirmation draft and reopen
// window.
//
// A ticket is closed when the technician leaves, but if the fault
// returns the next day the customer must start again from scratch,
// and nobody checks whether the fix actually held. This module is
// the follow-through for a resolved ticket only: one short bilingual
// confirmation draft (what was fixed, when, and how to report a
// return), plus a reopen window in which the same ticket can be
// reopened with its history intact.
//
// Scope fence, stated plainly:
//   - This is not a second ticket system and it does not replace
//     Plan 21's ticket log: it reads the same ticket rows, and a
//     reopen changes only the matched ticket's status, exactly as
//     Plan 21's own status change does. It never touches a bill,
//     a payment, a lifecycle record, a connection-register record
//     (Plan 17), or a field-visit outcome (Plan 2).
//   - Nothing here sends anything. The draft is prepared for the
//     operator to send through the existing WhatsApp route; the
//     caller decides when, and to whom, it goes.
//   - Reopening inside the window keeps the ticket's original id
//     and every other field: only its status moves back to open.
//     Past the window, the old ticket is left exactly as it is
//     and a NEW ticket is created, linked to the old one by a
//     caller-owned link record (and by a note on the new ticket
//     naming the old ticket), so the old history is never
//     rewritten and the new case is never a silent duplicate.
//   - The reopen window is anchored at the date the ticket was
//     first seen resolved, because Plan 21's ticket rows carry no
//     resolved date of their own. The caller records that date
//     (see recordResolution); a ticket with no recorded
//     resolution date has an unknown window, never a guessed one.
//
// How the fence is kept in this module:
//   - It is import-free: the caller supplies every ticket, every
//     resolution record, every date, and today, and the module
//     never reads storage, the clock, or the network, and never
//     mutates an input.
//   - A ticket without a customer, or with a category outside
//     Plan 21's five, is not a ticket here: normalisation returns
//     null instead of inventing a customer or a category. A bad
//     reported or resolved date becomes null — shown as
//     "Not recorded", never guessed.
//   - An invalid reopen window falls back to the default (7 days)
//     as a whole, so a bad setting can never silently reopen
//     everything or nothing.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Plan 21's five categories, repeated here so this module stays
// import-free; the values must match ticket-log.js exactly.
export const RESOLUTION_CATEGORIES = [
  'no_connection',
  'slow_speed',
  'billing_query',
  'device_fault',
  'relocation_request',
];

export const RESOLUTION_CATEGORY_LABELS = {
  no_connection: 'No connection',
  slow_speed: 'Slow speed',
  billing_query: 'Billing query',
  device_fault: 'Device fault',
  relocation_request: 'Relocation request',
};

export const RESOLUTION_CONFIRMATION_VARIANTS = {
  ROMAN: 'roman',
  URDU: 'urdu',
};

export const RESOLUTION_DEFAULT_WINDOW_DAYS = 7;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Urdu/Arabic-Indic digits fold to ASCII so a date or window typed
// on an Urdu keyboard matches its ASCII twin.
function foldDigits(value) {
  return String(value ?? '').replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'none', 'unknown', 'not recorded', '.']);

function displayText(value) {
  const clean = text(value).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ');
  return PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

function idText(value) {
  const clean = typeof value === 'number' && Number.isFinite(value) ? String(value) : displayText(value);
  return PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}

// Alias key: case and separator spelling never split one ticket
// into two ('T-1', 't 1' and 'T1' are the same ticket).
function idKey(value) {
  return idText(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function foldToken(value) {
  return text(value).toLowerCase().replace(/[\s-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

function safeCount(value) {
  const num = typeof value === 'number' ? value : Number(foldDigits(text(value)));
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function categoryLabel(category) {
  const folded = foldToken(category);
  return Object.hasOwn(RESOLUTION_CATEGORY_LABELS, folded)
    ? RESOLUTION_CATEGORY_LABELS[folded]
    : displayText(category);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(str.trimStart())) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// A real calendar date in YYYY-MM-DD form, or null. 2026-02-30 is
// rejected: the Date round-trip must reproduce the same string.
export function validResolutionDate(value) {
  const str = foldDigits(text(value));
  if (!DATE_RE.test(str) || str.startsWith('0000-')) return null;
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === str ? str : null;
}

// Whole days from dateA to dateB (UTC calendar days), or null when
// either date is not a real calendar date.
export function wholeDaysBetweenResolutionDates(dateA, dateB) {
  const a = validResolutionDate(dateA);
  const b = validResolutionDate(dateB);
  if (!a || !b) return null;
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

// A date shifted forward by a whole number of days, or null.
export function addResolutionDays(date, days) {
  const clean = validResolutionDate(date);
  if (!clean || !Number.isInteger(days) || Math.abs(days) > 36600) return null;
  const ms = Date.parse(`${clean}T00:00:00Z`) + days * 86400000;
  const shifted = new Date(ms);
  if (Number.isNaN(shifted.getTime())) return null;
  const out = shifted.toISOString().slice(0, 10);
  return validResolutionDate(out);
}

// The reopen window in days: a positive integer, or the default
// when the caller's value is missing, fractional, zero, or
// negative — never a silent zero-day or endless window.
export function normalizeReopenWindowDays(value) {
  const days = typeof value === 'string' && value.trim() !== '' ? Number(foldDigits(value.trim())) : value;
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : RESOLUTION_DEFAULT_WINDOW_DAYS;
}

// Normalised ticket, or null when the entry cannot be a ticket:
// no customer, or a category outside the plan's five. The returned
// object is fresh; the input is never mutated. Every field Plan 21
// stores is carried, so a reopened list can be saved back through
// the ticket log's own store without losing a field.
export function normalizeConfirmationTicket(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const customerId = idText(entry.customerId);
  if (!customerId) return null;
  const category = foldToken(entry.category);
  if (!RESOLUTION_CATEGORIES.includes(category)) return null;
  // Stored status folds to its canonical spelling, so a resolved
  // ticket never silently reads as open or unknown.
  const status = foldToken(entry.status);
  return {
    id: idText(entry.id),
    customerId,
    customerName: displayText(entry.customerName),
    mohalla: displayText(entry.mohalla),
    mohallaKey: displayText(entry.mohallaKey),
    category,
    priority: foldToken(entry.priority),
    status: PLACEHOLDERS.has(status) ? 'open' : status,
    reportedDate: validResolutionDate(entry.reportedDate),
    assignee: displayText(entry.assignee),
    note: displayText(entry.note),
  };
}

// Every ticket in the list, normalised, with unusable entries
// dropped. Input order is preserved; inputs are never mutated.
export function normalizeConfirmationTicketList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  for (const entry of list) {
    const ticket = normalizeConfirmationTicket(entry);
    if (!ticket) continue;
    const key = idKey(ticket.id);
    if (key && seenIds.has(key)) continue;
    if (key) seenIds.add(key);
    out.push(ticket);
  }
  return out;
}

// Only resolved tickets offer a confirmation draft.
export function resolvedConfirmationTickets(list) {
  return normalizeConfirmationTicketList(list).filter((ticket) => ticket.status === 'resolved');
}

// ---- Resolution records: when a ticket was first seen resolved ----

// One record: the ticket id and the date it was first seen resolved.
// A record without a ticket id or a real date is dropped, never
// invented.
export function normalizeResolutionList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const ticketId = idText(entry.ticketId);
    const resolvedDate = validResolutionDate(entry.resolvedDate);
    if (!ticketId || !resolvedDate || seen.has(idKey(ticketId))) continue;
    seen.add(idKey(ticketId));
    out.push({ ticketId, resolvedDate });
  }
  return out;
}

// Record a ticket as resolved on a date. If the ticket already has
// a record, the first date stands — the window is anchored at the
// first resolution, not reset by re-rendering. A bad ticket id or
// date leaves the list unchanged.
export function recordResolution(list, ticketId, resolvedDate) {
  const clean = normalizeResolutionList(list);
  const id = idText(ticketId);
  const date = validResolutionDate(resolvedDate);
  if (!id || !date) return clean;
  if (clean.some((entry) => idKey(entry.ticketId) === idKey(id))) return clean;
  return [...clean, { ticketId: id, resolvedDate: date }];
}

// The recorded resolution date for one ticket, or null.
export function resolutionDateFor(list, ticketId) {
  const clean = normalizeResolutionList(list);
  const entry = clean.find((item) => idKey(item.ticketId) === idKey(ticketId) && idKey(ticketId));
  return entry ? entry.resolvedDate : null;
}

// ---- Reopen window ----

// The reopen decision for one ticket. Returns:
//   - { eligible: true } when the ticket is resolved and today is
//     inside its window (inclusive both ends: a ticket resolved
//     exactly windowDays ago is still inside);
//   - { eligible: false, reason: 'window_passed' } when the window
//     has passed — the old ticket stays as it is and a new,
//     linked ticket is the way back;
//   - { eligible: false, reason: 'not_resolved' } for any ticket
//     that is not resolved (open, assigned, in progress, closed);
//   - { eligible: 'unknown', reason: 'no_resolution_date' } when
//     the ticket is resolved but no resolution date was recorded
//     — the window cannot be judged, so it is never guessed.
export function reopenDecision(ticket, resolutions, today, windowDays) {
  const clean = normalizeConfirmationTicket(ticket);
  const window = normalizeReopenWindowDays(windowDays);
  if (!clean) return { eligible: false, reason: 'not_a_ticket', windowDays: window, daysSinceResolved: null, windowEndDate: null };
  if (clean.status !== 'resolved') {
    return { eligible: false, reason: 'not_resolved', windowDays: window, daysSinceResolved: null, windowEndDate: null };
  }
  const resolvedDate = resolutionDateFor(resolutions, clean.id);
  if (!resolvedDate) {
    return { eligible: 'unknown', reason: 'no_resolution_date', windowDays: window, daysSinceResolved: null, windowEndDate: null };
  }
  const days = wholeDaysBetweenResolutionDates(resolvedDate, today);
  if (days === null) {
    return { eligible: 'unknown', reason: 'bad_today', windowDays: window, daysSinceResolved: null, windowEndDate: addResolutionDays(resolvedDate, window) };
  }
  const windowEndDate = addResolutionDays(resolvedDate, window);
  if (days < 0) {
    // A resolution dated in the future cannot be judged yet; it is
    // unknown, never silently eligible.
    return { eligible: 'unknown', reason: 'resolution_in_future', windowDays: window, daysSinceResolved: null, windowEndDate };
  }
  const daysSinceResolved = days;
  if (daysSinceResolved <= window) {
    return { eligible: true, reason: 'within_window', windowDays: window, daysSinceResolved, windowEndDate };
  }
  return { eligible: false, reason: 'window_passed', windowDays: window, daysSinceResolved, windowEndDate };
}

// Reopen one resolved ticket inside its window: only the matched
// ticket's status moves back to open; every other field, and every
// other ticket, is unchanged. Any other outcome — not resolved,
// window passed, unknown window, unknown id — leaves the list
// exactly as it was (normalised). Reopening never creates a
// second ticket.
export function reopenResolvedTicket(list, id, today, windowDays, resolutions) {
  const clean = normalizeConfirmationTicketList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  const matched = clean.find((ticket) => idKey(ticket.id) === wanted);
  if (!matched) return clean;
  const decision = reopenDecision(matched, resolutions, today, windowDays);
  if (decision.eligible !== true) return clean;
  return clean.map((ticket) => (idKey(ticket.id) === wanted ? { ...ticket, status: 'open' } : ticket));
}

// ---- Follow-up ticket for a ticket past its window ----

// The input for a new Plan 21 ticket that follows up an old one:
// same customer, category and priority, status open, reported
// today, and a note naming the old ticket so the link is visible
// on the new ticket itself. The caller creates it through the
// ticket log's own createTicket and records the link below; this
// function invents no customer, no category and no date.
export function createFollowUpTicketInput(oldTicket, options = {}) {
  const clean = normalizeConfirmationTicket(oldTicket);
  if (!clean) return null;
  const reportedDate = validResolutionDate(options && options.reportedDate);
  if (!reportedDate) return null;
  const oldNote = clean.note;
  const note = oldNote
    ? `${oldNote} (Follow-up of ticket ${clean.id})`
    : `Follow-up of ticket ${clean.id}`;
  return {
    id: idText(options && options.id),
    customerId: clean.customerId,
    customerName: clean.customerName,
    mohalla: clean.mohalla,
    category: clean.category,
    priority: clean.priority || 'medium',
    status: 'open',
    reportedDate,
    assignee: clean.assignee,
    note,
  };
}

// Caller-owned links from a follow-up ticket to the ticket it
// follows up: { oldTicketId, newTicketId }. A link without both
// ids is dropped; the same new ticket is linked once.
export function normalizeFollowUpLinkList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const oldTicketId = idText(entry.oldTicketId);
    const newTicketId = idText(entry.newTicketId);
    if (!oldTicketId || !newTicketId || idKey(oldTicketId) === idKey(newTicketId) || seen.has(idKey(newTicketId))) continue;
    seen.add(idKey(newTicketId));
    out.push({ oldTicketId, newTicketId });
  }
  return out;
}

export function recordFollowUpLink(list, oldTicketId, newTicketId) {
  const clean = normalizeFollowUpLinkList(list);
  const oldId = idText(oldTicketId);
  const newId = idText(newTicketId);
  if (!oldId || !newId || idKey(oldId) === idKey(newId)) return clean;
  if (clean.some((link) => idKey(link.newTicketId) === idKey(newId))) return clean;
  return [...clean, { oldTicketId: oldId, newTicketId: newId }];
}

export function followUpLinksFor(list, oldTicketId) {
  const wanted = idKey(oldTicketId);
  if (!wanted) return [];
  return normalizeFollowUpLinkList(list).filter((link) => idKey(link.oldTicketId) === wanted);
}

// ---- Confirmation draft ----

// One confirmation draft for a resolved ticket, in Roman Urdu or
// Urdu script. What was fixed is the ticket's own category and
// note, verbatim; when no note was recorded the draft says so
// instead of inventing a fix. Dates are the ticket's reported date
// and its recorded resolution date; a missing date is shown as
// "Not recorded", never guessed. The return line names the reopen
// window in plain words and promises nothing beyond it; a support
// contact line appears only when the caller supplies one.
export function buildConfirmationDraft(ticket, resolution, variant = RESOLUTION_CONFIRMATION_VARIANTS.ROMAN, options = {}) {
  const clean = normalizeConfirmationTicket(ticket);
  if (!clean || clean.status !== 'resolved') return null;
  const resolvedDate = resolutionDateFor(resolution, clean.id);
  const window = normalizeReopenWindowDays(options && options.windowDays);
  const label = categoryLabel(clean.category);
  const name = clean.customerName || clean.customerId;
  const reported = clean.reportedDate || 'Not recorded';
  const resolved = resolvedDate || 'Not recorded';
  const fixLine = clean.note ? `Fix note: ${clean.note}.` : 'Fix note: not recorded.';
  const supportContact = displayText(options && options.supportContact);
  if (text(variant).toLowerCase() === RESOLUTION_CONFIRMATION_VARIANTS.URDU) {
    const lines = [
      `السلام علیکم ${name}، آپ کی شکایت (${label}) ٹھیک ہو گئی ہے۔`,
      `شکایت کی تاریخ: ${reported}۔ ٹھیک ہونے کی تاریخ: ${resolved}۔ ${fixLine}`,
      `اگر مسئلہ ${window} دن کے اندر واپس آئے تو یہی ٹکٹ دوبارہ کھولی جا سکتی ہے — ہمیں واٹس ایپ پر بتا دیں، نیا ٹکٹ بنانے کی ضرورت نہیں۔`,
    ];
    if (supportContact) lines.push(`رابطہ: ${supportContact}۔`);
    lines.push('شکریہ!');
    return {
      variant: RESOLUTION_CONFIRMATION_VARIANTS.URDU,
      text: lines.join(' '),
      ticketId: clean.id,
      customerName: name,
      category: clean.category,
      reportedDate: clean.reportedDate,
      resolvedDate,
      windowDays: window,
    };
  }
  const lines = [
    `Assalam-o-Alaikum ${name}, aap ki shikayat (${label}) theek ho gayi hai.`,
    `Reported: ${reported}. Resolved: ${resolved}. ${fixLine}`,
    `Agar masla ${window} din ke andar wapas aaye to yehi ticket dobara kholi ja sakti hai — humein WhatsApp par batayein, naya ticket banane ki zaroorat nahi.`,
  ];
  if (supportContact) lines.push(`Rabta: ${supportContact}.`);
  lines.push('Shukriya!');
  return {
    variant: RESOLUTION_CONFIRMATION_VARIANTS.ROMAN,
    text: lines.join(' '),
    ticketId: clean.id,
    customerName: name,
    category: clean.category,
    reportedDate: clean.reportedDate,
    resolvedDate,
    windowDays: window,
  };
}

// ---- Summary, HTML, CSV ----

// One row per resolved ticket: the ticket, its reopen decision and
// its draft (null when no draft can be built).
export function buildConfirmationRows(list, resolutions, today, windowDays, options = {}) {
  const resolved = resolvedConfirmationTickets(list);
  return resolved.map((ticket) => {
    const decision = reopenDecision(ticket, resolutions, today, windowDays);
    const draft = buildConfirmationDraft(ticket, resolutions, options && options.variant, { windowDays, supportContact: options && options.supportContact });
    return { ticket, decision, draft };
  });
}

function cleanRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => row && typeof row === 'object' && row.ticket && typeof row.ticket === 'object');
}

export function confirmationSummary(rows) {
  const list = cleanRows(rows);
  return {
    resolved: list.length,
    withinWindow: list.filter((row) => row.decision && row.decision.eligible === true).length,
    windowPassed: list.filter((row) => row.decision && row.decision.eligible === false && row.decision.reason === 'window_passed').length,
    unknownWindow: list.filter((row) => row.decision && row.decision.eligible === 'unknown').length,
  };
}

export function confirmationSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return 'No resolved tickets';
  return `${safeCount(summary.resolved)} resolved · ${safeCount(summary.withinWindow)} can reopen in window · ${safeCount(summary.windowPassed)} past window · ${safeCount(summary.unknownWindow)} unknown window`;
}

function decisionLabel(decision) {
  if (!decision || typeof decision !== 'object') return 'Unknown';
  const days = safeCount(decision.daysSinceResolved);
  const windowEnd = displayText(decision.windowEndDate);
  if (decision.eligible === true) return `Can reopen — ${days} day${days === 1 ? '' : 's'} since resolved, window ends ${windowEnd || 'unknown'}`;
  if (decision.reason === 'window_passed') return `Window passed — ${days} day${days === 1 ? '' : 's'} since resolved, window ended ${windowEnd || 'unknown'}; needs a new linked ticket`;
  if (decision.reason === 'not_resolved') return 'Not resolved';
  if (decision.reason === 'no_resolution_date') return 'Window unknown — resolution date not recorded';
  return 'Window unknown';
}

export function confirmationHtml(rows) {
  const list = cleanRows(rows);
  if (!list.length) return '<p class="empty-state">No resolved tickets yet.</p>';
  return list.map((row) => {
    const ticket = row.ticket;
    const note = displayText(ticket.note);
    const resolvedDate = row.draft && typeof row.draft === 'object' ? displayText(row.draft.resolvedDate) : '';
    return `<div class="resolution-confirmation-row" data-ticket-id="${escapeHtml(idText(ticket.id))}"><strong>${escapeHtml(displayText(ticket.customerName) || idText(ticket.customerId))}</strong> · ${escapeHtml(categoryLabel(ticket.category))} · Reported: ${escapeHtml(displayText(ticket.reportedDate) || 'Not recorded')} · Resolved: ${escapeHtml(resolvedDate || 'Not recorded')} · ${escapeHtml(decisionLabel(row.decision))}${note ? `<div>Note: ${escapeHtml(note)}</div>` : ''}</div>`;
  }).join('');
}

export function confirmationCsv(rows) {
  const list = cleanRows(rows);
  const header = ['Ticket id', 'Customer', 'Category', 'Reported date', 'Resolved date', 'Reopen decision', 'Days since resolved', 'Window ends'];
  const lines = [header.map(csvCell).join(',')];
  for (const row of list) {
    const ticket = row.ticket;
    const decision = row.decision && typeof row.decision === 'object' ? row.decision : {};
    const resolvedDate = row.draft && typeof row.draft === 'object' ? displayText(row.draft.resolvedDate) : '';
    lines.push([
      idText(ticket.id),
      displayText(ticket.customerName) || idText(ticket.customerId),
      categoryLabel(ticket.category),
      displayText(ticket.reportedDate),
      resolvedDate,
      decision.eligible === true ? 'within_window' : displayText(decision.reason),
      decision.daysSinceResolved === null || decision.daysSinceResolved === undefined ? '' : safeCount(decision.daysSinceResolved),
      displayText(decision.windowEndDate),
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function confirmationFilename() {
  return 'resolution-confirmation.csv';
}
