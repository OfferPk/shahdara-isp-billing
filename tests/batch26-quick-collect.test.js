// Batch26 QC (2026-12-30): receipt-edit digital TID rule, no silent
// Cash when no method is chosen, receipt phone canonicalisation
// (0092 / landline / short), and EN/UR submit + receipt-editor
// errors. Pattern-fake data only.
//
// The new i18n keys below are added to nav-language.js by the
// integrator (EN + UR, parity pin theirs); until a key lands,
// qcText shows the English fallback, so these tests pass either
// way and pin the exact strings once the keys exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  qcPhoneIntlDigits, qcPhoneCallableDigits, qcPhoneTelHref,
  qcPhoneWhatsAppUsable, qcPhoneInvalidText, qcText, quickCollectCoreErrorText,
  renderQuickCollectReceiptCardHtml, getCustomerPaymentDefaults,
} from '../nav-quick-collect.js';
import { correctPayment } from '../core.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const src = read('nav-quick-collect.js');

// key -> [EN, UR] exactly as the integrator should add them.
const BATCH26_KEYS = {
  qc_err_method_required: ['Choose a payment method first.', 'پہلے ادائیگی کا طریقہ منتخب کریں۔'],
  qc_err_amount_invalid: ['Enter a valid collected amount greater than zero.', 'صفر سے بڑی درست وصول شدہ رقم درج کریں۔'],
  qc_err_tid_required: ['Please enter a Transaction ID or an override reason for digital payments.', 'ڈیجیٹل ادائیگی کے لیے ٹرانزیکشن آئی ڈی یا متبادل وجہ درج کریں۔'],
  qc_err_duplicate_tid: ['Transaction ID "{txn}" was already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}).', 'ٹرانزیکشن آئی ڈی "{txn}" پہلے ہی {date} کو {name} (#{number}) کے لیے {month} کے مہینے میں درج ہو چکا ہے (PKR {amount})۔'],
  qc_dup_date_fallback: ['recently', 'حال ہی میں'],
  qc_dup_month_fallback: ['unknown', 'نامعلوم'],
  qc_dup_name_fallback: ['customer', 'صارف'],
  qc_dup_confirm_title: ['Duplicate Transaction ID', 'دہرا ٹرانزیکشن آئی ڈی'],
  qc_dup_subject: ['Transaction ID "{txn}"', 'ٹرانزیکشن آئی ڈی "{txn}"'],
  qc_dup_confirm_message: ['Already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}). Save anyway?', 'پہلے ہی {date} کو {name} (#{number}) کے لیے {month} کے مہینے میں درج ہو چکا ہے (PKR {amount})۔ پھر بھی محفوظ کریں؟'],
  qc_dup_save_anyway: ['Save anyway', 'پھر بھی محفوظ کریں'],
  qc_dup_reason_title: ['Write why this reference is used again', 'وجہ لکھیں کہ یہ حوالہ دوبارہ کیوں استعمال ہو رہا ہے'],
  qc_err_cash_shortfall: ['Cash received is {amount} less than the amount — collect the full amount or correct the cash-received figure.', 'موصول نقد رقم سے {amount} کم ہے — پوری رقم وصول کریں یا موصول نقد کا عدد درست کریں۔'],
  qc_toast_payment_not_saved_title: ['Payment not saved', 'ادائیگی محفوظ نہیں ہوئی'],
  qc_phone_not_whatsapp: ['Not a WhatsApp number — check it', 'یہ واٹس ایپ نمبر نہیں ہے — جانچ لیں'],
  qc_phone_not_usable: ['This number does not look usable — check it', 'یہ نمبر قابلِ استعمال نہیں لگتا — جانچ لیں'],
  qc_phone_whatsapp_required: ['Enter a WhatsApp mobile number (03xx-xxxxxxx) for this field.', 'اس خانے کے لیے واٹس ایپ موبائل نمبر (03xx-xxxxxxx) درج کریں۔'],
  qc_receipt_phone_enter: ['Enter a mobile number to save.', 'محفوظ کرنے کے لیے موبائل نمبر درج کریں۔'],
  qc_receipt_phone_invalid: ['That number does not look right — check it and try again.', 'یہ نمبر درست نہیں لگتا — جانچ کر دوبارہ کوشش کریں۔'],
  qc_phone_chars_only: ['Only numbers, spaces, dashes, or a leading + are allowed.', 'صرف ہندسے، خالی جگہ، ڈیش یا شروع میں + لکھیں۔'],
  qc_phone_incomplete_pk: ['Incomplete Pakistani number ({count}/10 national digits).', 'پاکستانی نمبر ادھورا ہے ({count}/10 قومی ہندسے)۔'],
  qc_phone_incomplete_local: ['Incomplete local number ({count}/11 digits, expected 03xx-xxxxxxx).', 'مقامی نمبر ادھورا ہے ({count}/11 ہندسے، 03xx-xxxxxxx ہونا چاہیے)۔'],
  qc_phone_invalid_length: ['Invalid phone length (expected 10 to 15 digits).', 'نمبر کی لمبائی درست نہیں (10 سے 15 ہندسے ہونے چاہئیں)۔'],
  qc_receipt_phone_saved: ['Mobile number saved to the profile.', 'موبائل نمبر پروفائل میں محفوظ ہو گیا۔'],
  qc_receipt_name_enter: ['Enter a customer name to save.', 'محفوظ کرنے کے لیے صارف کا نام درج کریں۔'],
  qc_receipt_name_updated: ['Customer name updated.', 'صارف کا نام بدل گیا۔'],
  qc_receipt_name_failed: ['Could not update the customer name.', 'صارف کا نام نہیں بدلا جا سکا۔'],
  qc_receipt_date_invalid: ['Enter a valid payment date.', 'ادائیگی کی درست تاریخ درج کریں۔'],
  qc_receipt_date_enter: ['Enter a valid date.', 'درست تاریخ درج کریں۔'],
  qc_err_method_invalid: ['Choose a valid payment method.', 'ادائیگی کا درست طریقہ منتخب کریں۔'],
  qc_receipt_tid_required: ['Enter the Transaction ID (or an override reason) for this digital method before saving.', 'محفوظ کرنے سے پہلے اس ڈیجیٹل طریقے کا ٹرانزیکشن آئی ڈی (یا متبادل وجہ) درج کریں۔'],
  qc_receipt_datemethod_updated: ['Payment date and method updated.', 'ادائیگی کی تاریخ اور طریقہ بدل گیا۔'],
  qc_receipt_datemethod_failed: ['Could not update the payment date and method.', 'ادائیگی کی تاریخ اور طریقہ نہیں بدلا جا سکا۔'],
  qc_receipt_nextdue_reset: ['Next due date reset to automatic.', 'اگلی واجب تاریخ خودکار پر واپس آ گئی۔'],
  qc_receipt_nextdue_reset_failed: ['Could not reset the next due date.', 'اگلی واجب تاریخ واپس نہیں کی جا سکی۔'],
  qc_receipt_nextdue_future: ['Choose a date after today.', 'آج کے بعد کی تاریخ منتخب کریں۔'],
  qc_receipt_nextdue_updated: ['Next due date updated.', 'اگلی واجب تاریخ بدل گئی۔'],
  qc_receipt_nextdue_failed: ['Could not update the next due date.', 'اگلی واجب تاریخ نہیں بدلی جا سکی۔'],
  qc_receipt_split_date_updated: ['Split payment date updated.', 'تقسیم شدہ ادائیگی کی تاریخ بدل گئی۔'],
  qc_receipt_split_voided: ['Cannot correct a voided payment. Voided receipts are kept as history.', 'منسوخ ادائیگی درست نہیں کی جا سکتی۔ منسوخ رسیدیں تاریخ کے طور پر محفوظ رہتی ہیں۔'],
  qc_receipt_split_no_legs: ['No split legs to update.', 'بدلنے کے لیے کوئی تقسیم شدہ حصہ نہیں ہے۔'],
  qc_receipt_split_partial_failed: ['Could not update every leg.', 'ہر حصہ نہیں بدلا جا سکا۔'],
  qc_receipt_prev_tid_label: ['Previous Transaction ID / Ref', 'پچھلا ٹرانزیکشن آئی ڈی / حوالہ'],
  qc_receipt_prev_ref_note_label: ['Previous Ref Note / Override', 'پچھلا حوالہ نوٹ / متبادل وجہ'],
  qc_receipt_prev_sender_label: ['Previous sender name', 'پچھلا بھیجنے والے کا نام'],
  qc_err_digital_tid_required: ['Transaction ID / last 6 digits is required for digital payments (or provide an override reason).', 'ڈیجیٹل ادائیگی کے لیے ٹرانزیکشن آئی ڈی / آخری 6 ہندسے ضروری ہیں (یا متبادل وجہ دیں)۔'],
  qc_err_amount_positive: ['Amount must be greater than zero.', 'رقم صفر سے بڑی ہونی چاہیے۔'],
  qc_err_payment_not_found: ['Payment not found.', 'ادائیگی نہیں ملی۔'],
  qc_err_customer_not_found: ['Customer not found.', 'صارف نہیں ملا۔'],
  qc_err_shop_settled_channel: ['This receipt was already handed over from the shop, so its channel cannot be changed. Reverse the shop handover first.', 'یہ رسید دکان سے پہلے ہی جمع ہو چکی ہے، اس لیے اس کا ذریعہ نہیں بدلا جا سکتا۔ پہلے دکان کی جمع واپس کریں۔'],
  qc_err_large_cash: ["Large cash payments need the owner's approval recorded.", 'بڑی نقد ادائیگی کے لیے مالک کی منظوری درج ہونا ضروری ہے۔'],
  qc_err_correction_note_date: ['A correction note can only be recorded on the day of the payment. Clear the note to change the payment date.', 'درستی کا نوٹ صرف ادائیگی کے دن درج ہو سکتا ہے۔ ادائیگی کی تاریخ بدلنے کے لیے نوٹ ختم کریں۔'],
  qc_err_settled_ticket: ['This payment settled ticket charges. Void it and record a fresh payment to change the amount.', 'اس ادائیگی سے ٹکٹ کے اخراجات طے ہوئے تھے۔ رقم بدلنے کے لیے اسے منسوخ کر کے نئی ادائیگی درج کریں۔'],
  qc_err_settled_boost: ['This payment settled a speed boost charge. Void it and record a fresh payment to change the amount.', 'اس ادائیگی سے سپیڈ بوسٹ کا خرچ طے ہوا تھا۔ رقم بدلنے کے لیے اسے منسوخ کر کے نئی ادائیگی درج کریں۔'],
  qc_err_settled_baqaya: ['This payment settled manual baqaya. Void it and record a fresh payment to change the amount.', 'اس ادائیگی سے دستی بقایا طے ہوا تھا۔ رقم بدلنے کے لیے اسے منسوخ کر کے نئی ادائیگی درج کریں۔'],
  qc_err_reversed_payment: ['This payment has a reversal recorded, so it cannot be corrected. Undo the reversal first.', 'اس ادائیگی کی واپسی درج ہے، اس لیے یہ درست نہیں کی جا سکتی۔ پہلے واپسی ختم کریں۔'],
  // Batch28 QC3/QC4 keys, same integrator table.
  qc_proof_pick_failed_kept_old: ['That image could not be stored as proof. Your previous proof is still attached.', 'یہ تصویر ثبوت کے طور پر محفوظ نہیں ہو سکی۔ آپ کا پچھلا ثبوت اب بھی منسلک ہے۔'],
  qc_receipt_large_cash_approver_required: ["Enter the approver's name for this large cash payment before saving.", 'محفوظ کرنے سے پہلے اس بڑی نقد ادائیگی کے لیے منظوری دینے والے کا نام درج کریں۔'],
  qc_receipt_large_cash_approver_label: ['Approved by (owner)', 'منظوری دینے والا (مالک)'],
  // Batch29 QC draft/payable keys, same integrator table.
  qc_draft_payable_line: ['Draft {draft} · Payable today {payable}', 'مسودہ {draft} · آج واجب الادا {payable}'],
  qc_draft_warn_over_payable: ["Warning: the draft is more than today's payable — check before saving.", 'تنبیہ: مسودے کی رقم آج کے واجبات سے زیادہ ہے — محفوظ کرنے سے پہلے جانچ لیں۔'],
  qc_draft_warn_no_dues: ['Warning: no dues are payable today — check before saving.', 'تنبیہ: آج کوئی واجبات باقی نہیں — محفوظ کرنے سے پہلے جانچ لیں۔'],
  qc_draft_warn_other_month: ['Warning: the draft is for {month}, today is for {todayMonth} — check before saving.', 'تنبیہ: مسودہ {month} کا ہے، آج {todayMonth} کا ہے — محفوظ کرنے سے پہلے جانچ لیں۔'],
  qc_draft_rich_banner: ['Unsaved detailed draft found — Save will open it in the full form for review.', 'محفوظ نہ کیا گیا تفصیلی مسودہ موجود ہے — محفوظ کرنے پر یہ مکمل فارم میں جائزے کے لیے کھلے گا۔'],
  qc_draft_one_screen_banner: ['Unsaved one-screen draft on this device.', 'اس ڈیوائس پر محفوظ نہ کیا گیا ون اسکرین مسودہ موجود ہے۔'],
  qc_draft_review: ['Review draft', 'مسودہ دیکھیں'],
  qc_draft_discard_new: ['Discard draft & start new', 'مسودہ ختم کر کے نیا شروع کریں'],
  // Batch30 QC stale-date/chip/eviction keys, same integrator table.
  qc_draft_warn_stale_date: ['Warning: the draft date is {date}, today is {today} — check the date before saving.', 'تنبیہ: مسودے کی تاریخ {date} ہے، آج {today} ہے — محفوظ کرنے سے پہلے تاریخ جانچ لیں۔'],
  qc_draft_chip: ['Draft', 'مسودہ'],
  qc_draft_evicted: ['Draft limit reached — the oldest unsaved draft was removed.', 'مسودوں کی حد پوری ہو گئی — سب سے پرانا محفوظ نہ کیا گیا مسودہ ختم کر دیا گیا۔'],
};

function baseReceipt(overrides = {}) {
  return {
    receiptNumber: 'RCPT-12-202612-01', amount: 3000, customerId: 'cust-37',
    customerName: 'Test Customer', customerNumber: 37, date: '2026-12-08',
    month: '2026-12', method: 'Cash', area: 'Sodaa',
    payableRemaining: 0, newTotalDues: 0, phone: '',
    ...overrides,
  };
}
const phoneRowOf = (html) => {
  const at = html.indexOf('Mobile Number');
  assert.ok(at >= 0, 'phone row exists');
  return html.slice(at, at + 1400);
};

// --- Fix 3: phone canonicalisation -------------------------------------
test('Batch26 QC3: 0092 / +92 / 03 canonicalise to one wa.me form', () => {
  assert.equal(qcPhoneIntlDigits('00923012345678'), '923012345678');
  assert.equal(qcPhoneIntlDigits('0092 301 2345678'), '923012345678');
  assert.equal(qcPhoneIntlDigits('+92 301 2345678'), '923012345678');
  assert.equal(qcPhoneIntlDigits('03012345678'), '923012345678');
  assert.equal(qcPhoneIntlDigits('923012345678'), '923012345678');
  assert.equal(qcPhoneTelHref('00923012345678'), 'tel:+923012345678');
});

test('Batch26 QC3: landline and short numbers are not WhatsApp numbers', () => {
  assert.equal(qcPhoneIntlDigits('0512345678'), '');
  assert.equal(qcPhoneIntlDigits('02134567890'), '');
  assert.equal(qcPhoneIntlDigits('0301234'), '');
  assert.equal(qcPhoneIntlDigits('12345'), '');
  assert.equal(qcPhoneWhatsAppUsable('0512345678'), false);
  // A landline still dials; a short number gets no tel: at all.
  assert.equal(qcPhoneTelHref('0512345678'), 'tel:+92512345678');
  assert.equal(qcPhoneTelHref('0092512345678'), 'tel:+92512345678');
  assert.equal(qcPhoneCallableDigits('0301234'), '');
  assert.equal(qcPhoneTelHref('12345'), '');
});

test('Batch26 QC3: card row — usable green+wa.me, landline tel+warning, short warning only', () => {
  const good = phoneRowOf(renderQuickCollectReceiptCardHtml(baseReceipt(), { whatsappPhone: '00923012345678' }));
  assert.ok(good.includes('qc-phone-saved'), 'usable number stays green');
  assert.ok(good.includes('https://wa.me/923012345678'), 'wa.me is canonical, never 920923…');
  assert.ok(!good.includes('920923'), 'no doubled country code');
  assert.ok(!good.includes('data-qc-phone-warning'), 'no warning on a usable number');

  const landline = phoneRowOf(renderQuickCollectReceiptCardHtml(baseReceipt(), { whatsappPhone: '0512345678' }));
  assert.ok(!landline.includes('qc-phone-saved'), 'landline is not green saved');
  assert.ok(!landline.includes('wa.me'), 'landline gets no wa.me link');
  assert.ok(landline.includes('href="tel:+92512345678"'), 'landline keeps its tel: link');
  assert.ok(landline.includes('data-qc-phone-warning'), 'landline warns');
  assert.ok(landline.includes('data-qc-edit-phone'), 'Change pill stays');

  const short = phoneRowOf(renderQuickCollectReceiptCardHtml(baseReceipt(), { whatsappPhone: '0301234' }));
  assert.ok(!short.includes('qc-phone-saved'), 'short number is not green saved');
  assert.ok(!short.includes('wa.me'), 'short number gets no wa.me link');
  assert.ok(!short.includes('href="tel:'), 'short number gets no tel: link');
  assert.ok(short.includes('data-qc-phone-warning'), 'short number warns');
  assert.ok(short.includes('data-qc-edit-phone'), 'Change pill stays');
});

// --- Fix 1: receipt edit digital TID rule ------------------------------
const REF = new Date('2026-12-30T00:00:00Z');
const cashState = () => ({ customers: [{
  id: 'c1', customerNumber: 11, name: 'Test Customer',
  bills: [{ month: '2026-12', dueAmount: 3000, payments: [
    { id: 'p1', date: '2026-12-08', amount: 3000, method: 'Cash' },
  ] }],
}] });
const paymentOf = (state) => state.customers[0].bills[0].payments[0];

test('Batch26 QC1: Cash-to-digital correction without TID/override is refused (strict)', () => {
  assert.throws(
    () => correctPayment(cashState(), 'c1', '2026-12', 'p1',
      { date: '2026-12-08', method: 'Easypaisa', amount: 3000, transactionId: '', reference: '', referenceOverrideReason: '' },
      REF, { strictDigitalReference: true }),
    /Transaction ID/);
  assert.throws(
    () => correctPayment(cashState(), 'c1', '2026-12', 'p1',
      { date: '2026-12-08', method: 'JazzCash', amount: 3000 },
      REF, { strictDigitalReference: true }),
    /Transaction ID/);
});

test('Batch26 QC1: Cash-to-digital with TID or override saves and stamps it', () => {
  const withTid = correctPayment(cashState(), 'c1', '2026-12', 'p1',
    { date: '2026-12-08', method: 'Easypaisa', amount: 3000, transactionId: 'EP-998877', reference: 'EP-998877', referenceOverrideReason: '' },
    REF, { strictDigitalReference: true });
  assert.equal(paymentOf(withTid).method, 'Easypaisa');
  assert.equal(paymentOf(withTid).transactionId, 'EP-998877');

  const withOverride = correctPayment(cashState(), 'c1', '2026-12', 'p1',
    { date: '2026-12-08', method: 'JazzCash', amount: 3000, transactionId: '', reference: '', referenceOverrideReason: 'Customer confirms transfer' },
    REF, { strictDigitalReference: true });
  assert.equal(paymentOf(withOverride).referenceOverrideReason, 'Customer confirms transfer');
  assert.equal(paymentOf(withOverride).transactionId, undefined);
});

test('Batch26 QC1: editor wiring — TID fields shown for digital, save blocks + strict option', () => {
  const digital = renderQuickCollectReceiptCardHtml(baseReceipt({ method: 'Cash' }), {
    editingDateMethod: true, dateMethodDateValue: '2026-12-08',
    dateMethodMethodValue: 'Easypaisa', dateMethodTxnValue: '', dateMethodOverrideValue: '',
  });
  assert.ok(digital.includes('data-qc-datemethod-txn'), 'digital pick shows the TID field');
  assert.ok(digital.includes('data-qc-datemethod-override'), 'digital pick shows the override field');
  const cash = renderQuickCollectReceiptCardHtml(baseReceipt({ method: 'Easypaisa', transactionId: 'EP-1' }), {
    editingDateMethod: true, dateMethodDateValue: '2026-12-08',
    dateMethodMethodValue: 'Cash', dateMethodTxnValue: 'EP-1', dateMethodOverrideValue: '',
  });
  assert.ok(!cash.includes('data-qc-datemethod-txn'), 'Cash pick hides the TID field');
  // Batch27 QC3: same-method digital editor par bhi strict TID.
  assert.ok(src.includes('strictDigitalReference: isDigitalPaymentMethod(method)'),
    'editor passes strictDigitalReference for any digital method, same-method too');
  assert.ok(src.includes("qcText('qc_receipt_tid_required'"), 'editor blocks inline with the i18n line');
  assert.ok(src.includes("focusEditorInput('[data-qc-datemethod-txn]')"), 'block focuses the TID field');
});

test('Batch26 QC1: digital-to-Cash stamp stays as labelled previous history, never deleted', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt({
    method: 'Cash', transactionId: 'JC-112233',
    referenceOverrideReason: 'old note', senderTitle: 'Wallet Sender', senderDigits: '3310',
  }), {});
  assert.ok(html.includes('Previous Transaction ID / Ref'), 'TID labelled previous on Cash');
  assert.ok(html.includes('JC-112233'), 'stamp itself is kept (SISP-156)');
  assert.ok(html.includes('Previous Ref Note / Override'), 'override labelled previous');
  assert.ok(html.includes('Previous sender name'), 'sender labelled previous');
  const digital = renderQuickCollectReceiptCardHtml(baseReceipt({
    method: 'JazzCash', transactionId: 'JC-112233',
  }), {});
  assert.ok(digital.includes('>Transaction ID / Ref<'), 'digital receipt keeps the plain label');
  assert.ok(!digital.includes('Previous Transaction ID'), 'no previous label while digital');
});

// --- Fix 2: no silent Cash ---------------------------------------------
test('Batch26 QC2: remembered method flow unchanged; no past payment remembers nothing', () => {
  const noPast = { customers: [{
    id: 'cust-2', customerNumber: 2, name: 'Cust Two', monthlySellingAmount: 2500,
    bills: [{ id: 'b-1', month: '2026-12', dueAmount: 2500, status: 'unpaid', payments: [] }],
  }] };
  assert.equal(getCustomerPaymentDefaults(noPast, 'cust-2', REF).defaultMethod, null);
  const withPast = { customers: [{
    id: 'cust-3', customerNumber: 3, name: 'Cust Three', monthlySellingAmount: 2500,
    bills: [{ id: 'b-1', month: '2026-12', dueAmount: 2500, status: 'unpaid', payments: [
      { id: 'p1', date: '2026-12-01', amount: 2500, method: 'Easypaisa', transactionId: 'EP-1' },
    ] }],
  }] };
  assert.equal(getCustomerPaymentDefaults(withPast, 'cust-3', REF).defaultMethod, 'Easypaisa');
});

test('Batch26 QC2: submit refuses with no method; direct-save hidden; no Cash fallback', () => {
  assert.ok(!src.includes("const methodVal = methodSelect?.value || 'Cash';"),
    'submit never falls back to Cash');
  assert.ok(src.includes('showQuickCollectMethodError();'), 'submit shows the inline method error');
  assert.ok(src.includes("qcText('qc_err_method_required', 'Choose a payment method first.')"),
    'method error is EN/UR through qcText');
  assert.ok(src.includes("document.getElementById('quickCollectMethodError')"), 'error element is created once');
  assert.ok(src.includes("chipsRow.insertAdjacentElement('afterend', err)"), 'error sits under the pills');
  assert.ok(/quickMethodChips\[0\][^\n]*\.focus\(\)/.test(src), 'error focuses the first pill');
  const directSave = src.slice(src.indexOf('function isDirectSaveStandard()'));
  assert.ok(directSave.slice(0, 600).includes("if (!String(methodSelect?.value || '').trim()) return false;"),
    'direct-save is never standard with no method');
  assert.ok(src.includes("const current = methodSelect ? String(methodSelect.value || '') : '';"),
    'shop chips light nothing when no method is chosen');
  assert.ok(src.includes('clearQuickCollectMethodError();'), 'picking a method clears the error');
});

// --- Fix 4: i18n --------------------------------------------------------
test('Batch26 QC4: qcText falls back to English with placeholders until keys land', () => {
  assert.equal(qcText('qc_err_method_required', 'Choose a payment method first.'),
    TRANSLATIONS.en.qc_err_method_required ?? 'Choose a payment method first.');
  const dup = qcText('qc_err_duplicate_tid',
    'Transaction ID "{txn}" was already recorded on {date} for {name} (#{number}) in month {month} (PKR {amount}).',
    { txn: 'EP-1', date: '2026-12-01', name: 'Test Customer', number: 37, month: '2026-12', amount: '3,000' });
  assert.ok(dup.includes('EP-1') && dup.includes('Test Customer') && dup.includes('#37')
    && dup.includes('2026-12') && dup.includes('3,000'), 'placeholders name/txn/date/month/amount fill');
  assert.ok(!dup.includes('{'), 'no placeholder left unfilled');
});

test('Batch26 QC4: phone validator guidance maps to EN/UR lines with counts', () => {
  assert.equal(qcPhoneInvalidText('Only numbers, spaces, dashes, or a leading + are allowed.'),
    TRANSLATIONS.en.qc_phone_chars_only ?? BATCH26_KEYS.qc_phone_chars_only[0]);
  assert.ok(qcPhoneInvalidText('Incomplete Pakistani number (9/10 national digits).').includes('9/10'));
  assert.ok(qcPhoneInvalidText('Incomplete local number (8/11 digits, expected 03xx-xxxxxxx).').includes('8/11'));
  assert.equal(qcPhoneInvalidText('Invalid phone length (expected 10 to 15 digits).'),
    TRANSLATIONS.en.qc_phone_invalid_length ?? BATCH26_KEYS.qc_phone_invalid_length[0]);
});

test('Batch26 QC4: known core throws map to EN/UR lines; unknown stays null', () => {
  assert.equal(
    quickCollectCoreErrorText(new Error('Transaction ID / last 6 digits is required for digital payments (or provide an override reason).')),
    TRANSLATIONS.en.qc_err_digital_tid_required ?? BATCH26_KEYS.qc_err_digital_tid_required[0]);
  assert.equal(
    quickCollectCoreErrorText(new Error('This payment has a reversal recorded, so it cannot be corrected. Undo the reversal first.')),
    TRANSLATIONS.en.qc_err_reversed_payment ?? BATCH26_KEYS.qc_err_reversed_payment[0]);
  assert.equal(quickCollectCoreErrorText(new Error('Some other failure.')), null);
  assert.equal(quickCollectCoreErrorText(null), null);
});

test('Batch26 QC4: every qcText key in the file is in the integrator table; landed keys match', () => {
  const used = new Set([...src.matchAll(/qcText\('([a-z0-9_]+)'/g)].map((m) => m[1]));
  // Ternary + core-map keys are named as plain strings beside qcText.
  for (const key of ['qc_phone_not_whatsapp', 'qc_phone_not_usable',
    'qc_err_amount_positive', 'qc_err_payment_not_found', 'qc_err_customer_not_found',
    'qc_err_shop_settled_channel', 'qc_err_large_cash', 'qc_err_correction_note_date',
    'qc_err_settled_ticket', 'qc_err_settled_boost', 'qc_err_settled_baqaya',
    'qc_err_digital_tid_required']) used.add(key);
  for (const key of used) {
    assert.ok(BATCH26_KEYS[key], `${key} is in the EN/UR table for the integrator`);
    if (TRANSLATIONS.en[key] !== undefined) {
      assert.equal(TRANSLATIONS.en[key], BATCH26_KEYS[key][0], `${key} EN matches`);
      assert.equal(TRANSLATIONS.ur[key], BATCH26_KEYS[key][1], `${key} UR matches`);
    }
  }
  assert.equal(Object.keys(BATCH26_KEYS).length, 70, '70 new keys for the integrator (56 Batch26 + 3 Batch28 + 8 Batch29 + 3 Batch30)');
});

test('Batch26 QC4: submit + editor hard-coded English replaced by keys', () => {
  for (const gone of [
    "const amountMsg = 'Enter a valid collected amount",
    "const txnMsg = 'Please enter a Transaction ID",
    'was already recorded on ${dupDate}',
    'was already recorded on ${dup2Date}',
    'Cash received is ${formatCashChangeAmount',
    "phoneEditError = 'Enter a mobile number",
    "dateMethodError = 'Enter a valid payment date.'",
    "onToast('Payment date and method updated.'",
    "onToast('Mobile number saved to the profile.'",
    "title: 'Payment not saved'",
  ]) {
    assert.ok(!src.includes(gone), `hard-coded English gone: ${gone}`);
  }
});
