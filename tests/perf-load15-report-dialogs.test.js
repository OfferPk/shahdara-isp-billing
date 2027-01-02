// Load-15 report dialogs (2026-12-20, Slot 1 Load). The 15 report /
// field dialogs (140,232 B source) whose setups ran synchronously at
// boot now wrap in createLazyModalController in app.js, so setup binds
// only after fragment hydration. Zero deletion: census unchanged,
// core + backup/import/merge/recovery dialogs stay in the shell,
// backup keys intact. Phone claim only from Chief's own measure
// (last 5-6s, target 1.5s).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLazyDialogs, LAZY_DIALOG_IDS } from '../build.mjs';
import { createLazyModalController } from '../nav-pwa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(ROOT, f), 'utf8');
// [dialog, setup, setup call sites in app.js]
const LOAD15 = [
  ['dailyClosingModal', 'setupDailyClosingModal', 2],
  ['topDefaultersModal', 'setupTopDefaultersModal', 2],
  ['fieldRouteModal', 'setupFieldRouteSheet', 1],
  ['spliceInspectionModal', 'setupSpliceInspectionModal', 1],
  ['equipmentRetrievalModal', 'setupEquipmentRetrievalModal', 1],
  ['momGrowthModal', 'setupMomGrowthModal', 2],
  ['opticalAcceptanceModal', 'setupOpticalAcceptanceModal', 1],
  ['pnlModal', 'setupPnlModal', 2],
  ['installTrackerModal', 'setupInstallTrackerModal', 1],
  ['emergencyRunbookDialog', 'setupEmergencyRunbookDialog', 1],
  ['packageRevenueModal', 'setupPackageRevenueModal', 2],
  ['duesAgingModal', 'setupDuesAgingModal', 2],
  ['saadVisitsModal', 'setupSaadVisitsModal', 1],
  ['staffPerformanceModal', 'setupStaffPerformanceModal', 2],
  ['roznamchaModal', 'setupRoznamchaModal', 1]
];
const KEEP_IN_SHELL = [
  'quickCollectModal', 'customerEnrollmentWizard', 'addCustomerDialog',
  'mobileCustomerSearchModal', 'jsonBackupDialog', 'encryptedBackupDialog',
  'csvImportDialog', 'deltaMergeDialog', 'storageRecoveryDialog',
  'mobileQuickProfileModal'
];

test('1-15: each load-15 dialog marked, listed, wrapped, inner controls in fragment', async () => {
  const index = await read('index.html');
  const app = await read('app.js');
  const { html: shell, fragment } = extractLazyDialogs(index);
  assert.equal(LAZY_DIALOG_IDS.length, 122, '107 before + 15 load-15');
  for (const [id, setup] of LOAD15) {
    assert.ok(LAZY_DIALOG_IDS.includes(id), `${id} listed`);
    assert.ok(new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} marked`);
    assert.ok(app.includes(`createLazyModalController(() => ${setup}(`), `${id} setup deferred`);
    assert.ok(!new RegExp(`Controller = ${setup}\\(`).test(app), `${id} no boot-bound setup`);
    const ph = shell.match(new RegExp(`<dialog[^>]*id="${id}"[^>]*></dialog>`));
    assert.ok(ph, `${id} placeholder in shell`);
    assert.ok(!ph[0].includes('aria-busy'), `${id} placeholder never busy (Refresh fix)`);
    assert.ok(fragment.includes(`id="${id}"`), `${id} in fragment`);
  }
  for (const keep of KEEP_IN_SHELL) {
    assert.ok(!LAZY_DIALOG_IDS.includes(keep), `${keep} stays in shell`);
    assert.ok(!new RegExp(`<dialog[^>]*id="${keep}"[^>]*data-lazy-dialog`).test(index), `${keep} unmarked`);
    assert.ok(shell.includes(`id="${keep}"`), `${keep} in shell`);
  }
});

test('16: two-call-site setups share one lazy controller (guard consolidation)', async () => {
  const app = await read('app.js');
  for (const [id, setup, sites] of LOAD15) {
    const wraps = app.split(`createLazyModalController(() => ${setup}(`).length - 1;
    assert.equal(wraps, sites, `${id} wrapped at every call site`);
  }
  // The second site of each pair is guarded by !controller; the first
  // site now assigns a truthy lazy proxy, so the guarded site can
  // never run setup a second time on the placeholder.
  for (const guard of ['!dailyClosingModalController', '!topDefaultersModalController',
    '!momGrowthModalController', '!pnlModalController', '!packageRevenueModalController',
    '!duesAgingController', '!staffPerformanceModalController']) {
    assert.ok(app.includes(guard), `${guard} guard intact`);
  }
  // Field-route handover: hydration+setup pinned before the
  // synchronous getViewState/getRouteData/restoreViewState reads.
  assert.ok(app.includes('onOpenHandover: async () => {'), 'handover awaits init');
  assert.ok(app.split('await fieldRouteSheetController?.initNow?.()').length - 1 >= 2,
    'initNow awaited before handover save and restore');
});

test('17: trigger replay covers load-15 shell triggers, no-op once ready', async () => {
  const app = await read('app.js');
  const index = await read('index.html');
  assert.ok(app.includes('controller.isInitialized && !dialogId) return'), 'no double-open once ready');
  assert.ok(app.includes('lazyTriggerReplaying'), 'replay loop guard');
  for (const btn of ['openDailyClosingModalBtn', 'dashboardOpenTopDefaultersBtn',
    'quickActionTopDefaulters', 'quickActionMomGrowth', 'openMomGrowthModalBtn',
    'quickActionPnl', 'openPnlModalBtn', 'openInstallTrackerModalBtn',
    'openEmergencyRunbookBtn', 'quickActionPackageRevenue', 'openPackageRevenueModalBtn',
    'dashboardOpenDuesAgingBtn', 'delinquencyOpenAgingModalBtn',
    'openSaadVisitsModalBtn', 'openStaffPerfModalBtn', 'openStaffPerfFromClosingBtn',
    'openRoznamchaModalBtn']) {
    assert.ok(app.includes(`${btn}:`), `${btn} mapped`);
    assert.ok(index.includes(`id="${btn}"`), `${btn} exists`);
  }
  // Analytics-view triggers (mom/pnl/emergency/package) may never
  // have been bound if setup initialised before that view hydrated;
  // the replay falls back to a direct open when nothing opened.
  assert.ok(app.includes('lazyTriggerDialogIds'), 'dialog-id fallback map present');
  assert.ok(app.includes("!document.getElementById(dialogId)?.open"), 'fallback only when still closed');
  for (const btn of ['openMomGrowthModalBtn', 'openPnlModalBtn', 'openEmergencyRunbookBtn', 'openPackageRevenueModalBtn']) {
    assert.ok(app.includes(`${btn}: '`), `${btn} in fallback map`);
  }
  // Field-route triggers carry data-open-field-route and no id.
  assert.ok(app.includes("btn.hasAttribute?.('data-open-field-route')"), 'field-route selector replay');
  assert.ok(index.includes('data-open-field-route'), 'field-route triggers exist');
  // Splice/equipment/optical triggers are bound in app.js and open
  // through the queued controller, so the first tap is not lost.
  for (const btn of ['openSpliceInspectionBtn', 'openEquipmentRetrievalBtn', 'openOpticalAcceptanceBtn']) {
    assert.ok(app.includes(`$('#${btn}')`), `${btn} app-bound`);
    assert.ok(index.includes(`id="${btn}"`), `${btn} exists in shell`);
  }
});

test('18: queued open/refresh/recalculate + census + backup keys (zero deletion)', async () => {
  const prevWindow = globalThis.window;
  let resolveEnsure;
  globalThis.window = { __ensureLazyDialogs: () => new Promise(r => { resolveEnsure = r; }) };
  try {
    const calls = [];
    const c = createLazyModalController(() => ({
      open: arg => { calls.push(['open', arg]); return 'opened'; },
      refresh: () => { calls.push(['refresh']); },
      recalculate: () => { calls.push(['recalculate']); return 'recalced'; },
      getViewState: () => ({ sector: 'All' })
    }));
    assert.equal(c.isInitialized, false);
    const pendingOpen = c.open({ date: '2026-12-20' });
    const pendingRefresh = c.refresh();
    const pendingRecalc = c.recalculate();
    assert.equal(calls.length, 0, 'factory not run before hydration');
    await new Promise(r => setTimeout(r, 0));
    resolveEnsure(true);
    assert.equal(await pendingOpen, 'opened', 'queued open keeps its argument');
    await pendingRefresh;
    assert.equal(await pendingRecalc, 'recalced', 'queued recalculate not dropped');
    assert.deepEqual(calls, [['open', { date: '2026-12-20' }], ['refresh'], ['recalculate']]);
    const ready = await c.initNow();
    assert.equal(ready.getViewState().sector, 'All', 'sync reads safe after initNow');
    assert.equal(c.isInitialized, true);
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
  }
  const index = await read('index.html');
  const ids = [...index.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 11869 /* backup-health detail +7 ids */ /* insights month+graph ids +2, baqaya-top +1 id */ /* batch30 wada amount ids +4 */ /* batch26 +1 id */ /* Batch21 +1 dues breakdown id */ /* Business Khooji +1 card section id 2026-12-29 */ /* kpi-colourful +3 bar ids 2026-12-28 */ /* batch17 +1 archived empty id */ /* batch15 +2 export preview ids */ /* qc-automonth +5 ids 2026-12-28 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'id total');
  assert.equal(new Set(ids).size, 11750 /* backup-health detail +7 unique */ /* baqaya-top +1 unique */ /* batch30 wada amount ids +4 */ /* batch26 +1 unique id */ /* Batch21 +1 */ /* Business Khooji +1 card section id 2026-12-29 */ /* kpi-colourful +3 */ /* batch17 +1 */ /* batch15 +2 */ /* qc-automonth +5 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'id unique');
  assert.equal((index.match(/<dialog\b/g) || []).length, 256, 'dialog census');
  assert.equal((index.match(/<section\b/g) || []).length, 543 /* Business Khooji +1 card section 2026-12-29 */, 'section census');
  assert.equal((index.match(/<button\b/g) || []).length, 3332 /* batch30 wada tiles button +4 */ /* batch23 installation pill button +1 */ /* batch16 Charges pill */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, 'button census');
  const core = await read('core.js');
  const backup = await read('backup-store.js');
  assert.ok(core.includes('shahdara-isp-billing-v1'), 'ledger key intact');
  assert.ok(backup.includes('shahdara-isp-billing-local-backups-v1'), 'backup db intact');
  assert.ok(backup.includes('shahdara_last_backup_time_v1'), 'last-backup key intact');
});
