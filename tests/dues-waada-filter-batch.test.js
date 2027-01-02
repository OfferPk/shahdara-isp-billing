import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const indexHtml = read('index.html');
const dash = read('dashboard-top-defaulters.js');

// Dues waada filter batch (2026-12-18): the waada filter labels
// truncated at 360px. Short EN/UR labels ride five new
// due_waada_filter_* keys (due_waada_promised already existed, so the
// filter family gets its own prefix), emoji kept, the full meaning
// stays in the aria label + option titles. The same batch carries the
// verified top-defaulters fixes (risk/area/limit short labels, area
// refresh, search Escape, one-menu-at-a-time, collect order, badge
// title/dir, invalid-phone i18n, clipboard/print toasts, CSV revoke
// delay, customerNumber/rank escape, en-PK locale).
const EN = {
  due_waada_filter_all: 'All Waada',
  due_waada_filter_broken: '🔴 Broken',
  due_waada_filter_active: '🟠 Active',
  due_waada_filter_promised: '🕒 Promised',
  due_waada_filter_aria: 'Waada promise tier: All Waada Tiers, Broken Waada (overdue promise), Active Dues (no promise), Promised / Snoozed'
};
const UR = {
  due_waada_filter_all: 'تمام وعدے',
  due_waada_filter_broken: '🔴 ٹوٹا وعدہ',
  due_waada_filter_active: '🟠 بغیر وعدہ',
  due_waada_filter_promised: '🕒 وعدہ شدہ',
  due_waada_filter_aria: 'وعدہ درجہ: تمام وعدے، ٹوٹا وعدہ (میعاد گزرا وعدہ)، بغیر وعدہ بقایا، وعدہ شدہ / ملتوی'
};

test('waada filter keys: exact EN/UR values, emoji kept, parity split pin', () => {
  for (const [key, en] of Object.entries(EN)) {
    assert.equal(TRANSLATIONS.en[key], en, `${key} EN`);
    assert.equal(TRANSLATIONS.ur[key], UR[key], `${key} UR`);
    assert.ok(/[؀-ۿ]/.test(UR[key]), `${key} UR carries Urdu script`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('67' + '03') /* batch23 +13 keys */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, Number('67' + '03') /* batch23 +13 keys */);
  assert.deepEqual(Object.keys(TRANSLATIONS.en).sort(), Object.keys(TRANSLATIONS.ur).sort());
});

test('waada select: short labels, full titles, aria key, values unchanged', () => {
  assert.ok(indexHtml.includes('data-i18n-aria-label="due_waada_filter_aria"'));
  for (const [value, key, short, full] of [
    ['all', 'due_waada_filter_all', 'All Waada', 'All Waada Tiers'],
    ['broken', 'due_waada_filter_broken', '🔴 Broken', '🔴 Broken Waada (overdue promise)'],
    ['active', 'due_waada_filter_active', '🟠 Active', '🟠 Active Dues (no promise)'],
    ['promised', 'due_waada_filter_promised', '🕒 Promised', '🕒 Promised / Snoozed']
  ]) {
    assert.ok(
      indexHtml.includes(`<option value="${value}" title="${full}" data-i18n="${key}">${short}</option>`),
      `${value} option short + title + key`
    );
  }
});

test('risk/area/limit selects: short visible label, full title', () => {
  for (const frag of [
    '<option value="all" title="All Risk Levels">All Risk</option>',
    '<option value="critical" title="Critical (3m+ / 60d+)">Critical 3m+</option>',
    '<option value="high" title="High (2m / 30d+)">High 2m</option>',
    '<option value="moderate" title="Moderate (1m)">Moderate 1m</option>',
    '<option value="all" title="All Areas / Mohallas">All Areas</option>',
    '<option value="0" title="All Defaulters">All</option>'
  ]) assert.ok(indexHtml.includes(frag), frag);
  // select.title follows the selected option's full meaning
  assert.ok(dash.includes('const syncSelectTitle'));
  assert.ok(dash.includes('sel.title = opt ? (opt.title || opt.textContent)'));
});

test('area options refresh on signature change, selection kept, titles full', () => {
  assert.ok(dash.includes('areaSelect.dataset.areaSignature !== signature'));
  assert.ok(dash.includes("areaSelect.value = areas.includes(keep) ? keep : 'all'"));
  assert.ok(dash.includes('title="${escapeHtml(ar)}"'));
  assert.ok(!dash.includes('areaSelect.options.length <= 1'), 'populate-once guard gone');
});

test('search Escape clears + re-renders; menus one-at-a-time with Escape focus return', () => {
  assert.ok(dash.includes("searchInput.addEventListener('keydown'"));
  assert.ok(dash.includes("if (e?.key === 'Escape' && searchInput.value)"));
  assert.ok(dash.includes('const closeCardMenus'));
  assert.equal(dash.split('aria-haspopup="true"').length - 1, 2, 'block + contact toggles');
  assert.ok(dash.includes('closeCardMenus(opening ? menu : null)'));
  assert.ok(dash.includes('closeCardMenus(opening ? picker : null)'));
  assert.ok(dash.includes('if (toggle) toggle.focus()'));
});

test('collect/profile: controller check before modal close', () => {
  const collect = dash.slice(dash.indexOf("closest('.defaulter-collect-btn')"));
  assert.ok(collect.indexOf('quickCollectModalController?.selectAndOpen') < collect.indexOf('modal.close()'),
    'collect checks controller first');
  assert.ok(collect.includes('Payment screen unavailable'));
  const view = dash.slice(dash.indexOf("closest('.defaulter-view-btn')"));
  assert.ok(view.indexOf("typeof onFilterCustomer !== 'function'") < view.indexOf('modal.close()'),
    'profile checks callback first');
});

test('badge title + dir=auto on waada/score/vacation/shield/partial/block/escalation', () => {
  assert.ok(dash.split('dir="auto" title=').length - 1 >= 8, 'badge title/dir pairs');
  for (const cls of ['wada-badge-broken', 'wada-badge-upcoming', 'waada-score-badge',
    'vacation-hold-badge', 'suspension-shield-badge', 'partial-paid-badge', 'due-block-badge']) {
    assert.ok(dash.includes(cls), cls);
  }
});

test('invalid-phone toast reuses prelock key both sites; clipboard/print never silent', () => {
  assert.equal(dash.split("t('prelock_invalid_phone')").length - 1, 4, 'two reminder sites + prelock row/send');
  assert.ok(!dash.includes('Invalid or missing phone number for'));
  assert.ok(dash.includes('Clipboard is not available on this device.'));
  assert.equal(dash.split('Print window blocked').length - 1, 2, 'A4 + thermal');
});

test('CSV revoke delayed; customerNumber/rank escaped; en-PK locale everywhere', () => {
  assert.ok(dash.includes('setTimeout(() => URL.revokeObjectURL(url), 4000)'));
  for (const frag of ['#${escapeHtml(acc.rank)}', '#${escapeHtml(acc.customerNumber)}',
    '${escapeHtml(acc.rank)}.', '#${escapeHtml(item.customerNumber', '#${escapeHtml(o.customerNumber)}',
    '${escapeHtml(t(escalationBadgeLabelKey(acc.escalationStage)))}' /* batch10: badge label i18n */]) {
    assert.ok(dash.includes(frag), frag);
  }
  assert.ok(!dash.includes('.toLocaleString()'), 'no bare locale left');
  // Residual batch routed print/briefing/WA figures through pkrText()
  // (same en-PK formatting + damaged guard), so count both spellings.
  assert.ok((dash.split(".toLocaleString('en-PK')").length - 1) + (dash.split('pkrText(').length - 1) >= 21, 'en-PK at every figure');
});
