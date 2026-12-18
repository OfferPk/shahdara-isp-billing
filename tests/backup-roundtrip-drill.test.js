/**
 * M15 — Full Backup Round-Trip Drill: All 77 Sections (test-only).
 *
 * M5's completeness pin proves every section a backup can emit is
 * registered (38 DELTA_MERGE_FAMILIES record families) or a documented
 * single-object exclusion (digitalPayments, partnerSettings,
 * charityReserve, receiptFooter, emergencyRunbook, branchGuard,
 * upstreamProviders — added by Hisaab H1 after this drill was
 * written at 44; the finish-list backup audit folded it in so the
 * count pin covers every section a backup can emit). This
 * drill proves the whole journey loses nothing:
 *
 *   kitchen-sink state + all 77 settings sections
 *     -> createJsonBackup (core.js, the app's real export)
 *     -> JSON text (serialize -> parse, exactly as a file transfer)
 *     -> previewJsonBackupMerge into a FRESH state (core.js — the
 *        deepest importable seam of the app's real restore path; app.js
 *        backupRestoreOptions() feeds it the device's current sections,
 *        and on a fresh device every current section is empty and every
 *        *Stored flag is false, which is exactly the option shape used
 *        here: no current sections supplied, plus a real branch-guard
 *        record so the lineage classification runs as the app runs it)
 *     -> every one of the 77 sections deep-equals the section the
 *        backup file actually carries, and the restored ledger state
 *        deep-equals the original state (modulo the restore-side
 *        default fills the SISP-200 certification documents).
 *
 * Sections are enumerated FROM the backup document itself, with the
 * count pinned at 77: a future section added to createJsonBackup
 * without drill coverage fails this file loudly. Each fixture carries
 * a distinctive marker value, and every emitted section is asserted
 * non-empty, so a section silently restoring empty/default is caught.
 * All data is synthetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, addCustomer, saveBillMonth, addPayment,
  createJsonBackup, previewJsonBackupMerge
} from '../core.js';
import { DELTA_MERGE_FAMILIES } from '../delta-merge-sync.js';
import {
  createBranchGuard, createBranchGuardStamp, recordBranchGuardExport
} from '../branch-guard.js';

const REF = new Date('2026-10-15T12:00:00+05:00');
const clone = (value) => JSON.parse(JSON.stringify(value));

// The seven single-object sections: deliberately NOT delta-merged record
// families (the shipped safe-merge rule governs five of them; the
// branchGuard stamp is never merged — it classifies the restore).
const SINGLE_OBJECT_SECTIONS = [
  'branchGuard', 'charityReserve', 'digitalPayments',
  'emergencyRunbook', 'partnerSettings', 'receiptFooter', 'upstreamProviders',
  // Backup Tier-1 money registers: safe-merge restore now, delta
  // registration + nav-language labels are the named follow-up
  // (see delta-merge-sync.js header).
  'advanceAllocations', 'partPaymentAllocations', 'splitReceipts',
  'bankCredits', 'collectorSettlements',
  // Backup Tier-1 slice 2 money registers: same documented exclusion.
  'cashReconciliations', 'dailyCashHandovers', 'pettyCash',
  'fieldExpenses', 'arrearsWriteoffs',
  // Backup Tier-1 slice 3 money registers: same documented exclusion.
  'easypaisaInbox', 'offlinePaymentQueue', 'paymentClaims',
  'creditEntries', 'creditApplications',
  // Backup Tier-1 slice 4 registers: same documented exclusion.
  'loanTracker', 'connectionCreditTransfers', 'offlineSyncQueue',
  'easypaisaInboxSettings',
  // Backup Tier-1 slice 5 registers: same documented exclusion.
  'refundRecords', 'repaymentPlans', 'callbackQueue', 'recoveryQueue',
  // Backup Tier-1 slice 6 registers: same documented exclusion.
  'waadaPromises', 'collectionPromises', 'promiseTracker',
  'depositRegister', 'depositNotes', 'receiptBooks',
  // Backup Tier-1 slice 7 satellite registers: same documented exclusion.
  'depositSlips', 'depositTopUps', 'promiseDeliveryChecks'
];

// ---------------------------------------------------------------------------
// Fixtures. Record shapes are copied from the shipped M5 kitchen-sink in
// tests/delta-merge-sync.test.js (each family's real shape, proven to
// survive the family's own sanitizer onto the backup). Synthetic only.
// ---------------------------------------------------------------------------

const complaintRow = (overrides = {}) => ({
  id: 'CMP-201', customerId: null, customerName: 'M15 Drill Customer', zone: '',
  issueCategory: 'Other', reportedAt: '2026-10-12T09:30', resolvedAt: '',
  downtimeHours: null, downtimeManual: false, status: 'Open', resolutionNote: '',
  resolvedViaTicketId: '', syncReopenGuard: '', createdAt: '2026-10-12T09:30',
  ...overrides
});

const voidRow = (customerId, overrides = {}) => ({
  id: 'void-m15-1', customerId, customerNumber: 1, customerName: 'M15 Drill Customer',
  billMonth: '2026-10', paymentId: 'RCP-M15-501', paymentDate: '2026-10-10', amount: 1000,
  method: 'Cash', shop: '', voidReason: 'M15 drill void', voidedAt: '2026-10-14T09:00',
  promiseRestored: false, restoredPromiseDate: '', createdAt: '2026-10-14T09:00',
  ...overrides
});

// The 18 record families added after SISP-102's build base — verbatim
// shapes from the M5 fixtures in tests/delta-merge-sync.test.js.
const m5FamilySections = () => ({
  converterSides: [{ id: 'WDM-101', side: 'A', kind: 'in', qty: 2, date: '2026-10-05', note: '', createdAt: '2026-10-05T09:00' }],
  linemanPayouts: [{ linemanName: 'Test Lineman', month: '2026-09', baseSalary: 15000, paidDate: '2026-09-30', note: '', createdAt: '2026-09-30T10:00' }],
  deadPorts: [{ boxId: 'BOX-101', port: 3, lockedAt: '2026-10-01T09:00', note: 'Burnt port' }],
  fieldBagMovements: [{ id: 'BAG-101', itemId: 'router', kind: 'in', qty: 1, date: '2026-10-05', ticketId: '', note: '', createdAt: '2026-10-05T09:00' }],
  polesRegistry: [{ poleId: 'POLE-101', label: 'Test pole', zone: '', type: 'wapda', landmark: '', notes: '', inventoryItemId: '', dropCustomerIds: [], splitterBoxIds: [], createdAt: '2026-10-01T09:00' }],
  fiberDrums: [{ label: 'Test drum', initialLength: 1000, startJacketMark: 0, cuts: [], createdAt: '2026-10-01T09:00' }],
  stormInspections: { runs: [{ date: '2026-10-14', startedAt: '2026-10-14T08:00', checks: {} }] },
  supplierKhata: [{ supplierName: 'Test Supplier', itemId: 'router', qty: 2, totalBillPKR: 4000, date: '2026-10-04', note: '', stockMovementId: '', payments: [], createdAt: '2026-10-04T09:00' }],
  commissionRules: [{ kind: 'field', label: 'Test Collector', mode: 'perReceipt', perReceiptFixed: 50, percentageOfCollection: 0 }],
  upsNodes: [{ nodeId: 'UPS-101', name: 'Test UPS', ratedBatteryHours: 4, fedZones: [], history: [], createdAt: '2026-10-01T09:00' }],
  feederCables: [{ cableId: 'FC-101', label: 'Test feeder', coreCount: 12, cores: [], history: [] }],
  creditTransfers: [{ fromCustomerId: 'cust-a', fromCustomerNumber: 1, fromCustomerName: 'Test A', toCustomerId: 'cust-b', toCustomerNumber: 2, toCustomerName: 'Test B', amount: 500, date: '2026-10-05', note: '', status: 'active', consumedFrom: [{ paymentId: 'RCP-501', month: '2026-09', amount: 500 }], appliedTo: [{ month: '2026-10', amount: 500 }], createdAt: '2026-10-05T09:00' }],
  fieldTools: [{ type: 'fusion-splicer', name: 'Test Splicer', serial: '', assignedToLineman: '', condition: 'good', history: [], createdAt: '2026-10-01T09:00' }],
  spliceClosures: [{ closureId: 'JC-01', name: 'Test closure', landmark: '', cores: [], createdAt: '2026-10-01T09:00', updatedAt: '' }],
  badDebts: [{ badDebtId: 'BD-101', customerId: 'cust-x', customerNumber: 7, amount: 1500, bills: [], writeOffDate: '2026-10-01', writeOffReason: 'Test write-off', status: 'written-off', restoredAt: '' }],
  splitterPolish: { 'BOX-101': 'APC' },
  splitterBoxGps: { 'BOX-101': { lat: 33.7, lng: 73.1 } },
  expenseBudgets: { Cable: 5000, Electricity: 20000 }
});

function kitchenSink() {
  let state = createInitialState([]);
  state = addCustomer(state, 'M15 Drill Customer', REF);
  const customerId = state.customers[0].id;
  state = saveBillMonth(state, customerId, { month: '2026-10', dueAmount: 3000, status: 'pending' }, REF);
  state = addPayment(state, customerId, '2026-10', { date: '2026-10-10', amount: '1000', method: 'Cash' }, REF);

  // A real lineage stamp over the fixture state, built with the shipped
  // branch-guard helpers exactly as app.js builds it at export time.
  let seq = 0;
  const guard = createBranchGuard({ idFactory: () => `guard-m15-${++seq}`, now: REF });
  const stamp = createBranchGuardStamp(guard, state, REF);
  const guardAfter = recordBranchGuardExport(guard, stamp, REF);

  const options = {
    shopSettlements: [{ id: 'shop-settle-1', shop: 'Test Shop', amount: 500, date: '2026-10-05', note: '', allocations: [], createdAt: '' }],
    complaints: [complaintRow()],
    tickets: [{ id: 'TKT-101', customerId: 'cust-x', customFault: 'Fiber cut', status: 'Open', createdAt: '2026-10-12T09:00' }],
    roznamchaDays: [{ date: '2026-10-05', outflows: [], closed: false }],
    inventory: [{ id: 'STK-101', itemId: 'router', kind: 'in', qty: 2, date: '2026-10-05', customerName: '', note: '', createdAt: '' }],
    homeBudget: [{ id: 'HB-1', date: '2026-10-05', category: 'Groceries', amount: 1500, notes: '' }],
    loans: [{ id: 'loan-1', person: 'Test Person', phone: '', direction: 'dena', kind: 'loan', amount: 1000, date: '2026-10-01', note: '', createdAt: '' }],
    waTemplates: [{ id: 'billGenerated', roman: 'Test roman template', urdu: 'Test urdu template' }],
    saadVisits: [{ id: 'visit-1', date: '2026-10-03', type: 'splicing', hoursWorked: 2 }],
    saadPayments: [{ id: 'saad-pay-1', date: '2026-10-03', type: 'salary', amount: 5000, note: '', paidFromDrawer: false, createdAt: '' }],
    installRequests: [{ id: 'inst-1', requesterName: 'Test Person', requestDate: '2026-10-02', amountPaid: 0, payMethod: 'cash' }],
    pendingWorks: [{ id: 'work-1', note: 'Fix pole drop wire', source: '', threshold: null, status: 'pending', createdAt: '' }],
    billingGroups: [{ billingGroupId: 'GRP-101', groupTitle: 'Test Group', memberIds: ['cust-x'], createdAt: '' }],
    suspensePayments: [{ suspenseId: 'SUS-101', amount: 2000, wallet: 'Easypaisa', senderName: 'Test Sender', senderMobile: '', tid: 'TID-TEST-1', date: '2026-10-06', claimed: false, claimedCustomerId: '', claimedCustomerName: '', claimedAt: '', claimedMonth: '', createdAt: '' }],
    referralCredits: [{ referralId: 'REF-101', referrerCustomerId: 'cust-a', referredCustomerId: 'cust-b', amount: 500, applications: [] }],
    partnerLedger: [{ id: 'pl-1', partner: 'Nasir', type: 'drawing', amount: 3000, date: '2026-10-07', note: '', createdAt: '' }],
    partnerSettlements: [{ id: 'partner-settle-2026-09', month: '2026-09', revenue: 10000, expenses: 4000, profit: 6000, perPartner: [{ partner: 'Nasir', share: 3000, drawings: 0, capital: 0, netPayout: 3000 }], note: '', status: 'confirmed', confirmedAt: '', reopenedAt: '', createdAt: '' }],
    voidPayments: [voidRow(customerId)],
    monthlyClosingNotes: { '2026-09': { note: 'Test closing note', savedAt: '2026-10-01T10:00' } },
    overheads: { templates: [{ id: 'upstream-bandwidth', defaultAmount: 35000 }], postings: [{ id: 'oh-1', templateId: 'upstream-bandwidth', month: '2026-10', expenseId: '', amount: 35000, date: '2026-10-01', note: '' }] },
    ...m5FamilySections(),
    advanceAllocations: [{ id: 'ADV-M15-1', customer: 'cust-x', customerName: 'M15 Drill Customer', date: '2026-10-05', amountCents: 600000, monthsCovered: ['2026-11', '2026-12'] }],
    partPaymentAllocations: [{ id: 'PP-M15-1', customer: 'cust-x', customerName: 'M15 Drill Customer', date: '2026-10-06', amountCents: 100000, order: [], orderReason: '', lines: [{ targetId: 'bill-2026-10', kind: 'bill', month: '2026-10', dueDate: null, amountCents: 300000, allocatedCents: 100000, remainingCents: 200000 }] }],
    splitReceipts: [{ id: 'SP-M15-1', receiptNumber: 'RCP-M15-900', customer: 'cust-x', customerName: 'M15 Drill Customer', date: '2026-10-07', parts: [{ method: 'Cash', amountCents: 60000 }, { method: 'Easypaisa', amountCents: 40000 }], note: '' }],
    bankCredits: [{ id: 'BC-M15-1', date: '2026-10-08', amountCents: 250000, reference: 'TEST-REF-1', candidates: [], status: 'unmatched' }],
    collectorSettlements: [{ id: 'CS-M15-1', collector: 'collector-x', collectorName: 'Test Collector', period: '2026-09', statementDate: '2026-10-01', collectedCents: 500000, handedOverCents: 480000, pendingCents: 20000, cashInHandCents: 20000, preparedBy: 'Test Owner', signedBy: '', signedDate: '', note: '' }],
    cashReconciliations: [{ id: 'CR-M15-1', month: '2026-09', ledgerCashCents: 500000, countedCents: 200000, depositedCents: 250000, inHandCents: 50000, explanation: '', operator: 'Test Owner', date: '2026-10-01', closeRef: '', snapshotRef: '', status: 'open', lockedDate: null }],
    dailyCashHandovers: [{ id: 'handover-2026-10-05-test', date: '2026-10-05', collectorName: 'Test Collector', expectedCash: 5000, countedCash: 5000, variance: 0, status: 'balanced', handedOverTo: 'Test Owner', notes: '', supervisorSignature: '', handedOverAt: '2026-10-05T18:00:00.000Z', corrections: [] }],
    pettyCash: { advances: [{ id: 'PC-M15-1', holder: 'Test Holder', amountGiven: 2000, dateGiven: '2026-10-03', note: null, status: 'open', returnedAmount: null, closeReason: null, closedDate: null }], spends: [{ id: 'PCS-M15-1', advanceId: 'PC-M15-1', date: '2026-10-04', purpose: 'Test cable', mohalla: null, amount: 500 }] },
    fieldExpenses: [{ id: 'FE-M15-1', visitRef: 'VISIT-M15-1', expense: 'Test fare', amount: 300, date: '2026-10-04', paidBy: 'Test Holder', followups: [] }],
    arrearsWriteoffs: [{ id: 'WO-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', bills: [{ billId: 'bill-2026-08', amountCents: 150000 }], amountCents: 150000, reason: 'Test write-off', approver: 'Test Owner', approvalId: 'APR-M15-1', writeOffDate: '2026-10-02' }],
    easypaisaInbox: [{ status: 'Parsed', parsed: true, template: 'easypaisa_sms', type: 'Received Money from Easypaisa', txnId: 'TXN-M15-1', mergeKey: '', datetime: '2026-10-08T10:00:00+05:00', datetimeIso: '2026-10-08T10:00:00+05:00', date: '2026-10-08', senderName: 'Test Sender', senderNumber: '03000000000', receiverName: 'Test Owner', receiverNumber: '03000000001', amount: 2000, fee: 0, total: 2000, totalMismatch: false, senderAccountMasked: '', direction: 'Received', rawText: 'Test inbox row', reason: '', recorded: false, recordedPaymentId: null, recordedMonth: null, recordedCustomerId: null, importConflict: null }],
    offlinePaymentQueue: [{ id: 'OPQ-M15-1', receiptId: 'RCP-M15-901', action: 'record_payment', type: 'record_payment', summary: 'Offline test payment', customerId: 'cust-x', customerName: 'M15 Drill Customer', customerNumber: '', phone: '', mohalla: '', area: '', billMonth: '2026-10', month: '2026-10', amount: 1500, collectedAmount: 1500, method: 'Cash', collectorName: 'Test Collector', status: 'pending', createdAt: '2026-10-08T09:00:00.000Z', timestamp: '2026-10-08T09:00:00.000Z', date: '2026-10-08', transactionId: '', tid: '', note: '', payload: null }],
    paymentClaims: [{ id: 'CLM-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', dateClaimed: '2026-10-08', amount: 1500, amountCents: 150000, channel: 'easypaisa', reference: 'TID-TEST-9', outcome: 'pending', linkedId: '', followUpNote: '', closed: false, closeReason: '', mohalla: '' }],
    creditEntries: [{ id: 'CE-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', source: 'overpayment', sourcePaymentId: 'pay-m15-1', amountCents: 50000, date: '2026-10-08', note: '' }],
    creditApplications: [{ id: 'CA-M15-1', creditEntryId: 'CE-M15-1', customerId: 'cust-x', billId: 'bill-2026-10', billLabel: '2026-10', amountCents: 20000, date: '2026-10-09', note: '' }],
    loanTracker: [{ id: 'LOAN-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', ticketId: '', connectionId: '', deviceType: 'onu', loanSerial: 'ONU-M15-1', originalSerial: '', dateIssued: '2026-10-05', expectedReturnDate: '2026-10-20', returnDate: '', status: 'out', note: '', mohalla: '' }],
    connectionCreditTransfers: [{ id: 'CCT-M15-1', customer: 'cust-x', fromConnection: 'conn-a', toConnection: 'conn-b', amountCents: 50000, date: '2026-10-06', operator: 'Test Owner', note: '' }],
    offlineSyncQueue: [{ id: 'sync_m15_1', type: 'record_payment', action: 'record_payment', summary: 'Queued drill payment', timestamp: '2026-10-08T09:00:00.000Z', payload: { amount: 1500 }, status: 'pending', retryCount: 0, nextRetryAt: null, lastError: null, retryHistory: [] }],
    easypaisaInboxSettings: { sheetUrl: 'https://example.invalid/sheet', ownerNumber: '03000000001', autoMatchPhone: false },
    refundRecords: [{ id: 'RF-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', sourceKind: 'overpayment', sourceId: 'pay-m15-1', sourceAmountCents: 100000, amountCents: 40000, reason: 'Test refund', method: 'cash', approvalId: '', refundDate: '2026-10-09' }],
    repaymentPlans: [{ id: 'RP-M15-1', customerId: 'cust-x', arrearsBalance: 3000, agreedAt: '2026-10-05', instalments: [{ sequence: 1, dueDate: '2026-11-05', amount: 1500, paidAmount: 0 }, { sequence: 2, dueDate: '2026-12-05', amount: 1500, paidAmount: 0 }], status: 'open', closeReason: '' }],
    callbackQueue: [{ id: 'CB-M15-1', customer: 'M15 Drill Customer', requestedDate: '2026-10-16', requestedTime: '10:30', reason: 'Test callback', status: 'pending' }],
    recoveryQueue: [{ id: 'cust-x|ONU-M15-9', customerId: 'cust-x', customerName: 'M15 Drill Customer', mohalla: '', serial: 'ONU-M15-9', deviceType: 'onu', dateEnded: '2026-10-01', status: 'pending', collectedDate: null, collector: null, reason: null, visitId: null, exitReason: null }],
    waadaPromises: [{ id: 'prom-m15-1', customerId: 'cust-x', customerNumber: 7, customerName: 'M15 Drill Customer', phone: '', area: '', promisedDate: '2026-10-20', promisedAmount: 3000, note: 'M15 drill waada', status: 'pending', createdAt: '2026-10-15T09:00:00.000Z', updatedAt: '2026-10-15T09:00:00.000Z', fulfilledAt: null, fulfilledPaymentId: null }],
    collectionPromises: [{ id: 'CP-M15-1', customer: 'M15 Drill Customer', amountPromised: 3000, promisedDate: '2026-10-20', paidDate: '', amountPaid: null, collector: 'Test Collector' }],
    promiseTracker: [{ id: 'PT-M15-1', customerId: 'cust-x', promise: 'Visit on Friday', dueDate: '2026-10-17', status: 'open', completionDate: '' }],
    depositRegister: [{ id: 'DEP-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', connectionId: '', deviceType: 'onu', serial: 'ONU-M15-1', amountCents: 500000, dateTaken: '2026-10-01', status: 'held', linkedId: '', reason: '', mohalla: '', mohallaKey: null }],
    depositNotes: [{ id: 'DN-M15-1', depositId: 'DEP-M15-1', customerId: 'cust-x', customerName: 'M15 Drill Customer', kind: 'interest', period: '2026-10', basis: 'M15 drill interest', amountCents: 5000, noteDate: '2026-10-10', supersededBy: '', supersededDate: '' }],
    receiptBooks: [{ id: 'RB-M15-1', bookId: 'BOOK-M15-1', issuedTo: 'Test Collector', dateIssued: '2026-10-02', dateReturned: '', conditionOnReturn: '' }],
    depositSlips: [{ id: 'DS-M15-1', date: '2026-10-11', month: '2026-10', amountCents: 150000, slipNumber: 'SLIP-M15-1', collector: 'Test Collector', coveredDates: ['2026-10-09', '2026-10-10'], bank: 'Test Bank', reuseExplanation: '' }],
    depositTopUps: [{ id: 'TU-M15-1', depositRef: 'DEP-M15-1', customer: 'M15 Drill Customer', amountAddedCents: 100000, date: '2026-10-03', reason: 'Package change', source: 'cash' }],
    promiseDeliveryChecks: [{ id: 'PDC-M15-1', promiseRef: 'PT-M15-1', customer: 'M15 Drill Customer', promiseDate: '2026-10-17', promised: 'Visit on Friday', delivered: 'Visited on Friday', deliveredDate: '2026-10-17', outcome: 'met', note: 'M15 drill check', followups: [] }],
    digitalPaymentsSettings: { ownerRaastId: 'TEST-RAAST-1' },
    receiptFooter: { footerText: 'Test footer' },
    partnerSettings: { includeInstallationCapexInSplit: true },
    charityReserve: { charityReservePct: 5 },
    emergencyRunbook: { upstreamNoc: { label: 'Test NOC', phone: '0300-0000000' } },
    upstreamProviders: { providers: [{ id: 'prov-m15', name: 'Nayatel', active: true, bills: [{ id: 'pb-m15-1', date: '2026-10-01', amount: 12345, billMonth: '2026-10', method: '', note: 'M15 drill bill', seeded: false, mirrored: false }], pendingBill: { month: '2026-11', amount: 12345, issuedDate: '2026-11-01' } }] },
    branchGuard: stamp
  };
  const backupText = createJsonBackup(state, REF, options);
  return { state, customerId, guardAfter, backupText };
}

// The value the restore hands back for a backup settings key: every
// record family returns under its own name; digitalPayments returns as
// digitalPaymentsSettings; the branchGuard stamp returns classified
// under preview.branchGuard.stamp (it is never merged as data).
function restoredSection(preview, key) {
  if (key === 'digitalPayments') return preview.digitalPaymentsSettings;
  if (key === 'branchGuard') return preview.branchGuard?.stamp;
  return preview[key];
}

// The restore-side default fills: restore runs every record through
// the shipped sanitizers, which fill fields the write paths never set
// with their explicit defaults. Probe-verified for this drill's state
// (a leaf-by-leaf diff of original vs restored): exactly FIVE fills
// and nothing else — customer lastContactedAt/lastContactChannel ->
// null and signalReadings -> [] (the SISP-200-documented fills), and
// bill kistLines -> [] / kistTotal -> 0 for a bill carrying no kist
// plan. Absent and explicit-default are the same record, so exactly
// those fields are dropped on BOTH sides when they hold a default
// value; everything else must match exactly.
const normalizeRestoreDefaults = (s) => {
  const copy = clone(s);
  for (const c of copy.customers ?? []) {
    if (c.lastContactedAt == null) delete c.lastContactedAt;
    if (c.lastContactChannel == null) delete c.lastContactChannel;
    if (Array.isArray(c.signalReadings) && c.signalReadings.length === 0) delete c.signalReadings;
    for (const b of c.bills ?? []) {
      if (Array.isArray(b.kistLines) && b.kistLines.length === 0) delete b.kistLines;
      if (b.kistTotal === 0) delete b.kistTotal;
    }
  }
  return copy;
};

const sectionIsNonEmpty = (value) => (Array.isArray(value)
  ? value.length > 0
  : (value && typeof value === 'object' ? Object.keys(value).length > 0 : Boolean(value)));

test('M15: the kitchen-sink backup emits exactly the 77 sections, enumerated from the document itself', () => {
  const { backupText } = kitchenSink();
  const document = JSON.parse(backupText);
  const emitted = Object.keys(document.settings ?? {}).sort();
  assert.equal(emitted.length, 77, 'the backup carries exactly 77 settings sections');
  assert.deepEqual(emitted, [
    'advanceAllocations', 'arrearsWriteoffs', 'badDebts', 'bankCredits', 'billingGroups',
    'branchGuard', 'callbackQueue', 'cashReconciliations', 'charityReserve',
    'collectionPromises', 'collectorSettlements',
    'commissionRules', 'complaints', 'connectionCreditTransfers', 'converterSides', 'creditApplications',
    'creditEntries', 'creditTransfers', 'dailyCashHandovers', 'deadPorts', 'depositNotes', 'depositRegister', 'depositSlips', 'depositTopUps',
    'digitalPayments', 'easypaisaInbox', 'easypaisaInboxSettings', 'emergencyRunbook', 'expenseBudgets',
    'feederCables', 'fiberDrums', 'fieldBagMovements', 'fieldExpenses',
    'fieldTools', 'homeBudget', 'installRequests', 'inventory',
    'linemanPayouts', 'loanTracker', 'loans', 'monthlyClosingNotes', 'offlinePaymentQueue', 'offlineSyncQueue',
    'overheads', 'partPaymentAllocations', 'partnerLedger', 'partnerSettings',
    'partnerSettlements', 'paymentClaims', 'pendingWorks', 'pettyCash', 'polesRegistry', 'promiseDeliveryChecks', 'promiseTracker',
    'receiptBooks', 'receiptFooter', 'recoveryQueue', 'referralCredits', 'refundRecords', 'repaymentPlans',
    'roznamchaDays', 'saadPayments',
    'saadVisits', 'shopSettlements', 'spliceClosures', 'splitReceipts',
    'splitterBoxGps', 'splitterPolish', 'stormInspections', 'supplierKhata',
    'suspensePayments', 'tickets', 'upsNodes', 'upstreamProviders',
    'voidPayments', 'waTemplates', 'waadaPromises'
  ], 'the emission surface is the known 77 (38 families + 7 single-object + 32 Tier-1 safe-merge sections)');
  // Every emitted section is either a registered record family or one
  // of the six documented single-object sections — no third category.
  const registered = DELTA_MERGE_FAMILIES.map((family) => family.key);
  assert.equal(registered.length, 38, 'the delta registry holds 38 record families');
  for (const key of emitted) {
    assert.ok(registered.includes(key) || SINGLE_OBJECT_SECTIONS.includes(key),
      `emitted section ${key} is registered or a documented single-object section`);
    assert.ok(sectionIsNonEmpty(document.settings[key]), `emitted section ${key} is non-empty (fixture actually travelled)`);
  }
  for (const key of registered) {
    assert.ok(emitted.includes(key), `registered family ${key} is present in the kitchen-sink backup`);
  }
});

test('M15: full round-trip — all 77 sections restore deep-identical onto a fresh device', () => {
  const { backupText, guardAfter } = kitchenSink();
  const document = JSON.parse(backupText);
  const emitted = document.settings ?? {};
  // Serialize -> parse is the file journey; the restore consumes the
  // text itself, exactly as the app's file-input restore does.
  const preview = previewJsonBackupMerge(createInitialState(), backupText, { currentBranchGuard: guardAfter });
  assert.equal(preview.checksumStatus, 'verified', 'the drill backup passes its own checksum gate');
  assert.deepEqual(preview.conflicts, [], 'a fresh-device restore of a complete backup has no conflicts');
  assert.equal(preview.canApply, true, 'the fresh-device restore is applicable');
  assert.equal(preview.branchGuard.status, 'adopt', 'the fresh device adopts the backup lineage');
  assert.equal(preview.branchGuard.blocked, false);

  const keys = Object.keys(emitted).sort();
  assert.equal(keys.length, 77, 'the drill asserts all 77 sections individually');
  for (const key of keys) {
    const restored = restoredSection(preview, key);
    assert.ok(restored !== null && restored !== undefined,
      `section ${key}: the restore adopted a value (not silently dropped)`);
    assert.ok(sectionIsNonEmpty(restored), `section ${key}: restored value is non-empty (not defaulted)`);
    assert.deepEqual(restored, emitted[key], `section ${key}: restored deep-equals the backup section`);
  }

  // Distinctive markers survive the whole journey (a section restored
  // to a plausible-but-wrong default would fail these).
  assert.equal(preview.complaints[0].id, 'CMP-201');
  assert.equal(preview.upsNodes[0].nodeId, 'UPS-101');
  assert.equal(preview.feederCables[0].cableId, 'FC-101');
  assert.equal(preview.badDebts[0].badDebtId, 'BD-101');
  assert.equal(preview.referralCredits[0].referralId, 'REF-101');
  assert.equal(preview.suspensePayments[0].suspenseId, 'SUS-101');
  assert.equal(preview.advanceAllocations[0].id, 'ADV-M15-1');
  assert.equal(preview.partPaymentAllocations[0].id, 'PP-M15-1');
  assert.equal(preview.splitReceipts[0].receiptNumber, 'RCP-M15-900');
  assert.equal(preview.bankCredits[0].id, 'BC-M15-1');
  assert.equal(preview.collectorSettlements[0].id, 'CS-M15-1');
  assert.equal(preview.cashReconciliations[0].id, 'CR-M15-1');
  assert.equal(preview.dailyCashHandovers[0].id, 'handover-2026-10-05-test');
  assert.equal(preview.pettyCash.advances[0].id, 'PC-M15-1');
  assert.equal(preview.pettyCash.spends[0].id, 'PCS-M15-1');
  assert.equal(preview.fieldExpenses[0].id, 'FE-M15-1');
  assert.equal(preview.arrearsWriteoffs[0].id, 'WO-M15-1');
  assert.equal(preview.easypaisaInbox[0].txnId, 'TXN-M15-1');
  assert.equal(preview.offlinePaymentQueue[0].id, 'OPQ-M15-1');
  assert.equal(preview.paymentClaims[0].id, 'CLM-M15-1');
  assert.equal(preview.creditEntries[0].id, 'CE-M15-1');
  assert.equal(preview.creditApplications[0].id, 'CA-M15-1');
  assert.equal(preview.billingGroups[0].billingGroupId, 'GRP-101');
  assert.equal(preview.digitalPaymentsSettings.ownerRaastId, 'TEST-RAAST-1');
  assert.equal(preview.receiptFooter.footerText, 'Test footer');
  assert.equal(preview.charityReserve.charityReservePct, 5);
  assert.equal(preview.partnerSettings.includeInstallationCapexInSplit, true);
  assert.equal(preview.upstreamProviders.providers[0].id, 'prov-m15');
  assert.equal(preview.upstreamProviders.providers[0].bills[0].id, 'pb-m15-1');
  assert.equal(preview.waadaPromises[0].id, 'prom-m15-1');
  assert.equal(preview.collectionPromises[0].id, 'CP-M15-1');
  assert.equal(preview.promiseTracker[0].id, 'PT-M15-1');
  assert.equal(preview.depositRegister[0].serial, 'ONU-M15-1');
  assert.equal(preview.depositNotes[0].id, 'DN-M15-1');
  assert.equal(preview.receiptBooks[0].bookId, 'BOOK-M15-1');
  assert.equal(preview.depositSlips[0].slipNumber, 'SLIP-M15-1');
  assert.equal(preview.depositTopUps[0].id, 'TU-M15-1');
  assert.equal(preview.promiseDeliveryChecks[0].outcome, 'met');
  assert.equal(preview.branchGuard.stamp.lineageId, emitted.branchGuard.lineageId);
});

test('M15: the ledger state itself round-trips — restored state deep-equals the original', () => {
  const { state, backupText, guardAfter } = kitchenSink();
  const preview = previewJsonBackupMerge(createInitialState(), backupText, { currentBranchGuard: guardAfter });
  assert.equal(preview.counts.addedCustomers, 1, 'the one fixture customer is restored as an addition');
  assert.equal(preview.counts.addedBills, 1, 'the one fixture bill is restored');
  assert.equal(preview.counts.addedPayments, 1, 'the one fixture payment is restored');
  assert.deepEqual(
    normalizeRestoreDefaults(preview.state),
    normalizeRestoreDefaults(state),
    'restored ledger state deep-equals the original (restore default fills aside)'
  );
});

test('M15: the restored device re-exports an identical backup (the journey is stable)', () => {
  const { backupText, guardAfter } = kitchenSink();
  const first = JSON.parse(backupText);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, { currentBranchGuard: guardAfter });
  // Rebuild the export options from the restored sections, the same
  // mapping backupExtras() applies in app.js, and export again from
  // the restored state.
  const options = {};
  for (const key of Object.keys(first.settings ?? {})) {
    if (key === 'digitalPayments') options.digitalPaymentsSettings = preview.digitalPaymentsSettings;
    else if (key === 'branchGuard') options.branchGuard = preview.branchGuard.stamp;
    else options[key] = preview[key];
  }
  const secondText = createJsonBackup(preview.state, REF, options);
  const second = JSON.parse(secondText);
  assert.deepEqual(Object.keys(second.settings ?? {}).sort(), Object.keys(first.settings ?? {}).sort(),
    'the re-export carries the same 77 sections');
  assert.deepEqual(second.settings, first.settings,
    'every section is byte-stable across export -> restore -> export');
  assert.deepEqual(
    normalizeRestoreDefaults(second.state),
    normalizeRestoreDefaults(first.state),
    'the ledger state is stable across export -> restore -> export'
  );
  const secondPreview = previewJsonBackupMerge(createInitialState(), secondText, { currentBranchGuard: guardAfter });
  assert.equal(secondPreview.checksumStatus, 'verified');
  assert.deepEqual(secondPreview.conflicts, [], 'the re-exported backup also restores conflict-free');
});
