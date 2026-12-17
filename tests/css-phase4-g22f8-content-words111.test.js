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

// CSS Phase 4 G22f8 (content-words slice 111): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22F8 = {
  'Plane Traffic Load:': 'پلین ٹریفک لوڈ:',
  'DCM Dispersion Comp:': 'DCM ڈسپرشن کمپ:',
  'Tx Launch Power:': 'Tx لانچ پاور:',
  'Pre-FEC Noise Multiplier:': 'پری FEC شور ضرب:',
  'Route Injection Offset:': 'روٹ انجیکشن آفسیٹ:',
  'Asymmetry Delay Compensation:': 'غیر ہم آہنگی تاخیر معاوضہ:',
  'Route Flap Rate:': 'روٹ فلیپ شرح:',
  'Elapsed Decay Time:': 'گزرا ہوا زوال وقت:',
  'SOP Rotation Speed:': 'SOP گردش رفتار:',
  'Live collection list (fully written-off bills excluded):': 'لائیو وصولی فہرست (مکمل معاف شدہ بل شامل نہیں):'
};

const G22F8_ARIA = {
  'Close Strip Force QA modal': 'اسٹرپ فورس QA موڈل بند کریں',
  'Close Cleave QA Modal': 'کلیو QA موڈل بند کریں',
  'Close OTDR Ghost Modal': 'OTDR گھوسٹ موڈل بند کریں',
  'Close Ribbon QA Modal': 'ربن QA موڈل بند کریں',
  'Close Fast Connector QA Modal': 'فاسٹ کنیکٹر QA موڈل بند کریں',
  'Close ADSS Sag QA Modal': 'ADSS سیگ QA موڈل بند کریں'
};

test('G22f8: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22F8)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22f8: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22F8)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22f8: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22F8_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22f8: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand one hundred seventy-five visible entries before
  // this slice, ten added here; six hundred thirty-six aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1845); // G22m4 slice 177 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22f8: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close Strip Force QA modal');
  const meterEl = ariaEl('Close ADSS Sag QA Modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'اسٹرپ فورس QA موڈل بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'ADSS سیگ QA موڈل بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close Strip Force QA modal');
  assert.equal(meterEl.attrs['aria-label'], 'Close ADSS Sag QA Modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
