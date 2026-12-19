// CSS Phase 4 SK1 — boot skeleton wiring. The .ds-skeleton primitive
// (components.css, G32) gets its first screen: a static aria-hidden
// overlay inside <main> that paints with the head sheets while the app
// bundle parses. app.js removes it on first render; an inline watchdog
// hides it if the bundle never runs, so it can never pulse forever.
// Fixed overlay = the static dashboard beneath keeps its layout, so
// the swap adds no layout shift. No i18n key (aria-hidden), no new
// keyframes, no nav-language.js change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const index = read('index.html');
const app = read('app.js');

test('SK1: skeleton sits inside main, after the shell bar, aria-hidden', () => {
  const mainAt = index.indexOf('<main id="main" aria-busy="true">');
  const barAt = index.indexOf('id="shellLoadingBar"');
  const skelAt = index.indexOf('<div id="bootSkeleton" class="boot-skeleton" aria-hidden="true">');
  assert.ok(mainAt > -1 && barAt > mainAt && skelAt > barAt,
    'main[aria-busy] > shellLoadingBar > bootSkeleton');
  const block = index.slice(skelAt, index.indexOf('</script>', skelAt));
  assert.equal((block.match(/class="ds-skeleton"/g) || []).length, 5,
    'five KPI-shaped bars reuse the G32 primitive');
  assert.match(block, /class="ds-skeleton boot-skeleton-bar"/);
  assert.doesNotMatch(block, /data-i18n|role=|aria-label/,
    'decorative only: no key, no role, no label');
});

test('SK1: watchdog hides the skeleton if the bundle never runs', () => {
  assert.match(index,
    /window\.__bootSkeletonTimer=setTimeout\(function\(\)\{var s=document\.getElementById\('bootSkeleton'\);if\(s\)s\.remove\(\);var m=document\.getElementById\('main'\);if\(m\)m\.removeAttribute\('aria-busy'\);\},8000\);/);
});

test('SK1: app.js removes skeleton + busy state after first render', () => {
  const renderAt = app.indexOf('\nrenderDashboard();\n// SK1: first render done');
  assert.ok(renderAt > -1, 'removal follows the boot renderDashboard()');
  const block = app.slice(renderAt, renderAt + 700);
  assert.match(block, /clearTimeout\(window\.__bootSkeletonTimer\)/);
  assert.match(block, /document\.getElementById\('bootSkeleton'\)\?\.remove\(\)/);
  assert.match(block, /document\.getElementById\('main'\)\?\.removeAttribute\('aria-busy'\)/);
  assert.equal((app.match(/bootSkeleton/g) || []).length, 4,
    'one removal site only');
});

test('SK1: overlay is fixed (no CLS), below nav, hidden in print', () => {
  const style = index.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(style, 'head style block exists');
  assert.match(style[1], /\.boot-skeleton\{position:fixed;inset:0;z-index:1040;/);
  assert.match(style[1], /background:#02130d/,
    'splash background final-logo deep green hai (babar hukum 2026-12-19), theme surface nahi');
  assert.match(style[1], /@media print\{\.boot-skeleton\{display:none\}\}/);
  assert.deepEqual(style[1].match(/#[0-9a-fA-F]{3,8}\b/g), ['#02130d'],
    'sirf logo deep-green hex, koi aur naya hex nahi');
  assert.doesNotMatch(style[1], /@keyframes/, 'pulse stays the G32 ds-pulse');
});

test('SK1: bars mirror the KPI strip geometry at both widths', () => {
  const style = index.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(style, /\.boot-skeleton-grid\{display:grid;grid-template-columns:repeat\(5,minmax\(0,1fr\)\);gap:8px;/);
  assert.match(style, /\.boot-skeleton \.ds-skeleton\{min-height:54px\}/);
  assert.match(style, /@media \(max-width:800px\)\{\.boot-skeleton-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:6px\}\.boot-skeleton \.ds-skeleton\{min-height:44px\}\.boot-skeleton \.ds-skeleton:last-child\{grid-column:1\/-1\}\}/);
});
