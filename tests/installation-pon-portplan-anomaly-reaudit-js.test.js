// Installation re-audit: PON-capacity + port-plan + optical-anomaly.
// Fullwidth/tatweel canonical matching (exact first, ambiguous
// refused), compound placeholder, getter isolation, absurd clamp,
// written flag/status/kind guards. Stored shape never rewritten.
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../olt-pon-capacity.js';
import * as PP from '../port-plan.js';
import * as A from '../optical-anomaly-detector.js';
const FW = (s) => String(s).replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)).replace(/ /g, '　');
const TAT = 'ـ';
const getter = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter'); } }); return obj; };
const tr = (k, p) => k + JSON.stringify(p || {});
const cust = (o = {}) => ({ id: 'c1', name: 'Pattern Customer 51', archived: false, splitterBoxId: 'DB-01', splitterPort: 1, lastRxDbm: -28.5, oltPonPort: 'PON-1', packageSpeed: '10 Mbps', ...o });
const plan = (o = {}) => ({ id: 'PP-1', unit: 'OLT-1', port: '12', status: 'planned', plannedFor: 'Mohalla A', datePlanned: '2026-03-02', customerConnected: '', ...o });
const checks = [
 ['1 pon fullwidth parse', () => {
   assert.equal(P.parsePonPortNumber(FW('PON-2')), 2);
   assert.equal(P.parsePonPortNumber(FW('1/2/3')), 1);
   assert.equal(P.parsePonPortNumber('P' + TAT + 'ON-3'), 3);
   assert.equal(P.parsePonPortNumber('PON－４'), 4);
   assert.equal(P.parsePonPortNumber(FW('PON -1')), null);
   assert.equal(P.parsePonPortNumber(FW('PON 1.5')), null);
 }],
 ['2 pon written archived', () => {
   const r = P.buildPonCapacityReport([cust({id:'a',archived:'true.'}), cust({id:'b',archived:FW('true')}), cust({id:'c',archived:'false.'}), cust({id:'d',archived:false})]);
   assert.equal(r.totals.activeOnus, 2);
 }],
 ['3 pon compound placeholder render', () => {
   const html = P.renderPonCapacityRows({ ports: [{ label:'Not Available', portNumber:2, level:'ok', activeOnus:1, capacityOnus:64, soldMbps:10, oversubscriptionRatio:0.01, unpricedCount:0, boxes:['Not Available','unknown / not set','DB-01','a','محمد اقبال'] }], unassigned:{activeOnus:1, unreadableLabels:['Not Available','unknown / not set','feeder A','محمد اقبال'], unpricedCount:0} }, tr);
   assert.ok(html.includes('PON-2'), html);
   assert.ok(!/Not Available|unknown \/ not set/.test(html), html);
   assert.ok(html.includes('DB-01') && html.includes('محمد اقبال') && html.includes('feeder A'), html);
 }],
 ['4 pon getter isolation', () => {
   const r = P.buildPonCapacityReport([getter(cust({id:'g1'}),'archived'), getter(cust({id:'g2'}),'id'), getter(cust({id:'g3'}),'packageSpeed'), cust({id:'g4'})]);
   assert.equal(r.totals.activeOnus, 3);
   assert.equal(r.ports[0].activeOnus, 3);
   assert.equal(r.ports[0].unpricedCount, 1);
 }],
 ['5 pon absurd clamp', () => {
   const html = P.renderPonCapacityRows({ ports: [{ label:'X'.repeat(500), portNumber:999999, level:'ok', activeOnus:999999, capacityOnus:999999, soldMbps:999999999, oversubscriptionRatio:999999, unpricedCount:999999, boxes:['Y'.repeat(500)] }], unassigned:{activeOnus:0} }, tr);
   assert.equal(P.parsePonPortNumber('PON-999999'), null);
   assert.equal(P.ponPortLabel(999999), 'PON-?');
   assert.ok(!html.includes('999999') && !html.includes('X'.repeat(101)) && html.includes('pon-cap-row-red'), html);
 }],
 ['6 pon canonical duplicate', () => {
   const r = P.buildPonCapacityReport([cust({id:'c1', splitterBoxId:'db-01', oltPonPort:'pon-1'}), cust({id:FW('c1'), splitterBoxId:'DB-01', oltPonPort:'PON-1'}), cust({id:' C1 ', splitterBoxId:FW('DB-01'), oltPonPort:'PON 1'})]);
   assert.equal(r.totals.activeOnus, 1);
   assert.deepEqual(r.ports[0].boxes, ['db-01']);
   assert.equal(r.ports[0].recordedLabels.length, 1);
 }],
 ['7 pon written numeric render', () => {
   const html = P.renderPonCapacityRows({ ports: [{ label:'pon-1', portNumber:1, level:'ok.', activeOnus:FW('70'), capacityOnus:FW('64'), soldMbps:FW('10'), oversubscriptionRatio:FW('0.01'), unpricedCount:FW('2'), boxes:[] }], unassigned:{activeOnus:0} }, tr);
   assert.ok(html.includes('pon-cap-row-red') && html.includes('pon-1'), html);
   assert.ok(html.includes('onus&quot;:70') && html.includes('mbps&quot;:&quot;10&quot;') && html.includes('count&quot;:2'), html);
 }],
 ['8 portplan fullwidth text', () => {
   const r = PP.recordOltPortPlan([], plan({id:FW('PP-1'), unit:FW('OLT-1'), port:FW('12'), datePlanned:FW('2026-03-02')}));
   assert.equal(r[0].id, 'PP-1');
   assert.equal(r[0].unit, 'OLT-1');
   assert.equal(r[0].port, '12');
   assert.equal(r[0].datePlanned, '2026-03-02');
   assert.equal(PP.recordOltPortPlan([], plan({id:'PP-2', unit:'OLT' + TAT + '-2', port:'13'}))[0].unit, 'OLT-2');
 }],
 ['9 portplan slash dot date', () => {
   assert.equal(PP.validOltPortPlanDate('2026/03/02'), true);
   assert.equal(PP.validOltPortPlanDate(FW('2026/03/02')), true);
   assert.equal(PP.recordOltPortPlan([], plan({datePlanned:'2026/03/02'}))[0].datePlanned, '2026-03-02');
   assert.equal(PP.recordOltPortPlan([], plan({datePlanned:'2026.03.02'}))[0].datePlanned, '2026-03-02');
   assert.equal(PP.validOltPortPlanDate('02/03/2026'), false);
   assert.equal(PP.validOltPortPlanDate('2026/02/30'), false);
 }],
 ['10 portplan compound placeholder', () => {
   assert.equal(PP.recordOltPortPlan([], plan({id:'Not Available'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({unit:'unknown / not set'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({port:'N/A - not recorded'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({plannedFor:'Not Available'}))[0].plannedFor, '');
   assert.equal(PP.recordOltPortPlan([], plan({plannedFor:'محمد اقبال'}))[0].plannedFor, 'محمد اقبال');
   assert.equal(PP.recordOltPortPlan([], plan({plannedFor:'a'}))[0].plannedFor, 'a');
   assert.equal(PP.convertOltPortPlanToUsed([plan()], 'PP-1', 'Not Available'), null);
 }],
 ['11 portplan getter isolation', () => {
   const list = PP.normalizeOltPortPlanList([getter(plan(),'plannedFor'), getter(plan({id:'PP-2',port:'13'}),'id'), getter(plan({id:'PP-3',port:'14'}),'status'), plan({id:'PP-4',port:'15'})]);
   assert.equal(list.length, 2);
   assert.equal(list[0].plannedFor, '');
   assert.equal(list[1].id, 'PP-4');
 }],
 ['12 portplan absurd', () => {
   assert.equal(PP.recordOltPortPlan([], plan({port:'999999'})), null);
   assert.equal(PP.recordOltPortPlan([], plan({unit:'U'.repeat(500)})), null);
   assert.ok(PP.recordOltPortPlan([], plan({plannedFor:'X'.repeat(500)}))[0].plannedFor.length <= 100);
   assert.equal(PP.recordOltPortPlan([], plan({id:'I'.repeat(500)})), null);
 }],
 ['13 portplan written status', () => {
   assert.equal(PP.normalizeOltPortPlanList([plan({status:'used.', customerConnected:'Pattern 51'})])[0].status, 'used');
   assert.equal(PP.normalizeOltPortPlanList([plan({status:FW('used'), customerConnected:'Pattern 51'})])[0].status, 'used');
   assert.equal(PP.normalizeOltPortPlanList([plan({status:'planned.'})])[0].status, 'planned');
   assert.equal(PP.normalizeOltPortPlanList([plan({status:'planned / used', customerConnected:'Pattern 51'})]).length, 0);
 }],
 ['14 portplan canonical duplicate csv', () => {
   const base = PP.recordOltPortPlan([], plan());
   assert.equal(PP.recordOltPortPlan(base, plan({id:'PP-2', unit:FW('OLT-1'), port:'012'})), null);
   assert.equal(PP.findOltPortPlan(base, FW('PP-1')).port, '12');
   assert.equal(PP.removeOltPortPlan(base, FW('PP-1')).length, 0);
   assert.equal(PP.convertOltPortPlanToUsed(base, FW('PP-1'), 'Pattern 51')[0].status, 'used');
   const csv = PP.oltPortPlanCsv([plan({plannedFor:FW('=cmd')}), plan({id:'PP-2',port:'13',plannedFor:'Not Available'})]);
   assert.ok(csv.includes("'=cmd") && !csv.includes('Not Available'), csv);
   assert.equal(base[0].port, '12');
 }],
 ['15 anomaly canonical box', () => {
   const list = [cust({id:'c1',splitterPort:1}), cust({id:'c2',splitterPort:2})];
   const a = A.classifySplitterBoxFault(list, FW('DB-01'));
   assert.equal(a.kind, 'splitter-wide');
   assert.equal(a.boxId, 'DB-01');
   assert.equal(A.classifySplitterBoxFault(list, 'db-01').kind, 'splitter-wide');
   assert.equal(A.classifySplitterBoxFault(list, 'DB' + TAT + '-01').kind, 'splitter-wide');
   assert.equal(A.activeBoxMembers(list, FW('DB-01')).length, 2);
 }],
 ['16 anomaly written archived duplicate', () => {
   const list = [cust({id:'c1',splitterPort:1,archived:'false.'}), cust({id:'c2',splitterPort:2,archived:'true.'}), cust({id:'c3',splitterPort:3,archived:FW('true')})];
   assert.equal(A.classifySplitterBoxFault(list,'DB-01').kind, 'isolated');
   assert.equal(A.activeBoxMembers(list,'DB-01').length, 1);
   assert.equal(A.classifySplitterBoxFault([cust({id:'c1',splitterPort:1}), cust({id:FW('c1'),splitterPort:2})],'DB-01').kind, 'isolated');
 }],
 ['17 anomaly compound placeholder', () => {
   const m = A.activeBoxMembers([cust({name:'Not Available'}), cust({id:'c2',splitterPort:2,name:'محمد اقبال'}), cust({id:'c3',splitterPort:3,name:'a'})], 'DB-01');
   assert.equal(m[0].customerName, '');
   assert.equal(m[1].customerName, 'محمد اقبال');
   assert.equal(m[2].customerName, 'a');
   assert.ok(!A.opticalFaultHintText({kind:'splitter-wide', boxId:'Not Available', degradedCount:2}).includes('Not Available'));
   assert.equal(A.classifySplitterBoxFault([cust({splitterBoxId:'Not Available'})], 'Not Available').kind, null);
 }],
 ['18 anomaly getter isolation', () => {
   const list = [getter(cust({id:'c1',splitterPort:1}),'name'), getter(cust({id:'c2',splitterPort:2}),'archived'), cust({id:'c3',splitterPort:3})];
   const box = A.classifySplitterBoxFault(list,'DB-01');
   assert.equal(box.kind, 'splitter-wide');
   assert.equal(box.memberCount, 2);
   const m = A.activeBoxMembers([getter(cust(),'id')], 'DB-01');
   assert.equal(m.length, 1);
   assert.equal(m[0].customerId, null);
 }],
 ['19 anomaly written kind absurd count', () => {
   const hint = A.opticalFaultHintText({kind:'splitter/wide.', boxId:'B'.repeat(500), degradedCount:999999});
   assert.ok(A.opticalFaultBadgeHtml({kind:FW('isolated'), degradedCount:FW('2')}).includes('badge-danger'));
   assert.equal(A.opticalFaultLabel({kind:'splitter/wide.', degradedCount:'1.'}), A.opticalFaultLabel({kind:'isolated', degradedCount:1}));
   assert.equal(A.opticalFaultBadgeHtml({kind:'isolated / splitter-wide', degradedCount:2}), '');
   assert.ok(!hint.includes('999999') && !hint.includes('B'.repeat(101)), hint);
 }],
 ['20 anomaly canonical lookup stored shape', () => {
   const list = [cust({id:'c1',splitterPort:FW('1'),lastRxDbm:FW('-28.5')}), cust({id:'c2',splitterPort:2,lastRxDbm:-28})];
   const f = A.classifyCustomerOpticalFault(list, FW('c1'));
   assert.equal(f.kind, 'splitter-wide');
   assert.equal(f.customerId, 'c1');
   assert.equal(f.boxId, 'DB-01');
   assert.equal(f.degradedPeers.length, 1);
 }],
];
for (const [name, fn] of checks) test(name, fn);
