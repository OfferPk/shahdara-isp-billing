// Installation JS batch: olt-pon-capacity + port-plan + optical-anomaly-detector.
// Invalid/forged evidence never certifies, warns or classifies on the
// healthy side. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../olt-pon-capacity.js';
import * as A from '../optical-anomaly-detector.js';
import * as PP from '../port-plan.js';
const tr = (k, p) => k + JSON.stringify(p || {});
const cust = (o = {}) => ({ id: 'c1', name: 'Test 01', archived: false, splitterBoxId: 'DB-01', splitterPort: 1, lastRxDbm: -28.5, oltPonPort: 'PON-1', packageSpeed: '10 Mbps', ...o });
const plan = (o = {}) => ({ id: 'PP-1', unit: 'OLT-1', port: '12', status: 'planned', plannedFor: 'Mohalla A', datePlanned: '2026-03-02', customerConnected: '', ...o });
const checks = [
 ['1 pon parse negative/decimal/junk refuse, Urdu digit parse', () => {
   assert.equal(P.parsePonPortNumber('PON -1'), null);
   assert.equal(P.parsePonPortNumber('PON 1.5'), null);
   assert.equal(P.parsePonPortNumber('PON 1abc'), null);
   assert.equal(P.parsePonPortNumber('PON ۲'), 2);
   assert.equal(P.parsePonPortNumber('PON 1/2/3'), 1);
 }],
 ['2 saturation invalid fail-side red', () => {
   assert.equal(P.ponSaturationLevel(Infinity), 'red');
   assert.equal(P.ponSaturationLevel(NaN), 'red');
   assert.equal(P.ponSaturationLevel('58'), 'red');
   assert.equal(P.ponSaturationLevel(true), 'red');
   assert.equal(P.ponSaturationLevel(-3), 'red');
   assert.equal(P.ponSaturationLevel(0), 'ok');
   assert.equal(P.ponSaturationLevel(56), 'amber');
 }],
 ['3 pon report archived variants canonical', () => {
   const r = P.buildPonCapacityReport([cust({id:'a',archived:'true'}), cust({id:'b',archived:1}), cust({id:'c',archived:'false'}), cust({id:'d',archived:0})]);
   assert.equal(r.totals.activeOnus, 2);
 }],
 ['4 pon report junk rows + duplicate id not double', () => {
   const r = P.buildPonCapacityReport(['junk', 42, [], null, cust({id:'x'}), cust({id:'x'})]);
   assert.equal(r.totals.activeOnus, 1);
   assert.equal(r.ports[0].activeOnus, 1);
 }],
 ['5 pon render forged level demoted + injection blocked', () => {
   const html = P.renderPonCapacityRows({ ports: [{ label:'PON-1', level:'ok', activeOnus:70, capacityOnus:64, freeOnus:-6, soldMbps:10, oversubscriptionRatio:0.01, unpricedCount:0, boxes:[] }], unassigned:{activeOnus:0} }, tr);
   assert.ok(html.includes('pon-cap-row-red') && html.includes('poncap_flag_red'), html);
   const evil = P.renderPonCapacityRows({ ports: [{ label:'PON-1', level:'"><script>x</script>', activeOnus:1, capacityOnus:64, freeOnus:63, soldMbps:10, oversubscriptionRatio:0.01, unpricedCount:0, boxes:[] }], unassigned:{activeOnus:0} }, tr);
   assert.ok(!evil.includes('<script>'), evil);
 }],
 ['6 pon render malformed rows no crash', () => {
   const html = P.renderPonCapacityRows({ ports: [null, 'junk', { label:'PON-2', level:'ok', activeOnus:'x', boxes:'DB-01', soldMbps:Infinity, oversubscriptionRatio:NaN }], unassigned:{activeOnus:2, unreadableLabels:'x', unpricedCount:'y'} }, tr);
   assert.equal(typeof html, 'string');
   assert.equal(P.renderPonCapacityRows(null, null), '');
   assert.equal(P.renderPonCapacityRows({ports:[]}, 'junk'), '');
 }],
 ['7 pon label invalid safe', () => {
   assert.equal(P.ponPortLabel(2), 'PON-2');
   assert.equal(P.ponPortLabel('x'), 'PON-?');
   assert.equal(P.ponPortLabel(Infinity), 'PON-?');
   assert.equal(P.ponPortLabel(0), 'PON-?');
   assert.equal(P.ponPortLabel(-1), 'PON-?');
 }],
 ['8 anomaly archived variants canonical', () => {
   const list = [cust({id:'c1', archived:'false'}), cust({id:'c2', splitterPort:2, archived:'true'})];
   const f = A.classifyCustomerOpticalFault(list, 'c1');
   assert.equal(f.kind, 'isolated');
   assert.equal(A.activeBoxMembers(list, 'DB-01').length, 1);
 }],
 ['9 anomaly duplicate id/port not splitter-wide', () => {
   assert.equal(A.classifySplitterBoxFault([cust({id:'c1'}), cust({id:'c1'})], 'DB-01').kind, 'isolated');
   assert.equal(A.classifySplitterBoxFault([cust({id:'c1',splitterPort:1}), cust({id:'c2',splitterPort:1})], 'DB-01').kind, 'isolated');
   assert.equal(A.classifySplitterBoxFault([cust({id:'c1',splitterPort:1}), cust({id:'c2',splitterPort:2})], 'DB-01').kind, 'splitter-wide');
 }],
 ['10 anomaly id placeholder/archived-duplicate', () => {
   assert.equal(A.classifyCustomerOpticalFault([cust({id:''})], ''), null);
   assert.equal(A.classifyCustomerOpticalFault([cust({id:undefined})], 'undefined'), null);
   const f = A.classifyCustomerOpticalFault([cust({id:'c1',archived:true}), cust({id:'c1'})], 'c1');
   assert.equal(f.kind, 'isolated');
 }],
 ['11 anomaly forged kind/count evidence-bound', () => {
   assert.equal(A.opticalFaultBadgeHtml({kind:'garbage', degradedCount:5}), '');
   assert.equal(A.opticalFaultLabel({kind:'splitter-wide', degradedCount:1}), A.opticalFaultLabel({kind:'isolated', degradedCount:1}));
   assert.ok(A.opticalFaultBadgeHtml({kind:'isolated', degradedCount:3}).includes('badge-danger'));
   assert.equal(A.opticalFaultBadgeHtml({kind:'isolated', degradedCount:'x'}), '');
   assert.equal(A.opticalFaultHintText({kind:'garbage', boxId:'DB-01', degradedCount:2}), '');
 }],
 ['12 anomaly members numeric box + object fields safe', () => {
   const list = [cust({id:{x:1}, name:{y:2}, splitterBoxId:'5'})];
   const m = A.activeBoxMembers(list, 5);
   assert.equal(m.length, 1);
   assert.equal(m[0].customerId, null);
   assert.equal(m[0].customerName, '');
 }],
 ['13 anomaly hint forged box/count safe', () => {
   const h = A.opticalFaultHintText({kind:'splitter-wide', boxId:{x:1}, degradedCount:2});
   assert.ok(!h.includes('[object'), h);
   assert.equal(A.opticalFaultHintText({kind:'splitter-wide', boxId:'DB-01', degradedCount:Infinity}), '');
 }],
 ['14 portplan placeholder refuse/clear', () => {
   assert.equal(PP.recordOltPortPlan([], plan({id:'N/A'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({unit:'-'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({port:'unknown'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({plannedFor:'Not set'}))[0].plannedFor, '');
   assert.equal(PP.convertOltPortPlanToUsed([plan()], 'PP-1', 'N/A'), null);
 }],
 ['15 portplan status canonical, unknown refuse', () => {
   assert.equal(PP.normalizeOltPortPlanList([plan({status:'USED', customerConnected:'Test 01'})])[0].status, 'used');
   assert.equal(PP.normalizeOltPortPlanList([plan({status:' used ', customerConnected:'Test 01'})])[0].status, 'used');
   assert.deepEqual(PP.normalizeOltPortPlanList([plan({status:'cancelled'})]), []);
 }],
 ['16 portplan used needs customer, planned clears connected', () => {
   assert.deepEqual(PP.normalizeOltPortPlanList([plan({status:'used', customerConnected:''})]), []);
   assert.equal(PP.normalizeOltPortPlanList([plan({customerConnected:'Ghost'})])[0].customerConnected, '');
 }],
 ['17 portplan Urdu digits fold + collision', () => {
   const rec = PP.recordOltPortPlan([], plan({port:'۱۲', datePlanned:'۲۰۲۶-۰۳-۰۲'}));
   assert.equal(rec[0].port, '12');
   assert.equal(rec[0].datePlanned, '2026-03-02');
   assert.equal(PP.recordOltPortPlan(rec, plan({id:'PP-2', port:'12'})), null);
 }],
 ['18 portplan CSV formula + CR guard', () => {
   const csv = PP.oltPortPlanCsv([plan({plannedFor:'=cmd|calc'}), plan({id:'PP-2', port:'13', plannedFor:'a\rb'})]);
   assert.ok(!csv.includes(',=cmd'), csv);
   assert.ok(csv.includes('"a\rb"'), csv);
 }],
 ['19 portplan bidi strip + collision', () => {
   const rec = PP.recordOltPortPlan([], plan({unit:'OLT-1\u202E', plannedFor:'Mohalla\u2066 A'}));
   assert.equal(rec[0].unit, 'OLT-1');
   assert.ok(!rec[0].plannedFor.includes('\u2066'));
   assert.equal(PP.recordOltPortPlan(rec, plan({id:'PP-2'})), null);
 }],
 ['20 portplan units case dedupe + year 0000 invalid', () => {
   const list = [plan(), plan({id:'PP-2', unit:'olt-1', port:'13'})];
   assert.deepEqual(PP.oltPortPlanUnits(list), ['OLT-1']);
   assert.ok(PP.oltPortPlanSummaryText(list).includes('across 1 unit'));
   assert.equal(PP.validOltPortPlanDate('0000-01-01'), false);
 }],
];
for (const [name, fn] of checks) test(name, fn);
