/**
 * dues-bill-reissue-format-version-reaudit-js.test.js — Dues
 * bill-reissue / bill-format-version re-audit (20 counted fixes).
 * Pattern-fake data only. Pins stay: a reissue is a copy mark,
 * never a new charge or amount; one version record per version,
 * one stamp per bill; unknown-version stamps stay flagged;
 * strict ISO validators stay strict.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../bill-reissue.js';
import * as F from '../bill-format-version.js';

const note = (o={}) => ({id:'BR-1',customer:'Pattern Fake',originalBillRef:'BILL-1',reissueDate:'2026-11-05',reason:'Lost copy',reissuedBy:'Pattern Fake Two',...o});
const ver = (o={}) => ({id:'FV-1',version:'2',dateEffective:'2026-10-01',description:'Bigger total box',...o});
const stamp = (o={}) => ({id:'BS-1',billRef:'B-101',version:'2',dateStamped:'2026-10-12',...o});
const getterRow = (base, key, fallbackKey, fallbackVal) => {
  const o = {...base};
  Object.defineProperty(o, key, {enumerable:true, get(){ throw new Error('boom'); }});
  if (fallbackKey) o[fallbackKey] = fallbackVal;
  return o;
};
const cases = [
 ['R1 compound placeholder refused, Urdu kept', () =>
   R.normalizeBillReissue(note({customer:'N/A - Pattern Fake'})) === null &&
   R.normalizeBillReissue(note({id:'unknown: BR-9'})) === null &&
   R.normalizeBillReissue(note({originalBillRef:'none / BILL-9'})) === null &&
   R.normalizeBillReissue(note({customer:'پیٹرن فیک'}))?.customer === 'پیٹرن فیک'],
 ['R2 placeholder-first fallback fields', () => {
   const c = R.normalizeBillReissue({id:'n/a', reissueId:'BR-7', customer:'unknown', customerName:'Pattern Fake',
     originalBillRef:'-', billRef:'BILL-7', reissueDate:'n/a', reissuedOn:'2026-11-07',
     reason:'n/a', note:'گم شدہ کاپی', reissuedBy:'none', by:'Pattern Fake Two'});
   return c?.id==='BR-7' && c.customer==='Pattern Fake' && c.originalBillRef==='BILL-7' &&
     c.reissueDate==='2026-11-07' && c.reason==='گم شدہ کاپی' && c.reissuedBy==='Pattern Fake Two'; }],
 ['R3 dot/slash/datetime stored date, validator strict', () =>
   R.normalizeBillReissue(note({reissueDate:'2026.11.05'}))?.reissueDate==='2026-11-05' &&
   R.normalizeBillReissue(note({reissueDate:'2026/11/06'}))?.reissueDate==='2026-11-06' &&
   R.normalizeBillReissue(note({reissueDate:'2026-11-07T10:30:00'}))?.reissueDate==='2026-11-07' &&
   R.validReissueDate('2026.11.05')===false && R.validReissueDate('2026-11-05')===true &&
   R.normalizeBillReissue(note({reissueDate:'2026.02.30'}))===null],
 ['R4 fullwidth + tatweel folding', () => {
   const c = R.normalizeBillReissue(note({id:'ＢＲ-１', originalBillRef:'ＢＩＬＬ-１２３', reason:'گمـــ شدہ'}));
   return c?.id==='BR-1' && c.originalBillRef==='BILL-123' && !c.reason.includes('ـ'); }],
 ['R5 canonical id duplicate/find/remove', () =>
   R.normalizeBillReissueList([note({id:'#BR-001'}), note({id:'br1', reason:'Other'})]).length===1 &&
   R.findBillReissue([note({id:'#BR-001'})], 'br1')?.id==='#BR-001' &&
   R.removeBillReissue([note({id:'#BR-001'})], 'BR-1').length===0],
 ['R6 throwing getter isolation', () => {
   const badField = getterRow(note({id:'BR-2'}), 'reason', 'note', 'Fallback reason');
   const badRow = getterRow(note({id:'BR-3', originalBillRef:'BILL-3'}), 'customer');
   const list = R.normalizeBillReissueList([note(), badField, badRow]);
   return list.length===2 && list[1].reason==='Fallback reason'; }],
 ['R7 archived variants retired, nahi live', () =>
   R.normalizeBillReissueList([
     note({status:'Cancelled.'}), note({id:'BR-2', status:'منسوخ', originalBillRef:'BILL-2'}),
     note({id:'BR-3', archived:'haan', originalBillRef:'BILL-3'}),
     note({id:'BR-4', archived:'nahi', originalBillRef:'BILL-4'}),
   ]).map(n=>n.id).join() === 'BR-4'],
 ['R8 placeholder reason/by emptied, Urdu kept', () => {
   const c = R.normalizeBillReissue(note({reason:'N/A', reissuedBy:'unknown -'}));
   const u = R.normalizeBillReissue(note({reason:'کاپی گم ہو گئی'}));
   return c?.reason==='' && c.reissuedBy==='' && u?.reason==='کاپی گم ہو گئی' &&
     /No reason noted/.test(R.billReissueText(c)); }],
 ['R9 canonical customer summary/filter', () =>
   R.billReissueSummaryText([note({customer:'#C-001'}), note({id:'BR-2', customer:'c1', originalBillRef:'BILL-2'})])
     === '2 bill reissues recorded for 1 customer.' &&
   R.billReissuesForCustomer([note({customer:'#C-001'})], 'c001').length===1],
 ['R10 copy text dot date/fullwidth, placeholder refused', () =>
   /Original bill: BILL-123, reissued on 2026-11-05/.test(R.reissueCopyText('ＢＩＬＬ-１２３','2026.11.05')) &&
   R.reissueCopyText('N/A - BILL-1','2026-11-05')==='' ],
 ['F1 compound placeholder refused, Urdu kept', () =>
   F.normalizeFormatVersion(ver({description:'N/A - bigger box'}))===null &&
   F.normalizeFormatVersion(ver({version:'unknown 2'}))===null &&
   F.normalizeFormatVersion(ver({id:'none: FV-9'}))===null &&
   F.normalizeFormatVersion(ver({description:'بڑا خانہ'}))?.description==='بڑا خانہ'],
 ['F2 placeholder-first fallback fields', () => {
   const v = F.normalizeFormatVersion({id:'n/a', versionId:'FV-7', version:'unknown', formatVersion:'3',
     dateEffective:'-', effectiveDate:'2026-10-02', description:'n/a', note:'نیا خانہ'});
   const s = F.normalizeBillFormatStamp({id:'n/a', stampId:'BS-7', billRef:'-', billId:'B-107',
     version:'none', formatVersion:'3', dateStamped:'n/a', stampedDate:'2026-10-13'});
   return v?.id==='FV-7' && v.version==='3' && v.dateEffective==='2026-10-02' && v.description==='نیا خانہ' &&
     s?.id==='BS-7' && s.billRef==='B-107' && s.version==='3' && s.dateStamped==='2026-10-13'; }],
 ['F3 dot/slash/datetime stored dates, validator strict', () =>
   F.normalizeFormatVersion(ver({dateEffective:'2026.10.01'}))?.dateEffective==='2026-10-01' &&
   F.normalizeBillFormatStamp(stamp({dateStamped:'2026/10/12'}))?.dateStamped==='2026-10-12' &&
   F.normalizeBillFormatStamp(stamp({dateStamped:'2026-10-13T09:00:00'}))?.dateStamped==='2026-10-13' &&
   F.validFormatDate('2026.10.01')===false && F.validFormatDate('2026-10-01')===true &&
   F.normalizeFormatVersion(ver({dateEffective:'2026.02.30'}))===null],
 ['F4 fullwidth version + tatweel description', () => {
   const v = F.normalizeFormatVersion(ver({version:'ｖ２', description:'بڑاـــ خانہ'}));
   return v?.version==='2' && !v.description.includes('ـ'); }],
 ['F5 canonical id/bill duplicate/find/remove', () =>
   F.normalizeFormatVersionList([ver({id:'#FV-001'}), ver({id:'fv1', version:'3'})]).length===1 &&
   F.removeFormatVersion([ver({id:'#FV-001'})], 'FV-1').length===0 &&
   F.normalizeBillFormatStampList([stamp({billRef:'#B-101'}), stamp({id:'BS-2', billRef:'b101', version:'3'})]).length===1 &&
   F.removeBillFormatStamp([stamp({id:'#BS-001'})], 'bs1').length===0],
 ['F6 throwing getter isolation', () => {
   const badV = getterRow(ver({id:'FV-2', version:'3'}), 'description', 'note', 'Fallback note');
   const badRow = getterRow(ver({id:'FV-3', version:'4'}), 'version');
   const vs = F.normalizeFormatVersionList([ver(), badV, badRow]);
   const badS = getterRow(stamp({id:'BS-2', billRef:'B-102'}), 'billRef', 'billId', 'B-102');
   const ss = F.normalizeBillFormatStampList([stamp(), badS]);
   return vs.length===2 && vs[1].description==='Fallback note' && ss.length===2; }],
 ['F7 archived variants retired, nahi live', () =>
   F.normalizeFormatVersionList([
     ver({status:'Cancelled.'}), ver({id:'FV-2', status:'منسوخ', version:'3'}),
     ver({id:'FV-3', archived:'haan', version:'4'}),
     ver({id:'FV-4', archived:'nahi', version:'5'}),
   ]).map(v=>v.id).join()==='FV-4' &&
   F.normalizeBillFormatStampList([stamp({archived:'جی ہاں'})]).length===0],
 ['F8 version label forms one version, hex refused', () =>
   F.normalizeFormatVersionList([ver(), ver({id:'FV-2', version:'Version 2'}),
     ver({id:'FV-3', version:'ver. 2'}), ver({id:'FV-4', version:'v2.0'})]).length===1 &&
   F.findFormatVersion([ver()], 'Version 02')?.id==='FV-1' &&
   F.normalizeFormatVersion(ver({version:'0x2'}))===null],
 ['F9 flagged matching label + dot dates', () =>
   F.flaggedBillFormatStamps([stamp({version:'Version 2', dateStamped:'2026.10.12'})],
     [ver({dateEffective:'2026/10/01'})]).length===0 &&
   F.flaggedBillFormatStamps([stamp({version:'ver. 2', dateStamped:'2026.09.01'})],
     [ver()]).length===1],
 ['F10 entry/stamp text stored forms', () =>
   F.formatVersionEntryText(ver({version:'Version 2', dateEffective:'2026.10.01'}))
     === 'Format version 2 (effective 2026-10-01): Bigger total box' &&
   /uses format version 2 \(effective 2026-10-01\)/.test(
     F.billFormatStampText(stamp({version:'ver. 2', dateStamped:'2026/10/12'}), [ver()]))],
];

for (const [name, fn] of cases) {
  test(name, () => assert.equal(fn(), true));
}
