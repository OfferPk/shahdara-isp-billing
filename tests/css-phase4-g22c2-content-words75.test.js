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

// CSS Phase 4 G22c2 (content-words slice 75): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22C2 = {
  'SSM Quality': 'SSM معیار',
  'Phase Offset': 'فیز آف سیٹ',
  'PDV Jitter': 'PDV جٹر',
  'Lock Status': 'لاک حالت',
  'Reset ROADM State': 'ROADM حالت ری سیٹ کریں',
  'Frequency (THz)': 'فریکوئنسی (THz)',
  'Carrier Service': 'کیریئر سروس',
  'Slot Width': 'سلاٹ چوڑائی',
  'Output Power': 'آؤٹ پٹ طاقت',
  'Insertion Loss': 'انسرشن نقصان'
};

const G22C2_ARIA = {
  'Close fiber probe modal': 'فائبر پروب بند کریں',
  'Select Inspection Preset': 'معائنہ پری سیٹ منتخب کریں',
  'Select Microscope Magnification': 'مائیکروسکوپ بڑھاؤ منتخب کریں',
  'Fiber Optic Connector End-Face Visual Microscope': 'فائبر آپٹک کنیکٹر اینڈ فیس بصری مائیکروسکوپ',
  'IEC 61300-3-35 Zone Analysis': 'IEC 61300-3-35 زون تجزیہ',
  'Field Location & Technician': 'فیلڈ مقام اور ٹیکنیشن'
};

test('G22c2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22C2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22c2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22C2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22c2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22C2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22c2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Eight hundred fifteen visible entries before this slice,
  // ten added here; four hundred twenty aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22c2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close fiber probe modal');
  const meterEl = ariaEl('Field Location & Technician');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'فائبر پروب بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'فیلڈ مقام اور ٹیکنیشن');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close fiber probe modal');
  assert.equal(meterEl.attrs['aria-label'], 'Field Location & Technician');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
