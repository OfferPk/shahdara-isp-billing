// QC expense-budget-caps / expense-month-budgets / shop-checklist JS batch pins.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as caps from '../expense-budget-caps.js';
import * as mb from '../expense-month-budgets.js';
import * as sc from '../shop-checklist.js';

// CAPS 1-7
test('1 caps bool/array/hex fake cap refuse',()=>{
  assert.deepEqual(caps.sanitizeExpenseBudgets({Cable:true,Routers:[5000],Tools:'0x1388',ONU:{valueOf:()=>5000}}),{});
});
test('2 caps Urdu/fullwidth digit cap fold + editor',()=>{
  assert.deepEqual(caps.sanitizeExpenseBudgets({Cable:'۵۰۰۰',Routers:'２５００'}),{Cable:5000,Routers:2500});
  const root={querySelectorAll:()=>[ {value:'۷۰۰۰',getAttribute:()=>'Cable'} ]};
  assert.deepEqual(caps.collectBudgetCapsFromEditor(root),{Cable:7000});
});
test('3 caps setCap bool/array/hex-zero not clear, Urdu zero clears',()=>{
  assert.throws(()=>caps.setExpenseBudgetCap({Cable:5000},'Cable',false));
  assert.throws(()=>caps.setExpenseBudgetCap({Cable:5000},'Cable',[]));
  assert.throws(()=>caps.setExpenseBudgetCap({Cable:5000},'Cable','0x0'));
  assert.deepEqual(caps.setExpenseBudgetCap({Cable:5000},'Cable','۰'),{});
  assert.deepEqual(caps.setExpenseBudgetCap({Cable:5000},' Cable ','۶۰۰۰'),{Cable:6000});
});
test('4 caps aggregate duplicate id once + voided/archived spelling',()=>{
  const ex=[
    {id:'e1',date:'2026-10-02',category:'Cable',amount:1000},
    {id:'e1',date:'2026-10-03',category:'Cable',amount:1000},
    {id:'e2',date:'2026-10-04',category:'Cable',amount:500,voided:'true'},
    {id:'e3',date:'2026-10-05',category:'Cable',amount:300,archived:true},
    {id:'e4',date:'2026-10-06',category:'Cable',amount:200,voided:'false',archived:'false'},
  ];
  assert.deepEqual(caps.aggregateMonthlyCategorySpend(ex,'2026-10'),{Cable:1200});
});
test('5 caps aggregate strict amount + impossible date + Urdu date/amount/month',()=>{
  const ex=[
    {id:'a',date:'2026-10-32',category:'Cable',amount:9999},
    {id:'b',date:'2026-10-02',category:'Cable',amount:true},
    {id:'c',date:'2026-10-02',category:'Cable',amount:'0x3e8'},
    {id:'d',date:'2026-10-02',category:'Cable',amount:[1000]},
    {id:'e',date:'۲۰۲۶-۱۰-۰۳',category:'Cable',amount:'۱۰۰۰'},
    {id:'f',date:'2026-10-04',category:'Cable',amount:0.004},
  ];
  assert.deepEqual(caps.aggregateMonthlyCategorySpend(ex,'۲۰۲۶-۱۰'),{Cable:1000});
});
test('6 caps proto category own + levelMeta proto-safe + format strict',()=>{
  const spend=caps.aggregateMonthlyCategorySpend([{id:'x',date:'2026-10-02',category:'__proto__',amount:700},{id:'y',date:'2026-10-02',category:'constructor',amount:300}],'2026-10');
  assert.equal(Object.hasOwn(spend,'__proto__'),true); assert.equal(spend['__proto__'],700); assert.equal(spend.constructor,300);
  assert.equal({}.polluted,undefined);
  assert.equal(caps.budgetLevelMeta('__proto__').labelKey,'');
  assert.equal(caps.budgetLevelMeta('constructor').labelKey,'');
  assert.equal(caps.formatBudgetPKR(true),'PKR 0');
  assert.equal(caps.formatBudgetPKR('0x10'),'PKR 0');
  assert.equal(caps.formatBudgetPKR(Infinity),'PKR 0');
  assert.equal(caps.formatBudgetPKR('۵۰۰۰'),'PKR 5,000');
});
test('7 caps forged status level/pct injection sanitized',()=>{
  const forged={hasCaps:true,capped:[{category:'Cable',cap:1000,spent:900,pct:'90"><script>alert(1)</script>',level:'warn"><script>alert(1)</script>'}],alerts:[{category:'Cable',cap:1000,spent:900,pct:'<script>alert(1)</script>',level:'warn'}]};
  const html=caps.renderBudgetSectionHtml(forged)+caps.renderBudgetAlertsHtml(forged);
  assert.ok(!html.includes('<script>'),html);
  assert.ok(!html.includes('NaN'),html);
});

// MONTH BUDGETS 8-14
test('8 mb amount hex refuse, Urdu/comma fold, sub-paisa refuse',()=>{
  assert.equal(mb.normalizeMonthBudget({category:'Rent',month:'2026-11',amount:'0x10'}),null);
  assert.deepEqual(mb.normalizeMonthBudget({category:'Rent',month:'2026-11',amount:'۱۲٬۰۰۰'}),{category:'Rent',month:'2026-11',amount:12000});
  assert.equal(mb.normalizeMonthBudget({category:'Rent',month:'2026-11',amount:0.004}),null);
  assert.equal(mb.normalizeMonthBudget({category:'Rent',month:'2026-11',amount:true}),null);
});
test('9 mb placeholder/invisible/reserved category refuse',()=>{
  for(const c of ['—','N/A','null','__proto__','constructor','\u200b','...'])
    assert.equal(mb.normalizeMonthBudget({category:c,month:'2026-11',amount:100}),null,c);
});
test('10 mb Urdu month/date fold',()=>{
  assert.equal(mb.isValidBudgetMonth('۲۰۲۶-۱۱'),true);
  assert.deepEqual(mb.isValidBudgetDate('۲۰۲۶-۱۱-۰۳'),{year:2026,month:11,day:3});
  assert.deepEqual(mb.normalizeMonthBudget({category:'Rent',month:'۲۰۲۶-۱۱',amount:100}),{category:'Rent',month:'2026-11',amount:100});
  const v=mb.buildBudgetVersusActual([{category:'Rent',month:'2026-11',amount:1000}],[{date:'۲۰۲۶-۱۱-۰۳',amount:'۵۰۰',category:'Rent'}],'۲۰۲۶-۱۱');
  assert.equal(v.rows[0].actual,500);
});
test('11 mb voided/archived + duplicate id excluded once',()=>{
  const v=mb.buildBudgetVersusActual([],[
    {id:'e1',date:'2026-11-03',amount:1000,category:'Rent'},
    {id:'e1',date:'2026-11-04',amount:1000,category:'Rent'},
    {id:'e2',date:'2026-11-05',amount:500,category:'Rent',voided:'true'},
    {id:'e3',date:'2026-11-06',amount:300,category:'Rent',archived:'yes'},
    {id:'e4',date:'2026-11-07',amount:200,category:'Rent',voided:'false'},
  ],'2026-11');
  assert.equal(v.rows[0].actual,1200); assert.equal(v.totals.entries,2); assert.equal(v.totals.excluded,3);
});
test('12 mb category case-duplicate one budget, find folds case',()=>{
  const list=mb.normalizeMonthBudgets([{category:'Rent',month:'2026-11',amount:1000},{category:' rent ',month:'2026-11',amount:2000}]);
  assert.equal(list.length,1); assert.equal(list[0].amount,2000);
  assert.equal(mb.findMonthBudget(list,'RENT','2026-11').amount,2000);
  assert.equal(mb.removeMonthBudget(list,'rEnT','2026-11').length,0);
});
test('13 mb CSV formula guard + CR quoting, plain negative exempt',()=>{
  const v=mb.buildBudgetVersusActual([{category:'=2+5',month:'2026-11',amount:100},{category:'Rent\rX',month:'2026-11',amount:50}],[],'2026-11');
  const csv=mb.budgetVersusActualCsv(v);
  assert.ok(csv.includes("'=2+5"),csv);
  assert.ok(csv.includes('Rent X'),csv);
  const forgedCsv=mb.budgetVersusActualCsv({valid:true,month:'2026-11',rows:[{category:'Rent\rX',budget:50,actual:0,remaining:50,variance:-50,status:'within',entries:0}]});
  assert.ok(forgedCsv.includes('"Rent\rX"'),forgedCsv);
  const v2=mb.buildBudgetVersusActual([{category:'Rent',month:'2026-11',amount:100}],[{date:'2026-11-03',amount:150,category:'Rent'}],'2026-11');
  assert.ok(mb.budgetVersusActualCsv(v2).includes(',-50,'),'plain negative number not apostrophed');
});
test('14 mb forged view html entries/budget injection sanitized',()=>{
  const forged={valid:true,month:'2026-11',rows:[{category:'Rent',budget:'<script>alert(1)</script>',actual:'<script>',remaining:null,variance:null,status:'over',entries:'<script>alert(1)</script>'}],totals:{}};
  const html=mb.budgetVersusActualHtml(forged);
  assert.ok(!html.includes('<script>'),html);
});

// SHOP CHECKLIST 15-20
test('15 sc placeholder/reserved/invisible id/step refuse, placeholder by/key dropped',()=>{
  const base={id:'SC-1',date:'2026-11-01',shift:'opening',step:'Check cash',done:true,doneBy:'Saad',keyId:'K-1'};
  for(const id of ['—','N/A','null','__proto__','constructor','\u200b']) assert.equal(sc.normalizeShopChecklistStep({...base,id}),null,id);
  assert.equal(sc.normalizeShopChecklistStep({...base,step:'—'}),null);
  assert.equal(sc.normalizeShopChecklistStep({...base,step:'\u200b\u200b'}),null);
  const clean=sc.normalizeShopChecklistStep({...base,doneBy:'—',keyId:'N/A'});
  assert.equal(clean.doneBy,''); assert.equal(clean.keyId,'');
  assert.ok(!sc.shopChecklistStepText(clean).includes('done by —'));
});
test('16 sc Urdu shift/done fold',()=>{
  assert.equal(sc.foldShopChecklistShift('کھولنا'),'opening');
  assert.equal(sc.foldShopChecklistShift('بند کرنا'),'closing');
  assert.equal(sc.foldShopChecklistDone('ہاں'),true);
  assert.equal(sc.foldShopChecklistDone('مکمل'),true);
  assert.equal(sc.foldShopChecklistDone('نہیں'),false);
  assert.equal(sc.foldShopChecklistDone('false'),false);
});
test('17 sc Urdu digit date/id fold + find/remove',()=>{
  assert.equal(sc.validShopChecklistDate('۲۰۲۶-۱۱-۰۱'),true);
  const step=sc.normalizeShopChecklistStep({id:'SC-۱',date:'۲۰۲۶-۱۱-۰۱',shift:'opening',step:'Check cash'});
  assert.equal(step.id,'SC-1'); assert.equal(step.date,'2026-11-01');
  assert.equal(sc.findShopChecklistStep([step],'SC-۱').id,'SC-1');
  assert.equal(sc.removeShopChecklistStep([step],'SC-۱').length,0);
  assert.equal(sc.shopChecklistForDay([step],'۲۰۲۶-۱۱-۰۱').opening.length,1);
});
test('18 sc duplicate natural step once despite different id',()=>{
  const a={id:'SC-1',date:'2026-11-01',shift:'opening',step:'Check the cash box',done:true,doneBy:'Saad'};
  const b={id:'SC-2',date:'2026-11-01',shift:'open',step:'  check   the cash box ',done:false};
  assert.equal(sc.normalizeShopChecklist([a,b]).length,1);
  assert.equal(sc.recordShopChecklistStep([a],b).length,1);
  assert.deepEqual(sc.shopChecklistMissedSteps([a,b],'2026-11-01'),[]);
});
test('19 sc CSV formula guard',()=>{
  const csv=sc.shopChecklistCsv([{id:'SC-1',date:'2026-11-01',shift:'opening',step:'=2+5',done:false,doneBy:'@evil',keyId:'+K'}]);
  assert.ok(csv.includes('"\'=2+5"'),csv);
  assert.ok(csv.includes('"\'@evil"'),csv);
});
test('20 sc year sanity + invisible doneBy/key + newline step clean',()=>{
  assert.equal(sc.validShopChecklistDate('0000-01-01'),false);
  assert.equal(sc.validShopChecklistDate('9999-01-01'),false);
  const clean=sc.normalizeShopChecklistStep({id:'SC-1',date:'2026-11-01',shift:'closing',step:'Lock\nthe shutter',done:true,doneBy:'\u200b',keyId:'\u200b'});
  assert.equal(clean.step,'Lock the shutter'); assert.equal(clean.doneBy,''); assert.equal(clean.keyId,'');
});

