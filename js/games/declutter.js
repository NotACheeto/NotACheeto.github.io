// DECLUTTER DASH: tap the clutter the Taskit coach asks for before time or space runs out.
import {
  W, H, C, text, rect, frame, sprite, pointerPos, rand, randInt, pick, clamp,
  loop, listeners, best, saveBest, overlay, sfx,
} from './kit.js';

const ID = 'declutter';
const HUD_H = 14;          // top strip
const BAR_Y = 164;         // coach step bar starts here
const CELL = 14;           // item hit box (sprites are drawn inside it)
const MAX_CLUTTER = 18;
const START_TIME = 45;
const RIGHT_ANSWER_BONUS = 5;   // seconds for finishing a step
const WRONG_PENALTY = 2;        // seconds for tapping the wrong type

// Furniture tops where clutter can sit: items stand with their bottom edge on `y`.
const SURFACES = [
  { x0: 14, x1: 92, y: 76 },    // bed
  { x0: 120, x1: 198, y: 70 },  // desk
  { x0: 236, x1: 308, y: 44 },  // shelf, upper board
  { x0: 236, x1: 308, y: 70 },  // shelf, lower board
];
const FLOOR_BOTTOM_MIN = 114;
const FLOOR_BOTTOM_MAX = 160;

const TYPES = [
  {
    name: 'SOCK', plural: 'SOCKS',
    colors: { a: C.pink, b: C.white },
    rows: [
      '..aaaa......',
      '..abba......',
      '..aaaa......',
      '..abba......',
      '..aaaa......',
      '..aaaa......',
      '..aaaa......',
      '.aaaaaaaa...',
      'aaaaaaaaaa..',
      'aaaaaaaaaa..',
      '.aaaaaaaa...',
    ],
  },
  {
    name: 'MUG', plural: 'MUGS',
    colors: { a: C.orange, b: C.gold, c: C.brown },
    rows: [
      '.cccccccc..',
      '.abbbbbba..',
      '.aaaaaaaaaa',
      '.aaaaaaaa.a',
      '.aaaaaaaa.a',
      '.aaaaaaaaaa',
      '.aaaaaaaa..',
      '.aaaaaaaa..',
      '..aaaaaa...',
    ],
  },
  {
    name: 'BOOK', plural: 'BOOKS',
    colors: { a: C.green, k: C.teal, w: C.white },
    rows: [
      'kkkkkkkkkkk.',
      'kaaaaaaaaaw.',
      'kaaaaaaaaaw.',
      'kaawwwwaaaw.',
      'kaaaaaaaaaw.',
      'kaaaaaaaaaw.',
      'kkkkkkkkkkk.',
    ],
  },
  {
    name: 'BOX', plural: 'BOXES',
    colors: { a: C.tan, b: C.brown, w: C.white },
    rows: [
      'bbbbbbbbbbbb',
      'baaaawwaaaab',
      'baaaawwaaaab',
      'baaaaaaaaaab',
      'baaaaaaaaaab',
      'baaaaaaaaaab',
      'baaaaaaaaaab',
      'baaaaaaaaaab',
      'bbbbbbbbbbbb',
    ],
  },
  {
    name: 'PAPER', plural: 'PAPERS',
    colors: { w: C.white, l: C.blue, d: C.dim },
    rows: [
      '.wwwwwwww.',
      '.wllllllw.',
      '.wwwwwwww.',
      '.wllllllw.',
      '.wwwwwwww.',
      '.wlllllww.',
      '.wwwwwwwd.',
      '.wllllwdd.',
      '.wwwwwwd..',
      '.wwwwwd...',
    ],
  },
];
// Same silhouettes, all red: used for the wrong-tap flash.
const FLASH_COLORS = TYPES.map((t) =>
  Object.fromEntries(Object.keys(t.colors).map((k) => [k, C.red])));

export default {
  id: ID,
  title: 'DECLUTTER DASH',
  controls: 'CLICK / TAP the clutter the coach asks for. SPACE starts.',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const ev = listeners();

    let mode = 'title';        // 'title' | 'play' | 'over'
    let clock = 0;             // free-running seconds, for blinking
    let overT = 0;             // seconds since game over (input delay)
    let overHeading = '';
    let isNewBest = false;
    let finalScore = 0;

    let items = [];
    let bits = [];             // pop particles
    let floats = [];           // floating score text
    let step = { type: 0, need: 1, done: 0 };
    let lastStepType = -1;
    let timeLeft = START_TIME;
    let elapsed = 0;
    let spawnIn = 1.5;
    let cleared = 0;
    let steps = 0;
    let stepFlash = 0;
    let hover = null;

    const score = () => cleared * 10 + steps * 25;

    // ---- item placement -------------------------------------------------
    function placeItem(type) {
      for (let tries = 0; tries < 40; tries++) {
        let x;
        let y;
        if (Math.random() < 0.55) {
          x = randInt(4, W - 4 - CELL);
          y = randInt(FLOOR_BOTTOM_MIN, FLOOR_BOTTOM_MAX) - CELL;
        } else {
          const s = pick(SURFACES);
          x = randInt(s.x0, s.x1 - CELL);
          y = s.y - CELL;
        }
        const clash = items.some((o) =>
          x < o.x + CELL + 2 && o.x < x + CELL + 2 && y < o.y + CELL + 2 && o.y < y + CELL + 2);
        if (clash) continue;
        const it = {
          type, x, y,
          // fake detection confidence, shown as .93: high when the item is what the
          // coach asked for, low otherwise (like a detector prompted with that word)
          confHi: randInt(86, 99),
          confLo: randInt(12, 45),
          shake: 0, flash: 0, detect: 0,
        };
        items.push(it);
        return it;
      }
      return null; // no free spot found
    }

    // Coach picks the next step from types in the room, topping up if needed.
    function newStep() {
      const counts = TYPES.map((_, i) => items.filter((o) => o.type === i).length);
      const present = counts.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
      const fresh = present.filter((i) => i !== lastStepType);
      const pool = fresh.length ? fresh : (present.length ? present : TYPES.map((_, i) => i));
      const type = pick(pool);
      const want = randInt(2, 4);
      let have = counts[type];
      while (have < want && items.length < MAX_CLUTTER - 1) {
        if (!placeItem(type)) break;
        have++;
      }
      lastStepType = type;
      step = { type, need: Math.max(1, Math.min(want, have)), done: 0 };
    }

    function reset() {
      items = [];
      bits = [];
      floats = [];
      timeLeft = START_TIME;
      elapsed = 0;
      spawnIn = 1.5;
      cleared = 0;
      steps = 0;
      stepFlash = 0;
      hover = null;
      lastStepType = -1;
      for (let i = 0; i < 8; i++) placeItem(randInt(0, TYPES.length - 1));
      newStep();
    }

    function startGame() {
      reset();
      mode = 'play';
    }

    function endGame(heading) {
      mode = 'over';
      overT = 0;
      overHeading = heading;
      finalScore = score();
      isNewBest = saveBest(ID, finalScore);
      sfx(isNewBest ? 'best' : 'over');
      hover = null;
    }

    // ---- input ----------------------------------------------------------
    // Nearest item whose (slightly padded) box contains the point.
    function hitTest(px, py) {
      let found = null;
      let bestDist = Infinity;
      for (const it of items) {
        if (px < it.x - 2 || px >= it.x + CELL + 2 || py < it.y - 2 || py >= it.y + CELL + 2) continue;
        const d = Math.hypot(px - (it.x + CELL / 2), py - (it.y + CELL / 2));
        if (d < bestDist) {
          bestDist = d;
          found = it;
        }
      }
      return found;
    }

    function tapItem(it) {
      it.detect = 0.5; // flash the detection box (the touch version of hover)
      const cx = it.x + CELL / 2;
      const cy = it.y + CELL / 2;
      if (it.type === step.type) {
        items.splice(items.indexOf(it), 1);
        if (hover === it) hover = null;
        cleared++;
        sfx('good');
        floats.push({ x: cx, y: it.y - 2, str: '+10', color: C.gold, life: 0.8 });
        const colors = Object.values(TYPES[it.type].colors);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + rand(-0.3, 0.3);
          const sp = rand(30, 60);
          bits.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: pick(colors), life: 0.35 });
        }
        step.done++;
        if (step.done >= step.need) {
          steps++;
          timeLeft += RIGHT_ANSWER_BONUS;
          stepFlash = 0.7;
          sfx('step');
          floats.push({ x: 120, y: HUD_H + 2, str: '+' + RIGHT_ANSWER_BONUS + 's', color: C.mint, life: 1.0 });
          newStep();
        }
      } else {
        timeLeft -= WRONG_PENALTY;
        sfx('bad');
        it.shake = 0.35;
        it.flash = 0.35;
        floats.push({ x: cx, y: it.y - 2, str: '-' + WRONG_PENALTY + 's', color: C.red, life: 0.8 });
      }
    }

    function onPointerDown(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      if (mode === 'title') {
        startGame();
      } else if (mode === 'over') {
        if (overT > 0.6) startGame();
      } else {
        const p = pointerPos(canvas, e);
        const it = hitTest(p.x, p.y);
        if (it) tapItem(it);
      }
    }

    function onPointerMove(e) {
      if (mode !== 'play') return;
      const p = pointerPos(canvas, e);
      hover = hitTest(p.x, p.y);
    }

    function onPointerUp(e) {
      if (e.pointerType === 'touch') hover = null;
    }

    function onKeyDown(e) {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      if (mode === 'title') startGame();
      else if (mode === 'over' && overT > 0.6) startGame();
    }

    ev.on(canvas, 'pointerdown', onPointerDown);
    ev.on(canvas, 'pointermove', onPointerMove);
    ev.on(canvas, 'pointerup', onPointerUp);
    ev.on(canvas, 'pointercancel', onPointerUp);
    ev.on(canvas, 'pointerleave', () => { hover = null; });
    ev.on(window, 'keydown', onKeyDown);

    // ---- update ---------------------------------------------------------
    function tickEffects(dt) {
      for (const it of items) {
        it.shake = Math.max(0, it.shake - dt);
        it.flash = Math.max(0, it.flash - dt);
        it.detect = Math.max(0, it.detect - dt);
      }
      for (const b of bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
      }
      bits = bits.filter((b) => b.life > 0);
      for (const f of floats) {
        f.y -= 18 * dt;
        f.life -= dt;
      }
      floats = floats.filter((f) => f.life > 0);
      stepFlash = Math.max(0, stepFlash - dt);
    }

    function update(dt) {
      clock += dt;
      if (mode === 'over') overT += dt;
      if (mode !== 'play') {
        tickEffects(dt);
        return;
      }
      elapsed += dt;
      timeLeft -= dt;
      spawnIn -= dt;
      if (spawnIn <= 0) {
        placeItem(randInt(0, TYPES.length - 1));
        // Spawn gap shrinks as the game goes on.
        spawnIn = Math.max(0.5, 1.7 - elapsed * 0.012) * rand(0.8, 1.2);
      }
      tickEffects(dt);
      if (items.length >= MAX_CLUTTER) endGame('TOO MESSY!');
      else if (timeLeft <= 0) {
        timeLeft = 0;
        endGame('TIME UP!');
      }
    }

    // ---- drawing --------------------------------------------------------
    function drawRoom() {
      // Wall, baseboard, floor with plank lines.
      rect(ctx, 0, HUD_H, W, 84, C.panel);
      rect(ctx, 0, 98, W, 3, C.line);
      rect(ctx, 0, 101, W, BAR_Y - 101, C.night);
      for (let y = 114; y < BAR_Y; y += 14) rect(ctx, 0, y, W, 1, C.panel);
      // Poster.
      rect(ctx, 140, 22, 40, 30, C.line);
      rect(ctx, 142, 24, 36, 26, C.night);
      rect(ctx, 150, 40, 8, 8, C.grey);
      rect(ctx, 160, 32, 10, 16, C.grey);
      // Bed.
      rect(ctx, 8, 60, 6, 44, C.grey);
      rect(ctx, 14, 76, 82, 12, C.line);
      rect(ctx, 34, 76, 62, 12, C.grey);
      rect(ctx, 16, 76, 14, 3, C.dim);
      rect(ctx, 14, 88, 82, 6, C.grey);
      rect(ctx, 14, 94, 4, 10, C.grey);
      rect(ctx, 92, 94, 4, 10, C.grey);
      rect(ctx, 92, 70, 4, 18, C.grey);
      // Desk.
      rect(ctx, 118, 70, 84, 4, C.grey);
      rect(ctx, 120, 74, 4, 30, C.line);
      rect(ctx, 196, 74, 4, 30, C.line);
      rect(ctx, 150, 74, 40, 14, C.line);
      rect(ctx, 166, 80, 8, 2, C.grey);
      // Shelf.
      rect(ctx, 232, 24, 80, 58, C.night);
      rect(ctx, 232, 24, 2, 58, C.line);
      rect(ctx, 310, 24, 2, 58, C.line);
      rect(ctx, 232, 24, 80, 2, C.line);
      rect(ctx, 232, 44, 80, 2, C.grey);
      rect(ctx, 232, 70, 80, 2, C.grey);
      rect(ctx, 232, 80, 80, 2, C.line);
    }

    function drawItem(it) {
      const rows = TYPES[it.type].rows;
      const colors = it.flash > 0 ? FLASH_COLORS[it.type] : TYPES[it.type].colors;
      const sx = it.shake > 0 ? Math.round(Math.sin(clock * 70) * 2) : 0;
      rect(ctx, it.x + 1, it.y + CELL, CELL - 2, 1, C.ink); // ground shadow
      sprite(ctx, rows, it.x + sx + Math.floor((CELL - rows[0].length) / 2), it.y + CELL - rows.length, colors);
    }

    function drawDetection(it) {
      frame(ctx, it.x - 1, it.y - 1, CELL + 2, CELL + 2, C.mint);
      const wanted = step && it.type === step.type;
      const label = TYPES[it.type].name + ' .' + (wanted ? it.confHi : it.confLo);
      const w = label.length * 8;
      const lx = clamp(it.x + CELL / 2 - w / 2, 2, W - w - 2);
      const ly = it.y - 12 >= HUD_H + 1 ? it.y - 12 : it.y + CELL + 3;
      rect(ctx, lx - 1, ly - 1, w + 2, 10, C.ink);
      text(ctx, label, lx, ly, { color: C.mint });
    }

    function drawHud() {
      rect(ctx, 0, 0, W, HUD_H, C.ink);
      rect(ctx, 0, HUD_H - 1, W, 1, C.line);
      text(ctx, 'SCORE ' + score(), 4, 3);
      const low = mode === 'play' && timeLeft < 10;
      const blinkOff = low && Math.floor(clock * 4) % 2 === 1;
      text(ctx, 'TIME ' + Math.ceil(timeLeft), 100, 3, { color: blinkOff ? C.white : (low ? C.red : C.gold) });
      text(ctx, 'CLUTTER', 164, 3, { color: C.dim });
      const ratio = clamp(items.length / MAX_CLUTTER, 0, 1);
      rect(ctx, 224, 3, 92, 8, C.night);
      rect(ctx, 225, 4, Math.round(90 * ratio), 6, ratio > 0.8 ? C.red : (ratio > 0.55 ? C.gold : C.mint));
      frame(ctx, 224, 3, 92, 8, C.line);
    }

    function drawStepBar() {
      rect(ctx, 0, BAR_Y, W, H - BAR_Y, stepFlash > 0 ? C.teal : C.panel);
      rect(ctx, 0, BAR_Y, W, 1, C.line);
      const t = TYPES[step.type];
      const noun = step.need === 1 ? t.name : t.plural;
      const msg = 'STEP ' + (steps + 1) + ': GRAB ' + step.need + ' ' + noun + '  ' + step.done + '/' + step.need;
      text(ctx, msg, 6, BAR_Y + 4, { color: stepFlash > 0 ? C.ink : C.white });
      // Little icon of the wanted type on the right.
      const rows = t.rows;
      rect(ctx, W - 22, BAR_Y + 2, 18, 12, C.night);
      sprite(ctx, rows, W - 22 + Math.floor((18 - rows[0].length) / 2), BAR_Y + 2 + Math.floor((12 - rows.length) / 2), t.colors);
    }

    function draw() {
      drawRoom();
      for (const it of items) drawItem(it);
      if (mode === 'play') {
        for (const it of items) if (it === hover || it.detect > 0) drawDetection(it);
      }
      for (const b of bits) rect(ctx, b.x, b.y, 2, 2, b.color);
      for (const f of floats) {
        text(ctx, f.str, clamp(f.x, 16, W - 16), Math.max(HUD_H + 1, f.y), { color: f.color, align: 'center' });
      }
      drawHud();
      drawStepBar();

      if (mode === 'title') {
        overlay(ctx, 'DECLUTTER DASH', [
          'CLEAR WHAT THE COACH ASKS FOR',
          'WRONG TAPS COST TIME',
          'BEST ' + best(ID),
          'CLICK / TAP TO START',
        ], clock);
      } else if (mode === 'over') {
        const lines = ['SCORE ' + finalScore, 'BEST ' + best(ID)];
        if (isNewBest) lines.push('NEW BEST!');
        lines.push('CLICK / TAP TO PLAY AGAIN');
        overlay(ctx, overHeading, lines, clock, C.red);
      }
    }

    reset();
    const stopLoop = loop(update, draw);
    return function stop() {
      stopLoop();
      ev.off();
    };
  },
};
