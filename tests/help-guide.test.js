/**
 * help-guide.test.js — OWNER-HELP: per-feature ℹ️ guide popups.
 *
 * Pins (synthetic data only; no ledger data is read or written):
 *  (a) Every data-help key used anywhere in shipped code resolves to a
 *      registry entry whose title + body exist in BOTH en and ur.
 *  (b) Every registry entry is mounted by at least one data-help usage
 *      (no orphan/dead topics, no unregistered mounts — the set is
 *      tight in both directions).
 *  (c) The shared dialog markup uses the unified class="close-btn" ↩
 *      close button and the shared dialog.billing-modal shell whose
 *      surface is var(--modal-surface) (dark-mode safe).
 *  (d) openHelpTopic renders the right title/body for a sample key,
 *      and helpTopicContent returns the exact dictionary strings in
 *      BOTH languages; unknown topics are refused, never rendered.
 *  (e) No help body or title contains fabricated placeholder text.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  HELP_TOPICS,
  HELP_TOPIC_KEYS,
  HELP_DIALOG_ID,
  HELP_TITLE_ID,
  HELP_BODY_ID,
  helpButtonMarkup,
  helpTopicContent,
  openHelpTopic,
} from '../help-guide.js';
import { TRANSLATIONS } from '../nav-language.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

/** All shipped runtime sources: index.html + every root-level .js module. */
function shippedSources() {
  const files = ['index.html'];
  for (const name of readdirSync(root)) {
    if (name.endsWith('.js') && !name.endsWith('.test.js')) files.push(name);
  }
  return files.map((name) => ({ name, text: read(name) }));
}

/** Every topic key mounted anywhere in shipped code. */
function mountedTopicKeys() {
  const keys = new Set();
  for (const { text } of shippedSources()) {
    for (const m of text.matchAll(/data-help="([a-z0-9_]+)"/g)) keys.add(m[1]);
    for (const m of text.matchAll(/helpButtonMarkup\('([a-z0-9_]+)'\)/g)) keys.add(m[1]);
  }
  return keys;
}

test('OWNER-HELP (a): every mounted data-help key resolves with en+ur title and body', () => {
  const mounted = mountedTopicKeys();
  assert.ok(mounted.size >= 20, `expected at least 20 mounted topics, found ${mounted.size}`);
  for (const key of mounted) {
    const topic = HELP_TOPICS[key];
    assert.ok(topic, `data-help="${key}" has no registry entry`);
    for (const lang of ['en', 'ur']) {
      const title = TRANSLATIONS[lang][topic.titleKey];
      const body = TRANSLATIONS[lang][topic.bodyKey];
      assert.equal(typeof title, 'string', `${lang} missing title key ${topic.titleKey}`);
      assert.equal(typeof body, 'string', `${lang} missing body key ${topic.bodyKey}`);
      assert.ok(title.trim().length > 0, `${lang} title empty for ${key}`);
      assert.ok(body.trim().length >= 60, `${lang} body too short to be a real guide for ${key}`);
    }
  }
});

test('OWNER-HELP (b): every registry entry is mounted at least once (no orphans)', () => {
  const mounted = mountedTopicKeys();
  for (const key of HELP_TOPIC_KEYS) {
    assert.ok(mounted.has(key), `registry topic "${key}" is never mounted`);
  }
  assert.deepEqual(
    [...mounted].sort(),
    [...HELP_TOPIC_KEYS].sort(),
    'mounted topic set must equal the registry set exactly',
  );
});

test('OWNER-HELP (c): shared dialog uses the unified close-btn and the var(--modal-surface) shell', () => {
  const html = read('index.html');
  const dialogMatch = html.match(/<dialog id="helpGuideDialog"[^>]*>/);
  assert.ok(dialogMatch, 'helpGuideDialog missing from index.html');
  assert.match(dialogMatch[0], /class="[^"]*\bbilling-modal\b/, 'dialog must use the shared billing-modal shell');
  const closeMatch = html.match(/<button id="helpGuideCloseBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(closeMatch, 'helpGuideCloseBtn missing');
  // Global close-button sweep (2026-12-06): the close keeps the unified
  // close-btn class (plus its own hook class) and now carries the SVG X
  // — the user-specified ✕ exception is superseded by the unified design.
  assert.match(closeMatch[0], /class="[^"]*\bclose-btn\b/, 'close button must use the unified close-btn class');
  assert.ok(closeMatch[1].includes('<svg') && closeMatch[1].includes('M18 6 6 18'), 'close button glyph must be the SVG X');
  const styles = read('styles.css');
  assert.match(
    styles,
    /dialog\.billing-modal[^{]*\{[^}]*background:\s*var\(--modal-surface\)/,
    'dialog.billing-modal shell must paint var(--modal-surface)',
  );
});

test('OWNER-HELP (d): openHelpTopic renders the sample topic; content resolves in both languages', () => {
  const els = {
    [HELP_DIALOG_ID]: {
      open: false,
      shown: 0,
      showModal() { this.open = true; this.shown += 1; },
      close() { this.open = false; },
    },
    [HELP_TITLE_ID]: { textContent: '' },
    [HELP_BODY_ID]: { textContent: '' },
  };
  const fakeDoc = { getElementById: (id) => els[id] || null };

  assert.equal(openHelpTopic('optical_rx', fakeDoc), true);
  assert.equal(els[HELP_DIALOG_ID].open, true);
  assert.equal(els[HELP_TITLE_ID].textContent, TRANSLATIONS.en.help_optical_rx_title);
  assert.equal(els[HELP_BODY_ID].textContent, TRANSLATIONS.en.help_optical_rx_body);
  assert.match(els[HELP_BODY_ID].textContent, /-26 dBm/, 'optical guide must state the real weak-signal threshold');

  for (const lang of ['en', 'ur']) {
    const content = helpTopicContent('optical_rx', lang);
    assert.equal(content.title, TRANSLATIONS[lang].help_optical_rx_title);
    assert.equal(content.body, TRANSLATIONS[lang].help_optical_rx_body);
  }

  // Unknown topics are refused — a raw dictionary key must never render.
  assert.equal(helpTopicContent('no_such_topic'), null);
  assert.equal(openHelpTopic('no_such_topic', fakeDoc), false);
});

test('OWNER-HELP (e): no help text contains fabricated placeholders', () => {
  const banned = [/todo/i, /lorem/i, /placeholder/i, /fixme/i, /xxx/i];
  for (const key of HELP_TOPIC_KEYS) {
    const topic = HELP_TOPICS[key];
    for (const lang of ['en', 'ur']) {
      for (const dictKey of [topic.titleKey, topic.bodyKey]) {
        const value = TRANSLATIONS[lang][dictKey];
        for (const pattern of banned) {
          assert.ok(!pattern.test(value), `${lang}.${dictKey} contains placeholder text ${pattern}`);
        }
      }
    }
  }
});

test('OWNER-HELP: the ℹ️ button is never a close control (SISP-87 audit safety)', () => {
  const markup = helpButtonMarkup('field_mode');
  assert.match(markup, /class="help-info-btn"/);
  assert.match(markup, /data-help="field_mode"/);
  assert.match(markup, /type="button"/);
  assert.ok(!/data-close/i.test(markup), 'help button must not carry data-close');
  assert.ok(!/aria-label="[^"]*close/i.test(markup), 'help button aria-label must not say "close"');
  const html = read('index.html');
  for (const m of html.matchAll(/<button class="help-info-btn"[^>]*>/g)) {
    assert.ok(!/data-close/i.test(m[0]), 'static help button must not carry data-close');
    assert.ok(!/aria-label="[^"]*close/i.test(m[0]), 'static help button aria-label must not say "close"');
  }
});

test('OWNER-HELP: every topic carries exactly the help_<topic>_title/_body key scheme', () => {
  // Profile Billing tab M3 (Specs P+Q+R, user decision 2026-11-22):
  // the six Billing-tab topics are the ONE exception to the scheme —
  // they reuse the section's own heading key as the title and its
  // existing explainer key as the body, so no new i18n keys are added
  // and parity stays put. Every other topic still follows the scheme.
  const REUSED_KEYS = {
    billing_cycle: ['prv_bc_heading', 'prv_bc_explainer'],
    payment_channel: ['prv_pch_heading', 'prv_pch_explainer'],
    statement_draft: ['dft_statement_heading', 'dft_statement_explainer'],
    balance_reply: ['dft_balance_heading', 'dft_balance_explainer'],
    payment_slip: ['dft_slip_heading', 'dft_slip_explainer'],
    credit_balance: ['dft_credit_heading', 'dft_credit_explainer'],
  };
  for (const key of HELP_TOPIC_KEYS) {
    if (key in REUSED_KEYS) {
      assert.equal(HELP_TOPICS[key].titleKey, REUSED_KEYS[key][0], `${key} reuses its section heading key`);
      assert.equal(HELP_TOPICS[key].bodyKey, REUSED_KEYS[key][1], `${key} reuses its explainer key`);
      assert.equal(typeof TRANSLATIONS.en[REUSED_KEYS[key][0]], 'string', `${key} title key must exist in EN`);
      assert.equal(typeof TRANSLATIONS.ur[REUSED_KEYS[key][1]], 'string', `${key} body key must exist in UR`);
    } else {
      assert.equal(HELP_TOPICS[key].titleKey, `help_${key}_title`);
      assert.equal(HELP_TOPICS[key].bodyKey, `help_${key}_body`);
    }
  }
  assert.equal(typeof TRANSLATIONS.en.help_aria_label, 'string');
  assert.equal(typeof TRANSLATIONS.ur.help_aria_label, 'string');
});
