// Chief orders 2026-12-27: quick-add sections — taar/router/
// installation kharcha aur phone/WhatsApp number foran add.
// Pure helpers: pending rows first, done rows bottom. No DOM.
import { calculateInstallationCost } from './installation-cost.js';
import { isArchivedCustomer } from './core.js';

function active(customers) {
  const seen = new Map();
  for (const c of Array.isArray(customers) ? customers : []) {
    // Batch32 Customers: archived canonical isArchivedCustomer —
    // 'yes'/'1'/1 bhi bahar, 'false'/'0' zinda (Installations
    // card/KPI gintee jaisi ek sachai).
    if (!c || typeof c !== 'object' || isArchivedCustomer(c)) continue;
    const key = (typeof c.id === 'string' || typeof c.id === 'number') ? String(c.id) : null;
    if (key) seen.set(key, c); else seen.set(Symbol(), c);
  }
  return [...seen.values()];
}
const numText = (c) => {
  const v = c.customerNumber;
  return (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && /^\d+$/.test(v.trim())) ? Number(v) : Number.POSITIVE_INFINITY;
};
const byNumber = (a, b) => numText(a) - numText(b);

/** Cost rows: pending (total cost 0/missing) upar, done bottom. */
export function quickCostRows(customers) {
  const rows = active(customers).map((customer) => {
    const cost = calculateInstallationCost(customer);
    return { customer, cost, done: (cost.totalCost ?? 0) > 0 };
  });
  rows.sort((a, b) => (a.done === b.done ? byNumber(a.customer, b.customer) : a.done ? 1 : -1));
  return {
    rows,
    pending: rows.filter((r) => !r.done).length,
    total: rows.length
  };
}

/** Phone rows: pending (no valid PK mobile) upar, done bottom. */
export function quickPhoneRows(customers, normalizePhoneKey) {
  const rows = active(customers).map((customer) => {
    const raw = customer.phone || customer.customerPhone || customer.whatsappPhone || customer.whatsapp || '';
    const key = typeof normalizePhoneKey === 'function' ? normalizePhoneKey(raw) : '';
    return { customer, raw: typeof raw === 'string' ? raw : '', done: Boolean(key) };
  });
  rows.sort((a, b) => (a.done === b.done ? byNumber(a.customer, b.customer) : a.done ? 1 : -1));
  return {
    rows,
    pending: rows.filter((r) => !r.done).length,
    total: rows.length
  };
}

/** Parse a quick amount: blank = leave, else plain non-negative. */
export function parseQuickAmount(raw) {
  if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) return { ok: true, value: undefined };
  const text = String(raw).replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16)).replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false };
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? { ok: true, value } : { ok: false };
}
