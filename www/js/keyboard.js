// Vedverse — built-in keyboard. Replaces the phone's keyboard inside the app (amounts and/or text), in 12 styles,
// with calculator keys for amounts, key previews, sound and haptics — every part can be switched off in Settings.
import { store } from './store.js';

export const KB_STYLES = {
  glass: 'Glass', cosmic: 'Cosmic', amoled: 'AMOLED', minimal: 'Minimal', neon: 'Neon', mech: 'Mechanical',
  bubble: 'Bubble', retro: 'Retro LCD', paper: 'Paper', gold: 'Black Gold', aurora: 'Aurora', ocean: 'Ocean',
};
const ROWS = {
  abc: [['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'], ['shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'back'], ['sym', ',', 'space', '.', 'enter']],
  sym: [['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'], ['@', '#', '₹', '_', '&', '-', '+', '(', ')', '/'], ['more', '*', '"', "'", ':', ';', '!', '?', 'back'], ['abc', ',', 'space', '.', 'enter']],
  more: [['~', '`', '|', '•', '√', 'π', '÷', '×', '¶', '∆'], ['£', '€', '$', '¥', '^', '°', '=', '{', '}', '\\'], ['sym', '%', '©', '®', '™', '✓', '[', ']', 'back'], ['abc', '<', 'space', '>', 'enter']],
};
const NUM = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', 'back']];
const OPS = ['+', '−', '×', '÷', '='];
const LABEL = { shift: '⇧', back: '⌫', sym: '?123', abc: 'ABC', more: '=\\<', space: '', enter: '↵', sys: '🌐' };

let el = null, kb = null, page = 'abc', shift = 0, ctx = {}, rep = null;
const S = () => store.s;
const on = () => S().kbOn !== false;

function kind(t) {
  if (!t || t.dataset.syskb !== undefined || t.readOnly || t.disabled) return null;
  if (t.tagName !== 'INPUT') return null;                         // textareas (code editor) keep the phone keyboard
  const type = (t.getAttribute('type') || 'text').toLowerCase();
  if (!['text', 'search', 'number', 'tel', 'email', 'url', ''].includes(type)) return null;
  const im = (t.dataset.im !== undefined ? t.dataset.im : t.getAttribute('inputmode')) || '';
  const numeric = type === 'number' || type === 'tel' || /decimal|numeric|tel/.test(im);
  if (numeric) return S().kbNum !== false ? 'num' : null;
  return S().kbText !== false ? 'text' : null;
}

/* ------------------------------------------------------------------ editing the focused field */
const fire = () => el.dispatchEvent(new Event('input', { bubbles: true }));
function insert(txt) {
  if (!el) return;
  if (el.type === 'number' || el.selectionStart == null) el.value = (el.value || '') + txt;
  else { const a = el.selectionStart, b = el.selectionEnd; el.setRangeText(txt, a, b, 'end'); }
  if (el.maxLength > 0 && el.value.length > el.maxLength) el.value = el.value.slice(0, el.maxLength);
  fire();
}
function back() {
  if (!el || !el.value) return;
  if (el.type === 'number' || el.selectionStart == null) el.value = el.value.slice(0, -1);
  else {
    let a = el.selectionStart, b = el.selectionEnd;
    if (a === b) { if (!a) return; const ch = [...el.value.slice(0, a)].pop(); a -= ch.length; }   // whole emoji/₹ at once
    el.setRangeText('', a, b, 'end');
  }
  fire();
}
function calc() {
  // 120+45×2 → 210 (left to right is surprising, so × and ÷ first)
  const src = String(el.value).replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/[^\d.+\-*/]/g, '');
  const parts = src.match(/(\d*\.?\d+|[+\-*/])/g); if (!parts) return;
  const st = []; let op = '+';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]; if ('+-*/'.includes(p)) { op = p; continue; }
    const n = +p;
    if (op === '+') st.push(n); else if (op === '-') st.push(-n);
    else if (op === '*') st.push((st.pop() || 0) * n); else if (op === '/') st.push(n ? (st.pop() || 0) / n : 0);
  }
  const v = Math.round(st.reduce((a, b) => a + b, 0) * 100) / 100;
  el.value = String(Math.max(0, v)); fire();
}
function enter() {
  if (!el) return;
  const t = el;
  if (kb.dataset.mode === 'num' && /\d\s*[+\-−×÷*/]\s*\d/.test(t.value)) calc();   // “120+45” → 165 before saving
  t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
  t.dispatchEvent(new Event('change', { bubbles: true }));
  if (document.activeElement === t) t.blur();
}

/* ------------------------------------------------------------------ drawing */
function keyHTML(k) {
  const w = k === 'space' ? 'w5' : ['shift', 'back', 'enter', 'sym', 'abc', 'more'].includes(k) ? 'w15' : '';
  const fn = LABEL[k] !== undefined && k !== 'space' ? 'fn' : '';
  let txt = LABEL[k] !== undefined ? LABEL[k] : k;
  if (k.length === 1 && /[a-z]/.test(k) && shift) txt = k.toUpperCase();
  if (k === 'shift') txt = shift === 2 ? '⇪' : '⇧';
  if (k === 'enter') return `<button class="vk fn acc ${w}" data-k="enter">↵</button>`;
  return `<button class="vk ${fn} ${w} ${k === 'shift' && shift ? 'lit' : ''}" data-k="${k === '"' ? '&quot;' : k}" data-c="${txt === '"' ? '&quot;' : txt}">${txt === '"' ? '&quot;' : txt}</button>`;
}
function draw() {
  if (!kb) return;
  const mode = kb.dataset.mode;
  const s = S();
  const wasIn = kb.classList.contains('in');
  kb.className = `vkb kb-s-${s.kbStyle || 'glass'} kb-h-${s.kbHeight || 'normal'} ${s.kbPopup === false ? 'no-pop' : ''} ${wasIn ? 'in' : ''}`;
  const rows = mode === 'num'
    ? NUM.map(r => r.map(keyHTML).join('')).map(r => `<div class="vk-row num">${r}</div>`).join('')
    : ROWS[page].map(r => `<div class="vk-row">${r.map(keyHTML).join('')}</div>`).join('');
  const ops = mode === 'num' && s.kbCalc !== false && el && el.type !== 'number' ? `<div class="vk-ops">${OPS.map(o => `<button class="vk fn ${o === '=' ? 'acc' : ''}" data-k="${o === '=' ? 'calc' : o}">${o}</button>`).join('')}</div>` : '';
  kb.innerHTML = `<div class="vk-bar"><span class="vk-title">${mode === 'num' ? '₹ Amount' : 'Vedverse keyboard'}</span><button class="vk-x" data-k="sys" aria-label="Phone keyboard">🌐</button><button class="vk-x" data-k="hide" aria-label="Hide">⌄</button></div>
    <div class="vk-body ${ops ? 'has-ops' : ''}">${ops}<div class="vk-keys">${rows}${mode === 'num' ? `<div class="vk-row num"><button class="vk fn acc w-full" data-k="enter">Done</button></div>` : ''}</div></div>`;
}

/* ------------------------------------------------------------------ show / hide */
function show(target, mode) {
  if (el && el !== target) restore(el);
  el = target;
  if (el.dataset.im === undefined) el.dataset.im = el.getAttribute('inputmode') || '';
  el.setAttribute('inputmode', 'none');                           // keeps the phone keyboard away, caret stays
  kb.dataset.mode = mode;
  if (mode === 'text') { page = 'abc'; shift = el.value ? 0 : (el.type === 'text' && !/@|search/i.test(el.placeholder || '') ? 1 : 0); }
  draw();
  kb.hidden = false;
  requestAnimationFrame(() => {
    kb.classList.add('in');
    const h = kb.offsetHeight;
    document.documentElement.style.setProperty('--kb-h', h + 'px');
    document.documentElement.classList.add('kb-open');
    const r = el.getBoundingClientRect();
    if (r.bottom > innerHeight - h - 12) el.scrollIntoView({ block: 'center', behavior: S().miScroll === false ? 'auto' : 'smooth' });
  });
}
function restore(t) {
  if (!t || t.dataset.im === undefined) return;
  if (t.dataset.im) t.setAttribute('inputmode', t.dataset.im); else t.removeAttribute('inputmode');
  delete t.dataset.im;
}
function hide() {
  if (!kb || kb.hidden) return;
  restore(el); el = null;
  kb.classList.remove('in');
  document.documentElement.classList.remove('kb-open');
  setTimeout(() => { if (!el) kb.hidden = true; }, 180);
}
function useSystem() {
  // this field only: hand it to the phone's keyboard
  const t = el; if (!t) return;
  t.dataset.syskb = ''; hide();
  t.blur(); setTimeout(() => t.focus(), 60);
  t.addEventListener('blur', () => { delete t.dataset.syskb; }, { once: true });
}

/* ------------------------------------------------------------------ keys */
function press(k, btn) {
  if (S().kbSound !== false && ctx.sfx) { try { ctx.sfx.tick(); } catch (e) {} }
  if (S().kbHaptic !== false && ctx.haptic) ctx.haptic('tick');
  if (btn && S().kbPopup !== false) { btn.classList.add('pop'); setTimeout(() => btn.classList.remove('pop'), 140); }
  switch (k) {
    case 'hide': return el && el.blur();
    case 'sys': return useSystem();
    case 'back': return back();
    case 'enter': return enter();
    case 'calc': return calc();
    case 'space': insert(' '); break;
    case 'shift': shift = shift === 0 ? 1 : shift === 1 ? (Date.now() - (press._s || 0) < 400 ? 2 : 0) : 0; press._s = Date.now(); return draw();
    case 'sym': page = 'sym'; return draw();
    case 'more': page = 'more'; return draw();
    case 'abc': page = 'abc'; return draw();
    case '−': insert('-'); break;
    default: insert(shift && /^[a-z]$/.test(k) ? k.toUpperCase() : k);
      if (shift === 1) { shift = 0; draw(); }
  }
  if (k === '.' && kb.dataset.mode === 'text' && S().kbAutoCap !== false) { /* next word after ". " gets a capital */ }
}

export function initKeyboard(c) {
  ctx = c || {};
  kb = document.createElement('div'); kb.id = 'vkb'; kb.hidden = true; kb.setAttribute('role', 'group'); kb.setAttribute('aria-label', 'Keyboard');
  document.body.appendChild(kb);
  // keep focus in the field while keys are pressed
  kb.addEventListener('pointerdown', e => {
    e.preventDefault();
    const b = e.target.closest('[data-k]'); if (!b) return;
    press(b.dataset.k, b);
    if (b.dataset.k === 'back') { clearTimeout(rep); rep = setTimeout(function again() { back(); rep = setTimeout(again, 55); }, 420); }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => kb.addEventListener(ev, () => clearTimeout(rep)));
  kb.addEventListener('mousedown', e => e.preventDefault());
  document.addEventListener('focusin', e => {
    if (!on()) return;
    const m = kind(e.target);
    if (m) show(e.target, m); else if (el && e.target !== el) hide();
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (el && document.activeElement !== el) hide(); }, 0));
}
export function refreshKeyboard() { if (!on()) hide(); else draw(); }
export function kbPreviewHTML(style) {
  return `<div class="vkb mini kb-s-${style}"><div class="vk-row"><i class="vk">Q</i><i class="vk">W</i><i class="vk">E</i></div><div class="vk-row"><i class="vk fn">⇧</i><i class="vk">A</i><i class="vk fn acc">↵</i></div></div>`;
}
