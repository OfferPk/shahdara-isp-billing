import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  calculateTopDefaulters,
  buildDefaulterWhatsAppMessage,
  renderTopDefaultersSvg,
  generateTopDefaultersCsv,
  generateTopDefaultersPrintHtml,
  generateTopDefaultersBriefing,
  dueManualAddOptions,
  diffCalendarDays
} from '../dashboard-top-defaulters.js';

// Slot A Dues List residual batch (2026-12-19). The 16-fix prep batch
// already merged 2026-12-18 (89d77d72, dues-waada-filter-batch); these
// are the genuinely-alive residuals verified against live main, all in
// dashboard-top-defaulters.js. Pattern-fake data only.
const dash = readFileSync(new URL('../dashboard-top-defaulters.js', import.meta.url), 'utf8');
const ref = new Date('2026-12-19T10:00:00+05:00');
const cust = (i, extra = {}) => ({
  id: 'dummy-' + i, customerNumber: 9000 + i, name: 'Dummy Customer ' + i,
  phone: '0300000000' + i, area: 'Dummy Area', mohalla: 'Dummy Mohalla',
  bills: [{ month: '2026-11', dueAmount: 1500, dueDate: '2026-11-05', payments: [] }],
  ...extra
});

test('limit All (0) is preserved by the UI filter reader', () => {
  assert.ok(!dash.includes('Number(limitSelect.value) || 20'));
  const state = { customers: Array.from({ length: 25 }, (_, i) => cust(i + 1)) };
  assert.equal(calculateTopDefaulters(state, { referenceDate: ref, limit: 0 }).accounts.length, 25);
});

test('search folds Urdu digits and phone separators (list + manual-add)', () => {
  const state = { customers: [cust(1, { phone: '0300-1234567' })] };
  assert.equal(calculateTopDefaulters(state, { referenceDate: ref, search: '۹۰۰۱' }).accounts.length, 1);
  assert.equal(calculateTopDefaulters(state, { referenceDate: ref, search: '03001234567' }).accounts.length, 1);
  assert.equal(dueManualAddOptions(state, '۹۰۰۱').length, 1);
  assert.equal(dueManualAddOptions(state, '03001234567').length, 1);
});

test('damaged records never crash or print undefined/NaN', () => {
  assert.equal(diffCalendarDays('2026-12-19', 'undefined-05'), 0);
  const state = { customers: [cust(1, { name: 12345, phone: 300123, bills: [{ dueAmount: 1500, payments: [] }, { month: '2026-11', dueAmount: 1500, payments: [] }] })] };
  const r = calculateTopDefaulters(state, { referenceDate: ref, search: '123' });
  assert.equal(r.accounts.length, 1);
  assert.ok(!JSON.stringify(r.accounts[0].unpaidMonths).includes('undefined'));
  assert.doesNotThrow(() => generateTopDefaultersCsv({ accounts: [{ rank: 1 }] }));
  assert.doesNotThrow(() => generateTopDefaultersPrintHtml({ defaulterData: { accounts: [{ rank: 1 }], metrics: {} }, format: 'a4' }));
  assert.doesNotThrow(() => generateTopDefaultersPrintHtml({ defaulterData: { accounts: [], metrics: {} }, format: 'thermal' }));
  assert.doesNotThrow(() => generateTopDefaultersBriefing({ accounts: [{ rank: 1 }], metrics: {} }));
  const chart = renderTopDefaultersSvg({ accounts: [{ rank: 1, id: 'd1', name: 'Long Dummy Name', area: 'A', unpaidMonthsCount: 1, totalOutstanding: NaN, riskCategory: 'high' }], metrics: {} });
  assert.ok(!chart.includes('NaN'));
  assert.ok(chart.includes('title="#1 Long Dummy Name"'));
});

test('CSV neutralizes spreadsheet formulas and quotes CR', () => {
  const evil = { accounts: [{ rank: 1, customerNumber: 9001, name: '=2+5+cmd', phone: '+923000000000', area: '@SUM(A1)', mohalla: '-evil', package: 'P', serviceStatus: 'active', totalOutstanding: 1500, unpaidMonthsCount: 1, unpaidMonths: [{ month: '2026-11' }], oldestDueDate: '2026-11-05', oldestOverdueDays: 44, lastPaymentDate: null, lastPaymentAmount: null, lastPaymentMethod: null, riskCategory: 'moderate' }] };
  const csv = generateTopDefaultersCsv(evil);
  assert.ok(!csv.includes(',=2+5') && !csv.includes(',@SUM') && !csv.includes(',-evil'));
  assert.ok(generateTopDefaultersCsv({ accounts: [{ ...evil.accounts[0], name: 'A\rB' }] }).includes('"A\rB"'));
});

test('print A4 escapes month and last-payment fields', () => {
  const html = generateTopDefaultersPrintHtml({
    defaulterData: {
      accounts: [{ rank: 1, customerNumber: 9001, name: 'D', area: 'A', phone: '0', unpaidMonths: [{ month: '<script>x</script>' }], oldestOverdueDays: 1, lastPaymentDate: '<b>d</b>', lastPaymentAmount: '<i>5</i>', totalOutstanding: 100, riskCategory: 'high' }],
      metrics: { topDefaultersDues: 100, totalReceivablesDues: 100, topConcentrationPercent: 1, criticalDefaultersCount: 0 }
    }, format: 'a4'
  });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(!html.includes('<b>d</b>') && !html.includes('<i>5</i>'));
});

test('WhatsApp draft carries no placeholder payment number, en-PK amounts', () => {
  const wa = buildDefaulterWhatsAppMessage({
    customer: { name: 'Dummy', customerNumber: 9001 },
    defaulterRow: { name: 'Dummy', customerNumber: 9001, area: 'A', package: 'P', totalOutstanding: 1234567, unpaidMonths: [{ month: '2026-11' }], unpaidMonthsCount: 1, oldestOverdueDays: 44, lastPaymentDate: '2026-10-01', lastPaymentAmount: 1234567 }
  });
  assert.ok(!wa.includes('0300-1234567'));
  assert.ok(wa.includes('PKR 1,234,567 on'));
});

test('UI residuals pinned: Escape, titles, collect clip, menus, guards', () => {
  // Search + menu Escape must not close the dialog.
  assert.equal(dash.split('e.preventDefault?.();').length - 1, 2);
  // Area select title follows a rebuild/fallback.
  assert.ok(dash.includes("areaSelect.title = selOpt ? (selOpt.title || selOpt.textContent) : 'All Areas / Mohallas';"));
  // Urdu 360 Collect clip: no emoji in the button, aria-label present.
  assert.ok(!dash.includes("💵 ${escapeHtml(t('recovery_collect'))}"));
  assert.ok(dash.includes('defaulter-collect-btn" data-cust-id="${escapeHtml(acc.id)}" aria-label='));
  // Risk badge joins the title/dir family.
  assert.ok(dash.includes('badge badge-critical" dir="auto" title='));
  // Outside tap closes menus; cancel returns focus.
  assert.ok(dash.includes('closeCardMenus();\n      const addAmountBtn'));
  assert.ok(dash.includes("querySelector('.defaulter-block-btn')?.focus?.();"));
  // MikroTik copy honesty + manual-add silent/stale guards + prelock open guard.
  assert.ok(dash.includes('Generate the MikroTik script first, then copy.'));
  assert.ok(dash.includes("if (!document.execCommand('copy')) throw"));
  assert.ok(dash.includes('manualDate.value < formatDateYmd(new Date())'));
  assert.ok(dash.includes('if (dialog.open) return;'));
  // Manual-add option full title; card last-payment en-PK.
  assert.ok(dash.includes('<option value="${escapeHtml(o.id)}" title="#${escapeHtml(o.customerNumber)}'));
  assert.ok(dash.includes('amount: pkrText(acc.lastPaymentAmount)'));
});
