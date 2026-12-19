// Installation JS batch 2 (slot-install-js2): data-save, fee/date
// guards, status transitions and duplicate-submit hardening across the
// Installation-serving JS modules disjoint from install-tracker.js:
// pending-installations, connection-register, installation-cost,
// installation-dashboard and installation-completion-gate.
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPendingInstallationQueue,
  buildPendingInstallationRow,
  findPromisedInstallDate,
  isActivationCompleted,
  pendingInstallationCsv,
  pendingInstallationHtml,
  pendingInstallationSummaryText,
  removePromisedInstallDate,
  upsertPromisedInstallDate
} from '../pending-installations.js';
import {
  buildConnectionRegister,
  buildPortRegister,
  connectionRegisterCsv,
  connectionRegisterHtml,
  findPortClash,
  normalizeConnectionRecord,
  normalizeOnuHistory
} from '../connection-register.js';
import {
  buildLifetimeInstallationSummary,
  buildMonthlyInstallationSummary,
  buildTotalInstallationSummary,
  calculateInstallationCost,
  installationJoinMonth
} from '../installation-cost.js';
import {
  installationFeeCsv,
  installationFeeGroups,
  installationFeeMonthlyHtml,
  installationFeeRows,
  installationFeeTotals
} from '../installation-dashboard.js';
import {
  buildGateReviewRecord,
  buildInstallationGate,
  renderInstallGateRows,
  setupInstallGateDialog
} from '../installation-completion-gate.js';

const check = (gate, key) => gate.checks.find((entry) => entry.key === key);

test('1: pending queue keeps numeric id/name/mohalla and numeric promised id', () => {
  const row = buildPendingInstallationRow(
    { customerId: 123, customerName: 456, mohalla: 7, checklist: { steps: [] } },
    '2026-12-18',
  );
  assert.equal(row.customerId, '123');
  assert.equal(row.customerName, '456');
  assert.equal(row.mohalla, '7');
  const list = upsertPromisedInstallDate([], 123, '2026-12-20');
  assert.deepEqual(list, [{ customerId: '123', promisedInstallDate: '2026-12-20' }]);
  assert.equal(findPromisedInstallDate(list, 123), '2026-12-20');
});

test('2: null/non-object checklist steps never crash the queue', () => {
  const entry = {
    customerId: 'C1',
    checklist: { steps: [null, 'x', { stepId: 'activation', completed: true }] },
  };
  assert.equal(isActivationCompleted(entry), true);
  assert.equal(buildPendingInstallationQueue([entry], { today: '2026-12-18' }).length, 0);
});

test('3: duplicate queue entries collapse; an activated copy removes the customer', () => {
  const base = { customerId: 'C1', customerName: 'Fake One', checklist: { steps: [] } };
  assert.equal(
    buildPendingInstallationQueue([base, { ...base }], { today: '2026-12-18' }).length,
    1,
  );
  const activated = {
    ...base,
    checklist: { steps: [{ stepId: 'activation', completed: true }] },
  };
  assert.equal(
    buildPendingInstallationQueue([base, activated], { today: '2026-12-18' }).length,
    0,
  );
});

test('4: queue row steps/progress are clamped to sane counts', () => {
  const row = buildPendingInstallationRow(
    { customerId: 'C1', checklist: { steps: [], done: 99, total: 2, progressPercent: 450 } },
    '2026-12-18',
  );
  assert.equal(row.stepsDone, 2);
  assert.equal(row.stepsTotal, 2);
  assert.equal(row.progressPercent, 100);
});

test('5: pending summary/html/csv survive null rows, NaN waits and formula names', () => {
  assert.equal(pendingInstallationSummaryText([{ customerName: 'A' }]), '1 pending installation');
  assert.match(pendingInstallationHtml([null]), /No pending installations/);
  const csv = pendingInstallationCsv([{
    customerId: '=2+2', customerName: '@SUM(A1)', mohalla: 'x\ry',
    enquiryDate: null, daysWaiting: undefined, currentStepLabel: null,
    promisedInstallDate: null, promisedOverdue: false,
  }]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes("'@SUM(A1)"));
  assert.ok(csv.includes('"x\ry"'));
  assert.ok(!csv.includes('undefined'));
});

test('6: promised-date blank id changes nothing; upsert heals duplicates', () => {
  const list = [
    { customerId: '', promisedInstallDate: '2026-12-20' },
    { customerId: 'C1', promisedInstallDate: '2026-12-20' },
    { customerId: 'C1', promisedInstallDate: '2026-12-21' },
  ];
  assert.deepEqual(upsertPromisedInstallDate(list, '', '2026-12-22'), list);
  assert.deepEqual(removePromisedInstallDate(list, ''), list);
  const healed = upsertPromisedInstallDate(list, 'C2', '2026-12-22');
  assert.equal(healed.filter((row) => row.customerId === 'C1').length, 1);
  assert.equal(findPromisedInstallDate(healed, 'C1'), '2026-12-21');
});

test('7: connection register keeps numeric id/olt/port/splitter/serial', () => {
  const record = normalizeConnectionRecord(
    { customerId: 123, oltId: 1, ponPort: 3, splitter: 2, onuSerial: 999001 },
  );
  assert.deepEqual(
    [record.customerId, record.oltId, record.ponPort, record.splitter, record.onuSerial],
    ['123', '1', '3', '2', '999001'],
  );
});

test('8: OLT id compares case-insensitively for clash, grouping and totals', () => {
  const clash = findPortClash(
    [{ customerId: 'C1', oltId: 'OLT-1', ponPort: '3' }],
    { customerId: 'C2', oltId: 'olt-1', ponPort: '3' },
  );
  assert.equal(clash?.customerId, 'C1');
  const register = buildPortRegister(
    [
      { customerId: 'C1', oltId: 'olt-1', ponPort: '1' },
      { customerId: 'C2', oltId: 'OLT-1', ponPort: '2' },
    ],
    { 'Olt-1': 4 },
  );
  assert.equal(register.olts.length, 1);
  assert.deepEqual(register.olts[0].freePorts, ['3', '4']);
});

test('9: out-of-range port or absurd total makes free ports unknown, never invented', () => {
  const out = buildPortRegister(
    [{ customerId: 'C1', oltId: 'OLT-1', ponPort: '99' }],
    { 'OLT-1': 4 },
  );
  assert.equal(out.olts[0].freePorts, null);
  const zero = buildPortRegister(
    [{ customerId: 'C1', oltId: 'OLT-1', ponPort: '0' }],
    { 'OLT-1': 4 },
  );
  assert.equal(zero.olts[0].freePorts, null);
  const absurd = buildPortRegister([], { 'OLT-1': 100000000 });
  assert.equal(absurd.olts.length, 0);
});

test('10: ONU history dedupes exact swaps; numeric active ids match', () => {
  assert.equal(normalizeOnuHistory([
    { serial: 'AAA', replacedAt: '2026-01-01' },
    { serial: 'aaa', replacedAt: '2026-01-01' },
  ]).length, 1);
  const register = buildConnectionRegister(
    [{ customerId: '123', ponPort: '1' }],
    new Set([123]),
  );
  assert.equal(register.records.length, 1);
  assert.equal(register.excluded.length, 0);
});

test('11: connection csv neutralises formulas; malformed register html falls back', () => {
  const csv = connectionRegisterCsv([
    { customerId: 'C1', customerName: '=HYPERLINK("x")', ponPort: '1' },
  ]);
  assert.ok(csv.includes("'=HYPERLINK"));
  const html = connectionRegisterHtml({ olts: 'bad', clashes: null }, [
    { customerId: 'C1', customerName: 'Fake One', oltId: 'OLT-1', ponPort: '1' },
  ]);
  assert.match(html, /Fake One/);
});

test('12: cost money/meters accept only real decimals; null options and overflow are honest', () => {
  const invented = calculateInstallationCost({
    connectionFee: true, routerPrice: ' ', mediaConverterCost: [500],
    linemanInstallFee: '0x10', fiberMeters: true, fiberPerMeterRate: [10],
  });
  assert.equal(invented.connectionFee, null);
  assert.equal(invented.routerPrice, null);
  assert.equal(invented.mediaConverterCost, null);
  assert.equal(invented.linemanInstallFee, null);
  assert.equal(invented.fiberMeters, null);
  assert.equal(invented.status, 'not-recorded');
  assert.equal(calculateInstallationCost({ connectionFee: '8000' }, null).net, 8000);
  const overflow = calculateInstallationCost({
    connectionFee: 0, fiberMeters: 1e308, fiberPerMeterRate: 1e308,
  });
  assert.equal(overflow.fiberCost, null);
  assert.equal(overflow.fiberCostUnknown, true);
  assert.equal(overflow.totalIsPartial, true);
  assert.ok(Number.isFinite(overflow.totalCost));
});

test('13: join month needs a real calendar date, else the next source wins', () => {
  assert.equal(installationJoinMonth({ addedOn: '2026-02-99' }), null);
  assert.equal(
    installationJoinMonth({ addedOn: '2026-02-99', connectionDate: '2026-03-05' }),
    '2026-03',
  );
});

test('14: archived is strictly boolean; duplicate ids count once in summaries', () => {
  const rows = [
    { id: 'C1', connectionFee: 500, addedOn: '2026-12-01' },
    { id: 'C1', connectionFee: 500, addedOn: '2026-12-01' },
    { id: 'C2', connectionFee: 700, archived: 'false', addedOn: '2026-12-02' },
    { id: 'C3', connectionFee: 900, archived: true, addedOn: '2026-12-03' },
  ];
  const total = buildTotalInstallationSummary(rows);
  assert.equal(total.totalCustomers, 2);
  assert.equal(total.connectionFees, 1200);
  const lifetime = buildLifetimeInstallationSummary(rows);
  assert.equal(lifetime.connectionFees, 1200);
  const monthly = buildMonthlyInstallationSummary(rows, '2026-12');
  assert.equal(monthly.installCount, 3);
  assert.equal(monthly.connectionFees, 2100);
});

test('15: dashboard fee is strict; bad-fee rows cannot poison totals or pie groups', () => {
  const rows = installationFeeRows([
    { id: 'C1', name: 'Fake One', connectionFee: true },
    { id: 'C2', name: 'Fake Two', connectionFee: ' ' },
    { id: 'C3', name: 'Fake Three', connectionFee: '8000' },
  ]);
  assert.deepEqual(rows.map((row) => row.fee), [8000, null, null]);
  const totals = installationFeeTotals([
    { name: 'A', fee: 'abc' }, { name: 'B', fee: -500 }, { name: 'C', fee: '1000' },
  ]);
  assert.deepEqual(totals, { totalCustomers: 3, withFee: 1, withoutFee: 2, totalFees: 1000 });
  assert.deepEqual(installationFeeGroups([{ name: 'A', fee: 'abc' }, { name: 'B', fee: -5 }]), []);
});

test('16: dashboard dedupes customers, monthly html guards, csv formula guard', () => {
  const rows = installationFeeRows([
    { id: 'C1', name: 'Fake One', connectionFee: 100 },
    { id: 'C1', name: 'Fake One', connectionFee: 100 },
  ]);
  assert.equal(installationFeeTotals(rows).totalFees, 100);
  assert.equal(installationFeeMonthlyHtml({
    rows: [{ label: '', count: -2.5, totalFees: -100 }],
    undatedCount: 3,
    undatedNote: '',
  }), '');
  const monthly = installationFeeMonthlyHtml({
    rows: [{ label: 'Dec 2026', count: 2.9, totalFees: '16000' }],
    undatedCount: 1,
    undatedNote: '',
  });
  assert.match(monthly, /2 customers/);
  assert.ok(!monthly.includes('<p></p>'));
  assert.ok(installationFeeCsv([{ id: 'C1', name: '+2+2', fee: 100 }]).includes("'+2+2"));
});

test('17: gate drop-cable evidence needs the exact installation id, not a prefix', () => {
  const gate = buildInstallationGate({ name: 'Fake One' }, {
    installRequest: { id: 'IR-1' },
    movements: [{
      itemId: 'fiber-2core', kind: 'out', qty: 50,
      note: 'Installation IR-10 — 2-Core Fiber Cable',
    }],
  });
  assert.equal(check(gate, 'dropCable').status, 'fail');
  const exact = buildInstallationGate({ name: 'Fake One' }, {
    installRequest: { id: 'IR-1' },
    movements: [{
      itemId: 'fiber-2core', kind: 'out', qty: 50,
      note: 'Installation IR-1 — 2-Core Fiber Cable',
    }],
  });
  assert.equal(check(exact, 'dropCable').status, 'pass');
});

test('18: gate fee/qty/typed-meters guards reject booleans and blank strings', () => {
  assert.equal(check(buildInstallationGate({ connectionFee: ' ' }), 'feeKist').status, 'fail');
  assert.equal(
    check(buildInstallationGate({}, { pendingConnectionFee: true }), 'feeKist').status,
    'fail',
  );
  assert.equal(
    check(buildInstallationGate({}, {
      pendingDeductions: [{ itemId: 'fiber-2core', qty: true }],
    }), 'dropCable').status,
    'fail',
  );
  assert.equal(
    check(buildInstallationGate({ fiberMeters: true }), 'dropCable').status,
    'fail',
  );
  assert.equal(
    check(buildInstallationGate({ connectionFee: 0 }), 'feeKist').status,
    'pass',
  );
});

test('19: gate review/render survive null checks, dedupe keys, repair bad timestamps', () => {
  const record = buildGateReviewRecord({
    checks: [null, { key: 'signal', status: 'fail' }, { key: 'signal', status: 'fail' }],
  }, 'not-a-date');
  assert.deepEqual(record.failedChecks, ['signal']);
  assert.ok(!Number.isNaN(Date.parse(record.at)));
  assert.equal(renderInstallGateRows({ checks: [null, { status: 'bogus' }] }), '');
});

test('20: gate dialog duplicate review joins one promise; show during review is a no-op', async () => {
  const elements = new Map();
  const makeEl = () => ({
    textContent: '', innerHTML: '', hidden: false,
    listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
  });
  const dialog = {
    open: false,
    showModalCalls: 0,
    listeners: {},
    querySelector(sel) {
      if (!elements.has(sel)) elements.set(sel, makeEl());
      return elements.get(sel);
    },
    addEventListener(name, fn) { this.listeners[name] = fn; },
    showModal() {
      if (this.open) throw new Error('already open');
      this.open = true;
      this.showModalCalls += 1;
    },
    close() { this.open = false; },
  };
  globalThis.document = { getElementById: () => dialog };
  try {
    const controller = setupInstallGateDialog({});
    const gate = buildInstallationGate({});
    const first = controller.review(gate, { customerLabel: 'Fake One' });
    const second = controller.review(gate, { customerLabel: 'Fake One' });
    assert.equal(first, second);
    controller.show(gate, { customerLabel: 'Fake One' });
    assert.equal(dialog.showModalCalls, 1);
    elements.get('#installGateProceedBtn').listeners.click();
    const settled = await first;
    assert.equal(settled.proceed, true);
    assert.ok(settled.gateReview.failedChecks.length > 0);
  } finally {
    delete globalThis.document;
  }
});
