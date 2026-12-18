// CSS Phase 4 G22m — dashboard status tail 2 + modal table wrap.
// The remaining dashboard status families (closing badges,
// status-high/moderate/low, expansion/contraction/stable,
// acquisition ROI pills, good/normal/warn) take the ds-status
// variant colours with local geometry kept; the ds/info tokens
// carry dark values, so the legacy dark twins are deleted.
// The dashboard modal table wrap scrolls both ways like the G19
// wrapper, so wide tables no longer clip horizontally.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}

const dash = () => rules(read('dashboard.css'));
const bodyOf = (sel) => {
  const hits = dash().filter(([s]) => s === sel);
  assert.equal(hits.length, 1, `exactly one rule for ${sel}`);
  return hits[0][1];
};

const SUCCESS = ['.badge-exceeded', '.status-low', '.badge-expansion',
  '.acquisition-roi-pill--rapid', '.badge-good'];
const WARNING = ['.badge-on-track', '.status-moderate',
  '.acquisition-roi-pill--lagging', '.badge-warn'];
const DANGER = ['.badge-below-target', '.status-high',
  '.badge-contraction'];
const INFO = ['.badge-stable', '.acquisition-roi-pill--standard',
  '.badge-normal'];

test('G22m: success families take ds-success colours', () => {
  for (const sel of SUCCESS) {
    const body = bodyOf(sel);
    assert.match(body, /background: (?:var\(--ds-success-bg\)|color-mix\(in srgb, var\(--ds-success-bg\) 60%, var\(--surface\)\));/, sel); // slot4 badge pairs: four of five ride the 60% mix, status-low plain
    assert.match(body, /color: var\(--ds-success\);/, sel);
  }
});

test('G22m: warning families take ds-warning colours', () => {
  for (const sel of WARNING) {
    const body = bodyOf(sel);
    assert.match(body, /background: var\(--ds-warning-bg\);/, sel);
    assert.match(body, /color: var\(--ds-warning\);/, sel);
  }
});

test('G22m: danger families take ds-danger colours', () => {
  for (const sel of DANGER) {
    const body = bodyOf(sel);
    assert.match(body, /background: var\(--ds-danger-bg\);/, sel);
    assert.match(body, /color: var\(--ds-danger\);/, sel);
  }
});

test('G22m: info families take the waada/info colours', () => {
  for (const sel of INFO) {
    const body = bodyOf(sel);
    assert.match(body, /background: color-mix\(in srgb, var\(--color-info-bg\) 60%, var\(--surface\)\);/, sel); // slot4 badge pairs 60% surface mix
    assert.match(body, /color: var\(--color-info-strong\);/, sel);
  }
});

test('G22m: no-activity badge is neutral, borders re-pointed', () => {
  const body = bodyOf('.badge-no-activity');
  assert.match(body, /background: var\(--surface-soft\);/);
  assert.match(body, /color: var\(--muted\);/);
  // G13o7: border width rides --border-width (exact 1px).
  assert.match(body, /border: var\(--border-width\) solid var\(--line\);/);
  assert.match(bodyOf('.badge-exceeded'),
    /border: var\(--border-width\) solid var\(--ds-success-border\);/);
  assert.match(bodyOf('.status-high'),
    /border: var\(--border-width\) solid var\(--ds-danger-border\);/);
  assert.match(bodyOf('.badge-expansion'),
    /border-color: var\(--ds-success-border\);/);
});

test('G22m: legacy dark twins are deleted', () => {
  const dark = dash().map(([s]) => s)
    .filter((s) => s.startsWith('[data-theme="dark"]'));
  for (const sel of [...SUCCESS, ...WARNING, ...DANGER, ...INFO,
    '.badge-no-activity']) {
    assert.ok(!dark.includes(`[data-theme="dark"] ${sel}`),
      `no dark twin for ${sel}`);
  }
});

test('G22m: modal table wrap scrolls both ways, contained', () => {
  const body = bodyOf('.dashboard-modal-table-wrap');
  assert.match(body, /max-height: var\(--geom-380\);/); // G14h8: cap rides --geom-380
  assert.match(body, /overflow-x: auto;/);
  assert.match(body, /overflow-y: auto;/);
  assert.match(body, /overscroll-behavior: contain;/);
});
