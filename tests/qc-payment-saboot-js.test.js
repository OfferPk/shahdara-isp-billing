import test from 'node:test';
import assert from 'node:assert/strict';
import * as pc from '../payment-confirmation.js';
import * as ps from '../payment-slip.js';
import * as md from '../payment-method-detail.js';

// Quick Collect payment-saboot JS batch pins (pattern-fake data only).
const safe=(f)=>{try{return f()}catch{return 'THREW'}};
const pay=(o={})=>({id:'PAY-1',customerId:'CUST-1',customerName:'Customer One',mohalla:'Mohalla A',amount:3000,date:'2026-12-19',method:'Cash',...o});
const slipIn=(o={})=>({customerId:'CUST-1',customerName:'Customer One',balance:500,payments:[{date:'2026-12-19',amount:3000,channel:'Cash'}],...o});

test('1 pc-strict-amount', () => {
  assert.ok([true,'0xBB8','3e3',[3000],{valueOf:()=>3000},'3_000'].every(a=>pc.buildPaymentConfirmationDraft(pay({amount:a}))===null)
 && pc.buildPaymentConfirmationDraft(pay({amount:'۳٬۰۰۰'}))?.text.includes('PKR 3,000')
 && pc.buildPaymentConfirmationDraft(pay({amount:'3,000'}))?.text.includes('PKR 3,000'));
});

test('2 pc-date-canonical', () => {
  assert.ok(pc.isValidConfirmationDate('۲۰۲۶-۱۲-۱۹')===true
 && pc.formatConfirmationDate(' 2026-12-19\u200b ')==='19 Dec 2026'
 && pc.buildPaymentConfirmationDraft(pay({date:'２０２６-１２-１９'}))?.text.includes('19 Dec 2026')
 && pc.paymentConfirmationFilename('۲۰۲۶-۱۲-۱۹')==='payment-confirmations-2026-12-19.csv'
 && pc.isValidConfirmationDate('0099-12-31')===true);
});

test('3 pc-text-forge-id', () => {
  assert.ok(!/[\n\u202e]/.test(pc.buildPaymentConfirmationDraft(pay({customerName:'A\nFake\u202e',method:'Cash\u202e'}))?.text||'THREW')
 && pc.buildPaymentConfirmationDraft(pay({id:7}))?.paymentId==='7'
 && pc.buildPaymentConfirmationDraft(pay({id:{}}))===null
 && pc.buildPaymentConfirmationDraft(pay({customerName:{}}))?.text.includes('—'));
});

test('4 pc-balance-strict', () => {
  assert.ok([true,'0x1F4',[500],{valueOf:()=>500}].every(b=>!pc.buildPaymentConfirmationDraft(pay({remainingBalance:b}))?.text.includes('Baqaya'))
 && pc.buildPaymentConfirmationDraft(pay({remainingBalance:'۵۰۰'}))?.text.includes('Baqaya PKR 500')
 && pc.buildPaymentConfirmationDraft(pay({remainingBalance:'0'}))?.text.includes('Koi baqaya'));
});

test('5 pc-variant-canonical', () => {
  assert.ok(pc.buildPaymentConfirmationDraft(pay(),{variant:' Urdu\u200b '})?.variant==='urdu'
 && pc.buildPaymentConfirmationDraft(pay(),{variant:'ＵＲＤＵ'})?.variant==='urdu'
 && pc.buildPaymentConfirmationDraft(pay(),{variant:'urdu now'})?.variant==='roman');
});

test('6 pc-damaged', () => {
  assert.ok(safe(()=>pc.paymentConfirmationSummaryText({rows:[{paymentId:'P1'}],totalAmount:'x',counts:{}})).includes('NaN')===false
 && safe(()=>pc.paymentConfirmationHtml({rows:[{paymentId:'P1',customerName:{},amount:'x',date:'bad',draft:{}}]},'nope')).includes('[object')===false
 && safe(()=>{const g={};Object.defineProperty(g,'rows',{get(){throw new Error('x')}});return pc.paymentConfirmationCsv(g);})==='Customer, Mohalla, Amount (PKR), Date, Method, Remaining balance (PKR), Sent at, Channel'
 && safe(()=>{const p=pay();Object.defineProperty(p,'amount',{get(){throw new Error('x')}});return pc.buildPaymentConfirmationDraft(p);})===null);
});

test('7 pc-csv-formula', () => {
  assert.ok((()=>{const list=pc.buildPaymentConfirmationList({payments:[pay({customerName:'=2+5',mohalla:'@cmd'})]});const csv=pc.paymentConfirmationCsv(list);return !csv.includes('\n=2+5')&&csv.includes("'=2+5")&&csv.includes("'@cmd");})());
});

test('9 ps-strict-cents', () => {
  assert.ok(['0xBB8','3e3',[3000],{valueOf:()=>3000}].every(a=>ps.buildPaymentSlip(slipIn({payments:[{date:'2026-12-19',amount:a,channel:'Cash'}]}))?.skippedUnusable===1)
 && ps.buildPaymentSlip(slipIn({balance:'0x1F4'}))===null
 && ps.buildPaymentSlip(slipIn({balance:'۵۰۰',payments:[{date:'2026-12-19',amount:'۳٬۰۰۰',channel:'Cash'}]}))?.subtotal===3000);
});

test('10 ps-date-canonical', () => {
  assert.ok(ps.validPaymentSlipDate('۲۰۲۶-۱۲-۱۹')==='2026-12-19'
 && ps.validPaymentSlipDate(' 2026-12-19\u200b ')==='2026-12-19'
 && ps.validPaymentSlipDate('0099-12-31')==='0099-12-31'
 && ps.validPaymentSlipDate('2026-12-19GARBAGE')===null
 && ps.validPaymentSlipDate('2026-12-19T10:00:00')==='2026-12-19');
});

test('11 ps-count-canonical', () => {
  assert.ok(ps.normalizePaymentSlipCount('۶')===6&&ps.normalizePaymentSlipCount('3')===3
 && ps.normalizePaymentSlipCount(true)===6&&ps.normalizePaymentSlipCount('1e2')===6&&ps.normalizePaymentSlipCount([3])===6);
});

test('12 ps-variant-canonical', () => {
  assert.ok(ps.normalizePaymentSlipVariant(' Urdu\u200b ')==='urdu'
 && ps.normalizePaymentSlipVariant('ＵＲＤＵ')==='urdu'&&ps.normalizePaymentSlipVariant('urdu now')==='roman');
});

test('13 ps-text-forge-id', () => {
  assert.ok(!/\u202e/.test(ps.buildPaymentSlip(slipIn({customerName:'A\nFake\u202e',payments:[{date:'2026-12-19',amount:3000,channel:'Cash\u202e'}]}))?.text||'THREW') && !/[\n\u202e]/.test(ps.buildPaymentSlip(slipIn({customerName:'A\nFake\u202e'}))?.customerName||'THREW')
 && ps.buildPaymentSlip(slipIn({customerId:7}))?.customerId==='7'
 && ps.buildPaymentSlip(slipIn({payments:[{date:'2026-12-19',amount:3000,channel:{}}]}))?.payments[0].channel==='not recorded');
});

test('14 ps-damaged', () => {
  assert.ok(safe(()=>ps.buildPaymentSlipText({variant:'roman',customerName:'A',payments:'abc',subtotal:'x',balance:{},voidedCount:0,skippedUnusable:0})).includes('NaN')===false
 && safe(()=>ps.paymentSlipHtml({payments:[{date:{},amount:'x',channel:{}}],subtotal:'x',balance:'y',liveCount:'z',voidedCount:0,skippedUnusable:0})).includes('[object')===false
 && safe(()=>ps.paymentSlipSentText([{sentAt:{}}],{sent:'Sent\n{count} {last}\u202e'})).match(/[\n\u202e]/)===null
 && safe(()=>{const g={};Object.defineProperty(g,'payments',{get(){throw new Error('x')}});return ps.buildPaymentSlipText(g);})==='');
});

test('15 ps-unsafe', () => {
  assert.ok(ps.buildPaymentSlip(slipIn({payments:[{date:'2026-12-19',amount:1e20,channel:'Cash'}]}))?.skippedUnusable===1
 && ps.buildPaymentSlip(slipIn({balance:1e20}))===null);
});

test('17 md-reference-fallback', () => {
  assert.ok(md.paymentMethodReferenceOf({transactionId:{},reference:'REF-9'})==='REF-9'
 && md.paymentMethodReferenceOf({transactionId:'',reference:'REF-9'})===''
 && md.paymentMethodReferenceOf({transactionId:12345})==='12345'
 && !/[\u202e\u200b]/.test(md.paymentMethodReferenceOf({transactionId:'REF\u202e-9\u200b'})));
});

test('18 md-sender-digits', () => {
  assert.ok(md.paymentMethodSenderDigitsOf({senderDigits:'۰۳۰۰۱۲۳۴۵۶۷'})==='4567'
 && md.paymentMethodSenderDigitsOf({senderDigits:'０３００１２３４５６７'})==='4567'
 && md.paymentMethodSenderDigitsOf({senderDigits:[1234]})===''&&md.paymentMethodSenderDigitsOf({senderDigits:true})==='');
});

test('19 md-label-forge', () => {
  assert.ok(md.paymentMethodDetailLineText({reference:'A$&B'},{reference:'Ref {reference} / {reference}'})==='Ref A$&B / A$&B'
 && !/[\n\u202e]/.test(md.paymentMethodDetailLineText({reference:'REF-9'},{reference:'Ref\n{reference}\u202e'}))
 && md.paymentMethodDetailLineText({reference:'REF-9'},{reference:{}})==='Ref REF-9');
});

test('8 pc-send-log', () => {
  const log = pc.logConfirmationSent([], { paymentId: 7, customerId: 9, sentAt: '2026-12-19T10:00', channel: 'Whats\nApp\u202e' });
  assert.equal(log[0].paymentId, '7');
  assert.equal(log[0].customerId, '9');
  assert.doesNotMatch(log[0].channel, /[\n\u202e]/);
  assert.equal(pc.confirmationSentAt(log, '7'), '2026-12-19T10:00');
  const e = {}; Object.defineProperty(e, 'paymentId', { get() { throw new Error('x'); } });
  assert.equal(pc.confirmationSentAt([e], '7'), null);
});

test('16 ps-send-log', () => {
  const log = ps.logPaymentSlipSent([], { customerId: 7, sentAt: '2026-12-19T10:00', channel: 'Whats\nApp\u202e', variant: ' Urdu ' });
  assert.equal(log[0].customerId, '7');
  assert.doesNotMatch(log[0].channel, /[\n\u202e]/);
  assert.equal(log[0].variant, 'urdu');
  assert.equal(ps.findPaymentSlipSends(log, '7').length, 1);
  const e = {}; Object.defineProperty(e, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(ps.findPaymentSlipSends([e], '7').length, 0);
});

test('20 md-getters-array', () => {
  const p = {}; Object.defineProperty(p, 'transactionId', { get() { throw new Error('x'); } });
  assert.equal(md.paymentMethodDetailOf(p), null);
  assert.equal(md.normalizePaymentMethodDetail([]), null);
  const l = {}; Object.defineProperty(l, 'reference', { get() { throw new Error('x'); } });
  assert.equal(md.paymentMethodDetailLineText({ reference: 'REF-9' }, l), 'Ref REF-9');
  assert.doesNotMatch(md.paymentMethodSenderTitleOf({ senderTitle: 'A\nB\u202e' }), /[\n\u202e]/);
});
