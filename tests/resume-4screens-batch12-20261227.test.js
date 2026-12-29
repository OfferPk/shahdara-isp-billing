import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, addCustomer, updateCustomerProfile, findPhoneConflicts, normalizePhoneKey } from '../core.js';
import { buildInstallationKpiExtras } from '../installation-cost.js';
import { quickPhoneRows } from '../quick-add.js';
import { profileInvestmentBreakdown } from '../profile-profit.js';
import { normalizeSaveConfirmationSummary, saveConfirmationSummaryLines } from '../save-confirmation-summary.js';
import { TRANSLATIONS } from '../nav-language.js';
const read=(n)=>readFileSync(new URL(`../${n}`,import.meta.url),'utf8');

test('Batch12 wireCost save round-trip + breakdown',()=>{
  let s=createInitialState([]); s=addCustomer(s,'Fake One',new Date('2026-12-27'),{wireCost:1500});
  const id=s.customers[0].id; assert.equal(s.customers[0].wireCost,1500);
  s=updateCustomerProfile(s,id,{wireCost:2000,routerPrice:5000});
  assert.equal(s.customers[0].wireCost,2000);
  const b=profileInvestmentBreakdown(s.customers[0]); assert.equal(b.wire,2000); assert.equal(b.total,7000);
});
test('Batch12 KPI extras one source, recorded unified',()=>{
  const x=buildInstallationKpiExtras([
    {id:1,connectionFee:10000,routerPrice:5000},
    {id:2,wireCost:2000},
    {id:3,connectionFee:0,routerPrice:0},
    {id:4}]);
  assert.equal(x.totalCostAll,7000); assert.equal(x.net,3000); assert.equal(x.marginPct,30);
  assert.equal(x.recordedCount,3); assert.equal(x.customersWithCost,2); assert.equal(x.customersMissingCost,2);
});
test('Batch12 whatsappPhone done + duplicate across fields',()=>{
  const q=quickPhoneRows([{id:1,customerNumber:1,whatsappPhone:'0300 1234567'},{id:2,customerNumber:2}],normalizePhoneKey);
  assert.equal(q.pending,1);
  const c=findPhoneConflicts([{id:'9',name:'Fake Nine',whatsappPhone:'0300 1234567'}],'+92 300 1234567',{excludeCustomerId:9});
  assert.equal(c.length,0);
  assert.equal(findPhoneConflicts([{id:9,name:'Fake Nine',alternatePhone:'0300 1234567'}],'03001234567').length,1);
});
test('Batch12 confirm summary carries payment date',()=>{
  const s=normalizeSaveConfirmationSummary({customerName:'Fake One',amount:3000,method:'Cash',billMonth:'2026-12',paymentDate:'2026-12-20'});
  assert.equal(s.paymentDate,'2026-12-20');
  assert.ok(saveConfirmationSummaryLines(s).some(l=>l.label==='Payment date'&&l.value==='2026-12-20'));
});
test('Batch12 wiring pins',()=>{
  const app=read('app.js'),qc=read('nav-quick-collect.js'),due=read('owner-ui.js');
  assert.ok(app.includes("setMoney('#installationsKpiCost', extras.totalCostAll)"));
  assert.ok(app.includes('qaUnsaved'));
  assert.ok(qc.includes('buildSameNameIndex(getState()?.customers).has(activeCustomerId)'));
  assert.ok(qc.includes('amountVal > QUICK_COLLECT_AMOUNT_CAP')); // Batch19 named cap, same 999999
  assert.ok(due.includes('findPhoneConflicts(getState().customers'));
  assert.ok(app.includes('newCustToggleWired')); // Batch17 toggle wiring supersedes the open-only pin
  assert.ok(TRANSLATIONS.en.qc_amount_too_large&&TRANSLATIONS.ur.qc_amount_too_large);
  assert.equal(Object.keys(TRANSLATIONS.en).length,Object.keys(TRANSLATIONS.ur).length);
});
