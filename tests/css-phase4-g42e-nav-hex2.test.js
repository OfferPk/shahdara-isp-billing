// CSS Phase 4 G42e — nav hex tail 2. Dark-scoped hex now rides
// tokens whose dark value is exact or a measured near-duplicate
// (dk surface/line/text set, slate navy set, ds warning/danger);
// safe base families ride light-exact or stable tokens. Remaining
// hex is deliberate: always-dark simulator surfaces in base rules,
// mint/sky text with no near token, WhatsApp brand, gps red, teal
// highlight and warning/danger browns. No new hex; CRLF preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G42e: nav distinct hex fence is the migrated census', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2, /* G42g: 19 -> 3 tail migration; G33g: 3 -> 2 WhatsApp token */ `nav.css has ${distinct.size} distinct hex`);
});

test('G42e: migrated dark families ride dk/slate/ds tokens', () => {
  for (const t of ['--dk-bg', '--dk-surface', '--dk-surface-2', '--dk-line',
    '--dk-accent', '--dk-muted', '--dk-subtle', '--color-slate-50',
    '--color-slate-100', '--color-info-bg', '--line', '--ds-warning',
    '--ds-danger', '--ds-danger-bg']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
    assert.ok(css.includes(`var(${t})`), `nav.css uses var(${t})`);
  }
});

test('G42e: migrated base families ride stable/light tokens', () => {
  for (const t of ['--roster-slate-800', '--color-neutral-900', '--muted',
    '--mint', '--surface-sunken']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
    assert.ok(css.includes(`var(${t})`), `nav.css uses var(${t})`);
  }
});

test('G42e: deliberate hex tail stays, migrated hex is gone', () => {
  for (const h of ['#93c5fd', '#7dd3fc']) { /* G42g: mint/sky-border migrated; G33g: #25d366 rides --small-whatsapp-bright */
    assert.ok(css.toLowerCase().includes(h), `${h} deliberate tail remains`);
  }
  for (const h of ['#1e3a5f', '#152722', '#243c33', '#6ee7b7', '#fcd34d']) {
    assert.ok(!css.toLowerCase().includes(h), `${h} migrated away`);
  }
});

test('G42e: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
