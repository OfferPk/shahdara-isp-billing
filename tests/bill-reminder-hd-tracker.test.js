// HD WhatsApp Bill Reminder + Monthly Tracker (owner spec 2026-12-17).
// Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  sanitizeBillReminders, billReminderCount, nextBillReminderStage,
  recordBillReminderSent, billReminderStatusPillHtml, billReminderButtonMarkup,
  billReminderMonthKey
} from '../bill-reminder-tracker.js';
import {
  BILL_REMINDER_STAGES, buildBillReminderModel, computeBillReminderLayout,
  renderBillReminder, shareOrDownloadBillReminder, billReminderDueAmount
} from '../bill-reminder.js';

const cust = (extra = {}) => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', area: 'Shahdara', mohalla: 'Charyaa', phone: '03000000000', packageSpeed: '5Mbps / 200GB', bills: [], ...extra });

test('tracker: monthly reset by key, auto stage 1-2-3', () => {
  assert.equal(nextBillReminderStage(0), 1);
  assert.equal(nextBillReminderStage(1), 2);
  assert.equal(nextBillReminderStage(2), 3);
  assert.equal(nextBillReminderStage(9), 3);
  let c = cust();
  c = recordBillReminderSent(c, { month: '2026-12', stage: 1, now: new Date('2026-12-10T00:00:00Z') });
  c = recordBillReminderSent(c, { month: '2026-12', stage: 2, now: new Date('2026-12-12T00:00:00Z') });
  assert.equal(billReminderCount(c, '2026-12'), 2);
  assert.equal(billReminderCount(c, '2027-01'), 0);
  assert.equal(c.billReminders['2026-12'].stage, 2);
  assert.ok(c.billReminders['2026-12'].lastSentAt);
});

test('tracker: record keeps custom amount/note/waada, input not mutated', () => {
  const c = cust();
  const next = recordBillReminderSent(c, { month: '2026-12', stage: 3, customAmount: 1500, note: '  kal dein ge  ', lastWaada: '2026-12-20' });
  assert.equal(c.billReminders, undefined);
  assert.deepEqual(
    { count: next.billReminders['2026-12'].count, customAmount: next.billReminders['2026-12'].customAmount, note: next.billReminders['2026-12'].note, lastWaada: next.billReminders['2026-12'].lastWaada },
    { count: 1, customAmount: 1500, note: 'kal dein ge', lastWaada: '2026-12-20' });
});

test('tracker: sanitize drops junk months/records', () => {
  assert.deepEqual(sanitizeBillReminders(null), {});
  assert.deepEqual(sanitizeBillReminders({ '2026-13': { count: 2 }, '2026-12': { count: 0 }, x: { count: 5 } }), {});
  assert.equal(sanitizeBillReminders({ '2026-12': { count: 2, stage: 9 } })['2026-12'].stage, 2);
});

test('pill + button markup', () => {
  assert.match(billReminderStatusPillHtml(cust(), '2026-12'), /reminder-count-badge--zero[^>]*>0<\/span>/);
  const c2 = cust({ billReminders: { '2026-12': { count: 2, stage: 2, lastSentAt: 'x' } } });
  assert.match(billReminderStatusPillHtml(c2, '2026-12'), /reminder-count-badge--two[^>]*>2<\/span>/);
  const c3 = cust({ billReminders: { '2026-12': { count: 3, stage: 3, lastSentAt: 'x' } } });
  assert.match(billReminderStatusPillHtml(c3, '2026-12'), /reminder-count-badge--many[^>]*>3<\/span>/);
  assert.match(billReminderButtonMarkup(cust()), /data-bill-reminder="c1"[^>]*><span class="reminder-btn-label">📩 Bill Reminder<\/span><span class="reminder-count-badge/);
  assert.equal(billReminderButtonMarkup(cust({ archived: true })), '');
});

test('month key is Pakistan time', () => {
  // 2026-12-31 20:30 UTC = 2027-01-01 01:30 PKT
  assert.equal(billReminderMonthKey(new Date('2026-12-31T20:30:00Z')), '2027-01');
});

test('stage themes + badges per spec', () => {
  assert.equal(BILL_REMINDER_STAGES[1].headerFrom, '#2e1065');
  assert.equal(BILL_REMINDER_STAGES[2].headerTo, '#c2410c');
  assert.equal(BILL_REMINDER_STAGES[3].headerTo, '#dc2626');
  assert.match(BILL_REMINDER_STAGES[1].badge, /1st Reminder/);
  assert.match(BILL_REMINDER_STAGES[3].badge, /Last Reminder/);
  assert.match(BILL_REMINDER_STAGES[3].urdu, /بند/);
});

test('model: filename, due date, conditional strips', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', stage: 2, amount: 3200 });
  assert.equal(m.filename, 'Bill-Reminder-7-202612-R2.png');
  assert.equal(m.dueDate, '05/12/2026');
  const bare = computeBillReminderLayout(m);
  const full = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', stage: 2, amount: 3200, waada: '2026-12-20', note: 'test note' }));
  assert.equal(bare.width, 1600);
  assert.ok(full.height > bare.height, 'waada+note strips grow the card');
  const texts = full.commands.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  assert.match(texts, /SHAHDARA FIBER NETWORK/);
  assert.match(texts, /Last Waada/);
  assert.match(texts, /Note \/ نوٹ: test note/);
  assert.match(texts, /Cash · Easypaisa · JazzCash/);
  assert.match(texts, /\+92 341 5277081/);
  assert.ok(!bare.commands.some((c) => c.type === 'text' && /Last Waada/.test(c.text)));
});

test('render executes on a stub ctx; helpline is one LTR line', () => {
  const calls = [];
  const ctx = {
    fillRect() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, measureText: (t) => ({ width: t.length * 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText(t) { calls.push(t); }
  };
  const layout = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', stage: 1, amount: 1000 }));
  renderBillReminder(ctx, layout);
  assert.ok(calls.some((t) => t.includes('+92 341 5277081')));
  const helpline = layout.commands.find((c) => c.type === 'text' && c.text.includes('5277081'));
  assert.equal(helpline.ltr, true);
  assert.equal(helpline.nowrap, true);
});

test('share: files only, no url; cancel does not download', async () => {
  let shared = null;
  const nav = { canShare: () => true, share: async (arg) => { shared = arg; } };
  const blob = new Blob(['x'], { type: 'image/png' });
  assert.equal(await shareOrDownloadBillReminder({ blob, filename: 'Bill-Reminder-7-202612-R1.png' }, { navigatorRef: nav }), 'shared');
  assert.ok(!('url' in shared));
  assert.equal(shared.files[0].name, 'Bill-Reminder-7-202612-R1.png');
  const abortNav = { canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } };
  assert.equal(await shareOrDownloadBillReminder({ blob, filename: 'f.png' }, { navigatorRef: abortNav }), 'cancelled');
});

test('due amount: bill dues + manual baqaya', async () => {
  const c = cust({
    bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }],
    manualBaqaya: [{ id: 'MBQ-1', amount: 500, date: '2026-12-01', createdAt: '2026-12-01' }]
  });
  const { calculatePaymentAllocations, missingCurrentMonthBillDue } = await import('../core.js');
  const { totalOutstandingFigures } = await import('../manual-baqaya.js');
  const due = billReminderDueAmount({ customers: [c] }, c, '2026-12', { dueAmount: (ledger, customer, month) => {
    const allocations = calculatePaymentAllocations(ledger);
    const figures = totalOutstandingFigures(customer, allocations);
    const missing = missingCurrentMonthBillDue(customer, month, allocations);
    return Math.round((figures.totalCents + (missing?.amountCents ?? 0)) / 100);
  } });
  assert.equal(due, 1500);
});

test('wiring: entry points + modal semantics pinned in source', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('app.js'), /setupBillReminderModal/);
  assert.match(read('app.js'), /billReminderButtonMarkup\(customer\)/);
  assert.match(read('nav-quick-collect.js'), /billReminderButtonMarkup\(c/);
  assert.match(read('owner-ui.js'), /billReminderButtonMarkup\(customerById/);
  assert.match(read('dashboard-top-defaulters.js'), /billReminderButtonMarkup\(acc/);
  assert.match(read('core.js'), /billReminders:sanitizeBillReminders/);
  const modal = read('bill-reminder.js');
  assert.match(modal, /data-br-share/);
  assert.match(modal, /data-br-done/);
  assert.match(modal, /Sent this month/);
  assert.match(modal, /overflow-y:auto/);
  // HD picture primary over long text (owner voice note 2026-12-17)
  assert.match(read('dashboard-top-defaulters.js'), /billReminderButtonMarkup\(acc, 'defaulter-reminder-btn defaulter-reminder-polite', 1/);
  assert.match(read('dashboard-top-defaulters.js'), /billReminderButtonMarkup\(acc, 'defaulter-reminder-btn defaulter-reminder-final', 3/);
  assert.match(read('index.html'), /sendHdReminderBtn/);
  assert.match(read('index.html'), /Send Text \(fallback\)/);
  assert.match(read('owner-ui.js'), /due_whatsapp_fallback/); // batch9 i18n key
  assert.match(modal, /data-br-copy-text/);
});
