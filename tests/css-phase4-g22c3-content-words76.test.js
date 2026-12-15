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

// CSS Phase 4 G22c3 (content-words slice 76): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22C3 = {
  'OSNR (0.1nm)': 'OSNR (0.1nm) تناسب',
  'FEC Margin': 'FEC مارجن',
  'Path Status': 'راستے کی حالت',
  'Reset Micro-OTDR State': 'Micro-OTDR حالت ری سیٹ کریں',
  'Reset MC-LAG State': 'MC-LAG حالت ری سیٹ کریں',
  'LACP Partner State': 'LACP پارٹنر حالت',
  'Reset Flowspec State': 'Flowspec حالت ری سیٹ کریں',
  'Rule ID': 'اصول شناخت',
  'Match Specification': 'میچ تفصیل',
  'Action Policy': 'عمل پالیسی'
};

const G22C3_ARIA = {
  'Recent probe audits': 'حالیہ پروب آڈٹ',
  'Close splitter tree modal': 'اسپلٹر ٹری بند کریں',
  'Select Cascade Preset': 'کیسکیڈ پری سیٹ منتخب کریں',
  'Select ODN Class': 'ODN درجہ منتخب کریں',
  'Interactive Cascaded Optical Splitter Tree': 'انٹرایکٹو کیسکیڈڈ آپٹیکل اسپلٹر ٹری',
  'Cascaded Network Topology Parameters': 'کیسکیڈڈ نیٹ ورک ٹوپولوجی پیرامیٹرز'
};

test('G22c3: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22C3)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22c3: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22C3)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22c3: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22C3_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22c3: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Eight hundred twenty-five visible entries before this slice,
  // ten added here; four hundred twenty-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22c3: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Close splitter tree modal');
  const meterEl = ariaEl('Cascaded Network Topology Parameters');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'اسپلٹر ٹری بند کریں');
  assert.equal(meterEl.attrs['aria-label'], 'کیسکیڈڈ نیٹ ورک ٹوپولوجی پیرامیٹرز');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Close splitter tree modal');
  assert.equal(meterEl.attrs['aria-label'], 'Cascaded Network Topology Parameters');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
