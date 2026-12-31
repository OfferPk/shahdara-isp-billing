// Batch36 (Chief idea): referral tracker — kis ne bheja, inaam/
// discount record, paisa auto-change nahi. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildReferralTracker, referralTrackerHtml } from '../referral-tracker-view.js';
import { TRANSLATIONS } from '../nav-language.js';

const customers = [
  { id: 'c1', name: 'Test Referrer' },
  { id: 'c2', name: 'Test Referred' },
  { id: 'c3', name: 'Test Archived', archived: 'yes' },
];
const referrals = [
  { referredCustomerId: 'c2', referrerCustomerId: 'c1', date: '2026-12-01', status: 'pending' },
  { referredCustomerId: 'c3', referrerCustomerId: 'c1', date: '2026-12-05', status: 'pending' },
];
const credits = [{
  referralId: 'REF-101', referrerCustomerId: 'c1', referredCustomerId: 'c2',
  amount: 500, appliedAmount: 200, applications: [{ month: '2026-12', amount: 200 }],
  status: 'queued',
}];

test('tracker: kis ne bheja + inaam queued/applied/baqi exact', () => {
  const view = buildReferralTracker({ referrals, credits, customers });
  assert.equal(view.summary.total, 2);
  assert.equal(view.summary.referrers, 1);
  assert.equal(view.summary.inaamQueued, 300);
  assert.equal(view.summary.inaamApplied, 200);
  const row = view.rows.find((r) => r.referredCustomerId === 'c2');
  assert.equal(row.referrerName, 'Test Referrer');
  assert.equal(row.inaamAmount, 500);
  assert.equal(row.inaamRemaining, 300);
  const html = referralTrackerHtml(view, {}, (v) => `Rs ${v}`);
  assert.match(html, /Test Referrer<\/strong> → <strong>Test Referred/);
  assert.match(html, /Remaining: <bdi>Rs 300<\/bdi>/);
  assert.match(html, /no money changes automatically/);
  assert.match(html, /Archived/);
});

test('tracker: credit-only row, mismatch nishan, khaali imaandari', () => {
  const view = buildReferralTracker({
    referrals: [{ referredCustomerId: 'c2', referrerCustomerId: 'c3', date: '2026-12-01', status: 'pending' }],
    credits, customers,
  });
  assert.equal(view.rows.length, 1);
  assert.equal(view.rows[0].mismatch, true);
  assert.match(referralTrackerHtml(view), /Referrer differs/);
  assert.match(referralTrackerHtml(buildReferralTracker({})), /No referral record/);
});

test('wiring/i18n: analytics section, 12 keys parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderReferralTrackerView\(\)/);
  assert.match(app, /referralTrackerSection/);
  assert.match(app, /loadReferralTracking\(\)/);
  assert.match(app, /loadReferralCredits\(\)/);
  for (const key of ['reftrack_heading', 'reftrack_summary', 'reftrack_empty', 'reftrack_note', 'reftrack_inaam', 'reftrack_applied', 'reftrack_remaining', 'reftrack_date', 'reftrack_status', 'reftrack_archived', 'reftrack_mismatch', 'reftrack_not_recorded']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
