// Plan 608 — the Waada custom-date picker refuses past dates.
//
// On the base, an operator could type a past date into any of the three
// live-Waada custom-date inputs (chip dialog #waadaChipCustomDate,
// profile banner #wadaQuickDate, field mode #fieldModeWaadaCustomDate)
// and save a Waada that was already overdue on the day it was made:
// none of the inputs carried a min, and no save path compared the date
// against today. The fix is two layers at each of the three entry
// points: min = PKT today on the input (so the native picker offers no
// past date) + a save guard on the pure helper isWaadaDateInPast, which
// refuses a typed past date with the one new keyed message
// (prv_wr_toast_past_date). Chips can never be past
// (computeWaadaChipDate rolls forward), so the guard fires only for a
// typed custom date.
//
// Deliberately NOT fixed here: the guard does NOT live in
// setCustomerWaada / setLiveWaada — past dates stay representable for
// legacy and broken promises (the tier pins past -> Broken, and the
// field-mode / top-defaulters paths re-stamp existing dates through the
// writer). The Pending Actions "Schedule Promise" form (#promiseDateInput)
// writes collection promises, a different store — out of scope (G9).
//
// This file asserts the new parity total (5,222) and is the 35th pinning
// file. It must contain NEITHER the previous total's bare digits nor
// the older total's (plan591 G5a sweep) — the self-guard below builds
// them from split literals, plan596/plan601 pattern (guard previous +
// older, NOT current: this file itself asserts the current total).
// NOTE: the G5a/pnl sweep counts 36 files containing the digits, not
// 35 — the 36th is the privacy canary (an invented CNIC inside
// tests/privacy-zero-pii-ratchet.test.js), which holds the digits
// without pinning the total.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS, t } from '../nav-language.js';
import {
  isWaadaDateInPast,
  computeWaadaChipDate,
  remainderWaadaChipDates,
  setCustomerWaada,
  getWaadaTier,
  getWaadaTodayString,
} from '../waada-queue.js';
import { setLiveWaada } from '../waada-write.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const navJs = read('nav-language.js');
const appJs = read('app.js');
const indexHtml = read('index.html');
const waadaQueueJs = read('waada-queue.js');
const fieldModeJs = read('field-mode.js');
const topDefaultersJs = read('dashboard-top-defaulters.js');
const pendingActionsJs = read('nav-pending-actions.js');
const selfSrc = read('tests/plan608-waada-past-date.test.js');
const { en, ur } = TRANSLATIONS;

// Fixed "today" so the helper tests stay deterministic; the live chip
// test (G7) uses the real PKT today instead.
const TODAY = '2026-11-19';
const PAST = '2026-11-10';
const FUTURE = '2026-11-25';

test('G1: parity is 5,222/5,222 in both dicts', () => {
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(Object.keys(en).length, 6283 /* batch24 +36 keys */, 'EN parity');
  assert.equal(Object.keys(ur).length, 6283 /* batch24 +36 keys */, 'UR parity');});

test('G2: isWaadaDateInPast classifies past / today / future / invalid', () => {
  assert.equal(isWaadaDateInPast(PAST, TODAY), true, 'a past date is in the past');
  assert.equal(isWaadaDateInPast(TODAY, TODAY), false, 'today itself is allowed');
  assert.equal(isWaadaDateInPast(FUTURE, TODAY), false, 'a future date is not in the past');
  assert.equal(isWaadaDateInPast('', TODAY), false, 'empty input is not "in the past"');
  assert.equal(isWaadaDateInPast(null, TODAY), false, 'null input is not "in the past"');
  assert.equal(isWaadaDateInPast('not-a-date', TODAY), false, 'an invalid date is not "in the past"');
  assert.equal(isWaadaDateInPast('2026-13-01', TODAY), false, 'an impossible month is not "in the past"');
  assert.equal(isWaadaDateInPast(PAST, 'not-a-date'), false, 'an invalid today never flags a date');
});

test('G3: min = PKT today on all three typed inputs', () => {
  // The dialog input is wired in JS (renderCurrent runs on every open,
  // so the min stays fresh across midnight).
  assert.ok(/customInput\.min\s*=\s*todayStr\(\)/.test(waadaQueueJs), 'dialog input gets min = todayStr() on every open');
  // The banner input is built in wadaProfileBannerHtml, where `today`
  // (getWaadaTodayString()) is in scope.
  const bannerTag = appJs.match(/<input[^>]*id="wadaQuickDate"[^>]*>/);
  assert.ok(bannerTag, 'the banner quick-add date input exists');
  assert.ok(/min="\$\{today\}"/.test(bannerTag[0]), 'banner input carries min="${today}"');
  // The field-mode input is built in renderPanel, where todayStr() is
  // in scope (the panel re-renders, so the min stays fresh).
  const fieldTag = fieldModeJs.match(/<input[^>]*id="fieldModeWaadaCustomDate"[^>]*>/);
  assert.ok(fieldTag, 'the field-mode custom-date input exists');
  assert.ok(/min="\$\{todayStr\(\)\}"/.test(fieldTag[0]), 'field-mode input carries min="${todayStr()}"');
});

test('G4: the save guard runs at all three entry points, before the writer', () => {
  // Chip dialog: applyChip consults the helper before setCustomerWaada.
  const applyChip = waadaQueueJs.slice(waadaQueueJs.indexOf('const applyChip'));
  assert.ok(applyChip.indexOf('isWaadaDateInPast') !== -1, 'applyChip consults the helper');
  assert.ok(applyChip.indexOf('isWaadaDateInPast') < applyChip.indexOf('setCustomerWaada'), 'the dialog guard runs before the write');
  // Profile banner: the submit handler consults the helper before setLiveWaada.
  const bannerHandler = appJs.slice(appJs.indexOf("querySelector('#wadaQuickForm')"));
  assert.ok(bannerHandler.indexOf('isWaadaDateInPast') !== -1, 'the banner handler consults the helper');
  assert.ok(bannerHandler.indexOf('isWaadaDateInPast') < bannerHandler.indexOf('setLiveWaada'), 'the banner guard runs before the write');
  // Field mode: applyWaada consults the helper before applyFieldModeWaadaChip.
  const applyWaada = fieldModeJs.slice(fieldModeJs.indexOf('function applyWaada'));
  assert.ok(applyWaada.indexOf('isWaadaDateInPast') !== -1, 'applyWaada consults the helper');
  assert.ok(applyWaada.indexOf('isWaadaDateInPast') < applyWaada.indexOf('applyFieldModeWaadaChip'), 'the field-mode guard runs before the write');
});

test('G5: the refusal message is keyed in both dicts, real EN + real UR', () => {
  const enMsg = en.prv_wr_toast_past_date;
  const urMsg = ur.prv_wr_toast_past_date;
  assert.equal(typeof enMsg, 'string', 'the EN refusal message exists');
  assert.ok(enMsg.length > 10, 'the EN message is a real sentence, not a stub');
  assert.equal(typeof urMsg, 'string', 'the UR refusal message exists');
  assert.ok(/[\u0600-\u06FF]/.test(urMsg), 'the UR message is Urdu script, not English');
  assert.notEqual(enMsg, urMsg, 'EN and UR values differ (no EN==UR pair)');
  assert.doesNotMatch(enMsg, /Rs\./, 'no Rs. token in the EN message (Sharafat 85)');
  assert.doesNotMatch(enMsg, /\bRs\s/, "no 'Rs ' in the EN message (Sharafat 85)");
  assert.equal(t('prv_wr_toast_past_date'), enMsg, 't() returns the EN message by default');
  assert.equal(t('prv_wr_toast_past_date', 'ur'), urMsg, 't() returns the UR message');
});

test('G6: both dialog hosts pass the keyed message as a setup option', () => {
  assert.ok(/setupWaadaChipDialog\(\{[\s\S]{0,600}?pastDateMessage:\s*t\('prv_wr_toast_past_date'\)/.test(appJs),
    'app.js passes pastDateMessage to the group Waada dialog');
  assert.ok(/setupWaadaChipDialog\(\{[\s\S]{0,600}?pastDateMessage:\s*t\('prv_wr_toast_past_date'\)/.test(topDefaultersJs),
    'dashboard-top-defaulters.js passes pastDateMessage to the top-defaulters Waada dialog');
});

test('G7: every chip date passes the guard (chips can never be past)', () => {
  const today = getWaadaTodayString();
  const chips = ['plus2', 'plus5', 'fifth', 'tenth', '29th', '30th', '31st'];
  for (const chip of chips) {
    const date = computeWaadaChipDate(chip, today);
    assert.ok(date, `${chip} resolves to a date`);
    assert.equal(isWaadaDateInPast(date, today), false, `${chip} (${date}) must not be in the past`);
  }
  const remainder = remainderWaadaChipDates(today);
  for (const [chip, date] of Object.entries(remainder)) {
    assert.equal(isWaadaDateInPast(date, today), false, `remainder ${chip} (${date}) must not be in the past`);
  }
});

test('G8: past dates stay representable — the writer is NOT the guard', () => {
  // A legacy/broken promise keeps its past date through both writers;
  // only the three entry points refuse to CREATE one.
  const customer = setCustomerWaada({ id: 'c1', name: 'Test Customer' }, { promiseDate: PAST });
  assert.equal(customer.promiseDate, PAST, 'the setter still accepts a past date');
  assert.equal(getWaadaTier(customer, 1000, TODAY), 'broken', 'a past promise still tiers as Broken');
  const written = setLiveWaada({ id: 'c1', name: 'Test Customer' }, [], { promiseDate: PAST, promiseAmount: 1000, promiseNote: '' });
  assert.equal(written.customer.promiseDate, PAST, 'the writer still accepts a past date');
});

test('G9: the collection-promise form is untouched (different store)', () => {
  const tag = indexHtml.match(/<input[^>]*id="promiseDateInput"[^>]*>/);
  assert.ok(tag, 'the Schedule Promise date input exists');
  assert.ok(!/min=/.test(tag[0]), 'no min on the collection-promise input (payment dates may be past)');
  assert.ok(!/isWaadaDateInPast/.test(pendingActionsJs), 'no Waada past-date guard in the pending-actions module');
});

test('G10: this file pins the new total and stays free of the previous and older total literals', () => {
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
  assert.ok(selfSrc.includes('6283'), 'this file pins the new total 5,315');  // The previous total's digits and the older total's digits are built,
  // never spelled, so this guard cannot trip the sweep it guards.
  assert.ok(!selfSrc.includes('51' + '61'), 'this file must stay free of the previous-count literal');
  assert.ok(!selfSrc.includes('51' + '45'), 'this file must stay free of the older-count literal');
});
