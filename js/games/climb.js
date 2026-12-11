// SEND IT - endless pixel rock climb. Pick the lane of the next hold before your stamina runs out.
import {
  W, H, C, text, rect, sprite, pointerPos, rand, randInt, pick, clamp,
  loop, listeners, best, saveBest, overlay, sfx,
} from './kit.js';

// ---- layout / tuning constants ----
const WALL_X = 91;          // left edge of the wall
const WALL_W = 138;         // wall width (3 lanes of 46px)
const LANE_W = WALL_W / 3;
const ROW_H = 26;           // px between holds
const BASE_Y = 132;         // screen y of the current hold
const HUD_H = 14;
const TWEEN_TIME = 0.08;    // seconds for a climb move
const MAX_STAMINA = 100;
const GRAB_GAIN = 7;
const CHALK_GAIN = 28;
const SLIP_COST = 14;
const OVER_DELAY = 0.6;
const METERS_PER_ROW = 2;

const laneX = (lane) => WALL_X + LANE_W * lane + LANE_W / 2;
const ease = (t) => t * (2 - t);

// Sky / mountain tones, day -> dusk -> night.
const SKY = [C.blue, C.purple, C.panel, C.night];
const FAR_MTN = [C.dim, C.grey, C.line, C.line];
const NEAR_MTN = [C.teal, C.grey, C.panel, C.ink];
const HOLD_COLORS = [C.red, C.orange, C.mint, C.pink, C.blue, C.purple, C.gold];

// ---- pixel art ----
const CLIMBER = [
  '....rrrr....',
  '...rrrrrr...',
  '...rrrrrr...',
  '..t.tttt....',
  '..t.tktk....',
  '..tbbbbbb...',
  '...bbbbbbt..',
  '...bbbbbbt..',
  '...oooooo...',
  '...bbbbbb...',
  '...kk..kk...',
  '...kk..kk...',
  '...kk..kk...',
  '...kk..kk...',
  '..kkk..kkk..',
  '..kkk..kkk..',
];
const CLIMBER_FLIPPED = CLIMBER.map((row) => [...row].reverse().join(''));
const CLIMBER_COLORS = { r: C.red, t: C.tan, k: C.ink, b: C.blue, o: C.orange };

const HOLD = [
  '..aaaaaa..',
  '.abbbbbba.',
  'abbbbbbbba',
  '.aaaaaaaa.',
];
const CHALK = ['.ttt.', '.www.', 'wwwww', 'wwgww', 'wwwww', '.www.'];
const CHALK_COLORS = { t: C.tan, w: C.white, g: C.grey };
const BIRD_A = ['k...k', '.k.k.', '..k..'];
const BIRD_B = ['.....', 'kkkkk', '..k..'];

// Cheap deterministic hash for the rock texture.
function hash(a, b) {
  let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

// Rolling hills profile used for the parallax mountains.
function ridge(x, period, amp, phase) {
  const u = (((x + phase) / period) % 1 + 1) % 1;
  const tri = u < 0.5 ? u * 2 : (1 - u) * 2;
  return Math.round(amp * (0.55 * tri + 0.45 * Math.abs(Math.sin((x + phase) / (period * 0.37)))));
}

export default {
  id: 'climb',
  title: 'SEND IT',
  controls: 'TAP THE NEXT HOLD (OR PRESS A/W/D) TO GRAB IT',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const L = listeners();

    // All state lives here so every start() is independent.
    const stars = Array.from({ length: 24 }, () => ({ x: randInt(0, W - 1), y: randInt(16, 100) }));
    const birds = [];
    const particles = [];
    let birdTimer = rand(3, 7);
    let clock = 0;
    let mode = 'title'; // title | play | fall | over
    let run = newRun();
    let result = { height: 0, best: best('climb'), isNew: false };

    function newRun() {
      return {
        holds: [{ lane: 1, color: C.tan, chalk: false }],
        row: 0,
        tween: 1,           // 0..1 progress of the current climb move, 1 = idle
        queued: null,       // at most one buffered lane press
        flip: false,        // alternates which hand is raised
        stamina: MAX_STAMINA,
        started: false,     // stamina only drains after the first move
        slipT: 0,
        shakeT: 0,
        fallY: 0,
        fallVY: 0,
        fallT: 0,
        overT: 0,
      };
    }

    function holdAt(r) {
      const holds = run.holds;
      while (holds.length <= r + 6) {
        holds.push({ lane: randInt(0, 2), color: pick(HOLD_COLORS), chalk: holds.length > 2 && Math.random() < 0.12 });
      }
      return holds[r];
    }

    const heightM = () => run.row * METERS_PER_ROW;

    function puff(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        particles.push({ x, y, vx: rand(-40, 40), vy: rand(-50, -5), life: rand(0.25, 0.5), color });
      }
    }

    function begin() {
      run = newRun();
      mode = 'play';
    }

    function beginFall() {
      mode = 'fall';
      run.stamina = 0;
      run.queued = null;
      run.shakeT = 0.25;
      run.fallT = 0;
      sfx('fall');
    }

    function attempt(lane) {
      const next = holdAt(run.row + 1);
      if (lane === next.lane) {
        run.row++;
        run.tween = 0;
        run.flip = !run.flip;
        let gain = GRAB_GAIN;
        if (next.chalk) {
          gain += CHALK_GAIN;
          next.chalk = false;
          puff(laneX(lane), BASE_Y - ROW_H, C.white, 10);
        }
        run.stamina = Math.min(MAX_STAMINA, run.stamina + gain);
        sfx('good');
      } else {
        run.slipT = 0.3;
        run.shakeT = 0.25;
        run.stamina -= SLIP_COST;
        sfx('bad');
        puff(laneX(holdAt(run.row).lane), BASE_Y, C.tan, 6);
        if (run.stamina <= 0) beginFall();
      }
    }

    function press(lane) {
      if (mode !== 'play') return;
      run.started = true;
      if (run.tween < 1) {
        if (run.queued === null) run.queued = lane; // buffer one input during the move
      } else {
        attempt(lane);
      }
    }

    function finishRun() {
      const h = heightM();
      const isNew = saveBest('climb', h);
      result = { height: h, best: best('climb'), isNew };
      sfx(isNew ? 'best' : 'over');
      mode = 'over';
      run.overT = 0;
    }

    // ---- input ----
    const KEY_LANE = { ArrowLeft: 0, a: 0, A: 0, ArrowUp: 1, w: 1, W: 1, ArrowRight: 2, d: 2, D: 2 };

    function onPointer(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      if (mode === 'title') return begin();
      if (mode === 'over') {
        if (run.overT >= OVER_DELAY) begin();
        return;
      }
      const p = pointerPos(canvas, e);
      // map the tap onto the wall's lanes; taps beside the wall go to the nearest side lane
      press(clamp(Math.floor((p.x - WALL_X) / LANE_W), 0, 2));
    }

    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (mode === 'title') begin();
        else if (mode === 'over' && run.overT >= OVER_DELAY) begin();
        return;
      }
      if (!(e.key in KEY_LANE)) return;
      e.preventDefault();
      if (!e.repeat) press(KEY_LANE[e.key]);
    }

    L.on(canvas, 'pointerdown', onPointer);
    L.on(window, 'keydown', onKey);

    // ---- update ----
    function update(dt) {
      clock += dt;
      updateAmbient(dt);

      if (mode === 'play') {
        if (run.tween < 1) {
          run.tween = Math.min(1, run.tween + dt / TWEEN_TIME);
          if (run.tween >= 1 && run.queued !== null) {
            const q = run.queued;
            run.queued = null;
            attempt(q);
          }
        }
        if (run.started && mode === 'play') {
          run.stamina -= (8 + heightM() * 0.2) * dt; // harder the higher you go
          if (run.stamina <= 0) beginFall();
        }
      } else if (mode === 'fall') {
        run.fallT += dt;
        run.fallVY += 520 * dt;
        run.fallY += run.fallVY * dt;
        if (run.fallT >= 0.9) finishRun();
      } else if (mode === 'over') {
        run.overT += dt;
      }

      run.slipT = Math.max(0, run.slipT - dt);
      run.shakeT = Math.max(0, run.shakeT - dt);
    }

    function updateAmbient(dt) {
      birdTimer -= dt;
      if (birdTimer <= 0) {
        birdTimer = rand(6, 14);
        const fromLeft = Math.random() < 0.5;
        birds.push({ x: fromLeft ? -8 : W + 8, y: rand(22, 90), v: (fromLeft ? 1 : -1) * rand(18, 32) });
      }
      for (let i = birds.length - 1; i >= 0; i--) {
        birds[i].x += birds[i].v * dt;
        if (birds[i].x < -12 || birds[i].x > W + 12) birds.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        p.vy += 160 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    }

    // ---- drawing ----
    // Smoothed row position of the camera, including the climb tween.
    const camRow = () => (run.tween < 1 ? run.row - 1 + ease(run.tween) : run.row);

    function drawBackdrop(camPx, tone) {
      // Sky bands step through the palette as the tone moves from day to night.
      for (let j = 0; j < 18; j++) {
        const v = tone + 0.6 * (1 - j / 17);
        rect(ctx, 0, j * 10, W, 10, SKY[Math.min(SKY.length - 1, Math.floor(v))]);
      }
      const stage = Math.min(3, Math.floor(tone * 1.25));
      if (stage >= 2) {
        const col = stage === 2 ? C.dim : C.white;
        stars.forEach((s) => rect(ctx, s.x, s.y, 1, 1, col));
      }
      const farBase = 112 + Math.min(camPx * 0.05, 40);
      const nearBase = 146 + Math.min(camPx * 0.12, 40);
      for (let x = 0; x < W; x += 4) {
        const ft = Math.round(farBase - ridge(x, 90, 36, camPx * 0.03));
        rect(ctx, x, ft, 4, H - ft, FAR_MTN[stage]);
      }
      for (let x = 0; x < W; x += 4) {
        const nt = Math.round(nearBase - ridge(x, 60, 26, 40 + camPx * 0.06));
        rect(ctx, x, nt, 4, H - nt, NEAR_MTN[stage]);
      }
      const birdCol = stage < 2 ? C.ink : C.dim;
      const frameRows = Math.floor(clock * 5) % 2 ? BIRD_A : BIRD_B;
      birds.forEach((b) => sprite(ctx, frameRows, b.x, b.y, { k: birdCol }));
    }

    function drawWall(off) {
      rect(ctx, WALL_X - 2, 0, WALL_W + 4, H, C.ink);
      rect(ctx, WALL_X, 0, WALL_W, H, C.brown);
      // Rock texture: 6px cells anchored to the world so it scrolls with the climb.
      const top = Math.floor((BASE_Y + off - H) / 6) - 1;
      const bottom = Math.ceil((BASE_Y + off - HUD_H) / 6) + 1;
      for (let cr = top; cr <= bottom; cr++) {
        const cy = BASE_Y + off - (cr + 1) * 6;
        for (let cx = 0; cx < Math.ceil(WALL_W / 6); cx++) {
          const h = hash(cx, cr);
          const x = WALL_X + cx * 6 + ((h >> 8) % 3);
          const y = cy + ((h >> 12) % 3);
          const k = h % 12;
          if (k === 0) rect(ctx, x, y, 2, 2, C.tan);
          else if (k === 1) rect(ctx, x, y, 4, 1, C.night);
          else if (k === 2) rect(ctx, x, y, 3, 2, C.grey);
          else if (k === 3) rect(ctx, x, y, 1, 3, C.night);
        }
      }
      rect(ctx, WALL_X, 0, 1, H, C.night);
      rect(ctx, WALL_X + WALL_W - 1, 0, 1, H, C.night);
    }

    function drawMarkers(cam) {
      const first = Math.max(5, Math.floor(cam) - 2);
      for (let r = first - (first % 5); r < cam + 6; r += 5) {
        if (r < 5) continue;
        const y = Math.round(BASE_Y - (r - cam) * ROW_H);
        if (y < 22 || y > H - 6) continue;
        rect(ctx, WALL_X - 6, y, 4, 1, C.white);
        rect(ctx, WALL_X + WALL_W + 2, y, 4, 1, C.white);
        text(ctx, `${r * METERS_PER_ROW}M`, WALL_X - 8, y - 4, { color: C.white, align: 'right' });
      }
    }

    function drawHolds(cam) {
      const lo = Math.max(1, Math.floor(cam) - 1);
      for (let r = lo; r <= run.row + 5; r++) {
        const hold = holdAt(r);
        const y = Math.round(BASE_Y - (r - cam) * ROW_H);
        if (y < HUD_H + 4 || y > H + 6) continue;
        const x = laneX(hold.lane);
        sprite(ctx, HOLD, x - 5, y - 2, { a: C.ink, b: hold.color });
        if (hold.chalk) sprite(ctx, CHALK, x - 2, y - 10, CHALK_COLORS);
      }
    }

    function drawClimber(cam) {
      let x = laneX(run.holds[run.row].lane);
      if (run.tween < 1) {
        const from = laneX(run.holds[run.row - 1].lane);
        x = from + (x - from) * ease(run.tween);
      }
      let dx = 0;
      let dy = 0;
      if (run.slipT > 0) {
        const k = run.slipT / 0.3;
        dx = Math.round(Math.sin(run.slipT * 70) * 2 * k);
        dy = Math.round(3 * k);
      }
      let flip = run.flip;
      if (mode === 'fall') flip = Math.floor(run.fallT * 12) % 2 === 0; // flailing
      sprite(ctx, flip ? CLIMBER_FLIPPED : CLIMBER, x - 6 + dx, BASE_Y - 14 + dy + run.fallY, CLIMBER_COLORS);
    }

    function drawGround(off) {
      const gy = BASE_Y + 12 + off;
      if (gy >= H) return;
      rect(ctx, 0, gy, W, H - gy, C.brown);
      rect(ctx, 0, gy, W, 3, C.green);
      rect(ctx, 0, gy + 3, W, 2, C.teal);
    }

    function drawHud() {
      rect(ctx, 0, 0, W, HUD_H, C.ink);
      rect(ctx, 0, HUD_H, W, 1, C.line);
      text(ctx, `${heightM()}M`, 4, 3, { color: C.gold });
      const pct = clamp(run.stamina / MAX_STAMINA, 0, 1);
      const low = pct < 0.25 && Math.floor(clock * 6) % 2 === 0;
      const barCol = low ? C.white : pct > 0.5 ? C.mint : pct > 0.25 ? C.gold : C.red;
      rect(ctx, 100, 3, 110, 8, C.line);
      rect(ctx, 101, 4, 108, 6, C.night);
      rect(ctx, 101, 4, Math.round(108 * pct), 6, barCol);
      text(ctx, `BEST ${Math.max(best('climb'), heightM())}`, W - 4, 3, { color: C.dim, align: 'right' });
    }

    function draw() {
      const cam = camRow();
      const off = Math.round(cam * ROW_H);
      const tone = clamp(heightM() / 100, 0, 1) * 2.4;
      drawBackdrop(off, tone);

      // Screen shake applies to the world, not the HUD.
      ctx.save();
      if (run.shakeT > 0) ctx.translate(randInt(-1, 1), randInt(-1, 1));
      drawWall(off);
      drawMarkers(cam);
      drawHolds(cam);
      drawClimber(cam);
      drawGround(off);
      particles.forEach((p) => rect(ctx, p.x, p.y, 2, 2, p.color));
      ctx.restore();

      drawHud();

      if (mode === 'title') {
        overlay(ctx, 'SEND IT', [
          'PICK THE LANE OF THE NEXT HOLD',
          'GRAB CHALK BAGS FOR STAMINA',
          `BEST ${best('climb')}`,
          'CLICK / TAP TO START',
        ], clock);
      } else if (mode === 'over') {
        const lines = [`HEIGHT ${result.height} M`, `BEST ${result.best}`];
        if (result.isNew) lines.push('NEW BEST!');
        lines.push('CLICK / TAP TO PLAY AGAIN');
        overlay(ctx, 'FELL!', lines, clock, C.red);
      }
    }

    const stopLoop = loop(update, draw);
    return function stop() {
      stopLoop();
      L.off();
    };
  },
};
