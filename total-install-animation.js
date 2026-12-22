// Total Installation animated card (2026-12-05): viewport-triggered
// count-up + staggered pop-in + progress-bar fill.
//
// The render (app.js renderTotalInstallationSection) ALWAYS writes the
// FINAL values first — the count-up is an overlay that reads the final
// strings and animates the display 0 → final. If IntersectionObserver
// never fires (Node tests, old browsers), the values are already final
// in textContent and the bar is set to its final width by the no-IO
// fallback below — nothing can strand a 0 on screen.
//
// The pop-in shares the same observer: the card sits ~2,500px down
// Home, so a load-time animation would finish before the user scrolls
// there. Without IO the in-view class never lands and the tiles stay
// visible at their final values (no pop-in — the safe fallback).
//
// Env-injected like lazy-telecom.js so Node tests can fake the
// observer + rAF: env = { document, IntersectionObserver,
// requestAnimationFrame, cancelAnimationFrame }.
import { formatPKR } from './core.js';

const SECTION_ID = 'totalInstallationSection';
const IN_VIEW_CLASS = 'total-install-in-view';
const COUNT_UP_MS = 700;

function globalOf(name) {
  return (typeof globalThis !== 'undefined' && globalThis[name]) || undefined;
}

let countUpRafId = null;
const countUpRafIds = new Set();

function foldDigits(text) {
  return String(text ?? '')
    .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٬/g, ',').replace(/٫/g, '.').replace(/\u2212/g, '-');
}
const _safeGet = (o, k, fb) => {
  try {
    if (!o || (typeof o !== 'object' && typeof o !== 'function')) return fb;
    const v = o[k];
    return v === undefined ? fb : v;
  } catch { return fb; }
};
const _isPlaceholderText = v => {
  const s = foldDigits(String(v ?? '')).trim().toLowerCase().replace(/[.!]+$/, '');
  if (s === 'a' || s === 'n') return false;
  if (/[\u0600-\u06FF]/.test(String(v ?? ''))) return false;
  return ['', 'n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'undefined', 'tbd', 'not available', '-', '--'].includes(s);
};
function strictNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = foldDigits(v).trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Test-only reset (the rAF id is module state). */
export function resetTotalInstallAnimationForTests() {
  const cancel = globalOf('cancelAnimationFrame');
  if (typeof cancel === 'function') {
    for (const id of countUpRafIds) { try { cancel(id); } catch { /* ignore */ } }
  }
  countUpRafIds.clear();
  countUpRafId = null;
}

function parseBareNumber(text) {
  if (_isPlaceholderText(text)) return null;
  const cleaned = foldDigits(text).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = strictNum(cleaned);
  return n !== null && n >= 0 && n <= 100000000 ? n : null;
}

// The render strips the 'PKR ' prefix the same way (setBareMoney in
// app.js) — intermediates must format through the same path, never a
// hand-rolled formatter.
function bareMoney(value) {
  const text = formatPKR(value);
  return text.startsWith('PKR ') ? text.slice(4) : text;
}

// Read the final strings out of the DOM and build one animation cell
// per value. A cell whose text does not parse (e.g. the pre-render
// "Not set") is skipped — its text stays exactly as rendered. The
// "written / total" cell animates ONLY its first number; the "/ total"
// suffix stays fixed each frame.
function collectCells(doc) {
  const cells = [];
  const cellText = el => {
    try { return el ? el.textContent : null; } catch { return null; }
  };
  const collectedEl = doc.getElementById('totalInstallCollected');
  const collectedText = cellText(collectedEl);
  if (collectedEl && collectedText !== null) {
    const target = parseBareNumber(collectedText);
    if (target !== null) {
      cells.push({
        el: collectedEl,
        target,
        final: collectedText,
        format: (v) => bareMoney(v),
      });
    }
  }
  const writtenEl = doc.getElementById('totalInstallWritten');
  const writtenText = cellText(writtenEl);
  if (writtenEl && writtenText !== null) {
    const m = String(writtenText || '').match(/^\s*([0-9０-９۰-۹٠-٩]+)\s*[/／]\s*([0-9０-９۰-۹٠-٩]+)\s*$/);
    if (m) {
      const total = m[2];
      const target = strictNum(m[1]);
      if (target !== null && target >= 0 && target <= 1000000) {
        cells.push({
          el: writtenEl,
          target,
          final: writtenText,
          format: (v) => `${Math.round(v)} / ${total}`,
        });
      }
    }
  }
  const notWrittenEl = doc.getElementById('totalInstallNotWritten');
  const notWrittenText = cellText(notWrittenEl);
  if (notWrittenEl && notWrittenText !== null) {
    const target = parseBareNumber(notWrittenText);
    if (target !== null) {
      cells.push({
        el: notWrittenEl,
        target,
        final: notWrittenText,
        format: (v) => String(Math.round(v)),
      });
    }
  }
  return cells;
}

// Ease-out count-up over 700ms. The last frame sets the EXACT final
// string the render wrote (same format path), never a recomputation.
// Without rAF there is no animation — the final strings stay in place.
function runCountUp(env, cells) {
  if (!cells.length) return;
  const raf = _safeGet(env, 'requestAnimationFrame', null) ?? globalOf('requestAnimationFrame');
  if (typeof raf !== 'function') return;
  let start = null;
  const step = (ts) => {
    const t = Number.isFinite(ts) ? ts : Date.now();
    if (start === null) start = t;
    const p = Math.min(1, Math.max(0, (t - start) / COUNT_UP_MS));
    const eased = 1 - Math.pow(1 - p, 3);
    for (const cell of cells) { try { cell.el.textContent = cell.format(cell.target * eased); } catch { /* one cell alone */ } }
    if (p < 1) {
      try {
        countUpRafId = raf(step);
        countUpRafIds.add(countUpRafId);
      } catch {
        countUpRafId = null;
        countUpRafIds.clear();
        for (const cell of cells) { try { cell.el.textContent = cell.final; } catch { /* one cell alone */ } }
      }
    } else {
      countUpRafId = null;
      countUpRafIds.clear();
      for (const cell of cells) { try { cell.el.textContent = cell.final; } catch { /* one cell alone */ } }
    }
  };
  try {
    countUpRafId = raf(step);
    countUpRafIds.add(countUpRafId);
  } catch {
    countUpRafId = null;
  }
}

// A save mid-animation snaps the values to final: the render calls
// this before rewriting textContent, so the animation ends early
// (correctly) instead of re-counting on every render.
export function cancelTotalInstallCountUp(env = {}) {
  const e = env && typeof env === 'object' ? env : {};
  const cancel = _safeGet(e, 'cancelAnimationFrame', null) ?? globalOf('cancelAnimationFrame');
  if (typeof cancel === 'function') {
    for (const id of [...countUpRafIds]) {
      try { cancel(id); countUpRafIds.delete(id); } catch { /* keep id so reset can retry */ }
    }
    if (countUpRafId !== null && !countUpRafIds.has(countUpRafId)) {
      try { cancel(countUpRafId); } catch { countUpRafIds.add(countUpRafId); }
    }
  }
  countUpRafId = null;
}

export function setupTotalInstallAnimation(env = {}) {
  env = env && typeof env === 'object' ? env : {};
  const doc = _safeGet(env, 'document', null) ?? globalOf('document');
  if (!doc || typeof doc.getElementById !== 'function') return;
  const sectionEl = doc.getElementById(SECTION_ID);
  if (!sectionEl) return;
  // Idempotent: the boot call runs once per page load, but a second
  // call must never observe twice.
  const sectionDataset = _safeGet(sectionEl, 'dataset', null);
  if (sectionDataset && sectionDataset.totalInstallAnimationSetup === '1') return;
  if (sectionDataset) { try { sectionDataset.totalInstallAnimationSetup = '1'; } catch { /* ignore */ } }

  const fillEl = doc.getElementById('totalInstallProgressFill');
  const trackEl = doc.getElementById('totalInstallProgressTrack');
  const setBarFinal = () => {
    // The render already wrote the rounded percent to aria-valuenow;
    // the width, the aria value and the caption all come from that
    // one number, so they can never disagree.
    if (!fillEl || !trackEl || typeof trackEl.getAttribute !== 'function') return;
    let ariaNow = null;
    try { ariaNow = trackEl.getAttribute('aria-valuenow'); } catch { return; }
    if (_isPlaceholderText(ariaNow)) return;
    const pct = strictNum(ariaNow);
    if (pct !== null) fillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  };

  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    const ds = _safeGet(sectionEl, 'dataset', null);
    if (ds) { try { ds.totalInstallAnimated = '1'; } catch { /* ignore */ } }
    const cl = _safeGet(sectionEl, 'classList', null);
    if (cl && typeof cl.add === 'function') {
      try { cl.add(IN_VIEW_CLASS); } catch { /* ignore */ }
    }
    setBarFinal();
    runCountUp(env, collectCells(doc));
  };

  const IO = _safeGet(env, 'IntersectionObserver', null) ?? globalOf('IntersectionObserver');
  if (typeof IO === 'function') {
    try {
      const observer = new IO((entries) => {
        if (Array.isArray(entries) && entries.some((entry) => entry && _safeGet(entry, 'isIntersecting', false))) {
          try { if (typeof observer.disconnect === 'function') observer.disconnect(); } catch { /* ignore */ }
          fire();
        }
      });
      observer.observe(sectionEl);
      return;
    } catch {
      // Fall through to the no-IO final-values path below.
    }
  }
  // No IntersectionObserver: the values are already final in
  // textContent — set the bar to its final width now (never leave it
  // at 0%) and mark the section animated so later renders keep the
  // final width. No in-view class: a load-time pop-in would finish
  // before the user scrolls to the card.
  const dsFinal = _safeGet(sectionEl, 'dataset', null);
  if (dsFinal) { try { dsFinal.totalInstallAnimated = '1'; } catch { /* ignore */ } }
  setBarFinal();
}
