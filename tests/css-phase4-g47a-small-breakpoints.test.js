// CSS Phase 4 G47a — small breakpoint + container tail. The last
// off-set width in the small lane (a rare narrow step in
// bulk-collect) consolidates to the de-facto breakpoint set, the
// new-customer-tag scroll containers and the easypaisa table card
// gain overscroll containment like the rest of the lane, and the
// tag pick/review rows skip offscreen rendering like .bc-row.
// Census at base: every other small-lane width already sat on the
// de-facto set, the phone/desktop partition at the shared step is
// exact (max one side, greater-than the other, no gap or overlap),
// and profile/payments-list/field-view hold no scroll containers.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];

test('G47a: every small-lane width sits on the de-facto breakpoint set', () => {
  const allowed = new Set([380, 480, 620, 640, 700, 900, 1150]);
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(/@media[^{]*?(\d+)px/g)) {
      assert.ok(allowed.has(Number(m[1])), `${f}: off-set width ${m[1]}`);
    }
  }
  assert.ok(strip(read('bulk-collect.css')).includes('@media (max-width: 380px) { .cp-plan-row'));
});

test('G47a: phone/desktop partition is exact, no gap or overlap', () => {
  for (const f of ['profile-ui.css', 'screen-router.css']) {
    const css = strip(read(f));
    assert.ok(css.includes('(width > 620px)'), f);
    assert.ok(!css.includes('(min-width: 620px)'), f);
    assert.ok(!css.includes('(min-width: 621px)'), f);
  }
});

test('G47a: new-customer-tag scroll containers contain overscroll', () => {
  const css = strip(read('new-customer-tag.css'));
  assert.ok(css.includes('overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: var(--space-4);'));
  assert.ok(css.includes('.nct-pick-list { display: flex; flex-direction: column; gap: var(--space-1-5); overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain;'));
  assert.ok(css.includes('.nct-review-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1-5); max-height: 150px; overflow-y: auto; overscroll-behavior: contain; overflow-wrap: anywhere; }')); // G13co clip tail 23: review list wraps anywhere
});

test('G47a: easypaisa table card contains horizontal overscroll', () => {
  const css = strip(read('payments-inbox.css'));
  assert.ok(css.includes('overflow-x: auto;\n  overscroll-behavior-x: contain;'));
});

test('G47a: tag rows skip offscreen rendering like the bulk rows', () => {
  const css = strip(read('new-customer-tag.css'));
  assert.ok(css.includes('content-visibility: auto; contain-intrinsic-size: auto 52px;'));
  assert.ok(css.includes('content-visibility: auto; contain-intrinsic-size: auto 44px;'));
});
