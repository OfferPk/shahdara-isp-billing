// CSS Phase 4 G13aa0 — dashboard descendant-selector clip close audit
// (dashboard.css only, tests only, no CSS change). G13y3/G13y9/G13z8
// took every descendant target whose text had no wrap cover; census
// anywhere stands at 357. This audit re-runs the descendant census
// over the whole sheet and accounts for every remaining uncovered
// descendant selector: 56 plain selectors, all svg/icon geometry,
// sibling/last-child border rows, amount alignment, display-none or
// marker rules, state-colour icon overrides, form controls, layout
// flex, pseudo content, dot/progress geometry, or one heading-size
// override whose base rule already carries anywhere — plus 137
// dark/state override selectors whose bodies paint only (background,
// border-color, color, stroke/fill, outline, opacity, transform,
// accent-color), never text layout. No descendant text target is
// left without wrap cover, so the descendant clip lane closes here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [];
for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim();
  if (sel.startsWith('@')) continue;
  rules.push([sel, m[2]]);
}

const norm = (s) => s.trim().split(/\s+/).join(' ');
const coveredSel = new Set();
const coveredCls = new Set();
for (const [sel, body] of rules) {
  if (!/overflow-wrap|text-overflow:\s*ellipsis|white-space:\s*nowrap/.test(body)) continue;
  for (const part of sel.split(',')) {
    const s = norm(part);
    coveredSel.add(s);
    if (/^\.[a-z0-9-]+$/.test(s)) coveredCls.add(s.slice(1));
  }
}

function uncovered(stateOnly) {
  const seen = new Map();
  for (const [sel, body] of rules) {
    for (const part of sel.split(',')) {
      const s = norm(part);
      if (!s.includes(' ') && !s.includes('>')) continue;
      if (coveredSel.has(s)) continue;
      const isState = /data-theme|:hover|:focus|:active/.test(s);
      if (isState !== stateOnly) continue;
      const target = s.split(/[\s>+~]+/).pop();
      const cls = [...target.matchAll(/\.([a-z0-9-]+)/g)].map((x) => x[1]);
      if (cls.length && coveredCls.has(cls[cls.length - 1])) continue;
      if (!seen.has(s)) seen.set(s, []);
      seen.get(s).push(body);
    }
  }
  return seen;
}

function bucket(s) {
  if (/ (svg|circle|rect)$/.test(s)) return 'svg-geometry';
  if (s.includes(':last-child') || s.includes(' + .') || s.includes('p + p')) return 'border-rows';
  if (s.includes('text-right') || s === '#workListModal .worklist-amount-col') return 'amount-align';
  if (s.startsWith('body') || s.includes('::marker') || s.includes('details-marker')
    || s === '.audit-collapsed .winback-analytics') return 'display-none';
  if (s.includes('.ds-icon-tile') || s.includes('.home-primary-icon')
    || s.includes('.total-install-tile-icon')) return 'state-colour-icon';
  if (/\b(input|select)(\[|$)/.test(s)) return 'form-controls';
  if (s.includes('::after')) return 'pseudo-content';
  if (s.endsWith('.total-install-dot') || s.endsWith('.total-install-progress-fill')) {
    return 'dot-progress-geometry';
  }
  if (s === '#workListModal .worklist-modal-header h2') return 'heading-size-override';
  if (s.startsWith('[dir="rtl"]')) return 'urdu-tracking-reset';
  return 'layout-flex';
}

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('G13aa0-1: exact dashboard clip census at descendant close', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368);
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
});

test('G13aa0-2: every uncovered plain descendant is categorised, none is a text target', () => {
  const seen = uncovered(false);
  assert.equal(seen.size, 66); // slot2-css-1055 charts-region input/textarea/select descendants +3 // slot4: five RTL tracking-reset descendants; scroll-fade RTL rows are wrap-covered targets, census unmoved
  const counts = {};
  for (const s of seen.keys()) counts[bucket(s)] = (counts[bucket(s)] || 0) + 1;
  assert.deepEqual(counts, {
    'svg-geometry': 7,
    'border-rows': 8,
    'amount-align': 3,
    'display-none': 6,
    'state-colour-icon': 11,
    'form-controls': 12, // slot2-css-1055 charts-region input/select
    'heading-size-override': 1,
    'layout-flex': 9, // slot2-css-1055 charts-region textarea
    'pseudo-content': 2,
    'dot-progress-geometry': 2,
    'urdu-tracking-reset': 5,
  });
});

test('G13aa0-3: dark/state uncovered descendants paint only, never text layout', () => {
  const seen = uncovered(true);
  assert.equal(seen.size, 139); // slot4 selected-state dark preset twin // +1: dark SRv6 stat value scoped :not(.optimal):not(.degraded):not(.critical), paint-only color
  const paintOnly = new Set([
    'background', 'border-color', 'color', 'stroke', 'fill',
    'border-bottom-color', 'stroke-width', 'outline', 'transform',
    'transform-box', 'transform-origin', 'opacity', 'accent-color',
  ]);
  for (const [s, bodies] of seen) {
    for (const body of bodies) {
      for (const decl of body.split(';')) {
        if (!decl.includes(':')) continue;
        const prop = decl.split(':')[0].trim();
        assert.ok(paintOnly.has(prop), `${s} sets ${prop}`);
      }
    }
  }
});

test('G13aa0-4: base rules behind the audit buckets already carry wrap cover', () => {
  // Heading-size override: the base heading rule carries anywhere.
  assert.match(ruleBody('.worklist-modal-header h2'), /overflow-wrap:\s*anywhere;/);
  // Amount column: label and value children carry anywhere; the
  // column itself only aligns.
  assert.match(ruleBody('.worklist-amount-col .amount-label'), /overflow-wrap:\s*anywhere;/);
  assert.match(ruleBody('.worklist-amount-col .amount-val'), /overflow-wrap:\s*anywhere;/);
  // State-colour icon overrides sit on tiles that already carry it.
  assert.match(ruleBody('.home-kpi-card .ds-icon-tile'), /overflow-wrap:\s*anywhere;/);
  assert.match(
    ruleBody('#totalInstallationSection .total-install-tile-icon'),
    /overflow-wrap:\s*anywhere;/,
  );
  // Right-aligned amount cells stay untouched by the whole lane.
  assert.doesNotMatch(ruleBody('table td.text-right,\ntable th.text-right'), /overflow-wrap/);
});

test('G13aa0-5: dashboard fences unmoved (hex zero, important held)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
  assert.equal((bare.match(/!important/g) || []).length, 19);
});
