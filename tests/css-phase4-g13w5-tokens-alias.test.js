// CSS Phase 4 G13w5 — tokens alias (tokens.css only).
// Duplicate-group dark review: root literal duplicates are
// mostly cross-family dimensions (text/space/radius sharing
// a px step) or colours where one member is theme-frozen
// and the other flips in dark, so aliasing those would
// couple unrelated scales or break the frozen value. The
// safe group is the DS dark set: its dark values were
// derived by reusing the dk dark tokens verbatim, so the
// twelve DS tokens below now alias their dk token in both
// dark blocks (data-theme and prefers-color-scheme).
// Computed values are unchanged; print resets stay
// explicit because an alias computed on the root does not
// re-resolve when its target is reset on a descendant.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--ds-success', '--dk-accent'],
  ['--ds-success-border', '--dk-line'],
  ['--ds-warning-border', '--dk-line'],
  ['--ds-danger-border', '--dk-line'],
  ['--ds-border', '--dk-line'],
  ['--ds-input-border', '--dk-line'],
  ['--ds-divider', '--dk-line'],
  ['--ds-label', '--dk-muted'],
  ['--ds-card', '--dk-surface'],
  ['--ds-tabs-bg', '--dk-surface'],
  ['--ds-nested', '--dk-surface-2'],
  ['--ds-canvas', '--dk-bg'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13w5-1: twelve DS dark tokens alias their dk token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    // CT1 re-pin: ds-canvas repeats in dark contrast blocks.
    assert.equal(tokens.split(decl).length - 1, name === '--ds-canvas' ? 4 : 2, decl);
  }
});

test('G13w5-2: dk targets are defined in both dark blocks', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
});

test('G13w5-3: root light DS values are untouched literals', () => {
  for (const [name] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    assert.ok(!m[1].trim().startsWith('var(--dk-'), name);
  }
});

test('G13w5-4: print resets for the aliased DS tokens stay explicit', () => {
  for (const [name] of ALIASED) {
    assert.ok(printSeg.includes(name + ':'), 'print ' + name);
  }
});

test('G13w5-5: dark alias census and frozen duplicates stay put', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // G13w5: elevation alias plus the twelve DS aliases.
  // G13x1 re-pin: thirteen QC/roster/fm-hud dk aliases joined.
  // G13x4 re-pin: twenty QC/roster/fm-hud colour aliases joined.
  // G13x9 re-pin: twelve DS canonical colour/line aliases joined.
  // G13y2 re-pin: sixteen surface dark tokens alias their
  // canonical token in both dark blocks.
  // G13y7 re-pin: the five close tokens (qc-high, mohalla
  // bands, qc purple border) alias their canonical token
  // in both dark blocks.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
  // Theme-frozen duplicate members are not aliased onto a
  // flipping canonical token.
  assert.ok(rootSeg.includes('--small-slate-frozen:'));
  assert.ok(!tokens.includes('--small-slate-frozen: var('));
});
