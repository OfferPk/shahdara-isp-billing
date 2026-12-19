// G42aa: stable-token quintet migrated; ratchet re-pinned.
// CSS Phase 4 G42f — styles hex tail, brand/emerald/status slice.
// Census at base: styles.css carried hundreds of distinct hex
// values; this slice takes the family whose tokens are defined
// once in the light root and never redefined for dark, so every
// replacement is value-identical in both themes. The minified
// head and comments are untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const body = strip(raw.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n'));
const tokens = strip(read('tokens.css'));
const FAMILY = ['#0e5b4d', '#094338', '#34d399', '#10b981',
  '#047857', '#059669', '#19704e', '#0e7a3d'];

test('G42f: brand/emerald/status hex literals are gone from the body', () => {
  for (const h of FAMILY) {
    assert.ok(!new RegExp(h + '\\b', 'i').test(body), h + ' remains');
  }
});

test('G42f: the family rides its non-flipping tokens', () => {
  const want = { '--color-brand-600': 92, '--color-brand-700': 4,
    '--color-emerald-light': 20, /* #3060 CSS finisher */ '--color-emerald': 20,
    '--color-emerald-dark': 24 /* QC payable CSS batch: confirm + WhatsApp base */ /* QC CSS batch 2026-12-19: Save + Collect gradient top stops */, '--color-success': 16,
    '--color-paid': 13 /* G42aa */, '--color-whatsapp': 7 /* Dues prelock gradient deep stop */ };
  for (const [t, n] of Object.entries(want)) {
    assert.equal(raw.split(`var(${t})`).length - 1, n, t);
  }
});

test('G42f: every token used is defined exactly once, in the light root', () => {
  for (const t of ['--color-brand-600', '--color-brand-700',
    '--color-emerald-light', '--color-emerald', '--color-emerald-dark',
    '--color-success', '--color-paid', '--color-whatsapp']) {
    const defs = tokens.match(new RegExp(t + '\\s*:', 'g')) || [];
    assert.equal(defs.length, 1, t + ' must not flip in dark');
  }
});

test('G42f: token values match the literals they replaced', () => {
  const pairs = [['--color-brand-600', '#0e5b4d'],
    ['--color-brand-700', '#094338'],
    ['--color-emerald-light', '#34d399'],
    ['--color-emerald', '#10b981'],
    ['--color-emerald-dark', '#047857'],
    ['--color-success', '#059669'],
    ['--color-paid', '#19704e'],
    ['--color-whatsapp', '#0e7a3d']];
  for (const [t, h] of pairs) {
    assert.ok(tokens.includes(`${t}: ${h};`), t);
  }
});

test('G42f: distinct hex count dropped and stays bounded', () => {
  const distinct = new Set((raw.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.ok(distinct.size <= 639, String(distinct.size));
});
