// Cloudpost Courier — the game itself: the sortie state machine, the
// ring-course mission, scoring, the chase camera and the screens.
//
// A sortie: start on the strip at Gullwing Isle, take off, thread the
// eight mail rings in order, then come home and land on the runway.
// Fuel burns the whole time, a stalled wing drops the nose, and every
// arrival is judged — gentle on the runway with the mail delivered is
// the win; hard, fast, wet or early endings are not.

import { COURSE, FUEL, PLANE, RING_RADIUS, RUNWAY, SCORING, STEP } from './config.js';
import { buildWorld } from './world.js';
import { createPlane } from './plane.js';

const STATE_TITLE = 'title';
const STATE_FLYING = 'flying';
const STATE_PAUSED = 'paused';
const STATE_OVER = 'over';

export function createGame({ input, audio, hud }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ec7ec);
  scene.fog = new THREE.Fog(0xa9cfee, 520, 2900);
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 7000);
  camera.position.set(-14, 24, 160);

  const sun = new THREE.DirectionalLight(0xfff1d6, 1.3);
  sun.position.set(700, 950, 350);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfdcff, 0x71855c, 0.62));

  const isle = buildWorld(scene);
  const plane = createPlane(scene);

  const mission = {
    state: STATE_TITLE,
    ringIndex: 0,
    fuel: FUEL.tank,
    score: 0,
    ringPoints: 0,
    needles: 0,
    time: 0,
    airborne: false,
    stoppedTime: 0,
    endTimer: -1,
    pendingEnd: null,
  };
  let accumulator = 0;
  let elapsed = 0;
  let shake = 0;
  let best = 0;
  const prevPos = plane.state.pos.clone();
  const camTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const desiredCam = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const planeUp = new THREE.Vector3();
  const camUp = new THREE.Vector3(0, 1, 0);

  const screens = {
    title: document.getElementById('title-screen'),
    pause: document.getElementById('pause-screen'),
    end: document.getElementById('end-screen'),
  };
  function showScreens() {
    screens.title.style.display = mission.state === STATE_TITLE ? 'flex' : 'none';
    screens.pause.style.display = mission.state === STATE_PAUSED ? 'flex' : 'none';
    screens.end.style.display = mission.state === STATE_OVER ? 'flex' : 'none';
  }

  function setRingVisuals() {
    isle.rings.forEach((ring, i) => {
      if (i < mission.ringIndex) {
        ring.torusMat.color.setHex(0x2f9e5f);
        ring.torusMat.emissive.setHex(0x1d7a44);
        ring.torusMat.emissiveIntensity = 0.55;
        ring.discMat.color.setHex(0x2f9e5f);
        ring.discMat.opacity = 0.05;
        ring.beacon.visible = false;
      } else if (i === mission.ringIndex) {
        ring.torusMat.color.setHex(0xffb300);
        ring.torusMat.emissive.setHex(0xff9500);
        ring.torusMat.emissiveIntensity = 0.95;
        ring.discMat.color.setHex(0xffc44d);
        ring.discMat.opacity = 0.14;
        ring.beacon.visible = true;
      } else {
        ring.torusMat.color.setHex(0xbfd9ea);
        ring.torusMat.emissive.setHex(0x5a7a94);
        ring.torusMat.emissiveIntensity = 0.35;
        ring.discMat.color.setHex(0xbfd9ea);
        ring.discMat.opacity = 0.05;
        ring.beacon.visible = false;
      }
    });
  }

  function resetMission() {
    plane.reset();
    mission.ringIndex = 0;
    mission.fuel = FUEL.tank;
    mission.score = 0;
    mission.ringPoints = 0;
    mission.needles = 0;
    mission.time = 0;
    mission.airborne = false;
    mission.stoppedTime = 0;
    mission.endTimer = -1;
    mission.pendingEnd = null;
    prevPos.copy(plane.state.pos);
    setRingVisuals();
    snapCamera();
  }

  function start() {
    audio.unlock();
    resetMission();
    mission.state = STATE_FLYING;
    showScreens();
    hud.showMessage('Throttle up with R — rotate with W at speed!', 4);
  }

  function togglePause() {
    if (mission.state === STATE_FLYING) {
      mission.state = STATE_PAUSED;
      audio.quiet();
    } else if (mission.state === STATE_PAUSED) {
      mission.state = STATE_FLYING;
    } else {
      return;
    }
    showScreens();
  }

  function endSortie(won, title, detail, stats) {
    mission.pendingEnd = { won, title, detail, stats };
    mission.endTimer = won ? 0.4 : 1.0;
    if (!won) {
      shake = 1;
      audio.thud();
      audio.failBuzz();
    } else {
      audio.successJingle();
    }
  }

  function showEndScreen() {
    const end = mission.pendingEnd;
    if (!end) return;
    mission.state = STATE_OVER;
    document.getElementById('end-title').textContent = end.title;
    document.getElementById('end-title').style.color = end.won ? '#57d977' : '#ff7a5c';
    document.getElementById('end-detail').textContent = end.detail;
    document.getElementById('end-stats').innerHTML = end.stats
      .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`)
      .join('');
    if (end.won) best = Math.max(best, mission.score);
    audio.quiet();
    showScreens();
  }

  function scoreStats(extra) {
    return [
      ['Time', `${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}`],
      ['Rings', `${mission.ringIndex}/${COURSE.length}`],
      ...extra,
      ['Score', `${mission.score}`],
      ['Best', `${Math.max(best, mission.score)}`],
    ];
  }

  function judgeTouchdown(td) {
    if (td.surface === 'sea') {
      endSortie(false, 'DITCHED', 'You put the mail plane in the sea. The post is very wet.', scoreStats([]));
      return;
    }
    if (td.verticalSpeed < PLANE.hardVertical) {
      endSortie(false, 'HEAVY ARRIVAL', 'The landing gear folded under that arrival. The airframe is bent.', scoreStats([]));
      return;
    }
    if (td.speed > PLANE.hardSpeed) {
      endSortie(false, 'TOO FAST', 'You arrived faster than the runway could hold. The plane ran out of island.', scoreStats([]));
      return;
    }
    if (td.surface === 'land' && td.speed > 34) {
      endSortie(false, 'INTO THE HILLSIDE', 'That was not a landing place. The island keeps the mail now.', scoreStats([]));
      return;
    }
    if (td.surface === 'runway' && mission.ringIndex >= COURSE.length) {
      // Home with the mail: tally the bonuses.
      const landingBonus = td.verticalSpeed > -2 ? SCORING.smoothLanding : td.verticalSpeed > -4 ? SCORING.firmLanding : 0;
      const timeBonus = Math.max(0, Math.round((SCORING.parSeconds - mission.time) * SCORING.timeBonusPerSecond));
      const fuelBonus = Math.round(mission.fuel) * SCORING.fuelPerPoint;
      mission.score += landingBonus + timeBonus + fuelBonus;
      const praise = td.verticalSpeed > -2 ? 'A greased landing.' : td.verticalSpeed > -4 ? 'A firm, honest landing.' : 'A thumping but whole landing.';
      endSortie(true, 'MAIL DELIVERED!', `${praise} Every ring flown, and home on the strip.`, scoreStats([
        ['Ring points', `${mission.ringPoints}`],
        ['Needle bonuses', `${mission.needles} × ${SCORING.needleBonus}`],
        ['Landing bonus', `+${landingBonus}`],
        ['Time bonus', `+${timeBonus}`],
        ['Fuel bonus', `+${fuelBonus}`],
      ]));
      return;
    }
    if (td.surface === 'runway') {
      hud.showMessage('Touch and go! Mail still aboard — fly the remaining rings.', 3.5);
    } else {
      hud.showMessage('A field landing! Throttle up and take off again, gently.', 3.5);
    }
  }

  function checkRingCrossing() {
    if (mission.ringIndex >= COURSE.length) return;
    const ring = isle.rings[mission.ringIndex];
    const d0 = prevPos.clone().sub(ring.center).dot(ring.normal);
    const d1 = plane.state.pos.clone().sub(ring.center).dot(ring.normal);
    if (d0 < 0 && d1 >= 0) {
      const t = d0 / (d0 - d1);
      const crossing = prevPos.clone().lerp(plane.state.pos, t);
      const dist = crossing.distanceTo(ring.center);
      if (dist <= RING_RADIUS) {
        const needle = dist <= SCORING.needleRadius;
        mission.ringPoints += SCORING.ring + (needle ? SCORING.needleBonus : 0);
        mission.score += SCORING.ring + (needle ? SCORING.needleBonus : 0);
        if (needle) {
          mission.needles += 1;
          audio.needleChime();
        } else {
          audio.ringChime();
        }
        mission.ringIndex += 1;
        setRingVisuals();
        if (mission.ringIndex >= COURSE.length) {
          hud.showMessage('All rings flown! Come home and land on the runway.', 4.5);
        } else {
          hud.showMessage(`${needle ? 'Threaded the needle! ' : ''}Ring clear — next: ${COURSE[mission.ringIndex].name}.`, 3);
        }
      }
    }
  }

  function checkObstacles() {
    const p = plane.state.pos;
    for (const ob of isle.obstacles) {
      const dx = p.x - ob.x;
      const dz = p.z - ob.z;
      if (dx * dx + dz * dz < (ob.r + 1.1) * (ob.r + 1.1) && p.y - PLANE.gearClearance < ob.top && plane.state.speed > 4) {
        endSortie(false, 'CLIPPED SOMETHING SOLID', 'The island is beautiful, but it does not move out of the way.', scoreStats([]));
        return true;
      }
    }
    return false;
  }

  function stepOnce(dt, stick, throttleDelta) {
    prevPos.copy(plane.state.pos);
    plane.step(dt, stick, throttleDelta);
    mission.time += dt;

    // Fuel: the engine drinks the whole time it runs.
    if (!plane.state.engineOut) {
      mission.fuel -= (FUEL.baseBurn + plane.state.throttle * FUEL.throttleBurn) * dt;
      if (mission.fuel <= 0) {
        mission.fuel = 0;
        plane.state.engineOut = true;
        hud.showMessage('Engine out — glide for the runway!', 4);
      }
    }

    if (!mission.airborne && !plane.state.onGround) {
      mission.airborne = true;
      hud.showMessage(`Airborne! First ring: ${COURSE[0].name}. Follow the amber arrow.`, 4);
    }

    checkRingCrossing();
    if (mission.pendingEnd) return;

    const td = plane.state.justTouchedDown;
    if (td) {
      judgeTouchdown(td);
      if (mission.pendingEnd) return;
    }
    if (checkObstacles()) return;

    // Stopped on the ground without finishing: the sortie is over.
    if (plane.state.onGround && plane.state.speed < 2.5) {
      mission.stoppedTime += dt;
      if (mission.stoppedTime > 1.4 && mission.airborne) {
        if (mission.ringIndex >= COURSE.length) return; // the win already fired
        const onStrip = Math.abs(plane.state.pos.x) <= RUNWAY.halfWidth + 2 && Math.abs(plane.state.pos.z) <= RUNWAY.halfLength + 2;
        endSortie(false, onStrip ? 'LANDED EARLY' : 'PUT DOWN IN A FIELD',
          onStrip
            ? 'You stopped on the strip with mail still aboard. The route comes first, then the landing.'
            : 'Out of the sky and into a field. The mail never reached the runway.',
          scoreStats([]));
      }
    } else {
      mission.stoppedTime = 0;
    }
  }

  function snapCamera() {
    const p = plane.state;
    desiredCam.set(0, 3.4, 12.5).applyQuaternion(plane.group.quaternion).add(p.pos);
    camera.position.copy(desiredCam);
    camTarget.copy(p.pos).add(new THREE.Vector3(0, 1.2, 0));
    camera.lookAt(camTarget);
  }

  function updateCamera(dt) {
    const p = plane.state;
    if (mission.state === STATE_TITLE) {
      const t = elapsed * 0.1;
      const cx = p.pos.x + Math.cos(t) * 17;
      const cz = p.pos.z + Math.sin(t) * 17;
      camera.position.lerp(desiredCam.set(cx, p.pos.y + 4.2, cz), 1 - Math.exp(-dt * 3));
      camTarget.copy(p.pos).add(new THREE.Vector3(0, 1, 0));
      camera.up.copy(worldUp);
      camera.lookAt(camTarget);
      return;
    }
    desiredCam.set(0, 3.4, 12.5).applyQuaternion(plane.group.quaternion).add(p.pos);
    const blend = mission.state === STATE_OVER && !plane.state.onGround ? 1 : 1 - Math.exp(-dt * 4.4);
    camera.position.lerp(desiredCam, blend);
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 1.4);
      camera.position.x += (Math.random() - 0.5) * shake * 1.6;
      camera.position.y += (Math.random() - 0.5) * shake * 1.2;
    }
    const f = plane.forward();
    lookTarget.copy(p.pos).addScaledVector(f, 26).add(new THREE.Vector3(0, 1.4, 0));
    planeUp.set(0, 1, 0).applyQuaternion(plane.group.quaternion);
    camUp.copy(worldUp).lerp(planeUp, 0.32).normalize();
    camera.up.copy(camUp);
    camera.lookAt(lookTarget);
    const targetFov = 60 + (p.speed / PLANE.maxSpeed) * 9;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
    }
  }

  function guideView() {
    const p = plane.state;
    const target = mission.ringIndex < COURSE.length
      ? isle.rings[mission.ringIndex].center
      : new THREE.Vector3(0, RUNWAY.height + 4, 40);
    const dx = target.x - p.pos.x;
    const dz = target.z - p.pos.z;
    const bearing = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const rel = ((bearing - plane.headingDeg()) % 360 + 360) % 360;
    return {
      visible: mission.state === STATE_FLYING,
      bearing: rel,
      dist: Math.hypot(dx, dz),
      name: mission.ringIndex < COURSE.length ? COURSE[mission.ringIndex].name : 'Runway',
    };
  }

  function hudView(dt) {
    const p = plane.state;
    let warning = '';
    if (plane.state.engineOut) warning = 'ENGINE OUT';
    else if (!p.onGround && p.lift < 0.55) warning = 'STALL';
    else if (mission.fuel <= FUEL.lowWarning) warning = 'LOW FUEL';
    const guide = guideView();
    hud.update(dt, {
      altFt: (p.pos.y - PLANE.gearClearance) * 3.281,
      speedKt: p.speed * 1.944,
      heading: plane.headingDeg(),
      vsFpm: p.verticalSpeed * 196.85,
      pitch: p.pitch,
      roll: p.roll,
      throttle: p.throttle,
      fuel: mission.fuel,
      ringsDone: mission.ringIndex,
      ringsTotal: COURSE.length,
      timeSec: mission.time,
      score: mission.score,
      warning,
      guideVisible: guide.visible,
      guideBearing: guide.bearing,
      guideDist: guide.dist,
      guideName: guide.name,
    });
    if (mission.state === STATE_FLYING && !mission.pendingEnd) {
      audio.setFlight(p.throttle, Math.min(1, p.speed / PLANE.maxSpeed));
    }
  }

  function pulseRings() {
    if (mission.ringIndex < COURSE.length) {
      const ring = isle.rings[mission.ringIndex];
      const pulse = 0.82 + Math.sin(elapsed * 4) * 0.3;
      ring.torusMat.emissiveIntensity = pulse;
      ring.beaconMat.opacity = 0.1 + Math.sin(elapsed * 4) * 0.04;
      const s = 1 + Math.sin(elapsed * 4) * 0.015;
      ring.group.scale.set(s, s, s);
    }
  }

  /** One frame of the whole game. */
  function update(dt) {
    elapsed += dt;
    if (input.mutePressed()) {
      audio.setMuted(!audio.isMuted());
      hud.showMessage(audio.isMuted() ? 'Sound off.' : 'Sound on.', 1.2);
    }
    if (mission.state === STATE_TITLE) {
      if (input.confirmPressed()) start();
    } else if (mission.state === STATE_OVER) {
      if (input.confirmPressed()) start();
    } else if (input.pausePressed()) {
      togglePause();
    }

    if (mission.state === STATE_FLYING) {
      if (!mission.pendingEnd) {
        const stick = input.stick(performance.now() / 1000);
        const throttleDelta = input.throttleDelta();
        accumulator += Math.min(dt, 0.1);
        while (accumulator >= STEP) {
          stepOnce(STEP, stick, throttleDelta);
          accumulator -= STEP;
          if (mission.pendingEnd) {
            accumulator = 0;
            break;
          }
        }
      }
      if (mission.endTimer > 0) {
        mission.endTimer -= dt;
        if (mission.endTimer <= 0) showEndScreen();
      }
    }
    if (mission.state !== STATE_PAUSED) {
      isle.update(dt, elapsed);
      pulseRings();
    }
    updateCamera(dt);
    hudView(mission.state === STATE_PAUSED ? 0 : dt);
  }

  /**
   * Stages a still scene for the maker's screenshots: the real mission
   * state, the real aeroplane and the real HUD, posed mid-sortie.
   */
  function poseShot(name) {
    resetMission();
    mission.state = STATE_FLYING;
    showScreens();
    const poses = {
      cover: {
        plane: { pos: [64, 74, -168], heading: 340, pitch: 0.03, roll: -0.3, speed: 54, throttle: 0.8 },
        rings: 0, fuel: 92, time: 47, score: 0,
      },
      lowpass: {
        plane: { pos: [428, 35, 118], heading: 150, pitch: -0.02, roll: 0.26, speed: 57, throttle: 0.85 },
        rings: 3, fuel: 68, time: 96, score: 750,
      },
      runway: {
        plane: { pos: [6, 31, 305], heading: 358, pitch: -0.09, roll: 0.04, speed: 34, throttle: 0.32 },
        rings: 8, fuel: 41, time: 187, score: 2300,
      },
      village: {
        plane: { pos: [252, 61, 252], heading: 322, pitch: 0.0, roll: -0.38, speed: 52, throttle: 0.72 },
        rings: 5, fuel: 55, time: 141, score: 1450,
      },
    };
    const pose = poses[name] || poses.cover;
    mission.ringIndex = pose.rings;
    mission.fuel = pose.fuel;
    mission.time = pose.time;
    mission.score = pose.score;
    mission.ringPoints = pose.rings * SCORING.ring;
    mission.airborne = true;
    setRingVisuals();
    plane.setPose(pose.plane);
    snapCamera();
    hudView(0);
  }

  document.getElementById('btn-start').addEventListener('click', start);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart').addEventListener('click', start);
  document.getElementById('btn-again').addEventListener('click', start);
  resetMission();
  showScreens();

  return {
    scene,
    camera,
    update,
    start,
    poseShot,
    getState: () => ({ state: mission.state, ringIndex: mission.ringIndex, score: mission.score, fuel: mission.fuel, plane: plane.state }),
    plane,
  };
}
