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

// CSS Phase 4 G22g1 (content-words slice 114): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G1 = {
  'Total Span Distance:': 'کل اسپین فاصلہ:',
  'Rotary Position Index:': 'روٹری پوزیشن اشاریہ:',
  'Location / Enclosure:': 'مقام / انکلوژر:',
  'Clamp-on Mandrel Head:': 'کلیمپ آن مینڈرل ہیڈ:',
  'Detected Power (dBm):': 'معلوم شدہ پاور (dBm):',
  'Signal Modulation Mode:': 'سگنل ماڈیولیشن موڈ:',
  'Traffic Propagation Direction:': 'ٹریفک پھیلاؤ سمت:',
  'MPO Trunk Topology Preset:': 'MPO ٹرنک ٹوپولوجی پیش سیٹ:',
  'Trunk Ribbon Cable ID:': 'ٹرنک ربن کیبل ID:',
  'Technician / Specialist:': 'ٹیکنیشن / ماہر:'
};

const G22G1_ARIA = {
  'Customer search results': 'گاہک تلاش نتائج',
  'Matching payments': 'مماثل ادائیگیاں',
  'Close quick collect modal': 'کوئک کلیکٹ موڈل بند کریں',
  'Sort customers by dues or oldest due date': 'بقایا یا قدیم ترین مقررہ تاریخ کے مطابق گاہک ترتیب دیں',
  'Filter customers by mohalla': 'محلے کے مطابق گاہک فلٹر کریں',
  'Search customers for quick collection': 'کوئک کلیکشن کے لیے گاہک تلاش کریں'
};

test('G22g1: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G1)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g1: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G1)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g1: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G1_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g1: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred five visible entries before
  // this slice, ten added here; six hundred fifty-four aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1985); // G22n8 slice 191 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g1: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Customer search results');
  const meterEl = ariaEl('Search customers for quick collection');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'گاہک تلاش نتائج');
  assert.equal(meterEl.attrs['aria-label'], 'کوئک کلیکشن کے لیے گاہک تلاش کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Customer search results');
  assert.equal(meterEl.attrs['aria-label'], 'Search customers for quick collection');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
