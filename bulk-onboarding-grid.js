/**
 * SISP-172: Private Local Roster Import & Bulk Setup Incomplete Customers grid.
 *
 * Two onboarding tools that sit on the app's REAL seams (nothing here
 * invents a parallel customer store or writer):
 *
 *  1. "📥 Import Private Roster (JSON/CSV)" — the owner picks a roster
 *     file from HIS OWN device; the file is parsed in the browser and
 *     fed into default-customers.js's idempotent planner
 *     (planDefaultCustomerAdditions: per canonical-mohalla + normalized
 *     name group counting), and the planned shortfall is created through
 *     core addCustomer — exactly the load-time default-roster path, but
 *     with a private file supplied at runtime instead of a shipped list.
 *     PRIVACY: no roster data is bundled with the app or written into
 *     this repo (PR #478); the file never leaves the device, only the
 *     resulting customer records land in the app's normal local state.
 *     Optional phone / package columns in the file are honoured through
 *     the same seams the other importers use (addCustomer options.phone;
 *     customer-plan.js applyCustomerPlan for the package). Malformed
 *     rows are reported as skipped with a reason — never a crash, never
 *     a silent partial import: the result always carries added /
 *     alreadyPresent / skipped / failed counts.
 *
 *  2. "⚡ Bulk Setup Incomplete Customers" — a grid of the customers the
 *     imports above leave behind: no mobile number and/or no package.
 *     Filterable by canonical Mohalla; each row carries an inline
 *     package picker (the real BILL_PACKAGES catalogue) and a mobile
 *     input, and one Save writes everything through the real profile
 *     seam (core updateCustomerProfile for the phone, customer-plan.js
 *     applyCustomerPlan for package + fee + this month's bill — the
 *     same path as the Add Customer form and the SISP-53 import).
 *
 * Field mapping (the spec's `!packageId || !phone` in this app's real
 * record shape): the customer record stores NO packageId — a package is
 * "set" when packageSpeed is non-blank OR monthlySellingAmount > 0 (the
 * plan applied from a catalogue packageId sets both). "phone" is the
 * record's `phone` string.
 *
 * FREE handling: a roster row flagged free (or isFreeConnection) lands
 * as isFreeConnection: true through addCustomer and stays free — the
 * import never applies a priced plan to a free entry, and the grid
 * never assigns a billable package to a free connection (its package
 * cell is disabled; only the mobile can be completed). Free customers
 * count as package-complete by definition, so they appear in the grid
 * only while their mobile is missing.
 *
 * Pure logic first (parse / import / incomplete / bulk save — unit
 * tested directly, no DOM); the dialog glue at the bottom follows the
 * bulk-customer-import.js pattern: state comes from
 * window.quickCollectModalController and saving goes through
 * commitState.
 */
import { addCustomer, updateCustomerProfile } from './core.js';
import { planDefaultCustomerAdditions, rosterGroupKey } from './default-customers.js';
import { canonicalMohalla } from './phase3.js';
import { BILL_PACKAGES, billPackageById, billPackageByLabel } from './package-catalog.js';
import { applyCustomerPlan } from './customer-plan.js';
import { matchPackage, splitDelimited, splitRecords, normalizeDigits, parseFeeCell, looksLikeFormula, MAX_IMPORT_FEE } from './customer-import-core.js';
import { normalizePhonePlus92, phoneNationalKey } from './bulk-customer-import.js';
import { validateCustomerName } from './form-validation.js';
import { t } from './nav-language.js';

const stripInvisible = s => String(s ?? '').replace(/[\u034f\ufe0f\u061d\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');
const tidy = s => stripInvisible(s).replace(/\s+/g, ' ').trim();
// Bracket paste ("[Pattern Fake]", "(03001234567)") unwraps to the
// value inside; only a matching pair around the whole cell goes.
const unwrapCell = value => {
  let text = tidy(value);
  for (let i = 0; i < 3; i++) {
    const m = /^([\[({])(.*)([\])}])$/.exec(text);
    if (!m || '([{'.indexOf(m[1]) !== ')]}'.indexOf(m[3])) break;
    text = tidy(m[2]);
  }
  return text;
};

// Re-audit guards: a throwing getter reads as absent, placeholder
// spreadsheet cells ("-", "UNKNOWN!", fullwidth "Ｎ／Ａ") are absent
// rather than a phone/package/date, and flag spellings a backup or
// spreadsheet round-trip produces ("yes", 1, "haan", "FREE.") mean
// the same as the boolean the app writes. Stored ids never change.
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const foldKey = value => (typeof value === 'string'
  ? stripInvisible(value.normalize('NFKC'))
    .trim().toLocaleLowerCase().replace(/^[\[({]+|[\])}]+$/g, '')
    .replace(/[.!?\u061f\u060c,;:()[\]]+$/u, '').trim()
  : '');
const PLACEHOLDER_KEYS = new Set(['', '-', '--', '\u2014', '\u2013', '...', '?', '\u061f',
  'n/a', 'na', 'null', 'none', 'nil', 'unknown', 'not set', 'notset', 'tbd',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
// Compound placeholder ("unknown / n/a", "none - tbd") is absent too:
// n/a folds to na first so the slash split never tears it into n + a,
// and every part must itself be a placeholder.
const isPlaceholderCell = value => {
  if (typeof value !== 'string') return false;
  const key = foldKey(value);
  if (PLACEHOLDER_KEYS.has(key)) return true;
  const parts = key.replace(/n\/a/g, 'na').split(/\s*(?:\/|\||,|;|-|\u2013|\u2014)\s*/).filter(Boolean);
  return parts.length > 1 && parts.every(part => PLACEHOLDER_KEYS.has(part));
};
const isAbsentCell = value => value === null || value === undefined || isPlaceholderCell(value)
  || (typeof value === 'string' && !value.trim());
const flagOn = value => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'y', '1', 'on', 'haan', 'han',
    'free', 'free connection', '\u0645\u0641\u062a', '\u06c1\u0627\u06ba',
    '\u062c\u06cc', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(foldKey(normalizeDigits(value))));
const GONE_KEYS = new Set(['deleted', 'voided', 'trashed', 'archived', 'cancelled', 'canceled']);
const isGoneCustomer = customer => flagOn(safeGet(customer, 'archived'))
  || GONE_KEYS.has(foldKey(safeGet(customer, 'archived')))
  || flagOn(safeGet(customer, 'isArchived')) || flagOn(safeGet(customer, 'isDeleted'))
  || GONE_KEYS.has(foldKey(safeGet(customer, 'status')));
const isFreeCustomer = customer => flagOn(safeGet(customer, 'isFreeConnection'))
  || flagOn(safeGet(customer, 'free'));
const canonicalCustomerId = value => {
  if (value === null || value === undefined) return '';
  const text = unwrapCell(String(value).normalize('NFKC')).replace(/^#/, '').trim().toLocaleLowerCase();
  const m = /^([^0-9]*)([0-9]+)$/.exec(text);
  return m ? `${m[1]}${m[2].replace(/^0+(?=\d)/, '')}` : text;
};
const plainPositiveAmount = value => {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value !== 'string' || isPlaceholderCell(value)) return false;
  const raw = normalizeDigits(value).trim().replace(/[,\u066c]/g, '');
  return /^\d+(\.\d+)?$/.test(raw) && Number(raw) > 0;
};

const truthyFree = value => flagOn(value);

// Area/Urdu-name cells a spreadsheet would run as a formula on re-export
// lose the leading formula characters (the bulk-import defuse rule).
const defuse = value => (isPlaceholderCell(value) ? '' : unwrapCell(value).replace(/^[=+\-@]+/, '').trim());

// Fee parsing shares the import core: Urdu/Arabic digits, grouped and
// semicolon-decimal amounts parse, paisa rounds to whole rupees, and a
// typed-but-wrong fee (text, negative, formula, zero, absurd, sub-rupee)
// is INVALID — never silently replaced by the catalogue price.
// Bracket/rupees fee spellings ("(1,500) rupees", "Rs. 1,500/-")
// are the same money before the shared fee parser judges it.
const cleanFeeText = value => unwrapCell(tidy(value)
  .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:\/-|rupees?|rs\.?|pkr)$/i, '').trim())
  .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:\/-|rupees?|rs\.?|pkr)$/i, '').trim();
const toFee = value => {
  if (isAbsentCell(value)) return { fee: null, invalid: false };
  if (typeof value !== 'string' && typeof value !== 'number') return { fee: null, invalid: true };
  const parsed = parseFeeCell(cleanFeeText(value));
  if (parsed.invalid || (parsed.fee !== null && parsed.fee < 1)) return { fee: null, invalid: true };
  return parsed;
};

const cleanRosterDate = value => {
  if (isAbsentCell(value)) return '';
  const full = normalizeDigits(unwrapCell(value)).trim().replace(/\//g, '-');
  if (full.length > 10 && !/[T ]/.test(full[10])) return null;
  const text = full.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const year = Number(text.slice(0, 4));
  if (year < 1990 || year > 2100) return null;
  const parsed = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text ? null : text;
};

/** Package resolution shared by both parsers: an explicit catalogue id,
 *  a catalogue label, or free package text + fee (matchPackage, the same
 *  matcher both earlier importers use). Returns {entry} or {skip}. */
function resolveEntryPackage({ packageIdRaw = '', packageText = '', feeRaw = '' } = {}) {
  const { fee, invalid } = toFee(feeRaw);
  if (invalid) return { skip: `Invalid fee: ${tidy(feeRaw)}` };
  const idText = isPlaceholderCell(packageIdRaw) ? '' : normalizeDigits(unwrapCell(packageIdRaw)).trim().toLocaleLowerCase();
  const text = isPlaceholderCell(packageText) ? '' : tidy(normalizeDigits(unwrapCell(packageText)));
  if (idText) {
    const plan = BILL_PACKAGES.find(p => p.id.toLocaleLowerCase() === idText) ?? billPackageById(idText);
    if (!plan) return { skip: `Unknown package: ${tidy(packageIdRaw)}` };
    return { entry: { packageId: plan.id, packageLabel: plan.label, fee: fee ?? plan.price } };
  }
  if (!text && fee === null) return { entry: null };
  if (looksLikeFormula(text)) return { skip: `Unknown package: ${text}` };
  const byLabel = text ? billPackageByLabel(text) : null;
  if (byLabel) return { entry: { packageId: byLabel.id, packageLabel: byLabel.label, fee: fee ?? byLabel.price } };
  // Free package text ("15 Mbps", "۵Mbps / ۱۵۰GB") resolves through the
  // same speed/data extraction the bulk wizard uses, not as a custom
  // label with no fee (which used to mark the record package-complete
  // with no bill). A custom label is honoured only with a real fee.
  const speedM = text.match(/(\d+(?:\.\d+)?)\s*(?:mbps|mb\/s|mbs|mb|mbit)/i);
  const dataM = text.match(/(\d+(?:\.\d+)?)\s*(gb|tb)/i);
  const matched = matchPackage({
    raw: text,
    fee,
    speed: speedM && Number(speedM[1]) > 0 ? Number(speedM[1]) : null,
    dataGb: dataM && Number(dataM[1]) > 0 ? (dataM[2].toLowerCase() === 'tb' ? Number(dataM[1]) * 1000 : Number(dataM[1])) : null,
    unlimited: /\bunlimited\b/i.test(text)
  });
  if (!matched.packageId && fee === null) return { skip: `Unknown package: ${text}` };
  if (!matched.packageLabel && fee === null) return { entry: null };
  return { entry: { packageId: matched.packageId, packageLabel: matched.packageLabel, fee: matched.fee } };
}

/**
 * Normalize one raw roster row (from JSON or CSV) into an import entry
 * { name, mohalla, free, phone, package, nameUrdu } — or a skip with
 * the reason. Phone, when present, must be a real Pakistani mobile
 * (the SISP-53 wizard treats a bad phone as a never-import row too);
 * it is stored in the canonical +92 form that wizard established.
 * nameUrdu is the user-reviewed Urdu spelling from the Mohalla Seed
 * draft, carried through verbatim (trimmed only): core addCustomer
 * enforces the same 100-character cap as the profile form (it throws
 * past it, so an over-long Urdu name fails the row with its reason —
 * never silently truncated).
 */
function normalizeRosterRow(raw, ref) {
  if (isPlaceholderCell(safeGet(raw, 'name'))) {
    return { skip: { ref, reason: 'Name is not recorded.' } };
  }
  if (looksLikeFormula(safeGet(raw, 'name'))) {
    return { skip: { ref, reason: 'Name looks like a spreadsheet formula.' } };
  }
  const rawName = safeGet(raw, 'name');
  const nameCheck = validateCustomerName(typeof rawName === 'string' ? unwrapCell(rawName) : (rawName ?? ''));
  if (!nameCheck.valid) return { skip: { ref, reason: nameCheck.message } };
  let phone = '';
  const phoneRaw = isPlaceholderCell(safeGet(raw, 'phone')) ? '' : unwrapCell(safeGet(raw, 'phone'));
  if (phoneRaw) {
    phone = normalizePhonePlus92(phoneRaw);
    // Only a Pakistani mobile is stored; a landline/international number
    // the generic validator accepts must be reported, never silently
    // dropped while the row imports phoneless.
    if (!phone) return { skip: { ref, reason: `Invalid phone number: ${phoneRaw}` } };
  }
  const connectionDate = cleanRosterDate(safeGet(raw, 'connectionDate'));
  if (connectionDate === null) {
    return { skip: { ref, reason: `Invalid connection date: ${tidy(safeGet(raw, 'connectionDate'))}` } };
  }
  const pkg = resolveEntryPackage(raw);
  if (pkg.skip) return { skip: { ref, reason: pkg.skip } };
  return {
    entry: {
      name: nameCheck.cleanName,
      mohalla: defuse(safeGet(raw, 'mohalla')),
      free: truthyFree(safeGet(raw, 'free')),
      phone,
      package: pkg.entry,
      nameUrdu: defuse(safeGet(raw, 'nameUrdu')),
      connectionDate
    }
  };
}

const pickField = (obj, keys) => {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (!isAbsentCell(value)) return value;
  }
  return '';
};

/**
 * Parse a private roster JSON document: either a bare array of entries
 * or an object carrying the list under `roster` / `customers` /
 * `entries`. Entry keys are forgiving (name/customerName/naam,
 * mohalla/area, phone/mobile, package/packageId, fee/amount,
 * free/isFreeConnection, nameUrdu/urduName). Never throws: an unreadable document returns
 * an `error` code and zero entries, so the caller imports nothing.
 * @returns {{ entries: Array, skipped: Array<{ref, reason}>, error: string|null }}
 */
export function parsePrivateRosterJson(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? '').replace(/^\uFEFF/, ''));
  } catch {
    return { entries: [], skipped: [], error: 'invalid-json' };
  }
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.roster) ? data.roster
    : Array.isArray(data?.customers) ? data.customers
    : Array.isArray(data?.entries) ? data.entries
    : Array.isArray(data?.items) ? data.items
    : Array.isArray(data?.data) ? data.data
    : Array.isArray(data?.records) ? data.records
    : (data && typeof data === 'object'
      && ['name', 'customerName', 'customer_name', 'naam', 'customer'].some(key => key in data) ? [data] : null);
  if (!list) return { entries: [], skipped: [], error: 'no-list' };
  const entries = [];
  const skipped = [];
  list.forEach((item, i) => {
    const ref = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      skipped.push({ ref, reason: 'Row is not an object.' });
      return;
    }
    const result = normalizeRosterRow({
      name: pickField(item, ['name', 'customerName', 'customer_name', 'naam', 'customer']),
      mohalla: pickField(item, ['mohalla', 'mohalla_name', 'area', 'zone', 'location']),
      phone: pickField(item, ['phone', 'mobile', 'mobile_number', 'phone_number', 'cell', 'contact', 'whatsapp_number']),
      packageText: pickField(item, ['package', 'package_name', 'pkg', 'plan', 'speed', 'package_speed']),
      packageIdRaw: pickField(item, ['packageId', 'package_id']),
      feeRaw: pickField(item, ['fee', 'amount', 'price', 'monthlyFee', 'monthly_fee', 'monthly_amount']),
      free: pickField(item, ['free', 'isFreeConnection', 'is_free_connection', 'freeConnection', 'free_connection']),
      nameUrdu: pickField(item, ['nameUrdu', 'urduName', 'urdu_name', 'name_urdu', 'urdu']),
      connectionDate: pickField(item, ['connectionDate', 'connection_date', 'joined', 'joined_date', 'date'])
    }, ref);
    if (result.skip) skipped.push(result.skip);
    else entries.push(result.entry);
  });
  return { entries, skipped, error: null };
}

const CSV_HEADER_KEYS = {
  name: new Set(['name', 'customername', 'naam', 'customer', 'نام', 'کسٹمر']),
  mohalla: new Set(['mohalla', 'area', 'zone', 'location', 'areamohalla', 'mohallaarea', 'علاقہ', 'محلہ']),
  phone: new Set(['phone', 'mobile', 'cell', 'contact', 'number', 'whatsapp', 'phoneno', 'mobileno', 'phonenumber', 'mobilenumber', 'whatsappnumber', 'customerphone', 'customermobile', 'فون', 'موبائل', 'واٹسایپ']),
  package: new Set(['package', 'pkg', 'speed', 'plan', 'mbps', 'packagespeed', 'connectionspeed', 'packagembps', 'internet', 'connection', 'پیکیج', 'پیکج', 'اسپیڈ']),
  packageId: new Set(['packageid']),
  fee: new Set(['fee', 'monthlyfee', 'amount', 'price', 'rs', 'pkr', 'bill', 'rate', 'monthly', 'charges', 'monthlycharges', 'فیس', 'رقم', 'بل']),
  free: new Set(['free', 'isfreeconnection', 'freeconnection', 'isfree', 'مفت']),
  urdu: new Set(['urdu', 'nameurdu', 'urduname', 'اردو']),
  connectionDate: new Set(['connectiondate', 'joined', 'date', 'تاریخ'])
};
const csvHeaderKeyOf = cell => {
  const keyOf = part => normalizeDigits(part).replace(/\([^)]*\)/g, ' ').trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  // Slash compound headers ("WhatsApp / Mobile", "Fee / Amount")
  // map by whichever side names a known column.
  for (const part of [cell, ...String(cell ?? '').split(/[/|]/)]) {
    const key = keyOf(part);
    for (const [field, keys] of Object.entries(CSV_HEADER_KEYS)) if (keys.has(key)) return field;
  }
  return null;
};

/**
 * Parse a private roster CSV/TSV document. A header row maps the
 * columns when it names at least two known columns including the name
 * column; otherwise rows are positional in the SISP-53 name-first
 * layout (Name, Phone, Package, Fee, Area). Blank lines are ignored;
 * every other malformed row is reported in `skipped` with its original
 * line number — parsing never throws.
 */
export function parsePrivateRosterCsv(text) {
  // splitRecords keeps a quoted cell containing a newline in one row
  // (with its original starting line as the ref) instead of splitting
  // it into two bogus customers.
  const numbered = splitRecords(text).map(record => ({ text: record.text, no: record.line }));
  if (!numbered.length) return { entries: [], skipped: [], error: null };
  const firstLine = numbered[0].text;
  const count = ch => firstLine.split(ch).length - 1;
  const delimiter = firstLine.includes('\t') ? '\t'
    : (count('|') > count(',') && count('|') >= count(';') ? '|'
      : (count(';') > count(',') ? ';' : ','));
  const split = line => splitDelimited(line, delimiter).map(tidy);
  const firstCells = split(numbered[0].text);
  const mapped = firstCells.map(csvHeaderKeyOf);
  const header = mapped.filter(Boolean).length >= 2 && mapped.includes('name');
  let mapping = null;
  let body = numbered;
  if (header) {
    mapping = {};
    mapped.forEach((field, idx) => { if (field && mapping[field] === undefined) mapping[field] = idx; });
    body = numbered.slice(1);
  }
  const entries = [];
  const skipped = [];
  for (const entry of body) {
    const cells = split(entry.text);
    if (!cells.some(c => c)) continue;
    let raw;
    if (mapping) {
      const get = field => (mapping[field] === undefined ? '' : cells[mapping[field]] ?? '');
      raw = {
        name: get('name'), mohalla: get('mohalla'), phone: get('phone'),
        packageText: get('package'), packageIdRaw: get('packageId'),
        feeRaw: get('fee'), free: get('free'),
        nameUrdu: get('urdu'), connectionDate: get('connectionDate')
      };
    } else {
      const [name = '', phone = '', packageText = '', feeRaw = '', mohalla = ''] = cells;
      raw = { name, mohalla, phone, packageText, feeRaw, free: '', nameUrdu: '' };
    }
    const result = normalizeRosterRow(raw, entry.no);
    if (result.skip) skipped.push(result.skip);
    else entries.push(result.entry);
  }
  return { entries, skipped, error: null };
}

/** Dispatch on the file name when known, else sniff the first character. */
export function parsePrivateRoster(text, fileName = '') {
  const name = String(fileName ?? '').toLocaleLowerCase();
  if (name.endsWith('.json')) return parsePrivateRosterJson(text);
  if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) return parsePrivateRosterCsv(text);
  const first = String(text ?? '').replace(/^\uFEFF/, '').trimStart().charAt(0);
  return (first === '{' || first === '[') ? parsePrivateRosterJson(text) : parsePrivateRosterCsv(text);
}

/**
 * Feed parsed roster entries through the default-customers planner and
 * create the planned shortfall through core addCustomer. Idempotent by
 * construction: a second run of the same entries plans zero additions
 * (the planner counts ACTIVE existing customers per canonical mohalla +
 * normalized name group), so nothing duplicates. Per-row resilience
 * mirrors the SISP-53 follow-up: one row throwing is reported in
 * `failed`, the rest still import. FREE entries never get a priced
 * plan applied (and bill generation skips free connections regardless).
 * @returns {{ nextState, added: number, addedIds: string[], alreadyPresent: number, failed: Array }}
 */
export function importPrivateRoster(state, entries, { referenceDate = new Date() } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  if (!state || !Array.isArray(state.customers)) {
    return { nextState: state, added: 0, addedIds: [], alreadyPresent: 0, failed: list.map(entry => ({ name: entry?.name ?? '', error: 'No customer state.' })) };
  }
  if (!(referenceDate instanceof Date) || Number.isNaN(referenceDate.getTime())) {
    return { nextState: state, added: 0, addedIds: [], alreadyPresent: 0, failed: list.map(entry => ({ name: entry?.name ?? '', error: 'Invalid reference date.' })) };
  }
  const usable = [];
  const malformed = [];
  for (const entry of list) {
    const entryName = safeGet(entry, 'name');
    if (!entry || typeof entry !== 'object' || typeof entryName !== 'string' || !entryName.trim()
      || isPlaceholderCell(entryName)) {
      malformed.push({ name: typeof entryName === 'string' ? entryName : '', error: 'Row is not a valid customer entry.' });
    } else {
      // Plain copy through safe reads: a throwing getter on the
      // caller's entry must not crash the planner or the save.
      const pkg = safeGet(entry, 'package');
      usable.push({
        name: unwrapCell(entryName),
        mohalla: safeGet(entry, 'mohalla'),
        free: safeGet(entry, 'free'),
        phone: safeGet(entry, 'phone'),
        package: pkg && typeof pkg === 'object' ? {
          packageId: safeGet(pkg, 'packageId'),
          packageLabel: safeGet(pkg, 'packageLabel'),
          fee: safeGet(pkg, 'fee')
        } : pkg,
        nameUrdu: safeGet(entry, 'nameUrdu'),
        connectionDate: safeGet(entry, 'connectionDate')
      });
    }
  }
  const additions = planDefaultCustomerAdditions(state.customers, usable);
  // The planner emits the shortfall per group in roster order; select
  // exactly that many source entries per group, in order, so optional
  // phone/package data rides with the right record.
  const wanted = new Map();
  for (const addition of additions) {
    const key = rosterGroupKey(addition.name, addition.mohalla);
    wanted.set(key, (wanted.get(key) ?? 0) + 1);
  }
  const taken = new Map();
  const selected = [];
  for (const entry of usable) {
    const key = rosterGroupKey(entry.name, entry.mohalla);
    const count = taken.get(key) ?? 0;
    if (count < (wanted.get(key) ?? 0)) {
      taken.set(key, count + 1);
      selected.push(entry);
    }
  }
  let next = state;
  const addedIds = [];
  const failed = [...malformed];
  // Duplicate-phone guard (the bulk wizard rule): a phone already on an
  // active customer, or on an earlier row of this same file, never
  // creates a second customer. Same name+mohalla without a phone still
  // follows the planner (legitimate same-name customers).
  const seenPhones = new Set(
    state.customers.filter(c => c && !isGoneCustomer(c))
      .map(c => phoneNationalKey(safeGet(c, 'phone'))).filter(Boolean)
  );
  for (const entry of selected) {
    const phoneKey = entry.phone ? phoneNationalKey(entry.phone) : '';
    if (phoneKey && seenPhones.has(phoneKey)) {
      failed.push({ name: entry.name, error: `Duplicate phone number: ${entry.phone}` });
      continue;
    }
    const before = next;
    try {
      // Entries that bypass the parsers get the same guards: a formula
      // name or an unusable phone fails the row, never lands stored;
      // a string free flag ("yes"/"haan") still means free.
      if (looksLikeFormula(entry.name)) throw new Error('Name looks like a spreadsheet formula.');
      const rawEntryPhone = isPlaceholderCell(safeGet(entry, 'phone')) ? '' : unwrapCell(safeGet(entry, 'phone'));
      const entryPhone = rawEntryPhone ? normalizePhonePlus92(rawEntryPhone) : '';
      if (rawEntryPhone && !entryPhone) throw new Error(`Invalid phone number: ${rawEntryPhone}`);
      const entryFree = truthyFree(safeGet(entry, 'free'));
      const fee = safeGet(safeGet(entry, 'package'), 'fee');
      const feeText = typeof fee === 'string' ? cleanFeeText(fee) : fee;
      const feeOk = typeof fee === 'number'
        ? Number.isFinite(fee)
        : (typeof fee === 'string' && /^\d+(\.\d+)?$/.test(normalizeDigits(feeText).trim().replace(/,/g, '')));
      if (!isAbsentCell(fee) && (!feeOk || Number(normalizeDigits(feeText).replace(/,/g, '')) < 1
        || Number(normalizeDigits(feeText).replace(/,/g, '')) > MAX_IMPORT_FEE)) {
        throw new Error(`Invalid fee: ${fee}`);
      }
      const connectionDate = cleanRosterDate(entry.connectionDate);
      if (connectionDate === null) throw new Error(`Invalid connection date: ${entry.connectionDate}`);
      next = addCustomer(next, entry.name, referenceDate, {
        phone: entryPhone,
        mohalla: defuse(entry.mohalla),
        nameUrdu: defuse(entry.nameUrdu),
        allowDuplicateName: true,
        isFreeConnection: entryFree
      });
      const id = next.customers.at(-1).id;
      if (entry.package && !entryFree) {
        const res = applyCustomerPlan(next, id, {
          packageLabel: entry.package.packageLabel || '',
          fee: entry.package.fee ?? null,
          connectionDate: connectionDate || null
        }, referenceDate);
        next = res.nextState;
      } else if (connectionDate) {
        // Date-only plan: records the joined date without pricing a
        // free connection or inventing a package.
        next = applyCustomerPlan(next, id, {
          packageLabel: '', fee: null, connectionDate
        }, referenceDate).nextState;
      }
      addedIds.push(id);
      if (phoneKey) seenPhones.add(phoneKey);
    } catch (err) {
      // Roll the whole row back: a plan failure must not leave a
      // half-created customer that a retry then counts as present and
      // never completes. added + alreadyPresent + failed = rows.
      next = before;
      failed.push({ name: entry.name, error: err.message });
    }
  }
  return {
    nextState: next,
    added: addedIds.length,
    addedIds,
    alreadyPresent: usable.length - selected.length,
    failed
  };
}

/** A package counts as set when the record carries a package/speed
 *  label or a positive monthly amount (the record stores no packageId;
 *  applying a catalogue package sets both — see the header note). */
export function customerHasPackage(customer) {
  const speed = safeGet(customer, 'packageSpeed');
  return (typeof speed === 'string' && !isPlaceholderCell(speed) && Boolean(tidy(speed)))
    || plainPositiveAmount(safeGet(customer, 'monthlySellingAmount'));
}

export function customerHasPhone(customer) {
  const phone = safeGet(customer, 'phone');
  return !isPlaceholderCell(phone) && Boolean(tidy(phone));
}

/**
 * Incomplete = an active (non-archived) customer still missing setup:
 * no mobile, or (for billable connections) no package. FREE connections
 * are package-complete by definition — they appear only while their
 * mobile is missing.
 */
export function isIncompleteCustomer(customer) {
  if (!customer || typeof customer !== 'object' || isGoneCustomer(customer)) return false;
  if (!customerHasPhone(customer)) return true;
  if (isFreeCustomer(customer)) return false;
  return !customerHasPackage(customer);
}

/**
 * The grid rows: incomplete customers, optionally restricted to one
 * canonical Mohalla (key from phase3 canonicalMohalla, so "MOHALLA
 * BANI", "Bani" and "BANII" are one filter), in customer-number order.
 */
export function incompleteCustomers(customers, { mohalla = 'all' } = {}) {
  const list = (Array.isArray(customers) ? customers : []).filter(isIncompleteCustomer);
  const filtered = mohalla === 'all'
    ? list
    : list.filter(customer => (canonicalMohalla(isPlaceholderCell(safeGet(customer, 'mohalla')) ? safeGet(customer, 'area') : safeGet(customer, 'mohalla'))?.key ?? '') === mohalla);
  const numOf = c => {
    const n = Number(c.customerNumber);
    return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER;
  };
  return filtered.sort((a, b) => numOf(a) - numOf(b)
    || String(a.name ?? '').localeCompare(String(b.name ?? '')));
}

/** Canonical Mohalla groups present among incomplete customers. */
export function incompleteMohallaGroups(customers) {
  const groups = new Map();
  for (const customer of (Array.isArray(customers) ? customers : []).filter(isIncompleteCustomer)) {
    const mohallaText = isPlaceholderCell(safeGet(customer, 'mohalla'))
      ? safeGet(customer, 'area') : safeGet(customer, 'mohalla');
    const canonical = canonicalMohalla(mohallaText);
    const key = canonical?.key ?? '';
    const label = canonical?.label ?? (isPlaceholderCell(mohallaText) ? '' : tidy(mohallaText));
    const group = groups.get(key) ?? { key, label, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Apply one grid Save. Each edit is { customerId, packageId, phone }:
 *  - phone: applied through core updateCustomerProfile when it names a
 *    different number (compared by national digits, so format-only
 *    differences are not fake changes); stored in +92 canonical form.
 *    An empty phone field means "not touched" — the grid completes
 *    records, it does not blank them.
 *  - packageId: a BILL_PACKAGES id, applied through customer-plan.js
 *    applyCustomerPlan (updateCustomerProfile + package history + this
 *    month's bill — the Add Customer / SISP-53 path). For a FREE
 *    connection the package is NEVER applied (flag stays
 *    isFreeConnection: true, no fee is set, no bill is generated); the
 *    refusal is reported per row as freePackageSkipped, not silent.
 * Per-edit try/catch: a failed edit is reported with its reason and the
 * rest still save.
 * @returns {{ nextState, updated: Array, unchanged: Array, failed: Array }}
 */
export function applyBulkSetup(state, edits, { referenceDate = new Date() } = {}) {
  let next = state;
  const updated = [];
  const unchanged = [];
  const failed = [];
  const rawEdits = Array.isArray(edits) ? edits : [];
  if (!state || !Array.isArray(state.customers)) {
    return { nextState: state, updated, unchanged, failed: rawEdits.map(edit => ({ customerId: edit?.customerId, error: 'No customer state.' })) };
  }
  if (!(referenceDate instanceof Date) || Number.isNaN(referenceDate.getTime())) {
    return { nextState: state, updated, unchanged, failed: rawEdits.map(edit => ({ customerId: edit?.customerId, error: 'Invalid reference date.' })) };
  }
  // Duplicate edits for one customer (double submit / stale grid) merge
  // into one record, last non-empty value winning, instead of applying
  // and counting the same customer twice.
  const merged = new Map();
  for (const edit of rawEdits) {
    const editId = unwrapCell(safeGet(edit, 'customerId'));
    const key = canonicalCustomerId(editId) || String(editId ?? '');
    const prev = merged.get(key) ?? { customerId: editId, phone: '', packageId: '' };
    // A compound-placeholder phone cell is "not touched", never an
    // invalid number; bracket paste unwraps before any write.
    if (tidy(safeGet(edit, 'phone')) && !isPlaceholderCell(safeGet(edit, 'phone'))) prev.phone = unwrapCell(safeGet(edit, 'phone'));
    if (tidy(safeGet(edit, 'packageId')) && !isPlaceholderCell(safeGet(edit, 'packageId'))) prev.packageId = unwrapCell(safeGet(edit, 'packageId'));
    merged.set(key, prev);
  }
  for (const edit of merged.values()) {
    const customerId = edit?.customerId;
    try {
      // The grid reads ids back as DOM strings; a stored numeric or
      // differently-cased id is the same customer. The stored id
      // itself is never rewritten — writes use it verbatim.
      const exact = next.customers.filter(c => safeGet(c, 'id') === customerId);
      const folded = exact.length ? exact
        : next.customers.filter(c => canonicalCustomerId(safeGet(c, 'id'))
          && canonicalCustomerId(safeGet(c, 'id')) === canonicalCustomerId(customerId));
      if (folded.length > 1) throw new Error('Customer not found.');
      const customer = folded[0];
      if (!customer) throw new Error('Customer not found.');
      const storedId = safeGet(customer, 'id');
      if (isGoneCustomer(customer)) throw new Error('Customer is archived.');
      const applied = [];
      let freePackageSkipped = false;

      // Validate EVERYTHING before any write: an unknown package must
      // not leave the phone half-saved behind a "failed" report.
      const phoneText = tidy(edit.phone);
      const normalized = phoneText ? normalizePhonePlus92(phoneText) : '';
      if (phoneText && !normalized) throw new Error(`Invalid phone number: ${phoneText}`);
      // A completed phone must not duplicate another active customer
      // (or an earlier edit in this same Save): the importers' guard
      // applies to the grid too, checked before any write.
      if (normalized && phoneNationalKey(normalized) !== phoneNationalKey(customer.phone)) {
        const clash = next.customers.find(c => safeGet(c, 'id') !== storedId && !isGoneCustomer(c)
          && phoneNationalKey(safeGet(c, 'phone')) === phoneNationalKey(normalized));
        if (clash) throw new Error(`Duplicate phone number: ${normalized}`);
      }
      const packageId = normalizeDigits(edit.packageId).trim().toLocaleLowerCase();
      const plan = packageId
        ? (BILL_PACKAGES.find(p => p.id.toLocaleLowerCase() === packageId) ?? billPackageById(packageId))
        : null;
      if (packageId && isFreeCustomer(customer)) {
        // Free connections never take a package — reported as skipped,
        // and the phone still completes (even for a stale package id).
        freePackageSkipped = true;
      } else if (packageId && !plan) {
        throw new Error(`Unknown package: ${tidy(edit.packageId)}`);
      }

      if (phoneText && phoneNationalKey(normalized) !== phoneNationalKey(customer.phone)) {
        next = updateCustomerProfile(next, storedId, { phone: normalized }, referenceDate);
        applied.push('phone');
      }

      if (packageId && plan && !isFreeCustomer(customer)) {
          const current = next.customers.find(c => safeGet(c, 'id') === storedId);
          // Same package already on the record with a custom amount:
          // the grid pre-selects it, and Save must not reprice the
          // customer back to the catalogue price.
          if (current.packageSpeed !== plan.label || !plainPositiveAmount(safeGet(current, 'monthlySellingAmount'))) {
            const res = applyCustomerPlan(next, storedId, {
              packageLabel: plan.label,
              fee: plan.price,
              connectionDate: current.connectionDate || null
            }, referenceDate);
            next = res.nextState;
            applied.push('package');
          }
      }

      const record = { customerId: storedId, applied, freePackageSkipped };
      if (applied.length || freePackageSkipped) updated.push(record);
      else unchanged.push(record);
    } catch (err) {
      failed.push({ customerId, error: err.message });
    }
  }
  return { nextState: next, updated, unchanged, failed };
}

/* ------------------------------------------------------------------ */
/* Dialog glue (browser only). Mirrors bulk-customer-import.js wiring. */
/* ------------------------------------------------------------------ */

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function setupBulkOnboarding({ win = window, doc = document, getController = () => win.quickCollectModalController } = {}) {
  const $ = id => doc.getElementById(id);
  const modal = $('bulkSetupModal');
  const fileInput = $('rosterImportFile');
  if (!modal || !fileInput || modal.dataset.bogWired) return win.bulkOnboarding || null;
  modal.dataset.bogWired = '1';
  const mohallaSelect = $('bulkSetupMohalla');
  const rowsEl = $('bulkSetupRows');
  const statusEl = $('bulkSetupStatus');
  const countEl = $('bulkSetupCount');

  const state = () => getController()?.getState?.();
  const say = (msg, kind = 'info') => {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.dataset.kind = kind;
    statusEl.hidden = !msg;
  };
  const refreshApp = () => {
    const search = $('globalCustomerSearch');
    if (search) search.dispatchEvent(new win.Event('input', { bubbles: true }));
  };
  const toast = (msg, kind) => {
    if (typeof win.toast === 'function') win.toast(msg, kind === 'error' ? { type: 'error' } : {});
  };

  // Typed-but-unsaved row values survive a re-render (mohalla filter
  // change, or a Save where some rows failed) instead of being wiped.
  let drafts = new Map();
  let importBusy = false;
  function captureDrafts() {
    if (!rowsEl) return;
    for (const rowEl of rowsEl.querySelectorAll('[data-bog-row]')) {
      drafts.set(rowEl.dataset.bogRow, {
        packageId: rowEl.querySelector('[data-bog-package]')?.value ?? '',
        phone: rowEl.querySelector('[data-bog-phone]')?.value ?? ''
      });
    }
  }
  function renderGrid({ capture = true } = {}) {
    if (capture) captureDrafts();
    const customers = state()?.customers ?? [];
    if (mohallaSelect) {
      const current = mohallaSelect.value || 'all';
      mohallaSelect.innerHTML = `<option value="all">${esc(t('bog_mohalla_all'))}</option>` +
        incompleteMohallaGroups(customers).map(group =>
          `<option value="${esc(group.key)}">${esc(group.label)} (${group.count})</option>`).join('');
      mohallaSelect.value = [...mohallaSelect.options].some(option => option.value === current) ? current : 'all';
    }
    const rows = incompleteCustomers(customers, { mohalla: mohallaSelect?.value || 'all' });
    if (countEl) countEl.textContent = t('bog_count', null, { count: rows.length });
    if (!rowsEl) return;
    if (!rows.length) {
      rowsEl.innerHTML = `<li class="bog-empty">${esc(t('bog_empty'))}</li>`;
      return;
    }
    rowsEl.innerHTML = rows.map(customer => {
      const free = isFreeCustomer(customer);
      const draft = drafts.get(String(customer.id));
      const selected = draft?.packageId
        || (BILL_PACKAGES.find(plan => plan.label === customer.packageSpeed)?.id ?? '');
      return `<li class="bog-row" data-bog-row="${esc(customer.id)}">
        <div class="bog-row-top">
          <strong>${esc(t('bog_customer_ref', null, { num: customer.customerNumber, name: customer.name }))}</strong>
          ${free ? `<span class="bog-chip bog-chip-free">${esc(t('bog_free_badge'))}</span>` : ''}
          <span class="bog-mohalla">${esc(customer.mohalla || '')}</span>
        </div>
        <div class="bog-fields">
          <label class="bog-f"><span>${esc(t('bog_package_label'))}</span>
            <select data-bog-package ${free ? 'disabled' : ''} aria-label="${esc(t('bog_package_label'))}">
              <option value="">${esc(t('bog_no_package'))}</option>
              ${BILL_PACKAGES.map(plan => `<option value="${esc(plan.id)}" ${plan.id === selected ? 'selected' : ''}>${esc(plan.label)} · PKR ${plan.price.toLocaleString('en-PK')}</option>`).join('')}
            </select>
            ${free ? `<span class="bog-note">${esc(t('bog_free_package_note'))}</span>` : ''}
          </label>
          <label class="bog-f"><span>${esc(t('bog_phone_label'))}</span>
            <input data-bog-phone type="tel" inputmode="tel" value="${esc(draft?.phone ?? customer.phone ?? '')}" placeholder="03XX-XXXXXXX">
          </label>
        </div>
      </li>`;
    }).join('');
  }

  function open() {
    say('');
    renderGrid();
    modal.showModal?.();
  }
  function close() { modal.close?.(); }

  function save() {
    const ctl = getController();
    const st = state();
    if (!ctl || !st || !rowsEl) return;
    const edits = [...rowsEl.querySelectorAll('[data-bog-row]')].map(rowEl => ({
      customerId: rowEl.dataset.bogRow,
      packageId: rowEl.querySelector('[data-bog-package]')?.value ?? '',
      phone: rowEl.querySelector('[data-bog-phone]')?.value ?? ''
    }));
    const res = applyBulkSetup(st, edits);
    if (res.nextState !== st) ctl.commitState(res.nextState);
    refreshApp();
    // Keep only the failed rows' typed values for correction; saved and
    // unchanged rows re-render from state.
    const failedIds = new Set(res.failed.map(f => String(f.customerId)));
    drafts = new Map(edits.filter(e => failedIds.has(String(e.customerId)))
      .map(e => [String(e.customerId), { packageId: e.packageId, phone: e.phone }]));
    renderGrid({ capture: false });
    const freeSkipped = res.updated.filter(record => record.freePackageSkipped).length;
    let msg = t('bog_save_result', null, { updated: res.updated.length, unchanged: res.unchanged.length, failed: res.failed.length });
    if (freeSkipped) msg += ` ${t('bog_free_skipped', null, { count: freeSkipped })}`;
    if (res.failed.length) {
      const names = new Map((res.nextState.customers ?? []).map(c => [c.id, c.name]));
      msg += ` ${res.failed.map(f => `${names.get(f.customerId) ?? f.customerId}: ${f.error}`).join(' · ')}`;
    }
    say(msg, res.failed.length ? 'error' : 'info');
  }

  async function importFile(file) {
    // Double-pick / double-tap guard: a second import starting from the
    // same stale state would overwrite the first commit.
    if (importBusy) return;
    const ctl = getController();
    const st = state();
    if (!ctl || !st || !file) return;
    importBusy = true;
    try { await importFileInner(ctl, st, file); } finally { importBusy = false; }
  }
  async function importFileInner(ctl, st, file) {
    let text;
    try {
      text = typeof file.text === 'function' ? await file.text() : await new Promise((resolve, reject) => {
        const reader = new win.FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
    } catch {
      toast(t('bog_import_error', null, { reason: file.name || '' }), 'error');
      return;
    }
    const parsed = parsePrivateRoster(text, file.name);
    if (parsed.error) {
      toast(t('bog_import_error', null, { reason: t(parsed.error === 'invalid-json' ? 'bog_reason_invalid_json' : 'bog_reason_no_list') }), 'error');
      return;
    }
    const res = importPrivateRoster(st, parsed.entries);
    if (res.added) ctl.commitState(res.nextState);
    refreshApp();
    toast(t('bog_import_done', null, {
      added: res.added,
      present: res.alreadyPresent,
      skipped: parsed.skipped.length,
      failed: res.failed.length
    }), res.failed.length ? 'error' : 'info');
  }

  $('rosterImportOpenBtn')?.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) importFile(file);
  });
  $('bulkSetupOpenBtn')?.addEventListener('click', open);
  $('bulkSetupCloseBtn')?.addEventListener('click', close);
  $('bulkSetupDoneBtn')?.addEventListener('click', close);
  $('bulkSetupSaveBtn')?.addEventListener('click', save);
  mohallaSelect?.addEventListener('change', renderGrid);

  const api = { open, close, parsePrivateRoster, importPrivateRoster, incompleteCustomers, applyBulkSetup };
  win.bulkOnboarding = api;
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
  setupBulkOnboarding();
}
