/**
 * batch29-customers.test.js — Batch29 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Placeholder mohalla asal area chhupata tha: {mohalla:'unknown',
 *     area:'BANII'} card/headcount mein Banii magar dropdown/search
 *     se ghayab, "Unknown" option banta tha. Fix: shared
 *     placeholder-aware customerAreaText (area-operations export,
 *     customer-search-filter wala set), customerAreaKey/Matches usi
 *     se, form-validation No-area aur app dropdown wohi;
 *     canonicalMohalla global nahi chhera. Placeholder-only No-area.
 *  2. Zone-only card dikhta tha search nahi: display chain
 *     mohalla||area||zone, magar area search/No-area zone nahi
 *     parhtay thay. Fix: area search zone partial+canonical, No-area
 *     tareef wohi display chain; dropdown/grouping mein zone mohalla
 *     nahi banta.
 *  3. Urdu area search khaali: بنی/محلہ بنی BANII nahi, تھلی THALII
 *     nahi milta tha. Fix: محلہ prefix hata, mojooda Urdu shaklein
 *     (collector/dispute alias + urdu-names) aur
 *     transliterateRomanToUrdu, Arabic fold; nayi spelling nahi
 *     ghari; Urdu stored Roman se milta hai; false-positive guard.
 *  4. Non-string mohalla screen crash: app/form .trim seedha,
 *     mohalla:123 crash; getUniqueCustomerAreas variants alag.
 *     Fix: shared customerAreaText har jagah, unique canonical
 *     dedupe placeholder chhore, record save nahi badalta. Saath
 *     chhota fix: archived-only no-area par dropdown option nahi
 *     banta tha (count sirf active) — ab full roster.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  customerAreaText, customerAreaDisplayText, customerAreaKey,
  customerInArea, customerMatchesAreaFilter, areaFilterKey,
  resolveAreaFilter, isPlaceholderAreaText,
} from '../area-operations.js';
import {
  filterCustomersByArea, getUniqueCustomerAreas, groupAreasWithCounts,
  NO_AREA_FILTER_VALUE,
} from '../form-validation.js';
import {
  customerMatchesSearchField, buildMohallaUserCounts,
} from '../customer-search-filter.js';
import { canonicalMohalla } from '../phase3.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const cust = (id, extra = {}) => ({ id, customerNumber: id, name: `Pattern ${id}`, ...extra });

// ---------- 1. Placeholder mohalla asal area nahi chhupata ----------

test('Batch29 CUST1: unknown/n-a mohalla ke neeche BANII area har jagah milta hai', () => {
  for (const mohalla of ['unknown', 'n/a', 'N/A', 'نامعلوم', 'unknown / tbd', '  Unknown  ']) {
    const customer = cust(1, { mohalla, area: 'BANII' });
    assert.equal(customerAreaText(customer), 'BANII', mohalla);
    assert.equal(customerAreaDisplayText(customer), 'BANII', mohalla);
    assert.equal(customerAreaKey(customer), 'banii', mohalla);
    assert.equal(customerMatchesAreaFilter(customer, 'bani'), true, mohalla);
    assert.equal(customerMatchesSearchField(customer, 'area', 'BANII'), true, mohalla);
    assert.deepEqual(filterCustomersByArea([customer], 'Banii').map((c) => c.id), [1], mohalla);
    assert.deepEqual(filterCustomersByArea([customer], NO_AREA_FILTER_VALUE), [], mohalla);
  }
  // Headcount card aur dropdown grouping bhi Banii, "Unknown" nahi.
  const roster = [cust(1, { mohalla: 'unknown', area: 'BANII' }), cust(2, { mohalla: 'Bani' })];
  assert.deepEqual(buildMohallaUserCounts(roster).map((r) => [r.key, r.label, r.count]),
    [['banii', 'Banii', 2]]);
  assert.deepEqual(groupAreasWithCounts(roster), [{ value: 'BANII', count: 2, displayLabel: 'BANII', label: 'BANII (2)' }]);
  assert.deepEqual(getUniqueCustomerAreas(roster), ['BANII']);
});

test('Batch29 CUST1: placeholder-only customer No-area hai, Unknown option nahi', () => {
  const roster = [
    cust(1, { mohalla: 'unknown' }),
    cust(2, { mohalla: 'n/a', area: 'نامعلوم' }),
    cust(3, { mohalla: 'BANII' }),
  ];
  assert.equal(customerAreaText(roster[0]), '');
  assert.equal(customerAreaKey(roster[0]), null);
  assert.deepEqual(filterCustomersByArea(roster, NO_AREA_FILTER_VALUE).map((c) => c.id), [1, 2]);
  assert.deepEqual(getUniqueCustomerAreas(roster), ['BANII']);
  assert.deepEqual(groupAreasWithCounts(roster).map((g) => g.value), ['BANII']);
  assert.deepEqual(buildMohallaUserCounts(roster).map((r) => r.key), ['banii']);
  // Placeholder query kisi ko nahi dhoondti.
  assert.equal(customerMatchesAreaFilter(roster[2], 'unknown'), false);
  assert.equal(areaFilterKey('unknown'), null);
  assert.equal(resolveAreaFilter('n/a'), null);
  assert.equal(isPlaceholderAreaText('unknown'), true);
  assert.equal(isPlaceholderAreaText('BANII'), false);
  // canonicalMohalla global nahi chhera gaya.
  assert.equal(canonicalMohalla('unknown')?.label, 'Unknown');
  // Sentinel spelling asal area hi rehti hai (Plan L pin barqarar).
  assert.deepEqual(
    filterCustomersByArea([{ id: 9, mohalla: NO_AREA_FILTER_VALUE }, cust(10)], NO_AREA_FILTER_VALUE)
      .map((c) => c.id),
    [10],
  );
});

// ---------- 2. Zone-only: search milta hai, grouping nahi banta ----------

test('Batch29 CUST2: zone-only customer area search mein partial+canonical milta hai', () => {
  const zoneOnly = cust(1, { zone: 'BANII' });
  assert.equal(customerMatchesAreaFilter(zoneOnly, 'bani'), true);
  assert.equal(customerMatchesAreaFilter(zoneOnly, 'BANII'), true);
  assert.equal(customerMatchesSearchField(zoneOnly, 'area', 'ban'), true);
  const named = cust(2, { mohalla: '', area: '', zone: 'North Pattern' });
  assert.equal(customerMatchesAreaFilter(named, 'nor'), true);
  assert.equal(customerMatchesAreaFilter(named, 'north pattern'), true);
  assert.equal(customerMatchesAreaFilter(named, 'south'), false);
  // Placeholder mohalla/area ke neeche zone bhi display chain hai.
  const underPlaceholder = cust(3, { mohalla: 'unknown', area: 'n/a', zone: 'THALII' });
  assert.equal(customerAreaDisplayText(underPlaceholder), 'THALII');
  assert.equal(customerMatchesAreaFilter(underPlaceholder, 'thali'), true);
});

test('Batch29 CUST2: zone No-area nahi, magar dropdown/grouping/key mein mohalla nahi banta', () => {
  const roster = [cust(1, { zone: 'BANII' }), cust(2, { mohalla: 'THALII' }), cust(3, {})];
  assert.equal(customerAreaText(roster[0]), '');
  assert.equal(customerAreaKey(roster[0]), null);
  assert.equal(customerInArea(roster[0], 'banii'), false);
  assert.deepEqual(filterCustomersByArea(roster, 'BANII'), []);
  assert.deepEqual(filterCustomersByArea(roster, NO_AREA_FILTER_VALUE).map((c) => c.id), [3]);
  assert.deepEqual(getUniqueCustomerAreas(roster), ['THALII']);
  assert.deepEqual(groupAreasWithCounts(roster).map((g) => g.value), ['THALII']);
  assert.deepEqual(buildMohallaUserCounts(roster).map((r) => r.key), ['thalii']);
});

// ---------- 3. Urdu area search ----------

test('Batch29 CUST3: Urdu query Roman mohalla ko milti hai, محلہ prefix aur Arabic fold samet', () => {
  const banii = cust(1, { mohalla: 'BANII' });
  for (const query of ['بنی', 'محلہ بنی', 'بني', 'محله بنی', 'بانیی']) {
    assert.equal(customerMatchesAreaFilter(banii, query), true, query);
    assert.equal(customerMatchesSearchField(banii, 'area', query), true, query);
  }
  assert.equal(customerMatchesAreaFilter(cust(2, { mohalla: 'THALII' }), 'تھلی'), true);
  assert.equal(customerMatchesAreaFilter(cust(3, { mohalla: 'KISHTII' }), 'کشتی'), true);
  assert.equal(customerMatchesAreaFilter(cust(4, { mohalla: 'CHAMYAAA' }), 'چمیا'), true);
  assert.equal(customerMatchesAreaFilter(cust(4, { mohalla: 'CHAMYAAA' }), 'چمیہ'), true);
  assert.equal(customerMatchesAreaFilter(cust(5, { mohalla: 'PULL SIDE' }), 'پل'), true);
  // Zone par bhi Urdu search wohi qaida.
  assert.equal(customerMatchesAreaFilter(cust(6, { zone: 'BANII' }), 'بنی'), true);
  // Selection/filter bhi Urdu spelling samajhta hai.
  assert.equal(areaFilterKey('محلہ بنی'), 'banii');
  assert.deepEqual(resolveAreaFilter('بنی'),
    { key: 'banii', label: 'Banii', stored: 'BANII', canonical: true });
  assert.deepEqual(filterCustomersByArea([banii], 'بنی').map((c) => c.id), [1]);
});

test('Batch29 CUST3: Urdu stored Roman query se milta hai aur ek hi mohalla gina jata hai', () => {
  const urduStored = cust(1, { mohalla: 'بنی' });
  assert.equal(customerAreaKey(urduStored), 'banii');
  assert.equal(customerMatchesAreaFilter(urduStored, 'bani'), true);
  assert.equal(customerMatchesAreaFilter(urduStored, 'ban'), true);
  assert.equal(customerMatchesAreaFilter(cust(2, { mohalla: 'محلہ بنی' }), 'BANII'), true);
  const roster = [urduStored, cust(3, { mohalla: 'BANII' })];
  assert.deepEqual(buildMohallaUserCounts(roster).map((r) => [r.key, r.count]), [['banii', 2]]);
  assert.deepEqual(getUniqueCustomerAreas(roster).length, 1);
  assert.deepEqual(filterCustomersByArea(roster, 'Banii').map((c) => c.id), [1, 3]);
});

test('Batch29 CUST3: false-positive guard — exact Urdu alias sirf apna mohalla', () => {
  // بنیادی (basic) BANII nahi, aur بنی query بنیادی stored ko nahi kheenchti.
  assert.equal(customerMatchesAreaFilter(cust(1, { mohalla: 'BANII' }), 'بنیادی'), false);
  assert.equal(customerMatchesAreaFilter(cust(2, { mohalla: 'بنیادی' }), 'بنی'), false);
  // پل (Pull Side) پلالیہ ko nahi kheenchta.
  assert.equal(customerMatchesAreaFilter(cust(3, { mohalla: 'PALALIYAA' }), 'پل'), false);
  // Generic محلہ akela aur placeholder Urdu kisi ko nahi dhoondtay.
  assert.equal(customerMatchesAreaFilter(cust(4, { mohalla: 'BANII' }), 'محلہ'), false);
  assert.equal(customerMatchesAreaFilter(cust(4, { mohalla: 'BANII' }), 'نامعلوم'), false);
  // Doosra mohalla Urdu query se nahi milta.
  assert.equal(customerMatchesAreaFilter(cust(5, { mohalla: 'THALII' }), 'بنی'), false);
});

// ---------- 4. Non-string mohalla crash nahi, unique canonical dedupe ----------

test('Batch29 CUST4: non-string mohalla ke neeche asal area, crash kahin nahi', () => {
  for (const mohalla of [123, true, {}, ['BANII'], null, undefined]) {
    const customer = cust(1, { mohalla, area: 'BANII' });
    assert.equal(customerAreaText(customer), 'BANII');
    assert.equal(customerAreaKey(customer), 'banii');
    assert.equal(customerMatchesAreaFilter(customer, 'bani'), true);
    assert.deepEqual(filterCustomersByArea([customer], 'Banii').map((c) => c.id), [1]);
    assert.deepEqual(getUniqueCustomerAreas([customer]), ['BANII']);
    assert.deepEqual(groupAreasWithCounts([customer]).map((g) => g.count), [1]);
  }
  // Sirf non-string mohalla: No-area, koi option/group nahi.
  const damaged = cust(2, { mohalla: 123 });
  assert.equal(customerAreaDisplayText(damaged), '');
  assert.deepEqual(filterCustomersByArea([damaged], NO_AREA_FILTER_VALUE).map((c) => c.id), [2]);
  assert.deepEqual(getUniqueCustomerAreas([damaged]), []);
  assert.deepEqual(groupAreasWithCounts([damaged]), []);
  assert.deepEqual(buildMohallaUserCounts([damaged]), []);
  // Throwing getter bhi screen nahi girata, area phir bhi milta hai.
  const throwing = { id: 3, area: 'BANII' };
  Object.defineProperty(throwing, 'mohalla', { get() { throw new Error('damaged'); } });
  assert.equal(customerAreaText(throwing), 'BANII');
  // Record save nahi badalta.
  const record = cust(4, { mohalla: 123, area: 'BANII', zone: 'North Pattern' });
  const before = JSON.stringify(record);
  customerAreaText(record); customerAreaDisplayText(record);
  customerMatchesAreaFilter(record, 'بنی'); getUniqueCustomerAreas([record]);
  assert.equal(JSON.stringify(record), before);
});

test('Batch29 CUST4: getUniqueCustomerAreas canonical dedupe, placeholder chhore, pehli spelling barqarar', () => {
  const roster = [
    cust(1, { mohalla: 'BANI' }), cust(2, { mohalla: 'BANII' }),
    cust(3, { mohalla: 'MOHALLA BANI' }), cust(4, { mohalla: 'بنی' }),
    cust(5, { mohalla: 'unknown', area: 'THALII' }), cust(6, { mohalla: 'n/a' }),
    cust(7, { zone: 'SODAA' }), cust(8, { mohalla: 123 }),
  ];
  assert.deepEqual(getUniqueCustomerAreas(roster), ['THALII', 'BANI']);
  // Grouping bhi variants ek saath ginti hai.
  assert.deepEqual(groupAreasWithCounts(roster.slice(0, 4)),
    [{ value: 'BANI', count: 4, displayLabel: 'BANI', label: 'BANI (4)' }]);
});

test('Batch29 CUST4: app card/dropdown shared rule par, archived-only no-area option full roster se', () => {
  const app = read('app.js');
  assert.ok(app.includes('const mohallaRaw = customerAreaDisplayText(customer);'),
    'card display chain shared helper se');
  assert.ok(app.includes('const newCustAreaRaw = customerAreaDisplayText(customer);'),
    'new-customer area shared helper se');
  assert.ok(app.includes('groupAreasWithCounts(state.customers, c => customerAreaText(c)'),
    'dropdown placeholder-aware area text se');
  assert.ok(app.includes('const noAreaCount = state.customers.filter(c => !customerAreaDisplayText(c)).length;'),
    'no-area count full roster (archived-only bhi option banay), display chain par');
  assert.ok(!app.includes("activeCustomers.filter(c => !(c.mohalla || c.area || '').trim())"),
    'purana active-only .trim count nahi raha');
  assert.ok(!app.includes("(customer.mohalla || customer.area || customer.zone || '').trim()"),
    'purana seedha .trim display chain nahi raha');
});
