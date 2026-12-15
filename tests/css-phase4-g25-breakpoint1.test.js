// CSS Phase 4 G25 — breakpoint collisions + fractional gaps,
// first slice (styles.css + nav.css). Census at base: the last
// max-width 900 rule collided with five min-width 900 rules at
// exactly 900, and the min-width 701/801/1151 plus max-width 1023
// rules left fractional bands (700.5, 800.5, 1150.5, 1023.5 under
// zoom) where neither side applied. Range syntax (already used
// for the 620 boundary in profile-ui/screen-router) closes both:
// the min-width side keeps its exact boundary, the other side
// takes everything strictly below/above it. Integer-width
// rendering is unchanged except at exactly 900, where the
// min-width rules now win alone. No new hex; nav CRLF preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const styles = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const nav = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('G25: the 900 collision is closed, min-width keeps 900', () => {
  assert.ok(styles.includes('@media (width < 900px){.owner-filter-grid{grid-template-columns:repeat(3,minmax(0,1fr))}'));
  assert.ok(!/@media ?\(max-width: ?900px\)/.test(strip(styles)), 'no max-width 900 remains');
});

test('G25: fractional gaps above 700/800/1150 are closed', () => {
  assert.equal(styles.split('@media (width > 700px)').length - 1, 3);
  assert.equal(styles.split('@media (width > 800px)').length - 1, 1);
  assert.equal(styles.split('@media (width > 1150px)').length - 1, 2);
  for (const gone of ['701px', '801px', '1151px']) {
    assert.ok(!strip(styles).includes(`(min-width: ${gone})`) &&
      !strip(styles).includes(`(min-width:${gone})`), gone);
  }
});

test('G25: nav drawer gap below 1024 is closed, JS boundary kept', () => {
  assert.ok(nav.includes('@media (width < 1024px)'));
  assert.ok(nav.includes('@media (min-width: 1024px)'));
  assert.ok(!strip(nav).includes('(max-width: 1023px)'));
});

test('G25: converted rules keep their declarations', () => {
  assert.ok(styles.includes('@media (width > 700px) { .pay-optional-body { grid-template-columns: repeat(2, minmax(0, 1fr)); } }'));
  assert.ok(styles.includes('@media (width > 1150px){.summary-grid{grid-template-columns:repeat(8,minmax(0,1fr))}}'));
  assert.ok(nav.includes('.nav-drawer:not(.is-open)'));
});

test('G25: nav CRLF count preserved', () => {
  assert.equal(nav.split('\r\n').length - 1, 309);
});
