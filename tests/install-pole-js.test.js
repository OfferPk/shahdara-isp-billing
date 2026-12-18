import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../pole-inspection.js';
import * as P from '../pole-permission.js';
import * as A from '../pole-asset-tracker.js';
const R=(o={})=>({id:'POL-1',area:'Mohalla A',date:'2026-11-01',inspector:'Fake',items:[{name:'Pole 12',kind:'pole',condition:'poor',note:'lean'}],...o});
const E=(o={})=>({id:'PP-1',pole:'Pole 12',segment:'Seg A',owner:'WAPDA',permission:'granted',date:'2026-11-01',note:'ok',...o});
const pole=(o={})=>({poleId:'POLE-101',label:'Pole Fake 14',zone:'',type:'wapda',landmark:'',notes:'',inventoryItemId:'',dropCustomerIds:[],splitterBoxIds:[],createdAt:'2026-11-01',...o});

test('1 inspection Urdu/fullwidth date canonical, year0000 refused',()=>{
 assert.equal(I.validPoleInspectionDate('۲۰۲۶-۱۱-۰۱'),'2026-11-01');
 assert.equal(I.validPoleInspectionDate('２０２６-１１-０１'),'2026-11-01');
 assert.equal(I.validPoleInspectionDate('0000-11-01'),null);
 assert.equal(I.normalizePoleInspectionRound(R({date:'۲۰۲۶-۱۱-۰۱'})).date,'2026-11-01');
});
test('2 inspection numeric id, placeholder area/id refused',()=>{
 assert.equal(I.normalizePoleInspectionRound(R({id:12})).id,'12');
 assert.equal(I.normalizePoleInspectionRound(R({area:'unknown'})),null);
 assert.equal(I.normalizePoleInspectionRound(R({id:'-'})),null);
 assert.equal(I.normalizePoleInspectionRound(R({inspector:'unknown'})).inspector,'');
});
test('3 inspection duplicate round/item variants collapse',()=>{
 const list=I.normalizePoleInspectionList([R(),R({id:'pol-1'}),R({id:'POL-2',area:'Mohalla  A'})]);
 assert.equal(list.length,1);
 const r=I.normalizePoleInspectionRound(R({items:[{name:'Pole 12',kind:'pole',condition:'good'},{name:'Pole  12',kind:'pole',condition:'poor'}]}));
 assert.equal(r.items.length,1); assert.equal(r.items[0].condition,'good');
});
test('4 inspection deleted/archived round and item excluded',()=>{
 assert.equal(I.normalizePoleInspectionList([R({deleted:true}),R({id:'POL-2',area:'B',archived:true})]).length,0);
 const r=I.normalizePoleInspectionRound(R({items:[{name:'Pole 1',deleted:true},{name:'Pole 2',archived:true},{name:'Pole 3'}]}));
 assert.deepEqual(r.items.map(x=>x.name),['Pole 3']);
});
test('5 inspection forge collapse, condition/kind variants',()=>{
 const r=I.normalizePoleInspectionRound(R({area:'Mohalla\nA\u200b',items:[{name:'Pole\u202e 12',kind:'POLE.',condition:'Poor!',note:'a\nb'}]}));
 assert.equal(r.area,'Mohalla A'); assert.equal(r.items[0].name,'Pole 12');
 assert.equal(r.items[0].kind,'pole'); assert.equal(r.items[0].condition,'poor'); assert.equal(r.items[0].note,'a b');
});
test('6 inspection fixed before round refused, counts fold case',()=>{
 const r=I.normalizePoleInspectionRound(R({items:[{name:'Pole 12',condition:'poor',fixed:true,fixedDate:'2026-10-01'}]}));
 assert.equal(r.items[0].fixedDate,null);
 const fixed=I.markPoleInspectionItemFixed([R()],'POL-1','Pole 12','2026-10-01');
 assert.equal(fixed[0].items[0].fixedDate,'2026-11-01');
 assert.deepEqual(I.poleInspectionConditionCounts({items:[{condition:'Poor'},{condition:'GOOD'}]}),{good:1,watch:0,poor:1});
});
test('7 inspection CSV formula and CR defused',()=>{
 const csv=I.poleInspectionCsv([R({inspector:'=cmd',items:[{name:'Pole 12',note:'a\rb'}]})]);
 assert.ok(csv.includes("'=cmd")); assert.ok(!csv.includes('a\rb')); assert.ok(csv.includes('"a b"')||csv.includes('a b'));
});
test('8 permission Urdu date canonical, year0000 refused',()=>{
 assert.equal(P.normalizePolePermissionList([E({date:'۲۰۲۶-۱۱-۰۱'})])[0].date,'2026-11-01');
 assert.equal(P.normalizePolePermissionList([E({date:'0000-11-01'})]).length,0);
});
test('9 permission numeric id/pole, placeholders refused',()=>{
 const e=P.normalizePolePermissionList([E({id:7,pole:12})])[0];
 assert.equal(e.id,'7'); assert.equal(e.pole,'12');
 assert.equal(P.normalizePolePermissionList([E({owner:'unknown'})]).length,0);
 assert.equal(P.normalizePolePermissionList([E({note:'-'})]).length,0);
});
test('10 permission duplicate id/pole variants collapse',()=>{
 assert.equal(P.normalizePolePermissionList([E(),E({pole:'Pole 99'}),E({id:'PP-2',pole:'Pole  12'})]).length,1);
});
test('11 permission status variants, deleted excluded',()=>{
 assert.equal(P.normalizePolePermissionList([E({permission:'Granted.'})])[0].permission,'granted');
 assert.equal(P.normalizePolePermissionList([E({permission:'not_recorded'})])[0].permission,'not recorded');
 assert.equal(P.normalizePolePermissionList([E({deleted:true}),E({id:'PP-2',pole:'P2',archived:true})]).length,0);
});
test('12 permission updates dedupe, sorted, backdated dropped, latest by date',()=>{
 const e=P.normalizePolePermissionList([E({updates:[
  {date:'2026-11-05',permission:'pending',note:'b'},
  {date:'2026-11-03',permission:'refused',note:'a'},
  {date:'2026-11-05',permission:'pending',note:'b'},
  {date:'2026-10-01',permission:'granted',note:'old'}]})])[0];
 assert.deepEqual(e.updates.map(u=>u.date),['2026-11-03','2026-11-05']);
 assert.ok(P.polePermissionText(e).includes('latest 2026-11-05'));
});
test('13 permission bad/backdated update refused, list untouched',()=>{
 const raw=[E()];
 assert.equal(P.updatePolePermission(raw,'PP-1',{date:'bad',permission:'pending'}),raw);
 const out2=P.updatePolePermission(P.normalizePolePermissionList([E()]),'PP-1',{date:'2026-10-01',permission:'refused',note:'x'});
 assert.equal(out2[0].permission,'granted'); assert.equal(out2[0].updates.length,0);
});
test('14 permission CSV formula defused, forge collapsed',()=>{
 const csv=P.polePermissionCsv([E({owner:'=cmd',note:'a\nb\u200b'})]);
 assert.ok(csv.includes("'=cmd")); assert.ok(!csv.includes('a\nb'));
 assert.equal(P.normalizePolePermissionList([E({note:'a\nb'})])[0].note,'a b');
});
test('15 asset poleId canonical duplicate collapse',()=>{
 const list=A.sanitizePolesRegistry([pole(),pole({poleId:'pole-0101',label:'Other'})]);
 assert.equal(list.length,1); assert.equal(list[0].poleId,'POLE-101');
 assert.equal(A.nextPoleId([pole({poleId:'POLE-999999999999999999'})]),'POLE-101');
});
test('16 asset type and inventory variants canonical',()=>{
 assert.equal(A.sanitizePolesRegistry([pole({type:'ISP Iron'})])[0].type,'isp_iron');
 assert.equal(A.sanitizePolesRegistry([pole({type:'wall-bracket'})])[0].type,'wall_bracket');
 assert.equal(A.sanitizePolesRegistry([pole({type:'WAPDA'})])[0].type,'wapda');
});
test('17 asset one-pole rule in sanitize, bool id refused, variant dedupe',()=>{
 const list=A.sanitizePolesRegistry([
  pole({dropCustomerIds:['C1',true,7,'C\u200b1'],splitterBoxIds:['DB-02']}),
  pole({poleId:'POLE-102',label:'Other',dropCustomerIds:['c1','C2'],splitterBoxIds:['db-02']})]);
 assert.deepEqual(list[0].dropCustomerIds,['C1','7']);
 assert.deepEqual(list[1].dropCustomerIds,['C2']);
 assert.deepEqual(list[1].splitterBoxIds,[]);
});
test('18 asset forge collapse, placeholder label refused',()=>{
 const p=A.sanitizePolesRegistry([pole({label:'Pole\nFake\u200b 14',landmark:'a\nb',notes:'x\u202ey'})])[0];
 assert.equal(p.label,'Pole Fake 14'); assert.equal(p.landmark,'a b'); assert.equal(p.notes,'x y');
 assert.equal(A.sanitizePolesRegistry([pole({label:'unknown'})]).length,0);
 assert.throws(()=>A.addPole([],{label:'-'}));
});
test('19 asset createdAt Urdu canonical, garbage/year0000 blank',()=>{
 assert.equal(A.sanitizePolesRegistry([pole({createdAt:'۲۰۲۶-۱۱-۰۱'})])[0].createdAt,'2026-11-01');
 assert.equal(A.sanitizePolesRegistry([pole({createdAt:'garbage'})])[0].createdAt,'');
 assert.equal(A.sanitizePolesRegistry([pole({createdAt:'0000-11-01'})])[0].createdAt,'');
});
test('20 asset resolve deleted/duplicate customer, zone variant group',()=>{
 const customers=[{id:'C1',name:'Fake One',customerNumber:1,deleted:true},{id:'C1',name:'Fake Dup',customerNumber:2}];
 const r=A.resolvePoleAttachments(pole({dropCustomerIds:['C1']}),customers);
 assert.equal(r.drops[0].status,'missing');
 const groups=A.groupPoleCardsByZone([{zone:'Mohalla  A',poleId:'POLE-101'},{zone:'mohalla a',poleId:'POLE-102'}]);
 assert.equal(groups.length,1); assert.equal(groups[0].cards.length,2);
});
