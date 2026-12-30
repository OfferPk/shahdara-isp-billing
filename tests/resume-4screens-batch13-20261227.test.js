import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quickCollectDraftDetail } from '../nav-quick-collect.js';
import { recoveryChargesFor } from '../owner-ui.js';
import { createWhatsAppFollowupDraft } from '../profile-ui.js';
import { calculateDashboardKpis } from '../dashboard.js';
import { calculateDashboard, buildMonthlyClosingSnapshot } from '../core.js';
import { TRANSLATIONS } from '../nav-language.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import { addSpeedBoost } from '../speed-addon.js';
const read=(n)=>readFileSync(new URL(`../${n}`,import.meta.url),'utf8');

test('Batch13 QC draft detail amount+split+time, empty hides amount',()=>{
  const savedAt=new Date('2026-12-27T19:04:00+05:00').getTime();
  const d=quickCollectDraftDetail({savedAt,fields:{amount:'1500'}});
  assert.match(d,/1,500/); assert.ok(d.length>10);
  const split=quickCollectDraftDetail({savedAt,fields:{amount:'1500',split:true,splitAmount:'500'}});
  assert.match(split,/2,000/); assert.match(split,/1,500/); assert.match(split,/500/);
  const empty=quickCollectDraftDetail({savedAt,fields:{amount:''}});
  assert.doesNotMatch(empty,/Not set|PKR 0/);
  assert.equal(quickCollectDraftDetail({savedAt:NaN,fields:{amount:'0'}}),'');
  assert.equal(quickCollectDraftDetail(null),'');
});
test('Batch13 Due charges helper ticket+boost, damaged zero',()=>{
  let customer={id:'c7',speedBoosts:[]};
  customer=addSpeedBoost({customers:[customer]},'c7',{boostMbps:15,durationDays:10,addonFeePKR:300,startDate:'2026-12-20'}).state.customers[0];
  const created=createTicket({customerId:'c7',customerName:'Fake Seven',faultPreset:'Fiber Cut / Splice Loss',technician:'Fake Tech'},[]);
  const tickets=resolveTicket([created],created.id,{materialsUsed:[{key:'patch-cord',qty:1,amount:500}],billingType:'billed',referenceDate:new Date('2026-12-27T12:00:00+05:00')});
  assert.deepEqual(recoveryChargesFor(customer,tickets),{ticket:500,boost:300,total:800});
  assert.deepEqual(recoveryChargesFor(null,null),{ticket:0,boost:0,total:0});
});
test('Batch13 Due draft breakdown lines only when pending',()=>{
  const base={outstanding:2800,previousBalance:800,dueDate:'2026-12-05',packageName:'5 Mbps'};
  const withCharges=createWhatsAppFollowupDraft('03001234567',{name:'Fake One'},{...base,ticketCharges:500,boostCharges:300},'friendly');
  assert.match(withCharges.message,/Ticket charges pending: PKR 500/);
  assert.match(withCharges.message,/Boost charges pending: PKR 300/);
  const plain=createWhatsAppFollowupDraft('03001234567',{name:'Fake One'},base,'friendly');
  assert.doesNotMatch(plain.message,/charges pending/);
});
test('Batch13 Dashboard KPI snapshot reuse parity',()=>{
  const customers=[];for(let i=1;i<=5;i++)customers.push({id:i,customerNumber:i,name:'Fake '+i,packageSpeed:'5 Mbps',monthlySellingAmount:2000,bills:[{month:'2026-12',dueAmount:2000,dueDate:'2026-12-05',payments:[]}]});
  const state={customers};const ref=new Date('2026-12-27T12:00:00+05:00');
  const totals=calculateDashboard(state,ref);
  const currentCash=buildMonthlyClosingSnapshot(state,totals.currentMonth,ref);
  assert.deepEqual(calculateDashboardKpis(state,ref,{totals,currentCash}),calculateDashboardKpis(state,ref));
});
test('Batch13 wiring pins + i18n parity',()=>{
  const app=read('app.js'),qc=read('nav-quick-collect.js'),due=read('owner-ui.js'),index=read('index.html'),css=read('styles.css');
  assert.ok(index.includes('class="qc-draft-detail"'));
  assert.ok(css.includes('.qc-draft-banner[hidden]{display:none}'));
  assert.ok(qc.includes('qcDraftDetailEl.textContent = quickCollectDraftDetail(draft, qcDraftPayableContext())')); // Batch29 payable context
  assert.ok(due.includes('recovery-charges-line'));
  // Batch14: charges ride the row model snapshot, no second load.
  assert.ok(due.includes('recoveryChargesByCustomer(state,loadTickets(),referenceDate)'));
  assert.ok(app.includes("calculateDashboardKpis(state, referenceDate, { totals, currentCash })"));
  assert.ok(app.includes("label.setAttribute('data-i18n', key)"));
  assert.ok(app.includes("'cust_restore_title'"));
  for(const k of ['qc_draft_detail','qc_draft_detail_time','due_total_payable','cust_restore','cust_restore_title']){
    assert.ok(TRANSLATIONS.en[k]&&TRANSLATIONS.ur[k],k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length,Object.keys(TRANSLATIONS.ur).length);
  // Chief screenshot fault: total/blocked stacked, amount wraps
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr);'));
  const tdAmount=css.slice(css.indexOf('#topDefaultersModal .td-balance-amount'));
  assert.ok(tdAmount.slice(0,300).includes('white-space: normal'));
});
