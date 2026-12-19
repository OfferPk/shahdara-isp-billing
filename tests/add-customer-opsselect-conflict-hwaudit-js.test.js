// Add Customer ops-select/conflict/hardware-audit JS batch: placeholder/Urdu-digit/forge guards.
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../ops-id-selects.js';
import * as C from '../offline-data-conflict.js';
import * as H from '../hardware-speed-audit.js';
const cust=(o={})=>({id:'c1',customerNumber:1,name:'Test Customer',phone:'03001234567',mohalla:'BARRIAN',serviceStatus:'active',archived:false,packageSpeed:'15Mbps Unlimited',monthlySellingAmount:3000,splitterBoxId:'SPL-02',splitterPort:3,oltPonPort:'PON 1/2/3',lastRxDbm:-27.5,bills:[],incidents:[],...o});
const note=(id,o={})=>({id,recordRef:'Customer CUST-12',field:'amount',fieldValue:'Rs 3000',shopValue:'Rs 2500',resolution:'unresolved',resolver:'',date:'2026-11-06',...o});

test('1 customer options placeholder/forge/archived-spelling/number-fold/dedupe/damaged',()=>{
  const out=O.customerNameOptions([
    {id:'c1',customerNumber:'۹',name:'Zed Test',mohalla:'not set',archived:'false'},
    {id:'c2',customerNumber:2,name:'not set'},
    {id:'c3',customerNumber:3,name:'Aaa\u202e Test\nOne',mohalla:'Mohalla\u202e X',archived:'true'},
    {id:'c1',customerNumber:9,name:'Zed Test'},
    null,'junk',{name:42}]);
  assert.deepEqual(out.map(x=>x.value),['Zed Test','Aaa Test One']);
  assert.ok(out[0].label.startsWith('#9 '),out[0].label);
  assert.ok(!out[0].label.includes('not set'),out[0].label);
  assert.ok(!JSON.stringify(out).includes('\u202e'));
  assert.deepEqual(O.customerNameOptions(42),[]);
});
test('2 collector options placeholder/forge/space-duplicate/damaged',()=>{
  const out=O.collectorNameOptions(['Saad',' Saad ','saad','not set','Aqib\u202e Test',true,42,null,'']);
  assert.deepEqual(out.map(x=>x.value),['Saad','Aqib Test','saad']);
  assert.deepEqual(O.collectorNameOptions('Saad'),[]);
});
test('3 record id options dedupe/placeholder/forge/damaged-fn',()=>{
  const out=O.recordIdOptions([
    {id:'r1'},{id:' r1 '},{id:'not set'},{id:'  '},{id:true},{id:'r2\u202e'},{id:0},null,
  ],r=>'Label '+r.id);
  assert.deepEqual(out.map(x=>x.value),['r1','r2','0']);
  const out2=O.recordIdOptions([{id:'a'},{id:'b'}],r=>{if(r.id==='b')throw new Error('x');return 'L'+r.id});
  assert.deepEqual(out2.map(x=>x.value),['a']);
  assert.deepEqual(O.recordIdOptions(42,r=>'x'),[]);
});
test('4 payment options strict money/Urdu date/dedupe/placeholder/limit',()=>{
  const out=O.paymentIdOptions([
    {id:'p1',customerName:'Test',amount:'۲,۰۰۰',date:'۲۰۲۶-۱۱-۰۶',method:'Cash'},
    {id:'p1',customerName:'Dup',amount:9999,date:'2026-12-01',method:'Cash'},
    {id:'p2',customerName:'not set',amount:true,date:'0000-01-01',method:'not set'},
    {id:'not set',amount:100,date:'2026-11-07'},
    {id:'p3',amount:'2000abc',date:'2026-11-05'},
  ]);
  assert.deepEqual(out.map(x=>x.value),['p1','p3','p2']);
  assert.ok(out[0].label.includes('Rs. 2,000'),out[0].label);
  assert.ok(out[0].label.includes('2026-11-06'),out[0].label);
  assert.ok(!out[2].label.includes('not set'),out[2].label);
  assert.ok(!out[2].label.includes('0000'),out[2].label);
  assert.ok(out[1].label.includes('Rs. 0'),out[1].label);
  assert.equal(O.paymentIdOptions([{id:'a'},{id:'b'}],-1).length,2);
  assert.equal(O.paymentIdOptions([{id:'a'},{id:'b'}],'x').length,2);
});
test('5 bill options dedupe/placeholder/month-fold/money/damaged',()=>{
  const out=O.billIdOptions([
    {id:'c1',name:'Test\u202e One',bills:[
      {id:'b1',month:'۲۰۲۶-۱۱',dueAmount:'۱,۵۰۰'},
      {id:'b1',month:'2026-12',dueAmount:9999},
      {id:'not set',month:'2026-11',dueAmount:100},
      {id:'b2',month:'2026-13',dueAmount:true},
      {id:'b3',month:'0000-01',dueAmount:500},
    ]},
    {id:'c2',name:'not set',bills:'junk'},
    null,'junk',
  ]);
  assert.deepEqual(out.map(x=>x.value),['b1','b2','b3']);
  assert.ok(out[0].label.includes('2026-11'),out[0].label);
  assert.ok(out[0].label.includes('Rs. 1,500'),out[0].label);
  assert.ok(!JSON.stringify(out).includes('\u202e'));
  assert.ok(!out[1].label.includes('2026-13'),out[1].label);
  assert.deepEqual(O.billIdOptions(42),[]);
});
test('6 allPayments dedupe/placeholder/damaged',()=>{
  const out=O.allPaymentsWithCustomer([
    {id:'c1',name:'Test\u202e One',bills:[{payments:[{id:'p1',amount:100},{id:'p1',amount:200},{id:'not set'}]}]},
    {id:'not set',name:'not set',bills:[{payments:[{id:'p2'}]}]},
    {id:'c3',name:'Three',bills:'junk'},null,
  ]);
  assert.deepEqual(out.map(x=>x.id),['p1','p2']);
  assert.equal(out[0].customerName,'Test One');
  assert.equal(out[1].customerName,'');
  assert.ok(!String(out[1].customerId).includes('not set'));
  assert.deepEqual(O.allPaymentsWithCustomer(42),[]);
});
test('7 optionsHtml dedupe/damaged/forge',()=>{
  const html=O.optionsHtml([
    {value:'a',label:'A\u202e One'},{value:'a',label:'A One'},{value:'a',label:'A Two'},{value:'not set',label:'X'},
    null,'junk',{value:'b'},{label:'NoValue'},
  ],'Choose\u202e');
  assert.equal((html.match(/<option/g)||[]).length,4,html);
  assert.ok(!html.includes('\u202e'),html);
  assert.ok(!html.includes('not set'),html);
  assert.equal(O.optionsHtml(42,null),'');
  const el={value:'a',innerHTML:''};
  O.fillSelectOptions(el,[{value:'a',label:'A'}]);
  assert.equal(el.value,'a');
  O.fillSelectOptions(null,[{value:'a',label:'A'}]);
});
test('8 conflict day year0000 refused, Urdu/fullwidth fold',()=>{
  assert.equal(C.validDataConflictDay('0000-02-29'),false);
  assert.equal(C.validDataConflictDay('۲۰۲۶-۱۱-۰۶'),true);
  assert.equal(C.validDataConflictDay('２０２６-１１-０６'),true);
  assert.equal(C.normalizeDataConflict(note('ODC-1',{date:'۲۰۲۶-۱۱-۰۶'})).date,'2026-11-06');
});
test('9 resolution spelling fold',()=>{
  assert.equal(C.foldDataConflictResolution('field-copy'),'field');
  assert.equal(C.foldDataConflictResolution('Field Copy'),'field');
  assert.equal(C.foldDataConflictResolution('shop_copy'),'shop');
  assert.equal(C.foldDataConflictResolution('merged by hand'),'merged');
  assert.equal(C.foldDataConflictResolution('constructor'),'unresolved');
  assert.equal(C.foldDataConflictResolution('field\u202e'),'field');
});
test('10 conflict placeholder identity/resolver refused, forge strip',()=>{
  assert.equal(C.normalizeDataConflict(note('not set')),null);
  assert.equal(C.normalizeDataConflict(note('ODC-1',{recordRef:'N/A'})),null);
  assert.equal(C.normalizeDataConflict(note('ODC-1',{field:'unknown'})),null);
  assert.equal(C.normalizeDataConflict(note('ODC-1',{resolution:'field',resolver:'not set'})),null);
  const clean=C.normalizeDataConflict(note('ODC-1',{recordRef:'Customer\u202e CUST-12\nX',resolver:'Saad\u202e'}));
  assert.ok(!JSON.stringify(clean).includes('\u202e'));
  assert.ok(!clean.recordRef.includes('\n'));
});
test('11 conflict values placeholder blank, forge/newline clean',()=>{
  const clean=C.normalizeDataConflict(note('ODC-1',{fieldValue:'not set',shopValue:'Rs\u202e 2500\nline'}));
  assert.equal(clean.fieldValue,'');
  assert.ok(!clean.shopValue.includes('\u202e'));
  assert.ok(!clean.shopValue.includes('\n'));
  assert.ok(C.dataConflictNoteText(clean).includes('field "blank"'));
});
test('12 conflict duplicate id case/space once, find/resolve fold',()=>{
  const list=C.normalizeDataConflictList([note('ODC-1'),note(' odc-1 ',{fieldValue:'Rs 9999'}),note('ODC-2')]);
  assert.deepEqual(list.map(x=>x.id),['ODC-1','ODC-2']);
  assert.equal(C.findDataConflict(list,'odc-1').id,'ODC-1');
  const resolved=C.resolveDataConflict(list,' ODC-1 ','field-copy','Saad');
  assert.equal(C.findDataConflict(resolved,'ODC-1').resolution,'field');
});
test('13 conflict CSV formula forge refused',()=>{
  const csv=C.dataConflictCsv([note('ODC-1',{fieldValue:'=2+2',shopValue:'@SUM(A1)',recordRef:'+Customer'})]);
  assert.ok(!/(^|,)=2\+2/m.test(csv),csv);
  assert.ok(!/(^|,)@SUM/m.test(csv),csv);
  assert.ok(!/(^|,)\+Customer/m.test(csv),csv);
  assert.ok(csv.includes("'=2+2"),csv);
});
test('14 conflict record lookup forge/placeholder query',()=>{
  const list=[note('ODC-1',{recordRef:'Customer\u202e CUST-12'}),note('ODC-2')];
  assert.equal(C.dataConflictsForRecord(list,'Customer CUST-12').length,2);
  assert.deepEqual(C.dataConflictsForRecord(list,'not set'),[]);
  assert.deepEqual(C.dataConflictRecords(list),['Customer CUST-12']);
});
test('15 hardware status/archived spelling fold',()=>{
  assert.equal(H.buildBottleneckSuspects({customers:[cust({serviceStatus:' Active '})]}).length,1);
  assert.equal(H.buildBottleneckSuspects({customers:[cust({serviceStatus:'ACTIVE'})]}).length,1);
  assert.equal(H.buildBottleneckSuspects({customers:[cust({archived:'true'})]}).length,0);
  assert.equal(H.buildBottleneckSuspects({customers:[cust({archived:'yes'})]}).length,0);
});
test('16 hardware duplicate customer once, placeholder/forge identity clean',()=>{
  const out=H.buildBottleneckSuspects({customers:[
    cust({name:'not set',phone:'N/A',mohalla:'Mohalla\u202e X'}),
    cust({name:'Dup'}),
    cust({id:'not set',customerNumber:2}),
  ]});
  assert.equal(out.length,1);
  assert.equal(out[0].customerName,'');
  assert.equal(out[0].phone,'');
  assert.ok(!out[0].mohalla.includes('\u202e'));
});
test('17 hardware customerNumber fold/placeholder/bool, sort fold',()=>{
  const out=H.buildBottleneckSuspects({customers:[
    cust({id:'a',customerNumber:'۱۰',lastRxDbm:-30}),
    cust({id:'b',customerNumber:'۹',lastRxDbm:-30}),
    cust({id:'c',customerNumber:true,lastRxDbm:-31}),
    cust({id:'d',customerNumber:'not set',lastRxDbm:-32}),
  ]});
  assert.deepEqual(out.map(x=>x.customerId),['d','c','b','a']);
  assert.equal(out.find(x=>x.customerId==='b').customerNumber,9);
  assert.equal(out.find(x=>x.customerId==='c').customerNumber,null);
  assert.equal(out.find(x=>x.customerId==='d').customerNumber,null);
});
test('18 hardware summary damaged rows skip crash nahi',()=>{
  const s=H.buildBottleneckSummary([
    {recurringComplaints:true,lastRxDbm:-30},
    null,'junk',{recurringComplaints:false,lastRxDbm:'x'},
    {recurringComplaints:true,lastRxDbm:true},
    {recurringComplaints:false,lastRxDbm:-28},
  ]);
  assert.deepEqual(s,{count:4,recurringCount:2,weakestRxDbm:-30});
  assert.deepEqual(H.buildBottleneckSummary(42),{count:0,recurringCount:0,weakestRxDbm:null});
});
test('19 hardware duplicate complaint/ticket id ek dafa',()=>{
  const ticket={id:'T1',customerId:'c1',faultPreset:'Slow Speed / High Attenuation',customFault:'',note:'',status:'Resolved'};
  const complaint={id:'CMP1',customerId:'c1',issueCategory:'Internet Down',resolutionNote:'speed is very slow'};
  const out=H.buildBottleneckSuspects({customers:[cust()]},{tickets:[ticket,{...ticket}],complaints:[complaint,{...complaint}]});
  assert.equal(out[0].slowSpeedComplaints,2);
  assert.equal(out[0].complaintBreakdown.tickets,1);
  assert.equal(out[0].complaintBreakdown.register,1);
});
test('20 hardware damaged options/state crash nahi',()=>{
  assert.equal(H.bottleneckForCustomer(cust(),null)?.customerId,'c1');
  assert.equal(H.buildBottleneckSuspects({customers:[cust()]},null).length,1);
  assert.deepEqual(H.buildBottleneckSuspects({customers:'junk'}),[]);
  assert.deepEqual(H.buildBottleneckSuspects(42),[]);
});
