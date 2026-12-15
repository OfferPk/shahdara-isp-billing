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

// CSS Phase 4 G22bq (content-words slice 63): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BQ = {
  'Customer Lifetime Value (LTV) Cohorts': 'گاہک کل قدر (LTV) گروہ',
  'Subscribers Projection': 'صارفین پیش گوئی',
  'Peak Bandwidth Demand': 'زیادہ سے زیادہ بینڈوڈتھ طلب',
  'Recommended Upgrade': 'تجویز کردہ اپ گریڈ',
  'Distribution Hubs by Area': 'علاقے کے مطابق تقسیم مراکز',
  'All Hubs': 'تمام مراکز',
  'Hub / Area': 'مرکز / علاقہ',
  'Assigned / Total': 'تفویض شدہ / کل',
  'Expansion Capacity Forecast': 'توسیع گنجائش پیش گوئی',
  'Required Drops': 'درکار ڈراپس'
};

const G22BQ_ARIA = {
  'Delta merge from another device': 'دوسرے آلے سے ڈیلٹا انضمام',
  'Delta merge record families': 'ڈیلٹا انضمام ریکارڈ اقسام',
  'Void notices': 'منسوخ نوٹس',
  'Saved data could not be read': 'محفوظ ڈیٹا پڑھا نہیں جا سکا',
  'Recovery snapshots': 'بحالی سنیپ شاٹس',
  'Export Encrypted Backup': 'خفیہ بیک اپ برآمد کریں'
};

test('G22bq: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BQ)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bq: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BQ)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bq: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BQ_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bq: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Six hundred ninety-five visible entries before this slice,
  // ten added here; three hundred forty-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bq: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Delta merge from another device');
  const meterEl = ariaEl('Export Encrypted Backup');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'دوسرے آلے سے ڈیلٹا انضمام');
  assert.equal(meterEl.attrs['aria-label'], 'خفیہ بیک اپ برآمد کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Delta merge from another device');
  assert.equal(meterEl.attrs['aria-label'], 'Export Encrypted Backup');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
