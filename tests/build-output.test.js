import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { builtinModules } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, countFirstLoadRequests, isVoiceLazyFile, isInstallIconFile, isLazyViewFile } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await listFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

// Independent (deliberately simple) reference scanner so the test does not just re-use build.mjs logic.
function localRefs(source, file) {
  const refs = [];
  const add = ref => {
    if (!ref || /^(?:[a-z]+:|\/\/|#)/i.test(ref)) return;
    // Node.js builtin modules (module, worker_threads, fs, ...) are resolved
    // by the Node runtime, never shipped in dist — they are not relative
    // references. Vendored Emscripten glue (wasm/ort-wasm-simd-threaded.
    // jsep.mjs, voice hotfix #2) calls import('module') / import(
    // 'worker_threads') inside Node-environment branches that never run in
    // the browser. Bare npm package names are NOT skipped: an unbundled
    // bare import in dist is still a real failure (see the tesseract test).
    const bare = ref.split(/[?#]/)[0];
    if (builtinModules.includes(bare)) return;
    const clean = bare;
    if (!clean || clean.endsWith('/')) return;
    refs.push(path.posix.normalize(path.posix.join(path.posix.dirname(file), clean)));
  };
  if (file.endsWith('.js') || file.endsWith('.mjs')) {
    for (const m of source.matchAll(/(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]/g)) add(m[1]);
    for (const m of source.matchAll(/(?:^|[;\s{])import\s*['"]([^'"]+)['"]/gm)) add(m[1]);
    for (const m of source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) add(m[1]);
  } else if (file.endsWith('.html')) {
    for (const m of source.matchAll(/\s(?:src|href)="([^"]+)"/g)) add(m[1]);
    for (const m of source.matchAll(/serviceWorker\.register\('([^']+)'/g)) add(m[1]);
  } else if (file.endsWith('.webmanifest')) {
    for (const m of source.matchAll(/"src"\s*:\s*"([^"]+)"/g)) add(m[1]);
  }
  return refs;
}

test('production build publishes every module, stylesheet and asset the app references (#208, bundled #219)', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'shahdara-dist-'));
  try {
    await build({ root: ROOT, dist, quiet: true });
    const files = new Set(await listFiles(dist));
    for (const entry of ['index.html', 'app.js', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'app.bundle.css']) assert.ok(files.has(entry), `dist contains ${entry}`);

    const unresolved = [];
    let checked = 0;
    for (const file of files) {
      if (!/\.(m?js|html|webmanifest)$/.test(file)) continue;
      const source = await readFile(path.join(dist, file), 'utf8');
      for (const ref of localRefs(source, file)) {
        checked += 1;
        if (!files.has(ref)) unresolved.push(`${file} -> ${ref}`);
      }
    }
    assert.ok(checked >= 10, `expected to check the bundled reference graph, checked ${checked} references`);
    assert.deepEqual(unresolved, [], `every relative reference in dist resolves to a file in dist`);

    // #219: the 100+ source modules ship inside the bundles, not as separate
    // files/requests. The bundle must actually contain the whole graph: it is
    // megabytes, not a hand-picked subset, and source modules do not ship loose.
    // Voice payment (Option 1, R4): the Whisper model files, the WASM runtime
    // and the two lazy voice entries ship in dist/ but are NOT first-load
    // files — they load on the first mic tap only, on demand. The 25-file
    // budget still applies to everything else, unchanged.
    const app = await readFile(path.join(ROOT, 'app.js'), 'utf8');
    const appImports = [...app.matchAll(/from\s*'\.\/([^'?]+)/g)].map(m => m[1]);
    assert.ok(appImports.length > 10, 'app.js imports its feature modules');
    // Load phase-4/5: lazy fragments (views/analytics.html,
    // views/dialogs.html) ship precached but are fetched on first open,
    // never on first load — excluded exactly like perf-budget-219.
    // WHY (Load/Nav 2026-12-21): Morning/Digest left the boot graph as
    // one lazy bundle chunk set (+3 dist chunks, precached, loaded on
    // idle/click), and modulepreload now covers only static boot
    // chunks. Dist inventory is therefore 27 while true first-load
    // requests DROP (measured 18, cap 25 unchanged) — the budget is
    // requests, not dist files, so it is asserted on
    // countFirstLoadRequests below / in perf-budget-219.
    const firstLoadFiles = [...files].filter((f) => !isVoiceLazyFile(f) && !isInstallIconFile(f) && !isLazyViewFile(f));
    assert.equal(firstLoadFiles.length, 27, `dist inventory pin (lazy chunks included), got ${firstLoadFiles.length}, not 154 loose files`);
    const firstLoad = await countFirstLoadRequests(dist);
    assert.ok(firstLoad.length <= 25, `first load needs ${firstLoad.length} requests, budget is 25`);
    for (const mod of appImports) assert.ok(!files.has(mod) || mod === 'app.js', `${mod} is bundled, not shipped loose`);
    let bundleBytes = 0;
    for (const file of files) if (file.endsWith('.js')) bundleBytes += (await readFile(path.join(dist, file), 'utf8')).length;
    assert.ok(bundleBytes > 2_000_000, `bundled JS carries the full module graph (${bundleBytes} bytes)`);

    // Tooling and test files never ship.
    for (const file of files) assert.doesNotMatch(file, /^(?:node_modules|tests|\.github|android|dist)\/|^(?:build\.mjs|playwright\.config\.mjs|package(?:-lock)?\.json)$/, `${file} is not a runtime file`);
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('build fails loudly when a referenced runtime file is missing', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'shahdara-root-'));
  const dist = path.join(root, 'dist');
  try {
    const { ENTRY_FILES } = await import('../build.mjs');
    await mkdir(root, { recursive: true });
    for (const file of ENTRY_FILES) await writeFile(path.join(root, file), file === 'app.js' ? "import { x } from './does-not-exist.js?v=1';\n" : (file.endsWith('.webmanifest') ? '{}' : ''));
    await assert.rejects(build({ root, dist, quiet: true }), /does-not-exist\.js \(referenced from app\.js\)/);
    assert.equal(existsSync(path.join(dist, 'index.html')), false, 'a failed build does not leave a partial dist');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a bare npm import that resolves in node_modules builds, an unresolvable one fails (Photo se Hisaab tesseract.js)', async () => {
  // The scanner lazy-loads tesseract.js as a bare import; esbuild
  // bundles it from node_modules, so it is never a collected runtime
  // file (and never copied to dist loose) — but the graph walk must
  // not call it missing.
  const { collectRuntimeFiles } = await import('../build.mjs');
  const { files, missing } = await collectRuntimeFiles(ROOT);
  assert.deepEqual(missing, [], 'the runtime graph has no missing file');
  assert.ok(files.includes('photo-hisaab-scanner.js'), 'the scanner is part of the walked runtime graph');
  assert.ok(!files.some((f) => f.startsWith('node_modules')), 'npm packages are bundled, not collected as runtime files');

  // The same bare-import shape with a package that does not exist must
  // still fail loudly, exactly like a missing relative file.
  const root = await mkdtemp(path.join(os.tmpdir(), 'shahdara-root-bare-'));
  const dist = path.join(root, 'dist');
  try {
    const { ENTRY_FILES } = await import('../build.mjs');
    await mkdir(root, { recursive: true });
    for (const file of ENTRY_FILES) await writeFile(path.join(root, file), file === 'app.js' ? "const m = await import('no-such-package-xyz');\n" : (file.endsWith('.webmanifest') ? '{}' : ''));
    await assert.rejects(build({ root, dist, quiet: true }), /no-such-package-xyz \(referenced from app\.js\)/);
    assert.equal(existsSync(path.join(dist, 'index.html')), false, 'a failed build does not leave a partial dist');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('built service worker precaches exactly the published files under a content-hashed cache (#210)', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'shahdara-dist-sw-'));
  try {
    const files = await build({ root: ROOT, dist, quiet: true });
    const sw = await readFile(path.join(dist, 'sw.js'), 'utf8');
    const cacheName = sw.match(/const CACHE_NAME = '([^']+)';/)?.[1];
    assert.match(cacheName ?? '', /^shahdara-isp-billing-v\d+-[0-9a-f]{10}$/, 'cache name carries a content hash');
    const appFiles = JSON.parse(sw.match(/const APP_FILES = (\[[^\]]*\]);/)[1]);
    // Voice payment (Option 1, R4): the lazy voice files are NOT precached
    // (the ~67 MB model + WASM would make cache.addAll all-or-nothing),
    // so the precache list is the first-load set, not every file in dist.
    const expected = ['./', ...files.filter((f) => f !== 'sw.js' && !isVoiceLazyFile(f) && !isInstallIconFile(f)).map((f) => `./${f}`)];
    assert.deepEqual([...appFiles].sort(), [...expected].sort(), 'precache list == files in dist (minus the worker itself)');
    // Precache = first-load set + lazy fragments/chunks + './'.
    // WHY (Load/Nav 2026-12-21): cap 27 -> 30. Morning/Digest lazy
    // chunks (+3) are precached so they work offline, while true
    // first-load requests drop to a measured 18 (cap 25 unchanged).
    assert.ok(appFiles.length >= 10 && appFiles.length <= 30, `precache is the bundled file set (${appFiles.length} files, #219)`);
    const again = await build({ root: ROOT, dist, quiet: true }) && await readFile(path.join(dist, 'sw.js'), 'utf8');
    assert.equal(again.match(/const CACHE_NAME = '([^']+)';/)[1], cacheName, 'same sources give the same cache name');
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('index.html surfaces a reload prompt when an updated service worker takes control (#210)', async () => {
  const index = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const head = index.slice(0, index.indexOf('<body>'));
  assert.match(head, /addEventListener\('controllerchange'/);
  assert.match(head, /__swUpdatePending/);
  // M9: the prompt itself is the bilingual app toast owned by nav-pwa,
  // fed by the head script's pending-update stash.
  const navPwa = await readFile(path.join(ROOT, 'nav-pwa.js'), 'utf8');
  const navLanguage = await readFile(path.join(ROOT, 'nav-language.js'), 'utf8');
  assert.match(navPwa, /setupSwUpdatePrompt/);
  assert.match(navLanguage, /Naya version tayyar hai/);
  assert.match(navPwa, /location\.reload\(\)/);
});
