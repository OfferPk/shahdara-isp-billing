// CSS Phase 4 G13x8 — dashboard clip close-out audit (dashboard.css
// only, tests only; the sheet is untouched). Census at base:
// break-word 106, anywhere 321, normal 3, ellipsis 6, nowrap 38,
// break-all 0, important 19, hex 0. Eight clip slices wrapped every
// prose container family in the sheet: modal cards, section and home
// wrappers, chart region and headers. The strict candidate audit
// below (single-class rule, flex/grid/block display, no
// overflow-wrap/nowrap/ellipsis anywhere for that selector, control/
// badge/pill/icon/svg/cell names excluded) now returns exactly two
// rules: the home KPI progress track, which carries no text, and the
// dash-meta-block display utility. Everything else unwrapped is a
// control, badge/pill/tag, svg/bar/fill piece, table cell utility,
// state override, or a variant (chart-card-*, summary-*) whose base
// card already carries anywhere, which children inherit. Adding a
// declaration to the two remaining rules would change nothing
// rendered, so the lane closes at anywhere 321 instead of churning
// the census pins. A future slice needs a new candidate definition
// (for example descendant-selector rows), not another pass of this
// audit. Ellipsis and nowrap lines stay one-line by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('G13x8-1: exact dashboard clip census at lane close', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
});

test('G13x8-2: strict candidate audit returns exactly the two named rules', () => {
  const covered = new Set();
  const bodies = new Map();
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (sel.startsWith('@')) continue;
    for (const part of sel.split(',')) {
      const s = part.trim();
      if (/^\.[a-z0-9-]+$/.test(s)) {
        if (!bodies.has(s)) bodies.set(s, []);
        bodies.get(s).push(m[2]);
      }
      if (/overflow-wrap|text-overflow:\s*ellipsis|white-space:\s*nowrap/.test(m[2])) {
        covered.add(s);
      }
    }
  }
  const skip = /(badge|pill|btn|icon|chip|tag|dot|fill|bar|svg|input|select|slider|chevron|count|amount|val-|cell|col-|strong|semibold|cursor|text-|status-|delta|role-|primary-action|menu-item|check|divider|signature|link)/;
  const found = [];
  for (const [s, bs] of bodies) {
    if (covered.has(s) || skip.test(s)) continue;
    const joined = bs.join(' ');
    if (!/display:\s*(flex|grid|block|inline-flex|inline-grid)/.test(joined)) continue;
    const withoutNone = joined.replace(/display:\s*none/g, '');
    if (/display:\s*none/.test(joined) && !/display:\s*(flex|grid|block)/.test(withoutNone)) continue;
    found.push(s);
  }
  assert.deepEqual(found.sort(), ['.dash-meta-block', '.home-kpi-progress']);
});

test('G13x8-3: variant families inherit anywhere from their base cards', () => {
  for (const sel of ['.dashboard-chart-card', '.dashboard-charts-region', '.summary-card']) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13x8-4: ellipsis lines keep their truncation, nowrap stays', () => {
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13x8-5: dashboard fences unmoved at close (hex zero, important held)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
});
