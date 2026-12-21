import { formatPKR } from './core.js';

// --- Installation JS hardening helpers (reaudit): fullwidth/tatweel canonical,
// compound-placeholder, getter isolation, absurd-value guards. Stored shapes
// are never rewritten; canonical forms are only used for matching/reading. ---
function _foldText(v){return String(v??'').replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ').replace(/\u0640/g,'').replace(/\u066B/g,'.').replace(/\u066C/g,',').replace(/[\u2212\u2010-\u2015]/g,'-');}
function _foldDigits(s){return _foldText(s).replace(/[\u0660-\u0669\u06F0-\u06F9]/g,c=>{const n=c.charCodeAt(0);return String(n>=0x06F0?n-0x06F0:n-0x0660);});}
function _strictNum(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim();if(!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
function _money(v){if(typeof v==='string')v=_foldDigits(v).replace(/,/g,'');const n=_strictNum(v);return n===null||n<0||n>100000000?null:n;}
function _flagKind(v){if(v===true||v===1)return 'true';if(v===false||v===0)return 'false';if(typeof v!=='string')return 'unknown';const s=_foldText(v).trim().toLowerCase().replace(/[.!。]+$/,'').trim();if(['true','yes','1','void','voided','cancelled','canceled','archived'].includes(s))return 'true';if(['false','no','0','active','live'].includes(s))return 'false';const t=s.split(/[^a-z0-9]+/).filter(Boolean);const hasT=t.some(x=>['true','yes','void','voided','archived'].includes(x));const hasF=t.some(x=>['false','no'].includes(x));if(hasT&&hasF)return 'ambiguous';return 'unknown';}
function _flag(v){return _flagKind(v)==='true';}
function _own(o,k){return !!o&&typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);}
function _get(o,k){return o==null?undefined:o[k];}
function _safe(fn,fb){try{return fn();}catch(e){return fb;}}
function _fin(v,f=0){const n=_strictNum(v);return n===null?f:n;}
function _clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
function _esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function _canonKey(v){if(v===undefined||v===null)return '';return _foldText(v).trim().toLowerCase().replace(/[.!。]+$/,'').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ').trim();}
function _canonArea(v){return _foldText(v).trim().toLowerCase().replace(/[.,;:!?()\[\]{}'"]/g,' ').replace(/\s+/g,' ').trim();}
function _isPlaceholderArea(area){if(typeof area!=='string')return true;if(/[\u0600-\u06FF]/.test(area.replace(/\u0640/g,'')))return false;const a=_canonArea(area);if(!a)return true;const words=new Set(['n','a','na','unknown','none','null','tbd','placeholder','missing','empty','nil','dash','no','not','available','area']);const toks=a.split(/[\s\/\-_]+/).filter(Boolean);if(toks.length===1)return words.has(toks[0])&&toks[0]!=='a'&&toks[0]!=='n';return toks.length>0&&toks.every(t=>words.has(t));}
function _areaOf(c){const area=_get(c,'area');if(!_isPlaceholderArea(area))return area;for(const k of ['mohalla','locality','sector','town']){const v=_safe(()=>_get(c,k),undefined);if(typeof v==='string'&&!_isPlaceholderArea(v))return v;}return area;}
function _areaMatch(area,aliases){if(typeof area!=='string'||_isPlaceholderArea(area))return false;const a=_canonArea(area);if(!a)return false;return (aliases||[]).some(al=>{if(typeof al!=='string'||!al.trim())return false;const x=_canonArea(al);if(!x)return false;if(a===x)return true;const esc=x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(^|[^a-z0-9])'+esc+'([^a-z0-9]|$)').test(a);});}
function _dedupe(rows){const seen=new Set();return (Array.isArray(rows)?rows:[]).filter(r=>{if(!r||typeof r!=='object')return false;let id;try{id=r.id;}catch(e){return false;}if(id===undefined||id===null||String(id).trim()==='')return true;const k=_canonKey(id);if(!k)return true;if(seen.has(k))return false;seen.add(k);return true;});}
function _statusKind(c){let raw;for(const k of ['manualStatus','serviceStatus','status']){const v=_get(c,k);if(v!==undefined&&v!==null&&String(v).trim()!==''){raw=v;break;}}if(raw===undefined)return 'unknown';const s=_foldText(raw).trim().toLowerCase().replace(/[.!。]+$/,'').trim();if(['archived','deleted','removed','gone'].includes(s))return 'archived';const toks=s.split(/[^a-z0-9]+/).filter(Boolean);const act=toks.some(t=>['active','online','connected','live'].includes(t));const off=toks.some(t=>['offline','inactive','disconnected','suspended'].includes(t));if(act&&off)return 'ambiguous';if(['active','online','connected','live'].includes(s))return 'active';if(['offline','inactive','disconnected','suspended'].includes(s))return 'offline';return 'unknown';}
function _isArchived(c){return _flag(_get(c,'archived'))||_statusKind(c)==='archived';}
function _ledger(customers,aliases){const linked=_dedupe(customers).filter(c=>_safe(()=>!_isArchived(c)&&_areaMatch(_areaOf(c),aliases),false));let revenue=0,dues=0;linked.forEach(cust=>{const bills=_safe(()=>cust.bills,[]);_dedupe(bills).forEach(bill=>{try{if(_flag(bill.voided)||_flag(bill.cancelled))return;const due=_money(bill.dueAmount)??0;const pays=_safe(()=>Array.isArray(bill.payments)?bill.payments:null,null);const paid=pays&&pays.length?_dedupe(pays).reduce((s,p)=>s+_safe(()=>_flag(p.voided)||_flag(p.cancelled)?0:(_money(p.amount)??0),0),0):(_money(_safe(()=>bill.paidAmount,undefined))??0);revenue+=due;dues+=Math.max(0,due-paid);}catch(e){}});});return{linked,revenue,dues};}
function _canonEnum(obj,v){if(_own(obj,v))return v;if(typeof v!=='string')return null;const want=_foldText(v).trim().toUpperCase().replace(/[.!。]+$/,'').replace(/[\s-]+/g,'_');const hits=Object.keys(obj||{}).filter(k=>_foldText(k).trim().toUpperCase().replace(/[\s-]+/g,'_')===want);return hits.length===1?hits[0]:null;}
function _canonId(list,v){const rows=Array.isArray(list)?list:[];const exact=rows.find(r=>_safe(()=>r.id,undefined)===v);if(exact)return exact.id;const want=_canonKey(v);if(!want)return null;const hits=rows.filter(r=>_canonKey(_safe(()=>r.id,''))===want);return hits.length===1?hits[0].id:null;}
function _canonStatus(v,map){if(typeof v!=='string')return null;const s=_foldText(v).trim().toLowerCase().replace(/[.!。]+$/,'');for(const [k,val] of Object.entries(map)){if(s===k.toLowerCase()||s===String(val).toLowerCase())return val;}return null;}

/**
 * DWDM Optical Polarization Mode Dispersion (PMD) & Differential Group Delay (DGD) First-Order Matrix
 * Standards: ITU-T G.650.2, ITU-T G.652.D, IEC 60793-1-48
 *
 * Models core birefringence along single-mode transmission fiber where slight circular
 * core asymmetry and environmental stress cause orthogonal polarization modes (fast and slow axes)
 * to propagate at differing group velocities, creating Differential Group Delay (DGD).
 *
 * Simulates first-order Maxwellian DGD probability distributions, second-order PMD (SOPMD),
 * bit-rate dependent OSNR penalties (10G NRZ, 40G/100G/200G coherent DSP), thermal and mechanical
 * wind strain on aerial fiber runs, and correlates optical transport degradation with
 * Shahdara ISP subscriber revenue exposure.
 */

export const PMD_CONSTANTS = {
  DEFAULT_SPAN_ID: 'pmd-span-01',
  DEFAULT_BITRATE: '10G_NRZ',
  DEFAULT_ENV_CONDITION: 'QUIET_DUCT',
  DEFAULT_INDUCED_STRAIN_PCT: 0,
  DEFAULT_INJECTED_STRAIN_PCT: 0,
  MIN_STRAIN_PCT: 0,
  MAX_STRAIN_PCT: 100,

  BITRATES: {
    '10G_NRZ': {
      label: '10 Gbps NRZ Direct-Detect (Max DGD Tol: 12.0 ps)',
      bitPeriodPs: 100.0,
      maxDgdTolerancePs: 12.0,
      coherentDspCompensated: false
    },
    '40G_DP_QPSK': {
      label: '40 Gbps DP-QPSK Coherent (Max DGD Tol: 20.0 ps)',
      bitPeriodPs: 50.0,
      maxDgdTolerancePs: 20.0,
      coherentDspCompensated: true
    },
    '100G_DP_QPSK': {
      label: '100 Gbps DP-QPSK Coherent DSP (Max DGD Tol: 35.0 ps)',
      bitPeriodPs: 25.0,
      maxDgdTolerancePs: 35.0,
      coherentDspCompensated: true
    },
    '200G_16QAM': {
      label: '200 Gbps DP-16QAM High Spectral Efficiency (Max DGD Tol: 22.0 ps)',
      bitPeriodPs: 16.0,
      maxDgdTolerancePs: 22.0,
      coherentDspCompensated: true
    }
  },

  ENV_CONDITIONS: {
    QUIET_DUCT: {
      label: 'Buried Conduit / Underground Duct (Low Stress, Factor 1.0x)',
      multiplier: 1.0,
      description: 'Thermally buffered underground duct installation with minimal vibrations'
    },
    AERIAL_MODERATE: {
      label: 'Aerial Pole Suspended - Moderate Wind / Sun Cycle (Factor 1.35x)',
      multiplier: 1.35,
      description: 'Pole-mounted overhead fiber subject to diurnal solar temperature swing'
    },
    AERIAL_SEVERE: {
      label: 'Aerial Severe Span - High Wind Gusts & Heavy Sag (Factor 1.85x)',
      multiplier: 1.85,
      description: 'High tension aerial span crossing open canals/corridors with mechanical vibration'
    }
  },

  STATUS: {
    OPTIMAL: 'Optimal',
    WARNING: 'Warning',
    CRITICAL: 'Critical'
  }
};

export const SHAHDARA_PMD_SPANS = [
  {
    id: 'pmd-span-01',
    name: 'Central Core Trunk 01: Shahdara Core to Kot Abdul Malik',
    lengthKm: 42,
    primaryArea: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Kot Abdul Malik', 'Baradari Road', 'Old Town'],
    fiberType: 'Corning SMF-28e+ (G.652D)',
    pmdCoeffPsPerSqrtKm: 0.06,
    defaultBitrate: '10G_NRZ',
    defaultEnv: 'QUIET_DUCT'
  },
  {
    id: 'pmd-span-02',
    name: 'Metro Express Ring 02: Baradari Road to Ravi Siphon',
    lengthKm: 36,
    primaryArea: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Ravi Siphon', 'Bara Dari', 'Siphon Road'],
    fiberType: 'OFS AllWave ZWP (G.652D)',
    pmdCoeffPsPerSqrtKm: 0.08,
    defaultBitrate: '100G_DP_QPSK',
    defaultEnv: 'QUIET_DUCT'
  },
  {
    id: 'pmd-span-03',
    name: 'Rural Aerial Trunk 03: Vandala Road to Narang Mandi Border',
    lengthKm: 58,
    primaryArea: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town'],
    fiberType: 'Prysmian Draka (G.652D Legacy Aerial)',
    pmdCoeffPsPerSqrtKm: 0.22,
    defaultBitrate: '10G_NRZ',
    defaultEnv: 'AERIAL_MODERATE'
  },
  {
    id: 'pmd-span-04',
    name: 'Inter-POP Feeder 04: Jia Musa to Farrukhabad Loop',
    lengthKm: 28,
    primaryArea: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Farrukhabad'],
    fiberType: 'Sterlite OH-LITE (G.652D)',
    pmdCoeffPsPerSqrtKm: 0.05,
    defaultBitrate: '40G_DP_QPSK',
    defaultEnv: 'QUIET_DUCT'
  },
  {
    id: 'pmd-span-05',
    name: 'South Border Link 05: Begum Kot to Kala Shah Kaku',
    lengthKm: 32,
    primaryArea: 'Begum Kot',
    aliasAreas: ['Begum Kot', 'Kot Abdul Malik'],
    fiberType: 'Corning LEAF (G.655 NZ-DSF)',
    pmdCoeffPsPerSqrtKm: 0.12,
    defaultBitrate: '200G_16QAM',
    defaultEnv: 'AERIAL_SEVERE'
  }
];

// Interactive state variables
let currentSelectedSpanId = PMD_CONSTANTS.DEFAULT_SPAN_ID;
let currentSelectedBitrate = PMD_CONSTANTS.DEFAULT_BITRATE;
let currentSelectedEnv = PMD_CONSTANTS.DEFAULT_ENV_CONDITION;
let currentInducedStrainPct = PMD_CONSTANTS.DEFAULT_INJECTED_STRAIN_PCT;

export function getPmdSelectedSpan() {
  return currentSelectedSpanId;
}

export function setPmdSelectedSpan(id) {
  const canonId = _canonId(SHAHDARA_PMD_SPANS, id);
  if (canonId) {
    currentSelectedSpanId = canonId;
    const span = SHAHDARA_PMD_SPANS.find(s => s.id === canonId);
    if (span) {
      currentSelectedBitrate = span.defaultBitrate;
      currentSelectedEnv = span.defaultEnv;
    }
  }
}

export function getPmdSelectedBitrate() {
  return currentSelectedBitrate;
}

export function setPmdSelectedBitrate(rate) {
  const canon = _canonEnum(PMD_CONSTANTS.BITRATES, rate);
  if (canon) currentSelectedBitrate = canon;
}

export function getPmdSelectedEnv() {
  return currentSelectedEnv;
}

export function setPmdSelectedEnv(env) {
  const canon = _canonEnum(PMD_CONSTANTS.ENV_CONDITIONS, env);
  if (canon) currentSelectedEnv = canon;
}

export function getPmdInducedStrainPct() {
  return currentInducedStrainPct;
}

export function setPmdInducedStrainPct(pct) {
  const num = _strictNum(pct);
  if (num !== null) {
    currentInducedStrainPct = Math.max(
      PMD_CONSTANTS.MIN_STRAIN_PCT,
      Math.min(PMD_CONSTANTS.MAX_STRAIN_PCT, Math.round(num))
    );
  }
}

export function resetPmdSimState() {
  currentSelectedSpanId = PMD_CONSTANTS.DEFAULT_SPAN_ID;
  currentSelectedBitrate = PMD_CONSTANTS.DEFAULT_BITRATE;
  currentSelectedEnv = PMD_CONSTANTS.DEFAULT_ENV_CONDITION;
  currentInducedStrainPct = PMD_CONSTANTS.DEFAULT_INJECTED_STRAIN_PCT;
}

/**
 * Calculates First-Order PMD physics, mean DGD, peak Maxwellian DGD, and OSNR penalties.
 */
export function calculatePmdDynamics(span, bitrateKey, envKey, strainPct) {
  const sp = (span && typeof span === 'object') ? span : SHAHDARA_PMD_SPANS[0];
  const canonBit = _canonEnum(PMD_CONSTANTS.BITRATES, bitrateKey);
  const canonEnv = _canonEnum(PMD_CONSTANTS.ENV_CONDITIONS, envKey);
  const bitOk = !!canonBit;
  const envOk = !!canonEnv;
  const bRate = bitOk ? PMD_CONSTANTS.BITRATES[canonBit] : PMD_CONSTANTS.BITRATES['10G_NRZ'];
  const env = envOk ? PMD_CONSTANTS.ENV_CONDITIONS[canonEnv] : PMD_CONSTANTS.ENV_CONDITIONS['QUIET_DUCT'];
  const strainNum = _strictNum(strainPct);
  let lenKm = null, coeff = null, getterBad = false;
  try { lenKm = _strictNum(sp.lengthKm); coeff = _strictNum(sp.pmdCoeffPsPerSqrtKm); } catch (e) { getterBad = true; }
  const invalid = getterBad || !bitOk || !envOk || strainNum === null || strainNum < 0 || strainNum > 100 || lenKm === null || lenKm <= 0 || lenKm > 1000 || coeff === null || coeff < 0 || coeff > 1;
  const strain = Math.max(0, Math.min(100, strainNum ?? 0));
  const safeSpan = { lengthKm: (lenKm !== null && lenKm > 0) ? Math.min(1000, lenKm) : 0, pmdCoeffPsPerSqrtKm: (coeff !== null && coeff >= 0) ? Math.min(1, coeff) : 0 };

  // Environmental stress and strain multiplier
  const strainFactor = 1.0 + (strain / 100) * 0.9;
  const effectivePmdCoeff = safeSpan.pmdCoeffPsPerSqrtKm * env.multiplier * strainFactor;

  // Mean Differential Group Delay (DGD): <Delta tau> = D_pmd * sqrt(L)
  const meanDgdPs = Math.round((effectivePmdCoeff * Math.sqrt(safeSpan.lengthKm)) * 100) / 100;

  // Peak Maxwellian instantaneous DGD at 99.99% probability (~3.2 * mean DGD)
  const peakDgdPs = Math.round((meanDgdPs * 3.2) * 100) / 100;

  // Second-Order PMD (SOPMD) in ps^2: approx (meanDgd^2) / (sqrt(3) * 2 * pi)
  const sopmdPs2 = Math.round((Math.pow(meanDgdPs, 2) / 10.88) * 100) / 100;

  // Pulse spreading ratio relative to bit period
  const pulseBroadeningRatio = Math.round((meanDgdPs / bRate.bitPeriodPs) * 1000) / 1000;

  // OSNR Penalty (dB): For direct detect NRZ ~ 0.5 * (meanDgd / bitPeriod)^2 * 10
  // Coherent DSP tracks and mitigates, but elevated peak DGD causes DSP equalizer cycle slip
  let osnrPenaltyDb = 0.0;
  if (bRate.coherentDspCompensated) {
    if (peakDgdPs > bRate.maxDgdTolerancePs) {
      osnrPenaltyDb = Math.round(((peakDgdPs - bRate.maxDgdTolerancePs) * 0.35) * 100) / 100;
    } else {
      osnrPenaltyDb = Math.round((0.08 + (meanDgdPs / bRate.maxDgdTolerancePs) * 0.25) * 100) / 100;
    }
  } else {
    // Direct detect NRZ
    osnrPenaltyDb = Math.round((Math.pow(meanDgdPs / (bRate.bitPeriodPs * 0.2), 2) * 1.8) * 100) / 100;
    if (peakDgdPs > bRate.maxDgdTolerancePs) {
      osnrPenaltyDb += Math.round(((peakDgdPs - bRate.maxDgdTolerancePs) * 0.45) * 100) / 100;
    }
  }

  // Outage Probability (annual probability of instantaneous DGD breaching tolerance)
  // Maxwellian tail calculation approximation
  const ratio = bRate.maxDgdTolerancePs / Math.max(0.1, meanDgdPs);
  let outageMinutesPerYear = 0;
  if (ratio < 2.0) {
    outageMinutesPerYear = Math.round(525600 * 0.05);
  } else if (ratio < 2.8) {
    outageMinutesPerYear = Math.round(525600 * 0.005);
  } else if (ratio < 3.2) {
    outageMinutesPerYear = Math.round(525600 * 0.0001);
  } else {
    outageMinutesPerYear = 0;
  }

  // Margin Headroom in ps
  const dgdMarginPs = Math.round((bRate.maxDgdTolerancePs - peakDgdPs) * 100) / 100;

  // Operational Status
  let status = PMD_CONSTANTS.STATUS.OPTIMAL;
  if (invalid || peakDgdPs >= bRate.maxDgdTolerancePs || osnrPenaltyDb >= 2.0) {
    status = PMD_CONSTANTS.STATUS.CRITICAL;
  } else if (peakDgdPs >= bRate.maxDgdTolerancePs * 0.8 || osnrPenaltyDb >= 0.8 || strain >= 60) {
    status = PMD_CONSTANTS.STATUS.WARNING;
  }

  return {
    effectivePmdCoeff: Math.min(5, Math.round(effectivePmdCoeff * 1000) / 1000),
    meanDgdPs,
    peakDgdPs,
    sopmdPs2,
    pulseBroadeningRatio,
    osnrPenaltyDb,
    dgdMarginPs,
    outageMinutesPerYear,
    maxDgdTolerancePs: bRate.maxDgdTolerancePs,
    coherentDspCompensated: bRate.coherentDspCompensated,
    status
  };
}

/**
 * Calculates complete PMD metrics correlated with subscriber ledger and sector revenue.
 */
export function calculatePmdMetrics(state, options = {}) {
  const opts = (options && typeof options === 'object') ? options : {};
  const selectedSpanId = _safe(() => opts.spanId, undefined) || currentSelectedSpanId;
  const bitrateKey = _safe(() => opts.bitrate, undefined) || currentSelectedBitrate;
  const envKey = _safe(() => opts.envCondition, undefined) || currentSelectedEnv;
  const strainOpt = _safe(() => opts.strainPct, undefined);
  const strainPct = strainOpt !== undefined ? strainOpt : currentInducedStrainPct;

  const canonSpanId = _canonId(SHAHDARA_PMD_SPANS, selectedSpanId);
  const span = SHAHDARA_PMD_SPANS.find(s => s.id === canonSpanId) || SHAHDARA_PMD_SPANS[0];
  const dynamics = calculatePmdDynamics(span, bitrateKey, envKey, strainPct);
  const canonBitrate = _canonEnum(PMD_CONSTANTS.BITRATES, bitrateKey) || PMD_CONSTANTS.DEFAULT_BITRATE;
  const canonEnv = _canonEnum(PMD_CONSTANTS.ENV_CONDITIONS, envKey) || PMD_CONSTANTS.DEFAULT_ENV_CONDITION;

  const customersRaw = _safe(() => state?.customers, []);
  const customers = Array.isArray(customersRaw) ? customersRaw : [];
  const aliasAreas = span.aliasAreas || [span.primaryArea];
  const led = _ledger(customers, aliasAreas);
  const linkedCustomers = led.linked;
  const totalSubscribers = linkedCustomers.length;
  const activeSubscribers = linkedCustomers.filter(c => _safe(() => _statusKind(c), 'unknown') === 'active').length;
  const ambiguousSubscribers = linkedCustomers.filter(c => _safe(() => _statusKind(c), 'unknown') === 'ambiguous').length;
  const offlineSubscribers = Math.max(0, totalSubscribers - activeSubscribers - ambiguousSubscribers);
  const sectorMonthlyRevenue = led.revenue;
  const sectorTotalDues = led.dues;

  // Revenue exposure: if peak DGD causes coherent transponder loss-of-frame (LOF)
  const riskFraction = dynamics.status === PMD_CONSTANTS.STATUS.CRITICAL
    ? 0.70
    : dynamics.status === PMD_CONSTANTS.STATUS.WARNING
    ? 0.20
    : 0.0;
  const revenueAtRisk = Math.round(sectorMonthlyRevenue * riskFraction);

  return {
    span,
    bitrateKey: canonBitrate,
    bitrateConfig: PMD_CONSTANTS.BITRATES[canonBitrate],
    envConditionKey: canonEnv,
    envConditionConfig: PMD_CONSTANTS.ENV_CONDITIONS[canonEnv],
    inducedStrainPct: _clamp(_strictNum(strainPct) ?? currentInducedStrainPct, 0, 100),
    dynamics,
    subscriberCorrelation: {
      totalSubscribers,
      activeSubscribers,
      offlineSubscribers,
      sectorMonthlyRevenue,
      sectorTotalDues,
      revenueAtRisk
    },
    spansList: SHAHDARA_PMD_SPANS
  };
}

/**
 * Generates pure offline SVG diagram showing Maxwellian DGD curve and Polarization pulse splitting.
 */
export function renderPmdDiagramSvg(metrics, options = {}) {
  if (!metrics || !metrics.span) {
    return `<div class="otdr-empty-chart">No Optical PMD metrics available.</div>`;
  }

  const span = { ..._safe(() => metrics.span, {}), lengthKm: _clamp(_fin(_safe(() => metrics.span.lengthKm, 0)), 0, 1000) };
  const _dyn = _safe(() => (metrics.dynamics && typeof metrics.dynamics === 'object') ? metrics.dynamics : {}, {});
  const _absurd = _fin(_dyn.meanDgdPs) > 100 || _fin(_dyn.peakDgdPs) > 320 || Math.abs(_fin(_dyn.osnrPenaltyDb)) > 50;
  const _st = _absurd ? PMD_CONSTANTS.STATUS.CRITICAL : (_canonStatus(_dyn.status, PMD_CONSTANTS.STATUS) || PMD_CONSTANTS.STATUS.CRITICAL);
  const dynamics = { ..._dyn, status: _st, meanDgdPs: _clamp(_fin(_dyn.meanDgdPs), 0, 100), peakDgdPs: _clamp(_fin(_dyn.peakDgdPs), 0, 320), osnrPenaltyDb: _clamp(_fin(_dyn.osnrPenaltyDb), -50, 50), sopmdPs2: _clamp(_fin(_dyn.sopmdPs2), 0, 10000), dgdMarginPs: _clamp(_fin(_dyn.dgdMarginPs), -320, 320) };
  const bitrateConfig = (metrics.bitrateConfig && _strictNum(metrics.bitrateConfig.maxDgdTolerancePs) !== null) ? metrics.bitrateConfig : PMD_CONSTANTS.BITRATES[PMD_CONSTANTS.DEFAULT_BITRATE];
  const isCompact = Boolean(options.compact);
  const width = isCompact ? 540 : 860;
  const height = isCompact ? 280 : 380;

  const isCritical = dynamics.status === PMD_CONSTANTS.STATUS.CRITICAL;
  const isWarning = dynamics.status === PMD_CONSTANTS.STATUS.WARNING;
  const statusColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';

  // Chart coordinates
  const padLeft = isCompact ? 45 : 70;
  const padRight = isCompact ? 30 : 50;
  const padTop = isCompact ? 45 : 55;
  const padBottom = isCompact ? 60 : 75;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Maxwellian Distribution Curve: f(x) = sqrt(2/pi) * (x^2 / sigma^3) * exp(-x^2 / (2 * sigma^2))
  // where mean = sigma * 2 * sqrt(2/pi) -> sigma = mean / (2 * sqrt(2/pi)) = mean / 1.595769
  const sigma = Math.max(0.5, dynamics.meanDgdPs / 1.595769);
  const maxPlotDgd = Math.max(bitrateConfig.maxDgdTolerancePs * 1.35, dynamics.peakDgdPs * 1.25);

  const numPoints = 40;
  const curvePoints = [];
  let maxProb = 0.001;

  for (let i = 0; i <= numPoints; i++) {
    const x = (i / numPoints) * maxPlotDgd;
    const term = Math.sqrt(2 / Math.PI) * (Math.pow(x, 2) / Math.pow(sigma, 3)) * Math.exp(-Math.pow(x, 2) / (2 * Math.pow(sigma, 2)));
    if (term > maxProb) maxProb = term;
  }

  for (let i = 0; i <= numPoints; i++) {
    const frac = i / numPoints;
    const x = frac * maxPlotDgd;
    const prob = Math.sqrt(2 / Math.PI) * (Math.pow(x, 2) / Math.pow(sigma, 3)) * Math.exp(-Math.pow(x, 2) / (2 * Math.pow(sigma, 2)));
    const px = padLeft + frac * plotW;
    const py = padTop + (1.0 - (prob / maxProb) * 0.9) * plotH;
    curvePoints.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }

  const curvePathD = `M ${curvePoints.join(' L ')}`;
  const areaFillD = `M ${padLeft},${padTop + plotH} L ${curvePoints.join(' L ')} L ${padLeft + plotW},${padTop + plotH} Z`;

  // Threshold markers
  const meanX = padLeft + (dynamics.meanDgdPs / maxPlotDgd) * plotW;
  const peakX = padLeft + (dynamics.peakDgdPs / maxPlotDgd) * plotW;
  const tolX = padLeft + (bitrateConfig.maxDgdTolerancePs / maxPlotDgd) * plotW;

  return `
<svg class="pmd-svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="DWDM Optical PMD and DGD First-Order Maxwellian Distribution Diagram">
  <defs>
    <linearGradient id="pmdBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#090d16" />
      <stop offset="100%" stop-color="#141c2b" />
    </linearGradient>
    <linearGradient id="pmdCurveGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35" />
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.0" />
    </linearGradient>
  </defs>

  <!-- Background Canvas -->
  <rect x="0" y="0" width="${width}" height="${height}" rx="10" fill="url(#pmdBgGrad)" stroke="#1e293b" stroke-width="1.2" />

  <!-- Header Section -->
  <text x="18" y="24" fill="#f8fafc" font-size="${isCompact ? 11 : 13}" font-weight="700" letter-spacing="0.5">DWDM POLARIZATION MODE DISPERSION (PMD / DGD - ITU-T G.650.2)</text>
  <text x="${width - 18}" y="24" text-anchor="end" fill="${statusColor}" font-size="${isCompact ? 10 : 12}" font-weight="700">STATUS: ${dynamics.status.toUpperCase()}</text>

  <!-- Plot Canvas -->
  <rect x="${padLeft}" y="${padTop}" width="${plotW}" height="${plotH}" fill="#0b1120" rx="6" stroke="#1e293b" stroke-width="1" />

  <!-- Grid Lines -->
  <g stroke="#334155" stroke-width="0.5" stroke-dasharray="3,3" opacity="0.6">
    <line x1="${padLeft}" y1="${padTop + plotH * 0.33}" x2="${padLeft + plotW}" y2="${padTop + plotH * 0.33}" />
    <line x1="${padLeft}" y1="${padTop + plotH * 0.66}" x2="${padLeft + plotW}" y2="${padTop + plotH * 0.66}" />
  </g>

  <!-- Maxwellian Filled Distribution -->
  <path d="${areaFillD}" fill="url(#pmdCurveGrad)" />
  <path d="${curvePathD}" stroke="#38bdf8" stroke-width="2.2" fill="none" />

  <!-- Mean DGD Marker (Green Line) -->
  <line x1="${meanX}" y1="${padTop}" x2="${meanX}" y2="${padTop + plotH}" stroke="#10b981" stroke-width="1.8" stroke-dasharray="4,2" />
  <text x="${meanX}" y="${padTop - 6}" text-anchor="middle" fill="#10b981" font-size="${isCompact ? 7.5 : 9}" font-weight="700">Mean: ${dynamics.meanDgdPs}ps</text>

  <!-- Peak 99.99% DGD Marker (Amber Line) -->
  <line x1="${peakX}" y1="${padTop}" x2="${peakX}" y2="${padTop + plotH}" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="2,2" />
  <text x="${peakX}" y="${padTop + 14}" text-anchor="middle" fill="#f59e0b" font-size="${isCompact ? 7.5 : 8.5}">Peak: ${dynamics.peakDgdPs}ps</text>

  <!-- Transponder Tolerance Threshold Marker (Red Line) -->
  <line x1="${tolX}" y1="${padTop}" x2="${tolX}" y2="${padTop + plotH}" stroke="#ef4444" stroke-width="2.2" />
  <text x="${tolX}" y="${padTop - 6}" text-anchor="middle" fill="#ef4444" font-size="${isCompact ? 7.5 : 9}" font-weight="700">SLA Limit: ${bitrateConfig.maxDgdTolerancePs}ps</text>

  <!-- X-Axis Labels -->
  <text x="${padLeft}" y="${padTop + plotH + 18}" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">0 ps (DGD)</text>
  <text x="${padLeft + plotW * 0.5}" y="${padTop + plotH + 18}" text-anchor="middle" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">${(maxPlotDgd * 0.5).toFixed(1)} ps</text>
  <text x="${padLeft + plotW}" y="${padTop + plotH + 18}" text-anchor="end" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">${maxPlotDgd.toFixed(1)} ps (Span: ${span.lengthKm}km)</text>

  <!-- Bottom Summary Stats Row -->
  <g transform="translate(18, ${height - (isCompact ? 36 : 46)})">
    <text x="0" y="0" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">OSNR Penalty: <tspan fill="${dynamics.osnrPenaltyDb >= 1.5 ? '#ef4444' : '#f8fafc'}" font-weight="700">${dynamics.osnrPenaltyDb} dB</tspan></text>
    <text x="${width * 0.35}" y="0" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">SOPMD: <tspan fill="#f8fafc">${dynamics.sopmdPs2} ps²</tspan></text>
    <text x="${width * 0.65}" y="0" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">Margin: <tspan fill="${dynamics.dgdMarginPs > 0 ? '#10b981' : '#ef4444'}" font-weight="700">${dynamics.dgdMarginPs} ps</tspan></text>
  </g>
</svg>
`;
}

/**
 * Generates technical executive briefing text of Optical PMD / DGD status.
 */
export function generatePmdReport(metrics) {
  if (!metrics || !metrics.span) {
    return 'No Optical PMD metrics available.';
  }

  const spanRaw = _safe(() => metrics.span, {}) || {};
  const span = { name: _safe(() => spanRaw.name, ''), primaryArea: _safe(() => spanRaw.primaryArea, ''), lengthKm: _clamp(_fin(_safe(() => spanRaw.lengthKm, 0)), 0, 1000), fiberType: _safe(() => spanRaw.fiberType, ''), pmdCoeffPsPerSqrtKm: _clamp(_fin(_safe(() => spanRaw.pmdCoeffPsPerSqrtKm, 0)), 0, 1) };
  const _dyn2 = _safe(() => (metrics.dynamics && typeof metrics.dynamics === 'object') ? metrics.dynamics : {}, {});
  const _absurd2 = _fin(_dyn2.meanDgdPs) > 100 || _fin(_dyn2.peakDgdPs) > 320 || Math.abs(_fin(_dyn2.osnrPenaltyDb)) > 50 || _fin(_dyn2.effectivePmdCoeff) > 5;
  const dynamics = { effectivePmdCoeff: 0, meanDgdPs: 0, peakDgdPs: 0, sopmdPs2: 0, maxDgdTolerancePs: 0, coherentDspCompensated: false, dgdMarginPs: 0, osnrPenaltyDb: 0, outageMinutesPerYear: 0, ..._dyn2,
    status: _absurd2 ? PMD_CONSTANTS.STATUS.CRITICAL : (_canonStatus(_dyn2.status, PMD_CONSTANTS.STATUS) || PMD_CONSTANTS.STATUS.CRITICAL) };
  dynamics.effectivePmdCoeff=_clamp(_fin(dynamics.effectivePmdCoeff),0,5); dynamics.meanDgdPs=_clamp(_fin(dynamics.meanDgdPs),0,100); dynamics.peakDgdPs=_clamp(_fin(dynamics.peakDgdPs),0,320); dynamics.sopmdPs2=_clamp(_fin(dynamics.sopmdPs2),0,10000); dynamics.maxDgdTolerancePs=_clamp(_fin(dynamics.maxDgdTolerancePs),0,100); dynamics.dgdMarginPs=_clamp(_fin(dynamics.dgdMarginPs),-320,320); dynamics.osnrPenaltyDb=_clamp(_fin(dynamics.osnrPenaltyDb),-50,50); dynamics.outageMinutesPerYear=_clamp(_fin(dynamics.outageMinutesPerYear),0,525600);
  const bitrateConfig = (metrics.bitrateConfig && metrics.bitrateConfig.label) ? metrics.bitrateConfig : PMD_CONSTANTS.BITRATES[PMD_CONSTANTS.DEFAULT_BITRATE];
  const envConditionConfig = (metrics.envConditionConfig && metrics.envConditionConfig.label) ? metrics.envConditionConfig : PMD_CONSTANTS.ENV_CONDITIONS[PMD_CONSTANTS.DEFAULT_ENV_CONDITION];
  const subscriberCorrelation = { totalSubscribers: 0, activeSubscribers: 0, offlineSubscribers: 0, sectorMonthlyRevenue: 0, sectorTotalDues: 0, revenueAtRisk: 0, ...(metrics.subscriberCorrelation || {}) };
  const now = new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });

  return [
    '================================================================================',
    'SHAHDARA ISP DWDM POLARIZATION MODE DISPERSION (PMD/DGD) AUDIT BRIEFING',
    'Standards: ITU-T G.650.2 (PMD Measurement), ITU-T G.652.D, IEC 60793-1-48',
    `Generated: ${now} (PKT)`,
    '================================================================================',
    '',
    `MONITORED FIBER SPAN:   ${span.name}`,
    `Primary Coverage Sector: ${span.primaryArea}`,
    `Physical Fiber Length:   ${span.lengthKm} km`,
    `Fiber Specification:     ${span.fiberType}`,
    `Base PMD Coefficient:    ${span.pmdCoeffPsPerSqrtKm} ps/sqrt(km)`,
    `Effective PMD Coeff:     ${dynamics.effectivePmdCoeff} ps/sqrt(km)`,
    `Installation Conduit:    ${envConditionConfig.label}`,
    `Active Transponder Rate: ${bitrateConfig.label}`,
    '',
    'DISPERSION DYNAMICS & STATISTICAL DGD:',
    `--------------------------------------------------------------------------------`,
    `Mean DGD (<Delta tau>):  ${dynamics.meanDgdPs} ps`,
    `Peak Instantaneous DGD:  ${dynamics.peakDgdPs} ps (99.99% Maxwellian Probability Boundary)`,
    `Second-Order PMD:        ${dynamics.sopmdPs2} ps^2`,
    `Transponder Tolerance:   ${dynamics.maxDgdTolerancePs} ps (${dynamics.coherentDspCompensated ? 'Coherent DSP Compensated' : 'Direct Detect NRZ Limit'})`,
    `DGD Margin Headroom:     ${dynamics.dgdMarginPs} ps (${dynamics.dgdMarginPs >= 0 ? 'COMPLIANT' : 'MARGIN DEFICIT'})`,
    `PMD OSNR Penalty:        ${dynamics.osnrPenaltyDb} dB`,
    `Projected Outage Risk:   ${dynamics.outageMinutesPerYear} minutes/year`,
    `Operational Status:      ${dynamics.status.toUpperCase()}`,
    '',
    'SUBSCRIBER & REVENUE CORRELATION:',
    `--------------------------------------------------------------------------------`,
    `Linked Area Accounts:    ${subscriberCorrelation.totalSubscribers} subscribers`,
    `Active Online Accounts:  ${subscriberCorrelation.activeSubscribers} subscribers`,
    `Offline Accounts:        ${subscriberCorrelation.offlineSubscribers} subscribers`,
    `Sector Monthly Billed:   ${formatPKR(subscriberCorrelation.sectorMonthlyRevenue)}`,
    `Sector Outstanding Due:  ${formatPKR(subscriberCorrelation.sectorTotalDues)}`,
    `Revenue at Risk:         ${formatPKR(subscriberCorrelation.revenueAtRisk)}`,
    '',
    'RECOMMENDED ENGINEERING ACTION:',
    dynamics.status === PMD_CONSTANTS.STATUS.CRITICAL
      ? 'CRITICAL ALERT: Peak Maxwellian DGD breaches optical transponder receiver tolerance. High risk of inter-symbol interference and frame loss. Upgrade line transponder to coherent DSP with adaptive polarization tracking or re-route high-priority wavelength lambdas.'
      : dynamics.status === PMD_CONSTANTS.STATUS.WARNING
      ? 'WARNING: Elevated PMD penalty detected due to aerial environmental stress or aging cable birefringence. Monitor aerial pole tension and SOPMD stability.'
      : 'OPTIMAL: Optical PMD and DGD variance well within ITU-T G.650.2 margins with zero projected transponder bit slips.'
  ].join('\n');
}

/**
 * Initializes and wires the Optical PMD modal, controls, and SVG chart.
 */
export function setupPmdModal(state, options = {}) {
  const modal = document.getElementById('dashboardPmdModal');
  const openBtn = document.getElementById('dashboardOpenPmdModalBtn');
  const closeBtn = document.getElementById('dashboardPmdModalCloseBtn');

  const spanSelect = document.getElementById('pmdSpanSelect');
  const rateSelect = document.getElementById('pmdRateSelect');
  const envSelect = document.getElementById('pmdEnvSelect');
  const strainSlider = document.getElementById('pmdStrainSlider');
  const strainValPill = document.getElementById('pmdStrainVal');
  const resetBtn = document.getElementById('pmdResetBtn');

  // KPI elements
  const kpiSpanName = document.getElementById('pmdKpiSpanName');
  const kpiMeanDgd = document.getElementById('pmdKpiMeanDgd');
  const kpiPeakDgd = document.getElementById('pmdKpiPeakDgd');
  const kpiStatusBadge = document.getElementById('pmdStatusBadge');
  const kpiRevenueRisk = document.getElementById('pmdKpiRevenueRisk');

  // Chart wrap & Table
  const chartWrap = document.getElementById('pmdModalChartWrap');
  const spansTableBody = document.getElementById('pmdSpansTableBody');

  // Action buttons
  const filterAreaBtn = document.getElementById('pmdFilterAreaBtn');
  const copyReportBtn = document.getElementById('dashboardCopyPmdReportBtn');

  // Card chart
  const cardChart = document.getElementById('dashboardPmdChart');

  function renderView() {
    const metrics = calculatePmdMetrics(state);

    if (cardChart) {
      cardChart.innerHTML = renderPmdDiagramSvg(metrics, { compact: true });
    }

    if (!modal) return;

    if (kpiSpanName) {
      kpiSpanName.textContent = metrics.span.name.split(':')[0];
    }
    if (kpiMeanDgd) {
      kpiMeanDgd.textContent = `${metrics.dynamics.meanDgdPs} ps (OSNR -${metrics.dynamics.osnrPenaltyDb}dB)`;
      kpiMeanDgd.style.color = metrics.dynamics.osnrPenaltyDb < 1.0 ? '#10b981' : '#f59e0b';
    }
    if (kpiPeakDgd) {
      kpiPeakDgd.textContent = `${metrics.dynamics.peakDgdPs} ps (Tol ${metrics.dynamics.maxDgdTolerancePs}ps)`;
      kpiPeakDgd.style.color = metrics.dynamics.dgdMarginPs >= 0 ? '#38bdf8' : '#ef4444';
    }
    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = metrics.dynamics.status.toUpperCase();
      kpiStatusBadge.className = `sim-delta-badge badge-${
        metrics.dynamics.status === PMD_CONSTANTS.STATUS.CRITICAL
          ? 'danger'
          : metrics.dynamics.status === PMD_CONSTANTS.STATUS.WARNING
          ? 'warning'
          : 'success'
      }`;
    }
    if (kpiRevenueRisk) {
      kpiRevenueRisk.textContent = `${formatPKR(metrics.subscriberCorrelation.revenueAtRisk)} at risk`;
    }

    if (chartWrap) {
      chartWrap.innerHTML = renderPmdDiagramSvg(metrics, { compact: false });
    }

    if (spansTableBody) {
      spansTableBody.innerHTML = metrics.spansList
        .map(s => {
          const isSelected = s.id === metrics.span.id;
          const dyn = calculatePmdDynamics(s, metrics.bitrateKey, metrics.envConditionKey, 0);
          return `
            <tr class="${isSelected ? 'active-row' : ''}">
              <td><strong>${s.id.toUpperCase()}</strong></td>
              <td>${s.name.split(': ')[1] || s.name}</td>
              <td>${s.lengthKm} km</td>
              <td>${s.fiberType.split(' (')[0]}</td>
              <td>${s.pmdCoeffPsPerSqrtKm} ps/&radic;km</td>
              <td><strong>${dyn.meanDgdPs} ps</strong> (Peak ${dyn.peakDgdPs}ps)</td>
              <td>${isSelected ? '<span class="status-pill status-active">Monitored</span>' : '<span class="status-pill">Standby</span>'}</td>
            </tr>
          `;
        })
        .join('');
    }
  }

  // Populate Selects
  if (spanSelect) {
    spanSelect.innerHTML = SHAHDARA_PMD_SPANS.map(
      s => `<option value="${s.id}" ${s.id === currentSelectedSpanId ? 'selected' : ''}>${s.name}</option>`
    ).join('');
    spanSelect.onchange = e => {
      setPmdSelectedSpan(e.target.value);
      if (rateSelect) rateSelect.value = currentSelectedBitrate;
      if (envSelect) envSelect.value = currentSelectedEnv;
      renderView();
    };
  }

  if (rateSelect) {
    rateSelect.innerHTML = Object.entries(PMD_CONSTANTS.BITRATES).map(
      ([k, v]) => `<option value="${k}" ${k === currentSelectedBitrate ? 'selected' : ''}>${v.label}</option>`
    ).join('');
    rateSelect.onchange = e => {
      setPmdSelectedBitrate(e.target.value);
      renderView();
    };
  }

  if (envSelect) {
    envSelect.innerHTML = Object.entries(PMD_CONSTANTS.ENV_CONDITIONS).map(
      ([k, v]) => `<option value="${k}" ${k === currentSelectedEnv ? 'selected' : ''}>${v.label}</option>`
    ).join('');
    envSelect.onchange = e => {
      setPmdSelectedEnv(e.target.value);
      renderView();
    };
  }

  if (strainSlider) {
    strainSlider.value = currentInducedStrainPct;
    strainSlider.oninput = e => {
      setPmdInducedStrainPct(e.target.value);
      if (strainValPill) strainValPill.textContent = `${currentInducedStrainPct}%`;
      renderView();
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      resetPmdSimState();
      if (spanSelect) spanSelect.value = currentSelectedSpanId;
      if (rateSelect) rateSelect.value = currentSelectedBitrate;
      if (envSelect) envSelect.value = currentSelectedEnv;
      if (strainSlider) strainSlider.value = currentInducedStrainPct;
      if (strainValPill) strainValPill.textContent = `${currentInducedStrainPct}%`;
      renderView();
      if (typeof options.onToast === 'function') {
        options.onToast('Optical PMD simulation reset to baseline parameters.');
      }
    };
  }

  if (openBtn && modal) {
    openBtn.onclick = () => {
      renderView();
      if (typeof modal.showModal === 'function') {
        modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    };
  }

  if (closeBtn && modal) {
    closeBtn.onclick = () => {
      if (typeof modal.close === 'function') {
        modal.close();
      } else {
        modal.removeAttribute('open');
      }
    };
  }

  if (modal) {
    modal.onclick = e => {
      if (e.target === modal) {
        if (typeof modal.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    };
  }

  if (filterAreaBtn) {
    filterAreaBtn.onclick = () => {
      const metrics = calculatePmdMetrics(state);
      if (typeof options.onFilterArea === 'function') {
        options.onFilterArea(metrics.span.primaryArea);
        if (modal && typeof modal.close === 'function') modal.close();
        else if (modal) modal.removeAttribute('open');
        if (typeof options.onToast === 'function') {
          options.onToast(`Filtering subscribers in ${metrics.span.primaryArea}`);
        }
      }
    };
  }

  if (copyReportBtn) {
    copyReportBtn.onclick = async () => {
      const metrics = calculatePmdMetrics(state);
      const text = generatePmdReport(metrics);
      try {
        const cb = options.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
        if (cb?.writeText) {
          await cb.writeText(text);
          if (typeof options.onToast === 'function') {
            options.onToast('Optical PMD/DGD briefing copied to clipboard!');
          }
        } else if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
          window.prompt('Copy Optical PMD briefing:', text);
        }
      } catch (err) {
        if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
          window.prompt('Copy Optical PMD briefing:', text);
        }
      }
    };
  }

  // Initial draw
  renderView();
}
