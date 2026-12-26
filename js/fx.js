// Spell effects: particles, projectiles, ground rings, slashes, lightning and roaming lights.
import * as THREE from 'three';
import { softDot, sparkTex, smokeTex, runeRing, glowMat } from './paint.js';
import { height } from './terrain.js';
import { TAU, lerp } from './util.js';

const V = () => new THREE.Vector3(),
  _a = V(),
  _c = new THREE.Color();
// colours for each school of magic: core, edge, smoke
export const SCHOOL = {
  fire: ['#ffd27a', '#ff6a1a', '#3a2018'],
  frost: ['#ffffff', '#6fc8ff', '#a8d8f0'],
  holy: ['#fffbe0', '#ffd24a', '#ffe9a0'],
  nature: ['#d8ff9a', '#6fbf3a', '#4a6a2a'],
  shadow: ['#e0c8ff', '#7a4ad0', '#241638'],
  blood: ['#ff8a7a', '#c81e1e', '#4a0c0c'],
  arcane: ['#ffffff', '#a88aff', '#4a3a80'],
  lightning: ['#ffffff', '#8fc8ff', '#5a78b0'],
  spirit: ['#e0fff4', '#4ae0b8', '#1f6a5a'],
  poison: ['#e0ff9a', '#7fd03a', '#3a5a1a'],
  phys: ['#fff4dc', '#d8c09a', '#8a7a64'],
  steel: ['#ffffff', '#b8c8d8', '#6a7480'],
  wind: ['#ffffff', '#c8e8f0', '#a0b8c0'],
  light: ['#ffffff', '#fff0a0', '#ffe9b0'],
  arrow: ['#fff4dc', '#c8e07a', '#8a7a64'],
  arrows: ['#fff4dc', '#d8c070', '#8a7a64'],
  quake: ['#e8c89a', '#a8784a', '#7a6248'],
  meteor: ['#fff0c0', '#ff8a2a', '#4a2a20'],
  sunburst: ['#ffffff', '#ffe27a', '#fff0b0'],
};
const N = 2600;
class Cloud {
  // one pool of billboards
  constructor(scene, tex, add) {
    this.n = 0;
    this.p = new Float32Array(N * 3);
    this.c = new Float32Array(N * 4);
    this.s = new Float32Array(N);
    this.d = [];
    for (let i = 0; i < N; i++) this.d.push({ l: 0 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('col', new THREE.BufferAttribute(this.c, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.g = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: tex }, h: { value: 800 } },
      transparent: true,
      depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader:
        'attribute vec4 col; attribute float size; varying vec4 vC; uniform float h; void main(){ vC=col; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*h/max(.1,-mv.z),420.); }',
      fragmentShader:
        'uniform sampler2D t; varying vec4 vC; void main(){ vec4 k=texture2D(t,gl_PointCoord); gl_FragColor=vec4(vC.rgb*k.rgb,vC.a*k.a); if(gl_FragColor.a<.004) discard;\n#include <colorspace_fragment>\n}',
    });
    this.m = new THREE.Points(g, m);
    this.m.frustumCulled = false;
    this.m.renderOrder = add ? 6 : 5;
    scene.add(this.m);
    this.top = 0;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, color, a = 1, grav = 0, drag = 0) {
    this.n = (this.n + 1) % N;
    const d = this.d[this.n];
    d.x = x;
    d.y = y;
    d.z = z;
    d.vx = vx;
    d.vy = vy;
    d.vz = vz;
    d.l = d.L = life;
    d.s0 = s0;
    d.s1 = s1;
    _c.set(color);
    d.r = _c.r;
    d.g = _c.g;
    d.b = _c.b;
    d.a = a;
    d.gr = grav;
    d.dr = drag;
    return d;
  }
  update(dt, h) {
    let k = 0;
    for (const d of this.d) {
      if (d.l <= 0) continue;
      d.l -= dt;
      if (d.l <= 0) continue;
      d.vy -= d.gr * dt;
      const f = 1 - d.dr * dt;
      d.vx *= f;
      d.vy *= f;
      d.vz *= f;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const u = 1 - d.l / d.L;
      this.p[k * 3] = d.x;
      this.p[k * 3 + 1] = d.y;
      this.p[k * 3 + 2] = d.z;
      this.c[k * 4] = d.r;
      this.c[k * 4 + 1] = d.g;
      this.c[k * 4 + 2] = d.b;
      this.c[k * 4 + 3] = d.a * Math.min(1, u * 8) * (1 - u * u);
      this.s[k] = lerp(d.s0, d.s1, u);
      k++;
    }
    this.g.setDrawRange(0, k);
    this.m.visible = k > 0;
    if (k) for (const n of ['position', 'col', 'size']) this.g.attributes[n].needsUpdate = true;
    this.m.material.uniforms.h.value = h;
  }
}
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.glow = new Cloud(scene, softDot(), true);
    this.spark = new Cloud(scene, sparkTex(), true);
    this.smoke = new Cloud(scene, smokeTex(), false);
    this.live = [];
    this.shots = [];
    this.amount = 1;
    this.ringG = new THREE.RingGeometry(0.7, 1, 64, 4);
    this.ringG.rotateX(-Math.PI / 2);
    {
      const q = this.ringG.attributes.position,
        c = [];
      for (let i = 0; i < q.count; i++) {
        const r = Math.hypot(q.getX(i), q.getZ(i)),
          k = r > 0.985 ? 0.12 : Math.pow(Math.max(0, (r - 0.7) / 0.3), 1.7);
        c.push(k, k, k);
      }
      this.ringG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    }
    this.rune = [runeRing(6), runeRing(8), runeRing(12)];
    this.lights = [];
    this.flashL = new THREE.PointLight(0xffffff, 0, 18, 1.6);
    scene.add(this.flashL);
  }
  burst(p, school, n = 16, o = {}) {
    const [a, b, c] = SCHOOL[school] || SCHOOL.phys,
      S = o.s || 1;
    n = Math.ceil(n * this.amount);
    for (let i = 0; i < n; i++) {
      const v = (o.v || 4) * (0.3 + Math.random());
      _a.set(rnd(), rnd() * 0.8 + (o.up || 0.25), rnd())
        .normalize()
        .multiplyScalar(v);
      const cl = i % 2 ? this.glow : this.spark;
      cl.add(
        p.x,
        p.y,
        p.z,
        _a.x,
        _a.y,
        _a.z,
        0.35 + Math.random() * 0.5,
        0.5 * S,
        0.05,
        i % 3 ? b : a,
        0.9,
        o.g ?? 5,
        2,
      );
    }
    this.glow.add(p.x, p.y, p.z, 0, 0, 0, 0.28, 2.4 * S, 3.4 * S, b, 0.8);
    if (o.smoke !== 0)
      for (let i = 0; i < Math.min(5, n / 4); i++)
        this.smoke.add(
          p.x + rnd(0.3),
          p.y + rnd(0.2),
          p.z + rnd(0.3),
          rnd(0.8),
          0.5 + Math.random() * 0.8,
          rnd(0.8),
          0.7 + Math.random() * 0.6,
          0.7 * S,
          2 * S,
          c,
          0.32,
        );
    this.flash(p, b, (o.light ?? 3) * S);
  }
  flash(p, col, k) {
    this.flashL.position.copy(p).y += 0.6;
    this.flashL.color.set(col);
    this.flashL.intensity = Math.max(this.flashL.intensity, k * 9);
  }
  aura(p, school, h = 1.8, r = 0.7) {
    const [a, b] = SCHOOL[school] || SCHOOL.phys,
      t = Math.random() * TAU;
    (Math.random() < 0.5 ? this.glow : this.spark).add(
      p.x + Math.cos(t) * r,
      p.y + Math.random() * h * 0.6,
      p.z + Math.sin(t) * r,
      -Math.sin(t) * 0.8,
      0.8 + Math.random(),
      Math.cos(t) * 0.8,
      0.7,
      0.32,
      0.04,
      Math.random() < 0.4 ? a : b,
      0.8,
    );
  }
  column(p, school, h = 4, n = 46) {
    const [a, b] = SCHOOL[school];
    for (let i = 0; i < n * this.amount; i++) {
      const t = (i / n) * TAU * 3,
        r = 0.9 - (i / n) * 0.3;
      this.spark.add(
        p.x + Math.cos(t) * r,
        p.y + 0.1 + Math.random() * 0.5,
        p.z + Math.sin(t) * r,
        0,
        h * (0.5 + Math.random() * 0.6),
        0,
        0.6 + Math.random() * 0.8,
        0.4,
        0.06,
        i % 2 ? a : b,
        0.9,
        0,
        0.8,
      );
    }
    this.ring(p, b, 2.6, 0.8);
    this.flash(p, b, 4);
  }
  ring(p, col, r, dur = 0.5, o = {}) {
    const mt = glowMat(col, 0.9);
    mt.vertexColors = true;
    const m = new THREE.Mesh(this.ringG, mt);
    m.position.copy(p);
    m.position.y += 0.12;
    this.scene.add(m);
    this.live.push({
      m,
      t: 0,
      d: dur,
      f: u => {
        const s = r * (o.fixed ? 1 : 0.15 + 0.85 * (1 - (1 - u) ** 3));
        m.scale.set(s, 1, s);
        m.material.opacity = 0.9 * (1 - u);
      },
    });
  }
  // a patterned circle on the ground that follows the slope; fill grows for warnings
  circle(p, col, r, dur, o = {}) {
    const n = 14,
      pos = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = (i / n - 0.5) * 2 * r,
          z = (j / n - 0.5) * 2 * r;
        pos.push(x, height(p.x + x, p.z + z) - p.y + 0.14, z);
        uv.push(i / n, j / n);
        if (i < n && j < n) {
          const a = j * (n + 1) + i;
          idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: {
          t: { value: this.rune[o.k ?? 1] },
          c: { value: new THREE.Color(col) },
          u: { value: 0 },
          a: { value: 1 },
          w: { value: o.warn ? 1 : 0 },
          arc: { value: o.arc || 9 },
          dir: { value: o.dir || 0 },
        },
        vertexShader:
          'varying vec2 vU; void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 vU; uniform sampler2D t; uniform vec3 c; uniform float u,a,w,arc,dir; void main(){ vec2 q=vU*2.-1.; float r=length(q); if(r>1.) discard; if(arc<4.){ float d=atan(q.x,q.y)-dir; d=abs(mod(d+3.14159,6.28318)-3.14159); if(d>arc) discard; } float s=sin(u*3.),k=cos(u*3.); vec2 z=mat2(k,-s,s,k)*q*.5+.5; float p=texture2D(t,z).r; float e=smoothstep(.9,.97,r); float f=w>.5?(r<u?.42:.16)+e*.8:p*.9+e*.6+.1*(1.-r); gl_FragColor=vec4(mix(c,vec3(1.),w>.5?0.:p*.25),f*a*(w>.5?1.:.85));\n#include <colorspace_fragment>\n}`,
      }),
    );
    m.position.copy(p);
    m.renderOrder = 4;
    this.scene.add(m);
    const e = {
      m,
      t: 0,
      d: dur,
      geo: 1,
      f: u => {
        m.material.uniforms.u.value = o.warn ? u : u * dur * 0.4;
        m.material.uniforms.a.value = o.warn ? 1 : Math.min(1, u * 8, (1 - u) * 6);
      },
    };
    this.live.push(e);
    return e;
  }
  slash(p, ry, school, r = 1.7, tilt = 0, dir = 1) {
    const [a, b] = SCHOOL[school] || SCHOOL.phys,
      n = 18,
      pos = [],
      col = [],
      idx = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        t = (u - 0.5) * 2.5 * dir;
      for (const [rr, k] of [
        [r, 1],
        [r * (0.86 - 0.28 * Math.sin(u * Math.PI)), 0],
      ]) {
        pos.push(Math.sin(t) * rr, 0, Math.cos(t) * rr);
        _c.set(k ? a : b).multiplyScalar(u ** 1.4 * (k ? 1.7 : 0.4));
        col.push(_c.r, _c.g, _c.b);
      }
      if (i < n) {
        const q = i * 2;
        idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    m.position.copy(p);
    m.rotation.set(0, ry, tilt, 'YXZ');
    this.scene.add(m);
    this.live.push({
      m,
      t: 0,
      d: 0.3,
      geo: 1,
      f: u => {
        m.material.opacity = 1 - u * u;
        m.scale.setScalar(0.85 + u * 0.3);
      },
    });
  }
  shell(getPos, col, dur) {
    const m = new THREE.Mesh(
      this.shG || (this.shG = new THREE.SphereGeometry(1, 24, 16)),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { c: { value: new THREE.Color(col) }, a: { value: 1 } },
        vertexShader:
          'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
        fragmentShader:
          'varying vec3 n,v;uniform vec3 c;uniform float a;void main(){float r=pow(1.-abs(dot(normalize(n),normalize(v))),2.4);gl_FragColor=vec4(c,r*a);}',
      }),
    );
    m.scale.set(1.15, 1.35, 1.15);
    this.scene.add(m);
    const e = {
      m,
      t: 0,
      d: dur,
      f: u => {
        getPos(m.position);
        m.position.y += 1;
        m.material.uniforms.a.value = Math.min(1, u * 20, (1 - u) * 8) * 0.9;
      },
    };
    this.live.push(e);
    return e;
  }
  beam(a, b, col, dur = 0.2, jag = 0, w = 0.09) {
    const n = jag ? 12 : 2,
      pts = [];
    for (let i = 0; i <= n; i++) {
      const p = V().lerpVectors(a, b, i / n);
      if (jag && i && i < n) {
        p.x += rnd(jag);
        p.y += rnd(jag);
        p.z += rnd(jag);
      }
      pts.push(p);
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), n * 3, w, 5),
      m = new THREE.Mesh(g, glowMat(col, 0.95));
    m.frustumCulled = false;
    this.scene.add(m);
    this.live.push({
      m,
      t: 0,
      d: dur,
      geo: 1,
      f: u => {
        m.material.opacity = 1 - u;
      },
    });
    this.flash(b, col, 3);
  }
  // a shot flies from a point to a moving target and calls back when it lands
  shoot(from, getTo, school, speed, done, o = {}) {
    const s = { p: from.clone(), getTo, school, speed, done, o, t: 0, to: V() };
    if (o.mesh) {
      s.m = o.mesh;
      this.scene.add(s.m);
    }
    this.shots.push(s);
    return s;
  }
  update(dt, camera, vh) {
    const h = vh / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const c of [this.glow, this.spark, this.smoke]) c.update(dt, h);
    this.flashL.intensity *= Math.exp(-dt * 9);
    if (this.flashL.intensity < 0.05) this.flashL.intensity = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i];
      e.t += dt;
      const u = e.t / e.d;
      if (u >= 1 || e.stop) {
        e.m.removeFromParent();
        e.m.material.dispose();
        if (e.geo) e.m.geometry.dispose();
        this.live.splice(i, 1);
      } else e.f(u);
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      if (!s.getTo(s.to) || s.t > 4) {
        s.m?.removeFromParent();
        s.m?.dispose?.();
        this.shots.splice(i, 1);
        continue;
      }
      _a.subVectors(s.to, s.p);
      const d = _a.length(),
        st = s.speed * dt;
      if (d <= st + 0.25) {
        s.m?.removeFromParent();
        s.m?.dispose?.();
        this.shots.splice(i, 1);
        s.done(s.to);
        continue;
      }
      _a.multiplyScalar(st / d);
      s.p.add(_a);
      const [a, b, c] = SCHOOL[s.school] || SCHOOL.phys;
      if (s.m) {
        s.m.position.copy(s.p);
        s.m.lookAt(s.to);
        if (s.m.dispose) {
          const z = s.o.size || 1;
          this.glow.add(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.07, 1.5 * z, 1.1 * z, b, 0.5);
          for (let k = 0; k < 2; k++)
            this.glow.add(
              s.p.x + rnd(0.15),
              s.p.y + rnd(0.15),
              s.p.z + rnd(0.15),
              rnd(0.7),
              rnd(0.6) + 0.4,
              rnd(0.7),
              0.4 + Math.random() * 0.3,
              0.4 * z,
              0.04,
              k ? a : b,
              0.9,
            );
          if (Math.random() < 0.4) this.smoke.add(s.p.x, s.p.y, s.p.z, 0, 0.4, 0, 0.7, 0.4 * z, 1.1 * z, c, 0.22);
        } else {
          const z = s.o.trail || 0.3;
          for (let k = 0; k < 4; k++)
            this.glow.add(
              s.p.x - _a.x * k * 0.25,
              s.p.y - _a.y * k * 0.25,
              s.p.z - _a.z * k * 0.25,
              0,
              0,
              0,
              0.3,
              z,
              0.03,
              k % 2 ? a : b,
              0.75,
            );
          if (z > 0.35)
            for (let k = 0; k < 2; k++)
              this.spark.add(s.p.x, s.p.y, s.p.z, rnd(1.4), rnd(1.4), rnd(1.4), 0.5, z * 0.8, 0.05, a, 0.9);
        }
      } else {
        const z = s.o.size || 1;
        this.glow.add(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.09, 1.25 * z, 0.7 * z, b, 1);
        this.glow.add(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.07, 0.5 * z, 0.4 * z, a, 1);
        for (let k = 0; k < 2; k++)
          this.glow.add(
            s.p.x + rnd(0.12),
            s.p.y + rnd(0.12),
            s.p.z + rnd(0.12),
            rnd(0.6),
            rnd(0.6) + 0.2,
            rnd(0.6),
            0.35 + Math.random() * 0.25,
            0.5 * z,
            0.05,
            b,
            0.8,
          );
        if (Math.random() < 0.5) this.smoke.add(s.p.x, s.p.y, s.p.z, 0, 0.3, 0, 0.6, 0.4 * z, 1 * z, c, 0.2);
      }
      this.flash(s.p, b, 0.5);
    }
  }
  ambient(zone, p, dt, night) {
    // each zone has something drifting in its air
    this.am = (this.am || 0) + dt * 26 * this.amount;
    while (this.am > 1) {
      this.am--;
      const x = p.x + rnd(20),
        z = p.z + rnd(20),
        y = p.y;
      switch (zone) {
        case 1:
          if (night > 0.4)
            this.glow.add(
              x,
              y + 0.4 + Math.random() * 2,
              z,
              rnd(0.4),
              rnd(0.2),
              rnd(0.4),
              2.5,
              0.16,
              0.1,
              '#d8ff6a',
              0.9,
            );
          else if (Math.random() < 0.35)
            this.glow.add(x, y + Math.random() * 4, z, 0.5, rnd(0.1), rnd(0.2), 4, 0.07, 0.07, '#fff6d0', 0.5);
          break;
        case 2:
          this.glow.add(
            x,
            y + Math.random() * 4,
            z,
            rnd(0.2),
            0.12 + Math.random() * 0.2,
            rnd(0.2),
            4,
            0.15,
            0.05,
            Math.random() < 0.5 ? '#7fd8ff' : '#c88aff',
            0.8,
          );
          break;
        case 3:
          if (Math.random() < 0.6)
            this.glow.add(x, y + Math.random() * 3, z, 1.6, rnd(0.2), rnd(0.4), 3, 0.07, 0.07, '#ffe0a0', 0.55);
          break;
        case 4:
          if (Math.random() < 0.3)
            this.smoke.add(x, y + 0.3 + Math.random() * 0.6, z, 0.3, 0.02, rnd(0.2), 6, 3, 6, '#b8c8b0', 0.1);
          break;
        case 5:
          this.glow.add(x, y + 6 + Math.random() * 3, z, 0.8, -1.7, 0.4, 4.5, 0.13, 0.11, '#ffffff', 0.85);
          this.glow.add(x + 5, y + 5, z + 4, 0.9, -1.5, 0.5, 4, 0.1, 0.1, '#e8f4ff', 0.7);
          break;
        case 6:
          this.glow.add(
            x,
            y + Math.random() * 2,
            z,
            0.5 + rnd(0.4),
            0.5 + Math.random(),
            rnd(0.4),
            3,
            0.13,
            0.03,
            '#ff7a2a',
            1,
          );
          if (Math.random() < 0.3) this.smoke.add(x, y + 5, z, 0.4, -0.4, 0, 5, 0.08, 0.08, '#8a8080', 0.8);
          break;
        case 0:
          if (Math.random() < 0.5)
            this.smoke.add(x, y + 5 * Math.random(), z, 0.7, -0.4, 0.2, 4, 0.07, 0.07, '#6a5a54', 0.8);
      }
    }
  }
}
