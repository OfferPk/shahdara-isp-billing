import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, countFirstLoadRequests, collectRuntimeFiles, PERF_BUDGET, CSS_BUNDLE, isVoiceLazyFile, isInstallIconFile, isLazyViewFile } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('#219 first load stays within the request budget and the source graph is bundled, not copied', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'shahdara-dist-219-'));
  try {
    const distFiles = await build({ root: ROOT, dist, quiet: true });
    const { files: sourceFiles } = await collectRuntimeFiles(ROOT);
    assert.ok(sourceFiles.length > 100, `source runtime graph is still 100+ files (got ${sourceFiles.length}) — nothing was deleted to hit the budget`);
    // Voice payment (Option 1, R4): the Whisper model files, the WASM
    // runtime and the two lazy voice entries live in dist/ but are NOT
    // first-load files — they load on the first mic tap only, on demand.
    // The 25-request budget still applies to everything else, unchanged.
    // Load phase-4: lazy-view fragments (views/analytics.html) ship in
    // dist and ARE precached (offline first open works), but they are
    // fetched on first open only — excluded from the first-load count,
    // budget number itself unchanged.
    // WHY (Load/Nav 2026-12-21): Morning/Digest left the boot graph as
    // one lazy bundle chunk set (+3 dist chunks, precached, loaded on
    // idle/click), and modulepreload now covers only static boot
    // chunks. Dist inventory is therefore 27 while true first-load
    // requests DROP (measured 18, cap 25 unchanged) — the budget is
    // requests, not dist files, so it is asserted on
    // countFirstLoadRequests below / in perf-budget-219.
    const firstLoadFiles = distFiles.filter((f) => !isVoiceLazyFile(f) && !isInstallIconFile(f) && !isLazyViewFile(f));
    assert.ok(distFiles.includes('views/analytics.html'), 'lazy analytics fragment ships in dist');
    assert.equal(firstLoadFiles.length, 27, `dist inventory pin (lazy chunks included), got ${firstLoadFiles.length}`);

    const firstLoad = await countFirstLoadRequests(dist);
    assert.ok(firstLoad.length <= PERF_BUDGET.maxFirstLoadRequests, `first load needs ${firstLoad.length} requests: ${firstLoad.join(', ')}`);
    assert.ok(firstLoad.includes(CSS_BUNDLE), 'first load uses the single CSS bundle');
    assert.ok(!firstLoad.includes('views/analytics.html'), 'lazy fragment is not a first-load request');
    assert.equal(firstLoad.filter(f => f.endsWith('.css')).length, 1, 'exactly one stylesheet request on first load');

    const index = await readFile(path.join(dist, 'index.html'), 'utf8');
    assert.ok(!/href="\.\/(?:styles|dashboard|nav|screen-router|bulk-collect|customer-import|ui-feedback|dark-contrast|payments-list|profile-ui|payments-inbox)\.css/.test(index), 'dist/index.html no longer links every stylesheet separately');
    assert.ok(index.split('\n').length < 1000, `dist/index.html is minified (${index.split('\n').length} lines, source is ~20k)`);

    // Offline: the service worker precaches every bundled first-load
    // file, so all features (including the shared chunks) work after the
    // first load. The lazy voice files are NOT precached — the ~67 MB
    // model + WASM would make cache.addAll all-or-nothing, and
    // Transformers.js owns those files in the Cache API itself (R4).
    const sw = await readFile(path.join(dist, 'sw.js'), 'utf8');
    const appFiles = JSON.parse(sw.match(/const APP_FILES = (\[[^\]]*\]);/)[1]);
    assert.deepEqual([...appFiles].sort(), ['./', ...distFiles.filter((f) => f !== 'sw.js' && !isVoiceLazyFile(f) && !isInstallIconFile(f)).map((f) => `./${f}`)].sort());
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
