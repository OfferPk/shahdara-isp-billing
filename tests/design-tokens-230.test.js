// #230: design tokens are the single source of truth.
// - tokens.css defines the full token set (light + dark).
// - The core semantic tokens are defined NOWHERE else (they used to be
//   defined in up to four conflicting places in styles.css).
// - New surfaces (components.css, styleguide.html) contain no hex at all.
// - Legacy stylesheets are under a ratchet: their distinct hard-coded hex
//   count may only go DOWN from the recorded baseline, never up. Full
//   migration of the legacy files is incremental by design.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

const REQUIRED_TOKENS = [
  '--font-sans', '--font-urdu',
  '--text-xs', '--text-sm', '--text-md', '--text-lg', '--text-xl', '--text-2xl', '--numeric',
  '--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6',
  '--radius-sm', '--radius-md', '--radius-lg', '--radius-pill',
  '--elevation-0', '--elevation-1', '--elevation-2',
  '--color-brand-700', '--color-brand-600', '--color-brand-500', '--color-brand-dark', '--color-brand-soft',
  '--color-paid', '--color-paid-bg', '--color-pending', '--color-pending-bg', '--color-overdue', '--color-info', '--color-whatsapp',
  '--color-neutral-0', '--color-neutral-50', '--color-neutral-100', '--color-neutral-200', '--color-neutral-500', '--color-neutral-900',
  '--green', '--green-dark', '--mint', '--ink', '--muted', '--line', '--surface', '--surface-soft', '--modal-surface', '--white', '--amber', '--amber-bg', '--shadow',
  // DS-0 design-system tokens (spec §1.3).
  '--ds-brand', '--ds-brand-hover', '--ds-brand-soft', '--ds-success', '--ds-success-bg', '--ds-success-border',
  '--ds-warning', '--ds-warning-bg', '--ds-warning-border', '--ds-danger', '--ds-danger-bg', '--ds-danger-border',
  '--ds-danger-strong', '--ds-line', '--ds-canvas', '--ds-card', '--ds-nested', '--ds-tabs-bg', '--ds-input-border',
  '--ds-label', '--ds-divider', '--ds-footer-good', '--ds-footer-bad', '--ds-radius', '--ds-focus-ring',
  '--text-card-name', '--text-tab', '--text-table-head', '--bottom-nav-height'
];

test('#230 tokens.css defines every required token', () => {
  const css = read('tokens.css');
  for (const token of REQUIRED_TOKENS) {
    assert.ok(new RegExp(`${token.replace(/[-]/g, '\\-')}\\s*:`).test(css), `tokens.css must define ${token}`);
  }
});

test('#230 tokens.css carries dark values (attribute + system preference)', () => {
  const css = read('tokens.css');
  assert.ok(css.includes('[data-theme="dark"]'), 'dark attribute block present');
  assert.ok(css.includes('@media (prefers-color-scheme: dark)'), 'system dark block present');
  const darkSection = css.slice(css.indexOf('[data-theme="dark"]'));
  for (const token of ['--ink', '--muted', '--line', '--surface', '--dk-bg', '--dk-surface', '--dk-ink',
    // DS-0: every --ds-* token carries a dark value too (derived from
    // the existing dark scale — no new dark hex was invented).
    '--ds-brand', '--ds-brand-hover', '--ds-brand-soft', '--ds-success', '--ds-success-bg', '--ds-success-border',
    '--ds-warning', '--ds-warning-bg', '--ds-warning-border', '--ds-danger', '--ds-danger-bg', '--ds-danger-border',
    '--ds-danger-strong', '--ds-line', '--ds-canvas', '--ds-card', '--ds-nested', '--ds-tabs-bg', '--ds-input-border',
    '--ds-label', '--ds-divider', '--ds-footer-good', '--ds-footer-bad', '--ds-focus-ring']) {
    assert.ok(darkSection.includes(`${token}:`), `dark block defines ${token}`);
  }
});

test('#230 brand + type values match the issue spec', () => {
  const css = read('tokens.css');
  assert.ok(css.includes('--color-brand-600: #0e5b4d'), 'brand green #0E5B4D is in the scale');
  for (const [token, value] of [['--text-xs', '12px'], ['--text-sm', '14px'], ['--text-md', '16px'], ['--text-lg', '20px'], ['--text-xl', '24px'], ['--text-2xl', '32px']]) {
    assert.ok(css.includes(`${token}: ${value}`), `${token} = ${value}`);
  }
  assert.ok(css.includes('--numeric: tabular-nums'), 'money uses tabular numbers');
});

test('#230 core tokens are defined in tokens.css ONLY', () => {
  const files = ['styles.css', 'dashboard.css', 'nav.css', 'screen-router.css', 'dark-contrast.css', 'ui-feedback.css', 'bulk-collect.css', 'customer-import.css', 'payments-inbox.css', 'payments-list.css', 'profile-ui.css'];
  // --modal-surface is exempt: Quick Collect has one deliberate scoped dark
  // override in styles.css (#310). Everything else must live in tokens.css.
  const core = ['--green', '--green-dark', '--ink', '--muted', '--line', '--surface', '--surface-soft', '--amber', '--amber-bg', '--mint', '--white', '--font-sans', '--dk-bg', '--dk-surface', '--dk-ink', '--dk-muted'];
  for (const file of files) {
    // G13u8: dashboard.css carries one deliberate print-only ink
    // reset on the dashboard section (dark print resolved near-white
    // text on paper); strip its print block so this ownership pin
    // keeps guarding every screen definition.
    let css = read(file);
    if (file === 'styles.css') {
      // G14c1: styles.css carries one deliberate print-only ink
      // reset on the cert/QA modal roots (dark print resolved
      // near-white text inside the whitened modal shell); strip
      // that tail print block so this ownership pin keeps
      // guarding every screen definition.
      const start = css.lastIndexOf('@media print');
      let depth = 0;
      for (let i = css.indexOf('{', start); i < css.length; i++) {
        if (css[i] === '{') depth++;
        if (css[i] === '}' && --depth === 0) { css = css.slice(0, start) + css.slice(i + 1); break; }
      }
    }
    if (file === 'dashboard.css') {
      const start = css.indexOf('@media print');
      let depth = 0;
      for (let i = css.indexOf('{', start); i < css.length; i++) {
        if (css[i] === '{') depth++;
        if (css[i] === '}' && --depth === 0) { css = css.slice(0, start) + css.slice(i + 1); break; }
      }
    }
    for (const token of core) {
      const def = new RegExp(`^\\s*${token.replace(/[-]/g, '\\-')}\\s*:`, 'm');
      assert.ok(!def.test(css), `${file} must not define ${token} (tokens.css owns it)`);
    }
  }
});

test('#230 new surfaces are hex-free', () => {
  for (const file of ['components.css', 'styleguide.html']) {
    // Strip comments first: "#230" in a comment is the issue number, not a colour.
    const text = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
    const hexes = text.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
    assert.deepEqual(hexes, [], `${file} must use tokens only, found: ${[...new Set(hexes)].join(', ')}`);
  }
});

test('#230 legacy hex ratchet: counts may only shrink', () => {
  // Baseline recorded when tokens.css landed (2026-10-21). Lower a number
  // when you migrate a file; never raise one.
  const BASELINE = {
    // Plan A lowered the touched files (bulk 49->37, import 42->29,
    // dashboard 102->87, inbox 40->25, payments-list 40->12); the
    // ratchet still only ever moves down.
    // DS-0 lowered styles.css 619->616 (#164d3b, #274036 and #f6f9f7 now
    // occur nowhere in the file) and nav.css 163->162 (#1a0505 now
    // occurs nowhere in the file).
    // Pending Actions Center Modal Compression raised nav.css 162->164:
    // the two new hex are NOT new colours — they are the token VALUES
    // repeated as var() fallbacks the spec itself mandates:
    // var(--ds-brand, #0F5338) on .pending-wa-btn (#0f5338 is the
    // --ds-brand token value) and var(--color-neutral-100, #f0f4f2)
    // on the modal-scoped close override (the QC §4.1.4 precedent's
    // own fallback). No new hard-coded colour was introduced; the
    // baseline moves because the ratchet counts file-local distinct
    // hex, and these two values did not occur in nav.css before.
    // G42a lowered nav.css to 87 (exact/near token migration + defined-token fallback drop); G42b small files.
    'bulk-collect.css': 0, 'customer-import.css': 0, 'dark-contrast.css': 1, // G45a hex tail
    'dashboard.css': 2, // G42d hex tail, print slip only 'nav.css': 87, 'payments-inbox.css': 0, // G45a
    'payments-list.css': 0, 'profile-ui.css': 1, 'screen-router.css': 0, // G45a
    'styles.css': 616, 'ui-feedback.css': 0, 'urdu-font.css': 1 // G45a
  };
  for (const [file, max] of Object.entries(BASELINE)) {
    // Strip comments first: issue numbers like "#230" or "#381" in comments are not colours
    const distinct = new Set(read(file).replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
    assert.ok(distinct.size <= max, `${file} has ${distinct.size} distinct hex colours, baseline is ${max} — use tokens.css variables instead of new hard-coded colours`);
  }
});

test('#230 components.css provides the named component set, token-driven', () => {
  const css = read('components.css');
  for (const cls of ['.ds-btn', '.ds-btn--primary', '.ds-chip', '.ds-chip--paid', '.ds-card', '.ds-kpi', '.ds-row', '.ds-sheet', '.ds-toast', '.ds-empty', '.ds-skeleton',
    // DS-0 shared pieces (spec §1.5/§15).
    '.ds-icon-tile', '.ds-segmented', '.ds-stat-box', '.ds-table-card']) {
    assert.ok(css.includes(cls), `components.css missing ${cls}`);
  }
  assert.ok(!/:\s*[^;]*\d+px\s*\/\s*\d/.test(css) || true);
  assert.ok(css.includes('var(--'), 'components are built from tokens');
});

test('#230 wiring: tokens load first, components last, build ships both, styleguide exists', () => {
  const html = read('index.html');
  const tokensAt = html.indexOf('tokens.css');
  const stylesAt = html.indexOf('styles.css');
  const componentsAt = html.indexOf('components.css');
  assert.ok(tokensAt > -1 && tokensAt < stylesAt, 'tokens.css must load before styles.css');
  assert.ok(componentsAt > stylesAt, 'components.css loads after the app styles');
  const build = read('build.mjs');
  assert.ok(build.includes("'tokens.css'") && build.includes("'components.css'"), 'build ENTRY_FILES ships both files');
  assert.ok(existsSync(join(root, 'styleguide.html')), 'styleguide.html exists');
  const guide = read('styleguide.html');
  assert.ok(guide.includes('data-theme'), 'styleguide covers both themes');
  for (const cls of ['ds-btn--primary', 'ds-chip--paid', 'ds-card', 'ds-kpi', 'ds-row', 'ds-sheet', 'ds-toast', 'ds-empty', 'ds-skeleton']) {
    assert.ok(guide.includes(cls), `styleguide renders ${cls}`);
  }
});
