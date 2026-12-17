import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ARIA_LABEL_TEXT_UR,
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  translateVisibleElements,
  translateVisibleText
} from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22d2 (content-words slice 85): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D2 = {
  'Remove approval id': 'منظوری شناخت ہٹائیں',
  'Remove plan id': 'منصوبہ شناخت ہٹائیں',
  'Export format versions CSV': 'فارمیٹ نسخے CSV برآمد کریں',
  'Morning queue': 'صبح کی قطار',
  'Strict (RFC 4035)': 'سخت (RFC 4035)',
  'Permissive (Log Only)': 'نرم (صرف لاگ)',
  'Asymmetric IRB (Centralized Trombone)': 'غیر متناسب IRB (مرکزی ٹرومبون)',
  'Ingress Head-End Replication (HER)': 'داخلی ہیڈ اینڈ نقل (HER)',
  'Underlay PIM Multicast Tree': 'انڈرلے PIM ملٹی کاسٹ درخت',
  'Enable Host ARP Suppression': 'ہوسٹ ARP دباؤ فعال کریں'
};

const G22D2_ARIA = {
  'Select End B Gender': 'سرا B قسم منتخب کریں',
  'MPO Polarity & Pinning Schematic': 'MPO قطبیت اور پننگ خاکہ',
  'Close Fast Connector modal': 'فاسٹ کنیکٹر بند کریں',
  'Select Fast Connector Preset': 'فاسٹ کنیکٹر پری سیٹ منتخب کریں',
  'Select Gel Condition': 'جیل حالت منتخب کریں',
  'Close OTDR Launch modal': 'OTDR لانچ بند کریں'
};

test('G22d2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred fifteen visible entries before this slice,
  // ten added here; four hundred eighty aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2015); // G22o1 slice 194 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d2: the switch-time pass translates the new aria-labels and restores English', () => {
  const ariaEl = label => {
    const attrs = { 'aria-label': label };
    return {
      dataset: {}, children: [], childNodes: [], textContent: '',
      querySelectorAll: () => [],
      getAttribute: name => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => { attrs[name] = value; },
      hasAttribute: name => name in attrs,
      attrs
    };
  };
  const closeEl = ariaEl('Select End B Gender');
  const meterEl = ariaEl('Close Fast Connector modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'سرا B قسم منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'فاسٹ کنیکٹر بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select End B Gender');
  assert.equal(meterEl.attrs['aria-label'], 'Close Fast Connector modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
