/**
 * customers-restorationsweep-weatherdisruption-runbook-js.test.js —
 * Customers list JS batch (Slot 6/8, next32): restoration-sweep +
 * weather-disruption + emergency-runbook-card damaged-record guards.
 * 20 counted fixes, pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as rs from '../restoration-sweep.js';
import * as wd from '../weather-disruption.js';
import * as rb from '../emergency-runbook-card.js';

function check(n, name, fn) {
  test(`${n} ${name}`, () => assert.ok(fn()));
}

const base = { id: 'SW1', outageId: 'O1', date: '2026-11-02', mohallas: ['Bani'], segments: ['Splitter A'] };

check(1, 'rs urdu date fold + year0000', () =>
  rs.isValidSweepDate('۲۰۲۶-۱۱-۰۲') === true &&
  rs.normalizeSweep({ ...base, date: '۲۰۲۶-۱۱-۰۲' })?.date === '2026-11-02' &&
  rs.isValidSweepDate('0000-01-01') === false &&
  rs.normalizeSweep({ ...base, date: '0000-01-01' }) === null);
check(2, 'rs placeholder id/outage/scope refused', () =>
  rs.normalizeSweep({ ...base, id: 'N/A' }) === null &&
  rs.normalizeSweep({ ...base, outageId: '-' }) === null &&
  rs.normalizeSweep({ id: 'SW2', outageId: 'O2', mohallas: ['unknown'], segments: ['-'] }) === null &&
  rs.canonicalSweepMohalla('N/A') === null);
check(3, 'rs dup sweep id last-wins + placeholder confirmed/stilldown cleaned', () => {
  const list = rs.normalizeSweepList([base, { ...base, note: 'New note' }]);
  const s = rs.normalizeSweep({ ...base, confirmedCustomerIds: ['c1', 'N/A', 'c1'], stillDownCases: [{ customerId: 'unknown' }, { customerId: 'c2', originalTicketId: '-', note: 'n/a' }] });
  return list.length === 1 && list[0].note === 'New note' &&
    JSON.stringify(s.confirmedCustomerIds) === '["c1"]' &&
    s.stillDownCases.length === 1 && s.stillDownCases[0].originalTicketId === null && s.stillDownCases[0].note === null;
});
check(4, 'rs segment check space-collapse + placeholder refused', () => {
  const list = rs.upsertSweep([], base);
  const checked = rs.markSegmentChecked(list, 'SW1', { segment: 'Splitter   A', date: '۲۰۲۶-۱۱-۰۲', by: '  Saad   Bhai ' });
  return checked[0].checks.length === 1 && checked[0].checks[0].segment === 'Splitter A' &&
    checked[0].checks[0].date === '2026-11-02' && checked[0].checks[0].by === 'Saad Bhai' &&
    rs.markSegmentChecked(list, 'SW1', { segment: '-', date: '2026-11-02', by: 'Saad' }) === list &&
    rs.markSegmentChecked(list, 'SW1', { segment: 'Splitter A', date: '2026-11-02', by: 'unknown' }) === list;
});
check(5, 'rs affected archived spelling/dup/placeholder', () => {
  const r = rs.sweepAffectedCustomers(base, { customers: [
    { id: 'c1', name: '  Ahmed   Raza ', mohalla: 'Bani', archived: 'false' },
    { id: 'c1', name: 'Ahmed Raza', mohalla: 'Bani', archived: false },
    { id: 'c2', name: 'Bilal', mohalla: 'Bani', archived: 'true' },
    { id: 'N/A', name: 'Ghost', mohalla: 'Bani', archived: false },
    { id: 'c3', name: 'unknown', mohalla: 'Bani', archived: false },
  ] });
  return r.customers.map((x) => x.customerId).join() === 'c1,c3' &&
    r.customers[0].customerName === 'Ahmed Raza' &&
    r.customers[1].customerName === 'c3' &&
    r.archivedCustomers.map((x) => x.customerId).join() === 'c2';
});
check(6, 'rs csv formula/CR + filename strict', () => {
  const csv = rs.sweepsCsv([{ ...base, note: '=cmd\rx' }]);
  return csv.includes("'=cmd") && !csv.includes('\r') &&
    rs.sweepFilename('2026-02-30') === 'restoration-sweeps-unknown-date.csv' &&
    rs.sweepFilename('۲۰۲۶-۱۱-۰۴') === 'restoration-sweeps-2026-11-04.csv' &&
    rs.sweepFilename('0000-01-01') === 'restoration-sweeps-unknown-date.csv';
});
check(7, 'rs followup/draft placeholder cleaned', () => {
  const sweep = rs.normalizeSweep({ ...base, stillDownCases: [{ customerId: 'c1' }] });
  const fu = rs.sweepFollowUpList(sweep, {
    customers: [{ id: 'c1', name: 'unknown' }, { id: 'c1', name: 'Real Name' }],
    tickets: [{ id: '-', customerId: 'c1' }, { id: 'T9', customerId: 'c1' }],
  });
  const draft = rs.followUpTicketDraft({ customerId: 'N/A' }, { outageId: 'O1' });
  const draft2 = rs.followUpTicketDraft({ customerId: 'c1', originalTicketId: '-', note: 'unknown' }, { outageId: '-' });
  return fu[0].customerName === 'c1' && fu[0].originalTicketId === 'T9' &&
    draft === null && /not recorded/.test(draft2.note) && !/Original ticket/.test(draft2.note) && !/unknown/.test(draft2.note);
});

const wbase = { id: 'w1', date: '2026-07-12', weather: 'Heavy rain', mohallas: ['Mohalla A'], visitsPostponed: ['Visit 1'], faultsAttributed: ['Fault F1'] };
check(8, 'wd urdu date + year0000', () =>
  wd.validWeatherDisruptionDate('۲۰۲۶-۰۷-۱۲') === true &&
  wd.normalizeWeatherDisruptionList([{ ...wbase, date: '۲۰۲۶-۰۷-۱۲' }])[0]?.date === '2026-07-12' &&
  wd.validWeatherDisruptionDate('0000-01-01') === false);
check(9, 'wd placeholder refused/dropped', () =>
  wd.recordWeatherDisruption([], { ...wbase, id: 'N/A' }).length === 0 &&
  wd.recordWeatherDisruption([], { ...wbase, weather: 'unknown' }).length === 0 &&
  wd.recordWeatherDisruption([], { ...wbase, mohallas: ['-'] }).length === 0 &&
  wd.recordWeatherDisruption([], { ...wbase, visitsPostponed: ['n/a'] }).length === 0 &&
  wd.normalizeWeatherDisruptionList([{ ...wbase, faultsAttributed: ['-', 'Fault F1'] }])[0].faultsAttributed.join() === 'Fault F1');
check(10, 'wd duplicate list entries dedupe + summary once', () => {
  const list = wd.normalizeWeatherDisruptionList([{ ...wbase, mohallas: ['Mohalla A', ' mohalla  a '], visitsPostponed: ['Visit 1', 'visit 1'], faultsAttributed: ['Fault F1', 'Fault  F1'] }]);
  return list[0].mohallas.length === 1 && list[0].visitsPostponed.length === 1 && list[0].faultsAttributed.length === 1 &&
    /1 visit postponed, 1 fault attributed/.test(wd.weatherDisruptionSummaryText(list));
});
check(11, 'wd annotation dup/early/placeholder refused', () => {
  const list = wd.recordWeatherDisruption([], wbase);
  const once = wd.addWeatherDisruptionAnnotation(list, 'w1', '2026-07-13', 'Poles checked.');
  const twice = wd.addWeatherDisruptionAnnotation(once, 'w1', '۲۰۲۶-۰۷-۱۳', 'Poles checked.');
  return once[0].annotations.length === 1 && twice[0].annotations.length === 1 &&
    wd.addWeatherDisruptionAnnotation(list, 'w1', '2026-07-11', 'Early note.')[0].annotations.length === 0 &&
    wd.addWeatherDisruptionAnnotation(list, 'w1', '2026-07-13', 'unknown')[0].annotations.length === 0;
});
check(12, 'wd mohalla filter space query + list dedupe', () => {
  const list = wd.normalizeWeatherDisruptionList([wbase, { ...wbase, id: 'w2', mohallas: ['Mohalla  A'] }]);
  return wd.weatherDisruptionsForMohalla(list, '  mohalla   a ').length === 2 &&
    wd.weatherDisruptionMohallas(list).length === 1;
});
check(13, 'wd csv formula guard', () => {
  const csv = wd.weatherDisruptionCsv([{ ...wbase, weather: '=cmd', mohallas: ['+Mohalla'] }]);
  return csv.includes('"\'=cmd"') && csv.includes('"\'+Mohalla"');
});
check(14, 'wd numeric/urdu id + weather collapse', () => {
  const list = wd.normalizeWeatherDisruptionList([{ ...wbase, id: 123, weather: '  Heavy   rain\u200F ' }, { ...wbase, id: 'w۹', weather: 'Storm' }]);
  return list.length === 2 && list[0].id === '123' && list[0].weather === 'Heavy rain' && list[1].id === 'w9';
});

check(15, 'rb placeholder contact + dup shops + cap', () => {
  const clean = rb.sanitizeEmergencyRunbook({
    upstreamNoc: { label: 'N/A', phone: '-' },
    shops: [{ label: 'unknown', phone: '-' }, { label: 'Shop One', phone: '0300-1111111' }, { label: 'shop  one', phone: '0300-1111111' },
      ...Array.from({ length: 6 }, (_, i) => ({ label: `Shop ${i + 2}`, phone: `0300-222222${i}` }))],
  });
  return clean.upstreamNoc.label === '' && clean.upstreamNoc.phone === '' &&
    clean.shops.length === 6 && clean.shops[0].label === 'Shop One' && clean.shops[5].label === 'Shop 6';
});
check(16, 'rb contact collapse/bidi + urdu phone', () => {
  const clean = rb.sanitizeEmergencyRunbook({ splicer: { label: '  Fiber   Splicer\u200F ', phone: '۰۳۰۰-۱۲۳۴۵۶۷' } });
  return clean.splicer.label === 'Fiber Splicer' && clean.splicer.phone === '0300-1234567';
});
const house = (id, n, o = {}) => ({ id, customerNumber: n, name: `House ${id}`, mohalla: 'Test Mohalla', phone: '', splitterBoxId: '', archived: false, upstreamCustomerId: '', ...o });
check(17, 'rb top dup/placeholder customer cleaned', () => {
  const rows = rb.buildTopRootHomes([
    house('A', 1, { name: 'unknown', mohalla: '-', phone: '۰۳۰۰-۰۰۰۰۰۰۱', splitterBoxId: 'n/a' }),
    house('A', 1), house('B', 2, { upstreamCustomerId: 'A' }),
    house('N/A', 3), house('C', 4, { upstreamCustomerId: 'N/A' }),
  ]);
  return rows.length === 1 && rows[0].customerId === 'A' && rows[0].name === '' &&
    rows[0].mohalla === '' && rows[0].phone === '0300-0000001' && rows[0].splitterBoxId === '';
});
check(18, 'rb customerNumber strict', () => {
  const mk = (n) => rb.buildTopRootHomes([house('A', n), house('B', 99, { upstreamCustomerId: 'A' })])[0]?.customerNumber;
  return mk('') === null && mk(true) === null && mk('0x10') === null && mk('1e3') === null &&
    mk(-5) === null && mk('۱۲') === 12 && mk(' 7 ') === 7;
});
check(19, 'rb limit urdu/string strict', () => {
  const customers = [];
  for (let i = 1; i <= 5; i++) { customers.push(house(`R${i}`, i)); customers.push(house(`c${i}`, 100 + i, { upstreamCustomerId: `R${i}` })); }
  return rb.buildTopRootHomes(customers, '۳').length === 3 &&
    rb.buildTopRootHomes(customers, '2').length === 2 &&
    rb.buildTopRootHomes(customers, true).length === 5;
});
check(20, 'rb generatedAt impossible/bool not invented', () => {
  const bad = rb.formatRunbookGeneratedAt('2026-02-30T00:00:00Z');
  const bool = rb.formatRunbookGeneratedAt(true);
  return !bad.includes('02 Mar 2026') && !bool.includes('1970') &&
    rb.formatRunbookGeneratedAt(new Date('2026-10-30T07:30:00Z')).includes('12:30 PKT');
});
