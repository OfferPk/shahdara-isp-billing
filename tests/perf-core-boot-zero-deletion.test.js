// Zero-deletion core boot (Chief hukm 2026-12-20 17:07 PKT, 16 parts).
// Phone boot ~5s, target 1.5s — phone claim only from Chief's own measure.
// Slice: the 19 mobile field-tool dialogs whose setups are already
// deferred (18 createLazyModalController + tube-shaving deferLowPriorityInit)
// move to the precached dialogs fragment; nav-pwa hydrates before those
// factories run so no inner control is stranded. Boot-15 batch (same
// day) wrapped the 15 formerly boot-bound mobile dialogs in app.js
// createLazyModalController, so they joined the fragment too (107 then, 122 after load-15).
// Slot B's mobileCustomerSearchModal / mobileQuickProfileModal stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLazyDialogs, LAZY_DIALOG_IDS, SECONDARY_SCRIPTS, secondaryLoaderScript, rewriteIndexHtml, isLazyViewFile } from '../build.mjs';
import { lazyDialogLoadingHtml, lazyDialogRetryHtml } from '../screen-router.js';
import { afterLazyDialogs, defaultSwUpdateBusyCheck } from '../nav-pwa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(ROOT, f), 'utf8');
const MOBILE_LAZY = ['mobileOltsModal', 'mobileFiberIdentifierModal', 'mobileMpoModal', 'mobileFastConnectorModal', 'mobileOtdrLaunchModal', 'mobileBareFiberAdapterModal', 'mobileSlsToneModal', 'mobileFiberTalksetModal', 'mobileWdmSpectrumModal', 'mobileMidspanAccessModal', 'mobilePowerLoggerModal', 'mobileDropRetentionModal', 'mobileRefJumpersModal', 'mobileRibbonSeparatorModal', 'mobileMechanicalSpliceModal', 'mobileFiberMicroscopeModal', 'mobileConnectorCleaningModal', 'mobileOtdrDeadzoneModal', 'mobileTubeShavingModal'];
const BOOT15 = ['mobileOtdrTraceModal', 'mobileGpsBreadcrumbsModal', 'mobileOpmTestingModal', 'mobileVflModal', 'mobileFusionSpliceModal', 'mobileWifiSurveyModal', 'mobileOpticalBudgetModal', 'mobileFdtAllocationModal', 'mobileOntDiagnosticsModal', 'mobileFiberProbeModal', 'mobileSplitterTreeModal', 'mobileMacroBendModal', 'mobileAttenuatorModal', 'mobileOrlModal', 'mobileCleaverModal'];
const BOOT_KEEP = ['mobileCustomerSearchModal', 'mobileQuickProfileModal'];

test('1+2: 19 deferred + boot15 mobile dialogs lazy (73+19+15+15 load-15=122), slotB2 stay in shell', async () => {
  const index = await read('index.html');
  assert.equal(LAZY_DIALOG_IDS.length, 122);
  for (const id of MOBILE_LAZY) {
    assert.ok(LAZY_DIALOG_IDS.includes(id), `${id} in LAZY_DIALOG_IDS`);
    assert.ok(new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} marked`);
  }
  for (const id of BOOT15) {
    assert.ok(LAZY_DIALOG_IDS.includes(id), `${id} in LAZY_DIALOG_IDS (boot-15)`);
    assert.ok(new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} marked (boot-15)`);
  }
  for (const id of BOOT_KEEP) {
    assert.ok(!LAZY_DIALOG_IDS.includes(id), `${id} not lazy (slot B)`);
    assert.ok(!new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} unmarked`);
  }
  const app = await read('app.js');
  assert.ok(app.includes('createLazyModalController(() => setupMobileOltsModal'), 'olts setup deferred');
  assert.ok(app.includes('deferLowPriorityInit(() => setupMobileTubeShavingModal()'), 'tube setup deferred');
  assert.ok(app.includes('let mobileOtdrTraceModalController = createLazyModalController(() => setupMobileOtdrTraceModal('), 'boot-15 wrapped lazy');
});

test('3+4: fragment precached, first-load excluded, placeholder same id/class no aria-busy', async () => {
  const index = await read('index.html');
  const { html: shell, fragment } = extractLazyDialogs(index);
  assert.ok(isLazyViewFile('views/dialogs.html'), 'fragment excluded from first-load, kept in precache');
  const ph = shell.match(/<dialog[^>]*id="mobileOltsModal"[^>]*><\/dialog>/);
  assert.ok(ph, 'mobile placeholder in shell');
  assert.ok(ph[0].includes('mobile-olts-modal'), 'placeholder keeps class');
  assert.ok(!ph[0].includes('aria-busy'), 'placeholder never busy (Refresh root fix)');
  assert.ok(fragment.includes('id="oltsPresetSelect"'), 'inner controls in fragment');
  assert.ok(!shell.includes('id="oltsPresetSelect"'), 'inner controls out of shell');
  assert.ok(Buffer.byteLength(index) - Buffer.byteLength(shell) > 600_000, 'shell shrinks by fragment weight');
});

test('5+6: bilingual spinner and retry, failure not cached', async () => {
  const loading = lazyDialogLoadingHtml();
  assert.ok(loading.includes('Loading') && loading.includes('لوڈ ہو رہا ہے'), 'bilingual spinner');
  assert.ok(!loading.includes('aria-busy'), 'spinner is not a busy entry');
  const retry = lazyDialogRetryHtml();
  assert.ok(retry.includes('data-lazy-retry') && retry.includes('دوبارہ کوشش'), 'bilingual retry');
  assert.ok(retry.includes('data-lazy-close'), 'retry sheet can close');
  const router = await read('screen-router.js');
  assert.ok(router.includes('lazyDialogsPromise = null'), 'failed fetch not cached, next open retries');
  assert.ok(router.includes("querySelector('[data-lazy-ui]')"), 'placeholder filter tolerates spinner UI');
});

test('7: session cache hit memo + controllerchange invalidate', async () => {
  const router = await read('screen-router.js');
  assert.ok(router.includes('if (lazyDialogsDone) return Promise.resolve(true)'), 'session cache hit');
  assert.ok(router.includes('if (lazyDialogsPromise) return lazyDialogsPromise'), 'in-flight memo');
  assert.ok(router.includes("addEventListener?.('controllerchange'"), 'SW change invalidates session flags');
  assert.ok(router.includes('lazyDialogsDone = false'), 'invalidate resets done');
});

test('8+9: secondary five sequential idle, catch + one retry, state + events', async () => {
  assert.deepEqual(SECONDARY_SCRIPTS, ['bulk-collect.js', 'customer-plan.js', 'customer-import.js', 'collect-setup.js', 'payments-inbox.js']);
  const loader = secondaryLoaderScript('?v=test');
  assert.ok(loader.includes('__secondaryLoadState'), 'loading state visible');
  assert.ok(loader.includes('.catch('), 'catch: no unhandled rejection');
  assert.ok(loader.includes('retry'), 'one idle retry');
  assert.ok(loader.includes('queue.shift()'), 'sequential queue, never five at once');
  assert.ok(loader.includes('secondary-script-'), 'loaded/failed events');
  const index = await read('index.html');
  const { html: shell } = extractLazyDialogs(index);
  const rewritten = rewriteIndexHtml(shell, '?v=test', []);
  assert.ok(rewritten.includes('__secondaryLoadState'), 'rewritten shell carries repaired loader');
  assert.ok(!rewritten.includes("import('./bulk-collect.js?v=test');import("), 'old all-at-once imports gone');
});

test('10+11: idle health cache-only, fail-open note', async () => {
  const router = await read('screen-router.js');
  assert.ok(router.includes('__lazyHealthCheck'), 'health check exposed');
  assert.ok(router.includes("caches.match('./views/dialogs.html')"), 'cache-only fragment look, no network');
  assert.ok(router.includes('requestIdleCallback'), 'idle scheduled');
  assert.ok(router.includes("'lazy-health'"), 'fail-open event note only');
});

test('12: SW cache-first pin, fragment never shell, voice precache-excluded', async () => {
  const sw = await read('sw.js');
  assert.ok(sw.includes("caches.match('./index.html')"), 'navigation cache-first');
  assert.ok(sw.includes('isAssetRequest'), '.html fragment never answered with shell');
  assert.ok(sw.includes('whisper-tiny'), 'voice files pass through uncached');
  assert.ok(sw.includes('cacheable'), 'only ok same-origin responses cached');
});

test('13: update Refresh pin — lazy placeholder not busy, visible open dialog blocks', async () => {
  const lazyBusy = { tagName: 'DIALOG', id: 'mobileOltsModal', open: false, hidden: false,
    getAttribute: n => (n === 'data-lazy-dialog' ? '' : n === 'aria-busy' ? 'true' : null), closest: () => null };
  const docLazy = { querySelector: () => lazyBusy, querySelectorAll: () => [lazyBusy] };
  assert.equal(defaultSwUpdateBusyCheck({ document: docLazy }), false, 'lazy placeholder never blocks Refresh');
  const openDialog = { tagName: 'DIALOG', id: 'quickCollectModal', open: true, hidden: false,
    getAttribute: () => null, closest: () => null };
  const docOpen = { querySelector: () => openDialog, querySelectorAll: () => [openDialog] };
  assert.equal(defaultSwUpdateBusyCheck({ document: docOpen }), true, 'visible open entry still blocks');
});

test('14: backup keys untouched', async () => {
  const core = await read('core.js');
  const backup = await read('backup-store.js');
  assert.ok(core.includes('shahdara-isp-billing-v1'), 'ledger key intact');
  assert.ok(backup.includes('shahdara-isp-billing-local-backups-v1'), 'backup db intact');
  assert.ok(backup.includes('shahdara_last_backup_time_v1'), 'last-backup key intact');
  for (const f of ['index.html', 'build.mjs', 'screen-router.js', 'nav-pwa.js', 'sw.js']) {
    const src = await read(f);
    assert.ok(!src.includes('localStorage.removeItem') || !src.includes('shahdara-isp-billing-v1'),
      `${f} never deletes ledger key`);
  }
});

test('15: feature census equal — id/dialog/section/button, shell+fragment id multiset', async () => {
  const index = await read('index.html');
  const ids = [...index.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 11869 /* backup-health detail +7 ids */ /* insights month+graph ids +2, baqaya-top +1 id */ /* batch30 wada amount ids +4 */ /* batch26 +1 id */ /* Batch21 +1 dues breakdown id */ /* Business Khooji +1 card section id 2026-12-29 */ /* kpi-colourful +3 bar ids 2026-12-28 */ /* batch17 +1 archived empty id */ /* batch15 +2 export preview ids */ /* qc-automonth +5 ids 2026-12-28 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'id total'); // +8 Chief 2026-12-26 batch2: kpiCardCash/kpiTodaySub/recoverySortSelect/recoveryShowingLine/recoveryClearFilters/customerFiltersActiveSummary/quickCollectDraftBanner/quickCollectDraftDiscardBtn
  assert.equal(new Set(ids).size, 11750 /* backup-health detail +7 unique */ /* baqaya-top +1 unique */ /* batch30 wada amount ids +4 */ /* batch26 +1 unique id */ /* Batch21 +1 */ /* Business Khooji +1 card section id 2026-12-29 */ /* kpi-colourful +3 */ /* batch17 +1 */ /* batch15 +2 */ /* qc-automonth +5 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'id unique');
  assert.equal((index.match(/<dialog\b/g) || []).length, 256, 'dialog census');
  assert.equal((index.match(/<section\b/g) || []).length, 543 /* Business Khooji +1 card section 2026-12-29 */, 'section census');
  assert.equal((index.match(/<button\b/g) || []).length, 3332 /* batch30 wada tiles button +4 */ /* batch23 installation pill button +1 */ /* batch16 Charges pill */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'button census'); // +2 batch2 clear-filters + draft-discard
  const { html: shell, fragment } = extractLazyDialogs(index);
  const lazy = new Set(LAZY_DIALOG_IDS);
  const strip = list => list.filter(id => !lazy.has(id));
  const idsOf = h => [...h.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...strip(idsOf(shell)), ...strip(idsOf(fragment))].sort(), [...strip(ids)].sort(),
    'shell + fragment id multiset equals source (zero deletion)');
});

test('16: afterLazyDialogs hydrates before factory, fail-open, no-hook synchronous', async () => {
  const order = [];
  const win = { __ensureLazyDialogs: async () => { order.push('ensure'); return true; } };
  await afterLazyDialogs(() => order.push('factory'), win);
  assert.deepEqual(order, ['ensure', 'factory'], 'factory only after hydration');
  let ran = false;
  await afterLazyDialogs(() => { ran = true; }, { __ensureLazyDialogs: async () => false });
  assert.equal(ran, true, 'fail-open after retry');
  let sync = false;
  afterLazyDialogs(() => { sync = true; }, null);
  assert.equal(sync, true, 'no hook (source/dev) runs at once');
  const navpwa = await read('nav-pwa.js');
  assert.ok(navpwa.includes('afterLazyDialogs(fn)'), 'deferred init hydrated first');
});
