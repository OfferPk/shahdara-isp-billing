import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMohallaBars, mohallaBarsSectionHtml } from '../dashboard-mohalla-bars.js';
import { calculateMonthComparison, monthComparisonDifferenceText, renderMonthComparison } from '../dashboard-month-comparison.js';
import { calculateNewCustomers, newCustomersSectionHtml, renderNewCustomers } from '../dashboard-new-customers.js';
// QC JS batch (slot-qc-js-next27): 20 verified fixes, pattern-fake data only.
const REF = new Date('2026-12-10T12:00:00Z');
const check=(name,cond,extra='')=>test(name,()=>assert.ok(cond,String(extra)));
const cust=(o)=>({id:'c1',name:'Fake A',mohalla:'CHARYAA',bills:[],...o});
const unassigned=(s)=>s.rows.find(r=>r.key==='__unassigned__');
const charyaa=(s)=>s.rows.reduce((a,r)=>a+r.collectedCents,0);
const dueTot=(s)=>s.totalDueCents;

// 1 mohalla payment Urdu/fullwidth amount fold
let s=calculateMohallaBars({customers:[cust({bills:[{month:'2026-12',dueAmount:0,payments:[{id:'pay1',date:'2026-12-02',amount:'۱۵۰۰'},{id:'pay2',date:'2026-12-03',amount:'１５００'}]}]})]},REF);
check('1 urdu/fullwidth payment amount', s.totalCollectedCents===300000, s.totalCollectedCents);
// 2 plain guard array/hex/exp/bool/valueOf
s=calculateMohallaBars({customers:[cust({bills:[{month:'2026-12',dueAmount:0,payments:[{id:'pay3',date:'2026-12-02',amount:[1500]},{id:'pay4',date:'2026-12-02',amount:'0x5dc'},{id:'pay5',date:'2026-12-02',amount:'1.5e3'},{id:'pay6',date:'2026-12-02',amount:true},{id:'pay7',date:'2026-12-02',amount:{valueOf:()=>1500}}]}]})]},REF);
check('2 plain-number guard payment', s.totalCollectedCents===0, s.totalCollectedCents);
// 3 payment date Urdu fold + invalid day excluded
s=calculateMohallaBars({customers:[cust({bills:[{month:'2026-12',dueAmount:0,payments:[{id:'pay8',date:'۲۰۲۶-۱۲-۰۲',amount:1000},{id:'pay9',date:'2026-12-99',amount:2000},{id:'pay10',date:'2026-12',amount:4000}]}]})]},REF);
check('3 urdu date + invalid day', s.totalCollectedCents===100000, s.totalCollectedCents);
// 4 voided string / archived false-string / free false-string
s=calculateMohallaBars({customers:[
 cust({id:'a',archived:'false',bills:[{month:'2026-12',dueAmount:1000,payments:[{id:'pay11',date:'2026-12-02',amount:500,voided:'true'}]}]}),
 cust({id:'b',isFreeConnection:'false',bills:[{month:'2026-12',dueAmount:700,payments:[]}]})
]},REF);
check('4 flag strings', s.totalCollectedCents===0 && s.totalDueCents===170000 /* Batch29 integrator: allocation engine voided-'true' bhi bahar, due 1000+700 */, `${s.totalCollectedCents}/${s.totalDueCents}`);
// 5 bill month invalid/Urdu
s=calculateMohallaBars({customers:[cust({bills:[{month:'2026-13',dueAmount:1000,payments:[]},{month:'۲۰۲۶-۱۲',dueAmount:500,payments:[]}]})]},REF);
check('5 bill month valid+urdu', s.totalDueCents===50000, s.totalDueCents);
// 6 mohalla placeholder blocks area fallback
s=calculateMohallaBars({customers:[cust({mohalla:'—',area:'GANGALL',bills:[{month:'2026-12',dueAmount:1000,payments:[]}]})]},REF);
check('6 mohalla placeholder->area', !unassigned(s) && s.totalDueCents===100000, JSON.stringify(s.rows.filter(r=>r.dueCents)));
// 7 duplicate customer id + duplicate bill month due once
const dup=cust({bills:[{month:'2026-12',dueAmount:1000,payments:[{id:'p1',date:'2026-12-02',amount:300}]},{month:'2026-12',dueAmount:1000,payments:[{id:'p1',date:'2026-12-02',amount:300}]}]});
s=calculateMohallaBars({customers:[dup,JSON.parse(JSON.stringify(dup))]},REF);
check('7 duplicate id/bill/payment once', s.totalCollectedCents===30000 && s.totalDueCents===70000 /* Batch24: duplicate priced bill ek summary, 1000-300=700 baqaya */, `${s.totalCollectedCents}/${s.totalDueCents}`);
// 8 html/render guard null row NaN pct cents
let html=''; try{ html=mohallaBarsSectionHtml({rows:[null,{key:'x',label:'Fake',collectedCents:NaN,dueCents:'abc',collectedPercent:Infinity}]}); }catch(e){ html='CRASH '+e.message }
check('8 mohalla html guard', !/NaN|Infinity|CRASH|undefined/.test(html) && html.includes('width: 0%'), html.slice(0,200));

// Month comparison
// 9 difference text direction mismatch/NaN
check('9 diff text mismatch', monthComparisonDifferenceText({differenceCents:-50000,direction:'more'}).includes('less') && !/NaN/.test(monthComparisonDifferenceText({differenceCents:NaN,direction:'more'})), monthComparisonDifferenceText({differenceCents:-50000,direction:'more'}));
// 10 render class injection + NaN total
let els={}; const doc={getElementById:(id)=>els[id]??={textContent:'',className:''}};
renderMonthComparison(doc,{currentCents:NaN,differenceCents:100,direction:'more evil'});
check('10 render whitelist+NaN', els.mvcMonthDiff.className.endsWith('--more') && !/NaN/.test(els.mvcMonthTotal.textContent), JSON.stringify(els));
// 11 saved closing collection plain guard (hex/array/bool not money)
s=calculateMonthComparison({customers:[],monthlyClosings:[{month:'2026-11',collection:'0x5dc'}]},REF);
check('11 closing plain guard', s.previousCents===0, JSON.stringify(s));
// 12 saved closing Urdu collection fold
s=calculateMonthComparison({customers:[],monthlyClosings:[{month:'2026-11',collection:'۱۵۰۰'}]},REF);
check('12 prev closing urdu collection', s.previousCents===150000, JSON.stringify(s));

// New customers
const nc=(o)=>({id:'n1',name:'Fake New',mohalla:'CHARYAA',packageSpeed:'10Mbps',monthlySellingAmount:1500,connectionDate:'2026-12-02',addedOn:'2026-12-02',...o});
// 13 dues Urdu/fullwidth/comma
s=calculateNewCustomers({customers:[nc({monthlySellingAmount:'۱٬۵۰۰'})]},REF);
check('13 dues urdu comma', s.customers[0]?.duesCents===150000, JSON.stringify(s.customers));
// 14 dues plain guard blank-space/hex/array/bool -> null
s=calculateNewCustomers({customers:[nc({id:'a',monthlySellingAmount:' '}),nc({id:'b',name:'B',monthlySellingAmount:'0x5dc'}),nc({id:'c',name:'C',monthlySellingAmount:[1500]}),nc({id:'d',name:'D',monthlySellingAmount:true})]},REF);
check('14 dues guard null', s.customers.every(c=>c.duesCents===null), JSON.stringify(s.customers.map(c=>c.duesCents)));
// 15 connection placeholder/blank fallback addedOn; garbage no rescue (pin J)
s=calculateNewCustomers({customers:[nc({id:'a',connectionDate:'—'}),nc({id:'b',name:'B',connectionDate:'  '}),nc({id:'c',name:'C',connectionDate:'not-a-date'})]},REF);
check('15 placeholder fallback only', s.customerCount===2, JSON.stringify(s.customers.map(c=>c.name)));
// 16 Urdu join date + invalid calendar
s=calculateNewCustomers({customers:[nc({id:'a',connectionDate:'۲۰۲۶-۱۲-۰۲'}),nc({id:'b',name:'B',connectionDate:'2026-12-99',addedOn:'2026-11-01'})]},REF);
check('16 urdu date + invalid day', s.customerCount===1 && s.customers[0].joinedDate==='2026-12-02', JSON.stringify(s.customers));
// 17 duplicate id once + archived false-string included + name/package non-string safe
s=calculateNewCustomers({customers:[nc({archived:'false',name:123,packageSpeed:10}),nc({archived:'false',name:123,packageSpeed:10})]},REF);
check('17 dup/archived/name safe', s.customerCount===1 && typeof s.customers[0].name==='string', JSON.stringify(s.customers));
// 18 mohalla placeholder -> area fallback / Unassigned
s=calculateNewCustomers({customers:[nc({id:'a',mohalla:'—',area:'GANGALL'}),nc({id:'b',name:'B',mohalla:'N/A',area:''})]},REF);
check('18 mohalla placeholder', s.customers.find(c=>c.name==='Fake New').mohalla==='Gangall' && s.customers.find(c=>c.name==='B').mohalla==='Unassigned', JSON.stringify(s.customers.map(c=>c.mohalla)));
// 19 html guard null/NaN dues
html=''; try{ html=newCustomersSectionHtml({customers:[null,{name:'Fake',mohalla:undefined,package:undefined,duesCents:NaN}]}); }catch(e){ html='CRASH '+e.message }
check('19 newcust html guard', !/NaN|CRASH|undefined/.test(html), html.slice(0,200));
// 20 render count mismatch/NaN -> actual rows
els={}; const doc2={getElementById:(id)=>els[id]??={textContent:'',innerHTML:'',hidden:false}};
renderNewCustomers(doc2,{customerCount:NaN,customers:[{name:'Fake',mohalla:'Charyaa',package:'10Mbps',duesCents:100}]});
check('20 render count actual', els.ncmNewTotal.textContent==='1' && els.ncmNewEmpty.hidden===true, JSON.stringify(els.ncmNewTotal));
