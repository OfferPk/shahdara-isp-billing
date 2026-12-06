// Field & Network Tools modal — 4 fixes (35th, December Phase 2).
// Variant D (prep §3): 24px tint chips + 8px 8px padding + 12.5px font —
// the spec's literal 30px chip / 10px vertical padding costs +96px modal
// height and ~15 truncated labels, so it is NOT applied here.
// Fix 2 (close button) is a NO-OP: the global close-button sweep (20th)
// owns #closeFieldToolsModalBtn — this item must leave it exactly as-is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const css = read('nav.css');
const html = read('index.html');

// The ≤600px block that holds the field-tools rules (nav.css has more than
// one 600px media query; take the one containing .field-tools-grid).
function media600Block(source) {
  const start = source.indexOf('@media (max-width: 600px)');
  let i = start;
  while (i !== -1) {
    const open = source.indexOf('{', i);
    let depth = 1;
    let j = open + 1;
    while (j < source.length && depth > 0) {
      if (source[j] === '{') depth++;
      else if (source[j] === '}') depth--;
      j++;
    }
    const block = source.slice(i, j);
    if (block.includes('.field-tools-grid')) return block;
    i = source.indexOf('@media (max-width: 600px)', j);
  }
  throw new Error('no ≤600px block containing .field-tools-grid found');
}

function ruleBody(block, selector) {
  const idx = block.indexOf(selector);
  assert.ok(idx !== -1, `${selector} rule exists`);
  const open = block.indexOf('{', idx);
  let depth = 1;
  let j = open + 1;
  while (j < block.length && depth > 0) {
    if (block[j] === '{') depth++;
    else if (block[j] === '}') depth--;
    j++;
  }
  return block.slice(open + 1, j - 1);
}

const phone = media600Block(css);

test('field tools: ≤600px grid uses minmax(0, 1fr) so tracks cannot grow past the body', () => {
  const grid = ruleBody(phone, '.field-tools-grid');
  assert.ok(grid.includes('grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);'),
    'grid tracks are minmax(0, 1fr), not bare 1fr (bare 1fr grows to min-content and overflows 22px)');
  assert.ok(grid.includes('gap: 8px;'), 'grid gap stays 8px');
});

test('field tools: body hides horizontal overflow and has a slim scrollbar', () => {
  const body = ruleBody(css, '.field-tools-body');
  assert.ok(body.includes('overflow-x: hidden;'), 'body overflow-x is hidden');
  assert.ok(body.includes('overflow-y: auto;'), 'body overflow-y stays auto');
  assert.ok(body.includes('scrollbar-width: thin;'), 'body scrollbar is thin');
  assert.ok(css.includes('.field-tools-body::-webkit-scrollbar {'), 'webkit scrollbar rule exists');
  assert.ok(css.includes('.field-tools-body::-webkit-scrollbar-thumb {'), 'webkit scrollbar thumb rule exists');
  assert.ok(css.includes('background: var(--line'), 'scrollbar thumb reuses the --line token');
});

test('field tools: ≤600px buttons are 8px 8px / 12.5px with min-width 0 (variant D)', () => {
  const btn = ruleBody(phone, '.field-tools-btn');
  assert.ok(btn.includes('padding: 8px 8px;'), 'button padding is 8px 8px, not the spec-literal 10px vertical (10px + 24px chip = 46px buttons)');
  assert.ok(btn.includes('font-size: 12.5px;'), 'button font is 12.5px');
  assert.ok(btn.includes('min-width: 0;'), 'button min-width is 0 so it can shrink inside a minmax(0, …) track');
  assert.ok(btn.includes('min-height: 44px;'), '44px floor still holds (24px chip + 16px padding + 2px border = 42px < 44px)');
});

test('field tools: icon chip is 24px with per-group token backgrounds', () => {
  const icon = ruleBody(css, '.field-tools-btn-icon');
  assert.ok(icon.includes('width: 24px;'), 'chip is 24px wide, not the spec-literal 30px');
  assert.ok(icon.includes('height: 24px;'), 'chip is 24px tall');
  assert.ok(icon.includes('display: grid;'), 'chip centres the emoji');
  assert.ok(icon.includes('place-items: center;'), 'chip centres the emoji');
  assert.ok(icon.includes('border-radius: 7px;'), 'chip has a 7px radius');
  const ops = ruleBody(css, '.field-tools-group--ops .field-tools-btn-icon');
  assert.ok(ops.includes('background: var(--qc-mint-bg);'), 'Field Operations chip is the mint token');
  const fiber = ruleBody(css, '.field-tools-group--fiber .field-tools-btn-icon');
  assert.ok(fiber.includes('background: var(--qc-indigo-bg);'), 'Fiber & Optical Metrology chip is the indigo token');
  const plant = ruleBody(css, '.field-tools-group--plant .field-tools-btn-icon');
  assert.ok(plant.includes('background: var(--qc-amber-bg);'), 'Outside Plant chip is the amber token (no teal token exists)');
  assert.ok(!css.includes('--qc-teal-bg'), 'no teal token was invented');
});

test('field tools: the three groups carry their distinguishing classes in index.html', () => {
  assert.ok(html.includes('<section class="field-tools-group field-tools-group--ops">'), 'Field Operations section has --ops');
  assert.ok(html.includes('<section class="field-tools-group field-tools-group--fiber">'), 'Fiber section has --fiber');
  assert.ok(html.includes('<section class="field-tools-group field-tools-group--plant">'), 'Outside Plant section has --plant');
});

test('field tools: Return Loss spans the full row at ≤600px only', () => {
  assert.ok(html.includes('id="speedDialOrlBtn" class="field-tools-btn field-tools-btn--span"'),
    'Return Loss button carries the span class');
  const span = ruleBody(phone, '.field-tools-btn--span');
  assert.ok(span.includes('grid-column: 1 / -1;'), 'span class spans both columns');
  assert.ok(!ruleBody(css, '.field-tools-grid').includes('field-tools-btn--span'),
    'the span rule is NOT in the desktop grid rule (desktop is 3-column, no orphan there)');
});

test('field tools: no scoped :active rule — the global 0.95 press rule stands', () => {
  assert.ok(!/\.field-tools-btn:active/.test(css),
    'a scoped .field-tools-btn:active (0,2,0) would lose to the global (0,2,1) rule and be dead code');
});

test('field tools: close button untouched — the close sweep (20th) owns it', () => {
  const m = html.match(/<button[^>]*id="closeFieldToolsModalBtn"[^>]*>([^<]*)<\/button>/);
  assert.ok(m, 'close button still exists');
  assert.equal(m[1], '↩', 'close glyph is still the back arrow, not ✕');
  assert.ok(m[0].includes('class="field-tools-close-btn"'), 'close class unchanged');
  assert.ok(!/\.field-tools-close-btn\s*\{[^}]*width:\s*34px/.test(css), 'no 34px close override was added here');
});

test('field tools: scope held — no JS, no i18n, no new hex, no new icons', () => {
  assert.ok(!/field-tools-btn--span|field-tools-group--/.test(read('app.js')), 'no JS touched');
  assert.ok(!css.includes('#ecfdf5') && !css.includes('#eef2ff') && !css.includes('#fff7ed'),
    'chip colours come from tokens, not literal hex');
});
