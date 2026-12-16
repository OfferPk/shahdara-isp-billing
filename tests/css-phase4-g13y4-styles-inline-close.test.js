// CSS Phase 4 G13y4 — styles inline symmetric pairs (styles.css
// only). Six symmetric left/right pairs named in the G13x7 tail
// ride the logical shorthand: the global customer results
// dropdown insets (24/14/12px across breakpoints) ride
// inset-inline, and the phase3 view / view-nav side padding
// rides padding-inline. Symmetric values render identically in
// LTR and RTL; the shorthand keeps one declaration per pair.
// Deliberate physical sites stay: amount text-align:right
// columns, the global-search icon/input reserve, print-area
// left:0 anchors, centred left:50% transforms, and the
// remaining symmetric pairs (shell group padding, bottom nav,
// summary accent line, quick-collect padding, combobox list,
// dialog card padding). No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function physicalCensus() {
  const counts = {};
  for (const rule of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const decl of rule[2].split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      const prop = decl.slice(0, i).trim();
      const value = decl.slice(i + 1).trim().replace('!important', '').trim();
      if (['margin-left', 'margin-right', 'padding-left', 'padding-right',
        'border-left', 'border-right', 'left', 'right'].includes(prop)) {
        counts[prop] = (counts[prop] || 0) + 1;
      } else if (prop === 'text-align' && (value === 'left' || value === 'right')) {
        counts[`text-align-${value}`] = (counts[`text-align-${value}`] || 0) + 1;
      }
    }
  }
  return counts;
}

test('G13y4-1: physical census drops by the twelve converted sites', () => {
  const c = physicalCensus();
  // G13z3 converted the last six symmetric pairs (twelve sites):
  // left 13 -> 10, right 4 -> 1, padding-left/right 4 -> 1.
  assert.equal(c['padding-left'], 1);
  assert.equal(c['padding-right'], 1);
  assert.equal(c.left, 10);
  assert.equal(c.right, 1);
  assert.equal(c['text-align-left'] || 0, 0);
  assert.equal(c['text-align-right'], 37, 'amount columns stay physical right');
  assert.equal(Object.values(c).reduce((a, b) => a + b, 0), 50);
});

test('G13y4-2: customer results dropdown insets ride inset-inline', () => {
  assert.ok(bare.includes('.global-customer-results{position:absolute;top:calc(100% - 3px);inset-inline:24px;'));
  assert.ok(bare.includes('.global-customer-results{inset-inline:14px}'));
  assert.ok(bare.includes('.global-customer-results{inset-inline:12px;max-height:260px}'));
  assert.ok(!bare.includes('.global-customer-results{left:'), 'no physical dropdown inset left');
});

test('G13y4-3: phase3 view and view-nav padding ride padding-inline', () => {
  assert.ok(bare.includes('.phase3-view{padding-inline:var(--space-4)}'));
  assert.ok(bare.includes('.view-nav{padding-inline:var(--space-4)}'));
  assert.ok(bare.includes('.view-nav{padding-inline:var(--space-3);gap:6px}'));
});

test('G13y4-4: deliberate physical reserves stay', () => {
  // Search icon sits physical right in both directions.
  assert.ok(bare.includes('.global-search-icon{position:absolute;right:11px;'));
  assert.ok(bare.includes('padding-left: var(--space-2);\n    padding-right: 36px;'),
    'search input physical reserve kept');
});

test('G13y4-5: remaining symmetric pairs converted by G13z3', () => {
  // G13z3 close slice: the pairs named here now ride the logical
  // shorthand at the same symmetric values.
  assert.ok(bare.includes('.mobile-bottom-nav{position:fixed;z-index:1050;inset-inline:0;'));
  assert.ok(bare.includes('.qos-combobox-list {\n  position: absolute;\n  inset-inline: 0;'));
});
