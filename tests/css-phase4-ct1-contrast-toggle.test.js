import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// CT1 high-contrast toggle: data-contrast="more" on <html>,
// persisted as shahdara_contrast, pre-paint in the head script,
// drawer button with aria-pressed, token lift inside the
// @layer screens wrapper (never unlayered, so layer migrations
// cannot silently change the winner), screen-scoped so print
// keeps its reset values, existing tokens only (no new hex).

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const index = read('index.html');
const app = read('app.js');
const tokens = read('tokens.css');
const navLang = read('nav-language.js');
const backup = read('qa-backup-csv-import.js');

test('pre-paint head script applies stored or system contrast', () => {
  assert.match(index, /localStorage\.getItem\('shahdara_contrast'\)/);
  assert.match(index, /prefers-contrast: more/);
  assert.match(index, /setAttribute\('data-contrast','more'\)/);
});

test('drawer contrast button sits after theme with aria-pressed', () => {
  const themeAt = index.indexOf('id="drawerThemeToggleBtn"');
  const contrastAt = index.indexOf('id="drawerContrastToggleBtn"');
  const railAt = index.indexOf('id="sidebarRailToggle"');
  assert.ok(themeAt > -1 && contrastAt > themeAt && railAt > contrastAt);
  assert.match(index, /id="drawerContrastToggleBtn"[^>]*aria-pressed="false"/);
  assert.match(index, /id="drawerContrastToggleBtn"[^>]*aria-label="Toggle high contrast"/);
  // Not a .theme-toggle: initTheme must never claim this button.
  assert.doesNotMatch(index, /id="drawerContrastToggleBtn"[^>]*class="[^"]*(?:^|\s)theme-toggle(?:\s|")/);
});

test('initContrast persists choice and mirrors aria-pressed', () => {
  assert.match(app, /function initContrast\(\)/);
  assert.match(app, /localStorage\.setItem\('shahdara_contrast', 'more'\)/);
  assert.match(app, /localStorage\.removeItem\('shahdara_contrast'\)/);
  assert.match(app, /btn\.setAttribute\('aria-pressed'/);
  assert.match(app, /initTheme\(\);\nfunction initContrast/);
  assert.match(app, /initContrast\(\);/); assert.ok(app.includes('initHelpGuides();'), 'help guides init deferred to boot secondary renders (load-speed phase 2)');
});

test('token lift is layered, screen-scoped, light + dark + system twin', () => {
  const layerAt = tokens.indexOf('@layer screens {');
  const lightAt = tokens.indexOf('html[data-contrast="more"] {');
  const darkAt = tokens.indexOf('html[data-contrast="more"][data-theme="dark"] {');
  const twinAt = tokens.indexOf('html[data-contrast="more"]:not([data-theme="light"]) {');
  const printAt = tokens.indexOf('@media print {');
  assert.ok(layerAt > -1 && lightAt > layerAt && darkAt > lightAt && twinAt > darkAt && printAt > twinAt);
  assert.match(tokens, /@media screen \{\n  html\[data-contrast="more"\]/);
  assert.match(tokens, /@media screen and \(prefers-color-scheme: dark\)/);
  // Light lift: muted/line/surface-soft + aliases.
  assert.match(tokens, /html\[data-contrast="more"\] \{\n    --muted: var\(--color-neutral-900\);/);
  assert.match(tokens, /--line: var\(--color-neutral-500\);/);
  assert.match(tokens, /--surface-soft: var\(--color-neutral-0\);/);
  assert.match(tokens, /--ds-label: var\(--color-slate-900\);/);
  assert.match(tokens, /--text-muted: var\(--color-slate-900\);/);
  // Dark lift both ways.
  assert.equal((tokens.match(/--muted: var\(--dk-ink\);/g) || []).length, 2);
  assert.equal((tokens.match(/--line: var\(--dk-muted\);/g) || []).length, 2);
  assert.equal((tokens.match(/--surface-soft: var\(--dk-bg\);/g) || []).length, 2);
});

test('i18n keys, aria map and backup registry carry the toggle', () => {
  assert.match(navLang, /contrast_toggle: 'Toggle high contrast'/);
  assert.match(navLang, /contrast_toggle_title: 'High contrast/);
  assert.match(navLang, /'Toggle high contrast': 'زیادہ واضح رنگ بدلیں'/);
  assert.match(backup, /\{ key: 'shahdara_contrast', label: 'User Contrast Preference/);
});
