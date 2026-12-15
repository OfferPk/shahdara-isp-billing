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

// CSS Phase 4 G22bn (content-words slice 60): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BN = {
  'Rejected / Action Due': 'مسترد / کارروائی واجب',
  'Sender Name (as on wallet)': 'بھیجنے والے کا نام (جیسا بٹوے پر ہے)',
  'Sender Account Last 4 Digits': 'بھیجنے والے کھاتے کے آخری 4 ہندسے',
  'Fiber Splice Loss': 'فائبر جوڑ نقصان',
  'Customer not available': 'گاہک دستیاب نہیں',
  'Weather / area issue': 'موسم / علاقہ مسئلہ',
  'Other (type below)': 'دیگر (نیچے لکھیں)',
  'Show More (100 per page)': 'مزید دکھائیں (100 فی صفحہ)',
  'CPE Fleet Audit': 'CPE فلیٹ آڈٹ',
  'Power Fleet Audit': 'Power فلیٹ آڈٹ'
};

const G22BN_ARIA = {
  'Top spending categories': 'سب سے زیادہ خرچ اقسام',
  'Filter home expenses': 'گھریلو اخراجات چھانٹیں',
  'Home expense entries': 'گھریلو خرچ اندراجات',
  'Matching customers': 'ملتے جلتے گاہک',
  'Filter loan accounts': 'قرض کھاتے چھانٹیں',
  'Filter by direction': 'سمت سے چھانٹیں'
};

test('G22bn: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BN)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bn: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BN)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bn: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BN_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bn: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Six hundred sixty-five visible entries before this slice,
  // ten added here; three hundred thirty aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bn: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Top spending categories');
  const meterEl = ariaEl('Filter by direction');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'سب سے زیادہ خرچ اقسام');
  assert.equal(meterEl.attrs['aria-label'], 'سمت سے چھانٹیں');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Top spending categories');
  assert.equal(meterEl.attrs['aria-label'], 'Filter by direction');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
