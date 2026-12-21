/**
 * Shahdara ISP Billing & Network Operations - Optical Fiber Fusion Splice Core Alignment,
 * Mode Field Diameter (MFD) Mismatch & Lateral Offset QA Certification Suite
 * Standards: ITU-T G.650.1, ITU-T G.652.D, ITU-T G.657.A1/A2, Telcordia GR-765-CORE, IEC 60793-2-50
 * Area: agent3 (shahdara-forms-qa) - Tables, Forms, Receipts, QA & Metrology Certification
 */

export const SPLICE_MFD_OFFSET_STORAGE_KEY = 'shahdara_splice_mfd_offset_certs_v1';
// QA guard helpers: invalid/unknown never certifies; Urdu/fullwidth digits parse, booleans are not numbers.
// Canonical matching is for matching only (underscore/tatweel/slash join ignored); stored keys keep canonical shape.
function _norm(v){if(typeof v!=='string'&&typeof v!=='number')return '';return String(v).replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ').replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)%16)).replace(/[\u06F0-\u06F9]/g,c=>String(c.charCodeAt(0)%16)).replace(/\u066B/g,'.').replace(/\u066C/g,'').replace(/\u2212/g,'-').replace(/\u0640/g,'').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'');}
function _num(v){if(typeof v==='boolean'||v==null)return NaN;if(typeof v==='number')return Number.isFinite(v)?v:NaN;if(typeof v==='string'){const s=_norm(v).trim().replace(/,/g,'');if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s))return NaN;const n=Number(s);return Number.isFinite(n)?n:NaN;}return NaN;}
function _boolWritten(v){if(v===true||v===false||v===1||v===0)return v===true||v===1;if(typeof v!=='string'&&typeof v!=='number')return null;const t=_norm(v).trim().toLowerCase().replace(/[^a-z0-9]+/g,'');if(['true','yes','1'].includes(t))return true;if(['false','no','0'].includes(t))return false;return null;}
function _key(v){return _norm(v).trim().toUpperCase().replace(/[^A-Z0-9]/g,'');}
function _canon(v,allowed){if(typeof v!=='string'&&typeof v!=='number')return null;const flat=_key(v);if(!flat)return null;return allowed.find(a=>_key(a)===flat)||null;}
function _isPlaceholder(v){if(v==null)return true;if(typeof v!=='string'&&typeof v!=='number')return false;const s=_norm(v).trim().toLowerCase();if(!s)return true;if(/[\u0600-\u06FF]/.test(s))return false;if(/^(placeholder|test|dummy|walk-in|walk in)\b/.test(s))return true;const t=s.split(/[^a-z0-9]+/).filter(Boolean);if(!t.length)return true;if(t.length===1&&(t[0]==='a'||t[0]==='n'))return false;return t.every(x=>['unknown','na','n','a','not','set','none','null','undefined','tbd','missing','available','recorded'].includes(x));}
function _txt(v,fb){if(typeof v!=='string'&&typeof v!=='number')return fb;const s=_norm(v).replace(/[\r\n*`]+/g,' ').trim();return(!s||_isPlaceholder(s))?fb:s;}
function _phone(v){if(typeof v!=='string'&&typeof v!=='number')return 'Not recorded';const s=_norm(v).trim();const d=s.replace(/\D/g,'');return s&&d&&!_isPlaceholder(s)&&!/^0+$/.test(d)&&!/0{6,}/.test(d)?s:'Not recorded';}
function _csv(v){if(typeof v==='number')return Number.isFinite(v)?String(v):'';if(typeof v==='boolean')return v?'YES':'NO';let s=(typeof v==='string'||typeof v==='number')?_norm(v):'';if(_isPlaceholder(s))s='';const g=/^\s*[=+\-@\t\r]/.test(s)&&!/^-\d+(\.\d+)?$/.test(s.trim())?"'"+s.trimStart():s;return /[",\n]/.test(g)?'"'+g.replace(/"/g,'""')+'"':g;}
function _fmt(v,d,hi){const n=_num(v);if(!Number.isFinite(n))return '';const c=Number.isFinite(hi)?Math.min(hi,Math.max(-hi,n)):n;return c.toFixed(d);}
const _THROW=Symbol('qa-throw');
function _get(o,k){try{return o?o[k]:undefined;}catch{return _THROW;}}
function _field(o,k,dflt){const v=_get(o,k);return v===_THROW?_THROW:(v===undefined?dflt:v);}
function _safe(o,depth=0){if(!o||typeof o!=='object'||depth>5)return o;if(Array.isArray(o))return o.map(x=>_safe(x,depth+1));const out={};let keys=[];try{keys=Object.keys(o);}catch{return out;}for(const k of keys){const v=_get(o,k);if(v!==_THROW)out[k]=_safe(v,depth+1);}return out;}
function _clamp(v,lo,hi,fb){const n=_num(v);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):fb;}
function _rows(records){if(!Array.isArray(records))return[];const seen=new Set();const out=[];for(const r0 of records){if(!r0||typeof r0!=='object'||Array.isArray(r0))continue;const r=_safe(r0);const id=_norm(r.id).trim();if(id){if(seen.has(id))continue;seen.add(id);}out.push(r);}return out;}


export const FIBER_PROFILES = {
  'ITU_G652D': {
    id: 'ITU_G652D',
    name: 'ITU-T G.652.D (Standard SMF-28)',
    category: 'Standard Single-Mode',
    nominalCoreDiameterUm: 8.2,
    nominalCladdingDiameterUm: 125.0,
    claddingToleranceUm: 0.7,
    nominalMfd1310Um: 9.2,
    nominalMfd1490Um: 9.8,
    nominalMfd1550Um: 10.4,
    nominalMfd1577Um: 10.6,
    maxConcentricityErrorUm: 0.5,
    typicalConcentricityErrorUm: 0.25,
    refractiveIndex1310: 1.4677,
    refractiveIndex1550: 1.4682,
    numericalAperture: 0.14
  },
  'ITU_G657A1': {
    id: 'ITU_G657A1',
    name: 'ITU-T G.657.A1 (Access Bend-Insensitive)',
    category: 'Bend-Insensitive Access',
    nominalCoreDiameterUm: 8.6,
    nominalCladdingDiameterUm: 125.0,
    claddingToleranceUm: 0.7,
    nominalMfd1310Um: 8.9,
    nominalMfd1490Um: 9.4,
    nominalMfd1550Um: 9.8,
    nominalMfd1577Um: 10.0,
    maxConcentricityErrorUm: 0.5,
    typicalConcentricityErrorUm: 0.28,
    refractiveIndex1310: 1.4675,
    refractiveIndex1550: 1.4680,
    numericalAperture: 0.142
  },
  'ITU_G657A2': {
    id: 'ITU_G657A2',
    name: 'ITU-T G.657.A2 (Tight Drop Bend-Insensitive)',
    category: 'Subscriber Premises Drop',
    nominalCoreDiameterUm: 8.2,
    nominalCladdingDiameterUm: 125.0,
    claddingToleranceUm: 0.7,
    nominalMfd1310Um: 8.6,
    nominalMfd1490Um: 9.1,
    nominalMfd1550Um: 9.6,
    nominalMfd1577Um: 9.8,
    maxConcentricityErrorUm: 0.5,
    typicalConcentricityErrorUm: 0.30,
    refractiveIndex1310: 1.4674,
    refractiveIndex1550: 1.4679,
    numericalAperture: 0.145
  },
  'ITU_G655_NZDSF': {
    id: 'ITU_G655_NZDSF',
    name: 'ITU-T G.655 (NZ-DSF Trunk Backbone)',
    category: 'Non-Zero Dispersion Shifted',
    nominalCoreDiameterUm: 6.0,
    nominalCladdingDiameterUm: 125.0,
    claddingToleranceUm: 0.7,
    nominalMfd1310Um: 7.8,
    nominalMfd1490Um: 8.1,
    nominalMfd1550Um: 8.4,
    nominalMfd1577Um: 8.6,
    maxConcentricityErrorUm: 0.5,
    typicalConcentricityErrorUm: 0.22,
    refractiveIndex1310: 1.4685,
    refractiveIndex1550: 1.4690,
    numericalAperture: 0.155
  },
  'LEGACY_AERIAL': {
    id: 'LEGACY_AERIAL',
    name: 'Legacy Aerial Span (Pre-2000 SMF)',
    category: 'Legacy High-Eccentricity Cable',
    nominalCoreDiameterUm: 8.8,
    nominalCladdingDiameterUm: 125.5,
    claddingToleranceUm: 1.5,
    nominalMfd1310Um: 9.5,
    nominalMfd1490Um: 10.2,
    nominalMfd1550Um: 10.8,
    nominalMfd1577Um: 11.0,
    maxConcentricityErrorUm: 1.2,
    typicalConcentricityErrorUm: 0.85,
    refractiveIndex1310: 1.4670,
    refractiveIndex1550: 1.4675,
    numericalAperture: 0.138
  }
};

export const SPLICER_ALIGNMENT_TYPES = {
  'CORE_PAS': {
    id: 'CORE_PAS',
    name: 'Core PAS (Dual-Axis Profile Alignment System)',
    mechanism: 'Direct Core CCD Imaging & Independent Micro-Motors',
    description: 'Directly aligns optical fiber cores. Compensates for core eccentricity and cladding variations.',
    baseOffsetToleranceUm: 0.10,
    eccentricityCompensationFactor: 0.10, // 90% eccentricity canceled by core alignment
    surfaceTensionFactor: 0.85
  },
  'ACTIVE_CLAD': {
    id: 'ACTIVE_CLAD',
    name: 'Active Cladding Alignment (Motorized V-Grooves)',
    mechanism: 'Motorized Cladding X/Y Alignment with Image Processing',
    description: 'Motorized precision cladding centering; cannot compensate for internal core-to-cladding eccentricity.',
    baseOffsetToleranceUm: 0.25,
    eccentricityCompensationFactor: 0.80, // Cladding aligned, core eccentricity largely preserved
    surfaceTensionFactor: 0.80
  },
  'FIXED_VGROOVE': {
    id: 'FIXED_VGROOVE',
    name: 'Fixed V-Groove (Passive Cladding Alignment)',
    mechanism: 'Mechanical Fixed Precision V-Grooves',
    description: 'Passive alignment relying entirely on fiber outer cladding diameter and concentricity. Sensitive to dirt and wear.',
    baseOffsetToleranceUm: 0.55,
    eccentricityCompensationFactor: 1.00, // Full eccentricity converted directly to offset
    surfaceTensionFactor: 0.70
  }
};

export const OPERATING_WAVELENGTHS = {
  '1310': { id: '1310', label: '1310 nm (GPON Upstream)', waveUm: 1.31, mfdKey: 'nominalMfd1310Um', refIndexKey: 'refractiveIndex1310' },
  '1490': { id: '1490', label: '1490 nm (GPON Downstream)', waveUm: 1.49, mfdKey: 'nominalMfd1490Um', refIndexKey: 'refractiveIndex1310' },
  '1550': { id: '1550', label: '1550 nm (Standard Video / DWDM)', waveUm: 1.55, mfdKey: 'nominalMfd1550Um', refIndexKey: 'refractiveIndex1550' },
  '1577': { id: '1577', label: '1577 nm (XGS-PON Downstream)', waveUm: 1.577, mfdKey: 'nominalMfd1577Um', refIndexKey: 'refractiveIndex1550' }
};

export const TELCORDIA_SPLICE_VERDICTS = {
  'GRADE_A_EXCELLENT': {
    id: 'GRADE_A_EXCELLENT',
    code: 'GRADE_A',
    label: 'Grade A - Premium Trunk Splice',
    labelUrdu: 'درجہ اے - بہترین کوالٹی سپلائس',
    maxLossDb: 0.03,
    badgeClass: 'badge-certified',
    colorHex: '#10b981',
    description: 'Excellent ultra-low loss splice. Complies with Telcordia GR-765-CORE Core Backbone standards.'
  },
  'GRADE_B_PASS': {
    id: 'GRADE_B_PASS',
    code: 'GRADE_B',
    label: 'Grade B - Standard Access Splice',
    labelUrdu: 'درجہ بی - معیاری منظور شدہ سپلائس',
    maxLossDb: 0.08,
    badgeClass: 'badge-pass',
    colorHex: '#3b82f6',
    description: 'Standard compliant fusion splice suitable for GPON distribution and feeder joint closures.'
  },
  'GRADE_C_CONDITIONAL': {
    id: 'GRADE_C_CONDITIONAL',
    code: 'GRADE_C',
    label: 'Grade C - Conditional Premises Pass',
    labelUrdu: 'درجہ سی - مشروط منظور (صارف اینڈ)',
    maxLossDb: 0.15,
    badgeClass: 'badge-warning',
    colorHex: '#f59e0b',
    description: 'Higher than typical loss. Tolerable on short subscriber drop spans; monitor power budget.'
  },
  'REJECT_RESPLICE_MANDATED': {
    id: 'REJECT_RESPLICE_MANDATED',
    code: 'REJECT',
    label: 'Rejected - Re-splice Mandated',
    labelUrdu: 'مسترد - دوبارہ سپلائس لازمی',
    maxLossDb: Infinity,
    badgeClass: 'badge-danger',
    colorHex: '#ef4444',
    description: 'Excessive insertion loss exceeding 0.15 dB. Arc joint must be broken, re-cleaved and re-spliced.'
  }
};

/**
 * Calculates Gaussian Mode Field Diameter (MFD) mismatch splice loss (Marcuse Equation).
 * α_MFD = -10 * log10( 4 / ( (w1/w2 + w2/w1)^2 ) )
 * where w1 = MFD1 / 2, w2 = MFD2 / 2
 * @param {number} mfd1Um
 * @param {number} mfd2Um
 * @returns {number} Loss in dB (>= 0)
 */
export function calculateMfdMismatchLoss(mfd1Um, mfd2Um) {
  const m1 = _num(mfd1Um);
  const m2 = _num(mfd2Um);
  if (!Number.isFinite(m1) || !Number.isFinite(m2) || m1 > 100 || m2 > 100) return 9.99;
  if (m1 <= 0 || m2 <= 0) return 0;
  if (Math.abs(m1 - m2) < 0.0001) return 0;

  const w1 = m1 / 2;
  const w2 = m2 / 2;
  const ratio = (w1 / w2) + (w2 / w1);
  const transmissionFactor = 4 / (ratio * ratio);
  if (transmissionFactor <= 0 || transmissionFactor >= 1) return 0;

  const lossDb = -10 * Math.log10(transmissionFactor);
  return Math.min(9.99, Math.max(0, Number(lossDb.toFixed(4))));
}

/**
 * Calculates Gaussian Lateral Core Offset splice loss.
 * α_offset = 4.343 * (d / w0)^2
 * where d is lateral core offset in µm, w0 = sqrt( (w1^2 + w2^2) / 2 )
 * @param {number} radialOffsetUm
 * @param {number} mfd1Um
 * @param {number} mfd2Um
 * @returns {number} Loss in dB (>= 0)
 */
export function calculateLateralOffsetLoss(radialOffsetUm, mfd1Um, mfd2Um) {
  const _d = _num(radialOffsetUm);
  if (!Number.isFinite(_d)) return 9.99;
  if (_d > 10) return 9.99;
  const d = Math.max(0, _d);
  if (d === 0) return 0;

  const m1 = _num(mfd1Um);
  const m2 = _num(mfd2Um);
  if (!Number.isFinite(m1) || !Number.isFinite(m2) || m1 <= 0 || m2 <= 0 || m1 > 100 || m2 > 100) return 9.99;
  const w1 = m1 / 2;
  const w2 = m2 / 2;
  const w0 = Math.sqrt((w1 * w1 + w2 * w2) / 2);
  if (w0 <= 0) return 0;

  const lossDb = 4.3429448 * Math.pow(d / w0, 2);
  return Math.min(9.99, Math.max(0, Number(lossDb.toFixed(4))));
}

/**
 * Calculates Angular Tilt / Cleave Misalignment splice loss.
 * α_tilt = 4.343 * ( (pi * n2 * w0 * θ_rad) / λ_µm )^2
 * @param {number} tiltDeg
 * @param {number} mfd1Um
 * @param {number} mfd2Um
 * @param {number} wavelengthNm
 * @param {number} [refractiveIndex]
 * @returns {number} Loss in dB (>= 0)
 */
export function calculateAngularTiltLoss(tiltDeg, mfd1Um, mfd2Um, wavelengthNm, refractiveIndex = 1.468) {
  const _theta = _num(tiltDeg);
  if (!Number.isFinite(_theta)) return 9.99;
  if (_theta > 10) return 9.99;
  const thetaDeg = Math.max(0, _theta);
  if (thetaDeg === 0) return 0;

  const thetaRad = (thetaDeg * Math.PI) / 180;
  const m1 = _num(mfd1Um);
  const m2 = _num(mfd2Um);
  if (!Number.isFinite(m1) || !Number.isFinite(m2) || m1 <= 0 || m2 <= 0) return 9.99;
  const w1 = m1 / 2;
  const w2 = m2 / 2;
  const w0 = Math.sqrt((w1 * w1 + w2 * w2) / 2);

  const _wl = _num(wavelengthNm), _n = _num(refractiveIndex);
  if (!Number.isFinite(_wl) || _wl <= 0 || _wl > 10000 || !Number.isFinite(_n) || _n <= 0 || _n > 10) return 9.99;
  const lambdaUm = _wl / 1000;
  const n2 = _n;

  const factor = (Math.PI * n2 * w0 * thetaRad) / lambdaUm;
  const lossDb = 4.3429448 * (factor * factor);
  return Math.min(9.99, Math.max(0, Number(lossDb.toFixed(4))));
}

/**
 * Calculates net radial lateral core offset based on splicer type, fiber eccentricities, and angle orientation.
 * @param {object} params
 * @returns {number} Net radial offset d in µm
 */
export function calculateNetCoreOffset(_opts = {}) {
  const _o = _opts && typeof _opts === 'object' ? _opts : {};
  const leftEccentricityUm = _field(_o, 'leftEccentricityUm', 0.25);
  const rightEccentricityUm = _field(_o, 'rightEccentricityUm', 0.25);
  const splicerType = _canon(_field(_o, 'splicerType', 'CORE_PAS'), Object.keys(SPLICER_ALIGNMENT_TYPES));
  const residualOffsetUm = _field(_o, 'residualOffsetUm', 0.10);
  const alignmentAngleDeg = _field(_o, 'alignmentAngleDeg', 45);
  const splicer = SPLICER_ALIGNMENT_TYPES[splicerType] || SPLICER_ALIGNMENT_TYPES.CORE_PAS;
  const _e1 = _num(leftEccentricityUm), _e2 = _num(rightEccentricityUm), _ang = _num(alignmentAngleDeg), _res = _num(residualOffsetUm);
  if (!splicerType || ![_e1, _e2, _ang, _res].every(Number.isFinite) || _e1 < 0 || _e2 < 0 || _res < 0 || _e1 > 10 || _e2 > 10 || _res > 10 || Math.abs(_ang) > 3600) return 9.99;
  const e1 = Math.max(0, _e1);
  const e2 = Math.max(0, _e2);
  const angleRad = (_ang * Math.PI) / 180;

  // Cladding eccentricity geometric resultant vector difference
  const geometricEccentricityOffset = Math.sqrt(
    Math.max(0, (e1 * e1) + (e2 * e2) - (2 * e1 * e2 * Math.cos(angleRad)))
  );

  // Apply splicer compensation factor
  const uncompensatedEccentricity = geometricEccentricityOffset * splicer.eccentricityCompensationFactor;

  // Combine with residual mechanical motor positioning offset
  const baseOffset = Math.max(0, _res);
  const netOffset = Math.sqrt((baseOffset * baseOffset) + (uncompensatedEccentricity * uncompensatedEccentricity));

  return Math.min(10, Number(netOffset.toFixed(3)));
}

/**
 * Determines the Telcordia GR-765-CORE quality verdict based on insertion loss.
 * @param {number} totalLossDb
 * @returns {object} Verdict configuration object
 */
export function determineSpliceQualityVerdict(totalLossDb) {
  const loss = _num(totalLossDb);
  if (!Number.isFinite(loss) || loss < 0) return TELCORDIA_SPLICE_VERDICTS.REJECT_RESPLICE_MANDATED;
  if (loss <= TELCORDIA_SPLICE_VERDICTS.GRADE_A_EXCELLENT.maxLossDb) {
    return TELCORDIA_SPLICE_VERDICTS.GRADE_A_EXCELLENT;
  }
  if (loss <= TELCORDIA_SPLICE_VERDICTS.GRADE_B_PASS.maxLossDb) {
    return TELCORDIA_SPLICE_VERDICTS.GRADE_B_PASS;
  }
  if (loss <= TELCORDIA_SPLICE_VERDICTS.GRADE_C_CONDITIONAL.maxLossDb) {
    return TELCORDIA_SPLICE_VERDICTS.GRADE_C_CONDITIONAL;
  }
  return TELCORDIA_SPLICE_VERDICTS.REJECT_RESPLICE_MANDATED;
}

/**
 * Evaluates comprehensive fusion splice loss parameters, MFD mismatch, lateral offset, and angular tilt.
 * @param {object} params
 * @returns {object} Comprehensive analysis result object
 */
export function evaluateSpliceLoss(_opts = {}) {
  const _o = _opts && typeof _opts === 'object' ? _opts : {};
  const leftFiberType = _canon(_field(_o, 'leftFiberType', 'ITU_G652D'), Object.keys(FIBER_PROFILES));
  const rightFiberType = _canon(_field(_o, 'rightFiberType', 'ITU_G652D'), Object.keys(FIBER_PROFILES));
  const splicerType = _canon(_field(_o, 'splicerType', 'CORE_PAS'), Object.keys(SPLICER_ALIGNMENT_TYPES));
  const wavelength = _canon(_field(_o, 'wavelength', '1310'), Object.keys(OPERATING_WAVELENGTHS));
  const leftEccentricityUm = _field(_o, 'leftEccentricityUm', null);
  const rightEccentricityUm = _field(_o, 'rightEccentricityUm', null);
  const tiltAngleDeg = _field(_o, 'tiltAngleDeg', 0.25);
  const alignmentAngleDeg = _field(_o, 'alignmentAngleDeg', 45);
  const residualOffsetUm = _field(_o, 'residualOffsetUm', null);
  const customMfdLeftUm = _field(_o, 'customMfdLeftUm', null);
  const customMfdRightUm = _field(_o, 'customMfdRightUm', null);
  const leftProfile = FIBER_PROFILES[leftFiberType] || FIBER_PROFILES.ITU_G652D;
  const rightProfile = FIBER_PROFILES[rightFiberType] || FIBER_PROFILES.ITU_G652D;
  const splicer = SPLICER_ALIGNMENT_TYPES[splicerType] || SPLICER_ALIGNMENT_TYPES.CORE_PAS;
  const wlConfig = OPERATING_WAVELENGTHS[wavelength] || OPERATING_WAVELENGTHS['1310'];

  const _opt = (v, fb) => (v === null || v === undefined ? fb : _num(v));
  const mfd1 = _opt(customMfdLeftUm, leftProfile[wlConfig.mfdKey] || leftProfile.nominalMfd1310Um);
  const mfd2 = _opt(customMfdRightUm, rightProfile[wlConfig.mfdKey] || rightProfile.nominalMfd1310Um);
  const e1 = _opt(leftEccentricityUm, leftProfile.typicalConcentricityErrorUm);
  const e2 = _opt(rightEccentricityUm, rightProfile.typicalConcentricityErrorUm);
  const baseOffset = _opt(residualOffsetUm, splicer.baseOffsetToleranceUm);
  const _tilt = _num(tiltAngleDeg), _align = _num(alignmentAngleDeg);
  const invalidInput = !leftFiberType || !rightFiberType || !splicerType || !wavelength
    || ![mfd1, mfd2, e1, e2, baseOffset, _tilt, _align].every(Number.isFinite)
    || mfd1 <= 0 || mfd2 <= 0 || mfd1 > 100 || mfd2 > 100 || e1 < 0 || e2 < 0 || e1 > 10 || e2 > 10 || baseOffset < 0 || baseOffset > 10 || _tilt < 0 || _tilt > 10 || Math.abs(_align) > 3600;

  // Net lateral core offset
  const netOffsetUm = calculateNetCoreOffset({
    leftEccentricityUm: _clamp(e1, 0, 10, 0),
    rightEccentricityUm: _clamp(e2, 0, 10, 0),
    splicerType,
    residualOffsetUm: baseOffset,
    alignmentAngleDeg
  });

  const tilt = _clamp(_tilt, 0, 10, 0);
  const refIndex = (leftProfile[wlConfig.refIndexKey] + rightProfile[wlConfig.refIndexKey]) / 2;

  // Losses
  const lossMfd = calculateMfdMismatchLoss(mfd1, mfd2);
  const lossOffset = calculateLateralOffsetLoss(netOffsetUm, mfd1, mfd2);
  const lossTilt = calculateAngularTiltLoss(tilt, mfd1, mfd2, wlConfig.id, refIndex);

  // Surface tension molten silica relaxation factor
  const effectiveOffsetLoss = lossOffset * splicer.surfaceTensionFactor;
  const totalLossDb = invalidInput ? 9.99 : Number((lossMfd + effectiveOffsetLoss + lossTilt).toFixed(3));

  // Multi-wavelength comparison (1310nm vs 1550nm)
  const mfd1_1550 = leftProfile.nominalMfd1550Um;
  const mfd2_1550 = rightProfile.nominalMfd1550Um;
  const lossMfd1550 = calculateMfdMismatchLoss(mfd1_1550, mfd2_1550);
  const lossOffset1550 = calculateLateralOffsetLoss(netOffsetUm, mfd1_1550, mfd2_1550) * splicer.surfaceTensionFactor;
  const lossTilt1550 = calculateAngularTiltLoss(tilt, mfd1_1550, mfd2_1550, 1550, leftProfile.refractiveIndex1550);
  const totalLoss1550Db = invalidInput ? 9.99 : Number((lossMfd1550 + lossOffset1550 + lossTilt1550).toFixed(3));

  const verdict = determineSpliceQualityVerdict(totalLossDb);

  // Dominant loss contributor
  let dominantFactor = 'BALANCED';
  const maxLossComponent = Math.max(lossMfd, effectiveOffsetLoss, lossTilt);
  if (maxLossComponent === lossMfd && lossMfd > 0.01) {
    dominantFactor = 'MFD_MISMATCH';
  } else if (maxLossComponent === effectiveOffsetLoss && effectiveOffsetLoss > 0.01) {
    dominantFactor = 'CORE_OFFSET';
  } else if (maxLossComponent === lossTilt && lossTilt > 0.01) {
    dominantFactor = 'ANGULAR_TILT';
  }

  return {
    leftProfile,
    rightProfile,
    splicer,
    wavelength: wlConfig,
    mfdLeftUm: _clamp(mfd1, 0, 100, 0),
    mfdRightUm: _clamp(mfd2, 0, 100, 0),
    mfdDeltaUm: _clamp(Number(Math.abs(m1Delta(_clamp(mfd1,0,100,0), _clamp(mfd2,0,100,0))).toFixed(2)), 0, 100, 0),
    leftEccentricityUm: e1,
    rightEccentricityUm: e2,
    tiltAngleDeg: tilt,
    alignmentAngleDeg: _clamp(alignmentAngleDeg, -3600, 3600, 45),
    netOffsetUm: _clamp(netOffsetUm, 0, 10, 9.99),
    lossMfdDb: _clamp(lossMfd, 0, 9.99, 9.99),
    lossOffsetDb: _clamp(Number(effectiveOffsetLoss.toFixed(4)), 0, 9.99, 9.99),
    lossTiltDb: _clamp(lossTilt, 0, 9.99, 9.99),
    totalLossDb,
    totalLoss1550Db,
    verdict: invalidInput ? TELCORDIA_SPLICE_VERDICTS.REJECT_RESPLICE_MANDATED : verdict,
    invalidInput,
    dominantFactor,
    isIdenticalFibers: leftProfile.id === rightProfile.id,
    isTelcordiaCompliant: !invalidInput && totalLossDb <= TELCORDIA_SPLICE_VERDICTS.GRADE_B_PASS.maxLossDb
  };
}

function m1Delta(a, b) {
  return a - b;
}

/**
 * 5 Standard Shahdara ISP Outside Plant Fiber Joint Presets.
 */
export const SHAH_SPLICE_PRESETS = {
  'BARADARI_NOC_TRUNK': {
    id: 'BARADARI_NOC_TRUNK',
    name: 'Baradari Central OLT Trunk Backbone',
    location: 'Baradari NOC to Shahdara Main Exchange ODF Tray 04',
    leftFiberType: 'ITU_G652D',
    rightFiberType: 'ITU_G652D',
    splicerType: 'CORE_PAS',
    wavelength: '1310',
    leftEccentricityUm: 0.20,
    rightEccentricityUm: 0.20,
    tiltAngleDeg: 0.25,
    alignmentAngleDeg: 30,
    residualOffsetUm: 0.08,
    technicianName: 'Sample Technician (Senior Fiber Splicing Specialist)'
  },
  'VANDALA_DROP_TRANSITION': {
    id: 'VANDALA_DROP_TRANSITION',
    name: 'Vandala Road Feeder to G.657.A2 Drop Transition',
    location: 'Vandala Road Pole FAT-12 to Residential Demarcation',
    leftFiberType: 'ITU_G652D',
    rightFiberType: 'ITU_G657A2',
    splicerType: 'ACTIVE_CLAD',
    wavelength: '1490',
    leftEccentricityUm: 0.35,
    rightEccentricityUm: 0.30,
    tiltAngleDeg: 0.55,
    alignmentAngleDeg: 60,
    residualOffsetUm: 0.22,
    technicianName: 'Tariq Mehmood (Lineman Lead)'
  },
  'JIA_MUSA_FIXED_VGROOVE_ECCENTRIC': {
    id: 'JIA_MUSA_FIXED_VGROOVE_ECCENTRIC',
    name: 'Jia Musa Legacy Aerial to Drop Transition',
    location: 'Jia Musa Main Bazar Overhead Joint Closure #08',
    leftFiberType: 'LEGACY_AERIAL',
    rightFiberType: 'ITU_G657A1',
    splicerType: 'FIXED_VGROOVE',
    wavelength: '1310',
    leftEccentricityUm: 0.95,
    rightEccentricityUm: 0.35,
    tiltAngleDeg: 0.85,
    alignmentAngleDeg: 120,
    residualOffsetUm: 0.55,
    technicianName: 'Sajjad Ali (Field Technician)'
  },
  'BEGUM_KOT_HIGH_TILT_FAIL': {
    id: 'BEGUM_KOT_HIGH_TILT_FAIL',
    name: 'Begum Kot Hasty Aerial Cleave (Blunt Blade Defect)',
    location: 'Begum Kot High-Tension Aerial Crossing Sub-Closure',
    leftFiberType: 'ITU_G652D',
    rightFiberType: 'ITU_G652D',
    splicerType: 'ACTIVE_CLAD',
    wavelength: '1310',
    leftEccentricityUm: 0.30,
    rightEccentricityUm: 0.30,
    tiltAngleDeg: 1.85,
    alignmentAngleDeg: 45,
    residualOffsetUm: 0.35,
    technicianName: 'Hamza Farooq (Assistant Lineman)'
  },
  'RAVI_SIPHON_NZDSF_DISSIMILAR': {
    id: 'RAVI_SIPHON_NZDSF_DISSIMILAR',
    name: 'Ravi Siphon River Crossing NZ-DSF Backbone Interconnect',
    location: 'Ravi Siphon High-Span River Enclosure Manhole Joint',
    leftFiberType: 'ITU_G655_NZDSF',
    rightFiberType: 'ITU_G652D',
    splicerType: 'CORE_PAS',
    wavelength: '1550',
    leftEccentricityUm: 0.22,
    rightEccentricityUm: 0.25,
    tiltAngleDeg: 0.30,
    alignmentAngleDeg: 15,
    residualOffsetUm: 0.12,
    technicianName: 'Engr. Imran Malik (NOC Metrology Engineer)'
  }
};

/**
 * Pure-vector high-contrast SVG diagram of optical fiber fusion splice core alignment,
 * lateral offset, angular tilt, and Gaussian beam transmission profile.
 * @param {object} analysis
 * @returns {string} SVG HTML markup
 */
export function renderSpliceMfdOffsetSvg(analysis0) {
  if (!analysis0) return '';
  const analysis = _safe(analysis0);
  const leftProfile = analysis.leftProfile || FIBER_PROFILES.ITU_G652D;
  const rightProfile = analysis.rightProfile || FIBER_PROFILES.ITU_G652D;
  const splicer = analysis.splicer || SPLICER_ALIGNMENT_TYPES.CORE_PAS;
  const wavelength = analysis.wavelength || OPERATING_WAVELENGTHS['1310'];
  const mfdLeftUm = _clamp(analysis.mfdLeftUm, 0, 100, 9.2);
  const mfdRightUm = _clamp(analysis.mfdRightUm, 0, 100, 9.2);
  const netOffsetUm = _clamp(analysis.netOffsetUm, 0, 10, 0);
  const tiltAngleDeg = _clamp(analysis.tiltAngleDeg, 0, 10, 0);
  const lossMfdDb = _clamp(analysis.lossMfdDb, 0, 9.99, 9.99);
  const lossOffsetDb = _clamp(analysis.lossOffsetDb, 0, 9.99, 9.99);
  const lossTiltDb = _clamp(analysis.lossTiltDb, 0, 9.99, 9.99);
  const totalLossDb = _clamp(analysis.totalLossDb, 0, 9.99, 9.99);
  const verdict = Object.values(TELCORDIA_SPLICE_VERDICTS).find(v => v.code === _canon(analysis.verdict?.code, Object.values(TELCORDIA_SPLICE_VERDICTS).map(v => v.code))) || TELCORDIA_SPLICE_VERDICTS.REJECT_RESPLICE_MANDATED;
  const dominantFactor = _txt(analysis.dominantFactor, 'BALANCED');

  const width = 760;
  const height = 340;
  const midX = width / 2;
  const midY = 170;

  // Scale: 1 µm = 8 px vertically
  const scale = 7.5;
  const core1HalfHeight = (mfdLeftUm / 2) * scale;
  const core2HalfHeight = (mfdRightUm / 2) * scale;
  const cladHalfHeight = 110;

  // Visual vertical offset of right fiber
  const visualOffsetPx = Math.min(40, netOffsetUm * scale * 2.5); // amplified for clear visibility
  const visualTiltDeg = Math.min(15, tiltAngleDeg * 4); // amplified for visual distinction

  // Colors
  const leftCladColor = 'rgba(30, 58, 138, 0.45)';
  const rightCladColor = 'rgba(15, 118, 110, 0.45)';
  const leftCoreColor = '#38bdf8';
  const rightCoreColor = '#34d399';
  const beamColor = 'rgba(253, 224, 71, 0.35)';

  return `
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Optical Fiber Fusion Splice Core Alignment Diagram" style="width: 100%; height: auto; display: block; border-radius: 8px; background: #090d16;">
  <defs>
    <!-- Background Grid -->
    <pattern id="spliceGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
    </pattern>
    <!-- Core Gaussian Glow -->
    <linearGradient id="beamGradient" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.8"/>
      <stop offset="50%" stop-color="#fef08a" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#34d399" stop-opacity="0.75"/>
    </linearGradient>
    <linearGradient id="leftCoreGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.2"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.8"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.2"/>
    </linearGradient>
    <linearGradient id="rightCoreGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#34d399" stop-opacity="0.2"/>
      <stop offset="50%" stop-color="#34d399" stop-opacity="0.8"/>
      <stop offset="100%" stop-color="#34d399" stop-opacity="0.2"/>
    </linearGradient>
    <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#facc15" />
    </marker>
    <marker id="arrowRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
    </marker>
  </defs>

  <!-- Background -->
  <rect width="${width}" height="${height}" fill="#090d16" />
  <rect width="${width}" height="${height}" fill="url(#spliceGrid)" />

  <!-- Top Title & Telemetry Ribbon -->
  <g transform="translate(16, 20)">
    <rect width="${width - 32}" height="38" rx="6" fill="rgba(15, 23, 42, 0.85)" stroke="rgba(255,255,255,0.1)" />
    <text x="14" y="24" fill="#f8fafc" font-size="12" font-weight="700" font-family="system-ui, sans-serif">
      ${escapeHtml(leftProfile.id)} → ${escapeHtml(rightProfile.id)} (${escapeHtml(splicer.name)})
    </text>
    <text x="${width - 48}" y="24" text-anchor="end" fill="${verdict.colorHex}" font-size="12" font-weight="800" font-family="system-ui, sans-serif">
      Total Joint Loss: ${totalLossDb.toFixed(3)} dB [${escapeHtml(verdict.code)}]
    </text>
  </g>

  <!-- Optical Fiber Splice Stage Area -->
  <g id="spliceStage">
    <!-- Center Splice Joint Line -->
    <line x1="${midX}" y1="65" x2="${midX}" y2="285" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="4,3" opacity="0.6"/>
    <text x="${midX}" y="298" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="system-ui, sans-serif">Joint Interface</text>

    <!-- LEFT FIBER (Static Reference) -->
    <g id="leftFiber">
      <!-- Cladding (125µm) -->
      <rect x="50" y="${midY - cladHalfHeight}" width="${midX - 50}" height="${cladHalfHeight * 2}" rx="4" fill="${leftCladColor}" stroke="#3b82f6" stroke-width="1.5"/>
      <text x="70" y="${midY - cladHalfHeight + 18}" fill="#93c5fd" font-size="10" font-family="monospace">Cladding: 125.0 µm</text>

      <!-- Core / MFD -->
      <rect x="50" y="${midY - core1HalfHeight}" width="${midX - 50}" height="${core1HalfHeight * 2}" fill="url(#leftCoreGrad)" stroke="#38bdf8" stroke-width="1.5"/>
      <!-- Core Centerline -->
      <line x1="50" y1="${midY}" x2="${midX}" y2="${midY}" stroke="#38bdf8" stroke-dasharray="2,2" stroke-width="1"/>

      <!-- MFD Dimension Bracket -->
      <line x1="120" y1="${midY - core1HalfHeight}" x2="120" y2="${midY + core1HalfHeight}" stroke="#facc15" stroke-width="1.2" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
      <rect x="65" y="${midY - 10}" width="50" height="20" rx="3" fill="rgba(15,23,42,0.9)" />
      <text x="90" y="${midY + 4}" text-anchor="middle" fill="#facc15" font-size="9.5" font-weight="700" font-family="monospace">MFD ${mfdLeftUm.toFixed(1)}µm</text>
    </g>

    <!-- RIGHT FIBER (With Lateral Offset & Angular Tilt) -->
    <g id="rightFiber" transform="translate(${midX}, ${midY + visualOffsetPx}) rotate(${visualTiltDeg}) translate(${-midX}, ${-midY})">
      <!-- Cladding (125µm) -->
      <rect x="${midX}" y="${midY - cladHalfHeight}" width="${width - 50 - midX}" height="${cladHalfHeight * 2}" rx="4" fill="${rightCladColor}" stroke="#14b8a6" stroke-width="1.5"/>
      <text x="${width - 70}" y="${midY - cladHalfHeight + 18}" text-anchor="end" fill="#5eead4" font-size="10" font-family="monospace">Cladding: 125.0 µm</text>

      <!-- Core / MFD -->
      <rect x="${midX}" y="${midY - core2HalfHeight}" width="${width - 50 - midX}" height="${core2HalfHeight * 2}" fill="url(#rightCoreGrad)" stroke="#34d399" stroke-width="1.5"/>
      <!-- Core Centerline -->
      <line x1="${midX}" y1="${midY}" x2="${width - 50}" y2="${midY}" stroke="#34d399" stroke-dasharray="2,2" stroke-width="1"/>

      <!-- MFD Dimension Bracket -->
      <line x1="${midX + 90}" y1="${midY - core2HalfHeight}" x2="${midX + 90}" y2="${midY + core2HalfHeight}" stroke="#facc15" stroke-width="1.2" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
      <rect x="${midX + 95}" y="${midY - 10}" width="50" height="20" rx="3" fill="rgba(15,23,42,0.9)" />
      <text x="${midX + 120}" y="${midY + 4}" text-anchor="middle" fill="#facc15" font-size="9.5" font-weight="700" font-family="monospace">MFD ${mfdRightUm.toFixed(1)}µm</text>
    </g>

    <!-- Radiation Leakage & Offset Callout -->
    ${netOffsetUm > 0.05 ? `
      <!-- Offset Indicator Arrow -->
      <line x1="${midX + 15}" y1="${midY}" x2="${midX + 15}" y2="${midY + visualOffsetPx}" stroke="#ef4444" stroke-width="1.5" marker-start="url(#arrowRed)" marker-end="url(#arrowRed)"/>
      <rect x="${midX + 22}" y="${midY + (visualOffsetPx / 2) - 9}" width="68" height="18" rx="3" fill="#1e1b4b" stroke="#ef4444" stroke-width="1"/>
      <text x="${midX + 56}" y="${midY + (visualOffsetPx / 2) + 3}" text-anchor="middle" fill="#fca5a5" font-size="9" font-weight="700" font-family="monospace">Δd ${netOffsetUm.toFixed(2)}µm</text>
    ` : ''}

    ${tiltAngleDeg > 0.1 ? `
      <!-- Tilt Arc Callout -->
      <path d="M ${midX + 40} ${midY + visualOffsetPx - 15} A 30 30 0 0 1 ${midX + 45} ${midY + visualOffsetPx + 15}" fill="none" stroke="#f59e0b" stroke-width="1.5"/>
      <text x="${midX + 50}" y="${midY + visualOffsetPx + 28}" fill="#fbbf24" font-size="9.5" font-weight="700" font-family="monospace">θ ${tiltAngleDeg.toFixed(2)}°</text>
    ` : ''}
  </g>

  <!-- Bottom Telemetry HUD Ribbon -->
  <g transform="translate(16, 290)">
    <rect width="${width - 32}" height="38" rx="6" fill="rgba(15, 23, 42, 0.95)" stroke="rgba(255,255,255,0.08)" />

    <text x="20" y="24" fill="#94a3b8" font-size="11" font-family="system-ui, sans-serif">
      <tspan fill="#38bdf8">α_MFD:</tspan> <tspan font-weight="700" fill="#f8fafc">${lossMfdDb.toFixed(3)} dB</tspan>
    </text>

    <text x="170" y="24" fill="#94a3b8" font-size="11" font-family="system-ui, sans-serif">
      <tspan fill="#ef4444">α_Offset:</tspan> <tspan font-weight="700" fill="#f8fafc">${lossOffsetDb.toFixed(3)} dB</tspan>
    </text>

    <text x="320" y="24" fill="#94a3b8" font-size="11" font-family="system-ui, sans-serif">
      <tspan fill="#f59e0b">α_Tilt:</tspan> <tspan font-weight="700" fill="#f8fafc">${lossTiltDb.toFixed(3)} dB</tspan>
    </text>

    <text x="470" y="24" fill="#94a3b8" font-size="11" font-family="system-ui, sans-serif">
      <tspan fill="#cbd5e1">Dominant:</tspan> <tspan font-weight="700" fill="#f8fafc">${dominantFactor}</tspan>
    </text>

    <text x="${width - 48}" y="24" text-anchor="end" fill="#cbd5e1" font-size="11" font-family="system-ui, sans-serif">
      <tspan fill="#94a3b8">@ 1550nm:</tspan> <tspan font-weight="700" fill="#38bdf8">${analysis.totalLoss1550Db.toFixed(3)} dB</tspan>
    </text>
  </g>
</svg>
`;
}

/**
 * Validates fusion splice input parameters.
 * @param {object} formData
 * @returns {object} { isValid, errors }
 */
export function validateSpliceMfdOffset(formData0 = {}) {
  const formData = _safe(formData0 && typeof formData0 === 'object' ? formData0 : {});
  formData.leftFiberType = _canon(formData.leftFiberType, Object.keys(FIBER_PROFILES));
  formData.rightFiberType = _canon(formData.rightFiberType, Object.keys(FIBER_PROFILES));
  formData.splicerType = _canon(formData.splicerType, Object.keys(SPLICER_ALIGNMENT_TYPES));
  if (formData.wavelength !== undefined) formData.wavelength = _canon(formData.wavelength, Object.keys(OPERATING_WAVELENGTHS));
  const errors = {};

  if (!formData.leftFiberType || !FIBER_PROFILES[formData.leftFiberType]) {
    errors.leftFiberType = 'Valid left optical fiber standard profile is required.';
  }
  if (!formData.rightFiberType || !FIBER_PROFILES[formData.rightFiberType]) {
    errors.rightFiberType = 'Valid right optical fiber standard profile is required.';
  }
  if (!formData.splicerType || !SPLICER_ALIGNMENT_TYPES[formData.splicerType]) {
    errors.splicerType = 'Valid fusion splicer alignment technology is required.';
  }

  if (formData.wavelength !== undefined && !formData.wavelength) {
    errors.wavelength = 'Valid operating wavelength is required.';
  }
  const tilt = _num(formData.tiltAngleDeg);
  if (!Number.isFinite(tilt) || tilt < 0 || tilt > 10) {
    errors.tiltAngleDeg = 'Cleave tilt angle must be between 0.0° and 10.0°.';
  }

  const leftEcc = _num(formData.leftEccentricityUm);
  if (formData.leftEccentricityUm !== undefined && formData.leftEccentricityUm !== null && (!Number.isFinite(leftEcc) || leftEcc < 0 || leftEcc > 5)) {
    errors.leftEccentricityUm = 'Core-cladding eccentricity must be between 0.0 and 5.0 µm.';
  }

  const rightEcc = _num(formData.rightEccentricityUm);
  if (formData.rightEccentricityUm !== undefined && formData.rightEccentricityUm !== null && (!Number.isFinite(rightEcc) || rightEcc < 0 || rightEcc > 5)) {
    errors.rightEccentricityUm = 'Core-cladding eccentricity must be between 0.0 and 5.0 µm.';
  }

  if (formData.residualOffsetUm !== undefined && formData.residualOffsetUm !== null && (!Number.isFinite(_num(formData.residualOffsetUm)) || _num(formData.residualOffsetUm) < 0 || _num(formData.residualOffsetUm) > 5)) {
    errors.residualOffsetUm = 'Residual offset must be between 0.0 and 5.0 \u00b5m.';
  }
  if (formData.alignmentAngleDeg !== undefined && !Number.isFinite(_num(formData.alignmentAngleDeg))) {
    errors.alignmentAngleDeg = 'Alignment angle must be a finite number.';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Generates an immutable, sequential certificate record for fusion splice QA metrology.
 * @param {object} params
 * @returns {object} Certificate record object
 */
export function buildSpliceMfdOffsetRecord(_opts = {}) {
  const _o = _opts && typeof _opts === 'object' ? _opts : {};
  const customer = _safe(_field(_o, 'customer', null));
  const leftFiberType = _canon(_field(_o, 'leftFiberType', 'ITU_G652D'), Object.keys(FIBER_PROFILES)) || _field(_o, 'leftFiberType', 'ITU_G652D');
  const rightFiberType = _canon(_field(_o, 'rightFiberType', 'ITU_G652D'), Object.keys(FIBER_PROFILES)) || _field(_o, 'rightFiberType', 'ITU_G652D');
  const splicerType = _canon(_field(_o, 'splicerType', 'CORE_PAS'), Object.keys(SPLICER_ALIGNMENT_TYPES)) || _field(_o, 'splicerType', 'CORE_PAS');
  const wavelength = _canon(_field(_o, 'wavelength', '1310'), Object.keys(OPERATING_WAVELENGTHS)) || _field(_o, 'wavelength', '1310');
  const leftEccentricityUm = _field(_o, 'leftEccentricityUm', null);
  const rightEccentricityUm = _field(_o, 'rightEccentricityUm', null);
  const tiltAngleDeg = _field(_o, 'tiltAngleDeg', 0.25);
  const alignmentAngleDeg = _field(_o, 'alignmentAngleDeg', 45);
  const residualOffsetUm = _field(_o, 'residualOffsetUm', null);
  const technicianName = _field(_o, 'technicianName', 'Engr. Shahdara Field Tech');
  const location = _field(_o, 'location', 'Outside Plant Joint Closure');
  const notes = _field(_o, 'notes', '');
  const status = _field(_o, 'status', 'CERTIFIED_PASS');
  const analysis = evaluateSpliceLoss({
    leftFiberType,
    rightFiberType,
    splicerType,
    wavelength,
    leftEccentricityUm,
    rightEccentricityUm,
    tiltAngleDeg,
    alignmentAngleDeg,
    residualOffsetUm
  });

  const now = new Date();
  const yearMonth = now.toISOString().slice(0, 7).replace('-', '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const certId = `SMFD-${yearMonth}-${randomSuffix}`;

  return {
    id: certId,
    createdAt: now.toISOString(),
    customer: customer && typeof customer === 'object' ? {
      id: customer.id || null,
      name: _txt(customer.name, 'General Subscriber'),
      phone: _phone(customer.phone),
      address: _txt(customer.address, 'Shahdara Town'),
      zone: _txt(customer.zone, '') || _txt(customer.mohalla, 'General Zone')
    } : null,
    location: _txt(location, 'Outside Plant Joint Closure'),
    technicianName: _txt(technicianName, 'Shahdara Field Tech'),
    notes: typeof notes === 'string' ? _norm(notes).trim() : '',
    status: analysis.verdict.id === 'REJECT_RESPLICE_MANDATED' || analysis.invalidInput ? 'REJECTED' : 'CERTIFIED_PASS',
    leftFiberType,
    rightFiberType,
    splicerType,
    wavelength: String(wavelength),
    tiltAngleDeg: analysis.tiltAngleDeg,
    leftEccentricityUm: analysis.leftEccentricityUm,
    rightEccentricityUm: analysis.rightEccentricityUm,
    netOffsetUm: analysis.netOffsetUm,
    lossMfdDb: analysis.lossMfdDb,
    lossOffsetDb: analysis.lossOffsetDb,
    lossTiltDb: analysis.lossTiltDb,
    totalLossDb: analysis.totalLossDb,
    totalLoss1550Db: analysis.totalLoss1550Db,
    verdict: analysis.verdict,
    dominantFactor: analysis.dominantFactor
  };
}

/**
 * LocalStorage Persistence Methods
 */
export function getSavedSpliceMfdOffsetCerts(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SPLICE_MFD_OFFSET_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to read splice MFD certs:', e);
    return [];
  }
}

export function saveSpliceMfdOffsetCert(record0, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const record = _safe(record0);
  if (!storage || !record || typeof record !== 'object') return false;
  record.leftFiberType = _canon(record.leftFiberType, Object.keys(FIBER_PROFILES)) || record.leftFiberType;
  record.rightFiberType = _canon(record.rightFiberType, Object.keys(FIBER_PROFILES)) || record.rightFiberType;
  record.splicerType = _canon(record.splicerType, Object.keys(SPLICER_ALIGNMENT_TYPES)) || record.splicerType;
  if (record.wavelength !== undefined) record.wavelength = _canon(record.wavelength, Object.keys(OPERATING_WAVELENGTHS)) || record.wavelength;
  if (Number.isFinite(_num(record.tiltAngleDeg))) record.tiltAngleDeg = _num(record.tiltAngleDeg);
  if (Number.isFinite(_num(record.totalLossDb))) record.totalLossDb = _num(record.totalLossDb);
  try {
    const records = getSavedSpliceMfdOffsetCerts(storage);
    records.unshift(record);
    storage.setItem(SPLICE_MFD_OFFSET_STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch (e) {
    console.error('Failed to save splice MFD cert:', e);
    return false;
  }
}

export function updateSpliceMfdOffsetCertStatus(id, newStatus, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage || !_norm(id).trim() || _isPlaceholder(newStatus)) return false;
  newStatus = _norm(newStatus).trim();
  try {
    const records = getSavedSpliceMfdOffsetCerts(storage);
    const item = records.find(r => _norm(r.id).trim() === _norm(id).trim());
    if (!item) return false;
    item.status = newStatus;
    item.updatedAt = new Date().toISOString();
    storage.setItem(SPLICE_MFD_OFFSET_STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch (e) {
    console.error('Failed to update splice MFD cert status:', e);
    return false;
  }
}

export function clearSpliceMfdOffsetCerts(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return false;
  try {
    storage.removeItem(SPLICE_MFD_OFFSET_STORAGE_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Aggregates KPI summary metrics from saved certs.
 * @param {Array} records
 * @returns {object} Summary KPI object
 */
export function calculateSpliceMfdOffsetMetrics(records = []) {
  records = _rows(records);
  const total = records.length;
  if (!total) {
    return {
      total: 0,
      gradeACount: 0,
      gradeBCount: 0,
      gradeCCount: 0,
      rejectCount: 0,
      passRatePercent: 0,
      avgLossDb: 0,
      dominantMfdCount: 0,
      dominantOffsetCount: 0,
      dominantTiltCount: 0
    };
  }

  let gradeA = 0;
  let gradeB = 0;
  let gradeC = 0;
  let reject = 0;
  let sumLoss = 0;
  let domMfd = 0;
  let domOffset = 0;
  let domTilt = 0;

  let lossCount = 0;
  for (const r of records) {
    const _l = _num(r.totalLossDb);
    if (Number.isFinite(_l) && _l >= 0) { sumLoss += _clamp(_l, 0, 9.99, 9.99); lossCount++; }
    const _written = _boolWritten(r.isCompliant ?? r.isTelcordiaCompliant);
    const _statusBad = _canon(r.status, ['CERTIFIED_PASS','REJECTED','ACTION_REQUIRED']) === 'REJECTED';
    const v = (_written === false || _statusBad) ? 'REJECT' : determineSpliceQualityVerdict(r.totalLossDb).code;
    if (v === 'GRADE_A') gradeA++;
    else if (v === 'GRADE_B') gradeB++;
    else if (v === 'GRADE_C') gradeC++;
    else reject++;

    if (_canon(r.dominantFactor, ['MFD_MISMATCH','CORE_OFFSET','ANGULAR_TILT','BALANCED']) === 'MFD_MISMATCH') domMfd++;
    else if (_canon(r.dominantFactor, ['MFD_MISMATCH','CORE_OFFSET','ANGULAR_TILT','BALANCED']) === 'CORE_OFFSET') domOffset++;
    else if (_canon(r.dominantFactor, ['MFD_MISMATCH','CORE_OFFSET','ANGULAR_TILT','BALANCED']) === 'ANGULAR_TILT') domTilt++;
  }

  const passCount = gradeA + gradeB + gradeC;
  const passRate = total > 0 ? (passCount / total) * 100 : 0;
  const avgLoss = lossCount > 0 ? sumLoss / lossCount : 0;

  return {
    total,
    gradeACount: gradeA,
    gradeBCount: gradeB,
    gradeCCount: gradeC,
    rejectCount: reject,
    passRatePercent: Number(passRate.toFixed(1)),
    avgLossDb: Number(avgLoss.toFixed(3)),
    dominantMfdCount: domMfd,
    dominantOffsetCount: domOffset,
    dominantTiltCount: domTilt
  };
}

/**
 * Dual Printable Documents Generator:
 * Formats: 'A4' (Formal Outside Plant Engineering Accreditation Certificate)
 *          'POS' (80mm Field Technician Thermal Slip)
 * @param {object} record
 * @param {object} options
 * @returns {string} Printable HTML markup
 */
export function generateSpliceMfdOffsetCertHtml(record, { format = 'A4' } = {}) {
  if (!record) return '';

  const isPos = format.toUpperCase() === 'POS';
  const leftProf = FIBER_PROFILES[record.leftFiberType] || FIBER_PROFILES.ITU_G652D;
  const rightProf = FIBER_PROFILES[record.rightFiberType] || FIBER_PROFILES.ITU_G652D;
  const splicer = SPLICER_ALIGNMENT_TYPES[record.splicerType] || SPLICER_ALIGNMENT_TYPES.CORE_PAS;
  const dateStr = record.createdAt ? new Date(record.createdAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : 'N/A';

  if (isPos) {
    // 80mm POS Thermal Slip
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>POS Slip - ${escapeHtml(record.id)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: 'Courier New', monospace; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 2mm; width: 72mm; }
    .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 4px; margin-bottom: 6px; }
    .header h2 { margin: 2px 0; font-size: 13px; text-transform: uppercase; }
    .header p { margin: 1px 0; font-size: 9.5px; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; font-size: 10px; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 5px 0; }
    .verdict-box { text-align: center; border: 1px solid #000; padding: 4px; margin: 6px 0; font-weight: bold; }
    .footer { text-align: center; font-size: 8.5px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <h2>SHAHDARA FIBER NET</h2>
    <p>Outside Plant & Joint Metrology</p>
    <p>FUSION SPLICE QA SLIP</p>
  </div>
  <div class="row"><span class="bold">Cert ID:</span><span>${escapeHtml(record.id)}</span></div>
  <div class="row"><span>Date:</span><span>${dateStr}</span></div>
  <div class="row"><span>Tech:</span><span>${escapeHtml(record.technicianName)}</span></div>
  <div class="row"><span>Location:</span><span>${escapeHtml(record.location)}</span></div>
  ${record.customer ? `<div class="row"><span>Customer:</span><span>${escapeHtml(record.customer.name)}</span></div>` : ''}

  <div class="divider"></div>
  <div class="row"><span class="bold">Fiber Left:</span><span>${escapeHtml(leftProf.category)}</span></div>
  <div class="row"><span class="bold">Fiber Right:</span><span>${escapeHtml(rightProf.category)}</span></div>
  <div class="row"><span>Splicer:</span><span>${escapeHtml(splicer.name.split(' ')[0])}</span></div>
  <div class="row"><span>Wavelength:</span><span>${escapeHtml(record.wavelength)} nm</span></div>

  <div class="divider"></div>
  <div class="row"><span>Cleave Tilt:</span><span>${record.tiltAngleDeg.toFixed(2)}°</span></div>
  <div class="row"><span>Net Offset:</span><span>${record.netOffsetUm.toFixed(2)} µm</span></div>
  <div class="row"><span>α_MFD:</span><span>${record.lossMfdDb.toFixed(3)} dB</span></div>
  <div class="row"><span>α_Offset:</span><span>${record.lossOffsetDb.toFixed(3)} dB</span></div>
  <div class="row"><span>α_Tilt:</span><span>${record.lossTiltDb.toFixed(3)} dB</span></div>
  <div class="row"><span class="bold">Total Loss:</span><span class="bold">${record.totalLossDb.toFixed(3)} dB</span></div>
  <div class="row"><span>@ 1550nm:</span><span>${record.totalLoss1550Db.toFixed(3)} dB</span></div>

  <div class="verdict-box">
    ${escapeHtml(record.verdict?.code || 'UNKNOWN')}: ${record.totalLossDb <= 0.08 ? 'PASS' : 'RE-SPLICE'}
    <div style="font-size: 9px; font-weight: normal;">${escapeHtml(record.verdict?.labelUrdu || '')}</div>
  </div>

  <div class="footer">
    Telcordia GR-765-CORE Compliant<br>
    NOC Helpline: 042-37900000<br>
    *** KEEP FOR JOINT RECORDS ***
  </div>
</body>
</html>`;
  }

  // Formal A4 Outside Plant & Metrology Laboratory Accreditation Certificate
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Accreditation Certificate - ${escapeHtml(record.id)}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1e293b; background: #fff; margin: 0; padding: 0; line-height: 1.45; }
    .cert-frame { border: 3px double #334155; padding: 24px; position: relative; }
    .header-table { width: 100%; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
    .logo-text { font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .sub-text { font-size: 11px; color: #64748b; font-weight: 600; text-transform: uppercase; }
    .cert-title-block { text-align: center; margin: 16px 0; }
    .cert-title { font-size: 18px; font-weight: 800; color: #0284c7; text-transform: uppercase; margin: 0; }
    .cert-subtitle { font-size: 11px; color: #475569; margin: 4px 0 0 0; }
    .cert-badge { display: inline-block; padding: 6px 16px; border-radius: 4px; font-size: 13px; font-weight: 700; color: #fff; background: ${record.verdict?.colorHex || '#0284c7'}; margin-top: 8px; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; font-size: 12px; }
    .meta-item { border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 12px; background: #f8fafc; }
    .meta-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 2px; }
    .meta-val { font-size: 13px; font-weight: 600; color: #0f172a; }
    table.data-table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 12px; }
    table.data-table th, table.data-table td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    table.data-table th { background: #f1f5f9; font-weight: 700; color: #334155; }
    .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; margin: 16px 0; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 40px; padding-top: 20px; }
    .sig-line { border-top: 1px dashed #64748b; text-align: center; padding-top: 6px; font-size: 11px; font-weight: 600; color: #334155; }
    .official-seal { width: 80px; height: 80px; border-radius: 50%; border: 2px dashed #0284c7; display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 800; color: #0284c7; text-align: center; margin: 0 auto; text-transform: uppercase; transform: rotate(-10deg); }
  </style>
</head>
<body>
  <div class="cert-frame">
    <table class="header-table">
      <tr>
        <td>
          <div class="logo-text">SHAHDARA BROADBAND FIBER NETWORK</div>
          <div class="sub-text">Outside Plant & Metrological Engineering Laboratory</div>
          <div style="font-size: 10px; color: #475569;">Baradari Road, Shahdara, Islamabad, Pakistan</div>
        </td>
        <td style="text-align: right;">
          <div style="font-size: 12px; font-weight: 700;">Certificate No: ${escapeHtml(record.id)}</div>
          <div style="font-size: 10px; color: #64748b;">Issue Date: ${dateStr}</div>
          <div style="font-size: 10px; color: #64748b;">Standard: ITU-T G.650.1 / GR-765-CORE</div>
        </td>
      </tr>
    </table>

    <div class="cert-title-block">
      <h1 class="cert-title">FUSION SPLICE CORE GEOMETRY & LOSS ACCREDITATION</h1>
      <p class="cert-subtitle">Mode Field Diameter (MFD) Mismatch, Radial Lateral Offset & Angular Cleave Tilt Assessment</p>
      <div class="cert-badge">${escapeHtml(record.verdict?.label || 'CERTIFIED')} - ${escapeHtml(record.verdict?.labelUrdu || '')}</div>
    </div>

    <div class="meta-grid">
      <div class="meta-item">
        <div class="meta-label">Inspection Location / Enclosure</div>
        <div class="meta-val">${escapeHtml(record.location)}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Certified Splicing Specialist</div>
        <div class="meta-val">${escapeHtml(record.technicianName)}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Splicer Technology</div>
        <div class="meta-val">${escapeHtml(splicer.name)}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Subscriber / Account Reference</div>
        <div class="meta-val">${record.customer ? `${escapeHtml(record.customer.name)} (${escapeHtml(record.customer.phone)})` : 'Outside Plant Trunk Closure'}</div>
      </div>
    </div>

    <h3 style="font-size: 13px; text-transform: uppercase; margin: 14px 0 6px 0; color: #0f172a;">Optical Fiber Joint Specifications</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th>Joint Component</th>
          <th>Standard Profile</th>
          <th>Nominal MFD (@ ${escapeHtml(record.wavelength)}nm)</th>
          <th>Concentricity Error</th>
          <th>Cladding Diameter</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Left Fiber (Reference)</strong></td>
          <td>${escapeHtml(leftProf.name)}</td>
          <td>${(record.leftFiberType ? (leftProf['nominalMfd' + record.wavelength + 'Um'] || leftProf.nominalMfd1310Um) : 9.2).toFixed(2)} µm</td>
          <td>${record.leftEccentricityUm.toFixed(2)} µm</td>
          <td>125.0 ± 0.7 µm</td>
        </tr>
        <tr>
          <td><strong>Right Fiber (Demarcation)</strong></td>
          <td>${escapeHtml(rightProf.name)}</td>
          <td>${(record.rightFiberType ? (rightProf['nominalMfd' + record.wavelength + 'Um'] || rightProf.nominalMfd1310Um) : 9.2).toFixed(2)} µm</td>
          <td>${record.rightEccentricityUm.toFixed(2)} µm</td>
          <td>125.0 ± 0.7 µm</td>
        </tr>
      </tbody>
    </table>

    <h3 style="font-size: 13px; text-transform: uppercase; margin: 14px 0 6px 0; color: #0f172a;">Loss Breakdown & Mathematical Decomposition</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th>Loss Mechanism</th>
          <th>Physical Parameter</th>
          <th>Calculated Value</th>
          <th>Telcordia Threshold</th>
          <th>Compliance Status</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>MFD Mismatch Loss (α_MFD)</strong></td>
          <td>ΔMFD = ${Math.abs(leftProf.nominalMfd1310Um - rightProf.nominalMfd1310Um).toFixed(2)} µm</td>
          <td><strong>${record.lossMfdDb.toFixed(4)} dB</strong></td>
          <td>≤ 0.050 dB</td>
          <td>${record.lossMfdDb <= 0.05 ? '<span style="color: #10b981; font-weight: bold;">PASS</span>' : '<span style="color: #f59e0b; font-weight: bold;">EVALUATE</span>'}</td>
        </tr>
        <tr>
          <td><strong>Radial Core Offset Loss (α_Offset)</strong></td>
          <td>Net Offset d = ${record.netOffsetUm.toFixed(3)} µm</td>
          <td><strong>${record.lossOffsetDb.toFixed(4)} dB</strong></td>
          <td>≤ 0.040 dB</td>
          <td>${record.lossOffsetDb <= 0.04 ? '<span style="color: #10b981; font-weight: bold;">PASS</span>' : '<span style="color: #ef4444; font-weight: bold;">HIGH OFFSET</span>'}</td>
        </tr>
        <tr>
          <td><strong>Cleave Angular Tilt Loss (α_Tilt)</strong></td>
          <td>End-face Tilt θ = ${record.tiltAngleDeg.toFixed(2)}°</td>
          <td><strong>${record.lossTiltDb.toFixed(4)} dB</strong></td>
          <td>≤ 0.030 dB</td>
          <td>${record.lossTiltDb <= 0.03 ? '<span style="color: #10b981; font-weight: bold;">PASS</span>' : '<span style="color: #ef4444; font-weight: bold;">RE-CLEAVE</span>'}</td>
        </tr>
        <tr style="background: #f8fafc;">
          <td><strong>Total Modeled Loss (@ ${escapeHtml(record.wavelength)}nm)</strong></td>
          <td>Sum (Marcuse & ITU-T G.650)</td>
          <td><strong style="font-size: 14px; color: ${record.totalLossDb <= 0.08 ? '#0284c7' : '#ef4444'};">${record.totalLossDb.toFixed(3)} dB</strong></td>
          <td>≤ 0.080 dB (Access)</td>
          <td><strong>${record.totalLossDb <= 0.08 ? 'ACCREDITED PASS' : 'OUT OF SPEC'}</strong></td>
        </tr>
        <tr>
          <td><strong>Estimated Loss @ 1550nm (C-Band)</strong></td>
          <td>Extended Wavelength Validation</td>
          <td><strong>${record.totalLoss1550Db.toFixed(3)} dB</strong></td>
          <td>≤ 0.080 dB</td>
          <td>${record.totalLoss1550Db <= 0.08 ? 'PASS' : 'MONITOR'}</td>
        </tr>
      </tbody>
    </table>

    <div class="summary-card">
      <div style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase;">Engineering Metrology Analysis</div>
      <div style="font-size: 12px; margin-top: 4px; color: #1e293b;">
        <strong>Dominant Contributor:</strong> ${escapeHtml(record.dominantFactor)}<br>
        <strong>Technical Notes:</strong> ${escapeHtml(record.notes || 'Routine outside plant fiber fusion joint. Verified compliant with Telcordia GR-765-CORE.')}
      </div>
    </div>

    <div class="signatures">
      <div class="sig-line">
        ${escapeHtml(record.technicianName)}<br>
        Certified Field Splicer / Lead Lineman
      </div>
      <div>
        <div class="official-seal">
          NOC QA<br>ACCREDITED<br>METROLOGY
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generates bilingual Urdu & English WhatsApp notification for technician dispatch.
 * @param {object} record
 * @returns {string} Plain text WhatsApp message
 */
export function formatSpliceMfdOffsetCertWhatsApp(record0) {
  const record = _safe(record0);
  if (!record || typeof record !== 'object') return '';
  const dateStr = record.createdAt && !isNaN(new Date(record.createdAt)) ? new Date(record.createdAt).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' }) : 'Today';
  const leftName = FIBER_PROFILES[_canon(record.leftFiberType, Object.keys(FIBER_PROFILES))]?.name || _txt(record.leftFiberType, '');
  const rightName = FIBER_PROFILES[_canon(record.rightFiberType, Object.keys(FIBER_PROFILES))]?.name || _txt(record.rightFiberType, '');
  const _written = _boolWritten(record.isCompliant ?? record.isTelcordiaCompliant);
  const verdict = _written === false ? TELCORDIA_SPLICE_VERDICTS.REJECT_RESPLICE_MANDATED : determineSpliceQualityVerdict(record.totalLossDb);
  const _loss = _num(record.totalLossDb);
  const _tail = verdict.code === 'REJECT'
    ? '\u26a0\ufe0f *Excessive Loss! Re-cleave and re-splice mandated under Telcordia GR-765-CORE.*'
    : verdict.code === 'GRADE_C'
      ? '\u26a0\ufe0f *Conditional premises pass only - monitor power budget, re-splice advised for backbone.*'
      : '\u2705 *Approved for Outside Plant Splicing Tray Closing.*';
  return `\ud83d\udd2c *SHAHDARA FIBER NET - FUSION SPLICE QA CERTIFICATE*
\ud83d\udcdc *Cert No:* ${record.id || ''}
\ud83d\udcc5 *Date:* ${dateStr}
\ud83d\udccd *Location:* ${_txt(record.location, 'Outside Plant Joint Closure')}
\ud83d\udc77 *Technician:* ${_txt(record.technicianName, 'Shahdara Field Tech')}
${record.customer ? `\ud83d\udc64 *Subscriber:* ${_txt(record.customer.name, 'General Subscriber')} (${_txt(record.customer.zone, 'General Zone')})\n` : ''}
\ud83d\udd17 *Fiber Profiles:*
\u2022 Left: ${leftName}
\u2022 Right: ${rightName}
\u2022 Alignment: ${_canon(record.splicerType, Object.keys(SPLICER_ALIGNMENT_TYPES)) || ''}

\ud83d\udcca *Optical Joint Decomposition:*
\u2022 Cleave Tilt: ${_fmt(record.tiltAngleDeg, 2, 10)}\u00b0
\u2022 Net Lateral Core Offset: ${_fmt(record.netOffsetUm, 2, 10)} \u00b5m
\u2022 MFD Loss (\u03b1_MFD): ${_fmt(record.lossMfdDb, 3, 9.99)} dB
\u2022 Offset Loss (\u03b1_Offset): ${_fmt(record.lossOffsetDb, 3, 9.99)} dB
\u2022 Tilt Loss (\u03b1_Tilt): ${_fmt(record.lossTiltDb, 3, 9.99)} dB
\u26a1 *TOTAL INSERTION LOSS:* ${_fmt(record.totalLossDb, 3, 9.99)} dB (@ ${_canon(record.wavelength, Object.keys(OPERATING_WAVELENGTHS)) || ''}nm)
\ud83c\udfaf *Verdict:* ${verdict.code} - ${verdict.label}
\ud83c\uddf5\ud83c\uddf0 *\u0627\u0631\u062f\u0648 \u0631\u0632\u0644\u0679:* ${verdict.labelUrdu}

${_tail}
\ud83d\udcde *Shahdara NOC Metrology:* 042-37900000`;
}

/**
 * Generates compliant RFC-4180 CSV Export with UTF-8 BOM.
 * @param {Array} records
 * @returns {string} CSV text
 */
export function generateSpliceMfdOffsetCertsCsv(records = []) {
  const headers = [
    'Certificate ID',
    'Date',
    'Customer Name',
    'Customer Phone',
    'Location',
    'Technician',
    'Left Fiber',
    'Right Fiber',
    'Splicer Alignment',
    'Wavelength (nm)',
    'Tilt Angle (deg)',
    'Net Offset (um)',
    'MFD Loss (dB)',
    'Offset Loss (dB)',
    'Tilt Loss (dB)',
    'Total Loss (dB)',
    'Total Loss 1550 (dB)',
    'Verdict Code',
    'Status',
    'Dominant Factor'
  ];

  const rows = _rows(records).map(r => [
    r.id,
    typeof r.createdAt === 'string' ? r.createdAt.slice(0, 19).replace('T', ' ') : '',
    _txt(r.customer?.name, ''),
    _phone(r.customer?.phone) === 'Not recorded' ? '' : _phone(r.customer?.phone),
    _txt(r.location, ''),
    _txt(r.technicianName, ''),
    _canon(r.leftFiberType, Object.keys(FIBER_PROFILES)) || r.leftFiberType || '',
    _canon(r.rightFiberType, Object.keys(FIBER_PROFILES)) || r.rightFiberType || '',
    _canon(r.splicerType, Object.keys(SPLICER_ALIGNMENT_TYPES)) || r.splicerType || '',
    _canon(r.wavelength, Object.keys(OPERATING_WAVELENGTHS)) || r.wavelength || '',
    _fmt(r.tiltAngleDeg, 2, 10),
    _fmt(r.netOffsetUm, 2, 10),
    _fmt(r.lossMfdDb, 3, 9.99),
    _fmt(r.lossOffsetDb, 3, 9.99),
    _fmt(r.lossTiltDb, 3, 9.99),
    _fmt(r.totalLossDb, 3, 9.99),
    _fmt(r.totalLoss1550Db, 3, 9.99),
    _boolWritten(r.isCompliant ?? r.isTelcordiaCompliant) === false ? 'REJECT' : determineSpliceQualityVerdict(r.totalLossDb).code,
    _canon(r.status, ['CERTIFIED_PASS','REJECTED','ACTION_REQUIRED']) || (r.status && !_isPlaceholder(r.status) ? _norm(r.status).trim() : ''),
    _canon(r.dominantFactor, ['MFD_MISMATCH','CORE_OFFSET','ANGULAR_TILT','BALANCED']) || ''
  ]);

  const escapeCell = _csv;

  const csvBody = [headers, ...rows].map(row => row.map(escapeCell).join(',')).join('\r\n');
  return '\uFEFF' + csvBody;
}

/**
 * Interactive UI Modal Controller for HTML Dialog.
 */
export function setupSpliceMfdOffsetModal({
  dialogElement,
  triggerButton,
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  onToast = (msg) => console.log(msg),
  openPrintWindow = (html) => {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
    }
  }
} = {}) {
  if (!dialogElement) return null;

  const leftFiberSelect = dialogElement.querySelector('#spliceLeftFiberSelect');
  const rightFiberSelect = dialogElement.querySelector('#spliceRightFiberSelect');
  const splicerSelect = dialogElement.querySelector('#spliceSplicerSelect');
  const wavelengthSelect = dialogElement.querySelector('#spliceWavelengthSelect');
  const presetSelect = dialogElement.querySelector('#splicePresetSelect');
  const tiltInput = dialogElement.querySelector('#spliceTiltInput');
  const tiltValBadge = dialogElement.querySelector('#spliceTiltValBadge');
  const leftEccInput = dialogElement.querySelector('#spliceLeftEccInput');
  const rightEccInput = dialogElement.querySelector('#spliceRightEccInput');
  const technicianInput = dialogElement.querySelector('#spliceTechnicianInput');
  const locationInput = dialogElement.querySelector('#spliceLocationInput');
  const notesInput = dialogElement.querySelector('#spliceNotesInput');

  // Preview elements
  const svgContainer = dialogElement.querySelector('#spliceSvgContainer');
  const totalLossBadge = dialogElement.querySelector('#spliceTotalLossBadge');
  const verdictPill = dialogElement.querySelector('#spliceVerdictPill');
  const mfdLossBadge = dialogElement.querySelector('#spliceMfdLossBadge');
  const offsetLossBadge = dialogElement.querySelector('#spliceOffsetLossBadge');
  const tiltLossBadge = dialogElement.querySelector('#spliceTiltLossBadge');

  // History table
  const historyTbody = dialogElement.querySelector('#spliceHistoryTbody');
  const searchInput = dialogElement.querySelector('#spliceHistorySearch');
  const verdictFilter = dialogElement.querySelector('#spliceHistoryVerdictFilter');

  // Buttons
  const saveBtn = dialogElement.querySelector('#spliceSaveCertBtn');
  const printA4Btn = dialogElement.querySelector('#splicePrintA4Btn');
  const printPosBtn = dialogElement.querySelector('#splicePrintPosBtn');
  const exportCsvBtn = dialogElement.querySelector('#spliceExportCsvBtn');
  const whatsAppBtn = dialogElement.querySelector('#spliceWhatsAppBtn');
  const closeBtn = dialogElement.querySelector('#spliceCloseBtn');

  let activeCustomer = null;

  // Populate Select Dropdowns safely
  const doc = dialogElement?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const createOption = (val, text) => {
    if (doc?.createElement) {
      const opt = doc.createElement('option');
      opt.value = val;
      opt.textContent = text;
      return opt;
    }
    return { value: val, textContent: text, tagName: 'OPTION' };
  };

  if (leftFiberSelect && !leftFiberSelect.children.length) {
    Object.values(FIBER_PROFILES).forEach(f => {
      leftFiberSelect.appendChild(createOption(f.id, `${f.name} (MFD ~${f.nominalMfd1310Um}µm)`));
    });
  }

  if (rightFiberSelect && !rightFiberSelect.children.length) {
    Object.values(FIBER_PROFILES).forEach(f => {
      rightFiberSelect.appendChild(createOption(f.id, `${f.name} (MFD ~${f.nominalMfd1310Um}µm)`));
    });
  }

  if (splicerSelect && !splicerSelect.children.length) {
    Object.values(SPLICER_ALIGNMENT_TYPES).forEach(s => {
      splicerSelect.appendChild(createOption(s.id, `${s.name}`));
    });
  }

  if (presetSelect && presetSelect.children.length <= 1) {
    Object.values(SHAH_SPLICE_PRESETS).forEach(p => {
      presetSelect.appendChild(createOption(p.id, p.name));
    });
  }

  function getFormValues() {
    return {
      leftFiberType: leftFiberSelect?.value || 'ITU_G652D',
      rightFiberType: rightFiberSelect?.value || 'ITU_G652D',
      splicerType: splicerSelect?.value || 'CORE_PAS',
      wavelength: wavelengthSelect?.value || '1310',
      tiltAngleDeg: Number(tiltInput?.value) || 0.25,
      leftEccentricityUm: leftEccInput ? Number(leftEccInput.value) : 0.25,
      rightEccentricityUm: rightEccInput ? Number(rightEccInput.value) : 0.25
    };
  }

  function recalculate() {
    const values = getFormValues();
    if (tiltValBadge && tiltInput) {
      tiltValBadge.textContent = `${Number(tiltInput.value).toFixed(2)}°`;
    }

    const analysis = evaluateSpliceLoss(values);

    if (svgContainer) {
      svgContainer.innerHTML = renderSpliceMfdOffsetSvg(analysis);
    }
    if (totalLossBadge) {
      totalLossBadge.textContent = `${analysis.totalLossDb.toFixed(3)} dB`;
      totalLossBadge.style.color = analysis.verdict.colorHex;
    }
    if (verdictPill) {
      verdictPill.textContent = `${analysis.verdict.code}: ${analysis.verdict.label}`;
      verdictPill.className = `status-pill ${analysis.verdict.badgeClass}`;
      verdictPill.style.backgroundColor = analysis.verdict.colorHex + '22';
      verdictPill.style.color = analysis.verdict.colorHex;
    }
    if (mfdLossBadge) mfdLossBadge.textContent = `${analysis.lossMfdDb.toFixed(3)} dB`;
    if (offsetLossBadge) offsetLossBadge.textContent = `${analysis.lossOffsetDb.toFixed(3)} dB`;
    if (tiltLossBadge) tiltLossBadge.textContent = `${analysis.lossTiltDb.toFixed(3)} dB`;

    return analysis;
  }

  function renderHistory() {
    if (!historyTbody) return;
    const records = getSavedSpliceMfdOffsetCerts(storage);
    const query = searchInput?.value.trim().toLowerCase() || '';
    const filterV = verdictFilter?.value || 'ALL';

    const filtered = records.filter(r => {
      if (filterV !== 'ALL' && (r.verdict?.code || '') !== filterV) return false;
      if (query) {
        const text = `${r.id} ${r.location} ${r.technicianName} ${r.customer?.name || ''} ${r.leftFiberType} ${r.rightFiberType}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      historyTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 20px; color:#94a3b8;">No fusion splice QA records found.</td></tr>`;
      return;
    }

    historyTbody.innerHTML = filtered.map(r => `
      <tr>
        <td style="font-family: monospace; font-weight: 600;">${escapeHtml(r.id)}</td>
        <td>${r.createdAt ? r.createdAt.slice(0, 10) : ''}</td>
        <td>${escapeHtml(r.customer?.name || r.location || 'OSP Enclosure')}</td>
        <td>${escapeHtml(r.leftFiberType.replace('ITU_', ''))} → ${escapeHtml(r.rightFiberType.replace('ITU_', ''))}</td>
        <td><strong>${r.totalLossDb.toFixed(3)} dB</strong></td>
        <td><span class="status-pill ${r.verdict?.badgeClass || 'badge-pass'}">${escapeHtml(r.verdict?.code || 'PASS')}</span></td>
        <td>
          <button class="btn btn-sm btn-secondary" data-action="print-pos" data-id="${escapeHtml(r.id)}">Slip</button>
          <button class="btn btn-sm btn-secondary" data-action="print-a4" data-id="${escapeHtml(r.id)}">Cert</button>
        </td>
      </tr>
    `).join('');

    // Attach row button events
    historyTbody.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = btn.getAttribute('data-action');
        const id = btn.getAttribute('data-id');
        const record = records.find(x => x.id === id);
        if (!record) return;

        if (action === 'print-pos') {
          openPrintWindow(generateSpliceMfdOffsetCertHtml(record, { format: 'POS' }));
        } else if (action === 'print-a4') {
          openPrintWindow(generateSpliceMfdOffsetCertHtml(record, { format: 'A4' }));
        }
      });
    });
  }

  // Event Listeners
  [leftFiberSelect, rightFiberSelect, splicerSelect, wavelengthSelect, leftEccInput, rightEccInput].forEach(el => {
    el?.addEventListener('change', recalculate);
    el?.addEventListener('input', recalculate);
  });
  tiltInput?.addEventListener('input', recalculate);

  presetSelect?.addEventListener('change', () => {
    const pid = presetSelect.value;
    const p = SHAH_SPLICE_PRESETS[pid];
    if (!p) return;

    if (leftFiberSelect) leftFiberSelect.value = p.leftFiberType;
    if (rightFiberSelect) rightFiberSelect.value = p.rightFiberType;
    if (splicerSelect) splicerSelect.value = p.splicerType;
    if (wavelengthSelect) wavelengthSelect.value = p.wavelength;
    if (tiltInput) tiltInput.value = p.tiltAngleDeg;
    if (leftEccInput) leftEccInput.value = p.leftEccentricityUm;
    if (rightEccInput) rightEccInput.value = p.rightEccentricityUm;
    if (technicianInput) technicianInput.value = p.technicianName;
    if (locationInput) locationInput.value = p.location;

    recalculate();
    onToast(`Applied field preset: ${p.name}`);
  });

  saveBtn?.addEventListener('click', () => {
    const values = getFormValues();
    const record = buildSpliceMfdOffsetRecord({
      customer: activeCustomer,
      ...values,
      technicianName: technicianInput?.value || 'Certified Specialist',
      location: locationInput?.value || 'Outside Plant Enclosure',
      notes: notesInput?.value || ''
    });

    const ok = saveSpliceMfdOffsetCert(record, storage);
    if (ok) {
      onToast(`Saved Splice Certificate ${record.id}!`);
      renderHistory();
    } else {
      onToast('Error saving record.');
    }
  });

  printA4Btn?.addEventListener('click', () => {
    const values = getFormValues();
    const record = buildSpliceMfdOffsetRecord({
      customer: activeCustomer,
      ...values,
      technicianName: technicianInput?.value,
      location: locationInput?.value,
      notes: notesInput?.value
    });
    const html = generateSpliceMfdOffsetCertHtml(record, { format: 'A4' });
    openPrintWindow(html);
  });

  printPosBtn?.addEventListener('click', () => {
    const values = getFormValues();
    const record = buildSpliceMfdOffsetRecord({
      customer: activeCustomer,
      ...values,
      technicianName: technicianInput?.value,
      location: locationInput?.value,
      notes: notesInput?.value
    });
    const html = generateSpliceMfdOffsetCertHtml(record, { format: 'POS' });
    openPrintWindow(html);
  });

  exportCsvBtn?.addEventListener('click', () => {
    const records = getSavedSpliceMfdOffsetCerts(storage);
    if (!records.length) {
      onToast('No saved records to export.');
      return;
    }
    const csv = generateSpliceMfdOffsetCertsCsv(records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shahdara_splice_mfd_qa_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported CSV successfully!');
  });

  whatsAppBtn?.addEventListener('click', () => {
    const values = getFormValues();
    const record = buildSpliceMfdOffsetRecord({
      customer: activeCustomer,
      ...values,
      technicianName: technicianInput?.value,
      location: locationInput?.value,
      notes: notesInput?.value
    });
    const text = formatSpliceMfdOffsetCertWhatsApp(record);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      onToast('WhatsApp dispatch notice copied to clipboard!');
    }
  });

  searchInput?.addEventListener('input', renderHistory);
  verdictFilter?.addEventListener('change', renderHistory);

  triggerButton?.addEventListener('click', () => {
    if (typeof dialogElement.showModal === 'function') {
      dialogElement.showModal();
    } else {
      dialogElement.setAttribute('open', '');
    }
    recalculate();
    renderHistory();
  });

  closeBtn?.addEventListener('click', () => {
    if (typeof dialogElement.close === 'function') {
      dialogElement.close();
    } else {
      dialogElement.removeAttribute('open');
    }
  });

  recalculate();
  renderHistory();

  return {
    recalculate,
    populateCustomer: (c) => {
      activeCustomer = c;
      if (locationInput && c) {
        locationInput.value = `${c.name || 'Subscriber'} Premises Drop (${c.mohalla || c.zone || 'Shahdara'})`;
      }
      recalculate();
    },
    renderHistory
  };
}

function escapeHtml(str) {
  return _norm(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}
