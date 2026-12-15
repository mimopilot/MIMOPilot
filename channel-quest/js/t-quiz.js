// Template: a short run of questions with instant feedback (used for quick-number skills like dB).
import { el, canvasBox, axes, line, COL } from './ui.js';

export function mount(stage, lv, api) {
  const qs = lv.p.questions;
  let i = 0, correct = 0;
  const card = el('div', { class: 'quiz' });
  stage.append(card);
  const ladder = lv.p.ladder ? canvasBox(stage, { ratio: 0.32, label: 'The dB ladder: every 10 dB step multiplies the power by 10' }) : null;
  if (ladder) ladder.draw = () => {
    const { ctx, w, h } = ladder;
    const { X, Y } = axes(ctx, w, h, { xmin: -30, xmax: 40, ymin: 1e-3, ymax: 1e4, ylog: true, xlabel: 'dB', ylabel: 'times', xticks: [-30, -20, -10, 0, 10, 20, 30, 40] });
    const pts = [];
    for (let d = -30; d <= 40; d += 0.5) pts.push([X(d), Y(Math.pow(10, d / 10))]);
    line(ctx, pts, { color: COL.teal, width: 3 });
  };
  function show() {
    if (i >= qs.length) {
      card.replaceChildren(el('h2', {}, `${correct} of ${qs.length} right`), el('p', {}, 'Press Finish level to collect your stars, or Leave and come back to try again.'));
      api.update({ correct, done: true });
      return;
    }
    const q = qs[i];
    const fb = el('p', { class: 'feedback' });
    const opts = el('div', { class: 'options' });
    q.options.forEach((o, k) => {
      const b = el('button', { type: 'button', class: 'opt', text: o });
      b.addEventListener('click', () => {
        if (opts.dataset.done) return;
        opts.dataset.done = '1';
        if (k === q.a) { correct++; b.classList.add('right'); fb.textContent = 'Right. ' + (q.why || ''); }
        else { b.classList.add('wrong'); opts.children[q.a].classList.add('right'); fb.textContent = 'Not quite. ' + (q.why || ''); }
        api.readout('Score', `${correct} of ${qs.length}`);
        const nx = el('button', { type: 'button', class: 'btn btn-solid', text: i + 1 < qs.length ? 'Next question' : 'See result' });
        nx.addEventListener('click', () => { i++; show(); });
        card.append(nx);
        api.update({ correct, done: false });
      });
      opts.append(b);
    });
    card.replaceChildren(el('p', { class: 'label' }, `Question ${i + 1} of ${qs.length}`), el('h2', {}, q.q), opts, fb);
  }
  api.readout('Score', `0 of ${qs.length}`);
  show();
  api.update({ correct: 0, done: false });
  return { destroy() { ladder && ladder.destroy(); } };
}
