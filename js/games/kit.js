// Shared helpers for the arcade minigames.
// Every game draws on a 320x180 canvas that the page scales up with crisp pixels.

export const W = 320;
export const H = 180;
export const FONT = '"Press Start 2P", monospace';

// Site palette. Games should stick to these so everything feels like one arcade.
export const C = {
  ink: '#0b0b1a',
  night: '#141432',
  panel: '#1f1f4a',
  line: '#3a3a7a',
  white: '#f4f4ff',
  dim: '#9a9ac8',
  mint: '#4ff0c0',
  teal: '#1fb39a',
  red: '#ff4d6d',
  pink: '#ff8fab',
  gold: '#ffd34d',
  green: '#5cff7a',
  blue: '#4dabff',
  orange: '#ff9f43',
  purple: '#b46bff',
  brown: '#8a5a3c',
  tan: '#d9a066',
  grey: '#6b6b8f',
};

// The site's cheese puff: a bent, knobbly curl with darker dust specks (14x10).
export const PUFF = [
  '....oooo......',
  '..oollooo.....',
  '.oolooodoo....',
  '.ooooooooo....',
  'oodooo.ooooo..',
  'ooooo...oodoo.',
  '.oooe...ooooo.',
  '..ee.....ooooe',
  '.........oodoe',
  '..........eee.',
];
export const PUFF_COLORS = { o: '#ff8a1f', l: '#ffc06b', d: '#c9520a', e: '#d96a12' };
export const PUFF_GOLD = { o: '#ffd34d', l: '#fff4c2', d: '#c99a1a', e: '#e0b030' };
export const PUFF_GREY = { o: '#6b6b8f', l: '#9a9ac8', d: '#4a4a6a', e: '#55557a' };

// A puff as an image URL, for DOM effects (scale = pixels per sprite pixel).
export function puffURL(scale = 2) {
  const c = document.createElement('canvas');
  c.width = 14 * scale;
  c.height = 10 * scale;
  sprite(c.getContext('2d'), PUFF, 0, 0, PUFF_COLORS, scale);
  return c.toDataURL();
}

// Pixel text. Sizes should be multiples of 8 (8 or 16) to stay crisp.
export function text(ctx, str, x, y, { color = C.white, size = 8, align = 'left', baseline = 'top' } = {}) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(String(str), Math.round(x), Math.round(y));
}

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// 1px outline rectangle.
export function frame(ctx, x, y, w, h, color) {
  rect(ctx, x, y, w, 1, color);
  rect(ctx, x, y + h - 1, w, 1, color);
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
}

// Draw pixel art from strings. Each char is looked up in `colors`; '.' or ' ' is transparent.
// sprite(ctx, ['.aa.', 'abba'], x, y, { a: C.red, b: C.white }, 2)
export function sprite(ctx, rows, x, y, colors, scale = 1) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const col = colors[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), scale, scale);
    }
  }
}

// Pointer position in canvas pixels (works for mouse, pen and touch pointer events).
export function pointerPos(canvas, e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
  };
}

export const inside = (px, py, x, y, w, h) => px >= x && px < x + w && py >= y && py < y + h;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Fixed-step game loop at 60 updates/s. update(dt) gets dt in seconds; draw() renders.
// Pauses while the tab is hidden. Returns stop().
export function loop(update, draw) {
  const STEP = 1 / 60;
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let running = true;
  const frameFn = (now) => {
    if (!running) return;
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      update(STEP);
      acc -= STEP;
    }
    draw();
    raf = requestAnimationFrame(frameFn);
  };
  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else if (running) {
      cancelAnimationFrame(raf); // never run two frame chains
      last = performance.now();
      raf = requestAnimationFrame(frameFn);
    }
  };
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(frameFn);
  return () => {
    running = false;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVis);
  };
}

// Collects event listeners so a game can remove all of them at once.
export function listeners() {
  const offs = [];
  return {
    on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      offs.push(() => target.removeEventListener(type, fn, opts));
    },
    off() {
      offs.splice(0).forEach((f) => f());
    },
  };
}

// High scores in localStorage, per game id.
const key = (id) => `arcade.best.${id}`;
export function best(id) {
  try {
    return Number(localStorage.getItem(key(id))) || 0;
  } catch {
    return 0;
  }
}
// Asks the page to play a sound effect (the page decides whether sound is on).
export function sfx(name) {
  dispatchEvent(new CustomEvent('arcade:sfx', { detail: name }));
}

// Saves if higher. Returns true when it is a new best.
export function saveBest(id, score) {
  if (score <= best(id)) return false;
  try {
    localStorage.setItem(key(id), String(score));
  } catch {
    /* storage blocked: ignore */
  }
  return true;
}

// Standard title / game-over overlay so every game looks alike.
// lines: array of strings under the heading. Blinks the last line.
export function overlay(ctx, heading, lines, t, headingColor = C.gold) {
  ctx.fillStyle = 'rgba(11, 11, 26, 0.9)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, heading, W / 2, 48, { color: headingColor, size: 16, align: 'center' });
  lines.forEach((ln, i) => {
    const last = i === lines.length - 1;
    if (last && Math.floor(t * 2) % 2 === 1) return;
    text(ctx, ln, W / 2, 84 + i * 16, { color: last ? C.white : C.dim, align: 'center' });
  });
}
