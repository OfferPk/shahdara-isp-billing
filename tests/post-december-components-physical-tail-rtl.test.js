// Post-December components physical-tail ride (local-only prep,
// 2026-12-18; GitHub API rate-limit hard stop, PR 2702/2703
// untouched). December queue item33-39 local prep is complete;
// fresh audit of components.css found the last physical cluster:
// margin-left 5, padding-right 3, bare left 1, padding-left 7.
// Family overlap check first (item35/38/39 lesson): the whole
// family was verified against pending work copies and the
// item33-39 patches — all five padding-left list indents are
// already padding-inline-start in pending PR 2702 (slot5g), so
// they are NOT touched here (duplicate); every declaration below
// is byte-identical in slot5g (2702) and slot5h (2703), and no
// item33-39 patch mentions these selectors.
// Five fixes, property-name only, no new token/hex, weight
// untouched (existing 800 in the delete rule unchanged):
// overheads accent strip inset, end-push auto margins (signal
// history, area signal, customer delete), register badge gap,
// speed-entry gutter + totals push, symmetric inline padding
// (revstream total, compact bills actions). LTR identical;
// Urdu RTL each element mirrors to the reading edge. Tokens
// (--ink, --qc-amber-strong-text, --surface-soft) already flip
// per theme, so dark/light need no override.
// Pin grep first (full tests/ in slot5h copy): physical pins in
// advance-payment, g13k7, upstream-card-redesign,
// home-billing-dashboard-polish-7, customer-cards-7,
// customer-cards-compact updated in this patch, plus the
// item39 census margin-left re-pin 5 -> 0. Clip lists read
// overflow-wrap only; styles/nav census tests read their own
// sheets — no other components census pin moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function bodies(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...bare.matchAll(new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
}

test('tail: overheads accent strip rides inset-inline-start', () => {
  const found = bodies('.overheads-due-banner::before');
  assert.ok(found.length >= 1);
  assert.match(found[0], /inset-inline-start:\s*0;/);
  assert.doesNotMatch(found[0], /(?<![-\w])left:/);
  assert.match(found[0], /background:\s*var\(--qc-amber-strong-text\);/);
});

test('tail: end-push auto margins ride margin-inline-start', () => {
  for (const sel of ['.signal-history-row strong',
    '.area-signal-row strong', '.customer-card-delete-btn']) {
    const found = bodies(sel);
    assert.ok(found.length >= 1, `${sel} rule exists`);
    assert.match(found[0], /margin-inline-start:\s*auto;/, sel);
    assert.doesNotMatch(found[0], /margin-left:/, sel);
  }
});

test('tail: register badge gap rides margin-inline-start', () => {
  const found = bodies('.register-advance-badge')
    .filter((b) => b.includes('vertical-align'));
  assert.ok(found.length >= 1);
  assert.match(found[0], /margin-inline-start:\s*6px;/);
  assert.doesNotMatch(found[0], /margin-left:/);
});

test('tail: speed-entry gutter end, totals push start-auto', () => {
  const rows = bodies('.speed-entry-rows');
  assert.match(rows[0], /padding-inline-end:\s*var\(--space-1\);/);
  assert.doesNotMatch(rows[0], /padding-right:/);
  const totals = bodies('.speed-entry-totals');
  assert.ok(totals.length >= 2, 'main + narrow totals rules');
  assert.match(totals[0], /margin:\s*0;\s*margin-inline-start:\s*auto;/);
  assert.match(totals[1], /margin-inline-start:\s*0;/);
  for (const b of totals) assert.doesNotMatch(b, /margin-left:/);
});

test('tail: symmetric padding rides padding-inline', () => {
  const rev = bodies('.revstream-total');
  assert.match(rev[0], /padding-inline:\s*var\(--space-2\);/);
  assert.doesNotMatch(rev[0], /padding-(left|right):/);
  const bills = bodies('.bills-actions-row-compact .secondary-button');
  assert.match(bills[0], /padding-inline:\s*6px;/);
  assert.doesNotMatch(bills[0], /padding-(left|right):/);
});

test('tail: census — physical family closed', () => {
  // margin-left 5 -> 0, padding-right 3 -> 0, bare left 1 -> 0.
  // padding-left list indents and text-align left rode item31
  // (merged b7c11bae), so both counts are 0 now; right 3 = deliberate
  // numeric remainders (roznamcha, roster total, speed rownum).
  // margin-inline-start 16 -> 17: roster phone label margin reset (C2);
  // padding-inline 5 -> 6: roster scroll-padding-inline counts here too.
  assert.equal((bare.match(/margin-left:/g) || []).length, 0);
  assert.equal((bare.match(/padding-right:/g) || []).length, 0);
  assert.equal((bare.match(/(?<![-\w])left:/g) || []).length, 0);
  assert.equal((bare.match(/padding-left:/g) || []).length, 0);
  assert.equal((bare.match(/margin-inline-start:/g) || []).length, 19) // slot2-css-0053 recovery toggle chevron push +1; // slot2-css-2130 QC chevron push +1;
  assert.equal((bare.match(/padding-inline:/g) || []).length, 6);
  assert.equal((bare.match(/padding-inline-end:/g) || []).length, 3) // slot2-css-2130 analytics chevron room +1;
  assert.equal((bare.match(/inset-inline-start:/g) || []).length, 3); // + smart-alert-card::before (item32)
  assert.equal((bare.match(/text-align: left/g) || []).length, 0);
  assert.equal((bare.match(/text-align: right/g) || []).length, 3);
  assert.equal((bare.match(/overflow-wrap: anywhere/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/border-left/g) || []).length, 0);
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
