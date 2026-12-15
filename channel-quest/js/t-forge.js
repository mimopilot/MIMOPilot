// Template: tools that fight the channel (World 8).
// Modes: grid, lsmmse, interp, eq, alamouti, beam, modes, mumimo.
import { el, slider, choice, button, canvasBox, axes, line, dot, label, draggable, COL, fmtNum } from './ui.js';
import { db, lin, rng, gauss, berTheory, mrcOutage, rayleighOutage, cx, cmul, cadd, cconj, cabs2, cinv } from './core.js';

export function mount(stage, lv, api) { return MODES[lv.p.mode](stage, lv.p, api); }
const pct = (v) => (v >= 0.1 ? (v * 100).toFixed(0) : v >= 0.01 ? (v * 100).toFixed(1) : (v * 100).toFixed(2)) + ' %';

// ---------- 81: pilot grid ----------
export function gridChannel(p) {
  const K = p.K, Nt = p.Nt;
  const H = [];
  for (let k = 0; k < K; k++) { H.push([]); for (let n = 0; n < Nt; n++) {
    let re = 0, im = 0;
    for (const [tau, a, fd, ph] of p.paths) { const w = -2 * Math.PI * k * p.df * tau + 2 * Math.PI * fd * n * p.ts + ph; re += a * Math.cos(w); im += a * Math.sin(w); }
    H[k].push({ re, im });
  } }
  return H;
}
export function gridEstimate(p, H, pilots, seed = 81) {
  const r = rng(seed);
  const sd = Math.sqrt(1 / lin(p.snr) / 2);
  const obs = pilots.map(([k, n]) => ({ k, n, re: H[k][n].re + sd * gauss(r), im: H[k][n].im + sd * gauss(r) }));
  let se = 0, cnt = 0;
  const E = [];
  for (let k = 0; k < p.K; k++) { E.push([]); for (let n = 0; n < p.Nt; n++) {
    let re = 0, im = 0, ws = 0;
    if (obs.length) {
      const near = obs.map((o) => ({ o, d: Math.hypot((o.k - k) / p.kScale, (o.n - n) / p.nScale) })).sort((a, b) => a.d - b.d).slice(0, 3);
      if (near[0].d < 1e-9) { re = near[0].o.re; im = near[0].o.im; ws = 1; }
      else for (const { o, d } of near) { const w = 1 / (d * d); re += w * o.re; im += w * o.im; ws += w; }
    }
    const e = ws ? { re: re / ws, im: im / ws } : { re: 0, im: 0 };
    E[k].push(e);
    se += (e.re - H[k][n].re) ** 2 + (e.im - H[k][n].im) ** 2; cnt++;
  } }
  return { E, mse: se / cnt };
}
function grid(stage, p, api) {
  const H = gridChannel(p);
  const on = new Set();
  const key = (k, n) => `${k},${n}`;
  api.controls.append(el('p', { class: 'note' }, `Click squares to place pilots. ${p.K} subcarriers (rows) by ${p.Nt} symbols (columns). The receiver fills the gaps from the nearest pilots.`));
  button(api.controls, 'Clear pilots', () => { on.clear(); report(); });
  const row = el('div', { class: 'stage-row' });
  stage.append(row);
  const gb = canvasBox(row, { ratio: p.K / p.Nt, label: 'Real channel strength; your pilots are the dark squares' });
  const eb = canvasBox(row, { ratio: p.K / p.Nt, label: 'Error of the receiver’s guess (darker = worse)' });
  let est = null;
  const cell = (b) => ({ cw: b.w / p.Nt, ch: b.h / p.K });
  gb.draw = () => {
    const { ctx } = gb; const { cw, ch } = cell(gb);
    for (let k = 0; k < p.K; k++) for (let n = 0; n < p.Nt; n++) {
      const v = Math.min(1, Math.sqrt(cabs2(H[k][n])) / 2);
      ctx.fillStyle = `rgba(15,163,177,${0.12 + 0.85 * v})`;
      ctx.fillRect(n * cw + 1, k * ch + 1, cw - 2, ch - 2);
      if (on.has(key(k, n))) { ctx.fillStyle = COL.navy; ctx.fillRect(n * cw + cw * 0.2, k * ch + ch * 0.2, cw * 0.6, ch * 0.6); }
    }
  };
  eb.draw = () => {
    const { ctx } = eb; const { cw, ch } = cell(eb);
    for (let k = 0; k < p.K; k++) for (let n = 0; n < p.Nt; n++) {
      const e = est ? (est.E[k][n].re - H[k][n].re) ** 2 + (est.E[k][n].im - H[k][n].im) ** 2 : 1;
      ctx.fillStyle = `rgba(255,107,53,${Math.min(0.95, 0.05 + e)})`;
      ctx.fillRect(n * cw + 1, k * ch + 1, cw - 2, ch - 2);
    }
  };
  gb.cv.classList.add('drag-area');
  gb.cv.addEventListener('pointerdown', (e) => {
    const q = gb.pos(e); const { cw, ch } = cell(gb);
    const n = Math.floor(q.x / cw), k = Math.floor(q.y / ch);
    if (k < 0 || k >= p.K || n < 0 || n >= p.Nt) return;
    const kk = key(k, n);
    if (on.has(kk)) on.delete(kk); else on.add(kk);
    report();
  });
  function report() {
    const pil = [...on].map((s) => s.split(',').map(Number));
    est = gridEstimate(p, H, pil);
    api.readout('Pilots', `${pil.length} of ${p.K * p.Nt} squares (${((pil.length / (p.K * p.Nt)) * 100).toFixed(0)} %)`);
    api.readout('Guess error (MSE)', pil.length ? est.mse.toFixed(3) : 'no pilots yet');
    gb.redraw(); eb.redraw();
    api.update({ mse: pil.length ? est.mse : 9, pilots: pil.length });
  }
  report();
  return { destroy() { gb.destroy(); eb.destroy(); } };
}

// ---------- 82: LS vs MMSE ----------
function lsmmse(stage, p, api) {
  const s = { est: 'LS', R: 1 };
  choice(api.controls, { label: 'Estimator', options: ['LS', 'MMSE'], value: s.est, onChange: (v) => { s.est = v; report(); } });
  slider(api.controls, { label: 'Pilots averaged', min: 1, max: 8, step: 1, value: 1, fmt: String, onInput: (v) => { s.R = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `Pilots arrive ${p.snr} dB above the noise. LS trusts the pilots only. MMSE also uses what it knows about the channel on average, and leans towards it when pilots are noisy.`));
  const mse = (e, R) => { const g = lin(p.snr) * R; return e === 'LS' ? 1 / g : 1 / (1 + g); };
  const box = canvasBox(stage, { ratio: 0.45, label: 'Estimate error for each number of pilots: LS (navy) and MMSE (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0.5, xmax: 8.5, ymin: 0, ymax: 1.1, xticks: [1, 2, 3, 4, 5, 6, 7, 8], xlabel: 'pilots averaged', ylabel: 'MSE' });
    for (let R = 1; R <= 8; R++) {
      ctx.fillStyle = s.est === 'LS' && R === s.R ? COL.orange : COL.navy; ctx.fillRect(X(R) - 14, Y(Math.min(1.1, mse('LS', R))), 12, Y(0) - Y(Math.min(1.1, mse('LS', R))));
      ctx.fillStyle = s.est === 'MMSE' && R === s.R ? COL.orange : COL.teal; ctx.fillRect(X(R) + 2, Y(mse('MMSE', R)), 12, Y(0) - Y(mse('MMSE', R)));
    }
    line(ctx, [[X(0.5), Y(p.target)], [X(8.5), Y(p.target)]], { color: COL.orange, width: 1, dash: [4, 4] });
  };
  function report() { const m = mse(s.est, s.R); api.readout('Estimate error (MSE)', m.toFixed(3)); box.redraw(); api.update({ mse: m, R: s.R, est: s.est }); }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 83: interpolation between pilots ----------
export function interpMse(p, D, method) {
  const K = p.K;
  const H = [];
  for (let k = 0; k < K; k++) { let re = 0, im = 0; for (const [tau, a] of p.paths) { const w = -2 * Math.PI * k * p.df * tau; re += a * Math.cos(w); im += a * Math.sin(w); } H.push({ re, im }); }
  const piv = []; for (let k = 0; k < K; k += D) piv.push(k); if (piv[piv.length - 1] !== K - 1) piv.push(K - 1);
  const E = H.map((_, k) => {
    let i = 0; while (i < piv.length - 2 && piv[i + 1] <= k) i++;
    const a = piv[i], b = piv[i + 1];
    if (method === 'hold') return k - a <= b - k ? H[a] : H[b];
    const x = b === a ? 0 : (k - a) / (b - a);
    return { re: H[a].re * (1 - x) + H[b].re * x, im: H[a].im * (1 - x) + H[b].im * x };
  });
  const mse = H.reduce((s, h, k) => s + (h.re - E[k].re) ** 2 + (h.im - E[k].im) ** 2, 0) / K;
  return { H, E, piv, mse, ovh: piv.length / K };
}
function interp(stage, p, api) {
  const s = { D: 12, m: 'hold' };
  slider(api.controls, { label: 'Pilot every … subcarriers', min: 1, max: 16, step: 1, value: s.D, fmt: String, onInput: (v) => { s.D = v; report(); } });
  choice(api.controls, { label: 'Fill the gaps by', options: [{ value: 'hold', label: 'Copying the nearest' }, { value: 'linear', label: 'Straight lines' }], value: s.m, onChange: (v) => { s.m = v; report(); } });
  const box = canvasBox(stage, { ratio: 0.42, label: 'Channel across frequency (navy, real part) and the receiver’s guess (orange)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const r = interpMse(p, s.D, s.m);
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: p.K - 1, ymin: -2.2, ymax: 2.2, xlabel: 'subcarrier', ylabel: 'channel' });
    line(ctx, r.H.map((q, k) => [X(k), Y(q.re)]), { color: COL.navy, width: 2 });
    line(ctx, r.E.map((q, k) => [X(k), Y(q.re)]), { color: COL.orange, width: 2 });
    r.piv.forEach((k) => dot(ctx, X(k), Y(r.H[k].re), 4, COL.orange));
  };
  function report() { const r = interpMse(p, s.D, s.m); api.readout('Guess error (MSE)', r.mse.toFixed(3)); api.readout('Subcarriers used for pilots', `${(r.ovh * 100).toFixed(0)} %`); box.redraw(); api.update({ mse: r.mse, ovh: r.ovh, D: s.D }); }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 84, 85: equalizers ----------
export function eqModel(p, snrDb, eq) {
  const g = lin(snrDb);
  const H2 = [];
  for (let i = 0; i < 128; i++) { const f = i / 128; let re = 0, im = 0; for (const [d, a] of p.taps) { re += a * Math.cos(-2 * Math.PI * f * d); im += a * Math.sin(-2 * Math.PI * f * d); } H2.push(re * re + im * im); }
  let sinr;
  if (eq === 'ZF') sinr = g / (H2.reduce((s, x) => s + 1 / Math.max(x, 1e-6), 0) / H2.length);
  else sinr = 1 / (H2.reduce((s, x) => s + 1 / (1 + g * x), 0) / H2.length) - 1;
  return { H2, sinr: db(sinr), ber: berTheory('QPSK', db(sinr)) };
}
function eq(stage, p, api) {
  const s = { snr: p.power.value, eq: 'ZF' };
  slider(api.controls, { label: 'Signal to noise (transmit power)', min: p.power.min, max: p.power.max, step: 1, value: s.snr, fmt: (v) => `${v} dB`, onInput: (v) => { s.snr = v; report(); } });
  if (p.eqs.length > 1) choice(api.controls, { label: 'Equalizer', options: p.eqs, value: s.eq, onChange: (v) => { s.eq = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'Zero-forcing divides by the channel at every frequency. Where the channel is weak it boosts the noise too. MMSE holds back where that would happen.'));
  const box = canvasBox(stage, { ratio: 0.45, label: 'Channel strength across the band (navy) and how much the equalizer lifts the noise there (orange)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const m = eqModel(p, s.snr, s.eq);
    const g = lin(s.snr);
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 1, ymin: -30, ymax: 30, xlabel: 'frequency (fraction of the band)', ylabel: 'dB' });
    line(ctx, m.H2.map((x, i) => [X(i / 128), Y(Math.max(-30, db(x)))]), { color: COL.navy, width: 2 });
    const boost = m.H2.map((x) => (s.eq === 'ZF' ? -db(x) : db(x / (x + 1 / g) ** 2)));
    line(ctx, boost.map((v, i) => [X(i / 128), Y(Math.max(-30, Math.min(30, v)))]), { color: COL.orange, width: 2 });
  };
  function report() { const m = eqModel(p, s.snr, s.eq); api.readout('After the equalizer', `${m.sinr.toFixed(1)} dB`); api.readout('Bit errors', m.ber < 1e-9 ? 'none seen' : m.ber.toExponential(1)); box.redraw(); api.update({ ber: m.ber, snr: s.snr, eq: s.eq }); }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 86: Alamouti ----------
function alamouti(stage, p, api) {
  const s = { sc: 'single', M: p.start };
  const out = (sc, M) => (sc === 'single' ? rayleighOutage(lin(M)) : sc === 'alamouti' ? mrcOutage(lin(M) / 2, 2) : mrcOutage(lin(M), 2));
  const names = { single: 'One antenna', alamouti: 'Two antennas, Alamouti' };
  choice(api.controls, { label: 'Base station sends with', options: Object.keys(names).map((k) => ({ value: k, label: names[k] })), value: s.sc, onChange: (v) => { s.sc = v; report(); } });
  slider(api.controls, { label: 'Total transmit power (margin)', min: 0, max: 30, step: 0.5, value: s.M, fmt: (v) => `${v.toFixed(1)} dB`, onInput: (v) => { s.M = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'Alamouti splits the same total power over two antennas and sends each symbol twice in a clever pattern, so the phone gets two independent looks with one antenna.'));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Time the link is broken against power: one antenna (navy), Alamouti (teal)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: 30, ymin: 1e-4, ymax: 1, ylog: true, xlabel: 'margin (dB)', ylabel: 'outage', yfmt: (v) => v * 100 + '%' });
    ['single', 'alamouti'].forEach((sc, i) => { const a = []; for (let x = 0; x <= 30; x += 0.25) a.push([X(x), Y(Math.max(1e-4, out(sc, x)))]); line(ctx, a, { color: [COL.navy, COL.teal][i], width: 2.5 }); });
    dot(ctx, X(s.M), Y(Math.max(1e-4, out(s.sc, s.M))), 7, COL.orange, COL.navy);
  };
  function report() { const o = out(s.sc, s.M); api.readout('Time the link is broken', pct(o)); box.redraw(); api.update({ out: o, M: s.M, sc: s.sc }); }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 87: beam steering ----------
export const arrayGain = (N, steer, ang) => {
  const u = Math.PI * (Math.sin((ang * Math.PI) / 180) - Math.sin((steer * Math.PI) / 180));
  let re = 0, im = 0;
  for (let n = 0; n < N; n++) { re += Math.cos(n * u); im += Math.sin(n * u); }
  return (re * re + im * im) / N;
};
function beam(stage, p, api) {
  const s = { N: 2, st: 0 };
  slider(api.controls, { label: 'Antennas in the array', min: 1, max: 16, step: 1, value: s.N, fmt: String, onInput: (v) => { s.N = v; report(); } });
  slider(api.controls, { label: 'Steer the beam to', min: -90, max: 90, step: 1, value: s.st, fmt: (v) => `${v}°`, onInput: (v) => { s.st = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `Your user is at ${p.user}°. Someone else is at ${p.victim}° and should hear as little as possible.`));
  const box = canvasBox(stage, { ratio: 0.6, label: 'Beam pattern seen from above (gain in dB)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const cx = w / 2, cy = h - 16, R = Math.min(w / 2, h) - 24;
    ctx.strokeStyle = COL.rule;
    [1, 0.66, 0.33].forEach((f) => { ctx.beginPath(); ctx.arc(cx, cy, R * f, Math.PI, 2 * Math.PI); ctx.stroke(); });
    const rad = (g) => R * Math.max(0, (db(Math.max(g, 1e-4)) + 20) / (20 + 12.1));
    const pts = [];
    for (let a = -90; a <= 90; a += 0.5) { const r = rad(arrayGain(s.N, s.st, a)); pts.push([cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)]); }
    ctx.fillStyle = 'rgba(15,163,177,0.25)'; ctx.beginPath(); ctx.moveTo(cx, cy); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); ctx.fill();
    line(ctx, pts, { color: COL.tealText, width: 2 });
    [[p.user, COL.navy, 'your user'], [p.victim, COL.orange, 'the other person']].forEach(([a, c, t]) => {
      const x = cx + R * Math.sin((a * Math.PI) / 180), y = cy - R * Math.cos((a * Math.PI) / 180);
      dot(ctx, x, y, 7, c); label(ctx, t, x, y - 10, { align: 'center', size: 11, color: c, weight: 600 });
    });
  };
  function report() {
    const gu = db(arrayGain(s.N, s.st, p.user)), gv = db(Math.max(1e-6, arrayGain(s.N, s.st, p.victim)));
    api.readout('Gain towards your user', `${gu.toFixed(1)} dB`);
    api.readout('Gain towards the other person', `${gv.toFixed(1)} dB`);
    box.redraw();
    api.update({ gu, gv, N: s.N });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 88: diversity or multiplexing ----------
function modes(stage, p, api) {
  const pick = p.users.map(() => 'div');
  const rate = (m, snr) => (m === 'div' ? Math.log2(1 + 2 * lin(snr)) : 2 * Math.log2(1 + lin(snr) / 2));
  p.users.forEach((u, i) => choice(api.controls, { label: `${u.name} (${u.snr} dB)`, options: [{ value: 'div', label: 'Diversity' }, { value: 'sm', label: 'Two streams' }], value: 'div', onChange: (v) => { pick[i] = v; report(); } }));
  api.controls.append(el('p', { class: 'note' }, 'Two antennas at each end. Diversity sends one stream as safely as possible. Two streams double the lanes but split the power between them.'));
  const box = canvasBox(stage, { ratio: 0.45, label: 'Rate with diversity (navy) and two streams (teal); dots are the users' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: -5, xmax: 35, ymin: 0, ymax: 22, xlabel: 'signal to noise (dB)', ylabel: 'bits/s/Hz' });
    ['div', 'sm'].forEach((m, i) => { const a = []; for (let x = -5; x <= 35; x += 0.5) a.push([X(x), Y(rate(m, x))]); line(ctx, a, { color: [COL.navy, COL.teal][i], width: 2.5 }); });
    p.users.forEach((u, i) => { dot(ctx, X(u.snr), Y(rate(pick[i], u.snr)), 7, COL.orange, COL.navy); label(ctx, u.name, X(u.snr), Y(rate(pick[i], u.snr)) - 12, { align: 'center', size: 11 }); });
  };
  function report() {
    let best = 0, tot = 0;
    p.users.forEach((u, i) => { const r = rate(pick[i], u.snr); tot += r; if (r >= Math.max(rate('div', u.snr), rate('sm', u.snr)) - 1e-9) best++; });
    api.readout('Users on their best mode', `${best} of ${p.users.length}`);
    api.readout('Total rate', `${tot.toFixed(1)} bits/s/Hz`);
    box.redraw();
    api.update({ best, tot });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 89: multi-user MIMO ----------
export function zfRates(p, sel) {
  const N = p.N, g = lin(p.snr);
  if (!sel.length || sel.length > N) return { rates: [], sum: 0, ok: sel.length <= N };
  const Hm = sel.map((i) => Array.from({ length: N }, (_, n) => { const u = Math.PI * n * Math.sin((p.users[i].ang * Math.PI) / 180); return cx(Math.cos(u), Math.sin(u)); }));
  const G = Hm.map((a) => Hm.map((b) => a.reduce((s, v, n) => cadd(s, cmul(v, cconj(b[n]))), cx(0))));
  const Gi = cinv(G);
  if (!Gi) return { rates: sel.map(() => 0), sum: 0, ok: true };
  const rates = sel.map((_, k) => Math.log2(1 + g / sel.length / Math.max(1e-9, Gi[k][k].re)));
  return { rates, sum: rates.reduce((a, b) => a + b, 0), ok: true };
}
function mumimo(stage, p, api) {
  const sel = new Set();
  const row = el('div', { class: 'btn-row tight' });
  p.users.forEach((u, i) => {
    const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: `${u.name} (${u.ang}°)` });
    b.addEventListener('click', () => { if (sel.has(i)) sel.delete(i); else sel.add(i); b.setAttribute('aria-pressed', String(sel.has(i))); report(); });
    row.append(b);
  });
  api.controls.append(el('p', { class: 'note' }, `The base station has ${p.N} antennas, so it can serve up to ${p.N} people at once in the same band. Pick who to serve together. People in nearly the same direction are hard to separate.`), row);
  const box = canvasBox(stage, { ratio: 0.55, label: 'Users seen from the base station; served users in teal with their rate' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const cx0 = w / 2, cy = h - 16, R = Math.min(w / 2, h) - 30;
    ctx.strokeStyle = COL.rule; ctx.beginPath(); ctx.arc(cx0, cy, R, Math.PI, 2 * Math.PI); ctx.stroke();
    const z = zfRates(p, [...sel]);
    const list = [...sel];
    p.users.forEach((u, i) => {
      const x = cx0 + R * Math.sin((u.ang * Math.PI) / 180), y = cy - R * Math.cos((u.ang * Math.PI) / 180);
      line(ctx, [[cx0, cy], [x, y]], { color: sel.has(i) ? COL.teal : COL.rule, width: sel.has(i) ? 2 : 1 });
      dot(ctx, x, y, 8, sel.has(i) ? COL.teal : COL.white, COL.navy);
      const k = list.indexOf(i);
      label(ctx, u.name + (k >= 0 && z.rates.length ? ` ${z.rates[k].toFixed(1)}` : ''), x, y - 12, { align: 'center', size: 11, weight: 600 });
    });
    ctx.fillStyle = COL.navy; ctx.fillRect(cx0 - 20, cy - 6, 40, 8);
  };
  function report() {
    const z = zfRates(p, [...sel]);
    api.readout('People served', String(sel.size));
    api.readout('Total rate', z.ok ? `${z.sum.toFixed(1)} bits/s/Hz` : `too many (max ${p.N})`);
    box.redraw();
    api.update({ sum: z.ok ? z.sum : 0, n: sel.size });
  }
  report();
  return { destroy() { box.destroy(); } };
}

const MODES = { grid, lsmmse, interp, eq, alamouti, beam, modes, mumimo };
