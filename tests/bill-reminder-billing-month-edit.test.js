// Bill Reminder Billing Month pencil edit (Chief 2026-12-25 18:47 PKT).
// Pattern-fake fixtures only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildBillReminderModel, computeBillReminderLayout, computeBillReminderLayoutForStyle,
  billReminderTwoMonthLabel, BUILTIN_BILL_REMINDER_STYLES
} from '../bill-reminder.js';

const cust = (extra = {}) => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', mohalla: 'Test Mohalla', phone: '03000000000', ...extra });
const texts = (layout) => layout.commands.filter((c) => c.type === 'text');
const TWO = 'November and December 2026';

test('1 default ek mahina, edited do mahinay, counter month/due achhootay', () => {
  const c = cust();
  const def = buildBillReminderModel(c, { month: '2026-12', today: '2026-12-25' });
  assert.equal(def.monthLabel, 'December 2026');
  assert.equal(def.monthLabelEdited, false);
  const m = buildBillReminderModel(c, { month: '2026-12', today: '2026-12-25', billingMonthOverride: TWO, amount: 6000 });
  assert.equal(m.monthLabel, TWO);
  assert.equal(m.monthLabelEdited, true);
  assert.equal(m.month, '2026-12');
  assert.equal(m.dueDate, '05/12/2026');
  assert.equal(m.amount, 6000);
  assert.deepEqual(c, cust());
});

test('2 khaali/space edit default par wapas (reopen default)', () => {
  for (const v of ['', '   ', null, undefined]) {
    const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-25', billingMonthOverride: v });
    assert.equal(m.monthLabel, 'December 2026');
    assert.equal(m.monthLabelEdited, false);
  }
});

test('3 do-mahina helper: aam mahina, saal kinara, ghalat month', () => {
  assert.equal(billReminderTwoMonthLabel('2026-12'), TWO);
  assert.equal(billReminderTwoMonthLabel('2026-01'), 'December 2025 and January 2026');
  assert.equal(billReminderTwoMonthLabel('2026-03'), 'February and March 2026');
  assert.equal(billReminderTwoMonthLabel('garbage'), '');
  assert.equal(billReminderTwoMonthLabel('2026-13'), '');
});

test('4 bidi/newline saaf, 60 harf had', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-25', billingMonthOverride: 'Nov\u202e\nand Dec ' + 'x'.repeat(80) });
  assert.ok(!/[\u202a-\u202e\n]/.test(m.monthLabel));
  assert.equal([...m.monthLabel].length, 60);
});

test('5 Classic HD: do-mahina full-width line, due/today neeche, height barhi', () => {
  const def = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-25' }));
  const two = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-25', billingMonthOverride: TWO }));
  const defMonth = texts(def).find((c) => c.text.startsWith('Billing Month:'));
  const twoMonth = texts(two).find((c) => c.text === `Billing Month: ${TWO}`);
  assert.ok(twoMonth);
  assert.equal(twoMonth.maxWidth, 1080 - 128);
  assert.ok(defMonth.maxWidth < twoMonth.maxWidth);
  const defDue = texts(def).find((c) => c.text.startsWith('Due Date:'));
  const twoDue = texts(two).find((c) => c.text.startsWith('Due Date:'));
  assert.ok(twoDue.y > defDue.y);
  assert.ok(twoDue.y > twoMonth.y);
  assert.ok(two.height > def.height);
  assert.equal(two.width, 1600);
});

test('6 sab styles mein edited mahina, koi command card se bahar nahi', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-25', billingMonthOverride: TWO, amount: 6000 });
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(m, style);
    assert.ok(texts(layout).some((c) => c.text === `Billing Month: ${TWO}`), style.id);
    for (const c of texts(layout)) assert.ok(!c.maxWidth || c.maxWidth <= 1080 - 128, `${style.id} maxWidth`);
  }
});

test('7 modal pencil/chips/hint + preview/share snapshot wiring (source pin)', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /data-br-month-pencil/);
  assert.match(src, /data-br-month-input/);
  assert.match(src, /data-br-month-two/);
  assert.match(src, /data-br-month-reset/);
  assert.match(src, /November and December 2026/);
  assert.match(src, /billingMonthOverride: current\.billingMonthOverride/);
  assert.match(src, /billingMonthOverride: snap\.billingMonthOverride/);
  assert.match(src, /billingMonthOverride: '',/);
  // Edit customer record mein kabhi save nahi hota.
  assert.ok(!/customer = \{ \.\.\.current\.customer, billingMonth/.test(src));
  // Number aur Due/Package toggle achhootay (is feature ne nahi chhuay).
  assert.match(src, /data-br-section="package"/);
  assert.match(src, /data-br-section="due"/);
});
