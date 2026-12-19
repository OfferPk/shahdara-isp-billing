import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../last-four-digits-search.js';
import * as P from '../partial-phone-search.js';
import * as F from '../fuzzy-alias-search.js';

// Customers list phone/alias search JS batch: last-four lookup,
// partial phone finder and fuzzy alias matcher guards.
// Pattern-fake data only; no real customer data.
const cust = (o={}) => ({id:'CUST-1',name:'Ali Test',customerNumber:1,phone:'03001234567',mohalla:'Mohalla Test',...o});
const checks = [
 ['1 lfd junk digits fabricate', () => {
   assert.equal(L.lastFourDigitsOf([4567]), '');
   assert.equal(L.lastFourDigitsOf(true), '');
   assert.equal(L.lastFourDigitsQuery([4567]), '');
   assert.equal(L.lastFourDigitsMatches(cust({phone:['03001234567']}), '4567'), false);
   assert.equal(L.lastFourDigitsMatches(cust(), 4567), true);
 }],
 ['2 lfd archived string', () => {
   const list=[cust({id:'CUST-1',archived:'false'}),cust({id:'CUST-2',name:'Bilal Test',archived:'yes'}),cust({id:'CUST-3',name:'Chand Test',archived:'no'}),cust({id:'CUST-4',name:'Danish Test',archived:1})];
   assert.deepEqual(L.findCustomersByLastFourDigits(list,'4567').map(m=>m.id),['CUST-1','CUST-3']);
 }],
 ['3 lfd junk id/name/mohalla', () => {
   const list=[cust({id:true}),cust({id:'CUST-2',name:{}}),cust({id:'CUST-3',name:'Chand Test',mohalla:true,area:'Mohalla Area'}),cust({id:4,name:'Danish Test',mohalla:{}})];
   const m=L.findCustomersByLastFourDigits(list,'4567');
   assert.deepEqual(m.map(x=>x.id),['CUST-3','4']);
   assert.equal(m[0].mohalla,'Mohalla Area'); assert.equal(m[1].mohalla,'Unassigned');
   assert.equal(L.lastFourDigitsLineText({name:{},mohalla:true}),' — Unassigned');
 }],
 ['4 lfd customerNumber strict', () => {
   const list=[cust({id:'CUST-9',customerNumber:'\u06F2'}),cust({id:'CUST-8',customerNumber:true}),cust({id:'CUST-7',customerNumber:'0x10'}),cust({id:'CUST-6',customerNumber:'1,234'})];
   const m=L.findCustomersByLastFourDigits(list,'4567');
   assert.deepEqual(m.map(x=>[x.id,x.customerNumber]),[['CUST-7',0],['CUST-8',0],['CUST-9',2],['CUST-6',1234]]);
 }],
 ['5 lfd duplicate id + tie id', () => {
   const list=[cust({id:5}),cust({id:'5',name:'Ali Test'}),cust({id:'CUST-2',name:'Same Test',customerNumber:3}),cust({id:'CUST-10',name:'Same Test',customerNumber:3})];
   assert.deepEqual(L.findCustomersByLastFourDigits(list,'4567').map(m=>m.id),['5','CUST-2','CUST-10']);
 }],
 ['6 lfd html junk matches', () => {
   const html=L.lastFourDigitsHtml([null,{}, {id:'',name:'Ali Test'}, {id:'CUST-2',name:{}}, cust({id:'CUST-3',name:'Chand Test'})],'4567');
   assert.equal((html.match(/lfd-row/g)||[]).length,1);
   assert.match(html,/data-customer-id="CUST-3"/); assert.doesNotMatch(html,/undefined|\[object/);
   assert.match(L.lastFourDigitsHtml([null,{}],'4567'),/lfd-empty/);
 }],
 ['7 lfd map numeric key + label forms', () => {
   const m=[{id:'5',name:'Ali Test',mohalla:'Mohalla Test'}];
   const html=L.lastFourDigitsHtml(m,'4567',new Map([[5,'Rs 100 due']]),new Map([[5,'overdue']]));
   assert.match(html,/Rs 100 due/); assert.match(html,/qc-dues-overdue/);
   const html2=L.lastFourDigitsHtml(m,'4567',null,{'5':['paid up']});
   assert.match(html2,/qc-name-paid-up/);
 }],
 ['8 partial junk digits fabricate', () => {
   assert.equal(P.partialPhoneDigits([300,123]),'');
   assert.equal(P.partialPhoneDigits(true),'');
   assert.equal(P.partialPhoneQueryDigits([4567]),'');
   assert.equal(P.partialPhoneNationalDigits(['03001234567']),'');
   assert.equal(P.partialPhoneMatches(cust({phone:['03001234567']}),'4567'),false);
 }],
 ['9 partial prefix cross-format', () => {
   assert.equal(P.partialPhoneMatches(cust({phone:'+92 300 1234567'}),'0300'),true);
   assert.equal(P.partialPhoneMatches(cust({phone:'03001234567'}),'+92 300'),true);
   assert.equal(P.partialPhoneMatches(cust({phone:'03001234567'}),'0092 300'),true);
   // prefix intent anchored: 0300 must not match a number merely containing 300 later
   assert.equal(P.partialPhoneMatches(cust({phone:'+92 321 3004567'}),'0300'),false);
 }],
 ['10 partial trunk national', () => {
   assert.equal(P.partialPhoneNationalDigits('+92 (0)300 1234567'),'3001234567');
   assert.equal(P.partialPhoneNationalDigits('0092 0300 1234567'),'3001234567');
   assert.equal(P.partialPhoneMatches(cust({phone:'+92 (0)300 1234567'}),'03001234567'),true);
   assert.equal(P.partialPhoneMatches(cust(),'0092 0300 1234567'),true);
 }],
 ['11 partial archived string', () => {
   const list=[cust({id:'CUST-1',archived:'false'}),cust({id:'CUST-2',name:'Bilal Test',archived:'yes'}),cust({id:'CUST-3',name:'Chand Test',archived:'no'})];
   assert.deepEqual(P.findCustomersByPartialPhone(list,'4567').map(c=>c.id),['CUST-1','CUST-3']);
 }],
 ['12 partial finder junk/duplicate', () => {
   const list=[cust({id:5}),cust({id:'5',name:'Ali Test'}),cust({id:true,name:'Bilal Test'}),cust({id:'CUST-3',name:{}}),cust({id:'',name:'Danish Test'}),null,[]];
   assert.deepEqual(P.findCustomersByPartialPhone(list,'4567').map(c=>String(c.id)),['5']);
 }],
 ['13 partial sort numeric id + name spaces', () => {
   const list=[cust({id:'CUST-10',name:'Same  Test'}),cust({id:'CUST-2',name:'Same Test'}),cust({id:'CUST-1',name:'  ali   test '})];
   assert.deepEqual(P.findCustomersByPartialPhone(list,'4567').map(c=>c.id),['CUST-1','CUST-2','CUST-10']);
 }],
 ['14 fuzzy urdu father when name blank', () => {
   const c={name:'',fatherOrReferenceName:'\u0645\u062D\u0645\u062F \u0627\u0633\u0644\u0645',searchAliases:['\u062D\u0627\u062C\u06CC \u0635\u0627\u062D\u0628']};
   assert.equal(F.fuzzyCustomerNameMatches(c,'\u0645\u062D\u0645\u062F'),true);
   assert.equal(F.fuzzyCustomerNameMatches(c,'\u062D\u0627\u062C\u06CC'),true);
 }],
 ['15 fuzzy urdu keyboard normalize', () => {
   // stored Urdu yeh/kaf, query Arabic yeh/kaf + double space + diacritic/tatweel
   const c={name:'Ali Test',nameUrdu:'\u0641\u06CC\u0635\u0644 \u06A9\u0645\u0627\u0644'};
   assert.equal(F.fuzzyCustomerNameMatches(c,'\u0641\u064A\u0635\u0644  \u0643\u0645\u0627\u0644'),true);
   assert.equal(F.fuzzyCustomerNameMatches(c,'\u0641\u06CC\u0640\u0635\u0644'),true);
 }],
 ['16 fuzzy sanitizer roundtrip/cap', () => {
   assert.deepEqual(F.sanitizeSearchAliases(['Haji Sahab, Corner Store']),['Haji Sahab','Corner Store']);
   assert.equal(F.sanitizeFatherOrReferenceName('  Muhammad   Aslam  '),'Muhammad Aslam');
   const capped=F.sanitizeSearchAliases(['x'.repeat(39)+'\u{1F600}'])[0];
   assert.equal(capped.isWellFormed(),true);
   const father=F.sanitizeFatherOrReferenceName('x'.repeat(99)+'\u{1F600}');
   assert.equal(father.isWellFormed(),true);
   assert.equal(F.sanitizeFatherOrReferenceName('x'.repeat(99)+' y').endsWith(' '),false);
 }],
 ['17 fuzzy digit token fold/initial', () => {
   assert.equal(F.romanUrduNameKey('Shop 1122'),'shop 1122');
   assert.equal(F.fuzzyCustomerNameMatches({name:'Ali Test',searchAliases:['Shop 1122']},'12'),false);
   assert.equal(F.fuzzyCustomerNameMatches({name:'Ali Test',searchAliases:['Shop 300']},'3'),false);
   assert.equal(F.fuzzyCustomerNameMatches({name:'Muhammad Aslam'},'m aslam'),true);
 }],
 ['18 fuzzy junk text fabricate', () => {
   assert.equal(F.romanUrduNameKey(true),'');
   assert.equal(F.romanUrduNameKey({}),'');
   assert.deepEqual(F.fuzzySearchFieldTexts({name:true,fatherOrReferenceName:'Aslam'}),['Aslam']);
   assert.equal(F.fuzzyCustomerNameMatches({name:'True Test'},true),false);
   assert.equal(F.fuzzyCustomerNameMatches({name:true},'true'),false);
 }],
 ['19 fuzzy joined token', () => {
   assert.equal(F.fuzzyCustomerNameMatches({name:'Al Haji Test'},'alhaji'),true);
   assert.equal(F.fuzzyCustomerNameMatches({name:'Alhaji Test'},'al haji'),true);
   assert.equal(F.fuzzyCustomerNameMatches({name:'Al Haji Test'},'alhaji raza'),false);
 }],
 ['20 fuzzy urdu-digit query', () => {
   assert.equal(F.hasUrduScript('\u06F5\u06F6\u06F7'),false);
   assert.equal(F.fuzzyCustomerNameMatches({name:'Ali Test',searchAliases:['Shop 567']},'\u06F5\u06F6\u06F7'),true);
   assert.equal(F.hasUrduScript('\u0641\u06CC\u0635\u0644'),true);
 }],
];
for (const [name, fn] of checks) test(name, fn);
