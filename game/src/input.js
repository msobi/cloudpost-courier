// Cloudpost Courier — the pilot's hands: keyboard and mouse together.
//
// Keyboard: W/S or the up/down arrows pitch, A/D or the left/right arrows
// roll, R and F work the throttle (the mouse wheel does too), P or Escape
// pauses, M mutes, Enter or Space confirms. Mouse: while it moves over the
// sky, its distance from the screen's centre is the stick — up to climb,
// sideways to bank — and the keyboard wins whenever a key is held.

const FLIGHT_KEYS = [
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'Space',
];

export function createInput(target) {
  const keys = new Set();
  const pressed = new Set(); // codes that went down since the last frame read them
  const mouse = { x: 0, y: 0, lastMove: -Infinity, wheel: 0 };
  let enabled = true;

  function onKeyDown(event) {
    if (FLIGHT_KEYS.includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const nx = (event.clientX / window.innerWidth) * 2 - 1;
    const ny = (event.clientY / window.innerHeight) * 2 - 1;
    mouse.x = Math.max(-1, Math.min(1, nx));
    mouse.y = Math.max(-1, Math.min(1, ny));
    mouse.lastMove = performance.now() / 1000;
  }
  function onWheel(event) {
    mouse.wheel += Math.sign(event.deltaY);
  }
  function onBlur() {
    keys.clear();
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousemove', onMouseMove);
  target.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('blur', onBlur);

  const down = (code) => enabled && keys.has(code);

  return {
    setEnabled(value) {
      enabled = value;
      if (!value) keys.clear();
    },
    /** True once for each fresh press of the code since the last call. */
    takePress(code) {
      const hit = pressed.has(code);
      pressed.delete(code);
      return hit;
    },
    clearPresses() {
      pressed.clear();
    },
    /**
     * The stick: pitch +1 is a climb, roll +1 is a bank to the right.
     * Keyboard first; the mouse flies only while it is warm and no
     * pitch or roll key is held.
     */
    stick(nowSeconds) {
      let pitch = 0;
      let roll = 0;
      if (down('KeyW') || down('ArrowUp')) pitch += 1;
      if (down('KeyS') || down('ArrowDown')) pitch -= 1;
      if (down('KeyD') || down('ArrowRight')) roll += 1;
      if (down('KeyA') || down('ArrowLeft')) roll -= 1;
      if (pitch === 0 && roll === 0 && nowSeconds - mouse.lastMove < 3.5) {
        const dead = 0.07;
        const mx = Math.abs(mouse.x) < dead ? 0 : mouse.x;
        const my = Math.abs(mouse.y) < dead ? 0 : mouse.y;
        roll = mx * 1.15;
        pitch = -my * 1.05; // mouse up (negative y) climbs
      }
      return { pitch, roll };
    },
    /** Throttle lever movement this frame: +1 up, -1 down, wheel included. */
    throttleDelta() {
      let delta = 0;
      if (down('KeyR')) delta += 1;
      if (down('KeyF')) delta -= 1;
      if (mouse.wheel !== 0) {
        delta += -mouse.wheel * 0.6;
        mouse.wheel = 0;
      }
      return Math.max(-1.4, Math.min(1.4, delta));
    },
    pausePressed() {
      return this.takePress('KeyP') || this.takePress('Escape');
    },
    confirmPressed() {
      return this.takePress('Enter') || this.takePress('Space');
    },
    mutePressed() {
      return this.takePress('KeyM');
    },
  };
}
