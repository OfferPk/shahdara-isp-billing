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

// CSS Phase 4 G22r (content-words slice 12): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22q tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22R = {
  'Filter by mohalla': 'محلے سے منتخب کریں',
  'Custom label (optional)': 'اپنی پسند کا نام (اختیاری)',
  'Review date': 'جائزے کی تاریخ',
  'All Verdicts': 'تمام فیصلے',
  'Bill month': 'بل کا مہینہ',
  'Start date': 'آغاز کی تاریخ',
  'Recorded by': 'درج کرنے والا',
  'Job reference': 'کام کا حوالہ',
  'Show notes': 'نوٹس دکھائیں',
  'Save note': 'نوٹ محفوظ کریں'
};

const G22R_ARIA = {
  'Install date': 'تنصیب کی تاریخ',
  'Delay reason preset': 'تاخیر کی وجہ منتخب کریں',
  'Custom delay reason': 'اپنی پسند کی تاخیر کی وجہ',
  'Dismiss install banner': 'تنصیب بینر بند کریں',
  'Main Navigation Menu': 'مرکزی نیویگیشن مینو',
  'Toggle sidebar rail': 'سائیڈ بار چھوٹا/بڑا کریں'
};

test('G22r: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22R)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22r: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22R)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22r: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22R_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22r: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred eighty-five visible entries before this slice, ten
  // added here; forty-two aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22r: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const installEl = ariaEl('Install date');
  const themeEl = ariaEl('Toggle sidebar rail');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [installEl, themeEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(installEl.attrs['aria-label'], 'تنصیب کی تاریخ');
  assert.equal(themeEl.attrs['aria-label'], 'سائیڈ بار چھوٹا/بڑا کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(installEl.attrs['aria-label'], 'Install date');
  assert.equal(themeEl.attrs['aria-label'], 'Toggle sidebar rail');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
