import { C, sprite, rand, pick, clamp } from './games/kit.js';
import { startAttract } from './attract.js';

document.documentElement.classList.add('js');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Games ----------
const GAMES = {
  declutter: () => import('./games/declutter.js'),
  cell: () => import('./games/cell.js'),
  arb: () => import('./games/arb.js'),
  climb: () => import('./games/climb.js'),
};
const fontReady = document.fonts ? document.fonts.load('8px "Press Start 2P"').catch(() => {}) : Promise.resolve();

const dialog = document.getElementById('game');
const stage = document.getElementById('game-stage');
const titleEl = document.getElementById('game-title');
const controlsEl = document.getElementById('game-controls');
let stopGame = null;
let openToken = 0;
let opener = null;

async function openGame(id, title, button) {
  const load = GAMES[id];
  if (!load) return;
  teardown(); // in case a previous game's close event hasn't run yet
  const token = ++openToken;
  opener = button;
  titleEl.textContent = title;
  controlsEl.textContent = 'Loading...';
  stage.replaceChildren();

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', `${title}. Click or tap the game to play.`);
  stage.append(canvas);

  dialog.showModal();
  document.body.classList.add('locked');
  canvas.focus();

  try {
    const [mod] = await Promise.all([load(), fontReady]);
    if (token !== openToken || !dialog.open) return; // closed or reopened while loading
    controlsEl.textContent = mod.default.controls;
    stopGame = mod.default.start(canvas);
  } catch (err) {
    console.error(err);
    controlsEl.textContent = 'This game failed to load. Try refreshing the page.';
  }
}

function teardown() {
  if (stopGame) stopGame();
  stopGame = null;
  stage.replaceChildren();
}

function onClose() {
  // The close event is queued, so a new game may already be open by the time it runs.
  if (dialog.open) return;
  openToken++;
  teardown();
  document.body.classList.remove('locked');
  showBests();
  opener?.focus();
}

dialog.addEventListener('close', onClose);
dialog.querySelector('.game-close').addEventListener('click', () => dialog.close());
// A click on the dimmed backdrop closes the game, but only when the press also started there
// (so a drag out of the canvas or a double-clicked Play button doesn't close it).
const onBackdrop = (e) => {
  if (e.target !== dialog) return false;
  const r = dialog.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};
let pressedBackdrop = false;
dialog.addEventListener('pointerdown', (e) => { pressedBackdrop = onBackdrop(e); });
dialog.addEventListener('click', (e) => {
  if (pressedBackdrop && onBackdrop(e)) dialog.close();
  pressedBackdrop = false;
});

document.querySelectorAll('[data-game]').forEach((btn) => {
  btn.addEventListener('click', () => openGame(btn.dataset.game, btn.dataset.title, btn));
});

// ---------- Best scores under each Play button ----------
function showBests() {
  document.querySelectorAll('[data-best]').forEach((el) => {
    let n = 0;
    try {
      n = Number(localStorage.getItem(`arcade.best.${el.dataset.best}`)) || 0;
    } catch {
      /* storage blocked */
    }
    if (n <= 0) {
      el.textContent = '';
      return;
    }
    const shown = 'money' in el.dataset ? `$${(n / 100).toFixed(2)}` : `${n}${el.dataset.unit || ''}`;
    el.textContent = `YOUR BEST: ${shown}`;
  });
}
showBests();

// ---------- Top bar + active section ----------
const topbar = document.querySelector('.topbar');
const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 40);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

const navLinks = [...document.querySelectorAll('.topbar nav a')];
const sectionIO = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      // the hero has no id, so nothing is highlighted while it's in view
      navLinks.forEach((a) => a.classList.toggle('active', !!e.target.id && a.getAttribute('href') === `#${e.target.id}`));
    });
  },
  { rootMargin: '-45% 0px -50% 0px' },
);
[document.querySelector('.hero'), ...['projects', 'about', 'contact'].map((id) => document.getElementById(id))].forEach((el) => sectionIO.observe(el));

// ---------- Reveal on scroll ----------
const revealIO = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        revealIO.unobserve(e.target);
      }
    });
  },
  { threshold: 0.12 },
);
document.querySelectorAll('.reveal').forEach((el) => revealIO.observe(el));

// ---------- Pixel icons (8x8 drawn at 2x) ----------
const ICONS = {
  coin: {
    rows: ['..oooo..', '.oyyyyo.', 'oywyoyyo', 'oywyoyyo', 'oyyyoyyo', 'oyyyoyyo', '.oyyyyo.', '..oooo..'],
    c: { o: '#b8922a', y: C.gold, w: C.white },
  },
  chart: {
    rows: ['........', '.....ggg', '......gg', '.....g.g', '..g.g...', '.g.g....', 'g.......', 'dddddddd'],
    c: { g: C.green, d: C.dim },
  },
  house: {
    rows: ['...rr...', '..rrrr..', '.rrrrrr.', 'rrrrrrrr', '.tttttt.', '.tbbtdt.', '.tbbtdt.', '.ttttdt.'],
    c: { r: C.red, t: C.tan, b: C.blue, d: C.brown },
  },
  hold: {
    rows: ['..pppp..', '.pppppp.', 'pppppppp', 'pppddppp', 'pppddppp', 'pppppppp', '.pppppp.', '..pppp..'],
    c: { p: C.purple, d: C.ink },
  },
  mountain: {
    rows: ['........', '...w....', '..ww....', '..sss.w.', '.ssssssw', '.sssssss', 'ssssssss', 'gggggggg'],
    c: { w: C.white, s: C.grey, g: C.green },
  },
};
document.querySelectorAll('canvas[data-icon]').forEach((cv) => {
  const icon = ICONS[cv.dataset.icon];
  if (!icon) return;
  sprite(cv.getContext('2d'), icon.rows, 0, 0, icon.c, 2);
});

// ---------- Hero sky: stars, moon and parallax mountains ----------
function heroSky(canvas) {
  const ctx = canvas.getContext('2d');
  const SCALE = 4;
  // 12 stepped sky bands from ink (top) to a dusky blue near the horizon
  const BANDS = Array.from({ length: 12 }, (_, i) => {
    const k = i / 11;
    const ch = (a, b) => Math.round(a + (b - a) * k);
    return `rgb(${ch(11, 30)}, ${ch(11, 30)}, ${ch(26, 72)})`;
  });
  let w = 0;
  let h = 0;
  let stars = [];
  let ridges = [];
  let shoot = null;
  let nextShoot = 3;
  let px = 0;
  let tx = 0;
  let visible = true;

  function ridge(base, amp, depth, color, snow) {
    const pts = [];
    let y = base;
    let v = 0;
    for (let x = 0; x < w + 60; x++) {
      v = clamp(v + rand(-0.7, 0.7), -1.4, 1.4);
      y = clamp(y + v, base - amp, base + amp * 0.35);
      if (y === base - amp || y === base + amp * 0.35) v *= -0.5;
      pts.push(Math.round(y));
    }
    return { pts, depth, color, snow, peak: base - amp };
  }

  function build() {
    w = Math.max(1, Math.ceil(canvas.clientWidth / SCALE));
    h = Math.max(1, Math.ceil(canvas.clientHeight / SCALE));
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;
    stars = Array.from({ length: Math.round((w * h) / 150) }, () => ({
      x: Math.floor(rand(0, w)),
      y: Math.floor(rand(0, h * 0.72)),
      p: rand(0, Math.PI * 2),
      sp: rand(0.6, 2),
      big: Math.random() < 0.1,
      c: pick([C.white, C.white, C.dim, C.blue, C.gold]),
    }));
    ridges = [
      ridge(h * 0.62, h * 0.2, 0.25, C.panel, C.line),
      ridge(h * 0.74, h * 0.13, 0.55, C.night),
      ridge(h * 0.86, h * 0.08, 1, C.ink),
    ];
  }

  function draw(t) {
    const band = Math.ceil(h / BANDS.length);
    BANDS.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, i * band, w, band);
    });
    for (const s of stars) {
      const tw = Math.sin(t * s.sp + s.p);
      if (tw < -0.55) continue;
      ctx.fillStyle = s.c;
      ctx.globalAlpha = tw > 0.4 ? 1 : 0.55;
      ctx.fillRect(s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1);
    }
    ctx.globalAlpha = 1;

    // moon
    const mx = Math.round(w * 0.8 - px * 2);
    const my = Math.round(h * 0.2);
    for (let dy = -6; dy <= 6; dy++) {
      const half = Math.round(Math.sqrt(36 - dy * dy));
      ctx.fillStyle = '#e8e8ff';
      ctx.fillRect(mx - half, my + dy, half * 2, 1);
    }
    ctx.fillStyle = '#c4c4e8';
    ctx.fillRect(mx - 2, my - 2, 2, 2);
    ctx.fillRect(mx + 2, my + 2, 3, 2);

    // shooting star
    if (shoot) {
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = 1 - i / 7;
        ctx.fillStyle = C.white;
        ctx.fillRect(Math.round(shoot.x - i * 2), Math.round(shoot.y - i), 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    // mountains, far to near
    for (const r of ridges) {
      const off = Math.round(30 + px * r.depth * 24);
      ctx.fillStyle = r.color;
      for (let x = 0; x < w; x++) ctx.fillRect(x, r.pts[x + off], 1, h);
      if (r.snow) {
        ctx.fillStyle = r.snow;
        for (let x = 0; x < w; x++) {
          const y = r.pts[x + off];
          if (y < r.peak + (h * 0.2) * 0.3) ctx.fillRect(x, y, 1, 2);
        }
      }
    }
  }

  build();
  if (reduced) {
    draw(0);
    window.addEventListener('resize', () => {
      build();
      draw(0);
    });
    return;
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(build, 150);
  });
  window.addEventListener('pointermove', (e) => {
    tx = clamp(e.clientX / window.innerWidth - 0.5, -0.5, 0.5);
  }, { passive: true });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);

  const t0 = performance.now();
  let last = t0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (!visible || now - last < 33) return;
    const dt = (now - last) / 1000;
    last = now;
    const t = (now - t0) / 1000;
    px += (tx - px) * Math.min(1, dt * 3);
    if (shoot) {
      shoot.x += dt * 90;
      shoot.y += dt * 45;
      if (shoot.x > w + 10 || shoot.y > h * 0.6) shoot = null;
    } else if ((nextShoot -= dt) <= 0) {
      shoot = { x: rand(0, w * 0.6), y: rand(0, h * 0.25) };
      nextShoot = rand(4, 9);
    }
    draw(t);
  };
  requestAnimationFrame(tick);
}
heroSky(document.getElementById('sky'));
startAttract(document.querySelectorAll('canvas.attract'), reduced);

// ---------- Easter egg: the Konami code ----------
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let pos = 0;
const toast = document.getElementById('toast');
let toastTimer = 0;

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function rainPuffs() {
  const ctxCanvas = document.createElement('canvas');
  ctxCanvas.width = 16;
  ctxCanvas.height = 16;
  sprite(
    ctxCanvas.getContext('2d'),
    ['..oo....', '.oooo.o.', 'oooooooo', '.oyooooo', 'oooooyo.', '.oooooo.', '..oo.oo.', '........'],
    0,
    0,
    { o: C.orange, y: C.gold },
    2,
  );
  const url = ctxCanvas.toDataURL();
  for (let i = 0; i < 28; i++) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.className = 'puff';
    img.style.left = `${rand(0, 100)}vw`;
    img.style.animationDuration = `${rand(1.8, 3.4)}s`;
    img.style.animationDelay = `${rand(0, 1.2)}s`;
    img.style.setProperty('--spin', `${pick([-1, 1]) * Math.round(rand(180, 720))}deg`);
    img.addEventListener('animationend', () => img.remove());
    document.body.append(img);
  }
}

window.addEventListener('keydown', (e) => {
  if (dialog.open) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === KONAMI[pos]) pos++;
  else if (key === 'ArrowUp') pos = pos >= 2 ? 2 : 1; // extra Ups still count as a fresh start
  else pos = 0;
  if (pos === KONAMI.length) {
    pos = 0;
    if (!reduced) rainPuffs();
    showToast('+30 LIVES. STILL NOT A CHEETO.');
  }
});
