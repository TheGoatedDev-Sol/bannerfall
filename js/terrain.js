// The land: height field, zones, roads, ground painting, water, sky, grass and the painted map.
import * as THREE from 'three';
import { ZONES, PLACES, MOBS, ZI, HOLDS } from './data.js';
import { clamp, lerp, smooth, fbm, noise, ridge, RNG } from './util.js';
import { grassTile, dirtTile, rockTile, tuftCard, flowerCard, shared } from './paint.js';

export const SIZE = 1440,
  N = 401,
  STEP = SIZE / (N - 1),
  HALF = SIZE / 2,
  RING = 400;
const rad = d => (d * Math.PI) / 180;
export const CENTER = ZONES.map(z =>
  z.ang === null ? [0, 0] : [Math.cos(rad(z.ang)) * RING, Math.sin(rad(z.ang)) * RING],
);
export function toWorld(zone, p) {
  const i = typeof zone === 'string' ? ZI[zone] : zone,
    z = ZONES[i];
  if (z.ang === null) return [p[0], p[1]];
  const c = Math.cos(rad(z.ang)),
    s = Math.sin(rad(z.ang)),
    C = CENTER[i];
  return [C[0] + p[0] * c - p[1] * s, C[1] + p[0] * s + p[1] * c];
}
export const TOWN = {};
for (const k in PLACES) TOWN[k] = toWorld(k, PLACES[k].town);
export const FIELD = {
  camp: [0, 168],
  beacons: [
    ['Crown Beacon', 92, -40],
    ['Ash Beacon', -84, -52],
    ['Thorn Beacon', -6, 86],
  ],
};
export const ARENA = toWorld('amber', PLACES.amber.arena);

const H = new Float32Array(N * N),
  RD = new Float32Array(N * N).fill(60),
  SLOPE = new Float32Array(N * N);
const wt = new Float32Array(7);
export function zoneWeights(x, z, out = wt) {
  const wx = x + (fbm(x * 0.012 + 40, z * 0.012) - 0.5) * 70,
    wz = z + (fbm(x * 0.012, z * 0.012 + 90) - 0.5) * 70;
  let m1 = 1e9,
    m2 = 1e9,
    a = 0,
    b = 0;
  const d = zoneWeights.d;
  for (let i = 0; i < 7; i++) {
    d[i] = Math.hypot(wx - CENTER[i][0], wz - CENTER[i][1]);
    if (d[i] < m1) {
      m2 = m1;
      b = a;
      m1 = d[i];
      a = i;
    } else if (d[i] < m2) {
      m2 = d[i];
      b = i;
    }
  }
  let t = 0;
  for (let i = 0; i < 7; i++) {
    const v = Math.max(0, 1 - (d[i] - m1) / 34);
    out[i] = v * v;
    t += out[i];
  }
  for (let i = 0; i < 7; i++) out[i] /= t;
  zoneWeights.edge = m2 - m1;
  zoneWeights.a = a;
  zoneWeights.b = b;
  return out;
}
zoneWeights.d = new Float32Array(7);
export const zoneAt = (x, z) => {
  let b = 0,
    m = 1e9;
  for (let i = 0; i < 7; i++) {
    const wx = x + (fbm(x * 0.012 + 40, z * 0.012) - 0.5) * 70,
      wz = z + (fbm(x * 0.012, z * 0.012 + 90) - 0.5) * 70,
      d = Math.hypot(wx - CENTER[i][0], wz - CENTER[i][1]);
    if (d < m) {
      m = d;
      b = i;
    }
  }
  return b;
};

// ---- roads
export const ROADS = [],
  HOLD = {};
const spur = [];
(function () {
  const add = pts => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.ceil(L / 4),
        nx = -(b[1] - a[1]) / L,
        nz = (b[0] - a[0]) / L;
      for (let k = 0; k < n; k++) {
        const t = k / n,
          x = lerp(a[0], b[0], t),
          z = lerp(a[1], b[1], t),
          w = (fbm(x * 0.02 + 7, z * 0.02 + 3, 2) - 0.5) * 44 * Math.sin(Math.PI * t);
        out.push([x + nx * w, z + nz * w]);
      }
    }
    out.push(pts[pts.length - 1]);
    ROADS.push(out);
  };
  const at = (deg, r) => [Math.cos(rad(deg)) * r, Math.sin(rad(deg)) * r];
  for (const id in PLACES) {
    const z = ZONES[ZI[id]],
      T = TOWN[id];
    if (id !== 'vale') add([at(z.ang - 30, RING), toWorld(id, [0, -110]), T]);
    if (id !== 'cinder') add([T, toWorld(id, [0, 110]), at(z.ang + 30, RING)]);
    add([T, at(z.ang, 235), at(z.ang, 120)]);
    add([
      T,
      toWorld(
        id,
        PLACES[id].giant.p.map(v => v * 0.8),
      ),
      toWorld(id, PLACES[id].lair),
    ]);
  }
  add([toWorld('amber', [0, 60]), ARENA]);
  const c = [];
  for (let k = 0; k <= 12; k++) c.push(at(k * 30, 120));
  add(c);
  // a trodden path from the nearest road to every goblin and thug den. The way in faces it, unless the place looks out on water
  for (const id in HOLDS) {
    const h = HOLDS[id],
      [x, z] = toWorld(id, h.p);
    let b = null,
      bd = 1e9;
    for (const r of ROADS)
      for (const p of r) {
        const d = Math.hypot(p[0] - x, p[1] - z);
        if (d < bd) {
          bd = d;
          b = p;
        }
      }
    let g = Math.atan2(b[0] - x, b[1] - z);
    if (h.face) {
      const f = toWorld(id, [h.p[0] + h.face[0], h.p[1] + h.face[1]]);
      g = Math.atan2(f[0] - x, f[1] - z);
    }
    HOLD[id] = { x, z, g, R: h.R, at: (t, r) => [x + Math.sin(g + t) * r, z + Math.cos(g + t) * r] };
    spur.push([b, HOLD[id].at(0, h.R + 12), HOLD[id].at(0, h.R * 0.55)]);
  }
  for (const [a, m, e] of spur) {
    const out = [],
      n = Math.ceil(Math.hypot(a[0] - m[0], a[1] - m[1]) / 3);
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        w = Math.sin(t * Math.PI) * 3.4 * Math.sin(t * 5 + a[0]);
      out.push([lerp(a[0], m[0], t) + w, lerp(a[1], m[1], t) - w]);
    }
    for (let k = 1; k <= 8; k++) out.push([lerp(m[0], e[0], k / 8), lerp(m[1], e[1], k / 8)]);
    ROADS.push(out);
  }
})();
// ---- features that need level ground: [x, z, inner, outer]
export const FLAT = [];
for (const id in PLACES) {
  const p = PLACES[id];
  FLAT.push(
    [...TOWN[id], 40, 70, 'town'],
    [...toWorld(id, p.lair), 24, 46],
    [...toWorld(id, p.yard), 8, 22],
    [...toWorld(id, p.giant.p), 18, 40],
  );
  for (const k in p.objs) for (const o of p.objs[k]) FLAT.push([...toWorld(id, o), 4, 16]);
}
FLAT.push([...ARENA, 24, 42], [...FIELD.camp, 14, 30], [0, 0, 26, 50]);
for (const b of FIELD.beacons) FLAT.push([b[1], b[2], 10, 26]);
for (const id in HOLDS) {
  const h = HOLD[id];
  FLAT.push([h.x, h.z, h.R + (id === 'moor' ? -3 : 3), h.R + (id === 'moor' ? 9 : 26), 'hold']);
}
const CAMPS = [];
for (const id in MOBS) for (const a of MOBS[id].at) CAMPS.push([...toWorld(MOBS[id].z, a), a[2] || 20]);
const LAKES = [];
for (const id in PLACES) for (const l of PLACES[id].lakes) LAKES.push([...toWorld(id, l), l[2]]);

const BASE = {
  field: (x, z) => 6 + fbm(x * 0.02, z * 0.02) * 7 - 5 * smooth(0.6, 0.85, noise(x * 0.045, z * 0.045)),
  vale: (x, z) => 3 + fbm(x * 0.009, z * 0.009) * 17 + fbm(x * 0.04, z * 0.04, 2) * 2,
  gloam: (x, z) => 3 + fbm(x * 0.013, z * 0.013) * 18 + ridge(x * 0.02, z * 0.02, 2) * 4,
  amber: (x, z) => 9 + fbm(x * 0.007, z * 0.007) * 12,
  moor: (x, z) => -1.9 + fbm(x * 0.022, z * 0.022) * 5.6,
  frost: (x, z) => 13 + fbm(x * 0.01, z * 0.01) * 26 + ridge(x * 0.016, z * 0.016, 3) * 12,
  cinder: (x, z) => 5 + fbm(x * 0.012, z * 0.012) * 13 + ridge(x * 0.022, z * 0.022, 3) * 8,
};
const DETAIL = {
  field: 0,
  vale: 0,
  gloam: 0,
  amber: (x, z) =>
    24 * smooth(0.63, 0.67, fbm(x * 0.013 + 50, z * 0.013, 3)) +
    12 * smooth(0.7, 0.73, fbm(x * 0.013 + 50, z * 0.013, 3)),
  moor: 0,
  frost: (x, z) => 26 * smooth(0.55, 0.85, ridge(x * 0.012 + 9, z * 0.012, 3)),
  cinder: (x, z) => 20 * smooth(0.62, 0.74, fbm(x * 0.017 + 20, z * 0.017 + 8, 3)),
};
const flatH = FLAT.map(f => {
  let v = 0;
  const w = zoneWeights(f[0], f[1], new Float32Array(7));
  for (let i = 0; i < 7; i++) if (w[i] > 0) v += w[i] * BASE[ZONES[i].id](f[0], f[1]);
  return Math.max(v, f[4] === 'town' ? 3.2 : 1.1);
});

function rawHeight(x, z, rdist) {
  const w = zoneWeights(x, z),
    edge = zoneWeights.edge,
    a = zoneWeights.a,
    b = zoneWeights.b;
  let h = 0,
    det = 0;
  for (let i = 0; i < 7; i++)
    if (w[i] > 0.001) {
      const id = ZONES[i].id;
      h += w[i] * BASE[id](x, z);
      if (DETAIL[id]) det += w[i] * DETAIL[id](x, z);
    }
  let open = smooth(12, 42, rdist);
  for (const f of FLAT) {
    const d = Math.hypot(x - f[0], z - f[1]);
    if (d < f[3] + 14) open = Math.min(open, smooth(f[2] + 4, f[3] + 14, d));
  }
  for (const c of CAMPS) {
    const d = Math.hypot(x - c[0], z - c[1]);
    if (d < c[2] + 24) open = Math.min(open, smooth(c[2], c[2] + 24, d));
  }
  const r = Math.hypot(x, z),
    rough = 0.55 + 0.75 * ridge(x * 0.02, z * 0.02, 3);
  const wall = (a && b ? 46 : 24) * smooth(58, 6, edge) * rough;
  h += (det + wall) * open;
  h += smooth(592, 690, r) * 105 * (0.5 + 0.8 * ridge(x * 0.011, z * 0.011, 4));
  for (const l of LAKES) {
    const d = Math.hypot(x - l[0], z - l[1]) + (noise(x * 0.05, z * 0.05) - 0.5) * 14;
    const cap = 1.5 + Math.max(0, d - l[2]) * 0.62;
    if (h > cap - 4) {
      const k = clamp(0.5 + (h - cap) / 8);
      h = lerp(h, cap, k) - k * (1 - k) * 4;
    }
    if (d < l[2]) h = lerp(h, -4.5, smooth(l[2], l[2] * 0.55, d));
  }
  FLAT.forEach((f, i) => {
    const d = Math.hypot(x - f[0], z - f[1]);
    if (d < f[3]) h = lerp(h, flatH[i], smooth(f[3], f[2], d));
  });
  if (rdist < 10 && h < 0.7) h = lerp(0.7, h, smooth(5, 10, rdist));
  return h;
}
const gi = v => clamp((v + HALF) / STEP, 0, N - 1.001);
function sample(A, x, z) {
  const gx = gi(x),
    gz = gi(z),
    i = gx | 0,
    j = gz | 0,
    fx = gx - i,
    fz = gz - j,
    k = j * N + i;
  return fx + fz <= 1
    ? A[k] + (A[k + 1] - A[k]) * fx + (A[k + N] - A[k]) * fz
    : A[k + N + 1] + (A[k + N] - A[k + N + 1]) * (1 - fx) + (A[k + 1] - A[k + N + 1]) * (1 - fz);
}
export const height = (x, z) => sample(H, x, z);
export const roadDist = (x, z) => sample(RD, x, z);
export const slopeAt = (x, z) => sample(SLOPE, x, z);
export function normalAt(x, z, out) {
  const e = 1.5;
  return out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();
}

// ---- colliders: circles {x,z,r} and turned boxes {x,z,hw,hd,c,s}
const CELL = 16,
  grid = new Map();
const key = (i, j) => i * 4096 + j;
export function addCollider(o) {
  const R = o.r ?? Math.hypot(o.hw, o.hd);
  if (o.hw) {
    o.c = Math.cos(o.a || 0);
    o.s = Math.sin(o.a || 0);
  }
  const top = o.top ?? 1e9;
  o.top = top;
  for (let i = Math.floor((o.x - R + HALF) / CELL); i <= Math.floor((o.x + R + HALF) / CELL); i++)
    for (let j = Math.floor((o.z - R + HALF) / CELL); j <= Math.floor((o.z + R + HALF) / CELL); j++) {
      const k = key(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
  return o;
}
export function collide(p, r, y = -1e9) {
  const l = grid.get(key(Math.floor((p.x + HALF) / CELL), Math.floor((p.z + HALF) / CELL)));
  if (!l) return false;
  let hit = false;
  for (const o of l) {
    if (y > o.top) continue;
    const dx = p.x - o.x,
      dz = p.z - o.z;
    if (o.r) {
      const d = Math.hypot(dx, dz),
        m = o.r + r;
      if (d < m) {
        hit = true;
        const k = d > 1e-4 ? m / d : 0;
        p.x = o.x + (d > 1e-4 ? dx * k : m);
        p.z = o.z + dz * k;
      }
    } else {
      const lx = dx * o.c - dz * o.s,
        lz = dx * o.s + dz * o.c,
        px = o.hw + r - Math.abs(lx),
        pz = o.hd + r - Math.abs(lz);
      if (px > 0 && pz > 0) {
        hit = true;
        let nx = lx,
          nz = lz;
        if (px < pz) nx = Math.sign(lx || 1) * (o.hw + r);
        else nz = Math.sign(lz || 1) * (o.hd + r);
        p.x = o.x + nx * o.c + nz * o.s;
        p.z = o.z - nx * o.s + nz * o.c;
      }
    }
  }
  return hit;
}
export function lineBlocked(ax, az, bx, bz, ay, by) {
  // camera and sight against ground and houses
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
  for (let k = 1; k < n; k++) {
    const t = k / n,
      x = lerp(ax, bx, t),
      z = lerp(az, bz, t),
      y = lerp(ay, by, t);
    if (height(x, z) > y - 0.25) return t;
    const l = grid.get(key(Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL)));
    if (l)
      for (const o of l)
        if (o.cam && y < o.top) {
          const dx = x - o.x,
            dz = z - o.z;
          if (
            o.r
              ? Math.hypot(dx, dz) < o.r
              : Math.abs(dx * o.c - dz * o.s) < o.hw && Math.abs(dx * o.s + dz * o.c) < o.hd
          )
            return t;
        }
  }
  return 0;
}

const col = h => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
const ZC = ZONES.map(z => ({ g: col(z.grass), d: col(z.dirt), r: col(z.rock), w: col(z.water), t: col(z.tuft) }));
export let mapCanvas = null;
let groundTex;
const pause = () => new Promise(r => setTimeout(r, 0));

function gradeRoads() {
  // cut and fill so that no road is steeper than a cart could climb
  const W = new Float32Array(N * N),
    M = new Float32Array(N * N),
    T = new Float32Array(N * N);
  for (const r of ROADS) {
    const p = r.map(q => Math.max(0.7, height(q[0], q[1]))),
      L = r.map((q, i) => (i ? Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) : 0));
    for (let n = 0; n < 400; n++) {
      let worst = 0;
      for (let i = 1; i < p.length; i++) {
        const d = p[i] - p[i - 1],
          over = Math.abs(d) - L[i] * 0.5;
        if (over > 0.01) {
          const k = over * 0.5 * Math.sign(d);
          p[i] -= k;
          p[i - 1] += k;
          worst = Math.max(worst, over);
        }
      }
      if (!worst) break;
    }
    for (let i = 1; i < r.length; i++)
      for (let s = 0; s < 3; s++) {
        const t = s / 3,
          x = lerp(r[i - 1][0], r[i][0], t),
          z = lerp(r[i - 1][1], r[i][1], t),
          h = lerp(p[i - 1], p[i], t),
          ci = Math.round((x + HALF) / STEP),
          cj = Math.round((z + HALF) / STEP);
        for (let b = Math.max(0, cj - 4); b <= Math.min(N - 1, cj + 4); b++)
          for (let a = Math.max(0, ci - 4); a <= Math.min(N - 1, ci + 4); a++) {
            const d = Math.hypot(a * STEP - HALF - x, b * STEP - HALF - z),
              w = smooth(14, 4.5, d);
            if (w <= 0) continue;
            const k = b * N + a,
              q = (w * w * w * w) / (0.5 + d);
            W[k] += q;
            T[k] += q * h;
            if (w > M[k]) M[k] = w;
          }
      }
  }
  for (let k = 0; k < N * N; k++) if (W[k] > 0) H[k] = lerp(H[k], T[k] / W[k], M[k]);
}
export async function buildTerrain(scene, tick) {
  for (const r of ROADS)
    for (const p of r) {
      const ci = Math.round((p[0] + HALF) / STEP),
        cj = Math.round((p[1] + HALF) / STEP),
        R = 15;
      for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++)
        for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
          const d = Math.hypot(i * STEP - HALF - p[0], j * STEP - HALF - p[1]),
            k = j * N + i;
          if (d < RD[k]) RD[k] = d;
        }
    }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) H[j * N + i] = rawHeight(i * STEP - HALF, j * STEP - HALF, RD[j * N + i]);
    if (j % 20 === 0) {
      tick((j / N) * 0.6);
      await pause();
    }
  }
  for (let n = 0; n < 4; n++) gradeRoads();
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = H[j * N + Math.max(0, i - 1)],
        b = H[j * N + Math.min(N - 1, i + 1)],
        c = H[Math.max(0, j - 1) * N + i],
        d = H[Math.min(N - 1, j + 1) * N + i];
      SLOPE[j * N + i] = Math.hypot(b - a, d - c) / (2 * STEP);
    }
  tick(0.65);
  await pause();
  // vertex data
  const G = new Float32Array(N * N * 3),
    D = new Float32Array(N * N * 3),
    R = new Float32Array(N * N * 3),
    S = new Float32Array(N * N * 3),
    w = new Float32Array(7),
    T = new Float32Array(N * N * 3);
  groundTex = T;
  const img = new ImageData(N, N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i,
        x = i * STEP - HALF,
        z = j * STEP - HALF;
      zoneWeights(x, z, w);
      const v = 0.82 + 0.36 * fbm(x * 0.03, z * 0.03, 3),
        warm = noise(x * 0.02 + 4, z * 0.02);
      for (let q = 0; q < 7; q++)
        if (w[q] > 0.001)
          for (let c = 0; c < 3; c++) {
            G[k * 3 + c] += w[q] * ZC[q].g[c] * v * (c === 0 ? 0.85 + 0.4 * warm : 1);
            D[k * 3 + c] += w[q] * ZC[q].d[c];
            R[k * 3 + c] += w[q] * ZC[q].r[c];
            T[k * 3 + c] += w[q] * ZC[q].t[c];
          }
      let dirt = smooth(5.2, 2, RD[k] + (noise(x * 0.2, z * 0.2) - 0.5) * 3);
      for (const i in HOLD) {
        const h = HOLD[i],
          d = Math.hypot(x - h.x, z - h.z);
        if (d < h.R + 9)
          dirt = Math.max(dirt, 0.92 * smooth(h.R + 3, h.R * 0.72, d + (noise(x * 0.16, z * 0.16) - 0.5) * 9));
      }
      for (const f of FLAT)
        if (f[4] === 'town') {
          const d = Math.hypot(x - f[0], z - f[1]);
          if (d < 44) dirt = Math.max(dirt, 0.75 * smooth(34, 10, d + (noise(x * 0.13, z * 0.13) - 0.5) * 18));
        }
      dirt = Math.max(
        dirt,
        smooth(1.1, -0.2, H[k]) * 0.85,
        0.8 * smooth(24, 18, Math.hypot(x - ARENA[0], z - ARENA[1])),
        w[0] * smooth(0.55, 0.75, noise(x * 0.05 + 3, z * 0.05)) * 0.8,
      );
      S[k * 3] = dirt;
      S[k * 3 + 1] = smooth(0.62, 1.05, SLOPE[k] + (noise(x * 0.1, z * 0.1) - 0.5) * 0.25);
      S[k * 3 + 2] = w[ZI.cinder];
      // painted map
      const light = clamp(
        1 + ((H[j * N + Math.max(0, i - 1)] - H[k]) * 0.16 + (H[Math.max(0, j - 1) * N + i] - H[k]) * 0.16),
        0.45,
        1.6,
      );
      let c = [0, 1, 2].map(
        c =>
          lerp(lerp(G[k * 3 + c], D[k * 3 + c] * 1.25, smooth(6.5, 3.5, RD[k])), R[k * 3 + c], S[k * 3 + 1] * 0.8) *
          light,
      );
      if (H[k] < 0) {
        const q = w.indexOf(Math.max(...w));
        c = ZC[q].w.map(v => v * (0.9 + H[k] * 0.06));
      }
      const e = smooth(700, 640, Math.hypot(x, z));
      for (let c2 = 0; c2 < 3; c2++) img.data[k * 4 + c2] = 255 * Math.pow(clamp(lerp(0.32, c[c2], e)), 1 / 2.2);
      img.data[k * 4 + 3] = 255 * smooth(716, 690, Math.hypot(x, z));
    }
    if (j % 40 === 0) {
      tick(0.65 + (j / N) * 0.2);
      await pause();
    }
  }
  mapCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = N;
  mapCanvas.getContext('2d').putImageData(img, 0, 0);
  const mat = groundMaterial();
  const CH = 40,
    group = new THREE.Group();
  const nv = new THREE.Vector3();
  for (let cj = 0; cj < N - 1; cj += CH)
    for (let ci = 0; ci < N - 1; ci += CH) {
      const m = CH + 1,
        P = new Float32Array(m * m * 3),
        Nn = new Float32Array(m * m * 3),
        g = new Float32Array(m * m * 3),
        d = new Float32Array(m * m * 3),
        r = new Float32Array(m * m * 3),
        s = new Float32Array(m * m * 3),
        I = [];
      let q = 0;
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++, q++) {
          const k = (cj + j) * N + ci + i;
          P[q * 3] = (ci + i) * STEP - HALF;
          P[q * 3 + 1] = H[k];
          P[q * 3 + 2] = (cj + j) * STEP - HALF;
          normalAt(P[q * 3], P[q * 3 + 2], nv);
          nv.toArray(Nn, q * 3);
          for (let c = 0; c < 3; c++) {
            g[q * 3 + c] = G[k * 3 + c];
            d[q * 3 + c] = D[k * 3 + c];
            r[q * 3 + c] = R[k * 3 + c];
            s[q * 3 + c] = S[k * 3 + c];
          }
          if (i < CH && j < CH) I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
      geo.setAttribute('aG', new THREE.BufferAttribute(g, 3));
      geo.setAttribute('aD', new THREE.BufferAttribute(d, 3));
      geo.setAttribute('aR', new THREE.BufferAttribute(r, 3));
      geo.setAttribute('aS', new THREE.BufferAttribute(s, 3));
      geo.setIndex(I);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  scene.add(group);
  tick(0.95);
  await pause();
  return group;
}
function groundMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }),
    u = { tG: { value: grassTile(1) }, tD: { value: dirtTile(2) }, tR: { value: rockTile(3) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uTime: shared.uTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aG,aD,aR,aS; varying vec3 vG,vD,vR,vS,vW,vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG;vD=aD;vR=aR;vS=aS;vW=position;vWN=normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vG,vD,vR,vS,vW,vWN; uniform sampler2D tG,tD,tR; uniform float uTime;',
      )
      .replace(
        '#include <color_fragment>',
        `
 vec2 p=vW.xz; float g=mix(texture2D(tG,p*.105).r,texture2D(tG,p*.037+.3).r,.4); float d=mix(texture2D(tD,p*.13).r,texture2D(tD,p*.041).r,.3);
 vec3 an=pow(abs(normalize(vWN)),vec3(4.)); an/=an.x+an.y+an.z; float r=texture2D(tR,vW.zy*.07).r*an.x+texture2D(tR,p*.07).r*an.y+texture2D(tR,vW.xy*.07).r*an.z; r=mix(r,texture2D(tR,(vW.xy+vW.zz)*.02).r,.35);
 float big=texture2D(tD,p*.0085).r; float wd=smoothstep(.38,.62,vS.x+(d-.5)*.9-(g-.45)*.5); float wr=smoothstep(.36,.64,vS.y+(r-.5)*.8);
 vec3 gc=vG*(.28+1.55*g)*(.78+.45*big); gc=mix(gc,gc*vec3(1.16,1.08,.72),smoothstep(.55,.8,g)*.5); vec3 dc=vD*(.25+1.6*d)*(.85+.3*big); vec3 rc=vR*(.2+1.75*r); float ly=vW.y*.24+(texture2D(tD,p*.012).r-.5)*7.+r*1.6; rc*=.86+.2*smoothstep(.15,.85,fract(ly))+.12*(fract(floor(ly)*.618)-.5); rc*=.82+.4*texture2D(tR,(vW.xy+vW.zz)*.0065).r;
 vec3 c=mix(mix(gc,dc,wd),rc,wr); float ed=smoothstep(.0,.5,wd)*smoothstep(1.,.5,wd); c*=1.-.22*ed;
 float wet=smoothstep(.9,.0,vW.y); c*=1.-.35*wet; diffuseColor.rgb=c;
 float vein=0.; if(vS.z>.02){ float a=texture2D(tD,p*.021+.13).r-.5, b=texture2D(tG,p*.013).r-.44; float mk=smoothstep(.5,.62,texture2D(tD,p*.0047+.4).r+(texture2D(tG,p*.02).r-.45)*.25); vein=smoothstep(.013,.0,abs(a+b*.45))*vS.z*mk*(1.-smoothstep(.05,.3,vS.x))*(1.-wr); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight+=vec3(1.9,.5,.1)*vein*(.75+.35*sin(uTime*1.4+p.x*.2+p.y*.13));\n#include <opaque_fragment>',
      );
  };
  return m;
}

// ---- water and lava
export function buildWater(scene) {
  const hd = new Uint16Array(N * N);
  for (let k = 0; k < N * N; k++) hd[k] = THREE.DataUtils.toHalfFloat(clamp(H[k], -20, 60));
  const ht = new THREE.DataTexture(hd, N, N, THREE.RedFormat, THREE.HalfFloatType);
  ht.magFilter = ht.minFilter = THREE.LinearFilter;
  ht.needsUpdate = true;
  const M = 96,
    zc = new Uint8Array(M * M * 4),
    w = new Float32Array(7);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      zoneWeights(((i + 0.5) / M) * SIZE - HALF, ((j + 0.5) / M) * SIZE - HALF, w);
      const c = [0, 0, 0];
      let lv = 0;
      for (let q = 0; q < 7; q++) {
        for (let e = 0; e < 3; e++) c[e] += w[q] * ZC[q].w[e];
        if (ZONES[q].lava) lv = w[q];
      }
      for (let e = 0; e < 3; e++) zc[(j * M + i) * 4 + e] = 255 * Math.sqrt(c[e]);
      zc[(j * M + i) * 4 + 3] = 255 * lv;
    }
  const zt = new THREE.DataTexture(zc, M, M);
  zt.magFilter = zt.minFilter = THREE.LinearFilter;
  zt.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ht: { value: ht },
      zt: { value: zt },
      tn: { value: dirtTile(9) },
      uTime: shared.uTime,
      sky: { value: new THREE.Color() },
      fogC: { value: new THREE.Color() },
      fogN: { value: 50 },
      fogF: { value: 400 },
      sunD: { value: new THREE.Vector3(0, 1, 0) },
      lightK: { value: 1 },
    },
    vertexShader:
      'varying vec3 w; void main(){w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w; uniform sampler2D ht,zt,tn; uniform float uTime,fogN,fogF,lightK; uniform vec3 sky,fogC,sunD;
void main(){ vec2 uv=(w.xz+${HALF.toFixed(1)})/${SIZE.toFixed(1)}; vec2 huv=(uv*${(N - 1).toFixed(1)}+.5)/${N.toFixed(1)}; float dep=-texture2D(ht,huv).r; if(dep<-.6) discard; vec4 z=texture2D(zt,uv); vec3 base=z.rgb*z.rgb; float lava=smoothstep(.45,.6,z.a);
 float sp=mix(1.,.28,lava); float a=texture2D(tn,w.xz*.045+vec2(uTime*.012,uTime*.008)*sp).r, b=texture2D(tn,w.xz*.07-vec2(uTime*.01,-uTime*.013)*sp).r; float n=a+b-1.;
 vec3 N=normalize(vec3((a-.5)*.55,1.,(b-.5)*.55)); vec3 V=normalize(cameraPosition-w); float fr=pow(1.-max(dot(N,V),0.),4.);
 vec3 c=mix(base*1.35,base*.42,smoothstep(0.,4.,dep)); c=mix(c,sky,fr*.75+.12); float s=pow(max(dot(reflect(-sunD,N),V),0.),90.); c+=vec3(1.,.95,.8)*s*1.3; c+=smoothstep(.2,.34,n)*.16; c*=lightK;
 float foam=smoothstep(.55,.0,dep+n*.7)*smoothstep(-.6,-.1,dep+.1); float wave=smoothstep(.75,1.,sin(dep*7.-uTime*1.5+n*6.)*.5+.5)*smoothstep(1.3,.1,dep); c=mix(c,vec3(.92,.97,1.)*lightK,clamp(foam*.7+wave*.4,0.,.85)); float al=clamp(.35+dep*.42+fr*.4+foam*.4,0.,.95)*smoothstep(-.3,.05,dep);
 vec3 l=mix(vec3(.95,.18,.02),vec3(1.,.62,.12),smoothstep(-.12,.28,n))*1.5; l=mix(l,vec3(.1,.03,.03),smoothstep(-.05,-.2,n)*.9); l+=vec3(1.,.7,.2)*smoothstep(.8,0.,dep)*.7; c=mix(c,l,lava); al=mix(al,smoothstep(-.35,-.05,dep),lava);
 float f=smoothstep(fogN,fogF,length(cameraPosition-w)); gl_FragColor=vec4(mix(c,fogC,f),al); 
#include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), mat);
  m.renderOrder = 2;
  scene.add(m);
  return mat;
}

// ---- sky, sun, broken moon and light
export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.t = 0.32;
    this.cur = null;
    this.night = 0;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color() },
        hor: { value: new THREE.Color() },
        fogC: { value: new THREE.Color() },
        sunD: { value: new THREE.Vector3() },
        sunC: { value: new THREE.Color() },
        uTime: shared.uTime,
        night: { value: 0 },
        cl: { value: 0.5 },
      },
      vertexShader:
        'varying vec3 d; void main(){d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d; uniform vec3 top,hor,fogC,sunD,sunC; uniform float uTime,night,cl;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);} float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.07+vec2(3.1,1.7);a*=.5;}return v;}
void main(){ vec3 v=normalize(d); float y=v.y; vec3 c=mix(hor,top,pow(clamp(y,0.,1.),.55)); float s=max(dot(v,sunD),0.); c+=sunC*(pow(s,700.)*3.+pow(s,24.)*.22+pow(s,5.)*.12)*(1.-night);
 if(night>.02&&y>0.){ vec2 q=v.xz/(y+.35)*46.; vec2 id=floor(q); float r=h(id); vec2 f=fract(q)-.5; float tw=.6+.4*sin(uTime*2.+r*60.); c+=vec3(.9,.95,1.)*smoothstep(.13,.0,length(f-(vec2(h(id+3.),h(id+7.))-.5)*.6))*step(.86,r)*tw*night*1.3; float mw=fb(v.xz*3.+v.y*2.); c+=vec3(.25,.2,.5)*smoothstep(.45,.8,mw)*night*.5; }
 if(y>.01){ vec2 q=v.xz/(y+.12)*1.25+uTime*.004; float w=fb(q); float w2=fb(q*2.3+4.+w); float m=smoothstep(1.-cl,1.-cl+.32,w*.7+w2*.42); vec3 lit=mix(hor*.72+.02,vec3(1.)*mix(1.05,.2,night)*mix(vec3(1.),sunC,.35),smoothstep(.35,.75,w2)); lit+=sunC*pow(s,6.)*.5*(1.-night); c=mix(c,lit,m*smoothstep(.02,.22,y)*.86); }
 c=mix(fogC,c,smoothstep(-.02,.2,y)); gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.mat);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    scene.add(dome);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.6);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.camera.left = sh.camera.bottom = -58;
    sh.camera.right = sh.camera.top = 58;
    sh.camera.near = 1;
    sh.camera.far = 320;
    sh.bias = -0.0006;
    sh.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog(0xffffff, 50, 400);
    this.moon = brokenMoon();
    scene.add(this.moon);
    this.c = ZONES.map(z => ({
      top: new THREE.Color(z.sky[0]),
      hor: new THREE.Color(z.sky[1]),
      fog: new THREE.Color(z.fog),
      sun: new THREE.Color(z.sun),
      a: new THREE.Color(z.amb[0]),
      b: new THREE.Color(z.amb[1]),
      n: z.fogR[0],
      f: z.fogR[1],
      k: z.sunK,
    }));
    this.v = {
      top: new THREE.Color(),
      hor: new THREE.Color(),
      fog: new THREE.Color(),
      sun: new THREE.Color(),
      a: new THREE.Color(),
      b: new THREE.Color(),
      n: 60,
      f: 400,
      k: 3,
    };
    this.first = true;
    this.dir = new THREE.Vector3();
  }
  update(dt, zone, pos, water, camera) {
    this.t = (this.t + dt / 1080) % 1;
    const Z = this.c[zone],
      V = this.v,
      k = this.first ? 1 : 1 - Math.exp(-dt * 0.9);
    this.first = false;
    for (const q of ['top', 'hor', 'fog', 'sun', 'a', 'b']) V[q].lerp(Z[q], k);
    for (const q of ['n', 'f', 'k']) V[q] = lerp(V[q], Z[q], k);
    const a = (this.t - 0.25) * Math.PI * 2,
      el = Math.sin(a),
      day = smooth(-0.12, 0.3, el),
      n = 1 - day,
      dusk = smooth(0.42, 0.06, Math.abs(el));
    this.night = n;
    this.dir.set(Math.cos(a) * 0.8, Math.max(0.32, Math.abs(el)) + 0.1, 0.42).normalize();
    const nt = new THREE.Color(0x0c1433),
      nh = new THREE.Color(0x2b3d74),
      du = new THREE.Color(0xff9a5a),
      ms = new THREE.Color(0x9fb8ff);
    const U = this.mat.uniforms;
    U.top.value.copy(V.top).lerp(nt, n * 0.88);
    U.hor.value
      .copy(V.hor)
      .lerp(nh, n * 0.8)
      .lerp(du, dusk * 0.3 * day);
    U.fogC.value
      .copy(V.fog)
      .lerp(nh, n * 0.72)
      .lerp(du, dusk * 0.16 * day);
    U.sunD.value.copy(this.dir);
    U.sunC.value.copy(V.sun).lerp(du, dusk * 0.4);
    U.night.value = n;
    U.cl.value = zone === ZI.moor || zone === ZI.cinder ? 0.62 : 0.5;
    this.scene.fog.color.copy(U.fogC.value);
    this.scene.fog.near = V.n;
    this.scene.fog.far = V.f;
    this.sun.color.copy(U.sunC.value).lerp(ms, n);
    this.sun.intensity = lerp(V.k, 1.25, n);
    this.hemi.color.copy(V.a).lerp(new THREE.Color(0x6f88d8), n * 0.7);
    this.hemi.groundColor.copy(V.b).multiplyScalar(lerp(1, 0.55, n));
    this.hemi.intensity = lerp(
      zone === ZI.gloam ? 2.7 : zone === ZI.cinder ? 2.2 : 1.75,
      zone === ZI.gloam ? 1.9 : 1.5,
      n,
    );
    shared.uRim.value.copy(U.hor.value).lerp(new THREE.Color(1, 1, 1), 0.25);
    shared.uRimK.value = lerp(0.42, 0.6, n);
    shared.uEnvS.value.copy(U.top.value).lerp(U.hor.value, 0.35);
    shared.uEnvG.value.copy(this.hemi.groundColor).multiplyScalar(0.55);
    shared.uEnvH.value.copy(this.sun.color).multiplyScalar(lerp(0.9, 0.45, n));
    const s = 116 / 2048,
      tx = Math.round(pos.x / s / 8) * s * 8,
      tz = Math.round(pos.z / s / 8) * s * 8;
    this.sun.target.position.set(tx, pos.y, tz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 150);
    this.sun.target.updateMatrixWorld();
    this.moon.position.copy(camera.position).add(new THREE.Vector3(-300, 330, -420));
    this.moon.rotation.y += dt * 0.004;
    this.moon.userData.m.opacity = lerp(0.32, 1, n);
    this.moon.userData.m.color.copy(U.hor.value).lerp(new THREE.Color(0xdfe8ff), 0.35 + n * 0.6);
    if (water) {
      const W = water.uniforms;
      W.sky.value.copy(U.hor.value).lerp(U.top.value, 0.35);
      W.fogC.value.copy(U.fogC.value);
      W.fogN.value = V.n;
      W.fogF.value = V.f;
      W.sunD.value.copy(this.dir);
      W.lightK.value = lerp(1, 0.45, n);
    }
  }
}
function brokenMoon() {
  // the cracked moon with its trail of shards
  const g = new THREE.Group(),
    r = RNG(77),
    m = new THREE.MeshBasicMaterial({
      color: 0xdfe8ff,
      transparent: true,
      fog: false,
      vertexColors: true,
      depthWrite: false,
    });
  const geo = new THREE.IcosahedronGeometry(46, 14),
    p = geo.attributes.position,
    c = [],
    idx = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 46,
      y = p.getY(i) / 46,
      z = p.getZ(i) / 46;
    const n = fbm(x * 3 + 5 + z, y * 3 + 5 + z, 4),
      lit = clamp(0.35 + 0.75 * (x * 0.5 + y * 0.4 + z * 0.6));
    const v = lit * (0.62 + 0.6 * n);
    c.push(v, v, v * 1.05);
  }
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 138,
      cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 138;
    if (cx + cy * 0.5 + (fbm(cy * 5 + 9, cx * 5 + 3, 3) - 0.5) * 0.7 < 0.56) idx.push(i, i + 1, i + 2);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  geo.setIndex(idx);
  g.add(new THREE.Mesh(geo, m));
  for (let i = 0; i < 34; i++) {
    const s = r.range(1.5, 10) * (1 - i / 60),
      k = new THREE.IcosahedronGeometry(s, 0),
      q = [];
    for (let v = 0; v < k.attributes.position.count; v++) {
      const l = 0.5 + 0.5 * r();
      q.push(l, l, l);
    }
    k.setAttribute('color', new THREE.Float32BufferAttribute(q, 3));
    const b = new THREE.Mesh(k, m);
    b.position.set(38 + i * 2.6 + r.range(-9, 9), 24 + i * 0.8 + r.range(-15, 15), r.range(-15, 15));
    b.rotation.set(r() * 6, r() * 6, 0);
    g.add(b);
  }
  g.traverse(o => {
    o.renderOrder = -9;
    o.frustumCulled = false;
  });
  g.userData.m = m;
  g.lookAt(0, -0.4, 1);
  return g;
}

// ---- grass and flowers that follow the player
export class Grass {
  constructor(scene, count = 9000) {
    this.scene = scene;
    this.kinds = [];
    const mk = (texr, n, w, h, flower) => {
      const pos = [],
        uv = [],
        nor = [],
        idx = [];
      const pl = flower ? 2 : 3;
      for (let k = 0; k < pl; k++) {
        const a = (k / pl) * Math.PI,
          c = (Math.cos(a) * w) / 2,
          s = (Math.sin(a) * w) / 2,
          b = pos.length / 3;
        pos.push(-c, -0.08, -s, c, -0.08, s, c, h, s, -c, h, -s);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let q = 0; q < 4; q++) nor.push(0, 1, 0);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setIndex(idx);
      const m = new THREE.MeshLambertMaterial({ map: texr, alphaTest: 0.4, side: THREE.DoubleSide });
      const uP = (this.uP = this.uP || { value: new THREE.Vector3() });
      m.onBeforeCompile = s => {
        s.uniforms.uTime = shared.uTime;
        s.uniforms.uP = uP;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uP; varying float vH;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
 vec3 ip=instanceMatrix[3].xyz; float hh=max(position.y,0.); vH=uv.y; float dd=distance(ip.xz,uP.xz); transformed*=1.-smoothstep(${flower ? '50.,64.' : '58.,76.'},dd); transformed.x+=(sin(uTime*1.6+ip.x*.35+ip.z*.2)+.5*sin(uTime*3.1+ip.x))*.11*hh; transformed.z+=cos(uTime*1.3+ip.z*.4)*.08*hh; vec2 aw=ip.xz-uP.xz; float pu=smoothstep(1.5,.2,length(aw))*hh; transformed.xz+=normalize(aw+.001)*pu*.5;`,
          );
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vH;')
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\n diffuseColor.rgb*=' + (flower ? '1.15' : '(.55+1.5*vH)*1.25') + ';',
          )
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;',
          );
      };
      const im = new THREE.InstancedMesh(g, m, n);
      im.frustumCulled = false;
      im.receiveShadow = true;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      im.count = 0;
      scene.add(im);
      return im;
    };
    this.grass = mk(tuftCard('grass'), count, 1.15, 0.82);
    this.reed = mk(tuftCard('reed'), 1400, 1.3, 2.1);
    this.flower = mk(flowerCard(), 700, 0.5, 0.62, true);
    this.max = count;
    this.cx = 1e9;
    this.cz = 1e9;
    this.density = 1;
  }
  update(p, force) {
    this.uP.value.copy(p);
    const cx = Math.round(p.x / 10),
      cz = Math.round(p.z / 10);
    if (!force && cx === this.cx && cz === this.cz) return;
    this.cx = cx;
    this.cz = cz;
    let ng = 0,
      nr = 0,
      nf = 0;
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      v = new THREE.Vector3(),
      s = new THREE.Vector3(),
      w = new Float32Array(7),
      C = 4,
      R = 19,
      bx = Math.round(p.x / C),
      bz = Math.round(p.z / C),
      fc = [
        [1, 1, 1],
        [1, 0.75, 0.2],
        [0.85, 0.45, 0.95],
        [1, 0.4, 0.35],
        [0.5, 0.65, 1],
      ];
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        if (i * i + j * j > R * R) continue;
        const gx = bx + i,
          gz = bz + j,
          x0 = gx * C,
          z0 = gz * C;
        if (Math.abs(x0) > 700 || Math.abs(z0) > 700) continue;
        const h0 = height(x0, z0);
        if (h0 < -1) continue;
        const sl = slopeAt(x0, z0),
          rd = roadDist(x0, z0);
        if (sl > 0.8) continue;
        zoneWeights(x0, z0, w);
        let den = 0,
          zi = 0,
          mw = 0;
        for (let k = 0; k < 7; k++) {
          den += w[k] * ZONES[k].tuftN;
          if (w[k] > mw) {
            mw = w[k];
            zi = k;
          }
        }
        const rr = RNG((gx * 73856093) ^ (gz * 19349663)),
          pat = fbm(x0 * 0.05, z0 * 0.05, 2);
        const n = Math.floor(den * 9.5 * this.density * smooth(0.22, 0.52, pat) + rr());
        for (let k = 0; k < n && ng < this.max; k++) {
          const x = x0 + rr() * C,
            z = z0 + rr() * C,
            y = height(x, z),
            d = roadDist(x, z);
          if (y < 0.25 || d < 3.2 + rr() * 1.6 || slopeAt(x, z) > 0.75) {
            rr();
            continue;
          }
          let bad = false;
          for (const t in TOWN) {
            const T = TOWN[t];
            if (Math.abs(x - T[0]) < 40 && Math.hypot(x - T[0], z - T[1]) < 16 + rr() * 14) {
              bad = true;
              break;
            }
          }
          for (const t in HOLD) {
            const T = HOLD[t];
            if (Math.abs(x - T.x) < 34 && Math.hypot(x - T.x, z - T.z) < T.R - 2 + rr() * 5 && rr() < 0.86) {
              bad = true;
              break;
            }
          }
          if (bad) continue;
          const g = clamp(Math.round((z + HALF) / STEP), 0, N - 1) * N + clamp(Math.round((x + HALF) / STEP), 0, N - 1),
            sc = 0.62 + rr() * 0.75,
            br = 0.78 + rr() * 0.5;
          q.setFromAxisAngle(up, rr() * 6.28);
          M.compose(v.set(x, y, z), q, s.set(sc, sc * (0.8 + rr() * 0.6), sc));
          this.grass.setMatrixAt(ng, M);
          this.grass.instanceColor.setXYZ(
            ng,
            groundTex[g * 3] * br,
            groundTex[g * 3 + 1] * br,
            groundTex[g * 3 + 2] * br,
          );
          ng++;
        }
        if (zi === ZI.moor && h0 < 1.4 && h0 > -0.8 && nr < 1398)
          for (let k = 0; k < 2; k++) {
            const x = x0 + rr() * C,
              z = z0 + rr() * C,
              y = height(x, z),
              sc = 0.7 + rr() * 0.8;
            if (rd < 5) continue;
            q.setFromAxisAngle(up, rr() * 6.28);
            M.compose(v.set(x, y, z), q, s.set(sc, sc, sc));
            this.reed.setMatrixAt(nr, M);
            this.reed.instanceColor.setXYZ(nr++, 0.34, 0.42, 0.14);
          }
        if ((zi === ZI.vale || (zi === ZI.gloam && rr() < 0.3)) && rd > 5 && h0 > 0.5 && pat > 0.5 && nf < 698)
          for (let k = 0; k < 2; k++) {
            if (rr() < 0.45) continue;
            const x = x0 + rr() * C,
              z = z0 + rr() * C,
              sc = 0.7 + rr() * 0.6,
              f = fc[Math.floor(fbm(x * 0.03 + 9, z * 0.03, 2) * 9) % 5];
            q.setFromAxisAngle(up, rr() * 6.28);
            M.compose(v.set(x, height(x, z), z), q, s.set(sc, sc, sc));
            this.flower.setMatrixAt(nf, M);
            this.flower.instanceColor.setXYZ(nf++, ...f);
          }
      }
    for (const [m, n] of [
      [this.grass, ng],
      [this.reed, nr],
      [this.flower, nf],
    ]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }
}
