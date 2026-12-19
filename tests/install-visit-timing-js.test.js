import test from 'node:test';
import assert from 'node:assert/strict';
import { validVisitDate, normalizeVisitSchedule, normalizeVisitScheduleList, upsertVisitSchedule, findVisitSchedule, removeVisitSchedule, markVisitDone, doubleBookingFlags, dayPartSchedule, rescheduleVisit, visitScheduleCsv, visitScheduleHtml } from '../visit-day-part.js';
import { normalizeVisitWindow, normalizeVisitWindowList, recordVisitWindow, findVisitWindow, removeVisitWindow, updateVisitWindow, visitWindowForCustomer, orderCustomersByWindow, visitWindowCsv } from '../visit-window.js';
import { sanitizePreferredVisitWindow, customerVisitWindow, isWeekendDate, visitWindowMatchesAt, visitWindowMatchesNow, filterByVisitShift, sortByVisitWindowNowMatch } from '../visit-time-window.js';

const rec=(o={})=>({id:'VS-1',customer:'Fake Ahmed',collector:'Fake Saad',date:'2026-11-05',dayPart:'morning',jobType:'New connection',status:'booked',note:'',...o});
const win=(o={})=>({id:'VW-1',customerId:'Fake Cust A',window:'morning',note:'After school run',...o});

test('1 day-part Urdu/fullwidth date folds, year 0000 refused',()=>{
  assert.equal(validVisitDate('۲۰۲۶-۱۱-۰۵'),'2026-11-05');
  assert.equal(validVisitDate('２０２６－１１－０５'),'2026-11-05');
  assert.equal(validVisitDate('0000-01-01'),null);
});
test('2 day-part numeric id canonical; bool/array/object/placeholder/invisible refused',()=>{
  assert.equal(normalizeVisitSchedule(rec({id:7})).id,'7');
  assert.equal(normalizeVisitSchedule(rec({id:' 007 '})).id,'7');
  for(const bad of [true,['VS-1'],{x:1},'---','null','\u200b\ufeff']) assert.equal(normalizeVisitSchedule(rec({id:bad})),null,String(bad));
  assert.equal(normalizeVisitSchedule(rec({customer:'N/A'})),null);
  assert.equal(normalizeVisitSchedule(rec({customer:true})),null);
});
test('3 day-part text forge collapse, placeholder collector/note blank',()=>{
  const r=normalizeVisitSchedule(rec({customer:'Fake\u202e  Ahmed\nForged',collector:'---',jobType:'New\u0007  connection',note:'gate\u202e\ncode  12'}));
  assert.equal(r.customer,'Fake Ahmed Forged'); assert.equal(r.collector,'');
  assert.equal(r.jobType,'New connection'); assert.equal(r.note,'gate code 12');
});
test('4 day-part duplicate id variant collapse; variant lookup/remove/mark',()=>{
  const list=[rec(),rec({id:' vs-1 ',customer:'Fake Bilal'})];
  assert.equal(normalizeVisitScheduleList(list).length,1);
  assert.equal(upsertVisitSchedule([rec()],rec({id:'VS-1'.toLowerCase()})).length,1);
  assert.equal(findVisitSchedule([rec()],' vs-1 ').id,'VS-1');
  assert.equal(removeVisitSchedule([rec()],'VS-1 '.toLowerCase()).length,0);
  assert.equal(markVisitDone([rec()],' vs-1 ')[0].status,'done');
});
test('5 double-booking collector case/space variant grouped',()=>{
  const flags=doubleBookingFlags([rec(),rec({id:'VS-2',customer:'Fake Bilal',collector:'fake  saad'})]);
  assert.equal(flags.length,1); assert.deepEqual(flags[0].visitIds,['VS-1','VS-2']);
});
test('6 reschedule variant target/newId duplicate refused, Urdu new date folds',()=>{
  const out=rescheduleVisit([rec()],' vs-1 ',{newId:'VS-9',newDate:'۲۰۲۶-۱۱-۰۶',newDayPart:'evening'});
  assert.equal(out.length,2); assert.equal(out[1].date,'2026-11-06'); assert.equal(out[0].status,'rescheduled');
  assert.equal(rescheduleVisit([rec()],'VS-1',{newId:' vs-1 ',newDate:'2026-11-06',newDayPart:'evening'}).length,1);
});
test('7 day-part schedule Urdu date + ALL filter; CSV formula/CR defused, html quote escaped',()=>{
  assert.equal(dayPartSchedule([rec()],'۲۰۲۶-۱۱-۰۵',' ALL ').length,1);
  const csv=visitScheduleCsv([rec({customer:'=Fake',note:'a\rb'})]);
  assert.ok(csv.includes("'=Fake")); assert.ok(!csv.includes('\r'));
  assert.ok(visitScheduleHtml([rec({customer:"Fake O'Brien"})]).includes('&#39;'));
});
test('8 window numeric id/customer canonical; bool/array/placeholder/invisible refused',()=>{
  const r=normalizeVisitWindow(win({id:7,customerId:42})); assert.equal(r.id,'7'); assert.equal(r.customerId,'42');
  for(const bad of [true,['VW-1'],'---','null','\u200b']) assert.equal(normalizeVisitWindow(win({id:bad})),null);
  assert.equal(normalizeVisitWindow(win({customerId:'N/A'})),null);
});
test('9 window duplicate customer variant collapse, duplicate id variant record refused',()=>{
  const list=normalizeVisitWindowList([win(),win({id:'VW-2',customerId:'fake  cust a',window:'evening'})]);
  assert.equal(list.length,1); assert.equal(list[0].window,'morning');
  assert.equal(recordVisitWindow([win()],win({id:' vw-1 ',customerId:'Fake Cust B'})).length,1);
  assert.equal(recordVisitWindow([win()],win({id:'VW-9',customerId:'FAKE CUST A'})).length,1);
});
test('10 window any-time variants canonical, unknown still any-time',()=>{
  for(const v of ['any_time','Any Time','anytime','ANY-TIME']) assert.equal(normalizeVisitWindow(win({window:v})).window,'any-time',v);
  assert.equal(normalizeVisitWindow(win({window:'midnight'})).window,'any-time');
  assert.equal(normalizeVisitWindow(win({window:'ｍｏｒｎｉｎｇ'})).window,'morning');
  assert.equal(normalizeVisitWindow(win({window:'evening\u200b'})).window,'evening');
});
test('11 window customer/note forge collapse, placeholder note blank',()=>{
  const r=normalizeVisitWindow(win({customerId:'Fake\u202e  Cust\nA',note:'---'}));
  assert.equal(r.customerId,'Fake Cust A'); assert.equal(r.note,'');
  assert.equal(normalizeVisitWindow(win({note:'gate\u202e\ncode'})).note,'gate code');
});
test('12 window variant id/customer lookup remove update',()=>{
  assert.equal(findVisitWindow([win()],' vw-1 ').id,'VW-1');
  assert.equal(removeVisitWindow([win()],'VW-1'.toLowerCase()).length,0);
  assert.equal(updateVisitWindow([win()],' vw-1 ',{window:'evening'})[0].window,'evening');
  assert.equal(visitWindowForCustomer([win()],'fake  cust a'),'morning');
});
test('13 order customers numeric/placeholder/invisible, variant duplicate collapse',()=>{
  const out=orderCustomersByWindow([win({customerId:'42',window:'evening'})],[42,'---','\u200b','Fake Cust B','fake  cust b']);
  assert.deepEqual(out.map(x=>x.customerId),['42','Fake Cust B']);
  assert.equal(out[0].window,'evening');
});
test('14 window CSV formula defused, CR never raw',()=>{
  const csv=visitWindowCsv([win({customerId:'=Fake',note:'a\rb'})]);
  assert.ok(csv.includes("'=Fake")); assert.ok(!csv.includes('\r'));
});
test('15 sanitize exact-enum variants incl Urdu digits; morning alone still null',()=>{
  assert.equal(sanitizePreferredVisitWindow(' Morning-9-1 '),'morning_9_1');
  assert.equal(sanitizePreferredVisitWindow('MORNING_۹_۱'),'morning_9_1');
  assert.equal(sanitizePreferredVisitWindow('Evening After 5'),'evening_after_5');
  assert.equal(sanitizePreferredVisitWindow('weekend-only'),'weekend_only');
  assert.equal(sanitizePreferredVisitWindow('morning'),null);
  assert.equal(sanitizePreferredVisitWindow('any-time'),null);
});
test('16 customer/matches variant window; weekend variant Saturday only',()=>{
  const tue=new Date(2026,10,3,10,30), sat=new Date(2026,10,7,10,30);
  assert.equal(customerVisitWindow({preferredVisitWindow:'Morning 9 1'}),'morning_9_1');
  assert.equal(visitWindowMatchesAt('Morning-9-1',tue),true);
  assert.equal(visitWindowMatchesAt('Weekend Only',sat),true);
  assert.equal(visitWindowMatchesAt('Weekend Only',tue),false);
  assert.equal(visitWindowMatchesNow({preferredVisitWindow:'evening-after-5'},tue),false);
});
test('17 isWeekendDate fake getDay object refused',()=>{
  assert.equal(isWeekendDate({getDay:()=>6}),false);
  assert.equal(isWeekendDate(new Date(NaN)),false);
  assert.equal(isWeekendDate(new Date(2026,10,7)),true);
});
test('18 filter shift/windowOf variants, throwing windowOf guard',()=>{
  const items=[{id:'a',w:'anytime'},{id:'b',w:'Morning-9-1'},{id:'c',w:'evening_after_5'}];
  assert.deepEqual(filterByVisitShift(items,x=>x.w,' Morning 9 1 ').map(x=>x.id),['a','b']);
  assert.deepEqual(filterByVisitShift(items,x=>x.w,' ALL ').map(x=>x.id),['a','b','c']);
  assert.deepEqual(filterByVisitShift(items,()=>{throw new Error('x')},'morning_9_1').map(x=>x.id),['a','b','c']);
  assert.deepEqual(filterByVisitShift(items,null,'morning_9_1').map(x=>x.id),['a','b','c']);
});
test('19 sort windowOf variant + throwing guard stable',()=>{
  const tue=new Date(2026,10,3,10,30);
  const items=[{id:'c',w:'evening_after_5'},{id:'b',w:'Morning-9-1'}];
  assert.deepEqual(sortByVisitWindowNowMatch(items,x=>x.w,tue).map(x=>x.id),['b','c']);
  assert.deepEqual(sortByVisitWindowNowMatch(items,()=>{throw new Error('x')},tue).map(x=>x.id),['c','b']);
});
test('20 sanitize bool/array/object/placeholder null; junk customer anytime matches',()=>{
  for(const bad of [true,['morning_9_1'],{x:1},'---','null']) assert.equal(sanitizePreferredVisitWindow(bad),null);
  assert.equal(customerVisitWindow('junk'),'anytime');
  assert.equal(visitWindowMatchesNow(null,new Date(2026,10,3,10,30)),true);
  assert.equal(sanitizePreferredVisitWindow('morning_9_1\u200b'),'morning_9_1');
});
