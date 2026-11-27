// Cloudpost Courier — every sound is synthesised with WebAudio: a
// propeller engine whose note follows the throttle, wind that rises with
// airspeed, and small chimes for the rings and the ends of a sortie.
// Nothing is a file, so nothing loads over the network. The context is
// created lazily on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let engine = null; // { osc, sub, filter, gain }
  let wind = null; // { source, filter, gain }
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    return true;
  }

  function startEngine() {
    if (!ensure() || engine) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 26;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start();
    sub.start();
    engine = { osc, sub, filter, gain };

    // Wind: a looped buffer of white noise through a band-pass.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 480;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    source.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    source.start();
    wind = { source, filter: windFilter, gain: windGain };
  }

  /** rpm and airflow are 0..1; called every frame while flying. */
  function setFlight(rpm, airflow) {
    if (!ctx || !engine) return;
    const t = ctx.currentTime;
    engine.osc.frequency.setTargetAtTime(48 + rpm * 68, t, 0.08);
    engine.sub.frequency.setTargetAtTime(24 + rpm * 34, t, 0.08);
    engine.filter.frequency.setTargetAtTime(280 + rpm * 620, t, 0.1);
    engine.gain.gain.setTargetAtTime(0.015 + rpm * 0.075, t, 0.1);
    wind.filter.frequency.setTargetAtTime(380 + airflow * 900, t, 0.15);
    wind.gain.gain.setTargetAtTime(airflow * airflow * 0.11, t, 0.15);
  }

  function quiet() {
    if (!ctx || !engine) return;
    const t = ctx.currentTime;
    engine.gain.gain.setTargetAtTime(0, t, 0.12);
    wind.gain.gain.setTargetAtTime(0, t, 0.12);
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    /** Call from a click or key press: wakes the context, starts the engine. */
    unlock() {
      if (ensure()) startEngine();
    },
    setFlight,
    quiet,
    ringChime() {
      tone(1318.5, 0, 0.35);
      tone(1760, 0.09, 0.5);
    },
    needleChime() {
      tone(1568, 0, 0.3);
      tone(2093, 0.07, 0.45);
      tone(2637, 0.15, 0.6);
    },
    successJingle() {
      tone(523.25, 0, 0.4);
      tone(659.25, 0.12, 0.4);
      tone(783.99, 0.24, 0.55);
      tone(1046.5, 0.38, 0.9);
    },
    failBuzz() {
      tone(196, 0, 0.5, 'sawtooth', 0.12);
      tone(155.6, 0.16, 0.7, 'sawtooth', 0.12);
      tone(98, 0.34, 1.0, 'sawtooth', 0.1);
    },
    thud() {
      tone(64, 0, 0.35, 'triangle', 0.3);
      tone(41, 0.02, 0.5, 'sine', 0.3);
    },
    setMuted(value) {
      muted = value;
      if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.9, ctx.currentTime, 0.03);
    },
    isMuted() {
      return muted;
    },
  };
}
