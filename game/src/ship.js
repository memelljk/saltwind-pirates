// ship.js — the player's ship: helm, sails, crew, cargo and the speed
// tradeoffs between them. Heavy cargo and many guns slow her down;
// crew split between sails and guns decides reload against speed.

import { CONFIG } from './config.js';
import { angleDiff, clamp } from './random.js';
import { windDrive } from './wind.js';

export function makeShip() {
  const p = CONFIG.player;
  return {
    name: p.name,
    x: p.startX,
    y: p.startY,
    heading: -Math.PI / 2, // pointing north, out of Port Saltwind
    speed: 0,
    sail: 2, // 0 furled .. 3 full sail
    sailTarget: 2,
    hull: p.hullMax,
    crew: p.crewStart,
    gold: p.goldStart,
    cannons: p.cannonsStart,
    cargo: { rum: 6, spice: 0, silk: 0, powder: 4 },
    crewSplit: 1, // 0 = sails, 1 = balanced, 2 = guns
    reload: 0, // seconds until the guns are ready again
    grounded: false,
    bobPhase: Math.random() * 6,
    wake: [], // {x, y, life}
    sailTo: null, // {x, y} mouse-set destination, or null
  };
}

export function cargoUnits(ship) {
  return Object.values(ship.cargo).reduce((a, b) => a + b, 0);
}

export function cargoWeight(ship) {
  return cargoUnits(ship) * CONFIG.cargoWeightPerUnit;
}

// Speed factor from load: cargo in the hold and guns on the deck.
export function loadFactor(ship) {
  return clamp(1 - cargoWeight(ship) - ship.cannons * CONFIG.cannonWeightPerGun, 0.45, 1);
}

// Crew on the guns: 0, half or all of the gun-crew the cannons want.
export function gunCrewFactor(ship) {
  const wanted = ship.cannons * CONFIG.crewNeededPerGun;
  const assigned = ship.crewSplit === 0 ? 0 : ship.crewSplit === 1 ? ship.crew / 2 : ship.crew;
  return clamp(assigned / wanted, 0, 1);
}

export function reloadTime(ship) {
  const c = CONFIG.cannon;
  return c.reloadSlow + (c.reloadBase - c.reloadSlow) * gunCrewFactor(ship);
}

// Sail crew factor: more hands on the sheets, quicker turns and sail sets.
export function sailCrewFactor(ship) {
  return ship.crewSplit === 0 ? 1 : ship.crewSplit === 1 ? 0.85 : 0.7;
}

export function updateShip(ship, wind, input, dt) {
  const p = CONFIG.player;
  // Helm: A/D or Left/Right turn the ship; turning bites harder with way on.
  const turnInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const turnAuthority = clamp(Math.abs(ship.speed) / 60, 0.25, 1) * sailCrewFactor(ship);
  ship.heading += turnInput * p.turnRate * turnAuthority * dt;

  // Sail to a mouse-clicked point: steer towards it, ease off on arrival.
  if (ship.sailTo) {
    const want = Math.atan2(ship.sailTo.y - ship.y, ship.sailTo.x - ship.x);
    const diff = angleDiff(ship.heading, want);
    ship.heading += clamp(diff, -p.turnRate * turnAuthority * dt, p.turnRate * turnAuthority * dt);
    if (Math.hypot(ship.sailTo.x - ship.x, ship.sailTo.y - ship.y) < 60) ship.sailTo = null;
  }

  // Sails: W/S raise and lower canvas, one step at a time.
  if (input.sailUp) ship.sailTarget = Math.min(3, ship.sailTarget + 1);
  if (input.sailDown) ship.sailTarget = Math.max(0, ship.sailTarget - 1);
  ship.sail += clamp(ship.sailTarget - ship.sail, -dt * 1.5, dt * 1.5);

  // Drive: wind on the heading, times sail set, times load, times knots.
  const drive = windDrive(wind, ship.heading);
  const knots = wind.knots + wind.gust;
  const targetSpeed = p.maxSpeed * drive * (ship.sail / 3) * loadFactor(ship) * (0.55 + knots / 16);
  const rate = targetSpeed > ship.speed ? p.accel : p.accel * 2.2;
  ship.speed += clamp(targetSpeed - ship.speed, -rate * dt, rate * dt);
  ship.speed -= ship.speed * p.drag * dt * 0.25;

  const prevX = ship.x;
  const prevY = ship.y;
  ship.x += Math.cos(ship.heading) * ship.speed * dt;
  ship.y += Math.sin(ship.heading) * ship.speed * dt;
  // Stay inside the chart.
  ship.x = clamp(ship.x, 40, CONFIG.worldWidth - 40);
  ship.y = clamp(ship.y, 40, CONFIG.worldHeight - 40);

  if (ship.reload > 0) ship.reload -= dt;
  ship.bobPhase += dt * 1.6;
  ship.grounded = false;

  // Wake: fading foam dots behind the stern.
  if (Math.abs(ship.speed) > 20 && Math.random() < 0.6) {
    const bx = ship.x - Math.cos(ship.heading) * 26;
    const by = ship.y - Math.sin(ship.heading) * 26;
    ship.wake.push({ x: bx, y: by, life: 1 });
  }
  for (const w of ship.wake) w.life -= dt * 0.7;
  ship.wake = ship.wake.filter((w) => w.life > 0);

  return { prevX, prevY };
}

// How fast the ship is making, in knots, for the HUD.
export function speedKnots(ship) {
  return Math.abs(ship.speed) / 12;
}
