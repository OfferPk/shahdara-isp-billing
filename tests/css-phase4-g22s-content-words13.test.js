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

// CSS Phase 4 G22s (content-words slice 13): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22r tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22S = {
  'Complaint reference': 'شکایت کا حوالہ',
  'Subscribers': 'صارفین',
  'Primary Sector': 'بنیادی سیکٹر',
  'Channel': 'چینل',
  'Return date': 'واپسی کی تاریخ',
  'Record return': 'واپسی درج کریں',
  'Source': 'ذریعہ',
  'Owner': 'مالک',
  'Segment': 'سیگمنٹ',
  'Customer page': 'گاہک کا صفحہ'
};

const G22S_ARIA = {
  'Close navigation menu': 'نیویگیشن مینو بند کریں',
  'Drawer navigation': 'دراز نیویگیشن',
  'Aerial Sag Hazards': 'فضائی تار جھکاؤ کے خطرات',
  'OTDR Fiber Trace': 'او ٹی ڈی آر فائبر ٹریس',
  'Tech GPS Radar': 'ٹیک جی پی ایس ریڈار',
  'Optical Power Meter': 'آپٹیکل پاور میٹر'
};

test('G22s: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22S)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22s: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22S)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22s: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22S_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22s: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred ninety-five visible entries before this slice, ten
  // added here; forty-eight aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22s: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close navigation menu');
  const meterEl = ariaEl('Optical Power Meter');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'نیویگیشن مینو بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'آپٹیکل پاور میٹر');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close navigation menu');
  assert.equal(meterEl.attrs['aria-label'], 'Optical Power Meter');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
