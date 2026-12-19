// Installation JS batch: dashboard-kerr + dashboard-y1731-oam +
// dashboard-microwave. Invalid/forged evidence never certifies
// Optimal/SLA-compliant, unknown enums fail-side, ledger
// duplicate/archived/voided/strict-money guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../dashboard-kerr.js';
import * as y from '../dashboard-y1731-oam.js';
import * as m from '../dashboard-microwave.js';

const fin=o=>Object.values(o).every(v=>typeof v!=='number'||Number.isFinite(v));
const checks = [
// KERR 1-7
['k1 setters strict+urdu+proto',()=>{k.resetKerrSimState();k.setKerrSelectedFiberType('constructor');const a=k.getKerrSelectedFiberType();
 k.setKerrLaunchPowerDbm(4);k.setKerrLaunchPowerDbm('');const b=k.getKerrLaunchPowerDbm();k.setKerrLaunchPowerDbm(true);const c=k.getKerrLaunchPowerDbm();
 k.setKerrLaunchPowerDbm('0x5');const d=k.getKerrLaunchPowerDbm();k.setKerrLaunchPowerDbm('۵');const e=k.getKerrLaunchPowerDbm();
 k.setKerrChannelCount(8);k.setKerrChannelCount('20junk');const f=k.getKerrChannelCount();k.setKerrChannelCount('۱۶');const g=k.getKerrChannelCount();
 k.setKerrGridSpacingGhz(50);k.setKerrGridSpacingGhz('100junk');const h=k.getKerrGridSpacingGhz();k.setKerrGridSpacingGhz('۱۰۰');const i=k.getKerrGridSpacingGhz();
 k.resetKerrSimState();return a==='SSMF_G652D'&&b===4&&c===4&&d===4&&e===5&&f===8&&g===16&&h===50&&i===100}],
['k2 dynamics garbage critical finite',()=>{const d=k.calculateKerrDynamics({lengthKm:NaN,launchPowerDbm:Infinity,channels:'junk',fiberKey:'constructor',gridGhz:'junk'});
 return d.status==='Critical'&&fin(d)&&!!d.fiber&&d.fiber.effectiveAreaUm2>0}],
['k3 dynamics out-of-range clamp+critical',()=>{const d=k.calculateKerrDynamics({lengthKm:-5,launchPowerDbm:999,channels:999,gridGhz:999});
 const d2=k.calculateKerrDynamics({lengthKm:28.5,launchPowerDbm:'۳',channels:'۱۶',gridGhz:'۱۰۰'});
 return d.status==='Critical'&&d.channels<=48&&d.launchPowerDbm<=12&&fin(d)&&d2.channels===16&&d2.gridGhz===100&&d2.launchPowerDbm===3}],
['k4 metrics ledger dup/archived/null/area',()=>{const cust={id:'c1',area:' Ravi Siphon ',serviceStatus:' Active ',archived:'false',bills:[{id:'b1',dueAmount:6000}]};
 const r=k.calculateKerrMetrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eRavi Siphon',serviceStatus:'active',bills:[{id:'b2',dueAmount:3000}]},{id:'c3',area:'Ravi Siphon',serviceStatus:'active',archived:'true',bills:[{id:'b3',dueAmount:9000}]},{id:'c4',area:'n/a',serviceStatus:'active',bills:[]}]},{});
 return r.totalLinkedSubscribers===2&&r.activeLinkedSubscribers===2&&r.monthlyRecurringRevenuePkr===9000}],
['k5 metrics strict money voided latest',()=>{const r=k.calculateKerrMetrics({customers:[
 {id:'a',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b1',dueAmount:'۶,۰۰۰'},{id:'b2',dueAmount:9000,voided:'true'}]},
 {id:'b',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b3',dueAmount:true},{id:'b4',dueAmount:'0x10'}]},
 {id:'c',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b5',dueAmount:-5000}]}
]},{});
 // a=6000 (voided latest skipped), b/c no valid bill -> 0, no phantom ARPU
 return r.monthlyRecurringRevenuePkr===6000}],
['k6 metrics unknown options not optimal-forged',()=>{const r=k.calculateKerrMetrics({customers:[]},{linkId:'nope',fiberKey:'constructor',launchPowerDbm:'junk',channels:'junk',gridGhz:'junk'});
 return r.dynamics.status==='Critical'&&fin(r.dynamics)}],
['k7 forged svg/report',()=>{const svg=k.renderKerrDiagramSvg({link:{name:'<script>x</script>'},dynamics:{status:'Optimal',spmThresholdDbm:NaN,phiSpmRad:Infinity,phiXpmRad:NaN,fwmCrosstalkDbc:NaN,osnrPenaltyDb:Infinity,spmThresholdMarginDb:NaN}});
 const rep=k.generateKerrReport({});const rep2=k.generateKerrReport(null);
 return typeof svg==='string'&&!svg.includes('<script>')&&!svg.includes('NaN')&&!svg.includes('Infinity')&&typeof rep==='string'&&typeof rep2==='string'&&!rep.includes('NaN')}],
// Y1731 8-14
['y8 enum proto/unknown not compliant',()=>{const s={...y.SHAHDARA_Y1731_SERVICES[0],slaProfileKey:'constructor',ccmIntervalKey:'toString'};
 const d=y.calculateY1731Dynamics(s,{ccmIntervalKey:'NOPE'});
 return !!d.slaProfile&&!!d.ccmInterval&&d.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&d.availabilityState!=='AVAILABLE'}],
['y9 garbage span/queue/loss finite not compliant',()=>{const s={...y.SHAHDARA_Y1731_SERVICES[0],spanLengthKm:NaN,intermediateMips:'junk',baselineQueueDelayMs:Infinity,baselineLossPct:NaN,monthlyRevenuePkr:'junk',subscribersCount:-5};
 const d=y.calculateY1731Dynamics(s,{injectedQueueDelayMs:NaN,injectedLossPct:Infinity});
 return fin(d)&&fin(d.propagationDelay)&&d.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&d.receivedFramesCount>=0&&d.penaltyPkr>=0}],
['y10 loss clamp + urdu inputs',()=>{const d=y.calculateY1731Dynamics(y.SHAHDARA_Y1731_SERVICES[0],{injectedLossPct:250,injectedQueueDelayMs:1});
 const d2=y.calculateY1731Dynamics(y.SHAHDARA_Y1731_SERVICES[0],{injectedLossPct:'۰٫۵',injectedQueueDelayMs:'۱'});
 return d.flrPct===100&&d.receivedFramesCount===0&&d.lostFramesCount===10000&&d2.flrPct===0.5&&d2.propagationDelay.queueDelayUs===1000}],
['y11 negative queue/loss not optimal',()=>{const d=y.calculateY1731Dynamics(y.SHAHDARA_Y1731_SERVICES[0],{injectedQueueDelayMs:-5,injectedLossPct:-1});
 return d.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&d.flrPct>=0&&d.propagationDelay.queueDelayUs>=0}],
['y12 metrics ledger dup/archived/null/area',()=>{const cust={id:'c1',area:' Shahdara Town ',archived:'false'};
 const r=y.calculateY1731Metrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eBaradari'},{id:'c3',area:'Shahdara Town',archived:'true'},{id:'c4',area:'n/a'}]},{});
 return r.actualCustomersInArea===2}],
['y13 csv formula/quote escape',()=>{const d=y.calculateY1731Dynamics({...y.SHAHDARA_Y1731_SERVICES[0],id:'=cmd',name:'"x",\r\n=evil',primaryArea:'+area'},{});
 const csv=y.exportY1731Csv({dynamics:d});
 return !csv.includes('\r\n=evil')&&csv.includes("'=cmd")&&csv.includes('""x""')}],
['y14 forged report/json/svg',()=>{const rep=y.generateY1731Report({});const js=y.exportY1731Json(null);const svg=y.renderY1731DiagramSvg({});
 return typeof rep==='string'&&typeof js==='string'&&typeof svg==='string'&&!rep.includes('NaN')&&!svg.includes('NaN')&&!svg.includes('Infinity')}],
// MICROWAVE 15-20
['m15 setters strict+urdu',()=>{m.setMicrowaveRainRate(20);m.setMicrowaveRainRate('');const a=m.getMicrowaveRainRate();
 m.setMicrowaveRainRate(true);const b=m.getMicrowaveRainRate();m.setMicrowaveRainRate('0x10');const c=m.getMicrowaveRainRate();
 m.setMicrowaveRainRate('۳۰');const d=m.getMicrowaveRainRate();
 m.setMicrowaveFrequencyOverride(11);m.setMicrowaveFrequencyOverride(-5);const e=m.getMicrowaveFrequencyOverride();
 m.setMicrowaveFrequencyOverride('junk');const f=m.getMicrowaveFrequencyOverride();m.setMicrowaveFrequencyOverride('۵٫۸');const g=m.getMicrowaveFrequencyOverride();
 m.setMicrowaveFrequencyOverride(null);m.setMicrowaveRainRate(15);
 return a===20&&b===20&&c===20&&d===30&&e===11&&f===11&&g===5.8}],
['m16 budget garbage rain/freq finite not optimal',()=>{const r=m.calculateMicrowaveLinkBudget({customers:[]},{linkId:'station-to-vandala',rainRate:'junk',frequencyGhz:-5});
 const r2=m.calculateMicrowaveLinkBudget({customers:[]},{rainRate:Infinity,frequencyGhz:NaN});
 return fin(r.budget)&&fin(r2.budget)&&r.risk.statusTier!=='optimal'&&r2.risk.statusTier!=='optimal'}],
['m17 budget urdu rain/freq',()=>{const r=m.calculateMicrowaveLinkBudget({customers:[]},{linkId:'station-to-vandala',rainRate:'۲۵',frequencyGhz:'۲۴'});
 return r.inputs.rainRateMmH===25&&r.inputs.carrierFreqGhz===24&&fin(r.budget)}],
['m18 ledger dup/archived/null/area/status',()=>{const cust={id:'c1',area:' Vandala Road ',serviceStatus:' Offline ',archived:'false',monthlyRate:2000};
 const r=m.calculateMicrowaveLinkBudget({customers:[null,cust,{...cust},{id:'c2',area:'\u202eZia Town',serviceStatus:'active',monthlyRate:3000},{id:'c3',area:'Vandala Road',archived:'true',monthlyRate:9000}]},{linkId:'station-to-vandala',rainRate:0});
 return r.ledger.totalAreaCustomers===2&&r.ledger.offlineSubscribers===1&&r.ledger.activeSubscribers===1&&r.ledger.totalMonthlyBilledPkr===5000}],
['m19 ledger strict money',()=>{const r=m.calculateMicrowaveLinkBudget({customers:[
 {id:'a',area:'Vandala Road',serviceStatus:'active',monthlyRate:'۲,۰۰۰'},
 {id:'b',area:'Vandala Road',serviceStatus:'active',monthlyRate:true},
 {id:'c',area:'Vandala Road',serviceStatus:'active',monthlyRate:'0x10'},
 {id:'d',area:'Vandala Road',serviceStatus:'active',monthlyRate:-5000}
]},{linkId:'station-to-vandala',rainRate:0});
 return r.ledger.totalMonthlyBilledPkr===2000}],
['m20 forged svg/report',()=>{const svg=m.renderMicrowaveLinkSvg({link:{name:'<script>x</script>'},budget:{actualRslDbm:NaN},risk:{statusLabel:'<img>'},ledger:{}});
 const rep=m.generateMicrowaveBriefingReport({});const rep2=m.generateMicrowaveBriefingReport({link:{name:'X'},inputs:{},budget:{},risk:{},ledger:{},fleetSummary:'junk'});
 return typeof svg==='string'&&!svg.includes('<script>')&&!svg.includes('NaN')&&typeof rep==='string'&&typeof rep2==='string'&&!rep2.includes('NaN')&&!rep2.includes('undefined')}],];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
