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

// CSS Phase 4 G22t (content-words slice 14): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22s tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22T = {
  'Location': 'مقام',
  'Mark sent': 'بھیج دیا نشان لگائیں',
  'Version': 'ورژن',
  'Visit reference': 'دورے کا حوالہ',
  'Distance': 'فاصلہ',
  'Date issued': 'جاری ہونے کی تاریخ',
  'Effective date': 'مؤثر تاریخ',
  'Mark done': 'مکمل نشان لگائیں',
  'Ticket id': 'ٹکٹ شناخت',
  'Reference date': 'حوالہ تاریخ'
};

const G22T_ARIA = {
  'VFL Laser & Core Tracer': 'وی ایف ایل لیزر اور کور ٹریسر',
  'Fusion Splice Audit': 'فیوژن اسپلائس جانچ',
  'Wi-Fi Survey': 'وائی فائی سروے',
  'Optical Link Budget': 'آپٹیکل لنک بجٹ',
  'FAT Port Matrix': 'ایف اے ٹی پورٹ میٹرکس',
  'ONT Diagnostics': 'او این ٹی تشخیص'
};

test('G22t: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22T)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22t: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22T)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22t: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22T_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22t: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Two hundred five visible entries before this slice, ten
  // added here; fifty-four aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22t: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('VFL Laser & Core Tracer');
  const meterEl = ariaEl('ONT Diagnostics');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'وی ایف ایل لیزر اور کور ٹریسر');
  assert.equal(meterEl.attrs['aria-label'], 'او این ٹی تشخیص');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'VFL Laser & Core Tracer');
  assert.equal(meterEl.attrs['aria-label'], 'ONT Diagnostics');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
