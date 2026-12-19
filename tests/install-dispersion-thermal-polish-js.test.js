// Installation JS batch (next32): dispersion / thermal-cycling / connector-polish QA.
// Invalid or unknown evidence never certifies; forged CERTIFIED demotes;
// Urdu digits parse; placeholder names never stored; pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../qa-dispersion-inspection.js');
const T = await import('../qa-thermal-cycling.js');
const P = await import('../connector-polish-guard.js');
const t=(name,fn)=>test(name,fn);
const ok=(c,m)=>{if(!c)throw new Error(m||'assert')};
const store=()=>{const d=new Map();return{getItem:k=>d.has(k)?d.get(k):null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k)}};
// Dispersion 1-7
const dbase={spanLengthKm:12.5,operatingWavelengthNm:1550,fiberProfileId:'G652D',targetBitrateId:'RATE_10G'};
t('1 dispersion evaluate invalid never certifies + urdu digits + empty pmd not best-case',()=>{
 for(const inp of [{fiberProfileId:'NOPE'},{targetBitrateId:'NOPE'},{spanLengthKm:'garbage'},{spanLengthKm:Infinity},{spanLengthKm:true},{spanLengthKm:0},{spanLengthKm:-5},{operatingWavelengthNm:'garbage'},{operatingWavelengthNm:900},{operatingWavelengthNm:2000},{customPmdCoef:'garbage'},{customPmdCoef:0},{customPmdCoef:-1},{customPmdCoef:Infinity},{customPmdCoef:true}])
   {const r=D.evaluateLinkDispersion({...dbase,...inp});ok(r.verdict.id==='EXCEEDED'&&r.overallPass===false&&r.invalidInput,JSON.stringify(inp)+' -> '+r.verdict.id+' pass='+r.overallPass)}
 const u=D.evaluateLinkDispersion({spanLengthKm:'۱۲.۵',operatingWavelengthNm:'۱۵۵۰',fiberProfileId:'G652D',targetBitrateId:'RATE_10G'});
 ok(u.verdict.id==='OPTIMAL'&&u.spanLengthKm===12.5&&u.operatingWavelengthNm===1550,'urdu '+u.verdict.id+' '+u.spanLengthKm);
 const e=D.evaluateLinkDispersion({...dbase,customPmdCoef:''});
 ok(e.pmdCoefficient===0.10&&e.overallPass,'empty pmd best-case '+e.pmdCoefficient);
 ok(D.evaluateLinkDispersion(null).verdict.id==='EXCEEDED'||D.evaluateLinkDispersion(null).invalidInput,'null input')});
t('2 dispersion coefficient invalid fail-side finite + urdu',()=>{
 ok(Math.abs(D.calculateChromaticDispersionCoefficient('۱۵۵۰'))>10,'urdu wl');
 for(const v of ['garbage',Infinity,true,null,{}]){const d=D.calculateChromaticDispersionCoefficient(v);ok(Number.isFinite(d)&&Math.abs(d)>50,String(v)+' -> '+d)}
 const bad=D.calculateChromaticDispersionCoefficient(1550,{zeroDispersionSlope:'x',zeroDispersionWavelengthNm:'y'});
 ok(Number.isFinite(bad)&&Math.abs(bad)>50,'bad profile '+bad);
 ok(Math.abs(D.calculateChromaticDispersionCoefficient(1550)-17)<1,'nominal kept')});
t('3 dispersion record placeholder/types/unknown ids resolved',()=>{
 const r=D.buildDispersionCertRecord({feederRouteName:'Sample Customer',originPop:{},destinationNode:42,inspectedBy:'',linemanNotes:{},fiberProfileId:'NOPE',targetBitrateId:'NOPE',spanLengthKm:'garbage'});
 ok(r.feederRouteName!=='Sample Customer'&&typeof r.originPop==='string'&&typeof r.destinationNode==='string'&&r.inspectedBy.length>0&&typeof r.linemanNotes==='string','placeholder/types '+JSON.stringify(r).slice(0,200));
 ok(r.fiberProfileId==='G652D'&&r.targetBitrateId==='RATE_10G'&&r.invalidInput&&r.overallPass===false&&r.verdictId==='EXCEEDED','unknown ids '+r.fiberProfileId+'/'+r.targetBitrateId+' '+r.verdictId)});
t('4 dispersion storage junk filtered + forged certified demoted',()=>{
 const s=store();const good=D.buildDispersionCertRecord({feederRouteName:'Pattern Route'});
 const forged={...good,id:'DSP-FORGED',cdPassed:false,pmdPassed:false,overallPass:true,verdictId:'OPTIMAL',verdictLabel:'CERTIFIED COMPLIANT (Optimal Dispersion Margin)'};
 s.setItem(D.DISPERSION_STORAGE_KEY,JSON.stringify([null,'junk',{noId:1},forged,good]));
 const list=D.getSavedDispersionCerts(s);
 ok(list.length===2,'junk kept '+list.length);
 const f=list.find(r=>r.id==='DSP-FORGED');ok(f.overallPass===false&&f.verdictId==='EXCEEDED','forged not demoted '+JSON.stringify(f).slice(0,160));
 ok(D.saveDispersionCert({id:42},s)===false&&D.saveDispersionCert(null,s)===false,'junk save')});
t('5 dispersion whatsapp forged demoted + bad timestamp/missing safe',()=>{
 const good=D.buildDispersionCertRecord({feederRouteName:'Pattern Route'});
 const forged={...good,cdPassed:false,overallPass:true,verdictLabel:'CERTIFIED COMPLIANT (Optimal Dispersion Margin)'};
 const wa=D.formatDispersionCertWhatsApp(forged);
 ok(!wa.includes('PASSED')&&wa.includes('FAILED'),'forged wa');
 const wa2=D.formatDispersionCertWhatsApp({timestamp:'garbage'});
 ok(typeof wa2==='string'&&!wa2.includes('undefined')&&!wa2.includes('CERTIFIED COMPLIANT'),'partial wa '+wa2.slice(0,120));
 ok(!D.formatDispersionCertWhatsApp(null).includes('PASSED'),'null wa')});
t('6 dispersion csv formula/null/nonarray',()=>{
 const csv=D.generateDispersionCertsCsv([null,{id:'=cmd',feederRouteName:'+evil',originPop:'@evil',spanLengthKm:'=1+1',overallPass:true,cdPassed:false}]);
 ok(csv.includes("'=cmd")&&csv.includes("'+evil")&&csv.includes("'@evil")&&csv.includes("'=1+1"),csv);
 ok(csv.includes('"FAIL"')&&!csv.includes('"PASS"'),'forged csv pass');
 ok(typeof D.generateDispersionCertsCsv('junk')==='string','nonarray')});
t('7 dispersion html/svg escape + forged demoted + bad date safe',()=>{
 const good=D.buildDispersionCertRecord({feederRouteName:'<script>alert(1)</script>'});
 const html=D.generateDispersionCertHtml(good,'standard');
 ok(!html.includes('<script>alert')&&html.includes('&lt;script&gt;'),'xss a4');
 const forged={...good,feederRouteName:'Pattern',cdPassed:false,overallPass:true,verdictLabel:'CERTIFIED COMPLIANT',timestamp:'garbage'};
 const html2=D.generateDispersionCertHtml(forged,'thermal');
 ok(!html2.includes('CERTIFIED PASS'),'forged thermal html');
 const svg=D.renderDispersionAnalysisSvg({spanLengthKm:'<script>',overallPass:true,cdPassed:false,totalCdPsPerNm:'<b>x</b>'});
 ok(!svg.includes('<script>')&&!svg.includes('<b>x</b>')&&!svg.includes('APPROVED'),'svg forged/xss')});
// Thermal 8-14
const tbase={profileId:'SHAHDARA_ROOFTOP_DIURNAL',polymerId:'PBT_POLYBUTYLENE',gelId:'SYNTHETIC_POLYBUTENE_GEL',spanLengthKm:4.8,fiberCount:24,baseLoss1310DbKm:0.33,baseLoss1550DbKm:0.19,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038};
t('8 thermal calculate invalid never certifies + urdu + measured zero kept',()=>{
 for(const inp of [{profileId:'NOPE'},{polymerId:'NOPE'},{gelId:'NOPE'},{spanLengthKm:'garbage'},{spanLengthKm:Infinity},{spanLengthKm:true},{spanLengthKm:0},{fiberCount:2.5},{fiberCount:0},{baseLoss1550DbKm:'garbage'},{baseLoss1550DbKm:-1},{testMinTempC:'garbage'},{testMinTempC:Infinity},{testMinTempC:60,testMaxTempC:48},{measuredMaxDeltaAlphaDbKm:'garbage'},{measuredMaxDeltaAlphaDbKm:-0.1},{measuredMaxDeltaAlphaDbKm:Infinity},{measuredMaxDeltaAlphaDbKm:true},{measuredMaxDeltaAlphaDbKm:5}])
   {const r=T.calculateThermalCyclingPhysics({...tbase,...inp});ok(r.verdict.id==='FAILED_THERMAL_MICROBEND_HAZARD'&&r.invalidInput,JSON.stringify(inp)+' -> '+r.verdict.id)}
 const u=T.calculateThermalCyclingPhysics({...tbase,spanLengthKm:'۴.۸',testMinTempC:'-۲',measuredMaxDeltaAlphaDbKm:'۰.۰۳۸'});
 ok(u.verdict.id==='CERTIFIED_THERMAL_STABLE_PASS'&&u.spanLengthKm===4.8,'urdu '+u.verdict.id);
 const z=T.calculateThermalCyclingPhysics({...tbase,measuredMaxDeltaAlphaDbKm:0});
 ok(z.measuredMaxDeltaAlphaDbKm===0&&z.verdict.id==='CERTIFIED_THERMAL_STABLE_PASS','measured zero');
 ok(T.calculateThermalCyclingPhysics(null).invalidInput,'null input')});
t('9 thermal validate placeholder/inf/bool/unknown/frac/null + urdu valid',()=>{
 ok(T.validateThermalCyclingInput({subscriberName:'Pattern Span',spanLengthKm:'۴.۸',testMinTempC:'-۲',testMaxTempC:'۴۸',measuredMaxDeltaAlphaDbKm:'۰.۰۳۸'}).isValid,'urdu valid');
 for(const inp of [{subscriberName:'Sample Customer',spanLengthKm:4.8,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038},
  {subscriberName:'Pattern',spanLengthKm:Infinity,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038},
  {subscriberName:'Pattern',spanLengthKm:true,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038},
  {subscriberName:'Pattern',spanLengthKm:4.8,testMinTempC:true,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038},
  {subscriberName:'Pattern',spanLengthKm:4.8,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038,profileId:'NOPE'},
  {subscriberName:'Pattern',spanLengthKm:4.8,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038,fiberCount:2.5},
  {subscriberName:'',spanLengthKm:4.8,testMinTempC:-2,testMaxTempC:48,measuredMaxDeltaAlphaDbKm:0.038}])
   ok(!T.validateThermalCyclingInput(inp).isValid,JSON.stringify(inp));
 ok(!T.validateThermalCyclingInput(null).isValid,'null')});
t('10 thermal record placeholder/forged status/unknown ids/garbage date',()=>{
 const r=T.buildThermalCyclingCertRecord({subscriberName:'Sample Customer',routeDescription:{},technicianName:42,notes:{},createdAt:'garbage',id:{},status:'VERIFIED_AUDIT',profileId:'NOPE',polymerId:'NOPE',gelId:'NOPE',...tbase,measuredMaxDeltaAlphaDbKm:0.9});
 ok(r.subscriberName!=='Sample Customer'&&typeof r.routeDescription==='string'&&typeof r.technicianName==='string'&&typeof r.id==='string','placeholder/types');
 ok(r.status==='ACTION_REQUIRED','forged status '+r.status);
 ok(r.profileId==='SHAHDARA_ROOFTOP_DIURNAL'&&r.polymerId==='PBT_POLYBUTYLENE'&&!isNaN(Date.parse(r.createdAt)),'ids/date '+r.profileId+' '+r.createdAt)});
t('11 thermal metrics junk/dup/inf/forged/nonarray',()=>{
 const good=T.buildThermalCyclingCertRecord({...tbase,id:'THM-PATTERN-1',subscriberName:'Pattern Span'});
 const forged=JSON.parse(JSON.stringify(good));forged.id='THM-FORGED';forged.analysis.measuredMaxDeltaAlphaDbKm=0.9;
 const m=T.calculateThermalCyclingMetrics([null,'junk',good,good,forged,{id:'X',analysis:{measuredMaxDeltaAlphaDbKm:Infinity,verdict:{id:'CERTIFIED_THERMAL_STABLE_PASS'}}}]);
 ok(m.totalCertificates===3&&m.passedCertificates===1&&m.failedCertificates===2&&Number.isFinite(m.avgDeltaAlphaDbKm)&&Number.isFinite(m.maxDeltaAlphaDbKm),JSON.stringify(m));
 ok(T.calculateThermalCyclingMetrics('junk').totalCertificates===0,'nonarray')});
t('12 thermal whatsapp forged demoted + partial/null safe',()=>{
 const good=T.buildThermalCyclingCertRecord({...tbase,subscriberName:'Pattern Span'});
 const forged=JSON.parse(JSON.stringify(good));forged.analysis.measuredMaxDeltaAlphaDbKm=0.9;
 const wa=T.formatThermalCyclingCertWhatsApp(forged);
 ok(!wa.includes('✅')&&!wa.includes('Certified Thermally Stable'),'forged wa');
 ok(typeof T.formatThermalCyclingCertWhatsApp({analysis:{verdict:{id:'CERTIFIED_THERMAL_STABLE_PASS',name:'x'}}})==='string','partial crash');
 ok(T.formatThermalCyclingCertWhatsApp(null)==='','null')});
t('13 thermal csv formula/null/nonarray + html escape/forged/partial safe',()=>{
 const csv=T.generateThermalCyclingCertsCsv([null,{id:'=cmd',subscriberName:'+evil',routeDescription:'@evil',analysis:{measuredMaxDeltaAlphaDbKm:0.9,verdict:{id:'CERTIFIED_THERMAL_STABLE_PASS',name:'Certified'}}}]);
 ok(csv.includes("'=cmd")&&csv.includes("'+evil")&&csv.includes("'@evil"),csv);
 ok(!csv.includes('CERTIFIED_THERMAL_STABLE_PASS'),'forged csv verdict');
 ok(typeof T.generateThermalCyclingCertsCsv('junk')==='string','nonarray');
 const good=T.buildThermalCyclingCertRecord({...tbase,subscriberName:'<script>alert(1)</script>'});
 const html=T.generateThermalCyclingCertHtml(good,{format:'A4'});
 ok(!html.includes('<script>alert')&&html.includes('&lt;script&gt;'),'xss a4');
 ok(typeof T.generateThermalCyclingCertHtml({analysis:{}},{format:'POS80'})==='string','partial pos crash');
 const forged=JSON.parse(JSON.stringify(good));forged.subscriberName='Pattern';forged.analysis.measuredMaxDeltaAlphaDbKm=0.9;
 ok(!T.generateThermalCyclingCertHtml(forged,{format:'A4'}).includes('Certified Thermally Stable'),'forged html')});
t('14 thermal storage junk/forged demote + status guard',()=>{
 const s=store();const good=T.buildThermalCyclingCertRecord({...tbase,id:'THM-PATTERN-2',subscriberName:'Pattern Span',measuredMaxDeltaAlphaDbKm:0.9});
 const forged=JSON.parse(JSON.stringify(good));forged.id='THM-FORGED-2';forged.analysis.verdict={id:'CERTIFIED_THERMAL_STABLE_PASS',name:'Certified Thermally Stable',color:'#16a34a',description:'x'};
 s.setItem(T.FIBER_THERMAL_CYCLE_STORAGE_KEY,JSON.stringify([null,'junk',{noId:1},forged]));
 const list=T.getSavedThermalCyclingCerts(s);
 ok(list.length===1&&list[0].analysis.verdict.id==='FAILED_THERMAL_MICROBEND_HAZARD','storage forged '+JSON.stringify(list).slice(0,200));
 ok(T.saveThermalCyclingCert({id:42},s)===false,'junk save');
 T.saveThermalCyclingCert(good,s);
 ok(T.updateThermalCyclingCertStatus('THM-PATTERN-2','CERTIFIED_THERMAL_STABLE_PASS',s)===false,'certify failed via status');
 ok(T.updateThermalCyclingCertStatus('THM-PATTERN-2','RE_INSPECTED',s)===true,'reinspect ok')});
// Polish 15-20
const cust=(o={})=>({id:'c1',name:'Pattern Customer 51',customerNumber:51,splitterBoxId:'SPL-Test-01',splitterPort:4,onuConnectorType:'UPC',archived:false,...o});
t('15 polish prototype keys never fake a box polish',()=>{
 ok(P.boxPolishFor({},'toString')==='','toString '+typeof P.boxPolishFor({},'toString'));
 ok(P.boxPolishFor({},'__proto__')==='','__proto__');
 ok(P.boxPolishFor({},'constructor')==='','constructor');
 ok(P.evaluateConnectorMismatch(cust({splitterBoxId:'toString'}),{}).status==='unknown','evaluate toString');
 const m=P.sanitizeSplitterPolishMap(JSON.parse('{"__proto__":"APC","constructor":"APC","SPL-A":"UPC"}'));
 ok(m['SPL-A']==='UPC'&&Object.getPrototypeOf(m)===Object.prototype&&!Object.prototype.hasOwnProperty.call(m,'__proto__'),'sanitize proto '+JSON.stringify(m))});
t('16 polish conflicting duplicate box ids drop to unknown, same value kept',()=>{
 ok(P.boxPolishFor({' SPL-A ':'UPC','SPL-A':'APC'},'SPL-A')==='','conflict guessed');
 ok(P.boxPolishFor({' SPL-A ':'UPC','SPL-A':'UPC'},'SPL-A')==='UPC','same dup dropped')});
t('17 polish report bool/object port excluded, urdu digit port counted',()=>{
 const polish={'SPL-Test-01':'APC'};
 ok(P.buildPolishMismatchReport([cust({splitterPort:true})],polish).count===0,'bool port');
 ok(P.buildPolishMismatchReport([cust({splitterPort:{}})],polish).count===0,'object port');
 ok(P.buildPolishMismatchReport([cust({splitterPort:[4]})],polish).count===0,'array port');
 const r=P.buildPolishMismatchReport([cust({splitterPort:'۴'})],polish);
 ok(r.count===1&&r.mismatches[0].splitterPort===4,'urdu port '+JSON.stringify(r))});
t('18 polish report duplicate customer id counted once + types sanitized',()=>{
 const polish={'SPL-Test-01':'APC'};
 const dup=cust({name:{evil:1},customerNumber:'۵۱'});
 const r=P.buildPolishMismatchReport([dup,{...dup}],polish);
 ok(r.count===1,'dup counted '+r.count);
 ok(typeof r.mismatches[0].customerName==='string'&&r.mismatches[0].customerNumber===51,'types '+JSON.stringify(r.mismatches[0]))});
t('19 polish set/save/load proto + throwing storage safe',()=>{
 const m=P.setSplitterPolish({},'__proto__','APC');
 ok(!Object.prototype.hasOwnProperty.call(m,'__proto__')&&Object.getPrototypeOf(m)===Object.prototype,'set proto');
 const bad={getItem(){throw new Error('x')},setItem(){throw new Error('x')}};
 ok(JSON.stringify(P.loadSplitterPolish(bad))==='{}'&&P.saveSplitterPolish({'SPL-A':'APC'},bad)===false,'throwing storage');
 ok(P.saveSplitterPolish({'__proto__':'APC'},store())===true,'save proto no crash')});
t('20 polish archived string/number not treated active + box id types',()=>{
 const polish={'SPL-Test-01':'APC'};
 ok(P.buildPolishMismatchReport([cust({archived:'true'})],polish).count===0,'archived string true counted');
 ok(P.buildPolishMismatchReport([cust({archived:1})],polish).count===0,'archived 1 counted');
 ok(P.evaluateConnectorMismatch(cust({splitterBoxId:42}),polish).status==='unknown','numeric box id');
 ok(P.buildPolishMismatchReport([cust({splitterBoxId:' SPL-Test-01 '})],polish).count===1,'trimmed box kept')});
