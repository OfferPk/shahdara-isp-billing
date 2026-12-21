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
 * Carrier Segment Routing over IPv6 (SRv6 / RFC 8986 / RFC 8754) Network Programming Matrix
 * Segment Routing Header (SRH), End.DT4/DT6 Tenant VRF, Micro-SID (uSID) Compression & Path MTU Matrix
 * Area: agent1 (shahdara-dashboard) - KPIs, Charts, SID Graphs & SLA Telemetry
 */

export const SRV6_CONSTANTS = {
  DEFAULT_POLICY_ID: 'shahdara-core-srv6-l3vpn',
  DEFAULT_PAYLOAD_BYTES: 1420,
  DEFAULT_INTERFACE_MTU: 1500,
  DEFAULT_USID_MODE: false,

  HEADER_SIZES: {
    IPV6_BASE_BYTES: 40,
    SRH_BASE_BYTES: 8,
    CLASSIC_SID_BYTES: 16, // 128-bit SID
    USID_BLOCK_BYTES: 16   // 128-bit Carrier Carrier holding up to 6 micro-SIDs
  },

  BEHAVIORS: {
    END: 'End (Endpoint - Decrement SL, Update IPv6 DA)',
    END_X: 'End.X (Endpoint with Cross-Connect to L3 Adjacency)',
    END_T: 'End.T (Endpoint with Specific Route Table Lookup)',
    END_DT4: 'End.DT4 (Endpoint Decapsulation & IPv4 VRF Lookup)',
    END_DT6: 'End.DT6 (Endpoint Decapsulation & IPv6 VRF Lookup)',
    END_DT46: 'End.DT46 (Endpoint Decapsulation & Dual-Stack VRF Lookup)',
    END_DX2: 'End.DX2 (Endpoint Decapsulation & Layer-2 VPWS Cross-Connect)',
    END_B6_ENCAPS: 'End.B6.Encaps (Binding SID to SRv6 Policy Encap)'
  },

  STATUS: {
    OPTIMAL: 'Optimal (No Fragmentation, Within MTU Budget)',
    ELEVATED_MTU: 'Elevated MTU Overhead (Approaching MTU Threshold)',
    FRAGMENTATION_RISK: 'Fragmentation Risk (Payload + SRv6 Exceeds Link MTU)',
    POLICY_DEVIATION: 'Policy Deviation (SL Mismatch or Invalid Hop)'
  }
};

export const SHAHDARA_SRV6_POLICIES = [
  {
    id: 'shahdara-core-srv6-l3vpn',
    name: 'Shahdara Core L3VPN (Baradari Central DC to Begum Kot Metro Ring)',
    type: 'L3VPN / End.DT4',
    primaryArea: 'Baradari',
    targetArea: 'Begum Kot',
    ingressPe: 'PE-01-Baradari-Core',
    transitNodes: ['P-01-TownHall-Transit', 'P-02-JiaMusa-Agg'],
    egressPe: 'PE-02-BegumKot-Edge',
    segmentList: [
      { sid: '2001:db8:1001:1::1', behavior: 'End', node: 'P-01-TownHall-Transit', desc: 'Core transit hop via Town Hall' },
      { sid: '2001:db8:1001:2::1', behavior: 'End.X', node: 'P-02-JiaMusa-Agg', desc: 'Cross-connect to 10G link TenGigE0/1/0' },
      { sid: '2001:db8:1001:3:100::4', behavior: 'End.DT4', node: 'PE-02-BegumKot-Edge', desc: 'Decap and lookup in VRF-Enterprise-Corp' }
    ],
    interfaceMtu: 1500,
    baselinePayload: 1420,
    activeSegmentsLeft: 2,
    bandwidthGbps: 10,
    monthlyRevenuePkr: 2450000,
    subscribersCount: 420
  },
  {
    id: 'jia-musa-dual-stack-broadband',
    name: 'Jia Musa High-Capacity Dual-Stack Broadband SRv6 Ingress',
    type: 'Broadband Dual-Stack / End.DT46',
    primaryArea: 'Jia Musa',
    targetArea: 'Ravi Siphon',
    ingressPe: 'PE-03-JiaMusa-BNG',
    transitNodes: ['P-03-RaviLink-Transit'],
    egressPe: 'PE-04-RaviSiphon-Edge',
    segmentList: [
      { sid: '2001:db8:1002:1::1', behavior: 'End', node: 'P-03-RaviLink-Transit', desc: 'Core transit over Ravi Siphon span' },
      { sid: '2001:db8:1002:2:200::46', behavior: 'End.DT46', node: 'PE-04-RaviSiphon-Edge', desc: 'Decap and lookup in dual-stack VRF-Broadband' }
    ],
    interfaceMtu: 1500,
    baselinePayload: 1420,
    activeSegmentsLeft: 1,
    bandwidthGbps: 40,
    monthlyRevenuePkr: 1890000,
    subscribersCount: 860
  },
  {
    id: 'nayatel-transit-te-strict',
    name: 'Nayatel Upstream IP Transit Strict Low-Latency TE Path',
    type: 'Traffic Engineering / End.X',
    primaryArea: 'Begum Kot',
    targetArea: 'Shahdara Town',
    ingressPe: 'PE-02-BegumKot-Edge',
    transitNodes: ['P-01-TownHall-Transit', 'P-04-SiphonBypass'],
    egressPe: 'PE-05-Nayatel-BorderGW',
    segmentList: [
      { sid: '2001:db8:1003:1::1', behavior: 'End.X', node: 'P-01-TownHall-Transit', desc: 'Low-latency optical path (<1.2ms latency SLA)' },
      { sid: '2001:db8:1003:2::1', behavior: 'End.X', node: 'P-04-SiphonBypass', desc: 'Bypass zero-jitter metro ring link' },
      { sid: '2001:db8:1003:3:300::1', behavior: 'End.T', node: 'PE-05-Nayatel-BorderGW', desc: 'Lookup in Global BGP Routing Information Base' }
    ],
    interfaceMtu: 1500,
    baselinePayload: 1380,
    activeSegmentsLeft: 2,
    bandwidthGbps: 20,
    monthlyRevenuePkr: 3100000,
    subscribersCount: 510
  },
  {
    id: 'medical-plaza-teleradiology-dx2',
    name: 'Shahdara Medical Plaza 10G Tele-Radiology VPWS over SRv6',
    type: 'L2VPN VPWS / End.DX2',
    primaryArea: 'Baradari',
    targetArea: 'Vandala Road',
    ingressPe: 'PE-01-Baradari-Core',
    transitNodes: ['P-02-JiaMusa-Agg'],
    egressPe: 'PE-06-VandalaClinic-Edge',
    segmentList: [
      { sid: '2001:db8:1004:1::1', behavior: 'End', node: 'P-02-JiaMusa-Agg', desc: 'Intermediate P-node transit' },
      { sid: '2001:db8:1004:2:400::2', behavior: 'End.DX2', node: 'PE-06-VandalaClinic-Edge', desc: 'L2 decap to GigabitEthernet0/0/3 PACS imaging port' }
    ],
    interfaceMtu: 1500,
    baselinePayload: 1400,
    activeSegmentsLeft: 1,
    bandwidthGbps: 10,
    monthlyRevenuePkr: 1650000,
    subscribersCount: 290
  },
  {
    id: 'vandala-wholesale-backhaul-jumbo',
    name: 'Vandala Road Wholesale Carrier Backhaul 9000-MTU Jumbo SRv6',
    type: 'Carrier Wholesale / End.DT4',
    primaryArea: 'Vandala Road',
    targetArea: 'Baradari',
    ingressPe: 'PE-06-VandalaClinic-Edge',
    transitNodes: ['P-01-TownHall-Transit', 'P-02-JiaMusa-Agg'],
    egressPe: 'PE-01-Baradari-Core',
    segmentList: [
      { sid: '2001:db8:1005:1::1', behavior: 'End', node: 'P-01-TownHall-Transit', desc: 'Transit node via Town Hall core' },
      { sid: '2001:db8:1005:2::1', behavior: 'End.X', node: 'P-02-JiaMusa-Agg', desc: 'Cross-connect to high-speed trunk' },
      { sid: '2001:db8:1005:3:500::4', behavior: 'End.DT4', node: 'PE-01-Baradari-Core', desc: 'Decap and lookup in VRF-Wholesale-Agg' }
    ],
    interfaceMtu: 9000,
    baselinePayload: 8800,
    activeSegmentsLeft: 2,
    bandwidthGbps: 40,
    monthlyRevenuePkr: 4200000,
    subscribersCount: 640
  }
];

// In-memory simulation state
let selectedPolicyId = SRV6_CONSTANTS.DEFAULT_POLICY_ID;
let simulationPayloadBytes = SRV6_CONSTANTS.DEFAULT_PAYLOAD_BYTES;
let simulationInterfaceMtu = SRV6_CONSTANTS.DEFAULT_INTERFACE_MTU;
let simulationMicroSidMode = SRV6_CONSTANTS.DEFAULT_USID_MODE;
let simulationSegmentsLeft = 2;

export function getSrv6SelectedPolicyId() {
  return selectedPolicyId;
}

export function setSrv6SelectedPolicyId(id) {
  const canon = _canonId(SHAHDARA_SRV6_POLICIES, id);
  if (canon) {
    selectedPolicyId = canon;
    const policy = SHAHDARA_SRV6_POLICIES.find(p => p.id === canon);
    simulationPayloadBytes = policy.baselinePayload;
    simulationInterfaceMtu = policy.interfaceMtu;
    simulationSegmentsLeft = policy.activeSegmentsLeft;
  }
}

export function getSrv6PayloadBytes() {
  return simulationPayloadBytes;
}

export function setSrv6PayloadBytes(bytes) {
  const n = __strictNum(bytes);
  if (n !== null) simulationPayloadBytes = Math.max(64, Math.min(9000, Math.round(n)));
}

export function getSrv6InterfaceMtu() {
  return simulationInterfaceMtu;
}

export function setSrv6InterfaceMtu(mtu) {
  const n = __strictNum(mtu);
  if (n !== null) simulationInterfaceMtu = Math.max(1280, Math.min(9600, Math.round(n)));
}

export function getSrv6MicroSidMode() {
  return simulationMicroSidMode;
}

export function setSrv6MicroSidMode(enabled) {
  const f = __flag(enabled);
  if (f !== null) simulationMicroSidMode = f;
}

export function getSrv6SegmentsLeft() {
  return simulationSegmentsLeft;
}

export function setSrv6SegmentsLeft(sl) {
  const n = __strictNum(sl);
  if (n !== null) simulationSegmentsLeft = Math.max(0, Math.min(10, Math.round(n)));
}

export function resetSrv6SimState() {
  selectedPolicyId = SRV6_CONSTANTS.DEFAULT_POLICY_ID;
  const policy = SHAHDARA_SRV6_POLICIES.find(p => p.id === selectedPolicyId);
  simulationPayloadBytes = policy.baselinePayload;
  simulationInterfaceMtu = policy.interfaceMtu;
  simulationMicroSidMode = SRV6_CONSTANTS.DEFAULT_USID_MODE;
  simulationSegmentsLeft = policy.activeSegmentsLeft;
}

/**
 * Calculate SRv6 header overhead in bytes.
 * Classic: 40 (IPv6) + 8 (SRH Base) + (N * 16) SID list.
 * uSID: 40 (IPv6) + 8 (SRH Base) + 16 (1 carrier carrier block for up to 6 micro-SIDs).
 */
export function calculateSrv6HeaderOverhead(segmentsCount = 3, useMicroSid = false) {
  const countRaw = __strictNum(segmentsCount);
  const microFlag = __flag(useMicroSid);
  const invalid = countRaw === null || !Number.isInteger(countRaw) || countRaw < 1 || countRaw > 64 || microFlag === null;
  const count = invalid ? 0 : countRaw;
  useMicroSid = microFlag === true;
  const ipv6Base = SRV6_CONSTANTS.HEADER_SIZES.IPV6_BASE_BYTES;
  const srhBase = SRV6_CONSTANTS.HEADER_SIZES.SRH_BASE_BYTES;

  if (useMicroSid) {
    // Up to 6 micro-SIDs fit into single 128-bit block
    const carrierBlocks = Math.ceil(count / 6);
    const sidListBytes = carrierBlocks * SRV6_CONSTANTS.HEADER_SIZES.USID_BLOCK_BYTES;
    const totalOverhead = ipv6Base + srhBase + sidListBytes;
    return {
      ipv6Base,
      srhBase,
      sidListBytes,
      totalOverhead,
      mode: 'uSID (Micro-Segment Routing)',
      invalid
    };
  }

  const sidListBytes = count * SRV6_CONSTANTS.HEADER_SIZES.CLASSIC_SID_BYTES;
  const totalOverhead = ipv6Base + srhBase + sidListBytes;
  return {
    ipv6Base,
    srhBase,
    sidListBytes,
    totalOverhead,
    mode: 'Classic SRv6 (128-bit SIDs)',
    invalid
  };
}

/**
 * Calculate effective Path MTU (PMTU).
 */
export function calculateEffectivePathMtu(interfaceMtu = 1500, totalOverhead = 96) {
  const mtu = __strictNum(interfaceMtu);
  const oh = __strictNum(totalOverhead);
  if (mtu === null || oh === null || mtu <= 0 || mtu > 9600 || oh < 0 || oh > 1072) return null;
  return Math.max(0, mtu - oh);
}

/**
 * Calculate full SRv6 telemetry and forwarding dynamics.
 */
export function calculateSrv6Dynamics(policy, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  let invalid = false;
  let pol = null;
  const overlay = (known, src) => {
    const out = { ...(known || SHAHDARA_SRV6_POLICIES[0]) };
    if (src && typeof src === 'object') {
      for (const k of ['name','type','primaryArea','targetArea','ingressPe','egressPe','segmentList','interfaceMtu','baselinePayload','activeSegmentsLeft','bandwidthGbps','monthlyRevenuePkr','subscribersCount','transitNodes']) {
        if (Object.prototype.hasOwnProperty.call(src, k)) { const st = _getState(src, k); if (!st.ok) invalid = true; else out[k] = st.value; }
      }
    }
    if (known) out.id = known.id;
    return out;
  };
  if (policy !== undefined && policy !== null) {
    const canonId = _canonId(SHAHDARA_SRV6_POLICIES, _get(policy, 'id'));
    const known = canonId ? SHAHDARA_SRV6_POLICIES.find(x => x.id === canonId) : null;
    if (!known) invalid = true;
    if (!policy || typeof policy !== 'object') invalid = true;
    pol = overlay(known, policy && typeof policy === 'object' ? policy : null);
    if (!known && policy && typeof policy === 'object') { const pid = _get(policy, 'id'); if (typeof pid === 'string') pol.id = pid; }
  } else {
    const pidSt = _getState(opts, 'policyId');
    if (!pidSt.ok) invalid = true;
    if (pidSt.value !== undefined) {
      const canonId = _canonId(SHAHDARA_SRV6_POLICIES, pidSt.value);
      const found = canonId ? SHAHDARA_SRV6_POLICIES.find(x => x.id === canonId) : null;
      if (!found) invalid = true;
      pol = overlay(found, null);
    } else {
      pol = overlay(SHAHDARA_SRV6_POLICIES.find(x => x.id === selectedPolicyId) || SHAHDARA_SRV6_POLICIES[0], null);
    }
  }
  const optVal = (k, fb) => { const st = _getState(opts, k); if (!st.ok) { invalid = true; return fb; } return st.value !== undefined ? st.value : fb; };
  const payloadRaw = __strictNum(optVal('payloadBytes', simulationPayloadBytes));
  const mtuRaw = __strictNum(optVal('interfaceMtu', simulationInterfaceMtu));
  const microRawVal = optVal('useMicroSid', simulationMicroSidMode);
  const microKind = _flagKind(microRawVal);
  const microRaw = microKind === 'true' ? true : microKind === 'false' ? false : null;
  const segListRaw = _safe(() => pol.segmentList, null);
  const segListIn = Array.isArray(segListRaw) ? segListRaw.slice(0, 64) : [];
  if (!Array.isArray(segListRaw) || segListRaw.length > 64) invalid = true;
  const segList = segListIn.map(seg => {
    if (!seg || typeof seg !== 'object') { invalid = true; return { sid: '', behavior: '', node: '', desc: '' }; }
    const sidSt = _getState(seg, 'sid'), behSt = _getState(seg, 'behavior'), nodeSt = _getState(seg, 'node'), descSt = _getState(seg, 'desc');
    if (!sidSt.ok || !behSt.ok || !nodeSt.ok) invalid = true;
    const sid = typeof sidSt.value === 'string' ? _foldText(sidSt.value).trim() : '';
    const behavior = typeof behSt.value === 'string' ? _foldText(behSt.value).trim() : '';
    const node = typeof nodeSt.value === 'string' ? nodeSt.value : '';
    if (!sid || _isPlaceholder(sid) || !behavior || _isPlaceholder(behavior) || !node || _isPlaceholder(node)) invalid = true;
    return { sid, behavior, node, desc: descSt.ok && typeof descSt.value === 'string' ? descSt.value : '' };
  });
  pol.segmentList = segList;
  const seenSid = new Set();
  for (const seg of segList) { const k = _canonKey(seg.sid); if (k && seenSid.has(k)) invalid = true; if (k) seenSid.add(k); }
  const segmentsCount = segList.length;
  const slRaw = __strictNum(optVal('segmentsLeft', simulationSegmentsLeft));
  if (payloadRaw === null || payloadRaw < 64 || payloadRaw > 9000) invalid = true;
  if (mtuRaw === null || mtuRaw < 1280 || mtuRaw > 9600) invalid = true;
  if (microRaw === null) invalid = true;
  if (!segmentsCount) invalid = true;
  if (slRaw === null || !Number.isInteger(slRaw) || slRaw < 0 || slRaw > segmentsCount - 1) invalid = true;
  const payloadBytes = payloadRaw === null ? 0 : _clamp(Math.round(payloadRaw), 0, 9000);
  const interfaceMtu = mtuRaw === null ? 0 : _clamp(Math.round(mtuRaw), 0, 9600);
  const useMicroSid = microRaw === true;
  const segmentsLeft = slRaw === null ? 0 : _clamp(slRaw, 0, 64);
  const overhead = calculateSrv6HeaderOverhead(segmentsCount || 'invalid', useMicroSid);
  const classicOverhead = calculateSrv6HeaderOverhead(segmentsCount || 'invalid', false);
  if (overhead.invalid) invalid = true;
  const effectivePmtu = _clamp(calculateEffectivePathMtu(interfaceMtu, overhead.totalOverhead) ?? 0, 0, 9600);
  const totalPacketBytes = _clamp(payloadBytes + overhead.totalOverhead, 0, 10000);
  const headroomBytes = _clamp(interfaceMtu - totalPacketBytes, -9600, 9600);
  const overheadPercentage = interfaceMtu > 0 ? _clamp(Number(((overhead.totalOverhead / interfaceMtu) * 100).toFixed(2)), 0, 100) : 0;
  const compressionSavingsBytes = _clamp(Math.max(0, classicOverhead.totalOverhead - overhead.totalOverhead), 0, 1072);
  const compressionSavingsPercent = classicOverhead.totalOverhead > 0
    ? _clamp(Number(((compressionSavingsBytes / classicOverhead.totalOverhead) * 100).toFixed(1)), 0, 100) : 0;
  const activeSegment = !invalid && segList[segmentsLeft] ? segList[segmentsLeft] : null;
  const baseLatencyMs = typeof pol.type === 'string' && pol.type.includes('Traffic Engineering') ? 0.8 : 1.5;
  const processingLatencyUs = _clamp(Number(((segmentsCount * 0.15) + (useMicroSid ? 0.05 : 0)).toFixed(2)), 0, 1000);
  const estimatedLatencyMs = _clamp(Number((baseLatencyMs + (processingLatencyUs / 1000)).toFixed(3)), 0, 10000);
  let status = SRV6_CONSTANTS.STATUS.OPTIMAL;
  let statusClass = 'optimal';
  if (invalid) { status = SRV6_CONSTANTS.STATUS.POLICY_DEVIATION; statusClass = 'degraded'; }
  else if (totalPacketBytes > interfaceMtu) { status = SRV6_CONSTANTS.STATUS.FRAGMENTATION_RISK; statusClass = 'critical'; }
  else if (headroomBytes < 50) { status = SRV6_CONSTANTS.STATUS.ELEVATED_MTU; statusClass = 'degraded'; }
  return { policy: pol, payloadBytes, interfaceMtu, useMicroSid, segmentsCount, segmentsLeft, overhead, classicOverhead,
    effectivePmtu, totalPacketBytes, headroomBytes, overheadPercentage, compressionSavingsBytes, compressionSavingsPercent,
    activeSegment, processingLatencyUs, estimatedLatencyMs, status, statusClass, invalid };
}

/**
 * Calculate aggregate SRv6 network metrics across all Shahdara policies.
 */
export function calculateSrv6Metrics(state = {}, options = {}) {
  const policies = SHAHDARA_SRV6_POLICIES;
  const currentDynamics = calculateSrv6Dynamics(null, options);

  let totalBandwidthGbps = 0;
  let totalRevenuePkr = 0;
  let totalSubscribers = 0;
  let totalSegments = 0;

  policies.forEach(p => {
    totalBandwidthGbps += Math.max(0, __fin(p.bandwidthGbps));
    totalRevenuePkr += Math.max(0, __fin(p.monthlyRevenuePkr));
    totalSubscribers += Math.max(0, __fin(p.subscribersCount));
    totalSegments += (Array.isArray(p.segmentList) ? p.segmentList.length : 0);
  });

  const avgOverheadBytes = Math.round(
    policies.reduce((acc, p) => acc + calculateSrv6HeaderOverhead(Array.isArray(p.segmentList) ? p.segmentList.length : 1, false).totalOverhead, 0) / Math.max(1, policies.length)
  );

  return {
    totalPolicies: policies.length,
    totalBandwidthGbps,
    totalRevenuePkr,
    totalSubscribers,
    totalSegments,
    avgOverheadBytes,
    currentDynamics
  };
}

/**
 * Pure-vector SVG visualizer for SRv6 Packet Header Stack and Hop-by-Hop Node Segment Journey.
 */
function _srv6StatusCanon(v) {
  if (typeof v !== 'string') return SRV6_CONSTANTS.STATUS.POLICY_DEVIATION;
  const f = _foldText(v).trim().toLowerCase().replace(/[.!。]+$/, '');
  const entries = [['optimal', SRV6_CONSTANTS.STATUS.OPTIMAL], ['elevated', SRV6_CONSTANTS.STATUS.ELEVATED_MTU],
    ['fragmentation', SRV6_CONSTANTS.STATUS.FRAGMENTATION_RISK], ['policy deviation', SRV6_CONSTANTS.STATUS.POLICY_DEVIATION], ['deviation', SRV6_CONSTANTS.STATUS.POLICY_DEVIATION]];
  const exact = entries.find(([, val]) => f === val.toLowerCase());
  if (exact) return exact[1];
  const hits = [...new Set(entries.filter(([k]) => f === k || f.startsWith(k + ' ') || f.includes(' ' + k)).map(([, val]) => val))];
  return hits.length === 1 ? hits[0] : SRV6_CONSTANTS.STATUS.POLICY_DEVIATION;
}
export function renderSrv6DiagramSvg(dynamics, options = {}) {
  const dRaw = dynamics && typeof dynamics === 'object' && Object.keys(dynamics).length ? dynamics : calculateSrv6Dynamics();
  const polRaw0 = _safe(() => dRaw.policy, null);
  const polRaw = polRaw0 && typeof polRaw0 === 'object' ? polRaw0 : {};
  const segRaw = _get(polRaw, 'segmentList');
  const pol = { name: typeof _get(polRaw,'name') === 'string' && _get(polRaw,'name') && !_isPlaceholder(_get(polRaw,'name')) ? _get(polRaw,'name') : 'Unknown SRv6 policy',
    ingressPe: typeof _get(polRaw,'ingressPe') === 'string' ? _get(polRaw,'ingressPe') : 'PE-Unknown',
    egressPe: typeof _get(polRaw,'egressPe') === 'string' ? _get(polRaw,'egressPe') : 'PE-Unknown',
    type: typeof _get(polRaw,'type') === 'string' ? _get(polRaw,'type') : '',
    segmentList: Array.isArray(segRaw) ? segRaw.slice(0, 12) : [] };
  const ohRaw0 = _safe(() => dRaw.overhead, null);
  const ohRaw = ohRaw0 && typeof ohRaw0 === 'object' ? ohRaw0 : {};
  const actRaw = _safe(() => dRaw.activeSegment, null);
  const d = { policy: pol,
    overhead: { ipv6Base: _clampFin(_get(ohRaw,'ipv6Base'), 0, 1072), srhBase: _clampFin(_get(ohRaw,'srhBase'), 0, 1072),
      sidListBytes: _clampFin(_get(ohRaw,'sidListBytes'), 0, 1072), totalOverhead: _clampFin(_get(ohRaw,'totalOverhead'), 0, 1072) },
    totalPacketBytes: _clampFin(_get(dRaw,'totalPacketBytes'), 1, 10000, 1), interfaceMtu: _clampFin(_get(dRaw,'interfaceMtu'), 0, 9600),
    headroomBytes: _clampFin(_get(dRaw,'headroomBytes'), -9600, 9600), overheadPercentage: _clampFin(_get(dRaw,'overheadPercentage'), 0, 100),
    payloadBytes: _clampFin(_get(dRaw,'payloadBytes'), 0, 9000), segmentsCount: _clampFin(_get(dRaw,'segmentsCount'), 0, 64),
    segmentsLeft: _clampFin(_get(dRaw,'segmentsLeft'), 0, 64), effectivePmtu: _clampFin(_get(dRaw,'effectivePmtu'), 0, 9600),
    useMicroSid: _get(dRaw,'useMicroSid') === true, compressionSavingsPercent: _clampFin(_get(dRaw,'compressionSavingsPercent'), 0, 100),
    compressionSavingsBytes: _clampFin(_get(dRaw,'compressionSavingsBytes'), 0, 1072),
    status: _srv6StatusCanon(_get(dRaw,'status')),
    statusClass: ['optimal','critical','degraded'].includes(_get(dRaw,'statusClass')) ? _get(dRaw,'statusClass') : 'degraded',
    activeSegment: actRaw && typeof actRaw === 'object' ? { sid: typeof _get(actRaw,'sid') === 'string' ? _get(actRaw,'sid') : '', behavior: typeof _get(actRaw,'behavior') === 'string' ? _get(actRaw,'behavior') : '', node: typeof _get(actRaw,'node') === 'string' ? _get(actRaw,'node') : '' } : null };
  const opts = options && typeof options === 'object' ? options : {};
  const isDark = Boolean(opts.isDark);

  const bg = isDark ? '#0f172a' : '#ffffff';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const borderCol = isDark ? '#334155' : '#e2e8f0';

  // Layer colors
  const colIpv6 = '#3b82f6'; // Blue
  const colSrh = '#8b5cf6';  // Purple
  const colSid = '#10b981';  // Emerald
  const colPayload = '#f59e0b'; // Amber
  const colActive = '#ef4444'; // Red for active SID

  const width = 800;
  const height = 400;

  // Header stack dimensions
  const stackY = 60;
  const stackH = 46;
  const totalW = 720;
  const startX = 40;

  const ipv6W = Math.round((d.overhead.ipv6Base / d.totalPacketBytes) * totalW * 3.5);
  const srhW = Math.round((d.overhead.srhBase / d.totalPacketBytes) * totalW * 2.5);
  const sidListW = Math.round((d.overhead.sidListBytes / d.totalPacketBytes) * totalW * 3.0);
  const payloadW = Math.max(160, totalW - (ipv6W + srhW + sidListW));

  // Node chain layout
  const nodeY = 220;
  const nodes = [
    { name: pol.ingressPe, role: 'Ingress PE (T.Encaps)', sid: 'Encapsulation' },
    ...(pol.segmentList || []).map(s => ({ name: typeof _get(s,'node') === 'string' ? _get(s,'node') : 'Node-Unknown', role: typeof _get(s,'behavior') === 'string' ? _get(s,'behavior') : 'Unknown', sid: typeof _get(s,'sid') === 'string' ? _get(s,'sid') : '' })),
    { name: pol.egressPe, role: 'Egress PE (' + pol.type.split('/')[1]?.trim() + ')', sid: 'Decapsulation' }
  ];

  const nodeCount = nodes.length;
  const nodeSpacing = (width - 120) / Math.max(1, nodeCount - 1);

  let nodesMarkup = '';
  nodes.forEach((n, idx) => {
    const nx = 60 + (idx * nodeSpacing);
    const isEgress = idx === nodeCount - 1;
    const isIngress = idx === 0;
    const isCurrentActive = (d.activeSegment && n.node === d.activeSegment.node);

    const nodeFill = isCurrentActive ? colActive : (isIngress ? colIpv6 : (isEgress ? colSid : '#6366f1'));

    nodesMarkup += `
      <g class="srv6-node" transform="translate(${nx}, ${nodeY})">
        <!-- Connecting Line -->
        ${idx < nodeCount - 1 ? `<line x1="0" y1="0" x2="${nodeSpacing}" y2="0" stroke="${borderCol}" stroke-width="3" stroke-dasharray="4,4"/>` : ''}
        <!-- Node Circle -->
        <circle cx="0" cy="0" r="${isCurrentActive ? 22 : 18}" fill="${nodeFill}" stroke="${textMain}" stroke-width="2.5" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.15))"/>
        <!-- Node Icon / Label -->
        <text x="0" y="5" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">N${idx + 1}</text>
        <!-- Node Details -->
        <text x="0" y="32" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${textMain}" text-anchor="middle">${__esc(String(n.name || '').split('-')[0] + '-' + (String(n.name || '').split('-')[1] || ''))}</text>
        <text x="0" y="46" font-family="system-ui, sans-serif" font-size="9" fill="${textMuted}" text-anchor="middle">${__esc(n.role)}</text>
        ${isCurrentActive ? `<polygon points="0,-28 -7,-38 7,-38" fill="${colActive}"/><text x="0" y="-42" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="${colActive}" text-anchor="middle">ACTIVE SL: ${__esc(d.segmentsLeft)}</text>` : ''}
      </g>
    `;
  });

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="srv6-svg" style="background:${bg}; border-radius:12px; width:100%; height:auto;">
      <defs>
        <linearGradient id="srv6HeaderGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.8"/>
          <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.8"/>
        </linearGradient>
      </defs>

      <!-- Title & Status Ribbon -->
      <text x="40" y="34" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="${textMain}" textLength="380" lengthAdjust="spacingAndGlyphs">${__esc(pol.name)}</text>
      <rect x="${width - 240}" y="18" width="200" height="24" rx="12" fill="${d.statusClass === 'optimal' ? '#10b98120' : (d.statusClass === 'critical' ? '#ef444420' : '#f59e0b20')}"/>
      <circle cx="${width - 226}" cy="30" r="5" fill="${d.statusClass === 'optimal' ? '#10b981' : (d.statusClass === 'critical' ? '#ef4444' : '#f59e0b')}"/>
      <text x="${width - 214}" y="34" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${d.statusClass === 'optimal' ? '#10b981' : (d.statusClass === 'critical' ? '#ef4444' : '#f59e0b')}">${__esc(d.status.split('(')[0].trim())}</text>

      <!-- Packet Header Layout (RFC 8754 Encapsulation) -->
      <g transform="translate(${startX}, ${stackY})">
        <!-- Outer IPv6 Header -->
        <rect x="0" y="0" width="${ipv6W}" height="${stackH}" rx="6" fill="${colIpv6}" opacity="0.9"/>
        <text x="${ipv6W / 2}" y="20" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">IPv6 Outer</text>
        <text x="${ipv6W / 2}" y="34" font-family="system-ui, sans-serif" font-size="9" fill="#ffffff" opacity="0.85" text-anchor="middle">${d.overhead.ipv6Base} B</text>

        <!-- SRH Base Header -->
        <rect x="${ipv6W + 4}" y="0" width="${srhW}" height="${stackH}" rx="6" fill="${colSrh}" opacity="0.9"/>
        <text x="${ipv6W + 4 + (srhW / 2)}" y="20" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">SRH Base</text>
        <text x="${ipv6W + 4 + (srhW / 2)}" y="34" font-family="system-ui, sans-serif" font-size="9" fill="#ffffff" opacity="0.85" text-anchor="middle">${d.overhead.srhBase} B</text>

        <!-- Segment List (SID List) -->
        <rect x="${ipv6W + srhW + 8}" y="0" width="${sidListW}" height="${stackH}" rx="6" fill="${colSid}" opacity="0.9"/>
        <text x="${ipv6W + srhW + 8 + (sidListW / 2)}" y="20" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">SID List [0..${d.segmentsCount - 1}]</text>
        <text x="${ipv6W + srhW + 8 + (sidListW / 2)}" y="34" font-family="system-ui, sans-serif" font-size="9" fill="#ffffff" opacity="0.85" text-anchor="middle">${d.overhead.sidListBytes} B (${d.useMicroSid ? 'uSID' : 'Classic'})</text>

        <!-- Inner Payload -->
        <rect x="${ipv6W + srhW + sidListW + 12}" y="0" width="${payloadW}" height="${stackH}" rx="6" fill="${colPayload}" opacity="0.9"/>
        <text x="${ipv6W + srhW + sidListW + 12 + (payloadW / 2)}" y="20" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">L3 / L2 Customer Payload</text>
        <text x="${ipv6W + srhW + sidListW + 12 + (payloadW / 2)}" y="34" font-family="system-ui, sans-serif" font-size="9" fill="#ffffff" opacity="0.85" text-anchor="middle">${d.payloadBytes} B</text>
      </g>

      <!-- Total Size vs MTU Label -->
      <g transform="translate(40, 130)">
        <text x="0" y="0" font-family="system-ui, sans-serif" font-size="11" fill="${textMuted}">Wire Packet: <tspan font-weight="700" fill="${textMain}">${d.totalPacketBytes} B</tspan> | Interface MTU: <tspan font-weight="700" fill="${textMain}">${d.interfaceMtu} B</tspan> | Headroom: <tspan font-weight="700" fill="${d.headroomBytes >= 0 ? '#10b981' : '#ef4444'}">${d.headroomBytes} B</tspan></text>
        <text x="${width - 80}" y="0" font-family="system-ui, sans-serif" font-size="11" fill="${textMuted}" text-anchor="end">SRv6 Overhead: <tspan font-weight="700" fill="${colSrh}">${d.overhead.totalOverhead} B (${d.overheadPercentage}%)</tspan></text>
      </g>

      <!-- Section Divider -->
      <line x1="40" y1="150" x2="${width - 40}" y2="150" stroke="${borderCol}" stroke-width="1"/>

      <!-- Node Chain Segment Routing Journey -->
      ${nodesMarkup}

      <!-- Bottom Telemetry HUD Ribbon -->
      <g transform="translate(40, 320)">
        <rect x="0" y="0" width="${width - 80}" height="64" rx="8" fill="${isDark ? '#1e293b' : '#f8fafc'}" stroke="${borderCol}" stroke-width="1"/>

        <!-- Cell 1: Active SID -->
        <text x="20" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">ACTIVE SID POINTER</text>
        <text x="20" y="44" font-family="monospace" font-size="11" font-weight="700" fill="${colActive}">${__esc(d.activeSegment ? d.activeSegment.sid : 'Decapsulated')}</text>

        <!-- Cell 2: Behavior -->
        <text x="260" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">NETWORK BEHAVIOR</text>
        <text x="260" y="44" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${colSid}">${__esc(d.activeSegment ? d.activeSegment.behavior : 'Egress Termination')}</text>

        <!-- Cell 3: Effective PMTU -->
        <text x="460" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">EFFECTIVE PMTU</text>
        <text x="460" y="44" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${textMain}">${d.effectivePmtu} Bytes</text>

        <!-- Cell 4: Micro-SID Savings -->
        <text x="600" y="24" font-family="system-ui, sans-serif" font-size="9.5" fill="${textMuted}">uSID SAVINGS</text>
        <text x="600" y="44" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${d.useMicroSid ? '#10b981' : textMuted}">${d.useMicroSid ? '+' + d.compressionSavingsPercent + '% (' + d.compressionSavingsBytes + 'B)' : 'Disabled'}</text>
      </g>
    </svg>
  `;
}

/**
 * Generate formatted ASCII audit report for SRv6 policy telemetry.
 */
export function generateSrv6Report(dynamics, options = {}) {
  const d0 = dynamics && typeof dynamics === 'object' && _safe(() => dynamics.policy, null) ? dynamics : calculateSrv6Dynamics();
  const pol0 = _safe(() => d0.policy, null);
  const pol = pol0 && typeof pol0 === 'object' ? pol0 : {};
  const oh0 = _safe(() => d0.overhead, null);
  const oh = oh0 && typeof oh0 === 'object' ? oh0 : {};
  const textOr = (o, k, fb) => { const v = _get(o, k); return typeof v === 'string' && v && !_isPlaceholder(v) ? v : fb; };
  const segRaw = _get(pol, 'segmentList');
  const segList = Array.isArray(segRaw) ? segRaw.slice(0, 64) : [];
  const act0 = _safe(() => d0.activeSegment, null);
  const actSid = act0 && typeof _get(act0, 'sid') === 'string' ? _foldText(_get(act0, 'sid')).trim() : null;
  const lines = [
    '================================================================================',
    '       SHAHDARA METRO CARRIER NETWORK - SRv6 RFC 8986/8754 AUDIT REPORT        ',
    '================================================================================',
    `Date & Time        : ${new Date().toISOString()}`,
    `Policy Identifier  : ${textOr(pol, 'id', 'unknown')}`,
    `Policy Name        : ${textOr(pol, 'name', 'Unknown')}`,
    `Service Type       : ${textOr(pol, 'type', 'Unknown')}`,
    `Carrier Path       : ${textOr(pol, 'primaryArea', 'Unknown')} -> ${textOr(pol, 'targetArea', 'Unknown')}`,
    `Ingress / Egress   : ${textOr(pol, 'ingressPe', 'Unknown')} -> ${textOr(pol, 'egressPe', 'Unknown')}`,
    `Monthly Recurring  : ${formatPKR(_clampFin(_get(pol, 'monthlyRevenuePkr'), 0, 100000000))}`,
    '--------------------------------------------------------------------------------',
    'PACKET ENCAPSULATION & MTU HEADROOM TELEMETRY:',
    `  Payload Size           : ${_clampFin(_get(d0,'payloadBytes'), 0, 9000)} Bytes`,
    `  IPv6 Outer Base Header : ${_clampFin(_get(oh,'ipv6Base'), 0, 1072)} Bytes`,
    `  SRH Base Header        : ${_clampFin(_get(oh,'srhBase'), 0, 1072)} Bytes`,
    `  Segment List Overhead  : ${_clampFin(_get(oh,'sidListBytes'), 0, 1072)} Bytes (${_clampFin(_get(d0,'segmentsCount'), 0, 64)} SIDs, ${textOr(oh, 'mode', 'Unknown')})`,
    `  Total SRv6 Overhead    : ${_clampFin(_get(oh,'totalOverhead'), 0, 1072)} Bytes (${_clampFin(_get(d0,'overheadPercentage'), 0, 100)}% of interface MTU)`,
    `  Total On-the-Wire Pkt  : ${_clampFin(_get(d0,'totalPacketBytes'), 0, 10000)} Bytes`,
    `  Interface MTU          : ${_clampFin(_get(d0,'interfaceMtu'), 0, 9600)} Bytes`,
    `  Headroom Available     : ${_clampFin(_get(d0,'headroomBytes'), -9600, 9600)} Bytes`,
    `  Effective Path MTU     : ${_clampFin(_get(d0,'effectivePmtu'), 0, 9600)} Bytes`,
    `  Micro-SID Compression  : ${_get(d0,'useMicroSid') === true ? 'Active (Saved ' + _clampFin(_get(d0,'compressionSavingsBytes'), 0, 1072) + ' Bytes / ' + _clampFin(_get(d0,'compressionSavingsPercent'), 0, 100) + '%)' : 'Disabled (Classic 128-bit SIDs)'}`,
    `  Forwarding Health      : ${_srv6StatusCanon(_get(d0,'status'))}`,
    '--------------------------------------------------------------------------------',
    'PROGRAMMED SEGMENT LIST (SRH ORDER):',
    ...segList.map((seg, idx) => {
      const sid = typeof _get(seg,'sid') === 'string' && !_isPlaceholder(_get(seg,'sid')) ? _foldText(_get(seg,'sid')).trim() : 'unknown';
      const isCurrent = actSid && sid === actSid;
      return `  [SID ${idx}] ${sid} | ${String(typeof _get(seg,'behavior') === 'string' ? _get(seg,'behavior') : 'Unknown').padEnd(12)} | Node: ${textOr(seg, 'node', 'Unknown')} ${isCurrent ? '<-- [ACTIVE]' : ''}\n         Desc: ${typeof _get(seg,'desc') === 'string' ? _get(seg,'desc') : ''}`;
    }),
    '--------------------------------------------------------------------------------',
    `Processing Latency : ~${_clampFin(_get(d0,'processingLatencyUs'), 0, 1000)} us (Total path estimate: ~${_clampFin(_get(d0,'estimatedLatencyMs'), 0, 10000)} ms)`,
    'Compliant with IETF RFC 8754 (IPv6 SRH) and RFC 8986 (SRv6 Network Programming).',
    '================================================================================'
  ];
  return lines.join('\n');
}

/**
 * Export SRv6 telemetry snapshot to JSON string.
 */
export function exportSrv6Json(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && _safe(() => dynamics.policy, null) ? dynamics : calculateSrv6Dynamics();
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    standard: 'IETF RFC 8986 / RFC 8754',
    policy: _safeClone(_safe(() => d.policy, null)),
    overhead: _safeClone(_safe(() => d.overhead, null)),
    telemetry: {
      payloadBytes: _clampFin(_get(d,'payloadBytes'), 0, 9000),
      interfaceMtu: _clampFin(_get(d,'interfaceMtu'), 0, 9600),
      totalPacketBytes: _clampFin(_get(d,'totalPacketBytes'), 0, 10000),
      headroomBytes: _clampFin(_get(d,'headroomBytes'), -9600, 9600),
      effectivePmtu: _clampFin(_get(d,'effectivePmtu'), 0, 9600),
      overheadPercentage: _clampFin(_get(d,'overheadPercentage'), 0, 100),
      useMicroSid: _get(d,'useMicroSid') === true,
      compressionSavingsBytes: _clampFin(_get(d,'compressionSavingsBytes'), 0, 1072),
      compressionSavingsPercent: _clampFin(_get(d,'compressionSavingsPercent'), 0, 100),
      activeSegment: _safeClone(_safe(() => d.activeSegment, null)),
      estimatedLatencyMs: _clampFin(_get(d,'estimatedLatencyMs'), 0, 10000),
      status: _srv6StatusCanon(_get(d,'status'))
    }
  }, null, 2);
}

/**
 * Export SRv6 telemetry snapshot to CSV string.
 */
export function exportSrv6Csv(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && _safe(() => dynamics.policy, null) ? dynamics : calculateSrv6Dynamics();
  const pol0 = _safe(() => d.policy, null);
  const pol = pol0 && typeof pol0 === 'object' ? pol0 : {};
  const oh0 = _safe(() => d.overhead, null);
  const oh = oh0 && typeof oh0 === 'object' ? oh0 : {};
  const headers = ['PolicyId','PolicyName','ServiceType','PrimaryArea','TargetArea','IngressPe','EgressPe','PayloadBytes','InterfaceMtu','TotalPacketBytes','TotalOverheadBytes','EffectivePmtu','HeadroomBytes','MicroSidEnabled','SavingsPercent','Status','MonthlyRevenuePkr'];
  const row = [
    __csv(_get(pol,'id')), __csv(_get(pol,'name')), __csv(_get(pol,'type')), __csv(_get(pol,'primaryArea')), __csv(_get(pol,'targetArea')),
    __csv(_get(pol,'ingressPe')), __csv(_get(pol,'egressPe')),
    _clampFin(_get(d,'payloadBytes'), 0, 9000), _clampFin(_get(d,'interfaceMtu'), 0, 9600), _clampFin(_get(d,'totalPacketBytes'), 0, 10000),
    _clampFin(_get(oh,'totalOverhead'), 0, 1072), _clampFin(_get(d,'effectivePmtu'), 0, 9600), _clampFin(_get(d,'headroomBytes'), -9600, 9600),
    _get(d,'useMicroSid') === true ? 'true' : 'false', _clampFin(_get(d,'compressionSavingsPercent'), 0, 100),
    __csv(_srv6StatusCanon(_get(d,'status'))), _clampFin(_get(pol,'monthlyRevenuePkr'), 0, 100000000)
  ];
  return headers.join(',') + '\n' + row.join(',');
}

/**
 * Modal and dashboard card UI controller for SRv6 Network Programming Matrix.
 */
export function setupSrv6Modal(state = {}, options = {}) {
  const doc = options.document || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;

  const modal = doc.getElementById('dashboardSrv6Modal');
  const openBtn = doc.getElementById('dashboardOpenSrv6ModalBtn');
  const closeBtn = doc.getElementById('dashboardSrv6ModalCloseBtn');

  const cardChart = doc.getElementById('dashboardSrv6Chart');
  const modalDiagram = doc.getElementById('srv6ModalDiagramContainer');

  const policySelect = doc.getElementById('srv6PolicySelect');
  const payloadSlider = doc.getElementById('srv6PayloadSlider');
  const payloadLabel = doc.getElementById('srv6PayloadLabel');
  const mtuSlider = doc.getElementById('srv6MtuSlider');
  const mtuLabel = doc.getElementById('srv6MtuLabel');
  const uSidToggle = doc.getElementById('srv6MicroSidToggle');
  const resetBtn = doc.getElementById('srv6ResetBtn');

  // Stats in modal
  const statStatus = doc.getElementById('srv6StatStatus');
  const statOverhead = doc.getElementById('srv6StatOverhead');
  const statPmtu = doc.getElementById('srv6StatPmtu');
  const statHeadroom = doc.getElementById('srv6StatHeadroom');
  const statSavings = doc.getElementById('srv6StatSavings');
  const statLatency = doc.getElementById('srv6StatLatency');

  // Action buttons
  const filterAreaBtn = doc.getElementById('srv6FilterAreaBtn');
  const exportJsonBtn = doc.getElementById('srv6ExportJsonBtn');
  const exportCsvBtn = doc.getElementById('srv6ExportCsvBtn');
  const copyReportBtn = doc.getElementById('srv6CopyReportBtn');

  function renderView() {
    const isDark = doc.documentElement && doc.documentElement.getAttribute('data-theme') === 'dark';
    const dyn = calculateSrv6Dynamics();

    // Render SVG into card
    if (cardChart) {
      cardChart.innerHTML = renderSrv6DiagramSvg(dyn, { isDark });
    }

    // Render SVG into modal
    if (modalDiagram) {
      modalDiagram.innerHTML = renderSrv6DiagramSvg(dyn, { isDark });
    }

    // Update modal stat HUD
    if (statStatus) {
      statStatus.textContent = dyn.status.split('(')[0].trim();
      statStatus.className = 'srv6-stat-val ' + dyn.statusClass;
    }
    if (statOverhead) {
      statOverhead.textContent = `${dyn.overhead.totalOverhead} B (${dyn.overheadPercentage}%)`;
    }
    if (statPmtu) {
      statPmtu.textContent = `${dyn.effectivePmtu} B`;
    }
    if (statHeadroom) {
      statHeadroom.textContent = `${dyn.headroomBytes} B`;
      statHeadroom.style.color = dyn.headroomBytes >= 0 ? 'var(--color-success, #10b981)' : 'var(--color-danger, #ef4444)';
    }
    if (statSavings) {
      statSavings.textContent = dyn.useMicroSid ? `+${dyn.compressionSavingsPercent}% (${dyn.compressionSavingsBytes}B)` : 'Disabled';
    }
    if (statLatency) {
      statLatency.textContent = `~${dyn.estimatedLatencyMs} ms`;
    }

    // Labels
    if (payloadLabel && payloadSlider) {
      payloadLabel.textContent = `${payloadSlider.value} Bytes`;
    }
    if (mtuLabel && mtuSlider) {
      mtuLabel.textContent = `${mtuSlider.value} Bytes`;
    }
  }

  // Event handlers (duplicate setup must not double-wire)
  const wire = (el, ev, fn) => { if (!el || typeof el.addEventListener !== 'function') return; const k = '__srv6Wired_' + ev; if (el[k]) return; el[k] = true; el.addEventListener(ev, fn); };
  if (policySelect) {
    wire(policySelect, 'change', () => {
      setSrv6SelectedPolicyId(policySelect.value);
      if (payloadSlider) payloadSlider.value = getSrv6PayloadBytes();
      if (mtuSlider) mtuSlider.value = getSrv6InterfaceMtu();
      renderView();
    });
  }

  if (payloadSlider) {
    wire(payloadSlider, 'input', () => {
      setSrv6PayloadBytes(payloadSlider.value);
      renderView();
    });
  }

  if (mtuSlider) {
    wire(mtuSlider, 'input', () => {
      setSrv6InterfaceMtu(mtuSlider.value);
      renderView();
    });
  }

  if (uSidToggle) {
    wire(uSidToggle, 'change', () => {
      setSrv6MicroSidMode(uSidToggle.checked);
      renderView();
    });
  }

  if (resetBtn) {
    wire(resetBtn, 'click', () => {
      resetSrv6SimState();
      if (policySelect) policySelect.value = getSrv6SelectedPolicyId();
      if (payloadSlider) payloadSlider.value = getSrv6PayloadBytes();
      if (mtuSlider) mtuSlider.value = getSrv6InterfaceMtu();
      if (uSidToggle) uSidToggle.checked = getSrv6MicroSidMode();
      renderView();
      if (typeof options.onToast === 'function') {
        options.onToast('SRv6 policy parameters reset to baseline');
      }
    });
  }

  if (filterAreaBtn) {
    wire(filterAreaBtn, 'click', () => {
      const dyn = calculateSrv6Dynamics();
      if (typeof options.onFilterArea === 'function') {
        options.onFilterArea(dyn.policy.primaryArea);
      }
      if (modal && typeof modal.close === 'function') {
        modal.close();
      }
    });
  }

  if (exportJsonBtn) {
    wire(exportJsonBtn, 'click', () => {
      const jsonStr = exportSrv6Json();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(jsonStr);
      }
      if (typeof options.onToast === 'function') {
        options.onToast('SRv6 JSON telemetry copied to clipboard');
      }
    });
  }

  if (exportCsvBtn) {
    wire(exportCsvBtn, 'click', () => {
      const csvStr = exportSrv6Csv();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(csvStr);
      }
      if (typeof options.onToast === 'function') {
        options.onToast('SRv6 CSV telemetry copied to clipboard');
      }
    });
  }

  if (copyReportBtn) {
    wire(copyReportBtn, 'click', () => {
      const report = generateSrv6Report();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(report);
      }
      if (typeof options.onToast === 'function') {
        options.onToast('SRv6 RFC 8986 audit report copied to clipboard');
      }
    });
  }

  if (openBtn && modal) {
    wire(openBtn, 'click', () => {
      if (policySelect) policySelect.value = getSrv6SelectedPolicyId();
      if (payloadSlider) payloadSlider.value = getSrv6PayloadBytes();
      if (mtuSlider) mtuSlider.value = getSrv6InterfaceMtu();
      if (uSidToggle) uSidToggle.checked = getSrv6MicroSidMode();
      renderView();
      if (typeof modal.showModal === 'function') {
        modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    });
  }

  if (closeBtn && modal) {
    wire(closeBtn, 'click', () => {
      if (typeof modal.close === 'function') {
        modal.close();
      } else {
        modal.removeAttribute('open');
      }
    });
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
