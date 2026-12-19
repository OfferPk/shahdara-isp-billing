// Installation field-day JS batch pins (pattern-fake data only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFieldDayFlow, preserveFieldDayView, restoreFieldDayView, fieldDayFlowStripHtml } from '../field-day-flow.js';
import { buildFieldDaySheet, buildFieldDaySheetPrintHtml } from '../field-day-sheet.js';
import { normalizeSiteAccess, normalizeSiteAccessList, upsertSiteAccess, sitePermissions, siteAccessCsv, siteAccessHtml } from '../site-access.js';

const rec = (id, site='Roof A', exp='2027-01-01', holder='Holder One', scope='roof') => ({id, site, holder, scope, expiryDate: exp});

test('1 flow Urdu-digit figures parse', () => {
  const f = buildFieldDayFlow({routeData:{totalStops:'۱۲',totalDue:'۵۰۰۰'},handover:{expectedCash:'۳۰۰۰',receiptCount:'۴'}});
  assert.equal(f.route.totalStops,12); assert.equal(f.route.totalDue,5000);
  assert.equal(f.handover.expectedCash,3000); assert.equal(f.handover.receiptCount,4);
});
test('2 flow bool/negative/fractional counts and amounts sanitised, rate clamped', () => {
  const r = buildFieldDayFlow({routeData:{totalStops:true,collectedStops:-3,pendingStops:2.7,totalDue:-500,pendingAmount:10.555,completionRate:250}}).route;
  assert.deepEqual([r.totalStops,r.collectedStops,r.pendingStops,r.totalDue,r.pendingAmount,r.completionRate],[0,0,2,0,10.56,100]);
});
test('3 promised: negative/bool excluded, Urdu/comma/case-variant counted', () => {
  const p = buildFieldDayFlow({routeData:{stops:[
    {outcome:'promised',promiseAmount:-500},{outcome:'promised',promiseAmount:'۱۰۰۰'},
    {outcome:'promised',promiseAmount:true},{outcome:'promised',promiseAmount:'1,500'},
    {outcome:' Promised ',promiseAmount:700},{outcome:'promised',promiseAmount:0}]}}).promised;
  assert.deepEqual(p,{stops:6,amount:3200,withAmount:4});
});
test('4 roundStatus case/space normalised', () => {
  assert.equal(buildFieldDayFlow({routeData:{roundStatus:' completed '}}).nextAction,'Open cash handover');
});
test('5 forged/impossible flow dates dropped', () => {
  assert.equal(buildFieldDayFlow({routeData:{date:'2026-02-30<script>'}}).date,'');
  assert.equal(buildFieldDayFlow({routeData:{date:'2026-10-30'}}).date,'2026-10-30');
});
test('6 view bidi/ZWSP/control stripped, sort/tab case-insensitive', () => {
  const v = preserveFieldDayView({sector:'\u202EMohalla\u200B A',query:'a\u0000b\u202Ec',sortBy:'Name',filterTab:'Pending'});
  assert.deepEqual(v,{sector:'Mohalla A',sortBy:'name',query:'abc',filterTab:'pending'});
});
test('7 restore sector numeric list entry matches', () => {
  assert.equal(restoreFieldDayView({sector:'123'},[123]).sector,'123');
});
test('8 strip forged step state whitelisted, counts/amounts sanitised, bidi stripped', () => {
  const html = fieldDayFlowStripHtml({promised:{amount:-999,stops:2.7},handover:{expectedCash:'۵۰۰',receiptCount:-2,collectorName:'\u202EEvil'},
    steps:[{state:'done evil',label:'<b>x</b>'}],nextAction:'<i>go</i>'});
  assert.match(html,/is-todo/); assert.doesNotMatch(html,/done evil|\u202E|-999|2\.7|-2/);
  assert.match(html,/PKR 500/); assert.match(html,/&lt;b&gt;/);
});
test('9 strip null/string steps do not throw', () => {
  assert.match(fieldDayFlowStripHtml({steps:[null,'x']}),/field-day-flow-strip/);
});
test('10 site duplicate ids in list deduped first-wins', () => {
  const list = normalizeSiteAccessList([rec('a1'),rec('a1','Roof B','2028-01-01')]);
  assert.equal(list.length,1); assert.equal(list[0].site,'Roof A');
});
test('11 site bidi/ZWSP stripped from fields', () => {
  const r = normalizeSiteAccess(rec('a\u200B1','\u202ERoof\u200B A','2027-01-01','\u202EHolder'));
  assert.deepEqual([r.id,r.site,r.holder],['a1','Roof A','Holder']);
});
test('12 site inner double-space matches single-space site', () => {
  assert.equal(sitePermissions([rec('a1','Roof  A')],'Roof A').length,1);
});
test('13 site CSV formula cells prefixed and CR quoted/stripped', () => {
  const csv = siteAccessCsv([rec('=cmd','+Roof','2027-01-01','-Holder','@scope')]);
  assert.match(csv,/'=cmd,'\+Roof,'-Holder,'@scope/);
});
test('14 site Urdu-digit date and numeric id accepted', () => {
  assert.deepEqual(normalizeSiteAccess({id:123,site:'Roof',holder:'H',scope:'s',expiryDate:'۲۰۲۷-۰۱-۰۱'}),
    {id:'123',site:'Roof',holder:'H',scope:'s',expiryDate:'2027-01-01'});
});
test('15 site year 0000 refused, long text capped', () => {
  assert.equal(normalizeSiteAccess(rec('a1','Roof','0000-01-01')),null);
  assert.equal(normalizeSiteAccess(rec('a1','S'.repeat(500))).site.length,200);
});
test('16 site HTML single-quote escaped, case-variant duplicate id not added', () => {
  assert.match(siteAccessHtml([rec("a'1","Roof' A")],"Roof' A",'2026-01-01'),/Roof&#39; A/);
  assert.equal(upsertSiteAccess([rec('A1')],rec('a1','Roof B')).length,1);
});
test('17 sheet duplicate install/complaint ids deduped, id type join, phone fallback', () => {
  const state={customers:[{id:1,customerNumber:101,name:'Fake One',nameUrdu:{x:1},mohalla:{y:2},phone:' 0300-1111111 ',bills:[]}]};
  const sheet=buildFieldDaySheet(state,'2026-10-30',{
    installRequests:[
      {id:'r1',customerId:'1',phone:'   ',requestDate:'2026-02-30',status:'Pending'},
      {id:'r1',customerId:'1',phone:'0300-9999999',requestDate:'2026-10-01',status:'Pending'}],
    complaints:[
      {id:'k1',customerId:'1',status:' open ',issueCategory:'slow'},
      {id:'k1',customerId:1,status:'Open',issueCategory:'dup'}]});
  assert.equal(sheet.installs.length,1); assert.equal(sheet.complaints.length,1);
  assert.equal(sheet.installs[0].customerNumber,101);
  assert.equal(sheet.installs[0].phone,'0300-1111111');
  assert.equal(sheet.installs[0].requestDate,'');
  assert.equal(sheet.complaints[0].status,'Open');
  assert.equal(sheet.complaints[0].mohalla,'');
});
test('18 sheet print non-array sections and null rows do not throw', () => {
  const html=buildFieldDaySheetPrintHtml({dateStr:'2026-10-30',installs:'x',complaints:[null],waadas:[{name:{a:1},promiseAmount:NaN}],holds:42});
  assert.match(html,/Field Day Sheet/); assert.doesNotMatch(html,/NaN|\[object/);
});
test('19 sheet print bidi date/name stripped, Infinity amount dashed', () => {
  const html=buildFieldDaySheetPrintHtml({dateStr:'\u202E2026',installs:[{name:'\u202EFake',mohalla:'M',phone:'0300',requestDate:'<script>'}],
    complaints:[],waadas:[{name:'W',promiseAmount:Infinity}],holds:[]});
  assert.doesNotMatch(html,/\u202E|Infinity|<script>/);
});
test('20 sheet archived linked mohalla bidi stripped in build', () => {
  const state={customers:[{id:'c2',customerNumber:102,name:'Fake Two',mohalla:'\u202EMohalla',phone:'0300-2222222',bills:[]}]};
  const sheet=buildFieldDaySheet(state,'2026-10-30',{installRequests:[{id:'r2',customerId:'c2',phone:'',requestDate:'2026-10-02',status:'Pending'}],complaints:[]});
  assert.equal(sheet.installs[0].mohalla,'Mohalla');
});
