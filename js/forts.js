// The places goblins and thugs live in: a camp, a ruin, a mine, a landing, a fortress and a rubbish heap.
import { Geo, K, shade, rgb } from './geo.js';
import { RNG, TAU, clamp, hashStr } from './util.js';
import { height, addCollider, HOLD } from './terrain.js';
import { lights, fires, placeMesh, placeInto, STYLE, house, barrel, crate, roof } from './props.js';

const W = (c, o = {}) => ({ kind: K.wood, color: c, ...o }),
  ST = (c, o = {}) => ({ kind: K.stone, color: c, ...o }),
  BR = (c, o = {}) => ({ kind: K.brick, color: c, ...o }),
  CL = (c, o = {}) => ({ kind: K.cloth, color: c, ...o }),
  PL = (c, o = {}) => ({ kind: K.plate, color: c, ...o });
// ---- pieces ------------------------------------------------------------------------------------------------
function stake(g, x, z, h, lean, ry, c) {
  g.at(x, -0.4, z, lean, ry, 0)
    .cyl(0, 0, 0, 0.15, h, W(c, { seg: 6 }))
    .cone(0, h, 0, 0.15, 0.55, W(shade(c, 1.45), { seg: 6 }))
    .reset();
}
function hides(r, R, cols) {
  // patched hide tent on crossed poles
  const g = new Geo(),
    H = R * 1.5,
    n = 11,
    pc = Array.from({ length: n * 5 }, () => shade(r.pick(cols), r.range(0.8, 1.15))),
    sag = a => 1 + 0.05 * Math.sin(a * n) - 0.02;
  g.loft(
    [
      [0, 1],
      [0.24, 0.84],
      [0.5, 0.58],
      [0.76, 0.32],
      [0.95, 0.13],
    ].map(([y, k], i) => ({ p: [0, y * H - 0.1, 0], rx: R * k, f: a => sag(a) * (i ? 1 : 1.03) })),
    {
      seg: 22,
      kind: K.leather,
      color: (x, y, z) =>
        pc[(Math.floor((Math.atan2(z, x) / TAU + 0.5) * n) % n) + Math.min(4, Math.floor(clamp(y / H) * 5)) * n],
    },
  );
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3,
      q = 1.5 + r() * 0.5;
    g.tube(
      [
        [Math.cos(a) * R * 0.24, H * 0.82, Math.sin(a) * R * 0.24],
        [-Math.cos(a) * 0.3 * q, H * (1.08 + r() * 0.1), -Math.sin(a) * 0.3 * q],
      ],
      0.075,
      W('#5a4028', { seg: 5 }),
    );
  }
  const z = R * 0.93;
  g.at(0, 0, z, -0.5, 0, 0).box(0, 0, 0, 1.5, 2.1, 0.14, { color: '#17100c', bevel: 0.05 }).reset();
  for (const s of [-1, 1]) {
    g.at(s * 0.92, 0, z + 0.1, -0.5, s * 0.5, s * -0.1)
      .box(0, -0.1, 0, 0.6, 2.3, 0.07, { kind: K.leather, color: shade(cols[0], 0.9) })
      .reset();
    stake(g, s * 1.25, z + 0.55, 1.5, 0, 0, '#5a4028');
    g.ball(s * 1.25, 1.75, z + 0.55, 0.2, 0.24, 0.22, ST('#e4dcc4', { seg: 8 }));
    for (const e of [-1, 1])
      g.ball(s * 1.25 + e * 0.075, 1.78, z + 0.74, 0.05, 0.06, 0.04, { color: '#17100c', seg: 5 });
  }
  return g;
}
function totem(r, c) {
  const g = new Geo();
  g.cyl(0, -0.5, 0, 0.17, 4.4, W('#5a4028', { top: 0.11, seg: 7 }));
  for (let k = 0; k < 3; k++) {
    const y = 1.5 + k * 0.85,
      s = 0.32 - k * 0.04;
    g.ball(0, y, 0.12, s, s * 1.1, s, ST('#e8e0c8', { seg: 10 }));
    for (const e of [-1, 1]) {
      g.ball(e * s * 0.4, y + 0.03, 0.12 + s * 0.86, s * 0.24, s * 0.26, 0.06, { color: '#17100c', seg: 6 });
      g.tube(
        [
          [e * s * 0.8, y + s * 0.5, 0.1],
          [e * s * 1.7, y + s * 0.9, 0.12],
          [e * s * 1.9, y + s * 1.8, 0.16],
        ],
        [0.07, 0.05, 0.012],
        ST('#cfc4a4', { seg: 5 }),
      );
    }
  }
  g.box(0, 3.45, 0, 1.7, 0.1, 0.1, W('#5a4028'));
  for (let k = 0; k < 5; k++)
    g.at(-0.7 + k * 0.35, 3.42, 0.02, 0.1, 0, r.range(-0.15, 0.15))
      .box(0, -0.75 - r() * 0.3, 0, 0.13, 0.8, 0.03, CL(k % 2 ? c : '#d8c8a0'))
      .reset();
  return g;
}
function perch(r, cloth, H = 5) {
  // crooked lookout on four legs
  const g = new Geo(),
    w = '#6a4a2e';
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      g.tube(
        [
          [x * 1.5, -0.5, z * 1.5],
          [x * 1.25 + r.range(-0.12, 0.12), H * 0.5, z * 1.25],
          [x * 1.05, H + 2, z * 1.05],
        ],
        [0.17, 0.15, 0.11],
        W(w, { seg: 6 }),
      );
  for (let k = 0; k < 6; k++)
    g.box(-1.35 + k * 0.54, H - 0.14, 0, 0.5, 0.13, 3.1 + r() * 0.4, W(shade(w, r.range(1, 1.4))));
  for (const [x, z, a, b] of [
    [0, 1.4, 2.9, 0.1],
    [0, -1.4, 2.9, 0.1],
    [1.4, 0, 0.1, 2.9],
  ]) {
    g.box(x, H + 0.5, z, a, 0.12, b, W(w));
    g.box(x, H + 0.95, z, a, 0.1, b, W(w));
  }
  for (let k = 0; k < 2; k++)
    g.at(0, H * (0.25 + k * 0.36), 1.35 - k * 0.05, 0, 0, k ? 0.7 : -0.7)
      .box(0, -1.6, 0, 0.13, 3.2, 0.1, W(w))
      .reset();
  g.sheet(
    6,
    4,
    (u, v) => [(u - 0.5) * 3.5, H + 2.55 - Math.abs(u - 0.5) * 1.1 - Math.sin(v * Math.PI) * 0.22, (v - 0.5) * 3.3],
    { kind: K.leather, col: (u, v) => shade(cloth, 0.8 + 0.35 * ((Math.floor(u * 3) + Math.floor(v * 2)) % 2)) },
  );
  for (const s of [-1, 1])
    g.at(-1.55 - 0.25, 0, s * 0.35, 0, 0, -0.12)
      .cyl(0, -0.3, 0, 0.07, H + 0.6, W(w, { seg: 5 }))
      .reset();
  for (let k = 0; k < 9; k++)
    g.box(-1.78 + ((k * H) / 9) * 0.12, 0.4 + (k * H) / 9.3, 0, 0.1, 0.09, 0.78, W(shade(w, 1.3)));
  return g;
}
function pot(r, big = 1) {
  const g = new Geo();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    g.ball(Math.cos(a) * 1.1 * big, 0.1, Math.sin(a) * 1.1 * big, 0.28, 0.23, 0.28, ST('#7a746c', { seg: 6 }));
  }
  for (let k = 0; k < 5; k++)
    g.at(0, 0.22, 0, 1.25, k * 1.25, 0)
      .cyl(0, -0.75, 0, 0.12, 1.5, { kind: K.bark, color: '#3a2618', seg: 6 })
      .reset();
  g.ball(0, 0.22, 0, 0.55, 0.24, 0.55, { color: '#ff7a1a', glow: 1, seg: 8 });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4;
    g.tube(
      [
        [Math.cos(a) * 1.5 * big, 0, Math.sin(a) * 1.5 * big],
        [0, 3 * big, 0],
      ],
      0.07,
      W('#4a3422', { seg: 5 }),
    );
  }
  g.cyl(0, 1.75 * big, 0, 0.02, 1.2 * big, PL('#3a3838', { seg: 4 }));
  g.loft(
    [
      { p: [0, 0.85 * big, 0], rx: 0.25 * big },
      { p: [0, 1 * big, 0], rx: 0.5 * big },
      { p: [0, 1.35 * big, 0], rx: 0.58 * big },
      { p: [0, 1.7 * big, 0], rx: 0.46 * big },
      { p: [0, 1.74 * big, 0], rx: 0.52 * big },
      { p: [0, 1.66 * big, 0], rx: 0.4 * big },
    ],
    { seg: 14, ...PL('#33323a') },
  );
  g.cyl(0, 1.6 * big, 0, 0.42 * big, 0.03, { color: '#8aa03a', glow: 0.25, seg: 12 });
  return g;
}
function loot(r, s = 1) {
  // a heap worth walking in for
  const g = new Geo();
  g.ball(0, 0, 0, 1.25 * s, 0.5 * s, 1.1 * s, { kind: K.plate, color: '#d8a83a', seg: 14, rows: 7 });
  for (let k = 0; k < 46; k++) {
    const a = r() * TAU,
      d = Math.sqrt(r()) * 1.5 * s,
      y = Math.max(0.02, 0.5 * s * Math.sqrt(Math.max(0, 1 - (d / (1.25 * s)) ** 2)));
    g.at(Math.cos(a) * d, y, Math.sin(a) * d * 0.9, r.range(-0.6, 0.6), r() * 6, r.range(-0.6, 0.6))
      .cyl(0, 0, 0, 0.1 * s, 0.03, PL(r() < 0.75 ? '#f0c04a' : '#d8dce4', { seg: 9, glow: 0.12 }))
      .reset();
  }
  g.at(0.55 * s, 0.42 * s, 0.2 * s, 0.2, 0, 0.5)
    .loft(
      [
        { p: [0, 0, 0], rx: 0.12 },
        { p: [0, 0.04, 0], rx: 0.03 },
        { p: [0, 0.2, 0], rx: 0.035 },
        { p: [0, 0.26, 0], rx: 0.12 },
        { p: [0, 0.46, 0], rx: 0.16 },
      ],
      { seg: 10, ...PL('#f0c04a') },
    )
    .reset();
  g.at(-0.5 * s, 0.4 * s, 0.35 * s, 1.2, 0.4, 0)
    .cyl(0, 0, 0, 0.3, 0.04, PL('#c8ccd4', { seg: 16 }))
    .reset();
  for (const [x, z, c] of [
    [-0.2, 0.6, '#d8304a'],
    [0.3, 0.55, '#3a8ae0'],
    [-0.6, -0.2, '#3ac06a'],
  ])
    g.shard(x * s, 0.42 * s, z * s, 0.08, 0.2, { color: c, glow: 0.35 });
  return g;
}
function wagon(r, c, o = {}) {
  const g = new Geo(),
    w = '#7a5434';
  g.box(0, 0.85, 0, 1.8, 0.16, 3.4, W(w));
  for (const s of [-1, 1]) {
    g.box(s * 0.92, 1, 0, 0.1, 0.6, 3.4, W(shade(w, 0.9)));
    for (const z of [-1.1, 1.1])
      if (!(o.broken && s > 0 && z > 0)) {
        g.at(s * 1.1, 0.72, z, 0, 0, Math.PI / 2);
        g.loft(
          [
            { p: [0, -0.06, 0], rx: 0.72 },
            { p: [0, 0.06, 0], rx: 0.72 },
            { p: [0, 0.06, 0], rx: 0.56 },
            { p: [0, -0.06, 0], rx: 0.56 },
            { p: [0, -0.06, 0], rx: 0.72 },
          ],
          { seg: 18, ...W('#4a3220') },
        );
        g.cyl(0, -0.1, 0, 0.13, 0.2, W('#4a3220'));
        g.reset();
        for (let k = 0; k < 4; k++)
          g.at(s * 1.1, 0.72, z, (k * Math.PI) / 4, 0, 0)
            .box(0, -0.6, 0, 0.07, 1.2, 0.08, W('#5a3e28'))
            .reset();
      }
  }
  for (const z of [-1.7, 1.7]) g.box(0, 1, z, 1.8, 0.55, 0.1, W(shade(w, 0.9)));
  for (const s of [-1, 1])
    g.tube(
      [
        [s * 0.55, 0.85, 1.7],
        [s * 0.5, 0.5, 3.4],
      ],
      0.07,
      W(w, { seg: 5 }),
    );
  if (o.cover !== 0)
    g.sheet(
      10,
      6,
      (u, v) => {
        const a = Math.PI * u;
        return [-Math.cos(a) * 1, 1.5 + Math.sin(a) * 1.15, (v - 0.5) * 3.3];
      },
      { kind: K.cloth, col: (u, v) => shade(c, 0.85 + 0.25 * Math.sin(v * 9) ** 2) },
    );
  else
    for (let k = 0; k < 4; k++)
      g.ball(
        r.range(-0.5, 0.5),
        1.25,
        -1.1 + k * 0.7,
        0.42,
        0.36,
        0.4,
        CL(shade('#b89a6a', r.range(0.85, 1.1)), { seg: 9 }),
      );
  return g;
}
function banner(r, c, H = 6, w = 1.5) {
  const g = new Geo(),
    n = 6;
  g.cyl(0, -0.5, 0, 0.1, H + 0.5, W('#3a2a22', { seg: 7 }));
  g.box(0, H - 0.35, 0.08, w + 0.3, 0.11, 0.11, W('#3a2a22'));
  g.sheet(
    6,
    8,
    (u, v) => [
      (u - 0.5) * w,
      H - 0.4 - v * H * 0.48 * (1 - 0.13 * Math.sin(u * Math.PI)),
      0.16 + Math.sin(v * 5 + u * 3) * 0.09 * v,
    ],
    {
      kind: K.cloth,
      col: (u, v) =>
        (Math.abs(u - 0.5) < 0.1 && v > 0.22 && v < 0.72) || Math.hypot((u - 0.5) * w, (v - 0.28) * H * 0.48) < 0.3
          ? rgb('#c8a24a')
          : shade(c, 0.8 + 0.25 * (1 - v)),
      hole: (i, j) => j === 7 && i % 2 === n % 2,
    },
  );
  g.cone(0, H, 0, 0.12, 0.5, PL('#b8a878', { seg: 6 }));
  return g;
}
function brazier(c = '#4a4244') {
  const g = new Geo();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    g.tube(
      [
        [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55],
        [Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3],
        [Math.cos(a) * 0.42, 1.25, Math.sin(a) * 0.42],
      ],
      0.05,
      PL(c, { seg: 5 }),
    );
  }
  g.loft(
    [
      { p: [0, 1, 0], rx: 0.2 },
      { p: [0, 1.2, 0], rx: 0.5 },
      { p: [0, 1.45, 0], rx: 0.58 },
      { p: [0, 1.36, 0], rx: 0.44 },
    ],
    { seg: 10, ...PL(c) },
  );
  g.ball(0, 1.38, 0, 0.4, 0.16, 0.4, { color: '#ff8a2a', glow: 1, seg: 8 });
  return g;
}
function boat(r, L, c, o = {}) {
  // clinker hull, bow along +z
  const g = new Geo(),
    n = 9,
    m = 4,
    B = L * 0.2,
    D = L * 0.15;
  for (let j = 0; j < m; j++) {
    const c1 = shade(c, 0.8 + 0.13 * j + r() * 0.05);
    g.sheet(
      n * 2,
      1,
      (u, v) => {
        const t = u * 2 - 1,
          k = (j + v) / m,
          bw = Math.pow(1 - Math.abs(t) ** 2.4, 0.7);
        const a = ((k * Math.PI) / 2) * 0.95;
        return [Math.sin(a) * B * bw + j * 0.012, D * (1 - Math.cos(a)) + Math.abs(t) ** 3 * D * 0.75, (t * L) / 2];
      },
      { kind: K.wood, col: c1 },
    );
    g.sheet(
      n * 2,
      1,
      (u, v) => {
        const t = u * 2 - 1,
          k = (j + v) / m,
          bw = Math.pow(1 - Math.abs(t) ** 2.4, 0.7);
        const a = ((k * Math.PI) / 2) * 0.95;
        return [-Math.sin(a) * B * bw - j * 0.012, D * (1 - Math.cos(a)) + Math.abs(t) ** 3 * D * 0.75, (t * L) / 2];
      },
      { kind: K.wood, col: c1 },
    );
  }
  for (const t of [-0.45, 0, 0.45])
    g.box(
      0,
      D * 0.62,
      t * L * 0.62,
      B * 1.62 * Math.pow(1 - Math.abs(t * 1.24) ** 2.4, 0.7),
      0.08,
      0.34,
      W(shade(c, 1.3)),
    );
  g.tube(
    [
      [0, D * 1.6, L / 2 - 0.05],
      [0, D * 2.2, L / 2 + 0.12],
    ],
    [0.1, 0.05],
    W(shade(c, 0.7), { seg: 6 }),
  );
  if (o.deck) {
    g.sheet(
      12,
      2,
      (u, v) => {
        const t = u * 1.7 - 0.85;
        return [
          (v - 0.5) * 2 * B * 0.97 * Math.pow(1 - Math.abs(t) ** 2.4, 0.7),
          D * 0.82 + Math.abs(t) ** 3 * D * 0.6,
          (t * L) / 2,
        ];
      },
      { kind: K.wood, col: (u, v) => shade('#a07c50', 0.85 + 0.2 * (Math.floor(u * 14) % 2)) },
    );
  }
  if (o.mast) {
    const H = L * 0.95;
    g.cyl(0, 0, L * 0.06, 0.14, H, W('#6a4a2e', { top: 0.08, seg: 8 }));
    g.at(0, H * 0.82, L * 0.06, 0.12, 0, Math.PI / 2)
      .cyl(0, -L * 0.36, 0, 0.08, L * 0.72, W('#6a4a2e', { seg: 6 }))
      .reset();
    g.sheet(
      8,
      6,
      (u, v) => [
        (u - 0.5) * L * 0.68,
        H * 0.8 - v * H * 0.52,
        L * 0.06 + 0.12 + Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * L * 0.11,
      ],
      {
        kind: K.cloth,
        col: (u, v) => shade(o.mast, 0.82 + 0.2 * (Math.floor(u * 8) % 2)),
        hole: (i, j) => (i * 5 + j * 3) % 23 === 0,
      },
    );
    for (const s of [-1, 1])
      g.tube(
        [
          [0, H * 0.95, L * 0.06],
          [s * B * 0.9, D, -L * 0.12],
        ],
        0.025,
        W('#b8a078', { seg: 4 }),
      );
    g.tube(
      [
        [0, H * 0.95, L * 0.06],
        [0, D * 1.8, L * 0.5],
      ],
      0.025,
      W('#b8a078', { seg: 4 }),
    );
  }
  if (o.cargo)
    for (let k = 0; k < 3; k++)
      g.ball(
        r.range(-0.2, 0.2) * B,
        D * 0.85,
        (-0.25 + k * 0.24) * L,
        0.4,
        0.32,
        0.42,
        CL(shade('#b89a6a', r.range(0.8, 1.1)), { seg: 9 }),
      );
  return g;
}
function ruinWall(r, L, H, c, o = {}) {
  // broken courses, lower towards the ends
  const g = new Geo(),
    n = Math.max(2, Math.round(L / 1.15));
  for (let k = 0; k < n; k++) {
    const t = ((k + 0.5) / n) * 2 - 1,
      h = Math.max(0.6, H * (o.flat ? 1 : 1 - Math.abs(t) ** 2 * 0.5) * r.range(0.72, 1.05));
    if (o.gap && Math.abs(((k + 0.5) * L) / n - o.gap) < 1.75) {
      if (o.lintel) g.box(-L / 2 + ((k + 0.5) * L) / n, H * 0.72, 0, L / n + 0.3, 0.5, 0.85, ST(shade(c, 1.1)));
      continue;
    }
    g.box(
      -L / 2 + ((k + 0.5) * L) / n,
      -0.8,
      0,
      L / n + 0.03,
      h + 0.8,
      0.72,
      BR(shade(c, r.range(0.92, 1.08)), { bevel: 0.07 }),
    );
    if (r() < 0.4)
      g.at(-L / 2 + ((k + 0.5) * L) / n, h, 0, r.range(-0.2, 0.2), r() * 3, r.range(-0.2, 0.2))
        .box(0, -0.05, 0, 0.7, 0.35, 0.6, ST(shade(c, 1.12)))
        .reset();
  }
  if (o.ivy)
    for (let k = 0; k < L * 4; k++) {
      const x = r.range(-L / 2, L / 2),
        y = r() ** 1.6 * H * 0.75,
        s = r.range(0.12, 0.28);
      g.ball(x, y, (r() < 0.5 ? -1 : 1) * 0.4, s, s * 0.8, 0.1, {
        kind: K.leaf,
        color: shade(o.ivy, r.range(0.7, 1.2)),
        seg: 6,
        rows: 4,
      });
    }
  return g;
}
function rubble(r, R, c, n = 14) {
  const g = new Geo();
  for (let k = 0; k < n; k++) {
    const a = r() * TAU,
      d = Math.sqrt(r()) * R,
      s = r.range(0.25, 0.7) * (1 - (d / R) * 0.4);
    g.at(Math.cos(a) * d, s * 0.15, Math.sin(a) * d, r() * 3, r() * 3, r() * 3)
      .box(0, 0, 0, s, s * 0.8, s * 1.1, ST(shade(c, r.range(0.85, 1.12)), { mid: 1, bevel: 0.09 }))
      .reset();
  }
  return g;
}
function mound(r, R, H, c) {
  const g = new Geo(),
    f = a => 1 + 0.13 * Math.sin(a * 3 + R) + 0.08 * Math.sin(a * 5 + H);
  g.loft(
    [
      { p: [0, -0.8, 0], rx: R * 1.08, f },
      { p: [0, H * 0.3, 0], rx: R * 0.86, f },
      { p: [0, H * 0.66, 0], rx: R * 0.55, f },
      { p: [0, H * 0.92, 0], rx: R * 0.26 },
      { p: [0, H, 0], rx: 0.06 },
    ],
    {
      seg: 18,
      sub: 2,
      kind: K.stone,
      color: (x, y, z) => shade(c, 0.8 + 0.35 * clamp(y / H) + 0.08 * Math.sin(x * 3 + z * 4)),
    },
  );
  for (let k = 0; k < 9; k++) {
    const a = r() * TAU,
      d = R * r.range(0.75, 1.15),
      s = r.range(0.2, 0.5);
    g.ball(Math.cos(a) * d, 0.08, Math.sin(a) * d, s, s * 0.7, s * 0.9, ST(shade(c, r.range(0.8, 1.1)), { seg: 6 }));
  }
  return g;
}
function roundTower(r, R, H, c, top) {
  const g = new Geo();
  g.loft(
    [
      { p: [0, -2, 0], rx: R * 1.25 },
      { p: [0, 1.2, 0], rx: R * 1.06 },
      { p: [0, H * 0.84, 0], rx: R * 0.94 },
      { p: [0, H * 0.87, 0], rx: R * 1.16 },
      { p: [0, H, 0], rx: R * 1.18 },
      { p: [0, H, 0], rx: R * 0.95 },
      { p: [0, H - 0.7, 0], rx: R * 0.93 },
      { p: [0, H - 0.7, 0], rx: 0.05 },
    ],
    { seg: 18, ...BR(c) },
  );
  const n = Math.round(R * 3.4);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    g.at(Math.cos(a) * R * 1.07, H - 0.06, Math.sin(a) * R * 1.07, 0, -a, 0)
      .box(0, 0, 0, 0.5, 0.95, ((R * 1.05) / n) * 3.6, BR(shade(c, 1.12), { bevel: 0.06 }))
      .reset();
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + 0.4;
    g.at(Math.cos(a) * R * 0.97, H * 0.52, Math.sin(a) * R * 0.97, 0, Math.PI / 2 - a, 0)
      .box(0, 0, 0, 0.28, 1.3, 0.3, { color: '#120d0e', bevel: 0.03 })
      .reset();
  }
  for (const y of [0.3, 0.66])
    g.loft(
      [
        { p: [0, H * y, 0], rx: R * 1.06 },
        { p: [0, H * y + 0.3, 0], rx: R * 1.06 },
      ],
      { seg: 18, ...ST(shade(c, 0.8)) },
    );
  if (top) {
    g.ball(0, H + 0.1, 0, 0.75, 0.3, 0.75, { color: '#ff7a1a', glow: 1, seg: 9 });
    g.loft(
      [
        { p: [0, H - 0.7, 0], rx: 0.35 },
        { p: [0, H - 0.2, 0], rx: 0.8 },
        { p: [0, H + 0.1, 0], rx: 0.95 },
      ],
      { seg: 10, ...PL('#3a3436') },
    );
  }
  return g;
}
function curtain(L, H, c, r) {
  const g = new Geo();
  g.box(0, -2, 0, L + 0.2, H + 2, 1.5, BR(c, { bevel: 0.08 }));
  g.box(0, -2, 0, L + 0.2, 3.1, 1.95, BR(shade(c, 0.86), { bevel: 0.2 }));
  g.box(0, H - 0.4, 0, L + 0.2, 0.4, 1.9, ST(shade(c, 0.85)));
  const n = Math.max(1, Math.round(L / 1.5));
  for (let k = 0; k < n; k++)
    g.box(
      -L / 2 + ((k + 0.5) * L) / n,
      H,
      0.62,
      (L / n) * 0.56,
      0.95,
      0.5,
      BR(shade(c, r.range(1.02, 1.15)), { bevel: 0.06 }),
    );
  return g;
}
function dummy() {
  const g = new Geo();
  g.cyl(0, -0.4, 0, 0.09, 2, W('#6a4a2e')).box(0, 1.25, 0, 1.4, 0.12, 0.12, W('#6a4a2e'));
  g.loft(
    [
      { p: [0, 0.8, 0], rx: 0.25 },
      { p: [0, 1.1, 0], rx: 0.32 },
      { p: [0, 1.5, 0], rx: 0.3 },
      { p: [0, 1.6, 0], rx: 0.12 },
    ],
    { seg: 9, kind: K.thatch, color: '#c8a45a' },
  );
  g.ball(0, 1.85, 0, 0.2, 0.23, 0.2, CL('#c8b07a', { seg: 9 }));
  return g;
}
function rackOf(r) {
  const g = new Geo();
  for (const s of [-1, 1])
    g.tube(
      [
        [s * 1.1, 0, 0.3],
        [s * 1.1, 1.5, 0],
        [s * 1.1, 0, -0.3],
      ],
      0.06,
      W('#5a3e28', { seg: 5 }),
    );
  g.box(0, 1.35, 0, 2.4, 0.1, 0.1, W('#5a3e28'));
  for (let k = 0; k < 5; k++) {
    g.at(-0.85 + k * 0.42, 0, 0.22, -0.17, 0, r.range(-0.06, 0.06))
      .cyl(0, 0.02, 0, 0.035, 2.1, W('#7a5a3a', { seg: 5 }))
      .cone(0, 2.1, 0, 0.09, 0.4, PL('#b0b6be', { seg: 5 }))
      .reset();
  }
  return g;
}

// ---- raising them -------------------------------------------------------------------------------------------
export async function buildHolds(scene, tick) {
  let n = 0;
  for (const id in HOLD) {
    const h = HOLD[id],
      r = RNG(hashStr('hold' + id)),
      big = new Geo(),
      Y = (x, z) => height(x, z);
    // put a piece at an angle from the gate and a distance. face: 0 looks at the middle, or give a turn of your own. col: collider size
    const put = (g, t, d, o = {}) => {
      const [x, z] = h.at(t, d),
        ry = (o.abs ?? Math.atan2(h.x - x, h.z - z)) + (o.turn || 0),
        y = Y(x, z) + (o.y || 0);
      placeInto(big, g, x, z, ry, o.s || 1, y);
      if (o.r) addCollider({ x, z, r: o.r, cam: o.cam, top: y + (o.top ?? 20) });
      if (o.hw) addCollider({ x, z, hw: o.hw, hd: o.hd, a: ry, cam: o.cam, top: y + (o.top ?? 20) });
      return [x, y, z, ry];
    };
    const glow = (t, d, y, c, R) => {
        const [x, z] = h.at(t, d);
        lights.push({ x, y: Y(x, z) + y, z, c, r: R });
      },
      flame = (t, d, y, s) => {
        const [x, z] = h.at(t, d);
        fires.push([x, Y(x, z) + y, z, s]);
      };
    const crates = (t, d, k = 3) => {
      const g = new Geo();
      if (r() < 0.4) {
        barrel(g, 0, 0);
        barrel(g, 0.95, 0.15, 0.9);
        barrel(g, 0.4, 0.9, 0.85);
      } else {
        crate(g, 0, 0, 0, 1.05, 0.2);
        crate(g, 1.1, 0, 0.1, 0.85, 0.7);
        if (k > 2) crate(g, 0.45, 1.05, 0.05, 0.75, 1);
      }
      put(g, t, d, { r: 1, top: 1.7, turn: r() * 6 });
    };
    if (id === 'vale') {
      const cols = ['#8a6a48', '#6e5238', '#a08258', '#7a6a50'];
      put(pot(r, 1.15), 0, 2, { r: 1.5, top: 1.4 });
      flame(0, 2, 0.4, 1.2);
      glow(0, 2, 2.4, '#ffa04a', 17);
      for (const [t, d, R] of [
        [1.0, 12.8, 2.6],
        [-1.05, 12.6, 2.5],
        [1.95, 13.2, 2.4],
        [-1.95, 13.4, 2.7],
        [0.62, 18, 2],
        [-2.62, 13.5, 2.3],
      ])
        put(hides(r, R, cols), t, d, { r: R * 0.92, cam: 1, top: R * 1.5, turn: r.range(-0.2, 0.2) });
      put(hides(r, 3.9, ['#7a3a2a', '#6e5238', '#94603a']), Math.PI, 14.4, { r: 3.5, cam: 1, top: 6 });
      put(perch(r, '#8a5a3a'), 0.42, 14.5, { r: 1.75, top: 8 });
      put(perch(r, '#6a6a3a', 4.4), -2.0, 19.2, { r: 1.75, top: 8 });
      for (const s of [-1, 1]) put(totem(r, '#a8382a'), s * 0.19, 18.5, { r: 0.35, abs: h.g });
      put(loot(r, 0.8), 2.72, 10.8, { r: 0.9, top: 0.5 });
      for (let k = 0; k < 46; k++) {
        const t = 0.3 + (k / 45) * (TAU - 0.6);
        if (Math.abs(t - 1.35) < 0.17 || Math.abs(t - 4.35) < 0.17 || Math.abs(t - 2.75) < 0.12) continue;
        const g = new Geo(),
          H = r.range(1.7, 2.7);
        stake(g, 0, 0, H, 0.55, 0, '#6a4a2e');
        stake(g, 0.75, 0.1, H * 0.8, 0.5, 0.15, '#5a3e28');
        const [x, z] = h.at(t, h.R + 1.6 + r() * 0.5);
        placeInto(big, g, x, z, h.g + t);
        if (k % 2) addCollider({ x, z, hw: 1.25, hd: 0.4, a: h.g + t, top: Y(x, z) + 1.3 });
      }
      crates(1.5, 6.5);
      crates(-1.5, 6.8);
      crates(2.4, 17);
      crates(-0.8, 18.5);
    } else if (id === 'gloam') {
      const c = '#6d6a80',
        iv = '#3f5a48',
        wall = (x, z, L, H, turn, o = {}) => {
          const a = Math.atan2(x, z),
            d = Math.hypot(x, z),
            p = h.at(a, d),
            g = ruinWall(r, L, H, c, { ivy: iv, ...o }),
            ry = h.g + turn;
          placeInto(big, g, p[0], p[1], ry, 1, Y(...p));
          const gap = o.gap;
          const seg = (u, w) =>
            addCollider({
              x: p[0] + Math.cos(ry) * u,
              z: p[1] - Math.sin(ry) * u,
              hw: w,
              hd: 0.45,
              a: ry,
              cam: 1,
              top: Y(...p) + H * 0.75,
            });
          if (gap === undefined) seg(0, L / 2);
          else {
            const l = gap - 1.7,
              q = L - gap - 1.7;
            seg(-L / 2 + l / 2, l / 2);
            seg(L / 2 - q / 2, q / 2);
          }
        };
      // the house: four broken walls, a doorway in front, a hole at the back
      wall(0, 0.2, 17, 5.2, 0, { gap: 8.5, lintel: 1, flat: 1 });
      wall(0, -14, 17, 6.4, Math.PI, { gap: 13 });
      wall(8.5, -6.9, 14, 4.6, Math.PI / 2, { gap: 10.5 });
      wall(-8.5, -6.9, 14, 5.6, -Math.PI / 2);
      wall(-3.4, -10.6, 5.4, 3, Math.PI / 2 + 0.02);
      for (const [x, z, H] of [
        [-8.5, 0.2, 7.4],
        [8.5, 0.2, 5.6],
        [-8.5, -14, 8.6],
        [8.5, -14, 4.6],
      ]) {
        const g = new Geo();
        g.box(0, -1, 0, 1.5, H + 1, 1.5, BR(c, { bevel: 0.1 }));
        g.at(0.1, H, 0, 0.1, 0.5, 0.12)
          .box(0, -0.1, 0, 1.3, 0.5, 1.2, ST(shade(c, 1.15)))
          .reset();
        put(g, Math.atan2(x, z), Math.hypot(x, z), { abs: h.g, r: 1, cam: 1, top: H });
      }
      {
        const g = new Geo();
        for (let k = 0; k < 4; k++)
          g.at(-6 + k * 1.7, 5.2 - k * 0.5, -4, 0, 0.05 * k, -0.25)
            .box(0, 0, 0, 0.3, 0.32, 9.5, W('#3a2c34'))
            .reset();
        g.sheet(8, 6, (u, v) => [-7.8 + u * 7, 5.7 - u * 1.9 - Math.sin(v * Math.PI) * 0.5, -9 + v * 8.4], {
          kind: K.cloth,
          col: (u, v) => shade('#4a3a62', 0.8 + 0.3 * ((Math.floor(u * 4) + Math.floor(v * 3)) % 2)),
          hole: (i, j) => (i * 7 + j * 5) % 19 === 0,
        });
        put(g, Math.PI, 0.001, { abs: h.g });
      }
      for (const [t, d, s] of [
        [1.15, 13.4, 1],
        [-1.2, 13.2, 0],
        [2.25, 14.6, 1],
      ])
        put(wagon(r, '#3c3450', { cover: s, broken: !s }), t, d, {
          hw: 1.35,
          hd: 2,
          cam: s,
          top: 2.7,
          turn: r.range(0.8, 1.5),
        });
      for (const s of [-1, 1]) {
        const g = new Geo();
        g.box(0, -0.8, 0, 1.5, 4.4, 1.5, BR(c, { bevel: 0.1 }))
          .box(0, 3.6, 0, 1.9, 0.35, 1.9, ST(shade(c, 0.85)))
          .ball(0, 4.45, 0, 0.6, 0.6, 0.6, ST(shade(c, 1.1), { seg: 12 }));
        put(g, s * 0.2, 19.3, { r: 1.05, cam: 1, top: 4, abs: h.g });
      }
      for (const [t, w] of [
        [0.62, 9],
        [1.2, 9],
        [1.78, 7],
        [2.42, 9],
        [-0.62, 9],
        [-1.3, 8],
        [-1.88, 9],
        [-2.6, 8],
      ]) {
        const [x, z] = h.at(t, h.R + 0.8),
          H = r.range(1.5, 2.6);
        placeInto(big, ruinWall(r, w, H, c, { ivy: iv }), x, z, h.g + t);
        addCollider({ x, z, hw: w / 2, hd: 0.45, a: h.g + t, top: Y(x, z) + H * 0.6 });
      }
      put(rubble(r, 2.4, c), 2.05, 9.8);
      put(rubble(r, 2, c), 0.35, 7.2);
      put(rubble(r, 2.6, c), -2.75, 15.6);
      put(loot(r, 0.85), -2.8, 5.2, { r: 0.9, top: 0.5 });
      for (const [t, d] of [
        [0.12, 3],
        [-1.1, 6],
        [2.5, 11.5],
        [1.4, 9.5],
      ]) {
        const g = new Geo();
        g.cyl(0, -0.3, 0, 0.07, 2.5, W('#3a2c34'))
          .box(0.3, 2.1, 0, 0.7, 0.08, 0.08, W('#3a2c34'))
          .box(0.55, 1.55, 0, 0.36, 0.5, 0.36, { color: '#8a5aff', glow: 0.9, bevel: 0.05 })
          .cone(0.55, 2.05, 0, 0.32, 0.22, PL('#2a2430', { seg: 4 }));
        const [x, y, z] = put(g, t, d, { r: 0.25 });
        lights.push({ x, y: y + 2, z, c: '#9a6aff', r: 13 });
      }
      crates(1.6, 17);
      crates(-0.95, 9.5);
      crates(-1.75, 11.5);
      crates(0.95, 17.5);
    } else if (id === 'amber') {
      const c = '#a8653a';
      put(mound(r, 8.4, 8.5, c), Math.PI, 18, { r: 7.6, cam: 1, top: 9 });
      put(mound(r, 5.4, 4.6, '#b8743e'), 2.55, 21, { r: 4.6, cam: 1, top: 5 });
      put(mound(r, 5.8, 5.4, '#9a5a34'), -2.55, 21.5, { r: 5, cam: 1, top: 5 });
      for (const [t, d, R] of [
        [1.35, 18.5, 2.8],
        [-1.4, 18.8, 3],
        [0.85, 20.5, 2.2],
      ])
        put(mound(r, R, R * 0.75, '#c08a4a'), t, d, { r: R * 0.8, top: R * 0.7 });
      {
        const g = new Geo(),
          w = '#6a4428';
        g.box(0, -0.3, -0.6, 4.2, 4.6, 1.6, { color: '#0e0906', bevel: 0.3 });
        for (const s of [-1, 1])
          g.at(s * 2.1, -0.4, 0.25, 0, 0, s * 0.07)
            .box(0, 0, 0, 0.6, 4.9, 0.6, W(w))
            .reset();
        g.at(0, 4.35, 0.25, 0, 0, 0.04)
          .box(0, 0, 0, 5.8, 0.62, 0.7, W(shade(w, 1.15)))
          .reset();
        g.at(0, 5.05, 0.3, 0, 0, -0.06).box(0, 0, 0, 2.8, 0.85, 0.14, W('#b08850')).reset();
        for (let k = 0; k < 3; k++) g.box(-0.8 + k * 0.8, 5.25, 0.4, 0.4, 0.42, 0.04, { color: '#7a2a1c' });
        for (const s of [-1, 1]) g.box(s * 1.5, 3.4, 0.75, 0.3, 0.45, 0.3, { color: '#ffb04a', glow: 1 });
        put(g, Math.PI, 10.4, { abs: h.g });
        const [x, z] = h.at(Math.PI, 11.4);
        addCollider({ x, z, hw: 3.4, hd: 1.2, a: h.g, cam: 1, top: Y(x, z) + 6 });
        lights.push({ x: h.at(Math.PI, 9)[0], y: Y(x, z) + 3.4, z: h.at(Math.PI, 9)[1], c: '#ffb04a', r: 15 });
      }
      {
        const g = new Geo();
        for (const s of [-1, 1])
          g.tube(
            [
              [s * 0.55, 0.1, -9.4],
              [s * 0.55, 0.1, -3],
              [s * 0.55 + 1.2, 0.1, 2.5],
              [s * 0.5 + 4.5, 0.1, 6],
            ],
            0.06,
            PL('#6a5a50', { seg: 5 }),
          );
        for (let k = 0; k < 15; k++) {
          const t = k / 14,
            z = -9.3 + t * 15,
            x = t < 0.42 ? 0 : (t - 0.42) ** 1.6 * 11;
          g.at(x, 0.02, z, 0, t > 0.42 ? (0.45 * (t - 0.42)) / 0.58 + 0.15 : 0, 0)
            .box(0, -0.1, 0, 1.7, 0.14, 0.3, W('#5a3e28'))
            .reset();
        }
        put(g, 0, 0.001, { abs: h.g });
      }
      const cart = () => {
        const g = new Geo();
        g.loft(
          [
            { p: [0, 0.45, 0], rx: 0.6, rz: 0.85 },
            { p: [0, 1.3, 0], rx: 0.85, rz: 1.15 },
            { p: [0, 1.25, 0], rx: 0.72, rz: 1 },
            { p: [0, 0.8, 0], rx: 0.65, rz: 0.9 },
          ],
          { seg: 12, sq: 2.6, ...PL('#5a4e48') },
        );
        for (const x of [-1, 1])
          for (const z of [-0.5, 0.5])
            g.at(x * 0.62, 0.3, z, 0, 0, Math.PI / 2)
              .cyl(0, -0.07, 0, 0.28, 0.14, PL('#3a3432'))
              .reset();
        for (let k = 0; k < 9; k++)
          g.at(r.range(-0.4, 0.4), 1.05, r.range(-0.65, 0.65), r.range(-0.6, 0.6), r() * 6, r.range(-0.6, 0.6))
            .shard(0, 0, 0, 0.17, 0.5, { color: '#ffab2a', glow: 0.5 })
            .reset();
        return g;
      };
      put(cart(), Math.PI, 3.2, { r: 1, top: 1.4, abs: h.g });
      put(cart(), 0.72, 7.2, { r: 1, top: 1.4, abs: h.g + 0.6 });
      glow(Math.PI, 3.2, 1.6, '#ffab2a', 9);
      {
        const g = new Geo(),
          w = '#7a5030';
        for (const s of [-1, 1])
          g.tube(
            [
              [s * 1.4, -0.3, -1.2],
              [0, 6.6, 0],
            ],
            0.16,
            W(w),
          );
        g.tube(
          [
            [0, -0.3, 2.2],
            [0, 6.6, 0],
          ],
          0.16,
          W(w),
        );
        g.at(0, 6, 0, -1.05, 0, 0)
          .cyl(0, -1.5, 0, 0.14, 6.5, W(shade(w, 1.2)))
          .reset();
        g.cyl(0, 3.1, -4.2, 0.025, 5, W('#c8b088', { seg: 4 }));
        g.loft(
          [
            { p: [0, 2.4, -4.2], rx: 0.4 },
            { p: [0, 3.1, -4.2], rx: 0.55 },
            { p: [0, 3, -4.2], rx: 0.45 },
          ],
          { seg: 10, ...W('#6a4428') },
        );
        put(g, 1.95, 13.5, { r: 1.7, top: 7, turn: 2.4 });
      }
      const cl = ['#a8703a', '#8a4a2a', '#c09050'];
      for (const [t, d, R] of [
        [-0.95, 13.4, 2.6],
        [-0.52, 19, 2.3],
        [1.05, 14.2, 2.4],
      ])
        put(hides(r, R, cl), t, d, { r: R * 0.92, cam: 1, top: R * 1.5 });
      put(pot(r), -1.7, 7.5, { r: 1.4, top: 1.4 });
      flame(-1.7, 7.5, 0.4, 1);
      glow(-1.7, 7.5, 2.4, '#ffa04a', 14);
      put(perch(r, '#a8703a', 5.4), 0.3, 20, { r: 1.75, top: 9 });
      for (const s of [-1, 1]) put(totem(r, '#d08a34'), s * 0.17, 22, { r: 0.35, abs: h.g });
      put(loot(r, 0.85), 2.62, 7.8, { r: 0.9, top: 0.5 });
      crates(1.35, 7.5);
      crates(-1.15, 9);
      crates(-2.1, 13.5);
    } else if (id === 'moor') {
      const S = STYLE.moor,
        w = '#6a5236',
        lvl = -0.05,
        water = (g, x, z, ry, y = lvl) => {
          const a = Math.atan2(x, z),
            p = h.at(a, Math.hypot(x, z));
          placeInto(big, g, p[0], p[1], h.g + ry, 1, y);
          return p;
        };
      {
        const g = new Geo();
        for (let k = 0; k < 26; k++)
          g.at(0, 1.02, -14.5 - k * 0.66, 0, r.range(-0.03, 0.03), 0)
            .box(0, 0, 0, 3.1 + r() * 0.3, 0.12, 0.6, W(shade(w, r.range(0.95, 1.4))))
            .reset();
        for (let k = 0; k < 7; k++)
          for (const s of [-1, 1])
            g.cyl(s * 1.45, -4.5, -15.2 - k * 2.7, 0.17, 6.3 + (k % 2 ? 0.5 : 0), W(shade(w, 0.75), { seg: 7 }));
        for (const s of [-1, 1]) g.box(s * 1.35, 0.82, -23, 0.16, 0.2, 17.2, W(w));
        g.at(0, 0.55, -14.1, 0.42, 0, 0)
          .box(0, -0.05, 0, 3, 0.12, 1.9, W(shade(w, 1.2)))
          .reset();
        crate(g, -0.8, 1.14, -28, 0.9, 0.3);
        crate(g, 0.5, 1.14, -29.6, 0.8, 1);
        barrel(g, 0.9, -27);
        g.with(null);
        water(g, 0, 0.001, 0, 0);
        const p = h.at(Math.PI, 23);
        addCollider({ x: p[0], z: p[1], hw: 1.7, hd: 8.9, a: h.g, top: 2.2 });
      }
      {
        const p = water(
          boat(r, 12, '#4a3a2c', { deck: 1, mast: '#3a4a4a', cargo: 1 }),
          5.6,
          -25,
          Math.PI + 0.12,
          -0.75,
        );
        addCollider({ x: p[0], z: p[1], hw: 2.5, hd: 5.6, a: h.g + Math.PI + 0.12, cam: 0, top: 3 });
        water(boat(r, 5, '#5a6a4a', { cargo: 1 }), -4.2, -22, 0.3, -0.32);
      }
      for (const [t, d, c, turn] of [
        [2.62, 17.6, '#7a4a34', 0.4],
        [-2.5, 18.2, '#46606a', -0.5],
      ])
        put(boat(r, 5.6, c, {}), t, d, { hw: 1.2, hd: 2.6, abs: h.g + turn, top: 1.2 });
      {
        const g = house(S, r, 7.5, 5.5, 3, {});
        put(g, 1.18, 14, { hw: 4.6, hd: 3.6, cam: 1, top: 8 });
        glow(1.18, 9.5, 2.6, S.win, 13);
      }
      {
        const g = new Geo();
        for (const x of [-1, 1])
          for (const z of [-1, 1]) g.cyl(x * 2.6, -0.5, z * 1.9, 0.13, z > 0 ? 3.6 : 3, W(w, { seg: 7 }));
        g.sheet(
          10,
          6,
          (u, v) => [
            (u - 0.5) * 6,
            3.15 - v * 0.6 - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.45 + 0.1,
            (0.5 - v) * 4.6,
          ],
          { kind: K.cloth, col: (u, v) => shade('#5a6a52', 0.8 + 0.25 * (Math.floor(u * 5) % 2)) },
        );
        crate(g, -1.6, 0, -0.7, 1.1, 0.1);
        crate(g, -0.4, 0, -0.9, 1, 0.4);
        crate(g, -1, 1.1, -0.8, 0.8, 0.8);
        barrel(g, 1.3, -0.8);
        barrel(g, 2, -0.3, 0.9);
        barrel(g, 1.6, 0.5, 0.85);
        put(g, -1.15, 14, { hw: 2.8, hd: 1.5, top: 1.8 });
      }
      for (const [t, d] of [
        [1.85, 11.5],
        [-1.95, 12],
      ]) {
        const g = new Geo();
        for (const s of [-1, 0, 1]) g.cyl(s * 2.2, -0.4, 0, 0.1, 3, W(w, { seg: 6 }));
        g.box(0, 2.45, 0, 4.8, 0.1, 0.1, W(w));
        g.sheet(
          14,
          7,
          (u, v) => [(u - 0.5) * 4.6, 2.45 - v * (1.7 + 0.35 * Math.sin(u * 9)), 0.08 + Math.sin(v * 3 + u * 5) * 0.12],
          { kind: K.cloth, col: '#8a8a6a', hole: (i, j) => (i + j) % 2 === 0 },
        );
        put(g, t, d, { hw: 2.4, hd: 0.2, top: 2.4, turn: Math.PI / 2 });
      }
      put(pot(r), 0.15, 1.5, { r: 1.4, top: 1.4 });
      flame(0.15, 1.5, 0.4, 1.1);
      glow(0.15, 1.5, 2.4, '#ffb45a', 16);
      put(loot(r, 0.8), -2.95, 11.8, { r: 0.9, top: 0.5 });
      crates(0.75, 17.5);
      crates(-0.85, 17.2);
      crates(2.25, 9.5);
      for (const s of [-1, 1]) {
        const g = new Geo();
        g.cyl(0, -0.6, 0, 0.16, 4, W(w));
        g.at(0, 3.1, 0, 0, 0, s * 0.1)
          .box(0, 0, 0, 1.5, 0.6, 0.1, W('#8a7048'))
          .reset();
        g.ball(0, 3.6, 0, 0.24, 0.28, 0.24, ST('#e4dcc4', { seg: 9 }));
        put(g, s * 0.17, 19.5, { r: 0.25, abs: h.g });
      }
    } else if (id === 'cinder') {
      const c = '#54494c',
        H = 6.2,
        Rw = h.R - 0.8,
        gates = [
          [0, 0.2],
          [2.55, 0.085],
        ],
        tow = [0.235, -0.235, 1.02, -1.02, 1.8, -1.8, 2.32, -2.55, 2.78];
      const clear = t => gates.every(([g0, w]) => Math.abs(((t - g0 + Math.PI * 3) % TAU) - Math.PI) > w);
      const N = 44,
        L = (Rw * TAU) / N;
      for (let k = 0; k < N; k++) {
        const t = (k / N) * TAU;
        if (!clear(t > Math.PI ? t - TAU : t)) continue;
        const [x, z] = h.at(t, Rw);
        placeInto(big, curtain(L, H, c, r), x, z, h.g + t);
        addCollider({ x, z, hw: L / 2 + 0.1, hd: 0.85, a: h.g + t, cam: 1, top: Y(x, z) + H });
      }
      tow.forEach((t, k) =>
        put(roundTower(r, k < 2 ? 2.7 : 2.2, k < 2 ? 11.5 : k > 5 && k !== 7 ? 7.5 : 9.5, c, k < 6 || k === 7), t, Rw, {
          r: k < 2 ? 2.95 : 2.45,
          cam: 1,
          top: 11,
        }),
      );
      for (const t of [0.235, -0.235, 1.02, -1.02, 1.8, -1.8, -2.55])
        glow(t, Rw - 1, Math.abs(t) < 0.3 ? 11 : 9, '#ff8a3a', 20);
      {
        const g = new Geo();
        g.box(0, 6.2, 0, 8.6, 2.6, 2.2, BR(c, { bevel: 0.1 }));
        for (let k = 0; k < 6; k++) g.box(-3.6 + k * 1.44, 8.8, 0.8, 0.8, 0.95, 0.5, BR(shade(c, 1.1)));
        for (let k = 0; k < 11; k++) {
          const x = -3.5 + k * 0.7;
          g.box(x, 4.9, 0, 0.17, 1.6, 0.17, PL('#2e2a2c'));
          g.at(x, 4.9, 0, Math.PI, 0, 0)
            .cone(0, 0, 0, 0.13, 0.4, PL('#2e2a2c', { seg: 5 }))
            .reset();
        }
        g.box(0, 5.5, 0, 7.4, 0.16, 0.2, PL('#2e2a2c'));
        put(g, 0, Rw, { abs: h.g });
        for (const s of [-1, 1]) put(banner(r, '#241c22', 5.6, 1.6), s * 0.3, Rw + 2.4, { abs: h.g, r: 0.3 });
      }
      {
        const g = roundTower(r, 5.4, 15, shade(c, 0.95), 1);
        g.box(0, 0, 5.3, 3, 4.4, 0.9, W('#2a1e1c'));
        g.box(0, 0, 5.6, 2.3, 3.7, 0.5, W('#4a342c'));
        for (const y of [0.8, 2.6]) g.box(0, y, 5.88, 2.3, 0.2, 0.08, PL('#2e2a2c'));
        for (const s of [-1, 1]) {
          g.box(s * 2.6, 7, 4.7, 0.9, 1.7, 0.4, { color: '#ff8a3a', glow: 0.8 });
          g.box(s * 2.3, 0, 5.6, 0.7, 5, 0.9, BR(shade(c, 1.1)));
        }
        g.box(0, 4.6, 5.6, 5.6, 0.7, 1.1, ST(shade(c, 1.15)));
        g.sheet(6, 10, (u, v) => [(u - 0.5) * 2.4, 13.2 - v * 6, 5.75 + Math.sin(v * 4) * 0.12], {
          kind: K.cloth,
          col: (u, v) =>
            Math.hypot((u - 0.5) * 2.4, (v - 0.35) * 6) < 0.62 || (Math.abs(u - 0.5) < 0.06 && v > 0.35 && v < 0.72)
              ? rgb('#c8a24a')
              : shade('#241c22', 1.25 - 0.3 * v),
        });
        put(g, Math.PI, 18.6, { r: 6, cam: 1, top: 16 });
        glow(Math.PI, 11.5, 5, '#ff8a3a', 18);
      }
      for (const [t, d] of [
        [1.02, 19.5],
        [-1.0, 19.5],
      ])
        put(house(STYLE.cinder, r, 9.5, 5.6, 3.2, {}), t, d, { hw: 5.1, hd: 3.2, cam: 1, top: 9 }); // barracks
      {
        const g = new Geo();
        for (const x of [-1, 1]) for (const z of [-1, 1]) g.cyl(x * 2.6, -0.5, z * 2, 0.2, 4, W('#3a2c2c'));
        roof(g, 5.6, 4.4, 3.4, 1.8, {
          c: '#4a3a40',
          beam: '#3a2c2c',
          wall: '#3a2c2c',
          wk: K.wood,
          kind: K.shingle,
          ov: 0.5,
        });
        g.box(-0.9, 0, -0.9, 2.3, 1.2, 1.7, BR('#5a4e50'));
        g.box(-0.9, 1.1, -0.7, 1.6, 0.3, 1.1, { color: '#ff6a1a', glow: 1 });
        g.box(-0.9, 1.2, -1.6, 1.9, 4.6, 0.9, BR('#4a4044'));
        g.box(1.2, 0, 0.5, 0.5, 0.75, 0.5, W('#4a342c'));
        g.box(1.2, 0.75, 0.5, 0.5, 0.32, 1.1, PL('#4a4a50', { bevel: 0.1 }));
        put(g, -1.95, 18.5, { hw: 2.7, hd: 2, cam: 1, top: 6 });
        flame(-1.95, 18.5, 1.5, 0.9);
        glow(-1.95, 15.5, 2.2, '#ff7a2a', 15);
      }
      put(pot(r, 1.35), 0.001, 0.001, { r: 1.8, top: 1.4 });
      flame(0, 0.001, 0.5, 1.6);
      glow(0, 0.001, 2.6, '#ff9a4a', 20);
      for (const [t, d] of [
        [0.72, 15.5],
        [0.95, 13],
        [-0.72, 15],
      ])
        put(dummy(), t, d, { r: 0.4, top: 2.2 });
      put(rackOf(r), -0.98, 12.6, { hw: 1.2, hd: 0.4, top: 1.8 });
      put(rackOf(r), 1.35, 15, { hw: 1.2, hd: 0.4, top: 1.8 });
      for (const t of [0.6, -0.6, 2.5, -2.6]) {
        const [x, y, z] = put(brazier(), t, 9, { r: 0.6, top: 1.4 });
        lights.push({ x, y: y + 2, z, c: '#ff8a3a', r: 13 });
        fires.push([x, y + 1.4, z, 0.7]);
      }
      put(loot(r, 1.15), -2.9, 12.4, { r: 1.2, top: 0.5 });
      put(loot(r, 0.9), -2.62, 23.4, { r: 1, top: 0.5 });
      put(wagon(r, '#4a3034', { cover: 0 }), 1.62, 9.8, { hw: 1.3, hd: 2, top: 1.6, turn: 1.2 });
      crates(0.52, 24.5);
      crates(-0.5, 24.5);
      crates(1.42, 24.5);
      crates(-1.5, 11.5);
      crates(2.15, 23.5);
      put(rubble(r, 3, c, 20), 2.55, Rw + 3.4);
    } else {
      // the Heap
      const wood = '#5a4636',
        trash = new Geo();
      trash.add(mound(r, 6.4, 5.4, '#5a4c40'));
      const colr = ['#4a6f9a', '#5f8a3a', '#8a8580', '#a8462e', '#a8602e', '#6a4a9a'];
      for (let k = 0; k < 120; k++) {
        const a = r() * TAU,
          u = r(),
          y = 0.25 + u * 5,
          d = 6.2 * Math.sqrt(1 - u * 0.94) * r.range(0.98, 1.08),
          q = r();
        trash.at(Math.cos(a) * d, y, Math.sin(a) * d, r.range(-1, 1), r() * 6, r.range(-1, 1));
        if (q < 0.28) {
          trash
            .cyl(0, 0, 0, 0.55, 0.09, W(r.pick(colr), { seg: 14 }))
            .ball(0, 0.1, 0, 0.15, 0.1, 0.15, PL('#a8a49a', { seg: 7 }));
        } else if (q < 0.46)
          trash.loft(
            [
              { p: [0, -0.05, 0], rx: 0.7 },
              { p: [0, 0.05, 0], rx: 0.7 },
              { p: [0, 0.05, 0], rx: 0.54 },
              { p: [0, -0.05, 0], rx: 0.54 },
              { p: [0, -0.05, 0], rx: 0.7 },
            ],
            { seg: 14, ...W('#4a3220') },
          );
        else if (q < 0.66)
          trash
            .cyl(0, 0, 0, 0.05, r.range(1.6, 3), W(wood, { seg: 5 }))
            .cone(0, 2, 0, 0.1, 0.4, PL('#a8a8b0', { seg: 5 }));
        else if (q < 0.82)
          trash.box(0, 0, 0, r.range(0.8, 1.8), 0.1, r.range(0.4, 0.8), W(shade(wood, r.range(0.8, 1.4))));
        else if (q < 0.92) trash.box(0, 0, 0, 0.9, 1.5, 0.05, CL(r.pick(colr)));
        else trash.ball(0, 0, 0, 0.28, 0.3, 0.28, PL('#8a8a92', { seg: 9 }));
        trash.reset();
      }
      {
        const g = trash;
        g.box(0, 5.1, 0, 1.6, 0.5, 1.4, W('#6a4a2e'));
        g.box(0, 5.6, -0.6, 1.6, 2.1, 0.2, W('#7a5434'));
        for (let k = 0; k < 5; k++)
          g.at(-0.7 + k * 0.35, 7.6, -0.6, 0, 0, (k - 2) * -0.14)
            .cyl(0, 0, 0, 0.03, 0.9, PL('#c8ccd4', { seg: 5 }))
            .box(0, 0.9, 0, 0.2, 0.07, 0.04, PL('#c8ccd4'))
            .reset();
        put(g, Math.PI, 12, { r: 5.7, cam: 1, top: 6 });
      }
      for (let k = 0; k < 30; k++) {
        const t = 0.32 + (k / 29) * (TAU - 0.64);
        if (Math.abs(t - 1.55) < 0.14 || Math.abs(t - 4.5) < 0.14 || r() < 0.08) continue;
        const [x, z] = h.at(t, h.R + 1.2),
          g = new Geo(),
          q = k % 4;
        if (q === 0) {
          for (let j = 0; j < 5; j++)
            g.at(-1.6 + j * 0.8, -0.3, 0, r.range(-0.12, 0.12), 0, r.range(-0.12, 0.12))
              .box(0, 0, 0, 0.7, r.range(1.8, 2.8), 0.14, W(shade(wood, r.range(0.8, 1.5))))
              .reset();
          g.box(0, 1, 0.12, 3.8, 0.16, 0.1, W(wood));
        } else if (q === 1) {
          for (const s of [-1, 1])
            g.at(s * 0.95, 0.8, 0, Math.PI / 2, 0, s * 0.1)
              .loft(
                [
                  { p: [0, -0.08, 0], rx: 1.05 },
                  { p: [0, 0.08, 0], rx: 1.05 },
                  { p: [0, 0.08, 0], rx: 0.8 },
                  { p: [0, -0.08, 0], rx: 0.8 },
                  { p: [0, -0.08, 0], rx: 1.05 },
                ],
                { seg: 16, ...W('#4a3220') },
              )
              .reset();
          for (const s of [-1, 1])
            for (let j = 0; j < 4; j++)
              g.at(s * 0.95, 0.8, 0, 0, 0, (j * Math.PI) / 4)
                .box(0, -0.9, 0, 0.1, 1.8, 0.1, W('#5a3e28'))
                .reset();
        } else if (q === 2) {
          for (let j = 0; j < 4; j++) {
            const cc = r.pick(colr);
            g.at(-1.35 + j * 0.9, 0.1, 0.1, -0.14, 0, r.range(-0.08, 0.08))
              .box(0, 0, 0, 0.82, 1.6, 0.12, W(cc, { taper: 0.8 }))
              .box(0, 0.7, 0.07, 0.16, 0.3, 0.1, PL('#b8b0a0'))
              .reset();
          }
        } else for (let j = 0; j < 4; j++) stake(g, -1.5 + j, 0, r.range(1.8, 2.6), 0.5, r.range(-0.2, 0.2), wood);
        placeInto(big, g, x, z, h.g + t);
        addCollider({ x, z, hw: 1.95, hd: 0.35, a: h.g + t, top: Y(x, z) + 1.4 });
      }
      const cl = ['#6a5a48', '#5a5a62', '#7a5a4a', '#4a5a6a'];
      for (const [t, d, R] of [
        [1.05, 14.6, 2.5],
        [-1.1, 14.4, 2.6],
        [-0.62, 11.6, 0],
        [2.0, 16, 2.2],
      ])
        if (R) put(hides(r, R, cl), t, d, { r: R * 0.92, cam: 1, top: R * 1.5 });
      put(perch(r, '#5a4a6a', 5.2), 0.4, 16, { r: 1.75, top: 9 });
      put(wagon(r, '#6a5a48', { broken: 1, cover: 0 }), -1.7, 15.8, { hw: 1.3, hd: 2, top: 1.6, turn: 1 });
      put(pot(r), 0, 5.5, { r: 1.4, top: 1.4 });
      flame(0, 5.5, 0.4, 1);
      glow(0, 5.5, 2.4, '#ff9a4a', 16);
      put(loot(r, 1.1), 2.45, 6.3, { r: 1.1, top: 0.5 });
      put(loot(r, 0.7), -2.45, 6, { r: 0.8, top: 0.5 });
      colr.forEach((c, k) => put(banner(r, c, 5 + (k % 2), 1.3), Math.PI + (k - 2.5) * 0.27, 18.6, { r: 0.25 }));
      for (const s of [-1, 1]) put(totem(r, '#8a3a6a'), s * 0.2, 19, { r: 0.35, abs: h.g });
      crates(0.9, 9);
      crates(-0.95, 9.5);
    }
    placeMesh(scene, big, 0, 0, 0);
    tick(++n / 6);
    await new Promise(f => setTimeout(f, 0));
  }
}
