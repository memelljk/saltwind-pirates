// config.js — every tunable number for SALTWIND, in one place.
// A 2D canvas pirate game: sail a charted sea, trade cargo between ports,
// outgun enemy sails. All values are game design, not copied from anywhere.

export const CONFIG = {
  // World: a charted sea, wider than tall, sailed in every direction.
  worldWidth: 4200,
  worldHeight: 3000,
  viewWidth: 1280,
  viewHeight: 720,

  // Player ship.
  player: {
    name: 'Saltwind',
    startX: 640,
    startY: 2350,
    hullMax: 100,
    crewMax: 24,
    crewStart: 18,
    goldStart: 120,
    cannonsStart: 6,
    cannonsMax: 12,
    cargoMax: 40,
    turnRate: 1.55, // radians per second at full speed
    accel: 26, // px/s^2 from sails
    drag: 0.35, // 1/s
    maxSpeed: 150, // px/s with a fair wind, light load
  },

  // Wind: direction in radians, strength 0..12 knots. Shifts slowly.
  wind: {
    startDir: Math.PI * 0.78, // blowing from the south-west
    startKnots: 7,
    minKnots: 2,
    maxKnots: 12,
    shiftRate: 0.02, // rad/s drift
    gustPeriod: 23, // seconds between gusts
  },

  // Sailing into the wind: inside this half-angle of dead upwind the ship
  // is "in irons" and barely moves — tacking matters.
  ironsHalfAngle: 0.52, // ~30 degrees
  beamReachBonus: 1.18, // fastest point of sail

  // Cargo slows the ship; every crate costs speed, every gun costs crew.
  cargoWeightPerUnit: 0.011, // fractional speed loss per cargo unit
  cannonWeightPerGun: 0.012, // fractional speed loss per cannon
  crewNeededPerGun: 2, // crew to man one cannon at full reload speed

  // Cannons.
  cannon: {
    range: 340, // px, full powder
    reloadBase: 2.6, // seconds with a full gun crew
    reloadSlow: 5.5, // seconds with no gun crew
    ballSpeed: 520, // px/s
    damage: 9, // hull per hit
    spread: 0.06, // radians of scatter
    arcLife: 0.9, // seconds the aim arc stays drawn after firing
  },

  // Enemy sails: six named rivals with their own colours and tempers.
  enemies: [
    { name: 'Black Gull', sail: '#2b2b33', hull: 55, speed: 118, temper: 'hunter' },
    { name: "Widow's Mercy", sail: '#5c1f24', hull: 70, speed: 104, temper: 'hunter' },
    { name: 'Crimson Eel', sail: '#7a2e1d', hull: 45, speed: 132, temper: 'raider' },
    { name: 'Salt Hag', sail: '#3d4a2a', hull: 80, speed: 96, temper: 'blockader' },
    { name: 'Iron Mackerel', sail: '#31424e', hull: 60, speed: 122, temper: 'raider' },
    { name: 'Drowned Saint', sail: '#241f33', hull: 90, speed: 100, temper: 'hunter' },
  ],
  enemySight: 620, // px: chase the player inside this range
  enemyFireRange: 300,
  enemyFireDelay: 3.4, // seconds between enemy volleys

  // Trade goods. Each port buys low and sells high on different goods.
  goods: [
    { id: 'rum', name: 'Rum', base: 6 },
    { id: 'spice', name: 'Spice', base: 14 },
    { id: 'silk', name: 'Silk', base: 22 },
    { id: 'powder', name: 'Powder', base: 9 },
  ],

  ports: [
    { id: 'saltwind', name: 'Port Saltwind', x: 640, y: 2450, cheap: 'rum', dear: 'silk' },
    { id: 'coral', name: 'Coral Anchorage', x: 3300, y: 700, cheap: 'spice', dear: 'rum' },
    { id: 'smuggler', name: "Smuggler's Cove", x: 3500, y: 2500, cheap: 'silk', dear: 'powder' },
  ],
  dockRange: 190, // px from a port centre to trade

  // Sinking a rival pays gold and fills the log.
  plunderMin: 45,
  plunderMax: 140,
  scorePerGold: 1,
  scorePerSink: 150,
  scorePerPort: 60, // first visit to each port

  // Sea feel.
  waveAmp: 5,
  waveSpeed: 1.4,
  stormGust: 11, // knots during a storm shot
};

// Palette: deep teal sea, parchment chart, cream sails, brick-red rivals.
export const PALETTE = {
  seaDeep: '#0a3542',
  seaMid: '#0e4a5c',
  seaShallow: '#17708a',
  foam: '#cfe8dd',
  sand: '#d9c08a',
  sandDark: '#b89a5e',
  rock: '#5c5648',
  palm: '#2f6b3a',
  parchment: '#e9d6a4',
  parchmentDark: '#c9ae72',
  ink: '#2a2118',
  cream: '#f3e9c8',
  sailWhite: '#f6efdc',
  playerHull: '#6b3f22',
  playerTrim: '#c98f2e',
  enemyHull: '#3a2a22',
  gold: '#e8b93b',
  red: '#b3402e',
  hudBg: 'rgba(12, 26, 30, 0.82)',
  hudLine: '#c98f2e',
};
