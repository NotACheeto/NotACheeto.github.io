// CHEETO CATCHER - the Warp zone's bonus game. Catch the puffs, dodge the broccoli.
import {
  W, H, C, text, rect, sprite, pointerPos, rand, clamp,
  loop, listeners, best, saveBest, overlay, sfx,
} from './kit.js';

const ID = 'catch';
const HUD_H = 14;
const BOWL_W = 34;
const BOWL_Y = H - 22;
const LIVES = 3;
const OVER_DELAY = 0.6;

const PUFF = ['..oo....', '.oooo.o.', 'oooooooo', '.oyooooo', 'oooooyo.', '.oooooo.', '..oo.oo.', '........'];
const BROC = ['..gggg..', '.gGggGg.', 'gggGgggg', '.gggggg.', '...ss...', '...ss...', '..ssss..', '........'];
const BOWL = [
  'b................................b',
  'bb..............................bb',
  '.bbwwwwwwwwwwwwwwwwwwwwwwwwwwwwbb.',
  '..bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb..',
  '...bbbbbbbbbbbbbbbbbbbbbbbbbbbb...',
  '.....bbbbbbbbbbbbbbbbbbbbbbbb.....',
];
const KINDS = {
  puff: { rows: PUFF, colors: { o: C.orange, y: C.gold }, points: 1 },
  gold: { rows: PUFF, colors: { o: C.gold, y: C.white }, points: 5 },
  broc: { rows: BROC, colors: { g: C.green, G: C.teal, s: C.tan }, points: 0 },
};

export default {
  id: ID,
  title: 'CHEETO CATCHER',
  controls: 'MOVE THE BOWL WITH THE MOUSE, A FINGER, OR A/D AND THE ARROW KEYS. CATCH PUFFS, DODGE BROCCOLI.',
  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const L = listeners();

    let mode = 'title'; // title | play | over
    let clock = 0;
    let overT = 0;
    let bowlX = W / 2;
    let targetX = W / 2;
    let keyDir = 0;
    let items = [];
    let floats = [];
    let score = 0;
    let lives = LIVES;
    let combo = 0;
    let elapsed = 0;
    let spawnT = 0;
    let shake = 0;
    let isNewBest = false;

    function begin() {
      mode = 'play';
      items = [];
      floats = [];
      score = 0;
      lives = LIVES;
      combo = 0;
      elapsed = 0;
      spawnT = 0.4;
      isNewBest = false;
    }

    function endGame() {
      mode = 'over';
      overT = 0;
      isNewBest = saveBest(ID, score);
      sfx(isNewBest ? 'best' : 'over');
    }

    const mult = () => (combo >= 20 ? 3 : combo >= 10 ? 2 : 1);

    function spawn() {
      const r = Math.random();
      const kind = r < 0.06 ? 'gold' : r < 0.06 + Math.min(0.32, 0.12 + elapsed * 0.004) ? 'broc' : 'puff';
      const speed = 46 + elapsed * 1.6 + rand(-6, 10);
      items.push({ kind, x: rand(8, W - 24), y: HUD_H - 16, vy: speed, spin: rand(-1, 1) });
    }

    // ---- input ----
    function onMove(e) {
      const p = pointerPos(canvas, e);
      targetX = clamp(p.x, BOWL_W / 2, W - BOWL_W / 2);
    }
    function onDown(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      onMove(e);
      if (mode === 'title') begin();
      else if (mode === 'over' && overT >= OVER_DELAY) begin();
    }
    const LEFT = new Set(['ArrowLeft', 'a', 'A']);
    const RIGHT = new Set(['ArrowRight', 'd', 'D']);
    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (mode === 'title') begin();
        else if (mode === 'over' && overT >= OVER_DELAY) begin();
        return;
      }
      if (LEFT.has(e.key)) { keyDir = -1; e.preventDefault(); }
      if (RIGHT.has(e.key)) { keyDir = 1; e.preventDefault(); }
    }
    function onKeyUp(e) {
      if ((LEFT.has(e.key) && keyDir < 0) || (RIGHT.has(e.key) && keyDir > 0)) keyDir = 0;
    }
    L.on(canvas, 'pointerdown', onDown);
    L.on(canvas, 'pointermove', onMove);
    L.on(window, 'keydown', onKeyDown);
    L.on(window, 'keyup', onKeyUp);

    // ---- update ----
    function update(dt) {
      clock += dt;
      shake = Math.max(0, shake - dt);
      floats = floats.filter((f) => (f.life -= dt) > 0);
      floats.forEach((f) => { f.y -= 18 * dt; });
      if (mode === 'over') { overT += dt; return; }
      if (mode !== 'play') return;

      elapsed += dt;
      if (keyDir) targetX = clamp(targetX + keyDir * 210 * dt, BOWL_W / 2, W - BOWL_W / 2);
      bowlX += (targetX - bowlX) * Math.min(1, dt * 18);

      spawnT -= dt;
      if (spawnT <= 0) {
        spawn();
        spawnT = Math.max(0.28, 0.85 - elapsed * 0.012) * rand(0.7, 1.2);
      }

      for (const it of items) {
        it.y += it.vy * dt;
        const cx = it.x + 8;
        const caught = it.y + 14 >= BOWL_Y && it.y + 8 <= BOWL_Y + 4 && Math.abs(cx - bowlX) < BOWL_W / 2 + 2;
        if (caught) {
          it.dead = true;
          if (it.kind === 'broc') {
            lives--;
            combo = 0;
            shake = 0.3;
            floats.push({ x: cx, y: BOWL_Y - 6, str: 'YUCK', color: C.green, life: 0.8 });
            sfx(lives <= 0 ? 'fall' : 'bad');
            if (lives <= 0) { endGame(); return; }
          } else {
            combo++;
            const pts = KINDS[it.kind].points * mult();
            score += pts;
            floats.push({ x: cx, y: BOWL_Y - 6, str: `+${pts}`, color: it.kind === 'gold' ? C.white : C.gold, life: 0.7 });
            sfx(it.kind === 'gold' ? 'step' : 'good');
            if (combo === 10 || combo === 20) floats.push({ x: W / 2, y: 40, str: `COMBO X${mult()}`, color: C.orange, life: 1.1 });
          }
        } else if (it.y > H) {
          it.dead = true;
          if (it.kind !== 'broc') combo = 0; // a missed puff breaks the combo
        }
      }
      items = items.filter((it) => !it.dead);
    }

    // ---- draw ----
    function draw() {
      const sx = shake > 0 ? Math.round(rand(-2, 2)) : 0;
      ctx.save();
      ctx.translate(sx, 0);
      // warp-zone backdrop: dark orange with a scrolling grid floor
      rect(ctx, -4, 0, W + 8, H, '#140900');
      ctx.fillStyle = '#2a1405';
      const off = (clock * 20) % 16;
      for (let y = 100 + off; y < H; y += 16) ctx.fillRect(0, Math.round(y), W, 1);
      for (let x = -160; x <= 480; x += 32) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + (x - W / 2) * 0.3, 100);
        ctx.lineTo(x, H);
        ctx.strokeStyle = '#2a1405';
        ctx.stroke();
      }

      for (const it of items) sprite(ctx, KINDS[it.kind].rows, Math.round(it.x), Math.round(it.y), KINDS[it.kind].colors, 2);
      sprite(ctx, BOWL, Math.round(bowlX - BOWL_W / 2), BOWL_Y, { b: C.blue, w: C.white }, 1);

      for (const f of floats) text(ctx, f.str, f.x, f.y, { color: f.color, align: 'center' });

      // HUD
      rect(ctx, -4, 0, W + 8, HUD_H, C.ink);
      text(ctx, `SCORE ${score}`, 4, 3, { color: C.gold });
      text(ctx, mult() > 1 ? `X${mult()}` : '', W / 2, 3, { color: C.orange, align: 'center' });
      for (let i = 0; i < LIVES; i++) sprite(ctx, PUFF, W - 12 - i * 11, 3, i < lives ? { o: C.orange, y: C.gold } : { o: C.grey, y: C.grey }, 1);
      ctx.restore();

      if (mode === 'title') {
        overlay(ctx, 'CHEETO CATCHER', ['CATCH PUFFS. GOLD ONES ARE +5.', 'BROCCOLI COSTS A LIFE.', `BEST ${best(ID)}`, 'CLICK / TAP TO START'], clock, C.orange);
      } else if (mode === 'over') {
        overlay(ctx, 'GAME OVER', [`SCORE ${score}`, isNewBest ? 'NEW BEST!' : `BEST ${best(ID)}`, 'CLICK / TAP TO PLAY AGAIN'], clock, C.red);
      }
    }

    const stop = loop(update, draw);
    return () => {
      stop();
      L.off();
    };
  },
};
