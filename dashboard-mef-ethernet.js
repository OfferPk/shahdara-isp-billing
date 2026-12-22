import { formatPKR } from './core.js';
// Strict input guards: bool/array/object/hex/scientific/Infinity/NaN kabhi
// valid reading nahi; Urdu/Arabic/fullwidth digit, fullwidth harf/nuqta aur
// tatweel canonical fold hotay hain. Canonical milan exact pehle, mubham
// reject; zakheera shuda shape rewrite nahi hoti. Absurd qadar display par
// clamp, magar verdict invalid rehta hai. Compound placeholder reject, akela
// a/n aur khalis Urdu naam kabhi placeholder nahi. Getter wala record akela
// girta hai, metric invalid kabhi healthy nahi banta.
const _foldFw=v=>String(v).replace(/[\uFF01-\uFF5E]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
const _foldDigits=v=>_foldFw(v).replace(/[\u06F0-\u06F9\u0660-\u0669]/g,ch=>{const c=ch.codePointAt(0);return String(c>=0x06F0?c-0x06F0:c-0x0660);}).replace(/\u066B/g,'.').replace(/\u066C/g,',').replace(/\u2212/g,'-');
const _strictNum=v=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim();return /^-?\d+(\.\d+)?$/.test(s)?Number(s):null};
const _strictMoney=v=>{if(typeof v==='number')return Number.isFinite(v)&&v>=0?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim().replace(/,/g,'');return /^\d+(\.\d{1,2})?$/.test(s)?Number(s):null};
const _canon=v=>{if(typeof v!=='string'&&typeof v!=='number')return '';return _foldDigits(String(v)).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640\uFEFF]/g,'').replace(/\u064A/g,'\u06CC').replace(/\u0643/g,'\u06A9').trim().replace(/\s+/g,' ').toLowerCase();};
const _canonWord=v=>_canon(v).replace(/[.!]+$/,'').trim();
const _flagState=v=>{if(typeof v==='boolean')return v;if(v===1)return true;if(v===0)return false;if(typeof v!=='string')return null;const s=_canonWord(v);if(s.includes('/'))return null;if(['true','yes','1','on','enabled'].includes(s))return true;if(['false','no','0','off','disabled',''].includes(s))return false;return null;};
const _flagOrNull=_flagState;
const _flag=v=>_flagState(v)===true;
const _clean=v=>_canon(v);
const _isPlaceholder=v=>{if(typeof v!=='string'&&typeof v!=='number')return true;const s=_canonWord(v);if(s==='a'||s==='n')return false;if(/[\u0600-\u06FF]/.test(String(v)))return false;if(!s)return true;const set=new Set(['n/a','na','n.a','unknown','none','null','undefined','tbd','not available','no area','-','--']);if(set.has(s))return true;const parts=s.split(/\s*(?:\/|,|;|\|)\s*/).filter(Boolean);return parts.length>1&&parts.every(p=>set.has(p)||p==='n'||p==='a');};
const _area=v=>_isPlaceholder(v)?'':_canon(v);
const _plainObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const _obj=v=>_plainObj(v)?v:{};
const _safeGet=(o,k,fb)=>{try{if(!_plainObj(o)&&!Array.isArray(o))return fb;const v=o[k];return v===undefined?fb:v;}catch{return fb;}};
const _getterFailed=(o,k)=>{try{void o[k];return false;}catch{return true;}};
const _spreadBad=o=>{if(!_plainObj(o))return false;try{void {...o};return false;}catch{return true;}};
const _idKey=c=>{const id=_safeGet(c,'id',undefined);return _isPlaceholder(id)?null:_canon(id);};
const _safeText=(v,fb='')=>{if(typeof v!=='string'&&typeof v!=='number')return fb;const s=String(v).replace(/[\r\n]+/g,' ').trim();return s||fb;};
const _esc=v=>_safeText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const _fin=(v,f=0)=>{const n=_strictNum(v);return n===null?f:n};
const _clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const _csvCell=(v,force=false)=>{let s=_safeText(v);if(/^[=+\-@\t]/.test(s.trimStart())&&!/^-\d+(\.\d+)?$/.test(s.trim()))s="'"+s;return (force||/[",]/.test(s))?'"'+s.replace(/"/g,'""')+'"':s};
const _own=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
const _cleanAreas=list=>{if(!Array.isArray(list))return [];const seen=new Set();const out=[];for(const a of list){const t=_safeText(a);if(!t||_isPlaceholder(t))continue;const k=_canon(t);if(seen.has(k))continue;seen.add(k);out.push(t);}return out;};
const _areaKeyOf=cust=>{if(_getterFailed(cust,'area'))return '';const area=_safeGet(cust,'area',undefined);if(!_isPlaceholder(area))return _canon(area);const mohalla=_safeGet(cust,'mohalla',undefined);if(!_isPlaceholder(mohalla))return _canon(mohalla);return '';};
const _archivedState=cust=>{if(_getterFailed(cust,'archived')||_getterFailed(cust,'isArchived'))return null;let raw=_safeGet(cust,'archived',undefined);if(raw===undefined||raw===null)raw=_safeGet(cust,'isArchived',undefined);if(raw===undefined||raw===null)return false;return _flagState(raw);};
const _matchById=(list,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const exact=list.find(x=>x.id===v);if(exact)return exact;const key=_canonWord(v);if(!key||key.includes('/'))return null;const hits=list.filter(x=>_canonWord(x.id)===key);return hits.length===1?hits[0]:null;};
const _matchValue=(list,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const exact=list.find(x=>x===v);if(exact!==undefined)return exact;const key=_canonWord(v);if(!key||key.includes('/'))return null;const hits=list.filter(x=>_canonWord(x)===key);return hits.length===1?hits[0]:null;};
const _matchKey=(obj,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;if(_own(obj,v))return v;const key=_canonWord(v);if(!key||key.includes('/'))return null;const hits=Object.keys(obj).filter(k=>_canonWord(k)===key);return hits.length===1?hits[0]:null;};
const _bound=(v,min,max,fb)=>{if(v===undefined)return{value:fb,invalid:false};const n=_strictNum(v);if(n===null)return{value:fb,invalid:true};if(n<min)return{value:min,invalid:true};if(n>max)return{value:max,invalid:true};return{value:n,invalid:false};};
const _moneyVal=v=>{const n=_strictMoney(v);return(n===null||n>1000000)?null:n;};

/**
 * Carrier Ethernet E-Line / E-LAN (MEF 6.2 / MEF 10.3 / MEF 23.1 Class of Service)
 * Bandwidth Profile & Color-Aware Dual-Rate Token Bucket (CIR/EIR/CBS/EBS - RFC 2698 / RFC 4115) Matrix
 * Area: agent1 (shahdara-dashboard) - KPIs, Charts, SLA Diagnostics & Carrier Telemetry
 */

export const MEF_ETHERNET_CONSTANTS = {
  DEFAULT_SERVICE_ID: 'mef-eline-nbp-bank-101',
  DEFAULT_OFFERED_RATE_MBPS: 100,
  DEFAULT_COUPLING_FLAG: false,
  DEFAULT_COLOR_AWARE: true,

  FLR_LIMIT_GREEN_PCT: 0.001,
  FLR_LIMIT_YELLOW_PCT: 1.000,
  MAX_ONE_WAY_DELAY_MS: 5.0,
  MAX_FRAME_JITTER_MS: 1.5,

  STATUS: {
    OPTIMAL: 'Optimal',
    CONGESTED: 'Congested',
    DEGRADED: 'Degraded',
    CRITICAL: 'Critical'
  }
};

export const SHAHDARA_MEF_SERVICES = [
  {
    id: 'mef-eline-nbp-bank-101',
    name: 'NBP National Bank Shahdara Branch E-Line EVPL',
    serviceType: 'E-Line (EVPL Point-to-Point)',
    primaryArea: 'Shahdara Town',
    secondaryAreas: ['Ravi Siphon', 'Begum Kot'],
    cirMbps: 100,
    eirMbps: 20,
    cbsKbytes: 64,
    ebsKbytes: 32,
    baselineOfferedMbps: 95,
    cosProfile: 'High (CoS 1 - Core Banking/VoIP)',
    frameDelayMs: 3.2,
    frameJitterMs: 0.8,
    availabilitySlaPct: 99.99
  },
  {
    id: 'mef-elan-commercial-202',
    name: 'Shahdara Commercial Plaza Multi-Tenant E-LAN',
    serviceType: 'E-LAN (Multipoint-to-Multipoint)',
    primaryArea: 'Jia Musa',
    secondaryAreas: ['Shahdara Town', 'Vandala Road'],
    cirMbps: 500,
    eirMbps: 150,
    cbsKbytes: 256,
    ebsKbytes: 128,
    baselineOfferedMbps: 480,
    cosProfile: 'Medium (CoS 2 - Corporate Data/ERP)',
    frameDelayMs: 6.5,
    frameJitterMs: 1.8,
    availabilitySlaPct: 99.95
  },
  {
    id: 'mef-etree-hospital-303',
    name: 'Shahdara District Hospital Telemedicine E-Tree',
    serviceType: 'E-Tree (Rooted Multipoint)',
    primaryArea: 'Begum Kot',
    secondaryAreas: ['Baradari', 'Rachna Town'],
    cirMbps: 200,
    eirMbps: 50,
    cbsKbytes: 128,
    ebsKbytes: 64,
    baselineOfferedMbps: 185,
    cosProfile: 'High (CoS 1 - Critical PACS Imaging/Video)',
    frameDelayMs: 4.1,
    frameJitterMs: 0.9,
    availabilitySlaPct: 99.99
  },
  {
    id: 'mef-eline-cellular-404',
    name: 'Cellular 4G/5G Macro Tower Front-Haul EPL',
    serviceType: 'E-Line (EPL Dedicated Port)',
    primaryArea: 'Baradari',
    secondaryAreas: ['Kala Khatai Road', 'Kot Abdul Malik'],
    cirMbps: 1000,
    eirMbps: 250,
    cbsKbytes: 512,
    ebsKbytes: 256,
    baselineOfferedMbps: 850,
    cosProfile: 'High (CoS 1 - eCPRI/CPRI Ultra-Low Latency)',
    frameDelayMs: 2.1,
    frameJitterMs: 0.4,
    availabilitySlaPct: 99.999
  },
  {
    id: 'mef-eline-retail-burst-505',
    name: 'Kala Khatai Commercial Strip B2B Burst',
    serviceType: 'E-Line (EVPL Best Effort)',
    primaryArea: 'Kala Khatai Road',
    secondaryAreas: ['Shahdara Town'],
    cirMbps: 50,
    eirMbps: 10,
    cbsKbytes: 32,
    ebsKbytes: 16,
    baselineOfferedMbps: 75,
    cosProfile: 'Low (CoS 3 - General Internet)',
    frameDelayMs: 12.0,
    frameJitterMs: 3.5,
    availabilitySlaPct: 99.50
  }
];

/**
 * Calculates RFC 2698 / RFC 4115 two-rate three-color token bucket conditioning dynamics.
 */
export function calculateMefEthernetDynamics(params = {}) {
  const opts = _plainObj(params) ? params : {};
  let invalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  if (_flagState(og('invalidEvidence', false)) === true) invalid = true;
  const serviceRaw = og('serviceId', undefined);
  const foundService = serviceRaw === undefined
    ? SHAHDARA_MEF_SERVICES[0] : _matchById(SHAHDARA_MEF_SERVICES, serviceRaw);
  if (!foundService) invalid = true;
  const service = foundService || SHAHDARA_MEF_SERVICES[0];
  const serviceId = foundService ? foundService.id : _safeText(serviceRaw, MEF_ETHERNET_CONSTANTS.DEFAULT_SERVICE_ID);
  const numParam = (k, fallback, min, exclusiveMin = false) => {
    const v = og(k, undefined);
    if (v === undefined) return fallback;
    const n = _strictNum(v);
    if (n === null || (exclusiveMin ? n <= min : n < min)) { invalid = true; return fallback; }
    if (n > 100000) { invalid = true; return 100000; }
    return n;
  };
  const cirMbps = numParam('cirMbps', service.cirMbps, 0);
  const eirMbps = numParam('eirMbps', service.eirMbps, 0);
  const cbsKbytes = numParam('cbsKbytes', service.cbsKbytes, 0, true);
  const ebsKbytes = numParam('ebsKbytes', service.ebsKbytes, 0, true);
  const offeredMbps = numParam('offeredMbps', service.baselineOfferedMbps, 0);
  const flagParam = (k, fallback, failValue) => {
    const v = og(k, undefined);
    if (v === undefined) return fallback;
    const f = _flagState(v);
    if (f === null) { invalid = true; return failValue; }
    return f;
  };
  const couplingFlag = flagParam('couplingFlag', false, false);
  const colorAware = flagParam('colorAware', true, true);
  const unusedCirMbps = Math.max(0, cirMbps - offeredMbps);
  const effectiveEirMbps = couplingFlag ? eirMbps + unusedCirMbps : eirMbps;
  const greenMbps = Math.min(offeredMbps, cirMbps);
  const remainingOffered = Math.max(0, offeredMbps - greenMbps);
  const yellowMbps = Math.min(remainingOffered, effectiveEirMbps);
  const redDropMbps = Math.max(0, remainingOffered - yellowMbps);
  const totalForwardedMbps = greenMbps + yellowMbps;
  const dropPct = offeredMbps > 0 ? Number(((redDropMbps / offeredMbps) * 100).toFixed(2)) : 0;
  const greenPct = offeredMbps > 0 ? Number(((greenMbps / offeredMbps) * 100).toFixed(1)) : 0;
  const yellowPct = offeredMbps > 0 ? Number(((yellowMbps / offeredMbps) * 100).toFixed(1)) : 0;
  const redPct = offeredMbps > 0 ? Number(((redDropMbps / offeredMbps) * 100).toFixed(1)) : 0;
  const cbsFillPct = cirMbps > 0 ? Math.max(0, Math.min(100, Number(((1 - (greenMbps / cirMbps)) * 100).toFixed(1)))) : 0;
  const ebsFillPct = effectiveEirMbps > 0 ? Math.max(0, Math.min(100, Number(((1 - (yellowMbps / effectiveEirMbps)) * 100).toFixed(1)))) : 0;
  const queueCongestionFactor = Math.pow(offeredMbps / Math.max(1, cirMbps + eirMbps), 2);
  const frameDelayMs = Math.min(1000, Number((service.frameDelayMs * (1 + queueCongestionFactor * 0.4)).toFixed(2)));
  const frameJitterMs = Math.min(1000, Number((service.frameJitterMs * (1 + queueCongestionFactor * 0.5)).toFixed(2)));
  const flrPct = Number(dropPct.toFixed(3));
  let status = MEF_ETHERNET_CONSTANTS.STATUS.OPTIMAL;
  let slaVerdict = 'SLA_COMPLIANT';
  let badgeColor = '#10b981';
  if (redDropMbps > 0) {
    if (dropPct > 20) {
      status = MEF_ETHERNET_CONSTANTS.STATUS.CRITICAL;
      slaVerdict = 'SLA_VIOLATION_RED_DROPS'; badgeColor = '#ef4444';
    } else {
      status = MEF_ETHERNET_CONSTANTS.STATUS.DEGRADED;
      slaVerdict = 'CONGESTED_BURST_DISCARD'; badgeColor = '#f59e0b';
    }
  } else if (yellowMbps > 0) {
    status = MEF_ETHERNET_CONSTANTS.STATUS.CONGESTED;
    slaVerdict = 'YELLOW_BEST_EFFORT_FORWARD'; badgeColor = '#facc15';
  } else {
    status = MEF_ETHERNET_CONSTANTS.STATUS.OPTIMAL;
    slaVerdict = 'SLA_COMPLIANT_CONFORMING'; badgeColor = '#10b981';
  }
  if (frameDelayMs > MEF_ETHERNET_CONSTANTS.MAX_ONE_WAY_DELAY_MS
      || frameJitterMs > MEF_ETHERNET_CONSTANTS.MAX_FRAME_JITTER_MS) {
    if (status === MEF_ETHERNET_CONSTANTS.STATUS.OPTIMAL || status === MEF_ETHERNET_CONSTANTS.STATUS.CONGESTED) {
      status = MEF_ETHERNET_CONSTANTS.STATUS.DEGRADED; badgeColor = '#f59e0b';
    }
    if (redDropMbps === 0 && yellowMbps === 0) slaVerdict = 'SLA_VIOLATION_DELAY_JITTER';
  }
  if (invalid) {
    status = MEF_ETHERNET_CONSTANTS.STATUS.CRITICAL;
    slaVerdict = 'SLA_VIOLATION_INVALID_EVIDENCE'; badgeColor = '#ef4444';
  }
  return {
    invalidEvidence: invalid, serviceId, serviceName: service.name,
    serviceType: service.serviceType, primaryArea: service.primaryArea,
    secondaryAreas: service.secondaryAreas, cosProfile: service.cosProfile,
    cirMbps, eirMbps, effectiveEirMbps, cbsKbytes, ebsKbytes, offeredMbps,
    couplingFlag, colorAware, greenMbps, yellowMbps, redDropMbps,
    totalForwardedMbps, dropPct, greenPct, yellowPct, redPct,
    cbsFillPct, ebsFillPct, frameDelayMs, frameJitterMs, flrPct,
    availabilitySlaPct: service.availabilitySlaPct, status, slaVerdict, badgeColor
  };
}

/**
 * Correlates MEF services with active customer base and financial revenue at risk.
 */
export function calculateMefEthernetMetrics(state = {}, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let optInvalid = _spreadBad(opts);
  const dynParams = {};
  for (const k of ['serviceId', 'cirMbps', 'eirMbps', 'cbsKbytes', 'ebsKbytes', 'offeredMbps', 'couplingFlag', 'colorAware']) {
    try {
      const v = opts[k]; if (v !== undefined) dynParams[k] = v;
    } catch { optInvalid = true; }
  }
  if (optInvalid) dynParams.invalidEvidence = true;
  const dynamics = calculateMefEthernetDynamics(dynParams);
  const customers = _plainObj(state) && Array.isArray(_safeGet(state, 'customers', []))
    ? _safeGet(state, 'customers', []) : [];
  const areas = new Set([_area(dynamics.primaryArea),
    ..._cleanAreas(dynamics.secondaryAreas).map(a => _area(a))].filter(Boolean));
  const seen = new Set();
  const linkedCustomers = [];
  for (const c of customers) {
    if (!_plainObj(c)) continue;
    if (_getterFailed(c, 'id') || _getterFailed(c, 'archived') || _getterFailed(c, 'isArchived')
      || _getterFailed(c, 'area') || _getterFailed(c, 'mohalla')
      || _getterFailed(c, 'packagePrice') || _getterFailed(c, 'balance')) continue;
    if (_archivedState(c) !== false) continue;
    const key = _idKey(c);
    if (key) { if (seen.has(key)) continue; seen.add(key); }
    const a = _areaKeyOf(c);
    if (a !== '' && areas.has(a)) linkedCustomers.push(c);
  }
  const totalDuesPkr = linkedCustomers.reduce((acc, c) => acc + (_moneyVal(_safeGet(c, 'balance', undefined)) || 0), 0);
  const monthlyRevenuePkr = linkedCustomers.reduce((acc, c) => acc + (_moneyVal(_safeGet(c, 'packagePrice', undefined)) || 0), 0);
  const revenueAtRiskPkr = Math.round(monthlyRevenuePkr * (dynamics.dropPct / 100));
  return { ...dynamics, linkedCustomerCount: linkedCustomers.length,
    monthlyRevenuePkr, totalDuesPkr, revenueAtRiskPkr };
}

/**
 * Pure-vector SVG visualizer rendering dual token buckets, ingress rate meter,
 * trTCM three-color bandwidth gauge, and telemetry HUD.
 */
const _mefSafe = metrics => {
  const m0 = _plainObj(metrics) && typeof _safeGet(metrics, 'serviceName', undefined) === 'string'
    ? metrics : calculateMefEthernetMetrics({});
  let invalid = _spreadBad(m0);
  const mg = (k, fb) => { try { const v = m0[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  if (_flagState(mg('invalidEvidence', false)) === true) invalid = true;
  const rate = k => { const b = _bound(mg(k, 0), 0, 100000, 0); if (b.invalid) invalid = true; return b.value; };
  const pct = k => { const b = _bound(mg(k, 0), 0, 100, 0); if (b.invalid) invalid = true; return b.value; };
  const delayB = _bound(mg('frameDelayMs', 0), 0, 1000, 0); if (delayB.invalid) invalid = true;
  const jitterB = _bound(mg('frameJitterMs', 0), 0, 1000, 0); if (jitterB.invalid) invalid = true;
  const countB = _bound(mg('linkedCustomerCount', 0), 0, 100000, 0); if (countB.invalid) invalid = true;
  const money = k => { const b = _bound(mg(k, 0), 0, 100000000, 0); if (b.invalid) invalid = true; return b.value; };
  const written = _matchValue(Object.values(MEF_ETHERNET_CONSTANTS.STATUS), mg('status', undefined));
  if (!written) invalid = true;
  const redDropMbps = rate('redDropMbps');
  const evidenceBad = invalid || redDropMbps > 0
    || delayB.value > MEF_ETHERNET_CONSTANTS.MAX_ONE_WAY_DELAY_MS
    || jitterB.value > MEF_ETHERNET_CONSTANTS.MAX_FRAME_JITTER_MS;
  let status = written || 'Critical';
  if (evidenceBad && (status === 'Optimal' || status === 'Congested')) {
    status = (invalid || redDropMbps > 0) ? 'Critical' : 'Degraded';
  }
  if (invalid) status = 'Critical';
  const verdictRaw = _safeText(mg('slaVerdict', ''), 'SLA_VIOLATION_INVALID_EVIDENCE');
  const slaVerdict = (status === 'Critical' && invalid)
    ? 'SLA_VIOLATION_INVALID_EVIDENCE'
    : (/^[A-Z0-9_]+$/.test(verdictRaw) ? verdictRaw : 'SLA_VIOLATION_INVALID_EVIDENCE');
  const couplingRaw = mg('couplingFlag', false);
  const colorRaw = mg('colorAware', true);
  const coupling = _flagState(couplingRaw); const color = _flagState(colorRaw);
  if (coupling === null || color === null) invalid = true;
  if (invalid && status !== 'Critical') status = 'Critical';
  return {
    serviceId: _safeText(mg('serviceId', ''), 'unknown'),
    serviceName: _safeText(mg('serviceName', ''), 'UNKNOWN MEF service'),
    serviceType: _safeText(mg('serviceType', ''), 'UNKNOWN'),
    primaryArea: _safeText(mg('primaryArea', ''), 'UNKNOWN'),
    secondaryAreas: _cleanAreas(mg('secondaryAreas', [])),
    cosProfile: _safeText(mg('cosProfile', ''), 'UNKNOWN'),
    cirMbps: rate('cirMbps'), eirMbps: rate('eirMbps'),
    effectiveEirMbps: rate('effectiveEirMbps'),
    cbsKbytes: rate('cbsKbytes'), ebsKbytes: rate('ebsKbytes'),
    offeredMbps: rate('offeredMbps'), greenMbps: rate('greenMbps'),
    yellowMbps: rate('yellowMbps'), redDropMbps,
    totalForwardedMbps: rate('totalForwardedMbps'),
    dropPct: pct('dropPct'), greenPct: pct('greenPct'),
    yellowPct: pct('yellowPct'), redPct: pct('redPct'),
    cbsFillPct: pct('cbsFillPct'), ebsFillPct: pct('ebsFillPct'),
    frameDelayMs: delayB.value, frameJitterMs: jitterB.value,
    flrPct: pct('flrPct'), availabilitySlaPct: pct('availabilitySlaPct'),
    couplingFlag: coupling === true, colorAware: color !== false && color !== null,
    status, slaVerdict: invalid ? 'SLA_VIOLATION_INVALID_EVIDENCE' : slaVerdict,
    badgeColor: status === 'Optimal' ? '#10b981' : status === 'Congested' ? '#facc15'
      : status === 'Degraded' ? '#f59e0b' : '#ef4444',
    linkedCustomerCount: countB.value, monthlyRevenuePkr: money('monthlyRevenuePkr'),
    totalDuesPkr: money('totalDuesPkr'), revenueAtRiskPkr: money('revenueAtRiskPkr'),
    invalidEvidence: invalid };
};
export function renderMefCarrierEthernetSvg(metrics, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let optInvalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { optInvalid = true; return fb; } };
  metrics = _mefSafe(metrics);
  if (optInvalid && metrics.status !== 'Critical') {
    metrics = { ...metrics, status: 'Critical', slaVerdict: 'SLA_VIOLATION_INVALID_EVIDENCE', badgeColor: '#ef4444' };
  }
  const isCompact = _flagState(og('compact', false)) === true;
  const width = _bound(og('width', isCompact ? 540 : 840), 280, 1400, isCompact ? 540 : 840).value;
  const height = _bound(og('height', isCompact ? 220 : 340), 160, 900, isCompact ? 220 : 340).value;
  const statusColor = metrics.badgeColor;

  if (isCompact) {
    return `
<svg class="mef-ethernet-svg mef-compact-svg dash-svg-block" viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Carrier Ethernet Bandwidth Profile Summary">
  <defs>
    <linearGradient id="mefCompactBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1329" />
      <stop offset="100%" stop-color="#1e293b" />
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="url(#mefCompactBg)" stroke="#334155" stroke-width="1.2" />

  <text x="16" y="24" fill="#f8fafc" font-size="12" font-weight="700" font-family="system-ui, sans-serif">CARRIER ETHERNET TRTCM BANDWIDTH PROFILE</text>
  <text x="16" y="38" fill="#94a3b8" font-size="10">${_esc(metrics.serviceName.slice(0, 42))}</text>

  <!-- 3-Color Bandwidth Distribution Bar -->
  <g transform="translate(16, 52)">
    <rect x="0" y="0" width="${width - 32}" height="20" rx="4" fill="#334155" />
    <rect x="0" y="0" width="${((width - 32) * metrics.greenPct) / 100}" height="20" rx="4" fill="#10b981" />
    <rect x="${((width - 32) * metrics.greenPct) / 100}" y="0" width="${((width - 32) * metrics.yellowPct) / 100}" height="20" fill="#f59e0b" />
    <rect x="${((width - 32) * (metrics.greenPct + metrics.yellowPct)) / 100}" y="0" width="${((width - 32) * metrics.redPct) / 100}" height="20" rx="4" fill="#ef4444" />
  </g>

  <!-- KPI Badges -->
  <g transform="translate(16, 90)">
    <text x="0" y="12" fill="#94a3b8" font-size="9" font-weight="600">OFFERED</text>
    <text x="0" y="28" fill="#f8fafc" font-size="13" font-weight="700">${metrics.offeredMbps} Mbps</text>

    <text x="90" y="12" fill="#10b981" font-size="9" font-weight="600">CIR (GREEN)</text>
    <text x="90" y="28" fill="#10b981" font-size="13" font-weight="700">${metrics.greenMbps} Mbps</text>

    <text x="190" y="12" fill="#f59e0b" font-size="9" font-weight="600">EIR (YELLOW)</text>
    <text x="190" y="28" fill="#f59e0b" font-size="13" font-weight="700">${metrics.yellowMbps} Mbps</text>

    <text x="290" y="12" fill="#ef4444" font-size="9" font-weight="600">DISCARD (RED)</text>
    <text x="290" y="28" fill="#ef4444" font-size="13" font-weight="700">${metrics.redDropMbps} Mbps</text>

    <text x="390" y="12" fill="#38bdf8" font-size="9" font-weight="600">LATENCY</text>
    <text x="390" y="28" fill="#38bdf8" font-size="13" font-weight="700">${metrics.frameDelayMs} ms</text>
  </g>

  <!-- Bottom Verdict Banner -->
  <rect x="16" y="165" width="${width - 32}" height="24" rx="4" fill="${statusColor}" fill-opacity="0.15" stroke="${statusColor}" stroke-width="1.2" />
  <text x="${width / 2}" y="181" text-anchor="middle" fill="${statusColor}" font-size="11" font-weight="700">
    MEF STATUS: ${metrics.status.toUpperCase()} (${metrics.slaVerdict.replace(/_/g, ' ')})
  </text>
</svg>
    `.trim();
  }

  // Full detailed visualizer with Dual Token Buckets and Meter Schematic
  const bucketWidth = 110;
  const bucketHeight = 130;
  const tcFillY = bucketHeight * (1 - metrics.cbsFillPct / 100);
  const teFillY = bucketHeight * (1 - metrics.ebsFillPct / 100);

  return `
<svg class="mef-ethernet-svg mef-full-svg dash-svg-block" viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="MEF 10.3 Carrier Ethernet Bandwidth Profile and Token Bucket Diagram">
  <defs>
    <linearGradient id="mefFullBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090f1f" />
      <stop offset="100%" stop-color="#1e293b" />
    </linearGradient>

    <!-- Green Token Fluid Gradient -->
    <linearGradient id="cirFluidGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#34d399" />
      <stop offset="100%" stop-color="#059669" />
    </linearGradient>

    <!-- Yellow Token Fluid Gradient -->
    <linearGradient id="eirFluidGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fbbf24" />
      <stop offset="100%" stop-color="#d97706" />
    </linearGradient>

    <filter id="mefGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <rect x="0" y="0" width="${width}" height="${height}" rx="10" fill="url(#mefFullBg)" stroke="#334155" stroke-width="1.5" />

  <!-- Left Header -->
  <text x="24" y="32" fill="#f8fafc" font-size="14" font-weight="700" font-family="system-ui, sans-serif">CARRIER ETHERNET DUAL-RATE TOKEN BUCKET (MEF 10.3 / RFC 4115)</text>
  <text x="24" y="48" fill="#94a3b8" font-size="11" font-family="system-ui, sans-serif">${_esc(metrics.serviceName)} • CoS: ${_esc(metrics.cosProfile)}</text>

  <!-- Section 1: Ingress Traffic Meter (Left) -->
  <g transform="translate(30, 80)">
    <rect x="0" y="0" width="130" height="150" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.2" />
    <text x="65" y="22" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="700">INGRESS UNI TRAFFIC</text>

    <!-- Speedometer / Ingress Rate Dial -->
    <circle cx="65" cy="80" r="42" fill="none" stroke="#334155" stroke-width="8" stroke-dasharray="198" stroke-dashoffset="66" />
    <circle cx="65" cy="80" r="42" fill="none" stroke="${statusColor}" stroke-width="8" stroke-dasharray="198" stroke-dashoffset="${Math.max(66, 198 - (metrics.offeredMbps / Math.max(1, metrics.cirMbps + metrics.eirMbps)) * 132)}" />

    <text x="65" y="78" text-anchor="middle" fill="#f8fafc" font-size="15" font-weight="800">${metrics.offeredMbps}</text>
    <text x="65" y="92" text-anchor="middle" fill="#94a3b8" font-size="10">Mbps</text>
    <text x="65" y="116" text-anchor="middle" fill="#cbd5e1" font-size="9">Offered Rate</text>
    <text x="65" y="138" text-anchor="middle" fill="${metrics.colorAware ? '#38bdf8' : '#94a3b8'}" font-size="9" font-weight="600">
      ${metrics.colorAware ? '● Color-Aware' : '○ Color-Blind'}
    </text>
  </g>

  <!-- Flow Arrow from Meter to Buckets -->
  <path d="M 170 155 L 205 155" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)" />

  <!-- Section 2: Committed Token Bucket Tc (Middle-Left) -->
  <g transform="translate(210, 80)">
    <text x="55" y="-10" text-anchor="middle" fill="#10b981" font-size="11" font-weight="700">COMMITTED BUCKET (Tc)</text>
    <rect x="0" y="0" width="${bucketWidth}" height="${bucketHeight}" rx="6" fill="#0f172a" stroke="#10b981" stroke-width="1.5" />
    <!-- Fluid Level -->
    <rect x="2" y="${tcFillY}" width="${bucketWidth - 4}" height="${bucketHeight - tcFillY - 2}" rx="4" fill="url(#cirFluidGrad)" opacity="0.85" />
    <text x="55" y="30" text-anchor="middle" fill="#f8fafc" font-size="12" font-weight="700">CIR: ${metrics.cirMbps}M</text>
    <text x="55" y="46" text-anchor="middle" fill="#cbd5e1" font-size="10">CBS: ${metrics.cbsKbytes} KB</text>
    <text x="55" y="${bucketHeight - 12}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">
      ${metrics.cbsFillPct}% Full
    </text>
    <text x="55" y="${bucketHeight + 20}" text-anchor="middle" fill="#10b981" font-size="11" font-weight="700">
      ${metrics.greenMbps} Mbps Green
    </text>
  </g>

  <!-- Coupling Spillway Tube (if CF = 1) -->
  <g transform="translate(325, 120)">
    <line x1="0" y1="20" x2="35" y2="20" stroke="${metrics.couplingFlag ? '#38bdf8' : '#475569'}" stroke-width="${metrics.couplingFlag ? '3' : '1.5'}" stroke-dasharray="${metrics.couplingFlag ? 'none' : '3,3'}" />
    <text x="18" y="12" text-anchor="middle" fill="${metrics.couplingFlag ? '#38bdf8' : '#64748b'}" font-size="8" font-weight="700">
      CF=${metrics.couplingFlag ? '1 (Coupled)' : '0'}
    </text>
  </g>

  <!-- Section 3: Excess Token Bucket Te (Middle-Right) -->
  <g transform="translate(365, 80)">
    <text x="55" y="-10" text-anchor="middle" fill="#f59e0b" font-size="11" font-weight="700">EXCESS BUCKET (Te)</text>
    <rect x="0" y="0" width="${bucketWidth}" height="${bucketHeight}" rx="6" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5" />
    <!-- Fluid Level -->
    <rect x="2" y="${teFillY}" width="${bucketWidth - 4}" height="${bucketHeight - teFillY - 2}" rx="4" fill="url(#eirFluidGrad)" opacity="0.85" />
    <text x="55" y="30" text-anchor="middle" fill="#f8fafc" font-size="12" font-weight="700">EIR: ${metrics.effectiveEirMbps}M</text>
    <text x="55" y="46" text-anchor="middle" fill="#cbd5e1" font-size="10">EBS: ${metrics.ebsKbytes} KB</text>
    <text x="55" y="${bucketHeight - 12}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">
      ${metrics.ebsFillPct}% Full
    </text>
    <text x="55" y="${bucketHeight + 20}" text-anchor="middle" fill="#f59e0b" font-size="11" font-weight="700">
      ${metrics.yellowMbps} Mbps Yellow
    </text>
  </g>

  <!-- Section 4: Right Telemetry HUD & SLA Cards -->
  <g transform="translate(500, 65)">
    <rect x="0" y="0" width="310" height="205" rx="8" fill="#0b1329" stroke="#334155" stroke-width="1.2" />
    <text x="14" y="22" fill="#f8fafc" font-size="11" font-weight="700">MEF 23.1 COS SLA PERFORMANCE</text>

    <!-- Grid of 4 Metric Boxes -->
    <g transform="translate(14, 34)">
      <!-- Box 1: Forwarded Throughput -->
      <rect x="0" y="0" width="135" height="42" rx="4" fill="#1e293b" />
      <text x="8" y="14" fill="#94a3b8" font-size="8" font-weight="700">FORWARDED TRAFFIC</text>
      <text x="8" y="32" fill="#10b981" font-size="13" font-weight="800">${metrics.totalForwardedMbps} Mbps</text>

      <!-- Box 2: Discard Rate -->
      <rect x="145" y="0" width="135" height="42" rx="4" fill="#1e293b" />
      <text x="153" y="14" fill="#94a3b8" font-size="8" font-weight="700">DISCARDED (RED)</text>
      <text x="153" y="32" fill="${metrics.redDropMbps > 0 ? '#ef4444' : '#10b981'}" font-size="13" font-weight="800">
        ${metrics.redDropMbps} Mbps (${metrics.dropPct}%)
      </text>

      <!-- Box 3: One-Way Frame Delay -->
      <rect x="0" y="48" width="135" height="42" rx="4" fill="#1e293b" />
      <text x="8" y="62" fill="#94a3b8" font-size="8" font-weight="700">FRAME DELAY (FD)</text>
      <text x="8" y="80" fill="#38bdf8" font-size="13" font-weight="800">${metrics.frameDelayMs} ms</text>

      <!-- Box 4: Frame Jitter -->
      <rect x="145" y="48" width="135" height="42" rx="4" fill="#1e293b" />
      <text x="153" y="62" fill="#94a3b8" font-size="8" font-weight="700">JITTER (FDV)</text>
      <text x="153" y="80" fill="#a855f7" font-size="13" font-weight="800">${metrics.frameJitterMs} ms</text>
    </g>

    <!-- 3-Color Traffic Distribution Bar -->
    <g transform="translate(14, 138)">
      <text x="0" y="-4" fill="#94a3b8" font-size="8" font-weight="700">TRAFFIC PROFILE ALLOCATION</text>
      <rect x="0" y="2" width="280" height="12" rx="3" fill="#334155" />
      <rect x="0" y="2" width="${(280 * metrics.greenPct) / 100}" height="12" rx="3" fill="#10b981" />
      <rect x="${(280 * metrics.greenPct) / 100}" y="2" width="${(280 * metrics.yellowPct) / 100}" height="12" fill="#f59e0b" />
      <rect x="${(280 * (metrics.greenPct + metrics.yellowPct)) / 100}" y="2" width="${(280 * metrics.redPct) / 100}" height="12" rx="3" fill="#ef4444" />
      <text x="0" y="26" fill="#10b981" font-size="8">Green ${metrics.greenPct}%</text>
      <text x="100" y="26" fill="#f59e0b" font-size="8">Yellow ${metrics.yellowPct}%</text>
      <text x="210" y="26" fill="#ef4444" font-size="8">Red ${metrics.redPct}%</text>
    </g>
  </g>

  <!-- Bottom Full-Width Status Banner -->
  <g transform="translate(30, 285)">
    <rect x="0" y="0" width="${width - 60}" height="32" rx="6" fill="${statusColor}" fill-opacity="0.18" stroke="${statusColor}" stroke-width="1.5" />
    <text x="${(width - 60) / 2}" y="20" text-anchor="middle" fill="${statusColor}" font-size="12" font-weight="800">
      MEF CARRIER VERDICT: ${metrics.status.toUpperCase()} — ${metrics.slaVerdict.replace(/_/g, ' ')} (Availability SLA: ${metrics.availabilitySlaPct}%)
    </text>
  </g>
</svg>
  `.trim();
}

/**
 * Generates structured text report suitable for clipboard sharing and NOC briefings.
 */
export function generateMefEthernetReport(metrics, options = {}) {
  metrics = _mefSafe(metrics);
  const dateRaw = _plainObj(options) ? _safeGet(options, 'referenceDate', undefined) : undefined;
  const dateStr = _safeText(dateRaw) || new Date().toISOString().slice(0, 10);

  return `
================================================================================
SHAHDARA METRO CARRIER ETHERNET BANDWIDTH PROFILE & SLA REPORT
Standards: MEF 6.2 (Services) / MEF 10.3 (Attributes) / RFC 4115 (trTCM)
Generated: ${dateStr}
================================================================================

SERVICE DETAILS:
• Service ID:         ${metrics.serviceId}
• Service Name:       ${metrics.serviceName}
• Service Type:       ${metrics.serviceType}
• Class of Service:   ${metrics.cosProfile}
• Geographic Scope:   ${metrics.primaryArea} (Secondary: ${metrics.secondaryAreas.join(', ')})

BANDWIDTH PROFILE SPECIFICATIONS:
• CIR:                       ${metrics.cirMbps} Mbps (Committed Information Rate, CBS: ${metrics.cbsKbytes} KB)
• EIR:                       ${metrics.eirMbps} Mbps (Excess Information Rate, EBS: ${metrics.ebsKbytes} KB)
• Coupling Flag (CF):        ${metrics.couplingFlag ? 'Enabled (1) - Unused CIR spills into EIR' : 'Disabled (0)'}
• Color-Aware Mode:          ${metrics.colorAware ? 'Enabled (Inspects 802.1p PCP/DEI)' : 'Disabled (Color-Blind)'}

TRAFFIC CONDITIONING & POLICING RESULTS:
• Ingress Offered Rate:      ${metrics.offeredMbps} Mbps
• Conforming (Green):        ${metrics.greenMbps} Mbps (${metrics.greenPct}%)
• Excess Forwarded (Yellow): ${metrics.yellowMbps} Mbps (${metrics.yellowPct}%)
• Violating Dropped (Red):   ${metrics.redDropMbps} Mbps (${metrics.redPct}%)
• Total Forwarded Throughput:${metrics.totalForwardedMbps} Mbps

SLA PERFORMANCE GUARANTEES:
• One-Way Frame Delay (FD):  ${metrics.frameDelayMs} ms (MEF CoS limit: $\\le 5.0$ ms)
• Frame Delay Variation(FDV):${metrics.frameJitterMs} ms (MEF CoS limit: $\\le 1.5$ ms)
• Frame Loss Ratio (FLR):    ${metrics.flrPct}% (Target: 0.000%)
• Availability Guarantee:    ${metrics.availabilitySlaPct}%
• Health Status:             ${metrics.status.toUpperCase()}
• SLA Verdict:               ${metrics.slaVerdict.replace(/_/g, ' ')}

BUSINESS & FINANCIAL EXPOSURE:
• Linked Subscribers:        ${metrics.linkedCustomerCount} accounts
• Monthly Area Revenue:      ${formatPKR(metrics.monthlyRevenuePkr)}
• Total Outstanding Dues:    ${formatPKR(metrics.totalDuesPkr)}
• Revenue at Risk:           ${formatPKR(metrics.revenueAtRiskPkr)}

ENGINEERING RECOMMENDATION:
${metrics.status === 'Optimal' && metrics.redDropMbps === 0
  ? `OPTIMAL: Customer traffic is fully compliant with contracted bandwidth profile. Zero packet drops observed.`
  : `ALERT: MEF status is ${metrics.status}; ingress traffic violates or cannot certify the contracted CIR+EIR envelope (red drops ${metrics.redDropMbps} Mbps). Recommend upgrading customer port to higher CIR tier or enabling traffic shaping queue at customer CE handoff.`}
================================================================================
`.trim();
}

/**
 * Export metrics as JSON string suitable for automated NOC ingestion.
 */
export function exportMefEthernetJson(metrics, options = {}) {
  metrics = _mefSafe(metrics);
  const tsRaw = _plainObj(options) ? _safeGet(options, 'timestamp', undefined) : undefined;
  const payload = {
    standard: 'MEF 6.2 / MEF 10.3 / RFC 4115',
    status: metrics.status,
    timestamp: _safeText(tsRaw) || new Date().toISOString(),
    service: {
      id: metrics.serviceId,
      name: metrics.serviceName,
      type: metrics.serviceType,
      cosProfile: metrics.cosProfile,
      primaryArea: metrics.primaryArea,
      secondaryAreas: metrics.secondaryAreas
    },
    bandwidthProfile: {
      cirMbps: metrics.cirMbps,
      cbsKbytes: metrics.cbsKbytes,
      eirMbps: metrics.eirMbps,
      ebsKbytes: metrics.ebsKbytes,
      couplingFlag: metrics.couplingFlag,
      colorAware: metrics.colorAware
    },
    policingResults: {
      offeredMbps: metrics.offeredMbps,
      greenMbps: metrics.greenMbps,
      greenPct: metrics.greenPct,
      yellowMbps: metrics.yellowMbps,
      yellowPct: metrics.yellowPct,
      redDropMbps: metrics.redDropMbps,
      redPct: metrics.redPct,
      totalForwardedMbps: metrics.totalForwardedMbps
    },
    slaMetrics: {
      frameDelayMs: metrics.frameDelayMs,
      frameJitterMs: metrics.frameJitterMs,
      flrPct: metrics.flrPct,
      availabilitySlaPct: metrics.availabilitySlaPct,
      status: metrics.status,
      verdict: metrics.slaVerdict
    },
    financialExposure: {
      linkedCustomers: metrics.linkedCustomerCount,
      monthlyRevenuePkr: metrics.monthlyRevenuePkr,
      totalDuesPkr: metrics.totalDuesPkr,
      revenueAtRiskPkr: metrics.revenueAtRiskPkr
    }
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Export metrics as CSV rows for spreadsheet analysis.
 */
export function exportMefEthernetCsv(metrics) {
  metrics = _mefSafe(metrics);
  const headers = [
    'Service_ID',
    'Service_Name',
    'Service_Type',
    'CoS_Profile',
    'CIR_Mbps',
    'CBS_KB',
    'EIR_Mbps',
    'EBS_KB',
    'Offered_Mbps',
    'Green_Mbps',
    'Yellow_Mbps',
    'Red_Drop_Mbps',
    'Delay_ms',
    'Jitter_ms',
    'Availability_Pct',
    'Verdict',
    'Revenue_Risk_PKR',
    'Status'
  ];
  const row = [
    _csvCell(metrics.serviceId, true),
    _csvCell(metrics.serviceName, true),
    _csvCell(metrics.serviceType, true),
    _csvCell(metrics.cosProfile, true),
    metrics.cirMbps,
    metrics.cbsKbytes,
    metrics.eirMbps,
    metrics.ebsKbytes,
    metrics.offeredMbps,
    metrics.greenMbps,
    metrics.yellowMbps,
    metrics.redDropMbps,
    metrics.frameDelayMs,
    metrics.frameJitterMs,
    metrics.availabilitySlaPct,
    _csvCell(metrics.slaVerdict, true),
    metrics.revenueAtRiskPkr,
    _csvCell(metrics.status, true)
  ];
  return `${headers.join(',')}\r\n${row.join(',')}`;
}

/**
 * Controller to wire and manage the Carrier Ethernet MEF modal dialog.
 */
const _mefWiredDocs = new WeakSet();
export function setupMefEthernetModal(state, options = {}) {
  const opts = _obj(options);
  const doc = opts.document || (typeof document !== 'undefined' ? document : null);
  const onToast = typeof opts.onToast === 'function' ? opts.onToast : ((msg) => console.log(msg));

  if (!doc || typeof doc.getElementById !== 'function') return null;
  const alreadyWired = _mefWiredDocs.has(doc);
  if (!alreadyWired) _mefWiredDocs.add(doc);

  const modal = doc.getElementById('dashboardMefEthernetModal');
  const closeBtn = doc.getElementById('dashboardMefEthernetModalCloseBtn');
  const serviceSelect = doc.getElementById('mefEthernetServiceSelect');
  const offeredSlider = doc.getElementById('mefEthernetOfferedSlider');
  const offeredLabel = doc.getElementById('mefEthernetOfferedLabel');
  const cirInput = doc.getElementById('mefEthernetCirInput');
  const eirInput = doc.getElementById('mefEthernetEirInput');
  const cbsInput = doc.getElementById('mefEthernetCbsInput');
  const ebsInput = doc.getElementById('mefEthernetEbsInput');
  const couplingCheck = doc.getElementById('mefEthernetCouplingCheck');
  const colorModeSelect = doc.getElementById('mefEthernetColorModeSelect');
  const resetBtn = doc.getElementById('mefEthernetResetBtn');

  const statCir = doc.getElementById('mefEthernetStatCir');
  const statConforming = doc.getElementById('mefEthernetStatConforming');
  const statYellow = doc.getElementById('mefEthernetStatYellow');
  const statRedDrop = doc.getElementById('mefEthernetStatRedDrop');
  const statCompliance = doc.getElementById('mefEthernetStatCompliance');
  const statRevenue = doc.getElementById('mefEthernetStatRevenue');

  const diagramContainer = doc.getElementById('mefEthernetModalDiagramContainer');
  const filterAreaBtn = doc.getElementById('mefEthernetFilterAreaBtn');
  const copyReportBtn = doc.getElementById('mefEthernetCopyReportBtn');

  function getSimulationParams() {
    const numOr = (v, fallback) => { const n = _strictNum(v); return n !== null && n >= 0 ? n : fallback; };
    return {
      serviceId: serviceSelect?.value || MEF_ETHERNET_CONSTANTS.DEFAULT_SERVICE_ID,
      offeredMbps: numOr(offeredSlider?.value, 100),
      cirMbps: numOr(cirInput?.value, 100),
      eirMbps: numOr(eirInput?.value, 20),
      cbsKbytes: numOr(cbsInput?.value, 64),
      ebsKbytes: numOr(ebsInput?.value, 32),
      couplingFlag: _flag(couplingCheck?.checked),
      colorAware: colorModeSelect?.value !== 'color-blind'
    };
  }

  function recalculate() {
    const params = getSimulationParams();
    const metrics = calculateMefEthernetMetrics(state, params);

    if (offeredLabel) {
      offeredLabel.textContent = `${metrics.offeredMbps} Mbps`;
    }

    if (statCir) {
      statCir.textContent = `${metrics.cirMbps} Mbps`;
    }
    if (statConforming) {
      statConforming.textContent = `${metrics.greenMbps} Mbps (${metrics.greenPct}%)`;
    }
    if (statYellow) {
      statYellow.textContent = `${metrics.yellowMbps} Mbps (${metrics.yellowPct}%)`;
    }
    if (statRedDrop) {
      statRedDrop.textContent = `${metrics.redDropMbps} Mbps (${metrics.dropPct}%)`;
      statRedDrop.style.color = metrics.redDropMbps > 0 ? '#ef4444' : '#10b981';
    }
    if (statCompliance) {
      statCompliance.textContent = metrics.status.toUpperCase();
      statCompliance.style.color = metrics.badgeColor;
    }
    if (statRevenue) {
      statRevenue.textContent = formatPKR(metrics.revenueAtRiskPkr);
      statRevenue.style.color = metrics.revenueAtRiskPkr > 0 ? '#ef4444' : '#10b981';
    }

    if (diagramContainer) {
      diagramContainer.innerHTML = renderMefCarrierEthernetSvg(metrics, { compact: false });
    }

    return metrics;
  }

  function loadService(serviceId) {
    const s = SHAHDARA_MEF_SERVICES.find(item => item.id === serviceId) || SHAHDARA_MEF_SERVICES[0];
    if (cirInput) cirInput.value = s.cirMbps;
    if (eirInput) eirInput.value = s.eirMbps;
    if (cbsInput) cbsInput.value = s.cbsKbytes;
    if (ebsInput) ebsInput.value = s.ebsKbytes;
    if (offeredSlider) {
      offeredSlider.max = Math.max(1500, (s.cirMbps + s.eirMbps) * 2);
      offeredSlider.value = s.baselineOfferedMbps;
    }
    if (couplingCheck) couplingCheck.checked = false;
    if (colorModeSelect) colorModeSelect.value = 'color-aware';

    recalculate();
  }

  // Listeners (duplicate wiring guard)
  if (!alreadyWired) {
  const openBtn = doc.getElementById('dashboardOpenMefEthernetModalBtn');
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      if (modal) {
        if (typeof modal.showModal === 'function') modal.showModal();
        else modal.setAttribute('open', '');
      }
      recalculate();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      if (modal) {
        if (typeof modal.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    });
  }

  if (serviceSelect) {
    serviceSelect.addEventListener('change', () => {
      loadService(serviceSelect.value);
    });
  }

  [offeredSlider, cirInput, eirInput, cbsInput, ebsInput, couplingCheck, colorModeSelect].forEach(inp => {
    if (inp) {
      inp.addEventListener('input', recalculate);
      inp.addEventListener('change', recalculate);
    }
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const currentServiceId = serviceSelect?.value || MEF_ETHERNET_CONSTANTS.DEFAULT_SERVICE_ID;
      loadService(currentServiceId);
      onToast('Carrier Ethernet parameters reset to default baseline.');
    });
  }

  if (copyReportBtn) {
    copyReportBtn.addEventListener('click', () => {
      const params = getSimulationParams();
      const metrics = calculateMefEthernetMetrics(state, params);
      const text = generateMefEthernetReport(metrics);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          onToast('MEF Carrier Ethernet SLA Report copied to clipboard!');
        }).catch(() => {
          onToast('Failed to copy report to clipboard.');
        });
      } else {
        onToast('Clipboard API not available.');
      }
    });
  }

  const exportJsonBtn = doc.getElementById('mefEthernetExportJsonBtn');
  const exportCsvBtn = doc.getElementById('mefEthernetExportCsvBtn');

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      const params = getSimulationParams();
      const metrics = calculateMefEthernetMetrics(state, params);
      const json = exportMefEthernetJson(metrics);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(json).then(() => {
          onToast('MEF Carrier Ethernet JSON exported to clipboard!');
        }).catch(() => {
          onToast('Failed to copy JSON.');
        });
      } else {
        onToast('Clipboard API not available.');
      }
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      const params = getSimulationParams();
      const metrics = calculateMefEthernetMetrics(state, params);
      const csv = exportMefEthernetCsv(metrics);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(csv).then(() => {
          onToast('MEF Carrier Ethernet CSV exported to clipboard!');
        }).catch(() => {
          onToast('Failed to copy CSV.');
        });
      } else {
        onToast('Clipboard API not available.');
      }
    });
  }

  if (filterAreaBtn) {
    filterAreaBtn.addEventListener('click', () => {
      const params = getSimulationParams();
      const s = SHAHDARA_MEF_SERVICES.find(item => item.id === params.serviceId) || SHAHDARA_MEF_SERVICES[0];
      if (typeof opts.onFilterArea === 'function') {
        opts.onFilterArea(s.primaryArea);
      }
      if (modal) {
        if (typeof modal.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    });
  }

  }
  return {
    open: () => {
      if (modal) {
        if (typeof modal.showModal === 'function') modal.showModal();
        else modal.setAttribute('open', '');
      }
      recalculate();
    },
    close: () => {
      if (modal) {
        if (typeof modal.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    },
    recalculate,
    loadService
  };
}
