// Slot6 Installation priority (babar 2026-12-18): tracker modal card,
// summary, select placeholder, submit, confirm and toast text speaks
// Urdu + English through t() keys instead of hardcoded English/Roman.
// The long customer-select placeholder also clipped at 360px, so the
// English label is the short form now. Pattern-fake only, no data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TRANSLATIONS, VISIBLE_TEXT_UR, t } from '../nav-language.js';

const tracker = fs.readFileSync(new URL('../install-tracker.js', import.meta.url), 'utf8');
const URDU = /[\u0600-\u06FF]/;

const KEYS = [
  'insttrk_requested', 'insttrk_installed', 'insttrk_requests',
  'insttrk_linked_customer', 'insttrk_total_delay', 'insttrk_avg_delay',
  'insttrk_installed_month', 'insttrk_still_pending_month',
  'insttrk_empty_month', 'insttrk_day_one', 'insttrk_day_many',
  'insttrk_still_pending', 'insttrk_so_far', 'insttrk_same_day',
  'insttrk_delay_note', 'insttrk_empty_installed', 'insttrk_empty_pending',
  'insttrk_no_customer_yet', 'insttrk_not_in_list', 'insttrk_no_pending',
  'insttrk_pick_pending', 'insttrk_delete_title', 'insttrk_delete_undo',
  'insttrk_deleted_toast', 'insttrk_updated_toast', 'insttrk_recorded_toast',
  'insttrk_marked_toast', 'insttrk_delete_failed', 'insttrk_record_failed',
  'insttrk_mark_failed', 'insttrk_submit_add', 'insttrk_submit_save',
  'insttrk_confirm_needs', 'insttrk_not_found'
];

test('slot6 installation: every tracker key exists in both languages, Urdu is Urdu script', () => {
  for (const key of KEYS) {
    assert.ok(TRANSLATIONS.en[key], `en missing ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur missing ${key}`);
    assert.match(TRANSLATIONS.ur[key], URDU, `ur not Urdu script: ${key}`);
    assert.ok(tracker.includes(`'${key}'`), `tracker does not use ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
  // TRANSLATIONS keys do not move the visible-text census.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2415);
});

test('slot6 installation: English wording stays, placeholder fits 360px', () => {
  assert.equal(t('insttrk_still_pending', 'en'), 'still pending');
  assert.equal(t('insttrk_requested', 'en'), 'Requested');
  assert.equal(t('insttrk_no_customer_yet', 'en'), 'Not a customer yet');
  assert.ok(t('insttrk_no_customer_yet', 'en').length < 24, 'short placeholder, no 360px clip');
  assert.equal(t('insttrk_day_one', 'en', { days: 1 }), '1 day');
  assert.equal(t('insttrk_day_many', 'en', { days: 3 }), '3 days');
  assert.equal(t('insttrk_day_many', 'ur', { days: 3 }), '3 دن');
  assert.equal(t('insttrk_installed_month', 'en', { month: '2026-12' }), 'Installed this month (2026-12)');
  assert.ok(!tracker.includes('free-text name only'), 'clipped long placeholder gone');
  assert.ok(!tracker.includes('Is mahine koi'), 'Roman empty line gone');
  assert.ok(!tracker.includes('Request darj karein'), 'Roman submit gone');
});
