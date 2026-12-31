/**
 * batch32-customers.test.js — Batch32 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. app.js free satrein canonical nahi theen: ＋ Additional
 *     !== true ('yes' free par khula), prepay === true ('yes' free
 *     par section nazar), FREE badge/reminder pill truthiness
 *     ('false' likha paid badge/reminder band). Fix: mojooda
 *     isFreeCustomer har jagah. Saath zero-priced tick core
 *     isZeroPricedBill par ('yes' flag + due '۰' ticked, priced
 *     mahina free nahi). Boolean record byte-identical.
 *  2. Installations archived tazad: card filter, card Edit aur
 *     quick-add sirf archived===true roktay thay, KPI canonical
 *     tha — 'yes'/1 card gintee KPI total se barh jati thi. Fix:
 *     teenon isArchivedCustomer par.
 *  3. Roster CSV alias benaam: sirf cust.name/phone aur raw
 *     monthlySellingAmount. Fix: naam card wali Roman chain
 *     (customerName alias), phone WhatsApp wali chain
 *     (customerPhone alias), fee canonicalMoneyCents se numeric.
 *     Aam record byte-identical, password kabhi export nahi.
 *  4. Router credentials archived=1: goneFlag numeric 1 nahi
 *     pakarta tha, WhatsApp draft password le jata tha. Fix:
 *     value===1, deleted par bhi wohi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isZeroPricedBill, normalizePhoneKey } from '../core.js';
import { generateCustomerRosterCsv } from '../form-validation.js';
import { quickCostRows, quickPhoneRows } from '../quick-add.js';
import { buildInstallationKpiExtras } from '../installation-cost.js';
import {
  buildWifiDetailsWhatsAppDraft, resolveWifiWhatsAppAction,
  routerCredentialsSectionHtml,
} from '../router-credentials.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const FREE_YES = [true, 1, 'true', '1', 'yes', ' YES ', 'True'];
const FREE_NO = [false, 0, 'false', '0', 'no', '', null, undefined];
const ARCHIVED_YES = [true, 1, 'true', '1', 'yes', ' true '];
const ARCHIVED_NO = [false, 0, 'false', '0', 'no', '', null, undefined];

// ---------- Fix 1: free satrein canonical ----------

test('Batch32 CUST1: app.js free satrein isFreeCustomer par, raw shakl ghayab', () => {
  const app = read('app.js');
  assert.ok(app.includes('const canAddPending = !archived && !isFreeCustomer(customer);'));
  assert.ok(app.includes('const reminderStatusPill = !archived && !isFreeCustomer(customer) &&'));
  assert.ok(app.includes("${isFreeCustomer(customer) ? ` <span class=\"free-connection-badge\">${t('cust_free_badge')}</span>` : ''}"));
  assert.ok(app.includes("${isFreeCustomer(customer) ? `<span class=\"free-connection-badge\">${t('prof_free_badge')}</span>` : ''}"));
  assert.ok(app.includes('if (section) section.hidden = isFreeCustomer(customer);'));
  // Raw field sirf canonical reader ki apni satar mein rehta hai.
  assert.equal(app.split('isFreeConnection').length - 1, 1);
  assert.ok(app.includes('const value = customer?.isFreeConnection;'));
});

test('Batch32 CUST1: isFreeCustomer har shakl — yes/1 free, false/0 paid', () => {
  const app = read('app.js');
  const body = app.match(/function isFreeCustomer\(customer\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(body, 'isFreeCustomer definition mili');
  const isFreeCustomer = new Function(`${body}; return isFreeCustomer;`)();
  for (const v of FREE_YES) assert.equal(isFreeCustomer({ isFreeConnection: v }), true, String(v));
  for (const v of FREE_NO) assert.equal(isFreeCustomer({ isFreeConnection: v }), false, String(v));
  assert.equal(isFreeCustomer(null), false);
  assert.equal(isFreeCustomer({}), false);
});

test('Batch32 CUST1: boolean record par purani/nayi satrein byte-identical faisla', () => {
  const app = read('app.js');
  const body = app.match(/function isFreeCustomer\(customer\) \{[\s\S]*?\n\}/)[0];
  const isFreeCustomer = new Function(`${body}; return isFreeCustomer;`)();
  for (const v of [true, false, undefined]) {
    const customer = { isFreeConnection: v };
    // ＋ Additional gate, badge/reminder truthiness, prepay hidden.
    assert.equal(!isFreeCustomer(customer), v !== true, `additional ${v}`);
    assert.equal(isFreeCustomer(customer), Boolean(v), `badge ${v}`);
    assert.equal(isFreeCustomer(customer), v === true, `prepay ${v}`);
  }
});

test('Batch32 CUST1: zero-priced tick core isZeroPricedBill par', () => {
  const app = read('app.js');
  assert.ok(app.includes('canonicalMoneyCents, isZeroPricedBill'));
  assert.ok(app.includes('const zeroPriced = isZeroPricedBill(bill);'));
  assert.ok(!app.includes("bill?.isZeroPriced === true && Number(bill?.dueAmount) === 0"));
  for (const flag of FREE_YES) {
    for (const dueAmount of [0, '0', '۰', '0.00', '٠']) {
      assert.equal(isZeroPricedBill({ isZeroPriced: flag, dueAmount }), true, `${flag}/${dueAmount}`);
    }
    // Amount floor priced mahina free nahi karta.
    assert.equal(isZeroPricedBill({ isZeroPriced: flag, dueAmount: 2000 }), false, String(flag));
    assert.equal(isZeroPricedBill({ isZeroPriced: flag, dueAmount: '2,000' }), false, String(flag));
  }
  for (const flag of FREE_NO) {
    assert.equal(isZeroPricedBill({ isZeroPriced: flag, dueAmount: 0 }), false, String(flag));
  }
  assert.equal(isZeroPricedBill({ isZeroPriced: true, dueAmount: '' }), false);
  assert.equal(isZeroPricedBill({ isZeroPriced: true, dueAmount: null }), false);
  assert.equal(isZeroPricedBill(null), false);
});

// ---------- Fix 2: Installations archived canonical ----------

test('Batch32 CUST2: installations card/Edit/quick-add isArchivedCustomer par', () => {
  const app = read('app.js');
  assert.ok(app.includes('if (isArchivedCustomer(customer)) return false;'));
  assert.ok(app.includes('if (!target || isArchivedCustomer(target)) { renderInstallations(); return; }'));
  assert.ok(!app.includes('only a stored boolean true is archived'));
  const quick = read('quick-add.js');
  assert.ok(quick.includes("import { isArchivedCustomer } from './core.js';"));
  assert.ok(quick.includes('isArchivedCustomer(c)) continue;'));
  assert.ok(!quick.includes('c.archived === true'));
});

test('Batch32 CUST2: quick rows har archived shakl — yes/1 bahar, false/0 zinda', () => {
  for (const archived of ARCHIVED_YES) {
    const rows = [{ id: 'a', customerNumber: 1, archived }, { id: 'b', customerNumber: 2 }];
    assert.equal(quickCostRows(rows).total, 1, String(archived));
    assert.equal(quickPhoneRows(rows, normalizePhoneKey).total, 1, String(archived));
  }
  for (const archived of ARCHIVED_NO) {
    const rows = [{ id: 'a', customerNumber: 1, archived }, { id: 'b', customerNumber: 2 }];
    assert.equal(quickCostRows(rows).total, 2, String(archived));
    assert.equal(quickPhoneRows(rows, normalizePhoneKey).total, 2, String(archived));
  }
});

test('Batch32 CUST2: card/quick gintee = KPI total, duplicate id last-wins', () => {
  const roster = [
    { id: 'a', customerNumber: 1, archived: 'yes' },
    { id: 'b', customerNumber: 2, archived: 1 },
    { id: 'c', customerNumber: 3, archived: 'false' },
    { id: 'd', customerNumber: 4 },
    { id: 'e', customerNumber: 5, archived: true },
    { id: 'e', customerNumber: 5, archived: '0' },
  ];
  const kpiTotal = buildInstallationKpiExtras(roster).totalCustomers;
  assert.equal(kpiTotal, 3);
  assert.equal(quickCostRows(roster).total, kpiTotal);
  assert.equal(quickPhoneRows(roster, normalizePhoneKey).total, kpiTotal);
  assert.deepEqual(quickCostRows(roster).rows.map((r) => r.customer.id), ['c', 'd', 'e']);
});

// ---------- Fix 3: Roster CSV alias + fee ----------

const csvCells = (customer) => generateCustomerRosterCsv([customer], { billingMonth: '2026-12' })
  .split('\r\n')[1].slice(1, -1).split('","');
const rosterBase = (over = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern One', phone: '03001112223',
  monthlySellingAmount: 2000, bills: [], ...over,
});

test('Batch32 CUST3: alias-only record naam/phone/fee ke saath export', () => {
  const cells = csvCells({
    id: 'c2', customerNumber: 2, customerName: 'Alias Two',
    customerPhone: '03004445556', monthlySellingAmount: '2,000', bills: [],
  });
  assert.deepEqual([cells[1], cells[2], cells[8]], ['Alias Two', '03004445556', '2000']);
});

test('Batch32 CUST3: placeholder naam / na-qabil phone alias ko nahi roktay', () => {
  for (const name of ['unknown', 'Not set', '', null, 42]) {
    const cells = csvCells(rosterBase({ name, customerName: 'Alias Two' }));
    assert.equal(cells[1], 'Alias Two', String(name));
  }
  const cells = csvCells(rosterBase({ phone: '123', customerPhone: '03004445556' }));
  assert.equal(cells[2], '03004445556');
});

test('Batch32 CUST3: asal naam/phone jeettay hain, WhatsApp column alag rehta hai', () => {
  const cells = csvCells(rosterBase({
    customerName: 'Alias Two', customerPhone: '03004445556',
    whatsappPhone: '03007778889',
  }));
  assert.equal(cells[1], 'Pattern One');
  assert.equal(cells[2], '03001112223');
  assert.equal(cells[14], '03007778889');
});

test('Batch32 CUST3: fee canonical numeric har shakl, kachra khaali', () => {
  for (const fee of [2000, '2000', '2,000', '۲۰۰۰', '٢٠٠٠', '２０００', '2000.00']) {
    assert.equal(csvCells(rosterBase({ monthlySellingAmount: fee }))[8], '2000', String(fee));
  }
  assert.equal(csvCells(rosterBase({ monthlySellingAmount: '2,000.50' }))[8], '2000.5');
  assert.equal(csvCells(rosterBase({ monthlySellingAmount: 0 }))[8], '0');
  for (const fee of ['abc', '12abc', true, null, undefined, '']) {
    assert.equal(csvCells(rosterBase({ monthlySellingAmount: fee }))[8], '', String(fee));
  }
});

test('Batch32 CUST3: aam record byte-identical, password kabhi export nahi', () => {
  const csv = generateCustomerRosterCsv([rosterBase({
    wifiPassword: 'pattern-wifi-secret', routerAdminPassword: 'pattern-admin-secret',
    pppoePassword: 'pattern-pppoe-secret',
  })], { billingMonth: '2026-12' });
  assert.equal(csv.split('\r\n')[1],
    '"1","Pattern One","03001112223","","","","","Not set","2000","Not set","Not set","","0","","03001112223","","","","0","0","0","No","",""');
  assert.ok(!csv.includes('pattern-wifi-secret'));
  assert.ok(!csv.includes('pattern-admin-secret'));
  assert.ok(!csv.includes('pattern-pppoe-secret'));
});

// ---------- Fix 4: Router credentials archived=1 ----------

const vaultCustomer = (over = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern One', phone: '03001112223',
  wifiSsid: 'PatternNet', wifiPassword: 'pattern-wifi-pass',
  routerAdminPassword: 'pattern-admin-pass', ...over,
});

test('Batch32 CUST4: archived/deleted canonical shaklein draft rokti hain', () => {
  for (const field of ['archived', 'deleted']) {
    for (const value of [true, 1, 'true', '1', 'yes', ' Yes. ']) {
      const customer = vaultCustomer({ [field]: value });
      assert.equal(buildWifiDetailsWhatsAppDraft(customer), null, `${field}=${value}`);
      const action = resolveWifiWhatsAppAction(customer);
      assert.equal(action.type, 'unavailable', `${field}=${value}`);
      assert.ok(!JSON.stringify(action).includes('pattern-wifi-pass'));
      const html = routerCredentialsSectionHtml(customer);
      assert.ok(!html.includes('profileWifiWhatsappBtn'), `${field}=${value}`);
      assert.ok(!html.includes('pattern-wifi-pass'), `${field}=${value}`);
      assert.ok(!html.includes('pattern-admin-pass'), `${field}=${value}`);
    }
  }
});

test('Batch32 CUST4: false/0/no zinda — draft banta hai, section masked rehta hai', () => {
  for (const field of ['archived', 'deleted']) {
    for (const value of [false, 0, 'false', '0', 'no', undefined]) {
      const customer = vaultCustomer({ [field]: value });
      const draft = buildWifiDetailsWhatsAppDraft(customer);
      assert.ok(draft?.url.startsWith('https://wa.me/'), `${field}=${value}`);
      assert.equal(resolveWifiWhatsAppAction(customer).type, 'draft', `${field}=${value}`);
      const html = routerCredentialsSectionHtml(customer);
      assert.ok(html.includes('profileWifiWhatsappBtn'), `${field}=${value}`);
      assert.ok(!html.includes('pattern-wifi-pass'), `${field}=${value}`);
    }
  }
  const router = read('router-credentials.js');
  assert.ok(router.includes('const goneFlag = value => value === true || value === 1'));
});
