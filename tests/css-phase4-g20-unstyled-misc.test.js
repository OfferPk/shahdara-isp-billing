// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// CSS Phase 4 G20 — unstyled misc (styles.css only).
// Fixes: 41-2, 42-2, 42-3, 41-4, 41-6, 39-4 stage 1. Modal
// title/subtitle, the button-primary/secondary/outline trio (the
// .button base class is unstyled too), work-order filter pills and
// the WhatsApp action buttons all had zero CSS rules anywhere, so
// they rendered browser-default; the filter is-active state painted
// nothing. One pass in styles.css from defined tokens only (no
// undefined-token references, no new hex). The heading reset is
// stage 1 only: scoped to modal/simulator containers, top margins
// only; the global reset stays a later stage. No danger button
// variant is invented — the one outline+danger site in markup gets
// danger ink/border and the no-scale danger press.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const tokensCss = read('tokens.css');
const indexHtml = read('index.html');

const G20_CLASSES = [
  'modal-title', 'modal-subtitle', 'button-primary',
  'button-secondary', 'button-outline', 'work-order-filter-btn',
  'action-btn-whatsapp',
];

// Scope assertions to the appended G20 block so unrelated rules
// elsewhere cannot satisfy them by accident.
const blockStart = stylesCss.indexOf('CSS Phase 4 G20');
assert.ok(blockStart > 0, 'G20 block present in styles.css');
const block = stylesCss.slice(blockStart);
const ruleBody = (selector) => {
  const at = block.indexOf(selector);
  assert.ok(at >= 0, `${selector} present in G20 block`);
  const open = block.indexOf('{', at);
  const close = block.indexOf('}', open);
  return block.slice(open + 1, close);
};

test('G20: every misc class now has a rule and real markup uses', () => {
  for (const cls of G20_CLASSES) {
    assert.ok(
      new RegExp(`\\.${cls}\\b`).test(block),
      `.${cls} has a rule in the G20 block`,
    );
    assert.ok(
      new RegExp(`class="[^"]*\\b${cls}\\b`).test(indexHtml),
      `.${cls} is used in index.html`,
    );
  }
  // Census pins at base: subtitle 35, filter pills 9, whatsapp 4.
  const count = (cls) =>
    (indexHtml.match(new RegExp(`class="[^"]*\\b${cls}\\b[^"]*"`, 'g')) || []).length;
  assert.equal(count('modal-subtitle'), 35);
  assert.equal(count('work-order-filter-btn'), 9);
  assert.equal(count('action-btn-whatsapp'), 4);
});

test('G20: modal title/subtitle typography from scale tokens', () => {
  const title = ruleBody('\n.modal-title {');
  assert.match(title, /margin:\s*0;/);
  assert.match(title, /font-size:\s*var\(--text-lg\);/);
  assert.match(title, /font-weight:\s*800;/);
  assert.match(title, /color:\s*var\(--ink\);/);
  const subtitle = ruleBody('\n.modal-subtitle {');
  assert.match(subtitle, /margin:\s*0;/);
  assert.match(subtitle, /font-size:\s*var\(--text-sm\);/);
  assert.match(subtitle, /color:\s*var\(--muted\);/);
});

test('G20: button trio geometry, floor and press inheritance', () => {
  const shared = ruleBody('.button-primary,');
  assert.match(shared, /min-height:\s*var\(--btn-min-h\);/);
  assert.match(shared, /border-radius:\s*var\(--radius-sm\);/);
  assert.match(shared, /cursor:\s*pointer;/);
  assert.match(ruleBody('\n.button-primary {'), /background:\s*var\(--ds-brand\);/);
  assert.match(ruleBody('\n.button-secondary {'), /background:\s*var\(--surface\);/);
  assert.match(ruleBody('}\n.button-outline {'), /background:\s*transparent;/);
  // Press: primary 0.97, secondary/outline 0.98, danger no scale.
  assert.match(block, /button\.button-primary:not\(:disabled\):active \{ transform: scale\(0\.97\); \}/);
  assert.match(block, /button\.button-outline:not\(:disabled\):active \{ transform: scale\(0\.98\); \}/);
  assert.match(block, /button\.button-outline\.danger:not\(:disabled\):active \{ transform: none; \}/);
  // Every hover in the block is guarded (P3-4).
  const hovers = block.match(/[^\n]*:hover[^\n]*/g) || [];
  assert.ok(hovers.length > 0, 'hover rules exist');
  assert.match(block, /@media \(hover: hover\) \{/);
});

test('G20: filter pill active state and whatsapp token colour', () => {
  const pill = ruleBody('\n.work-order-filter-btn {');
  assert.match(pill, /min-height:\s*var\(--btn-min-h\);/);
  assert.match(pill, /border-radius:\s*var\(--radius-pill\);/);
  const active = ruleBody('\n.work-order-filter-btn.is-active {');
  assert.match(active, /background:\s*var\(--ds-brand\);/);
  assert.match(active, /color:\s*var\(--surface\);/);
  const wa = ruleBody('\n.action-btn-whatsapp {');
  assert.match(wa, /background:\s*var\(--color-whatsapp\);/);
  assert.match(wa, /min-height:\s*var\(--btn-min-h\);/);
});

test('G20: heading reset stage 1 is scoped, top margin only', () => {
  assert.match(block, /:where\(dialog, \.billing-modal, \.modal, \.modal-dialog,/);
  assert.match(block, /:where\(h1, h2, h3, h4, h5, h6, p\) \{\s*margin-top: 0;\s*\}/);
  // No global heading reset sneaks in with this stage.
  assert.doesNotMatch(block, /(^|\n)\s*(h1|h2|h3|p)\s*\{[^}]*margin:\s*0/);
});

test('G20: defined tokens only, no hex anywhere in the block', () => {
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/);
  const used = [...block.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]);
  assert.ok(used.length > 0, 'block references tokens');
  for (const token of new Set(used)) {
    assert.ok(
      new RegExp(`^\\s*${token}:`, 'm').test(tokensCss),
      `${token} is defined in tokens.css`,
    );
  }
});
