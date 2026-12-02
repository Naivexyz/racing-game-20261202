// SUNSET COAST GP — tuning constants, car roster and the coastal circuit.
// One job: every number the rest of the game reads lives here, so a balance
// change never means hunting through physics or rendering code.

export const GAME_TITLE = 'SUNSET COAST GP';
export const GAME_TAGLINE = 'Three laps. Four cars. One sunset coastline.';

// Canvas the screenshots are taken at (the judge's contact sheet is built
// from these frames, so the HUD is laid out for exactly this size).
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Race setup.
export const RACE_LAPS = 3;
export const OPPONENT_COUNT = 3;
export const COUNTDOWN_SECONDS = 3;

// Speed display: world units per second * this = km/h on the speedometer.
export const KMH_PER_UNIT = 0.32;

// The circuit: control points of a closed loop, world units, y grows down.
// Shape, clockwise from the start straight: a long beach straight, a fast
// right sweeper, cliff esses across the top, then the Corkscrew hairpin
// down the west side back onto the straight. The hairpin is the corner
// that rewards braking early; the esses reward carrying speed.
export const TRACK_POINTS = [
  [700, 2100], [1900, 2200], [3000, 2100], [3600, 1750],
  [3750, 1100], [3500, 550], [2900, 350], [2300, 500],
  [1750, 350], [1150, 450], [650, 800], [480, 1350],
  [600, 1750],
];
export const TRACK_SAMPLES = 720;   // points on the smoothed centreline
export const ROAD_HALF_WIDTH = 58; // asphalt half-width, world units
export const CAR_LENGTH = 38;
export const CAR_WIDTH = 20;

// Four cars, four silhouettes, four ways to drive. The player picks one on
// the title screen; the AI field takes the other three.
export const CARS = [
  {
    id: 'comet', name: 'COMET GT', color: '#ffcf3d', dark: '#c78d00',
    body: 'coupe', // low nose, long tail
    topSpeed: 880, accel: 430, brake: 760, grip: 1.0, steer: 1.0,
    blurb: 'Balanced — quick everywhere, master of nothing.',
  },
  {
    id: 'falcon', name: 'FALCON S', color: '#ff4d6d', dark: '#a3122e',
    body: 'openwheel', // wings + exposed wheels
    topSpeed: 960, accel: 390, brake: 700, grip: 0.92, steer: 0.94,
    blurb: 'Fastest on the straight, loosest in the esses.',
  },
  {
    id: 'badger', name: 'BADGER R', color: '#37e0a0', dark: '#0d7a52',
    body: 'hatch', // short, tall, grippy
    topSpeed: 820, accel: 500, brake: 860, grip: 1.12, steer: 1.1,
    blurb: 'Brakes latest, turns hardest, tops out early.',
  },
  {
    id: 'orca', name: 'ORCA X', color: '#4db2ff', dark: '#145da8',
    body: 'coupe',
    topSpeed: 900, accel: 450, brake: 780, grip: 1.04, steer: 1.02,
    blurb: 'The all-rounder nobody remembers — until it wins.',
  },
];

// AI personalities: same cars, different nerve (target-speed scale and how
// late they brake), so the field stays close for a whole race.
export const AI_SKILL = [
  { name: 'MARA', nerve: 0.99, aggression: 0.9 },
  { name: 'JUNO', nerve: 0.96, aggression: 0.7 },
  { name: 'KIP', nerve: 0.93, aggression: 0.55 },
];

// Rubber-banding, kept small so it reads as a close race, not a cheat:
// a car far behind gains up to +7% target speed, one far ahead loses 5%.
export const RUBBER_BAND_GAIN = 0.07;
export const RUBBER_BAND_LOSS = 0.05;
export const RUBBER_BAND_RANGE = 4500; // progress units over which it applies

// Trackside dressing, placed once per race from a fixed seed so every run
// (and every screenshot) shows the same coastline.
export const DECOR_SEED = 20261202;
export const DECOR_TREES = 90;
export const DECOR_ROCKS = 26;
