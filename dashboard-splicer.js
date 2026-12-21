import { formatPKR } from './core.js';

/**
 * Optical Fiber Fusion Splicer Arc Discharge Electrode Wear & Cleave End-Face Angle Failure Risk Estimator
 * Models tungsten arc electrode tip erosion, oxidation layer thermal resistivity, high-frequency arc plasma
 * discharge stability, and diamond cleaver blade dulling dynamics across Shahdara field maintenance kits.
 * Simulates splice insertion loss (dB), mechanical tensile proof-test strength (N), cleave end-face angle
 * deviation (θ degrees), and maintenance spares runway for field technician teams.
 */

export const SHAHDARA_SPLICER_UNITS = [
  {
    id: 'spl-st-01',
    name: 'Shahdara Town Central Kit #1 (Fujikura 88S+)',
    assignedTech: 'Usman Ghani & Bilal Team',
    primaryArea: 'Shahdara Town',
    aliasAreas: ['Shahdara Town', 'Old Town', 'Railway Road'],
    maxRatedArcs: 4000,
    currentArcCount: 1850,
    baseCleaveAngleDeg: 0.45,
    cleaverModel: 'CT50 Diamond Blade (16-Pos)',
    cleaverBladePosition: 4,
    calibrationCurrentMa: 15.2,
    batteryHealthPct: 92
  },
  {
    id: 'spl-br-02',
    name: 'Baradari Road Field Unit #2 (Sumitomo Z2C)',
    assignedTech: 'Hamza Tariq & Naveed',
    primaryArea: 'Baradari Road',
    aliasAreas: ['Baradari Road', 'Bara Dari', 'Tariq Road'],
    maxRatedArcs: 3500,
    currentArcCount: 2950,
    baseCleaveAngleDeg: 0.85,
    cleaverModel: 'FC-6S Rotary Cleaver',
    cleaverBladePosition: 14,
    calibrationCurrentMa: 16.0,
    batteryHealthPct: 78
  },
  {
    id: 'spl-vr-03',
    name: 'Vandala Industrial Trunk #3 (Inno View 7)',
    assignedTech: 'Imran Sadiq Team',
    primaryArea: 'Vandala Road',
    aliasAreas: ['Vandala Road', 'Wandala Road', 'Zia Town'],
    maxRatedArcs: 4500,
    currentArcCount: 1200,
    baseCleaveAngleDeg: 0.35,
    cleaverModel: 'V7 High Precision Diamond',
    cleaverBladePosition: 3,
    calibrationCurrentMa: 14.8,
    batteryHealthPct: 95
  },
  {
    id: 'spl-jm-04',
    name: 'Jia Musa Rapid Response Unit #4 (DVP-740)',
    assignedTech: 'Kashif Ali & Asad',
    primaryArea: 'Jia Musa',
    aliasAreas: ['Jia Musa', 'Farrukhabad'],
    maxRatedArcs: 3000,
    currentArcCount: 2850,
    baseCleaveAngleDeg: 1.25,
    cleaverModel: 'DVP-105 Cleaver',
    cleaverBladePosition: 12,
    calibrationCurrentMa: 17.5,
    batteryHealthPct: 65
  },
  {
    id: 'spl-sp-05',
    name: 'Saeed Park Highway Spur #5 (Fujikura 70S)',
    assignedTech: 'Zubair Ahmad Team',
    primaryArea: 'Saeed Park',
    aliasAreas: ['Saeed Park', 'Rehman Park'],
    maxRatedArcs: 4000,
    currentArcCount: 2100,
    baseCleaveAngleDeg: 0.60,
    cleaverModel: 'CT30 Rotary Cleaver',
    cleaverBladePosition: 8,
    calibrationCurrentMa: 15.4,
    batteryHealthPct: 84
  },
  {
    id: 'spl-ot-06',
    name: 'Main Bazaar Commercial Kit #6 (Skycom T-208H)',
    assignedTech: 'Faisal Abbasi & Team',
    primaryArea: 'Main Bazaar',
    aliasAreas: ['Main Bazaar', 'Commercial Market'],
    maxRatedArcs: 3000,
    currentArcCount: 2200,
    baseCleaveAngleDeg: 0.70,
    cleaverModel: 'Skycom High Precision',
    cleaverBladePosition: 9,
    calibrationCurrentMa: 15.8,
    batteryHealthPct: 80
  }
];

let selectedSplicerId = 'spl-st-01';
let simulatedArcCount = null; // number | null

// Guard helpers: strict numeric parsing (Urdu/Arabic digits folded,
// bool/array/hex/object coercion rejected) so an invalid field reading
// can never certify a healthy splice, route or duct.
function foldWide(s) {
  return String(s ?? '').replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/　/g, ' ');
}
function safeGet(o, k) { try { return o?.[k]; } catch { return undefined; } }
function canonWord(v) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  return foldWide(v).replace(/ـ/g, '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.。]+$/, '').trim();
}
function canonId(v) { return canonWord(v).replace(/\s+/g, ''); }
function isPlaceholderText(v) {
  const s = canonWord(v);
  if (!s) return true;
  if (/[؀-ۿ]/.test(s)) return false; // Urdu/Arabic name is never a placeholder
  if (/^-+$/.test(s)) return true;
  const toks = s.split(/[\s\/\\|,;:+_-]+/).filter(Boolean);
  if (toks.length === 1) return ['unknown', 'none', 'null', 'nil', 'tbd', 'na', '?', 'missing', 'blank', 'empty'].includes(toks[0]);
  const ph = new Set(['n', 'a', 'na', 'unknown', 'none', 'null', 'nil', 'tbd', '?', 'not', 'available', 'no', 'data', 'missing', 'blank', 'empty']);
  return toks.length > 1 && toks.every((t) => ph.has(t));
}
function areaOf(c) {
  let a = safeGet(c, 'area');
  if (isPlaceholderText(a)) a = safeGet(c, 'mohalla');
  return isPlaceholderText(a) ? '' : canonWord(a);
}
function monthCanon(v) {
  const s = foldWide(v ?? '').replace(/ـ/g, '').trim();
  const m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = m[3] === undefined ? 1 : +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}`;
}
function dateCanon(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const s = foldWide(v ?? '').replace(/ـ/g, '').trim();
  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function strictNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = foldWide(v).replace(/ـ/g, '').trim()
    .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/٫/g, '.').replace(/[٬,]/g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
function strictMoney(v) {
  const n = strictNum(v);
  return n !== null && n >= 0 ? n : null;
}
const STATUS_WORDS = ['active', 'offline', 'archived', 'deleted', 'removed', 'voided', 'void', 'cancelled', 'canceled'];
function canonStatus(v) {
  const s = canonWord(v);
  if (!s || isPlaceholderText(s)) return '';
  const compact = s.replace(/[\s\-_\/|.]+/g, '');
  if (STATUS_WORDS.includes(compact)) return compact;
  const present = STATUS_WORDS.filter((w) => compact.includes(w));
  const roots = new Set(present.map((w) => w.startsWith('void') ? 'void' : w.startsWith('cancel') ? 'cancel' : w));
  if (roots.size > 1) return '__ambiguous__'; // exact form first; ambiguous form rejected, never guessed
  return s;
}
function statusWord(c) {
  for (const k of ['manualStatus', 'serviceStatus', 'status']) {
    const raw = safeGet(c, k);
    if (isPlaceholderText(raw)) continue;
    const s = canonStatus(raw);
    if (s) return s;
  }
  return '';
}
function flagWord(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  const s = canonWord(v);
  if (['true', 'yes', '1'].includes(s)) return true;
  if (['false', 'no', '0'].includes(s)) return false;
  return null;
}
function isArchivedCust(c) {
  if (flagWord(safeGet(c, 'archived')) === true) return true;
  return ['manualStatus', 'serviceStatus', 'status']
    .some((k) => ['archived', 'deleted', 'removed'].includes(canonStatus(safeGet(c, k))));
}
function dedupeCustomers(list) {
  const seen = new Set(); const out = [];
  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    let rawId;
    try { rawId = c.id; } catch { continue; } // throwing getter: this record alone drops
    const id = canonId(rawId);
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    out.push(c); // first recorded shape preserved, canonical key only for matching
  }
  return out;
}
function isVoidedBill(b) {
  const v = safeGet(b, 'voided') ?? safeGet(b, 'isVoided');
  if (flagWord(v) === true) return true;
  return ['voided', 'void', 'cancelled', 'canceled'].includes(canonStatus(safeGet(b, 'status')));
}

let simulatedCleaveAngle = null; // number (0.1 - 3.5) | null
let simulatedCalibCurrent = null; // number (13.0 - 19.0) | null

export function getSplicerSelectedUnit() {
  return selectedSplicerId;
}

export function setSplicerSelectedUnit(unitId) {
  const found = SHAHDARA_SPLICER_UNITS.find((u) => canonId(u.id) === canonId(unitId));
  if (found) selectedSplicerId = found.id;
}

export function getSplicerArcCount() {
  return simulatedArcCount;
}

export function setSplicerArcCount(val) {
  if (val === null || val === undefined || val === '') {
    simulatedArcCount = null;
    return;
  }
  const parsed = strictNum(val);
  if (parsed !== null && parsed >= 0 && parsed <= 6000) {
    simulatedArcCount = Math.round(parsed);
  } else {
    simulatedArcCount = null;
  }
}

export function getSplicerCleaveAngle() {
  return simulatedCleaveAngle;
}

export function setSplicerCleaveAngle(val) {
  if (val === null || val === undefined || val === '') {
    simulatedCleaveAngle = null;
    return;
  }
  const parsed = strictNum(val);
  if (parsed !== null && parsed >= 0.1 && parsed <= 3.5) {
    simulatedCleaveAngle = Math.round(parsed * 100) / 100;
  } else {
    simulatedCleaveAngle = null;
  }
}

export function getSplicerCalibCurrent() {
  return simulatedCalibCurrent;
}

export function setSplicerCalibCurrent(val) {
  if (val === null || val === undefined || val === '') {
    simulatedCalibCurrent = null;
    return;
  }
  const parsed = strictNum(val);
  if (parsed !== null && parsed >= 13.0 && parsed <= 19.0) {
    simulatedCalibCurrent = Math.round(parsed * 10) / 10;
  } else {
    simulatedCalibCurrent = null;
  }
}

/**
 * Calculates electrode degradation wear index, plasma discharge instability,
 * estimated insertion loss, and tensile proof strength.
 */
export function calculateElectrodeDynamics(splicerUnit, opts = {}) {
  const arcCount = safeGet(opts, 'arcCount');
  const cleaveAngleDeg = safeGet(opts, 'cleaveAngleDeg');
  const calibCurrentMa = safeGet(opts, 'calibCurrentMa');
  const totalBilledRevenue = safeGet(opts, 'totalBilledRevenue') ?? 0;
  const unit = splicerUnit || SHAHDARA_SPLICER_UNITS[0];
  const maxRatedArcs = strictNum(safeGet(unit, 'maxRatedArcs')) > 0 ? strictNum(safeGet(unit, 'maxRatedArcs')) : 4000;
  const rawArcs = arcCount !== null && arcCount !== undefined ? strictNum(arcCount) : strictNum(safeGet(unit, 'currentArcCount'));
  const rawAngle = cleaveAngleDeg !== null && cleaveAngleDeg !== undefined ? strictNum(cleaveAngleDeg) : strictNum(safeGet(unit, 'baseCleaveAngleDeg'));
  const rawCurrent = calibCurrentMa !== null && calibCurrentMa !== undefined ? strictNum(calibCurrentMa) : strictNum(safeGet(unit, 'calibrationCurrentMa'));
  const invalidReading = rawArcs === null || rawArcs < 0 || rawArcs > 20000
    || rawAngle === null || rawAngle < 0 || rawAngle > 10
    || rawCurrent === null || rawCurrent <= 0 || rawCurrent > 30;
  // Fail-side values for maths/rendering: invalid evidence reads as a
  // worn-out kit needing a re-cleave, never as a pristine splice.
  // Absurd readings clamp to the fail-side display bound; verdict stays CRITICAL.
  const effectiveArcs = rawArcs === null || rawArcs < 0 || rawArcs > 20000 ? maxRatedArcs : rawArcs;
  const effectiveAngle = rawAngle === null || rawAngle < 0 || rawAngle > 10 ? 3.5 : rawAngle;
  const effectiveCurrent = rawCurrent === null || rawCurrent <= 0 || rawCurrent > 30 ? 19 : rawCurrent;

  // Electrode wear percentage
  const wearPct = Math.max(0, Math.min(100, Math.round((effectiveArcs / maxRatedArcs) * 100)));
  const remainingArcs = Math.max(0, maxRatedArcs - effectiveArcs);

  // Plasma arc stability score (100% is pristine, falls as tips oxidize and round)
  const arcStabilityPct = Math.max(20, Math.round(100 - (wearPct * 0.72)));

  // Optical insertion loss modeling:
  // Base singlemode core alignment loss: 0.015 dB
  // Wear penalty: up to ~0.045 dB
  // Cleave angle mismatch penalty: non-linear above 0.5 degrees
  const baseLoss = 0.015;
  const wearPenalty = 0.045 * (wearPct / 100);
  const excessAngle = Math.max(0, effectiveAngle - 0.5);
  const anglePenalty = 0.075 * Math.pow(excessAngle, 1.55);

  // Current calibration offset penalty
  let currentPenalty = 0;
  if (effectiveCurrent > 16.5 || effectiveCurrent < 14.2) {
    currentPenalty = Math.abs(effectiveCurrent - 15.0) * 0.008;
  }

  const estimatedLossDb = Math.round((baseLoss + wearPenalty + anglePenalty + currentPenalty) * 1000) / 1000;

  // Mechanical tensile proof strength (standard 1.96N proof test):
  const tensileProofN = Math.round(Math.max(0.75, 2.25 - (wearPct / 100) * 0.85 - excessAngle * 0.28) * 100) / 100;

  // Cleave end-face quality rating
  let cleaveRating = invalidReading ? 'Invalid reading — re-check' : 'Excellent (< 0.5°)';
  if (effectiveAngle > 1.8) cleaveRating = 'Reject / Re-cleave (> 1.8°)';
  else if (effectiveAngle > 1.0) cleaveRating = 'Sub-optimal (> 1.0°)';
  else if (effectiveAngle > 0.5) cleaveRating = 'Acceptable (0.5° - 1.0°)';

  // Status and failure risk classification
  let status = 'OPTIMAL';
  let statusLabel = 'High Quality Splice';
  let badgeClass = 'badge-success';
  let riskFactor = 0;

  if (invalidReading || wearPct >= 85 || effectiveAngle >= 1.6 || estimatedLossDb >= 0.10) {
    status = 'CRITICAL';
    statusLabel = invalidReading ? 'Invalid Reading — Re-check Splicer' : 'Electrode Replace / Re-cleave Due';
    badgeClass = 'badge-danger';
    riskFactor = 1.0;
  } else if (wearPct >= 68 || effectiveAngle >= 0.9 || estimatedLossDb >= 0.05) {
    status = 'ELEVATED';
    statusLabel = 'Wear Advisory & Calibration Due';
    badgeClass = 'badge-warning';
    riskFactor = 0.35;
  }

  const atRiskRevenue = Math.round((strictMoney(totalBilledRevenue) ?? 0) * riskFactor);

  return {
    unit,
    effectiveArcs,
    effectiveAngle,
    effectiveCurrent,
    wearPct,
    remainingArcs,
    arcStabilityPct,
    estimatedLossDb,
    tensileProofN,
    cleaveRating,
    status,
    statusLabel,
    badgeClass,
    atRiskRevenue,
    invalidReading
  };
}

/**
 * Normalizes text string for fuzzy / case-insensitive area matching.
 */
function normalizeText(txt) {
  return canonWord(txt);
}

/**
 * Calculates comprehensive fusion splicer diagnostics across all Shahdara kits.
 */
export function calculateFusionSplicerMetrics(state, options = {}) {
  const unitIdRaw = safeGet(options, 'unitId') ?? selectedSplicerId;
  const unitId = SHAHDARA_SPLICER_UNITS.find((u) => canonId(u.id) === canonId(unitIdRaw))?.id || unitIdRaw;
  const arcCountOverride = safeGet(options, 'arcCountOverride') ?? simulatedArcCount;
  const cleaveAngleOverride = safeGet(options, 'cleaveAngleOverride') ?? simulatedCleaveAngle;
  const calibCurrentOverride = safeGet(options, 'calibCurrentOverride') ?? simulatedCalibCurrent;
  const referenceDate = safeGet(options, 'referenceDate') ?? '2026-10-16';
  const rawCustomers = safeGet(state, 'customers');
  const rawBills = safeGet(state, 'bills');
  const customers = dedupeCustomers(Array.isArray(rawCustomers) ? rawCustomers : []);
  const bills = Array.isArray(rawBills) ? rawBills : [];

  const unitEvaluations = SHAHDARA_SPLICER_UNITS.map((unit) => {
    const areaAliases = unit.aliasAreas.map(normalizeText);

    // Find linked subscribers
    const matchedCustomers = customers.filter((c) => {
      const cArea = areaOf(c);
      if (!cArea) return false;
      return areaAliases.some((alias) => cArea === alias
        || (cArea.length >= 3 && (cArea.includes(alias) || alias.includes(cArea))));
    });

    const activeSubscribers = matchedCustomers.filter((c) => !isArchivedCust(c) && !['offline', '__ambiguous__'].includes(statusWord(c)));
    const subscriberCount = matchedCustomers.length;
    const activeCount = activeSubscribers.length;

    // Monthly revenue snapshot
    const refMonth = monthCanon(referenceDate instanceof Date ? dateCanon(referenceDate) : referenceDate) || '2026-10';
    let corridorBilled = 0;
    matchedCustomers.forEach((c) => {
      const b = bills.find((bill) => bill && typeof bill === 'object'
        && canonId(safeGet(bill, 'customerId')) === canonId(safeGet(c, 'id'))
        && monthCanon(safeGet(bill, 'month')) === refMonth && !isVoidedBill(bill)
        && strictMoney(safeGet(bill, 'amount')) !== null);
      if (b) {
        corridorBilled += strictMoney(safeGet(b, 'amount'));
      } else {
        corridorBilled += (strictMoney(safeGet(c, 'planRate')) ?? 2200);
      }
    });

    const isSelected = unit.id === unitId;
    const arcs = isSelected && arcCountOverride !== null && arcCountOverride !== undefined
      ? arcCountOverride
      : unit.currentArcCount;
    const angle = isSelected && cleaveAngleOverride !== null && cleaveAngleOverride !== undefined
      ? cleaveAngleOverride
      : unit.baseCleaveAngleDeg;
    const current = isSelected && calibCurrentOverride !== null && calibCurrentOverride !== undefined
      ? calibCurrentOverride
      : unit.calibrationCurrentMa;

    const dynamics = calculateElectrodeDynamics(unit, {
      arcCount: arcs,
      cleaveAngleDeg: angle,
      calibCurrentMa: current,
      activeSubscribers: activeCount > 0 ? activeCount : 30,
      totalBilledRevenue: corridorBilled
    });

    return {
      unit,
      isSelected,
      matchedCustomerCount: subscriberCount,
      activeCustomerCount: activeCount,
      billedRevenue: corridorBilled,
      dynamics
    };
  });

  const selectedEvaluation = unitEvaluations.find((e) => e.unit.id === unitId) || unitEvaluations[0];

  let totalKits = SHAHDARA_SPLICER_UNITS.length;
  let totalBilledRevenue = 0;
  let totalAtRiskRevenue = 0;
  let criticalKitsCount = 0;
  let elevatedKitsCount = 0;
  let optimalKitsCount = 0;

  unitEvaluations.forEach((ue) => {
    totalBilledRevenue += ue.billedRevenue;
    totalAtRiskRevenue += ue.dynamics.atRiskRevenue;

    if (ue.dynamics.status === 'CRITICAL') criticalKitsCount++;
    else if (ue.dynamics.status === 'ELEVATED') elevatedKitsCount++;
    else optimalKitsCount++;
  });

  return {
    selectedUnit: selectedEvaluation.unit,
    selectedDynamics: selectedEvaluation.dynamics,
    selectedEvaluation,
    unitEvaluations,
    summary: {
      totalKits,
      totalBilledRevenue,
      totalAtRiskRevenue,
      criticalKitsCount,
      elevatedKitsCount,
      optimalKitsCount
    }
  };
}

/**
 * Pure SVG Renderer for Splicer Core Alignment & Electrode Wear Loss Curve.
 */
export function renderFusionSplicerSvg(data, options = {}) {
  if (!data || !data.selectedDynamics) {
    return `<div class="chart-empty-state"><p>No fusion splicer telemetry recorded for this kit.</p></div>`;
  }

  const { selectedDynamics, selectedUnit } = data;
  const d = selectedDynamics;
  const isCompact = options.compact === true;

  const width = isCompact ? 360 : 780;
  const height = isCompact ? 220 : 360;

  const statusColor = d.status === 'CRITICAL' ? '#ef4444' : d.status === 'ELEVATED' ? '#f59e0b' : '#10b981';
  const statusBg = d.status === 'CRITICAL' ? 'rgba(239, 68, 68, 0.15)' : d.status === 'ELEVATED' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)';

  if (isCompact) {
    // Compact preview card version for main dashboard view
    const arcPercent = Math.min(100, d.wearPct);
    const gaugeStrokeDash = Math.round((arcPercent / 100) * 283);

    return `
      <div class="chart-top-bar">
        <span class="chart-top-bar-title">${selectedUnit.name.split('(')[0].trim()}</span>
        <span class="chart-top-bar-pill" style="color:${statusColor};background:${statusBg};">${d.status}</span>
      </div>
      <svg class="chart-svg splicer-svg compact-svg" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fusion Splicer Electrode Wear Gauge">
        <rect width="${width}" height="${height}" rx="8" fill="var(--surface, #ffffff)" />


        <!-- Semicircular Arc Gauge -->
        <g transform="translate(180, 115)">
          <path d="M -90 0 A 90 90 0 0 1 90 0" fill="none" stroke="var(--border, #e2e8f0)" stroke-width="14" stroke-linecap="round" />
          <path d="M -90 0 A 90 90 0 0 1 90 0" fill="none" stroke="${statusColor}" stroke-width="14" stroke-linecap="round" stroke-dasharray="283" stroke-dashoffset="${Math.max(0, 283 - gaugeStrokeDash)}" />
          
          <text x="0" y="-12" font-size="24" font-weight="800" fill="var(--ink, #182e2a)" text-anchor="middle">${d.estimatedLossDb} dB</text>
          <text x="0" y="8" font-size="10" fill="var(--muted, #64748b)" text-anchor="middle">Splice Loss (${d.effectiveAngle}° cleave)</text>
          <text x="0" y="24" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">${d.effectiveArcs} / ${selectedUnit.maxRatedArcs} Arcs (${d.wearPct}% wear)</text>
        </g>

        <!-- Mini Stats -->
        <g transform="translate(16, 175)">
          <rect x="0" y="0" width="102" height="34" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
          <text x="51" y="14" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">Arc Stability</text>
          <text x="51" y="28" font-size="11" font-weight="700" fill="var(--ink, #182e2a)" text-anchor="middle">${d.arcStabilityPct}%</text>

          <rect x="112" y="0" width="102" height="34" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
          <text x="163" y="14" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">Tensile Proof</text>
          <text x="163" y="28" font-size="11" font-weight="700" fill="var(--ink, #182e2a)" text-anchor="middle">${d.tensileProofN} N</text>

          <rect x="224" y="0" width="104" height="34" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
          <text x="276" y="14" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">Remaining Arcs</text>
          <text x="276" y="28" font-size="11" font-weight="700" fill="${d.remainingArcs < 500 ? '#ef4444' : '#10b981'}" text-anchor="middle">${d.remainingArcs}</text>
        </g>
      </svg>
    `;
  }

  // Full High-Detail Modal SVG with Fiber Core Alignment & Arc Plasma Glow + Degradation Curve
  return `
    <svg class="chart-svg splicer-svg full-svg" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fusion Splicer Core Alignment & Arc Degradation Diagram">
      <defs>
        <radialGradient id="arcPlasmaGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9" />
          <stop offset="40%" stop-color="#60a5fa" stop-opacity="0.6" />
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.0" />
        </radialGradient>
      </defs>

      <rect width="${width}" height="${height}" rx="10" fill="var(--surface, #ffffff)" stroke="var(--border, #e2e8f0)" />

      <!-- Title & Header Bar -->
      <text x="24" y="32" font-size="15" font-weight="800" fill="var(--ink, #182e2a)">${selectedUnit.name} - Arc Plasma Telemetry</text>
      <text x="24" y="49" font-size="11" fill="var(--muted, #64748b)">Tech: ${selectedUnit.assignedTech} | Cleaver: ${selectedUnit.cleaverModel} | Battery: ${selectedUnit.batteryHealthPct}%</text>
      
      <rect x="${width - 130}" y="18" width="106" height="24" rx="5" fill="${statusBg}" />
      <text x="${width - 77}" y="34" font-size="11" font-weight="800" fill="${statusColor}" text-anchor="middle">${d.status}</text>

      <!-- SECTION 1: Fiber Core V-Groove Alignment View (Y: 65 to 155) -->
      <g transform="translate(24, 65)">
        <text x="0" y="14" font-size="12" font-weight="700" fill="var(--ink, #182e2a)">Dual-Camera Optical Alignment &amp; Arc Discharge Chamber</text>

        <!-- Splicer chamber frame -->
        <rect x="0" y="24" width="732" height="66" rx="6" fill="var(--bg-soft, #0f172a)" />

        <!-- Top & Bottom Electrodes (Tungsten) -->
        <polygon points="356,26 376,26 366,42" fill="#94a3b8" />
        <polygon points="356,88 376,88 366,72" fill="#94a3b8" />

        <!-- Arc Plasma Glow -->
        <circle cx="366" cy="57" r="26" fill="url(#arcPlasmaGlow)" />

        <!-- Left Fiber Cladding (125µm) & Core (9µm) -->
        <rect x="30" y="49" width="330" height="16" fill="#cbd5e1" opacity="0.85" rx="2" />
        <rect x="30" y="55" width="330" height="4" fill="#38bdf8" />

        <!-- Right Fiber Cladding & Core with Cleave Angle Cut -->
        ${(() => {
          const cutOffset = (d.effectiveAngle / 3.0) * 8;
          return `
            <polygon points="372,49 690,49 690,65 ${372 + cutOffset},65" fill="#cbd5e1" opacity="0.85" />
            <polygon points="372,55 690,55 690,59 ${372 + cutOffset * 0.5},59" fill="#38bdf8" />
          `;
        })()}

        <!-- Fiber Alignment labels -->
        <text x="50" y="44" font-size="9" fill="#94a3b8">Left SMF-28 Fiber</text>
        <text x="670" y="44" font-size="9" fill="#94a3b8" text-anchor="end">Right Field Drop Fiber</text>
        <text x="366" y="20" font-size="9" font-weight="700" fill="#38bdf8" text-anchor="middle">Arc Gap (${d.effectiveCurrent} mA)</text>
      </g>

      <!-- SECTION 2: Splice Loss vs Electrode Arc Wear Curve (Y: 175 to 305) -->
      <g transform="translate(24, 175)">
        <text x="0" y="14" font-size="12" font-weight="700" fill="var(--ink, #182e2a)">Insertion Loss Horizon vs Arc Count &amp; Cleave Degradation</text>

        <!-- Chart Grid Lines -->
        <line x1="40" y1="26" x2="732" y2="26" stroke="var(--border, #e2e8f0)" stroke-dasharray="3,3" />
        <line x1="40" y1="56" x2="732" y2="56" stroke="var(--border, #e2e8f0)" stroke-dasharray="3,3" />
        <line x1="40" y1="86" x2="732" y2="86" stroke="var(--border, #e2e8f0)" stroke-dasharray="3,3" />
        <line x1="40" y1="110" x2="732" y2="110" stroke="var(--border, #cbd5e1)" />

        <!-- Y-Axis labels (Loss dB) -->
        <text x="32" y="29" font-size="9" fill="var(--muted, #64748b)" text-anchor="end">0.15dB</text>
        <text x="32" y="59" font-size="9" fill="var(--muted, #64748b)" text-anchor="end">0.10dB</text>
        <text x="32" y="89" font-size="9" fill="var(--muted, #64748b)" text-anchor="end">0.05dB</text>
        <text x="32" y="113" font-size="9" fill="var(--muted, #64748b)" text-anchor="end">0.00dB</text>

        <!-- Critical Loss Threshold (0.10 dB) -->
        <line x1="40" y1="56" x2="732" y2="56" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="5,4" />
        <text x="732" y="52" font-size="9" font-weight="700" fill="#ef4444" text-anchor="end">ITU-T Max Splice Loss Cap (0.10 dB)</text>

        <!-- Curve points -->
        ${(() => {
          const points = [];
          const numSteps = 16;
          for (let i = 0; i <= numSteps; i++) {
            const t = i / numSteps;
            const x = 40 + t * 692;
            const simWear = t * 100;
            const lossVal = 0.015 + 0.045 * t + 0.075 * Math.pow(Math.max(0, d.effectiveAngle - 0.5), 1.55);
            const clampedLoss = Math.min(0.15, lossVal);
            const y = Math.max(26, 110 - (clampedLoss / 0.15) * 84);
            points.push({ x, y });
          }

          const pathD = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          const currentX = 40 + (d.wearPct / 100) * 692;
          const currentY = Math.max(26, 110 - (Math.min(0.15, d.estimatedLossDb) / 0.15) * 84);

          return `
            <path d="${pathD}" fill="none" stroke="${statusColor}" stroke-width="2.5" />
            <circle cx="${currentX}" cy="${currentY}" r="5" fill="${statusColor}" stroke="#ffffff" stroke-width="2" />
            <rect x="${Math.min(610, Math.max(40, currentX - 50))}" y="${currentY - 24}" width="100" height="18" rx="3" fill="var(--ink, #182e2a)" opacity="0.85" />
            <text x="${Math.min(660, Math.max(90, currentX))}" y="${currentY - 12}" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">${d.estimatedLossDb} dB (${d.wearPct}%)</text>
          `;
        })()}

        <!-- X-Axis Labels -->
        <text x="40" y="124" font-size="9" fill="var(--muted, #64748b)">0 Arcs (New)</text>
        <text x="386" y="124" font-size="9" fill="var(--muted, #64748b)" text-anchor="middle">50% Rated Arcs</text>
        <text x="732" y="124" font-size="9" fill="var(--muted, #64748b)" text-anchor="end">${selectedUnit.maxRatedArcs} Arcs (EoL)</text>
      </g>

      <!-- Bottom Summary Metric Badges (Y: 316 to 348) -->
      <g transform="translate(24, 316)">
        <rect x="0" y="0" width="138" height="32" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
        <text x="10" y="14" font-size="8.5" fill="var(--muted, #64748b)">Cleave Quality:</text>
        <text x="10" y="26" font-size="10.5" font-weight="700" fill="var(--ink, #182e2a)">${d.effectiveAngle}° (${d.cleaveRating.split(' ')[0]})</text>

        <rect x="146" y="0" width="138" height="32" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
        <text x="156" y="14" font-size="8.5" fill="var(--muted, #64748b)">Plasma Stability:</text>
        <text x="156" y="26" font-size="11" font-weight="700" fill="var(--ink, #182e2a)">${d.arcStabilityPct}% stable</text>

        <rect x="292" y="0" width="138" height="32" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
        <text x="302" y="14" font-size="8.5" fill="var(--muted, #64748b)">Tensile Proof:</text>
        <text x="302" y="26" font-size="11" font-weight="700" fill="var(--ink, #182e2a)">${d.tensileProofN} N</text>

        <rect x="438" y="0" width="138" height="32" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
        <text x="448" y="14" font-size="8.5" fill="var(--muted, #64748b)">Remaining Life:</text>
        <text x="448" y="26" font-size="11" font-weight="700" fill="${d.remainingArcs < 500 ? '#ef4444' : '#10b981'}">${d.remainingArcs} arcs</text>

        <rect x="584" y="0" width="148" height="32" rx="4" fill="var(--bg-soft, #f8fafc)" stroke="var(--border, #e2e8f0)" />
        <text x="594" y="14" font-size="8.5" fill="var(--muted, #64748b)">At-Risk Revenue:</text>
        <text x="594" y="26" font-size="11" font-weight="700" fill="${d.atRiskRevenue > 0 ? '#ef4444' : '#10b981'}">${formatPKR(d.atRiskRevenue)}</text>
      </g>
    </svg>
  `;
}

/**
 * Generates plain-text dispatch/briefing report for maintenance technicians.
 */
export function generateFusionSplicerReport(data, referenceDate = '2026-10-16') {
  if (!data || !data.selectedDynamics) return 'No fusion splicer telemetry available.';

  const { selectedUnit, selectedDynamics, summary, unitEvaluations } = data;
  const d = selectedDynamics;

  let out = '';
  out += '========================================================================\n';
  out += '   SHAHDARA FTTH FUSION SPLICER ELECTRODE WEAR & ARC DIAGNOSTICS AUDIT\n';
  out += `   Generated: ${dateCanon(referenceDate) || '2026-10-16'} PKT | Target Unit: ${selectedUnit.name}\n`;
  out += '========================================================================\n\n';

  out += '1. SPLICER KIT PROFILE & HARDWARE SPECIFICATIONS:\n';
  out += `   - Kit Identifier: ${selectedUnit.id}\n`;
  out += `   - Assigned Field Team: ${selectedUnit.assignedTech}\n`;
  out += `   - Operational Sector: ${selectedUnit.primaryArea}\n`;
  out += `   - Cleaver Hardware Model: ${selectedUnit.cleaverModel} (Blade Pos: ${selectedUnit.cleaverBladePosition})\n`;
  out += `   - Splicer Arc Discharge Limit: ${selectedUnit.maxRatedArcs} arcs\n`;
  out += `   - Battery Health Index: ${selectedUnit.batteryHealthPct}%\n\n`;

  out += '2. ARC DISCHARGE TELEMETRY & SPLICE INSERTION LOSS:\n';
  out += `   - Cumulative Arc Count: ${d.effectiveArcs} arcs\n`;
  out += `   - Remaining Usable Arcs: ${d.remainingArcs} arcs\n`;
  out += `   - Electrode Wear Index: ${d.wearPct}%\n`;
  out += `   - Plasma Arc Discharge Stability: ${d.arcStabilityPct}%\n`;
  out += `   - Cleave End-Face Angle: ${d.effectiveAngle}° (${d.cleaveRating})\n`;
  out += `   - Splicer Arc Calibration Current: ${d.effectiveCurrent} mA\n`;
  out += `   - Estimated Splice Insertion Loss: ${d.estimatedLossDb} dB\n`;
  out += `   - Mechanical Tensile Proof-Test: ${d.tensileProofN} N (Standard 1.96N)\n`;
  out += `   - Operational Maintenance Status: [ ${d.status} ] - ${d.statusLabel}\n`;
  out += `   - Monthly Corridor Revenue: ${formatPKR(data.selectedEvaluation.billedRevenue)}\n`;
  out += `   - High-Loss At-Risk Revenue: ${formatPKR(d.atRiskRevenue)}\n\n`;

  out += '3. SHAHDARA SPLICER FLEET REGISTER SUMMARY:\n';
  out += `   - Monitored Splicer Kits: ${summary.totalKits}\n`;
  out += `   - Health Breakdown: ${summary.optimalKitsCount} Optimal, ${summary.elevatedKitsCount} Elevated, ${summary.criticalKitsCount} Critical\n`;
  out += `   - Total Network Billed Revenue: ${formatPKR(summary.totalBilledRevenue)}\n`;
  out += `   - Total High-Attenuation At-Risk Revenue: ${formatPKR(summary.totalAtRiskRevenue)}\n\n`;

  out += '   Fleet Comparison Table:\n';
  out += '   ---------------------------------------------------------------------\n';
  out += '   Unit ID    | Sector            | Arcs (Wear%) | Cleave | Loss  | Status\n';
  out += '   ---------------------------------------------------------------------\n';
  unitEvaluations.forEach((ue) => {
    const dyn = ue.dynamics;
    const padId = ue.unit.id.padEnd(10, ' ');
    const padArea = ue.unit.primaryArea.padEnd(17, ' ');
    const padArcs = `${dyn.effectiveArcs} (${dyn.wearPct}%)`.padEnd(14, ' ');
    const padCleave = `${dyn.effectiveAngle}°`.padEnd(8, ' ');
    const padLoss = `${dyn.estimatedLossDb}dB`.padEnd(7, ' ');
    out += `   ${padId} | ${padArea} | ${padArcs} | ${padCleave} | ${padLoss} | ${dyn.status}\n`;
  });
  out += '   ---------------------------------------------------------------------\n\n';

  out += '4. TECHNICIAN ACTION DIRECTIVES:\n';
  if (d.status === 'CRITICAL') {
    out += '   [URGENT] High electrode wear or cleave angle causing unacceptable fiber attenuation.\n';
    out += '   - Action 1: Replace electrode pair immediately using spares kit (Inventory Category: Field Tools).\n';
    out += '   - Action 2: Rotate cleaver diamond blade to next rotary position (current: pos ' + selectedUnit.cleaverBladePosition + ').\n';
    out += '   - Action 3: Perform arc calibration with clean SMF-28 fiber sample before next field joint closure.\n';
  } else if (d.status === 'ELEVATED') {
    out += '   [ATTENTION] Splicer electrodes approaching maintenance advisory threshold.\n';
    out += '   - Clean V-grooves and mirrors with 99% isopropyl alcohol (IPA).\n';
    out += '   - Run electrode stabilization arc cycle.\n';
  } else {
    out += '   [HEALTHY] Splicer kit operating at optimal low-loss optical fusion benchmarks.\n';
    out += '   - Keep cleaver dust-free and maintain battery charging cycle.\n';
  }

  return out;
}

/**
 * Wires the interactive modal dialog for fusion splicer diagnostics.
 */
export function setupFusionSplicerModal(state, options = {}) {
  const {
    referenceDate = '2026-10-16',
    onFilterArea,
    onToast,
    clipboard
  } = options;

  if (typeof document === 'undefined') return;

  const modal = document.getElementById('dashboardSplicerModal');
  const openBtn = document.getElementById('dashboardOpenSplicerModalBtn');
  const closeBtn = document.getElementById('dashboardSplicerModalCloseBtn');

  const unitSelect = document.getElementById('splicerUnitSelect');
  const arcSlider = document.getElementById('splicerArcSlider');
  const arcVal = document.getElementById('splicerArcVal');
  const angleSlider = document.getElementById('splicerAngleSlider');
  const angleVal = document.getElementById('splicerAngleVal');
  const resetBtn = document.getElementById('splicerResetSimBtn');

  const kpiUnitName = document.getElementById('splicerKpiUnitName');
  const kpiLoss = document.getElementById('splicerKpiLoss');
  const kpiTensile = document.getElementById('splicerKpiTensile');
  const kpiStatusBadge = document.getElementById('splicerStatusBadge');
  const kpiRevenueRisk = document.getElementById('splicerKpiRevenueRisk');

  const chartWrap = document.getElementById('splicerModalChartWrap');
  const tableBody = document.getElementById('splicerUnitsTableBody');

  const filterAreaBtn = document.getElementById('splicerFilterAreaBtn');
  const copyBtn = document.getElementById('dashboardCopySplicerReportBtn');

  function refreshModalContent() {
    const data = calculateFusionSplicerMetrics(state, {
      unitId: selectedSplicerId,
      arcCountOverride: simulatedArcCount,
      cleaveAngleOverride: simulatedCleaveAngle,
      calibCurrentOverride: simulatedCalibCurrent,
      referenceDate
    });

    const d = data.selectedDynamics;
    const unit = data.selectedUnit;

    if (kpiUnitName) {
      kpiUnitName.textContent = `${unit.name.split('(')[0].trim()} (${d.wearPct}% wear)`;
    }
    if (kpiLoss) {
      kpiLoss.textContent = `${d.estimatedLossDb} dB (${d.effectiveAngle}° cleave)`;
    }
    if (kpiTensile) {
      kpiTensile.textContent = `${d.tensileProofN} N (Proof Test)`;
    }
    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = d.status;
      kpiStatusBadge.className = `sim-delta-badge ${d.badgeClass}`;
    }
    if (kpiRevenueRisk) {
      kpiRevenueRisk.textContent = `${formatPKR(d.atRiskRevenue)} at risk`;
    }

    if (chartWrap) {
      chartWrap.innerHTML = renderFusionSplicerSvg(data, { compact: false });
    }

    if (tableBody) {
      tableBody.innerHTML = data.unitEvaluations.map((ue) => {
        const dyn = ue.dynamics;
        const isCurrent = ue.unit.id === selectedSplicerId;
        const rowClass = isCurrent ? 'table-row-selected' : '';
        return `
          <tr class="${rowClass}">
            <td><strong>${ue.unit.name.split('(')[0].trim()}</strong><br><span class="dash-meta dash-meta-muted">${ue.unit.assignedTech}</span></td>
            <td>${ue.unit.primaryArea}</td>
            <td>${dyn.effectiveArcs} / ${ue.unit.maxRatedArcs} (${dyn.wearPct}%)</td>
            <td><strong>${dyn.effectiveAngle}°</strong></td>
            <td><strong>${dyn.estimatedLossDb} dB</strong></td>
            <td>${dyn.tensileProofN} N</td>
            <td><span class="sim-delta-badge ${dyn.badgeClass}">${dyn.status}</span></td>
          </tr>
        `;
      }).join('');
    }
  }

  // Populate unit select
  if (unitSelect && unitSelect.options && unitSelect.options.length === 0) {
    SHAHDARA_SPLICER_UNITS.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.name.split('(')[0].trim()} - ${u.primaryArea}`;
      if (u.id === selectedSplicerId) opt.selected = true;
      unitSelect.appendChild(opt);
    });
  }

  // Open Modal Event
  if (openBtn && !openBtn.dataset.wired) {
    openBtn.dataset.wired = 'true';
    openBtn.addEventListener('click', () => {
      if (unitSelect) unitSelect.value = selectedSplicerId;
      const initialEval = calculateFusionSplicerMetrics(state, {
        unitId: selectedSplicerId,
        referenceDate
      }).selectedDynamics;

      if (arcSlider) arcSlider.value = initialEval.effectiveArcs;
      if (arcVal) arcVal.textContent = `${initialEval.effectiveArcs} arcs`;
      if (angleSlider) angleSlider.value = initialEval.effectiveAngle;
      if (angleVal) angleVal.textContent = `${initialEval.effectiveAngle}°`;

      refreshModalContent();
      if (typeof modal.showModal === 'function') {
        try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
      } else {
        modal.setAttribute('open', '');
      }
    });
  }

  // Close Modal Event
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

  // Unit Select Change
  if (unitSelect && !unitSelect.dataset.wired) {
    unitSelect.dataset.wired = 'true';
    unitSelect.addEventListener('change', () => {
      setSplicerSelectedUnit(unitSelect.value);
      const newEval = calculateFusionSplicerMetrics(state, { unitId: unitSelect.value, referenceDate }).selectedDynamics;
      if (arcSlider) arcSlider.value = newEval.effectiveArcs;
      if (arcVal) arcVal.textContent = `${newEval.effectiveArcs} arcs`;
      if (angleSlider) angleSlider.value = newEval.effectiveAngle;
      if (angleVal) angleVal.textContent = `${newEval.effectiveAngle}°`;
      refreshModalContent();
    });
  }

  // Arc Slider Input
  if (arcSlider && !arcSlider.dataset.wired) {
    arcSlider.dataset.wired = 'true';
    arcSlider.addEventListener('input', () => {
      setSplicerArcCount(arcSlider.value);
      if (arcVal) arcVal.textContent = `${arcSlider.value} arcs`;
      refreshModalContent();
    });
  }

  // Angle Slider Input
  if (angleSlider && !angleSlider.dataset.wired) {
    angleSlider.dataset.wired = 'true';
    angleSlider.addEventListener('input', () => {
      setSplicerCleaveAngle(angleSlider.value);
      if (angleVal) angleVal.textContent = `${angleSlider.value}°`;
      refreshModalContent();
    });
  }

  // Reset Simulation Button
  if (resetBtn && !resetBtn.dataset.wired) {
    resetBtn.dataset.wired = 'true';
    resetBtn.addEventListener('click', () => {
      setSplicerArcCount(null);
      setSplicerCleaveAngle(null);
      setSplicerCalibCurrent(null);
      const resetEval = calculateFusionSplicerMetrics(state, { unitId: selectedSplicerId, referenceDate }).selectedDynamics;
      if (arcSlider) arcSlider.value = resetEval.effectiveArcs;
      if (arcVal) arcVal.textContent = `${resetEval.effectiveArcs} arcs`;
      if (angleSlider) angleSlider.value = resetEval.effectiveAngle;
      if (angleVal) angleVal.textContent = `${resetEval.effectiveAngle}°`;
      refreshModalContent();
    });
  }

  // Filter Area Button
  if (filterAreaBtn && !filterAreaBtn.dataset.wired) {
    filterAreaBtn.dataset.wired = 'true';
    filterAreaBtn.addEventListener('click', () => {
      const data = calculateFusionSplicerMetrics(state, { unitId: selectedSplicerId, referenceDate });
      if (typeof onFilterArea === 'function') {
        onFilterArea(data.selectedUnit.primaryArea);
        if (typeof modal.close === 'function') {
          try { modal.close(); } catch { modal.removeAttribute('open'); }
        } else {
          modal.removeAttribute('open');
        }
      }
    });
  }

  // Copy Briefing Report Button
  if (copyBtn && !copyBtn.dataset.wired) {
    copyBtn.dataset.wired = 'true';
    copyBtn.addEventListener('click', async () => {
      const data = calculateFusionSplicerMetrics(state, {
        unitId: selectedSplicerId,
        arcCountOverride: simulatedArcCount,
        cleaveAngleOverride: simulatedCleaveAngle,
        calibCurrentOverride: simulatedCalibCurrent,
        referenceDate
      });
      const text = generateFusionSplicerReport(data, referenceDate);
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          if (typeof onToast === 'function') onToast('Fusion splicer maintenance briefing copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy maintenance briefing.');
        }
      } else if (typeof onToast === 'function') {
        onToast('Clipboard API not available.');
      }
    });
  }
}
