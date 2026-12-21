// Dues price-notice/category-tag/daily-summary/payer-name re-audit:
// 20 counted fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../price-notices.js';
import * as C from '../transaction-category-tag.js';
import * as D from '../daily-entry-summary.js';
import * as Y from '../transaction-payer-name.js';
const notice=(o={})=>({id:'N-1',packageKey:'5mbps-500gb',packageLabel:'5Mbps',oldCents:200000,newCents:250000,effectiveDate:'2026-12-01',reason:'Upgrade',status:'draft',...o});
test('P1 placeholder packageKey/date hide fallback', () => assert.ok((()=>{const n=P.normalizePriceNotice(notice({packageKey:'n/a',packageId:'3mbps',effectiveDate:'unknown',date:'2026-12-05'}));return n&&n.packageKey==='3mbps'&&n.effectiveDate==='2026-12-05'})()));
test('P2 money separate + currency/plus', () => assert.ok((()=>{const n=P.normalizePriceNotice(notice({oldCents:undefined,newCents:undefined,oldAmount:'n/a',oldPrice:'Rs. 2,000',newAmount:'+2,500'}));return n&&n.oldCents===200000&&n.newCents===250000})()));
test('P3 dot/slash/datetime date', () => assert.ok((()=>P.validNoticeDate('2026.12.01')==='2026-12-01'&&P.validNoticeDate('2026/12/01')==='2026-12-01'&&P.validNoticeDate('2026-12-01T09:30:00')==='2026-12-01'&&P.validNoticeDate('2026.02.30')===null)()));
test('P4 status punctuated + state fallback + filter', () => assert.ok((()=>P.normalizePriceNotice(notice({status:'Sent.'})).status==='sent'&&P.normalizePriceNotice(notice({status:'n/a',state:'sent'})).status==='sent'&&P.filterPriceNotices([notice({status:'sent'})],{status:'sent.'}).length===1)()));
test('P5 compound placeholder reason/label, Urdu label stays', () => assert.ok((()=>P.normalizePriceNotice(notice({reason:'n/a - unknown'}))===null&&P.normalizePriceNotice(notice({packageLabel:'unknown / n/a',label:'نامعلوم پیکج'})).packageLabel==='نامعلوم پیکج')()));
test('P6 send channel punctuated, placeholder id/sentBy fallback, dot date', () => assert.ok((()=>{const s=P.normalizePriceNoticeSend({noticeId:'n/a',id:'N-9',date:'2026.12.02',channel:'WhatsApp.',sentBy:'unknown',by:'Pattern Fake'});return s&&s.noticeId==='N-9'&&s.date==='2026-12-02'&&s.channel==='whatsapp'&&s.sentBy==='Pattern Fake'})()));
