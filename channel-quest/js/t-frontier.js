// Template: the 6G frontier (World 9). Modes: blockage, ris, dd, otfs, afdm, isac, odyssey.
import { el, slider, choice, button, canvasBox, axes, line, dot, label, draggable, COL, fmtNum, ticker } from './ui.js';
import { db, lin, rng, gauss, berTheory, C0, noiseDbm, segIntersect, MODS } from './core.js';

export function mount(stage, lv, api) { return MODES[lv.p.mode](stage, lv.p, api); }

// ---------- 94: blocked mmWave beam ----------
function blockage(stage, p, api) {
  const r = rng(p.seed || 94);
  const blocks = [];
  for (let t = 2; t < p.T; ) { const len = 1.2 + 2.5 * r(); blocks.push([t, t + len]); t += len + 2 + 5 * r(); }
  const blocked = (t) => blocks.some(([a, b]) => t >= a && t < b);
  let beam = 'los', t = 0, done = false, bits = 0, best = 0;
  const hist = [];
  choice(api.controls, { label: 'Beam', options: [{ value: 'los', label: 'Straight at the user' }, { value: 'ref', label: 'Off the glass building' }], value: beam, onChange: (v) => { beam = v; } });
  const start = button(api.controls, 'Start', () => {
    if (done) { t = 0; bits = 0; best = 0; hist.length = 0; done = false; }
    if (tk.running) { tk.stop(); start.textContent = 'Resume'; } else { tk.start(); start.textContent = 'Pause'; }
  }, 'btn btn-solid');
  api.controls.append(el('p', { class: 'note' }, `The direct beam gives ${p.los} dB but buses keep driving through it (then ${p.blockedDb} dB). The reflected beam is steady at ${p.ref} dB.`));
  const snr = (bm, tt) => (bm === 'los' ? (blocked(tt) ? p.blockedDb : p.los) : p.ref);
  const rate = (s) => (s >= 0 ? Math.log2(1 + lin(s)) : 0);
  const box = canvasBox(stage, { ratio: 0.4, label: 'Signal to noise on your beam (navy). Grey bands: a bus was in the way.' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: p.T, ymin: -15, ymax: 30, xlabel: 'time (s)', ylabel: 'SNR (dB)' });
    blocks.forEach(([a, b]) => { if (a < t) { ctx.fillStyle = 'rgba(94,94,107,0.18)'; ctx.fillRect(X(a), Y(30), X(Math.min(b, t)) - X(a), Y(-15) - Y(30)); } });
    line(ctx, hist.map(([a, v]) => [X(a), Y(v)]), { color: COL.navy, width: 2 });
  };
  const tk = ticker((dt) => {
    t += dt;
    const s = snr(beam, t);
    hist.push([t, s]);
    bits += rate(s) * dt; best += Math.max(rate(snr('los', t)), rate(snr('ref', t))) * dt;
    if (t >= p.T) { done = true; tk.stop(); start.textContent = 'Play again'; }
    report(s);
  });
  function report(s) {
    api.readout('Time', `${Math.min(t, p.T).toFixed(1)} / ${p.T} s`);
    api.readout('Data delivered', `${((bits / Math.max(best, 1e-9)) * 100).toFixed(0)} % of the best possible`);
    box.redraw();
    if (s != null) api.sound(lin(s) / (1 + lin(s)));
    api.update({ done, eff: bits / Math.max(best, 1e-9) });
  }
  report(null);
  return { destroy() { tk.stop(); box.destroy(); } };
}

// ---------- 95: reconfigurable intelligent surface ----------
export function risModel(p, s) {
  const lam = C0 / (p.f * 1e9);
  const pos = { x: p.wall.x1 + (p.wall.x2 - p.wall.x1) * s.pos, y: p.wall.y1 + (p.wall.y2 - p.wall.y1) * s.pos };
  const d1 = Math.hypot(pos.x - p.bs.x, pos.y - p.bs.y), d2 = Math.hypot(pos.x - p.ue.x, pos.y - p.ue.y);
  const see = (a, b) => !p.blocks.some(([x0, y0, x1, y1]) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some(([a1, b1, a2, b2]) => segIntersect(a.x, a.y, b.x, b.y, a1, b1, a2, b2)));
  const vis = see(p.bs, pos) && see(pos, p.ue);
  const A = (lam / 2) ** 2;
  const g = vis ? db((s.N * A) ** 2 / ((4 * Math.PI) ** 2 * d1 * d1 * d2 * d2)) : -300;
  const snr = p.pt + p.gains + g - noiseDbm(p.bw * 1e6, 7);
  return { pos, d1, d2, vis, snr };
}
function ris(stage, p, api) {
  const s = { pos: p.start, N: p.N.value };
  slider(api.controls, { label: 'Surface position along the wall', min: 0, max: 1, step: 0.01, value: s.pos, fmt: (v) => `${(v * 100).toFixed(0)} %`, onInput: (v) => { s.pos = v; report(); } });
  slider(api.controls, { label: 'Surface elements', min: Math.log2(p.N.min), max: Math.log2(p.N.max), step: 1, value: Math.log2(s.N), fmt: (v) => `${Math.pow(2, v)} (${Math.round(Math.sqrt(Math.pow(2, v)))} × ${Math.round(Math.sqrt(Math.pow(2, v)))})`, onInput: (v) => { s.N = Math.pow(2, v); report(); } });
  api.controls.append(el('p', { class: 'note' }, `A smart surface on the wall reflects the ${p.f} GHz beam towards the user. It must see both the base station and the user. Every doubling of elements adds 6 dB, but costs money.`));
  const box = canvasBox(stage, { ratio: p.size[1] / p.size[0], label: 'Seen from above. Grey blocks are buildings; the teal line is the wall you can use.' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const k = Math.min(w / p.size[0], h / p.size[1]);
    const P = (q) => [q.x * k, q.y * k];
    ctx.fillStyle = '#F3F5F9'; ctx.fillRect(0, 0, p.size[0] * k, p.size[1] * k);
    p.blocks.forEach(([x0, y0, x1, y1]) => { ctx.fillStyle = '#B9C0CC'; ctx.fillRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k); });
    line(ctx, [P({ x: p.wall.x1, y: p.wall.y1 }), P({ x: p.wall.x2, y: p.wall.y2 })], { color: COL.teal, width: 5 });
    const m = risModel(p, s);
    const c = m.vis ? COL.teal : COL.orange;
    line(ctx, [P(p.bs), P(m.pos), P(p.ue)], { color: c, width: 2, dash: m.vis ? null : [5, 5] });
    const [bx, by] = P(p.bs); ctx.fillStyle = COL.navy; ctx.beginPath(); ctx.moveTo(bx, by - 12); ctx.lineTo(bx - 9, by + 8); ctx.lineTo(bx + 9, by + 8); ctx.fill();
    const [ux, uy] = P(p.ue); dot(ctx, ux, uy, 8, COL.white, COL.navy);
    const [rx, ry] = P(m.pos); ctx.fillStyle = COL.navy2; ctx.fillRect(rx - 7, ry - 7, 14, 14);
  };
  function report() {
    const m = risModel(p, s);
    api.readout('Surface sees both ends', m.vis ? 'yes' : 'no');
    api.readout('Signal to noise at the user', m.vis ? `${m.snr.toFixed(1)} dB` : 'nothing arrives');
    box.redraw();
    api.update({ snr: m.vis ? m.snr : -99, N: s.N });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 96: delay-Doppler map ----------
function dd(stage, p, api) {
  const lam = C0 / (p.fc * 1e9);
  const truth = p.cars.map((c) => ({ tau: (c.d / C0) * 1e9, nu: c.v / lam }));
  const marks = p.cars.map((c, i) => ({ tau: 100 + 60 * i, nu: 0, i }));
  api.controls.append(el('p', { class: 'note' }, `Carrier ${p.fc} GHz. Delay = distance / speed of light. Doppler = speed / wavelength (${(lam * 100).toFixed(1)} cm). Positive means coming towards you.`));
  api.controls.append(el('ul', { class: 'note' }, p.cars.map((c) => el('li', {}, `${c.name}: ${c.d} m away, ${c.v >= 0 ? 'coming towards you' : 'driving away'} at ${Math.abs(c.v)} m/s`))));
  const box = canvasBox(stage, { ratio: 0.6, label: 'Drag each car marker to where its echo lands on the delay-Doppler map' });
  const lim = p.lim;
  let ax = null;
  box.draw = () => {
    const { ctx, w, h } = box;
    ax = axes(ctx, w, h, { xmin: 0, xmax: lim.tau, ymin: -lim.nu, ymax: lim.nu, xlabel: 'delay (ns)', ylabel: 'Doppler (Hz)' });
    marks.forEach((m) => {
      const ok = hit(m);
      dot(ctx, ax.X(m.tau), ax.Y(m.nu), 10, ok ? COL.teal : COL.white, COL.navy);
      label(ctx, p.cars[m.i].name, ax.X(m.tau), ax.Y(m.nu) + 4, { align: 'center', size: 10, weight: 700, color: ok ? COL.white : COL.navy });
    });
  };
  const hit = (m) => Math.abs(m.tau - truth[m.i].tau) <= lim.tau * 0.04 && Math.abs(m.nu - truth[m.i].nu) <= lim.nu * 0.08;
  draggable(box, {
    pick: (e) => { let b = null, bd = 22; marks.forEach((m) => { const d = Math.hypot(ax.X(m.tau) - e.x, ax.Y(m.nu) - e.y); if (d < bd) { bd = d; b = m; } }); return b; },
    move: (m, e) => {
      const { w, h } = box; const M = ax.m;
      m.tau = Math.max(0, Math.min(lim.tau, ((e.x - M.l) / (w - M.l - M.r)) * lim.tau));
      m.nu = Math.max(-lim.nu, Math.min(lim.nu, lim.nu - ((e.y - M.t) / (h - M.t - M.b)) * 2 * lim.nu));
      report();
    },
  });
  function report() {
    const n = marks.filter(hit).length;
    api.readout('Cars placed correctly', `${n} of ${marks.length}`);
    box.redraw();
    api.update({ n });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 97: OTFS vs OFDM ----------
export function otfsBer(p, s) {
  const fd = ((p.speed / 3.6) * p.fc * 1e9) / C0;
  const sir = db(3 / Math.pow((Math.PI * fd) / (p.scs * 1e3), 2));
  if (s.wf === 'OFDM') {
    const g = lin(-db(1 / lin(s.snr) + 1 / lin(sir)));
    return { ber: 0.5 * (1 - Math.sqrt(g / (2 + g))), fd, sir };
  }
  // OTFS spreads each symbol over all paths: close to AWGN with a small loss
  return { ber: berTheory('QPSK', s.snr - p.loss), fd, sir };
}
function otfs(stage, p, api) {
  const s = { wf: 'OFDM', snr: p.power.value };
  choice(api.controls, { label: 'Waveform', options: ['OFDM', 'OTFS'], value: s.wf, onChange: (v) => { s.wf = v; report(); } });
  slider(api.controls, { label: 'Signal to noise (power)', min: p.power.min, max: p.power.max, step: 1, value: s.snr, fmt: (v) => `${v} dB`, onInput: (v) => { s.snr = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `The train runs at ${p.speed} km/h, ${p.fc} GHz, with ${p.paths} strong echo paths. OFDM sees each subcarrier fade on its own and leak into its neighbours. OTFS places data in the delay-Doppler domain, where every symbol rides on all the paths.`));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Bit errors against power: OFDM (navy) and OTFS (teal) at this speed' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: p.power.min, xmax: p.power.max, ymin: 1e-6, ymax: 0.5, ylog: true, xlabel: 'signal to noise (dB)', ylabel: 'bit error rate' });
    ['OFDM', 'OTFS'].forEach((wf, i) => { const a = []; for (let x = p.power.min; x <= p.power.max; x += 0.5) a.push([X(x), Y(Math.max(1e-6, otfsBer(p, { wf, snr: x }).ber))]); line(ctx, a, { color: [COL.navy, COL.teal][i], width: 2.5 }); });
    dot(ctx, X(s.snr), Y(Math.max(1e-6, otfsBer(p, s).ber)), 7, COL.orange, COL.navy);
  };
  function report() { const r = otfsBer(p, s); api.readout('Bit errors', r.ber < 1e-9 ? 'none seen' : r.ber.toExponential(1)); if (api.engineer) api.readout('Doppler', `${r.fd.toFixed(0)} Hz`); box.redraw(); api.update({ ber: r.ber, wf: s.wf, snr: s.snr }); }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 98: AFDM chirp parameter ----------
export function afdmModel(p, k) {
  const N = p.N, a = p.amax;
  // path with delay l owns the bins k·l − α_max … k·l + α_max; its peak sits at k·l + α inside that room
  const spans = p.paths.map(([l, al], i) => ({ i, l, al, c: ((((k * l + al) % N) + N) % N), base: k * l }));
  const occ = new Array(N).fill(-1);
  let clash = false;
  for (let l = 0; l <= p.lmax; l++) for (let b = k * l - a; b <= k * l + a; b++) { const j = ((b % N) + N) % N; if (occ[j] >= 0 && occ[j] !== l) clash = true; occ[j] = l; }
  return { spans, clash, fit: (p.lmax + 1) * k <= N };
}
function afdm(stage, p, api) {
  let k = 1;
  slider(api.controls, { label: 'Chirp setting 2N·c₁', min: 0, max: 16, step: 1, value: k, fmt: (v) => `${v}  (c₁ = ${v}/${2 * p.N})`, onInput: (v) => { k = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, `${p.paths.length} paths, delays up to ${p.lmax} samples, Doppler up to ±${p.amax} bins, ${p.N} subcarriers. The chirp slides each path to its own place; each needs ${2 * p.amax + 1} bins of room for its Doppler.`));
  const box = canvasBox(stage, { ratio: 0.42, label: 'Where each path lands in the AFDM domain (bars show the room it needs)' });
  const cols = [COL.navy, COL.teal, COL.orange, COL.navy2, COL.tealText, COL.muted];
  box.draw = () => {
    const { ctx, w, h } = box;
    const m = afdmModel(p, k);
    const { X, Y } = axes(ctx, w, h, { xmin: -0.5, xmax: p.N - 0.5, ymin: 0, ymax: m.spans.length + 1, xlabel: 'AFDM bin', ylabel: 'path', yticks: m.spans.map((_, i) => i + 1) });
    m.spans.forEach((sp, i) => {
      for (let b = sp.base - p.amax; b <= sp.base + p.amax; b++) { const j = ((b % p.N) + p.N) % p.N; ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 0.25; ctx.fillRect(X(j - 0.5), Y(i + 1.35), X(1) - X(0), Y(i + 0.65) - Y(i + 1.35)); }
      ctx.globalAlpha = 1;
      dot(ctx, X(sp.c), Y(i + 1), 5, cols[i % cols.length]);
    });
  };
  function report() {
    const m = afdmModel(p, k);
    api.readout('Paths separated', m.clash ? (m.fit ? 'no, their rooms overlap' : 'no, the chirp wraps around and they collide') : 'yes');
    if (api.engineer) api.readout('Rule of thumb', `2N·c₁ ≥ 2·α_max + 1 = ${2 * p.amax + 1}`);
    box.redraw();
    api.update({ sep: !m.clash, k });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 99: sensing and communication ----------
export function isacModel(p, s) {
  const N = noiseDbm(s.bw * 1e6, 7);
  const snrC = p.pt + 10 * Math.log10(Math.max(1e-6, 1 - s.rho)) - p.plc - N;
  const snrR = p.pt + 10 * Math.log10(Math.max(1e-6, s.rho)) - p.plr - N + p.pg;
  const rate = s.bw * Math.log2(1 + lin(snrC));
  const acc = (C0 / (2 * s.bw * 1e6)) / Math.sqrt(2 * lin(snrR));
  return { snrC, snrR, rate, acc };
}
function isac(stage, p, api) {
  const s = { rho: 0.5, bw: 100 };
  slider(api.controls, { label: 'Power used for sensing', min: 0, max: 1, step: 0.01, value: s.rho, fmt: (v) => `${(v * 100).toFixed(0)} %`, onInput: (v) => { s.rho = v; report(); } });
  slider(api.controls, { label: 'Bandwidth', min: 20, max: 800, step: 20, value: s.bw, fmt: (v) => `${v} MHz`, onInput: (v) => { s.bw = v; report(); } });
  api.controls.append(el('p', { class: 'note' }, 'One radio, two jobs: send data to a phone and track a car by its echo. Wider bandwidth sharpens the radar but lets in more noise.'));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Every power split at this bandwidth: data rate against tracking error. Orange dot: you.' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0.01, xmax: 10, xlog: true, ymin: 0, ymax: 4000, xlabel: 'tracking error (m, lower is better)', ylabel: 'data rate (Mb/s)' });
    ctx.fillStyle = 'rgba(15,163,177,0.12)'; ctx.fillRect(X(0.01), Y(4000), X(p.accNeed) - X(0.01), Y(p.rateNeed) - Y(4000));
    const a = [];
    for (let r = 0.01; r <= 0.99; r += 0.01) { const m = isacModel(p, { rho: r, bw: s.bw }); a.push([X(Math.min(10, Math.max(0.01, m.acc))), Y(Math.min(4000, m.rate))]); }
    line(ctx, a, { color: COL.navy, width: 2 });
    const m = isacModel(p, s);
    dot(ctx, X(Math.min(10, Math.max(0.01, m.acc))), Y(Math.min(4000, m.rate)), 7, COL.orange, COL.navy);
    label(ctx, 'both goals met', X(0.012), Y(3800), { size: 11, color: COL.tealText });
  };
  function report() {
    const m = isacModel(p, s);
    api.readout('Data rate', `${m.rate.toFixed(0)} Mb/s (need ${p.rateNeed})`);
    api.readout('Tracking error', `${m.acc < 0.01 ? m.acc.toExponential(1) : m.acc.toFixed(2)} m (need ${p.accNeed})`);
    box.redraw();
    api.update({ rate: m.rate, acc: m.acc, rho: s.rho, bw: s.bw });
  }
  report();
  return { destroy() { box.destroy(); } };
}

// ---------- 100: Signal Odyssey ----------
const BANDS = { 3.5: { bw: 40 }, 28: { bw: 200 } };
export function odysseyScenario(round, salt = 0) {
  const r = rng(1000 + round * 97 + salt * 7919);
  for (let i = 0; i < 8; i++) r();
  const pick = (a) => a[Math.floor(r() * a.length)];
  return {
    round,
    place: pick(['a hill village', 'a harbour', 'a stadium', 'a motorway', 'a mountain pass', 'a factory floor', 'a city square']),
    dist: Math.round(50 + r() * (round < 2 ? 300 : 1500)),
    speed: Math.round(pick([0, 3, 30, 120, 300]) * (0.6 + 0.8 * r())),
    spread: +(0.3 + r() * (round < 2 ? 2 : 6)).toFixed(1),
    need: Math.round(20 + r() * (round < 2 ? 60 : 300)),
  };
}
// every round must have at least one working setup
export function odysseySolve(sc) {
  for (const band of [3.5, 28]) for (const wf of ['OFDM', 'OTFS']) for (const ant of [1, 2, 4]) for (const scs of [15, 30, 60, 120]) for (const mod of ['QPSK', '16QAM', '64QAM'])
    for (let power = 10; power <= 46; power += 2) if (odysseyModel(sc, { band, wf, ant, scs, mod, power }).ok) return { band, wf, ant, scs, mod, power };
  return null;
}
export function odysseyRound(round) {
  for (let salt = 0; salt < 50; salt++) { const sc = odysseyScenario(round, salt); if (odysseySolve(sc)) return sc; }
  return odysseyScenario(round);
}
export function odysseyModel(sc, s) {
  const bw = BANDS[s.band].bw;
  const N = noiseDbm(bw * 1e6, 7);
  const pl = 32.4 + 20 * Math.log10(s.band) + 30 * Math.log10(Math.max(sc.dist, 10));
  const snr = s.power + 10 * Math.log10(s.ant) - pl - N;
  const fd = ((sc.speed / 3.6) * s.band * 1e9) / C0;
  const ici = s.wf === 'OTFS' ? 99 : db(3 / Math.pow((Math.PI * fd) / (s.scs * 1e3), 2));
  const cp = (4.69 * 15) / s.scs;
  const isi = cp >= sc.spread ? 99 : db(cp / (sc.spread - cp) + 0.5);
  const fadeLoss = s.wf === 'OTFS' ? 2 : [0, 10, 5, 3, 2][s.ant];
  const sinr = -db(1 / lin(snr) + (ici < 99 ? 1 / lin(ici) : 0) + (isi < 99 ? 1 / lin(isi) : 0)) - fadeLoss;
  const ber = berTheory(s.mod, sinr);
  const ovh = cp / (1000 / s.scs + cp);
  const rate = bw * MODS[s.mod].bits * (1 - ovh) * (s.wf === 'OTFS' ? 0.92 : 1);
  return { snr, sinr, ber, rate, ok: ber <= 1e-3 && rate >= sc.need, ici, isi };
}
function odyssey(stage, p, api) {
  let round = 0, cleared = 0, tries = 0;
  let sc = odysseyRound(0);
  const s = { band: 3.5, power: 30, mod: 'QPSK', scs: 30, ant: 1, wf: 'OFDM' };
  const info = el('div', { class: 'quiz' });
  stage.append(info);
  choice(api.controls, { label: 'Band', options: [{ value: 3.5, label: '3.5 GHz (40 MHz)' }, { value: 28, label: '28 GHz (200 MHz)' }], value: s.band, onChange: (v) => { s.band = v; report(); } });
  slider(api.controls, { label: 'Power', min: 10, max: 46, step: 1, value: s.power, fmt: (v) => `${v} dBm`, onInput: (v) => { s.power = v; report(); } });
  choice(api.controls, { label: 'Modulation', options: ['QPSK', '16QAM', '64QAM'], value: s.mod, onChange: (v) => { s.mod = v; report(); } });
  choice(api.controls, { label: 'Subcarrier spacing', options: [15, 30, 60, 120].map((x) => ({ value: x, label: `${x} kHz` })), value: s.scs, onChange: (v) => { s.scs = v; report(); } });
  choice(api.controls, { label: 'Antennas', options: [1, 2, 4].map((x) => ({ value: x, label: String(x) })), value: s.ant, onChange: (v) => { s.ant = v; report(); } });
  choice(api.controls, { label: 'Waveform', options: ['OFDM', 'OTFS'], value: s.wf, onChange: (v) => { s.wf = v; report(); } });
  const go = button(api.controls, 'Send', () => {
    const m = odysseyModel(sc, s);
    tries++;
    if (m.ok) { cleared++; round++; sc = odysseyRound(round); flash = `Delivered. Round ${round + 1}: a new place.`; }
    else flash = m.ber > 1e-3 ? 'Too many errors. Look at what is hurting the signal.' : 'It works, but it is too slow for what they need.';
    report();
  }, 'btn btn-solid');
  let flash = '';
  function report() {
    const m = odysseyModel(sc, s);
    info.replaceChildren(
      el('p', { class: 'label' }, `Round ${round + 1} // cleared ${cleared}`),
      el('h2', {}, `Connect ${sc.place}`),
      el('p', {}, `${sc.dist} m away, moving at ${sc.speed} km/h, echoes up to ${sc.spread} µs late. They need ${sc.need} Mb/s with fewer than 1 error in 1000 bits.`),
      flash ? el('p', { class: 'feedback' }, flash) : null);
    api.readout('Signal to noise', `${m.snr.toFixed(1)} dB`);
    api.readout('After all impairments', `${m.sinr.toFixed(1)} dB`);
    api.readout('Bit errors', m.ber < 1e-9 ? 'none seen' : m.ber.toExponential(1));
    api.readout('Data rate', `${m.rate.toFixed(0)} Mb/s`);
    api.update({ cleared, tries });
  }
  report();
  return { destroy() {} };
}

const MODES = { blockage, ris, dd, otfs, afdm, isac, odyssey };
