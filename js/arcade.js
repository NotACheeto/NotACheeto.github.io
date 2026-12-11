// Arcade layer: optional chiptune sound effects, local achievements and the Konami code.
import { sprite, rand, pick, PUFF, PUFF_COLORS, puffURL } from './games/kit.js';
import { tune } from './fx.js';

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
  warp: [[110, 0, 1.4, 'sawtooth', 1760], [220, 0.05, 1.3, 'square', 1320], [523, 1.45, 0.08], [659, 1.53, 0.08], [784, 1.61, 0.08], [1047, 1.69, 0.08], [1319, 1.77, 0.3]],
  konami: [[392, 0, 0.08], [523, 0.08, 0.08], [659, 0.16, 0.08], [784, 0.24, 0.08], [659, 0.32, 0.08], [784, 0.4, 0.08], [1047, 0.48, 0.3]],
};

export function play(name, force = false) {
  if ((!soundOn && !force) || !SOUNDS[name]) return;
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
      g.gain.exponentialRampToValueAtTime(type === 'sawtooth' ? 0.025 : 0.05, now + at + 0.008);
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
  // hidden until found
  ['moon', 'Moonstruck', true],
  ['cheeto', 'Snack mode', true],
  ['logo', 'Not a Cheeto', true],
  ['codebreaker', 'Codebreaker', true],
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
    const [, , hidden] = ACHIEVEMENTS.find(([k]) => k === id);
    li.className = unlocked.has(id) ? 'got' : hidden ? 'secret' : '';
    li.textContent = hidden && !unlocked.has(id) ? 'Secret' : label;
    const box = document.createElement('span');
    box.className = 'ach-box';
    box.setAttribute('aria-hidden', 'true');
    li.prepend(box);
    return li;
  }));
  renderScores();
}

function trackTour() {
  const sections = [...document.querySelectorAll('.world[id]:not(.warp)')];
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

let warping = false;
function celebrate() {
  debug('*** code complete ***');
  if (warping) return;
  unlock('konami');
  warpTo();
}

// ---------- The warp: shake, hyperspace, dissolve into the secret level ----------

// Revealed for this page view only: a reload locks it again, so the code is needed every time.
function revealWarpZone() {
  const zone = document.getElementById('warp');
  if (!zone) return null;
  document.querySelectorAll('.warp').forEach((z) => { z.hidden = false; });
  document.querySelectorAll('.nav-warp').forEach((a) => { a.hidden = false; });
  renderScores();
  return zone;
}

function warpTo() {
  warping = true;
  const dialog = document.querySelector('dialog[open]');
  if (dialog) dialog.close();
  play('warp', true); // the warp always plays its sound once: it's the payoff

  const fx = document.createElement('div');
  fx.className = 'warp-fx';
  fx.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  const label = document.createElement('div');
  label.className = 'warp-label';
  label.innerHTML = '<b>Warp zone</b><span>World 00 unlocked</span>';
  fx.append(canvas, label);
  document.body.append(fx);
  if (!reduced) document.body.classList.add('quake');

  const S = 4; // chunky pixels
  const w = Math.ceil(innerWidth / S);
  const h = Math.ceil(innerHeight / S);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const cx = w / 2;
  const cy = h / 2;
  const stars = Array.from({ length: 260 }, () => ({ a: rand(0, Math.PI * 2), d: rand(2, Math.max(w, h)), s: rand(0.6, 1.6),
    c: pick(['#ff8a1f', '#ffd34d', '#fff1dc', '#ff8a1f', '#ff5a1f']) }));
  const puff = document.createElement('canvas');
  puff.width = 14;
  puff.height = 10;
  sprite(puff.getContext('2d'), PUFF, 0, 0, PUFF_COLORS, 1);
  const cells = Array.from({ length: Math.ceil(w / 6) * Math.ceil(h / 6) }, () => Math.random());

  const T_IN = reduced ? 0 : 2000;   // hyperspace length
  const T_OUT = reduced ? 900 : 700; // dissolve length
  const HOLD = reduced ? 1100 : 0;
  const t0 = performance.now();
  let revealed = false;
  const tick = (now) => {
    const t = now - t0;
    ctx.fillStyle = '#140900';
    ctx.fillRect(0, 0, w, h);
    if (!reduced) {
      const speed = Math.min(1, t / T_IN) ** 2.2;
      for (const st of stars) {
        st.d += (0.4 + speed * 9) * st.s;
        if (st.d > Math.max(w, h)) st.d = rand(1, 10);
        const len = 1 + speed * 26 * st.s;
        const x1 = cx + Math.cos(st.a) * st.d;
        const y1 = cy + Math.sin(st.a) * st.d;
        // a streak of solid pixels pointing back at the centre
        ctx.fillStyle = st.c;
        const dx = Math.cos(st.a);
        const dy = Math.sin(st.a);
        const size = st.s > 1.2 ? 2 : 1;
        for (let k = 0; k < len; k += 1) ctx.fillRect(Math.round(x1 - dx * k), Math.round(y1 - dy * k), size, size);
      }
      // the puff spins up and grows in the middle
      const k = 2 + Math.min(1, t / T_IN) * 6;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t / 160);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(puff, -7 * k, -5 * k, 14 * k, 10 * k);
      ctx.restore();
    }
    const outStart = T_IN + HOLD;
    if (t >= outStart - 120 && !revealed) {
      revealed = true;
      const zone = revealWarpZone();
      if (zone) zone.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
    if (t >= outStart) {
      // pixel dissolve: blocks blink out in random order
      const p = (t - outStart) / T_OUT;
      label.classList.add('out');
      const cols = Math.ceil(w / 6);
      ctx.globalCompositeOperation = 'destination-out';
      cells.forEach((r, i) => { if (r < p) ctx.fillRect((i % cols) * 6, Math.floor(i / cols) * 6, 6, 6); });
      ctx.globalCompositeOperation = 'source-over';
      if (p >= 1) {
        fx.remove();
        document.body.classList.remove('quake');
        warping = false;
        rainPuffs();
        showToast('+30 LIVES. STILL NOT A CHEETO.', 4200);
        return;
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------- Warp zone contents: high scores and a sound test ----------
function renderScores() {
  const rows = document.querySelectorAll('[data-score]');
  rows.forEach((el) => {
    const n = store.get(`arcade.best.${el.dataset.score}`, 0) || 0;
    el.textContent = n <= 0 ? 'no run yet'
      : 'money' in el.dataset ? `$${(n / 100).toFixed(2)}` : `${n}${el.dataset.unit || ''}`;
    el.classList.toggle('none', n <= 0);
  });
  const count = document.querySelector('[data-ach-count]');
  if (count) count.textContent = `${unlocked.size}/${ACHIEVEMENTS.length}`;
}

function soundTest() {
  const list = document.querySelector('.sound-test-list');
  if (!list) return;
  const screen = document.querySelector('.sound-test-screen');
  Object.keys(SOUNDS).forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span>${name}`;
    b.addEventListener('click', () => {
      play(name, true);
      screen.textContent = `SOUND ${String(i + 1).padStart(2, '0')}  ${name.toUpperCase()}`;
    });
    list.append(b);
  });
}

function rainPuffs() {
  const url = puffURL(2);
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

// ---------- Level select: a marker hops to whichever stage you point at ----------
function levelSelect() {
  const map = document.querySelector('.level-map');
  if (!map) return;
  const marker = map.querySelector('.level-marker');
  marker.style.backgroundImage = `url(${puffURL(2)})`;
  const move = (node) => {
    marker.style.left = node.style.left;
    marker.style.top = node.style.top;
  };
  map.querySelectorAll('.level-node').forEach((node) => {
    node.addEventListener('pointerenter', () => move(node));
    node.addEventListener('focus', () => move(node));
  });
}

// ---------- Cipher room: answers are checked by hash, so they never appear in the code ----------
const PUZZLES = [
  ['On the map', '6ff88e76afd56f27e91f4ce3a4edfc20f14e1324bb0aaa3de7b7ce1e2b7cc6dd'],
  ['In the night sky', 'b2d2baeb00ec20a6ae86ed5a8b71bfc2ae850fde33386a627254befaa8622516'],
  ['In the page source', 'd4119d47b1621b51308283a7704fe5d2e2c466f40bbf49fbc4e3613622ddaed0'],
  ['In the console', 'aae1512977c15a711736820212d4a3f47e19e95764f6d78ad429e788f92e7bb7'],
  ['On the ticker tape', 'f4d05d7b167ff6890361f57f4543e22d3074f36fe1c33a857672b7b6a9b408fb'],
];

async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cipherRoom() {
  const form = document.querySelector('.cipher-form');
  if (!form) return;
  const input = form.querySelector('input');
  const result = form.querySelector('.cipher-result');
  const list = document.querySelector('.cipher-list');
  const count = document.querySelector('.cipher-count');
  let solved = store.get('arcade.puzzles', {});
  const render = () => {
    list.replaceChildren(...PUZZLES.map(([where], i) => {
      const li = document.createElement('li');
      const ans = solved[i];
      li.className = ans ? 'got' : '';
      li.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><em></em><b></b>`;
      li.querySelector('em').textContent = where;
      li.querySelector('b').textContent = ans || '?????';
      return li;
    }));
    count.textContent = `${Object.keys(solved).length}/${PUZZLES.length}`;
  };
  render();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const guess = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!guess) return;
    if (!crypto?.subtle) { result.textContent = 'This browser can\'t check answers here.'; return; }
    const h = await sha256(`notacheeto:${guess}`);
    const i = PUZZLES.findIndex(([, hash]) => hash === h);
    form.classList.remove('wrong', 'right');
    void form.offsetWidth; // restart the animation
    if (i < 0) {
      result.textContent = 'Not an answer. Keep looking.';
      form.classList.add('wrong');
      play('bad');
      return;
    }
    if (solved[i]) {
      result.textContent = `Already cracked: ${PUZZLES[i][0].toLowerCase()}.`;
      return;
    }
    solved[i] = guess;
    store.set('arcade.puzzles', solved);
    render();
    input.value = '';
    form.classList.add('right');
    const n = Object.keys(solved).length;
    result.textContent = `Cracked ${n}/${PUZZLES.length}: ${PUZZLES[i][0].toLowerCase()}.`;
    play('best', true);
    if (n === PUZZLES.length) unlock('codebreaker');
  });
}

// ---------- Dev room: live knobs and theme swatches ----------
function devRoom() {
  document.querySelectorAll('[data-tune]').forEach((input) => {
    const out = input.parentElement.querySelector('output');
    const set = () => {
      tune[input.dataset.tune] = Number(input.value);
      if (out) out.textContent = `${Number(input.value).toFixed(1)}x`;
    };
    input.addEventListener('input', set);
    set();
  });
  document.querySelectorAll('[data-preview-theme]').forEach((b) => {
    b.addEventListener('click', () => {
      document.body.dataset.theme = b.dataset.previewTheme; // scrolling switches it back
      play('click');
    });
  });
}

// ---------- Small secrets: each one is a hidden achievement ----------
function smallSecrets() {
  addEventListener('arcade:secret', (e) => {
    const id = e.detail;
    if (unlocked.has(id)) return;
    unlock(id);
  });

  // Type "cheeto" anywhere: snack mode, a trail of puffs follows the cursor for this visit.
  let typed = '';
  addEventListener('keydown', (e) => {
    if (e.key.length !== 1 || e.target.closest?.('input, textarea')) return;
    typed = (typed + e.key.toLowerCase()).slice(-6);
    if (typed === 'cheeto') {
      typed = '';
      startSnackMode();
      dispatchEvent(new CustomEvent('arcade:secret', { detail: 'cheeto' }));
    }
  });

  // Click the BM logo seven times in a row.
  const mark = document.querySelector('.mark');
  let clicks = 0;
  let clickTimer = 0;
  mark?.addEventListener('click', () => {
    clicks++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clicks = 0; }, 1500);
    if (clicks < 7) return;
    clicks = 0;
    mark.classList.add('mark--nac');
    mark.textContent = 'NOT A CHEETO';
    play('unlock', true);
    setTimeout(() => { mark.classList.remove('mark--nac'); mark.textContent = 'BM'; }, 3500);
    dispatchEvent(new CustomEvent('arcade:secret', { detail: 'logo' }));
  });
}

let snack = false;
function startSnackMode() {
  if (snack) return;
  snack = true;
  showToast('SNACK MODE ON. (FOR THIS VISIT.)');
  play('konami', true);
  if (reduced) return;
  const url = puffURL(2);
  let last = 0;
  addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.className = 'snack';
    img.style.left = `${e.clientX - 8}px`;
    img.style.top = `${e.clientY - 8}px`;
    img.style.setProperty('--spin', `${pick([-1, 1]) * Math.round(rand(90, 360))}deg`);
    img.addEventListener('animationend', () => img.remove());
    (document.querySelector('dialog[open]') || document.body).append(img);
  }, { passive: true });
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
  soundTest();
  levelSelect();
  document.documentElement.style.setProperty('--puff', `url(${puffURL(2)})`);
  cipherRoom();
  devRoom();
  smallSecrets();
  document.getElementById('game')?.addEventListener('close', renderScores);
  trackTour();
  listenKonami();
}
