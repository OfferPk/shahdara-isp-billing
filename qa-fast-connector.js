/**
 * Shahdara ISP Billing & Network Operations - Optical Fiber Fast Mechanical Field-Installable Splice,
 * Index-Matching Gel Integrity & Cam-Lock Pull-Out Tensile Retention QA Suite
 * Standards: IEC 61754-4, IEC 61300-2-4, Telcordia GR-326-CORE Issue 4, ITU-T L.400 / L.12, TIA-568.3-D
 * Area: agent3 (shahdara-forms-qa) - Tables, Forms, Receipts, QA & Metrology Certification
 */

export const FAST_CONNECTOR_QA_STORAGE_KEY = 'shahdara_fast_connector_qa_v1';
// Guard helpers: invalid/unknown never certifies; Urdu/fullwidth digits parse, booleans are not numbers.
// Canonical matching is for matching only (underscore/tatweel/slash join ignored); stored keys keep canonical shape.
const _isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function _norm(v){if(typeof v!=='string'&&typeof v!=='number')return '';return String(v).replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ').replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)%16)).replace(/[\u06F0-\u06F9]/g,c=>String(c.charCodeAt(0)%16)).replace(/\u066B/g,'.').replace(/\u066C/g,'').replace(/\u2212/g,'-').replace(/\u0640/g,'').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'');}
function _num(v){if(typeof v==='boolean'||v==null)return NaN;if(typeof v==='number')return Number.isFinite(v)?v:NaN;if(typeof v==='string'){const s=_norm(v).trim().replace(/,/g,'');if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s))return NaN;const n=Number(s);return Number.isFinite(n)?n:NaN;}return NaN;}
const _fin=(v,f=0)=>{const n=_num(v);return Number.isFinite(n)?n:f;};
const _clamp=(v,a,b,f=a)=>Math.max(a,Math.min(b,_fin(v,f)));
function _boolWritten(v){if(v===true||v===false||v===1||v===0)return v===true||v===1;if(typeof v!=='string'&&typeof v!=='number')return null;const t=_norm(v).trim().toLowerCase().replace(/[^a-z0-9]+/g,'');if(['true','yes','1'].includes(t))return true;if(['false','no','0'].includes(t))return false;return null;}
function _key(v){return _norm(v).trim().toUpperCase().replace(/[^A-Z0-9]/g,'');}
function _canon(v,allowed){if(typeof v!=='string'&&typeof v!=='number')return null;const flat=_key(v);if(!flat)return null;return allowed.find(a=>_key(a)===flat)||null;}
function _canonShape(v){const s=_norm(v).trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');return s||null;}
function _isPlaceholder(v){if(v==null)return true;if(typeof v!=='string'&&typeof v!=='number')return false;const s=_norm(v).trim().toLowerCase();if(!s)return true;if(/[\u0600-\u06FF]/.test(s))return false;const t=s.split(/[^a-z0-9]+/).filter(Boolean);if(!t.length)return true;if(t.length===1&&(t[0]==='a'||t[0]==='n'))return false;return t.every(x=>['unknown','na','n','a','not','set','none','null','undefined','tbd','missing','available','recorded'].includes(x));}
const _ph=_isPlaceholder;
const _str=(v,f='')=>{if(typeof v!=='string'&&typeof v!=='number')return f;const s=_norm(v).trim();return s&&!_isPlaceholder(s)?s:f;};
function _txt(v,fb){return _str(v,fb);}
const _esc=(v,f='')=>_str(v,f).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function _csv(v){if(typeof v==='number')return Number.isFinite(v)?String(v):'';if(typeof v==='boolean')return v?'YES':'NO';let s=(typeof v==='string'||typeof v==='number')?_norm(v):'';if(_isPlaceholder(s))s='';const g=/^\s*[=+\-@\t\r]/.test(s)&&!/^-\d+(\.\d+)?$/.test(s.trim())?"'"+s.trimStart():s;return /[",\n\r]/.test(g)?'"'+g.replace(/"/g,'""')+'"':g;}
const _THROW=Symbol('qa-throw');
function _get(o,k){try{return o?o[k]:undefined;}catch{return _THROW;}}
function _field(o,k){const v=_get(o,k);return v;}
function _safe(o,depth=0){if(!o||typeof o!=='object'||depth>5)return o;if(Array.isArray(o))return o.map(x=>_safe(x,depth+1));const out={};let keys=[];try{keys=Object.keys(o);}catch{return out;}for(const k of keys){const v=_get(o,k);if(v!==_THROW)out[k]=_safe(v,depth+1);}return out;}
function _clean(list,idKey){if(!Array.isArray(list))return[];const seen=new Set(),out=[];for(const r0 of list){if(!_isObj(r0))continue;const r=_safe(r0);const id=_norm(r[idKey]).trim();if(id){if(seen.has(id))continue;seen.add(id);}out.push(r);}return out;}
const _id=(v,cat)=>_canon(v,Object.keys(cat));
const _dateStr=v=>{const d=new Date(typeof v==='string'?_norm(v):v);return Number.isNaN(d.getTime())?new Date().toISOString():d.toISOString();};

export const POLISH_TYPES = {
  'SC_APC': {
    id: 'SC_APC',
    name: 'SC/APC (8° Angled Physical Contact)',
    housingColor: '#16a34a',
    angleDeg: 8.0,
    targetReturnLossDb: 60.0,
    minReturnLossDb: 55.0,
    typicalInsertionLossDb: 0.25,
    description: 'Green housing, 8° oblique ferrule end-face ensuring ultra-high return loss (RL ≥ 60 dB) for GPON/XGS-PON video & data.'
  },
  'SC_UPC': {
    id: 'SC_UPC',
    name: 'SC/UPC (0° Ultra Physical Contact)',
    housingColor: '#0284c7',
    angleDeg: 0.0,
    targetReturnLossDb: 50.0,
    minReturnLossDb: 45.0,
    typicalInsertionLossDb: 0.25,
    description: 'Blue housing, flat dome radius end-face for digital GPON data drops with standard return loss (RL ≥ 50 dB).'
  }
};

export const FAST_CONNECTOR_MODELS = {
  'CORNING_UNICAM': {
    id: 'CORNING_UNICAM',
    name: 'Corning UniCam High-Performance Field Fast Connector',
    brand: 'Corning Optical Communications',
    category: 'Factory-Cleaved Optical Mechanical Splice',
    ratedTensileProofN: 50.0,
    typicalInsertionLossDb: 0.20,
    camMechanism: 'Precision Rotary Cam-Lock with Visual Continuity Indicator',
    gelType: 'High-Thermal Stability Optical Grade Synthetic Gel',
    maxOperatingTempC: 75.0,
    description: 'Factory-cleaved fiber stub, integrated V-groove cam lock, and patented continuity test system.'
  },
  'HUAWEI_FAST_SC': {
    id: 'HUAWEI_FAST_SC',
    name: 'Huawei Field Assembly Optical Quick Connector (FAST-SC)',
    brand: 'Huawei Technologies',
    category: 'Pre-Embedded Fiber Stub Drop Connector',
    ratedTensileProofN: 45.0,
    typicalInsertionLossDb: 0.25,
    camMechanism: 'Slide Push-Lock Wedge with Metal C-Clamp',
    gelType: 'Silicone High-Index Optical Gel',
    maxOperatingTempC: 70.0,
    description: 'Standard FTTH drop cable mechanical fast connector widely deployed in Shahdara GPON customer drops.'
  },
  'SUMITOMO_LYNX2': {
    id: 'SUMITOMO_LYNX2',
    name: 'Sumitomo Lynx2 Custom Field Splice-On Connector',
    brand: 'Sumitomo Electric (Japan)',
    category: 'Pre-Stubbed Micro-Splice Assembly',
    ratedTensileProofN: 60.0,
    typicalInsertionLossDb: 0.15,
    camMechanism: 'Micro-Mechanical Mechanical Splice Sleeve Lock',
    gelType: 'Fluorinated Index-Matching Matrix',
    maxOperatingTempC: 80.0,
    description: 'High-end telecommunications grade connector delivering fusion-like performance with mechanical clamp.'
  },
  'FIBRLOK_3M': {
    id: 'FIBRLOK_3M',
    name: '3M Fibrlok II Mechanical Splice Field Connector',
    brand: '3M Telecommunications',
    category: 'Metallic Element Cam-Lock Splice',
    ratedTensileProofN: 40.0,
    typicalInsertionLossDb: 0.30,
    camMechanism: 'Aluminum Alloy Resilient Element Wedge',
    gelType: 'Hydrocarbon Optical Matching Compound',
    maxOperatingTempC: 65.0,
    description: 'Durable metallic clamping element gripping both 125µm cladding and 250µm coating simultaneously.'
  },
  'GENERIC_OSP_FAST': {
    id: 'GENERIC_OSP_FAST',
    name: 'Generic Economy Field Quick Connector (Local OSP)',
    brand: 'Generic / Local Wholesale',
    category: 'Budget Plastic Cam-Wedge Connector',
    ratedTensileProofN: 30.0,
    typicalInsertionLossDb: 0.45,
    camMechanism: 'Plastic Snap-Ring Wedge',
    gelType: 'Standard Mineral Oil Index Gel',
    maxOperatingTempC: 55.0,
    description: 'Low-cost field connector vulnerable to thermal gel drying under hot Islamabad summer rooftop environments.'
  }
};

export const INDEX_GEL_CONDITIONS = {
  'PRISTINE_FRESH': {
    id: 'PRISTINE_FRESH',
    name: 'Pristine Fresh Gel (Full Wetting, Zero Void)',
    refractiveIndex: 1.467,
    insertionLossPenaltyDb: 0.00,
    returnLossPenaltyDb: 0.0,
    scatterPenalty: 1.0,
    description: 'Fresh factory gel filling 100% of V-groove splice interface without micro-bubbles or void pockets.'
  },
  'MILD_BUBBLE': {
    id: 'MILD_BUBBLE',
    name: 'Mild Micro-Air Pocket / Partial Void',
    refractiveIndex: 1.450,
    insertionLossPenaltyDb: 0.12,
    returnLossPenaltyDb: -5.0,
    scatterPenalty: 1.5,
    description: 'Small trapped air bubble near fiber core junction causing minor Fresnel boundary reflection.'
  },
  'THERMAL_EVAPORATED': {
    id: 'THERMAL_EVAPORATED',
    name: 'Summer Rooftop Heat Evaporated / Gel Migration',
    refractiveIndex: 1.420,
    insertionLossPenaltyDb: 0.35,
    returnLossPenaltyDb: -14.0,
    scatterPenalty: 2.8,
    description: 'Extreme ambient heat (45-52°C) caused gel viscosity drop and capillary migration away from core axis.'
  },
  'CONTAMINATED_DUST': {
    id: 'CONTAMINATED_DUST',
    name: 'Airborne Dust Particulate Intrusion in V-Groove',
    refractiveIndex: 1.380,
    insertionLossPenaltyDb: 0.60,
    returnLossPenaltyDb: -20.0,
    scatterPenalty: 4.5,
    description: 'Lineman terminated connector in dusty outdoor wind, embedding silica micro-dust into gel matrix.'
  },
  'DRY_DEPLETED': {
    id: 'DRY_DEPLETED',
    name: 'Completely Dry / Depleted Index Gel (Air Boundary)',
    refractiveIndex: 1.000,
    insertionLossPenaltyDb: 1.20,
    returnLossPenaltyDb: -26.0,
    scatterPenalty: 8.0,
    description: 'Total lack of index gel resulting in glass-to-air Fresnel reflection (RL drops to 30-34 dB).'
  }
};

export const FAST_CONNECTOR_VERDICTS = {
  'CERTIFIED_PASS': {
    id: 'CERTIFIED_PASS',
    code: 'CERTIFIED_PASS',
    label: 'Certified Pass — Telcordia Tier-1 Subscriber Demarcation Grade',
    badgeClass: 'badge-pass-certified',
    statusClass: 'status-good',
    colorHex: '#10b981',
    actionRequired: 'COMMISSION SUBSCRIBER (APPROVED)',
    recommendationUrdu: 'مکمل تصدیق شدہ فاسٹ کنیکٹر — بہترین آپٹیکل سگنل اور کھنچاؤ برداشت کرنے کا حامل ہے',
    recommendation: 'Low insertion loss, pristine return loss, and full mechanical tensile clamp retention. Ready for active service.'
  },
  'STANDARD_PASS': {
    id: 'STANDARD_PASS',
    code: 'STANDARD_PASS',
    label: 'Standard Pass — Outside Plant Field Drop Installation Grade',
    badgeClass: 'badge-pass-standard',
    statusClass: 'status-good',
    colorHex: '#3b82f6',
    actionRequired: 'APPROVE FOR STANDARD SERVICE',
    recommendationUrdu: 'معیاری کنیکٹر — جی پون انٹرنیٹ سروس کے لیے مکمل موزوں اور منظور شدہ ہے',
    recommendation: 'Meets ITU-T L.400 / Telcordia GR-326 drop cable installation limits. Proceed with customer ONT turn-up.'
  },
  'CONDITIONAL_PASS': {
    id: 'CONDITIONAL_PASS',
    code: 'CONDITIONAL_PASS',
    label: 'Conditional Pass — Marginal Return Loss or Gel Degradation',
    badgeClass: 'badge-warning',
    statusClass: 'status-warning',
    colorHex: '#f59e0b',
    actionRequired: 'SCHEDULE ROUTINE INSPECTION IN 90 DAYS',
    recommendationUrdu: 'مشروط منظوری — ریٹرن لاس یا جیل قدرے کمزور ہے، موسم گرما میں باقاعدہ جانچ ضروری ہے',
    recommendation: 'Elevated backreflection or marginal tensile clamp. Acceptable for 25-50 Mbps, re-evaluate for Gigabit.'
  },
  'RE_TERMINATE_MANDATED': {
    id: 'RE_TERMINATE_MANDATED',
    code: 'RE_TERMINATE_MANDATED',
    label: 'Re-Terminate Mandated — Fiber Slippage, Void Gap or Severe Loss',
    badgeClass: 'badge-fail-rework',
    statusClass: 'status-danger',
    colorHex: '#ef4444',
    actionRequired: 'CUT DROP CABLE & TERMINATE FRESH CONNECTOR',
    recommendationUrdu: 'دوبارہ ٹرمینیشن ضروری — فائبر پھسل گیا ہے یا شدید سگنل ضائع ہو رہا ہے، نیا کنیکٹر لگائیں',
    recommendation: 'Exceeds 0.75 dB loss ceiling or cable slippage observed during tensile proof test. Cut and re-terminate.'
  }
};

export const SHAH_FAST_CONNECTOR_PRESETS = {
  'PRESET_BEGUM_KOT_DROP': {
    id: 'PRESET_BEGUM_KOT_DROP',
    name: 'Begum Kot Sub-FAT Drop — Huawei FAST-SC/APC (Certified Optimal)',
    customerName: 'Muhammad Arshad (Begum Kot #142)',
    route: 'FAT-BK-04 Port 06 to Subscriber ONT Rooftop Demarcation',
    connectorModelId: 'HUAWEI_FAST_SC',
    polishTypeId: 'SC_APC',
    gelConditionId: 'PRISTINE_FRESH',
    fiberGapUm: 0.8,
    angularMismatchDeg: 0.35,
    tensileLoadN: 44.0,
    slippageMm: 0.0,
    technicianName: 'Sample Technician (Senior Lineman)',
    notes: 'Terminated with precision 10mm cleaver guide. Optimal cam-lock clamping onto 2x3mm drop cable.'
  },
  'PRESET_VANDALA_HEAT_DRIFT': {
    id: 'PRESET_VANDALA_HEAT_DRIFT',
    name: 'Vandala Road Rooftop Drop — Generic Fast Connector (Summer Heat Gel Drift)',
    customerName: 'Khurram Shehzad (Vandala Road #58)',
    route: 'Splitter FAT-VR-09 to Sunny Rooftop ONT Demarcation Box',
    connectorModelId: 'GENERIC_OSP_FAST',
    polishTypeId: 'SC_APC',
    gelConditionId: 'THERMAL_EVAPORATED',
    fiberGapUm: 2.2,
    angularMismatchDeg: 0.85,
    tensileLoadN: 28.0,
    slippageMm: 0.15,
    technicianName: 'Tariq Mehmood (Field Tech)',
    notes: 'Exposed black PVC conduit heated to 49°C on galvanized tin roof. Index gel thinned out causing return loss degradation.'
  },
  'PRESET_RAVI_SIPHON_PULLOUT': {
    id: 'PRESET_RAVI_SIPHON_PULLOUT',
    name: 'Ravi Siphon River Crossing Drop — Cam-Lock Clamp Fiber Slippage',
    customerName: 'Haji Aslam (River Edge Dairy Farm)',
    route: 'Ravi Siphon Feeder Pole #14 Aerial Span to Farm Demarcation',
    connectorModelId: 'GENERIC_OSP_FAST',
    polishTypeId: 'SC_UPC',
    gelConditionId: 'CONTAMINATED_DUST',
    fiberGapUm: 4.8,
    angularMismatchDeg: 1.40,
    tensileLoadN: 18.0,
    slippageMm: 0.85,
    technicianName: 'Khurram Shahzad (Lineman)',
    notes: 'Strong riverbank monsoon wind tension pulled drop fiber out of cam lock wedge. Cable slipped 0.85mm. Critical failure.'
  },
  'PRESET_BARADARI_COMMERCIAL_ONT': {
    id: 'PRESET_BARADARI_COMMERCIAL_ONT',
    name: 'Baradari Commercial Plaza — Corning UniCam SC/APC 10G Demarcation',
    customerName: 'Al-Madina Commercial Bank (Shahdara Branch)',
    route: 'Central ODF Feeder to Commercial Server Room Rack #02',
    connectorModelId: 'CORNING_UNICAM',
    polishTypeId: 'SC_APC',
    gelConditionId: 'PRISTINE_FRESH',
    fiberGapUm: 0.4,
    angularMismatchDeg: 0.20,
    tensileLoadN: 52.0,
    slippageMm: 0.0,
    technicianName: 'Zubair Ahmad (Quality Lead)',
    notes: 'UniCam installation tool used with live optical continuity LED confirmation. Pristine lab-grade termination.'
  },
  'PRESET_JIA_MUSA_RESIDENTIAL': {
    id: 'PRESET_JIA_MUSA_RESIDENTIAL',
    name: 'Jia Musa Main Market Drop — 3M Fibrlok II Mechanical Splice',
    customerName: 'Nasir Iqbal (Jia Musa #89)',
    route: 'FAT-JM-02 Port 03 to Residence Ground Floor Router',
    connectorModelId: 'FIBRLOK_3M',
    polishTypeId: 'SC_APC',
    gelConditionId: 'MILD_BUBBLE',
    fiberGapUm: 1.4,
    angularMismatchDeg: 0.55,
    tensileLoadN: 38.0,
    slippageMm: 0.05,
    technicianName: 'Arshad Ali (Field Tech)',
    notes: '3M aluminum clamp securely engaged. Minor micro-void in gel resulting in standard pass for GPON 30 Mbps tier.'
  }
};

/**
 * Calculates Fresnel backreflection return loss in dB
 * Formula: R = ((n1 - n2) / (n1 + n2))^2
 * Return Loss = -10 * log10(R) + APC_tilt_bonus + gelPenalty
 */
function _fastVerdictKey(il,rl,tn,sl,passWritten,slipWritten){
  if(passWritten===false||slipWritten===true) return 'RE_TERMINATE_MANDATED';
  if(!(il>=0)||!(rl>=0)||!(tn>=0)||!(sl>=0)||il>9.99||rl>70||tn>150||sl>10) return 'RE_TERMINATE_MANDATED';
  if(il<=0.35&&rl>=58.0&&tn>=40.0&&sl<=0.05) return 'CERTIFIED_PASS';
  if(il<=0.50&&rl>=48.0&&tn>=30.0&&sl<=0.15) return 'STANDARD_PASS';
  if(il<=0.75&&rl>=38.0&&tn>=20.0&&sl<=0.30) return 'CONDITIONAL_PASS';
  return 'RE_TERMINATE_MANDATED';
}
function _normFastAnalysis(a0){
  const a=_isObj(a0)?_safe(a0):{};
  const model=FAST_CONNECTOR_MODELS[_id(a.model&&a.model.id,FAST_CONNECTOR_MODELS)||_id(a.connectorModelId,FAST_CONNECTOR_MODELS)||'HUAWEI_FAST_SC'];
  const polish=POLISH_TYPES[_id(a.polish&&a.polish.id,POLISH_TYPES)||_id(a.polishTypeId,POLISH_TYPES)||'SC_APC'];
  const gel=INDEX_GEL_CONDITIONS[_id(a.gel&&a.gel.id,INDEX_GEL_CONDITIONS)||_id(a.gelConditionId,INDEX_GEL_CONDITIONS)||'PRISTINE_FRESH'];
  const il=_num(a.insertionLossDb),rl=_num(a.returnLossDb),tn=_num(a.tensileLoadN),sl=_num(a.slippageMm);
  const passWritten=_boolWritten(a.pass!==undefined?a.pass:a.isPass);
  const slipWritten=_boolWritten(a.isSlippageDetected);
  const vk=_fastVerdictKey(il,rl,tn,sl,passWritten,slipWritten);
  const tnC=_clamp(tn,0,150,0);
  return {...a,model,polish,gel,connectorModelId:model.id,polishTypeId:polish.id,gelConditionId:gel.id,
    gapUm:_clamp(a.gapUm,0,25,25),angularMismatchDeg:_clamp(a.angularMismatchDeg,0,10,10),
    tensileLoadN:tnC,slippageMm:_clamp(sl,0,10,10),
    isSlippageDetected:slipWritten===true||sl>0.10,
    tensileRatio:_clamp(a.tensileRatio,0,200,model.ratedTensileProofN?Math.round((tnC/model.ratedTensileProofN)*1000)/10:0),
    insertionLossDb:_clamp(il,0,9.99,9.99),returnLossDb:_clamp(rl,0,70,25),
    verdict:FAST_CONNECTOR_VERDICTS[vk]};
}
function _normFastCert(c0){
  const c=_isObj(c0)?_safe(c0):{};
  const hasA=_isObj(c.analysis);
  const a=hasA?_normFastAnalysis(c.analysis):c.analysis;
  const modelId=_id(c.connectorModelId,FAST_CONNECTOR_MODELS)||(hasA?a.connectorModelId:null)||_canonShape(c.connectorModelId)||'HUAWEI_FAST_SC';
  const polishId=_id(c.polishTypeId,POLISH_TYPES)||(hasA?a.polishTypeId:null)||_canonShape(c.polishTypeId)||'SC_APC';
  const gelId=_id(c.gelConditionId,INDEX_GEL_CONDITIONS)||(hasA?a.gelConditionId:null)||_canonShape(c.gelConditionId)||'PRISTINE_FRESH';
  return {...c,id:_str(c.id,''),createdAt:c.createdAt?_dateStr(c.createdAt):new Date().toISOString(),
    customerName:_str(c.customerName,''),route:_str(c.route,''),technicianName:_str(c.technicianName,''),
    connectorModelId:modelId,connectorModelName:FAST_CONNECTOR_MODELS[modelId]?FAST_CONNECTOR_MODELS[modelId].name:_str(c.connectorModelName,''),
    polishTypeId:polishId,polishTypeName:POLISH_TYPES[polishId]?POLISH_TYPES[polishId].name:_str(c.polishTypeName,''),
    gelConditionId:gelId,gelConditionName:INDEX_GEL_CONDITIONS[gelId]?INDEX_GEL_CONDITIONS[gelId].name:_str(c.gelConditionName,''),
    notes:_str(c.notes,''),analysis:a,
    status:_canon(c.status,Object.keys(FAST_CONNECTOR_VERDICTS))||(/^[A-Z0-9_-]+$/.test(_norm(c.status).trim())?_norm(c.status).trim():_canonShape(c.status))||(hasA?a.verdict.id:'RE_TERMINATE_MANDATED')};
}

export function calculateFresnelReturnLoss(nFiber = 1.467, nGel = 1.467, isApc = true, gelConditionPenaltyDb = 0.0) {
  const n1 = _num(nFiber); const n2 = _num(nGel); const penalty = _num(gelConditionPenaltyDb);
  isApc = _boolWritten(isApc) !== false;
  if (!(n1 >= 1.0) || !(n2 >= 1.0) || n1 > 10 || n2 > 10 || Number.isNaN(penalty)) return 25.0;

  let baseRl = 0.0;
  if (Math.abs(n1 - n2) < 0.001) {
    baseRl = isApc ? 65.0 : 54.0;
  } else {
    const rFresnel = Math.pow((n1 - n2) / (n1 + n2), 2);
    baseRl = -10 * Math.log10(Math.max(1e-7, rFresnel));
    if (isApc) {
      // 8° APC oblique angle deflects reflected rays out of fiber core, adding ~18-20 dB RL bonus
      baseRl += 18.5;
    }
  }

  const finalRl = Math.min(70.0, Math.max(25.0, baseRl + penalty));
  return Math.round(finalRl * 10) / 10;
}

/**
 * Calculates mechanical index-gel splice insertion loss
 * Formula: IL = baseline + gapLoss + angularLoss + gelPenalty
 */
export function calculateMechanicalSpliceLoss(gapUm = 1.0, angularMismatchDeg = 0.4, gelPenaltyDb = 0.0, baselineModelLossDb = 0.20) {
  const gap = _num(gapUm); const ang = _num(angularMismatchDeg);
  const gelPen = _num(gelPenaltyDb); const base = _num(baselineModelLossDb);
  if (!(gap >= 0) || !(ang >= 0) || !(gelPen >= 0) || !(base > 0)) return 9.99;

  // Longitudinal gap loss: ~0.045 dB per µm of separation in gel
  const gapLoss = gap * 0.045;

  // Angular mismatch loss across mechanical stub: ~0.14 dB per degree
  const angularLoss = ang * 0.14;

  const totalLoss = base * 0.5 + gapLoss + angularLoss + gelPen;
  return Math.min(9.99, Math.round(totalLoss * 1000) / 1000);
}

/**
 * Evaluates comprehensive Fast Connector mechanical splice & tensile retention QA analysis
 */
export function evaluateFastConnectorQa(params = {}) {
  if (!_isObj(params)) params = {};
  let invalidInput = false;
  const pick = (raw, table, dflt) => {
    if (raw === _THROW) { invalidInput = true; return table[dflt]; }
    if (raw === undefined || raw === null || raw === '') return table[dflt];
    const k = _id(raw, table);
    if (!k) { invalidInput = true; return table[dflt]; }
    return table[k];
  };
  const model = pick(_field(params, 'connectorModelId'), FAST_CONNECTOR_MODELS, 'HUAWEI_FAST_SC');
  const polish = pick(_field(params, 'polishTypeId'), POLISH_TYPES, 'SC_APC');
  const isApc = polish.angleDeg > 0;
  const gel = pick(_field(params, 'gelConditionId'), INDEX_GEL_CONDITIONS, 'PRISTINE_FRESH');
  const meas = (raw, dflt, max) => {
    if (raw === _THROW) { invalidInput = true; return dflt; }
    if (raw === undefined || raw === null || raw === '') return dflt;
    const n = _num(raw);
    if (!(n >= 0)) { invalidInput = true; return dflt; }
    if (n > max) { invalidInput = true; return max; }
    return n;
  };
  const gapUm = meas(_field(params, 'fiberGapUm'), 1.0, 25.0);
  const angularMismatchDeg = meas(_field(params, 'angularMismatchDeg'), 0.4, 10.0);
  const tensileLoadN = meas(_field(params, 'tensileLoadN'), model.ratedTensileProofN, 150.0);
  const slippageMm = meas(_field(params, 'slippageMm'), 0.0, 10.0);
  const insertionLossDb = calculateMechanicalSpliceLoss(gapUm, angularMismatchDeg, gel.insertionLossPenaltyDb, model.typicalInsertionLossDb);
  const returnLossDb = calculateFresnelReturnLoss(1.467, gel.refractiveIndex, isApc, gel.returnLossPenaltyDb);
  const tensileRatio = Math.round((tensileLoadN / model.ratedTensileProofN) * 1000) / 10;
  const isSlippageDetected = slippageMm > 0.10;
  let verdictKey = 'STANDARD_PASS';
  if (invalidInput) {
    verdictKey = 'RE_TERMINATE_MANDATED';
  } else if (insertionLossDb <= 0.35 && returnLossDb >= (isApc ? 58.0 : 50.0) && tensileLoadN >= 40.0 && slippageMm <= 0.05) {
    verdictKey = 'CERTIFIED_PASS';
  } else if (insertionLossDb <= 0.50 && returnLossDb >= (isApc ? 48.0 : 42.0) && tensileLoadN >= 30.0 && slippageMm <= 0.15) {
    verdictKey = 'STANDARD_PASS';
  } else if (insertionLossDb <= 0.75 && returnLossDb >= 38.0 && tensileLoadN >= 20.0 && slippageMm <= 0.30) {
    verdictKey = 'CONDITIONAL_PASS';
  } else {
    verdictKey = 'RE_TERMINATE_MANDATED';
  }
  const verdict = FAST_CONNECTOR_VERDICTS[verdictKey];
  return {
    model, polish, gel,
    connectorModelId: model.id, polishTypeId: polish.id, gelConditionId: gel.id,
    gapUm: Math.round(gapUm * 100) / 100,
    angularMismatchDeg: Math.round(angularMismatchDeg * 100) / 100,
    tensileLoadN: Math.round(tensileLoadN * 10) / 10,
    slippageMm: Math.round(slippageMm * 100) / 100,
    isSlippageDetected, invalidInput, tensileRatio, insertionLossDb, returnLossDb, verdict
  };
}

/**
 * Validates fast connector certification input parameters
 */
export function validateFastConnectorInput(data = {}) {
  const d = _isObj(data) ? data : {};
  const errors = [];
  if (_ph(_get(d, 'customerName')) || _norm(_get(d, 'customerName')).trim().length < 2) errors.push('Subscriber name is required (min 2 chars).');
  if (_ph(_get(d, 'route')) || _norm(_get(d, 'route')).trim().length < 3) errors.push('Route or FAT port location is required (min 3 chars).');
  if (_ph(_get(d, 'technicianName')) || _norm(_get(d, 'technicianName')).trim().length < 2) errors.push('Technician name is required (min 2 chars).');
  const idCheck = (k, table, msg) => { const raw = _get(d, k); if (raw === _THROW || (raw && !_id(raw, table))) errors.push(msg); };
  idCheck('connectorModelId', FAST_CONNECTOR_MODELS, 'Unknown connector model.');
  idCheck('polishTypeId', POLISH_TYPES, 'Unknown polish type.');
  idCheck('gelConditionId', INDEX_GEL_CONDITIONS, 'Unknown gel condition.');
  const gap = _num(_get(d, 'fiberGapUm'));
  if (!(gap >= 0) || gap > 25.0) errors.push('Fiber gap spacing must be between 0.0 and 25.0 µm.');
  const ang = _num(_get(d, 'angularMismatchDeg'));
  if (!(ang >= 0) || ang > 10.0) errors.push('Cleave angular mismatch must be between 0.0° and 10.0°.');
  const tensile = _num(_get(d, 'tensileLoadN'));
  if (!(tensile >= 0) || tensile > 150.0) errors.push('Tensile proof load must be between 0.0 and 150.0 N.');
  const slip = _num(_get(d, 'slippageMm'));
  if (!(slip >= 0) || slip > 10.0) errors.push('Slippage displacement must be between 0.0 and 10.0 mm.');
  return { isValid: errors.length === 0, errors };
}

/**
 * Generates an immutable, sequentially tracked Fast Connector QA record
 */
export function buildFastConnectorRecord(data = {}, state = {}) {
  const validation = validateFastConnectorInput(data);
  if (!validation.isValid) throw new Error('Validation failed: ' + validation.errors.join('; '));
  const safe = _safe(data);
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const existingCerts = _clean(getSavedFastConnectorCerts(state), 'id');
  const sequenceNum = existingCerts.reduce((m, c) => { const m2 = /-(\d{4})$/.exec(_norm(c.id)); return m2 ? Math.max(m, Number(m2[1])) : m; }, 0) + 1;
  const certId = `FST-${year}${month}-${String(sequenceNum).padStart(4, '0')}`;
  const analysis = evaluateFastConnectorQa({
    connectorModelId: _get(data, 'connectorModelId') || 'HUAWEI_FAST_SC',
    polishTypeId: _get(data, 'polishTypeId') || 'SC_APC',
    gelConditionId: _get(data, 'gelConditionId') || 'PRISTINE_FRESH',
    fiberGapUm: _get(data, 'fiberGapUm'),
    angularMismatchDeg: _get(data, 'angularMismatchDeg'),
    tensileLoadN: _get(data, 'tensileLoadN'),
    slippageMm: _get(data, 'slippageMm')
  });
  return {
    id: certId, createdAt: now.toISOString(),
    customerName: _txt(safe.customerName, ''), route: _txt(safe.route, ''), technicianName: _txt(safe.technicianName, ''),
    connectorModelId: analysis.model.id, connectorModelName: analysis.model.name,
    polishTypeId: analysis.polish.id, polishTypeName: analysis.polish.name,
    gelConditionId: analysis.gel.id, gelConditionName: analysis.gel.name,
    notes: _str(safe.notes, ''), analysis, status: analysis.verdict.id
  };
}

/**
 * LocalStorage persistence handlers with safe fallbacks
 */
export function getSavedFastConnectorCerts(state = {}) {
  const rows = _isObj(state) ? _get(state, 'fastConnectorCerts') : undefined;
  if (Array.isArray(rows)) return rows;
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(FAST_CONNECTOR_QA_STORAGE_KEY);
      if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed; }
    } catch { /* fallback */ }
  }
  return [];
}

export function saveFastConnectorCert(cert, state = {}) {
  const norm = _normFastCert(cert);
  if (!norm.id) throw new Error('Invalid fast connector certificate record.');
  const existing = _clean(getSavedFastConnectorCerts(state), 'id');
  const updated = [norm, ...existing.filter(c => _norm(c.id).trim() !== norm.id)];
  if (_isObj(state)) { try { state.fastConnectorCerts = updated; } catch { /* fallback */ } }
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(FAST_CONNECTOR_QA_STORAGE_KEY, JSON.stringify(updated)); } catch { /* fallback */ }
  }
  return updated;
}

export function updateFastConnectorCertStatus(certId, newStatus, state = {}) {
  const existing = _clean(getSavedFastConnectorCerts(state), 'id');
  const target = _norm(certId).trim();
  const rawStatus = _norm(newStatus).trim(); const status = _canon(newStatus, Object.keys(FAST_CONNECTOR_VERDICTS)) || (/^[A-Z0-9_-]+$/.test(rawStatus) ? rawStatus : _canonShape(newStatus)) || _str(newStatus, '');
  const updated = existing.map(c => _norm(c.id).trim() === target ? { ...c, status, updatedAt: new Date().toISOString() } : c);
  if (_isObj(state)) { try { state.fastConnectorCerts = updated; } catch { /* fallback */ } }
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(FAST_CONNECTOR_QA_STORAGE_KEY, JSON.stringify(updated)); } catch { /* fallback */ }
  }
  return updated;
}

export function clearFastConnectorCerts(state = {}) {
  if (_isObj(state)) { try { state.fastConnectorCerts = []; } catch { /* fallback */ } }
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(FAST_CONNECTOR_QA_STORAGE_KEY); } catch { /* fallback */ }
  }
  return [];
}

/**
 * Aggregates high-level Fast Connector QA KPIs
 */
export function calculateFastConnectorMetrics(certs = [], filterOptions = {}) {
  let filtered = _clean(certs, 'id');
  const fo = _isObj(filterOptions) ? _safe(filterOptions) : {};
  if (fo.status) {
    const want = _canon(fo.status, Object.keys(FAST_CONNECTOR_VERDICTS)) || _canonShape(fo.status);
    filtered = filtered.filter(c => (_canon(c.status, Object.keys(FAST_CONNECTOR_VERDICTS)) || _canonShape(c.status)) === want);
  }
  if (fo.searchQuery) {
    const q = _norm(fo.searchQuery).toLowerCase().trim();
    filtered = filtered.filter(c => [c.id, c.customerName, c.route, c.technicianName].some(v => _norm(v).toLowerCase().includes(q)));
  }
  const total = filtered.length;
  let certifiedPass = 0, standardPass = 0, conditionalPass = 0, reTerminateMandated = 0;
  let sumInsertionLoss = 0.0, sumReturnLoss = 0.0, lossCount = 0;
  filtered.forEach(c => {
    const a = _isObj(c.analysis) ? c.analysis : null;
    const il = a ? _num(a.insertionLossDb) : NaN;
    const rl = a ? _num(a.returnLossDb) : NaN;
    const passWritten = a ? _boolWritten(a.pass !== undefined ? a.pass : a.isPass) : null;
    const slipWritten = a ? _boolWritten(a.isSlippageDetected) : null;
    let st = _canon(c.status, Object.keys(FAST_CONNECTOR_VERDICTS))
      || (a && _isObj(a.verdict) ? _canon(a.verdict.id !== undefined ? a.verdict.id : a.verdict.code, Object.keys(FAST_CONNECTOR_VERDICTS)) : null);
    if (!st && passWritten === true && il >= 0 && il <= 0.35 && rl >= 58 && rl <= 70) st = 'CERTIFIED_PASS';
    if (!a || passWritten === false || slipWritten === true || !(il >= 0) || !(rl >= 0) || il > 0.75 || rl > 70) st = 'RE_TERMINATE_MANDATED';
    if (st === 'CERTIFIED_PASS') certifiedPass++;
    else if (st === 'STANDARD_PASS') standardPass++;
    else if (st === 'CONDITIONAL_PASS') conditionalPass++;
    else if (st === 'RE_TERMINATE_MANDATED') reTerminateMandated++;
    if (il >= 0 && il <= 0.75 && rl >= 0 && rl <= 70) { sumInsertionLoss += il; sumReturnLoss += rl; lossCount++; }
  });
  const avgInsertionLossDb = lossCount > 0 ? Math.round((sumInsertionLoss / lossCount) * 1000) / 1000 : 0.00;
  const avgReturnLossDb = lossCount > 0 ? Math.round((sumReturnLoss / lossCount) * 10) / 10 : 0.0;
  const passRatePercent = total > 0 ? Math.round(((certifiedPass + standardPass) / total) * 1000) / 10 : 0.0;
  return { total, certifiedPass, standardPass, conditionalPass, reTerminateMandated, passRatePercent, avgInsertionLossDb, avgReturnLossDb };
}

/**
 * Pure-vector SVG visualizer displaying longitudinal mechanical splice cutaway,
 * index-matching gel cavity, cam-lock wedge, drop fiber, and tensile pull indicator.
 */
export function renderFastConnectorQaSvg(analysis, options = {}) {
  if (!_isObj(analysis)) return '<svg viewBox="0 0 740 320"></svg>';
  analysis = _normFastAnalysis(analysis);
  const opts = _isObj(options) ? _safe(options) : {};
  const width = _clamp(opts.width, 300, 1200, 740);
  const height = _clamp(opts.height, 200, 800, 320);
  const model = analysis.model;
  const polish = analysis.polish;
  const gel = analysis.gel;
  const verdict = analysis.verdict;

  // Colors
  const housingColor = polish.housingColor;
  const gelColor = gel.id === 'PRISTINE_FRESH' ? '#38bdf8' :
                   gel.id === 'MILD_BUBBLE' ? '#f59e0b' :
                   gel.id === 'THERMAL_EVAPORATED' ? '#ea580c' :
                   gel.id === 'CONTAMINATED_DUST' ? '#78716c' : '#dc2626';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="fast-connector-svg" style="background:#0f172a; border-radius:8px; font-family:system-ui, -apple-system, sans-serif;">
      <defs>
        <linearGradient id="ferruleCeramicGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="50%" stop-color="#e2e8f0" />
          <stop offset="100%" stop-color="#cbd5e1" />
        </linearGradient>
        <linearGradient id="bodyPlasticGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${housingColor}" />
          <stop offset="100%" stop-color="#0f172a" />
        </linearGradient>
        <pattern id="diagonalHatch" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4" stroke="#475569" stroke-width="0.8" />
        </pattern>
      </defs>

      <!-- Top HUD Telemetry Ribbon -->
      <rect x="15" y="12" width="${width - 30}" height="42" rx="6" fill="#1e293b" stroke="#334155" stroke-width="1" />
      <text x="30" y="37" fill="#f8fafc" font-size="12" font-weight="700">FAST CONNECTOR MECHANICAL SPLICE &amp; CAM RETENTION METROLOGY</text>

      <text x="440" y="27" fill="#94a3b8" font-size="9" font-weight="600">INSERTION LOSS</text>
      <text x="440" y="44" fill="${analysis.insertionLossDb <= 0.35 ? '#4ade80' : '#f87171'}" font-size="13" font-weight="800">${analysis.insertionLossDb.toFixed(3)} dB</text>

      <text x="535" y="27" fill="#94a3b8" font-size="9" font-weight="600">RETURN LOSS</text>
      <text x="535" y="44" fill="#38bdf8" font-size="13" font-weight="800">${analysis.returnLossDb.toFixed(1)} dB</text>

      <!-- Verdict Badge -->
      <rect x="${width - 135}" y="19" width="115" height="28" rx="4" fill="${verdict.colorHex}" />
      <text x="${width - 77}" y="37" fill="#ffffff" font-size="10" font-weight="800" text-anchor="middle">${verdict.code.substring(0, 15)}</text>

      <!-- Main Cutaway Illustration (Y: 75 to 260) -->
      <!-- Outer Plastic Body Frame -->
      <rect x="50" y="90" width="560" height="150" rx="6" fill="url(#diagonalHatch)" stroke="#334155" stroke-width="1.5" />
      <rect x="50" y="90" width="110" height="150" rx="4" fill="${housingColor}" opacity="0.85" />
      <text x="105" y="165" fill="#ffffff" font-size="11" font-weight="800" text-anchor="middle">${polish.id}</text>

      <!-- Ceramic Ferrule (Left 50 to 140) -->
      <rect x="55" y="130" width="95" height="70" rx="3" fill="url(#ferruleCeramicGrad)" stroke="#94a3b8" stroke-width="1.5" />
      <text x="102" y="170" fill="#334155" font-size="9" font-weight="700" text-anchor="middle">Zirconia Ferrule</text>

      <!-- 8° APC End-face Angle indicator if APC -->
      ${polish.angleDeg > 0 ? `
        <polygon points="55,130 50,165 55,200" fill="#10b981" />
        <text x="35" y="168" fill="#10b981" font-size="9" font-weight="800" text-anchor="end">8° APC</text>
      ` : `
        <line x1="55" y1="130" x2="55" y2="200" stroke="#0284c7" stroke-width="3" />
        <text x="35" y="168" fill="#0284c7" font-size="9" font-weight="800" text-anchor="end">0° UPC</text>
      `}

      <!-- Factory Optical Fiber Stub (Embedded inside ferrule to V-groove) -->
      <rect x="55" y="162" width="170" height="6" fill="#e2e8f0" stroke="#64748b" stroke-width="0.5" />
      <line x1="55" y1="165" x2="225" y2="165" stroke="#38bdf8" stroke-width="2" />
      <text x="175" y="156" fill="#94a3b8" font-size="8.5" text-anchor="middle">Factory Stub</text>

      <!-- V-Groove Mechanical Splice Alignment Chamber (220 to 320) -->
      <rect x="215" y="125" width="105" height="80" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.5" />
      
      <!-- Index-Matching Gel Cavity -->
      <rect x="220" y="145" width="95" height="40" rx="3" fill="${gelColor}" opacity="0.55" />
      <text x="267" y="140" fill="${gelColor}" font-size="9" font-weight="700" text-anchor="middle">Index Gel V-Groove</text>
      <text x="267" y="170" fill="#f8fafc" font-size="8" font-weight="600" text-anchor="middle">Gap: ${analysis.gapUm} µm</text>

      <!-- Cleave Face Gap Splice Point Marker -->
      <line x1="267" y1="145" x2="267" y2="185" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="2,2" />

      <!-- Field Drop Optical Fiber (Enters from Right) -->
      <rect x="268" y="162" width="340" height="6" fill="#e2e8f0" stroke="#64748b" stroke-width="0.5" />
      <line x1="268" y1="165" x2="608" y2="165" stroke="#38bdf8" stroke-width="2" />

      <!-- Cam-Lock Clamping Wedge (360 to 450) -->
      <rect x="350" y="110" width="100" height="40" rx="3" fill="#f59e0b" stroke="#d97706" stroke-width="1.5" />
      <text x="400" y="133" fill="#1e293b" font-size="9" font-weight="800" text-anchor="middle">CAM-LOCK WEDGE</text>
      <!-- Clamping force arrows -->
      <path d="M 400 152 L 400 160" stroke="#f59e0b" stroke-width="2.5" marker-end="url(#arrow)" />
      
      <!-- Drop Cable Outer PVC Jacket & Strength Member Clamp (470 to 600) -->
      <rect x="470" y="140" width="140" height="50" rx="4" fill="#020617" stroke="#475569" stroke-width="1.5" />
      <text x="540" y="168" fill="#94a3b8" font-size="8.5" text-anchor="middle">Drop Cable Clamp</text>

      <!-- Mechanical Tensile Proof Pull Force Indicator (Right side arrow) -->
      <g transform="translate(620, 165)">
        <line x1="0" y1="0" x2="60" y2="0" stroke="#10b981" stroke-width="3" />
        <polygon points="65,0 52,-5 52,5" fill="#10b981" />
        <text x="30" y="-8" fill="#10b981" font-size="10" font-weight="800" text-anchor="middle">${analysis.tensileLoadN} N</text>
        <text x="30" y="16" fill="${analysis.slippageMm > 0.1 ? '#ef4444' : '#94a3b8'}" font-size="8.5" font-weight="700" text-anchor="middle">
          Slip: ${analysis.slippageMm}mm
        </text>
      </g>

      <!-- Bottom Status & Standards Footer Bar -->
      <rect x="15" y="270" width="${width - 30}" height="38" rx="6" fill="#1e293b" />
      <text x="30" y="293" fill="#cbd5e1" font-size="10.5">
        <strong>Model:</strong> ${model.name} &nbsp;|&nbsp; 
        <strong>Gel:</strong> ${gel.name} &nbsp;|&nbsp;
        <strong>Tensile Safety Margin:</strong> ${analysis.tensileRatio}%
      </text>
      <text x="${width - 30}" y="293" fill="#94a3b8" font-size="9.5" text-anchor="end">IEC 61754-4 · IEC 61300-2-4 · Telcordia GR-326-CORE</text>
    </svg>
  `;
}

/**
 * Dual printable documents generator:
 * 1. Standard A4 Formal Accreditation Certificate
 * 2. 80mm Thermal POS field slip
 */
export function generateFastConnectorCertHtml(cert, options = {}) {
  if (!_isObj(cert) || !_isObj(_get(cert, 'analysis'))) return '<div class="alert alert-danger">Certificate data missing</div>';
  const normCert = _normFastCert(cert);
  cert = { ...normCert, id: _esc(normCert.id, 'FST-UNRECORDED'), customerName: _esc(normCert.customerName, 'Subscriber'), route: _esc(normCert.route, 'Route'), technicianName: _esc(normCert.technicianName, 'Technician'), connectorModelName: _esc(normCert.connectorModelName, ''), polishTypeName: _esc(normCert.polishTypeName, '') };
  const format = _norm(_isObj(options) ? _get(options, 'format') : '').trim().toLowerCase().replace(/[^a-z]/g, '') || 'a4';
  const a = cert.analysis;
  const m = a.model;
  const p = a.polish;
  const g = a.gel;
  const v = a.verdict;

  if (format === 'thermal') {
    return `
      <div class="thermal-receipt fast-connector-thermal" style="width:76mm; padding:3mm; font-family:monospace; font-size:11px; line-height:1.3; color:#000;">
        <div style="text-align:center; font-weight:bold; font-size:13px;">SHAHDARA FIBER NETWORKS</div>
        <div style="text-align:center; font-size:10px;">FIELD FAST CONNECTOR QA SLIP</div>
        <div style="text-align:center; margin:2mm 0; border-top:1px dashed #000; border-bottom:1px dashed #000; padding:1mm 0;">
          CERT: ${cert.id}<br>
          DATE: ${cert.createdAt.substring(0, 16).replace('T', ' ')} PKT
        </div>
        <div><strong>SUBSCRIBER:</strong> ${cert.customerName}</div>
        <div><strong>ROUTE:</strong> ${cert.route}</div>
        <div><strong>CONNECTOR:</strong> ${cert.connectorModelName}</div>
        <div><strong>POLISH:</strong> ${cert.polishTypeName}</div>
        <div><strong>TECH:</strong> ${cert.technicianName}</div>
        <div style="margin:2mm 0; border-top:1px dashed #000; padding-top:1mm;">
          <strong>METROLOGY READINGS:</strong><br>
          INSERTION LOSS: ${a.insertionLossDb.toFixed(3)} dB (Max 0.50)<br>
          RETURN LOSS: ${a.returnLossDb.toFixed(1)} dB (Min ${p.minReturnLossDb})<br>
          GEL STATUS: ${g.name}<br>
          TENSILE PROOF: ${a.tensileLoadN.toFixed(1)} N (Rated ${m.ratedTensileProofN}N)<br>
          FIBER SLIPPAGE: ${a.slippageMm.toFixed(2)} mm
        </div>
        <div style="border-top:1px dashed #000; margin:2mm 0; padding-top:1mm;">
          VERDICT: <strong>${v.code}</strong><br>
          ACTION: ${v.actionRequired}<br>
          URDU: ${v.recommendationUrdu}
        </div>
        <div style="text-align:center; margin-top:3mm; font-size:9px; border-top:1px dashed #000; padding-top:1mm;">
          Shahdara ISP Network Operations Center<br>
          IEC 61754-4 / Telcordia GR-326-CORE
        </div>
      </div>
    `;
  }

  // Formal A4 Certificate
  return `
    <div class="a4-cert-sheet fast-connector-a4" style="max-width:800px; margin:0 auto; padding:24px; font-family:system-ui, -apple-system, sans-serif; background:#fff; color:#1e293b; border:1px solid #e2e8f0; border-radius:8px;">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0f172a; padding-bottom:16px; margin-bottom:20px;">
        <div>
          <h2 style="margin:0; font-size:22px; color:#0f172a;">SHAHDARA FIBER OPTIC METROLOGY LABORATORY</h2>
          <div style="font-size:12px; color:#64748b; font-weight:600; text-transform:uppercase;">Field Fast Mechanical Connector &amp; Cam-Lock Tensile Retention Certificate</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:15px; font-weight:800; color:#0284c7;">${cert.id}</div>
          <div style="font-size:11px; color:#64748b;">Standards: IEC 61754-4 / Telcordia GR-326-CORE</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:20px; font-size:12.5px;">
        <div style="background:#f8fafc; padding:12px; border-radius:6px; border:1px solid #e2e8f0;">
          <h4 style="margin:0 0 8px 0; color:#334155; font-size:13px;">SUBSCRIBER &amp; CONNECTOR SPECIFICATIONS</h4>
          <div><strong>Subscriber:</strong> ${cert.customerName}</div>
          <div><strong>Drop Route / FAT:</strong> ${cert.route}</div>
          <div><strong>Connector Model:</strong> ${cert.connectorModelName}</div>
          <div><strong>Interface Polish:</strong> ${cert.polishTypeName}</div>
          <div><strong>Index Gel Condition:</strong> ${g.name}</div>
        </div>
        <div style="background:#f8fafc; padding:12px; border-radius:6px; border:1px solid #e2e8f0;">
          <h4 style="margin:0 0 8px 0; color:#334155; font-size:13px;">TESTING &amp; COMMISSIONING PARTICULARS</h4>
          <div><strong>Technician:</strong> ${cert.technicianName}</div>
          <div><strong>Date & Time:</strong> ${cert.createdAt.substring(0, 19).replace('T', ' ')} PKT</div>
          <div><strong>Quality Verdict:</strong> <span style="font-weight:800; color:${v.colorHex};">${v.label}</span></div>
          <div><strong>Field Directive:</strong> <span style="font-weight:700;">${v.actionRequired}</span></div>
        </div>
      </div>

      <!-- KPI Summary Ribbon -->
      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; margin-bottom:20px;">
        <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:6px; padding:10px; text-align:center;">
          <div style="font-size:10px; color:#1e40af; font-weight:700;">INSERTION LOSS</div>
          <div style="font-size:18px; font-weight:800; color:#1d4ed8;">${a.insertionLossDb.toFixed(3)} dB</div>
        </div>
        <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:6px; padding:10px; text-align:center;">
          <div style="font-size:10px; color:#166534; font-weight:700;">RETURN LOSS</div>
          <div style="font-size:18px; font-weight:800; color:#15803d;">${a.returnLossDb.toFixed(1)} dB</div>
        </div>
        <div style="background:#fefce8; border:1px solid #fef08a; border-radius:6px; padding:10px; text-align:center;">
          <div style="font-size:10px; color:#854d0e; font-weight:700;">TENSILE PROOF RETENTION</div>
          <div style="font-size:18px; font-weight:800; color:#a16207;">${a.tensileLoadN.toFixed(1)} N (${a.tensileRatio}%)</div>
        </div>
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:10px; text-align:center;">
          <div style="font-size:10px; color:#475569; font-weight:700;">CABLE SLIPPAGE</div>
          <div style="font-size:18px; font-weight:800; color:${a.slippageMm > 0.1 ? '#b91c1c' : '#334155'};">${a.slippageMm.toFixed(2)} mm</div>
        </div>
      </div>

      <!-- Vector Visualizer -->
      <div style="margin-bottom:20px;">
        ${renderFastConnectorQaSvg(a, { width: 750, height: 320 })}
      </div>

      <!-- Signatures -->
      <div style="display:flex; justify-content:space-between; margin-top:30px; padding-top:16px; border-top:1px solid #cbd5e1; font-size:11.5px;">
        <div style="text-align:center; width:200px;">
          <div style="border-bottom:1px solid #94a3b8; height:32px;"></div>
          <div style="margin-top:4px; font-weight:700;">Field Lineman / Splicer</div>
          <div style="color:#64748b;">${cert.technicianName}</div>
        </div>
        <div style="text-align:center; width:200px;">
          <div style="border-bottom:1px solid #94a3b8; height:32px;"></div>
          <div style="margin-top:4px; font-weight:700;">Outside Plant Metrology Officer</div>
          <div style="color:#64748b;">Shahdara QA Department</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Formats bilingual WhatsApp notification
 */
export function formatFastConnectorCertWhatsApp(cert) {
  if (!_isObj(cert) || !_isObj(_get(cert, 'analysis'))) return '';
  const c = _normFastCert(cert);
  const a = c.analysis;
  const v = a.verdict;
  return `🔌 *SHAHDARA FIBER NETWORKS — FIELD FAST CONNECTOR QA CERTIFICATE*\n` +
    `📋 *Certificate ID:* ${_str(c.id, 'FST-UNRECORDED')}\n` +
    `👤 *Subscriber:* ${_str(c.customerName, 'Subscriber')}\n` +
    `📍 *Route / FAT:* ${_str(c.route, 'Route')}\n` +
    `🔧 *Model:* ${c.connectorModelName} (${c.polishTypeName})\n` +
    `👷 *Technician:* ${_str(c.technicianName, 'Technician')}\n` +
    `--------------------------------------\n` +
    `📉 *Insertion Loss:* ${a.insertionLossDb.toFixed(3)} dB (Max 0.50 dB)\n` +
    `📈 *Return Loss:* ${a.returnLossDb.toFixed(1)} dB (Target ≥ ${a.polish.minReturnLossDb} dB)\n` +
    `🧪 *Index Gel:* ${a.gel.name}\n` +
    `💪 *Tensile Retention:* ${a.tensileLoadN.toFixed(1)} N (Slip: ${a.slippageMm.toFixed(2)} mm)\n` +
    `--------------------------------------\n` +
    `🏁 *Verdict:* ${v.code}\n` +
    `📢 *Directive:* ${v.actionRequired}\n` +
    `🇵🇰 *Urdu:* ${v.recommendationUrdu}\n` +
    `🌐 *Accreditation:* IEC 61754-4 / Telcordia GR-326-CORE`;
}

/**
 * Generates RFC-4180 CSV export with UTF-8 BOM
 */
export function generateFastConnectorCertsCsv(certs = []) {
  const records = _clean(certs, 'id');
  const header = ['CertificateID','CreatedAt','Subscriber','Route','ConnectorModel','PolishType','GelCondition','InsertionLossDb','ReturnLossDb','TensileLoadN','SlippageMm','Technician','VerdictCode','ActionRequired'];
  const rows = records.map(c0 => {
    const c = _normFastCert(c0);
    const a = _isObj(c.analysis) ? c.analysis : null;
    const code = a ? a.verdict.code : c.status;
    return [
      _csv(c.id), _csv(c.createdAt), _csv(c.customerName), _csv(c.route),
      _csv(c.connectorModelName), _csv(c.polishTypeName), _csv(c.gelConditionName),
      a ? a.insertionLossDb.toFixed(3) : '', a ? a.returnLossDb.toFixed(1) : '',
      a ? a.tensileLoadN.toFixed(1) : '', a ? a.slippageMm.toFixed(2) : '',
      _csv(c.technicianName), _csv(code),
      _csv(FAST_CONNECTOR_VERDICTS[code] ? FAST_CONNECTOR_VERDICTS[code].actionRequired : '')
    ].join(',');
  });
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

/**
 * UI Controller wiring modal dialog
 */
export function setupFastConnectorQaModal(options = {}) {
  const modal = document.getElementById('fastConnectorQaModal');
  if (!modal) return;

  const presetSelect = document.getElementById('fastConnectorPresetSelect');
  const custInput = document.getElementById('fastConnectorCustInput');
  const routeInput = document.getElementById('fastConnectorRouteInput');
  const modelSelect = document.getElementById('fastConnectorModelSelect');
  const polishSelect = document.getElementById('fastConnectorPolishSelect');
  const gelSelect = document.getElementById('fastConnectorGelSelect');
  const gapInput = document.getElementById('fastConnectorGapInput');
  const angInput = document.getElementById('fastConnectorAngInput');
  const tensileInput = document.getElementById('fastConnectorTensileInput');
  const slipInput = document.getElementById('fastConnectorSlipInput');
  const techInput = document.getElementById('fastConnectorTechInput');
  const notesInput = document.getElementById('fastConnectorNotesInput');

  const svgContainer = document.getElementById('fastConnectorSvgContainer');
  const summaryBox = document.getElementById('fastConnectorSummaryBox');
  const saveBtn = document.getElementById('fastConnectorSaveBtn');
  const historyTbody = document.getElementById('fastConnectorHistoryTbody');
  const printA4Btn = document.getElementById('fastConnectorPrintA4Btn');
  const printThermalBtn = document.getElementById('fastConnectorPrintThermalBtn');
  const whatsappBtn = document.getElementById('fastConnectorWhatsAppBtn');
  const csvBtn = document.getElementById('fastConnectorCsvBtn');
  const closeBtn = document.getElementById('fastConnectorCloseBtn');
  const searchInput = document.getElementById('fastConnectorSearchInput');
  const statusFilter = document.getElementById('fastConnectorStatusFilter');

  let currentAnalysis = null;
  let activeCert = null;

  function recalculate() {
    const params = {
      connectorModelId: modelSelect ? modelSelect.value : 'HUAWEI_FAST_SC',
      polishTypeId: polishSelect ? polishSelect.value : 'SC_APC',
      gelConditionId: gelSelect ? gelSelect.value : 'PRISTINE_FRESH',
      fiberGapUm: gapInput ? parseFloat(gapInput.value) || 1.0 : 1.0,
      angularMismatchDeg: angInput ? parseFloat(angInput.value) || 0.4 : 0.4,
      tensileLoadN: tensileInput ? parseFloat(tensileInput.value) || 45.0 : 45.0,
      slippageMm: slipInput ? parseFloat(slipInput.value) || 0.0 : 0.0
    };

    currentAnalysis = evaluateFastConnectorQa(params);

    if (svgContainer) {
      svgContainer.innerHTML = renderFastConnectorQaSvg(currentAnalysis, { width: 720, height: 320 });
    }

    if (summaryBox) {
      const v = currentAnalysis.verdict;
      summaryBox.innerHTML = `
        <div class="kpi-mini-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px;">
          <div class="kpi-mini-item">
            <span class="kpi-mini-label">Insertion Loss</span>
            <span class="kpi-mini-value" style="color:${currentAnalysis.insertionLossDb <= 0.35 ? '#10b981' : '#ef4444'};">${currentAnalysis.insertionLossDb.toFixed(3)} dB</span>
          </div>
          <div class="kpi-mini-item">
            <span class="kpi-mini-label">Return Loss</span>
            <span class="kpi-mini-value" style="color:#0284c7;">${currentAnalysis.returnLossDb.toFixed(1)} dB</span>
          </div>
          <div class="kpi-mini-item">
            <span class="kpi-mini-label">Tensile Pull</span>
            <span class="kpi-mini-value" style="color:#f59e0b;">${currentAnalysis.tensileLoadN.toFixed(1)} N</span>
          </div>
          <div class="kpi-mini-item">
            <span class="kpi-mini-label">Slippage</span>
            <span class="kpi-mini-value" style="color:${currentAnalysis.slippageMm > 0.1 ? '#ef4444' : '#10b981'};">${currentAnalysis.slippageMm.toFixed(2)} mm</span>
          </div>
          <div class="kpi-mini-item">
            <span class="kpi-mini-label">Verdict</span>
            <span class="badge ${v.badgeClass}">${v.code}</span>
          </div>
        </div>
      `;
    }
  }

  function applyPreset(presetId) {
    const p = SHAH_FAST_CONNECTOR_PRESETS[presetId];
    if (!p) return;

    if (custInput) custInput.value = p.customerName;
    if (routeInput) routeInput.value = p.route;
    if (modelSelect) modelSelect.value = p.connectorModelId;
    if (polishSelect) polishSelect.value = p.polishTypeId;
    if (gelSelect) gelSelect.value = p.gelConditionId;
    if (gapInput) gapInput.value = p.fiberGapUm;
    if (angInput) angInput.value = p.angularMismatchDeg;
    if (tensileInput) tensileInput.value = p.tensileLoadN;
    if (slipInput) slipInput.value = p.slippageMm;
    if (techInput) techInput.value = p.technicianName;
    if (notesInput) notesInput.value = p.notes;

    recalculate();
  }

  function renderHistory() {
    if (!historyTbody) return;
    const certs = getSavedFastConnectorCerts(options.state);
    const filter = {
      status: statusFilter ? statusFilter.value : '',
      searchQuery: searchInput ? searchInput.value : ''
    };

    let displayCerts = certs;
    if (filter.status) displayCerts = displayCerts.filter(c => c.status === filter.status);
    if (filter.searchQuery) {
      const q = filter.searchQuery.toLowerCase();
      displayCerts = displayCerts.filter(c => 
        c.id.toLowerCase().includes(q) || 
        c.customerName.toLowerCase().includes(q) || 
        c.route.toLowerCase().includes(q) ||
        c.technicianName.toLowerCase().includes(q)
      );
    }

    if (displayCerts.length === 0) {
      historyTbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:12px;">No Fast Connector QA certificates recorded yet.</td></tr>';
      return;
    }

    historyTbody.innerHTML = displayCerts.map(c => `
      <tr>
        <td style="font-weight:bold; font-family:monospace;">${c.id}</td>
        <td>${c.customerName}</td>
        <td>${c.route}</td>
        <td style="text-align:right;">${c.analysis ? c.analysis.insertionLossDb.toFixed(3) : '-'} dB</td>
        <td style="text-align:center;"><span class="badge ${c.analysis && c.analysis.verdict ? c.analysis.verdict.badgeClass : 'badge-neutral'}">${c.status}</span></td>
        <td style="text-align:center;">
          <button class="btn btn-sm btn-ghost view-fast-btn" data-cert-id="${c.id}" title="Load & View">🔍</button>
        </td>
      </tr>
    `).join('');

    // Wire view buttons
    historyTbody.querySelectorAll('.view-fast-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cert-id');
        const found = certs.find(x => x.id === id);
        if (found) {
          activeCert = found;
          if (custInput) custInput.value = found.customerName;
          if (routeInput) routeInput.value = found.route;
          if (techInput) techInput.value = found.technicianName;
          if (modelSelect) modelSelect.value = found.connectorModelId;
          if (polishSelect) polishSelect.value = found.polishTypeId;
          if (gelSelect) gelSelect.value = found.gelConditionId;
          if (notesInput) notesInput.value = found.notes || '';
          currentAnalysis = found.analysis;
          if (svgContainer) svgContainer.innerHTML = renderFastConnectorQaSvg(currentAnalysis);
        }
      });
    });
  }

  // Bind input listeners
  [modelSelect, polishSelect, gelSelect, gapInput, angInput, tensileInput, slipInput].forEach(el => {
    if (el) el.addEventListener('input', recalculate);
  });

  if (presetSelect) {
    presetSelect.addEventListener('change', (e) => applyPreset(e.target.value));
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      try {
        const record = buildFastConnectorRecord({
          customerName: custInput ? custInput.value : 'Subscriber',
          route: routeInput ? routeInput.value : 'Begum Kot Drop',
          connectorModelId: modelSelect ? modelSelect.value : 'HUAWEI_FAST_SC',
          polishTypeId: polishSelect ? polishSelect.value : 'SC_APC',
          gelConditionId: gelSelect ? gelSelect.value : 'PRISTINE_FRESH',
          fiberGapUm: gapInput ? parseFloat(gapInput.value) || 1.0 : 1.0,
          angularMismatchDeg: angInput ? parseFloat(angInput.value) || 0.4 : 0.4,
          tensileLoadN: tensileInput ? parseFloat(tensileInput.value) || 45.0 : 45.0,
          slippageMm: slipInput ? parseFloat(slipInput.value) || 0.0 : 0.0,
          technicianName: techInput ? techInput.value : 'Sample Technician',
          notes: notesInput ? notesInput.value : ''
        }, options.state);

        saveFastConnectorCert(record, options.state);
        activeCert = record;
        renderHistory();
        alert('Fast Connector QA Certificate ' + record.id + ' successfully recorded!');
      } catch (err) {
        alert('Save Error: ' + err.message);
      }
    });
  }

  if (printA4Btn) {
    printA4Btn.addEventListener('click', () => {
      const cert = activeCert || (currentAnalysis ? {
        id: 'FST-PREVIEW',
        createdAt: new Date().toISOString(),
        customerName: custInput ? custInput.value : 'Subscriber',
        route: routeInput ? routeInput.value : 'Field Drop',
        connectorModelName: modelSelect ? modelSelect.options[modelSelect.selectedIndex].text : 'Fast SC',
        polishTypeName: polishSelect ? polishSelect.options[polishSelect.selectedIndex].text : 'SC/APC',
        technicianName: techInput ? techInput.value : 'Technician',
        analysis: currentAnalysis
      } : null);

      if (!cert) return alert('No analysis data to print.');
      const html = generateFastConnectorCertHtml(cert, { format: 'a4' });
      const w = window.open('', '_blank');
      if (w) {
        w.document.write('<!DOCTYPE html><html><head><title>' + cert.id + '</title></head><body>' + html + '</body></html>');
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 250);
      }
    });
  }

  if (printThermalBtn) {
    printThermalBtn.addEventListener('click', () => {
      const cert = activeCert || (currentAnalysis ? {
        id: 'FST-PREVIEW',
        createdAt: new Date().toISOString(),
        customerName: custInput ? custInput.value : 'Subscriber',
        route: routeInput ? routeInput.value : 'Field Drop',
        connectorModelName: modelSelect ? modelSelect.options[modelSelect.selectedIndex].text : 'Fast SC',
        polishTypeName: polishSelect ? polishSelect.options[polishSelect.selectedIndex].text : 'SC/APC',
        technicianName: techInput ? techInput.value : 'Technician',
        analysis: currentAnalysis
      } : null);

      if (!cert) return alert('No analysis data.');
      const html = generateFastConnectorCertHtml(cert, { format: 'thermal' });
      const w = window.open('', '_blank', 'width=350,height=600');
      if (w) {
        w.document.write('<!DOCTYPE html><html><head><title>Thermal Slip</title></head><body>' + html + '</body></html>');
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 250);
      }
    });
  }

  if (whatsappBtn) {
    whatsappBtn.addEventListener('click', () => {
      const cert = activeCert || (currentAnalysis ? {
        id: 'FST-PREVIEW',
        createdAt: new Date().toISOString(),
        customerName: custInput ? custInput.value : 'Subscriber',
        route: routeInput ? routeInput.value : 'Field Drop',
        connectorModelName: modelSelect ? modelSelect.options[modelSelect.selectedIndex].text : 'Fast SC',
        polishTypeName: polishSelect ? polishSelect.options[polishSelect.selectedIndex].text : 'SC/APC',
        technicianName: techInput ? techInput.value : 'Technician',
        analysis: currentAnalysis
      } : null);

      if (!cert) return alert('No analysis data.');
      const text = formatFastConnectorCertWhatsApp(cert);
      if (navigator && navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          alert('WhatsApp Fast Connector QA Notice copied to clipboard!\n\n' + text);
        }).catch(() => {
          prompt('Copy WhatsApp text:', text);
        });
      } else {
        prompt('Copy WhatsApp text:', text);
      }
    });
  }

  if (csvBtn) {
    csvBtn.addEventListener('click', () => {
      const certs = getSavedFastConnectorCerts(options.state);
      if (certs.length === 0) return alert('No saved certificates to export.');
      const csv = generateFastConnectorCertsCsv(certs);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Shahdara_Fast_Connector_QA_${new Date().toISOString().substring(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  if (searchInput) searchInput.addEventListener('input', renderHistory);
  if (statusFilter) statusFilter.addEventListener('change', renderHistory);
  if (closeBtn) closeBtn.addEventListener('click', () => modal.close());

  // Initialize
  applyPreset('PRESET_BEGUM_KOT_DROP');
  renderHistory();
}
