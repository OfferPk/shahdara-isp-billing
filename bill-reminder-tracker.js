// Pure monthly bill-reminder tracker (no DOM, no core imports —
// core.js sanitizes through this module without an import cycle).
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const text = (v) => {
  if (typeof v === 'number' && Number.isSafeInteger(v)) v = String(v);
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim() : '';
};
const foldDigits = (v) => v.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) % 16));
const strictMoney = (v) => {
  if (typeof v === 'string') { const raw = foldDigits(v.trim()); if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null; v = Number(raw); }
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  const cents = v * 100;
  return Math.abs(cents - Math.round(cents)) > 1e-6 ? null : Math.round(cents) / 100;
};
const validDateKey = (v) => {
  const raw = text(v);
  if (!DATE_KEY.test(raw)) return '';
  const [y, m, d] = raw.split('-').map(Number);
  const built = new Date(Date.UTC(y, m - 1, d));
  return built.getUTCFullYear() === y && built.getUTCMonth() === m - 1 && built.getUTCDate() === d ? raw : '';
};
const validStamp = (v) => {
  const raw = text(v);
  return /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(raw) && validDateKey(raw.slice(0, 10)) ? raw : '';
};
const truthyFlag = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', '1'].includes(v.trim().toLowerCase()));
export const escapeReminderHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** Billing-month key (YYYY-MM) in Pakistan time for a Date. */
export function billReminderMonthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  return `${y}-${m}`;
}

/** Sanitize the stored per-month reminder map; junk loads as none. */
export function sanitizeBillReminders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [month, rec] of Object.entries(value)) {
    if (!MONTH_KEY.test(month) || !rec || typeof rec !== 'object') continue;
    const count = Number.isSafeInteger(rec.count) && rec.count > 0 ? Math.min(999, rec.count) : 0;
    if (!count) continue;
    const clean = { count, lastSentAt: validStamp(rec.lastSentAt), stage: [1, 2, 3].includes(rec.stage) ? rec.stage : Math.min(3, count) };
    const custom = strictMoney(rec.customAmount);
    if (custom !== null) clean.customAmount = custom;
    if (text(rec.note)) clean.note = text(rec.note).slice(0, 200);
    if (validDateKey(rec.lastWaada)) clean.lastWaada = validDateKey(rec.lastWaada);
    out[month] = clean;
  }
  return out;
}

export function billReminderRecord(customer, month = billReminderMonthKey()) {
  return sanitizeBillReminders(customer?.billReminders)[month] ?? null;
}
export function billReminderCount(customer, month = billReminderMonthKey()) {
  return billReminderRecord(customer, month)?.count ?? 0;
}
/** Auto stage for the NEXT send: 0 sent -> 1, 1 -> 2, 2+ -> 3. */
export function nextBillReminderStage(count) {
  const n = typeof count === 'string' && /^\d+$/.test(foldDigits(count.trim())) ? Number(foldDigits(count.trim())) : count;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 1;
  return Math.floor(n) === 1 ? 2 : Math.floor(n) >= 2 ? 3 : 1;
}

/**
 * Record one completed send (Share/Done only — callers must not call
 * this on open/close). Returns a NEW customer; input is not mutated.
 */
export function recordBillReminderSent(customer, { month = billReminderMonthKey(), stage, customAmount, note, lastWaada, now = new Date() } = {}) {
  const reminders = sanitizeBillReminders(customer?.billReminders);
  const safeMonth = MONTH_KEY.test(text(month)) ? text(month) : billReminderMonthKey();
  const prev = reminders[safeMonth] ?? { count: 0 };
  const chosenStage = [1, 2, 3].includes(stage) ? stage : nextBillReminderStage(prev.count);
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const rec = { count: Math.min(999, prev.count + 1), lastSentAt: safeNow.toISOString(), stage: chosenStage };
  const custom = strictMoney(customAmount);
  if (custom !== null) rec.customAmount = custom;
  else if (prev.customAmount) rec.customAmount = prev.customAmount;
  const cleanNote = text(note).slice(0, 200);
  if (cleanNote) rec.note = cleanNote;
  if (validDateKey(lastWaada)) rec.lastWaada = validDateKey(lastWaada);
  else if (prev.lastWaada) rec.lastWaada = prev.lastWaada;
  const base = customer && typeof customer === 'object' && !Array.isArray(customer) ? customer : {};
  return { ...base, billReminders: { ...reminders, [safeMonth]: rec } };
}

/** Compact status pill for unpaid rows ('' when none sent this month). */
export function billReminderStatusPillHtml(customer, month = billReminderMonthKey()) {
  const record = billReminderRecord(customer, month);
  const count = record?.count ?? 0;
  if (!count) return '';
  if (count >= 3 || record.stage === 3) return `<span class="bill-reminder-pill bill-reminder-pill--last" title="Last bill reminder sent this month">Last Sent</span>`;
  return `<span class="bill-reminder-pill" title="Bill reminders sent this month">${count}/3 Sent</span>`;
}

/** 1-tap entry button markup (wired by setupBillReminderModal delegation). */
export function billReminderButtonMarkup(customer, className = 'secondary-button bill-reminder-btn', stage = null, label = '📩 Bill Reminder') {
  if (!customer || typeof customer !== 'object' || !text(customer.id) || truthyFlag(customer.archived) || truthyFlag(customer.isFreeConnection)) return '';
  const stageAttr = [1, 2, 3].includes(stage) ? ` data-bill-reminder-stage="${stage}"` : '';
  return `<button type="button" class="${escapeReminderHtml(text(className) || 'secondary-button bill-reminder-btn')}" data-bill-reminder="${escapeReminderHtml(text(customer.id))}"${stageAttr} title="HD WhatsApp bill reminder image">${escapeReminderHtml(text(label) || 'Bill Reminder')}</button>`;
}

