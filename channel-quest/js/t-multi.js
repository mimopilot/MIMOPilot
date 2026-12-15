// Template: multipath. Rays bounce off walls and scatterers and add up at the receiver.
// Tasks: reach (place a mirror), scan (move in centimetre steps), two (find peaks and nulls),
// quiz (read the impulse response), match (find where a measured response came from),
// aoa (point a directional antenna), worst (place the transmitter for three receivers).
import { el, slider, button, canvasBox, axes, line, dot, label, draggable, COL } from './ui.js';
import { traceRays, rng, db, lin, rmsDelaySpread } from './core.js';

export function mount(stage, lv, api) {
  const p = lv.p;
  const [W, H] = p.size;
  const tx = { ...p.tx };
  const rx = { ...p.rx };
  const walls = (p.walls || []).map((w) => ({ ...w }));
  const mirror = p.mirror ? { ...p.mirror } : null;
  let nScat = p.scat ? p.scat.n : 0;
  let scatterers = [];
  const makeScat = () => {
    const r = rng(p.scat ? p.scat.seed : 1);
    const [x0, y0, x1, y1] = p.scat ? p.scat.area : [0, 0, 0, 0];
    const all = Array.from({ length: p.scat ? p.scat.max || p.scat.n : 0 }, () => ({ x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0), g: (0.35 + 0.5 * r()) * (r() < 0.5 ? -1 : 1) }));
    scatterers = p.scatList ? p.scatList.map((q) => ({ ...q })) : all.slice(0, nScat);
  };
  makeScat();
  const scene = () => ({ walls: mirror ? [...walls, mirrorWall()] : walls, scatterers });
  function mirrorWall() {
    const a = (mirror.angle * Math.PI) / 180, hl = mirror.len / 2;
    return { x1: mirror.x - hl * Math.cos(a), y1: mirror.y - hl * Math.sin(a), x2: mirror.x + hl * Math.cos(a), y2: mirror.y + hl * Math.sin(a), reflect: true, block: true, gamma: 0.9, isMirror: true };
  }
  const trace = (rr = rx, tt = tx) => traceRays(scene(), tt, rr, p.f);
  const power = (res) => p.pt + res.gainDb;

  // ----- scan state -----
  const scanPos = (c) => ({ x: p.scan.x1 + ((p.scan.x2 - p.scan.x1) * c) / p.scan.cm, y: p.scan.y1 + ((p.scan.y2 - p.scan.y1) * c) / p.scan.cm });
  let cm = p.scan ? p.scan.start : 0;
  let visited = new Map();
  let seen = { max: -Infinity, min: Infinity };
  const meanPower = () => { const res = trace(); return p.pt + db(res.paths.reduce((s, q) => s + q.amp * q.amp, 0)); };

  // ----- controls -----
  let az = p.aoa ? p.aoa.start : 0;
  let answer = null;
  if (p.task === 'scan' || p.task === 'two') {
    if (p.scan) {
      const sl = slider(api.controls, { label: 'Receiver position', min: 0, max: p.scan.cm, step: 1, value: cm, fmt: (v) => `${v} cm`, onInput: (v) => { cm = v; moveScan(); } });
      const row = el('div', { class: 'btn-row tight' });
      button(row, '1 cm back', () => { cm = Math.max(0, cm - 1); sl.set(cm); moveScan(); });
      button(row, '1 cm on', () => { cm = Math.min(p.scan.cm, cm + 1); sl.set(cm); moveScan(); });
      api.controls.append(row);
    }
  }
  if (p.scatCtl) slider(api.controls, { label: 'Reflecting objects in the room', min: p.scatCtl.min, max: p.scatCtl.max, step: 1, value: nScat, fmt: (v) => String(v), onInput: (v) => { nScat = v; makeScat(); visited = new Map(); seen = { max: -Infinity, min: Infinity }; moveScan(); } });
  if (mirror) slider(api.controls, { label: 'Mirror angle', min: 0, max: 175, step: 5, value: mirror.angle, fmt: (v) => `${v}°`, onInput: (v) => { mirror.angle = v; evaluate(); } });
  if (p.aoa) slider(api.controls, { label: 'Point the antenna to', min: 0, max: 355, step: 5, value: az, fmt: (v) => `${v}°`, onInput: (v) => { az = v; evaluate(); } });
  if (p.quiz) {
    api.controls.append(el('p', { class: 'note strong' }, p.quiz.q));
    const opts = el('div', { class: 'options small' });
    p.quiz.options.forEach((o, i) => {
      const b = el('button', { type: 'button', class: 'opt', text: o });
      b.addEventListener('click', () => {
        if (answer != null) return;
        answer = i;
        b.classList.add(i === p.quiz.a ? 'right' : 'wrong');
        if (i !== p.quiz.a) opts.children[p.quiz.a].classList.add('right');
        api.controls.append(el('p', { class: 'note' }, p.quiz.why));
        evaluate();
      });
      opts.append(b);
    });
    api.controls.append(opts);
  }
  if (p.note) api.controls.append(el('p', { class: 'note' }, p.note));

  // ----- views -----
  const scn = canvasBox(stage, { ratio: Math.min(H / W, 0.5), label: p.caption || 'Rays from the transmitter (triangle) to the receiver (circle)' });
  const row = el('div', { class: 'stage-row' });
  stage.append(row);
  const showCir = p.task === 'quiz' || p.task === 'match' || p.cir;
  const cirBox = showCir ? canvasBox(row, { ratio: 0.6, label: p.task === 'match' ? 'Impulse response: here (teal) and the measured one (outline)' : 'Impulse response: each echo, when it arrives and how strong' }) : null;
  const scanBox = p.scan ? canvasBox(row, { ratio: 0.6, label: 'Power at the spots you have visited' }) : null;
  const polBox = p.aoa ? canvasBox(row, { ratio: 1, label: 'Where the echoes come from (seen from the receiver)' }) : null;
  let view = null;
  const toPx = (q) => ({ x: view.ox + q.x * view.k, y: view.oy + q.y * view.k });
  const toW = (px, py) => ({ x: (px - view.ox) / view.k, y: (py - view.oy) / view.k });

  scn.draw = () => {
    const { ctx, w, h } = scn;
    const k = Math.min(w / W, h / H);
    view = { k, ox: (w - W * k) / 2, oy: (h - H * k) / 2 };
    ctx.fillStyle = p.bg || '#F6F0E2';
    ctx.fillRect(view.ox, view.oy, W * k, H * k);
    for (const wl of scene().walls) {
      const a = toPx({ x: wl.x1, y: wl.y1 }), b = toPx({ x: wl.x2, y: wl.y2 });
      ctx.strokeStyle = wl.isMirror ? COL.tealText : wl.reflect ? '#8C7B66' : COL.ink;
      ctx.lineWidth = wl.isMirror ? 6 : 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    scatterers.forEach((s) => { const q = toPx(s); dot(ctx, q.x, q.y, 3.5, '#8C7B66'); });
    if (p.scan) {
      const a = toPx(scanPos(0)), b = toPx(scanPos(p.scan.cm));
      ctx.strokeStyle = COL.navy; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    }
    const rxs = p.task === 'worst' ? p.rxs : [rx];
    rxs.forEach((rr) => {
      const res = trace(rr);
      const amax = Math.max(1e-12, ...res.paths.map((q) => q.amp));
      res.paths.forEach((q) => {
        ctx.strokeStyle = q.kind === 'los' ? COL.navy : COL.teal;
        ctx.globalAlpha = 0.25 + 0.75 * (q.amp / amax);
        ctx.lineWidth = 1 + 2 * (q.amp / amax);
        ctx.beginPath();
        q.pts.forEach((pt, i) => { const z = toPx(pt); i ? ctx.lineTo(z.x, z.y) : ctx.moveTo(z.x, z.y); });
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      const z = toPx(rr);
      dot(ctx, z.x, z.y, 8, COL.white, COL.navy); dot(ctx, z.x, z.y, 3, COL.navy);
      if (p.task === 'worst') label(ctx, `${power(res).toFixed(0)} dBm`, z.x + 10, z.y - 8, { size: 11, bg: 'rgba(255,255,255,0.85)' });
    });
    if (p.target && p.task === 'match' && matchMetric().frac >= 0.999) { const z = toPx(p.target); dot(ctx, z.x, z.y, 12, null, COL.orange); }
    const t = toPx(tx);
    ctx.fillStyle = COL.navy;
    ctx.beginPath(); ctx.moveTo(t.x, t.y - 12); ctx.lineTo(t.x - 9, t.y + 8); ctx.lineTo(t.x + 9, t.y + 8); ctx.closePath(); ctx.fill();
    if (tx.drag) { ctx.strokeStyle = COL.tealBright; ctx.lineWidth = 2; ctx.stroke(); }
    if (mirror) { const q = toPx(mirror); dot(ctx, q.x, q.y, 6, COL.white, COL.tealText); }
    if (p.aoa) {
      const z = toPx(rx), a = (az * Math.PI) / 180;
      ctx.fillStyle = 'rgba(0,0,77,0.10)';
      ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.arc(z.x, z.y, 80, -a - 0.26, -a + 0.26); ctx.closePath(); ctx.fill();
    }
  };

  if (cirBox) cirBox.draw = () => {
    const { ctx, w, h } = cirBox;
    const res = trace();
    const tgt = p.task === 'match' ? targetRes : null;
    const all = [...res.paths, ...(tgt ? tgt.paths : [])];
    const ref = Math.max(1e-15, ...all.map((q) => q.amp * q.amp));
    const tmax = Math.max(50, ...all.map((q) => q.delay * 1e9)) * 1.15;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: tmax, ymin: -40, ymax: 3, xlabel: 'arrival time (ns)', ylabel: 'strength (dB)' });
    const stem = (q, col, hollow) => {
      const x = X(q.delay * 1e9), y = Y(Math.max(-40, db((q.amp * q.amp) / ref)));
      if (hollow) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x - 5, y, 10, Y(-40) - y); return; }
      line(ctx, [[x, Y(-40)], [x, y]], { color: col, width: 3 }); dot(ctx, x, y, 4, col);
    };
    if (tgt) tgt.paths.forEach((q) => stem(q, COL.orange, true));
    res.paths.forEach((q) => stem(q, q.kind === 'los' ? COL.navy : COL.teal));
  };

  if (scanBox) scanBox.draw = () => {
    const { ctx, w, h } = scanBox;
    const mp = meanPower();
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: p.scan.cm, ymin: -30, ymax: 10, xlabel: 'position (cm)', ylabel: 'vs average (dB)' });
    const pts = [...visited.entries()].sort((a, b) => a[0] - b[0]);
    line(ctx, pts.map(([c, v]) => [X(c), Y(Math.max(-30, v - mp))]), { color: COL.muted, width: 1 });
    pts.forEach(([c, v]) => dot(ctx, X(c), Y(Math.max(-30, v - mp)), 3, c === cm ? COL.orange : COL.teal));
    line(ctx, [[X(cm), Y(-30)], [X(cm), Y(10)]], { color: COL.orange, width: 1, dash: [3, 3] });
  };

  if (polBox) polBox.draw = () => {
    const { ctx, w, h } = polBox;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 16;
    ctx.strokeStyle = COL.rule; ctx.lineWidth = 1;
    [1, 0.66, 0.33].forEach((f) => { ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, 2 * Math.PI); ctx.stroke(); });
    const res = trace();
    const ref = Math.max(1e-15, ...res.paths.map((q) => q.amp * q.amp));
    res.paths.forEach((q) => {
      const rr = R * Math.max(0.05, 1 + db((q.amp * q.amp) / ref) / 30);
      line(ctx, [[cx, cy], [cx + rr * Math.cos(q.aoa), cy + rr * Math.sin(q.aoa)]], { color: q.kind === 'los' ? COL.navy : COL.teal, width: 3 });
    });
    const a = (az * Math.PI) / 180;
    ctx.fillStyle = 'rgba(255,107,53,0.18)';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, -a - 0.26, -a + 0.26); ctx.closePath(); ctx.fill();
  };

  // ----- interaction -----
  const handles = () => [...(tx.drag ? [tx] : []), ...(rx.drag && p.task !== 'scan' ? [rx] : []), ...(mirror ? [mirror] : [])];
  draggable(scn, {
    pick: (e) => { let b = null, bd = 24; handles().forEach((hd) => { const q = toPx(hd); const d = Math.hypot(q.x - e.x, q.y - e.y); if (d < bd) { bd = d; b = hd; } }); return b; },
    move: (hd, e) => {
      const q = toW(e.x, e.y);
      hd.x = Math.max(0.2, Math.min(W - 0.2, q.x)); hd.y = Math.max(0.2, Math.min(H - 0.2, q.y));
      if (hd === rx && p.box) { hd.x = Math.max(p.box[0], Math.min(p.box[2], hd.x)); hd.y = Math.max(p.box[1], Math.min(p.box[3], hd.y)); }
      if (hd === tx && p.txBox) { hd.x = Math.max(p.txBox[0], Math.min(p.txBox[2], hd.x)); hd.y = Math.max(p.txBox[1], Math.min(p.txBox[3], hd.y)); }
      evaluate();
    },
  });

  function moveScan() { const q = scanPos(cm); rx.x = q.x; rx.y = q.y; evaluate(); }

  // ----- matching a measured impulse response -----
  const targetRes = p.target ? traceRays(scene(), tx, p.target, p.f) : null;
  function matchMetric() {
    if (!targetRes) return { frac: 0 };
    const cur = trace();
    let ok = 0;
    targetRes.paths.forEach((t) => { if (cur.paths.some((c) => Math.abs(c.delay - t.delay) < 4e-9)) ok++; });
    const extra = Math.max(0, cur.paths.length - targetRes.paths.length);
    return { frac: Math.max(0, (ok - extra) / targetRes.paths.length) };
  }

  const aoaGain = (q) => { let d = Math.abs((((-q.aoa * 180) / Math.PI - az + 540) % 360) - 180); return 12 - Math.min(12 * (d / 30) ** 2, 30); };
  let bestAoa = null;
  function aoaPower() {
    const res = trace();
    const sum = (azv) => {
      const prev = az; az = azv;
      let re = 0, im = 0;
      res.paths.forEach((q) => { const g = Math.pow(10, aoaGain(q) / 20); re += q.re * g; im += q.im * g; });
      az = prev;
      return p.pt + db(re * re + im * im);
    };
    if (bestAoa == null) { bestAoa = -Infinity; for (let a = 0; a < 360; a += 5) bestAoa = Math.max(bestAoa, sum(a)); }
    return { now: sum(az), best: bestAoa };
  }

  function evaluate() {
    const res = trace();
    const P = power(res);
    const m = { P, answer, correct: answer != null && p.quiz && answer === p.quiz.a, answered: answer != null };
    if (p.task === 'scan' || p.task === 'two') {
      visited.set(cm, P);
      const mp = meanPower();
      seen.max = Math.max(seen.max, P - mp); seen.min = Math.min(seen.min, P - mp);
      m.rel = P - mp; m.maxSeen = seen.max; m.minSeen = seen.min; m.visits = visited.size; m.scat = nScat;
      api.readout('Power here', `${P.toFixed(1)} dBm`);
      api.readout('Compared with average', `${m.rel >= 0 ? '+' : ''}${m.rel.toFixed(1)} dB`);
      api.readout('Best / worst found', `${seen.max.toFixed(1)} / ${seen.min.toFixed(1)} dB`);
    } else if (p.task === 'worst') {
      const ps = p.rxs.map((rr) => power(trace(rr)));
      m.minP = Math.min(...ps);
      api.readout('Weakest receiver', `${m.minP.toFixed(1)} dBm`);
    } else if (p.task === 'match') {
      m.frac = matchMetric().frac;
      api.readout('Echoes matching', `${Math.round(m.frac * targetRes.paths.length)} of ${targetRes.paths.length}`);
    } else if (p.task === 'aoa') {
      const a = aoaPower();
      m.aoaFrac = a.now - a.best;
      api.readout('Power with the antenna', `${a.now.toFixed(1)} dBm`);
      api.readout('Compared with the best direction', `${m.aoaFrac.toFixed(1)} dB`);
    } else {
      api.readout('Power at the receiver', res.paths.length ? `${P.toFixed(1)} dBm` : 'nothing arrives');
      if (p.task === 'quiz' && api.engineer && !p.noRms) api.readout('RMS delay spread', `${(rmsDelaySpread(res.paths) * 1e9).toFixed(1)} ns`);
      if (!res.paths.length) m.P = -200;
    }
    api.readout('Rays arriving', String(res.paths.length));
    if (res.paths.length) { const g = lin(P - (p.soundRef ?? -60)); api.sound(g / (1 + g)); } else api.sound(0);
    scn.redraw(); cirBox && cirBox.redraw(); scanBox && scanBox.redraw(); polBox && polBox.redraw();
    api.update(m);
  }
  if (p.scan) moveScan(); else evaluate();
  return { destroy() { scn.destroy(); cirBox && cirBox.destroy(); scanBox && scanBox.destroy(); polBox && polBox.destroy(); } };
}
