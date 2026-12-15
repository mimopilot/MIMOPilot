// Channel Quest: channel physics core.
// Small, dependency-free models ported from the ChannelLab ideas.
// Units: metres, seconds, Hz, dB / dBm unless a name says otherwise.

export const C0 = 299792458;

export const db = (x) => 10 * Math.log10(Math.max(x, 1e-30));
export const lin = (d) => Math.pow(10, d / 10);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lambda = (fGHz) => C0 / (fGHz * 1e9);

// Seeded random numbers (xorshift32) so every level plays the same way twice.
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function gauss(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
export const qfunc = (x) => 0.5 * erfc(x / Math.SQRT2);

// ---------- modulation ----------
export const MODS = {
  BPSK: { bits: 1 },
  QPSK: { bits: 2 },
  '16QAM': { bits: 4 },
  '64QAM': { bits: 6 },
};

// Bit error rate in AWGN, Gray mapping, SNR = Es/N0.
export function berTheory(mod, snrDb) {
  const g = lin(snrDb);
  if (mod === 'BPSK') return qfunc(Math.sqrt(2 * g));
  if (mod === 'QPSK') return qfunc(Math.sqrt(g));
  const M = mod === '16QAM' ? 16 : 64;
  const k = Math.log2(M);
  return Math.min(0.5, (4 / k) * (1 - 1 / Math.sqrt(M)) * qfunc(Math.sqrt((3 * g) / (M - 1))));
}

// Majority-vote repetition code over a channel with raw bit error p.
export function repetitionBer(p, r) {
  if (r <= 1) return p;
  let pe = 0;
  for (let k = Math.ceil((r + 1) / 2); k <= r; k++) pe += binom(r, k) * Math.pow(p, k) * Math.pow(1 - p, r - k);
  return pe;
}
function binom(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}

// Unit-average-power constellation points.
export function constellation(mod) {
  let pts = [];
  if (mod === 'BPSK') pts = [[-1, 0], [1, 0]];
  else if (mod === 'QPSK') pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  else {
    const m = mod === '16QAM' ? 4 : 8;
    for (let i = 0; i < m; i++) for (let q = 0; q < m; q++) pts.push([2 * i - m + 1, 2 * q - m + 1]);
  }
  const p = pts.reduce((s, [i, q]) => s + i * i + q * q, 0) / pts.length;
  const k = 1 / Math.sqrt(p);
  return pts.map(([i, q]) => [i * k, q * k]);
}

// ---------- link budget ----------
export const noiseDbm = (bwHz, nfDb = 7) => -174 + db(bwHz) + nfDb;
export const fspl1m = (fGHz) => 20 * Math.log10((4 * Math.PI * fGHz * 1e9) / C0);
export const pathLoss = (d, fGHz, n = 2) => fspl1m(fGHz) + 10 * n * Math.log10(Math.max(d, 1));

// Knife-edge diffraction loss (ITU-R P.526 approximation), v = Fresnel parameter.
export function knifeEdge(v) {
  if (v <= -0.78) return 0;
  return 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1);
}

// Smooth random shadowing field: sum of cosines with random directions.
export function shadowField(seed, sigmaDb, corrM) {
  const r = rng(seed);
  const N = 32;
  const waves = [];
  for (let i = 0; i < N; i++) {
    const th = r() * 2 * Math.PI;
    const k = ((2 * Math.PI) / corrM) * (0.5 + r());
    waves.push([k * Math.cos(th), k * Math.sin(th), r() * 2 * Math.PI]);
  }
  const a = sigmaDb * Math.sqrt(2 / N);
  return (x, y) => {
    let s = 0;
    for (const [kx, ky, ph] of waves) s += Math.cos(kx * x + ky * y + ph);
    return a * s;
  };
}

// Same idea in one dimension (for walks along a street).
export function shadow1d(seed, sigmaDb, corrM) {
  const f = shadowField(seed, sigmaDb, corrM);
  return (x) => f(x, 0);
}

// ---------- geometry ----------
export function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  if (t > 1e-9 && t < 1 - 1e-9 && u >= 0 && u <= 1) return { t, u, x: ax + t * (bx - ax), y: ay + t * (by - ay) };
  return null;
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function mirror(p, w) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const L2 = dx * dx + dy * dy;
  const t = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L2;
  const fx = w.x1 + t * dx, fy = w.y1 + t * dy;
  return { x: 2 * fx - p.x, y: 2 * fy - p.y };
}

// Ray tracer: line of sight, first-order reflections off walls, single-bounce scatterers.
// Returns paths with length, complex gain, delay and angle of arrival (seen from rx).
export function traceRays(scene, tx, rx, fGHz) {
  const lam = lambda(fGHz);
  const k = (2 * Math.PI) / lam;
  const walls = scene.walls || [];
  const blocked = (a, b, skip) =>
    walls.some((w, i) => i !== skip && w.block !== false && segIntersect(a.x, a.y, b.x, b.y, w.x1, w.y1, w.x2, w.y2));
  const paths = [];
  const add = (L, g, pts, kind) => {
    const amp = (Math.abs(g) * lam) / (4 * Math.PI * L);
    const ph = -k * L + (g < 0 ? Math.PI : 0);
    const last = pts[pts.length - 2];
    paths.push({ L, amp, ph, re: amp * Math.cos(ph), im: amp * Math.sin(ph), delay: L / C0, aoa: Math.atan2(last.y - rx.y, last.x - rx.x), pts, kind });
  };
  if (!blocked(tx, rx, -1)) add(dist(tx, rx), 1, [tx, rx], 'los');
  walls.forEach((w, i) => {
    if (!w.reflect) return;
    const im = mirror(tx, w);
    const hit = segIntersect(im.x, im.y, rx.x, rx.y, w.x1, w.y1, w.x2, w.y2);
    if (!hit) return;
    const P = { x: hit.x, y: hit.y };
    if (blocked(tx, P, i) || blocked(P, rx, i)) return;
    add(dist(im, rx), -(w.gamma ?? 0.7), [tx, P, rx], 'ref');
  });
  (scene.scatterers || []).forEach((s) => {
    if (blocked(tx, s, -1) || blocked(s, rx, -1)) return;
    const L = dist(tx, s) + dist(s, rx);
    add(L, s.g, [tx, s, rx], 'sca');
  });
  let re = 0, im = 0;
  for (const p of paths) { re += p.re; im += p.im; }
  return { paths, gainDb: db(re * re + im * im), re, im };
}

export function rmsDelaySpread(paths) {
  const P = paths.map((p) => p.amp * p.amp);
  const S = P.reduce((a, b) => a + b, 0);
  if (!S) return 0;
  const m = paths.reduce((a, p, i) => a + P[i] * p.delay, 0) / S;
  const m2 = paths.reduce((a, p, i) => a + P[i] * p.delay * p.delay, 0) / S;
  return Math.sqrt(Math.max(0, m2 - m * m));
}
