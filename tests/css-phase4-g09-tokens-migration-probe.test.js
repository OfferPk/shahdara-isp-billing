// CSS Phase 4 G09 — tokens layer migration probe.
// The token sheet still sits in the shared screens
// layer. Moving its wrap to the tokens layer (the
// first, lowest layer) is the next G09 step, and it
// is only safe while three facts hold, pinned here
// so a future rival fails loudly instead of silently
// flipping a winner on migration day:
// 1. The token sheet carries custom properties only,
//    apart from one print flow-root colour, and no
//    important declaration at all (important order
//    reverses across layers, so one would change
//    meaning the moment the wrap moves down).
// 2. No other sheet redefines a token on a root
//    level selector. A root rival in the screens
//    layer would beat the tokens layer regardless
//    of specificity; subtree rivals are safe because
//    a definition on the element itself beats the
//    inherited root value before layers are compared.
// 3. The subtree rivals that do exist stay exactly
//    the known set: the dashboard scope and the
//    print modal list plus the Quick Collect modal.
// This probe passes both before and after the wrap
// rename, so the migration change itself stays a
// one line wrap plus the pins that name the wrap.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const SHEETS = [
  'styles.css', 'dashboard.css', 'nav.css', 'screen-router.css',
  'bulk-collect.css', 'new-customer-tag.css', 'customer-import.css',
  'ui-feedback.css', 'dark-contrast.css', 'payments-list.css',
  'profile-ui.css', 'payments-inbox.css', 'components.css',
  'field-view.css', 'urdu-font.css',
];
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// Minimal rule walker: style rules only, recursing
// into grouping at-rules (layer, media, supports).
function rules(css) {
  const src = strip(css);
  const out = [];
  let i = 0;
  while (i < src.length) {
    const j = src.indexOf('{', i);
    if (j < 0) break;
    const sel = src.slice(i, j).split('}').pop().trim();
    let depth = 1;
    let k = j + 1;
    while (k < src.length && depth > 0) {
      if (src[k] === '{') depth += 1;
      else if (src[k] === '}') depth -= 1;
      k += 1;
    }
    const body = src.slice(j + 1, k - 1);
    if (/^@(media|supports|layer)\b/.test(sel)) out.push(...rules(body));
    else if (!sel.startsWith('@')) out.push([sel, body]);
    i = k;
  }
  return out;
}

function declarations(body) {
  return body.split(';').map((d) => d.trim()).filter((d) => d.includes(':'))
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);
}

const tokenRules = rules(read('tokens.css'));
const tokenNames = new Set();
for (const [, body] of tokenRules) {
  for (const [prop] of declarations(body)) {
    if (prop.startsWith('--')) tokenNames.add(prop);
  }
}

test('G09P-1: the token sheet is custom properties plus one print colour, no important', () => {
  assert.ok(!strip(read('tokens.css')).includes('!important'));
  const nonVar = [];
  for (const [sel, body] of tokenRules) {
    for (const [prop, value] of declarations(body)) {
      if (!prop.startsWith('--')) nonVar.push(sel.replace(/\s+/g, ' ') + ' :: ' + prop + ': ' + value);
    }
  }
  assert.equal(nonVar.length, 1, nonVar.join(' | '));
  assert.ok(nonVar[0].includes('color: var(--ink)'), nonVar[0]);
  assert.ok(nonVar[0].includes('printing-statement'), nonVar[0]);
});

test('G09P-2: token definitions live only on the known root and print selectors', () => {
  const selectors = [...new Set(tokenRules.map(([sel]) => sel.replace(/\s+/g, ' ')))].sort();
  assert.equal(selectors.length, 7, selectors.join(' | '));
  for (const sel of selectors) {
    assert.ok(
      sel === ':root' || sel === '[data-theme="dark"]' ||
      sel.startsWith(':root:not(') || sel.startsWith('html[data-contrast=') ||
      sel.includes('printing-statement'),
      sel,
    );
  }
});

test('G09P-3: no other sheet redefines a custom property at root level', () => {
  for (const f of SHEETS) {
    for (const [sel, body] of rules(read(f))) {
      const rootLevel = sel.split(',').some((s) => /^\s*(:root|html|body|\*)\b/.test(s));
      if (!rootLevel) continue;
      for (const [prop] of declarations(body)) {
        assert.ok(!prop.startsWith('--'), f + ' ' + sel + ' ' + prop);
      }
    }
  }
});

test('G09P-4: subtree token rivals stay exactly the known dashboard and modal set', () => {
  const expected = { 'dashboard.css': 21, 'styles.css': 15 };
  for (const f of SHEETS) {
    let rivals = 0;
    for (const [sel, body] of rules(read(f))) {
      for (const [prop] of declarations(body)) {
        if (tokenNames.has(prop)) {
          rivals += 1;
          assert.ok(
            sel.includes('#billingDashboard') || sel.includes('#quickCollectModal') ||
            sel.includes('.splice-modal'),
            f + ' ' + sel.replace(/\s+/g, ' ').slice(0, 80) + ' ' + prop,
          );
        }
      }
    }
    assert.equal(rivals, expected[f] || 0, f);
  }
});

test('G09P-5: the tokens layer is declared first and the wrap is screens or tokens', () => {
  const lines = read('tokens.css').split('\n');
  assert.equal(lines[0], '@layer tokens, base, components, screens, utilities;');
  assert.ok(lines[1] === '@layer screens {' || lines[1] === '@layer tokens {', lines[1]);
});
