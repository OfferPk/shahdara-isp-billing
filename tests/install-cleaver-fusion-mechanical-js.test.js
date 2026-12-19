import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCleaverPositionDynamics, calculateCleaverAuditMetrics, exportCleaverAuditsCsv, loadCleaverAuditLog, saveCleaverAuditLog } from '../nav-fiber-cleaver.js';
import { calculateEstimatedSpliceLoss, evaluateSpliceQuality, recordSpliceAudit, getSpliceAuditStore, saveSpliceAuditStore, generateSpliceWhatsAppReport, FUSION_SPLICE_STORAGE_KEY } from '../nav-fusion-splice.js';
import { calculateMechanicalSpliceMetrics, loadMechanicalSpliceAuditLog, saveMechanicalSpliceAuditLog, generateMechanicalSpliceCsv, formatMechanicalSpliceWhatsAppText, MECHANICAL_SPLICE_STORAGE_KEY } from '../nav-mechanical-splice.js';
const mem=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),m};};

test('1 cleaver blank angle is not fake 0 pristine; Urdu digits parse',()=>{
  assert.equal(calculateCleaverPositionDynamics({measuredCleaveAngle:''}).measuredCleaveAngle,0.4);
  assert.equal(calculateCleaverPositionDynamics({measuredCleaveAngle:'  '}).measuredCleaveAngle,0.4);
  assert.equal(calculateCleaverPositionDynamics({measuredCleaveAngle:'۰٫۳'}).measuredCleaveAngle,0.3);
});
test('2 cleaver fractional position/height/cleaves become integers, dial current exists',()=>{
  const r=calculateCleaverPositionDynamics({currentPosition:2.6,currentHeight:1.6,positionCleaves:10.6,measuredCleaveAngle:0.3});
  assert.equal(r.currentPosition,3);assert.equal(r.currentHeight,2);assert.equal(r.positionCleaves,11);
  assert.equal(r.dialPositions.filter(d=>d.isCurrent).length,1);assert.equal(r.nextPosition,4);
});
test('3 cleaver explicit total respected, Infinity total finite estimate',()=>{
  assert.equal(calculateCleaverPositionDynamics({currentPosition:5,positionCleaves:100,totalCleaves:300}).totalCleaves,300);
  const r=calculateCleaverPositionDynamics({currentPosition:2,positionCleaves:100,totalCleaves:Infinity});
  assert.ok(Number.isFinite(r.totalCleaves));assert.ok(!r.recommendation.includes('Infinity'));
});
test('4 cleaver invalid defect derives from angle; negative angle invalid not pristine',()=>{
  assert.equal(calculateCleaverPositionDynamics({measuredCleaveAngle:1.4,observedDefect:'BOGUS'}).observedDefectKey,'HACKLE_CHIP');
  assert.equal(calculateCleaverPositionDynamics({measuredCleaveAngle:-2}).measuredCleaveAngle,0.4);
});
test('5 cleaver audit text whitespace/bidi cleaned with fallback',()=>{
  const r=calculateCleaverAuditMetrics({},{technicianName:'  \u202eFake Tech\u200b ',cleaverSerial:'   ',targetArea:'\u200b',targetSubscriber:'  Area A '});
  assert.equal(r.technicianName,'Fake Tech');assert.equal(r.cleaverSerial,'FJK-CT50-PK-8841');
  assert.equal(r.targetArea,'Shahdara Town');assert.equal(r.targetSubscriber,'Area A');
});
test('6 cleaver CSV escapes quotes, formula guard, non-string no crash',()=>{
  const csv=exportCleaverAuditsCsv([{timestamp:'2026-01-01"x',modelName:123,technicianName:'=cmd',observedDefectName:'a"b',cleaveQuality:'=x'}]);
  assert.ok(csv.includes('2026-01-01""x'));assert.ok(csv.includes('"123"'));assert.ok(csv.includes('"\'=cmd"'));assert.ok(csv.includes('a""b'));
});
test('7 cleaver log filters junk and save null does not prepend',()=>{
  const s=mem();globalThis.localStorage=s;
  s.setItem('k',JSON.stringify([null,'x',{id:1},42]));
  assert.deepEqual(loadCleaverAuditLog('k'),[{id:1}]);
  assert.deepEqual(saveCleaverAuditLog(null,'k'),[{id:1}]);
  delete globalThis.localStorage;
});
test('8 fusion estimated blank/invalid/negative not ideal zero; Urdu digits parse',()=>{
  const ideal=calculateEstimatedSpliceLoss({leftCleaveDeg:0,rightCleaveDeg:0,coreOffsetUm:0});
  assert.ok(calculateEstimatedSpliceLoss({leftCleaveDeg:'',rightCleaveDeg:'x',coreOffsetUm:-1})>ideal);
  assert.equal(calculateEstimatedSpliceLoss({leftCleaveDeg:'۰',rightCleaveDeg:'۰',coreOffsetUm:'۰'}),ideal);
});
test('9 fusion evaluate invalid/blank/negative loss never passes excellent',()=>{
  for(const v of ['', 'x', -0.5, NaN, null]){const r=evaluateSpliceQuality(v,0.4,0.5,true,'CURED_SOLID');assert.equal(r.overallPass,false,String(v));assert.equal(r.grade.id,'RE_SPLICE');}
});
test('10 fusion evaluate invalid cleave warns instead of silent zero',()=>{
  const r=evaluateSpliceQuality(0.02,'x','',true,'CURED_SOLID');
  assert.ok(r.warnings.some(w=>/invalid/i.test(w)));
});
test('11 fusion record preserves measured zeros, tray clamped integer',()=>{
  const s=mem();const r=recordSpliceAudit({trayNumber:-2.6,leftCleaveDeg:0,rightCleaveDeg:0,coreOffsetUm:0,spliceLossDb:0,proofTestPassed:true},s);
  assert.equal(r.leftCleaveDeg,0);assert.equal(r.coreOffsetUm,0);assert.equal(r.spliceLossDb,0);assert.equal(r.trayNumber,1);
});
test('12 fusion record null entry no crash, notes bidi stripped',()=>{
  const s=mem();assert.ok(recordSpliceAudit(null,s).id.startsWith('splice-'));
  const r=recordSpliceAudit({proofTestPassed:true,linemanNotes:' \u202enote\u200b '},s);
  assert.equal(r.linemanNotes,'note');
});
test('13 fusion store non-array save safe, load filters junk',()=>{
  const s=mem();assert.equal(saveSpliceAuditStore('nope',s),false);
  s.setItem(FUSION_SPLICE_STORAGE_KEY,JSON.stringify([null,{id:2},'x']));
  assert.deepEqual(getSpliceAuditStore(s),[{id:2}]);
});
test('14 fusion WhatsApp preserves zero loss, invalid timestamp no crash',()=>{
  const t=generateSpliceWhatsAppReport({spliceLossDb:0,leftCleaveDeg:0,rightCleaveDeg:0,coreOffsetUm:0,timestamp:'bogus',trayNumber:0});
  assert.ok(t.includes('0.000 dB'));assert.ok(!t.includes('Invalid'));
});
test('15 mechanical measured zeros preserved: 0N tensile fails',()=>{
  const r=calculateMechanicalSpliceMetrics({fiber1CleaveAngleDeg:0,fiber2CleaveAngleDeg:0,buttGapMicrons:0,tensilePullN:0});
  assert.equal(r.fiber1CleaveAngle,0);assert.equal(r.buttGapMicrons,0);assert.equal(r.tensilePullN,0);assert.equal(r.isTensilePass,false);assert.equal(r.isOverallPass,false);
});
test('16 mechanical negative gap/cleave invalid defaults, Urdu digits parse',()=>{
  const r=calculateMechanicalSpliceMetrics({fiber1CleaveAngleDeg:-5,buttGapMicrons:-100,tensilePullN:'۸٫۵'});
  assert.equal(r.fiber1CleaveAngle,0.6);assert.equal(r.buttGapMicrons,4);assert.equal(r.tensilePullN,8.5);
});
test('17 mechanical trailing-junk numeric strings invalid, blank defaults',()=>{
  const r=calculateMechanicalSpliceMetrics({fiber1CleaveAngleDeg:'9abc',fiber2CleaveAngleDeg:'',wavelengthNm:'1550x'});
  assert.equal(r.fiber1CleaveAngle,0.6);assert.equal(r.fiber2CleaveAngle,0.8);assert.equal(r.wavelengthNm,1310);
});
test('18 mechanical log non-array load empty, non-array save safe',()=>{
  const s=mem();s.setItem(MECHANICAL_SPLICE_STORAGE_KEY,JSON.stringify({a:1}));
  assert.deepEqual(loadMechanicalSpliceAuditLog(s),[]);
  saveMechanicalSpliceAuditLog('nope',s);
  s.setItem(MECHANICAL_SPLICE_STORAGE_KEY,JSON.stringify([null,{id:1}]));
  assert.deepEqual(loadMechanicalSpliceAuditLog(s),[{id:1}]);
});
test('19 mechanical CSV missing metrics, quotes and formula escaped',()=>{
  const csv=generateMechanicalSpliceCsv([{id:'=x',date:'2026"01',area:'A"B',technician:'=cmd',notes:'n"q'},null]);
  assert.ok(csv.includes('A""B'));assert.ok(csv.includes('"\'=cmd"'));assert.ok(csv.split('\r\n').length>=2);
});
test('20 mechanical WhatsApp missing record/metrics no crash, bidi stripped',()=>{
  assert.ok(formatMechanicalSpliceWhatsAppText(null).includes('MECHANICAL SPLICE'));
  const metrics=calculateMechanicalSpliceMetrics();
  const t=formatMechanicalSpliceWhatsAppText({id:'M1',technician:'\u202eTech\u200b',area:'Area',metrics});
  assert.ok(t.includes('Tech'));assert.ok(!t.includes('\u202e'));
});
