/**
 * SISP-53: Bulk Customer CSV / Excel Paste Import Wizard & Duplicate Guard.
 *
 * Distinct from the older Bulk Add (customer-import.js, PR #291), which parses
 * free-form lines ("ALI, 15MBPS, 3000RS"). This wizard is for structured rows
 * pasted straight out of Excel / Google Sheets: a header row maps the columns
 * (Connection ID, Name, Phone, Package, Fee, Area, Address), so the register's
 * own Connection IDs survive the import instead of being re-numbered.
 *
 * Three things the older importer does NOT do, and this one does:
 *  1. +92 phone normalization: 03XX, +92, 0092 and 92 forms all collapse to
 *     one canonical +923XXXXXXXXX value, which is what gets stored and what
 *     duplicate detection compares (so 03001234567 and +923001234567 are the
 *     same phone, not two customers).
 *  2. Duplicate Connection ID / phone guard: a row whose Connection ID or
 *     phone already belongs to a live customer — or to an earlier pasted row
 *     — is flagged and can NEVER be imported from this wizard (its checkbox
 *     is disabled). Nothing is guessed: a flagged row is skipped, never merged.
 *  3. Urdu names: every imported customer gets nameUrdu from urdu-names.js
 *     (PR #402 transliterator), so the bilingual headers (SISP-26) and Urdu
 *     screens show the Urdu script name without anyone typing it.
 *
 * Pure logic (parse / normalize / status / import) has no DOM and is unit
 * tested directly. The dialog glue at the bottom follows the customer-import
 * pattern: state comes from window.quickCollectModalController, saving goes
 * through commitState, and the app re-renders on a global-search input event.
 *
 * SISP-197 adds an OPTIONAL enrich mode (computeBulkStatusesWithEnrich,
 * default OFF — the plain wizard above is byte-for-byte unchanged when it
 * is off). With the mode on, a row the guard above flags as a duplicate
 * stops being a plain skip when it resolves to exactly ONE existing
 * customer: it becomes a fill-gaps candidate that may write ONLY the
 * fields that are blank on that customer's record (phone via core
 * updateCustomerProfile, package/fee via customer-plan applyCustomerPlan).
 * A stored phone or package is NEVER overwritten, a free connection never
 * gains a priced package, an ambiguous row (one that could match two
 * different customers) fills nothing, and rows matching nobody still
 * import as new customers exactly as before.
 */
import { addCustomer, updateCustomerProfile } from './core.js';
import { applyCustomerPlan } from './customer-plan.js';
import { rosterGroupKey } from './default-customers.js';
import { matchPackage, splitDelimited, splitRecords, normalizeDigits, parseFeeCell, looksLikeFormula, MAX_IMPORT_FEE, undoImport } from './customer-import-core.js';
import { transliterateRomanToUrdu } from './urdu-names.js';
import { validateCustomerName } from './form-validation.js';
import { t } from './nav-language.js';

export const BULK_IMPORT_SAMPLE =
  'Connection ID\tName\tPhone\tPackage\tFee\tArea\n' +
  '101\tALI KHAN\t03001234567\t15Mbps Unlimited\t3000\tBARRIAN\n' +
  '102\tSAIM RAZA\t+923214567890\t5Mbps / 150GB\t1500\tPALALIYAA';

const tidy = s => String(s ?? '').replace(/\s+/g, ' ').trim();
// Area/address cells that a spreadsheet would run as a formula on
// re-export lose the leading formula character on import.
const defuse = s => tidy(s).replace(/^[=+\-@]+/, '').trim();

/** Normalize any Pakistani mobile form to +923XXXXXXXXX, or '' when not one. */
export function normalizePhonePlus92(raw) {
  const text = normalizeDigits(raw).trim();
  if (!text) return '';
  const digits = text.replace(/\D/g, '');
  let national = '';
  if (text.startsWith('+')) {
    if (digits.startsWith('92') && digits.length === 12) national = digits.slice(2);
  } else if (digits.startsWith('0092') && digits.length === 14) national = digits.slice(4);
  else if (digits.startsWith('92') && digits.length === 12) national = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('03')) national = digits.slice(1);
  else if (digits.length === 10 && digits.startsWith('3')) national = digits;
  if (national.length === 10 && national.startsWith('3')) {
    // Placeholder numbers are not a customer's phone.
    if (national === '3000000000' || /^(\d)\1{9}$/.test(national)) return '';
    return `+92${national}`;
  }
  return '';
}

// Archived however it was recorded (flag variants or status): phones
// stay live-only and the duplicate-id detail must say archived.
const isArchivedCustomer = c => c?.archived === true || c?.archived === 1
  || (typeof c?.archived === 'string'
    && ['true', 'yes', '1', 'archived', 'cancelled', 'canceled', 'haan', '\u06c1\u0627\u06ba'].includes(c.archived.trim().toLowerCase()))
  || ['archived', 'cancelled', 'canceled'].includes(String(c?.status ?? '').trim().toLowerCase());
const asCustomerNumber = v => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };

const isPlaceholderMobile = value => {
  const digits = normalizeDigits(value).replace(/\D/g, '');
  const m = digits.match(/^(?:0092|92|0)?(3\d{9})$/);
  return Boolean(m) && (m[1] === '3000000000' || /^(\d)\1{9}$/.test(m[1]));
};

/** Comparison key for a stored or pasted phone: the 10 national digits, or ''. */
export function phoneNationalKey(value) {
  const plus = normalizePhonePlus92(value);
  return plus ? plus.slice(3) : '';
}

const HEADER_KEYS = {
  connectionId: new Set(['customerid', 'connectionid', 'connid', 'customernumber', 'customerno', 'id', '#', 'sr', 'srno', 'customer#', 'کنکشن']),
  name: new Set(['name', 'customername', 'naam', 'customer', 'نام', 'کسٹمر']),
  phone: new Set(['phone', 'mobile', 'cell', 'contact', 'number', 'whatsapp', 'phoneno', 'mobileno', 'phonenumber', 'mobilenumber', 'cellnumber', 'contactnumber', 'whatsappnumber', 'whatsappno', 'customerphone', 'customermobile', 'فون', 'موبائل', 'واٹسایپ']),
  package: new Set(['package', 'packagename', 'pkg', 'speed', 'plan', 'mbps', 'packagespeed', 'connectionspeed', 'packagembps', 'پیکیج', 'پیکج', 'اسپیڈ']),
  fee: new Set(['fee', 'monthlyfee', 'amount', 'price', 'rs', 'pkr', 'bill', 'rate', 'monthly', 'charges', 'monthlycharges', 'feepkr', 'feers', 'monthlyfeepkr', 'monthlyfeers', 'amountpkr', 'amountrs', 'chargesrs', 'فیس', 'رقم', 'بل']),
  area: new Set(['area', 'areaname', 'mohalla', 'zone', 'location', 'areamohalla', 'mohallaarea', 'علاقہ', 'محلہ']),
  address: new Set(['address', 'homeaddress', 'houseaddress', 'پتہ'])
};
const headerKeyOf = cell => {
  const key = normalizeDigits(cell).trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}#]/gu, '');
  for (const [field, keys] of Object.entries(HEADER_KEYS)) if (keys.has(key)) return field;
  return null;
};

function detectDelimiter(lines) {
  const first = lines[0] ?? '';
  if (first.includes('\t')) return '\t';
  // Count on the first (header) line: a pipe sheet whose cells contain
  // commas, or a semicolon sheet with decimal commas, must not be
  // misread as comma-delimited; a stray tab in a later address cell
  // must not flip a comma sheet to TSV either.
  const count = ch => first.split(ch).length - 1;
  const ranked = [';', '|', ','].sort((a, b) => count(b) - count(a));
  return count(ranked[0]) ? ranked[0] : ',';
}

function parsePackageCell(cell) {
  const raw = tidy(normalizeDigits(cell));
  const speedM = raw.match(/(\d+(?:\.\d+)?)\s*(?:mbps|mb\/s|mbs|mb|mbit)/i);
  const dataM = raw.match(/(\d+(?:\.\d+)?)\s*(gb|tb)/i);
  return {
    speed: speedM && Number(speedM[1]) > 0 ? Number(speedM[1]) : null,
    dataGb: dataM && Number(dataM[1]) > 0 ? (dataM[2].toLowerCase() === 'tb' ? Number(dataM[1]) * 1000 : Number(dataM[1])) : null,
    unlimited: /\bunlimited\b/i.test(raw),
    raw
  };
}

function rowFromCells(cells, lineNo, mapping) {
  const get = field => {
    if (mapping) {
      const idx = mapping[field];
      return idx === undefined ? '' : tidy(cells[idx] ?? '');
    }
    return '';
  };
  let connectionRaw = ''; let name = ''; let phoneRaw = ''; let packageCell = ''; let feeRaw = ''; let area = ''; let address = '';
  if (mapping) {
    connectionRaw = get('connectionId'); name = get('name'); phoneRaw = get('phone');
    packageCell = get('package'); feeRaw = get('fee'); area = get('area'); address = get('address');
  } else if (cells.length === 3 && /^#?\+?\d+(?:\.0+)?$/.test(tidy(normalizeDigits(cells[0])))
    && !normalizePhonePlus92(cells[2])
    && (() => { const p = parsePackageCell(cells[2]); return p.speed || p.dataGb || p.unlimited; })()) {
    // Headerless short register row: ID, Name, Package (no phone yet).
    [connectionRaw, name, packageCell] = cells.map(tidy);
  } else if (cells.length >= 3 && /^#?\+?\d+(?:\.0+)?$/.test(tidy(normalizeDigits(cells[0])))
    && (cells.length >= 4 || normalizePhonePlus92(cells[2]))) {
    // Headerless register paste, Connection ID first: ID, Name, Phone, Package, Fee, Area, Address.
    [connectionRaw, name, phoneRaw, packageCell, feeRaw, area, address] = cells.map(tidy);
    // Unquoted address keeps its tail after the delimiter.
    if (cells.length > 7) address = cells.slice(6).map(tidy).filter(Boolean).join(', ');
  } else {
    // Headerless, name first: Name, Phone, Package, Fee, Area, Address.
    [name, phoneRaw, packageCell, feeRaw, area, address] = cells.map(tidy);
    if (cells.length > 6) address = cells.slice(5).map(tidy).filter(Boolean).join(', ');
  }
  if (mapping && mapping.address !== undefined
    && mapping.address === Math.max(...Object.values(mapping)) && cells.length > mapping.address + 1) {
    address = cells.slice(mapping.address).map(tidy).filter(Boolean).join(', ');
  }
  // Only an ID core addCustomer will actually honour (safe positive
  // integer) is shown in the preview: 0 or an over-long number previews
  // as no ID and commits with the next free number, never a different
  // number than the preview promised.
  const connectionDigits = tidy(normalizeDigits(connectionRaw));
  // Excel spellings of the same register id ('+101', '101.0') keep the
  // id instead of silently committing a different number.
  const connectionMatch = /^#?\+?(\d+)(?:\.0+)?$/.exec(connectionDigits);
  const connectionNum = connectionMatch ? Number(connectionMatch[1]) : null;
  const connectionId = Number.isSafeInteger(connectionNum) && connectionNum > 0 ? connectionNum : null;
  const feeParsed = parseFeeCell(feeRaw);
  const fee = feeParsed.fee;
  const pkg = parsePackageCell(packageCell);
  const matched = matchPackage({ speed: pkg.speed, dataGb: pkg.dataGb, unlimited: pkg.unlimited, fee, raw: pkg.raw });
  const phone = normalizePhonePlus92(phoneRaw);
  return {
    key: `b${lineNo}`, line: lineNo,
    raw: cells.join(' | '),
    connectionId, name, phone, phoneRaw: tidy(phoneRaw),
    packageId: matched.packageId, packageLabel: matched.packageLabel,
    fee: feeParsed.invalid ? null : matched.fee, feeFromPackage: feeParsed.invalid ? false : matched.feeFromPackage,
    feeInvalid: feeParsed.invalid,
    area: defuse(area), address: defuse(address), urduName: transliterateRomanToUrdu(name),
    include: null
  };
}

/**
 * Parse pasted CSV/TSV text into structured rows. A header row is used when
 * it maps at least two known columns including a name/phone/connection
 * column; otherwise rows are positional (see rowFromCells).
 */
export function parseBulkImportText(text) {
  // Keep each line's ORIGINAL number: blank lines are skipped from the
  // rows but still count, so a reported "Line N" always matches the line
  // the operator sees in the pasted text (SISP-53 follow-up).
  const numbered = splitRecords(text)
    // Leading tabs are empty first cells, not padding: trimming them
    // shifts every column of the row one place left.
    .map(record => ({ text: record.text.replace(/^[ ]+/, '').replace(/\s+$/, ''), no: record.line }))
    .filter(entry => entry.text.trim());
  if (!numbered.length) return { rows: [], header: false, delimiter: ',' };
  const lines = numbered.map(entry => entry.text);
  const delimiter = detectDelimiter(lines);
  const split = line => splitDelimited(line, delimiter).map(tidy);
  const firstCells = split(lines[0]);
  const mapped = firstCells.map(headerKeyOf);
  const knownCount = mapped.filter(Boolean).length;
  const hasIdentity = mapped.some(k => k === 'name' || k === 'phone' || k === 'connectionId');
  const header = knownCount >= 2 && hasIdentity;
  let mapping = null;
  let body = numbered;
  if (header) {
    mapping = {};
    mapped.forEach((field, idx) => { if (field && mapping[field] === undefined) mapping[field] = idx; });
    body = numbered.slice(1);
  }
  const rows = [];
  body.forEach(entry => {
    const cells = split(entry.text);
    if (!cells.some(c => c)) return;
    const row = rowFromCells(cells, entry.no, mapping);
    if (row.name || row.phone || row.connectionId !== null || row.fee || row.packageLabel || row.area) rows.push(row);
  });
  return { rows, header, delimiter };
}

export const BULK_ROW_STATUS = {
  ok: { i18nKey: 'bci_status_ok', tone: 'ok' },
  'missing-fee': { i18nKey: 'bci_status_missing_fee', tone: 'warn' },
  'duplicate-connection': { i18nKey: 'bci_status_dup_id', tone: 'warn' },
  'duplicate-phone': { i18nKey: 'bci_status_dup_phone', tone: 'warn' },
  error: { i18nKey: 'bci_status_error', tone: 'error' },
  // SISP-197 enrich mode only (never produced with the mode off).
  enrich: { i18nKey: 'bci_status_enrich', tone: 'ok' },
  'enrich-none': { i18nKey: 'bci_status_enrich_none', tone: 'warn' },
  'enrich-ambiguous': { i18nKey: 'bci_status_enrich_ambiguous', tone: 'warn' }
};

/**
 * Status per row. Duplicate-connection and duplicate-phone rows are never
 * importable (included === false, checkbox disabled in the dialog): the
 * guard flags them, it does not merge them. Missing-fee rows can be ticked
 * to add without a bill, mirroring the older Bulk Add behaviour.
 *
 * Connection IDs count EVERY stored customer, archived included: core
 * addCustomer treats an archived customer's number as taken (it throws
 * "already in use"), so the preview must flag it too — otherwise a row
 * previews OK and then throws mid-import. Phones stay live-only, matching
 * addCustomer, which enforces no phone uniqueness at all.
 */
export function computeBulkStatuses(rows, customers = []) {
  // Forged shapes never crash the preview.
  const safeRows = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object');
  const safeCustomers = (Array.isArray(customers) ? customers : []).filter(c => c && typeof c === 'object');
  const asNumber = v => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
  const existingNumbers = safeCustomers.map(c => ({
    // Text-restored number ("101") still duplicate-guards.
    c, num: asNumber(c.customerNumber), archived: isArchivedCustomer(c)
  }));
  const existingPhones = safeCustomers.filter(c => !isArchivedCustomer(c)).map(c => ({
    c, phoneKey: phoneNationalKey(c.phone)
  }));
  const seenIds = new Map();
  const seenPhones = new Map();
  return safeRows.map(row => {
    const rowId = asNumber(row.connectionId);
    const nameCheck = validateCustomerName(row.name ?? '');
    let status = 'ok';
    let detail = '';
    if (!nameCheck.valid) {
      status = 'error'; detail = nameCheck.message;
    } else if (looksLikeFormula(row.name)) {
      status = 'error'; detail = 'Name looks like a spreadsheet formula — remove the first character.';
    } else if (row.feeInvalid || Number(row.fee) > MAX_IMPORT_FEE || Number(row.fee) < 0) {
      status = 'error'; detail = 'Fee looks wrong — fix it or clear it.';
    } else if (row.phoneRaw && !row.phone) {
      status = 'error'; detail = t('bci_detail_bad_phone');
    } else if (rowId !== null) {
      const clash = existingNumbers.find(e => e.num === rowId);
      const twin = seenIds.get(rowId);
      if (clash) {
        status = 'duplicate-connection';
        detail = clash.archived
          ? t('bci_detail_dup_id_archived', null, { id: row.connectionId, name: clash.c.name })
          : t('bci_detail_dup_id', null, { id: row.connectionId, name: clash.c.name });
      }
      else if (twin) { status = 'duplicate-connection'; detail = t('bci_detail_dup_id_twin', null, { line: twin }); }
    }
    if (status === 'ok' && row.phone) {
      const key = phoneNationalKey(row.phone);
      const clash = key ? existingPhones.find(e => e.phoneKey && e.phoneKey === key) : null;
      const twin = key ? seenPhones.get(key) : null;
      if (clash) { status = 'duplicate-phone'; detail = t('bci_detail_dup_phone', null, { phone: row.phone, num: clash.c.customerNumber, name: clash.c.name }); }
      else if (twin) { status = 'duplicate-phone'; detail = t('bci_detail_dup_phone_twin', null, { line: twin }); }
    }
    if (status === 'ok' && !(Number(row.fee) > 0)) {
      status = 'missing-fee'; detail = t('bci_detail_missing_fee');
    }
    const included = (status === 'error' || status.startsWith('duplicate'))
      ? false
      : (typeof row.include === 'boolean' ? row.include : status === 'ok');
    // Only a row that will actually be added seeds the twin guard: an
    // unticked duplicate/missing-fee row must not lock a later good row.
    if (included) {
      if (rowId !== null && !seenIds.has(rowId)) seenIds.set(rowId, row.line);
      const key = phoneNationalKey(row.phone);
      if (key && !seenPhones.has(key)) seenPhones.set(key, row.line);
    }
    return { ...row, status, detail, included };
  });
}

export function summarizeBulkRows(rows) {
  const safe = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object');
  return {
    total: safe.length,
    ready: safe.filter(r => r.included).length,
    skipped: safe.filter(r => !r.included).length,
    attention: safe.filter(r => r.status !== 'ok').length,
    duplicates: safe.filter(r => String(r.status ?? '').startsWith('duplicate')).length
  };
}

/* ------------------------------------------------------------------ */
/* SISP-197: enrich mode — fill blank phone / package on the existing  */
/* customer a duplicate-flagged row belongs to. Pure logic; the write  */
/* side (importBulkCustomersWithEnrich) only ever touches blank        */
/* fields, through the same seams a manual edit would use.             */
/* ------------------------------------------------------------------ */

// Placeholder stored phone is a gap enrich may fill.
const hasStoredPhone = c => Boolean(String(c?.phone ?? '').trim()) && !isPlaceholderMobile(c.phone);

/** A package counts as SET when a speed/label is recorded OR a monthly
 *  selling amount is on the record (customer records store no packageId). */
export function customerHasPackage(c) {
  const label = String(c?.packageSpeed ?? '').trim().toLowerCase().replace(/[.\s]+$/, '');
  const realLabel = label
    && !['-', '—', 'no package', 'none', 'n/a', 'na', 'not set', 'unknown', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645'].includes(label)
    && !/^0\s*(mbps|mb\/s|mbs|mb|mbit)$/.test(label);
  return Boolean(realLabel) || Number(c?.monthlySellingAmount) > 0;
}

function nameGroupMatches(row, customers) {
  const key = rosterGroupKey(row.name, row.area);
  return customers.filter(c => !isArchivedCustomer(c) && rosterGroupKey(c.name, c.mohalla) === key);
}

/**
 * Resolve a duplicate-flagged row to ONE existing customer, using the
 * wizard's own identity channels in its own precedence:
 *  1. Connection ID — the register's own key, unique across every stored
 *     customer, archived included (an archived hit resolves here and the
 *     caller leaves the row a plain duplicate: archived records are never
 *     enriched). A unique phone match pointing at a DIFFERENT live
 *     customer vetoes it — the row mixes two customers' identities.
 *  2. Phone (+92 national key, live customers only, exactly as the
 *     duplicate-phone guard compares). Two live customers sharing the
 *     phone is ambiguous; a name+mohalla group uniquely naming a
 *     different customer vetoes it.
 *  3. Name + mohalla group (the roster planner's rosterGroupKey) — only
 *     when the row carries no usable phone (a bad phone is an error row
 *     before it can be a duplicate) and names a mohalla to group by. It
 *     resolves already-flagged rows only; it never turns a row the guard
 *     called "ok" into a match, because the same name in the same
 *     mohalla can legitimately be two different customers.
 * Anything that could mean two different customers is ambiguous.
 */
function resolveEnrichMatch(row, customers) {
  // Text-restored numbers ('101') resolve like numeric ones, and two
  // customers sharing one number is ambiguous, never first-wins.
  const wantedNumber = asCustomerNumber(row.connectionId);
  const byIdMatches = wantedNumber !== null
    ? customers.filter(c => asCustomerNumber(c.customerNumber) === wantedNumber)
    : [];
  if (byIdMatches.length > 1) return { match: null, ambiguous: true };
  const byId = byIdMatches[0] ?? null;
  const phoneKey = row.phone ? phoneNationalKey(row.phone) : '';
  const phoneMatches = phoneKey
    ? customers.filter(c => !isArchivedCustomer(c) && phoneNationalKey(c.phone) === phoneKey)
    : [];
  if (byId) {
    if (phoneMatches.length === 1 && phoneMatches[0].id !== byId.id) return { match: null, ambiguous: true };
    return { match: byId, ambiguous: false };
  }
  if (phoneMatches.length > 1) return { match: null, ambiguous: true };
  if (phoneMatches.length === 1) {
    const candidate = phoneMatches[0];
    if (tidy(row.area)) {
      const group = nameGroupMatches(row, customers);
      if (group.length === 1 && group[0].id !== candidate.id) return { match: null, ambiguous: true };
    }
    return { match: candidate, ambiguous: false };
  }
  if (!phoneKey && tidy(row.area)) {
    const group = nameGroupMatches(row, customers);
    if (group.length === 1) return { match: group[0], ambiguous: false };
    if (group.length > 1) return { match: null, ambiguous: true };
  }
  return { match: null, ambiguous: false };
}

/**
 * Per-field verdicts for a matched row. Fields are independent: one may
 * fill while the other is kept / skipped, and nothing here ever plans to
 * overwrite a stored value.
 *  phone:   fill | kept | invalid (row typed an unusable number) | absent
 *  package: fill | kept | free (free connection — never priced) |
 *           invalid (package text matches nothing and carries no fee) |
 *           absent (the row offers no package at all)
 */
function enrichFieldOutcomes(row, customer) {
  let phone;
  if (hasStoredPhone(customer)) phone = 'kept';
  else if (row.phone) phone = 'fill';
  else if (row.phoneRaw) phone = 'invalid';
  else phone = 'absent';
  const offersPackage = Number(row.fee) > 0 || Boolean(tidy(row.packageLabel));
  const usablePackage = Number(row.fee) > 0 || row.packageId != null;
  let pkg;
  if (customerHasPackage(customer)) pkg = 'kept';
  else if (!offersPackage) pkg = 'absent';
  else if (customer.isFreeConnection === true) pkg = 'free';
  else if (!usablePackage) pkg = 'invalid';
  else pkg = 'fill';
  return { phone, package: pkg };
}

function enrichDetail(row, customer, outcomes) {
  const who = { num: customer.customerNumber, name: customer.name };
  const parts = [];
  if (outcomes.phone === 'fill') parts.push(t('bci_enrich_add_phone', null, { ...who, phone: row.phone }));
  if (outcomes.package === 'fill') parts.push(t('bci_enrich_add_package', null, { ...who, package: row.packageLabel || `PKR ${Number(row.fee).toLocaleString('en-PK')}` }));
  if (outcomes.phone === 'kept') parts.push(t('bci_enrich_kept_phone', null, who));
  if (outcomes.package === 'kept') parts.push(t('bci_enrich_kept_package', null, who));
  if (outcomes.package === 'free') parts.push(t('bci_enrich_free_package', null, who));
  if (outcomes.phone === 'invalid') parts.push(t('bci_enrich_bad_phone_field'));
  if (outcomes.package === 'invalid') parts.push(t('bci_enrich_bad_package_field', null, { package: row.packageLabel }));
  if (!parts.length) parts.push(t('bci_enrich_nothing', null, who));
  return parts.join(' ');
}

/**
 * Statuses with the enrich mode considered. With `enrich: false` (the
 * default) this returns computeBulkStatuses untouched — the shipped
 * wizard's behaviour, byte for byte. With it on, rows the guard flagged
 * duplicate-connection / duplicate-phone (plus error rows whose ONLY
 * fault is an unusable phone — the guard errors those before it can call
 * them duplicates) are re-examined:
 *  - resolves to exactly one live customer with at least one blank field
 *    the row can fill → 'enrich' (ticked by default, applies on import);
 *  - resolves, but every offered field is already stored / not usable /
 *    free-blocked → 'enrich-none' (locked, reported per field);
 *  - could match two different customers → 'enrich-ambiguous' (locked);
 *  - no resolution (in-file twin, archived owner, or the customer was
 *    already claimed by an earlier row in this same paste) → the guard's
 *    original duplicate status stands.
 * The first row in the paste claims a customer; later rows for the same
 * customer stay duplicates, exactly like the twin rule.
 */
export function computeBulkStatusesWithEnrich(rows, customers = [], { enrich = false } = {}) {
  const base = computeBulkStatuses(rows, customers);
  if (!enrich) return base;
  const claimed = new Set();
  return base.map(row => {
    const badPhoneOnly = row.status === 'error'
      && validateCustomerName(row.name ?? '').valid
      && !looksLikeFormula(row.name) && !row.feeInvalid
      && Boolean(row.phoneRaw) && !row.phone;
    if (row.status !== 'duplicate-connection' && row.status !== 'duplicate-phone' && !badPhoneOnly) return row;
    const { match, ambiguous } = resolveEnrichMatch(row, customers);
    if (ambiguous) {
      return { ...row, status: 'enrich-ambiguous', detail: t('bci_enrich_ambiguous'), included: false, enrich: null };
    }
    if (!match || isArchivedCustomer(match) || claimed.has(match.id)) return row;
    const outcomes = enrichFieldOutcomes(row, match);
    // Claim only when this row will actually fill something: an
    // enrich-none row must not block a later row that can fill a gap.
    if ((outcomes.phone === 'fill' || outcomes.package === 'fill') && row.include !== false && typeof row.include !== 'string') claimed.add(match.id);
    const detail = enrichDetail(row, match, outcomes);
    const enrichInfo = { customerId: match.id, customerNumber: match.customerNumber, phone: outcomes.phone, package: outcomes.package };
    if (outcomes.phone !== 'fill' && outcomes.package !== 'fill') {
      return { ...row, status: 'enrich-none', detail, included: false, enrich: enrichInfo };
    }
    return { ...row, status: 'enrich', detail, included: typeof row.include === 'boolean' ? row.include : true, enrich: enrichInfo };
  });
}

export function summarizeBulkEnrich(rows) {
  const safe = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object');
  return {
    fill: safe.filter(r => r.status === 'enrich').length,
    none: safe.filter(r => r.status === 'enrich-none').length,
    ambiguous: safe.filter(r => r.status === 'enrich-ambiguous').length,
    phones: safe.filter(r => r.status === 'enrich' && r.enrich?.phone === 'fill').length,
    packages: safe.filter(r => r.status === 'enrich' && r.enrich?.package === 'fill').length
  };
}

/**
 * Add the included rows through core addCustomer — with the register's own
 * Connection ID when it is free (core requestedCustomerNumber) and the
 * transliterated Urdu name — then give each one its package/fee and this
 * month's bill through customer-plan.js, exactly like the Add Customer form.
 */
export function importBulkCustomers(state, statusRows, { referenceDate = new Date(), connectionDate = null } = {}) {
  let next = state;
  const addedIds = [];
  let billed = 0;
  // Per-row resilience (SISP-53 follow-up): one row throwing — e.g. its
  // Connection ID was taken between preview and import — must not lose
  // the whole batch. The failed row is reported, the rest still import,
  // and nothing is committed until the caller calls commitState.
  const failed = [];
  const rows = Array.isArray(statusRows) ? statusRows : [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !row.included) continue;
    // Rollback fence: a plan step that throws after addCustomer must
    // not leave the half-added customer (or its register id) behind.
    const snapshot = next;
    const snapshotAdded = addedIds.length;
    const snapshotBilled = billed;
    try {
      if (looksLikeFormula(row.name)) throw new Error('Name looks like a spreadsheet formula.');
      const feeValue = row.fee == null ? null
        : typeof row.fee === 'number' ? (Math.round(row.fee) >= 1 && Math.round(row.fee) <= MAX_IMPORT_FEE ? Math.round(row.fee) : null)
        : typeof row.fee === 'string' ? parseFeeCell(row.fee).fee : null;
      if (row.fee != null && feeValue == null) throw new Error('Fee looks wrong.');
      next = addCustomer(next, row.name, referenceDate, {
        phone: row.phone || '',
        mohalla: row.area || '',
        address: row.address || '',
        nameUrdu: row.urduName || '',
        requestedCustomerNumber: row.connectionId,
        allowDuplicateName: true
      });
      const id = next.customers.at(-1).id;
      addedIds.push(id);
      const fee = feeValue;
      // Missing-fee row keeps its package label and date.
      if (fee > 0 || tidy(row.packageLabel) || connectionDate) {
        const plan = { packageLabel: row.packageLabel || '', fee: fee > 0 ? fee : null, connectionDate };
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

/**
 * Import with the SISP-197 enrich mode: creation rows go through
 * importBulkCustomers exactly as the plain wizard does (enrich never
 * suppresses a new customer), then each ticked 'enrich' row fills its
 * blank fields on the matched existing customer — phone through core
 * updateCustomerProfile, package/fee through applyCustomerPlan, the same
 * seams the profile Edit form and the Add Customer form use. The plan
 * deliberately carries NO connectionDate: an existing customer keeps the
 * connection date already on their record. Each field is applied in its
 * own try/catch (per-field, mirroring the per-field verdicts), so one
 * failing field never loses the other, and one failing row never loses
 * the batch. Batch undo (undoBulkImport) still covers only the customers
 * this import created — enrich fills are profile edits on pre-existing
 * records and persist like any manual edit.
 */
export function importBulkCustomersWithEnrich(state, statusRows, { referenceDate = new Date(), connectionDate = null } = {}) {
  const safeRows = (Array.isArray(statusRows) ? statusRows : []).filter(r => r && typeof r === 'object');
  const isEnrichFamily = r => r.status === 'enrich' || r.status === 'enrich-none' || r.status === 'enrich-ambiguous';
  const created = importBulkCustomers(state, safeRows.filter(r => !isEnrichFamily(r)), { referenceDate, connectionDate });
  let next = created.nextState;
  let billed = created.billed;
  const enrichFailed = [];
  const enrichedIds = [];
  let enrichedPhones = 0;
  let enrichedPackages = 0;
  const enrichedSeen = new Set();
  for (const row of safeRows) {
    if (row.status !== 'enrich' || !row.included || !row.enrich) continue;
    const id = row.enrich.customerId;
    // Two ticked rows for one customer apply once: a second apply would
    // re-bill the package fill.
    if (enrichedSeen.has(id)) continue;
    enrichedSeen.add(id);
    let applied = false;
    // Write-time recheck: the preview verdict may be stale, so a field
    // filled since preview is never overwritten and a free connection
    // never gains a priced package.
    const current = () => (Array.isArray(next?.customers) ? next.customers : []).find(c => c && c.id === id);
    if (row.enrich.phone === 'fill' && current() && !hasStoredPhone(current())) {
      try {
        next = updateCustomerProfile(next, id, { phone: row.phone }, referenceDate);
        enrichedPhones += 1; applied = true;
      } catch (err) {
        enrichFailed.push({ line: row.line, name: row.name, error: err.message });
      }
    }
    if (row.enrich.package === 'fill' && current() && !customerHasPackage(current()) && current().isFreeConnection !== true) {
      try {
        const res = applyCustomerPlan(next, id, { packageLabel: row.packageLabel || '', fee: row.fee ?? null }, referenceDate);
        next = res.nextState;
        if (res.billed) billed += 1;
        enrichedPackages += 1; applied = true;
      } catch (err) {
        enrichFailed.push({ line: row.line, name: row.name, error: err.message });
      }
    }
    if (applied) enrichedIds.push(id);
  }
  return {
    nextState: next,
    addedIds: created.addedIds, added: created.added, skipped: created.skipped, billed, failed: created.failed,
    enrichedIds, enrichedCustomers: enrichedIds.length, enrichedPhones, enrichedPackages, enrichFailed,
    enrichSkipped: safeRows.filter(r => r.status === 'enrich-none').length,
    enrichAmbiguous: safeRows.filter(r => r.status === 'enrich-ambiguous').length
  };
}

export { undoImport as undoBulkImport };

/* ------------------------------------------------------------------ */
/* Dialog glue (browser only). Mirrors customer-import.js wiring.       */
/* ------------------------------------------------------------------ */

const esc = value => String(value ?? '').replace(/[&<>\"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pkr = n => `PKR ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

export function setupBulkCustomerImport({ win = window, doc = document, getController = () => win.quickCollectModalController } = {}) {
  const $ = id => doc.getElementById(id);
  const modal = $('bulkImportModal');
  if (!modal || modal.dataset.bciWired) return win.bulkCustomerImport || null;
  modal.dataset.bciWired = '1';
  const openBtn = $('bulkImportOpenBtn');
  const steps = { input: $('bciStepInput'), preview: $('bciStepPreview'), done: $('bciStepDone') };
  const textArea = $('bciText');
  const rowsEl = $('bciRows');
  let rows = [];
  let lastImport = null;

  const state = () => getController()?.getState?.();
  const show = name => { for (const [k, el] of Object.entries(steps)) if (el) el.hidden = k !== name; };
  const say = (el, msg, kind = 'info') => { if (!el) return; el.textContent = msg || ''; el.dataset.kind = kind; el.hidden = !msg; };
  const refreshApp = () => {
    const search = $('globalCustomerSearch');
    if (search) search.dispatchEvent(new win.Event('input', { bubbles: true }));
  };
  const enrichOn = () => Boolean($('bciEnrichMode')?.checked);
  const statusRows = () => computeBulkStatusesWithEnrich(rows, state()?.customers ?? [], { enrich: enrichOn() });
  const getPakistanLocalDate = () => {
    const d = new Date(Date.now() + 5 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  };

  function renderRows() {
    const list = statusRows();
    const sum = summarizeBulkRows(list);
    const importBtn = $('bciImportBtn');
    if (importBtn) importBtn.disabled = !sum.ready;
    const enr = summarizeBulkEnrich(list);
    const toAdd = list.filter(r => r.included && r.status !== 'enrich').length;
    if ($('bciCounts')) $('bciCounts').innerHTML = `<strong>${sum.total}</strong> ${sum.total === 1 ? t('bci_row') : t('bci_rows')} · <strong>${toAdd}</strong> ${t('bci_to_add')}${enr.fill ? ` · <strong>${enr.fill}</strong> ${t('bci_to_enrich')}` : ''}${sum.attention ? ` · <span class="bci-attn">${sum.attention} ${t('bci_need_look')}</span>` : ''}`;
    if (!rowsEl) return;
    rowsEl.innerHTML = list.map(r => {
      const st = BULK_ROW_STATUS[r.status];
      const locked = r.status === 'error' || r.status.startsWith('duplicate') || r.status === 'enrich-none' || r.status === 'enrich-ambiguous';
      const rowLabel = r.status === 'enrich'
        ? t('bci_enrich_row', null, { name: r.name || t('bci_line', null, { line: r.line }) })
        : t('bci_import_row', null, { name: r.name || t('bci_line', null, { line: r.line }) });
      return `<li class="bci-row is-${st.tone}${r.included ? ' is-included' : ''}" data-bci-row="${esc(r.key)}">
        <div class="bci-row-top">
          <label class="bci-include"><input type="checkbox" data-bci-include ${r.included ? 'checked' : ''} ${locked ? 'disabled' : ''} aria-label="${esc(rowLabel)}"><span class="bci-line">${esc(t('bci_line', null, { line: r.line }))}</span></label>
          <span class="bci-chip bci-chip-${st.tone}">${esc(t(st.i18nKey))}</span>
        </div>
        <div class="bci-fields">
          <span><strong>${esc(r.name)}</strong>${r.urduName ? ` <span class="bci-urdu">${esc(r.urduName)}</span>` : ''}</span>
          <span>${r.connectionId !== null ? `#${r.connectionId} · ` : ''}${esc(r.packageLabel || t('bci_no_package'))} · ${r.fee ? esc(pkr(r.fee)) : t('bci_no_fee')}${r.phone ? ` · ${esc(r.phone)}` : ''}${r.area ? ` · ${esc(r.area)}` : ''}</span>
          ${r.detail ? `<span class="bci-detail">${esc(r.detail)}</span>` : ''}
        </div>
      </li>`;
    }).join('');
  }

  function open() {
    rows = []; lastImport = null;
    if (textArea) textArea.value = '';
    if ($('bciEnrichMode')) $('bciEnrichMode').checked = false;
    if ($('bciDoneEnrich')) { $('bciDoneEnrich').textContent = ''; $('bciDoneEnrich').hidden = true; }
    say($('bciInputStatus'), '');
    show('input');
    modal.showModal?.();
    textArea?.focus();
  }
  function close() { modal.close?.(); }

  function preview() {
    const { rows: parsed } = parseBulkImportText(textArea.value);
    if (!parsed.length) { say($('bciInputStatus'), t('bci_empty'), 'error'); textArea.focus(); return; }
    rows = parsed;
    say($('bciInputStatus'), '');
    show('preview');
    renderRows();
  }

  function syncFromPreview() {
    const list = statusRows();
    rowsEl.querySelectorAll('[data-bci-row]').forEach(el => {
      const row = rows.find(r => r.key === el.dataset.bciRow);
      const box = el.querySelector('[data-bci-include]');
      if (row && box && !box.disabled) row.include = box.checked;
    });
    return list;
  }

  let adding = false;
  function addAll() {
    if (adding) return;
    const ctl = getController();
    const st = state();
    if (!ctl || !st) return;
    adding = true;
    syncFromPreview();
    try {
      const list = statusRows();
      if (!list.some(r => r.included)) return;
      const enrichMode = enrichOn();
      const res = enrichMode
        ? importBulkCustomersWithEnrich(st, list, { connectionDate: getPakistanLocalDate() })
        : importBulkCustomers(st, list, { connectionDate: getPakistanLocalDate() });
      ctl.commitState(res.nextState);
      refreshApp();
      lastImport = res;
      if ($('bciDoneTitle')) $('bciDoneTitle').textContent = t('bci_done_title', null, { count: res.added });
      if ($('bciDoneDetail')) $('bciDoneDetail').textContent = t('bci_done_detail', null, { billed: res.billed, skipped: res.skipped });
      const doneEnrich = $('bciDoneEnrich');
      if (doneEnrich) {
        if (enrichMode && (res.enrichedCustomers || res.enrichSkipped || res.enrichAmbiguous)) {
          doneEnrich.textContent = t('bci_done_enrich', null, {
            customers: res.enrichedCustomers ?? 0, phones: res.enrichedPhones ?? 0, packages: res.enrichedPackages ?? 0,
            skipped: res.enrichSkipped ?? 0, ambiguous: res.enrichAmbiguous ?? 0
          });
          doneEnrich.hidden = false;
        } else { doneEnrich.textContent = ''; doneEnrich.hidden = true; }
      }
      const added = res.nextState.customers.filter(c => res.addedIds.includes(c.id));
      if ($('bciDoneList')) $('bciDoneList').innerHTML = added.slice(0, 8).map(c =>
        `<li><strong>#${c.customerNumber} ${esc(c.name)}</strong>${c.nameUrdu ? ` <span class="bci-urdu">${esc(c.nameUrdu)}</span>` : ''} <span>${esc(c.packageSpeed || t('bci_no_package'))} · ${c.monthlySellingAmount ? esc(pkr(c.monthlySellingAmount)) : t('bci_no_fee')}</span></li>`).join('')
        + (added.length > 8 ? `<li>${esc(t('bci_more', null, { count: added.length - 8 }))}</li>` : '');
      if ($('bciUndoBtn')) $('bciUndoBtn').disabled = !res.added;
      const failMsgs = [];
      if (res.failed?.length) failMsgs.push(t('bci_done_failed', null, { count: res.failed.length, lines: res.failed.map(f => f.line).join(', ') }));
      if (res.enrichFailed?.length) failMsgs.push(t('bci_enrich_failed', null, { count: res.enrichFailed.length, lines: res.enrichFailed.map(f => f.line).join(', ') }));
      say($('bciDoneStatus'), failMsgs.join(' '), failMsgs.length ? 'error' : 'info');
      show('done');
    } catch (err) {
      say($('bciInputStatus'), err.message, 'error');
      show('input');
    } finally {
      adding = false;
    }
  }

  function undo() {
    const ctl = getController();
    const st = state();
    if (!lastImport || !ctl || !st) return;
    const res = undoBulkImport(st, lastImport.addedIds);
    ctl.commitState(res.nextState);
    refreshApp();
    lastImport = null;
    if ($('bciUndoBtn')) $('bciUndoBtn').disabled = true;
    say($('bciDoneStatus'), t('bci_undone', null, { count: res.removed }), 'info');
  }

  openBtn?.addEventListener('click', open);
  $('bciCloseBtn')?.addEventListener('click', close);
  $('bciSampleBtn')?.addEventListener('click', () => { if (textArea) textArea.value = BULK_IMPORT_SAMPLE; });
  $('bciPreviewBtn')?.addEventListener('click', preview);
  $('bciBackBtn')?.addEventListener('click', () => show('input'));
  $('bciImportBtn')?.addEventListener('click', addAll);
  $('bciUndoBtn')?.addEventListener('click', undo);
  $('bciDoneBtn')?.addEventListener('click', close);
  rowsEl?.addEventListener('change', e => {
    if (!e.target.closest('[data-bci-include]')) return;
    const el = e.target.closest('[data-bci-row]');
    const row = rows.find(r => r.key === el.dataset.bciRow);
    if (row) row.include = e.target.checked;
    renderRows();
  });
  modal.addEventListener('close', () => { rows = []; });

  const api = { open, close, parseBulkImportText, computeBulkStatuses, importBulkCustomers, computeBulkStatusesWithEnrich, importBulkCustomersWithEnrich };
  win.bulkCustomerImport = api;
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
  setupBulkCustomerImport();
}
