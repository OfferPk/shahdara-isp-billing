// CSS Phase 4 G11b — readonly rule (34-1, deferred from G11) +
// components sub-16px input raises (leftovers named in the G12 PR body).
// components.css only. Fence: no hard-coded hex outside comments
// (design-tokens-230); defined tokens only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

test('34-1: shared readonly rule uses defined tokens, text stays selectable', () => {
  const body = ruleBody('input[readonly], textarea[readonly]');
  assert.match(body, /background:\s*var\(--surface-soft\)/);
  assert.match(body, /color:\s*var\(--muted\)/);
  assert.match(body, /border-color:\s*var\(--line\)/);
  assert.match(body, /cursor:\s*default/);
  assert.doesNotMatch(body, /user-select/);
  assert.doesNotMatch(body, /#[0-9a-fA-F]{3,8}\b/);
});

test('34-1: dark twin beats the dark generic !important input rule', () => {
  const body = ruleBody('[data-theme="dark"] input[readonly], [data-theme="dark"] textarea[readonly]');
  assert.match(body, /background:\s*var\(--surface-soft\) !important/);
  assert.match(body, /color:\s*var\(--muted\) !important/);
  assert.match(body, /border-color:\s*var\(--line\) !important/);
});

test('34-1: readonly selector is element+attribute, not zero-specificity', () => {
  // The static readonly fields carry single-class backgrounds
  // (.mikrotik-script-box, .monthly-report-summary-text); a :where()
  // rule would lose to them, so the plain selector is load-bearing.
  assert.doesNotMatch(bare, /:where\([^)]*\)\[readonly\]/);
  assert.match(bare, /input\[readonly\], textarea\[readonly\] \{/);
});

const RAISED = [
  '.contrib-field input',
  '.customer-search-field-select',
  '.uptime-month-label select',
  '.monthly-report-summary-text',
  '.mikrotik-script-box',
];

test('sub-16 raises: every named control is 16px', () => {
  for (const sel of RAISED) {
    const body = ruleBody(sel);
    assert.match(body, /(?:font-size:\s*16px|font:\s*600 16px)/, `${sel} at 16px`);
    assert.doesNotMatch(body, /(?:font-size|font):[^;]*\b1[0-5](?:\.\d+)?px/, `${sel} has no sub-16 size`);
  }
  // The <=480px override of the search-field select rises too.
  assert.match(bare, /\.customer-search-field-select \{ height: 44px; font-size: 16px; \}/);
});

test('sweep: no sub-16px font on any input/select/textarea rule in components.css', () => {
  const offenders = [];
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (sel.startsWith('@')) continue;
    const targetsControl = /(?:^|[\s>+~,])(?:input|select|textarea)(?=$|[\s>+~,:.[])/.test(sel)
      || RAISED.some((r) => sel === r);
    if (!targetsControl) continue;
    for (const d of m[2].matchAll(/(?:font-size|font)\s*:\s*([^;]+)/g)) {
      const px = d[1].match(/(\d+(?:\.\d+)?)px/);
      if (px && Number(px[1]) < 16) offenders.push(`${sel} :: ${d[0].trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});
