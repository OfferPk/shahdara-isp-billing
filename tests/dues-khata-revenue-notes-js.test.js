/**
 * dues-khata-revenue-notes-js.test.js — Dues List JS batch (next27):
 * qa-khata-doctor + revenue-leak-detector + monthly-closing-notes
 * damaged-row guards. 20 fixes, probe orig 0/20 -> patched 20/20.
 * Pattern-fake data only; no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLedgerBalance, runKhataDoctor, repairKhataDoctor, buildKhataDoctorCache } from '../qa-khata-doctor.js';
import { buildRevenueLeakAudit, buildRevenueLeakSummary, recordedPackagePrice } from '../revenue-leak-detector.js';
import { sanitizeMonthlyClosingNotes, setMonthlyClosingNote, getMonthlyClosingNote } from '../monthly-closing-notes.js';
const check = (name, fn) => test(name, () => assert.ok(fn()));
const TODAY='2026-10-29';
const cust=(o={})=>({id:'c1',customerNumber:1,name:'Test Customer',serviceStatus:'active',archived:false,isFreeConnection:false,packagePrice:3000,monthlySellingAmount:3000,monthlyPurchaseCost:1000,monthlyPriceSchedule:[{effectiveMonth:'2026-01',amount:3000}],billingStartMonth:'2026-01',paused:false,pauseStartDate:null,autoResumeDate:null,pauseSkippedMonths:[],bills:[{month:'2026-10',dueAmount:3000,priceSnapshot:3000,payments:[]}],...o});
const zero=(o={})=>cust({id:'zero',customerNumber:2,packagePrice:0,monthlySellingAmount:0,monthlyPriceSchedule:[{effectiveMonth:'2026-01',amount:0}],bills:[{month:'2026-09',dueAmount:3000,priceSnapshot:3000,payments:[]},{month:'2026-10',dueAmount:0,payments:[]}],...o});

// K1 Urdu/comma/placeholder money in balance
check('K1',()=>computeLedgerBalance({id:'k1',bills:[{month:'2026-10',dueAmount:'۳,۰۰۰',concessionAmount:'Not set',payments:[{id:'p1',date:'2026-10-06',amount:'۱,۵۰۰'}]}]}).balanceCents===150000);
// K2 voided spellings, 'false' live
check('K2',()=>computeLedgerBalance({id:'k2',bills:[{month:'2026-10',dueAmount:3000,payments:[
 {id:'p1',date:'2026-10-01',amount:1000,voided:'false'},
 {id:'p2',date:'2026-10-02',amount:2000,voided:'true'},
 {id:'p3',date:'2026-10-03',amount:500,voided:'yes'}]}]}).balanceCents===200000);
// K3 duplicate payment id across bills once + flagged
check('K3',()=>{const c={id:'k3',bills:[
 {month:'2026-09',dueAmount:1000,payments:[{id:'dup',date:'2026-09-05',amount:1000}]},
 {month:'2026-10',dueAmount:1000,payments:[{id:'dup',date:'2026-10-05',amount:1000}]}]};
 const bal=computeLedgerBalance(c).balanceCents;
 const rep=runKhataDoctor({customers:[c]},{cache:buildKhataDoctorCache({customers:[c]})});
 return bal===100000 && rep.customers[0].issues.some(i=>i.code==='duplicate-payment-id');});
// K4 negative fees/waivers never inflate due
check('K4',()=>{const l=computeLedgerBalance({id:'k4',bills:[{month:'2026-10',dueAmount:3000,lateFee:-500,concessionAmount:-500,referralCreditAmount:-500,payments:[]}]});
 return l.balanceCents===300000 && l.concessionsCents===0 && l.referralCreditsCents===0;});
// K5 corrupt scan: Urdu/placeholder not corrupt, boolean corrupt; repair keeps Urdu due
check('K5',()=>{const c={id:'k5',bills:[{month:'2026-10',dueAmount:'۳۰۰۰',lateFee:'Not set',concessionAmount:true,payments:[]}]};
 const rep=runKhataDoctor({customers:[c]},{cache:buildKhataDoctorCache({customers:[c]})});
 const nan=rep.customers[0].issues.filter(i=>i.code==='nan-value');
 const fixed=repairKhataDoctor({customers:[JSON.parse(JSON.stringify(c))]}).state.customers[0].bills[0];
 return nan.length===1 && nan[0].field==='concessionAmount' && fixed.dueAmount==='۳۰۰۰' && fixed.concessionAmount===0;});
// K6 settlement canonical id, duplicate refs once, Urdu settled over-amount
check('K6',()=>{const c={id:'k6',bills:[{month:'2026-10',dueAmount:3000,payments:[{id:'p1',date:'2026-10-06',amount:1500,settlementIds:[' 123 ','123',123],shopSettledAmount:'۲,۰۰۰'}]}]};
 const rep=runKhataDoctor({customers:[c]},{settlements:[{id:123}],cache:buildKhataDoctorCache({customers:[c]})});
 const codes=rep.customers[0].issues.map(i=>i.code);
 return !codes.includes('settlement-ref-missing') && codes.filter(x=>x==='settlement-over-amount').length===1;});
// K7 plan counters Urdu digits ok, fractional flagged
check('K7',()=>{const a={id:'k7a',bills:[],installmentPlans:[{id:'p1',totalMonths:'۴',monthsBilled:'۱',monthsPaid:'۰'}]};
 const b={id:'k7b',bills:[],installmentPlans:[{id:'p2',totalMonths:4,monthsBilled:1,monthsPaid:0.5}]};
 const rep=runKhataDoctor({customers:[a,b]},{cache:buildKhataDoctorCache({customers:[a,b]})});
 return !rep.customers[0].issues.some(i=>i.code==='plan-range') && rep.customers[1].issues.some(i=>i.code==='plan-range');});
// K8 non-array guards + invalid cache date no throw
check('K8',()=>{const c={id:'k8',bills:'junk',installmentPlans:'junk'};
 const bal=computeLedgerBalance(c).balanceCents;
 const c2={id:'k8b',bills:[{month:'2026-10',dueAmount:1000,amountHistory:'junk',kistLines:'junk',payments:'junk'}]};
 const rep=runKhataDoctor({customers:[c,c2]},{});
 const cache=buildKhataDoctorCache({customers:[c]},'not-a-date');
 return bal===0 && rep.summary.customersChecked===2 && typeof cache.updatedAt==='string';});

// R1 blank/placeholder price is unset, not zero
check('R1',()=>{const r=cust({packagePrice:' ',monthlySellingAmount:'Not set',monthlyPriceSchedule:[]});
 const rows=buildRevenueLeakAudit({customers:[r]},TODAY);
 return recordedPackagePrice(r)===null && !rows.some(x=>x.flag==='zero-rate') && rows.some(x=>x.flag==='missing-selling-amount');});
// R2 Urdu zero price flags, Urdu cost recorded
check('R2',()=>{const r=zero({packagePrice:'۰',monthlySellingAmount:'۰',monthlyPurchaseCost:'۱۰۰۰'});
 const rows=buildRevenueLeakAudit({customers:[r]},TODAY);
 return rows.some(x=>x.flag==='zero-rate') && !rows.some(x=>x.flag==='missing-provider-cost');});
// R3 archived/free spellings + archived status excluded
check('R3',()=>buildRevenueLeakAudit({customers:[
 zero({id:'a',archived:'true'}),zero({id:'b',isFreeConnection:'yes'}),zero({id:'c',serviceStatus:'archived'})]},TODAY).length===0);
// R4 duplicate customer id once in audit + summary
check('R4',()=>{const rows=buildRevenueLeakAudit({customers:[zero(),zero()]},TODAY);
 const s=buildRevenueLeakSummary([...rows,...rows]);
 return rows.filter(x=>x.flag==='zero-rate').length===1 && s.zeroRateCount===1 && s.count===rows.length;});
// R5 blank/placeholder/boolean selling+cost missing
check('R5',()=>{const a=cust({id:'a',monthlySellingAmount:'   ',monthlyPurchaseCost:' '});
 const b=cust({id:'b',customerNumber:2,monthlySellingAmount:'Not set',monthlyPurchaseCost:true});
 const rows=buildRevenueLeakAudit({customers:[a,b]},TODAY);
 return ['a','b'].every(id=>rows.some(x=>x.customerId===id&&x.flag==='missing-selling-amount')&&rows.some(x=>x.customerId===id&&x.flag==='missing-provider-cost'));});
// R6 Urdu bill month counts as current priced bill
check('R6',()=>{const expired=cust({id:'e',paused:true,pauseStartDate:'2026-09-01',autoResumeDate:'2026-10-15',packagePrice:2500,monthlySellingAmount:2500,
   bills:[{month:'۲۰۲۶-۱۰',dueAmount:2500,priceSnapshot:2500,payments:[]}]});
 const rows=buildRevenueLeakAudit({customers:[expired]},TODAY);
 const active=cust({id:'f',customerNumber:9,bills:[{month:'۲۰۲۶-۱۰',dueAmount:3000,payments:[]}]});
 const rows2=buildRevenueLeakAudit({customers:[active]},TODAY);
 return rows.length===1 && rows[0].flag==='expired-pause' && rows[0].estimatedMonthlyLeakage===null && rows2.length===0;});
// R7 placeholder name not identifiable; bidi stripped from name
check('R7',()=>{const ghost=cust({id:null,customerNumber:null,name:'Not set',monthlySellingAmount:null,monthlyPurchaseCost:null});
 const dirty=cust({id:'d',customerNumber:7,name:'\u202eTest\u200b Customer',monthlySellingAmount:null});
 const rows=buildRevenueLeakAudit({customers:[ghost,dirty]},TODAY);
 return rows.length>0 && rows.every(x=>x.customerId==='d') && rows[0].customerName==='Test Customer';});

// M1 invalid months dropped
check('M1',()=>{const out=sanitizeMonthlyClosingNotes({'2026-13':{note:'bad'},'2026-00':{note:'bad'},'2026-10':{note:'ok',savedAt:'s'}});
 return Object.keys(out).length===1 && out['2026-10'].note==='ok';});
// M2 Urdu month canonical, duplicate canonical latest savedAt wins, get/set fold
check('M2',()=>{const out=sanitizeMonthlyClosingNotes({'۲۰۲۶-۱۰':{note:'urdu',savedAt:'2026-10-02T00:00:00.000Z'},'2026-10':{note:'ascii',savedAt:'2026-10-01T00:00:00.000Z'}});
 const set=setMonthlyClosingNote({},' ۲۰۲۶-۱۱ ','new',new Date('2026-11-01T00:00:00Z'));
 return Object.keys(out).length===1 && out['2026-10'].note==='urdu' && getMonthlyClosingNote(out,' ۲۰۲۶-۱۰ ')==='urdu' && set['2026-11'].note==='new';});
// M3 placeholder/invisible note dropped, ZWNJ preserved, bidi stripped
check('M3',()=>{const out=sanitizeMonthlyClosingNotes({'2026-10':{note:'Not set'},'2026-11':{note:'\u200b\u202e'},'2026-12':{note:'\u202eمی\u200cخواہم'}});
 return !out['2026-10'] && !out['2026-11'] && out['2026-12'].note==='می\u200cخواہم';});
// M4 legacy string entry accepted
check('M4',()=>{const out=sanitizeMonthlyClosingNotes({'2026-10':'plain note'});
 return out['2026-10']?.note==='plain note' && out['2026-10']?.savedAt==='';});
// M5 referenceDate ISO string / epoch honoured
check('M5',()=>{const a=setMonthlyClosingNote({},'2026-11','x','2026-11-01T00:00:00.000Z');
 const b=setMonthlyClosingNote({},'2026-11','x',Date.parse('2026-11-02T00:00:00.000Z'));
 return a['2026-11'].savedAt==='2026-11-01T00:00:00.000Z' && b['2026-11'].savedAt==='2026-11-02T00:00:00.000Z';});
