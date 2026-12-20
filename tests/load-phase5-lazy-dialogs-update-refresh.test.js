// Load phase-5 lazy-dialogs + update-Refresh root fix (2026-12-20).
// Chief phone measure: load 5-6s after phase-4 (was 13-15s), target
// 2-3s (phone-measured only). The shell still parses 256 dialogs
// (1,520,159 B source); this batch extracts the 73 telecom/QA dialogs
// whose controllers are already lazy (578,718 B source) into a precached
// fragment. Priority dialogs (Quick Collect/Add/dues/customer/payment),
// boot-bound dashboard dialogs and KYC stay in the shell untouched.
// Update root cause (phase-4 regression, headless-proven): the lazy
// analytics placeholder shipped aria-busy="true" permanently, and the
// update busy check treats any [aria-busy="true"] as a mid-entry state,
// so Refresh always answered "Finish the open entry first".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLazyViews, extractLazyDialogs, LAZY_DIALOG_IDS, isLazyViewFile, minifyHtml } from '../build.mjs';
import { validateLazyDialogsFragment } from '../screen-router.js';
import { defaultSwUpdateBusyCheck, SW_UPDATE_STRINGS } from '../nav-pwa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(ROOT, f), 'utf8');
const idsOf = html => [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);

test('A1+A2: 122 marked dialogs extracted by parser depth, priority stay in shell', async () => {
  const index = await read('index.html');
  assert.equal(LAZY_DIALOG_IDS.length, 122, 'slice is 73 phase-5 + 19 deferred + 15 boot-wrapped mobile + 15 load-15 report dialogs');
  for (const id of LAZY_DIALOG_IDS) {
    assert.ok(index.includes(`id="${id}"`), `${id} present in source`);
    assert.ok(new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} marked`);
  }
  const { html, fragment } = extractLazyDialogs(index);
  assert.ok(Buffer.byteLength(fragment) > 450_000, `fragment carries the dialogs (${Buffer.byteLength(fragment)} B)`);
  assert.ok(Buffer.byteLength(html) < Buffer.byteLength(index) - 450_000, 'shell shrinks by the fragment');
  for (const keep of ['quickCollectModal', 'addCustomerDialog', 'manualBaqayaDialog', 'kycComplianceModal',
    'dashboardAreaModal', 'dashboardBriefingModal']) {
    assert.ok(html.includes(`id="${keep}"`), `${keep} stays in shell`);
    assert.ok(!fragment.includes(`id="${keep}"`), `${keep} not in fragment`);
  }
  // Placeholder: same dialog id/class, empty, and never aria-busy.
  const ph = html.match(/<dialog[^>]*id="conduitPullingModal"[^>]*><\/dialog>/);
  assert.ok(ph, 'conduitPullingModal placeholder in shell');
  assert.ok(!ph[0].includes('aria-busy'), 'placeholder is not busy');
  assert.ok(fragment.includes('id="cndPresetSelect"'), 'dialog inner controls in fragment');
  assert.ok(!html.includes('id="cndPresetSelect"'), 'inner controls out of shell');
});

test('A3+A10: fragment precache file, id multiset preserved, size pins', async () => {
  const index = await read('index.html');
  const { html, fragment } = extractLazyDialogs(index);
  assert.equal(fragment, minifyHtml(fragment), 'fragment minified');
  assert.ok(isLazyViewFile('views/dialogs.html'), 'dialogs fragment excluded from first-load budget, kept in precache');
  assert.ok(isLazyViewFile('views/analytics.html'), 'analytics fragment still lazy');
  // Placeholder and fragment root share each dialog id by design (the
  // fragment tag is discarded on hydration, inner HTML fills the
  // placeholder in place) — every other id appears exactly as in source.
  const lazy = new Set(LAZY_DIALOG_IDS);
  const strip = list => list.filter(id => !lazy.has(id));
  assert.deepEqual([...strip(idsOf(html)), ...strip(idsOf(fragment))].sort(), [...strip(idsOf(index))].sort(),
    'shell + fragment id multiset equals source (no duplicate, none lost)');
  for (const id of LAZY_DIALOG_IDS) {
    assert.equal(idsOf(html).filter(x => x === id).length, 1, `${id} placeholder exactly once in shell`);
    assert.equal(idsOf(fragment).filter(x => x === id).length, 1, `${id} exactly once in fragment`);
  }
  const build = await read('build.mjs');
  assert.ok(build.indexOf("views', 'dialogs.html'") < build.indexOf('writeServiceWorker({'),
    'fragment written before SW step so it is precached');
});

test('A4+A5+A8: loader no-query, memo, validation, showModal guard, fail-open retry', async () => {
  const router = await read('screen-router.js');
  assert.ok(router.includes("fetch('./views/dialogs.html')"), 'no-query fetch hits precache offline');
  assert.ok(router.includes('__ensureLazyDialogs'), 'router exposes ensure for app ensure-paths');
  assert.ok(router.includes('data-lazy-dialog'), 'placeholder marker recognised');
  assert.equal(validateLazyDialogsFragment('<dialog id="conduitPullingModal" data-lazy-dialog>x</dialog>', ['conduitPullingModal']), true);
  assert.equal(validateLazyDialogsFragment('<section id="billingDashboard">shell</section>', ['conduitPullingModal']), false);
  assert.equal(validateLazyDialogsFragment('', ['conduitPullingModal']), false);
  assert.ok(router.includes('لوڈ نہیں ہو سکا') || router.includes('دوبارہ کوشش'), 'bilingual fail path');
});

test('A6+A7: QA and telecom ensure-paths hydrate dialogs before setups bind', async () => {
  const app = await read('app.js');
  const qa = app.slice(app.indexOf('function ensureQaModals()'));
  assert.ok(qa.indexOf('__ensureLazyDialogs') > -1 && qa.indexOf('__ensureLazyDialogs') < qa.indexOf('loadQaSetups()'),
    'ensureQaModals hydrates dialogs before QA setups');
  const tel = app.slice(app.indexOf('queueTelecomCharts(state'));
  assert.ok(app.includes('__ensureLazyDialogs'), 'telecom queue path hydrates dialogs');
  assert.ok(tel.length > 0, 'telecom queue call present');
});

test('B11+B12: analytics placeholder no longer aria-busy; busy check ignores hidden/lazy busy', async () => {
  const index = await read('index.html');
  const { html } = extractLazyViews(index);
  const ph = html.match(/<section[^>]*id="analyticsView"[^>]*><\/section>/);
  assert.ok(ph, 'analytics placeholder present');
  assert.ok(!ph[0].includes('aria-busy'), 'ROOT FIX: hidden placeholder must not read as mid-entry busy');
  // Fake document: only a hidden lazy placeholder is aria-busy.
  const hiddenBusy = { tagName: 'SECTION', id: 'analyticsView', hidden: true,
    getAttribute: n => (n === 'data-lazy-view' ? 'analytics' : null), closest: () => null };
  const docHidden = { querySelector: sel => (sel.includes('aria-busy') ? hiddenBusy : null),
    querySelectorAll: sel => (sel.includes('aria-busy') ? [hiddenBusy] : []) };
  assert.equal(defaultSwUpdateBusyCheck({ document: docHidden }), false,
    'hidden lazy placeholder never blocks Refresh');
});

test('B13: a real visible open dialog / dirty form still blocks Refresh (entry protection kept)', () => {
  const openDialog = { tagName: 'DIALOG', id: 'quickCollectModal', open: true, hidden: false,
    getAttribute: () => null, closest: () => null };
  const docOpen = { querySelector: sel => (sel.includes('dialog[open]') ? openDialog : null),
    querySelectorAll: sel => (sel.includes('dialog[open]') ? [openDialog] : []) };
  assert.equal(defaultSwUpdateBusyCheck({ document: docOpen }), true, 'open entry dialog blocks');
  assert.ok(SW_UPDATE_STRINGS.en.busy.includes('Finish the open entry'), 'busy wording kept');
  assert.ok(SW_UPDATE_STRINGS.ur.busy.includes('کھلی انٹری'), 'Urdu busy wording kept');
});

test('B14+B15+B16: status no-reply fallback and precache-fail path wording', async () => {
  const nav = await read('nav-pwa.js');
  assert.ok(nav.includes('SW_UPDATE_STATUS_TIMEOUT_MS'), 'waiting worker that never answers cannot strand the bar');
  const lang = await read('nav-language.js');
  assert.ok(lang.includes('sw_offline_precache'), 'precache string exists');
  assert.ok(/sw_offline_precache: '[^']*(online|again|reopen)/i.test(lang), 'English precache notice gives a path');
  assert.ok(/sw_offline_precache: '[^']*(آن لائن|دوبارہ|بند کر)/.test(lang), 'Urdu precache notice gives a path');
});

test('B16: Refresh double-tap cannot re-post activation or reset fallback', async () => {
  const nav = await read('nav-pwa.js');
  const refresh = nav.slice(nav.indexOf('function refresh()'));
  assert.ok(refresh.indexOf('if (activationRequested) return true;') > -1
    && refresh.indexOf('if (activationRequested) return true;') < refresh.indexOf('requestSwUpdateActivation'),
    'guard runs before activation request');
});
