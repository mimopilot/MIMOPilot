// Template: constellations, noise and bit errors.
// Modes: place (design a constellation), link (power / bandwidth / modulation / coding / channel),
// pam (draw decision lines), shannon (rate against capacity), dyn (keep a link alive over time).
import { el, slider, choice, button, canvasBox, axes, line, dot, label, draggable, COL, fmtNum } from './ui.js';
import { berTheory, repetitionBer, constellation, noiseDbm, lin, db, rng, gauss, qfunc, MODS } from './core.js';

export function mount(stage, lv, api) {
  const p = lv.p;
  if (p.mode === 'place') return place(stage, p, api);
  if (p.mode === 'pam') return pam(stage, p, api);
  if (p.mode === 'shannon') return shannon(stage, p, api);
  if (p.mode === 'dyn') return dyn(stage, p, api);
  return link(stage, p, api);
}

const berText = (b) => (b < 1e-9 ? 'none seen' : b >= 0.2 ? 'almost every bit wrong' : `1 in ${fmtNum(Math.round(1 / b))} bits`);

function iqAxes(ctx, w, h, R = 1.8) {
  const s = Math.min(w, h) / 2 - 18;
  const cx = w / 2, cy = h / 2;
  ctx.strokeStyle = COL.rule; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, s / R, 0, 2 * Math.PI); ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, 'I', cx + s - 8, cy - 6, { color: COL.muted, size: 11 });
  label(ctx, 'Q', cx + 6, cy - s + 10, { color: COL.muted, size: 11 });
  return { X: (v) => cx + (v * s) / R, Y: (v) => cy - (v * s) / R, s, R, cx, cy };
}

// ---------- design a constellation ----------
function place(stage, p, api) {
  const pts = p.start.map(([i, q]) => ({ i, q }));
  const box = canvasBox(stage, { ratio: 0.8, label: 'Drag the points. The dashed ring is the power budget.' });
  let map = null;
  box.draw = () => {
    const { ctx, w, h } = box;
    map = iqAxes(ctx, w, h);
    const m = metrics();
    // nearest pair
    const [a, b] = m.pair;
    line(ctx, [[map.X(pts[a].i), map.Y(pts[a].q)], [map.X(pts[b].i), map.Y(pts[b].q)]], { color: COL.orange, width: 2, dash: [5, 4] });
    pts.forEach((pt, k) => {
      dot(ctx, map.X(pt.i * m.k), map.Y(pt.q * m.k), 4, COL.muted);
      dot(ctx, map.X(pt.i), map.Y(pt.q), 11, COL.teal, COL.navy);
      label(ctx, p.labels ? p.labels[k] : String(k + 1), map.X(pt.i), map.Y(pt.q) + 4, { align: 'center', color: COL.white, size: 10, weight: 700 });
    });
  };
  draggable(box, {
    pick: (e) => {
      let best = null, bd = 24;
      pts.forEach((pt) => { const d = Math.hypot(map.X(pt.i) - e.x, map.Y(pt.q) - e.y); if (d < bd) { bd = d; best = pt; } });
      return best;
    },
    move: (pt, e) => {
      pt.i = Math.max(-1.7, Math.min(1.7, ((e.x - map.cx) * map.R) / map.s));
      pt.q = Math.max(-1.7, Math.min(1.7, (-(e.y - map.cy) * map.R) / map.s));
      evaluate();
    },
  });
  function metrics() {
    const pw = pts.reduce((s, x) => s + x.i * x.i + x.q * x.q, 0) / pts.length;
    const k = 1 / Math.sqrt(Math.max(pw, 1e-9));
    let md = Infinity, pair = [0, 1];
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
      const d = Math.hypot(pts[a].i - pts[b].i, pts[a].q - pts[b].q) * k;
      if (d < md) { md = d; pair = [a, b]; }
    }
    return { minD: md, pair, k };
  }
  function evaluate() {
    const m = metrics();
    api.readout('Closest pair', m.minD.toFixed(2));
    api.readout('Best possible for 4 points', '1.41');
    box.redraw();
    api.update({ minD: m.minD });
  }
  api.controls.append(el('p', { class: 'note' }, 'Grey dots show where your points really land once the transmitter scales them back to the power budget. Spreading points far apart only helps if the whole pattern stays balanced.'));
  evaluate();
  return { destroy() { box.destroy(); } };
}

// ---------- full link: power, bandwidth, modulation, coding, channel ----------
function link(stage, p, api) {
  const s = { power: p.power ? p.power.value : 20, bw: p.bw ? p.bw.value : 1, mod: p.mod || 'QPSK', rep: p.rep || 1, chan: p.chan || 1 };
  const ctl = p.controls || [];
  if (ctl.includes('power')) slider(api.controls, { label: 'Transmit power', ...p.power, step: p.power.step || 1, fmt: (v) => `${v} dBm (${fmtW(v)})`, onInput: (v) => { s.power = v; evaluate(); } });
  if (ctl.includes('bw')) slider(api.controls, { label: 'Bandwidth', min: 0, max: p.bw.options.length - 1, step: 1, value: p.bw.options.indexOf(p.bw.value), fmt: (i) => `${p.bw.options[i]} MHz`, onInput: (i) => { s.bw = p.bw.options[i]; evaluate(); } });
  if (ctl.includes('mod')) choice(api.controls, { label: 'Modulation', options: p.mods, value: s.mod, onChange: (v) => { s.mod = v; evaluate(); } });
  if (ctl.includes('rep')) choice(api.controls, { label: 'Send each bit', options: p.reps.map((r) => ({ value: r, label: r === 1 ? 'once' : `${r} times` })), value: s.rep, onChange: (v) => { s.rep = v; evaluate(); } });
  if (ctl.includes('chan')) choice(api.controls, { label: 'Channel', options: p.chans.map((c) => ({ value: c, label: `Ch ${c}` })), value: s.chan, onChange: (v) => { s.chan = v; evaluate(); } });

  const row = el('div', { class: 'stage-row' });
  stage.append(row);
  const box = canvasBox(row, { ratio: 1, label: 'Received symbols (each dot is one symbol)' });
  const photo = p.photo ? makePhoto(row) : null;
  const spec = p.intf ? canvasBox(stage, { ratio: 0.25, label: 'Spectrum: you (teal) and the neighbour (orange)' }) : null;
  let cloud = [];
  const r = rng(p.seed || 11);

  box.draw = () => {
    const { ctx, w, h } = box;
    const map = iqAxes(ctx, w, h, 1.9);
    ctx.fillStyle = 'rgba(15,163,177,0.55)';
    for (const [i, q] of cloud) ctx.fillRect(map.X(i) - 1.5, map.Y(q) - 1.5, 3, 3);
    for (const [i, q] of constellation(s.mod)) dot(ctx, map.X(i), map.Y(q), 4, COL.navy);
  };
  if (spec) spec.draw = () => {
    const { ctx, w, h } = spec;
    const { X, Y } = axes(ctx, w, h, { xmin: 0.5, xmax: p.chans.length + 0.5, ymin: -110, ymax: -40, xlabel: 'channel', ylabel: 'dBm', xticks: p.chans });
    const m = calc();
    ctx.fillStyle = COL.orange; ctx.globalAlpha = 0.85;
    ctx.fillRect(X(p.intf.chan) - 22, Y(p.intf.dbm), 44, Y(-110) - Y(p.intf.dbm));
    ctx.globalAlpha = 1; ctx.fillStyle = COL.teal;
    ctx.fillRect(X(s.chan) - 12, Y(m.rx), 24, Y(-110) - Y(m.rx));
  };

  function calc() {
    const N = noiseDbm(s.bw * 1e6, p.nf ?? 7);
    const rx = s.power - p.pl;
    let I = -300;
    if (p.intf) I = p.intf.dbm - 30 * Math.abs(s.chan - p.intf.chan);
    const nI = db(lin(N) + lin(I));
    const snr = rx - nI;
    const raw = berTheory(s.mod, snr);
    const ber = repetitionBer(raw, s.rep);
    const rate = (s.bw * MODS[s.mod].bits) / s.rep;
    return { snr, ber, raw, rate, rx, noise: N, interference: I };
  }

  function evaluate() {
    const m = calc();
    const g = lin(m.snr);
    const sd = Math.sqrt(1 / (2 * g));
    const C = constellation(s.mod);
    cloud = [];
    for (let k = 0; k < 500; k++) {
      const [i, q] = C[Math.floor(r() * C.length)];
      cloud.push([i + sd * gauss(r), q + sd * gauss(r)]);
    }
    api.readout(p.intf ? 'Signal to noise + interference' : 'Signal to noise', m.snr.toFixed(1) + ' dB');
    api.readout('Bit errors', api.engineer ? `${m.ber.toExponential(1)} (${berText(m.ber)})` : berText(m.ber));
    api.readout('Data rate', `${fmtNum(m.rate)} Mb/s`);
    if (api.engineer) api.readout('Noise floor', `${m.noise.toFixed(1)} dBm`);
    box.redraw(); spec && spec.redraw();
    photo && photo.render(m.ber);
    api.sound(g / (1 + g));
    api.update({ ...m, power: s.power, bw: s.bw, mod: s.mod, rep: s.rep, chan: s.chan });
  }
  evaluate();
  return { destroy() { box.destroy(); spec && spec.destroy(); photo && photo.destroy(); } };
}

const fmtW = (dbm) => { const w = Math.pow(10, dbm / 10) / 1000; return w >= 1 ? `${+w.toFixed(1)} W` : w >= 1e-3 ? `${+(w * 1e3).toFixed(1)} mW` : `${+(w * 1e6).toFixed(0)} µW`; };

// A small picture that gets corrupted by bit errors.
function makePhoto(parent) {
  const W = 64, H = 48;
  const src = document.createElement('canvas'); src.width = W; src.height = H;
  const c = src.getContext('2d');
  c.fillStyle = '#c9d6e8'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#f4d27a'; c.beginPath(); c.arc(50, 12, 6, 0, 7); c.fill();
  c.fillStyle = '#2b5c8a'; c.fillRect(0, 30, W, 18);
  c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(18, 30); c.lineTo(30, 30); c.lineTo(24, 14); c.closePath(); c.fill();
  c.fillStyle = '#7a4a2a'; c.fillRect(14, 30, 22, 5);
  c.fillStyle = '#e8e3d6'; c.fillRect(44, 18, 5, 12); c.fillStyle = '#c8322b'; c.fillRect(44, 14, 5, 4);
  const orig = c.getImageData(0, 0, W, H);
  const box = canvasBox(parent, { ratio: 0.75, label: 'The photo as it arrives' });
  const show = document.createElement('canvas'); show.width = W; show.height = H;
  const sc = show.getContext('2d');
  let ber = 0;
  box.draw = () => {
    const out = new ImageData(new Uint8ClampedArray(orig.data), W, H);
    const d = out.data;
    if (ber > 1e-7) {
      const r = rng(4242);
      const nbits = W * H * 3 * 8;
      const lg = Math.log(1 - Math.min(ber, 0.5));
      let pos = Math.floor(Math.log(1 - r()) / lg);
      while (pos < nbits) {
        const byte = Math.floor(pos / 8), px = Math.floor(byte / 3), ch = byte % 3;
        d[px * 4 + ch] ^= 1 << (pos % 8);
        pos += 1 + Math.floor(Math.log(1 - r()) / lg);
      }
    }
    sc.putImageData(out, 0, 0);
    box.ctx.imageSmoothingEnabled = false;
    box.ctx.drawImage(show, 0, 0, box.w, box.h);
  };
  return { render(b) { ber = b; box.redraw(); }, destroy() { box.destroy(); } };
}

// ---------- 4-level PAM with draggable decision lines ----------
function pam(stage, p, api) {
  const lv = [-3, -1, 1, 3];
  const th = [...p.start];
  const sigma = Math.sqrt(5 / lin(p.snr));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Where each symbol lands after noise. Drag the three orange lines.' });
  let X = null;
  box.draw = () => {
    const { ctx, w, h } = box;
    const ax = axes(ctx, w, h, { xmin: -5.5, xmax: 5.5, ymin: 0, ymax: 1.1 / (sigma * Math.sqrt(2 * Math.PI)), xlabel: 'received value', ylabel: 'how often', yticks: [] });
    X = ax.X;
    const cols = [COL.navy, COL.teal, COL.tealText, COL.navy2];
    lv.forEach((m, k) => {
      const pts = [];
      for (let x = -5.5; x <= 5.5; x += 0.04) pts.push([ax.X(x), ax.Y(Math.exp(-((x - m) ** 2) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI)))]);
      line(ctx, pts, { color: cols[k], width: 2 });
      label(ctx, `symbol ${k + 1}`, ax.X(m), ax.Y(0) - 6, { align: 'center', size: 11, color: COL.muted });
    });
    th.forEach((t) => line(ctx, [[ax.X(t), 12], [ax.X(t), h - 34]], { color: COL.orange, width: 3 }));
  };
  draggable(box, {
    pick: (e) => { let b = null, bd = 18; th.forEach((t, i) => { const d = Math.abs(X(t) - e.x); if (d < bd) { bd = d; b = { i }; } }); return b; },
    move: (hd, e) => { th[hd.i] = Math.max(-5, Math.min(5, -5.5 + ((e.x - 50) / (box.w - 62)) * 11)); evaluate(); },
  });
  const serFor = (t) => {
    const s = [...t].sort((a, b) => a - b);
    const edges = [-Infinity, ...s, Infinity];
    let pe = 0;
    lv.forEach((m, k) => {
      const lo = edges[k], hi = edges[k + 1];
      const pin = (hi === Infinity ? 1 : 1 - qfunc((hi - m) / sigma)) - (lo === -Infinity ? 0 : 1 - qfunc((lo - m) / sigma));
      pe += 1 - Math.max(0, pin);
    });
    return pe / 4;
  };
  const opt = serFor([-2, 0, 2]);
  function evaluate() {
    const ser = serFor(th);
    api.readout('Symbol errors', berText(ser));
    api.readout('Compared with the best', `${(ser / opt).toFixed(2)} ×`);
    box.redraw();
    api.update({ ser, ratio: ser / opt });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}

// ---------- Shannon capacity ----------
function shannon(stage, p, api) {
  let rate = p.start;
  const snr = p.snr;
  const cap = Math.log2(1 + lin(snr));
  slider(api.controls, { label: 'Your data rate', min: 0, max: 10, step: 0.1, value: rate, fmt: (v) => `${v.toFixed(1)} bits per second per Hz`, onInput: (v) => { rate = v; evaluate(); } });
  const box = canvasBox(stage, { ratio: 0.55, label: 'The wall: the most any code can carry at each signal-to-noise ratio' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: -5, xmax: 30, ymin: 0, ymax: 10, xlabel: 'signal to noise (dB)', ylabel: 'bits/s/Hz' });
    const pts = [];
    for (let x = -5; x <= 30; x += 0.25) pts.push([X(x), Y(Math.log2(1 + lin(x)))]);
    ctx.fillStyle = 'rgba(255,107,53,0.10)';
    ctx.beginPath(); ctx.moveTo(X(-5), Y(10)); pts.forEach(([a, b]) => ctx.lineTo(a, b)); ctx.lineTo(X(30), Y(10)); ctx.fill();
    line(ctx, pts, { color: COL.navy, width: 3 });
    label(ctx, 'impossible', X(2), Y(8.5), { color: COL.orange, size: 13, weight: 600 });
    line(ctx, [[X(snr), Y(0)], [X(snr), Y(10)]], { color: COL.muted, width: 1, dash: [4, 4] });
    dot(ctx, X(snr), Y(rate), 8, rate <= cap ? COL.teal : COL.orange, COL.navy);
  };
  function evaluate() {
    const ok = rate <= cap;
    api.readout('Your link', `${snr} dB signal to noise`);
    api.readout('Result', ok ? 'error-free is possible' : 'errors pile up, no code can fix this');
    if (api.engineer) api.readout('Capacity', `${cap.toFixed(2)} bits/s/Hz`);
    box.redraw();
    api.update({ rate, cap, ok, frac: rate / cap });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}

// ---------- keep a link alive while conditions change ----------
function dyn(stage, p, api) {
  const r = rng(p.seed || 5);
  const s = { power: p.power ? p.power.value : 20, mod: p.mod || 'QPSK' };
  let t = 0, running = false, done = false, raf = 0, last = 0;
  const hist = [];
  let okT = 0, pwT = 0, bits = 0, oracle = 0, walk = 0;
  if (p.ctrl === 'power') slider(api.controls, { label: 'Transmit power', ...p.power, step: 1, fmt: (v) => `${v} dBm`, onInput: (v) => { s.power = v; } });
  if (p.ctrl === 'mod') choice(api.controls, { label: 'Modulation', options: p.mods, value: s.mod, onChange: (v) => { s.mod = v; } });
  const start = button(api.controls, 'Start', () => {
    if (done) { t = 0; okT = 0; pwT = 0; bits = 0; oracle = 0; walk = 0; hist.length = 0; done = false; }
    running = !running;
    start.textContent = running ? 'Pause' : 'Resume';
    if (running) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }, 'btn btn-solid');
  const box = canvasBox(stage, { ratio: 0.5, label: p.ctrl === 'power' ? 'Signal to noise over time (green band = target met)' : 'Signal to noise over time, and the modulation you used' });
  const snrAt = (tt, power) => {
    if (p.ctrl === 'power') {
      const noise = p.noiseStart + (p.noiseEnd - p.noiseStart) * (tt / p.T) + 3 * Math.sin(tt * 1.3) + walk;
      return power - p.pl - noise;
    }
    return p.snrMean + p.snrSwing * Math.sin((2 * Math.PI * tt) / p.period) + walk;
  };
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: p.T, ymin: -5, ymax: 35, xlabel: 'time (s)', ylabel: 'SNR (dB)' });
    if (p.ctrl === 'power') {
      ctx.fillStyle = 'rgba(15,163,177,0.12)';
      ctx.fillRect(X(0), Y(35), X(p.T) - X(0), Y(p.target) - Y(35));
      line(ctx, [[X(0), Y(p.target)], [X(p.T), Y(p.target)]], { color: COL.tealText, width: 1, dash: [4, 4] });
    }
    line(ctx, hist.map((q) => [X(q.t), Y(q.snr)]), { color: COL.navy, width: 2 });
    hist.forEach((q, i) => { if (i % 6 === 0) dot(ctx, X(q.t), Y(q.snr), 2.5, q.ok ? COL.teal : COL.orange); });
  };
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    t += dt;
    walk = Math.max(-4, Math.min(4, walk + gauss(r) * 0.35 * Math.sqrt(dt * 10)));
    const snr = snrAt(t, s.power);
    let ok;
    if (p.ctrl === 'power') { ok = snr >= p.target; pwT += s.power * dt; }
    else {
      ok = berTheory(s.mod, snr) <= p.berMax;
      if (ok) bits += MODS[s.mod].bits * dt;
      const best = p.mods.filter((m) => berTheory(m, snr) <= p.berMax).map((m) => MODS[m].bits);
      oracle += (best.length ? Math.max(...best) : 0) * dt;
    }
    if (ok) okT += dt;
    hist.push({ t, snr, ok });
    if (t >= p.T) { done = true; running = false; start.textContent = 'Play again'; }
    report(snr, ok);
    if (running) raf = requestAnimationFrame(loop);
  }
  function report(snr, ok) {
    const T = Math.max(t, 1e-6);
    api.readout('Time', `${Math.min(t, p.T).toFixed(1)} / ${p.T} s`);
    api.readout('Signal to noise', snr == null ? 'press Start' : `${snr.toFixed(1)} dB`);
    api.readout('Link up', `${((okT / T) * 100).toFixed(0)} % of the time`);
    if (p.ctrl === 'power') api.readout('Average power', `${(pwT / T).toFixed(1)} dBm`);
    else api.readout('Data delivered', `${((bits / Math.max(oracle, 1e-9)) * 100).toFixed(0)} % of the best possible`);
    box.redraw();
    if (snr != null) api.sound(lin(snr) / (1 + lin(snr)));
    api.update({ done, okFrac: okT / T, avgPower: pwT / T, eff: bits / Math.max(oracle, 1e-9), t });
  }
  report(null, false);
  return { destroy() { running = false; cancelAnimationFrame(raf); box.destroy(); } };
}
