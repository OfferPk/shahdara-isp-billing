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
 * Carrier Segment Routing Flexible Algorithm (Flex-Algo - RFC 9350 / RFC 9351) Matrix
 * Multi-Plane Topology, Microsecond Min-Delay Optimization & SRLG Disjoint Path Telemetry
 * Area: agent1 (shahdara-dashboard) - KPIs, Charts, Multi-Plane SIDs & SLA Telemetry
 */

export const FLEX_ALGO_CONSTANTS = {
  DEFAULT_ALGO_ID: 128,
  DEFAULT_TRAFFIC_LOAD_GBPS: 8,
  DEFAULT_JITTER_PENALTY_MS: 0.15,

  METRIC_TYPES: {
    IGP: 'IGP Cost Metric (SPF Default)',
    MIN_DELAY: 'Min-Delay Latency Metric (RFC 8570)',
    TE_METRIC: 'Traffic Engineering Cost Metric'
  },

  CONSTRAINTS: {
    EXCLUDE_MICROWAVE: 'Exclude High-Jitter Microwave Radio Hops',
    EXCLUDE_SRLG_AERIAL: 'Exclude Aerial Pole Trench Shared Risk Link Groups (SRLG)',
    INCLUDE_ENCRYPTED: 'Strict Optical MACsec Encrypted Links Only'
  },

  STATUS: {
    OPTIMAL_COMPLIANT: 'Optimal (SLA Fully Satisfied, Zero SRLG Overlap)',
    LATENCY_ELEVATED: 'Latency Elevated (Approaching SLA Upper Limit)',
    SRLG_RISK: 'SRLG Collision Risk (Shared Physical Fiber Conduit)',
    AFFINITY_VIOLATION: 'Affinity Constraint Violation (Unmet Link Property)'
  }
};

export const SHAHDARA_FLEX_ALGOS = [
  {
    id: 128,
    name: 'Flex-Algo 128: Ultra-Low Latency Plane (Financial & 5G URLLC)',
    metricType: FLEX_ALGO_CONSTANTS.METRIC_TYPES.MIN_DELAY,
    calculationType: 0, // SPF
    srv6Locator: '2001:db8:fa80::/48',
    primaryArea: 'Baradari',
    targetArea: 'Begum Kot',
    nodes: ['Baradari-Core', 'TownHall-Optical', 'BegumKot-Edge'],
    primaryLinkHops: 2,
    baselineLatencyMs: 0.82,
    defaultSpfLatencyMs: 2.45,
    srlgExclusionApplied: true,
    excludedLinks: ['Microwave-Radio-Span-02', 'Aerial-JiaMusa-Span-01'],
    capacityGbps: 20,
    monthlyRevenuePkr: 3200000,
    subscribersCount: 180
  },
  {
    id: 129,
    name: 'Flex-Algo 129: High-Throughput Optical Express Plane (CDN & Video)',
    metricType: FLEX_ALGO_CONSTANTS.METRIC_TYPES.TE_METRIC,
    calculationType: 0,
    srv6Locator: '2001:db8:fa81::/48',
    primaryArea: 'Jia Musa',
    targetArea: 'Ravi Siphon',
    nodes: ['JiaMusa-BNG', 'RaviSiphon-Express', 'TownHall-Optical'],
    primaryLinkHops: 2,
    baselineLatencyMs: 1.15,
    defaultSpfLatencyMs: 1.90,
    srlgExclusionApplied: false,
    excludedLinks: [],
    capacityGbps: 100,
    monthlyRevenuePkr: 2850000,
    subscribersCount: 420
  },
  {
    id: 130,
    name: 'Flex-Algo 130: Disjoint SRLG Underground Security Plane (Civil / Hospital)',
    metricType: FLEX_ALGO_CONSTANTS.METRIC_TYPES.TE_METRIC,
    calculationType: 0,
    srv6Locator: '2001:db8:fa82::/48',
    primaryArea: 'Baradari',
    targetArea: 'Vandala Road',
    nodes: ['Baradari-Core', 'Duct-Underground-01', 'VandalaClinic-Edge'],
    primaryLinkHops: 2,
    baselineLatencyMs: 1.35,
    defaultSpfLatencyMs: 2.10,
    srlgExclusionApplied: true,
    excludedLinks: ['Aerial-GT-Road-Pole-Run'],
    capacityGbps: 40,
    monthlyRevenuePkr: 2400000,
    subscribersCount: 260
  },
  {
    id: 131,
    name: 'Flex-Algo 131: Green Energy Solar-Powered Routing Plane',
    metricType: FLEX_ALGO_CONSTANTS.METRIC_TYPES.IGP,
    calculationType: 0,
    srv6Locator: '2001:db8:fa83::/48',
    primaryArea: 'Shahdara Town',
    targetArea: 'Begum Kot',
    nodes: ['TownHall-SolarHub', 'BegumKot-SolarHub'],
    primaryLinkHops: 1,
    baselineLatencyMs: 0.95,
    defaultSpfLatencyMs: 1.40,
    srlgExclusionApplied: false,
    excludedLinks: [],
    capacityGbps: 20,
    monthlyRevenuePkr: 1950000,
    subscribersCount: 310
  },
  {
    id: 0,
    name: 'Default Algo 0: Standard IGP Shortest Path First (Broadband Default)',
    metricType: FLEX_ALGO_CONSTANTS.METRIC_TYPES.IGP,
    calculationType: 0,
    srv6Locator: '2001:db8:fa00::/48',
    primaryArea: 'All Shahdara Sectors',
    targetArea: 'Core Mesh',
    nodes: ['Baradari-Core', 'JiaMusa-BNG', 'TownHall-Optical', 'BegumKot-Edge', 'RaviSiphon-Express'],
    primaryLinkHops: 4,
    baselineLatencyMs: 2.45,
    defaultSpfLatencyMs: 2.45,
    srlgExclusionApplied: false,
    excludedLinks: [],
    capacityGbps: 100,
    monthlyRevenuePkr: 4100000,
    subscribersCount: 1450
  }
];

// In-memory simulation state
let selectedFlexAlgoId = FLEX_ALGO_CONSTANTS.DEFAULT_ALGO_ID;
let simTrafficLoadGbps = FLEX_ALGO_CONSTANTS.DEFAULT_TRAFFIC_LOAD_GBPS;
let simExcludeMicrowave = true;
let simExcludeSrlg = true;
let simStrictEncryption = false;

export function getFlexAlgoSelectedId() {
  return selectedFlexAlgoId;
}

export function setFlexAlgoSelectedId(id) {
  const numId = _strictNum(id);
  if (numId !== null && Number.isInteger(numId) && SHAHDARA_FLEX_ALGOS.some(a => a.id === numId)) {
    selectedFlexAlgoId = numId;
  }
}

export function getFlexAlgoTrafficLoadGbps() {
  return simTrafficLoadGbps;
}

export function setFlexAlgoTrafficLoadGbps(load) {
  const n = _strictNum(load);
  if (n !== null && n >= 0) simTrafficLoadGbps = Math.max(1, Math.min(100, n));
}

export function getFlexAlgoExcludeMicrowave() {
  return simExcludeMicrowave;
}

export function setFlexAlgoExcludeMicrowave(enabled) {
  const f = _flagState(enabled);
  if (f !== null) simExcludeMicrowave = f;
}

export function getFlexAlgoExcludeSrlg() {
  return simExcludeSrlg;
}

export function setFlexAlgoExcludeSrlg(enabled) {
  const f = _flagState(enabled);
  if (f !== null) simExcludeSrlg = f;
}

export function getFlexAlgoStrictEncryption() {
  return simStrictEncryption;
}

export function setFlexAlgoStrictEncryption(enabled) {
  const f = _flagState(enabled);
  if (f !== null) simStrictEncryption = f;
}

export function resetFlexAlgoSimState() {
  selectedFlexAlgoId = FLEX_ALGO_CONSTANTS.DEFAULT_ALGO_ID;
  simTrafficLoadGbps = FLEX_ALGO_CONSTANTS.DEFAULT_TRAFFIC_LOAD_GBPS;
  simExcludeMicrowave = true;
  simExcludeSrlg = true;
  simStrictEncryption = false;
}

/**
 * Calculate dynamic path latency taking into account link constraints and queuing load.
 */
export function calculateFlexAlgoPathLatency(baselineLatencyMs = 0.82, hops = 2, loadGbps = 8, capacityGbps = 20) {
  const baseRaw = _strictNum(baselineLatencyMs);
  const baseValid = baseRaw !== null && baseRaw >= 0;
  const baseline = !baseValid ? 999 : Math.min(1000, baseRaw);
  const loadRaw = _strictNum(loadGbps);
  const capRaw = _strictNum(capacityGbps);
  const loadValid = loadRaw !== null && loadRaw >= 0 && capRaw !== null && capRaw > 0;
  const loadRatio = loadValid ? _clamp(Math.min(1000, loadRaw) / Math.min(1000, capRaw), 0, 1.0) : 1.0;
  const queuingDelayMs = loadRatio > 0.70 ? Number((((loadRatio - 0.70) / 0.30) * 0.45).toFixed(3)) : 0;
  const pathLatencyMs = Math.min(1000, Number((baseline + queuingDelayMs).toFixed(3)));
  return {
    baselineLatencyMs: baseline, queuingDelayMs, pathLatencyMs,
    loadRatio: Number((loadRatio * 100).toFixed(1))
  };
}

/**
 * Calculate percentage latency reduction vs Default SPF Algo 0.
 */
export function calculateFlexAlgoLatencyReduction(flexLatencyMs = 0.82, defaultSpfLatencyMs = 2.45) {
  const flex = _strictNum(flexLatencyMs);
  const spf = _strictNum(defaultSpfLatencyMs);
  if (flex === null || flex < 0 || flex > 1000 || spf === null || spf <= 0 || spf > 1000) return 0;
  const reduction = ((spf - flex) / spf) * 100;
  return Number(_clamp(reduction, 0, 100).toFixed(1));
}

/**
 * Calculate complete Flex-Algo topology dynamics and status evaluation.
 */
export function calculateFlexAlgoDynamics(algo, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let invalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  if (_flagState(og('invalidEvidence', false)) === true) invalid = true;
  let selectedAlgo;
  if (algo === null || algo === undefined) {
    selectedAlgo = SHAHDARA_FLEX_ALGOS.find(a => a.id === selectedFlexAlgoId) || SHAHDARA_FLEX_ALGOS[0];
  } else if (_plainObj(algo)) {
    if (_spreadBad(algo)) invalid = true;
    const idRaw = _safeGet(algo, 'id', undefined);
    const idNum = _strictNum(idRaw);
    const found = idNum !== null && Number.isInteger(idNum)
      ? SHAHDARA_FLEX_ALGOS.find(a => a.id === idNum) : null;
    if (found) selectedAlgo = found;
    else { invalid = true; selectedAlgo = SHAHDARA_FLEX_ALGOS[0]; }
  } else {
    invalid = true; selectedAlgo = SHAHDARA_FLEX_ALGOS[0];
  }
  let trafficLoad = simTrafficLoadGbps;
  const loadRaw = og('trafficLoadGbps', undefined);
  if (loadRaw !== undefined) {
    const b = _bound(loadRaw, 0, 1000, selectedAlgo.capacityGbps + 1);
    trafficLoad = b.value; if (b.invalid) invalid = true;
  }
  const flagOpt = (k, fallback, failValue) => {
    const v = og(k, undefined);
    if (v === undefined) return fallback;
    const f = _flagState(v);
    if (f === null) { invalid = true; return failValue; }
    return f;
  };
  const excludeMicrowave = flagOpt('excludeMicrowave', simExcludeMicrowave, false);
  const excludeSrlg = flagOpt('excludeSrlg', simExcludeSrlg, false);
  const strictEncryption = flagOpt('strictEncryption', simStrictEncryption, true);
  const latencyData = calculateFlexAlgoPathLatency(
    selectedAlgo.baselineLatencyMs, selectedAlgo.primaryLinkHops, trafficLoad, selectedAlgo.capacityGbps);
  const latencySavingsPercent = calculateFlexAlgoLatencyReduction(latencyData.pathLatencyMs, selectedAlgo.defaultSpfLatencyMs);
  const headroomGbps = Math.max(0, selectedAlgo.capacityGbps - trafficLoad);
  let status = FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT;
  let statusClass = 'optimal';
  const microwaveRisk = (selectedAlgo.excludedLinks || []).some(l => /microwave/i.test(String(l)));
  if (invalid || trafficLoad > selectedAlgo.capacityGbps) {
    status = FLEX_ALGO_CONSTANTS.STATUS.LATENCY_ELEVATED; statusClass = 'critical';
  } else if (strictEncryption && !selectedAlgo.encrypted) {
    status = FLEX_ALGO_CONSTANTS.STATUS.AFFINITY_VIOLATION; statusClass = 'degraded';
  } else if (!excludeMicrowave && microwaveRisk) {
    status = FLEX_ALGO_CONSTANTS.STATUS.AFFINITY_VIOLATION; statusClass = 'degraded';
  } else if (!excludeSrlg || !selectedAlgo.srlgExclusionApplied) {
    status = FLEX_ALGO_CONSTANTS.STATUS.SRLG_RISK; statusClass = 'degraded';
  } else if (latencyData.pathLatencyMs > 2.0 && selectedAlgo.id === 128) {
    status = FLEX_ALGO_CONSTANTS.STATUS.LATENCY_ELEVATED; statusClass = 'degraded';
  }
  return {
    algo: selectedAlgo, trafficLoadGbps: trafficLoad, excludeMicrowave, excludeSrlg,
    strictEncryption, latencyData, latencySavingsPercent, headroomGbps, status, statusClass,
    invalidEvidence: invalid
  };
}

/**
 * Calculate multi-plane aggregate metrics across all Shahdara Flex-Algos.
 */
export function calculateFlexAlgoMetrics(state = {}, options = {}) {
  const stateBad = _spreadBad(_plainObj(state) ? state : {});
  let currentDynamics;
  if (stateBad) {
    const opts = _plainObj(options) ? options : {};
    const clean = { invalidEvidence: true };
    for (const k of ['trafficLoadGbps', 'excludeMicrowave', 'excludeSrlg', 'strictEncryption']) {
      const v = _safeGet(opts, k, undefined); if (v !== undefined) clean[k] = v;
    }
    currentDynamics = calculateFlexAlgoDynamics(null, clean);
  } else {
    currentDynamics = calculateFlexAlgoDynamics(null, options);
  }
  const algos = SHAHDARA_FLEX_ALGOS;
  let totalCapacityGbps = 0; let totalRevenuePkr = 0; let totalSubscribers = 0;
  algos.forEach(a => {
    totalCapacityGbps += a.capacityGbps;
    totalRevenuePkr += a.monthlyRevenuePkr;
    totalSubscribers += a.subscribersCount;
  });
  const avgLatencySavings = Number(
    (algos.filter(a => a.id > 0).reduce((acc, a) => acc + calculateFlexAlgoLatencyReduction(a.baselineLatencyMs, a.defaultSpfLatencyMs), 0) / (algos.length - 1)).toFixed(1)
  );
  return { totalPlanes: algos.length, totalCapacityGbps, totalRevenuePkr,
    totalSubscribers, avgLatencySavings, currentDynamics };
}

/**
 * Pure-vector SVG visualizer for Multi-Plane Flex-Algo Topology and Path Routing.
 */
export function renderFlexAlgoDiagramSvg(dynamics, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let optInvalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { optInvalid = true; return fb; } };
  const safe = _flexSafe(dynamics);
  const a = safe.a;
  const d = optInvalid
    ? { ...safe.d, status: 'UNKNOWN (invalid evidence)', statusClass: 'critical' } : safe.d;
  const isDark = _flagState(og('isDark', false)) === true;

  const bg = isDark ? '#0f172a' : '#ffffff';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const borderCol = isDark ? '#334155' : '#e2e8f0';

  // Plane styling colors
  const planeColors = {
    128: '#8b5cf6', // Purple - Low Latency
    129: '#06b6d4', // Cyan - High Throughput
    130: '#10b981', // Emerald - SRLG Disjoint
    131: '#eab308', // Amber - Solar Green
    0:   '#f97316'  // Orange - Default IGP
  };

  const primaryCol = planeColors[a.id] || '#6366f1';

  const width = 800;
  const height = 400;

  // Node graph coordinates across Shahdara geography
  const nodeMap = {
    'Baradari-Core': { x: 120, y: 150, name: 'Baradari' },
    'TownHall-Optical': { x: 300, y: 100, name: 'Town Hall' },
    'TownHall-SolarHub': { x: 300, y: 100, name: 'Town Hall' },
    'Duct-Underground-01': { x: 300, y: 220, name: 'UG Duct' },
    'BegumKot-Edge': { x: 680, y: 150, name: 'Begum Kot' },
    'BegumKot-SolarHub': { x: 680, y: 150, name: 'Begum Kot' },
    'JiaMusa-BNG': { x: 260, y: 260, name: 'Jia Musa' },
    'RaviSiphon-Express': { x: 520, y: 100, name: 'Ravi Siphon' },
    'VandalaClinic-Edge': { x: 500, y: 240, name: 'Vandala Rd' }
  };

  // Build path polyline points
  const pathPoints = (a.nodes || []).map(n => nodeMap[n] ? `${nodeMap[n].x},${nodeMap[n].y}` : null).filter(Boolean);
  const pathD = pathPoints.length > 0 ? `M ${pathPoints.join(' L ')}` : '';

  // Node markers
  let nodesMarkup = '';
  Object.keys(nodeMap).forEach(key => {
    const node = nodeMap[key];
    const isInPath = a.nodes && a.nodes.includes(key);
    const fill = isInPath ? primaryCol : (isDark ? '#334155' : '#cbd5e1');
    const radius = isInPath ? 14 : 9;

    nodesMarkup += `
      <g transform="translate(${node.x}, ${node.y})">
        <circle cx="0" cy="0" r="${radius}" fill="${fill}" stroke="${textMain}" stroke-width="${isInPath ? 2.5 : 1.5}" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.15))"/>
        ${isInPath ? `<circle cx="0" cy="0" r="${radius + 5}" fill="none" stroke="${primaryCol}" stroke-width="1.5" stroke-dasharray="3,3" opacity="0.7"/>` : ''}
        <text x="0" y="${radius + 16}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="${isInPath ? '700' : '500'}" fill="${isInPath ? textMain : textMuted}" text-anchor="middle">${node.name}</text>
      </g>
    `;
  });

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="flex-algo-svg" style="background:${bg}; border-radius:12px; width:100%; height:auto;">
      <!-- Title & Status Ribbon -->
      <text x="40" y="34" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="${textMain}">${_esc(a.name)}</text>
      <rect x="${width - 240}" y="18" width="200" height="24" rx="12" fill="${d.statusClass === 'optimal' ? '#10b98120' : (d.statusClass === 'critical' ? '#ef444420' : '#f59e0b20')}"/>
      <circle cx="${width - 226}" cy="30" r="5" fill="${d.statusClass === 'optimal' ? '#10b981' : (d.statusClass === 'critical' ? '#ef4444' : '#f59e0b')}"/>
      <text x="${width - 214}" y="34" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${d.statusClass === 'optimal' ? '#10b981' : (d.statusClass === 'critical' ? '#ef4444' : '#f59e0b')}">${_esc(d.status.split('(')[0].trim())}</text>

      <!-- Multi-Plane Navigation Strip -->
      <g transform="translate(40, 56)">
        <rect x="0" y="0" width="${width - 80}" height="32" rx="6" fill="${isDark ? '#1e293b' : '#f1f5f9'}"/>
        <text x="16" y="20" font-family="system-ui, sans-serif" font-size="10.5" fill="${textMuted}">FAD LOCATOR: <tspan font-family="monospace" font-weight="700" fill="${primaryCol}">${_esc(a.srv6Locator)}</tspan> | METRIC: <tspan font-weight="700" fill="${textMain}">${_esc(a.metricType.split('(')[0].trim())}</tspan> | SRLG EXCLUSION: <tspan font-weight="700" fill="${d.excludeSrlg ? '#10b981' : textMuted}">${d.excludeSrlg ? 'ACTIVE' : 'OFF'}</tspan></text>
      </g>

      <!-- Background Mesh Lines (Default IGP Topology) -->
      <g stroke="${borderCol}" stroke-width="1.5" stroke-dasharray="2,2" opacity="0.6">
        <line x1="120" y1="150" x2="300" y2="100"/>
        <line x1="300" y1="100" x2="520" y2="100"/>
        <line x1="520" y1="100" x2="680" y2="150"/>
        <line x1="120" y1="150" x2="260" y2="260"/>
        <line x1="260" y1="260" x2="500" y2="240"/>
        <line x1="500" y1="240" x2="680" y2="150"/>
        <line x1="120" y1="150" x2="300" y2="220"/>
        <line x1="300" y1="220" x2="500" y2="240"/>
      </g>

      <!-- Active Flex-Algo Computed SPF Path -->
      ${pathD ? `<path d="${pathD}" fill="none" stroke="${primaryCol}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" filter="drop-shadow(0 2px 6px ${primaryCol}40)"/>` : ''}

      <!-- Nodes Layer -->
      ${nodesMarkup}

      <!-- Bottom Telemetry HUD Ribbon -->
      <g transform="translate(40, 314)">
        <rect x="0" y="0" width="${width - 80}" height="70" rx="8" fill="${isDark ? '#1e293b' : '#f8fafc'}" stroke="${borderCol}" stroke-width="1"/>

        <!-- Cell 1: Path Latency -->
        <text x="20" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">FLEX-ALGO LATENCY</text>
        <text x="20" y="46" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="${primaryCol}">${d.latencyData.pathLatencyMs} ms</text>
        <text x="20" y="59" font-family="system-ui, sans-serif" font-size="8.5" fill="${textMuted}">SPF: ${a.defaultSpfLatencyMs} ms (${d.latencySavingsPercent}% faster)</text>

        <!-- Cell 2: SRLG Disjointness -->
        <text x="240" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">SRLG PROTECTION</text>
        <text x="240" y="46" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${a.srlgExclusionApplied ? '#10b981' : '#f59e0b'}">${a.srlgExclusionApplied ? 'Disjoint Protected' : 'Shared Risk Common'}</text>
        <text x="240" y="59" font-family="system-ui, sans-serif" font-size="8.5" fill="${textMuted}">${a.excludedLinks.length} excluded risky spans</text>

        <!-- Cell 3: Throughput Headroom -->
        <text x="440" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">PLANE HEADROOM</text>
        <text x="440" y="46" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${textMain}">${d.headroomGbps} / ${a.capacityGbps} Gbps</text>
        <text x="440" y="59" font-family="system-ui, sans-serif" font-size="8.5" fill="${textMuted}">Load: ${d.trafficLoadGbps} Gbps (${d.latencyData.loadRatio}%)</text>

        <!-- Cell 4: Recurring Revenue -->
        <text x="610" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">PLANE REVENUE</text>
        <text x="610" y="46" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${textMain}">${formatPKR(a.monthlyRevenuePkr)}</text>
        <text x="610" y="59" font-family="system-ui, sans-serif" font-size="8.5" fill="${textMuted}">${a.subscribersCount} Enterprise Accounts</text>
      </g>
    </svg>
  `;
}

/**
 * Generate formatted ASCII audit report for Flex-Algo telemetry.
 */
const _flexSafe = dynamics => {
  const d0 = _plainObj(dynamics) && _plainObj(_safeGet(dynamics, 'algo', undefined))
    ? dynamics : calculateFlexAlgoDynamics();
  let invalid = _spreadBad(d0);
  const dg = (k, fb) => { try { const v = d0[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  if (_flagState(dg('invalidEvidence', false)) === true) invalid = true;
  const algoRaw = _plainObj(dg('algo', undefined)) ? dg('algo', {}) : {};
  if (_spreadBad(algoRaw)) invalid = true;
  const ag = (k, fb) => { try { const v = algoRaw[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  const catalog = SHAHDARA_FLEX_ALGOS.find(x => x.id === _strictNum(ag('id', undefined)));
  const idB = _bound(ag('id', -1), -1, 100000, -1); if (idB.invalid) invalid = true;
  const capB = _bound(ag('capacityGbps', catalog ? catalog.capacityGbps : 0), 0, 1000, 0); if (capB.invalid) invalid = true;
  const spfB = _bound(ag('defaultSpfLatencyMs', catalog ? catalog.defaultSpfLatencyMs : 0), 0, 1000, 0); if (spfB.invalid) invalid = true;
  const revB = _bound(ag('monthlyRevenuePkr', catalog ? catalog.monthlyRevenuePkr : 0), 0, 100000000, 0); if (revB.invalid) invalid = true;
  const subsB = _bound(ag('subscribersCount', catalog ? catalog.subscribersCount : 0), 0, 100000, 0); if (subsB.invalid) invalid = true;
  const calcB = _bound(ag('calculationType', catalog ? catalog.calculationType : 0), 0, 100, 0); if (calcB.invalid) invalid = true;
  const textList = v => (Array.isArray(v) ? v : []).map(x => _safeText(x)).filter(Boolean);
  const a = { id: idB.value,
    name: _safeText(ag('name', ''), 'UNKNOWN Flex-Algo plane'),
    calculationType: calcB.value,
    metricType: _safeText(ag('metricType', ''), 'UNKNOWN'),
    srv6Locator: _safeText(ag('srv6Locator', ''), 'UNKNOWN'),
    primaryArea: _safeText(ag('primaryArea', ''), 'UNKNOWN'),
    targetArea: _safeText(ag('targetArea', ''), 'UNKNOWN'),
    nodes: textList(ag('nodes', catalog ? catalog.nodes : [])),
    excludedLinks: textList(ag('excludedLinks', catalog ? catalog.excludedLinks : [])),
    capacityGbps: capB.value, defaultSpfLatencyMs: spfB.value,
    monthlyRevenuePkr: revB.value, subscribersCount: subsB.value,
    srlgExclusionApplied: _flagState(ag('srlgExclusionApplied', catalog ? catalog.srlgExclusionApplied : false)) === true };
  const latRaw = _plainObj(dg('latencyData', undefined)) ? dg('latencyData', {}) : {};
  if (_spreadBad(latRaw)) invalid = true;
  const pathB = _bound(_safeGet(latRaw, 'pathLatencyMs', 999), 0, 1000, 999); if (pathB.invalid) invalid = true;
  const queueB = _bound(_safeGet(latRaw, 'queuingDelayMs', 0), 0, 1000, 0); if (queueB.invalid) invalid = true;
  const ratioB = _bound(_safeGet(latRaw, 'loadRatio', 100), 0, 100, 100); if (ratioB.invalid) invalid = true;
  const trafficB = _bound(dg('trafficLoadGbps', 0), 0, 1000, 0); if (trafficB.invalid) invalid = true;
  const headB = _bound(dg('headroomGbps', 0), 0, 1000, 0); if (headB.invalid) invalid = true;
  const flagField = (k, fb) => {
    const v = dg(k, undefined);
    if (v === undefined) return fb;
    const f = _flagState(v);
    if (f === null) { invalid = true; return false; }
    return f;
  };
  const excludeSrlg = flagField('excludeSrlg', false);
  const excludeMicrowave = flagField('excludeMicrowave', false);
  const strictEncryption = flagField('strictEncryption', false);
  const written = _matchValue(Object.values(FLEX_ALGO_CONSTANTS.STATUS), dg('status', undefined));
  if (!written) invalid = true;
  const evidenceBad = invalid || trafficB.value > a.capacityGbps
    || pathB.value > 10 || ratioB.value >= 100
    || (written === FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT && (!excludeSrlg || !a.srlgExclusionApplied));
  let status = written || 'UNKNOWN (invalid evidence)';
  let statusClass = 'critical';
  if (evidenceBad) {
    status = invalid ? 'UNKNOWN (invalid evidence)' : FLEX_ALGO_CONSTANTS.STATUS.LATENCY_ELEVATED;
    statusClass = 'critical';
  } else if (status === FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT) statusClass = 'optimal';
  else statusClass = 'degraded';
  const savings = evidenceBad ? 0
    : calculateFlexAlgoLatencyReduction(pathB.value, a.defaultSpfLatencyMs);
  const d = { algo: a, status, statusClass,
    trafficLoadGbps: trafficB.value,
    headroomGbps: evidenceBad ? Math.max(0, Math.min(headB.value, a.capacityGbps)) : headB.value,
    latencySavingsPercent: savings,
    excludeSrlg, excludeMicrowave, strictEncryption,
    latencyData: { pathLatencyMs: pathB.value, queuingDelayMs: queueB.value, loadRatio: ratioB.value },
    invalidEvidence: invalid };
  return { d, a, invalid };
};
export function generateFlexAlgoReport(dynamics, options = {}) {
  const { d, a } = _flexSafe(dynamics);

  const lines = [
    '================================================================================',
    '    SHAHDARA CARRIER METRO NETWORK - FLEXIBLE ALGORITHM (RFC 9350) REPORT      ',
    '================================================================================',
    `Date & Time        : ${new Date().toISOString()}`,
    `Algorithm ID (FAD) : Flex-Algo ${a.id}`,
    `Plane Description  : ${a.name}`,
    `Calculation Type   : Type ${a.calculationType} (Dijkstra Shortest Path First)`,
    `Optimization Metric: ${a.metricType}`,
    `SRv6 FAD Locator   : ${a.srv6Locator}`,
    `Carrier Span       : ${a.primaryArea} -> ${a.targetArea}`,
    `Monthly Recurring  : ${formatPKR(a.monthlyRevenuePkr)} (${a.subscribersCount} Subscribers)`,
    '--------------------------------------------------------------------------------',
    'CALCULATED PATH TELEMETRY & LATENCY SAVINGS:',
    `  Path Latency           : ${d.latencyData.pathLatencyMs} ms`,
    `  Queuing Delay Added    : ${d.latencyData.queuingDelayMs} ms (Traffic: ${d.trafficLoadGbps} / ${a.capacityGbps} Gbps)`,
    `  Default SPF Latency    : ${a.defaultSpfLatencyMs} ms`,
    `  Latency Reduction      : ${d.latencySavingsPercent}% faster than default IGP plane`,
    `  Available Headroom     : ${d.headroomGbps} Gbps (${d.latencyData.loadRatio}% utilized)`,
    `  Forwarding Health      : ${d.status}`,
    '--------------------------------------------------------------------------------',
    'SRLG CONSTRAINTS & EXCLUDED RISKY SPANS:',
    `  SRLG Disjoint Protection : ${d.excludeSrlg ? 'Enabled' : 'Disabled'}`,
    `  Microwave Radio Bypass  : ${d.excludeMicrowave ? 'Active (Rain fade zeroed)' : 'Inactive'}`,
    `  Strict MACsec Encrypted : ${d.strictEncryption ? 'Enforced' : 'Unrestricted'}`,
    ...(a.excludedLinks.length > 0
      ? a.excludedLinks.map((link, idx) => `  [Excluded Link ${idx + 1}] ${link}`)
      : ['  No link exclusion constraints configured.']),
    '--------------------------------------------------------------------------------',
    'COMPUTED HOP NODES IN FLEX-ALGO TOPOLOGY:',
    ...(a.nodes || []).map((node, idx) => `  [Hop ${idx + 1}] ${node}`),
    '================================================================================'
  ];

  return lines.join('\n');
}

/**
 * Export Flex-Algo telemetry snapshot to JSON string.
 */
export function exportFlexAlgoJson(dynamics) {
  const { d } = _flexSafe(dynamics);
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    standard: 'IETF RFC 9350 / RFC 9351',
    algo: d.algo,
    telemetry: {
      trafficLoadGbps: d.trafficLoadGbps,
      headroomGbps: d.headroomGbps,
      pathLatencyMs: d.latencyData.pathLatencyMs,
      defaultSpfLatencyMs: d.algo.defaultSpfLatencyMs,
      latencySavingsPercent: d.latencySavingsPercent,
      excludeMicrowave: d.excludeMicrowave,
      excludeSrlg: d.excludeSrlg,
      strictEncryption: d.strictEncryption,
      status: d.status
    }
  }, null, 2);
}

/**
 * Export Flex-Algo telemetry snapshot to CSV string.
 */
export function exportFlexAlgoCsv(dynamics) {
  const { d, a } = _flexSafe(dynamics);

  const headers = [
    'AlgoId',
    'Name',
    'MetricType',
    'Srv6Locator',
    'PrimaryArea',
    'TargetArea',
    'PathLatencyMs',
    'DefaultSpfLatencyMs',
    'LatencySavingsPercent',
    'CapacityGbps',
    'TrafficLoadGbps',
    'HeadroomGbps',
    'SrlgProtected',
    'Status',
    'MonthlyRevenuePkr'
  ];

  const row = [
    a.id,
    _csvCell(a.name, true),
    _csvCell(a.metricType, true),
    _csvCell(a.srv6Locator, true),
    _csvCell(a.primaryArea, true),
    _csvCell(a.targetArea, true),
    d.latencyData.pathLatencyMs,
    a.defaultSpfLatencyMs,
    d.latencySavingsPercent,
    a.capacityGbps,
    d.trafficLoadGbps,
    d.headroomGbps,
    a.srlgExclusionApplied ? 'true' : 'false',
    _csvCell(d.status, true),
    a.monthlyRevenuePkr
  ];

  return headers.join(',') + '\n' + row.join(',');
}

/**
 * Modal and dashboard card UI controller for Flex-Algo Matrix.
 */
const _flexWiredDocs = new WeakSet();
export function setupFlexAlgoModal(state = {}, options = {}) {
  const opts = _obj(options);
  const doc = opts.document || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  const alreadyWired = _flexWiredDocs.has(doc);
  if (!alreadyWired) _flexWiredDocs.add(doc);

  const modal = doc.getElementById('dashboardFlexAlgoModal');
  const openBtn = doc.getElementById('dashboardOpenFlexAlgoModalBtn');
  const closeBtn = doc.getElementById('dashboardFlexAlgoModalCloseBtn');

  const cardChart = doc.getElementById('dashboardFlexAlgoChart');
  const modalDiagram = doc.getElementById('flexAlgoModalDiagramContainer');

  const algoSelect = doc.getElementById('flexAlgoSelect');
  const loadSlider = doc.getElementById('flexAlgoLoadSlider');
  const loadLabel = doc.getElementById('flexAlgoLoadLabel');
  const srlgToggle = doc.getElementById('flexAlgoSrlgToggle');
  const microwaveToggle = doc.getElementById('flexAlgoMicrowaveToggle');
  const resetBtn = doc.getElementById('flexAlgoResetBtn');

  // Stats in modal
  const statStatus = doc.getElementById('flexAlgoStatStatus');
  const statLatency = doc.getElementById('flexAlgoStatLatency');
  const statSavings = doc.getElementById('flexAlgoStatSavings');
  const statHeadroom = doc.getElementById('flexAlgoStatHeadroom');
  const statSrlg = doc.getElementById('flexAlgoStatSrlg');
  const statCapacity = doc.getElementById('flexAlgoStatCapacity');

  // Action buttons
  const filterAreaBtn = doc.getElementById('flexAlgoFilterAreaBtn');
  const exportJsonBtn = doc.getElementById('flexAlgoExportJsonBtn');
  const exportCsvBtn = doc.getElementById('flexAlgoExportCsvBtn');
  const copyReportBtn = doc.getElementById('flexAlgoCopyReportBtn');

  function renderView() {
    const isDark = doc.documentElement && doc.documentElement.getAttribute('data-theme') === 'dark';
    const dyn = calculateFlexAlgoDynamics();

    // Render SVG into card
    if (cardChart) {
      cardChart.innerHTML = renderFlexAlgoDiagramSvg(dyn, { isDark });
    }

    // Render SVG into modal
    if (modalDiagram) {
      modalDiagram.innerHTML = renderFlexAlgoDiagramSvg(dyn, { isDark });
    }

    // Update modal stat HUD
    if (statStatus) {
      statStatus.textContent = dyn.status.split('(')[0].trim();
      statStatus.className = 'flex-algo-stat-val ' + dyn.statusClass;
    }
    if (statLatency) {
      statLatency.textContent = `${dyn.latencyData.pathLatencyMs} ms`;
    }
    if (statSavings) {
      statSavings.textContent = `${dyn.latencySavingsPercent}% vs SPF`;
    }
    if (statHeadroom) {
      statHeadroom.textContent = `${dyn.headroomGbps} Gbps`;
      statHeadroom.style.color = dyn.headroomGbps > 0 ? 'var(--color-success, #10b981)' : 'var(--color-danger, #ef4444)';
    }
    if (statSrlg) {
      statSrlg.textContent = dyn.algo.srlgExclusionApplied ? 'Disjoint Protected' : 'Shared Risk';
    }
    if (statCapacity) {
      statCapacity.textContent = `${dyn.algo.capacityGbps} Gbps`;
    }

    // Labels
    if (loadLabel && loadSlider) {
      loadLabel.textContent = `${loadSlider.value} Gbps`;
    }
  }

  // Event handlers (duplicate wiring guard)
  if (!alreadyWired) {
  if (algoSelect) {
    algoSelect.addEventListener('change', () => {
      setFlexAlgoSelectedId(algoSelect.value);
      renderView();
    });
  }

  if (loadSlider) {
    loadSlider.addEventListener('input', () => {
      setFlexAlgoTrafficLoadGbps(loadSlider.value);
      renderView();
    });
  }

  if (srlgToggle) {
    srlgToggle.addEventListener('change', () => {
      setFlexAlgoExcludeSrlg(srlgToggle.checked);
      renderView();
    });
  }

  if (microwaveToggle) {
    microwaveToggle.addEventListener('change', () => {
      setFlexAlgoExcludeMicrowave(microwaveToggle.checked);
      renderView();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetFlexAlgoSimState();
      if (algoSelect) algoSelect.value = getFlexAlgoSelectedId();
      if (loadSlider) loadSlider.value = getFlexAlgoTrafficLoadGbps();
      if (srlgToggle) srlgToggle.checked = getFlexAlgoExcludeSrlg();
      if (microwaveToggle) microwaveToggle.checked = getFlexAlgoExcludeMicrowave();
      renderView();
      if (typeof opts.onToast === 'function') {
        opts.onToast('Flex-Algo parameters reset to baseline');
      }
    });
  }

  if (filterAreaBtn) {
    filterAreaBtn.addEventListener('click', () => {
      const dyn = calculateFlexAlgoDynamics();
      if (typeof opts.onFilterArea === 'function') {
        opts.onFilterArea(dyn.algo.primaryArea);
      }
      if (modal && typeof modal.close === 'function') {
        modal.close();
      }
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      const jsonStr = exportFlexAlgoJson();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(jsonStr);
      }
      if (typeof opts.onToast === 'function') {
        opts.onToast('Flex-Algo JSON telemetry copied to clipboard');
      }
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      const csvStr = exportFlexAlgoCsv();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(csvStr);
      }
      if (typeof opts.onToast === 'function') {
        opts.onToast('Flex-Algo CSV telemetry copied to clipboard');
      }
    });
  }

  if (copyReportBtn) {
    copyReportBtn.addEventListener('click', () => {
      const report = generateFlexAlgoReport();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(report);
      }
      if (typeof opts.onToast === 'function') {
        opts.onToast('Flex-Algo RFC 9350 audit report copied to clipboard');
      }
    });
  }

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      if (algoSelect) algoSelect.value = getFlexAlgoSelectedId();
      if (loadSlider) loadSlider.value = getFlexAlgoTrafficLoadGbps();
      if (srlgToggle) srlgToggle.checked = getFlexAlgoExcludeSrlg();
      if (microwaveToggle) microwaveToggle.checked = getFlexAlgoExcludeMicrowave();
      renderView();
      if (typeof modal.showModal === 'function') {
        modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      if (typeof modal.close === 'function') {
        modal.close();
      } else {
        modal.removeAttribute('open');
      }
    });
  }

  }
  // Initial draw
  renderView();

  return {
    open: () => {
      if (modal) {
        if (typeof modal.showModal === 'function') modal.showModal();
        else modal.setAttribute('open', '');
        renderView();
      }
    },
    close: () => {
      if (modal) {
        if (typeof modal.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    },
    render: renderView
  };
}
