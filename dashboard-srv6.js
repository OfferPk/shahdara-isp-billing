import { formatPKR } from './core.js';

// Strict telemetry guards: invalid/forged evidence never certifies Optimal.
function __strictNum(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string')return null;let s=v.trim().replace(/[\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/\u066b/g,'.').replace(/,/g,'');if(!/^-?\d+(\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
function __fin(v,f=0){const n=__strictNum(v);return n===null?f:n;}
function __flag(v){if(v===true)return true;if(v===false)return false;if(typeof v==='string'){const s=v.trim().toLowerCase();if(['true','1','yes'].includes(s))return true;if(['false','0','no'].includes(s))return false;}return null;}
function __esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function __csv(v){let s=String(v??'').replace(/[\r\n]+/g,' ');if(/^[=+\-@\t]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function __own(o,k){return !!o&&typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);}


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
  if (SHAHDARA_SRV6_POLICIES.some(p => p.id === id)) {
    selectedPolicyId = id;
    const policy = SHAHDARA_SRV6_POLICIES.find(p => p.id === id);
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
  if (mtu === null || oh === null || mtu <= 0 || oh < 0) return null;
  return Math.max(0, mtu - oh);
}

/**
 * Calculate full SRv6 telemetry and forwarding dynamics.
 */
export function calculateSrv6Dynamics(policy, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  let invalid = false;
  let pol = null;
  if (policy !== undefined && policy !== null) {
    const known = SHAHDARA_SRV6_POLICIES.find(x => policy && x.id === policy.id);
    if (!known) invalid = true;
    pol = policy && typeof policy === 'object' ? { ...(known || {}), ...policy } : SHAHDARA_SRV6_POLICIES[0];
    if (!policy || typeof policy !== 'object') invalid = true;
  } else if (opts.policyId !== undefined) {
    pol = SHAHDARA_SRV6_POLICIES.find(x => x.id === opts.policyId) || null;
    if (!pol) { invalid = true; pol = SHAHDARA_SRV6_POLICIES[0]; }
  } else {
    pol = SHAHDARA_SRV6_POLICIES.find(p => p.id === selectedPolicyId) || SHAHDARA_SRV6_POLICIES[0];
  }
  const payloadRaw = opts.payloadBytes !== undefined ? __strictNum(opts.payloadBytes) : simulationPayloadBytes;
  const mtuRaw = opts.interfaceMtu !== undefined ? __strictNum(opts.interfaceMtu) : simulationInterfaceMtu;
  const microRaw = opts.useMicroSid !== undefined ? __flag(opts.useMicroSid) : simulationMicroSidMode;
  const segList = Array.isArray(pol.segmentList) ? pol.segmentList : [];
  const segmentsCount = segList.length;
  const slRaw = opts.segmentsLeft !== undefined ? __strictNum(opts.segmentsLeft) : simulationSegmentsLeft;
  if (payloadRaw === null || payloadRaw < 64 || payloadRaw > 9000) invalid = true;
  if (mtuRaw === null || mtuRaw < 1280 || mtuRaw > 9600) invalid = true;
  if (microRaw === null) invalid = true;
  if (!segmentsCount || segList.some(s => !s || typeof s.sid !== 'string' || !s.sid || typeof s.behavior !== 'string' || !s.behavior || typeof s.node !== 'string' || !s.node)) invalid = true;
  if (slRaw === null || !Number.isInteger(slRaw) || slRaw < 0 || slRaw > segmentsCount - 1) invalid = true;
  const payloadBytes = payloadRaw === null ? 0 : Math.round(payloadRaw);
  const interfaceMtu = mtuRaw === null ? 0 : Math.round(mtuRaw);
  const useMicroSid = microRaw === true;
  const segmentsLeft = slRaw === null ? 0 : slRaw;

  const overhead = calculateSrv6HeaderOverhead(segmentsCount || 'invalid', useMicroSid);
  const classicOverhead = calculateSrv6HeaderOverhead(segmentsCount || 'invalid', false);
  if (overhead.invalid) invalid = true;
  const effectivePmtu = calculateEffectivePathMtu(interfaceMtu, overhead.totalOverhead) ?? 0;

  const totalPacketBytes = payloadBytes + overhead.totalOverhead;
  const headroomBytes = interfaceMtu - totalPacketBytes;
  const overheadPercentage = interfaceMtu > 0 ? Number(((overhead.totalOverhead / interfaceMtu) * 100).toFixed(2)) : 0;

  const compressionSavingsBytes = Math.max(0, classicOverhead.totalOverhead - overhead.totalOverhead);
  const compressionSavingsPercent = classicOverhead.totalOverhead > 0
    ? Number(((compressionSavingsBytes / classicOverhead.totalOverhead) * 100).toFixed(1))
    : 0;

  const activeSegment = !invalid && segList[segmentsLeft] ? segList[segmentsLeft] : null;

  const baseLatencyMs = typeof pol.type === 'string' && pol.type.includes('Traffic Engineering') ? 0.8 : 1.5;
  const processingLatencyUs = Number(((segmentsCount * 0.15) + (useMicroSid ? 0.05 : 0)).toFixed(2));
  const estimatedLatencyMs = Number((baseLatencyMs + (processingLatencyUs / 1000)).toFixed(3));

  let status = SRV6_CONSTANTS.STATUS.OPTIMAL;
  let statusClass = 'optimal';

  if (invalid) {
    status = SRV6_CONSTANTS.STATUS.POLICY_DEVIATION;
    statusClass = 'degraded';
  } else if (totalPacketBytes > interfaceMtu) {
    status = SRV6_CONSTANTS.STATUS.FRAGMENTATION_RISK;
    statusClass = 'critical';
  } else if (headroomBytes < 50) {
    status = SRV6_CONSTANTS.STATUS.ELEVATED_MTU;
    statusClass = 'degraded';
  }

  return {
    policy: pol,
    payloadBytes,
    interfaceMtu,
    useMicroSid,
    segmentsCount,
    segmentsLeft,
    overhead,
    classicOverhead,
    effectivePmtu,
    totalPacketBytes,
    headroomBytes,
    overheadPercentage,
    compressionSavingsBytes,
    compressionSavingsPercent,
    activeSegment,
    processingLatencyUs,
    estimatedLatencyMs,
    status,
    statusClass,
    invalid
  };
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
export function renderSrv6DiagramSvg(dynamics, options = {}) {
  const dRaw = dynamics && typeof dynamics === 'object' && Object.keys(dynamics).length ? dynamics : calculateSrv6Dynamics();
  const polRaw = dRaw.policy && typeof dRaw.policy === 'object' ? dRaw.policy : {};
  const pol = { ...polRaw, name: typeof polRaw.name === 'string' && polRaw.name ? polRaw.name : 'Unknown SRv6 policy',
    ingressPe: typeof polRaw.ingressPe === 'string' ? polRaw.ingressPe : 'PE-Unknown',
    egressPe: typeof polRaw.egressPe === 'string' ? polRaw.egressPe : 'PE-Unknown',
    type: typeof polRaw.type === 'string' ? polRaw.type : '',
    segmentList: Array.isArray(polRaw.segmentList) ? polRaw.segmentList : [] };
  const ohRaw = dRaw.overhead && typeof dRaw.overhead === 'object' ? dRaw.overhead : {};
  const d = { ...dRaw, policy: pol,
    overhead: { ipv6Base: Math.max(0, __fin(ohRaw.ipv6Base)), srhBase: Math.max(0, __fin(ohRaw.srhBase)),
      sidListBytes: Math.max(0, __fin(ohRaw.sidListBytes)), totalOverhead: Math.max(0, __fin(ohRaw.totalOverhead)) },
    totalPacketBytes: Math.max(1, __fin(dRaw.totalPacketBytes, 1)), interfaceMtu: Math.max(0, __fin(dRaw.interfaceMtu)),
    headroomBytes: __fin(dRaw.headroomBytes), overheadPercentage: Math.max(0, __fin(dRaw.overheadPercentage)),
    payloadBytes: Math.max(0, __fin(dRaw.payloadBytes)), segmentsCount: Math.max(0, __fin(dRaw.segmentsCount)),
    segmentsLeft: Math.max(0, __fin(dRaw.segmentsLeft)), effectivePmtu: Math.max(0, __fin(dRaw.effectivePmtu)),
    useMicroSid: dRaw.useMicroSid === true, compressionSavingsPercent: Math.max(0, __fin(dRaw.compressionSavingsPercent)),
    compressionSavingsBytes: Math.max(0, __fin(dRaw.compressionSavingsBytes)),
    status: typeof dRaw.status === 'string' && dRaw.status ? dRaw.status : SRV6_CONSTANTS.STATUS.POLICY_DEVIATION,
    statusClass: typeof dRaw.statusClass === 'string' ? dRaw.statusClass : 'degraded',
    activeSegment: dRaw.activeSegment && typeof dRaw.activeSegment === 'object' ? dRaw.activeSegment : null };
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
    ...(pol.segmentList || []).map(s => ({ name: s && typeof s.node === 'string' ? s.node : 'Node-Unknown', role: s && typeof s.behavior === 'string' ? s.behavior : 'Unknown', sid: s && typeof s.sid === 'string' ? s.sid : '' })),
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
  const d = dynamics && typeof dynamics === 'object' && dynamics.policy ? dynamics : calculateSrv6Dynamics();
  const pol = d.policy && typeof d.policy === 'object' ? d.policy : {};
  const oh = d.overhead && typeof d.overhead === 'object' ? d.overhead : {};

  const lines = [
    '================================================================================',
    '       SHAHDARA METRO CARRIER NETWORK - SRv6 RFC 8986/8754 AUDIT REPORT        ',
    '================================================================================',
    `Date & Time        : ${new Date().toISOString()}`,
    `Policy Identifier  : ${typeof pol.id === 'string' ? pol.id : 'unknown'}`,
    `Policy Name        : ${typeof pol.name === 'string' ? pol.name : 'Unknown'}`,
    `Service Type       : ${typeof pol.type === 'string' ? pol.type : 'Unknown'}`,
    `Carrier Path       : ${typeof pol.primaryArea === 'string' ? pol.primaryArea : 'Unknown'} -> ${typeof pol.targetArea === 'string' ? pol.targetArea : 'Unknown'}`,
    `Ingress / Egress   : ${typeof pol.ingressPe === 'string' ? pol.ingressPe : 'Unknown'} -> ${typeof pol.egressPe === 'string' ? pol.egressPe : 'Unknown'}`,
    `Monthly Recurring  : ${formatPKR(Math.max(0, __fin(pol.monthlyRevenuePkr)))}`,
    '--------------------------------------------------------------------------------',
    'PACKET ENCAPSULATION & MTU HEADROOM TELEMETRY:',
    `  Payload Size           : ${Math.max(0, __fin(d.payloadBytes))} Bytes`,
    `  IPv6 Outer Base Header : ${Math.max(0, __fin(oh.ipv6Base))} Bytes`,
    `  SRH Base Header        : ${Math.max(0, __fin(oh.srhBase))} Bytes`,
    `  Segment List Overhead  : ${Math.max(0, __fin(oh.sidListBytes))} Bytes (${Math.max(0, __fin(d.segmentsCount))} SIDs, ${typeof oh.mode === 'string' ? oh.mode : 'Unknown'})`,
    `  Total SRv6 Overhead    : ${Math.max(0, __fin(oh.totalOverhead))} Bytes (${Math.max(0, __fin(d.overheadPercentage))}% of interface MTU)`,
    `  Total On-the-Wire Pkt  : ${Math.max(0, __fin(d.totalPacketBytes))} Bytes`,
    `  Interface MTU          : ${Math.max(0, __fin(d.interfaceMtu))} Bytes`,
    `  Headroom Available     : ${__fin(d.headroomBytes)} Bytes`,
    `  Effective Path MTU     : ${Math.max(0, __fin(d.effectivePmtu))} Bytes`,
    `  Micro-SID Compression  : ${d.useMicroSid ? 'Active (Saved ' + Math.max(0, __fin(d.compressionSavingsBytes)) + ' Bytes / ' + Math.max(0, __fin(d.compressionSavingsPercent)) + '%)' : 'Disabled (Classic 128-bit SIDs)'}`,
    `  Forwarding Health      : ${typeof d.status === 'string' ? d.status : 'Unknown'}`,
    '--------------------------------------------------------------------------------',
    'PROGRAMMED SEGMENT LIST (SRH ORDER):',
    ...(pol.segmentList || []).map((s, idx) => {
      const isCurrent = (d.activeSegment && s.sid === d.activeSegment.sid);
      return `  [SID ${idx}] ${s && typeof s.sid === 'string' ? s.sid : 'unknown'} | ${String(s && s.behavior ? s.behavior : 'Unknown').padEnd(12)} | Node: ${s && typeof s.node === 'string' ? s.node : 'Unknown'} ${isCurrent ? '<-- [ACTIVE]' : ''}\n         Desc: ${s && typeof s.desc === 'string' ? s.desc : ''}`;
    }),
    '--------------------------------------------------------------------------------',
    `Processing Latency : ~${Math.max(0, __fin(d.processingLatencyUs))} us (Total path estimate: ~${Math.max(0, __fin(d.estimatedLatencyMs))} ms)`,
    'Compliant with IETF RFC 8754 (IPv6 SRH) and RFC 8986 (SRv6 Network Programming).',
    '================================================================================'
  ];

  return lines.join('\n');
}

/**
 * Export SRv6 telemetry snapshot to JSON string.
 */
export function exportSrv6Json(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && dynamics.policy ? dynamics : calculateSrv6Dynamics();
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    standard: 'IETF RFC 8986 / RFC 8754',
    policy: d.policy,
    overhead: d.overhead,
    telemetry: {
      payloadBytes: Math.max(0, __fin(d.payloadBytes)),
      interfaceMtu: Math.max(0, __fin(d.interfaceMtu)),
      totalPacketBytes: Math.max(0, __fin(d.totalPacketBytes)),
      headroomBytes: __fin(d.headroomBytes),
      effectivePmtu: Math.max(0, __fin(d.effectivePmtu)),
      overheadPercentage: Math.max(0, __fin(d.overheadPercentage)),
      useMicroSid: d.useMicroSid === true,
      compressionSavingsBytes: Math.max(0, __fin(d.compressionSavingsBytes)),
      compressionSavingsPercent: Math.max(0, __fin(d.compressionSavingsPercent)),
      activeSegment: d.activeSegment,
      estimatedLatencyMs: Math.max(0, __fin(d.estimatedLatencyMs)),
      status: typeof d.status === 'string' ? d.status : 'Unknown'
    }
  }, null, 2);
}

/**
 * Export SRv6 telemetry snapshot to CSV string.
 */
export function exportSrv6Csv(dynamics) {
  const d = dynamics && typeof dynamics === 'object' && dynamics.policy ? dynamics : calculateSrv6Dynamics();
  const pol = d.policy && typeof d.policy === 'object' ? d.policy : {};
  const oh = d.overhead && typeof d.overhead === 'object' ? d.overhead : {};

  const headers = [
    'PolicyId',
    'PolicyName',
    'ServiceType',
    'PrimaryArea',
    'TargetArea',
    'IngressPe',
    'EgressPe',
    'PayloadBytes',
    'InterfaceMtu',
    'TotalPacketBytes',
    'TotalOverheadBytes',
    'EffectivePmtu',
    'HeadroomBytes',
    'MicroSidEnabled',
    'SavingsPercent',
    'Status',
    'MonthlyRevenuePkr'
  ];

  const row = [
    __csv(pol.id), __csv(pol.name), __csv(pol.type), __csv(pol.primaryArea), __csv(pol.targetArea),
    __csv(pol.ingressPe), __csv(pol.egressPe),
    Math.max(0, __fin(d.payloadBytes)), Math.max(0, __fin(d.interfaceMtu)), Math.max(0, __fin(d.totalPacketBytes)),
    Math.max(0, __fin(oh.totalOverhead)), Math.max(0, __fin(d.effectivePmtu)), __fin(d.headroomBytes),
    d.useMicroSid ? 'true' : 'false', Math.max(0, __fin(d.compressionSavingsPercent)),
    __csv(d.status), Math.max(0, __fin(pol.monthlyRevenuePkr))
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
