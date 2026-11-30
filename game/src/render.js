// render.js — everything the eye sees: the sea and its swell, the charted
// islands and ports, the ships (player cream sails, rivals brick-red),
// cannonballs, splashes, wakes, and the chart minimap. No game logic here.

import { CONFIG, PALETTE } from './config.js';
import { clamp, lerp } from './random.js';
import { aimPoint } from './cannon.js';

function seaColorAt(depth) {
  // depth 0 (shallow, near land) .. 1 (open water)
  const a = [23, 112, 138];
  const b = [10, 53, 66];
  const c = [0, 1, 2].map((i) => Math.round(lerp(a[i], b[i], depth)));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export function drawSea(ctx, cam, time, world, storm) {
  const { x: vx, y: vy, w, h } = cam;
  ctx.fillStyle = seaColorAt(1);
  ctx.fillRect(vx, vy, w, h);

  // Swell: long sine bands drifting across the water.
  const swell = storm ? 1.8 : 1;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = PALETTE.foam;
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y0 = vy + ((i * 137 + time * 22) % (h + 160)) - 80;
    ctx.beginPath();
    for (let x = vx - 20; x <= vx + w + 20; x += 46) {
      const y = y0 + Math.sin(x * 0.012 + time * 1.3 + i) * 7 * swell;
      if (x === vx - 20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Shallow rings around islands, then the islands themselves.
  for (const isle of world.islands) {
    ctx.fillStyle = 'rgba(23, 112, 138, 0.55)';
    ctx.beginPath();
    ctx.ellipse(isle.cx, isle.cy, isle.radius * 1.28, isle.radius * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const isle of world.islands) {
    drawIsland(ctx, isle, time);
  }

  // Chart labels, in faded ink capitals on the water.
  ctx.save();
  ctx.fillStyle = 'rgba(233, 214, 164, 0.5)';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const label of world.labels) {
    ctx.fillText(label.text, label.x, label.y);
  }
  ctx.restore();

  // Ports: anchor mark + name.
  for (const port of world.ports) {
    drawPort(ctx, port, time);
  }
}

function drawIsland(ctx, isle, time) {
  ctx.save();
  // Sand ring.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.moveTo(isle.outline[0].x, isle.outline[0].y);
  for (let i = 1; i < isle.outline.length; i++) ctx.lineTo(isle.outline[i].x, isle.outline[i].y);
  ctx.closePath();
  ctx.fill();
  // Green heart.
  ctx.fillStyle = '#7a9a4e';
  ctx.beginPath();
  ctx.ellipse(isle.cx, isle.cy, isle.radius * 0.62, isle.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Palms: little dark dots with a sway.
  ctx.fillStyle = PALETTE.palm;
  for (const t of isle.trees) {
    const sway = Math.sin(time * 1.2 + t.x * 0.05) * 1.5;
    ctx.beginPath();
    ctx.arc(t.x + sway, t.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPort(ctx, port, time) {
  ctx.save();
  ctx.translate(port.x, port.y);
  // Wooden jetty.
  ctx.fillStyle = '#7a5a33';
  ctx.fillRect(-34, -6, 68, 12);
  ctx.fillStyle = '#5d4426';
  ctx.fillRect(-34, 6, 68, 5);
  // Anchor icon bobbing on the water.
  const bob = Math.sin(time * 2 + port.x) * 2;
  ctx.translate(0, -26 + bob);
  ctx.strokeStyle = PALETTE.parchment;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 4, 7, 0, Math.PI * 2);
  ctx.moveTo(0, -8);
  ctx.lineTo(0, 12);
  ctx.moveTo(-8, 2);
  ctx.lineTo(8, 2);
  ctx.stroke();
  ctx.restore();
  // Name tag.
  ctx.save();
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10, 20, 24, 0.75)';
  const w = ctx.measureText(port.name).width + 14;
  ctx.fillRect(port.x - w / 2, port.y + 16, w, 20);
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText(port.name, port.x, port.y + 26);
  ctx.restore();
}

// One ship: hull, deck, masts, sails, flag. `opts` picks the palette and
// whether the sails are set full (player) or reefed (rivals).
export function drawShip(ctx, x, y, heading, bob, opts) {
  const { hullColor, trimColor, sailColor, sailSet, scale, flagColor } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  const rock = Math.sin(bob) * 0.045;
  ctx.rotate(rock);
  ctx.scale(scale, scale);
  // Hull: a long pointed shape, bow to the right.
  ctx.fillStyle = hullColor;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(18, -11, -14, -10);
  ctx.quadraticCurveTo(-26, -6, -26, 0);
  ctx.quadraticCurveTo(-26, 6, -14, 10);
  ctx.quadraticCurveTo(18, 11, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Deck line and gun ports.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-20, -6);
  ctx.lineTo(22, -6);
  ctx.moveTo(-20, 6);
  ctx.lineTo(22, 6);
  ctx.stroke();
  ctx.fillStyle = '#1c1410';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-12 + i * 12, -8, 1.8, 0, Math.PI * 2);
    ctx.arc(-12 + i * 12, 8, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Masts and sails: two triangles billowing with the sail set.
  const billow = 2 + sailSet * 3;
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(-2, -1.5, 3, 3);
  ctx.fillRect(-16, -1.5, 3, 3);
  drawSail(ctx, -1, -billow, sailColor, sailSet);
  drawSail(ctx, -15, -billow * 0.8, sailColor, sailSet * 0.85);
  // Flag at the stern.
  ctx.fillStyle = flagColor;
  ctx.beginPath();
  ctx.moveTo(-26, -14);
  ctx.lineTo(-14, -10);
  ctx.lineTo(-26, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSail(ctx, mastX, billow, color, set) {
  const h = 13 + set * 9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(mastX, -h);
  ctx.quadraticCurveTo(mastX + billow, 0, mastX, h);
  ctx.quadraticCurveTo(mastX - billow * 0.7, 0, mastX, -h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawWake(ctx, wake) {
  ctx.save();
  for (const w of wake) {
    ctx.globalAlpha = w.life * 0.35;
    ctx.fillStyle = PALETTE.foam;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 3 + (1 - w.life) * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBalls(ctx, balls) {
  ctx.save();
  for (const b of balls) {
    if (b.splash) {
      // Splash: an expanding white ring that fades out within half a second.
      ctx.globalAlpha = Math.max(0, 0.85 - b.splashAge * 1.4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4 + b.splashAge * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#14100c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 200, 90, 0.7)';
      ctx.beginPath();
      ctx.arc(b.x - b.vx * 0.008, b.y - b.vy * 0.008, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Hit flashes: brief orange rings where balls struck home.
export function drawHits(ctx, hits, time) {
  ctx.save();
  for (const h of hits) {
    const age = time - h.at;
    if (age > 0.5) continue;
    ctx.globalAlpha = 1 - age * 2;
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 8 + age * 40, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Sinking ship: tilts and slides under over ~3 seconds.
export function drawSinking(ctx, e, time) {
  const t = clamp(e.sinkTimer / 3, 0, 1);
  ctx.save();
  ctx.globalAlpha = 1 - t;
  drawShip(ctx, e.x, e.y + t * 26, e.heading, e.bobPhase, {
    hullColor: PALETTE.enemyHull,
    trimColor: '#8a6a3a',
    sailColor: e.sail,
    sailSet: 0.4,
    scale: 1 - t * 0.25,
    flagColor: PALETTE.red,
  });
  ctx.restore();
  if (t < 0.6) {
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.5;
    ctx.strokeStyle = PALETTE.foam;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, 20 + t * 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// Chart minimap: parchment rectangle with islands, ports, ships and wind.
export function drawMinimap(ctx, world, player, enemies, wind, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(233, 214, 164, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  const sx = w / CONFIG.worldWidth;
  const sy = h / CONFIG.worldHeight;
  // Sea tint inside the chart.
  ctx.fillStyle = '#b8d4c2';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  for (const isle of world.islands) {
    ctx.fillStyle = PALETTE.sandDark;
    ctx.beginPath();
    ctx.ellipse(x + isle.cx * sx, y + isle.cy * sy, isle.radius * sx * 1.1, isle.radius * sy * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const port of world.ports) {
    ctx.fillStyle = PALETTE.red;
    ctx.beginPath();
    ctx.arc(x + port.x * sx, y + port.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of enemies) {
    if (e.sunk) continue;
    ctx.fillStyle = '#7a1f1f';
    ctx.beginPath();
    ctx.arc(x + e.x * sx, y + e.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player: gold triangle pointing along the heading.
  ctx.fillStyle = '#8a5a00';
  ctx.save();
  ctx.translate(x + player.x * sx, y + player.y * sy);
  ctx.rotate(player.heading);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Wind arrow on the chart.
  const wx = x + w - 26;
  const wy = y + 22;
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx - Math.cos(wind.dir) * 10, wy - Math.sin(wind.dir) * 10);
  ctx.lineTo(wx + Math.cos(wind.dir) * 10, wy + Math.sin(wind.dir) * 10);
  ctx.stroke();
  ctx.restore();
}
