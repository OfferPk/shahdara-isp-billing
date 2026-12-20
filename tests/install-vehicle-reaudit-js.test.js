/**
 * install-vehicle-reaudit-js.test.js — Installation vehicle-fuel /
 * fuel-efficiency / power-status re-audit pins (20 fixes).
 * Pattern-fake dummy data only.
 * Vehicle 7: placeholder identity/visit/follow-up, archived spellings,
 * fullwidth fold, canonical id, vehicle whitespace, getter safety,
 * absurd fuel/cost caps.
 * Power 7: placeholder id/site, archived spellings, fullwidth notedAt,
 * site punctuation canonical, ticket canonical/placeholder, getter
 * safety, canonical id.
 * Fuel 6: payment-id guard, archived spellings, fullwidth/Arabic
 * separator fold, getter safety, card clamps, month slash fold.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVehicleFuelList, addVehicleFuelFollowUp, findVehicleFuel, removeVehicleFuel, vehicleFuelVehicles } from '../vehicle-fuel.js';
import { normalizePowerLog, normalizePowerEntry, normalizeNotedAt, latestPowerStatePerSite, powerHistoryForSite, entriesForTicket, findPowerEntry, removePowerEntry, upsertPowerEntry } from '../power-status-log.js';
import { buildFuelEfficiency, normalizeFuelMonth, fuelEfficiencyCardHtml } from '../fuel-efficiency-tracker.js';

const base = { id:'v1', vehicle:'Bike-1', date:'2026-12-10', fuelLitres:5, cost:1000, visits:['Job A'] };
const pb = { id:'p1', site:'Main Site', state:'out', notedAt:'2026-12-10T10:00', note:'x' };
const REF = new Date('2026-12-15T00:00:00Z');
test('V1 placeholder id/vehicle/visit/followup refused', () => { assert.ok(normalizeVehicleFuelList([{...base,id:'unknown'}]).length===0 && normalizeVehicleFuelList([{...base,vehicle:'unk\u0640nown'}]).length===0 && normalizeVehicleFuelList([{...base,visits:['n/a']}]).length===0 && addVehicleFuelFollowUp([base],'v1','2026-12-11','unknown')[0].followUps.length===0); });
test('V2 archived/deleted yes/TRUE excluded', () => { assert.ok(normalizeVehicleFuelList([{...base,archived:'yes'}]).length===0 && normalizeVehicleFuelList([{...base,deleted:'TRUE'}]).length===0); });
test('V3 fullwidth date/fuel/cost fold', () => { assert.ok(normalizeVehicleFuelList([{...base,date:'２０２６-１２-１０',fuelLitres:'５',cost:'１０００'}]).length===1); });
test('V4 id case-variant duplicate once, find/remove canonical', () => { assert.ok(normalizeVehicleFuelList([base,{...base,id:'V1'}]).length===1 && !!findVehicleFuel([base],'V1') && removeVehicleFuel([base],'V1').length===0); });
test('V5 vehicle whitespace collapse one vehicle', () => { assert.ok(vehicleFuelVehicles([{...base,vehicle:'Bike  1'},{...base,id:'v2',vehicle:'Bike 1'}]).length===1); });
test('V6 getter entry no crash', () => { assert.ok((()=>{try{const e={...base};Object.defineProperty(e,'vehicle',{get(){throw new Error('x')}});return normalizeVehicleFuelList([e,base]).length===1}catch{return false}})()); });
test('V7 absurd fuel/cost refused', () => { assert.ok(normalizeVehicleFuelList([{...base,fuelLitres:1e9}]).length===0 && normalizeVehicleFuelList([{...base,costCents:Number.MAX_SAFE_INTEGER}]).length===0); });
test('P1 placeholder id/site refused', () => { assert.ok(normalizePowerLog([{...pb,id:'unknown'}]).length===0 && normalizePowerLog([{...pb,site:'n/a'}]).length===0); });
test('P2 archived/deleted yes/on excluded', () => { assert.ok(normalizePowerLog([{...pb,archived:'yes'}]).length===0 && normalizePowerLog([{...pb,deleted:'on'}]).length===0); });
test('P3 fullwidth notedAt fold', () => { assert.ok(normalizeNotedAt('２０２６-１２-１０T１０:００')==='2026-12-10T10:00'); });
test('P4 site punctuation variant one site + history lookup', () => { assert.ok(latestPowerStatePerSite([pb,{...pb,id:'p2',site:'Main-Site',state:'mains'}]).length===1 && powerHistoryForSite([pb],'main-site').length===1); });
test('P5 ticket canonical lookup, placeholder ticket null', () => { assert.ok(entriesForTicket([{...pb,ticketId:'T-1'}],'t-1').length===1 && normalizePowerEntry({...pb,ticketId:'unknown'})?.ticketId===null); });
test('P6 getter entry no crash', () => { assert.ok((()=>{try{const e={...pb};Object.defineProperty(e,'site',{get(){throw new Error('x')}});return normalizePowerLog([e,pb]).length===1}catch{return false}})()); });
test('P7 id case-variant find/remove/upsert canonical', () => { assert.ok(!!findPowerEntry([pb],'P1') && removePowerEntry([pb],'P1').length===0 && upsertPowerEntry([pb],{...pb,id:'P1',state:'mains'}).length===1); });
const cust=(payments,extra={})=>({state:{customers:[{id:'c1',bills:[{id:'b1',payments}],...extra}]}});
test('F1 payment-id guard placeholder counts each, case duplicate once', () => { assert.ok(buildFuelEfficiency(cust([{id:'unknown',date:'2026-12-05',amount:100},{id:'unknown',date:'2026-12-06',amount:100}]),'2026-12',REF).fieldCollections===2 && buildFuelEfficiency(cust([{id:'P1',date:'2026-12-05',amount:100},{id:'p1',date:'2026-12-05',amount:100}]),'2026-12',REF).fieldCollections===1); });
test('F2 archived yes customer/bill/payment excluded', () => { assert.ok(buildFuelEfficiency(cust([{id:'p1',date:'2026-12-05',amount:100}],{archived:'yes'}),'2026-12',REF).fieldCollections===0); });
test('F3 fullwidth + arabic-separator amount/date fold', () => { assert.ok(buildFuelEfficiency(cust([{id:'p1',date:'２０２６-１２-０５',amount:'1٬000'}]),'2026-12',REF).fieldCollectionAmount===1000); });
test('F4 getter customer no crash', () => { assert.ok((()=>{try{const c={id:'c1'};Object.defineProperty(c,'bills',{get(){throw new Error('x')}});return buildFuelEfficiency({state:{customers:[c]}},'2026-12',REF).fieldCollections===0}catch{return false}})()); });
test('F5 card bool/negative/NaN/placeholder-day clamped', () => { assert.ok(!/NaN|-50|unknown|PKR 1</.test(fuelEfficiencyCardHtml({petrolTotal:true,totalJobs:true,unmatchedFuelDays:[{date:'2026-12-05',amount:-50},{date:'unknown',amount:50}]},'en'))); });
test('F6 month slash/single-digit fold', () => { assert.ok(normalizeFuelMonth('2026/1',REF)==='2026-01' && normalizeFuelMonth('2026-1',REF)==='2026-01'); });
