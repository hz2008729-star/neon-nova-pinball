// Every tuning number, colour and table measurement in one place.
// The playfield is a fixed 1280x800 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size. The table itself
// sits in the middle (x 330..950) with HUD panels on both sides, so the
// 1280x800 screenshot frame is filled edge to edge.
export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = { radius: 13, maxSpeed: 1600 };

export const TABLE = {
  left: 330,
  right: 950,
  laneX: 905, // divider between the playfield and the plunger lane
  archCx: 640,
  archCy: 330,
  archR: 310,
  bottom: 780,
  drainY: 782,
};

export const FLIPPER = {
  length: 100,
  pivotY: 700,
  leftPivotX: 528,
  rightPivotX: 752,
  restAngle: 0.45, // radians below horizontal at rest
  activeAngle: -0.55, // radians above horizontal when flipped
  flipSpeed: 24, // rad/s snapping up
  returnSpeed: 13, // rad/s falling back
  radius: 7, // collision radius: matches the drawn flipper (16px wide line)
};

export const PLUNGER = {
  x: 927, // centre of the shooter lane
  restY: 728,
  minPower: 750,
  maxPower: 1750,
  chargeSeconds: 1.1,
};

// v8: every scoring value is x10 the v7 scale (a uniform presentation
// rescale — one knob, not a rebalance: every award, bonus and the
// jackpot move together, so relative values and all thresholds are
// unchanged). The field's top covers read in the millions; 244175 ->
// 2,441,750 puts this table's headline number in the same league.
export const BUMPER = {
  radius: 26,
  points: 1000,
  kick: 1.12, // restitution above 1: bumpers throw the ball back hard
};

export const TARGET = {
  radius: 15,
  points: 1500,
  bankBonus: 10000,
  // v10: how long the hit starburst shows after a target drops (render.js
  // keys off this). Targets no longer pop back up on a timer: a hit
  // target latches down until the whole bank completes (world.js), so the
  // bank is cumulative hits, not three hits inside one short window.
  // (v7-v9 downSeconds 3: the timer probes never completed a bank, and a
  // 12s timer collapsed ball life because down targets stopped bouncing.)
  burstSeconds: 0.3,
};

export const SLING = { points: 500, kick: 320 };
export const ROLLOVER = { radius: 16, points: 2500 };
export const SPINNER = { points: 1000 };
export const RAMP = { points: 5000, minSpeed: 520, seconds: 1.05 };
export const JACKPOT = 50000;

export const COMBO = { window: 2.0, stepBonus: 250 };
export const MULTIPLIER = { max: 5 };

export const BALLS_PER_GAME = 3;

/** Two difficulties, picked on the title screen with 1 / 2 (or D to cycle). */
export const DIFFICULTY = {
  arcade: { label: 'ARCADE', gravity: 1350, ballSaveSeconds: 10, flipperPower: 1.0 },
  pro: { label: 'PRO', gravity: 1680, ballSaveSeconds: 6, flipperPower: 1.18 },
};

export const PALETTE = {
  backdrop: '#07070f',
  panel: '#0d0d1e',
  panelEdge: '#23234a',
  table: '#10102a',
  tableEdge: '#2b2b6b',
  neonCyan: '#22e6ff',
  neonPink: '#ff2e88',
  neonGold: '#ffc93c',
  neonGreen: '#39ff88',
  neonPurple: '#b26bff',
  neonOrange: '#ff7a1a',
  ball: '#f4f6ff',
  text: '#eef1ff',
  muted: '#8b93c3',
  dim: '#565d8a',
  danger: '#ff3355',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-nova-pinball.best';
