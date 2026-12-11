// Arcade layer: optional chiptune sound effects, local achievements and the Konami code.
import { C, sprite, rand, pick } from './games/kit.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, fallback) {
    try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ }
  },
};

// ---------- Sound: synthesized on the fly, off by default ----------
let soundOn = store.get('arcade.sound', false);
let ac = null;
const SOUNDS = {
  // [frequency Hz, start s, length s, wave, slide-to Hz]
  click: [[660, 0, 0.035]],
  open: [[523, 0, 0.06], [659, 0.06, 0.06], [784, 0.12, 0.09]],
  close: [[784, 0, 0.05], [523, 0.05, 0.08]],
  good: [[988, 0, 0.04], [1319, 0.04, 0.07]],
  step: [[784, 0, 0.06], [988, 0.06, 0.06], [1175, 0.12, 0.1]],
  tick: [[440, 0, 0.04]],
  bad: [[220, 0, 0.16, 'sawtooth', 140]],
  fall: [[620, 0, 0.45, 'triangle', 110]],
  over: [[392, 0, 0.12], [330, 0.12, 0.12], [262, 0.24, 0.22]],
  best: [[523, 0, 0.07], [659, 0.07, 0.07], [784, 0.14, 0.07], [1047, 0.21, 0.22]],
  unlock: [[1047, 0, 0.06], [1319, 0.06, 0.06], [1568, 0.12, 0.16]],
  konami: [[392, 0, 0.08], [523, 0.08, 0.08], [659, 0.16, 0.08], [784, 0.24, 0.08], [659, 0.32, 0.08], [784, 0.4, 0.08], [1047, 0.48, 0.3]],
};

export function play(name) {
  if (!soundOn || !SOUNDS[name]) return;
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const now = ac.currentTime + 0.01;
    for (const [f, at, len, type = 'square', slide] of SOUNDS[name]) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, now + at);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, now + at + len);
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(0.05, now + at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + len);
      o.connect(g).connect(ac.destination);
      o.start(now + at);
      o.stop(now + at + len + 0.02);
    }
  } catch { /* no audio available */ }
}

function syncToggles() {
  document.querySelectorAll('.sound-toggle').forEach((b) => {
    b.setAttribute('aria-pressed', String(soundOn));
    b.querySelector('.sound-label').textContent = soundOn ? 'Sound on' : 'Sound off';
  });
}

// ---------- Toast ----------
const toast = document.getElementById('toast');
let toastTimer = 0;
// The toast is a popover so it shows in the top layer, above an open game window.
const canPop = typeof toast.showPopover === 'function';
export function showToast(msg, ms = 3200) {
  toast.textContent = msg;
  if (canPop) {
    if (toast.matches(':popover-open')) toast.hidePopover(); // re-show so it stacks above the dialog
    toast.showPopover();
  }
  requestAnimationFrame(() => toast.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (canPop) setTimeout(() => { if (!toast.classList.contains('show')) toast.hidePopover(); }, 300);
  }, ms);
}

// ---------- Achievements ----------
const ACHIEVEMENTS = [
  ['play-declutter', 'Play Declutter Dash'],
  ['play-arb', 'Play Spot the Arb'],
  ['play-climb', 'Play Send It'],
  ['best', 'Set a personal best'],
  ['bio', 'Launch BioTycoon'],
  ['tour', 'Visit every section'],
  ['konami', 'Konami'],
];
let unlocked = new Set(store.get('arcade.ach', []));

export function unlock(id) {
  if (unlocked.has(id)) return;
  const a = ACHIEVEMENTS.find(([k]) => k === id);
  if (!a) return;
  unlocked.add(id);
  store.set('arcade.ach', [...unlocked]);
  renderBoard();
  if (id !== 'konami') { // the Konami code has its own fanfare
    play('unlock');
    showToast(`Unlocked: ${a[1]} (${unlocked.size}/${ACHIEVEMENTS.length})`);
  }
}

function renderBoard() {
  const board = document.querySelector('[data-achievements]');
  if (!board) return;
  board.querySelector('.ach-count').textContent = `${unlocked.size}/${ACHIEVEMENTS.length}`;
  const list = board.querySelector('.ach-list');
  list.replaceChildren(...ACHIEVEMENTS.map(([id, label]) => {
    const li = document.createElement('li');
    li.className = unlocked.has(id) ? 'got' : '';
    li.textContent = label;
    const box = document.createElement('span');
    box.className = 'ach-box';
    box.setAttribute('aria-hidden', 'true');
    li.prepend(box);
    return li;
  }));
}

function trackTour() {
  const sections = [...document.querySelectorAll('.world[id]')];
  const seen = new Set();
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) seen.add(e.target.id); });
    if (seen.size === sections.length) { unlock('tour'); io.disconnect(); }
  }, { rootMargin: '-48% 0px -50% 0px' });
  sections.forEach((s) => io.observe(s));
}

// ---------- Konami code ----------
const SEQ = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];
// Arrows or WASD both work. A is both "left" and the final "a", so a key maps to every input it can mean.
const KEYMAP = {
  ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['left'], ArrowRight: ['right'],
  KeyW: ['up'], KeyS: ['down'], KeyA: ['left', 'a'], KeyD: ['right'], KeyB: ['b'],
};
const LETTERS = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', b: 'KeyB' };
const IGNORE = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'AltGraph']);
let pos = 0;

function feed(input) {
  const opts = [].concat(input);
  if (opts.includes(SEQ[pos])) pos++;
  else pos = opts.includes('up') ? (pos >= 2 ? 2 : 1) : 0; // extra Ups still count as a fresh start
  if (pos === SEQ.length) {
    pos = 0;
    celebrate();
  }
}

function celebrate() {
  debug('*** code complete ***');
  play('konami');
  rainPuffs();
  showToast('+30 LIVES. STILL NOT A CHEETO.', 4200);
  unlock('konami');
}

function rainPuffs() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  sprite(c.getContext('2d'),
    ['..oo....', '.oooo.o.', 'oooooooo', '.oyooooo', 'oooooyo.', '.oooooo.', '..oo.oo.', '........'],
    0, 0, { o: C.orange, y: C.gold }, 2);
  const url = c.toDataURL();
  for (let i = 0; i < 28; i++) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.className = reduced ? 'puff puff--still' : 'puff';
    img.style.left = `${rand(0, 96)}vw`;
    if (reduced) img.style.top = `${rand(5, 90)}vh`; // no falling: they just appear and fade
    img.style.animationDuration = reduced ? '2.4s' : `${rand(1.8, 3.4)}s`;
    img.style.animationDelay = `${rand(0, reduced ? 0.4 : 1.2)}s`;
    img.style.setProperty('--spin', `${pick([-1, 1]) * Math.round(rand(180, 720))}deg`);
    img.addEventListener('animationend', () => img.remove());
    // inside an open game window they must live in the dialog to show above its backdrop
    (document.querySelector('dialog[open]') || document.body).append(img);
  }
}

// Diagnostic: open the site with ?keys to see every key the page receives and the code's progress.
const debugBox = new URLSearchParams(location.search).has('keys') ? (() => {
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;margin:0;padding:10px 12px;'
    + 'background:#000;color:#33ff8c;font:12px/1.5 monospace;border:2px solid #33ff8c;max-width:90vw;white-space:pre-wrap';
  box.textContent = 'Key check is on (arcade.js loaded). Press keys...';
  document.body.append(box);
  return box;
})() : null;
const lines = [];
function debug(msg) {
  if (!debugBox) return;
  lines.push(msg);
  debugBox.textContent = [...lines.slice(-8), `progress ${pos}/${SEQ.length}`].join(String.fromCharCode(10));
}

function listenKonami() {
  // Capture phase on window, so page and game handlers can't swallow the keys first.
  // Works with a game open too. If a key's keydown never arrives (some extensions eat it),
  // its keyup still counts.
  const toInput = (e) => KEYMAP[e.code] || KEYMAP[e.key] || KEYMAP[LETTERS[(e.key || '').toLowerCase()]];
  const down = new Set();
  addEventListener('keydown', (e) => {
    if (e.repeat || IGNORE.has(e.key)) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    down.add(e.code || e.key);
    const input = toInput(e);
    if (input) feed(input);
    else pos = 0;
    debug(`down  key=${e.key} code=${e.code}${input ? '' : '  (resets)'}`);
  }, true);
  addEventListener('keyup', (e) => {
    const k = e.code || e.key;
    if (down.delete(k) || IGNORE.has(e.key)) return;
    const input = toInput(e);
    if (input) feed(input);
    debug(`up-only key=${e.key} code=${e.code}`);
  }, true);

  // Touch: swipe the arrows, then tap twice for B A.
  let sx = 0;
  let sy = 0;
  let st = 0;
  addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = performance.now();
  }, { passive: true });
  addEventListener('touchend', (e) => {
    if (e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 12 && performance.now() - st < 350) {
      // taps only count once the arrows are done, so normal tapping never resets anything
      if (pos >= 8) feed(pos === 8 ? 'b' : 'a');
      return;
    }
    if (dist < 40) return;
    // a finger swipe moves the page the other way, so "swipe up" means the finger moves up
    feed(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'up' : 'down'));
  }, { passive: true });
}

// ---------- Start ----------
export function startArcade() {
  syncToggles();
  document.querySelectorAll('.sound-toggle').forEach((b) => b.addEventListener('click', () => {
    soundOn = !soundOn;
    store.set('arcade.sound', soundOn);
    syncToggles();
    play('click');
  }));

  addEventListener('arcade:sfx', (e) => {
    play(e.detail);
    if (e.detail === 'best') unlock('best');
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a, button');
    if (!a || a.classList.contains('sound-toggle')) return;
    if (a.matches('a[href*="/biotycoon/"]')) unlock('bio');
    if (a.matches('.btn, .next, .hero-index a, .hud a')) play('click');
  });

  renderBoard();
  trackTour();
  listenKonami();
}
