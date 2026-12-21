// Dues price-notice/category-tag/daily-summary/payer-name re-audit:
// 20 counted fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../price-notices.js';
import * as C from '../transaction-category-tag.js';
import * as D from '../daily-entry-summary.js';
import * as Y from '../transaction-payer-name.js';
const notice=(o={})=>({id:'N-1',packageKey:'5mbps-500gb',packageLabel:'5Mbps',oldCents:200000,newCents:250000,effectiveDate:'2026-12-01',reason:'Upgrade',status:'draft',...o});
test('Y1 compound placeholder no line, pure Urdu name stays', () => assert.ok((()=>Y.normalizeTransactionPayerName('n/a - unknown')===''&&Y.normalizeTransactionPayerName('نامعلوم احمد')==='نامعلوم احمد')()));
test('Y2 placeholder paidBy hides fallback + punctuated placeholder', () => assert.ok((()=>Y.transactionPayerNameOf({paidBy:'Unknown.',paidByName:'Pattern Fake'})==='Pattern Fake'&&Y.transactionPayerNameOf({paidBy:'n/a',paidByName:'Pattern Bhai'})==='Pattern Bhai')()));
test('Y3 throwing getter fallback + compound label fallback', () => assert.ok((()=>{const p={paidByName:'Pattern Fake'};Object.defineProperty(p,'paidBy',{enumerable:true,get(){throw new Error('x')}});return Y.transactionPayerNameOf(p)==='Pattern Fake'&&Y.transactionPayerReceiptFieldHtml({paidBy:'Pattern Fake'},'n/a - unknown').includes('Paid by:')})()));
test('Y4 invisible/control marks stripped', () => assert.ok((()=>Y.normalizeTransactionPayerName('Pattern\u2060 Fake\u061c\u0007 Bhai')==='Pattern Fake Bhai')()));
