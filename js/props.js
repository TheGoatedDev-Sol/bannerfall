// Everything that stands on the land: trees, rocks, towns, the fallen giants, lairs, shrines and quest objects.
import * as THREE from 'three';
import { Geo, K, mix, shade, rgb } from './geo.js';
import { paintMat, leafCard, shared } from './paint.js';
import { ZONES, PLACES, ZI } from './data.js';
import { FINDS } from './tales.js';
import { RNG, TAU, clamp, lerp, smooth, noise, fbm, hashStr } from './util.js';
import {
  toWorld,
  TOWN,
  FIELD,
  ARENA,
  CENTER,
  height,
  slopeAt,
  roadDist,
  zoneAt,
  addCollider,
  FLAT,
} from './terrain.js';

export const lights = []; // places that glow at night: {x,y,z,color,r}
export const stoneMat = paintMat(),
  swayMat = paintMat({ sway: true });
const pause = () => new Promise(r => setTimeout(r, 0));
const mossy = (c, moss, f = 0.5) => {
  c = rgb(c);
  moss = rgb(moss);
  return (x, y, z) => {
    const n = fbm(x * 0.35 + 20, z * 0.35 + y * 0.3 + 20, 3),
      k = clamp((n - 0.5) * 5 + f - 0.3);
    const v = 0.72 + 0.5 * fbm(x * 0.5 + y * 0.4 + 50, z * 0.5 + 50, 2);
    return [lerp(c[0], moss[0], k) * v, lerp(c[1], moss[1], k) * v, lerp(c[2], moss[2], k) * v];
  };
};

// ---- foliage cards -----------------------------------------------------------
class Leaves {
  constructor() {
    this.p = [];
    this.u = [];
    this.n = [];
    this.c = [];
    this.i = [];
  }
  clump(cx, cy, cz, R, n, size, r, o = {}) {
    const fy = o.fy ?? 0.75,
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      a = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const t = r() * TAU,
        u = r() * 2 - 1,
        s = Math.sqrt(1 - u * u),
        d = R * (0.45 + 0.55 * Math.cbrt(r())),
        dx = Math.cos(t) * s,
        dy = u,
        dz = Math.sin(t) * s,
        px = cx + dx * d,
        py = cy + dy * d * fy,
        pz = cz + dz * d,
        S = size * r.range(0.75, 1.25),
        b = this.p.length / 3;
      o.flat
        ? e.set(-1.57 + r.range(-0.5, 0.5), r() * TAU, r.range(-0.4, 0.4), 'YXZ')
        : o.hang
          ? e.set(0, r() * TAU, 0)
          : e.set(r.range(-0.7, 0.7), r() * TAU, r() * TAU);
      q.setFromEuler(e);
      const li = (o.lo ?? 0.55) + 0.62 * clamp((dy + 1) / 2) + r.range(-0.08, 0.08);
      const nx = dx * 0.8,
        ny = dy * 0.6 + 0.55,
        nz = dz * 0.8,
        nl = Math.hypot(nx, ny, nz);
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        a.set((x * S) / 2, ((y * S) / 2) * (o.long || 1), 0).applyQuaternion(q);
        this.p.push(px + a.x, py + a.y, pz + a.z);
        this.n.push(nx / nl, ny / nl, nz / nl);
        const l = li * (1 + y * 0.12);
        this.c.push(l, l, l);
      }
      this.u.push(0, 0, 1, 0, 1, 1, 0, 1);
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}
const lm = {};
function leafMat(kind) {
  if (lm[kind]) return lm[kind];
  const m = new THREE.MeshLambertMaterial({
    map: leafCard(kind),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec3 ip=instanceMatrix[3].xyz; float sw=max(position.y-1.,0.)*.012; transformed.x+=sin(uTime*1.1+ip.x*.3+position.y*.4)*sw+sin(uTime*3.+position.x*3.+position.y*2.)*.035; transformed.z+=cos(uTime*.9+ip.z*.3)*sw+cos(uTime*2.6+position.z*3.)*.035;
 #endif`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=1.7;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*.1;\n#include <opaque_fragment>');
  };
  return (lm[kind] = m);
}
function trunk(g, r, H, R, o = {}) {
  // bent trunk with roots and limbs, returns limb tips
  const bend = o.bend ?? 0.5,
    pts = [],
    rad = [],
    tips = [];
  let x = 0,
    z = 0;
  const n = 7,
    dx = r.range(-bend, bend),
    dz = r.range(-bend, bend);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    x = dx * Math.sin(t * 2.4) * H * 0.14 + (o.twist ? Math.sin(t * 6) * R * 0.8 : 0);
    z = dz * Math.sin(t * 2) * H * 0.14 + (o.twist ? Math.cos(t * 5) * R * 0.8 - R * 0.8 : 0);
    pts.push([x, t * H - 0.35, z]);
    rad.push(R * lerp(1.45, 0.42, Math.pow(t, 0.6)) * (k === 0 ? 1.5 : 1));
  }
  const c = rgb(o.c || '#6b4a32');
  g.tube(pts, rad, {
    seg: 8,
    kind: K.bark,
    color: (x, y) => {
      const v = 0.6 + 0.5 * clamp(y / H);
      return [c[0] * v, c[1] * v, c[2] * v];
    },
  });
  const roots = o.roots ?? 5;
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * TAU + r.range(-0.3, 0.3),
      l = R * r.range(2.2, 3.6);
    g.tube(
      [
        [Math.cos(a) * R * 0.5, R * 1.5, Math.sin(a) * R * 0.5],
        [Math.cos(a) * l * 0.55, R * 0.45, Math.sin(a) * l * 0.55],
        [Math.cos(a) * l, -0.25, Math.sin(a) * l],
      ],
      [R * 0.5, R * 0.42, R * 0.12],
      { seg: 5, kind: K.bark, color: shade(c, 0.7) },
    );
  }
  const lim = o.limbs ?? 5;
  for (let k = 0; k < lim; k++) {
    const t = lerp(o.from ?? 0.5, 0.97, (k + 0.5) / lim),
      i = Math.min(n - 1, Math.floor(t * n)),
      f = t * n - i,
      p = [0, 1, 2].map(q => lerp(pts[i][q], pts[i + 1][q], f)),
      a = k * 2.4 + r.range(-0.4, 0.4),
      L = H * (o.len ?? 0.34) * r.range(0.75, 1.2) * (o.umb ? 1 : lerp(1.1, 0.6, t)),
      up = o.up ?? 0.6;
    const tip = [p[0] + Math.cos(a) * L, p[1] + L * up, p[2] + Math.sin(a) * L];
    g.tube(
      [p, [p[0] + Math.cos(a) * L * 0.5, p[1] + L * up * (o.droop ? 0.75 : 0.32), p[2] + Math.sin(a) * L * 0.5], tip],
      [R * 0.42, R * 0.28, R * 0.1],
      { seg: 5, kind: K.bark, color: shade(c, 0.88) },
    );
    tips.push(tip);
  }
  tips.push(pts[n]);
  return tips;
}
// Each builder returns { t: Geo, l: Leaves, lk: leaf kind, r: collision radius }
const TREE = {
  oak(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(6.5, 8.5),
      tips = trunk(g, r, H, 0.5, { limbs: 6, from: 0.45 });
    for (const t of tips) l.clump(t[0], t[1] + 0.5, t[2], r.range(1.9, 2.7), 15, 2.5, r);
    l.clump(0, H + 0.8, 0, 2.9, 20, 2.7, r);
    return { t: g, l, lk: 'broad', r: 0.75 };
  },
  birch(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(7, 9.5),
      tips = trunk(g, r, H, 0.24, { c: '#cfc8b8', limbs: 6, from: 0.4, len: 0.2, roots: 3 });
    for (const t of tips) l.clump(t[0], t[1], t[2], 1.25, 8, 1.9, r, { fy: 1.2 });
    return { t: g, l, lk: 'broad', r: 0.4 };
  },
  giant(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(17, 23),
      tips = trunk(g, r, H, 1.25, { c: '#4f4358', limbs: 8, from: 0.5, roots: 8, twist: 1, len: 0.3, up: 0.45 });
    for (const t of tips) l.clump(t[0], t[1] + 0.5, t[2], r.range(3, 4.6), 17, 4.2, r, { fy: 0.5 });
    for (let k = 0; k < 7; k++) {
      const a = r() * TAU,
        y = r.range(1.5, 8);
      g.ball(Math.cos(a) * 1.35, y, Math.sin(a) * 1.35, 0.55, 0.12, 0.55, {
        seg: 7,
        rows: 3,
        kind: K.plain,
        color: '#7fe0d0',
        glow: 0.75,
      });
    }
    return { t: g, l, lk: 'broad', r: 1.7 };
  },
  twisted(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(7, 10),
      tips = trunk(g, r, H, 0.48, { c: '#54465e', limbs: 6, twist: 1, bend: 1.4, up: 0.35, len: 0.42 });
    for (const t of tips) l.clump(t[0], t[1] + 0.3, t[2], r.range(1.5, 2.3), 11, 2.4, r, { fy: 0.55 });
    return { t: g, l, lk: 'broad', r: 0.7 };
  },
  shroom(r) {
    const g = new Geo(),
      H = r.range(1.6, 5.2),
      R = H * r.range(0.38, 0.52),
      c = r.pick(['#8a4ad0', '#3fa0c0', '#c05a90']);
    g.tube(
      [
        [0, -0.2, 0],
        [0.1 * H, H * 0.5, 0],
        [0.04 * H, H, 0],
      ],
      [H * 0.13, H * 0.085, H * 0.1],
      { seg: 8, kind: K.skin, color: '#d8cfe0' },
    );
    const cc = rgb(c);
    g.loft(
      [
        { p: [0.04 * H, H * 0.9, 0], rx: R * 0.35 },
        { p: [0.04 * H, H * 0.88, 0], rx: R },
        { p: [0.04 * H, H * 0.99, 0], rx: R * 1.02 },
        { p: [0.04 * H, H * 1.16, 0], rx: R * 0.8 },
        { p: [0.04 * H, H * 1.29, 0], rx: R * 0.42 },
        { p: [0.04 * H, H * 1.33, 0], rx: R * 0.08 },
      ],
      {
        seg: 12,
        kind: K.skin,
        color: (x, y) => {
          const k = clamp((y / H - 0.88) * 3);
          return [cc[0] * (0.5 + k), cc[1] * (0.5 + k), cc[2] * (0.5 + k)];
        },
        glow: v => (v < 24 ? 0.85 : 0.16),
      },
    );
    for (let k = 0; k < 9; k++) {
      const a = r() * TAU,
        d = R * r.range(0.2, 0.82);
      g.ball(
        0.04 * H + Math.cos(a) * d,
        H * (1.31 - 0.23 * (d / R) ** 2),
        Math.sin(a) * d,
        R * 0.11,
        R * 0.05,
        R * 0.11,
        { seg: 6, rows: 3, color: '#f4e8ff', glow: 0.7 },
      );
    }
    return { t: g, r: H * 0.14 };
  },
  acacia(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(6, 8),
      tips = trunk(g, r, H, 0.38, { c: '#8a5c3c', limbs: 7, from: 0.55, up: 0.62, len: 0.55, umb: 1, bend: 1 });
    for (const t of tips) l.clump(t[0], t[1] + 0.1, t[2], 2.2, 10, 2.6, r, { fy: 0.22, flat: 1, lo: 0.7 });
    return { t: g, l, lk: 'broad', r: 0.55 };
  },
  willow(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(7, 9.5),
      tips = trunk(g, r, H, 0.6, { c: '#5a4c3c', limbs: 7, roots: 7, up: 0.3, droop: 1, len: 0.42 });
    for (const t of tips) {
      l.clump(t[0], t[1], t[2], 1.6, 6, 2.3, r, { fy: 0.4 });
      l.clump(t[0], t[1] - 1.8, t[2], 1.5, 10, 2, r, { hang: 1, long: 2.2, lo: 0.45 });
    }
    l.clump(0, H, 0, 2.6, 12, 2.6, r, { fy: 0.5 });
    return { t: g, l, lk: 'willow', r: 0.85 };
  },
  cypress(r) {
    const g = new Geo(),
      l = new Leaves(),
      H = r.range(12, 16),
      tips = trunk(g, r, H, 0.62, { c: '#6a6050', limbs: 7, from: 0.55, roots: 9, up: 0.15, len: 0.2 });
    for (const t of tips) {
      l.clump(t[0], t[1], t[2], 1.7, 9, 2.4, r, { fy: 0.35 });
      l.clump(t[0] * 0.9, t[1] - 1.5, t[2] * 0.9, 0.7, 3, 1.4, r, { hang: 1, long: 2, lo: 0.4 });
    }
    return { t: g, l, lk: 'willow', r: 0.95 };
  },
  pine(r) {
    const g = new Geo(),
      H = r.range(8, 14),
      n = 6;
    trunk(g, r, H * 0.92, 0.34, { c: '#5a4334', limbs: 0, bend: 0.15, roots: 4 });
    const green = rgb(r.pick(['#355e50', '#3f6e5a', '#2f5648'])),
      sn = rgb('#f2f8ff');
    for (let k = 0; k < n; k++) {
      const t = k / n,
        y = H * (0.16 + t * 0.76),
        R = H * 0.27 * (1 - t * 0.8),
        h = H * 0.24,
        sg = 11,
        off = r() * 6;
      const wav = a => 1 + 0.16 * Math.sin(a * 5 + off) + 0.1 * Math.sin(a * 11 + off * 2);
      g.loft(
        [
          { p: [0, y + h * 0.1, 0], rx: R * 0.25 },
          { p: [0, y - h * 0.12, 0], rx: R, f: wav },
          { p: [0, y + h * 0.12, 0], rx: R * 0.74, f: wav },
          { p: [0, y + h * 0.55, 0], rx: R * 0.36 },
          { p: [0, y + h, 0], rx: 0.05 },
        ],
        {
          seg: sg,
          kind: K.leaf,
          color: (x, yy, z) => {
            const d = Math.hypot(x, z) / R,
              s = smooth(
                0.42,
                0.72,
                noise(x * 1.3 + 30, z * 1.3 + 30 + k) * 0.6 + (1 - d) * 0.35 + ((yy - y + h * 0.1) / h) * 0.55,
              ),
              v = 0.6 + (0.5 * (yy - y + h * 0.2)) / h;
            return [lerp(green[0] * v, sn[0], s), lerp(green[1] * v, sn[1], s), lerp(green[2] * v, sn[2], s)];
          },
        },
      );
    }
    return { t: g, r: 0.55 };
  },
  ice(r) {
    const g = new Geo(),
      n = r.int(3, 6);
    for (let k = 0; k < n; k++) {
      const h = r.range(1.5, 6) * (k ? 0.65 : 1);
      g.at(
        r.range(-1.1, 1.1) * (k ? 1 : 0),
        -0.3,
        r.range(-1.1, 1.1) * (k ? 1 : 0),
        r.range(-0.5, 0.5) * (k ? 1 : 0.3),
        r() * 6,
        r.range(-0.5, 0.5) * (k ? 1 : 0.3),
      ).shard(0, 0, 0, h * 0.17, h, { color: r.pick(['#8fd0f4', '#b4e6ff', '#6fb8ec']), glow: 0.1 });
    }
    g.reset();
    return { t: g, r: 1 };
  },
  amber(r) {
    const g = new Geo(),
      n = r.int(3, 6);
    for (let k = 0; k < n; k++) {
      const h = r.range(1.2, 4.4) * (k ? 0.6 : 1);
      g.at(
        r.range(-0.9, 0.9) * (k ? 1 : 0),
        -0.3,
        r.range(-0.9, 0.9) * (k ? 1 : 0),
        r.range(-0.6, 0.6) * (k ? 1 : 0.3),
        r() * 6,
        r.range(-0.6, 0.6) * (k ? 1 : 0.3),
      ).shard(0, 0, 0, h * 0.2, h, { color: r.pick(['#ffae2e', '#ff9420', '#ffc652']), glow: 0.32 });
    }
    g.reset();
    g.ball(0, -0.2, 0, 1.4, 0.7, 1.4, { kind: K.stone, color: '#a8683e', seg: 8 });
    return { t: g, r: 1 };
  },
  obsidian(r) {
    const g = new Geo(),
      n = r.int(4, 7);
    for (let k = 0; k < n; k++) {
      const h = r.range(1.5, 5.4) * (k ? 0.7 : 1);
      g.at(r.range(-1.2, 1.2), -0.3, r.range(-1.2, 1.2), r.range(-0.5, 0.5), r() * 6, r.range(-0.5, 0.5)).shard(
        0,
        0,
        0,
        h * 0.14,
        h,
        { color: r.pick(['#2a2230', '#3a2a38', '#1f1a26']), seg: 5 },
      );
    }
    g.reset();
    return { t: g, r: 1.1 };
  },
  basalt(r) {
    const g = new Geo(),
      n = r.int(7, 13);
    for (let k = 0; k < n; k++) {
      const a = k * 2.4,
        d = 0.55 * Math.sqrt(k),
        h = r.range(1.5, 6.5) * (1 - (k / n) * 0.6);
      g.cyl(Math.cos(a) * d, -0.4, Math.sin(a) * d, 0.52, h, {
        seg: 6,
        kind: K.stone,
        color: shade('#5a4e54', r.range(0.75, 1.15)),
        ao: 0.5,
      });
    }
    return { t: g, r: 1.8 };
  },
  spire(r) {
    const g = new Geo(),
      H = r.range(8, 17),
      R = r.range(2, 3.4);
    const rings = [];
    for (let k = 0; k <= 9; k++) {
      const t = k / 9,
        a = r.range(0.82, 1.12);
      rings.push({
        p: [Math.sin(t * 3) * 0.7, t * H - 1, Math.cos(t * 2) * 0.5],
        rx: R * a * (t < 0.15 ? 1.5 - t * 3 : t > 0.8 ? 1.15 - (t - 0.8) * 2 : 0.82),
        rz: R * a * 0.85 * (t > 0.92 ? 0.7 : 1),
      });
    }
    g.loft(rings, {
      seg: 9,
      kind: K.stone,
      color: (x, y) => {
        const b = Math.sin(y * 1.7) * 0.5 + 0.5;
        return mix('#a85a34', '#d8925a', b);
      },
    });
    return { t: g, r: R * 1.2 };
  },
  dead(r, c = '#4a3c36') {
    const g = new Geo();
    trunk(g, r, r.range(4.5, 8), 0.36, { c, limbs: 7, bend: 1.5, up: 0.55, twist: 1, len: 0.36, from: 0.35 });
    return { t: g, r: 0.5 };
  },
  charred(r) {
    const x = TREE.dead(r, '#2b2426');
    for (let k = 0; k < 4; k++) {
      const a = r() * TAU,
        y = r.range(0.4, 2.6);
      x.t.ball(Math.cos(a) * 0.36, y, Math.sin(a) * 0.36, 0.1, 0.22, 0.1, {
        seg: 5,
        rows: 3,
        color: '#ff6a1a',
        glow: 1,
      });
    }
    return x;
  },
  deadsnow(r) {
    return TREE.dead(r, '#8a90a0');
  },
  stake(r) {
    const g = new Geo(),
      n = r.int(2, 4);
    for (let k = 0; k < n; k++) {
      g.at(k * 0.7 - n * 0.35, 0, r.range(-0.2, 0.2), r.range(0.3, 0.6), r.range(-0.2, 0.2), r.range(-0.15, 0.15))
        .cyl(0, -0.4, 0, 0.12, 2.4, { top: 0.1, kind: K.wood, color: '#5a4434', seg: 6 })
        .cone(0, 2, 0, 0.1, 0.6, { kind: K.wood, color: '#8a6c50', seg: 6 });
    }
    g.reset();
    return { t: g, r: 0.8 };
  },
  bush(r) {
    const g = new Geo(),
      l = new Leaves(),
      R = r.range(0.7, 1.2);
    g.tube(
      [
        [0, -0.2, 0],
        [0, R * 0.5, 0],
      ],
      [0.12, 0.05],
      { kind: K.bark, color: '#5a4030', seg: 5 },
    );
    l.clump(0, R * 0.55, 0, R, 13, R * 1.3, r, { fy: 0.7 });
    return { t: g, l, lk: 'broad', r: 0 };
  },
  rock(r) {
    const g = new Geo(),
      R = r.range(0.7, 2.4),
      o = r() * 20;
    g.ball(0, R * 0.25, 0, R, R * 0.75, R * 0.85, {
      seg: 10,
      rows: 7,
      kind: K.stone,
      color: '#b4b0aa',
      f: (t, a) => 0.78 + 0.5 * noise(Math.cos(t) * 1.6 + o, Math.sin(t) * 1.6 + a * 1.4 + o),
    });
    return { t: g, r: R * 0.85 };
  },
};

export async function plantTrees(scene, tick) {
  const r = RNG(4242),
    items = new Map();
  const spots = [];
  const nearFlat = (x, z, pad) => {
    for (const f of FLAT) if (Math.hypot(x - f[0], z - f[1]) < f[2] + pad) return true;
    return false;
  };
  const put = (type, x, z, s, tint, ry = r() * TAU, sink = 0) => {
    const v = r.int(0, type === 'rock' || type === 'bush' ? 2 : 1),
      cell = Math.floor((x + 720) / 144) * 100 + Math.floor((z + 720) / 144),
      k = type + '|' + v + '|' + cell;
    if (!items.has(k)) items.set(k, []);
    items.get(k).push([x, height(x, z) - sink, z, s, ry, tint]);
    return k;
  };
  ZONES.forEach((Z, zi) => {
    const list = { ...Z.trees, rock: zi === ZI.moor ? 26 : 60 };
    delete list.flower;
    delete list.reed;
    for (const type in list) {
      let n = 0,
        tries = 0;
      const want = Math.round(list[type] * 1.5);
      while (n < want && tries++ < want * 14) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * 250,
          x = CENTER[zi][0] + Math.cos(a) * d,
          z = CENTER[zi][1] + Math.sin(a) * d,
          big = type !== 'bush' && type !== 'rock';
        if (Math.hypot(x, z) > 640 || zoneAt(x, z) !== zi) continue;
        const y = height(x, z),
          sl = slopeAt(x, z);
        if (
          y < (zi === ZI.moor ? -0.5 : 0.8) ||
          sl > (big ? 0.6 : 1) ||
          roadDist(x, z) < (type === 'giant' ? 9 : 6) ||
          nearFlat(x, z, type === 'bush' ? 2 : type === 'giant' ? 12 : 7)
        )
          continue;
        if (big && type !== 'stake' && r() > smooth(0.3, 0.6, fbm(x * 0.02 + zi * 9, z * 0.02, 2)) + 0.12) continue;
        let close = false;
        const gap = type === 'giant' ? 13 : big ? 4.4 : 1.8;
        for (const s of spots)
          if (Math.abs(s[0] - x) < gap && Math.abs(s[1] - z) < gap) {
            close = true;
            break;
          }
        if (close) continue;
        spots.push([x, z]);
        const s = r.range(0.8, 1.28),
          tint = type === 'rock' ? Z.rock : Z.leaf ? r.pick(Z.leaf) : '#ffffff';
        put(type, x, z, s, tint);
        n++;
        const cr = {
          oak: 0.75,
          birch: 0.35,
          giant: 1.8,
          twisted: 0.65,
          acacia: 0.5,
          willow: 0.8,
          cypress: 1,
          pine: 0.5,
          ice: 1,
          amber: 1,
          obsidian: 1.1,
          basalt: 1.8,
          spire: 2.8,
          dead: 0.5,
          charred: 0.5,
          deadsnow: 0.5,
          stake: 0.8,
          rock: 1.1,
          shroom: 0.4,
          bush: 0,
        }[type];
        if (cr)
          addCollider({
            x,
            z,
            r: cr * s,
            top: y + (type === 'rock' ? 1.4 * s : 20),
            cam: cr > 1.4 && type !== 'giant',
          });
      }
    }
  });
  // forest on the outer mountains and along ridges, purely scenery
  for (let k = 0; k < 900; k++) {
    const a = r() * TAU,
      d = r.range(560, 690),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      zi = zoneAt(x, z);
    if (!zi || slopeAt(x, z) > 1 || nearFlat(x, z, 10) || roadDist(x, z) < 8) continue;
    const t = { vale: 'oak', gloam: 'giant', amber: 'acacia', moor: 'cypress', frost: 'pine', cinder: 'charred' }[
      ZONES[zi].id
    ];
    if (zi === ZI.gloam && r() < 0.5) continue;
    put(t, x, z, r.range(0.9, 1.5), r.pick(ZONES[zi].leaf), r() * TAU, 0.4);
  }
  tick(0.4);
  await pause();
  const geos = {};
  const M = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    c = new THREE.Color();
  let i = 0;
  for (const [k, l] of items) {
    const [type, v] = k.split('|'),
      gk = type + v;
    if (!geos[gk]) {
      const b = TREE[type](RNG(hashStr(gk)));
      geos[gk] = { t: b.t.build(), l: b.l && b.l.build(), lk: b.lk };
    }
    const G = geos[gk];
    const mk = (g, mat, tint) => {
      const im = new THREE.InstancedMesh(g, mat, l.length);
      l.forEach((e, n) => {
        q.setFromAxisAngle(up, e[4]);
        M.compose(new THREE.Vector3(e[0], e[1], e[2]), q, new THREE.Vector3(e[3], e[3], e[3]));
        im.setMatrixAt(n, M);
        im.setColorAt(n, tint ? c.set(e[5]) : c.set(0xffffff));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.userData.far = type === 'bush' ? 130 : type === 'rock' ? 260 : 0;
      im.matrixAutoUpdate = false;
      scene.add(im);
      fades.push(im);
    };
    mk(G.t, swayMat, type === 'rock');
    if (G.l) mk(G.l, leafMat(G.lk), true);
    if (++i % 60 === 0) {
      tick(0.4 + (0.6 * i) / items.size);
      await pause();
    }
  }
}
export const fades = [];

// ---- buildings ------------------------------------------------------------------
const STYLE = {
  vale: { wall: '#e6d6b4', beam: '#6a4528', roof: ['#4a6f9a', '#a8462e', '#3f7a6a'], stone: '#9a938a', win: '#ffd27a' },
  gloam: {
    wall: '#a89ab0',
    beam: '#3f3044',
    roof: ['#5a3f8a', '#3a5a8a', '#7a3f7a'],
    stone: '#6a6a80',
    win: '#9fe8ff',
  },
  amber: {
    wall: '#e0c090',
    beam: '#7a4a2a',
    roof: ['#b8522e', '#d08a34', '#8a3a2a'],
    stone: '#b88a60',
    win: '#ffd27a',
  },
  moor: {
    wall: '#8a7a5c',
    beam: '#4a3a28',
    roof: ['#8a7a4a', '#7a6f48'],
    stone: '#6f7466',
    win: '#ffe08a',
    stilt: 1,
    thatch: 1,
  },
  frost: { wall: '#7a5438', beam: '#4a3224', roof: ['#e8f2fb', '#dfeaf6'], stone: '#8894a8', win: '#ffca70', log: 1 },
  cinder: {
    wall: '#6a5a58',
    beam: '#3a2c2c',
    roof: ['#4a3a40', '#5a3430'],
    stone: '#5a5054',
    win: '#ff9a3a',
    brick: 1,
  },
};
function roof(g, w, d, y, h, o) {
  // sagging, overhanging gable roof along z
  const n = 5,
    ov = o.ov ?? 0.8,
    L = d / 2 + ov,
    W = w / 2 + ov,
    th = 0.26,
    prof = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    prof.push([W * (1 - t), y - ov * 0.55 + (h + ov * 0.55) * Math.pow(t, 1.32)]);
  }
  const zs = [-L, -L * 0.5, 0, L * 0.5, L],
    sag = z => -0.32 * (1 - (z / L) ** 2) * (h / 3);
  for (const s of [-1, 1])
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 4; j++) {
        const A = [s * prof[k][0], prof[k][1] + sag(zs[j]), zs[j]],
          B = [s * prof[k][0], prof[k][1] + sag(zs[j + 1]), zs[j + 1]],
          C = [s * prof[k + 1][0], prof[k + 1][1] + sag(zs[j + 1]), zs[j + 1]],
          D = [s * prof[k + 1][0], prof[k + 1][1] + sag(zs[j]), zs[j]];
        const c = shade(o.c, 0.82 + (0.3 * k) / n);
        g.poly([A, B, C, D], [s > 0 ? [0, 3, 2, 1] : [0, 1, 2, 3]], { kind: o.kind, color: () => c });
        const dn = p => [p[0], p[1] - th, p[2]];
        g.poly([A, B, C, D].map(dn), [s > 0 ? [0, 1, 2, 3] : [0, 3, 2, 1]], {
          kind: K.wood,
          color: () => shade(o.beam, 0.6),
        });
        if (k === 0)
          g.poly([A, B, dn(B), dn(A)], [s > 0 ? [0, 1, 2, 3] : [0, 3, 2, 1]], {
            kind: K.wood,
            color: () => rgb(o.beam),
          });
      }
  for (const s of [-1, 1]) {
    for (const e of [-1, 1])
      g.tube(
        prof.map(p => [s * p[0], p[1] - 0.04 + sag(e * L), e * (L + 0.02)]),
        0.17,
        { seg: 5, kind: K.wood, color: o.beam },
      );
    const gable = [
      [-w / 2, y - 0.6, (s * d) / 2],
      [w / 2, y - 0.6, (s * d) / 2],
    ];
    for (let k = 1; k <= n; k++)
      gable.push([Math.min(w / 2, prof[k][0]), prof[k][1] - 0.12 + sag((s * d) / 2), (s * d) / 2]);
    for (let k = n - 1; k >= 1; k--)
      gable.push([-Math.min(w / 2, prof[k][0]), prof[k][1] - 0.12 + sag((s * d) / 2), (s * d) / 2]);
    g.poly(gable, [s > 0 ? gable.map((_, i) => i) : gable.map((_, i) => gable.length - 1 - i)], {
      kind: o.wk,
      color: () => rgb(o.wall),
    });
    g.box(0, y + h * 0.3, s * (d / 2 + 0.06), 0.22, h * 0.55, 0.16, { kind: K.wood, color: o.beam });
  }
  g.tube(
    [
      [0, y + h + 0.06 + sag(-L), -L - 0.3],
      [0, y + h + 0.06 + sag(0), 0],
      [0, y + h + 0.06 + sag(L), L + 0.3],
    ],
    0.2,
    { seg: 6, kind: K.wood, color: o.beam },
  );
}
function win(g, x, y, z, ry, S, s = 1) {
  const m = g.m;
  const b = new Geo();
  b.box(0, 0, 0, 1.05 * s, 1.35 * s, 0.22, { kind: K.wood, color: S.beam });
  b.box(0, 0.14 * s, 0.06, 0.8 * s, 1.08 * s, 0.16, { color: S.win, glow: 0.85, bevel: 0.01 });
  b.box(0, 0.14 * s, 0.15, 0.07, 1.08 * s, 0.05, { kind: K.wood, color: S.beam, bevel: 0.01 });
  b.box(0, 0.62 * s, 0.15, 0.8 * s, 0.07, 0.05, { kind: K.wood, color: S.beam, bevel: 0.01 });
  b.box(0, -0.12, 0.1, 1.3 * s, 0.14, 0.4, { kind: K.wood, color: shade(S.beam, 1.2) });
  for (const q of [-1, 1])
    b.box(q * 0.78 * s, 0.06, 0.08, 0.42 * s, 1.24 * s, 0.08, { kind: K.wood, color: shade(S.roof[0], 0.9) });
  g.add(b, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
  g.m = m;
}
export function house(S, r, w, d, h, o = {}) {
  const g = new Geo(),
    base = S.stilt ? 1.5 : 0.7,
    wk = S.brick ? K.brick : S.log ? K.wood : K.plain,
    c = r.pick(S.roof),
    rk = S.thatch ? K.thatch : K.shingle,
    jet = o.two ? 0.35 : 0,
    H = h * (o.two ? 1.85 : 1);
  if (S.stilt) {
    for (const x of [-1, 0, 1])
      for (const z of [-1, 0, 1])
        g.cyl(x * w * 0.45, -2, z * d * 0.45, 0.2, 3.6, { kind: K.wood, color: S.beam, seg: 7 });
    g.box(0, base - 0.3, 0, w + 1.6, 0.3, d + 1.6, { kind: K.wood, color: shade(S.beam, 1.5) });
  } else g.box(0, -1.6, 0, w + 0.5, base + 1.6, d + 0.5, { kind: K.brick, color: S.stone, bevel: 0.12 });
  g.box(0, base, 0, w, h, d, { kind: wk, color: S.wall, bevel: 0.05, ao: 0.3 });
  if (o.two) {
    g.box(0, base + h, 0, w + jet * 2, h * 0.85, d + jet * 2, { kind: wk, color: shade(S.wall, 1.04), bevel: 0.05 });
    g.box(0, base + h - 0.16, 0, w + jet * 2 + 0.2, 0.32, d + jet * 2 + 0.2, { kind: K.wood, color: S.beam });
  }
  const W = w + jet * 2,
    D = d + jet * 2;
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      g.box((x * w) / 2, base, (z * d) / 2, 0.42, h, 0.42, { kind: K.wood, color: S.beam });
      if (o.two) g.box((x * W) / 2, base + h, (z * D) / 2, 0.38, h * 0.85, 0.38, { kind: K.wood, color: S.beam });
    }
  if (!S.brick && !S.log)
    for (const z of [-1, 1]) {
      g.box(0, base + h * 0.52, (z * d) / 2, w, 0.24, 0.2, { kind: K.wood, color: S.beam });
      for (const x of [-0.27, 0.27]) g.box(x * w, base, (z * d) / 2, 0.22, h, 0.18, { kind: K.wood, color: S.beam });
      for (const x of [-1, 1])
        g.at(x * w * 0.385, base + h * 0.26, (z * d) / 2 + z * 0.02, 0, 0, x * z * 0.75)
          .box(0, 0, 0, 0.18, h * 0.66, 0.14, { mid: 1, kind: K.wood, color: S.beam })
          .reset();
    }
  if (S.log)
    for (let k = 0; k < Math.floor(h / 0.5); k++)
      for (const z of [-1, 1])
        g.at(-w / 2 - 0.3, base + 0.28 + k * 0.5, (z * d) / 2, 0, 0, -Math.PI / 2)
          .cyl(0, 0, 0, 0.27, w + 0.6, { kind: K.wood, color: shade(S.wall, 0.85 + 0.25 * r()), seg: 7 })
          .reset();
  g.box(0, base - 0.05, d / 2 + 0.06, 1.75, 2.75, 0.3, { kind: K.wood, color: S.beam });
  g.box(0, base, d / 2 + 0.14, 1.35, 2.45, 0.24, { kind: K.wood, color: shade(c, 0.75) });
  g.ball(0.45, base + 1.2, d / 2 + 0.3, 0.09, 0.09, 0.09, { kind: K.plate, color: '#d0a850', seg: 6 });
  for (const y of [0.5, 1.9]) g.box(0, base + y, d / 2 + 0.24, 1.3, 0.12, 0.06, { kind: K.plate, color: '#4a4648' });
  if (!S.stilt)
    for (let k = 0; k < 2; k++)
      g.box(0, -0.4, d / 2 + 0.75 + k * 0.55, 2.4 + k * 0.4, base - 0.05 - k * 0.3 + 0.4, 0.6, {
        kind: K.stone,
        color: S.stone,
      });
  else
    g.at(0, 0, d / 2 + 2.2, 0.62, 0, 0)
      .box(0, -0.4, 0, 1.6, 0.16, 3.4, { kind: K.wood, color: shade(S.beam, 1.5) })
      .reset();
  for (const z of [-1, 1]) win(g, z * w * 0.36, base + h * 0.36, d / 2 + 0.02, 0, S, 0.9);
  for (const s of [-1, 1]) {
    win(g, (s * w) / 2, base + h * 0.34, 0, (s * Math.PI) / 2, S);
    if (o.two) {
      win(g, s * W * 0.25, base + h * 1.24, D / 2, 0, S, 0.9);
      win(g, (s * W) / 2, base + h * 1.24, 0, (s * Math.PI) / 2, S, 0.9);
    }
  }
  roof(g, W, D, base + H + 0.42, W * 0.72, { c, beam: S.beam, wall: S.wall, wk, kind: rk });
  const cx = W * 0.28;
  g.box(cx, base + H * 0.6, -D * 0.2, 1.1, W * 0.66 + H * 0.55, 1.1, { kind: K.brick, color: S.stone });
  g.box(cx, base + H * 0.6 + W * 0.66 + H * 0.55, -D * 0.2, 1.4, 0.3, 1.4, { kind: K.stone, color: S.stone });
  if (o.sign) {
    g.at(w * 0.32, base + h * 0.95, d / 2 + 0.8, 0, 0, 0)
      .box(0, 0, 0, 0.12, 0.12, 1.6, { kind: K.wood, color: S.beam })
      .box(0, -0.85, 0.3, 0.1, 0.75, 1, { kind: K.wood, color: '#b08850' })
      .ball(0.08, -0.48, 0.3, 0.05, 0.25, 0.25, { color: '#ffd060', glow: 0.8, seg: 8 })
      .reset();
  }
  return g;
}
function shroomHouse(S, r, R) {
  const g = new Geo(),
    H = R * 1.05,
    c = rgb(r.pick(['#8a4ad0', '#c0486a', '#3f8ac0']));
  g.loft(
    [
      { p: [0, -1, 0], rx: R * 1.02 },
      { p: [0, 0.6, 0], rx: R * 0.9 },
      { p: [0, H * 0.7, 0], rx: R * 0.74 },
      { p: [0, H * 1.1, 0], rx: R * 0.7 },
    ],
    { seg: 16, kind: K.plain, color: '#d8ccd8' },
  );
  const wob = a => 1 + 0.05 * Math.sin(a * 3 + 1);
  g.loft(
    [
      { p: [0, H * 1.05, 0], rx: R * 0.6 },
      { p: [0, H * 0.88, 0], rx: R * 1.5, f: wob },
      { p: [0, H * 1.05, 0], rx: R * 1.6, f: wob },
      { p: [0.1, H * 1.5, 0], rx: R * 1.28, f: wob },
      { p: [0.2, H * 1.95, 0], rx: R * 0.75 },
      { p: [0.35, H * 2.2, 0], rx: R * 0.3 },
      { p: [0.4, H * 2.26, 0], rx: 0.05 },
    ],
    {
      seg: 20,
      kind: K.skin,
      color: (x, y) => shade(c, 0.5 + 0.6 * clamp(y / H - 0.85)),
      glow: v => (v < 40 ? 0.4 : 0.05),
    },
  );
  for (let k = 0; k < 13; k++) {
    const a = r() * TAU,
      u = r.range(0.25, 0.92),
      q = R * 1.5 * u,
      y = H * (2.2 - 1.12 * u ** 2.2);
    g.ball(Math.cos(a) * q + 0.2, y, Math.sin(a) * q, 0.38, 0.15, 0.38, { color: '#f8ecff', glow: 0.3, seg: 9 });
  }
  g.box(0, -0.3, R * 0.86, 1.8, 2.9, 0.5, { kind: K.wood, color: S.beam, bevel: 0.2 });
  g.box(0, -0.2, R * 0.93, 1.35, 2.55, 0.5, { kind: K.wood, color: '#7a4a8a', bevel: 0.2 });
  g.ball(0.42, 1.1, R * 0.93 + 0.3, 0.08, 0.08, 0.08, { kind: K.plate, color: '#d0a850' });
  for (const a of [-0.95, 0.95]) win(g, Math.sin(a) * R * 0.8, 1.2, Math.cos(a) * R * 0.8, a, S, 0.85);
  g.tube(
    [
      [R * 0.5, H * 1.6, -R * 0.4],
      [R * 0.7, H * 2.2, -R * 0.45],
      [R * 0.62, H * 2.6, -R * 0.4],
    ],
    [0.32, 0.26, 0.3],
    { kind: K.stone, color: S.stone, seg: 8 },
  );
  return g;
}
function tent(S, r, R) {
  const g = new Geo(),
    H = R * 1.25,
    a = rgb(r.pick(S.roof)),
    b = rgb(S.wall);
  g.loft(
    [
      { p: [0, -0.3, 0], rx: R },
      { p: [0, R * 0.5, 0], rx: R * 0.96 },
      { p: [0, R * 0.56, 0], rx: R * 1.12 },
      { p: [0, H * 0.8, 0], rx: R * 0.5 },
      { p: [0, H * 1.12, 0], rx: R * 0.16 },
      { p: [0, H * 1.2, 0], rx: R * 0.05 },
    ],
    {
      seg: 16,
      sq: 1,
      kind: K.cloth,
      color: (x, y, z) => {
        const k = Math.floor(((Math.atan2(z, x) + Math.PI + 0.01) / TAU) * 16) % 2,
          v = 0.7 + (0.4 * y) / H;
        const c = k ? a : b;
        return [c[0] * v, c[1] * v, c[2] * v];
      },
    },
  );
  g.cyl(0, H * 1.1, 0, 0.09, 1.4, { kind: K.wood, color: S.beam });
  g.box(0, -0.2, R * 0.9, 1.7, 2.5, 0.5, { color: '#2a1a14', bevel: 0.1 });
  for (const s of [-1, 1])
    g.at(s * 1, 0, R * 1.02, 0, 0, s * 0.1)
      .cyl(0, 0, 0, 0.1, 2.7, { kind: K.wood, color: S.beam })
      .reset();
  return g;
}
function tower(S, r, R, H) {
  const g = new Geo();
  g.loft(
    [
      { p: [0, -1.5, 0], rx: R * 1.25 },
      { p: [0, 1, 0], rx: R * 1.08 },
      { p: [0, H * 0.8, 0], rx: R * 0.88 },
      { p: [0, H * 0.84, 0], rx: R * 1.18 },
      { p: [0, H, 0], rx: R * 1.18 },
    ],
    { seg: 12, kind: K.brick, color: S.stone },
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    g.at(Math.cos(a) * R * 1.05, H - 0.1, Math.sin(a) * R * 1.05, 0, -a, 0)
      .box(0, 0, 0, 0.55, 0.9, 0.9, { kind: K.stone, color: S.stone })
      .reset();
  }
  g.loft(
    [
      { p: [0, H + 0.1, 0], rx: R * 1 },
      { p: [0, H + R * 0.9, 0], rx: R * 0.55 },
      { p: [0, H + R * 2.3, 0], rx: 0.06 },
    ],
    { seg: 12, kind: S.thatch ? K.thatch : K.shingle, color: r.pick(S.roof) },
  );
  for (const y of [0.35, 0.62]) win(g, 0, H * y, R * 0.96, 0, S, 0.8);
  g.box(0, 0, R * 1.02, 1.7, 2.8, 0.4, { kind: K.wood, color: S.beam });
  return g;
}
export const LAMPS = []; // lantern heads, so the camera can keep out of them
function lampPost(S) {
  const g = new Geo();
  g.box(0, -0.4, 0, 0.5, 0.7, 0.5, { kind: K.stone, color: S.stone });
  g.tube(
    [
      [0, 0, 0],
      [0.04, 1.8, 0],
      [0, 3.1, 0],
      [0.35, 3.5, 0],
      [0.75, 3.35, 0],
    ],
    [0.11, 0.09, 0.08, 0.07, 0.05],
    { kind: K.wood, color: S.beam },
  );
  g.box(0.75, 2.72, 0, 0.34, 0.46, 0.34, { color: S.win, glow: 1, bevel: 0.05 });
  g.cone(0.75, 3.16, 0, 0.32, 0.26, { kind: K.plate, color: '#4a4040', seg: 4 });
  g.box(0.75, 2.64, 0, 0.42, 0.09, 0.42, { kind: K.plate, color: '#4a4040' });
  return g;
}
export const barrel = (g, x, z, s = 1) =>
  g
    .loft(
      [
        { p: [x, 0, z], rx: 0.36 * s },
        { p: [x, 0.25 * s, z], rx: 0.45 * s },
        { p: [x, 0.6 * s, z], rx: 0.47 * s },
        { p: [x, 1 * s, z], rx: 0.37 * s },
      ],
      { seg: 10, kind: K.wood, color: '#8a5c38' },
    )
    .loft(
      [
        { p: [x, 0.2 * s, z], rx: 0.46 * s },
        { p: [x, 0.3 * s, z], rx: 0.475 * s },
      ],
      { seg: 10, open: 1, kind: K.plate, color: '#5a5450' },
    );
const crate = (g, x, y, z, s, a) =>
  g
    .at(x, y, z, 0, a, 0)
    .box(0, 0, 0, s, s, s, { kind: K.wood, color: '#a07a4c' })
    .box(0, s * 0.42, 0, s * 1.06, s * 0.14, s * 1.06, { kind: K.wood, color: '#6f4f30' })
    .reset();
export function waystone(col = '#7fe0ff') {
  const g = new Geo();
  g.cyl(0, -0.5, 0, 2.4, 0.8, { seg: 10, top: 2.1, kind: K.brick, color: '#8f8c90' });
  g.loft(
    [
      { p: [0, 0.2, 0], rx: 0.95, rz: 0.5 },
      { p: [0.05, 1.6, 0], rx: 0.82, rz: 0.42 },
      { p: [0, 3.1, 0], rx: 0.72, rz: 0.36 },
      { p: [-0.12, 3.9, 0], rx: 0.3, rz: 0.22 },
    ],
    { seg: 8, sq: 2, kind: K.stone, color: '#9aa0aa' },
  );
  for (const s of [-1, 1]) {
    g.box(0, 0.9, s * 0.43, 0.12, 1.7, 0.1, { color: col, glow: 1, bevel: 0.01 });
    g.box(0, 1.5, s * 0.43, 0.6, 0.12, 0.1, { color: col, glow: 1, bevel: 0.01 });
    g.at(0, 2.5, s * 0.4, 0, 0, 0.78)
      .box(0, 0, 0, 0.4, 0.4, 0.1, { mid: 1, color: col, glow: 1, bevel: 0.01 })
      .reset();
  }
  return g;
}

function placeMesh(scene, g, x, y, z, ry = 0, s = 1) {
  const m = new THREE.Mesh(g.build ? g.build() : g, stoneMat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.scale.setScalar(s);
  m.castShadow = m.receiveShadow = true;
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  scene.add(m);
  return m;
}
const placeInto = (big, g, x, z, ry, s = 1, y = null) => {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y ?? height(x, z), z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(s, s, s),
  );
  big.add(g, m);
};

export async function buildTowns(scene, tick) {
  let i = 0;
  for (const id in PLACES) {
    const S = STYLE[id],
      r = RNG(hashStr(id)),
      T = TOWN[id],
      y0 = height(...T),
      a0 = Math.atan2(-T[1], -T[0]);
    const free = []; // houses round the square, keeping roads clear
    for (let k = 0; k < 40 && free.length < 9; k++) {
      const a = a0 + k * 2.399,
        R = r.range(20, 32),
        x = T[0] + Math.cos(a) * R,
        z = T[1] + Math.sin(a) * R;
      if (roadDist(x, z) < 9.5 || free.some(f => Math.hypot(f[0] - x, f[1] - z) < 12.5)) continue;
      free.push([x, z]);
    }
    free.forEach(([x, z], k) => {
      const ry = Math.atan2(T[0] - x, T[1] - z) + r.range(-0.12, 0.12);
      let g,
        hw,
        hd,
        top = 9;
      if (id === 'gloam' && k > 1 && k !== 3) {
        const R = r.range(2.9, 3.6);
        g = shroomHouse(S, r, R);
        addCollider({ x, z, r: R, cam: 1, top: y0 + 9 });
        hw = 0;
      } else if (id === 'cinder' && k % 3 === 2) {
        g = tower(S, r, 2.9, 8 + r() * 4);
        addCollider({ x, z, r: 3.4, cam: 1, top: y0 + 14 });
        hw = 0;
      } else if (id === 'amber' && k > 0) {
        const R = r.range(3.4, 4.6);
        g = tent(S, r, R);
        addCollider({ x, z, r: R, cam: 1, top: y0 + 6 });
        hw = 0;
      } else if (k === 1) {
        g = tower(S, r, 2.7, 12);
        addCollider({ x, z, r: 3.1, cam: 1, top: y0 + 16 });
        hw = 0;
      } else {
        const w = k === 0 ? 10 : r.range(5.5, 7.2),
          d = k === 0 ? 8.5 : r.range(5.5, 7);
        g = house(S, r, w, d, k === 0 ? 3.4 : r.range(3, 3.4), { two: k === 0 || k === 3, sign: k === 0 });
        hw = w / 2 + 0.3;
        hd = d / 2 + 0.3;
        if (S.stilt) {
          hw += 0.8;
          hd += 0.8;
        }
      }
      const y = Math.min(height(x, z), y0 + 0.4);
      placeMesh(scene, g, x, y, z, ry);
      if (hw) addCollider({ x, z, hw, hd, a: ry, cam: 1, top: y + top });
      lights.push({ x: x + Math.sin(ry) * 5, y: y + 3, z: z + Math.cos(ry) * 5, c: S.win, r: 14 });
    });
    const big = new Geo(); // shared small dressing merged into one mesh per town
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + 0.3,
        R = k % 2 ? 13.5 : 22,
        x = T[0] + Math.cos(a) * R,
        z = T[1] + Math.sin(a) * R;
      if (roadDist(x, z) < 2.6 || free.some(f => Math.hypot(f[0] - x, f[1] - z) < 6)) continue;
      const la = r() * TAU;
      placeInto(big, lampPost(S), x, z, la);
      LAMPS.push([x + Math.cos(la) * 0.75, height(x, z) + 2.95, z - Math.sin(la) * 0.75]);
      addCollider({ x, z, r: 0.3 });
      lights.push({ x, y: height(x, z) + 3, z, c: S.win, r: 13 });
    }
    free.forEach(([x, z]) => {
      for (let k = 0; k < 3; k++) {
        const a = r() * TAU,
          px = x + Math.cos(a) * 6.3,
          pz = z + Math.sin(a) * 6.3;
        if (roadDist(px, pz) < 4 || free.some(f => Math.hypot(f[0] - px, f[1] - pz) < 5.6)) continue;
        const g = new Geo();
        if (r() < 0.5) {
          barrel(g, 0, 0);
          barrel(g, 0.9, 0.2, 0.85);
        } else {
          crate(g, 0, 0, 0, 1, 0.2);
          crate(g, 1.05, 0, 0.1, 0.8, 0.6);
          crate(g, 0.4, 1, 0, 0.7, 0.9);
        }
        placeInto(big, g, px, pz, r() * 6);
        addCollider({ x: px, z: pz, r: 0.85, top: y0 + 1.6 });
      }
    });
    // three market stalls, each somewhere off the road, facing the square
    const sp = (SPOTS[id] = { free, stalls: [], inn: null });
    for (let k = 0; k < 60 && sp.stalls.length < 3; k++) {
      const a = a0 + 0.6 + k * 1.1,
        R = 12.6 + (k % 3),
        x = T[0] + Math.cos(a) * R,
        z = T[1] + Math.sin(a) * R;
      if (
        roadDist(x, z) < 4.6 ||
        free.some(f => Math.hypot(f[0] - x, f[1] - z) < 8.4) ||
        sp.stalls.some(f => Math.hypot(f[0] - x, f[1] - z) < 6.4) ||
        Math.hypot(x - T[0] + 6, z - T[1] + 7) < 5 ||
        Math.hypot(x - T[0] - 3, z - T[1] - 10) < 4.6
      )
        continue;
      sp.stalls.push([x, z, Math.atan2(T[0] - x, T[1] - z)]);
    }
    sp.stalls.forEach(([x, z, ry], n) => {
      const st = new Geo(),
        C1 = [S.roof[0], S.roof[S.roof.length - 1], '#4a7a5a'][n];
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          st.cyl(sx * 1.9, -0.3, sz * 1, 0.1, sz > 0 ? 2.8 : 3.3, { kind: K.wood, color: S.beam });
      for (let k = 0; k < 6; k++)
        st.poly(
          [
            [-2.3 + k * 0.77, 3.1, -1.4],
            [-1.53 + k * 0.77, 3.1, -1.4],
            [-1.53 + k * 0.77, 2.4, 1.6],
            [-2.3 + k * 0.77, 2.4, 1.6],
          ],
          [[0, 3, 2, 1]],
          { double: 1, kind: K.cloth, color: k % 2 ? '#e8dcc0' : C1 },
        );
      st.box(0, -0.2, 0.7, 3.6, 1.2, 0.8, { kind: K.wood, color: '#8a6440' });
      if (n === 0) {
        st.ball(-0.9, 1.25, 0.7, 0.22, 0.25, 0.22, { kind: K.plate, color: '#a8b0b8', seg: 10 });
        st.box(0.1, 1, 0.7, 0.5, 0.6, 0.3, { kind: K.leather, color: '#7a4a2e', bevel: 0.1 });
        st.ball(1.1, 1.15, 0.7, 0.3, 0.16, 0.24, { kind: K.plate, color: '#c0a050', seg: 9 });
        st.cyl(2.7, -0.3, 0.2, 0.07, 1.6, { kind: K.wood, color: S.beam });
        st.box(2.7, 0.9, 0.2, 0.75, 0.8, 0.36, { kind: K.mail, color: '#8a929a', bevel: 0.14 });
      } else if (n === 1) {
        for (let k = 0; k < 4; k++)
          st.at(-1.3 + k * 0.8, 1.04, 0.7, 0, 0.3, 0)
            .box(0, 0, 0, 0.1, 0.04, 0.62, { kind: K.plate, color: '#c4ccd4', bevel: 0.01 })
            .box(0, 0, -0.36, 0.3, 0.06, 0.06, { kind: K.plate, color: '#c0a050' })
            .reset();
        st.box(2.8, -0.3, 0.3, 0.7, 0.8, 0.5, { kind: K.wood, color: '#5a4030' });
        st.box(2.8, 0.5, 0.3, 0.95, 0.3, 0.42, { kind: K.plate, color: '#5a5a60', bevel: 0.06 });
      } else {
        ['#d8463a', '#4a8ad8', '#5ab84a', '#d8463a', '#e0b040'].forEach((c, k) => {
          st.ball(-1.35 + k * 0.4, 1.13, 0.7, 0.12, 0.13, 0.12, { color: c, glow: 0.25, spec: 0.9, seg: 9 });
          st.cyl(-1.35 + k * 0.4, 1.24, 0.7, 0.04, 0.12, { color: '#d8c8a0', seg: 6 });
        });
        for (let k = 0; k < 4; k++)
          st.ball(0.75 + (k % 2) * 0.4, 1.12, 0.55 + (k >> 1) * 0.3, 0.17, 0.12, 0.15, {
            kind: K.skin,
            color: '#c88a4a',
            seg: 8,
          });
      }
      placeInto(big, st, x, z, ry);
      addCollider({ x: x + Math.sin(ry) * 0.7, z: z + Math.cos(ry) * 0.7, hw: 1.9, hd: 0.45, a: ry });
    });
    {
      const [ix, iz] = free[0],
        ry = Math.atan2(T[0] - ix, T[1] - iz);
      sp.inn = [ix + Math.sin(ry) * 7.2 + Math.cos(ry) * 2.2, iz + Math.cos(ry) * 7.2 - Math.sin(ry) * 2.2, ry];
    }
    // low fences between the outer houses
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * TAU,
        R = 38,
        x = T[0] + Math.cos(a) * R,
        z = T[1] + Math.sin(a) * R,
        L = (R * TAU) / 64;
      if (roadDist(x, z) < 6 || height(x, z) < 0.6) continue;
      const f = new Geo();
      if (S.brick) f.box(0, -1, 0, 0.7, 1.9, L + 0.3, { kind: K.brick, color: S.stone });
      else {
        f.cyl(0, -0.6, -L / 2, 0.13, 1.8, { kind: K.wood, color: S.beam, seg: 6 });
        for (const y of [0.45, 0.9]) f.box(0, y, 0, 0.09, 0.16, L + 0.2, { kind: K.wood, color: shade(S.beam, 1.35) });
      }
      placeInto(big, f, x, z, -a);
      addCollider({ x, z, hw: 0.3, hd: L / 2, a: -a, top: height(x, z) + 1.1 });
    }
    const well = new Geo();
    well.loft(
      [
        { p: [0, -0.5, 0], rx: 1.35 },
        { p: [0, 0.95, 0], rx: 1.25 },
        { p: [0, 0.95, 0], rx: 0.95 },
        { p: [0, 0.2, 0], rx: 0.9 },
      ],
      { seg: 12, open: 1, kind: K.brick, color: S.stone },
    );
    well.cyl(0, 0.3, 0, 0.95, 0.05, { color: S.win === '#ff9a3a' ? '#ff7a2a' : '#4aa0c8', glow: 0.3, seg: 12 });
    for (const s of [-1, 1]) well.cyl(s * 1.15, 0.7, 0, 0.1, 2, { kind: K.wood, color: S.beam });
    well.at(0, 0, 0, 0, 0, 0);
    roof(well, 2.4, 1.7, 2.6, 1, {
      c: S.roof[0],
      beam: S.beam,
      wall: S.beam,
      wk: K.wood,
      kind: S.thatch ? K.thatch : K.shingle,
      ov: 0.3,
    });
    placeInto(big, well, T[0] - 6, T[1] - 7, 0.5);
    addCollider({ x: T[0] - 6, z: T[1] - 7, r: 1.45, top: y0 + 3 });
    placeInto(big, waystone(S.win), T[0] + 1, T[1] - 7, 0.1);
    addCollider({ x: T[0] + 1, z: T[1] - 7, r: 1.15, cam: 1, top: y0 + 4 });
    lights.push({ x: T[0] + 1, y: y0 + 2.4, z: T[1] - 5.8, c: S.win, r: 12 });
    const fire = new Geo();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      fire.ball(Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85, 0.24, 0.2, 0.24, {
        kind: K.stone,
        color: S.stone,
        seg: 6,
      });
    }
    for (let k = 0; k < 4; k++)
      fire
        .at(0, 0.2, 0, 1.2, k * 0.8, 0)
        .cyl(0, -0.6, 0, 0.11, 1.2, { kind: K.bark, color: '#4a3020', seg: 6 })
        .reset();
    fire.ball(0, 0.2, 0, 0.4, 0.2, 0.4, { color: '#ff7a1a', glow: 1, seg: 7 });
    placeInto(big, fire, T[0] + 3, T[1] + 10, 0);
    addCollider({ x: T[0] + 3, z: T[1] + 10, r: 0.9, top: y0 + 1 });
    fires.push([T[0] + 3, height(T[0] + 3, T[1] + 10) + 0.35, T[1] + 10, 1]);
    placeMesh(scene, big, 0, 0, 0); // graveyard shrine
    const Y = toWorld(id, PLACES[id].yard),
      gy = new Geo();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU,
        x = Math.cos(a) * r.range(4, 6.5),
        z = Math.sin(a) * r.range(4, 6.5);
      gy.at(x, 0, z, r.range(-0.12, 0.12), a, r.range(-0.12, 0.12))
        .box(0, -0.3, 0, 0.8, 1.35, 0.22, { kind: K.stone, color: S.stone, bevel: 0.1, taper: 0.8 })
        .reset();
    }
    gy.cyl(0, -0.4, 0, 1.5, 0.8, { kind: K.brick, color: S.stone, seg: 8 });
    gy.loft(
      [
        { p: [0, 0.4, 0], rx: 0.5 },
        { p: [0, 1.6, 0], rx: 0.3 },
        { p: [0, 2, 0], rx: 0.55 },
        { p: [0, 2.2, 0], rx: 0.55 },
      ],
      { seg: 8, kind: K.stone, color: '#b8b4b0' },
    );
    gy.shard(0, 2.35, 0, 0.28, 0.9, { color: '#bfe8ff', glow: 0.8 });
    placeMesh(scene, gy, Y[0], height(...Y), Y[1]);
    addCollider({ x: Y[0], z: Y[1], r: 1.5 });
    lights.push({ x: Y[0], y: height(...Y) + 3, z: Y[1], c: '#a0d8ff', r: 12 });
    tick(++i / 9);
    await pause();
  }
}
export const fires = [],
  SPOTS = {};

// ---- the fallen giants ------------------------------------------------------------
const GIANT = {
  hand(m) {
    const g = new Geo(),
      c = mossy('#a8a296', '#6f9a44', 0.5),
      o = { kind: K.stone, color: c, seg: 12 };
    g.loft(
      [
        { p: [0, -3, 6], rx: 5, rz: 4 },
        { p: [0, 1, 5], rx: 5.4, rz: 3.6 },
        { p: [0, 4, 3], rx: 6.6, rz: 3 },
        { p: [0, 8, 0.5], rx: 7.2, rz: 2.7 },
        { p: [0, 11, -1], rx: 6.6, rz: 2.4 },
        { p: [0, 12.2, -1.4], rx: 5.4, rz: 1.8 },
      ],
      { ...o, sq: 1.6 },
    );
    [
      [-5.1, 8.5, -0.9],
      [-1.8, 10.5, -0.3],
      [1.6, 10, 0.3],
      [4.8, 7.4, 1],
    ].forEach(([x, L, s]) =>
      g.tube(
        [
          [x, 11, -1.2],
          [x * 1.08, 11 + L * 0.42, -2.6],
          [x * 1.12 + s * 0.4, 11 + L * 0.78, -1.4],
          [x * 1.1 + s, 11 + L, 1.4],
        ],
        [1.75, 1.6, 1.42, 0.95],
        { ...o, seg: 10 },
      ),
    );
    g.tube(
      [
        [6, 4.5, 2],
        [9.6, 7, 1],
        [11, 10.4, 0.6],
        [10.4, 13.2, 1.8],
      ],
      [2.2, 1.9, 1.65, 1],
      { ...o, seg: 10 },
    );
    return g;
  },
  skull(m) {
    const g = new Geo(),
      c = mossy('#b8b0b4', '#4a8a78', 0.45),
      o = { kind: K.stone, color: c };
    g.ball(0, 9, -1, 9, 8.4, 10, {
      ...o,
      seg: 20,
      rows: 14,
      f: (t, a) => {
        const front = Math.max(0, Math.sin(t));
        let f = 1;
        if (front > 0.6 && a > -0.5 && a < 0.25) f -= 0.06;
        return f;
      },
    });
    for (const s of [-1, 1]) {
      g.ball(s * 3.7, 8.4, 6.6, 2.5, 2.3, 2.6, { color: '#12101c', seg: 12, kind: K.plain, spec: 0 });
      g.ball(s * 3.7, 8.2, 8, 0.75, 0.75, 0.75, { color: '#8fd8ff', glow: 1, seg: 8 });
      g.tube(
        [
          [s * 7.6, 9.8, 3.5],
          [s * 6.8, 10.8, 7.2],
          [s * 3.4, 11.4, 9.2],
          [s * 0.4, 10.4, 9.4],
        ],
        [1, 1.3, 1.25, 0.9],
        { ...o, seg: 8 },
      );
      g.tube(
        [
          [s * 7.4, 6.4, 3],
          [s * 6, 5.2, 7.4],
          [s * 2.4, 4.4, 9.4],
        ],
        [1.2, 1.3, 1],
        { ...o, seg: 8 },
      );
    }
    g.poly(
      [
        [-1, 5.6, 9.4],
        [1, 5.6, 9.4],
        [0, 8, 9.1],
      ],
      [[0, 1, 2]],
      { color: '#12101c', double: 1 },
    );
    for (let k = -4; k <= 4; k++)
      g.box(k * 1.2, 1.4, 8.4 - Math.abs(k) * 0.5, 1.05, 2.6, 1.2, { kind: K.stone, color: '#cfc8bc', bevel: 0.25 });
    for (let k = -4; k <= 4; k++)
      if (k !== 1 && k !== -3)
        g.box(k * 1.15, -1.3, 9.6 - Math.abs(k) * 0.55, 1, 2.1, 1.1, { kind: K.stone, color: '#c4bcb0', bevel: 0.25 });
    g.tube(
      [
        [-7.6, 3.5, 1],
        [-6.6, -1, 6],
        [0, -1.6, 9.6],
        [6.6, -1, 6],
        [7.6, 3.5, 1],
      ],
      [1.4, 1.7, 1.5, 1.7, 1.4],
      { ...o, seg: 8 },
    );
    return g;
  },
  ribs(m) {
    const g = new Geo(),
      c = mossy('#d8c49a', '#c08a3a', 0.35),
      o = { kind: K.stone, color: c, seg: 9 };
    for (let k = 0; k < 7; k++) {
      const z = (k - 3) * 8.5,
        s = 1 - Math.abs(k - 2.6) * 0.09;
      for (const d of [-1, 1]) {
        if (k === 5 && d === 1) {
          g.tube(
            [
              [d * 15 * s, -2, z],
              [d * 16.5 * s, 7 * s, z],
              [d * 15 * s, 11 * s, z + 1],
            ],
            [1.5, 1.3, 0.7],
            o,
          );
          continue;
        }
        g.tube(
          [
            [d * 14 * s, -2, z],
            [d * 16.5 * s, 7 * s, z],
            [d * 13.5 * s, 15 * s, z + 0.5],
            [d * 7.5 * s, 20 * s, z + 1],
            [d * 1.2, 21.5 * s, z + 1.2],
          ],
          [1.3, 1.35, 1.25, 1.1, 0.9],
          o,
        );
      }
      g.ball(0, 21.8 * s, z + 1.2, 2.3, 1.9, 2.8, { ...o, seg: 10 });
      g.cone(0, 23 * s, z + 1.2, 1, 3.2 * s, o);
    }
    return g;
  },
  spine(m) {
    const g = new Geo(),
      c = mossy('#9aa08c', '#6a8a3a', 0.6),
      o = { kind: K.stone, color: c, seg: 10 };
    for (let k = 0; k < 13; k++) {
      const t = k / 12,
        z = (k - 6) * 6.4,
        x = Math.sin(t * 4.5) * 13,
        y = -1 + Math.sin(t * Math.PI) * 5.5,
        s = 0.7 + Math.sin(t * Math.PI) * 0.6;
      g.at(x, y, z, 0, Math.cos(t * 4.5) * 0.7, Math.sin(k) * 0.15)
        .ball(0, 0, 0, 3 * s, 2.5 * s, 2.5 * s, o)
        .tube(
          [
            [0, 1.5 * s, 0],
            [0, 5 * s, -1.4 * s],
            [0, 7.4 * s, -3 * s],
          ],
          [1.2 * s, 0.8 * s, 0.2],
          o,
        );
      for (const d of [-1, 1])
        g.tube(
          [
            [d * 2 * s, 0, 0],
            [d * 5.6 * s, 0.8 * s, -0.5],
            [d * 7.4 * s, -1.4 * s, -0.8],
          ],
          [1 * s, 0.8 * s, 0.25],
          o,
        );
      g.reset();
    }
    return g;
  },
  kneel(m) {
    const g = new Geo(),
      c0 = mossy('#8494ac', '#6a7a94', 0.3),
      sn = rgb('#f4f9ff');
    const c = (x, y, z) => {
        const n = fbm(x * 0.22 + 9, z * 0.22 + y * 0.12 + 9, 3),
          k = smooth(0.5, 0.62, n);
        const b = c0(x, y, z);
        return [lerp(b[0], sn[0], k), lerp(b[1], sn[1], k), lerp(b[2], sn[2], k)];
      },
      o = { kind: K.stone, color: c, seg: 12 }; // torso bowed forward, one knee up, fist on the ground
    g.loft(
      [
        { p: [0, 5, -4], rx: 9, rz: 7 },
        { p: [0, 11, -4.5], rx: 8, rz: 6 },
        { p: [0, 18, -2.5], rx: 9.6, rz: 6.8 },
        { p: [0, 25, 1], rx: 12, rz: 7.2 },
        { p: [0, 30, 4], rx: 11, rz: 6.4 },
        { p: [0, 33, 6], rx: 5, rz: 4.4 },
      ],
      { ...o, sq: 1.35, seg: 16 },
    );
    g.ball(0, 35, 10, 5.2, 6, 5.6, { ...o, seg: 14, rows: 10 });
    g.tube(
      [
        [-4.6, 37.4, 12.4],
        [0, 38.4, 15],
        [4.6, 37.4, 12.4],
      ],
      [1.2, 1.5, 1.2],
      o,
    );
    for (const s of [-1, 1]) g.ball(s * 2, 35.8, 15, 0.8, 0.45, 0.5, { color: '#9fe4ff', glow: 1, seg: 8 });
    g.loft(
      [
        { p: [0, 28, 13], rx: 2.2 },
        { p: [0, 31, 14.4], rx: 3.4, rz: 2.4 },
        { p: [0, 34, 14.6], rx: 3, rz: 1.4 },
      ],
      { ...o },
    );
    g.tube(
      [
        [0, 35.4, 15],
        [0, 33.8, 16.4],
        [0, 33, 15.2],
      ],
      [0.7, 1, 0.8],
      o,
    );
    g.tube(
      [
        [7, 7, -2],
        [9.5, 13, 10],
        [9, 13.6, 15],
      ],
      [5.2, 4.6, 4.4],
      o,
    );
    g.tube(
      [
        [9, 14, 15],
        [8.6, 6, 14.6],
        [8.6, -2, 14],
      ],
      [4.3, 3.8, 3.8],
      o,
    );
    g.loft(
      [
        { p: [8.6, -1, 11], rx: 3.6, rz: 2.4, u: [1, 0, 0], v: [0, 1, 0] },
        { p: [8.6, -1, 21], rx: 3.8, rz: 2.2, u: [1, 0, 0], v: [0, 1, 0] },
      ],
      o,
    );
    g.tube(
      [
        [-6.5, 6, -2],
        [-9.5, 2.6, 9],
        [-9, 1, 12],
      ],
      [5, 4.6, 4],
      o,
    );
    g.tube(
      [
        [-9, 1.6, 10],
        [-8.5, 1, -4],
        [-8.4, 1, -14],
      ],
      [4.2, 3.6, 2.6],
      o,
    );
    for (const s of [-1, 1]) g.ball(s * 13, 28.6, 3.4, 5, 4.8, 5, { ...o, seg: 12 });
    g.tube(
      [
        [14, 27, 3],
        [16, 19, 11],
        [12, 16.5, 15.6],
      ],
      [3.8, 3.4, 2.9],
      o,
    );
    g.ball(10.4, 16.6, 16.4, 3.2, 2.4, 3, o);
    g.tube(
      [
        [-14, 27, 4],
        [-17, 16, 10],
        [-15, 7, 15],
        [-14.6, 2, 16.6],
      ],
      [3.8, 3.4, 3.1, 2.6],
      o,
    );
    g.ball(-14.6, 1, 17, 3.9, 3, 3.9, { ...o });
    return g;
  },
  heart(m) {
    const g = new Geo(),
      c = mossy('#4a3e44', '#6a3a30', 0.4),
      o = { kind: K.stone, color: c, seg: 10 };
    for (let k = 0; k < 6; k++)
      for (const d of [-1, 1]) {
        const a = d * (0.5 + k * 0.42),
          R = 25 + (k % 2) * 2,
          x = Math.sin(a) * R,
          z = -Math.cos(a) * R;
        g.tube(
          [
            [x, -3, z],
            [x * 1.06, 9, z * 1.06],
            [x * 0.86, 18, z * 0.86],
            [x * 0.5, 24, z * 0.5],
          ],
          [2, 1.8, 1.4, 0.4],
          o,
        );
        g.ball(x * 1.04, 6, z * 1.04, 0.9, 2.8, 0.9, { color: '#ff6a1a', glow: 1, seg: 7 });
      }
    return g;
  },
};
export let heart = null;
export async function buildLandmarks(scene, tick) {
  for (const id in PLACES) {
    const P = PLACES[id],
      [x, z] = toWorld(id, P.giant.p),
      y = height(x, z),
      T = TOWN[id],
      ry = Math.atan2(T[0] - x, T[1] - z);
    placeMesh(
      scene,
      GIANT[P.giant.k](),
      x,
      y - 0.5,
      z,
      P.giant.k === 'ribs' ? Math.atan2(toWorld(id, P.lair)[0] - x, toWorld(id, P.lair)[1] - z) : ry,
    );
    const cs = {
        hand: [[0, 3, 6]],
        skull: [[0, -1, 9]],
        kneel: [
          [0, -3, 9.5],
          [8.6, 14, 4.6],
          [-9, 8, 5],
          [-14.6, 17, 3.8],
          [-8.4, -10, 4],
        ],
        spine: [],
        ribs: [],
        heart: [],
      }[P.giant.k],
      c = Math.cos(ry),
      s = Math.sin(ry);
    for (const [lx, lz, r] of cs)
      addCollider({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r, cam: 1, top: y + 14 });
    if (P.giant.k === 'ribs') {
      const ra = Math.atan2(toWorld(id, P.lair)[0] - x, toWorld(id, P.lair)[1] - z);
      for (let k = 0; k < 7; k++)
        for (const d of [-1, 1]) {
          const lz = (k - 3) * 8.5,
            lx = d * 14.4 * (1 - Math.abs(k - 2.6) * 0.09);
          addCollider({
            x: x + lx * Math.cos(ra) + lz * Math.sin(ra),
            z: z - lx * Math.sin(ra) + lz * Math.cos(ra),
            r: 1.5,
          });
        }
    }
    if (P.giant.k === 'spine')
      for (let k = 0; k < 13; k++) {
        const t = k / 12,
          lz = (k - 6) * 6.4,
          lx = Math.sin(t * 4.5) * 13;
        addCollider({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r: 2.4, top: y + 5 });
      }
    if (P.giant.k === 'heart')
      for (let k = 0; k < 6; k++)
        for (const d of [-1, 1]) {
          const a = d * (0.5 + k * 0.42),
            R = 25 + (k % 2) * 2,
            lx = Math.sin(a) * R,
            lz = -Math.cos(a) * R;
          addCollider({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r: 2.1 });
        }
    const L = toWorld(id, P.lair),
      g = new Geo(),
      rr = RNG(hashStr(id + 'lair'));
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU,
        R = 27,
        h = rr.range(2, 5),
        px = Math.cos(a) * R,
        pz = Math.sin(a) * R;
      if (roadDist(L[0] + px, L[1] + pz) < 5) continue;
      g.at(
        px,
        height(L[0] + px, L[1] + pz) - height(...L) - 0.5,
        pz,
        rr.range(-0.15, 0.15),
        rr() * 6,
        rr.range(-0.15, 0.15),
      )
        .box(0, 0, 0, 1.7, h, 1.2, { kind: K.stone, color: ZONES[ZI[id]].rock, bevel: 0.3, taper: 0.75 })
        .reset();
      addCollider({ x: L[0] + px, z: L[1] + pz, r: 1.1 });
    }
    placeMesh(scene, g, L[0], height(...L), L[1]);
  }
  tick(0.8);
  await pause();
  // the Burned Field: pyre of six poles, beacons, siege wrecks, truce camp
  const g = new Geo();
  g.cyl(0, -1, 0, 9, 1.6, { top: 7.6, seg: 18, kind: K.brick, color: '#6a5e5c' });
  g.cyl(0, 0.4, 0, 5.5, 0.8, { top: 5, seg: 14, kind: K.brick, color: '#5a4e4c' });
  ['#4a6f9a', '#5f8a3a', '#8a8580', '#3a3a5a', '#a8602e', '#6a4a9a'].forEach((c, k) => {
    const a = (k / 6) * TAU;
    g.at(Math.cos(a) * 3.2, 1, Math.sin(a) * 3.2, 0, -a, -0.12);
    g.cyl(0, 0, 0, 0.24, 13, { top: 0.14, kind: K.bark, color: '#2c2422' });
    g.box(0, 11.4, 0, 0.16, 0.16, 3, { kind: K.bark, color: '#2c2422' });
    const pts = [],
      f = [];
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 5; j++) {
        const tear = j === 5 ? Math.sin(i * 7 + k) * 0.9 : 0;
        pts.push([0.12 + Math.sin(j * 0.9 + i) * 0.15, 11.3 - j * 0.95 + tear, -1.3 + i * 0.65]);
      }
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        if ((i * 3 + j * 5 + k) % 7 === 0) continue;
        const b = i * 6 + j;
        f.push([b, b + 1, b + 7, b + 6]);
      }
    const cc = rgb(c);
    g.poly(pts, f, { double: 1, kind: K.cloth, color: (x, y) => mix('#1c1614', cc, clamp((y - 6.5) / 6)) });
    g.reset();
  });
  g.ball(0, 1.6, 0, 3.4, 1, 3.4, { kind: K.stone, color: '#ff7a2a', glow: 0.8, seg: 12 });
  placeMesh(scene, g, 0, height(0, 0), 0);
  addCollider({ x: 0, z: 0, r: 5.6 });
  fires.push([0, height(0, 0) + 2, 0, 4]);
  lights.push({ x: 0, y: height(0, 0) + 5, z: 0, c: '#ff8a3a', r: 34 });
  const rr = RNG(99);
  for (let k = 0; k < 9; k++) {
    const a = rr() * TAU,
      R = rr.range(40, 165),
      x = Math.cos(a) * R,
      z = Math.sin(a) * R;
    if (roadDist(x, z) < 7 || FLAT.some(f => Math.hypot(f[0] - x, f[1] - z) < f[2] + 8)) continue;
    placeMesh(scene, siege(rr), x, height(x, z), z, rr() * TAU);
    addCollider({ x, z, r: 2.6, top: height(x, z) + 3 });
  }
  const A = new Geo();
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * TAU,
      x = Math.cos(a) * 20.5,
      z = Math.sin(a) * 20.5,
      gate = roadDist(ARENA[0] + x, ARENA[1] + z) < 5.5;
    if (gate) continue;
    A.at(x, 0, z, 0, -a, 0)
      .box(0, -1, 0, 1.1, 3.6, 4.6, { kind: K.brick, color: '#b88a60', bevel: 0.1 })
      .box(0, 2.6, 0, 1.5, 0.35, 4.7, { kind: K.wood, color: '#7a4a2a' });
    if (k % 4 === 0)
      A.cyl(-0.2, 2.5, 0, 0.3, 5, { kind: K.wood, color: '#7a4a2a' }).ball(-0.2, 7.7, 0, 0.55, 0.6, 0.55, {
        color: '#ffb040',
        glow: 0.9,
        seg: 8,
      });
    A.reset();
    addCollider({ x: ARENA[0] + x, z: ARENA[1] + z, hw: 0.8, hd: 2.4, a: -a, top: height(...ARENA) + 3.2 });
  }
  placeMesh(scene, A, ARENA[0], height(...ARENA), ARENA[1]);
  const C = FIELD.camp,
    cg = new Geo();
  placeInto(cg, tent(STYLE.vale, rr, 3.6), C[0] - 9, C[1] + 4, 1.2);
  placeInto(cg, tent(STYLE.amber, rr, 3.2), C[0] + 9, C[1] + 5, -1.2);
  placeInto(cg, waystone('#ffcf7a'), C[0] - 5, C[1] - 5, 0.4);
  for (const s of [-1, 1]) placeInto(cg, lampPost(STYLE.vale), C[0] + s * 4, C[1] + 8, 0);
  placeMesh(scene, cg, 0, 0, 0);
  addCollider({ x: C[0] - 9, z: C[1] + 4, r: 3.7, cam: 1 });
  addCollider({ x: C[0] + 9, z: C[1] + 5, r: 3.3, cam: 1 });
  addCollider({ x: C[0] - 5, z: C[1] - 5, r: 1.15, cam: 1, top: height(C[0] - 5, C[1] - 5) + 4 });
  // Vhar's heart glows inside the hill
  tick(1);
  await pause();
}
function siege(r) {
  const g = new Geo(),
    c = '#4a3a30';
  g.at(0, 0.9, 0, 0, 0, 0.18)
    .box(0, 0, 0, 5, 0.5, 0.4, { kind: K.wood, color: c })
    .box(0, 0, 1.8, 5, 0.5, 0.4, { kind: K.wood, color: c })
    .box(-1.8, 0, 0.9, 0.4, 0.5, 2, { kind: K.wood, color: c })
    .box(1.8, 0, 0.9, 0.4, 0.5, 2, { kind: K.wood, color: c })
    .tube(
      [
        [0, 0.4, 0.9],
        [1.6, 3.4, 0.9],
        [2.6, 5.4, 1.1],
      ],
      [0.26, 0.22, 0.16],
      { kind: K.wood, color: c },
    )
    .reset();
  for (const [x, z, s] of [
    [-1.8, -0.4, 1],
    [1.8, -0.4, 1],
    [-1.8, 2.3, 0],
  ])
    if (s)
      g.at(x, 1, z, Math.PI / 2, 0, 0)
        .loft(
          [
            { p: [0, 0, 0], rx: 1 },
            { p: [0, 0.22, 0], rx: 1 },
          ],
          { seg: 12, kind: K.wood, color: '#5a4636' },
        )
        .reset();
  g.tube(
    [
      [3, 0.1, 2],
      [4.5, 0.2, 3.6],
    ],
    0.16,
    { kind: K.wood, color: c },
  );
  return g;
}

// ---- interactive things --------------------------------------------------------------
export function questObject(k) {
  const g = new Geo(),
    r = RNG(hashStr(k));
  if (k === 'lantern') {
    g.at(0, 0.3, 0, 0, 0.3, 1.3)
      .box(0, -0.35, 0, 0.5, 0.7, 0.5, { color: '#ffc860', glow: 0.15, bevel: 0.05 })
      .cone(0, 0.36, 0, 0.46, 0.4, { seg: 4, kind: K.plate, color: '#5a4a40' })
      .box(0, -0.42, 0, 0.62, 0.12, 0.62, { kind: K.plate, color: '#5a4a40' })
      .reset();
    g.at(0.3, 0, 0.5, 0.5, 0, 0.8).cyl(0, 0, 0, 0.09, 2.4, { kind: K.wood, color: '#6a4528' }).reset();
  } else if (k === 'spore') {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        d = i ? 0.5 : 0,
        s = i ? 0.26 : 0.48;
      g.tube(
        [
          [Math.cos(a) * d, -0.1, Math.sin(a) * d],
          [Math.cos(a) * d * 1.2, s * 1.4, Math.sin(a) * d * 1.2],
        ],
        0.07,
        { color: '#c8b8d8', kind: K.skin },
      );
      g.ball(Math.cos(a) * d * 1.2, s * 1.7, Math.sin(a) * d * 1.2, s, s * 1.1, s, {
        color: '#b86aff',
        kind: K.skin,
        glow: 0.55,
      });
    }
  } else if (k === 'amberore') {
    g.ball(0, 0.2, 0, 1.1, 0.8, 1, { kind: K.stone, color: '#a0643c', seg: 9 });
    for (let i = 0; i < 6; i++)
      g.at(r.range(-0.6, 0.6), 0.4, r.range(-0.6, 0.6), r.range(-0.7, 0.7), i, r.range(-0.7, 0.7))
        .shard(0, 0, 0, 0.2, 0.95, { color: '#ffab2a', glow: 0.5 })
        .reset();
  } else if (k === 'bell') {
    g.at(0, 0.2, 0, 0.35, 0, 0.3)
      .loft(
        [
          { p: [0, 0, 0], rx: 1 },
          { p: [0, 0.25, 0], rx: 0.82 },
          { p: [0, 0.9, 0], rx: 0.58 },
          { p: [0, 1.3, 0], rx: 0.44 },
          { p: [0, 1.5, 0], rx: 0.12 },
        ],
        { seg: 12, kind: K.plate, color: '#6fa08a' },
      )
      .tube(
        [
          [-0.2, 1.5, 0],
          [0, 1.85, 0],
          [0.2, 1.5, 0],
        ],
        0.07,
        { kind: K.plate, color: '#6fa08a' },
      )
      .reset();
    g.ball(0, 0.1, 0, 1.3, 0.3, 1.3, { kind: K.stone, color: '#6a7058' });
  } else if (k === 'cairn') {
    for (let i = 0; i < 6; i++) {
      const s = 0.5 - i * 0.05;
      g.ball(r.range(-0.8, 0.8), s * 0.5, r.range(-0.8, 0.8), s, s * 0.55, s * 0.85, {
        kind: K.stone,
        color: shade('#9aa6ba', r.range(0.8, 1.1)),
        seg: 8,
      });
    }
  } else if (k.startsWith('herb_')) {
    const col = FINDS[k.slice(5)].col;
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        d = i ? 0.28 + r() * 0.22 : 0,
        h = i ? 0.45 + r() * 0.3 : 0.85,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        tx = x * 1.5,
        tz = z * 1.5;
      g.tube(
        [
          [x * 0.5, -0.1, z * 0.5],
          [x, h * 0.6, z],
          [tx, h, tz],
        ],
        [0.035, 0.028, 0.02],
        { color: '#3f7a3a' },
      );
      for (let j = 0; j < 6; j++) {
        const b = (j / 6) * TAU;
        g.ball(tx + Math.cos(b) * 0.1, h, tz + Math.sin(b) * 0.1, 0.085, 0.035, 0.085, {
          color: col,
          glow: 0.45,
          seg: 6,
        });
      }
      g.ball(tx, h + 0.02, tz, 0.06, 0.05, 0.06, { color: '#fff2c0', glow: 0.5, seg: 6 });
    }
  } else if (k.startsWith('banner_')) {
    const id = k.slice(7),
      cl = {
        vale: '#9a2f2a',
        gloam: '#5a4696',
        amber: '#c0802a',
        moor: '#2f7a66',
        frost: '#3a62a0',
        cinder: '#7a2622',
      }[id],
      wd = { kind: K.wood, color: '#4a3324' },
      tr = { kind: K.cloth, color: '#e8d8b0' },
      L = 6;
    g.at(0, 0, 0, 0.05, 0, 0.06);
    g.cyl(0, -0.4, 0, 0.07, 4.5, { ...wd, seg: 7 })
      .box(0, 3.5, 0.06, 1.5, 0.1, 0.1, wd)
      .ball(0, 4.16, 0, 0.12, 0.17, 0.12, { kind: K.plate, color: '#a8925a', seg: 8 });
    for (let i = 0; i < L; i++)
      for (const q of [-1, 0, 1]) {
        const t = i / L,
          wv = z => 0.14 + Math.sin(z * 5 + q * 0.9) * 0.07 * (0.3 + z),
          rag = i === L - 1 ? (q ? 0.42 : 0.22) : 0.37;
        g.box(q * 0.4, 3.5 - (i + 1) * 0.36 + (0.37 - rag), wv(t), 0.41, rag, 0.035, {
          kind: K.cloth,
          color: shade(cl, i % 2 ? 0.94 : 1.04),
          bevel: 0.005,
        });
        if (i === 0 || i === 4) g.box(q * 0.4, 3.5 - (i + 1) * 0.36 + 0.12, wv(t) + 0.022, 0.41, 0.09, 0.02, tr);
      }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      g.box(Math.cos(a) * 0.24, 2.48 + Math.sin(a) * 0.24, 0.235, 0.12, 0.12, 0.03, tr);
    }
    g.ball(0, 2.54, 0.235, 0.11, 0.11, 0.03, { ...tr, seg: 10 });
    g.reset();
    for (let i = 0; i < 5; i++)
      g.ball(Math.cos(i * 1.26) * 0.3, 0.05, Math.sin(i * 1.26) * 0.3, 0.26, 0.2, 0.24, {
        kind: K.stone,
        color: '#7a746c',
        seg: 7,
      });
  } else if (k.startsWith('crate_')) {
    const w = { kind: K.wood, color: '#96683c' },
      d = { kind: K.wood, color: '#5a3c22' },
      crate = (S, H) => {
        g.box(0, 0, 0, S, H, S, w);
        for (const y of [0, H - 0.1]) g.box(0, y, 0, S + 0.07, 0.1, S + 0.07, d);
        for (const a of [-1, 1]) for (const b of [-1, 1]) g.box((a * S) / 2, 0, (b * S) / 2, 0.1, H, 0.1, d);
      };
    g.at(0, -0.08, 0, 0.06, 0.4, 0.1);
    crate(0.95, 0.85);
    g.reset();
    g.at(1.05, -0.04, 0.4, 0, 1.1, 0);
    crate(0.55, 0.5);
    g.reset();
    g.ball(-0.8, 0.2, 0.5, 0.3, 0.27, 0.26, { kind: K.cloth, color: '#c8b48a', seg: 9 }).ball(
      -0.8,
      0.47,
      0.5,
      0.09,
      0.1,
      0.09,
      { kind: K.cloth, color: '#b09a70', seg: 7 },
    );
  } else if (k.startsWith('box_')) strongbox(g, 0);
  else if (k.startsWith('sack_')) {
    for (const [x, z, s] of [
      [0, 0, 0.5],
      [0.72, 0.2, 0.4],
      [-0.55, 0.42, 0.36],
      [0.15, 0.62, 0.3],
    ]) {
      g.loft(
        [
          { p: [x, 0, z], rx: s * 0.8 },
          { p: [x, s * 0.35, z], rx: s },
          { p: [x, s * 0.95, z], rx: s * 0.8 },
          { p: [x, s * 1.3, z], rx: s * 0.26 },
          { p: [x + 0.03, s * 1.5, z], rx: s * 0.4 },
        ],
        { seg: 12, kind: K.cloth, color: shade('#c8a870', r.range(0.85, 1.08)) },
      );
      g.cyl(x, s * 1.24, z, s * 0.29, 0.06, { kind: K.wood, color: '#7a5a34', seg: 9 });
    }
    g.at(-0.3, 0.5, 0.1, 0.3, 0, 1)
      .cyl(0, 0, 0, 0.05, 0.5, { kind: K.plate, color: '#d8b04a', seg: 7 })
      .ball(0, 0.55, 0, 0.11, 0.13, 0.11, { kind: K.plate, color: '#d8b04a', seg: 8 })
      .reset();
  } else if (k.startsWith('hen_') || k.startsWith('cage_')) {
    const big = k[0] === 'c',
      S = big ? 1.7 : 1,
      H = big ? 2.3 : 1,
      c = big ? '#4a4448' : '#7a5a38',
      kd = big ? K.plate : K.wood;
    g.box(0, 0, 0, S, 0.12, S, { kind: K.wood, color: '#5a4028' }).box(0, H, 0, S + 0.1, 0.12, S + 0.1, {
      kind: K.wood,
      color: '#5a4028',
    });
    const n = big ? 6 : 5;
    for (let i = 0; i <= n; i++)
      for (const q of [-1, 1]) {
        const x = (i / n - 0.5) * (S - 0.08);
        g.cyl(x, 0.1, q * (S / 2 - 0.05), 0.035, H - 0.05, { kind: kd, color: c, seg: 5 });
        g.cyl(q * (S / 2 - 0.05), 0.1, x, 0.035, H - 0.05, { kind: kd, color: c, seg: 5 });
      }
    if (big) {
      g.box(0.3, H * 0.45, S / 2, 0.3, 0.36, 0.12, { kind: K.plate, color: '#b8903a', bevel: 0.05 });
      g.ball(0, 0.2, 0, 0.6, 0.12, 0.5, { kind: K.thatch, color: '#c8a85a', seg: 9 });
    } else {
      g.ball(0, 0.4, 0, 0.25, 0.23, 0.32, { kind: K.fur, color: '#c8683a', seg: 11 })
        .ball(0, 0.66, 0.24, 0.12, 0.14, 0.12, { kind: K.fur, color: '#d87a44', seg: 9 })
        .cone(0, 0.64, 0.34, 0.045, 0.13, { color: '#e8b03a', seg: 5 })
        .box(0, 0.77, 0.24, 0.03, 0.1, 0.15, { color: '#c8281c' });
      g.tube(
        [
          [0, 0.45, -0.25],
          [0, 0.72, -0.42],
        ],
        [0.12, 0.03],
        { kind: K.fur, color: '#3a2a24', seg: 7 },
      );
    }
  } else if (k.startsWith('page_')) {
    g.cyl(0, -0.3, 0, 0.1, 1.7, { kind: K.wood, color: '#4a3a40', seg: 7 });
    g.at(0, 1.05, 0.1, 0.12, 0, 0.08).box(0, -0.35, 0, 0.62, 0.8, 0.03, {
      kind: K.cloth,
      color: '#efe2c0',
      bevel: 0.005,
    });
    for (let i = 0; i < 6; i++)
      g.box(-0.02 - (i % 2) * 0.05, 0.3 - i * 0.1, 0.025, 0.42 - (i % 3) * 0.08, 0.03, 0.01, { color: '#3a2a24' });
    g.box(0, 0.36, 0.04, 0.07, 0.07, 0.05, { kind: K.plate, color: '#8a8a92' }).reset();
  } else if (k.startsWith('keg_')) {
    for (const [x, z] of [
      [0, 0, 0],
      [0.8, 0.25, 0.4],
      [0.35, -0.62, 1],
    ]) {
      barrel(g, x, z, 0.85);
      g.box(x, 0.38, z + 0.39, 0.3, 0.24, 0.05, { color: '#a8281c' });
    }
    g.tube(
      [
        [0, 0.86, 0],
        [0.1, 1.1, 0.05],
        [0.3, 1.05, 0.2],
        [0.5, 0.5, 0.5],
        [0.75, 0.06, 0.8],
      ],
      0.025,
      { kind: K.cloth, color: '#e8dcc0', seg: 5 },
    );
  } else if (k.startsWith('lamp_')) {
    g.cyl(0, -0.5, 0, 0.1, 3.2, { kind: K.wood, color: '#5a4a34', seg: 7 })
      .box(0.35, 2.55, 0, 0.9, 0.1, 0.1, { kind: K.wood, color: '#5a4a34' })
      .box(0.68, 1.9, 0, 0.42, 0.55, 0.42, { color: '#8affa0', glow: 1, bevel: 0.05 })
      .cone(0.68, 2.45, 0, 0.36, 0.26, { seg: 4, kind: K.plate, color: '#3a4440' })
      .box(0.68, 1.82, 0, 0.5, 0.1, 0.5, { kind: K.plate, color: '#3a4440' });
  } else if (k.startsWith('flag_')) {
    g.cyl(0, -0.5, 0, 0.09, 5, { kind: K.wood, color: '#2e2424', seg: 7 })
      .box(0, 4.1, 0.08, 1.5, 0.1, 0.1, { kind: K.wood, color: '#2e2424' })
      .cone(0, 4.5, 0, 0.11, 0.5, { kind: K.plate, color: '#c8a24a', seg: 6 });
    g.sheet(6, 8, (u, v) => [(u - 0.5) * 1.35, 4.08 - v * 2.4, 0.16 + Math.sin(v * 5 + u * 3) * 0.08 * v], {
      kind: K.cloth,
      col: (u, v) =>
        Math.abs(Math.hypot((u - 0.5) * 1.35, (v - 0.28) * 2.4) - 0.2) < 0.08 ||
        (Math.abs(u - 0.5) < 0.05 && v > 0.36 && v < 0.72) ||
        (v > 0.6 && v < 0.7 && u > 0.5 && u < 0.72)
          ? rgb('#d8b04a')
          : shade('#2a2028', 1.3 - 0.4 * v),
    });
    for (let i = 0; i < 5; i++)
      g.ball(Math.cos(i * 1.26) * 0.32, 0.05, Math.sin(i * 1.26) * 0.32, 0.27, 0.2, 0.25, {
        kind: K.stone,
        color: '#5a5054',
        seg: 7,
      });
  } else if (k.startsWith('scrap_')) {
    g.at(0, 0.1, 0, 0.3, 0.4, 0.5)
      .cyl(0, 0, 0, 0.55, 0.1, { kind: K.wood, color: '#4a6f9a', seg: 14 })
      .ball(0, 0.1, 0, 0.16, 0.1, 0.16, { kind: K.plate, color: '#b8b4aa', seg: 8 })
      .reset();
    g.at(0.5, 0.05, 0.3, 0, 0.8, 1.2).cyl(0, 0, 0, 0.05, 1.5, { kind: K.wood, color: '#6a4a2e', seg: 6 }).reset();
    g.ball(-0.5, 0.2, 0.35, 0.27, 0.28, 0.27, { kind: K.plate, color: '#9a9aa2', seg: 10 });
    g.at(0.1, 0.1, 0.7, 0, 0.3, 0.1).box(0, 0, 0, 0.8, 0.12, 0.5, { kind: K.cloth, color: '#a8462e' }).reset();
    for (let i = 0; i < 6; i++)
      g.ball(r.range(-0.7, 0.7), 0.05, r.range(-0.4, 0.8), 0.09, 0.05, 0.09, {
        kind: K.plate,
        color: '#d8a83a',
        seg: 6,
      });
  } else {
    g.cyl(0, -0.3, 0, 1.5, 0.55, { seg: 10, kind: K.brick, color: '#6a5a5a' });
    g.loft(
      [
        { p: [0, 0.25, 0], rx: 1.1 },
        { p: [0, 0.34, 0], rx: 1.05 },
      ],
      { seg: 6, color: '#ff8a3a', glow: 0.7 },
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.box(Math.cos(a) * 1.25, 0.2, Math.sin(a) * 1.25, 0.35, 0.7, 0.35, {
        kind: K.stone,
        color: '#7a6a6a',
        taper: 0.7,
      });
    }
  }
  return g.build();
}
export function doneObject(k) {
  const g = new Geo();
  if (k === 'lantern') {
    g.cyl(0, 0, 0, 0.1, 2.6, { kind: K.wood, color: '#6a4528' })
      .box(0, 2.6, 0, 0.5, 0.65, 0.5, { color: '#ffd070', glow: 1, bevel: 0.05 })
      .cone(0, 3.24, 0, 0.46, 0.4, { seg: 4, kind: K.plate, color: '#5a4a40' });
  } else if (k === 'cairn') {
    for (let i = 0; i < 6; i++) {
      const s = 0.62 - i * 0.08;
      g.ball(0, 0.3 + i * 0.42, 0, s, 0.26, s * 0.9, { kind: K.stone, color: '#9aa6ba', seg: 8 });
    }
  } else if (k.startsWith('box_')) strongbox(g, 1);
  else if (k.startsWith('lamp_')) {
    g.cyl(0, -0.5, 0, 0.1, 3.2, { kind: K.wood, color: '#5a4a34', seg: 7 })
      .box(0.35, 2.55, 0, 0.9, 0.1, 0.1, { kind: K.wood, color: '#5a4a34' })
      .box(0.68, 1.9, 0, 0.42, 0.55, 0.42, { color: '#26302a', bevel: 0.05 })
      .cone(0.68, 2.45, 0, 0.36, 0.26, { seg: 4, kind: K.plate, color: '#3a4440' });
  } else if (k.startsWith('hen_') || k.startsWith('cage_')) {
    const S = k[0] === 'c' ? 1.7 : 1;
    g.box(0, 0, 0, S, 0.12, S, { kind: K.wood, color: '#5a4028' });
    g.ball(0, 0.14, 0, S * 0.36, 0.08, S * 0.32, { kind: K.thatch, color: '#c8a85a', seg: 9 });
  } else return null;
  return g.build();
}
function strongbox(g, open) {
  const w = { kind: K.wood, color: '#6e4526' },
    m = { kind: K.plate, color: '#b8903a' };
  g.box(0, 0, 0, 1.5, 0.72, 0.95, { ...w, bevel: 0.06 });
  for (const x of [-0.6, 0, 0.6]) g.box(x, -0.01, 0, 0.14, 0.75, 1, m);
  g.box(0, 0.62, 0, 1.56, 0.12, 1.01, m);
  const lid = new Geo();
  lid
    .at(0, 0, 0.48, 0, 0, Math.PI / 2)
    .loft(
      [
        { p: [0, -0.75, 0], rx: 0.32, rz: 0.48 },
        { p: [0, 0.75, 0], rx: 0.32, rz: 0.48 },
      ],
      { seg: 16, cap: 1, ...w },
    )
    .reset();
  for (const x of [-0.6, 0, 0.6])
    lid
      .at(x, 0, 0.48, 0, 0, Math.PI / 2)
      .loft(
        [
          { p: [0, -0.07, 0], rx: 0.345, rz: 0.505 },
          { p: [0, 0.07, 0], rx: 0.345, rz: 0.505 },
        ],
        { seg: 16, ...m },
      )
      .reset();
  g.add(lid, new THREE.Matrix4().makeRotationX(open ? -1.75 : 0).setPosition(0, 0.7, -0.48));
  if (open) g.box(0, 0.66, 0, 1.3, 0.04, 0.78, { color: '#1a110c' });
  else {
    g.box(0, 0.5, 0.5, 0.34, 0.4, 0.1, { ...m, bevel: 0.04 }).ball(0, 0.68, 0.56, 0.06, 0.08, 0.03, {
      color: '#17100c',
      seg: 7,
    });
  }
}
export function beaconMesh() {
  const g = new Geo();
  g.cyl(0, -1, 0, 4, 1.4, { top: 3.4, seg: 12, kind: K.brick, color: '#6a605e' });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    g.tube(
      [
        [Math.cos(a) * 2, 0.3, Math.sin(a) * 2],
        [Math.cos(a) * 1.7, 2.6, Math.sin(a) * 1.7],
        [Math.cos(a) * 1, 4.4, Math.sin(a) * 1],
      ],
      [0.3, 0.22, 0.16],
      { kind: K.plate, color: '#4a4244' },
    );
  }
  g.loft(
    [
      { p: [0, 4, 0], rx: 0.7 },
      { p: [0, 4.5, 0], rx: 1.4 },
      { p: [0, 5, 0], rx: 1.6 },
      { p: [0, 4.8, 0], rx: 1.3 },
    ],
    { seg: 10, kind: K.plate, color: '#5a4e4c' },
  );
  return g;
}
export { placeMesh, placeInto, STYLE, tent, crate, roof };
