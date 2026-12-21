import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../visit-times.js';
import * as F from '../field-training.js';
import * as W from '../field-view.js';
const vt = (o={}) => ({id:'VT-1',visitId:'V-9',date:'2026-12-19',departureTime:'09:00',arrivalTime:'09:40',finishTime:'10:10',travelNote:'pole gali',...o});
const ft = (o={}) => ({id:'FT-1',technician:'Fake Saad',skill:'Splicing',date:'2026-12-10',observedBy:'Fake Aqib',note:'Closure band kiya',...o});
const TAT = '\u0640';
const evil = (base, key) => { const o={...base}; Object.defineProperty(o,key,{get(){throw new Error('x');}}); return o; };
const cases = [
 ['1 visit-times compound placeholder', () => {
   for (const bad of ['(unknown)','unknown id','N/A.','not-set']) assert.equal(V.normalizeVisitTime(vt({id:bad})), null, bad);
   assert.equal(V.normalizeVisitTime(vt({visitId:'unknown visit'})), null);
   assert.equal(V.normalizeVisitTime(vt({travelNote:'(unknown)'})).travelNote, '');
   assert.equal(V.normalizeVisitTime(vt({travelNote:'not-set'})).travelNote, '');
 }],
 ['2 visit-times tatweel id/visit/note', () => {
   const r = V.normalizeVisitTime(vt({id:`VT${TAT}-1`, visitId:`V${TAT}-9`, travelNote:`pole${TAT} gali`}));
   assert.equal(r.id,'VT-1'); assert.equal(r.visitId,'V-9'); assert.equal(r.travelNote,'pole gali');
   assert.equal(V.normalizeVisitTimeList([vt(), vt({id:`VT${TAT}-1`})]).length, 1);
 }],
 ['3 visit-times slash date', () => {
   assert.equal(V.normalizeVisitTime(vt({date:'2026/12/19'})).date,'2026-12-19');
   assert.equal(V.visitTimesForDate([vt()],'2026/12/19').length,1);
   assert.equal(V.routeDayTotals([vt()],'2026/12/19').date,'2026-12-19');
   assert.ok(V.routeDayHtml([],'2026/12/19').includes('No time records for 2026-12-19'));
   assert.equal(V.normalizeVisitTime(vt({date:'19.12.2026'})),null);
   assert.equal(V.normalizeVisitTime(vt({date:'19/12/2026'})),null);
 }],
 ['4 visit-times absurd year', () => {
   assert.equal(V.normalizeVisitTime(vt({date:'9999-12-19'})),null);
   assert.equal(V.normalizeVisitTime(vt({date:'2101-01-01'})),null);
   assert.equal(V.routeDayTotals([vt()],'9999-12-19'),null);
 }],
 ['5 visit-times canonical id', () => {
   assert.equal(V.normalizeVisitTimeList([vt({id:'VT-001'}),vt({id:'vt-1'})]).length,1);
   assert.equal(V.findVisitTime([vt({id:'VT-001'})],'vt - 1').id,'VT-001');
   assert.equal(V.removeVisitTime([vt({id:'VT-001'})],'vt-1').length,0);
   assert.equal(V.upsertVisitTime([vt({id:'VT-001'})],vt({id:'vt-1',finishTime:'11:00'})).length,1);
   assert.equal(V.upsertVisitTime([vt({id:'VT-001'})],vt({id:'vt-1',finishTime:'11:00'}))[0].finishTime,'10:10');
 }],
 ['6 visit-times throwing getter record', () => {
   const rows = V.normalizeVisitTimeList([evil(vt({id:'VT-9'}),'date'), vt()]);
   assert.equal(rows.length,1); assert.equal(rows[0].id,'VT-1');
   assert.equal(V.visitTimeSummaryText([evil(vt({id:'VT-9'}),'id'), vt()]).includes('1 time record'),true);
   assert.ok(V.visitTimeCsv([evil(vt({id:'VT-9'}),'visitId'), vt()]).includes('VT-1'));
 }],
 ['7 visit-times written deleted/archived', () => {
   for (const flag of [{deleted:1},{deleted:'ہاں'},{archived:'true.'},{deleted:true}])
     assert.equal(V.normalizeVisitTimeList([vt(flag), vt({id:'VT-2'})]).length,1,JSON.stringify(flag));
   for (const flag of [{deleted:'false'},{deleted:'no'},{archived:0},{deleted:false}])
     assert.equal(V.normalizeVisitTimeList([vt(flag)]).length,1,JSON.stringify(flag));
 }],
 ['8 field-training compound placeholder', () => {
   for (const bad of ['(unknown)','unknown id','N/A.','not-set']) assert.equal(F.recordFieldTraining([],ft({id:bad})),null,bad);
   for (const k of ['technician','skill','observedBy','note'])
     assert.equal(F.recordFieldTraining([],ft({[k]:'unknown '+k.toLowerCase()})),null,k);
   const rows=F.normalizeFieldTrainingList([ft({followUps:[{date:'2026-12-12',note:'(unknown)'}]})]);
   assert.deepEqual(rows[0].followUps,[]);
 }],
 ['9 field-training tatweel technician/skill', () => {
   const r=F.normalizeFieldTrainingList([ft({technician:`Fake Sa${TAT}ad`,skill:`Spli${TAT}cing`})])[0];
   assert.equal(r.technician,'Fake Saad'); assert.equal(r.skill,'Splicing');
   assert.equal(F.normalizeFieldTrainingList([ft(),ft({id:'FT-2',technician:`Fake Sa${TAT}ad`,skill:`Spli${TAT}cing`})]).length,1);
   assert.equal(F.fieldTrainingForTechnician([ft()],`Fake Sa${TAT}ad`).length,1);
   assert.equal(F.technicianSkillStatus([ft()],'Fake Saad',`Spli${TAT}cing`).status,'recorded');
 }],
 ['10 field-training slash date', () => {
   assert.equal(F.validFieldTrainingDate('2026/12/10'),true);
   assert.equal(F.normalizeFieldTrainingList([ft({date:'2026/12/10'})])[0].date,'2026-12-10');
   const rows=F.normalizeFieldTrainingList([ft({followUps:[{date:'2026/12/12',note:'dobara'}]})]);
   assert.deepEqual(rows[0].followUps,[{date:'2026-12-12',note:'dobara'}]);
   const ann=F.annotateFieldTraining([ft()],'FT-1',{date:'2026/12/12',note:'dobara'});
   assert.deepEqual(ann[0].followUps,[{date:'2026-12-12',note:'dobara'}]);
   assert.equal(F.validFieldTrainingDate('10.12.2026'),false);
   assert.equal(F.validFieldTrainingDate('10/12/2026'),false);
 }],
 ['11 field-training absurd year', () => {
   assert.equal(F.validFieldTrainingDate('9999-12-10'),false);
   assert.equal(F.validFieldTrainingDate('2101-01-01'),false);
   assert.equal(F.recordFieldTraining([],ft({date:'9999-12-10'})),null);
 }],
 ['12 field-training canonical id', () => {
   assert.equal(F.normalizeFieldTrainingList([ft({id:'FT-001'}),ft({id:'ft-1',skill:'Pole work'})]).length,1);
   assert.equal(F.findFieldTraining([ft({id:'FT-001'})],'ft - 1').id,'FT-001');
   assert.equal(F.removeFieldTraining([ft({id:'FT-001'})],'ft-1').length,0);
   assert.equal(F.recordFieldTraining([ft({id:'FT-001'})],ft({id:'ft-1',skill:'Pole work'})).length,1);
   const ann=F.annotateFieldTraining([ft({id:'FT-001'})],'ft-1',{date:'2026-12-12',note:'dobara'});
   assert.equal(ann[0].followUps.length,1);
 }],
 ['13 field-training throwing getter entry/followup/annotate', () => {
   const rows=F.normalizeFieldTrainingList([evil(ft({id:'FT-9'}),'skill'),ft()]);
   assert.equal(rows.length,1); assert.equal(rows[0].id,'FT-1');
   const rows2=F.normalizeFieldTrainingList([ft({followUps:[evil({date:'2026-12-12'},'note'),{date:'2026-12-13',note:'theek'}]})]);
   assert.deepEqual(rows2[0].followUps,[{date:'2026-12-13',note:'theek'}]);
   const base=[ft()];
   const ann=F.annotateFieldTraining(base,'FT-1',evil({note:'x'},'date'));
   assert.equal(ann.length,1); assert.deepEqual(ann[0].followUps,[]);
 }],
 ['14 field-training written deleted/archived', () => {
   for (const flag of [{deleted:1},{deleted:'ہاں'},{archived:'true.'},{deleted:true}])
     assert.equal(F.normalizeFieldTrainingList([ft(flag),ft({id:'FT-2',skill:'Pole work'})]).length,1,JSON.stringify(flag));
   for (const flag of [{deleted:'false'},{deleted:'no'},{archived:0},{deleted:false}])
     assert.equal(F.normalizeFieldTrainingList([ft(flag)]).length,1,JSON.stringify(flag));
 }],
 ['15 field-training punctuated technician/skill pair', () => {
   const r=F.normalizeFieldTrainingList([ft({technician:'Fake Saad.',skill:'(Splicing)'})])[0];
   assert.equal(r.technician,'Fake Saad'); assert.equal(r.skill,'Splicing');
   assert.equal(F.normalizeFieldTrainingList([ft(),ft({id:'FT-2',technician:'Fake Saad.',skill:'Splicing.'})]).length,1);
   assert.equal(F.fieldTrainingForTechnician([ft()],'Fake Saad.').length,1);
   assert.equal(F.technicianSkillStatus([ft()],'Fake Saad','Splicing.').status,'recorded');
   assert.deepEqual(F.unrecordedFieldSkills([ft()],'Fake Saad',['Splicing.','Pole work']),['Pole work']);
 }],
 ['16 field-view compound placeholder customer', () => {
   for (const bad of ['(unknown)','unknown customer','N/A.','not-set']) {
     assert.equal(W.fieldViewOutcomeButton({outcome:'paid',customerId:bad}),'',bad);
     assert.equal(W.fieldViewRouteOutcomeButtons({customerId:bad}),'',bad);
   }
 }],
 ['17 field-view tatweel customer/outcome', () => {
   const html=W.fieldViewOutcomeButton({outcome:`pa${TAT}id`,customerId:`C${TAT}-1`,activeOutcome:`pa${TAT}id`});
   assert.ok(html.includes('data-set-outcome="paid"'));
   assert.ok(html.includes('data-customer-id="C-1"'));
   assert.ok(html.includes('is-active'));
   assert.ok(W.fieldViewRouteOutcomeButtons({customerId:`C${TAT}-1`}).includes('data-customer-id="C-1"'));
 }],
 ['18 field-view punctuated outcome/active', () => {
   const html=W.fieldViewOutcomeButton({outcome:'paid.',customerId:'C-1',activeOutcome:'(PAID)'});
   assert.ok(html.includes('data-set-outcome="paid"')); assert.ok(html.includes('is-active'));
   assert.ok(W.fieldViewOutcomeButton({outcome:'(promised)',customerId:'C-1'}).includes('data-set-outcome="promised"'));
   assert.equal(W.fieldViewOutcomeButton({outcome:'bogus.',customerId:'C-1'}),'');
   const row=W.fieldViewRouteOutcomeButtons({activeOutcome:'partial.',customerId:'C-1'});
   assert.equal((row.match(/is-active/g)||[]).length,1);
 }],
 ['19 field-view written outcome variants', () => {
   assert.ok(W.fieldViewOutcomeButton({outcome:'not-home',customerId:'C-1'}).includes('data-set-outcome="not_home"'));
   assert.ok(W.fieldViewOutcomeButton({outcome:'no answer',customerId:'C-1'}).includes('data-set-outcome="no_answer"'));
   assert.ok(W.fieldViewOutcomeButton({outcome:'not home',customerId:'C-1',activeOutcome:'not-home'}).includes('is-active'));
   const row=W.fieldViewRouteOutcomeButtons({activeOutcome:'no-answer',customerId:'C-1'});
   assert.equal((row.match(/is-active/g)||[]).length,1);
 }],
 ['20 field-view throwing getter options', () => {
   assert.equal(W.fieldViewOutcomeButton(evil({customerId:'C-1'},'outcome')),'');
   assert.equal(W.fieldViewOutcomeButton(evil({outcome:'paid'},'customerId')),'');
   assert.equal(W.fieldViewRouteOutcomeButtons(evil({},'customerId')),'');
 }],
];
for (const [name, fn] of cases) test(name, fn);
