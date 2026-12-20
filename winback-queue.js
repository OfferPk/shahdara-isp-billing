// Plan 59 (Plan 1-100) — Former-customer winback queue with re-contact
// drafts.
//
// Households that left months ago sit in the archive and are never
// approached again, even though the fault that drove them away may
// long since be fixed. This module is the QUEUE for revisiting them
// deliberately: former customers ordered by time since leaving, each
// with the exit reason recorded by Plan 57 and the earlier save
// outcome recorded by Plan 58, plus one bilingual re-contact draft
// per entry that the operator sends by hand through the existing
// WhatsApp route. Nothing here sends in bulk, and nothing here
// reactivates anyone: reactivation still goes through the normal
// onboarding flow (Plan 16), and this queue creates no bill by
// itself.
//
// Scope fence, stated plainly against the neighbouring systems:
//   - SISP-108 (churn-winback.js) already runs a Win-Back Queue on
//     the dashboard: archived customers the owner marked
//     win-back eligible get a 1-tap WhatsApp free-reconnection
//     offer. This plan neither reads nor writes that store and
//     never touches a customer record. What it adds, and only what
//     it adds, is: (a) a queue of ALL former customers, not only
//     the win-back-eligible ones, ordered by time since leaving;
//     (b) each entry's Plan 57 exit reason and Plan 58 save outcome
//     shown together, so the operator knows what was already tried;
//     (c) a bilingual re-contact draft whose "what has changed"
//     line is operator-typed text carried verbatim — the module
//     never invents an improvement claim, and when the operator
//     types nothing, the draft carries no improvement sentence at
//     all; (d) a send log and a do-not-re-contact flag that removes
//     an entry from the queue without deleting its history.
//   - Plan 57's exit records and Plan 58's save conversations are
//     read as caller-supplied input and never rewritten here; the
//     module holds no bill, payment, package, or lifecycle field,
//     so recording, flagging, or sending from this queue can never
//     alter one.
//
// How the fence is kept in this module:
//   - It is import-free: the caller supplies every former customer,
//     every exit record, every save conversation, the flag list,
//     and today's date, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - A former customer without an id is not an entry: it is
//     dropped, never guessed. A leaving date that is not a real
//     calendar date (2026-02-30), or that lies in the future, gives
//     a null time-since-leaving, never a guessed date, and such
//     entries sort last.
//   - The leaving date is the archived date when the caller
//     supplies a valid one, else the Plan 57 record's recorded
//     date, else null. An exit reason outside Plan 57's six, or no
//     exit record at all, shows as "not recorded", never as a
//     guessed cause. A save outcome outside Plan 58's three is
//     ignored; the latest dated conversation wins, undated ones
//     count as the oldest.
//   - The draft promises nothing it cannot keep: no discount, no
//     instant reconnection, no "service fixed" claim unless the
//     operator typed that exact change. Sending only ever opens
//     the operator's WhatsApp draft and appends to the send log.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const WINBACK_EXIT_REASONS = [
  'price',
  'competitor',
  'repeated_faults',
  'moving_house',
  'service_quality',
  'other',
];

export const WINBACK_EXIT_REASON_LABELS = {
  price: 'Price too high',
  competitor: 'Competitor offer',
  repeated_faults: 'Repeated faults',
  moving_house: 'Moving house',
  service_quality: 'Service quality',
  other: 'Other',
};

export const WINBACK_SAVE_OUTCOMES = [
  'accepted_stayed',
  'declined_left',
  'still_deciding',
];

export const WINBACK_SAVE_OUTCOME_LABELS = {
  accepted_stayed: 'Accepted offer and stayed',
  declined_left: 'Declined offer and left',
  still_deciding: 'Still deciding',
};

export const WINBACK_NOT_RECORDED = 'Not recorded';

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

const PLACEHOLDERS = new Set(['', '-', '\u2014', '\u2013', 'n/a', 'na', 'none', 'null', 'undefined', 'not recorded', 'not available', 'unknown', 'not set', 'tbd', 'missing', 'no name', '--', '?']);
function foldDigits(value) {
  if (typeof value !== 'string') return value;
  return value.normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
  });
}
function isPlaceholder(value) {
  return PLACEHOLDERS.has(cleanDisplay(value).toLowerCase());
}
function cleanDisplay(value) {
  const clean = text(value).normalize('NFKC')
    .replace(/\u200b/g, ' ')
    .replace(/[\u200c-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return cleanDisplay(value);
}
function idKey(value) {
  const key = idText(value).replace(/[\s-]+/g, '').toLowerCase();
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}
function formulaSafe(cell) {
  return /^[=+\-@]/.test(cell.replace(/^\s+/, '')) ? `'${cell}` : cell;
}


function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvCell(value) {
  const cell = formulaSafe(String(value ?? ''));
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function validWinbackDate(value) {
  const clean = foldDigits(text(value));
  if (!DATE_RE.test(clean)) return null;
  const [year, month, day] = clean.split('-').map(Number);
  if (year < 1900 || year > 2100) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return clean;
}

// A datetime ("YYYY-MM-DDTHH:MM") or a plain date, reduced to its
// date part when that part is a real calendar date.
export function winbackDatePart(value) {
  const raw = foldDigits(text(value));
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw);
  if (!match) return null;
  if (match[2] !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59)) return null;
  return validWinbackDate(match[1]);
}

// Whole days between the leaving date and today, or null when
// either date is invalid or the leaving date lies in the future.
export function daysSinceLeaving(leftDate, today) {
  const left = validWinbackDate(leftDate);
  const now = validWinbackDate(today);
  if (!left || !now) return null;
  const toUtc = (date) => {
    const [year, month, day] = date.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  const diff = toUtc(now) - toUtc(left);
  if (diff < 0) return null;
  return Math.floor(diff / 86400000);
}

function cleanExitRecord(raw) {
  try {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const reason = text(raw.reason).toLowerCase().replace(/[\s-]+/g, '_');
  if (!WINBACK_EXIT_REASONS.includes(reason)) return null;
  let recordedDate = null;
  if (raw.recordedDate !== undefined && raw.recordedDate !== null && !(typeof raw.recordedDate === 'string' && text(raw.recordedDate) === '')) {
    if (typeof raw.recordedDate !== 'string') return null;
    recordedDate = validWinbackDate(raw.recordedDate);
    if (!recordedDate) return null;
  }
  return { customerId, reason, recordedDate };
  } catch { return null; }
}

function cleanSaveConversation(raw) {
  try {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const outcome = text(raw.outcome).toLowerCase().replace(/[\s-]+/g, '_');
  if (!WINBACK_SAVE_OUTCOMES.includes(outcome)) return null;
  let conversationDate = null;
  if (raw.conversationDate !== undefined && raw.conversationDate !== null && !(typeof raw.conversationDate === 'string' && text(raw.conversationDate) === '')) {
    if (typeof raw.conversationDate !== 'string') return null;
    conversationDate = validWinbackDate(raw.conversationDate);
    if (!conversationDate) return null;
  }
  return { customerId, outcome, conversationDate };
  } catch { return null; }
}

// One queue entry per former customer. The caller supplies the
// former customers (archived or disconnected); this function never
// decides who counts as former, it only orders and annotates them.
export function buildWinbackQueue({ formerCustomers, exitRecords, saveConversations, doNotRecontactIds, today } = {}) {
  const exits = new Map();
  for (const raw of Array.isArray(exitRecords) ? exitRecords : []) {
    const record = cleanExitRecord(raw);
    if (!record) continue;
    const current = exits.get(idKey(record.customerId));
    if (!current || (record.recordedDate && (!current.recordedDate || record.recordedDate >= current.recordedDate))) {
      exits.set(idKey(record.customerId), record);
    }
  }
  const saves = new Map();
  for (const raw of Array.isArray(saveConversations) ? saveConversations : []) {
    const record = cleanSaveConversation(raw);
    if (!record) continue;
    const current = saves.get(idKey(record.customerId));
    if (!current) { saves.set(idKey(record.customerId), record); continue; }
    if (record.conversationDate && (!current.conversationDate || record.conversationDate >= current.conversationDate)) {
      saves.set(idKey(record.customerId), record);
    }
  }
  const flagged = new Set((Array.isArray(doNotRecontactIds) ? doNotRecontactIds : []).map((id) => idKey(id)).filter(Boolean));
  const entries = [];
  const seenIds = new Set();
  for (const customer of Array.isArray(formerCustomers) ? formerCustomers : []) {
    try {
    if (!customer || typeof customer !== 'object') continue;
    const customerId = idText(customer.id);
    if (!customerId || seenIds.has(idKey(customerId))) continue;
    seenIds.add(idKey(customerId));
    if (flagged.has(idKey(customerId))) continue;
    const exit = exits.get(idKey(customerId)) ?? null;
    const leftDate = winbackDatePart(customer.archivedAt) ?? winbackDatePart(customer.leftDate) ?? (exit ? exit.recordedDate : null);
    const save = saves.get(idKey(customerId)) ?? null;
    entries.push({
      customerId,
      customerName: cleanDisplay(customer.name) || cleanDisplay(customer.customerName),
      mohalla: cleanDisplay(customer.mohalla) || cleanDisplay(customer.area),
      leftDate,
      daysSinceLeaving: daysSinceLeaving(leftDate, today),
      exitReason: exit ? exit.reason : null,
      exitReasonLabel: exit ? WINBACK_EXIT_REASON_LABELS[exit.reason] : WINBACK_NOT_RECORDED,
      saveOutcome: save ? save.outcome : null,
      saveOutcomeLabel: save ? WINBACK_SAVE_OUTCOME_LABELS[save.outcome] : WINBACK_NOT_RECORDED,
    });
    } catch { continue; }
  }
  entries.sort((a, b) => {
    if (a.daysSinceLeaving === null && b.daysSinceLeaving !== null) return 1;
    if (a.daysSinceLeaving !== null && b.daysSinceLeaving === null) return -1;
    if (a.daysSinceLeaving !== null && b.daysSinceLeaving !== null && a.daysSinceLeaving !== b.daysSinceLeaving) {
      return b.daysSinceLeaving - a.daysSinceLeaving;
    }
    return (a.customerName || a.customerId).localeCompare(b.customerName || b.customerId) || a.customerId.localeCompare(b.customerId);
  });
  return entries;
}

// Former customers kept out of the queue by the do-not-re-contact
// flag, listed so the operator can allow one back. Flagging never
// deletes the exit record, the save conversation, or the customer.
export function winbackDoNotRecontactList({ formerCustomers, doNotRecontactIds } = {}) {
  const flagged = new Set((Array.isArray(doNotRecontactIds) ? doNotRecontactIds : []).map((id) => idKey(id)).filter(Boolean));
  const entries = [];
  for (const customer of Array.isArray(formerCustomers) ? formerCustomers : []) {
    try {
    if (!customer || typeof customer !== 'object') continue;
    const customerId = idText(customer.id);
    if (!customerId || !flagged.has(idKey(customerId))) continue;
    entries.push({
      customerId,
      customerName: cleanDisplay(customer.name) || cleanDisplay(customer.customerName),
      mohalla: cleanDisplay(customer.mohalla) || cleanDisplay(customer.area),
    });
    } catch { continue; }
  }
  entries.sort((a, b) => (a.customerName || a.customerId).localeCompare(b.customerName || b.customerId) || a.customerId.localeCompare(b.customerId));
  return entries;
}

export function markDoNotRecontact(ids, customerId) {
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map((id) => idText(id)).filter(Boolean))];
  const id = idText(customerId);
  if (!id || clean.some((item) => idKey(item) === idKey(id))) return clean;
  return [...clean, id];
}

export function unmarkDoNotRecontact(ids, customerId) {
  const id = idText(customerId);
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map((item) => idText(item)).filter(Boolean))];
  if (!id) return clean;
  return clean.filter((item) => idKey(item) !== idKey(id));
}

export function winbackDraftVariants() {
  return ['roman', 'urdu'];
}

// One re-contact draft for one queue entry. The whatChanged line is
// carried verbatim only when the operator supplies it; with nothing
// supplied the draft carries no improvement sentence at all, so it
// can never invent a fix, a discount, or a reconnection promise.
export function buildRecontactDraft(entry, { whatChanged, variant } = {}) {
  if (!entry || typeof entry !== 'object' || !idText(entry.customerId)) return null;
  const name = cleanDisplay(entry.customerName) || 'customer';
  const change = isPlaceholder(whatChanged) ? '' : cleanDisplay(whatChanged);
  const useVariant = text(variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman';
  if (useVariant === 'urdu') {
    const lines = [
      `السلام علیکم ${name}،`,
      'آپ کچھ عرصہ پہلے شاہدرہ فائبر نیٹ کے گاہک تھے۔ ہم آپ سے دوبارہ رابطہ کر رہے ہیں اور واپسی کی دعوت دیتے ہیں۔',
    ];
    if (change) lines.push(change);
    lines.push('اگر آپ دوبارہ سروس لینا چاہیں تو جواب دیں — بحالی معمول کے آن بورڈنگ عمل سے ہوگی، اس پیغام سے کوئی بل نہیں بنے گا۔');
    return { customerId: idText(entry.customerId), variant: 'urdu', text: lines.join('\n') };
  }
  const lines = [
    `Assalam-o-Alaikum ${name},`,
    'Aap kuch arsa pehle Shahdara Fiber Net ke customer the. Hum aap se dobara rabta kar rahe hain aur wapsi ki dawat dete hain.',
  ];
  if (change) lines.push(change);
  lines.push('Agar aap dobara service lena chahein to jawab dein — bahali normal onboarding process se hogi, is message se koi bill nahi banega.');
  return { customerId: idText(entry.customerId), variant: 'roman', text: lines.join('\n') };
}

export function logWinbackSend(log, { customerId, sentAt, variant, channel } = {}) {
  const clean = Array.isArray(log) ? log.filter((item) => item && typeof item === 'object') : [];
  const id = idText(customerId);
  if (!id) return clean;
  const sentClean = foldDigits(text(sentAt));
  const entry = {
    customerId: id,
    sentAt: winbackDatePart(sentClean) ? sentClean : '',
    variant: text(variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman',
    channel: cleanDisplay(channel).toLowerCase() || 'whatsapp',
  };
  const duplicate = clean.some((item) => idKey(item.customerId) === idKey(entry.customerId)
    && foldDigits(text(item.sentAt)) === entry.sentAt
    && (text(item.variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman') === entry.variant
    && (cleanDisplay(item.channel).toLowerCase() || 'whatsapp') === entry.channel);
  return duplicate ? clean : [...clean, entry];
}

export function findWinbackSends(log, customerId) {
  const id = idText(customerId);
  if (!id) return [];
  return (Array.isArray(log) ? log : []).filter((item) => item && idKey(item.customerId) === idKey(id));
}

export function winbackSentText(sends) {
  const count = Array.isArray(sends) ? sends.length : 0;
  if (count === 0) return 'Not sent yet';
  return count === 1 ? 'Sent once' : `Sent ${count} times`;
}

export function buildWinbackSummary(queue) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object');
  const withReason = entries.filter((entry) => entry.exitReason).length;
  const withSave = entries.filter((entry) => entry.saveOutcome).length;
  return { total: entries.length, withExitReason: withReason, withoutExitReason: entries.length - withReason, withSaveOutcome: withSave };
}

export function winbackSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return '';
  const count = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.floor(Number(value)) : 0);
  const total = count(summary.total);
  return `${total} former customer${total === 1 ? '' : 's'} in the winback queue · ${count(summary.withExitReason)} with a recorded exit reason · ${count(summary.withSaveOutcome)} with an earlier save outcome`;
}

export function winbackHtml(queue, sendsByCustomer = {}) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object');
  const sendsMap = sendsByCustomer && typeof sendsByCustomer === 'object' ? sendsByCustomer : {};
  if (entries.length === 0) return '<p class="ds-note-text">No former customers in the winback queue.</p>';
  const rows = entries.map((entry) => {
    const sends = Object.prototype.hasOwnProperty.call(sendsMap, entry.customerId) && Array.isArray(sendsMap[entry.customerId]) ? sendsMap[entry.customerId].length : 0;
    const days = Number.isFinite(entry.daysSinceLeaving) && entry.daysSinceLeaving >= 0 ? Math.floor(entry.daysSinceLeaving) : null;
    return `<tr><td>${escapeHtml(entry.customerName || entry.customerId)}</td><td>${escapeHtml(entry.mohalla || 'Not recorded')}</td><td>${escapeHtml(entry.leftDate || 'Not recorded')}</td><td>${days === null ? 'Not recorded' : `${days} days ago`}</td><td>${escapeHtml(entry.exitReasonLabel)}</td><td>${escapeHtml(entry.saveOutcomeLabel)}</td><td>${sends === 0 ? 'Not sent' : `Sent ${sends}x`}</td></tr>`;
  }).join('');
  return `<table class="data-table"><thead><tr><th>Customer</th><th>Mohalla</th><th>Left</th><th>Time since leaving</th><th>Exit reason</th><th>Earlier save outcome</th><th>Re-contact sent</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function winbackCsv(queue) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object');
  const header = ['customerId', 'customerName', 'mohalla', 'leftDate', 'daysSinceLeaving', 'exitReason', 'saveOutcome'].map(csvCell).join(',');
  const rows = entries.map((entry) => [
    entry.customerId,
    entry.customerName,
    entry.mohalla,
    entry.leftDate ?? '',
    entry.daysSinceLeaving === null ? '' : entry.daysSinceLeaving,
    entry.exitReason ?? '',
    entry.saveOutcome ?? '',
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function winbackFilename() {
  return 'winback-queue.csv';
}
