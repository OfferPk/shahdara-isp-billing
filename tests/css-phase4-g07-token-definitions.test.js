// CSS Phase 4 G07 — token definitions (4u-1 + 36-4 + 42-1 + 4b-5
// z layers + 4b-4 radius/spacing scale ends).
//
// The 41 tokens root CSS referenced but defined nowhere are now
// defined in tokens.css, so no declaration is silently dropped and
// no fallback is load-bearing forever. Values are the dominant
// existing fallback at the use sites (aliased where an existing
// token carries that exact light value); this test pins the
// definitions so a later palette PR changes them deliberately,
// never by accident. The G01 checker baseline lists are empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeCss,
  readRootCss,
  BASELINE_UNDEFINED_NO_FALLBACK,
  BASELINE_UNDEFINED_TOKENS,
} from '../scripts/css-check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = readFileSync(join(root, 'tokens.css'), 'utf8');

const DEFINED = {
  '--accent': 'var(--color-brand-600)',
  '--amber-strong': 'var(--amber)',
  '--badge-bg': 'var(--color-slate-100)',
  '--bg': 'var(--color-slate-50)',
  // G13z1 re-pin: root value aliases the canonical
  // neutral token at the identical light value; the
  // dark pair below is unchanged.
  '--bg-card': 'var(--color-neutral-0)',
  '--bg-card-subtle': 'var(--color-slate-50)',
  '--bg-hover': 'rgba(0, 0, 0, 0.05)',
  '--bg-muted': 'var(--color-slate-50)',
  '--bg-soft': '#f4f8f6',
  '--bg-subtle': 'var(--color-slate-50)',
  '--bg-surface': 'var(--color-neutral-0)', // G13z1, as --bg-card
  '--border': 'rgba(0, 0, 0, 0.1)',
  '--border-color': 'var(--ds-line)',
  '--border-width': '1px',
  '--card-bg': 'var(--surface)',
  '--color-partial': 'var(--color-pending)',
  '--ds-muted': 'var(--ds-label)',
  '--ds-surface': 'var(--ds-card)',
  '--ds-tab-active-bg': 'var(--ds-brand-soft)',
  '--ds-tab-active-text': 'var(--ds-brand)',
  '--input-bg': 'var(--surface)',
  '--line-strong': '#c8ded4',
  '--primary-dark': 'var(--color-info)',
  '--primary-light': 'var(--color-info-soft)',
  '--space-xxs': 'var(--space-1)',
  '--space-xs': 'var(--space-2)',
  '--space-sm': 'var(--space-3)',
  '--surface-2': '#f3f7f5',
  '--surface-alt': '#f7fbf9',
  '--surface-bg': 'var(--color-slate-50)',
  '--surface-bg-subtle': '#f6f8fa',
  '--surface-muted': '#f7faf8',
  '--surface-secondary': 'var(--color-slate-50)',
  '--surface-subtle': '#f8faf9',
  '--surface-sunken': '#f0f5f2',
  '--text': 'var(--color-slate-900)',
  '--text-color': 'var(--color-slate-900)',
  '--text-main': 'var(--color-slate-900)',
  '--text-muted': 'var(--color-slate-500)',
  '--text-primary': 'var(--color-slate-900)',
  '--topbar-height': '78px',
  '--z-nav': '1050',
  '--z-sticky': '200',
  '--z-modal': '1060',
  '--z-toast': '1090',
  '--radius-none': '0',
  '--radius-xl': '24px',
  '--space-7': '28px',
  '--space-8': '32px',
};

test('G07 tokens.css defines every formerly-undefined token', () => {
  for (const [token, value] of Object.entries(DEFINED)) {
    assert.ok(
      tokens.includes(`${token}: ${value};`),
      `tokens.css must define ${token}: ${value}`,
    );
  }
});

test('G07 checker finds zero undefined tokens and empty baselines', () => {
  const result = analyzeCss(readRootCss(root));
  assert.deepEqual(result.undefinedTokens, []);
  assert.deepEqual(BASELINE_UNDEFINED_TOKENS, []);
  assert.deepEqual(BASELINE_UNDEFINED_NO_FALLBACK, {});
  assert.deepEqual(
    result.warnings.filter((w) => w.rule.startsWith('undefined-token')),
    [],
  );
});

test('G07 literal-pair tokens carry dark values in both dark blocks', () => {
  // G13y2 re-pin: four of these dark values now alias the
  // canonical token they always duplicated; computed dark
  // values in both blocks are unchanged.
  const darkPairs = {
    '--bg-card': 'var(--color-slate-100)',
    '--bg-surface': 'var(--color-slate-100)',
    '--border': '#334155',
    '--surface-2': 'var(--dk-surface-2)',
    '--surface-sunken': 'var(--dk-bg)',
  };
  for (const [token, value] of Object.entries(darkPairs)) {
    const occurrences = tokens.split(`${token}: ${value};`).length - 1;
    // CT1 re-pin: surface-sunken also repeats in the
    // two dark contrast blocks.
    assert.equal(
      occurrences,
      token === '--surface-sunken' ? 4 : 2,
      `${token}: ${value} must appear in [data-theme=dark] and prefers-color-scheme blocks`,
    );
  }
});

test('G07 --topbar-height follows the real topbar at small widths', () => {
  assert.ok(tokens.includes('@media (max-width: 620px)'));
  assert.ok(tokens.includes(':root { --topbar-height: 58px; }'));
  assert.ok(tokens.includes('@media (max-width: 380px)'));
  assert.ok(tokens.includes(':root { --topbar-height: 56px; }'));
});
