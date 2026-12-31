// Phase 1: monthly reminder count badges (pattern-fake 9001-9005 only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { billReminderStatusPillHtml, billReminderButtonMarkup, billReminderCount, recordBillReminderSent, sanitizeBillReminders, reminderCountBadgeHtml, reminderBadgeTone, billReminderMonthKey } from '../bill-reminder-tracker.js';
import { sanitizePackageReminderMonths, packageReminderMonthlyCount, packageReminderCount, recordPackageReminderSent, setPackageReminderCount, sanitizePackageReminderCount, packageReminderCountBadgeHtml, packageReminderMonthKey } from '../package-reminder-counter.js';
import { packageReminderButtonMarkup } from '../package-reminder.js';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cust = (n, extra = {}) => ({ id: `c-900${n}`, customerNumber: 9000 + n, name: `Fake ${n}`, ...extra });
const M = billReminderMonthKey();

test('badge tones by count, never stage, no cap', () => {
  assert.equal(reminderBadgeTone(0), 'zero'); assert.equal(reminderBadgeTone(1), 'one');
  assert.equal(reminderBadgeTone(2), 'two'); assert.equal(reminderBadgeTone(3), 'many');
  assert.equal(reminderBadgeTone(1000), 'many'); assert.equal(reminderBadgeTone(-1), 'zero');
  for (const [n, tone] of [[0,'zero'],[1,'one'],[2,'two'],[3,'many'],[5,'many'],[12,'many'],[1000,'many']]) {
    const html = reminderCountBadgeHtml(n, 'bill', '2026-12');
    assert.match(html, new RegExp(`reminder-count-badge--${tone}[^>]*>${n}</span>`));
    assert.match(html, /aria-hidden="true"/); assert.doesNotMatch(html, /3\+|Last Sent|\/3 Sent/);
  }
  const stage3count1 = cust(1, { billReminders: { '2026-12': { count: 1, stage: 3 } } });
  assert.match(billReminderStatusPillHtml(stage3count1, '2026-12'), /--one[^>]*>1</);
  assert.equal(billReminderStatusPillHtml(cust(2, { archived: true }), M), '');
  assert.equal(billReminderStatusPillHtml(cust(3, { isFreeConnection: true }), M), '');
  assert.match(billReminderStatusPillHtml(cust(4), M), /--zero[^>]*>0</);
});

test('bill button carries badge + count once in aria; stage buttons same badge', () => {
  const c = cust(1, { billReminders: { [M]: { count: 2, stage: 2 } } });
  for (const stage of [null, 1, 3]) {
    const html = billReminderButtonMarkup(c, 'x', stage, stage ? 'Stage' : 'Bill Reminder');
    assert.match(html, /reminder-count-badge--two[^>]*data-reminder-count="2"[^>]*>2</);
    assert.equal((html.match(/sent 2 times/g) || []).length, 2); // aria + title, once each
    if (stage) assert.match(html, new RegExp(`data-bill-reminder-stage="${stage}"`));
  }
  assert.equal(billReminderButtonMarkup(cust(2, { archived: true })), '');
  const src = read('dashboard-top-defaulters.js');
  assert.match(src, /defaulter-reminder-polite', 1/); assert.match(src, /defaulter-reminder-final', 3/);
  assert.match(read('styles.css'), /\.defaulter-reminder-btn,\n\.defaulter-collect-btn \{[^}]*min-height: 44px/);
});

test('package monthly map: record both, old months kept, correction delta', () => {
  let c = cust(1, { packageReminders: { count: 4 }, packageReminderMonths: { '2026-11': { count: 2 } } });
  c = recordPackageReminderSent(c, { now: new Date('2026-12-10T06:00:00Z') });
  assert.equal(packageReminderCount(c), 5);
  assert.equal(packageReminderMonthlyCount(c, '2026-12'), 1);
  assert.equal(packageReminderMonthlyCount(c, '2026-11'), 2);
  assert.match(c.packageReminderMonths['2026-12'].lastSentAt, /^2026-12-10T/);
  c = recordPackageReminderSent(c, { now: new Date('2026-12-11T06:00:00Z') });
  assert.equal(packageReminderMonthlyCount(c, '2026-12'), 2);
  const fixed = setPackageReminderCount(c, 3);
  assert.equal(packageReminderCount(fixed), 3);
  assert.equal(packageReminderMonthlyCount(fixed, packageReminderMonthKey()), Math.max(0, packageReminderMonthlyCount(c, packageReminderMonthKey()) - 3));
  assert.equal(packageReminderMonthlyCount(fixed, '2026-11'), 2);
  assert.deepEqual(sanitizePackageReminderMonths({ '2026-13': { count: 2 }, '__proto__': { count: 9 }, '2026-12': { count: 'junk' }, '2026-11': { count: 1000 } }), { '2026-11': { count: 1000 } });
  assert.deepEqual(sanitizePackageReminderMonths(null), {});
  assert.match(packageReminderCountBadgeHtml(cust(5), M), /--zero[^>]*>0</);
  const btn = packageReminderButtonMarkup(cust(5));
  assert.match(btn, /reminder-count-badge--zero/); assert.doesNotMatch(btn, /count-fix/);
  assert.match(btn, /is mahine 0/);
});

test('999 cap removed in all six places', () => {
  assert.equal(sanitizeBillReminders({ '2026-12': { count: 1000 } })['2026-12'].count, 1000);
  assert.equal(billReminderCount(recordBillReminderSent(cust(1, { billReminders: { '2026-12': { count: 999 } } }), { month: '2026-12' }), '2026-12'), 1000);
  assert.equal(sanitizePackageReminderCount(1000), 1000);
  assert.equal(sanitizePackageReminderCount('1,000'), 1000);
  const c = recordPackageReminderSent(cust(2, { packageReminders: { count: 999 }, packageReminderMonths: { '2026-12': { count: 999 } } }), { now: new Date('2026-12-10T06:00:00Z') });
  assert.equal(packageReminderCount(c), 1000); assert.equal(packageReminderMonthlyCount(c, '2026-12'), 1000);
  assert.match(read('core.js'), /packageReminderMonths:sanitizePackageReminderMonths/);
  assert.match(read('core.js'), /packageReminderMonths: sanitizePackageReminderMonths/);
});

test('copy-forward gaps, app.js one line, backup import sanitize, sync wiring', () => {
  assert.match(read('nav-quick-collect.js'), /packageReminders: customer\.packageReminders,\n\s+packageReminderMonths: customer\.packageReminderMonths/);
  assert.match(read('dashboard-top-defaulters.js'), /packageReminders: c\.packageReminders,\n\s+packageReminderMonths: c\.packageReminderMonths/);
  assert.match(read('app.js'), /!archived && !isFreeCustomer\(customer\) && typeof billReminderStatusPillHtml/); // Batch32: canonical free
  assert.match(read('bill-reminder.js'), /syncBillReminderBadges\(customer, snap\.month\)/);
  assert.match(read('bill-reminder.js'), /Sent this month/);
  assert.match(read('package-reminder.js'), /reminder-count-badge--/);
  assert.doesNotMatch(read('bill-reminder-tracker.js'), /Last Sent|\/3 Sent/);
  for (const hex of ['#e2e8f0','#475569','#ede9fe','#6d28d9','#fef3c7','#92400e','#fee2e2','#991b1b']) {
    assert.ok(read('bill-reminder.js').includes(hex), hex);
  }
  assert.doesNotMatch(read('bill-reminder.js'), /reminder-count-badge--two\{background:#fef3c7;color:#b45309/);
});

test('month key PKT boundary', () => {
  assert.equal(billReminderMonthKey(new Date('2026-12-31T20:30:00Z')), '2027-01');
  assert.equal(packageReminderMonthKey(new Date('2026-12-31T20:30:00Z')), '2027-01');
  assert.equal(packageReminderMonthlyCount(cust(1, { packageReminderMonths: { '2026-12': { count: 3 } } }), '2027-01'), 0);
});

test('pencil edits: days/package/amount only for this reminder', async () => {
  const { buildBillReminderModel, computeBillReminderLayout } = await import('../bill-reminder.js');
  const c = cust(1, { name: 'Fake One', packageSpeed: '20 Mbps' });
  const auto = buildBillReminderModel(c, { month: '2026-12', amount: 3000, today: '2026-12-22' });
  assert.equal(auto.daysOverdue, 17);
  const edited = buildBillReminderModel(c, { month: '2026-12', amount: 6000, today: '2026-12-22', daysOverdueOverride: '47', packageLabelOverride: '30 Mbps' });
  assert.equal(edited.daysOverdue, 47);
  assert.equal(edited.overdueLabel, '47 دن گزر گئے');
  assert.equal(edited.packageLabel, '30 Mbps');
  assert.equal(edited.amount, 6000);
  const texts = computeBillReminderLayout(edited).commands.filter((x) => x.text).map((x) => x.text).join(' ');
  assert.match(texts, /47 دن گزر گئے/); assert.match(texts, /30 Mbps/); assert.match(texts, /6,000/);
  assert.doesNotMatch(texts, /17 دن/);
  // Urdu digits, junk fallback to auto, record untouched, reopen auto
  assert.equal(buildBillReminderModel(c, { month: '2026-12', today: '2026-12-22', daysOverdueOverride: '۴۷' }).daysOverdue, 47);
  assert.equal(buildBillReminderModel(c, { month: '2026-12', today: '2026-12-22', daysOverdueOverride: 'junk' }).daysOverdue, 17);
  assert.equal(buildBillReminderModel(c, { month: '2026-12', today: '2026-12-22', daysOverdueOverride: '' }).daysOverdue, 17);
  assert.equal(c.packageSpeed, '20 Mbps');
  const src = read('bill-reminder.js');
  for (const sel of ['data-br-days-pencil','data-br-package-pencil','data-br-amount-pencil','data-br-days-input','data-br-package-input','data-br-amount']) assert.ok(src.includes(sel), sel);
});

test('pencil gaps: amount reopens asal, edit clears stale HD cache', () => {
  const src = read('bill-reminder.js');
  assert.match(src, /amount: due,/);
  assert.doesNotMatch(src, /amount: record\?\.customAmount/);
  assert.match(src, /customAmount: undefined,/);
  assert.match(src, /addEventListener\('input', \(event\) => \{\n\s+cachedPng = null;/);
});
