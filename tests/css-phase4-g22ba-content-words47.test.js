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

// CSS Phase 4 G22ba (content-words slice 47): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BA = {
  'Item or area': 'چیز یا علاقہ',
  'Competitor': 'حریف',
  'Asset': 'اثاثہ',
  'Record claim': 'دعویٰ درج کریں',
  'Record a monthly figure': 'ماہانہ عدد درج کریں',
  'Record monthly figure': 'ماہانہ عدد ریکارڈ کریں',
  'Date adopted': 'اختیار کرنے کی تاریخ',
  'Correction reference': 'تصحیح حوالہ',
  'Overdue reviews': 'تاخیر شدہ جائزے',
  'Medium id': 'ذریعہ شناخت'
};

const G22BA_ARIA = {
  'MC-LAG Dual-Chassis Redundancy Architecture Chart': 'ایم سی لیگ دوہرا چیسس فالتو نظام چارٹ',
  'BGP Flowspec Edge Mitigation Architecture Chart': 'بی جی پی فلو اسپیک کنارہ تخفیف نظام چارٹ',
  'Optical Fiber Raman Distributed Gain Chart': 'آپٹیکل فائبر رامن تقسیم شدہ فائدہ چارٹ',
  'Carrier Segment Routing SR-MPLS Topology Chart': 'کیریئر سیگمنٹ روٹنگ ایس آر ایم پی ایل ایس خاکہ چارٹ',
  'DWDM Optical PMD Maxwellian Distribution Chart': 'ڈی ڈبلیو ڈی ایم آپٹیکل پی ایم ڈی میکسویل تقسیم چارٹ',
  'Carrier MP-BGP EVPN VXLAN Overlay Chart': 'کیریئر ایم پی بی جی پی ای وی پی این وی ایکس لین اوورلے چارٹ'
};

test('G22ba: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BA)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ba: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BA)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ba: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BA_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ba: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred thirty-five visible entries before this slice,
  // ten added here; two hundred fifty-two aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ba: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('MC-LAG Dual-Chassis Redundancy Architecture Chart');
  const meterEl = ariaEl('Carrier MP-BGP EVPN VXLAN Overlay Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ایم سی لیگ دوہرا چیسس فالتو نظام چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر ایم پی بی جی پی ای وی پی این وی ایکس لین اوورلے چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'MC-LAG Dual-Chassis Redundancy Architecture Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier MP-BGP EVPN VXLAN Overlay Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
