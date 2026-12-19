// Customers delete-clean/emergency re-audit. Pattern-fake only.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as D from '../customer-delete-clean-check.js';
import * as E from '../customer-emergency-contact.js';
const check=(n,name,fn)=>test(`${n}. ${name}`,()=>assert.ok(fn()));
check(1,'delete placeholder id never clean',()=>D.customerDeleteCleanCheck({id:'unknown',bills:[],manualBaqaya:[]},{duesCents:0,baqayaOutstandingCents:0}).clean===false);
check(2,'delete leading-zero bill/payment/baqaya dedupe',()=>{const r=D.customerDeleteCleanCheck({id:'1',bills:[{id:'0042',payments:[{id:'007'}]},{id:'42',payments:[{id:'7'}]}],manualBaqaya:[{id:'009'},{id:'9'}]},{duesCents:0,baqayaOutstandingCents:0});return r.billCount===1&&r.paymentCount===1&&r.baqayaEntryCount===1;});
check(3,'delete placeholder bill ids each count',()=>D.customerDeleteCleanCheck({id:'1',bills:[{id:'undefined',payments:[]},{id:'undefined',payments:[]}],manualBaqaya:[]},{duesCents:0,baqayaOutstandingCents:0}).billCount===2);
check(4,'refusal has-dues zero still named',()=>D.customerDeleteRefusalText({reasons:['has-dues'],billCount:0,paymentCount:0,baqayaEntryCount:0,duesCents:0,baqayaOutstandingCents:0}).includes('money is still due'));
check(5,'refusal has-baqaya no entry named',()=>D.customerDeleteRefusalText({reasons:['has-baqaya'],billCount:0,paymentCount:0,baqayaEntryCount:0,duesCents:0,baqayaOutstandingCents:0}).includes('manual baqaya is still'));
check(6,'emergency leading-zero lookup',()=>E.customerEmergencyContactForCustomer([{id:'e1',customerId:'0042',name:'A',phone:'03000000000'}],'42')?.name==='A');
check(7,'emergency leading-zero duplicate customer once',()=>E.normalizeCustomerEmergencyContactList([{id:'e1',customerId:'0042',name:'A',phone:'03000000000'},{id:'e2',customerId:'42',name:'B',phone:'03000000001'}]).length===1);
check(8,'relationship undefined placeholder cleared',()=>E.normalizeCustomerEmergencyContact({id:'e1',customerId:'42',name:'A',relationship:'undefined',phone:'03000000000'}).relationship==='');
check(9,'urdu placeholder name punctuation refused',()=>E.normalizeCustomerEmergencyContact({id:'e1',customerId:'42',name:'نامعلوم۔',phone:'03000000000'})===null);
check(10,'load wrapper single contact object',()=>E.loadCustomerEmergencyContactList({getItem:()=>JSON.stringify({contacts:{id:'e1',customerId:'42',name:'A',phone:'03000000000'}})}).length===1);
check(11,'load double-encoded list + placeholder heading fallback',()=>E.loadCustomerEmergencyContactList({getItem:()=>JSON.stringify(JSON.stringify([{id:'e1',customerId:'42',name:'A',phone:'03000000000'}]))}).length===1&&E.customerEmergencyContactSectionHtml({id:'42'},[],{heading:'unknown'}).includes('Emergency contact'));
