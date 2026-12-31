// Pure monthly bill-reminder tracker (no DOM, no core imports —
// core.js sanitizes through this module without an import cycle).
// Batch23 Due: the button's default label reads t() so Urdu mode
// shows بل یاد دہانی, not English "Bill Reminder" — nav-language
// imports nothing, so this stays cycle-free.
import { t } from './nav-language.js';
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const text = (v) => {
  if (typeof v === 'number' && Number.isSafeInteger(v)) v = String(v);
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim() : '';
};
const foldDigits = (v) => v.replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) >= 0xff10 ? ch.charCodeAt(0) - 0xff10 : ch.charCodeAt(0) % 16));
const safeRead = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const PLACEHOLDERS = new Set(['', '-', 'null', 'undefined', 'none', 'n/a', '__proto__', 'constructor', 'prototype']);
// Urdu/fullwidth month folds to the stored YYYY-MM key; year 0000 refused.
const validMonthKey = (v) => { const raw = foldDigits(text(v)); return MONTH_KEY.test(raw) && !raw.startsWith('0000-') ? raw : ''; };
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
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!m || !validDateKey(m[1]) || m[1].startsWith('0000-')) return '';
  if (m[2] !== undefined && (Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4] || 0) > 59)) return '';
  return raw;
};
// Batch32 Due: flag ki EK pehchan yahan hai aur
// bill-reminder.js yehi import karta hai — core import
// cycle hai, is liye canonical qaida is leaf module mein
// hai. Sirf true/1/'true'/'yes'/'on'/'1' haan hai;
// archived:'false' zinda customer hai, truthiness kabhi
// faisla nahi karti.
export const truthyFlag = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', 'on', '1'].includes(v.trim().toLowerCase()));
export const escapeReminderHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Batch7 speed: cached formatter, output identical.
const billReminderMonthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' });
/** Billing-month key (YYYY-MM) in Pakistan time for a Date. */
export function billReminderMonthKey(date = new Date()) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) date = new Date();
  const parts = billReminderMonthFormat.formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  return `${y}-${m}`;
}

/** Sanitize the stored per-month reminder map; junk loads as none. */
export function sanitizeBillReminders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [rawMonth, rec] of Object.entries(value)) {
    const month = validMonthKey(rawMonth);
    if (!month || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    const rawCount = safeRead(rec, 'count');
    const count = Number.isSafeInteger(rawCount) && rawCount > 0 ? rawCount : 0;
    if (!count) continue;
    const rawStage = safeRead(rec, 'stage');
    const clean = { count, lastSentAt: validStamp(safeRead(rec, 'lastSentAt')), stage: [1, 2, 3].includes(rawStage) ? rawStage : Math.min(3, count) };
    const custom = strictMoney(safeRead(rec, 'customAmount'));
    if (custom !== null) clean.customAmount = custom;
    if (text(safeRead(rec, 'note'))) clean.note = text(safeRead(rec, 'note')).slice(0, 200);
    if (validDateKey(safeRead(rec, 'lastWaada'))) clean.lastWaada = validDateKey(safeRead(rec, 'lastWaada'));
    out[month] = clean;
  }
  return out;
}

export function billReminderRecord(customer, month = billReminderMonthKey()) {
  return sanitizeBillReminders(safeRead(customer, 'billReminders'))[validMonthKey(month)] ?? null;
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
  const reminders = sanitizeBillReminders(safeRead(customer, 'billReminders'));
  const safeMonth = validMonthKey(month) || billReminderMonthKey();
  const prev = reminders[safeMonth] ?? { count: 0 };
  const chosenStage = [1, 2, 3].includes(stage) ? stage : nextBillReminderStage(prev.count);
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const rec = { count: prev.count + 1, lastSentAt: safeNow.toISOString(), stage: chosenStage };
  const custom = strictMoney(customAmount);
  if (custom !== null) rec.customAmount = custom;
  else if (prev.customAmount) rec.customAmount = prev.customAmount;
  const cleanNote = text(note).slice(0, 200);
  if (cleanNote) rec.note = cleanNote;
  else if (prev.note) rec.note = prev.note;
  if (validDateKey(lastWaada)) rec.lastWaada = validDateKey(lastWaada);
  else if (prev.lastWaada) rec.lastWaada = prev.lastWaada;
  const base = customer && typeof customer === 'object' && !Array.isArray(customer) ? customer : {};
  return { ...base, billReminders: { ...reminders, [safeMonth]: rec } };
}

/** Compact status pill for unpaid rows ('' when none sent this month). */
export function reminderBadgeTone(count) {
  const n = Number.isSafeInteger(count) && count > 0 ? count : 0;
  return n === 0 ? 'zero' : n === 1 ? 'one' : n === 2 ? 'two' : 'many';
}
/** One shared numeric monthly badge; colour follows count, never stage. */
export function reminderCountBadgeHtml(count, kind = 'bill', month = billReminderMonthKey()) {
  const n = Number.isSafeInteger(count) && count > 0 ? count : 0;
  const safeKind = kind === 'package' ? 'package' : 'bill';
  const safeMonth = validMonthKey(month) || billReminderMonthKey();
  return `<span class="reminder-count-badge reminder-count-badge--${reminderBadgeTone(n)}" data-reminder-kind="${safeKind}" data-reminder-month="${safeMonth}" data-reminder-count="${n}" aria-hidden="true">${n}</span>`;
}
export function billReminderStatusPillHtml(customer, month = billReminderMonthKey()) {
  if (!customer || typeof customer !== 'object' || truthyFlag(safeRead(customer, 'archived')) || truthyFlag(safeRead(customer, 'isFreeConnection'))) return '';
  return reminderCountBadgeHtml(billReminderCount(customer, month), 'bill', month);
}

/** 1-tap entry button markup (wired by setupBillReminderModal delegation). */
export function billReminderButtonMarkup(customer, className = 'secondary-button bill-reminder-btn', stage = null, label = null, titleText = '') {
  if (!customer || typeof customer !== 'object' || PLACEHOLDERS.has(text(safeRead(customer, 'id')).toLowerCase()) || truthyFlag(safeRead(customer, 'archived')) || truthyFlag(safeRead(customer, 'isFreeConnection'))) return '';
  const stageAttr = [1, 2, 3].includes(stage) ? ` data-bill-reminder-stage="${stage}"` : '';
  const month = billReminderMonthKey();
  const count = billReminderCount(customer, month);
  const cleanLabel = text(label) || `📩 ${t('due_bill_reminder')}`;
  const aria = `${cleanLabel} — is mahine ${count} baar bheja gaya / sent ${count} time${count === 1 ? '' : 's'} this month (${month})`;
  return `<button type="button" class="${escapeReminderHtml(text(className) || 'secondary-button bill-reminder-btn')}" data-bill-reminder="${escapeReminderHtml(text(safeRead(customer, 'id')))}"${stageAttr} aria-label="${escapeReminderHtml(aria)}" title="${escapeReminderHtml(text(titleText) ? `${text(titleText)} — ${aria}` : aria)}"><span class="reminder-btn-label">${escapeReminderHtml(cleanLabel)}</span>${reminderCountBadgeHtml(count, 'bill', month)}</button>`;
}

