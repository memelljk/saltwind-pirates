// enemy.js — the six rival sails: hunters, raiders and a blockader that
// patrol the chart, chase the player inside sight range, fire when close,
// and run when their hull is nearly gone. Each has a name and a temper.

import { CONFIG } from './config.js';
import { angleDiff, clamp, dist, int, makeRng } from './random.js';
import { windDrive } from './wind.js';

export function makeEnemies(seed) {
  const rng = makeRng(seed ^ 0x5eed);
  return CONFIG.enemies.map((def, i) => {
    // Spread the rivals across the open water, away from the home port.
    const x = 1000 + rng() * 2600;
    const y = 500 + rng() * 1900;
    return {
      id: i,
      name: def.name,
      sail: def.sail,
      hull: def.hull,
      hullMax: def.hull,
      speedMax: def.speed,
      temper: def.temper,
      x,
      y,
      heading: rng() * Math.PI * 2,
      speed: 0,
      patrolX: x,
      patrolY: y,
      patrolTimer: 6 + rng() * 8,
      fireTimer: 2 + rng() * 2,
      state: 'patrol', // patrol | chase | flee
      sunk: false,
      sinkTimer: 0,
      bobPhase: rng() * 6,
      wake: [],
    };
  });
}

export function updateEnemy(e, player, wind, dt, fireAt) {
  if (e.sunk) {
    e.sinkTimer += dt;
    return;
  }
  const d = dist(e.x, e.y, player.x, player.y);
  const prevState = e.state;
  if (e.hull < e.hullMax * 0.22) e.state = 'flee';
  else if (d < CONFIG.enemySight) e.state = 'chase';
  else e.state = 'patrol';
  if (e.state !== prevState && e.state === 'flee') {
    // A fleeing rival drops a little plunder over the side as it runs.
    e.dropped = true;
  }

  let wantHeading = e.heading;
  let wantSpeed = e.speedMax * 0.55;
  if (e.state === 'patrol') {
    e.patrolTimer -= dt;
    if (e.patrolTimer <= 0) {
      e.patrolTimer = 8 + Math.random() * 10;
      e.patrolX = clamp(e.x + (Math.random() - 0.5) * 900, 200, CONFIG.worldWidth - 200);
      e.patrolY = clamp(e.y + (Math.random() - 0.5) * 900, 200, CONFIG.worldHeight - 200);
    }
    wantHeading = Math.atan2(e.patrolY - e.y, e.patrolX - e.x);
    wantSpeed = e.speedMax * 0.5;
  } else if (e.state === 'chase') {
    // Hunters close straight in; raiders cut across the player's bow.
    const lead = e.temper === 'raider' ? 0.9 : 0.2;
    const tx = player.x + Math.cos(player.heading) * player.speed * lead;
    const ty = player.y + Math.sin(player.heading) * player.speed * lead;
    wantHeading = Math.atan2(ty - e.y, tx - e.x);
    wantSpeed = e.speedMax;
  } else {
    // Flee: run directly away from the player.
    wantHeading = Math.atan2(e.y - player.y, e.x - player.x);
    wantSpeed = e.speedMax * 1.05;
  }

  const turn = clamp(angleDiff(e.heading, wantHeading), -1.1 * dt, 1.1 * dt);
  e.heading += turn;
  const drive = windDrive(wind, e.heading);
  const target = wantSpeed * (0.5 + 0.5 * drive);
  e.speed += clamp(target - e.speed, -40 * dt, 40 * dt);
  e.x += Math.cos(e.heading) * e.speed * dt;
  e.y += Math.sin(e.heading) * e.speed * dt;
  e.x = clamp(e.x, 60, CONFIG.worldWidth - 60);
  e.y = clamp(e.y, 60, CONFIG.worldHeight - 60);
  e.bobPhase += dt * 1.5;

  // Fire a broadside when in range and the guns are loaded.
  e.fireTimer -= dt;
  if (e.state === 'chase' && d < CONFIG.enemyFireRange && e.fireTimer <= 0) {
    e.fireTimer = CONFIG.enemyFireDelay * (0.8 + Math.random() * 0.5);
    fireAt(e, player);
  }

  if (Math.abs(e.speed) > 20 && Math.random() < 0.4) {
    e.wake.push({ x: e.x - Math.cos(e.heading) * 24, y: e.y - Math.sin(e.heading) * 24, life: 1 });
  }
  for (const w of e.wake) w.life -= dt * 0.7;
  e.wake = e.wake.filter((w) => w.life > 0);
}

// Sink an enemy: mark it, pay out plunder, return the gold taken.
export function sinkEnemy(e, rng) {
  e.sunk = true;
  e.sinkTimer = 0;
  return int(rng, CONFIG.plunderMin, CONFIG.plunderMax);
}
