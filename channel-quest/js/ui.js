// Channel Quest: small DOM and drawing helpers. No inline styles or scripts (strict CSP).

export const COL = {
  navy: '#00004D', navy2: '#13136A', teal: '#0FA3B1', tealText: '#007C88', tealBright: '#3FD6E2',
  cyan: '#00D4FF', orange: '#FF6B35', ink: '#3A3A3A', muted: '#5E5E6B', rule: '#D5DCE6',
  paper: '#F3F5F9', white: '#FFFFFF', red: '#C8322B',
};
export const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
export const MONO = 'ui-monospace, Menlo, Consolas, monospace';

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

let uid = 0;
export function slider(parent, { label, min, max, step = 1, value, fmt = (v) => v, onInput }) {
  const id = 'ctl' + ++uid;
  const out = el('output', { for: id });
  const inp = el('input', { type: 'range', id, min, max, step, value });
  const show = () => { out.textContent = fmt(+inp.value); };
  inp.addEventListener('input', () => { show(); onInput && onInput(+inp.value); });
  show();
  parent.append(el('div', { class: 'ctl' }, el('label', { for: id, class: 'ctl-name' }, label), out, inp));
  return { get: () => +inp.value, set: (v) => { inp.value = v; show(); }, input: inp };
}

export function choice(parent, { label, options, value, onChange }) {
  const box = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const btns = options.map((o) => {
    const val = typeof o === 'object' ? o.value : o;
    const txt = typeof o === 'object' ? o.label : String(o);
    const b = el('button', { type: 'button', class: 'seg-btn', role: 'radio', 'aria-checked': String(val === value), text: txt });
    b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-checked', 'false'));
      b.setAttribute('aria-checked', 'true');
      value = val;
      onChange && onChange(val);
    });
    return b;
  });
  box.append(...btns);
  parent.append(el('div', { class: 'ctl' }, el('span', { class: 'ctl-name' }, label), box));
  return { get: () => value };
}

export function button(parent, text, onClick, cls = 'btn') {
  const b = el('button', { type: 'button', class: cls, text });
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}

// A canvas that keeps its aspect ratio and redraws when resized.
export function canvasBox(parent, { ratio = 0.6, label, cls = '' } = {}) {
  const fig = el('figure', { class: 'plot ' + cls });
  if (label) fig.append(el('figcaption', { text: label }));
  const cv = el('canvas');
  fig.append(cv);
  parent.append(fig);
  const o = { fig, cv, ctx: cv.getContext('2d'), w: 0, h: 0, draw: null };
  const fit = () => {
    const w = Math.max(200, cv.clientWidth || fig.clientWidth);
    const h = Math.round(w * ratio);
    const d = window.devicePixelRatio || 1;
    if (o.w === w && o.h === h) return;
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
    cv.style.height = h + 'px';
    o.w = w; o.h = h;
    o.ctx.setTransform(d, 0, 0, d, 0, 0);
    o.draw && o.draw();
  };
  o.ro = new ResizeObserver(fit);
  o.ro.observe(fig);
  fit();
  o.redraw = () => { if (o.w) { o.ctx.clearRect(0, 0, o.w, o.h); o.draw && o.draw(); } };
  o.pos = (ev) => { const r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  o.destroy = () => o.ro.disconnect();
  return o;
}

// Make points on a canvas draggable. pick(p) returns a handle or null; move(handle, p) moves it.
// Works with a pointer and with the keyboard: Tab to the diagram, arrows move a ring cursor,
// Enter or Space picks up the nearest point and drops it again, Escape drops it.
export function draggable(box, { pick, move, end }) {
  let h = null;
  const cv = box.cv;
  cv.classList.add('drag-area');
  cv.addEventListener('pointerdown', (e) => {
    h = pick(box.pos(e));
    if (h) { cv.setPointerCapture(e.pointerId); cv.classList.add('dragging'); e.preventDefault(); }
  });
  cv.addEventListener('pointermove', (e) => { if (h) move(h, box.pos(e)); });
  const stop = () => { if (h) { h = null; cv.classList.remove('dragging'); end && end(); } };
  cv.addEventListener('pointerup', stop);
  cv.addEventListener('pointercancel', stop);

  // keyboard
  const cap = box.fig.querySelector('figcaption');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'application');
  cv.setAttribute('aria-label', (cap ? cap.textContent.replace(/[.\s]+$/, '') + '. ' : 'Interactive diagram. ') +
    'Arrow keys move the cursor, Enter picks up the nearest point and drops it, Shift with an arrow moves faster.');
  const ring = el('span', { class: 'kbd-cursor', 'aria-hidden': 'true' });
  const live = el('span', { class: 'sr-only', 'aria-live': 'polite' });
  const help = el('p', { class: 'kbd-help', text: 'Keyboard: Tab to the diagram, arrows move the ring, Enter picks up or drops a point.' });
  box.fig.append(ring, live, help);
  let kb = null; let held = null;
  const show = () => { ring.style.left = (cv.offsetLeft + kb.x) + 'px'; ring.style.top = (cv.offsetTop + kb.y) + 'px'; ring.classList.toggle('holding', !!held); };
  const nearest = (p0) => {
    if (pick(p0)) return p0;
    for (let r = 6; r < Math.max(box.w, box.h); r += 6) {
      for (let a = 0; a < 360; a += Math.max(4, 360 / (r / 2))) {
        const q = { x: p0.x + r * Math.cos(a * Math.PI / 180), y: p0.y + r * Math.sin(a * Math.PI / 180) };
        if (q.x < 0 || q.y < 0 || q.x > box.w || q.y > box.h) continue;
        if (pick(q)) return q;
      }
    }
    return null;
  };
  cv.addEventListener('focus', () => { if (!kb) kb = { x: box.w / 2, y: box.h / 2 }; box.fig.classList.add('kbd-on'); show(); });
  cv.addEventListener('blur', () => { box.fig.classList.remove('kbd-on'); if (held) { held = null; end && end(); } });
  cv.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 40 : (e.altKey ? 2 : 10);
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      e.preventDefault();
      kb = { x: Math.min(box.w, Math.max(0, kb.x + d[0])), y: Math.min(box.h, Math.max(0, kb.y + d[1])) };
      if (held) move(held, kb);
      show();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (held) { held = null; live.textContent = 'Dropped.'; end && end(); }
      else {
        const q = nearest(kb);
        if (q) { kb = q; held = pick(q); live.textContent = 'Picked up. Use the arrow keys to move it, Enter to drop.'; }
        else live.textContent = 'Nothing to pick up here.';
      }
      show();
    } else if (e.key === 'Escape' && held) {
      held = null; live.textContent = 'Dropped.'; end && end(); show();
    }
  });
}

// ---------- plotting ----------
export function niceTicks(a, b, n = 5) {
  const span = b - a;
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export function fmtNum(v) {
  const a = Math.abs(v);
  if (a >= 1e9) return +(v / 1e9).toFixed(1) + 'G';
  if (a >= 1e6) return +(v / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return +(v / 1e3).toFixed(1) + 'k';
  if (a !== 0 && a < 0.01) return v.toExponential(0);
  return String(+v.toFixed(2));
}

// Draws axes and returns {X, Y} mapping data to pixels.
export function axes(ctx, w, h, o) {
  const m = { l: 50, r: 12, t: 12, b: 34, ...(o.margin || {}) };
  const { xmin, xmax, ymin, ymax, xlog, ylog } = o;
  const tx = (v) => (xlog ? Math.log10(v) : v);
  const ty = (v) => (ylog ? Math.log10(v) : v);
  const X = (v) => m.l + ((tx(v) - tx(xmin)) / (tx(xmax) - tx(xmin))) * (w - m.l - m.r);
  const Y = (v) => h - m.b - ((ty(v) - ty(ymin)) / (ty(ymax) - ty(ymin))) * (h - m.t - m.b);
  ctx.save();
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = COL.muted;
  ctx.strokeStyle = COL.rule;
  ctx.lineWidth = 1;
  const xt = o.xticks || (xlog ? logTicks(xmin, xmax) : niceTicks(xmin, xmax, 6));
  const yt = o.yticks || (ylog ? logTicks(ymin, ymax) : niceTicks(ymin, ymax, 5));
  ctx.textAlign = 'center';
  for (const v of xt) {
    const x = X(v);
    ctx.beginPath(); ctx.moveTo(x, m.t); ctx.lineTo(x, h - m.b); ctx.stroke();
    ctx.fillText(o.xfmt ? o.xfmt(v) : fmtNum(v), x, h - m.b + 14);
  }
  ctx.textAlign = 'right';
  for (const v of yt) {
    const y = Y(v);
    ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke();
    ctx.fillText(o.yfmt ? o.yfmt(v) : fmtNum(v), m.l - 6, y + 4);
  }
  ctx.strokeStyle = COL.ink;
  ctx.beginPath(); ctx.moveTo(m.l, m.t); ctx.lineTo(m.l, h - m.b); ctx.lineTo(w - m.r, h - m.b); ctx.stroke();
  ctx.fillStyle = COL.ink;
  ctx.textAlign = 'center';
  if (o.xlabel) ctx.fillText(o.xlabel, (m.l + w - m.r) / 2, h - 4);
  if (o.ylabel) {
    ctx.save(); ctx.translate(11, (m.t + h - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.ylabel, 0, 0); ctx.restore();
  }
  ctx.restore();
  return { X, Y, m };
}

function logTicks(a, b) {
  const out = [];
  for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) {
    const v = Math.pow(10, e);
    if (v >= a * 0.999 && v <= b * 1.001) out.push(v);
  }
  return out;
}

export function line(ctx, pts, { color = COL.teal, width = 2, dash = null } = {}) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

export function dot(ctx, x, y, r, fill, stroke) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

export function label(ctx, txt, x, y, { color = COL.ink, align = 'left', size = 12, weight = 400, bg = null } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  if (bg) {
    const w = ctx.measureText(txt).width;
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.fillStyle = bg; ctx.fillRect(x0 - 4, y - size, w + 8, size + 6);
  }
  ctx.fillStyle = color;
  ctx.fillText(txt, x, y);
  ctx.restore();
}

export const fmtDb = (v) => (v >= 0 ? '+' : '') + v.toFixed(1) + ' dB';
