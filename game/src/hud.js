// Cloudpost Courier — the instrument panel: DOM readouts for altitude,
// speed and heading, a mission panel, a guide arrow to the next ring,
// and four lit round instruments drawn on small canvases — artificial
// horizon, airspeed, altimeter and compass — in one amber-on-black style.

function el(id) {
  return document.getElementById(id);
}

function pad3(n) {
  return String(Math.round(n)).padStart(3, '0');
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A round gauge face: dark glass, amber ticks, a red needle. */
function gaugeFace(ctx, size, label) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1219';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#3d4a5a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, c - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,217,138,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.font = `600 ${size * 0.085}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, c, size - size * 0.13);
  // A breath of glass shine.
  ctx.beginPath();
  ctx.ellipse(c, size * 0.3, size * 0.3, size * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fill();
  return c;
}

function needle(ctx, c, angle, length, color = '#ff5340') {
  ctx.beginPath();
  ctx.moveTo(c - Math.sin(angle) * length * 0.18, c + Math.cos(angle) * length * 0.18);
  ctx.lineTo(c + Math.sin(angle) * length, c - Math.cos(angle) * length);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e4da';
  ctx.fill();
}

function drawHorizon(ctx, size, pitch, roll) {
  const c = gaugeFace(ctx, size, 'HORIZON');
  const r = c - 9;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(c, c);
  ctx.rotate(-roll);
  const px = pitch * 95; // pixels of horizon travel per radian of pitch
  ctx.fillStyle = '#3f7fbf';
  ctx.fillRect(-r, -r, r * 2, r + px); // sky, down to the horizon line
  ctx.fillStyle = '#7a5c38';
  ctx.fillRect(-r, px, r * 2, r - px + 2); // ground below it
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, px);
  ctx.lineTo(r, px);
  ctx.stroke();
  // Pitch ladder.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const y = px - (deg * Math.PI / 180) * 95;
    const w = deg % 20 === 0 ? 15 : 10;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
  // The fixed aeroplane symbol.
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c - 26, c);
  ctx.lineTo(c - 9, c);
  ctx.lineTo(c - 9, c + 5);
  ctx.moveTo(c + 26, c);
  ctx.lineTo(c + 9, c);
  ctx.lineTo(c + 9, c + 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23e';
  ctx.fill();
}

function drawDial(ctx, size, label, value, max, unit, step) {
  const c = gaugeFace(ctx, size, label);
  // Angles run clockwise from 12 o'clock: zero sits at bottom-left
  // (225°) and full scale at bottom-right after a 270° sweep.
  const start = Math.PI * 1.25;
  const sweep = Math.PI * 1.5;
  ctx.fillStyle = '#e8e4da';
  ctx.strokeStyle = '#ffd98a';
  for (let v = 0; v <= max; v += step) {
    const a = start + (v / max) * sweep;
    const big = v % (step * 2) === 0;
    ctx.lineWidth = big ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * (c - 13), c - Math.cos(a) * (c - 13));
    ctx.lineTo(c + Math.sin(a) * (c - 20), c - Math.cos(a) * (c - 20));
    ctx.stroke();
    if (big) {
      ctx.font = `600 ${size * 0.1}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(v), c + Math.sin(a) * (c - 31), c - Math.cos(a) * (c - 31) + 4);
    }
  }
  const frac = Math.max(0, Math.min(max, value)) / max;
  needle(ctx, c, start + frac * sweep, c - 24);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = `500 ${size * 0.085}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(unit, c, size * 0.68);
}

function drawCompass(ctx, size, heading) {
  const c = gaugeFace(ctx, size, 'COMPASS');
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate((-heading * Math.PI) / 180);
  const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const long = deg % 90 === 0;
    ctx.strokeStyle = long ? '#ffd98a' : 'rgba(255,217,138,0.5)';
    ctx.lineWidth = long ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * (c - 12), -Math.cos(a) * (c - 12));
    ctx.lineTo(Math.sin(a) * (c - (long ? 21 : 17)), -Math.cos(a) * (c - (long ? 21 : 17)));
    ctx.stroke();
    if (names[deg] !== undefined) {
      ctx.fillStyle = deg === 0 ? '#ff5340' : '#e8e4da';
      ctx.font = `700 ${size * 0.13}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(names[deg], Math.sin(a) * (c - 31), -Math.cos(a) * (c - 31) + 5);
    }
  }
  ctx.restore();
  // The lubber line and a small fixed aeroplane.
  ctx.beginPath();
  ctx.moveTo(c, 6);
  ctx.lineTo(c - 5, 15);
  ctx.lineTo(c + 5, 15);
  ctx.closePath();
  ctx.fillStyle = '#ffd23e';
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = `700 ${size * 0.16}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('✈', c, c + size * 0.06);
}

export function createHud() {
  const els = {
    alt: el('hud-alt'),
    spd: el('hud-spd'),
    hdg: el('hud-hdg'),
    rings: el('hud-rings'),
    time: el('hud-time'),
    score: el('hud-score'),
    msg: el('hud-msg'),
    guide: el('hud-guide'),
    guideArrow: el('hud-guide-arrow'),
    guideText: el('hud-guide-text'),
    warn: el('hud-warn'),
    fuelFill: el('hud-fuel-fill'),
    throttleFill: el('hud-throttle-fill'),
    vsi: el('hud-vsi'),
    horizon: el('gauge-horizon').getContext('2d'),
    speed: el('gauge-speed').getContext('2d'),
    altimeter: el('gauge-alt').getContext('2d'),
    compass: el('gauge-compass').getContext('2d'),
  };
  const GAUGE = 116;
  for (const key of ['horizon', 'speed', 'altimeter', 'compass']) {
    els[key].setTransform(232 / GAUGE, 0, 0, 232 / GAUGE, 0, 0);
  }
  let msgTimer = 0;
  let lastMsg = '';

  return {
    showMessage(text, seconds = 3) {
      lastMsg = text;
      msgTimer = seconds;
      els.msg.textContent = text;
      els.msg.style.opacity = '1';
    },
    update(dt, view) {
      if (msgTimer > 0) {
        msgTimer -= dt;
        if (msgTimer <= 0) els.msg.style.opacity = '0';
      } else if (lastMsg !== '') {
        els.msg.style.opacity = '0';
      }
      els.alt.textContent = `${Math.round(view.altFt)} FT`;
      els.spd.textContent = `${Math.round(view.speedKt)} KT`;
      els.hdg.textContent = `${pad3(view.heading)}°`;
      els.rings.textContent = `RINGS ${view.ringsDone}/${view.ringsTotal}`;
      els.time.textContent = formatTime(view.timeSec);
      els.score.textContent = `SCORE ${view.score}`;
      els.vsi.textContent = `VSI ${view.vsFpm >= 0 ? '+' : ''}${Math.round(view.vsFpm)}`;
      els.fuelFill.style.width = `${Math.max(0, view.fuel)}%`;
      els.fuelFill.style.background = view.fuel <= 25 ? '#ff5340' : '#57d977';
      els.throttleFill.style.width = `${Math.round(view.throttle * 100)}%`;
      els.warn.textContent = view.warning || '';
      els.warn.style.opacity = view.warning ? '1' : '0';
      if (view.guideVisible) {
        els.guide.style.opacity = '1';
        els.guideArrow.style.transform = `rotate(${view.guideBearing - 90}deg)`; // the arrow glyph points east at rest
        els.guideText.textContent = `${view.guideName} · ${Math.round(view.guideDist)} m`;
      } else {
        els.guide.style.opacity = '0';
      }
      drawHorizon(els.horizon, GAUGE, view.pitch, view.roll);
      drawDial(els.speed, GAUGE, 'AIRSPEED', view.speedKt, 140, 'KT', 20);
      drawDial(els.altimeter, GAUGE, 'ALTITUDE', view.altFt, 1200, 'FT', 200);
      drawCompass(els.compass, GAUGE, view.heading);
    },
  };
}
