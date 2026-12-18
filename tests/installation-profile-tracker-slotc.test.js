// Slot C Installation (babar 2026-12-18): profile-ui.css +
// install-tracker.js batch. Card labels in plain spans never reach
// the visible-text pass, LTR values flip in Urdu RTL cards, and the
// customer search only matched one plain word. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { t, translateVisibleText } from '../nav-language.js';

const tracker = fs.readFileSync(new URL('../install-tracker.js', import.meta.url), 'utf8');
const profile = fs.readFileSync(new URL('../profile-ui.css', import.meta.url), 'utf8');
const URDU = /[\u0600-\u06FF]/;

test('slotc: card labels speak Urdu through existing keys/phrase map', () => {
  assert.ok(tracker.includes("phraseLabel('Delay reason')"), 'delay label via phrase map');
  assert.match(translateVisibleText('Delay reason'), URDU);
  assert.ok(!tracker.includes('<span>Delay reason</span>'), 'hardcoded delay span gone');
  assert.ok(!tracker.includes('<span>Paid</span>') && !tracker.includes('<span>Phone</span>'));
  for (const key of ['cust_bill_paid', 'phone', 'pwr_btn_edit', 'pwr_btn_delete']) {
    assert.ok(tracker.includes(`t('${key}')`), `tracker uses ${key}`);
    assert.match(t(key, 'ur'), URDU, `${key} Urdu`);
  }
  assert.ok(!tracker.includes('>✏️ Edit</button>'), 'emoji Edit exact-match miss gone');
});

test('slotc: LTR values are bidi-isolated in tracker cards/selects', () => {
  for (const needle of ['bdi(row.requestDate)', 'bdi(row.installDate)', 'bdi(r.requestDate)',
    'bdi(r.installDate)', 'bdi(r.phone)', 'bdi(r.payReference)',
    'isolate(month)', 'isolate(r.requestDate)', 'dir="ltr"']) {
    assert.ok(tracker.includes(needle), needle);
  }
  assert.ok(tracker.includes("toLocaleString('en-PK')"), 'amount grouped');
});

test('slotc: customer search matches #number, Urdu digits, phone, many words', () => {
  assert.ok(tracker.includes("w.replace(/^#/, '')"), 'leading # stripped');
  assert.ok(tracker.includes('\\u06F0-\\u06F9'), 'Urdu digits normalized');
  assert.ok(tracker.includes('${c.phone ||'), 'phone searchable');
  assert.ok(tracker.includes('words.every'), 'every word must match');
  assert.ok(tracker.includes("customerOptions(getCustomers(), $('installRequestCustomerSearch')?.value, prev)"),
    'selected customer stays pinned while searching');
});

test('slotc: profile-ui scroll margin, logical inset, token white, contrast tail', () => {
  assert.ok(profile.includes('scroll-margin-top:calc(var(--topbar-height) + var(--space-2))'));
  assert.ok(profile.includes('left: var(--space-3); right: var(--space-3)'), 'deliberate symmetric remainder kept');
  assert.ok(!profile.includes('color: white'), 'white literal tokenised');
  assert.equal((profile.match(/color: var\(--white\)/g) || []).length, 2);
  assert.ok(profile.includes('.profile-more-actions-category-grid > button { border: var(--border-width) solid CanvasText; }'));
  assert.ok(profile.includes('.profile-more-actions-category-grid > button { border: var(--border-width) solid var(--muted); }'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(profile.replace(/\/\*[\s\S]*?\*\//g, '')), 'no hex in profile-ui');
  assert.ok(!profile.includes('font-weight: 800') && !profile.includes('font-weight:800'), 'weight-800 untouched');
});
