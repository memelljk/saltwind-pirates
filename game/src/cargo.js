// cargo.js — the trade economy. Each port sells one good cheap and buys
// another dear; prices wobble per port and per visit, so a captain who
// sails the triangle (rum -> spice -> silk) turns a profit, and a hold
// full of cargo is a hold full of speed lost.

import { CONFIG } from './config.js';
import { clamp, int, makeRng } from './random.js';
import { cargoUnits } from './ship.js';

// Price of one unit of `good` at `port`, with a seeded wobble.
export function priceAt(port, good, seed) {
  const rng = makeRng(seed + port.id.length * 131 + good.id.length * 17);
  const base = good.base;
  let mult = 1 + (rng() - 0.5) * 0.3;
  if (port.cheap === good.id) mult *= 0.62;
  if (port.dear === good.id) mult *= 1.55;
  return Math.max(1, Math.round(base * mult));
}

// Buy one unit: returns true when the deal went through.
export function buyGood(state, port, goodId) {
  const good = CONFIG.goods.find((g) => g.id === goodId);
  if (!good) return false;
  if (cargoUnits(state.ship) >= CONFIG.player.cargoMax) return false;
  const price = priceAt(port, good, state.seed);
  if (state.ship.gold < price) return false;
  state.ship.gold -= price;
  state.ship.cargo[goodId] = (state.ship.cargo[goodId] || 0) + 1;
  state.log.push(`Bought 1 ${good.name} at ${port.name} for ${price} gold.`);
  return true;
}

// Sell one unit: returns true when the deal went through.
export function sellGood(state, port, goodId) {
  const good = CONFIG.goods.find((g) => g.id === goodId);
  if (!good) return false;
  if ((state.ship.cargo[goodId] || 0) <= 0) return false;
  const price = priceAt(port, good, state.seed);
  state.ship.gold += price;
  state.ship.cargo[goodId] -= 1;
  state.log.push(`Sold 1 ${good.name} at ${port.name} for ${price} gold.`);
  return true;
}

// Buy a cannon at a port (max 12): heavy, slow, and worth every coin.
export function buyCannon(state, port) {
  const cost = 90;
  if (state.ship.cannons >= CONFIG.player.cannonsMax) return false;
  if (state.ship.gold < cost) return false;
  state.ship.gold -= cost;
  state.ship.cannons += 1;
  state.log.push(`Bought a cannon at ${port.name} for ${cost} gold. Now ${state.ship.cannons} guns.`);
  return true;
}

// Hire crew at a port (max 24): more hands, faster sails and guns.
export function hireCrew(state, port) {
  const cost = 25;
  if (state.ship.crew >= CONFIG.player.crewMax) return false;
  if (state.ship.gold < cost) return false;
  state.ship.gold -= cost;
  state.ship.crew += 1;
  state.log.push(`Hired a sailor at ${port.name} for ${cost} gold. Crew ${state.ship.crew}.`);
  return true;
}

// Repair the hull at a port: 1 gold per 2 hull, up to full.
export function repairHull(state, port) {
  const missing = CONFIG.player.hullMax - state.ship.hull;
  if (missing <= 0) return false;
  const cost = Math.ceil(missing / 2);
  if (state.ship.gold < cost) return false;
  state.ship.gold -= cost;
  state.ship.hull = CONFIG.player.hullMax;
  state.log.push(`Repaired the hull at ${port.name} for ${cost} gold.`);
  return true;
}

// Score: gold in the purse + cargo value + plunder + first visits.
export function computeScore(state) {
  const cargoValue = CONFIG.goods.reduce(
    (sum, g) => sum + (state.ship.cargo[g.id] || 0) * g.base,
    0,
  );
  return (
    state.ship.gold * CONFIG.scorePerGold +
    cargoValue +
    state.sunk * CONFIG.scorePerSink +
    state.portsVisited * CONFIG.scorePerPort
  );
}

// Suggested trade: the best cheap->dear route from this port, for the HUD.
export function tradeTip(port) {
  const cheap = CONFIG.goods.find((g) => g.id === port.cheap);
  const dear = CONFIG.goods.find((g) => g.id === port.dear);
  const other = CONFIG.ports.find((p) => p.dear === port.cheap);
  return `Buy ${cheap.name} cheap here — sell it dear at ${other ? other.name : 'another port'}. ${dear.name} fetches a fine price here.`;
}
