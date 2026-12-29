/**
 * One feedback system for the app: stacked toasts + an in-app confirm dialog.
 *
 * - Extends the existing #toast (#220): app.js `toast()` delegates here, so every existing call and
 *   test that looks at `#toast` / `.toast-action-btn` keeps working. The newest toast always lives in
 *   #toast; older ones stay stacked above it until their own timer ends.
 * - Toast: type (success / error / warning / info, inferred from the text when not given), icon, title,
 *   message, up to 2 action buttons (Undo / View / Receipt…), close ×, auto-dismiss with a progress
 *   bar (pauses on hover / focus), safe-area aware, aria-live (errors use role="alert"), dark mode.
 * - confirmDialog(): replaces window.confirm() in customer and payment flows. A <dialog> with a close
 *   button, built on the shared dialog rules (#254/#215): Cancel is the default focus, Escape /
 *   backdrop / × = cancel. Optional third choice ("Archive instead"). Resolves 'confirm' | 'alt' | false.
 * - Customer / payment form polish that needs no app.js change: Save profile is enabled only after
 *   something changed and shows a saving state; payment forms get today's date, inline validation
 *   messages instead of browser bubbles.
 */

import { t } from './nav-language.js';
import { dsIcon } from './ds-icons.js';

export const TOAST_TYPES = {
  success: { icon: '✓', title: 'Done' },
  error: { icon: '!', title: "Couldn't do that" },
  warning: { icon: '⚠', title: 'Check this' },
  info: { icon: 'i', title: 'Note' }
};
const MAX_STACK = 3;

// #297: callers should pass { type } — this guess is only the fallback. Negative wording is checked
// before any "saved / copied / done" word, so "No phone number saved" never becomes a green success.
export function inferToastType(message = '') {
  const m = String(message);
  if (/^\s*(❌|✗|✖)/u.test(m)) return 'error';
  if (/\b(could not|couldn't|cannot|can't|unable to|failed|failure|error|invalid|not allowed|blocked|denied|no longer available|not applied|not found|is required|are required|must be|must have|please enter|please choose|please pick|enter a valid|exceeds?|errors)\b/i.test(m)) return 'error';
  if (/^\s*(⚠|ℹ)/u.test(m)) return /^\s*ℹ/u.test(m) ? 'info' : 'warning';
  if (/^\W*no\b[^.!]*\b(to (export|copy|print|share|apply|resolve|show|undo)|found|match(es)?|yet)\b/i.test(m)) return 'info';
  if (/^\W*(no|nothing)\b/i.test(m)) return 'warning';
  if (/(⚠|\bwarnings?\b|\bduplicate\b|\bnot (available|accessible)\b|\bfirst[.!]?\s*$|\bcheck\b.*\bfirst\b|\bnot saved\b|\bmissing\b|\bunavailable\b|\bnot supported\b|\bwithout\b|\bmay not\b|,\s*but\b|\bbut (the|it|not)\b|\b(please )?(select|choose|save|issue|submit|pick|add)\b[^.!]*\bfirst\b|^\s*please (select|save)\b|^\s*select (a|an)\b)/i.test(m)) return 'warning';
  if (/^\s*(offline mode|working offline)\b/i.test(m)) return 'info';
  if (/(✓|✅|\b(saved|recorded|added|created|deleted|removed|exported|imported|copied|undone|archived|unarchived|restored|applied|waived|updated|ready|sent|done|downloaded|verified|collected|successfully|issued|completed?|fulfilled|resolved|synced|cleared|loaded|transferred|logged|generated|protected|enrolled|prefilled|marked)\b)/i.test(m)) return 'success';
  return 'info';
}

export function inferTitle(type, message = '') {
  if (type !== 'success') return null;
  const m = String(message);
  for (const [re, title] of [[/\bundone\b/i, 'Undone'], [/\bdeleted\b|\bremoved\b/i, 'Deleted'], [/\barchived\b/i, 'Archived'], [/\brecorded\b|\breceived\b/i, 'Recorded'], [/\badded\b|\bcreated\b/i, 'Added'], [/\bexported\b|\bdownloaded\b/i, 'Exported'], [/\bcopied\b/i, 'Copied'], [/\bsaved\b|\bupdated\b|\bapplied\b/i, 'Saved']]) if (re.test(m)) return title;
  return null;
}

/** #297: the toast shows its own icon + title, so drop a leading ✓ / ✅ / ⚠️ / ❌ from the text. */
export function stripLeadingIcon(message = '') {
  return String(message).replace(/^\s*(?:✓|✔️?|✅|☑️?|⚠️?|❌|✗|✖️?|ℹ️?|❗|‼️?)\uFE0F?\s*/u, '');
}

/* ------------------------- Plan G: failed writes ------------------------ */

// Plan G — every failed write says what failed, what was NOT saved, and
// what to do next. Pure: callers render the result through the toast
// system; this function never touches the DOM, so tests pin the words.
export function describeWriteFailure({ operation = 'Save', error = null, online = true } = {}) {
  const op = String(operation || 'Save');
  const errName = String(error?.name || '');
  const errMsg = String(error?.message || error || '');
  if (/quota/i.test(errName) || /quota/i.test(errMsg)) {
    return {
      title: 'Storage full',
      message: `${op} was not saved — device storage is full.`,
      nextStep: 'Free up space on the device, then try again. Nothing was recorded for this entry.',
      retryable: true
    };
  }
  if (/security/i.test(errName) || /blocked|denied|not allowed/i.test(errMsg)) {
    return {
      title: 'Storage blocked',
      message: `${op} was not saved — device storage is blocked.`,
      nextStep: 'Allow site storage or leave private mode, then try again. Nothing was recorded for this entry.',
      retryable: true
    };
  }
  if (online === false) {
    return {
      title: 'You are offline',
      message: `${op} was not sent — you are offline.`,
      nextStep: 'Reconnect and try again. The entry is still in the form and nothing was recorded yet.',
      retryable: true
    };
  }
  return {
    title: 'Could not save',
    message: `${op} failed and was not saved.`,
    nextStep: 'Check the entry and try again. If it keeps failing, keep the details and try a smaller change.',
    retryable: true
  };
}

export function writeFailureMessage(input = {}) {
  const d = describeWriteFailure(input);
  return `${d.title}: ${d.message} ${d.nextStep}`;
}

export function defaultDuration(type, hasAction) {
  // Sharafat 98: one toast system — errors default to 8000 ms (info/success
  // keep 4000 ms, warnings 6000 ms); with an action the floor is 7000 ms.
  // Persistence is NOT encoded here: show() resolves error+action into
  // opts.persistent instead (Sharafat 92 F3 pins the guard shapes).
  const base = type === 'error' ? 8000 : type === 'warning' ? 6000 : 4000;
  return hasAction ? Math.max(base, 7000) : base;
}

function normalizeActions(opts) {
  const list = Array.isArray(opts.actions) ? opts.actions.slice() : [];
  if (opts.actionLabel && typeof opts.onAction === 'function') list.unshift({ label: opts.actionLabel, onAction: opts.onAction });
  return list.filter(a => a && a.label && typeof a.onAction === 'function').slice(0, 2);
}

export function createToastSystem(doc = document, win = window) {
  const live = new Set(); // toasts with actions that are still showing, with the dialog they were shown in (origin)
  let stack = doc.getElementById('toastStack');
  if (!stack) {
    stack = doc.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'tsx-stack';
    doc.body.appendChild(stack);
  }
  let main = doc.getElementById('toast');
  if (!main) {
    main = doc.createElement('div');
    main.id = 'toast';
    main.className = 'toast';
    main.hidden = true;
  }
  stack.appendChild(main); // newest at the bottom, nearest the thumb
  main.classList.add('tsx');

  // #292: modal dialogs live in the browser's top layer, so no z-index can lift a normal fixed toast
  // above them (and everything outside a modal is inert). The stack is a manual popover that moves into
  // the top open modal dialog: it stays clickable (a descendant of the modal) and showPopover() puts it
  // above the dialog in the top layer. When that dialog closes the stack moves back to <body>.
  const canPopover = typeof stack.showPopover === 'function';
  if (canPopover) stack.setAttribute('popover', 'manual');
  const topModal = () => {
    const open = [...doc.querySelectorAll('dialog[open]')].filter(d => { try { return d.matches(':modal'); } catch { return true; } });
    if (!open.length) return null;
    const active = doc.activeElement?.closest?.('dialog[open]');
    if (active && open.includes(active)) return active;
    const confirmDlg = open.find(d => d.id === 'appConfirmDialog');
    return confirmDlg || open[open.length - 1];
  };
  // #296: inside an open dialog the toast goes to the top of the screen (dialogs keep their main
  // buttons — Confirm, Undo, Save — in the bottom action bar), and only the newest toast is shown.
  function place() {
    const host = topModal() || doc.body;
    // #303: a toast with an action (Undo, Add phone ...) belongs to the screen or dialog it was shown in. It is never
    // carried into a different dialog, where its Undo would act on something other than what the user is deciding.
    if (host !== doc.body) for (const rec of [...live]) if (rec.origin !== host) dismiss(rec);
    if (stack.parentElement !== host) host.appendChild(stack);
    const inDialog = host !== doc.body;
    stack.classList.toggle('tsx-in-dialog', inDialog);
    if (inDialog) stack.querySelectorAll('.tsx-old').forEach(el => el.remove());
    if (!inDialog) stack.style.removeProperty('top');
    if (canPopover) {
      try { if (stack.matches(':popover-open')) stack.hidePopover(); stack.showPopover(); } catch { /* not connected yet */ }
    }
    if (inDialog) avoidDialogControls(host);
  }

  // #296: inside a dialog, slide the toast to the free band where it covers the fewest controls. Main
  // actions (Confirm / Save / Undo / submit / close ×) weigh most, so they are never covered when any
  // other place is free; ties go to the top of the screen.
  function avoidDialogControls(host) {
    const toastEl = stack.querySelector('.tsx:not([hidden])');
    if (!toastEl) return;
    const vh = win.innerHeight || doc.documentElement.clientHeight;
    const sr = stack.getBoundingClientRect();
    const h = Math.max(48, sr.height);
    const margin = 8;
    const controls = [...host.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])')]
      .filter(el => !stack.contains(el) && el.getClientRects().length)
      .map(el => {
        const r = el.getBoundingClientRect();
        const main = el.matches('.primary-button, [type="submit"], .close-button, [data-close-dialog], [id$="ConfirmBtn"], [id$="UndoBtn"], [id$="CloseBtn"], [id$="DoneCloseBtn"], .danger-button');
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: main ? 50 : 1 };
      })
      .filter(r => r.bottom > 0 && r.top < vh && r.right > sr.left && r.left < sr.right);
    let best = null;
    for (let y = margin; y + h <= vh - margin; y += 8) {
      let cost = 0;
      for (const c of controls) {
        const ov = Math.min(y + h, c.bottom) - Math.max(y, c.top);
        if (ov > 0) cost += ov * c.w;
      }
      if (!best || cost < best.cost - 0.5) best = { y, cost };
      if (cost === 0) break;
    }
    if (best) stack.style.top = `${Math.round(best.y)}px`;
  }
  doc.addEventListener('close', e => {
    // #303: when the sheet that showed an action toast closes, that toast (e.g. Quick Collect "Payment recorded · Undo")
    // goes too, so it cannot follow the user to other screens. The sheet's own success screen keeps its Undo button.
    if (e.target?.tagName === 'DIALOG') for (const rec of [...live]) if (rec.origin === e.target) dismiss(rec);
    if (e.target?.tagName === 'DIALOG' && e.target.contains(stack)) win.setTimeout(() => { if (!stack.querySelector('.tsx:not([hidden])')) { doc.body.appendChild(stack); if (canPopover) { try { stack.hidePopover(); } catch {} } } else place(); }, 0);
  }, true);
  // A toast that is already showing when a dialog opens moves above that dialog's backdrop.
  if (typeof win.MutationObserver === 'function') {
    new win.MutationObserver(records => {
      if (!records.some(r => r.target?.tagName === 'DIALOG' && r.target.hasAttribute('open'))) return;
      if (stack.querySelector('.tsx:not([hidden])')) win.setTimeout(place, 0);
    }).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  }
  place();
  let current = null; // { timer, remaining, startedAt, el }

  function stopTimer(rec) {
    if (rec?.timer) { win.clearTimeout(rec.timer); rec.timer = null; }
  }
  function startTimer(rec, ms) {
    stopTimer(rec);
    rec.remaining = ms;
    rec.startedAt = Date.now();
    rec.timer = win.setTimeout(() => dismiss(rec), ms);
  }
  function pause(rec) {
    if (!rec?.timer) return;
    rec.remaining = Math.max(400, rec.remaining - (Date.now() - rec.startedAt));
    stopTimer(rec);
    rec.el.classList.add('is-paused');
  }
  function resume(rec) {
    // Sharafat 92: a persistent toast never had a timer, so resuming it would
    // arm one with an undefined remaining — setTimeout(NaN) dismisses at once.
    if (!rec || rec.persistent || rec.timer || rec.dismissed) return;
    rec.el.classList.remove('is-paused');
    startTimer(rec, rec.remaining);
  }
  function dismiss(rec) {
    if (!rec || rec.dismissed) return;
    rec.dismissed = true;
    live.delete(rec);
    stopTimer(rec);
    if (rec.el === main) {
      if (current === rec) { main.hidden = true; main.replaceChildren(); current = null; }
      else if (!current || current.dismissed) { main.hidden = true; main.replaceChildren(); }
      // else: a newer toast owns #toast now — leave it on screen untouched.
    }
    else rec.el.remove();
  }

  function fill(el, rec, { type, title, message, actions, duration }) {
    const meta = TOAST_TYPES[type] || TOAST_TYPES.info;
    el.dataset.type = type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.classList.remove('is-paused');
    el.replaceChildren();
    const icon = doc.createElement('span');
    icon.className = 'tsx-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = meta.icon;
    const body = doc.createElement('div');
    body.className = 'tsx-body';
    const t = doc.createElement('strong');
    t.className = 'tsx-title';
    t.textContent = title || inferTitle(type, message) || meta.title;
    const text = doc.createElement('span');
    text.className = 'toast-text tsx-message';
    text.textContent = message;
    body.append(t, text);
    el.append(icon, body);
    if (actions.length) {
      const wrap = doc.createElement('div');
      wrap.className = 'tsx-actions';
      actions.forEach((a, i) => {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = i === 0 ? 'toast-action-btn' : 'toast-action-btn tsx-action-secondary';
        btn.textContent = a.label;
        btn.addEventListener('click', e => {
          e.stopPropagation();
          dismiss(rec);
          try { a.onAction(); } catch (err) { console.error('Toast action failed:', err); }
        });
        wrap.appendChild(btn);
      });
      el.appendChild(wrap);
    }
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'tsx-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.textContent = '×';
    close.addEventListener('click', e => { e.stopPropagation(); dismiss(rec); });
    el.appendChild(close);
    const bar = doc.createElement('span');
    bar.className = 'tsx-progress';
    bar.setAttribute('aria-hidden', 'true');
    bar.style.animationDuration = `${duration}ms`;
    el.appendChild(bar);
    el.onclick = () => dismiss(rec); // #220 behaviour: tap the toast to hide it
    // #296: pause on a real pointer movement over the toast (not when it appears under a still cursor).
    el.onmouseenter = null;
    el.onpointermove = () => pause(rec);
    el.onpointerleave = () => resume(rec);
    el.onfocusin = () => pause(rec);
    el.onfocusout = e => { if (!el.contains(e.relatedTarget)) resume(rec); };
  }

  function show(message, opts = {}) {
    if (message && typeof message === 'object' && !Array.isArray(message)) { opts = message; message = opts.message; }
    const raw = String(message ?? '');
    const type = TOAST_TYPES[opts.type] ? opts.type : inferToastType(raw);
    const text = stripLeadingIcon(raw);
    const actions = normalizeActions(opts);
    // Sharafat 98: an error toast with an action stays until dismissed.
    // Resolve that INTO opts.persistent here, so every downstream guard
    // (startTimer, progress-bar hide, stacked-copy inherit, resume())
    // reads the effective flag — Sharafat 92 F3 pins those source shapes.
    opts = { ...opts, persistent: opts.persistent === true || (type === 'error' && actions.length > 0) };
    const asked = Number(opts.duration);
    const duration = Math.max(Number.isFinite(asked) && asked > 0 ? asked : 0, defaultDuration(type, actions.length > 0));

    // Move the toast that is showing now up into the stack, keeping its own countdown.
    if (current && !current.dismissed && !main.hidden && !stack.classList.contains('tsx-in-dialog') && !topModal()) {
      const old = main.cloneNode(true);
      old.removeAttribute('id');
      old.classList.add('tsx-old');
      old.setAttribute('aria-live', 'off');
      const prev = current;
      pause(prev);
      const rec = { el: old, remaining: prev.remaining, dismissed: false, origin: prev.origin, persistent: prev.persistent };
      if (live.delete(prev)) live.add(rec); // the copy keeps the old toast's Undo; main is reused below
      prev.dismissed = true; // the previous record's identity lives on in the stacked copy (rec)
      // Re-wire buttons on the copy (cloneNode drops listeners).
      const oldActions = prev.actions || [];
      old.querySelectorAll('.toast-action-btn').forEach((b, i) => b.addEventListener('click', e => { e.stopPropagation(); dismiss(rec); try { oldActions[i]?.onAction(); } catch (err) { console.error(err); } }));
      old.querySelector('.tsx-close')?.addEventListener('click', e => { e.stopPropagation(); dismiss(rec); });
      old.onclick = () => dismiss(rec);
      old.onpointermove = () => pause(rec);
      old.onpointerleave = () => resume(rec);
      stack.insertBefore(old, main);
      // Sharafat 92 (R3): a persistent copy never had startTimer called, so
      // rec.remaining is undefined and Math.min(undefined, 5000) is NaN —
      // setTimeout(NaN) would dismiss the stacked copy almost at once.
      if (!rec.persistent) startTimer(rec, Math.min(rec.remaining, 5000));
      const olds = stack.querySelectorAll('.tsx-old');
      for (let i = 0; i < olds.length - (MAX_STACK - 1); i++) olds[i].remove();
    }
    if (current && !current.dismissed && current.el === main) {
      // The previous toast was not stacked as a copy above (e.g. it was shown
      // inside a dialog): it is being replaced on #toast itself, so retire its
      // record. Leaving it in `live` would let a later dismiss() of that stale
      // record blank the new toast and kill its Undo action.
      live.delete(current);
      current.dismissed = true;
    }
    stopTimer(current);
    const rec = { el: main, dismissed: false, actions, origin: actions.length ? (topModal() || doc.body) : undefined, persistent: opts.persistent === true };
    if (actions.length) live.add(rec);
    current = rec;
    fill(main, rec, { type, title: opts.title, message: text, actions, duration });
    main.hidden = false;
    place();
    win.requestAnimationFrame?.(() => { if (stack.classList.contains('tsx-in-dialog')) avoidDialogControls(stack.parentElement); });
    // Restart the progress animation — unless the toast is persistent, in which
    // case a countdown bar would be a lie (it never counts down), so hide it.
    const bar = main.querySelector('.tsx-progress');
    if (bar) {
      if (rec.persistent) bar.style.display = 'none';
      else { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; bar.style.animationDuration = `${duration}ms`; }
    }
    // Sharafat 92: persistent means until dismissed — no auto-dismiss timer.
    if (!opts.persistent) startTimer(rec, duration);
    return { dismiss: () => dismiss(rec), element: main, type, duration };
  }

  function clear() {
    stack.querySelectorAll('.tsx-old').forEach(el => el.remove());
    if (current) dismiss(current);
  }
  return { show, clear, stack, place };
}

/* ----------------------------- confirm dialog ----------------------------- */

export function createConfirmDialog(doc = document, win = window) {
  let dlg = doc.getElementById('appConfirmDialog');
  if (!dlg) {
    dlg = doc.createElement('dialog');
    dlg.id = 'appConfirmDialog';
    dlg.className = 'modal app-confirm';
    dlg.setAttribute('data-nested-dialog', ''); // may open over Quick Collect / other sheets (#215 rule)
    dlg.setAttribute('aria-labelledby', 'appConfirmTitle');
    dlg.setAttribute('aria-describedby', 'appConfirmMessage');
    dlg.innerHTML = `
      <div class="app-confirm-head">
        <span class="app-confirm-icon" aria-hidden="true"></span>
        <h2 id="appConfirmTitle" class="app-confirm-title"></h2>
        <button id="appConfirmCloseBtn" class="close-button" type="button" aria-label="Close">${dsIcon('X', 16)}</button>
      </div>
      <p id="appConfirmSubject" class="app-confirm-subject" hidden></p>
      <p id="appConfirmMessage" class="app-confirm-message"></p>
      <label id="appConfirmInputWrap" class="app-confirm-input" hidden><span id="appConfirmInputLabel"></span><input id="appConfirmInput" type="text" autocomplete="off"></label>
      <div class="app-confirm-actions">
        <button id="appConfirmCancelBtn" class="secondary-button app-confirm-btn" type="button">Cancel</button>
        <button id="appConfirmAltBtn" class="secondary-button app-confirm-btn" type="button" hidden></button>
        <button id="appConfirmOkBtn" class="primary-button app-confirm-btn" type="button">OK</button>
      </div>`;
    doc.body.appendChild(dlg);
  }
  const $ = id => doc.getElementById(id);
  let resolver = null;
  const finish = value => {
    const r = resolver;
    resolver = null;
    if (dlg.open) dlg.close();
    if (r) r(value);
  };
  $('appConfirmOkBtn').addEventListener('click', () => finish('confirm'));
  $('appConfirmAltBtn').addEventListener('click', () => finish('alt'));
  $('appConfirmCancelBtn').addEventListener('click', () => finish(false));
  $('appConfirmCloseBtn').addEventListener('click', () => finish(false));
  dlg.addEventListener('close', () => { if (resolver) finish(false); });
  dlg.addEventListener('cancel', e => { e.preventDefault(); finish(false); });

  function confirmDialog(opts = {}) {
    if (typeof opts === 'string') opts = { message: opts };
    if (resolver) finish(false);
    const tone = opts.tone || (opts.danger ? 'danger' : 'default');
    dlg.dataset.tone = tone;
    $('appConfirmTitle').textContent = opts.title || 'Are you sure?';
    dlg.querySelector('.app-confirm-icon').textContent = opts.icon || (tone === 'danger' ? '🗑' : tone === 'warning' ? '⚠' : '?');
    const subject = $('appConfirmSubject');
    subject.textContent = opts.subject || '';
    subject.hidden = !opts.subject;
    $('appConfirmMessage').textContent = opts.message || '';
    const ok = $('appConfirmOkBtn');
    ok.textContent = opts.confirmLabel || 'OK';
    ok.classList.toggle('danger-button', tone === 'danger');
    ok.classList.toggle('warning-button', tone === 'warning');
    $('appConfirmCancelBtn').textContent = opts.cancelLabel || 'Cancel';
    // Optional one-line text field (e.g. "Reason (optional)"); read it from #appConfirmInput after 'confirm'.
    const inputWrap = $('appConfirmInputWrap');
    const input = $('appConfirmInput');
    inputWrap.hidden = !opts.input;
    input.value = '';
    $('appConfirmInputLabel').textContent = opts.input?.label || '';
    input.placeholder = opts.input?.placeholder || '';
    if (opts.input?.maxLength) input.maxLength = opts.input.maxLength; else input.removeAttribute('maxlength');
    const alt = $('appConfirmAltBtn');
    alt.hidden = !opts.altLabel;
    alt.textContent = opts.altLabel || '';
    return new Promise(resolve => {
      resolver = resolve;
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
      win.setTimeout(() => $('appConfirmCancelBtn').focus({ preventScroll: true }), 30); // safe default
    });
  }
  return { confirmDialog, dialog: dlg };
}

/* ------------------------- profile + payment polish ------------------------ */

// Polish #28 Phase C — the second dirty system lived here
// (setupProfileSaveState + its fieldValues baseline snapshot). It is
// retired: Plan 499 is the single dirty source of truth, and app.js
// syncProfileSaveHint drives the Save button and the (now static)
// #profileSaveHint from it. Keeping both meant a per-field save left
// the hint saying dirty while Plan 499 already read clean.

const PAYMENT_MESSAGES = {
  amount: { valueMissing: 'Enter the amount received, e.g. 1500.', rangeUnderflow: 'Amount must be more than 0.', stepMismatch: 'Use at most 2 decimals (paisa).', badInput: 'Enter numbers only, e.g. 1500.' },
  date: { valueMissing: 'Pick the payment date.', rangeOverflow: "Payment date can't be in the future.", badInput: 'Pick a valid date.' },
  method: { valueMissing: 'Choose how it was paid (Cash, JazzCash, Easypaisa…).' },
  discount: { rangeUnderflow: "Discount can't be negative.", badInput: 'Enter numbers only.' }
};
function validityKey(v) {
  return ['valueMissing', 'rangeUnderflow', 'rangeOverflow', 'stepMismatch', 'badInput', 'typeMismatch', 'tooLong'].find(k => v[k]) || null;
}

export function pakistanToday(now = new Date()) {
  return new Date(now.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function setupPaymentFormPolish(doc = document, win = window) {
  const errorFor = (input, create) => {
    const id = `${input.id}-error`;
    let el = doc.getElementById(id);
    if (!el && create) {
      el = doc.createElement('p');
      el.id = id;
      el.className = 'pf-error full';
      el.setAttribute('role', 'alert');
      input.insertAdjacentElement('afterend', el);
    }
    return el;
  };
  const clearError = input => {
    const el = errorFor(input, false);
    if (el) el.remove();
    input.removeAttribute('aria-invalid');
    const described = (input.getAttribute('aria-describedby') || '').split(' ').filter(x => x && x !== `${input.id}-error`).join(' ');
    if (described) input.setAttribute('aria-describedby', described); else input.removeAttribute('aria-describedby');
  };
  // Inline messages instead of the browser bubble.
  doc.addEventListener('invalid', e => {
    const input = e.target;
    const form = input?.closest?.('form.payment-form');
    if (!form || !input.id) return;
    e.preventDefault();
    const key = validityKey(input.validity);
    const msg = PAYMENT_MESSAGES[input.name]?.[key] || input.validationMessage || 'Check this field.';
    const el = errorFor(input, true);
    el.textContent = msg;
    input.setAttribute('aria-invalid', 'true');
    const described = new Set((input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
    described.add(el.id);
    input.setAttribute('aria-describedby', [...described].join(' '));
    // Focus the first invalid field of this submit attempt.
    const first = [...form.elements].find(x => x.willValidate && !x.validity.valid);
    if (first === input) win.setTimeout(() => input.focus({ preventScroll: false }), 0);
  }, true);
  const recheck = e => {
    const input = e.target;
    if (!input?.closest?.('form.payment-form') || input.getAttribute('aria-invalid') !== 'true') return;
    if (input.validity.valid) clearError(input);
  };
  doc.addEventListener('input', recheck, true);
  doc.addEventListener('change', recheck, true);

  // Today's date (Pakistan) in empty payment date fields; the form still needs a submit to save.
  const fillDates = root => {
    root.querySelectorAll?.('form.payment-form[data-kind="payment"] input[name="date"]').forEach(input => {
      if (!input.value && !input.dataset.pfDated) {
        input.dataset.pfDated = '1';
        const today = pakistanToday();
        if (!input.max || today <= input.max) input.value = today;
      }
    });
  };
  fillDates(doc);
  new win.MutationObserver(muts => { for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) fillDates(n); })
    .observe(doc.body, { childList: true, subtree: true });
}


/* ------------------------- customer section (#293) ------------------------- */

/* ------------------------- Plan B: shell empty states ------------------------- */

// Plan B — one designed empty state per primary list, shared by the shell
// instead of each screen inventing its own blank page. The specs are data
// only: the app's own empty messages (e.g. the customer search "no match"
// note, the transactions "no recorded payments match" note) always win —
// shouldShowShellEmptyState() suppresses the shell state whenever the app
// already explains the empty list, so the two messages never double up.
// Transactions already has its own designed empty element in index.html,
// so its spec is the contract for that element, not a second rendering.
export const SHELL_EMPTY_STATES = {
  customerList: { title: 'No customers yet', message: 'Add your first customer to start billing.', actionLabel: '+ Add Customer', actionTarget: '#addCustomerButton' },
  archivedCustomerList: { title: 'No archived customers', message: 'Archived profiles appear here when you archive a customer.', actionLabel: null, actionTarget: null },
  transactionsList: { title: 'No payments yet', message: 'Recorded payments appear here, newest first.', actionLabel: '+ Add Payment', actionTarget: '#quickAddPaymentButton' }
};

export function shellEmptyStateFor(listId) {
  return SHELL_EMPTY_STATES[listId] || null;
}

// Pure Plan B rule: a shell empty state shows only for a visible list
// with no items, and only when the app is not already showing its own
// empty explanation for that list.
export function shouldShowShellEmptyState({ itemCount = 0, listVisible = true, appEmptyNoteVisible = false } = {}) {
  return Boolean(listVisible) && itemCount === 0 && !appEmptyNoteVisible;
}

// Build the designed empty state element with textContent only, so no
// interpolated value can ever become markup. The action, when present,
// clicks the screen's existing button — it adds no new behaviour.
export function createShellEmptyState(doc, spec) {
  const el = doc.createElement('div');
  el.className = 'shell-empty-state';
  el.setAttribute('role', 'status');
  const title = doc.createElement('p');
  title.className = 'shell-empty-title';
  title.textContent = spec.title;
  const message = doc.createElement('p');
  message.className = 'shell-empty-message';
  message.textContent = spec.message;
  el.appendChild(title);
  el.appendChild(message);
  if (spec.actionLabel && spec.actionTarget) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'shell-empty-action primary-button';
    button.textContent = spec.actionLabel;
    button.addEventListener('click', () => { doc.querySelector(spec.actionTarget)?.click(); });
    el.appendChild(button);
  }
  return el;
}

// Keep exactly one shell empty state as a sibling of the list: insert it
// right after the list when it should show, remove it when it should not.
// It lives outside the list element on purpose — renderers that replace a
// list's contents (renderCustomers, renderTransactions) never wipe it,
// and it never deletes or replaces any app content.
export function syncShellEmptyState(doc, listEl, spec, shouldShow) {
  if (!listEl || !listEl.parentNode) return null;
  const container = listEl.parentNode;
  let existing = null;
  for (const child of container.children || []) {
    if (child.classList && child.classList.contains('shell-empty-state')) { existing = child; break; }
  }
  if (!shouldShow) {
    if (existing && typeof existing.remove === 'function') existing.remove();
    return null;
  }
  if (existing) return existing;
  const el = createShellEmptyState(doc, spec);
  if (typeof container.insertBefore === 'function') container.insertBefore(el, listEl.nextSibling || null);
  else container.appendChild(el);
  return el;
}

const DENSITY_KEY = 'shahdara_customer_density';
export function setupCustomerSection(doc = document, win = window) {
  const list = doc.getElementById('customerList');
  const heading = doc.querySelector('#customerPane .pane-heading') || list?.closest('section, aside, div')?.querySelector('.pane-heading');
  if (!list || !heading) return null;
  // Customers reorder (user, 2026-12-06, D4): the Filters & sort jump must
  // land in the toolbar whenever it is found — not only when the bar is
  // created. On re-entry the toggle already exists, so the creation block
  // below is skipped and a jump outside the bar would otherwise never
  // move in (the stacked, misaligned row on the user's phone).
  const jump = doc.querySelector('.sr-filter-jump[data-sr-filters="customers"]');
  let bar = doc.getElementById('customerListToolbar');
  if (jump && bar && jump.parentElement !== bar) bar.appendChild(jump);
  // Polish #26: the header actions are grouped — ADD group (labelled
  // add, Bulk add, help) and the BULK TOOLS disclosure (Wizard + the
  // import tools). Buttons created or moved at runtime must land in
  // their group, not be yanked back into the bare actions container.
  // (The pane's "+" used to be hidden in screen mode because the screen
  // header has its own "+ Add Customer" action; the pane button is now
  // the labelled primary in the ADD group, and the header keeps its own.)
  const actions = heading.querySelector('.pane-heading-actions') || heading;
  actions.classList.add('cust-add-actions');
  const addRow = actions.querySelector('.cust-add-group .cust-action-row');
  const bulkRow = actions.querySelector('.cust-bulk-tools .cust-action-row');
  const bulkAddBtn = doc.getElementById('bulkAddCustomersBtn');
  if (bulkAddBtn && addRow && bulkAddBtn.parentElement !== addRow) {
    const anchor = doc.getElementById('addCustomerButton');
    if (anchor?.parentElement === addRow) anchor.insertAdjacentElement('afterend', bulkAddBtn);
    else addRow.appendChild(bulkAddBtn);
  }
  const wizardBtn = doc.getElementById('openEnrollmentWizardBtn');
  if (wizardBtn && bulkRow && wizardBtn.parentElement !== bulkRow) bulkRow.insertBefore(wizardBtn, bulkRow.firstChild);
  let toggle = doc.getElementById('customerDensityToggle');
  if (!toggle) {
    toggle = doc.createElement('button');
    toggle.id = 'customerDensityToggle';
    toggle.type = 'button';
    toggle.className = 'cust-density-toggle';
    if (!bar) {
      bar = doc.createElement('div');
      bar.id = 'customerListToolbar';
      bar.className = 'cust-list-toolbar';
      // Customers search toolbar (user, 2026-11-21): the VIEW eyebrow is
      // gone — Compact list + Filters & sort share one 2-column row.
      if (jump) { jump.insertAdjacentElement('beforebegin', bar); bar.appendChild(jump); }
      else heading.insertAdjacentElement('afterend', bar);
    }
    bar.appendChild(toggle);
  }
  let density = 'compact';
  try { density = win.localStorage.getItem(DENSITY_KEY) || 'compact'; } catch {}
  const apply = (reRead = false) => {
    if (reRead) { try { density = win.localStorage.getItem(DENSITY_KEY) || density; } catch {} }
    const compact = density !== 'detailed';
    list.classList.toggle('cust-compact', compact);
    doc.getElementById('archivedCustomerList')?.classList.toggle('cust-compact', compact);
    toggle.textContent = compact ? t('cust_density_detailed') : t('cust_density_compact');
    toggle.setAttribute('aria-pressed', String(!compact));
    toggle.title = compact ? t('cust_density_detailed_title') : t('cust_density_compact_title');
  };
  // Re-entry must not stack click handlers (two handlers flip the
  // density twice and the toggle looks dead); bind once and derive
  // the next density from the live class, not a stale closure.
  if (!toggle.dataset?.densityBound) {
    if (toggle.dataset) toggle.dataset.densityBound = '1';
    toggle.addEventListener('click', () => {
      density = list.classList.contains('cust-compact') ? 'detailed' : 'compact';
      try { win.localStorage.setItem(DENSITY_KEY, density); } catch {}
      apply();
    });
  }
  // Urdu auto-translation phase 1: the toggle is created once, so re-apply
  // its label when the language changes (guarded: setup runs once per window,
  // but direct re-entry must not stack listeners).
  try {
    if (toggle.dataset && !toggle.dataset.i18nBound && typeof win.addEventListener === 'function') {
      toggle.dataset.i18nBound = '1';
      win.addEventListener('shahdara:language-change', () => apply(true));
    }
  } catch {}
  // "Service status: Not set" on every card says nothing; hide that chip (the profile still shows/edits it).
  // Phase 1: the chip is translated in Urdu mode, so match both wordings.
  const markUnset = () => {
    // The archived list carries the compact class too, so it gets the
    // same unset-chip hiding and verbatim badge treatment.
    const scopes = [list, doc.getElementById('archivedCustomerList')].filter(Boolean);
    scopes.forEach(scope => scope.querySelectorAll('.customer-manual-state').forEach(el => el.classList.toggle('is-unset', /not set|منتخب نہیں/i.test(el.textContent))));
    // Compact badge shows the card's own label verbatim ("Due · PKR
    // 2,000/mo", Urdu "واجب الادا · …"). The old rewrite prefixed
    // "Bill " and lower-cased the rest, which mangled the amount's
    // currency and mixed English into the Urdu badge; the label the
    // card renders is already the short form, so data-short mirrors
    // it exactly and title keeps the same full text.
    scopes.forEach(scope => scope.querySelectorAll('.customer-billing-badge').forEach(el => {
      const full = el.textContent.trim();
      if (el.dataset.short !== full) { el.dataset.short = full; el.title = full; }
    }));
  };
  // Plan B — designed empty states for the roster lists. The observer
  // re-syncs on every roster render, so the state follows the list instead
  // of going stale; the archived list gets its own observer because the
  // roster render fills it separately from the active list.
  const syncRosterEmptyStates = () => {
    const noSearch = doc.getElementById('noSearchResults');
    const appNoteVisible = Boolean(noSearch && !noSearch.hidden);
    syncShellEmptyState(doc, list, shellEmptyStateFor('customerList'), shouldShowShellEmptyState({
      itemCount: list.querySelectorAll('[data-customer-id]').length,
      listVisible: !list.hidden,
      appEmptyNoteVisible: appNoteVisible
    }));
    const archived = doc.getElementById('archivedCustomerList');
    // Batch19 CUST4: the app owns the archived empty explanation now
    // (#archivedCustomerEmpty, Batch17 — filtered-to-zero vs truly
    // empty, translated). Suppress the shell state while that note
    // shows, exactly like the active list's appNoteVisible above;
    // the old hardcoded false doubled the message in cards mode and
    // claimed "No archived customers" on a filter-zero archive.
    const archivedNote = doc.getElementById('archivedCustomerEmpty');
    if (archived) syncShellEmptyState(doc, archived, shellEmptyStateFor('archivedCustomerList'), shouldShowShellEmptyState({
      itemCount: archived.querySelectorAll('[data-customer-id]').length,
      listVisible: !archived.hidden,
      appEmptyNoteVisible: Boolean(archivedNote && !archivedNote.hidden)
    }));
  };
  const refreshRoster = () => { markUnset(); syncRosterEmptyStates(); };
  if (typeof win.MutationObserver === 'function') {
    // One observer per list: re-entry stacking observers re-runs the
    // same refresh several times per render for no benefit.
    if (!list.dataset?.rosterObserved) {
      if (list.dataset) list.dataset.rosterObserved = '1';
      new win.MutationObserver(refreshRoster).observe(list, { childList: true, subtree: true });
    }
    const archivedEl = doc.getElementById('archivedCustomerList');
    if (archivedEl && !archivedEl.dataset?.rosterObserved) {
      if (archivedEl.dataset) archivedEl.dataset.rosterObserved = '1';
      new win.MutationObserver(refreshRoster).observe(archivedEl, { childList: true, subtree: true });
    }
  }
  refreshRoster();
  apply();
  return { apply };
}

/* --------------------------------- setup ---------------------------------- */

export function setupUiFeedback(doc = document, win = window) {
  if (win.__uiFeedback) return win.__uiFeedback;
  const toasts = createToastSystem(doc, win);
  const confirmer = createConfirmDialog(doc, win);
  win.__toastImpl = (message, opts) => toasts.show(message, opts || {});
  // Keep window.toast (app.js sets it) and add a richer entry point.
  win.notify = {
    show: (message, opts) => toasts.show(message, opts || {}),
    success: (message, opts = {}) => toasts.show(message, { ...opts, type: 'success' }),
    error: (message, opts = {}) => toasts.show(message, { ...opts, type: 'error' }),
    warning: (message, opts = {}) => toasts.show(message, { ...opts, type: 'warning' }),
    info: (message, opts = {}) => toasts.show(message, { ...opts, type: 'info' }),
    clear: () => toasts.clear()
  };
  if (typeof win.toast !== 'function') win.toast = win.__toastImpl;
  win.appConfirm = confirmer.confirmDialog;
  setupPaymentFormPolish(doc, win);
  setupCustomerSection(doc, win);
  win.__uiFeedback = { toasts, confirmDialog: confirmer.confirmDialog };
  return win.__uiFeedback;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setupUiFeedback());
  else setupUiFeedback();
}
