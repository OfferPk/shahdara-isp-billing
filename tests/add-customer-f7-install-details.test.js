import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSLATIONS, t } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const css = read('ui-feedback.css');

// Priority Add Customer F7 (babar 2026-12-19): the twelve optional
// install/tech fields sit behind one closed-by-default disclosure so
// the daily form stays short. Pattern-fake only, no customer data.

const TECH_IDS = ['newCustomerConnectionFee', 'newCustomerRouterModel',
  'newCustomerRouterPrice', 'newCustomerFiberMeters', 'newCustomerSplitterBox',
  'newCustomerSplitterPort', 'newCustomerOltPonPort', 'newCustomerLastRxDbm',
  'newCustomerOnuConnectorType', 'newCustomerMediaConverterCost',
  'newCustomerLinemanInstallFee', 'newCustomerFiberPerMeterRate'];

test('F7: twelve tech fields inside one closed details, order kept', () => {
  const open = index.indexOf('<details id="newCustomerInstallDetails"');
  const close = index.indexOf('</details>', open);
  assert.ok(open > 0 && close > open, 'details wraps the tech fields');
  assert.ok(!index.slice(open, index.indexOf('>', open)).includes('open'),
    'closed by default');
  let last = open;
  for (const id of TECH_IDS) {
    const at = index.indexOf(`id="${id}"`);
    assert.ok(at > last && at < close, `${id} inside details in order`);
    last = at;
  }
  for (const id of ['newCustomerName', 'newCustomerZone',
    'newCustomerServiceStatus', 'newCustomerReferredBy']) {
    const at = index.indexOf(`id="${id}"`);
    assert.ok(at < open || at > close, `${id} stays outside the disclosure`);
  }
});

test('F7: summary reuses bulk-tools pattern, 52px row, badge present', () => {
  assert.ok(index.includes('class="cust-bulk-tools-summary cust-stack-summary add-install-summary"'));
  assert.ok(index.includes('data-i18n="addcust_install_details"'));
  assert.ok(index.includes('data-i18n="addcust_install_details_note"'));
  assert.ok(index.includes('id="newCustomerInstallBadge" class="add-install-badge" hidden'));
  assert.match(css, /\.add-install-summary \{ min-height: 52px; font-size: var\(--text-sm\)/);
  assert.match(css, /\.add-install-summary \{[^}]*scroll-margin-top: var\(--space-3\)/);
  assert.match(css, /\.add-install-fields \{ display: grid; gap: 7px/);
  assert.match(css, /\.add-install-badge \{[^}]*background: var\(--ds-brand\); color: var\(--white\)/);
});

test('F7: Save and Cancel share the full sticky bar, 14px wrap', () => {
  assert.match(css, /\.add-customer-actions > button \{ flex: 1 1 0;/);
  assert.match(css, /\.add-customer-actions > button:last-child \{ flex: 1\.6 1 0; \}/);
  assert.match(css, /\.add-customer-actions > button \{ flex: 1 1 0; font-size: var\(--text-sm\); white-space: normal/);
});

test('F7: error inside closed details opens it before focus', () => {
  const start = app.indexOf('function showAddCustomerError');
  const body = app.slice(start, app.indexOf('function clearAddCustomerError', start));
  const openAt = body.indexOf("field.closest('details:not([open])')");
  const focusAt = body.indexOf('field.focus()');
  assert.ok(openAt > 0 && openAt < focusAt, 'details opens before focus');
  assert.ok(body.includes('closedDetails.open = true'));
  assert.ok(body.includes("field.scrollIntoView({ block: 'center' })"));
  assert.ok(body.includes("field.setAttribute('aria-invalid', 'true')"));
});

test('F7: badge sync, draft auto-open, reset and discard close it', () => {
  assert.ok(app.includes('function syncAddInstallDetails({ openIfFilled = false } = {})'));
  assert.ok(app.includes("t('addcust_install_details_filled', null, { count: filled })"));
  assert.ok(app.includes('badge.hidden = filled === 0'));
  assert.ok(app.includes('if (openIfFilled && filled > 0) details.open = true'));
  assert.ok((app.match(/syncAddInstallDetails\(\{ openIfFilled: true \}\)/g) ?? []).length >= 2,
    'opener restore and draft onRestore both auto-open');
  assert.ok((app.match(/resetAddInstallDetails\(\)/g) ?? []).length >= 3,
    'opener reset and discard both close and clear');
  assert.ok(app.includes('syncAddInstallDetails(); // F7: badge wording follows the language'),
    'badge wording follows the language');
  for (const id of TECH_IDS) assert.ok(app.includes(`'${id}'`), `badge counts ${id}`);
});

test('F7: three install-details keys in both dictionaries, parity holds', () => {
  for (const key of ['addcust_install_details', 'addcust_install_details_note',
    'addcust_install_details_filled']) {
    assert.ok(TRANSLATIONS.en[key], `${key} EN`);
    assert.ok(TRANSLATIONS.ur[key], `${key} UR`);
    assert.notEqual(TRANSLATIONS.ur[key], TRANSLATIONS.en[key], `${key} translated`);
  }
  assert.equal(t('addcust_install_details', 'en'), 'Installation details');
  assert.equal(t('addcust_install_details_filled', 'en', { count: 3 }), '3 filled');
  assert.equal(t('addcust_install_details_filled', 'ur', { count: 3 }), '3 بھرے ہوئے');
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('64' + '18') /* batch23 +13 keys */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('64' + '18') /* batch23 +13 keys */);
});
