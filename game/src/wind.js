// wind.js — the wind: a direction and a strength in knots that drift and
// gust, and the one function that matters: how much drive the wind gives
// a ship on a given heading. Sailing dead upwind is "in irons".

import { CONFIG, PALETTE } from './config.js';
import { angleDiff, clamp, lerp } from './random.js';

export function makeWind() {
  return {
    dir: CONFIG.wind.startDir, // direction the wind blows TOWARDS
    knots: CONFIG.wind.startKnots,
    gust: 0, // extra knots riding on top, fades out
    gustTimer: 8,
    time: 0,
  };
}

// Advance the wind one step. Direction wanders slowly; gusts come and go.
export function updateWind(wind, dt) {
  wind.time += dt;
  wind.dir += Math.sin(wind.time * 0.05) * CONFIG.wind.shiftRate * dt;
  wind.gustTimer -= dt;
  if (wind.gustTimer <= 0) {
    wind.gustTimer = CONFIG.wind.gustPeriod * (0.7 + Math.random() * 0.6);
    wind.gust = 2 + Math.random() * 3;
  }
  wind.gust = Math.max(0, wind.gust - dt * 0.55);
  const target = CONFIG.wind.startKnots + Math.sin(wind.time * 0.11) * 2.2;
  wind.knots = lerp(wind.knots, clamp(target, CONFIG.wind.minKnots, CONFIG.wind.maxKnots), dt * 0.08);
}

export function windKnotsNow(wind) {
  return wind.knots + wind.gust;
}

// Drive factor 0..~1.2 for a ship heading `heading` under this wind.
// 0 = dead upwind (in irons), ~1 = running before it, bonus on a beam reach.
export function windDrive(wind, heading) {
  const toWind = Math.abs(angleDiff(heading, wind.dir + Math.PI)); // 0 = facing the wind
  const irons = CONFIG.ironsHalfAngle;
  if (toWind < irons) {
    return 0.06 + 0.25 * (toWind / irons); // barely creeping, sails luffing
  }
  const t = (toWind - irons) / (Math.PI - irons); // 0 upwind .. 1 downwind
  const reach = Math.sin(t * Math.PI); // peaks at a beam reach
  return clamp(0.55 + 0.45 * t + 0.22 * reach * (CONFIG.beamReachBonus - 1) + 0.18 * reach, 0, 1.22);
}

// Compass point name for a direction the wind blows towards.
export function compassName(radians) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((-radians + Math.PI / 2) / (Math.PI / 4) + 8) % 8) % 8;
  return points[idx];
}

// Draw the wind rose (compass + wind arrow) on the HUD canvas.
export function drawWindRose(ctx, x, y, r, wind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = PALETTE.parchment;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Compass ticks and N/E/S/W letters.
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold ${Math.round(r * 0.42)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const label = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i];
    const lx = Math.cos(a) * r * 0.72;
    const ly = Math.sin(a) * r * 0.72;
    ctx.fillText(label, lx, ly);
  }
  // Wind arrow: points where the wind blows towards.
  const wa = wind.dir;
  const ax = Math.cos(wa) * r * 0.52;
  const ay = Math.sin(wa) * r * 0.52;
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-ax, -ay);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - Math.cos(wa - 0.5) * 10, ay - Math.sin(wa - 0.5) * 10);
  ctx.lineTo(ax - Math.cos(wa + 0.5) * 10, ay - Math.sin(wa + 0.5) * 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
