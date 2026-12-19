import test from 'node:test';
import assert from 'node:assert/strict';
import * as tr from '../nav-otdr-trace.js';
import * as dz from '../nav-otdr-deadzone.js';
import * as lc from '../nav-otdr-launch-cable.js';
// Pattern-fake data only. Probe on original modules: 0/18; patched: 18/18.
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('T1 urdu wavelength/pulse + invalid corridor fallback', () => {
  const __r = (() => {
  tr.resetOtdrMobileState(); tr.setOtdrSelectedWavelength('۱۵۵۰'); tr.setOtdrSelectedPulseWidth('۵۰');
  const ok1=tr.getOtdrSelectedWavelength()===1550 && tr.getOtdrSelectedPulseWidth()===50;
  tr.setOtdrSelectedCorridor('no-such-corridor');
  const ok2=tr.getOtdrSelectedCorridor()===tr.SHAHDARA_OTDR_CORRIDORS[0].id;
  const ev=tr.calculateOtdrTracePhysics(tr.SHAHDARA_OTDR_CORRIDORS[0],{wavelength:'۱۵۵۰',storage:store()});
  tr.resetOtdrMobileState();
  return ok1&&ok2&&ev.wavelength===1550&&ev.alphaDbPerKm===0.20;
  })();
  assert.equal(__r, true);
});

test('T2 record placeholder/bool/urdu/zero/clamp/forge', () => {
  const __r = (() => {
  const s=store();
  const bad=tr.recordOtdrEventResolution('N/A','ev-5','Fake Tech',0.05,'x',s);
  const r=tr.recordOtdrEventResolution('otdr-cr-01','ev-5','n/a','۰٫۰۴','done\n*Forged:* yes',s);
  const z=tr.recordOtdrEventResolution('otdr-cr-01','ev-4','Fake Tech',0,'ok',s);
  const b=tr.recordOtdrEventResolution('otdr-cr-01','ev-3','Fake Tech',true,'ok',s);
  const big=tr.recordOtdrEventResolution('otdr-cr-01','ev-2','Fake Tech',999,'ok',s);
  return bad===null && r.technicianName==='Lineman On-Duty' && r.resolvedLossDb===0.04 && !r.notes.includes('\n') &&
    z.resolvedLossDb===0 && b.resolvedLossDb===0.05 && big.resolvedLossDb<=30;
  })();
  assert.equal(__r, true);
});

test('T3 physics null/case/urdu/out-of-order finite', () => {
  const __r = (() => {
  const empty=tr.calculateOtdrTracePhysics(null,{storage:store()});
  const corridor={id:'fake-1',code:'FAKE',name:'Fake',area:'Fake Area',totalLengthKm:2,baseWavelength:1310,basePulseWidthNs:30,events:[
    {id:'e1',type:'splice',distanceMeters:'۱۰۰۰',lossDb:'۰٫۴۲',landmark:'Fake Pole'},
    {id:'e2',type:'break',distanceMeters:500,lossDb:20,landmark:'Fake Break'}]};
  const ev=tr.calculateOtdrTracePhysics(corridor,{storage:store()});
  return empty.events.length===0 && Number.isFinite(empty.cumulativeLossDb) &&
    ev.events[0].status==='High Loss' && ev.events[1].status==='Fiber Break' && ev.cumulativeLossDb>20 && ev.cumulativeLossDb<21;
  })();
  assert.equal(__r, true);
});

test('T4 summary null entries/urdu balance/no alias double-count', () => {
  const __r = (() => {
  tr.resetOtdrMobileState();
  const state={customers:[null,{id:'c1',area:'Shahdara Town'},{id:'c2',area:42}],
    bills:[null,{customerId:'c1',balance:'۳۵۰۰'},{customerId:'c1',balance:true},{customerId:'c2',balance:-5}]};
  const s=tr.calculateOtdrMobileSummary(state,{storage:store()});
  const cr=s.corridors[0];
  return cr.linkedSubscribers===1 && cr.linkedDues===3500 && s.totalDuesAtRisk>=3500;
  })();
  assert.equal(__r, true);
});

test('T5 svg null/injection/width guard', () => {
  const __r = (() => {
  const svg=tr.renderMobileOtdrTraceSvg(null);
  const corridor={...tr.SHAHDARA_OTDR_CORRIDORS[0],name:'<script>alert(1)</script>',code:'<b>X</b>'};
  const ev=tr.calculateOtdrTracePhysics(corridor,{storage:store()});
  ev.criticalBreakLandmark='<img src=x onerror=alert(1)>';
  const svg2=tr.renderMobileOtdrTraceSvg(ev,{width:'۵۶۰',height:true});
  return svg.includes('<svg') && !svg2.includes('<script>') && !svg2.includes('<img') && svg2.includes('viewBox="0 0 560 240"');
  })();
  assert.equal(__r, true);
});

test('T6 dispatch null/forge/missing alias', () => {
  const __r = (() => {
  const a=tr.generateOtdrDispatchOrder(null,null);
  const corridor={code:'FAKE-1',name:'Fake\n*Corridor:* Forged',area:'Fake Area',cableType:'Fake',totalLengthKm:2,refractiveIndex:1.468,linemanCrew:'Crew\n*Assigned:* Forged'};
  const ev={wavelength:1310,pulseWidth:30,cumulativeLossDb:1.2,events:[{type:'Splice',distanceMeters:100,effectiveLoss:0.1,status:'Normal',landmark:'Pole\n*Landmark:* Forged'}]};
  const b=tr.generateOtdrDispatchOrder(corridor,ev);
  return a.includes('DISPATCH') && !b.includes('\n*Corridor:* Forged') && !b.includes('\n*Assigned:* Forged') && !b.includes('\n*Landmark:* Forged');
  })();
  assert.equal(__r, true);
});

test('D1 null/case/urdu/bool/false-string/wavelength', () => {
  const __r = (() => {
  const a=dz.calculateDeadZoneMetrics(null);
  const b=dz.calculateDeadZoneMetrics({pulseId:'pulse_100ns',fiberLengthMeters:'۱۰۰۰',launchLengthMeters:'۳۰۰',hasLaunchCable:'true',hasTailCable:'false',wavelengthNm:'۱۵۵۰'});
  const c=dz.calculateDeadZoneMetrics({pulseId:'PULSE_30NS',fiberLengthMeters:true,launchLengthMeters:true,hasLaunchCable:'false',wavelengthNm:9999});
  return a.pulseWidthNs===3 && b.pulseWidthNs===100 && b.fiberLengthMeters===1000 && b.launchLengthMeters===300 &&
    b.hasTailCable===false && b.wavelengthNm===1550 && b.fiberLossDbPerKm===0.20 &&
    c.fiberLengthMeters===100 && c.hasLaunchCable===false && c.wavelengthNm===1310;
  })();
  assert.equal(__r, true);
});

test('D2 launch clears ADZ but below recommended is marginal not optimal', () => {
  const __r = (() => {
  const m=dz.calculateDeadZoneMetrics({pulseId:'PULSE_30NS',fiberLengthMeters:1000,hasLaunchCable:true,launchLengthMeters:20});
  return m.firstConnectorTestable===true && m.unmeasurableBlindZoneMeters===0 &&
    m.launchAdequacyVerdict==='MARGINAL' && !m.recommendation.startsWith('OPTIMAL');
  })();
  assert.equal(__r, true);
});

test('D3 save null/forge id-timestamp/placeholder', () => {
  const __r = (() => {
  dz.clearDeadZoneAudits();
  const a=dz.saveDeadZoneAudit(null);
  const b=dz.saveDeadZoneAudit({id:'forged',timestamp:'1999-01-01',location:'N/A',notes:'x\nForged'});
  const ok=a && typeof a.id==='string' && b.id!=='forged' && !b.timestamp.startsWith('1999') && b.location!=='N/A' && !String(b.notes).includes('\n');
  dz.clearDeadZoneAudits();
  return ok;
  })();
  assert.equal(__r, true);
});

test('D4 svg partial/nan/string/width', () => {
  const __r = (() => {
  const svg=dz.renderOtdrDeadzoneTraceSvg({pulseWidthNs:'<script>x</script>',edzMeters:'۳٫۵',adzMeters:NaN,hasLaunchCable:true,launchLengthMeters:'۱۵۰',fiberLengthMeters:'۱۰۰۰',launchAdequacyVerdict:'ADEQUATE',firstConnectorTestable:true},{width:true,height:'۳۰۰'});
  return svg.includes('<svg') && !svg.includes('<script>') && !svg.includes('NaN') && svg.includes('viewBox="0 0 720 300"');
  })();
  assert.equal(__r, true);
});

test('D5 whatsapp null/forge/placeholder', () => {
  const __r = (() => {
  const a=dz.generateDeadzoneWhatsAppReport(null,{location:'N/A',technician:'Fake\n*Tech:* Forged'});
  return a.includes('DEAD ZONE') && !a.includes('NaN') && !a.includes('\n*Tech:* Forged') && !a.includes('*Location:* N/A');
  })();
  assert.equal(__r, true);
});

test('D6 csv non-array/null/zero/formula', () => {
  const __r = (() => {
  const csv=dz.exportDeadZoneAuditsCsv([null,{timestamp:'2026-01-01',location:'=2+2',pulseWidthNs:0,edzMeters:0,adzMeters:0,fiberLengthMeters:0,launchLengthMeters:0,launchAdequacyVerdict:'ADEQUATE',firstConnectorTestable:true,dynamicRangeDb:0,notes:'@SUM(A1)'}]);
  const empty=dz.exportDeadZoneAuditsCsv('nope');
  return typeof csv==='string' && csv.includes('"\'=2+2"') && csv.includes('"0"') && csv.includes('"\'@SUM(A1)"') && typeof empty==='string' && empty.includes('Timestamp');
  })();
  assert.equal(__r, true);
});

test('L1 null/case/urdu/bool/nan', () => {
  const __r = (() => {
  const a=lc.calculateOtdrLaunchMetrics(null);
  const b=lc.calculateOtdrLaunchMetrics({pulseWidthKey:'pulse_30ns',fiberTypeKey:'g657a1',wavelength:'۱۵۵۰',launchCableLengthM:'۵۰۰',futLengthM:'۲۴۰۰',tailCableLengthM:'۳۰۰',nearEndReflectanceDb:'−۵۲',nearEndLossDb:'۰٫۲۵',farEndLossDb:'۰٫۲۸'});
  const c=lc.calculateOtdrLaunchMetrics({launchCableLengthM:true,futLengthM:NaN,tailCableLengthM:'0x10',nearEndLossDb:true});
  return a.launchLenM===500 && b.pulse.durationNs===30 && b.fiber.id==='G657A1' && b.wavelength===1550 && b.launchLenM===500 && b.nearEndReflectanceDb===-52 &&
    c.launchLenM===0 && c.futLenM===2400 && c.tailLenM===0 && c.nearEndLossDb===0.25;
  })();
  assert.equal(__r, true);
});

test('L2 measured zero loss stays zero, negative clamps zero', () => {
  const __r = (() => {
  const m=lc.calculateOtdrLaunchMetrics({launchCableLengthM:500,futLengthM:1000,tailCableLengthM:300,nearEndLossDb:0,farEndLossDb:-2});
  return m.nearEndLossDb===0 && m.farEndLossDb===0;
  })();
  assert.equal(__r, true);
});

test('L3 far-end loss above pass limit not EXCELLENT', () => {
  const __r = (() => {
  const m=lc.calculateOtdrLaunchMetrics({pulseWidthKey:'PULSE_30NS',launchCableLengthM:500,futLengthM:1000,tailCableLengthM:300,nearEndReflectanceDb:-52,nearEndLossDb:0.25,farEndLossDb:0.9});
  return m.isOverallPass===false && m.qualityRating.startsWith('MARGINAL');
  })();
  assert.equal(__r, true);
});

test('L4 svg partial/injection/width', () => {
  const __r = (() => {
  const svg=lc.renderOtdrLaunchDiagramSvg({qualityRating:'<script>x</script>',ratingColor:'red" onload="alert(1)'},{width:'۷۲۰',height:true});
  const full=lc.renderOtdrLaunchDiagramSvg(lc.calculateOtdrLaunchMetrics({}));
  return svg.includes('<svg') && !svg.includes('<script>') && !svg.includes('onload=') && !svg.includes('NaN') && svg.includes('viewBox="0 0 720 300"') && full.includes('x="180"') && full.includes('x="350"') && full.includes('x="520"');
  })();
  assert.equal(__r, true);
});

test('L5 whatsapp null/forge/placeholder', () => {
  const __r = (() => {
  const a=lc.formatOtdrLaunchWhatsApp(null,{area:'N/A',technicianName:'Fake\n*Technician:* Forged'});
  return a.includes('LAUNCH CABLE AUDIT') && !a.includes('NaN') && !a.includes('\n*Technician:* Forged') && !a.includes('*Area / علاقہ:* N/A');
  })();
  assert.equal(__r, true);
});

test('L6 csv non-array/null/formula/non-string/zero', () => {
  const __r = (() => {
  const csv=lc.generateOtdrLaunchCsv([null,{timestamp:'2026-01-01',area:'=2+2',technicianName:42,wavelength:1310,pulseWidth:'30 ns',launchLenM:0,futLenM:1000,tailLenM:0,nearEndLossDb:0,nearEndReflectanceDb:-52,farEndLossDb:0,totalLinkLossDb:1,ghostEchoDetected:false,qualityRating:'EXCELLENT',isOverallPass:true}]);
  const empty=lc.generateOtdrLaunchCsv('nope');
  return csv.includes('"\'=2+2"') && csv.includes('"42"') && empty.includes('Timestamp');
  })();
  assert.equal(__r, true);
});
