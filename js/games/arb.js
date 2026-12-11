// SPOT THE ARB: buy YES on Kalshi and NO on Polymarket one contract at a time.
// At the close every YES+NO pair pays $1.00; unpaired contracts pay nothing.
import {
  W, H, C, text, rect, frame, sprite, pointerPos, inside,
  rand, randInt, pick, clamp, loop, listeners, best, saveBest, overlay, sfx,
} from './kit.js';

const ID = 'arb';
const ROUND_SECONDS = 60;        // real seconds for the whole "15 MIN MARKET"
const MARKET_SECONDS = 15 * 60;  // what the HUD clock shows
const KILL_CENTS = -500;         // kill switch at -$5.00
const COOLDOWN = 0.25;           // per side, between buys
const GAME_OVER_LOCK = 0.6;
const HISTORY_LEN = 50;          // chart samples, one per 0.1 s
const PAIR_PAYOUT = 100;         // cents paid per YES+NO pair at the close

// Layout
const PANEL_Y = 20;
const PANEL_H = 38;
const PANEL_W = 140;
const LEFT_X = 8;
const RIGHT_X = W - 8 - PANEL_W;
const BTN_Y = 62;
const BTN_H = 28;
const CHART = { x: 8, y: 116, w: W - 16, h: 30 };
const CHART_MIN = 92;
const CHART_MAX = 106;

const ARROW_UP = ['..a..', '.aaa.', 'aaaaa'];
const ARROW_DOWN = ['aaaaa', '.aaa.', '..a..'];

// Cents -> "$0.52" / "-$1.25"
const money = (cents) => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
const price = (cents) => `$${(cents / 100).toFixed(2)}`;

export default {
  id: ID,
  title: 'SPOT THE ARB',
  controls: 'TAP BUY YES / BUY NO (or keys 1 / 2). Every YES+NO pair pays $1.00 at the close.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const input = listeners();

    // ---- state (all local to this start() call) ----
    let state = 'title'; // title | play | over
    let clock = 0;       // for blinking text
    let elapsed = 0;     // seconds into the round
    let yesOwned = 0;
    let noOwned = 0;
    let spent = 0;       // cents
    const cooldown = { yes: 0, no: 0 };
    let floaters = [];   // { str, color, x, y, life }
    let overT = 0;
    let heading = '';
    let headingColor = C.gold;
    let newBest = false;
    let bestShown = best(ID);

    // price model
    let yesWalk = 50;
    let spread = 102.5;
    let noiseNo = 0;
    let walkTimer = 0;
    let sampleTimer = 0;
    let evt = null;      // active dislocation { target, left }
    let evtTimer = 1.5;
    let yesC = 50;
    let noC = 52;
    let sum = 102;
    let yesDir = 1;
    let noDir = -1;
    let history = new Array(HISTORY_LEN).fill(102);

    const pairs = () => Math.min(yesOwned, noOwned);
    // Marked P&L: pairs are worth $1.00 each, unpaired contracts count as $0.
    const pnl = () => pairs() * PAIR_PAYOUT - spent;

    function resetRound() {
      state = 'play';
      elapsed = 0;
      yesOwned = 0;
      noOwned = 0;
      spent = 0;
      cooldown.yes = 0.2;
      cooldown.no = 0.2;
      floaters = [];
      evt = null;
      evtTimer = 1.5;
      newBest = false;
    }

    function endRound(title, color) {
      evt = null; // don't leave a price dip pinned behind the game-over screen
      state = 'over';
      overT = 0;
      heading = title;
      headingColor = color;
      newBest = saveBest(ID, Math.max(0, pnl()));
      bestShown = best(ID);
      sfx(newBest ? 'best' : 'over');
    }

    // ---- prices ----
    function refreshPrices() {
      const prevYes = yesC;
      const prevNo = noC;
      yesC = Math.round(yesWalk);
      if (evt) {
        noC = evt.target - yesC; // dislocation pins the sum
      } else {
        // Normal market: the sum stays $1.01 to $1.05, so buying both at once loses.
        noC = clamp(Math.round(spread - yesWalk + noiseNo), 101 - yesC, 105 - yesC);
      }
      sum = yesC + noC;
      if (yesC !== prevYes) yesDir = yesC > prevYes ? 1 : -1;
      if (noC !== prevNo) noDir = noC > prevNo ? 1 : -1;
    }

    function walkPrices() {
      yesWalk = clamp(yesWalk + (50 - yesWalk) * 0.08 + rand(-1.2, 1.2), 42, 58);
      noiseNo = clamp(noiseNo * 0.7 + rand(-0.9, 0.9), -1.5, 1.5);
      spread = clamp(spread + rand(-0.3, 0.3), 102, 103.5);
    }

    function spawnEvent() {
      const progress = elapsed / ROUND_SECONDS;
      if (Math.random() < 0.22) {
        // fake-out: looks like a dip but never goes under $1.00
        evt = { target: pick([100, 100, 101]), left: rand(0.7, 1.2) };
      } else {
        const dur = clamp(2.0 - 1.2 * progress + rand(-0.15, 0.15), 0.8, 2.0);
        evt = { target: randInt(94, 99), left: dur };
      }
    }

    // ---- actions ----
    function floatText(str, color, x) {
      floaters.push({ str, color, x, y: BTN_Y - 4, life: 1 });
    }

    function buy(side) {
      if (state !== 'play' || cooldown[side] > 0) return;
      cooldown[side] = COOLDOWN;
      const cost = side === 'yes' ? yesC : noC;
      const pairsBefore = pairs();
      if (side === 'yes') yesOwned++;
      else noOwned++;
      spent += cost;
      // Show how this buy moved the marked P&L: completing a pair adds $1.00.
      const delta = (pairs() - pairsBefore) * PAIR_PAYOUT - cost;
      const x = (side === 'yes' ? LEFT_X : RIGHT_X) + PANEL_W / 2;
      floatText(`${delta >= 0 ? '+' : '-'}${money(Math.abs(delta))}`, delta >= 0 ? C.green : C.red, x);
      sfx(delta >= 0 ? 'good' : 'tick');
      if (pnl() <= KILL_CENTS) endRound('KILL SWITCH', C.red);
    }

    function startOrRestart() {
      if (state === 'title' || (state === 'over' && overT >= GAME_OVER_LOCK)) resetRound();
    }

    // ---- update ----
    function update(dt) {
      clock += dt;

      walkTimer -= dt;
      if (walkTimer <= 0) { walkTimer = 0.2; walkPrices(); }

      if (state === 'play') {
        elapsed += dt;
        cooldown.yes = Math.max(0, cooldown.yes - dt);
        cooldown.no = Math.max(0, cooldown.no - dt);

        if (evt) {
          evt.left -= dt;
          if (evt.left <= 0) { evt = null; evtTimer = rand(1.8, 3.2); }
        } else {
          evtTimer -= dt;
          if (evtTimer <= 0) spawnEvent();
        }

        if (elapsed >= ROUND_SECONDS) endRound('MARKET CLOSED', C.gold);
      } else if (state === 'over') {
        overT += dt;
      }

      refreshPrices();

      sampleTimer -= dt;
      if (sampleTimer <= 0) {
        sampleTimer = 0.1;
        history.push(sum);
        if (history.length > HISTORY_LEN) history.shift();
      }

      for (const f of floaters) { f.y -= 26 * dt; f.life -= dt; }
      floaters = floaters.filter((f) => f.life > 0);
    }

    // ---- drawing ----
    function drawHud() {
      rect(ctx, 0, 0, W, 14, C.night);
      rect(ctx, 0, 14, W, 1, C.line);
      const p = pnl();
      text(ctx, 'P&L', 4, 3, { color: C.dim });
      text(ctx, money(p), 36, 3, { color: p < 0 ? C.red : p > 0 ? C.green : C.white });
      text(ctx, `PAIRS ${pairs()}`, 176, 3, { color: C.dim, align: 'center' });
      const secs = Math.ceil(Math.max(0, ROUND_SECONDS - elapsed) * (MARKET_SECONDS / ROUND_SECONDS));
      const clockStr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      text(ctx, clockStr, W - 4, 3, { color: ROUND_SECONDS - elapsed < 10 && state === 'play' ? C.red : C.white, align: 'right' });
    }

    function drawPanel(x, label, labelColor, cents, dir) {
      rect(ctx, x, PANEL_Y, PANEL_W, PANEL_H, C.panel);
      frame(ctx, x, PANEL_Y, PANEL_W, PANEL_H, C.line);
      text(ctx, label, x + PANEL_W / 2, PANEL_Y + 5, { color: labelColor, align: 'center' });
      text(ctx, price(cents), x + PANEL_W / 2 - 4, PANEL_Y + 18, { size: 16, align: 'center' });
      sprite(ctx, dir > 0 ? ARROW_UP : ARROW_DOWN, x + PANEL_W - 18, PANEL_Y + 21, { a: dir > 0 ? C.green : C.red }, 2);
    }

    function drawBuyButton(x, label, key, owned, cool, color) {
      const ready = cool <= 0;
      rect(ctx, x, BTN_Y, PANEL_W, BTN_H, ready ? color : C.panel);
      frame(ctx, x, BTN_Y, PANEL_W, BTN_H, ready ? C.white : C.grey);
      text(ctx, `${label} [${key}]`, x + PANEL_W / 2, BTN_Y + 5, { color: ready ? C.ink : C.grey, align: 'center' });
      text(ctx, `OWN ${owned}`, x + PANEL_W / 2, BTN_Y + 16, { color: ready ? C.night : C.grey, align: 'center' });
    }

    function chartY(v) {
      const t = (clamp(v, CHART_MIN, CHART_MAX) - CHART_MIN) / (CHART_MAX - CHART_MIN);
      return Math.round(CHART.y + CHART.h - 2 - t * (CHART.h - 4));
    }

    function drawChart() {
      rect(ctx, CHART.x, CHART.y, CHART.w, CHART.h, C.ink);
      frame(ctx, CHART.x, CHART.y, CHART.w, CHART.h, C.line);
      // dashed $1.00 line
      const y100 = chartY(100);
      for (let x = CHART.x + 2; x < CHART.x + CHART.w - 2; x += 8) {
        rect(ctx, x, y100, 4, 1, C.gold);
      }
      // SUM line, drawn column by column and interpolated between samples
      const stepX = (CHART.w - 4) / (HISTORY_LEN - 1);
      for (let px = 0; px < CHART.w - 4; px++) {
        const f = px / stepX;
        const i = Math.min(HISTORY_LEN - 2, Math.floor(f));
        const v = history[i] + (history[i + 1] - history[i]) * (f - i);
        rect(ctx, CHART.x + 2 + px, chartY(v) - 1, 1, 2, v < 100 ? C.green : C.white);
      }
    }

    function drawBottom() {
      text(ctx, `PAIRS ${pairs()} = ${money(pairs() * PAIR_PAYOUT)}   SPENT ${money(spent)}`, W / 2, 150, { color: C.white, align: 'center' });
      const extra = yesOwned - noOwned;
      if (sum < 100) {
        if (Math.floor(clock * 6) % 2 === 0) text(ctx, 'ARB! YES + NO < $1.00', W / 2, 160, { color: C.green, align: 'center' });
      } else if (extra !== 0) {
        const side = extra > 0 ? 'YES' : 'NO';
        text(ctx, `UNPAIRED: ${Math.abs(extra)} ${side} (WORTH $0)`, W / 2, 160, { color: C.orange, align: 'center' });
      } else {
        text(ctx, 'EACH YES+NO PAIR PAYS $1.00', W / 2, 160, { color: C.dim, align: 'center' });
      }
      // market clock bar
      rect(ctx, 8, 172, W - 16, 4, C.panel);
      rect(ctx, 8, 172, (W - 16) * clamp(1 - elapsed / ROUND_SECONDS, 0, 1), 4, C.teal);
    }

    function draw() {
      rect(ctx, 0, 0, W, H, C.night);
      drawHud();
      drawPanel(LEFT_X, 'KALSHI YES', C.blue, yesC, yesDir);
      drawPanel(RIGHT_X, 'POLY NO', C.purple, noC, noDir);
      text(ctx, '+', W / 2, 31, { size: 16, color: C.dim, align: 'center' });
      drawBuyButton(LEFT_X, 'BUY YES', 1, yesOwned, cooldown.yes, C.blue);
      drawBuyButton(RIGHT_X, 'BUY NO', 2, noOwned, cooldown.no, C.purple);
      text(ctx, `SUM ${price(sum)}`, W / 2, 96, { size: 16, color: sum < 100 ? C.green : C.white, align: 'center' });
      drawChart();
      drawBottom();
      for (const f of floaters) text(ctx, f.str, f.x, f.y, { color: f.color, align: 'center' });

      if (state === 'title') {
        overlay(ctx, 'SPOT THE ARB', [
          'BUY YES AND NO SEPARATELY',
          'EACH YES+NO PAIR PAYS $1.00',
          'SIMULATED PRICES - JUST A GAME',
          `BEST ${money(best(ID))}`,
          'CLICK / TAP TO START',
        ], clock);
      } else if (state === 'over') {
        const lines = [
          `PAIRS ${pairs()} = ${money(pairs() * PAIR_PAYOUT)}`,
          `SPENT ${money(spent)}`,
          `P&L ${money(pnl())}   BEST ${money(bestShown)}`,
        ];
        if (newBest) lines.push('NEW BEST!');
        lines.push('CLICK / TAP TO PLAY AGAIN');
        overlay(ctx, heading, lines, clock, headingColor);
      }
    }

    // ---- input ----
    input.on(canvas, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (state !== 'play') { startOrRestart(); return; }
      const p = pointerPos(canvas, e);
      if (inside(p.x, p.y, LEFT_X, BTN_Y, PANEL_W, BTN_H)) buy('yes');
      else if (inside(p.x, p.y, RIGHT_X, BTN_Y, PANEL_W, BTN_H)) buy('no');
    });
    input.on(window, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && state !== 'play') startOrRestart();
        return;
      }
      const side = e.key === '1' || e.key === 'ArrowLeft' ? 'yes' : e.key === '2' || e.key === 'ArrowRight' ? 'no' : null;
      if (!side) return;
      e.preventDefault();
      if (!e.repeat) buy(side);
    });

    refreshPrices();
    const stopLoop = loop(update, draw);
    return () => {
      stopLoop();
      input.off();
    };
  },
};
