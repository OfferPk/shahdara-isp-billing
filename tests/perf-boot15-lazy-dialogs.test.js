// Boot-15 lazy dialogs (2026-12-20, Slot 1 Load). The 15 mobile
// field-tool dialogs whose setups ran synchronously at boot (119,085 B
// source, core-boot report) now wrap in createLazyModalController in
// app.js, so setup binds only after fragment hydration. Zero deletion:
// census unchanged, slot B dialogs stay in shell, backup keys intact.
// Phone claim only from Chief's own measure (last 5-6s, target 1.5s).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLazyDialogs, LAZY_DIALOG_IDS } from '../build.mjs';
import { createLazyModalController } from '../nav-pwa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(ROOT, f), 'utf8');
const BOOT15 = [
  ['mobileOtdrTraceModal', 'OtdrTrace'], ['mobileGpsBreadcrumbsModal', 'GpsBreadcrumbs'],
  ['mobileOpmTestingModal', 'OpmTesting'], ['mobileVflModal', 'Vfl'],
  ['mobileFusionSpliceModal', 'FusionSplice'], ['mobileWifiSurveyModal', 'WifiSurvey'],
  ['mobileOpticalBudgetModal', 'OpticalBudget'], ['mobileFdtAllocationModal', 'FdtAllocation'],
  ['mobileOntDiagnosticsModal', 'OntDiagnostics'], ['mobileFiberProbeModal', 'FiberProbe'],
  ['mobileSplitterTreeModal', 'SplitterTree'], ['mobileMacroBendModal', 'MacroBend'],
  ['mobileAttenuatorModal', 'Attenuator'], ['mobileOrlModal', 'Orl'],
  ['mobileCleaverModal', 'Cleaver']
];

test('1-15: each boot-15 dialog marked, listed, wrapped, inner controls in fragment', async () => {
  const index = await read('index.html');
  const app = await read('app.js');
  const { html: shell, fragment } = extractLazyDialogs(index);
  assert.equal(LAZY_DIALOG_IDS.length, 122, '107 boot-15 era + 15 load-15 report dialogs');
  for (const [id, name] of BOOT15) {
    assert.ok(LAZY_DIALOG_IDS.includes(id), `${id} listed`);
    assert.ok(new RegExp(`<dialog[^>]*id="${id}"[^>]*data-lazy-dialog`).test(index), `${id} marked`);
    assert.ok(app.includes(`createLazyModalController(() => setupMobile${name}Modal(`), `${id} setup deferred`);
    assert.ok(!app.includes(`Controller = setupMobile${name}Modal(`), `${id} no boot-bound setup`);
    const ph = shell.match(new RegExp(`<dialog[^>]*id="${id}"[^>]*></dialog>`));
    assert.ok(ph, `${id} placeholder in shell`);
    assert.ok(!ph[0].includes('aria-busy'), `${id} placeholder never busy (Refresh fix)`);
    assert.ok(fragment.includes(`id="${id}"`), `${id} in fragment`);
  }
  for (const keep of ['mobileCustomerSearchModal', 'mobileQuickProfileModal', 'quickCollectModal']) {
    assert.ok(!LAZY_DIALOG_IDS.includes(keep), `${keep} stays in shell`);
    assert.ok(shell.includes(`id="${keep}"`), `${keep} in shell`);
  }
});

test('16: queued open + openModal alias + initNow promise; early tap not lost', async () => {
  const prevWindow = globalThis.window;
  let resolveEnsure;
  globalThis.window = { __ensureLazyDialogs: () => new Promise(r => { resolveEnsure = r; }) };
  try {
    let opened = 0;
    const c = createLazyModalController(() => ({ openModal: () => { opened++; return 'opened'; } }));
    assert.equal(c.isInitialized, false);
    const pending = c.open();
    assert.equal(typeof pending.then, 'function', 'open queued while hydrating');
    assert.equal(opened, 0, 'factory not run before hydration');
    await new Promise(r => setTimeout(r, 0));
    resolveEnsure(true);
    assert.equal(await pending, 'opened', 'queued open runs after hydration via alias');
    assert.equal(opened, 1);
    assert.equal(c.isInitialized, true);
    assert.equal(c.open(), 'opened', 'ready open is synchronous');
    const bad = createLazyModalController(null);
    assert.equal(bad.open, undefined, 'garbage factory stays safe');
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
  }
});

test('17: trigger replay map covers boot-15 shell triggers, no-op once ready', async () => {
  const app = await read('app.js');
  const index = await read('index.html');
  assert.ok(app.includes('lazyTriggerReplayControllers'), 'replay map present');
  assert.ok(app.includes('controller.isInitialized && !dialogId) return'), 'no double-open once ready (boot-15 triggers keep the fast path)');
  assert.ok(app.includes('lazyTriggerReplaying'), 'replay loop guard');
  for (const btn of ['mobileMoreOtdrTraceBtn', 'mobileMoreGpsBreadcrumbsBtn', 'mobileMoreOpmTesterBtn',
    'mobileMoreVflTracerBtn', 'mobileMoreFusionSpliceBtn', 'mobileMoreWifiSurveyBtn',
    'mobileMoreOpticalBudgetBtn', 'mobileMoreFdtAllocationBtn', 'mobileMoreOntDiagnosticsBtn',
    'mobileMoreFiberProbeBtn', 'mobileMoreSplitterTreeBtn', 'mobileMoreMacroBendBtn',
    'mobileMoreAttenuatorBtn', 'mobileMoreOrlBtn', 'mobileMoreCleaverBtn']) {
    assert.ok(app.includes(`${btn}:`), `${btn} mapped`);
    assert.ok(index.includes(`id="${btn}"`), `${btn} exists in shell`);
  }
});

test('18: census + backup keys unchanged (zero deletion)', async () => {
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
