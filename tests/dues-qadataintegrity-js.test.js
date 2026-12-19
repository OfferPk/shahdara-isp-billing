import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../qa-data-integrity.js';
const results=[];
const check=(name,cond)=>results.push([name,!!cond]);
const cust=(o={})=>({id:'c1',name:'Pattern One',customerNumber:1,monthlySellingAmount:1500,bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:1500,date:'2026-01-05',receiptNumber:'R-1'}]}],...o});
const scan=(customers,opts)=>Q.scanDataIntegrity({customers},opts);
const codes=r=>r.issues.map(i=>i.code);
// 1 normalize urdu/comma/trim fold
check('1 custnum urdu folds', Q.normalizeCustomerNumber('۵')===5 && Q.normalizeCustomerNumber(' ١٢ ')===12);
// 2 custnum bool/hex/array/fraction-string refuse
check('2 custnum bool/hex/array refuse', Q.normalizeCustomerNumber(true)===null && Q.normalizeCustomerNumber('0x5')===null && Q.normalizeCustomerNumber([5])===null && Q.normalizeCustomerNumber('5.5')===null);
// 3 bill due urdu/comma fold, no false BWA
check('3 bill due urdu/comma', !codes(scan([cust({bills:[{month:'2026-01',dueAmount:'۱,۵۰۰',payments:[]}]})])).includes('BILL_WITHOUT_AMOUNT'));
// 4 bill due bool/hex is BWA, negative urdu is NIB
check('4 bill bool BWA + neg urdu NIB', codes(scan([cust({bills:[{month:'2026-01',dueAmount:true,payments:[]}]})])).includes('BILL_WITHOUT_AMOUNT') && codes(scan([cust({bills:[{month:'2026-01',dueAmount:'-۵۰۰',payments:[]}]})])).includes('NEGATIVE_OR_IMPOSSIBLE_BALANCE'));
// 5 payment amount urdu/comma valid
check('5 pay urdu/comma valid', !codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:'۱,۵۰۰',receiptNumber:'R-1'}]}]})])).includes('INVALID_PAYMENT_AMOUNT'));
// 6 payment bool/hex invalid
check('6 pay bool/hex invalid', codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:true,receiptNumber:'R-1'}]}]})])).includes('INVALID_PAYMENT_AMOUNT') && codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:'0x5',receiptNumber:'R-1'}]}]})])).includes('INVALID_PAYMENT_AMOUNT'));
// 7 voided payment skipped for amount+receipt dup
check('7 voided skipped', !codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:1500,receiptNumber:'R-1'},{id:'p2',amount:0,receiptNumber:'R-1',voided:true},{id:'p3',amount:-5,receiptNumber:'R-1',voided:'true'}]}]})])).includes('DUPLICATE_RECEIPT_NUMBER') && !codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p2',amount:0,voided:true}]}]})])).includes('INVALID_PAYMENT_AMOUNT'));
// 8 receipt key bidi/BOM/case fold dup detected
check('8 receipt fold dup', codes(scan([cust({bills:[{month:'2026-01',dueAmount:1500,payments:[{id:'p1',amount:100,receiptNumber:'R-1'},{id:'p2',amount:100,receiptNumber:'\uFEFF r-1\u202e '}]}]})])).includes('DUPLICATE_RECEIPT_NUMBER'));
// 9 orphan id trim/bidi/numeric fold
{const st={getItem:k=>k==='shahdara_customer_adjustments'?JSON.stringify([{id:'v1',customerId:' c1\u202e '},{id:'v2',customerId:1}]):null};
 const r=scan([cust(),cust({id:1,name:'Pattern Two',customerNumber:2,bills:[]})],{storage:st});
 check('9 orphan id fold', !codes(r).includes('ORPHAN_ADJUSTMENT'));}
// 10 invalid referenceDate no throw
{let ok=false; try{const r=scan([cust()],{referenceDate:new Date('garbage')}); ok=typeof r.scannedAt==='string'&&!Number.isNaN(Date.parse(r.scannedAt));}catch{} check('10 invalid refdate',ok);}
// 11 preview/apply nextNumber urdu/bool no collision
{const state={nextCustomerNumber:'۵',customers:[cust({customerNumber:'۵'}),cust({id:'c2',name:'Pattern Two',customerNumber:true,bills:[]})]};
 const sr={issues:[{id:'i1',code:'MISSING_CUSTOMER_NUMBER',canAutoFix:true,customerName:'Pattern Two',customerNumber:null,suggestedFix:{action:'ASSIGN_CUSTOMER_NUMBER',customerId:'c2'}}]};
 const pv=Q.previewDataIntegrityFixes(state,sr); const ap=Q.applyDataIntegrityFixes(state,sr,{referenceDate:new Date('2026-01-02T00:00:00Z')});
 check('11 nextnum fold', pv[0]?.afterValue==='#6' && ap.updatedState.customers[1].customerNumber===6 && ap.updatedState.nextCustomerNumber>=7);}
// 12 selectedIssueIds string/null-issue guard
{const sr={issues:[null,{id:'i1',code:'X',canAutoFix:true,customerName:'P',suggestedFix:{action:'NORMALIZE_NEGATIVE_BILL',customerId:'c1',month:'2026-01'}}]};
 let ok=false; try{ok=Q.previewDataIntegrityFixes({customers:[cust()]},sr,{selectedIssueIds:'xxi1yy'}).length===0 && Q.previewDataIntegrityFixes({customers:[cust()]},sr,{selectedIssueIds:['i1']}).length===1;}catch{}
 check('12 selected ids strict',ok);}
// 13 apply backfill garbage/negative/bool amount refused (no write, no executed)
{const mk=amt=>Q.applyDataIntegrityFixes({customers:[cust({bills:[{month:'2026-01',dueAmount:null,payments:[]}]})]},{issues:[{id:'i1',code:'BILL_WITHOUT_AMOUNT',canAutoFix:true,suggestedFix:{action:'BACKFILL_BILL_AMOUNT',customerId:'c1',month:'2026-01',amount:amt}}]},{referenceDate:new Date('2026-01-02T00:00:00Z')});
 check('13 backfill guard', [NaN,-5,true,'0x5','garbage'].every(a=>{const r=mk(a);return r.fixedCount===0 && r.updatedState.customers[0].bills[0].dueAmount===null;}) && mk('۱,۵۰۰').updatedState.customers[0].bills[0].dueAmount===1500);}
// 14 archive orphan preserves {vouchers} shape + non-array archive no loss
{const store={shahdara_customer_adjustments:JSON.stringify({vouchers:[{id:'v1',customerId:'gone'},{id:'v2',customerId:'c1'}]}),shahdara_orphan_adjustments_v1:JSON.stringify({old:1})};
 const storage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
 const r=Q.applyDataIntegrityFixes({customers:[cust()]},{issues:[{id:'i1',code:'ORPHAN_ADJUSTMENT',canAutoFix:true,suggestedFix:{action:'ARCHIVE_ORPHAN_ADJUSTMENT',voucherId:'v1'}}]},{storage,referenceDate:new Date('2026-01-02T00:00:00Z')});
 const kept=JSON.parse(store.shahdara_customer_adjustments); const arch=JSON.parse(store.shahdara_orphan_adjustments_v1);
 check('14 archive shape', r.fixedCount===1 && Array.isArray(kept.vouchers) && kept.vouchers.length===1 && kept.vouchers[0].id==='v2' && Array.isArray(arch) && arch[0].id==='v1');}
// 15 svg score clamp + dim injection guard
{const svg=Q.renderDataIntegritySvg({scanResult:{integrityScore:150,totalIssues:-2,criticalCount:'۳',warningCount:true,totalEntitiesScanned:'۱۰۰',cleanEntities:-1,autoFixableCount:2},width:'640" onload="x',height:-5});
 check('15 svg clamp/dims', svg.includes('100%') && !svg.includes('onload') && !svg.includes('150%') && svg.includes('100 records audited'));}
// 16 csv formula injection + undefined custnum + null issue
{let csv='';try{csv=Q.generateDataIntegrityReportCsv({issues:[null,{id:'i1',severity:'warning',code:'X',entityType:'customer',entityId:'c1',customerName:'=2+5',month:'2026-01',description:'@cmd',canAutoFix:true,fixDescription:'+fix'}]});
 }catch{} check('16 csv formula', csv.includes("'=2+5") && csv.includes("'@cmd") && !csv.includes('undefined'));}
// 17 cert html escape + scannedAt guard
{let html='';try{html=Q.generateDataIntegrityCertHtml({integrityScore:'۹۵',totalEntitiesScanned:10,totalIssues:1,cleanEntities:9,scannedAt:12345,issues:[{severity:'warning"><script>',code:'X<img>',customerName:'<b>Pattern</b>',customerNumber:1,entityType:'customer',month:'2026-01',description:'<script>alert(1)</script>',fixDescription:'fix & go'}]});
 }catch{} check('17 cert escape', !html.includes('<script>alert') && html.includes('&lt;script&gt;') && html.includes('95%'));}
// 18 whatsapp healthStatus/score guard
{let ok=false; try{const t=Q.formatDataIntegrityWhatsApp({integrityScore:150,criticalCount:'۲',warningCount:-1,totalIssues:'۳',totalEntitiesScanned:10,autoFixableCount:1,healthStatus:42}); ok=t.includes('100%')&&t.includes('Critical (Orphans/Dups): 2');}catch{}
 check('18 whatsapp guard',ok);}
// 19 scan monthlySellingAmount urdu backfill amount + bool 0
{const r=scan([cust({monthlySellingAmount:'۱,۵۰۰',bills:[{month:'2026-01',dueAmount:null,payments:[]}]})]);
 const r2=scan([cust({monthlySellingAmount:true,bills:[{month:'2026-01',dueAmount:null,payments:[]}]})]);
 check('19 backfill amt fold', r.issues[0]?.suggestedFix.amount===1500 && r2.issues[0]?.suggestedFix.amount===0);}
// 20 apply invalid referenceDate no throw + preview backfill amount fold display
{let ok=false; try{const r=Q.applyDataIntegrityFixes({customers:[cust()]},{issues:[]},{referenceDate:'garbage'}); ok=r.success===true;}catch{}
 const pv=Q.previewDataIntegrityFixes({customers:[cust()]},{issues:[{id:'i1',code:'BILL_WITHOUT_AMOUNT',canAutoFix:true,customerName:'P',suggestedFix:{action:'BACKFILL_BILL_AMOUNT',customerId:'c1',month:'2026-01',amount:'۱,۵۰۰'}}]});
 check('20 apply refdate + preview amt', ok && pv[0]?.afterValue==='PKR 1500');}


for (const [name, ok] of results) test(name, () => assert.equal(ok, true));
test('20 counted fixes all pinned', () => assert.equal(results.length, 20));
