/*
 * Home page motion: offshore platform canvas, hero glitch-in/out, green horizon glow,
 * pinned stats reveals, scroll-scrubbed process scene, scroll hint and pause button.
 *
 * Ported from the inline <script> in design-reference/index.html. The maths, timings and
 * drawing order are unchanged; only types, locale strings, next/font family names and a
 * full teardown (for React StrictMode and route changes) were added.
 */

export type HomeMotionOptions = {
  pins: string[]; // canvas pin labels: drill cuttings, lab test, bricks
  pauseLabel: string;
  playLabel: string;
};

type Obj = { x: number[]; y: number[]; z: number[]; nx: number[]; ny: number[]; nz: number[]; c: number[]; occl: boolean };
type Tint = string[] | undefined;
type Box = [number, number, number, number, number, number, Tint];
type Cyl = [number, number, number, number, number, boolean, Tint];
type V3 = [number, number, number];
type Proj = { cx: number; cy: number; S: number; k: number; ca: number; sa: number; ct: number; st: number };
type Pass = 'back' | 'front' | 'all';

export function startHomeMotion(opts: HomeMotionOptions): () => void {
  const H = document.documentElement;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll(s)] as T[];
  const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeIO = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOC = (t: number) => 1 - Math.pow(1 - t, 3);
  const ss = (t: number) => t * t * (3 - 2 * t);
  const D2R = Math.PI / 180;

  /* ---------- teardown bookkeeping ---------- */
  let alive = true;
  const anims: Animation[] = [];
  const offs: Array<() => void> = [];
  const on = (t: EventTarget, ev: string, fn: EventListener, o?: AddEventListenerOptions) => {
    t.addEventListener(ev, fn, o);
    offs.push(() => t.removeEventListener(ev, fn, o));
  };
  const track = (a: Animation) => {
    anims.push(a);
    return a;
  };

  if (window.CSS && 'registerProperty' in CSS) {
    try {
      CSS.registerProperty({ name: '--hl', syntax: '<number>', inherits: true, initialValue: '1' });
    } catch {
      /* already registered */
    }
  }

  /* ---------- fonts (next/font hashes family names) ---------- */
  const monoFamily = getComputedStyle(H).getPropertyValue('--font-jbm').trim() || '"JetBrains Mono"';

  /* ---------- seeded random ---------- */
  let seed = 20261118;
  const rnd = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  void rnd; // kept from the prototype (unused there too)

  /* ---------- offshore platform points ---------- */
  const PAL = ['#111111', '#0E6B57', '#c97a2b', '#3fa384', '#9fdcc6', '#b5653f', '#d0632f', '#d99a17', '#e2622b', '#1f6f78'];
  const mk = (occl: boolean): Obj => ({ x: [], y: [], z: [], nx: [], ny: [], nz: [], c: [], occl });
  const push = (o: Obj, x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number) => {
    o.x.push(x); o.y.push(y); o.z.push(z); o.nx.push(nx); o.ny.push(ny); o.nz.push(nz); o.c.push(c);
  };
  const polar = (a: number, r: number): [number, number] => [r * Math.sin(a * D2R), r * Math.cos(a * D2R)];
  const TAU = Math.PI * 2;
  const solid = mk(true), wire = mk(false), buoy = mk(true);
  const legRef: number[] = [], boxes: Box[] = [], cyls: Cyl[] = [];
  const Lp = (a: number, b: number, n: number, i: number) => a + ((b - a) * i) / n;
  function box(o: Obj, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, st: number,
    cf: (x: number, y: number, z: number, f: string) => number, tint?: string[]) {
    boxes.push([x0, x1, y0, y1, z0, z1, tint]);
    const nx = Math.max(1, Math.round((x1 - x0) / st)), ny = Math.max(1, Math.round((y1 - y0) / st)), nz = Math.max(1, Math.round((z1 - z0) / st));
    for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) { const y = Lp(y0, y1, ny, j), z = Lp(z0, z1, nz, k); push(o, x0, y, z, -1, 0, 0, cf(x0, y, z, 's')); push(o, x1, y, z, 1, 0, 0, cf(x1, y, z, 's')); }
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const x = Lp(x0, x1, nx, i), z = Lp(z0, z1, nz, k); push(o, x, y1, z, 0, 1, 0, cf(x, y1, z, 't')); push(o, x, y0, z, 0, -1, 0, cf(x, y0, z, 'b')); }
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = Lp(x0, x1, nx, i), y = Lp(y0, y1, ny, j); push(o, x, y, z0, 0, 0, -1, cf(x, y, z0, 's')); push(o, x, y, z1, 0, 0, 1, cf(x, y, z1, 's')); }
  }
  function cyl(o: Obj, cx: number, cz: number, r: number, y0: number, y1: number, st: number,
    cf: (y: number) => number, ref: number[] | null, tint?: string[]) {
    cyls.push([cx, cz, r, y0, y1, o === buoy, tint]);
    let rg = 0;
    for (let y = y0; y <= y1 + 1e-6; y += st, rg++) {
      const n = Math.max(6, Math.round((TAU * r) / st));
      for (let i = 0; i < n; i++) {
        const th = ((i + (rg % 2 ? 0.5 : 0)) / n) * TAU, x = cx + r * Math.sin(th), z = cz + r * Math.cos(th);
        push(o, x, y, z, Math.sin(th), 0, Math.cos(th), cf(y));
        if (ref && y > -1) ref.push(x, -2 - y, z);
      }
    }
  }
  function line(o: Obj, A: V3, B: V3, st: number, c: number) {
    const d = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(1, Math.round(d / st));
    for (let i = 0; i <= n; i++) push(o, Lp(A[0], B[0], n, i), Lp(A[1], B[1], n, i), Lp(A[2], B[2], n, i), 0, 0, 0, c);
  }
  function lattice(o: Obj, P0: V3, P1: V3, w: number, st: number, c: number) {
    const dx = P1[0] - P0[0], dz = P1[2] - P0[2], L = Math.hypot(dx, dz) || 1, px = (-dz / L) * w, pz = (dx / L) * w;
    const A0: V3 = [P0[0] + px, P0[1], P0[2] + pz], B0: V3 = [P0[0] - px, P0[1], P0[2] - pz], A1: V3 = [P1[0] + px * 0.4, P1[1], P1[2] + pz * 0.4], B1: V3 = [P1[0] - px * 0.4, P1[1], P1[2] - pz * 0.4];
    line(o, A0, A1, st, c); line(o, B0, B1, st, c);
    const n = 7;
    const l = (A: V3, B: V3, t: number): V3 => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; line(o, l(A0, A1, t0), l(B0, B1, t1), st, c); line(o, l(B0, B1, t1), l(A0, A1, t1), st, c); }
  }
  /* deck + hull */
  box(solid, -0.9, 0.9, -0.42, -0.3, -0.62, 0.62, 0.05, (x, y, z, f) => (f === 's' ? (y > -0.37 ? 8 : 9) : 0), ['#cfe4e6', '#f6faf9']);
  /* legs with braces and reflections */
  const LEGS: Array<[number, number]> = [[-0.55, -0.42], [0.55, -0.42], [0.55, 0.42], [-0.55, 0.42]];
  LEGS.forEach(([lx, lz]) => cyl(solid, lx, lz, 0.12, -1, -0.43, 0.05, (y) => (y > -0.57 ? 8 : 9), legRef, ['#a9cfd3', '#e9f4f5', '#c2dde0']));
  for (let i = 0; i < 4; i++) {
    const a = LEGS[i], b = LEGS[(i + 1) % 4];
    line(wire, [a[0], -0.95, a[1]], [b[0], -0.5, b[1]], 0.035, 0);
    line(wire, [b[0], -0.95, b[1]], [a[0], -0.5, a[1]], 0.035, 0);
    line(wire, [a[0], -0.72, a[1]], [b[0], -0.72, b[1]], 0.04, 0);
  }
  line(wire, [0, -0.42, 0.05], [0, -1.02, 0.05], 0.035, 0);
  /* living quarters with windows + railing */
  box(solid, -0.85, -0.32, -0.3, 0.16, -0.56, -0.06, 0.048, (x, y, z, f) => (f === 's' && ((y > -0.18 && y < -0.1) || (y > -0.02 && y < 0.06)) ? 9 : 0), ['#f7efe3', '#ffffff']);
  ([[-0.85, -0.56], [-0.32, -0.56], [-0.32, -0.06], [-0.85, -0.06]] as Array<[number, number]>).forEach((p, i, a) => {
    const q = a[(i + 1) % 4];
    line(wire, [p[0], 0.24, p[1]], [q[0], 0.24, q[1]], 0.04, 7);
  });
  /* process module + helipad */
  box(solid, 0.28, 0.86, -0.3, 0.04, -0.08, 0.56, 0.048, (x, y, z, f) => (f === 's' ? (y > -0.17 && y < -0.09 ? 9 : 8) : 0), ['#fbd9c2', '#fff7f0']);
  for (let r = 0.08; r <= 0.25; r += 0.17) {
    const n = Math.round((TAU * r) / 0.035);
    for (let i = 0; i < n; i++) { const th = (i / n) * TAU; push(solid, 0.57 + r * Math.sin(th), 0.046, 0.24 + r * Math.cos(th), 0, 1, 0, r > 0.2 ? 7 : 1); }
  }
  const hs = solid.ny.length;
  line(solid, [0.51, 0.047, 0.17], [0.51, 0.047, 0.31], 0.03, 0);
  line(solid, [0.63, 0.047, 0.17], [0.63, 0.047, 0.31], 0.03, 0);
  line(solid, [0.51, 0.047, 0.24], [0.63, 0.047, 0.24], 0.03, 0);
  for (let i = hs; i < solid.ny.length; i++) solid.ny[i] = 1;
  /* storage tanks */
  cyl(solid, -0.14, 0.42, 0.075, -0.3, -0.12, 0.045, (y) => (y > -0.16 ? 8 : 7), null, ['#f2dca8', '#fff8e8', '#f6e6c2']);
  cyl(solid, 0.06, 0.44, 0.075, -0.3, -0.12, 0.045, (y) => (y > -0.16 ? 8 : 7), null, ['#f2dca8', '#fff8e8', '#f6e6c2']);
  /* derrick */
  const DY = [-0.3, -0.05, 0.18, 0.38, 0.56, 0.72, 0.86, 0.97, 1.05], dh = (y: number) => 0.2 + (0.05 - 0.2) * ((y + 0.3) / 1.35);
  const SQ: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const corner = (i: number, y: number): V3 => { const h = dh(y), s = SQ[i]; return [s[0] * h, y, 0.05 + s[1] * h]; };
  for (let i = 0; i < 4; i++) line(wire, corner(i, -0.3), corner(i, 1.05), 0.032, 9);
  for (let j = 0; j < DY.length; j++) for (let i = 0; i < 4; i++) {
    line(wire, corner(i, DY[j]), corner((i + 1) % 4, DY[j]), 0.035, 9);
    if (j < DY.length - 1) line(wire, corner(i, DY[j]), corner((i + 1) % 4, DY[j + 1]), 0.035, 9);
  }
  box(solid, -0.08, 0.08, 1.05, 1.13, -0.03, 0.13, 0.03, () => 8, ['#fbd0b6', '#ffe9dc']);
  for (let i = 0; i < 4; i++) { const a = SQ[i], b = SQ[(i + 1) % 4]; line(wire, [a[0] * 0.3, 0.38, 0.05 + a[1] * 0.3], [b[0] * 0.3, 0.38, 0.05 + b[1] * 0.3], 0.035, 7); }
  /* beacon tower */
  const TW = [0.66, -0.44];
  for (let i = 0; i < 4; i++) {
    const a = SQ[i], b = SQ[(i + 1) % 4];
    line(wire, [TW[0] + a[0] * 0.05, -0.3, TW[1] + a[1] * 0.05], [TW[0] + a[0] * 0.03, 0.72, TW[1] + a[1] * 0.03], 0.035, 8);
    for (let y = -0.3; y < 0.7; y += 0.17) line(wire, [TW[0] + a[0] * 0.045, y, TW[1] + a[1] * 0.045], [TW[0] + b[0] * 0.04, y + 0.17, TW[1] + b[1] * 0.04], 0.035, y > 0.2 ? 0 : 8);
  }
  const BEACON: V3 = [TW[0], 0.76, TW[1]];
  /* crane */
  cyl(solid, -0.78, 0.42, 0.065, -0.3, -0.07, 0.04, () => 7, null, ['#f0d590', '#fff6dc', '#f4e2b0']);
  const CT: V3 = [-1.42, 0.6, 0.8];
  lattice(wire, [-0.78, -0.06, 0.42], CT, 0.04, 0.035, 7);
  line(wire, CT, [CT[0], -0.22, CT[2]], 0.05, 0);
  /* barges: lab + bricks */
  const [LBx, LBz] = polar(-55, 1.42), [BRx, BRz] = polar(40, 1.35);
  box(solid, LBx - 0.2, LBx + 0.2, -1.01, -0.94, LBz - 0.09, LBz + 0.09, 0.04, () => 0);
  box(solid, LBx - 0.11, LBx + 0.07, -0.94, -0.84, LBz - 0.06, LBz + 0.06, 0.035, () => 1);
  box(solid, BRx - 0.2, BRx + 0.2, -1.01, -0.94, BRz - 0.09, BRz + 0.09, 0.04, () => 0);
  box(solid, BRx - 0.13, BRx + 0.13, -0.94, -0.84, BRz - 0.06, BRz + 0.06, 0.035, () => 5);
  /* buoy (bobs) */
  const [BYx, BYz] = polar(-125, 1.5);
  cyl(buoy, BYx, BYz, 0.075, -1.03, -0.92, 0.035, () => 6, null);
  cyl(buoy, BYx, BYz, 0.04, -0.92, -0.7, 0.035, (y) => (y > -0.84 && y < -0.79 ? 4 : 6), null);
  /* water */
  const WR = 1.95, water: number[] = [];
  {
    let row = 0;
    for (let z = -WR; z <= WR; z += 0.068, row++) for (let x = -WR + (row % 2 ? 0.034 : 0); x <= WR; x += 0.078) { const r = Math.hypot(x, z); if (r < WR) water.push(x, z, r); }
  }
  const pins: Array<{ p: V3; t: string }> = [
    { p: [-0.45, -0.29, 0.62], t: opts.pins[0] },
    { p: [LBx, -0.82, LBz], t: opts.pins[1] },
    { p: [BRx, -0.82, BRz], t: opts.pins[2] },
  ];
  function arcLine(A: V3, B: V3, lift: number): V3[] {
    const P: V3[] = [];
    for (let i = 0; i <= 48; i++) { const t = i / 48; P.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + lift * Math.sin(Math.PI * t), A[2] + (B[2] - A[2]) * t]); }
    return P;
  }
  function arcPol(a0: number, r0: number, y0: number, a1: number, r1: number, y1: number, lift: number): V3[] {
    const P: V3[] = [];
    for (let i = 0; i <= 48; i++) { const t = i / 48, a = (a0 + (a1 - a0) * t) * D2R, r = r0 + (r1 - r0) * t; P.push([r * Math.sin(a), y0 + (y1 - y0) * t + lift * Math.sin(Math.PI * t), r * Math.cos(a)]); }
    return P;
  }
  const arcs = [arcLine(pins[0].p, pins[1].p, 0.6), arcPol(-55, 1.42, -0.82, 40, 1.35, -0.82, 0.45)];

  /* ---------- DOM ---------- */
  const hwrap = $('.hwrap'), hero = $('.hero'), hf = $('.hf'), gwrap = $('.gwrap'), cv = $<HTMLCanvasElement>('#tank');
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D;
  const copy = $('.copy'), hlLines = $$('.hl .ln'), logoNav = $$('.logo,.vnav'), hz = $('.hz');
  const trackEl = $('.track'), scene = $('.scene'), rigSvg = $<SVGSVGElement>('#rig'), rigg = $<SVGGElement>('#rigg'), band = $('.band'), giant = $('.giant'), strip = $('.strip'), cards = $$('.card'), readout = $('.readout b');
  const barrel = $<SVGGElement>('#barrel'), stream = $<SVGPathElement>('#stream'), fw = $<SVGRectElement>('#fw'), stamp = $<SVGGElement>('#stamp'), belt = $<SVGLineElement>('#belt'), puffs = $$<SVGCircleElement>('#puffs circle');
  const SVGNS = 'http://www.w3.org/2000/svg', bricksG = $<SVGGElement>('#bricks'), bricks: Array<{ el: SVGGElement; x: number; y: number }> = [];
  [[0, 4], [1, 3], [0, 4], [1, 3]].forEach(([off, n], r) => {
    for (let c = 0; c < n; c++) {
      const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('opacity', '0');
      const re = document.createElementNS(SVGNS, 'rect');
      re.setAttribute('width', '52'); re.setAttribute('height', '24'); re.setAttribute('rx', '3'); re.setAttribute('fill', '#b5653f'); re.setAttribute('stroke', '#8a4a2c'); re.setAttribute('stroke-width', '1.5');
      const hl = document.createElementNS(SVGNS, 'line');
      hl.setAttribute('x1', '6'); hl.setAttribute('y1', '6'); hl.setAttribute('x2', '30'); hl.setAttribute('y2', '6'); hl.setAttribute('stroke', '#d08a63'); hl.setAttribute('stroke-width', '2.5'); hl.setAttribute('stroke-linecap', 'round');
      g.append(re, hl); bricksG.append(g);
      bricks.push({ el: g, x: 1200 + off * 27 + c * 54, y: 729 - 26 * (r + 1) });
    }
  });

  let vw = 0, vh = 0, uc = 1, us = 1, u = 1, mPort = false, mLand = false, mHp = false, sticky = false, heroH = 0, wrapH = 0, dpr = 1, cw = 1, ch = 1;
  let T3 = { cx: 0, cy: 0, S: 1, k: 1 };
  let SC = { s: 1, ox: 0, oy: 0, edge: 0 };
  const A = 2.4;
  let B = 1, trackTop = 0, stripW = 0, gW = 0;

  function layout() {
    if (!alive) return;
    vw = H.clientWidth; vh = H.clientHeight;
    mPort = vw <= vh; mLand = !mPort && vh < 500; mHp = mPort || mLand || vw < 768; sticky = !mPort && !mLand;
    H.classList.toggle('m-port', mPort); H.classList.toggle('m-land', mLand); H.classList.toggle('m-hp', mHp); H.classList.toggle('sticky', sticky);
    uc = Math.min(vw / 1440, vh / 900);
    if (!mPort && vh < 520) uc = Math.min(vw / 1440, Math.max(vh / 900, 0.6));
    us = vw / 1440;
    u = mLand ? vh / 430 : mHp ? Math.min(vw / 430, 1.4) : Math.min(vw / 1440, vh / 960);
    H.style.setProperty('--uc', uc + 'px'); H.style.setProperty('--us', us + 'px'); H.style.setProperty('--u', u + 'px');
    if (mPort) { hero.style.height = ''; hf.style.top = ''; }
    else if (mLand) { const copyBottom = (280 + 14 + 330 + 21 + 60 + 22 + 48) * uc + 28; hero.style.height = Math.max(vh, 900 * uc, copyBottom) + 'px'; hf.style.top = '0px'; }
    else { hero.style.height = ''; hf.style.top = Math.max(0, (vh - 900 * uc) / 2) + 'px'; }
    heroH = hero.offsetHeight;
    wrapH = sticky ? 1.65 * vh : Math.max(1.65 * vh, heroH + 0.12 * vh);
    hwrap.style.height = wrapH + 'px';
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = gwrap.getBoundingClientRect(); cw = r.width; ch = r.height;
    cv.width = Math.max(1, Math.round(cw * dpr)); cv.height = Math.max(1, Math.round(ch * dpr));
    if (mPort) { const S = cw * 0.235; T3 = { cx: cw * 0.5, cy: ch * 0.42, S, k: S / 190 }; }
    else { const uv = Math.max(vw / 1440, heroH / 900), ox = vw - 1440 * uv, oy = Math.min(0, (heroH - 900 * uv) / 2); T3 = { cx: ox + 1110 * uv, cy: oy + 430 * uv, S: 190 * uv, k: uv }; }
    let s: number, ox: number, oy: number;
    if (mPort) { s = (1.55 * vw) / 1600; ox = vw * 0.5 - 0.45 * 1600 * s; oy = 0.36 * vh - 405 * s; }
    else { s = Math.max(vw / 1600, vh / 900); ox = (vw - 1600 * s) / 2; oy = (vh - 900 * s) / 2; }
    rigSvg.style.width = 1600 * s + 'px'; rigSvg.style.height = 900 * s + 'px'; rigSvg.style.left = ox + 'px'; rigSvg.style.top = oy + 'px';
    SC = { s, ox, oy, edge: oy + 405 * s };
    giant.style.top = SC.edge - 240 * u + 'px';
    strip.style.top = SC.edge + (mLand ? 14 : mHp ? 44 : 76) * u + 'px';
    stripW = strip.scrollWidth; gW = giant.scrollWidth;
    B = ((stripW + 0.45 * vw) / vw) * 1.1;
    trackEl.style.height = (1 + A + B) * vh + 'px';
    trackTop = trackEl.getBoundingClientRect().top + window.scrollY;
  }

  /* ---------- animations ---------- */
  const GC = '14,107,87';
  function glitch(el: HTMLElement, delay: number) {
    if (RM) { el.classList.remove('ent'); el.dataset.done = '1'; return; }
    const a = track(el.animate([
      { offset: 0, opacity: 0, clipPath: 'inset(0 100% 0 0)', transform: 'translateX(-.05em)', textShadow: `-.12em 0 0 rgba(${GC},.8), .07em 0 0 rgba(17,17,17,.25)` },
      { offset: 0.3, opacity: 1, clipPath: 'inset(0 38% 0 0)', transform: 'translateX(.035em)', textShadow: `.09em 0 0 rgba(${GC},.65), -.05em 0 0 rgba(17,17,17,.3)` },
      { offset: 0.55, opacity: 0.8, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(-.018em)', textShadow: `-.045em 0 0 rgba(${GC},.55), .025em 0 0 rgba(17,17,17,.2)` },
      { offset: 0.78, opacity: 1, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(.008em)', textShadow: `.015em 0 0 rgba(${GC},.35), 0 0 0 rgba(17,17,17,0)` },
      { offset: 1, opacity: 1, clipPath: 'inset(0 0% 0 0)', transform: 'translateX(0)', textShadow: `0 0 0 rgba(${GC},0), 0 0 0 rgba(17,17,17,0)` },
    ], { duration: 900, delay, easing: 'steps(14,end)', fill: 'backwards' }));
    a.onfinish = () => { el.classList.remove('ent'); el.dataset.done = '1'; };
  }
  function fadeUp(el: HTMLElement, delay: number, dur: number, dy: number) {
    if (RM) { el.classList.remove('ent'); return; }
    const a = track(el.animate([{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: dur, delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
    a.onfinish = () => el.classList.remove('ent');
  }

  /* ---------- platform drawing ---------- */
  const BK: number[][] = [];
  for (let i = 0; i < PAL.length * 5; i++) BK.push([]);
  let t0 = performance.now();
  function proj(x: number, y: number, z: number, P: Proj): V3 {
    const xr = x * P.ca + z * P.sa, zr = -x * P.sa + z * P.ca;
    return [P.cx + P.S * xr, P.cy - P.S * (y * P.ct - zr * P.st), y * P.st + zr * P.ct];
  }
  function flush(fade: number, alphaFn: (b: number) => number) {
    for (let ci = 0; ci < PAL.length; ci++) for (let b = 0; b < 5; b++) {
      const arr = BK[ci * 5 + b];
      if (!arr.length) continue;
      ctx.globalAlpha = fade * alphaFn(b); ctx.fillStyle = PAL[ci]; ctx.beginPath();
      for (let j = 0; j < arr.length; j += 3) { ctx.moveTo(arr[j] + arr[j + 2], arr[j + 1]); ctx.arc(arr[j], arr[j + 1], arr[j + 2], 0, TAU); }
      ctx.fill(); arr.length = 0;
    }
  }
  const OLc = (v: number) => Math.min(1, Math.max(0, v));
  function drawObj(o: Obj, P: Proj, pass: Pass, fade: number, dy = 0) {
    const base = Math.max(0.75, 1.35 * P.k), n = o.x.length;
    for (let i = 0; i < n; i++) {
      const x = o.x[i], y = o.y[i] + dy, z = o.z[i];
      const xr = x * P.ca + z * P.sa, zr = -x * P.sa + z * P.ca, zz = y * P.st + zr * P.ct;
      let b: number, r: number;
      if (o.occl) {
        const nzz = o.ny[i] * P.st + (-o.nx[i] * P.sa + o.nz[i] * P.ca) * P.ct;
        if (nzz <= 0.02) continue;
        const nn = Math.min(1, nzz); b = Math.min(4, Math.floor(nn * 5.5)); r = base * (0.5 + 0.5 * Math.sqrt(nn));
      } else {
        if (pass === 'back' && zz >= 0) continue;
        if (pass === 'front' && zz < 0) continue;
        const d = OLc(0.5 + zz * 0.5); b = Math.min(4, 1 + Math.floor(d * 4)); r = base * (0.55 + 0.35 * d);
      }
      BK[o.c[i] * 5 + b].push(P.cx + P.S * xr, P.cy - P.S * (y * P.ct - zr * P.st), r);
    }
    flush(fade, (b) => 0.22 + b * 0.19);
  }
  function drawWater(P: Proj, T: number, fade: number) {
    {
      const c = proj(0, -1, 0, P);
      ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(1, P.st);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, WR * P.S);
      g.addColorStop(0, 'rgba(95,211,168,.22)'); g.addColorStop(0.7, 'rgba(95,211,168,.10)'); g.addColorStop(1, 'rgba(95,211,168,0)');
      ctx.globalAlpha = fade; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, WR * P.S, 0, TAU); ctx.fill(); ctx.restore();
    }
    const base = Math.max(0.7, 1.15 * P.k), n = water.length, tt = RM ? 0 : T;
    for (let i = 0; i < n; i += 3) {
      const x = water[i], z = water[i + 1], r = water[i + 2];
      const w = Math.sin(x * 4 + tt * 1.4) * 0.6 + Math.sin(z * 5.2 - tt * 1.1) * 0.4 + Math.sin((x + z) * 7 + tt * 2) * 0.25;
      const y = -1 + 0.016 * w, edge = 1 - Math.pow(r / WR, 2.6);
      if (edge <= 0.02) continue;
      const xr = x * P.ca + z * P.sa, zr = -x * P.sa + z * P.ca;
      const b = Math.min(4, Math.floor(edge * (0.75 + 0.25 * w) * 5));
      if (b < 0) continue;
      BK[(w > 0.35 ? 4 : 3) * 5 + b].push(P.cx + P.S * xr, P.cy - P.S * (y * P.ct - zr * P.st), base * (0.6 + 0.4 * edge));
    }
    flush(fade, (b) => 0.12 + b * 0.17);
    // leg reflections
    ctx.globalAlpha = fade * 0.16; ctx.fillStyle = '#0E6B57'; ctx.beginPath();
    const rr = base * 0.8;
    for (let i = 0; i < legRef.length; i += 3) {
      const y = legRef[i + 1];
      const wob = 0.02 * Math.sin(y * 26 + tt * 3);
      const p = proj(legRef[i] + wob, y, legRef[i + 2], P);
      const fadeD = (y + 1.6) / 0.6;
      if (fadeD <= 0) continue;
      ctx.moveTo(p[0] + rr, p[1]); ctx.arc(p[0], p[1], rr, 0, TAU);
    }
    ctx.fill();
  }
  function drawArcs(P: Proj, pass: Pass, T: number, fade: number) {
    ctx.lineWidth = Math.max(1, 1.2 * P.k); ctx.strokeStyle = '#0E6B57'; ctx.lineCap = 'round';
    arcs.forEach((pts, i) => {
      const prog = RM ? 1 : clamp((T - 1 - i * 0.18) / 1.1);
      if (prog <= 0) return;
      const pp = pts.map((p) => proj(p[0], p[1], p[2], P));
      const last = Math.floor(prog * (pp.length - 1));
      ctx.globalAlpha = fade * 0.85; ctx.beginPath();
      for (let j = 0; j < last; j++) { const a = pp[j], b = pp[j + 1], mz = (a[2] + b[2]) / 2; if ((pass === 'back') !== (mz < 0)) continue; ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
      if (prog >= 1) {
        for (let k = 0; k < 3; k++) {
          const f = RM ? k / 3 : (T * 0.3 + k / 3) % 1;
          const idx = f * (pp.length - 1), j = Math.floor(idx), t = idx - j, a = pp[j], b = pp[Math.min(pp.length - 1, j + 1)], z = a[2] + (b[2] - a[2]) * t;
          if ((pass === 'back') !== (z < 0)) continue;
          ctx.globalAlpha = fade * Math.sin(Math.PI * f); ctx.fillStyle = k === 1 ? '#c97a2b' : '#0E6B57';
          ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.max(2, 2.6 * P.k), 0, TAU); ctx.fill();
        }
      }
    });
  }
  function drawPins(P: Proj, pass: Pass, T: number, fade: number) {
    const pr = Math.max(3, 4.2 * P.k), ls = Math.max(9.5, 12.5 * P.k);
    ctx.font = `500 ${ls}px ${monoFamily}, ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    try { ctx.letterSpacing = ls * 0.05 + 'px'; } catch { /* older browsers */ }
    pins.forEach((pin, i) => {
      const [x, y, z] = proj(pin.p[0], pin.p[1], pin.p[2], P);
      if (pass !== 'all' && (pass === 'back') !== (z < 0)) return;
      const prog = RM ? 1 : clamp((T - 0.8 - i * 0.16) / 0.6);
      if (prog <= 0) return;
      ctx.globalAlpha = fade * prog; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, pr + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0E6B57'; ctx.beginPath(); ctx.arc(x, y, pr, 0, TAU); ctx.fill();
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineJoin = 'round';
      ctx.strokeText(pin.t.toUpperCase(), x, y - (pr + 0.55 * ls)); ctx.fillStyle = '#111'; ctx.fillText(pin.t.toUpperCase(), x, y - (pr + 0.55 * ls));
    });
  }
  type Face = [number, V3[], string] | [number, null, Tint, V3, V3, number];
  function drawFills(P: Proj, fade: number, bob: number) {
    const F: Face[] = [];
    for (const bx of boxes) {
      const [x0, x1, y0, y1, z0, z1, tn] = bx;
      const sd = tn ? tn[0] : '#e4ece8', tp0 = tn ? tn[1] : '#ffffff';
      const faces: Array<[V3, V3[], string]> = [
        [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], sd],
        [[-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], sd],
        [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], tp0],
        [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], sd],
        [[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], sd],
      ];
      for (const [n, pts, col] of faces) {
        const nz = n[1] * P.st + (-n[0] * P.sa + n[2] * P.ca) * P.ct;
        if (nz <= 0) continue;
        const pp = pts.map((p) => proj(p[0], p[1], p[2], P));
        F.push([pp.reduce((s, p) => s + p[2], 0) / 4 - (n[1] === 1 ? 0.02 : 0), pp, col]);
      }
    }
    for (const c of cyls) {
      const [cx, cz, r, y0, y1, dyn, tn] = c, o = dyn ? bob : 0;
      const tp = proj(cx, y1 + o, cz, P), bt = proj(cx, y0 + o, cz, P);
      F.push([(tp[2] + bt[2]) / 2, null, tn, tp, bt, r * P.S]);
    }
    F.sort((a, b) => a[0] - b[0]);
    ctx.globalAlpha = fade * 0.94; ctx.lineWidth = 1;
    for (const f of F) {
      if (f[1]) {
        const pts = f[1];
        ctx.fillStyle = f[2] as string; ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(17,17,17,.10)'; ctx.stroke();
      } else {
        const [, , tn, tp, bt, w] = f as [number, null, Tint, V3, V3, number];
        const ry = w * P.st, cs = tn || ['#dfe8e3', '#ffffff', '#e8efeb'];
        const g = ctx.createLinearGradient(tp[0] - w, 0, tp[0] + w, 0);
        g.addColorStop(0, cs[0]); g.addColorStop(0.6, cs[1]); g.addColorStop(1, cs[2]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(tp[0] - w, tp[1]); ctx.lineTo(bt[0] - w, bt[1]);
        ctx.ellipse(bt[0], bt[1], w, ry, 0, Math.PI, 0, true); ctx.lineTo(tp[0] + w, tp[1]); ctx.ellipse(tp[0], tp[1], w, ry, 0, 0, TAU); ctx.fill();
      }
    }
  }
  let pausedAt: number | null = null;
  function drawTank(now: number) {
    if (pausedAt !== null) now = pausedAt;
    const T = (now - t0) / 1000, fade = RM ? 1 : 1 - Math.pow(1 - clamp(T / 1.1), 3);
    const a = (RM ? 20 : 20 + 20 * Math.sin(T * 0.12)) * D2R, tl = 17 * D2R;
    const P: Proj = { cx: T3.cx, cy: T3.cy, S: T3.S, k: T3.k, ca: Math.cos(a), sa: Math.sin(a), ct: Math.cos(tl), st: Math.sin(tl) };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const S = P.S, cx = P.cx, cy = P.cy;
    ctx.globalAlpha = fade;
    {
      const sg = ctx.createRadialGradient(cx + 0.3 * S, cy - 0.9 * S, 0.2 * S, cx + 0.3 * S, cy - 0.9 * S, 2.6 * S);
      sg.addColorStop(0, 'rgba(245,196,110,.30)'); sg.addColorStop(0.45, 'rgba(246,214,160,.16)'); sg.addColorStop(1, 'rgba(250,236,210,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, cw, ch);
    }
    const g = ctx.createRadialGradient(cx, cy + 0.2 * S, 0.4 * S, cx, cy + 0.2 * S, 2.8 * S);
    g.addColorStop(0, 'rgba(14,107,87,.14)'); g.addColorStop(0.4, 'rgba(95,211,168,.09)'); g.addColorStop(1, 'rgba(230,244,239,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
    drawWater(P, T, fade);
    drawObj(wire, P, 'back', fade); drawArcs(P, 'back', T, fade);
    const bob = RM ? 0 : 0.022 * Math.sin(T * 1.7);
    drawFills(P, fade, bob);
    drawObj(buoy, P, 'all', fade, bob);
    drawObj(solid, P, 'all', fade);
    drawObj(wire, P, 'front', fade);
    // blinking lights: beacon + buoy
    const blink = RM ? 1 : Math.sin(T * 3.2) > 0.2 ? 1 : 0.25;
    ([[BEACON, '#d0632f', 4], [[BYx, -0.66 + bob, BYz], '#f2a54a', 3]] as Array<[V3, string, number]>).forEach(([p, c, rad]) => {
      const q = proj(p[0], p[1], p[2], P);
      const R = Math.max(2.4, rad * P.k);
      ctx.globalAlpha = fade * blink * 0.25; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(q[0], q[1], R * 3, 0, TAU); ctx.fill();
      ctx.globalAlpha = fade * blink; ctx.beginPath(); ctx.arc(q[0], q[1], R, 0, TAU); ctx.fill();
    });
    drawArcs(P, 'front', T, fade); drawPins(P, 'all', T, fade);
    ctx.globalAlpha = 1;
  }

  /* ---------- rig scene ---------- */
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a: string, b: string, t: number) => { const A2 = hex(a), B2 = hex(b); return `rgb(${A2.map((v, i) => Math.round(v + (B2[i] - v) * t)).join(',')})`; };
  const backOut = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  function drawRig(q: number) {
    const c = (a: number, b: number) => clamp((q - a) / (b - a));
    const tilt = 78 * ss(c(0.02, 0.2)) * (1 - ss(c(0.44, 0.56)));
    barrel.setAttribute('transform', `rotate(${tilt.toFixed(2)} 300 520)`);
    const sp = c(0.14, 0.46);
    stream.setAttribute('stroke-dashoffset', (160 - sp * 320).toFixed(1)); stream.style.opacity = sp > 0 && sp < 1 ? '1' : '0';
    const heat = c(0.26, 0.4), cool = c(0.5, 0.58);
    fw.setAttribute('fill', cool > 0 ? mix('#f2a54a', '#7fd6b4', cool) : mix('#262b29', '#f2a54a', heat));
    const act = c(0.3, 0.36) * (1 - c(0.6, 0.66));
    puffs.forEach((p, i) => { const f = (q * 7 + i / 3) % 1; p.setAttribute('cy', (482 - f * 90).toFixed(1)); p.setAttribute('r', (8 + f * 16).toFixed(1)); p.setAttribute('opacity', (act * (1 - f) * 0.9).toFixed(3)); });
    const sk = c(0.46, 0.53);
    stamp.setAttribute('transform', `translate(782 520) scale(${sk <= 0 ? 0 : backOut(sk).toFixed(3)})`);
    belt.setAttribute('stroke-dashoffset', (-q * 900).toFixed(1));
    bricks.forEach((b, i) => {
      const s0 = 0.5 + i * 0.021, k = c(s0, s0 + 0.07);
      if (k <= 0) { b.el.setAttribute('opacity', '0'); return; }
      b.el.setAttribute('opacity', '1');
      let x: number, y: number;
      if (k < 0.62) { const t = ss(k / 0.62); x = 796 + (1150 - 796) * t; y = 658; }
      else { const t = ss((k - 0.62) / 0.38); x = 1150 + (b.x - 1150) * t; y = 658 + (b.y - 658) * t - Math.sin(t * Math.PI) * 40; }
      b.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    });
    const p = ss(c(0.86, 0.97)), sc2 = 1 - 0.42 * p, gy = 747 - 342 * p;
    rigg.setAttribute('transform', `translate(${(560 * (1 - sc2)).toFixed(2)} ${(gy - 747 * sc2).toFixed(2)}) scale(${sc2.toFixed(4)})`);
    band.style.top = SC.oy + gy * SC.s + 'px';
  }

  /* ---------- main loop ---------- */
  let lastY = window.scrollY, lastT = performance.now(), spd = 0, cur = 0, phOn = -1, raf = 0;
  function frame(now: number) {
    if (!alive) return;
    const y = window.scrollY;
    const dt = Math.max(1, now - lastT), inst = ((Math.abs(y - lastY) / dt) * 1000) / 32;
    spd += (inst - spd) * 0.1; lastY = y; lastT = now;
    // hero + glow
    const e = (wrapH - y) / vh - 0.47;
    const edge = e > 0.12 ? e : -0.03 + 0.15 * Math.exp((e - 0.12) / 0.15);
    const op = 1 - easeIO(clamp((-0.12 - e) / 0.4));
    if (op < 0.002 || e > 1.04) { hz.style.display = 'none'; }
    else {
      hz.style.display = 'block'; hz.style.opacity = String(op);
      const Rx = Math.max(0.75 * vw, 0.9 * vh), Ry = 0.72 * vh, cyy = edge * vh - Ry;
      const st: Array<[number, string]> = [[0, 'rgba(255,255,255,0)'], [0.985, 'rgba(230,244,239,0)'], [1, 'rgba(200,234,221,.6)'], [1.06, '#9fdcc6'], [1.14, '#3fa384'], [1.236, '#0E6B57'], [1.32, '#3fa384'], [1.42, '#9fdcc6'], [1.53, '#dff2ea'], [1.65, '#ffffff']];
      hz.style.background = `radial-gradient(${Rx.toFixed(1)}px ${Ry.toFixed(1)}px at 50% ${cyy.toFixed(1)}px, ${st.map(([k, c]) => `${c} ${(k * Rx).toFixed(1)}px`).join(', ')})`;
    }
    if (sticky) hero.style.visibility = e < -0.06 ? 'hidden' : 'visible'; else hero.style.visibility = '';
    const k = clamp((0.95 - e) / 0.42);
    if (k > 0) { copy.style.opacity = String(1 - k); copy.style.transform = `translateY(${-5 * k}vh)`; }
    else { copy.style.opacity = ''; copy.style.transform = ''; }
    const j = k > 0 && k < 1 ? ((Math.floor(k * 16) * 9301 + 49297) % 233280) / 233280 - 0.5 : 0;
    hlLines.forEach((l, i) => {
      if (!l.dataset.done) return;
      if (k <= 0) { l.style.transform = ''; l.style.textShadow = ''; l.style.clipPath = ''; return; }
      const o = j * 0.09 * (i % 2 ? -1 : 1);
      l.style.transform = `translateX(${o.toFixed(4)}em)`;
      l.style.textShadow = `${(-1.6 * o).toFixed(4)}em 0 0 rgba(${GC},${(0.7 * k + 0.15).toFixed(3)}), ${(0.8 * o).toFixed(4)}em 0 0 rgba(17,17,17,.25)`;
      l.style.clipPath = `inset(0 ${(k * k * 100).toFixed(2)}% 0 0)`;
    });
    const ln = clamp((0.85 - e) / 0.4);
    logoNav.forEach((el) => { el.style.opacity = ln > 0 ? String(1 - ln) : ''; });
    cv.style.opacity = e < 0.7 ? (0.45 + 0.55 * clamp(e / 0.7)).toFixed(3) : '';
    if (e > -0.1 && (!mPort || y < heroH + vh)) drawTank(now);
    // scene
    const rel = y - trackTop;
    if (rel > -vh * 1.3 && rel < (A + B + 1) * vh) {
      const q = clamp(rel / (A * vh));
      if (RM) cur = q; else { cur += (q - cur) * 0.2; if (Math.abs(q - cur) < 0.0004) cur = q; }
      drawRig(cur);
      const onPh = cur >= 0.94 ? 1 : 0;
      if (onPh !== phOn) { scene.style.setProperty('--ph', String(onPh)); phOn = onPh; }
      const r = clamp((rel - A * vh) / (B * vh));
      strip.style.transform = `translateX(${(vw - r * (stripW + 0.45 * vw)).toFixed(1)}px)`;
      giant.style.transform = `translateX(${(vw - r * (gW + vw)).toFixed(1)}px)`;
      cards.forEach((cd) => { const L = cd.getBoundingClientRect().left; cd.style.setProperty('--s', (clamp((0.98 - L / vw) / 0.3, -0.4, 1.6) * 100).toFixed(1) + '%'); });
      readout.textContent = String(Math.min(99, Math.round(spd))).padStart(2, '0');
    }
    raf = requestAnimationFrame(frame);
  }

  /* ---------- stats reveals ---------- */
  let statsIO: IntersectionObserver | null = null;
  function setupStats() {
    const ph = $('.ph'), phi = $('.ph i'), intro = $('.intro'), big = $$('.big .ln'), lis = $$('.nums li');
    const fmt = (el: HTMLElement, v: number) => {
      const to = +(el.dataset.to ?? 0), suf = el.dataset.suf || '', dec = +(el.dataset.dec || 0);
      let s = dec ? v.toFixed(dec) : String(Math.round(v));
      if (to >= 1000) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      el.textContent = s + suf;
    };
    const nums = lis.map((li) => li.querySelector('.n') as HTMLElement);
    if (RM) { [ph, intro, ...big, ...lis].forEach((el) => el.classList.remove('ent')); return; }
    nums.forEach((n) => { if (n.dataset.to) fmt(n, 0); });
    lis.forEach((li) => li.style.setProperty('--hl', '0'));
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      const t = en.target as HTMLElement;
      if (t === ph) {
        ph.classList.remove('ent');
        track(ph.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1100, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' }));
        track(phi.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 1600, easing: 'cubic-bezier(.2,.7,.2,1)' }));
        fadeUp(intro, 250, 900, 14);
      } else if (t === big[0]) {
        big.forEach((l, i) => glitch(l, i * 130));
      } else {
        const li = t, n = li.querySelector('.n') as HTMLElement;
        fadeUp(li, 0, 700, 12); glitch(n, 60);
        const h = track(li.animate([{ '--hl': 0 }, { '--hl': 1 }] as Keyframe[], { duration: 900, delay: 60, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' }));
        h.onfinish = () => li.style.setProperty('--hl', '1');
        if (n.dataset.to) {
          const to = +n.dataset.to, st = performance.now() + 60;
          const step = (now: number) => { if (!alive) return; const kk = clamp((now - st) / 1600); fmt(n, to * easeOC(kk)); if (kk < 1) requestAnimationFrame(step); };
          requestAnimationFrame(step);
        }
      }
    }), { threshold: 0, rootMargin: '0px 0px -15% 0px' });
    io.observe(ph); io.observe(big[0]); lis.forEach((li) => io.observe(li));
    statsIO = io;
  }

  /* ---------- scroll hint ---------- */
  const sh = document.getElementById('shint');
  if (sh) {
    const upd = () => sh.classList.toggle('gone', window.scrollY > 40);
    on(window, 'scroll', upd, { passive: true }); upd();
    on(sh, 'click', () => {
      const t = document.getElementById('about') as HTMLElement;
      const y = sticky ? wrapH - 0.47 * vh : t.getBoundingClientRect().top + scrollY;
      window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
    });
  }
  /* ---------- pause ---------- */
  const pb = document.getElementById('pause') as HTMLButtonElement;
  on(pb, 'click', () => {
    const onP = pausedAt === null;
    if (onP) { pausedAt = performance.now(); H.classList.add('paused'); }
    else { t0 += performance.now() - (pausedAt as number); pausedAt = null; H.classList.remove('paused'); }
    pb.setAttribute('aria-pressed', String(onP));
    pb.textContent = onP ? opts.playLabel : opts.pauseLabel;
  });
  if (RM) pb.hidden = true;

  /* ---------- boot ---------- */
  layout();
  on(window, 'resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  t0 = performance.now();
  const logo = $('.logo'), navA = $$('.vnav a');
  fadeUp(logo, 0, 700, 8); navA.forEach((a, i) => fadeUp(a, 70 + i * 70, 700, 8));
  fadeUp($('.over'), 150, 700, 10);
  hlLines.forEach((l, i) => glitch(l, 260 + i * 130));
  fadeUp($('.lede'), 900, 800, 14); fadeUp($('.btns'), 1040, 800, 14); fadeUp($('.roles-q'), 1180, 800, 10);
  const doneTimer = window.setTimeout(() => H.classList.add('anim-done'), 4000);
  setupStats();
  raf = requestAnimationFrame(frame);

  /* ---------- teardown ---------- */
  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    clearTimeout(doneTimer);
    statsIO?.disconnect();
    offs.forEach((f) => f());
    anims.forEach((a) => { a.onfinish = null; a.cancel(); });
    bricks.forEach((b) => b.el.remove());
    H.classList.remove('m-port', 'm-land', 'm-hp', 'sticky', 'paused', 'anim-done');
    ['--uc', '--us', '--u'].forEach((p) => H.style.removeProperty(p));
    pb.setAttribute('aria-pressed', 'false');
    pb.textContent = opts.pauseLabel;
    pb.hidden = false;
  };
}
