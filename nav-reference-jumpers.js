/**
 * Shahdara ISP - Field Optical Reference Test Cords (TRC / Reference Jumpers) & Zero-Loss Baseline Referencing Assistant
 *
 * Provides FTTH optical test technicians, field linesmen, and certification inspectors with:
 * - IEC 61280-4-1, TIA-526-14-C, and ISO/IEC 14763-3 Tier-1 OLTS referencing metrology
 * - Method A (1-Jumper), Method B (2-Jumper), and Method C (3-Jumper) reference calibration
 * - Reference Grade Test Cord (TRC) qualification (IL <= 0.10 dB, ORL >= 65 dB, concentricity < 0.5 µm)
 * - Reference verification verification loss check (<= 0.20 dB mated pair threshold)
 * - Pure-vector responsive SVG schematic depicting Light Source, TRC cords, mating sleeves, and OPM
 * - LocalStorage persistence (shahdara_reference_jumpers_audits_v1), bilingual WhatsApp dispatch, and RFC-4180 CSV export
 */

export const REF_JUMPERS_STORAGE_KEY = 'shahdara_reference_jumpers_audits_v1';

// Strict input helpers: explicit unknown/invalid never falls back to a
// best-case default that could certify a verdict. Missing inputs keep
// their documented defaults; Urdu/Arabic digits are parsed.
function normDigits(v){return String(v).replace(/[\uFF10-\uFF19]/g,c=>String(c.charCodeAt(0)-0xFF10)).replace(/\uFF0D/g,'-').replace(/\uFF0E/g,'.').replace(/\uFF0B/g,'+').replace(/[\u06F0-\u06F9]/g,c=>String(c.charCodeAt(0)%16)).replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)%16)).replace(/\u066B/g,'.').replace(/\u066C/g,'').replace(/\u2212/g,'-');}
function strictNum(v){if(typeof v==='number')return v;if(typeof v!=='string')return NaN;const t=normDigits(v).trim();return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)?Number(t):NaN;}
function keyNorm(v){return typeof v==='string'?normDigits(v).replace(/[\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,'').trim().toUpperCase().replace(/[\s\-\/.]+/g,'_').replace(/^_+|_+$/g,''):'';}
const PLACEHOLDERS=new Set(['unknown','n/a','na','null','none','not-set','-','--','tbd']);
function isPlaceholder(v){if(v===undefined||v===null)return true;if(typeof v!=='string')return false;const t=v.replace(/[\u0640\u200B-\u200F\u202A-\u202E]/g,'').trim().toLowerCase().replace(/^[\[({]+/,'').replace(/[\])}.\u3002]+$/,'').trim();return t===''||PLACEHOLDERS.has(t);}
function cleanText(v,fallback){if(isPlaceholder(v))return fallback;const t=String(v).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,'').replace(/[\r\n]+/g,' ').trim();return t||fallback;}
const GETTER_BAD=Symbol('getterBad');
function safeGet(o,k){try{return o===null||o===undefined?undefined:o[k];}catch(e){return GETTER_BAD;}}
function safeCopy(o){const out={};if(!o||typeof o!=='object')return out;for(const k of Object.keys(o)){const v=safeGet(o,k);if(v!==GETTER_BAD)out[k]=v;}return out;}
function clampNum(v,lo,hi){return Math.min(hi,Math.max(lo,v));}
function lookupKey(v,dict){return canonFrom(v,Object.keys(dict));}
const REF_STATUSES=['COMPLIANT','INVALID_INPUT','TRC_REJECTED','LINK_EXCESSIVE_LOSS','LINK_MARGINAL'];
function canonFrom(v,list){const k=keyNorm(v);if(list.includes(k))return k;const flat=k.replace(/_/g,'');return list.find(x=>x.replace(/_/g,'')===flat)||k;}
function flagVal(v,def){if(v===undefined||v===null)return def;if(typeof v==='boolean')return v;if(v===1||v===0)return v===1;if(typeof v==='string'){const t=normDigits(v).replace(/[\u0640\u200B-\u200F\u202A-\u202E]/g,'').trim().toLowerCase().replace(/[.\u3002]+$/,'');if(['true','yes','1'].includes(t))return true;if(['false','no','0'].includes(t))return false;}return null;}
function escapeXml(v){return String(v===undefined||v===null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function cleanAudit(raw,dict,list,keyName,passKeys){const r=safeCopy(raw);if('technician'in r)r.technician=cleanText(r.technician,'Field Technician');if('area'in r)r.area=cleanText(r.area,'Shahdara Town');if(r.metrics&&typeof r.metrics==='object'){const m=safeCopy(r.metrics);if(m.method&&typeof m.method==='object'){const meth=safeCopy(m.method);const mk=lookupKey(meth.id,dict);if(mk in dict)meth.id=mk;m.method=meth;}const sk=canonFrom(m[keyName],list);if(list.includes(sk))m[keyName]=sk;for(const pk of passKeys)if(pk in m)m[pk]=flagVal(m[pk],false)===true;if(typeof m.targetCore==='string')m.targetCore=keyNorm(m.targetCore);r.metrics=m;}return r;}
function csvCell(v){if(typeof v==='number'&&Number.isFinite(v))return String(v);if(typeof v==='boolean')return String(v);let t=v===undefined||v===null||isPlaceholder(v)?'':String(v).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,'');if(/^[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';}
function dispNum(v,def=0){const n=strictNum(v);return Number.isFinite(n)?n:def;}

export const REFERENCING_METHODS = {
  METHOD_A_1_JUMPER: {
    id: 'METHOD_A_1_JUMPER',
    name: 'Method A: 1-Jumper Reference (Measures Both End Connectors)',
    standard: 'IEC 61280-4-1 / TIA-526-14-C Method A',
    jumpersUsed: 1,
    description: 'Reference set with 1 launch cord. Measures fiber link plus both patch panel terminal connections. Recommended for FTTH drop certification.',
    terminalConnectionsIncluded: 2,
    formula: 'Link Loss = Measured Power - P_ref'
  },
  METHOD_B_2_JUMPER: {
    id: 'METHOD_B_2_JUMPER',
    name: 'Method B: 2-Jumper Reference with Adapter (Measures One End Connector)',
    standard: 'IEC 61280-4-1 / TIA-526-14-C Method B',
    jumpersUsed: 2,
    description: 'Reference set with launch and receive cords connected via reference adapter. Measures fiber link plus one end connection.',
    terminalConnectionsIncluded: 1,
    formula: 'Link Loss = Measured Power - P_ref (Adjusted for 1 connector)'
  },
  METHOD_C_3_JUMPER: {
    id: 'METHOD_C_3_JUMPER',
    name: 'Method C: 3-Jumper Reference (Zero Terminal Connector Offset)',
    standard: 'IEC 61280-4-1 / TIA-526-14-C Method C',
    jumpersUsed: 3,
    description: 'Reference set with 3 cords and 2 adapters. Excludes both terminal mated connections; isolates installed fiber cable and intermediate splices only.',
    terminalConnectionsIncluded: 0,
    formula: 'Link Loss = Measured Power - P_ref (Excludes both end bulkheads)'
  }
};

export const JUMPER_GRADES = {
  SC_APC_REF: {
    id: 'SC_APC_REF',
    name: 'SC/APC Grade-A Reference Jumper (0.10 dB Max IL / 65 dB ORL)',
    maxInsertionLossDb: 0.10,
    minReturnLossDb: 65,
    concentricityMicrons: 0.3,
    ferruleMaterial: 'Precision Zirconia Ceramic',
    isReferenceGrade: true
  },
  SC_UPC_REF: {
    id: 'SC_UPC_REF',
    name: 'SC/UPC Grade-A Reference Jumper (0.10 dB Max IL / 55 dB ORL)',
    maxInsertionLossDb: 0.10,
    minReturnLossDb: 55,
    concentricityMicrons: 0.3,
    ferruleMaterial: 'Precision Zirconia Ceramic',
    isReferenceGrade: true
  },
  LC_APC_REF: {
    id: 'LC_APC_REF',
    name: 'LC/APC Grade-A Reference Jumper (0.10 dB Max IL / 65 dB ORL)',
    maxInsertionLossDb: 0.10,
    minReturnLossDb: 65,
    concentricityMicrons: 0.3,
    ferruleMaterial: 'Precision Zirconia Ceramic',
    isReferenceGrade: true
  },
  STANDARD_PATCH_CORD: {
    id: 'STANDARD_PATCH_CORD',
    name: 'Standard Commercial Patch Cord (0.35 dB Typ IL / 50 dB ORL)',
    maxInsertionLossDb: 0.40,
    minReturnLossDb: 50,
    concentricityMicrons: 1.2,
    ferruleMaterial: 'Standard Ceramic',
    isReferenceGrade: false
  }
};

export const REF_JUMPERS_PRESETS = [
  {
    id: 'shahdara-olt-trc-1jumper',
    name: 'Shahdara OLT Port Baseline 1-Jumper Method A (SC/APC Reference)',
    area: 'Shahdara Core',
    method: 'METHOD_A_1_JUMPER',
    launchJumper: 'SC_APC_REF',
    tailJumper: 'SC_APC_REF',
    wavelengthNm: 1310,
    referencePowerDbm: -3.00,
    trcVerificationLossDb: 0.08,
    measuredLinkPowerDbm: -18.45,
    technician: 'Rashid Mahmood (Fiber Lead)',
    notes: 'Tier-1 OLTS baseline referencing for FTTH feeder cable drop certification.'
  },
  {
    id: 'begum-kot-fat-2jumper',
    name: 'Begum Kot Distribution Ring FAT Drop 2-Jumper Method B',
    area: 'Begum Kot',
    method: 'METHOD_B_2_JUMPER',
    launchJumper: 'SC_UPC_REF',
    tailJumper: 'SC_APC_REF',
    wavelengthNm: 1550,
    referencePowerDbm: -4.50,
    trcVerificationLossDb: 0.12,
    measuredLinkPowerDbm: -16.20,
    technician: 'Arshad Ali (Senior Tech)',
    notes: 'Distribution ring fiber testing with hybrid SC/UPC to SC/APC reference cords.'
  },
  {
    id: 'ravi-siphon-backhaul-3jumper',
    name: 'Ravi Siphon High-Span Trunk 3-Jumper Method C (Zero-End Offset)',
    area: 'Ravi Siphon',
    method: 'METHOD_C_3_JUMPER',
    launchJumper: 'LC_APC_REF',
    tailJumper: 'LC_APC_REF',
    wavelengthNm: 1550,
    referencePowerDbm: -2.00,
    trcVerificationLossDb: 0.06,
    measuredLinkPowerDbm: -8.85,
    technician: 'Sajjad Malik',
    notes: 'Long-haul metro span baseline excluding terminal test jumper insertion loss.'
  },
  {
    id: 'worn-jumper-rejection-alert',
    name: 'Worn Commercial Patch Cord Rejection Alert (0.42 dB Excessive Loss)',
    area: 'Jia Musa',
    method: 'METHOD_A_1_JUMPER',
    launchJumper: 'STANDARD_PATCH_CORD',
    tailJumper: 'SC_APC_REF',
    wavelengthNm: 1310,
    referencePowerDbm: -3.50,
    trcVerificationLossDb: 0.42, // Exceeds 0.20 dB limit!
    measuredLinkPowerDbm: -19.00,
    technician: 'Tariq Butt',
    notes: 'Commercial cord used as TRC; failed verification test with excessive insertion loss.'
  }
];

/**
 * Calculates optical link attenuation and evaluates TRC reference jumper compliance.
 */
export function calculateReferenceJumpersMetrics(params = {}) {
  if (!params || typeof params !== 'object') params = {};
  const rawMethod = safeGet(params, 'method');
  const rawLaunch = safeGet(params, 'launchJumper');
  const rawTail = safeGet(params, 'tailJumper');
  const rawWave = safeGet(params, 'wavelengthNm');
  const rawRef = safeGet(params, 'referencePowerDbm');
  const rawTrc = safeGet(params, 'trcVerificationLossDb');
  const rawMeas = safeGet(params, 'measuredLinkPowerDbm');
  const getterBad = [rawMethod, rawLaunch, rawTail, rawWave, rawRef, rawTrc, rawMeas].includes(GETTER_BAD);
  const methodKey = rawMethod === undefined ? 'METHOD_A_1_JUMPER' : lookupKey(rawMethod, REFERENCING_METHODS);
  const methodValid = Object.prototype.hasOwnProperty.call(REFERENCING_METHODS, methodKey);
  const method = methodValid ? REFERENCING_METHODS[methodKey] : {
    id: methodKey || 'UNKNOWN_METHOD',
    name: 'Unknown referencing method (not verified)',
    standard: 'Not verified',
    jumpersUsed: 0,
    description: 'Unknown method cannot certify a reference baseline.',
    terminalConnectionsIncluded: 0,
    formula: 'Not verified'
  };

  const gradeOf = (v) => {
    const key = v === undefined ? 'SC_APC_REF' : lookupKey(v, JUMPER_GRADES);
    if (Object.prototype.hasOwnProperty.call(JUMPER_GRADES, key)) return { grade: JUMPER_GRADES[key], valid: true };
    return { grade: { id: key || 'UNKNOWN_GRADE', name: 'Unknown jumper (not reference grade)', maxInsertionLossDb: 0.40, minReturnLossDb: 0, concentricityMicrons: 0, ferruleMaterial: 'Unknown', isReferenceGrade: false }, valid: false };
  };
  const launch = gradeOf(rawLaunch);
  const tail = gradeOf(rawTail);
  const launchJumper = launch.grade;
  const tailJumper = tail.grade;

  const wavelengthNum = rawWave === undefined ? 1310 : strictNum(rawWave);
  const wavelengthValid = [850, 1270, 1310, 1490, 1550, 1625, 1650].includes(wavelengthNum);
  const wavelengthNm = wavelengthValid ? wavelengthNum : 0;
  const refNum = rawRef === undefined ? -3.00 : strictNum(rawRef);
  const refValid = Number.isFinite(refNum) && refNum >= -60 && refNum <= 20;
  const referencePowerDbm = Number.isFinite(refNum) ? clampNum(refNum, -60, 20) : 0;
  const trcNum = rawTrc === undefined ? 0.08 : strictNum(rawTrc);
  const trcValid = Number.isFinite(trcNum) && trcNum >= 0 && trcNum <= 10;
  const trcVerificationLossDb = Number.isFinite(trcNum) ? clampNum(trcNum, 0, 10) : 0;
  const measNum = rawMeas === undefined ? -18.45 : strictNum(rawMeas);
  const measValid = Number.isFinite(measNum) && measNum >= -80 && measNum <= 20;
  const measuredLinkPowerDbm = Number.isFinite(measNum) ? clampNum(measNum, -80, 20) : 0;

  const maxAllowedVerificationLossDb = 0.20;
  const trcVerificationPass = !getterBad && trcValid && trcVerificationLossDb <= maxAllowedVerificationLossDb;

  let trcQualityRating;
  if (!trcValid) {
    trcQualityRating = 'REJECTED (Invalid verification reading)';
  } else if (trcVerificationLossDb <= 0.10) {
    trcQualityRating = 'EXCELLENT (Ultra-Low Loss Grade-A TRC)';
  } else if (trcVerificationLossDb <= maxAllowedVerificationLossDb) {
    trcQualityRating = 'ACCEPTABLE (Within Standard 0.20 dB Limit)';
  } else if (trcVerificationLossDb <= 0.30) {
    trcQualityRating = 'MARGINAL (Clean & Re-Inspect Connectors)';
  } else {
    trcQualityRating = 'REJECTED (Worn / Contaminated / Non-TRC Cord)';
  }

  const powersValid = refValid && measValid;
  const rawLoss = powersValid ? Math.round((referencePowerDbm - measuredLinkPowerDbm) * 100) / 100 : NaN;
  const lossValid = powersValid && rawLoss >= 0;
  const calculatedLinkLossDb = lossValid ? rawLoss : NaN;

  let measurementUncertaintyDb = 0.15;
  if (!launchJumper.isReferenceGrade || !tailJumper.isReferenceGrade) {
    measurementUncertaintyDb += 0.35;
  }
  if (!trcVerificationPass) {
    measurementUncertaintyDb += 0.50;
  }

  const maxSpanLossBudgetDb = 20.0;
  const spanLossPass = !getterBad && lossValid && calculatedLinkLossDb <= maxSpanLossBudgetDb;
  const inputValid = !getterBad && methodValid && launch.valid && tail.valid && wavelengthValid && trcValid && lossValid;

  let status = 'COMPLIANT';
  if (!inputValid) {
    status = 'INVALID_INPUT';
  } else if (!trcVerificationPass) {
    status = 'TRC_REJECTED';
  } else if (!spanLossPass) {
    status = 'LINK_EXCESSIVE_LOSS';
  } else if (calculatedLinkLossDb > 16.0) {
    status = 'LINK_MARGINAL';
  }

  return {
    method,
    launchJumper,
    tailJumper,
    wavelengthNm,
    referencePowerDbm,
    trcVerificationLossDb,
    maxAllowedVerificationLossDb,
    trcVerificationPass,
    trcQualityRating,
    measuredLinkPowerDbm,
    calculatedLinkLossDb,
    measurementUncertaintyDb: Math.round(measurementUncertaintyDb * 100) / 100,
    maxSpanLossBudgetDb,
    spanLossPass,
    inputValid,
    status
  };
}

/**
 * Renders pure-vector SVG schematic depicting OLTS Light Source, TRC cords, reference adapters, and OPM.
 */
export function renderReferenceJumpersSvg(metrics, options = {}) {
  const isDark = flagVal(safeGet(options, 'isDark') === GETTER_BAD ? undefined : safeGet(options, 'isDark'), false) === true;
  const base = (metrics && typeof metrics === 'object') ? safeCopy(metrics) : calculateReferenceJumpersMetrics();
  const methodObj = (base.method && typeof base.method === 'object') ? safeCopy(base.method) : {};
  const launchObj = (base.launchJumper && typeof base.launchJumper === 'object') ? safeCopy(base.launchJumper) : {};
  const tailObj = (base.tailJumper && typeof base.tailJumper === 'object') ? safeCopy(base.tailJumper) : {};
  const waveNum = strictNum(base.wavelengthNm);
  const statusKey = canonFrom(base.status, REF_STATUSES);
  const m = {
    method: { name: cleanText(methodObj.name, 'Unknown method'), standard: cleanText(methodObj.standard, 'Not verified'), jumpersUsed: clampNum(dispNum(methodObj.jumpersUsed), 0, 3), terminalConnectionsIncluded: clampNum(dispNum(methodObj.terminalConnectionsIncluded), 0, 2) },
    launchJumper: { name: cleanText(launchObj.name, 'Unknown') },
    tailJumper: { name: cleanText(tailObj.name, 'Unknown') },
    wavelengthNm: [850, 1270, 1310, 1490, 1550, 1625, 1650].includes(waveNum) ? waveNum : 0,
    referencePowerDbm: clampNum(dispNum(base.referencePowerDbm), -60, 20),
    trcVerificationLossDb: clampNum(dispNum(base.trcVerificationLossDb), 0, 10),
    maxAllowedVerificationLossDb: clampNum(dispNum(base.maxAllowedVerificationLossDb, 0.20), 0, 1),
    measuredLinkPowerDbm: clampNum(dispNum(base.measuredLinkPowerDbm), -80, 20),
    calculatedLinkLossDb: Number.isFinite(strictNum(base.calculatedLinkLossDb)) ? clampNum(strictNum(base.calculatedLinkLossDb), 0, 100) : '\u2014',
    measurementUncertaintyDb: clampNum(dispNum(base.measurementUncertaintyDb), 0, 5),
    trcQualityRating: cleanText(base.trcQualityRating, 'REJECTED'),
    trcVerificationPass: flagVal(base.trcVerificationPass, false) === true,
    status: REF_STATUSES.includes(statusKey) ? statusKey : 'INVALID_INPUT'
  };

  const width = 760;
  const height = 280;

  const bgColor = isDark ? '#0f172a' : '#f8fafc';
  const cardBg = isDark ? '#1e293b' : '#ffffff';
  const borderColor = isDark ? '#334155' : '#e2e8f0';
  const textPrimary = isDark ? '#f1f5f9' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';

  // Quality indicator color
  let trcColor = m.trcVerificationPass ? '#10b981' : '#ef4444';
  if (!m.trcVerificationPass || m.trcVerificationLossDb > m.maxAllowedVerificationLossDb) {
    trcColor = '#ef4444'; // Red
  } else if (m.trcVerificationLossDb > 0.10) {
    trcColor = '#f59e0b'; // Amber
  }

  // Component coordinates
  const slsX = 60;
  const opmX = width - 130;
  const yCenter = 100;

  return `
  <svg class="ref-jumpers-svg nav-fluid-svg" viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Optical Reference Test Cords and Referencing Method Diagram">
    <!-- Background Canvas -->
    <rect width="${width}" height="${height}" rx="10" fill="${bgColor}" stroke="${borderColor}" stroke-width="1.5"/>

    <!-- Header Section -->
    <g transform="translate(30, 26)">
      <text x="0" y="0" font-family="'DM Sans', system-ui, sans-serif" font-size="13" font-weight="700" fill="${textPrimary}">
        ${escapeXml(m.method.name)}
      </text>
      <text x="0" y="18" font-family="'DM Sans', system-ui, sans-serif" font-size="10.5" font-weight="500" fill="${textMuted}">
        Wavelength: ${m.wavelengthNm} nm · Reference Power P_ref: ${m.referencePowerDbm.toFixed(2)} dBm · Standard: ${escapeXml(String(m.method.standard).split(' / ')[0])}
      </text>
      <!-- TRC Verification Badge -->
      <g transform="translate(${width - 270}, -10)">
        <rect width="210" height="26" rx="13" fill="${trcColor}" fill-opacity="0.15" stroke="${trcColor}" stroke-width="1.5"/>
        <circle cx="14" cy="13" r="5" fill="${trcColor}"/>
        <text x="26" y="17" font-family="'DM Sans', system-ui, sans-serif" font-size="10" font-weight="700" fill="${trcColor}">
          TRC VERIF: ${m.trcVerificationLossDb.toFixed(2)} dB (${m.trcVerificationPass ? 'PASS' : 'FAIL'})
        </text>
      </g>
    </g>

    <!-- Schematic Drawing -->
    <g>
      <!-- Stabilized Light Source (SLS) Unit -->
      <g transform="translate(${slsX}, ${yCenter})">
        <rect x="-40" y="-35" width="80" height="70" rx="8" fill="${cardBg}" stroke="${borderColor}" stroke-width="2"/>
        <circle cx="0" cy="-6" r="14" fill="#3b82f6" fill-opacity="0.15" stroke="#3b82f6" stroke-width="1.5"/>
        <text x="0" y="-2" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="800" fill="#3b82f6">SLS</text>
        <text x="0" y="16" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="9" font-weight="700" fill="${textPrimary}">Laser Source</text>
        <text x="0" y="27" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="7.5" font-weight="500" fill="${textMuted}">P_ref: ${m.referencePowerDbm} dBm</text>
      </g>

      <!-- Launch TRC Cord -->
      <path d="M ${slsX + 40} ${yCenter} Q 210 ${yCenter - 25} 300 ${yCenter}" fill="none" stroke="#10b981" stroke-width="3"/>
      <rect x="160" y="${yCenter - 38}" width="120" height="18" rx="4" fill="${cardBg}" stroke="#10b981" stroke-width="1"/>
      <text x="220" y="${yCenter - 25}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="700" fill="#10b981">
        Launch TRC (Grade-A)
      </text>

      <!-- Center Mating Sleeve / DUT Link -->
      <g transform="translate(340, ${yCenter})">
        <rect x="-35" y="-25" width="70" height="50" rx="6" fill="${cardBg}" stroke="${trcColor}" stroke-width="1.5"/>
        <text x="0" y="-8" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="700" fill="${trcColor}">
          ${m.method.jumpersUsed === 1 ? 'Adapter &amp; DUT' : 'Reference Sleeve'}
        </text>
        <text x="0" y="6" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="9.5" font-weight="800" fill="${textPrimary}">
          ${m.trcVerificationLossDb.toFixed(2)} dB
        </text>
        <text x="0" y="18" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="7" font-weight="600" fill="${textMuted}">
          Mated Jumper IL
        </text>
      </g>

      <!-- Tail TRC Cord -->
      <path d="M 375 ${yCenter} Q 500 ${yCenter + 25} ${opmX - 40} ${yCenter}" fill="none" stroke="#10b981" stroke-width="3"/>
      <rect x="440" y="${yCenter + 18}" width="110" height="18" rx="4" fill="${cardBg}" stroke="#10b981" stroke-width="1"/>
      <text x="495" y="${yCenter + 31}" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="700" fill="#10b981">
        Tail TRC (${escapeXml(m.tailJumper.name.split(' ')[0])})
      </text>

      <!-- Optical Power Meter (OPM) Unit -->
      <g transform="translate(${opmX}, ${yCenter})">
        <rect x="-40" y="-35" width="80" height="70" rx="8" fill="${cardBg}" stroke="${borderColor}" stroke-width="2"/>
        <circle cx="0" cy="-6" r="14" fill="#047857" fill-opacity="0.15" stroke="#047857" stroke-width="1.5"/>
        <text x="0" y="-2" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="800" fill="#047857">OPM</text>
        <text x="0" y="16" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="9" font-weight="700" fill="${textPrimary}">Power Meter</text>
        <text x="0" y="27" text-anchor="middle" font-family="'DM Sans', system-ui, sans-serif" font-size="7.5" font-weight="600" fill="${trcColor}">Rx: ${m.measuredLinkPowerDbm} dBm</text>
      </g>
    </g>

    <!-- Bottom Telemetry HUD Cards -->
    <g transform="translate(30, ${height - 95})">
      <!-- Card 1: Calculated Link Loss -->
      <rect x="0" y="0" width="165" height="66" rx="6" fill="${cardBg}" stroke="${borderColor}" stroke-width="1"/>
      <text x="12" y="16" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="600" fill="${textMuted}">CALCULATED LINK LOSS</text>
      <text x="12" y="38" font-family="'DM Sans', system-ui, sans-serif" font-size="14" font-weight="700" fill="${textPrimary}">${m.calculatedLinkLossDb} dB</text>
      <text x="12" y="54" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="500" fill="${textMuted}">P_ref - Measured Rx</text>

      <!-- Card 2: TRC Verification Status -->
      <rect x="175" y="0" width="170" height="66" rx="6" fill="${cardBg}" stroke="${borderColor}" stroke-width="1"/>
      <text x="187" y="16" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="600" fill="${textMuted}">TRC VERIFICATION IL</text>
      <text x="187" y="38" font-family="'DM Sans', system-ui, sans-serif" font-size="14" font-weight="700" fill="${trcColor}">${m.trcVerificationLossDb} dB</text>
      <text x="187" y="54" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="500" fill="${textMuted}">Limit: &lt;= 0.20 dB (IEC)</text>

      <!-- Card 3: TRC Rating -->
      <rect x="355" y="0" width="185" height="66" rx="6" fill="${cardBg}" stroke="${borderColor}" stroke-width="1"/>
      <text x="367" y="16" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="600" fill="${textMuted}">TRC QUALITY RATING</text>
      <text x="367" y="38" font-family="'DM Sans', system-ui, sans-serif" font-size="11" font-weight="700" fill="${trcColor}">${escapeXml(m.trcQualityRating.split(' ')[0])}</text>
      <text x="367" y="54" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="500" fill="${textMuted}">Launch: ${escapeXml(m.launchJumper.name.split(' ')[0])}</text>

      <!-- Card 4: Uncertainty -->
      <rect x="550" y="0" width="150" height="66" rx="6" fill="${cardBg}" stroke="${borderColor}" stroke-width="1"/>
      <text x="562" y="16" font-family="'DM Sans', system-ui, sans-serif" font-size="8.5" font-weight="600" fill="${textMuted}">UNCERTAINTY</text>
      <text x="562" y="38" font-family="'DM Sans', system-ui, sans-serif" font-size="14" font-weight="700" fill="${textPrimary}">±${m.measurementUncertaintyDb} dB</text>
      <text x="562" y="54" font-family="'DM Sans', system-ui, sans-serif" font-size="8" font-weight="500" fill="${textMuted}">Terminal Conn: ${m.method.terminalConnectionsIncluded}</text>
    </g>

    <!-- Footer Status Line -->
    <g transform="translate(30, ${height - 12})">
      <text x="0" y="0" font-family="'DM Sans', system-ui, sans-serif" font-size="9" font-weight="600" fill="${textMuted}">
        Compliance Status: <tspan font-weight="700" fill="${trcColor}">${escapeXml(m.status)}</tspan> · Reference Grade Core Concentricity: <tspan font-weight="700" fill="${textPrimary}">&lt; 0.5 µm</tspan>
      </text>
      <text x="${width - 60}" y="0" text-anchor="end" font-family="'DM Sans', system-ui, sans-serif" font-size="9" font-weight="500" fill="${textMuted}">
        IEC 61280-4-1 / TIA-526-14-C
      </text>
    </g>
  </svg>
  `;
}

/**
 * Loads saved reference jumper audit records from storage.
 */
export function loadReferenceJumpersAuditLog(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(REF_JUMPERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(r => r && typeof r === 'object') : [];
  } catch {
    return [];
  }
}

/**
 * Saves reference jumper audit records to storage.
 */
export function saveReferenceJumpersAuditLog(records = [], storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return;
  try {
    const clean = (Array.isArray(records) ? records : []).filter(r => r && typeof r === 'object').map(raw => cleanAudit(raw, REFERENCING_METHODS, REF_STATUSES, 'status', ['trcVerificationPass']));
    storage.setItem(REF_JUMPERS_STORAGE_KEY, JSON.stringify(clean.slice(0, 50)));
  } catch {}
}

/**
 * Clears saved reference jumper audit records.
 */
export function clearReferenceJumpersAuditLog(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage) return;
  try {
    storage.removeItem(REF_JUMPERS_STORAGE_KEY);
  } catch {}
}

/**
 * Generates bilingual WhatsApp text for field dispatch.
 */
export function formatReferenceJumpersWhatsAppText(record) {
  const rawMetrics = record && typeof record === 'object' ? safeGet(record, 'metrics') : undefined;
  if (!record || typeof record !== 'object' || !rawMetrics || rawMetrics === GETTER_BAD || typeof rawMetrics !== 'object' || !safeGet(rawMetrics, 'method') || safeGet(rawMetrics, 'method') === GETTER_BAD) {
    return '*SHAHDARA ISP - OPTICAL TRC REFERENCING AUDIT* ❌\nTRC verification NOT VERIFIED: audit record is missing or damaged.';
  }
  const m = safeCopy(rawMetrics);
  const methodObj = (m.method && typeof m.method === 'object') ? safeCopy(m.method) : {};
  const pass = flagVal(m.trcVerificationPass, false) === true;
  const statusEmoji = pass ? '✅' : '❌';
  const waveNum = strictNum(m.wavelengthNm);
  const wavelengthNm = [850, 1270, 1310, 1490, 1550, 1625, 1650].includes(waveNum) ? waveNum : 0;
  const statusKey = canonFrom(m.status, REF_STATUSES);
  const status = REF_STATUSES.includes(statusKey) ? statusKey : 'INVALID_INPUT';
  const loss = Number.isFinite(strictNum(m.calculatedLinkLossDb)) ? clampNum(strictNum(m.calculatedLinkLossDb), 0, 100) : '\u2014';
  const field = (k, fb) => cleanText(safeGet(record, k) === GETTER_BAD ? undefined : safeGet(record, k), fb);
  return `*SHAHDARA ISP - OPTICAL TRC REFERENCING AUDIT* ${statusEmoji}
----------------------------------------
*Test ID:* ${field('id', 'TRC-RECORD')}
*Date:* ${field('date', 'Not recorded')}
*Technician:* ${field('technician', 'Field Technician')}
*Area / Node:* ${field('area', 'Shahdara Town')}
*Referencing Method:* ${cleanText(methodObj.name, 'Unknown method')}

*CALIBRATION & VERIFICATION:*
- Wavelength: ${wavelengthNm} nm
- Reference Power (P_ref): ${clampNum(dispNum(m.referencePowerDbm), -60, 20)} dBm
- TRC Mated Verification Loss: ${clampNum(dispNum(m.trcVerificationLossDb), 0, 10)} dB (Max: ${clampNum(dispNum(m.maxAllowedVerificationLossDb, 0.20), 0, 1)} dB)
- TRC Verification Status: ${pass ? 'PASSED (Reference Grade Validated)' : 'FAILED (Worn / Contaminated Cord)'}
- TRC Quality Rating: ${cleanText(m.trcQualityRating, 'REJECTED')}

*INSTALLED LINK ATTENUATION:*
- Measured Rx Power: ${clampNum(dispNum(m.measuredLinkPowerDbm), -80, 20)} dBm
- Calculated Link Loss: ${loss} dB
- Measurement Uncertainty: \u00B1${clampNum(dispNum(m.measurementUncertaintyDb), 0, 5)} dB
- Compliance Status: ${status}

*URDU SUMMARY / خلاصہ:*
آپٹیکل ٹیسٹ ریفرنس کارڈ (TRC) زیرو-لاس کیلیبریشن ${pass ? 'کامیاب رہی' : 'فیل ہو گئی ہے، کیبل تبدیل کریں'}۔ کل لنک لاس ${loss} dB ریکارڈ ہوا۔
----------------------------------------
_Shahdara Tier-1 OLTS Certification Dispatch_`;
}

/**
 * Generates RFC-4180 compliant CSV export of audit records.
 */
export function generateReferenceJumpersCsv(records = []) {
  const headers = [
    'TestId',
    'Date',
    'Area',
    'Technician',
    'Method',
    'WavelengthNm',
    'ReferencePowerDbm',
    'TrcVerificationLossDb',
    'TrcPass',
    'MeasuredPowerDbm',
    'CalculatedLinkLossDb',
    'UncertaintyDb',
    'Status',
    'Notes'
  ];

  const rows = (Array.isArray(records) ? records : [])
    .filter(r => r && typeof r === 'object' && safeGet(r, 'metrics') && safeGet(r, 'metrics') !== GETTER_BAD && typeof safeGet(r, 'metrics') === 'object')
    .map(raw => {
    const r = safeCopy(raw);
    const m = safeCopy(r.metrics);
    const methodObj = (m.method && typeof m.method === 'object') ? safeCopy(m.method) : {};
    const mk = lookupKey(methodObj.id, REFERENCING_METHODS);
    const sk = canonFrom(m.status, REF_STATUSES);
    return [
      csvCell(r.id),
      csvCell(r.date),
      csvCell(r.area),
      csvCell(r.technician),
      csvCell(Object.prototype.hasOwnProperty.call(REFERENCING_METHODS, mk) ? mk : methodObj.id),
      csvCell(m.wavelengthNm),
      csvCell(m.referencePowerDbm),
      csvCell(m.trcVerificationLossDb),
      csvCell(flagVal(m.trcVerificationPass, false) === true),
      csvCell(m.measuredLinkPowerDbm),
      csvCell(Number.isFinite(strictNum(m.calculatedLinkLossDb)) ? clampNum(strictNum(m.calculatedLinkLossDb), 0, 100) : ''),
      csvCell(m.measurementUncertaintyDb),
      csvCell(REF_STATUSES.includes(sk) ? sk : m.status),
      csvCell(r.notes)
    ].join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Modal controller for Field Reference Test Cords Assistant.
 */
export function setupMobileRefJumpersModal(state = {}, options = {}) {
  const doc = options.document || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;

  const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const modal = doc.getElementById('mobileRefJumpersModal');
  const openBtn = doc.getElementById('mobileMoreRefJumpersBtn');
  const closeBtn = doc.getElementById('mobileRefJumpersModalCloseBtn');

  const presetSelect = doc.getElementById('refJumpersPresetSelect');
  const methodSelect = doc.getElementById('refJumpersMethodSelect');
  const launchSelect = doc.getElementById('refJumpersLaunchSelect');
  const tailSelect = doc.getElementById('refJumpersTailSelect');
  const waveSelect = doc.getElementById('refJumpersWavelengthSelect');
  const prefInput = doc.getElementById('refJumpersPrefInput');
  const verifInput = doc.getElementById('refJumpersVerifInput');
  const rxPowerInput = doc.getElementById('refJumpersRxPowerInput');
  const techInput = doc.getElementById('refJumpersTechInput');
  const areaInput = doc.getElementById('refJumpersAreaInput');
  const notesInput = doc.getElementById('refJumpersNotesInput');

  const svgContainer = doc.getElementById('refJumpersSvgContainer');
  const statLoss = doc.getElementById('refJumpersStatLoss');
  const statVerif = doc.getElementById('refJumpersStatVerif');
  const statRating = doc.getElementById('refJumpersStatRating');
  const statUncertainty = doc.getElementById('refJumpersStatUncertainty');

  const saveAuditBtn = doc.getElementById('refJumpersSaveAuditBtn');
  const copyWhatsappBtn = doc.getElementById('refJumpersCopyWhatsappBtn');
  const exportCsvBtn = doc.getElementById('refJumpersExportCsvBtn');
  const clearHistoryBtn = doc.getElementById('refJumpersClearHistoryBtn');
  const historyList = doc.getElementById('refJumpersHistoryList');

  const getParams = () => ({
    method: methodSelect?.value || 'METHOD_A_1_JUMPER',
    launchJumper: launchSelect?.value || 'SC_APC_REF',
    tailJumper: tailSelect?.value || 'SC_APC_REF',
    wavelengthNm: waveSelect?.value || '1310',
    referencePowerDbm: prefInput?.value || '-3.00',
    trcVerificationLossDb: verifInput?.value || '0.08',
    measuredLinkPowerDbm: rxPowerInput?.value || '-18.45'
  });

  const renderView = () => {
    const isDark = doc.documentElement && doc.documentElement.getAttribute('data-theme') === 'dark';
    const params = getParams();
    const metrics = calculateReferenceJumpersMetrics(params);

    if (svgContainer) {
      svgContainer.innerHTML = renderReferenceJumpersSvg(metrics, { isDark });
    }

    if (statLoss) {
      statLoss.textContent = `${metrics.calculatedLinkLossDb} dB`;
    }
    if (statVerif) {
      statVerif.textContent = `${metrics.trcVerificationLossDb} dB (${metrics.trcVerificationPass ? 'PASS' : 'FAIL'})`;
      statVerif.style.color = metrics.trcVerificationPass ? '#10b981' : '#ef4444';
    }
    if (statRating) {
      statRating.textContent = metrics.trcQualityRating.split(' ')[0];
      statRating.style.color = metrics.trcVerificationPass ? '#10b981' : '#ef4444';
    }
    if (statUncertainty) {
      statUncertainty.textContent = `±${metrics.measurementUncertaintyDb} dB`;
    }
  };

  const renderHistory = () => {
    if (!historyList) return;
    const records = loadReferenceJumpersAuditLog(storage);
    if (!records.length) {
      historyList.innerHTML = '<li class="empty-log-item nav-log-empty">No reference jumper calibrations recorded yet.</li>';
      return;
    }

    historyList.innerHTML = records.map(r => `
      <li class="history-item nav-log-item">
        <div class="nav-log-head">
          <span>${r.id} · ${r.area}</span>
          <span class="${r.metrics.trcVerificationPass ? 'nav-audit-verdict-pass' : 'nav-audit-verdict-fail'}">${r.metrics.trcVerificationPass ? 'TRC PASS' : 'TRC FAIL'}</span>
        </div>
        <div class="nav-log-meta">
          ${r.date} · Tech: ${r.technician} · ${r.metrics.method.name.split(':')[0]} · ${r.metrics.wavelengthNm}nm
        </div>
        <div>
          Link Loss: <strong>${r.metrics.calculatedLinkLossDb} dB</strong> · TRC Verif: <strong>${r.metrics.trcVerificationLossDb} dB</strong>
        </div>
      </li>
    `).join('');
  };

  if (presetSelect) {
    presetSelect.addEventListener('change', () => {
      const preset = REF_JUMPERS_PRESETS.find(p => p.id === presetSelect.value);
      if (preset) {
        if (methodSelect) methodSelect.value = preset.method;
        if (launchSelect) launchSelect.value = preset.launchJumper;
        if (tailSelect) tailSelect.value = preset.tailJumper;
        if (waveSelect) waveSelect.value = String(preset.wavelengthNm);
        if (prefInput) prefInput.value = preset.referencePowerDbm;
        if (verifInput) verifInput.value = preset.trcVerificationLossDb;
        if (rxPowerInput) rxPowerInput.value = preset.measuredLinkPowerDbm;
        if (techInput) techInput.value = preset.technician;
        if (areaInput) areaInput.value = preset.area;
        if (notesInput) notesInput.value = preset.notes;
        renderView();
      }
    });
  }

  [methodSelect, launchSelect, tailSelect, waveSelect, prefInput, verifInput, rxPowerInput].forEach(el => {
    if (el) {
      el.addEventListener('change', renderView);
      el.addEventListener('input', renderView);
    }
  });

  if (saveAuditBtn) {
    saveAuditBtn.addEventListener('click', () => {
      const params = getParams();
      const metrics = calculateReferenceJumpersMetrics(params);
      const record = {
        id: `TRC-${Date.now().toString(36).toUpperCase()}`,
        date: new Date().toLocaleString(),
        area: areaInput?.value || 'Shahdara Area',
        technician: techInput?.value || 'Field Technician',
        notes: notesInput?.value || '',
        params,
        metrics
      };
      const records = loadReferenceJumpersAuditLog(storage);
      records.unshift(record);
      saveReferenceJumpersAuditLog(records, storage);
      renderHistory();
      if (typeof options.onToast === 'function') {
        options.onToast('TRC reference audit saved successfully');
      }
    });
  }

  if (copyWhatsappBtn) {
    copyWhatsappBtn.addEventListener('click', () => {
      const params = getParams();
      const metrics = calculateReferenceJumpersMetrics(params);
      const record = {
        id: `TRC-${Date.now().toString(36).toUpperCase()}`,
        date: new Date().toLocaleString(),
        area: areaInput?.value || 'Shahdara Area',
        technician: techInput?.value || 'Field Technician',
        notes: notesInput?.value || '',
        params,
        metrics
      };
      const text = formatReferenceJumpersWhatsAppText(record);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(text);
      }
      if (typeof options.onToast === 'function') {
        options.onToast('WhatsApp dispatch copied to clipboard');
      }
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      const records = loadReferenceJumpersAuditLog(storage);
      if (!records.length) {
        if (typeof options.onToast === 'function') options.onToast('No records to export');
        return;
      }
      const csvStr = generateReferenceJumpersCsv(records);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(csvStr);
      }
      if (typeof options.onToast === 'function') {
        options.onToast('CSV audit export copied to clipboard');
      }
    });
  }

  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', () => {
      clearReferenceJumpersAuditLog(storage);
      renderHistory();
      if (typeof options.onToast === 'function') {
        options.onToast('Calibration history cleared');
      }
    });
  }

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      renderView();
      renderHistory();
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

  // Initial render
  renderView();
  renderHistory();

  return {
    open: () => {
      if (modal) {
        if (typeof modal.showModal === 'function') modal.showModal();
        else modal.setAttribute('open', '');
        renderView();
        renderHistory();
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
