// CSS Phase 4 G27 — small-file rare breakpoints (de-facto set
// {380, 480, 620, 640, 700, 900, 1150}, parent decision 2026-12-12).
// Conversions: bulk-collect + customer-import 560 -> 620,
// profile-ui 1180 -> 1150, ui-feedback 420 -> 480, and the
// min-621 fractional zoom gap in profile-ui + screen-router
// closed with range syntax (width > 620px). Held-file rare values
// (nav 600/768, styles tail, dashboard G26, components 360) are
// named in the PR body as remaining, not touched here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SMALL = [
  'bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css',
  'ui-feedback.css',
];
const DE_FACTO = new Set([380, 480, 620, 640, 700, 900, 1150]);

function mediaWidths(css) {
  return [...css.matchAll(/@media[^{]*/g)].flatMap((m) =>
    [...m[0].matchAll(/(?:max|min)-width:\s*(\d+)px|width\s*>\s*(\d+)px/g)]
      .map((w) => Number(w[1] ?? w[2])));
}

test('G27: bulk-collect and customer-import 560 consolidated to 620', () => {
  for (const f of ['bulk-collect.css', 'customer-import.css']) {
    const css = read(f);
    assert.ok(!css.includes('560px'), `${f} has no 560 breakpoint left`);
    assert.match(css, /@media \(max-width: 620px\) \{/);
  }
});

test('G27: profile-ui 1180 consolidated to 1150, gap closed by range syntax', () => {
  const css = read('profile-ui.css');
  assert.ok(!css.includes('1180px'));
  assert.ok(!css.includes('621px'));
  assert.equal((css.match(/@media \(width > 620px\)/g) || []).length, 2);
  assert.match(css, /@media \(width > 620px\) and \(max-width: 1150px\) \{/);
});

test('G27: screen-router min-621 gap closed by range syntax x4', () => {
  const css = read('screen-router.css');
  assert.ok(!css.includes('621px'));
  assert.equal((css.match(/@media \(width > 620px\) \{/g) || []).length, 4);
});

test('G27: ui-feedback 420 consolidated to 480', () => {
  const css = read('ui-feedback.css');
  assert.ok(!css.includes('@media (max-width: 420px)'));
  assert.match(css, /@media \(max-width: 480px\) \{\s*\.tsx-stack/);
});

test('G27: every small-file media width is in the de-facto set', () => {
  // bulk-collect keeps one max-360 phone rule: 360 is below the
  // smallest de-facto step and prep did not list it for G27, so it
  // is pinned here as the single named exception.
  const exceptions = { 'bulk-collect.css': [360] };
  for (const f of SMALL) {
    const rare = mediaWidths(read(f))
      .filter((w) => !DE_FACTO.has(w) && !(exceptions[f] || []).includes(w));
    assert.deepEqual(rare, [], `${f} rare media widths: ${rare}`);
  }
  assert.deepEqual(mediaWidths(read('bulk-collect.css')).filter((w) => w === 360), [360]);
});
