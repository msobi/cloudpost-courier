// Cloudpost Courier — Gullwing Isle: the terrain, the sea, the airfield
// and the ring course. The island's shape is one analytic function,
// terrainHeight, used both to displace the ground mesh and by the flight
// model for ground collision, so what the pilot sees is what the
// aeroplane feels. Everything is procedural geometry in one flat-shaded
// style; nothing is loaded.

import { COURSE, RING_RADIUS, RUNWAY, WORLD } from './config.js';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/** 1 at `near`, 0 at `far`, smooth in between — for blending ground flat. */
function falloff(near, far, d) {
  const t = clamp01((far - d) / (far - near));
  return t * t * (3 - 2 * t);
}

function bump(x, z, cx, cz, radius, height) {
  const dx = x - cx;
  const dz = z - cz;
  return height * Math.exp(-(dx * dx + dz * dz) / (radius * radius));
}

/** The island's height in metres at a point; the sea is at 0. */
export function terrainHeight(x, z) {
  const d = Math.hypot(x, z);
  const domeT = Math.max(0, 1 - (d / 950) * (d / 950));
  let h = 30 * Math.pow(domeT, 1.35) - 6;
  h += bump(x, z, -280, -190, 210, 46); // Eagle Ridge, north-west
  h += bump(x, z, 320, 300, 175, 34); // south-east hill
  h += bump(x, z, -300, 380, 175, 30); // Turbine Ridge, south-west
  h += bump(x, z, 480, -260, 160, 20); // north-east shoulder
  h += 3.2 * Math.sin(x * 0.011 + 1.7) * Math.cos(z * 0.013 - 0.6) * Math.max(0, 1 - d / 900);

  // The runway shelf: level ground at RUNWAY.height around the strip.
  const rdx = Math.max(0, Math.abs(x - RUNWAY.centerX) - (RUNWAY.halfWidth + 26));
  const rdz = Math.max(0, Math.abs(z - RUNWAY.centerZ) - (RUNWAY.halfLength + 46));
  const rw = falloff(0, 60, Math.hypot(rdx, rdz));
  h = h * (1 - rw) + RUNWAY.height * rw;

  // Port Saffron's plateau, south-east of the strip.
  const vw = falloff(55, 120, Math.hypot(x - 215, z - 95)) * 0.78;
  h = h * (1 - vw) + 21 * vw;
  return h;
}

/** A tiny deterministic scatter so the island grows the same every visit. */
function makeScatter(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const MAT = {
  standard: (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.0, ...extra }),
  basic: (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra }),
};

function buildTerrain(scene) {
  const geo = new THREE.PlaneGeometry(WORLD.terrainSize, WORLD.terrainSize, WORLD.terrainSegments, WORLD.terrainSegments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const rand = makeScatter(41);
  const jitter = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) jitter[i] = (rand() - 0.5) * 0.07;
  const cSand = new THREE.Color(0xdec488);
  const cGrassLight = new THREE.Color(0x6cae4c);
  const cGrass = new THREE.Color(0x4a9440);
  const cForest = new THREE.Color(0x2f7031);
  const cRock = new THREE.Color(0x8a8175);
  const cPeak = new THREE.Color(0xa89c88);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = Math.abs(terrainHeight(x + 6, z) - h) + Math.abs(terrainHeight(x, z + 6) - h);
    if (h < 2.2) tmp.copy(cSand);
    else if (h < 15) tmp.copy(cGrassLight);
    else if (h < 29) tmp.copy(cGrass);
    else if (h < 45) tmp.copy(cForest);
    else if (h < 58) tmp.copy(cRock);
    else tmp.copy(cPeak);
    if (slope > 5.2 && h > 3) tmp.copy(cRock);
    const j = 1 + jitter[i];
    colors[i * 3] = tmp.r * j;
    colors[i * 3 + 1] = tmp.g * j;
    colors[i * 3 + 2] = tmp.b * j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  scene.add(mesh);

  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(3400, 56),
    new THREE.MeshStandardMaterial({ color: 0x2f6f9f, roughness: 0.32, metalness: 0.05, transparent: true, opacity: 0.94 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.15;
  scene.add(sea);
}

function buildRunway(scene, obstacles) {
  const g = new THREE.Group();
  const y = RUNWAY.height;
  const asphalt = new THREE.Mesh(new THREE.BoxGeometry(RUNWAY.halfWidth * 2, 0.3, RUNWAY.halfLength * 2), MAT.standard(0x35393f));
  asphalt.position.set(RUNWAY.centerX, y - 0.13, RUNWAY.centerZ);
  g.add(asphalt);

  const paint = MAT.basic(0xf5f2e6);
  for (let z = -RUNWAY.halfLength + 22; z < RUNWAY.halfLength - 16; z += 26) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 12), paint);
    dash.position.set(RUNWAY.centerX, y + 0.05, z);
    g.add(dash);
  }
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 9), paint);
      bar.position.set(RUNWAY.centerX + i * 3.6, y + 0.05, end * (RUNWAY.halfLength - 8));
      g.add(bar);
    }
    // PAPI lights beside the threshold the pilot aims at.
    for (let i = 0; i < 4; i += 1) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.5, 0.7),
        MAT.basic(i < 2 ? 0xffffff : 0xff4444),
      );
      lamp.position.set(RUNWAY.centerX - RUNWAY.halfWidth - 4.5, y + 0.45, end * (RUNWAY.halfLength - 20) + i * 1.6);
      g.add(lamp);
    }
  }
  // Edge lights, warm and lit, down both sides.
  const lightGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const lightMat = MAT.basic(0xffd9a0);
  for (let z = -RUNWAY.halfLength + 8; z <= RUNWAY.halfLength - 8; z += 32) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo, lightMat);
      bulb.position.set(RUNWAY.centerX + side * (RUNWAY.halfWidth + 1.6), y + 0.5, z);
      g.add(bulb);
    }
  }

  // Hangar, tower and clutter east of the strip.
  const hangar = new THREE.Group();
  const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 22), MAT.standard(0xa85f3c));
  hangarBody.position.y = 4.5;
  hangar.add(hangarBody);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.4, 30.5, 14, 1, false, 0, Math.PI), MAT.standard(0x6e4a3a, { side: THREE.DoubleSide }));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 9;
  hangar.add(roof);
  hangar.position.set(64, y, 66);
  g.add(hangar);
  obstacles.push({ x: 64, z: 66, r: 19, top: y + 15 });

  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(6, 17, 6), MAT.standard(0xd8d2c2));
  shaft.position.y = 8.5;
  tower.add(shaft);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.2, 8.6), MAT.basic(0x9fd4e8));
  cab.position.y = 18.4;
  tower.add(cab);
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.6, 4), MAT.standard(0x44484e));
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.position.y = 21.2;
  tower.add(towerRoof);
  tower.position.set(58, y, -52);
  g.add(tower);
  obstacles.push({ x: 58, z: -52, r: 6.5, top: y + 23 });

  const crateMat = MAT.standard(0xb08c4f);
  [[44, 96, 2.6], [48.5, 96.5, 1.9], [46, 92.5, 1.7], [43, -88, 2.2]].forEach(([cx, cz, s]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    crate.position.set(cx, y + s / 2, cz);
    crate.rotation.y = cx * 0.7;
    g.add(crate);
  });

  // Windsock: a pole and an orange cone that swings with the wind.
  const sock = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.5, 6), MAT.standard(0xd8d8d8));
  pole.position.y = 3.75;
  sock.add(pole);
  const conePivot = new THREE.Group();
  conePivot.position.y = 7.1;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.6, 8, 1, true), MAT.standard(0xe8762a, { side: THREE.DoubleSide }));
  cone.rotation.z = Math.PI / 2;
  cone.position.x = 1.9;
  conePivot.add(cone);
  sock.add(conePivot);
  sock.position.set(30, y, 128);
  g.add(sock);

  scene.add(g);
  return { sockPivot: conePivot };
}

function buildVillage(scene, obstacles) {
  const g = new THREE.Group();
  const rand = makeScatter(97);
  const walls = [0xf2e3c4, 0xe8b4a0, 0xcfe0ea, 0xf5efdd, 0xe6c9d8, 0xd9e6c0];
  const roofs = [0xa34a38, 0x74584a, 0x51606e, 0x8a4a30];
  const cx = 215;
  const cz = 95;
  for (let i = 0; i < 14; i += 1) {
    const angle = rand() * Math.PI * 2;
    const dist = 18 + rand() * 62;
    const x = cx + Math.cos(angle) * dist;
    const z = cz + Math.sin(angle) * dist * 0.8;
    const w = 7 + rand() * 4;
    const hgt = 4 + rand() * 2;
    const dep = 6 + rand() * 3;
    const y = terrainHeight(x, z);
    const house = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, dep), MAT.standard(walls[i % walls.length]));
    body.position.y = hgt / 2;
    house.add(body);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, dep) * 0.74, 2.8 + rand() * 1.4, 4), MAT.standard(roofs[i % roofs.length]));
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.y = hgt + 1.6;
    house.add(roofMesh);
    house.position.set(x, y - 0.2, z);
    house.rotation.y = rand() * Math.PI;
    g.add(house);
    obstacles.push({ x, z, r: Math.max(w, dep) * 0.62, top: y + hgt + 3.4 });
  }
  // The little church at the village heart.
  const churchY = terrainHeight(cx, cz);
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 14), MAT.standard(0xf7f2e2));
  nave.position.y = 3;
  church.add(nave);
  const spireBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 9, 3.6), MAT.standard(0xf7f2e2));
  spireBase.position.set(0, 4.5, -6);
  church.add(spireBase);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.9, 5.5, 4), MAT.standard(0x51606e));
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 11.6, -6);
  church.add(spire);
  church.position.set(cx, churchY - 0.2, cz);
  g.add(church);
  obstacles.push({ x: cx, z: cz - 6, r: 3.4, top: churchY + 14.5 });

  // A pier and two fishing boats on the south-east shore.
  const pier = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 30), MAT.standard(0x8a6a44));
  pier.position.set(352, 1.1, 252);
  pier.rotation.y = -0.7;
  g.add(pier);
  const hullMat = MAT.standard(0xc4452f);
  [[368, 272], [340, 292]].forEach(([bx, bz], i) => {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 6.4), i ? MAT.standard(0x2f6f9f) : hullMat);
    hull.position.y = 0.5;
    boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.4, 5), MAT.standard(0x8a6a44));
    mast.position.y = 3.4;
    boat.add(mast);
    boat.position.set(bx, 0.35, bz);
    boat.rotation.y = i * 1.2 + 0.4;
    g.add(boat);
  });
  scene.add(g);
}

function buildLighthouse(scene, obstacles, spinners) {
  const g = new THREE.Group();
  const x = 655;
  const z = 445;
  const rock = new THREE.Mesh(new THREE.CylinderGeometry(15, 21, 9, 9), MAT.standard(0x77705f));
  rock.position.y = 0.5;
  g.add(rock);
  const bands = [
    [4.4, 8, 0xf5f0e2],
    [4.05, 5.5, 0xd64533],
    [3.7, 5.5, 0xf5f0e2],
  ];
  let bandBase = 4.6;
  bands.forEach(([r, h, color]) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.25, h, 12), MAT.standard(color));
    band.position.y = bandBase + h / 2;
    bandBase += h;
    g.add(band);
  });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 3.2, 10), MAT.basic(0xfff0ae));
  lamp.position.y = bandBase + 1.6;
  g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.4, 10), MAT.standard(0x33373d));
  cap.position.y = bandBase + 4.4;
  g.add(cap);
  // The beam: a translucent cone turning on the lamp's pivot.
  const pivot = new THREE.Group();
  pivot.position.y = bandBase + 1.6;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(7, 74, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffeeb0, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 37;
  pivot.add(beam);
  g.add(pivot);
  spinners.push({ obj: pivot, axis: 'y', speed: 0.45 });
  g.position.set(x, 4.5, z);
  scene.add(g);
  obstacles.push({ x, z, r: 7.5, top: 34 });
}

function buildTurbines(scene, obstacles, spinners) {
  const spots = [[-352, 322], [-298, 398], [-238, 338]];
  const white = MAT.standard(0xf0f2f0);
  spots.forEach(([x, z]) => {
    const y = terrainHeight(x, z);
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.0, 27, 8), white);
    pole.position.y = 13.5;
    g.add(pole);
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 1.8), white);
    nacelle.position.set(0, 27, 0);
    g.add(nacelle);
    const rotor = new THREE.Group();
    rotor.position.set(0, 27, 1.6);
    for (let i = 0; i < 3; i += 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 10.5, 0.14), white);
      blade.position.y = 5.2;
      const holder = new THREE.Group();
      holder.rotation.z = (i * Math.PI * 2) / 3;
      holder.add(blade);
      rotor.add(holder);
    }
    g.add(rotor);
    spinners.push({ obj: rotor, axis: 'z', speed: 1.4 + x * 0.001 });
    g.position.set(x, y - 0.3, z);
    g.rotation.y = 0.7;
    scene.add(g);
    obstacles.push({ x, z, r: 3.2, top: y + 28.5 });
  });
}

function buildTrees(scene) {
  const rand = makeScatter(7);
  const positions = [];
  for (let tries = 0; tries < 2600 && positions.length < 170; tries += 1) {
    const x = (rand() * 2 - 1) * 860;
    const z = (rand() * 2 - 1) * 860;
    const h = terrainHeight(x, z);
    if (h < 3.5 || h > 46) continue;
    if (Math.abs(x - RUNWAY.centerX) < 46 && Math.abs(z - RUNWAY.centerZ) < 235) continue;
    if (Math.hypot(x - 215, z - 95) < 105) continue;
    positions.push([x, h, z, 0.8 + rand() * 0.7]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 3.2, 5);
  const canopyGeo = new THREE.ConeGeometry(2.7, 7.5, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, MAT.standard(0x7a5230), positions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, MAT.standard(0xffffff), positions.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const p = new THREE.Vector3();
  const greens = [new THREE.Color(0x2f7a34), new THREE.Color(0x3f8a3a), new THREE.Color(0x57a047), new THREE.Color(0x2c6e3e)];
  positions.forEach(([x, h, z, s], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
    scale.set(s, s, s);
    p.set(x, h + 1.4 * s, z);
    m.compose(p, q, scale);
    trunks.setMatrixAt(i, m);
    p.set(x, h + (3.2 + 3.4) * s, z);
    m.compose(p, q, scale);
    canopies.setMatrixAt(i, m);
    canopies.setColorAt(i, greens[i % greens.length]);
  });
  canopies.instanceColor.needsUpdate = true;
  scene.add(trunks);
  scene.add(canopies);
}

function buildClouds(scene) {
  const rand = makeScatter(23);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 13; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j += 1) {
      const r = 9 + rand() * 13;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
      puff.position.set(j * 11 - puffs * 5 + rand() * 5, rand() * 3, rand() * 8 - 4);
      puff.scale.y = 0.5;
      cloud.add(puff);
    }
    const angle = rand() * Math.PI * 2;
    const dist = 260 + rand() * 950;
    cloud.position.set(Math.cos(angle) * dist, 135 + rand() * 80, Math.sin(angle) * dist);
    scene.add(cloud);
    clouds.push(cloud);
  }
  return clouds;
}

function buildRings(scene) {
  const rings = [];
  const points = COURSE.map((c) => new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]));
  points.forEach((center, i) => {
    const prev = i === 0 ? new THREE.Vector3(0, RUNWAY.height + 4, 60) : points[i - 1];
    const next = i === points.length - 1 ? new THREE.Vector3(0, 22, 60) : points[i + 1];
    const normal = next.clone().sub(prev).normalize();
    const group = new THREE.Group();
    group.position.copy(center);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const torusMat = new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0xff9500, emissiveIntensity: 0.9, roughness: 0.4 });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 1.15, 10, 42), torusMat);
    group.add(torus);
    const discMat = new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(RING_RADIUS - 1, 36), discMat);
    group.add(disc);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 300, 10, 1, true), beaconMat);
    beacon.position.copy(center);
    beacon.position.y = center.y; // centred on the ring, reaching sky and ground
    scene.add(beacon);
    scene.add(group);
    rings.push({ center, normal, group, torusMat, discMat, beaconMat, beacon });
  });
  return rings;
}

/**
 * Builds the whole island into the scene. Returns the ring course, the
 * obstacle list (cylinders: x, z, radius, top height) and an update for
 * the moving parts — turbine rotors, the lighthouse beam, the windsock
 * and the drifting clouds.
 */
export function buildWorld(scene) {
  const obstacles = [];
  const spinners = [];
  buildTerrain(scene);
  const { sockPivot } = buildRunway(scene, obstacles);
  buildVillage(scene, obstacles);
  buildLighthouse(scene, obstacles, spinners);
  buildTurbines(scene, obstacles, spinners);
  buildTrees(scene);
  const clouds = buildClouds(scene);
  const rings = buildRings(scene);

  function update(dt, t) {
    for (const s of spinners) s.obj.rotation[s.axis] += s.speed * dt;
    sockPivot.rotation.y = Math.sin(t * 0.4) * 0.5 + 0.8;
    sockPivot.rotation.z = Math.sin(t * 1.7) * 0.06;
    for (const cloud of clouds) {
      cloud.position.x += dt * 1.6;
      if (cloud.position.x > 1500) cloud.position.x = -1500;
    }
  }

  return { rings, obstacles, update };
}
