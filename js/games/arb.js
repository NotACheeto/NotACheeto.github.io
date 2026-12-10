// SPOT THE ARB: buy YES on one exchange and NO on the other when the pair costs under $1.00.
import {
  W, H, C, text, rect, frame, sprite, pointerPos, inside,
  rand, randInt, pick, clamp, loop, listeners, best, saveBest, overlay,
} from './kit.js';

const ID = 'arb';
const ROUND_SECONDS = 60;        // real seconds for the whole "15 MIN MARKET"
const MARKET_SECONDS = 15 * 60;  // what the HUD clock shows
const KILL_CENTS = -500;         // kill switch at -$5.00
const COOLDOWN = 0.4;
const LEG_WINDOW = 1.2;
const LEG_CHANCE = 0.15;
const GAME_OVER_LOCK = 0.6;
const HISTORY_LEN = 50;          // chart samples, one per 0.1 s
const CONTRACTS = 10;

// Layout
const PANEL_Y = 22;
const PANEL_H = 44;
const PANEL_W = 140;
const CHART = { x: 8, y: 94, w: 192, h: 46 };
const BTN = { x: 208, y: 94, w: 104, h: 46 };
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
  controls: 'TAP BUY BOTH / SPACE when SUM < $1.00. Hedge on leg risk.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const input = listeners();

    // ---- state (all local to this start() call) ----
    let state = 'title'; // title | play | over
    let clock = 0;       // for blinking text
    let elapsed = 0;     // seconds into the round
    let pnl = 0;         // cents
    let trades = 0;
    let cooldown = 0;
    let leg = null;      // { left } while a leg-risk hedge is pending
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

    function resetRound() {
      state = 'play';
      elapsed = 0;
      pnl = 0;
      trades = 0;
      cooldown = 0.2;
      leg = null;
      floaters = [];
      evt = null;
      evtTimer = 1.5;
      newBest = false;
    }

    function endRound(title, color) {
      if (leg) { pnl -= 60; leg = null; }
      evt = null; // don't leave a price dip pinned behind the game-over screen
      state = 'over';
      overT = 0;
      heading = title;
      headingColor = color;
      newBest = saveBest(ID, Math.max(0, pnl));
      bestShown = best(ID);
    }

    // ---- prices ----
    function refreshPrices() {
      const prevYes = yesC;
      const prevNo = noC;
      yesC = Math.round(yesWalk);
      if (evt) {
        noC = evt.target - yesC; // dislocation pins the sum
      } else {
        // Normal market: sum stays $1.01 to $1.05 so only dislocations are arbs.
        noC = clamp(Math.round(spread - yesWalk + noiseNo), 101 - yesC, 105 - yesC);
      }
      sum = yesC + noC;
      if (yesC !== prevYes) yesDir = yesC > prevYes ? 1 : -1;
      if (noC !== prevNo) noDir = noC > prevNo ? 1 : -1;
    }

    function walkPrices() {
      yesWalk = clamp(yesWalk + (50 - yesWalk) * 0.06 + rand(-1.4, 1.4), 38, 62);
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
    function floatText(str, color) {
      floaters.push({ str, color, x: BTN.x + BTN.w / 2, y: BTN.y - 4, life: 1 });
    }

    function applyPnl(delta) {
      pnl += delta;
      if (pnl <= KILL_CENTS) endRound('KILL SWITCH', C.red);
    }

    function buyBoth() {
      if (cooldown > 0) return;
      cooldown = COOLDOWN;
      trades++;
      if (sum < 100) {
        if (Math.random() < LEG_CHANCE) {
          leg = { left: LEG_WINDOW };
          floatText('NOT FILLED', C.orange);
        } else {
          const gain = (100 - sum) * CONTRACTS;
          floatText(`+${money(gain)}`, C.green);
          applyPnl(gain);
        }
      } else {
        const loss = (sum - 100 + 1) * CONTRACTS;
        floatText(`-${money(loss)}`, C.red);
        applyPnl(-loss);
      }
    }

    function hedge() {
      leg = null;
      cooldown = COOLDOWN;
      floatText('-$0.05', C.red);
      applyPnl(-5);
    }

    // The single player action: hedge if a leg is open, else buy.
    function act() {
      if (state !== 'play') return;
      if (leg) hedge();
      else buyBoth();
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
        cooldown = Math.max(0, cooldown - dt);

        if (evt) {
          evt.left -= dt;
          if (evt.left <= 0) { evt = null; evtTimer = rand(1.8, 3.2); }
        } else {
          evtTimer -= dt;
          if (evtTimer <= 0) spawnEvent();
        }

        if (leg) {
          leg.left -= dt;
          if (leg.left <= 0) {
            leg = null;
            cooldown = COOLDOWN;
            floatText('-$0.60', C.red);
            applyPnl(-60);
          }
        }
        if (state === 'play' && elapsed >= ROUND_SECONDS) endRound('MARKET CLOSED', C.gold);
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
      text(ctx, 'P&L', 4, 3, { color: C.dim });
      text(ctx, money(pnl), 36, 3, { color: pnl < 0 ? C.red : pnl > 0 ? C.green : C.white });
      text(ctx, `TRADES ${trades}`, 168, 3, { color: C.dim, align: 'center' });
      const secs = Math.ceil(Math.max(0, ROUND_SECONDS - elapsed) * (MARKET_SECONDS / ROUND_SECONDS));
      const clockStr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      text(ctx, clockStr, W - 4, 3, { color: ROUND_SECONDS - elapsed < 10 && state === 'play' ? C.red : C.white, align: 'right' });
    }

    function drawPanel(x, label, labelColor, cents, dir) {
      rect(ctx, x, PANEL_Y, PANEL_W, PANEL_H, C.panel);
      frame(ctx, x, PANEL_Y, PANEL_W, PANEL_H, C.line);
      text(ctx, label, x + PANEL_W / 2, PANEL_Y + 6, { color: labelColor, align: 'center' });
      text(ctx, price(cents), x + PANEL_W / 2 - 4, PANEL_Y + 22, { size: 16, align: 'center' });
      sprite(ctx, dir > 0 ? ARROW_UP : ARROW_DOWN, x + PANEL_W - 18, PANEL_Y + 25, { a: dir > 0 ? C.green : C.red }, 2);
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

    function drawButton() {
      let fill = C.teal;
      let edge = C.mint;
      let label = 'BUY BOTH';
      let sub = 'SPACE';
      let labelColor = C.ink;
      if (leg) {
        const on = Math.floor(clock * 8) % 2 === 0;
        fill = on ? C.red : C.orange;
        edge = C.white;
        label = 'HEDGE';
        sub = '-$0.05';
        labelColor = C.white;
      } else if (cooldown > 0) {
        fill = C.panel;
        edge = C.grey;
        labelColor = C.grey;
        sub = '...';
      }
      rect(ctx, BTN.x, BTN.y, BTN.w, BTN.h, fill);
      frame(ctx, BTN.x, BTN.y, BTN.w, BTN.h, edge);
      text(ctx, label, BTN.x + BTN.w / 2, BTN.y + 14, { color: labelColor, align: 'center' });
      text(ctx, sub, BTN.x + BTN.w / 2, BTN.y + 28, { color: leg ? C.white : cooldown > 0 ? C.grey : C.night, align: 'center' });
    }

    function drawBottom() {
      if (leg) {
        const on = Math.floor(clock * 8) % 2 === 0;
        text(ctx, 'LEG RISK! HEDGE', W / 2, 148, { color: on ? C.red : C.white, align: 'center' });
        text(ctx, 'ONE LEG NOT FILLED', W / 2, 160, { color: C.orange, align: 'center' });
        rect(ctx, 100, 172, 120, 3, C.panel);
        rect(ctx, 100, 172, 120 * clamp(leg.left / LEG_WINDOW, 0, 1), 3, C.orange);
      } else {
        text(ctx, 'BUY BOTH WHEN SUM < $1.00', W / 2, 150, { color: C.dim, align: 'center' });
        // market clock bar
        rect(ctx, 8, 170, W - 16, 4, C.panel);
        rect(ctx, 8, 170, (W - 16) * clamp(1 - elapsed / ROUND_SECONDS, 0, 1), 4, C.teal);
      }
    }

    function draw() {
      rect(ctx, 0, 0, W, H, C.night);
      drawHud();
      drawPanel(8, 'KALSHI YES', C.blue, yesC, yesDir);
      drawPanel(W - 8 - PANEL_W, 'POLY NO', C.purple, noC, noDir);
      text(ctx, '+', W / 2, 36, { size: 16, color: C.dim, align: 'center' });
      text(ctx, `SUM ${price(sum)}`, W / 2, 72, { size: 16, color: sum < 100 ? C.green : C.white, align: 'center' });
      drawChart();
      drawButton();
      drawBottom();
      for (const f of floaters) text(ctx, f.str, f.x, f.y, { color: f.color, align: 'center' });

      if (state === 'title') {
        overlay(ctx, 'SPOT THE ARB', [
          'BUY BOTH WHEN SUM < $1.00',
          'SIMULATED PRICES - JUST A GAME',
          `BEST ${money(best(ID))}`,
          'CLICK / TAP TO START',
        ], clock);
      } else if (state === 'over') {
        const lines = [`P&L ${money(pnl)}`, `BEST ${money(bestShown)}`];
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
      if (inside(p.x, p.y, BTN.x, BTN.y, BTN.w, BTN.h)) act();
    });
    input.on(window, 'keydown', (e) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'play') act();
      else startOrRestart();
    });

    refreshPrices();
    const stopLoop = loop(update, draw);
    return () => {
      stopLoop();
      input.off();
    };
  },
};
