// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// QC speed-pill emoji — the area + speed line on a Quick Collect
// picker card is a pill with the speed's own emoji before the speed.
//
// Spec (user, 2026-11-22): 🚲 3, 🏍 5, 🚁 10, 🚀 15 Mbps, a different
// emoji for every speed — "jaisay due k sath uska emoji attached hai",
// i.e. the same pattern as the DUE pill (⏰ DUE). 29 Mbps, the
// flagship tier, takes 🛸 (faster than 15's rocket, keeps the vehicle
// theme). Exact map first, then the speed bands (≤3 → 🚲, ≤5 → 🏍,
// ≤10 → 🚁, ≤15 → 🚀, >15 → 🛸) so a free-form custom speed is never
// emoji-less. Unparseable or missing package -> no emoji, no pill —
// the plain area-only line stays.
//
// Scope: QC picker cards ONLY (nav-quick-collect.js). The customer
// directory cards are a separate surface (follow-up), Field Mode has
// no area•package line, and the profile package box keeps its
// speed-blind 🚀 (out of scope). The DUE pill is the model and is
// unchanged.
//
// Recolour (user, 2026-12-02): the whitish pill looked washed out on
// the pale-pink due card, so the subtitle is now two-tone — mohalla
// blue #0369a1, package purple var(--qc-purple-text), on a blue-tint
// pill var(--qc-low-bg), mirroring the directory card's area/package
// pills. The subtitle is split into inner spans (.qc-speed-area /
// .qc-speed-package); the outer span keeps exactly
// class="qc-cust-meta qc-speed-pill" and its block display (its
// nowrap + overflow + ellipsis is load-bearing).
//
// Harness: real core.js state + real bills, one customer per render
// (the due-emoji test's pattern). Synthetic data only — no real
// customer names, no realistic phone numbers (pattern-fake digits
// only). This file is NOT a pinning file: it carries no parity total.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
} from '../core.js';
import {
  getPendingCollectionCustomers, renderQuickCollectCustomerListHtml,
} from '../nav-quick-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const darkSrc = read('dark-contrast.css');

// The rule block starting at the given selector text, up to its
// closing brace — same pattern as the no-crush file's ruleBlock.
function ruleBlock(src, selector) {
  const start = src.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector} rule`);
  return src.slice(start, src.indexOf('}', start));
}

const REF = new Date('2026-11-07T10:00:00Z');

// One customer, one bill month, unpaid (so the card renders in the
// pending picker with its DUE pill). The packageSpeed is the only
// thing that varies between cases.
function pickerHtmlFor(packageSpeed) {
  let state = createInitialState(['Speed Pill Tester']);
  state = updateCustomerProfile(state, 'seed-001', {
    mohalla: 'Chamyaa', packageSpeed, monthlySellingAmount: 1000,
  }, REF);
  state = generateMonthlyBillsThroughCurrentMonth(state, REF);
  const customers = getPendingCollectionCustomers(state, '', 'all-dues', REF);
  return renderQuickCollectCustomerListHtml(customers);
}

test('3 Mbps takes the bicycle emoji in a speed pill', () => {
  const html = pickerHtmlFor('3Mbps / 100GB');
  assert.ok(html.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'mohalla sits in its own blue span');
  assert.ok(html.includes('<span class="qc-speed-package">🚲 3Mbps / 100GB</span>'), 'emoji sits immediately before the speed in its own purple span');
  assert.ok(html.includes('class="qc-cust-meta qc-speed-pill"'), 'the subtitle is a pill');
});

test('5 Mbps takes the motorcycle emoji in a speed pill', () => {
  const html = pickerHtmlFor('5Mbps / 150GB');
  assert.ok(html.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'mohalla sits in its own blue span');
  assert.ok(html.includes('<span class="qc-speed-package">🏍 5Mbps / 150GB</span>'), 'emoji sits immediately before the speed in its own purple span');
  assert.ok(html.includes('class="qc-cust-meta qc-speed-pill"'), 'the subtitle is a pill');
});

test('10 Mbps takes the helicopter emoji (no catalogue entry needed)', () => {
  const html = pickerHtmlFor('10 Mbps');
  assert.ok(html.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'mohalla sits in its own blue span');
  assert.ok(html.includes('<span class="qc-speed-package">🚁 10 Mbps</span>'), 'the free-form 10 Mbps speed still gets its emoji');
  assert.ok(html.includes('class="qc-cust-meta qc-speed-pill"'), 'the subtitle is a pill');
});

test('15 Mbps takes the rocket emoji in a speed pill', () => {
  const html = pickerHtmlFor('15Mbps Unlimited');
  assert.ok(html.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'mohalla sits in its own blue span');
  assert.ok(html.includes('<span class="qc-speed-package">🚀 15Mbps Unlimited</span>'), 'emoji sits immediately before the speed in its own purple span');
  assert.ok(html.includes('class="qc-cust-meta qc-speed-pill"'), 'the subtitle is a pill');
});

test('29 Mbps takes the UFO emoji in a speed pill', () => {
  const html = pickerHtmlFor('29 Mbps');
  assert.ok(html.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'mohalla sits in its own blue span');
  assert.ok(html.includes('<span class="qc-speed-package">🛸 29 Mbps</span>'), 'the flagship tier gets its own emoji');
  assert.ok(html.includes('class="qc-cust-meta qc-speed-pill"'), 'the subtitle is a pill');
});

test('band fallback: unmapped speeds take their band emoji', () => {
  assert.ok(pickerHtmlFor('7 Mbps').includes('<span class="qc-speed-package">🚁 7 Mbps</span>'), '7 Mbps falls in the ≤10 band');
  assert.ok(pickerHtmlFor('25 Mbps').includes('<span class="qc-speed-package">🛸 25 Mbps</span>'), '25 Mbps falls in the >15 band');
  assert.ok(pickerHtmlFor('2.5 Mbps').includes('<span class="qc-speed-package">🚲 2.5 Mbps</span>'), '2.5 Mbps falls in the ≤3 band');
});

test('unparseable or missing package: no emoji, no pill', () => {
  const customHtml = pickerHtmlFor('Custom plan');
  assert.ok(customHtml.includes('<span class="qc-speed-area">CHAMYAAA</span>'), 'the area span stays even without an emoji');
  assert.ok(customHtml.includes('<span class="qc-speed-package">Custom plan</span>'), 'the label stays as recorded, emoji-less');
  assert.equal(customHtml.includes('qc-speed-pill'), false, 'a digit-free label takes no pill');
  const missingHtml = pickerHtmlFor('');
  assert.ok(missingHtml.includes('>CHAMYAAA</span>'), 'area-only line stays plain');
  assert.equal(missingHtml.includes('qc-speed-pill'), false, 'a missing package takes no pill');
});

test('the pill keeps .qc-cust-meta and the DUE pill is unchanged', () => {
  const html = pickerHtmlFor('3Mbps / 100GB');
  assert.ok(html.includes('qc-cust-meta qc-speed-pill'), 'the pill class is added to the meta span, not a rename');
  assert.ok(html.indexOf('qc-due-tag') < html.indexOf('qc-cust-meta'), 'the DUE pill still renders before the subtitle');
  assert.ok(html.includes('⏰ DUE'), 'the full unpaid bill still shows the clock DUE badge');
});

// QC speed pill colour (user, 2026-12-02): two-tone — mohalla blue,
// package purple, on a blue-tint pill, mirroring the directory card's
// area/package pills. Stylesheet-value asserts, same pattern as the
// no-crush file's ruleBlock.
test('the speed pill is two-tone blue/purple on a blue tint', () => {
  const pill = ruleBlock(stylesSrc, '.qc-speed-pill {');
  assert.ok(pill.includes('background: var(--qc-low-bg)'), 'pill takes the blue-tint background, not the whitish surface-soft');
  assert.ok(pill.includes('color: var(--color-info-dark)'), 'mohalla text takes the area blue (info-dark token, G42q)');
  const pkg = ruleBlock(stylesSrc, '.qc-speed-pill .qc-speed-package {');
  assert.ok(pkg.includes('color: var(--qc-purple-text)'), 'package text takes the package purple');
  const darkPill = ruleBlock(darkSrc, '[data-theme="dark"] #quickCollectModal .qc-speed-pill {');
  assert.ok(darkPill.includes('background: var(--bg-card)'), 'dark pill (G42b near-duplicate token) takes the dark-blue background');
  assert.ok(darkPill.includes('color: var(--color-info-strong)'), 'dark mohalla text is pale blue token (G45a)');
  const darkPkg = ruleBlock(darkSrc, '[data-theme="dark"] #quickCollectModal .qc-speed-pill .qc-speed-package {');
  assert.ok(darkPkg.includes('color: var(--color-info-strong)'), 'dark package text is pale blue token too (G45a)');
});
