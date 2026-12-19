import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteIndexHtml } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFile(path.join(ROOT, f), 'utf8');

// Babar phone result 2026-12-19: after PR #2937 the app still took
// 10-12s (logo ~3s, skeleton ~8s). Measured cause: ~13.7 MB of
// minified JS to parse, of which 359,067 \uXXXX escapes (Urdu strings)
// were ~2.15 MB, chunks discovered only after app.js parsed, and four
// hidden views rendered synchronously at boot.
test('load-speed phase 2: bundles ship UTF-8, not \\u escapes', async () => {
  const build = await read('build.mjs');
  assert.equal((build.match(/charset: 'utf8'/g) || []).length, 3,
    'entry build, voice worker build and CSS transform all use charset utf8');
  assert.equal((build.match(/legalComments: 'none'/g) || []).length, 3);
});

test('load-speed phase 2: dist index preloads every shared chunk', () => {
  const index = '<link rel="modulepreload" href="./app.js?v=1.11.0" fetchpriority="high">'
    + '<link rel="modulepreload" href="./screen-router.js?v=1.11.0">'
    + '<link rel="stylesheet" href="./styles.css?v=1.11.0">';
  const out = rewriteIndexHtml(index, '?v=1.11.0', ['chunk-AAA111.js', 'chunk-BBB222.js']);
  assert.ok(out.includes('<link rel="modulepreload" href="./chunk-AAA111.js?v=1.11.0">'));
  assert.ok(out.includes('<link rel="modulepreload" href="./chunk-BBB222.js?v=1.11.0">'));
  assert.ok(out.indexOf('chunk-AAA111') > out.indexOf('screen-router.js'),
    'chunk preloads sit with the entry preloads in the head');
  const bare = rewriteIndexHtml(index, '?v=1.11.0');
  assert.ok(!bare.includes('chunk-'), 'no chunks, no preloads invented');
});

test('load-speed phase 2: hidden views do not render at boot', async () => {
  const app = await read('app.js');
  const secondary = app.slice(app.indexOf('const runBootSecondaryRenders'));
  const body = secondary.slice(0, secondary.indexOf('};'));
  assert.ok(body.includes('renderPhase3();'), 'phase-3 views render in deferred secondary renders');
  assert.ok(body.includes('initHelpGuides();'));
  assert.ok(body.includes('setupOpsAccordions();'));
  assert.ok(!app.includes('\nrenderPhase3();\n// SISP-88'),
    'the old synchronous top-level renderPhase3 call is gone');
  assert.ok(app.includes("document.addEventListener('pointerdown', flushBootSecondary"),
    'first tap flushes deferred renders before the click lands');
});

test('load-speed phase 2: customers view starts hidden, app preload is high priority', async () => {
  const index = await read('index.html');
  assert.ok(index.includes('<section id="customersView" class="page-view" hidden'),
    'customers view hidden until the router shows it (home is the default screen)');
  assert.ok(index.includes('<link rel="modulepreload" href="./app.js?v=1.11.0" fetchpriority="high">'));
});
