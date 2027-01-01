// Bill Reminder edit feature (babar 2026-12-18 21:33 PKT).
// Pattern-fake fixtures only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildBillReminderModel, computeBillReminderLayout,
  billReminderDaysBetween, billReminderTodayKey, billReminderFormatDateKey
} from '../bill-reminder.js';

const cust = (extra = {}) => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', mohalla: 'Test Mohalla', phone: '03000000000', ...extra });
const texts = (layout) => layout.commands.filter((c) => c.type === 'text');

test('1 naam pencil edit sirf model mein, asal record nahi badalta', () => {
  const c = cust();
  const m = buildBillReminderModel(c, { month: '2026-12', displayName: 'Edited Name', today: '2026-12-18' });
  assert.equal(m.name, 'Edited Name');
  assert.equal(m.nameEdited, true);
  assert.equal(c.name, 'Test Subscriber');
});

test('2 khaali/space naam edit asal naam par wapas', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', displayName: '   ', today: '2026-12-18' });
  assert.equal(m.name, 'Test Subscriber');
  assert.equal(m.nameEdited, false);
});

test('3 lamba naam kata nahi layout maxWidth ke andar, 60 harf had', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', displayName: 'A'.repeat(90), today: '2026-12-18' });
  assert.equal([...m.name].length, 60);
  const nameCmd = texts(computeBillReminderLayout(m)).find((c) => c.text === m.name);
  assert.ok(nameCmd.maxWidth <= 1080 - 128);
});

test('4 label tayyar choice 1st/2nd/Last badge waisa hi', () => {
  for (const [stage, label] of [[1, '1st Reminder'], [2, '2nd Reminder'], [3, 'Last Reminder']]) {
    const m = buildBillReminderModel(cust(), { month: '2026-12', stage, today: '2026-12-18' });
    assert.equal(m.label, label);
    assert.match(m.badge, new RegExp(label));
  }
});

test('5 apna label badge mein aata hai, stage rang barqarar', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', stage: 2, reminderLabel: 'Final Notice', today: '2026-12-18' });
  assert.equal(m.label, 'Final Notice');
  assert.match(m.badge, /Final Notice/);
  assert.equal(m.theme.stage, 2);
  const pill = computeBillReminderLayout(m).commands.find((c) => c.type === 'pill' && /Final Notice/.test(c.text));
  assert.ok(pill && pill.maxWidth <= 1080 - 128);
});

test('6 label bidi/newline saaf, 40 harf had', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', reminderLabel: 'Last\u202e\nReminder ' + 'x'.repeat(60), today: '2026-12-18' });
  assert.ok(!/[\u202a-\u202e\n]/.test(m.label));
  assert.equal([...m.label].length, 40);
});

test('7 due 5, aaj 18 December: 13 din guzar gaye', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' });
  assert.equal(m.dueDate, '05/12/2026');
  assert.equal(m.todayDate, '18/12/2026');
  assert.equal(m.daysOverdue, 13);
  assert.match(m.overdueLabel, /13 دن گزر گئے/);
});

test('8 due se pehle guzray din nahi, aaj tareekh phir bhi', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-03' });
  assert.equal(m.daysOverdue, 0);
  assert.equal(m.overdueLabel, '');
  assert.equal(m.todayDate, '03/12/2026');
});

test('9 mahina/saal kinara din hisaab sahi', () => {
  assert.equal(billReminderDaysBetween('2026-12-05', '2027-01-05'), 31);
  assert.equal(billReminderDaysBetween('2024-02-05', '2024-03-05'), 29);
  assert.equal(billReminderDaysBetween('2026-02-05', '2026-03-05'), 28);
  assert.equal(billReminderDaysBetween('garbage', '2026-12-18'), 0);
  assert.equal(billReminderDaysBetween('2026-02-30', '2026-03-01'), 0);
});

test('10 today PKT hai, UTC aadhi raat wala din nahi', () => {
  // 2026-12-18T20:00Z = 2026-12-19 01:00 PKT
  assert.equal(billReminderTodayKey(new Date('2026-12-18T20:00:00Z')), '2026-12-19');
  assert.equal(billReminderTodayKey('2026-12-18'), '2026-12-18');
  assert.equal(billReminderFormatDateKey('2027-01-05'), '05/01/2027');
  assert.equal(billReminderFormatDateKey('nope'), '');
});

test('11 layout: due guzar chuki laal dabba, today sabz pill, guzray din pill', () => {
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' });
  const layout = computeBillReminderLayout(m);
  // Chief 2027-01-01: due tareekh guzar jaye to pill laal.
  const yellow = layout.commands.find((c) => c.type === 'roundRect' && c.fill === '#b91c1c');
  assert.ok(yellow, 'laal due dabba');
  const due = texts(layout).find((c) => c.text === 'Due Date: 05/12/2026');
  assert.ok(due && due.x <= yellow.x + yellow.w && due.y > yellow.y);
  const today = texts(layout).find((c) => c.text === 'Today Date: 18/12/2026');
  assert.ok(today && today.fill === '#ffffff' && today.y > due.y);
  const pill = layout.commands.find((c) => c.type === 'pill' && /13 دن گزر گئے/.test(c.text));
  assert.ok(pill);
});

test('12 layout: guzray din na hon to pill nahi, height kam', () => {
  const late = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' }));
  const early = computeBillReminderLayout(buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-03' }));
  assert.ok(!early.commands.some((c) => c.type === 'pill' && /گزر گئے/.test(c.text)));
  assert.equal(late.height, early.height);
});

test('13 modal pencil fields + hint + 44px/16px pin', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /data-br-name-pencil/);
  assert.match(src, /data-br-label-pencil/);
  assert.match(src, /✏️/);
  assert.match(src, /Sirf is reminder ke liye — asal record nahi badlega/);
  assert.match(src, /\.bill-reminder-pencil\{[^}]*width:44px;height:44px/);
  assert.match(src, /\.bill-reminder-edit-row input\{[^}]*font-size:16px;min-height:44px/);
});

test('14 share snapshot edit le jata hai, commit record naam nahi badalta', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /displayName: snap\.displayName, reminderLabel: snap\.reminderLabel/);
  assert.match(src, /displayName: current\.displayName, reminderLabel: current\.reminderLabel/);
  assert.ok(!/customer = \{ \.\.\.current\.customer, name:/.test(src));
});

test('15 stage choice custom label reset karti hai (source pin)', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /current\.reminderLabel = '';/);
});

test('tasheeh: ghalat line ghayab, do alag hisay sahi Urdu mein', async () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('انٹرنیٹ یا بل کی معلومات کے لیے سعد سے رابطہ کریں'));
  const m = buildBillReminderModel(cust(), { month: '2026-12', today: '2026-12-18' });
  const all = texts(computeBillReminderLayout(m)).map((c) => c.text);
  assert.ok(all.includes('انٹرنیٹ خراب ہونے کی صورت میں سعد سے رابطہ کریں'));
  assert.ok(all.includes('بل کی معلومات یا بل جمع کروانے کے لیے عاقب عباسی سے رابطہ کریں'));
  assert.ok(all.includes('ایزی پیسہ یا جیز کیش میں رقم بھیجی جا سکتی ہے'));
  // Saad number maujooda app wala, Aqib number settings default se
  assert.ok(all.some((t) => t.includes('5277081')));
  assert.ok(all.some((t) => t.includes(m.billingNumber) && m.billingNumber.length >= 10));
  for (const c of texts(computeBillReminderLayout(m))) assert.ok(!c.maxWidth || c.maxWidth <= 1080 - 128);
});

test('16 wajb-ul-ada raqam har stage par laal, share layout mein bhi', () => {
  for (const stage of [1, 2, 3]) {
    const m = buildBillReminderModel(cust(), { month: '2026-12', stage, amount: 3200, today: '2026-12-18' });
    const amt = texts(computeBillReminderLayout(m)).find((c) => c.text === 'PKR 3,200');
    assert.ok(amt, `stage ${stage} amount command`);
    assert.equal(amt.fill, '#dc2626');
  }
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /input\[data-br-amount\]\{color:var\(--ds-danger-strong,#dc2626\);font-weight:800\}/);
});

test('17 WhatsApp pehla option tasaveer hai, text sirf doosra option', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /data-br-whatsapp-image>📷 WhatsApp par tasaveer bhejein/);
  assert.match(src, /data-br-whatsapp-text>💬 Sirf text bhejein \(doosra option\)/);
  assert.ok(src.indexOf('data-br-whatsapp-image') < src.indexOf('data-br-whatsapp-text'));
  assert.ok(!src.includes('Open WhatsApp chat'));
  // Tasaveer wala button wohi HD share raasta chalata hai jo Share hai.
  assert.match(src, /closest\('\[data-br-share\],\[data-br-whatsapp-image\]'\)/);
  // wa.me text link sirf text walay button se khulta hai.
  assert.match(src, /closest\('\[data-br-whatsapp-text\]'\)/);
});

test('18 preview PNG cache share ko tap-ijazat ke andar rakhta hai', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /let cachedPng = null;/);
  assert.match(src, /canvas\.toBlob\?\.\(\(blob\) => \{/);
  assert.match(src, /const png = cachedPng \?\? await generateBillReminderPNG/);
});

test('19 share fail ho to wajah ke saath download, khamoshi se text nahi', async () => {
  const { shareOrDownloadBillReminder } = await import('../bill-reminder.js');
  const seen = {};
  const doc = { createElement: () => ({ click() { seen.clicked = true; }, remove() {} }), body: { appendChild() {} } };
  const urlRef = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };
  const failNav = { canShare: () => true, share: async () => { throw new Error('not allowed'); } };
  assert.equal(await shareOrDownloadBillReminder(
    { blob: new Blob(['x'], { type: 'image/png' }), filename: 'r.png' },
    { navigatorRef: failNav, documentRef: doc, urlRef }), 'downloaded-share-failed');
  assert.equal(seen.clicked, true);
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /Share sheet ne tasaveer qabool nahi ki/);
  assert.match(src, /tasaveer share dastiyab nahi/);
  assert.match(src, /Text khud nahi bheja gaya/);
});

test('20 share tasaveer mein edit naam/label, laal due, sabz today, laal raqam, dono number', () => {
  const m = buildBillReminderModel(cust(), {
    month: '2026-12', stage: 2, amount: 3200, today: '2026-12-18',
    displayName: 'Edited Test Name', reminderLabel: '2nd Reminder'
  });
  const layout = computeBillReminderLayout(m);
  const all = texts(layout);
  assert.ok(all.some((c) => c.text === 'Edited Test Name'));
  assert.ok(layout.commands.some((c) => c.type === 'pill' && /2nd Reminder/.test(c.text)));
  assert.ok(layout.commands.some((c) => c.type === 'roundRect' && c.fill === '#b91c1c'));
  assert.ok(all.some((c) => c.text === 'Today Date: 18/12/2026' && c.fill === '#ffffff'));
  assert.ok(all.some((c) => c.text === 'PKR 3,200' && c.fill === '#dc2626'));
  assert.ok(layout.commands.some((c) => /13 دن گزر گئے/.test(c.text || '')));
  assert.ok(all.some((c) => c.text.includes('5277081')));
  assert.ok(all.some((c) => c.text.includes(m.billingNumber)));
  assert.ok(all.some((c) => c.text === 'ایزی پیسہ یا جیز کیش میں رقم بھیجی جا سکتی ہے'));
  assert.equal(layout.width, 1600);
});
