// Batch28 Due List (Chief, 2026-12-30) — Code Researcher ki
// 4 asal khamiyan, pattern-fake data only, asal customer
// data kabhi nahi:
// 1) Package Reminder rakam kam: dueAmount ab wohi
//    recoveryReminderBreakdown total parhta hai jo Bill
//    Reminder parhta hai (charges/installation samait),
//    rounding khatam, paisa exact — card 6,500.50, purana
//    bill+manual raasta 3,000 kehta tha.
// 2) Archived/free flag string shaklein: shared
//    isArchivedCustomer + flagTrue qaida (true/1/'true'/
//    '1'/'yes') Due, Dashboard bridge aur boost guard par
//    ek — 'false' zinda, 'true'/1/'yes' free Due se bahar.
// 3) Upcoming boost fee due-now mein thi: start 2027-01-10
//    fee 700 ab alag named hissa start tareekh ke saath,
//    due-now/Collect seam/QC payable se bahar; start
//    aaj/past wala due-now mein rehta hai.
// 4) Future card + waada floor + badge: Jan 1,500 + Feb
//    2,000 har mahina alag satar (jama 3,500), waada floor
//    sirf due-now hisay par, future/installation-only
//    badge mahina/hisa naam se, "Not recorded" nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { buildSmartDuesRecovery, recoveryHealthTag } = await import('../owner-insights.js');
const { isArchivedCustomer } = await import('../core.js');
const {
  recoveryChargesByCustomer, recoveryCardBreakdown, recoveryCollectSeam,
  recoveryReminderBreakdown, recoveryDueBadgeText, recoveryDraftDetails,
  recoveryCardWordMatches, recoveryQueryWithoutCardWords,
} = await import('../owner-ui.js');
const {
  addSpeedBoost, addonChargesPending, pendingAddonChargeLines,
  pendingAddonChargeTotals, planAddonChargeSettlement,
  upcomingAddonChargeLines, upcomingAddonChargesPending,
} = await import('../speed-addon.js');
const { createTicket, resolveTicket } = await import('../complaint-tickets.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);
const dueRow = (customer, charges = new Map()) =>
  rowsOf(buildSmartDuesRecovery({ customers: [customer] }, REF, null, charges))
    .find((r) => r.customerId === customer.id) ?? null;

let n = 0;
const bill = (month, dueAmount, payments = []) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  dueDate: `${month}-05`,
});
const boost = (startDate, addonFeePKR = 700, boostId = 'BST-101') => ({
  boostId, boostMbps: 15, durationDays: 10, addonFeePKR,
  startDate, expiryDate: startDate, chargePaid: false,
  chargePaidAt: '', chargePaymentId: '',
});
const cust = (id, bills = [], extra = {}) => ({
  id, customerNumber: 102, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills, manualBaqaya: [], speedBoosts: [], ...extra,
});

// ---------- 1) Package Reminder rakam ----------
test('B28 Due1: card/Bill/Package ek kul 6,500.50 — charges+installation samait, paisa exact', () => {
  const customer = cust('pkg-total', [bill('2026-12', 2000.25)], {
    manualBaqaya: [{ id: 'MBQ-28', amount: 999.75, date: '2026-11-10', note: 'Pattern fake' }],
    speedBoosts: [boost('2026-12-20', 500)],
    connectionFee: 5000, connectionFeeCollected: 2499.50,
  });
  const created = createTicket({
    customerId: 'pkg-total', customerName: 'Pattern pkg-total',
    faultPreset: 'Fiber Cut / Splice Loss', technician: 'Pattern Tech',
  }, []);
  const tickets = resolveTicket([created], created.id, {
    materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }],
    billingType: 'billed', referenceDate: new Date('2026-12-15T12:00:00+05:00'),
  });
  const state = { customers: [customer] };
  const row = rowsOf(buildSmartDuesRecovery(
    state, REF, null, recoveryChargesByCustomer(state, tickets, REF)))[0];
  // 2000.25 bill + 999.75 manual + 500 ticket + 500 boost
  // + 2500.50 installation = 6500.50 exact. Purana Package
  // raasta bill+manual round karke 3,000 kehta tha.
  assert.equal(row.outstanding, 6500.50, 'Due card kul');
  const breakdown = recoveryReminderBreakdown(state, 'pkg-total', tickets, REF);
  assert.equal(breakdown.total, 6500.50, 'Bill/Package reminder total wohi kul');
  assert.equal(breakdown.ticketCharges, 500);
  assert.equal(breakdown.boostCharges, 500);
  assert.equal(breakdown.installationPending, 2500.50);
  assert.equal(recoveryCardBreakdown(row).partsCents, 650050, 'named hisay jama kul');
});

test('B28 Due1: app.js dueAmount wohi recovery total, rounding/bill-only raasta ghayab (source pin)', () => {
  const app = read('app.js');
  const segment = app.slice(app.indexOf('setupPackageReminder({'));
  const dueAmount = segment.slice(0, segment.indexOf('onToast'));
  assert.ok(dueAmount.includes(
    'recoveryReminderBreakdown(ledger, customer.id, loadTickets(), new Date()).total'),
  'Package dueAmount = Bill Reminder wala total');
  assert.ok(!dueAmount.includes('Math.round'), 'rounding khatam');
  assert.ok(!dueAmount.includes('totalOutstandingFigures'),
    'bill+manual-only purana raasta ghayab');
});

// ---------- 2) Archived/free flag shaklein ----------
test('B28 Due2: archived false-shaklein zinda, true-shaklein Due se bahar — Dashboard bridge jaisa', () => {
  for (const archived of [false, 'false', 'no', '0', 0, '']) {
    const row = dueRow(cust(`arch-live-${String(archived)}`,
      [bill('2026-12', 2000)], { archived }));
    assert.ok(row, `archived=${JSON.stringify(archived)} Due mein hai`);
    assert.equal(row.archived, false);
    assert.equal(isArchivedCustomer({ archived }), false, 'bridge bhi zinda kehta hai');
  }
  for (const archived of [true, 1, 'true', '1', 'yes', ' YES ']) {
    const row = dueRow(cust(`arch-gone-${String(archived)}`,
      [bill('2026-12', 2000)], { archived }));
    assert.equal(row, null, `archived=${JSON.stringify(archived)} Due se bahar`);
    assert.equal(isArchivedCustomer({ archived }), true, 'bridge bhi archived kehta hai');
  }
});

test('B28 Due2: free true-shaklein Due mein nahi, false-shaklein aati hain', () => {
  for (const isFreeConnection of [true, 1, 'true', '1', 'yes']) {
    assert.equal(
      dueRow(cust(`free-${String(isFreeConnection)}`,
        [bill('2026-12', 2000)], { isFreeConnection })),
      null, `free=${JSON.stringify(isFreeConnection)} Due se bahar`);
  }
  for (const isFreeConnection of [false, 'false', '0', 0]) {
    assert.ok(
      dueRow(cust(`notfree-${String(isFreeConnection)}`,
        [bill('2026-12', 2000)], { isFreeConnection })),
      `free=${JSON.stringify(isFreeConnection)} asal customer hai`);
  }
});

test('B28 Due2: boost guard bhi wohi flag qaida — false zinda, yes free/archived rukta hai', () => {
  const fields = { boostMbps: 15, durationDays: 10, addonFeePKR: 500, startDate: '2026-12-30' };
  const live = cust('guard-live', [], { archived: 'false', isFreeConnection: 'false' });
  assert.equal(
    addSpeedBoost({ customers: [live] }, 'guard-live', fields, REF).boost.addonFeePKR, 500);
  const free = cust('guard-free', [], { isFreeConnection: 'yes' });
  assert.throws(
    () => addSpeedBoost({ customers: [free] }, 'guard-free', fields, REF),
    /FREE connections are never billed/);
  const archived = cust('guard-arch', [], { archived: 'yes' });
  assert.throws(
    () => addSpeedBoost({ customers: [archived] }, 'guard-arch', fields, REF),
    /Archived customers/);
  const insights = read('owner-insights.js');
  assert.ok(insights.includes('isArchivedCustomer(customer)||flagTrue(customer.isFreeConnection)'),
    'scorer shared qaida parhta hai');
  assert.ok(!insights.includes('customer.isFreeConnection===true'),
    'sakht ===true ghayab');
});

// ---------- 3) Upcoming boost due-now se bahar ----------
test('B28 Due3: upcoming-only 700 — kul mein named, charges/current/due-now 0, Collect seam 0', () => {
  const customer = cust('upcoming-only', [], {
    speedBoosts: [boost('2027-01-10', 700)],
  });
  const state = { customers: [customer] };
  const charges = recoveryChargesByCustomer(state, [], REF);
  assert.equal(charges.get('upcoming-only')?.upcomingBoostCents, 70000,
    'upcoming-only map mein hai');
  assert.equal(charges.get('upcoming-only')?.boostCents, 0, 'due-now boost 0');
  const result = buildSmartDuesRecovery(state, REF, null, charges);
  const row = rowsOf(result)[0];
  assert.ok(row, 'row list mein hai');
  assert.equal(row.outstanding, 700, 'kul mein upcoming samait');
  assert.equal(row.chargesCents, 0, 'charges due-now 0');
  assert.equal(row.currentMonthCents, 0, 'current bucket mein nahi');
  assert.equal(row.arrearsCents, 0);
  assert.equal(row.upcomingBoostCents, 70000);
  assert.deepEqual(row.upcomingBoosts.map((b) => [b.startDate, b.amountCents]),
    [['2027-01-10', 70000]], 'start tareekh ke saath named');
  assert.equal(row.collectDueNowCents, 0);
  const seam = recoveryCollectSeam(row);
  assert.equal(seam.dueNowCents, 0, 'Collect dueNow 70,000 paisay nahi');
  assert.equal(seam.suggestedCents, 0);
  assert.equal(seam.payableCents, 0);
  assert.equal(seam.upcomingBoostCents, 70000, 'seam mein alag named');
  assert.equal(seam.upcomingBoostStartDate, '2027-01-10');
  const breakdown = recoveryCardBreakdown(row);
  assert.deepEqual(breakdown.parts, [{ kind: 'upcomingBoost', cents: 70000 }]);
  assert.equal(breakdown.partsCents, breakdown.totalCents, 'jama = kul');
  assert.equal(breakdown.dueNowCents, 0);
  assert.equal(row.healthTag.tag, 'Upcoming Boost');
  assert.ok(row.reasons.some((r) => r.includes('Upcoming boost') && r.includes('2027-01-10')),
    row.reasons.join('|'));
  assert.equal(result.totalUpcomingBoostCents, 70000);
  assert.equal(result.totalDueNowCents, 0, 'summary due-now mein upcoming nahi');
  const draft = recoveryDraftDetails(row, null, REF);
  assert.equal(draft.upcomingBoost, 700);
  assert.equal(draft.breakdown.upcomingBoostStartDate, '2027-01-10');
  const reminder = recoveryReminderBreakdown(state, 'upcoming-only', [], REF);
  assert.equal(reminder.total, 700, 'reminder kul card jaisa');
  assert.equal(reminder.upcomingBoost, 700);
  assert.deepEqual(recoveryQueryWithoutCardWords('boost').conditions, ['boost']);
  assert.equal(recoveryCardWordMatches(row, 'boost'), true,
    'boost lafz upcoming card ko dhoondta hai');
  assert.equal(recoveryCardWordMatches(row, 'charges'), false,
    'charges pill/token due-now hi hai');
});

test('B28 Due3: Dec bill 2,000 + upcoming 700 — kul 2,700, due-now sirf 2,000', () => {
  const customer = cust('bill-upcoming', [bill('2026-12', 2000)], {
    speedBoosts: [boost('2027-01-10', 700)],
  });
  const state = { customers: [customer] };
  const row = rowsOf(buildSmartDuesRecovery(
    state, REF, null, recoveryChargesByCustomer(state, [], REF)))[0];
  assert.equal(row.outstanding, 2700);
  assert.equal(row.currentMonthCents, 200000, 'current bucket sirf Dec bill');
  assert.equal(row.chargesCents, 0);
  assert.equal(recoveryCollectSeam(row).dueNowCents, 200000);
  const breakdown = recoveryCardBreakdown(row);
  assert.deepEqual(breakdown.parts, [
    { kind: 'dueBill', cents: 200000 },
    { kind: 'upcomingBoost', cents: 70000 },
  ]);
  assert.equal(breakdown.partsCents, 270000, 'jama = kul');
});

test('B28 Due3: start aaj/past due-now hai, aanay wala QC payable/settlement se bahar', () => {
  const customer = cust('boost-dates', [], {
    speedBoosts: [
      boost('2026-11-15', 300, 'BST-101'),
      boost('2026-12-30', 400, 'BST-102'),
      boost('2027-01-10', 700, 'BST-103'),
    ],
  });
  const totals = pendingAddonChargeTotals(customer, '2026-12', REF);
  assert.equal(totals.boostCents, 70000, 'due-now 300+400');
  assert.equal(totals.arrearsCents, 30000, 'Nov start arrears');
  assert.equal(totals.currentCents, 40000, 'aaj start current');
  assert.equal(totals.oldestChargeDate, '2026-11-15', 'upcoming oldest nahi');
  assert.equal(totals.upcomingBoostCents, 70000);
  assert.deepEqual(totals.upcomingBoosts.map((b) => b.startDate), ['2027-01-10']);
  assert.deepEqual(pendingAddonChargeLines(customer, REF).map((l) => l.amount), [300, 400],
    'QC payable lines mein upcoming nahi');
  assert.equal(addonChargesPending(customer, REF), 700);
  assert.deepEqual(upcomingAddonChargeLines(customer, REF).map((l) => l.amount), [700]);
  assert.equal(upcomingAddonChargesPending(customer, REF), 700);
  assert.equal(planAddonChargeSettlement(customer, 99999900, REF).totalCents, 70000,
    'settlement upcoming ko nahi chhoota');
  // Tasdeeq: QC payable charges map nahi, pendingAddonChargeLines
  // parhta hai — wohi lines ab due-now hain, is liye QC payable
  // bhi wohi qaida rakhta hai. Picker pool map totals parhta hai,
  // us ka boostCents bhi due-now hai.
  const qc = read('nav-quick-collect.js');
  assert.match(qc, /pendingAddonChargeLines\(customer/, 'QC payable lines parhta hai');
  assert.match(qc, /pendingAddonChargeTotals\(customer/, 'picker pool totals parhta hai');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes("due_breakdown_upcoming_boost"), 'card satar key');
  assert.ok(ui.includes('collectHidden'), 'upcoming-only Collect chhupa');
});

// ---------- 4) Future satrein + waada floor + badge ----------
test('B28 Due4: Jan 1,500 + Feb 2,000 alag satrein, jama 3,500, badge Jan naam se', () => {
  const customer = cust('future-two', [
    bill('2027-01', 1500), bill('2027-02', 2000),
  ]);
  const row = dueRow(customer);
  assert.equal(row.outstanding, 3500);
  assert.deepEqual(row.futureBills.map((b) => [b.month, b.balanceCents]),
    [['2027-01', 150000], ['2027-02', 200000]]);
  const breakdown = recoveryCardBreakdown(row);
  assert.deepEqual(breakdown.parts, [
    { kind: 'nextMonth', cents: 150000 },
    { kind: 'nextMonth', cents: 200000 },
  ], 'ek satar pehle mahinay ke naam kul nahi');
  assert.deepEqual(breakdown.futureParts.map((p) => [p.month, p.cents]),
    [['2027-01', 150000], ['2027-02', 200000]]);
  assert.equal(breakdown.partsCents, 350000, 'jama future kul');
  assert.equal(breakdown.totalCents, 350000);
  assert.ok(row.reasons.some((r) => r.includes('1,500') && r.includes('2027-01')),
    row.reasons.join('|'));
  assert.ok(row.reasons.some((r) => r.includes('2,000') && r.includes('2027-02')),
    row.reasons.join('|'));
  assert.ok(!row.reasons.some((r) => r.includes('3,500') && r.includes('2027-01')),
    'Jan ke naam 3,500 nahi');
  assert.equal(recoveryDueBadgeText(row, '2026-12'), 'Jan 2027 bill');
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('breakdown.futureParts[futurePartIndex++]'),
    'render har satar apnay mahinay se');
});

test('B28 Due4: waada floor sirf due-now hisay par — future/upcoming-only High nahi', () => {
  const futureOnly = dueRow(cust('waada-future', [bill('2027-01', 1500)], {
    promiseDate: '2026-12-20',
  }));
  assert.equal(futureOnly.waadaOverdue, true, 'waada sach hai');
  assert.equal(futureOnly.highPriorityFloor, false, 'floor nahi');
  assert.ok(futureOnly.priorityScore < 75, `score ${futureOnly.priorityScore} High nahi`);
  assert.notEqual(futureOnly.group, 'High Priority');
  assert.ok(!futureOnly.highPrioritySignals.some((s) => s.includes('Waada')));

  const upcomingCustomer = cust('waada-upcoming', [], {
    promiseDate: '2026-12-20', speedBoosts: [boost('2027-01-10', 700)],
  });
  const upcomingState = { customers: [upcomingCustomer] };
  const upcomingOnly = rowsOf(buildSmartDuesRecovery(upcomingState, REF, null,
    recoveryChargesByCustomer(upcomingState, [], REF)))[0];
  assert.equal(upcomingOnly.highPriorityFloor, false);
  assert.ok(upcomingOnly.priorityScore < 75);

  const dueNow = dueRow(cust('waada-due', [bill('2026-12', 2000)], {
    promiseDate: '2026-12-20',
  }));
  assert.equal(dueNow.highPriorityFloor, true, 'due-now par floor barqarar');
  assert.equal(dueNow.priorityScore, 75);
  assert.equal(dueNow.group, 'High Priority');

  const installOnly = dueRow(cust('waada-install', [], {
    promiseDate: '2026-12-20', connectionFee: 3000, connectionFeeCollected: 0,
  }));
  assert.equal(installOnly.highPriorityFloor, true,
    'installation baqaya due-now hisa hai');
  assert.equal(installOnly.priorityScore, 75);
});

test('B28 Due4: installation/upcoming-only badge hisa naam se, Not recorded nahi', () => {
  const installOnly = dueRow(cust('badge-install', [], {
    connectionFee: 3000, connectionFeeCollected: 1000,
  }));
  assert.equal(installOnly.outstanding, 2000);
  assert.equal(recoveryDueBadgeText(installOnly, '2026-12'), 'Installation baqaya');
  assert.equal(installOnly.healthTag.tag, 'Installation Baqaya');

  const upcomingCustomer = cust('badge-upcoming', [], {
    speedBoosts: [boost('2027-01-10', 700)],
  });
  const state = { customers: [upcomingCustomer] };
  const upcomingOnly = rowsOf(buildSmartDuesRecovery(
    state, REF, null, recoveryChargesByCustomer(state, [], REF)))[0];
  const badge = recoveryDueBadgeText(upcomingOnly, '2026-12');
  assert.match(badge, /Boost starts/, badge);
  assert.match(badge, /10 Jan 2027|Jan 10, 2027|10\/01\/2027/, badge);
  assert.notEqual(badge, 'Not recorded');

  assert.equal(recoveryHealthTag({
    openBillCount: 0, upcomingBoostCents: 70000, manualBaqayaCents: 0,
  }).tag, 'Upcoming Boost');
  const ui = read('owner-ui.js');
  for (const key of [
    'due_badge_next_month', 'due_badge_installation',
    'due_badge_upcoming_boost', 'due_health_upcoming_boost',
    'due_reason_upcoming_boost', 'due_showing_upcoming_boost',
    'due_summary_upcoming_boost_all',
  ]) assert.ok(ui.includes(key) || read('owner-insights.js').includes(key), key);
});
