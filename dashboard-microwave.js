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
const _flag=v=>_flagState(v)===true;
const _clean=v=>_canon(v);
const _isPlaceholder=v=>{if(typeof v!=='string'&&typeof v!=='number')return true;const s=_canonWord(v);if(s==='a'||s==='n')return false;if(/[\u0600-\u06FF]/.test(String(v)))return false;if(!s)return true;const set=new Set(['n/a','na','n.a','unknown','none','null','undefined','tbd','not available','no area','-','--']);if(set.has(s))return true;const parts=s.split(/\s*(?:\/|,|;|\|)\s*/).filter(Boolean);return parts.length>1&&parts.every(p=>set.has(p)||p==='n'||p==='a');};
const _area=v=>_isPlaceholder(v)?'':_canon(v);
const _plainObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const _safeGet=(o,k,fb)=>{try{if(!_plainObj(o)&&!Array.isArray(o))return fb;const v=o[k];return v===undefined?fb:v;}catch{return fb;}};
const _getterFailed=(o,k)=>{try{void o[k];return false;}catch{return true;}};
const _idKey=c=>{const id=_safeGet(c,'id',undefined);return _isPlaceholder(id)?null:_canon(id);};
const _safeText=(v,fb='')=>{if(typeof v!=='string'&&typeof v!=='number')return fb;const s=String(v).replace(/[\r\n]+/g,' ').trim();return s||fb;};
const _esc=v=>_safeText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const _fin=(v,f=0)=>{const n=_strictNum(v);return n===null?f:n};
const _own=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
const _cleanAreas=list=>{if(!Array.isArray(list))return [];const seen=new Set();const out=[];for(const a of list){const t=_safeText(a);if(!t||_isPlaceholder(t))continue;const k=_canon(t);if(seen.has(k))continue;seen.add(k);out.push(t);}return out;};
const _areaKeyOf=cust=>{if(_getterFailed(cust,'area'))return '';const area=_safeGet(cust,'area',undefined);if(!_isPlaceholder(area))return _canon(area);const mohalla=_safeGet(cust,'mohalla',undefined);if(!_isPlaceholder(mohalla))return _canon(mohalla);return '';};
const _statusState=(cust,missingActive=false)=>{if(_getterFailed(cust,'serviceStatus'))return 'neither';const raw=_safeGet(cust,'serviceStatus',undefined);if(raw===undefined||raw===null||raw==='')return missingActive?'active':'neither';if(typeof raw==='boolean')return 'neither';const s=_canonWord(raw);if(!s)return missingActive?'active':'neither';if(s.includes('/')||(s.includes('active')&&s.includes('offline')))return 'neither';if(['active','online','connected'].includes(s))return 'active';if(['offline','inactive','disconnected'].includes(s))return 'offline';return missingActive?'active':'neither';};
const _archivedState=cust=>{if(_getterFailed(cust,'archived')||_getterFailed(cust,'isArchived'))return null;let raw=_safeGet(cust,'archived',undefined);if(raw===undefined||raw===null)raw=_safeGet(cust,'isArchived',undefined);if(raw===undefined||raw===null)return false;return _flagState(raw);};
const _matchById=(list,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const exact=list.find(x=>x.id===v);if(exact)return exact;const key=_canon(v);if(!key)return null;const hits=list.filter(x=>_canon(x.id)===key);return hits.length===1?hits[0]:null;};
const _matchKey=(obj,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;if(_own(obj,v))return v;const key=_canon(v);if(!key)return null;const hits=Object.keys(obj).filter(k=>_canon(k)===key);return hits.length===1?hits[0]:null;};
const _sanNum=(v,min,max,fb)=>{if(v===undefined)return{value:fb,invalid:false};const n=_strictNum(v);if(n===null)return{value:fb,invalid:true};if(n<min)return{value:min,invalid:true};if(n>max)return{value:max,invalid:true};return{value:n,invalid:false};};
const _moneyVal=v=>{const n=_strictMoney(v);return(n===null||n>1000000)?null:n;};

/**
 * Microwave Wireless Backhaul Rain Fade Attenuation & Link Budget Forecast
 * Models Point-to-Point (PtP) wireless backhauls across the River Ravi and Shahdara towers,
 * incorporating ITU-R P.838 rain fade attenuation, Free Space Path Loss (FSPL),
 * 1st Fresnel zone clearance, dynamic adaptive modulation (QAM/QPSK),
 * link fade margin, and monsoon weather impairment forecasts.
 */

export const SHAHDARA_MICROWAVE_LINKS = [
  {
    id: 'station-to-vandala',
    name: 'Central Station POP to Vandala Water Tower Trunk',
    primaryArea: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town'],
    distanceKm: 3.8,
    carrierFreqGhz: 24.0, // 24 GHz ISM/PtP (airFiber 24HD)
    txPowerDbm: 20,
    txAntennaGainDbi: 33,
    rxAntennaGainDbi: 33,
    cableLossDb: 2.0,
    nominalThroughputMbps: 1024, // 1 Gbps Full Duplex
    sensitivityThresholdDbm: -71, // 256-QAM minimum sensitivity
    failoverThresholdDbm: -84, // QPSK modulation disconnect floor
    towerHeightTxM: 35,
    towerHeightRxM: 42,
    defaultRainRateMmH: 0
  },
  {
    id: 'station-to-saeed-park',
    name: 'Station Tower to Saeed Park Agricultural Silo',
    primaryArea: 'Saeed Park',
    aliasAreas: ['Saeed Park', 'Tariq Road'],
    distanceKm: 5.4,
    carrierFreqGhz: 11.0, // 11 GHz Licensed PtP (Mimosa B11)
    txPowerDbm: 24,
    txAntennaGainDbi: 28,
    rxAntennaGainDbi: 28,
    cableLossDb: 2.5,
    nominalThroughputMbps: 650,
    sensitivityThresholdDbm: -68,
    failoverThresholdDbm: -81,
    towerHeightTxM: 35,
    towerHeightRxM: 38,
    defaultRainRateMmH: 0
  },
  {
    id: 'chowk-to-riverfront',
    name: 'Shahdara Chowk to Riverfront Ravi Mast',
    primaryArea: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Ravi Riverfront'],
    distanceKm: 6.8, // Long cross-river reach
    carrierFreqGhz: 5.8, // 5 GHz UNII-3 (LTU Rocket / AF-5XHD)
    txPowerDbm: 27,
    txAntennaGainDbi: 30,
    rxAntennaGainDbi: 30,
    cableLossDb: 2.0,
    nominalThroughputMbps: 350,
    sensitivityThresholdDbm: -65,
    failoverThresholdDbm: -79,
    towerHeightTxM: 45,
    towerHeightRxM: 32,
    defaultRainRateMmH: 0
  },
  {
    id: 'jia-musa-micro-pop',
    name: 'Jia Musa Rooftop High-Capacity Micro-Backhaul',
    primaryArea: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Ghazi Park'],
    distanceKm: 1.8,
    carrierFreqGhz: 60.0, // 60 GHz V-Band (airFiber 60 LR with 5GHz failover)
    txPowerDbm: 18,
    txAntennaGainDbi: 38,
    rxAntennaGainDbi: 38,
    cableLossDb: 1.5,
    nominalThroughputMbps: 1800, // 1.8 Gbps Multi-Gigabit
    sensitivityThresholdDbm: -62,
    failoverThresholdDbm: -76,
    towerHeightTxM: 28,
    towerHeightRxM: 26,
    defaultRainRateMmH: 0
  },
  {
    id: 'begum-kot-interconnect',
    name: 'Begum Kot Industrial Ring Interconnect',
    primaryArea: 'Begum Kot',
    aliasAreas: ['Begum Kot', 'Sheikhupura Road'],
    distanceKm: 4.5,
    carrierFreqGhz: 11.0,
    txPowerDbm: 23,
    txAntennaGainDbi: 29,
    rxAntennaGainDbi: 29,
    cableLossDb: 2.2,
    nominalThroughputMbps: 500,
    sensitivityThresholdDbm: -69,
    failoverThresholdDbm: -82,
    towerHeightTxM: 36,
    towerHeightRxM: 30,
    defaultRainRateMmH: 0
  }
];

let selectedLinkId = 'station-to-vandala';
let simulatedRainRateMmH = 15; // Moderate rain by default
let simulatedFreqOverride = null; // null = use link default

export function getMicrowaveSelectedLink() {
  return selectedLinkId;
}

export function setMicrowaveSelectedLink(linkId) {
  const link = _matchById(SHAHDARA_MICROWAVE_LINKS, linkId);
  if (link) {
    selectedLinkId = link.id;
  }
}

export function getMicrowaveRainRate() {
  return simulatedRainRateMmH;
}

export function setMicrowaveRainRate(mmh) {
  const num = _strictNum(mmh);
  if (num !== null) {
    simulatedRainRateMmH = Math.max(0, Math.min(150, Math.round(num)));
  }
}

export function getMicrowaveFrequencyOverride() {
  return simulatedFreqOverride;
}

export function setMicrowaveFrequencyOverride(freq) {
  if (freq === null || freq === undefined || freq === '' || _canonWord(freq) === 'default') {
    simulatedFreqOverride = null;
  } else {
    const num = _strictNum(freq);
    if (num !== null && num > 0 && num <= 100) simulatedFreqOverride = num;
  }
}

function escapeXml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

/**
 * Calculates ITU-R P.838 rain fade attenuation coefficients (k, alpha) for given frequency (GHz)
 */
function getItuRainCoefficients(freqGhz) {
  // ITU-R P.838 approximation curve for vertical/horizontal polarization average
  if (freqGhz <= 6) {
    return { k: 0.00035, alpha: 1.25 };
  } else if (freqGhz <= 12) {
    return { k: 0.0185, alpha: 1.18 };
  } else if (freqGhz <= 18) {
    return { k: 0.065, alpha: 1.09 };
  } else if (freqGhz <= 28) {
    return { k: 0.155, alpha: 1.04 };
  } else if (freqGhz <= 42) {
    return { k: 0.38, alpha: 0.95 };
  } else if (freqGhz <= 65) {
    return { k: 0.78, alpha: 0.89 };
  } else {
    return { k: 1.15, alpha: 0.84 };
  }
}

/**
 * Computes RF link budget, free space path loss, rain attenuation, received signal level (RSL),
 * fade margin, adaptive modulation throughput, and subscriber revenue at risk.
 */
export function calculateMicrowaveLinkBudget(state, options = {}) {
  if (!_plainObj(options)) options = {};
  let _optInvalid = false;
  const _gv = (k, fb) => { try { const v = options[k]; return v === undefined ? fb : v; } catch { _optInvalid = true; return fb; } };
  const _linkRaw = _gv('linkId', undefined);
  const _linkMatched = _linkRaw === undefined ? null : _matchById(SHAHDARA_MICROWAVE_LINKS, _linkRaw);
  const link = _linkMatched || SHAHDARA_MICROWAVE_LINKS.find(l => l.id === selectedLinkId) || SHAHDARA_MICROWAVE_LINKS[0];
  const _rainOpt = _gv('rainRate', undefined);
  const _freqOpt = _gv('frequencyGhz', undefined);
  let _invalid = _optInvalid || (_linkRaw !== undefined && !_linkMatched);

  const _rainRaw = _strictNum(_rainOpt !== undefined ? _rainOpt : simulatedRainRateMmH);
  if (_rainRaw === null || _rainRaw < 0 || _rainRaw > 150) _invalid = true;
  const rainRate = Math.min(150, Math.max(0, _rainRaw ?? 0));
  const _freqRaw = _strictNum(_freqOpt !== undefined && _freqOpt !== null ? _freqOpt : (simulatedFreqOverride ?? link.carrierFreqGhz));
  if (_freqRaw === null || _freqRaw <= 0 || _freqRaw > 100) _invalid = true;
  const freqGhz = (_freqRaw !== null && _freqRaw > 0 && _freqRaw <= 100) ? _freqRaw : link.carrierFreqGhz;

  // 1. Free Space Path Loss (FSPL): FSPL = 20*log10(d) + 20*log10(f) + 92.45
  const dKm = link.distanceKm;
  const fsplDb = (20 * Math.log10(dKm)) + (20 * Math.log10(freqGhz)) + 92.45;

  // 2. Atmospheric & Oxygen Absorption Gas Loss: ~0.02 dB/km at 5GHz, up to 15 dB/km at 60GHz O2 line
  let atmosphericGasCoeffDbKm = 0.04;
  if (freqGhz >= 55 && freqGhz <= 65) {
    // 60 GHz Oxygen absorption peak
    atmosphericGasCoeffDbKm = 14.5;
  } else if (freqGhz >= 20 && freqGhz <= 26) {
    atmosphericGasCoeffDbKm = 0.18; // Water vapor resonance peak
  }
  const gasLossDb = atmosphericGasCoeffDbKm * dKm;

  // 3. ITU-R P.838 Specific Rain Attenuation: gamma_R = k * (R ^ alpha) [dB/km]
  const { k, alpha } = getItuRainCoefficients(freqGhz);
  const specificRainAttenuationDbKm = rainRate > 0 ? (k * Math.pow(rainRate, alpha)) : 0;

  // Effective path reduction factor (ITU-R P.530 path length reduction factor)
  const d0 = 35 * Math.exp(-0.015 * rainRate);
  const pathReductionFactor = 1 / (1 + (dKm / Math.max(1, d0)));
  const totalRainAttenuationDb = specificRainAttenuationDbKm * dKm * pathReductionFactor;

  // 4. Total Received Signal Level (RSL) in dBm:
  // RSL = P_tx + G_tx + G_rx - L_cable - FSPL - GasLoss - RainLoss
  const clearSkyRslDbm = link.txPowerDbm + link.txAntennaGainDbi + link.rxAntennaGainDbi - link.cableLossDb - fsplDb - gasLossDb;
  const actualRslDbm = clearSkyRslDbm - totalRainAttenuationDb;

  // 5. Fade Margin (dB) above threshold:
  const clearSkyFadeMarginDb = clearSkyRslDbm - link.sensitivityThresholdDbm;
  const actualFadeMarginDb = actualRslDbm - link.sensitivityThresholdDbm;
  const disconnectMarginDb = actualRslDbm - link.failoverThresholdDbm;

  // 6. 1st Fresnel Zone Radius at mid-span: R1 = 17.32 * sqrt((d/2 * d/2) / (f * d)) = 8.66 * sqrt(d / f)
  const midFresnelRadiusMeters = 8.66 * Math.sqrt(dKm / freqGhz);

  // 7. Dynamic Adaptive Modulation & Throughput Realization
  let modulationScheme = '256-QAM / 1024-QAM';
  let modulationEfficiencyPercent = 100;
  let statusTier = 'optimal';
  let statusLabel = 'FULL CAPACITY (EXCELLENT)';
  let statusBadgeClass = 'badge-success';
  let diagnosticNotes = 'Link is operating at peak modulation with robust fade headroom.';

  if (actualRslDbm < link.failoverThresholdDbm) {
    modulationScheme = 'OUTAGE / LINK DISCONNECTED';
    modulationEfficiencyPercent = 0;
    statusTier = 'critical';
    statusLabel = 'MONSOON RAIN OUTAGE';
    statusBadgeClass = 'badge-danger';
    diagnosticNotes = `Rain fade attenuation (${totalRainAttenuationDb.toFixed(1)} dB) exceeds link budget. Signal (${actualRslDbm.toFixed(1)} dBm) is below hardware sensitivity (${link.failoverThresholdDbm} dBm).`;
  } else if (actualFadeMarginDb < 0) {
    modulationScheme = 'QPSK (Failover Low-Rate)';
    modulationEfficiencyPercent = 25;
    statusTier = 'critical';
    statusLabel = 'SEVERE DEGRADATION (QPSK)';
    statusBadgeClass = 'badge-danger';
    diagnosticNotes = `Link dropped to minimum modulation QPSK. Throughput heavily throttled to 25% due to heavy ${rainRate} mm/h precipitation.`;
  } else if (actualFadeMarginDb < 10) {
    modulationScheme = '16-QAM (Rain Constrained)';
    modulationEfficiencyPercent = 55;
    statusTier = 'warning';
    statusLabel = 'RAIN FADE THROTTLED (16-QAM)';
    statusBadgeClass = 'badge-warning';
    diagnosticNotes = `Fade margin narrowed to ${actualFadeMarginDb.toFixed(1)} dB. Adaptive modulation stepped down to protect packet integrity.`;
  } else if (actualFadeMarginDb < 20) {
    modulationScheme = '64-QAM (Sub-Optimal)';
    modulationEfficiencyPercent = 80;
    statusTier = 'elevated';
    statusLabel = 'MODERATE FADE (64-QAM)';
    statusBadgeClass = 'badge-warning';
    diagnosticNotes = `Minor rain fade detected; throughput maintained at 80% nominal speed.`;
  }

  if (_invalid && statusTier === 'optimal') {
    statusTier = 'warning'; statusLabel = 'INVALID INPUT — LINK NOT CERTIFIED'; statusBadgeClass = 'badge-warning';
    diagnosticNotes = 'Invalid rain/frequency/link input — link budget cannot be certified healthy.';
    modulationScheme = '16-QAM (Rain Constrained)'; modulationEfficiencyPercent = 55;
  }
  const effectiveThroughputMbps = Math.round((link.nominalThroughputMbps * modulationEfficiencyPercent) / 100);

  // 8. Ledger Integration & Customer Impact
  const customers = _plainObj(state) && Array.isArray(_safeGet(state, 'customers', [])) ? _safeGet(state, 'customers', []) : [];
  const linkAreasSet = new Set(link.aliasAreas.map(_area).filter(Boolean));

  let totalAreaCustomers = 0;
  let activeSubscribers = 0;
  let offlineSubscribers = 0;
  let totalMonthlyBilledPkr = 0;

  const _seenCust = new Set();
  for (const c of customers) {
    if (!_plainObj(c)) continue;
    if (_getterFailed(c, 'id') || _getterFailed(c, 'archived') || _getterFailed(c, 'isArchived') || _getterFailed(c, 'area') || _getterFailed(c, 'mohalla') || _getterFailed(c, 'status') || _getterFailed(c, 'serviceStatus') || _getterFailed(c, 'monthlyRate') || _getterFailed(c, 'packageRate')) continue;
    if (_archivedState(c) !== false) continue;
    const _cid = _idKey(c);
    if (_cid) { if (_seenCust.has(_cid)) continue; _seenCust.add(_cid); }
    if (!linkAreasSet.has(_areaKeyOf(c))) continue;
    totalAreaCustomers++;
    const _st = _statusState(c, true);
    if (_st === 'offline') offlineSubscribers++; else if (_st === 'active') activeSubscribers++;
    const _rateRaw = _safeGet(c, 'monthlyRate', undefined);
    const monthlyRate = _moneyVal(_rateRaw !== undefined && _rateRaw !== null ? _rateRaw : _safeGet(c, 'packageRate', 0));
    if (monthlyRate !== null) totalMonthlyBilledPkr += monthlyRate;
  }

  const revenueAtRiskPkr = statusTier === 'critical'
    ? totalMonthlyBilledPkr
    : statusTier === 'warning'
      ? Math.round(totalMonthlyBilledPkr * 0.60)
      : Math.round(totalMonthlyBilledPkr * 0.15);

  // 9. Fleet Summary for all Shahdara Wireless Links
  const fleetSummary = SHAHDARA_MICROWAVE_LINKS.map(l => {
    const fGhz = l.id === link.id ? freqGhz : l.carrierFreqGhz;
    const fspl = (20 * Math.log10(l.distanceKm)) + (20 * Math.log10(fGhz)) + 92.45;
    let gas = 0.04;
    if (fGhz >= 55 && fGhz <= 65) gas = 14.5;
    else if (fGhz >= 20 && fGhz <= 26) gas = 0.18;
    const gasL = gas * l.distanceKm;

    const coef = getItuRainCoefficients(fGhz);
    const gamma = rainRate > 0 ? (coef.k * Math.pow(rainRate, coef.alpha)) : 0;
    const red = 1 / (1 + (l.distanceKm / Math.max(1, 35 * Math.exp(-0.015 * rainRate))));
    const rainLoss = gamma * l.distanceKm * red;

    const clearRsl = l.txPowerDbm + l.txAntennaGainDbi + l.rxAntennaGainDbi - l.cableLossDb - fspl - gasL;
    const curRsl = clearRsl - rainLoss;
    const fMargin = curRsl - l.sensitivityThresholdDbm;

    let tier = 'optimal';
    if (curRsl < l.failoverThresholdDbm) tier = 'critical';
    else if (fMargin < 0) tier = 'critical';
    else if (fMargin < 10) tier = 'warning';
    else if (fMargin < 20) tier = 'elevated';

    return {
      linkId: l.id,
      name: l.name,
      primaryArea: l.primaryArea,
      distanceKm: l.distanceKm,
      frequencyGhz: fGhz,
      clearSkyRslDbm: Number(clearRsl.toFixed(1)),
      actualRslDbm: Number(curRsl.toFixed(1)),
      rainAttenuationDb: Number(rainLoss.toFixed(1)),
      fadeMarginDb: Number(fMargin.toFixed(1)),
      statusTier: tier
    };
  });

  return {
    link,
    invalid: _invalid,
    inputs: {
      rainRateMmH: rainRate,
      carrierFreqGhz: freqGhz
    },
    budget: {
      distanceKm: dKm,
      carrierFreqGhz: freqGhz,
      fsplDb: Number(fsplDb.toFixed(1)),
      gasLossDb: Number(gasLossDb.toFixed(1)),
      specificRainAttenuationDbKm: Number(specificRainAttenuationDbKm.toFixed(2)),
      totalRainAttenuationDb: Number(totalRainAttenuationDb.toFixed(1)),
      clearSkyRslDbm: Number(clearSkyRslDbm.toFixed(1)),
      actualRslDbm: Number(actualRslDbm.toFixed(1)),
      clearSkyFadeMarginDb: Number(clearSkyFadeMarginDb.toFixed(1)),
      actualFadeMarginDb: Number(actualFadeMarginDb.toFixed(1)),
      disconnectMarginDb: Number(disconnectMarginDb.toFixed(1)),
      midFresnelRadiusMeters: Number(midFresnelRadiusMeters.toFixed(1)),
      modulationScheme,
      modulationEfficiencyPercent,
      effectiveThroughputMbps
    },
    risk: {
      invalid: _invalid,
      statusTier,
      statusLabel,
      statusBadgeClass,
      diagnosticNotes
    },
    ledger: {
      totalAreaCustomers,
      activeSubscribers,
      offlineSubscribers,
      totalMonthlyBilledPkr,
      revenueAtRiskPkr
    },
    fleetSummary
  };
}

/**
 * Pure client-side SVG diagram illustrating PtP microwave tower antennas,
 * Fresnel ellipsoid beam envelope, rainfall precipitation curtain,
 * and real-time signal RSSI bar gauge.
 */
export function renderMicrowaveLinkSvg(data) {
  if (!_plainObj(data)) return `<div class="chart-empty-state"><p>No microwave link budget data available.</p></div>`;
  let _invalid = false;
  const _gv = (o, k, fb) => { try { const v = o[k]; return v === undefined ? fb : v; } catch { _invalid = true; return fb; } };
  const _num = (o, k, min, max, fb) => { const r = _sanNum(_gv(o, k, undefined), min, max, fb); if (r.invalid) _invalid = true; return r.value; };
  const _link0 = _gv(data, 'link', null);
  const _budget0 = _gv(data, 'budget', null);
  if (!_plainObj(_link0) || !_plainObj(_budget0)) {
    return `<div class="chart-empty-state"><p>No microwave link budget data available.</p></div>`;
  }
  if (_gv(data, 'invalid', false) === true) _invalid = true;
  const link = { name: _safeText(_gv(_link0, 'name', undefined), 'Unknown link'),
    distanceKm: _num(_link0, 'distanceKm', 0, 1000, 0) };
  const _inputs0 = _plainObj(_gv(data, 'inputs', {})) ? _gv(data, 'inputs', {}) : {};
  const inputs = { rainRateMmH: _num(_inputs0, 'rainRateMmH', 0, 150, 0) };
  const budget = { midFresnelRadiusMeters: _num(_budget0, 'midFresnelRadiusMeters', 0, 100, 0),
    totalRainAttenuationDb: _num(_budget0, 'totalRainAttenuationDb', 0, 200, 0),
    actualRslDbm: _num(_budget0, 'actualRslDbm', -200, 50, 0),
    actualFadeMarginDb: _num(_budget0, 'actualFadeMarginDb', -200, 200, 0) };
  const _risk0 = _plainObj(_gv(data, 'risk', {})) ? _gv(data, 'risk', {}) : {};
  if (_gv(_risk0, 'invalid', false) === true) _invalid = true;
  let _tier = budget.actualFadeMarginDb < 0 ? 'critical'
    : budget.actualFadeMarginDb < 10 ? 'warning'
    : budget.actualFadeMarginDb < 20 ? 'elevated' : 'optimal';
  if (_invalid && (_tier === 'optimal' || _tier === 'elevated')) _tier = 'warning';
  const _writtenTier = _canonWord(_gv(_risk0, 'statusTier', ''));
  const _derivedLabel = _tier === 'critical' ? 'CRITICAL — LINK NOT CERTIFIED'
    : _tier === 'warning' ? 'INVALID INPUT — LINK NOT CERTIFIED'
    : _tier === 'elevated' ? 'MODERATE FADE (64-QAM)' : 'FULL CAPACITY (EXCELLENT)';
  const risk = { statusTier: _tier,
    statusLabel: (!_invalid && _writtenTier === _tier)
      ? _safeText(_gv(_risk0, 'statusLabel', undefined), _derivedLabel) : _derivedLabel };
  const width = 680;
  const height = 310;

  const groundY = 250;
  const towerLeftX = 110;
  const towerRightX = 570;
  const antennaLeftY = 120;
  const antennaRightY = 115;
  const midX = (towerLeftX + towerRightX) / 2;
  const midY = (antennaLeftY + antennaRightY) / 2;

  // Fresnel zone height scaling (meters to pixels)
  const fresnelRadiusPx = Math.min(65, Math.max(18, budget.midFresnelRadiusMeters * 3.5));

  // Visual rain opacity and slant particles
  const rainDropsCount = Math.min(24, Math.max(0, Math.round(inputs.rainRateMmH / 4)));
  let rainLinesSvg = '';
  for (let i = 0; i < rainDropsCount; i++) {
    const rx = 180 + (i * 16) + (i % 3 * 7);
    const ry = 40 + (i % 5 * 22);
    rainLinesSvg += `
      <line x1="${rx}" y1="${ry}" x2="${rx - 14}" y2="${ry + 28}" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round" opacity="0.75" />
    `;
  }

  // Beam color based on risk tier
  let beamStroke = '#38bdf8';
  let beamFill = 'rgba(56, 189, 248, 0.14)';
  if (risk.statusTier === 'critical') {
    beamStroke = '#ef4444';
    beamFill = 'rgba(239, 68, 68, 0.16)';
  } else if (risk.statusTier === 'warning') {
    beamStroke = '#f59e0b';
    beamFill = 'rgba(245, 158, 11, 0.14)';
  } else if (risk.statusTier === 'elevated') {
    beamStroke = '#eab308';
    beamFill = 'rgba(234, 179, 8, 0.12)';
  }

  return `
    <svg viewBox="0 0 ${width} ${height}" class="microwave-svg" dir="ltr" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Microwave Wireless Backhaul Rain Fade Diagram">
      <defs>
        <linearGradient id="mwSkyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
        <linearGradient id="towerGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#475569" />
          <stop offset="50%" stop-color="#94a3b8" />
          <stop offset="100%" stop-color="#334155" />
        </linearGradient>
      </defs>

      <!-- Sky Background -->
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#mwSkyGrad)" rx="8" />

      <!-- Rain Precipitation Animation Layer -->
      <g class="rain-precipitation">
        ${rainLinesSvg}
        <text x="180" y="50" fill="#38bdf8" font-size="11" font-weight="700">PRECIPITATION: ${inputs.rainRateMmH} mm/h (Fade Loss: -${budget.totalRainAttenuationDb} dB)</text>
      </g>

      <!-- Ground Terrain & River Ravi Base -->
      <rect x="20" y="${groundY}" width="${width - 40}" height="${height - groundY - 10}" fill="#0f172a" rx="2" />
      <line x1="20" y1="${groundY}" x2="${width - 20}" y2="${groundY}" stroke="#475569" stroke-width="2.5" />
      <text x="32" y="${groundY + 22}" fill="#94a3b8" font-size="11" font-weight="600">Shahdara / Ravi River Basin Ground Elevation</text>

      <!-- 1st Fresnel Zone Ellipsoid Envelope -->
      <ellipse cx="${midX}" cy="${midY}" rx="${(towerRightX - towerLeftX) / 2 - 10}" ry="${fresnelRadiusPx}" fill="${beamFill}" stroke="${beamStroke}" stroke-width="1.8" stroke-dasharray="6,4" />

      <!-- Direct PtP Microwave Line-of-Sight Beam Core -->
      <line x1="${towerLeftX}" y1="${antennaLeftY}" x2="${towerRightX}" y2="${antennaRightY}" stroke="${beamStroke}" stroke-width="3" stroke-linecap="round" />
      <line x1="${towerLeftX}" y1="${antennaLeftY}" x2="${towerRightX}" y2="${antennaRightY}" stroke="#ffffff" stroke-width="1" stroke-dasharray="4,4" opacity="0.8" />

      <!-- Left Transmit Lattice Mast Tower -->
      <g class="tower-tx">
        <polygon points="${towerLeftX - 16},${groundY} ${towerLeftX + 16},${groundY} ${towerLeftX + 5},${antennaLeftY - 15} ${towerLeftX - 5},${antennaLeftY - 15}" fill="url(#towerGrad)" opacity="0.85" />
        <!-- Antenna Mast Pole -->
        <rect x="${towerLeftX - 3}" y="${antennaLeftY - 22}" width="6" height="30" fill="#64748b" />
        <!-- Parabolic Dish Antenna (facing right) -->
        <path d="M ${towerLeftX + 4} ${antennaLeftY - 12} C ${towerLeftX - 6} ${antennaLeftY} ${towerLeftX - 6} ${antennaLeftY} ${towerLeftX + 4} ${antennaLeftY + 12} Z" fill="#0284c7" stroke="#e0f2fe" stroke-width="1.5" />
        <circle cx="${towerLeftX + 6}" cy="${antennaLeftY}" r="3" fill="#f8fafc" />
        <text x="${towerLeftX}" y="${groundY + 36}" fill="#cbd5e1" font-size="10" font-weight="600" text-anchor="middle">Tx Tower (35m)</text>
      </g>

      <!-- Right Receive Lattice Mast Tower -->
      <g class="tower-rx">
        <polygon points="${towerRightX - 16},${groundY} ${towerRightX + 16},${groundY} ${towerRightX + 5},${antennaRightY - 15} ${towerRightX - 5},${antennaRightY - 15}" fill="url(#towerGrad)" opacity="0.85" />
        <!-- Antenna Mast Pole -->
        <rect x="${towerRightX - 3}" y="${antennaRightY - 22}" width="6" height="30" fill="#64748b" />
        <!-- Parabolic Dish Antenna (facing left) -->
        <path d="M ${towerRightX - 4} ${antennaRightY - 12} C ${towerRightX + 6} ${antennaRightY} ${towerRightX + 6} ${antennaRightY} ${towerRightX - 4} ${antennaRightY + 12} Z" fill="#0284c7" stroke="#e0f2fe" stroke-width="1.5" />
        <circle cx="${towerRightX - 6}" cy="${antennaRightY}" r="3" fill="#f8fafc" />
        <text x="${towerRightX}" y="${groundY + 36}" fill="#cbd5e1" font-size="10" font-weight="600" text-anchor="middle">Rx Tower (${link.distanceKm} km)</text>
      </g>

      <!-- Fresnel Zone Dimension Tag (Center) -->
      <g class="fresnel-tag">
        <line x1="${midX}" y1="${midY - fresnelRadiusPx}" x2="${midX}" y2="${midY + fresnelRadiusPx}" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="3,3" />
        <rect x="${midX - 70}" y="${midY - 11}" width="140" height="22" fill="#0f172a" rx="4" stroke="#475569" stroke-width="1" />
        <text x="${midX}" y="${midY + 4}" fill="#f1f5f9" font-size="10" font-weight="700" text-anchor="middle">Fresnel R1: ${budget.midFresnelRadiusMeters}m</text>
      </g>

      <!-- Status Header Callout (Top Left) -->
      <g class="header-callouts" transform="translate(16, 16)">
        <rect x="0" y="0" width="230" height="42" fill="#0f172a" opacity="0.94" rx="6" stroke="#334155" stroke-width="1" />
        <text x="10" y="16" fill="#94a3b8" font-size="9.5" font-weight="700" letter-spacing="0.5">LINK AVAILABILITY STATUS</text>
        <circle cx="16" cy="30" r="5" fill="${risk.statusTier === 'critical' ? '#ef4444' : risk.statusTier === 'warning' ? '#f59e0b' : '#10b981'}" />
        <text x="26" y="34" fill="#ffffff" font-size="11" font-weight="700">${escapeXml(risk.statusLabel)}</text>
      </g>

      <!-- RF Signal RSSI & Margin Callout (Top Right) -->
      <g class="rf-callouts" transform="translate(${width - 220}, 16)">
        <rect x="0" y="0" width="204" height="42" fill="#0f172a" opacity="0.94" rx="6" stroke="#334155" stroke-width="1" />
        <text x="10" y="16" fill="#94a3b8" font-size="9.5" font-weight="700" letter-spacing="0.5">RECEIVED RSSI &amp; MARGIN</text>
        <text x="10" y="34" fill="#f8fafc" font-size="12" font-weight="700">${budget.actualRslDbm} dBm <tspan font-size="10.5" font-weight="600" fill="${budget.actualFadeMarginDb < 10 ? '#ef4444' : '#34d399'}">(Fade Margin: +${budget.actualFadeMarginDb} dB)</tspan></text>
      </g>
    </svg>
  `;
}

/**
 * Formats an executive telecom outside-plant microwave RF audit report.
 */
export function generateMicrowaveBriefingReport(data, referenceDate = new Date()) {
  if (!_plainObj(data)) return 'No microwave link budget data available.';
  let _invalid = false;
  const _gv = (o, k, fb) => { try { const v = o[k]; return v === undefined ? fb : v; } catch { _invalid = true; return fb; } };
  const _num = (o, k, min, max, fb) => { const r = _sanNum(_gv(o, k, undefined), min, max, fb); if (r.invalid) _invalid = true; return r.value; };
  const _link0 = _gv(data, 'link', null);
  const _budget0 = _gv(data, 'budget', null);
  const _risk0 = _gv(data, 'risk', null);
  const _ledger0 = _gv(data, 'ledger', null);
  const _inputs0 = _gv(data, 'inputs', null);
  if (!_plainObj(_link0) || !_plainObj(_budget0) || !_plainObj(_risk0) || !_plainObj(_ledger0) || !_plainObj(_inputs0)) return 'No microwave link budget data available.';
  if (_gv(data, 'invalid', false) === true || _gv(_risk0, 'invalid', false) === true) _invalid = true;
  const link = { name: _safeText(_gv(_link0, 'name', undefined), 'Unknown link'),
    primaryArea: _safeText(_gv(_link0, 'primaryArea', undefined), '-'),
    aliasAreas: _cleanAreas(_gv(_link0, 'aliasAreas', [])),
    distanceKm: _num(_link0, 'distanceKm', 0, 1000, 0),
    towerHeightTxM: _num(_link0, 'towerHeightTxM', 0, 500, 0),
    towerHeightRxM: _num(_link0, 'towerHeightRxM', 0, 500, 0),
    txPowerDbm: _num(_link0, 'txPowerDbm', -50, 100, 0),
    txAntennaGainDbi: _num(_link0, 'txAntennaGainDbi', 0, 100, 0),
    rxAntennaGainDbi: _num(_link0, 'rxAntennaGainDbi', 0, 100, 0),
    cableLossDb: _num(_link0, 'cableLossDb', 0, 100, 0),
    sensitivityThresholdDbm: _num(_link0, 'sensitivityThresholdDbm', -200, 0, -71),
    failoverThresholdDbm: _num(_link0, 'failoverThresholdDbm', -200, 0, -84),
    nominalThroughputMbps: _num(_link0, 'nominalThroughputMbps', 0, 1000000, 0) };
  const inputs = { rainRateMmH: _num(_inputs0, 'rainRateMmH', 0, 150, 0) };
  const budget = { carrierFreqGhz: _num(_budget0, 'carrierFreqGhz', 0, 100, 0),
    fsplDb: _num(_budget0, 'fsplDb', 0, 500, 0), gasLossDb: _num(_budget0, 'gasLossDb', 0, 500, 0),
    specificRainAttenuationDbKm: _num(_budget0, 'specificRainAttenuationDbKm', 0, 500, 0),
    totalRainAttenuationDb: _num(_budget0, 'totalRainAttenuationDb', 0, 500, 0),
    clearSkyRslDbm: _num(_budget0, 'clearSkyRslDbm', -200, 100, 0),
    actualRslDbm: _num(_budget0, 'actualRslDbm', -200, 100, 0),
    clearSkyFadeMarginDb: _num(_budget0, 'clearSkyFadeMarginDb', -200, 200, 0),
    actualFadeMarginDb: _num(_budget0, 'actualFadeMarginDb', -200, 200, 0),
    midFresnelRadiusMeters: _num(_budget0, 'midFresnelRadiusMeters', 0, 100, 0),
    modulationScheme: _safeText(_gv(_budget0, 'modulationScheme', undefined), 'Unknown'),
    modulationEfficiencyPercent: _num(_budget0, 'modulationEfficiencyPercent', 0, 100, 0),
    effectiveThroughputMbps: _num(_budget0, 'effectiveThroughputMbps', 0, 1000000, 0) };
  let _tier = budget.actualFadeMarginDb < 0 ? 'critical'
    : budget.actualFadeMarginDb < 10 ? 'warning'
    : budget.actualFadeMarginDb < 20 ? 'elevated' : 'optimal';
  if (_invalid && (_tier === 'optimal' || _tier === 'elevated')) _tier = 'warning';
  const _writtenTier = _canonWord(_gv(_risk0, 'statusTier', ''));
  const _derivedLabel = _tier === 'critical' ? 'CRITICAL — LINK NOT CERTIFIED'
    : _tier === 'warning' ? 'INVALID INPUT — LINK NOT CERTIFIED'
    : _tier === 'elevated' ? 'MODERATE FADE (64-QAM)' : 'FULL CAPACITY (EXCELLENT)';
  const risk = { statusTier: _tier,
    statusLabel: (!_invalid && _writtenTier === _tier)
      ? _safeText(_gv(_risk0, 'statusLabel', undefined), _derivedLabel) : _derivedLabel,
    diagnosticNotes: (!_invalid && _writtenTier === _tier)
      ? _safeText(_gv(_risk0, 'diagnosticNotes', undefined), 'Link budget assessed from fade margin evidence.')
      : 'Invalid or critical link evidence — written status cannot certify this link healthy.' };
  const ledger = { totalAreaCustomers: Math.round(_num(_ledger0, 'totalAreaCustomers', 0, 1000000, 0)),
    activeSubscribers: Math.round(_num(_ledger0, 'activeSubscribers', 0, 1000000, 0)),
    offlineSubscribers: Math.round(_num(_ledger0, 'offlineSubscribers', 0, 1000000, 0)),
    totalMonthlyBilledPkr: _num(_ledger0, 'totalMonthlyBilledPkr', 0, 100000000, 0),
    revenueAtRiskPkr: _num(_ledger0, 'revenueAtRiskPkr', 0, 100000000, 0) };
  const _fleet0 = Array.isArray(_gv(data, 'fleetSummary', [])) ? _gv(data, 'fleetSummary', []) : [];
  const fleetSummary = _fleet0.filter(f => _plainObj(f)).map(f => {
    const fadeMarginDb = _num(f, 'fadeMarginDb', -200, 200, 0);
    return { name: _safeText(_gv(f, 'name', undefined), 'Unknown route'),
      distanceKm: _num(f, 'distanceKm', 0, 1000, 0),
      frequencyGhz: _num(f, 'frequencyGhz', 0, 100, 0),
      clearSkyRslDbm: _num(f, 'clearSkyRslDbm', -200, 100, 0),
      actualRslDbm: _num(f, 'actualRslDbm', -200, 100, 0),
      rainAttenuationDb: _num(f, 'rainAttenuationDb', 0, 500, 0),
      fadeMarginDb,
      statusTier: fadeMarginDb < 0 ? 'critical' : fadeMarginDb < 10 ? 'warning' : fadeMarginDb < 20 ? 'elevated' : 'optimal' };
  });
  const dateStr = (referenceDate instanceof Date && Number.isFinite(referenceDate.getTime()))
    ? referenceDate.toISOString().slice(0, 19).replace('T', ' ')
    : _safeText(referenceDate, 'invalid date');

  let out = `# SHAHDARA ISP RF ENGINEERING BRIEFING: MICROWAVE RAIN FADE AUDIT\n`;
  out += `Generated: ${dateStr} PKT | Outside Plant Microwave Transmission Division\n\n`;

  out += `## 1. MONITORED PT-TO-PT BACKHAUL: ${link.name.toUpperCase()}\n`;
  out += `- Service Areas Connected: ${link.primaryArea} (${link.aliasAreas.join(', ')})\n`;
  out += `- Path Length: ${link.distanceKm} km | Carrier Frequency: ${budget.carrierFreqGhz} GHz\n`;
  out += `- Tower Heights: Tx ${link.towerHeightTxM}m (Central Hub), Rx ${link.towerHeightRxM}m (Remote Mast)\n`;
  out += `- RF Hardware: Tx Power +${link.txPowerDbm} dBm, Antennas ${link.txAntennaGainDbi} dBi / ${link.rxAntennaGainDbi} dBi, Cable Loss ${link.cableLossDb} dB\n`;
  out += `- Sensitivity Floor: ${link.sensitivityThresholdDbm} dBm (Disconnect: ${link.failoverThresholdDbm} dBm)\n\n`;

  out += `## 2. RF LINK BUDGET & ITU-R P.838 ATTENUATION\n`;
  out += `- Free Space Path Loss (FSPL): ${budget.fsplDb} dB\n`;
  out += `- Atmospheric Gas Absorption: ${budget.gasLossDb} dB\n`;
  out += `- Specific Rain Attenuation: ${budget.specificRainAttenuationDbKm} dB/km (Precipitation: ${inputs.rainRateMmH} mm/h)\n`;
  out += `- Total Rain Fade Loss: -${budget.totalRainAttenuationDb} dB\n`;
  out += `- Clear-Sky RSL: ${budget.clearSkyRslDbm} dBm (Fade Margin: +${budget.clearSkyFadeMarginDb} dB)\n`;
  out += `- Current Received RSL: ${budget.actualRslDbm} dBm (Fade Margin: +${budget.actualFadeMarginDb} dB)\n`;
  out += `- 1st Fresnel Zone Radius: ${budget.midFresnelRadiusMeters} meters mid-span\n`;
  out += `- Active Adaptive Modulation: ${budget.modulationScheme} (${budget.modulationEfficiencyPercent}% capacity)\n`;
  out += `- Effective Link Throughput: ${budget.effectiveThroughputMbps} Mbps / ${link.nominalThroughputMbps} Mbps nominal\n`;
  out += `- Operational Assessment: ${risk.statusLabel}\n`;
  out += `- Technical Notes: ${risk.diagnosticNotes}\n\n`;

  out += `## 3. SUBSCRIBER & REVENUE IMPACT\n`;
  out += `- Customers Backhauled by Route: ${ledger.totalAreaCustomers} (${ledger.activeSubscribers} Active, ${ledger.offlineSubscribers} Offline)\n`;
  out += `- Sector Monthly Revenue: ${formatPKR(ledger.totalMonthlyBilledPkr)}\n`;
  out += `- Monthly Revenue at Immediate Fade Risk: ${formatPKR(ledger.revenueAtRiskPkr)}\n\n`;

  out += `## 4. SHAHDARA WIRELESS FLEET LINK BUDGET REGISTER\n`;
  out += `| Microwave Route | Dist (km) | Freq (GHz) | Clear RSL | Rain RSL | Rain Fade | Margin | Status |\n`;
  out += `|---|---|---|---|---|---|---|---|\n`;
  for (const f of fleetSummary) {
    const stat = f.statusTier === 'critical' ? '🔴 CRITICAL' : f.statusTier === 'warning' ? '🟠 THROTTLED' : f.statusTier === 'elevated' ? '🟡 ELEVATED' : '🟢 OPTIMAL';
    out += `| ${f.name} | ${f.distanceKm} km | ${f.frequencyGhz} GHz | ${f.clearSkyRslDbm} dBm | ${f.actualRslDbm} dBm | -${f.rainAttenuationDb} dB | +${f.fadeMarginDb} dB | ${stat} |\n`;
  }

  out += `\n## 5. RECOMMENDED MONSOON MITIGATION ACTIONS\n`;
  if (budget.actualFadeMarginDb < 0) {
    out += `1. [CRITICAL OUTAGE RISK] Activate redundant terrestrial optical fiber failover or 5 GHz lower-frequency backup path.\n`;
    out += `2. Enable hitless adaptive modulation (AMR) down to QPSK to prevent complete session teardown during peak cloudbursts.\n`;
  } else if (budget.actualFadeMarginDb < 15) {
    out += `1. Monitor monsoon rain squalls via live radar; ensure battery backup holds radio transceiver voltages stable.\n`;
    out += `2. Plan dry-season upgrade to 3-foot high-gain shroud antennas (+3 dBi) to boost clear-sky fade margin.\n`;
  } else {
    out += `1. RF link budget has ample fade margin headroom (+${budget.actualFadeMarginDb} dB) capable of absorbing heavy monsoon rainfall.\n`;
    out += `2. Routine quarterly alignment of tower radomes and sealant inspection.\n`;
  }

  return out;
}

/**
 * Sets up event listeners, sliders, and modal interaction for the microwave backhaul dashboard card and dialog.
 */
export function setupMicrowaveModal(state, { referenceDate = new Date(), onFilterArea, onFilterCustomer, onToast, clipboard } = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;

  const openBtn = document.getElementById('dashboardOpenMicrowaveModalBtn');
  const modal = document.getElementById('dashboardMicrowaveModal');
  const closeBtn = document.getElementById('dashboardMicrowaveModalCloseBtn');
  const copyBtn = document.getElementById('dashboardCopyMicrowaveReportBtn');
  const filterAreaBtn = document.getElementById('microwaveFilterAreaBtn');

  const linkSelect = document.getElementById('microwaveLinkSelect');
  const freqSelect = document.getElementById('microwaveFreqSelect');
  const rainSlider = document.getElementById('microwaveRainSlider');
  const rainVal = document.getElementById('microwaveRainVal');
  const resetBtn = document.getElementById('microwaveResetSimBtn');

  function populateAndOpen() {
    if (!modal) return;

    // Populate links dropdown
    if (linkSelect && linkSelect.children.length === 0) {
      linkSelect.innerHTML = SHAHDARA_MICROWAVE_LINKS.map(l =>
        `<option value="${escapeXml(l.id)}" ${l.id === selectedLinkId ? 'selected' : ''}>${escapeXml(l.name)} (${l.distanceKm}km, ${l.carrierFreqGhz}GHz)</option>`
      ).join('');
    } else if (linkSelect) {
      linkSelect.value = selectedLinkId;
    }

    if (rainSlider) rainSlider.value = simulatedRainRateMmH;
    if (rainVal) rainVal.textContent = `${simulatedRainRateMmH} mm/h`;
    if (freqSelect) freqSelect.value = simulatedFreqOverride !== null ? String(simulatedFreqOverride) : 'default';

    refreshModalContent();

    if (typeof modal.showModal === 'function') {
      try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
    } else {
      modal.setAttribute('open', '');
    }
  }

  function refreshModalContent() {
    const data = calculateMicrowaveLinkBudget(state, {
      linkId: selectedLinkId,
      rainRate: simulatedRainRateMmH,
      frequencyGhz: simulatedFreqOverride
    });

    const kpiLinkName = document.getElementById('microwaveKpiLinkName');
    const kpiRslMargin = document.getElementById('microwaveKpiRslMargin');
    const kpiRainFade = document.getElementById('microwaveKpiRainFade');
    const kpiStatusBadge = document.getElementById('microwaveStatusBadge');
    const kpiRevenueRisk = document.getElementById('microwaveKpiRevenueRisk');

    if (kpiLinkName) {
      kpiLinkName.textContent = `${data.link.name} (${data.link.distanceKm}km)`;
    }
    if (kpiRslMargin) {
      kpiRslMargin.textContent = `${data.budget.actualRslDbm} dBm (Margin +${data.budget.actualFadeMarginDb} dB)`;
    }
    if (kpiRainFade) {
      kpiRainFade.textContent = `-${data.budget.totalRainAttenuationDb} dB (${data.budget.effectiveThroughputMbps} Mbps)`;
    }
    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = data.risk.statusLabel;
      kpiStatusBadge.className = `sim-delta-badge ${data.risk.statusBadgeClass}`;
    }
    if (kpiRevenueRisk) {
      kpiRevenueRisk.textContent = `${formatPKR(data.ledger.revenueAtRiskPkr)} at risk (${data.ledger.activeSubscribers} subs)`;
    }

    const modalChartWrap = document.getElementById('microwaveModalChartWrap');
    if (modalChartWrap) {
      modalChartWrap.innerHTML = renderMicrowaveLinkSvg(data);
    }

    const tableBody = document.getElementById('microwaveLinksTableBody');
    if (tableBody) {
      tableBody.innerHTML = data.fleetSummary.map(f => {
        let badgeHtml = '<span class="status-pill status-pill-active">OPTIMAL</span>';
        if (f.statusTier === 'critical') badgeHtml = '<span class="status-pill status-pill-offline dash-pill-critical">CRITICAL</span>';
        else if (f.statusTier === 'warning') badgeHtml = '<span class="status-pill status-pill-pending dash-pill-warning">THROTTLED</span>';
        else if (f.statusTier === 'elevated') badgeHtml = '<span class="status-pill status-pill-pending">ELEVATED</span>';

        const isCurrent = f.linkId === selectedLinkId;
        return `
          <tr class="${isCurrent ? 'selected-row' : ''}">
            <td>${escapeXml(f.name)}</td>
            <td>${f.distanceKm} km</td>
            <td>${f.frequencyGhz} GHz</td>
            <td>${f.clearSkyRslDbm} dBm</td>
            <td class="${f.actualRslDbm < -75 ? 'dash-cell-alert dash-strong' : ''}">${f.actualRslDbm} dBm</td>
            <td>-${f.rainAttenuationDb} dB</td>
            <td class="${f.fadeMarginDb < 10 ? 'dash-cell-alert dash-strong' : ''}">+${f.fadeMarginDb} dB</td>
            <td>${badgeHtml}</td>
          </tr>
        `;
      }).join('');
    }

    const dashChartEl = document.getElementById('dashboardMicrowaveChart');
    if (dashChartEl) {
      dashChartEl.innerHTML = renderMicrowaveLinkSvg(data);
    }
  }

  if (openBtn && !openBtn.dataset.wired) {
    openBtn.dataset.wired = 'true';
    openBtn.addEventListener('click', populateAndOpen);
  }

  if (closeBtn && !closeBtn.dataset.wired) {
    closeBtn.dataset.wired = 'true';
    closeBtn.addEventListener('click', () => {
      if (typeof modal.close === 'function') {
        try { modal.close(); } catch { modal.removeAttribute('open'); }
      } else {
        modal.removeAttribute('open');
      }
    });
  }

  if (modal && !modal.dataset.wired) {
    modal.dataset.wired = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (typeof modal.close === 'function') {
          try { modal.close(); } catch { modal.removeAttribute('open'); }
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  if (linkSelect && !linkSelect.dataset.wired) {
    linkSelect.dataset.wired = 'true';
    linkSelect.addEventListener('change', () => {
      setMicrowaveSelectedLink(linkSelect.value);
      refreshModalContent();
    });
  }

  if (freqSelect && !freqSelect.dataset.wired) {
    freqSelect.dataset.wired = 'true';
    freqSelect.addEventListener('change', () => {
      setMicrowaveFrequencyOverride(freqSelect.value === 'default' ? null : Number(freqSelect.value));
      refreshModalContent();
    });
  }

  if (rainSlider && !rainSlider.dataset.wired) {
    rainSlider.dataset.wired = 'true';
    rainSlider.addEventListener('input', () => {
      setMicrowaveRainRate(rainSlider.value);
      if (rainVal) rainVal.textContent = `${rainSlider.value} mm/h`;
      refreshModalContent();
    });
  }

  if (resetBtn && !resetBtn.dataset.wired) {
    resetBtn.dataset.wired = 'true';
    resetBtn.addEventListener('click', () => {
      setMicrowaveRainRate(15);
      setMicrowaveFrequencyOverride(null);
      if (rainSlider) rainSlider.value = 15;
      if (rainVal) rainVal.textContent = '15 mm/h';
      if (freqSelect) freqSelect.value = 'default';
      refreshModalContent();
    });
  }

  if (filterAreaBtn && !filterAreaBtn.dataset.wired) {
    filterAreaBtn.dataset.wired = 'true';
    filterAreaBtn.addEventListener('click', () => {
      const data = calculateMicrowaveLinkBudget(state);
      if (typeof onFilterArea === 'function') {
        onFilterArea(data.link.primaryArea);
        if (typeof modal.close === 'function') {
          try { modal.close(); } catch { modal.removeAttribute('open'); }
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  if (copyBtn && !copyBtn.dataset.wired) {
    copyBtn.dataset.wired = 'true';
    copyBtn.addEventListener('click', async () => {
      const data = calculateMicrowaveLinkBudget(state, {
        linkId: selectedLinkId,
        rainRate: simulatedRainRateMmH,
        frequencyGhz: simulatedFreqOverride
      });
      const text = generateMicrowaveBriefingReport(data, referenceDate);
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          if (typeof onToast === 'function') onToast('Microwave rain fade briefing copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy briefing.');
        }
      } else if (typeof onToast === 'function') {
        onToast('Clipboard API not available.');
      }
    });
  }
}
