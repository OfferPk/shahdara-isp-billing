/**
 * photo-hisaab-i18n.test.js - Photo se Hisaab: the new keys exist in
 * both languages and carry their placeholders.
 *
 * The re-pin set (plan591 G5a) counts this file as "pins no parity
 * total": it must contain neither the old nor the new parity digits,
 * so the assertions here are by key name, never by total.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { TRANSLATIONS } from '../nav-language.js';

const PHOTO_HISAAB_KEYS = [
  'photo_hisaab_scan',
  'photo_hisaab_title',
  'photo_hisaab_pick',
  'photo_hisaab_camera',
  'photo_hisaab_scanning',
  'photo_hisaab_downloading',
  'photo_hisaab_offline',
  'photo_hisaab_type',
  'photo_hisaab_type_nayatel',
  'photo_hisaab_type_shop',
  'photo_hisaab_type_payment',
  'photo_hisaab_type_review',
  'photo_hisaab_customer',
  'photo_hisaab_bill_month',
  'photo_hisaab_tid',
  'photo_hisaab_sender',
  'photo_hisaab_sender_name',
  'photo_hisaab_receiver',
  'photo_hisaab_shop',
  'photo_hisaab_category',
  'photo_hisaab_method',
  'photo_hisaab_app',
  'photo_hisaab_provider',
  'photo_hisaab_confirm',
  'photo_hisaab_discard',
  'photo_hisaab_dup_tid',
  'photo_hisaab_wrong_receiver',
  'photo_hisaab_dup_bill',
  'photo_hisaab_customer_not_found',
  'photo_hisaab_customer_shared',
  'photo_hisaab_check_fields',
  'photo_hisaab_no_text',
  'photo_hisaab_write_expense',
  'photo_hisaab_write_payment',
  'photo_hisaab_write_nayatel',
  'photo_hisaab_stock_note'
];

test('every photo_hisaab_* key exists in EN and UR and is non-empty', () => {
  for (const key of PHOTO_HISAAB_KEYS) {
    assert.equal(typeof TRANSLATIONS.en[key], 'string', `EN missing ${key}`);
    assert.ok(TRANSLATIONS.en[key].length > 0, `EN empty ${key}`);
    assert.equal(typeof TRANSLATIONS.ur[key], 'string', `UR missing ${key}`);
    assert.ok(TRANSLATIONS.ur[key].length > 0, `UR empty ${key}`);
  }
});

test('EN and UR carry the same photo_hisaab_* key set', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).filter(k => k.startsWith('photo_hisaab_')).sort();
  const urKeys = Object.keys(TRANSLATIONS.ur).filter(k => k.startsWith('photo_hisaab_')).sort();
  assert.deepEqual(enKeys, urKeys);
  assert.deepEqual(enKeys, [...PHOTO_HISAAB_KEYS].sort());
});

test('the write-summary keys carry the placeholders the summary fills', () => {
  const expense = TRANSLATIONS.en.photo_hisaab_write_expense;
  assert.ok(expense.includes('{category}') && expense.includes('{amount}') && expense.includes('{shop}'));
  const payment = TRANSLATIONS.en.photo_hisaab_write_payment;
  assert.ok(payment.includes('{amount}') && payment.includes('{number}') && payment.includes('{name}') && payment.includes('{month}') && payment.includes('{tid}'));
  const nayatel = TRANSLATIONS.en.photo_hisaab_write_nayatel;
  assert.ok(nayatel.includes('{provider}') && nayatel.includes('{amount}') && nayatel.includes('{month}'));
  assert.ok(TRANSLATIONS.en.photo_hisaab_dup_tid.includes('{number}'));
  assert.ok(TRANSLATIONS.en.photo_hisaab_stock_note.includes('{items}'));
});
