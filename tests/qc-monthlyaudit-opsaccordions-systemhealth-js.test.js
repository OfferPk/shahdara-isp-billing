/**
 * qc-monthlyaudit-opsaccordions-systemhealth-js.test.js — QC JS batch
 * (next45): monthly audit summary hygiene (year-0000, placeholder
 * action/operator, action/operator variants, bad timestamps, CSV
 * formula, forged summary, Urdu digits), ops accordion wiring
 * (double setup, throwing lookups, orphan caption, createElement
 * failure, pre-expanded sections) and system health integrity
 * (impossible stamps, splitter/shop folds, strict numbers, bill-month
 * canonicalisation, port parsing, placeholder orphan ids).
 * Pattern-fake only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as audit from '../monthly-audit-summary.js';
import * as ops from '../ops-accordions.js';
import * as health from '../system-health-center.js';
let pass = 0, total = 0;

const check = (name, ok) => { total++; if (ok) pass++; assert.ok(ok, name); };
test('qc monthly audit + ops accordions + system health guards (20 fixes)', () => {
const E = (date, action, by) => ({ date, action, by });

// A1 year 0000 refused
check('A1 year0000 day/month refused', audit.validMonthlyAuditSummaryDay('0000-01-15') === false
  && audit.validMonthlyAuditSummaryMonth('0000-01') === false
  && audit.monthlyAuditSummary([E('0000-01-15', 'payment_recorded', 'Saad')], '0000-01') === null);
// A2 placeholder/invisible action+operator
{
  const s = audit.monthlyAuditSummary([
    E('2026-11-02', 'undefined', 'Saad'), E('2026-11-02', 'null', 'Saad'),
    E('2026-11-02', '​', 'Saad'), E('2026-11-03', 'payment_recorded', 'undefined'),
  ], '2026-11');
  check('A2 placeholder action dropped, placeholder operator Not recorded',
    s.total === 1 && s.byOperator['Not recorded'] === 1 && !('undefined' in s.byOperator));
}
// A3 known action case/space variant folds
{
  const s = audit.monthlyAuditSummary([
    E('2026-11-02', ' Payment_Recorded ', 'Saad'), E('2026-11-02', 'PAYMENT_RECORDED', 'Saad'),
    E('2026-11-02', 'payment-recorded', 'Saad'),
  ], '2026-11');
  check('A3 action variants one bucket labelled', s.total === 3 && s.byAction.payment_recorded === 3
    && Object.keys(s.byAction).length === 1);
}
// A4 operator case/space variants one operator
{
  const s = audit.monthlyAuditSummary([
    E('2026-11-02', 'payment_recorded', 'Aqib'), E('2026-11-02', 'payment_recorded', 'aqib '),
    E('2026-11-02', 'payment_recorded', 'AQIB'), E('2026-11-02', 'payment_recorded', 'Saad  Ali'),
    E('2026-11-02', 'payment_recorded', 'Saad Ali'),
  ], '2026-11');
  check('A4 operator variants merged', Object.keys(s.byOperator).length === 2
    && Object.values(s.byOperator).sort().join() === '2,3');
}
// A5 timestamp garbage suffix / impossible time refused
{
  const s = audit.monthlyAuditSummary([
    { timestamp: '2026-11-05garbage', action: 'payment_recorded', by: 'Saad' },
    { timestamp: '2026-11-05T99:99:99', action: 'payment_recorded', by: 'Saad' },
    { timestamp: '2026-11-05T10:00:00', action: 'payment_recorded', by: 'Saad' },
  ], '2026-11');
  check('A5 bad timestamp refused, good counts', s.total === 1);
}
// A6 CSV formula + CR guard
{
  const s = { month: '2026-11', total: 2, byAction: { payment_recorded: 2 }, byOperator: { '=cmd': 1, 'a\rb': 1 } };
  const csv = audit.monthlyAuditSummaryCsv(s);
  check('A6 csv formula neutralised + CR quoted', csv.includes("'=cmd") && csv.includes('"a\rb"') && !/(^|,)=cmd/m.test(csv));
}
// A7 forged summary render refused, no crash
{
  let ok = true;
  try {
    const bad = { month: '2026-11', total: 3, byAction: { payment_recorded: -1 }, byOperator: { Saad: 'x' } };
    ok = !audit.monthlyAuditSummaryText(bad).includes('-1')
      && !audit.monthlyAuditSummaryHtml(bad).includes('NaN')
      && audit.monthlyAuditSummaryCsv(bad) === 'month,section,name,count';
    const missing = { month: '2026-11', total: 2 };
    ok = ok && typeof audit.monthlyAuditSummaryText(missing) === 'string'
      && typeof audit.monthlyAuditSummaryHtml(missing) === 'string';
  } catch { ok = false; }
  check('A7 forged summary never renders bad counts / crashes', ok);
}
// A8 Urdu-digit date/month fold
{
  const s = audit.monthlyAuditSummary([E('۲۰۲۶-۱۱-۰۵', 'payment_recorded', 'Saad')], '۲۰۲۶-۱۱');
  check('A8 Urdu digit date+month fold', s !== null && s.total === 1 && s.month === '2026-11');
}

// ---- ops accordions fake DOM ----
function mockEl(id) {
  const classes = new Set();
  return {
    id, children: [], dataset: {}, _attrs: {}, _listeners: {}, className: '', textContent: '', type: '',
    classList: { add: n => classes.add(n), contains: n => classes.has(n) },
    setAttribute(n, v) { this._attrs[n] = String(v); },
    getAttribute(n) { return n in this._attrs ? this._attrs[n] : null; },
    addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); },
    click() { (this._listeners.click || []).forEach(fn => fn()); },
    append(c) { this.children.push(c); c.parentNode = this; },
    closest() { return null; },
    querySelector() { return null; },
  };
}
function mockSection(headingId, opts = {}) {
  const section = mockEl('sec-' + headingId);
  const tableHeading = mockEl('th');
  const actionArea = mockEl('aa');
  tableHeading.querySelector = (sel) => (sel.includes('div') ? actionArea : null);
  section.querySelector = (sel) => {
    if (sel === '.table-heading') return tableHeading;
    if (sel.includes('chart-caption')) return opts.caption || null;
    return null;
  };
  const heading = mockEl(headingId);
  heading.closest = () => section;
  return { section, heading, tableHeading, actionArea };
}
function mockRoot(map, opts = {}) {
  return {
    getElementById(id) { if (opts.throwOn === id) throw new Error('boom'); return map[id] || null; },
    createElement(tag) { if (opts.noCreate) throw new Error('no create'); return mockEl(tag); },
  };
}
// O1 double setup wires once
{
  const { section, heading, actionArea } = mockSection('splitHeading');
  const root = mockRoot({ splitHeading: heading, splitSummary: mockEl('splitSummary') });
  ops.setupOpsAccordions(root);
  const second = ops.setupOpsAccordions(root);
  const toggles = actionArea.children.filter(c => String(c.className).includes('ops-accordion-toggle'));
  check('O1 double setup one toggle', toggles.length === 1 && second.sections.length === 1);
}
// O2 throwing getElementById isolated per section
{
  const a = mockSection('visitHeading');
  const root = mockRoot({ visitHeading: a.heading, visitSummary: mockEl('visitSummary') }, { throwOn: 'splitHeading' });
  let wired = null, threw = false;
  try { wired = ops.setupOpsAccordions(root); } catch { threw = true; }
  check('O2 one throwing lookup does not kill rest', !threw && wired.sections.length === 1);
}
// O3 caption without parentNode guarded
{
  const caption = mockEl('cap'); caption.parentNode = null; caption.closest = () => null;
  const a = mockSection('splitHeading', { caption });
  const root = mockRoot({ splitHeading: a.heading, splitSummary: mockEl('splitSummary') });
  let wired = null, threw = false;
  try { wired = ops.setupOpsAccordions(root); } catch { threw = true; }
  check('O3 orphan caption guarded, section still wired', !threw && wired.sections.length === 1);
}
// O4 createElement missing/throwing guarded
{
  const a = mockSection('splitHeading');
  const root = mockRoot({ splitHeading: a.heading, splitSummary: mockEl('splitSummary') }, { noCreate: true });
  let threw = false;
  try { ops.setupOpsAccordions(root); } catch { threw = true; }
  check('O4 createElement failure never throws setup', !threw);
}
// O5 pre-expanded section preserved
{
  const a = mockSection('splitHeading');
  a.section.setAttribute('data-collapsed', 'false');
  const root = mockRoot({ splitHeading: a.heading, splitSummary: mockEl('splitSummary') });
  const wired = ops.setupOpsAccordions(root);
  check('O5 pre-expanded stays expanded + aria true',
    a.section.getAttribute('data-collapsed') === 'false'
    && wired.sections[0].toggle.getAttribute('aria-expanded') === 'true');
}

// ---- system health ----
// S1 impossible/placeholder timestamp refused
check('S1 impossible stamp refused, real kept',
  health.storeRecordedTimestamp({ updatedAt: '2026-02-30T10:00:00Z' }) === null
  && health.storeRecordedTimestamp({ updatedAt: '1' }) === null
  && health.storeRecordedTimestamp({ updatedAt: '2026-11-05T10:00:00Z' }) === '2026-11-05T10:00:00Z');
// S2 splitter boxes placeholder/case fold
{
  const state = { customers: [
    { splitterBoxId: 'DB-01' }, { splitterBoxId: 'db-01 ' }, { splitterBoxId: 'undefined' },
    { splitterBoxId: '​' }, { splitterBoxId: 'DB-02' },
  ] };
  check('S2 splitter box fold + placeholder refused', health.countSplitterBoxes(state) === 2);
}
// S3 shop breakdown via report: placeholder/case fold
{
  const storage = { getItem: (k) => k === 'sisp_shop_settlements_v1' ? JSON.stringify([
    { shop: 'Test Shop' }, { shop: 'test shop ' }, { shop: 'undefined' }, { shop: '​' },
  ]) : null };
  const report = health.buildSystemHealthReport({ state: { customers: [] }, storage });
  const row = report.rows.find(r => r.id === 'shop-settlements');
  check('S3 shop breakdown one folded shop', row.breakdown.length === 1 && row.breakdown[0].count === 2);
}
// S4 duplicate customer number string/Urdu fold
{
  const state = { customers: [
    { id: 'a', customerNumber: 7, bills: [] }, { id: 'b', customerNumber: '7', bills: [] },
    { id: 'c', customerNumber: '٨', bills: [] }, { id: 'd', customerNumber: 8, bills: [] },
    { id: 'e', customerNumber: true, bills: [] }, { id: 'f', customerNumber: 1, bills: [] },
  ], inventoryItems: [], inventoryMovements: [] };
  const r = health.runMasterIntegrityCheck({ state, storage: null });
  const f = r.findings.find(x => x.code === 'duplicate_customer_number');
  check('S4 dup number string+Urdu fold, bool not 1', !!f && f.count === 2);
}
// S5 duplicate bill month canonical + impossible refused
{
  const state = { customers: [
    { id: 'a', customerNumber: 1, bills: [{ month: '2026-11' }, { month: '2026-11 ' }] },
    { id: 'b', customerNumber: 2, bills: [{ month: '2026-13' }, { month: '2026-13' }] },
    { id: 'c', customerNumber: 3, bills: [{ month: '۲۰۲۶-۱۱' }, { month: '2026-11' }] },
  ], inventoryItems: [], inventoryMovements: [] };
  const r = health.runMasterIntegrityCheck({ state, storage: null });
  const f = r.findings.find(x => x.code === 'duplicate_bill_month');
  check('S5 dup bill month fold, impossible not dup', !!f && f.count === 2);
}
// S6 splitter port strict parse
{
  const state = { customers: [
    { id: 'a', customerNumber: 1, bills: [], splitterBoxId: 'DB-01', splitterPort: true },
    { id: 'b', customerNumber: 2, bills: [], splitterBoxId: 'DB-01', splitterPort: 1 },
    { id: 'c', customerNumber: 3, bills: [], splitterBoxId: 'db-01', splitterPort: '١' },
    { id: 'd', customerNumber: 4, bills: [], splitterBoxId: 'DB-01', splitterPort: '0x1' },
  ], inventoryItems: [], inventoryMovements: [] };
  const r = health.runMasterIntegrityCheck({ state, storage: null });
  const f = r.findings.find(x => x.code === 'splitter_port_conflict');
  check('S6 port strict: bool/hex refused, Urdu+case conflict once', !!f && f.count === 1);
}
// S7 orphan placeholder ids never match
{
  const state = { customers: [{ id: 'undefined', customerNumber: 1, bills: [] }],
    inventoryItems: [{ id: 'undefined' }], inventoryMovements: [{ itemId: 'undefined' }, { itemId: 'null' }] };
  const storage = { getItem: (k) => k === 'sisp_billing_groups_v1' ? JSON.stringify([{ memberIds: ['undefined', 'ghost-1', 'ghost-1'] }]) : null };
  const r = health.runMasterIntegrityCheck({ state, storage });
  const orphanItem = r.findings.find(x => x.code === 'orphan_inventory_movement');
  const orphanGroup = r.findings.find(x => x.code === 'orphan_group_member');
  check('S7 placeholder ids orphan, dup member once',
    !!orphanItem && orphanItem.count === 2 && !!orphanGroup && orphanGroup.count === 2);
}

assert.equal(pass, 20); assert.equal(total, 20);
});
