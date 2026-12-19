/**
 * customers-uptimetracking-certificate-maintenancecalendar-js.test.js
 * Customers list JS batch pins (20 fixes): Urdu-digit dates/months,
 * placeholder refusal, status/variant fold, duplicate dedupe,
 * archived-string spelling, strict numbers/money, CSV formula guard.
 * Synthetic pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as up from '../uptime-tracking.js';
import * as mc from '../maintenance-calendar.js';
import * as cert from '../uptime-certificate-print.js';
function check(n, name, cond) { test(`${n} ${name}`, () => assert.ok(cond, name)); }
const REF=new Date('2026-12-19T12:00:00+05:00');
// uptime 1 Urdu digit datetime/date + year0000
check(1,'up urdu date', up.parsePkDateTime('۲۰۲۶-۱۲-۰۱T۱۰:۰۰')===up.parsePkDateTime('2026-12-01T10:00') && up.isValidDateKey('۲۰۲۶-۱۲-۰۱')===true && up.isValidDateKey('0000-01-01')===false && up.parsePkDateTime('0000-01-01T00:00')===null);
// 2 splitMinutes strict
check(2,'split strict', up.splitMinutes(true).totalMinutes===0 && up.splitMinutes('0x10').totalMinutes===0 && up.splitMinutes('1e3').totalMinutes===0 && up.splitMinutes(Infinity).totalMinutes===0 && up.splitMinutes('۹۰').totalMinutes===90 && up.splitMinutes(-5).totalMinutes===0);
// 3 history status fold + duplicate dedupe
{const h=up.sanitizeServiceStatusHistory([{status:' Offline ',at:'2026-12-01T10:00'},{status:'offline',at:'2026-12-01T10:00'},{status:'ACTIVE',at:'۲۰۲۶-۱۲-۰۱T۱۲:۰۰'}]);
 check(3,'history fold dedupe', h.length===2 && h[0].status==='offline' && h[1].status==='active');}
// 4 incidents non-array no throw + duplicate incident dedupe + placeholder reason clean
{let ok=true;try{ok=up.collectOfflineIntervals({incidents:5}).length===0}catch{ok=false}
 const iv=up.collectOfflineIntervals({incidents:[{offlineAt:'2026-12-01T10:00',restoredAt:'2026-12-01T12:00',note:'—'},{offlineAt:'2026-12-01T10:00',restoredAt:'2026-12-01T12:00',note:'—'}]});
 check(4,'incident guard dedupe', ok && iv.length===1 && iv[0].reason==='');}
// 5 current status fold + invalid ref
{const s=up.currentStatusSession({serviceStatus:' Offline ',serviceStatusHistory:[{status:'offline',at:'2026-12-19T10:00'}]},REF);
 const bad=up.currentStatusSession({serviceStatus:'active',serviceStatusHistory:[{status:'active',at:'2026-12-19T10:00'}]},new Date('junk'));
 check(5,'session fold badref', s.status==='offline' && s.totalMinutes===120 && bad.totalMinutes===null);}
// 6 month Urdu + year0000 throw
{let threw=false;try{up.buildMonthlyUptime({id:'c1'},'0000-01',REF)}catch{threw=true}
 const m=(()=>{try{return up.buildMonthlyUptime({id:'c1',connectionDate:'2026-12-01'},'۲۰۲۶-۱۲',REF)}catch{return null}})();
 check(6,'month urdu 0000', threw && m && m.month==='2026-12' && m.windowMinutes>0);}
// 7 fleet archived string + duplicate customer + placeholder name
{const c={id:'c1',customerNumber:1,name:'—',mohalla:'BARRIAN',connectionDate:'2026-12-01',archived:false};
 const f=up.buildFleetUptime([c,{...c},{...c,id:'c2',customerNumber:2,archived:'true'},{...c,id:'c3',customerNumber:3,archived:'false'}],'2026-12',REF);
 check(7,'fleet arch dup', f.includedCount===2 && f.rows.every(r=>r.name!=='—'));}
// maintenance 8 Urdu date/time + year0000
check(8,'mc urdu date', mc.isValidMaintenanceDate('۲۰۲۶-۱۲-۲۰')===true && mc.isValidMaintenanceTime('۱۰:۰۰')===true && mc.isValidMaintenanceDate('0000-01-01')===false
 && mc.normalizeMaintenanceWindow({id:'w1',date:'۲۰۲۶-۱۲-۲۰',startTime:'۱۰:۰۰',endTime:'۱۲:۰۰',description:'work',mohallas:['BARRIAN']})?.date==='2026-12-20');
// 9 placeholder id/description/mohalla refuse
check(9,'mc placeholder', mc.normalizeMaintenanceWindow({id:'—',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',mohallas:['BARRIAN']})===null
 && mc.normalizeMaintenanceWindow({id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'null',mohallas:['BARRIAN']})===null
 && mc.normalizeMaintenanceWindow({id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',mohallas:['—']})===null);
// 10 status camel fold + blank status query/target not scheduled
{const w={id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',mohallas:['BARRIAN'],status:'postponed'};
 check(10,'mc status blank', mc.normalizeMaintenanceWindow({...w,status:'inProgress'})?.status==='in_progress'
  && mc.windowsByStatus([w],'').length===0 && mc.setMaintenanceWindowStatus([w],'w1','')===[w][0]||mc.setMaintenanceWindowStatus([w],'w1','')[0].status==='postponed');}
// 11 duplicate windows dedupe in normalize list (last wins like upsert)
{const w={id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'old',mohallas:['BARRIAN']};
 const l=mc.normalizeMaintenanceWindows([w,{...w,description:'new'}]);
 check(11,'mc dup window', l.length===1 && l[0].description==='new');}
// 12 final partial times inconsistent refuse
check(12,'mc final partial', mc.normalizeMaintenanceWindow({id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',mohallas:['BARRIAN'],status:'completed',finalStartTime:'13:00'})===null
 && mc.normalizeMaintenanceWindow({id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',mohallas:['BARRIAN'],status:'completed',finalEndTime:'09:00'})===null);
// 13 affected duplicate/archived-string/placeholder/segment spaces
{const w={id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work',segments:['Splitter  A']};
 const cust=[{id:'c1',name:'Test  One',mohalla:'',splitter:'splitter a'},{id:'c1',name:'Test One',splitter:'Splitter A'},{id:'c2',name:'Two',splitter:'Splitter A',archived:'true'},{id:'—',name:'—',splitter:'Splitter A'}];
 const a=mc.affectedMaintenanceCustomers(w,{customers:cust});
 check(13,'mc affected', a.affectedCount===1 && a.archivedCustomers.length===1 && a.customers[0].customerName==='Test One');}
// 14 CSV formula+CR, filename invalid calendar, affectedById proto
{const w={id:'constructor',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'=2+5\rnext',mohallas:['BARRIAN']};
 const csv=mc.maintenanceWindowsCsv([w],{});
 const html=mc.maintenanceWindowsHtml([w],{});
 check(14,'mc csv proto', csv.includes("'=2+5") && csv.includes('\r') && !html.includes('undefined') && mc.maintenanceCalendarFilename('2026-02-30')==='maintenance-calendar-unknown-date.csv' && mc.maintenanceCalendarFilename('۲۰۲۶-۱۲-۲۰')==='maintenance-calendar-2026-12-20.csv');}
// cert 15 Urdu month + year0000
check(15,'cert urdu month', cert.minutesInMonth('۲۰۲۶-۱۲')===31*1440 && cert.minutesInMonth('0000-01')===null && cert.uptimeCertMonthLabel('۲۰۲۶-۱۲').includes('December'));
// 16 pct strict
check(16,'cert pct strict', cert.computeMonthlyUptimePct(true,44640)===null && cert.computeMonthlyUptimePct('0x10',44640)===null && cert.computeMonthlyUptimePct(-60,44640)===null && cert.computeMonthlyUptimePct('۶۰',44640)===99.9 && cert.formatUptimePct(150)==='—' && cert.formatUptimePct(true)==='—');
// 17 last payments invalid calendar/Urdu date/strict amount/dup/placeholder ref
{const cust={bills:[{month:'2026-12',payments:[
 {id:'p1',date:'2026-02-30',amount:1000,method:'cash',receiptNumber:'R1'},
 {id:'p2',date:'۲۰۲۶-۱۲-۱۰',amount:'0x3e8',method:'cash',receiptNumber:'—'},
 {id:'p2',date:'2026-12-10',amount:1000,method:'cash',receiptNumber:'R2'},
 {id:'p3',date:'2026-12-11',amount:-500,method:'cash',receiptNumber:'R3'},
 {id:'p4',date:'2026-12-12',amount:'۱۵۰۰',method:'cash',receiptNumber:'R4'}]}]};
 const rows=cert.lastPaymentsForCertificate(cust,'2026-12',10);
 check(17,'cert payments', rows.length===2 && rows[0].amount===1500 && rows.every(r=>r.receiptRef!=='—'));}
// 18 build cert placeholder customer / junk number / bidi name
{const state={customers:[{id:'—',name:'Ghost',bills:[]},{id:'c1',name:'Test\u202E  One',customerNumber:'0x10',phone:'۰۳۰۰۱۲۳۴۵۶۷',mohalla:'BARRIAN',bills:[]}]};
 const c=cert.buildUptimeCertificate(state,[],'c1',{month:'2026-12',referenceDate:REF});
 check(18,'cert build clean', cert.buildUptimeCertificate(state,[],'—',{month:'2026-12'})===null && c.subscriber.name==='Test One' && c.subscriber.customerNumber===null && c.subscriber.phone==='03001234567');}
// 19 announcement variant fold + bidi description clean (maintenance)
{const w={id:'w1',date:'2026-12-20',startTime:'10:00',endTime:'12:00',description:'work\u202E  done',mohallas:['BARRIAN']};
 const a=mc.buildMaintenanceAnnouncement(w,{variant:' URDU '});
 check(19,'mc announce fold', a.variant==='urdu' && !a.text.includes('\u202E') && a.text.includes('work done'));}
// 20 daysInCalendarMonth strict + calendarAge Urdu
check(20,'days strict', up.daysInCalendarMonth(2026,13)===null && up.daysInCalendarMonth(true,12)===null && up.calendarAgeBetween('۲۰۲۶-۰۱-۳۱','2026-02-28')?.months===1);
