import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../visit-day-part.js';
import * as W from '../visit-window.js';
import * as T from '../visit-time-window.js';
const rec = (o={}) => ({id:'VS-1',customer:'Fake Ahmed',collector:'Fake Saad',date:'2026-11-05',dayPart:'morning',jobType:'New connection',status:'booked',note:'',...o});
const win = (o={}) => ({id:'VW-1',customerId:'C-1',window:'morning',note:'',...o});
const TAT = '\u0640';
const cases = [
 ['1 daypart compound placeholder', () => {
   for (const bad of ['(unknown)','unknown id','N/A.','not-set']) assert.equal(D.normalizeVisitSchedule(rec({id:bad})), null, bad);
   assert.equal(D.normalizeVisitSchedule(rec({customer:'unknown customer'})), null);
   assert.equal(D.normalizeVisitSchedule(rec({jobType:'(not recorded)'})), null);
   const r = D.normalizeVisitSchedule(rec({collector:'not-set', note:'(unknown)'}));
   assert.equal(r.collector,''); assert.equal(r.note,'');
 }],
 ['2 daypart tatweel customer/collector', () => {
   const r = D.normalizeVisitSchedule(rec({customer:`Fake Ah${TAT}med`, collector:`Fake Sa${TAT}ad`}));
   assert.equal(r.customer,'Fake Ahmed'); assert.equal(r.collector,'Fake Saad');
   const flags = D.doubleBookingFlags([rec(), rec({id:'VS-2',customer:'Fake Bilal',collector:`Fake Sa${TAT}ad`})]);
   assert.equal(flags.length,1);
 }],
 ['3 daypart slash date', () => {
   assert.equal(D.validVisitDate('2026/11/05'),'2026-11-05');
   assert.equal(D.normalizeVisitSchedule(rec({date:'2026/11/05'})).date,'2026-11-05');
   assert.equal(D.dayPartSchedule([rec()],'2026/11/05').length,1);
   assert.equal(D.validVisitDate('05.11.2026'),null);
   assert.equal(D.validVisitDate('05/11/2026'),null);
 }],
 ['4 daypart absurd year', () => {
   assert.equal(D.validVisitDate('9999-01-01'),null);
   assert.equal(D.validVisitDate('2101-01-01'),null);
   assert.equal(D.validVisitDate('0000-01-01'),null);
   assert.equal(D.normalizeVisitSchedule(rec({date:'9999-11-05'})),null);
 }],
 ['5 daypart canonical id', () => {
   const list=[rec({id:'VS-001'}),rec({id:'vs-1',customer:'Fake Bilal'})];
   assert.equal(D.normalizeVisitScheduleList(list).length,1);
   assert.equal(D.findVisitSchedule([rec({id:'VS-001'})],'vs - 1').id,'VS-001');
   assert.equal(D.removeVisitSchedule([rec({id:'VS-001'})],'vs-1').length,0);
   assert.equal(D.markVisitDone([rec({id:'VS-001'})],'vs-1')[0].status,'done');
   assert.equal(D.rescheduleVisit([rec()],'VS-1',{newId:'vs-001',newDate:'2026-11-06',newDayPart:'evening'}).length,1);
 }],
 ['6 daypart getter record', () => {
   const bad={}; Object.defineProperty(bad,'id',{get(){throw new Error('x');}});
   assert.equal(D.normalizeVisitSchedule(bad),null);
   assert.equal(D.normalizeVisitScheduleList([bad,rec()]).length,1);
   assert.ok(D.visitScheduleCsv([bad,rec()]).includes('VS-1'));
   assert.ok(D.visitScheduleSummaryText([bad,rec()]).startsWith('1 visit'));
 }],
 ['7 daypart punctuated enum/filter', () => {
   assert.equal(D.normalizeVisitSchedule(rec({dayPart:'morning.'})).dayPart,'morning');
   assert.equal(D.normalizeVisitSchedule(rec({dayPart:'(evening)',status:'booked.'})).status,'booked');
   assert.equal(D.dayPartSchedule([rec()],'2026-11-05','ALL.').length,1);
   assert.equal(D.dayPartSchedule([rec()],'2026-11-05','morning.').length,1);
   assert.equal(D.normalizeVisitSchedule(rec({dayPart:'Morning'})),null);
   assert.equal(D.normalizeVisitSchedule(rec({status:'pending.'})),null);
 }],
 ['8 daypart written deleted/archived', () => {
   for (const v of ['1','ہاں','true.',1,true]) assert.equal(D.normalizeVisitSchedule(rec({deleted:v})),null,String(v));
   assert.equal(D.normalizeVisitSchedule(rec({archived:'ہاں'})),null);
   for (const v of ['false','no','0',0,false]) assert.ok(D.normalizeVisitSchedule(rec({deleted:v})),String(v));
 }],
 ['9 window compound placeholder', () => {
   for (const bad of ['(unknown)','unknown id','N/A.','not-set']) assert.equal(W.normalizeVisitWindow(win({id:bad})),null,bad);
   assert.equal(W.normalizeVisitWindow(win({customerId:'unknown customer'})),null);
   assert.equal(W.normalizeVisitWindow(win({note:'(not recorded)'})).note,'');
 }],
 ['10 window tatweel customer', () => {
   const r=W.normalizeVisitWindow(win({customerId:`C${TAT}-1`}));
   assert.equal(r.customerId,'C-1');
   assert.equal(W.normalizeVisitWindowList([win(),win({id:'VW-2',customerId:`C${TAT}-1`,window:'evening'})]).length,1);
   assert.equal(W.visitWindowForCustomer([win()],`C${TAT}-1`),'morning');
   assert.deepEqual(W.visitWindowCustomers([win(),win({id:'VW-2',customerId:`C${TAT}-1`})]),['C-1']);
 }],
 ['11 window canonical id/customer', () => {
   assert.equal(W.normalizeVisitWindowList([win({id:'VW-001',customerId:'C-001'}),win({id:'VW-2',customerId:'c-1',window:'evening'})]).length,1);
   assert.equal(W.findVisitWindow([win({id:'VW-001'})],'vw - 1').id,'VW-001');
   assert.equal(W.removeVisitWindow([win({id:'VW-001'})],'vw-1').length,0);
   assert.equal(W.updateVisitWindow([win({id:'VW-001'})],'vw-1',{window:'evening'})[0].window,'evening');
   assert.equal(W.visitWindowForCustomer([win({customerId:'C-001'})],'c-1'),'morning');
   assert.equal(W.recordVisitWindow([win({customerId:'C-001'})],win({id:'VW-9',customerId:'c-1'})).length,1);
   assert.equal(W.orderCustomersByWindow([win({customerId:'C-001',window:'evening'})],['c-1'])[0].window,'evening');
 }],
 ['12 window getter record', () => {
   const bad={}; Object.defineProperty(bad,'id',{get(){throw new Error('x');}});
   assert.equal(W.normalizeVisitWindow(bad),null);
   assert.equal(W.normalizeVisitWindowList([bad,win()]).length,1);
   assert.ok(W.visitWindowCsv([bad,win()]).includes('VW-1'));
   assert.ok(W.visitWindowSummaryText([bad,win()]).startsWith('1 preferred'));
 }],
 ['13 window punctuated window/filter', () => {
   assert.equal(W.normalizeVisitWindow(win({window:'morning.'})).window,'morning');
   assert.equal(W.normalizeVisitWindow(win({window:'(evening)'})).window,'evening');
   assert.equal(W.visitWindowsForWindow([win()],'morning.').length,1);
   assert.equal(W.normalizeVisitWindow(win({window:'midnight.'})).window,'any-time');
 }],
 ['14 window written deleted/archived', () => {
   for (const v of ['1','ہاں','true.',1,true]) assert.equal(W.normalizeVisitWindow(win({deleted:v})),null,String(v));
   assert.equal(W.normalizeVisitWindow(win({archived:'1'})),null);
   for (const v of ['false','no','0',0,false]) assert.ok(W.normalizeVisitWindow(win({deleted:v})),String(v));
 }],
 ['15 window update patch getter', () => {
   const patch={}; Object.defineProperty(patch,'window',{get(){throw new Error('x');}});
   const out=W.updateVisitWindow([win()],'VW-1',patch);
   assert.equal(out.length,1); assert.equal(out[0].window,'morning');
 }],
 ['16 time punctuated enum', () => {
   assert.equal(T.sanitizePreferredVisitWindow('morning_9_1.'),'morning_9_1');
   assert.equal(T.sanitizePreferredVisitWindow('(evening_after_5)'),'evening_after_5');
   assert.equal(T.sanitizePreferredVisitWindow('weekend_only!'),'weekend_only');
   assert.equal(T.sanitizePreferredVisitWindow('morning.'),null);
   const items=[{id:'a',w:'anytime'},{id:'b',w:'morning_9_1.'}];
   assert.deepEqual(T.filterByVisitShift(items,x=>x.w,'morning_9_1.').map(x=>x.id),['a','b']);
 }],
 ['17 time tatweel enum', () => {
   assert.equal(T.sanitizePreferredVisitWindow(`morning${TAT}_9_1`),'morning_9_1');
   assert.equal(T.customerVisitWindow({preferredVisitWindow:`weekend${TAT}_only`}),'weekend_only');
   assert.equal(T.visitWindowMatchesAt(`evening${TAT}_after_5`,new Date(2026,10,3,18,0)),true);
 }],
 ['18 time customer getter', () => {
   const cust={}; Object.defineProperty(cust,'preferredVisitWindow',{get(){throw new Error('x');}});
   assert.equal(T.customerVisitWindow(cust),'anytime');
   assert.equal(T.visitWindowMatchesNow(cust,new Date(2026,10,3,10,30)),true);
 }],
 ['19 time throwing date getters', () => {
   const d=new Date(2026,10,7,10,30);
   Object.defineProperty(d,'getDay',{value(){throw new Error('x');}});
   Object.defineProperty(d,'getHours',{value(){throw new Error('x');}});
   assert.equal(T.isWeekendDate(d),false);
   assert.equal(T.visitWindowMatchesAt('morning_9_1',d),false);
   assert.equal(T.currentVisitShift(d),null);
 }],
 ['20 time written enum numeric/dot variants', () => {
   assert.equal(T.sanitizePreferredVisitWindow('morning_09_01'),'morning_9_1');
   assert.equal(T.sanitizePreferredVisitWindow('morning.9.1'),'morning_9_1');
   assert.equal(T.sanitizePreferredVisitWindow('evening_after_05'),'evening_after_5');
   assert.equal(T.sanitizePreferredVisitWindow('afternoon/1/5'),'afternoon_1_5');
 }],
];
for (const [name, fn] of cases) test(name, fn);
