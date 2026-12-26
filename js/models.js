// Player peoples, townsfolk, bandits, skeletons, brutes: one rig, sculpted per people, dressed piece by piece.
import * as THREE from 'three';
import { Geo, K, LOD, mix, shade, rgb } from './geo.js';
import { paintMat } from './paint.js';
import { RACES, WEAPON_TIERS } from './data.js';
import { setLook } from './items.js';
import { RNG, clamp, lerp, smooth, TAU, hashStr, damp, noise } from './util.js';

export const B = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  armR: 5,
  foreR: 6,
  handR: 7,
  armL: 8,
  foreL: 9,
  handL: 10,
  thighR: 11,
  shinR: 12,
  footR: 13,
  thighL: 14,
  shinL: 15,
  footL: 16,
  cape1: 17,
  cape2: 18,
  cape3: 19,
  wR: 20,
  wR2: 21,
  wRs: 22,
  wRp: 23,
  wRq: 24,
  wL: 25,
  wL2: 26,
  wLs: 27,
  wLp: 28,
  wLq: 29,
};
const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 18, 2, 20, 20, 21, 21, 2, 25, 25, 26, 26];
// build proportions: s height, k limb bulk, w shoulder width, hd head size, leg leg length, hunch
const FORM = {
  hearthborn: { s: 1, k: 1, w: 1, hd: 1.08, leg: 1 },
  thornkin: { s: 1.17, k: 0.9, w: 0.98, hd: 0.98, leg: 1.09 },
  grundel: { s: 0.84, k: 1.27, w: 1.24, hd: 1.3, leg: 0.8 },
  skarrow: { s: 1.02, k: 0.84, w: 0.92, hd: 1.06, leg: 1.04, hunch: 0.06, wing: 1 },
  brannoc: { s: 1.16, k: 1.2, w: 1.2, hd: 1.1, leg: 0.93, hunch: 0.2, arm: 1.13 },
  veilborn: { s: 1.1, k: 0.86, w: 0.94, hd: 1, leg: 1.1 },
  imp: { s: 0.78, k: 1.02, w: 1.04, hd: 1.62, leg: 0.74, hunch: 0.5, arm: 1.16 },
  yeti: { s: 1.42, k: 1.75, w: 1.55, hd: 1.1, leg: 0.74, hunch: 0.42, arm: 1.2 },
  bones: { s: 1.02, k: 0.62, w: 1, hd: 1.05, leg: 1 },
  treant: { s: 1.5, k: 1.55, w: 1.35, hd: 1.2, leg: 0.8, hunch: 0.25, arm: 1.2 },
  golem: { s: 1.4, k: 1.9, w: 1.7, hd: 0.95, leg: 0.72, hunch: 0.28, arm: 1.22 },
};
const KIND = { cloth: K.cloth, leather: K.leather, mail: K.mail, plate: K.plate };

function joints(F, slim) {
  const w = F.w * (slim ? 0.88 : 1),
    L = F.leg,
    ay = F.arm || 1,
    dy = (L - 1) * 0.95,
    sh = 0.235 * w,
    y = v => v + dy;
  const J = [];
  const S = 1.5,
    E = S - 0.29 * ay,
    W = E - 0.27 * ay;
  J[0] = [0, y(0.97), 0];
  J[1] = [0, y(1.12), 0];
  J[2] = [0, y(1.32), 0];
  J[3] = [0, y(1.57), -0.01];
  J[4] = [0, y(1.66), 0.005];
  [
    [5, -1],
    [8, 1],
  ].forEach(([b, s]) => {
    J[b] = [s * sh, y(S), 0];
    J[b + 1] = [s * (sh + 0.055 * F.k), y(E), 0];
    J[b + 2] = [s * (sh + 0.07 * F.k), y(W), 0];
  });
  [
    [11, -1],
    [14, 1],
  ].forEach(([b, s]) => {
    const hx = 0.094 * lerp(1, F.k, 0.75) * (slim ? 1.03 : 1);
    J[b] = [s * hx, y(0.95), 0];
    J[b + 1] = [s * hx * 1.12, 0.52 * L, 0];
    J[b + 2] = [s * hx * 1.16, 0.1, -0.01];
  });
  J[17] = [0, y(1.54), -0.12 * F.k];
  J[18] = [0, y(1.22), -0.17 * F.k];
  J[19] = [0, y(0.86), -0.19 * F.k];
  if (F.wing)
    [
      [20, -1],
      [25, 1],
    ].forEach(([b, s]) => {
      J[b] = [s * 0.075, y(1.45), -0.13];
      J[b + 1] = [s * 0.48, y(1.56), -0.17];
      J[b + 2] = [s * 0.1, y(1.46), -0.135];
      J[b + 3] = [s * 0.49, y(1.555), -0.175];
      J[b + 4] = [s * 0.8, y(1.53), -0.185];
    });
  return { J, y, sh, w, S: y(S), E: y(E), W: y(W) };
}

export function buildBody(L) {
  const race = L.race,
    F = FORM[race],
    slim = L.body === 1,
    g = new Geo();
  g.skin = true;
  const R = joints(F, slim),
    J = R.J,
    y = R.y,
    k = F.k,
    w = R.w;
  const rnd = RNG(hashStr(race + (L.skin || 0)));
  const people = RACES[race],
    skin = L.skinC || (people ? people.skins[L.skin || 0] : '#999'),
    hairC = L.hairC || (people ? people.hair[L.hairCol || 0] : '#333'),
    eye = L.eyeC || (people ? people.eyes[L.eye || 0] : '#ffcc55');
  const sk = {
    hearthborn: K.skin,
    thornkin: K.bark,
    grundel: K.skin,
    skarrow: K.fur,
    brannoc: K.fur,
    veilborn: K.skin,
    imp: K.skin,
    yeti: K.fur,
    bones: K.stone,
    treant: K.bark,
    golem: K.stone,
  }[race];
  const gear = L.gear || {},
    G = {};
  for (const s in gear) if (gear[s]) G[s] = setLook(gear[s]);
  const bk = lerp(1, k, 0.82),
    undies = !G.legs && people;
  const T = [
    // torso: y, rx, rz, z, bones
    [0.84, 0.17 * bk, 0.13 * bk, 0, [[0, 1]]],
    [0.92, (slim ? 0.186 : 0.172) * bk, 0.134 * bk, 0, [[0, 1]]],
    [
      1.0,
      (slim ? 0.172 : 0.162) * bk,
      0.128 * bk,
      0,
      [
        [0, 0.85],
        [1, 0.15],
      ],
    ],
    [
      1.1,
      (slim ? 0.122 : 0.142) * bk,
      0.105 * bk,
      0.002,
      [
        [0, 0.35],
        [1, 0.65],
      ],
    ],
    [
      1.2,
      (slim ? 0.14 : 0.166) * lerp(bk, w, 0.4),
      0.12 * bk,
      0.004,
      [
        [1, 0.75],
        [2, 0.25],
      ],
    ],
    [
      1.32,
      0.19 * lerp(bk, w, 0.6),
      0.14 * bk,
      0.008,
      [
        [1, 0.25],
        [2, 0.75],
      ],
    ],
    [1.42, 0.222 * lerp(bk, w, 0.75), 0.146 * bk, 0.006, [[2, 1]]],
    [1.49, 0.226 * w, 0.124 * bk, -0.004, [[2, 1]]],
    [
      1.548,
      0.15 * lerp(1, w, 0.7),
      0.098 * bk,
      -0.012,
      [
        [2, 0.85],
        [3, 0.15],
      ],
    ],
    [
      1.6,
      0.07 * bk,
      0.068 * bk,
      -0.004,
      [
        [3, 0.8],
        [2, 0.2],
      ],
    ],
    [
      1.69,
      0.062 * bk,
      0.064 * bk,
      0.006,
      [
        [3, 0.5],
        [4, 0.5],
      ],
    ],
  ];
  const bust =
    slim && people
      ? t => 1 + 0.2 * Math.max(0, Math.sin(t)) ** 3 * (1 - 0.3 * Math.exp(-((Math.cos(t) / 0.2) ** 2)))
      : null;
  const pec = t => 1 + 0.06 * Math.max(0, Math.sin(t)) ** 2;
  // sculpting: soft bumps and hollows, returned as push and as painted shadow
  const gs = (x, a, r) => Math.exp(-(((x - a) / r) ** 2));
  const mus = people && race !== 'skarrow' ? (slim ? 0.45 : 1) : race === 'yeti' ? 0.6 : race === 'treant' ? 0.5 : 0.55;
  const dy = y(0);
  const body = (x, yy, z) => {
    const q = yy - dy,
      ax = Math.abs(x),
      fr = z > 0 ? 1 : 0,
      bw = lerp(bk, w, 0.6);
    let d = 0,
      sh = 0;
    if (fr && q < 1.56) {
      if (slim) {
        d += 0.034 * bk * gs(ax, 0.078 * w, 0.05) * gs(q, 1.385, 0.05);
        sh += 0.16 * gs(ax, 0, 0.022) * gs(q, 1.39, 0.05) + 0.16 * gs(q, 1.325, 0.016) * gs(ax, 0.078 * w, 0.055);
      } else {
        d += 0.02 * mus * gs(ax, 0.085 * bw, 0.06) * gs(q, 1.415, 0.05);
        sh +=
          0.3 * mus * gs(ax, 0, 0.014) * gs(q, 1.41, 0.06) + 0.34 * mus * gs(q, 1.35, 0.013) * gs(ax, 0.09 * bw, 0.06);
      }
      sh += 0.2 * mus * gs(ax, 0, 0.011) * smooth(1.02, 1.08, q) * smooth(1.34, 1.28, q);
      for (const l of [1.12, 1.18, 1.245]) {
        sh += 0.16 * mus * gs(q, l, 0.009) * gs(ax, 0.035, 0.035);
        d += 0.006 * mus * gs(q, l + 0.032, 0.02) * gs(ax, 0.036, 0.024);
      }
      sh += 0.18 * mus * gs(ax, 0.085 * bk, 0.016) * gs(q, 1.16, 0.1);
      sh += 0.22 * gs(q, 1.53, 0.012) * gs(ax, 0.08 * w, 0.06);
      sh += 0.22 * gs(ax, 0, 0.009) * gs(q, 1.1, 0.01);
    } else {
      sh += 0.26 * mus * gs(ax, 0, 0.014) * smooth(1.0, 1.1, q) * smooth(1.55, 1.45, q);
      d += 0.012 * mus * gs(ax, 0.09 * bw, 0.05) * gs(q, 1.42, 0.08);
      sh += 0.16 * mus * gs(ax, 0.15 * bw, 0.02) * gs(q, 1.36, 0.06);
    }
    return [d, sh];
  };
  const wBody = (x, yy, z) => {
    const [d] = body(x, yy, z),
      l = Math.hypot(x, z) || 1;
    return [x + (x / l) * d * 0.35, yy, z + (z > 0 ? d : -d)];
  };
  const torso = (y0, y1, off, o = {}) => {
    const rs = [];
    for (const q of T)
      if (q[0] >= y0 - 0.001 && q[0] <= y1 + 0.001)
        rs.push({
          p: [0, y(q[0]), q[3] + (o.z || 0)],
          rx: q[1] + off,
          rz: q[2] + off,
          b: q[4],
          f: q[0] > 1.28 && q[0] < 1.45 ? bust || pec : null,
          c: o.cf ? o.cf(q[0]) : null,
        });
    return g.loft(rs, { seg: 26, sub: 3, warp: wBody, sq: o.sq ?? 1.12, ...o });
  };
  const skinCol = (x, yy, z) => {
    const v = 0.86 + 0.2 * clamp(yy / 1.7);
    let c = shade(skin, v);
    if (yy - dy < 1.62) c = shade(c, 1 - body(x, yy, z)[1]);
    {
      const q = yy - dy;
      if (undies && q > 0.775 && q < 1.035 && Math.abs(x) < 0.1 + 0.115 * bk)
        return shade(
          '#6b5540',
          0.8 + 0.5 * noise(x * 40 + 40, yy * 40) - 0.35 * smooth(0.02, 0, Math.min(q - 0.775, 1.035 - q)),
        );
      if (people && slim && !G.chest && q > 1.27 && q < 1.47 && Math.abs(x) < 0.21 * w)
        return shade(
          '#6b5540',
          0.85 + 0.4 * noise(x * 40 + 40, yy * 40) - 0.3 * smooth(0.02, 0, Math.min(q - 1.27, 1.47 - q)),
        );
    }
    if (race === 'skarrow') {
      const fr = smooth(0.0, 0.09, z) * smooth(0.95, 1.1, yy - dy);
      c = mix(shade(skin, 1.1), hairC, 0.5 * smooth(1.1, 1.5, yy - dy) * (1 - fr));
      c = mix(c, mix(skin, '#efe6d4', 0.62), fr * 0.75);
      if (yy < J[12][1] - 0.03) c = mix('#d8983a', '#8a5a24', smooth(0.35, 0.1, yy));
    }
    if (race === 'brannoc') {
      const q = yy - dy,
        n = noise(x * 6 + 20, yy * 3 + 9);
      c = shade(mix(c, hairC, 0.35 * n + 0.25 * smooth(1.2, 1.5, q)), 0.82 + 0.3 * n);
    }
    return c;
  };
  // --- limbs
  const limbR = { a: [0.08, 0.09, 0.075, 0.0585, 0.064, 0.0375], l: [0.09, 0.096, 0.08, 0.058, 0.078, 0.055, 0.042] };
  const arm = (s, off = 0, from = 0, to = 6, o = {}) => {
    const b = s < 0 ? 5 : 8,
      A = J[b],
      E = J[b + 1],
      W = J[b + 2],
      r = limbR.a.map(
        (v, i) => v * lerp(1, k, i > 2 ? 0.95 : 0.8) * (slim ? 0.86 : 1) * (F.arm && i > 2 ? 1.25 : 1) + off,
      );
    const P = [
        [A[0] - s * 0.012, A[1] + 0.015],
        [lerp(A[0], E[0], 0.22) + s * 0.006, lerp(A[1], E[1], 0.2)],
        [lerp(A[0], E[0], 0.58), lerp(A[1], E[1], 0.56)],
        [E[0], E[1]],
        [lerp(E[0], W[0], 0.3), lerp(E[1], W[1], 0.28)],
        [W[0], W[1] + 0.01],
      ],
      Bn = [
        [
          [2, 0.45],
          [b, 0.55],
        ],
        [
          [2, 0.12],
          [b, 0.88],
        ],
        [[b, 1]],
        [
          [b, 0.5],
          [b + 1, 0.5],
        ],
        [[b + 1, 1]],
        [
          [b + 1, 0.75],
          [b + 2, 0.25],
        ],
      ];
    const rs = [];
    if (from === 0) {
      rs.push(
        {
          p: [A[0] - s * 0.05 * w, A[1] + 0.052 + off * 0.6, 0],
          rx: r[0] * 0.4,
          b: [
            [2, 0.8],
            [b, 0.2],
          ],
        },
        {
          p: [A[0] - s * 0.025 * w, A[1] + 0.042 + off * 0.5, 0],
          rx: r[0] * 0.82,
          b: [
            [2, 0.65],
            [b, 0.35],
          ],
        },
      );
    }
    for (let i = from; i < Math.min(6, to); i++)
      rs.push({
        p: [P[i][0], P[i][1], 0],
        rx: r[i] * (o.flare && i === (o.fi ?? to - 1) ? o.flare : 1),
        rz: r[i] * 1.06 * (o.flare && i === (o.fi ?? to - 1) ? o.flare : 1),
        b: Bn[i],
      });
    return g.loft(rs, { seg: 14, sub: 3, ...o });
  };
  // hips to ankle in one skin: each leg grows out of its half of the pelvis
  const hipAt = q => {
    for (let i = 0; i < T.length - 1; i++)
      if (q <= T[i + 1][0]) {
        const t = clamp((q - T[i][0]) / (T[i + 1][0] - T[i][0])),
          e = t * t * (3 - 2 * t);
        return [lerp(T[i][1], T[i + 1][1], e), lerp(T[i][2], T[i + 1][2], e)];
      }
    return [0.15, 0.12];
  };
  const fullLeg = (s, off, o) => {
    const b = s < 0 ? 11 : 14,
      A = J[b],
      N = J[b + 1],
      F2 = J[b + 2],
      r = limbR.l.map((v, i) => v * lerp(1, k, 0.85) * (slim && i < 3 ? 1.04 : slim ? 0.9 : 1)),
      ys = [
        A[1] - 0.04,
        lerp(A[1], N[1], 0.33),
        lerp(A[1], N[1], 0.68),
        N[1],
        lerp(N[1], F2[1], 0.3),
        lerp(N[1], F2[1], 0.66),
        F2[1] - 0.03,
      ],
      xs = [A[0], A[0], lerp(A[0], N[0], 0.7), N[0], N[0], lerp(N[0], F2[0], 0.7), F2[0]],
      zz = [0, 0.006, 0.008, 0.006, -0.014, -0.012, -0.01];
    const cat = (a, i, t) => {
      const p0 = a[Math.max(0, i - 1)],
        p1 = a[i],
        p2 = a[i + 1],
        p3 = a[Math.min(6, i + 2)];
      return (
        0.5 *
        (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
      );
    };
    const at = yy => {
      let i = 0;
      while (i < 5 && yy < ys[i + 1]) i++;
      const t = clamp((ys[i] - yy) / (ys[i] - ys[i + 1]));
      return [cat(xs, i, t), cat(r, i, t), cat(zz, i, t)];
    };
    const top = y(o.top ?? 1.0),
      cro = y(0.8),
      lv = [];
    for (let i = 0; i <= 11; i++) lv.push(lerp(top, cro, i / 11));
    for (let i = 1; i <= 17; i++) lv.push(lerp(cro, ys[6], i / 17));
    const use = LOD.q < 1 ? lv.filter((_, i) => i % 2 === 0 || i === 28) : lv;
    const rs = use.map(yy => {
      const q = yy - dy,
        [lx, lr, lz] = at(yy),
        [hw, hd] = hipAt(Math.max(q, 0.9)),
        h = smooth(0.815, 0.955, q),
        R = lr + off,
        glu = gs(q, 0.895, 0.05) * 0.14 * (slim ? 1.25 : 1);
      const toe = yy < N[1] ? 1 : 0;
      let bn;
      if (q > 0.86) {
        const w0 = smooth(0.86, 0.99, q);
        bn = [
          [0, 0.35 + 0.65 * w0],
          [b, 0.65 * (1 - w0)],
        ];
      } else if (yy > N[1] + 0.07) {
        const w0 = 0.35 * smooth(0.76, 0.86, q);
        bn = [
          [b, 1 - w0],
          [0, w0],
        ];
      } else if (yy > N[1] - 0.07) {
        const w0 = (N[1] + 0.07 - yy) / 0.14;
        bn = [
          [b, 1 - w0],
          [b + 1, w0],
        ];
      } else {
        const w0 = 0.4 * smooth(F2[1] + 0.06, F2[1] - 0.03, yy);
        bn = [
          [b + 1, 1 - w0],
          [b + 2, w0],
        ];
      }
      const calf = gs(yy, lerp(N[1], F2[1], 0.3), 0.09) * 0.2,
        thigh = gs(yy, lerp(A[1], N[1], 0.4), 0.13) * 0.1,
        knee = gs(yy, N[1], 0.035) * 0.12;
      return {
        p: [lx, yy, lz],
        rx: 1,
        rz: 1,
        b: bn,
        at: (c, z) => {
          const cx = c * s,
            X0 = lx + R * c * (toe ? 1 - calf * 0.1 : 1),
            Z0 = lz + R * 1.06 * z * (z < 0 ? 1 + calf : 1 + thigh + knee),
            X1 = s * Math.max(0, cx) * (hw + off) - s * 0.002,
            Z1 = z * (hd + off);
          return [
            lerp(X0, X1, h),
            yy,
            lerp(Z0, Z1, h) * (z < 0 ? 1 + glu * Math.min(1, Math.abs(lerp(X0, X1, h)) / 0.05) : 1),
          ];
        },
      };
    });
    return g.loft(rs, { seg: 20, sq: 1.08, ...o });
  };
  const leg = (s, off = 0, from = 0, to = 7, o = {}) => {
    if (from === 0) return fullLeg(s, off, o);
    const b = s < 0 ? 11 : 14,
      A = J[b],
      N = J[b + 1],
      F2 = J[b + 2],
      r = limbR.l.map((v, i) => v * lerp(1, k, 0.85) * (slim && i < 3 ? 1.02 : slim ? 0.9 : 1) + off);
    const P = [
        [A[0], A[1] - 0.02],
        [A[0], lerp(A[1], N[1], 0.33)],
        [lerp(A[0], N[0], 0.7), lerp(A[1], N[1], 0.68)],
        [N[0], N[1]],
        [N[0], lerp(N[1], F2[1], 0.3)],
        [lerp(N[0], F2[0], 0.7), lerp(N[1], F2[1], 0.66)],
        [F2[0], F2[1] - 0.03],
      ],
      Bn = [
        [
          [0, 0.4],
          [b, 0.6],
        ],
        [[b, 1]],
        [[b, 1]],
        [
          [b, 0.5],
          [b + 1, 0.5],
        ],
        [[b + 1, 1]],
        [[b + 1, 1]],
        [
          [b + 1, 0.7],
          [b + 2, 0.3],
        ],
      ],
      zz = [0, 0.004, 0.006, 0.006, -0.014, -0.012, -0.01];
    const rs = [];
    for (let i = from; i < Math.min(7, to); i++)
      rs.push({
        p: [P[i][0], P[i][1], zz[i]],
        rx: r[i] * (o.flare && i === from ? o.flare : 1),
        rz: r[i] * 1.05 * (o.flare && i === from ? o.flare : 1),
        b: Bn[i],
      });
    return g.loft(rs, { seg: 14, sub: 3, ...o });
  };
  const foot = (s, off, o) => {
    const b = s < 0 ? 13 : 16,
      x = J[b][0],
      f = lerp(1, k, 0.7),
      len = o.len || 1;
    const r = [
      [-0.075, 0.036, 0.045, 0.052],
      [-0.03, 0.05, 0.07, 0.07],
      [0.04, 0.054, 0.058, 0.058],
      [0.11, 0.062, 0.042, 0.045],
      [0.17 * len, 0.054, 0.03, 0.034],
      [0.205 * len, 0.02, 0.012, 0.024],
    ];
    g.loft(
      r.map(q => ({
        p: [x * (1 + 0.06 * (q[0] + 0.07)), q[3] * f + off * 0.3, q[0] * f - 0.01],
        rx: q[1] * f + off,
        rz: q[2] * f + off,
        u: [1, 0, 0],
        v: [0, 1, 0],
        b: [[b, 1]],
      })),
      { seg: 14, sub: 3, sq: 1.25, ...o },
    );
  };
  const hand = (s, off, o) => {
    const b = s < 0 ? 7 : 10,
      [x, yy] = J[b],
      f = lerp(1, k, 0.72) * 1.06 * (F.arm ? 1.3 : 1),
      bb = [[b, 1]],
      fo = [
        [b - 1, 0.6],
        [b, 0.4],
      ],
      wr = 0.0375 * lerp(1, k, 0.95) * (slim ? 0.86 : 1);
    g.loft(
      [
        {
          p: [x, yy + 0.045, 0],
          rx: wr * 0.98 + off,
          rz: wr * 1.04 + off,
          b: [
            [b - 1, 0.8],
            [b, 0.2],
          ],
        },
        { p: [x, yy + 0.01, 0], rx: wr * 0.92 + off, rz: wr * 1.08 + off, b: fo },
        { p: [x + s * 0.002, yy - 0.025 * f, 0.002], rx: 0.0325 * f + off, rz: 0.043 * f + off },
        { p: [x + s * 0.004, yy - 0.062 * f, 0.004], rx: 0.031 * f + off, rz: 0.05 * f + off },
        { p: [x + s * 0.003, yy - 0.096 * f, 0.004], rx: 0.0245 * f + off, rz: 0.05 * f + off },
        { p: [x, yy - 0.112 * f, 0.004], rx: 0.014 * f + off, rz: 0.04 * f + off },
      ],
      { seg: 14, sub: 3, sq: 1.12, b: bb, ...o, open0: 1 },
    );
    for (let i = 0; i < 4; i++) {
      const z = (0.0415 - i * 0.0258) * f,
        r = (0.0142 - (i === 3 ? 0.0022 : i === 0 ? 0.0008 : 0)) * f + off * 0.8,
        l = [0.95, 1.06, 1, 0.84][i];
      g.tube(
        [
          [x + s * 0.003, yy - 0.085 * f, z],
          [x + s * 0.002, yy - (0.095 + 0.03 * l) * f, z],
          [x - s * 0.012 * f, yy - (0.098 + 0.058 * l) * f, z],
          [x - s * 0.038 * f, yy - (0.098 + 0.06 * l) * f, z],
          [x - s * 0.054 * f, yy - (0.098 + 0.038 * l) * f, z],
        ],
        [r * 1.02, r * 1.04, r, r * 0.92, r * 0.7],
        { seg: 9, sub: 2, b: bb, ...o },
      );
    }
    g.tube(
      [
        [x - s * 0.004, yy - 0.02 * f, 0.03 * f],
        [x - s * 0.014 * f, yy - 0.05 * f, 0.05 * f],
        [x - s * 0.034 * f, yy - 0.082 * f, 0.058 * f],
        [x - s * 0.05 * f, yy - 0.11 * f, 0.05 * f],
      ],
      [0.017 * f + off, 0.0165 * f + off, 0.014 * f + off, 0.0095 * f + off],
      { seg: 9, sub: 2, b: bb, ...o },
    );
  };
  let deep = 1; // closed helms are built further forward for broad faces
  const ft0 = L.feat || 0;
  const S = {
    kind: race === 'skarrow' ? (x, yy) => (yy < J[12][1] - 0.03 ? K.scale : K.fur) : sk,
    color: skinCol,
    fl:
      race === 'brannoc'
        ? (x, yy) => {
            const q = yy - dy;
            return (
              clamp(Math.min((yy - 0.08) / 0.1, 1.2)) *
              (Math.abs(x) > 0.2 && yy < J[7][1] ? 0.15 : 1) *
              (undies && q > 0.775 && q < 1.035 && Math.abs(x) < 0.22 ? 0.1 : 1)
            );
          }
        : 1,
  };
  if (race === 'bones')
    return (bonesBody(g, L, { J, y, T, torso, arm, leg, foot, hand, G, F, k, w, eye }), done(g, J, F, G));
  if (race === 'golem') return (golemBody(g, L, { J, y, k, w, skin, eye }), done(g, J, F, G));
  const t0 = g.count();
  torso(1.0, 1.69, G.chest ? -0.006 : 0, { ...S, open0: 1 });
  const t1 = g.count();
  for (const s of [-1, 1]) {
    const a0 = g.count();
    arm(s, 0, 0, 6, S);
    if (!G.chest) g.weld(a0, g.count(), t0, t1, 0.06);
    const l0 = g.count();
    leg(s, G.legs ? -0.006 : 0, 0, 7, { ...S, open0: 1 });
    if (!G.legs) g.weld(l0, l0 + 63, t0, t0 + 80, 0.03);
    if (!G.hands) {
      const h0 = g.count();
      hand(s, 0, S);
      g.weld(h0, h0 + 60, a0, h0, 0.03);
    }
    if (!G.feet && race === 'skarrow') {
      const b = s < 0 ? 13 : 16,
        x = J[b][0],
        T2 = { kind: K.scale, color: '#c8882e', b: [[b, 1]], seg: 8, sub: 2 };
      for (const [a, l] of [
        [-0.42, 0.17],
        [0, 0.2],
        [0.42, 0.17],
        [Math.PI, 0.1],
      ]) {
        const d = [Math.sin(a), Math.cos(a)],
          P2 = t => [x + d[0] * l * t, t < 0.1 ? 0.085 : lerp(0.05, 0.018, t), d[1] * l * t];
        g.tube([P2(0), P2(0.45), P2(0.85), P2(1)], [0.034, 0.027, 0.021, 0.012], T2);
        const e = P2(1);
        g.tube(
          [e, [e[0] + d[0] * 0.03, 0.026, e[2] + d[1] * 0.03], [e[0] + d[0] * 0.058, 0.0, e[2] + d[1] * 0.055]],
          [0.013, 0.009, 0.001],
          { color: '#1c1614', spec: 0.6, b: [[b, 1]], seg: 6 },
        );
      }
    } else if (!G.feet)
      foot(s, 0, { ...S, len: race === 'brannoc' ? 1.18 : race === 'imp' ? 1.4 : 1, color: skinCol, kind: sk });
  }
  if (race === 'yeti' || race === 'treant') {
    const n = race === 'yeti' ? 34 : 22;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU,
        yy = rnd.range(1.0, 1.52),
        rr = lerp(0.2, 0.3, (yy - 1) / 0.5) * k * 0.72,
        c = race === 'yeti' ? mix(skin, L.c2C || '#8899aa', rnd() * 0.6) : mix('#5a7a34', '#c98a34', rnd());
      g.tube(
        [
          [Math.cos(a) * rr * 1.1, y(yy), Math.sin(a) * rr * 0.72],
          [Math.cos(a) * rr * 1.42, y(yy) - 0.05, Math.sin(a) * rr],
          [Math.cos(a) * rr * 1.45, y(yy) - 0.2, Math.sin(a) * rr * 1.05],
        ],
        [0.045, 0.04, 0.004],
        { seg: 5, kind: race === 'yeti' ? K.fur : K.leaf, color: c, b: yy > 1.3 ? [[2, 1]] : [[1, 1]] },
      );
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const b = s < 0 ? 6 : 9,
          p = J[b],
          a = rnd() * TAU,
          yy = p[1] - rnd() * 0.16;
        g.tube(
          [
            [p[0] + Math.cos(a) * 0.09, yy, Math.sin(a) * 0.09],
            [p[0] + Math.cos(a) * 0.15, yy - 0.12, Math.sin(a) * 0.15],
          ],
          [0.045, 0.004],
          { seg: 5, kind: race === 'yeti' ? K.fur : K.leaf, color: race === 'yeti' ? skin : '#6a8a3a', b: [[b, 1]] },
        );
      }
  }
  // --- head
  const H = F.hd,
    hb = [[4, 1]],
    hy = y(1.655),
    gx = race === 'imp' ? 1.2 : 1,
    gy = race === 'imp' ? 0.8 : 1,
    P = (x, yy, z) => [x * H * gx, hy + (yy - 1.655) * H * gy, z * H * deep + (F.hunch || 0) * 0.05],
    hs = [];
  const jaw =
    {
      hearthborn: 1,
      thornkin: 0.92,
      grundel: 1.22,
      skarrow: 0.82,
      brannoc: 1.12,
      veilborn: 0.86,
      imp: 1.16,
      yeti: 1.2,
      treant: 1.1,
    }[race] * (slim ? 0.9 : 1);
  for (const q of [
    [1.652, 0.036, 0.044, 0.036],
    [1.668, 0.05, 0.06, 0.03],
    [1.7, 0.066, 0.082, 0.018],
    [1.745, 0.078, 0.095, 0.008],
    [1.79, 0.083, 0.1, 0.003],
    [1.835, 0.087, 0.104, -0.001],
    [1.88, 0.086, 0.103, -0.006],
    [1.925, 0.074, 0.088, -0.01],
    [1.955, 0.05, 0.06, -0.012],
    [1.97, 0.012, 0.015, -0.012],
  ]) {
    const jj = q[0] < 1.76 ? jaw : 1;
    hs.push({
      p: P(0, q[0], q[3]),
      rx: q[1] * H * jj * gx,
      rz: q[2] * H,
      f: t => {
        const f = Math.sin(t);
        let m = 1;
        if (q[0] > 1.77 && q[0] < 1.81 && f > 0.5 && Math.abs(Math.cos(t)) > 0.22) m -= 0.05;
        if (q[0] < 1.76 && q[0] > 1.69 && Math.abs(Math.cos(t)) > 0.85) m -= 0.03;
        return m;
      },
    });
  }
  if (race === 'skarrow') {
    hs.length = 0;
    for (const q of [
      [1.64, 0.042, 0.05, -0.012],
      [1.68, 0.05, 0.058, -0.006],
      [1.715, 0.06, 0.074, 0.006],
      [1.75, 0.071, 0.09, 0.012],
      [1.79, 0.079, 0.102, 0.01],
      [1.835, 0.08, 0.106, 0.002],
      [1.88, 0.073, 0.099, -0.008],
      [1.92, 0.056, 0.077, -0.016],
      [1.945, 0.032, 0.044, -0.02],
      [1.955, 0.008, 0.01, -0.02],
    ])
      hs.push({ p: P(0, q[0], q[3]), rx: q[1] * H, rz: q[2] * H });
  }
  const HL = (x, yy, z) => [x / H / gx, 1.655 + (yy - hy) / H / gy, (z - (F.hunch || 0) * 0.05) / H];
  const face = (x, yy, z) => {
    const [a, q, c] = HL(x, yy, z),
      ax = Math.abs(a);
    let dz = 0,
      dx = 0,
      sh = 0,
      red = 0;
    if (race === 'skarrow') {
      sh += 0.5 * gs(ax, 0.068, 0.02) * gs(q, 1.812, 0.02) * (c > 0 ? 1 : 0);
      dx -= 0.006 * gs(ax, 0.07, 0.02) * gs(q, 1.805, 0.02) * (c > 0.02 ? 1 : 0);
      return [dx, dz, sh, 0];
    }
    if (race === 'brannoc' && c > 0.02) {
      dz +=
        0.024 * gs(q, 1.838, 0.014) * gs(ax, 0.0, 0.062) -
        0.018 * gs(ax, 0.036, 0.022) * gs(q, 1.802, 0.015) +
        0.03 * gs(q, 1.725, 0.032) * gs(ax, 0, 0.045) +
        0.012 * gs(q, 1.672, 0.016) * gs(ax, 0, 0.03);
      dx += 0.008 * gs(ax, 0.066, 0.02) * gs(q, 1.775, 0.022) + 0.006 * gs(ax, 0.06, 0.02) * gs(q, 1.69, 0.025);
      sh +=
        0.5 * gs(ax, 0.037, 0.024) * gs(q, 1.813, 0.013) +
        0.3 * gs(q, 1.705, 0.006) * gs(ax, 0, 0.034) +
        0.2 * gs(ax, 0.045, 0.01) * gs(q, 1.74, 0.025);
      return [dx, dz, sh, 0];
    }
    if (c > 0.02) {
      const bird = race === 'skarrow',
        m = race === 'grundel' ? 1.5 : 1;
      dz -= 0.0125 * gs(ax, 0.036, 0.02) * gs(q, 1.803, 0.015);
      dz += 0.006 * m * gs(q, 1.832, 0.011) * gs(ax, 0.03, 0.035);
      dx += 0.0065 * m * gs(ax, 0.062, 0.022) * gs(q, 1.768, 0.02);
      if (!bird) {
        dz += 0.007 * gs(ax, 0, 0.026) * gs(q, 1.72, 0.018) + 0.008 * m * gs(ax, 0, 0.022) * gs(q, 1.672, 0.014);
        dz -= 0.005 * gs(q, 1.698, 0.008) * gs(ax, 0, 0.025);
        dx -= 0.004 * gs(ax, 0.06, 0.02) * gs(q, 1.728, 0.014);
      }
      sh +=
        0.42 * gs(ax, 0.037, 0.023) * gs(q, 1.812, 0.014) +
        0.2 * gs(ax, 0.037, 0.026) * gs(q, 1.79, 0.009) +
        0.16 * gs(ax, 0.052, 0.014) * gs(q, 1.735, 0.02) +
        0.26 * gs(q, 1.703, 0.006) * gs(ax, 0, 0.022) +
        0.14 * gs(ax, 0.02, 0.008) * gs(q, 1.76, 0.022);
      red += 0.5 * gs(ax, 0.05, 0.018) * gs(q, 1.757, 0.015) + 0.3 * gs(ax, 0, 0.014) * gs(q, 1.757, 0.012);
    }
    sh += 0.2 * smooth(1.67, 1.645, q);
    return [dx, dz, sh, red];
  };
  const faceSkin = (a, q, c) => {
    const ax = Math.abs(a);
    return (
      smooth(0.0, 0.02, c - 0.028 - ax * 0.25) *
      smooth(0.076, 0.064, ax + Math.max(0, 1.75 - q) * 0.35) *
      smooth(1.868, 1.856, q - ax * 0.15) *
      smooth(1.668, 1.682, q)
    );
  };
  g.loft(hs, {
    seg: 40,
    sub: 4,
    sq: race === 'grundel' ? 1.22 : 1.12,
    b: hb,
    kind:
      race === 'brannoc'
        ? (x, yy, z) => {
            const [a, q, c] = HL(x, yy, z);
            return faceSkin(a, q, c) > 0.5 ? K.skin : K.fur;
          }
        : sk,
    warp: (x, yy, z) => {
      const [dx, dz] = face(x, yy, z);
      return [x + Math.sign(x) * dx * H, yy, z + dz * H];
    },
    color: (x, yy, z) => {
      const [, , sh, red] = face(x, yy, z);
      let c = shade(skinCol(x, yy, z), 1.06 - sh);
      if (race === 'brannoc') {
        const [a, q, cc] = HL(x, yy, z),
          f = faceSkin(a, q, cc);
        c = mix(c, shade(mix('#6b5142', skin, 0.3), (0.95 + 0.25 * smooth(1.7, 1.85, q)) * (1 - sh)), f);
      }
      if (race === 'skarrow') {
        const [a, q, cc] = HL(x, yy, z);
        c = mix(hairC, mix(skin, '#efe6d4', 0.55), smooth(1.79, 1.72, q) * smooth(-0.02, 0.05, cc));
        c = mix(
          c,
          '#16141a',
          0.85 * smooth(0.032, 0.018, Math.hypot(Math.abs(a) - 0.07, (q - 1.812) * 1.2)) * (cc > 0 ? 1 : 0),
        );
        c = shade(c, 1 - sh * 0.5);
      }
      if (['hearthborn', 'grundel', 'veilborn', 'imp'].includes(race))
        c = mix(c, race !== 'veilborn' && race !== 'imp' ? '#c8503a' : '#a8509a', red * 0.3);
      if (race === 'hearthborn' && !slim && !L.feat)
        c = mix(c, '#4a4048', 0.2 * smooth(1.752, 1.725, HL(x, yy, z)[1]) * smooth(0.0, 0.04, HL(x, yy, z)[2]));
      return c;
    },
  });
  const eyeY = race === 'grundel' ? 1.795 : 1.802,
    glowE = ['thornkin', 'veilborn', 'yeti', 'treant', 'imp'].includes(race) ? 0.42 : 0,
    ex = race === 'skarrow' ? 0.061 : 0.034;
  const ball = (x, yy, z, rx, ry, rz, o) => {
      const p = P(x, yy, z);
      g.ball(p[0], p[1], p[2], rx * H, ry * H, rz * H, { b: hb, seg: 8, rows: 6, ...o });
    },
    tube = (pts, r, o) =>
      g.tube(
        pts.map(p => P(...p)),
        (Array.isArray(r) ? r : pts.map(() => r)).map(v => (Array.isArray(v) ? v.map(q => q * H) : v * H)),
        { b: hb, seg: 6, ...o },
      );
  if (race === 'skarrow')
    for (const s of [-1, 1]) {
      ball(s * 0.0665, 1.812, 0.062, 0.0165, 0.0175, 0.0165, { color: eye, spec: 1, glow: 0.12, seg: 16, rows: 10 });
      ball(s * 0.075, 1.812, 0.0715, 0.0095, 0.0108, 0.0085, { color: '#050406', spec: 1, seg: 12 });
      ball(s * 0.079, 1.818, 0.0775, 0.0026, 0.0026, 0.002, { color: '#ffffff', glow: 1, seg: 6 });
      tube(
        [
          [s * 0.03, 1.832, 0.098],
          [s * 0.06, 1.838, 0.086],
          [s * 0.088, 1.831, 0.05],
          [s * 0.092, 1.815, 0.016],
        ],
        [
          [0.006, 0.004],
          [0.0115, 0.008],
          [0.012, 0.008],
          [0.003, 0.003],
        ],
        { kind: K.fur, color: shade(hairC, 0.55), sub: 3, seg: 9 },
      );
    }
  else
    for (const s of [-1, 1]) {
      const ez = race === 'brannoc' ? 0.0835 : 0.0845,
        er = race === 'brannoc' ? 0.86 : race === 'grundel' ? 1.12 : slim ? 1.14 : 1;
      ball(s * ex, eyeY, ez, 0.0212 * er, 0.0128 * er, 0.0145, {
        color: glowE ? shade(eye, 0.85) : '#f2ede4',
        glow: glowE,
        spec: 0.7,
        seg: 14,
        rows: 9,
      });
      if (!glowE) {
        ball(s * ex * 0.97, eyeY + 0.0005, ez + 0.0095, 0.0112 * er, 0.0118 * er, 0.0062, {
          color: shade(eye, 0.8),
          spec: 0.9,
          glow: 0.1,
          seg: 12,
        });
        ball(s * ex * 0.97, eyeY - 0.003, ez + 0.0118, 0.0075 * er, 0.006 * er, 0.0046, {
          color: mix(eye, '#ffffff', 0.35),
          glow: 0.15,
          seg: 9,
        });
        ball(s * ex * 0.97, eyeY, ez + 0.0142, 0.0052, 0.0062, 0.0028, { color: '#08070a', spec: 1, seg: 9 });
        ball(s * ex * 0.97 + 0.004, eyeY + 0.0045, ez + 0.0165, 0.0021, 0.0021, 0.0013, {
          color: '#ffffff',
          glow: 1,
          seg: 6,
        });
      }
      tube(
        [
          [s * (ex - 0.021), eyeY - 0.006, ez + 0.009],
          [s * ex, eyeY - 0.0135 * er, ez + 0.0095],
          [s * (ex + 0.021), eyeY - 0.005, ez + 0.001],
        ],
        [0.0028, 0.004, 0.0026],
        { color: shade(skin, 0.82), kind: sk, sub: 3 },
      );
      tube(
        [
          [s * (ex - 0.02), eyeY + 0.009, ez + 0.0085],
          [s * ex, eyeY + 0.0138 * er, ez + 0.0112],
          [s * (ex + 0.0235), eyeY + (slim ? 0.012 : 0.007), ez - 0.001],
        ],
        [0.0048, 0.0072, 0.0042],
        { color: slim ? '#1c1418' : shade(skin, 0.42), kind: K.skin, sub: 3 },
      );
      if (race !== 'skarrow' && race !== 'yeti') {
        const bt = race === 'brannoc' ? 2.1 : race === 'grundel' ? 1.9 : slim ? 0.8 : 1.2;
        tube(
          [
            [s * 0.012, eyeY + 0.024, 0.104],
            [s * 0.036, eyeY + 0.036, 0.1015],
            [s * 0.064, eyeY + 0.026, 0.079],
          ],
          [
            [0.0062 * bt, 0.004],
            [0.0074 * bt, 0.0045],
            [0.002, 0.002],
          ],
          { sub: 3, color: race === 'imp' || race === 'treant' ? shade(skin, 0.7) : shade(hairC, 0.7), kind: K.fur },
        );
      }
    }
  if (race === 'brannoc') {
    const nc = shade(mix('#6b5142', skin, 0.3), 0.92);
    tube(
      [
        [0, 1.812, 0.094],
        [0, 1.782, 0.106],
        [0, 1.762, 0.117],
        [0, 1.75, 0.108],
      ],
      [0.011, 0.0165, 0.024, 0.012],
      { kind: K.skin, color: nc, seg: 14, sub: 4 },
    );
    for (const s of [-1, 1]) {
      ball(s * 0.019, 1.759, 0.108, 0.0135, 0.0105, 0.012, { kind: K.skin, color: nc, seg: 12 });
      ball(s * 0.0125, 1.753, 0.1165, 0.0062, 0.0042, 0.005, { color: '#120b09', seg: 8 });
    }
    tube(
      [
        [-0.036, 1.716, 0.1],
        [0, 1.712, 0.1235],
        [0.036, 1.716, 0.1],
      ],
      [0.0035, 0.0075, 0.0035],
      { sub: 3, seg: 9, kind: K.skin, color: '#4a302a' },
    );
    tube(
      [
        [-0.03, 1.7025, 0.1],
        [0, 1.7, 0.1205],
        [0.03, 1.7025, 0.1],
      ],
      [0.0035, 0.009, 0.0035],
      { sub: 3, seg: 9, kind: K.skin, color: '#5e4036' },
    );
    if (ft0 === 2)
      for (const s of [-1, 1])
        tube(
          [
            [s * 0.026, 1.702, 0.115],
            [s * 0.029, 1.735, 0.124],
          ],
          [0.0062, 0.0008],
          { color: '#efe6cc', spec: 0.6, seg: 7 },
        );
  }
  if (race !== 'skarrow' && race !== 'brannoc') {
    const nw = { grundel: 1.7, imp: 1.9, yeti: 1.3, veilborn: 0.75, treant: 1.6 }[race] || (slim ? 0.8 : 1.05),
      nl = race === 'imp' ? 0.085 : 0.0;
    tube(
      [
        [0, 1.812, 0.094],
        [0, 1.78, 0.108],
        [0, 1.758 - nl * 0.4, 0.119 + nl],
        [0, 1.75, 0.104],
      ],
      [0.0085, 0.0112 * nw, 0.0145 * nw, 0.008 * nw],
      { kind: sk, color: shade(skinCol(0, y(1.7), 0.1), 1.05), seg: 12, sub: 4 },
    );
    for (const s of [-1, 1])
      ball(s * 0.0125 * nw, 1.755, 0.104, 0.0085 * nw, 0.0075, 0.009, { kind: sk, color: shade(skin, 0.92) });
    tube(
      [
        [-0.026, 1.723, 0.089],
        [0, 1.7205, 0.1],
        [0.026, 1.723, 0.089],
      ],
      [0.003, 0.0062, 0.003],
      { sub: 3, seg: 8, kind: K.skin, color: race === 'thornkin' ? shade(skin, 0.5) : mix(skin, '#a03a3a', 0.4) },
    );
    tube(
      [
        [-0.02, 1.714, 0.09],
        [0, 1.712, 0.099],
        [0.02, 1.714, 0.09],
      ],
      [0.0028, 0.0075, 0.0028],
      { sub: 3, seg: 8, kind: K.skin, color: mix(skin, '#b04a42', slim ? 0.5 : 0.28) },
    );
  }
  // ears
  const ear = { hearthborn: 0.4, grundel: 0.7, thornkin: 0.8, veilborn: 2.1, imp: 2.1 }[race];
  if (ear && !(G.head && [1, 4, 5, 6, 7, 9, 10].includes(G.head.he)))
    if (race === 'imp')
      for (const s of [-1, 1]) {
        tube(
          [
            [s * 0.076, 1.8, 0.012],
            [s * 0.125, 1.815, -0.002],
            [s * 0.2, 1.835, -0.03],
            [s * 0.275, 1.815, -0.07],
            [s * 0.33, 1.775, -0.1],
          ],
          [
            [0.03, 0.014],
            [0.043, 0.012],
            [0.038, 0.01],
            [0.021, 0.007],
            [0.002, 0.002],
          ],
          { kind: sk, color: shade(skin, 0.96), seg: 10, sub: 3 },
        );
        tube(
          [
            [s * 0.098, 1.806, 0.012],
            [s * 0.19, 1.828, -0.016],
            [s * 0.27, 1.81, -0.058],
          ],
          [
            [0.022, 0.006],
            [0.022, 0.005],
            [0.004, 0.002],
          ],
          { kind: sk, color: mix(shade(skin, 0.8), '#a8483a', 0.4), seg: 8, sub: 3 },
        );
      }
    else
      for (const s of [-1, 1])
        tube(
          [
            [s * 0.082, 1.785, 0.0],
            [s * (0.094 + 0.02 * ear), 1.8 + 0.012 * ear, -0.012 * ear],
            [s * (0.095 + 0.055 * ear), 1.808 + 0.036 * ear, -0.03 * ear],
          ],
          [
            [0.02, 0.01],
            [0.018 + 0.006 * ear, 0.009],
            [0.003, 0.002],
          ],
          { kind: sk, color: shade(skin, 0.97), seg: 7 },
        );
  const hs2 = L.hair || 0,
    ft = L.feat || 0,
    covered = G.head && [1, 4, 5, 6, 7, 9, 10].includes(G.head.he),
    hat = G.head && [3, 8].includes(G.head.he);
  const hc = shade(hairC, 1);
  if (race === 'imp') {
    const v = L.hair || 0,
      dk = shade(skin, 0.62);
    tube(
      [
        [-0.056, 1.732, 0.07],
        [-0.03, 1.712, 0.1],
        [0, 1.708, 0.108],
        [0.03, 1.712, 0.1],
        [0.056, 1.732, 0.07],
      ],
      [0.004, 0.0085, 0.01, 0.0085, 0.004],
      { color: '#2a1412', seg: 7, sub: 3 },
    );
    for (let i = 0; i < 8; i++) {
      const x = -0.042 + i * 0.012,
        up = i % 2;
      tube(
        [
          [x, up ? 1.706 : 1.722, 0.111 - Math.abs(x) * 0.42],
          [x, up ? 1.724 : 1.708, 0.113 - Math.abs(x) * 0.42],
        ],
        [0.0052, 0.001],
        { color: '#f0e4bc', spec: 0.6, seg: 5 },
      );
    }
    for (const s of [-1, 1])
      tube(
        [
          [s * 0.034, 1.708, 0.102],
          [s * 0.037, 1.745, 0.108],
        ],
        [0.0072, 0.0008],
        { color: '#f4ead0', spec: 0.6, seg: 6 },
      );
    for (const [x, yy, z, q] of [
      [0.052, 1.765, 0.082, 0.008],
      [-0.035, 1.85, 0.094, 0.007],
      [0.02, 1.695, 0.1, 0.006],
      [-0.066, 1.75, 0.062, 0.006],
    ])
      ball(x, yy, z, q, q, q * 0.7, { kind: sk, color: dk, seg: 7 });
    for (const s of [-1, 1])
      tube(
        [
          [s * 0.008, 1.822, 0.104],
          [s * 0.04, 1.84, 0.102],
          [s * 0.072, 1.824, 0.074],
        ],
        [
          [0.012, 0.009],
          [0.015, 0.01],
          [0.004, 0.004],
        ],
        { kind: sk, color: shade(skin, 0.74), sub: 3, seg: 9 },
      );
    if (!covered && !L.crown) {
      const hq = { kind: K.fur, color: hc };
      if (v % 3 === 0)
        for (let i = 0; i < 9; i++) {
          const t = i / 8;
          tube(
            [
              [0, 1.955 - Math.abs(t - 0.4) * 0.05, 0.06 - t * 0.15],
              [0, 2.03 + 0.03 * Math.sin(t * 9), 0.03 - t * 0.17],
              [0, 2.07 - t * 0.05, -0.03 - t * 0.2],
            ],
            [
              [0.014, 0.02],
              [0.012, 0.016],
              [0.002, 0.002],
            ],
            { ...hq, seg: 7 },
          );
        }
      else if (v % 3 === 1) {
        ball(0, 1.975, -0.02, 0.03, 0.024, 0.03, { color: '#a8382a', seg: 9 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          tube(
            [
              [0, 1.98, -0.02],
              [Math.cos(a) * 0.035, 2.07, -0.05 + Math.sin(a) * 0.03],
              [Math.cos(a) * 0.08, 2.03, -0.09 + Math.sin(a) * 0.06],
            ],
            [0.016, 0.014, 0.002],
            { ...hq, seg: 6 },
          );
        }
      } else
        for (const s of [-1, 1])
          for (let i = 0; i < 6; i++)
            tube(
              [
                [s * 0.07, 1.9 - i * 0.012, 0.01 - i * 0.02],
                [s * 0.1, 1.93 - i * 0.02, -0.01 - i * 0.025],
                [s * 0.12, 1.88 - i * 0.03, -0.03 - i * 0.03],
              ],
              [0.014, 0.011, 0.002],
              { ...hq, seg: 6 },
            );
    }
    if (L.crown) {
      const cr = { kind: K.plate, color: L.crown };
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU;
        ball(Math.cos(a) * 0.088, 1.9, Math.sin(a) * 0.104 - 0.008, 0.0135, 0.017, 0.0135, { ...cr, seg: 6 });
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + Math.PI / 2,
          h = i % 2 ? 0.085 : 0.125,
          x = Math.cos(a) * 0.09,
          z = Math.sin(a) * 0.106 - 0.008;
        tube(
          [
            [x, 1.9, z],
            [x * 1.1, 1.9 + h * 0.7, z * 1.1],
            [x * 1.16, 1.9 + h * 1.25, z * 1.14],
          ],
          [0.012, 0.01, 0.003],
          { ...cr, seg: 6 },
        );
        if (!(i % 2))
          ball(x * 1.12, 1.915, z * 1.12, 0.011, 0.013, 0.009, {
            color: ['#d8304a', '#3a8ae0', '#e8b83a'][(i / 2) % 3],
            glow: 0.3,
            seg: 7,
          });
      }
    }
    for (const [s, n] of [
      [-1, 1],
      [1, v % 2 ? 2 : 0],
    ])
      for (let i = 0; i < n; i++) {
        const c = [s * (0.135 + i * 0.05), 1.785 + i * 0.006, -0.025 - i * 0.02];
        tube(
          [0, 1, 2, 3, 4, 5, 6].map(k => [
            c[0] + Math.cos((k / 6) * TAU) * 0.013,
            c[1] - 0.012 + Math.sin((k / 6) * TAU) * 0.016,
            c[2],
          ]),
          0.0032,
          { kind: K.plate, color: '#e0b040', seg: 5 },
        );
      }
  }
  if (race === 'yeti') {
    for (const s of [-1, 1]) {
      tube(
        [
          [s * 0.07, 1.88, 0.02],
          [s * 0.13, 1.92, 0.03],
          [s * 0.15, 1.99, 0.06],
        ],
        [0.026, 0.02, 0.003],
        { kind: K.stone, color: '#cdbf9a' },
      );
      tube(
        [
          [s * 0.026, 1.7, 0.092],
          [s * 0.03, 1.745, 0.108],
        ],
        [0.011, 0.002],
        { color: '#f4ecd8' },
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = -0.2 + (i / 15) * (Math.PI + 0.4);
      tube(
        [
          [Math.cos(a) * 0.075, 1.71, Math.sin(a) * 0.08],
          [Math.cos(a) * 0.1, 1.65, Math.sin(a) * 0.11],
          [Math.cos(a) * 0.09, 1.56, Math.sin(a) * 0.13],
        ],
        [0.026, 0.024, 0.003],
        { kind: K.fur, color: shade(skin, 0.95) },
      );
    }
  }
  if (race === 'treant') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      tube(
        [
          [Math.cos(a) * 0.06, 1.94, Math.sin(a) * 0.06],
          [Math.cos(a) * 0.14, 2.06, Math.sin(a) * 0.12],
          [Math.cos(a) * 0.2, 2.2 + (i % 3) * 0.06, Math.sin(a) * 0.18],
        ],
        [0.022, 0.014, 0.003],
        { kind: K.bark, color: shade(skin, 0.8) },
      );
      for (let j = 0; j < 4; j++) {
        const r = 0.13 + j * 0.025;
        ball(Math.cos(a + j * 0.2) * r, 2.04 + j * 0.05, Math.sin(a + j * 0.2) * r, 0.034, 0.02, 0.034, {
          kind: K.leaf,
          color: mix(hairC, '#d8622a', rnd()),
          seg: 5,
          rows: 3,
        });
      }
    }
    ball(0, 1.715, 0.085, 0.035, 0.02, 0.02, { color: '#ff9a2a', glow: 1 });
  }
  if (F.wing) wings(g, J, hairC, skin);
  if (people)
    headgear(race, { g, tube, ball, P, H, hb, hs2, ft, covered, hat, hc, skin, sk, slim, rnd, hairC, eye, G });
  if (L.mark && people) {
    const c = ['', '#c83a3a', '#3a78d8', '#e8e4d8', '#38b088'][L.mark];
    for (const s of [-1, 1]) {
      tube(
        [
          [s * 0.052, 1.785, 0.0885],
          [s * 0.058, 1.75, 0.083],
          [s * 0.054, 1.72, 0.08],
        ],
        [0.0062, 0.005, 0.002],
        { color: c, glow: race === 'veilborn' ? 0.6 : 0 },
      );
    }
    tube(
      [
        [0, 1.9, 0.099],
        [0, 1.865, 0.1045],
        [0, 1.845, 0.106],
      ],
      [0.003, 0.0065, 0.002],
      { color: c, glow: race === 'veilborn' ? 0.6 : 0 },
    );
  }
  dress({
    g,
    G,
    J,
    y,
    T,
    torso,
    arm,
    leg,
    foot,
    hand,
    P,
    H,
    tube,
    ball,
    F,
    k,
    w,
    slim,
    race,
    bk,
    R,
    L,
    reach: v => {
      deep = v;
    },
  });
  return done(g, J, F, G);
}
function done(g, J, F, G) {
  const furry = F === FORM.brannoc && LOD.q === 1;
  return { geo: g.build(), J, F, cape: !!G.back, src: furry ? g : null };
}

// feathered wings: arm, wrist and three fans of flight feathers, so they can fold flat and open wide
function wings(g, J, c1, c2) {
  for (const [b, s] of [
    [20, -1],
    [25, 1],
  ]) {
    const A = J[b],
      W = J[b + 1],
      tip = [s * 0.92, W[1] - 0.04, -0.19],
      dark = mix(c2, '#0c0c12', 0.35);
    g.tube(
      [A, [lerp(A[0], W[0], 0.5), lerp(A[1], W[1], 0.5) + 0.02, A[2] - 0.02], W],
      [
        [0.05, 0.036],
        [0.042, 0.03],
        [0.036, 0.028],
      ],
      {
        kind: K.fur,
        color: mix(c2, c1, 0.5),
        seg: 9,
        sub: 3,
        bones: [
          [
            [2, 0.5],
            [b, 0.5],
          ],
          [[b, 1]],
          [
            [b, 0.5],
            [b + 1, 0.5],
          ],
        ],
      },
    );
    g.tube(
      [W, [lerp(W[0], tip[0], 0.5), W[1] + 0.0, -0.185], tip],
      [
        [0.036, 0.028],
        [0.028, 0.02],
        [0.006, 0.005],
      ],
      { kind: K.fur, color: mix(c2, c1, 0.5), seg: 8, sub: 2, b: [[b + 1, 1]] },
    );
    const fe = (p, a, L, w, bn, col, dz) => {
      const d = [Math.cos(a) * s, Math.sin(a)],
        n = [-d[1], d[0]];
      const at = (t, bend) => [p[0] + d[0] * L * t + n[0] * bend * s, p[1] + d[1] * L * t + n[1] * bend * s, p[2] + dz];
      const q = rgb(col);
      g.tube(
        [at(0, 0), at(0.25, 0.004), at(0.65, -0.0), at(0.92, -0.02), at(1, -0.04)],
        [
          [0.004, w * 0.45],
          [0.005, w],
          [0.005, w * 1.05],
          [0.004, w * 0.7],
          [0.001, 0.002],
        ],
        {
          kind: K.fur,
          spec: 0.05,
          seg: 6,
          sub: 2,
          up: [0, 0, 1],
          b: [[bn, 1]],
          color: (x, y) => {
            const t = Math.hypot(x - p[0], y - p[1]) / L;
            return mix(q, dark, smooth(0.55, 1, t));
          },
        },
      );
    };
    const D = Math.PI / 180,
      on = (P, Q, t) => [lerp(P[0], Q[0], t), lerp(P[1], Q[1], t), lerp(P[2], Q[2], t)];
    for (let i = 0; i < 8; i++)
      fe(
        on(A, W, 0.1 + i * 0.115),
        (-104 + i * 3.5) * D,
        0.5 + i * 0.018,
        0.046,
        b + 2,
        mix(c2, c1, 0.35),
        -0.012 - i * 0.003,
      );
    for (let i = 0; i < 6; i++)
      fe(on(W, tip, i * 0.1), (-80 + i * 6) * D, 0.66 + i * 0.03, 0.044, b + 3, mix(c2, c1, 0.3), -0.036 - i * 0.003);
    for (let i = 0; i < 6; i++)
      fe(
        on(W, tip, 0.6 + i * 0.08),
        (-46 + i * 7.5) * D,
        0.82 - i * 0.035,
        0.038,
        b + 4,
        mix(c2, c1, 0.25),
        -0.056 - i * 0.003,
      );
    for (let i = 0; i < 9; i++)
      fe(on(A, W, 0.06 + i * 0.115), (-100 + i * 3) * D, 0.25, 0.042, b + 2, c1, 0.012 - i * 0.001);
    for (let i = 0; i < 5; i++) fe(on(W, tip, i * 0.12), (-78 + i * 6) * D, 0.3, 0.038, b + 3, c1, 0.01);
    for (let i = 0; i < 5; i++) fe(on(W, tip, 0.58 + i * 0.09), (-46 + i * 7) * D, 0.34, 0.032, b + 4, c1, 0.008);
    for (let i = 0; i < 9; i++)
      fe(on(A, W, 0.04 + i * 0.12), (-98 + i * 3) * D, 0.13, 0.036, b, mix(c1, '#ffffff', 0.16), 0.026);
  }
}
function headgear(race, o) {
  const { g, tube, ball, P, H, hb, hs2, ft, covered, hat, hc, skin, slim, rnd, hairC, eye } = o;
  const fur = { kind: K.fur, color: hc };
  const cap = (th = 0.012, back = 1.78, front = 1.87) => {
    const rs = [];
    for (const q of [
      [0, 0.087, 0.104],
      [0.35, 0.09, 0.107],
      [0.65, 0.083, 0.097],
      [0.85, 0.062, 0.072],
      [1, 0.015, 0.018],
    ])
      rs.push({
        p: P(0, lerp(front - 0.03, 1.985, q[0]), -0.012 - th * 0.4),
        rx: (q[1] + th) * H,
        rz: (q[2] + th * 0.7) * H,
        f: t => (Math.sin(t) > 0.4 && q[0] < 0.2 ? 0.97 : 1),
      });
    g.loft(rs, { seg: 24, sub: 2, b: hb, ...fur, open0: 1 });
    const bs = [];
    for (let i = 0; i <= 3; i++)
      bs.push({
        p: P(0, lerp(front - 0.02, back, i / 3), -0.02),
        rx: (0.088 + th - i * 0.004) * H,
        rz: (0.1 + th - i * 0.006) * H,
      });
    g.loft(bs, { seg: 12, arc: 0.56, a0: Math.PI * 0.97, b: hb, ...fur, double: 1 });
  };
  const lock = (pts, r, c) => {
    const q = rgb(c || hc),
      y0 = P(0, 1.95, 0)[1],
      y1 = P(0, 1.45, 0)[1];
    tube(pts, r, {
      kind: K.fur,
      spec: 0.22,
      seg: 8,
      sub: 4,
      color: (x, yy) => shade(q, lerp(0.62, 1.22, clamp((yy - y1) / (y0 - y1)))),
    });
  };
  if (race === 'hearthborn' || race === 'veilborn' || race === 'brannoc' || race === 'grundel') {
    if (!covered) {
      if (hs2 !== 5) cap(hs2 === 2 ? 0.006 : 0.014, hs2 === 2 ? 1.77 : 1.72);
      if (hs2 === 0 && !hat)
        for (let i = 0; i < 15; i++) {
          const a = -0.95 + i * 0.135;
          lock(
            [
              [Math.sin(a) * 0.06, 1.955, 0.05],
              [Math.sin(a) * 0.1 + 0.02, 1.95 - Math.abs(a) * 0.03, 0.095 - Math.abs(a) * 0.03],
              [Math.sin(a) * 0.115 + 0.03, 1.875 - i * 0.006, 0.09 - Math.abs(a) * 0.04],
            ],
            [0.026, 0.024, 0.003],
          );
        }
      if (hs2 === 0 || hs2 === 3)
        for (const s of [-1, 1])
          for (let i = 0; i < (hs2 === 3 ? 9 : 6); i++) {
            const z = 0.055 - i * 0.02,
              L = hs2 === 3 ? 0.34 : 0.11;
            {
              const r = 0.5 + 0.5 * Math.sin(i * 3.1 + s * 2);
              lock(
                [
                  [s * 0.082, 1.9, z],
                  [s * (0.103 + r * 0.006), 1.81, z - 0.01],
                  [s * (0.09 + (hs2 === 3 ? 0.03 : 0)), 1.81 - L * (0.7 + r * 0.5), z - 0.012 - r * 0.012],
                ],
                [0.024, 0.021, 0.003],
              );
            }
          }
      if (hs2 === 3 || hs2 === 0)
        for (let i = 0; i < 13; i++) {
          const a = Math.PI + ((i + 0.5) / 13) * Math.PI,
            L = hs2 === 3 ? 0.42 : 0.12;
          lock(
            [
              [Math.cos(a) * 0.08, 1.88, Math.sin(a) * 0.09],
              [Math.cos(a) * 0.1, 1.76, Math.sin(a) * 0.115],
              [Math.cos(a) * 0.11, 1.76 - L, Math.sin(a) * 0.12],
            ],
            [0.032, 0.034, 0.006],
          );
        }
      if (hs2 === 3 && !hat)
        for (const s of [-1, 1])
          for (let i = 0; i < 9; i++) {
            const z = 0.078 - i * 0.021,
              r = 0.5 + 0.5 * Math.sin(i * 2.7 + s);
            lock(
              [
                [s * 0.004, 1.985 - Math.abs(z) * 0.2, z * 0.8],
                [s * 0.062, 1.975 - Math.abs(z) * 0.25, z * 1.05],
                [s * 0.1, 1.88, z * 1.12],
                [s * (0.112 + r * 0.008), 1.72, z * 1.0 - 0.012],
                [s * (0.106 + r * 0.02), 1.6 - r * 0.07, z * 0.8 - 0.01],
              ],
              [0.018, 0.026, 0.027, 0.025, 0.003],
            );
          }
      if (hs2 === 1) {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          ball(
            Math.sin(i * 1.6) * 0.008,
            1.8 - t * 0.44,
            -0.12 - Math.sin(t * 3) * 0.03,
            0.034 - t * 0.014,
            0.032,
            0.03 - t * 0.012,
            fur,
          );
        }
        ball(0, 1.345, -0.125, 0.016, 0.03, 0.016, { ...fur, color: '#b08a3a' });
        for (const s of [-1, 1])
          lock(
            [
              [s * 0.05, 1.95, 0.07],
              [s * 0.098, 1.87, 0.055],
              [s * 0.1, 1.77, 0.035],
            ],
            [0.02, 0.02, 0.004],
          );
      }
      if (hs2 === 4 && !hat) {
        ball(0, 2.0, -0.05, 0.036, 0.034, 0.036, fur);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          lock(
            [
              [0, 2.01, -0.06],
              [Math.cos(a) * 0.035, 2.05, -0.08 + Math.sin(a) * 0.03],
              [Math.cos(a) * 0.06, 1.93, -0.13 + Math.sin(a) * 0.04],
            ],
            [0.016, 0.018, 0.003],
          );
        }
      }
    }
    const dw = race === 'grundel',
      bd = dw ? [1, 3, 4, 2][ft] : ft;
    if ((race === 'hearthborn' || dw) && bd && !slim) {
      const L = bd === 1 ? (dw ? 0.2 : 0.085) : bd === 4 ? 0.15 : bd === 3 ? 0.16 : 0;
      for (const s of [-1, 1])
        lock(
          [
            [0, 1.737, 0.108],
            [s * 0.024, 1.732, 0.102],
            [s * (dw ? 0.062 : 0.046), bd === 2 ? 1.705 : 1.7, 0.082],
          ],
          dw ? [0.014, 0.017, 0.004] : [0.0095, 0.0105, 0.004],
        );
      if (L)
        for (let i = 0; i < 17; i++) {
          const a = -1.3 + i * 0.1625,
            x = Math.sin(a) * 0.07,
            z = 0.02 + Math.cos(a) * 0.066;
          lock(
            [
              [x, 1.735 - Math.cos(a) * 0.035, z],
              [x * 1.05, 1.67, z + 0.014],
              [bd === 4 ? x * 0.4 + Math.sign(x) * 0.03 : x * 0.5, 1.66 - L * Math.cos(a * 0.7), z + 0.012],
            ],
            dw ? [0.024, 0.03, 0.005] : [0.02, 0.024, 0.004],
          );
        }
      if (bd === 4)
        for (const s of [-1, 1])
          g.cyl(s * 0.036 * H, P(0, 1.56, 0)[1], 0.092 * H, 0.02 * H, 0.022 * H, {
            kind: K.plate,
            color: '#c8a24a',
            b: hb,
            seg: 10,
          });
      if (bd === 3)
        for (const s of [-1, 1])
          for (let i = 0; i < 4; i++) ball(s * 0.03, 1.6 - i * 0.03, 0.085, 0.014, 0.017, 0.014, fur);
    }
    if (race === 'brannoc') {
      const sh = (p, d, l, w, c) =>
        lock(
          [p, p.map((v, i) => v + d[i] * l * 0.5), p.map((v, i) => v + d[i] * l - (i === 1 ? l * 0.2 : 0))],
          [w * 0.8, w, 0.002],
          c,
        ); // jaw ruff, cheeks and a shaggy crown
      for (let i = 0; i < 30; i++) {
        const a = -1.75 + i * 0.1207,
          k = Math.cos(a);
        sh(
          [Math.sin(a) * 0.078, 1.695 - k * 0.02 + (i % 2) * 0.022, 0.01 + k * 0.072],
          [Math.sin(a) * 0.4, -1, 0.12 * k],
          0.085 + (ft === 1 ? 0.1 : 0.05) * Math.max(0, k) + rnd() * 0.03,
          0.021,
          shade(mix(hairC, skin, rnd() * 0.5), 0.85 + rnd() * 0.3),
        );
      }
      if (!covered)
        for (const s of [-1, 1])
          for (let i = 0; i < 6; i++)
            sh(
              [s * 0.076, 1.84 - i * 0.024, 0.05 - i * 0.006],
              [s * 0.5, -0.75, -0.25],
              0.075,
              0.018,
              shade(mix(hairC, skin, rnd() * 0.4), 0.9),
            );
      if (ft === 1)
        for (const s of [-1, 1])
          for (let i = 0; i < 4; i++) ball(s * 0.034, 1.6 - i * 0.03, 0.098, 0.0145, 0.017, 0.0145, fur);
      if (ft === 3)
        tube(
          [
            [0.018, 1.875, 0.102],
            [0.034, 1.82, 0.101],
            [0.05, 1.76, 0.09],
          ],
          [0.002, 0.0036, 0.002],
          { color: '#a87a68', kind: K.skin },
        );
    }
    if (race === 'veilborn') {
      if (ft === 0)
        for (let i = 0; i < 12; i++) {
          const s = i % 2 ? 1 : -1,
            a = rnd.range(0.25, 0.9);
          ball(s * Math.sin(a) * 0.083, 1.755 + rnd() * 0.035, Math.cos(a) * 0.101, 0.0026, 0.0026, 0.0026, {
            color: '#e8f6ff',
            glow: 1,
            seg: 5,
            rows: 3,
          });
        }
      if (ft === 1)
        tube(
          [
            [-0.012, 1.9, 0.098],
            [-0.017, 1.878, 0.1],
            [-0.008, 1.86, 0.104],
            [0.006, 1.857, 0.105],
          ],
          [0.002, 0.005, 0.005, 0.002],
          { color: '#e8f0ff', glow: 1 },
        );
      if (ft === 2) ball(0, 1.872, 0.104, 0.009, 0.013, 0.006, { color: eye, glow: 0.9 });
      if (ft === 3)
        for (const s of [-1, 1])
          tube(
            [
              [s * 0.034, 1.785, 0.1],
              [s * 0.036, 1.75, 0.097],
              [s * 0.032, 1.715, 0.09],
            ],
            [0.0036, 0.003, 0.001],
            { color: '#d8ecff', glow: 0.9 },
          );
    }
  }
  if (race === 'thornkin') {
    // antlers and leaves
    const ant = (s, spread, pr) => {
      const base = [s * 0.045, 1.945, 0.01];
      const a = [s * (0.09 * spread), 2.06, -0.02],
        b = [s * (0.16 * spread), 2.17, -0.03],
        c = [s * (0.15 * spread), 2.31, 0.0];
      const col = { kind: K.bark, color: '#c0a47a' };
      if (ft === 3 && s > 0) {
        tube([base, a], [0.017, 0.012], col);
        return;
      }
      tube([base, a, b, c], [0.018, 0.015, 0.011, 0.002], col);
      for (const [p, q] of pr)
        tube(
          [p, q].map(v => [s * v[0] * spread, v[1], v[2]]),
          [0.01, 0.002],
          col,
        );
    };
    if (!(covered && !o.G.head))
      for (const s of [-1, 1]) {
        if (ft === 2)
          for (let i = 0; i < 4; i++)
            tube(
              [
                [s * (0.02 + i * 0.02), 1.95 - i * 0.006, 0.03 - i * 0.03],
                [s * (0.04 + i * 0.045), 2.1 - i * 0.02, 0.02 - i * 0.05],
              ],
              [0.011, 0.001],
              { kind: K.bark, color: '#c0a47a' },
            );
        else
          ant(s, ft === 1 ? 1.45 : 1, [
            [
              [0.1, 2.07, -0.02],
              [0.07, 2.2, 0.07],
            ],
            [
              [0.13, 2.12, -0.03],
              [0.24, 2.2, -0.05],
            ],
            [
              [0.16, 2.19, -0.03],
              [0.1, 2.32, -0.08],
            ],
          ]);
      }
    if (!covered && hs2 !== 5) {
      const m0 = fur.kind;
      fur.kind = K.leaf;
      const c0 = fur.color;
      fur.color = shade(hairC, 0.55);
      cap(0.006, 1.74);
      fur.kind = m0;
      fur.color = c0;
      const n = [150, 90, 90, 170, 130][hs2];
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU,
          up = rnd();
        let yy = lerp(1.84, 1.975, up),
          r = 0.094 * Math.sqrt(Math.max(0.05, 1 - ((yy - 1.86) / 0.125) ** 2));
        if (Math.sin(a) > 0.45 && up < 0.62) continue;
        if (hs2 === 1 && Math.abs(Math.cos(a)) > 0.5) continue;
        const L = hs2 === 3 ? 0.2 * (1 - up) + 0.05 : hs2 === 2 ? 0.035 : 0.075,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r * 1.12 - 0.012,
          c = hs2 === 4 && rnd() < 0.4 ? '#f4d8e4' : mix(hairC, shade(hairC, 0.55), rnd() * 0.8);
        if (hat && up > 0.4) continue;
        tube(
          [
            [x, yy, z],
            [x * 1.16, yy + (hs2 === 1 ? 0.06 : 0.012), z * 1.16],
            [x * 1.27, yy - L * (hs2 === 1 ? -0.9 : 0.6), z * 1.28],
            [x * 1.25, yy - L * (hs2 === 1 ? -1.2 : 1.1), z * 1.26],
          ],
          [
            [0.009, 0.003],
            [0.018, 0.006],
            [0.013, 0.005],
            [0.001, 0.001],
          ],
          { kind: K.leaf, color: shade(c, 0.8 + 0.5 * up), seg: 6, sub: 2 },
        );
      }
    }
  }
  if (race === 'grundel') {
    // a gem set in the hair for each promise kept
    if (!covered)
      for (const s of [-1, 1]) {
        const p = P(s * 0.1, 1.86, 0.035);
        g.at(p[0], p[1], p[2], 0, 0, -s * 1.1)
          .shard(0, 0, 0, 0.012 * H, 0.034 * H, { color: eye, glow: 0.25, b: hb })
          .reset();
      }
    if (slim)
      for (const s of [-1, 1]) ball(s * 0.1, 1.745, 0.0, 0.012, 0.016, 0.012, { kind: K.plate, color: '#d8b04a' });
  }
  if (race === 'skarrow') {
    const L = [0.17, 0.15, 0.23, 0.19][ft],
      dn = [0.045, 0.075, 0.02, 0.05][ft],
      bc = ['#d89a34', '#e8c050', '#c8b494', '#e07a30'][ft];
    const bk0 = shade(bc, 1.05),
      tipC = shade(bc, 0.45);
    tube(
      [
        [0, 1.79, 0.045],
        [0, 1.792, 0.085],
        [0, 1.79, 0.085 + L * 0.3],
        [0, 1.783 - dn * 0.15, 0.085 + L * 0.58],
        [0, 1.772 - dn * 0.6, 0.085 + L * 0.75],
        [0, 1.755 - dn, 0.083 + L * 0.77],
      ],
      [
        [0.05, 0.044],
        [0.043, 0.037],
        [0.03, 0.029],
        [0.02, 0.021],
        [0.0105, 0.012],
        [0.001, 0.001],
      ],
      {
        kind: K.stone,
        spec: 0.75,
        color: (x, yy, z) => mix(bk0, tipC, smooth(0.09 + L * 0.35, 0.09 + L * 0.8, z / H)),
        seg: 16,
        sub: 4,
      },
    );
    tube(
      [
        [0, 1.757, 0.045],
        [0, 1.752, 0.085],
        [0, 1.748, 0.085 + L * 0.32],
        [0, 1.748, 0.085 + L * 0.56],
      ],
      [
        [0.043, 0.019],
        [0.036, 0.015],
        [0.02, 0.009],
        [0.002, 0.002],
      ],
      { kind: K.stone, spec: 0.6, color: shade(bc, 0.72), seg: 12, sub: 3 },
    );
    tube(
      [
        [-0.045, 1.764, 0.07],
        [-0.03, 1.762, 0.085 + L * 0.2],
        [0, 1.76, 0.085 + L * 0.5],
        [0.03, 1.762, 0.085 + L * 0.2],
        [0.045, 1.764, 0.07],
      ],
      0.0022,
      { color: '#2a1608', seg: 5, sub: 2 },
    );
    for (const s of [-1, 1])
      ball(s * 0.0215, 1.803, 0.098 + L * 0.12, 0.0055, 0.0034, 0.009, { color: '#1c0f08', seg: 7 });
    if (ft === 3)
      tube(
        [
          [0.03, 1.86, 0.09],
          [0.045, 1.8, 0.1],
          [0.04, 1.745, 0.085],
        ],
        [0.002, 0.004, 0.002],
        { color: '#c87a6a' },
      );
    const fe = (x, yy, z, dx, dy, dz, L2, wd, c) =>
      tube(
        [
          [x, yy, z],
          [x + dx * L2 * 0.5, yy + dy * L2 * 0.5, z + dz * L2 * 0.5],
          [x + dx * L2, yy + dy * L2, z + dz * L2 - 0.01],
        ],
        [
          [wd * 0.6, 0.004],
          [wd, 0.005],
          [0.002, 0.001],
        ],
        { kind: K.fur, color: c || mix(hairC, skin, rnd() * 0.45), seg: 6 },
      );
    if (!covered && hs2 !== 5) {
      const n = [7, 8, 14, 11, 2][hs2];
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0;
        if (hs2 === 0 && !hat)
          fe(0, 1.96 - t * 0.03, 0.05 - t * 0.12, 0, 0.95 - t * 0.5, -0.35 - t * 0.5, 0.21 - t * 0.05, 0.022);
        if (hs2 === 1)
          fe((i % 2 ? 1 : -1) * 0.025, 1.95 - t * 0.06, 0.04 - t * 0.12, (i % 2 ? 1 : -1) * 0.12, 0.22, -1, 0.2, 0.022);
        if (hs2 === 2)
          fe(
            Math.cos(i * 2.4) * 0.07,
            1.9 + rnd() * 0.05,
            -0.02 + Math.sin(i * 2.4) * 0.06,
            Math.cos(i * 2.4) * 0.7,
            rnd.range(0.2, 0.7),
            -0.6,
            0.12,
            0.02,
          );
        if (hs2 === 3 && !hat) {
          const a = (t - 0.5) * 2.4;
          fe(Math.sin(a) * 0.03, 1.95, -0.03, Math.sin(a), Math.cos(a), -0.35, 0.2, 0.024);
        }
        if (hs2 === 4) fe((i ? 1 : -1) * 0.05, 1.93, -0.02, (i ? 1 : -1) * 0.3, 0.55, -0.9, 0.3, 0.026);
      }
    }
    if (!o.G.chest || o.G.chest.mat !== 'plate')
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        tube(
          [
            [Math.cos(a) * 0.07, 1.65, Math.sin(a) * 0.07],
            [Math.cos(a) * 0.12, 1.6, Math.sin(a) * 0.11],
            [Math.cos(a) * 0.15, 1.53, Math.sin(a) * 0.13],
          ],
          [
            [0.024, 0.008],
            [0.028, 0.007],
            [0.004, 0.002],
          ],
          {
            kind: K.fur,
            color: mix(skin, hairC, (i % 3) * 0.35),
            b: [
              [2, 0.6],
              [3, 0.4],
            ],
          },
        );
      }
  }
}

// ---- armour ------------------------------------------------------------------------
function dress(c) {
  const { g, G, J, y, torso, arm, leg, foot, hand, P, H, tube, ball, F, k, w, bk, T, race } = c;
  const gl = L => (L.gl ? Math.min(0.55, 0.2 + L.t * 0.035) : 0); // glow stays modest: bigger is for later
  const trimRing = (yy, rx, rz, z, r, L, b) => {
    const p = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * TAU;
      p.push([Math.cos(a) * rx, y(yy), z + Math.sin(a) * rz]);
    }
    g.tube(p, r, { seg: 5, kind: K.plate, color: L.c3, b, open: 1 });
  };
  const tp = q => {
    for (let i = 0; i < T.length - 1; i++)
      if (q <= T[i + 1][0]) {
        const t = clamp((q - T[i][0]) / (T[i + 1][0] - T[i][0]));
        return [lerp(T[i][1], T[i + 1][1], t), lerp(T[i][2], T[i + 1][2], t), lerp(T[i][3], T[i + 1][3], t)];
      }
    return T[T.length - 1].slice(1);
  };
  const legB = (t, m) => {
      const x = Math.cos(t),
        r = clamp(0.5 - x * 0.9),
        hipW = m;
      return [
        [0, hipW],
        [11, (1 - hipW) * r],
        [14, (1 - hipW) * (1 - r)],
      ];
    },
    shinB = t => {
      const r = clamp(0.5 - Math.cos(t) * 0.9);
      return [
        [11, 0.45 * r],
        [14, 0.45 * (1 - r)],
        [12, 0.55 * r],
        [15, 0.55 * (1 - r)],
      ];
    };
  const skirt = (y0, y1, r0, r1, L, col, o = {}) => {
    const rs = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5,
        yy = lerp(y(y0), y1, t),
        wv = a => 1 + (o.wave ?? 0.07) * t * Math.sin(a * 7 + 1) + (o.jag ? 0 : 0);
      rs.push({
        p: [0, yy, -0.005 - t * 0.02],
        rx: lerp(r0, r1, t ** 0.85) * bk,
        rz: lerp(r0 * 0.8, r1 * 0.92, t ** 0.85) * bk,
        f: wv,
        bf: a => (t < 0.12 ? [[0, 1]] : yy > J[12][1] ? legB(a, 0.75 * (1 - t) + 0.06) : shinB(a)),
        c: shade(col, 0.74 + 0.34 * (1 - t)),
      });
    }
    g.loft(rs, { seg: 40, sub: 2, open: 1, double: 1, kind: KIND[L.mat], sq: 1.05 });
    if (o.trim) {
      const p = [],
        b = [];
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * TAU,
          f = 1 + (o.wave ?? 0.07) * Math.sin(a * 7 + 1);
        p.push([Math.cos(a) * r1 * bk * f * 1.01, y1 + 0.008, -0.025 + Math.sin(a) * r1 * 0.92 * bk * f * 1.01]);
        b.push(y1 > J[12][1] ? legB(a, 0.06) : shinB(a));
      }
      g.tube(p, 0.011, { seg: 5, kind: K.cloth, color: L.c3, bones: b });
    }
  };
  let L;
  // legs
  if ((L = G.legs)) {
    const m = L.mat,
      kn = KIND[m];
    for (const s of [-1, 1]) {
      const b = s < 0 ? 12 : 15;
      leg(s, m === 'cloth' ? 0.018 : m === 'plate' ? 0.02 : 0.013, 0, 7, {
        top: 1.03,
        kind: m === 'plate' ? K.mail : kn,
        color: m === 'plate' ? shade(L.c2, 0.8) : L.c1,
      });
      if (m === 'plate' || (m === 'mail' && L.t >= 5)) {
        leg(s, 0.032, 1, 3, { kind: K.plate, color: L.c1 });
        leg(s, 0.03, 4, 7, { kind: K.plate, color: L.c1 });
        g.ball(J[b][0], J[b][1] + 0.005, 0.035 * k, 0.066 * k, 0.07 * k, 0.056 * k, {
          kind: K.plate,
          color: L.c3,
          b: [
            [b - 1, 0.5],
            [b, 0.5],
          ],
          seg: 8,
        });
        if (L.t >= 6)
          g.tube(
            [
              [J[b][0], J[b][1] + 0.01, 0.08 * k],
              [J[b][0], J[b][1] + 0.05, 0.12 * k],
              [J[b][0], J[b][1] + 0.1, 0.105 * k],
            ],
            [0.03 * k, 0.02 * k, 0.003],
            {
              kind: K.plate,
              color: L.c1,
              b: [
                [b - 1, 0.5],
                [b, 0.5],
              ],
              seg: 5,
            },
          );
      } else if (L.t >= 2) {
        leg(s, 0.03, 3, 5, { kind: K.leather, color: L.c2 });
        if (m === 'leather' || m === 'mail') {
          const p = J[b - 1];
          g.tube(
            [
              [p[0] - 0.1 * k, p[1] - 0.16, 0],
              [p[0], p[1] - 0.17, 0.105 * k],
              [p[0] + 0.1 * k, p[1] - 0.16, 0],
              [p[0], p[1] - 0.17, -0.105 * k],
              [p[0] - 0.1 * k, p[1] - 0.16, 0],
            ],
            0.013,
            { kind: K.leather, color: L.c3, b: [[b - 1, 1]], seg: 5 },
          );
        }
      }
    }
  }
  // boots
  if ((L = G.feet)) {
    const m = L.mat,
      kn = m === 'mail' ? K.leather : KIND[m],
      hi = m === 'cloth' ? 5 : 4;
    for (const s of [-1, 1]) {
      leg(s, 0.026, hi, 7, { kind: kn, color: m === 'mail' ? shade(L.c2, 0.95) : L.c1, flare: L.t >= 2 ? 1.22 : 1.06 });
      foot(s, 0.015, { kind: kn, color: m === 'mail' ? shade(L.c2, 0.95) : L.c1 });
      const b = s < 0 ? 12 : 15,
        N = J[b],
        A = J[b + 1],
        yy = lerp(N[1], A[1], hi === 5 ? 0.66 : 0.3),
        rr = (hi === 5 ? 0.058 : 0.075) * k * 1.02 + 0.034;
      const p = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * TAU;
        p.push([N[0] + Math.cos(a) * rr, yy, -0.012 + Math.sin(a) * rr * 1.05]);
      }
      g.tube(p, L.t >= 5 ? 0.02 : 0.013, {
        seg: 5,
        kind: L.mat === 'cloth' ? K.cloth : L.sh === 6 ? K.fur : K.plate,
        color: L.c3,
        b: [[b, 1]],
      });
      if (m === 'plate' || m === 'mail')
        for (let i = 0; i < 3; i++) {
          const z = 0.05 + i * 0.05;
          g.ball(A[0], 0.062 - i * 0.012, z * k, 0.058 * k, 0.03 * k, 0.04 * k, {
            kind: K.plate,
            color: L.c1,
            b: [[b + 1, 1]],
            seg: 8,
            rows: 5,
          });
        }
      if (L.t >= 6 && m !== 'cloth')
        g.tube(
          [
            [N[0], yy - 0.02, rr],
            [N[0], yy + 0.05, rr * 1.12],
            [N[0], yy + 0.1, rr * 1.0],
          ],
          [
            [0.045 * k, 0.016],
            [0.034 * k, 0.014],
            [0.003, 0.003],
          ],
          { kind: K.plate, color: L.c1, b: [[b, 1]], seg: 6 },
        );
    }
  }
  // chest
  if ((L = G.chest)) {
    const m = L.mat,
      kn = KIND[m],
      st = L.ch,
      off = m === 'plate' ? 0.03 : m === 'mail' ? 0.024 : m === 'cloth' ? 0.023 : 0.02;
    torso(0.92, 1.555, off, { kind: kn, color: L.c1, sq: m === 'plate' ? 1.2 : 1.12 });
    if (m === 'cloth') {
      skirt(1.02, 0.16 * F.leg + 0.04, 0.172, 0.3 + st * 0.022, L, L.c1, { trim: st >= 1, wave: 0.08 });
      if (st >= 2) {
        g.sheet(
          3,
          7,
          (u, v) => {
            const yy = lerp(y(1.04), 0.24 * F.leg, v),
              rr = lerp(0.146, 0.3 + st * 0.018, v ** 0.85) * bk;
            return [(u - 0.5) * lerp(0.13, 0.24, v) * bk, yy, rr + 0.006];
          },
          {
            col: (u, v) => (u < 0.05 || u > 0.95 ? rgb(L.c3) : shade(L.c2, 0.85 + 0.3 * (1 - v))),
            kind: K.cloth,
            bones: (u, v) =>
              v < 0.1
                ? [[0, 1]]
                : [
                    [0, 0.5 * (1 - v)],
                    [11, 0.25 + 0.25 * v],
                    [14, 0.25 + 0.25 * v],
                  ],
          },
        );
      }
    } else if (m === 'leather' || m === 'mail')
      skirt(1.0, 0.74 * F.leg + (m === 'mail' ? -0.1 : 0), 0.17, 0.222, L, m === 'mail' ? L.c1 : shade(L.c1, 0.9), {
        trim: st >= 1,
        wave: 0.05,
      });
    else {
      for (const s of [-1, 1])
        for (let i = 0; i < (L.t >= 4 ? 3 : 2); i++) {
          const b = s < 0 ? 11 : 14,
            yy = y(0.93) - i * 0.075;
          g.at(s * (0.155 + i * 0.012) * bk, yy, 0.01, 0, s * 0.15, s * (0.2 + i * 0.03))
            .box(0, 0, 0, 0.05, 0.1, 0.19 * bk - i * 0.01, {
              mid: 1,
              kind: K.plate,
              color: i % 2 ? L.c3 : L.c1,
              bevel: 0.016,
              b: [
                [0, 0.45],
                [b, 0.55],
              ],
            })
            .reset();
        }
      g.at(0, y(0.87), 0.13 * bk, 0.1, 0, 0)
        .box(0, 0, 0, 0.11 * bk, 0.16, 0.035, {
          mid: 1,
          kind: K.plate,
          color: L.c1,
          bevel: 0.014,
          b: [[0, 1]],
          taper: 1.2,
        })
        .reset();
    }
    // sleeves
    for (const s of [-1, 1]) {
      const b = s < 0 ? 5 : 8;
      if (m === 'cloth') {
        arm(s, 0.017, 0, 4, { kind: kn, color: L.c1 });
        const E = J[b + 1],
          W = J[b + 2],
          fl = st >= 1 ? 1.4 + st * 0.22 : 1.05;
        g.loft(
          [
            {
              p: [E[0], E[1] + 0.01, 0],
              rx: 0.066 * k,
              b: [
                [b, 0.5],
                [b + 1, 0.5],
              ],
            },
            {
              p: [lerp(E[0], W[0], 0.5), lerp(E[1], W[1], 0.5), -0.006],
              rx: 0.072 * k * lerp(1, fl, 0.4),
              b: [[b + 1, 1]],
            },
            { p: [W[0], W[1] + 0.035, -0.014], rx: 0.062 * k * fl, rz: 0.078 * k * fl, b: [[b + 1, 1]] },
            { p: [W[0], W[1] + 0.02, -0.014], rx: 0.064 * k * fl, rz: 0.08 * k * fl, b: [[b + 1, 1]], c: L.c3 },
          ],
          { seg: 11, kind: kn, color: L.c1, open: 1, double: 1 },
        );
      } else {
        arm(s, m === 'plate' ? 0.024 : 0.015, 0, L.t >= 2 || m === 'mail' ? 4 : 3, {
          kind: m === 'plate' ? K.mail : kn,
          color: m === 'plate' ? shade(L.c2, 0.8) : m === 'leather' ? L.c2 : L.c1,
        });
        if (m === 'plate') arm(s, 0.034, 1, 3, { kind: K.plate, color: L.c1 });
      }
    }
    // chest detail
    const f = q => {
      const a = tp(q);
      return a[1] + a[2] + off;
    };
    if (m === 'plate') {
      for (let i = 0; i < 3; i++) {
        const q = 1.04 + i * 0.065,
          a = tp(q);
        g.loft(
          [
            { p: [0, y(q), a[2]], rx: a[0] + off + 0.012, rz: a[1] + off + 0.014 },
            { p: [0, y(q + 0.055), a[2]], rx: tp(q + 0.055)[0] + off + 0.004, rz: tp(q + 0.055)[1] + off + 0.006 },
          ],
          {
            seg: 14,
            sq: 1.2,
            kind: K.plate,
            color: i % 2 ? L.c1 : shade(L.c1, 0.82),
            b:
              q < 1.1
                ? [
                    [0, 0.4],
                    [1, 0.6],
                  ]
                : [[1, 1]],
          },
        );
      }
      g.tube(
        [
          [0, y(1.24), f(1.24) + 0.012],
          [0, y(1.36), f(1.36) + 0.026],
          [0, y(1.49), f(1.49) + 0.012],
        ],
        [
          [0.014, 0.02],
          [0.02, 0.026],
          [0.012, 0.014],
        ],
        { kind: K.plate, color: L.c3, b: [[2, 1]], seg: 6 },
      );
      for (const s of [-1, 1])
        g.ball(s * 0.088 * w, y(1.375), f(1.375) * 0.66, 0.096 * w, 0.082, 0.072 * bk, {
          kind: K.plate,
          color: L.c1,
          b: [[2, 1]],
          seg: 20,
        });
    }
    if (m === 'plate' || (m === 'mail' && st >= 2))
      g.loft(
        [
          { p: [0, y(1.52), -0.006], rx: 0.155 * lerp(1, w, 0.7), rz: 0.118 * bk },
          { p: [0, y(1.575), -0.008], rx: 0.115 * lerp(1, w, 0.5), rz: 0.1 * bk },
          { p: [0, y(1.62), -0.01], rx: 0.1 * bk, rz: 0.098 * bk },
        ],
        {
          seg: 12,
          open: 1,
          double: 1,
          kind: K.plate,
          color: L.c3,
          b: [
            [2, 0.85],
            [3, 0.15],
          ],
        },
      );
    if (m === 'cloth' && st >= 1)
      g.loft(
        [
          { p: [0, y(1.5), -0.004], rx: 0.19 * w, rz: 0.125 * bk },
          { p: [0, y(1.57), -0.01], rx: 0.11, rz: 0.095 * bk },
          { p: [0, y(st >= 3 ? 1.68 : 1.61), -0.02], rx: 0.115 * bk, rz: 0.115 * bk },
        ],
        {
          seg: 12,
          open: 1,
          double: 1,
          kind: K.cloth,
          color: L.c2,
          b: [
            [2, 0.85],
            [3, 0.15],
          ],
        },
      );
    if (m === 'leather') {
      const st2 = [
        [-0.17 * w, y(1.52), 0.06],
        [-0.05, y(1.38), f(1.38) + 0.012],
        [0.1 * w, y(1.2), f(1.2) * 0.9 + 0.006],
        [0.15 * bk, y(1.08), 0.03],
      ];
      g.tube(
        st2,
        [
          [0.018, 0.008],
          [0.02, 0.008],
          [0.02, 0.008],
          [0.018, 0.008],
        ],
        {
          kind: K.leather,
          color: L.c3,
          seg: 5,
          bones: [
            [[2, 1]],
            [[2, 1]],
            [[1, 1]],
            [
              [0, 0.4],
              [1, 0.6],
            ],
          ],
        },
      );
      if (st >= 1) {
        g.tube(
          st2.map(p => [-p[0], p[1], p[2]]),
          [
            [0.018, 0.008],
            [0.02, 0.008],
            [0.02, 0.008],
            [0.018, 0.008],
          ],
          {
            kind: K.leather,
            color: L.c3,
            seg: 5,
            bones: [
              [[2, 1]],
              [[2, 1]],
              [[1, 1]],
              [
                [0, 0.4],
                [1, 0.6],
              ],
            ],
          },
        );
        g.ball(0, y(1.34), f(1.34) + 0.018, 0.028, 0.028, 0.012, { kind: K.plate, color: L.c3, b: [[2, 1]], seg: 8 });
      }
    }
    if ((m === 'mail' || m === 'plate') && st >= 1)
      g.sheet(
        2,
        6,
        (u, v) => {
          const q = lerp(m === 'plate' ? 1.0 : 1.46, 0.62, v),
            up = q > 0.95,
            a = up
              ? f(q) + 0.012 + (m === 'plate' ? 0.012 : 0)
              : lerp(tp(0.95)[1] + off + 0.03, 0.2 * bk, (0.95 - q) / 0.33);
          return [(u - 0.5) * 0.15 * lerp(1, bk, 0.6), up ? y(q) : lerp(0.62 * F.leg, y(0.95), (q - 0.62) / 0.33), a];
        },
        {
          kind: K.cloth,
          col: (u, v) => (u === 0 || u === 1 || v > 0.95 ? rgb(L.c3) : rgb(L.c2)),
          bones: (u, v) => {
            const q = lerp(m === 'plate' ? 1.0 : 1.46, 0.62, v);
            return q > 1.26
              ? [[2, 1]]
              : q > 1.06
                ? [[1, 1]]
                : q > 0.9
                  ? [[0, 1]]
                  : [
                      [0, 0.4],
                      [11, 0.3],
                      [14, 0.3],
                    ];
          },
        },
      );
    if (st >= 2 && m !== 'cloth') trimRing(1.5, 0.205 * w + off, 0.118 * bk + off, -0.004, 0.011, L, [[2, 1]]);
    if (st >= 3) {
      const p = [0, y(1.42), f(1.42) + (m === 'plate' ? 0.036 : 0.014)];
      g.ball(...p, 0.036, 0.044, 0.016, { kind: K.plate, color: L.c3, b: [[2, 1]], seg: 8 });
      g.ball(p[0], p[1], p[2] + 0.012, 0.021, 0.027, 0.013, {
        kind: K.crystal,
        color: L.gl || L.c3,
        glow: gl(L),
        b: [[2, 1]],
        seg: 6,
      });
    }
  }
  // belt
  if ((L = G.waist)) {
    const m = L.mat,
      a = tp(1.03),
      o = (G.chest ? 0.03 : 0.016) + (m === 'plate' ? 0.012 : 0),
      h = 0.028 + L.t * 0.0022;
    g.loft(
      [
        { p: [0, y(1.03) - h, 0], rx: a[0] + o, rz: a[1] + o },
        { p: [0, y(1.03), 0], rx: a[0] + o + 0.008, rz: a[1] + o + 0.008 },
        { p: [0, y(1.03) + h, 0], rx: a[0] + o - 0.002, rz: a[1] + o - 0.002 },
      ],
      {
        seg: 14,
        sq: 1.12,
        kind: m === 'plate' ? K.plate : m === 'cloth' ? K.cloth : K.leather,
        color: L.c2,
        b: [
          [0, 0.75],
          [1, 0.25],
        ],
      },
    );
    const z = a[1] + o + 0.012;
    g.box(0, y(1.03), z, 0.062 + L.t * 0.003, 0.052 + L.t * 0.003, 0.022, {
      mid: 1,
      kind: K.plate,
      color: L.c3,
      bevel: 0.01,
      b: [
        [0, 0.75],
        [1, 0.25],
      ],
    });
    if (L.t >= 7)
      g.ball(0, y(1.03), z + 0.013, 0.015, 0.017, 0.009, {
        kind: K.crystal,
        color: L.gl || '#ffffff',
        glow: gl(L),
        b: [
          [0, 0.75],
          [1, 0.25],
        ],
        seg: 6,
      });
    if (m === 'leather' || m === 'cloth')
      for (const s of m === 'leather' ? [-1, 1] : [1]) {
        m === 'leather'
          ? g.box(s * (a[0] + o) * 0.9, y(0.98), 0.05, 0.06, 0.075, 0.055, {
              mid: 1,
              kind: K.leather,
              color: shade(L.c2, 1.15),
              bevel: 0.014,
              b: [[0, 1]],
            })
          : g.tube(
              [
                [0.05, y(1.02), z],
                [0.075, y(0.9), z + 0.02],
                [0.07, y(0.74), z + 0.045],
              ],
              [
                [0.02, 0.008],
                [0.024, 0.007],
                [0.02, 0.005],
              ],
              {
                kind: K.cloth,
                color: L.c3,
                bones: [
                  [[0, 1]],
                  [
                    [0, 0.7],
                    [14, 0.3],
                  ],
                  [
                    [0, 0.4],
                    [14, 0.6],
                  ],
                ],
                seg: 5,
              },
            );
      }
  }
  // gloves
  if ((L = G.hands)) {
    const m = L.mat,
      kn = m === 'mail' ? K.leather : KIND[m];
    for (const s of [-1, 1]) {
      const b = s < 0 ? 6 : 9,
        E = J[b],
        W = J[b + 1],
        big = L.t >= 3 ? 1.35 + Math.min(0.3, L.t * 0.03) : 1.12;
      hand(s, m === 'plate' ? 0.007 : 0.004, {
        kind: m === 'plate' ? K.mail : kn,
        color: m === 'plate' ? shade(L.c2, 0.85) : m === 'mail' ? L.c2 : L.c1,
      });
      g.loft(
        [
          {
            p: [W[0], W[1] - 0.005, 0],
            rx: 0.046 * k,
            rz: 0.05 * k,
            b: [
              [b, 0.6],
              [b + 1, 0.4],
            ],
          },
          { p: [lerp(W[0], E[0], 0.3), lerp(W[1], E[1], 0.3), 0], rx: 0.056 * k, b: [[b, 1]] },
          { p: [lerp(W[0], E[0], 0.66), lerp(W[1], E[1], 0.66), 0], rx: 0.074 * k * lerp(1, big, 0.7), b: [[b, 1]] },
          {
            p: [lerp(W[0], E[0], 0.7), lerp(W[1], E[1], 0.7), 0],
            rx: 0.078 * k * lerp(1, big, 0.72),
            b: [[b, 1]],
            c: L.c3,
          },
          {
            p: [lerp(W[0], E[0], 0.74), lerp(W[1], E[1], 0.74), 0],
            rx: 0.074 * k * lerp(1, big, 0.7),
            b: [[b, 1]],
            c: L.c3,
          },
        ],
        { seg: 10, open: 1, double: 1, kind: m === 'mail' ? K.plate : kn, color: L.c1 },
      );
      if (m === 'plate') {
        g.box(W[0] + s * 0.036 * k, W[1] - 0.055 * k, 0, 0.022, 0.085 * k, 0.1 * k, {
          mid: 1,
          kind: K.plate,
          color: L.c1,
          bevel: 0.01,
          b: [[b + 1, 1]],
        });
      }
      if (L.t >= 7 && m !== 'cloth')
        g.tube(
          [
            [lerp(W[0], E[0], 0.5) + s * 0.07 * k, lerp(W[1], E[1], 0.5), 0],
            [lerp(W[0], E[0], 0.75) + s * 0.12 * k, lerp(W[1], E[1], 0.82), 0],
          ],
          [
            [0.02, 0.03],
            [0.003, 0.004],
          ],
          { kind: K.plate, color: L.c3, b: [[b, 1]], seg: 5 },
        );
    }
  }
  // shoulders
  if ((L = G.shoulder) && L.sh) {
    const q = 0.86 + L.t * 0.034,
      kn = KIND[L.mat];
    for (const s of [-1, 1]) {
      const b = s < 0 ? 5 : 8,
        A = J[b],
        bb = [
          [2, 0.4],
          [b, 0.6],
        ],
        z = q * lerp(1, k, 0.75),
        base = [A[0] + s * 0.012, A[1] + 0.018, 0],
        o = { b: bb };
      const dome = (x, yy, r, h, d, col, kd = kn, tilt = 0.35) => {
        g.at(base[0] + s * x * z, base[1] + yy * z, 0, 0, 0, -s * tilt)
          .ball(0, 0, 0, r * z, h * z, d * z, { ...o, kind: kd, color: col, seg: 22, rows: 14 })
          .reset();
      };
      const rim = (x, yy, r, d, th, tilt = 0.35) => {
        const pts = [];
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * TAU;
          pts.push([Math.cos(a) * r * z, 0, Math.sin(a) * d * z]);
        }
        g.at(base[0] + s * x * z, base[1] + yy * z, 0, 0, 0, -s * tilt)
          .tube(pts, th * z, { ...o, seg: 5, kind: L.mat === 'cloth' ? K.cloth : K.plate, color: L.c3 })
          .reset();
      };
      const spike = (x, yy, zz, dx, dy, dz, len, r, col = L.c3, kd = K.plate, gw = 0) =>
        g.tube(
          [
            [base[0] + s * x * z, base[1] + yy * z, zz * z],
            [base[0] + s * (x + dx * len * 0.55) * z, base[1] + (yy + dy * len * 0.5) * z, (zz + dz * len * 0.5) * z],
            [base[0] + s * (x + dx * len) * z, base[1] + (yy + dy * len * 1.1) * z, (zz + dz * len) * z],
          ],
          [r * z, r * 0.72 * z, 0.003],
          { ...o, seg: 6, kind: kd, color: col, glow: gw },
        );
      if (L.sh === 1) {
        dome(0.03, 0.01, 0.125, 0.075, 0.125, L.c2, K.cloth);
        dome(0.02, 0.035, 0.1, 0.062, 0.1, L.c1, K.cloth);
        rim(0.035, -0.005, 0.124, 0.124, 0.012);
      }
      if (L.sh === 2)
        for (let i = 0; i < 3; i++) {
          dome(
            0.02 + i * 0.03,
            0.035 - i * 0.035,
            0.115 + i * 0.008,
            0.055,
            0.12 + i * 0.006,
            i % 2 ? L.c2 : L.c1,
            kn,
            0.3 + i * 0.16,
          );
        }
      if (L.sh === 3) {
        dome(0.03, 0.015, 0.135, 0.1, 0.135, L.c1);
        rim(0.04, -0.01, 0.134, 0.134, 0.014);
        g.ball(base[0] + s * 0.07 * z, base[1] + 0.085 * z, 0, 0.026 * z, 0.026 * z, 0.026 * z, {
          ...o,
          kind: K.plate,
          color: L.c3,
          seg: 7,
        });
      }
      if (L.sh === 4) {
        for (let i = 0; i < 3; i++) {
          dome(
            0.02 + i * 0.038,
            0.045 - i * 0.05,
            0.14 - i * 0.004,
            0.07,
            0.145 - i * 0.006,
            i === 1 ? L.c2 : L.c1,
            kn,
            0.25 + i * 0.2,
          );
          rim(0.026 + i * 0.038, 0.03 - i * 0.05, 0.14 - i * 0.004, 0.145 - i * 0.006, 0.009, 0.25 + i * 0.2);
        }
      }
      if (L.sh === 5) {
        dome(0.035, 0.02, 0.145, 0.1, 0.145, L.c1);
        rim(0.045, -0.005, 0.145, 0.145, 0.015);
        for (let i = 0; i < 3; i++)
          spike(0.07, 0.08, (i - 1) * 0.075, 0.45, 0.9, (i - 1) * 0.4, 0.13 + (i === 1 ? 0.045 : 0), 0.024);
      }
      if (L.sh === 6) {
        dome(0.03, 0.02, 0.13, 0.08, 0.13, L.c1);
        const r = RNG(7);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * TAU,
            rr = 0.09 + (i % 2) * 0.035;
          g.tube(
            [
              [
                base[0] + s * 0.03 * z + Math.cos(a) * rr * 0.7 * z,
                base[1] + (0.07 - (i % 2) * 0.02) * z,
                Math.sin(a) * rr * z,
              ],
              [
                base[0] + s * 0.035 * z + Math.cos(a) * (rr + 0.05) * z,
                base[1] + 0.035 * z,
                Math.sin(a) * (rr + 0.05) * z,
              ],
              [
                base[0] + s * 0.04 * z + Math.cos(a) * (rr + 0.065) * z,
                base[1] - 0.04 * z,
                Math.sin(a) * (rr + 0.065) * z,
              ],
            ],
            [0.036 * z, 0.032 * z, 0.003],
            { ...o, seg: 5, kind: K.fur, color: mix(L.c2, L.c3, r() * 0.5) },
          );
        }
      }
      if (L.sh === 7) {
        dome(0.03, 0.01, 0.14, 0.09, 0.14, L.c1);
        rim(0.04, -0.015, 0.14, 0.14, 0.013);
        for (let i = 0; i < 2; i++)
          g.tube(
            [
              [base[0] + s * (0.03 + i * 0.05) * z, base[1] + (0.055 - i * 0.03) * z, 0],
              [base[0] + s * (0.12 + i * 0.045) * z, base[1] + (0.13 - i * 0.045) * z, -0.01],
              [base[0] + s * (0.17 + i * 0.06) * z, base[1] + (0.26 - i * 0.085) * z, -0.03],
            ],
            [
              [0.1 * z, 0.024 * z],
              [0.075 * z, 0.019 * z],
              [0.004, 0.004],
            ],
            { ...o, seg: 7, kind: L.mat === 'cloth' ? K.cloth : K.plate, color: i ? L.c2 : L.c3, up: [0, 0, 1] },
          );
        if (L.gl)
          g.ball(base[0] + s * 0.075 * z, base[1] + 0.085 * z, 0.07 * z, 0.02 * z, 0.02 * z, 0.02 * z, {
            ...o,
            kind: K.crystal,
            color: L.gl,
            glow: gl(L),
            seg: 6,
          });
      }
      if (L.sh === 8) {
        dome(0.03, 0.015, 0.145, 0.1, 0.145, L.c1);
        rim(0.04, -0.01, 0.146, 0.146, 0.016);
        rim(0.045, 0.035, 0.118, 0.118, 0.009);
        for (const [dx, zz, h] of [
          [0.055, 0, 0.13],
          [0.085, 0.06, 0.08],
          [0.085, -0.06, 0.08],
        ])
          g.at(base[0] + s * dx * z, base[1] + 0.06 * z, zz * z, zz * 4, 0, -s * 0.35)
            .shard(0, 0, 0, 0.024 * z, h * z, { ...o, color: L.gl || L.c3, glow: gl(L) })
            .reset();
      }
      if (L.sh === 9) {
        dome(0.03, 0.015, 0.13, 0.09, 0.13, L.c1);
        rim(0.035, -0.01, 0.13, 0.13, 0.012);
        for (let i = 0; i < 7; i++) {
          const a = -1.15 + i * 0.383;
          g.tube(
            [
              [base[0] + s * 0.05 * z, base[1] + 0.05 * z, Math.sin(a) * 0.06 * z],
              [base[0] + s * (0.13 + Math.cos(a) * 0.03) * z, base[1] + 0.055 * z, Math.sin(a) * 0.13 * z],
              [
                base[0] + s * (0.18 + Math.cos(a) * 0.06) * z,
                base[1] + (-0.02 + Math.cos(a) * 0.02) * z,
                Math.sin(a) * 0.2 * z,
              ],
            ],
            [
              [0.02 * z, 0.006 * z],
              [0.034 * z, 0.007 * z],
              [0.004, 0.002],
            ],
            { ...o, seg: 6, kind: K.fur, color: i % 2 ? L.c2 : L.c3 },
          );
        }
      }
    }
  }
  // helm
  if ((L = G.head)) {
    const deep = [5, 6, 7].includes(L.he) ? { brannoc: 1.17, grundel: 1.13 }[race] || 1.03 : 1;
    c.reach?.(deep);
    const kn = KIND[L.mat],
      hb = [[4, 1]],
      shell = (rows, o) =>
        g.loft(
          rows.map(q => ({ p: P(0, q[0], q[3] || 0), rx: q[1] * H, rz: q[2] * H * deep, f: q[4] })),
          { seg: 28, sub: 3, b: hb, ...o },
        ),
      top = [
        [1.93, 0.098, 0.112, -0.012],
        [1.975, 0.072, 0.082, -0.014],
        [2.0, 0.02, 0.024, -0.014],
      ],
      slit = lo => t => (Math.sin(t) > 0.72 ? lo : 1);
    const horn = (s, a, r) =>
      tube(
        a.map(p => [s * p[0], p[1], p[2]]),
        r,
        { kind: K.stone, color: '#d8ccb0', seg: 8 },
      );
    const hood = (col, kd) => {
      const N = 9,
        M = 14;
      g.sheet(
        M,
        N,
        (u, v) => {
          const a = lerp(-2.45, 2.45, u) - Math.PI / 2,
            yy = lerp(2.005, 1.62, v),
            t = v * 1.2,
            r = 0.118 * Math.sqrt(Math.min(1, 0.12 + t * 1.4)) * (v > 0.75 ? 1 + (v - 0.75) * 1.1 : 1),
            fr = Math.abs(u - 0.5) * 2;
          const p = P(
            Math.cos(a) * r * 1.04,
            yy + 0.02 * (1 - fr) * (1 - v),
            Math.sin(a) * r * 1.14 - 0.012 + (fr > 0.85 ? 0.022 : 0) + (v < 0.4 ? 0.02 * fr : 0),
          );
          return p;
        },
        {
          col: (u, v) => (u < 0.04 || u > 0.96 ? rgb(L.c3) : shade(col, 0.85 + 0.25 * (1 - v))),
          kind: kd,
          bones: (u, v) =>
            v > 0.85
              ? [
                  [4, 0.5],
                  [2, 0.5],
                ]
              : hb,
        },
      );
    };
    if (L.he === 1) hood(L.c1, kn);
    if (L.he === 2) {
      const p = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * TAU;
        p.push([Math.cos(a) * 0.096, 1.868 + 0.018 * Math.max(0, Math.sin(a)) ** 6, Math.sin(a) * 0.112 - 0.004]);
      }
      tube(p, 0.008, { kind: K.plate, color: L.c3 });
      for (let i = -2; i <= 2; i++) {
        const a = Math.PI / 2 + i * 0.34,
          h = 0.05 - Math.abs(i) * 0.012;
        tube(
          [
            [Math.cos(a) * 0.096, 1.875, Math.sin(a) * 0.11],
            [Math.cos(a) * 0.102, 1.88 + h, Math.sin(a) * 0.118],
          ],
          [0.011, 0.002],
          { kind: K.plate, color: L.c3 },
        );
      }
      ball(0, 1.888, 0.113, 0.013, 0.018, 0.009, { kind: K.crystal, color: L.gl || L.c2, glow: gl(L) || 0.2 });
    }
    if (L.he === 3) {
      shell([[1.855, 0.101, 0.116, -0.004], [1.9, 0.102, 0.117, -0.008], ...top], { kind: K.leather, color: L.c1 });
      const p = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * TAU;
        p.push([Math.cos(a) * 0.103, 1.858, Math.sin(a) * 0.118 - 0.004]);
      }
      tube(p, 0.014, { kind: L.mat === 'mail' ? K.plate : K.fur, color: L.c3 });
    }
    if (L.he === 4) {
      shell([[1.832, 0.1, 0.114, -0.004, slit(0.92)], [1.88, 0.102, 0.117, -0.006], ...top], {
        kind: K.plate,
        color: L.c1,
      });
      shell(
        [
          [1.69, 0.098, 0.1, -0.03],
          [1.78, 0.1, 0.11, -0.022],
          [1.84, 0.1, 0.113, -0.01],
        ],
        {
          arc: 0.62,
          a0: Math.PI * 0.94,
          double: 1,
          kind: L.mat === 'mail' ? K.mail : K.plate,
          color: L.mat === 'mail' ? L.c1 : shade(L.c1, 0.85),
        },
      );
      tube(
        [
          [0, 1.87, 0.114],
          [0, 1.82, 0.124],
          [0, 1.765, 0.126],
        ],
        [
          [0.013, 0.006],
          [0.014, 0.006],
          [0.009, 0.005],
        ],
        { kind: K.plate, color: L.c3 },
      );
      tube(
        [
          [0, 1.86, 0.115],
          [0, 1.96, 0.082],
          [0, 2.0, 0],
          [0, 1.96, -0.1],
          [0, 1.86, -0.126],
        ],
        0.009,
        { kind: K.plate, color: L.c3 },
      );
      for (const s of [-1, 1])
        tube(
          [
            [s * 0.096, 1.85, 0.04],
            [s * 0.092, 1.77, 0.06],
            [s * 0.07, 1.71, 0.078],
          ],
          [
            [0.03, 0.007],
            [0.028, 0.007],
            [0.008, 0.004],
          ],
          { kind: K.plate, color: L.c1 },
        );
    }
    if ([5, 6, 7].includes(L.he)) {
      shell(
        [
          [1.632, 0.076, 0.086, 0.014],
          [1.68, 0.094, 0.108, 0.006],
          [1.76, 0.1, 0.12, 0.003],
          [1.79, 0.1, 0.118, 0.001],
          ...(L.he === 5 ? [[1.835, 0.102, 0.119, -0.003]] : [[1.835, 0.103, 0.121, -0.003]]),
          [1.89, 0.103, 0.118, -0.008],
          ...top,
        ],
        { kind: K.plate, color: L.c1, sq: 1.12 },
      );
      tube(
        [
          [-0.068, 1.812, 0.1],
          [-0.03, 1.806, 0.1235],
          [0, 1.803, 0.127],
          [0.03, 1.806, 0.1235],
          [0.068, 1.812, 0.1],
        ],
        [
          [0.007, 0.006],
          [0.01, 0.006],
          [0.007, 0.006],
          [0.01, 0.006],
          [0.007, 0.006],
        ],
        { color: L.gl ? L.gl : '#0a0808', glow: L.gl ? gl(L) + 0.25 : 0, spec: 0 },
      );
      tube(
        [
          [0, 1.795, 0.124],
          [0, 1.72, 0.13],
          [0, 1.645, 0.108],
        ],
        [
          [0.009, 0.008],
          [0.014, 0.012],
          [0.008, 0.008],
        ],
        { kind: K.plate, color: L.c3 },
      );
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          tube(
            [
              [s * 0.032, 1.745 - i * 0.024, 0.115 - i * 0.003],
              [s * 0.058, 1.748 - i * 0.024, 0.098 - i * 0.003],
            ],
            0.0036,
            { color: '#0a0808', spec: 0 },
          );
      const bw = [];
      for (let i = 0; i <= 10; i++) {
        const a = -0.25 + (i / 10) * (Math.PI + 0.5);
        bw.push([Math.cos(a) * 0.106, 1.842 + 0.012 * Math.sin(a), Math.sin(a) * 0.124 - 0.002]);
      }
      tube(bw, 0.01, { kind: K.plate, color: L.c3 });
      if (L.he === 6)
        for (const s of [-1, 1]) {
          horn(
            s,
            [
              [0.09, 1.9, 0],
              [0.16, 1.92, 0.005],
              [0.205, 1.985, 0.02],
              [0.2, 2.075, 0.045],
            ],
            [0.026, 0.023, 0.016, 0.002],
          );
          ball(s * 0.094, 1.9, 0, 0.022, 0.034, 0.034, { kind: K.plate, color: L.c3 });
        }
      if (L.he === 7) {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = -0.35 + (i / (n - 1)) * 2.5,
            yy = 1.89 + Math.cos(a) * 0.108,
            z = -Math.sin(a) * 0.122 + 0.0;
          tube(
            [
              [0, yy, z],
              [0, yy + Math.cos(a) * 0.055 + 0.02, z - Math.sin(a) * 0.07 - 0.01],
              [0, yy + Math.cos(a) * 0.075, z - Math.sin(a) * 0.13 - 0.05],
            ],
            [
              [0.01, 0.026],
              [0.011, 0.028],
              [0.002, 0.004],
            ],
            { kind: K.fur, color: L.c2 },
          );
        }
        tube(
          [
            [0, 1.88, 0.118],
            [0, 1.97, 0.078],
            [0, 2.008, -0.01],
            [0, 1.97, -0.1],
            [0, 1.88, -0.13],
          ],
          [
            [0.012, 0.012],
            [0.014, 0.014],
            [0.014, 0.014],
            [0.014, 0.014],
            [0.01, 0.01],
          ],
          { kind: K.plate, color: L.c3 },
        );
      }
    }
    if (L.he === 8) {
      const n = 7,
        r = [];
      r.push({ p: P(0, 1.892, -0.008), rx: 0.1 * H, rz: 0.114 * H });
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        r.push({
          p: P(Math.sin(t * 2.2) * 0.03 * t, 1.9 + t * 0.36 - t * t * 0.05, -0.008 - t * t * 0.13),
          rx: lerp(0.106, 0.004, t ** 0.8) * H,
          rz: lerp(0.12, 0.004, t ** 0.8) * H,
          c: t > 0.02 && t < 0.2 ? rgb(L.c3) : null,
        });
      }
      g.loft(r, { seg: 14, b: hb, kind: K.cloth, color: L.c1 });
      g.loft(
        [
          { p: P(0, 1.905, -0.006), rx: 0.1 * H, rz: 0.112 * H },
          { p: P(0, 1.89, 0), rx: 0.19 * H, rz: 0.205 * H, f: a => 1 + 0.05 * Math.sin(a * 3 + 1) },
          { p: P(0, 1.882, 0), rx: 0.192 * H, rz: 0.207 * H, f: a => 1 + 0.05 * Math.sin(a * 3 + 1), c: L.c3 },
          { p: P(0, 1.884, 0), rx: 0.1 * H, rz: 0.11 * H },
        ],
        { seg: 22, open: 1, b: hb, kind: K.cloth, color: L.c1 },
      );
      ball(0, 1.935, 0.108, 0.016, 0.02, 0.009, { kind: K.crystal, color: L.gl || L.c2, glow: gl(L) || 0.15 });
    }
    if (L.he === 9) {
      hood(L.c1, kn);
      shell(
        [
          [1.655, 0.066, 0.074, 0.022],
          [1.7, 0.082, 0.1, 0.016],
          [1.745, 0.09, 0.112, 0.01],
          [1.772, 0.088, 0.112, 0.006],
        ],
        { arc: 0.52, a0: -0.03, double: 1, kind: K.leather, color: L.c2 },
      );
    }
    if (L.he === 10) {
      hood(L.c1, K.fur);
      g.loft(
        [
          [0.04, 0.07, 0.05, 1.955],
          [0.1, 0.058, 0.042, 1.952],
          [0.15, 0.042, 0.03, 1.94],
          [0.178, 0.026, 0.02, 1.932],
        ].map(q => ({ p: P(0, q[3], q[0]), rx: q[1] * H, rz: q[2] * H, u: [1, 0, 0], v: [0, 1, 0] })),
        { seg: 10, b: hb, kind: K.fur, color: L.c2 },
      );
      ball(0, 1.94, 0.18, 0.014, 0.01, 0.008, { color: '#141012' });
      for (const s of [-1, 1]) {
        tube(
          [
            [s * 0.065, 1.985, 0.01],
            [s * 0.082, 2.045, 0.005],
            [s * 0.088, 2.085, 0.0],
          ],
          [
            [0.028, 0.012],
            [0.02, 0.01],
            [0.002, 0.002],
          ],
          { kind: K.fur, color: L.c1 },
        );
        ball(s * 0.034, 1.975, 0.096, 0.009, 0.006, 0.008, { color: L.gl || '#ffcc66', glow: L.gl ? 0.5 : 0.1 });
        for (let i = 0; i < 2; i++)
          tube(
            [
              [s * (0.022 + i * 0.018), 1.915, 0.152 - i * 0.04],
              [s * (0.022 + i * 0.018), 1.885, 0.155 - i * 0.04],
            ],
            [0.0065, 0.001],
            { color: '#f0e8d4' },
          );
      }
    }
  }
  c.reach?.(1);
  // cloak
  if ((L = G.back)) {
    const len = 0.62 + Math.min(0.2, L.t * 0.022),
      top = y(1.545),
      bot = Math.max(0.13, top - len * 1.95 * F.leg * 0.82),
      d = 0.125 * k;
    g.sheet(
      8,
      10,
      (u, v) => {
        const x = (u - 0.5) * 2,
          W = lerp(0.19 * w, 0.3 * lerp(1, w, 0.5), v ** 0.7);
        return [
          x * W,
          lerp(top, bot, v) - (1 - Math.abs(x)) * 0.012,
          -d - 0.016 - v * 0.1 + x * x * lerp(0.09 * k, 0.04, v) + Math.sin(u * 15) * 0.013 * v,
        ];
      },
      {
        kind: K.cloth,
        col: (u, v, sd) => {
          const e = u < 0.07 || u > 0.93 || v > 0.95;
          if (e && L.t >= 2) return rgb(L.c3);
          const c = sd > 0 ? L.c2 : shade(L.c2, 0.6);
          if (L.t >= 6 && Math.abs(u - 0.5) + Math.abs(v - 0.34) * 1.3 < 0.16) return rgb(L.c3);
          return shade(c, (sd > 0 ? 1.05 : 1) * (1 - v * 0.28));
        },
        bones: (u, v) =>
          v < 0.08
            ? [[2, 1]]
            : v < 0.3
              ? [[17, 1]]
              : v < 0.5
                ? [
                    [17, 0.5],
                    [18, 0.5],
                  ]
                : v < 0.72
                  ? [[18, 1]]
                  : v < 0.86
                    ? [
                        [18, 0.4],
                        [19, 0.6],
                      ]
                    : [[19, 1]],
      },
    );
    for (const s of [-1, 1])
      g.ball(s * 0.15 * w, y(1.5), 0.085 * k + 0.01, 0.026, 0.026, 0.014, {
        kind: K.plate,
        color: L.c3,
        b: [[2, 1]],
        seg: 8,
      });
    g.tube(
      [
        [-0.15 * w, y(1.5), 0.09 * k + 0.012],
        [0, y(1.47), 0.125 * bk + 0.035],
        [0.15 * w, y(1.5), 0.09 * k + 0.012],
      ],
      0.007,
      { kind: K.plate, color: L.c3, b: [[2, 1]], seg: 5 },
    );
  }
}

// ---- undead and stone bodies --------------------------------------------------------------
function bonesBody(g, L, c) {
  const { J, y, G, eye } = c,
    bone = { kind: K.stone, color: '#d6ccb0' },
    tube = (p, r, b, o) => g.tube(p, r, { seg: 7, b, ...bone, ...o });
  for (let i = 0; i < 9; i++)
    g.ball(0, y(0.98 + i * 0.07), -0.035, 0.032, 0.026, 0.034, {
      ...bone,
      seg: 7,
      b: i < 3 ? [[0, 1]] : i < 5 ? [[1, 1]] : [[2, 1]],
    });
  g.loft(
    [
      { p: [0, y(0.9), 0], rx: 0.09, rz: 0.06 },
      { p: [0, y(0.97), 0], rx: 0.15, rz: 0.09 },
      { p: [0, y(1.01), -0.02], rx: 0.13, rz: 0.06 },
    ],
    { seg: 10, b: [[0, 1]], ...bone },
  );
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const yy = y(1.2 + i * 0.062),
        R = 0.125 + Math.sin(i * 0.7) * 0.035;
      tube(
        [
          [s * 0.02, yy + 0.02, -0.05],
          [s * R, yy + 0.01, -0.03],
          [s * R * 0.95, yy - 0.015, 0.06],
          [s * 0.03, yy - 0.02, 0.1],
        ],
        [0.013, 0.015, 0.014, 0.01],
        [[2, 1]],
      );
    }
  tube(
    [
      [0, y(1.2), 0.1],
      [0, y(1.46), 0.098],
    ],
    [0.012, 0.022],
    [[2, 1]],
  );
  for (const s of [-1, 1]) {
    const a = s < 0 ? 5 : 8,
      t = s < 0 ? 11 : 14;
    tube([[0, y(1.5), 0.07], [s * 0.12, y(1.53), 0.02], J[a]], 0.016, [[2, 1]]);
    const seg = (p, q, r, b) =>
      tube(
        [
          p,
          [lerp(p[0], q[0], 0.12), lerp(p[1], q[1], 0.12), 0],
          [lerp(p[0], q[0], 0.5), lerp(p[1], q[1], 0.5), 0],
          [lerp(p[0], q[0], 0.9), lerp(p[1], q[1], 0.9), 0],
          q,
        ],
        [r * 1.7, r * 1.2, r, r * 1.25, r * 1.6],
        [[b, 1]],
      );
    seg(J[a], J[a + 1], 0.02, a);
    seg(J[a + 1], J[a + 2], 0.02, a + 1);
    seg(J[t], J[t + 1], 0.026, t);
    seg(J[t + 1], J[t + 2], 0.023, t + 1);
    c.hand(s, -0.006, bone);
    c.foot(s, -0.012, bone);
  }
  const H = c.F.hd,
    hb = [[4, 1]],
    Y = v => y(1.655) + (v - 1.655) * H;
  g.ball(0, Y(1.86), -0.01, 0.092 * H, 0.098 * H, 0.108 * H, { ...bone, b: hb, seg: 14, rows: 9 });
  g.loft(
    [
      { p: [0, Y(1.8), 0.045], rx: 0.07 * H, rz: 0.062 * H },
      { p: [0, Y(1.745), 0.055], rx: 0.052 * H, rz: 0.052 * H },
    ],
    { ...bone, b: hb, seg: 10 },
  );
  g.loft(
    [
      { p: [0, Y(1.735), 0.05], rx: 0.056 * H, rz: 0.055 * H },
      { p: [0, Y(1.69), 0.052], rx: 0.04 * H, rz: 0.044 * H },
    ],
    { ...bone, b: hb, seg: 10 },
  );
  for (const s of [-1, 1]) {
    g.ball(s * 0.036 * H, Y(1.825), 0.09 * H, 0.024 * H, 0.022 * H, 0.016 * H, {
      color: '#0e0c10',
      spec: 0,
      b: hb,
      seg: 8,
    });
    g.ball(s * 0.036 * H, Y(1.825), 0.101 * H, 0.008 * H, 0.008 * H, 0.008 * H, { color: eye, glow: 1, b: hb, seg: 6 });
  }
  g.poly(
    [
      [-0.011, Y(1.775), 0.108],
      [0.011, Y(1.775), 0.108],
      [0, Y(1.8), 0.104],
    ],
    [[0, 1, 2]],
    { color: '#0e0c10', spec: 0, double: 1, b: hb },
  );
  for (let i = -3; i <= 3; i++)
    g.box(i * 0.0125, Y(1.728), 0.106 - Math.abs(i) * 0.004, 0.0095, 0.024, 0.01, {
      color: '#e8dfc4',
      b: hb,
      bevel: 0.003,
    });
  const { torso, arm, leg, foot, hand } = c,
    tube2 = (pts, r, o) =>
      g.tube(
        pts.map(p => [p[0] * H, Y(p[1]), p[2] * H]),
        (Array.isArray(r) ? r : pts.map(() => r)).map(v => (Array.isArray(v) ? v.map(q => q * H) : v * H)),
        { b: hb, seg: 6, ...o },
      ),
    P = (x, yy, z) => [x * H, Y(yy), z * H],
    ball2 = (x, yy, z, rx, ry, rz, o) => {
      const p = P(x, yy, z);
      g.ball(p[0], p[1], p[2], rx * H, ry * H, rz * H, { b: hb, seg: 8, ...o });
    };
  const G2 = { ...G };
  delete G2.legs;
  dress({
    g,
    G: G2,
    J,
    y,
    T: c.T,
    torso,
    arm,
    leg,
    foot,
    hand,
    P,
    H,
    tube: tube2,
    ball: ball2,
    F: c.F,
    k: c.k * 1.25,
    w: c.w,
    slim: 0,
    race: 'bones',
    bk: 0.85,
    L,
  });
}
function golemBody(g, L, c) {
  const { J, y, skin, eye } = c,
    r = RNG(31),
    st = f => ({ kind: K.stone, color: shade(skin, f), bevel: 0.05 }),
    gl = { color: eye, glow: 1 };
  const rock = (x, yy, z, a, h, d, b, f = 1, rot = 0) =>
    g
      .at(x, yy, z, r.range(-0.12, 0.12), r.range(-0.2, 0.2) + rot, r.range(-0.12, 0.12))
      .box(0, 0, 0, a, h, d, { mid: 1, ...st(f * r.range(0.88, 1.12)), b: [[b, 1]], bevel: Math.min(a, h, d) * 0.22 })
      .reset();
  const orb = (x, yy, z, q, b) => g.ball(x, yy, z, q, q, q, { ...gl, seg: 8, rows: 6, b: [[b, 1]] });
  rock(0, y(0.95), 0, 0.42, 0.24, 0.34, 0, 0.8);
  orb(0, y(1.13), 0, 0.16, 1);
  rock(0, y(1.36), -0.02, 0.72, 0.36, 0.48, 2);
  rock(-0.2, y(1.5), -0.04, 0.34, 0.26, 0.4, 2, 1.08);
  rock(0.2, y(1.5), -0.04, 0.34, 0.26, 0.4, 2, 1.04);
  g.ball(0, y(1.36), 0.23, 0.1, 0.12, 0.06, { ...gl, seg: 7, b: [[2, 1]] });
  for (const s of [-1, 1])
    g.tube(
      [
        [s * 0.08, y(1.42), 0.25],
        [s * 0.2, y(1.5), 0.235],
        [s * 0.3, y(1.42), 0.2],
      ],
      [0.018, 0.014, 0.004],
      { ...gl, b: [[2, 1]], seg: 5 },
    );
  rock(0, y(1.7), 0.08, 0.24, 0.22, 0.24, 4, 1.1);
  rock(0, y(1.62), 0.12, 0.19, 0.1, 0.2, 4, 0.8);
  for (const s of [-1, 1]) {
    g.ball(s * 0.055, y(1.715), 0.205, 0.028, 0.018, 0.02, { ...gl, seg: 7, b: [[4, 1]] });
    const a = s < 0 ? 5 : 8,
      t = s < 0 ? 11 : 14,
      A = J[a],
      E = J[a + 1],
      W = J[a + 2];
    rock(A[0] + s * 0.06, A[1] + 0.04, 0, 0.34, 0.32, 0.36, a, 1.12);
    for (let i = 0; i < 3; i++)
      g.at(A[0] + s * (0.06 + i * 0.04), A[1] + 0.17 - i * 0.02, (i - 1) * 0.1, (i - 1) * 0.5, 0, -s * 0.5)
        .shard(0, 0, 0, 0.04, 0.2 + (i === 1 ? 0.1 : 0), { color: eye, glow: 0.6, b: [[a, 1]] })
        .reset();
    orb(E[0], lerp(A[1], E[1], 0.82), 0, 0.085, a);
    rock(lerp(E[0], W[0], 0.5), lerp(E[1], W[1], 0.45), 0, 0.28, 0.34, 0.28, a + 1, 0.95);
    rock(W[0], W[1] - 0.1, 0.02, 0.27, 0.26, 0.3, a + 2, 1.05);
    for (let i = 0; i < 3; i++) rock(W[0], W[1] - 0.25, 0.09 - i * 0.09, 0.1, 0.12, 0.075, a + 2, 0.85);
    const T = J[t],
      N = J[t + 1],
      F = J[t + 2];
    rock(T[0] * 1.15, lerp(T[1], N[1], 0.4), 0, 0.25, 0.32, 0.27, t, 0.92);
    orb(N[0], N[1] + 0.02, 0, 0.075, t);
    rock(F[0] * 1.05, lerp(N[1], F[1], 0.55), 0, 0.28, 0.3, 0.3, t + 1, 1);
    rock(F[0] * 1.05, 0.07, 0.05, 0.3, 0.14, 0.4, t + 2, 0.82);
  }
}

// ---- weapons: built along +Y with the grip at the origin -------------------------------------
const wcache = new Map();
export function weaponGeo(type, t, pal) {
  const key = type + t + (pal || '');
  if (wcache.has(key)) return wcache.get(key);
  const [, c1, c2, gl] = WEAPON_TIERS[t],
    g = new Geo(),
    pl = { kind: K.plate, color: c1 },
    tr = { kind: K.plate, color: t < 2 ? '#7a6a58' : mix(c1, '#e8c468', t > 3 ? 0.7 : 0.35) },
    gr = { kind: K.leather, color: c2 },
    G = gl ? 0.35 : 0,
    gem = (x, y, z, r) =>
      g.ball(x, y, z, r, r * 1.2, r, { kind: K.crystal, color: gl || mix(c1, '#ffffff', 0.3), glow: G, seg: 6 });
  const blade = (y0, L, W, th, o = {}) => {
    const n = 7,
      pts = [],
      f = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        wd = W * (o.shape ? o.shape(u) : u > 0.86 ? (1 - u) / 0.14 : 1 - u * 0.16) + 0.001;
      pts.push(
        [-wd, y0 + L * u, 0],
        [0, y0 + L * u, th * (1 - u * 0.5)],
        [wd, y0 + L * u, 0],
        [0, y0 + L * u, -th * (1 - u * 0.5)],
      );
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++) {
        const a = i * 4 + j,
          b = i * 4 + ((j + 1) % 4);
        f.push([a, a + 4, b + 4, b]);
      }
    g.poly(pts, f, {
      ...pl,
      color: (x, y) => {
        const e = Math.abs(x) / W;
        return shade(c1, 0.8 + 0.5 * e);
      },
    });
    if (gl) g.box(0, y0 + L * 0.06, 0, W * 0.22, L * 0.62, th * 2.25, { color: gl, glow: G, bevel: 0.003 });
  };
  if (type === 'greatsword') {
    const L = 1.02 + t * 0.034,
      W = 0.055 + t * 0.0055;
    g.cyl(0, -0.15, 0, 0.021, 0.36, { ...gr, seg: 8 });
    g.ball(0, -0.17, 0, 0.036, 0.036, 0.036, { ...tr, seg: 8 });
    blade(0.22, L, W, 0.016, {
      shape:
        t < 3
          ? null
          : t < 6
            ? u => (u > 0.84 ? (1 - u) / 0.16 : 1 - 0.22 * Math.sin(u * 3.1))
            : u => (u > 0.8 ? ((1 - u) / 0.2) * 1.15 : u < 0.12 ? 1.35 : 1 + 0.16 * u),
    });
    const gd = 0.12 + t * 0.012;
    g.tube(
      [
        [-gd, 0.24 + (t > 4 ? 0.06 : 0), 0],
        [-gd * 0.6, 0.21, 0],
        [0, 0.205, 0],
        [gd * 0.6, 0.21, 0],
        [gd, 0.24 + (t > 4 ? 0.06 : 0), 0],
      ],
      [0.014, 0.02, 0.03, 0.02, 0.014],
      tr,
    );
    if (t > 3) (gem(0, 0.21, 0.028, 0.02), gem(0, 0.21, -0.028, 0.02));
  }
  if (type === 'greataxe') {
    const L = 1.12 + t * 0.02;
    g.cyl(0, -0.3, 0, 0.022, L, { kind: K.wood, color: c2, seg: 8 });
    g.ball(0, -0.31, 0, 0.034, 0.034, 0.034, { ...tr, seg: 7 });
    const y = L - 0.42,
      S = 0.17 + t * 0.012;
    for (const s of t > 3 ? [-1, 1] : [1]) {
      const pts = [
          [s * 0.02, y - 0.06, 0],
          [s * S * 0.55, y - 0.1, 0],
          [s * S * 1.12, y - S * 1.12, 0],
          [s * S * 1.4, y, 0],
          [s * S * 1.12, y + S * 1.12, 0],
          [s * S * 0.55, y + 0.1, 0],
          [s * 0.02, y + 0.08, 0],
        ],
        f = [],
        q = [];
      pts.forEach(p => {
        const e = Math.abs(p[0]) > S ? 0.003 : 0.024;
        q.push([p[0], p[1], e], [p[0], p[1], -e]);
      });
      const n = pts.length;
      f.push([...Array(n)].map((_, i) => i * 2));
      f.push([...Array(n)].map((_, i) => (n - 1 - i) * 2 + 1));
      if (s < 0) f.forEach(a => a.reverse());
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = [i * 2 + 1, j * 2 + 1, j * 2, i * 2];
        f.push(s < 0 ? a.reverse() : a);
      }
      g.poly(q, f, { ...pl, color: x => shade(c1, 0.7 + 0.55 * clamp(Math.abs(x) / S - 0.3)) });
      if (gl) g.box(s * S * 0.78, y - S * 0.5, 0, 0.02, S, 0.03, { color: gl, glow: G, bevel: 0.003 });
    }
    if (t <= 3)
      g.tube(
        [
          [0, y, 0],
          [-0.11, y, 0],
        ],
        [0.026, 0.004],
        tr,
      );
    g.cyl(0, y - 0.11, 0, 0.036, 0.24, { ...tr, seg: 8 });
    if (t > 5)
      g.tube(
        [
          [0, y + 0.13, 0],
          [0, y + 0.32, 0],
        ],
        [0.026, 0.002],
        tr,
      );
  }
  if (type === 'mace') {
    g.cyl(0, -0.13, 0, 0.02, 0.62, { ...gr, kind: K.wood, seg: 8 });
    g.ball(0, -0.14, 0, 0.03, 0.03, 0.03, { ...tr, seg: 7 });
    const S = 0.075 + t * 0.0055;
    if (t < 3) g.ball(0, 0.54, 0, S, S * 1.25, S, { ...pl, seg: 8 });
    else if (t < 7) {
      g.cyl(0, 0.43, 0, 0.04, 0.25, { ...tr, seg: 8 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.at(Math.cos(a) * S * 0.55, 0.555, Math.sin(a) * S * 0.55, 0, -a, 0)
          .box(0, 0, 0, S * 1.1, 0.19, 0.022, { mid: 1, ...pl, bevel: 0.008, taper: 0.8 })
          .reset();
      }
    } else {
      g.box(0, 0.55, 0, S * 2.7, S * 1.5, S * 1.45, { mid: 1, ...pl, bevel: 0.022 });
      for (const s of [-1, 1])
        g.box(s * S * 1.32, 0.55, 0, S * 0.35, S * 1.8, S * 1.75, { mid: 1, ...tr, bevel: 0.015 });
      gem(0, 0.55, S * 0.78, 0.026);
      gem(0, 0.55, -S * 0.78, 0.026);
    }
    g.cone(0, 0.55 + S, 0, 0.022, 0.09, tr);
  }
  if (type === 'dagger') {
    const L = 0.32 + t * 0.014;
    g.cyl(0, -0.07, 0, 0.015, 0.14, { ...gr, seg: 7 });
    g.ball(0, -0.08, 0, 0.022, 0.022, 0.022, { ...tr, seg: 6 });
    blade(0.08, L, 0.028 + t * 0.0022, 0.009, {
      shape: t < 4 ? null : u => (u > 0.7 ? (1 - u) / 0.3 : 1 - 0.3 * Math.sin(u * 4.4)),
    });
    g.tube(
      [
        [-0.06 - t * 0.003, 0.1 + (t > 4 ? -0.05 : 0), 0],
        [0, 0.07, 0],
        [0.06 + t * 0.003, 0.1 + (t > 4 ? -0.05 : 0), 0],
      ],
      [0.009, 0.015, 0.009],
      tr,
    );
  }
  if (type === 'staff') {
    g.tube(
      [
        [0, -0.72, 0],
        [0.008, -0.2, 0],
        [-0.006, 0.4, 0],
        [0, 0.86, 0],
      ],
      [0.018, 0.022, 0.021, 0.025],
      { kind: K.wood, color: c2, seg: 8 },
    );
    for (const y of [-0.1, 0.3]) g.cyl(0, y, 0, 0.028, 0.05, { ...tr, seg: 8 });
    if (t < 2) g.ball(0, 0.9, 0, 0.045, 0.055, 0.045, { kind: K.wood, color: c2, seg: 7 });
    else {
      const n = t < 5 ? 2 : t < 8 ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        g.tube(
          [
            [0, 0.84, 0],
            [Math.cos(a) * 0.085, 0.92, Math.sin(a) * 0.085],
            [Math.cos(a) * 0.09, 1.04, Math.sin(a) * 0.09],
            [Math.cos(a) * 0.03, 1.13 + t * 0.008, Math.sin(a) * 0.03],
          ],
          [0.018, 0.017, 0.013, 0.003],
          tr,
        );
      }
      g.shard(0, 0.9, 0, 0.036 + t * 0.0015, 0.14, {
        color: gl || ['#7ac8ff', '#a0ffb0', '#c08aff', '#ffb040', '#7fffd0', '#a8e8ff'][t % 6],
        glow: 0.45,
      });
    }
  }
  if (type === 'spiritstaff') {
    const p = [];
    for (let i = 0; i <= 8; i++) p.push([Math.sin(i * 1.1) * 0.025, -0.7 + i * 0.19, Math.cos(i * 1.3) * 0.018]);
    g.tube(p, [0.016, 0.021, 0.022, 0.024, 0.022, 0.026, 0.028, 0.026, 0.02], {
      kind: K.bark,
      color: '#7a5a3c',
      seg: 7,
    });
    g.tube(
      [
        [0, 0.78, 0],
        [0.09, 0.92, 0],
        [0.08, 1.08, 0],
        [-0.03, 1.13, 0],
        [-0.07, 1.03, 0],
      ],
      [0.024, 0.021, 0.017, 0.012, 0.004],
      { kind: K.bark, color: '#7a5a3c', seg: 6 },
    );
    if (t > 1) {
      g.ball(0.012, 0.99, 0, 0.034, 0.04, 0.034, { kind: K.crystal, color: gl || '#6ae8c8', glow: 0.5, seg: 7 });
    }
    for (let i = 0; i < 2 + Math.min(4, t >> 1); i++)
      g.tube(
        [
          [0.03, 0.76 - i * 0.02, 0.02 * (i % 2 ? 1 : -1)],
          [0.075, 0.68 - i * 0.035, 0.035 * (i % 2 ? 1 : -1)],
          [0.085, 0.57 - i * 0.035, 0.03 * (i % 2 ? 1 : -1)],
        ],
        [
          [0.006, 0.003],
          [0.018, 0.004],
          [0.002, 0.001],
        ],
        { kind: K.fur, color: i % 2 ? c1 : mix(c2, '#ffffff', 0.4), seg: 5 },
      );
  }
  if (type === 'bow') {
    const L = 0.62 + t * 0.012,
      d = 0.2;
    const lim = s => {
      const pts = [],
        rs = [];
      for (let i = 0; i <= 7; i++) {
        const u = i / 7;
        pts.push([0, s * (0.06 + u * L), d * Math.sin(u * 2.3) * 0.62 - (u > 0.75 ? (u - 0.75) * 0.5 : 0) - 0.02 * u]);
        rs.push([lerp(0.024, 0.009, u), lerp(0.018, 0.008, u)]);
      }
      g.tube(pts, rs, { kind: t > 4 ? K.plate : K.wood, color: t > 4 ? c1 : mix(c2, '#a8794a', 0.5), seg: 6 });
      if (t > 4)
        g.tube(
          [
            [0, s * (0.12 + L * 0.4), 0.12],
            [0, s * (0.2 + L * 0.5), 0.22],
            [0, s * (0.3 + L * 0.56), 0.23],
          ],
          [0.02, 0.013, 0.002],
          tr,
        );
      return pts[7];
    };
    const a = lim(1),
      b = lim(-1);
    g.cyl(0, -0.075, 0, 0.026, 0.15, { ...gr, seg: 8 });
    g.tube([a, [0, 0, a[2] - 0.005], b], 0.0028, { color: '#e8e4d8', seg: 4 });
    if (t > 3) for (const s of [-1, 1]) g.cyl(0, s * 0.085 - 0.012, 0, 0.03, 0.024, { ...tr, seg: 8 });
    if (t > 6) gem(0, 0.0, 0.03, 0.016);
  }
  if (type === 'shield') {
    const S = 0.2 + t * 0.014,
      H = t < 2 ? 1 : 1.3,
      sh = a => {
        const x = Math.cos(a),
          y = Math.sin(a);
        if (t < 2) return [x * S * 1.1, y * S * 1.1];
        const w = y > 0.2 ? 1 : 1 - Math.pow((0.2 - y) / 1.2, 1.8) * 0.92;
        return [
          Math.sign(x) * Math.min(1, Math.abs(x) * 1.35) * S * w,
          (y > 0 ? Math.min(0.86, y * 1.3) : y * 1.05) * S * H,
        ];
      };
    const rs = [];
    for (const [f, z] of [
      [0.02, 0.06],
      [0.45, 0.052],
      [0.85, 0.026],
      [1, 0],
    ])
      rs.push({ f, z });
    const n = 20,
      P2 = [],
      F = [];
    rs.forEach(r => {
      for (let i = 0; i < n; i++) {
        const [x, y] = sh((i / n) * TAU);
        P2.push([x * r.f, y * r.f, r.z]);
      }
    });
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < n; i++) {
        const a = j * n + i,
          b = j * n + ((i + 1) % n);
        F.push([a, a + n, b + n, b]);
      }
    g.poly(P2, F, { ...pl, color: (x, y) => mix(c2, c1, clamp((Math.hypot(x / S, y / S / H) - 0.5) * 4)) });
    const back = P2.slice(3 * n);
    g.poly(back, [[...Array(n)].map((_, i) => n - 1 - i)], { kind: K.wood, color: '#5a4230' });
    const rm = [];
    for (let i = 0; i <= n; i++) {
      const [x, y] = sh((i / n) * TAU);
      rm.push([x, y, 0]);
    }
    g.tube(rm, 0.014 + t * 0.0008, { ...tr, seg: 6 });
    g.ball(0, 0, 0.06, 0.05, 0.05, 0.03, { ...tr, seg: 9 });
    if (t > 2) {
      g.box(0, 0, 0.05, 0.024, S * 1.9, 0.03, { mid: 1, ...tr, bevel: 0.006 });
      g.box(0, S * 0.25, 0.046, S * 1.6, 0.024, 0.03, { mid: 1, ...tr, bevel: 0.006 });
    }
    if (t > 5) gem(0, 0, 0.088, 0.026);
  }
  const geo = g.build();
  wcache.set(key, geo);
  return geo;
}

// ---- the living rig -------------------------------------------------------------------------
const gcache = new Map();
let gclock = 0;
function bodyFor(L) {
  const key = JSON.stringify([
    L.race,
    L.body,
    L.skin,
    L.hair,
    L.hairCol,
    L.eye,
    L.feat,
    L.mark,
    L.skinC,
    L.hairC,
    L.eyeC,
    L.gear,
  ]);
  let e = gcache.get(key);
  if (!e) {
    e = buildBody(L);
    e.refs = 0;
    gcache.set(key, e);
    if (gcache.size > 90) {
      let old = null,
        ok;
      for (const [k, v] of gcache)
        if (v.refs <= 0 && k !== key && (!old || v.at < old.at)) {
          old = v;
          ok = k;
        }
      if (old) {
        old.geo.dispose();
        gcache.delete(ok);
      }
    }
  }
  e.at = ++gclock;
  return e;
}

const CLIP = {
  // upper-body keyframes: time -> bone angles [x,y,z]
  swing1: [
    [0, {}],
    [0.28, { armR: [-2.5, 0.2, -0.5], foreR: [-0.9, 0, 0], spine: [-0.1, 0.45, 0], armL: [0.4, 0, 0.3] }],
    [0.5, { armR: [-0.65, -0.2, 0.35], foreR: [-0.2, 0, 0], spine: [0.25, -0.5, 0], armL: [-0.5, 0, 0.3] }],
    [0.72, { armR: [0.1, 0, 0.3], foreR: [-0.3, 0, 0], spine: [0.2, -0.55, 0] }],
    [1, {}],
  ],
  swing2: [
    [0, {}],
    [
      0.3,
      {
        armR: [-2.7, 0.1, 0.15],
        foreR: [-1.0, 0, 0],
        armL: [-2.6, 0, -0.5],
        foreL: [-1.0, 0, 0],
        spine: [-0.25, 0.3, 0],
        chest: [-0.15, 0.1, 0],
      },
    ],
    [
      0.52,
      {
        armR: [-0.75, 0, 0.35],
        foreR: [-0.15, 0, 0],
        armL: [-0.85, 0, -0.6],
        foreL: [-0.35, 0, 0],
        spine: [0.45, -0.25, 0],
        chest: [0.2, -0.1, 0],
      },
    ],
    [
      0.75,
      {
        armR: [-0.45, 0, 0.3],
        foreR: [-0.2, 0, 0],
        armL: [-0.5, 0, -0.5],
        foreL: [-0.4, 0, 0],
        spine: [0.42, -0.3, 0],
      },
    ],
    [1, {}],
  ],
  cleave: [
    [0, {}],
    [
      0.3,
      { armR: [-1.5, 1.1, -0.6], foreR: [-0.7, 0, 0], armL: [-1.4, 0.5, 0.1], foreL: [-1, 0, 0], spine: [0, 0.9, 0] },
    ],
    [
      0.55,
      {
        armR: [-1.45, -0.9, 0.3],
        foreR: [-0.1, 0, 0],
        armL: [-1.2, -0.6, 0.6],
        foreL: [-0.4, 0, 0],
        spine: [0.15, -0.9, 0],
      },
    ],
    [0.78, { armR: [-1.2, -0.9, 0.3], spine: [0.1, -0.85, 0] }],
    [1, {}],
  ],
  stab: [
    [0, {}],
    [
      0.25,
      { armR: [0.7, 0, -0.2], foreR: [-1.7, 0, 0], spine: [0.1, 0.5, 0], armL: [-1, 0, 0.2], foreL: [-0.6, 0, 0] },
    ],
    [
      0.45,
      { armR: [-1.55, 0, 0.15], foreR: [-0.05, 0, 0], spine: [0.25, -0.45, 0], armL: [0.5, 0, 0.2], foreL: [-1, 0, 0] },
    ],
    [0.7, { armR: [-1.4, 0, 0.1], spine: [0.2, -0.4, 0] }],
    [1, {}],
  ],
  stabL: [
    [0, {}],
    [
      0.25,
      { armL: [0.7, 0, 0.2], foreL: [-1.7, 0, 0], spine: [0.1, -0.5, 0], armR: [-1, 0, -0.2], foreR: [-0.6, 0, 0] },
    ],
    [
      0.45,
      {
        armL: [-1.55, 0, -0.15],
        foreL: [-0.05, 0, 0],
        spine: [0.25, 0.45, 0],
        armR: [0.5, 0, -0.2],
        foreR: [-1, 0, 0],
      },
    ],
    [0.7, { armL: [-1.4, 0, -0.1], spine: [0.2, 0.4, 0] }],
    [1, {}],
  ],
  bow: [
    [
      0,
      {
        armL: [-1.45, 0.15, 0],
        foreL: [-0.05, 0, 0],
        armR: [-1.4, -0.5, 0],
        foreR: [-1.4, 0, 0],
        spine: [0, -0.5, 0],
        head: [0, 0.5, 0],
      },
    ],
    [
      0.6,
      {
        armL: [-1.5, 0.25, 0],
        foreL: [0, 0, 0],
        armR: [-1.45, 0.75, 0],
        foreR: [-2.1, 0, 0],
        spine: [-0.03, -0.65, 0],
        head: [0, 0.6, 0],
      },
    ],
    [
      0.68,
      { armL: [-1.5, 0.25, 0], armR: [-1.3, 1.2, -0.3], foreR: [-1.7, 0, 0], spine: [0, -0.65, 0], head: [0, 0.6, 0] },
    ],
    [1, {}],
  ],
  cast: [
    [0, {}],
    [
      0.35,
      {
        armR: [-1.1, 0.1, -0.6],
        foreR: [-1.3, 0, 0],
        armL: [-1.1, -0.1, 0.6],
        foreL: [-1.3, 0, 0],
        spine: [-0.18, 0, 0],
      },
    ],
    [
      0.55,
      {
        armR: [-1.55, 0.15, 0.1],
        foreR: [-0.1, 0, 0],
        armL: [-1.55, -0.15, -0.1],
        foreL: [-0.1, 0, 0],
        spine: [0.22, 0, 0],
      },
    ],
    [0.75, { armR: [-1.5, 0.15, 0.1], armL: [-1.5, -0.15, -0.1], spine: [0.18, 0, 0] }],
    [1, {}],
  ],
  raise: [
    [0, {}],
    [
      0.35,
      {
        armR: [-2.7, 0, -0.3],
        foreR: [-0.3, 0, 0],
        armL: [-2.7, 0, 0.3],
        foreL: [-0.3, 0, 0],
        spine: [-0.25, 0, 0],
        head: [-0.3, 0, 0],
      },
    ],
    [0.7, { armR: [-2.6, 0, -0.4], armL: [-2.6, 0, 0.4], spine: [-0.2, 0, 0], head: [-0.3, 0, 0] }],
    [1, {}],
  ],
  slam: [
    [0, {}],
    [
      0.4,
      { armR: [-2.9, 0, 0.1], armL: [-2.9, 0, -0.1], foreR: [-0.5, 0, 0], foreL: [-0.5, 0, 0], spine: [-0.4, 0, 0] },
    ],
    [
      0.6,
      {
        armR: [-0.8, 0, 0.2],
        armL: [-0.8, 0, -0.2],
        foreR: [-0.1, 0, 0],
        foreL: [-0.1, 0, 0],
        spine: [0.75, 0, 0],
        chest: [0.2, 0, 0],
      },
    ],
    [0.82, { armR: [-0.7, 0, 0.2], armL: [-0.7, 0, -0.2], spine: [0.7, 0, 0] }],
    [1, {}],
  ],
  roar: [
    [0, {}],
    [
      0.3,
      {
        armR: [0.3, 0, -0.9],
        armL: [0.3, 0, 0.9],
        foreR: [-1, 0, 0],
        foreL: [-1, 0, 0],
        spine: [-0.3, 0, 0],
        head: [-0.45, 0, 0],
      },
    ],
    [
      0.75,
      {
        armR: [0.35, 0, -1],
        armL: [0.35, 0, 1],
        foreR: [-1.1, 0, 0],
        foreL: [-1.1, 0, 0],
        spine: [-0.3, 0, 0],
        head: [-0.45, 0, 0],
      },
    ],
    [1, {}],
  ],
  hit: [
    [0, {}],
    [0.3, { spine: [-0.25, 0.15, 0], head: [-0.2, 0.1, 0], armR: [-0.3, 0, -0.3], armL: [-0.3, 0, 0.3] }],
    [1, {}],
  ],
  wave: [
    [0, {}],
    [0.2, { armR: [-2.6, 0, -0.5], foreR: [-0.4, 0, 0.4] }],
    [0.4, { armR: [-2.6, 0, -0.5], foreR: [-0.4, 0, -0.5] }],
    [0.6, { armR: [-2.6, 0, -0.5], foreR: [-0.4, 0, 0.4] }],
    [0.8, { armR: [-2.6, 0, -0.5], foreR: [-0.4, 0, -0.5] }],
    [1, {}],
  ],
  use: [
    [0, {}],
    [
      0.3,
      {
        spine: [0.7, 0, 0],
        armR: [-1.3, 0, 0],
        foreR: [-0.4, 0, 0],
        armL: [-1.2, 0, 0],
        foreL: [-0.5, 0, 0],
        head: [-0.3, 0, 0],
      },
    ],
    [
      0.8,
      {
        spine: [0.7, 0, 0],
        armR: [-1.1, 0, 0.2],
        foreR: [-0.6, 0, 0],
        armL: [-1.4, 0, 0],
        foreL: [-0.4, 0, 0],
        head: [-0.3, 0, 0],
      },
    ],
    [1, {}],
  ],
};
const ZERO = [0, 0, 0];
export class Char {
  constructor(look, opt = {}) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.mat = paintMat({ detail: 1 });
    this.phase = Math.random() * 6;
    this.t = Math.random() * 9;
    this.pose = {};
    this.clip = null;
    this.weps = {};
    this.sheath = true;
    this.dead = 0;
    this.scale = opt.scale || 1;
    this.lean = 0;
    this.setLook(look);
  }
  setLook(look) {
    const e = bodyFor(look);
    if (this.body === e && this.mesh) return;
    if (this.body) this.body.refs--;
    e.refs++;
    this.body = e;
    this.look = look;
    if (this.mesh) {
      this.tilt.remove(this.mesh);
      this.mesh.skeleton.dispose();
    }
    const bones = e.J.map((_, i) => {
      const b = new THREE.Bone();
      b.name = Object.keys(B)[i];
      return b;
    });
    e.J.forEach((p, i) => {
      const q = PAR[i] < 0 ? ZERO : e.J[PAR[i]];
      bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (PAR[i] >= 0) bones[PAR[i]].add(bones[i]);
    });
    const m = new THREE.SkinnedMesh(e.geo, this.mat);
    m.add(bones[0]);
    m.updateMatrixWorld(true);
    m.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.mesh = m;
    this.bones = bones;
    this.tilt.add(m);
    if (this.fur) {
      this.tilt.remove(this.fur);
      this.fur = null;
    }
    this.rest = e.J;
    this.hipY = e.J[0][1];
    const s = e.F.s * this.scale * (look.height || 1);
    this.mesh.scale.set(s * (look.build || 1), s, s * (look.build || 1));
    this.height = (e.J[4][1] + 0.32 * e.F.hd) * s;
    const w = this.wepSpec;
    this.weps = {};
    if (w) this.setWeapons(w.main, w.off);
  }
  detail(d, hq) {
    const e = this.body,
      near = d < 38;
    if (near !== this.nearV) {
      this.nearV = near;
      if (!near && !e.far) {
        LOD.q = 0.5;
        try {
          e.far = buildBody(this.look).geo;
        } finally {
          LOD.q = 1;
        }
      }
    }
    const g = near ? e.geo : e.far || e.geo;
    if (this.mesh.geometry !== g) this.mesh.geometry = g;
    const want = hq && d < 20 && (e.src || e.shell);
    if (want && !this.fur) {
      if (!e.shell) {
        e.shell = e.src.shells(9) || null;
        e.src = null;
      }
      if (e.shell) {
        const m = paintMat({ detail: 1, fur: 1, furL: 0.042 });
        m.userData.uFlash = this.mat.userData.uFlash;
        m.userData.uFade = this.mat.userData.uFade;
        const f = new THREE.SkinnedMesh(e.shell, m);
        f.bind(this.mesh.skeleton, new THREE.Matrix4());
        f.scale.copy(this.mesh.scale);
        f.frustumCulled = false;
        this.tilt.add(f);
        this.fur = f;
      }
    }
    if (this.fur) {
      this.fur.visible = !!want;
      this.fur.rotation.y = this.mesh.rotation.y;
    }
  }
  setWeapons(main, off) {
    this.wepSpec = { main, off };
    for (const k in this.weps) this.weps[k].removeFromParent();
    this.weps = {};
    const mk = (w, side) => {
      const m = new THREE.Mesh(weaponGeo(w.w, w.t), this.mat);
      m.castShadow = true;
      m.userData.w = w.w;
      this.weps[side] = m;
    };
    if (main) mk(main, 'R');
    if (off) mk(off, 'L');
    this.place();
  }
  place() {
    const k = this.body.F.k,
      f = lerp(1, k, 0.72) * 1.12;
    for (const s in this.weps) {
      const m = this.weps[s],
        w = m.userData.w,
        R = s === 'R';
      m.scale.set(1, 1, 1);
      m.scale.setScalar(clamp((1 / this.body.F.s) * lerp(1, k, 0.25), 0.85, 1.35));
      if (this.sheath) {
        this.bones[B.chest].add(m);
        const b = -0.15 * k - (this.body.cape ? 0.075 : 0.04);
        if (w === 'shield') {
          m.position.set(0, 0.02, b - 0.05);
          m.rotation.set(0, Math.PI, 0);
        } else if (w === 'dagger') {
          this.bones[B.hips].add(m);
          m.position.set((R ? -1 : 1) * 0.17 * k, 0.0, -0.06);
          m.rotation.set(Math.PI - 0.5, 0, 0);
        } else if (w === 'mace') {
          this.bones[B.hips].add(m);
          const q = Math.min(1, m.scale.x),
            a = 0.5;
          m.scale.setScalar(q);
          m.position.set(-0.2 * k - 0.07, 0.07 - 0.55 * q * Math.cos(a), 0.05 - 0.55 * q * Math.sin(a));
          m.rotation.set(a, Math.PI / 2, 0);
        } else if (w === 'bow') {
          m.position.set(0, 0.0, b - 0.03);
          m.rotation.set(0, 0, 0.6);
          m.rotation.y = Math.PI;
        } else if (w === 'staff' || w === 'spiritstaff') {
          m.position.set(0.02, 0.02, b - 0.02);
          m.rotation.set(0, 0, 0.55);
        } else if (w === 'greataxe') {
          m.position.set(0.16 * k, -0.46, b - 0.02);
          m.rotation.set(-0.04, 0, 0.5);
        } else {
          m.scale.setScalar(Math.min(1.12, m.scale.x));
          m.position.set(-0.2 * k, 0.3 + Math.max(0, 1 - this.body.F.leg) * 0.6, b - 0.01);
          m.rotation.set(0.05, 0, Math.PI + 0.56);
        }
      } else {
        const h = this.bones[R && w !== 'bow' ? B.handR : B.handL];
        h.add(m);
        const sx = R && w !== 'bow' ? -1 : 1;
        m.position.set(-sx * 0.03 * f, -0.115 * f, 0.005);
        if (w === 'bow') {
          m.rotation.set(Math.PI / 2, 0, 0);
          m.position.set(-sx * 0.02, -0.1 * f, 0);
          m.rotation.set(-Math.PI / 2, 0, 0);
        } else if (w === 'shield') {
          this.bones[B.foreL].add(m);
          m.position.set(0.075 * k, -0.14, 0);
          m.rotation.set(0, Math.PI / 2, 0);
          m.rotation.order = 'YXZ';
        } else
          m.rotation.set(
            Math.PI / 2 - (w === 'staff' || w === 'spiritstaff' ? 1.15 : 0.15),
            w === 'mace' ? Math.PI / 2 : 0,
            0,
          );
      }
    }
  }
  setSheath(v) {
    if (v !== this.sheath) {
      this.sheath = v;
      this.place();
    }
  }
  play(name, dur = 0.6) {
    if (!CLIP[name]) name = 'swing1';
    this.clip = { k: CLIP[name], t: 0, d: dur, n: name };
  }
  // legs that plant: each foot stands still on the ground while its half of the stride passes over it
  leg(S, u, D, duty, run, lift, hy, out) {
    const J = this.rest,
      T = J[B['thigh' + S]],
      K = J[B['shin' + S]],
      F = J[B['foot' + S]],
      a = Math.hypot(K[1] - T[1], K[2] - T[2]),
      b = Math.hypot(F[1] - K[1], F[2] - K[2]),
      L = a + b,
      h = T[1] - F[1];
    u -= Math.floor(u);
    let z,
      y = 0,
      toe;
    if (u < duty) {
      const q = u / duty;
      z = D * (0.42 - q);
      y = L * 0.17 * run * smooth(0.55, 1, q);
      toe = lerp(-0.16, 0, smooth(0, 0.25, q)) + (0.35 + 0.5 * run) * smooth(0.5, 1, q);
    } else {
      const q = (u - duty) / (1 - duty),
        e = q * q * (3 - 2 * q);
      z = D * (-0.58 + lerp(q, e, 0.75));
      y = L * 0.17 * run * (1 - smooth(0, 0.3, q)) + lift * L * Math.sin(Math.PI * Math.pow(q, 0.78));
      toe = lerp(0.35 + 0.5 * run, -0.16, smooth(0.1, 0.85, q));
    }
    const dy = -(h + hy) + y;
    let d = Math.hypot(z, dy);
    const mx = L * 0.998;
    if (d > mx) d = mx;
    d = Math.max(d, Math.abs(a - b) + 0.02);
    const al = Math.atan2(z, -dy),
      k = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)),
      th = al + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    out('thigh' + S, -th, 0, S === 'R' ? -0.035 : 0.035);
    out('shin' + S, k);
    out('foot' + S, clamp(th - k + toe, -0.9, 0.9));
  }
  // s: {speed, strafe, air, swim, ride, cast, stun, dead, sit, turn, combat, twist}
  update(dt, s) {
    this.t += dt;
    const t = this.t,
      P = this.pose,
      tg = {};
    const set = (b, x, y = 0, z = 0) => {
      tg[b] = [x, y, z];
    };
    const hunch = this.body.F.hunch || 0;
    const br = Math.sin(t * 1.7) * 0.025;
    let hy = 0,
      gait = 0;
    const ry = this.root.rotation.y,
      rl = this.ryL ?? ry;
    this.ryL = ry;
    let dr = (ry - rl) % 6.28318;
    if (dr > Math.PI) dr -= 6.28318;
    if (dr < -Math.PI) dr += 6.28318;
    this.tr = damp(this.tr || 0, clamp(dr / Math.max(dt, 0.004), -7, 7), 12, dt);
    if (this.airL && !s.air && !s.swim) this.land = 1;
    this.airT = s.air ? (this.airT || 0) + dt : 0;
    this.airL = s.air;
    this.land = Math.max(0, (this.land || 0) - dt * 4.2);
    const wide = this.body.F.k > 1.2 ? 0.16 : 0.08;
    const two = this.weps.R && !this.sheath && ['greatsword', 'greataxe'].includes(this.weps.R.userData.w),
      staff = this.weps.R && !this.sheath && /staff/.test(this.weps.R.userData.w);
    set('spine', hunch * 0.6 + br, 0, 0);
    set('chest', hunch * 0.5 + br * 0.6);
    set('neck', -hunch * 0.4);
    set('head', -hunch * 0.6 + br * 0.5, Math.sin(t * 0.43) * 0.1);
    set('armR', 0.06, 0, -wide - br);
    set('armL', 0.06, 0, wide + br);
    set('foreR', -0.22);
    set('foreL', -0.22);
    set('thighR', -0.03, 0, -0.05);
    set('thighL', 0.03, 0, 0.05);
    set('shinR', 0.06);
    set('shinL', 0.02);
    set('footR', 0);
    set('footL', 0);
    set('handR', 0);
    set('handL', 0);
    set('hips', 0);
    if (!this.sheath && !s.combat && !two && !staff && this.weps.R && this.weps.R.userData.w !== 'bow') {
      set('foreR', -0.62);
    }
    if (two && !s.combat) {
      set('armR', -0.3, 0, -0.12);
      set('foreR', -1.05);
      set('armL', -0.5, 0, -0.36);
      set('foreL', -1.05);
    }
    if (!this.sheath && s.combat) {
      set('armR', two ? -0.55 : -0.35, 0, -0.12);
      set('foreR', two ? -0.95 : -0.85);
      set('armL', two ? -0.7 : -0.3, 0, two ? -0.45 : 0.2);
      set('foreL', two ? -1.0 : -0.8);
      set('spine', hunch * 0.6 + 0.1 + br, two ? 0.15 : 0.3, 0);
      set('head', -hunch * 0.6 - 0.05, two ? -0.12 : -0.25);
      set('thighR', -0.2, 0, -0.1);
      set('shinR', 0.35);
      set('thighL', 0.16, 0, 0.1);
      set('shinL', 0.25);
      hy -= 0.035;
      if (staff) {
        set('armR', -0.75, 0, -0.25);
        set('foreR', -0.9);
      }
    }
    const sp = Math.abs(s.speed || 0),
      mv = Math.max(sp, Math.abs(s.strafe || 0));
    if (s.dead) {
      // The collapse is posed by the death animation.
    } else if (s.ride) {
      set('thighR', -1.35, 0, -0.5);
      set('thighL', -1.35, 0, 0.5);
      set('shinR', 1.25);
      set('shinL', 1.25);
      const b = Math.sin((s.rp || 0) * 2) * Math.min(1, mv / 8);
      set('spine', 0.12 + b * 0.05);
      set('armR', -0.65, 0, -0.1);
      set('armL', -0.65, 0, 0.1);
      set('foreR', -0.75);
      set('foreL', -0.75);
    } else if (s.swim) {
      const p = t * (mv > 0.5 ? 4.2 : 2.2);
      this.lean = damp(this.lean, mv > 0.5 ? 1.25 : 0.35, 5, dt);
      set('armR', -2.2 + Math.sin(p) * 0.9, 0, -0.5);
      set('armL', -2.2 + Math.sin(p) * 0.9, 0, 0.5);
      set('thighR', Math.sin(p * 1.6) * 0.4, 0, -0.1);
      set('thighL', -Math.sin(p * 1.6) * 0.4, 0, 0.1);
      set('shinR', 0.4);
      set('shinL', 0.4);
      set('head', mv > 0.5 ? -0.9 : -0.2);
    } else if (s.air) {
      const f = s.rise ? 0 : smooth(0, 0.35, this.airT - 0.3),
        w = Math.sin(t * 11) * 0.25 * smooth(0.9, 1.6, this.airT);
      set('thighR', lerp(-1.05, -0.42, f), 0, -0.08);
      set('shinR', lerp(1.35, 0.55, f));
      set('thighL', lerp(0.12, -0.18, f), 0, 0.08);
      set('shinL', lerp(0.95, 0.42, f));
      set('footR', lerp(0.55, 0.15, f));
      set('footL', lerp(0.7, 0.25, f));
      set('armR', lerp(-0.55, -0.3, f) + w, 0, lerp(-0.45, -1.05, f));
      set('armL', lerp(0.35, -0.3, f) - w, 0, lerp(0.45, 1.05, f));
      set('foreR', lerp(-1.05, -0.55, f));
      set('foreL', lerp(-0.9, -0.55, f));
      set('spine', hunch * 0.6 + lerp(0.05, 0.16, f));
      set('head', -hunch * 0.6 + lerp(-0.05, 0.12, f));
    } else if (mv > 0.3) {
      const back = (s.speed || 0) < -0.1,
        S = this.mesh.scale.y,
        v = mv / S,
        run = smooth(2.2, 5.5, mv) * (back ? 0.35 : 1),
        J = this.rest,
        L = J[B.thighR][1] - J[B.footR][1],
        duty = lerp(0.6, 0.265, run),
        D = L * lerp(0.85, 1.12, run),
        Tc = D / (v * duty);
      gait = 1;
      this.phase = ((this.phase || 0) + (dt / Tc) * (back ? -1 : 1)) % 1;
      if (this.phase < 0) this.phase += 1;
      const u = this.phase,
        c = Math.cos(u * 6.28318),
        c2 = Math.cos((u - duty / 2) * 12.56637);
      hy = -L * lerp(0.04, 0.072, run) - c2 * L * lerp(0.012, 0.042, run) - this.land * L * 0.1;
      const lift = lerp(0.13, 0.42, run);
      this.leg('R', u, D, duty, run, lift, hy, set);
      this.leg('L', u + 0.5, D, duty, run, lift, hy, set);
      const cb = !this.sheath && s.combat ? 0.55 : 1,
        aA = lerp(0.36, 0.7, run) * cb,
        el = lerp(0.28, 1.5, run);
      if (cb === 1 || !two) {
        set('armR', c * aA + 0.08 * run, 0, -wide - 0.1 * run);
        set('foreR', -el + Math.min(0, c) * 0.35 * run);
      }
      set('armL', -c * aA + 0.08 * run + (two && cb < 1 ? -0.7 : 0), 0, two && cb < 1 ? -0.4 : wide + 0.1 * run);
      set('foreL', -el - Math.max(0, c) * 0.35 * run);
      const tw = c * lerp(0.06, 0.15, run);
      set('hips', 0.05 * run * (back ? -1 : 1), tw * -1, Math.sin(u * 6.28318) * 0.035);
      set('spine', hunch * 0.6 + (back ? -0.05 : lerp(0.03, 0.15, run)), tw * 1.2, 0);
      set('chest', hunch * 0.5 + 0.03 * run, tw * 0.9, 0);
      set('head', -hunch * 0.6 - 0.12 * run, -tw * 1.1);
    } else if (Math.abs(this.tr) > 0.7 && !s.sit && !s.stun) {
      // small steps while turning on the spot
      const J = this.rest,
        L = J[B.thighR][1] - J[B.footR][1],
        g = Math.sign(this.tr);
      gait = 1;
      this.phase = ((this.phase || 0) + dt * 1.9) % 1;
      hy = -L * 0.035;
      this.leg('R', this.phase, L * 0.1, 0.55, 0, 0.11, hy, set);
      this.leg('L', this.phase + 0.5, L * 0.1, 0.55, 0, 0.11, hy, set);
      set('hips', 0, -g * 0.1);
      set('spine', hunch * 0.6 + 0.03, g * 0.14);
      set('head', -hunch * 0.6, g * 0.22);
    } else if (this.land > 0.02) {
      const J = this.rest,
        L = J[B.thighR][1] - J[B.footR][1],
        k = Math.sin(Math.min(1, this.land * 1.15) * Math.PI);
      gait = 1;
      hy = -L * 0.2 * k;
      this.leg('R', 0.2, L * 0.12, 0.6, 0, 0, hy, set);
      this.leg('L', 0.28, L * 0.12, 0.6, 0, 0, hy, set);
      set('spine', hunch * 0.6 + 0.3 * k);
      set('head', -hunch * 0.6 - 0.18 * k);
      set('armR', 0.25 * k, 0, -wide - 0.4 * k);
      set('armL', 0.25 * k, 0, wide + 0.4 * k);
    }
    if (s.twist && !s.dead && !s.ride) {
      const w = -s.twist,
        add = (b, k) => {
          const q = tg[b] || (tg[b] = [0, 0, 0]);
          q[1] += w * k;
        };
      add('spine', 0.34);
      add('chest', 0.22);
      add('head', 0.3);
    }
    if (this.rest.length > 20) {
      const fl = s.air ? 1 : 0,
        m = Math.min(1, mv / 7),
        beat = Math.sin(t * 9) * 0.4 * (s.rise ? 1.4 : 0.35);
      this.wo = damp(this.wo || 0, fl, fl ? 9 : 5, dt);
      const o = this.wo,
        idle = Math.sin(t * 1.3) * 0.03 + m * 0.1;
      for (const [S, q] of [
        ['R', -1],
        ['L', 1],
      ]) {
        const Z = (n, shut, open, yy = 0) => set(n, 0, q * yy, q * lerp(shut, open, o));
        Z('w' + S, 0.92 + idle, 0.15 + beat, lerp(0.42 + m * 0.15, 0.15, o));
        Z('w' + S + '2', -2.3 - idle, beat * 0.5);
        Z('w' + S + 's', -0.86, 0);
        Z('w' + S + 'p', 0.92, 0);
        Z('w' + S + 'q', 0.3, 0);
      }
    }
    if (s.sit) {
      set('thighR', -1.5, 0, -0.35);
      set('thighL', -1.5, 0, 0.35);
      set('shinR', 1.9);
      set('shinL', 1.9);
      set('armR', -0.5, 0, 0.1);
      set('armL', -0.5, 0, -0.1);
      set('foreR', -0.9);
      set('foreL', -0.9);
      hy = -this.hipY * 0.72;
    }
    if (s.cast && !this.clip) {
      const c = Math.sin(t * 7) * 0.06;
      if (this.weps.R?.userData.w === 'bow') {
        set('armL', -1.5, 0.25);
        set('foreL', 0);
        set('armR', -1.45, 0.75 * Math.min(1, s.castT || 0));
        set('foreR', -1.4 - 0.7 * Math.min(1, s.castT || 0));
        set('spine', 0, -0.6);
        set('head', 0, 0.55);
      } else {
        set('armR', -1.25 + c, 0.1, -0.35);
        set('foreR', -0.75 - c);
        set('armL', -1.25 - c, -0.1, 0.35);
        set('foreL', -0.75 + c);
        set('spine', -0.06);
      }
    }
    if (s.channel && !this.clip) {
      set('armR', -1.5, 0.1);
      set('foreR', -0.1);
      set('armL', -1.5, -0.1);
      set('foreL', -0.1);
    }
    if (s.stun) {
      set('head', 0.45, Math.sin(t * 3) * 0.3);
      set('spine', 0.3, 0, Math.sin(t * 3) * 0.1);
      set('armR', 0.1, 0, -0.05);
      set('armL', 0.1, 0, 0.05);
    }
    let layer = 0;
    if (this.clip) {
      const c = this.clip;
      c.t += dt;
      const u = c.t / c.d;
      if (u >= 1) this.clip = null;
      else {
        let i = 0;
        while (i < c.k.length - 2 && u > c.k[i + 1][0]) i++;
        const [t0, a] = c.k[i],
          [t1, b] = c.k[i + 1],
          f = smooth(0, 1, clamp((u - t0) / (t1 - t0)));
        for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) {
          const base = tg[q] || ZERO,
            x = a[q] || base,
            z = b[q] || base;
          tg[q] = [0, 1, 2].map(n => lerp(x[n], z[n], f));
        }
        layer = 1;
      }
    }
    this.dead = damp(this.dead, s.dead ? 1 : 0, s.dead ? 5 : 20, dt);
    if (this.dead > 0.01) {
      const d = this.dead;
      const mixd = {
        spine: [-0.1, 0.1, 0.1],
        head: [-0.2, 0.6, 0],
        armR: [-0.3, 0, -1.1],
        armL: [-0.2, 0, 0.9],
        foreR: [-0.5, 0, 0],
        foreL: [-0.3, 0, 0],
        thighR: [-0.35, 0, -0.2],
        shinR: [0.7, 0, 0],
        thighL: [0.05, 0, 0.15],
        shinL: [0.15, 0, 0],
        hips: [0, 0, 0],
      };
      for (const q in mixd) tg[q] = (tg[q] || ZERO).map((v, i) => lerp(v, mixd[q][i], d));
    }
    if (!s.swim) this.lean = damp(this.lean, 0, 8, dt);
    this.gw = gait ? Math.min(1, (this.gw || 0) + dt * 6) : 0;
    const kb = 1 - Math.exp(-dt * (layer ? 26 : 14)),
      kg = Math.max(1 - Math.exp(-dt * 18), this.gw * this.gw);
    for (const q in tg) {
      const kf = gait && (!layer || /thigh|shin|foot|hips/.test(q)) ? kg : kb,
        p = P[q] || (P[q] = tg[q].slice()),
        v = tg[q];
      for (let i = 0; i < 3; i++) p[i] += (v[i] - p[i]) * kf;
      this.bones[B[q]].rotation.set(p[0], p[1], p[2]);
    }
    this.hy = lerp(this.hy || 0, hy, gait ? kg : 1 - Math.exp(-dt * 14));
    this.bones[0].position.y = this.hipY + this.hy;
    this.roll = damp(this.roll || 0, s.dead || s.swim ? 0 : -clamp(this.tr * mv * 0.0062, -0.17, 0.17), 7, dt);
    this.tilt.rotation.z = this.roll;
    const S = this.mesh.scale.y;
    this.tilt.rotation.x = this.lean - ((this.dead * Math.PI) / 2) * 0.97;
    this.tilt.position.y = this.dead * 0.16 * S * this.body.F.k + (this.lean > 0.02 ? this.lean * 0.55 : 0);
    this.tilt.position.z = this.dead * 0.75 * S * -0 - this.lean * 0.8;
    if (staff && this.dead < 0.01) {
      const g = b => P[b]?.[0] || 0;
      this.weps.R.rotation.x = clamp(0.12 - g('spine') - g('chest') - g('armR') - g('foreR') - this.lean, 0.3, 1.9);
    } // a held staff stays upright whatever the arm does
    if (this.body.cape) {
      const f = clamp((mv / 8) * ((s.speed || 0) < -0.1 ? 0.1 : 1) + (s.air ? 0.5 : 0)),
        wv = Math.sin(t * 5.5) * 0.07 * (0.25 + f),
        base = s.ride ? 0.5 : 0;
      this.capeF = damp(this.capeF || 0, f, 5, dt);
      const c = this.capeF,
        sit = s.sit ? 1.1 : 0;
      this.bones[17].rotation.set(c * 0.4 + wv + base + 0.02, 0, Math.sin(t * 2.3) * 0.02);
      this.bones[18].rotation.set(c * 0.24 + Math.sin(t * 5.5 - 1) * 0.09 * (0.25 + c) - sit * 0, 0, 0);
      this.bones[19].rotation.set(c * 0.1 + Math.sin(t * 5.5 - 2) * 0.13 * (0.2 + c), 0, 0);
    }
  }
  flash(r, g, b, a) {
    this.mat.userData.uFlash.value.set(r, g, b, a);
  }
  fade(v) {
    this.mat.userData.uFade.value = v;
  }
  boneWorld(name, out) {
    return this.bones[B[name]].getWorldPosition(out);
  }
  dispose() {
    this.body.refs--;
    this.root.removeFromParent();
    this.mat.dispose();
    this.mesh.skeleton.dispose();
  }
}
