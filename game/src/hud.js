// hud.js — the heads-up display: top bar (gold, hull, crew, speed, wind),
// the crew & cargo panel on the left, the voyage log, and the trade panel
// that opens at a port. All drawn on the same canvas, in screen space.

import { CONFIG, PALETTE } from './config.js';
import { clamp } from './random.js';
import { cargoUnits, gunCrewFactor, loadFactor, speedKnots } from './ship.js';
import { computeScore, priceAt, tradeTip } from './cargo.js';
import { compassName, drawWindRose, windKnotsNow } from './wind.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  }
}

// Top bar: title, gold, hull, crew, speed, wind, score.
export function drawTopBar(ctx, state, w) {
  const ship = state.ship;
  panel(ctx, 0, 0, w, 44);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('⚓ SALTWIND', 14, 23);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = PALETTE.cream;
  let x = 190;
  const item = (label, value) => {
    ctx.fillStyle = '#9fb8a8';
    ctx.fillText(label, x, 23);
    x += ctx.measureText(label).width + 6;
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(value, x, 23);
    x += ctx.measureText(value).width + 22;
  };
  item('GOLD', `${ship.gold}`);
  item('SCORE', `${computeScore(state)}`);
  item('SPEED', `${speedKnots(ship).toFixed(1)} kn`);
  item('WIND', `${compassName(state.wind.dir)} ${windKnotsNow(state.wind).toFixed(0)} kn`);
  item('SAILS', `${Math.round(ship.sail)}/3`);
  // Hull bar on the right.
  const bw = 150;
  ctx.fillStyle = '#9fb8a8';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('HULL', w - bw - 130, 23);
  bar(ctx, w - bw - 78, 15, bw, 14, ship.hull / CONFIG.player.hullMax,
    ship.hull > 40 ? '#4caf6d' : '#c0392b', `${Math.round(ship.hull)}`);
  // Reload bar under the hull bar.
  const frac = ship.reload <= 0 ? 1 : 1 - ship.reload / 3;
  bar(ctx, w - bw - 78, 31, bw, 6, frac, '#e8b93b', '');
  ctx.fillStyle = '#9fb8a8';
  ctx.font = '11px Georgia, serif';
  ctx.fillText(ship.reload <= 0 ? 'GUNS READY' : 'RELOADING…', w - bw - 130, 35);
}

// Left panel: crew, cargo hold, cannons and the speed tradeoff, plainly
// shown so every choice reads at a glance.
export function drawCrewCargoPanel(ctx, state) {
  const ship = state.ship;
  const x = 12;
  const y = 56;
  const w = 218;
  const h = 268;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('CREW & CARGO', x + 12, y + 10);
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 32);
  ctx.lineTo(x + w - 12, y + 32);
  ctx.stroke();

  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = PALETTE.cream;
  let ly = y + 42;
  const row = (label, value) => {
    ctx.fillStyle = '#9fb8a8';
    ctx.fillText(label, x + 12, ly);
    ctx.fillStyle = PALETTE.cream;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 12, ly);
    ctx.textAlign = 'left';
    ly += 20;
  };
  row('Crew', `${ship.crew} / ${CONFIG.player.crewMax}`);
  row('Cannons', `${ship.cannons}  (crew ${Math.round(gunCrewFactor(ship) * 100)}% on guns)`);
  row('Cargo', `${cargoUnits(ship)} / ${CONFIG.player.cargoMax} crates`);
  row('Speed', `${Math.round(loadFactor(ship) * 100)}% — load slows her`);
  ly += 4;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('HOLD', x + 12, ly);
  ly += 18;
  ctx.font = '13px Georgia, serif';
  for (const g of CONFIG.goods) {
    const n = ship.cargo[g.id] || 0;
    ctx.fillStyle = '#9fb8a8';
    ctx.fillText(g.name, x + 12, ly);
    ctx.fillStyle = PALETTE.cream;
    ctx.textAlign = 'right';
    ctx.fillText(`${n} × ~${g.base}g`, x + w - 12, ly);
    ctx.textAlign = 'left';
    ly += 19;
  }
  ly += 4;
  ctx.fillStyle = '#9fb8a8';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('Crew posts: [1] sails  [2] even  [3] guns', x + 12, ly);
  ly += 17;
  ctx.fillText('W/S sails · A/D helm · SPACE fire', x + 12, ly);
  ly += 17;
  ctx.fillText('Click sea to sail there · T trade', x + 12, ly);
}

// Voyage log, bottom-left: the last few entries, newest on top.
export function drawLog(ctx, state, w, h) {
  const lines = state.log.slice(-4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '13px Georgia, serif';
  let y = h - 24 - lines.length * 19;
  for (const line of lines) {
    ctx.fillStyle = 'rgba(10, 20, 24, 0.7)';
    const lw = ctx.measureText(line).width + 12;
    ctx.fillRect(12, y - 2, lw, 18);
    ctx.fillStyle = '#d8e6d0';
    ctx.fillText(line, 18, y);
    y += 19;
  }
}

// Trade panel: opens at a port, lists every good with buy/sell prices.
export function drawTradePanel(ctx, state, w, h) {
  const port = state.dockedPort;
  if (!port) return;
  const pw = 460;
  const ph = 330;
  const x = (w - pw) / 2;
  const y = (h - ph) / 2;
  panel(ctx, x, y, pw, ph);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(port.name.toUpperCase(), x + 18, y + 14);
  ctx.fillStyle = '#9fb8a8';
  ctx.font = '13px Georgia, serif';
  ctx.fillText(tradeTip(port), x + 18, y + 42, pw - 36);
  let ly = y + 74;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText('GOOD', x + 18, ly);
  ctx.fillText('HAVE', x + 150, ly);
  ctx.fillText('BUY', x + 220, ly);
  ctx.fillText('SELL', x + 300, ly);
  ly += 22;
  ctx.font = '13px Georgia, serif';
  for (const g of CONFIG.goods) {
    const price = priceAt(port, g, state.seed);
    ctx.fillStyle = '#9fb8a8';
    ctx.fillText(g.name, x + 18, ly);
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(`${shipCargo(state, g.id)}`, x + 150, ly);
    ctx.fillText(`${price}g  [${g.id[0].toUpperCase()} buy]`, x + 220, ly);
    ctx.fillText(`${price}g  [Shift+${g.id[0].toUpperCase()} sell]`, x + 300, ly);
    ly += 22;
  }
  ly += 6;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('SHIPYARD', x + 18, ly);
  ly += 20;
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText(`[C] Cannon 90g  (${state.ship.cannons}/${CONFIG.player.cannonsMax})`, x + 18, ly);
  ly += 20;
  ctx.fillText(`[H] Hire sailor 25g  (${state.ship.crew}/${CONFIG.player.crewMax})`, x + 18, ly);
  ly += 20;
  ctx.fillText(`[R] Repair hull  (${Math.ceil((CONFIG.player.hullMax - state.ship.hull) / 2)}g)`, x + 18, ly);
  ly += 26;
  ctx.fillStyle = '#9fb8a8';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('Press T or Esc to cast off. Click a row, or use the keys.', x + 18, ly);
}

function shipCargo(state, id) {
  return state.ship.cargo[id] || 0;
}

// Wind rose + "in irons" warning, bottom-right above the minimap.
export function drawWindHud(ctx, state, w, h) {
  drawWindRose(ctx, w - 250, h - 215, 34, state.wind);
  ctx.textAlign = 'center';
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText('WIND', w - 250, h - 172);
  if (state.inIrons) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('IN IRONS — fall off the wind!', w / 2, 62);
  }
}

// Game over / victory overlay.
export function drawEndScreen(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(8, 18, 22, 0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(state.ship.hull <= 0 ? 'THE SALTWIND IS LOST' : 'LEGEND OF THE SALTWIND', w / 2, h / 2 - 90);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '17px Georgia, serif';
  ctx.fillText(`Score ${computeScore(state)}  ·  Gold ${state.ship.gold}  ·  Rivals sunk ${state.sunk}  ·  Ports visited ${state.portsVisited}`, w / 2, h / 2 - 30);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#9fb8a8';
  ctx.fillText('Press R to set sail again.', w / 2, h / 2 + 12);
}

// Title screen, drawn before the first sail.
export function drawTitle(ctx, w, h) {
  ctx.fillStyle = 'rgba(8, 18, 22, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('SALTWIND', w / 2, h / 2 - 110);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('A pirate game of wind, cargo and cannon fire', w / 2, h / 2 - 60);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#cfe0d4';
  ctx.fillText('Sail the charted sea. Buy rum cheap, sell it dear. Outgun six rival sails.', w / 2, h / 2 - 10);
  ctx.fillText('A/D steer · W/S sails · SPACE fire broadside · T trade at a port · click sea to sail there', w / 2, h / 2 + 30);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('Press ENTER to set sail', w / 2, h / 2 + 80);
}
