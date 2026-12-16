// CSS Phase 4 G13z7 — styles inline audit (styles.css lane close).
// Close-out audit of the physical inline-direction census after
// G13w8/G13x7/G13y4/G13z3 converted every symmetric pair and every
// direction-following site to logical properties. The remaining
// physical sites are all deliberate and pinned by category here:
// amount/value columns stay physical right in both directions,
// Urdu receipt lines stay right, the global-search icon and its
// input reserve sit physical right, print areas anchor left:0,
// and centred elements use left:50% with a translate. No CSS
// change in this slice; no new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const PHYSICAL = ['margin-left', 'margin-right', 'padding-left', 'padding-right',
  'border-left', 'border-right', 'left', 'right'];

function physicalRows() {
  const rows = [];
  for (const rule of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1].replace(/\s+/g, ' ').trim();
    for (const decl of rule[2].split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      const prop = decl.slice(0, i).trim();
      const value = decl.slice(i + 1).trim().replace('!important', '').trim();
      if (PHYSICAL.includes(prop)) rows.push({ selector, prop, value });
      else if (prop === 'text-align' && (value === 'left' || value === 'right')) {
        rows.push({ selector, prop: `text-align-${value}`, value });
      }
    }
  }
  return rows;
}

test('G13z7-1: physical census is exactly the deliberate remainder', () => {
  const rows = physicalRows();
  const counts = {};
  for (const r of rows) counts[r.prop] = (counts[r.prop] || 0) + 1;
  assert.equal(rows.length, 50);
  assert.equal(counts['text-align-right'], 37);
  assert.equal(counts.left, 10);
  assert.equal(counts.right, 1);
  assert.equal(counts['padding-left'], 1);
  assert.equal(counts['padding-right'], 1);
  // No physical margin or border side remains anywhere in the sheet.
  for (const prop of ['margin-left', 'margin-right', 'border-left', 'border-right']) {
    assert.equal(counts[prop] || 0, 0, `${prop} fully logical`);
  }
  assert.equal(counts['text-align-left'] || 0, 0, 'no physical left alignment remains');
});

test('G13z7-2: left sites are print anchors and centred transforms only', () => {
  const lefts = physicalRows().filter((r) => r.prop === 'left');
  const printAnchors = lefts.filter((r) => r.selector.includes('body.printing-'));
  const centred = lefts.filter((r) => r.value === '50%');
  assert.equal(printAnchors.length, 7, 'seven print-area anchors');
  assert.ok(printAnchors.every((r) => r.value === '0'), 'print anchors sit at left:0');
  assert.equal(centred.length, 3, 'three centred elements');
  for (const sel of ['.toast', '.owner-crown-avatar-crown', '#toast']) {
    assert.ok(centred.some((r) => r.selector.includes(sel)), `${sel} centred physical`);
  }
  assert.equal(printAnchors.length + centred.length, lefts.length,
    'every left site is accounted for');
});

test('G13z7-3: right and padding sites are the global-search reserve only', () => {
  const rows = physicalRows();
  const rights = rows.filter((r) => r.prop === 'right');
  assert.equal(rights.length, 1);
  assert.ok(rights[0].selector.includes('.global-search-icon'));
  assert.equal(rights[0].value, '11px', 'search icon physical right in both directions');
  const pads = rows.filter((r) => r.prop.startsWith('padding-'));
  assert.equal(pads.length, 2);
  assert.ok(pads.every((r) => r.selector.includes('.global-search-control input')),
    'only the search input keeps physical side padding');
  assert.equal(pads.find((r) => r.prop === 'padding-left').value, 'var(--space-2)');
  assert.equal(pads.find((r) => r.prop === 'padding-right').value, '36px',
    'input reserve clears the physical-right icon');
});

test('G13z7-4: text-align right is amount columns and Urdu receipt lines', () => {
  const rights = physicalRows().filter((r) => r.prop === 'text-align-right');
  assert.equal(rights.length, 37);
  const receiptRtl = rights.filter((r) => r.selector.includes('[dir=rtl]')
    || r.selector.includes('.receipt-urdu-script'));
  assert.equal(receiptRtl.length, 4, 'Urdu receipt lines stay physical right');
  // Named amount/value columns that must not flip in RTL.
  for (const sel of ['.transaction-amount', '.payment-amount', '.summary-value',
    '.recovery-amount', '.defaulter-card-due', '.denom-input', '.text-right']) {
    assert.ok(rights.some((r) => r.selector.includes(sel)), `${sel} stays right`);
  }
});

test('G13z7-5: no symmetric physical pair remains unconverted', () => {
  // A rule carrying both sides of a pair with equal values would be
  // a missed logical-shorthand conversion; the only both-sides rule
  // left is the asymmetric search-input reserve pinned above.
  const bothSides = [];
  for (const rule of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = {};
    for (const decl of rule[2].split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      decls[decl.slice(0, i).trim()] = decl.slice(i + 1).trim().replace('!important', '').trim();
    }
    for (const [a, b] of [['left', 'right'], ['padding-left', 'padding-right'],
      ['margin-left', 'margin-right'], ['border-left', 'border-right']]) {
      if (a in decls && b in decls) {
        bothSides.push({ selector: rule[1].replace(/\s+/g, ' ').trim(), a, b, va: decls[a], vb: decls[b] });
      }
    }
  }
  assert.equal(bothSides.length, 1, 'only the search reserve carries both sides');
  assert.ok(bothSides[0].selector.includes('.global-search-control input'));
  assert.notEqual(bothSides[0].va, bothSides[0].vb, 'reserve is asymmetric by design');
});
