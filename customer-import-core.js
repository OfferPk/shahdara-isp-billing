/**
 * Bulk Add Customers — pure logic (parser, package matching, row status, save, undo).
 * UI lives in customer-import.js. No DOM here, so it is unit-tested directly.
 *
 * Accepts forgiving lines such as
 *   ALI, 15MBPS, 3000RS        SAIM, 5MBPS, 1500        TOUSEEF 5MBPS, 1000
 * Separators: comma, tab, semicolon, pipe or plain spaces. Speed: 5mbps, 15 MB, 10 Mb/s.
 * Amount: 3000, 3000rs, Rs 3,000, PKR 1500, 1500/-. Optional phone (03xx…, +92…) and area.
 * A CSV/TSV header row (name, package/speed, fee/amount, phone, area…) is detected and used.
 */
import { addCustomer } from './core.js';
import { BILL_PACKAGES, billPackageByLabel } from './package-catalog.js';
import { applyCustomerPlan } from './customer-plan.js';
import { validateCustomerName, validatePakistanPhone } from './form-validation.js';

const PHONE_RE = /(?:(?:\+?92|0092)[\s-]?\(\s*(3\d{2})\)[\s-]?(\d{7})|\(\s*0(3\d{2})\)[\s-]?(\d{7})|0(3\d{2})[.\s-](\d{3})[.\s-](\d{4})|0(3\d{2})\.(\d{7})|(?:\+?92[\s-]?|0092[\s-]?|0)?3\d{2}[\s-]?\d{7})(?!\d)/;
const SPEED_RE = /(\d+(?:\.\d+)?)\s*(?:mbps|mb\/s|mbs|mb|mbit)(?![a-z])/i;
const DATA_RE = /(\d+(?:\.\d+)?)\s*(gb|tb)(?![a-z])/i;
const UNLIMITED_RE = /\bunlimited\b/i;
const MARKED_AMOUNT_RE = [
  /(?:\brs\.?|\bpkr|₨)\s*:?\s*(\d[\d,]*(?:\.\d+)?)/i,
  /(\d[\d,]*(?:\.\d+)?)\s*(?:\/-|rs\b\.?|rs(?=[^a-z]|$)|pkr\b|rupees?\b)/i
];
const BARE_AMOUNT_RE = /(?<![\w.])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{2,7}(?:\.\d+)?)(?![\w])/g;

const HEADER_KEYS = {
  name: /^(customer\s*)?(name|naam|customer|نام|کسٹمر)(\s*name)?$/,
  package: /^(package(\s*name)?|pkg|(connection\s*)?speed(\s*\(?mbps\)?)?|plan|internet|connection|mbps|package\s*\(?mbps\)?|پیکیج|اسپیڈ|پیکج)$/,
  fee: /^(monthly\s*)?(fee|amount|price|rs|pkr|bill|rate|charges?|monthly|فیس|رقم|بل)(\s*\(?(rs|pkr)\)?)?$/,
  phone: /^((customer\s*)?(phone|mobile|cell|contact|number|whatsapp)(\s*(no|number))?|فون|موبائل|نمبر|واٹس\s*ایپ)$/,
  area: /^((area|mohalla|address|location|zone|block|street)(\s+(area|mohalla|address|name))?|علاقہ|محلہ|پتہ)$/
};

/** Urdu (۰-۹), Arabic-Indic (٠-٩) and fullwidth digits -> ASCII, so a list
 *  typed/pasted with Urdu digits parses the same as an English one. */
export const normalizeDigits = value => String(value ?? '')
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xff10));

/** A name/area cell that a spreadsheet would run as a formula on re-export. */
export const looksLikeFormula = value => /^[=+\-@]/.test(String(value ?? '').trim());

export const MAX_IMPORT_FEE = 999999;


export const normName = s => String(s ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function normPhone(s) {
  const d = normalizeDigits(s).replace(/\D/g, '');
  if (!d) return '';
  // Only a real mobile shape folds to local form: a short 0092 number or
  // a 92 landline must not mint a plausible-looking mobile.
  if (d.startsWith('0092') && d.length === 14 && d[4] === '3') return `0${d.slice(4)}`;
  if (d.startsWith('92') && d.length === 12 && d[2] === '3') return `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith('3')) return `0${d}`;
  return d;
}
const isArchivedFlag = v => v === true || v === 1
  || (typeof v === 'string' && ['true', 'yes', '1', 'archived', 'cancelled', 'canceled', 'opt-out', 'opted-out', 'haan', '\u06c1\u0627\u06ba'].includes(v.trim().toLowerCase()));
// An archived-by-status record is archived too: it must not block a
// fresh import of the same name and phone as a duplicate.
const isArchivedCustomer = c => isArchivedFlag(c?.archived) || isArchivedFlag(c?.isArchived)
  || ['archived', 'cancelled', 'canceled'].includes(String(c?.status ?? '').trim().toLowerCase());
// Placeholder mobiles (03000000000, one repeated digit) are not a
// customer's phone: the bulk wizard already refuses them, core too.
const isPlaceholderPhone = value => {
  const d = normPhone(value);
  return d === '03000000000' || /^0(\d)\1{9}$/.test(d);
};
const strictFee = v => {
  if (typeof v === 'number') return Number.isFinite(v) && Math.round(v) >= 1 && Math.round(v) <= MAX_IMPORT_FEE ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const raw = normalizeDigits(v).trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const rounded = Math.round(Number(raw));
  return rounded >= 1 && rounded <= MAX_IMPORT_FEE ? rounded : null;
};
const toAmount = s => {
  const raw = normalizeDigits(s).trim();
  // Scientific/hex spellings ("1e5", "0x5dc") are typed errors, never fees.
  if (!/^\d[\d,]*(\.\d+)?$/.test(raw)) return null;
  // Semicolon-CSV decimal comma ("3000,50") is 3000.50, never 300050.
  const n = /^\d+,\d{1,2}$/.test(raw) ? Number(raw.replace(',', '.')) : Number(raw.replace(/,/g, ''));
  // Fees are whole rupees (the preview fee box steps by 1): round, never
  // silently truncate paisa, and refuse absurd amounts instead of billing them.
  const rounded = Math.round(n);
  // Sub-rupee (0.4 -> 0) and cap-overflow (999999.6 -> 1000000) fees are
  // invalid, never a silent zero / over-cap fee.
  return Number.isFinite(n) && rounded >= 1 && rounded <= MAX_IMPORT_FEE ? rounded : null;
};

/** Parse an explicit fee cell: { fee, invalid } — a typed-but-wrong fee
 *  (formula, negative, zero, text, absurd) is invalid, NOT absent, so the
 *  package price must never silently replace what the operator typed. */
export function parseFeeCell(cell) {
  const raw = normalizeDigits(cell).trim();
  if (!raw) return { fee: null, invalid: false };
  if (/^[=+\-]/.test(raw)) return { fee: null, invalid: true };
  // Spaced grouping ("3 000") is the same fee the free-line parser accepts.
  const unwrapped = raw.replace(/^[[({]\s*(.*?)\s*[\])}]$/, (m, g) => g)
    .replace(/\s*(?:\/\s*month|per\s+month|monthly|only)\s*$/i, '').trim();
  const kMatch = unwrapped.replace(/(rs\.?|pkr|₨)/gi, '').trim().match(/^(\d+(?:\.\d+)?)\s*k$/i);
  if (kMatch) { const fee = toAmount(String(Number(kMatch[1]) * 1000)); return { fee, invalid: fee == null }; }
  const cleaned = unwrapped.replace(/(rs\.?|pkr|₨|\/-|rupees?)/gi, '').trim().replace(/^(\d{1,3}(?: \d{3})+)(\.\d+)?$/, (m, g, d) => g.replace(/ /g, '') + (d ?? ''));
  const fee = toAmount(cleaned);
  return { fee, invalid: fee == null };
}
const tidy = s => String(s ?? '').replace(/^[\s,;:|\-–—.\[\]{}()'"“”‘’]+|[\s,;:|\-–—\[\]{}()'"“”‘’]+$/g, '').replace(/\s+/g, ' ').trim();
// Area cells a spreadsheet would run as a formula on re-export lose the
// leading formula characters (the bulk-wizard defuse rule, now in core too).
const defuseArea = s => tidy(s).replace(/^[=+\-@]+/, '').trim();

/** Split one delimited line, honouring "quoted, cells". */
export function splitDelimited(line, delim) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) quoted = true;
    else if (ch === delim) { out.push(cell.trim()); cell = ''; }
    else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

/** Split pasted text into records, honouring quoted cells that contain
 *  newlines (Excel/Sheets CSV). Each record keeps its starting line number
 *  so "Line N" in the preview matches the pasted text. */
export function splitRecords(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const records = [];
  let cur = '';
  let startLine = 1;
  let line = 1;
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      cur += ch;
      if (ch === '"' && src[i + 1] === '"') { cur += src[++i]; }
      else if (ch === '"') quoted = false;
      else if (ch === '\n') line++;
    } else if (ch === '"' && /(?:^|[,\t;|])\s*$/.test(cur)) { quoted = true; cur += ch; }
    else if (ch === '\n') {
      records.push({ text: cur, line: startLine });
      cur = ''; line++; startLine = line;
    } else cur += ch;
  }
  if (cur.trim() || records.length === 0) records.push({ text: cur, line: startLine });
  return records.filter(r => r.text.trim());
}

/** Package for a speed/data/fee combination, or a custom label (speed text) when nothing matches. */
const PLACEHOLDER_WORDS = new Set(['unknown', 'n/a', 'na', 'none', 'not set', 'no package', '-', '—', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
/** 'unknown', 'N/A - not set', 'none / unknown': placeholder compounds are no package. */
export const isPlaceholderPackageLabel = value => {
  const label = tidy(value).toLowerCase();
  if (!label) return true;
  if (PLACEHOLDER_WORDS.has(label)) return true;
  const parts = label.split(/\s+[-/–—]\s+/).filter(Boolean);
  return parts.length > 1 && parts.every(part => PLACEHOLDER_WORDS.has(part));
};

export function matchPackage({ speed = null, dataGb = null, unlimited = false, fee = null, raw = '' } = {}) {
  const foldNum = v => (typeof v === 'number' && Number.isFinite(v) ? v
    : typeof v === 'string' && /^\d+(\.\d+)?$/.test(normalizeDigits(v).trim()) ? Number(normalizeDigits(v).trim()) : null);
  speed = foldNum(speed); dataGb = foldNum(dataGb); fee = fee == null ? null : strictFee(fee);
  const byLabel = raw ? billPackageByLabel(raw) : null;
  if (byLabel) return { packageId: byLabel.id, packageLabel: byLabel.label, fee: fee ?? byLabel.price, feeFromPackage: fee == null };
  if (!(speed > 0)) return { packageId: null, packageLabel: /^\s*0\s*(mbps|mb\/s|mbs|mb|mbit)\b/i.test(raw) || isPlaceholderPackageLabel(raw) ? '' : tidy(raw), fee, feeFromPackage: false };
  let candidates = BILL_PACKAGES.filter(p => p.speedMbps === speed);
  if (dataGb != null) candidates = candidates.filter(p => p.dataLimit === `${dataGb} GB`);
  else if (unlimited) candidates = candidates.filter(p => !p.dataLimit);
  const byPrice = fee != null ? candidates.find(p => p.price === fee) : null;
  const plan = byPrice || (candidates.length === 1 ? candidates[0] : null);
  if (plan) return { packageId: plan.id, packageLabel: plan.label, fee: fee ?? plan.price, feeFromPackage: fee == null };
  const label = `${speed} Mbps${dataGb != null ? ` / ${dataGb}GB` : unlimited ? ' Unlimited' : ''}`;
  return { packageId: null, packageLabel: label, fee, feeFromPackage: false };
}

/** Pull phone, speed, data, amount out of free text; what is left is name (+ area). */
export function parseFreeLine(line) {
  let rest = ` ${normalizeDigits(line).replace(/^\s*\d{1,4}\s*[.)]\s+/, '')} `;
  // A CNIC typed next to the name is not a customer field here; keep it
  // out of the stored name instead of polluting it.
  rest = rest.replace(/\b\d{5}-\d{7}-\d\b/g, ' , ').replace(/(?<![\d+\-])\d{13}(?![\d-])/g, ' , ');
  const take = re => { const m = rest.match(re); if (m) rest = rest.replace(m[0], ' , '); return m; };
  const phoneM = take(PHONE_RE);
  const speedM = take(SPEED_RE);
  const dataM = take(DATA_RE);
  const unlimited = UNLIMITED_RE.test(rest);
  if (unlimited) rest = rest.replace(UNLIMITED_RE, ' , ');
  let fee = null;
  // A phone-shaped token that is not a valid mobile (one digit short /
  // long) is a phone error, not a fee error, and stays out of the area.
  let phoneInvalid = false;
  if (!phoneM) {
    const badPhone = rest.match(/(?<![\d+])(?:\+?92[\s-]?|0092[\s-]?|0)3\d[\d\s-]{6,}\d(?![\d])/);
    if (badPhone && badPhone[0].replace(/\D/g, '').length >= 10) {
      phoneInvalid = true;
      rest = rest.replace(badPhone[0], ' , ');
    }
  }
  // An explicitly negative amount is a typed error, not a positive fee
  // with the sign ignored.
  const feeInvalid = /(?:^|[\s,;|])-\s*(?:rs\.?|pkr)?\s*\d/i.test(rest)
    // A marked zero fee ("Rs 0", "0/-") is typed-but-wrong, not absent:
    // the package price must not silently replace it.
    || /(?:\brs\.?|\bpkr|₨)\s*:?\s*0+(?:\.0+)?(?![\d.])/i.test(rest)
    || /(?<![\w.,])0+(?:\.0+)?\s*(?:\/-|rs\b\.?|pkr\b|rupees?\b)/i.test(rest)
    || [...rest.matchAll(/(?<![\w.])(\d[\d,]{6,})(?![\w])/g)].some(m => Number(m[1].replace(/,/g, '')) > MAX_IMPORT_FEE);
  // A register number typed with its hash ('#101') is not the fee.
  rest = rest.replace(/#\s*\d+\b/g, ' , ');
  for (const re of MARKED_AMOUNT_RE) { const m = take(re); if (m) { fee = toAmount(m[1]); break; } }
  if (fee == null) {
    const kFee = rest.match(/(?<![\w.])(\d+(?:\.\d+)?)\s*k\b/i);
    if (kFee && toAmount(String(Number(kFee[1]) * 1000)) >= 100) {
      fee = toAmount(String(Number(kFee[1]) * 1000));
      rest = rest.replace(kFee[0], ' , ');
    }
  }
  if (fee == null) {
    const spaced = rest.match(/(?<![\w.])(\d{1,3}(?: \d{3})+)(?![\w])/);
    if (spaced && toAmount(spaced[1].replace(/ /g, '')) >= 100) {
      fee = toAmount(spaced[1].replace(/ /g, ''));
      rest = rest.replace(spaced[0], ' , ');
    }
  }
  if (fee == null) {
    const bare = [...rest.matchAll(BARE_AMOUNT_RE)].filter(m => toAmount(m[1]) >= 100);
    const m = bare.at(-1);
    if (m) { fee = toAmount(m[1]); rest = rest.slice(0, m.index) + ' , ' + rest.slice(m.index + m[0].length); }
  }
  rest = rest.replace(/\b(rs\.?|pkr|rupees?)\b/gi, ' ');
  rest = rest.replace(/\b(whats?app|phone|mobile|contact|cell|tel|mob|ph|fee|amount|area|mohalla|address)\s*[:#-]\s*/gi, ' , ');
  rest = rest.replace(/\b(whats?app|tel|mob|ph)\b/gi, ' ');
  rest = rest.replace(/\s*(?:\/\s*month|per\s+month|monthly|only)\s*(?=[,\t;|]|$)/gi, ' ');
  const parts = (rest.includes('"')
    ? splitDelimited(rest, ',').flatMap(part => part.split(/[\t;|]+/))
    : rest.split(/[,\t;|]+/)).map(tidy).filter(Boolean);
  return {
    name: parts[0] ?? '',
    area: defuseArea(parts.slice(1).filter(part => part !== '/').join(', ')),
    phone: phoneM ? normPhone(phoneM[0]) : '',
    speed: speedM && Number(speedM[1]) > 0 ? Number(speedM[1]) : null,
    dataGb: dataM && Number(dataM[1]) > 0 ? Number(dataM[1]) * (dataM[2].toLowerCase() === 'tb' ? 1000 : 1) : null,
    unlimited,
    fee: feeInvalid ? null : fee,
    feeInvalid,
    phoneInvalid
  };
}

function detectHeader(lines) {
  const first = lines[0] ?? '';
  const delim = first.includes('\t') ? '\t' : first.includes(',') ? ',' : first.includes(';') ? ';' : first.includes('|') ? '|' : null;
  if (!delim) return null;
  const cells = splitDelimited(first, delim).map(c => normalizeDigits(c).replace(/[_-]+/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}() ]+/gu, ' ').replace(/\s+/g, ' ').trim());
  if (cells.some(c => /\d{3,}/.test(c))) return null;
  const map = {};
  cells.forEach((c, i) => {
    for (const [key, re] of Object.entries(HEADER_KEYS)) if (map[key] === undefined && re.test(c)) { map[key] = i; break; }
  });
  return Object.keys(map).length >= 2 && map.name !== undefined ? { delim, map } : null;
}

/**
 * Parse pasted/uploaded text into editable rows.
 * @returns {{ rows: Array<Object>, header: boolean }}
 */
export function parseCustomerList(text) {
  const records = splitRecords(text).map(r => ({ ...r, text: r.text.replace(/\u00a0/g, ' ') }));
  const lines = records.map(r => r.text);
  const header = detectHeader(lines);
  const body = header ? records.slice(1) : records;
  const rows = [];
  body.forEach(record => {
    const line = record.text;
    const lineNo = record.line;
    let p;
    if (header) {
      const cells = splitDelimited(line, header.delim);
      const cell = key => (header.map[key] !== undefined ? cells[header.map[key]] ?? '' : '');
      const pkg = normalizeDigits(cell('package'));
      const s = pkg.match(SPEED_RE) || pkg.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
      const d = pkg.match(DATA_RE);
      const feeCell = cell('fee');
      const feeParsed = parseFeeCell(feeCell);
      p = {
        name: tidy(cell('name')), area: defuseArea(cell('area')), phone: normPhone(cell('phone')) || '',
        speed: s && Number(s[1]) > 0 ? Number(s[1]) : null,
        dataGb: d && Number(d[1]) > 0 ? Number(d[1]) * (/tb/i.test(d[0]) ? 1000 : 1) : null,
        unlimited: UNLIMITED_RE.test(pkg),
        fee: feeParsed.fee, feeInvalid: feeParsed.invalid, rawPackage: normalizeDigits(pkg)
      };
      // A phone/area-only row is shown as a fixable error row, never
      // silently dropped from the preview count.
      if (!p.name && !p.fee && !pkg && !p.phone && !p.area) return;
    } else {
      p = parseFreeLine(line);
    }
    const pkg = matchPackage({ speed: p.speed, dataGb: p.dataGb, unlimited: p.unlimited, fee: p.fee, raw: p.rawPackage ?? '' });
    rows.push({
      key: `r${lineNo}`, line: lineNo, raw: line.trim(),
      name: p.name,
      phone: p.phone, area: p.area,
      packageId: pkg.packageId, packageLabel: pkg.packageLabel,
      // A typed-but-wrong fee stays empty (status flags it); the package
      // price never silently replaces it.
      fee: p.feeInvalid ? null : pkg.fee, feeFromPackage: p.feeInvalid ? false : pkg.feeFromPackage,
      feeInvalid: Boolean(p.feeInvalid), phoneInvalid: Boolean(p.phoneInvalid),
      include: null
    });
  });
  return { rows, header: Boolean(header) };
}

/** Re-derive package id/fee after the user edits a row's package text. */
export function updateRowPackage(row, label) {
  if (!row || typeof row !== 'object') return null;
  const plan = billPackageByLabel(label);
  // A placeholder label ('unknown', 'N/A') is no package at all, never
  // a package name stored on the customer.
  const cleanLabel = isPlaceholderPackageLabel(label) ? '' : tidy(label);
  // A typed fee that is not a real fee is flagged, never kept as-is
  // for the import step to trip over.
  const typedFeeInvalid = !row.feeFromPackage && row.fee != null && strictFee(row.fee) == null;
  // A fee that came from the old package follows the new package; a fee
  // the operator typed (feeFromPackage false) is kept as typed.
  const fee = typedFeeInvalid ? null
    : row.feeFromPackage ? (plan ? plan.price : null) : (row.fee ?? (plan ? plan.price : null));
  return { ...row, packageLabel: cleanLabel, packageId: plan ? plan.id : null, fee, feeInvalid: typedFeeInvalid, feeFromPackage: row.feeFromPackage ? Boolean(plan) : row.fee == null && Boolean(plan) };
}

export const ROW_STATUS = {
  ok: { label: 'OK', tone: 'ok' },
  'missing-fee': { label: 'Missing fee', tone: 'warn' },
  duplicate: { label: 'Duplicate', tone: 'warn' },
  'dup-file': { label: 'Duplicate in file', tone: 'warn' },
  error: { label: 'Fix', tone: 'error' }
};

/**
 * Status per row. Duplicate = same name as an existing customer and the same phone (or no phone
 * to tell them apart); "Duplicate in file" = repeated earlier in the list. Rows with a status other
 * than OK are skipped unless the user ticks them (error rows can never be added).
 */
export function computeStatuses(rows, customers = []) {
  const existing = (Array.isArray(customers) ? customers : [])
    .filter(c => c && typeof c === 'object' && !isArchivedCustomer(c))
    .map(c => ({ c, n: normName(c.name), p: isPlaceholderPhone(c.phone) ? '' : normPhone(c.phone) }));
  const seen = [];
  return (Array.isArray(rows) ? rows : []).filter(row => row && typeof row === 'object').map(row => {
    const n = normName(row.name);
    const p = normPhone(row.phone);
    const nameCheck = validateCustomerName(row.name ?? '');
    let status = 'ok';
    let detail = '';
    if (!nameCheck.valid) { status = 'error'; detail = nameCheck.message; }
    else if (looksLikeFormula(row.name)) { status = 'error'; detail = 'Name looks like a spreadsheet formula — remove the first character.'; }
    else if (row.feeInvalid || Number(row.fee) > MAX_IMPORT_FEE || Number(row.fee) < 0) { status = 'error'; detail = 'Fee looks wrong — fix it or clear it.'; }
    else if (row.phoneInvalid || isPlaceholderPhone(row.phone)) { status = 'error'; detail = 'Phone number looks wrong.'; }
    else if (row.phone && !validatePakistanPhone(row.phone).valid && !validatePakistanPhone(row.phone).tip) { status = 'error'; detail = 'Phone number looks wrong.'; }
    else {
      const match = existing.find(e => (e.n === n && (!p || !e.p || e.p === p)) || (p && e.p === p));
      const twin = seen.find(s => (s.n === n && (!p || !s.p || s.p === p)) || (p && s.p === p));
      if (match) { status = 'duplicate'; detail = `Matches #${match.c.customerNumber} ${match.c.name}${match.p ? ` · ${match.p}` : ''}`; }
      else if (twin) { status = 'dup-file'; detail = `Same as line ${twin.line}`; }
      else if (!(Number(row.fee) > 0)) { status = 'missing-fee'; detail = 'No monthly fee — add one, or tick to add without a bill.'; }
    }
    // Only a real boolean tick counts: a text-restored 'false' must
    // never tick a duplicate row back in.
    const included = status === 'error' ? false
      : typeof row.include === 'boolean' ? row.include : status === 'ok';
    // Only a row that will actually be added can make a later row a
    // duplicate: an unticked duplicate/missing-fee row must not block a
    // later good row (ticking it re-runs this and blocks then).
    if (included) seen.push({ n, p, line: row.line });
    return { ...row, status, detail, included };
  });
}

export function summarizeRows(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object');
  const ready = list.filter(r => r.included).length;
  return { total: list.length, ready, skipped: list.length - ready, attention: list.filter(r => r.status !== 'ok').length };
}

/**
 * Add the included rows through core addCustomer, then give each one its package/fee and this
 * month's bill through customer-plan.js (same as the Add Customer form).
 * @returns {{ nextState, addedIds: string[], added: number, skipped: number, billed: number }}
 */
export function importCustomers(state, statusRows, { referenceDate = new Date(), connectionDate = null } = {}) {
  const rows = Array.isArray(statusRows) ? statusRows : [];
  // A broken state must never come back as a null nextState for the
  // caller to commit over the real roster.
  if (!state || typeof state !== 'object' || !Array.isArray(state.customers)) {
    const failed = rows.filter(r => r && typeof r === 'object' && r.included)
      .map(r => ({ line: r.line, name: r.name, error: 'Customer list is not loaded yet.' }));
    return { nextState: state && typeof state === 'object' ? state : { customers: [] },
      addedIds: [], added: 0, skipped: rows.length, billed: 0, failed };
  }
  let next = state;
  const addedIds = [];
  let billed = 0;
  // Per-row resilience, mirroring the bulk wizard: one bad row is
  // reported in `failed`, the rest still import, and nothing is
  // committed until the caller calls commitState.
  const failed = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !row.included) continue;
    // Rollback fence: if the plan step throws after addCustomer, the
    // half-added customer (and its id) must not stay in the batch.
    const snapshot = next;
    const snapshotAdded = addedIds.length;
    const snapshotBilled = billed;
    try {
      if (looksLikeFormula(row.name)) throw new Error('Name looks like a spreadsheet formula.');
      if (row.fee != null && strictFee(row.fee) == null) throw new Error('Fee looks wrong.');
      next = addCustomer(next, row.name, referenceDate, { phone: normPhone(row.phone) || '', mohalla: row.area || '', allowDuplicateName: true });
      const id = next.customers.at(-1).id;
      addedIds.push(id);
      const fee = row.fee == null ? null : strictFee(row.fee);
      if (fee > 0) {
        const plan = { packageLabel: row.packageLabel || '', fee, connectionDate };
        const res = applyCustomerPlan(next, id, plan, referenceDate);
        next = res.nextState;
        if (res.billed) billed += 1;
      }
    } catch (err) {
      next = snapshot;
      addedIds.length = snapshotAdded;
      billed = snapshotBilled;
      failed.push({ line: row.line, name: row.name, error: err.message });
    }
  }
  return { nextState: next, addedIds, added: addedIds.length, skipped: rows.length - addedIds.length, billed, failed };
}

/** Undo a batch: remove the added customers that have no payments yet. */
export function undoImport(state, addedIds) {
  // Text-restored ids ('9') and numeric ids (9) are the same customer.
  const idKey = v => {
    const s = String(v ?? '').trim();
    return /^\d+$/.test(s) ? String(Number(s)) : s.toLowerCase();
  };
  const ids = new Set((Array.isArray(addedIds) ? addedIds : []).map(idKey));
  const roster = Array.isArray(state?.customers) ? state.customers : [];
  const hasPayments = c => (Array.isArray(c?.bills) ? c.bills : [])
    .some(b => Array.isArray(b?.payments) && b.payments.length);
  const removed = roster.filter(c => c && ids.has(idKey(c.id)) && !hasPayments(c));
  const kept = roster.filter(c => c && ids.has(idKey(c.id)) && hasPayments(c));
  const removedIds = new Set(removed.map(c => idKey(c.id)));
  const customers = roster.filter(c => !(c && removedIds.has(idKey(c.id))));
  let nextCustomerNumber = state?.nextCustomerNumber;
  const removedNumbers = removed.map(c => c.customerNumber).filter(Number.isFinite);
  if (removedNumbers.length) {
    const minRemoved = Math.min(...removedNumbers);
    if (!customers.some(c => c.customerNumber >= minRemoved)) nextCustomerNumber = minRemoved;
  }
  return { nextState: { ...(state && typeof state === 'object' ? state : {}), customers, nextCustomerNumber }, removed: removed.length, kept: kept.length };
}
