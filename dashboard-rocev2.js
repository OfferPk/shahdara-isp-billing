import { formatPKR } from './core.js';
// Strict input guards: bool/array/object/hex/scientific/Infinity/NaN kabhi
// valid reading nahi; Urdu/Arabic/fullwidth digit, fullwidth harf/nuqta aur
// tatweel canonical fold hotay hain. Canonical milan exact pehle, mubham
// reject; zakheera shuda shape rewrite nahi hoti. Absurd qadar display par
// clamp, magar verdict invalid rehta hai. Compound placeholder reject, akela
// a/n aur khalis Urdu naam kabhi placeholder nahi. Getter wala record akela
// girta hai, metric invalid kabhi healthy/optimal nahi banta.
const _foldFw=v=>String(v).replace(/[\uFF01-\uFF5E]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
const _foldDigits=v=>_foldFw(v).replace(/[\u06F0-\u06F9\u0660-\u0669]/g,ch=>{const c=ch.codePointAt(0);return String(c>=0x06F0?c-0x06F0:c-0x0660);}).replace(/\u066B/g,'.').replace(/\u066C/g,',').replace(/\u2212/g,'-');
function strictNum(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;const s=_foldDigits(v).trim();return /^-?\d+(\.\d+)?$/.test(s)?Number(s):null;}
const _canon=v=>{if(typeof v!=='string'&&typeof v!=='number')return '';return _foldDigits(String(v)).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640\uFEFF]/g,'').replace(/\u064A/g,'\u06CC').replace(/\u0643/g,'\u06A9').trim().replace(/\s+/g,' ').toLowerCase();};
function canonKey(v){return _canon(v);}
const _canonWord=v=>_canon(v).replace(/[.!]+$/,'').trim();
const _flagState=v=>{if(typeof v==='boolean')return v;if(v===1)return true;if(v===0)return false;if(typeof v!=='string')return null;const s=_canonWord(v);if(s.includes('/'))return null;if(['true','yes','1','on','enabled'].includes(s))return true;if(['false','no','0','off','disabled',''].includes(s))return false;return null;};
function strictFlag(v,fallback=false){const s=_flagState(v);return s===null?fallback:s;}
const _isPlaceholder=v=>{if(typeof v!=='string'&&typeof v!=='number')return true;const s=_canonWord(v);if(s==='a'||s==='n')return false;if(/[\u0600-\u06FF]/.test(String(v)))return false;if(!s)return true;const set=new Set(['n/a','na','n.a','unknown','none','null','undefined','tbd','not available','no area','-','--']);if(set.has(s))return true;const parts=s.split(/\s*(?:\/|,|;|\|)\s*/).filter(Boolean);return parts.length>1&&parts.every(p=>set.has(p)||p==='n'||p==='a');};
function safeText(v,fallback=''){if(typeof v!=='string'&&typeof v!=='number')return fallback;const s=String(v).replace(/[\r\n]+/g,' ').trim();return _isPlaceholder(s)?fallback:s.slice(0,160);}
function escHtml(v){return safeText(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function plainObj(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function nonNeg(v,fallback=0){const n=strictNum(v);return n===null?fallback:Math.max(0,n);}
function fin(v,fallback=0){const n=strictNum(v);return n===null?fallback:n;}
const _hasGetter=o=>{if(!plainObj(o)&&!Array.isArray(o))return false;try{return Object.values(Object.getOwnPropertyDescriptors(o)).some(d=>typeof d.get==='function');}catch{return true;}};
const _safeGet=(o,k,fb)=>{try{if(!plainObj(o)&&!Array.isArray(o))return fb;const v=o[k];return v===undefined?fb:v;}catch{return fb;}};
const _getterFailed=(o,k)=>{try{void o[k];return false;}catch{return true;}};
const _idKey=c=>{const id=_safeGet(c,'id',undefined);return _isPlaceholder(id)?null:_canon(id);};
const _bound=(v,min,max,fb)=>{if(v===undefined||v===null||v==='')return{value:fb,invalid:false,missing:true};const n=strictNum(v);if(n===null)return{value:fb,invalid:true};if(n<min)return{value:min,invalid:true};if(n>max)return{value:max,invalid:true};return{value:n,invalid:false};};
const _matchById=(list,v)=>{if(typeof v!=='string'&&typeof v!=='number')return null;const exact=list.find(x=>x.id===v);if(exact)return exact;const key=_canonWord(v);if(!key||key.includes('/'))return null;const hits=list.filter(x=>_canonWord(x.id)===key);return hits.length===1?hits[0]:null;};
const _matchKey=(obj,v)=>{const key=_canonWord(v).toUpperCase();if(!key||key.includes('/'))return null;return Object.prototype.hasOwnProperty.call(obj,key)?key:null;};
const _areaKeyOf=cust=>{if(_getterFailed(cust,'area'))return '';const area=_safeGet(cust,'area',undefined);if(!_isPlaceholder(area))return _canon(area);const mohalla=_safeGet(cust,'mohalla',undefined);if(!_isPlaceholder(mohalla))return _canon(mohalla);return '';};
const _statusWord=c=>_canonWord(_safeGet(c,'status',undefined));
function isArchivedRow(c){
  if(_getterFailed(c,'archived')||_getterFailed(c,'isArchived'))return true;
  const vals=[_safeGet(c,'archived',undefined),_safeGet(c,'isArchived',undefined)].filter(v=>v!==undefined&&v!==null);
  if(!vals.length)return false;
  return vals.some(v=>_flagState(v)!==false);
}
function isVoidedRow(b){
  if(_getterFailed(b,'status')||_getterFailed(b,'voided'))return true;
  const st=_canonWord(_safeGet(b,'status',undefined));
  if(['voided','void','cancelled','canceled'].includes(st))return true;
  if(st.includes('/')&&/(void|cancel)/.test(st))return true;
  const v=_safeGet(b,'voided',undefined);
  return v!==undefined&&v!==null&&_flagState(v)!==false;
}
function dedupeRows(rows){
  if(!Array.isArray(rows))return [];
  const seen=new Set();const out=[];
  for(const r of rows){
    if(!plainObj(r))continue;
    if(_getterFailed(r,'id'))continue;
    const key=_idKey(r);
    if(key!==null){if(seen.has(key))continue;seen.add(key);}
    out.push(r);
  }
  return out;
}
const _parseDate=v=>{
  if(v instanceof Date)return isNaN(v)?{date:null,invalid:true}:{date:v,invalid:false};
  if(typeof v!=='string')return{date:null,invalid:true};
  const folded=_foldDigits(v).trim();
  const m=folded.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d=new Date(folded);
  if(!m||isNaN(d))return{date:null,invalid:true};
  const chk=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  if(chk.getUTCFullYear()!==+m[1]||chk.getUTCMonth()!==+m[2]-1||chk.getUTCDate()!==+m[3]||+m[1]<2000)return{date:null,invalid:true};
  return{date:d,invalid:false};
};




/**
 * Carrier RoCEv2 (RDMA over Converged Ethernet / InfiniBand Architecture)
 * Priority Flow Control (PFC - IEEE 802.1Qbb), Explicit Congestion Notification (ECN - RFC 3168)
 * & DCQCN Congestion Matrix
 *
 * Models lossless transport fabric across Shahdara ISP's edge AI compute clusters,
 * 5G Cloud-RAN distributed units, and ultra-low-latency NVMe-oF CDN storage tiers.
 *
 * Evaluates:
 * - Priority Flow Control (PFC - IEEE 802.1Qbb) 802.1p CoS 3 lossless queue management
 * - In-flight buffer headroom sizing based on cable RTT, switch pipeline latency, and MTU
 * - Random Early Detection (RED/WRED) ECN marking probability between K_min and K_max
 * - Data Center Quantized Congestion Notification (DCQCN - RFC 3168 / IBTA Annex A17)
 *   AIMD rate recovery and alpha parameter drift
 * - PFC watchdog deadlock detection and mitigation timers (100ms threshold)
 * - Impact on downstream subscriber video streaming, low-latency gaming, and SLA revenue
 */

export const ROCEV2_CONSTANTS = {
  DEFAULT_CLUSTER_ID: 'baradari-ai-edge',
  DEFAULT_LINK_SPEED_GBPS: 100,
  DEFAULT_PFC_PRIORITY: 3,
  DEFAULT_ECN_KMIN_KB: 150,
  DEFAULT_ECN_KMAX_KB: 600,
  DEFAULT_PFC_XOFF_KB: 800,
  DEFAULT_PFC_XON_KB: 500,
  DEFAULT_BUFFER_CAPACITY_KB: 1200,
  DEFAULT_BURST_ACTIVE: false,

  DEADLOCK_WATCHDOG_LIMIT_MS: 100,
  PROPAGATION_SPEED_NS_PER_M: 5.0, // 5 ns per meter in silica optical fiber
  SWITCH_INGRESS_EGRESS_LATENCY_NS: 450, // Cut-through ASIC latency

  LINK_SPEEDS: {
    25: { gbps: 25, label: '25 Gbps (Edge Access)', standardMtuBytes: 1500, jumboMtuBytes: 9216 },
    50: { gbps: 50, label: '50 Gbps (5G Fronthaul)', standardMtuBytes: 1500, jumboMtuBytes: 9216 },
    100: { gbps: 100, label: '100 Gbps (Spine Fabric)', standardMtuBytes: 1500, jumboMtuBytes: 9216 },
    400: { gbps: 400, label: '400 Gbps (Metro Ultra-Core)', standardMtuBytes: 1500, jumboMtuBytes: 9216 }
  },

  CLUSTERS: [
    {
      id: 'baradari-ai-edge',
      name: 'Baradari Edge Data Center (AI / Video Transcoding)',
      nodeType: 'Edge AI Compute & Transcoding Tier',
      rackCount: 16,
      linkSpeedGbps: 100,
      cableLengthMeters: 45,
      mtuBytes: 9216,
      baselineQueueKb: 180,
      activeFlows: 64,
      connectedSubscribers: 420,
      monthlyRevenueExposurePkr: 840000,
      description: 'Distributed AI inference and real-time OTT video caching delivering sub-millisecond transcoding.'
    },
    {
      id: 'begum-kot-cran',
      name: 'Begum Kot 5G Cloud-RAN Distributed Unit',
      nodeType: 'O-RAN Low-Latency Fronthaul DU',
      rackCount: 8,
      linkSpeedGbps: 50,
      cableLengthMeters: 120,
      mtuBytes: 1500,
      baselineQueueKb: 140,
      activeFlows: 32,
      connectedSubscribers: 310,
      monthlyRevenueExposurePkr: 620000,
      description: 'Ultra-Reliable Low-Latency Communication (URLLC) processing for cellular and fixed-wireless access.'
    },
    {
      id: 'jia-musa-cdn',
      name: 'Jia Musa CDN Edge Cache (NVMe-oF Storage)',
      nodeType: 'High-Throughput NVMe-oF Storage Tier',
      rackCount: 12,
      linkSpeedGbps: 100,
      cableLengthMeters: 30,
      mtuBytes: 9216,
      baselineQueueKb: 260,
      activeFlows: 48,
      connectedSubscribers: 550,
      monthlyRevenueExposurePkr: 1100000,
      description: 'All-flash NVMe over Fabrics storage fabric powering localized Steam, YouTube and Netflix caching.'
    },
    {
      id: 'ravi-siphon-core',
      name: 'Ravi Siphon Regional Spine Interconnect',
      nodeType: '400GbE Lossless Metro Core Fabric',
      rackCount: 24,
      linkSpeedGbps: 400,
      cableLengthMeters: 350,
      mtuBytes: 9216,
      baselineQueueKb: 380,
      activeFlows: 128,
      connectedSubscribers: 880,
      monthlyRevenueExposurePkr: 1760000,
      description: 'High-radix spine interconnect linking North and South Shahdara backbone rings with zero frame loss.'
    },
    {
      id: 'gt-road-dr',
      name: 'GT Road Disaster Recovery Colocation',
      nodeType: 'Disaster Recovery Replication Fabric',
      rackCount: 10,
      linkSpeedGbps: 100,
      cableLengthMeters: 600,
      mtuBytes: 9216,
      baselineQueueKb: 210,
      activeFlows: 24,
      connectedSubscribers: 280,
      monthlyRevenueExposurePkr: 560000,
      description: 'Synchronous block-level database replication between central NOC and remote disaster recovery site.'
    }
  ]
};

// Simulation and interactive UI state
let rocev2SelectedClusterId = ROCEV2_CONSTANTS.DEFAULT_CLUSTER_ID;
let rocev2LinkSpeedGbps = ROCEV2_CONSTANTS.DEFAULT_LINK_SPEED_GBPS;
let rocev2EcnKminKb = ROCEV2_CONSTANTS.DEFAULT_ECN_KMIN_KB;
let rocev2EcnKmaxKb = ROCEV2_CONSTANTS.DEFAULT_ECN_KMAX_KB;
let rocev2PfcXoffKb = ROCEV2_CONSTANTS.DEFAULT_PFC_XOFF_KB;
let rocev2PfcXonKb = ROCEV2_CONSTANTS.DEFAULT_PFC_XON_KB;
let rocev2CongestionBurstActive = ROCEV2_CONSTANTS.DEFAULT_BURST_ACTIVE;
const roceInvalid = new Set();

export function getRocev2SelectedClusterId() { return rocev2SelectedClusterId; }
export function setRocev2SelectedClusterId(id) {
  const match = _matchById(ROCEV2_CONSTANTS.CLUSTERS, id);
  if (match) {
    rocev2SelectedClusterId = match.id;
    rocev2LinkSpeedGbps = match.linkSpeedGbps;
    roceInvalid.delete('cluster'); roceInvalid.delete('speed');
  } else roceInvalid.add('cluster');
}
export function getRocev2LinkSpeedGbps() { return rocev2LinkSpeedGbps; }
export function setRocev2LinkSpeedGbps(speed) {
  const num = strictNum(speed);
  if (num !== null && Object.prototype.hasOwnProperty.call(ROCEV2_CONSTANTS.LINK_SPEEDS, num)) {
    rocev2LinkSpeedGbps = num; roceInvalid.delete('speed');
  } else roceInvalid.add('speed');
}
export function getRocev2EcnKminKb() { return rocev2EcnKminKb; }
export function setRocev2EcnKminKb(kb) {
  const n = strictNum(kb);
  if (n === null) { roceInvalid.add('kmin'); return; }
  const lo = 50, hi = rocev2EcnKmaxKb - 50;
  if (n < lo || n > hi) roceInvalid.add('kmin'); else roceInvalid.delete('kmin');
  rocev2EcnKminKb = Math.max(lo, Math.min(hi, n));
}
export function getRocev2EcnKmaxKb() { return rocev2EcnKmaxKb; }
export function setRocev2EcnKmaxKb(kb) {
  const n = strictNum(kb);
  if (n === null) { roceInvalid.add('kmax'); return; }
  const lo = rocev2EcnKminKb + 50, hi = rocev2PfcXoffKb - 50;
  if (n < lo || n > hi) roceInvalid.add('kmax'); else roceInvalid.delete('kmax');
  rocev2EcnKmaxKb = Math.max(lo, Math.min(hi, n));
}
export function getRocev2CongestionBurst() { return rocev2CongestionBurstActive; }
export function setRocev2CongestionBurst(active) {
  const f = _flagState(active);
  if (f === null) roceInvalid.add('burst');
  else { rocev2CongestionBurstActive = f; roceInvalid.delete('burst'); }
}
export function resetRocev2SimState() {
  rocev2SelectedClusterId = ROCEV2_CONSTANTS.DEFAULT_CLUSTER_ID;
  rocev2LinkSpeedGbps = ROCEV2_CONSTANTS.DEFAULT_LINK_SPEED_GBPS;
  rocev2EcnKminKb = ROCEV2_CONSTANTS.DEFAULT_ECN_KMIN_KB;
  rocev2EcnKmaxKb = ROCEV2_CONSTANTS.DEFAULT_ECN_KMAX_KB;
  rocev2PfcXoffKb = ROCEV2_CONSTANTS.DEFAULT_PFC_XOFF_KB;
  rocev2PfcXonKb = ROCEV2_CONSTANTS.DEFAULT_PFC_XON_KB;
  rocev2CongestionBurstActive = ROCEV2_CONSTANTS.DEFAULT_BURST_ACTIVE;
  roceInvalid.clear();
}

/**
 * Calculates in-flight buffer headroom required to guarantee zero packet loss under PFC.
 * Sizing formula: Headroom = 2 * (t_prop + t_asic) * Bandwidth + 2 * MTU + Safety
 */
export function calculateRocev2BufferHeadroom(input = {}) {
  let invalid = _hasGetter(input);
  const opts = plainObj(input) ? input : {};
  if (input !== undefined && input !== null && !plainObj(input)) invalid = true;
  const pick = (k, fb, max, allowZero) => {
    const raw = _safeGet(opts, k, undefined);
    if (raw === undefined || raw === null) return fb;
    const n = strictNum(raw);
    if (n === null || n < 0 || (!allowZero && n === 0)) { invalid = true; return fb; }
    if (n > max) { invalid = true; return max; }
    return n;
  };
  const linkSpeedGbps = pick('linkSpeedGbps', 100, 400, false);
  const cableLengthMeters = pick('cableLengthMeters', 50, 10000, true);
  const switchLatencyNs = pick('switchLatencyNs', ROCEV2_CONSTANTS.SWITCH_INGRESS_EGRESS_LATENCY_NS, 100000, true);
  const mtuBytes = pick('mtuBytes', 9216, 9216, false);
  const oneWayPropDelayNs = cableLengthMeters * ROCEV2_CONSTANTS.PROPAGATION_SPEED_NS_PER_M;
  const roundTripTimeNs = 2 * oneWayPropDelayNs + 2 * switchLatencyNs;
  const byteRatePerNs = (linkSpeedGbps * 1e9) / (8 * 1e9);
  const inFlightFlightBytes = Math.round(roundTripTimeNs * byteRatePerNs);
  const requiredHeadroomBytes = inFlightFlightBytes + 2 * mtuBytes;
  const requiredHeadroomKb = Math.ceil((requiredHeadroomBytes * 1.1) / 1024);
  return {
    oneWayPropDelayNs: Math.round(oneWayPropDelayNs),
    roundTripTimeNs: Math.round(roundTripTimeNs),
    inFlightFlightBytes,
    requiredHeadroomBytes,
    requiredHeadroomKb
  };
}

/**
 * Evaluates instantaneous RoCEv2 queue congestion, ECN marking probability,
 * PFC PAUSE generation, and DCQCN rate throttling dynamics.
 */
export function evaluateRocev2Congestion(input = {}) {
  let invalid = _hasGetter(input);
  const opts = plainObj(input) ? input : {};
  if (input !== undefined && input !== null && !plainObj(input)) invalid = true;
  const og = k => _safeGet(opts, k, undefined);
  let queueOccupancyKb = 200;
  if (og('queueOccupancyKb') !== undefined) {
    const b = _bound(og('queueOccupancyKb'), 0, ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB, 0);
    queueOccupancyKb = b.value;
    if (b.invalid) invalid = true;
  }
  const pickPos = (k, fb) => {
    const raw = og(k);
    if (raw === undefined || raw === null) return fb;
    const n = strictNum(raw);
    if (n === null || n <= 0) { invalid = true; return fb; }
    if (n > ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB) { invalid = true; return ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB; }
    return n;
  };
  let ecnKminKb = pickPos('ecnKminKb', ROCEV2_CONSTANTS.DEFAULT_ECN_KMIN_KB);
  let ecnKmaxKb = pickPos('ecnKmaxKb', ROCEV2_CONSTANTS.DEFAULT_ECN_KMAX_KB);
  if (ecnKmaxKb <= ecnKminKb) {
    invalid = true;
    const tmp = ecnKminKb;
    ecnKminKb = Math.min(tmp, ecnKmaxKb);
    ecnKmaxKb = Math.min(ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB, Math.max(tmp, ecnKmaxKb) + 50);
  }
  let pfcXoffKb = pickPos('pfcXoffKb', ROCEV2_CONSTANTS.DEFAULT_PFC_XOFF_KB);
  let pfcXonKb = pickPos('pfcXonKb', ROCEV2_CONSTANTS.DEFAULT_PFC_XON_KB);
  if (pfcXonKb >= pfcXoffKb) { invalid = true; pfcXonKb = Math.max(0, pfcXoffKb - 50); }
  let linkSpeedGbps = 100;
  if (og('linkSpeedGbps') !== undefined) {
    const n = strictNum(og('linkSpeedGbps'));
    if (n === null || n <= 0) invalid = true;
    else { linkSpeedGbps = Math.min(n, 400); if (n > 400) invalid = true; }
  }

  let ecnMarkingProb = 0;
  if (queueOccupancyKb <= ecnKminKb) ecnMarkingProb = 0;
  else if (queueOccupancyKb >= ecnKmaxKb) ecnMarkingProb = 1.0;
  else ecnMarkingProb = (queueOccupancyKb - ecnKminKb) / (ecnKmaxKb - ecnKminKb);

  let pfcState = 'FLOWING';
  let pfcActive = false;
  if (queueOccupancyKb >= pfcXoffKb) { pfcState = 'PAUSE_TRIGGERED'; pfcActive = true; }
  else if (queueOccupancyKb > pfcXonKb && queueOccupancyKb < pfcXoffKb) pfcState = 'HEADROOM_EATING';

  let dcqcnAlpha = ecnMarkingProb * 0.85;
  if (pfcActive) dcqcnAlpha = Math.min(1.0, dcqcnAlpha + 0.35);
  const rateThrottlingPct = Math.min(85, Math.round((dcqcnAlpha / 2) * 100 + (pfcActive ? 30 : 0)));
  const currentEffectiveRateGbps = Number((linkSpeedGbps * (1 - rateThrottlingPct / 100)).toFixed(1));
  const bitsInQueue = queueOccupancyKb * 1024 * 8;
  const queuingDelayUs = Number(((bitsInQueue / (linkSpeedGbps * 1e9)) * 1e6).toFixed(2));

  let healthVerdict = 'OPTIMAL_LOSSLESS';
  let badgeColor = '#10b981';
  let label = 'Lossless Fabric Optimal (Zero Drops · Low Latency)';
  if (pfcActive) {
    healthVerdict = 'PFC_PAUSE_ACTIVE'; badgeColor = '#ef4444';
    label = 'PFC Pause Active (XOFF Sent · Buffer Flow Throttled)';
  } else if (queueOccupancyKb >= ecnKminKb) {
    healthVerdict = 'ECN_MARKING_ACTIVE'; badgeColor = '#f59e0b';
    label = 'ECN Marking Active (DCQCN Rate Reduction Engaged)';
  }
  const written = _canonWord(og('healthVerdict')).toUpperCase();
  if (written && written !== healthVerdict) invalid = true;
  if (invalid) {
    healthVerdict = 'INVALID_TELEMETRY'; badgeColor = '#f59e0b';
    label = 'Invalid Queue Telemetry (Reading Refused · Never Optimal)';
  }

  return {
    queueOccupancyKb, ecnKminKb, ecnKmaxKb, pfcXoffKb, pfcXonKb,
    ecnMarkingProb: Number(ecnMarkingProb.toFixed(3)),
    ecnMarkingPct: Number((ecnMarkingProb * 100).toFixed(1)),
    pfcState, pfcActive,
    dcqcnAlpha: Number(dcqcnAlpha.toFixed(3)),
    rateThrottlingPct, currentEffectiveRateGbps, queuingDelayUs,
    healthVerdict, badgeColor, label, invalidEvidence: invalid
  };
}

/**
 * Computes complete RoCEv2 metrics across clusters and user state.
 */
export function calculateRocev2Metrics(state = {}, options = {}) {
  let invalid = roceInvalid.size > 0;
  const opts = plainObj(options) ? options : {};
  if (options !== undefined && options !== null && !plainObj(options)) invalid = true;
  const og = k => { if (_getterFailed(opts, k)) invalid = true; return _safeGet(opts, k, undefined); };
  let cluster = ROCEV2_CONSTANTS.CLUSTERS.find(c => c.id === rocev2SelectedClusterId) || ROCEV2_CONSTANTS.CLUSTERS[0];
  if (og('clusterId') !== undefined) {
    const match = _matchById(ROCEV2_CONSTANTS.CLUSTERS, og('clusterId'));
    if (match) cluster = match; else invalid = true;
  }
  let linkSpeedGbps = rocev2LinkSpeedGbps;
  if (og('linkSpeedGbps') !== undefined) {
    const n = strictNum(og('linkSpeedGbps'));
    if (n !== null && Object.prototype.hasOwnProperty.call(ROCEV2_CONSTANTS.LINK_SPEEDS, n)) linkSpeedGbps = n;
    else invalid = true;
  }
  let isBurst = rocev2CongestionBurstActive;
  if (og('congestionBurst') !== undefined) {
    const f = _flagState(og('congestionBurst'));
    if (f === null) { isBurst = false; invalid = true; } else isBurst = f;
  }
  const pickOpt = (k, fb) => {
    const raw = og(k);
    if (raw === undefined) return fb;
    const b = _bound(raw, 1, ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB, fb);
    if (b.invalid) invalid = true;
    return b.value;
  };
  const ecnKminKb = pickOpt('ecnKminKb', rocev2EcnKminKb);
  const ecnKmaxKb = pickOpt('ecnKmaxKb', rocev2EcnKmaxKb);
  const pfcXoffKb = pickOpt('pfcXoffKb', rocev2PfcXoffKb);
  const pfcXonKb = pickOpt('pfcXonKb', rocev2PfcXonKb);

  const headroom = calculateRocev2BufferHeadroom({
    linkSpeedGbps, cableLengthMeters: cluster.cableLengthMeters, mtuBytes: cluster.mtuBytes
  });
  if (headroom.invalidEvidence) invalid = true;
  let queueOccupancyKb = cluster.baselineQueueKb;
  if (isBurst) queueOccupancyKb += 680;
  let congestion = evaluateRocev2Congestion({
    queueOccupancyKb, ecnKminKb, ecnKmaxKb, pfcXoffKb, pfcXonKb, linkSpeedGbps
  });
  if (congestion.invalidEvidence) invalid = true;
  if (invalid && congestion.healthVerdict !== 'INVALID_TELEMETRY') {
    congestion = { ...congestion, healthVerdict: 'INVALID_TELEMETRY', badgeColor: '#f59e0b',
      label: 'Invalid Queue Telemetry (Reading Refused · Never Optimal)', invalidEvidence: true };
  }

  if (_getterFailed(state, 'customers')) invalid = true;
  const custRows = dedupeRows(Array.isArray(_safeGet(state, 'customers', [])) ? _safeGet(state, 'customers', []) : [])
    .filter(c => !isArchivedRow(c) && !_getterFailed(c, 'status'));
  const totalCustomers = custRows.length;
  const activeCustomers = custRows.filter(c => _statusWord(c) === 'active').length;

  return {
    cluster, linkSpeedGbps, headroom, congestion, isBurst,
    totalCustomers, activeCustomers,
    revenueExposureFormatted: formatPKR(cluster.monthlyRevenueExposurePkr),
    invalidEvidence: invalid
  };
}

/**
 * Pure vector SVG visualizer showing queue watermark thresholds,
 * lossless packet stream with ECN/PFC markers, and DCQCN rate curves.
 */
export function renderRocev2DiagramSvg(metrics, options = {}) {
  const opts = plainObj(options) ? options : {};
  let invalid = _getterFailed(opts, 'compact') || _getterFailed(opts, 'isDark');
  const flagOpt = k => { const raw = _safeGet(opts, k, undefined);
    if (raw === undefined) return false;
    const f = _flagState(raw); if (f === null) { invalid = true; return false; } return f; };
  const compact = flagOpt('compact');
  const isDark = flagOpt('isDark');
  const width = compact ? 560 : 780;
  const height = compact ? 220 : 310;
  const bg = isDark ? '#0f172a' : '#ffffff';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textSub = isDark ? '#94a3b8' : '#64748b';
  const borderColor = isDark ? '#334155' : '#e2e8f0';
  const rawM = plainObj(metrics) ? metrics : calculateRocev2Metrics({});
  if (metrics !== undefined && metrics !== null && !plainObj(metrics)) invalid = true;
  invalid = invalid || _hasGetter(rawM) || _safeGet(rawM, 'invalidEvidence', false) === true;
  const rawCluster0 = _safeGet(rawM, 'cluster', undefined);
  const rawCluster = plainObj(rawCluster0) ? rawCluster0 : ROCEV2_CONSTANTS.CLUSTERS[0];
  if (rawCluster0 !== undefined && !plainObj(rawCluster0)) invalid = true;
  invalid = invalid || _hasGetter(rawCluster);
  const rawCong0 = _safeGet(rawM, 'congestion', undefined);
  const rawCong = plainObj(rawCong0) ? rawCong0 : {};
  if (rawCong0 !== undefined && !plainObj(rawCong0)) invalid = true;
  invalid = invalid || _hasGetter(rawCong) || _safeGet(rawCong, 'invalidEvidence', false) === true;
  const rawHead0 = _safeGet(rawM, 'headroom', undefined);
  const rawHead = plainObj(rawHead0) ? rawHead0 : {};
  if (rawHead0 !== undefined && !plainObj(rawHead0)) invalid = true;
  invalid = invalid || _hasGetter(rawHead) || _safeGet(rawHead, 'invalidEvidence', false) === true;
  const B = (o, k, min, max, fb) => { const b = _bound(_safeGet(o, k, undefined), min, max, fb); if (b.invalid) invalid = true; return b.value; };
  const pfcRaw = _safeGet(rawCong, 'pfcActive', undefined);
  const pfcF = pfcRaw === undefined ? false : _flagState(pfcRaw);
  if (pfcRaw !== undefined && pfcF === null) invalid = true;
  const congestion = { queueOccupancyKb: B(rawCong,'queueOccupancyKb',0,1200,0),
    ecnKminKb: B(rawCong,'ecnKminKb',0,1200,150), ecnKmaxKb: B(rawCong,'ecnKmaxKb',0,1200,600),
    pfcXoffKb: B(rawCong,'pfcXoffKb',0,1200,800), pfcXonKb: B(rawCong,'pfcXonKb',0,1200,500),
    ecnMarkingProb: B(rawCong,'ecnMarkingProb',0,1,0), ecnMarkingPct: B(rawCong,'ecnMarkingPct',0,100,0),
    pfcActive: pfcF === true, pfcState: safeText(_safeGet(rawCong,'pfcState',undefined), 'FLOWING'),
    dcqcnAlpha: B(rawCong,'dcqcnAlpha',0,1,0), currentEffectiveRateGbps: B(rawCong,'currentEffectiveRateGbps',0,400,0),
    queuingDelayUs: B(rawCong,'queuingDelayUs',0,100000,0),
    healthVerdict: safeText(_safeGet(rawCong,'healthVerdict',undefined)),
    badgeColor: safeText(_safeGet(rawCong,'badgeColor',undefined)) };
  if (!['FLOWING','HEADROOM_EATING','PAUSE_TRIGGERED'].includes(congestion.pfcState)) {
    congestion.pfcState = 'VERIFY'; invalid = true;
  }
  const derived = congestion.queueOccupancyKb >= congestion.pfcXoffKb ? 'PFC_PAUSE_ACTIVE'
    : (congestion.queueOccupancyKb >= congestion.ecnKminKb ? 'ECN_MARKING_ACTIVE' : 'OPTIMAL_LOSSLESS');
  if (congestion.healthVerdict && congestion.healthVerdict !== derived) invalid = true;
  congestion.healthVerdict = invalid ? 'INVALID_TELEMETRY' : derived;
  if (!/^#[0-9a-fA-F]{6}$/.test(congestion.badgeColor)) congestion.badgeColor = invalid ? '#ef4444' : '#10b981';
  if (invalid) congestion.badgeColor = '#ef4444';
  const cluster = { name: escHtml(safeText(_safeGet(rawCluster,'name',undefined), 'Unknown Cluster')) };
  const headroom = { roundTripTimeNs: B(rawHead,'roundTripTimeNs',0,100000,0),
    requiredHeadroomKb: B(rawHead,'requiredHeadroomKb',0,100000,0) };
  if (invalid) { congestion.pfcState = 'VERIFY'; }
  const linkSpeedGbps = B(rawM,'linkSpeedGbps',0,400,100);
  if (invalid) { congestion.healthVerdict = 'INVALID_TELEMETRY'; congestion.badgeColor = '#ef4444'; congestion.pfcState = 'VERIFY'; }
  const maxScaleKb = ROCEV2_CONSTANTS.DEFAULT_BUFFER_CAPACITY_KB;

  // Coordinates for the buffer queue bar
  const barX = 70;
  const barY = compact ? 50 : 65;
  const barWidth = width - (compact ? 120 : 180);
  const barHeight = compact ? 26 : 34;

  const qPct = Math.min(100, (congestion.queueOccupancyKb / maxScaleKb) * 100);
  const qBarWidth = (qPct / 100) * barWidth;

  const kminX = barX + (congestion.ecnKminKb / maxScaleKb) * barWidth;
  const kmaxX = barX + (congestion.ecnKmaxKb / maxScaleKb) * barWidth;
  const xoffX = barX + (congestion.pfcXoffKb / maxScaleKb) * barWidth;

  const statusColor = congestion.badgeColor;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="dash-svg-fluid-alt">
      <!-- Background Container -->
      <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${bg}" stroke="${borderColor}" stroke-width="1" />

      <!-- Title / Header -->
      <text x="${barX}" y="${barY - 30}" font-size="${compact ? 11 : 13}" font-weight="700" fill="${textMain}">
        RoCEv2 Lossless Buffer Queue &amp; Congestion Watermarks (${linkSpeedGbps} Gbps · CoS ${ROCEV2_CONSTANTS.DEFAULT_PFC_PRIORITY})
      </text>
      <text x="${barX}" y="${barY - 14}" font-size="${compact ? 9 : 10}" fill="${textSub}">
        Cluster: ${cluster.name} · RTT: ${headroom.roundTripTimeNs} ns · Headroom: ${headroom.requiredHeadroomKb} KB
      </text>

      <!-- Buffer Capacity Rail Background -->
      <rect x="${barX}" y="${barY}" width="${barWidth}" height="${barHeight}" rx="4" fill="${isDark ? '#1e293b' : '#f1f5f9'}" stroke="${borderColor}" stroke-width="1.5" />

      <!-- ECN Marking Zone (K_min to K_max) -->
      <rect x="${kminX}" y="${barY}" width="${Math.max(0, kmaxX - kminX)}" height="${barHeight}" fill="#f59e0b" fill-opacity="${isDark ? 0.25 : 0.15}" />

      <!-- PFC XOFF Headroom Zone (X_off to Capacity) -->
      <rect x="${xoffX}" y="${barY}" width="${Math.max(0, barX + barWidth - xoffX)}" height="${barHeight}" fill="#ef4444" fill-opacity="${isDark ? 0.25 : 0.15}" />

      <!-- Current Queue Occupancy Fill -->
      <rect x="${barX}" y="${barY}" width="${qBarWidth}" height="${barHeight}" rx="4" fill="${statusColor}" fill-opacity="0.85" />

      <!-- Threshold Watermark Lines -->
      <!-- K_min Marker -->
      <line x1="${kminX}" y1="${barY - 4}" x2="${kminX}" y2="${barY + barHeight + 4}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="3,2" />
      <text x="${kminX}" y="${barY + barHeight + 14}" font-size="9" font-weight="600" fill="#f59e0b" text-anchor="middle">K_min (${congestion.ecnKminKb}K)</text>

      <!-- K_max Marker -->
      <line x1="${kmaxX}" y1="${barY - 4}" x2="${kmaxX}" y2="${barY + barHeight + 4}" stroke="#ea580c" stroke-width="2" stroke-dasharray="3,2" />
      <text x="${kmaxX}" y="${barY + barHeight + 14}" font-size="9" font-weight="600" fill="#ea580c" text-anchor="middle">K_max (${congestion.ecnKmaxKb}K)</text>

      <!-- PFC XOFF Marker -->
      <line x1="${xoffX}" y1="${barY - 4}" x2="${xoffX}" y2="${barY + barHeight + 4}" stroke="#ef4444" stroke-width="2" />
      <text x="${xoffX}" y="${barY + barHeight + 14}" font-size="9" font-weight="700" fill="#ef4444" text-anchor="middle">XOFF (${congestion.pfcXoffKb}K)</text>

      <!-- Current Level Pointer -->
      <polygon points="${barX + qBarWidth},${barY - 2} ${barX + qBarWidth - 5},${barY - 9} ${barX + qBarWidth + 5},${barY - 9}" fill="${statusColor}" />
      <text x="${barX + qBarWidth}" y="${barY - 12}" font-size="9" font-weight="700" fill="${statusColor}" text-anchor="middle">${congestion.queueOccupancyKb} KB</text>

      <!-- Lossless Packet Flow Representation -->
      <g transform="translate(${barX}, ${compact ? barY + 45 : barY + 60})">
        <text x="0" y="14" font-size="10" font-weight="600" fill="${textMain}">Packet Flow:</text>

        <!-- Packet stream rectangles -->
        <rect x="75" y="2" width="38" height="18" rx="3" fill="#10b981" />
        <text x="94" y="14" font-size="8" fill="#fff" font-weight="700" text-anchor="middle">DATA</text>

        <rect x="120" y="2" width="38" height="18" rx="3" fill="${congestion.ecnMarkingProb > 0 ? '#f59e0b' : '#10b981'}" />
        <text x="139" y="14" font-size="8" fill="#fff" font-weight="700" text-anchor="middle">${congestion.ecnMarkingProb > 0 ? 'ECN-CE' : 'DATA'}</text>

        <rect x="165" y="2" width="38" height="18" rx="3" fill="${congestion.pfcActive ? '#ef4444' : '#10b981'}" />
        <text x="184" y="14" font-size="8" fill="#fff" font-weight="700" text-anchor="middle">${congestion.pfcActive ? 'PAUSE' : 'DATA'}</text>

        <rect x="210" y="2" width="38" height="18" rx="3" fill="#10b981" />
        <text x="229" y="14" font-size="8" fill="#fff" font-weight="700" text-anchor="middle">DATA</text>

        <!-- Status Tag -->
        <rect x="260" y="2" width="${compact ? 170 : 220}" height="18" rx="9" fill="${statusColor}" fill-opacity="0.15" stroke="${statusColor}" stroke-width="1" />
        <text x="${compact ? 345 : 370}" y="14" font-size="9" font-weight="700" fill="${statusColor}" text-anchor="middle">
          ${invalid ? 'VERIFY - INVALID TELEMETRY' : (congestion.pfcActive ? 'PFC PAUSE XOFF EMITTED' : (congestion.ecnMarkingProb > 0 ? `ECN MARKING: ${congestion.ecnMarkingPct}%` : 'ZERO PAUSE · 100% LINE RATE'))}
        </text>
      </g>

      <!-- Bottom HUD Telemetry Ribbon -->
      <g transform="translate(${barX}, ${compact ? barY + 85 : barY + 110})">
        <rect x="0" y="0" width="${barWidth}" height="${compact ? 45 : 55}" rx="6" fill="${isDark ? '#1e293b' : '#f8fafc'}" stroke="${borderColor}" stroke-width="1" />

        <text x="15" y="${compact ? 16 : 20}" font-size="9" font-weight="600" fill="${textSub}">EFFECTIVE THROUGHPUT</text>
        <text x="15" y="${compact ? 34 : 42}" font-size="${compact ? 12 : 14}" font-weight="800" fill="${statusColor}">${congestion.currentEffectiveRateGbps} Gbps</text>

        <text x="${barWidth * 0.32}" y="${compact ? 16 : 20}" font-size="9" font-weight="600" fill="${textSub}">QUEUE LATENCY</text>
        <text x="${barWidth * 0.32}" y="${compact ? 34 : 42}" font-size="${compact ? 12 : 14}" font-weight="800" fill="${textMain}">${congestion.queuingDelayUs} µs</text>

        <text x="${barWidth * 0.58}" y="${compact ? 16 : 20}" font-size="9" font-weight="600" fill="${textSub}">DCQCN ALPHA</text>
        <text x="${barWidth * 0.58}" y="${compact ? 34 : 42}" font-size="${compact ? 12 : 14}" font-weight="800" fill="#f59e0b">${congestion.dcqcnAlpha}</text>

        <text x="${barWidth * 0.82}" y="${compact ? 16 : 20}" font-size="9" font-weight="600" fill="${textSub}">PFC STATE</text>
        <text x="${barWidth * 0.82}" y="${compact ? 34 : 42}" font-size="${compact ? 11 : 13}" font-weight="800" fill="${statusColor}">${congestion.pfcState}</text>
      </g>
    </svg>
  `;
}

/**
 * Generates plain-text Outside Plant & Data Center Engineering Audit Report.
 */
function _roceSanitize(metrics) {
  let invalid = _hasGetter(metrics) || _safeGet(metrics, 'invalidEvidence', false) === true;
  const rawM = plainObj(metrics) ? metrics : calculateRocev2Metrics({});
  if (metrics !== undefined && metrics !== null && !plainObj(metrics)) invalid = true;
  const rawCluster0 = _safeGet(rawM, 'cluster', undefined);
  const rawCluster = plainObj(rawCluster0) ? rawCluster0 : ROCEV2_CONSTANTS.CLUSTERS[0];
  if (rawCluster0 !== undefined && !plainObj(rawCluster0)) invalid = true;
  invalid = invalid || _hasGetter(rawCluster);
  const rawCong0 = _safeGet(rawM, 'congestion', undefined);
  const rawCong = plainObj(rawCong0) ? rawCong0 : {};
  if (rawCong0 !== undefined && !plainObj(rawCong0)) invalid = true;
  invalid = invalid || _hasGetter(rawCong) || _safeGet(rawCong, 'invalidEvidence', false) === true;
  const rawHead0 = _safeGet(rawM, 'headroom', undefined);
  const rawHead = plainObj(rawHead0) ? rawHead0 : {};
  if (rawHead0 !== undefined && !plainObj(rawHead0)) invalid = true;
  invalid = invalid || _hasGetter(rawHead) || _safeGet(rawHead, 'invalidEvidence', false) === true;
  const B = (o, k, min, max, fb) => { const b = _bound(_safeGet(o, k, undefined), min, max, fb); if (b.invalid) invalid = true; return b.value; };
  const flag = (o, k) => { const raw = _safeGet(o, k, undefined); if (raw === undefined) return false;
    const f = _flagState(raw); if (f === null) { invalid = true; return false; } return f; };
  const cluster = { name: safeText(_safeGet(rawCluster,'name',undefined), 'Unknown Cluster'),
    id: safeText(_safeGet(rawCluster,'id',undefined), 'cluster'),
    nodeType: safeText(_safeGet(rawCluster,'nodeType',undefined)),
    cableLengthMeters: B(rawCluster,'cableLengthMeters',0,10000,0),
    mtuBytes: B(rawCluster,'mtuBytes',0,9216,0),
    activeFlows: B(rawCluster,'activeFlows',0,1000000,0),
    connectedSubscribers: B(rawCluster,'connectedSubscribers',0,1000000,0),
    monthlyRevenueExposurePkr: B(rawCluster,'monthlyRevenueExposurePkr',0,100000000,0) };
  const congestion = { queueOccupancyKb: B(rawCong,'queueOccupancyKb',0,1200,0),
    ecnKminKb: B(rawCong,'ecnKminKb',0,1200,150), ecnKmaxKb: B(rawCong,'ecnKmaxKb',0,1200,600),
    pfcXoffKb: B(rawCong,'pfcXoffKb',0,1200,800), pfcXonKb: B(rawCong,'pfcXonKb',0,1200,500),
    healthVerdict: safeText(_safeGet(rawCong,'healthVerdict',undefined)),
    label: safeText(_safeGet(rawCong,'label',undefined)),
    ecnMarkingProb: B(rawCong,'ecnMarkingProb',0,1,0), ecnMarkingPct: B(rawCong,'ecnMarkingPct',0,100,0),
    pfcActive: flag(rawCong,'pfcActive'), pfcState: safeText(_safeGet(rawCong,'pfcState',undefined), 'FLOWING'),
    dcqcnAlpha: B(rawCong,'dcqcnAlpha',0,1,0), rateThrottlingPct: B(rawCong,'rateThrottlingPct',0,100,0),
    currentEffectiveRateGbps: B(rawCong,'currentEffectiveRateGbps',0,400,0),
    queuingDelayUs: B(rawCong,'queuingDelayUs',0,100000,0) };
  const headroom = { oneWayPropDelayNs: B(rawHead,'oneWayPropDelayNs',0,100000,0),
    roundTripTimeNs: B(rawHead,'roundTripTimeNs',0,100000,0),
    requiredHeadroomKb: B(rawHead,'requiredHeadroomKb',0,100000,0),
    requiredHeadroomBytes: B(rawHead,'requiredHeadroomBytes',0,100000000,0),
    inFlightFlightBytes: B(rawHead,'inFlightFlightBytes',0,100000000,0) };
  const linkSpeedGbps = B(rawM,'linkSpeedGbps',0,400,0);
  const isBurst = flag(rawM,'isBurst');
  const totalCustomers = B(rawM,'totalCustomers',0,1000000,0);
  const activeCustomers = B(rawM,'activeCustomers',0,1000000,0);
  const derived = congestion.queueOccupancyKb >= congestion.pfcXoffKb ? 'PFC_PAUSE_ACTIVE'
    : (congestion.queueOccupancyKb >= congestion.ecnKminKb ? 'ECN_MARKING_ACTIVE' : 'OPTIMAL_LOSSLESS');
  if (congestion.healthVerdict && congestion.healthVerdict !== derived) invalid = true;
  congestion.healthVerdict = invalid ? 'INVALID_TELEMETRY' : derived;
  congestion.label = invalid ? 'Invalid Telemetry (Verify)'
    : (congestion.label || (derived === 'OPTIMAL_LOSSLESS' ? 'Lossless Fabric Optimal (Zero Drops · Low Latency)'
      : derived === 'PFC_PAUSE_ACTIVE' ? 'PFC Pause Active (XOFF Sent · Buffer Flow Throttled)'
      : 'ECN Marking Active (DCQCN Rate Reduction Engaged)'));
  congestion.invalidEvidence = invalid;
  return { cluster, congestion, headroom, linkSpeedGbps, isBurst, totalCustomers, activeCustomers,
    revenueExposureFormatted: formatPKR(cluster.monthlyRevenueExposurePkr), invalidEvidence: invalid };
}
export function generateRocev2Report(metrics) {
  const clean = _roceSanitize(metrics);
  const { cluster, congestion, headroom, linkSpeedGbps } = clean;
  const invalid = clean.invalidEvidence;
  metrics = clean;
  const now = new Date().toISOString();

  return `================================================================================
SHAHDARA ISP CARRIER NOC - ROCEV2 LOSSLESS FABRIC AUDIT REPORT
================================================================================
Generated: ${now}
Cluster Target: ${cluster.name} (${cluster.id})
Architecture: ${cluster.nodeType}
Configured Link Speed: ${linkSpeedGbps} Gbps · CoS 3 Lossless

--------------------------------------------------------------------------------
1. FABRIC HEADROOM & PROPAGATION DYNAMICS
--------------------------------------------------------------------------------
Cable Length (Optical Fiber): ${cluster.cableLengthMeters} meters
One-Way Fiber Delay: ${headroom.oneWayPropDelayNs} ns
Round-Trip Time (RTT): ${headroom.roundTripTimeNs} ns (incl. 2x ASIC latency)
Calculated Lossless Headroom: ${headroom.requiredHeadroomKb} KB (${headroom.requiredHeadroomBytes} Bytes)
Standard MTU Size: ${cluster.mtuBytes} Bytes

--------------------------------------------------------------------------------
2. QUEUE OCCUPANCY & CONGESTION THRESHOLDS
--------------------------------------------------------------------------------
Current Queue Occupancy: ${congestion.queueOccupancyKb} KB
ECN K_min Watermark: ${congestion.ecnKminKb} KB
ECN K_max Watermark: ${congestion.ecnKmaxKb} KB
PFC XOFF Trigger Threshold: ${congestion.pfcXoffKb} KB
PFC XON Release Threshold: ${congestion.pfcXonKb} KB

--------------------------------------------------------------------------------
3. PERFORMANCE & DCQCN RATE METRICS
--------------------------------------------------------------------------------
Fabric Health Verdict: ${congestion.healthVerdict} (${congestion.label})
ECN Marking Probability: ${congestion.ecnMarkingPct}%
PFC Pause Emitted: ${congestion.pfcActive ? 'YES (XOFF ACTIVE)' : 'NO (FLOWING)'}
DCQCN Alpha Parameter: ${congestion.dcqcnAlpha}
Rate Throttling Applied: ${congestion.rateThrottlingPct}%
Effective Transmission Rate: ${congestion.currentEffectiveRateGbps} Gbps
Instantaneous Queue Latency: ${congestion.queuingDelayUs} microseconds

--------------------------------------------------------------------------------
4. SUBSCRIBER SLA & REVENUE IMPACT
--------------------------------------------------------------------------------
Active Optical Flows: ${cluster.activeFlows}
Connected Subscribers in Sector: ${cluster.connectedSubscribers}
Monthly Revenue Exposure: ${metrics.revenueExposureFormatted}
Lossless Guarantee: ${invalid ? 'UNVERIFIED - VERIFY' : '100% Zero-Drop RDMA / RoCEv2 transport maintained.'}
================================================================================
`;
}

/**
 * Exports RoCEv2 metrics as JSON file.
 */
function downloadTextFile(text, filename, type) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return text;
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return text;
}
function csvCell(v) {
  let s = safeText(v);
  if (strictNum(s) === null && /^[=+\-@\t|%]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function exportRocev2Json(metrics) {
  const clean = _roceSanitize(metrics);
  const id = clean.cluster.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const jsonStr = JSON.stringify(clean, null, 2);
  return downloadTextFile(jsonStr, `rocev2-metrics-${id}-${Date.now()}.json`, 'application/json');
}

/**
 * Exports RoCEv2 metrics as RFC-4180 CSV file with UTF-8 BOM.
 */
export function exportRocev2Csv(metrics) {
  const clean = _roceSanitize(metrics);
  const { cluster, congestion, headroom } = clean;
  const headers = ['Timestamp','ClusterID','ClusterName','LinkSpeedGbps','CableMeters','RttNs','HeadroomKb','QueueOccupancyKb','EcnKminKb','EcnKmaxKb','PfcXoffKb','EcnMarkingPct','PfcActive','DcqcnAlpha','EffectiveRateGbps','LatencyUs','Verdict','MonthlyRevenueExposurePKR'];
  const row = [
    new Date().toISOString(), csvCell(cluster.id), csvCell(cluster.name), clean.linkSpeedGbps,
    cluster.cableLengthMeters, headroom.roundTripTimeNs, headroom.requiredHeadroomKb,
    congestion.queueOccupancyKb, congestion.ecnKminKb, congestion.ecnKmaxKb, congestion.pfcXoffKb,
    congestion.ecnMarkingPct, congestion.pfcActive ? 'TRUE' : 'FALSE', congestion.dcqcnAlpha,
    congestion.currentEffectiveRateGbps, congestion.queuingDelayUs, csvCell(congestion.healthVerdict),
    cluster.monthlyRevenueExposurePkr
  ];
  const csvContent = '\uFEFF' + headers.join(',') + '\n' + row.join(',') + '\n';
  const id = cluster.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  return downloadTextFile(csvContent, `rocev2-audit-${id}-${Date.now()}.csv`, 'text/csv;charset=utf-8;');
}

/**
 * Modal dialog event listener and UI wiring for #dashboardRocev2Modal.
 */
export function setupRocev2Modal(state = {}, options = {}) {
  if (typeof document === 'undefined') return;

  const modal = document.getElementById('dashboardRocev2Modal');
  const openBtn = document.getElementById('openDashboardRocev2Btn');
  const closeBtn = document.getElementById('dashboardRocev2CloseBtn');

  const clusterSelect = document.getElementById('rocev2ClusterSelect');
  const speedSelect = document.getElementById('rocev2SpeedSelect');
  const kminInput = document.getElementById('rocev2KminInput');
  const kmaxInput = document.getElementById('rocev2KmaxInput');
  const burstBtn = document.getElementById('rocev2BurstBtn');
  const resetBtn = document.getElementById('rocev2ResetBtn');
  const copyReportBtn = document.getElementById('rocev2CopyReportBtn');
  const exportJsonBtn = document.getElementById('rocev2ExportJsonBtn');
  const exportCsvBtn = document.getElementById('rocev2ExportCsvBtn');

  const chartContainer = document.getElementById('rocev2SvgContainer');
  const kpiVerdict = document.getElementById('rocev2KpiVerdict');
  const kpiRate = document.getElementById('rocev2KpiRate');
  const kpiLatency = document.getElementById('rocev2KpiLatency');
  const kpiHeadroom = document.getElementById('rocev2KpiHeadroom');

  function updateUi() {
    const metrics = calculateRocev2Metrics(state);
    const isDark = (typeof document !== 'undefined' && document.documentElement?.getAttribute?.('data-theme') === 'dark');

    if (chartContainer) {
      chartContainer.innerHTML = renderRocev2DiagramSvg(metrics, { isDark, compact: false });
    }

    if (kpiVerdict) {
      kpiVerdict.textContent = metrics.congestion.label;
      kpiVerdict.style.color = metrics.congestion.badgeColor;
    }
    if (kpiRate) {
      kpiRate.textContent = `${metrics.congestion.currentEffectiveRateGbps} Gbps (${metrics.linkSpeedGbps}G Line)`;
    }
    if (kpiLatency) {
      kpiLatency.textContent = `${metrics.congestion.queuingDelayUs} µs (RTT: ${metrics.headroom.roundTripTimeNs} ns)`;
    }
    if (kpiHeadroom) {
      kpiHeadroom.textContent = `${metrics.headroom.requiredHeadroomKb} KB (${metrics.headroom.requiredHeadroomBytes} B)`;
    }

    if (burstBtn) {
      burstBtn.textContent = metrics.isBurst ? '🔥 Clear Congestion Burst' : '💥 Inject Micro-Burst Congestion';
      burstBtn.className = metrics.isBurst ? 'secondary-button' : 'primary-button';
    }

    // Update compact chart on dashboard card if present
    const cardChart = document.getElementById('dashboardRocev2Chart');
    if (cardChart) {
      cardChart.innerHTML = renderRocev2DiagramSvg(metrics, { isDark, compact: true });
    }
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      if (modal) {
        if (typeof modal.showModal === 'function') {
          modal.showModal();
        } else {
          modal.setAttribute('open', '');
        }
        updateUi();
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      if (modal) {
        if (typeof modal.close === 'function') {
          modal.close();
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) {
        if (typeof modal.close === 'function') {
          modal.close();
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  if (clusterSelect) {
    clusterSelect.addEventListener('change', () => {
      setRocev2SelectedClusterId(clusterSelect.value);
      if (speedSelect) speedSelect.value = getRocev2LinkSpeedGbps();
      updateUi();
    });
  }

  if (speedSelect) {
    speedSelect.addEventListener('change', () => {
      setRocev2LinkSpeedGbps(speedSelect.value);
      updateUi();
    });
  }

  if (kminInput) {
    kminInput.addEventListener('input', () => {
      setRocev2EcnKminKb(kminInput.value);
      updateUi();
    });
  }

  if (kmaxInput) {
    kmaxInput.addEventListener('input', () => {
      setRocev2EcnKmaxKb(kmaxInput.value);
      updateUi();
    });
  }

  if (burstBtn) {
    burstBtn.addEventListener('click', () => {
      const active = getRocev2CongestionBurst();
      setRocev2CongestionBurst(!active);
      updateUi();
      if (options.onToast) {
        options.onToast(!active ? 'Micro-burst congestion injected into RoCEv2 queue.' : 'Congestion baseline restored.');
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetRocev2SimState();
      if (clusterSelect) clusterSelect.value = getRocev2SelectedClusterId();
      if (speedSelect) speedSelect.value = getRocev2LinkSpeedGbps();
      if (kminInput) kminInput.value = getRocev2EcnKminKb();
      if (kmaxInput) kmaxInput.value = getRocev2EcnKmaxKb();
      updateUi();
      if (options.onToast) {
        options.onToast('RoCEv2 parameters reset to factory baseline.');
      }
    });
  }

  if (copyReportBtn) {
    copyReportBtn.addEventListener('click', () => {
      const metrics = calculateRocev2Metrics(state);
      const report = generateRocev2Report(metrics);
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(report).then(() => {
          if (options.onToast) options.onToast('RoCEv2 audit report copied to clipboard.');
        }).catch(() => {
          prompt('Copy RoCEv2 Audit Report:', report);
        });
      } else {
        prompt('Copy RoCEv2 Audit Report:', report);
      }
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      const metrics = calculateRocev2Metrics(state);
      exportRocev2Json(metrics);
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      const metrics = calculateRocev2Metrics(state);
      exportRocev2Csv(metrics);
    });
  }

  // Initial render
  updateUi();
}
