// Template: shape a wave until it matches a target (amplitude, frequency, phase, sums, AM).
import { slider, button, canvasBox, axes, line, COL, label } from './ui.js';

export function mount(stage, lv, api) {
  const p = lv.p;
  const am = p.mode === 'am';
  const cur = am ? { ...p.start } : p.start.map((c) => ({ ...c }));
  const win = p.window || 2;
  const ymax = p.ymax || 1.6;

  const sig = (par, t) => {
    if (am) return (1 + par.m * Math.sin(2 * Math.PI * par.fm * t)) * Math.sin(2 * Math.PI * par.fc * t);
    let s = 0;
    for (const c of par) s += c.A * Math.sin(2 * Math.PI * c.f * t + (c.ph || 0));
    return s;
  };
  const clipv = (v) => (p.clip ? Math.max(-p.clip, Math.min(p.clip, v)) : v);

  for (const c of p.ctl) {
    slider(api.controls, {
      label: c.label, min: c.min, max: c.max, step: c.step, value: am ? cur[c.k] : cur[c.i][c.k],
      fmt: c.fmt || ((v) => v.toFixed(2)),
      onInput: (v) => { if (am) cur[c.k] = v; else cur[c.i][c.k] = v; evaluate(); },
    });
  }

  const tbox = canvasBox(stage, { ratio: 0.42, label: p.spectrum ? 'Time: your wave (solid) against the target (dashed)' : 'Your wave (solid) against the target (dashed)' });
  const sbox = p.spectrum ? canvasBox(stage, { ratio: 0.32, label: 'Spectrum: how strong each tone is' }) : null;
  let tau = 0;

  tbox.draw = () => {
    const { ctx, w, h } = tbox;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: win, ymin: -ymax, ymax, xlabel: 'time (s)', ylabel: 'amplitude', yticks: [-1, 0, 1] });
    const N = 500, tp = [], pp = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * win;
      tp.push([X(t), Y(sig(p.target, t + tau))]);
      pp.push([X(t), Y(clipv(sig(cur, t + tau)))]);
    }
    line(ctx, tp, { color: COL.navy, width: 2, dash: [6, 5] });
    line(ctx, pp, { color: COL.teal, width: 3 });
    if (p.clip) {
      line(ctx, [[X(0), Y(p.clip)], [X(win), Y(p.clip)]], { color: COL.orange, width: 1, dash: [3, 3] });
      line(ctx, [[X(0), Y(-p.clip)], [X(win), Y(-p.clip)]], { color: COL.orange, width: 1, dash: [3, 3] });
      label(ctx, 'receiver limit', X(win) - 4, Y(p.clip) - 4, { color: COL.orange, align: 'right', size: 11 });
    }
  };

  if (sbox) sbox.draw = () => {
    const { ctx, w, h } = sbox;
    const fs = p.target.map((c) => c.f);
    const fmax = Math.max(...fs) + 1;
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: fmax, ymin: 0, ymax: 1.2, xlabel: 'frequency (Hz)', ylabel: 'strength', yticks: [0, 0.5, 1] });
    p.target.forEach((c, i) => {
      const x = X(c.f);
      ctx.strokeStyle = COL.navy; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.strokeRect(x - 14, Y(c.A), 28, Y(0) - Y(c.A));
      ctx.setLineDash([]);
      ctx.fillStyle = COL.teal;
      ctx.fillRect(x - 8, Y(cur[i].A), 16, Y(0) - Y(cur[i].A));
    });
  };

  let raf = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moving = false;
  const tick = () => { tau += 0.004; tbox.redraw(); if (moving) raf = requestAnimationFrame(tick); };
  if (p.travel !== false) {
    const pause = button(api.controls, reduce ? 'Play the wave' : 'Pause the wave', () => {
      moving = !moving; pause.textContent = moving ? 'Pause the wave' : 'Play the wave';
      pause.setAttribute('aria-pressed', String(!moving));
      if (moving) raf = requestAnimationFrame(tick); else cancelAnimationFrame(raf);
    });
    pause.setAttribute('aria-pressed', String(reduce));
    if (!reduce) { moving = true; tick(); }
  }

  function evaluate() {
    let se = 0, st = 0, peak = 0;
    for (let i = 0; i <= 400; i++) {
      const t = (i / 400) * win;
      const a = sig(cur, t), b = sig(p.target, t);
      peak = Math.max(peak, Math.abs(a));
      se += (clipv(a) - b) ** 2; st += b * b;
    }
    const match = Math.max(0, 100 * (1 - Math.sqrt(se / st)));
    const clipped = p.clip ? peak > p.clip + 1e-9 : false;
    api.readout('Match', match.toFixed(0) + ' %');
    if (p.clip) api.readout('Receiver', clipped ? 'overloaded' : 'fine');
    tbox.redraw(); sbox && sbox.redraw();
    api.update({ match, clipped, cur });
  }
  evaluate();
  return { destroy() { moving = false; cancelAnimationFrame(raf); tbox.destroy(); sbox && sbox.destroy(); } };
}
