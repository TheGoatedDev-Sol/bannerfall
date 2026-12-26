// Mesh builder. Everything in the world is modelled in code from these primitives.
// Each vertex carries colour, a surface kind (cloth, plate, stone...), shine and glow, so one painted
// material can draw everything and a whole character or house is a single draw call.
import * as THREE from 'three';
export const K = {
  plain: 0,
  cloth: 1,
  leather: 2,
  mail: 3,
  plate: 4,
  fur: 5,
  skin: 6,
  wood: 7,
  stone: 8,
  leaf: 9,
  shingle: 10,
  brick: 11,
  crystal: 12,
  bark: 13,
  thatch: 14,
  scale: 15,
};
const SPEC = {
  0: 0.05,
  1: 0.03,
  2: 0.16,
  3: 0.55,
  4: 0.9,
  5: 0.06,
  6: 0.1,
  7: 0.06,
  8: 0.05,
  9: 0.05,
  10: 0.05,
  11: 0.04,
  12: 0.9,
  13: 0.03,
  14: 0.02,
  15: 0.3,
};
const _c = new THREE.Color(),
  _v = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3();
const cache = new Map();
export const rgb = h => {
  if (Array.isArray(h)) return h;
  let c = cache.get(h);
  if (!c) {
    _c.set(h);
    c = [_c.r, _c.g, _c.b];
    cache.set(h, c);
  }
  return c;
};
export const mix = (a, b, t) => {
  a = rgb(a);
  b = rgb(b);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
export const shade = (a, f) => {
  a = rgb(a);
  return [a[0] * f, a[1] * f, a[2] * f];
};

export const blendB = (a, b, t) => {
  if (a === b || t <= 0) return a;
  if (t >= 1) return b;
  const m = new Map();
  for (const [i, w] of a) m.set(i, (m.get(i) || 0) + w * (1 - t));
  for (const [i, w] of b) m.set(i, (m.get(i) || 0) + w * t);
  return [...m].sort((x, y) => y[1] - x[1]).slice(0, 4);
};
const cr = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// Catmull-Rom between rings, so a handful of rings becomes a smooth, sculpted surface
function smoothRings(R, n, dB) {
  const out = [],
    N = R.length,
    one = () => 1;
  for (let i = 0; i < N - 1; i++) {
    const a = R[Math.max(0, i - 1)],
      b = R[i],
      c = R[i + 1],
      d = R[Math.min(N - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      if (!k) {
        out.push(b);
        continue;
      }
      const v = g => cr(g(a), g(b), g(c), g(d), t),
        L = (x, y) => x.map((q, j) => q + (y[j] - q) * t),
        fb = b.f || one,
        fc = c.f || one;
      out.push({
        p: [0, 1, 2].map(j => v(r => r.p[j])),
        rx: Math.max(
          0.0005,
          v(r => r.rx),
        ),
        rz: Math.max(
          0.0005,
          v(r => r.rz ?? r.rx),
        ),
        sq: b.sq || c.sq ? (b.sq ?? 1) * (1 - t) + (c.sq ?? 1) * t : undefined,
        u: b.u || c.u ? L(b.u || [1, 0, 0], c.u || [1, 0, 0]) : null,
        v: b.v || c.v ? L(b.v || [0, 0, 1], c.v || [0, 0, 1]) : null,
        f: b.f || c.f ? q => fb(q) * (1 - t) + fc(q) * t : null,
        c: b.c && c.c ? mix(b.c, c.c, t) : b.c || c.c || null,
        b: b.b || c.b ? blendB(b.b || dB, c.b || dB, t) : null,
        bf: b.bf || c.bf ? q => blendB(b.bf ? b.bf(q) : b.b || dB, c.bf ? c.bf(q) : c.b || dB, t) : null,
      });
    }
  }
  out.push(R[N - 1]);
  return out;
}
export const LOD = { q: 1 }; // lower while building the version seen from far away
export class Geo {
  constructor() {
    this.fl = [];
    this.p = [];
    this.n = [];
    this.c = [];
    this.s = [];
    this.i = [];
    this.bi = [];
    this.bw = [];
    this.m = null;
    this.skin = false;
    this.defB = [[0, 1]];
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    this.m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      q,
      Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s),
    );
    return this;
  }
  with(m) {
    this.m = m;
    return this;
  }
  reset() {
    this.m = null;
    return this;
  }
  count() {
    return this.p.length / 3;
  }
  _tri(a, b, c) {
    this.i.push(a, b, c);
  }
  _finish(start, iStart, o) {
    // transform, normals, colour for the vertices since start
    const { kind = 0, color = 0x888888, glow = 0, b = this.defB } = o,
      kf = typeof kind === 'function' ? kind : null;
    const end = this.count();
    if (o.warp)
      for (let v = start; v < end; v++) {
        const r = o.warp(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
        this.p[v * 3] = r[0];
        this.p[v * 3 + 1] = r[1];
        this.p[v * 3 + 2] = r[2];
      }
    if (this.m)
      for (let v = start; v < end; v++) {
        _v.fromArray(this.p, v * 3).applyMatrix4(this.m);
        _v.toArray(this.p, v * 3);
      }
    const flip = this.m && this.m.determinant() < 0;
    if (flip)
      for (let k = iStart; k < this.i.length; k += 3) {
        const t = this.i[k];
        this.i[k] = this.i[k + 1];
        this.i[k + 1] = t;
      }
    for (let v = start; v < end; v++) this.n.push(0, 0, 0);
    for (let k = iStart; k < (o.nEnd ?? this.i.length); k += 3) {
      const A = this.i[k],
        B = this.i[k + 1],
        C = this.i[k + 2];
      _a.fromArray(this.p, A * 3);
      _b.fromArray(this.p, B * 3).sub(_a);
      _v.fromArray(this.p, C * 3).sub(_a);
      _n.crossVectors(_b, _v);
      for (const q of [A, B, C]) {
        this.n[q * 3] += _n.x;
        this.n[q * 3 + 1] += _n.y;
        this.n[q * 3 + 2] += _n.z;
      }
    }
    for (let v = start; v < end; v++) {
      _n.fromArray(this.n, v * 3);
      if (_n.lengthSq() < 1e-14) _n.set(0, 1, 0);
      _n.normalize().toArray(this.n, v * 3);
    }
    const f = typeof color === 'function' ? color : null,
      c0 = f ? null : rgb(color);
    let minY = 1e9,
      maxY = -1e9;
    if (!f)
      for (let v = start; v < end; v++) {
        const y = this.p[v * 3 + 1];
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    const ao = o.ao ?? 0.22,
      h = Math.max(1e-4, maxY - minY);
    for (let v = start; v < end; v++) {
      let c;
      if (f) c = rgb(f(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2], v - start));
      else {
        const k = 1 - ao + (ao * 1.5 * (this.p[v * 3 + 1] - minY)) / h;
        c = [c0[0] * k, c0[1] * k, c0[2] * k];
      }
      const kd = kf ? kf(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]) : kind;
      this.c.push(c[0], c[1], c[2]);
      this.s.push(
        kd,
        o.spec ?? SPEC[kd],
        typeof glow === 'function' ? glow(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2], v - start) : glow,
      );
      this.fl.push(
        typeof o.fl === 'function' ? o.fl(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]) : (o.fl ?? 1),
      );
    }
    if (this.skin) for (let v = this.bi.length / 4; v < end; v++) this._bone(b);
  }
  _bone(b) {
    for (let k = 0; k < 4; k++) {
      this.bi.push(b[k] ? b[k][0] : 0);
      this.bw.push(b[k] ? b[k][1] : 0);
    }
  }
  // Loft: a tube through rings {p:[x,y,z], rx, rz, c, b, sq, u, v, f}. sq>1 squares the section, f(theta) sculpts it.
  loft(rings, o = {}) {
    const lodSub = LOD.q < 1 ? 1 : o.sub;
    if (lodSub > 1 && rings.length > 2) rings = smoothRings(rings, lodSub, o.b || this.defB);
    const seg = LOD.q < 1 ? Math.max(4, Math.round((o.seg ?? 10) * LOD.q)) : (o.seg ?? 10),
      st = this.count(),
      is = this.i.length,
      cols = [],
      open = o.open || 0;
    const col = o.color ?? 0x888888;
    const arc = o.arc ?? 1,
      a0 = o.a0 ?? 0,
      closed = arc >= 1,
      cnt = closed ? seg : seg + 1;
    for (const r of rings) {
      const u = r.u || [1, 0, 0],
        v = r.v || [0, 0, 1];
      for (let k = 0; k < cnt; k++) {
        const t = a0 + (k / seg) * Math.PI * 2 * arc;
        let cx = Math.cos(t),
          sz = Math.sin(t);
        const sq = r.sq ?? o.sq ?? 1;
        if (sq !== 1) {
          cx = Math.sign(cx) * Math.abs(cx) ** (1 / sq);
          sz = Math.sign(sz) * Math.abs(sz) ** (1 / sq);
        }
        const f = r.f ? r.f(t) : 1;
        cx *= r.rx * f;
        sz *= (r.rz ?? r.rx) * f;
        if (r.at) this.p.push(...r.at(cx / (r.rx * f), sz / ((r.rz ?? r.rx) * f)));
        else
          this.p.push(r.p[0] + u[0] * cx + v[0] * sz, r.p[1] + u[1] * cx + v[1] * sz, r.p[2] + u[2] * cx + v[2] * sz);
        if (r.c) cols.push(r.c);
        else cols.push(null);
        if (this.skin) this._bone(r.bf ? r.bf(t) : r.b || o.b || this.defB);
      }
    }
    const N = rings.length,
      back = [];
    // rings may run either way along the path: work out which side is outside
    let turn = 0;
    for (let j = 0; j < N - 1; j++) {
      const r = rings[j],
        u = r.u || [1, 0, 0],
        v = r.v || [0, 0, 1],
        d = [0, 1, 2].map(q => rings[j + 1].p[q] - r.p[q]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      turn += (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) * (r.rx + (r.rz ?? r.rx) + 0.001);
    }
    const inv = turn > 1e-9,
      tri = (a, b, c) => (inv ? this._tri(a, c, b) : this._tri(a, b, c));
    for (let j = 0; j < N - 1; j++)
      for (let k = 0; k < seg; k++) {
        const k1 = closed ? (k + 1) % seg : k + 1,
          a = st + j * cnt + k,
          b = st + j * cnt + k1,
          c = a + cnt,
          d = b + cnt;
        tri(a, c, b);
        tri(b, c, d);
        if (o.double) back.push(...(inv ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    if (!open && closed)
      for (const [j, dir] of [
        [0, 1],
        [N - 1, -1],
      ]) {
        if (j === 0 && o.open0) continue;
        if (j && o.open1) continue;
        const r = rings[j],
          ci = this.count();
        this.p.push(...r.p);
        cols.push(r.c || null);
        if (this.skin) this._bone(r.bf ? r.bf(0) : r.b || o.b || this.defB);
        for (let k = 0; k < seg; k++) {
          const a = st + j * cnt + k,
            b = st + j * cnt + ((k + 1) % seg);
          dir > 0 ? tri(ci, a, b) : tri(ci, b, a);
        }
      }
    o = { ...o, nEnd: this.i.length };
    for (const q of back) this.i.push(q);
    const f = typeof col === 'function' ? col : null;
    this._finish(st, is, {
      ...o,
      color: cols.some(Boolean) ? (x, y, z, k) => cols[k] || (f ? f(x, y, z, k) : col) : col,
    });
    return this;
  }
  // Tube along any path with automatic frames.
  tube(pts, radii, o = {}) {
    const up = new THREE.Vector3(...(o.up || [0, 0, 1]));
    const P = pts.map(p => new THREE.Vector3(...p));
    let u = null;
    const rings = [];
    for (let k = 0; k < P.length; k++) {
      const t = new THREE.Vector3().subVectors(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)]).normalize();
      if (!u) {
        if (Math.abs(t.dot(up)) > 0.95) up.set(1, 0, 0);
        u = new THREE.Vector3().crossVectors(up, t).normalize();
      } else {
        u.addScaledVector(t, -u.dot(t)).normalize();
      }
      const v = new THREE.Vector3().crossVectors(t, u);
      const r = typeof radii === 'number' ? radii : radii[k];
      const rr = Array.isArray(r) ? r : [r, r];
      rings.push({
        p: pts[k],
        rx: rr[0],
        rz: rr[1],
        u: v.toArray(),
        v: u.toArray(),
        c: o.colors ? o.colors[k] : null,
        b: o.bones ? o.bones[k] : null,
      });
    }
    return this.loft(rings, { seg: 6, ...o });
  }
  ball(x, y, z, rx, ry = rx, rz = rx, o = {}) {
    const seg = o.seg ?? 10,
      rows = o.rows ?? Math.max(4, Math.round(seg * 0.6)),
      r = [];
    for (let j = 0; j <= rows; j++) {
      const a = -Math.PI / 2 + (Math.PI * j) / rows;
      const w = Math.max(0.02, Math.cos(a));
      r.push({ p: [x, y + Math.sin(a) * ry, z], rx: rx * w, rz: rz * w, f: o.f ? t => o.f(t, a) : null });
    }
    return this.loft(r, { ...o, seg });
  }
  box(x, y, z, w, h, d, o = {}) {
    // bevelled box, centred on x,z, base at y unless mid
    const st = this.count(),
      is = this.i.length,
      hx = w / 2,
      hy = h / 2,
      hz = d / 2,
      bv = Math.min(o.bevel ?? 0.04, hx * 0.9, hy * 0.9, hz * 0.9),
      cy = o.mid ? y : y + hy;
    const tp = o.taper ?? 1,
      tz = o.taperZ ?? tp;
    const id = (sx, sy, sz, ax) => st + ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + ax;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1])
          for (let ax = 0; ax < 3; ax++) {
            const kx = sy > 0 ? tp : 1,
              kz = sy > 0 ? tz : 1;
            this.p.push(
              x + sx * (hx - (ax === 0 ? 0 : bv)) * kx,
              cy + sy * (hy - (ax === 1 ? 0 : bv)),
              z + sz * (hz - (ax === 2 ? 0 : bv)) * kz,
            );
          }
    const q = (a, b, c, d2) => {
      this._quadOut(a, b, c, d2, x, cy, z);
    };
    for (const s of [-1, 1]) {
      q(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0));
      q(id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1));
      q(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2));
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        q(id(a, b, -1, 0), id(a, b, 1, 0), id(a, b, 1, 1), id(a, b, -1, 1));
        q(id(a, -1, b, 0), id(a, 1, b, 0), id(a, 1, b, 2), id(a, -1, b, 2));
        q(id(-1, a, b, 1), id(1, a, b, 1), id(1, a, b, 2), id(-1, a, b, 2));
      }
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (const c of [-1, 1]) this._triOut(id(a, b, c, 0), id(a, b, c, 1), id(a, b, c, 2), x, cy, z);
    this._finish(st, is, o);
    return this;
  }
  _triOut(a, b, c, x, y, z) {
    _a.fromArray(this.p, a * 3);
    _b.fromArray(this.p, b * 3).sub(_a);
    _v.fromArray(this.p, c * 3).sub(_a);
    _n.crossVectors(_b, _v);
    _a.x -= x;
    _a.y -= y;
    _a.z -= z;
    _n.dot(_a) >= 0 ? this._tri(a, b, c) : this._tri(a, c, b);
  }
  _quadOut(a, b, c, d, x, y, z) {
    this._triOut(a, b, c, x, y, z);
    this._triOut(a, c, d, x, y, z);
  }
  poly(pts, faces, o = {}) {
    // flat shaded faces from points
    const st = this.count(),
      is = this.i.length;
    for (const f of faces) {
      const b = this.count();
      for (const k of f) this.p.push(...pts[k]);
      for (let k = 1; k < f.length - 1; k++) {
        this._tri(b, b + k, b + k + 1);
      }
      if (o.double) {
        const b2 = this.count();
        for (const k of f) this.p.push(...pts[k]);
        for (let k = 1; k < f.length - 1; k++) this._tri(b2, b2 + k + 1, b2 + k);
      }
    }
    this._finish(st, is, o);
    return this;
  }
  // Two-sided cloth sheet: pos(u,v) and bones(u,v) over a grid; hole(i,j) leaves tears
  sheet(nx, ny, pos, o = {}) {
    for (const side of [1, -1]) {
      const st = this.count(),
        is = this.i.length,
        cs = [];
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const u = i / nx,
            v = j / ny;
          this.p.push(...pos(u, v));
          cs.push(rgb(typeof o.col === 'function' ? o.col(u, v, side) : o.col));
          if (this.skin) this._bone(o.bones ? o.bones(u, v) : o.b || this.defB);
        }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          if (o.hole && o.hole(i, j)) continue;
          const a = st + j * (nx + 1) + i,
            b = a + 1,
            c = a + nx + 1,
            d = c + 1;
          if (side > 0) {
            this._tri(a, c, b);
            this._tri(b, c, d);
          } else {
            this._tri(a, b, c);
            this._tri(b, d, c);
          }
        }
      this._finish(st, is, { ...o, color: (x, y, z, k) => cs[k] });
    }
    return this;
  }
  cone(x, y, z, r, h, o = {}) {
    return this.loft(
      [
        { p: [x, y, z], rx: r },
        { p: [x, y + h * 0.5, z], rx: r * 0.55 },
        { p: [x, y + h, z], rx: r * 0.03 },
      ],
      { seg: 8, ...o },
    );
  }
  cyl(x, y, z, r, h, o = {}) {
    const t = o.top ?? r;
    return this.loft(
      [
        { p: [x, y, z], rx: r },
        { p: [x, y + h, z], rx: t },
      ],
      { seg: 10, ...o },
    );
  }
  shard(x, y, z, r, h, o = {}) {
    // faceted crystal
    const s = o.seg ?? 6,
      pts = [],
      f = [];
    for (let k = 0; k < s; k++) {
      const a = (k / s) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r * 0.8, y, z + Math.sin(a) * r * 0.8]);
    }
    for (let k = 0; k < s; k++) {
      const a = (k / s) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r, y + h * 0.68, z + Math.sin(a) * r]);
    }
    pts.push([x + r * 0.15, y + h, z]);
    for (let k = 0; k < s; k++) {
      const n = (k + 1) % s;
      f.push([k, s + k, s + n, n]);
      f.push([s + k, 2 * s, s + n]);
    }
    return this.poly(pts, f, { kind: K.crystal, ...o });
  }
  // soften the shading where two separately modelled parts meet, so they read as one body
  weld(a0, a1, b0, b1, D) {
    const n = this.n,
      p = this.p,
      A = [];
    for (let i = a0; i < a1; i++) {
      let best = D * D,
        at = -1;
      for (let j = b0; j < b1; j++) {
        const dx = p[i * 3] - p[j * 3],
          dy = p[i * 3 + 1] - p[j * 3 + 1],
          dz = p[i * 3 + 2] - p[j * 3 + 2],
          d = dx * dx + dy * dy + dz * dz;
        if (d < best) {
          best = d;
          at = j;
        }
      }
      if (at >= 0) A.push([i, at, 1 - Math.sqrt(best) / D]);
    }
    for (const [i, j, w] of A) {
      const m = [0, 1, 2].map(q => n[i * 3 + q] + n[j * 3 + q]),
        l = Math.hypot(...m) || 1;
      for (const v of [i, j]) {
        let L = 0;
        const o = [0, 1, 2].map(q => {
          const z = n[v * 3 + q] * (1 - w) + (m[q] / l) * w;
          L += z * z;
          return z;
        });
        L = Math.sqrt(L) || 1;
        for (let q = 0; q < 3; q++) n[v * 3 + q] = o[q] / L;
      }
    }
  }
  add(g, m) {
    // merge another Geo
    const st = this.count(),
      nm = m && new THREE.Matrix3().getNormalMatrix(m),
      flip = m && m.determinant() < 0;
    for (let k = 0; k < g.p.length; k += 3) {
      _v.fromArray(g.p, k);
      _n.fromArray(g.n, k);
      if (m) {
        _v.applyMatrix4(m);
        _n.applyMatrix3(nm).normalize();
      }
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
    }
    for (const v of g.c) this.c.push(v);
    for (const v of g.s) this.s.push(v);
    for (let k = 0; k < g.i.length; k += 3)
      flip
        ? this.i.push(st + g.i[k + 1], st + g.i[k], st + g.i[k + 2])
        : this.i.push(st + g.i[k], st + g.i[k + 1], st + g.i[k + 2]);
    if (this.skin) for (let k = 0; k < g.count(); k++) this._bone(this.defB);
    return this;
  }
  warp(fn, from = 0) {
    for (let v = from; v < this.count(); v++) {
      const r = fn(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
      this.p[v * 3] = r[0];
      this.p[v * 3 + 1] = r[1];
      this.p[v * 3 + 2] = r[2];
    }
    return this;
  }
  // shells of the furry parts, stacked outwards: seen close up they read as real hair
  shells(n) {
    const pick = [],
      map = new Int32Array(this.count()).fill(-1);
    for (let v = 0; v < this.count(); v++)
      if (this.s[v * 3] === K.fur && this.fl[v] > 0.02) {
        map[v] = pick.length;
        pick.push(v);
      }
    const tri = [];
    for (let k = 0; k < this.i.length; k += 3) {
      const a = map[this.i[k]],
        b = map[this.i[k + 1]],
        c = map[this.i[k + 2]];
      if (a >= 0 && b >= 0 && c >= 0) tri.push(a, b, c);
    }
    if (!tri.length) return null;
    const N = pick.length,
      P = new Float32Array(N * n * 3),
      Q = new Float32Array(N * n * 3),
      C = new Float32Array(N * n * 3),
      S = new Float32Array(N * n * 3),
      H = new Float32Array(N * n * 2),
      I = new Uint16Array(N * n * 4),
      W = new Float32Array(N * n * 4),
      X = new Uint32Array(tri.length * n);
    for (let l = 0; l < n; l++) {
      const o = l * N,
        h = (l + 1) / n;
      for (let k = 0; k < N; k++) {
        const v = pick[k],
          d = o + k;
        for (let j = 0; j < 3; j++) {
          P[d * 3 + j] = this.p[v * 3 + j];
          Q[d * 3 + j] = this.n[v * 3 + j];
          C[d * 3 + j] = this.c[v * 3 + j];
          S[d * 3 + j] = this.s[v * 3 + j];
        }
        H[d * 2] = h;
        H[d * 2 + 1] = this.fl[v];
        for (let j = 0; j < 4; j++) {
          I[d * 4 + j] = this.bi[v * 4 + j];
          W[d * 4 + j] = this.bw[v * 4 + j];
        }
      }
      for (let k = 0; k < tri.length; k++) X[l * tri.length + k] = o + tri[k];
    }
    const g = new THREE.BufferGeometry();
    for (const [name, a, z] of [
      ['position', P, 3],
      ['normal', Q, 3],
      ['color', C, 3],
      ['aSurf', S, 3],
      ['aShell', H, 2],
      ['skinIndex', I, 4],
      ['skinWeight', W, 4],
    ])
      g.setAttribute(name, new THREE.BufferAttribute(a, z));
    g.setIndex(new THREE.BufferAttribute(X, 1));
    return g;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.s, 3));
    g.setIndex(this.i);
    if (this.skin) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bi, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.bw, 4));
    }
    return g;
  }
}
