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

// CSS Phase 4 G22k (content-words slice 6): the G22i tail — the
// remaining high-frequency label/header words join the exact-match
// visible-text map, and the next unkeyed aria-labels join the
// exact-match aria map applied by the same switch-time pass. Neither
// map is a TRANSLATIONS key set, so i18n parity does not move (the
// en and ur key counts stay equal, re-derived at base).
const G22K = {
  'Type': 'قسم',
  'Name': 'نام',
  'Phone': 'فون',
  'Area': 'علاقہ',
  'Package': 'پیکیج',
  'Method': 'طریقہ',
  'Category': 'زمرہ',
  'Collector': 'وصول کنندہ',
  'Quantity': 'مقدار',
  'Zone': 'زون'
};

const G22K_ARIA = {
  'Select Installation Zone': 'تنصیب کا زون منتخب کریں',
  'Technician Name': 'ٹیکنیشن کا نام',
  'Select Wavelength': 'طولِ موج منتخب کریں',
  'Quantity': 'مقدار',
  'Filter by month': 'مہینے سے منتخب کریں',
  'Movement date': 'اسٹاک منتقلی کی تاریخ'
};

test('G22k: every migrated label/header word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22K)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22k: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22K)) {
    assert.ok(html.includes(`>${en} <`) || html.includes(`>${en}<`),
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22k: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22K_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22k: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred twenty-five visible entries before this slice, ten
  // added here; six aria entries before, six added here. The G22l
  // slice added ten more visible words and six more aria-labels,
  // and the G22n slice ten and six more after that, and the G22o
  // slice ten and six more after that.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22k: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const zoneEl = ariaEl('Select Installation Zone');
  const qtyEl = ariaEl('Quantity');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [zoneEl, qtyEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(zoneEl.attrs['aria-label'], 'تنصیب کا زون منتخب کریں');
  assert.equal(qtyEl.attrs['aria-label'], 'مقدار');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(zoneEl.attrs['aria-label'], 'Select Installation Zone');
  assert.equal(qtyEl.attrs['aria-label'], 'Quantity');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
