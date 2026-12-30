/**
 * batch30-customers.test.js — Batch30 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Urdu mode mein mohalla Roman: dropdown/summary/chip/New
 *     panel/card sab Roman label dikhatay thay, halanke Urdu
 *     shaklein app mein mojood hain (بنی، تھلی). Fix: shared
 *     areaDisplayLabel(raw, lang) — mojooda spelling hi, nayi
 *     nahi ghari (بانیی ghalat); custom/Urdu-stored jaisa hai;
 *     option VALUE Roman canonical, label alag field; English
 *     byte-identical.
 *  2. Area chain table/CSV/sort/profile raw mohalla||area parhti
 *     thi: {mohalla:'unknown',area:'BANII'} table/CSV Unknown,
 *     {mohalla:123} 123, sort block bikhra. Fix: shared
 *     customerAreaText/customerAreaDisplayText + resolveAreaFilter
 *     label; table mein zone fallback, CSV/sort/grouping mein
 *     zone mohalla nahi banta (Batch29 qaida).
 *  3. Archived + service status canonical: archived:'false'/'no'/
 *     '0' partition/CSV/payment mein archived, profile sirf
 *     true/'true'. Fix: isArchivedCustomer har jagah +
 *     profileArchiveLabel wohi qaida. Service 'Active'/' active '
 *     profile Active magar card/table/CSV Not set. Fix:
 *     profile-labels canonical reader shared; 'online' synonym
 *     nahi ghara, unknown Not set. (core filter + profile-ui
 *     Due/integrator slot ke hain, yahan nahi chheray.)
 *  4. Voided profile surface ===true: voided:'yes' satar zinda
 *     Edit/Delete/Void/WhatsApp ke saath. Fix: isVoidedPayment
 *     history row/VOID badge/draft/dobara-void rok par.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  areaDisplayLabel, customerAreaText, customerAreaDisplayText,
  resolveAreaFilter,
} from '../area-operations.js';
import {
  groupAreasWithCounts, sortCustomerRoster,
  renderCustomerTableRowMarkup, generateCustomerRosterCsv,
} from '../form-validation.js';
import {
  canonicalServiceStatus, isArchivedFlag, profileArchiveLabel,
  manualServiceStatusBareLabel,
} from '../profile-labels.js';
import { isArchivedCustomer } from '../core.js';
import { isVoidedPayment } from '../payment-void-audit.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const cust = (id, extra = {}) => ({
  id, customerNumber: id, name: `Pattern ${id}`, bills: [], ...extra,
});

// ---------- 1. Urdu area label ----------

test('Batch30 CUST1: Urdu label mojooda spelling hai, English canonical label', () => {
  const cases = [
    ['BANII', 'Banii', 'بنی'],
    ['Bani', 'Banii', 'بنی'],
    ['MOHALLA BANI', 'Banii', 'بنی'],
    ['THALII', 'Thalii', 'تھلی'],
    ['KISHTII', 'Kishtii', 'کشتی'],
    ['CHAMYAAA', 'Chamyaaa', 'چمیا'],
    ['PALALIYAA', 'Palaliyaa', 'پلالیہ'],
    ['CHARYAA', 'Charyaa', 'چڑیہ'],
    ['BARRIAN', 'Barrian', 'بریاں'],
    ['MALLA', 'Malla', 'ملہ'],
    ['NAKAR', 'Nakar', 'نکر'],
    ['SODAA', 'Sodaa', 'سوڈا'],
    ['CHUDRIYAA', 'Mohalla Chudriyaa', 'چوڑیہ'],
    ['MOHALLA CHUDRIYAA', 'Mohalla Chudriyaa', 'چوڑیہ'],
    ['PULL SIDE', 'Pull Side', 'پل'],
  ];
  for (const [raw, en, ur] of cases) {
    assert.equal(areaDisplayLabel(raw, 'en'), en, raw);
    assert.equal(areaDisplayLabel(raw, 'ur'), ur, raw);
    assert.equal(areaDisplayLabel(raw, 'ur-PK'), ur, raw);
  }
  // Nayi spelling kabhi nahi ghari jati.
  assert.notEqual(areaDisplayLabel('BANII', 'ur'), 'بانیی');
});

test('Batch30 CUST1: custom aur Urdu-stored jaisa hai waisa, placeholder khaali', () => {
  // Urdu-stored Urdu mode mein bilkul waisa; English canonical.
  assert.equal(areaDisplayLabel('بنی', 'ur'), 'بنی');
  assert.equal(areaDisplayLabel('محلہ بنی', 'ur'), 'محلہ بنی');
  assert.equal(areaDisplayLabel('بنی', 'en'), 'Banii');
  // Jis mohallay ki Urdu shakl app mein nahi, woh Roman hi rehta
  // hai — transliteration gharr kar nahi di jati.
  assert.equal(areaDisplayLabel('GANGALL', 'ur'), 'Gangall');
  assert.equal(areaDisplayLabel('JABBIYAA', 'ur'), 'Jabbiyaa');
  assert.equal(areaDisplayLabel('Orient School', 'ur'), 'Orient School');
  assert.equal(areaDisplayLabel('HAWELI', 'ur'), 'Haweli');
  // Placeholder / non-string koi jagah nahi.
  for (const raw of ['unknown', 'n/a', 'نامعلوم', '', '   ', 123, null, undefined, {}]) {
    assert.equal(areaDisplayLabel(raw, 'ur'), '', String(raw));
    assert.equal(areaDisplayLabel(raw, 'en'), '', String(raw));
  }
});

test('Batch30 CUST1: dropdown VALUE Roman canonical, label Urdu; English byte-identical', () => {
  const roster = [
    cust(1, { mohalla: 'BANII' }), cust(2, { mohalla: 'Bani' }),
    cust(3, { mohalla: 'THALII' }), cust(4, { zone: 'BANII' }),
  ];
  const areaOf = (c) => customerAreaText(c);
  const keyOf = (raw) => resolveAreaFilter(raw)?.key ?? raw.toLowerCase();
  const displayOf = (raw) => resolveAreaFilter(raw)?.label ?? raw;
  const en = groupAreasWithCounts(roster, areaOf, keyOf, displayOf, 'en');
  assert.deepEqual(en.map((g) => [g.value, g.displayLabel, g.label, g.count]), [
    ['Thalii', 'Thalii', 'Thalii (1)', 1],
    ['Banii', 'Banii', 'Banii (2)', 2],
  ]);
  const ur = groupAreasWithCounts(roster, areaOf, keyOf, displayOf, 'ur');
  assert.deepEqual(ur.map((g) => [g.value, g.displayLabel, g.label, g.count]), [
    ['Thalii', 'تھلی', 'تھلی (1)', 1],
    ['Banii', 'بنی', 'بنی (2)', 2],
  ]);
  // Default (bina lang) purani shakl: label "Name (N)".
  const dflt = groupAreasWithCounts(roster);
  assert.deepEqual(dflt.map((g) => g.label), ['THALII (1)', 'BANII (2)']);
  // App dropdown lang deta hai, value Roman hi rehta hai.
  assert.ok(app.includes('raw => resolveAreaFilter(raw)?.label ?? raw, currentAppLanguage())'));
  // Card / New panel / summary / export scope wohi label parhtay hain.
  assert.ok(app.includes('const mohallaPart = areaDisplayLabel(mohallaRaw, currentAppLanguage());'));
  assert.ok(app.includes('areaDisplayLabel(newCustAreaRaw, currentAppLanguage())'));
  assert.equal(
    app.split('areaDisplayLabel(customerAreaFilter, currentAppLanguage())').length - 1, 2,
    'summary + export scope dono');
});

// ---------- 2. Area chain table/CSV/sort/profile ----------

test('Batch30 CUST2: table placeholder/non-string ke neeche asal area, zone fallback', () => {
  const row = (c) => renderCustomerTableRowMarkup(c, { selectedBillingMonth: '2026-12' });
  assert.match(row(cust(1, { mohalla: 'unknown', area: 'BANII' })), /col-area">Banii</);
  assert.match(row(cust(2, { mohalla: 123, area: 'THALII' })), /col-area">Thalii</);
  assert.match(row(cust(3, { mohalla: 'n/a', zone: 'BANII' })), /col-area">Banii</);
  assert.match(row(cust(4, { mohalla: 'unknown' })), /col-area">—</);
  assert.doesNotMatch(row(cust(5, { mohalla: 123 })), /col-area">123</);
  assert.doesNotMatch(row(cust(6, { mohalla: 'unknown', area: 'BANII' })), /Unknown/);
});

test('Batch30 CUST2: CSV area shared chain, zone apnay column mein mohalla nahi banta', () => {
  const csv = generateCustomerRosterCsv([
    cust(1, { mohalla: 'unknown', area: 'BANII' }),
    cust(2, { mohalla: 123, area: 'THALII', zone: 'BANII' }),
    cust(3, { zone: 'BANII' }),
    cust(4, { mohalla: 'بنی' }),
  ], { billingMonth: '2026-12' });
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n').slice(1);
  const cells = lines.map((line) => line.split('","').map((c) => c.replace(/^"|"$/g, '')));
  assert.deepEqual(cells.map((c) => [c[4], c[5]]), [
    ['Banii', ''],
    ['Thalii', 'BANII'],
    ['', 'BANII'],
    ['Banii', ''],
  ]);
});

test('Batch30 CUST2: mohalla sort block placeholder/Urdu/non-string par nahi bikharata', () => {
  const roster = [
    cust(1, { mohalla: 'BANII' }),
    cust(2, { mohalla: 'unknown', area: 'BANII' }),
    cust(3, { mohalla: 'بنی' }),
    cust(4, { mohalla: 'CHARYAA' }),
    cust(5, { mohalla: 123, area: 'CHARYAA' }),
    cust(6, { zone: 'CHARYAA' }),
    cust(7, {}),
  ];
  const asc = sortCustomerRoster(roster, { sortBy: 'mohalla-asc' }).map((c) => c.id);
  assert.deepEqual(asc, [4, 5, 1, 2, 3, 6, 7]);
  // Desc purana rawaiya barqarar: khaali area pehle, phir ulta
  // numbered block (Banii block Charyaa se pehle, andar number desc).
  const desc = sortCustomerRoster(roster, { sortBy: 'mohalla-desc' }).map((c) => c.id);
  assert.deepEqual(desc, [7, 6, 3, 2, 1, 5, 4]);
});

test('Batch30 CUST2: profile header/info shared chain parhtay hain', () => {
  assert.ok(app.includes(
    'const detailMohalla = areaDisplayLabel(customerAreaDisplayText(customer), currentAppLanguage());'));
  assert.ok(app.includes(
    "[t('prof_field_area'), profileEmptyText(areaDisplayLabel(customerAreaText(customer), currentAppLanguage()))]"));
  assert.ok(!app.includes('profileEmptyText(customer.mohalla)'));
  // Chain ki asal qeemat: placeholder ke neeche area, zone sirf display mein.
  const c = cust(1, { mohalla: 'unknown', area: 'BANII', zone: 'THALII' });
  assert.equal(customerAreaText(c), 'BANII');
  assert.equal(customerAreaDisplayText(c), 'BANII');
  assert.equal(customerAreaText(cust(2, { zone: 'BANII' })), '');
  assert.equal(customerAreaDisplayText(cust(2, { zone: 'BANII' })), 'BANII');
});

// ---------- 3. Archived + service status canonical ----------

test('Batch30 CUST3: archived reader har jagah ek — false/no/0 zinda, yes/1 archived', () => {
  for (const v of [false, 'false', 'no', '0', 0, '', null, undefined, 'FALSE', ' No ']) {
    assert.equal(isArchivedFlag(v), false, String(v));
    assert.equal(isArchivedCustomer({ archived: v }), false, String(v));
  }
  for (const v of [true, 1, 'true', '1', 'yes', ' TRUE ', 'Yes']) {
    assert.equal(isArchivedFlag(v), true, String(v));
    assert.equal(isArchivedCustomer({ archived: v }), true, String(v));
  }
  // Profile badge wohi qaida: 'false' Active, 'yes' Archived.
  assert.match(profileArchiveLabel('false'), /Active/);
  assert.match(profileArchiveLabel('no'), /Active/);
  assert.match(profileArchiveLabel('yes'), /Archived/);
  assert.match(profileArchiveLabel(1), /Archived/);
  // Partition / total / badge / payment rok app mein canonical.
  assert.ok(app.includes('let active = filtered.filter(customer => !isArchivedCustomer(customer));'));
  assert.ok(app.includes('let archived = filtered.filter(customer => isArchivedCustomer(customer));'));
  assert.ok(app.includes('state.customers.filter(customer => isArchivedCustomer(customer)).length'));
  assert.ok(app.includes("if (isArchivedCustomer(customer)) { toast('Archived customers cannot receive payments."));
  assert.ok(app.includes('profileArchiveLabel(customer.archived, isArchivedCustomer(customer)'));
  assert.ok(app.includes("$('#archiveCustomerButton').hidden = isArchivedCustomer(customer);"));
  assert.ok(app.includes("$('#unarchiveCustomerButton').hidden = !isArchivedCustomer(customer);"));
});

test('Batch30 CUST3: CSV Archived canonical — false par No, date/reason khaali', () => {
  const csv = generateCustomerRosterCsv([
    cust(1, { archived: 'false', archivedAt: '2026-01-01', disconnectReason: 'pattern' }),
    cust(2, { archived: 'yes', archivedAt: '2026-02-02', disconnectReason: 'moved' }),
    cust(3, { archived: '0', archivedAt: '2026-03-03', disconnectReason: 'pattern' }),
    cust(4, { archived: 1, archivedAt: '2026-04-04', disconnectReason: 'gone' }),
  ], { billingMonth: '2026-12' });
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n').slice(1);
  const tail = lines.map((line) => line.split('","').slice(-3)
    .map((c) => c.replace(/^"|"$/g, '')));
  assert.deepEqual(tail, [
    ['No', '', ''],
    ['Yes', '2026-02-02', 'moved'],
    ['No', '', ''],
    ['Yes', '2026-04-04', 'gone'],
  ]);
  // Password kabhi export nahi hota.
  assert.doesNotMatch(csv, /password/i);
});

test('Batch30 CUST3: service status canonical reader card/table/CSV/profile ek', () => {
  for (const v of ['active', 'Active', ' active ', 'ACTIVE']) {
    assert.equal(canonicalServiceStatus(v), 'active', v);
  }
  for (const v of ['offline', 'OFFLINE', ' Offline ']) {
    assert.equal(canonicalServiceStatus(v), 'offline', v);
  }
  for (const v of ['not-set', 'not_set', 'Not chosen', 'unknown', 'n/a']) {
    assert.equal(canonicalServiceStatus(v), 'not-set', v);
  }
  // 'online' synonym nahi ghara gaya; unknown null = Not set.
  for (const v of ['online', 'connected', '', null, undefined, 123, {}]) {
    assert.equal(canonicalServiceStatus(v), null, String(v));
  }
  assert.match(manualServiceStatusBareLabel(' Active '), /Active/);
  // Table: ' Active ' Active pill, canonical class.
  const row = renderCustomerTableRowMarkup(
    cust(1, { serviceStatus: ' Active ' }), { selectedBillingMonth: '2026-12' });
  assert.match(row, /service-active/);
  assert.doesNotMatch(row, /service- Active /);
  const rowOnline = renderCustomerTableRowMarkup(
    cust(2, { serviceStatus: 'online' }), { selectedBillingMonth: '2026-12' });
  assert.match(rowOnline, /service-not-set/);
  // CSV wohi.
  const csv = generateCustomerRosterCsv([
    cust(1, { serviceStatus: ' Active ' }),
    cust(2, { serviceStatus: 'online' }),
    cust(3, { serviceStatus: 'OFFLINE' }),
  ], { billingMonth: '2026-12' });
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n').slice(1);
  assert.deepEqual(lines.map((l) => l.split('","')[9]), ['Active', 'Not set', 'Offline']);
  // Card app mein wohi reader.
  assert.ok(app.includes(
    "const serviceStatus = canonicalServiceStatus(customer.serviceStatus) ?? 'not-set';"));
});

// ---------- 4. Voided profile surface ----------

test('Batch30 CUST4: voided yes/1 har profile surface par voided hai', () => {
  for (const v of [true, 1, 'true', 'yes', '1', 'voided']) {
    assert.equal(isVoidedPayment({ voided: v }), true, String(v));
  }
  for (const v of [false, 'false', 'no', '0', undefined, null]) {
    assert.equal(isVoidedPayment({ voided: v }), false, String(v));
  }
  // History row, VOID badge, dono draft, dobara-void rok — sab
  // shared reader; naam-zada regions mein ===true nahi bacha.
  assert.ok(app.includes('if (isVoidedPayment(payment)) {\n        return `<li class="payment-row payment-row-voided"'));
  assert.ok(app.includes('if (!isVoidedPayment(payment)) return \'\';'));
  assert.ok(app.includes('voided: isVoidedPayment(payment),'));
  assert.ok(app.includes('voided:isVoidedPayment(payment),'));
  assert.ok(app.includes(
    "if (isVoidedPayment(payment)) { toast('This payment is already voided.'); return; }"));
});
