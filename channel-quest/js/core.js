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

// ---------- fading statistics ----------
export function besselJ0(x) {
  // Abramowitz & Stegun 9.4.1 / 9.4.3
  const ax = Math.abs(x);
  if (ax <= 3) {
    const y = (x / 3) ** 2;
    return 1 - 2.2499997 * y + 1.2656208 * y ** 2 - 0.3163866 * y ** 3 + 0.0444479 * y ** 4 - 0.0039444 * y ** 5 + 0.00021 * y ** 6;
  }
  const y = 3 / ax;
  const f0 = 0.79788456 - 0.00000077 * y - 0.0055274 * y ** 2 - 0.00009512 * y ** 3 + 0.00137237 * y ** 4 - 0.00072805 * y ** 5 + 0.00014476 * y ** 6;
  const t0 = ax - 0.78539816 - 0.04166397 * y - 0.00003954 * y ** 2 + 0.00262573 * y ** 3 - 0.00054125 * y ** 4 - 0.00029333 * y ** 5 + 0.00013558 * y ** 6;
  return (f0 * Math.cos(t0)) / Math.sqrt(ax);
}
export function besselI0(x) {
  let s = 1, t = 1;
  for (let k = 1; k < 60; k++) { t *= (x / (2 * k)) ** 2; s += t; if (t < 1e-14 * s) break; }
  return s;
}
// Marcum Q1(a, b) by numerical integration of the Rician density (good enough for the game).
export function marcumQ1(a, b) {
  if (b <= 0) return 1;
  const top = a + b + 12;
  const n = 4000, h = (top - b) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const x = b + i * h;
    const v = x * Math.exp(-(x * x + a * a) / 2 + Math.log(besselI0s(a * x)) + a * x);
    s += (i === 0 || i === n ? 0.5 : 1) * v;
  }
  return Math.min(1, s * h);
}
// exponentially scaled I0: I0(x)·e^(−x)
export function besselI0s(x) {
  if (x < 15) return besselI0(x) * Math.exp(-x);
  return (1 / Math.sqrt(2 * Math.PI * x)) * (1 + 1 / (8 * x) + 9 / (128 * x * x));
}
// Outage = P(SNR < threshold) when mean SNR is M times the threshold (linear).
export const rayleighOutage = (M) => 1 - Math.exp(-1 / M);
export const selectionOutage = (M, N) => Math.pow(rayleighOutage(M), N);
export function mrcOutage(M, N) {
  const x = 1 / M;
  let s = 0, t = 1;
  for (let k = 0; k < N; k++) { s += t; t *= x / (k + 1); }
  return Math.max(0, 1 - Math.exp(-x) * s);
}
export function ricianOutage(M, K) {
  // |h|² normalised to mean 1; outage if |h|² < 1/M
  return 1 - marcumQ1(Math.sqrt(2 * K), Math.sqrt((2 * (K + 1)) / M));
}

// Sum-of-sinusoids fading generator (Clarke/Jakes) with optional line of sight.
export function fadingProcess(seed, { fd = 10, K = 0, N = 24 } = {}) {
  const r = rng(seed);
  const comps = Array.from({ length: N }, () => ({ a: 2 * Math.PI * r(), ph: 2 * Math.PI * r() }));
  const s = 1 / Math.sqrt(N);
  const kl = Math.sqrt(K / (K + 1)), ks = Math.sqrt(1 / (K + 1));
  const phLos = 2 * Math.PI * r();
  return (t) => {
    let re = 0, im = 0;
    for (const c of comps) { const w = 2 * Math.PI * fd * Math.cos(c.a) * t + c.ph; re += Math.cos(w); im += Math.sin(w); }
    re = ks * s * re + kl * Math.cos(2 * Math.PI * fd * 0.7 * t + phLos);
    im = ks * s * im + kl * Math.sin(2 * Math.PI * fd * 0.7 * t + phLos);
    return { re, im, p: re * re + im * im };
  };
}

// ---------- small complex linear algebra (for MU-MIMO) ----------
export const cx = (re, im = 0) => ({ re, im });
export const cmul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
export const cadd = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
export const cconj = (a) => ({ re: a.re, im: -a.im });
export const cabs2 = (a) => a.re * a.re + a.im * a.im;
export function cinv(A) {
  const n = A.length;
  const M = A.map((row, i) => [...row.map((v) => ({ ...v })), ...Array.from({ length: n }, (_, j) => cx(i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (cabs2(M[r][c]) > cabs2(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c], dd = cabs2(d);
    if (dd < 1e-14) return null;
    const inv = { re: d.re / dd, im: -d.im / dd };
    M[c] = M[c].map((v) => cmul(v, inv));
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c];
      M[r] = M[r].map((v, k) => ({ re: v.re - (f.re * M[c][k].re - f.im * M[c][k].im), im: v.im - (f.re * M[c][k].im + f.im * M[c][k].re) }));
    }
  }
  return M.map((row) => row.slice(n));
}

export function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
// Gamma(shape k, scale 1) sample (Marsaglia and Tsang).
export function gammaSample(r, k) {
  if (k < 1) return gammaSample(r, k + 1) * Math.pow(r(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { x = gauss(r); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
