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

// CSS Phase 4 G22be (content-words slice 51): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BE = {
  'To connection': 'کنکشن تک',
  'Day': 'دن',
  'Start time': 'آغاز وقت',
  'Show draft': 'مسودہ دکھائیں',
  'Profiles': 'پروفائلز',
  'Service-month billed': 'سروس مہینہ بل شدہ',
  'Fixed overheads': 'مقررہ بالائی اخراجات',
  'Discard': 'رد کریں',
  'Cable': 'کیبل',
  'Record movement': 'نقل و حرکت درج کریں'
};

const G22BE_ARIA = {
  'Carrier PTP Telecom Boundary Clock Phase Synchronization Chart': 'کیریئر پی ٹی پی ٹیلی کام حد گھڑی مرحلہ ہم آہنگی چارٹ',
  'Carrier BGP Route Origin Validation and Flap Damping Chart': 'کیریئر بی جی پی راستہ ماخذ توثیق اور اتار چڑھاؤ کمی چارٹ',
  'Carrier Coherent Optical Polarization and DSP Equalizer Chart': 'کیریئر مربوط آپٹیکل پولرائزیشن اور ڈی ایس پی ایکولائزر چارٹ',
  'Carrier RoCEv2 Lossless Fabric and PFC Chart': 'کیریئر آر او سی ای وی دو بے نقص تانا اور پی ایف سی چارٹ',
  'Carrier Optical Line Protection and Fast Optical Switch Chart': 'کیریئر آپٹیکل لائن تحفظ اور تیز آپٹیکل سوئچ چارٹ',
  'Area Analytics sections': 'علاقہ تجزیات حصے'
};

test('G22be: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BE)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22be: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BE)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22be: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BE_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22be: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred seventy-five visible entries before this slice,
  // ten added here; two hundred seventy-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22be: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Carrier PTP Telecom Boundary Clock Phase Synchronization Chart');
  const meterEl = ariaEl('Area Analytics sections');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کیریئر پی ٹی پی ٹیلی کام حد گھڑی مرحلہ ہم آہنگی چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'علاقہ تجزیات حصے');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Carrier PTP Telecom Boundary Clock Phase Synchronization Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Area Analytics sections');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
