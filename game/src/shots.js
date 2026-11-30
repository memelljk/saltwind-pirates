// shots.js — deterministic staging for screenshots. A URL like
// ?shot=broadside&seed=7 rebuilds the exact same scene every time: the
// ship, the rivals, the wind and even a volley already in the air, so the
// cover shows the cannon arc, the enemy sails and the crew panel at once.
// The game itself never reads these; only the screenshot run does.

import { CONFIG } from './config.js';
import { hashSeed, makeRng } from './random.js';
import { fireBroadside } from './cannon.js';

export const SHOT_NAMES = ['broadside', 'trade', 'chase', 'storm'];

export function readShotParams() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot || !SHOT_NAMES.includes(shot)) return null;
  const seed = Number(q.get('seed') || hashSeed(shot)) >>> 0;
  return { shot, seed };
}

// Place the scene for one named shot. `state` is the live game state;
// this mutates positions, wind, cargo and panels, then steps the
// simulation forward a fixed number of ticks so wakes and balls exist.
export function stageShot(state, name, seed) {
  const rng = makeRng(seed);
  const ship = state.ship;
  const wind = state.wind;
  state.started = true;
  state.over = false;

  if (name === 'broadside') {
    // Cover: mid-sea broadside duel. Two rivals on the horizon ahead,
    // wind from the west, full sail running before it, a volley already
    // flying and the aim arc drawn on the water toward the nearest rival.
    ship.x = 2100;
    ship.y = 1500;
    ship.heading = Math.PI * 0.95; // running before the westerly
    ship.sail = 3;
    ship.sailTarget = 3;
    ship.speed = 120;
    ship.cargo = { rum: 18, spice: 9, silk: 4, powder: 6 };
    ship.gold = 342;
    wind.dir = Math.PI * 0.95;
    wind.knots = 8;
    const e0 = state.enemies[0];
    const e1 = state.enemies[1];
    e0.x = 1830; e0.y = 1420; e0.heading = Math.PI * 0.7; e0.state = 'chase';
    e1.x = 1750; e1.y = 1640; e1.heading = Math.PI * 0.85; e1.state = 'chase';
    state.enemies[2].x = 2620; state.enemies[2].y = 1180;
    state.aim = { angle: Math.atan2(e0.y - ship.y, e0.x - ship.x), side: 1, show: true };
    state.log.push('Broadside away! Black Gull is taking water.');
    state.log.push('Wind from the west, 8 knots — full sail.');
  } else if (name === 'trade') {
    // At Port Saltwind with the trade panel open and a full hold.
    const port = state.world.ports[0];
    ship.x = port.x + 60;
    ship.y = port.y + 90;
    ship.heading = Math.PI * 0.4;
    ship.sail = 0;
    ship.sailTarget = 0;
    ship.speed = 0;
    ship.cargo = { rum: 22, spice: 6, silk: 3, powder: 8 };
    ship.gold = 486;
    wind.dir = Math.PI * 0.7;
    wind.knots = 5;
    state.dockedPort = port;
    state.tradeOpen = true;
    state.camShift = { x: 300, y: -40 }; // ship peeks out left of the panel
    state.log.push('Docked at Port Saltwind. Rum is cheap here.');
    state.log.push('Spice fetches a fine price at Coral Anchorage.');
  } else if (name === 'chase') {
    // Full-sail pursuit: three rivals ahead, one already fleeing.
    ship.x = 1600;
    ship.y = 2100;
    ship.heading = -1.1;
    ship.sail = 3;
    ship.sailTarget = 3;
    ship.speed = 145;
    ship.cargo = { rum: 4, spice: 12, silk: 8, powder: 2 };
    ship.gold = 610;
    wind.dir = Math.PI * 1.15;
    wind.knots = 10;
    wind.gust = 3;
    const e0 = state.enemies[0];
    const e1 = state.enemies[2];
    const e2 = state.enemies[4];
    e0.x = 1750; e0.y = 1750; e0.heading = -1.0; e0.state = 'chase';
    e1.x = 1900; e1.y = 1680; e1.heading = -0.9; e1.state = 'chase';
    e2.x = 2050; e2.y = 1850; e2.heading = -1.2; e2.hull = 12; e2.state = 'flee';
    state.aim = { angle: Math.atan2(e0.y - ship.y, e0.x - ship.x), side: 1, show: true };
    state.log.push('Crimson Eel is running — after her!');
    state.log.push('Wind astern, 10 knots. She cannot outrun us.');
  } else if (name === 'storm') {
    // Heavy weather: storm gusts, big swell, a volley through the rain.
    ship.x = 2700;
    ship.y = 1300;
    ship.heading = 0.4;
    ship.sail = 2;
    ship.sailTarget = 2;
    ship.speed = 105;
    ship.cargo = { rum: 10, spice: 14, silk: 6, powder: 10 };
    ship.gold = 255;
    wind.dir = Math.PI * 0.25;
    wind.knots = 11;
    wind.gust = 4;
    state.storm = true;
    const e0 = state.enemies[3];
    e0.x = 2960; e0.y = 1120; e0.heading = Math.PI * 0.9; e0.state = 'chase';
    state.enemies[5].x = 3050; state.enemies[5].y = 1450;
    state.aim = { angle: Math.atan2(e0.y - ship.y, e0.x - ship.x), side: -1, show: true };
    state.log.push('Storm seas! Hold her steady through the squall.');
    state.log.push('Salt Hag off the port bow — fire as she bears!');
  }

  // Remember the staged aim: stepping recomputes it from the mouse.
  const stagedAim = state.aim ? { ...state.aim } : null;

  // Step the world forward a fixed 75 ticks so wakes and splashes exist
  // in the shot, identically every time.
  for (let i = 0; i < 75; i++) {
    state.step(1 / 60, true);
  }
  // Fire the staged volley AFTER stepping, so the balls are mid-flight,
  // and lock the aim arc on the staged target with a rolling volley.
  if (stagedAim) {
    state.aim = stagedAim;
    state.aim.show = true;
    state.aimLock = true;
    if (name === 'broadside' || name === 'storm') {
      fireBroadside(state.balls, state.ship, state.aim.angle, state.aim.side, true);
      state.refire = true;
    }
  }
}
