// Page effects: world themes, the stretchy name, the price ticker,
// drifting cells, the tilting monitor, contour lines and contact stars.
import { rand, clamp, pick } from './games/kit.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Live tuning knobs for the background effects (the Warp zone's dev room has sliders for these).
export const tune = { parallax: 1, shy: 1, lens: 1, stretch: 1 };

const THEME_BG = { night: '#0b0b1a', taskit: '#dcf3ea', bio: '#1d0711', arb: '#040906', about: '#f7e6cf', warp: '#140900' };

// Runs draw(t) every frame while el is on screen (never under reduced motion).
function whileVisible(el, draw) {
  let on = false;
  let raf = 0;
  const t0 = performance.now();
  const tick = (now) => {
    draw((now - t0) / 1000);
    if (on) raf = requestAnimationFrame(tick);
  };
  new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(tick);
  }).observe(el);
}

// ---------- Shared pointer, eased, for the backgrounds ----------
// x/y run -0.5..0.5 across the viewport; cx/cy are client px. Under reduced motion it stays centered.
const ptr = { x: 0, y: 0, tx: 0, ty: 0, cx: -1e4, cy: -1e4, on: 0, ton: 0 };
function trackPointer() {
  if (reduced) return;
  const root = document.documentElement;
  let raf = 0;
  const step = () => {
    ptr.x += (ptr.tx - ptr.x) * 0.08;
    ptr.y += (ptr.ty - ptr.y) * 0.08;
    ptr.on += (ptr.ton - ptr.on) * 0.08;
    root.style.setProperty('--mx', (ptr.x * tune.parallax).toFixed(4));
    root.style.setProperty('--my', (ptr.y * tune.parallax).toFixed(4));
    const settled = Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) + Math.abs(ptr.ton - ptr.on) < 0.001;
    raf = settled ? 0 : requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  addEventListener('pointermove', (e) => {
    ptr.tx = clamp(e.clientX / innerWidth - 0.5, -0.5, 0.5);
    ptr.ty = clamp(e.clientY / innerHeight - 0.5, -0.5, 0.5);
    ptr.cx = e.clientX;
    ptr.cy = e.clientY;
    ptr.ton = 1;
    kick();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.ton = 0; kick(); });
}

// ---------- World themes + nav + titles ----------
function worlds() {
  const sections = [...document.querySelectorAll('.world[data-theme]')];
  const links = [...document.querySelectorAll('.hud nav a')];
  const meta = document.querySelector('meta[name="theme-color"]');
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const theme = e.target.dataset.theme;
        document.body.dataset.theme = theme;
        if (meta) meta.content = THEME_BG[theme] || THEME_BG.night;
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
      }
    },
    { rootMargin: '-48% 0px -50% 0px' },
  );
  sections.forEach((s) => io.observe(s));

  // Big titles stretch open the first time they come into view.
  const titleIO = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      titleIO.unobserve(e.target);
    }),
    { threshold: 0.6 },
  );
  document.querySelectorAll('[data-stretch-in], .contact-title').forEach((t) => titleIO.observe(t));
}

// ---------- HUD background + scroll progress ----------
function scrollUi() {
  const hud = document.querySelector('.hud');
  const bar = document.querySelector('.progress span');
  const tilts = [...document.querySelectorAll('[data-tilt]')];
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty('--progress', max > 0 ? (scrollY / max).toFixed(4) : 0);
    hud.classList.toggle('solid', scrollY > innerHeight * 0.5);
    if (!reduced) {
      for (const el of tilts) {
        const r = el.getBoundingClientRect();
        const p = clamp((innerHeight - r.top) / (innerHeight * 0.8), 0, 1);
        el.style.setProperty('--p', p.toFixed(3));
      }
    }
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}

// ---------- Hero name: letters stretch toward the cursor ----------
function stretchName(h1) {
  const REST_W = innerWidth < 600 ? 84 : 96; // narrower on phones so "Markway" fits
  const REST_WG = 800;
  h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
  const chars = [];
  h1.querySelectorAll('.line').forEach((line) => {
    const text = line.textContent;
    line.textContent = '';
    line.setAttribute('aria-hidden', 'true');
    for (const c of text) {
      const span = document.createElement('span');
      span.className = 'ch';
      span.textContent = c;
      line.append(span);
      chars.push({ el: span, w: reduced ? REST_W : 50, wg: reduced ? REST_WG : 200, tw: REST_W, twg: REST_WG });
    }
  });
  const apply = (c) => {
    c.el.style.fontStretch = `${c.w.toFixed(1)}%`;
    c.el.style.fontWeight = Math.round(c.wg);
  };
  chars.forEach(apply);
  if (reduced) return;

  let mouse = null;
  const start = performance.now();
  h1.closest('.hero').addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
  h1.closest('.hero').addEventListener('pointerleave', () => { mouse = null; });

  whileVisible(h1, () => {
    const since = performance.now() - start;
    chars.forEach((c, i) => {
      // intro: letters snap open one after another
      if (since < 400 + i * 55) return;
      let f = 0;
      if (mouse) {
        const r = c.el.getBoundingClientRect();
        const d = Math.hypot(mouse.x - (r.left + r.width / 2), mouse.y - (r.top + r.height / 2));
        f = Math.max(0, 1 - d / 260);
      }
      c.tw = Math.min(150, REST_W + 40 * f * f * tune.stretch);
      c.twg = REST_WG + 100 * f;
      c.w += (c.tw - c.w) * 0.16;
      c.wg += (c.twg - c.wg) * 0.16;
      apply(c);
    });
  });
}

// ---------- Ticker tape for the arb world ----------
function ticker(track) {
  let yes = 51;
  let no = 50;
  const fields = () => {
    const sum = yes + no;
    return [
      ['BTC 15M UP/DOWN', null],
      ['KALSHI YES', 'yes'], ['POLY NO', 'no'], ['SUM', 'sum'],
      ['SPREAD', 'spread'], ['MAX/TRADE', '$10.00'], ['KILL SWITCH', '-$5.00'],
      ['ORDERS', 'IOC'], ['LEG FSM', '7 STATES'], ['REF', '13-1-18-7-9-14'], ['ARB', sum < 100 ? 'OPEN' : 'NONE'],
    ];
  };
  const fmt = (c) => `$${(c / 100).toFixed(2)}`;
  const value = (k) => ({ yes: fmt(yes), no: fmt(no), sum: fmt(yes + no), spread: `${yes + no - 100 >= 0 ? '+' : ''}${yes + no - 100}c` }[k] ?? k);
  const html = fields().map(([label, k]) => (k ? `<span>${label} <b data-k="${k}">${value(k)}</b></span>` : `<span>${label}</span>`)).join('');
  track.innerHTML = html + html; // two copies so the loop is seamless
  if (reduced) return;
  setInterval(() => {
    const py = yes;
    const pn = no;
    yes = clamp(yes + pick([-1, 0, 1]), 42, 58);
    no = clamp(Math.random() < 0.15 ? 97 - yes : 101 + Math.round(rand(0, 3)) - yes, 40, 60);
    track.querySelectorAll('b[data-k]').forEach((b) => {
      const k = b.dataset.k;
      const v = value(k);
      if (b.textContent === v) return;
      b.textContent = v;
      const dir = k === 'yes' ? yes - py : k === 'no' ? no - pn : k === 'sum' ? -(yes + no - 100) : 0;
      b.classList.toggle('up', dir > 0);
      b.classList.toggle('down', dir < 0);
    });
  }, 900);
}

// ---------- Drifting pixel cells behind BioTycoon ----------
function cells(canvas) {
  const ctx = canvas.getContext('2d');
  const S = 4; // canvas pixels are 4 css px
  let w = 0;
  let h = 0;
  let list = [];
  const COLORS = ['#ff4d6d', '#ff8fab', '#b3264a'];
  const resize = () => {
    w = Math.ceil(canvas.clientWidth / S);
    h = Math.ceil(canvas.clientHeight / S);
    canvas.width = w;
    canvas.height = h;
    list = Array.from({ length: Math.round((w * h) / 2600) + 6 }, () => ({
      x: rand(0, w), y: rand(0, h), r: Math.round(rand(3, 9)),
      vx: rand(-2, 2), vy: rand(-4, -1.5), c: pick(COLORS), ph: rand(0, 6.28),
    }));
  };
  const disk = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.round(Math.sqrt(r * r - dy * dy));
      ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
    }
  };
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    const r = canvas.getBoundingClientRect();
    const mx = (ptr.cx - r.left) / S;
    const my = (ptr.cy - r.top) / S;
    for (const c of list) {
      // bigger cells sit "closer", so they slide further with the mouse
      const px = -ptr.x * c.r * 3 * tune.parallax;
      const py = -ptr.y * c.r * 3 * tune.parallax;
      let x = ((c.x + c.vx * t + Math.sin(t * 0.6 + c.ph) * 3 + px) % (w + 20) + w + 20) % (w + 20) - 10;
      let y = ((c.y + c.vy * t + py) % (h + 20) + h + 20) % (h + 20) - 10;
      // and they shy away from the cursor
      const dx = x - mx;
      const dy = y - my;
      const d = Math.hypot(dx, dy);
      if (d < 34 && d > 0.01) {
        const push = (1 - d / 34) ** 2 * 14 * ptr.on * tune.shy;
        x += (dx / d) * push;
        y += (dy / d) * push;
      }
      ctx.globalAlpha = 0.35;
      disk(x, y, c.r, c.c);
      ctx.globalAlpha = 0.6;
      disk(x + c.r * 0.25, y - c.r * 0.2, Math.max(1, Math.round(c.r * 0.35)), '#2c0d1b');
    }
    ctx.globalAlpha = 1;
  };
  resize();
  addEventListener('resize', resize);
  if (reduced) draw(0);
  else whileVisible(canvas, draw);
}

// ---------- Topographic contour lines behind About ----------
// The cursor raises a hill: nearby contours spread away from it.
function topo(svg) {
  const W = 1440;
  const H = 1000;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const NS = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(NS, 'g');
  const lines = [];
  for (let k = -2; k < 18; k++) {
    const pts = [];
    for (let x = -60; x <= W + 60; x += 24) {
      pts.push([x, k * 62
        + 46 * Math.sin(x * 0.0042 + k * 0.55)
        + 22 * Math.sin(x * 0.011 + k * 1.7)
        + 10 * Math.sin(x * 0.027 - k)]);
    }
    const path = document.createElementNS(NS, 'path');
    if (k % 5 === 0 || k === 14) path.setAttribute('class', 'index');
    g.append(path);
    lines.push({ path, pts });
  }
  svg.append(g);

  // Elevation labels sit on one index contour, as on a printed topo map.
  const yAt = (x, k) => k * 62 + 46 * Math.sin(x * 0.0042 + k * 0.55) + 22 * Math.sin(x * 0.011 + k * 1.7) + 10 * Math.sin(x * 0.027 - k);
  const LABEL_K = 14;
  const labelBox = document.createElement('div');
  labelBox.className = 'topo-labels';
  labelBox.setAttribute('aria-hidden', 'true');
  const labels = [200, 1500, 2100, 1200, 400, 500, 1800].map((elev, i) => {
    const el = document.createElement('span');
    el.textContent = elev.toLocaleString('en-US');
    labelBox.append(el);
    return { el, x: 60 + i * 105 }; // left half, under the text, clear of the game frame
  });
  svg.after(labelBox);

  let last = '';
  const draw = () => {
    const r = svg.getBoundingClientRect();
    const hx = ((ptr.cx - r.left) / r.width) * W;
    const hy = ((ptr.cy - r.top) / r.height) * H;
    const lens = 0.9 * ptr.on * tune.lens;
    const key = `${hx | 0},${hy | 0},${lens.toFixed(3)}`;
    if (key === last) return;
    last = key;
    for (const { path, pts } of lines) {
      let d = '';
      for (const [x, y0] of pts) {
        const dx = x - hx;
        const dy = y0 - hy;
        const f = Math.exp(-(dx * dx + dy * dy) / (2 * 190 * 190));
        const y = y0 + dy * lens * f; // smooth lens: lines spread apart around the cursor
        d += `${d ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
      }
      path.setAttribute('d', d);
    }
    for (const lb of labels) {
      const y0 = yAt(lb.x, LABEL_K);
      const dx = lb.x - hx;
      const dy = y0 - hy;
      const y = y0 + dy * lens * Math.exp(-(dx * dx + dy * dy) / (2 * 190 * 190));
      lb.el.style.left = `${(lb.x / W) * 100}%`;
      lb.el.style.top = `${(y / H) * 100}%`;
    }
  };
  draw();
  if (!reduced) whileVisible(svg, draw);
}

// ---------- Taskit: a camera reticle that trails the cursor ----------
function reticle(section) {
  if (reduced || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const el = document.createElement('div');
  el.className = 'reticle';
  el.setAttribute('aria-hidden', 'true');
  section.prepend(el);
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let raf = 0;
  const step = () => {
    x += (tx - x) * 0.12;
    y += (ty - y) * 0.12;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(step) : 0;
  };
  section.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect();
    tx = e.clientX - r.left;
    ty = e.clientY - r.top;
    if (!el.classList.contains('on')) { x = tx; y = ty; }
    el.classList.add('on');
    if (!raf) raf = requestAnimationFrame(step);
  });
  section.addEventListener('pointerleave', () => el.classList.remove('on'));
}

// ---------- Twinkling stars behind Contact ----------
function stars(canvas) {
  const ctx = canvas.getContext('2d');
  const S = 3;
  let w = 0;
  let h = 0;
  let list = [];
  const resize = () => {
    w = Math.ceil(canvas.clientWidth / S);
    h = Math.ceil(canvas.clientHeight / S);
    canvas.width = w;
    canvas.height = h;
    list = Array.from({ length: Math.round((w * h) / 120) }, () => ({
      x: Math.floor(rand(0, w)), y: Math.floor(rand(0, h)), sp: rand(0.5, 2.2), ph: rand(0, 6.28),
      big: Math.random() < 0.08, c: pick(['#f4f4ff', '#f4f4ff', '#a6a6cf', '#ffd34d', '#4dabff']),
    }));
  };
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    for (const s of list) {
      const tw = Math.sin(t * s.sp + s.ph);
      if (tw < -0.5) continue;
      // brighter stars are nearer, so they drift further against the mouse
      const depth = (s.big ? 14 : 3 + s.sp * 2) * tune.parallax;
      const x = ((s.x - ptr.x * depth) % w + w) % w;
      const y = ((s.y - ptr.y * depth) % h + h) % h;
      ctx.globalAlpha = tw > 0.4 ? 1 : 0.5;
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(x), Math.round(y), s.big ? 2 : 1, s.big ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // one star in the top right corner keeps its own rhythm
    const unit = Math.floor(t / 0.24) % BLINK.length;
    if (reduced || BLINK[unit]) {
      ctx.fillStyle = '#f4f4ff';
      ctx.fillRect(Math.round(w * 0.94 - ptr.x * 10 * tune.parallax), Math.round(h * 0.1 - ptr.y * 10 * tune.parallax), 2, 2);
    }
  };
  resize();
  addEventListener('resize', resize);
  if (reduced) draw(0);
  else whileVisible(canvas, draw);
}

// on/off timing for that star, in units of 0.24s
const BLINK = (() => {
  const seq = [];
  for (const letter of ['...', '..-', '--', '--', '..', '-']) {
    for (const s of letter) seq.push(...Array(s === '.' ? 1 : 3).fill(1), 0);
    seq.push(0, 0);
  }
  seq.push(0, 0, 0, 0);
  return seq;
})();

export function startFx() {
  trackPointer();
  worlds();
  scrollUi();
  const name = document.querySelector('[data-stretch]');
  if (name) stretchName(name);
  const track = document.querySelector('.ticker-track');
  if (track) ticker(track);
  const cellsCanvas = document.querySelector('.cells-bg');
  if (cellsCanvas) cells(cellsCanvas);
  const topoSvg = document.querySelector('.topo');
  if (topoSvg) topo(topoSvg);
  const taskit = document.querySelector('.project--taskit');
  if (taskit) reticle(taskit);
  const starCanvas = document.querySelector('.stars-bg');
  if (starCanvas) stars(starCanvas);
}
