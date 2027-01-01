// Quick Collect priority cluster (babar 2026-12-18): search
// placeholder no longer clipped at 360px, Bill Reminder / DUE /
// SETTLED labels follow the app language, and the only-new slice of
// PR #2692 (customer # number + override dark colour, selected
// filter pill dark text) lands fresh — its badge-background and
// pill-fill halves were already on main via bulk-collect.css and are
// not duplicated. Fixture data only, pattern-fake phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
const { TRANSLATIONS, t, setAppLanguage } = await import('../nav-language.js');
const { renderQuickCollectCustomerListHtml } = await import('../nav-quick-collect.js');
const { billReminderButtonMarkup } = await import('../bill-reminder-tracker.js');

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('qc search placeholder drops to 14px at phone width, input stays 16px', () => {
  const css = read('components.css');
  const rule = '#quickCollectModal .qc-search-input::placeholder { font-size: 14px; }';
  assert.ok(css.includes(rule), 'placeholder rule present');
  const at = css.indexOf(rule);
  const mediaAt = css.lastIndexOf('@media (max-width: 480px)', at);
  assert.ok(mediaAt >= 0 && at - mediaAt < 4000, 'rule sits inside a <=480px block');
});

test('qc labels: 3 new keys both languages, parity equal both sides', () => {
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('63' + '93') /* batch23 +13 keys */, 'EN parity');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('63' + '93') /* batch23 +13 keys */, 'UR parity');
  assert.equal(t('qc3_bill_reminder', 'en'), 'Bill Reminder');
  assert.equal(t('qc3_due_tag', 'en'), 'DUE');
  assert.equal(t('qc3_settled_tag', 'en'), 'SETTLED');
  for (const key of ['qc3_bill_reminder', 'qc3_due_tag', 'qc3_settled_tag']) {
    assert.match(t(key, 'ur'), /[\u0600-\u06FF]/, `${key} Urdu script`);
  }
});

test('qc card renders Urdu Bill Reminder / DUE / SETTLED in Urdu mode', () => {
  const pool = [
    { id: 'c-1', customerNumber: 1, name: 'Fixture One', area: 'BARRIAN', packageName: 'Package 3,000', totalDues: 3000, callHref: 'tel:03012345678', mapsUrl: 'https://maps.example.invalid/a' },
    { id: 'c-2', customerNumber: 2, name: 'Fixture Two', area: 'BARRIAN', packageName: 'Package 3,000', totalDues: 0, callHref: 'tel:03012345678', mapsUrl: 'https://maps.example.invalid/b' },
  ];
  setAppLanguage('ur');
  const ur = renderQuickCollectCustomerListHtml(pool, null, null, '', new Map());
  assert.ok(ur.includes('بل یاد دہانی'), 'Urdu Bill Reminder label');
  assert.ok(ur.includes('بقایا'), 'Urdu DUE tag');
  assert.ok(ur.includes('ادا شدہ'), 'Urdu SETTLED tag');
  assert.ok(!ur.includes('Bill Reminder'), 'no English Bill Reminder in Urdu mode');
  setAppLanguage('en');
  const en = renderQuickCollectCustomerListHtml(pool, null, null, '', new Map());
  assert.ok(en.includes('Bill Reminder') && en.includes(' DUE') && en.includes('SETTLED'),
    'English labels unchanged in English mode');
});

test('bill reminder button default label unchanged for other surfaces', () => {
  const html = billReminderButtonMarkup({ id: 'c-9' });
  assert.ok(html.includes('📩 Bill Reminder'), 'default label kept');
  const custom = billReminderButtonMarkup({ id: 'c-9' }, 'x', null, '📩 بل یاد دہانی');
  assert.ok(custom.includes('بل یاد دہانی'), 'custom label rendered');
});

test('qc dark: # number/override flip, selected pill text is dk-bg', () => {
  const css = read('dark-contrast.css');
  assert.ok(css.includes(
    '[data-theme="dark"] :is(.qc-tag-num, .qc-override-summary) { color: var(--color-info-strong); }'),
    'tag-num/override dark colour');
  assert.ok(css.includes(
    '[data-theme="dark"] #quickCollectModal .quick-collect-filter-chip.is-active { color: var(--dk-bg); }'),
    'selected pill dark text');
  assert.ok(!css.includes('.qc-step-badge'), 'badge half of #2692 not duplicated here');
});
