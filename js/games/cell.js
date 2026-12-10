// CELL SURGE: tap the cell for ATP, buy upgrades, pop pathogens. One 60 s round.
import {
  W, H, C, text, rect, frame, sprite, pointerPos, inside,
  rand, randInt, pick, clamp, loop, listeners, best, saveBest, overlay,
} from './kit.js';

const ID = 'cell';
const ROUND_TIME = 60;
const HUD_H = 14;
const CELL_X = 92;
const CELL_Y = 98;
const CELL_R = 24;
const OVER_DELAY = 0.6;
const MAX_PATHOGENS = 14;

// Upgrade buttons on the right side.
const BTN_X = 206;
const BTN_W = 108;
const BTN_H = 46;
const BTN_Y = [20, 70, 120];
const UPGRADES = [
  { key: 'MITO', base: 10, grow: 1.5 },
  { key: 'RIBO', base: 15, grow: 1.6 },
  { key: 'ANTI', base: 25, grow: 1.7 },
];

// Pathogen pixel art (drawn at scale 2).
const VIRUS = ['a..a..a', '.aaaaa.', 'aababaa', '.aaaaa.', 'a..a..a'];
const BACTERIA = ['.aaaaaa.', 'aabaabaa', 'aaaaaaaa', '.aaaaaa.', '.a.aa.a.'];
const PATHOGEN_LOOKS = [
  { rows: VIRUS, color: C.green },
  { rows: BACTERIA, color: C.orange },
];

export default {
  id: ID,
  title: 'CELL SURGE',
  controls: 'TAP CELL/SPACE = ATP. BUY 1/2/3. POP PATHOGENS',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const L = listeners();

    // ---- state (all local to this start() call) ----
    let state = 'title'; // title | play | over
    let t = 0; // global clock for blinking and wobble
    let bestScore = best(ID);
    let newBest = false;
    let overT = 0;

    let atp = 0;
    let made = 0;
    let elapsed = 0;
    let levels = [0, 0, 0];
    let pathogens = [];
    let floats = [];
    let zaps = [];
    let bits = [];
    let squish = 0;
    let flash = 0;
    let spawnT = 1.5;
    let antiT = 0;
    const pulse = [0, 0, 0];
    const deny = [0, 0, 0];

    // Ambient background: tissue flecks (static) and drifting blood cells.
    const flecks = Array.from({ length: 26 }, () => ({ x: randInt(0, W - 3), y: randInt(HUD_H + 2, H - 3) }));
    const specks = Array.from({ length: 7 }, () => ({
      x: rand(0, W), y: rand(HUD_H + 8, H - 8), v: rand(4, 10), ph: rand(0, 6),
    }));

    // ---- derived numbers ----
    const cost = (i) => Math.round(UPGRADES[i].base * UPGRADES[i].grow ** levels[i]);
    const clickPower = () => 1 + levels[1];
    const zapInterval = () => Math.max(0.7, 4 * 0.78 ** (levels[2] - 1));

    function startGame() {
      state = 'play';
      atp = 0;
      made = 0;
      elapsed = 0;
      levels = [0, 0, 0];
      pathogens = [];
      floats = [];
      zaps = [];
      bits = [];
      squish = 0;
      flash = 0;
      spawnT = 1.5;
      antiT = 0;
      pulse.fill(0);
      deny.fill(0);
    }

    function finish() {
      state = 'over';
      overT = 0;
      newBest = saveBest(ID, Math.floor(made));
      bestScore = best(ID);
    }

    function addFloat(str, x, y, color = C.gold) {
      floats.push({ str, x, y, color, life: 0.85 });
    }

    function burst(x, y, color) {
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(30, 70);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.45), color });
      }
    }

    function makeAtp(n) {
      atp += n;
      made += n;
    }

    // ---- actions ----
    function clickCell(px, py) {
      const n = clickPower();
      makeAtp(n);
      squish = 1;
      const fx = px === undefined ? CELL_X + rand(-14, 14) : px;
      const fy = py === undefined ? CELL_Y - CELL_R - 2 : py - 6;
      addFloat('+' + n, fx + rand(-4, 4), fy, C.gold);
    }

    function buy(i) {
      if (atp < cost(i)) {
        deny[i] = 0.25;
        return;
      }
      atp -= cost(i);
      levels[i] += 1;
      pulse[i] = 0.4;
      if (i === 2 && levels[2] === 1) antiT = zapInterval();
      addFloat('LV' + levels[i], BTN_X - 20, BTN_Y[i] + BTN_H / 2 - 4, C.mint);
    }

    function popPathogen(p, bonusColor) {
      pathogens.splice(pathogens.indexOf(p), 1);
      makeAtp(5);
      addFloat('+5', p.x, p.y - 6, bonusColor);
      burst(p.x, p.y, p.look.color);
    }

    function onTap(px, py) {
      if (state === 'title') return startGame();
      if (state === 'over') {
        if (overT >= OVER_DELAY) startGame();
        return;
      }
      for (let i = 0; i < 3; i++) {
        if (inside(px, py, BTN_X, BTN_Y[i], BTN_W, BTN_H)) return buy(i);
      }
      // Pathogens first (nearest to the pointer), then the cell.
      let target = null;
      let bestD = 13;
      for (const p of pathogens) {
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestD) { bestD = d; target = p; }
      }
      if (target) return popPathogen(target, C.mint);
      if (Math.hypot(px - CELL_X, py - CELL_Y) <= CELL_R + 4) clickCell(px, py);
    }

    // ---- input ----
    L.on(canvas, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      const { x, y } = pointerPos(canvas, e);
      onTap(x, y);
    });
    L.on(window, 'keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'play') clickCell();
        else onTap(0, 0);
      } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        e.preventDefault();
        if (state === 'play' && !e.repeat) buy(Number(e.code.slice(5)) - 1);
      }
    });

    // ---- update ----
    function spawnPathogen() {
      const edge = randInt(0, 2); // left, top, bottom (never the button side)
      let x;
      let y;
      if (edge === 0) { x = -8; y = rand(HUD_H + 6, H - 8); }
      else if (edge === 1) { x = rand(0, 190); y = HUD_H - 4; }
      else { x = rand(0, 190); y = H + 8; }
      pathogens.push({ x, y, look: pick(PATHOGEN_LOOKS), ph: rand(0, 6), spd: rand(0.8, 1.2) });
    }

    function updatePlay(dt) {
      elapsed += dt;
      if (elapsed >= ROUND_TIME) {
        elapsed = ROUND_TIME;
        finish();
        return;
      }
      makeAtp(levels[0] * dt); // smooth passive income

      spawnT -= dt;
      if (spawnT <= 0 && pathogens.length < MAX_PATHOGENS) {
        spawnPathogen();
        const f = elapsed / ROUND_TIME;
        spawnT = (2.4 - 1.7 * f) * rand(0.8, 1.2);
      }

      const speed = 16 + 12 * (elapsed / ROUND_TIME);
      for (const p of pathogens.slice()) {
        const dx = CELL_X - p.x;
        const dy = CELL_Y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const wig = Math.sin(p.ph + t * 3) * 8;
        p.x += ((dx / d) * speed * p.spd - (dy / d) * wig) * dt;
        p.y += ((dy / d) * speed * p.spd + (dx / d) * wig) * dt;
        if (d < CELL_R + 3) {
          pathogens.splice(pathogens.indexOf(p), 1);
          const stolen = Math.floor(atp * 0.15);
          atp -= stolen;
          flash = 0.3;
          squish = 0.6;
          addFloat('-' + stolen, CELL_X + rand(-10, 10), CELL_Y - 4, C.red);
          burst(p.x, p.y, C.red);
        }
      }

      // Antibody auto-zap: waits (ready) while no pathogen is around.
      if (levels[2] > 0) {
        antiT -= dt;
        if (antiT <= 0 && pathogens.length > 0) {
          let near = pathogens[0];
          for (const p of pathogens) {
            if (Math.hypot(p.x - CELL_X, p.y - CELL_Y) < Math.hypot(near.x - CELL_X, near.y - CELL_Y)) near = p;
          }
          zaps.push({ x1: CELL_X, y1: CELL_Y, x2: near.x, y2: near.y, life: 0.18 });
          popPathogen(near, C.blue);
          antiT = zapInterval();
        } else if (antiT < 0) {
          antiT = 0;
        }
      }
    }

    function update(dt) {
      t += dt;
      if (state === 'play') updatePlay(dt);
      if (state === 'over') overT += dt;

      squish = Math.max(0, squish - dt * 5);
      flash = Math.max(0, flash - dt);
      for (let i = 0; i < 3; i++) {
        pulse[i] = Math.max(0, pulse[i] - dt);
        deny[i] = Math.max(0, deny[i] - dt);
      }
      for (const s of specks) {
        s.x -= s.v * dt;
        if (s.x < -8) { s.x = W + 8; s.y = rand(HUD_H + 8, H - 8); }
      }
      for (const f of floats) { f.y -= 24 * dt; f.life -= dt; }
      floats = floats.filter((f) => f.life > 0);
      for (const z of zaps) z.life -= dt;
      zaps = zaps.filter((z) => z.life > 0);
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
      bits = bits.filter((b) => b.life > 0);
    }

    // ---- drawing ----
    // Filled ellipse by scanlines; wob adds a gentle ripple to the edge.
    function disc(cx, cy, rx, ry, color, wob = 0) {
      for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
        const k = 1 - (dy / (ry + 0.5)) ** 2;
        if (k <= 0) continue;
        const hw = rx * Math.sqrt(k) + Math.sin(dy * 0.4 + t * 4) * wob;
        rect(ctx, cx - hw, cy + dy, hw * 2, 1, color);
      }
    }

    function drawCell() {
      const sq = squish;
      const rx = CELL_R + Math.sin(t * 2.5) * 1.2 + sq * 3;
      const ry = CELL_R + Math.sin(t * 2.5 + 1.5) * 1.2 - sq * 3;
      disc(CELL_X, CELL_Y, rx, ry, flash > 0 ? C.red : C.mint, 0.9);
      disc(CELL_X, CELL_Y, rx - 3, ry - 3, C.teal);
      // Small organelles.
      rect(ctx, CELL_X - 16, CELL_Y + 8, 4, 2, C.green);
      rect(ctx, CELL_X + 10, CELL_Y + 12, 4, 2, C.green);
      rect(ctx, CELL_X + 8, CELL_Y - 16, 3, 3, C.mint);
      rect(ctx, CELL_X - 14, CELL_Y - 10, 3, 3, C.mint);
      // Nucleus.
      const nx = CELL_X - 1 + Math.round(Math.sin(t * 1.3) * 1);
      const ny = CELL_Y - 1;
      disc(nx, ny, 9, 9, C.purple);
      disc(nx, ny, 4, 4, C.ink);
      rect(ctx, nx - 6, ny - 6, 2, 2, C.white);
    }

    function drawZap(z) {
      const d = Math.hypot(z.x2 - z.x1, z.y2 - z.y1);
      const steps = Math.ceil(d / 2);
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const jitter = k % 3 === 1 ? 2 : k % 3 === 2 ? -2 : 0;
        rect(ctx, z.x1 + (z.x2 - z.x1) * f - 1, z.y1 + (z.y2 - z.y1) * f - 1 + jitter, 2, 2, k % 2 ? C.white : C.blue);
      }
    }

    function drawButton(i) {
      const u = UPGRADES[i];
      const c = cost(i);
      const ok = state === 'play' && atp >= c;
      const grow = pulse[i] > 0 ? 1 : 0;
      const x = BTN_X - grow;
      const y = BTN_Y[i] - grow;
      const w = BTN_W + grow * 2;
      const h = BTN_H + grow * 2;
      rect(ctx, x, y, w, h, ok ? C.panel : C.ink);
      const edge = pulse[i] > 0 ? C.gold : deny[i] > 0 ? C.red : ok ? C.mint : C.line;
      frame(ctx, x, y, w, h, edge);
      const main = ok ? C.white : C.grey;
      const lv = levels[i];
      const desc = [`+${lv} ATP/S`, `TAP +${1 + lv}`, lv ? `ZAP ${zapInterval().toFixed(1)}S` : 'AUTO ZAP'][i];
      text(ctx, `${i + 1} ${u.key}`, BTN_X + 6, BTN_Y[i] + 6, { color: ok ? C.mint : C.grey });
      text(ctx, 'LV' + lv, BTN_X + BTN_W - 6, BTN_Y[i] + 6, { color: main, align: 'right' });
      text(ctx, desc, BTN_X + 6, BTN_Y[i] + 20, { color: ok ? C.dim : C.grey });
      text(ctx, 'COST ' + c, BTN_X + 6, BTN_Y[i] + 33, { color: ok ? C.gold : C.grey });
    }

    function drawHud() {
      rect(ctx, 0, 0, W, HUD_H, C.ink);
      rect(ctx, 0, HUD_H - 1, W, 1, C.line);
      const left = Math.max(0, Math.floor(ROUND_TIME - elapsed + 0.999));
      text(ctx, 'ATP ' + Math.floor(atp), 4, 3, { color: C.gold });
      text(ctx, 'MADE ' + Math.floor(made), 160, 3, { color: C.mint, align: 'center' });
      text(ctx, 'TIME ' + (state === 'title' ? ROUND_TIME : left), W - 4, 3, {
        color: state === 'play' && left <= 10 ? C.red : C.white,
        align: 'right',
      });
    }

    function draw() {
      rect(ctx, 0, 0, W, H, C.night);
      for (const f of flecks) rect(ctx, f.x, f.y, 3, 2, C.panel);
      for (const s of specks) {
        const x = Math.round(s.x);
        const y = Math.round(s.y + Math.sin(t + s.ph) * 3);
        rect(ctx, x + 1, y, 4, 1, C.brown);
        rect(ctx, x, y + 1, 6, 2, C.brown);
        rect(ctx, x + 1, y + 3, 4, 1, C.brown);
      }

      for (const p of pathogens) {
        const bob = Math.round(Math.sin(t * 5 + p.ph));
        const w = p.look.rows[0].length * 2;
        const h = p.look.rows.length * 2;
        sprite(ctx, p.look.rows, p.x - w / 2, p.y - h / 2 + bob, { a: p.look.color, b: C.ink }, 2);
      }
      drawCell();
      zaps.forEach(drawZap);
      for (const b of bits) rect(ctx, b.x, b.y, 2, 2, b.color);
      for (const f of floats) {
        const half = f.str.length * 4;
        const x = clamp(f.x, half + 2, W - half - 2);
        const y = clamp(f.y, HUD_H + 2, H - 10);
        text(ctx, f.str, x + 1, y + 1, { color: C.ink, align: 'center' });
        text(ctx, f.str, x, y, { color: f.color, align: 'center' });
      }
      if (flash > 0) {
        ctx.globalAlpha = Math.min(0.3, flash);
        rect(ctx, 0, HUD_H, W, H - HUD_H, C.red);
        ctx.globalAlpha = 1;
      }

      for (let i = 0; i < 3; i++) drawButton(i);
      drawHud();

      if (state === 'title') {
        overlay(ctx, 'CELL SURGE', [
          'TAP THE CELL FOR ATP',
          'BUY UPGRADES, POP VIRUSES',
          'BEST ' + bestScore,
          'CLICK / TAP TO START',
        ], t);
      } else if (state === 'over') {
        const lines = ['SCORE ' + Math.floor(made), 'BEST ' + bestScore];
        if (newBest) lines.push('NEW BEST!');
        lines.push('CLICK / TAP TO PLAY AGAIN');
        overlay(ctx, 'ROUND OVER', lines, t);
      }
    }

    const stopLoop = loop(update, draw);
    return function stop() {
      stopLoop();
      L.off();
    };
  },
};
