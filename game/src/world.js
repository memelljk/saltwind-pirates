// world.js — the charted sea: islands, ports, reefs and the routes
// between them. Islands are fixed hand-placed shapes (not copied from any
// real map); ports sit on the three biggest landfalls.

import { CONFIG } from './config.js';
import { makeRng, range } from './random.js';

// One island: a blobby polygon around a centre, with a beach ring.
function makeIsland(rng, cx, cy, radius, points) {
  const outline = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = radius * range(rng, 0.72, 1.18);
    outline.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.78 });
  }
  return { cx, cy, radius, outline, palms: Math.floor(radius / 26) };
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const islands = [
    makeIsland(rng, 1500, 900, 210, 9), // Gull Rock
    makeIsland(rng, 2350, 1650, 260, 10), // Widow's Isle
    makeIsland(rng, 1150, 1750, 150, 8), // Turtle Back
    makeIsland(rng, 2900, 2050, 190, 9), // Eel Reef isle
    makeIsland(rng, 2100, 480, 170, 8), // North Beacon
    makeIsland(rng, 3800, 1400, 150, 8), // Far Candle
    makeIsland(rng, 700, 1150, 120, 7), // Salt Cay
  ];

  // Palm clusters, seeded per island, for the renderer's tree dots.
  for (const isle of islands) {
    const prng = makeRng(seed + Math.floor(isle.cx) + Math.floor(isle.cy));
    isle.trees = [];
    for (let i = 0; i < isle.palms; i++) {
      const a = prng() * Math.PI * 2;
      const r = isle.radius * 0.55 * Math.sqrt(prng());
      isle.trees.push({ x: isle.cx + Math.cos(a) * r, y: isle.cy + Math.sin(a) * r * 0.7 });
    }
  }

  const ports = CONFIG.ports.map((p) => ({ ...p, visited: false }));

  // Named chart labels the renderer draws on the sea.
  const labels = [
    { x: 1500, y: 900, text: 'GULL ROCK' },
    { x: 2350, y: 1650, text: "WIDOW'S ISLE" },
    { x: 1150, y: 1750, text: 'TURTLE BACK' },
    { x: 2900, y: 2050, text: 'EEL REEF' },
    { x: 2100, y: 480, text: 'NORTH BEACON' },
    { x: 700, y: 1150, text: 'SALT CAY' },
    { x: 1950, y: 2600, text: 'THE SALTWIND ROADS' },
    { x: 3100, y: 1200, text: 'OPEN WATER' },
  ];

  return { islands, ports, labels, width: CONFIG.worldWidth, height: CONFIG.worldHeight };
}

// True when (x, y) is on dry land (inside any island polygon).
export function isLand(world, x, y) {
  for (const isle of world.islands) {
    if (Math.hypot(x - isle.cx, y - isle.cy) > isle.radius * 1.25) continue;
    if (pointInPolygon(x, y, isle.outline)) return true;
  }
  return false;
}

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

// Nearest port within dock range, or null.
export function portInRange(world, x, y) {
  for (const port of world.ports) {
    if (Math.hypot(x - port.x, y - port.y) <= CONFIG.dockRange) return port;
  }
  return null;
}

// Push a ship out of land: slide it back along its last step.
export function resolveLandCollision(world, ship, prevX, prevY) {
  if (!isLand(world, ship.x, ship.y)) return;
  ship.x = prevX;
  ship.y = prevY;
  ship.speed *= 0.25; // grounding scrapes the hull and kills speed
  ship.grounded = true;
}
