// cannon.js — cannonballs and the aim arc. A volley fires from one
// broadside at a time; while the mouse aims, a dashed arc is drawn on the
// water from the muzzle to the predicted splash point, so the player can
// see exactly where the shot will land.

import { CONFIG } from './config.js';
import { clamp, dist } from './random.js';
import { reloadTime } from './ship.js';

export function makeShots() {
  return []; // cannonballs in flight: {x, y, vx, vy, life, fromPlayer, damage}
}

// Fire a broadside from `ship` toward `aimAngle` (world radians).
// `side` is +1 (starboard) or -1 (port): the balls leave that side.
export function fireBroadside(balls, ship, aimAngle, side, fromPlayer) {
  const c = CONFIG.cannon;
  const n = fromPlayer ? ship.cannons : 4;
  const muzzle = 20; // px out from the ship's side
  for (let i = 0; i < n; i++) {
    const along = (i - (n - 1) / 2) * 7; // spread along the deck
    const px = ship.x + Math.cos(ship.heading) * along + Math.cos(aimAngle) * muzzle * side;
    const py = ship.y + Math.sin(ship.heading) * along + Math.sin(aimAngle) * muzzle * side;
    const spread = (Math.random() - 0.5) * 2 * c.spread;
    const a = aimAngle + spread;
    balls.push({
      x: px,
      y: py,
      vx: Math.cos(a) * c.ballSpeed + Math.cos(ship.heading) * ship.speed * 0.4,
      vy: Math.sin(a) * c.ballSpeed + Math.sin(ship.heading) * ship.speed * 0.4,
      life: c.range / c.ballSpeed,
      fromPlayer,
      damage: c.damage,
      splash: false,
      splashAge: 0,
    });
  }
  if (fromPlayer) ship.reload = reloadTime(ship);
}

// Advance balls; return hit events [{x, y, target, damage, sunk}] and
// splash points for the renderer.
export function updateBalls(balls, player, enemies, dt, onHit) {
  const events = [];
  for (const b of balls) {
    if (b.splash) {
      b.splashAge += dt;
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) {
      b.splash = true;
      b.splashAge = 0;
      continue;
    }
    if (b.fromPlayer) {
      for (const e of enemies) {
        if (e.sunk) continue;
        if (dist(b.x, b.y, e.x, e.y) < 30) {
          b.life = 0;
          b.splash = false;
          e.hull -= b.damage;
          events.push({ x: b.x, y: b.y, target: e, damage: b.damage });
          if (onHit) onHit(e, b.damage);
          break;
        }
      }
    } else if (dist(b.x, b.y, player.x, player.y) < 30) {
      b.life = 0;
      b.splash = false;
      player.hull = Math.max(0, player.hull - b.damage);
      events.push({ x: b.x, y: b.y, target: player, damage: b.damage });
    }
  }
  return { balls: balls.filter((b) => b.life > 0 || (b.splash && b.splashAge < 0.6)), events };
}

// Predicted splash point for an aim arc from `ship` at `aimAngle`.
export function aimPoint(ship, aimAngle) {
  const c = CONFIG.cannon;
  const t = c.range / c.ballSpeed;
  const vx = Math.cos(aimAngle) * c.ballSpeed + Math.cos(ship.heading) * ship.speed * 0.4;
  const vy = Math.sin(aimAngle) * c.ballSpeed + Math.sin(ship.heading) * ship.speed * 0.4;
  return { x: ship.x + vx * t, y: ship.y + vy * t, t };
}

// Draw the cannon aim arc on the water: a dashed curve from the muzzle
// through the mid-flight point to the predicted splash, plus a splash ring.
export function drawAimArc(ctx, ship, aimAngle, side, alpha) {
  const c = CONFIG.cannon;
  const muzzle = 20;
  const sx = ship.x + Math.cos(aimAngle) * muzzle * side;
  const sy = ship.y + Math.sin(aimAngle) * muzzle * side;
  const end = aimPoint(ship, aimAngle);
  // Arc sags slightly: control point pulled sideways for a curved feel.
  const mx = (sx + end.x) / 2 - Math.sin(aimAngle) * 26;
  const my = (sy + end.y) / 2 + Math.cos(aimAngle) * 26;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffd977';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx, my, end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Splash ring at the predicted landing.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(end.x, end.y, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(end.x, end.y, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function cannonsReady(ship) {
  return ship.reload <= 0;
}

export function reloadFraction(ship) {
  const total = reloadTime(ship);
  return clamp(1 - ship.reload / total, 0, 1);
}
