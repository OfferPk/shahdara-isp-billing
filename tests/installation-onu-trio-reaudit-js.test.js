// Installation ONU trio re-audit JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as onu from '../onu-signal-trend.js';
import * as sig from '../signal-history.js';
import * as ob from '../optical-budget-calc.js';
const R=(o={})=>({id:'OS-1',customer:'Fake Customer',date:'2026-12-01',dbm:-20,...o});

test('fix1 onu placeholder id/customer refused, placeholder note cleared, real name kept',()=>{
  assert.equal(onu.normalizeOnuSignalReading(R({customer:'N/A'})),null);
  assert.equal(onu.normalizeOnuSignalReading(R({id:'-'})),null);
  assert.equal(onu.normalizeOnuSignalReading(R({note:'unknown.'})).note,'');
  assert.equal(onu.normalizeOnuSignalReading(R({customer:'Fake Unknown'})).customer,'Fake Unknown');
});
test('fix2 slash YYYY/MM/DD dates canonical in onu and signal, dot DMY refused',()=>{
  assert.equal(onu.validOnuSignalDate('2026/12/01'),'2026-12-01');
  assert.equal(onu.validOnuSignalDate('01.12.2026'),null);
  assert.equal(sig.sanitizeSignalReadings([{id:'SR-101',date:'2026/12/01',dbm:-20}])[0].date,'2026-12-01');
});
test('fix3 throwing getter drops that row/input only in all three modules',()=>{
  const bad={};Object.defineProperty(bad,'id',{get(){throw new Error('x')}});
  const bad2={};Object.defineProperty(bad2,'id',{get(){throw new Error('x')}});
  const inp={ratio:'1:8'};Object.defineProperty(inp,'txPowerDbm',{get(){throw new Error('x')}});
  assert.equal(onu.normalizeOnuSignalReadingList([bad,R()]).length,1);
  assert.equal(sig.sanitizeSignalReadings([bad2,{id:'SR-101',date:'2026-12-01',dbm:-20}]).length,1);
  assert.equal(ob.computeOpticalBudget(inp).valid,true);
});
test('fix4 onu deleted/archived/status gone variants excluded, deleted false kept',()=>{
  const rows=onu.normalizeOnuSignalReadingList([R({id:'A1',deleted:true}),R({id:'A2',archived:'yes'}),R({id:'A3',status:'cancelled.'}),R({id:'A4',deleted:'false'})]);
  assert.deepEqual(rows.map(r=>r.id),['A4']);
});
test('fix5 tatweel id matches as one, first display shape kept',()=>{
  const list=onu.normalizeOnuSignalReadingList([R(),R({id:'OS\u0640-1',dbm:-21})]);
  assert.equal(list.length,1);assert.equal(list[0].id,'OS-1');
  assert.equal(onu.findOnuSignalReading([R()],'OS\u0640-1').dbm,-20);
});
test('fix6 dBm rounding edge at range boundary accepted, beyond refused',()=>{
  assert.equal(onu.cleanOnuDbm(10.04),10);
  assert.equal(onu.cleanOnuDbm(-60.04),-60);
  assert.equal(onu.cleanOnuDbm(10.06),null);
  assert.equal(sig.sanitizeSignalDbm(-60.04),-60);
  assert.equal(sig.validateSignalDbm(10.04),10);
});
test('fix7 mixed-customer readings never flag a trend',()=>{
  const t=onu.onuSignalTrend([R({id:'A1',dbm:-20}),R({id:'A2',customer:'Other Fake',date:'2026-12-02',dbm:-23}),R({id:'A3',date:'2026-12-03',dbm:-26})]);
  assert.equal(t.flagged,false);
});
test('fix8 note capped at 200 surrogate-safe in onu and signal',()=>{
  const note='a'.repeat(199)+'\u{1F600}xyz';
  assert.equal(onu.normalizeOnuSignalReading(R({note})).note.length,199);
  assert.equal(sig.sanitizeSignalReadings([{id:'SR-101',date:'2026-12-01',dbm:-20,note}])[0].note.length,199);
});
test('fix9 splitter ratio slash/x/multiply/leading-zero shapes canonicalise',()=>{
  for(const r of ['1/8','1x8','1\u00D78','01:08']) assert.equal(ob.computeOpticalBudget({ratio:r}).ratio,'1:8',r);
});
test('fix10 invisible/tatweel characters inside ratio are ignored',()=>{
  assert.equal(ob.computeOpticalBudget({ratio:'1\u200B:\u06408'}).ratio,'1:8');
});
test('fix11 comma decimal distance reads true, grouped thousands refused',()=>{
  assert.equal(ob.computeOpticalBudget({ratio:'1:8',distanceKm:'2,5'}).fiberLossDb,0.9);
  assert.equal(ob.computeOpticalBudget({ratio:'1:8',distanceKm:'1,000'}).fiberLossDb,0);
});
test('fix12 placeholder TX is unknown-tx, missing TX still labelled default',()=>{
  const b=ob.computeOpticalBudget({ratio:'1:8',txPowerDbm:'N/A'});
  assert.equal(b.valid,false);assert.equal(b.reason,'unknown-tx');
  assert.equal(ob.computeOpticalBudget({ratio:'1:8'}).txPowerDbm,5);
});
test('fix13 excess loss refuses out-of-range expected/measured readings',()=>{
  assert.equal(ob.evaluateExcessLoss(-10,-999).comparable,false);
  assert.equal(ob.evaluateExcessLoss(999,-20).comparable,false);
  assert.equal(ob.evaluateExcessLoss(-10,-20).flagged,true);
});
test('fix14 recorded port lookup matches leading-zero/invisible id, display id kept',()=>{
  const customers=[{id:101,name:'Fake',splitterBoxId:'SPL-1',splitterPort:1,lastRxDbm:-20}];
  assert.equal(ob.recordedPortForCustomer(customers,'0101').customerId,101);
  assert.equal(ob.recordedPortForCustomer(customers,'10\u200B1').port,1);
});
test('fix15 forged negative-loss budget HTML is refused',()=>{
  const html=ob.buildOpticalBudgetResultHtml({valid:true,expectedRxDbm:-5,splitterLossDb:-10.5,spliceLossDb:0,couplerLossDb:0,fiberLossDb:0,safetyMarginDb:0,totalLossDb:-10.5},null,null);
  assert.ok(!html.includes('-10.5'));
  assert.ok(!html.includes('optical-budget-rows'));
});
test('fix16 signal source synonyms keep complaint ref and install source',()=>{
  const a=sig.sanitizeSignalReadings([{id:'SR-101',date:'2026-12-01',dbm:-20,source:'before-complaint',complaintId:'TKT-101'}])[0];
  assert.equal(a.source,'complaint-before');assert.equal(a.complaintId,'TKT-101');
  assert.equal(sig.sanitizeSignalReadings([{id:'SR-102',date:'2026-12-01',dbm:-20,source:'install.'}])[0].source,'install');
});
test('fix17 zero complaint ref is cleared',()=>{
  assert.equal(sig.sanitizeSignalReadings([{id:'SR-101',date:'2026-12-01',dbm:-20,source:'complaint-after',complaintId:'TKT-000'}])[0].complaintId,'');
});
test('fix18 future-dated new reading clamps to PKT today',()=>{
  assert.equal(sig.buildSignalReading({dbm:-20,date:'2099-01-01'},[],new Date('2026-12-01T00:00:00Z')).date,'2026-12-01');
});
