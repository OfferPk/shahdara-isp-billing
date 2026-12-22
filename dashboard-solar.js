import { formatPKR } from './core.js';

/**
 * Solar Hybrid Inverter Charge Cycle & Utility Grid Load Shedding Monitor
 * Tracks solar photovoltaic generation (kW), equipment AC load, battery bank SoC autonomy,
 * inverter operational modes (SBU/SUB/Island), and IESCO grid load shedding resilience
 * across Shahdara ISP Central Hub and distribution Point-of-Presence (POP) stations.
 */

export const SHAHDARA_SOLAR_HUBS = [
  {
    id: 'station-main-hub',
    name: 'Shahdara Station Central POP',
    primaryArea: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Shahdara Chowk', 'Station'],
    inverterModel: 'Inverex Aerox 10kW Pure Sine Wave Hybrid',
    inverterCapacityW: 10000,
    solarArrayWp: 12000, // 12 kWp (24x 500W Mono-PERC)
    batteryType: '48V 400Ah LiFePO4 (19.2 kWh)',
    batteryCapacityWh: 19200,
    nominalVoltageV: 51.2,
    baselineLoadW: 2150, // OLT core chassis, BNG, core switches, cooling
    defaultMode: 'SBU'
  },
  {
    id: 'wandala-sub-station',
    name: 'Wandala Road Optical POP',
    primaryArea: 'Vandala Road',
    aliasAreas: ['Wandala Road', 'Vandala Road', 'Zia Town'],
    inverterModel: 'Growatt SPF 5000ES 5kW Off-Grid/Hybrid',
    inverterCapacityW: 5000,
    solarArrayWp: 6000, // 6 kWp (12x 500W)
    batteryType: '48V 200Ah Deep-Cycle Tubular (9.6 kWh)',
    batteryCapacityWh: 9600,
    nominalVoltageV: 48.0,
    baselineLoadW: 1350,
    defaultMode: 'SBU'
  },
  {
    id: 'saeed-park-optical-pop',
    name: 'Saeed Park Distribution Node',
    primaryArea: 'Saeed Park',
    aliasAreas: ['Saeed Park', 'Tariq Road'],
    inverterModel: 'Fronius Primo 5kW Hybrid Inverter',
    inverterCapacityW: 5000,
    solarArrayWp: 5400, // 5.4 kWp (10x 540W)
    batteryType: '48V 200Ah LiFePO4 (9.6 kWh)',
    batteryCapacityWh: 9600,
    nominalVoltageV: 51.2,
    baselineLoadW: 1100,
    defaultMode: 'SUB'
  },
  {
    id: 'jia-musa-node',
    name: 'Jia Musa Micro-Distribution Hub',
    primaryArea: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Ghazi Park'],
    inverterModel: 'Inverex Nitrox 6kW Hybrid Inverter',
    inverterCapacityW: 6000,
    solarArrayWp: 6000,
    batteryType: '48V 200Ah Lithium Iron Phosphate',
    batteryCapacityWh: 9600,
    nominalVoltageV: 51.2,
    baselineLoadW: 980,
    defaultMode: 'SBU'
  },
  {
    id: 'baradari-pop',
    name: 'Baradari Riverfront Solar POP',
    primaryArea: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Ravi Riverfront'],
    inverterModel: 'Crown Micro 4kW Hybrid Inverter',
    inverterCapacityW: 4000,
    solarArrayWp: 4500,
    batteryType: '48V 150Ah Deep-Cycle Tubular',
    batteryCapacityWh: 7200,
    nominalVoltageV: 48.0,
    baselineLoadW: 820,
    defaultMode: 'SUB'
  }
];


// Strict input guards: bool/array/object/hex/scientific/Infinity/NaN kabhi
// valid reading nahi; Urdu/Arabic/fullwidth digit, fullwidth harf/nuqta aur
// tatweel canonical fold hotay hain. Canonical milan exact pehle, mubham
// reject; zakheera shuda shape rewrite nahi hoti. Absurd qadar display par
// clamp, magar verdict invalid rehta hai. Compound placeholder reject, akela
// a/n aur khalis Urdu naam kabhi placeholder nahi. Getter wala record akela
// girta hai, metric invalid kabhi healthy nahi banta.
const _foldFw=v=>String(v).replace(/[\uFF01-\uFF5E]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
const _foldDigits=v=>_foldFw(v).replace(/[\u06F0-\u06F9\u0660-\u0669]/g,ch=>{const c=ch.codePointAt(0);return String(c>=0x06F0?c-0x06F0:c-0x0660);}).replace(/\u066B/g,'.').replace(/\u066C/g,',').replace(/\u2212/g,'-');
function strictNum(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim();return /^-?\d+(\.\d+)?$/.test(s)?Number(s):null;}
function finiteOr(v,f){const n=strictNum(v);return n===null?f:n;}
const _canon=v=>{if(typeof v!=='string'&&typeof v!=='number')return '';return _foldDigits(String(v)).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640\uFEFF]/g,'').replace(/\u064A/g,'\u06CC').replace(/\u0643/g,'\u06A9').trim().replace(/\s+/g,' ').toLowerCase();};
const _canonWord=v=>_canon(v).replace(/[.!]+$/,'').trim();
const _flagState=v=>{if(typeof v==='boolean')return v;if(v===1)return true;if(v===0)return false;if(typeof v!=='string')return null;const s=_canonWord(v);if(s.includes('/'))return null;if(['true','yes','1','on','enabled'].includes(s))return true;if(['false','no','0','off','disabled',''].includes(s))return false;return null;};
const _isPlaceholder=v=>{if(typeof v!=='string'&&typeof v!=='number')return true;const s=_canonWord(v);if(s==='a'||s==='n')return false;if(/[\u0600-\u06FF]/.test(String(v)))return false;if(!s)return true;const set=new Set(['n/a','na','n.a','unknown','none','null','undefined','tbd','not available','no area','-','--']);if(set.has(s))return true;const parts=s.split(/\s*(?:\/|,|;|\|)\s*/).filter(Boolean);return parts.length>1&&parts.every(p=>set.has(p)||p==='n'||p==='a');};
function cleanText(v,f=''){if(typeof v!=='string'&&typeof v!=='number')return f;const s=String(v).replace(/[\r\n]+/g,' ').trim();return _isPlaceholder(s)?f:s.slice(0,160);}
const _plainObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const _safeGet=(o,k,fb)=>{try{if(!_plainObj(o)&&!Array.isArray(o))return fb;const v=o[k];return v===undefined?fb:v;}catch{return fb;}};
const _getterFailed=(o,k)=>{try{void o[k];return false;}catch{return true;}};
const _spreadBad=o=>{if(!_plainObj(o))return false;try{void {...o};return false;}catch{return true;}};
const _idKey=c=>{const id=_safeGet(c,'id',undefined);return _isPlaceholder(id)?null:_canon(id);};
const _bound=(v,min,max,fb)=>{if(v===undefined||v===null||v==='')return{value:fb,invalid:false,missing:true};const n=strictNum(v);if(n===null)return{value:fb,invalid:true};if(n<min)return{value:min,invalid:true};if(n>max)return{value:max,invalid:true};return{value:n,invalid:false};};
const _boundReq=(v,min,max,fb)=>{const b=_bound(v,min,max,fb);return b.missing?{value:fb,invalid:true}:b;};
const _matchById=(list,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const exact=list.find(x=>x.id===v);if(exact)return exact;const key=_canonWord(v);if(!key||key.includes('/'))return null;const hits=list.filter(x=>_canonWord(x.id)===key);return hits.length===1?hits[0]:null;};
const _areaKeyOf=cust=>{if(_getterFailed(cust,'area'))return '';const area=_safeGet(cust,'area',undefined);if(!_isPlaceholder(area))return _canon(area);const mohalla=_safeGet(cust,'mohalla',undefined);if(!_isPlaceholder(mohalla))return _canon(mohalla);return '';};

let selectedSolarHubId = 'station-main-hub';
let selectedSolarMode = 'SBU';
let simulatedSolarIrradiance = null; // null = use time-of-day natural curve, number 0-100 = override
let simulatedSolarIrradianceInvalid = false;

export function getSolarSelectedHub() {
  return selectedSolarHubId;
}

export function setSolarSelectedHub(hubId) {
  const hub = _matchById(SHAHDARA_SOLAR_HUBS, hubId);
  if (hub) selectedSolarHubId = hub.id;
}

export function getSolarMode() {
  return selectedSolarMode;
}

function canonSolarMode(mode){const m=_canonWord(mode);if(!m||m.includes('/'))return null;return m==='sbu'?'SBU':m==='sub'?'SUB':m==='island'?'Island':null;}
export function setSolarMode(mode) { const m=canonSolarMode(mode); if(m) selectedSolarMode=m; }

export function getSolarIrradiance() {
  return simulatedSolarIrradiance;
}

export function setSolarIrradiance(val) {
  if (val === null || val === undefined) { simulatedSolarIrradiance = null; simulatedSolarIrradianceInvalid = false; return; }
  const num = strictNum(val);
  if (num === null) { simulatedSolarIrradiance = null; simulatedSolarIrradianceInvalid = true; return; }
  simulatedSolarIrradianceInvalid = num < 0 || num > 100;
  simulatedSolarIrradiance = Math.max(0, Math.min(100, num));
}

function escapeXml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Calculates Solar PV generation, battery charge status, equipment AC load, and IESCO grid resilience.
 */
export function calculateSolarInverterMetrics(state, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let invalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  let referenceDate = new Date();
  const refRaw = og('referenceDate', undefined);
  if (refRaw instanceof Date && !isNaN(refRaw)) referenceDate = refRaw;
  else if (typeof refRaw === 'string') {
    const folded = _foldDigits(refRaw).trim();
    const m = folded.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = new Date(folded);
    if (m && !isNaN(d)) {
      const chk = new Date(Date.UTC(+m[1], +m[2]-1, +m[3]));
      if (chk.getUTCFullYear()===+m[1] && chk.getUTCMonth()===+m[2]-1 && chk.getUTCDate()===+m[3] && +m[1]>=2000) referenceDate = d;
      else invalid = true;
    } else if (folded) invalid = true;
  } else if (refRaw !== undefined) invalid = true;
  const hubRaw = og('hubId', undefined);
  const hubMatch = hubRaw === undefined ? null : _matchById(SHAHDARA_SOLAR_HUBS, hubRaw);
  if (hubRaw !== undefined && !hubMatch) invalid = true;
  const hubId = hubMatch ? hubMatch.id : selectedSolarHubId;
  const modeRaw = og('mode', undefined);
  const modeCanon = modeRaw === undefined ? null : canonSolarMode(modeRaw);
  if (modeRaw !== undefined && !modeCanon) invalid = true;
  const mode = modeCanon || selectedSolarMode || 'SBU';
  let customIrradiance;
  const irrRaw = og('simulatedIrradiance', undefined);
  if (irrRaw === undefined) {
    customIrradiance = simulatedSolarIrradiance;
    if (simulatedSolarIrradianceInvalid) invalid = true;
  } else if (irrRaw === null) {
    customIrradiance = null;
  } else {
    const n = strictNum(irrRaw);
    if (n === null) { customIrradiance = null; invalid = true; }
    else {
      if (n < 0 || n > 100) invalid = true;
      customIrradiance = Math.max(0, Math.min(100, n));
    }
  }
  const seenCust = new Set();
  const rawCustomers = _safeGet(state, 'customers', []);
  if (_getterFailed(state, 'customers')) invalid = true;
  const customers = (Array.isArray(rawCustomers) ? rawCustomers : []).filter(c => {
    if (!_plainObj(c)) return false;
    if (_getterFailed(c, 'archived') || _getterFailed(c, 'isArchived') || _getterFailed(c, 'id')) return false;
    let archRaw = _safeGet(c, 'archived', undefined);
    if (archRaw === undefined || archRaw === null) archRaw = _safeGet(c, 'isArchived', undefined);
    const arch = (archRaw === undefined || archRaw === null) ? false : _flagState(archRaw);
    if (arch !== false) return false;
    const k = _idKey(c);
    if (k !== null) { if (seenCust.has(k)) return false; seenCust.add(k); }
    return true;
  });

  // Pakistan Standard Time (PKT = UTC+5) hour of day decimal
  const pktHour = ((referenceDate.getUTCHours() + 5) % 24) + (referenceDate.getUTCMinutes() / 60);

  // Natural diurnal solar generation factor (06:00 to 18:30 PKT)
  let naturalIrradianceFactor = 0;
  if (pktHour >= 6.0 && pktHour <= 18.5) {
    naturalIrradianceFactor = Math.sin(((pktHour - 6.0) / 12.5) * Math.PI);
  }

  const effectiveIrradianceFactor = customIrradiance !== null
    ? Math.max(0, Math.min(1, customIrradiance / 100))
    : naturalIrradianceFactor;

  let totalFleetSolarWp = 0;
  let totalFleetCurrentGenW = 0;
  let totalFleetLoadW = 0;
  let totalDailySolarKwh = 0;
  let totalAvoidedCostPkr = 0;

  const hubs = SHAHDARA_SOLAR_HUBS.map(hub => {
    totalFleetSolarWp += hub.solarArrayWp;

    const aliasSet = new Set((hub.aliasAreas || []).map(a => _canon(a)));
    aliasSet.add(_canon(hub.primaryArea));

    const matchedSubs = customers.filter(c => aliasSet.has(_areaKeyOf(c)));

    let activeSubs = 0, offlineSubs = 0;
    for (const c of matchedSubs) {
      if (_getterFailed(c, 'manualStatus') || _getterFailed(c, 'status')) continue;
      let raw = _safeGet(c, 'manualStatus', undefined);
      if (raw === undefined || raw === null || raw === '') raw = _safeGet(c, 'status', undefined);
      const st = _canonWord(raw);
      if (st === 'offline') offlineSubs++;
      else if (st.includes('/') || (st.includes('offline') && st.includes('online'))) { /* ambiguous: neither */ }
      else activeSubs++;
    }

    const currentLoadW = Math.round(hub.baselineLoadW + (activeSubs * 6.5));
    totalFleetLoadW += currentLoadW;

    const currentPvW = Math.round(hub.solarArrayWp * effectiveIrradianceFactor * 0.88);
    totalFleetCurrentGenW += currentPvW;

    const dailySolarKwh = Number(((hub.solarArrayWp * 4.8 * 0.82) / 1000).toFixed(1));
    totalDailySolarKwh += dailySolarKwh;

    const dailySavedPkr = Math.round(dailySolarKwh * 65);
    const monthlySavedPkr = dailySavedPkr * 30;
    totalAvoidedCostPkr += dailySavedPkr;

    const netPowerW = currentPvW - currentLoadW;
    let batteryState = 'IDLE';
    let batteryAmps = 0;
    let batterySoC = 88;

    const isGridDown = invalid || mode === 'Island' || (matchedSubs.length >= 3 && (offlineSubs / matchedSubs.length) >= 0.25);

    let gridStatusLabel = 'IESCO GRID ONLINE (224V / 50.1Hz)';
    let gridBadgeClass = 'badge-success';
    let inverterOperationMode = mode;

    if (invalid) {
      gridStatusLabel = 'GRID STATUS UNVERIFIED - VERIFY';
      gridBadgeClass = 'badge-danger';
      if (mode === 'Island') inverterOperationMode = 'Island Backup';
    } else if (isGridDown) {
      gridStatusLabel = 'LOAD SHEDDING ACTIVE (0V / Blackout)';
      gridBadgeClass = 'badge-danger';
      inverterOperationMode = 'Island Backup';
    } else if (mode === 'SUB') {
      gridStatusLabel = 'GRID ASSIST ACTIVE (Solar-Utility-Battery)';
      gridBadgeClass = 'badge-expansion';
    }

    if (netPowerW > 0) {
      batteryState = 'CHARGING';
      batteryAmps = Number((netPowerW / hub.nominalVoltageV).toFixed(1));
      batterySoC = Math.min(100, Math.round(75 + (effectiveIrradianceFactor * 25)));
    } else {
      batteryState = isGridDown ? 'DISCHARGING' : (mode === 'SUB' ? 'FLOAT BUFFER' : 'DISCHARGING');
      const deficitW = Math.abs(netPowerW);
      batteryAmps = Number((deficitW / hub.nominalVoltageV).toFixed(1));
      batterySoC = isGridDown ? 64 : 82;
    }

    const usableBatteryWh = hub.batteryCapacityWh * Math.max(0, (batterySoC - 20) / 100);
    const dischargeWatts = Math.max(100, currentLoadW - currentPvW);
    const autonomyHours = Number((usableBatteryWh / dischargeWatts).toFixed(1));

    const hourlyData = [];
    for (let h = 6; h <= 19; h++) {
      let f = 0;
      if (h >= 6 && h <= 18) f = Math.sin(((h - 6) / 12) * Math.PI);
      hourlyData.push({
        hour: h,
        hourLabel: `${String(h).padStart(2, '0')}:00`,
        solarKw: Number(((hub.solarArrayWp * f * 0.88) / 1000).toFixed(2)),
        loadKw: Number((currentLoadW / 1000).toFixed(2))
      });
    }

    return {
      id: hub.id,
      name: hub.name,
      primaryArea: hub.primaryArea,
      inverterModel: hub.inverterModel,
      inverterCapacityW: hub.inverterCapacityW,
      solarArrayWp: hub.solarArrayWp,
      solarArrayKwp: (hub.solarArrayWp / 1000).toFixed(1),
      batteryType: hub.batteryType,
      batteryCapacityWh: hub.batteryCapacityWh,
      nominalVoltageV: hub.nominalVoltageV,
      currentLoadW,
      currentLoadKw: (currentLoadW / 1000).toFixed(2),
      currentPvW,
      currentPvKw: (currentPvW / 1000).toFixed(2),
      netPowerW,
      batteryState,
      batteryAmps,
      batterySoC,
      autonomyHours,
      dailySolarKwh,
      dailySavedPkr,
      monthlySavedPkr,
      isGridDown,
      invalidEvidence: invalid,
      gridStatusLabel,
      gridBadgeClass,
      inverterOperationMode,
      activeSubscribers: activeSubs,
      totalSubscribers: matchedSubs.length,
      hourlyData
    };
  });

  const selectedHub = hubs.find(h => h.id === hubId) || hubs[0];

  return {
    referenceDate,
    pktHourDecimal: Number(pktHour.toFixed(2)),
    selectedHubId: selectedHub.id,
    selectedHub,
    selectedMode: mode,
    invalidEvidence: invalid,
    irradiancePercent: Math.round(effectiveIrradianceFactor * 100),
    hubs,
    totalFleetSolarWp,
    totalFleetSolarKwp: (totalFleetSolarWp / 1000).toFixed(1),
    totalFleetCurrentGenW,
    totalFleetCurrentGenKw: (totalFleetCurrentGenW / 1000).toFixed(2),
    totalFleetLoadW,
    totalFleetLoadKw: (totalFleetLoadW / 1000).toFixed(2),
    totalDailySolarKwh: Number(totalDailySolarKwh.toFixed(1)),
    totalDailySavedPkr: totalAvoidedCostPkr,
    totalMonthlySavedPkr: totalAvoidedCostPkr * 30
  };
}

/**
 * Generates an operational WhatsApp / clipboard solar power briefing for field engineers.
 */
export function generateSolarReport(solarData, referenceDate = new Date()) {
  const rawHub0 = _safeGet(solarData, 'selectedHub', null);
  const data = _plainObj(rawHub0) ? solarData : calculateSolarInverterMetrics();
  const rawHub = _safeGet(data, 'selectedHub', {}) || {};
  let invalid = _spreadBad(rawHub) || _flagState(_safeGet(rawHub,'invalidEvidence',false)) === true || _flagState(_safeGet(data,'invalidEvidence',false)) === true;
  const sg = k => _safeGet(rawHub, k, undefined);
  const bd = (k,min,max,fb) => { const b=_boundReq(sg(k),min,max,fb); if (b.invalid) invalid=true; return b.value; };
  const rawHourly = sg('hourlyData');
  const hourlyData = (Array.isArray(rawHourly) ? rawHourly.slice(0,24) : []).filter(_plainObj).map(h => {
    if (_spreadBad(h)) invalid = true;
    const sk=_boundReq(_safeGet(h,'solarKw',undefined),0,100,0); if (sk.invalid) invalid=true;
    const lk=_boundReq(_safeGet(h,'loadKw',undefined),0,100,0); if (lk.invalid) invalid=true;
    return { hourLabel: cleanText(_safeGet(h,'hourLabel',undefined),'--:--'), solarKw: sk.value, loadKw: lk.value };
  });
  const hub = { name:cleanText(sg('name'),'Solar POP'), inverterModel:cleanText(sg('inverterModel'),'Inverter'), batteryType:cleanText(sg('batteryType'),'Battery'),
    inverterOperationMode:cleanText(sg('inverterOperationMode'),'SBU'),
    gridStatusLabel: invalid ? 'GRID STATUS UNVERIFIED - VERIFY' : cleanText(sg('gridStatusLabel'),'GRID'),
    batteryState:cleanText(sg('batteryState'),'IDLE'),
    inverterCapacityW:bd('inverterCapacityW',0,100000,0), solarArrayKwp:bd('solarArrayKwp',0,100,0),
    currentPvW:bd('currentPvW',0,100000,0), currentPvKw:bd('currentPvKw',0,100,0), currentLoadW:bd('currentLoadW',0,100000,0),
    activeSubscribers:bd('activeSubscribers',0,100000,0), batterySoC:bd('batterySoC',0,100,0), batteryAmps:bd('batteryAmps',0,1000,0),
    autonomyHours:bd('autonomyHours',0,1000,0), dailySolarKwh:bd('dailySolarKwh',0,1000,0),
    dailySavedPkr:bd('dailySavedPkr',0,10000000,0), monthlySavedPkr:bd('monthlySavedPkr',0,100000000,0), hourlyData };
  const ref = referenceDate instanceof Date && !isNaN(referenceDate) ? referenceDate : new Date();
  const dateStr = ref.toISOString().slice(0, 10);

  const lines = [
    '================================================================',
    'SHAHDARA ISP - SOLAR INVERTER & GRID RESILIENCE AUDIT',
    '================================================================',
    `Date: ${dateStr} PKT | Station: ${hub.name}`,
    `Inverter: ${hub.inverterModel} (${(hub.inverterCapacityW / 1000).toFixed(0)} kW)`,
    `Solar PV Array: ${hub.solarArrayKwp} kWp | Battery: ${hub.batteryType}`,
    '----------------------------------------------------------------',
    `INVERTER MODE: ${hub.inverterOperationMode}`,
    `GRID STATUS: ${hub.gridStatusLabel}`,
    '----------------------------------------------------------------',
    `☀️ Current Solar PV Generation: ${hub.currentPvW} W (${hub.currentPvKw} kW)`,
    `⚡ POP Equipment AC Load: ${hub.currentLoadW} W (~${hub.activeSubscribers} active subs)`,
    `🔋 Battery Bank State: ${hub.batteryState} at ${hub.batterySoC}% SoC (${hub.batteryAmps} A)`,
    `⏱ Battery Autonomy Runtime: ~${hub.autonomyHours} hours remaining`,
    `🌱 Daily Solar Energy Harvest: ${hub.dailySolarKwh} kWh / day`,
    `💰 IESCO Grid Cost Avoided: ${formatPKR(hub.dailySavedPkr)} / day (~${formatPKR(hub.monthlySavedPkr)} / month)`,
    '----------------------------------------------------------------',
    'HOURLY SOLAR GENERATION CURVE:',
    '----------------------------------------------------------------'
  ];

  hub.hourlyData.forEach(h => {
    const barLen = Math.max(0, Math.min(15, Math.round(h.solarKw * 3)));
    const bar = '■'.repeat(barLen) + ' '.repeat(Math.max(0, 15 - barLen));
    lines.push(`${h.hourLabel} | PV: ${h.solarKw.toFixed(2)} kW [${bar}] Load: ${h.loadKw.toFixed(2)} kW`);
  });

  lines.push('');
  lines.push('----------------------------------------------------------------');
  lines.push('LOAD SHEDDING OPERATING PROTOCOL:');
  lines.push('----------------------------------------------------------------');
  lines.push('1. Peak Solar Window (10:00 - 15:00): Run SBU mode; batteries float at 100%.');
  lines.push('2. If IESCO grid drops, inverter switches to Island mode in < 15 milliseconds.');
  lines.push('3. If Battery SoC drops below 25%, automatic ATS starts backup diesel generator.');
  lines.push('================================================================');

  return lines.join('\n');
}

/**
 * Renders pure SVG visualization for the solar generation curve vs load and battery status.
 */
export function renderSolarInverterSvg(solarData, options = {}) {
  const opts = _plainObj(options) ? options : {};
  const width = Math.max(320, Math.min(960, finiteOr(_safeGet(opts,'width',undefined),640)));
  const height = Math.max(180, Math.min(420, finiteOr(_safeGet(opts,'height',undefined),260)));

  if (!_plainObj(_safeGet(solarData,'selectedHub',null))) {
    return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Solar Hybrid Inverter Monitor Chart">
      <rect width="${width}" height="${height}" rx="10" fill="transparent" />
      <text x="${width / 2}" y="${height / 2}" text-anchor="middle" textLength="300" lengthAdjust="spacingAndGlyphs" font-family="'DM Sans', system-ui, sans-serif" font-size="13" fill="var(--muted, #71817c)">
        No solar inverter telemetry available
      </text>
    </svg>`;
  }

  const rawHub = _safeGet(solarData,'selectedHub',{});
  let invalid = _spreadBad(rawHub) || _flagState(_safeGet(rawHub,'invalidEvidence',false)) === true || _flagState(_safeGet(solarData,'invalidEvidence',false)) === true;
  const sg = k => _safeGet(rawHub, k, undefined);
  const bd = (k,min,max,fb) => { const b=_boundReq(sg(k),min,max,fb); if (b.invalid) invalid=true; return b.value; };
  const hub = { id:String(cleanText(sg('id'),'hub')).replace(/[^a-zA-Z0-9_-]/g,'-'), name:cleanText(sg('name'),'Solar POP'),
    solarArrayWp:bd('solarArrayWp',0,100000,0), currentPvKw:bd('currentPvKw',0,100,0), currentLoadKw:bd('currentLoadKw',0,100,0),
    batterySoC:bd('batterySoC',0,100,0), batteryState:cleanText(sg('batteryState'),'IDLE'), autonomyHours:bd('autonomyHours',0,1000,0),
    isGridDown:_flagState(sg('isGridDown')) === true, inverterOperationMode:cleanText(sg('inverterOperationMode'),'SBU') };
  const rawHourly = sg('hourlyData');
  const hourly = (Array.isArray(rawHourly)?rawHourly:[]).filter(_plainObj).map(h=>{
    if (_spreadBad(h)) invalid = true;
    const sk=_boundReq(_safeGet(h,'solarKw',undefined),0,100,0); if (sk.invalid) invalid=true;
    const lk=_boundReq(_safeGet(h,'loadKw',undefined),0,100,0); if (lk.invalid) invalid=true;
    return {hourLabel:cleanText(_safeGet(h,'hourLabel',undefined),''),solarKw:sk.value,loadKw:lk.value};
  });
  if (!hourly.length) return renderSolarInverterSvg(null,{width,height});

  const leftPad = 48;
  const rightPad = 24;
  const topPad = 40;
  const bottomPad = 48;

  const plotWidth = width - leftPad - rightPad;
  const plotHeight = height - topPad - bottomPad;

  // Max kW scale: round up to nearest whole kW
  const maxKw = Math.max(hub.solarArrayWp / 1000 * 1.05, 6.0);

  function toX(index) {
    return leftPad + (index / (hourly.length - 1)) * plotWidth;
  }

  function toY(kw) {
    const clamped = Math.max(0, Math.min(maxKw, kw));
    return topPad + plotHeight - (clamped / maxKw) * plotHeight;
  }

  // Construct solar curve path and load line path
  const solarPoints = hourly.map((h, i) => ({ x: toX(i), y: toY(h.solarKw) }));
  const loadPoints = hourly.map((h, i) => ({ x: toX(i), y: toY(h.loadKw) }));

  const solarPathD = solarPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const solarAreaD = `${solarPathD} L ${solarPoints[solarPoints.length - 1].x.toFixed(1)} ${toY(0).toFixed(1)} L ${solarPoints[0].x.toFixed(1)} ${toY(0).toFixed(1)} Z`;
  const loadPathD = loadPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  // Y-axis grid marks
  const yTicks = [0, maxKw * 0.25, maxKw * 0.5, maxKw * 0.75, maxKw];
  const yGridSvg = yTicks.map(val => {
    const y = toY(val);
    return `
      <line x1="${leftPad}" y1="${y}" x2="${width - rightPad}" y2="${y}" stroke="var(--line, #e2ece7)" stroke-width="1" stroke-dasharray="3,3" />
      <text x="${leftPad - 6}" y="${y + 4}" text-anchor="end" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">
        ${val.toFixed(1)} kW
      </text>
    `;
  }).join('');

  // X-axis hours
  const xLabelsSvg = hourly.filter((_, i) => i % 2 === 0).map((h, idx) => {
    const origIndex = idx * 2;
    const x = toX(origIndex);
    return `
      <line x1="${x}" y1="${topPad}" x2="${x}" y2="${height - bottomPad}" stroke="var(--line, #e2ece7)" stroke-width="1" stroke-dasharray="2,3" />
      <text x="${x}" y="${height - bottomPad + 14}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">
        ${escapeXml(h.hourLabel)}
      </text>
    `;
  }).join('');

  // Status pill
  let statusColor = '#10b981';
  if (invalid || hub.isGridDown) statusColor = '#ef4444';
  else if (hub.inverterOperationMode === 'SUB') statusColor = '#3b82f6';

  const gradientId = `solarGrad-${hub.id}`;

  return `
      <div class="chart-top-bar">
        <span class="chart-top-bar-title" textLength="420" lengthAdjust="spacingAndGlyphs">${escapeXml(hub.name)}</span>
        <span class="chart-metric-sub">PV: ${hub.currentPvKw} kW | Load: ${hub.currentLoadKw} kW | SoC: ${hub.batterySoC}% (${escapeXml(hub.batteryState)})</span>
        <span class="chart-top-bar-pill" style="color:${statusColor};">${invalid ? 'VERIFY GRID' : hub.isGridDown ? 'LOAD SHEDDING' : 'GRID SYNCHRONIZED'}</span>
      </div>
    <svg class="chart-svg solar-inverter-svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Solar Hybrid Inverter Monitor Chart">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.45" />
          <stop offset="60%" stop-color="#10b981" stop-opacity="0.20" />
          <stop offset="100%" stop-color="#10b981" stop-opacity="0.0" />
        </linearGradient>
      </defs>

      <!-- Background Card Canvas -->
      <rect width="${width}" height="${height}" rx="12" fill="var(--surface, #ffffff)" stroke="var(--line, #e2ece7)" stroke-width="1" />


      <!-- Grids -->
      ${yGridSvg}
      ${xLabelsSvg}

      <!-- Solar Generation Area Fill -->
      <path d="${solarAreaD}" fill="url(#${gradientId})" />

      <!-- Solar Generation Curve Line -->
      <path d="${solarPathD}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" />

      <!-- Equipment Load Constant Line -->
      <path d="${loadPathD}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-dasharray="4,4" />

      <!-- Legend -->
      <g transform="translate(${leftPad}, ${height - 14})">
        <rect width="12" height="3" fill="#f59e0b" />
        <text x="18" y="4" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">
          Solar Generation Curve (kW)
        </text>

        <line x1="165" y1="2" x2="180" y2="2" stroke="#3b82f6" stroke-width="2" stroke-dasharray="3,3" />
        <text x="186" y="4" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">
          Equipment AC Load (kW)
        </text>

        <circle cx="320" cy="2" r="4" fill="${statusColor}" />
        <text x="330" y="4" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #71817c)">
          Battery Autonomy: ~${hub.autonomyHours}h
        </text>
      </g>
    </svg>
  `;
}

/**
 * Sets up and wires the Solar Hybrid Inverter modal dialog.
 */
export function setupSolarModal(state, { referenceDate = new Date(), onFilterArea, onFilterCustomer, onToast, clipboard } = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;

  const modal = document.getElementById('dashboardSolarModal');
  const openBtn = document.getElementById('dashboardOpenSolarModalBtn');
  const closeBtn = document.getElementById('dashboardSolarModalCloseBtn');
  const hubSelect = document.getElementById('solarHubSelect');
  const modeSelect = document.getElementById('solarModeSelect');
  const irradianceSlider = document.getElementById('solarIrradianceSlider');
  const irradianceVal = document.getElementById('solarIrradianceVal');
  const resetSliderBtn = document.getElementById('solarResetSimBtn');

  const chartContainer = document.getElementById('solarModalChartWrap');
  const tableBody = document.getElementById('solarHubsTableBody');
  const copyBtn = document.getElementById('dashboardCopySolarReportBtn');
  const filterAreaBtn = document.getElementById('solarFilterAreaBtn');

  const hubNameEl = document.getElementById('solarKpiHubName');
  const pvOutputEl = document.getElementById('solarKpiPvOutput');
  const batterySocEl = document.getElementById('solarKpiBatterySoc');
  const gridStatusEl = document.getElementById('solarKpiGridStatus');
  const monthlySavingsEl = document.getElementById('solarKpiSavings');
  const statusBadgeEl = document.getElementById('solarStatusBadge');

  if (!modal) return;

  function renderView() {
    const solarData = calculateSolarInverterMetrics(state, {
      referenceDate,
      hubId: selectedSolarHubId,
      mode: selectedSolarMode,
      simulatedIrradiance: simulatedSolarIrradiance
    });

    const hub = solarData.selectedHub;

    if (hubNameEl) hubNameEl.textContent = `${hub.name} (${hub.solarArrayKwp} kWp)`;
    if (pvOutputEl) pvOutputEl.textContent = `${hub.currentPvW} W (${hub.currentPvKw} kW)`;
    if (batterySocEl) batterySocEl.textContent = `${hub.batterySoC}% (${hub.batteryState} ~${hub.autonomyHours}h)`;
    if (gridStatusEl) gridStatusEl.textContent = hub.gridStatusLabel;
    if (monthlySavingsEl) monthlySavingsEl.textContent = `${formatPKR(hub.monthlySavedPkr)} / mo (${hub.dailySolarKwh} kWh/d)`;

    if (statusBadgeEl) {
      statusBadgeEl.textContent = hub.gridStatusLabel;
      statusBadgeEl.className = `sim-delta-badge ${hub.gridBadgeClass}`;
    }

    if (irradianceSlider) {
      if (simulatedSolarIrradiance !== null) {
        irradianceSlider.value = String(simulatedSolarIrradiance);
        if (irradianceVal) irradianceVal.textContent = `${simulatedSolarIrradiance}%`;
      } else {
        irradianceSlider.value = String(solarData.irradiancePercent);
        if (irradianceVal) irradianceVal.textContent = `Auto (${solarData.irradiancePercent}%)`;
      }
    }

    if (chartContainer) {
      chartContainer.innerHTML = renderSolarInverterSvg(solarData, { width: 680, height: 250 });
    }

    if (tableBody) {
      tableBody.innerHTML = solarData.hubs.map((h, idx) => `
        <tr>
          <td><strong>${escapeXml(h.name)}</strong></td>
          <td>${escapeXml(h.inverterModel)}</td>
          <td><strong>${h.solarArrayKwp} kWp</strong></td>
          <td>${h.currentPvKw} kW</td>
          <td>${h.currentLoadKw} kW</td>
          <td><strong>${h.batterySoC}%</strong> (${h.batteryState})</td>
          <td>
            <span class="sim-delta-badge dash-meta ${h.gridBadgeClass}">
              ${escapeXml(h.gridStatusLabel)}
            </span>
          </td>
          <td><strong>${formatPKR(h.dailySavedPkr)}</strong></td>
        </tr>
      `).join('');
    }

    if (filterAreaBtn) {
      filterAreaBtn.textContent = `Inspect ${hub.primaryArea} Accounts`;
      filterAreaBtn.setAttribute('data-solar-area', hub.primaryArea);
    }
  }

  function populateAndOpen() {
    if (hubSelect && hubSelect.children.length === 0) {
      hubSelect.innerHTML = SHAHDARA_SOLAR_HUBS.map(h => `
        <option value="${h.id}" ${h.id === selectedSolarHubId ? 'selected' : ''}>
          ${h.name} (${(h.solarArrayWp / 1000).toFixed(1)} kWp)
        </option>
      `).join('');
    }

    renderView();

    if (modal.showModal) modal.showModal();
    else modal.setAttribute('open', '');
  }

  if (hubSelect && !hubSelect.dataset?.wired) {
    if (hubSelect.dataset) hubSelect.dataset.wired = 'true';
    else if (hubSelect.setAttribute) hubSelect.setAttribute('data-wired', 'true');
    hubSelect.addEventListener('change', () => {
      setSolarSelectedHub(hubSelect.value);
      renderView();
    });
  }

  if (modeSelect && !modeSelect.dataset?.wired) {
    if (modeSelect.dataset) modeSelect.dataset.wired = 'true';
    else if (modeSelect.setAttribute) modeSelect.setAttribute('data-wired', 'true');
    modeSelect.addEventListener('change', () => {
      setSolarMode(modeSelect.value);
      renderView();
    });
  }

  if (irradianceSlider && !irradianceSlider.dataset?.wired) {
    if (irradianceSlider.dataset) irradianceSlider.dataset.wired = 'true';
    else if (irradianceSlider.setAttribute) irradianceSlider.setAttribute('data-wired', 'true');
    irradianceSlider.addEventListener('input', () => {
      const val = Number(irradianceSlider.value);
      setSolarIrradiance(val);
      if (irradianceVal) irradianceVal.textContent = `${val}%`;
      renderView();
    });
  }

  if (resetSliderBtn && !resetSliderBtn.dataset?.wired) {
    if (resetSliderBtn.dataset) resetSliderBtn.dataset.wired = 'true';
    else if (resetSliderBtn.setAttribute) resetSliderBtn.setAttribute('data-wired', 'true');
    resetSliderBtn.addEventListener('click', () => {
      setSolarIrradiance(null);
      renderView();
    });
  }

  if (filterAreaBtn && !filterAreaBtn.dataset?.wired) {
    if (filterAreaBtn.dataset) filterAreaBtn.dataset.wired = 'true';
    else if (filterAreaBtn.setAttribute) filterAreaBtn.setAttribute('data-wired', 'true');
    filterAreaBtn.addEventListener('click', () => {
      const area = filterAreaBtn.getAttribute('data-solar-area');
      if (typeof onFilterArea === 'function' && area) {
        onFilterArea(area);
        if (modal.close) modal.close();
        else modal.removeAttribute('open');
      } else if (typeof onFilterCustomer === 'function' && area) {
        onFilterCustomer(area);
        if (modal.close) modal.close();
        else modal.removeAttribute('open');
      }
    });
  }

  if (copyBtn && !copyBtn.dataset?.wired) {
    if (copyBtn.dataset) copyBtn.dataset.wired = 'true';
    else if (copyBtn.setAttribute) copyBtn.setAttribute('data-wired', 'true');
    copyBtn.addEventListener('click', async () => {
      const solarData = calculateSolarInverterMetrics(state, {
        referenceDate,
        hubId: selectedSolarHubId,
        mode: selectedSolarMode,
        simulatedIrradiance: simulatedSolarIrradiance
      });
      const text = generateSolarReport(solarData, referenceDate);
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          if (typeof onToast === 'function') onToast('Solar power audit briefing copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy to clipboard.');
        }
      } else if (typeof onToast === 'function') {
        onToast('Clipboard not supported in this browser.');
      }
    });
  }

  if (openBtn && !openBtn.dataset?.wired) {
    if (openBtn.dataset) openBtn.dataset.wired = 'true';
    else if (openBtn.setAttribute) openBtn.setAttribute('data-wired', 'true');
    openBtn.addEventListener('click', populateAndOpen);
  }

  if (closeBtn && !closeBtn.dataset?.wired) {
    if (closeBtn.dataset) closeBtn.dataset.wired = 'true';
    else if (closeBtn.setAttribute) closeBtn.setAttribute('data-wired', 'true');
    closeBtn.addEventListener('click', () => {
      if (modal.close) modal.close();
      else modal.removeAttribute('open');
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      if (modal.close) modal.close();
      else modal.removeAttribute('open');
    }
  });
}
