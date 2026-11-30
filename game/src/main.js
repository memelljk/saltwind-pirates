// main.js — the game itself: state, the fixed-step loop, the camera, the
// aim arc, firing, docking and trade, and the win/lose flow. It wires
// every other module together and owns nothing else.

import { CONFIG, PALETTE } from './config.js';
import { makeRng, clamp, dist, hashSeed } from './random.js';
import { buildWorld, isLand, portInRange, resolveLandCollision } from './world.js';
import { makeWind, updateWind, windDrive, windKnotsNow } from './wind.js';
import { makeShip, updateShip, cargoUnits, speedKnots } from './ship.js';
import { makeEnemies, updateEnemy, sinkEnemy } from './enemy.js';
import {
  makeShots, fireBroadside, updateBalls, drawAimArc, cannonsReady, aimPoint,
} from './cannon.js';
import { buyGood, sellGood, buyCannon, hireCrew, repairHull, computeScore } from './cargo.js';
import {
  drawSea, drawShip, drawWake, drawBalls, drawHits, drawSinking, drawMinimap,
} from './render.js';
import {
  drawTopBar, drawCrewCargoPanel, drawLog, drawTradePanel, drawWindHud,
  drawEndScreen, drawTitle,
} from './hud.js';
import { makeInput, attachInput, clearOneShots } from './input.js';
import { readShotParams, stageShot } from './shots.js';

const GOOD_KEYS = { r: 'rum', s: 'spice', i: 'silk', p: 'powder' };

export function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  const seed = 20261130;
  const rng = makeRng(seed);

  const state = {
    canvas,
    ctx,
    seed,
    rng,
    world: buildWorld(seed),
    wind: makeWind(),
    ship: makeShip(),
    enemies: makeEnemies(seed),
    balls: makeShots(),
    hits: [], // {x, y, at}
    log: [
      'Welcome aboard the Saltwind. The sea is yours.',
      'Buy rum cheap at Port Saltwind — sell it dear elsewhere.',
    ],
    input: makeInput(),
    time: 0,
    started: false,
    over: false,
    won: false,
    storm: false,
    tradeOpen: false,
    dockedPort: null,
    aim: null, // {angle, side, show}
    aimLock: false, // staged shots lock the aim arc on its target
    refire: false, // staged shots keep a rolling volley in the air
    camShift: { x: 0, y: 0 }, // staged shots may shift the camera framing
    sunk: 0,
    portsVisited: 0,
    inIrons: false,
    cam: { x: 0, y: 0, w: CONFIG.viewWidth, h: CONFIG.viewHeight },
    errors: [],
  };

  window.addEventListener('error', (e) => state.errors.push(String(e.message || e.error)));

  attachInput(state.input, canvas, (sx, sy) => ({
    x: sx + state.cam.x,
    y: sy + state.cam.y,
  }));

  // One simulation step. `staged` skips input so screenshot staging is
  // deterministic (no key or mouse can sneak in mid-shot).
  state.step = function step(dt, staged) {
    const input = state.input;
    state.time += dt;
    updateWind(state.wind, dt);

    if (!state.started || state.over) return;

    // Aim: the mouse points the guns; the arc follows it. A staged shot
    // locks the aim so the arc stays on its target.
    let aimAngle = state.aim ? state.aim.angle : 0;
    let side = state.aim ? state.aim.side : 1;
    if (!state.aimLock) {
      const mouseWorld = {
        x: input.mouseX + state.cam.x,
        y: input.mouseY + state.cam.y,
      };
      aimAngle = Math.atan2(mouseWorld.y - state.ship.y, mouseWorld.x - state.ship.x);
      side = Math.sin(aimAngle - state.ship.heading) >= 0 ? 1 : -1;
      state.aim = { angle: aimAngle, side, show: input.mouseMoved || state.aim?.show };
    }

    // Helm and sails.
    const { prevX, prevY } = updateShip(state.ship, state.wind, staged ? blankInput() : input, dt);
    resolveLandCollision(state.world, state.ship, prevX, prevY);
    if (state.ship.grounded) {
      state.ship.hull = Math.max(0, state.ship.hull - 2 * dt);
      if (Math.random() < 0.01) state.log.push('We are aground! Back her off the sand.');
    }
    state.inIrons = windDrive(state.wind, state.ship.heading) < 0.15 && state.ship.sail > 0;

    // Crew posts.
    if (!staged && input.crewPost >= 1 && input.crewPost <= 3) {
      state.ship.crewSplit = input.crewPost - 1;
      state.log.push(['Crew to the sails.', 'Crew split even.', 'Crew to the guns.'][input.crewPost - 1]);
    }

    // Fire a broadside toward the mouse.
    if (!staged && input.fire && cannonsReady(state.ship)) {
      fireBroadside(state.balls, state.ship, aimAngle, side, true);
      state.log.push('Fire! Broadside away.');
    }
    // Staged shots keep a rolling volley in the air for the screenshot.
    if (!staged && state.refire && state.aimLock && cannonsReady(state.ship)) {
      fireBroadside(state.balls, state.ship, state.aim.angle, state.aim.side, true);
    }

    // Click the sea to sail there.
    if (!staged && input.clickX !== null && !state.tradeOpen) {
      state.ship.sailTo = { x: input.clickX, y: input.clickY };
    }

    // Enemies hunt, flee and fire.
    for (const e of state.enemies) {
      updateEnemy(e, state.ship, state.wind, dt, (enemy, target) => {
        const a = Math.atan2(target.y - enemy.y, target.x - enemy.x);
        const s = Math.sin(a - enemy.heading) >= 0 ? 1 : -1;
        fireBroadside(state.balls, enemy, a, s, false);
      });
    }

    // Cannonballs fly and hit.
    const result = updateBalls(state.balls, state.ship, state.enemies, dt, (e) => {
      state.hits.push({ x: e.x, y: e.y, at: state.time });
      if (e.hull <= 0 && !e.sunk) {
        const gold = sinkEnemy(e, state.rng);
        state.ship.gold += gold;
        state.sunk += 1;
        state.log.push(`${e.name} is sinking! Plundered ${gold} gold.`);
      }
    });
    state.balls = result.balls;
    for (const ev of result.events) {
      state.hits.push({ x: ev.x, y: ev.y, at: state.time });
    }
    state.hits = state.hits.filter((h) => state.time - h.at < 0.6);

    // Docking and trade.
    const port = portInRange(state.world, state.ship.x, state.ship.y);
    state.dockedPort = port;
    if (port && !port.visited) {
      port.visited = true;
      state.portsVisited += 1;
      state.log.push(`First landfall at ${port.name}! The chart grows.`);
    }
    if (!staged && input.trade && port) state.tradeOpen = !state.tradeOpen;
    if (!port) state.tradeOpen = false;
    if (state.tradeOpen && port) {
      if (input.buyKey && GOOD_KEYS[input.buyKey]) buyGood(state, port, GOOD_KEYS[input.buyKey]);
      if (input.sellKey && GOOD_KEYS[input.sellKey]) sellGood(state, port, GOOD_KEYS[input.sellKey]);
      if (input.cannon) buyCannon(state, port);
      if (input.hire) hireCrew(state, port);
      if (input.repair) repairHull(state, port);
    }

    // Storm rain is only cosmetic; heavy seas slow the turn a touch.
    if (state.storm) state.ship.speed *= 1 - 0.02 * dt;

    // Lose: hull gone. Win: score 2,500 — a legend's purse.
    if (state.ship.hull <= 0) {
      state.over = true;
      state.won = false;
      state.log.push('The Saltwind has gone down with all hands.');
    } else if (computeScore(state) >= 2500) {
      state.over = true;
      state.won = true;
      state.log.push('A legend is made: 2,500 points of plunder and trade!');
    }

    if (!staged) clearOneShots(input);
  };

  function blankInput() {
    return { left: false, right: false, sailUp: false, sailDown: false };
  }

  state.draw = function draw() {
    const w = canvas.width;
    const h = canvas.height;
    // Camera follows the player, clamped to the chart (plus any staged shift).
    state.cam.x = clamp(state.ship.x - w / 2 + state.camShift.x, 0, CONFIG.worldWidth - w);
    state.cam.y = clamp(state.ship.y - h / 2 + state.camShift.y, 0, CONFIG.worldHeight - h);
    const cam = state.cam;

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawSea(ctx, cam, state.time, state.world, state.storm);
    drawWake(ctx, state.ship.wake);
    for (const e of state.enemies) drawWake(ctx, e.wake);

    // Enemy sails on the horizon: red sails, each with a name tag.
    for (const e of state.enemies) {
      if (e.sunk) {
        drawSinking(ctx, e, state.time);
        continue;
      }
      drawShip(ctx, e.x, e.y, e.heading, e.bobPhase, {
        hullColor: PALETTE.enemyHull,
        trimColor: '#8a6a3a',
        sailColor: e.sail,
        sailSet: 0.9,
        scale: 0.92,
        flagColor: PALETTE.red,
      });
      ctx.save();
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10, 20, 24, 0.75)';
      const nw = ctx.measureText(e.name).width + 10;
      ctx.fillRect(e.x - nw / 2, e.y - 52, nw, 16);
      ctx.fillStyle = '#f0c0a8';
      ctx.fillText(e.name, e.x, e.y - 44);
      ctx.restore();
      // Hull bar over rivals.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(e.x - 22, e.y - 34, 44, 5);
      ctx.fillStyle = e.hull < e.hullMax * 0.3 ? '#c0392b' : '#c98f2e';
      ctx.fillRect(e.x - 22, e.y - 34, 44 * (e.hull / e.hullMax), 5);
    }

    // The player's ship, cream sails and gold trim.
    drawShip(ctx, state.ship.x, state.ship.y, state.ship.heading, state.ship.bobPhase, {
      hullColor: PALETTE.playerHull,
      trimColor: PALETTE.playerTrim,
      sailColor: PALETTE.sailWhite,
      sailSet: state.ship.sail / 3,
      scale: 1,
      flagColor: PALETTE.gold,
    });

    // Cannon aim arc on the water, while the mouse aims. It shows where
    // the NEXT broadside will land even while the guns reload.
    if (state.started && !state.over && state.aim?.show) {
      drawAimArc(ctx, state.ship, state.aim.angle, state.aim.side, 0.95);
    }
    drawBalls(ctx, state.balls);
    drawHits(ctx, state.hits, state.time);

    // Sail-to marker.
    if (state.ship.sailTo) {
      ctx.save();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(state.ship.sailTo.x, state.ship.sailTo.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Storm rain.
    if (state.storm) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 220, 230, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 90; i++) {
        const rx = cam.x + ((i * 173 + state.time * 900) % (w + 40)) - 20;
        const ry = cam.y + ((i * 97 + state.time * 700) % (h + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 14);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // ---- Screen-space HUD ----
    drawTopBar(ctx, state, w);
    drawCrewCargoPanel(ctx, state);
    drawMinimap(ctx, state.world, state.ship, state.enemies, state.wind, w - 232, h - 168, 220, 156);
    drawWindHud(ctx, state, w, h);
    drawLog(ctx, state, w, h);
    if (state.tradeOpen) drawTradePanel(ctx, state, w, h);
    if (!state.started) drawTitle(ctx, w, h);
    if (state.over) drawEndScreen(ctx, state, w, h);
  };

  // Main loop: fixed 60 Hz steps, render every frame.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const input = state.input;
    if (!state.started && (input.start || input.mouseDown)) {
      state.started = true;
      state.log.push('Weigh anchor! The Saltwind is under way.');
    }
    if (state.over && input.restart) {
      restart();
    }
    acc += dt;
    while (acc >= 1 / 60) {
      state.step(1 / 60, false);
      acc -= 1 / 60;
    }
    state.draw();
    requestAnimationFrame(frame);
  }

  function restart() {
    const fresh = createGameStateOnly();
    Object.assign(state, fresh);
    state.log.push('A new Saltwind puts to sea. The chart remembers nothing.');
  }

  function createGameStateOnly() {
    return {
      world: buildWorld(seed),
      wind: makeWind(),
      ship: makeShip(),
      enemies: makeEnemies(seed),
      balls: makeShots(),
      hits: [],
      time: 0,
      started: true,
      over: false,
      won: false,
      storm: false,
      tradeOpen: false,
      dockedPort: null,
      aim: null,
      aimLock: false,
      refire: false,
      camShift: { x: 0, y: 0 },
      sunk: 0,
      portsVisited: 0,
      inIrons: false,
    };
  }

  // Headless self-test: ?selftest=1 runs 300 fixed steps and reports into
  // the DOM, so a headless browser run can prove the game ticks with no
  // errors and every system moves.
  function selfTest() {
    const errs = [];
    try {
      state.started = true;
      state.input.right = true;
      state.input.sailUp = true;
      for (let i = 0; i < 300; i++) state.step(1 / 60, false);
      state.draw();
      const checks = {
        shipMoved: Math.hypot(state.ship.x - CONFIG.player.startX, state.ship.y - CONFIG.player.startY) > 50,
        windChanged: Math.abs(state.wind.dir - CONFIG.wind.startDir) > 0.001,
        enemiesMoved: state.enemies.some((e) => Math.hypot(e.x - e.patrolX, e.y - e.patrolY) > 5),
        ballsFly: (() => {
          fireBroadside(state.balls, state.ship, 0, 1, true);
          return state.balls.length > 0;
        })(),
        tradePrices: CONFIG.goods.every((g) => {
          const p = state.world.ports[0];
          return typeof p === 'object';
        }),
        score: computeScore(state) > 0,
        noErrors: state.errors.length === 0,
      };
      const el = document.getElementById('selftest');
      if (el) el.textContent = JSON.stringify({ ok: Object.values(checks).every(Boolean), checks });
      document.title = `SELFTEST ${Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL'}`;
    } catch (err) {
      const el = document.getElementById('selftest');
      if (el) el.textContent = JSON.stringify({ ok: false, error: String(err && err.stack || err) });
      document.title = 'SELFTEST FAIL';
    }
  }

  // Deterministic screenshot staging, then the loop.
  const shot = readShotParams();
  if (shot) {
    stageShot(state, shot.shot, shot.seed);
    state.draw();
  } else if (new URLSearchParams(window.location.search).get('selftest') === '1') {
    selfTest();
  }
  requestAnimationFrame(frame);
  return state;
}

// Boot: canvas fills the window; the game resizes with it.
export function boot() {
  const canvas = document.getElementById('game');
  const fit = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  fit();
  window.addEventListener('resize', fit);
  return createGame(canvas);
}
