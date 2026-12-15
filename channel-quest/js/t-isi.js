// Template: echoes that smear symbols (World 7). Modes: rate, floor, resp, ofdm.
import { el, slider, canvasBox, axes, line, dot, label, COL, sideQuiz, fmtNum } from './ui.js';
import { db, lin, rng, berTheory } from './core.js';

export function mount(stage, lv, api) { return MODES[lv.p.mode](stage, lv.p, api); }

// echo energy that spills past the symbol (or past the guard interval)
export function isiSir(taps, Ts, cp = 0) {
  let S = 0, I = 0;
  for (const [tau, a] of taps) {
    const e = a * a;
    const spill = tau > cp ? Math.min(1, (tau - cp) / Ts) : 0;
    S += e * (1 - spill); I += e * spill;
  }
  return I <= 0 ? 99 : db(S / I);
}
export function respDb(taps, fMHz) {
  let re = 0, im = 0, tot = 0;
  for (const [tau, a] of taps) { const ph = -2 * Math.PI * fMHz * tau; re += a * Math.cos(ph); im += a * Math.sin(ph); tot += a * a; }
  return db((re * re + im * im) / tot);
}

function tapsNote(api, taps) {
  api.controls.append(el('p', { class: 'note' }, `Echoes arrive ${taps.slice(1).map(([t]) => `${t} µs`).join(', ')} after the first ray.`));
}

// ---------- 71, 75: symbol rate ----------
function rate(stage, p, api) {
  let lr = p.start;
  const r = rng(71);
  const bits = Array.from({ length: 14 }, () => (r() < 0.5 ? -1 : 1));
  slider(api.controls, { label: 'Symbol rate', min: -2, max: 1.7, step: 0.01, value: lr, fmt: (x) => `${fmtNum(Math.pow(10, x))} million symbols/s`, onInput: (x) => { lr = x; report(); } });
  tapsNote(api, p.taps);
  const box = canvasBox(stage, { ratio: 0.42, label: 'Sent symbols (dashed) and what arrives after the echoes add up (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const Ts = 1 / Math.pow(10, lr);
    const T = bits.length * Ts;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: T, ymin: -2.2, ymax: 2.2, xlabel: 'time (µs)', ylabel: 'level' });
    const tx = [], rx = [];
    const norm = p.taps.reduce((a, [, g]) => a + g, 0);
    for (let i = 0; i <= 900; i++) {
      const t = (i / 900) * T;
      const sym = (tt) => bits[((Math.floor(tt / Ts) % bits.length) + bits.length) % bits.length];
      tx.push([X(t), Y(sym(t))]);
      rx.push([X(t), Y(p.taps.reduce((a, [tau, g]) => a + g * sym(t - tau), 0) / norm * 1.6)]);
    }
    for (let k = 0; k <= bits.length; k++) line(ctx, [[X(k * Ts), Y(-2.2)], [X(k * Ts), Y(2.2)]], { color: COL.rule, width: 1 });
    line(ctx, tx, { color: COL.navy, width: 1.5, dash: [5, 4] });
    line(ctx, rx, { color: COL.teal, width: 2.5 });
  };
  function report() {
    const Rs = Math.pow(10, lr);
    const sir = isiSir(p.taps, 1 / Rs);
    api.readout('Symbol length', `${fmtNum(1 / Rs)} µs`);
    api.readout('Signal vs smearing', sir >= 99 ? 'no smearing' : `${sir.toFixed(1)} dB`);
    api.readout('Data rate (2 bits/symbol)', `${fmtNum(2 * Rs)} Mb/s`);
    box.redraw();
    api.update({ sir, rate: 2 * Rs });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 72: error floor ----------
function floor(stage, p, api) {
  let snr = p.start, answer = null;
  slider(api.controls, { label: 'Signal to noise (more power)', min: 0, max: 40, step: 1, value: snr, fmt: (x) => `${x} dB`, onInput: (x) => { snr = x; report(); } });
  sideQuiz(api.controls, p.quiz, (i) => { answer = i; report(); });
  const sinr = (x) => -db(1 / lin(x) + 1 / lin(p.sir));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Bit errors against power: without echoes (dashed) and with them (navy)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 40, ymin: 1e-7, ymax: 0.5, ylog: true, xlabel: 'signal to noise (dB)', ylabel: 'bit error rate' });
    const a = [], b = [];
    for (let x = 0; x <= 40; x += 0.5) { a.push([X(x), Y(Math.max(1e-7, berTheory('QPSK', x)))]); b.push([X(x), Y(Math.max(1e-7, berTheory('QPSK', sinr(x))))]); }
    line(ctx, a, { color: COL.muted, width: 1.5, dash: [5, 4] });
    line(ctx, b, { color: COL.navy, width: 2.5 });
    dot(ctx, X(snr), Y(Math.max(1e-7, berTheory('QPSK', sinr(snr)))), 7, COL.orange, COL.navy);
  };
  function report() {
    const ber = berTheory('QPSK', sinr(snr));
    api.readout('Bit errors', ber.toExponential(1));
    box.redraw();
    api.update({ snr, ber, answered: answer != null, correct: answer === p.quiz.a });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 73, 74, 79: frequency response ----------
function resp(stage, p, api) {
  const s = { c: p.c ?? 10, w: p.w ?? 2, f: p.f ?? 1, bw: p.bw ?? 5 };
  let answer = null;
  const B = p.span;
  if (p.task === 'window') {
    slider(api.controls, { label: 'Band centre', min: 0, max: B, step: 0.05, value: s.c, fmt: (x) => `${x.toFixed(2)} MHz`, onInput: (x) => { s.c = x; report(); } });
    slider(api.controls, { label: 'Band width', min: 0.1, max: B / 2, step: 0.05, value: s.w, fmt: (x) => `${x.toFixed(2)} MHz`, onInput: (x) => { s.w = x; report(); } });
  }
  if (p.task === 'notch') slider(api.controls, { label: 'Marker frequency', min: 0, max: B, step: 0.01, value: s.f, fmt: (x) => `${x.toFixed(2)} MHz`, onInput: (x) => { s.f = x; report(); } });
  if (p.task === 'bw') slider(api.controls, { label: 'Your bandwidth', min: 1, max: B, step: 1, value: s.bw, fmt: (x) => `${x} MHz`, onInput: (x) => { s.bw = x; report(); } });
  tapsNote(api, p.taps);
  if (p.quiz) sideQuiz(api.controls, p.quiz, (i) => { answer = i; report(); });
  const box = canvasBox(stage, { ratio: 0.45, label: 'How strongly each frequency gets through' });
  const lo = p.task === 'bw' ? 0 : 0;
  box.draw = () => {
    const { ctx, w, h } = box;
    const xmax = p.task === 'bw' ? s.bw : B;
    const { X, Y } = axes(ctx, w, h, { xmin: lo, xmax, ymin: -30, ymax: 8, xlabel: 'frequency (MHz)', ylabel: 'dB' });
    if (p.task === 'window') {
      ctx.fillStyle = 'rgba(15,163,177,0.15)';
      ctx.fillRect(X(Math.max(0, s.c - s.w / 2)), Y(8), X(Math.min(B, s.c + s.w / 2)) - X(Math.max(0, s.c - s.w / 2)), Y(-30) - Y(8));
    }
    const a = [];
    for (let i = 0; i <= 1200; i++) { const f = lo + ((xmax - lo) * i) / 1200; a.push([X(f), Y(Math.max(-30, respDb(p.taps, f)))]); }
    line(ctx, a, { color: COL.navy, width: 2 });
    if (p.task === 'notch') { line(ctx, [[X(s.f), Y(-30)], [X(s.f), Y(8)]], { color: COL.orange, width: 2 }); dot(ctx, X(s.f), Y(Math.max(-30, respDb(p.taps, s.f))), 6, COL.orange); }
  };
  function report() {
    const m = { answered: answer != null, correct: p.quiz ? answer === p.quiz.a : false };
    if (p.task === 'window') {
      let mx = -99, mn = 99;
      for (let i = 0; i <= 200; i++) { const f = s.c - s.w / 2 + (s.w * i) / 200; if (f < 0 || f > B) continue; const v = respDb(p.taps, f); mx = Math.max(mx, v); mn = Math.min(mn, v); }
      m.ripple = mx - mn; m.width = s.c - s.w / 2 >= 0 && s.c + s.w / 2 <= B ? s.w : 0;
      api.readout('Up and down inside your band', `${m.ripple.toFixed(1)} dB`);
      api.readout('Band width', `${s.w.toFixed(2)} MHz`);
    }
    if (p.task === 'notch') { m.depth = respDb(p.taps, s.f); api.readout('Strength at the marker', `${m.depth.toFixed(1)} dB`); }
    if (p.task === 'bw') { let dips = 0, was = false; for (let i = 0; i <= 2000; i++) { const v = respDb(p.taps, (s.bw * i) / 2000) < -10; if (v && !was) dips++; was = v; } m.dips = dips; m.bw = s.bw; api.readout('Deep dips in your band', String(dips)); }
    box.redraw();
    api.update(m);
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 76, 77, 80: OFDM ----------
export function ofdmModel(p, s) {
  const Tsym = s.N / p.B; // µs, B in MHz
  const scs = (p.B * 1000) / s.N; // kHz
  const isi = isiSir(p.taps, Tsym, s.cp);
  const ici = p.fd ? db(3 / Math.pow((Math.PI * p.fd) / (scs * 1e3), 2)) : 99;
  const ovh = s.cp / (Tsym + s.cp);
  const sinr = -db(1 / lin(p.snr) + (isi < 99 ? 1 / lin(isi) : 0) + (ici < 99 ? 1 / lin(ici) : 0));
  const eff = (1 - ovh) * Math.log2(1 + lin(sinr));
  return { Tsym, scs, isi, ici, ovh, sinr, eff };
}
function ofdm(stage, p, api) {
  const s = { N: p.N.value, cp: p.cp ? p.cp.value : 0 };
  if (p.N.min !== p.N.max) slider(api.controls, { label: 'Number of subcarriers', min: Math.log2(p.N.min), max: Math.log2(p.N.max), step: 1, value: Math.log2(s.N), fmt: (x) => `${Math.pow(2, x)} (each ${fmtNum((p.B * 1000) / Math.pow(2, x))} kHz wide)`, onInput: (x) => { s.N = Math.pow(2, x); report(); } });
  if (p.cp) slider(api.controls, { label: 'Guard interval (cyclic prefix)', min: 0, max: p.cp.max, step: 0.1, value: s.cp, fmt: (x) => `${x.toFixed(1)} µs`, onInput: (x) => { s.cp = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, `${p.B} MHz of bandwidth, shared by all subcarriers. Echoes arrive up to ${Math.max(...p.taps.map((t) => t[0]))} µs late.${p.fd ? ` The receiver moves: ${p.fd} Hz of Doppler.` : ''}`));
  const box = canvasBox(stage, { ratio: 0.32, label: 'One symbol: guard interval (teal), data part (navy) and the echo delays (orange)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const m = ofdmModel(p, s);
    const T = m.Tsym + s.cp;
    const span = Math.max(T, Math.max(...p.taps.map((t) => t[0])) * 1.5);
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: span, ymin: 0, ymax: 1, yticks: [], xlabel: 'time (µs)' });
    ctx.fillStyle = COL.teal; ctx.fillRect(X(0), Y(0.8), X(s.cp) - X(0), Y(0.2) - Y(0.8));
    ctx.fillStyle = COL.navy; ctx.fillRect(X(s.cp), Y(0.8), X(T) - X(s.cp), Y(0.2) - Y(0.8));
    p.taps.forEach(([tau, a]) => line(ctx, [[X(tau), Y(0.95)], [X(tau), Y(0.95 - 0.5 * a)]], { color: COL.orange, width: 3 }));
  };
  function report() {
    const m = ofdmModel(p, s);
    api.readout('Symbol length', `${fmtNum(m.Tsym)} µs`);
    api.readout('Smearing from echoes', m.isi >= 99 ? 'none' : `${m.isi.toFixed(1)} dB below signal`);
    if (p.fd) api.readout('Doppler leakage', `${m.ici.toFixed(1)} dB below signal`);
    if (p.cp) api.readout('Time spent on guard', `${(m.ovh * 100).toFixed(1)} %`);
    api.readout('Useful bits/s per Hz', m.eff.toFixed(2));
    box.redraw();
    api.update({ ...m, N: s.N, cp: s.cp });
  }
  report();
  return { destroy() { box.destroy(); } };
}

const MODES = { rate, floor, resp, ofdm };
