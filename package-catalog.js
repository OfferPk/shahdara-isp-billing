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
  const text = latinDigits(value).replace(/\u066B/g, '.').replace(/[,\u066C]/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

export function billPackageById(id) {
  const wanted = String(id ?? '').trim().toLocaleLowerCase();
  if (!wanted) return null;
  return BILL_PACKAGES.find(plan => plan.id === wanted) ?? null;
}

export function billPackageByLabel(label) {
  const squash = (value) => latinDigits(value).replace(/[\s/_\-]+/g, '').toLocaleLowerCase();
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
  const fee = plainAmount(customer?.monthlySellingAmount);
  return BILL_PACKAGES.find(p => Number.isFinite(fee) && fee > 0 && p.price === fee)
    ?? billPackageByLabel(customer?.packageSpeed ?? '');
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
  const match = latinDigits(label).match(/\b(\d[\d,]*(?:\.\d+)?)\s*(GB|GiB|TB|TiB)\b/i);
  return match ? `${match[1].replace(/,/g, '')} ${match[2].toUpperCase()}` : '';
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
  const expected = createBillPackageSnapshot(snapshot.packageId);
  if (!expected) return null;
  // Numeric snapshot fields may round-trip through storage as text
  // (including Urdu digits); compare them as amounts, the rest exactly.
  const sameSnapshot = (candidate) => Object.keys(candidate).every(key => (
    key === 'nominalPrice' || key === 'speedMbps'
      ? plainAmount(snapshot[key]) === candidate[key]
      : snapshot[key] === candidate[key]
  ));
  if (sameSnapshot(expected)) return expected;
  // Keep the former PKR 100 amount valid only for historical bill/receipt snapshots.
  const legacy = expected.packageId === '3mbps-100gb' ? { ...expected, nominalPrice:100 } : null;
  return legacy && sameSnapshot(legacy) ? legacy : null;
}
