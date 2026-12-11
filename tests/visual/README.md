# Visual baselines (CSS Phase 4 G02)

Screenshot baselines for the 5 guard screens — **home, customers,
collection (Quick Collect), baqaya (customer profile tab), reports** —
at **360px + 768px**, **English + Urdu**, **light + dark**: 40 WebP images in
`baselines/`, pinned by `baselines/manifest.json`.

Purpose: later CSS PRs diff against these so a visual regression on a
screen the PR did not mean to touch is caught before merge, not on
the owner's phone.

## Use

From the repo root, after building:

```sh
node build.mjs
node tests/visual/capture-baselines.mjs            # --check (default)
node tests/visual/capture-baselines.mjs --check --only home,reports
node tests/visual/capture-baselines.mjs --update   # intentional change
```

- `--check` recaptures every screen and reports the changed-pixel
  percentage per baseline; it exits 1 when any screen moves more
  than 0.5% of pixels. Run it before/after a CSS change.
- `--update` rewrites the baselines **and** the manifest. Land it in
  the same PR as the intentional visual change, and say so in the PR
  body. `tests/css-phase4-g02-visual-baselines.test.js` fails in CI
  if a baseline changes without its manifest entry (or vice versa),
  if the matrix is incomplete, or if two baselines are duplicates
  (the symptom of theme/language silently not applying).

## Determinism + privacy

- Fresh browser profile every run; the only data seeded is the
  synthetic roster (`Test Customer NN`, `tests/e2e/seed-roster.mjs`).
  **Never** capture baselines from a profile containing real ledger
  data — this repo is public.
- The clock is frozen (11 Dec 2026, 10:00 local) so month/date
  labels cannot drift; animations/transitions are disabled and the
  RNG is seeded before capture.
- Theme is set via the `data-theme` attribute directly (the app's
  theme init does not read storage), language via its storage key;
  the harness asserts both applied before shooting.
- Baselines are WebP quality 85 (~5x smaller than PNG; a 256-colour
  palette PNG was measured to destroy light-grey small text).
  `--check` decodes baseline and fresh capture in the browser canvas
  and diffs pixels with a per-channel tolerance, so encoder noise
  does not register. These baselines catch layout/colour-block
  regressions, not one-step shade changes.

## Why CI does not pixel-diff

Font rendering and antialiasing differ between the capture machine's
Chromium and the CI runner, so pixel-diffing in CI would flake on
every PR. CI guards baseline integrity through the manifest unit
test; the pixel check runs locally where the probes run, with the
same Chromium and fonts as the baselines. `CHROME_BIN` overrides the
browser binary.
