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

// CSS Phase 4 G22ax (content-words slice 44): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AX = {
  'Date authorised': 'منظور شدہ تاریخ',
  'Work allowed': 'اجازت شدہ کام',
  'Record a checklist step': 'چیک لسٹ مرحلہ درج کریں',
  'Dated annotation': 'تاریخ والی وضاحت',
  'Annotation note': 'وضاحتی نوٹ',
  'Pair record id': 'جوڑا ریکارڈ شناخت',
  'Record a replacement': 'تبدیلی درج کریں',
  'Date replaced': 'تبدیلی تاریخ',
  'Replaced by': 'تبدیل کنندہ',
  'Record replacement': 'تبدیلی ریکارڈ کریں'
};

const G22AX_ARIA = {
  'Find a saved image by receipt number or customer name': 'رسید نمبر یا گاہک نام سے محفوظ تصویر تلاش کریں',
  'Aerial Fiber Pole Tension and Sag Load Chart': 'فضائی فائبر کھمبا تناؤ اور جھکاؤ بوجھ چارٹ',
  'Microwave Backhaul Rain Fade and Link Budget Chart': 'مائیکروویو بیک ہال بارش مدھم اور لنک بجٹ چارٹ',
  'Aerial Fiber Splice Closure Tray Capacity and Micro-Bend Loss Chart': 'فضائی فائبر اسپلائس کلوزر ٹرے گنجائش اور خورد خم نقصان چارٹ',
  'OTDR Fiber Fault Locator and Break Distance Estimator Chart': 'او ٹی ڈی آر فائبر خرابی تلاش اور وقفہ فاصلہ اندازہ چارٹ',
  'Solar Hybrid Inverter and Grid Load Shedding Chart': 'سولر ہائبرڈ انورٹر اور گرڈ لوڈ شیڈنگ چارٹ'
};

test('G22ax: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AX)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ax: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AX)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ax: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AX_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ax: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred five visible entries before this slice,
  // ten added here; two hundred thirty-four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ax: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Find a saved image by receipt number or customer name');
  const meterEl = ariaEl('Solar Hybrid Inverter and Grid Load Shedding Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'رسید نمبر یا گاہک نام سے محفوظ تصویر تلاش کریں');
  assert.equal(meterEl.attrs['aria-label'], 'سولر ہائبرڈ انورٹر اور گرڈ لوڈ شیڈنگ چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Find a saved image by receipt number or customer name');
  assert.equal(meterEl.attrs['aria-label'], 'Solar Hybrid Inverter and Grid Load Shedding Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
