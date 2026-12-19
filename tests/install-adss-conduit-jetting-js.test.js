import test from 'node:test';
import assert from 'node:assert/strict';
const A = await import('../qa-adss-sag-tension.js');
const C = await import('../qa-conduit-pulling-tension.js');
const J = await import('../qa-cable-jetting-blowing.js');
let n=0; const t=(name,fn)=>test((++n)+' '+name,fn);
const ok=(c,m)=>{if(!c)throw new Error(m||'assert')};
// ADSS 1-7
t('1 adss evaluate invalid never certifies + urdu digits + damper string false',()=>{
 for(const inp of [{cableTypeId:'NOPE'},{envConditionId:'NOPE'},{crossingClassId:'NOPE'},{spanLengthM:'garbage'},{spanLengthM:Infinity},{spanLengthM:true},{spanLengthM:-5},{initialTensionN:0},{poleAttachmentHeightM:1}])
   {const r=A.evaluateAdssSagTension({cableTypeId:'ADSS_24F_100M',envConditionId:'SPRING_EDS_NOMINAL',crossingClassId:'RESIDENTIAL_STREET',spanLengthM:45,poleAttachmentHeightM:7.2,initialTensionN:650,...inp});ok(r.verdict.id.startsWith('FAILED')&&r.invalidInput,JSON.stringify(inp)+' -> '+r.verdict.id)}
 const u=A.evaluateAdssSagTension({cableTypeId:'ADSS_24F_100M',envConditionId:'LAHORE_SUMMER_HEAT',crossingClassId:'COMMERCIAL_ROADWAY',spanLengthM:'۶۵',poleAttachmentHeightM:'۸.۵',initialTensionN:'۱۱۰۰'});
 ok(u.verdict.id==='CERTIFIED_OPTIMAL'&&u.spanLengthM===65,'urdu '+u.verdict.id+' '+u.spanLengthM);
 const d=A.evaluateAdssSagTension({cableTypeId:'ADSS_48F_RIVER_CROSSING',envConditionId:'MONSOON_HIGH_WIND',crossingClassId:'NATIONAL_HIGHWAY_RAILWAY',spanLengthM:160,poleAttachmentHeightM:12.5,initialTensionN:2600,hasVibrationDamperInstalled:'false'});
 ok(d.hasVibrationDamperInstalled===false&&d.verdict.id==='CONDITIONAL_PASS','damper string '+d.verdict.id)});
t('2 adss calc invalid fail-side finite + urdu',()=>{
 ok(Number.isFinite(A.calculateWindPressure(Infinity))&&A.calculateWindPressure(Infinity)>A.calculateWindPressure(0),'wind inf');
 ok(A.calculateWindPressure('garbage')>0&&A.calculateWindPressure(true)>0,'wind garbage calm');
 ok(Math.abs(A.calculateWindPressure('۱۰۰')-A.calculateWindPressure(100))<1e-9,'wind urdu');
 const s=A.calculateMidspanSag('garbage','garbage','garbage');ok(Number.isFinite(s.resultantSagM)&&s.sagPercentOfSpan>10,'sag garbage '+JSON.stringify(s));
 ok(A.calculateEverydayStressPercent('garbage',10000)>20,'eds garbage');
 ok(A.calculateAeolianFrequencyAndDampers('garbage','garbage','garbage').dampersRequired===true,'aeolian garbage')});
t('3 adss validate placeholder/inf/bool/unknown/null + urdu valid',()=>{
 ok(A.validateAdssSagTensionInput({customer:'Pattern Customer',route:'Pole 1-2',spanLengthM:'۶۵',poleAttachmentHeightM:'۸.۵',initialTensionN:'۱۱۰۰',cableTypeId:'ADSS_24F_100M'}).valid,'urdu valid');
 for(const inp of [{customer:'Sample Customer'},{customer:'Pattern',route:'x',spanLengthM:Infinity,poleAttachmentHeightM:8,initialTensionN:800},{customer:'Pattern',route:'x',spanLengthM:true,poleAttachmentHeightM:8,initialTensionN:800},{customer:'Pattern',route:'x',spanLengthM:65,poleAttachmentHeightM:8,initialTensionN:800,cableTypeId:'NOPE'}])
   ok(!A.validateAdssSagTensionInput(inp).valid,JSON.stringify(inp));
 ok(!A.validateAdssSagTensionInput(null).valid,'null crash')});
t('4 adss record placeholder/forged/garbage analysis',()=>{
 const good=A.evaluateAdssSagTension(A.SHAH_ADSS_PRESETS.PRESET_VANDALA_COMMERCIAL_ROAD);
 const forged={...good,netGroundClearanceM:2,edsPercent:30,verdict:A.ADSS_VERDICTS.CERTIFIED_OPTIMAL};
 const r=A.buildAdssSagTensionRecord({customer:'Sample Customer',route:{},technicianName:42},forged);
 ok(r.status==='ACTION_REQUIRED','forged status '+r.status);ok(r.customer!=='Sample Customer'&&typeof r.route==='string'&&typeof r.technicianName==='string','placeholder/types');
 const r2=A.buildAdssSagTensionRecord({customer:'Pattern'}, {verdict:undefined});ok(r2.status==='ACTION_REQUIRED','garbage analysis')});
t('5 adss metrics junk/dup/inf/forged/nonarray',()=>{
 const good=A.buildAdssSagTensionRecord(A.SHAH_ADSS_PRESETS.PRESET_VANDALA_COMMERCIAL_ROAD);
 const forged=JSON.parse(JSON.stringify(good));forged.certId='ADSS-FORGED';forged.analysis.netGroundClearanceM=2;
 const m=A.calculateAdssSagTensionMetrics([null,'junk',good,good,forged,{certId:'X',analysis:{spanLengthM:Infinity,verdict:{id:'CERTIFIED_OPTIMAL'}}}]);
 ok(m.totalInspections===3&&m.optimalCount===1&&Number.isFinite(m.avgSpanLengthM),JSON.stringify(m));
 ok(A.calculateAdssSagTensionMetrics('junk').totalInspections===0,'nonarray')});
t('6 adss whatsapp forged/missing safe',()=>{
 const good=A.buildAdssSagTensionRecord(A.SHAH_ADSS_PRESETS.PRESET_VANDALA_COMMERCIAL_ROAD);
 const forged=JSON.parse(JSON.stringify(good));forged.analysis.netGroundClearanceM=2;forged.analysis.edsPercent=30;
 const wa=A.formatAdssSagTensionCertWhatsApp(forged);ok(!wa.includes('Certified Optimal')&&wa.includes('🚨'),'forged wa');
 ok(typeof A.formatAdssSagTensionCertWhatsApp({analysis:{verdict:{id:'CERTIFIED_OPTIMAL',name:'x'}}})==='string','partial crash');
 ok(A.formatAdssSagTensionCertWhatsApp(null)==='','null')});
t('7 adss csv formula/null/nonarray',()=>{
 const csv=A.generateAdssSagTensionCertsCsv([null,{certId:'=cmd',customer:'+evil',route:'@evil',analysis:{}}]);
 ok(csv.includes("'=cmd")&&csv.includes("'+evil")&&csv.includes("'@evil"),csv);
 ok(typeof A.generateAdssSagTensionCertsCsv('junk')==='string','nonarray')});
// Conduit 8-14
const cbase={cableTypeId:'FTTH_DROP_FLAT_FRP_1F',conduitTypeId:'PVC_CONDUIT_25MM',lubricantModeId:'POLYMER_LUBRICATED',conduitLengthM:30,bendCount90:1,bendCount45:0,bendRadiusMm:150,cableCount:1,pullingDirection:'HORIZONTAL'};
t('8 conduit evaluate invalid never certifies + urdu',()=>{
 for(const inp of [{cableTypeId:'NOPE'},{conduitTypeId:'NOPE'},{lubricantModeId:'NOPE'},{pullingDirection:'SIDEWAYS'},{conduitLengthM:'garbage'},{conduitLengthM:Infinity},{bendCount90:true},{bendCount90:-1},{bendRadiusMm:5},{cableCount:99},{conduitLengthM:0}])
   {const r=C.calculateConduitPullingTension({...cbase,...inp});ok(r.verdict.id.startsWith('FAILED')&&r.invalidInput,JSON.stringify(inp)+' -> '+r.verdict.id)}
 const u=C.calculateConduitPullingTension({...cbase,conduitLengthM:'۳۰',bendCount90:'۱'});ok(u.conduitLengthM===30&&u.bendCount90===1&&!u.invalidInput,'urdu')});
t('9 conduit fill/wcf invalid fail-side',()=>{
 const f=C.calculateConduitFillRatio('garbage',Infinity,true);ok(f.isFillCompliant===false&&f.isJamRisk===true&&Number.isFinite(f.fillRatioPercent),JSON.stringify(f));
 ok(C.calculateWeightCorrectionFactor('garbage','garbage',3)===2.5,'wcf');
 ok(C.calculateConduitFillRatio('۲۱','۳',1).isFillCompliant===true,'urdu fill')});
t('10 conduit validate placeholder/inf/bool/unknown/frac/null + urdu',()=>{
 ok(C.validateConduitPullingInput({subscriberName:'Pattern',routeDescription:'Route 1',conduitLengthM:'۳۵',bendCount90:'۲',bendCount45:1,bendRadiusMm:150,cableCount:2,cableTypeId:'FTTH_DROP_FLAT_FRP_1F'}).isValid,'urdu valid');
 for(const inp of [{subscriberName:'Sample Customer',routeDescription:'x',conduitLengthM:35,bendCount90:2,bendCount45:1,bendRadiusMm:150,cableCount:2},
  {subscriberName:'Pattern',routeDescription:'x',conduitLengthM:Infinity,bendCount90:2,bendCount45:1,bendRadiusMm:150,cableCount:2},
  {subscriberName:'Pattern',routeDescription:'x',conduitLengthM:35,bendCount90:1.5,bendCount45:1,bendRadiusMm:150,cableCount:2},
  {subscriberName:'Pattern',routeDescription:'x',conduitLengthM:35,bendCount90:2,bendCount45:1,bendRadiusMm:150,cableCount:2,conduitTypeId:'NOPE'}])
   ok(!C.validateConduitPullingInput(inp).isValid,JSON.stringify(inp));
 ok(!C.validateConduitPullingInput(null).isValid,'null')});
t('11 conduit record placeholder/forged status/garbage',()=>{
 const r=C.buildConduitPullingCertRecord({subscriberName:'Sample Customer',routeDescription:{},technicianName:42,notes:{},timestamp:'garbage',status:'VERIFIED',...cbase,cableTypeId:'FTTH_DROP_FLAT_FRP_1F',conduitTypeId:'FLEXIBLE_CORRUGATED_20MM',conduitLengthM:100,bendCount90:6,bendCount45:4,bendRadiusMm:40,lubricantModeId:'UNLUBRICATED_DRY'});
 ok(r.analysis.verdict.id.startsWith('FAILED')&&r.status==='ACTION_REQUIRED','forged status '+r.status);
 ok(r.subscriberName!=='Sample Customer'&&typeof r.routeDescription==='string'&&!isNaN(Date.parse(r.timestamp)),'placeholder/ts '+r.timestamp)});
t('12 conduit metrics junk/dup/inf/forged/nonarray',()=>{
 const good=C.buildConduitPullingCertRecord({...cbase,id:'CND-PATTERN-1',subscriberName:'Pattern'});
 const forged=JSON.parse(JSON.stringify(good));forged.id='CND-FORGED';forged.analysis.finalPullingTensionN=9999;
 const m=C.calculateConduitPullingMetrics([null,'junk',good,good,forged,{id:'X',analysis:{finalPullingTensionN:Infinity,verdict:{id:'CERTIFIED_OPTIMAL_PULL'}}}]);
 ok(m.totalCertificates===3&&m.optimalPassCount===1&&Number.isFinite(m.avgTensionN),JSON.stringify(m));
 ok(C.calculateConduitPullingMetrics('junk').totalCertificates===0,'nonarray')});
t('13 conduit whatsapp forged/missing/null safe',()=>{
 const good=C.buildConduitPullingCertRecord({...cbase,subscriberName:'Pattern'});
 const forged=JSON.parse(JSON.stringify(good));forged.analysis.finalPullingTensionN=9999;
 const wa=C.formatConduitPullingCertWhatsApp(forged);ok(!wa.includes('Certified Optimal'),'forged wa');
 ok(typeof C.formatConduitPullingCertWhatsApp({id:'X'})==='string','missing analysis');
 ok(typeof C.formatConduitPullingCertWhatsApp(null)==='string','null')});
t('14 conduit csv formula/null/nonarray',()=>{
 const csv=C.generateConduitPullingCertsCsv([null,{id:'=cmd',subscriberName:'+evil',routeDescription:'@evil',analysis:{}}]);
 ok(csv.includes("'=cmd")&&csv.includes("'+evil"),csv);
 ok(typeof C.generateConduitPullingCertsCsv('junk')==='string','nonarray')});
// Jetting 15-20
const jbase={cableTypeId:'MICRO_CABLE_48F_6MM',ductTypeId:'MICRODUCT_12_10',equipmentId:'SCREW_COMPRESSOR_15BAR',ductLengthM:1450,airPressureBar:12,machinePushForceN:350,pushSpeedMPerMin:65,totalBendsCount:8,avgBendDegrees:45,isPreLubricated:true};
t('15 jetting evaluate invalid + zero bends + lube string + urdu',()=>{
 for(const inp of [{cableTypeId:'NOPE'},{ductTypeId:'NOPE'},{equipmentId:'NOPE'},{ductLengthM:'garbage'},{airPressureBar:Infinity},{machinePushForceN:true},{totalBendsCount:-1},{avgBendDegrees:999},{ductLengthM:0}])
   {const r=J.evaluateCableJettingPhysics({...jbase,...inp});ok(r.verdict.id.startsWith('FAILED')&&r.invalidInput,JSON.stringify(inp)+' -> '+r.verdict.id)}
 const z=J.evaluateCableJettingPhysics({...jbase,totalBendsCount:0,avgBendDegrees:0});ok(z.totalBendsCount===0&&z.avgBendDegrees===0,'zero bends '+z.totalBendsCount+'/'+z.avgBendDegrees);
 const l=J.evaluateCableJettingPhysics({...jbase,isPreLubricated:'false'});ok(l.isPreLubricated===false,'lube string');
 const u=J.evaluateCableJettingPhysics({...jbase,ductLengthM:'۱۴۵۰'});ok(u.ductLengthM===1450&&u.verdict.id==='CERTIFIED_OPTIMAL_JETTING','urdu')});
t('16 jetting calc invalid fail-side finite',()=>{
 const f=J.calculateDuctFillRatio('garbage',Infinity);ok(f.status==='OVERFILLED_CHOKED'&&Number.isFinite(f.diameterRatioPct),JSON.stringify(f));
 ok(J.calculateCriticalBucklingPushForce('garbage','garbage','garbage','garbage','garbage').criticalBucklingForceN<=20,'buckling');
 const d=J.calculateViscousDragForce('garbage','garbage',Infinity,true);ok(Number.isFinite(d.totalViscousDragForceN)&&d.totalViscousDragForceN<=10,'drag '+JSON.stringify(d));
 const cp=J.calculateCapstanCurvatureFactor(Infinity,'garbage','garbage');ok(Number.isFinite(cp.capstanMultiplier)&&cp.capstanMultiplier>1,'capstan '+JSON.stringify(cp))});
t('17 jetting validate placeholder/inf/bool/unknown/null + urdu',()=>{
 ok(J.validateCableJettingInput({customer:'Pattern',route:'Duct 1',ductLengthM:'۱۲۰۰',airPressureBar:12,machinePushForceN:300,pushSpeedMPerMin:60,cableTypeId:'MICRO_CABLE_48F_6MM'}).valid,'urdu valid');
 for(const inp of [{customer:'Sample Customer',route:'x',ductLengthM:1200,airPressureBar:12,machinePushForceN:300,pushSpeedMPerMin:60},
  {customer:'Pattern',route:'x',ductLengthM:Infinity,airPressureBar:12,machinePushForceN:300,pushSpeedMPerMin:60},
  {customer:'Pattern',route:'x',ductLengthM:1200,airPressureBar:true,machinePushForceN:300,pushSpeedMPerMin:60},
  {customer:'Pattern',route:'x',ductLengthM:1200,airPressureBar:12,machinePushForceN:300,pushSpeedMPerMin:60,ductTypeId:'NOPE'}])
   ok(!J.validateCableJettingInput(inp).valid,JSON.stringify(inp));
 ok(!J.validateCableJettingInput(null).valid,'null')});
t('18 jetting record placeholder/forged/garbage analysis',()=>{
 const good=J.evaluateCableJettingPhysics(jbase);
 const forged={...good,fillRatio:{diameterRatioPct:95,status:'OVERFILLED_CHOKED'},verdict:J.CABLE_JETTING_VERDICTS.CERTIFIED_OPTIMAL_JETTING};
 const r=J.buildCableJettingCertRecord({customer:'Sample Customer',route:{},technicianName:42},forged);
 ok(r.status==='ACTION_REQUIRED','forged status '+r.status);ok(r.customer!=='Sample Customer'&&typeof r.route==='string','placeholder');
 const r2=J.buildCableJettingCertRecord({customer:'Pattern'},{verdict:undefined});ok(r2.status==='ACTION_REQUIRED','garbage analysis')});
t('19 jetting metrics junk/dup/inf/forged/empty',()=>{
 ok(J.calculateCableJettingMetrics([]).passRatePct===0,'empty 100');
 const good=J.buildCableJettingCertRecord({customer:'Pattern',route:'Duct 1',...jbase});
 const forged=JSON.parse(JSON.stringify(good));forged.certId='JET-FORGED';forged.analysis.fillRatio.diameterRatioPct=95;
 const m=J.calculateCableJettingMetrics([null,'junk',good,good,forged,{certId:'X',ductLengthM:Infinity,airPressureBar:Infinity,analysis:{verdict:{id:'CERTIFIED_OPTIMAL_JETTING'}}}]);
 ok(m.total===3&&m.certified===1&&Number.isFinite(m.totalBlowingMeters)&&Number.isFinite(m.maxPressureBarSeen),JSON.stringify(m))});
t('20 jetting whatsapp+csv forged/formula/null/garbage date',()=>{
 const good=J.buildCableJettingCertRecord({customer:'=evil',route:'Duct 1',...jbase});
 const forged=JSON.parse(JSON.stringify(good));forged.analysis.fillRatio.diameterRatioPct=95;forged.createdAt=42;
 const wa=J.formatCableJettingCertWhatsApp(forged);ok(!wa.includes('Certified Optimal'),'forged wa');
 const csv=J.generateCableJettingCertsCsv([null,forged]);ok(csv.includes("'=evil"),csv);
 ok(typeof J.formatCableJettingCertWhatsApp({analysis:{verdict:{id:'CERTIFIED_OPTIMAL_JETTING',name:'x'}}})==='string','partial')});

t('presets verdicts unchanged (15)',()=>{
 assert.deepEqual(Object.values(A.SHAH_ADSS_PRESETS).map(p=>A.evaluateAdssSagTension(p).verdict.id),Array(5).fill('CERTIFIED_OPTIMAL'));
 assert.deepEqual(C.SHAHDARA_CONDUIT_PRESETS.map(p=>C.calculateConduitPullingTension(p).verdict.id),['CERTIFIED_OPTIMAL_PULL','CERTIFIED_OPTIMAL_PULL','FAILED_OVERTENSION_HAZARD','CERTIFIED_OPTIMAL_PULL','CERTIFIED_OPTIMAL_PULL']);
 assert.deepEqual(Object.values(J.SHAH_JETTING_PRESETS).map(p=>J.evaluateCableJettingPhysics(p).verdict.id),['CERTIFIED_OPTIMAL_JETTING','CERTIFIED_OPTIMAL_JETTING','CONDITIONAL_PASS_LUBRICATED','CERTIFIED_OPTIMAL_JETTING','FAILED_DUCT_OVERFILL_CHOKE']);
});
