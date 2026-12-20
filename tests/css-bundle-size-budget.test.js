// G29a measure-and-pin: the CSS bundle size budget.
// Slot2 CSS 1926 13-fix batch 2026-12-20: measured main 7acc2e32
// main alone 1,456,177/245,330, batch +1064/+181 = 1,457,241/245,511,
// cap consciously 1457000->1458000, gzip 245500->246000.
// Customers scroll ship 2026-12-20: measured on main a69c867f
// main alone 1,452,827/244,768, batch +560/+144 = 1,453,387/244,912,
// cap consciously 1453000->1454000, gzip 245000->245500.
//
// G29/G30 (critical-CSS split / per-screen lazy sheets) were assessed
// 2026-12-16 and found largely superseded: build.mjs already ships one
// minified app.bundle.css (#219), the service worker precaches it under
// a content-hashed CACHE_NAME, and the one heavy sheet (urdu-font.css,
// ~162 KB gzip of base64 Nastaliq) already loads lazily (#228). The
// route-only sheets together are ~7% of bundle gzip, so splitting them
// out would buy little against cascade-order and offline risk.
//
// What was missing is a weight guard: nothing failed if the bundle
// quietly grew. This test measures the bundle exactly the way build()
// produces it (index.html sheet order, concatenated, esbuild css
// minify) and pins it under PERF_BUDGET caps with ~5% headroom.
// G09: cap raised by the shared-layer wrapper bytes only
// (measured 1,380,320 against the old cap); gzip unmoved.
// Measured at pin time (2026-12-16): 1,321,804 minified bytes,
// 229,158 gzip-9 bytes, 16 sheets, 1,936,193 source bytes.
// G14i6: measured 1,405,243 on main 22f7bac0, rebased
// combined 1,409,160 on main 5d535c46 under its 1410000 cap
// (nav control var spellings; no cap bump needed).
// G14k11: cap 1410000 -> 1412000, measured 1,410,516
// on main 6e991e88 (main alone 1,410,148, already over
// the old cap; Naming-B var spellings longer than hex).
// Rebased on main 446497c6 (G14i7 nav shadow merge):
// merged measured 1,410,982, cap 1412000 unmoved.
// G14k12 Naming-B16: merged measured 1,411,346 on
// main 2c547b33, cap 1412000 unmoved.
// G14k13 Naming-B17: merged measured 1,412,279 on
// main fe9e6812 (main alone 1,411,907 with the Urdu
// dashboard sheet, headroom 93; ride +372), so cap
// 1412000 -> 1413000, headroom 721.
// G14k14 Naming-B18: merged measured 1,412,743
// (ride +416), cap 1413000 unmoved, headroom 257.
// G14k15 Naming-B19: merged measured 1,413,173 on
// main 16e5696a (main alone 1,412,735, headroom 265;
// ride +438 var spellings), crosses 1413000 by 173,
// so cap 1413000 -> 1414000, headroom 827.
// Synced on main 73fb8722: merged measured
// 1,414,107 (current main alone 1,413,669,
// ride +438), cap 1415000 unmoved,
// headroom 893.
// G14k16 Naming-B20: merged measured 1,414,657 on
// main 15ec4e7e (main alone 1,414,141, ride +516
// var spellings), cap 1415000 unmoved, headroom 343.
// Synced on main 9117b567: merged measured
// 1,415,114 (current main alone 1,414,598, ride
// +516), crosses cap 1415000 by 114,
// so cap 1415000 -> 1416000, headroom 886.
// Synced on main 955c61d0 (G14i8 nav modal, item35,
// ui-feedback): merged measured 1,415,476 (main alone
// 1,414,960, ride +516), crosses cap 1415000 by 476,
// cap 1416000 unmoved from sync head, headroom 524.
// Synced on main 2f504e41 (content230, dashboard
// intrinsic, profile-ui cap 1416000, item36): merged
// measured 1,415,553 (main alone 1,415,037, ride
// +516), cap 1416000, headroom 447.
// G14i9 nav gap/size repeats: merged measured
// 1,416,029 on main 1fcfc79a (Naming-B20 merge;
// main alone 1,415,703, ride +326 var spellings),
// crosses cap 1416000 by 29, so cap
// 1416000 -> 1417000, headroom 971. Synced on
// main 2cb1a725: merged 1,416,724 (main alone
// 1,416,398, ride +326), cap 1417000 unmoved
// from item38, headroom 276.
// G14i3-i5: cap 1403000 -> 1405000, measured 1,404,447
// combined on main d4b2e498 (nav var spellings).
// Dues compact re-derive: measured 1,419,343 on main 2d943b6a
// (main alone 1,416,737, ride +2,606), cap 1417000 -> 1421000.
// Dues compact synced on main 5f9b4d02: merged measured
// 1,419,701, cap 1421000 unmoved from dues ride.
// Dues compact synced main f409e15a: merged 1,420,588,
// cap 1421000 -> 1422000 (headroom was 412).
// Dues compact synced main e40ee76c: merged 1,421,285,
// cap 1422000 unmoved.
// Dues filter rows: measured 1,424,146 on main 78e5536b
// (main alone 1,424,004, already over the 1424000 cap after
// parallel merges; ride +142), cap 1424000 -> 1425000,
// headroom 854. Gzip 239,453 under 240000 unmoved.
// Installation Batch B: ride +676 measured on main b8f56bae
// (1,424,799 -> 1,425,475). Synced on main 83cf169d: combined
// measured 1,427,381 (main alone 1,426,705), gzip 240,295 — both
// inside the 1428000/241000 caps the customers batch set, so this
// batch moves no cap.
// Customers C3 plus Quick Collect batch synced on main 3ca1e16f:
// combined measured 1,428,133 (main alone 1,427,381 after
// Installation Batch B, batch +752), cap 1428000 -> 1429000,
// headroom 867. Gzip 240,427 under 241000 unmoved.
// Add Customer F7 re-synced on main 59741b8b (Customers E merged):
// combined fresh-measured 1,432,192 min / 241,172 gzip, cap
// 1432000 -> 1433000 headroom 808, gzip cap 242000 unmoved.
// Add Customer F7 install-details on main b3a31b8f: main alone
// 1,430,421/240,873, batch +656/+113 = 1,431,077/240,986, cap
// 1431000 -> 1432000, gzip cap 241000 -> 242000, conscious bump
// 2026-12-19 (disclosure summary/badge/actions scoped CSS).
// Raising a cap is a conscious decision: update build.mjs, this file's
// Customers compact+stack batch synced on main b8f56bae:
// main measured about 1,424,799, batch about +1,537,
// combined about 1,426,336; cap 1425000 -> 1428000,
// gzip cap 240000 -> 241000, conscious bump 2026-12-18.
// measured note, and say why in the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { indexAssetRefs, PERF_BUDGET } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The 16 linked sheets in cascade order. components.css sits near-last
// on purpose (it wins equal-specificity ties); urdu-font.css must stay
// OUT of this list — it loads on demand via ensureUrduFont() (#228).
const EXPECTED_SHEETS = [
  'tokens.css', 'inter-font.css', 'styles.css', 'dashboard.css',
  'nav.css', 'screen-router.css', 'bulk-collect.css',
  'new-customer-tag.css', 'customer-import.css', 'ui-feedback.css',
  'dark-contrast.css', 'payments-list.css', 'profile-ui.css',
  'payments-inbox.css', 'components.css', 'field-view.css',
];

// Sheets that only serve one route/flow — the G29 lazy candidates.
// Their combined share is the ceiling on what lazy-splitting could
// ever save on first load; pinned small so the verdict stays honest.
const ROUTE_ONLY_SHEETS = [
  'bulk-collect.css', 'new-customer-tag.css', 'customer-import.css',
  'profile-ui.css', 'payments-inbox.css', 'payments-list.css',
  'field-view.css',
];

async function measureBundle() {
  const index = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const { css } = indexAssetRefs(index);
  const sources = new Map();
  for (const file of css) {
    sources.set(file, await readFile(path.join(ROOT, file), 'utf8'));
  }
  let esbuild;
  try {
    esbuild = await import('esbuild');
  } catch {
    throw new Error('esbuild is not installed (run npm ci / npm install) — required to measure the bundle since #219');
  }
  const minify = async (source) =>
    (await esbuild.transform(source, { loader: 'css', minify: true })).code;
  const bundle = await minify(css.map((file) => sources.get(file)).join('\n'));
  const perSheetGzip = new Map();
  for (const file of css) {
    perSheetGzip.set(file, gzipSync(await minify(sources.get(file)), { level: 9 }).length);
  }
  return {
    css,
    minBytes: Buffer.byteLength(bundle),
    gzipBytes: gzipSync(bundle, { level: 9 }).length,
    perSheetGzip,
  };
}

test('G29a bundle is exactly the 16 linked sheets in cascade order, urdu-font stays lazy', async () => {
  const { css } = await measureBundle();
  assert.deepEqual(css, EXPECTED_SHEETS);
  assert.ok(!css.includes('urdu-font.css'), 'urdu-font.css loads on demand (#228), never in the first-load bundle');
});

test('G29a minified bundle stays under the size budget', async () => {
  const { minBytes } = await measureBundle();
  assert.ok(minBytes > 1000000, `bundle is ${minBytes} minified bytes — suspiciously small, measurement or sheet list broken`);
  assert.ok(
    minBytes <= PERF_BUDGET.maxCssBundleMinBytes,
    `app.bundle.css is ${minBytes} minified bytes, budget is ${PERF_BUDGET.maxCssBundleMinBytes} — shrink the CSS or raise the cap consciously in build.mjs with a PR-body rationale`,
  );
});

test('G29a gzipped bundle stays under the size budget', async () => {
  const { gzipBytes } = await measureBundle();
  assert.ok(gzipBytes > 150000, `bundle is ${gzipBytes} gzip bytes — suspiciously small, measurement or sheet list broken`);
  assert.ok(
    gzipBytes <= PERF_BUDGET.maxCssBundleGzipBytes,
    `app.bundle.css is ${gzipBytes} gzip-9 bytes, budget is ${PERF_BUDGET.maxCssBundleGzipBytes} — shrink the CSS or raise the cap consciously in build.mjs with a PR-body rationale`,
  );
});

test('G29a budget caps keep honest headroom (not loosened into uselessness)', async () => {
  const { minBytes, gzipBytes } = await measureBundle();
  assert.ok(
    PERF_BUDGET.maxCssBundleMinBytes <= Math.ceil(minBytes * 1.1),
    `minified cap ${PERF_BUDGET.maxCssBundleMinBytes} is more than 10% above measured ${minBytes} — tighten it back toward measured + ~5%`,
  );
  assert.ok(
    PERF_BUDGET.maxCssBundleGzipBytes <= Math.ceil(gzipBytes * 1.1),
    `gzip cap ${PERF_BUDGET.maxCssBundleGzipBytes} is more than 10% above measured ${gzipBytes} — tighten it back toward measured + ~5%`,
  );
});

test('G29a route-only sheets stay a small share of bundle gzip (lazy-split ceiling)', async () => {
  const { gzipBytes, perSheetGzip } = await measureBundle();
  const routeOnly = ROUTE_ONLY_SHEETS.reduce((sum, file) => sum + perSheetGzip.get(file), 0);
  assert.ok(
    routeOnly < gzipBytes * 0.1,
    `route-only sheets are ${routeOnly} of ${gzipBytes} bundle gzip bytes (${(routeOnly / gzipBytes * 100).toFixed(1)}%) — if this passes 10%, re-open the G29 lazy-split verdict`,
  );
});
