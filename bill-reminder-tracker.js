// Pure monthly bill-reminder tracker (no DOM, no core imports —
// core.js sanitizes through this module without an import cycle).
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const text = (v) => (typeof v === 'string' ? v.trim() : '');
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
    const count = Number.isSafeInteger(rec.count) && rec.count > 0 ? rec.count : 0;
    if (!count) continue;
    const clean = { count, lastSentAt: text(rec.lastSentAt), stage: [1, 2, 3].includes(rec.stage) ? rec.stage : Math.min(3, count) };
    const custom = Number(rec.customAmount);
    if (Number.isFinite(custom) && custom > 0) clean.customAmount = Math.round(custom * 100) / 100;
    if (text(rec.note)) clean.note = text(rec.note).slice(0, 200);
    if (DATE_KEY.test(text(rec.lastWaada))) clean.lastWaada = text(rec.lastWaada);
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
  return count <= 0 ? 1 : count === 1 ? 2 : 3;
}

/**
 * Record one completed send (Share/Done only — callers must not call
 * this on open/close). Returns a NEW customer; input is not mutated.
 */
export function recordBillReminderSent(customer, { month = billReminderMonthKey(), stage, customAmount, note, lastWaada, now = new Date() } = {}) {
  const reminders = sanitizeBillReminders(customer?.billReminders);
  const prev = reminders[month] ?? { count: 0 };
  const chosenStage = [1, 2, 3].includes(stage) ? stage : nextBillReminderStage(prev.count);
  const rec = { count: prev.count + 1, lastSentAt: now.toISOString(), stage: chosenStage };
  const custom = Number(customAmount);
  if (Number.isFinite(custom) && custom > 0) rec.customAmount = Math.round(custom * 100) / 100;
  else if (prev.customAmount) rec.customAmount = prev.customAmount;
  const cleanNote = text(note).slice(0, 200);
  if (cleanNote) rec.note = cleanNote;
  if (DATE_KEY.test(text(lastWaada))) rec.lastWaada = text(lastWaada);
  else if (prev.lastWaada) rec.lastWaada = prev.lastWaada;
  return { ...customer, billReminders: { ...reminders, [month]: rec } };
}

/** Compact status pill for unpaid rows ('' when none sent this month). */
export function billReminderStatusPillHtml(customer, month = billReminderMonthKey()) {
  const count = billReminderCount(customer, month);
  if (!count) return '';
  if (count >= 3) return `<span class="bill-reminder-pill bill-reminder-pill--last" title="Last bill reminder sent this month">Last Sent</span>`;
  return `<span class="bill-reminder-pill" title="Bill reminders sent this month">${count}/3 Sent</span>`;
}

/** 1-tap entry button markup (wired by setupBillReminderModal delegation). */
export function billReminderButtonMarkup(customer, className = 'secondary-button bill-reminder-btn', stage = null, label = '📩 Bill Reminder') {
  if (!customer || customer.archived || customer.isFreeConnection === true) return '';
  const stageAttr = [1, 2, 3].includes(stage) ? ` data-bill-reminder-stage="${stage}"` : '';
  return `<button type="button" class="${escapeReminderHtml(className)}" data-bill-reminder="${escapeReminderHtml(customer.id)}"${stageAttr} title="HD WhatsApp bill reminder image">${escapeReminderHtml(label)}</button>`;
}

