import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidPaymentDateKey,
  paymentDateChipTargets,
  computePaymentDateChip,
  paymentDateChipForDate,
  isFuturePaymentDate,
} from '../backdated-payment-helper.js';

// Quick Collect backdated-payment-helper re-audit batch. Pattern-fake
// dates only. Each test pins one numbered fix from the batch; the
// pinned shapes stay pinned (slash dates refuse, small years keep
// their century, junk is never "future").

const T = '2026-12-19';

test('1 Indic digits fold in date, custom, reverse map and future check', () => {
  assert.equal(isValidPaymentDateKey('੨੦੨੬-੧੨-੧੯'), true);
  assert.equal(computePaymentDateChip('custom', T, '२०२६-१२-१८'), '2026-12-18');
  assert.equal(paymentDateChipForDate('২০২৬-১২-১৮', T), 'yesterday');
  assert.equal(isFuturePaymentDate('૨૦૨૬-૧૨-૨૦', T), true);
});

test('2 tatweel, variation selector, soft hyphen, letter mark strip from dates', () => {
  assert.equal(isValidPaymentDateKey('2026\u0640-12-19'), true);
  assert.equal(isValidPaymentDateKey('2026-12-19\uFE0F'), true);
  assert.equal(isValidPaymentDateKey('\u00AD2026-12-19'), true);
  assert.equal(isValidPaymentDateKey('\u061C2026-12-19'), true);
  assert.equal(isValidPaymentDateKey('2026-12-19\u180E'), true);
});

test('3 dash variants fold to the ISO hyphen', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026–12–18'), '2026-12-18');
  assert.equal(isValidPaymentDateKey('2026−12−19'), true);
  assert.equal(isValidPaymentDateKey('2026—12—19'), true);
  assert.equal(isValidPaymentDateKey('2026‐12‑19'), true);
});

test('4 ISO T datetime canonicalises to its date, impossible time refuses', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18T10:30'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18T25:99'), null);
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18T10:60'), null);
});

test('5 space datetime with seconds, offset or Z canonicalises, bad offset refuses', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18 10:30:45+05:00'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18 10:30Z'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18 10:30+99:99'), null);
});

test('6 spaces around hyphens in a pasted date canonicalise', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026 - 12 - 18'), '2026-12-18');
});

test('7 bracket or quote wrapped pasted date canonicalises', () => {
  assert.equal(computePaymentDateChip('custom', T, '[2026-12-18]'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '"2026-12-18"'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '(2026-12-18)'), '2026-12-18');
});

test('8 trailing sentence punctuation on a pasted date canonicalises', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18.'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18,'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18;'), '2026-12-18');
});

test('9 chip names fold diacritics', () => {
  assert.equal(computePaymentDateChip('tódày', T), T);
  assert.equal(computePaymentDateChip('yésterday', T), '2026-12-18');
});

test('10 chip names fold Cyrillic lookalike letters', () => {
  assert.equal(computePaymentDateChip('tоday', T), T);
  assert.equal(computePaymentDateChip('yеsterday', T), '2026-12-18');
  assert.equal(computePaymentDateChip('сustom', T, '2026-12-18'), '2026-12-18');
});

test('11 chip full-label aliases resolve to the same chips', () => {
  assert.equal(computePaymentDateChip('previous-month-end', T), '2026-11-30');
  assert.equal(computePaymentDateChip('last-month-end', T), '2026-11-30');
  assert.equal(computePaymentDateChip('custom-date', T, '2026-12-18'), '2026-12-18');
});

test('12 Urdu chip labels resolve to the same chips', () => {
  assert.equal(computePaymentDateChip('آج', T), T);
  assert.equal(computePaymentDateChip('گزشتہ کل', T), '2026-12-18');
  assert.equal(computePaymentDateChip('پچھلا دن', T), '2026-12-18');
  assert.equal(computePaymentDateChip('پچھلے مہینے کا آخری دن', T), '2026-11-30');
  assert.equal(computePaymentDateChip('اپنی تاریخ', T, '2026-12-18'), '2026-12-18');
  assert.equal(computePaymentDateChip('کسٹم', T, '2026-12-18'), '2026-12-18');
});

test('13 chip names carrying digit junk are refused, not folded', () => {
  assert.equal(computePaymentDateChip('today2', T), null);
  assert.equal(computePaymentDateChip('yesterday1', T), null);
  assert.equal(computePaymentDateChip('2today', T), null);
});

test('14 year 0000-01-01 yesterday is null, never a malformed key; today still works', () => {
  const targets = paymentDateChipTargets('0000-01-01');
  assert.equal(targets.today, '0000-01-01');
  assert.equal(targets.yesterday, null);
  assert.equal(computePaymentDateChip('yesterday', '0000-01-01'), null);
  assert.equal(computePaymentDateChip('today', '0000-01-01'), '0000-01-01');
});

test('15 year 0000 January prev-month-end is null, yesterday stays sound', () => {
  const targets = paymentDateChipTargets('0000-01-15');
  assert.equal(targets.yesterday, '0000-01-14');
  assert.equal(targets.prevMonthEnd, null);
  assert.equal(computePaymentDateChip('prev-month-end', '0000-01-15'), null);
});

test('16 custom chip keeps the operator date even when today is damaged', () => {
  assert.equal(computePaymentDateChip('custom', 'not-a-date', '2026-12-18'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', '', 'junk'), null);
});

test('17 oversized pasted date or chip name is refused', () => {
  assert.equal(isValidPaymentDateKey(' '.repeat(300) + T), false);
  assert.equal(computePaymentDateChip('today' + ' '.repeat(300), T), null);
});

test('18 trailing PKT label on a pasted date canonicalises', () => {
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18 PKT'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '2026-12-18 (PKT)'), '2026-12-18');
});

test('19 English month-name dates canonicalise, impossible day refuses', () => {
  assert.equal(computePaymentDateChip('custom', T, '18 Dec 2026'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, 'Dec 18, 2026'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '18 December 2026'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '30 Feb 2026'), null);
});

test('20 Urdu month-name dates canonicalise, impossible day refuses', () => {
  assert.equal(computePaymentDateChip('custom', T, '18 دسمبر 2026'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '۱۸ دسمبر ۲۰۲۶'), '2026-12-18');
  assert.equal(computePaymentDateChip('custom', T, '30 فروری 2026'), null);
});
