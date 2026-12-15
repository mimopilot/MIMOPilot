// Template: motion and Doppler (World 6).
// Modes: siren, radar, jakes, cfo, coherence, pilots, scs, track, train.
import { el, slider, choice, button, canvasBox, axes, line, dot, label, COL, ticker } from './ui.js';
import { db, lin, rng, gauss, fadingProcess, besselJ0, C0, berTheory } from './core.js';

export function mount(stage, lv, api) { return MODES[lv.p.mode](stage, lv.p, api); }
const kmh = (ms) => ms * 3.6;

// ---------- 61: siren ----------
function siren(stage, p, api) {
  const c = 343, f0 = p.f0;
  let v = p.start;
  const fr = (vv, t) => { const x = vv * t; const cos = -x / Math.hypot(x, p.dmin); return (f0 * c) / (c - vv * cos); };
  slider(api.controls, { label: 'Ambulance speed', min: 5, max: 60, step: 0.5, value: v, fmt: (x) => `${x.toFixed(1)} m/s (${kmh(x).toFixed(0)} km/h)`, onInput: (x) => { v = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, `The siren plays ${f0} Hz. You stand ${p.dmin} m from the road. Sound travels at 343 m/s.`));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Pitch you hear as it passes: measured (dashed) and your guess (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: -6, xmax: 6, ymin: f0 * 0.82, ymax: f0 * 1.2, xlabel: 'time (s, 0 = passing you)', ylabel: 'pitch (Hz)' });
    const a = [], b = [];
    for (let t = -6; t <= 6; t += 0.05) { a.push([X(t), Y(fr(p.target, t))]); b.push([X(t), Y(fr(v, t))]); }
    line(ctx, a, { color: COL.navy, width: 2, dash: [6, 5] });
    line(ctx, b, { color: COL.teal, width: 3 });
  };
  function report() {
    api.readout('Highest pitch (your guess)', `${fr(v, -50).toFixed(0)} Hz`);
    box.redraw();
    api.update({ err: Math.abs(v - p.target) / p.target });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 62: radar gun ----------
function radar(stage, p, api) {
  let v = p.start;
  const shift = (ms) => (2 * ms * p.fc * 1e9) / C0;
  slider(api.controls, { label: 'Your speed estimate', min: 0, max: 200, step: 1, value: v, fmt: (x) => `${x} km/h`, onInput: (x) => { v = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, `The radar gun sends ${p.fc} GHz and hears its echo back from the car ${(shift(p.target / 3.6) / 1000).toFixed(2)} kHz higher.`));
  const box = canvasBox(stage, { ratio: 0.4, label: 'Echo shift: measured (orange) and what your speed would give (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 200, ymin: 0, ymax: shift(200 / 3.6) / 1000, xlabel: 'speed (km/h)', ylabel: 'shift (kHz)' });
    line(ctx, [[X(0), Y(0)], [X(200), Y(shift(200 / 3.6) / 1000)]], { color: COL.rule, width: 2 });
    line(ctx, [[X(0), Y(shift(p.target / 3.6) / 1000)], [X(200), Y(shift(p.target / 3.6) / 1000)]], { color: COL.orange, width: 2, dash: [5, 4] });
    dot(ctx, X(v), Y(shift(v / 3.6) / 1000), 7, COL.teal, COL.navy);
  };
  function report() {
    api.readout('Shift for your estimate', `${(shift(v / 3.6) / 1000).toFixed(2)} kHz`);
    box.redraw();
    api.update({ err: Math.abs(v - p.target) });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 63: Doppler spectrum ----------
function jakes(stage, p, api) {
  let v = p.start;
  const fd = (kh) => ((kh / 3.6) * p.fc * 1e9) / C0;
  const S = (f, d) => (Math.abs(f) < d * 0.999 ? 1 / (Math.PI * d * Math.sqrt(1 - (f / d) ** 2)) : 0);
  slider(api.controls, { label: 'Car speed', min: 10, max: 250, step: 1, value: v, fmt: (x) => `${x} km/h`, onInput: (x) => { v = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, `Echoes arrive from every direction around the car, so each has its own Doppler shift. Carrier ${p.fc} GHz.`));
  const box = canvasBox(stage, { ratio: 0.45, label: 'Doppler spectrum: measured (dashed) and for your speed (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const F = fd(260);
    const { X, Y } = axes(ctx, w, h, { xmin: -F, xmax: F, ymin: 0, ymax: 4 / (Math.PI * fd(Math.min(p.target, v))), xlabel: 'frequency shift (Hz)', ylabel: 'power', yticks: [] });
    const a = [], b = [];
    for (let i = -400; i <= 400; i++) { const f = (i / 400) * F; a.push([X(f), Y(S(f, fd(p.target)))]); b.push([X(f), Y(S(f, fd(v)))]); }
    line(ctx, a, { color: COL.navy, width: 2, dash: [6, 4] });
    line(ctx, b, { color: COL.teal, width: 3 });
  };
  function report() {
    api.readout('Maximum Doppler (your speed)', `${fd(v).toFixed(0)} Hz`);
    box.redraw();
    api.update({ err: Math.abs(v - p.target) / p.target });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 64: spinning constellation (carrier frequency offset) ----------
function cfo(stage, p, api) {
  let corr = 0, ph = 0;
  const r = rng(64);
  const pts = Array.from({ length: 160 }, () => [[1, 1], [-1, 1], [-1, -1], [1, -1]][Math.floor(r() * 4)].map((x) => x / Math.SQRT2));
  const noise = pts.map(() => [gauss(r) * 0.06, gauss(r) * 0.06]);
  slider(api.controls, { label: 'Frequency correction', min: 0, max: 100, step: 0.5, value: 0, fmt: (x) => `${x.toFixed(1)} Hz`, onInput: (x) => { corr = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'The receiver clock is a little off. The leftover frequency error makes the whole constellation spin.'));
  const box = canvasBox(stage, { ratio: 0.8, label: 'Received symbols' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const s = Math.min(w, h) / 2 - 16, cx = w / 2, cy = h / 2;
    ctx.strokeStyle = COL.rule; ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s); ctx.stroke();
    ctx.fillStyle = 'rgba(15,163,177,0.7)';
    pts.forEach(([i, q], k) => {
      const a = ph + k * 0.0004 * (p.target - corr);
      const x = i * Math.cos(a) - q * Math.sin(a) + noise[k][0], y = i * Math.sin(a) + q * Math.cos(a) + noise[k][1];
      ctx.fillRect(cx + x * s * 0.8 - 2, cy - y * s * 0.8 - 2, 4, 4);
    });
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([i, q]) => dot(ctx, cx + (i / Math.SQRT2) * s * 0.8, cy - (q / Math.SQRT2) * s * 0.8, 5, null, COL.navy));
  };
  const tk = ticker((dt) => { ph += 2 * Math.PI * (p.target - corr) * dt * 0.05; box.redraw(); });
  tk.start();
  function report() {
    const res = Math.abs(p.target - corr);
    api.readout('Leftover error', `${res.toFixed(1)} Hz`);
    api.update({ res });
  }
  report();
  return { destroy() { tk.stop(); box.destroy(); } };
}

// ---------- 65: coherence time ----------
function coherence(stage, p, api) {
  const fd = p.fd;
  const f = fadingProcess(65, { fd });
  let est = p.start;
  const T0 = 1.521 / (2 * Math.PI * fd); // where the correlation J0 drops to 0.5
  slider(api.controls, { label: 'Your coherence time', min: 0.2, max: 20, step: 0.1, value: est, fmt: (x) => `${x.toFixed(1)} ms`, onInput: (x) => { est = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'Coherence time: how long the channel stays roughly the same. Here we use the time for the correlation to fall to 0.5.'));
  const tb = canvasBox(stage, { ratio: 0.3, label: 'Signal strength over 100 ms' });
  const cb = canvasBox(stage, { ratio: 0.35, label: 'How alike the channel is with itself after a delay (measured), and your marker' });
  tb.draw = () => { const a = []; for (let i = 0; i <= 800; i++) { const t = (i / 800) * 0.1; a.push([t - 0.1, db(f(t).p)]); } drawSimple(tb, a); };
  cb.draw = () => {
    const { ctx, w, h } = cb;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 20, ymin: -0.5, ymax: 1, xlabel: 'delay (ms)', ylabel: 'correlation' });
    const a = [];
    for (let i = 0; i <= 200; i++) { const tau = (i / 200) * 0.02; a.push([X(tau * 1000), Y(besselJ0(2 * Math.PI * fd * tau))]); }
    line(ctx, a, { color: COL.navy, width: 2 });
    line(ctx, [[X(0), Y(0.5)], [X(20), Y(0.5)]], { color: COL.muted, width: 1, dash: [4, 4] });
    line(ctx, [[X(est), Y(-0.5)], [X(est), Y(1)]], { color: COL.orange, width: 2 });
  };
  function drawSimple(b, a) { const { ctx, w, h } = b; const { X, Y } = axes(ctx, w, h, { xmin: -0.1, xmax: 0, ymin: -30, ymax: 10, xlabel: 'time (s)', ylabel: 'dB' }); line(ctx, a.map(([t, v]) => [X(t), Y(Math.max(-30, v))]), { color: COL.navy, width: 1.5 }); }
  function report() {
    const err = Math.abs(est / (T0 * 1000) - 1);
    if (api.engineer) api.readout('Doppler', `${fd} Hz`);
    cb.redraw(); tb.redraw();
    api.update({ err });
  }
  report();
  return { destroy() { tb.destroy(); cb.destroy(); } };
}

// ---------- pilot estimate error by simulation ----------
export function pilotMse(fd, spacingMs, seed = 66) {
  const f = fadingProcess(seed, { fd });
  const D = spacingMs / 1000;
  let e = 0, n = 0;
  for (let k = 0; k < 400; k++) {
    const t0 = k * D, a = f(t0), b = f(t0 + D);
    for (let j = 1; j < 8; j++) {
      const x = j / 8, t = t0 + x * D, h = f(t);
      const re = a.re * (1 - x) + b.re * x, im = a.im * (1 - x) + b.im * x;
      e += (h.re - re) ** 2 + (h.im - im) ** 2; n++;
    }
  }
  return e / n;
}

// ---------- 66: pilot spacing ----------
function pilots(stage, p, api) {
  const fd = ((p.speed / 3.6) * p.fc * 1e9) / C0;
  const f = fadingProcess(66, { fd });
  let sp = p.start;
  slider(api.controls, { label: 'Time between pilots', min: 0.05, max: 2, step: 0.01, value: sp, fmt: (x) => `${x.toFixed(2)} ms`, onInput: (x) => { sp = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, `Train at ${p.speed} km/h, carrier ${p.fc} GHz. Each pilot takes ${p.pilotUs} µs that could have carried data. Between pilots the receiver draws a straight line.`));
  const box = canvasBox(stage, { ratio: 0.42, label: 'Real channel (navy) and the receiver’s guess from the pilots (orange dots and line), over 4 ms' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 4, ymin: -2.2, ymax: 2.2, xlabel: 'time (ms)', ylabel: 'channel (real part)' });
    const a = [];
    for (let i = 0; i <= 800; i++) { const t = (i / 800) * 4; a.push([X(t), Y(f(t / 1000).re)]); }
    line(ctx, a, { color: COL.navy, width: 2 });
    const pts = [];
    for (let t = 0; t <= 4 + 1e-9; t += sp) pts.push([X(t), Y(f(t / 1000).re)]);
    line(ctx, pts, { color: COL.orange, width: 2 });
    pts.forEach(([x, y]) => dot(ctx, x, y, 4, COL.orange));
  };
  function report() {
    const mse = pilotMse(fd, sp);
    const ovh = p.pilotUs / 1000 / sp;
    api.readout('Guess error (MSE)', mse.toFixed(3));
    api.readout('Time spent on pilots', `${(ovh * 100).toFixed(0)} %`);
    if (api.engineer) api.readout('Doppler', `${fd.toFixed(0)} Hz`);
    box.redraw();
    api.update({ mse, ovh });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// OFDM numerology helpers
const cpUs = (scs) => (4.69 * 15) / scs;
const iciSir = (fd, scs) => db(3 / Math.pow((Math.PI * fd) / (scs * 1e3), 2));

// ---------- 67: subcarrier spacing for V2V ----------
function scs(stage, p, api) {
  let sc = p.start || 15;
  const fd = ((p.relKmh / 3.6) * p.fc * 1e9) / C0;
  choice(api.controls, { label: 'Subcarrier spacing', options: [15, 30, 60, 120].map((x) => ({ value: x, label: `${x} kHz` })), value: sc, onChange: (v) => { sc = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `Two cars close at ${p.relKmh} km/h, ${p.fc} GHz. Echoes from trucks and signs arrive up to ${p.spreadUs} µs late. Wider spacing resists Doppler but shortens the guard interval (cyclic prefix).`));
  const box = canvasBox(stage, { ratio: 0.45, label: 'Doppler leakage (navy) and guard interval vs echo delay (teal), for each spacing' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0.5, xmax: 4.5, ymin: 0, ymax: 40, xlabel: 'subcarrier spacing', ylabel: 'dB', xticks: [1, 2, 3, 4], xfmt: (i) => [15, 30, 60, 120][i - 1] + ' kHz' });
    [15, 30, 60, 120].forEach((x, i) => {
      const v = iciSir(fd, x);
      ctx.fillStyle = x === sc ? COL.navy : '#9AA3C2';
      ctx.fillRect(X(i + 1) - 22, Y(Math.min(40, v)), 20, Y(0) - Y(Math.min(40, v)));
      const ok = cpUs(x) >= p.spreadUs;
      ctx.fillStyle = ok ? COL.teal : COL.orange;
      ctx.fillRect(X(i + 1) + 2, Y(ok ? 38 : 4), 20, Y(0) - Y(ok ? 38 : 4));
      label(ctx, `CP ${cpUs(x).toFixed(1)} µs`, X(i + 1), 12, { align: 'center', size: 10, color: COL.muted });
    });
    line(ctx, [[X(0.5), Y(p.need)], [X(4.5), Y(p.need)]], { color: COL.orange, width: 1, dash: [4, 4] });
  };
  function report() {
    const sir = iciSir(fd, sc);
    const cpOk = cpUs(sc) >= p.spreadUs;
    api.readout('Doppler leakage (signal vs leakage)', `${sir.toFixed(1)} dB`);
    api.readout('Guard interval', `${cpUs(sc).toFixed(2)} µs ${cpOk ? '(covers the echoes)' : '(too short)'}`);
    box.redraw();
    api.update({ sir, cpOk, scs: sc });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 69: tracking through a tunnel ----------
function track(stage, p, api) {
  const r = rng(69);
  const f = fadingProcess(690, { fd: p.fd });
  const N = 600, dt = 0.004;
  const truth = [], meas = [];
  for (let i = 0; i < N; i++) {
    const t = i * dt;
    const step = t > p.tunnelAt ? p.drop : 0;
    const v = db(f(t).p) * 0.35 + step;
    truth.push(v);
    meas.push(v + gauss(r) * p.noiseDb);
  }
  let a = p.start;
  slider(api.controls, { label: 'How fast the receiver follows new measurements', min: 0.01, max: 1, step: 0.01, value: a, fmt: (x) => x.toFixed(2), onInput: (x) => { a = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'Small values average many noisy measurements but react slowly. Large values react fast but copy the noise.'));
  const box = canvasBox(stage, { ratio: 0.45, label: 'True channel (navy), noisy measurements (dots), receiver estimate (orange)' });
  let est = [];
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: N * dt, ymin: p.drop - 15, ymax: 10, xlabel: 'time (s)', ylabel: 'dB' });
    ctx.fillStyle = 'rgba(94,94,107,0.35)';
    meas.forEach((v, i) => { if (i % 2 === 0) ctx.fillRect(X(i * dt) - 1, Y(v) - 1, 2, 2); });
    line(ctx, truth.map((v, i) => [X(i * dt), Y(v)]), { color: COL.navy, width: 2 });
    line(ctx, est.map((v, i) => [X(i * dt), Y(v)]), { color: COL.orange, width: 2 });
    label(ctx, 'tunnel', X(p.tunnelAt) + 4, 22, { size: 11, color: COL.muted });
    line(ctx, [[X(p.tunnelAt), Y(10)], [X(p.tunnelAt), Y(p.drop - 15)]], { color: COL.muted, width: 1, dash: [3, 3] });
  };
  function report() {
    est = [];
    let e = meas[0], se = 0;
    meas.forEach((m, i) => { e = e + a * (m - e); est.push(e); se += (e - truth[i]) ** 2; });
    const rmse = Math.sqrt(se / N);
    api.readout('Average estimate error', `${rmse.toFixed(2)} dB`);
    box.redraw();
    api.update({ rmse, a });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 70: bullet train ----------
export function trainModel(p, s) {
  const fd = ((p.speed / 3.6) * p.fc * 1e9) / C0;
  const sir = iciSir(fd, s.scs);
  const cpOk = cpUs(s.scs) >= p.spreadUs;
  const symUs = 1000 / s.scs + cpUs(s.scs);
  const mse = pilotMse(fd, s.sp, 70);
  const ovhP = symUs / 1000 / s.sp;
  const ovhCp = cpUs(s.scs) / symUs;
  const snr = p.snr;
  const sinr = -db(1 / lin(snr) + 1 / lin(sir) + mse + (cpOk ? 0 : 0.3));
  const bits = { QPSK: 2, '16QAM': 4, '64QAM': 6 }[s.mod];
  const ber = berTheory(s.mod, sinr);
  const ok = ber <= 1e-3;
  const eff = ok ? bits * (1 - ovhP) * (1 - ovhCp) : 0;
  return { fd, sir, cpOk, mse, ovhP, ovhCp, sinr, ber, eff, ok };
}
function train(stage, p, api) {
  const s = { scs: 15, sp: 1, mod: 'QPSK' };
  choice(api.controls, { label: 'Subcarrier spacing', options: [15, 30, 60, 120].map((x) => ({ value: x, label: `${x} kHz` })), value: s.scs, onChange: (v) => { s.scs = v; report(); } });
  slider(api.controls, { label: 'Time between pilots', min: 0.05, max: 1, step: 0.01, value: s.sp, fmt: (x) => `${x.toFixed(2)} ms`, onInput: (x) => { s.sp = x; report(); } });
  choice(api.controls, { label: 'Modulation', options: ['QPSK', '16QAM', '64QAM'], value: s.mod, onChange: (v) => { s.mod = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `${p.speed} km/h at ${p.fc} GHz, echoes up to ${p.spreadUs} µs, ${p.snr} dB signal to noise. Errors must stay under 1 in 1000.`));
  const box = canvasBox(stage, { ratio: 0.4, label: 'Where the signal quality goes' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const m = trainModel(p, s);
    const parts = [['Noise', lin(-p.snr)], ['Doppler leakage', lin(-m.sir)], ['Old pilot guess', m.mse], ['Echoes past the guard', m.cpOk ? 0 : 0.3]];
    const tot = parts.reduce((a, b) => a + b[1], 0);
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 4, ymin: 0, ymax: 1, xticks: [], yticks: [0, 0.5, 1], ylabel: 'share of impairment', margin: { b: 40 } });
    parts.forEach(([n, v], i) => {
      ctx.fillStyle = [COL.muted, COL.navy, COL.orange, COL.teal][i];
      ctx.fillRect(X(i + 0.2), Y(v / tot), X(0.6) - X(0), Y(0) - Y(v / tot));
      label(ctx, n, X(i + 0.5), h - 22, { align: 'center', size: 11 });
    });
  };
  function report() {
    const m = trainModel(p, s);
    api.readout('Signal to noise + impairments', `${m.sinr.toFixed(1)} dB`);
    api.readout('Bit errors', m.ber < 1e-9 ? 'none seen' : m.ber.toExponential(1));
    api.readout('Overhead (pilots + guard)', `${((1 - (1 - m.ovhP) * (1 - m.ovhCp)) * 100).toFixed(0)} %`);
    api.readout('Useful bits per symbol', m.eff.toFixed(2));
    box.redraw();
    api.update({ ...m });
  }
  report();
  return { destroy() { box.destroy(); } };
}

const MODES = { siren, radar, jakes, cfo, coherence, pilots, scs, track, train };
