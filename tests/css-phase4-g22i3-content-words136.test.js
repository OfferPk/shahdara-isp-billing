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

// CSS Phase 4 G22i3 (content-words slice 136): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22I3 = {
  'Splitter Model / Split Ratio:': 'اسپلٹر ماڈل / تقسیم تناسب:',
  'Laser Input Power (dBm):': 'لیزر ان پٹ پاور (dBm):',
  'FAT / Enclosure Location:': 'FAT / انکلوژر مقام:',
  'QA Inspector / Splicer:': 'QA انسپکٹر / اسپلائسر:',
  'Splitter Serial / Batch ID:': 'اسپلٹر سیریل / بیچ ID:',
  'Port Insertion Loss Measurements (dB):': 'پورٹ اندراج نقصان پیمائش (dB):',
  'Shahdara Metrology Field Presets:': 'شاہدرہ پیمائش فیلڈ پری سیٹ:',
  'Curvature Radius R (mm):': 'خم رداس R (mm):',
  'Apex Offset δ (µm):': 'سرا آفسیٹ δ (µm):',
  'Fiber Height h (nm):': 'فائبر اونچائی h (nm):'
};

const G22I3_ARIA = {
  'Filter cheat-sheet by zone': 'زون کے مطابق چیٹ شیٹ فلٹر کریں',
  'Filter poles by zone': 'زون کے مطابق کھمبے فلٹر کریں',
  'Group title': 'گروپ عنوان',
  'Filter connections by name or number': 'نام یا نمبر سے کنکشن فلٹر کریں',
  'Collection date': 'وصولی تاریخ',
  'Group partial split mode': 'گروپ جزوی تقسیم موڈ'
};

test('G22i3: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22I3)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22i3: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22I3)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22i3: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22I3_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22i3: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand four hundred twenty-five visible entries
  // before this slice, ten added here; seven hundred
  // eighty-six aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2075); // G22o7 slice 200 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22i3: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Filter cheat-sheet by zone');
  const meterEl = ariaEl('Group partial split mode');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'زون کے مطابق چیٹ شیٹ فلٹر کریں');
  assert.equal(meterEl.attrs['aria-label'], 'گروپ جزوی تقسیم موڈ');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Filter cheat-sheet by zone');
  assert.equal(meterEl.attrs['aria-label'], 'Group partial split mode');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
