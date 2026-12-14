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

// CSS Phase 4 G22q (content-words slice 11): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22p tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22Q = {
  'Inspect Linked Subscribers': 'منسلک صارف دیکھیں',
  'Entry id': 'اندراج شناخت',
  'Cert ID': 'سرٹیفکیٹ شناخت',
  'Record note': 'نوٹ درج کریں',
  'Add dated follow-up note': 'تاریخ والا فالو اپ نوٹ شامل کریں',
  'Dated follow-up note / remove': 'تاریخ والا فالو اپ نوٹ / حذف کریں',
  'Note id': 'نوٹ شناخت',
  'Checklist id': 'چیک لسٹ شناخت',
  'Note (optional)': 'نوٹ (اختیاری)',
  'Filter mohalla': 'محلہ منتخب کریں'
};

const G22Q_ARIA = {
  'Filter by customer': 'گاہک سے منتخب کریں',
  'Splitter box': 'اسپلٹر باکس',
  'Lineman name': 'لائن مین کا نام',
  'Movement type': 'منتقلی کی قسم',
  'Summary month': 'خلاصے کا مہینہ',
  'Fiber meters used': 'استعمال شدہ فائبر میٹر'
};

test('G22q: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22Q)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22q: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22Q)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22q: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22Q_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22q: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred seventy-five visible entries before this slice, ten
  // added here; thirty-six aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22q: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const splitEl = ariaEl('Splitter box');
  const fiberEl = ariaEl('Fiber meters used');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [splitEl, fiberEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(splitEl.attrs['aria-label'], 'اسپلٹر باکس');
  assert.equal(fiberEl.attrs['aria-label'], 'استعمال شدہ فائبر میٹر');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(splitEl.attrs['aria-label'], 'Splitter box');
  assert.equal(fiberEl.attrs['aria-label'], 'Fiber meters used');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
