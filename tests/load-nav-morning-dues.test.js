import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadHomeToday, isHomeTodayLoaded, resetHomeTodayLoaderForTests } from '../lazy-home-today.js';
import { TRANSLATIONS, t } from '../nav-language.js';
import { collectRuntimeFiles, PERF_BUDGET } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFile(path.join(ROOT, f), 'utf8');

// Load/Nav batch (Chief, 2026-12-21): Morning Briefing + Share/Digest
// defer out of boot, bottom nav Reports slot becomes Dues (Reports
// stays in More), zero deletion.

test('lazy-home-today loader caches, shares one promise, and retries after failure', async () => {
  resetHomeTodayLoaderForTests();
  let calls = 0;
  const fake = { setupHomeTodaySection() {} };
  const importer = async () => { calls += 1; return fake; };
  const [a, b] = await Promise.all([loadHomeToday(importer), loadHomeToday(importer)]);
  assert.equal(a, fake);
  assert.equal(b, fake);
  assert.equal(calls, 1, 'concurrent callers share one load');
  assert.equal(isHomeTodayLoaded(), true);
  await loadHomeToday(importer);
  assert.equal(calls, 1, 'loaded chunk is cached');

  resetHomeTodayLoaderForTests();
  assert.equal(isHomeTodayLoaded(), false);
  await assert.rejects(loadHomeToday(async () => { throw new Error('chunk 404'); }), /chunk 404/);
  assert.equal(isHomeTodayLoaded(), false, 'failed load is not cached as loaded');
  const retried = await loadHomeToday(importer);
  assert.equal(retried, fake, 'next call retries after failure');
  assert.equal(isHomeTodayLoaded(), true);

  resetHomeTodayLoaderForTests();
  await assert.rejects(loadHomeToday(async () => ({})), /module namespace/, 'namespace without setup is rejected');
  await assert.rejects(loadHomeToday('nope'), /must be a function/);
  resetHomeTodayLoaderForTests();
});

test('boot graph no longer statically imports Morning/Share/Digest modules', async () => {
  const app = await read('app.js');
  for (const mod of ['home-today.js', 'morning-briefing.js', 'owner-digest.js', 'daily-partner-digest.js', 'field-day-sheet.js']) {
    assert.ok(!new RegExp(`^import[^\\n]*from '\\./${mod.replace('.', '\\.')}`).test(app),
      `${mod} must not be a static boot import`);
  }
  // String-literal dynamic imports: esbuild splits them into lazy
  // chunks and collectRuntimeFiles follows them into dist + SW precache.
  const loader = await read('lazy-home-today.js');
  assert.match(loader, /import\('\.\/morning-digest-bundle\.js'\)/, 'one lazy bundle chunk, not four');
  const bundle = await read('morning-digest-bundle.js');
  for (const mod of ['home-today.js', 'field-day-sheet.js', 'owner-digest.js', 'daily-partner-digest.js']) {
    assert.ok(bundle.includes(`from './${mod}'`), `bundle re-exports ${mod}`);
  }
  assert.match(app, /from '\.\/lazy-home-today\.js'/);
  assert.ok(!/import\('\.\/(?:field-day-sheet|owner-digest|daily-partner-digest)\.js'\)/.test(app),
    'app.js reaches digest modules only through the one lazy bundle');
});

test('Morning/Share setup defers to idle, first interaction, or Share menu open — taps are held and replayed', async () => {
  const app = await read('app.js');
  assert.match(app, /scheduleHomeTodaySetup\(\{/);
  assert.ok(!/^\s*setupHomeTodaySection\(\{/m.test(app), 'boot render must not call setup directly');
  assert.match(app, /requestIdleCallback\(\(\) => \{ flush\(\); \}, \{ timeout: 2000 \}\)/);
  assert.match(app, /addEventListener\('pointerdown', onInteract, true\)/);
  assert.match(app, /addEventListener\('keydown', onInteract, true\)/);
  assert.match(app, /homeShareMenu/);
  assert.match(app, /MORNING_TAP_SELECTOR = '#copyMorningBriefingBtn, #sendDailySummaryWhatsAppBtn, #fieldDaySheetBtn, \.morning-pill'/);
  assert.match(app, /flush\(\)\.then\(\(ok\) => \{ if \(ok\) control\.click\(\); \}\)/, 'held tap replays after wiring');
  // Once loaded, later dashboard renders refresh synchronously as before.
  assert.match(app, /if \(morningModule\) \{ runMorningSetups\(\); return; \}/);
  // Owner digest binds buttons before the chunk arrives and retries on failure.
  assert.match(app, /ownerDigestLoadPromise = null; throw err;/);
  assert.match(app, /loadOwnerDigest\(\)\.then\(\(\) => renderOwnerDigest\(\)\)/);
});

test('lazy modules still ship in the runtime graph (offline precache, zero deletion)', async () => {
  const { files, missing } = await collectRuntimeFiles(ROOT);
  assert.deepEqual(missing, []);
  for (const f of ['lazy-home-today.js', 'morning-digest-bundle.js', 'home-today.js', 'morning-briefing.js', 'owner-digest.js', 'daily-partner-digest.js', 'field-day-sheet.js']) {
    assert.ok(files.includes(f), `${f} stays in the runtime graph`);
  }
  assert.equal(PERF_BUDGET.maxFirstLoadRequests, 25, 'first-load request cap unchanged');
});

test('build preloads only static boot chunks and counts only static first-load requests', async () => {
  const build = await read('build.mjs');
  assert.match(build, /export async function staticChunkPreloads/);
  assert.match(build, /const chunkFiles = await staticChunkPreloads\(dist, jsEntries\.filter\(f => !SECONDARY_SCRIPTS\.includes\(f\)\)\);/);
  assert.match(build, /extractReferences\(source, '\.js', \{ staticOnly: true \}\)/);
  assert.ok(!build.includes('const chunkFiles = (await readdir(dist)).filter'),
    'lazy chunks are no longer modulepreloaded on first load');
});

test('bottom nav is Home/Customers/Collection/Dues/More with the dues badge on the Dues tab', async () => {
  const index = await read('index.html');
  const nav = index.match(/<nav class="mobile-bottom-nav"[^>]*>(.*?)<\/nav>/s)[1];
  const tabs = [...nav.matchAll(/data-mobile-nav="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['home', 'customers', 'collection', 'dues', 'more']);
  assert.match(nav, /data-mobile-nav="dues" class="has-badge"/);
  assert.match(nav, /id="bottomNavBadgeDues" class="bottom-nav-badge badge-alert" data-nav-badge="dues"/);
  assert.ok(!nav.includes('data-nav-badge="collection"'), 'badge no longer sits on Collection');
  assert.ok(!nav.includes('data-mobile-nav="reports"'), 'Reports left the bottom bar');
  // Zero deletion: Reports and Dues Recovery stay reachable from More,
  // and the More recovery badge alias is kept.
  assert.match(index, /data-mobile-more="reports">Reports</);
  assert.match(index, /data-mobile-more="recovery">Dues Recovery<span class="more-menu-badge badge-alert" data-nav-badge="recovery" data-nav-badge-alias="dues"/);
  assert.match(index, /id="duesRecoveryPanel"/);
  assert.match(index, /id="billingReportsView"/);
});

test('owner-ui routes Dues to the dues recovery panel and keeps Reports routing', async () => {
  const owner = await read('owner-ui.js');
  assert.match(owner, /else if\(action==='dues'\)\{if\(window\.screenRouter\?\.go\)\{window\.screenRouter\.go\('recovery'\);/);
  const router = await read('screen-router.js');
  assert.match(router, /if \(action === 'dues'\) return \{ screen: 'recovery', anchor: '#duesRecoveryPanel' \};/,
    'bottom Dues tab routes to Dues Recovery like More > Dues Recovery');
  assert.match(owner, /else if\(action==='reports'\)\{switchView\('reports'\);\$\('#billingReportsView'\)\.scrollIntoView/, 'stale-shell Reports tab still routes');
  assert.match(owner, /else if\(action==='bills'\|\|action==='reports'\)/, 'More > Reports/Bills unchanged');
  assert.match(owner, /else if\(action==='recovery'\)\{switchView\('reports'\);\$\('#duesRecoveryPanel'\)/, 'More > Dues Recovery unchanged');
  assert.match(owner, /cur==='reports'\?'dues'/, 'aria-current act map names the Dues tab');
});

test('nav_dues exists in English and Urdu with bottom-nav mapping (i18n parity)', async () => {
  assert.equal(TRANSLATIONS.en.nav_dues, 'Dues');
  assert.equal(TRANSLATIONS.ur.nav_dues, 'بقایا');
  assert.equal(t('nav_dues', 'en'), 'Dues');
  assert.equal(t('nav_dues', 'ur'), 'بقایا');
  assert.equal(TRANSLATIONS.en.nav_reports, 'Reports', 'nav_reports kept (zero deletion)');
  assert.equal(TRANSLATIONS.ur.nav_reports, 'رپورٹس');
  const lang = await read('nav-language.js');
  assert.match(lang, /dues: 'nav_dues',/);
  assert.match(lang, /reports: 'nav_reports',/);
});

test('nav.css keeps bottom-nav labels and badge inside their 360px tab, no new hex', async () => {
  const css = await read('nav.css');
  const block = css.slice(css.indexOf('Load/Nav 2026-12-21'));
  assert.ok(!block.includes('@media'), 'rules ride the existing 620px media block, no new media census entry');
  assert.match(block, /\.bottom-nav-label \{[^}]*max-width: 100%;[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/s);
  assert.match(block, /\.bottom-nav-badge \{[^}]*box-sizing: border-box;[^}]*max-width: calc\(100% - var\(--space-1\)\);/s);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no new hex colour');
  assert.ok(!/font-weight:\s*(?!800)/.test(block), 'weight-800 lock untouched');
});
