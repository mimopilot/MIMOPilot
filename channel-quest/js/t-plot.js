// Template: plot-based levels. Modes: tworay (ground bounce), margin (fade margin), handover (walk between cells).
import { slider, canvasBox, axes, line, dot, label, COL, fmtNum, el } from './ui.js';
import { lambda, db, rng, gauss, qfunc, pathLoss, shadow1d, noiseDbm } from './core.js';

export function mount(stage, lv, api) {
  const p = lv.p;
  if (p.mode === 'tworay') return tworay(stage, p, api);
  if (p.mode === 'margin') return margin(stage, p, api);
  return handover(stage, p, api);
}

function tworay(stage, p, api) {
  const lam = lambda(p.f);
  const k = (2 * Math.PI) / lam;
  const pr = (d) => {
    const d1 = Math.hypot(d, p.ht - p.hr), d2 = Math.hypot(d, p.ht + p.hr);
    const re = Math.cos(-k * d1) / d1 - Math.cos(-k * d2) / d2;
    const im = Math.sin(-k * d1) / d1 - Math.sin(-k * d2) / d2;
    return p.pt + 20 * Math.log10(lam / (4 * Math.PI)) + db(re * re + im * im);
  };
  const fs = (d) => p.pt - pathLoss(d, p.f, 2);
  const bp = (4 * p.ht * p.hr) / lam;
  let lg = 1.3;
  slider(api.controls, { label: 'Receiver distance', min: 1, max: 4, step: 0.005, value: lg, fmt: (v) => { const d = Math.pow(10, v); return d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${d.toFixed(0)} m`; }, onInput: (v) => { lg = v; evaluate(); } });
  api.controls.append(el('p', { class: 'note' }, `Tower ${p.ht} m tall, phone ${p.hr} m above the ground, ${p.f * 1000} MHz.`));
  const box = canvasBox(stage, { ratio: 0.55, label: 'Received power: direct ray plus the ray that bounces off the ground (solid), free space alone (dashed)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 10, xmax: 10000, xlog: true, ymin: -120, ymax: -20, xlabel: 'distance (m)', ylabel: 'power (dBm)' });
    const a = [], b = [];
    for (let v = 1; v <= 4; v += 0.002) { const d = Math.pow(10, v); a.push([X(d), Y(Math.max(-120, pr(d)))]); b.push([X(d), Y(fs(d))]); }
    line(ctx, b, { color: COL.muted, width: 1.5, dash: [5, 5] });
    line(ctx, a, { color: COL.navy, width: 2 });
    const d = Math.pow(10, lg);
    line(ctx, [[X(d), Y(-120)], [X(d), Y(-20)]], { color: COL.orange, width: 2 });
    dot(ctx, X(d), Y(Math.max(-120, pr(d))), 7, COL.orange, COL.navy);
    if (api.engineer) label(ctx, 'slope 20 dB per decade', X(30), Y(fs(30)) - 10, { size: 11, color: COL.muted });
  };
  function evaluate() {
    const d = Math.pow(10, lg);
    api.readout('Power here', `${pr(d).toFixed(1)} dBm`);
    if (api.engineer) api.readout('Breakpoint 4·ht·hr/λ', `${bp.toFixed(0)} m`);
    box.redraw();
    api.update({ d, err: Math.abs(d / bp - 1) });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}

function margin(stage, p, api) {
  const r = rng(p.seed || 9);
  const samples = Array.from({ length: 3000 }, () => p.sigma * gauss(r));
  let m = p.start;
  slider(api.controls, { label: 'Fade margin', min: 0, max: 25, step: 0.5, value: m, fmt: (v) => `${v.toFixed(1)} dB`, onInput: (v) => { m = v; evaluate(); } });
  api.controls.append(el('p', { class: 'note' }, `Every dB of margin costs transmit power. Shadowing here varies with a spread of ${p.sigma} dB.`));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Extra loss from buildings at 3000 random spots (teal = still connected)' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const bins = 50, lo = -30, hi = 30, bw = (hi - lo) / bins;
    const cnt = new Array(bins).fill(0);
    samples.forEach((s) => { const i = Math.floor((s - lo) / bw); if (i >= 0 && i < bins) cnt[i]++; });
    const { X, Y } = axes(ctx, w, h, { xmin: lo, xmax: hi, ymin: 0, ymax: Math.max(...cnt) * 1.1, xlabel: 'extra loss (dB)', ylabel: 'spots', yticks: [] });
    cnt.forEach((c, i) => {
      const x0 = lo + i * bw;
      ctx.fillStyle = x0 + bw <= m ? COL.teal : COL.orange;
      ctx.fillRect(X(x0) + 1, Y(c), X(x0 + bw) - X(x0) - 2, Y(0) - Y(c));
    });
    line(ctx, [[X(m), Y(0)], [X(m), 12]], { color: COL.navy, width: 3 });
    label(ctx, 'your margin', X(m) + 6, 24, { size: 12, weight: 600 });
  };
  function evaluate() {
    const cov = 1 - qfunc(m / p.sigma);
    api.readout('Spots connected', `${(cov * 100).toFixed(1)} %`);
    api.readout('Power spent on margin', `${m.toFixed(1)} dB`);
    box.redraw();
    api.update({ cov, margin: m });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}

function handover(stage, p, api) {
  const L = p.length;
  const shA = shadow1d(p.seed || 21, p.sigma, p.corr), shB = shadow1d((p.seed || 21) + 7, p.sigma, p.corr);
  const N0 = noiseDbm(10e6, 7);
  const snrA = (x) => p.pt - pathLoss(Math.hypot(x, 30), p.f, p.n) + shA(x) - N0;
  const snrB = (x) => p.pt - pathLoss(Math.hypot(L - x, 30), p.f, p.n) + shB(x) - N0;
  let hyst = p.start;
  slider(api.controls, { label: 'Switch when the other cell is stronger by', min: 0, max: 15, step: 0.5, value: hyst, fmt: (v) => `${v.toFixed(1)} dB`, onInput: (v) => { hyst = v; evaluate(); } });
  api.controls.append(el('p', { class: 'note' }, `You walk ${L} m from cell A to cell B. The call drops if the cell you are on falls below ${p.drop} dB.`));
  const box = canvasBox(stage, { ratio: 0.5, label: 'Signal from each cell along the street. The thick line is the cell you are on.' });
  let sim = null;
  function run() {
    let serv = 0, hos = [], drops = [], inDrop = false;
    const seg = [];
    for (let x = 0; x <= L; x += 1) {
      const a = snrA(x), b = snrB(x);
      const cur = serv ? b : a, oth = serv ? a : b;
      if (oth > cur + hyst) { serv = 1 - serv; hos.push(x); }
      const now = serv ? b : a;
      const bad = now < p.drop;
      if (bad && !inDrop) drops.push(x);
      inDrop = bad;
      seg.push([x, now, serv]);
    }
    return { hos, drops, seg };
  }
  box.draw = () => {
    const { ctx, w, h } = box;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: L, ymin: -10, ymax: 60, xlabel: 'position along the street (m)', ylabel: 'SNR (dB)' });
    const a = [], b = [];
    for (let x = 0; x <= L; x += 2) { a.push([X(x), Y(snrA(x))]); b.push([X(x), Y(snrB(x))]); }
    line(ctx, a, { color: COL.tealBright, width: 1.5 });
    line(ctx, b, { color: COL.muted, width: 1.5 });
    line(ctx, [[X(0), Y(p.drop)], [X(L), Y(p.drop)]], { color: COL.orange, width: 1, dash: [4, 4] });
    label(ctx, 'call drops below this', X(L) - 6, Y(p.drop) + 14, { align: 'right', size: 11, color: COL.orange });
    label(ctx, 'cell A', X(20), Y(snrA(20)) - 8, { size: 11, color: COL.tealText, weight: 600 });
    label(ctx, 'cell B', X(L - 20), Y(snrB(L - 20)) - 8, { size: 11, color: COL.muted, weight: 600, align: 'right' });
    line(ctx, sim.seg.filter((_, i) => i % 2 === 0).map(([x, v]) => [X(x), Y(v)]), { color: COL.navy, width: 3 });
    sim.hos.forEach((x) => { line(ctx, [[X(x), Y(60)], [X(x), Y(-10)]], { color: COL.navy, width: 1, dash: [2, 3] }); });
    sim.drops.forEach((x) => dot(ctx, X(x), Y(p.drop), 6, COL.orange, COL.navy));
  };
  function evaluate() {
    sim = run();
    api.readout('Handovers', String(sim.hos.length));
    api.readout('Dropped calls', String(sim.drops.length));
    box.redraw();
    api.update({ handovers: sim.hos.length, drops: sim.drops.length, hyst });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}
