// Template: a top-down map. Drag towers and receivers, cover villages and rooms.
// Physics: log-distance path loss, wall penetration or knife-edge diffraction, shadowing,
// atmospheric absorption, antenna beams, relay chains, cell capacity and interference.
import { el, slider, choice, canvasBox, draggable, label, dot, COL, fmtNum } from './ui.js';
import { pathLoss, noiseDbm, segIntersect, shadowField, knifeEdge, lambda, lin, db, dist } from './core.js';

const MATS = {
  glass: { loss: 3, col: '#7FB8D8', name: 'glass' },
  wood: { loss: 6, col: '#B08A5A', name: 'wood' },
  brick: { loss: 12, col: '#B5523B', name: 'brick' },
  concrete: { loss: 22, col: '#6B6F7A', name: 'concrete' },
  metal: { loss: 40, col: '#3A3A3A', name: 'metal' },
};
const BG = { desert: '#F6F0E2', swamp: '#EEF2EC', city: '#F3F5F9', indoor: '#FBFAF7', island: '#EAF4F6' };

export function createModel(p, engineer = false) {
  const [W, H] = p.size;
  const s = {
    power: p.power ? p.power.value : 30,
    f: p.f || 3.5,
    storm: false,
    beamAz: p.beam ? p.beam.az : 0,
    beamW: p.beam ? p.beam.w : 360,
    ht: p.height ? p.height.value : 10,
  };
  const txs = p.txs.map((t, i) => ({ ...t, id: i }));
  const targets = (p.targets || []).map((t) => ({ ...t }));
  const probe = p.probe ? { ...p.probe } : null;
  let relays = p.relays ? p.relays.start.map((r) => ({ ...r })) : [];
  let activeCells = p.cells ? p.cells.value : txs.length;
  const walls = [...(p.walls || [])];
  (p.buildings || []).forEach((b) => {
    const m = b.mat;
    walls.push({ x1: b.x, y1: b.y, x2: b.x + b.w, y2: b.y, mat: m, hb: b.hb }, { x1: b.x + b.w, y1: b.y, x2: b.x + b.w, y2: b.y + b.h, mat: m, hb: b.hb },
      { x1: b.x + b.w, y1: b.y + b.h, x2: b.x, y2: b.y + b.h, mat: m, hb: b.hb }, { x1: b.x, y1: b.y + b.h, x2: b.x, y2: b.y, mat: m, hb: b.hb });
  });
  const shadow = p.shadow ? shadowField(p.shadow.seed || 3, p.shadow.sigma, p.shadow.corr) : null;
  const bwHz = (p.bw || 10) * 1e6;
  const N0 = noiseDbm(bwHz, p.nf ?? 7);
  const thr = p.thr ?? 10;

  function setRelays(n) {
    const src = txs[0], dst = targets[0];
    while (relays.length < n) {
      const k = relays.length + 1;
      relays.push({ x: src.x + W * 0.03 * k, y: Math.min(H * 0.92, src.y + H * 0.3), relay: true });
    }
    relays = relays.slice(0, n);
  }

  // ----- physics -----
  function gainMax(bw) { return bw >= 360 ? 0 : 10 * Math.log10(360 / bw) + 2; }
  function beamGain(tx, rx) {
    if (!p.beam || tx.id !== 0) return 0;
    if (s.beamW >= 360) return 0;
    const ang = (Math.atan2(-(rx.y - tx.y), rx.x - tx.x) * 180) / Math.PI;
    let d = Math.abs(((ang - s.beamAz + 540) % 360) - 180);
    return gainMax(s.beamW) - Math.min(12 * (d / s.beamW) ** 2, 30);
  }
  function wallLoss(a, b) {
    let L = 0;
    const lam = lambda(s.f);
    const D = dist(a, b);
    for (const w of walls) {
      const hit = segIntersect(a.x, a.y, b.x, b.y, w.x1, w.y1, w.x2, w.y2);
      if (!hit) continue;
      let pen = MATS[w.mat || 'concrete'].loss * (p.wallScale || 1);
      if (w.hb != null && p.height) {
        const d1 = hit.t * D, d2 = D - d1;
        const hr = 1.5;
        const lineH = s.ht + (hr - s.ht) * hit.t;
        const v = (w.hb - lineH) * Math.sqrt((2 * (d1 + d2)) / (lam * d1 * d2));
        pen = Math.min(pen, knifeEdge(v));
      }
      L += pen;
    }
    return L;
  }
  // 3GPP TR 38.901 path loss (simplified to 2D distance, UE at 1.5 m). LOS is decided by the buildings on the map.
  function pl38901(d, fc, los) {
    const L = Math.log10(Math.max(d, 10)), F = Math.log10(fc);
    if (p.model === 'umi') { const a = 32.4 + 21 * L + 20 * F; return los ? a : Math.max(a, 22.4 + 35.3 * L + 21.3 * F); }
    if (p.model === 'uma') { const a = 28 + 22 * L + 20 * F; return los ? a : Math.max(a, 13.54 + 39.08 * L + 20 * F); }
    const a = 32.4 + 17.3 * L + 20 * F; return los ? a : Math.max(a, 17.3 + 38.3 * L + 24.9 * F);
  }
  function isLos(a, b) { return !walls.some((w) => segIntersect(a.x, a.y, b.x, b.y, w.x1, w.y1, w.x2, w.y2)); }
  function linkSnr(tx, rx, power = s.power) {
    const d = dist(tx, rx);
    let PL = p.model ? pl38901(d, s.f, isLos(tx, rx)) : pathLoss(d, s.f, p.n || 2) + wallLoss(tx, rx);
    if (p.absorb) PL += (s.storm ? p.absorb.storm : p.absorb.clear) * (s.f / 28) * (d / 1000);
    if (shadow && !rx.relay) PL += shadow(rx.x, rx.y);
    const rxp = power + beamGain(tx, rx) - PL;
    return { snr: rxp - N0, rxp };
  }
  const active = () => (p.cells ? txs.slice(0, activeCells) : txs);
  // SNR (or SINR) from every active tower, strongest first
  function servers(rx) {
    const list = active().map((t, i) => ({ i, ...linkSnr(t, rx) }));
    const sum = list.reduce((a, l) => a + lin(l.rxp), 0);
    list.forEach((l) => { l.v = p.interference ? l.rxp - db(lin(N0) + sum - lin(l.rxp)) : l.snr; });
    return list.sort((a, b) => b.v - a.v);
  }
  function best(rx) {
    const l = servers(rx);
    return l.length ? { snr: l[0].v, tx: l[0].i } : { snr: -Infinity, tx: -1 };
  }

  function compute() {
    let covered = 0, served = 0;
    const load = new Array(txs.length).fill(0);
    const res = targets.map((t) => { const sv = servers(t); return { t, sv, snr: sv.length ? sv[0].v : -Infinity, tx: sv.length ? sv[0].i : -1 }; });
    // capacity: serve the strongest users first; a full cell hands the user to the next good one
    [...res].sort((a, b) => b.snr - a.snr).forEach((r) => {
      r.ok = r.snr >= thr;
      if (r.ok) covered++;
      if (!r.ok) return;
      if (!p.cap) { r.served = true; served++; return; }
      const free = r.sv.find((q) => q.v >= thr && load[q.i] < p.cap);
      if (free) { load[free.i]++; r.served = true; r.tx = free.i; served++; }
    });
    let hops = [];
    if (p.relays) {
      const chain = [txs[0], ...[...relays].sort((a, b) => a.x - b.x), targets[0]];
      for (let i = 0; i < chain.length - 1; i++) hops.push({ a: chain[i], b: chain[i + 1], snr: linkSnr(chain[i], { ...chain[i + 1], relay: true }).snr });
    }
    const pr = probe ? { ...best(probe), d: dist(txs[0], probe) } : null;
    return { res, covered, served, hops, pr, load };
  }

  return {
    s, txs, targets, probe, walls, thr, N0, bwHz, W, H,
    get relays() { return relays; },
    get activeCells() { return activeCells; }, set activeCells(v) { activeCells = v; },
    setRelays, active, best, servers, compute, linkSnr, gainMax,
  };
}

export function mount(stage, lv, api) {
  const p = lv.p;
  const M = createModel(p);
  const { s, txs, targets, probe, walls, thr, N0, bwHz, W, H, active, best, compute, gainMax } = M; // eslint-disable-line no-unused-vars
  // ----- controls -----
  const ctl = p.controls || ['power'];
  if (ctl.includes('power')) slider(api.controls, { label: p.txs.length > 1 && !p.relays ? 'Power of each tower' : 'Transmit power', ...p.power, step: p.power.step || 1, fmt: (v) => `${v} dBm`, onInput: (v) => { s.power = v; changed(); } });
  if (ctl.includes('freq')) choice(api.controls, { label: 'Frequency', options: p.freqs.map((f) => ({ value: f, label: f >= 1 ? `${f} GHz` : `${f * 1000} MHz` })), value: s.f, onChange: (v) => { s.f = v; changed(); } });
  if (ctl.includes('beam')) {
    slider(api.controls, { label: 'Antenna points to', min: 0, max: 355, step: 5, value: s.beamAz, fmt: (v) => `${v}°`, onInput: (v) => { s.beamAz = v; changed(); } });
    slider(api.controls, { label: 'Beam width', min: 0, max: p.beam.widths.length - 1, step: 1, value: p.beam.widths.indexOf(s.beamW), fmt: (i) => `${p.beam.widths[i]}° (${gainMax(p.beam.widths[i]).toFixed(0)} dBi)`, onInput: (i) => { s.beamW = p.beam.widths[i]; changed(); } });
  }
  if (ctl.includes('storm')) choice(api.controls, { label: 'Weather', options: [{ value: false, label: 'Clear' }, { value: true, label: 'Sandstorm' }], value: false, onChange: (v) => { s.storm = v; changed(); } });
  if (ctl.includes('height')) slider(api.controls, { label: 'Tower height', ...p.height, step: 1, fmt: (v) => `${v} m`, onInput: (v) => { s.ht = v; changed(); } });
  if (ctl.includes('relays')) slider(api.controls, { label: 'Relays', min: 0, max: p.relays.max, step: 1, value: M.relays.length, fmt: (v) => String(v), onInput: (v) => { M.setRelays(v); changed(); } });
  if (ctl.includes('cells')) slider(api.controls, { label: 'Small cells switched on', min: p.cells.min ?? 0, max: txs.length, step: 1, value: M.activeCells, fmt: (v) => String(v), onInput: (v) => { M.activeCells = v; changed(); } });
  if (p.note) api.controls.append(el('p', { class: 'note' }, p.note));

  // ----- drawing -----
  const box = canvasBox(stage, { ratio: H / W, label: p.caption || 'Drag the dark markers' });
  let view = null, heat = null, heatKey = '';
  const toPx = (x, y) => ({ x: view.ox + x * view.k, y: view.oy + y * view.k });
  const toW = (px, py) => ({ x: (px - view.ox) / view.k, y: (py - view.oy) / view.k });

  function heatmap() {
    const key = JSON.stringify([s, txs.map((t) => [t.x, t.y]), M.activeCells, box.w]);
    if (key === heatKey) return heat;
    heatKey = key;
    const nx = 64, ny = Math.max(8, Math.round((64 * H) / W));
    const c = document.createElement('canvas'); c.width = nx; c.height = ny;
    const g = c.getContext('2d');
    const img = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = best({ x: ((i + 0.5) / nx) * W, y: ((j + 0.5) / ny) * H }).snr - thr;
      const o = (j * nx + i) * 4;
      if (v >= 0) { img.data[o] = 15; img.data[o + 1] = 163; img.data[o + 2] = 177; img.data[o + 3] = Math.min(150, 50 + v * 5); }
      else { img.data[o] = 0; img.data[o + 1] = 0; img.data[o + 2] = 77; img.data[o + 3] = Math.min(22, -v); }
    }
    g.putImageData(img, 0, 0);
    heat = c;
    return c;
  }

  box.draw = () => {
    const { ctx, w, h } = box;
    const k = Math.min(w / W, h / H);
    view = { k, ox: (w - W * k) / 2, oy: (h - H * k) / 2 };
    ctx.fillStyle = BG[p.bg] || BG.city;
    ctx.fillRect(view.ox, view.oy, W * k, H * k);
    if (p.heat !== false) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(heatmap(), view.ox, view.oy, W * k, H * k);
    }
    const m = compute();
    // walls
    for (const wl of walls) {
      const a = toPx(wl.x1, wl.y1), b = toPx(wl.x2, wl.y2);
      ctx.strokeStyle = MATS[wl.mat || 'concrete'].col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // relay hops
    m.hops.forEach((hp) => {
      const a = toPx(hp.a.x, hp.a.y), b = toPx(hp.b.x, hp.b.y);
      ctx.strokeStyle = hp.snr >= thr ? COL.teal : COL.orange; ctx.lineWidth = 3; ctx.setLineDash(hp.snr >= thr ? [] : [6, 5]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
      label(ctx, `${hp.snr.toFixed(0)} dB`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 6, { align: 'center', size: 11, bg: 'rgba(255,255,255,0.85)' });
    });
    // beam wedge
    if (p.beam && s.beamW < 360) {
      const t = toPx(txs[0].x, txs[0].y);
      const R = Math.max(w, h);
      const a0 = (-(s.beamAz + s.beamW / 2) * Math.PI) / 180, a1 = (-(s.beamAz - s.beamW / 2) * Math.PI) / 180;
      ctx.fillStyle = 'rgba(0,0,77,0.06)';
      ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.arc(t.x, t.y, R, a0, a1); ctx.closePath(); ctx.fill();
    }
    // targets
    m.res.forEach((r) => {
      const q = toPx(r.t.x, r.t.y);
      const fill = r.ok ? (p.cap && !r.served ? COL.orange : COL.teal) : COL.white;
      ctx.fillStyle = fill; ctx.strokeStyle = r.ok ? COL.navy : COL.orange; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(q.x - 8, q.y + 7); ctx.lineTo(q.x - 8, q.y - 2); ctx.lineTo(q.x, q.y - 9); ctx.lineTo(q.x + 8, q.y - 2); ctx.lineTo(q.x + 8, q.y + 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      const txt = (r.t.name ? r.t.name + ' ' : '') + (api.engineer || p.showSnr ? `${r.snr.toFixed(0)} dB` : r.ok ? '' : '');
      if (txt.trim()) label(ctx, txt, q.x, q.y + 22, { align: 'center', size: 11, bg: 'rgba(255,255,255,0.8)' });
    });
    // towers and relays
    active().forEach((t, i) => tower(ctx, toPx(t.x, t.y), t.drag !== false, txs.length > 1 ? String(i + 1) : ''));
    if (p.cells) txs.slice(M.activeCells).forEach((t) => { const q = toPx(t.x, t.y); dot(ctx, q.x, q.y, 6, COL.white, COL.muted); });
    M.relays.forEach((r) => { const q = toPx(r.x, r.y); dot(ctx, q.x, q.y, 9, COL.navy2, COL.tealBright); label(ctx, 'R', q.x, q.y + 4, { align: 'center', size: 10, color: COL.white, weight: 700 }); });
    // probe
    if (probe && m.pr) {
      const q = toPx(probe.x, probe.y), t0 = toPx(txs[m.pr.tx >= 0 ? m.pr.tx : 0].x, txs[m.pr.tx >= 0 ? m.pr.tx : 0].y);
      ctx.strokeStyle = m.pr.snr >= thr ? COL.teal : COL.orange; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
      dot(ctx, q.x, q.y, 10, COL.white, COL.navy); dot(ctx, q.x, q.y, 4, COL.navy);
      label(ctx, `${m.pr.snr.toFixed(0)} dB`, q.x + 14, q.y - 10, { size: 12, weight: 600, bg: 'rgba(255,255,255,0.85)' });
    }
    // scale bar
    const sb = niceLen(W / 5);
    const y0 = view.oy + H * k - 12, x0 = view.ox + 12;
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + sb * k, y0); ctx.stroke();
    label(ctx, sb >= 1000 ? `${sb / 1000} km` : `${sb} m`, x0, y0 - 6, { size: 11 });
  };

  function tower(ctx, q, drag, txt) {
    ctx.fillStyle = COL.navy;
    ctx.beginPath(); ctx.moveTo(q.x, q.y - 13); ctx.lineTo(q.x - 9, q.y + 9); ctx.lineTo(q.x + 9, q.y + 9); ctx.closePath(); ctx.fill();
    if (drag) { ctx.strokeStyle = COL.tealBright; ctx.lineWidth = 2; ctx.stroke(); }
    if (txt) label(ctx, txt, q.x, q.y + 6, { align: 'center', size: 10, color: COL.white, weight: 700 });
  }
  const niceLen = (v) => { const m = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 5, 10].map((x) => x * m).reverse().find((x) => x <= v) || m; };

  const handles = () => [...active().filter((t) => t.drag !== false), ...(probe ? [probe] : []), ...M.relays, ...targets.filter((t) => t.drag)];
  draggable(box, {
    pick: (e) => {
      let bestH = null, bd = 26;
      handles().forEach((hd) => { const q = toPx(hd.x, hd.y); const d = Math.hypot(q.x - e.x, q.y - e.y); if (d < bd) { bd = d; bestH = hd; } });
      return bestH;
    },
    move: (hd, e) => {
      const q = toW(e.x, e.y);
      const nx = Math.max(0, Math.min(W, q.x)), ny = Math.max(0, Math.min(H, q.y));
      if (p.keepOut && hd !== probe) {
        const [x0, y0, x1, y1] = p.keepOut;
        if (nx > x0 && nx < x1 && ny > y0 && ny < y1) return;
      }
      hd.x = nx;
      hd.y = ny;
      if (p.lockY && hd === probe) hd.y = probe.y0 ?? p.probe.y;
      changed();
    },
  });

  let pending = false;
  function changed() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; evaluate(); });
  }

  function evaluate() {
    const m = compute();
    const total = targets.length;
    if (total && !p.relays) api.readout(p.targetWord || 'Covered', `${m.covered} of ${total}`);
    if (p.cap) api.readout('Served (each cell takes ' + p.cap + ')', `${m.served} of ${total}`);
    if (m.pr) {
      api.readout('Distance', m.pr.d >= 1000 ? `${(m.pr.d / 1000).toFixed(2)} km` : `${m.pr.d.toFixed(0)} m`);
      api.readout('Signal to noise', `${m.pr.snr.toFixed(1)} dB (need ${thr})`);
      api.sound(lin(m.pr.snr) / (1 + lin(m.pr.snr)));
    }
    if (p.relays) {
      const bad = m.hops.filter((hp) => hp.snr < thr).length;
      api.readout('Hops', `${m.hops.length}, ${bad ? bad + ' too weak' : 'all good'}`);
    }
    if (api.engineer) api.readout('Noise floor', `${N0.toFixed(1)} dBm in ${fmtNum(bwHz / 1e6)} MHz`);
    box.redraw();
    api.update({
      covered: m.covered, total, served: m.served, power: s.power, f: s.f, storm: s.storm, ht: s.ht,
      beamW: s.beamW, cells: M.activeCells, relays: M.relays.length,
      chainOk: m.hops.length > 0 && m.hops.every((hp) => hp.snr >= thr),
      probeSnr: m.pr ? m.pr.snr : null, probeDist: m.pr ? m.pr.d : null,
      okNames: m.res.filter((r) => r.ok).map((r) => r.t.name),
      covers: (name) => m.res.some((r) => r.ok && r.t.name === name),
      snrOf: (name) => { const r = m.res.find((q) => q.t.name === name); return r ? r.snr : -Infinity; },
    });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}
