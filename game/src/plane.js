// Cloudpost Courier — the aeroplane: a low-poly propeller mail plane
// built from primitives, and the flight model that flies it.
//
// The model is honest arcade physics: throttle chases a target speed,
// climbing bleeds speed, lift fades toward the stall and the nose drops,
// and a banked wing turns the aeroplane (the turn rate is the banked-turn
// formula, g·tan(roll)/speed, softened). On the ground it rolls, steers
// with the stick, brakes with S, and lifts off when the pilot rotates
// past flying speed.

import { PLANE, RUNWAY, WORLD } from './config.js';
import { terrainHeight } from './world.js';

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The ground the wheels feel: dry land, or the sea's surface. */
export function groundHeightAt(x, z) {
  return Math.max(terrainHeight(x, z), 0.05);
}

export function onRunwayRect(x, z) {
  return Math.abs(x - RUNWAY.centerX) <= RUNWAY.halfWidth + 2 && Math.abs(z - RUNWAY.centerZ) <= RUNWAY.halfLength + 2;
}

function buildPlaneMesh() {
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3e9d2, roughness: 0.6, metalness: 0.08 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd64533, roughness: 0.55, metalness: 0.08 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d3038, roughness: 0.12, metalness: 0.55 });
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.8, 5.6, 12), cream);
  body.geometry.rotateX(Math.PI / 2);
  group.add(body);
  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 10), red);
  cowl.position.z = -2.75;
  cowl.scale.set(1, 1, 0.8);
  group.add(cowl);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), glass);
  canopy.position.set(0, 0.52, -0.35);
  canopy.scale.set(0.95, 0.75, 1.7);
  group.add(canopy);
  // The red cheatline down each side.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 4.4), red);
    stripe.position.set(side * 0.72, 0.05, 0.15);
    group.add(stripe);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.16, 1.75), cream);
  wing.position.set(0, -0.18, -0.55);
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.75), red);
    tip.position.set(side * 4.85, -0.18, -0.55);
    group.add(tip);
    // Struts from the fuselage down to the wing.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 5), dark);
    strut.position.set(side * 1.35, -0.55, -0.55);
    strut.rotation.z = side * 0.9;
    group.add(strut);
    // Navigation lights: red to port, green to starboard, always lit.
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3b30 : 0x2eff7a }));
    nav.position.set(side * 5.3, -0.18, -0.55);
    group.add(nav);
  }
  // Ailerons that answer the stick.
  const aileronGeo = new THREE.BoxGeometry(2.6, 0.07, 0.62);
  aileronGeo.translate(0, 0, 0.31);
  const aileronL = new THREE.Mesh(aileronGeo, red);
  aileronL.position.set(-3.1, -0.18, 0.32);
  group.add(aileronL);
  const aileronR = new THREE.Mesh(aileronGeo, red);
  aileronR.position.set(3.1, -0.18, 0.32);
  group.add(aileronR);
  // Tail: stabiliser, elevator, fin and rudder.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.12, 1.05), cream);
  stab.position.set(0, 0.28, 2.55);
  group.add(stab);
  const elevatorGeo = new THREE.BoxGeometry(3.3, 0.06, 0.55);
  elevatorGeo.translate(0, 0, 0.27);
  const elevator = new THREE.Mesh(elevatorGeo, red);
  elevator.position.set(0, 0.28, 3.05);
  group.add(elevator);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 1.25), red);
  fin.position.set(0, 0.95, 2.6);
  group.add(fin);
  const rudderGeo = new THREE.BoxGeometry(0.07, 1.3, 0.5);
  rudderGeo.translate(0, 0, 0.25);
  const rudder = new THREE.Mesh(rudderGeo, cream);
  rudder.position.set(0, 0.95, 3.2);
  group.add(rudder);
  // The mail satchel strapped behind the cockpit.
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.1), new THREE.MeshStandardMaterial({ color: 0xb08c4f, roughness: 0.9 }));
  satchel.position.set(0, 0.62, 1.15);
  group.add(satchel);
  // Fixed gear: two main wheels and a tail wheel.
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 5), dark);
    leg.position.set(side * 1.05, -0.62, -0.85);
    leg.rotation.z = side * 0.35;
    group.add(leg);
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.position.set(side * 1.22, -0.83, -0.85);
    group.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), dark);
  tailWheel.geometry.rotateZ(Math.PI / 2);
  tailWheel.position.set(0, -0.62, 2.55);
  group.add(tailWheel);
  // Propeller: spinner, two blades and a faint disc that fades in with rpm.
  const prop = new THREE.Group();
  prop.position.z = -3.55;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), red);
  spinner.geometry.rotateX(-Math.PI / 2);
  prop.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.26, 2.9, 0.07);
  const blade1 = new THREE.Mesh(bladeGeo, dark);
  prop.add(blade1);
  const blade2 = new THREE.Mesh(bladeGeo, dark);
  blade2.rotation.z = Math.PI / 2;
  prop.add(blade2);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  disc.position.z = -0.05;
  prop.add(disc);
  group.add(prop);

  return { group, prop, disc, aileronL, aileronR, elevator, rudder };
}

export function createPlane(scene) {
  const parts = buildPlaneMesh();
  scene.add(parts.group);

  const state = {
    pos: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    verticalSpeed: 0,
    lift: 0,
    onGround: true,
    engineOut: false,
    justTouchedDown: null, // { verticalSpeed, speed, surface } on the step it happens
  };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forwardVec = new THREE.Vector3();

  function reset() {
    state.pos.set(RUNWAY.centerX, RUNWAY.height + PLANE.gearClearance, 138);
    state.yaw = 0; // facing north, heading 000
    state.pitch = 0;
    state.roll = 0;
    state.speed = 0;
    state.throttle = 0;
    state.verticalSpeed = 0;
    state.lift = 0;
    state.onGround = true;
    state.engineOut = false;
    state.justTouchedDown = null;
    syncMesh(0, { pitch: 0, roll: 0 });
  }

  function forward() {
    euler.set(state.pitch, state.yaw, -state.roll, 'YXZ');
    forwardVec.set(0, 0, -1).applyEuler(euler);
    return forwardVec;
  }

  function headingDeg() {
    const f = forward();
    const deg = (Math.atan2(f.x, -f.z) * 180) / Math.PI;
    return (deg + 360) % 360;
  }

  /**
   * Advances the aeroplane one step. `stick` is {pitch, roll} in -1..1,
   * `throttleDelta` moves the lever. Sets state.justTouchedDown on the
   * step the wheels meet the ground so the game can judge the arrival.
   */
  function step(dt, stick, throttleDelta) {
    state.justTouchedDown = null;
    if (state.engineOut) {
      state.throttle = 0;
    } else {
      state.throttle = Math.max(0, Math.min(1, state.throttle + throttleDelta * dt * 0.55));
    }

    // Roll: the stick banks the wings; with no input they level themselves.
    if (stick.roll !== 0) {
      state.roll += stick.roll * PLANE.rollRate * dt;
    } else {
      const level = state.onGround ? 6 : 1.1;
      state.roll -= Math.max(-level * dt, Math.min(level * dt, state.roll));
    }
    state.roll = Math.max(-PLANE.maxRoll, Math.min(PLANE.maxRoll, state.roll));

    // Pitch: on the ground the nose stays down until flying speed.
    if (state.onGround) {
      const mayRotate = state.speed > PLANE.rotateSpeed && stick.pitch > 0;
      const target = mayRotate ? 0.3 : 0;
      state.pitch += Math.max(-1.4 * dt, Math.min(1.4 * dt, target - state.pitch));
    } else {
      state.pitch += stick.pitch * PLANE.pitchRate * dt;
      // A stalled wing lets the nose fall.
      if (state.lift < 0.5) state.pitch -= (0.5 - state.lift) * 0.7 * dt;
      state.pitch = Math.max(-PLANE.maxPitch, Math.min(PLANE.maxPitch, state.pitch));
    }

    // Yaw: taxi steering on the ground, the banked turn in the air.
    if (state.onGround) {
      state.yaw -= stick.roll * 0.55 * dt * Math.min(1, state.speed / 16);
    } else {
      state.yaw += (-9.8 * Math.tan(state.roll)) / Math.max(state.speed, 14) * 0.92 * dt;
    }

    // Speed: chase the throttle, bleed in a climb, gain in a dive, brake
    // on the ground with the pitch-down key.
    const target = state.throttle * PLANE.maxSpeed;
    state.speed += (target - state.speed) * PLANE.acceleration * dt;
    if (!state.onGround) state.speed -= Math.sin(state.pitch) * PLANE.climbBleed * dt;
    if (state.onGround && stick.pitch < 0) state.speed = Math.max(0, state.speed - 16 * dt);
    if (state.onGround && state.throttle < 0.03) state.speed = Math.max(0, state.speed - 5 * dt);
    state.speed = Math.max(0, Math.min(88, state.speed));

    state.lift = smoothstep(PLANE.liftGone, PLANE.liftFull, state.speed);

    const f = forward();
    if (state.onGround) {
      const fx = -Math.sin(state.yaw);
      const fz = -Math.cos(state.yaw);
      state.pos.x += fx * state.speed * dt;
      state.pos.z += fz * state.speed * dt;
      state.pos.y = groundHeightAt(state.pos.x, state.pos.z) + PLANE.gearClearance;
      state.verticalSpeed = 0;
      // Rotation: nose up past flying speed and the wing takes the weight.
      if (state.pitch > 0.13 && state.speed > PLANE.liftoffSpeed) {
        state.onGround = false;
      }
    } else {
      const vy = f.y * state.speed - (1 - state.lift) * PLANE.sinkAtStall;
      state.pos.x += f.x * state.speed * dt;
      state.pos.z += f.z * state.speed * dt;
      state.pos.y += vy * dt;
      state.verticalSpeed = vy;
      if (state.pos.y > WORLD.ceiling) state.pos.y = WORLD.ceiling;
      const floor = groundHeightAt(state.pos.x, state.pos.z) + PLANE.gearClearance;
      if (state.pos.y <= floor) {
        state.pos.y = floor;
        const surface = terrainHeight(state.pos.x, state.pos.z) < 0.4
          ? 'sea'
          : onRunwayRect(state.pos.x, state.pos.z)
            ? 'runway'
            : 'land';
        state.justTouchedDown = { verticalSpeed: vy, speed: state.speed, surface };
        state.onGround = true;
        state.pitch *= 0.25;
        state.roll *= 0.35;
      }
    }
    syncMesh(dt, stick);
  }

  function syncMesh(dt, stick) {
    parts.group.position.copy(state.pos);
    euler.set(state.pitch, state.yaw, -state.roll, 'YXZ');
    parts.group.quaternion.setFromEuler(euler);
    const rpm = state.onGround ? state.throttle : 0.35 + state.throttle * 0.65;
    parts.prop.rotation.z -= (2 + rpm * 46) * dt * (state.engineOut ? 0.15 : 1);
    parts.disc.material.opacity = state.engineOut ? 0.02 : Math.min(0.2, state.throttle * 0.22);
    parts.aileronL.rotation.x = -stick.roll * 0.5;
    parts.aileronR.rotation.x = stick.roll * 0.5;
    parts.elevator.rotation.x = -stick.pitch * 0.45;
    parts.rudder.rotation.y = (state.onGround ? -stick.roll : -state.roll) * 0.35;
  }

  /** Stages the aeroplane for a screenshot or a debug jump. */
  function setPose({ pos, heading = 0, pitch = 0, roll = 0, speed = 0, throttle = 0, onGround = false }) {
    if (pos) state.pos.set(pos[0], pos[1], pos[2]);
    state.yaw = (-heading * Math.PI) / 180;
    state.pitch = pitch;
    state.roll = roll;
    state.speed = speed;
    state.throttle = throttle;
    state.onGround = onGround;
    state.verticalSpeed = 0;
    state.lift = smoothstep(PLANE.liftGone, PLANE.liftFull, speed);
    syncMesh(0, { pitch: 0, roll: 0 });
  }

  reset();
  return { group: parts.group, state, reset, step, forward, headingDeg, setPose };
}
