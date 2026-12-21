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
 * Carrier BGP/MPLS IP VPN (L3VPN - RFC 4364 / RFC 4659 / RFC 4360)
 * Multi-VRF Routing, Route Distinguisher (RD) & Route Target (RT) Isolation Telemetry Matrix
 * Area: agent1 (shahdara-dashboard) - KPIs, Charts, Pure-Vector SVG Visualizer & SLA Telemetry
 */

export const L3VPN_CONSTANTS = {
  DEFAULT_VRF_ID: 'vrf-hbl-banking',
  WARNING_PREFIX_RATIO: 0.75, // 75% max-prefix threshold triggers telemetry warning
  CRITICAL_PREFIX_RATIO: 0.90, // 90% max-prefix threshold triggers alert

  PE_CE_PROTOCOLS: {
    EBGP: {
      code: 'EBGP',
      name: 'eBGP (External BGP)',
      port: 179,
      convergenceMs: 85,
      asOverrideSupported: true,
      description: 'Direct eBGP peering with AS-Override for multi-site branch routing'
    },
    OSPF: {
      code: 'OSPF',
      name: 'OSPF (RFC 4577)',
      port: 89,
      convergenceMs: 120,
      shamLinkSupported: true,
      description: 'IGP with Sham-Link over MPLS core to suppress unencrypted backdoor paths'
    },
    STATIC_BFD: {
      code: 'STATIC_BFD',
      name: 'Static / Micro-BFD',
      port: 3784,
      convergenceMs: 30,
      description: 'Deterministic static routes backed by microsecond hardware BFD tracking'
    }
  },

  STATUS: {
    OPTIMAL: 'Optimal (Strict VRF Isolation & Ample Prefix Headroom)',
    WARNING_CAPACITY: 'Warning: VRF Approaching Max-Prefix Threshold (≥ 75%)',
    CRITICAL_CAPACITY: 'Critical: High Prefix Utilization Alert (≥ 90%)',
    EXTRANET_SHARED: 'Active Extranet (Controlled Route Leaking via Shared RT)',
    LEAK_DETECTED: 'Security Alert: Unauthorized Cross-VRF Route Leakage'
  }
};

export const SHAHDARA_L3VPN_VRFS = [
  {
    id: 'vrf-hbl-banking',
    name: 'Habib Bank Limited (HBL) Financial Core & ATM Ring',
    primaryArea: 'Shahdara Town',
    rd: '65001:101',
    rdType: 'Type 0 (2-byte AS)',
    rtExport: ['target:65001:101'],
    rtImport: ['target:65001:101'],
    peCeProtocol: 'EBGP',
    customerAsn: 65101,
    asOverride: true,
    maxPrefixes: 500,
    activePrefixes: 142,
    transportLabel: 1001,
    vpnLabel: 20101,
    qosClass: 'EF (Expedited Forwarding - Core Ledger & ATMs)',
    monthlyRevenuePkr: 3850000,
    branchSitesCount: 14,
    bandwidthMbps: 1200
  },
  {
    id: 'vrf-punjab-cctv',
    name: 'Punjab Safe Cities Authority / Municipal CCTV Ring',
    primaryArea: 'Begum Kot',
    rd: '65001:102',
    rdType: 'Type 0 (2-byte AS)',
    rtExport: ['target:65001:102'],
    rtImport: ['target:65001:102', 'target:65001:999'],
    peCeProtocol: 'OSPF',
    ospfDomainId: '0.0.0.1',
    shamLinkConfigured: true,
    backdoorLinkCost: 200,
    shamLinkCost: 50,
    maxPrefixes: 1200,
    activePrefixes: 486,
    transportLabel: 1002,
    vpnLabel: 20102,
    qosClass: 'AF41 (Video Surveillance Feeds & Telemetry)',
    monthlyRevenuePkr: 6200000,
    branchSitesCount: 38,
    bandwidthMbps: 4800
  },
  {
    id: 'vrf-ravi-health',
    name: 'Ravi Teaching Hospital & Healthcare Telemedicine Network',
    primaryArea: 'Ravi Siphon',
    rd: '65001:103',
    rdType: 'Type 0 (2-byte AS)',
    rtExport: ['target:65001:103'],
    rtImport: ['target:65001:103'],
    peCeProtocol: 'STATIC_BFD',
    bfdMultiplier: 3,
    bfdIntervalMs: 50,
    maxPrefixes: 350,
    activePrefixes: 88,
    transportLabel: 1003,
    vpnLabel: 20103,
    qosClass: 'AF31 (Telemedicine Audio/Video & PACS Imaging)',
    monthlyRevenuePkr: 2400000,
    branchSitesCount: 8,
    bandwidthMbps: 850
  },
  {
    id: 'vrf-higher-edu',
    name: 'Government College & Shahdara Academic Campuses VPN',
    primaryArea: 'Vandala Road',
    rd: '65001:104',
    rdType: 'Type 0 (2-byte AS)',
    rtExport: ['target:65001:104'],
    rtImport: ['target:65001:104', 'target:65001:999'],
    peCeProtocol: 'EBGP',
    customerAsn: 65104,
    dualStackIpv6: true,
    maxPrefixes: 800,
    activePrefixes: 310,
    transportLabel: 1004,
    vpnLabel: 20104,
    qosClass: 'AF21 (Research Labs, Digital Library & LMS)',
    monthlyRevenuePkr: 2900000,
    branchSitesCount: 6,
    bandwidthMbps: 2400
  },
  {
    id: 'vrf-baradari-ind',
    name: 'Baradari Industrial Estate Textile Mills & Logistics Extranet',
    primaryArea: 'Baradari',
    rd: '65001:105',
    rdType: 'Type 0 (2-byte AS)',
    rtExport: ['target:65001:105'],
    rtImport: ['target:65001:105'],
    peCeProtocol: 'EBGP',
    customerAsn: 65105,
    maxPrefixes: 2500,
    activePrefixes: 1140,
    transportLabel: 1005,
    vpnLabel: 20105,
    qosClass: 'AF11 (ERP Systems, Logistics & SCADA Controls)',
    monthlyRevenuePkr: 7100000,
    branchSitesCount: 42,
    bandwidthMbps: 6500
  }
];

// Interactive state variables
let currentSelectedVrfId = L3VPN_CONSTANTS.DEFAULT_VRF_ID;
let currentPrefixInjectionOffset = 0; // Simulated injected routes (+ / -)
let currentSimulatedProtocol = null; // Override protocol if set
let currentSimulatedLeakTarget = null; // Test security isolation leak

export function getL3VpnSelectedVrfId() {
  return currentSelectedVrfId;
}

export function setL3VpnSelectedVrfId(id) {
  const canon = _canonId(SHAHDARA_L3VPN_VRFS, id);
  if (canon) currentSelectedVrfId = canon;
}

export function getL3VpnPrefixInjectionOffset() {
  return currentPrefixInjectionOffset;
}

export function setL3VpnPrefixInjectionOffset(offset) {
  const num = __strictNum(offset);
  if (num !== null) {
    currentPrefixInjectionOffset = Math.round(num);
  }
}

export function getL3VpnSimulatedProtocol() {
  return currentSimulatedProtocol;
}

export function setL3VpnSimulatedProtocol(proto) {
  if (proto === null) { currentSimulatedProtocol = null; return; }
  const canon = _canonEnum(L3VPN_CONSTANTS.PE_CE_PROTOCOLS, proto);
  if (canon) currentSimulatedProtocol = canon;
}

export function getL3VpnSimulatedLeakTarget() {
  return currentSimulatedLeakTarget;
}

export function setL3VpnSimulatedLeakTarget(targetRt) {
  if (targetRt === null) { currentSimulatedLeakTarget = null; return; }
  if (typeof targetRt !== 'string') return;
  const s = _canonKey(targetRt);
  currentSimulatedLeakTarget = s && !_isPlaceholder(targetRt) ? s : null;
}

export function resetL3VpnSimState() {
  currentSelectedVrfId = L3VPN_CONSTANTS.DEFAULT_VRF_ID;
  currentPrefixInjectionOffset = 0;
  currentSimulatedProtocol = null;
  currentSimulatedLeakTarget = null;
}

/**
 * Calculates VRF prefix capacity, headroom, and thresholds.
 */
export function calculateVrfPrefixCapacity(activePrefixes, maxPrefixes) {
  const activeRaw = __strictNum(activePrefixes);
  const maxRaw = __strictNum(maxPrefixes);
  const invalid = activeRaw === null || maxRaw === null || activeRaw < 0 || activeRaw > 1000000 || maxRaw < 1 || maxRaw > 1000000;
  const active = _clamp(Math.round(activeRaw ?? 0), 0, 1000000);
  const max = _clamp(Math.round(maxRaw ?? 1), 1, 1000000);
  const utilizationRatio = _clamp(Math.round((active / max) * 1000) / 1000, 0, 10);
  const utilizationPercent = _clamp(Math.round(utilizationRatio * 1000) / 10, 0, 1000);
  const headroom = Math.max(0, max - active);

  let statusLevel = 'nominal';
  if (invalid) {
    statusLevel = 'critical';
  } else if (utilizationRatio >= 1.0) {
    statusLevel = 'critical';
  } else if (utilizationRatio >= L3VPN_CONSTANTS.CRITICAL_PREFIX_RATIO) {
    statusLevel = 'critical';
  } else if (utilizationRatio >= L3VPN_CONSTANTS.WARNING_PREFIX_RATIO) {
    statusLevel = 'warning';
  }

  return {
    activePrefixes: active,
    maxPrefixes: max,
    headroom,
    utilizationRatio,
    utilizationPercent,
    statusLevel,
    invalid
  };
}

/**
 * Calculates MPLS 2-level encapsulation stack overhead.
 * Outer Transport Label (4B) + Inner VPN Label (4B) + Ethernet MAC (14B) + CRC (4B)
 */
export function calculateMplsLabelStack(transportLabel, vpnLabel, payloadBytes = 1500) {
  const tRaw = __strictNum(transportLabel);
  const vRaw = __strictNum(vpnLabel);
  const pRaw = __strictNum(payloadBytes);
  const labelOk = n => n !== null && Number.isInteger(n) && n >= 16 && n <= 1048575;
  const invalid = !labelOk(tRaw) || !labelOk(vRaw) || pRaw === null || pRaw <= 0 || pRaw > 9000;
  payloadBytes = invalid || pRaw === null ? 1500 : pRaw;
  const outerLabelBytes = 4;
  const innerLabelBytes = 4;
  const ethernetL2HeaderBytes = 14;
  const crcBytes = 4;
  const totalMplsOverheadBytes = outerLabelBytes + innerLabelBytes;
  const totalFrameBytes = payloadBytes + ethernetL2HeaderBytes + totalMplsOverheadBytes + crcBytes;
  const payloadEfficiencyPercent = Math.round((payloadBytes / totalFrameBytes) * 1000) / 10;

  return {
    transportLabel: labelOk(tRaw) ? tRaw : 1000,
    vpnLabel: labelOk(vRaw) ? vRaw : 20000,
    invalid,
    outerLabelBytes,
    innerLabelBytes,
    totalMplsOverheadBytes,
    totalFrameBytes,
    payloadEfficiencyPercent,
    requiredMtu: payloadBytes + totalMplsOverheadBytes
  };
}

/**
 * Validates OSPF Sham-Link configuration to guarantee MPLS core preference over backdoor links.
 * RFC 4577 Section 4.2.7: Sham-link cost must be strictly lower than backdoor link cost.
 */
export function calculateShamLinkMetrics(shamLinkCost, backdoorCost) {
  const sRaw = __strictNum(shamLinkCost);
  const bRaw = __strictNum(backdoorCost);
  const invalid = sRaw === null || bRaw === null || sRaw <= 0 || sRaw > 65535 || bRaw <= 0 || bRaw > 65535;
  const sCost = _clamp(Math.round(sRaw ?? 0), 0, 65535);
  const bCost = _clamp(Math.round(bRaw ?? 0), 0, 65535);
  const isOptimal = !invalid && sCost < bCost;
  const costMargin = bCost - sCost;

  return {
    shamLinkCost: sCost,
    backdoorCost: bCost,
    isOptimal,
    invalid,
    costMargin,
    recommendation: isOptimal 
      ? 'Sham-Link cost is properly calibrated; MPLS superbackbone is preferred.'
      : 'Misconfiguration: Backdoor link cost is lower or equal. Traffic may bypass MPLS encryption core.'
  };
}

/**
 * Evaluates Route Target isolation and detects cross-VRF route leak risks.
 */
export function evaluateRouteTargetIsolation(activeVrf, candidateVrf, simulatedLeakRt = null) {
  const impSt = _getState(activeVrf, 'rtImport');
  const expSt = _getState(candidateVrf, 'rtExport');
  const aOk = activeVrf && typeof activeVrf === 'object' && impSt.ok && Array.isArray(impSt.value);
  const cOk = candidateVrf && typeof candidateVrf === 'object' && expSt.ok && Array.isArray(expSt.value);
  const leakCanon = typeof simulatedLeakRt === 'string' ? _canonKey(simulatedLeakRt) : '';
  const leakOk = simulatedLeakRt === null || simulatedLeakRt === undefined || (typeof simulatedLeakRt === 'string' && leakCanon && !_isPlaceholder(simulatedLeakRt));
  const canonRtList = list => {
    const out = []; const seen = new Set(); let bad = false;
    for (const x of (Array.isArray(list) ? list.slice(0, 200) : [])) {
      if (typeof x !== 'string' || _isPlaceholder(x)) { bad = true; continue; }
      const k = _canonKey(x);
      if (!k) { bad = true; continue; }
      if (!seen.has(k)) { seen.add(k); out.push(k); }
    }
    return { out, bad };
  };
  const imp = canonRtList(aOk ? impSt.value : []);
  const exp = canonRtList(cOk ? expSt.value : []);
  const invalid = !aOk || !cOk || !leakOk || imp.bad || exp.bad || imp.out.length === 0 || exp.out.length === 0;
  const activeImports = new Set(imp.out);
  if (leakOk && leakCanon) activeImports.add(leakCanon);
  const intersectingCommunities = exp.out.filter(rt => activeImports.has(rt));
  const isIsolated = !invalid && intersectingCommunities.length === 0;
  return {
    sourceVrfId: typeof _get(candidateVrf, 'id') === 'string' ? _get(candidateVrf, 'id') : 'unknown',
    targetVrfId: typeof _get(activeVrf, 'id') === 'string' ? _get(activeVrf, 'id') : 'unknown',
    intersectingCommunities,
    isIsolated,
    isExtranetShared: !invalid && intersectingCommunities.includes('target:65001:999'),
    invalid
  };
}

/**
 * Computes complete L3VPN dynamics for the selected VRF and carrier-wide aggregations.
 */
export function calculateL3VpnDynamics(state = {}, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const vrfSt = _getState(opts, 'vrfId'), offSt = _getState(opts, 'prefixOffset'), protoSt = _getState(opts, 'protocol'), leakSt = _getState(opts, 'simulatedLeak');
  const optsBad = ![vrfSt, offSt, protoSt, leakSt].every(x => x.ok);
  const selectedRaw = vrfSt.value !== undefined ? vrfSt.value : currentSelectedVrfId;
  const selectedId = _canonId(SHAHDARA_L3VPN_VRFS, selectedRaw);
  const prefixOffsetRaw = offSt.value !== undefined ? __strictNum(offSt.value) : currentPrefixInjectionOffset;
  const protoRaw = protoSt.value !== undefined ? protoSt.value : currentSimulatedProtocol;
  const protoOverride = protoRaw === null || protoRaw === undefined ? null : (_canonEnum(L3VPN_CONSTANTS.PE_CE_PROTOCOLS, protoRaw) || protoRaw);
  const leakRaw = leakSt.value !== undefined ? leakSt.value : currentSimulatedLeakTarget;
  const leakTarget = typeof leakRaw === 'string' ? _canonKey(leakRaw) : leakRaw;
  const foundVrf = selectedId ? SHAHDARA_L3VPN_VRFS.find(v => v.id === selectedId) : null;
  const baseVrf = foundVrf || SHAHDARA_L3VPN_VRFS[0];
  const invalid = optsBad || !foundVrf || prefixOffsetRaw === null || Math.abs(prefixOffsetRaw) > 1000000
    || (protoOverride !== null && protoOverride !== undefined && !__own(L3VPN_CONSTANTS.PE_CE_PROTOCOLS, protoOverride))
    || (leakTarget !== null && leakTarget !== undefined && (typeof leakTarget !== 'string' || !leakTarget || _isPlaceholder(leakRaw)));
  const prefixOffset = prefixOffsetRaw === null ? 0 : _clamp(Math.round(prefixOffsetRaw), -1000000, 1000000);
  const effectiveActivePrefixes = _clamp(baseVrf.activePrefixes + prefixOffset, 0, 1000000);
  const prefixCap = calculateVrfPrefixCapacity(effectiveActivePrefixes, baseVrf.maxPrefixes);
  const effectiveProtoCode = protoOverride || baseVrf.peCeProtocol;
  const protoInfo = __own(L3VPN_CONSTANTS.PE_CE_PROTOCOLS, effectiveProtoCode) ? L3VPN_CONSTANTS.PE_CE_PROTOCOLS[effectiveProtoCode] : L3VPN_CONSTANTS.PE_CE_PROTOCOLS.EBGP;
  const labelStack = calculateMplsLabelStack(baseVrf.transportLabel, baseVrf.vpnLabel);
  let shamLink = null;
  if (baseVrf.shamLinkConfigured) {
    shamLink = calculateShamLinkMetrics(baseVrf.shamLinkCost, baseVrf.backdoorLinkCost);
  }
  // Cross-VRF isolation audit
  const isolationAudits = SHAHDARA_L3VPN_VRFS
    .filter(v => v.id !== baseVrf.id)
    .map(other => evaluateRouteTargetIsolation(baseVrf, other, leakTarget));

  const hasUnauthorizedLeak = isolationAudits.some(audit => !audit.isIsolated && !audit.isExtranetShared);
  const isExtranet = baseVrf.rtImport.includes('target:65001:999');

  let overallStatus = L3VPN_CONSTANTS.STATUS.OPTIMAL;
  let severity = 'nominal';

  if (invalid) {
    overallStatus = 'Security Alert: Invalid L3VPN telemetry (fail-side, never Optimal)';
    severity = 'critical';
  } else if (hasUnauthorizedLeak) {
    overallStatus = L3VPN_CONSTANTS.STATUS.LEAK_DETECTED;
    severity = 'critical';
  } else if (prefixCap.statusLevel === 'critical') {
    overallStatus = (prefixCap.utilizationRatio >= 1.0)
      ? 'Alert: Max-Prefix Ceiling Reached (Routes Dropped / Session Policed)'
      : L3VPN_CONSTANTS.STATUS.CRITICAL_CAPACITY;
    severity = 'critical';
  } else if (prefixCap.statusLevel === 'warning') {
    overallStatus = L3VPN_CONSTANTS.STATUS.WARNING_CAPACITY;
    severity = 'warning';
  } else if (isExtranet) {
    overallStatus = L3VPN_CONSTANTS.STATUS.EXTRANET_SHARED;
    severity = 'nominal';
  }

  // Carrier-wide aggregations
  const totalSubscribedSites = SHAHDARA_L3VPN_VRFS.reduce((sum, v) => sum + v.branchSitesCount, 0);
  const totalMonthlyRevenue = SHAHDARA_L3VPN_VRFS.reduce((sum, v) => sum + v.monthlyRevenuePkr, 0);
  const totalBandwidthMbps = SHAHDARA_L3VPN_VRFS.reduce((sum, v) => sum + v.bandwidthMbps, 0);
  const totalMaxPrefixCapacity = SHAHDARA_L3VPN_VRFS.reduce((sum, v) => sum + v.maxPrefixes, 0);
  const totalActivePrefixes = _clamp(SHAHDARA_L3VPN_VRFS.reduce((sum, v) => {
    return sum + (v.id === baseVrf.id ? effectiveActivePrefixes : v.activePrefixes);
  }, 0), 0, 2000000);

  return {
    selectedVrf: {
      ...baseVrf,
      effectiveActivePrefixes,
      effectiveProtoCode
    },
    protocolInfo: protoInfo,
    prefixCapacity: prefixCap,
    labelStack,
    shamLink,
    isolationAudits,
    hasUnauthorizedLeak,
    isExtranet,
    overallStatus,
    severity,
    invalid,
    aggregates: {
      totalVrfs: SHAHDARA_L3VPN_VRFS.length,
      totalSubscribedSites,
      totalMonthlyRevenue,
      totalBandwidthMbps,
      totalBandwidthGbps: Math.round((totalBandwidthMbps / 1000) * 10) / 10,
      totalMaxPrefixCapacity,
      totalActivePrefixes,
      overallPrefixUtilizationPercent: totalMaxPrefixCapacity > 0 ? _clamp(Math.round((totalActivePrefixes / totalMaxPrefixCapacity) * 1000) / 10, 0, 1000) : 0
    }
  };
}

/**
 * Calculates summary metrics for quick dashboard rendering.
 */
export function calculateL3VpnMetrics(state = {}) {
  const dyn = calculateL3VpnDynamics(state);
  return {
    vrfName: dyn.selectedVrf.name,
    rd: dyn.selectedVrf.rd,
    protocol: dyn.protocolInfo.name,
    activePrefixes: dyn.prefixCapacity.activePrefixes,
    maxPrefixes: dyn.prefixCapacity.maxPrefixes,
    utilizationPercent: dyn.prefixCapacity.utilizationPercent,
    statusText: dyn.overallStatus,
    severity: dyn.severity,
    totalMonthlyRevenue: dyn.aggregates.totalMonthlyRevenue,
    totalSites: dyn.aggregates.totalSubscribedSites
  };
}

/**
 * Pure client-side SVG renderer for L3VPN Architecture & Telemetry.
 */
export function renderL3VpnDiagramSvg(dynamics, options = {}) {
  const dRaw = dynamics && typeof dynamics === 'object' && (_getState(dynamics,'severity').value !== undefined || _safe(() => dynamics.selectedVrf, null)) ? dynamics : calculateL3VpnDynamics();
  const vRaw0 = _safe(() => dRaw.selectedVrf, null);
  const vRaw = vRaw0 && typeof vRaw0 === 'object' ? vRaw0 : {};
  const capRaw0 = _safe(() => dRaw.prefixCapacity, null);
  const capRaw = capRaw0 && typeof capRaw0 === 'object' ? capRaw0 : {};
  const labRaw0 = _safe(() => dRaw.labelStack, null);
  const labRaw = labRaw0 && typeof labRaw0 === 'object' ? labRaw0 : {};
  const protoRaw0 = _safe(() => dRaw.protocolInfo, null);
  const protoRaw = protoRaw0 && typeof protoRaw0 === 'object' ? protoRaw0 : {};
  const rtList = k => { const v = _get(vRaw, k); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && !_isPlaceholder(x)).map(x => _canonKey(x)).slice(0, 20) : []; };
  const d = {
    selectedVrf: { name: typeof _get(vRaw,'name') === 'string' && _get(vRaw,'name') && !_isPlaceholder(_get(vRaw,'name')) ? _get(vRaw,'name') : 'Unknown VRF',
      rd: typeof _get(vRaw,'rd') === 'string' && !_isPlaceholder(_get(vRaw,'rd')) ? _foldText(_get(vRaw,'rd')).trim() : 'unknown',
      rtExport: rtList('rtExport'), rtImport: rtList('rtImport'),
      customerAsn: _clampFin(_get(vRaw,'customerAsn'), 0, 4294967295, 65000) || 65000,
      qosClass: typeof _get(vRaw,'qosClass') === 'string' ? _get(vRaw,'qosClass') : 'Unknown',
      bandwidthMbps: _clampFin(_get(vRaw,'bandwidthMbps'), 0, 1000000) },
    prefixCapacity: { activePrefixes: _clampFin(_get(capRaw,'activePrefixes'), 0, 1000000), maxPrefixes: _clampFin(_get(capRaw,'maxPrefixes'), 0, 1000000),
      utilizationPercent: _clampFin(_get(capRaw,'utilizationPercent'), 0, 1000), headroom: _clampFin(_get(capRaw,'headroom'), 0, 1000000),
      statusLevel: ['nominal','warning','critical'].includes(_foldText(_get(capRaw,'statusLevel') ?? '').trim().toLowerCase()) ? _foldText(_get(capRaw,'statusLevel')).trim().toLowerCase() : 'critical' },
    labelStack: { transportLabel: _clampFin(_get(labRaw,'transportLabel'), 0, 1048575), vpnLabel: _clampFin(_get(labRaw,'vpnLabel'), 0, 1048575) },
    protocolInfo: { code: typeof _get(protoRaw,'code') === 'string' ? _foldText(_get(protoRaw,'code')).trim() : 'UNKNOWN',
      name: typeof _get(protoRaw,'name') === 'string' ? _get(protoRaw,'name') : 'Unknown protocol',
      convergenceMs: _clampFin(_get(protoRaw,'convergenceMs'), 0, 100000) },
    severity: ['nominal','warning','critical'].includes(_foldText(_get(dRaw,'severity') ?? '').trim().toLowerCase()) ? _foldText(_get(dRaw,'severity')).trim().toLowerCase() : 'critical',
    hasUnauthorizedLeak: _get(dRaw,'hasUnauthorizedLeak') === true };
  const opts = options && typeof options === 'object' ? options : {};
  const isDark = !!opts.isDark;
  const compact = !!opts.compact;

  const bgFill = isDark ? '#0f172a' : '#f8fafc';
  const cardFill = isDark ? '#1e293b' : '#ffffff';
  const textMain = isDark ? '#f1f5f9' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const borderCol = isDark ? '#334155' : '#cbd5e1';

  let statusColor = '#10b981'; // Green
  if (d.severity === 'warning') statusColor = '#f59e0b'; // Amber
  if (d.severity === 'critical') statusColor = '#ef4444'; // Red

  const svgWidth = 840;
  const svgHeight = compact ? 270 : 380;

  const vrf = d.selectedVrf;
  const cap = d.prefixCapacity;
  const labels = d.labelStack;

  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" class="l3vpn-svg-diagram dash-svg-fluid">
    <defs>
      <linearGradient id="l3vpnCoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.85" />
        <stop offset="50%" stop-color="#8b5cf6" stop-opacity="0.9" />
        <stop offset="100%" stop-color="#ec4899" stop-opacity="0.85" />
      </linearGradient>
      <linearGradient id="l3vpnPacketGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#06b6d4" />
        <stop offset="100%" stop-color="#3b82f6" />
      </linearGradient>
      <filter id="l3vpnGlow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.25" />
      </filter>
    </defs>

    <!-- Background -->
    <rect width="${svgWidth}" height="${svgHeight}" rx="10" fill="${bgFill}" stroke="${borderCol}" stroke-width="1.2" />

    <!-- Top Telemetry Ribbon -->
    <g transform="translate(18, 14)">
      <rect width="804" height="42" rx="6" fill="${cardFill}" stroke="${borderCol}" stroke-width="1" />
      <circle cx="16" cy="21" r="6" fill="${statusColor}" />
      <text x="32" y="25" font-size="13" font-weight="700" fill="${textMain}" textLength="500" lengthAdjust="spacingAndGlyphs">
        VRF: ${escapeHtml(vrf.rd)} · ${escapeHtml(vrf.name.substring(0, 38))}
      </text>
      <text x="560" y="25" font-size="12" font-weight="600" fill="${textMuted}">
        Prefixes: <tspan fill="${statusColor}" font-weight="700">${cap.activePrefixes} / ${cap.maxPrefixes}</tspan> (${cap.utilizationPercent}%)
      </text>
      <text x="730" y="25" font-size="11" font-weight="700" fill="${statusColor}">
        ${escapeHtml(cap.statusLevel.toUpperCase())}
      </text>
    </g>

    <!-- Topology: CE-1 -> PE-1 (Baradari) -> P Core -> PE-2 (Begum Kot) -> CE-2 -->
    <g transform="translate(24, 75)">
      <!-- Customer Edge (Site A) -->
      <g transform="translate(10, 30)">
        <rect width="110" height="70" rx="8" fill="${cardFill}" stroke="#3b82f6" stroke-width="1.8" filter="url(#l3vpnGlow)" />
        <rect width="110" height="20" rx="6" fill="#3b82f6" />
        <text x="55" y="14" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">CE-Site A (Branch)</text>
        <text x="55" y="38" font-size="10" font-weight="600" fill="${textMain}" text-anchor="middle">AS ${vrf.customerAsn || 65000}</text>
        <text x="55" y="52" font-size="9" fill="${textMuted}" text-anchor="middle">IP: 10.101.1.1/24</text>
      </g>

      <!-- PE-CE Protocol Link 1 -->
      <line x1="120" y1="65" x2="180" y2="65" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="4,2" />
      <text x="150" y="56" font-size="9.5" font-weight="700" fill="#3b82f6" text-anchor="middle">${escapeHtml(d.protocolInfo.code)}</text>

      <!-- Provider Edge 1 (Ingress PE) -->
      <g transform="translate(180, 20)">
        <rect width="130" height="90" rx="8" fill="${cardFill}" stroke="#8b5cf6" stroke-width="2" filter="url(#l3vpnGlow)" />
        <rect width="130" height="22" rx="6" fill="#8b5cf6" />
        <text x="65" y="15" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">PE-1 (Baradari Hub)</text>
        <text x="10" y="38" font-size="9.5" font-weight="700" fill="#8b5cf6">VRF Table:</text>
        <text x="10" y="52" font-size="8.5" fill="${textMuted}">RD: ${escapeHtml(vrf.rd)}</text>
        <text x="10" y="66" font-size="8.5" fill="${textMuted}">RT Exp: ${escapeHtml(vrf.rtExport[0] || 'none')}</text>
        <text x="10" y="80" font-size="8.5" font-weight="600" fill="#10b981">VPN Label: ${labels.vpnLabel}</text>
      </g>

      <!-- MPLS Core Pipeline (LDP / RSVP-TE / SR) -->
      <g transform="translate(310, 45)">
        <rect width="170" height="40" rx="20" fill="url(#l3vpnCoreGrad)" opacity="0.9" filter="url(#l3vpnGlow)" />
        <text x="85" y="24" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">MPLS Core (P Routers)</text>
      </g>

      <!-- Provider Edge 2 (Egress PE) -->
      <g transform="translate(480, 20)">
        <rect width="130" height="90" rx="8" fill="${cardFill}" stroke="#ec4899" stroke-width="2" filter="url(#l3vpnGlow)" />
        <rect width="130" height="22" rx="6" fill="#ec4899" />
        <text x="65" y="15" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">PE-2 (Begum Kot)</text>
        <text x="10" y="38" font-size="9.5" font-weight="700" fill="#ec4899">VRF Table:</text>
        <text x="10" y="52" font-size="8.5" fill="${textMuted}">RD: ${escapeHtml(vrf.rd)}</text>
        <text x="10" y="66" font-size="8.5" fill="${textMuted}">RT Imp: ${escapeHtml(vrf.rtImport[0] || 'none')}</text>
        <text x="10" y="80" font-size="8.5" font-weight="600" fill="#10b981">Pop &amp; Forward to CE</text>
      </g>

      <!-- PE-CE Protocol Link 2 -->
      <line x1="610" y1="65" x2="670" y2="65" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="4,2" />
      <text x="640" y="56" font-size="9.5" font-weight="700" fill="#3b82f6" text-anchor="middle">${escapeHtml(d.protocolInfo.code)}</text>

      <!-- Customer Edge (Site B) -->
      <g transform="translate(670, 30)">
        <rect width="110" height="70" rx="8" fill="${cardFill}" stroke="#3b82f6" stroke-width="1.8" filter="url(#l3vpnGlow)" />
        <rect width="110" height="20" rx="6" fill="#3b82f6" />
        <text x="55" y="14" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">CE-Site B (HQ / DC)</text>
        <text x="55" y="38" font-size="10" font-weight="600" fill="${textMain}" text-anchor="middle">AS ${vrf.customerAsn || 65000}</text>
        <text x="55" y="52" font-size="9" fill="${textMuted}" text-anchor="middle">IP: 10.101.2.1/24</text>
      </g>
    </g>

    <!-- 2-Level MPLS Label Stack Graphic -->
    <g transform="translate(42, ${compact ? 195 : 210})">
      <rect width="756" height="48" rx="8" fill="${cardFill}" stroke="${borderCol}" stroke-width="1" />
      <text x="16" y="28" font-size="11" font-weight="700" fill="${textMain}">MPLS Encapsulation:</text>

      <!-- L2 Eth Header -->
      <rect x="145" y="10" width="105" height="28" rx="4" fill="#64748b" />
      <text x="197" y="27" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">Eth L2 (14B)</text>

      <!-- Outer Transport Label -->
      <rect x="256" y="10" width="135" height="28" rx="4" fill="#8b5cf6" />
      <text x="323" y="27" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">Outer LDP: ${labels.transportLabel} (4B)</text>

      <!-- Inner VPN Label -->
      <rect x="397" y="10" width="145" height="28" rx="4" fill="#ec4899" />
      <text x="469" y="27" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">Inner VPN: ${labels.vpnLabel} (4B)</text>

      <!-- Customer IP Payload -->
      <rect x="548" y="10" width="125" height="28" rx="4" fill="#0ea5e9" />
      <text x="610" y="27" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">IPv4 Payload (1500B)</text>

      <!-- CRC -->
      <rect x="679" y="10" width="60" height="28" rx="4" fill="#64748b" />
      <text x="709" y="27" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">CRC (4B)</text>
    </g>

    ${!compact ? `
    <!-- Detail HUD Grid: Capacity, RT Policy, OSPF Sham-Link / Convergence -->
    <g transform="translate(42, 275)">
      <!-- Box 1: Prefix Utilization -->
      <rect width="235" height="85" rx="6" fill="${cardFill}" stroke="${borderCol}" stroke-width="1" />
      <text x="12" y="20" font-size="11" font-weight="700" fill="${textMuted}">PREFIX CAPACITY &amp; HEADROOM</text>
      <text x="12" y="44" font-size="18" font-weight="800" fill="${statusColor}">${cap.activePrefixes} / ${cap.maxPrefixes}</text>
      <text x="12" y="62" font-size="10" fill="${textMuted}">Remaining Headroom: <tspan font-weight="700" fill="${textMain}">${cap.headroom} prefixes</tspan></text>
      <text x="12" y="75" font-size="10" fill="${textMuted}">Policing: <tspan font-weight="700" fill="${statusColor}">Drop &amp; Log at 100%</tspan></text>

      <!-- Box 2: Route Target Filtering -->
      <g transform="translate(255, 0)">
        <rect width="245" height="85" rx="6" fill="${cardFill}" stroke="${borderCol}" stroke-width="1" />
        <text x="12" y="20" font-size="11" font-weight="700" fill="${textMuted}">ROUTE TARGET (RT) ISOLATION</text>
        <text x="12" y="40" font-size="10" font-weight="600" fill="${textMain}">Export: <tspan font-family="monospace">${escapeHtml(vrf.rtExport.join(', '))}</tspan></text>
        <text x="12" y="56" font-size="10" font-weight="600" fill="${textMain}">Import: <tspan font-family="monospace">${escapeHtml(vrf.rtImport.join(', '))}</tspan></text>
        <text x="12" y="74" font-size="10" font-weight="700" fill="${d.hasUnauthorizedLeak ? '#ef4444' : '#10b981'}">
          ${d.hasUnauthorizedLeak ? '⚠️ Unauthorized Leak Detected' : '✓ Strict Inter-VRF Isolation Enforced'}
        </text>
      </g>

      <!-- Box 3: PE-CE QoS & Convergence -->
      <g transform="translate(520, 0)">
        <rect width="235" height="85" rx="6" fill="${cardFill}" stroke="${borderCol}" stroke-width="1" />
        <text x="12" y="20" font-size="11" font-weight="700" fill="${textMuted}">PE-CE PROTOCOL &amp; CONVERGENCE</text>
        <text x="12" y="40" font-size="11" font-weight="700" fill="${textMain}">${escapeHtml(d.protocolInfo.name)}</text>
        <text x="12" y="56" font-size="10" fill="${textMuted}">Convergence Window: <tspan font-weight="700" fill="${textMain}">~${d.protocolInfo.convergenceMs} ms</tspan></text>
        <text x="12" y="74" font-size="9.5" fill="${textMuted}">QoS: <tspan font-weight="600" fill="#3b82f6">${escapeHtml(vrf.qosClass.split(' ')[0])}</tspan> (${vrf.bandwidthMbps} Mbps CIR)</text>
      </g>
    </g>
    ` : ''}
  </svg>
  `;
}

/**
 * Generates an executive Outside Plant / Carrier Core Audit Report.
 */
export function generateL3VpnReport(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && (_getState(dynamics,'severity').value !== undefined || _safe(() => dynamics.selectedVrf, null)) ? dynamics : calculateL3VpnDynamics();
  const vRaw0 = _safe(() => d.selectedVrf, null);
  const vRaw = vRaw0 && typeof vRaw0 === 'object' ? vRaw0 : {};
  const textOr = (o, k, fb) => { const v = _get(o, k); return typeof v === 'string' && v && !_isPlaceholder(v) ? v : fb; };
  const rtList = k => { const v = _get(vRaw, k); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && !_isPlaceholder(x)).map(x => _canonKey(x)).slice(0, 20) : []; };
  const v = { name: textOr(vRaw, 'name', 'Unknown VRF'), primaryArea: textOr(vRaw, 'primaryArea', 'Unknown'),
    rd: textOr(vRaw, 'rd', 'unknown'), rdType: textOr(vRaw, 'rdType', 'Unknown'),
    rtExport: rtList('rtExport'), rtImport: rtList('rtImport'), qosClass: textOr(vRaw, 'qosClass', 'Unknown'),
    bandwidthMbps: _clampFin(_get(vRaw,'bandwidthMbps'), 0, 1000000), branchSitesCount: _clampFin(_get(vRaw,'branchSitesCount'), 0, 1000000),
    monthlyRevenuePkr: _clampFin(_get(vRaw,'monthlyRevenuePkr'), 0, 100000000) };
  const cRaw0 = _safe(() => d.prefixCapacity, null);
  const cRaw = cRaw0 && typeof cRaw0 === 'object' ? cRaw0 : {};
  const c = { activePrefixes: _clampFin(_get(cRaw,'activePrefixes'), 0, 1000000), maxPrefixes: _clampFin(_get(cRaw,'maxPrefixes'), 0, 1000000),
    utilizationPercent: _clampFin(_get(cRaw,'utilizationPercent'), 0, 1000), headroom: _clampFin(_get(cRaw,'headroom'), 0, 1000000),
    statusLevel: ['nominal','warning','critical'].includes(_foldText(_get(cRaw,'statusLevel') ?? '').trim().toLowerCase()) ? _foldText(_get(cRaw,'statusLevel')).trim().toLowerCase() : 'critical' };
  const lRaw0 = _safe(() => d.labelStack, null);
  const lRaw = lRaw0 && typeof lRaw0 === 'object' ? lRaw0 : {};
  const l = { transportLabel: _clampFin(_get(lRaw,'transportLabel'), 0, 1048575), vpnLabel: _clampFin(_get(lRaw,'vpnLabel'), 0, 1048575),
    totalMplsOverheadBytes: _clampFin(_get(lRaw,'totalMplsOverheadBytes'), 0, 1072), requiredMtu: _clampFin(_get(lRaw,'requiredMtu'), 0, 9600),
    payloadEfficiencyPercent: _clampFin(_get(lRaw,'payloadEfficiencyPercent'), 0, 100) };
  const proto0 = _safe(() => d.protocolInfo, null);
  const protoName = proto0 && typeof _get(proto0,'name') === 'string' ? _get(proto0,'name') : 'Unknown';
  const aggRaw0 = _safe(() => d.aggregates, null);
  const aggRaw = aggRaw0 && typeof aggRaw0 === 'object' ? aggRaw0 : {};
  const agg = { totalVrfs: _clampFin(_get(aggRaw,'totalVrfs'), 0, 1000000), totalSubscribedSites: _clampFin(_get(aggRaw,'totalSubscribedSites'), 0, 1000000),
    totalBandwidthGbps: _clampFin(_get(aggRaw,'totalBandwidthGbps'), 0, 1000000), totalActivePrefixes: _clampFin(_get(aggRaw,'totalActivePrefixes'), 0, 2000000),
    totalMaxPrefixCapacity: _clampFin(_get(aggRaw,'totalMaxPrefixCapacity'), 0, 2000000),
    overallPrefixUtilizationPercent: _clampFin(_get(aggRaw,'overallPrefixUtilizationPercent'), 0, 1000),
    totalMonthlyRevenue: _clampFin(_get(aggRaw,'totalMonthlyRevenue'), 0, 100000000) };
  const overallStatus = textOr(d, 'overallStatus', 'Unknown');
  const hasLeak = _get(d, 'hasUnauthorizedLeak') === true;
  const isExtranet = _get(d, 'isExtranet') === true;
  return `========================================================================
SHAHDARA ISP CARRIER BGP/MPLS IP VPN (L3VPN) AUDIT REPORT
Standard: RFC 4364 / RFC 4659 / RFC 4360 / RFC 4577
Date/Time (PKT): ${new Date().toISOString()}
========================================================================

1. TARGET VRF IDENTIFICATION & PARAMETERS:
------------------------------------------------------------------------
• VRF Name:             ${v.name}
• Primary Area:         ${v.primaryArea}
• Route Distinguisher:  ${v.rd} (${v.rdType})
• Route Target Export:  ${v.rtExport.join(', ')}
• Route Target Import:  ${v.rtImport.join(', ')}
• PE-CE Protocol:       ${protoName}
• QoS Profile:          ${v.qosClass}
• Committed Bandwidth:  ${v.bandwidthMbps} Mbps CIR
• Customer Sites:       ${v.branchSitesCount} Active Branches / Demarcations
• Monthly VRF Revenue:  ${formatPKR(v.monthlyRevenuePkr)}

2. PREFIX CAPACITY & ROUTE POLICING:
------------------------------------------------------------------------
• Active Routes:        ${c.activePrefixes} prefixes
• Maximum Capacity:     ${c.maxPrefixes} prefixes
• Utilization:          ${c.utilizationPercent}%
• Available Headroom:   ${c.headroom} prefixes
• Capacity Status:      ${c.statusLevel.toUpperCase()}
• Policy Action:        75% Warning Log -> 90% High Alert -> 100% Session Teardown

3. MPLS 2-LEVEL FORWARDING STACK:
------------------------------------------------------------------------
• Transport Label (LDP): ${l.transportLabel} (Outer Tunnel to Egress PE)
• VPN Label (MP-BGP):   ${l.vpnLabel} (Inner Demux to VRF Table)
• MPLS Label Overhead:  ${l.totalMplsOverheadBytes} Bytes
• MTU Requirement:      ${l.requiredMtu} Bytes
• Payload Efficiency:   ${l.payloadEfficiencyPercent}%

4. SECURITY & CROSS-VRF ISOLATION STATUS:
------------------------------------------------------------------------
• Overall Status:       ${overallStatus}
• Inter-VRF Leakage:    ${hasLeak ? 'DETECTED - SECURITY VULNERABILITY' : 'None (Strict Isolation Enforced)'}
• Extranet Sharing:     ${isExtranet ? 'Active (Controlled Extranet Leaking via target:65001:999)' : 'Disabled (Closed Enterprise Intranet)'}

5. CARRIER-WIDE ENTERPRISE L3VPN SUMMARY:
------------------------------------------------------------------------
• Total Active VRFs:    ${agg.totalVrfs}
• Total Customer Sites: ${agg.totalSubscribedSites}
• Aggregate VPN Traffic: ${agg.totalBandwidthGbps} Gbps
• Total Active Routes:  ${agg.totalActivePrefixes} / ${agg.totalMaxPrefixCapacity} (${agg.overallPrefixUtilizationPercent}%)
• Total VPN Revenue:    ${formatPKR(agg.totalMonthlyRevenue)} / month
========================================================================`;
}

/**
 * Exports L3VPN configuration and dynamics to JSON format.
 */
export function exportL3VpnJson(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && (_getState(dynamics,'severity').value !== undefined || _safe(() => dynamics.selectedVrf, null)) ? dynamics : calculateL3VpnDynamics();
  const snapshot = {};
  for (const k of ['selectedVrf','protocolInfo','prefixCapacity','labelStack','shamLink','isolationAudits','hasUnauthorizedLeak','isExtranet','overallStatus','severity','invalid','aggregates']) {
    const st = _getState(d, k);
    snapshot[k] = st.ok ? _safeClone(st.value) : null;
  }
  if (!snapshot.severity) snapshot.severity = 'critical';
  const jsonStr = JSON.stringify(snapshot, null, 2);
  try {
    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const sid = snapshot.selectedVrf && snapshot.selectedVrf.id ? snapshot.selectedVrf.id : 'unknown';
      link.download = `shahdara-l3vpn-${sid}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    }
  } catch (err) { /* string return below is the contract */ }
  return jsonStr;
}

/**
 * Exports L3VPN metrics to RFC-4180 CSV format.
 */
export function exportL3VpnCsv(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && (_getState(dynamics,'severity').value !== undefined || _safe(() => dynamics.selectedVrf, null)) ? dynamics : calculateL3VpnDynamics();
  const sel0 = _safe(() => d.selectedVrf, null);
  const selId = sel0 && typeof _get(sel0, 'id') === 'string' ? _canonId(SHAHDARA_L3VPN_VRFS, _get(sel0, 'id')) : null;
  const cap0 = _safe(() => d.prefixCapacity, null);
  const proto0 = _safe(() => d.protocolInfo, null);
  const rows = [['VRF ID', 'VRF Name', 'Primary Area', 'Route Distinguisher', 'PE-CE Protocol', 'Active Prefixes', 'Max Prefixes', 'Utilization %', 'VPN Label', 'Transport Label', 'Bandwidth Mbps', 'Sites', 'Monthly Revenue PKR', 'Status']];
  SHAHDARA_L3VPN_VRFS.forEach(v => {
    const isSelected = selId && v.id === selId;
    const active = isSelected && cap0 ? _clampFin(_get(cap0,'activePrefixes'), 0, 1000000) : v.activePrefixes;
    const util = v.maxPrefixes > 0 ? _clamp(Math.round((active / v.maxPrefixes) * 1000) / 10, 0, 1000) : 0;
    rows.push([
      __csv(v.id), __csv(v.name), __csv(v.primaryArea), __csv(v.rd),
      __csv(isSelected && proto0 && typeof _get(proto0,'code') === 'string' ? _get(proto0,'code') : v.peCeProtocol),
      active, v.maxPrefixes, util, v.vpnLabel, v.transportLabel,
      v.bandwidthMbps, v.branchSitesCount, _clampFin(v.monthlyRevenuePkr, 0, 100000000),
      __csv(isSelected ? (typeof _get(d,'overallStatus') === 'string' ? _get(d,'overallStatus') : 'Unknown') : 'Nominal')
    ]);
  });
  const csvContent = rows.map(r => r.join(',')).join('\r\n');
  try {
    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `shahdara-l3vpn-matrix-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    }
  } catch (err) { /* string return below is the contract */ }
  return csvContent;
}

/**
 * Helper to escape HTML characters in dynamic strings.
 */
function escapeHtml(str) {
  if (typeof str !== 'string') str = String(str ?? '');
  return str.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
}

/**
 * Wires up interactive controls inside the L3VPN modal dialog.
 */
export function setupL3VpnModal(state = {}, options = {}) {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('dashboardL3VpnModal');
  if (!modal) return;

  const openBtn = document.getElementById('dashboardOpenL3VpnModalBtn');
  const closeBtn = document.getElementById('dashboardL3VpnModalCloseBtn');

  const vrfSelect = document.getElementById('l3vpnVrfSelect');
  const protoSelect = document.getElementById('l3vpnProtoSelect');
  const prefixRange = document.getElementById('l3vpnPrefixRange');
  const prefixValLabel = document.getElementById('l3vpnPrefixValLabel');
  const simLeakSelect = document.getElementById('l3vpnSimLeakSelect');
  const resetBtn = document.getElementById('l3vpnResetBtn');

  const statBandwidth = document.getElementById('l3vpnStatBandwidth');
  const statPrefixHeadroom = document.getElementById('l3vpnStatPrefixHeadroom');
  const statLabelStack = document.getElementById('l3vpnStatLabelStack');
  const statMonthlyRev = document.getElementById('l3vpnStatMonthlyRev');
  const statStatusBadge = document.getElementById('l3vpnStatStatusBadge');

  const svgContainer = document.getElementById('dashboardL3VpnModalSvgContainer');
  const copyReportBtn = document.getElementById('l3vpnCopyReportBtn');
  const exportJsonBtn = document.getElementById('l3vpnExportJsonBtn');
  const exportCsvBtn = document.getElementById('l3vpnExportCsvBtn');

  function updateUi() {
    const isDark = (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-theme') === 'dark');
    const dyn = calculateL3VpnDynamics(state);

    if (svgContainer) {
      svgContainer.innerHTML = renderL3VpnDiagramSvg(dyn, { isDark, compact: false });
    }

    // Update main dashboard card chart as well if present
    const cardSvgContainer = document.getElementById('dashboardL3VpnChart');
    if (cardSvgContainer) {
      cardSvgContainer.innerHTML = renderL3VpnDiagramSvg(dyn, { isDark, compact: true });
    }

    if (statBandwidth) {
      statBandwidth.textContent = `${dyn.selectedVrf.bandwidthMbps} Mbps CIR`;
    }
    if (statPrefixHeadroom) {
      statPrefixHeadroom.textContent = `${dyn.prefixCapacity.headroom} Available (${dyn.prefixCapacity.utilizationPercent}%)`;
    }
    if (statLabelStack) {
      statLabelStack.textContent = `LDP: ${dyn.labelStack.transportLabel} / VPN: ${dyn.labelStack.vpnLabel}`;
    }
    if (statMonthlyRev) {
      statMonthlyRev.textContent = formatPKR(dyn.selectedVrf.monthlyRevenuePkr);
    }
    if (statStatusBadge) {
      statStatusBadge.textContent = dyn.overallStatus;
      statStatusBadge.className = `status-badge badge-${dyn.severity}`;
    }

    if (prefixValLabel) {
      prefixValLabel.textContent = `${currentPrefixInjectionOffset >= 0 ? '+' : ''}${currentPrefixInjectionOffset} routes`;
    }
  }

  if (openBtn && !(openBtn.dataset && openBtn.dataset.wired) && !openBtn.__l3Wired) {
    if (openBtn.dataset) openBtn.dataset.wired = 'true'; openBtn.__l3Wired = true;
    openBtn.addEventListener('click', () => {
      if (typeof modal.showModal === 'function') {
        modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
      updateUi();
    });
  }

  if (closeBtn && !(closeBtn.dataset && closeBtn.dataset.wired) && !closeBtn.__l3Wired) {
    if (closeBtn.dataset) closeBtn.dataset.wired = 'true'; closeBtn.__l3Wired = true;
    closeBtn.addEventListener('click', () => {
      if (typeof modal.close === 'function') {
        modal.close();
      } else {
        modal.removeAttribute('open');
      }
    });
  }

  if (vrfSelect && !(vrfSelect.dataset && vrfSelect.dataset.wired) && !vrfSelect.__l3Wired) {
    if (vrfSelect.dataset) vrfSelect.dataset.wired = 'true'; vrfSelect.__l3Wired = true;
    vrfSelect.addEventListener('change', (e) => {
      setL3VpnSelectedVrfId(e.target.value);
      updateUi();
    });
  }

  if (protoSelect && !(protoSelect.dataset && protoSelect.dataset.wired) && !protoSelect.__l3Wired) {
    if (protoSelect.dataset) protoSelect.dataset.wired = 'true'; protoSelect.__l3Wired = true;
    protoSelect.addEventListener('change', (e) => {
      setL3VpnSimulatedProtocol(e.target.value === 'DEFAULT' ? null : e.target.value);
      updateUi();
    });
  }

  if (prefixRange && !(prefixRange.dataset && prefixRange.dataset.wired) && !prefixRange.__l3Wired) {
    if (prefixRange.dataset) prefixRange.dataset.wired = 'true'; prefixRange.__l3Wired = true;
    prefixRange.addEventListener('input', (e) => {
      setL3VpnPrefixInjectionOffset(e.target.value);
      updateUi();
    });
  }

  if (simLeakSelect && !(simLeakSelect.dataset && simLeakSelect.dataset.wired) && !simLeakSelect.__l3Wired) {
    if (simLeakSelect.dataset) simLeakSelect.dataset.wired = 'true'; simLeakSelect.__l3Wired = true;
    simLeakSelect.addEventListener('change', (e) => {
      setL3VpnSimulatedLeakTarget(e.target.value === 'NONE' ? null : e.target.value);
      updateUi();
    });
  }

  if (resetBtn && !(resetBtn.dataset && resetBtn.dataset.wired) && !resetBtn.__l3Wired) {
    if (resetBtn.dataset) resetBtn.dataset.wired = 'true'; resetBtn.__l3Wired = true;
    resetBtn.addEventListener('click', () => {
      resetL3VpnSimState();
      if (vrfSelect) vrfSelect.value = L3VPN_CONSTANTS.DEFAULT_VRF_ID;
      if (protoSelect) protoSelect.value = 'DEFAULT';
      if (prefixRange) prefixRange.value = '0';
      if (simLeakSelect) simLeakSelect.value = 'NONE';
      updateUi();
    });
  }

  if (copyReportBtn && !(copyReportBtn.dataset && copyReportBtn.dataset.wired) && !copyReportBtn.__l3Wired) {
    if (copyReportBtn.dataset) copyReportBtn.dataset.wired = 'true'; copyReportBtn.__l3Wired = true;
    copyReportBtn.addEventListener('click', async () => {
      const dyn = calculateL3VpnDynamics(state);
      const text = generateL3VpnReport(dyn);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          if (options.onToast) options.onToast('L3VPN Audit Report copied to clipboard!');
        } else {
          window.prompt('Copy L3VPN Audit Report:', text);
        }
      } catch (err) {
        window.prompt('Copy L3VPN Audit Report:', text);
      }
    });
  }

  if (exportJsonBtn && !(exportJsonBtn.dataset && exportJsonBtn.dataset.wired) && !exportJsonBtn.__l3Wired) {
    if (exportJsonBtn.dataset) exportJsonBtn.dataset.wired = 'true'; exportJsonBtn.__l3Wired = true;
    exportJsonBtn.addEventListener('click', () => {
      const dyn = calculateL3VpnDynamics(state);
      exportL3VpnJson(dyn);
    });
  }

  if (exportCsvBtn && !(exportCsvBtn.dataset && exportCsvBtn.dataset.wired) && !exportCsvBtn.__l3Wired) {
    if (exportCsvBtn.dataset) exportCsvBtn.dataset.wired = 'true'; exportCsvBtn.__l3Wired = true;
    exportCsvBtn.addEventListener('click', () => {
      const dyn = calculateL3VpnDynamics(state);
      exportL3VpnCsv(dyn);
    });
  }

  // Initial render
  updateUi();
}
