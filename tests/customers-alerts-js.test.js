import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidAlertDate,
  alertWaadaOverdueDays,
  normalizeAlertThresholds,
  buildAlertsInbox,
  alertsInboxSummaryText,
  alertsInboxHtml,
} from '../alerts-inbox.js';

// Customers alerts-inbox JS batch: duplicate/archived/Urdu-digit guards.
// Pattern-fake data only.
const TODAY = '2026-11-03';
const inbox = (overrides = {}) => buildAlertsInbox({
  today: TODAY, waadaItems: [], suspenseItems: [], outstandingItems: [], ...overrides,
});
const waada = (overrides = {}) => ({
  customerId: 'c1', customerName: 'Fake Ayesha', promiseDate: '2026-10-27', amount: 9000, ...overrides,
});
const suspense = (overrides = {}) => ({ suspenseId: 'S-1', amount: 4000, ageDays: 40, ...overrides });
const outstanding = (overrides = {}) => ({
  customerId: 'c1', customerName: 'Fake Ayesha', amount: 15000, ...overrides,
});

test('1 duplicate waada rows collapse to the most overdue alert', () => {
  const view = inbox({ waadaItems: [waada(), waada({ promiseDate: '2026-10-19', amount: 5000 }), waada()] });
  assert.equal(view.alerts.length, 1);
  assert.equal(view.alerts[0].metricValue, 15);
  assert.equal(view.summary.total, 1);
});

test('2 duplicate outstanding rows collapse to the largest balance', () => {
  const view = inbox({ outstandingItems: [outstanding(), outstanding({ amount: 25000 }), outstanding()] });
  assert.equal(view.alerts.length, 1);
  assert.equal(view.alerts[0].metricValue, 25000);
});

test('3 duplicate suspense rows collapse to the oldest item', () => {
  const view = inbox({ suspenseItems: [suspense(), suspense({ ageDays: 100, amount: 1000 }), suspense()] });
  assert.equal(view.alerts.length, 1);
  assert.equal(view.alerts[0].metricValue, 100);
});

test('4 numeric customer/suspense ids keep their identity, never shared unknown', () => {
  const view = inbox({
    waadaItems: [waada({ customerId: 123 }), waada({ customerId: 456, customerName: 'Fake Bilal' })],
    suspenseItems: [suspense({ suspenseId: 77 })],
  });
  assert.deepEqual(view.alerts.map((a) => a.id).sort(), ['suspense:77', 'waada:123', 'waada:456']);
});

test('5 id padding/case/invisible variants are one alert and clear together', () => {
  const view = inbox({
    waadaItems: [waada({ customerId: ' C1\u200b ' }), waada({ customerId: 'c1' })],
    clearedIds: [' WAADA:C1 '],
  });
  assert.equal(view.alerts.length, 0);
  assert.equal(view.cleared.length, 1);
  assert.equal(view.cleared[0].id, 'waada:c1');
});

test('6 blank-id customers stay distinct and clear separately', () => {
  const items = [
    outstanding({ customerId: '', customerName: 'Fake Ayesha' }),
    outstanding({ customerId: null, customerName: 'Fake Bilal', amount: 16000 }),
  ];
  const view = inbox({ outstandingItems: items });
  assert.equal(view.alerts.length, 2);
  assert.notEqual(view.alerts[0].id, view.alerts[1].id);
  const ayeshaId = view.alerts.find((a) => a.title.includes('Ayesha')).id;
  const one = inbox({ outstandingItems: items, clearedIds: [ayeshaId] });
  assert.equal(one.alerts.length, 1);
  assert.match(one.alerts[0].title, /Bilal/);
});

test('7 Urdu-digit promise date alerts with a normalised detail date', () => {
  assert.equal(isValidAlertDate('۲۰۲۶-۱۰-۲۷'), true);
  const view = inbox({ waadaItems: [waada({ promiseDate: '۲۰۲۶-۱۰-۲۷' })] });
  assert.equal(view.alerts.length, 1);
  assert.match(view.alerts[0].detail, /2026-10-27/);
});

test('8 Urdu-digit today keeps the whole inbox valid', () => {
  const view = inbox({ today: '۲۰۲۶-۱۱-۰۳', waadaItems: [waada()] });
  assert.equal(view.valid, true);
  assert.equal(view.today, TODAY);
  assert.equal(view.alerts.length, 1);
});

test('9 datetime-shaped promise/today read by date part, impossible values rejected', () => {
  assert.equal(alertWaadaOverdueDays('2026-10-27T09:30:00', TODAY), 7);
  assert.equal(alertWaadaOverdueDays('2026-02-30T09:30:00', TODAY), null);
  assert.equal(alertWaadaOverdueDays('2026-10-27T99:99', TODAY), null);
  const view = inbox({ today: '2026-11-03 08:00', waadaItems: [waada({ promiseDate: '2026-10-27T09:30' })] });
  assert.equal(view.valid, true);
  assert.equal(view.alerts.length, 1);
});

test('10 Urdu-digit/comma/Rs amounts count for every alert type', () => {
  const view = inbox({
    outstandingItems: [outstanding({ amount: '۱۵٬۰۰۰' })],
    waadaItems: [waada({ customerId: 'c2', amount: '9,000' })],
    suspenseItems: [suspense({ amount: 'Rs. 4,000' })],
  });
  assert.equal(view.alerts.length, 3);
  assert.match(view.alerts.find((a) => a.type === 'large_outstanding').detail, /Rs\. 15,000/);
  assert.match(view.alerts.find((a) => a.type === 'waada_overdue').detail, /Rs\. 9,000/);
});

test('11 Urdu-digit/comma thresholds are honoured, not reset to defaults', () => {
  assert.deepEqual(
    normalizeAlertThresholds({ waadaOverdueDays: '۷', suspenseUnclaimedDays: '۳۰', largeOutstandingAmount: '۱۰٬۰۰۰' }),
    { waadaOverdueDays: 7, suspenseUnclaimedDays: 30, largeOutstandingAmount: 10000 },
  );
  assert.equal(normalizeAlertThresholds({ largeOutstandingAmount: '25,000' }).largeOutstandingAmount, 25000);
});

test('12 bool/array values never coerce; sub-rupee figures never print Rs. 0/1', () => {
  assert.equal(normalizeAlertThresholds({ waadaOverdueDays: true }).waadaOverdueDays, 7);
  assert.equal(normalizeAlertThresholds({ largeOutstandingAmount: 0.4 }).largeOutstandingAmount, 10000);
  assert.equal(normalizeAlertThresholds({ waadaOverdueDays: [3] }).waadaOverdueDays, 7);
  const view = inbox({
    waadaItems: [waada({ amount: true })],
    outstandingItems: [outstanding({ customerId: 'c2', amount: true })],
    suspenseItems: [suspense({ ageDays: true })],
  });
  assert.equal(view.alerts.length, 1);
  assert.doesNotMatch(view.alerts[0].detail, /Rs\. 1/);
  assert.doesNotMatch(inbox({ waadaItems: [waada({ amount: 0.4 })] }).alerts[0].detail, /Rs\. 0/);
});

test('13 Urdu-digit suspense ageDays counts', () => {
  const view = inbox({ suspenseItems: [suspense({ ageDays: '۴۰' })] });
  assert.equal(view.alerts.length, 1);
  assert.equal(view.alerts[0].metricValue, 40);
});

test('14 archived/deleted spellings stay out; disconnected debtors still alert', () => {
  const view = inbox({
    waadaItems: [
      waada({ archived: 'true' }),
      waada({ customerId: 'c2', status: 'Archived' }),
      waada({ customerId: 'c3', isArchived: 1 }),
    ],
    outstandingItems: [
      outstanding({ customerId: 'c4', archived: 'yes' }),
      outstanding({ customerId: 'c5', deleted: true }),
      outstanding({ customerId: 'c6', customerName: 'Fake Active', status: 'disconnected' }),
    ],
  });
  assert.deepEqual(view.alerts.map((a) => a.id), ['outstanding:c6']);
});

test('15 fulfilled/paid/cancelled waada and claimed/resolved suspense never alert', () => {
  const view = inbox({
    waadaItems: [
      waada({ status: 'fulfilled' }),
      waada({ customerId: 'c2', promiseStatus: 'Paid' }),
      waada({ customerId: 'c3', cancelled: 'yes' }),
    ],
    suspenseItems: [
      suspense({ claimed: true }),
      suspense({ suspenseId: 'S-2', status: 'Resolved' }),
      suspense({ suspenseId: 'S-3', status: 'open' }),
    ],
  });
  assert.deepEqual(view.alerts.map((a) => a.id), ['suspense:s-3']);
});

test('16 explicit alert opt-out spellings are honoured, false strings are not', () => {
  const view = inbox({
    waadaItems: [waada({ doNotAlert: true })],
    outstandingItems: [
      outstanding({ customerId: 'c2', alertsOptOut: 'yes' }),
      outstanding({ customerId: 'c3', customerName: 'Fake Ok', doNotAlert: 'false' }),
    ],
    suspenseItems: [suspense({ mutedAlerts: 1 })],
  });
  assert.deepEqual(view.alerts.map((a) => a.id), ['outstanding:c3']);
});

test('17 name control/bidi/invisible forge marks strip from title and HTML', () => {
  const view = inbox({ outstandingItems: [outstanding({ customerName: 'Fake\u202eAyesha\u200b\n  Khan\u0007' })] });
  assert.equal(view.alerts[0].title, 'FakeAyesha Khan');
  assert.doesNotMatch(alertsInboxHtml(view), /[\u202e\u200b\u0007]/);
});

test('18 legacy clearedIds single string / Set / duplicates read once', () => {
  assert.equal(inbox({ waadaItems: [waada()], clearedIds: 'waada:c1' }).alerts.length, 0);
  assert.equal(inbox({ waadaItems: [waada()], clearedIds: new Set(['waada:c1']) }).alerts.length, 0);
  const view = inbox({ waadaItems: [waada()], clearedIds: ['waada:c1', 'waada:c1', null, 42] });
  assert.equal(view.summary.clearedCount, 1);
});

test('19 legacy single-object item lists read as one-item lists', () => {
  const view = inbox({ waadaItems: waada(), suspenseItems: suspense(), outstandingItems: outstanding({ customerId: 'c9' }) });
  assert.equal(view.alerts.length, 3);
});

test('20 corrupt/partial views never crash summary or HTML', () => {
  assert.equal(alertsInboxSummaryText({ valid: true }), 'No open alerts');
  assert.match(alertsInboxHtml({ valid: true }), /No open alerts/);
  const html = alertsInboxHtml({ valid: true, summary: null, alerts: [null, { severity: 'high' }] });
  assert.doesNotMatch(html, /undefined/);
  assert.equal(alertsInboxSummaryText(null), 'Alerts unavailable');
});
