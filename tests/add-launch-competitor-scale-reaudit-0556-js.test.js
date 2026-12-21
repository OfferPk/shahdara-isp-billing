// Slot4 Add re-audit 0556 pins: launch-checklist + competitor-price +
// scale-readiness-checklist (pattern-fake data only, old ids never rewritten).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../launch-checklist.js';
import * as C from '../competitor-price.js';
import * as S from '../scale-readiness-checklist.js';
const launch = (o={}) => ({ id:'LC-1', mohalla:'Fake Mohalla', approvedDate:'2026-11-01',
  steps:[{step:'First connections',owner:'Fake Owner',doneDate:'2026-11-05'},{step:'Collector route',owner:'Fake Owner',doneDate:''}], ...o });
const note = (o={}) => ({ id:'CPN-1', competitor:'FakeNet', package:'10 Mbps', price:1800,
  dateSeen:'2026-11-02', source:'Poster', recordedBy:'Fake Person', ...o });
const scale = (o={}) => ({ id:'SCL-1', reviewDate:'2026-11-06', reviewer:'Fake Reviewer',
  items:S.SCALE_READINESS_CHECKLIST_AREAS.map(a=>({area:a.key,status:'ready',note:''})), ...o });
const evil = (key) => { const b={}; Object.defineProperty(b,key,{get(){throw new Error('x')}}); return b; };
const checks = [
 ['L1 punct/fullwidth placeholder', () => L.recordLaunchChecklist([],launch({mohalla:'(none)'})).length===0
   && L.recordLaunchChecklist([],launch({steps:[{step:'N/A.',owner:'Fake',doneDate:''}]})).length===0
   && L.recordLaunchChecklist([],launch({steps:[{step:'A step',owner:'ｕｎｋｎｏｗｎ',doneDate:''}]})).length===0
   && L.completeLaunchChecklist(L.recordLaunchChecklist([],launch()),'LC-1','(tbd)')[0].complete===false],
 ['L2 slash/dot dates, strict validator unchanged', () => { const r=L.recordLaunchChecklist([],launch({approvedDate:'2026/11/01',
     steps:[{step:'First connections',owner:'Fake Owner',doneDate:'2026.11.05'}],
     followups:[{date:'2026/11/08',note:'Walk done'}]}));
   return r.length===1 && r[0].approvedDate==='2026-11-01' && r[0].steps[0].doneDate==='2026-11-05'
     && r[0].followups[0].date==='2026-11-08' && L.validLaunchChecklistDate('2026/11/01')===false; }],
 ['L3 control chars stripped', () => { const r=L.recordLaunchChecklist([],launch({mohalla:'Fake\u0007 Mohalla',
     steps:[{step:'First\u0000 connections',owner:'Fake\u001f Owner',doneDate:''}]}));
   return r[0].mohalla==='Fake Mohalla' && r[0].steps[0].step==='First connections' && r[0].steps[0].owner==='Fake Owner'; }],
 ['L4 deleted/archived dropped', () => L.normalizeLaunchChecklistList([
   launch({id:'LC-1',mohalla:'Fake One',deleted:true}), launch({id:'LC-2',mohalla:'Fake Two',archived:'true'}),
   launch({id:'LC-3',mohalla:'Fake Three',status:'archived'}), launch({id:'LC-4',mohalla:'Fake Four'})]).length===1],
 ['L5 canonical duplicate id/mohalla, first id kept', () => { const r=L.normalizeLaunchChecklistList([
     launch(), launch({id:'lc-01',mohalla:'Other Fake'}), launch({id:'LC-2',mohalla:'Fake  Mohalla'})]);
   return r.length===1 && r[0].id==='LC-1'; }],
 ['L6 throwing getter single paths', () => L.recordLaunchChecklist([],evil('id')).length===0
   && L.launchChecklistText(evil('id'))==='No launch checklist recorded.'
   && L.recordLaunchChecklist([],launch({steps:[evil('step')]})).length===0],
 ['L7 csv pipe/percent', () => { const csv=L.launchChecklistCsv([launch({mohalla:'|Fake Mohalla',
     steps:[{step:'%Fake step',owner:'Fake Owner',doneDate:''}]})]);
   return csv.includes("'|Fake Mohalla") && csv.includes("'%Fake step"); }],
 ['C8 punct/fullwidth placeholder', () => ['competitor','package','source','recordedBy'].every(k=>
   C.normalizeCompetitorPriceNote(note({[k]:k==='package'?'N/A.':k==='source'?'ｎｏｎｅ':'(unknown)'}))===null)],
 ['C9 slash/dot date, strict validator unchanged', () => { const a=C.normalizeCompetitorPriceNote(note({dateSeen:'2026/11/02'}));
   const b=C.normalizeCompetitorPriceNote(note({dateSeen:'2026.11.02'}));
   return a.dateSeen==='2026-11-02' && b.dateSeen==='2026-11-02' && C.validCompetitorPriceDay('2026/11/02')===false; }],
 ['C10 control chars stripped', () => { const r=C.normalizeCompetitorPriceNote(note({competitor:'Fake\u0007Net',source:'Pos\u0000ter'}));
   return r.competitor==='FakeNet' && r.source==='Poster'; }],
 ['C11 deleted/archived + getter single', () => C.normalizeCompetitorPriceNote(note({deleted:true}))===null
   && C.normalizeCompetitorPriceNote(note({archived:'true'}))===null
   && C.normalizeCompetitorPriceNote(note({status:'deleted'}))===null
   && C.recordCompetitorPriceNote([],evil('id')).length===0
   && C.competitorPriceNoteEntryText(evil('id'))==='No competitor price note recorded.'],
 ['C12 canonical duplicate id, first kept', () => { const r=C.normalizeCompetitorPriceNoteList([note(),note({id:'cpn-01',competitor:'OtherFake'})]);
   return r.length===1 && r[0].id==='CPN-1' && r[0].competitor==='FakeNet'; }],
 ['C13 comma price + sighting spacing dedupe', () => C.normalizeCompetitorPriceNote(note({price:'1,800'})).price===1800
   && C.normalizeCompetitorPriceNote(note({price:'18,00'}))===null
   && C.normalizeCompetitorPriceNoteList([
     note({competitor:'Fake Net',package:'10 Mbps'}),
     note({id:'CPN-2',competitor:'Fake  Net',package:'10  Mbps',price:'1,800'})]).length===1],
 ['C14 csv pipe/percent', () => { const csv=C.competitorPriceNoteCsv([note({competitor:'|FakeNet',source:'%Poster'})]);
   return csv.includes("'|FakeNet") && csv.includes("'%Poster"); }],
 ['S15 punct/fullwidth placeholder', () => { const items=scale().items;
     items[0]={area:'portsFree',status:'gap',note:'N/A.'};
   return S.normalizeScaleReadinessChecklist(scale({reviewer:'(unknown)'}))===null
     && S.normalizeScaleReadinessChecklist(scale({items}))===null
     && S.normalizeScaleReadinessChecklist(scale({reviewer:'ｎｏｎｅ'}))===null; }],
 ['S16 slash/dot review date, strict validator unchanged', () => { const a=S.normalizeScaleReadinessChecklist(scale({reviewDate:'2026/11/06'}));
   const b=S.normalizeScaleReadinessChecklist(scale({reviewDate:'2026.11.06'}));
   return a.reviewDate==='2026-11-06' && b.reviewDate==='2026-11-06' && S.validScaleReadinessChecklistDay('2026/11/06')===false; }],
 ['S17 control chars stripped', () => { const items=scale().items;
     items[0]={area:'portsFree',status:'gap',note:'Few\u0007 ports'};
   const r=S.normalizeScaleReadinessChecklist(scale({reviewer:'Fake\u0000 Reviewer',items}));
   return r.reviewer==='Fake Reviewer' && r.items[0].note==='Few ports'; }],
 ['S18 deleted/archived + getter single', () => S.normalizeScaleReadinessChecklist(scale({deleted:true}))===null
   && S.normalizeScaleReadinessChecklist(scale({archived:'true'}))===null
   && S.normalizeScaleReadinessChecklist(scale({status:'archived'}))===null
   && S.recordScaleReadinessChecklist([],evil('id')).length===0
   && S.scaleReadinessChecklistText(evil('id'))===''],
 ['S19 canonical duplicate id, first kept', () => { const r=S.normalizeScaleReadinessChecklistList([scale(),scale({id:'scl-01',reviewer:'Other Fake'})]);
   return r.length===1 && r[0].id==='SCL-1' && r[0].reviewer==='Fake Reviewer'; }],
 ['S20 status/area fold + csv pipe/percent', () => { const items=[
     {area:'Ports free',status:'Ｒｅａｄｙ!',note:''},
     {area:'stock-levels',status:'ok.',note:''},
     {area:'collector_capacity',status:'yes',note:''},
     {area:'Route Coverage',status:'pass',note:''},
     {area:'backupHealth',status:'ready',note:''}];
   const r=S.normalizeScaleReadinessChecklist(scale({items}));
   const csv=S.scaleReadinessChecklistCsv([scale({reviewer:'|Fake Reviewer'})]);
   const csv2=S.scaleReadinessChecklistCsv([scale({reviewer:'%Fake Reviewer'})]);
   return !!r && r.items.every(i=>i.status==='ready') && csv.includes("'|Fake Reviewer") && csv2.includes("'%Fake Reviewer"); }],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
