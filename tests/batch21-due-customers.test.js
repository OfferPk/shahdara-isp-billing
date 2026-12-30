import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isSecretCsvHeader, getCustomerTotalCollections, generateCsvContent } from '../form-validation.js';
import { recoveryPhoneLines } from '../owner-ui.js';
const src=(f)=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('batch21 secret guard wider, verdict safe',()=>{
 for(const h of ['passcode','loginPass','userPass','wifiSecret','psk','routerPsk','پاسورڈ','credential']) assert.equal(isSecretCsvHeader(h),true,h);
 assert.equal(isSecretCsvHeader('Conditional Pass'),false);
 const csv=generateCsvContent(['name','passcode','verdict'],[{name:'Pattern Fake',passcode:'x',verdict:'Conditional Pass'}]);
 assert.ok(!csv.includes('passcode')); assert.ok(csv.includes('Conditional Pass'));
});
test('batch21 duplicate month collections once',()=>{
 const c={bills:[{month:'2026-12',payments:[{id:'p-dec',amount:1000,date:'2026-12-05',method:'Cash'}]},{month:'2026-12',payments:[{id:'p-dec',amount:1000,date:'2026-12-05',method:'Cash'}]},{month:'2026-11',payments:[{id:'p-nov',amount:500,date:'2026-11-05',method:'Cash'}]}]};
 assert.equal(getCustomerTotalCollections(c),1500);
});
test('batch21 customerPhone fallback line',()=>{
 const lines=recoveryPhoneLines({customerPhone:'03001234567'});
 assert.equal(lines.length,1); assert.equal(lines[0].value,'03001234567');
});
test('batch21 source pins',()=>{
 assert.ok(src('app.js').includes("const fieldScopedSearch = customerQuery.trim() !== '';"));
 assert.ok(src('roster-scale.js').includes("safeGet(customer, 'archived') === false"));
 assert.ok(src('owner-insights.js').includes("customer.area"));
 assert.ok(src('owner-ui.js').includes('due_waada_remaining_now'));
 assert.ok(src('owner-ui.js').includes('canonical ASCII'));
});
