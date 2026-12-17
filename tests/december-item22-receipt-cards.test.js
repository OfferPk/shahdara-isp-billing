// December item22 (receipt-cards, fresh re-derive): fix 3 — the batch
// receipt slip's dark surface flips in styles.css but its brand
// sub-line and balance-due colours stayed on light literals
// (--color-sage-ink #5b7068, no dark flip, about 2.84:1, and
// #b91c1c about 2.33:1 on the dark slip
// rgb(24 42 36)). The dark-contrast.css scoped rules give both the
// house dark tokens (about 8.8:1 each), screen only so batch
// printing (white slip, black text) never sees the pale colours.
// Fix 1 already landed in this sheet; fixes 2/4/5 live in styles.css
// (Naming-B lane) and are not pinned here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(rootDir, f), 'utf8');
const dark = read('dark-contrast.css');
const styles = read('styles.css');
const tokens = read('tokens.css');

test('item22-3 batch slip brand sub-line uses the dark muted token on screen', () => {
  assert.match(dark,
    /@media screen \{\s*\[data-theme="dark"\] \.batch-slip-brand span \{ color: var\(--dk-muted\); \}/);
  assert.match(tokens, /--dk-muted: #b7cbc2;/);
});

test('item22-3 batch balance due uses the flipping danger token on screen', () => {
  assert.match(dark,
    /\[data-theme="dark"\] \.batch-balance \{ color: var\(--color-danger\); \}\s*\}/);
  // Light danger is the deep red, dark danger flips pale — the token
  // carries both, so the slip never needs a new hex.
  assert.match(tokens, /--color-danger: #b42318;/);
  assert.match(tokens, /--color-danger: #ffb4a8;/);
});

test('item22-3 light slip colours and the dark slip surface stay as they were', () => {
  assert.match(styles, /\.batch-slip-brand span \{\s*font-size: 11px;\s*color: var\(--color-sage-ink\);\s*\}/);
  assert.match(styles, /\.batch-balance \{\s*color: #b91c1c;\s*\}/);
  assert.match(styles, /\[data-theme="dark"\] \.batch-receipt-slip \{\s*background: rgb\(24 42 36\);/);
});
