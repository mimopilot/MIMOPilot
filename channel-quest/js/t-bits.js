// Template: switch a lamp on and off (bits) until the receiver reads the target word.
import { el, canvasBox, axes, line, COL } from './ui.js';

export function mount(stage, lv, api) {
  const target = lv.p.target;
  const bytes = target.split('').map(() => new Array(8).fill(0));
  let clicks = 0;
  const places = [128, 64, 32, 16, 8, 4, 2, 1];

  api.controls.append(el('p', { class: 'note' }, 'Computers store each letter as a number. A is 65, B is 66, and so on up to Z = 90. Each lamp is worth the number written above it; add up the lamps that are on.'));

  const grid = el('div', { class: 'bitgrid' });
  const decoded = [];
  bytes.forEach((b, r) => {
    const row = el('div', { class: 'bitrow' });
    b.forEach((_, i) => {
      const btn = el('button', { type: 'button', class: 'bit', 'aria-pressed': 'false', 'aria-label': `letter ${r + 1}, lamp worth ${places[i]}` },
        el('span', { class: 'pv' }, String(places[i])), el('span', { class: 'lamp' }));
      btn.addEventListener('click', () => {
        b[i] ^= 1; clicks++;
        btn.setAttribute('aria-pressed', String(!!b[i]));
        evaluate();
      });
      row.append(btn);
    });
    const out = el('span', { class: 'decoded' });
    decoded.push(out);
    row.append(out);
    grid.append(row);
  });
  stage.append(el('figure', { class: 'plot' }, el('figcaption', {}, 'Your lamps, eight per letter'), grid));
  const box = canvasBox(stage, { ratio: 0.22, label: 'What the receiver sees: light on = 1, light off = 0' });
  box.draw = () => {
    const { ctx, w, h } = box;
    const all = bytes.flat();
    const { X, Y } = axes(ctx, w, h, { xmin: 0, xmax: all.length, ymin: -0.2, ymax: 1.3, xlabel: 'bit', ylabel: 'light', yticks: [0, 1], xticks: all.map((_, i) => i).filter((i) => i % 8 === 0) });
    const pts = [];
    all.forEach((v, i) => { pts.push([X(i), Y(v)], [X(i + 1), Y(v)]); });
    line(ctx, pts, { color: COL.teal, width: 3 });
  };

  function evaluate() {
    let word = '';
    bytes.forEach((b, r) => {
      const v = b.reduce((s, x, i) => s + x * places[i], 0);
      const ch = v >= 32 && v <= 126 ? String.fromCharCode(v) : '?';
      word += ch;
      decoded[r].textContent = `= ${v} = "${ch}"`;
    });
    api.readout('Receiver reads', `"${word}"`);
    api.readout('Lamp switches', String(clicks));
    box.redraw();
    api.update({ word, clicks, ok: word === target });
  }
  evaluate();
  return { destroy() { box.destroy(); } };
}
