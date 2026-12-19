// Installation JS batch: dashboard-otn + dashboard-ptp-tbc + dashboard-synce.
// Invalid/forged evidence never certifies Optimal/LOCKED, unknown enums
// fail-side, ledger duplicate/voided/strict-money guards.
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as otn from '../dashboard-otn.js';
import * as ptp from '../dashboard-ptp-tbc.js';
import * as syn from '../dashboard-synce.js';
const fin = o => Object.values(o||{}).every(v => typeof v !== 'number' || Number.isFinite(v));
const clean = s => typeof s==='string' && !s.includes('<script>') && !s.includes('<img') && !s.includes('NaN') && !s.includes('Infinity');
const checks = [
['otn1 enum+unknown dynamics', () => { otn.resetOtnSimState(); otn.setOtnSimulatedDefect('constructor'); const a=otn.getOtnSimulatedDefect();
  otn.setOtnSimulatedDefect('toString'); const b=otn.getOtnSimulatedDefect();
  const d1=otn.calculateOtnDynamics({},{trunkId:'nope'}), d2=otn.calculateOtnDynamics({},{customFec:'BOGUS'}), d3=otn.calculateOtnDynamics({},{simulatedDefect:'BOGUS'}), d4=otn.calculateOtnDynamics(null,null);
  return a==='NONE'&&b==='NONE'&&[d1,d2,d3].every(d=>d.status===otn.OTN_CONSTANTS.STATUS.UNRESOLVABLE_DEFECT&&d.activeDefect.severity==='critical'&&Number.isFinite(d.preFecBer)&&Number.isFinite(d.fecMarginDb))&&!!d4.trunk; }],
['otn2 multiplier strict urdu', () => { otn.resetOtnSimState(); otn.setOtnBerMultiplier(5);
  for (const v of ['',true,'3abc','0x10',Infinity,[7],null]) otn.setOtnBerMultiplier(v); const a=otn.getOtnBerMultiplier();
  otn.setOtnBerMultiplier('۷'); const b=otn.getOtnBerMultiplier(); otn.resetOtnSimState(); return a===5&&b===7; }],
['otn3 ber math invalid', () => { const sd=otn.OTN_CONSTANTS.FEC_PROFILES.SD_FEC;
  const bip=otn.calculateBip8Statistics(NaN,8000), bip2=otn.calculateBip8Statistics(1e-4,0), bip3=otn.calculateBip8Statistics(2,8000);
  return otn.calculateEffectivePreFecBer(NaN,1,'NONE')===0.5&&otn.calculateEffectivePreFecBer(1e-3,'garbage','NONE')===0.5&&otn.calculateEffectivePreFecBer(-1,1,'NONE')===0.5&&otn.calculateEffectivePreFecBer(1e-3,1,'BOGUS')===0.5
  &&otn.estimatePostFecBer(NaN,sd)===0.5&&otn.estimatePostFecBer(-1,sd)===0.5&&otn.estimatePostFecBer(1e-4,null)===0.5&&otn.estimatePostFecBer(1e-4,{thresholdBer:NaN})===0.5
  &&otn.calculateFecHeadroomMargin(NaN,0.02)===0&&otn.calculateFecHeadroomMargin(0,0.02)===0&&otn.calculateFecHeadroomMargin(1e-3,NaN)===0
  &&bip.backgroundBlockErrorRatio===1&&bip.erroredBlockCount===8000&&bip2.totalFramesSampled===8000&&bip2.backgroundBlockErrorRatio<=1&&bip3.backgroundBlockErrorRatio===1&&fin(bip)&&fin(bip2); }],
['otn4 metrics respects sim', () => { otn.resetOtnSimState(); otn.setOtnSimulatedDefect('OTU_LOF'); const m=otn.calculateOtnMetrics(); otn.resetOtnSimState();
  const m2=otn.calculateOtnMetrics({},{simulatedDefect:'OTU_LOF'}); const m3=otn.calculateOtnMetrics();
  return m.healthyTrunkCount===0&&m.alarmedTrunkCount===5&&m2.alarmedTrunkCount===5&&m3.healthyTrunkCount===5; }],
['otn5 svg forged', () => { const svg=otn.renderOtnDiagramSvg({trunk:{name:'<script>x</script>',distanceKm:NaN,monthlyRevenuePkr:Infinity,allocatedTributarySlots:'<img src=x>',totalTributarySlots:80,activeClientServices:'<svg onload=x>',subscribersCount:NaN},
  rateInfo:{name:'<b>r</b>'},fecProfile:{name:'<i>f</i>',thresholdBer:'x',overheadPct:NaN,netCodingGainDb:Infinity},preFecBer:NaN,postFecBer:Infinity,fecMarginDb:NaN,slotUtilizationPct:NaN,
  activeDefect:{code:'<script>c</script>',severity:'bogus'},status:'<script>s</script>',availableTributarySlots:NaN});
  const svg2=otn.renderOtnDiagramSvg({});
  return clean(svg)&&!svg.includes('<svg onload')&&!svg.includes('<b>r</b>')&&/UNKNOWN|CRITICAL/i.test(svg)&&clean(svg2); }],
['otn6 csv formula quote', () => { const t=otn.SHAHDARA_OTN_TRUNKS[0], on=t.name, oa=t.primaryArea; let csv='';
  try { t.name='=cmd,"x"'; t.primaryArea='+Area, North'; otn.resetOtnSimState(); csv=otn.exportOtnCsv(); } finally { t.name=on; t.primaryArea=oa; }
  return csv.includes(`"'=cmd,""x"""`)&&csv.includes(`"'+Area, North"`); }],
['otn7 modal duplicate null', () => { let toasts=0; const mk=()=>({listeners:{},dataset:{},style:{},value:'',textContent:'',innerHTML:'',addEventListener(e,f){(this.listeners[e]??=[]).push(f);},click(){(this.listeners.click||[]).forEach(f=>f());}});
  const els={}; for (const id of ['dashboardOtnModal','dashboardOpenOtnModalBtn','dashboardOtnModalCloseBtn','dashboardOtnChart','otnModalDiagramContainer','otnTrunkSelect','otnFecModeSelect','otnDefectSimSelect','otnBerSlider','otnBerLabel','otnResetBtn','otnStatCapacity','otnStatPreFec','otnStatPostFec','otnStatMargin','otnStatSlots','otnStatDefect','otnFilterAreaBtn','otnExportJsonBtn','otnExportCsvBtn','otnCopyReportBtn']) els[id]=mk();
  els.dashboardOtnModal.showModal=()=>{}; els.dashboardOtnModal.close=()=>{}; els.dashboardOtnModal.setAttribute=()=>{}; els.dashboardOtnModal.removeAttribute=()=>{};
  const doc={getElementById:id=>els[id]||null,documentElement:{getAttribute:()=>'light'}};
  const opts={document:doc,onToast:()=>toasts++}; otn.setupOtnModal({},opts); otn.setupOtnModal({},opts); els.otnExportJsonBtn.click();
  return toasts===1&&otn.setupOtnModal({},null)===null; }],
['ptp8 setters strict flag', () => { ptp.resetPtpSimState(); ptp.setPtpAsymmetryCompensation(4);
  for (const v of ['',true,'3abc','0x10',Infinity,-2,[5],9999]) ptp.setPtpAsymmetryCompensation(v); const a=ptp.getPtpAsymmetryCompensation();
  ptp.setPtpAsymmetryCompensation('۵'); const b=ptp.getPtpAsymmetryCompensation();
  ptp.setPtpSimulatedWanderNoise(10); for (const v of [Infinity,-1,'x',true,99999]) ptp.setPtpSimulatedWanderNoise(v); const c=ptp.getPtpSimulatedWanderNoise();
  ptp.setPtpSimulatedWanderNoise('۱۲'); const d=ptp.getPtpSimulatedWanderNoise();
  ptp.setPtpSimulatedHoldover('false'); const e=ptp.getPtpSimulatedHoldover(); ptp.setPtpSimulatedHoldover('true'); const f=ptp.getPtpSimulatedHoldover(); ptp.resetPtpSimState();
  return a===4&&b===5&&c===10&&d===12&&e===false&&f===true; }],
['ptp9 cte invalid overcomp', () => { const o=ptp.calculateConstantTimeError(4.2,10), i1=ptp.calculateConstantTimeError(NaN,0), i2=ptp.calculateConstantTimeError('garbage',0), i3=ptp.calculateConstantTimeError(Infinity,0), i4=ptp.calculateConstantTimeError(4.2,'garbage'), i5=ptp.calculateConstantTimeError(-5,0);
  return o.netAsymmetryMeters===5.8&&o.netCteNs===14.2&&[i1,i2,i3,i4,i5].every(x=>Number.isFinite(x.netCteNs)&&x.netCteNs>120); }],
['ptp10 budget invalid unknown', () => { const a=ptp.calculateTimeErrorBudget(NaN,12,0,false,'CLASS_B'), b=ptp.calculateTimeErrorBudget(10,'garbage',0,false,'CLASS_B'),
  c=ptp.calculateTimeErrorBudget(10,12,Infinity,false,'CLASS_B'), d=ptp.calculateTimeErrorBudget(10,12,0,false,'constructor'), e=ptp.calculateTimeErrorBudget(10.3,12,0,'false','CLASS_B'), f=ptp.calculateTimeErrorBudget(10,0,0,false,'CLASS_B');
  return [a,b,c,d].every(x=>x.isCompliant===false&&Number.isFinite(x.maxTeNs)&&Number.isFinite(x.marginNs))&&/unknown/i.test(d.standardLabel)&&e.maxTeNs===22.3&&f.dteNs===0&&f.maxTeNs===10; }],
['ptp11 dynamics unknown invalid', () => { ptp.resetPtpSimState();
  const a=ptp.calculatePtpTbcDynamics({},{nodeId:'nope'}), b=ptp.calculatePtpTbcDynamics({},{compensationMeters:Infinity}), c=ptp.calculatePtpTbcDynamics({},{wanderNoise:'garbage'}),
  d=ptp.calculatePtpTbcDynamics({},{isHoldover:'false'}), e=ptp.calculatePtpTbcDynamics(null,null);
  return [a,b,c].every(x=>x.severity==='critical'&&x.overallStatus===ptp.PTP_TBC_CONSTANTS.STATUS.UNLOCKED&&Number.isFinite(x.timeError.maxTeNs))&&d.severity==='nominal'&&!!e.node; }],
['ptp12 svg forged', () => { const svg=ptp.renderPtpTbcDiagramSvg({node:{name:'<script>n</script>',role:'<script>r</script>',primaryArea:'<script>a</script>',clockClass:'<script>c</script>',radioSitesCount:NaN,subscribersCount:Infinity,monthlyRevenuePkr:NaN},
  timeError:{maxTeNs:NaN,targetLimitNs:Infinity,marginNs:NaN,cteNs:NaN,dteNs:Infinity,isCompliant:true,standardLabel:undefined},asymmetry:{netAsymmetryMeters:NaN,netCteNs:Infinity,rawAsymmetryMeters:NaN,compensationMeters:NaN},severity:'bogus'});
  return clean(svg)&&!svg.includes('CONFORMANT')&&/BREACHED|UNKNOWN/i.test(svg); }],
['ptp13 report csv json modal', () => { const rep=ptp.generatePtpTbcReport({node:{name:'<script>n</script>'}});
  ptp.resetPtpSimState(); const dyn=ptp.calculatePtpTbcDynamics({},{nodeId:'ptp-ravisiphon-tbc'});
  const n=ptp.SHAHDARA_PTP_NODES[3], on=n.name; let csv='';
  try { n.name='=cmd,"x"'; csv=ptp.exportPtpTbcCsv(dyn); } finally { n.name=on; }
  const json=ptp.exportPtpTbcJson(dyn);
  return clean(rep)&&typeof csv==='string'&&csv.includes(`"'=cmd,""x"""`)&&!/Nominal/.test(csv.split('\n').find(l=>l.includes('ptp-ravisiphon'))||'')&&typeof json==='string'&&JSON.parse(json).node.id==='ptp-ravisiphon-tbc'&&ptp.setupPtpTbcModal({})===undefined; }],
['syn14 setters strict flag', () => { syn.resetSyncESimState(); syn.setSyncEHoldoverHours(8);
  for (const v of [Infinity,'garbage',true]) syn.setSyncEHoldoverHours(v); const a=syn.getSyncEHoldoverHours();
  syn.setSyncEHoldoverHours('۱۲'); const b=syn.getSyncEHoldoverHours(); syn.setSyncEHoldoverHours(100); const c=syn.getSyncEHoldoverHours(); syn.setSyncEHoldoverHours(-10); const d=syn.getSyncEHoldoverHours();
  syn.setSyncEJitterSurgeUs(2); syn.setSyncEJitterSurgeUs(Infinity); const e=syn.getSyncEJitterSurgeUs(); syn.setSyncEJitterSurgeUs('۲.۵'); const f=syn.getSyncEJitterSurgeUs();
  syn.setSyncEGnssLossInjected('false'); const g=syn.getSyncEGnssLossInjected(); syn.setSyncEGnssLossInjected('true'); const h=syn.getSyncEGnssLossInjected(); syn.resetSyncESimState();
  return a===8&&b===12&&c===72&&d===0&&e===2&&f===2.5&&g===false&&h===true; }],
['syn15 drift invalid unknown', () => { const vals=[syn.calculateOscillatorHoldoverDrift('BOGUS',12),syn.calculateOscillatorHoldoverDrift('constructor',12),syn.calculateOscillatorHoldoverDrift('OCXO',NaN),syn.calculateOscillatorHoldoverDrift('OCXO',Infinity),syn.calculateOscillatorHoldoverDrift('OCXO','garbage')];
  return vals.every(v=>Number.isFinite(v)&&v>500)&&syn.calculateOscillatorHoldoverDrift('RUBIDIUM',0)===0&&syn.calculateOscillatorHoldoverDrift('RUBIDIUM',-2)===0; }],
['syn16 node garbage overrides', () => { const bc=syn.SHAHDARA_SYNCE_NODES[1];
  const m=syn.calculateNodeSyncMetrics({...bc,basePhaseErrorNs:NaN,baseJitterUs:NaN,ssmQuality:'BOGUS',oscillatorType:'constructor'},{selectedNodeId:bc.id});
  const n=syn.calculateNodeSyncMetrics(null,{});
  const gm=syn.SHAHDARA_SYNCE_NODES[0]; const g=syn.calculateNodeSyncMetrics(gm,{selectedNodeId:gm.id,gnssLossInjected:'false',holdoverHours:0,jitterSurgeUs:0});
  const neg=syn.calculateNodeSyncMetrics(bc,{selectedNodeId:bc.id,jitterSurgeUs:-10});
  return m.syncState==='OUT_OF_SPEC'&&m.badgeClass==='badge-danger'&&m.effectiveSsm==='DNU'&&[m.effectivePhaseErrorNs,m.effectiveJitterUs,m.mtieNs,m.tdevNs,m.slaPacketSlipRiskPct].every(Number.isFinite)
  &&n.syncState==='OUT_OF_SPEC'&&g.syncState==='LOCKED_GNSS'&&neg.syncState==='OUT_OF_SPEC'&&neg.effectiveJitterUs>=bc.baseJitterUs; }],
['syn17 ledger guards', () => { const cust={id:'c1',area:'Shahdara Town',serviceStatus:' Active ',archived:'false',bills:[
    {id:'b1',dueAmount:'۶,۰۰۰',paid:'false'},{id:'b1',dueAmount:6000},{id:'b2',dueAmount:9000,voided:'true'},{id:'b3',dueAmount:5000,paid:'true'},
    {id:'b4',dueAmount:true},{id:'b5',dueAmount:'0x10'},{id:'b6',dueAmount:[5000]},{id:'b7',dueAmount:Infinity}]};
  const m=syn.calculateSyncEMetrics({customers:[cust,{...cust},{id:'c2',area:'Old Townsville',serviceStatus:'active',bills:[{id:'x',dueAmount:7000}]},
    {id:'c3',area:'',bills:[]},{id:'c4',area:12345,bills:[]},null,{id:'c5',area:'n/a',bills:[]},{id:'c6',area:'Shahdara Town',archived:'true',bills:[{id:'y',dueAmount:7000}]}]},
    {selectedNodeId:'synce-node-gm-central'});
  const gm=m.nodes.find(n=>n.id==='synce-node-gm-central');
  return gm.matchedCustomersCount===1&&gm.activeCount===1&&gm.totalDue===6000&&Number.isFinite(m.totalRevenueRisk); }],
['syn18 svg forged', () => { const forged={selectedNode:{id:'x',name:'<script>n</script>',effectivePhaseErrorNs:NaN,absPhaseErrorNs:NaN,syncStateLabel:'<img src=x>',effectiveSsm:'<b>s</b>',oscillatorType:'<i>o</i>',effectiveJitterUs:Infinity,isHoldoverActive:false,holdoverDriftNs:NaN},
  healthIndex:NaN,nodes:[{id:'y',name:'<script>m</script>',effectivePhaseErrorNs:Infinity,absPhaseErrorNs:NaN,effectiveSsm:'<b>s</b>'},{}]};
  const a=syn.renderSyncEClockSvg(forged,{compact:true}), b=syn.renderSyncEClockSvg(forged,{compact:false}), c=syn.renderSyncEClockSvg(null,{width:'x',height:NaN});
  return clean(a)&&clean(b)&&clean(c)&&!a.includes('<b>s</b>'); }],
['syn19 report forged', () => { const a=syn.generateSyncEReport({selectedNode:{name:'<script>n</script>'},healthIndex:NaN});
  const b=syn.generateSyncEReport({selectedNode:{name:'Fake Node',role:undefined,ssmInfo:undefined,effectivePhaseErrorNs:NaN,effectiveJitterUs:Infinity,mtieNs:NaN,tdevNs:NaN,holdoverHours:NaN,atRiskRevenue:Infinity},nodes:[{}],healthIndex:NaN,totalRevenueRisk:Infinity});
  return clean(a)&&clean(b); }],
['syn20 modal duplicate garbage', () => { const saved=globalThis.document; delete globalThis.document; let noDoc;
  try { noDoc=syn.setupSyncEModal({customers:[]}); } catch(e) { noDoc='threw'; }
  const mk=(extra={})=>({listeners:{},dataset:{},style:{},value:'',textContent:'',innerHTML:'',options:[],appendChild(o){this.options.push(o);},addEventListener(e,f){(this.listeners[e]??=[]).push(f);},querySelectorAll:()=>[],...extra});
  const els={}; for (const id of ['dashboardSyncEModal','dashboardOpenSyncEModalBtn','dashboardSyncEModalCloseBtn','synceNodeSelect','synceGnssLossSelect','synceProfileSelect','synceHoldoverSlider','synceHoldoverVal','synceJitterSlider','synceJitterVal','synceResetSimBtn','synceKpiNodeName','synceKpiPhaseError','synceKpiJitter','synceStatusBadge','synceKpiRevenueRisk','synceModalChartWrap','synceNodesTableBody','synceFilterAreaBtn','dashboardCopySyncEReportBtn','dashboardSyncEChart']) els[id]=mk();
  els.dashboardSyncEModal.showModal=()=>{}; els.dashboardSyncEModal.close=()=>{};
  globalThis.document={getElementById:id=>els[id]||null,createElement:()=>({value:'',textContent:''})};
  try { syn.resetSyncESimState(); syn.setupSyncEModal({customers:[]}); syn.setupSyncEModal({customers:[]});
    const dup=(els.synceNodeSelect.listeners.change||[]).length;
    els.synceNodeSelect.value='nope'; els.synceNodeSelect.listeners.change.forEach(f=>f()); const sel=syn.getSyncESelectedNode();
    els.synceProfileSelect.value='bogus'; els.synceProfileSelect.listeners.change.forEach(f=>f()); const prof=syn.getSyncESelectedProfile();
    els.synceHoldoverSlider.value='9999'; els.synceHoldoverSlider.listeners.input.forEach(f=>f()); const hold=syn.getSyncEHoldoverHours();
    els.synceJitterSlider.value='999'; els.synceJitterSlider.listeners.input.forEach(f=>f()); const jit=syn.getSyncEJitterSurgeUs();
    syn.resetSyncESimState();
    return noDoc!== 'threw'&&dup===1&&sel==='synce-node-gm-central'&&prof===syn.SYNCE_CONSTANTS.PTP_PROFILES.G8275_1&&hold===72&&jit===10;
  } finally { if (saved===undefined) delete globalThis.document; else globalThis.document=saved; syn.resetSyncESimState(); } }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
