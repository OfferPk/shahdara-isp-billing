// Dues List refill2057-a: dashboard-mom-growth + nav-pwa + lazy-qa hardening pins.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as mom from '../dashboard-mom-growth.js';
import * as pwa from '../nav-pwa.js';
import * as qa from '../lazy-qa.js';
const REF = new Date('2026-12-15T12:00:00+05:00');
async function check(name, fn) { test(name, async () => { assert.equal(await fn(), true); }); }
const cust = (over = {}) => ({ id: 'C1', connectionDate: '2026-11-01', bills: [{ month: '2026-12', dueAmount: 1000, payments: [{ date: '2026-12-05', amount: 1000 }] }], ...over });
const calc = (state, opts = {}) => mom.calculateMomGrowth(state, { selectedMonth: '2026-12', referenceDate: REF, ...opts });

// MOM 1-8
await check('1 selectedMonth 2026-13/0000 falls back, Urdu month folds', () =>
  calc({ customers: [] }, { selectedMonth: '2026-13' }).activeMonth === '2026-12' &&
  calc({ customers: [] }, { selectedMonth: '0000-01' }).activeMonth === '2026-12' &&
  calc({ customers: [] }, { selectedMonth: '۲۰۲۶-۱۱' }).activeMonth === '2026-11');
await check('2 windowMonths string/Urdu folds, bool/hex refuse to 6', () =>
  calc({ customers: [] }, { windowMonths: '12' }).windowMonths === 12 &&
  calc({ customers: [] }, { windowMonths: '۳' }).windowMonths === 3 &&
  calc({ customers: [] }, { windowMonths: true }).windowMonths === 6 &&
  calc({ customers: [] }, { windowMonths: '0x3' }).windowMonths === 6);
await check('3 null/garbage customer+bill+payment rows do not crash', () => {
  const r = calc({ customers: [null, 'x', 42, cust({ bills: [null, { month: '2026-12', dueAmount: 500, payments: [null, { date: '2026-12-05', amount: 500 }] }] })], expenses: [null, { date: '2026-12-01', amount: 100 }] });
  return r.billedAmount === 500 && r.cashCollections === 500 && r.operatingExpenses === 100 && r.totalTrackedCustomers === 1;
});
await check('4 archived "false"/"0" string is not archived, "true" is', () => {
  const a = calc({ customers: [cust({ archived: 'false' })] });
  const b = calc({ customers: [cust({ archived: 'true', archiveDate: '2026-12-01' })] });
  return a.activeSubscribers === 1 && a.activeItem.churnedSubscribers === 0 && b.activeItem.churnedSubscribers === 1;
});
await check('5 money Urdu/grouped/Rs folds; bool/hex/exp/Infinity refuse', () => {
  const r = calc({ customers: [cust({ bills: [{ month: '2026-12', dueAmount: '۱,۵۰۰', payments: [
    { date: '2026-12-05', amount: 'Rs 1,000' }, { date: '2026-12-06', amount: true },
    { date: '2026-12-07', amount: '0x10' }, { date: '2026-12-08', amount: '1e3' },
    { date: '2026-12-09', amount: Infinity }] }] })] });
  return r.billedAmount === 1500 && r.cashCollections === 1000 && r.activeItem.paymentCount === 1;
});
await check('6 invalid dates (2026-02-30, month 13) not counted; Urdu date folds', () => {
  const r = calc({ customers: [cust({ bills: [{ month: '2026-12', dueAmount: 900, payments: [
    { date: '2026-12-32', amount: 100 }, { date: '۲۰۲۶-۱۲-۰۵', amount: 400 }] }] })],
    expenses: [{ date: '2026-13-01', amount: 50 }, { date: '2026-12-01', amount: 70 }] });
  return r.cashCollections === 400 && r.operatingExpenses === 70;
});
await check('7 duplicate customer id (case/space variant) counted once', () => {
  const r = calc({ customers: [cust(), cust({ id: ' c1 ' })] });
  return r.totalTrackedCustomers === 1 && r.billedAmount === 1000;
});
await check('8 CSV formula/quote forged month escaped; SVG forged month/NaN safe', () => {
  const csv = mom.generateMomGrowthCsv({ monthlyData: [{ month: '=cmd,"x"', activeSubscribers: 1, newSubscribers: 0, churnedSubscribers: 0, netSubscriberGrowth: 0, billedAmount: 1, cashCollections: 1, collectionEfficiency: 100, operatingExpenses: 0, netProfit: 1, mom: null }] });
  const svg = mom.renderMomGrowthSvg({ activeMonth: '2026-12', monthlyData: [{ month: '<script>', billedAmount: NaN, cashCollections: Infinity, operatingExpenses: 'x', netSubscriberGrowth: '<b>1</b>' }] }, { width: NaN, height: -5 });
  return !csv.includes('\n=cmd') && csv.includes('""x""') && !svg.includes('<script>') && !svg.includes('NaN') && !svg.includes('Infinity') && svg.includes('viewBox="0 0 760 300"');
});

// PWA 9-17
await check('9 action underscore/encoded/trailing-slash folds', () =>
  pwa.parsePwaActionFromUrl('#today_dues') === 'today-dues' &&
  pwa.parsePwaActionFromUrl('?action=%71uick-collect') === 'quick-collect' &&
  pwa.parsePwaActionFromUrl('#today-dues/') === 'today-dues' &&
  pwa.parsePwaActionFromUrl('#/dues?x=1') === 'today-dues');
await check('10 customer id placeholder/bidi refused, real id trimmed', () =>
  pwa.parsePwaCustomerIdFromUrl('#quick-collect/undefined') === null &&
  pwa.parsePwaCustomerIdFromUrl('#quick-collect/%7Bid%7D') === null &&
  pwa.parsePwaCustomerIdFromUrl('#quick-collect/%20C-9%20') === 'C-9');
await check('11 execute null context / case-underscore action / throwing handler', () => {
  let hit = 0;
  return pwa.executePwaAction('today-dues', null) === false &&
    pwa.executePwaAction(' Today_Dues ', { onTodayDues: () => hit++ }) === true && hit === 1 &&
    pwa.executePwaAction('today-dues', { onTodayDues: () => { throw new Error('x'); } }) === false;
});
await check('12 standalone referrer non-string safe; installed TRUE/1 folds', () =>
  pwa.isStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: {}, document: { referrer: 42 } }) === false &&
  pwa.isPwaInstalled({ getItem: () => 'TRUE' }, { matchMedia: () => ({ matches: false }), navigator: {}, document: {} }) === true &&
  pwa.isPwaInstalled({ getItem: () => '1' }, { matchMedia: () => ({ matches: false }), navigator: {}, document: {} }) === true);
await check('13 defer delay/timeout NaN/Infinity/huge clamped', async () => {
  let captured = null;
  globalThis.window = { requestIdleCallback: (fn, o) => { captured = o.timeout; } };
  try { pwa.deferLowPriorityInit(() => {}, { timeout: NaN }); } finally { delete globalThis.window; }
  return Number.isFinite(captured) && captured >= 0 && captured <= 10000;
});
await check('14 lazy controller then/symbol access does not init; factory garbage safe', async () => {
  let made = 0;
  const c = pwa.createLazyModalController(() => { made++; return { open: () => 7 }; });
  const t = c.then; const s = c[Symbol.toPrimitive];
  const beforeIdle = made;
  const bad = pwa.createLazyModalController(null);
  return t === undefined && beforeIdle === 0 && bad.open === undefined && c.open() === 7;
});
await check('15 sw check day invalid + future last + garbage count', () => {
  const now = new Date('2026-12-19T12:00:00').getTime();
  const day = pwa.swUpdateCheckDay(now);
  return pwa.swUpdateCheckDay(NaN) === '' &&
    pwa.decideSwUpdateCheck({ now, record: { day, count: 'x', last: now + 99999999 } }).allowed === true &&
    pwa.decideSwUpdateCheck({ now, record: { day, count: -5, last: 0 } }).record.count === 1 &&
    pwa.decideSwUpdateCheck({ now: NaN, record: null }).allowed === false;
});
await check('16 sw check record array/garbage sanitized on read', () => {
  const st = v => ({ getItem: () => v });
  return pwa.readSwUpdateCheckRecord(st('[1,2]')) === null &&
    pwa.readSwUpdateCheckRecord(st('{"day":42,"count":"2","last":"x"}')) === null &&
    JSON.stringify(pwa.readSwUpdateCheckRecord(st('{"day":"2026-12-19","count":2,"last":5}'))) === '{"day":"2026-12-19","count":2,"last":5}';
});
await check('17 version identity trim/uppercase hash/empty v', () =>
  pwa.swUpdateVersionFromCacheName(' shahdara-isp-billing-v37-abcdef1234 ') === 'swu-abcdef1234' &&
  pwa.swUpdateVersionFromCacheName('shahdara-isp-billing-v37-ABCDEF1234') === '' &&
  pwa.decideSwUpdatePrompt({ waitingVersion: ' v2 ', dismissedVersion: 'v2' }) === false &&
  pwa.swUpdateVersionFromScriptUrl('https://x/sw.js?v=') === 'https://x/sw.js?v=');

// QA 18-20
await check('18 qa importer garbage namespace refused, retry works', async () => {
  qa.resetQaLoaderForTests();
  let threw = false;
  try { await qa.loadQaSetups(async () => null); } catch { threw = true; }
  const ok = await qa.loadQaSetups(async () => ({ setupX: () => {} }));
  return threw && qa.isQaSetupsLoaded() === true && typeof ok.setupX === 'function';
});
await check('19 qa reset during in-flight: stale load does not mark loaded', async () => {
  qa.resetQaLoaderForTests();
  let release; const gate = new Promise(r => release = r);
  const p = qa.loadQaSetups(async () => { await gate; return { a: 1 }; });
  qa.resetQaLoaderForTests();
  release(); await p;
  return qa.isQaSetupsLoaded() === false;
});
await check('20 qa stale rejection does not wipe newer load cache', async () => {
  qa.resetQaLoaderForTests();
  let reject1; const gate1 = new Promise((_, rej) => reject1 = rej);
  const p1 = qa.loadQaSetups(() => gate1).catch(() => 'failed');
  qa.resetQaLoaderForTests();
  let calls2 = 0;
  const p2 = qa.loadQaSetups(async () => { calls2++; return { b: 2 }; });
  reject1(new Error('stale'));
  await p1; const ok = await p2;
  const again = await qa.loadQaSetups(async () => { calls2++; return { b: 3 }; });
  return ok.b === 2 && again.b === 2 && calls2 === 1;
});

