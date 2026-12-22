// Package Reminder counter (owner spec 2026-12-19): lifetime send
// count badge on the button, +1 per completed send, owner can fix
// or reset it, backup carries it, Bill Reminder count stays apart.
// Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  sanitizePackageReminders, sanitizePackageReminderCount,
  packageReminderCount, recordPackageReminderSent,
  setPackageReminderCount, packageReminderCountBadgeHtml
} from '../package-reminder-counter.js';
import { packageReminderButtonMarkup } from '../package-reminder.js';

const cust = (extra = {}) => ({
  id: 'c-test-9', customerNumber: 9, name: 'Test Subscriber', ...extra
});
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('counter: none sent yet loads as 0, no badge', () => {
  assert.equal(packageReminderCount(cust()), 0);
  assert.equal(packageReminderCount(null), 0);
  assert.match(packageReminderCountBadgeHtml(cust()), /reminder-count-badge--zero[^>]*>0<\/span>/);
  assert.deepEqual(sanitizePackageReminders(undefined), {});
});

test('counter: each completed send adds exactly one (1, 2, 3)', () => {
  let c = cust();
  c = recordPackageReminderSent(c, { now: new Date('2026-12-19T06:00:00Z') });
  assert.equal(packageReminderCount(c), 1);
  c = recordPackageReminderSent(c);
  c = recordPackageReminderSent(c);
  assert.equal(packageReminderCount(c), 3);
  assert.match(c.packageReminders.lastSentAt, /^\d{4}-\d{2}-\d{2}T/);
});

test('counter: record does not mutate the input customer', () => {
  const before = cust({ packageReminders: { count: 2 } });
  const after = recordPackageReminderSent(before);
  assert.equal(packageReminderCount(before), 2);
  assert.equal(packageReminderCount(after), 3);
});

test('counter: badge shows the number on the button, fix button beside it', () => {
  const html = packageReminderButtonMarkup(cust({ packageReminders: { count: 5 }, packageReminderMonths: { [new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7)]: { count: 5 } } }));
  assert.match(html, /reminder-count-badge--many" data-reminder-kind="package"[^>]*data-package-reminder-count="5"[^>]*>5<\/span>/);
  assert.match(html, /data-package-reminder-count-fix="c-test-9"/);
  assert.match(html, /5 baar bheja gaya/);
  const fresh = packageReminderButtonMarkup(cust());
  assert.match(fresh, /reminder-count-badge--zero[^>]*>0<\/span>/); assert.doesNotMatch(fresh, /count-fix/);
});

test('counter: owner can fix the number and reset with 0', () => {
  const c = cust({ packageReminders: { count: 5, lastSentAt: '2026-12-19T06:00:00.000Z' } });
  assert.equal(packageReminderCount(setPackageReminderCount(c, '3')), 3);
  assert.equal(packageReminderCount(setPackageReminderCount(c, '۳')), 3);
  assert.deepEqual(setPackageReminderCount(c, '0').packageReminders, {});
  assert.equal(packageReminderCount(c), 5);
});

test('counter: junk typed value is refused, never guessed', () => {
  const c = cust({ packageReminders: { count: 2 } });
  for (const junk of ['abc', '-1', '2.5', '', true, null, {}, []]) {
    assert.equal(setPackageReminderCount(c, junk), null, String(junk));
  }
});

test('counter: damaged stored values load safe (bool/garbage/overflow)', () => {
  assert.equal(sanitizePackageReminderCount(true), 0);
  assert.equal(sanitizePackageReminderCount('x'), 0);
  assert.equal(sanitizePackageReminderCount(2.5), 0);
  assert.equal(sanitizePackageReminderCount('۴'), 4);
  assert.equal(sanitizePackageReminderCount(5000), 5000);
  assert.deepEqual(sanitizePackageReminders({ count: 'junk' }), {});
  assert.deepEqual(sanitizePackageReminders([{ count: 3 }]), {});
  assert.deepEqual(
    sanitizePackageReminders({ count: 3, lastSentAt: 'not-a-date', extra: 'drop' }),
    { count: 3 }
  );
});

test('counter: Bill Reminder count is separate and untouched', () => {
  const c = cust({
    billReminders: { '2026-12': { count: 2, stage: 2 } },
    packageReminders: { count: 4 }
  });
  const after = recordPackageReminderSent(c);
  assert.equal(packageReminderCount(after), 5);
  assert.deepEqual(after.billReminders, { '2026-12': { count: 2, stage: 2 } });
  const reset = setPackageReminderCount(c, 0);
  assert.deepEqual(reset.billReminders, { '2026-12': { count: 2, stage: 2 } });
});

test('counter: send flow counts shared/downloaded only, cancel never', () => {
  const src = read('package-reminder.js');
  assert.match(src, /result === 'shared' \|\| result === 'downloaded'/);
  assert.match(src, /recordPackageReminderSent\(customer\)/);
  assert.match(src, /data-package-reminder-count-fix/);
  assert.match(src, /syncPackageReminderBadges\(updated\)/);
});

test('counter: rides the customer record through core sanitize (backup/export)', () => {
  const core = read('core.js');
  assert.match(core, /packageReminders:sanitizePackageReminders\(customer\.packageReminders\)/);
  assert.match(core, /billReminders:sanitizeBillReminders\(customer\.billReminders\)/);
});

test('counter: same button+badge on Customers, Quick Collect, Top Defaulters/Dues', () => {
  assert.match(read('app.js'), /package-reminder-row">\$\{packageReminderButtonMarkup\(customer\)\}/);
  assert.match(read('nav-quick-collect.js'), /packageReminderButtonMarkup\(c,/);
  assert.match(read('dashboard-top-defaulters.js'), /packageReminderButtonMarkup\(acc,/);
});

test('counter: app persists the count and refreshes surfaces after send/fix', () => {
  const app = read('app.js');
  const setup = app.slice(app.indexOf('setupPackageReminder({'));
  assert.match(setup.slice(0, 1200), /onPersist:/);
  assert.match(setup.slice(0, 1200), /persistState\(state, localStorage\)/);
  assert.match(setup.slice(0, 1200), /onAfterChange:/);
});
