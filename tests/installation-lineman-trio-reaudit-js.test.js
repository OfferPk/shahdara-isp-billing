import test from 'node:test';
import assert from 'node:assert/strict';
import * as pay from '../lineman-payout-slip.js';
import * as sc from '../lineman-scorecard.js';
import * as sh from '../lineman-sheet-print.js';
import * as core from '../core.js';

// Slot 6 Installation lineman trio re-audit pins (18 fixes).
// Pattern-fake dummy data only; no stored record/amount/schema changed.
const FIX={linemanName:'Fake One',month:'2026-01',paidDate:'2026-01-31',baseSalary:10000,installCount:1,installRate:500,visitCount:0,visitRate:0,bonuses:0,advances:0};
const REF=new Date('2026-01-20T12:00:00Z');
const ticket=(id,status,resolvedAt,extra={})=>({id,customerId:'c1',customerName:'Fake Cust',complaintId:'',faultPreset:'Fiber Cut / Splice Loss',technician:'Fake One',priority:'Normal',status,resolvedAt,createdAt:'2026-01-02T09:00',note:'',materialsUsed:[],billingType:'free',...extra});
const complaint=(id,status,resolvedAt,extra={})=>({id,customerId:'c1',customerName:'Fake Cust',zone:'',issueCategory:'Fiber Cut',reportedAt:'2026-01-02T09:00',resolvedAt,downtimeHours:2,status,resolutionNote:'',createdAt:'2026-01-02T09:00',...extra});
const day=(date,outflows)=>({date,closed:false,outflows});
const out=(id,amount,category='Petrol / Bike Fuel')=>({id,category,amount,lineman:'Fake One',note:''});
function sheetState(stamp={},mohalla='Fake Zone',bills=[['2025-12',2000],['2026-01',1500]]){
 let state=core.createInitialState([]);
 state=core.addCustomer(state,'Fake Customer',new Date('2026-01-15T12:00:00Z'),{mohalla});
 const cust=state.customers[state.customers.length-1];
 for(const [m,amt] of bills) state=core.saveBillMonth(state,cust.id,{month:m,dueAmount:amt,status:'pending'},new Date('2026-01-15T12:00:00Z'));
 Object.assign(state.customers.find(x=>x.id===cust.id),stamp);
 return state;
}
const rows=s=>s.zones.flatMap(z=>z.rows.map(r=>({zone:z.label,...r})));
const chk=(n,f)=>test(n,()=>assert.ok(f()));
chk('1 compound placeholder name',()=>['(unknown)','unknown worker','N/A.','not-set'].every(n=>{try{pay.buildLinemanPayout({...FIX,linemanName:n});return false}catch{return true}})&&pay.sanitizeLinemanPayouts([{...FIX,linemanName:'unknown worker'}]).length===0);
chk('2 tatweel identity',()=>pay.linemanNameSlug('Fake\u0640 One')==='fake-one'&&pay.sanitizeLinemanPayouts([{...FIX},{...FIX,linemanName:'Fake\u0640 One'}]).length===1&&sc.linemanNameKey('Fake\u0640 One')===sc.linemanNameKey('Fake One'));
chk('3 slash payout month/date',()=>{const s=pay.buildLinemanPayout({...FIX,month:'2026/01',paidDate:'2026/01/31'});return s.month==='2026-01'&&s.paidDate==='2026-01-31'&&s.id==='LP-fake-one-2026-01'});
chk('4 absurd year',()=>pay.sanitizeLinemanPayouts([{...FIX,month:'9999-12',paidDate:'9999-12-31'}]).length===0&&pay.sanitizeLinemanPayouts([{...FIX,month:'0001-01',paidDate:'0001-01-31'}]).length===0&&sc.normalizeScorecardMonth('9999-12',REF)==='2026-01'&&sh.buildZoneDefaulterSheet(sheetState(),{month:'9999-12',referenceDate:REF}).month==='2026-01');
chk('5 paidFromDrawer explicit true',()=>['true',1,'yes','ہاں'].every(v=>pay.buildLinemanPayout({...FIX,paidFromDrawer:v}).paidFromDrawer===true)&&['false',0,'no'].every(v=>pay.buildLinemanPayout({...FIX,paidFromDrawer:v}).paidFromDrawer===false));
chk('6 delete canonical id',()=>{const s=pay.buildLinemanPayout(FIX);return [' '+s.id+' ',s.id.toLowerCase(),'ＬＰ-fake-one-2026-01'].every(id=>pay.deleteLinemanPayout([s],id).length===0)});
chk('7 prefill grouping',()=>pay.buildLinemanPayoutPrefill({month:'2026-01',roznamchaDays:[{date:'2026-01-02',outflows:[{lineman:'Fake One'},{lineman:'Fake One'},{lineman:'fake one'},{lineman:'fake one'},{lineman:'fake\u0640 one'},{lineman:'Other Fake'},{lineman:'Other Fake'},{lineman:'Other Fake'},{lineman:'Other Fake'}]}]}).linemanName.toLowerCase().replace('\u0640','')==='fake one');
chk('8 createdAt/header junk',()=>{const s=pay.sanitizeLinemanPayouts([{...FIX,createdAt:'not-a-date'}])[0];const html=pay.buildLinemanPayoutSlipHtml(FIX,{businessName:'N/A',generatedDate:'garbage-date'});return s.createdAt===''&&html.includes('>Shahdara ISP<')&&!html.includes('garbage-date')});
chk('9 throwing getter',()=>{const bad={};Object.defineProperty(bad,'linemanName',{enumerable:true,get(){throw new Error('x')}});const badT={};Object.defineProperty(badT,'technician',{enumerable:true,get(){throw new Error('x')}});const badC={};Object.defineProperty(badC,'id',{enumerable:true,get(){throw new Error('x')}});const st=sheetState();st.customers.push(badC);return pay.sanitizeLinemanPayouts([bad,FIX]).length===1&&sc.buildLinemanScorecards({tickets:[badT,ticket('TKT-1','Resolved','2026-01-05T10:00')]},'2026-01')[0]?.ticketsResolved===1&&sc.countNewConnections([badC,{id:1,connectionDate:'2026-01-05'}],'2026-01')===1&&rows(sh.buildZoneDefaulterSheet(st,{month:'2026-01',referenceDate:REF})).length===1});
chk('10 status trailing dot',()=>{const a=sc.buildLinemanScorecards({tickets:[ticket('TKT-1','Resolved.','2026-01-05T10:00')]},'2026-01')[0];const b=sc.buildLinemanScorecards({complaints:[complaint('CMP-1','Resolved.','2026-01-05T10:00',{resolvedByLineman:'Fake One'})]},'2026-01')[0];return a.ticketsResolved===1&&a.ticketsOpen===0&&b.complaintsResolved===1});
chk('11 slash scorecard dates',()=>sc.buildLinemanScorecards({tickets:[ticket('TKT-1','Resolved','2026/01/05T10:00')]},'2026-01')[0]?.ticketsResolved===1&&sc.buildLinemanScorecards({roznamchaDays:[day('2026/01/05',[out('o1',100)])]},'2026-01')[0]?.pettyCashSpent===100&&sc.countNewConnections([{id:1,connectionDate:'2026/01/05'}],'2026-01')===1&&sc.buildCollectorScorecards({customers:[{id:1,bills:[{payments:[{id:'p1',date:'2026/01/05',amount:500,method:'Cash at Testpoint shop'}]}]}]},'2026-01')[0]?.cashCollected===500);
chk('12 duplicate outflow id',()=>sc.buildLinemanScorecards({roznamchaDays:[day('2026-01-05',[out('o1',100)]),day('2026-01-06',[out('O1',100)])]},'2026-01')[0]?.pettyCashSpent===100);
chk('13 sheet canonical id',()=>{const st=sheetState({id:1});st.customers.push({...st.customers[0],id:'001',mohalla:'Other Zone'});const st2=sheetState({id:'C1'});st2.customers.push({...st2.customers[0],id:'c1',mohalla:'Other Zone'});return rows(sh.buildZoneDefaulterSheet(st,{month:'2026-01',referenceDate:REF})).length===1&&rows(sh.buildZoneDefaulterSheet(st2,{month:'2026-01',referenceDate:REF})).length===1});
chk('14 compound placeholder zone',()=>['unknown zone','not set','(unknown)'].every(m=>rows(sh.buildZoneDefaulterSheet(sheetState({},m),{month:'2026-01',referenceDate:REF}))[0]?.zone==='Unassigned')&&rows(sh.buildZoneDefaulterSheet(sheetState(),{month:'2026-01',referenceDate:REF,zone:'unknown zone'})).length===1);
chk('15 huge sheet money capped',()=>{const r2=rows(sh.buildZoneDefaulterSheet(sheetState({},'Fake Zone',[['2026-01',1e15]]),{month:'2026-01',referenceDate:REF}))[0];const html=sh.generateZoneSheetPrintHtml({sheet:{month:'2026-01',zones:[{label:'Fake Zone',totals:{count:1,arrears:0,currentMonthDue:0,totalDue:1e15},rows:[{name:'Fake',totalDue:1e15,arrears:0,currentMonthDue:0}]}],totals:{count:1,arrears:0,currentMonthDue:0,totalDue:1e15}}});return r2.totalDue===0&&Number.isFinite(r2.totalDue)&&!html.includes('1,000,000,000,000,000')});
chk('16 placeholder phone/package',()=>{const r=rows(sh.buildZoneDefaulterSheet(sheetState({phone:'N/A',alternatePhone:'0300-1111111',packageSpeed:'unknown',packageName:'Fake Pack'}),{month:'2026-01',referenceDate:REF}))[0];return r.phone==='0300-1111111'&&r.packageName==='Fake Pack'});
chk('17 slash sheet month/cancellation',()=>{const s=sh.buildZoneDefaulterSheet(sheetState(),{month:'2025/12',referenceDate:REF});const r=rows(s)[0];return s.month==='2025-12'&&r.arrears===0&&r.currentMonthDue===3500&&rows(sh.buildZoneDefaulterSheet(sheetState({cancellationDate:'2026/01/10'}),{month:'2026-01',referenceDate:REF})).length===0});
chk('18 print format/lang case',()=>{const sheet=sh.buildZoneDefaulterSheet(sheetState(),{month:'2026-01',referenceDate:REF});return sh.generateZoneSheetPrintHtml({sheet,format:'THERMAL',lang:'UR'}).includes('80mm')&&sh.generateZoneSheetPrintHtml({sheet,format:'a4',lang:'UR'}).includes('کسٹمر')&&sh.generateZoneSheetPrintHtml({sheet,format:' thermal ',lang:'en'}).includes('80mm')});
