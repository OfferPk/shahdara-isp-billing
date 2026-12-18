import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { t, TRANSLATIONS } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// Dues List priority (2026-12-18): card/modal labels that were hardcoded
// English now ride t() keys, so Urdu mode reads Urdu on the whole card.
// English values stay byte-identical to the old hardcoded strings (the
// 360px short-label pins in top-defaulters.test.js keep passing), and
// en/ur key parity is preserved (both dictionaries grow together).
const EN = {
  due_risk_critical: 'Critical',
  due_risk_high: 'High',
  due_risk_moderate: 'Moderate',
  due_partial_paid: 'Partially Paid PKR {paid}/{total}',
  due_never_paid: 'Never paid',
  due_last_payment: 'Last: {date} · PKR {amount}',
  due_days_overdue_short: '{days}d overdue',
  due_reminder_polite: 'Polite',
  due_reminder_final: 'Final',
  due_reminder_polite_title: 'HD bill reminder picture (1st)',
  due_reminder_final_title: 'HD bill reminder picture (Last)',
  due_collect_title: 'Open Quick Collect for this customer',
  due_waada_title: 'Set Waada promise (one-tap chips)',
  due_profile_title: 'View subscriber profile',
  due_blocked_summary: '⛔ Blocked: {count} ({temporary} {temporaryCount} · {unpaid} {unpaidCount})',
  due_waada_promised: 'Waada: {date}',
  due_waada_expired: 'Waada Expired: {date}',
  due_vacation_ended: '🏖️ Vacation Hold Ended {date} — Resume Pending'
};

test('dues urdu labels: English values byte-identical, Urdu carries Urdu script', () => {
  for (const [key, en] of Object.entries(EN)) {
    assert.equal(t(key, 'en'), en, `${key} English unchanged`);
    const ur = t(key, 'ur');
    assert.notEqual(ur, en, `${key} Urdu differs from English`);
    assert.ok(/[؀-ۿ]/.test(ur), `${key} Urdu contains Urdu script`);
  }
  assert.equal(
    Object.keys(TRANSLATIONS.en).length,
    Object.keys(TRANSLATIONS.ur).length,
    'en/ur parity preserved'
  );
});

test('dues urdu labels: params render in both languages', () => {
  assert.equal(t('due_partial_paid', 'en', { paid: '1,000', total: '3,000' }),
    'Partially Paid PKR 1,000/3,000');
  assert.equal(t('due_days_overdue_short', 'en', { days: 45 }), '45d overdue');
  assert.ok(t('due_days_overdue_short', 'ur', { days: 45 }).includes('45'));
  assert.equal(t('due_last_payment', 'en', { date: '2026-02-15', amount: 1500 }),
    'Last: 2026-02-15 · PKR 1500');
  assert.equal(t('due_waada_expired', 'en', { date: '2020-01-05' }),
    'Waada Expired: 2020-01-05');
  assert.equal(
    t('due_blocked_summary', 'en', {
      count: 3, temporary: 'Temporary Blocked', temporaryCount: 2,
      unpaid: 'Unpaid Blocked', unpaidCount: 1
    }),
    '⛔ Blocked: 3 (Temporary Blocked 2 · Unpaid Blocked 1)');
});

test('dues urdu labels: card source rides t(), hardcoded English gone', () => {
  const source = read('dashboard-top-defaulters.js');
  for (const key of [...Object.keys(EN), 'recovery_collect', 'recovery_waada',
    'cust_card_open_profile', 'zsheet_on_hold']) {
    assert.ok(source.includes(`t('${key}'`), `card uses t('${key}')`);
  }
  for (const gone of ['>Critical</span>', '>High</span>', '>Moderate</span>',
    'Partially Paid PKR ${', "'Never paid'", 'd overdue</small>',
    '🟢 Polite', '🟠 Final', '💵 Collect', '🤝 Waada', '👤 Profile',
    'Waada Expired: ${', 'On Vacation Hold</span>']) {
    assert.ok(!source.includes(gone), `hardcoded ${JSON.stringify(gone)} gone`);
  }
});
