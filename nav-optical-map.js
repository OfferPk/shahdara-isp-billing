import { formatPKR } from './core.js';
import { triggerHaptic } from './nav.js';

/**
 * Field Diagnostic Optical Signal Loss Map Overlay & Fiber Node Heatmap
 * Visualizes Outside-Plant (OSP) PON distribution nodes, optical splitters (FDH/FAT),
 * fiber link attenuation, received optical power (dBm), and customer service health
 * on an interactive mobile topological map for Shahdara ISP field technicians.
 */

export const OPTICAL_STORAGE_KEY = 'shahdara_optical_measurements_v1';

function _num(v){if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v==='string'){const s=v.trim().replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/−/g,'-').replace(/[０-９]/g,c=>'０１２３４５６７８９'.indexOf(c)).replace(/－/g,'-').replace(/．/g,'.').replace(/＋/g,'+');if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null}return null}
function _key(v){return typeof v==='string'?v.trim().toUpperCase().replace(/[\s/-]+/g,'_'):''}
function _csv(v){if(typeof v==='number')return Number.isFinite(v)?String(v):'';let s=v==null?'':_normTxt(v);if(_isPlaceholder(s))s='';if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function _csvQ(v){let s=v==null?'':_normTxt(v);if(_isPlaceholder(s))s='';if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function _plain(v){return v&&typeof v==='object'&&!Array.isArray(v)}
function _normTxt(v){return String(v??'').replace(/[０-９]/g,c=>'０１２３４５６７８９'.indexOf(c)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/－/g,'-').replace(/．/g,'.').replace(/／/g,'/').replace(/＋/g,'+').replace(/＝/g,'=').replace(/＠/g,'@').replace(/\u0640/g,'')}
function _canon(v,allowed){if(typeof v!=='string'&&typeof v!=='number')return null;const raw=_normTxt(v).trim().toUpperCase().replace(/\+/g,'_PLUS_').replace(/[^A-Z0-9]+/g,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'');if(allowed.includes(raw))return raw;const flat=raw.replace(/_/g,'');return allowed.find(a=>a.replace(/_/g,'')===flat)||null}
function _isPlaceholder(v){if(v==null)return true;if(typeof v!=='string')return false;const s=_normTxt(v).trim().toLowerCase();if(!s)return true;if(/[\u0600-\u06FF]/.test(s))return false;const t=s.split(/[^a-z0-9]+/).filter(Boolean);if(!t.length)return true;if(t.length===1&&(t[0]==='a'||t[0]==='n'))return false;return t.every(x=>['unknown','na','n','a','not','set','none','null','undefined','tbd','missing'].includes(x))}
function _clean(v,fb=''){if(typeof v!=='string'&&typeof v!=='number')return fb;const s=_normTxt(v).replace(/[\r\n*`]+/g,' ').trim();return(!s||_isPlaceholder(s))?fb:s}
const _THROW=Symbol('throw');
function _get(o,k){try{return o?o[k]:undefined}catch{return undefined}}
function _getS(o,k){try{return o?o[k]:undefined}catch{return _THROW}}
function _field(o,k,dflt){const v=_getS(o,k);return v===_THROW?_THROW:(v===undefined?dflt:v)}
function _safeCopy(o){if(!_plain(o))return o;const out={};let keys=[];try{keys=Object.keys(o)}catch{return out}for(const k of keys){const v=_getS(o,k);if(v!==_THROW)out[k]=v}return out}
function _clampN(v,lo,hi){const n=_num(v);return n===null?null:Math.min(hi,Math.max(lo,n))}
function _disp(v,lo,hi,fb=0){const n=_clampN(v,lo,hi);return n===null?fb:n}


function _nodeCanonId(v){if(typeof v!=='string'&&typeof v!=='number')return null;const flat=_normTxt(v).toLowerCase().replace(/[^a-z0-9]/g,'');const hit=SHAHDARA_OPTICAL_NODES.find(n=>n.id.replace(/[^a-z0-9]/g,'')===flat);return hit?hit.id:null}
function _sanitizeMeasurements(obj){const out={};if(!_plain(obj))return out;let keys=[];try{keys=Object.keys(obj)}catch{return out}for(const k of keys){const v=_getS(obj,k);if(v===_THROW||!_plain(v))continue;const key=_nodeCanonId(k)||k;const rx=_num(_get(v,'rxDbm'));const at=_clean(_get(v,'measuredAt'),'');if(rx!==null&&rx>=-60&&rx<=10)out[key]={rxDbm:Number(rx.toFixed(1)),measuredAt:at||null};else out[key]={rxDbm:null,invalid:true,measuredAt:at||null}}return out}
function _fin(v){const n=_num(v);return n===null?0:n}
function _archived(v){return v===true||v===1||(typeof v==='string'&&['true','1','yes'].includes(_normTxt(v).trim().toLowerCase().replace(/[.\s]+$/g,'')))}
function _areaKey(v){if(_isPlaceholder(v))return '';return _normTxt(v).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().toLowerCase().replace(/\s+/g,' ')}


export const SHAHDARA_OPTICAL_NODES = [
  {
    id: 'fdh-wandala-01',
    name: 'FDH-01 Wandala Chowk Optical Hub',
    code: 'FDH-WND-01',
    area: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town'],
    x: 180,
    y: 120,
    feederKm: 2.8,
    splitterType: '1:16 Primary Splitter',
    capacityPorts: 16,
    oltTxDbm: 4.5,
    baselineRxDbm: -21.4,
    baselineLossDb: 25.9,
    defaultStatus: 'optimal',
    poleLocation: 'Pole #W-14 near Wandala Central Chowk'
  },
  {
    id: 'fdh-saeed-02',
    name: 'FDH-02 Saeed Park Tube-Well Node',
    code: 'FDH-SPD-02',
    area: 'Saeed Park',
    aliasAreas: ['Saeed Park', 'Tariq Road'],
    x: 440,
    y: 80,
    feederKm: 4.6,
    splitterType: '1:8 Splitter + 1:4 Cascaded',
    capacityPorts: 24,
    oltTxDbm: 5.0,
    baselineRxDbm: -25.2,
    baselineLossDb: 30.2,
    defaultStatus: 'warning',
    poleLocation: 'Tube-well Junction Silo Tower'
  },
  {
    id: 'fat-jiamusa-03',
    name: 'FAT-03 Main Bazaar Pole Cluster',
    code: 'FAT-JM-03',
    area: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Ghazi Park'],
    x: 140,
    y: 240,
    feederKm: 1.4,
    splitterType: '1:8 Micro-FAT Box',
    capacityPorts: 8,
    oltTxDbm: 4.2,
    baselineRxDbm: -19.5,
    baselineLossDb: 23.7,
    defaultStatus: 'optimal',
    poleLocation: 'Bazaar Main Gate Pole #JM-08'
  },
  {
    id: 'fdh-station-04',
    name: 'FDH-04 Station Chowk OLT Feeder',
    code: 'FDH-STN-04',
    area: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Shahdara Chowk', 'Station'],
    x: 300,
    y: 180,
    feederKm: 3.1,
    splitterType: '1:16 High-Density Closure',
    capacityPorts: 32,
    oltTxDbm: 4.8,
    baselineRxDbm: -22.3,
    baselineLossDb: 27.1,
    defaultStatus: 'optimal',
    poleLocation: 'Railway Flyover Substation Pillar'
  },
  {
    id: 'fat-baradari-05',
    name: 'FAT-05 Ravi Riverfront Bridge Span',
    code: 'FAT-BR-05',
    area: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Ravi Riverfront'],
    x: 510,
    y: 250,
    feederKm: 5.8,
    splitterType: '1:8 Aerial Splice Closure',
    capacityPorts: 8,
    oltTxDbm: 4.0,
    baselineRxDbm: -27.8,
    baselineLossDb: 31.8,
    defaultStatus: 'critical',
    poleLocation: 'Old Ravi Toll Plaza Riverfront Mast'
  },
  {
    id: 'fat-begumkot-06',
    name: 'FAT-06 Begum Kot Industrial Node',
    code: 'FAT-BK-06',
    area: 'Begum Kot',
    aliasAreas: ['Begum Kot', 'Sheikhupura Road'],
    x: 260,
    y: 60,
    feederKm: 3.9,
    splitterType: '1:8 High-Shielded FAT',
    capacityPorts: 12,
    oltTxDbm: 4.5,
    baselineRxDbm: -24.1,
    baselineLossDb: 28.6,
    defaultStatus: 'warning',
    poleLocation: 'Sheikhupura Road Crossing Pole #BK-22'
  }
];

export function getOpticalMeasurements(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(OPTICAL_STORAGE_KEY);
    return raw ? _sanitizeMeasurements(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveOpticalMeasurements(measurements, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return;
  try {
    storage.setItem(OPTICAL_STORAGE_KEY, JSON.stringify(_sanitizeMeasurements(measurements)));
  } catch {}
}

export function recordOpticalMeasurement(nodeId, readingDbm, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const current = getOpticalMeasurements(storage);
  const num = _num(readingDbm);
  const canonId = _nodeCanonId(nodeId);
  if (num !== null && num >= -60 && num <= 10 && (canonId || (typeof nodeId === 'string' && nodeId.trim() && !_isPlaceholder(nodeId)))) {
    current[canonId || nodeId.trim()] = {
      rxDbm: Number(num.toFixed(1)),
      measuredAt: new Date().toISOString()
    };
    saveOpticalMeasurements(current, storage);
  }
  return current;
}

export function clearOpticalMeasurements(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return;
  try {
    storage.removeItem(OPTICAL_STORAGE_KEY);
  } catch {}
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
 * Calculates optical loss metrics, signal quality classifications,
 * subscriber counts, and revenue at risk for each node in the network.
 */
export function calculateOpticalSignalMapMetrics(state, options = {}) {
  if (!_plain(options)) options = {};
  const storage = _get(options, 'storage') || (typeof localStorage !== 'undefined' ? localStorage : null);
  const customMeasurements = getOpticalMeasurements(storage);
  const _cust = _get(state, 'customers');
  const customers = Array.isArray(_cust) ? _cust : [];
  const filter = (_canon(_get(options, 'filter'), ['ALL','CRITICAL','WARNING','OPTIMAL']) || 'ALL').toLowerCase();
  const searchQuery = _clean(_get(options, 'search'), '').toLowerCase();

  let totalNodes = SHAHDARA_OPTICAL_NODES.length;
  let optimalNodesCount = 0;
  let warningNodesCount = 0;
  let criticalNodesCount = 0;
  let totalLossSum = 0;
  let validNodesCount = 0;
  let totalRxSum = 0;

  const nodes = SHAHDARA_OPTICAL_NODES.map(baseNode => {
    // Check if custom field measurement exists
    const recorded = customMeasurements[baseNode.id];
    const invalidReading = Boolean(recorded && (recorded.invalid || recorded.rxDbm === null));
    const rxDbm = invalidReading ? null : (recorded ? recorded.rxDbm : baseNode.baselineRxDbm);
    const lossDb = rxDbm === null ? null : Number((baseNode.oltTxDbm - rxDbm).toFixed(1));

    // Signal status tier:
    // Optimal: Rx >= -23 dBm (Loss <= 27 dB)
    // Warning: Rx between -23.1 and -26.9 dBm (Loss 27.1 - 31 dB)
    // Critical: Rx <= -27 dBm (Loss > 31 dB or red LOS light)
    let statusTier = 'optimal';
    let statusLabel = 'OPTIMAL SIGNAL';
    let statusBadgeClass = 'badge-success';

    if (rxDbm === null || rxDbm <= -27.0 || rxDbm > -8.0) {
      statusTier = 'critical';
      statusLabel = rxDbm === null ? 'CRITICAL (INVALID READING / NOT VERIFIED)' : (rxDbm > -8.0 ? 'CRITICAL (RX OVERLOAD)' : 'CRITICAL (HIGH LOSS / LOS)');
      statusBadgeClass = 'badge-danger';
      criticalNodesCount++;
    } else if (rxDbm < -23.0) {
      statusTier = 'warning';
      statusLabel = 'MARGINAL (ELEVATED LOSS)';
      statusBadgeClass = 'badge-warning';
      warningNodesCount++;
    } else {
      optimalNodesCount++;
    }

    if (lossDb !== null) { totalLossSum += lossDb; totalRxSum += rxDbm; validNodesCount++; }

    // Associate ledger customers by area matching
    const areaSet = new Set(baseNode.aliasAreas.map(_areaKey));
    const connectedCustomers = [];
    const seenIds = new Set();
    let activeSubscribers = 0;
    let offlineSubscribers = 0;
    let monthlyRevenuePkr = 0;

    for (const c of customers) {
      if (!_plain(c) || _archived(_get(c, 'archived'))) continue;
      const _id = _get(c, 'id');
      const cid = (typeof _id === 'string' || typeof _id === 'number') ? _normTxt(_id).toLowerCase().replace(/[^a-z0-9]/g,'') : '';
      if (cid) { if (seenIds.has(cid)) continue; seenIds.add(cid); }
      if (areaSet.has(_areaKey(_get(c, 'area')))) {
        const _mr = _getS(c, 'monthlyRate');
        const rateN = _num(_mr === _THROW || _mr == null ? _get(c, 'packageRate') : _mr);
        const rate = (rateN === null || rateN < 0) ? 0 : rateN;
        const _svcC = _canon(_get(c, 'serviceStatus'), ['OFFLINE','ACTIVE','SUSPENDED','DISCONNECTED']);
        const svc = _svcC ? _svcC.toLowerCase() : (_clean(_get(c, 'serviceStatus'), 'active').toLowerCase());
        connectedCustomers.push({ id: _id, name: _clean(_get(c, 'name'), ''), phone: _clean(_get(c, 'phone'), ''), serviceStatus: svc, monthlyRate: rate, area: _get(c, 'area') });
        if (svc === 'offline') offlineSubscribers++; else activeSubscribers++;
        monthlyRevenuePkr += rate;
      }
    }

    return {
      ...baseNode,
      measuredRxDbm: rxDbm,
      measuredLossDb: lossDb,
      isCustomReading: Boolean(recorded),
      lastMeasuredAt: recorded?.measuredAt || null,
      statusTier,
      statusLabel,
      statusBadgeClass,
      activeSubscribers,
      offlineSubscribers,
      totalConnectedCustomers: connectedCustomers.length,
      monthlyRevenuePkr,
      connectedCustomers
    };
  });

  const averageLossDb = validNodesCount > 0 ? Number((totalLossSum / validNodesCount).toFixed(1)) : 0;
  const averageRxDbm = validNodesCount > 0 ? Number((totalRxSum / validNodesCount).toFixed(1)) : 0;

  // Filtered nodes
  let filteredNodes = nodes;
  if (filter === 'critical') {
    filteredNodes = filteredNodes.filter(n => n.statusTier === 'critical');
  } else if (filter === 'warning') {
    filteredNodes = filteredNodes.filter(n => n.statusTier === 'warning');
  } else if (filter === 'optimal') {
    filteredNodes = filteredNodes.filter(n => n.statusTier === 'optimal');
  }

  if (searchQuery) {
    filteredNodes = filteredNodes.filter(n =>
      n.name.toLowerCase().includes(searchQuery) ||
      n.code.toLowerCase().includes(searchQuery) ||
      n.area.toLowerCase().includes(searchQuery) ||
      n.splitterType.toLowerCase().includes(searchQuery) ||
      n.poleLocation.toLowerCase().includes(searchQuery)
    );
  }

  const criticalSubscribersCount = nodes
    .filter(n => n.statusTier === 'critical')
    .reduce((acc, n) => acc + n.activeSubscribers, 0);

  const revenueAtRiskPkr = nodes
    .filter(n => n.statusTier === 'critical' || n.statusTier === 'warning')
    .reduce((acc, n) => acc + (n.statusTier === 'critical' ? n.monthlyRevenuePkr : Math.round(n.monthlyRevenuePkr * 0.4)), 0);

  return {
    totalNodes,
    optimalNodesCount,
    warningNodesCount,
    criticalNodesCount,
    averageLossDb,
    averageRxDbm,
    criticalSubscribersCount,
    revenueAtRiskPkr,
    filter,
    searchQuery,
    nodes,
    filteredNodes
  };
}

/**
 * Pure SVG topological rendering of Shahdara outside plant fiber nodes,
 * central OLT transmitter, feeder trunk attenuation lines, and pulsing status rings.
 */
export function renderOpticalSignalMapSvg(metrics, selectedNodeId = null) {
  const _nodes = _plain(metrics) ? _get(metrics, 'nodes') : null;
  if (!Array.isArray(_nodes)) {
    return `<div class="work-order-empty-state"><p>No optical topology data available.</p></div>`;
  }

  const width = 660;
  const height = 320;
  const oltX = 300;
  const oltY = 180;

  // Feeder lines from OLT (300, 180) to each node
  const _coord = (v, max) => { const n = _num(v); return n === null ? 0 : Math.min(max, Math.max(0, n)); };
  let linesSvg = '';
  const _tier = n => { const t = (_canon(_get(n, 'statusTier'), ['OPTIMAL','WARNING','CRITICAL']) || '').toLowerCase(); const rx = _num(_get(n, 'measuredRxDbm')); return (rx !== null && (rx < -60 || rx > 10)) ? 'critical' : t; };
  for (const n of _nodes) {
    if (!_plain(n)) continue;
    const tier = _tier(n);
    let strokeColor = '#ef4444';
    if (tier === 'optimal') strokeColor = '#10b981';
    else if (tier === 'warning') strokeColor = '#f59e0b';
    const isSelected = _get(n, 'id') === selectedNodeId;
    const strokeWidth = isSelected ? 3.5 : 2.0;
    linesSvg += `
      <line x1="${oltX}" y1="${oltY}" x2="${_coord(_get(n, 'x'), width)}" y2="${_coord(_get(n, 'y'), height)}"
            stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-dasharray="${tier === 'critical' ? '4,3' : 'none'}" opacity="0.85" />
    `;
  }

  // Node markers
  let nodesSvg = '';
  for (const n of _nodes) {
    if (!_plain(n)) continue;
    const tier = _tier(n);
    const nx = _coord(_get(n, 'x'), width), ny = _coord(_get(n, 'y'), height);
    const rxTxt = _clampN(_get(n, 'measuredRxDbm'), -60, 10) === null ? '—' : _clampN(_get(n, 'measuredRxDbm'), -60, 10);
    let circleColor = '#ef4444';
    let haloColor = 'rgba(239, 68, 68, 0.35)';
    if (tier === 'optimal') { circleColor = '#10b981'; haloColor = 'rgba(16, 185, 129, 0.25)'; }
    else if (tier === 'warning') {
      circleColor = '#f59e0b';
      haloColor = 'rgba(245, 158, 11, 0.3)';
    }
    const isSelected = _get(n, 'id') === selectedNodeId;
    const radius = isSelected ? 12 : 9;

    nodesSvg += `
      <g class="map-node-group" data-node-id="${escapeXml(_clean(_get(n, 'id'), 'node'))}">
        <!-- Pulsing Halo -->
        <circle cx="${nx}" cy="${ny}" r="${radius + 7}" fill="${haloColor}" />
        <!-- Main Node Circle -->
        <circle cx="${nx}" cy="${ny}" r="${radius}" fill="${circleColor}" stroke="#ffffff" stroke-width="${isSelected ? 3 : 1.8}" />
        <!-- Center Dot -->
        <circle cx="${nx}" cy="${ny}" r="3" fill="#ffffff" />

        <!-- Node Label Tag -->
        <g transform="translate(${nx}, ${ny + (ny > 180 ? 18 : -14)})">
          <rect x="-48" y="-10" width="96" height="18" fill="#0f172a" rx="4" opacity="0.92" stroke="${isSelected ? '#38bdf8' : '#334155'}" stroke-width="1" />
          <text x="0" y="3" fill="#ffffff" font-size="9.5" font-weight="700" text-anchor="middle">${escapeXml(_clean(_get(n, 'code'), 'NODE'))}: ${rxTxt}dBm</text>
        </g>
      </g>
    `;
  }

  return `
    <svg viewBox="0 0 ${width} ${height}" class="optical-map-svg" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Shahdara Optical Signal Loss Topology Map">
      <defs>
        <linearGradient id="mapBgGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
        <pattern id="gridDots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#334155" opacity="0.5" />
        </pattern>
      </defs>

      <!-- Map Canvas Background -->
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#mapBgGrad)" rx="8" />
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#gridDots)" rx="8" />

      <!-- River Ravi Schematic Corridor (Curved ribbon) -->
      <path d="M 460 320 C 470 230, 520 180, 590 120 C 630 80, 650 30, 660 0" fill="none" stroke="#0284c7" stroke-width="26" opacity="0.25" stroke-linecap="round" />
      <text x="545" y="160" fill="#38bdf8" font-size="9" font-weight="700" opacity="0.6" transform="rotate(-40, 545, 160)">RIVER RAVI</text>

      <!-- Feeder Fiber Optical Trunks -->
      <g class="fiber-trunks">
        ${linesSvg}
      </g>

      <!-- Central OLT Station Hub (Center 300, 180) -->
      <g class="central-olt" transform="translate(${oltX}, ${oltY})">
        <circle cx="0" cy="0" r="16" fill="#3b82f6" stroke="#ffffff" stroke-width="2" />
        <rect x="-6" y="-6" width="12" height="12" fill="#ffffff" rx="2" />
        <text x="0" y="24" fill="#60a5fa" font-size="10" font-weight="800" text-anchor="middle">CENTRAL OLT</text>
        <text x="0" y="34" fill="#94a3b8" font-size="8.5" font-weight="600" text-anchor="middle">+4.8 dBm Tx</text>
      </g>

      <!-- Optical Distribution Nodes (FDH/FAT) -->
      <g class="distribution-nodes">
        ${nodesSvg}
      </g>

      <!-- Map Legend (Bottom Left) -->
      <g class="map-legend" transform="translate(16, ${height - 52})">
        <rect x="0" y="0" width="230" height="38" fill="#0f172a" opacity="0.9" rx="6" stroke="#334155" stroke-width="1" />
        <circle cx="14" cy="12" r="5" fill="#10b981" />
        <text x="24" y="15" fill="#e2e8f0" font-size="9" font-weight="600">Optimal (&gt;=-23dBm)</text>
        <circle cx="120" cy="12" r="5" fill="#f59e0b" />
        <text x="130" y="15" fill="#e2e8f0" font-size="9" font-weight="600">Warning (-23 to -27)</text>
        <circle cx="14" cy="27" r="5" fill="#ef4444" />
        <text x="24" y="30" fill="#e2e8f0" font-size="9" font-weight="600">Critical (&lt;-27dBm)</text>
        <circle cx="120" cy="27" r="5" fill="#3b82f6" />
        <text x="130" y="30" fill="#e2e8f0" font-size="9" font-weight="600">Central OLT Station</text>
      </g>
    </svg>
  `;
}

/**
 * Formats a field diagnostic optical dispatch briefing report for WhatsApp lineworkers.
 */
export function generateOpticalSignalMapReport(metrics, options = {}) {
  const _nodes = _plain(metrics) ? _get(metrics, 'nodes') : null;
  if (!Array.isArray(_nodes)) {
    return 'No optical signal map data available.';
  }
  const g = k => _get(metrics, k);
  const _tier = n => { const t = (_canon(_get(n, 'statusTier'), ['OPTIMAL','WARNING','CRITICAL']) || '').toLowerCase(); const rx = _num(_get(n, 'measuredRxDbm')); return (rx !== null && (rx < -60 || rx > 10)) ? 'critical' : t; };
  const dateStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const _cell = (v, fb = '—') => _clean(v, fb).replace(/\|/g, '/');
  let out = `# SHAHDARA ISP OSP FIELD BRIEFING: OPTICAL SIGNAL LOSS MAP & SPLITTER HEALTH\n`;
  out += `Generated: ${dateStr} PKT | Fiber Outside-Plant Maintenance Division\n\n`;
  out += `## 1. OPTICAL NETWORK SUMMARY\n`;
  out += `- Total Monitored PON Nodes: ${_disp(g('totalNodes'), 0, 10000)}\n`;
  out += `- Optimal Signal (>= -23 dBm): ${_disp(g('optimalNodesCount'), 0, 10000)} nodes\n`;
  out += `- Marginal Warning (-24 to -27 dBm): ${_disp(g('warningNodesCount'), 0, 10000)} nodes\n`;
  out += `- Critical High Loss / LOS (< -27 dBm): ${_disp(g('criticalNodesCount'), 0, 10000)} nodes\n`;
  out += `- Average Optical Path Loss: ${_disp(g('averageLossDb'), 0, 100)} dB | Avg Customer Rx: ${_disp(g('averageRxDbm'), -60, 10)} dBm\n`;
  out += `- At-Risk Subscribers (Degraded/Offline): ${_disp(g('criticalSubscribersCount'), 0, 100000)} subscribers\n`;
  out += `- Estimated Monthly Revenue at Risk: ${formatPKR(_fin(g('revenueAtRiskPkr')))}\n\n`;
  out += `## 2. DISTRIBUTION NODES ATTENUATION REGISTER\n`;
  out += `| Node Code | Node Name | Area | Feeder | Splitter | Rx Power | Path Loss | Status |\n`;
  out += `|---|---|---|---|---|---|---|---|\n`;
  for (const n of _nodes) {
    if (!_plain(n)) continue;
    const tier = _tier(n);
    const stat = tier === 'critical' ? '🔴 CRITICAL' : tier === 'warning' ? '🟡 WARNING' : tier === 'optimal' ? '🟢 OPTIMAL' : '🔴 NOT VERIFIED';
    out += `| ${_cell(_get(n, 'code'), 'NODE')} | ${_cell(_get(n, 'name'), 'Optical Node')} | ${_cell(_get(n, 'area'), 'Shahdara')} | ${_disp(_get(n, 'feederKm'), 0, 100)}km | ${_cell(_get(n, 'splitterType'), 'Splitter')} | ${_clampN(_get(n, 'measuredRxDbm'), -60, 10) === null ? '—' : _clampN(_get(n, 'measuredRxDbm'), -60, 10)} dBm | ${_clampN(_get(n, 'measuredLossDb'), 0, 100) === null ? '—' : _clampN(_get(n, 'measuredLossDb'), 0, 100)} dB | ${stat} |\n`;
  }
  out += `\n## 3. PRIORITY FIELD DISPATCH ACTIONS\n`;
  const criticalList = _nodes.filter(n => _plain(n) && _tier(n) === 'critical');
  if (criticalList.length > 0) {
    for (const cn of criticalList) {
      out += `- [URGENT DISPATCH] Node ${_clean(_get(cn, 'code'), 'NODE')} (${_clean(_get(cn, 'name'), 'Optical Node')}) in ${_clean(_get(cn, 'area'), 'Shahdara')}:\n`;
      out += `  Location: ${_clean(_get(cn, 'poleLocation'), 'Shahdara, Islamabad')}\n`;
      out += `  Current Rx: ${_disp(_get(cn, 'measuredRxDbm'), -60, 10)} dBm (Severe Attenuation Loss: ${_disp(_get(cn, 'measuredLossDb'), 0, 100)} dB)\n`;
      out += `  Action: Inspect SC/APC connector cleanliness with fiber scope, re-splice dirty drop splices, check aerial river span for cable bend radius pinch.\n`;
    }
  } else if (_nodes.some(n => _plain(n) && _tier(n) === 'warning')) {
    out += `No critical nodes, but marginal warning nodes need inspection: check connector cleanliness and bend radius before they degrade to LOS.\n`;
  } else if (_nodes.some(n => !_plain(n) || !_tier(n))) {
    out += `NOT VERIFIED: one or more nodes have an unknown status; re-measure before declaring the plant healthy.\n`;
  } else {
    out += `All Shahdara optical nodes are operating within allowable GPON optical budgets. Routine maintenance of FDH dust seals advised.\n`;
  }
  return out;
}

/**
 * Sets up and manages the Optical Signal Loss Map Modal Dialog and its multi-surface triggers.
 */
export function setupOpticalSignalMapModal({
  getState,
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  onNavigateCustomer,
  onToast,
  clipboard
} = {}) {
  if (typeof document === 'undefined') return { recalculate: () => {}, open: () => {}, close: () => {} };

  const modal = document.getElementById('opticalSignalMapModal');
  const closeBtn = document.getElementById('opticalSignalMapCloseBtn');
  const mapSvgContainer = document.getElementById('opticalSignalMapSvgContainer');
  const copyReportBtn = document.getElementById('opticalSignalMapCopyReportBtn');
  const searchInput = document.getElementById('opticalSignalMapSearchInput');
  const filterBtns = document.querySelectorAll('[data-optical-filter]');

  const kpiTotalNodes = document.getElementById('opticalKpiTotalNodes');
  const kpiAvgLoss = document.getElementById('opticalKpiAvgLoss');
  const kpiCriticalNodes = document.getElementById('opticalKpiCriticalNodes');
  const kpiRevenueRisk = document.getElementById('opticalKpiRevenueRisk');

  const inspectorPanel = document.getElementById('opticalNodeInspectorPanel');
  const inspectorTitle = document.getElementById('opticalInspectorTitle');
  const inspectorSpecs = document.getElementById('opticalInspectorSpecs');
  const inspectorRx = document.getElementById('opticalInspectorRx');
  const inspectorLoss = document.getElementById('opticalInspectorLoss');
  const inspectorStatusBadge = document.getElementById('opticalInspectorStatusBadge');
  const inspectorCustomersList = document.getElementById('opticalInspectorCustomersList');

  const simReadingInput = document.getElementById('opticalSimReadingInput');
  const simReadingBtn = document.getElementById('opticalSimReadingBtn');
  const resetReadingsBtn = document.getElementById('opticalResetReadingsBtn');

  // Trigger buttons across desktop and mobile surfaces
  const openBtns = document.querySelectorAll('[data-open-optical-map], [data-mobile-more="optical-map"], [data-sheet-action="optical-map"], [data-speed-action="optical-map"]');

  let currentState = typeof getState === 'function' ? getState() : { customers: [] };
  let currentFilter = 'all';
  let searchQuery = '';
  let selectedNodeId = 'fdh-wandala-01';

  function updateUi() {
    const state = typeof getState === 'function' ? getState() : currentState;
    const metrics = calculateOpticalSignalMapMetrics(state, {
      storage,
      filter: currentFilter,
      search: searchQuery
    });

    if (kpiTotalNodes) kpiTotalNodes.textContent = String(metrics.totalNodes);
    if (kpiAvgLoss) kpiAvgLoss.textContent = `${_fin(metrics.averageLossDb)} dB`;
    if (kpiCriticalNodes) kpiCriticalNodes.textContent = String(metrics.criticalNodesCount);
    if (kpiRevenueRisk) kpiRevenueRisk.textContent = formatPKR(metrics.revenueAtRiskPkr);

    // Update navigation badge counter on drawer and menu
    const badges = document.querySelectorAll('[data-nav-badge="optical-map"]');
    badges.forEach(b => {
      b.textContent = String(metrics.criticalNodesCount);
      b.hidden = metrics.criticalNodesCount === 0;
      if (b.classList?.toggle) {
        b.classList.toggle('badge-alert', metrics.criticalNodesCount > 0);
      }
    });

    // Render interactive SVG map
    if (mapSvgContainer) {
      mapSvgContainer.innerHTML = renderOpticalSignalMapSvg(metrics, selectedNodeId);

      // Wire node tap/click handlers in SVG
      mapSvgContainer.querySelectorAll('[data-node-id]').forEach(nodeEl => {
        nodeEl.addEventListener('click', () => {
          const nid = nodeEl.getAttribute('data-node-id');
          if (nid) {
            selectedNodeId = nid;
            triggerHaptic('selection');
            updateUi();
          }
        });
      });
    }

    // Update Inspector details for selected node
    const selectedNode = metrics.nodes.find(n => n.id === selectedNodeId) || metrics.nodes[0];
    if (selectedNode && inspectorPanel) {
      if (inspectorTitle) inspectorTitle.textContent = `${selectedNode.code} · ${selectedNode.name}`;
      if (inspectorSpecs) {
        inspectorSpecs.textContent = `${selectedNode.splitterType} (${selectedNode.capacityPorts} ports) · Feeder: ${selectedNode.feederKm}km · Location: ${selectedNode.poleLocation}`;
      }
      if (inspectorRx) inspectorRx.textContent = `${selectedNode.measuredRxDbm} dBm`;
      if (inspectorLoss) inspectorLoss.textContent = `${selectedNode.measuredLossDb} dB`;
      if (inspectorStatusBadge) {
        inspectorStatusBadge.textContent = selectedNode.statusLabel;
        inspectorStatusBadge.className = `sim-delta-badge ${selectedNode.statusBadgeClass}`;
      }

      if (simReadingInput) {
        simReadingInput.value = String(selectedNode.measuredRxDbm);
      }

      // Render connected customers roster
      if (inspectorCustomersList) {
        if (!selectedNode.connectedCustomers || selectedNode.connectedCustomers.length === 0) {
          inspectorCustomersList.innerHTML = `<li class="optical-customer-empty muted">No active subscribers linked to this optical zone.</li>`;
        } else {
          inspectorCustomersList.innerHTML = selectedNode.connectedCustomers.map(c => `
            <li class="optical-customer-row">
              <div class="optical-customer-info">
                <span class="optical-customer-name">${escapeXml(c.name)}</span>
                <span class="optical-customer-sub">${escapeXml(c.area)} · ${c.phone ? escapeXml(c.phone) : 'No phone'} · ${formatPKR(c.monthlyRate)}/mo</span>
              </div>
              <div class="optical-customer-actions">
                <span class="status-pill status-pill-${c.serviceStatus === 'offline' ? 'offline' : 'active'}">${escapeXml(c.serviceStatus.toUpperCase())}</span>
                <button type="button" class="action-btn-sm" data-nav-cust-id="${escapeXml(c.id)}" title="View Customer Profile">Profile</button>
              </div>
            </li>
          `).join('');

          // Wire profile navigation buttons
          inspectorCustomersList.querySelectorAll('[data-nav-cust-id]').forEach(btn => {
            btn.addEventListener('click', () => {
              const custId = btn.getAttribute('data-nav-cust-id');
              if (typeof onNavigateCustomer === 'function' && custId) {
                if (typeof modal?.close === 'function') modal.close();
                else if (modal) modal.removeAttribute('open');
                onNavigateCustomer(custId);
              }
            });
          });
        }
      }
    }

    return metrics;
  }

  // Wire filter pill buttons
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentFilter = btn.getAttribute('data-optical-filter') || 'all';
      triggerHaptic('selection');
      updateUi();
    });
  });

  // Wire search input
  if (searchInput && !searchInput.dataset?.wiredOptical) {
    if (searchInput.dataset) searchInput.dataset.wiredOptical = 'true';
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value || '';
      updateUi();
    });
  }

  // Wire simulate power meter reading button
  if (simReadingBtn && !simReadingBtn.dataset?.wiredOptical) {
    if (simReadingBtn.dataset) simReadingBtn.dataset.wiredOptical = 'true';
    simReadingBtn.addEventListener('click', () => {
      const val = Number(simReadingInput?.value);
      if (!isNaN(val)) {
        recordOpticalMeasurement(selectedNodeId, val, storage);
        triggerHaptic('success');
        updateUi();
        if (typeof onToast === 'function') onToast(`Recorded power meter reading: ${val.toFixed(1)} dBm`);
      }
    });
  }

  // Wire reset readings button
  if (resetReadingsBtn && !resetReadingsBtn.dataset?.wiredOptical) {
    resetReadingsBtn.dataset.wiredOptical = 'true';
    resetReadingsBtn.addEventListener('click', () => {
      clearOpticalMeasurements(storage);
      triggerHaptic('medium');
      updateUi();
      if (typeof onToast === 'function') onToast('Reset all optical measurements to baseline.');
    });
  }

  // Wire copy report button
  if (copyReportBtn && !copyReportBtn.dataset?.wiredOptical) {
    if (copyReportBtn.dataset) copyReportBtn.dataset.wiredOptical = 'true';
    copyReportBtn.addEventListener('click', async () => {
      const state = typeof getState === 'function' ? getState() : currentState;
      const metrics = calculateOpticalSignalMapMetrics(state, { storage });
      const text = generateOpticalSignalMapReport(metrics);
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          if (typeof onToast === 'function') onToast('Optical dispatch briefing copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy briefing.');
        }
      } else if (typeof onToast === 'function') {
        onToast('Clipboard API not available.');
      }
    });
  }

  // Wire open buttons
  openBtns.forEach(btn => {
    if (!btn.dataset?.wiredOpticalOpen) {
      if (btn.dataset) btn.dataset.wiredOpticalOpen = 'true';
      btn.addEventListener('click', () => {
        updateUi();
        triggerHaptic('medium');
        if (typeof modal?.showModal === 'function') modal.showModal();
        else if (modal) modal.setAttribute('open', '');
      });
    }
  });

  // Wire close button
  if (closeBtn && !closeBtn.dataset?.wiredOptical) {
    if (closeBtn.dataset) closeBtn.dataset.wiredOptical = 'true';
    closeBtn.addEventListener('click', () => {
      if (typeof modal?.close === 'function') modal.close();
      else if (modal) modal.removeAttribute('open');
    });
  }

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (typeof modal?.close === 'function') modal.close();
        else modal.removeAttribute('open');
      }
    });
  }

  return {
    recalculate: updateUi,
    open: () => {
      updateUi();
      if (typeof modal?.showModal === 'function') modal.showModal();
      else if (modal) modal.setAttribute('open', '');
    },
    close: () => {
      if (typeof modal?.close === 'function') modal.close();
      else if (modal) modal.removeAttribute('open');
    },
    setState: (newState) => {
      currentState = newState;
      updateUi();
    }
  };
}
