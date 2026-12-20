import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../splice-loss.js';
import * as R from '../splice-repair.js';
import * as C from '../fiber-splice-closure.js';

const loss = (o={}) => ({id:'SL-1',jointRef:'JNT-A',date:'2026-03-02',loss:'0.25 dB',...o});
const rep = (o={}) => ({id:'SPL-1',segment:'Seg A',joint:'Pole 1',date:'2026-11-01',repairType:'re-splice',ticket:'T-1',...o});

test('1 placeholder loss', () => {
   assert.equal(L.recordSpliceLoss([], loss({jointRef:'N/A'})), null);
   assert.equal(L.recordSpliceLoss([], loss({id:'unknown'})), null);
   assert.equal(L.recordSpliceLoss([], loss({loss:'TBD'})), null);
   const r = L.recordSpliceLoss([], loss({instrument:'unknown', technician:'-' }))[0];
   assert.equal(r.instrument,''); assert.equal(r.technician,'');
 });
test('2 fullwidth loss date', () => {
   assert.equal(L.validSpliceLossDate('２０２６-０３-０２'), true);
   assert.equal(L.recordSpliceLoss([], loss({date:'２０２６-０３-０２'}))[0].date,'2026-03-02');
 });
test('3 NFC/control loss', () => {
   const r = L.recordSpliceLoss([], loss({jointRef:'Cafe\u0301\u0007 JNT'}))[0];
   assert.equal(r.jointRef,'Café JNT');
   assert.equal(L.spliceLossForJoint([r],'Café JNT').length,1);
 });
test('4 leading-zero loss id', () => {
   assert.equal(L.normalizeSpliceLossList([loss({id:'01'}),loss({id:'1',date:'2026-03-03'})]).length,1);
   assert.equal(L.findSpliceLoss([loss({id:'01'})],'1').id,'1');
   assert.equal(L.recordSpliceLoss([],loss({id:0}))[0].id,'0');
   assert.equal(L.recordSpliceLoss([],loss({id:1.5})),null);
   assert.equal(L.recordSpliceLoss([],loss({id:'99999999999999999999'})),null);
 });
test('5 archived spellings loss', () => {
   assert.equal(L.normalizeSpliceLossList([loss({archived:'true'})]).length,0);
   assert.equal(L.normalizeSpliceLossList([loss({deleted:1})]).length,0);
   assert.equal(L.normalizeSpliceLossList([loss({isDeleted:'yes'})]).length,0);
   assert.equal(L.normalizeSpliceLossList([loss({archived:'false'})]).length,1);
   assert.equal(L.normalizeSpliceLossList([loss({deleted:0})]).length,1);
 });
test('6 punctuated gone status loss', () => {
   assert.equal(L.normalizeSpliceLossList([loss({status:'deleted.'})]).length,0);
   assert.equal(L.normalizeSpliceLossList([loss({status:'Archived!'})]).length,0);
   assert.equal(L.normalizeSpliceLossList([loss({status:'not deleted'})]).length,1);
 });
test('7 natural loss sort', () => {
   assert.deepEqual(L.spliceLossJoints([loss({id:'SL-10',jointRef:'JNT-10'}),loss({id:'SL-2',jointRef:'JNT-2'})]),['JNT-2','JNT-10']);
   const rows=L.spliceLossSorted([loss({id:'SL-10'}),loss({id:'SL-2'})]);
   assert.deepEqual(rows.map(r=>r.id),['SL-2','SL-10']);
 });
test('8 placeholder repair', () => {
   assert.equal(R.normalizeSpliceRepairRecord(rep({segment:'unknown'})),null);
   assert.equal(R.normalizeSpliceRepairRecord(rep({joint:'N/A'})),null);
   assert.equal(R.normalizeSpliceRepairRecord(rep({id:'TBD'})),null);
   assert.equal(R.normalizeSpliceRepairRecord(rep({ticket:'unknown'})).ticket,'');
 });
test('9 fullwidth repair date', () => {
   assert.equal(R.validSpliceRepairDate('２０２６-１１-０１'),'2026-11-01');
 });
test('10 NFC/control repair', () => {
   const r=R.normalizeSpliceRepairRecord(rep({segment:'Cafe\u0301 Seg',joint:'Pole\u0007 1'}));
   assert.equal(r.segment,'Café Seg'); assert.equal(r.joint,'Pole 1');
   assert.equal(R.jointRepeatCount([r],'Café Seg','Pole 1'),1);
 });
test('11 leading-zero repair id', () => {
   assert.equal(R.normalizeSpliceRepairList([rep({id:'01'}),rep({id:'1',date:'2026-11-02'})]).length,1);
   assert.equal(R.findSpliceRepairRecord([rep({id:'01'})],'1').id,'1');
   assert.equal(R.normalizeSpliceRepairRecord(rep({id:0})).id,'0');
   assert.equal(R.normalizeSpliceRepairRecord(rep({id:1.5})),null);
   assert.equal(R.normalizeSpliceRepairRecord(rep({id:'99999999999999999999'})),null);
 });
test('12 archived spellings repair', () => {
   assert.equal(R.normalizeSpliceRepairList([rep({archived:'true'})]).length,0);
   assert.equal(R.normalizeSpliceRepairList([rep({deleted:'on'})]).length,0);
   assert.equal(R.normalizeSpliceRepairList([rep({archived:'false'})]).length,1);
   assert.equal(R.jointRepeatCount([rep({deleted:1})],'Seg A','Pole 1'),0);
 });
test('13 punctuated repair type', () => {
   assert.equal(R.normalizeSpliceRepairRecord(rep({repairType:'re-splice!'})).repairType,'re-splice');
   assert.equal(R.normalizeSpliceRepairRecord(rep({repairType:'Closure Replaced.'})).repairType,'closure-replaced');
   assert.equal(R.normalizeSpliceRepairRecord(rep({repairType:'not re-splice'})).repairType,'other');
 });
test('14 natural repair sort', () => {
   const rows=R.jointsForSegment([rep({id:'SPL-10',joint:'Pole 10'}),rep({id:'SPL-2',joint:'Pole 2'})],'Seg A');
   assert.deepEqual(rows.map(r=>r.joint),['Pole 2','Pole 10']);
   const same=R.repairsForJoint([rep({id:'SPL-10'}),rep({id:'SPL-2'})],'Seg A','Pole 1');
   assert.deepEqual(same.map(r=>r.id),['SPL-2','SPL-10']);
 });
test('15 placeholder closure', () => {
   const [c]=C.sanitizeSpliceClosures([{closureId:'JC-01',name:'unknown',landmark:'N/A',cores:[{core:1,targetType:'splitter',targetRef:'TBD'}]}]);
   assert.equal(c.name,''); assert.equal(c.landmark,''); assert.equal(c.cores[0].targetRef,'');
   assert.equal(C.closureDisplayName(c),'JC-01');
 });
test('16 fullwidth closure id/core', () => {
   const [c]=C.sanitizeSpliceClosures([{closureId:'JC-０１',cores:[{core:'０３',targetType:'pon',targetRef:'PON 1'}]}]);
   assert.equal(c.closureId,'JC-01'); assert.equal(c.cores[2].targetType,'pon');
   assert.equal(C.tiaCore('０３').core,3);
   assert.equal(C.formatClosureId('０３'),'JC-03');
 });
test('17 NFC/control closure', () => {
   const [c]=C.sanitizeSpliceClosures([{closureId:'JC-01',name:'Cafe\u0301 Box',landmark:'Pole\u0007 1',cores:[{core:1,targetType:'splitter',targetRef:'Cafe\u0301-DB'}]}]);
   assert.equal(c.name,'Café Box'); assert.equal(c.landmark,'Pole 1'); assert.equal(c.cores[0].targetRef,'Café-DB');
 });
test('18 archived closure excluded', () => {
   assert.equal(C.sanitizeSpliceClosures([{closureId:'JC-01',archived:'true'}]).length,0);
   assert.equal(C.sanitizeSpliceClosures([{closureId:'JC-01',deleted:1}]).length,0);
   assert.equal(C.sanitizeSpliceClosures([{closureId:'JC-01',archived:'false'}]).length,1);
   assert.equal(C.sanitizeSpliceClosures([{closureId:'JC-01',status:'deleted.'}]).length,0);
 });
test('19 punctuated target type', () => {
   const [c]=C.sanitizeSpliceClosures([{closureId:'JC-01',cores:[{core:1,targetType:'splitter!',targetRef:'DB-01'},{core:2,targetType:'Media Converter.',targetRef:'MC-1'},{core:3,targetType:'not splitter',targetRef:'DB-02'}]}]);
   assert.equal(c.cores[0].targetType,'splitter');
   assert.equal(c.cores[1].targetType,'media-converter');
   assert.equal(c.cores[2].targetType,'spare'); assert.equal(c.cores[2].targetRef,'');
   const a=C.assignCore([c],'JC-01',4,'PON!','PON 1');
   assert.equal(a[0].cores[3].targetType,'pon');
 });
test('20 impossible stamp closure', () => {
   const [c]=C.sanitizeSpliceClosures([{closureId:'JC-01',createdAt:'2026-02-30T10:00:00Z',updatedAt:'2026-11-01T99:99:00Z'}]);
   assert.equal(c.createdAt,''); assert.equal(c.updatedAt,'');
   const [d]=C.sanitizeSpliceClosures([{closureId:'JC-01',createdAt:'2026-02-28',updatedAt:'2024-02-29T23:59:59Z'}]);
   assert.equal(d.createdAt,'2026-02-28'); assert.equal(d.updatedAt,'2024-02-29T23:59:59Z');
 });
