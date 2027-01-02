import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSLATIONS, t } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const plan = read('customer-plan.js');

// Priority Add Customer F2 (babar 2026-12-18): the whole form, the
// package group, the duplicate review and every validation message
// speak Urdu + English through t()/data-i18n. Pattern-fake only.

const dialog = index.slice(index.indexOf('id="addCustomerDialog"'),
  index.indexOf('id="networkHealthModal"'));

test('F2: every form label, note, placeholder and button is keyed', () => {
  const keyed = dialog.match(/data-i18n(?:-placeholder|-aria-label)?="[^"]+"/g) ?? [];
  assert.ok(keyed.length >= 55, `expected the whole form keyed, got ${keyed.length}`);
  for (const key of ['addcust_eyebrow', 'addcust_title', 'addcust_draft_restored',
    'addcust_draft_discard', 'addcust_name', 'addcust_name_urdu', 'addcust_cnic',
    'addcust_phone', 'addcust_address', 'addcust_mohalla', 'addcust_zone',
    'addcust_conn_fee', 'addcust_router', 'addcust_router_price',
    'addcust_fiber_meters', 'addcust_splitter_box', 'addcust_splitter_port',
    'addcust_pon_port', 'addcust_rx', 'addcust_onu_polish', 'addcust_mc_cost',
    'addcust_lineman_fee', 'addcust_fiber_rate', 'addcust_service_status',
    'addcust_referred_by', 'addcust_no_referral', 'cancel', 'addcust_submit',
    'addcust_dup_eyebrow', 'addcust_dup_heading', 'addcust_dup_guidance',
    'addcust_dup_list_aria', 'addcust_dup_edit', 'addcust_dup_continue']) {
    assert.ok(dialog.includes(`"${key}"`), `dialog keys ${key}`);
  }
  // No label keeps bare English text next to its optional note.
  assert.ok(!/<label class="field-label" for="newCustomer[A-Za-z]+">[A-Z]/.test(dialog),
    'no unkeyed field label remains');
});

test('F2: 130 new addcust keys in both dictionaries, parity holds', () => {
  const en = Object.keys(TRANSLATIONS.en).filter(k => k.startsWith('addcust_'));
  const ur = Object.keys(TRANSLATIONS.ur).filter(k => k.startsWith('addcust_'));
  assert.equal(en.length, 130);
  assert.deepEqual(en.sort(), ur.sort());
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('64' + '18') /* batch23 +13 keys */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('64' + '18') /* batch23 +13 keys */);
  for (const key of en) {
    assert.ok(TRANSLATIONS.ur[key].trim(), `${key} has Urdu`);
    assert.notEqual(TRANSLATIONS.ur[key], TRANSLATIONS.en[key], `${key} is translated`);
  }
});

test('F2: English wording is byte-identical to the old hardcoded form', () => {
  assert.equal(t('addcust_title', 'en'), 'Add a customer');
  assert.equal(t('addcust_submit', 'en'), 'Check and add customer');
  assert.equal(t('addcust_err_port_range', 'en'),
    'Splitter port must be a whole number from 1 to 16, or leave it empty.');
  assert.equal(t('addcust_err_negative', 'en', { label: t('addcust_lbl_connection_fee', 'en') }),
    'Connection fee cannot be negative. Enter 0 or more, or leave it empty.');
  assert.equal(t('addcust_dup_reason_phone_normalised', 'en'),
    'Phone number matches another customer after normalising the country code (03… / +92… are the same number).');
  assert.equal(t('addcust_plan_hint_none', 'en'),
    'No fee: the customer is saved without a bill (set it later in Customer Info → Edit).');
  assert.ok(dialog.includes('>Check and add customer</button>'), 'static English stays for first paint');
  assert.ok(dialog.includes('placeholder="e.g. 0300 1234567"'), 'phone placeholder unchanged');
});

test('F2: validation, hints, duplicate card and toast ride t() in app.js', () => {
  assert.ok(app.includes('function addCustomerMessage(message)'));
  assert.ok(app.includes('showAddCustomerError(addCustomerMessage(nameValidation.message)'));
  assert.ok(app.includes("t('addcust_err_phone_fallback')"));
  assert.ok(app.includes("t('addcust_err_cnic_fallback')"));
  assert.ok(app.includes("t('addcust_err_port_range')"));
  assert.ok(app.includes("t('addcust_err_negative', null, { label: t(labelKey) })"));
  assert.ok(app.includes('duplicateReasonText(reason)'));
  assert.ok(app.includes("t('addcust_dup_open')"));
  assert.ok(app.includes("t('addcust_toast_added', null, { number: addedCustomer.customerNumber,"));
  assert.ok(app.includes("wirePhoneValidationHelper('#newCustomerPhone','#newCustomerPhoneHint',addCustomerMessage)"));
  assert.ok(app.includes("wireCnicValidationHelper('#newCustomerCnic','#newCustomerCnicHint',addCustomerMessage)"));
  // The profile form hints keep their existing behaviour (no translator).
  assert.ok(app.includes("wirePhoneValidationHelper('#phoneInput','#phoneValidationHint');"));
  assert.ok(app.includes("wireCnicValidationHelper('#cnicInput','#cnicValidationHint');"));
});

test('F2: package group is keyed and re-speaks on language change', () => {
  assert.ok(plan.includes("import { t } from './nav-language.js';"));
  for (const key of ['addcust_plan_heading', 'addcust_plan_note', 'qcpkg_label',
    'addcust_plan_none', 'addcust_monthly_fee', 'addcust_connection_date',
    'addcust_plan_hint_billed', 'addcust_plan_hint_none', 'addcust_plan_err_package',
    'addcust_plan_err_fee', 'addcust_plan_toast_billed', 'addcust_plan_collect_first']) {
    assert.ok(plan.includes(key), `customer-plan keys ${key}`);
  }
  assert.ok(plan.includes("doc.addEventListener('shahdara:language-change', () => updateHint());"));
  assert.ok(!plan.includes('>Package &amp; billing'), 'no hardcoded package heading');
  // The one remaining literal is the inline bill-edit dialog, not Add Customer.
  assert.equal(plan.split("'No package yet / custom fee'").length - 1, 1);
});
