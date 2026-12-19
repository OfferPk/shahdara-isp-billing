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

const PLACEHOLDERS = new Set(['not set','not recorded','n/a','na','none','null','unknown','tbd','missing','no name','-','--','?']);
function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xf));
}
function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function isPlaceholder(value) { return PLACEHOLDERS.has(cleanText(value).toLowerCase()); }
function realText(value) { const clean = cleanText(value); return isPlaceholder(clean) ? '' : clean; }
function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return realText(value);
}
function safeCount(value) {
  const n = typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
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
  let cell = cleanText(typeof value === 'number' ? String(value) : value) || String(value ?? '');
  if (/^[=+\-@]/.test(cell)) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function validWinbackDate(value) {
  const clean = foldDigits(cleanText(value));
  if (!DATE_RE.test(clean)) return null;
  const [year, month, day] = clean.split('-').map(Number);
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return clean;
}

// A datetime ("YYYY-MM-DDTHH:MM") or a plain date, reduced to its
// date part when that part is a real calendar date.
export function winbackDatePart(value) {
  const raw = foldDigits(cleanText(value));
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!match) return null;
  if (match[2] !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] || 0) > 59)) return null;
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
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const reason = cleanText(raw.reason).toLowerCase().replace(/[\s-]+/g, '_');
  if (!WINBACK_EXIT_REASONS.includes(reason)) return null;
  let recordedDate = null;
  if (raw.recordedDate !== undefined && raw.recordedDate !== null && !(typeof raw.recordedDate === 'string' && cleanText(raw.recordedDate) === '')) {
    if (typeof raw.recordedDate !== 'string') return null;
    recordedDate = validWinbackDate(raw.recordedDate);
    if (!recordedDate) return null;
  }
  return { customerId, reason, recordedDate };
}

function cleanSaveConversation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const customerId = idText(raw.customerId);
  if (!customerId) return null;
  const outcome = cleanText(raw.outcome).toLowerCase().replace(/[\s-]+/g, '_');
  if (!WINBACK_SAVE_OUTCOMES.includes(outcome)) return null;
  let conversationDate = null;
  if (raw.conversationDate !== undefined && raw.conversationDate !== null && !(typeof raw.conversationDate === 'string' && cleanText(raw.conversationDate) === '')) {
    if (typeof raw.conversationDate !== 'string') return null;
    conversationDate = validWinbackDate(raw.conversationDate);
    if (!conversationDate) return null;
  }
  return { customerId, outcome, conversationDate };
}

// One queue entry per former customer. The caller supplies the
// former customers (archived or disconnected); this function never
// decides who counts as former, it only orders and annotates them.
export function buildWinbackQueue({ formerCustomers, exitRecords, saveConversations, doNotRecontactIds, today } = {}) {
  const exits = new Map();
  for (const raw of Array.isArray(exitRecords) ? exitRecords : []) {
    const record = cleanExitRecord(raw);
    if (record) exits.set(record.customerId, record);
  }
  const saves = new Map();
  for (const raw of Array.isArray(saveConversations) ? saveConversations : []) {
    const record = cleanSaveConversation(raw);
    if (!record) continue;
    const current = saves.get(record.customerId);
    if (!current) { saves.set(record.customerId, record); continue; }
    if (record.conversationDate && (!current.conversationDate || record.conversationDate >= current.conversationDate)) {
      saves.set(record.customerId, record);
    }
  }
  const flagged = new Set((Array.isArray(doNotRecontactIds) ? doNotRecontactIds : []).map((id) => idText(id)).filter(Boolean));
  const entries = [];
  const seenFormer = new Set();
  for (const customer of Array.isArray(formerCustomers) ? formerCustomers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const customerId = idText(customer.id);
    if (!customerId || seenFormer.has(customerId)) continue;
    seenFormer.add(customerId);
    if (flagged.has(customerId)) continue;
    const exit = exits.get(customerId) ?? null;
    const leftDate = winbackDatePart(customer.archivedAt) ?? winbackDatePart(customer.leftDate) ?? (exit ? exit.recordedDate : null);
    const save = saves.get(customerId) ?? null;
    entries.push({
      customerId,
      customerName: realText(customer.name) || realText(customer.customerName),
      mohalla: realText(customer.mohalla) || realText(customer.area),
      leftDate,
      daysSinceLeaving: daysSinceLeaving(leftDate, today),
      exitReason: exit ? exit.reason : null,
      exitReasonLabel: exit ? WINBACK_EXIT_REASON_LABELS[exit.reason] : WINBACK_NOT_RECORDED,
      saveOutcome: save ? save.outcome : null,
      saveOutcomeLabel: save ? WINBACK_SAVE_OUTCOME_LABELS[save.outcome] : WINBACK_NOT_RECORDED,
    });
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
  const flagged = new Set((Array.isArray(doNotRecontactIds) ? doNotRecontactIds : []).map((id) => idText(id)).filter(Boolean));
  const entries = [];
  const seenFlagged = new Set();
  for (const customer of Array.isArray(formerCustomers) ? formerCustomers : []) {
    if (!customer || typeof customer !== 'object') continue;
    const customerId = idText(customer.id);
    if (!customerId || !flagged.has(customerId) || seenFlagged.has(customerId)) continue;
    seenFlagged.add(customerId);
    entries.push({
      customerId,
      customerName: realText(customer.name) || realText(customer.customerName),
      mohalla: realText(customer.mohalla) || realText(customer.area),
    });
  }
  entries.sort((a, b) => (a.customerName || a.customerId).localeCompare(b.customerName || b.customerId) || a.customerId.localeCompare(b.customerId));
  return entries;
}

export function markDoNotRecontact(ids, customerId) {
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map((id) => idText(id)).filter(Boolean))];
  const id = idText(customerId);
  if (!id || clean.includes(id)) return clean;
  return [...clean, id];
}

export function unmarkDoNotRecontact(ids, customerId) {
  const id = idText(customerId);
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map((item) => idText(item)).filter(Boolean))];
  if (!id) return clean;
  return clean.filter((item) => item !== id);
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
  const name = realText(entry.customerName) || 'customer';
  const change = realText(whatChanged);
  const useVariant = cleanText(variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman';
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
  const sentClean = foldDigits(cleanText(sentAt));
  const entry = {
    customerId: id,
    sentAt: winbackDatePart(sentClean) ? sentClean : '',
    variant: cleanText(variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman',
    channel: realText(channel).toLowerCase() || 'whatsapp',
  };
  const duplicate = clean.some((item) => idText(item.customerId) === entry.customerId
    && foldDigits(cleanText(item.sentAt)) === entry.sentAt
    && (cleanText(item.variant).toLowerCase() === 'urdu' ? 'urdu' : 'roman') === entry.variant
    && (realText(item.channel).toLowerCase() || 'whatsapp') === entry.channel);
  return duplicate ? clean : [...clean, entry];
}

export function findWinbackSends(log, customerId) {
  const id = idText(customerId);
  if (!id) return [];
  return (Array.isArray(log) ? log : []).filter((item) => item && idText(item.customerId) === id);
}

export function winbackSentText(sends) {
  const count = Array.isArray(sends) ? sends.length : 0;
  if (count === 0) return 'Not sent yet';
  return count === 1 ? 'Sent once' : `Sent ${count} times`;
}

export function buildWinbackSummary(queue) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object' && idText(entry.customerId));
  const withReason = entries.filter((entry) => entry.exitReason).length;
  const withSave = entries.filter((entry) => entry.saveOutcome).length;
  return { total: entries.length, withExitReason: withReason, withoutExitReason: entries.length - withReason, withSaveOutcome: withSave };
}

export function winbackSummaryText(summary) {
  if (!summary || typeof summary !== 'object') return '';
  const total = safeCount(summary.total);
  return `${total} former customer${total === 1 ? '' : 's'} in the winback queue · ${safeCount(summary.withExitReason)} with a recorded exit reason · ${safeCount(summary.withSaveOutcome)} with an earlier save outcome`;
}

export function winbackHtml(queue, sendsByCustomer = {}) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object' && idText(entry.customerId));
  if (entries.length === 0) return '<p class="ds-note-text">No former customers in the winback queue.</p>';
  const sendsMap = sendsByCustomer && typeof sendsByCustomer === 'object' ? sendsByCustomer : {};
  const rows = entries.map((entry) => {
    const id = idText(entry.customerId);
    const sends = Object.prototype.hasOwnProperty.call(sendsMap, id) && Array.isArray(sendsMap[id]) ? sendsMap[id].length : 0;
    const days = typeof entry.daysSinceLeaving === 'number' && Number.isFinite(entry.daysSinceLeaving) && entry.daysSinceLeaving >= 0 ? Math.floor(entry.daysSinceLeaving) : null;
    return `<tr><td>${escapeHtml(realText(entry.customerName) || id)}</td><td>${escapeHtml(realText(entry.mohalla) || 'Not recorded')}</td><td>${escapeHtml(validWinbackDate(entry.leftDate) || 'Not recorded')}</td><td>${days === null ? 'Not recorded' : `${days} days ago`}</td><td>${escapeHtml(realText(entry.exitReasonLabel) || 'Not recorded')}</td><td>${escapeHtml(realText(entry.saveOutcomeLabel) || 'Not recorded')}</td><td>${sends === 0 ? 'Not sent' : `Sent ${sends}x`}</td></tr>`;
  }).join('');
  return `<table class="data-table"><thead><tr><th>Customer</th><th>Mohalla</th><th>Left</th><th>Time since leaving</th><th>Exit reason</th><th>Earlier save outcome</th><th>Re-contact sent</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function winbackCsv(queue) {
  const entries = (Array.isArray(queue) ? queue : []).filter((entry) => entry && typeof entry === 'object' && idText(entry.customerId));
  const header = ['customerId', 'customerName', 'mohalla', 'leftDate', 'daysSinceLeaving', 'exitReason', 'saveOutcome'].map(csvCell).join(',');
  const rows = entries.map((entry) => [
    idText(entry.customerId),
    realText(entry.customerName),
    realText(entry.mohalla),
    validWinbackDate(entry.leftDate) || '',
    typeof entry.daysSinceLeaving === 'number' && Number.isFinite(entry.daysSinceLeaving) && entry.daysSinceLeaving >= 0 ? Math.floor(entry.daysSinceLeaving) : '',
    WINBACK_EXIT_REASONS.includes(entry.exitReason) ? entry.exitReason : '',
    WINBACK_SAVE_OUTCOMES.includes(entry.saveOutcome) ? entry.saveOutcome : '',
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function winbackFilename() {
  return 'winback-queue.csv';
}
