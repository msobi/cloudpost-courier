// Cloudpost Courier — shared tuning: the island, the runway, the aeroplane
// and the mail route. Everything else reads its numbers from here, so the
// game can be rebalanced in one place.

// The world is measured in metres. Sea level is y = 0 and north is -z,
// so a compass heading of 000 flies toward -z and 090 toward +x.
export const WORLD = {
  terrainSize: 2400,
  terrainSegments: 150,
  islandRadius: 900,
  ceiling: 320,
};

// The strip sits on a flattened shelf at the island's heart, along the
// north-south line. The terrain function in world.js levels the ground to
// RUNWAY.height inside this rectangle.
export const RUNWAY = {
  centerX: 0,
  centerZ: 0,
  halfLength: 170,
  halfWidth: 15,
  height: 16,
};

// Flight model numbers: an honest little arcade model. Throttle sets a
// target speed, climbing bleeds speed and diving gains it, lift fades
// toward the stall, and a banked wing is what turns the aeroplane.
export const PLANE = {
  maxSpeed: 68, // m/s at full throttle, level
  idleSpeed: 0,
  acceleration: 0.45, // how fast speed chases the throttle target, per second
  climbBleed: 6.5, // m/s of speed lost per second in a full climb
  stallSpeed: 21, // lift is full above this, gone below 14
  liftFull: 30,
  liftGone: 14,
  sinkAtStall: 11, // m/s of sink with no lift
  pitchRate: 1.05, // rad/s the nose answers the stick
  rollRate: 2.1, // rad/s the wings answer the stick
  maxPitch: 0.62,
  maxRoll: 1.15,
  rotateSpeed: 26, // ground speed where the nose may rise
  liftoffSpeed: 28,
  gearClearance: 1.15, // fuselage centre height above the ground on its wheels
  hardVertical: -7.5, // touchdown sink rate that breaks the aeroplane
  hardSpeed: 46, // touchdown speed that breaks the aeroplane
};

// The mail run: eight rings in a circuit of the island, the last one on the
// runway line so a clean run home is a straight final approach.
export const COURSE = [
  { name: 'North Climb', pos: [0, 58, -330] },
  { name: 'Eagle Ridge', pos: [330, 78, -430] },
  { name: 'East Reach', pos: [580, 60, -40] },
  { name: 'Lighthouse Pass', pos: [545, 48, 320] },
  { name: 'South Shore', pos: [240, 42, 470] },
  { name: 'Turbine Ridge', pos: [-280, 70, 390] },
  { name: 'West Reach', pos: [-500, 58, -20] },
  { name: 'Final Gate', pos: [0, 34, 430] },
];
export const RING_RADIUS = 16;

export const SCORING = {
  ring: 250,
  needleBonus: 100, // passing within a few metres of the ring's centre
  needleRadius: 6.5,
  timeBonusPerSecond: 5, // par time below
  parSeconds: 300,
  smoothLanding: 300, // sink gentler than 2 m/s
  firmLanding: 150, // sink gentler than 4 m/s
  fuelPerPoint: 4, // each percent of fuel left at touchdown
};

export const FUEL = {
  tank: 100,
  baseBurn: 0.16, // per second, engine ticking over
  throttleBurn: 0.62, // per second at full throttle, on top of the base
  lowWarning: 25,
};

// Fixed simulation step; the render loop accumulates real time into these.
export const STEP = 1 / 120;
