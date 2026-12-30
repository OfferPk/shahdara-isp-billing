// Batch20 Customers slot (2026-12-29): numeric plan-speed sort,
// CSV Outstanding duplicate-month dedupe, search ✕ render sync +
// mohalla setters archived page reset, New Customers Urdu name /
// canonical area. Pattern-fake only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sortCustomerRoster, generateCustomerRosterCsv } from '../form-validation.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const fnSlice = (src, marker) => {
  const at = src.indexOf(marker);
  assert.ok(at >= 0, `${marker} exists`);
  const next = src.indexOf('\nfunction ', at + marker.length);
  return src.slice(at, next === -1 ? undefined : next);
};

// ---------- 1. Plan sort: numeric speed ----------
test('Batch20 CUST1: package sort is numeric Mbps, blank/not-set last, tie by number', () => {
  const rows = [
    { id: 'p1', customerNumber: 1, packageSpeed: '100 Mbps' },
    { id: 'p2', customerNumber: 2, packageSpeed: '20 Mbps' },
    { id: 'p3', customerNumber: 3, packageSpeed: '' },
    { id: 'p4', customerNumber: 4, packageSpeed: 'Not set' },
    { id: 'p5', customerNumber: 5, packageSpeed: '20 Mbps' },
    { id: 'p6', customerNumber: 6, packageSpeed: '5Mbps / 200GB' },
    { id: 'p7', customerNumber: 7, packageSpeed: 'Gold Plan' }
  ];
  // Lexical order would put '100 Mbps' before '20 Mbps' and blank
  // first; numeric order is 5, 20, 20 (tie 2 before 5), 100, then the
  // three unknown speeds in customer-number order.
  assert.deepEqual(
    sortCustomerRoster(rows, { sortBy: 'package-asc' }).map((c) => c.customerNumber),
    [6, 2, 5, 1, 3, 4, 7]);
  assert.deepEqual(
    sortCustomerRoster(rows, { sortBy: 'package-desc' }).map((c) => c.customerNumber),
    [1, 2, 5, 6, 3, 4, 7]);
  // Decimal + Urdu digits read as the same number; first number wins.
  const mixed = [
    { id: 'm1', customerNumber: 11, packageSpeed: '2.5 Mbps' },
    { id: 'm2', customerNumber: 12, packageSpeed: '٢٠ Mbps' },
    { id: 'm3', customerNumber: 13, packageSpeed: '9 Mbps' }
  ];
  assert.deepEqual(
    sortCustomerRoster(mixed, { sortBy: 'package-asc' }).map((c) => c.customerNumber),
    [11, 13, 12]);
});

test('Batch20 CUST1: sort labels say speed in EN and UR, static HTML matches', () => {
  assert.equal(TRANSLATIONS.en.cust_sort_package_asc, 'Plan speed (Low → High)');
  assert.equal(TRANSLATIONS.en.cust_sort_package_desc, 'Plan speed (High → Low)');
  assert.equal(TRANSLATIONS.ur.cust_sort_package_asc, 'پلان رفتار (کم سے زیادہ)');
  assert.equal(TRANSLATIONS.ur.cust_sort_package_desc, 'پلان رفتار (زیادہ سے کم)');
  assert.ok(index.includes('<option value="package-asc" data-i18n="cust_sort_package_asc">Plan speed (Low → High)</option>'));
  assert.ok(index.includes('<option value="package-desc" data-i18n="cust_sort_package_desc">Plan speed (High → Low)</option>'));
});

// ---------- 2. CSV Outstanding dedupe ----------
test('Batch20 CUST2: duplicate/canonical months count once, impossible months skipped', () => {
  const calls = [];
  const customer = {
    id: 'c1', customerNumber: 7, name: 'Pattern One', serviceStatus: 'active',
    pppoePassword: 'FAKE-PPPOE-SECRET', wifiPassword: 'FAKE-WIFI-SECRET',
    routerAdminPassword: 'FAKE-ADMIN-SECRET', password: 'FAKE-PLAIN-SECRET',
    bills: [
      { month: '2026-01', dueAmount: 1500, payments: [] },
      { month: '2026-01', dueAmount: 1500, payments: [] },
      { month: '2026-1', dueAmount: 1500, payments: [] },
      { month: '２０２６-０１', dueAmount: 1500, payments: [] },
      { month: '2026-02', dueAmount: 1500, payments: [] },
      { month: '2026-13', dueAmount: 1500, payments: [] },
      { month: '0000-01', dueAmount: 1500, payments: [] }
    ]
  };
  const allocations = {
    forMonth: (id, month) => {
      calls.push(month);
      return { balanceDueCents: { '2026-01': 150000, '2026-02': 50000, '2026-13': 99900, '0000-01': 99900 }[month] ?? 0 };
    }
  };
  const csv = generateCustomerRosterCsv([customer], { billingMonth: '2026-02', allocations });
  const cells = csv.split('\r\n')[1].split(',').map((cell) => cell.replace(/^"|"$/g, ''));
  // Outstanding Total is column 19 (index 18): 1500 + 500 exactly
  // once each — never 4x January, never the impossible months.
  assert.equal(cells[18], '2000');
  assert.equal(cells[19], '0'); // Manual Baqaya
  // January was looked up exactly once, in canonical form.
  assert.equal(calls.filter((month) => month === '2026-01').length, 1);
  assert.ok(!calls.includes('2026-1') && !calls.includes('2026-13') && !calls.includes('0000-01'));
  // Password sentinel: no secret value, no password header.
  assert.doesNotMatch(csv, /SECRET/);
  assert.doesNotMatch(csv.split('\r\n')[0].toLowerCase(), /password/);
});

test('Batch20 CUST2: a normal roster CSV is byte-identical to the pinned output', () => {
  const customer = {
    id: 'c1', customerNumber: 7, name: 'Pattern One', phone: '03000000001',
    mohalla: 'BANII', zone: 'Zone A', packageSpeed: '20 Mbps',
    monthlySellingAmount: 1500, serviceStatus: 'active',
    bills: [
      { month: '2026-01', dueAmount: 1500, payments: [] },
      { month: '2026-02', dueAmount: 1500, payments: [] }
    ]
  };
  const allocations = {
    forMonth: (id, month) => ({ balanceDueCents: { '2026-01': 150000, '2026-02': 50000 }[month] ?? 0 })
  };
  const csv = generateCustomerRosterCsv([customer], { billingMonth: '2026-02', allocations });
  assert.equal(csv,
    '\uFEFF"Customer #","Customer Name","Phone","CNIC","Area / Mohalla","Zone","Address","Package Plan","Monthly Fee (PKR)","Service Status","Billing Status (2026-02)","Balance Due (PKR)","Total Collections (PKR)","Urdu Name","WhatsApp","Alternate Phone","Father / Reference","Connection Date","Outstanding Total (PKR)","Manual Baqaya (PKR)","Receipts Count","Archived","Archived Date","Disconnect Reason"\r\n'
    + '"7","Pattern One","03000000001","","Banii","Zone A","","20 Mbps","1500","Active","PENDING","500","0","","03000000001","","","","2000","0","0","No","",""');
});

// ---------- 3. Search ✕ sync + mohalla setters ----------
test('Batch20 CUST3: renderCustomers syncs the search ✕ from the actual value', () => {
  const fn = fnSlice(app, 'function renderCustomers()');
  assert.ok(fn.includes(
    "if (listSearchClearBtn) listSearchClearBtn.hidden = $('#customerListSearch').value.trim() === '';",
  ), '✕ visibility derives from the box value on every render');
});

test('Batch20 CUST3: both mohalla setters restart the archived page at 1', () => {
  const fn = fnSlice(app, 'function renderAreaModuleCards()');
  // Mohalla-card click-through + area-view Customers button: each
  // re-filters both panels, so each resets archivedCurrentPage too.
  assert.equal((fn.match(/archivedCurrentPage = 1;/g) || []).length, 2);
  assert.equal((fn.match(/customerCurrentPage = 1;/g) || []).length, 2);
});

// ---------- 4. New Customers panel name/area ----------
test('Batch20 CUST4: New Customers rows use Urdu display name + canonical area fallback', () => {
  const fn = fnSlice(app, 'function renderNewCustomersPanel()');
  assert.ok(fn.includes(
    '<span class="new-customer-name" dir="auto">${escapeHtml(displayCustomerName(customer, currentAppLanguage()))}</span>',
  ), 'name is the language-aware display name, dir=auto');
  // Batch29 Customers: shared customerAreaDisplayText (mohalla ->
  // area -> zone, placeholder/non-string bahar) + resolveAreaFilter.
  assert.ok(fn.includes(
    "const newCustAreaRaw = customerAreaDisplayText(customer);",
  ), 'area falls back mohalla || area || zone via shared helper');
  assert.ok(fn.includes(
    "const newCustArea = newCustAreaRaw ? (resolveAreaFilter(newCustAreaRaw)?.label ?? newCustAreaRaw) : t('cust_newcust_area_not_set');",
  ), 'area shows the canonical label, not-set only when all three are blank');
  assert.ok(fn.includes('<span class="new-customer-area" dir="auto">${escapeHtml(newCustArea)}</span>'));
  assert.ok(!fn.includes('escapeHtml(customer.name)'), 'raw English name is gone from the panel');
  assert.ok(!fn.includes("customer.mohalla || t('cust_newcust_area_not_set')"), 'mohalla-only area is gone');
});
