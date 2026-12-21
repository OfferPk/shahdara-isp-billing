// Dues statement/suspension/clearance re-audit: damaged/imported
// shapes must not hide a payment, double a record, or invent one.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as st from '../statement-draft.js';
import * as su from '../suspension-records.js';
import * as cl from '../clearance-noc-slip.js';
const evil = (key, base) => { const e = { ...base }; Object.defineProperty(e, key, { get() { throw new Error('x'); } }); return e; };
const susp = (o = {}) => ({ id: 'S-101', customerId: 'C-76', customerName: 'Test Customer', suspensionDate: '2026-01-05', reason: 'non_payment', status: 'open', arrearsAmount: 1500, mohalla: 'Bani', ...o });
const checks = [
 ['1 stmt money currency/fullwidth/space, hex refused', () => {
   const s = st.buildMonthlyStatement({customerId:'c1',month:'2026-01',bills:[{month:'2026-01',dueAmount:'PKR 3,000/-',lateFee:'Rs. １００'}],payments:[{date:'2026-01-05',amount:'1 500'}]});
   return s.charges===3100 && s.paymentsReceived===1500 && st.formatStatementAmount('PKR 1,500')==='PKR 1,500' && st.formatStatementAmount('0x10')==='' && st.formatStatementAmount(true)===''; }],
 ['2 stmt gone payment status/state/deletedAt/haan, nahi live', () => {
   const s = st.buildMonthlyStatement({customerId:'c1',month:'2026-01',bills:[{month:'2026-01',dueAmount:5000}],payments:[
     {date:'2026-01-03',amount:1000,status:'voided'},{date:'2026-01-04',amount:1000,state:'Cancelled.'},
     {date:'2026-01-05',amount:1000,deletedAt:'2026-01-06'},{date:'2026-01-07',amount:1000,voided:'haan'},
     {date:'2026-01-08',amount:2000,voided:'nahi',status:'active'}]});
   return s.paymentsReceived===2000 && s.voidedCount===4; }],
 ['3 stmt compound placeholder id/name/channel/method', () =>
   st.buildMonthlyStatement({customerId:'N/A.',month:'2026-01',bills:[],payments:[]})===null &&
   st.buildMonthlyStatement({customerId:'c1',customerName:'(unknown)',month:'2026-01',bills:[],payments:[{date:'2026-01-05',amount:100,method:'not-set!'}]}).customerName==='—' &&
   st.buildMonthlyStatement({customerId:'c1',month:'2026-01',bills:[],payments:[{date:'2026-01-05',amount:100,method:'not-set!'}]}).payments[0].method==='' &&
   st.logStatementSent([],{customerId:'c1',month:'2026-01',sentAt:'2026-01-10',channel:'N/A.'})[0].channel==='whatsapp'],
 ['4 stmt canonical id leading-zero/fullwidth log', () => {
   const log = st.logStatementSent([],{customerId:'０１０１',month:'2026-01',sentAt:'2026-01-10',channel:'WhatsApp.'});
   const log2 = st.logStatementSent(log,{customerId:101,month:'2026-01',sentAt:'2026-01-10',channel:'whatsapp'});
   return log[0].customerId==='101' && log2.length===1 && st.findStatementSends(log,'0101','2026-01').length===1; }],
 ['5 stmt getter guard bill/payment/log', () => { try {
   const s = st.buildMonthlyStatement({customerId:'c1',month:'2026-01',bills:[evil('dueAmount',{month:'2026-01'}),{month:'2026-01',dueAmount:1000}],payments:[evil('amount',{date:'2026-01-05'}),{date:'2026-01-06',amount:500}]});
   return s.charges===1000 && s.paymentsReceived===500 && st.findStatementSends([evil('customerId',{month:'2026-01'})],'c1','2026-01').length===0;
 } catch { return false; } }],
 ['6 stmt dot/slash month/date/datetime, strict validator pinned', () => {
   const s = st.buildMonthlyStatement({customerId:'c1',month:'2026.01',bills:[{month:'2026/01',dueAmount:3000}],payments:[{date:'2026.01.05',amount:1000},{date:'2026/01/06T10:00',amount:500}]});
   return s && s.month==='2026-01' && s.charges===3000 && s.paymentsReceived===1500 && st.isValidStatementDate('2026.01.05')===false && st.buildMonthlyStatement({customerId:'c1',month:'2026.13',bills:[],payments:[]})===null; }],
 ['7 stmt variant punct/urdu-script + hasBill false spelling', () =>
   st.normalizeStatementVariant('urdu.')==='urdu' && st.normalizeStatementVariant('اردو')==='urdu' &&
   st.buildStatementDraftText({month:'2026-01',customerName:'Test',openingBalance:0,charges:0,paymentsReceived:0,closingBalance:0,hasBill:'false'}).text.includes('koi bill jari nahi')],
 ['8 stmt tatweel/VS name clean + label placeholder fallback', () => {
   const s = st.buildMonthlyStatement({customerId:'c1',customerName:'Test\u0640 Customer\uFE0F',month:'2026-01',bills:[],payments:[]});
   return s.customerName==='Test Customer' && st.statementSentText([],{notSent:'N/A.'}).includes('not sent yet') && st.statementDraftHtml([],{}).includes('unavailable'); }],
 ['9 susp money currency/fullwidth, hex refused', () =>
   su.normalizeSuspension(susp({arrearsAmount:'PKR 1,500/-'})).arrearsCents===150000 &&
   su.normalizeSuspension(susp({arrearsAmount:undefined,arrearsCents:'１５００００'})).arrearsCents===150000 &&
   su.normalizeSuspension(susp({arrearsAmount:'0x10'}))===null],
 ['10 susp gone deleted/voided + reason/status hyphen punct', () =>
   su.normalizeSuspension(susp({deletedAt:'2026-01-06'}))===null &&
   su.normalizeSuspension(susp({voided:'haan'}))===null &&
   su.normalizeSuspension(susp({state:'deleted'}))===null &&
   su.normalizeSuspension(susp({reason:'non-payment',status:'Open.'})).status==='open' &&
   su.normalizeSuspension(susp({voided:'nahi'}))!==null],
 ['11 susp compound placeholder id/customer/name/fee/mohalla', () =>
   su.normalizeSuspension(susp({id:'N/A.'}))===null &&
   su.normalizeSuspension(susp({customerId:'(unknown)'}))===null &&
   su.normalizeSuspension(susp({customerName:'Unknown.',feeReference:'not-set!',mohalla:'N/A.'})).customerName==='' &&
   su.normalizeSuspension(susp({feeReference:'not-set!'})).feeReference==='' &&
   su.normalizeSuspension(susp({mohalla:'N/A.'})).mohallaKey===null],
 ['12 susp canonical id duplicate/find/remove/upsert', () =>
   su.normalizeSuspensionList([susp(),susp({id:'s-0101.'})]).length===1 &&
   su.findSuspension([susp()],'S-0101')?.id==='S-101' &&
   su.removeSuspension([susp()],'s.101').length===0 &&
   su.upsertSuspension([susp()],susp({id:'s0101',arrearsAmount:2000})).length===1],
 ['13 susp getter guard list/normalize', () => { try {
   return su.normalizeSuspensionList([evil('id',susp()),susp({id:'S-102'})]).length===1 && su.normalizeSuspension(evil('arrearsAmount',susp()))===null;
 } catch { return false; } }],
 ['14 susp dot/slash date canonical, impossible refused', () =>
   su.normalizeSuspension(susp({suspensionDate:'2026.01.05'})).suspensionDate==='2026-01-05' &&
   su.validSuspensionDate('2026/01/05')==='2026-01-05' &&
   su.normalizeSuspension(susp({suspensionDate:'2026.02.30'}))===null],
 ['15 susp tick haan/done./checked, nahi unticked, complete idempotent', () => {
   const rec = su.normalizeSuspension(susp({checklist:{arrears_settled:'haan',fee_recorded:'done.',connection_checked:'checked'},checklistComplete:'haan'}));
   const once = su.completeChecklist([rec],'S-101'); const twice = su.completeChecklist(once,'s-0101');
   const rec2 = su.normalizeSuspension(susp({checklist:{arrears_settled:'nahi',fee_recorded:true,connection_checked:true},checklistComplete:true}));
   return rec.checklistComplete===true && twice.length===1 && twice[0].checklistComplete===true && rec2.checklist.arrears_settled===false; }],
 ['16 susp mohalla colon/tatweel canonical + filter', () =>
   su.suspensionMohallaKey('Mohalla: Bani')==='BANII' &&
   su.suspensionMohallaKey('Ba\u0640ni')==='BANII' &&
   su.suspensionsFiltered([susp()],{mohalla:'Mohalla: bani'}).length===1],
 ['17 susp CSV fullwidth formula/tatweel + summary fullwidth', () =>
   su.suspensionCsv([susp({customerName:'＝2+5'})]).includes("'＝2+5") &&
   !su.suspensionCsv([susp({customerName:'Test\u0640'})]).includes('\u0640') &&
   su.suspensionSummaryText({total:'１２',open:'３',closed:'９',openArrearsTotalCents:'１５００００'}).includes('12 suspensions')],
 ['18 clearance money currency/fullwidth, hex refused', () => {
   const fig = cl.clearanceNocFigures({id:'c1',archived:true,bills:[{month:'2026-01',dueAmount:'PKR 3,000/-',payments:[{amount:'１,０００'}]},{month:'2026-02',dueAmount:'0x10',payments:[]}]},[]);
   return fig.totalBilled===3000 && fig.totalReceived===1000 && fig.billCount===1; }],
 ['19 clearance gone payment status/state/deletedAt/haan, nahi live', () => {
   const fig = cl.clearanceNocFigures({id:'c1',archived:true,bills:[{month:'2026-01',dueAmount:5000,payments:[
     {amount:1000,status:'voided'},{amount:1000,state:'Cancelled.'},{amount:1000,deletedAt:'2026-01-06'},
     {amount:1000,voided:'haan'},{amount:2000,voided:'nahi',status:'active'}]}]},[]);
   return fig.totalReceived===2000; }],
 ['20 clearance placeholder/fullwidth number/dot dates/html currency', () => {
   const slip = cl.buildClearanceNocSlip({id:'c1',archived:true,name:'Test Customer',customerNumber:'０５１',mohalla:'N/A.',connectionDate:'2025.03.01',archivedAt:'2026/10/05',bills:[{month:'2026-09',dueAmount:1000,payments:[{amount:1000,date:'2026-09-03'}]}]},{issueDate:'2026.10.30'});
   const html = cl.generateClearanceNocSlipHtml({customerName:'Test',customerNumber:'51',mohalla:'N/A.',connectionDate:null,disconnectedDate:null,issueDate:'2026-10-30',billCount:'N/A.',lastBillMonth:'unknown.',totalBilled:'PKR 1,500',totalReceived:'１,０００',balanceDue:0,creditBalance:0,depositHeld:0,depositSettlement:null,noIspHardware:true});
   return slip && slip.customerNumber==='51' && slip.mohalla==='' && slip.connectionDate==='2025-03-01' && slip.disconnectedDate==='2026-10-05' && slip.issueDate==='2026-10-30' && !html.includes('N/A.') && html.includes('PKR 1,500'); }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
