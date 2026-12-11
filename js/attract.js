// Small looping "attract mode" scenes for the project cabinets (160x90 canvases).
import { C, rect, frame, text, sprite } from './games/kit.js';

const AW = 160;
const AH = 90;

// ---------- Taskit: a messy room with a detection box hopping between items ----------
const ITEMS = [
  { name: 'SOCK', x: 30, y: 66, rows: ['.pp.', '.pp.', '.pp.', 'ppp.', 'pppp'], c: { p: C.pink } },
  { name: 'MUG', x: 120, y: 44, rows: ['bbbb.', 'bwwbb', 'bbbb.', 'bbbb.'], c: { b: C.blue, w: C.white } },
  { name: 'BOOK', x: 70, y: 70, rows: ['rrrrrr', 'rwwwwr', 'rrrrrr'], c: { r: C.red, w: C.white } },
  { name: 'BOX', x: 96, y: 62, rows: ['tttttt', 'tbbbbt', 'tttttt', 'tttttt', 'tttttt'], c: { t: C.tan, b: C.brown } },
  { name: 'PAPER', x: 52, y: 58, rows: ['wwww', 'wddw', 'wwww', 'wddw'], c: { w: C.white, d: C.dim } },
];
// The coach asks for mugs, so only the mug scores high.
const CONF = ['.31', '.94', '.22', '.38', '.17'];

function taskit(ctx, t) {
  // wall, window, floor
  rect(ctx, 0, 0, AW, 60, C.night);
  rect(ctx, 14, 10, 26, 20, C.line);
  rect(ctx, 16, 12, 22, 16, C.blue);
  rect(ctx, 26, 12, 2, 16, C.line);
  rect(ctx, 110, 8, 18, 22, C.purple);
  rect(ctx, 113, 11, 12, 6, C.pink);
  rect(ctx, 0, 60, AW, 30, C.panel);
  for (let x = 0; x < AW; x += 20) rect(ctx, x, 60, 1, 30, C.line);
  // bed (left) and desk (right)
  rect(ctx, 4, 50, 46, 14, C.brown);
  rect(ctx, 6, 46, 42, 6, C.grey);
  rect(ctx, 8, 43, 12, 5, C.white);
  rect(ctx, 108, 50, 44, 4, C.brown);
  rect(ctx, 110, 54, 3, 14, C.brown);
  rect(ctx, 147, 54, 3, 14, C.brown);

  ITEMS.forEach((it) => sprite(ctx, it.rows, it.x, it.y, it.c, 2));

  // detection box hops between items; its readout lives in the bottom strip
  const i = Math.floor(t / 1.1) % ITEMS.length;
  const it = ITEMS[i];
  const w = it.rows[0].length * 2;
  const h = it.rows.length * 2;
  const hit = CONF[i] > '.5';
  frame(ctx, it.x - 3, it.y - 3, w + 6, h + 6, hit ? C.gold : C.mint);

  // coach bar (top) and detector readout (bottom)
  rect(ctx, 0, 0, AW, 11, C.ink);
  text(ctx, 'STEP 2: GRAB MUGS', 4, 2, { color: C.mint });
  rect(ctx, 0, 79, AW, 11, C.ink);
  text(ctx, it.name, 4, 81, { color: C.white });
  text(ctx, CONF[i], AW - 4, 81, { color: hit ? C.gold : C.dim, align: 'right' });
}

// ---------- BioTycoon: a wobbling cell, ATP ticking up, a virus that pops ----------
function disk(ctx, cx, cy, r, color, wob = 0, t = 0) {
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.sqrt(r * r - dy * dy) * (1 + wob * Math.sin(t * 3 + dy * 0.35));
    rect(ctx, cx - half, cy + dy, half * 2, 1, color);
  }
}
const VIRUS = ['.g.g.', 'ggggg', '.gdg.', 'ggggg', '.g.g.'];

function bio(ctx, t) {
  rect(ctx, 0, 0, AW, AH, C.ink);
  // drifting blood-cell specks
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 9; i++) {
    const x = (i * 41 + t * (6 + (i % 3) * 3)) % (AW + 10) - 5;
    const y = (i * 23) % AH;
    rect(ctx, x, y, 4, 2, C.red);
  }
  ctx.globalAlpha = 1;

  const cx = 64;
  const cy = 50;
  disk(ctx, cx, cy, 25, C.pink, 0.04, t);
  disk(ctx, cx, cy, 22, C.red, 0.04, t + 0.4);
  disk(ctx, cx + 4, cy - 2, 8, C.purple);
  rect(ctx, cx + 3, cy - 4, 3, 3, C.pink);
  rect(ctx, cx - 12, cy + 6, 6, 3, C.orange);
  rect(ctx, cx - 9, cy - 10, 5, 3, C.orange);
  rect(ctx, cx + 10, cy + 9, 6, 3, C.orange);

  // virus drifts in from the right, then pops
  const cycle = t % 4;
  if (cycle < 3) {
    const vx = 150 - cycle * 18;
    const vy = 30 + Math.sin(t * 4) * 3;
    sprite(ctx, VIRUS, vx, vy, { g: C.green, d: C.ink }, 2);
  } else {
    const k = cycle - 3;
    text(ctx, '+5', 98, 26 - k * 10, { color: C.gold });
  }

  rect(ctx, 0, 0, AW, 11, C.ink);
  text(ctx, `ATP ${Math.floor(120 + t * 9) % 10000}`, 4, 2, { color: C.gold });
}

// ---------- Arb bot: SUM line vs the $1.00 line, flagging the dips ----------
function sumAt(s) {
  const base = 1.025 + 0.012 * Math.sin(s * 1.7) + 0.007 * Math.sin(s * 4.3);
  const phase = ((s % 5) + 5) % 5;
  const dip = phase > 3.4 && phase < 4.4 ? Math.sin(((phase - 3.4) / 1) * Math.PI) * 0.07 : 0;
  return base - dip;
}
const yOf = (v) => Math.round(52 - (v - 1) * 520);

function arb(ctx, t) {
  rect(ctx, 0, 0, AW, AH, C.ink);
  for (let y = 16; y < AH; y += 12) rect(ctx, 0, y, AW, 1, C.night);
  for (let x = (-(t * 30) % 20 + 20) % 20; x < AW; x += 20) rect(ctx, x, 12, 1, AH, C.night);
  // dashed $1.00 line
  const y1 = yOf(1);
  for (let x = 0; x < AW; x += 6) rect(ctx, x, y1, 3, 1, C.gold);
  // the line itself, newest sample at the right edge
  let prev = null;
  for (let x = 0; x < AW; x++) {
    const v = sumAt(t - (AW - 1 - x) * 0.03);
    const y = yOf(v);
    const col = v < 1 ? C.green : C.blue;
    if (prev !== null) {
      const lo = Math.min(prev, y);
      const hi = Math.max(prev, y);
      rect(ctx, x, lo, 1, hi - lo + 1, col);
    } else {
      rect(ctx, x, y, 1, 1, col);
    }
    if (v < 1) rect(ctx, x, y1 + 1, 1, y - y1, 'rgba(92, 255, 122, 0.18)');
    prev = y;
  }
  const now = sumAt(t);
  rect(ctx, 0, 0, AW, 12, C.ink);
  text(ctx, `SUM $${now.toFixed(2)}`, 4, 2, { color: now < 1 ? C.green : C.white });
  if (now < 1 && Math.floor(t * 4) % 2 === 0) text(ctx, 'ARB!', AW - 36, 2, { color: C.gold });
}

// ---------- Send It: a climber working up a wall ----------
const CLIMBER = ['.ttt.', '.ttt.', 'rrrrr', 'r.r.r', '.nnn.', '.n.n.', '.n.n.'];
const HOLD_COLORS = [C.gold, C.pink, C.green, C.orange];
const WALL_X = 56;
const WALL_W = 48;
const ROW_H = 16;
const laneOf = (row) => ((row * 2654435761) >>> 0) % 3; // fixed pseudo-random lane per row

function climb(ctx, t) {
  // sky, far peaks with snow, near hills
  rect(ctx, 0, 0, AW, AH, C.blue);
  for (let x = 0; x < AW; x++) {
    const peak = 44 + Math.abs(((x * 3) % 60) - 30) * 0.7;
    rect(ctx, x, peak, 1, AH - peak, C.grey);
    if (peak < 52) rect(ctx, x, peak, 1, 2, C.white);
    const hill = 70 + Math.round(Math.sin(x * 0.08) * 4);
    rect(ctx, x, hill, 1, AH - hill, C.teal);
  }
  // wall with a fixed speckle texture
  rect(ctx, WALL_X - 1, 0, WALL_W + 2, AH, C.ink);
  rect(ctx, WALL_X, 0, WALL_W, AH, C.brown);
  const climbed = t * 1.6; // rows per second
  const scroll = (climbed % 1) * ROW_H;
  for (let i = 0; i < 40; i++) {
    const y = ((i * 37) % AH + scroll * 1) % AH;
    rect(ctx, WALL_X + ((i * 17) % (WALL_W - 2)), y, 2, 1, C.tan);
  }
  // holds: one per row, scrolling down as the climber goes up
  const baseRow = Math.floor(climbed);
  for (let k = -1; k < 7; k++) {
    const row = baseRow + k;
    const y = 62 - k * ROW_H + scroll;
    const x = WALL_X + 6 + laneOf(row) * 16;
    rect(ctx, x, y, 6, 3, HOLD_COLORS[row % HOLD_COLORS.length]);
  }
  // climber eases toward the lane of the next hold
  const from = WALL_X + 6 + laneOf(baseRow) * 16;
  const to = WALL_X + 6 + laneOf(baseRow + 1) * 16;
  const k = climbed % 1;
  const cx = from + (to - from) * Math.min(1, k * 1.6);
  sprite(ctx, CLIMBER, cx, 54 - Math.sin(k * Math.PI) * 4, { t: C.tan, r: C.red, n: C.night });

  rect(ctx, 0, 0, AW, 11, C.ink);
  text(ctx, `${Math.floor(climbed) * 2}M`, 4, 2, { color: C.white });
}

const SCENES = { taskit, bio, arb, climb };

// Runs every attract canvas, only while it is on screen.
export function startAttract(canvases, reduced) {
  const items = [...canvases]
    .map((canvas) => {
      const draw = SCENES[canvas.dataset.attract];
      if (!draw) return null;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      return { canvas, ctx, draw, visible: false };
    })
    .filter(Boolean);

  const paint = (it, t) => it.draw(it.ctx, t);

  if (reduced) {
    const paintAll = () => items.forEach((it) => paint(it, 3.8));
    paintAll();
    document.fonts?.ready.then(paintAll);
    return;
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const it = items.find((i) => i.canvas === e.target);
      if (it) it.visible = e.isIntersecting;
    });
  });
  items.forEach((it) => io.observe(it.canvas));

  const t0 = performance.now();
  let last = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (now - last < 33) return; // ~30 fps is plenty
    last = now;
    const t = (now - t0) / 1000;
    items.forEach((it) => it.visible && paint(it, t));
  };
  requestAnimationFrame(tick);
}
