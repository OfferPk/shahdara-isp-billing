import { formatPKR } from './core.js';
import { triggerHaptic } from './nav.js';

/**
 * Technician Aerial Fiber Pole Catenary Sag & Weather Hazard Mobile Field Inspection Dispatcher
 * Monitors aerial optical fiber infrastructure across Shahdara utility poles and rooftop spans,
 * calculating temperature-induced thermal expansion elongation, monsoon windstorm transverse drag,
 * road traffic vehicle snag clearance margins, and dead-end pole anchor tension.
 */

export const AERIAL_ALERTS_STORAGE_KEY = 'shahdara_aerial_inspections_v1';

export const SHAHDARA_AERIAL_SECTORS = [
  {
    id: 'aer-gt-01',
    code: 'AER-GT01',
    name: 'GT Road Highway Crossing & Railway Span',
    area: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Old Town', 'Railway Road'],
    polesCount: 14,
    spanLengthMeters: 68,
    cableType: 'Figure-8 Steel Messenger 24C',
    baseGroundClearance: 6.2, // meters
    minRoadClearanceRequired: 5.5, // 5.5m highway truck standard
    normalSag: 0.85, // meters at 20°C
    criticalSagThreshold: 1.35,
    thermalExpansionAlpha: 1.2e-5, // 1/°C for steel messenger
    linemanTeam: 'Usman & Bilal Team'
  },
  {
    id: 'aer-br-02',
    code: 'AER-BR02',
    name: 'Old Ravi Bridge Riverbank Pier Run',
    area: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Bara Dari', 'Tariq Road'],
    polesCount: 22,
    spanLengthMeters: 85,
    cableType: 'All-Dielectric Self-Supporting (ADSS) 48C',
    baseGroundClearance: 7.5,
    minRoadClearanceRequired: 5.0,
    normalSag: 1.10,
    criticalSagThreshold: 1.85,
    thermalExpansionAlpha: 0.5e-5, // aramid core
    linemanTeam: 'Hamza Tariq & Naveed'
  },
  {
    id: 'aer-vr-03',
    code: 'AER-VR03',
    name: 'Vandala Road Industrial Feeder Trunk',
    area: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town'],
    polesCount: 18,
    spanLengthMeters: 55,
    cableType: 'Figure-8 Steel Messenger 24C',
    baseGroundClearance: 5.8,
    minRoadClearanceRequired: 5.2,
    normalSag: 0.70,
    criticalSagThreshold: 1.15,
    thermalExpansionAlpha: 1.2e-5,
    linemanTeam: 'Imran Sadiq Team'
  },
  {
    id: 'aer-jm-04',
    code: 'AER-JM04',
    name: 'Jia Musa Narrow Alleyway Distribution',
    area: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Farrukhabad'],
    polesCount: 26,
    spanLengthMeters: 42,
    cableType: '2-Core FTTH Drop Cable Double Wire',
    baseGroundClearance: 5.0,
    minRoadClearanceRequired: 4.2, // tractor/rickshaw limit
    normalSag: 0.55,
    criticalSagThreshold: 0.95,
    thermalExpansionAlpha: 1.4e-5,
    linemanTeam: 'Kashif Ali & Asad'
  },
  {
    id: 'aer-sp-05',
    code: 'AER-SP05',
    name: 'Saeed Park Highway Overpass Flyover',
    area: 'Saeed Park',
    aliasAreas: ['Saeed Park', 'Rehman Park'],
    polesCount: 16,
    spanLengthMeters: 75,
    cableType: 'ADSS Heavy Duty Span',
    baseGroundClearance: 6.8,
    minRoadClearanceRequired: 5.5,
    normalSag: 0.95,
    criticalSagThreshold: 1.55,
    thermalExpansionAlpha: 0.5e-5,
    linemanTeam: 'Zubair Ahmad Team'
  },
  {
    id: 'aer-ot-06',
    code: 'AER-OT06',
    name: 'Main Bazaar Commercial Overhead Web',
    area: 'Main Bazaar',
    aliasAreas: ['Main Bazaar', 'Commercial Market'],
    polesCount: 32,
    spanLengthMeters: 38,
    cableType: 'Figure-8 Steel 12C',
    baseGroundClearance: 4.8,
    minRoadClearanceRequired: 4.0,
    normalSag: 0.45,
    criticalSagThreshold: 0.85,
    thermalExpansionAlpha: 1.2e-5,
    linemanTeam: 'Faisal Abbasi & Team'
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
function escapeXml(v){return cleanText(v,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}

function validIso(v){if(typeof v!=='string')return null;const f=_foldDigits(v).trim();const m=f.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m){const chk=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));if(chk.getUTCFullYear()!==+m[1]||chk.getUTCMonth()!==+m[2]-1||chk.getUTCDate()!==+m[3]||+m[1]<2000)return null;}const d=new Date(f);return isNaN(d)?null:d.toISOString();}
function sanitizeInspections(raw){const out={};if(!_plainObj(raw))return out;let keys=[];try{keys=Object.keys(raw);}catch{return out;}for(const key of keys){const sec=_matchById(SHAHDARA_AERIAL_SECTORS,key);if(!sec||out[sec.id])continue;let e;try{e=raw[key];}catch{continue;}if(!_plainObj(e))continue;const at=validIso(_safeGet(e,'resolvedAt',undefined));if(!at)continue;out[sec.id]={resolvedAt:at,inspector:cleanText(_safeGet(e,'inspector',undefined),'Lineman On Duty'),actionTaken:cleanText(_safeGet(e,'actionTaken',undefined),'Cable re-tensioned and dead-end clamp secured'),notes:cleanText(_safeGet(e,'notes',undefined),'Routine clearance restored.')};}
return out;}
/**
 * Retrieves the persistent inspection and hazard resolution store from localStorage.
 */
export function getAerialInspectionsStore(storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return { inspections: {}, lastUpdated: null };
  try {
    const raw = s.getItem(AERIAL_ALERTS_STORAGE_KEY);
    if (!raw) return { inspections: {}, lastUpdated: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { inspections: {}, lastUpdated: null };
    return { inspections: sanitizeInspections(_safeGet(parsed,'inspections',null)), lastUpdated: validIso(_safeGet(parsed,'lastUpdated',undefined)) };
  } catch {
    return { inspections: {}, lastUpdated: null };
  }
}

/**
 * Saves the persistent inspection store to localStorage.
 */
export function saveAerialInspectionsStore(store, storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s || !store || typeof store !== 'object' || Array.isArray(store)) return false;
  try {
    const payload = {
      inspections: sanitizeInspections(_safeGet(store,'inspections',null)),
      lastUpdated: new Date().toISOString()
    };
    s.setItem(AERIAL_ALERTS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Records a resolution or inspection action for an aerial sector.
 */
export function recordAerialInspection(sectorId, details = {}, storage) {
  const sec = _matchById(SHAHDARA_AERIAL_SECTORS, sectorId);
  if (!sec) return null;
  const id = sec.id;
  const d = _plainObj(details) ? details : {};
  const store = getAerialInspectionsStore(storage);
  store.inspections[id] = {
    resolvedAt: new Date().toISOString(),
    inspector: cleanText(_safeGet(d,'inspector',undefined),'Lineman On Duty'),
    actionTaken: cleanText(_safeGet(d,'actionTaken',undefined),'Cable re-tensioned and dead-end clamp secured'),
    notes: cleanText(_safeGet(d,'notes',undefined),'Routine clearance restored.')
  };
  saveAerialInspectionsStore(store, storage);
  return store.inspections[id];
}

/**
 * Clears aerial inspections store.
 */
export function clearAerialInspectionsStore(storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return false;
  try {
    s.removeItem(AERIAL_ALERTS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Calculates catenary sag, thermal expansion elongation, and net road clearance.
 */
export function calculateCatenarySag(sector, options = {}) {
  const opts = _plainObj(options) ? options : {};
  let invalid = _spreadBad(opts);
  const og = (k, fb) => { try { const v = opts[k]; return v === undefined ? fb : v; } catch { invalid = true; return fb; } };
  const tempB = _bound(og('temperatureC', undefined), -10, 60, 28);
  const windB = _bound(og('windSpeedKmh', undefined), 0, 150, 15);
  // empty/missing weather keeps the documented defaults; absurd/invalid is evidence failure
  if (tempB.invalid && !tempB.missing) invalid = true;
  if (windB.invalid && !windB.missing) invalid = true;
  const tempC = tempB.value;
  const windKmh = windB.value;
  const rawSec = _plainObj(sector) ? sector : {};
  if (!_plainObj(sector) || _spreadBad(rawSec)) invalid = true;
  const sg = k => _safeGet(rawSec, k, undefined);
  const field = (k,min,max,fb) => { const b=_boundReq(sg(k),min,max,fb); if (b.invalid) invalid=true; return b.value; };
  const sec = { id: cleanText(sg('id'),'aer-gt-01'), code: cleanText(sg('code'),'AER'), name: cleanText(sg('name'),'Aerial sector'),
    area: cleanText(sg('area'),'Shahdara'), aliasAreas: Array.isArray(sg('aliasAreas')) ? sg('aliasAreas') : [],
    polesCount: field('polesCount',0,100000,0), cableType: cleanText(sg('cableType'),'Fiber cable'),
    linemanTeam: cleanText(sg('linemanTeam'),'Lineman team'),
    spanLengthMeters: field('spanLengthMeters',0,1000,50),
    baseGroundClearance: field('baseGroundClearance',0,100,5),
    minRoadClearanceRequired: field('minRoadClearanceRequired',0,100,4),
    normalSag: field('normalSag',0,100,0.5),
    criticalSagThreshold: field('criticalSagThreshold',0,100,1),
    thermalExpansionAlpha: field('thermalExpansionAlpha',0,0.001,0.000012) };
  if (sec.spanLengthMeters <= 0 || sec.baseGroundClearance <= 0 || sec.normalSag <= 0 || sec.criticalSagThreshold <= 0) invalid = true;
  const damaged = invalid;

  const deltaT = tempC - 20;
  const thermalExpansion = 1 + (sec.thermalExpansionAlpha * deltaT * 40);
  const windDeflectionRatio = windKmh > 25 ? 1 + ((windKmh - 25) * 0.012) : 1.0;
  const verticalSagM = Math.round((sec.normalSag * Math.sqrt(Math.max(0.7, thermalExpansion))) * 100) / 100;
  const effectiveSagM = Math.round((verticalSagM * windDeflectionRatio) * 100) / 100;
  const netClearanceM = Math.round((sec.baseGroundClearance - effectiveSagM) * 100) / 100;
  const clearanceMarginM = Math.round((netClearanceM - sec.minRoadClearanceRequired) * 100) / 100;
  const baseTensionN = 750 * (sec.spanLengthMeters / 50);
  const gravityTension = baseTensionN / Math.max(0.4, verticalSagM);
  const windTensionMultiplier = 1 + (Math.pow(windKmh / 50, 1.6) * 0.45);
  const tensionN = Math.round(gravityTension * windTensionMultiplier);

  let status = 'OPTIMAL';
  let statusLabel = 'Safe Road Clearance';
  let badgeClass = 'badge-success';

  if (clearanceMarginM <= 0.08 || effectiveSagM >= sec.criticalSagThreshold) {
    status = 'CRITICAL';
    statusLabel = 'Snag Hazard · Urgent Re-tension';
    badgeClass = 'badge-danger';
  } else if (clearanceMarginM <= 0.35 || effectiveSagM >= sec.normalSag * 1.25) {
    status = 'ELEVATED';
    statusLabel = 'Thermal Sag Advisory';
    badgeClass = 'badge-warning';
  }

  if (damaged) { status='CRITICAL'; statusLabel='Missing sector data · Verify span'; badgeClass='badge-danger'; }
  return {
    sector: sec,
    temperatureC: tempC,
    windSpeedKmh: windKmh,
    effectiveSagM: finiteOr(effectiveSagM,0),
    netClearanceM: finiteOr(netClearanceM,0),
    clearanceMarginM: finiteOr(clearanceMarginM,0),
    tensionN: finiteOr(tensionN,0),
    invalidEvidence: invalid,
    status,
    statusLabel,
    badgeClass
  };
}

/**
 * Calculates aggregate aerial alerts metrics across all Shahdara sectors.
 */
export function calculateAerialAlertsSummary(state, options = {}) {
  const opts = _plainObj(options) ? options : {};
  const storage = _safeGet(opts,'storage',null) || (typeof localStorage !== 'undefined' ? localStorage : null);
  const store = getAerialInspectionsStore(storage);
  const tempC = _safeGet(opts,'temperatureC',undefined);
  const windKmh = _safeGet(opts,'windSpeedKmh',undefined);

  const evaluations = SHAHDARA_AERIAL_SECTORS.map((sec) => {
    const evalData = calculateCatenarySag(sec, { temperatureC: tempC, windSpeedKmh: windKmh });
    const inspection = store.inspections[sec.id] || null;
    return {
      ...evalData,
      inspection
    };
  });

  const criticalCount = evaluations.filter((e) => e.status === 'CRITICAL' && !e.inspection).length;
  const elevatedCount = evaluations.filter((e) => e.status === 'ELEVATED' && !e.inspection).length;
  const optimalCount = evaluations.filter((e) => e.status === 'OPTIMAL' || e.inspection).length;

  return {
    evaluations,
    criticalCount,
    elevatedCount,
    optimalCount,
    totalSectors: evaluations.length,
    activeHazardBadgeCount: criticalCount + elevatedCount
  };
}

/**
 * Pure SVG visualizer for Aerial Cable Catenary Sag & Vehicle Clearance Profile.
 */
export function renderAerialCatenarySvg(evaluation) {
  const rawSec = _safeGet(evaluation,'sector',null);
  if (!_plainObj(rawSec)) {
    return `<div class="chart-empty-state"><p>No aerial span data available.</p></div>`;
  }
  let invalid = _spreadBad(evaluation) || _spreadBad(rawSec) || _flagState(_safeGet(evaluation,'invalidEvidence',false)) === true;
  const sg = k => _safeGet(rawSec, k, undefined);
  const eg = k => _safeGet(evaluation, k, undefined);
  const bd = (v,min,max,fb) => { const b=_boundReq(v,min,max,fb); if (b.invalid) invalid=true; return b.value; };
  const sector = { name:cleanText(sg('name'),'Aerial sector'), cableType:cleanText(sg('cableType'),'Fiber cable'),
    spanLengthMeters:bd(sg('spanLengthMeters'),0,1000,0), baseGroundClearance:bd(sg('baseGroundClearance'),0,100,5),
    minRoadClearanceRequired:bd(sg('minRoadClearanceRequired'),0,100,4), criticalSagThreshold:bd(sg('criticalSagThreshold'),0,100,1) };
  const effectiveSagM=bd(eg('effectiveSagM'),-100,100,0), netClearanceM=bd(eg('netClearanceM'),-100,100,0),
    clearanceMarginM=bd(eg('clearanceMarginM'),-100,100,0), temperatureC=bd(eg('temperatureC'),-10,60,28), windSpeedKmh=bd(eg('windSpeedKmh'),0,150,15);
  let status = ['CRITICAL','ELEVATED','OPTIMAL'].includes(eg('status')) ? eg('status') : 'CRITICAL';
  if (invalid || clearanceMarginM <= 0.08 || effectiveSagM >= sector.criticalSagThreshold) status = 'CRITICAL';
  else if (status === 'OPTIMAL' && clearanceMarginM <= 0.35) status = 'ELEVATED';

  const width = 720;
  const height = 260;

  const statusColor = status === 'CRITICAL' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#10b981';
  const statusBg = status === 'CRITICAL' ? 'rgba(239, 68, 68, 0.15)' : status === 'ELEVATED' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)';

  // Scale: 1m = ~24px vertically. Base pole height = 6.2m -> ~150px.
  const groundY = 220;
  const poleTopY = Math.max(30, groundY - (sector.baseGroundClearance * 24));
  const sagApexY = groundY - (netClearanceM * 24);
  const requiredClearanceY = groundY - (sector.minRoadClearanceRequired * 24);

  // Parabolic path for catenary curve between poles at X: 110 and X: 610
  const poleLeftX = 110;
  const poleRightX = 610;
  const midX = (poleLeftX + poleRightX) / 2;

  return `
    <svg class="aerial-catenary-svg" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Aerial Cable Catenary Sag and Road Clearance Profile">
      <defs>
        <linearGradient id="catenarySky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--bg-soft, #f8fafc)" stop-opacity="0.8" />
          <stop offset="100%" stop-color="var(--surface, #ffffff)" />
        </linearGradient>
      </defs>

      <rect width="${width}" height="${height}" rx="8" fill="url(#catenarySky)" stroke="var(--border, #e2e8f0)" />

      <!-- Sector Header -->
      <text x="20" y="24" font-size="13" font-weight="800" textLength="460" lengthAdjust="spacingAndGlyphs" fill="var(--ink, #182e2a)">${escapeXml(sector.name)} (${sector.spanLengthMeters}m Span)</text>
      <text x="20" y="38" font-size="10.5" textLength="460" lengthAdjust="spacingAndGlyphs" fill="var(--muted, #64748b)">Cable: ${escapeXml(sector.cableType)} | Conditions: ${temperatureC}°C, ${windSpeedKmh} km/h wind</text>

      <rect x="${width - 140}" y="12" width="124" height="22" rx="4" fill="${statusBg}" />
      <text x="${width - 78}" y="27" font-size="10" font-weight="800" fill="${statusColor}" text-anchor="middle">${status}</text>

      <!-- Road Surface Ground Level -->
      <line x1="40" y1="${groundY}" x2="680" y2="${groundY}" stroke="#475569" stroke-width="3" stroke-linecap="round" />
      <text x="40" y="${groundY + 16}" font-size="9" fill="var(--muted, #64748b)" font-weight="600">Road Surface (0.0m)</text>

      <!-- Left Utility Pole -->
      <rect x="${poleLeftX - 5}" y="${poleTopY}" width="10" height="${groundY - poleTopY}" fill="#94a3b8" rx="2" />
      <line x1="${poleLeftX - 18}" y1="${poleTopY + 8}" x2="${poleLeftX + 18}" y2="${poleTopY + 8}" stroke="#64748b" stroke-width="3" stroke-linecap="round" />
      <text x="${poleLeftX}" y="${groundY + 16}" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">Pole #1</text>
      <text x="${poleLeftX - 10}" y="${poleTopY - 6}" font-size="9" font-weight="700" fill="var(--ink, #182e2a)" text-anchor="end">${sector.baseGroundClearance}m</text>

      <!-- Right Utility Pole -->
      <rect x="${poleRightX - 5}" y="${poleTopY}" width="10" height="${groundY - poleTopY}" fill="#94a3b8" rx="2" />
      <line x1="${poleRightX - 18}" y1="${poleTopY + 8}" x2="${poleRightX + 18}" y2="${poleTopY + 8}" stroke="#64748b" stroke-width="3" stroke-linecap="round" />
      <text x="${poleRightX}" y="${groundY + 16}" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">Pole #2</text>
      <text x="${poleRightX + 10}" y="${poleTopY - 6}" font-size="9" font-weight="700" fill="var(--ink, #182e2a)" text-anchor="start">${sector.baseGroundClearance}m</text>

      <!-- Min Road Clearance Boundary Line (Dashed) -->
      <line x1="${poleLeftX}" y1="${requiredClearanceY}" x2="${poleRightX}" y2="${requiredClearanceY}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="4,4" />
      <text x="${poleRightX - 6}" y="${requiredClearanceY - 5}" font-size="8.5" font-weight="700" fill="#ef4444" text-anchor="end">Min Clearance Limit (${sector.minRoadClearanceRequired}m)</text>

      <!-- Commercial Vehicle Clearance Silhouette (Truck/Bus Height ~4.2m -> ~100px) -->
      <g transform="translate(${midX - 35}, ${groundY - 100})">
        <rect x="0" y="20" width="70" height="80" rx="3" fill="#64748b" opacity="0.25" />
        <rect x="5" y="0" width="45" height="40" rx="3" fill="#64748b" opacity="0.35" />
        <text x="35" y="55" font-size="8" fill="var(--ink, #182e2a)" text-anchor="middle" font-weight="600">Truck (4.2m)</text>
      </g>

      <!-- Catenary Parabola Cable Curve -->
      <path d="M ${poleLeftX} ${poleTopY + 8} Q ${midX} ${sagApexY * 2 - (poleTopY + 8)} ${poleRightX} ${poleTopY + 8}" fill="none" stroke="${statusColor}" stroke-width="3" />

      <!-- Sag Measurement Marker (Apex of sag) -->
      <circle cx="${midX}" cy="${sagApexY}" r="4" fill="${statusColor}" stroke="#ffffff" stroke-width="1.5" />
      <line x1="${midX}" y1="${poleTopY + 8}" x2="${midX}" y2="${sagApexY}" stroke="var(--ink, #182e2a)" stroke-width="1" stroke-dasharray="2,2" />
      
      <!-- Sag and Clearance Callout Badge -->
      <rect x="${midX + 10}" y="${sagApexY - 26}" width="140" height="32" rx="4" fill="var(--ink, #182e2a)" opacity="0.9" />
      <text x="${midX + 18}" y="${sagApexY - 13}" font-size="9.5" font-weight="700" fill="#ffffff">Sag: ${effectiveSagM}m | Clr: ${netClearanceM}m</text>
      <text x="${midX + 18}" y="${sagApexY - 1}" font-size="8.5" fill="${clearanceMarginM < 0.2 ? '#fca5a5' : '#86efac'}">Margin: ${clearanceMarginM >= 0 ? '+' : ''}${clearanceMarginM}m</text>

      <!-- Wind vectors if active -->
      ${windSpeedKmh > 25 ? `
        <g transform="translate(60, 90)">
          <line x1="0" y1="0" x2="30" y2="0" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" />
          <polygon points="30,0 22,-4 22,4" fill="#38bdf8" />
          <text x="35" y="4" font-size="8.5" font-weight="700" fill="#0284c7">Wind: ${windSpeedKmh} km/h</text>
        </g>
      ` : ''}
    </svg>
  `;
}

/**
 * Generates plain-text dispatch slip for field linemen.
 */
export function generateAerialHazardWorkOrder(sector, evaluation, date = '2026-10-16') {
  if (!_plainObj(sector) || !_plainObj(evaluation)) return 'No aerial dispatch data available.';
  const foldedDate = typeof date==='string' ? _foldDigits(date).trim() : '';
  const dm = foldedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let safeDate='2026-10-16';
  if(dm){const chk=new Date(Date.UTC(+dm[1],+dm[2]-1,+dm[3]));if(chk.getUTCFullYear()===+dm[1]&&chk.getUTCMonth()===+dm[2]-1&&chk.getUTCDate()===+dm[3]&&+dm[1]>=2000)safeDate=foldedDate;}
  let invalid = _spreadBad(sector) || _spreadBad(evaluation) || _flagState(_safeGet(evaluation,'invalidEvidence',false)) === true;
  const sg = k => _safeGet(sector, k, undefined);
  const eg = k => _safeGet(evaluation, k, undefined);
  const bd = (v,min,max,fb) => { const b=_boundReq(v,min,max,fb); if (b.invalid) invalid=true; return b.value; };
  sector={code:cleanText(sg('code'),'AER'),name:cleanText(sg('name'),'Aerial sector'),area:cleanText(sg('area'),'Shahdara'),linemanTeam:cleanText(sg('linemanTeam'),'Lineman team'),cableType:cleanText(sg('cableType'),'Fiber cable'),spanLengthMeters:bd(sg('spanLengthMeters'),0,1000,0),polesCount:bd(sg('polesCount'),0,100000,0),baseGroundClearance:bd(sg('baseGroundClearance'),0,100,0),minRoadClearanceRequired:bd(sg('minRoadClearanceRequired'),0,100,0),criticalSagThreshold:bd(sg('criticalSagThreshold'),0,100,0),normalSag:bd(sg('normalSag'),0,100,0)};
  let woStatus = ['CRITICAL','ELEVATED','OPTIMAL'].includes(eg('status')) ? eg('status') : 'CRITICAL';
  const woMargin = bd(eg('clearanceMarginM'),-100,100,0);
  const woSag = bd(eg('effectiveSagM'),-100,100,0);
  if (invalid || woMargin <= 0.08 || (sector.criticalSagThreshold > 0 && woSag >= sector.criticalSagThreshold)) woStatus = 'CRITICAL';
  else if (woStatus === 'OPTIMAL' && woMargin <= 0.35) woStatus = 'ELEVATED';
  evaluation={temperatureC:bd(eg('temperatureC'),-10,60,28),windSpeedKmh:bd(eg('windSpeedKmh'),0,150,15),effectiveSagM:woSag,netClearanceM:bd(eg('netClearanceM'),-100,100,0),clearanceMarginM:woMargin,tensionN:bd(eg('tensionN'),0,10000000,0),status:woStatus,statusLabel:woStatus==='CRITICAL'?'Verify span':cleanText(eg('statusLabel'),'Verify span')};
  date=safeDate;

  let out = '';
  out += '========================================================================\n';
  out += '   SHAHDARA FTTH AERIAL FIBER POLE SAG & WEATHER HAZARD WORK ORDER\n';
  out += `   Date: ${date} PKT | Sector Code: ${sector.code}\n`;
  out += '========================================================================\n\n';

  out += '1. SECTOR INFRASTRUCTURE DETAILS:\n';
  out += `   - Location Name: ${sector.name}\n`;
  out += `   - Geographic Area: ${sector.area}\n`;
  out += `   - Assigned Lineman Team: ${sector.linemanTeam}\n`;
  out += `   - Optical Cable Type: ${sector.cableType}\n`;
  out += `   - Pole Span Length: ${sector.spanLengthMeters} meters (${sector.polesCount} poles)\n`;
  out += `   - Base Pole Clearance: ${sector.baseGroundClearance} meters\n`;
  out += `   - Mandatory Road Clearance: ${sector.minRoadClearanceRequired} meters\n\n`;

  out += '2. LIVE FIELD WEATHER & CATENARY TELEMETRY:\n';
  out += `   - Ambient Temperature: ${evaluation.temperatureC}°C\n`;
  out += `   - Wind Velocity: ${evaluation.windSpeedKmh} km/h\n`;
  out += `   - Mid-Span Catenary Sag: ${evaluation.effectiveSagM} meters (Critical Limit: ${sector.criticalSagThreshold}m)\n`;
  out += `   - Net Road Clearance: ${evaluation.netClearanceM} meters\n`;
  out += `   - Clearance Headroom Margin: ${evaluation.clearanceMarginM} meters\n`;
  out += `   - Pole Dead-End Anchor Tension: ${evaluation.tensionN} Newtons\n`;
  out += `   - Hazard Status: [ ${evaluation.status} ] - ${evaluation.statusLabel}\n\n`;

  out += '3. REQUIRED LINEMAN FIELD ACTIONS:\n';
  if (evaluation.status === 'CRITICAL') {
    out += '   [URGENT SNAG HAZARD DETECTED]\n';
    out += '   - Immediate field dispatch required: Deploy boom truck or extension ladder.\n';
    out += '   - Tighten turnbuckle / dead-end anchor clamp to restore sag < ' + sector.normalSag + 'm.\n';
    out += '   - Verify vehicle clearance exceeds ' + sector.minRoadClearanceRequired + 'm over highway roadway.\n';
  } else if (evaluation.status === 'ELEVATED') {
    out += '   [THERMAL EXPANSION ADVISORY]\n';
    out += '   - Monitor span during peak afternoon heat (13:00 - 16:00 PKT).\n';
    out += '   - Inspect pole suspension brackets for slippage or loose J-hooks.\n';
  } else {
    out += '   [CLEARANCE WITHIN SAFETY MARGINS]\n';
    out += '   - Routine quarterly inspection completed.\n';
  }

  out += '\nLineman Signature: _______________________   Lead Supervisor: _______________________\n';
  return out;
}

/**
 * Initializes and wires the mobile aerial alerts modal controller.
 */
export function setupAerialAlertsModal(options = {}) {
  const {
    getState = () => ({}),
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    onFilterArea,
    onToast
  } = options;

  if (typeof document === 'undefined') return { refresh: () => {} };

  const modal = document.getElementById('aerialAlertsModal');
  const closeBtn = document.getElementById('aerialAlertsModalClose');
  const sectorSelect = document.getElementById('aerialSectorSelect');
  const weatherPresetStandard = document.getElementById('aerialPresetStandard');
  const weatherPresetHeat = document.getElementById('aerialPresetHeat');
  const weatherPresetStorm = document.getElementById('aerialPresetStorm');
  const tempSlider = document.getElementById('aerialTempSlider');
  const tempVal = document.getElementById('aerialTempVal');
  const windSlider = document.getElementById('aerialWindSlider');
  const windVal = document.getElementById('aerialWindVal');

  const kpiStatusBadge = document.getElementById('aerialKpiStatusBadge');
  const kpiNetClearance = document.getElementById('aerialKpiNetClearance');
  const kpiCatenarySag = document.getElementById('aerialKpiCatenarySag');
  const kpiPoleTension = document.getElementById('aerialKpiPoleTension');
  const chartWrap = document.getElementById('aerialCatenaryChartWrap');
  const tableBody = document.getElementById('aerialSectorsTableBody');

  const copyDispatchBtn = document.getElementById('aerialCopyDispatchBtn');
  const resolveBtn = document.getElementById('aerialResolveHazardBtn');
  const filterAreaBtn = document.getElementById('aerialFilterAreaBtn');

  let selectedSectorId = 'aer-gt-01';
  let simTempC = 28;
  let simWindKmh = 15;

  function refreshModal() {
    const sector = SHAHDARA_AERIAL_SECTORS.find((s) => s.id === selectedSectorId) || SHAHDARA_AERIAL_SECTORS[0];
    const evaluation = calculateCatenarySag(sector, { temperatureC: simTempC, windSpeedKmh: simWindKmh });
    const summary = calculateAerialAlertsSummary(getState(), { storage, temperatureC: simTempC, windSpeedKmh: simWindKmh });

    if (tempVal) tempVal.textContent = `${simTempC}°C`;
    if (windVal) windVal.textContent = `${simWindKmh} km/h`;

    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = evaluation.status;
      kpiStatusBadge.className = `sim-delta-badge ${evaluation.badgeClass}`;
    }
    if (kpiNetClearance) {
      kpiNetClearance.textContent = `${evaluation.netClearanceM} m (${evaluation.clearanceMarginM >= 0 ? '+' : ''}${evaluation.clearanceMarginM}m)`;
    }
    if (kpiCatenarySag) {
      kpiCatenarySag.textContent = `${evaluation.effectiveSagM} m (Max: ${sector.criticalSagThreshold}m)`;
    }
    if (kpiPoleTension) {
      kpiPoleTension.textContent = `${evaluation.tensionN} N`;
    }

    if (chartWrap) {
      chartWrap.innerHTML = renderAerialCatenarySvg(evaluation);
    }

    if (tableBody) {
      tableBody.innerHTML = summary.evaluations.map((e) => {
        const isSelected = e.sector.id === selectedSectorId;
        const rowClass = isSelected ? 'table-row-selected' : '';
        const insBadge = e.inspection ? `<span class="signal-tag nav-resolved-tag">Resolved</span>` : '';
        return `
          <tr class="${rowClass}">
            <td><strong>${escapeXml(e.sector.name)}</strong><br><span class="nav-inline-meta">${escapeXml(e.sector.linemanTeam)}</span></td>
            <td>${escapeXml(e.sector.area)}</td>
            <td><strong>${e.effectiveSagM} m</strong></td>
            <td><strong>${e.netClearanceM} m</strong><br><span class="nav-inline-meta">Min: ${e.sector.minRoadClearanceRequired}m</span></td>
            <td>${e.tensionN} N</td>
            <td><span class="sim-delta-badge ${e.badgeClass}">${e.status}</span> ${insBadge}</td>
          </tr>
        `;
      }).join('');
    }

    // Update navigation badge counts across DOM
    document.querySelectorAll('[data-nav-badge="aerial-alerts"]').forEach((badge) => {
      badge.textContent = summary.activeHazardBadgeCount;
      badge.hidden = summary.activeHazardBadgeCount === 0;
    });
  }

  // Populate sector select
  if (sectorSelect && sectorSelect.options && sectorSelect.options.length === 0) {
    SHAHDARA_AERIAL_SECTORS.forEach((sec) => {
      const opt = document.createElement('option');
      opt.value = sec.id;
      opt.textContent = `${sec.code} - ${sec.name}`;
      if (sec.id === selectedSectorId) opt.selected = true;
      sectorSelect.appendChild(opt);
    });
  }

  // Sector select change
  if (sectorSelect && !sectorSelect.dataset.wired) {
    sectorSelect.dataset.wired = 'true';
    sectorSelect.addEventListener('change', () => {
      selectedSectorId = sectorSelect.value;
      refreshModal();
    });
  }

  // Weather presets
  if (weatherPresetStandard && !weatherPresetStandard.dataset.wired) {
    weatherPresetStandard.dataset.wired = 'true';
    weatherPresetStandard.addEventListener('click', () => {
      simTempC = 25;
      simWindKmh = 15;
      if (tempSlider) tempSlider.value = simTempC;
      if (windSlider) windSlider.value = simWindKmh;
      refreshModal();
    });
  }

  if (weatherPresetHeat && !weatherPresetHeat.dataset.wired) {
    weatherPresetHeat.dataset.wired = 'true';
    weatherPresetHeat.addEventListener('click', () => {
      simTempC = 46; // Lahore extreme summer heat
      simWindKmh = 10;
      if (tempSlider) tempSlider.value = simTempC;
      if (windSlider) windSlider.value = simWindKmh;
      refreshModal();
    });
  }

  if (weatherPresetStorm && !weatherPresetStorm.dataset.wired) {
    weatherPresetStorm.dataset.wired = 'true';
    weatherPresetStorm.addEventListener('click', () => {
      simTempC = 32;
      simWindKmh = 75; // Severe dust storm / Andhi
      if (tempSlider) tempSlider.value = simTempC;
      if (windSlider) windSlider.value = simWindKmh;
      refreshModal();
    });
  }

  // Sliders
  if (tempSlider && !tempSlider.dataset.wired) {
    tempSlider.dataset.wired = 'true';
    tempSlider.addEventListener('input', () => {
      simTempC = Number(tempSlider.value);
      refreshModal();
    });
  }

  if (windSlider && !windSlider.dataset.wired) {
    windSlider.dataset.wired = 'true';
    windSlider.addEventListener('input', () => {
      simWindKmh = Number(windSlider.value);
      refreshModal();
    });
  }

  // Wire open triggers across the page
  const openTriggers = document.querySelectorAll('[data-open-aerial-alerts], [data-mobile-more="aerial-alerts"], [data-sheet-action="aerial-alerts"], [data-speed-action="aerial-alerts"]');
  openTriggers.forEach((trigger) => {
    if (!trigger.dataset.wired) {
      trigger.dataset.wired = 'true';
      trigger.addEventListener('click', () => {
        triggerHaptic('light');
        refreshModal();
        if (typeof modal.showModal === 'function') {
          try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
        } else {
          modal.setAttribute('open', '');
        }
      });
    }
  });

  // Close button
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

  if (modal && !modal.dataset.backdropWired) {
    modal.dataset.backdropWired = 'true';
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

  // Filter area
  if (filterAreaBtn && !filterAreaBtn.dataset.wired) {
    filterAreaBtn.dataset.wired = 'true';
    filterAreaBtn.addEventListener('click', () => {
      const sec = SHAHDARA_AERIAL_SECTORS.find((s) => s.id === selectedSectorId);
      if (sec && typeof onFilterArea === 'function') {
        onFilterArea(sec.area);
        if (typeof modal.close === 'function') {
          try { modal.close(); } catch { modal.removeAttribute('open'); }
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  // Mark hazard resolved
  if (resolveBtn && !resolveBtn.dataset.wired) {
    resolveBtn.dataset.wired = 'true';
    resolveBtn.addEventListener('click', () => {
      recordAerialInspection(selectedSectorId, {
        inspector: 'Field Crew On Duty',
        actionTaken: 'Cable re-tensioned and turnbuckle tightened'
      }, storage);
      triggerHaptic('medium');
      if (typeof onToast === 'function') onToast(`Sector ${selectedSectorId} marked inspected & secured!`);
      refreshModal();
    });
  }

  // Copy dispatch order
  if (copyDispatchBtn && !copyDispatchBtn.dataset.wired) {
    copyDispatchBtn.dataset.wired = 'true';
    copyDispatchBtn.addEventListener('click', async () => {
      const sec = SHAHDARA_AERIAL_SECTORS.find((s) => s.id === selectedSectorId);
      const evalData = calculateCatenarySag(sec, { temperatureC: simTempC, windSpeedKmh: simWindKmh });
      const text = generateAerialHazardWorkOrder(sec, evalData);
      const clip = typeof navigator !== 'undefined' ? navigator.clipboard : null;
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          triggerHaptic('success');
          if (typeof onToast === 'function') onToast('Aerial hazard work order copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy dispatch order.');
        }
      }
    });
  }

  // Initial calculation to set badges
  refreshModal();

  return {
    refresh: refreshModal,
    open: () => {
      refreshModal();
      if (typeof modal.showModal === 'function') {
        try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
      } else {
        modal.setAttribute('open', '');
      }
    }
  };
}
