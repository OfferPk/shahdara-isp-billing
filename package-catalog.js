export const BILL_PACKAGES = Object.freeze([
  Object.freeze({ id:'3mbps-100gb', label:'3Mbps / 100GB', price:1000, speedMbps:3, dataLimit:'100 GB' }),
  Object.freeze({ id:'3mbps-300gb', label:'3Mbps / 300GB', price:1600, speedMbps:3, dataLimit:'300 GB' }),
  Object.freeze({ id:'5mbps-150gb', label:'5Mbps / 150GB', price:1500, speedMbps:5, dataLimit:'150 GB' }),
  Object.freeze({ id:'5mbps-500gb', label:'5Mbps / 500GB', price:2500, speedMbps:5, dataLimit:'500 GB' }),
  Object.freeze({ id:'5mbps-200gb', label:'5Mbps / 200GB', price:2000, speedMbps:5, dataLimit:'200 GB' }),
  Object.freeze({ id:'15mbps-unlimited', label:'15Mbps Unlimited', price:3000, speedMbps:15, dataLimit:'' }),
  Object.freeze({ id:'29mbps-unlimited', label:'29Mbps Unlimited', price:3999, speedMbps:29, dataLimit:'' })
]);

// Package labels/fees may be typed with Urdu/Arabic/fullwidth digits or
// thousand commas; only a plain decimal fee survives (hex/boolean rejected).
function latinDigits(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
function plainAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let text = latinDigits(value).replace(/\u066B/g, '.').replace(/[,\u066C]/g, '').trim();
  const pairs = { '[': ']', '(': ')', '{': '}' };
  if (pairs[text[0]] && text[text.length - 1] === pairs[text[0]]) text = text.slice(1, -1).trim();
  text = text
    .replace(/^(?:pkr|rs\.?|\u20A8)\s*/i, '')
    .replace(/\/-$/, '')
    .replace(/^\+/, '')
    .replace(/(\d)\s+(?=\d)/g, '$1')
    .trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}
const firstValue = (obj, keys) => {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return undefined;
};
const isGoneRecord = (raw) => {
  const truthy = (v) => v === true || v === 1
    || (typeof v === 'string' && /^(true|yes|deleted|archived|gone|removed)$/i.test(v.trim()));
  if (['deleted', 'isDeleted', 'is_deleted', 'archived', 'isArchived', 'is_archived']
    .some((key) => truthy(safeGet(raw, key)))) return true;
  const status = String(safeGet(raw, 'status') ?? safeGet(raw, 'state') ?? '').trim().toLowerCase();
  return ['deleted', 'archived', 'gone', 'removed', 'trashed'].includes(status);
};

const squashKey = (value) => latinDigits(value).normalize('NFD')
  .replace(/[\u0300-\u036F]/g, '')
  .replace(/[\u0640\u200B-\u200D\u00AD\u034F\u061D\u180E\u2060\uFE0F\u202A-\u202E\u2066-\u2069]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, '').toLocaleLowerCase();
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };

export function billPackageById(id) {
  // The same package typed fullwidth, spaced, or with a tatweel is the
  // same package; the catalogue id itself never changes.
  const wanted = squashKey(id ?? '');
  if (!wanted) return null;
  return BILL_PACKAGES.find(plan => squashKey(plan.id) === wanted) ?? null;
}

export function billPackageByLabel(label) {
  const squash = squashKey;
  const normalized = squash(label);
  if (!normalized) return null;
  return BILL_PACKAGES.find(plan => squash(plan.label) === normalized) ?? null;
}

// Picker-scoped effective package: the fee is what the customer actually
// pays, so a fee that exactly matches a catalogue price identifies the
// package in effect; the stored label is display text that fee-only
// writes (profile fee edit, bulk tariff update, custom-fee collect
// setup, auto-follow with a non-catalogue taken fee) can leave stale —
// a split record used to grey out the package the customer wanted back.
// Falls back to the label when the fee matches no catalogue package
// (custom fee) or is 0/blank/unset, including the no-package case,
// which returns null as before. Display/disables derivation ONLY: it
// never rewrites the stored label (a deliberate discounted price on a
// package must keep its label). Same-price caveat: catalogue prices
// are all distinct today, so a fee maps to one package; if a future
// entry shares a price, `find` returns the first in catalogue order.
export function effectiveBillPackage(customer) {
  const fee = plainAmount(firstValue(customer,
    ['monthlySellingAmount', 'monthly_selling_amount', 'monthlyFee', 'fee', 'amount']));
  const label = firstValue(customer,
    ['packageSpeed', 'package_speed', 'packageLabel', 'package_label',
     'package', 'packageId', 'package_id']) ?? '';
  return BILL_PACKAGES.find(p => Number.isFinite(fee) && fee > 0 && p.price === fee)
    ?? billPackageByLabel(label)
    ?? billPackageById(label);
}

export function classifyPackagePrice(value) {
  if (value === null || value === undefined || value === '') return '';
  const amount = plainAmount(value);
  if (amount === null || amount <= 0) return '';
  return amount < 3000 ? 'Limited' : 'Unlimited';
}

export function dataLimitFromPackageLabel(label) {
  const preset = billPackageByLabel(label);
  if (preset) return preset.dataLimit;
  const match = latinDigits(label).match(
    /(^|[^\d.])([-\u2212])?(\d[\d,]*(?:\.\d+)?)\s*(gigabytes?|terabytes?|G\.?B\.?|GiB|T\.?B\.?|TiB)(?![\p{L}])/iu);
  if (!match || match[2]) return '';
  const amount = Number(match[3].replace(/,/g, ''));
  // Zero or an absurd limit is a typing slip, never a package limit.
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return '';
  const unit = /^t/i.test(match[4]) ? 'TB' : 'GB';
  return `${match[3].replace(/,/g, '')} ${unit}`;
}

export function createBillPackageSnapshot(id) {
  const plan = billPackageById(id);
  if (!plan) return null;
  return {
    packageId:plan.id,
    label:plan.label,
    nominalPrice:plan.price,
    speedMbps:plan.speedMbps,
    packageType:classifyPackagePrice(plan.price),
    dataLimit:plan.dataLimit
  };
}

export function validateBillPackageSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  if (isGoneRecord(snapshot)) return null;
  const expected = createBillPackageSnapshot(firstValue(snapshot, ['packageId', 'package_id', 'id']));
  if (!expected) return null;
  const field = (camel, snake) => firstValue(snapshot, [camel, snake]);
  const speedAmount = (value) => plainAmount(
    typeof value === 'string' ? value.replace(/\s*mbps\s*$/i, '') : value);
  const limitMatches = (value, wanted) => {
    if (!wanted) {
      const compact = squashKey(value ?? '');
      return compact === '' || ['unlimited', 'none', 'na', 'unknown', 'blank'].includes(compact);
    }
    return squashKey(value ?? '') === squashKey(wanted)
      || dataLimitFromPackageLabel(value ?? '') === wanted;
  };
  // Numeric snapshot fields may round-trip through storage as text
  // (including Urdu digits); compare them as amounts. Label and data
  // limit may round-trip fullwidth or re-spaced; compare them squashed.
  // The rest compares exactly, and the canonical snapshot is returned.
  const snake = { packageId: 'package_id', nominalPrice: 'nominal_price',
    speedMbps: 'speed_mbps', packageType: 'package_type', dataLimit: 'data_limit' };
  const sameSnapshot = (candidate) => Object.keys(candidate).every(key => {
    const value = field(key, snake[key] ?? key);
    if (key === 'nominalPrice') return plainAmount(value) === candidate[key];
    if (key === 'speedMbps') return speedAmount(value) === candidate[key];
    if (key === 'label' || key === 'packageId') {
      return squashKey(value ?? '') === squashKey(candidate[key]);
    }
    if (key === 'dataLimit') return limitMatches(value, candidate[key]);
    if (key === 'packageType') return squashKey(value ?? '') === squashKey(candidate[key]);
    return value === candidate[key];
  });
  if (sameSnapshot(expected)) return expected;
  // Keep the former PKR 100 amount valid only for historical bill/receipt snapshots.
  const legacy = expected.packageId === '3mbps-100gb' ? { ...expected, nominalPrice:100 } : null;
  return legacy && sameSnapshot(legacy) ? legacy : null;
}
