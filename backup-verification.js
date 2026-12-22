// Plan J — Data safety: backup and restore verification.
//
// Pure module, one import (the checksum verifier from backup-health.js,
// itself pure and zero-import), so it runs unchanged in the browser
// bundle and in Node unit tests. It adds the operator flow the plan
// found missing, without rebuilding the backup format or the
// encryption, and without changing any existing restore behaviour:
//
// 1. `verifyBackup` — "prove my backup restores" WITHOUT restoring:
//    parse + format + checksum + counts + months covered, compared
//    against the current ledger. It never writes, never mutates
//    either input, and never throws for malformed input: a bad
//    backup is a report (`verified: false` + a reason), not a crash.
//    A checksum mismatch is never restorable — the same rule the
//    restore preview already enforces with `canApply: false`.
//    A legacy backup without a checksum is restorable with a
//    warning, exactly as the preview already treats it.
// 2. `describeRestoreChanges` — the what-changes report a restore
//    preview should show BEFORE it applies: what will be added,
//    what will change, and — explicitly — what will NOT be removed.
//    The existing restore is a merge (previewJsonBackupMerge in
//    core.js adds and fills, conflicts keep the local value), so a
//    correct report shows removed counts of zero; if a future
//    merge ever removed a record, this report would say so instead
//    of silently hiding it.
// 3. `destructiveActionContract` — the single statement of the
//    confirm-and-undo pattern for the covered destructive flows.
//    It pins the behaviour app.js already implements (verified
//    against the call sites, not invented): customer delete has a
//    danger confirm + safety snapshot + a 5-second undo toast;
//    payment void has a reason dialog + safety snapshot + a
//    rollback guard when its log write fails; customer archive has
//    a reason dialog + an undo toast and needs no snapshot because
//    archiving keeps the history and unarchive reverses it; a
//    backup restore has the preview itself as its confirmation,
//    a safety snapshot taken before applying, and undo by
//    restoring that safety snapshot from the backup controls
//    (there is no one-tap undo toast after a restore — the
//    contract says so plainly rather than claiming one).
//
// What is deliberately NOT claimed here: this module does not
// apply a restore, decrypt anything, or re-validate a backup the
// way previewJsonBackupMerge does (duplicate IDs, invalid
// snapshots, bad expenses). Verification is a pre-check; the
// preview's deep validation still runs before any apply, and a
// backup this module calls verified can still be refused there
// for a specific validation reason. The encryption and backup
// format are untouched.

import { verifyBackupChecksum, stripBackupBom } from './backup-health.js';

// Mirrors core.js BACKUP_FORMAT ('shahdara-isp-billing-backup').
// This module does not import core.js: core is the whole ledger
// engine, and verification only needs the format tag. The test
// suite pins the two spellings equal by reading core.js source.
export const BACKUP_FORMAT_TAG = 'shahdara-isp-billing-backup';

export const MAX_BACKUP_CHARACTERS = 25 * 1024 * 1024;

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const PLACEHOLDER_IDS = new Set(['', 'n/a', 'na', 'n.a.', '-', '--', 'null', 'undefined', 'unknown', 'none', 'nil']);

function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

function stripInvisible(value) {
  return String(value).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0000-\u001f\u007f]/g, '');
}

// A real record id, canonicalised: numeric and string spellings of the
// same id match, placeholder spellings are no id at all.
function cleanId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const id = stripInvisible(foldDigits(value)).trim();
  return PLACEHOLDER_IDS.has(id.toLowerCase()) ? null : id;
}

// Strict money: a finite non-negative number, or a plain digit string
// (Urdu/Arabic/fullwidth digits folded, grouping commas allowed).
// Booleans, arrays, hex/exponent spellings and negatives are not money.
function strictMoney(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

function validMonth(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || month < 1 || month > 12) return null;
  return `${match[1]}-${match[2]}`;
}

// Object customers only, duplicate ids once (first wins); a customer
// with no real id is kept, it just cannot be matched across devices.
function dedupeCustomers(customers) {
  const seen = new Set();
  const out = [];
  for (const customer of customers) {
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) continue;
    const id = cleanId(customer.id);
    if (id !== null) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(customer);
  }
  return out;
}

function paymentIdentity(customer, bill, payment) {
  const month = validMonth(bill?.month) ?? stripInvisible(foldDigits(String(bill?.month ?? ''))).trim();
  const paymentId = cleanId(payment?.id);
  const customerId = cleanId(customer?.id) ?? 'unkeyed-customer';
  return paymentId !== null
    ? `${customerId}|${month}|${paymentId}`
    : `unkeyed|${customerId}|${month}|${JSON.stringify(payment)}`;
}


function asCustomers(state) {
  return state && Array.isArray(state.customers) ? state.customers : [];
}

function billsOf(customer) {
  return Array.isArray(customer?.bills) ? customer.bills : [];
}

function paymentsOf(bill) {
  return Array.isArray(bill?.payments) ? bill.payments : [];
}

function countLedger(customers) {
  const unique = dedupeCustomers(customers);
  let bills = 0;
  let payments = 0;
  let amountCents = 0;
  const months = new Set();
  const seenPayments = new Set();
  for (const customer of unique) {
    for (const bill of billsOf(customer)) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      bills++;
      const month = validMonth(bill.month);
      if (month) months.add(month);
      for (const payment of paymentsOf(bill)) {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        const identity = paymentIdentity(customer, bill, payment);
        if (cleanId(payment.id) !== null) {
          if (seenPayments.has(identity)) continue;
          seenPayments.add(identity);
        }
        payments++;
        const money = strictMoney(payment.amount);
        if (money !== null) amountCents += Math.round(money * 100);
      }
    }
  }
  return { customers: unique.length, bills, payments, amount: amountCents / 100, months: [...months].sort() };
}

function paymentKeys(customers) {
  // Merge identity used by the restore preview: customer id +
  // bill month + payment id. A payment without an id cannot be
  // matched across devices, so it is keyed by its JSON shape and
  // counted as unmatched rather than silently treated as new.
  const keys = new Map();
  for (const customer of dedupeCustomers(customers)) {
    for (const bill of billsOf(customer)) {
      if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
      for (const payment of paymentsOf(bill)) {
        if (!payment || typeof payment !== 'object' || Array.isArray(payment)) continue;
        const key = paymentIdentity(customer, bill, payment);
        if (!keys.has(key)) keys.set(key, payment);
      }
    }
  }
  return keys;
}

// Parse and summarise a backup document without touching any
// stored data. Never throws: every failure mode is a report.
export function summarizeBackup(backupText) {
  if (typeof backupText !== 'string' || !backupText) {
    return { ok: false, reason: 'Backup data is empty or invalid.', checksumStatus: 'invalid' };
  }
  if (backupText.length > MAX_BACKUP_CHARACTERS) {
    return { ok: false, reason: 'Backup is too large to verify (over 25 MB).', checksumStatus: 'invalid' };
  }
  let document;
  try { document = JSON.parse(stripBackupBom(backupText)); }
  catch {
    return { ok: false, reason: 'Backup is not valid JSON.', checksumStatus: 'invalid' };
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return { ok: false, reason: 'Backup is not valid JSON.', checksumStatus: 'invalid' };
  }
  if (document.format !== BACKUP_FORMAT_TAG) {
    return { ok: false, reason: 'This is not a supported Shahdara ISP Billing JSON backup.', checksumStatus: 'invalid' };
  }
  // Strict version: absent means a legacy v1 backup; anything present
  // must be a plain positive integer (Urdu digits folded). A boolean,
  // hex/exponent spelling or junk version is refused, never read as v1.
  let formatVersion = 1;
  if (document.formatVersion !== undefined && document.formatVersion !== null) {
    const raw = document.formatVersion;
    const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? foldDigits(raw).trim() : '';
    if (!/^\d+$/.test(text) || Number(text) < 1) {
      return { ok: false, reason: 'Backup format version is invalid.', checksumStatus: 'invalid' };
    }
    formatVersion = Number(text);
    if (formatVersion > 1) {
      return { ok: false, reason: 'Backup format version is newer than supported by this app.', checksumStatus: 'invalid' };
    }
  }
  if (!document.state || typeof document.state !== 'object' || !Array.isArray(document.state.customers)) {
    return { ok: false, reason: 'Backup ledger is missing or malformed.', checksumStatus: 'invalid' };
  }
  const checksumStatus = verifyBackupChecksum(backupText).status;
  const counts = countLedger(document.state.customers);
  const settingsSections = document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings)
    ? Object.keys(document.settings).filter(key => {
      const value = document.settings[key];
      return value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0) && !(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
    }).sort()
    : [];
  // Phase 3: exact totals + integrity cross-check (same counting rule
  // as core.js backupActualTotals: deduped customers/payments,
  // receipts = payments, installations = installRequests or 0,
  // sections = settings sections actually present).
  const installations = Array.isArray(document.settings?.installRequests) ? document.settings.installRequests.length : 0;
  const actualTotals = {
    customersCount: counts.customers, paymentsCount: counts.payments,
    receiptsCount: counts.payments, installationsCount: installations,
    sectionsCount: settingsSections.length
  };
  let integrityStatus = 'missing'; let integrityMismatches = [];
  if (checksumStatus === 'mismatch') integrityStatus = 'blocked-checksum';
  else if (document.integrity !== undefined && document.integrity !== null) {
    const integrity = document.integrity;
    if (typeof integrity !== 'object' || Array.isArray(integrity)
      || Object.keys(actualTotals).some(key => !Number.isSafeInteger(integrity[key]) || integrity[key] < 0)) {
      integrityStatus = 'unreadable';
    } else {
      integrityMismatches = Object.keys(actualTotals)
        .filter(key => integrity[key] !== actualTotals[key])
        .map(key => ({ key, summary: integrity[key], actual: actualTotals[key] }));
      integrityStatus = integrityMismatches.length ? 'mismatch' : 'matched';
    }
  }
  const pktPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:00 \(PKT\)$/;
  return {
    ok: true,
    reason: null,
    checksumStatus,
    exportedAt: typeof document.exportedAt === 'string' ? document.exportedAt : null,
    exportedAtPkt: typeof document.exportedAtPkt === 'string' && pktPattern.test(document.exportedAtPkt) ? document.exportedAtPkt : null,
    formatVersion,
    ...counts,
    receipts: counts.payments,
    installations,
    sections: settingsSections.length,
    actualTotals,
    integrityStatus,
    integrityMismatches,
    settingsSections,
  };
}

// Verify a backup against the current ledger, without restoring
// anything. `verified` is false for every failure mode — invalid
// JSON, unsupported format, malformed ledger, and checksum
// mismatch — and true (with `warning` set) for a legacy backup
// whose integrity could not be confirmed. The comparison counts
// are what the backup would ADD under the merge rules, and what
// it does NOT contain but this device already has (those local
// records stay — a merge never deletes them). Matching here is by
// customer id and payment identity only; the preview's
// number/name conflict check still runs before any apply, so a
// backup customer sharing a number with a different id will be a
// conflict there, not a clean addition here.
export function verifyBackup(backupText, currentState) {
  const summary = summarizeBackup(backupText);
  if (!summary.ok) return { ...summary, verified: false, warning: null, wouldAdd: null, keptLocalOnly: null };
  if (summary.checksumStatus === 'mismatch') {
    return {
      ...summary,
      verified: false,
      reason: 'Checksum mismatch — this backup was corrupted or edited in transit. It cannot be applied.',
      warning: null,
      wouldAdd: null,
      keptLocalOnly: null,
    };
  }
  let backupDocument;
  try { backupDocument = JSON.parse(stripBackupBom(backupText)); } catch { backupDocument = null; }
  const backupCustomers = dedupeCustomers(asCustomers(backupDocument?.state));
  const currentCustomers = dedupeCustomers(asCustomers(currentState));
  const currentIds = new Set(currentCustomers.map(customer => cleanId(customer.id)).filter(id => id !== null));
  const backupIds = new Set(backupCustomers.map(customer => cleanId(customer.id)).filter(id => id !== null));
  // A customer with no real id can never be matched, so it is always
  // listed on its own side instead of silently matching the other
  // side's id-less customer.
  const customersOnlyInBackup = backupCustomers
    .filter(customer => cleanId(customer.id) === null || !currentIds.has(cleanId(customer.id)))
    .map(customer => ({ id: customer?.id, customerNumber: customer?.customerNumber, name: customer?.name }));
  const customersOnlyInCurrent = currentCustomers
    .filter(customer => cleanId(customer.id) === null || !backupIds.has(cleanId(customer.id)))
    .map(customer => ({ id: customer?.id, customerNumber: customer?.customerNumber, name: customer?.name }));
  const backupPayments = paymentKeys(backupCustomers);
  const currentPayments = paymentKeys(currentCustomers);
  const sumPayments = (keys, map) => {
    let count = 0;
    let amountCents = 0;
    for (const key of keys) {
      const payment = map.get(key);
      count++;
      const money = strictMoney(payment?.amount);
      if (money !== null) amountCents += Math.round(money * 100);
    }
    return { count, amount: amountCents / 100 };
  };
  const onlyInBackupKeys = [...backupPayments.keys()].filter(key => !currentPayments.has(key));
  const onlyInCurrentKeys = [...currentPayments.keys()].filter(key => !backupPayments.has(key));
  const warning = summary.checksumStatus === 'unverified'
    ? 'No checksum found — this is an older backup, so integrity could not be verified. Review it carefully before applying.'
    : null;
  return {
    ...summary,
    verified: true,
    warning,
    wouldAdd: {
      customers: customersOnlyInBackup,
      payments: sumPayments(onlyInBackupKeys, backupPayments),
    },
    keptLocalOnly: {
      customers: customersOnlyInCurrent,
      payments: sumPayments(onlyInCurrentKeys, currentPayments),
    },
  };
}

// Diff a current ledger against a merged ledger (the state a
// restore preview computed). Pure: both inputs are only read.
// `removed*` counts are the safety half of the report — under
// merge semantics they are zero, and the report says so
// explicitly instead of omitting them.
export function describeRestoreChanges(currentState, mergedState) {
  const current = dedupeCustomers(asCustomers(currentState));
  const merged = dedupeCustomers(asCustomers(mergedState));
  const currentById = new Map(current.filter(c => cleanId(c.id) !== null).map(customer => [cleanId(customer.id), customer]));
  const mergedById = new Map(merged.filter(c => cleanId(c.id) !== null).map(customer => [cleanId(customer.id), customer]));
  const addedCustomers = merged
    .filter(customer => cleanId(customer.id) === null || !currentById.has(cleanId(customer.id)))
    .map(customer => {
      const counts = countLedger([customer]);
      return { id: customer?.id, customerNumber: customer?.customerNumber, name: customer?.name, bills: counts.bills, payments: counts.payments };
    });
  const removedCustomers = current
    .filter(customer => cleanId(customer.id) === null || !mergedById.has(cleanId(customer.id)))
    .map(customer => ({ id: customer?.id, customerNumber: customer?.customerNumber, name: customer?.name }));
  const changedCustomers = [];
  let addedBills = 0;
  let addedPayments = 0;
  let addedPaymentsAmount = 0;
  let removedBills = 0;
  let removedPayments = 0;
  for (const customer of merged) {
    const before = cleanId(customer.id) === null ? undefined : currentById.get(cleanId(customer.id));
    if (!before) continue;
    const monthKey = (bill) => validMonth(bill?.month) ?? stripInvisible(foldDigits(String(bill?.month ?? ''))).trim();
    const groupBills = (owner) => {
      const grouped = new Map();
      for (const bill of billsOf(owner)) {
        if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
        const key = monthKey(bill);
        if (!grouped.has(key)) grouped.set(key, { month: bill.month, payments: [] });
        grouped.get(key).payments.push(...paymentsOf(bill).filter(p => p && typeof p === 'object' && !Array.isArray(p)));
      }
      return grouped;
    };
    const beforeBillMonths = groupBills(before);
    const afterBillMonths = groupBills(customer);
    const changedFields = [];
    for (const key of Object.keys(customer)) {
      if (key === 'bills' || key === 'incidents') continue;
      if (!sameJson(before[key], customer[key])) changedFields.push(key);
    }
    if (changedFields.length) {
      changedCustomers.push({ id: customer?.id, customerNumber: customer?.customerNumber, name: customer?.name, fields: changedFields.sort() });
    }
    for (const [month, bill] of afterBillMonths) {
      const beforeBill = beforeBillMonths.get(month);
      if (!beforeBill) {
        addedBills++;
        addedPayments += paymentsOf(bill).length;
        for (const payment of paymentsOf(bill)) { const money = strictMoney(payment.amount); if (money !== null) addedPaymentsAmount += money; }
        continue;
      }
      const identityOf = (payment) => cleanId(payment.id) !== null
        ? `id|${cleanId(payment.id)}`
        : `unkeyed|${JSON.stringify(payment)}`;
      const beforeCounts = new Map();
      for (const payment of paymentsOf(beforeBill)) {
        const key = identityOf(payment);
        beforeCounts.set(key, (beforeCounts.get(key) ?? 0) + 1);
      }
      const afterCounts = new Map();
      for (const payment of paymentsOf(bill)) {
        const key = identityOf(payment);
        afterCounts.set(key, (afterCounts.get(key) ?? 0) + 1);
        if ((afterCounts.get(key) ?? 0) > (beforeCounts.get(key) ?? 0)) {
          addedPayments++;
          const money = strictMoney(payment.amount);
          if (money !== null) addedPaymentsAmount += money;
        }
      }
      for (const [key, count] of beforeCounts) {
        if (count > (afterCounts.get(key) ?? 0)) removedPayments += count - (afterCounts.get(key) ?? 0);
      }
    }
    for (const month of beforeBillMonths.keys()) if (!afterBillMonths.has(month)) {
      removedBills++;
      removedPayments += paymentsOf(beforeBillMonths.get(month)).length;
    }
  }
  for (const customer of addedCustomers) {
    addedBills += customer.bills;
    addedPayments += customer.payments;
  }
  // Amount for payments of wholly-new customers is counted above
  // from their bills; add it here so the total is complete.
  for (const customer of merged) {
    if (cleanId(customer.id) !== null && currentById.has(cleanId(customer.id))) continue;
    for (const bill of billsOf(customer)) {
      for (const payment of paymentsOf(bill)) { const money = strictMoney(payment?.amount); if (money !== null) addedPaymentsAmount += money; }
    }
  }
  return {
    addedCustomers,
    removedCustomers,
    changedCustomers,
    addedBills,
    addedPayments,
    addedPaymentsAmount: Math.round(addedPaymentsAmount * 100) / 100,
    removedBills,
    removedPayments,
    nothingRemoved: removedCustomers.length === 0 && removedBills === 0 && removedPayments === 0,
    totalChanges: addedCustomers.length + changedCustomers.length + addedBills + addedPayments,
  };
}

// The confirm-and-undo pattern, as app.js actually implements it.
// `undo` is one of: 'toast' (a timed Undo button restores the exact
// record), 'rollback' (a failed follow-up write restores the prior
// ledger — the action itself has no toast undo), 'safety-snapshot'
// (undo is a manual restore of the pre-action safety snapshot from
// the backup controls), 'unarchive' (the action is reversed by
// unarchiving, history intact). Unknown actions return null —
// callers must not invent a contract for a flow they have not
// checked.
export const DESTRUCTIVE_ACTION_CONTRACTS = Object.freeze({
  'customer-delete': Object.freeze({
    action: 'customer-delete',
    confirm: 'danger',
    safetySnapshot: true,
    undo: 'toast',
    undoWindowMs: 5000,
    reversibleVia: 'Undo toast restores the exact record at its original position; after that, the pre-delete safety snapshot in the backup controls.',
  }),
  'payment-void': Object.freeze({
    action: 'payment-void',
    confirm: 'reason-dialog',
    safetySnapshot: true,
    undo: 'rollback',
    undoWindowMs: null,
    reversibleVia: 'No toast undo: a failed void-log or ticket/boost reopen write rolls the whole void back, so a void never half-applies. The pre-void safety snapshot in the backup controls is the manual way back.',
  }),
  'customer-archive': Object.freeze({
    action: 'customer-archive',
    confirm: 'reason-dialog',
    safetySnapshot: false,
    undo: 'toast',
    undoWindowMs: null,
    reversibleVia: 'Undo toast, or unarchive later: archiving keeps all bills and history, so no snapshot is needed to reverse it.',
  }),
  'backup-restore': Object.freeze({
    action: 'backup-restore',
    confirm: 'preview',
    safetySnapshot: true,
    undo: 'safety-snapshot',
    undoWindowMs: null,
    reversibleVia: 'The restore preview is the confirmation step; a safety snapshot is saved before applying, and undo is restoring that snapshot from the backup controls. There is no one-tap undo toast after a restore.',
  }),
  'backup-restore-local': Object.freeze({
    action: 'backup-restore-local',
    confirm: 'preview',
    safetySnapshot: true,
    undo: 'safety-snapshot',
    undoWindowMs: null,
    reversibleVia: 'Same as backup-restore: preview confirms, safety snapshot is saved before applying, undo is restoring that snapshot from the backup controls. There is no one-tap undo toast after a restore.',
  }),
});

export function destructiveActionContract(action) {
  if (typeof action !== 'string') return null;
  const key = stripInvisible(action).trim().toLowerCase();
  return Object.hasOwn(DESTRUCTIVE_ACTION_CONTRACTS, key) ? DESTRUCTIVE_ACTION_CONTRACTS[key] : null;
}
