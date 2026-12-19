import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../mohalla-ageing.js';
import * as B from '../mohalla-broadcast.js';
import * as C from '../mohalla-cost-estimate.js';
function check(name, fn) { test(name, () => assert.equal(fn(), true)); }
const view=(over={})=>({valid:true,asOfMonth:'2026-11',mohallaTotals:[{key:'BANI',label:'Bani',byBucket:{current:100000,one:0,two:0,threePlus:0},total:100000,billCount:1}],unaged:[],totalOutstanding:100000,...over});

// Ageing 8
check('A1 urdu-digit amounts + bool/blank not fake',()=>{
  const s=A.buildMohallaAgeing(view({mohallaTotals:[{key:'BANI',label:'Bani',byBucket:{current:'۵۰۰۰۰',one:true,two:'',threePlus:'1,000'},total:'۵۱۰۰۰',billCount:'۲'}],totalOutstanding:'۵۱۰۰۰'}),[]);
  const r=s.rows[0]; return r.byBucket.current===50000&&r.byBucket.one===0&&r.byBucket.threePlus===1000&&r.total===51000&&r.billCount===2&&s.sumsMatch;});
check('A2 placeholder mohalla = Unassigned',()=>A.mohallaAgeingKey('—')==='UNASSIGNED'&&A.mohallaAgeingKey('N/A')==='UNASSIGNED'&&A.mohallaAgeingLabel('null')==='Unassigned');
check('A3 known lowercase key merges with view uppercase key, one row',()=>{
  const s=A.buildMohallaAgeing(view(),[{key:'bani',label:'Banii'}]); return s.rows.length===1&&s.rows[0].total===100000;});
check('A4 negative/tampered amounts clamped, no negative dues',()=>{
  const s=A.buildMohallaAgeing(view({mohallaTotals:[{key:'BANI',label:'Bani',byBucket:{current:-5000,one:0,two:0,threePlus:0},total:-5000,billCount:-2}],totalOutstanding:-5000}),[]);
  return s.rows[0].total===0&&s.rows[0].billCount===0&&s.businessTotal===0&&s.rows[0].note==='No dues.';});
check('A5 valid must be true, asOfMonth urdu fold + garbage refused in filename',()=>{
  const bad=A.buildMohallaAgeing(view({valid:'false'}),[]);
  const s=A.buildMohallaAgeing(view({asOfMonth:'۲۰۲۶-۱۱'}),[]);
  return bad.valid===false&&s.asOfMonth==='2026-11'&&A.mohallaAgeingFilename({asOfMonth:'../../etc'})==='mohalla-ageing-unknown.csv'&&A.mohallaAgeingFilename({asOfMonth:'2026-13'})==='mohalla-ageing-unknown.csv';});
check('A6 csv formula guard',()=>{
  const s=A.buildMohallaAgeing(view({mohallaTotals:[{key:'X',label:'=HYPERLINK("http://x")',byBucket:{current:100,one:0,two:0,threePlus:0},total:100,billCount:1}],totalOutstanding:100}),[]);
  const csv=A.mohallaAgeingCsv(s); return csv.includes("'=HYPERLINK")&&!csv.includes('\n=HYPERLINK');});
check('A7 damaged summary/row never throw, no undefined/NaN/script',()=>{
  const html=A.mohallaAgeingHtml({valid:true,asOfMonth:'2026-11',rows:[{label:'Bani',hasDues:true,billCount:'<script>x</script>',total:100}],businessTotal:100,sumsMatch:true});
  const txt=A.mohallaAgeingSummaryText({valid:true});
  const row=A.mohallaAgeingRowText({label:'Bani',hasDues:true,total:100});
  return !html.includes('<script>')&&!txt.includes('undefined')&&!row.includes('NaN')&&!row.includes('undefined');});
check('A8 unaged urdu amount + placeholder known dedupes to unassigned row',()=>{
  const s=A.buildMohallaAgeing(view({mohallaTotals:[],unaged:[{mohallaKey:'',mohallaLabel:'—',amount:'۴۰۰۰۰'}],totalOutstanding:40000}),['—','N/A']);
  return s.rows.length===1&&s.rows[0].label==='Unassigned'&&s.rows[0].unaged===40000&&s.sumsMatch;});

check('A9 alias spelling Banii known merges with Bani view row',()=>{
  const s=A.buildMohallaAgeing(view(),['Banii']); return s.rows.length===1&&s.rows[0].total===100000;});

// Broadcast 8
check('B1 placeholder mohalla never addressed, customer area fallback',()=>{
  const r=B.resolveBroadcastMohallas(['—','N/A','Bani']);
  const aud=B.buildBroadcastAudience({customers:[{id:'c1',mohalla:'—',area:'Bani'}],mohallas:r.mohallas});
  return r.mohallas.length===1&&r.counts.skippedBlank===2&&aud.addressedCustomers===1;});
check('B2 kind/variant separator+case variants',()=>{
  const d=B.buildBroadcastDraft({kind:'Price-Change',variant:'URDU',selection:['Bani']});
  return d.kind==='price_change'&&d.variant==='urdu'&&d.text.includes('پیکیج');});
check('B3 archived variants not counted active',()=>{
  const aud=B.buildBroadcastAudience({customers:[{id:'1',mohalla:'Bani',archived:'true'},{id:'2',mohalla:'Bani',status:'Archived'},{id:'3',mohalla:'Bani'}],mohallas:B.resolveBroadcastMohallas(['Bani']).mohallas});
  return aud.mohallas[0].customerCount===1&&aud.mohallas[0].archivedCount===2;});
check('B4 duplicate customer id counted once',()=>{
  const aud=B.buildBroadcastAudience({customers:[{id:' C1 ',mohalla:'Bani'},{id:'C1',mohalla:'Bani'},{id:'C2',mohalla:'Bani'}],mohallas:B.resolveBroadcastMohallas(['Bani']).mohallas});
  return aud.addressedCustomers===2&&aud.totalCustomers===2;});
check('B5 template placeholder variants replaced, placeholder detail dropped',()=>{
  const d=B.buildBroadcastDraft({kind:'general',selection:['Bani'],detail:'—',templates:{general:{roman:'Notice for {{ Mohallas }}.',urdu:'x'}}});
  return d.text.includes('Banii')&&!d.text.includes('{{')&&d.detail==='';});
check('B6 sent log validates date, dedupes exact repeat, urdu date folds',()=>{
  let log=B.logBroadcastSent([],{mohallas:['Bani'],sentAt:'not-a-date'});
  log=B.logBroadcastSent(log,{mohallas:['Bani'],sentAt:'۲۰۲۶-۱۱-۰۳T10:00:00Z'});
  log=B.logBroadcastSent(log,{mohallas:['Bani'],sentAt:'2026-11-03T10:00:00Z'});
  return log.length===1&&log[0].sentAt==='2026-11-03T10:00:00Z';});
check('B7 sentAt latest by time, uppercase stored key + label fallback; coverage dedupes',()=>{
  const log=[{mohallaKey:'BANII',sentAt:'2026-11-04T10:00:00Z'},{mohallaLabel:'Bani',sentAt:'2026-11-05T10:00:00Z'},{mohallaKey:'banii',sentAt:'2026-11-03T10:00:00Z'}];
  const cov=B.broadcastCoverage(log,[{key:'banii',label:'Banii'},{key:'BANII',label:'Banii'}]);
  return B.broadcastSentAt(log,'Bani')==='2026-11-05T10:00:00Z'&&cov.total===1&&cov.covered===1;});
check('B8 csv formula guard + filename real date/urdu fold + damaged summary',()=>{
  const d=B.buildBroadcastDraft({kind:'general',selection:['=cmd']});
  const csv=B.broadcastCsv(d,[{mohallaKey:'=cmd',sentAt:'2026-11-03T10:00:00Z',channel:'=evil'}]);
  return csv.includes("'=")&&B.broadcastFilename('2026-02-30')==='mohalla-broadcasts-unknown-date.csv'&&B.broadcastFilename('۲۰۲۶-۱۱-۰۳')==='mohalla-broadcasts-2026-11-03.csv'&&!B.broadcastSummaryText({mohallas:[{}]}).includes('undefined');});

// Cost 8
const sheet=(over={})=>({id:'MCE-1',mohalla:'Mohalla A',date:'2026-11-02',estimator:'Owner',items:[{label:'Cable',amount:45000}],...over});
check('C1 urdu digit date/amount + comma amount',()=>{
  const s=C.normalizeMohallaCostEstimateSheet(sheet({date:'۲۰۲۶-۱۱-۰۲',items:[{label:'Cable',amount:'۴۵,۰۰۰'}]}));
  return s&&s.date==='2026-11-02'&&s.items[0].amount===45000;});
check('C2 placeholder id/mohalla/estimator/label refused',()=>{
  return !C.normalizeMohallaCostEstimateSheet(sheet({id:'—'}))&&!C.normalizeMohallaCostEstimateSheet(sheet({mohalla:'N/A'}))&&!C.normalizeMohallaCostEstimateSheet(sheet({estimator:'null'}))&&!C.normalizeMohallaCostEstimateItem({label:'—',amount:100});});
check('C3 whitespace/newline collapse in text fields',()=>{
  const s=C.normalizeMohallaCostEstimateSheet(sheet({mohalla:'  Mohalla\n  A ',estimator:' Own\ter ',items:[{label:' Cable\n roll ',amount:100}]}));
  return s.mohalla==='Mohalla A'&&s.estimator==='Own er'&&s.items[0].label==='Cable roll';});
check('C4 mohalla prefix canonical match/list',()=>{
  const list=[sheet(),sheet({id:'MCE-2',mohalla:'A',date:'2026-11-03'}),sheet({id:'MCE-3',mohalla:'Mohalla B',date:'2026-11-04'})];
  return C.mohallaCostEstimatesForMohalla(list,'a').length===2&&C.mohallaCostEstimateMohallas(list).length===2;});
check('C5 csv formula guard',()=>{
  const csv=C.mohallaCostEstimateCsv([sheet({mohalla:'=cmd',estimator:'+evil',items:[{label:'@x',amount:100}]})]);
  return csv.includes("'=cmd")&&csv.includes("'+evil")&&csv.includes("'@x");});
check('C6 unsafe/huge amount refused, bool refused',()=>{
  return !C.normalizeMohallaCostEstimateItem({label:'Cable',amount:1e21})&&!C.normalizeMohallaCostEstimateItem({label:'Cable',amount:true})&&!C.normalizeMohallaCostEstimateItem({label:'Cable',amount:'99999999999999999999'});});
check('C7 urdu-digit id find/remove + duplicate fold',()=>{
  const list=[sheet({id:'MCE-۱'})];
  return C.findMohallaCostEstimateSheet(list,'MCE-1')!==null&&C.removeMohallaCostEstimateSheet(list,'MCE-1').length===0&&C.normalizeMohallaCostEstimateList([sheet({id:'MCE-۱'}),sheet({id:'MCE-1'})]).length===1;});
check('C8 compareAreas throwing/NaN does not break sort; ancient year refused',()=>{
  const sorted=C.mohallaCostEstimateSorted([sheet({id:'MCE-2',mohalla:'B'}),sheet({id:'MCE-1',mohalla:'A'})],()=>{throw new Error('x')});
  const sorted2=C.mohallaCostEstimateSorted([sheet({id:'MCE-2',mohalla:'B'}),sheet({id:'MCE-1',mohalla:'A'})],()=>NaN);
  return sorted[0].id==='MCE-1'&&sorted2[0].id==='MCE-1'&&!C.validMohallaCostEstimateDay('0001-01-01');});


