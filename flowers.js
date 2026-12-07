(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const PHI_GOLDEN = Math.PI * (3 - Math.sqrt(5)); // ~137.508 deg

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const mix3 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const LIGHT = norm([-0.35, 0.58, 0.76]);
  const LIGHT2 = norm([0.65, -0.25, 0.65]);

  function createRng(seedInit) {
    let s = seedInit >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const rnd = (a, b) => a + rand() * (b - a);
    return { rand, rnd };
  }

  function frame(center, axis) {
    const Z = norm(axis);
    let X = cross([0, 1, 0], Z);
    if (Math.hypot(X[0], X[1], X[2]) < 1e-3) X = [1, 0, 0];
    X = norm(X);
    const Y = cross(Z, X);
    return {
      pt: (p) => [
        center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
      dir: (p) => [
        X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
    };
  }

  function put(arr, p, c, v, seed, flag) {
    arr.push(p[0], p[1], p[2], c[0], c[1], c[2], v[0], v[1], v[2], seed, flag);
  }

  function petalSurface(o) {
    const N = 120;
    const R = new Float32Array(N + 1);
    const Zt = new Float32Array(N + 1);
    const PH = new Float32Array(N + 1);
    let r = (o.r0 != null ? o.r0 : 0.03) * o.L;
    let z = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const ph = o.phi0 + o.a1 * u + o.a2 * u * u * u;
      R[i] = r;
      Zt[i] = z;
      PH[i] = ph;
      r += Math.sin(ph) * o.L / N;
      z += Math.cos(ph) * o.L / N;
    }
    const ca = Math.cos(o.az);
    const sa = Math.sin(o.az);
    const widthPow1 = o.wPow1 || 0.78;
    const widthPow2 = o.wPow2 || 0.72;
    const width = (u) =>
      o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), widthPow1)), widthPow2);

    function pos(u, v) {
      const uc = clamp(u, 0, 1);
      const f = uc * N;
      const i = Math.min(N - 1, f | 0);
      const t = f - i;
      const rr = R[i] + (R[i + 1] - R[i]) * t;
      const zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
      const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
      const w = width(uc);
      const nr = -Math.cos(ph);
      const nz = Math.sin(ph);
      const tw = o.tw * uc;
      const ct = Math.cos(tw);
      const st = Math.sin(tw);
      const midrib = o.midrib != null ? o.midrib : 0.10;
      const off =
        w *
        (-o.k * v * v +
          o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, uc) +
          o.ruf * 0.5 * Math.sin(uc * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * uc +
          midrib * Math.exp(-(v * v) / 0.02));
      const sv = v * w;
      const sideAmt = sv * ct - off * st;
      const nAmt = sv * st + off * ct;
      const rad = rr + nr * nAmt;
      const zloc = zz + nz * nAmt;
      const tang = sideAmt + o.bend * uc * uc * o.L;
      return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
    }

    function inner(u) {
      const i = Math.round(clamp(u, 0, 1) * N);
      const ph = PH[i];
      return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
    }

    return { pos, width, inner };
  }

  function addStem(ctx, a, ctrl, b, rad, count, colorBase) {
    const { PTS, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const nPts = Math.round(count * ctx.density);
    const baseC = colorBase || [0.22, 0.42, 0.13];
    for (let i = 0; i < nPts; i++) {
      const t = rand();
      const m = 1 - t;
      const th = rnd(0, TAU);
      const c = [
        m * m * a[0] + 2 * m * t * ctrl[0] + t * t * b[0],
        m * m * a[1] + 2 * m * t * ctrl[1] + t * t * b[1],
        m * m * a[2] + 2 * m * t * ctrl[2] + t * t * b[2],
      ];
      const n = [Math.cos(th), 0, Math.sin(th)];
      const rLoc = rad * (1 + 0.18 * t);
      const p = [c[0] + n[0] * rLoc, c[1], c[2] + n[2] * rLoc];
      const sh = (0.28 + 0.72 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.82, 1.15);
      put(PTS, p, [baseC[0] * sh, baseC[1] * sh, baseC[2] * sh], [0, 0, 0], rand(), 0);
      if (i % 36 === 0) surfSamples.push(p);
    }
  }

  function addGossamerConnections(ctx, targetCount, colorTint, minDist, maxDist) {
    const { CONN, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    if (surfSamples.length < 10) return;
    const bins = new Map();
    const bh = 0.025;
    surfSamples.forEach((p, i) => {
      const k = Math.floor(p[1] / bh);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(i);
    });
    const limit = Math.round(targetCount * ctx.density);
    let made = 0;
    let guard = 0;
    const tint = colorTint || [1.0, 0.94, 0.92];
    while (made < limit && guard++ < limit * 32) {
      const a = surfSamples[rand() * surfSamples.length | 0];
      const row = bins.get(Math.floor(a[1] / bh) + (rand() * 3 | 0) - 1);
      if (!row) continue;
      const b = surfSamples[row[rand() * row.length | 0]];
      const dx = Math.abs(a[0] - b[0]);
      if (dx < minDist || dx > maxDist) continue;
      const z = Math.min(a[2], b[2]) - rnd(0.15, 0.45);
      const g = rnd(0.32, 0.9);
      const col = [g * tint[0], g * tint[1], g * tint[2]];
      put(CONN, [a[0], a[1], z], col, [0, 0, 0], rand(), 0);
      put(CONN, [b[0], b[1], z], col, [0, 0, 0], rand(), 0);
      made++;
    }
  }

  function addPollenMotes(ctx, center, radius, count, colA, colB) {
    const { PTS, HAIR, rng } = ctx;
    const { rand, rnd } = rng;
    const n = Math.round(count * ctx.density);
    for (let i = 0; i < n; i++) {
      const u = rand() * 2 - 1;
      const th = rnd(0, TAU);
      const rr = radius * Math.pow(rand(), 0.45);
      const s = Math.sqrt(1 - u * u);
      const p = [
        center[0] + rr * s * Math.cos(th),
        center[1] + rr * u * 0.9,
        center[2] + rr * s * Math.sin(th),
      ];
      const col = mix3(colA, colB, rand());
      const seed = rand();
      put(PTS, p, col, [0, 0, 0], seed, 0);
      if (i % 5 === 0) {
        const d = norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]).map((x) => x * rnd(0.025, 0.065));
        put(HAIR, p, col, d, seed, 0);
        put(HAIR, p, [1, 0.98, 0.92], d, seed, 1);
      }
    }
  }

  // =========================================================================
  // 1. STARGAZER LILIES (Signature Point-Line Masterpiece)
  // =========================================================================
  const LILY_PAL = {
    crimson: [0.85, 0.08, 0.29],
    pink: [0.96, 0.36, 0.54],
    pale: [1.0, 0.88, 0.93],
    deep: [0.46, 0.01, 0.14],
    nectar: [0.92, 0.84, 0.24],
    backPink: [0.80, 0.42, 0.55],
    backGreen: [0.66, 0.70, 0.34],
    wiltY: [0.88, 0.76, 0.26],
    wiltP: [0.74, 0.40, 0.50],
    leafD: [0.10, 0.26, 0.08],
    leafL: [0.32, 0.52, 0.18],
  };

  function addLilyPetal(ctx, fr, o, mode, nPts, nHair) {
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const S = petalSurface(o);
    const spots = [];
    if (mode !== 'leaf') {
      const spotCount = mode === 'lily' ? 105 : 36;
      for (let i = 0; i < spotCount; i++) {
        spots.push([0.07 + 0.62 * Math.pow(rand(), 1.25), rnd(-0.8, 0.8), rnd(0.004, 0.011) * o.L]);
      }
    }
    const ptsCount = Math.round(nPts * ctx.density);
    for (let i = 0; i < ptsCount; i++) {
      const u = Math.pow(rand(), 0.85);
      const v = rnd(-1, 1);
      const av = Math.abs(v);
      const P = S.pos(u, v);
      const e = 0.004;
      const Pu = S.pos(u + e, v);
      const Pv = S.pos(u, v + e);
      let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
      const ni = S.inner(u);
      if (dot(nl, ni) < 0) nl = [-nl[0], -nl[1], -nl[2]];
      let n = fr.dir(nl);
      const W = fr.pt(P);
      const front = n[2] > 0;
      if (!front) n = [-n[0], -n[1], -n[2]];

      let c;
      if (mode === 'leaf') {
        c = mix3(LILY_PAL.leafD, LILY_PAL.leafL, 0.25 + 0.5 * rand() * u);
        if (av < 0.06) c = mix3(c, LILY_PAL.leafL, 0.6);
      } else if (mode === 'wilt') {
        c = mix3(LILY_PAL.wiltY, LILY_PAL.wiltP, smooth(0.25, 0.9, av) * 0.8 + 0.15 * Math.sin(u * 9 + v * 3));
        c = mix3(c, LILY_PAL.pale, smooth(0.86, 1, av) * 0.8);
      } else if (front) {
        c = mix3(LILY_PAL.crimson, LILY_PAL.pink, smooth(0.3, 0.85, av));
        if (av < 0.12 && u > 0.25) c = mix3(c, LILY_PAL.deep, 0.35 * (1 - av / 0.12));
        c = mix3(c, LILY_PAL.pale, Math.max(smooth(0.8, 1.0, av), smooth(0.86, 1, u) * 0.6));
        const nect = (1 - smooth(0.12, 0.5, u)) * (1 - smooth(0.08, 0.3 + 0.2 * (1 - u), av));
        c = mix3(c, LILY_PAL.nectar, nect);
      } else {
        c = mix3(LILY_PAL.backPink, LILY_PAL.backGreen, (1 - smooth(0.0, 0.35, av)) * 0.75);
        c = mix3(c, LILY_PAL.pale, smooth(0.8, 1, av) * 0.7);
      }

      if (mode !== 'leaf' && (front || mode === 'wilt')) {
        const w = S.width(u);
        for (let s = 0; s < spots.length; s++) {
          const sp = spots[s];
          const du = (u - sp[0]) * o.L;
          const dv = (v - sp[1]) * w;
          if (du * du * 0.5 + dv * dv < sp[2] * sp[2]) {
            c = mix3(c, LILY_PAL.deep, mode === 'lily' ? 0.9 : 0.5);
            break;
          }
        }
      }

      const diff = Math.max(0, dot(n, LIGHT));
      let sh = (0.38 + 0.82 * diff) * (0.55 + 0.45 * smooth(0, 0.3, u)) * (0.84 + 0.3 * rand());
      if (rand() < 0.045) sh *= 1.5;
      c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
      put(PTS, W, c, [0, 0, 0], rand(), 0);
      if (i % 14 === 0) surfSamples.push(W);
    }

    const hairs = Math.round(nHair * ctx.density);
    for (let i = 0; i < hairs; i++) {
      const u = 0.06 + 0.94 * Math.pow(rand(), 0.8);
      const v = rand() < 0.5 ? -1 : 1;
      const P = S.pos(u, v);
      const Q = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.3);
      let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
      d = norm([d[0] + rnd(-0.45, 0.45), d[1] + rnd(-0.45, 0.45), d[2] + rnd(-0.45, 0.45)]);
      const len = o.L * rnd(0.025, 0.075) * (rand() < 0.08 ? 2.2 : 1) * (mode === 'leaf' ? 0.6 : 1);
      const W = fr.pt(P);
      const V = fr.dir(d).map((x) => x * len);
      const base = mode === 'leaf' ? [0.45, 0.6, 0.3] : mode === 'wilt' ? [0.95, 0.88, 0.6] : [0.97, 0.8, 0.86];
      const tip = mode === 'leaf' ? [0.7, 0.8, 0.55] : [1, 0.95, 0.96];
      const seed = rand();
      put(HAIR, W, base, V, seed, 0);
      put(HAIR, W, tip, V, seed, 1);
    }
  }

  function addLilyStamens(ctx, fr, L) {
    const { PTS, rng } = ctx;
    const { rand, rnd } = rng;
    const base = rnd(0, TAU);
    for (let i = 0; i < 7; i++) {
      const pist = i === 6;
      const a = pist ? rnd(0, TAU) : base + (i * TAU) / 6 + rnd(-0.25, 0.25);
      const len = L * (pist ? 0.78 : rnd(0.55, 0.68));
      const spread = pist ? 0.12 : rnd(0.28, 0.42);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const at = (t) => {
        const r = spread * len * t * t;
        const z = len * t * (1 - 0.15 * t);
        return [ca * r, sa * r, z];
      };
      const nFil = Math.round(460 * ctx.density);
      for (let k = 0; k < nFil; k++) {
        const t = rand();
        const p = at(t);
        const j = 0.007 * L;
        const c = pist ? [0.72, 0.8, 0.42] : mix3([0.80, 0.86, 0.36], [0.97, 0.80, 0.2], t);
        const sh = rnd(0.7, 1.15);
        put(PTS, fr.pt([p[0] + rnd(-j, j), p[1] + rnd(-j, j), p[2] + rnd(-j, j)]), c.map((x) => Math.min(1, x * sh)), [0, 0, 0], rand(), 0);
      }
      const tip = at(1);
      const t0 = at(0.96);
      const ax = norm([tip[0] - t0[0], tip[1] - t0[1], tip[2] - t0[2]]);
      const side = norm(cross(ax, [ca, sa, 0.3]));
      const nAnth = Math.round((pist ? 150 : 380) * ctx.density);
      for (let k = 0; k < nAnth; k++) {
        const s = rnd(-1, 1);
        const th = rnd(0, TAU);
        const rr = (pist ? 0.022 : 0.02) * L * Math.sqrt(1 - s * s);
        const along = pist ? ax : side;
        const o2 = cross(along, pist ? side : ax);
        const hl = (pist ? 0.02 : 0.075) * L;
        const p = [0, 1, 2].map(
          (q) => tip[q] + along[q] * s * hl + (o2[q] * Math.cos(th) + (pist ? side[q] : ax[q]) * Math.sin(th)) * rr
        );
        const c = pist ? [0.45, 0.5, 0.22] : mix3([0.55, 0.2, 0.05], [0.92, 0.52, 0.16], rand());
        put(PTS, fr.pt(p), c, [0, 0, 0], rand(), 0);
      }
    }
  }

  function addLilyFlower(ctx, center, axis, L, opts = {}) {
    const { rnd } = ctx.rng;
    const fr = frame(center, axis);
    const base = rnd(0, TAU);
    const droop = !!opts.wilt;
    const n = opts.n || 12000;
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 3; i++) {
        const az = base + (i * TAU) / 3 + (k ? TAU / 6 : 0) + rnd(-0.12, 0.12);
        const o = {
          L: L * rnd(0.9, 1.06),
          W: L * (k === 1 ? rnd(0.2, 0.235) : rnd(0.15, 0.18)),
          az,
          phi0: droop ? rnd(0.05, 0.25) : rnd(0.7, 0.9),
          a1: droop ? rnd(0.3, 0.7) : rnd(0.9, 1.25),
          a2: droop ? rnd(0.2, 1.2) : rnd(1.2, 2.3),
          tw: rnd(-1.0, 1.0),
          bend: rnd(-0.18, 0.18),
          k: rnd(0.22, 0.4),
          ruf: rnd(0.16, 0.3),
          fr: rnd(16, 26),
          ph: rnd(0, TAU),
        };
        addLilyPetal(ctx, fr, o, droop ? 'wilt' : 'lily', k ? n : (n * 0.8) | 0, droop ? 320 : 560);
      }
    }
    if (!droop) addLilyStamens(ctx, fr, L);
  }

  function addLilyLeaf(ctx, origin, axis, az, L) {
    const { rnd } = ctx.rng;
    const fr = frame(origin, axis);
    addLilyPetal(
      ctx,
      fr,
      { L, W: L * 0.13, az, phi0: rnd(0.9, 1.3), a1: rnd(0.2, 0.6), a2: rnd(0, 0.5), tw: rnd(-0.5, 0.5), bend: rnd(-0.1, 0.1), k: 0.5, ruf: 0.05, fr: 9, ph: rnd(0, TAU) },
      'leaf',
      5000,
      140
    );
  }

  function addLilyBud(ctx, center, axis, L) {
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const fr = frame(center, axis);
    const count = Math.round(7500 * ctx.density);
    for (let i = 0; i < count; i++) {
      const s = rand();
      const th = rnd(0, TAU);
      const rib = Math.cos(3 * th);
      const rad = 0.17 * L * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.8) * (1 + 0.1 * rib);
      const p = fr.pt([rad * Math.cos(th), rad * Math.sin(th), s * L]);
      let n = fr.dir(norm([Math.cos(th), Math.sin(th), 0.25 - s * 0.5]));
      if (n[2] < 0) n = n.map((x) => -x);
      let c = mix3([0.28, 0.46, 0.14], [0.88, 0.84, 0.3], smooth(0.05, 0.55, s));
      if (rib < -0.75) c = mix3(c, [0.3, 0.4, 0.1], 0.6);
      const sh = (0.3 + 0.8 * Math.max(0, dot(n, LIGHT))) * rnd(0.85, 1.15);
      put(PTS, p, c.map((x) => Math.min(1, x * sh)), [0, 0, 0], rand(), 0);
      if (i % 14 === 0) surfSamples.push(p);
      if (i % 24 === 0) {
        const d = fr.dir(norm([Math.cos(th) + rnd(-0.4, 0.4), Math.sin(th) + rnd(-0.4, 0.4), rnd(-0.3, 0.5)])).map((x) => x * L * rnd(0.02, 0.05));
        const seed = rand();
        put(HAIR, p, [0.9, 0.88, 0.5], d, seed, 0);
        put(HAIR, p, [1, 1, 0.85], d, seed, 1);
      }
    }
  }

  function buildLilies(density) {
    const ctx = { PTS: [], HAIR: [], CONN: [], surfSamples: [], rng: createRng(20261110), density };
    const root = [0.12, -2.35, -0.25];
    const flowers = [
      { c: [-0.52, 0.82, 0.02], a: [-0.72, 0.28, 0.63], L: 1.12 },
      { c: [0.52, 0.18, 0.28], a: [0.30, 0.02, 0.95], L: 1.18 },
      { c: [-0.58, -0.82, 0.14], a: [-0.42, -0.5, 0.75], L: 1.14 },
    ];
    const wilt = { c: [0.76, -0.76, -0.08], a: [0.22, -0.95, 0.2], L: 0.92 };
    const bud = { c: [0.34, 1.18, -0.26], a: [0.25, 0.95, 0.15], L: 0.7 };
    for (const f of [...flowers, wilt, bud]) {
      const ax = norm(f.a);
      const back = [f.c[0] - ax[0] * 0.7, f.c[1] - ax[1] * 0.7 - 0.3, f.c[2] - ax[2] * 0.7];
      addStem(ctx, f.c, back, root, 0.032, 3400);
    }
    addLilyLeaf(ctx, [0.05, 0.75, -0.25], [0.2, 0.9, 0.3], 0.3, 0.88);
    addLilyLeaf(ctx, [0.1, -0.2, -0.25], [-0.1, 0.9, 0.3], 2.6, 0.84);
    addLilyLeaf(ctx, [0.2, -0.5, -0.30], [0.5, 0.7, 0.3], 0.0, 0.92);
    addLilyLeaf(ctx, [0.1, -1.35, -0.25], [-0.5, 0.6, 0.4], 3.3, 0.78);
    addLilyLeaf(ctx, [0.55, 0.9, -0.35], [0.6, 0.6, 0.2], 0.4, 0.7);
    addLilyBud(ctx, bud.c, bud.a, bud.L);
    addLilyFlower(ctx, wilt.c, wilt.a, wilt.L, { wilt: true, n: 7500 });
    for (const f of flowers) addLilyFlower(ctx, f.c, f.a, f.L);
    addGossamerConnections(ctx, 5200, [1.0, 0.92, 0.95], 0.25, 1.3);
    addPollenMotes(ctx, [0, 0.1, 0], 2.2, 700, [1.0, 0.85, 0.55], [1.0, 0.62, 0.78]);
    return ctx;
  }

  // =========================================================================
  // 2. VELVET ROSE SPIRAL (Fibonacci Phyllotaxis + Dewdrops)
  // =========================================================================
  function addRoseBloom(ctx, center, axis, scale, petalCount, ptsPerPetal) {
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const fr = frame(center, axis);

    const heartCol = [0.36, 0.01, 0.10];
    const velvetCol = [0.86, 0.06, 0.24];
    const blushCol = [0.99, 0.54, 0.69];
    const rimCol = [1.0, 0.88, 0.92];

    for (let pIdx = 0; pIdx < petalCount; pIdx++) {
      const layerT = pIdx / Math.max(1, petalCount - 1); // 0 inner -> 1 outer
      const az = pIdx * PHI_GOLDEN + rnd(-0.08, 0.08);
      const L = scale * (0.42 + 0.72 * Math.pow(layerT, 0.72));
      const W = L * (0.58 + 0.22 * layerT);
      const S = petalSurface({
        L,
        W,
        az,
        r0: 0.04 + 0.14 * layerT,
        phi0: 0.14 + 0.88 * Math.pow(layerT, 1.1),
        a1: 0.35 + 0.65 * layerT,
        a2: 0.55 + 1.15 * layerT * layerT,
        tw: rnd(-0.28, 0.28),
        bend: rnd(-0.06, 0.06),
        k: 0.38 - 0.14 * layerT, // inner petals cup tighter
        ruf: 0.05 + 0.12 * layerT,
        fr: rnd(10, 16),
        ph: rnd(0, TAU),
        wPow1: 0.58,
        wPow2: 0.62,
        midrib: 0.03,
      });

      const nPts = Math.round((ptsPerPetal * (0.65 + 0.65 * layerT)) * ctx.density);
      for (let i = 0; i < nPts; i++) {
        const u = Math.pow(rand(), 0.78);
        const v = rnd(-1, 1);
        const av = Math.abs(v);
        const P = S.pos(u, v);
        // Lift outer petals slightly upward along Z of flower frame for fuller cup
        P[2] += 0.06 * scale * (1 - layerT) * (1 - u);
        const e = 0.005;
        const Pu = S.pos(u + e, v);
        const Pv = S.pos(u, v + e);
        let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
        const ni = S.inner(u);
        if (dot(nl, ni) < 0) nl = [-nl[0], -nl[1], -nl[2]];
        const n = fr.dir(nl);
        const Wp = fr.pt(P);

        let c = mix3(heartCol, velvetCol, smooth(0.05, 0.68, layerT * 0.7 + u * 0.55));
        c = mix3(c, blushCol, smooth(0.45, 1.0, layerT) * smooth(0.3, 0.95, u) * 0.65);
        // Velvet glowing edge rim
        const edge = Math.max(smooth(0.84, 1.0, av), smooth(0.88, 1.0, u));
        c = mix3(c, rimCol, edge * (0.28 + 0.5 * layerT));

        const diff = Math.max(0, Math.abs(dot(n, LIGHT)));
        const rimGlow = Math.pow(1 - Math.abs(n[2]), 2.0) * 0.35;
        let sh = (0.32 + 0.76 * diff + rimGlow) * (0.45 + 0.55 * smooth(0, 0.35, u)) * rnd(0.86, 1.12);
        // Dewdrop sparkles on outer petals
        if (layerT > 0.35 && rand() < 0.025) {
          c = [1.0, 0.95, 0.98];
          sh = 1.25;
        } else {
          c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
        }
        put(PTS, Wp, c, [0, 0, 0], rand(), 0);
        if (i % 15 === 0) surfSamples.push(Wp);
      }

      const nHair = Math.round((80 + 130 * layerT) * ctx.density);
      for (let i = 0; i < nHair; i++) {
        const u = 0.25 + 0.75 * Math.pow(rand(), 0.7);
        const v = rand() < 0.5 ? rnd(-1, -0.82) : rnd(0.82, 1);
        const P = S.pos(u, v);
        const Q = S.pos(Math.min(1.03, u + 0.04), v * 1.15);
        let d = norm([Q[0] - P[0] + rnd(-0.3, 0.3), Q[1] - P[1] + rnd(-0.3, 0.3), Q[2] - P[2] + rnd(0.1, 0.5)]);
        const len = L * rnd(0.03, 0.075);
        const Wp = fr.pt(P);
        const V = fr.dir(d).map((x) => x * len);
        const seed = rand();
        put(HAIR, Wp, [0.98, 0.65, 0.78], V, seed, 0);
        put(HAIR, Wp, [1.0, 0.95, 0.96], V, seed, 1);
      }
    }

    // Golden calyx sepals beneath rose head
    for (let s = 0; s < 5; s++) {
      const az = (s * TAU) / 5 + rnd(-0.15, 0.15);
      addLilyPetal(
        ctx,
        fr,
        { L: scale * 0.68, W: scale * 0.13, az, phi0: 1.55, a1: 0.6, a2: 0.5, tw: rnd(-0.4, 0.4), bend: 0, k: 0.3, ruf: 0.08, fr: 10, ph: 0 },
        'leaf',
        1200,
        55
      );
    }
  }

  function buildRose(density) {
    const ctx = { PTS: [], HAIR: [], CONN: [], surfSamples: [], rng: createRng(13750829), density };
    const root = [0.05, -2.35, -0.25];
    const mainCenter = [-0.08, 0.45, 0.15];
    const mainAxis = [-0.15, 0.32, 0.92];
    const budCenter = [0.86, -0.35, -0.15];
    const budAxis = [0.45, 0.65, 0.6];

    addStem(ctx, mainCenter, [-0.35, -0.9, -0.1], root, 0.04, 4200, [0.18, 0.38, 0.12]);
    addStem(ctx, budCenter, [0.65, -1.25, -0.25], root, 0.028, 2800, [0.18, 0.38, 0.12]);

    // Delicate thorns along main stem
    const { PTS, rng } = ctx;
    for (let i = 0; i < 6; i++) {
      const t = 0.25 + i * 0.11;
      const m = 1 - t;
      const c = [
        m * m * mainCenter[0] + 2 * m * t * -0.35 + t * t * root[0],
        m * m * mainCenter[1] + 2 * m * t * -0.9 + t * t * root[1],
        m * m * mainCenter[2] + 2 * m * t * -0.1 + t * t * root[2],
      ];
      const side = i % 2 === 0 ? 1 : -1;
      for (let k = 0; k < Math.round(90 * density); k++) {
        const u = rng.rand();
        const p = [c[0] + side * (0.04 + u * 0.09), c[1] - u * 0.03, c[2] + rng.rnd(-0.015, 0.015) * (1 - u)];
        put(PTS, p, [0.55, 0.22, 0.18], [0, 0, 0], rng.rand(), 0);
      }
    }

    // Rose leaves
    addLilyLeaf(ctx, [-0.22, -0.45, -0.05], [-0.55, 0.45, 0.4], 0.4, 0.72);
    addLilyLeaf(ctx, [-0.15, -0.85, -0.10], [0.5, 0.4, 0.45], 2.5, 0.75);
    addLilyLeaf(ctx, [0.35, -1.1, -0.20], [0.65, 0.55, 0.2], 0.2, 0.68);
    addLilyLeaf(ctx, [-0.1, -1.5, -0.20], [-0.65, 0.35, 0.35], 3.1, 0.72);

    addRoseBloom(ctx, mainCenter, mainAxis, 1.15, 30, 2100);
    addRoseBloom(ctx, budCenter, budAxis, 0.55, 16, 1100);
    addGossamerConnections(ctx, 4800, [1.0, 0.85, 0.9], 0.2, 1.25);
    addPollenMotes(ctx, [0.05, 0.25, 0], 2.1, 800, [1.0, 0.84, 0.45], [1.0, 0.48, 0.68]);
    return ctx;
  }

  // =========================================================================
  // 3. MIDNIGHT MOON LOTUS (Luminous Sapphire, Violet & Pearl)
  // =========================================================================
  function buildLotus(density) {
    const ctx = { PTS: [], HAIR: [], CONN: [], surfSamples: [], rng: createRng(77441199), density };
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;

    const center = [0, -0.15, 0.05];
    const axis = [0.08, 0.88, 0.46];
    const fr = frame(center, axis);

    const colInner = [0.22, 0.16, 0.72];
    const colMid = [0.36, 0.54, 0.98];
    const colTip = [0.88, 0.94, 1.0];
    const colViolet = [0.76, 0.44, 0.98];

    // 3 concentric tiers of sacred lotus petals
    const tiers = [
      { count: 8, L: 0.88, W: 0.28, phi0: 0.34, a1: 0.35, a2: 0.45, pts: 3000 },
      { count: 10, L: 1.24, W: 0.34, phi0: 0.68, a1: 0.52, a2: 0.65, pts: 3400 },
      { count: 12, L: 1.52, W: 0.37, phi0: 1.02, a1: 0.56, a2: 0.85, pts: 3600 },
    ];

    tiers.forEach((tier, tIdx) => {
      const offsetAz = tIdx * 0.32;
      for (let i = 0; i < tier.count; i++) {
        const az = offsetAz + (i * TAU) / tier.count + rnd(-0.04, 0.04);
        const S = petalSurface({
          L: tier.L * rnd(0.95, 1.05),
          W: tier.W,
          az,
          r0: 0.08 + tIdx * 0.05,
          phi0: tier.phi0,
          a1: tier.a1,
          a2: tier.a2,
          tw: rnd(-0.18, 0.18),
          bend: 0,
          k: 0.42,
          ruf: 0.06,
          fr: 14,
          ph: rnd(0, TAU),
          wPow1: 0.65,
          wPow2: 0.85,
          midrib: 0.08,
        });

        const nPts = Math.round(tier.pts * density);
        for (let k = 0; k < nPts; k++) {
          const u = Math.pow(rand(), 0.82);
          const v = rnd(-1, 1);
          const av = Math.abs(v);
          const P = S.pos(u, v);
          const e = 0.004;
          const Pu = S.pos(u + e, v);
          const Pv = S.pos(u, v + e);
          let nl = norm(cross([Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]], [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]));
          const ni = S.inner(u);
          if (dot(nl, ni) < 0) nl = [-nl[0], -nl[1], -nl[2]];
          const n = fr.dir(nl);
          const Wp = fr.pt(P);

          let c = mix3(colInner, colMid, smooth(0.05, 0.72, u));
          c = mix3(c, colViolet, smooth(0.45, 0.95, av) * 0.5);
          c = mix3(c, colTip, Math.max(smooth(0.82, 1.0, u), smooth(0.86, 1.0, av) * 0.75));
          // Delicate longitudinal veins
          const vein = Math.pow(Math.abs(Math.sin(v * 14)), 14);
          c = mix3(c, colTip, vein * 0.25);

          const diff = Math.max(0, Math.abs(dot(n, LIGHT)) * 0.7 + Math.abs(dot(n, LIGHT2)) * 0.4);
          let sh = (0.36 + 0.78 * diff) * rnd(0.86, 1.14);
          if (rand() < 0.04) sh *= 1.45;
          c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
          put(PTS, Wp, c, [0, 0, 0], rand(), 0);
          if (k % 16 === 0) surfSamples.push(Wp);
        }

        const nHair = Math.round(220 * density);
        for (let k = 0; k < nHair; k++) {
          const u = 0.15 + 0.85 * rand();
          const v = rand() < 0.5 ? -1 : 1;
          const P = S.pos(u, v);
          const Q = S.pos(Math.min(1.02, u + 0.04), v * 1.25);
          let d = norm([Q[0] - P[0] + rnd(-0.3, 0.3), Q[1] - P[1] + rnd(-0.3, 0.3), Q[2] - P[2] + rnd(0.2, 0.6)]);
          const len = tier.L * rnd(0.03, 0.075);
          const Wp = fr.pt(P);
          const V = fr.dir(d).map((x) => x * len);
          const seed = rand();
          put(HAIR, Wp, [0.46, 0.75, 1.0], V, seed, 0);
          put(HAIR, Wp, [0.95, 0.98, 1.0], V, seed, 1);
        }
      }
    });

    // Radiant golden lotus pod & stamen crown
    const podPts = Math.round(3500 * density);
    for (let i = 0; i < podPts; i++) {
      const r = 0.26 * Math.sqrt(rand());
      const th = rnd(0, TAU);
      const z = 0.28 * (0.65 + 0.35 * (r / 0.26));
      const p = fr.pt([r * Math.cos(th), r * Math.sin(th), z]);
      const col = mix3([0.85, 0.68, 0.18], [1.0, 0.92, 0.55], rand());
      put(PTS, p, col, [0, 0, 0], rand(), 0);
    }
    const stamenCount = 36;
    for (let s = 0; s < stamenCount; s++) {
      const a = (s * TAU) / stamenCount + rnd(-0.06, 0.06);
      const len = rnd(0.36, 0.48);
      for (let k = 0; k < Math.round(110 * density); k++) {
        const t = rand();
        const r = 0.26 + t * 0.18;
        const z = 0.22 + t * len;
        const p = fr.pt([r * Math.cos(a), r * Math.sin(a), z]);
        const col = mix3([0.96, 0.78, 0.24], [1.0, 0.96, 0.72], t);
        put(PTS, p, col, [0, 0, 0], rand(), 0);
      }
    }

    // Moonlit water ripple rings below the lotus
    const ripplePts = Math.round(5200 * density);
    for (let i = 0; i < ripplePts; i++) {
      const ring = 1 + (rand() * 4 | 0);
      const rad = 0.65 + ring * 0.45 + rnd(-0.04, 0.04);
      const th = rnd(0, TAU);
      const p = [rad * Math.cos(th), -0.95 + 0.025 * Math.sin(rad * 6), rad * Math.sin(th) * 0.88];
      const sh = (1 - ring * 0.17) * rnd(0.6, 1.0);
      put(PTS, p, [0.35 * sh, 0.62 * sh, 0.95 * sh], [0, 0, 0], rand(), 0);
    }

    addStem(ctx, [0, -0.25, 0], [-0.08, -1.25, -0.1], [0.02, -2.35, -0.15], 0.036, 2600, [0.16, 0.36, 0.28]);
    addGossamerConnections(ctx, 4800, [0.72, 0.88, 1.0], 0.22, 1.35);
    addPollenMotes(ctx, [0, 0.25, 0], 2.2, 900, [0.55, 0.82, 1.0], [1.0, 0.9, 0.55]);
    return ctx;
  }

  // =========================================================================
  // 4. ROMASHKA (CHAMOMILE) & FORGET-ME-NOTS (Ромашка и Незабудки)
  // =========================================================================
  function addChamomile(ctx, center, axis, scale) {
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const fr = frame(center, axis);

    // Fibonacci golden dome center
    const diskCount = Math.round(4200 * ctx.density);
    const diskR = 0.25 * scale;
    for (let i = 0; i < diskCount; i++) {
      const t = i / diskCount;
      const r = diskR * Math.sqrt(t);
      const th = i * PHI_GOLDEN;
      const dome = 0.14 * scale * (1 - t * 0.88);
      const p = fr.pt([r * Math.cos(th), r * Math.sin(th), dome + rnd(-0.01, 0.01) * scale]);
      let col = mix3([0.85, 0.52, 0.06], [1.0, 0.84, 0.18], 1 - t * 0.65);
      if (rand() < 0.06) col = [1.0, 0.95, 0.55];
      put(PTS, p, col, [0, 0, 0], rand(), 0);
      if (i % 30 === 0) surfSamples.push(p);
    }

    // 22 delicate white ray petals
    const numPetals = 22;
    for (let p = 0; p < numPetals; p++) {
      const az = (p * TAU) / numPetals + rnd(-0.04, 0.04);
      const S = petalSurface({
        L: scale * rnd(0.74, 0.86),
        W: scale * 0.11,
        az,
        r0: 0.23,
        phi0: 1.48 + rnd(-0.1, 0.15),
        a1: 0.25,
        a2: 0.45,
        tw: rnd(-0.18, 0.18),
        bend: rnd(-0.04, 0.04),
        k: 0.18,
        ruf: 0.04,
        fr: 10,
        ph: rnd(0, TAU),
        wPow1: 0.65,
        wPow2: 0.65,
        midrib: 0.03,
      });

      const nPts = Math.round(820 * ctx.density);
      for (let k = 0; k < nPts; k++) {
        const u = Math.pow(rand(), 0.85);
        const v = rnd(-1, 1);
        const P = S.pos(u, v);
        const Wp = fr.pt(P);
        let c = mix3([0.92, 0.92, 0.82], [1.0, 0.99, 0.98], smooth(0.05, 0.45, u));
        // Subtle blush/cream shading
        const sh = rnd(0.84, 1.06) * (0.75 + 0.25 * u);
        c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
        put(PTS, Wp, c, [0, 0, 0], rand(), 0);
        if (k % 22 === 0) surfSamples.push(Wp);
      }

      const nHair = Math.round(45 * ctx.density);
      for (let k = 0; k < nHair; k++) {
        const u = 0.25 + 0.75 * rand();
        const v = rand() < 0.5 ? -1 : 1;
        const P = S.pos(u, v);
        const d = norm([rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(0.2, 0.8)]);
        const Wp = fr.pt(P);
        const V = fr.dir(d).map((x) => x * scale * rnd(0.03, 0.065));
        const seed = rand();
        put(HAIR, Wp, [0.95, 0.95, 0.9], V, seed, 0);
        put(HAIR, Wp, [1.0, 1.0, 1.0], V, seed, 1);
      }
    }
  }

  function addForgetMeNot(ctx, center, axis, scale) {
    const { PTS, HAIR, surfSamples, rng } = ctx;
    const { rand, rnd } = rng;
    const fr = frame(center, axis);

    // Sunny yellow eye
    const eyePts = Math.round(420 * ctx.density);
    for (let i = 0; i < eyePts; i++) {
      const r = 0.09 * scale * Math.sqrt(rand());
      const th = rnd(0, TAU);
      const p = fr.pt([r * Math.cos(th), r * Math.sin(th), 0.03 * scale]);
      put(PTS, p, [1.0, 0.86, 0.22], [0, 0, 0], rand(), 0);
    }

    // 5 sky-blue rounded petals
    for (let p = 0; p < 5; p++) {
      const az = (p * TAU) / 5 + rnd(-0.05, 0.05);
      const S = petalSurface({
        L: scale * 0.26,
        W: scale * 0.14,
        az,
        r0: 0.14,
        phi0: 1.38,
        a1: 0.2,
        a2: 0.15,
        tw: 0,
        bend: 0,
        k: 0.15,
        ruf: 0.02,
        fr: 6,
        ph: 0,
        wPow1: 0.6,
        wPow2: 0.55,
        midrib: 0.02,
      });
      const nPts = Math.round(520 * ctx.density);
      for (let k = 0; k < nPts; k++) {
        const u = Math.pow(rand(), 0.78);
        const v = rnd(-1, 1);
        const Wp = fr.pt(S.pos(u, v));
        let col = mix3([0.96, 0.96, 1.0], [0.35, 0.72, 1.0], smooth(0.08, 0.45, u));
        col = mix3(col, [0.58, 0.86, 1.0], smooth(0.65, 1.0, u) * 0.5);
        put(PTS, Wp, col, [0, 0, 0], rand(), 0);
        if (k % 18 === 0) surfSamples.push(Wp);
      }
      const nHair = Math.round(28 * ctx.density);
      for (let k = 0; k < nHair; k++) {
        const u = 0.35 + 0.65 * rand();
        const v = rand() < 0.5 ? -1 : 1;
        const Wp = fr.pt(S.pos(u, v));
        const V = fr.dir(norm([rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(0.2, 0.8)])).map((x) => x * scale * 0.05);
        const seed = rand();
        put(HAIR, Wp, [0.55, 0.85, 1.0], V, seed, 0);
        put(HAIR, Wp, [0.95, 0.98, 1.0], V, seed, 1);
      }
    }
  }

  function buildRomashka(density) {
    const ctx = { PTS: [], HAIR: [], CONN: [], surfSamples: [], rng: createRng(88051923), density };
    const root = [0.05, -2.35, -0.2];

    const chamomiles = [
      { c: [-0.42, 0.78, 0.15], a: [-0.32, 0.35, 0.88], s: 1.05 },
      { c: [0.56, 0.38, 0.22], a: [0.38, 0.25, 0.88], s: 0.95 },
      { c: [-0.15, -0.35, 0.28], a: [-0.08, -0.15, 0.98], s: 0.92 },
    ];
    const forgetMeNots = [
      { c: [0.18, 1.15, -0.05], a: [0.15, 0.65, 0.75], s: 0.92 },
      { c: [-0.88, 0.18, 0.05], a: [-0.55, 0.2, 0.8], s: 0.86 },
      { c: [0.85, -0.38, 0.08], a: [0.48, -0.15, 0.85], s: 0.9 },
      { c: [-0.62, -0.92, 0.08], a: [-0.38, -0.4, 0.82], s: 0.84 },
      { c: [0.22, -0.82, 0.12], a: [0.18, -0.25, 0.94], s: 0.82 },
      { c: [0.76, 0.92, -0.12], a: [0.42, 0.55, 0.72], s: 0.78 },
    ];

    for (const f of chamomiles) {
      const ax = norm(f.a);
      const back = [f.c[0] - ax[0] * 0.6, f.c[1] - ax[1] * 0.6 - 0.35, f.c[2] - ax[2] * 0.6];
      addStem(ctx, f.c, back, root, 0.024, 2400, [0.24, 0.46, 0.16]);
      addChamomile(ctx, f.c, f.a, f.s);
    }

    for (const f of forgetMeNots) {
      const ax = norm(f.a);
      const back = [f.c[0] - ax[0] * 0.4, f.c[1] - ax[1] * 0.4 - 0.3, f.c[2] - ax[2] * 0.4];
      addStem(ctx, f.c, back, root, 0.016, 1400, [0.22, 0.44, 0.18]);
      addForgetMeNot(ctx, f.c, f.a, f.s);
    }

    addLilyLeaf(ctx, [-0.1, -0.8, -0.15], [-0.4, 0.7, 0.3], 2.9, 0.78);
    addLilyLeaf(ctx, [0.15, -0.95, -0.15], [0.55, 0.65, 0.25], 0.2, 0.82);
    addLilyLeaf(ctx, [0.05, -1.45, -0.18], [-0.55, 0.5, 0.35], 3.3, 0.72);

    addGossamerConnections(ctx, 4500, [0.82, 0.94, 1.0], 0.22, 1.25);
    addPollenMotes(ctx, [0, 0.15, 0], 2.1, 850, [1.0, 0.88, 0.38], [0.45, 0.82, 1.0]);
    return ctx;
  }

  // =========================================================================
  // 5. ETERNAL LONG-DISTANCE BOUQUET + CONSTELLATION ARC FINALE
  // =========================================================================
  function addConstellationHeartAndStars(ctx) {
    const { PTS, HAIR, CONN, rng } = ctx;
    const { rand, rnd } = rng;

    // Two twin stars across the horizon connected by a glowing arc of threads
    const starA = [-1.55, 1.48, -0.45];
    const starB = [1.55, 1.48, -0.45];
    const drawStar = (center, col) => {
      const n = Math.round(360 * ctx.density);
      for (let i = 0; i < n; i++) {
        const r = 0.08 * Math.pow(rand(), 1.4);
        const th = rnd(0, TAU);
        const u = rnd(-1, 1);
        const s = Math.sqrt(1 - u * u);
        const p = [center[0] + r * s * Math.cos(th), center[1] + r * u, center[2] + r * s * Math.sin(th)];
        put(PTS, p, col, [0, 0, 0], rand(), 0);
      }
      for (let i = 0; i < 16; i++) {
        const th = (i * TAU) / 16;
        const v = [Math.cos(th) * 0.16, Math.sin(th) * 0.16, rnd(-0.05, 0.05)];
        const seed = rand();
        put(HAIR, center, col, v, seed, 0);
        put(HAIR, center, [1, 1, 1], v, seed, 1);
      }
    };

    drawStar(starA, [1.0, 0.72, 0.86]);
    drawStar(starB, [0.72, 0.88, 1.0]);

    // Glowing parabolic bridge between the two stars
    const segs = 44;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = starA[0] + (starB[0] - starA[0]) * t;
      const y = starA[1] + Math.sin(t * Math.PI) * 0.36;
      const z = starA[2] + Math.sin(t * Math.PI) * 0.18;
      const pt = [x, y, z];
      const col = mix3([1.0, 0.74, 0.86], [0.78, 0.90, 1.0], t);
      put(PTS, pt, col, [0, 0, 0], rand(), 0);
      if (prev) {
        put(CONN, prev, col, [0, 0, 0], rand(), 0);
        put(CONN, pt, col, [0, 0, 0], rand(), 0);
      }
      prev = pt;
    }

    // Subtle luminous 3D ribbon halo embracing the bouquet
    const haloPts = Math.round(1800 * ctx.density);
    for (let i = 0; i < haloPts; i++) {
      const t = rand() * TAU;
      const r = 1.68 + rnd(-0.03, 0.03);
      const p = [
        r * Math.cos(t),
        -0.35 + 0.35 * Math.sin(t * 2),
        r * Math.sin(t) * 0.82,
      ];
      const col = mix3([1.0, 0.78, 0.42], [1.0, 0.62, 0.82], 0.5 + 0.5 * Math.sin(t));
      put(PTS, p, col, [0, 0, 0], rand(), 0);
    }
  }

  function buildBouquetFinale(density) {
    const ctx = { PTS: [], HAIR: [], CONN: [], surfSamples: [], rng: createRng(20260214), density };
    const root = [0.0, -2.35, -0.2];

    const lilyPos = [-0.62, 0.68, 0.12];
    const lilyAx = [-0.45, 0.38, 0.8];
    const rosePos = [0.58, 0.52, 0.22];
    const roseAx = [0.32, 0.32, 0.88];
    const lotusPos = [0.0, -0.25, 0.34];
    const lotusAx = [0.0, 0.55, 0.84];
    const chamPos = [-0.58, -0.68, 0.18];
    const chamAx = [-0.36, -0.18, 0.9];
    const fmnA = [0.68, -0.58, 0.16];
    const fmnB = [0.05, 1.05, -0.04];

    for (const [c, a] of [
      [lilyPos, lilyAx],
      [rosePos, roseAx],
      [lotusPos, lotusAx],
      [chamPos, chamAx],
      [fmnA, [0.42, -0.2, 0.88]],
      [fmnB, [0.05, 0.55, 0.82]],
    ]) {
      const ax = norm(a);
      const back = [c[0] - ax[0] * 0.6, c[1] - ax[1] * 0.6 - 0.35, c[2] - ax[2] * 0.6];
      addStem(ctx, c, back, root, 0.026, 2200, [0.20, 0.42, 0.14]);
    }

    addLilyLeaf(ctx, [-0.15, -0.75, -0.15], [-0.5, 0.65, 0.3], 2.8, 0.85);
    addLilyLeaf(ctx, [0.18, -0.85, -0.15], [0.55, 0.65, 0.25], 0.3, 0.85);
    addLilyLeaf(ctx, [0.0, -1.45, -0.2], [-0.45, 0.45, 0.4], 3.3, 0.78);

    addLilyFlower(ctx, lilyPos, lilyAx, 0.92, { n: 8000 });
    addRoseBloom(ctx, rosePos, roseAx, 0.88, 24, 1500);
    addChamomile(ctx, chamPos, chamAx, 0.86);
    addForgetMeNot(ctx, fmnA, [0.42, -0.2, 0.88], 0.92);
    addForgetMeNot(ctx, fmnB, [0.05, 0.55, 0.82], 0.92);
    addForgetMeNot(ctx, [-0.08, 0.18, 0.42], [-0.08, 0.2, 0.98], 0.78);

    // Compact lotus accent at center-lower heart
    const frLot = frame(lotusPos, lotusAx);
    for (let i = 0; i < 9; i++) {
      const az = (i * TAU) / 9;
      const S = petalSurface({ L: 0.68, W: 0.2, az, r0: 0.05, phi0: 0.62, a1: 0.52, a2: 0.65, tw: 0, bend: 0, k: 0.36, ruf: 0.05, fr: 12, ph: 0, wPow1: 0.65, wPow2: 0.8, midrib: 0.06 });
      const nPts = Math.round(1400 * density);
      for (let k = 0; k < nPts; k++) {
        const u = Math.pow(ctx.rng.rand(), 0.8);
        const v = ctx.rng.rnd(-1, 1);
        const Wp = frLot.pt(S.pos(u, v));
        const col = mix3([0.28, 0.24, 0.82], [0.84, 0.92, 1.0], u);
        put(ctx.PTS, Wp, col, [0, 0, 0], ctx.rng.rand(), 0);
        if (k % 20 === 0) ctx.surfSamples.push(Wp);
      }
    }

    addConstellationHeartAndStars(ctx);
    addGossamerConnections(ctx, 5000, [1.0, 0.9, 0.95], 0.24, 1.35);
    addPollenMotes(ctx, [0, 0.2, 0], 2.35, 1000, [1.0, 0.85, 0.5], [1.0, 0.68, 0.85]);
    return ctx;
  }

  const SCENES = [
    {
      id: 'lilies',
      shortLabel: 'I. Лилии',
      kicker: 'Глава I · Звёздные лилии',
      title: 'Первая искра',
      text: 'Алые звёздные лилии, сплетённые из живого света. Каждая нежная нить дышит тихой мыслью о тебе.',
      ru: 'Для моей Катюши',
      build: buildLilies,
    },
    {
      id: 'rose',
      shortLabel: 'II. Роза',
      kicker: 'Глава II · Бархатная роза',
      title: 'Лепестки нежности',
      text: 'Тридцать бархатных лепестков закручиваются в золотую спираль, совсем как наши ночные разговоры, которые не хочется заканчивать.',
      ru: 'Моя нежная Катя',
      build: buildRose,
    },
    {
      id: 'lotus',
      shortLabel: 'III. Лотос',
      kicker: 'Глава III · Лунный лотос',
      title: 'Под одной луной',
      text: 'Сколько бы часовых поясов ни разделяло наши города, один и тот же лунный свет ложится на твоё и моё окно.',
      ru: 'Сияние ночной тишины',
      build: buildLotus,
    },
    {
      id: 'romashka',
      shortLabel: 'IV. Ромашка',
      kicker: 'Глава IV · Ромашка и Незабудки',
      title: 'Тёплые воспоминания',
      text: 'Солнечные ромашки для тепла и голубые незабудки, потому что каждое расстояние делает тебя только ближе к моему сердцу.',
      ru: 'Ромашка и незабудки для тебя',
      build: buildRomashka,
    },
    {
      id: 'bouquet',
      shortLabel: 'V. Букет',
      kicker: 'Глава V · Вечное созвездие',
      title: 'Афонина Екатерина Юрьевна',
      text: 'Все цветы собраны в один неувядающий букет под двумя звёздами, соединёнными мостом из света. Открой письмо, когда будешь готова.',
      ru: 'Menya Tebya Lyub Lyu ~ your shubhamchik',
      build: buildBouquetFinale,
    },
  ];

  global.FlowerGarden = {
    SCENES,
    createRng,
  };
})(window);
