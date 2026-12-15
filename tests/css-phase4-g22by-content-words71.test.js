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

// CSS Phase 4 G22by (content-words slice 71): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BY = {
  'Inspect Hub Subscribers': 'حب صارفین کا جائزہ لیں',
  'UTS Load': 'UTS لوڈ',
  'Inspect Sector Subscribers': 'سیکٹر صارفین کا جائزہ لیں',
  'One-Way Latency': 'یک طرفہ تاخیر',
  'Drop Rate': 'ڈراپ شرح',
  'Arc Count (Wear)': 'آرک گنتی (گھساؤ)',
  'Cleave Angle': 'کلیو زاویہ',
  'Est Loss': 'تخمینی نقصان',
  'Convergence': 'ہم آہنگی',
  'Bitrate': 'بٹ ریٹ'
};

const G22BY_ARIA = {
  'More route actions': 'مزید روٹ کارروائیاں',
  'Close field work orders': 'فیلڈ کام آرڈر بند کریں',
  'Close sync conflicts modal': 'سنک تنازعات بند کریں',
  'Filter sync conflicts': 'سنک تنازعات چھانٹیں',
  'Close optical signal map modal': 'آپٹیکل سگنل نقشہ بند کریں',
  'Filter optical nodes': 'آپٹیکل نوڈ چھانٹیں'
};

test('G22by: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BY)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22by: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22BY)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22by: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BY_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22by: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Seven hundred seventy-five visible entries before this slice,
  // ten added here; three hundred ninety-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22by: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('More route actions');
  const meterEl = ariaEl('Filter optical nodes');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'مزید روٹ کارروائیاں');
  assert.equal(meterEl.attrs['aria-label'], 'آپٹیکل نوڈ چھانٹیں');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'More route actions');
  assert.equal(meterEl.attrs['aria-label'], 'Filter optical nodes');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
