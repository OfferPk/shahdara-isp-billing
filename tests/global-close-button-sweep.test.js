// Global close-button sweep (2026-12-06, user decision "Bilkul sahi faisla
// hai"): exhaustiveness pin. The sweep converts ALL 268 true ↩ close
// buttons plus the 7 bare-✕ dialog closes to ONE Lucide X icon
// (inline <svg> in static markup, dsIcon('X', 16) in JS template
// literals) — 275 converted buttons. Three closes already rendered the
// SVG X (Field Mode header, Fast Customer Search modal, profile section
// sheet), so the tree holds exactly 280 shared-class close buttons, all
// of them SVG X — 277 in the shared close classes plus the bottom-sheet
// picker close (.bsp-close-btn, counted here so the exhaustiveness test
// covers it too) plus the Voice payment mic-permission guide close
// (voice-payment.js, class close-button, dsIcon('X', 16) — item-20
// compliant), plus the Gemini Keys dialog close (index.html, class
// close-btn, inline 16px SVG X — item-20 compliant). Zero bare-glyph
// closes remain: the profile-sheet
// outlier is gone (Connection & Installation strip, user decision
// 2026-12-07 — a 34px soft-slate circle with a 16px SVG X like the
// rest). The three out-of-scope ↩ action buttons (Restore, Undo,
// "Mark pending" toggle) do NOT match the literal `>↩</button>` shape —
// they carry text after the glyph or a JS expression — so the repo-wide
// grep for `>↩</button>` must return ZERO, not three. If a future dialog
// adds a close button with a bare glyph, this test fails until it is
// unified or classified.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const CLOSE_CLASSES = [
  'close-button',
  'modal-close-btn',
  'billing-modal-close',
  'modal-close',
  'close-btn',
  'field-tools-close-btn',
  'sheet-close-btn',
  'bsp-close-btn',
];
const BUTTON_RE = /<button\b[^>]*>([\s\S]*?)<\/button>/g;

const sources = () => {
  const out = [['index.html', read('index.html')]];
  for (const name of readdirSync(root).filter((f) => f.endsWith('.js'))) out.push([name, read(name)]);
  return out;
};

test('global close-button sweep: zero literal >↩</button> anywhere in the tree', () => {
  const hits = [];
  for (const [name, source] of sources()) {
    let idx = source.indexOf('>↩</button>');
    while (idx >= 0) {
      hits.push(name);
      idx = source.indexOf('>↩</button>', idx + 1);
    }
  }
  assert.equal(hits.length, 0,
    `expected zero literal >↩</button> after the sweep, found ${hits.length}: ${hits.join(', ')}`);
});

// Re-pin (Gemini API Keys settings 2026-12-10): closes 279 → 280 — the new dialog's header close is a legitimate 16px SVG X close (item 20).
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
test('global close-button sweep: exactly 281 SVG X closes, zero bare-glyph closes', () => {
  let total = 0;
  let svg = 0;
  const bare = [];
  for (const [name, source] of sources()) {
    for (const m of source.matchAll(BUTTON_RE)) {
      const openTag = m[0].slice(0, m[0].indexOf('>') + 1);
      const cls = (openTag.match(/class="([^"]*)"/) || [])[1] || '';
      if (!CLOSE_CLASSES.some((c) => cls.split(/\s+/).includes(c))) continue;
      total += 1;
      const inner = m[1];
      // An SVG X is an inline <svg>, a dsIcon('X', 16) call, or the
      // data-ds-icon="X" hook (Fast Customer Search close — rendered as
      // SVG at runtime by the ds-icon hook).
      if (inner.includes('<svg') || inner.includes("dsIcon('X'") || inner.includes('data-ds-icon="X"')) svg += 1;
      else bare.push(`${name}#${(openTag.match(/id="([^"]*)"/) || [])[1] || '?'} text=${JSON.stringify(inner.trim())}`);
    }
  }
  assert.equal(total, 281, `expected 281 close buttons (268 ↩ + 7 ✕ converted + 3 already-SVG + 1 mic-permission guide + 1 Gemini Keys dialog + 1 receipt-history dialog), found ${total}`);
  assert.equal(svg, 281, `expected 281 SVG X closes, found ${svg}`);
  assert.deepEqual(bare, [],
    'no bare-glyph close may remain — every close must render the SVG X');
});

test('global close-button sweep: the three out-of-scope ↩ action buttons keep their glyph', () => {
  const html = read('index.html');
  assert.ok(html.includes('↩ Restore cleared'), 'Restore keeps its ↩ action glyph');
  assert.ok(html.includes('↩ Undo — deletes this payment'), 'Undo keeps its ↩ action glyph');
  assert.ok(read('pending-works.js').includes("↩ Mark pending"), 'Mark-pending toggle keeps its ↩ action glyph');
});
