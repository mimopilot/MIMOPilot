// Template: fading statistics (World 5) and the drone link (level 68).
// Modes: collect, margin, kfit, afd, spacing, div, drone.
import { el, slider, choice, button, canvasBox, axes, line, dot, label, COL, sideQuiz, ticker } from './ui.js';
import { db, lin, rng, gauss, fadingProcess, rayleighOutage, selectionOutage, mrcOutage, ricianOutage, besselJ0, besselI0s, lgamma, gammaSample } from './core.js';

export function mount(stage, lv, api) {
  return MODES[lv.p.mode](stage, lv.p, api);
}

const pct = (v) => (v >= 0.1 ? (v * 100).toFixed(0) : v >= 0.01 ? (v * 100).toFixed(1) : (v * 100).toFixed(2)) + ' %';

// power trace in dB against the average, newest on the right
function drawTrace(box, series, { thr = null, win = 1, ymin = -35, ymax = 10, colors = [COL.navy, COL.tealBright, COL.muted, COL.orange], bold = -1 } = {}) {
  const { ctx, w, h } = box;
  const { X, Y } = axes(ctx, w, h, { xmin: -win, xmax: 0, ymin, ymax, xlabel: 'time (s, now on the right)', ylabel: 'dB vs average' });
  if (thr != null) {
    ctx.fillStyle = 'rgba(255,107,53,0.10)';
    ctx.fillRect(X(-win), Y(thr), X(0) - X(-win), Y(ymin) - Y(thr));
    line(ctx, [[X(-win), Y(thr)], [X(0), Y(thr)]], { color: COL.orange, width: 2, dash: [5, 4] });
  }
  series.forEach((sr, k) => {
    line(ctx, sr.map(([t, v]) => [X(t), Y(Math.max(ymin, Math.min(ymax, v)))]), { color: colors[k % colors.length], width: k === bold ? 3 : 1.6 });
  });
}

function histogram(box, samples, { lo, hi, bins = 40, xlabel, pdf = null, color = COL.teal, xlog = false }) {
  const { ctx, w, h } = box;
  const bw = (hi - lo) / bins;
  const cnt = new Array(bins).fill(0);
  samples.forEach((s) => { const i = Math.floor((s - lo) / bw); if (i >= 0 && i < bins) cnt[i]++; });
  const dens = cnt.map((c) => c / Math.max(1, samples.length) / bw);
  let ymax = Math.max(0.05, ...dens) * 1.15;
  if (pdf) for (let i = 0; i <= 100; i++) ymax = Math.max(ymax, Math.min(pdf(lo + ((hi - lo) * i) / 100) * 1.05, ymax * 1.6));
  const { X, Y } = axes(ctx, w, h, { xmin: lo, xmax: hi, ymin: 0, ymax, xlabel, ylabel: 'how often', yticks: [] });
  dens.forEach((d, i) => { ctx.fillStyle = color; ctx.fillRect(X(lo + i * bw) + 1, Y(d), X(lo + (i + 1) * bw) - X(lo + i * bw) - 2, Y(0) - Y(d)); });
  if (pdf) {
    const pts = [];
    for (let i = 0; i <= 200; i++) { const x = lo + ((hi - lo) * i) / 200; pts.push([X(x), Y(Math.min(ymax, pdf(x)))]); }
    line(ctx, pts, { color: COL.orange, width: 3 });
  }
}

// ---------- 51: walk and collect samples ----------
function collect(stage, p, api) {
  const f = fadingProcess(p.seed || 51, { fd: p.fd || 4 });
  const hist = [], all = [];
  let t = 0, acc = 0, answer = null;
  const tk = ticker((dt) => {
    t += dt; acc += dt;
    while (acc >= 0.005) { acc -= 0.005; const v = db(f(t - acc).p); all.push(v); hist.push([t - acc, v]); }
    while (hist.length && hist[0][0] < t - 3) hist.shift();
    redraw();
  });
  const btn = button(api.controls, 'Start walking', () => { if (tk.running) { tk.stop(); btn.textContent = 'Keep walking'; } else { tk.start(); btn.textContent = 'Stop'; } }, 'btn btn-solid');
  sideQuiz(api.controls, p.quiz, (i) => { answer = i; report(); });
  const tb = canvasBox(stage, { ratio: 0.32, label: 'Signal strength as you walk (last 3 seconds)' });
  const hb = canvasBox(stage, { ratio: 0.36, label: 'All your samples, sorted by strength' });
  tb.draw = () => drawTrace(tb, [hist.map(([a, v]) => [a - t, v])], { win: 3 });
  hb.draw = () => histogram(hb, all, { lo: -35, hi: 10, bins: 45, xlabel: 'dB vs average' });
  let lastR = 0;
  function redraw() { tb.redraw(); if (all.length - lastR > 40) { lastR = all.length; hb.redraw(); report(); } }
  tb.redraw(); hb.redraw();
  function report() {
    api.readout('Samples collected', String(all.length));
    api.readout('Deepest fade', all.length ? `${Math.min(...all).toFixed(1)} dB` : '–');
    api.update({ samples: all.length, answered: answer != null, correct: answer === p.quiz.a });
  }
  report();
  return { destroy() { tk.stop(); tb.destroy(); hb.destroy(); } };
}

// ---------- 52: fade margin in Rayleigh fading ----------
function margin(stage, p, api) {
  const f = fadingProcess(p.seed || 52, { fd: p.fd || 10 });
  let M = p.start, t = 0;
  const hist = [];
  slider(api.controls, { label: 'Fade margin', min: 0, max: 25, step: 0.5, value: M, fmt: (v) => `${v.toFixed(1)} dB`, onInput: (v) => { M = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'The link breaks whenever the signal dips more than the margin below its average (the orange zone).'));
  const tb = canvasBox(stage, { ratio: 0.4, label: 'Signal strength over time with deep, sudden fades' });
  tb.draw = () => drawTrace(tb, [hist.map(([a, v]) => [a - t, v])], { thr: -M, win: 2 });
  const tk = ticker((dt) => { t += dt; for (let k = 0; k < 4; k++) { const tt = t - (dt * (3 - k)) / 4; hist.push([tt, db(f(tt).p)]); } while (hist[0][0] < t - 2) hist.shift(); tb.redraw(); });
  for (let k = 0; k < 400; k++) { t = k * 0.005; hist.push([t, db(f(t).p)]); }
  tk.start();
  function report() {
    const out = rayleighOutage(lin(M));
    api.readout('Time the link is broken', pct(out));
    api.readout('Margin', `${M.toFixed(1)} dB`);
    tb.redraw();
    api.update({ out, margin: M });
  }
  report();
  return { destroy() { tk.stop(); tb.destroy(); } };
}

// ---------- 53, 59: fit a distribution ----------
function kfit(stage, p, api) {
  const r = rng(p.seed || 53);
  const nak = p.dist === 'nakagami';
  const samples = [];
  for (let i = 0; i < 6000; i++) {
    if (nak) samples.push(gammaSample(r, p.target) / p.target);
    else {
      const K = lin(p.target), ph = 2 * Math.PI * r();
      const re = Math.sqrt(K / (K + 1)) * Math.cos(ph) + Math.sqrt(1 / (K + 1) / 2) * gauss(r);
      const im = Math.sqrt(K / (K + 1)) * Math.sin(ph) + Math.sqrt(1 / (K + 1) / 2) * gauss(r);
      samples.push(re * re + im * im);
    }
  }
  let v = p.start;
  const pdfRice = (x) => { const K = lin(v); if (x <= 0) return K > 0.01 ? 0 : K + 1; const z = 2 * Math.sqrt(K * (K + 1) * x); return (K + 1) * Math.exp(-K - (K + 1) * x + z) * besselI0s(z); };
  const pdfNak = (x) => (x <= 0 ? 0 : Math.exp(v * Math.log(v) + (v - 1) * Math.log(x) - v * x - lgamma(v)));
  if (nak) slider(api.controls, { label: 'Shape m', min: 0.5, max: 8, step: 0.1, value: v, fmt: (x) => x.toFixed(1), onInput: (x) => { v = x; report(); } });
  else slider(api.controls, { label: 'K-factor (direct path vs scattered)', min: -10, max: 15, step: 0.5, value: v, fmt: (x) => `${x.toFixed(1)} dB`, onInput: (x) => { v = x; report(); } });
  api.controls.append(el('p', { class: 'note' }, nak ? 'm = 1 is Rayleigh. Bigger m means milder fading.' : 'K far below 0 dB: no direct path, Rayleigh fading. K above 10 dB: a strong direct path, almost no fading.'));
  const hb = canvasBox(stage, { ratio: 0.5, label: 'Measured power samples (bars) and your model (orange line)' });
  hb.draw = () => histogram(hb, samples, { lo: 0, hi: 4, bins: 50, xlabel: 'power / average power', pdf: nak ? pdfNak : pdfRice });
  function report() {
    const err = Math.abs(v - p.target);
    api.readout('Your model', nak ? `m = ${v.toFixed(1)}` : `K = ${v.toFixed(1)} dB`);
    hb.redraw();
    api.update({ err, v });
  }
  report();
  return { destroy() { hb.destroy(); } };
}

// ---------- 54: average fade duration ----------
function afd(stage, p, api) {
  const f = fadingProcess(p.seed || 54, { fd: p.fd });
  const thr = p.thr;
  let t = 0, answer = null, inFade = false, fadeStart = 0, fades = 0, total = 0;
  const hist = [];
  const tb = canvasBox(stage, { ratio: 0.4, label: `Signal strength, ${p.fd} Hz Doppler. The orange line is ${thr} dB.` });
  tb.draw = () => drawTrace(tb, [hist.map(([a, v]) => [a - t, v])], { thr, win: 0.5 });
  const tk = ticker((dt) => {
    const steps = 20;
    for (let k = 0; k < steps; k++) {
      const tt = t + (dt * (k + 1)) / steps;
      const v = db(f(tt).p);
      hist.push([tt, v]);
      if (v < thr && !inFade) { inFade = true; fadeStart = tt; }
      if (v >= thr && inFade) { inFade = false; fades++; total += tt - fadeStart; }
    }
    t += dt;
    while (hist[0][0] < t - 0.5) hist.shift();
    tb.redraw();
    if (Math.random() < 0.2) report();
  });
  const btn = button(api.controls, 'Play', () => { if (tk.running) { tk.stop(); btn.textContent = 'Play'; } else { tk.start(); btn.textContent = 'Pause'; } }, 'btn');
  sideQuiz(api.controls, p.quiz, (i) => { answer = i; report(); });
  for (let k = 0; k < 400; k++) { t = k * 0.00125; hist.push([t, db(f(t).p)]); }
  function report() {
    api.readout('Fades counted', String(fades));
    if (fades) api.readout('Their average length', `${((total / fades) * 1000).toFixed(1)} ms`);
    api.update({ answered: answer != null, correct: answer === p.quiz.a, fades });
  }
  tb.redraw(); report();
  return { destroy() { tk.stop(); tb.destroy(); } };
}

// ---------- 56: antenna spacing ----------
function spacing(stage, p, api) {
  const f1 = fadingProcess(56, { fd: 6 }), f2 = fadingProcess(560, { fd: 6 });
  let d = p.start;
  slider(api.controls, { label: 'Antenna spacing', min: 0, max: 1.5, step: 0.01, value: d, fmt: (x) => `${x.toFixed(2)} λ (${(x * 12.5).toFixed(1)} cm at 2.4 GHz)`, onInput: (x) => { d = x; report(); } });
  const tb = canvasBox(stage, { ratio: 0.42, label: 'Antenna 1 (navy) and antenna 2 (teal) as you walk' });
  tb.draw = () => {
    const rho = besselJ0(2 * Math.PI * d);
    const a = [], b = [];
    for (let i = 0; i <= 600; i++) {
      const t = (i / 600) * 2;
      const h1 = f1(t), h2 = f2(t);
      const c = Math.sqrt(Math.max(0, 1 - rho * rho));
      const re = rho * h1.re + c * h2.re, im = rho * h1.im + c * h2.im;
      a.push([t - 2, db(h1.p)]); b.push([t - 2, db(re * re + im * im)]);
    }
    drawTrace(tb, [a, b], { win: 2, colors: [COL.navy, COL.teal] });
  };
  function report() {
    const c = besselJ0(2 * Math.PI * d) ** 2;
    api.readout('How alike the two fade (correlation)', c.toFixed(2));
    tb.redraw();
    api.update({ corr: c, d });
  }
  report();
  return { destroy() { tb.destroy(); } };
}

// ---------- 57, 58, 60: diversity ----------
function div(stage, p, api) {
  const fs = [0, 1, 2, 3].map((k) => fadingProcess(570 + k * 13, { fd: 5 }));
  const s = { N: p.N.value, comb: p.comb || 'sel', M: p.margin };
  slider(api.controls, { label: 'Receive antennas', min: p.N.min, max: p.N.max, step: 1, value: s.N, fmt: String, onInput: (v) => { s.N = v; report(); } });
  if (p.combs) choice(api.controls, { label: 'Combining', options: [{ value: 'sel', label: 'Pick the best' }, { value: 'mrc', label: 'Blend all (MRC)' }], value: s.comb, onChange: (v) => { s.comb = v; report(); } });
  if (p.marginCtl) slider(api.controls, { label: 'Fade margin (transmit power)', min: 0, max: 25, step: 0.5, value: s.M, fmt: (v) => `${v.toFixed(1)} dB`, onInput: (v) => { s.M = v; report(); } });
  else api.controls.append(el('p', { class: 'note' }, `Fade margin is fixed at ${p.margin} dB.`));
  if (p.cost) api.controls.append(el('p', { class: 'note' }, 'Cost: 1 point per dB of margin, plus 3 points for every antenna after the first.'));
  const tb = canvasBox(stage, { ratio: 0.42, label: 'Each antenna (thin lines) and what the receiver gets (thick navy)' });
  tb.draw = () => {
    const series = [];
    const comb = [];
    for (let i = 0; i <= 500; i++) {
      const t = (i / 500) * 3;
      const ps = fs.slice(0, s.N).map((f) => f(t).p);
      const c = s.comb === 'mrc' ? ps.reduce((a, b) => a + b, 0) : Math.max(...ps);
      comb.push([t - 3, db(c)]);
      ps.forEach((v, k) => { (series[k] = series[k] || []).push([t - 3, db(v)]); });
    }
    drawTrace(tb, [comb, ...(s.N > 1 ? series : [])], { thr: -s.M, win: 3, colors: [COL.navy, COL.tealBright, '#9FB8C8', '#B7C6A9', '#D7B89C'], bold: 0 });
  };
  function report() {
    const M = lin(s.M);
    const out = s.comb === 'mrc' ? mrcOutage(M, s.N) : selectionOutage(M, s.N);
    const cost = s.M + 3 * (s.N - 1);
    api.readout('Time the link is broken', pct(out));
    if (p.cost) api.readout('Cost', `${cost.toFixed(1)} points`);
    tb.redraw();
    api.update({ out, N: s.N, comb: s.comb, margin: s.M, cost });
  }
  report();
  return { destroy() { tb.destroy(); } };
}

// ---------- 68: drone altitude ----------
function drone(stage, p, api) {
  let hgt = p.start;
  const calc = (h) => {
    const d = Math.hypot(p.dist, h);
    const el = (Math.atan2(h, p.dist) * 180) / Math.PI;
    const Kdb = Math.min(p.kmax ?? 99, p.k0 + p.k1 * el);
    const Mdb = p.base - 20 * Math.log10(d / p.dist);
    return { d, el, Kdb, Mdb, out: ricianOutage(lin(Mdb), lin(Kdb)) };
  };
  const curve = [];
  for (let h = 10; h <= 400; h += 5) curve.push([h, calc(h).out]);
  slider(api.controls, { label: 'Drone altitude', min: 10, max: 400, step: 5, value: hgt, fmt: (v) => `${v} m`, onInput: (v) => { hgt = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `The ground station is ${p.dist} m away horizontally. Higher means a clearer view (less fading) but a longer path (weaker signal).`));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Time the link is broken at each altitude' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 10, xmax: 400, ymin: 1e-4, ymax: 1, ylog: true, xlabel: 'altitude (m)', ylabel: 'outage', yfmt: (v) => (v * 100) + '%' });
    line(ctx, curve.map(([a, o]) => [X(a), Y(Math.max(1e-4, o))]), { color: COL.navy, width: 2 });
    const c = calc(hgt);
    dot(ctx, X(hgt), Y(Math.max(1e-4, c.out)), 7, COL.orange, COL.navy);
  };
  function report() {
    const c = calc(hgt);
    api.readout('View angle', `${c.el.toFixed(0)}°`);
    api.readout('Direct path strength (K)', `${c.Kdb.toFixed(1)} dB`);
    api.readout('Margin left after distance', `${c.Mdb.toFixed(1)} dB`);
    api.readout('Time the link is broken', pct(c.out));
    box.redraw();
    api.update({ out: c.out, h: hgt });
  }
  report();
  return { destroy() { box.destroy(); } };
}

const MODES = { collect, margin, kfit, afd, spacing, div, drone };
