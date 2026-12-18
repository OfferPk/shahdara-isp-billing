// Installation signal/optical JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as onu from '../onu-signal-trend.js';
import * as sig from '../signal-history.js';
import * as ob from '../optical-budget-calc.js';
const R=(o={})=>({id:'OS-1',customer:'Fake Customer',date:'2026-12-01',dbm:-20,...o});

test('fix1 onu Urdu/Arabic digits, unicode minus and decimal separator in dBm',()=>{
  assert.equal(onu.cleanOnuDbm('−۲۲٫۵'),-22.5);
  assert.equal(onu.cleanOnuDbm('-٢٢.٥'),-22.5);
});
test('fix2 onu Urdu-digit date normalises; year 0000 refused',()=>{
  assert.equal(onu.validOnuSignalDate('۲۰۲۶-۱۲-۰۱'),'2026-12-01');
  assert.equal(onu.validOnuSignalDate('0000-01-01'),null);
});
test('fix3 onu bidi/ZWSP controls stripped from id, customer and note',()=>{
  const r=onu.normalizeOnuSignalReading(R({id:'A\u202e1',customer:'Fake\u200bName',note:'x\u202ey'}));
  assert.deepEqual([r.id,r.customer,r.note],['A1','FakeName','xy']);
});
test('fix4 onu customer fold merges Arabic yeh and double spaces',()=>{
  assert.equal(onu.onuSignalCounts([R({id:'1',customer:'علی'}),R({id:'2',customer:'علي'})]).customers,1);
  assert.equal(onu.onuSignalCounts([R({id:'1',customer:'Fake  Name'}),R({id:'2',customer:'Fake Name'})]).customers,1);
});
test('fix5 onu id duplicate/find/remove are case-insensitive',()=>{
  const list=[R({id:'A1'}),R({id:'a1',dbm:-21})];
  assert.equal(onu.normalizeOnuSignalReadingList(list).length,1);
  assert.equal(onu.findOnuSignalReading(list,'a1').dbm,-20);
  assert.equal(onu.removeOnuSignalReading(list,'A1').length,0);
});
test('fix6 onu CSV formula-injection guard and CR quoting',()=>{
  const csv=onu.onuSignalCsv([R({id:'=cmd',customer:'+Fake',note:'@x\r\ny'})]);
  assert.ok(csv.includes("'=cmd,'+Fake"));
  assert.ok(csv.includes('"\'@x\ny"'));
});
test('fix7 onu same-day trend uses natural id order R2,R3,R10',()=>{
  const t=onu.onuSignalTrend([R({id:'R10',dbm:-25}),R({id:'R2',dbm:-20}),R({id:'R3',dbm:-23})]);
  assert.deepEqual(t.readings.map(r=>r.id),['R2','R3','R10']);
  assert.equal(t.flagged,true);
});
test('fix8 onu hex/exponent dBm refused, plain decimal only',()=>{
  assert.equal(onu.cleanOnuDbm('0x5'),null);
  assert.equal(onu.cleanOnuDbm('-2e1'),null);
});
test('fix9 signal dBm: bool/array/blank/hex refused, Urdu accepted',()=>{
  assert.equal(sig.sanitizeSignalDbm(true),null);
  assert.equal(sig.sanitizeSignalDbm(['-20']),null);
  assert.equal(sig.sanitizeSignalDbm(' '),null);
  assert.equal(sig.sanitizeSignalDbm('0x5'),null);
  assert.equal(sig.sanitizeSignalDbm('−۲۲٫۵'),-22.5);
  assert.throws(()=>sig.validateSignalDbm(true),/between -60 and 10/);
});
test('fix10 signal impossible date dropped in sanitize, build falls back to PKT today',()=>{
  assert.deepEqual(sig.sanitizeSignalReadings([{id:'SR-101',date:'2026-02-30',dbm:-20}]),[]);
  const built=sig.buildSignalReading({dbm:-20,date:'2026-02-30'},[],new Date('2026-12-01T00:00:00Z'));
  assert.equal(built.date,'2026-12-01');
});
test('fix11 signal Urdu date/id and lowercase Urdu complaint ref normalise',()=>{
  const rows=sig.sanitizeSignalReadings([{id:'SR-۱۰۱',date:'۲۰۲۶-۱۲-۰۱',dbm:-20,source:'complaint-before',complaintId:'tkt-۱۰۱'}]);
  assert.deepEqual([rows[0].id,rows[0].date,rows[0].complaintId],['SR-101','2026-12-01','TKT-101']);
});
test('fix12 signal leading-zero id canonicalises and dedupes; unsafe huge id ignored',()=>{
  const rows=sig.sanitizeSignalReadings([{id:'SR-0101',date:'2026-12-01',dbm:-20},{id:'SR-101',date:'2026-12-02',dbm:-21}]);
  assert.equal(rows.length,1); assert.equal(rows[0].id,'SR-101');
  assert.equal(sig.nextSignalReadingId([{id:'SR-99999999999999999999'}]),'SR-101');
});
test('fix13 signal source case/underscore normalises and note bidi stripped',()=>{
  const rows=sig.sanitizeSignalReadings([{id:'SR-101',date:'2026-12-01',dbm:-20,source:' Complaint_Before ',complaintId:'TKT-101',note:'a\u202eb'}]);
  assert.equal(rows[0].source,'complaint-before');
  assert.equal(rows[0].complaintId,'TKT-101');
  assert.equal(rows[0].note,'ab');
});
test('fix14 signal area report excludes string-archived, cleans name, coerces customer number',()=>{
  assert.deepEqual(sig.buildAreaSignalReport({customers:[{id:1,name:'F',mohalla:'Fake',archived:'true',lastRxDbm:-20}]}),[]);
  const rep=sig.buildAreaSignalReport({customers:[
    {id:1,name:123,mohalla:'Fake',customerNumber:'۱۰',lastRxDbm:-20},
    {id:2,name:'B',mohalla:'Fake',customerNumber:'2',lastRxDbm:-20}]});
  assert.deepEqual(rep[0].withReadings.map(r=>[r.name,r.customerNumber]),[['B',2],['',10]]);
});
test('fix15 optical ratio Urdu digits and fullwidth colon normalise',()=>{
  assert.equal(ob.computeOpticalBudget({ratio:'۱:۸'}).valid,true);
  assert.equal(ob.computeOpticalBudget({ratio:'1：8'}).ratio,'1:8');
});
test('fix16 optical bool inputs refused, Urdu count/distance accepted',()=>{
  const b=ob.computeOpticalBudget({ratio:'1:8',txPowerDbm:true,spliceCount:true,couplerCount:'۲',distanceKm:'۲٫۵'});
  assert.equal(b.txPowerDbm,5); assert.equal(b.spliceLossDb,0);
  assert.equal(b.couplerLossDb,1); assert.equal(b.fiberLossDb,0.9);
});
test('fix17 optical huge inputs clamp finite, never Infinity/null figures',()=>{
  const b=ob.computeOpticalBudget({ratio:'1:8',txPowerDbm:1e308,spliceCount:1e308,distanceKm:1e308,safetyMarginDb:1e308});
  for(const k of ['txPowerDbm','spliceLossDb','fiberLossDb','safetyMarginDb','totalLossDb','expectedRxDbm']) assert.ok(Number.isFinite(b[k]),k);
});
test('fix18 optical excess: bool not comparable, Urdu digits comparable',()=>{
  assert.deepEqual(ob.evaluateExcessLoss(-10,true),{comparable:false,excessLossDb:null,flagged:false});
  assert.deepEqual(ob.evaluateExcessLoss('-۱۰','−۲۰'),{comparable:true,excessLossDb:10,flagged:true});
});
test('fix19 optical forged budget HTML never shows NaN/Infinity verdict',()=>{
  const html=ob.buildOpticalBudgetResultHtml({valid:true,expectedRxDbm:NaN,splitterLossDb:'x',spliceLossDb:0,couplerLossDb:0,fiberLossDb:0,safetyMarginDb:0,totalLossDb:Infinity},{comparable:true,excessLossDb:NaN,flagged:true},'abc');
  assert.ok(!/NaN|Infinity/.test(html));
});
test('fix20 optical recorded-port lookup matches numeric/string customer id',()=>{
  const customers=[{id:101,name:'Fake',splitterBoxId:'SPL-1',splitterPort:1,lastRxDbm:-20}];
  assert.equal(ob.recordedPortForCustomer(customers,'101')?.customerId,101);
  assert.equal(ob.recordedPortForCustomer(customers,' 101 ')?.port,1);
});
