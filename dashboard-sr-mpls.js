import { formatPKR } from './core.js';

// Strict telemetry guards: invalid/forged evidence never certifies Optimal.
// Re-audit layer: fullwidth/tatweel canonical reading, compound-placeholder,
// getter isolation, absurd-value clamps. Stored shapes are never rewritten;
// canonical forms are only used for matching/reading.
function _foldText(v){return String(v??'').replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ').replace(/\u0640/g,'').replace(/\u066B/g,'.').replace(/\u066C/g,',').replace(/[\u2212\u2010-\u2015]/g,'-').replace(/[\u202A-\u202E\u2066-\u2069]/g,'');}
function _foldDigits(s){return _foldText(s).replace(/[\u0660-\u0669\u06F0-\u06F9]/g,c=>{const n=c.charCodeAt(0);return String(n>=0x06F0?n-0x06F0:n-0x0660);});}
function __strictNum(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim().replace(/,/g,'');if(!/^-?\d+(\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
function __fin(v,f=0){const n=__strictNum(v);return n===null?f:n;}
function _flagKind(v){if(v===true||v===1)return 'true';if(v===false||v===0)return 'false';if(typeof v!=='string')return 'unknown';const s=_foldText(v).trim().toLowerCase().replace(/[.!。]+$/,'').trim();if(['true','yes','1','void','voided','cancelled','canceled','archived'].includes(s))return 'true';if(['false','no','0','active','live'].includes(s))return 'false';const t=s.split(/[^a-z0-9]+/).filter(Boolean);const hasT=t.some(x=>['true','yes','void','voided','archived'].includes(x));const hasF=t.some(x=>['false','no'].includes(x));if(hasT&&hasF)return 'ambiguous';return 'unknown';}
function __flag(v){const k=_flagKind(v);return k==='true'?true:k==='false'?false:null;}
function __esc(v){let s;try{s=String(v??'');}catch(e){s='';}return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function __csv(v){let s;try{s=String(v??'');}catch(e){s='';}s=_foldText(s).replace(/[\r\n]+/g,' ');if(/^\s*[=+\-@\t]/.test(s))s="'"+s.trimStart();return '"'+s.replace(/"/g,'""')+'"';}
function __own(o,k){return !!o&&typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);}
function _safe(fn,fb){try{return fn();}catch(e){return fb;}}
function _getState(o,k){try{return {ok:true,value:o==null?undefined:o[k]};}catch(e){return {ok:false,value:undefined};}}
function _get(o,k){return _getState(o,k).value;}
function _clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
function _clampFin(v,lo,hi,fb=0){const n=__strictNum(v);return n===null?fb:_clamp(n,lo,hi);}
function _money(v){const n=__strictNum(v);return n===null||n<0||n>100000000?null:n;}
function _canonKey(v){if(v===undefined||v===null)return '';return _foldText(v).trim().toLowerCase().replace(/[.!。]+$/,'').replace(/\s*-\s*/g,'-').replace(/\s*:\s*/g,':').replace(/\s+/g,' ').trim();}
function _canonEnum(obj,v){if(__own(obj,v))return v;if(typeof v!=='string')return null;const want=_foldText(v).trim().toUpperCase().replace(/[.!。]+$/,'').replace(/[\s-]+/g,'_');const hits=Object.keys(obj||{}).filter(k=>_foldText(k).trim().toUpperCase().replace(/[\s-]+/g,'_')===want);return hits.length===1?hits[0]:null;}
function _canonId(list,v){const rows=Array.isArray(list)?list:[];const exact=rows.find(r=>_get(r,'id')===v);if(exact)return exact.id;const want=_canonKey(v);if(!want)return null;const hits=rows.filter(r=>_canonKey(_get(r,'id'))===want);return hits.length===1?hits[0].id:null;}
function _canonArea(v){return _foldText(v).trim().toLowerCase().replace(/[.,;:!?()\[\]{}'"]/g,' ').replace(/\s+/g,' ').trim();}
function _isPlaceholder(v){if(typeof v!=='string')return true;if(/[\u0600-\u06FF]/.test(v.replace(/\u0640/g,'')))return false;const a=_canonArea(v);if(!a)return true;const words=new Set(['n','a','na','unknown','none','null','tbd','placeholder','missing','empty','nil','dash','no','not','available','area']);const toks=a.split(/[\s\/\-_]+/).filter(Boolean);if(toks.length===1)return words.has(toks[0])&&toks[0]!=='a'&&toks[0]!=='n';return toks.length>0&&toks.every(t=>words.has(t));}
function _areaMatch(area,aliases){if(typeof area!=='string'||_isPlaceholder(area))return false;const a=_canonArea(area);if(!a)return false;return (aliases||[]).some(al=>{if(typeof al!=='string'||!al.trim())return false;const x=_canonArea(al);if(!x)return false;if(a===x)return true;const esc=x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(^|[^a-z0-9])'+esc+'([^a-z0-9]|$)').test(a);});}
function _statusKind(c){let raw;for(const k of ['manualStatus','serviceStatus','status']){const st=_getState(c,k);if(!st.ok)return 'unknown';const v=st.value;if(v!==undefined&&v!==null&&String(v).trim()!==''){raw=v;break;}}if(raw===undefined)return 'unknown';const s=_foldText(raw).trim().toLowerCase().replace(/[.!。]+$/,'').trim();if(['archived','deleted','removed','gone'].includes(s))return 'archived';const toks=s.split(/[^a-z0-9]+/).filter(Boolean);const act=toks.some(t=>['active','online','connected','live'].includes(t));const off=toks.some(t=>['offline','inactive','disconnected','suspended'].includes(t));if(act&&off)return 'ambiguous';if(['active','online','connected','live'].includes(s))return 'active';if(['offline','inactive','disconnected','suspended'].includes(s))return 'offline';return 'unknown';}
function _safeClone(v,depth=0){if(typeof v==='number')return Number.isFinite(v)?_clamp(v,-100000000,100000000):0;if(v===null||typeof v==='string'||typeof v==='boolean')return v;if(depth>6)return null;if(Array.isArray(v))return v.slice(0,200).map(x=>_safe(()=>_safeClone(x,depth+1),null));if(v&&typeof v==='object'){const out={};for(const k of Object.keys(v).slice(0,200)){const st=_getState(v,k);out[k]=st.ok?_safe(()=>_safeClone(st.value,depth+1),null):null;}return out;}return null;}


/**
 * Carrier MPLS Segment Routing (SR-MPLS / SRv6 - RFC 8402 / RFC 8660 / RFC 8986)
 * Traffic Engineering (SR-TE) & Low-Latency Label-Switched Path (LSP) Matrix
 *
 * Models source-routed label switching across Shahdara ISP's metro core & aggregation
 * network, steering subscriber flows along explicit paths defined by Segment Identifiers (SIDs):
 * - Node/Prefix-SIDs from the Segment Routing Global Block (SRGB: 16000-23999)
 * - Adjacency-SIDs (Adj-SIDs: 24000-29999) for strict interface pin-down
 * - Binding-SIDs (BSID) for hierarchical policy enforcement
 *
 * Evaluates path propagation latency, Maximum SID Depth (MSD), Topology-Independent
 * Loop-Free Alternate (TI-LFA) sub-50ms fast-reroute protection switching, SR-MPLS vs SRv6
 * encapsulation overhead, and correlates core transport health with Shahdara subscriber
 * revenue and SLA commitments.
 */

export const SR_MPLS_CONSTANTS = {
  SRGB_START: 16000,
  SRGB_END: 23999,
  SRLB_START: 24000,
  SRLB_END: 29999,
  MAX_SID_DEPTH: 5,
  DEFAULT_TUNNEL_ID: 'sr-lsp-01',
  DEFAULT_OPTIMIZATION_METRIC: 'LATENCY',
  DEFAULT_PLANE_MODE: 'SR_MPLS',
  DEFAULT_INJECTED_CONGESTION_PCT: 0,
  TI_LFA_SWITCH_TIME_MS: 38, // Sub-50ms carrier carrier SLA fast-reroute
  LATENCY_SLA_TARGET_MS: 4.0,

  OPTIMIZATION_METRICS: {
    LATENCY: 'Minimum Latency (SLA Low Delay < 4ms)',
    BANDWIDTH: 'Maximum Bandwidth Capacity Headroom',
    HOPS: 'Shortest IGP Hop Count',
    DISJOINT_TE: 'Strict Disjoint Path (TI-LFA 1:1 Protected)'
  },

  PLANE_MODES: {
    SR_MPLS: 'SR-MPLS 32-bit Label Stack (RFC 8660)',
    SRV6: 'SRv6 128-bit IPv6 Segment Routing Header (RFC 8986)'
  },

  STATUS: {
    OPTIMAL: 'Optimal',
    WARNING: 'Warning',
    CRITICAL: 'Critical'
  }
};

export const SHAHDARA_SR_LSP_TUNNELS = [
  {
    id: 'sr-lsp-01',
    name: 'Primary Ring Low-Latency: PE-01 (Shahdara Core) to PE-02 (Kot Abdul Malik)',
    primaryArea: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Kot Abdul Malik', 'Baradari Road', 'Old Town'],
    ingressNode: 'PE-01 (Shahdara Core)',
    egressNode: 'PE-02 (Kot Abdul Malik)',
    ingressSid: 16001,
    egressSid: 16002,
    transitNodes: ['P-01 (Baradari)'],
    primarySegmentStack: [16003, 16002],
    primarySrv6Segments: ['2001:db8:1::3', '2001:db8:1::2'],
    backupSegmentStack: [16004, 16005, 16002],
    backupSrv6Segments: ['2001:db8:1::4', '2001:db8:1::5', '2001:db8:1::2'],
    baseLatencyMs: 1.8,
    backupLatencyMs: 3.4,
    allocatedBandwidthGbps: 10.0,
    currentLoadGbps: 4.8,
    bindingSid: 18001,
    pathHops: 2,
    backupHops: 3
  },
  {
    id: 'sr-lsp-02',
    name: 'Metro Transit Express: PE-01 (Shahdara Core) to ASBR-01 (Ravi Siphon Gateway)',
    primaryArea: 'Ravi Siphon',
    aliasAreas: ['Ravi Siphon', 'Siphon Road', 'Shahdara Town'],
    ingressNode: 'PE-01 (Shahdara Core)',
    egressNode: 'ASBR-01 (Ravi Siphon Transit)',
    ingressSid: 16001,
    egressSid: 16004,
    transitNodes: [],
    primarySegmentStack: [16004],
    primarySrv6Segments: ['2001:db8:1::4'],
    backupSegmentStack: [16003, 16004],
    backupSrv6Segments: ['2001:db8:1::3', '2001:db8:1::4'],
    baseLatencyMs: 1.2,
    backupLatencyMs: 2.6,
    allocatedBandwidthGbps: 25.0,
    currentLoadGbps: 16.2,
    bindingSid: 18002,
    pathHops: 1,
    backupHops: 2
  },
  {
    id: 'sr-lsp-03',
    name: 'North Sector Fiber Trunk: PE-02 (Kot Abdul Malik) to PE-03 (Vandala Road Aggr)',
    primaryArea: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town', 'Kot Abdul Malik'],
    ingressNode: 'PE-02 (Kot Abdul Malik)',
    egressNode: 'PE-03 (Vandala Road)',
    ingressSid: 16002,
    egressSid: 16005,
    transitNodes: ['P-02 (Farrukhabad Loop)'],
    primarySegmentStack: [16006, 16005],
    primarySrv6Segments: ['2001:db8:1::6', '2001:db8:1::5'],
    backupSegmentStack: [16001, 16005],
    backupSrv6Segments: ['2001:db8:1::1', '2001:db8:1::5'],
    baseLatencyMs: 2.4,
    backupLatencyMs: 4.8,
    allocatedBandwidthGbps: 10.0,
    currentLoadGbps: 6.1,
    bindingSid: 18003,
    pathHops: 2,
    backupHops: 2
  },
  {
    id: 'sr-lsp-04',
    name: 'Distribution Ring Express: PE-01 (Shahdara Core) to PE-04 (Farooq Ganj Access)',
    primaryArea: 'Farooq Ganj',
    aliasAreas: ['Farooq Ganj', 'Jia Musa', 'Farrukhabad'],
    ingressNode: 'PE-01 (Shahdara Core)',
    egressNode: 'PE-04 (Farooq Ganj Access)',
    ingressSid: 16001,
    egressSid: 16007,
    transitNodes: ['P-01 (Baradari)'],
    primarySegmentStack: [16003, 16007],
    primarySrv6Segments: ['2001:db8:1::3', '2001:db8:1::7'],
    backupSegmentStack: [16004, 16007],
    backupSrv6Segments: ['2001:db8:1::4', '2001:db8:1::7'],
    baseLatencyMs: 1.6,
    backupLatencyMs: 3.2,
    allocatedBandwidthGbps: 5.0,
    currentLoadGbps: 2.9,
    bindingSid: 18004,
    pathHops: 2,
    backupHops: 2
  },
  {
    id: 'sr-lsp-05',
    name: 'South Border Interconnect: PE-02 (Kot Abdul Malik) to PE-05 (Begum Kot Gateway)',
    primaryArea: 'Begum Kot',
    aliasAreas: ['Begum Kot', 'Kot Abdul Malik'],
    ingressNode: 'PE-02 (Kot Abdul Malik)',
    egressNode: 'PE-05 (Begum Kot Gateway)',
    ingressSid: 16002,
    egressSid: 16008,
    transitNodes: [],
    primarySegmentStack: [16008],
    primarySrv6Segments: ['2001:db8:1::8'],
    backupSegmentStack: [16001, 16008],
    backupSrv6Segments: ['2001:db8:1::1', '2001:db8:1::8'],
    baseLatencyMs: 1.4,
    backupLatencyMs: 2.9,
    allocatedBandwidthGbps: 10.0,
    currentLoadGbps: 5.4,
    bindingSid: 18005,
    pathHops: 1,
    backupHops: 2
  }
];

// Interactive state variables
let currentSelectedTunnelId = SR_MPLS_CONSTANTS.DEFAULT_TUNNEL_ID;
let currentOptimizationMetric = SR_MPLS_CONSTANTS.DEFAULT_OPTIMIZATION_METRIC;
let currentPlaneMode = SR_MPLS_CONSTANTS.DEFAULT_PLANE_MODE;
let currentInjectedCongestionPct = SR_MPLS_CONSTANTS.DEFAULT_INJECTED_CONGESTION_PCT;

export function getSrMplsSelectedTunnel() {
  return currentSelectedTunnelId;
}

export function setSrMplsSelectedTunnel(id) {
  const canon = _canonId(SHAHDARA_SR_LSP_TUNNELS, id);
  if (canon) currentSelectedTunnelId = canon;
}

export function getSrMplsOptimizationMetric() {
  return currentOptimizationMetric;
}

export function setSrMplsOptimizationMetric(metric) {
  const canon = _canonEnum(SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS, metric);
  if (canon) currentOptimizationMetric = canon;
}

export function getSrMplsPlaneMode() {
  return currentPlaneMode;
}

export function setSrMplsPlaneMode(mode) {
  const canon = _canonEnum(SR_MPLS_CONSTANTS.PLANE_MODES, mode);
  if (canon) currentPlaneMode = canon;
}

export function getSrMplsInjectedCongestionPct() {
  return currentInjectedCongestionPct;
}

export function setSrMplsInjectedCongestionPct(pct) {
  const num = __strictNum(pct);
  if (num !== null) {
    currentInjectedCongestionPct = Math.max(0, Math.min(100, Math.round(num)));
  }
}

export function resetSrMplsSimState() {
  currentSelectedTunnelId = SR_MPLS_CONSTANTS.DEFAULT_TUNNEL_ID;
  currentOptimizationMetric = SR_MPLS_CONSTANTS.DEFAULT_OPTIMIZATION_METRIC;
  currentPlaneMode = SR_MPLS_CONSTANTS.DEFAULT_PLANE_MODE;
  currentInjectedCongestionPct = SR_MPLS_CONSTANTS.DEFAULT_INJECTED_CONGESTION_PCT;
}

/**
 * Calculates Segment Routing dynamics, active label stack, latency, and TI-LFA fast reroute.
 */
export function calculateSrMplsDynamics(tunnel, metric, planeMode, congestionPct) {
  const canonTunnelId = _canonId(SHAHDARA_SR_LSP_TUNNELS, _get(tunnel, 'id'));
  const known = canonTunnelId ? SHAHDARA_SR_LSP_TUNNELS.find(x => x.id === canonTunnelId) : null;
  let getterBad = false;
  const t = { ...(known || SHAHDARA_SR_LSP_TUNNELS[0]) };
  if (tunnel && typeof tunnel === 'object') {
    for (const k of ['name','primaryArea','aliasAreas','ingressNode','egressNode','ingressSid','egressSid','primarySegmentStack','primarySrv6Segments','backupSegmentStack','backupSrv6Segments','baseLatencyMs','backupLatencyMs','allocatedBandwidthGbps','currentLoadGbps','bindingSid','pathHops','backupHops']) {
      if (Object.prototype.hasOwnProperty.call(tunnel, k)) { const st = _getState(tunnel, k); if (!st.ok) getterBad = true; else t[k] = st.value; }
    }
  } else if (tunnel !== undefined && tunnel !== null) getterBad = true;
  if (known) t.id = known.id;
  const m = _canonEnum(SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS, metric === undefined ? SR_MPLS_CONSTANTS.DEFAULT_OPTIMIZATION_METRIC : metric);
  const plane = _canonEnum(SR_MPLS_CONSTANTS.PLANE_MODES, planeMode === undefined ? SR_MPLS_CONSTANTS.DEFAULT_PLANE_MODE : planeMode);
  const congRaw = congestionPct === undefined ? 0 : __strictNum(congestionPct);
  const cong = congRaw === null ? 0 : Math.max(0, Math.min(100, congRaw));
  const numStack = a => Array.isArray(a) && a.length > 0 && a.length <= 64 && a.every(x => { const n = __strictNum(x); return n !== null && Number.isInteger(n) && n >= 0 && n <= 1048575; }) ? a.map(x => __strictNum(x)) : null;
  const strStack = a => Array.isArray(a) && a.length > 0 && a.length <= 64 && a.every(x => typeof x === 'string' && !_isPlaceholder(x)) ? a.map(x => _foldText(x).trim()) : null;
  const primStack = numStack(t.primarySegmentStack), primSrv6 = strStack(t.primarySrv6Segments);
  const backStack = numStack(t.backupSegmentStack), backSrv6 = strStack(t.backupSrv6Segments);
  if (primStack) t.primarySegmentStack = primStack;
  if (primSrv6) t.primarySrv6Segments = primSrv6;
  if (backStack) t.backupSegmentStack = backStack;
  if (backSrv6) t.backupSrv6Segments = backSrv6;
  const stackOk = !!(primStack && primSrv6 && backStack && backSrv6);
  const allocRaw = __strictNum(t.allocatedBandwidthGbps), loadRaw = __strictNum(t.currentLoadGbps);
  const baseLatRaw = __strictNum(t.baseLatencyMs), backLatRaw = __strictNum(t.backupLatencyMs);
  const invalid = !known || getterBad || !m || !plane
    || congRaw === null || congRaw < 0 || congRaw > 100 || !stackOk
    || !(allocRaw > 0 && allocRaw <= 1000) || !(loadRaw >= 0 && loadRaw <= 1000)
    || !(baseLatRaw > 0 && baseLatRaw <= 10000) || !(backLatRaw > 0 && backLatRaw <= 10000);

  // Base parameters
  let activeSegments = Array.isArray(t.primarySegmentStack) ? [...t.primarySegmentStack].slice(0, 64) : [];
  let activeSrv6Segments = Array.isArray(t.primarySrv6Segments) ? [...t.primarySrv6Segments].slice(0, 64) : [];
  let hops = _clampFin(t.pathHops, 0, 100);
  let isTiLfaActive = false;
  let rerouteReason = 'None (Primary LSP Active)';
  let baseLat = _clamp(__fin(t.baseLatencyMs, 0.01), 0.01, 10000);

  // Congestion impact on primary path
  const allocGbps = _clamp(__fin(t.allocatedBandwidthGbps, 0.001), 0.001, 1000);
  const simulatedLoadGbps = Math.min(allocGbps * 1.3, _clampFin(t.currentLoadGbps, 0, 1000) + (cong / 100) * (allocGbps * 0.7));
  const linkUtilizationPct = _clamp(Math.round((simulatedLoadGbps / allocGbps) * 1000) / 10, 0, 130);

  // If congestion exceeds 85% or high injected load (> 50%), TI-LFA sub-50ms local repair engages
  if (invalid || linkUtilizationPct > 90.0 || cong >= 60 || m === 'DISJOINT_TE') {
    isTiLfaActive = true;
    activeSegments = Array.isArray(t.backupSegmentStack) ? [...t.backupSegmentStack].slice(0, 64) : [];
    activeSrv6Segments = Array.isArray(t.backupSrv6Segments) ? [...t.backupSrv6Segments].slice(0, 64) : [];
    hops = _clampFin(t.backupHops, 0, 100);
    baseLat = _clamp(__fin(t.backupLatencyMs, 0.01), 0.01, 10000);
    rerouteReason = invalid
      ? 'Invalid telemetry - TI-LFA fail-side protection engaged'
      : m === 'DISJOINT_TE'
      ? 'Strict Disjoint Path TE Policy'
      : `TI-LFA Fast Reroute triggered by Link Congestion (${linkUtilizationPct}%)`;
  }

  // Adjust latency based on optimization metric and congestion queueing delay
  let queueingDelayMs = 0;
  if (!isTiLfaActive && cong > 0) {
    queueingDelayMs = Math.round(((cong / 100) * 3.2) * 100) / 100;
  } else if (isTiLfaActive && cong > 70) {
    queueingDelayMs = Math.round((((cong - 70) / 30) * 1.5) * 100) / 100;
  }

  let metricModifierMs = 0;
  if (m === 'LATENCY') {
    metricModifierMs = -0.15; // Low latency priority path optimization
  } else if (m === 'BANDWIDTH') {
    metricModifierMs = 0.2; // Extra hop allowed for max throughput
  }

  const activeLatencyMs = _clamp(Math.round((baseLat + queueingDelayMs + metricModifierMs) * 100) / 100, 0.6, 10000);
  const jitterMs = _clamp(Math.round((0.15 + (cong / 100) * 1.4) * 100) / 100, 0.1, 1000);

  // Maximum SID Depth (MSD)
  const labelStackDepth = activeSegments.length;
  const srv6HdrBytes = plane === 'SRV6' ? 8 + (activeSrv6Segments.length * 16) : 0;
  const mplsHeaderBytes = plane === 'SR_MPLS' ? activeSegments.length * 4 : 0;

  // Packet loss rate (%)
  let packetLossPct = 0.0;
  if (linkUtilizationPct > 98.0 && !isTiLfaActive) {
    packetLossPct = _clamp(Math.round((linkUtilizationPct - 98.0) * 2.5 * 10) / 10, 0, 100);
  }

  // Bandwidth headroom
  const availableHeadroomGbps = _clamp(Math.round((allocGbps - simulatedLoadGbps) * 10) / 10, 0, 1000);

  // Determine SLA and health status
  let status = SR_MPLS_CONSTANTS.STATUS.OPTIMAL;
  if (invalid || activeLatencyMs > SR_MPLS_CONSTANTS.LATENCY_SLA_TARGET_MS || packetLossPct > 1.5 || linkUtilizationPct > 95.0) {
    status = SR_MPLS_CONSTANTS.STATUS.CRITICAL;
  } else if (!invalid && (activeLatencyMs > 3.0 || isTiLfaActive || linkUtilizationPct > 80.0)) {
    status = SR_MPLS_CONSTANTS.STATUS.WARNING;
  }

  return {
    simulatedLoadGbps: Math.round(simulatedLoadGbps * 10) / 10,
    linkUtilizationPct,
    activeLatencyMs,
    jitterMs,
    packetLossPct,
    availableHeadroomGbps,
    labelStackDepth,
    activeSegments,
    activeSrv6Segments,
    headerOverheadBytes: plane === 'SRV6' ? srv6HdrBytes : mplsHeaderBytes,
    isTiLfaActive,
    rerouteReason,
    hops,
    slaTargetMs: SR_MPLS_CONSTANTS.LATENCY_SLA_TARGET_MS,
    slaMet: !invalid && activeLatencyMs <= SR_MPLS_CONSTANTS.LATENCY_SLA_TARGET_MS && packetLossPct <= 0.1,
    invalid,
    status
  };
}

/**
 * Calculates complete Segment Routing metrics correlated with subscriber ledger and sector revenue.
 */
export function calculateSrMplsMetrics(state, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const optGet = k => _getState(opts, k);
  const tunnelSt = optGet('tunnelId'), metricSt = optGet('optimizationMetric'), planeSt = optGet('planeMode'), congSt = optGet('congestionPct');
  const optsBad = ![tunnelSt, metricSt, planeSt, congSt].every(x => x.ok);
  const selectedRaw = tunnelSt.value !== undefined ? tunnelSt.value : currentSelectedTunnelId;
  const selectedTunnelId = _canonId(SHAHDARA_SR_LSP_TUNNELS, selectedRaw);
  const metricRaw = metricSt.value !== undefined ? metricSt.value : currentOptimizationMetric;
  const planeRaw = planeSt.value !== undefined ? planeSt.value : currentPlaneMode;
  const metric = _canonEnum(SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS, metricRaw) || metricRaw;
  const planeMode = _canonEnum(SR_MPLS_CONSTANTS.PLANE_MODES, planeRaw) || planeRaw;
  const congPct = congSt.value !== undefined ? congSt.value : currentInjectedCongestionPct;
  const found = selectedTunnelId ? SHAHDARA_SR_LSP_TUNNELS.find(t => t.id === selectedTunnelId) : null;
  const tunnel = found || SHAHDARA_SR_LSP_TUNNELS[0];
  const dynamics = calculateSrMplsDynamics(optsBad ? null : (found || null), metric, planeMode, congPct);
  const customersRaw = _safe(() => state && state.customers, []);
  const customers = Array.isArray(customersRaw) ? customersRaw : [];
  const aliasAreas = tunnel.aliasAreas || [tunnel.primaryArea];
  const seenCust = new Set();
  const linkedCustomers = customers.filter(c => {
    if (!c || typeof c !== 'object') return false;
    const idSt = _getState(c, 'id');
    if (!idSt.ok) return false;
    if (idSt.value !== undefined && idSt.value !== null && String(idSt.value).trim() !== '') {
      const k = _canonKey(idSt.value); if (seenCust.has(k)) return false; seenCust.add(k);
    }
    const archSt = _getState(c, 'archived');
    if (!archSt.ok) return false;
    if (_flagKind(archSt.value) === 'true' || _statusKind(c) === 'archived') return false;
    for (const k of ['area','mohalla','locality','sector','town']) {
      const st = _getState(c, k);
      if (st.ok && _areaMatch(st.value, aliasAreas)) return true;
    }
    return false;
  });
  const totalSubscribers = linkedCustomers.length;
  const activeSubscribers = linkedCustomers.filter(c => _statusKind(c) === 'active').length;
  const ambiguousSubscribers = linkedCustomers.filter(c => _statusKind(c) === 'ambiguous').length;
  const offlineSubscribers = Math.max(0, totalSubscribers - activeSubscribers - ambiguousSubscribers);
  let sectorMonthlyRevenue = 0;
  let sectorTotalDues = 0;
  linkedCustomers.forEach(cust => {
    const billsRaw = _safe(() => cust.bills, []);
    const bills = Array.isArray(billsRaw) ? billsRaw : [];
    const seenBill = new Set();
    bills.forEach(bill => {
      try {
        if (!bill || typeof bill !== 'object') return;
        const idSt = _getState(bill, 'id');
        if (!idSt.ok) return;
        if (idSt.value !== undefined && idSt.value !== null && String(idSt.value).trim() !== '') {
          const k = _canonKey(idSt.value); if (seenBill.has(k)) return; seenBill.add(k);
        }
        if (_flagKind(_get(bill, 'voided')) === 'true' || _flagKind(_get(bill, 'void')) === 'true' || _flagKind(_get(bill, 'cancelled')) === 'true') return;
        const dueSt = _getState(bill, 'dueAmount');
        if (!dueSt.ok) return;
        const due = _money(dueSt.value) ?? 0;
        const paymentsRaw = _safe(() => bill.payments, []);
        const payments = Array.isArray(paymentsRaw) ? paymentsRaw : [];
        let paid = 0;
        if (payments.length) {
          const seenPay = new Set();
          payments.forEach(pay => {
            try {
              if (!pay || typeof pay !== 'object') return;
              const pidSt = _getState(pay, 'id');
              if (!pidSt.ok) return;
              if (pidSt.value !== undefined && pidSt.value !== null && String(pidSt.value).trim() !== '') {
                const k = _canonKey(pidSt.value); if (seenPay.has(k)) return; seenPay.add(k);
              }
              if (_flagKind(_get(pay, 'voided')) === 'true' || _flagKind(_get(pay, 'cancelled')) === 'true') return;
              paid += _money(_get(pay, 'amount')) ?? 0;
            } catch (e) { /* payment alone drops */ }
          });
        } else {
          paid = _money(_get(bill, 'paidAmount')) ?? 0;
        }
        paid = Math.min(due, Math.max(0, paid));
        sectorMonthlyRevenue += due;
        sectorTotalDues += Math.max(0, due - paid);
      } catch (e) { /* bill alone drops */ }
    });
  });
  const riskFraction = dynamics.invalid ? 1.0
    : dynamics.status === SR_MPLS_CONSTANTS.STATUS.CRITICAL ? 0.70
    : dynamics.status === SR_MPLS_CONSTANTS.STATUS.WARNING ? 0.20 : 0.0;
  const revenueAtRisk = Math.round(sectorMonthlyRevenue * riskFraction);
  return {
    tunnel,
    optimizationMetric: metric,
    optimizationMetricLabel: __own(SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS, metric) ? SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS[metric] : 'Invalid metric',
    planeMode,
    planeModeLabel: __own(SR_MPLS_CONSTANTS.PLANE_MODES, planeMode) ? SR_MPLS_CONSTANTS.PLANE_MODES[planeMode] : 'Invalid plane mode',
    congestionPct: _clampFin(congPct, 0, 100),
    dynamics,
    subscriberCorrelation: { totalSubscribers, activeSubscribers, offlineSubscribers, sectorMonthlyRevenue, sectorTotalDues, revenueAtRisk },
    tunnelsList: SHAHDARA_SR_LSP_TUNNELS
  };
}

/**
 * Generates pure offline SVG topological diagram of Segment Routing LSP and Label Stack.
 */
export function renderSrMplsDiagramSvg(metrics, options = {}) {
  if (!metrics || !metrics.tunnel) {
    return `<div class="otdr-empty-chart">No Segment Routing LSP metrics available.</div>`;
  }

  const tunnelRaw = _safe(() => metrics.tunnel, null);
  const tunnel = tunnelRaw && typeof tunnelRaw === 'object' ? tunnelRaw : {};
  const dynRaw0 = _safe(() => metrics.dynamics, null);
  const dynRaw = dynRaw0 && typeof dynRaw0 === 'object' ? dynRaw0 : {};
  const statusCanon = (() => { const v = _get(dynRaw, 'status'); if (typeof v !== 'string') return 'Critical'; const f = _foldText(v).trim().toLowerCase().replace(/[.!。]+$/, ''); const hits = ['optimal','warning','critical'].filter(x => f === x || f.split(/[^a-z]+/).includes(x)); return hits.length === 1 ? hits[0][0].toUpperCase() + hits[0].slice(1) : 'Critical'; })();
  const dynamics = { status: statusCanon,
    isTiLfaActive: _get(dynRaw, 'isTiLfaActive') === true,
    activeSegments: Array.isArray(_get(dynRaw, 'activeSegments')) ? _get(dynRaw, 'activeSegments').slice(0, 8) : [],
    activeSrv6Segments: Array.isArray(_get(dynRaw, 'activeSrv6Segments')) ? _get(dynRaw, 'activeSrv6Segments').slice(0, 8) : [],
    labelStackDepth: _clampFin(_get(dynRaw, 'labelStackDepth'), 0, 64), activeLatencyMs: _clampFin(_get(dynRaw, 'activeLatencyMs'), 0, 10000),
    jitterMs: _clampFin(_get(dynRaw, 'jitterMs'), 0, 1000), packetLossPct: _clampFin(_get(dynRaw, 'packetLossPct'), 0, 100),
    slaMet: _get(dynRaw, 'slaMet') === true && statusCanon !== 'Critical' && _clampFin(_get(dynRaw, 'activeLatencyMs'), 0, 10000) <= 4 };
  const planeMode = _canonEnum(SR_MPLS_CONSTANTS.PLANE_MODES, _get(metrics, 'planeMode')) || 'SR_MPLS';
  const opts = options && typeof options === 'object' ? options : {};
  const isCompact = Boolean(opts.compact);
  const width = isCompact ? 540 : 860;
  const height = isCompact ? 280 : 380;

  const isCritical = dynamics.status === SR_MPLS_CONSTANTS.STATUS.CRITICAL;
  const isWarning = dynamics.status === SR_MPLS_CONSTANTS.STATUS.WARNING;
  const statusColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';

  // Coordinate geometry for router nodes in topology
  const ingressX = isCompact ? 70 : 110;
  const ingressY = isCompact ? 110 : 140;

  const transitX = isCompact ? 270 : 430;
  const transitY = isCompact ? 80 : 95;

  const backupX = isCompact ? 270 : 430;
  const backupY = isCompact ? 165 : 220;

  const egressX = isCompact ? 470 : 750;
  const egressY = isCompact ? 110 : 140;

  // Active path styling
  const primaryStroke = dynamics.isTiLfaActive ? '#64748b' : '#10b981';
  const primaryDash = dynamics.isTiLfaActive ? '4,4' : 'none';
  const backupStroke = dynamics.isTiLfaActive ? '#38bdf8' : '#f59e0b';
  const backupDash = dynamics.isTiLfaActive ? 'none' : '3,3';

  // Label stack rendering boxes
  const stackItems = planeMode === 'SRV6' ? dynamics.activeSrv6Segments : dynamics.activeSegments;

  return `
<svg class="sr-mpls-svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Carrier Segment Routing SR-MPLS TE Topology and Label Stack">
  <defs>
    <linearGradient id="srBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#090d16" />
      <stop offset="100%" stop-color="#131c2e" />
    </linearGradient>
    <linearGradient id="srPathGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#10b981" />
      <stop offset="100%" stop-color="#38bdf8" />
    </linearGradient>
    <filter id="srNodeGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- Background Canvas -->
  <rect x="0" y="0" width="${width}" height="${height}" rx="10" fill="url(#srBgGrad)" stroke="#1e293b" stroke-width="1.2" />

  <!-- Header Section -->
  <text x="18" y="24" fill="#f8fafc" font-size="${isCompact ? 11 : 13}" font-weight="700" letter-spacing="0.5" textLength="${isCompact ? 300 : 430}" lengthAdjust="spacingAndGlyphs">CARRIER SEGMENT ROUTING (SR-MPLS / SRv6 RFC 8402) TE MATRIX</text>
  <text x="${width - 18}" y="24" text-anchor="end" fill="${statusColor}" font-size="${isCompact ? 10 : 12}" font-weight="700">STATUS: ${__esc(dynamics.status.toUpperCase())} ${dynamics.isTiLfaActive ? '(TI-LFA ACTIVE)' : ''}</text>

  <!-- Topology Link: Primary Path (Ingress -> Transit -> Egress) -->
  <path d="M ${ingressX} ${ingressY} Q ${transitX} ${transitY - 20} ${egressX} ${egressY}" 
        stroke="${primaryStroke}" stroke-width="${dynamics.isTiLfaActive ? 1.8 : 3.5}" 
        stroke-dasharray="${primaryDash}" fill="none" opacity="${dynamics.isTiLfaActive ? 0.45 : 0.95}" />

  <!-- Topology Link: Backup TI-LFA Disjoint Path (Ingress -> Bypass -> Egress) -->
  <path d="M ${ingressX} ${ingressY} Q ${backupX} ${backupY + 20} ${egressX} ${egressY}" 
        stroke="${backupStroke}" stroke-width="${dynamics.isTiLfaActive ? 3.5 : 1.8}" 
        stroke-dasharray="${backupDash}" fill="none" opacity="${dynamics.isTiLfaActive ? 0.95 : 0.45}" />

  <!-- Flow Direction Arrows / Animation Indicating Active Traffic -->
  <circle cx="${dynamics.isTiLfaActive ? backupX : transitX}" cy="${dynamics.isTiLfaActive ? backupY + 10 : transitY - 10}" r="4" fill="${dynamics.isTiLfaActive ? '#38bdf8' : '#10b981'}" filter="url(#srNodeGlow)">
    <animate attributeName="opacity" values="0.4;1.0;0.4" dur="1.6s" repeatCount="indefinite" />
  </circle>

  <!-- Ingress Router Node PE-01 -->
  <g transform="translate(${ingressX}, ${ingressY})">
    <circle cx="0" cy="0" r="${isCompact ? 18 : 24}" fill="#0f172a" stroke="#38bdf8" stroke-width="2.2" />
    <text x="0" y="3" text-anchor="middle" fill="#f8fafc" font-size="${isCompact ? 8.5 : 10}" font-weight="700">PE-01</text>
    <text x="0" y="${isCompact ? 28 : 36}" text-anchor="middle" fill="#94a3b8" font-size="${isCompact ? 7.5 : 9}">SID: ${__esc(_clampFin(_get(tunnel,'ingressSid'),0,1048575))}</text>
    <text x="0" y="${isCompact ? 37 : 47}" text-anchor="middle" fill="#38bdf8" font-size="${isCompact ? 7 : 8.5}">INGRESS</text>
  </g>

  <!-- Transit Primary P-Router Node -->
  <g transform="translate(${transitX}, ${transitY})">
    <circle cx="0" cy="0" r="${isCompact ? 15 : 20}" fill="#0f172a" stroke="${dynamics.isTiLfaActive ? '#475569' : '#10b981'}" stroke-width="2" />
    <text x="0" y="3" text-anchor="middle" fill="#f8fafc" font-size="${isCompact ? 8 : 9.5}" font-weight="700">P-01</text>
    <text x="0" y="${isCompact ? -20 : -26}" text-anchor="middle" fill="#94a3b8" font-size="${isCompact ? 7.5 : 8.5}">SID: 16003 (Primary)</text>
  </g>

  <!-- Backup TI-LFA Node -->
  <g transform="translate(${backupX}, ${backupY})">
    <circle cx="0" cy="0" r="${isCompact ? 15 : 20}" fill="#0f172a" stroke="${dynamics.isTiLfaActive ? '#38bdf8' : '#64748b'}" stroke-width="2" />
    <text x="0" y="3" text-anchor="middle" fill="#f8fafc" font-size="${isCompact ? 8 : 9.5}" font-weight="700">P-ALT</text>
    <text x="0" y="${isCompact ? 24 : 30}" text-anchor="middle" fill="#94a3b8" font-size="${isCompact ? 7.5 : 8.5}">TI-LFA Alternate</text>
  </g>

  <!-- Egress Router Node PE-02 -->
  <g transform="translate(${egressX}, ${egressY})">
    <circle cx="0" cy="0" r="${isCompact ? 18 : 24}" fill="#0f172a" stroke="#10b981" stroke-width="2.2" />
    <text x="0" y="3" text-anchor="middle" fill="#f8fafc" font-size="${isCompact ? 8.5 : 10}" font-weight="700">PE-02</text>
    <text x="0" y="${isCompact ? 28 : 36}" text-anchor="middle" fill="#94a3b8" font-size="${isCompact ? 7.5 : 9}">SID: ${__esc(_clampFin(_get(tunnel,'egressSid'),0,1048575))}</text>
    <text x="0" y="${isCompact ? 37 : 47}" text-anchor="middle" fill="#10b981" font-size="${isCompact ? 7 : 8.5}">EGRESS</text>
  </g>

  <!-- Bottom Panel: Segment Label Stack / Header & Latency SLA -->
  <g transform="translate(18, ${height - (isCompact ? 72 : 92)})">
    <rect x="0" y="0" width="${width - 36}" height="${isCompact ? 60 : 76}" rx="6" fill="#0b1120" stroke="#1e293b" stroke-width="1" />
    
    <!-- Label Stack Visualization -->
    <text x="14" y="${isCompact ? 16 : 20}" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}" font-weight="600">
      ACTIVE SEGMENT LIST (${__esc(planeMode)}) [MSD: ${dynamics.labelStackDepth}]:
    </text>

    <!-- Stack Pill Badges -->
    <g transform="translate(14, ${isCompact ? 24 : 30})">
      ${stackItems.map((sid, idx) => `
        <rect x="${idx * (isCompact ? 68 : 88)}" y="0" width="${isCompact ? 62 : 80}" height="${isCompact ? 18 : 22}" rx="4" fill="#1e293b" stroke="${idx === 0 ? '#38bdf8' : '#10b981'}" stroke-width="1" />
        <text x="${idx * (isCompact ? 68 : 88) + (isCompact ? 31 : 40)}" y="${isCompact ? 12 : 15}" text-anchor="middle" fill="#f8fafc" font-size="${isCompact ? 7.5 : 9}" font-family="monospace">
          ${__esc(String(sid).length > 8 ? String(sid).substring(0, 7) + '..' : sid)}
        </text>
      `).join('')}
      <text x="${stackItems.length * (isCompact ? 68 : 88) + 12}" y="${isCompact ? 13 : 16}" fill="#64748b" font-size="${isCompact ? 7.5 : 9}">
        (BSID: ${__esc(_clampFin(_get(tunnel,'bindingSid'),0,1048575))})
      </text>
    </g>

    <!-- Latency & SLA Gauge on Right -->
    <g transform="translate(${width - (isCompact ? 160 : 220)}, ${isCompact ? 14 : 18})">
      <text x="0" y="0" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">RTT Latency:</text>
      <text x="75" y="0" fill="${dynamics.slaMet ? '#10b981' : '#ef4444'}" font-size="${isCompact ? 9 : 11}" font-weight="700">
        ${dynamics.activeLatencyMs} ms
      </text>
      <text x="0" y="${isCompact ? 16 : 20}" fill="#94a3b8" font-size="${isCompact ? 8 : 9.5}">Jitter / Loss:</text>
      <text x="75" y="${isCompact ? 16 : 20}" fill="#f8fafc" font-size="${isCompact ? 8.5 : 10}">
        ${dynamics.jitterMs}ms / ${dynamics.packetLossPct}%
      </text>
      <text x="0" y="${isCompact ? 32 : 38}" fill="#94a3b8" font-size="${isCompact ? 7.5 : 8.5}">Protection:</text>
      <text x="75" y="${isCompact ? 32 : 38}" fill="${dynamics.isTiLfaActive ? '#38bdf8' : '#10b981'}" font-size="${isCompact ? 7.5 : 8.5}" font-weight="600" textLength="${isCompact ? 62 : 110}" lengthAdjust="spacingAndGlyphs">
        ${dynamics.isTiLfaActive ? 'TI-LFA Active' : 'Standby Ready'}
      </text>
    </g>
  </g>
</svg>
`;
}

/**
 * Generates technical executive briefing text of Segment Routing LSP status.
 */
export function generateSrMplsReport(metrics) {
  if (!metrics || !_safe(() => metrics.tunnel, null)) {
    return 'No Segment Routing LSP metrics available.';
  }
  const tunnelRaw = _safe(() => metrics.tunnel, null);
  const tunnel0 = tunnelRaw && typeof tunnelRaw === 'object' ? tunnelRaw : {};
  const textOr = (o, k, fb) => { const v = _get(o, k); return typeof v === 'string' && v && !_isPlaceholder(v) ? v : fb; };
  const tunnel = { name: textOr(tunnel0, 'name', 'Unknown'), primaryArea: textOr(tunnel0, 'primaryArea', 'Unknown'),
    ingressNode: textOr(tunnel0, 'ingressNode', 'Unknown'), egressNode: textOr(tunnel0, 'egressNode', 'Unknown'),
    ingressSid: _clampFin(_get(tunnel0, 'ingressSid'), 0, 1048575), egressSid: _clampFin(_get(tunnel0, 'egressSid'), 0, 1048575),
    bindingSid: _clampFin(_get(tunnel0, 'bindingSid'), 0, 1048575), allocatedBandwidthGbps: _clampFin(_get(tunnel0, 'allocatedBandwidthGbps'), 0, 1000) };
  const dynRaw0 = _safe(() => metrics.dynamics, null);
  const dynRaw = dynRaw0 && typeof dynRaw0 === 'object' ? dynRaw0 : {};
  const statusCanon = (() => { const v = _get(dynRaw, 'status'); if (typeof v !== 'string') return 'Critical'; const f = _foldText(v).trim().toLowerCase().replace(/[.!。]+$/, ''); const hits = ['optimal','warning','critical'].filter(x => f === x || f.split(/[^a-z]+/).includes(x)); return hits.length === 1 ? hits[0][0].toUpperCase() + hits[0].slice(1) : 'Critical'; })();
  const latClamped = _clampFin(_get(dynRaw, 'activeLatencyMs'), 0, 10000);
  const dynamics = { activeSegments: Array.isArray(_get(dynRaw, 'activeSegments')) ? _get(dynRaw, 'activeSegments').slice(0, 64) : [],
    activeSrv6Segments: Array.isArray(_get(dynRaw, 'activeSrv6Segments')) ? _get(dynRaw, 'activeSrv6Segments').slice(0, 64) : [],
    labelStackDepth: _clampFin(_get(dynRaw, 'labelStackDepth'), 0, 64), headerOverheadBytes: _clampFin(_get(dynRaw, 'headerOverheadBytes'), 0, 1072),
    activeLatencyMs: latClamped, slaTargetMs: _clampFin(_get(dynRaw, 'slaTargetMs'), 0, 10000, 4),
    slaMet: _get(dynRaw, 'slaMet') === true && statusCanon !== 'Critical' && latClamped <= _clampFin(_get(dynRaw, 'slaTargetMs'), 0, 10000, 4),
    jitterMs: _clampFin(_get(dynRaw, 'jitterMs'), 0, 1000), packetLossPct: _clampFin(_get(dynRaw, 'packetLossPct'), 0, 100),
    simulatedLoadGbps: _clampFin(_get(dynRaw, 'simulatedLoadGbps'), 0, 1000), linkUtilizationPct: _clampFin(_get(dynRaw, 'linkUtilizationPct'), 0, 130),
    availableHeadroomGbps: _clampFin(_get(dynRaw, 'availableHeadroomGbps'), 0, 1000), isTiLfaActive: _get(dynRaw, 'isTiLfaActive') === true,
    rerouteReason: textOr(dynRaw, 'rerouteReason', 'Unknown'), status: statusCanon };
  const optimizationMetricLabel = textOr(metrics, 'optimizationMetricLabel', 'Unknown');
  const planeModeLabel = textOr(metrics, 'planeModeLabel', 'Unknown');
  const scRaw0 = _safe(() => metrics.subscriberCorrelation, null);
  const scRaw = scRaw0 && typeof scRaw0 === 'object' ? scRaw0 : {};
  const subscriberCorrelation = { totalSubscribers: _clampFin(_get(scRaw, 'totalSubscribers'), 0, 1000000), activeSubscribers: _clampFin(_get(scRaw, 'activeSubscribers'), 0, 1000000),
    offlineSubscribers: _clampFin(_get(scRaw, 'offlineSubscribers'), 0, 1000000), sectorMonthlyRevenue: _clampFin(_get(scRaw, 'sectorMonthlyRevenue'), 0, 100000000),
    sectorTotalDues: _clampFin(_get(scRaw, 'sectorTotalDues'), 0, 100000000), revenueAtRisk: _clampFin(_get(scRaw, 'revenueAtRisk'), 0, 100000000) };
  const now = new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });

  return [
    '================================================================================',
    'SHAHDARA ISP CARRIER SEGMENT ROUTING (SR-MPLS / SRv6) TE LSP BRIEFING',
    'Standards: RFC 8402 (Segment Routing), RFC 8660 (SR-MPLS), RFC 8986 (SRv6)',
    `Generated: ${now} (PKT)`,
    '================================================================================',
    '',
    `MONITORED LSP TUNNEL: ${tunnel.name}`,
    `Primary Coverage Sector: ${tunnel.primaryArea}`,
    `Ingress Node:           ${tunnel.ingressNode} [SID: ${tunnel.ingressSid}]`,
    `Egress Node:            ${tunnel.egressNode} [SID: ${tunnel.egressSid}]`,
    `Binding SID (BSID):     ${tunnel.bindingSid}`,
    `Data Plane Mode:        ${planeModeLabel}`,
    `Optimization Policy:    ${optimizationMetricLabel}`,
    '',
    'SEGMENT ROUTING PATH & FORWARDING DYNAMICS:',
    `--------------------------------------------------------------------------------`,
    `Active Segment List:    [${(_canonEnum(SR_MPLS_CONSTANTS.PLANE_MODES, _get(metrics,'planeMode')) === 'SRV6' ? dynamics.activeSrv6Segments : dynamics.activeSegments).join(' -> ')}]`,
    `Label Stack Depth (MSD): ${dynamics.labelStackDepth} labels (${dynamics.headerOverheadBytes} bytes header overhead)`,
    `Active RTT Latency:     ${dynamics.activeLatencyMs} ms (SLA Target: < ${dynamics.slaTargetMs} ms -> ${dynamics.slaMet ? 'PASSED' : 'BREACHED'})`,
    `Path Jitter:            ${dynamics.jitterMs} ms`,
    `Path Packet Loss:       ${dynamics.packetLossPct} %`,
    `Link Throughput Load:   ${dynamics.simulatedLoadGbps} Gbps / ${tunnel.allocatedBandwidthGbps} Gbps (${dynamics.linkUtilizationPct}% Utilization)`,
    `Available Headroom:     ${dynamics.availableHeadroomGbps} Gbps`,
    `TI-LFA Protection:      ${dynamics.isTiLfaActive ? 'ACTIVE (Sub-50ms Local Repair Engaged)' : 'STANDBY READY'}`,
    `Reroute Trigger:        ${dynamics.rerouteReason}`,
    `Operational Status:     ${dynamics.status.toUpperCase()}`,
    '',
    'SUBSCRIBER & REVENUE CORRELATION:',
    `--------------------------------------------------------------------------------`,
    `Linked Area Accounts:   ${subscriberCorrelation.totalSubscribers} subscribers`,
    `Active Online Accounts: ${subscriberCorrelation.activeSubscribers} subscribers`,
    `Offline Accounts:       ${subscriberCorrelation.offlineSubscribers} subscribers`,
    `Sector Monthly Billed:  ${formatPKR(subscriberCorrelation.sectorMonthlyRevenue)}`,
    `Sector Outstanding Due: ${formatPKR(subscriberCorrelation.sectorTotalDues)}`,
    `Revenue at Risk:        ${formatPKR(subscriberCorrelation.revenueAtRisk)}`,
    '',
    'RECOMMENDED ENGINEERING ACTION:',
    dynamics.status === SR_MPLS_CONSTANTS.STATUS.CRITICAL
      ? 'CRITICAL ALERT: Latency SLA breach or severe congestion detected on segment routing LSP. Verify TI-LFA disjoint secondary path and allocate additional lambda capacity immediately.'
      : dynamics.status === SR_MPLS_CONSTANTS.STATUS.WARNING
      ? 'WARNING: Segment Routing path experiencing elevated load or TI-LFA alternate routing. Monitor transit queues and buffer occupancy.'
      : 'OPTIMAL: Segment Routing traffic engineering operating well within latency SLA (< 4.0ms) and low-jitter parameters.'
  ].join('\n');
}

/**
 * Initializes and wires the Segment Routing (SR-MPLS) modal, controls, and SVG chart.
 */
export function setupSrMplsModal(state, options = {}) {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('dashboardSrMplsModal');
  const openBtn = document.getElementById('dashboardOpenSrMplsModalBtn');
  const closeBtn = document.getElementById('dashboardSrMplsModalCloseBtn');

  const tunnelSelect = document.getElementById('srMplsTunnelSelect');
  const metricSelect = document.getElementById('srMplsMetricSelect');
  const planeSelect = document.getElementById('srMplsPlaneSelect');
  const congSlider = document.getElementById('srMplsCongSlider');
  const congValPill = document.getElementById('srMplsCongVal');
  const resetBtn = document.getElementById('srMplsResetBtn');

  // KPI elements
  const kpiTunnelName = document.getElementById('srMplsKpiTunnelName');
  const kpiLatency = document.getElementById('srMplsKpiLatency');
  const kpiStack = document.getElementById('srMplsKpiStack');
  const kpiStatusBadge = document.getElementById('srMplsStatusBadge');
  const kpiRevenueRisk = document.getElementById('srMplsKpiRevenueRisk');

  // Chart wrap & Table
  const chartWrap = document.getElementById('srMplsModalChartWrap');
  const tunnelsTableBody = document.getElementById('srMplsTunnelsTableBody');

  // Action buttons
  const filterAreaBtn = document.getElementById('srMplsFilterAreaBtn');
  const copyReportBtn = document.getElementById('dashboardCopySrMplsReportBtn');

  // Card chart
  const cardChart = document.getElementById('dashboardSrMplsChart');

  function renderView() {
    const metrics = calculateSrMplsMetrics(state);

    if (cardChart) {
      cardChart.innerHTML = renderSrMplsDiagramSvg(metrics, { compact: true });
    }

    if (!modal) return;

    if (kpiTunnelName) {
      kpiTunnelName.textContent = metrics.tunnel.name.split(':')[0];
    }
    if (kpiLatency) {
      kpiLatency.textContent = `${metrics.dynamics.activeLatencyMs} ms (Jitter ${metrics.dynamics.jitterMs}ms)`;
      kpiLatency.style.color = metrics.dynamics.slaMet ? '#10b981' : '#ef4444';
    }
    if (kpiStack) {
      kpiStack.textContent = `${metrics.dynamics.labelStackDepth} Labels (${metrics.planeMode})`;
      kpiStack.style.color = '#38bdf8';
    }
    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = metrics.dynamics.status.toUpperCase();
      kpiStatusBadge.className = `sim-delta-badge badge-${
        metrics.dynamics.status === SR_MPLS_CONSTANTS.STATUS.CRITICAL
          ? 'danger'
          : metrics.dynamics.status === SR_MPLS_CONSTANTS.STATUS.WARNING
          ? 'warning'
          : 'success'
      }`;
    }
    if (kpiRevenueRisk) {
      kpiRevenueRisk.textContent = `${formatPKR(metrics.subscriberCorrelation.revenueAtRisk)} at risk`;
    }

    if (chartWrap) {
      chartWrap.innerHTML = renderSrMplsDiagramSvg(metrics, { compact: false });
    }

    if (tunnelsTableBody) {
      tunnelsTableBody.innerHTML = metrics.tunnelsList
        .map(t => {
          const isSelected = t.id === metrics.tunnel.id;
          const dyn = calculateSrMplsDynamics(t, metrics.optimizationMetric, metrics.planeMode, 0);
          return `
            <tr class="${isSelected ? 'active-row' : ''}">
              <td><strong>${t.id.toUpperCase()}</strong></td>
              <td>${t.name.split(': ')[1] || t.name}</td>
              <td>${t.ingressNode.split(' (')[0]} &rarr; ${t.egressNode.split(' (')[0]}</td>
              <td>[${dyn.activeSegments.join(', ')}]</td>
              <td><strong>${dyn.activeLatencyMs} ms</strong></td>
              <td>${t.currentLoadGbps} / ${t.allocatedBandwidthGbps}G</td>
              <td>${isSelected ? '<span class="status-pill status-active">Monitored</span>' : '<span class="status-pill">Standby</span>'}</td>
            </tr>
          `;
        })
        .join('');
    }
  }

  // Populate Selects
  if (tunnelSelect) {
    tunnelSelect.innerHTML = SHAHDARA_SR_LSP_TUNNELS.map(
      t => `<option value="${t.id}" ${t.id === currentSelectedTunnelId ? 'selected' : ''}>${t.name}</option>`
    ).join('');
    tunnelSelect.onchange = e => {
      setSrMplsSelectedTunnel(e.target.value);
      renderView();
    };
  }

  if (metricSelect) {
    metricSelect.innerHTML = Object.entries(SR_MPLS_CONSTANTS.OPTIMIZATION_METRICS).map(
      ([k, v]) => `<option value="${k}" ${k === currentOptimizationMetric ? 'selected' : ''}>${v}</option>`
    ).join('');
    metricSelect.onchange = e => {
      setSrMplsOptimizationMetric(e.target.value);
      renderView();
    };
  }

  if (planeSelect) {
    planeSelect.innerHTML = Object.entries(SR_MPLS_CONSTANTS.PLANE_MODES).map(
      ([k, v]) => `<option value="${k}" ${k === currentPlaneMode ? 'selected' : ''}>${v}</option>`
    ).join('');
    planeSelect.onchange = e => {
      setSrMplsPlaneMode(e.target.value);
      renderView();
    };
  }

  if (congSlider) {
    congSlider.value = currentInjectedCongestionPct;
    congSlider.oninput = e => {
      setSrMplsInjectedCongestionPct(e.target.value);
      if (congValPill) congValPill.textContent = `${currentInjectedCongestionPct}%`;
      renderView();
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      resetSrMplsSimState();
      if (tunnelSelect) tunnelSelect.value = currentSelectedTunnelId;
      if (metricSelect) metricSelect.value = currentOptimizationMetric;
      if (planeSelect) planeSelect.value = currentPlaneMode;
      if (congSlider) congSlider.value = currentInjectedCongestionPct;
      if (congValPill) congValPill.textContent = `${currentInjectedCongestionPct}%`;
      renderView();
      if (typeof options.onToast === 'function') {
        options.onToast('Segment Routing simulation reset to baseline parameters.');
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
      const metrics = calculateSrMplsMetrics(state);
      if (typeof options.onFilterArea === 'function') {
        options.onFilterArea(metrics.tunnel.primaryArea);
        if (modal && typeof modal.close === 'function') modal.close();
        else if (modal) modal.removeAttribute('open');
        if (typeof options.onToast === 'function') {
          options.onToast(`Filtering subscribers in ${metrics.tunnel.primaryArea}`);
        }
      }
    };
  }

  if (copyReportBtn) {
    copyReportBtn.onclick = async () => {
      const metrics = calculateSrMplsMetrics(state);
      const text = generateSrMplsReport(metrics);
      try {
        const cb = options.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
        if (cb?.writeText) {
          await cb.writeText(text);
          if (typeof options.onToast === 'function') {
            options.onToast('Segment Routing TE briefing copied to clipboard!');
          }
        } else if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
          window.prompt('Copy Segment Routing briefing:', text);
        }
      } catch (err) {
        if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
          window.prompt('Copy Segment Routing briefing:', text);
        }
      }
    };
  }

  // Initial draw
  renderView();
}
