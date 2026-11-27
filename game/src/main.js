// Cloudpost Courier — boot: build the renderer, wire the parts, run the
// loop. The game itself lives in game.js; this file only starts it.
//
// Two ways in: normally the title screen waits for the pilot. With
// ?shot=cover|lowpass|runway|village the game stages that mid-sortie
// scene instead, paints it and sets window.__shotReady — the maker's
// screenshot poses. window.__cloudpost exposes the same hooks to a
// debugging pilot.

import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createGame } from './game.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
document.getElementById('scene').appendChild(renderer.domElement);

const input = createInput(window);
const audio = createAudio();
const hud = createHud();
const game = createGame({ input, audio, hud });

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

window.__cloudpost = {
  game,
  start: () => game.start(),
  pose: (name) => game.poseShot(name),
  state: () => game.getState(),
};

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  input.setEnabled(false);
  game.poseShot(shot);
  for (let i = 0; i < 6; i += 1) renderer.render(game.scene, game.camera);
  window.__shotReady = true;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    game.update(dt);
    renderer.render(game.scene, game.camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
