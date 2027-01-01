// Bill Reminder pill rang (Chief 2027-01-01 12:30 PKT).
// Pattern-fake fixtures only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillReminderModel, computeBillReminderLayout,
  computeBillReminderLayoutForStyle, BUILTIN_BILL_REMINDER_STYLES
} from '../bill-reminder.js';
import { BILL_REMINDER_PILL_COLOURS } from '../bill-reminder-design.js';

const cust = (extra = {}) => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', mohalla: 'Test Mohalla', phone: '03000000000', ...extra });
const texts = (layout) => layout.commands.filter((c) => c.type === 'text');
const boxes = (layout, fill) => layout.commands.filter((c) => c.type === 'roundRect' && c.fill === fill);
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('1 due tareekh se pehle aur due walay din pill peela', () => {
  for (const today of ['2026-12-03', '2026-12-05']) {
    const m = buildBillReminderModel(cust(), { month: '2026-12', today });
    assert.equal(m.duePassed, false, today);
    const layout = computeBillReminderLayout(m);
    assert.equal(boxes(layout, '#fde047').length, 1, today);
    assert.equal(boxes(layout, '#b91c1c').length, 0, today);
    assert.equal(texts(layout).find((c) => c.text.startsWith('Due Date:')).fill, '#111827');
  }
});

test('2 due tareekh guzar jaye to pill laal, lafz safed', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-06' });
  assert.equal(m.duePassed, true);
  const layout = computeBillReminderLayout(m);
  assert.equal(boxes(layout, '#b91c1c').length, 1);
  assert.equal(boxes(layout, '#fde047').length, 0);
  assert.equal(texts(layout).find((c) => c.text.startsWith('Due Date:')).fill, '#ffffff');
});

test('3 pencil din edit rang nahi badalta, asal tareekh faisla hai', () => {
  const early = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-03', daysOverdueOverride: 47 });
  assert.equal(early.daysOverdue, 47);
  assert.equal(early.duePassed, false);
  assert.equal(boxes(computeBillReminderLayout(early), '#fde047').length, 1);
  const late = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-20', daysOverdueOverride: 0 });
  assert.equal(late.duePassed, true);
  assert.equal(boxes(computeBillReminderLayout(late), '#b91c1c').length, 1);
});

test('4 Today sabz pill, Billing Month neela pill', () => {
  const layout = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' }));
  const today = texts(layout).find((c) => c.text === 'Today Date: 18/12/2026');
  assert.equal(today.fill, '#ffffff');
  assert.ok(boxes(layout, '#166534').some((b) => today.y > b.y && today.y < b.y + b.h && today.x <= b.x + b.w));
  const month = texts(layout).find((c) => c.text === 'Billing Month: December 2026');
  assert.equal(month.fill, '#ffffff');
  assert.ok(boxes(layout, '#1d4ed8').some((b) => month.y > b.y && month.y < b.y + b.h && month.x >= b.x));
});

test('5 naam, account, mohalla, number — chaaron sabz pill mein', () => {
  const layout = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' }));
  const green = boxes(layout, '#166534');
  // Today + naam + account + mohalla + number = 5 sabz dabbe.
  assert.equal(green.length, 5);
  for (const label of ['Test Subscriber', 'Test Mohalla']) {
    const cmd = texts(layout).find((c) => c.text === label);
    assert.ok(cmd && cmd.fill === '#ffffff', label);
    assert.ok(green.some((b) => cmd.y > b.y && cmd.y < b.y + b.h && cmd.x >= b.x && cmd.x < b.x + b.w), label);
  }
  assert.ok(texts(layout).some((c) => c.text.includes('Account #') && c.fill === '#ffffff'));
  assert.ok(texts(layout).some((c) => c.text.includes('300 0000000') && c.fill === '#ffffff'));
});

test('6 har pill jora contrast 4.5 se oopar, lafz saaf parha jaye', () => {
  for (const [name, tone] of Object.entries(BILL_REMINDER_PILL_COLOURS)) {
    assert.ok(contrast(tone.fill, tone.color) >= 4.5, `${name} ${contrast(tone.fill, tone.color).toFixed(2)}`);
  }
});

test('7 khaali account/phone ka pill nahi, mohalla fallback barqarar', () => {
  const m = buildBillReminderModel({ name: 'Test Subscriber' }, { month: '2026-12', today: '2026-12-18' });
  const layout = computeBillReminderLayout(m);
  // Today + naam + mohalla fallback = 3 sabz dabbe.
  assert.equal(boxes(layout, '#166534').length, 3);
  assert.ok(texts(layout).some((c) => c.text === 'Shahdara'));
  assert.ok(!texts(layout).some((c) => c.text.includes('Account #')));
});

test('8 lamba naam/mohalla/number wrap, koi dabba card se bahar nahi', () => {
  const m = buildBillReminderModel(cust({
    name: 'A'.repeat(60), mohalla: 'B'.repeat(50), phone: '03000000000'
  }), { month: '2026-12', today: '2026-12-18', billingMonthOverride: 'November and December 2026' });
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(m, style);
    for (const c of layout.commands) {
      if (c.type === 'roundRect') assert.ok(c.x >= 0 && c.x + c.w <= 1080, `${style.id} box ${c.x}+${c.w}`);
      if (c.maxWidth) assert.ok(c.maxWidth <= 1080 - 128, `${style.id} maxWidth`);
    }
  }
});

test('9 sab styles mein wohi rang, Classic default barqarar', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' });
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(m, style);
    assert.equal(boxes(layout, '#b91c1c').length, 1, style.id);
    assert.equal(boxes(layout, '#1d4ed8').length, 1, style.id);
    assert.equal(boxes(layout, '#166534').length, 5, style.id);
  }
  assert.deepEqual(
    computeBillReminderLayoutForStyle(m, BUILTIN_BILL_REMINDER_STYLES[0]),
    computeBillReminderLayout(m)
  );
});

test('10 Due/Package hide toggle achhootay, height farq wohi', () => {
  const m = buildBillReminderModel(cust({ packageSpeed: '10 Mbps' }), { month: '2026-12', today: '2026-12-18', amount: 3200 });
  const full = computeBillReminderLayout(m);
  assert.equal(full.designHeight - computeBillReminderLayout(m, { showPackageDetails: false }).designHeight, 84);
  assert.equal(full.designHeight - computeBillReminderLayout(m, { showDueAmount: false }).designHeight, 252);
});
