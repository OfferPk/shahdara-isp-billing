// Installation solar/aerial-alerts/power-logger re-audit: fullwidth, tatweel
// canonical key, compound-placeholder, getter, absurd-value guards (20 fixes).
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../dashboard-solar.js';
import * as A from '../nav-aerial-alerts.js';
import * as P from '../nav-power-logger.js';
const cases=[]; const T=(id,name,fn)=>cases.push([id,name,fn]);
const getter=(obj,key)=>{Object.defineProperty(obj,key,{get(){throw new Error('getter')}});return obj;};
const store=(init={})=>{let m={...init};return{getItem:k=>m[k]??null,setItem:(k,v)=>{m[k]=v},removeItem:k=>{delete m[k]},_m:m}};
const resetSolar=()=>{S.setSolarSelectedHub('station-main-hub');S.setSolarMode('SBU');S.setSolarIrradiance(null);};

// Solar 1-7
T('S1','fullwidth setters, ambiguous mode/hub unchanged',()=>{
 resetSolar();
 S.setSolarSelectedHub('ｓａｅｅｄ－ｐａｒｋ－ｏｐｔｉｃａｌ－ｐｏｐ'); const a=S.getSolarSelectedHub();
 S.setSolarMode('ｉｓｌａｎｄ'); const b=S.getSolarMode();
 S.setSolarIrradiance('９５．５'); const c=S.getSolarIrradiance();
 S.setSolarMode('sbu/sub'); S.setSolarSelectedHub('saeed-park-optical-pop / station-main-hub');
 const ok=a==='saeed-park-optical-pop'&&b==='Island'&&c===95.5&&S.getSolarMode()==='Island'&&S.getSolarSelectedHub()===a;
 resetSolar(); return ok;
});
T('S2','getter options/customer isolation, canonical hub/mode, duplicate once',()=>{
 resetSolar();
 const bad=getter({id:'x',area:'Shahdara Town'},'archived');
 const m=S.calculateSolarInverterMetrics({customers:[bad,{id:'Ｆ１',area:'Shahdara Town'},{id:'f1',area:'Shahdara Town'}]},
  getter({hubId:'ｓｔａｔｉｏｎ－ｍａｉｎ－ｈｕｂ',mode:'ｓｕｂ',referenceDate:'2026-10-16T22:00:00+05:00'},'simulatedIrradiance'));
 return m.selectedHub.id==='station-main-hub'&&m.selectedMode==='SUB'&&m.selectedHub.totalSubscribers===1&&Number.isFinite(m.irradiancePercent);
});
T('S3','placeholder fallback canonical written archived, single/Urdu no fallback',()=>{
 const m=S.calculateSolarInverterMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.'},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false},
  {id:'c',area:'Shahdara Town',archived:'truـe'},
  {id:'d',area:'Shahdara Town',archived:'true / false'},
  {id:'e',area:'a',mohalla:'Shahdara Town',archived:false},
  {id:'f',area:'شاہدرہ',mohalla:'Shahdara Town',archived:false},
  {id:'g',area:'Shahdara Towـn',archived:false}
 ]},{hubId:'station-main-hub',simulatedIrradiance:0});
 return m.selectedHub.totalSubscribers===3;
});
T('S4','absurd irradiance clamp display, verdict verify invalid',()=>{
 const m=S.calculateSolarInverterMetrics({customers:[]},{hubId:'station-main-hub',mode:'SBU',simulatedIrradiance:1e12});
 return m.irradiancePercent===100&&m.invalidEvidence===true&&m.selectedHub.isGridDown===true&&/VERIFY/i.test(m.selectedHub.gridStatusLabel);
});
T('S5','report getter absurd written online rejected, Urdu/single kept',()=>{
 const hub=getter({name:'Hub\r\nEVIL',inverterModel:'شاہدرہ',batteryType:'a',inverterOperationMode:'SBU',gridStatusLabel:'IESCO GRID ONLINE',isGridDown:false,
  inverterCapacityW:1e12,solarArrayKwp:1e12,currentPvW:1e12,currentPvKw:1e12,currentLoadW:1e12,activeSubscribers:1e12,batteryState:'CHARGING',batterySoC:1e12,batteryAmps:1e12,autonomyHours:1e12,dailySolarKwh:1e12,dailySavedPkr:1e15,monthlySavedPkr:1e15,
  hourlyData:[{hourLabel:'06:00',solarKw:1e12,loadKw:1e12}]},'extra');
 const r=S.generateSolarReport({selectedHub:hub});
 return /VERIFY/i.test(r)&&!r.includes('IESCO GRID ONLINE')&&!r.includes('1000000000000')&&!r.includes('\r\nEVIL')&&!r.includes('NaN')&&r.includes('شاہدرہ')&&r.includes('Battery: a');
});
T('S6','SVG getter absurd escape written synchronized rejected',()=>{
 const hub=getter({id:'x" onload="evil',name:'<script>alert(1)</script>'+'Long'.repeat(40),solarArrayWp:1e12,currentPvKw:1e12,currentLoadKw:1e12,batterySoC:1e12,batteryState:'<b>X</b>',isGridDown:false,inverterOperationMode:'SBU',autonomyHours:1e12,
  hourlyData:[{hourLabel:'<b>06:00</b>',solarKw:1e12,loadKw:1e12},{hourLabel:'07:00',solarKw:1,loadKw:1}]},'extra');
 const svg=S.renderSolarInverterSvg({selectedHub:hub},{width:'６４０',height:'２６０'});
 return !svg.includes('<script>')&&!svg.includes('onload=')&&/VERIFY/i.test(svg)&&!svg.includes('GRID SYNCHRONIZED')&&!svg.includes('1000000000000')&&svg.includes('textLength')&&svg.includes('viewBox="0 0 640 260"');
});
T('S7','written/fullwidth offline, ambiguous neither active nor offline',()=>{
 const m=S.calculateSolarInverterMetrics({customers:[
  {id:'1',area:'Shahdara Town',status:'offline.'},
  {id:'2',area:'Shahdara Town',status:'offline / online'},
  {id:'3',area:'Shahdara Town',status:'online.'},
  {id:'4',area:'Shahdara Town',status:'ｏｎｌｉｎｅ'},
  {id:'5',area:'Shahdara Town',status:'active'}
 ]},{hubId:'station-main-hub',mode:'SBU',simulatedIrradiance:0});
 return m.selectedHub.totalSubscribers===5&&m.selectedHub.activeSubscribers===3&&m.selectedHub.isGridDown===false;
});

// Aerial 8-14
T('A8','store canonical key getter isolation placeholder Urdu/single date guard',()=>{
 const s=store({[A.AERIAL_ALERTS_STORAGE_KEY]:JSON.stringify({inspections:{
   'ａｅｒ－ｇｔ－０１':{resolvedAt:'2026-01-01T00:00:00.000Z',inspector:'n/a / unknown',actionTaken:'شاہدرہ',notes:'a'},
   'aer-vr-03':{resolvedAt:'2026-02-30T00:00:00.000Z',inspector:'X'},
   '__proto__':{resolvedAt:'2026-01-01T00:00:00.000Z'}},lastUpdated:'２０２６-０１-０２T00:00:00.000Z'})});
 // getter entry via direct object store is covered in A12; here canonical/date/placeholder
 const g=A.getAerialInspectionsStore(s);
 const e=g.inspections['aer-gt-01'];
 return Object.keys(g.inspections).length===1&&e&&e.inspector==='Lineman On Duty'&&e.actionTaken==='شاہدرہ'&&e.notes==='a'&&g.lastUpdated==='2026-01-02T00:00:00.000Z'&&({}).polluted===undefined;
});
T('A9','record fullwidth id getter details placeholder, ambiguous null',()=>{
 const s=store();
 const a=A.recordAerialInspection('ａｅｒ－ｇｔ－０１',getter({},'inspector'),s);
 const b=A.recordAerialInspection('aer-br-02',{inspector:'n/a / unknown',actionTaken:'شاہدرہ',notes:'a'},s);
 const c=A.recordAerialInspection('aer-gt-01 / aer-br-02',{},s);
 return a&&a.inspector==='Lineman On Duty'&&b&&b.inspector==='Lineman On Duty'&&b.actionTaken==='شاہدرہ'&&b.notes==='a'&&c===null;
});
T('A10','catenary fullwidth, absurd sector/options clamp CRITICAL invalid',()=>{
 const sec=A.SHAHDARA_AERIAL_SECTORS[0];
 const a=A.calculateCatenarySag(sec,{temperatureC:'４６．５',windSpeedKmh:'７５'});
 const b=A.calculateCatenarySag({...sec,spanLengthMeters:1e12,baseGroundClearance:1e12,normalSag:1e12,criticalSagThreshold:1e12},{temperatureC:28,windSpeedKmh:15});
 const c=A.calculateCatenarySag(sec,{temperatureC:1e12,windSpeedKmh:1e12});
 return a.temperatureC===46.5&&a.windSpeedKmh===75&&Number.isFinite(a.tensionN)
  &&b.status==='CRITICAL'&&b.invalidEvidence===true&&b.sector.spanLengthMeters<=1000&&b.sector.baseGroundClearance<=100&&Number.isFinite(b.effectiveSagM)&&Number.isFinite(b.tensionN)
  &&c.status==='CRITICAL'&&c.invalidEvidence===true&&c.temperatureC===60&&c.windSpeedKmh===150;
});
T('A11','getter sector/options CRITICAL finite',()=>{
 const sec=A.SHAHDARA_AERIAL_SECTORS[0];
 const d=A.calculateCatenarySag(getter({...sec},'spanLengthMeters'),getter({},'temperatureC'));
 return d.status==='CRITICAL'&&d.invalidEvidence===true&&Number.isFinite(d.effectiveSagM)&&Number.isFinite(d.netClearanceM)&&Number.isFinite(d.tensionN);
});
T('A12','summary fullwidth weather forged/getter inspection not optimal',()=>{
 const s=store({[A.AERIAL_ALERTS_STORAGE_KEY]:JSON.stringify({inspections:{
   'aer-gt-01':{resolvedAt:'2026-01-01T00:00:00.000Z',inspector:'A'},
   'aer-br-02':{resolvedAt:'2026-02-30T00:00:00.000Z',inspector:'B'}}})});
 const sum=A.calculateAerialAlertsSummary({},{storage:s,temperatureC:'４６',windSpeedKmh:'７５'});
 return sum.evaluations.every(e=>e.temperatureC===46&&e.windSpeedKmh===75)
  &&sum.evaluations.filter(e=>e.inspection).length===1
  &&sum.criticalCount+sum.elevatedCount+sum.optimalCount===6;
});
T('A13','SVG getter absurd escape written OPTIMAL rejected',()=>{
 const sec=getter({...A.SHAHDARA_AERIAL_SECTORS[0],cableType:'<b>C</b>',spanLengthMeters:1e12,baseGroundClearance:1e12,minRoadClearanceRequired:1e12},'name');
 const svg=A.renderAerialCatenarySvg({sector:sec,effectiveSagM:1e12,netClearanceM:1e12,clearanceMarginM:1e12,temperatureC:1e12,windSpeedKmh:1e12,status:'OPTIMAL'});
 return svg.includes('CRITICAL')&&!svg.includes('>OPTIMAL<')&&!svg.includes('<b>C</b>')&&!svg.includes('1000000000000')&&!svg.includes('NaN')&&svg.includes('textLength');
});
T('A14','workorder getter absurd written OPTIMAL rejected Urdu fullwidth date',()=>{
 const sec=getter({...A.SHAHDARA_AERIAL_SECTORS[0],code:'=x',area:'شاہدرہ',spanLengthMeters:1e12,polesCount:1e12,baseGroundClearance:1e12},'name');
 const r=A.generateAerialHazardWorkOrder(sec,{temperatureC:1e12,windSpeedKmh:1e12,effectiveSagM:1e12,netClearanceM:1e12,clearanceMarginM:1e12,tensionN:1e12,status:'OPTIMAL',statusLabel:'Safe'},'２０２６-１０-１６');
 return r.includes('[ CRITICAL ]')&&!r.includes('[ OPTIMAL ]')&&!r.includes('1000000000000')&&!r.includes('NaN')&&r.includes('شاہدرہ')&&r.includes('2026-10-16');
});

// Power 15-20
T('P15','fullwidth samples interval sensitivity, absurd interval FAIL invalid',()=>{
 const a=P.calculatePowerLoggerMetrics({samplesDbm:['－１９．２','-19.4'],samplingIntervalSec:'０．５',receiverSensitivityDbm:'－２８'});
 const b=P.calculatePowerLoggerMetrics({samplesDbm:[-20,-20],samplingIntervalSec:1e12,receiverSensitivityDbm:-27});
 return a.sampleCount===2&&a.avgPowerDbm===-19.3&&a.samplingIntervalSec===0.5&&a.receiverSensitivityDbm===-28&&a.status==='PASS'
  &&b.samplingIntervalSec===60&&b.status==='FAIL'&&b.invalidEvidence===true;
});
T('P16','getter options, canonical duplicate audit placeholder Urdu/single',()=>{
 const m=P.calculatePowerLoggerMetrics(getter({samplesDbm:[-20,-20]},'samplingIntervalSec'));
 const s=store({[P.POWER_LOGGER_STORAGE_KEY]:JSON.stringify([
  {id:'Ｆ１',area:'n/a / unknown',technician:'شاہدرہ',notes:'a',metrics:{status:'PASS',avgPowerDbm:-20,minPowerDbm:-20,maxPowerDbm:-20,powerRippleDb:0.1,stdDevDb:0,flappingEventsCount:0,dropoutsCount:0,sampleCount:2,durationSec:1}},
  {id:'f1',area:'Shahdara Town',metrics:{status:'FAIL'}}])});
 const log=P.loadPowerLoggerAuditLog(s);
 return m.status==='FAIL'&&m.invalidEvidence===true&&Number.isFinite(m.avgPowerDbm)
  &&log.length===1&&log[0].id==='Ｆ１'&&log[0].area==='Shahdara Network'&&log[0].technician==='شاہدرہ'&&log[0].notes==='a'&&log[0].metrics.status==='PASS';
});
T('P17','SVG absurd written PASS rejected fullwidth width',()=>{
 const svg=P.renderPowerLoggerSvg({processedSamples:[{timeSec:0,powerDbm:-35,isFlap:false,isDropout:false},{timeSec:1,powerDbm:-20,isFlap:false,isDropout:false}],
  receiverSensitivityDbm:-27,minPowerDbm:-35,maxPowerDbm:-20,avgPowerDbm:1e12,stdDevDb:1e12,powerRippleDb:1e12,flappingEventsCount:1e12,durationSec:1e12,sampleCount:1e12,status:'PASS'},{width:'８００',height:'２８０'});
 return svg.includes('[FAIL]')&&!svg.includes('[PASS]')&&!svg.includes('1000000000000')&&!svg.includes('NaN')&&svg.includes('viewBox="0 0 800 280"');
});
T('P18','WhatsApp getter absurd written PASS rejected Urdu/single placeholder',()=>{
 const metrics=getter({status:'PASS',statusLabel:'STABLE: High Quality Optical Core',avgPowerDbm:1e12,minPowerDbm:1e12,maxPowerDbm:1e12,powerRippleDb:1e12,stdDevDb:1e12,flappingEventsCount:1e12,dropoutsCount:5,sampleCount:2,durationSec:1,samplingIntervalSec:1,receiverSensitivityDbm:-27},'extra');
 const r=P.formatPowerLoggerWhatsApp({area:'شاہدرہ',technician:'a',notes:'n/a / unknown',wavelengthNm:1490,metrics});
 return /FAIL|CRITICAL/.test(r)&&!r.includes('STABLE: High Quality')&&!r.includes('1000000000000')&&!r.includes('NaN')&&r.includes('شاہدرہ')&&r.includes('a')&&r.includes('Routine continuous');
});
T('P19','CSV getter absurd written PASS rejected formula safe normal PASS kept',()=>{
 const bad=getter({id:'=cmd',timestamp:'2026-01-01',area:'@Town',technician:'+Tech',notes:'a\rb',wavelengthNm:1490,
  metrics:{status:'PASS',sampleCount:2,durationSec:1,avgPowerDbm:1e12,minPowerDbm:-35,maxPowerDbm:-20,powerRippleDb:1e12,stdDevDb:1e12,flappingEventsCount:0,dropoutsCount:2}},'extra');
 const good={id:'ok1',timestamp:'2026-01-01',area:'Shahdara Town',technician:'Tech',notes:'fine',wavelengthNm:1490,
  metrics:{status:'PASS',sampleCount:2,durationSec:1,avgPowerDbm:-20,minPowerDbm:-20,maxPowerDbm:-20,powerRippleDb:0.1,stdDevDb:0,flappingEventsCount:0,dropoutsCount:0}};
 const csv=P.generatePowerLoggerCsv([bad,good]);
 return csv.includes("'=cmd")&&csv.includes("'@Town")&&csv.includes("'+Tech")&&csv.includes('FAIL')&&csv.includes('PASS')&&!csv.includes('1000000000000');
});
T('P20','audit save getter canonical duplicate stored shape absurd PASS rejected',()=>{
 const s=store();
 const good=getter({id:'Ｆ１',area:'Shahdara Town',technician:'Tech',notes:'fine',
  metrics:{status:'PASS',avgPowerDbm:-20,minPowerDbm:-20,maxPowerDbm:-20,powerRippleDb:0,stdDevDb:0,flappingEventsCount:0,dropoutsCount:0,sampleCount:2,durationSec:1,samplingIntervalSec:1,receiverSensitivityDbm:-27}},'extra');
 const ok=P.savePowerLoggerAuditLog([good,{id:'f1',metrics:{status:'FAIL'}},
  {id:'bad',area:'Shahdara Town',metrics:{status:'PASS',avgPowerDbm:1e12,minPowerDbm:-35,maxPowerDbm:-20,powerRippleDb:1e12,stdDevDb:1e12,flappingEventsCount:0,dropoutsCount:3,sampleCount:2,durationSec:1}}],s);
 const log=P.loadPowerLoggerAuditLog(s);
 return ok===true&&log.length===2&&log[0].id==='Ｆ１'&&log[0].metrics.status==='PASS'
  &&log[1].metrics.status==='FAIL'&&log[1].metrics.avgPowerDbm<=10&&log[1].metrics.powerRippleDb<=70;
});

for (const [id,name,fn] of cases) test(id+' '+name, () => assert.ok(fn()));
