// The look of every ability: sculpted pieces (ice, thorns, meteors, bells, blades) animated on top of the particle effects.
import * as THREE from 'three';
import { Geo, K } from './geo.js';
import { paintMat, shared } from './paint.js';
import { SCHOOL } from './fx.js';
import { G } from './core.js';
import { height } from './terrain.js';
import { TAU, RNG } from './util.js';
import * as A from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  store = {},
  gy = (x, z) => Math.max(height(x, z), 0),
  at = (p, x, z, h = 0) => V(p.x + x, gy(p.x + x, p.z + z) + h, p.z + z),
  wait = (t, f) => G.later(t, f);
let mat;
const MAT = () => mat || (mat = paintMat({ glow: 1 }));
const S = {
  // the sculpted pieces
  ice(g, r) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU,
        d = i ? 0.22 : 0;
      g.at(
        Math.cos(a) * d,
        -0.1,
        Math.sin(a) * d,
        Math.sin(a) * 0.35 * (i ? 1 : 0),
        a,
        -Math.cos(a) * 0.35 * (i ? 1 : 0),
      )
        .shard(0, 0, 0, 0.17 - (i ? 0.05 : 0), i ? r.range(0.6, 1) : 1.5, {
          kind: K.crystal,
          color: i % 2 ? '#bfeaff' : '#7fd0ff',
          glow: 0.35,
          spec: 1,
        })
        .reset();
    }
  },
  thorn(g, r) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + r(),
        pts = [],
        rr = [];
      for (let k = 0; k <= 7; k++) {
        const u = k / 7,
          t = a + u * 3.4;
        pts.push([Math.cos(t) * (0.65 - u * 0.42), -0.15 + u * 1.7, Math.sin(t) * (0.65 - u * 0.42)]);
        rr.push(0.085 * (1 - u) + 0.01);
      }
      g.tube(pts, rr, { kind: K.bark, color: i % 2 ? '#4a5a26' : '#6a4a2a', seg: 6 });
      for (let k = 1; k < 7; k++) {
        const p = pts[k];
        g.tube([p, [p[0] * 1.45, p[1] + 0.13, p[2] * 1.45]], [0.03, 0.002], { kind: K.bark, color: '#d8c890', seg: 4 });
      }
    }
  },
  rock(g, r) {
    g.ball(0, 0, 0, 0.42, 0.34, 0.38, { kind: K.stone, color: '#7a6654', seg: 7, rows: 5, f: () => 0.8 + r() * 0.4 });
  },
  meteor(g, r) {
    g.ball(0, 0, 0, 1, 0.92, 0.96, { kind: K.stone, color: '#6a5a58', seg: 11, rows: 8, f: () => 0.82 + r() * 0.32 });
    for (let i = 0; i < 13; i++) {
      const a = r() * TAU,
        b = r.range(-1, 1),
        c = Math.sqrt(1 - b * b);
      g.ball(Math.cos(a) * c * 0.84, b * 0.8, Math.sin(a) * c * 0.84, 0.24, 0.24, 0.24, {
        color: '#ff9a3a',
        glow: 1,
        seg: 6,
      });
    }
  },
  lance(g) {
    g.tube(
      [
        [0, 0, -1],
        [0, 0, 0],
        [0, 0, 0.6],
        [0, 0, 1.2],
      ],
      [0.02, 0.13, 0.1, 0.004],
      { kind: K.crystal, color: '#bfeaff', glow: 0.5, spec: 1, seg: 6 },
    );
    for (const a of [0, 2.1, 4.2])
      g.tube(
        [
          [0, 0, -0.1],
          [Math.cos(a) * 0.26, Math.sin(a) * 0.26, -0.7],
        ],
        [0.05, 0.003],
        { kind: K.crystal, color: '#8fd4ff', glow: 0.5, seg: 5 },
      );
  },
  arrow(g) {
    g.tube(
      [
        [0, 0, -0.55],
        [0, 0, 0.45],
      ],
      0.014,
      { kind: K.wood, color: '#a8784a', seg: 5 },
    );
    g.tube(
      [
        [0, 0, 0.4],
        [0, 0, 0.47],
        [0, 0, 0.68],
      ],
      [0.012, 0.05, 0.002],
      { kind: K.plate, color: '#d8dce4', glow: 0.25, seg: 4 },
    );
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU,
        c = Math.cos(a) * 0.09,
        s = Math.sin(a) * 0.09;
      g.poly(
        [
          [0, 0, -0.55],
          [c, s, -0.62],
          [c, s, -0.42],
          [0, 0, -0.3],
        ],
        [
          [0, 1, 2, 3],
          [3, 2, 1, 0],
        ],
        { color: '#e8dcb8' },
      );
    }
  },
  knife(g) {
    g.poly(
      [
        [0, 0, 0.5],
        [0.05, 0, 0.1],
        [0, 0.015, 0.1],
        [-0.05, 0, 0.1],
        [0, -0.015, 0.1],
        [0, 0, -0.02],
      ],
      [
        [0, 1, 2],
        [0, 2, 3],
        [0, 3, 4],
        [0, 4, 1],
        [5, 2, 1],
        [5, 3, 2],
        [5, 4, 3],
        [5, 1, 4],
      ],
      { kind: K.plate, color: '#cfc4ff', glow: 0.4 },
    );
    g.tube(
      [
        [0, 0, 0],
        [0, 0, -0.22],
      ],
      0.02,
      { color: '#3a2a5a', seg: 5 },
    );
  },
  bell(g) {
    g.loft(
      [
        [0, 0.62],
        [0.08, 0.6],
        [0.3, 0.46],
        [0.7, 0.38],
        [0.95, 0.24],
        [1.03, 0.06],
      ].map(([y, r]) => ({ p: [0, y, 0], rx: r })),
      { kind: K.plate, color: '#ffd76a', glow: 0.55, spec: 1, seg: 20 },
    );
    g.ball(0, -0.04, 0, 0.13, 0.13, 0.13, { color: '#fff0b0', glow: 1 });
    g.ball(0, 1.1, 0, 0.1, 0.1, 0.1, { kind: K.plate, color: '#ffd76a', glow: 0.5 });
  },
  hammer(g) {
    g.cyl(0, -1.1, 0, 0.06, 1.5, { color: '#ffe9a0', glow: 0.8 });
    g.box(0, 0.3, 0, 1.05, 0.5, 0.52, { kind: K.plate, color: '#ffd860', glow: 0.8, bevel: 0.1 });
  },
  sword(g) {
    g.poly(
      [
        [0, 1.7, 0],
        [0.13, 1.4, 0],
        [0, 1.4, 0.03],
        [-0.13, 1.4, 0],
        [0, 1.4, -0.03],
        [0.11, 0, 0],
        [0, 0, 0.035],
        [-0.11, 0, 0],
        [0, 0, -0.035],
      ],
      [
        [0, 2, 1],
        [0, 3, 2],
        [0, 4, 3],
        [0, 1, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 4, 8, 7],
        [4, 1, 5, 8],
      ],
      { kind: K.plate, color: '#ffb060', glow: 0.8 },
    );
    g.box(0, -0.05, 0, 0.5, 0.08, 0.1, { color: '#ffd8a0', glow: 0.8 });
  },
};
function piece(k, v = 0) {
  const id = k + v;
  if (!store[id]) {
    const g = new Geo();
    S[k](g, RNG(91 + v * 17));
    store[id] = g.build();
  }
  const m = new THREE.Mesh(store[id], MAT());
  m.castShadow = k === 'ice' || k === 'meteor' || k === 'rock';
  return m;
}
function live(m, d, f) {
  G.scene.add(m);
  G.fx.live.push({ m: { removeFromParent: () => m.removeFromParent(), material: { dispose() {} } }, t: 0, d, f });
  f(0);
  return m;
}
const pop = u => (u < 0.12 ? 1 - (1 - u / 0.12) ** 3 : u > 0.8 ? Math.max(0.001, 1 - (u - 0.8) / 0.2) : 1);
export const ice = (p, r, n, d = 2.6) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random() * 0.3,
      q = r * (0.35 + 0.65 * Math.random()),
      m = piece('ice', i % 3),
      s = 0.55 + Math.random() * 0.8;
    m.position.copy(at(p, Math.cos(a) * q, Math.sin(a) * q));
    m.rotation.y = Math.random() * 6;
    wait((q / r) * 0.16, () => live(m, d + Math.random() * 0.4, u => m.scale.set(s, s * pop(u), s)));
  }
};
export const thorns = (p, r, n, d) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random(),
      q = n > 1 ? r * Math.sqrt(Math.random()) : 0,
      m = piece('thorn', i % 3),
      s = n > 1 ? 0.5 + Math.random() * 0.5 : 1;
    m.position.copy(at(p, Math.cos(a) * q, Math.sin(a) * q));
    wait(Math.random() * 0.25 * (n > 1), () =>
      live(m, d, u => {
        m.scale.set(s, s * pop(u), s);
        m.rotation.y = a + (1 - pop(u)) * 2;
      }),
    );
  }
};
export const rocks = (p, r, n = 14, up = 7) => {
  for (let i = 0; i < n; i++) {
    const m = piece('rock', i % 3),
      a = (i / n) * TAU,
      sp = 1.5 + Math.random() * r * 0.7,
      vy = up * (0.5 + Math.random() * 0.6),
      s = 0.35 + Math.random() * 0.75,
      o = at(p, Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25),
      sx = Math.random() * 9;
    live(m, 1.3, u => {
      const t = u * 1.3,
        y = o.y + vy * t - 9 * t * t,
        x = o.x + Math.cos(a) * sp * t,
        z = o.z + Math.sin(a) * sp * t;
      m.position.set(x, Math.max(y, gy(x, z) - 0.1), z);
      m.rotation.set(sx * t, sx * t, 0);
      m.scale.setScalar(s * (u > 0.8 ? 1 - (u - 0.8) * 5 + 0.001 : 1));
    });
  }
};
export function shaft(p, col, r = 1.1, d = 0.9, h = 14) {
  const c = new THREE.CylinderGeometry(r * 0.75, r, h, 24, 1, true),
    m = new THREE.Mesh(
      c,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { c: { value: new THREE.Color(col) }, a: { value: 1 }, t: { value: 0 } },
        vertexShader:
          'varying vec2 vU;varying vec3 n,v;void main(){vU=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
        fragmentShader:
          'varying vec2 vU;varying vec3 n,v;uniform vec3 c;uniform float a,t;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.4);float s=.75+.25*sin(vU.x*50.+t*5.)*sin(vU.x*23.-t*3.);gl_FragColor=vec4(c*s,e*a*pow(1.-vU.y,1.3));}',
      }),
    );
  m.position.copy(p);
  m.position.y += h / 2 - 0.2;
  G.scene.add(m);
  G.fx.live.push({
    m,
    t: 0,
    d,
    geo: 1,
    f: u => {
      m.material.uniforms.a.value = Math.min(1, u * 9) * (1 - u) * 1.3;
      m.material.uniforms.t.value = u * d;
      const k = 0.6 + 0.5 * Math.min(1, u * 6);
      m.scale.set(k, 1, k);
    },
  });
}
// living fire: tongues of flame shaped by moving noise, in the colours of any school
const FLV =
    'varying vec2 vU;varying vec3 n,v;uniform float t,s;void main(){vU=uv;vec3 q=position;float k=uv.y;q.x+=sin(t*7.+s+k*5.)*.22*k*k;q.z+=cos(t*6.+s*2.+k*4.)*.22*k*k;vec4 p=modelViewMatrix*vec4(q,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
  FLF =
    'varying vec2 vU;varying vec3 n,v;uniform vec3 c0,c1;uniform float t,s,a;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float e=abs(dot(normalize(n),normalize(v)));vec2 q=vec2(sin(vU.x*6.283)*1.6+s,vU.y*3.4-t*3.);float w=N(q*1.6)*.62+N(q*3.7+7.)*.38;float b=e*1.25+w*.75-vU.y*1.25-.28;float al=smoothstep(0.,.34,b);vec3 c=mix(c1*.75,c1,smoothstep(.05,.4,b));c=mix(c,c0,smoothstep(.35,.8,b));gl_FragColor=vec4(c*1.1,al*a);\n#include <colorspace_fragment>\n}';
let coneG = null,
  ballG = null;
const flameMat = sc => {
  const [a, b] = SCHOOL[sc] || SCHOOL.fire;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      c0: { value: new THREE.Color(a) },
      c1: { value: new THREE.Color(b) },
      t: shared.uTime,
      s: { value: Math.random() * 30 },
      a: { value: 1 },
    },
    vertexShader: FLV,
    fragmentShader: FLF,
  });
};
export function flames(p, r, n, h = 2, d = 0.9, sc = 'fire') {
  coneG =
    coneG ||
    new THREE.LatheGeometry(
      [
        [0.02, -0.1],
        [0.42, 0.02],
        [0.5, 0.22],
        [0.4, 0.5],
        [0.2, 0.8],
        [0.01, 1],
      ].map(q => new THREE.Vector2(...q)),
      14,
    );
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random(),
      q = n > 1 ? r * Math.sqrt(Math.random()) : 0,
      m = new THREE.Mesh(coneG, flameMat(sc)),
      s = (0.6 + Math.random() * 0.6) * (1 - (q / (r + 0.01)) * 0.35),
      D = d * (0.75 + Math.random() * 0.4);
    m.renderOrder = 3;
    m.position.copy(at(p, Math.cos(a) * q, Math.sin(a) * q, -0.05));
    wait((q / Math.max(r, 1)) * 0.12, () => {
      G.scene.add(m);
      G.fx.live.push({
        m,
        t: 0,
        d: D,
        f: u => {
          const k = u < 0.18 ? u / 0.18 : 1 - ((u - 0.18) / 0.82) * 0.75;
          m.scale.set(
            s * (0.7 + u * 0.5) * Math.min(1.3, h * 0.55),
            s * h * k,
            s * (0.7 + u * 0.5) * Math.min(1.3, h * 0.55),
          );
          m.material.uniforms.a.value = Math.min(1, u * 10, (1 - u) * 3);
        },
      });
    });
  }
}
export function comet(sc, s = 1) {
  if (!ballG) {
    ballG = new THREE.LatheGeometry(
      [
        [0.01, -0.36],
        [0.24, -0.26],
        [0.35, -0.02],
        [0.31, 0.24],
        [0.2, 0.75],
        [0.09, 1.4],
        [0.01, 1.9],
      ].map(q => new THREE.Vector2(...q)),
      16,
    );
    ballG.rotateX(-Math.PI / 2);
  }
  const m = new THREE.Group(),
    f = new THREE.Mesh(ballG, flameMat(sc)),
    c = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      new THREE.MeshBasicMaterial({ color: (SCHOOL[sc] || SCHOOL.fire)[0], toneMapped: false }),
    );
  f.renderOrder = 3;
  m.add(f, c);
  m.scale.setScalar(s);
  m.dispose = () => {
    f.material.dispose();
    c.geometry.dispose();
    c.material.dispose();
  };
  return m;
}
const chestOf = u => u.pos.clone().setY(u.pos.y + (u.height || 1.8) * 0.58);
const spin = (u, k, n, d, r = 1, s = 0.6, y = 1) => {
  for (let i = 0; i < n; i++) {
    const m = piece(k);
    m.scale.setScalar(s);
    live(m, d, q => {
      const a = (i / n) * TAU + q * d * 3.4;
      m.position.set(
        u.pos.x + Math.cos(a) * r,
        u.pos.y + y + Math.sin(q * d * 3 + i) * 0.12,
        u.pos.z + Math.sin(a) * r,
      );
      m.rotation.set(0, -a, 0);
      m.visible = !u.gone && !u.dead;
      m.scale.setScalar(s * pop(q));
    });
  }
};
export function bolt(p, col = '#a8d0ff') {
  const top = V(p.x + (Math.random() - 0.5) * 5, p.y + 20, p.z + (Math.random() - 0.5) * 5);
  G.fx.beam(top, p, '#ffffff', 0.13, 0.7, 0.06);
  G.fx.beam(top, p, col, 0.28, 1, 0.13);
  G.fx.burst(p, 'lightning', 14, { v: 6 });
  G.fx.ring(p, col, 3, 0.4);
  G.fx.flash(p, col, 9);
}
export function falling(p, r, dur, kind, rate) {
  let t = 0;
  const it = () => {
    if (t > dur) return;
    t += 1 / rate;
    const a = Math.random() * TAU,
      q = Math.sqrt(Math.random()) * r,
      e = at(p, Math.cos(a) * q, Math.sin(a) * q);
    if (kind === 'arrows') {
      const m = piece('arrow');
      m.rotation.set(1.35, 0.5, 0, 'YXZ');
      live(m, 0.95, u => {
        const k = Math.min(1, u / 0.3);
        m.position.set(e.x - (1 - k) * 2.4, e.y + (1 - k) * 12 + 0.2, e.z - (1 - k) * 4);
        m.scale.setScalar(1.7);
        if (k >= 1 && !m.userData.h) {
          m.userData.h = 1;
          G.fx.burst(e, 'arrows', 4, { s: 0.6, light: 0, smoke: 0 });
        }
      });
    } else {
      const m = piece('ice', 1);
      m.rotation.set(Math.PI + 0.3, 0, 0);
      live(m, 0.5, u => {
        m.position.set(e.x, e.y + (1 - Math.min(1, u / 0.8)) * 9, e.z);
        m.scale.setScalar(0.45);
        if (u > 0.8 && !m.userData.h) {
          m.userData.h = 1;
          G.fx.burst(e, 'frost', 5, { s: 0.7, light: 0.3 });
        }
      });
      for (let i = 0; i < 5; i++)
        G.fx.glow.add(
          p.x + (Math.random() - 0.5) * 2 * r,
          p.y + 5 + Math.random() * 3,
          p.z + (Math.random() - 0.5) * 2 * r,
          2,
          -4,
          1,
          1.4,
          0.2,
          0.15,
          '#ffffff',
          0.9,
        );
    }
    wait(1 / rate, it);
  };
  it();
}
export function meteor(p, r, t, done) {
  const m = piece('meteor');
  const from = V(p.x - 9, p.y + 26, p.z - 7);
  G.fx.circle(p, '#ffb060', r, t + 0.5, { k: 2 });
  live(m, t, u => {
    const k = u * u;
    m.position.lerpVectors(from, p, k);
    m.scale.setScalar(r * 0.19);
    m.rotation.set(u * 7, u * 4, 0);
    for (let i = 0; i < 4; i++) {
      G.fx.glow.add(
        m.position.x + (Math.random() - 0.5),
        m.position.y + (Math.random() - 0.5),
        m.position.z + (Math.random() - 0.5),
        0,
        2,
        0,
        0.6,
        2.2,
        0.3,
        i % 2 ? '#ff8a2a' : '#ffd890',
        0.9,
      );
    }
    G.fx.smoke.add(m.position.x, m.position.y, m.position.z, 0, 1, 0, 1.2, 1.6, 3.4, '#4a3a34', 0.5);
    G.fx.flash(m.position, '#ff9a3a', 3);
  });
  wait(t, () => {
    G.fx.burst(p, 'meteor', 60, { s: 2, v: 11, up: 0.9 });
    G.fx.ring(p, '#ffb060', r, 0.8);
    G.fx.ring(p, '#ffffff', r * 0.6, 0.4);
    rocks(p, r, 16, 9);
    flames(p, r * 0.85, 26, 4.6, 1.5, 'meteor');
    shaft(p, '#ff9a4a', 2.4, 0.6, 9);
    A.play('quake');
    A.play('fire');
    G.shake?.(1);
    done?.();
  });
}
// projectile shapes that replace the plain glowing ball
export function missile(school, id) {
  if (school === 'arrow' || school === 'light' || /^s?_?ws/.test(id || '')) {
    const big = id === 'ws7' || id === 's_ws1',
      m = piece('arrow');
    m.scale.setScalar(big ? 2.4 : 1.7);
    return { mesh: m, trail: big ? 0.75 : id === 'ws2' || id === 'ws3' ? 0.45 : 0.3 };
  }
  if (id === 'ew5') {
    const m = piece('lance');
    m.scale.setScalar(1.15);
    return { mesh: m };
  }
  const cm = {
    ew1: ['fire', 1],
    ew7: ['fire', 0.7],
    s_ew1: ['meteor', 1.4],
    sc1: ['spirit', 0.9],
    s_sc1: ['lightning', 1.2],
    dw3: ['holy', 0.9],
  }[id];
  if (cm) return { mesh: comet(...cm), size: 1.2 };
  if (['fire', 'spirit', 'holy', 'shadow', 'nature', 'frost', 'lightning'].includes(school))
    return { mesh: comet(school, 0.75) };
  return { size: 1 };
}
// ---- what each ability shows. called when it goes off: u = caster, t = target, a = ability -----------------
export function show(u, t, a) {
  const p = u.pos.clone(),
    c = chestOf(u),
    F = G.fx,
    sc = a.fx,
    f = u.ry,
    front = V(p.x + Math.sin(f) * 1.3, p.y + 1.1, p.z + Math.cos(f) * 1.3),
    tp = t && chestOf(t);
  switch (a.id) {
    case 'wb1':
      F.slash(c, f, 'fire', 2.2, -0.5);
      F.slash(c, f, 'fire', 1.8, -0.4);
      if (tp) {
        F.burst(tp, 'fire', 18, { up: 0.6 });
        flames(t.pos, 0.5, 3, 1.6, 0.5);
      }
      break;
    case 'wb2':
    case 'wb8':
      F.burst(p, 'quake', 14);
      break;
    case 'wb3':
      F.slash(c, f, 'blood', 2, 0.7);
      F.slash(c, f, 'blood', 1.6, -0.7, -1);
      if (tp) F.burst(tp, 'blood', 20, { g: 11, smoke: 0 });
      break;
    case 'wb4':
      F.ring(p, '#e8b070', 8, 0.6);
      rocks(p, 6, 14, 6);
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * TAU;
        F.smoke.add(
          p.x + Math.cos(q) * 2,
          p.y + 0.4,
          p.z + Math.sin(q) * 2,
          Math.cos(q) * 6,
          0.7,
          Math.sin(q) * 6,
          1,
          1.4,
          3.4,
          '#a08a6a',
          0.5,
        );
      }
      G.shake?.(0.5);
      break;
    case 'wb5':
      shaft(p, '#ff6a2a', 1.2, 1);
      F.column(p, 'fire', 5, 60);
      flames(p, 1.6, 10, 2.4, 1);
      F.ring(p, '#ff8a3a', 5, 0.6);
      G.shake?.(0.35);
      break;
    case 'wb6': {
      const m = piece('sword');
      live(m, 0.34, q => {
        const k = Math.min(1, q * 1.7);
        m.position.copy(front).setY(p.y + 1.6 - k * 0.7);
        m.rotation.set(-0.8 + k * 2.4, f, 0, 'YXZ');
        m.scale.setScalar(1.5);
      });
      F.slash(c, f, 'fire', 2.7, 1.35);
      if (tp)
        wait(0.12, () => {
          F.burst(tp, 'meteor', 34, { s: 1.4, v: 7 });
          F.ring(t.pos, '#ff8a2a', 3, 0.4);
          rocks(t.pos, 2, 6, 4);
          flames(t.pos, 1.2, 7, 2.6, 0.8);
        });
      G.shake?.(0.35);
      break;
    }
    case 'wb7':
      F.shell(o => o.copy(u.pos), '#a8c8e0', a.dur);
      F.burst(c, 'steel', 20);
      break;
    case 's_wb1':
      shaft(p, '#ff7a2a', 1, 0.9);
      F.column(p, 'fire', 6, 70);
      flames(p, 1.4, 9, 2.8, 1.1);
      spin(u, 'sword', 3, 2.2, 1.2, 0.5, 0.9);
      break;
    case 's_wb2':
      F.ring(p, '#c8d8e8', 9, 0.55);
      F.ring(p, '#ffffff', 6, 0.4);
      rocks(p, 7, 12, 5);
      F.shell(o => o.copy(u.pos), '#c8d8e8', 6);
      G.shake?.(0.5);
      break;
    case 's_wb3':
      for (let i = 0; i < 5; i++)
        wait(i * 0.07, () => F.slash(chestOf(u), f + i * 1.4, 'blood', 3.4 + i * 0.5, ((i % 2) - 0.5) * 0.3));
      F.ring(p, '#ff3a2a', 8, 0.5);
      break;
    case 'dw1': {
      F.slash(c, f, 'holy', 2, -0.4);
      if (tp) {
        F.burst(tp, 'holy', 18);
        shaft(t.pos, '#ffe27a', 0.6, 0.45, 6);
      }
      break;
    }
    case 'dw2':
    case 'dw7':
    case 's_dw1': {
      const w = t || u;
      shaft(w.pos, '#ffe9a0', 1, 1.1);
      F.column(w.pos, 'holy', 3.4, 50);
      F.circle(w.pos, '#ffdf80', 1.9, 1.2, { k: 1 });
      if (a.id === 'dw7') spin(u, 'hammer', 3, 3, 1.15, 0.24, 1.1);
      break;
    }
    case 'dw4':
      F.circle(p, '#ffd860', a.r, a.dur, { k: 2 });
      shaft(p, '#ffe27a', a.r * 0.8, 1.2, 5);
      for (let i = 0; i < 6; i++)
        shaft(
          at(p, Math.cos((i / 6) * TAU) * a.r * 0.8, Math.sin((i / 6) * TAU) * a.r * 0.8),
          '#ffe9a0',
          0.35,
          a.dur,
          3.4,
        );
      break;
    case 'dw5':
      if (t) {
        const m = piece('bell');
        live(m, 1.5, q => {
          const k = Math.min(1, q * 4);
          m.position.copy(t.pos).setY(t.pos.y + t.height + 3.2 - k * k * 2.4);
          m.rotation.z = q > 0.25 ? Math.sin((q - 0.25) * 26) * 0.3 * (1 - q) : 0;
          m.scale.setScalar(1.5 * pop(q));
        });
        wait(0.36, () => {
          for (let i = 0; i < 3; i++) wait(i * 0.12, () => F.ring(t.pos, '#ffe27a', 4 + i, 0.6));
          F.burst(chestOf(t), 'holy', 26);
          A.play('bell');
        });
      }
      break;
    case 'dw6':
    case 's_dw2':
      F.shell(o => o.copy(u.pos), '#ffd860', a.dur);
      shaft(p, '#ffe27a', 1, 0.7);
      F.burst(c, 'holy', 20);
      break;
    case 'dw8':
      shaft(p, '#ffdf80', 3, 1.4, 26);
      F.ring(p, '#ffe27a', 11, 0.8);
      F.ring(p, '#ffffff', 8, 0.6);
      F.burst(c, 'sunburst', 60, { v: 13, s: 0.9, light: 1.6 });
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * TAU;
        F.beam(c, at(p, Math.cos(q) * 11, Math.sin(q) * 11, 1), '#ffcf5a', 0.45, 0, 0.07);
      }
      G.shake?.(0.7);
      break;
    case 's_dw3': {
      const m = piece('hammer');
      live(m, 0.5, q => {
        const k = Math.min(1, q * 2.6);
        m.position.copy(front).setY(p.y + 3.8 - k * k * 2.9);
        m.rotation.set(-1 + k * 1.3, f, 0, 'YXZ');
        m.scale.setScalar(1.35);
      });
      if (t)
        wait(0.2, () => {
          F.burst(chestOf(t), 'sunburst', 40, { s: 1.5, v: 8 });
          shaft(t.pos, '#ffe27a', 1.3, 0.7);
          F.ring(t.pos, '#ffd860', 4, 0.5);
          G.shake?.(0.5);
        });
      break;
    }
    case 'ws4':
    case 'r_skar':
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU;
        F.smoke.add(p.x, p.y + 0.3, p.z, Math.cos(q) * 4, 0.8, Math.sin(q) * 4, 0.7, 0.8, 2, '#d8e8e8', 0.5);
      }
      F.ring(p, '#d8f0f0', 3, 0.4);
      break;
    case 'ws5':
      F.circle(t.pos.clone(), '#e0c870', a.r, a.dur, { k: 0 });
      falling(t.pos.clone(), a.r, a.dur, 'arrows', 15);
      break;
    case 'ws6':
      F.column(p, 'light', 3, 40);
      F.circle(p, '#ffe08a', 2.2, 1.4, { k: 1 });
      shaft(p, '#e8f0a0', 0.9, 0.9);
      spin(u, 'arrow', 5, 2.4, 1.1, 1.1, 1.3);
      break;
    case 'ew2':
      F.ring(p, '#bfeaff', 9, 0.5);
      ice(p, 8.5, 26, 3.2);
      F.burst(c, 'frost', 40, { v: 10 });
      break;
    case 'ew3':
      if (tp) {
        for (let i = 0; i < 7; i++) {
          const q = V().lerpVectors(p, t.pos, (i + 1) / 7);
          wait(i * 0.025, () => flames(q, 0.25, 2, 1.1 + i * 0.16, 0.5));
        }
        F.burst(tp, 'fire', 22);
        flames(t.pos, 0.5, 3, 2, 0.7);
      }
      break;
    case 'ew4':
      F.burst(c, 'arcane', 30, { s: 1.2 });
      F.ring(p, '#b8a0ff', 2.6, 0.4);
      shaft(p, '#a88aff', 0.8, 0.5, 5);
      break;
    case 'ew6':
      F.shell(o => o.copy(u.pos), '#ff8a3a', a.dur);
      F.burst(c, 'fire', 20);
      flames(p, 1.1, 9, 2, 0.9);
      break;
    case 's_ew2':
      F.circle(t.pos.clone(), '#bfeaff', a.r, a.dur, { k: 2 });
      ice(t.pos.clone(), a.r, 14, a.dur);
      falling(t.pos.clone(), a.r, a.dur, 'ice', 13);
      break;
    case 'db1':
      F.slash(c, f, 'shadow', 1.6, 0.6);
      wait(0.07, () => F.slash(chestOf(u), u.ry, 'shadow', 1.5, -0.7, -1));
      if (tp) F.burst(tp, 'blood', 7, { light: 0, smoke: 0 });
      break;
    case 'db2':
    case 's_db1':
      F.slash(c, f, 'blood', 2.3, 0.75);
      F.slash(c, f, 'blood', 2.3, -0.75, -1);
      if (tp) {
        F.burst(tp, 'blood', 32, { g: 9, v: 7 });
        F.ring(t.pos, '#ff4a5a', 2.6, 0.35);
      }
      break;
    case 'db3':
      F.slash(c, f, 'poison', 1.8, -0.3);
      if (tp) F.burst(tp, 'poison', 18);
      break;
    case 'db5':
    case 's_db3':
      for (let i = 0; i < 24; i++) F.aura(p, 'shadow', 2.4, 0.8);
      F.burst(c, 'wind', 12);
      if (a.id === 's_db3') spin(u, 'knife', 6, 4, 1.1, 0.9, 1.1);
      break;
    case 'db6':
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU,
          m = piece('knife');
        live(m, 0.4, k => {
          m.position.set(p.x + Math.sin(q) * k * 8, c.y, p.z + Math.cos(q) * k * 8);
          m.rotation.y = q;
          m.scale.setScalar(1.1);
        });
      }
      F.ring(p, '#b8a0ff', 8, 0.4);
      break;
    case 'db7':
    case 'r_veil':
      for (let i = 0; i < 14; i++)
        F.smoke.add(
          p.x + (Math.random() - 0.5),
          p.y + Math.random() * 1.8,
          p.z + (Math.random() - 0.5),
          (Math.random() - 0.5) * 2,
          0.6,
          (Math.random() - 0.5) * 2,
          1.2,
          1,
          2.6,
          a.id === 'db7' ? '#3a2a55' : '#a088e0',
          0.7,
        );
      F.burst(c, a.id === 'db7' ? 'shadow' : 'arcane', 24);
      break;
    case 's_db2':
      F.circle(t.pos.clone(), '#8fe04a', a.r, a.dur, { k: 0 });
      {
        const q = t.pos.clone();
        let n = 0;
        const puff = () => {
          if (n++ > a.dur * 9) return;
          const k = Math.random() * TAU,
            r = Math.sqrt(Math.random()) * a.r;
          F.smoke.add(
            q.x + Math.cos(k) * r,
            q.y + 0.3,
            q.z + Math.sin(k) * r,
            0,
            0.4,
            0,
            1.8,
            1.6,
            3.6,
            n % 2 ? '#7ab83a' : '#4a7a2a',
            0.4,
          );
          if (n % 2)
            F.glow.add(q.x + Math.cos(k) * r, q.y + 0.2, q.z + Math.sin(k) * r, 0, 1, 0, 1, 0.18, 0.05, '#d0ff8a', 0.8);
          wait(0.11, puff);
        };
        puff();
      }
      break;
    case 'sc2':
    case 'sc7':
    case 's_sc2': {
      const w = t || u;
      F.column(w.pos, 'nature', 3, 40);
      F.circle(w.pos, '#8ff0a0', 2, 1.4, { k: 0 });
      shaft(w.pos, '#8ff0a0', 0.9, 1);
      for (let i = 0; i < 24; i++)
        F.glow.add(
          w.pos.x + (Math.random() - 0.5) * 2,
          w.pos.y + 3 + Math.random(),
          w.pos.z + (Math.random() - 0.5) * 2,
          0,
          -4,
          0,
          0.7,
          0.1,
          0.1,
          '#a8f0ff',
          0.8,
        );
      break;
    }
    case 'sc3':
    case 's_ws2':
      F.circle(p, a.col, 2.4, 1.3, { k: 2 });
      F.column(p, sc, 3, 40);
      break;
    case 'sc4':
      if (t) thorns(t.pos, 1, 1, 3.4);
      break;
    case 'ws3':
      break;
    case 'sc6':
    case 'r_thorn':
      thorns(p, 0.1, 1, 1.4);
      F.shell(o => o.copy(u.pos), '#a8c86a', a.dur);
      F.column(p, 'nature', 3, 30);
      break;
    case 'sc8':
      F.circle(t.pos.clone(), '#8fc8ff', a.r, a.dur, { k: 2 });
      {
        const q = t.pos.clone();
        let n = 0;
        const go = () => {
          if (n++ > a.dur * 2.6) return;
          const k = Math.random() * TAU,
            r = Math.sqrt(Math.random()) * a.r;
          bolt(at(q, Math.cos(k) * r, Math.sin(k) * r, 0.2));
          if (n % 2) A.play('lightning', 0.5);
          wait(0.38, go);
        };
        go();
        for (let i = 0; i < 30; i++)
          F.smoke.add(
            q.x + (Math.random() - 0.5) * a.r * 2,
            q.y + 12,
            q.z + (Math.random() - 0.5) * a.r * 2,
            1,
            0,
            0,
            a.dur,
            6,
            9,
            '#3a4458',
            0.55,
          );
      }
      break;
    case 's_ws3':
      F.circle(t.pos.clone(), '#8fc04a', a.r, a.dur, { k: 0 });
      thorns(t.pos.clone(), a.r, 18, a.dur);
      break;
    case 's_sc3':
      F.ring(p, '#8ff0e0', 9, 0.8);
      F.column(p, 'spirit', 4, 60);
      break;
    case 'r_hearth':
      shaft(p, '#ffcf7a', 1, 1.1);
      F.column(p, 'holy', 3, 40);
      break;
    case 'r_stone':
      rocks(p, 2, 8, 4);
      F.shell(o => o.copy(u.pos), '#8fc7e8', a.dur);
      break;
    case 'r_bran':
      F.ring(p, '#e8b070', 7, 0.5);
      rocks(p, 5, 12, 6);
      F.burst(p, 'quake', 26);
      G.shake?.(0.5);
      break;
    default:
      if (a.t === 'melee') {
        F.slash(c, f, sc, 2, -0.3);
        if (tp) F.burst(tp, sc, 14);
      } else if (a.t === 'nova') F.ring(p, a.col, a.r || 8, 0.5);
      else if (a.t === 'buff') F.column(p, sc, 3, 34);
  }
}
// when a shot lands
export function impact(p, a, t) {
  const F = G.fx;
  switch (a.id) {
    case 'ew1':
      F.burst(p, 'fire', 26, { s: 1.2 });
      if (t) flames(t.pos, 0.7, 5, 2.3, 0.75);
      break;
    case 'ew5':
      F.burst(p, 'frost', 26);
      if (t) ice(t.pos, 0.8, 6, 1.4);
      break;
    case 'ew7':
      F.burst(p, 'fire', 14);
      if (t) flames(t.pos, 0.5, 3, 1.4, 1.2);
      break;
    case 's_ew1':
      F.burst(p, 'meteor', 50, { s: 1.8, v: 9 });
      F.ring(t.pos, '#ff8a2a', 5, 0.5);
      rocks(t.pos, 3, 6, 4);
      flames(t.pos, 3.4, 14, 3.4, 1);
      G.shake?.(0.35);
      break;
    case 'dw3':
      F.burst(p, 'holy', 26);
      if (t) shaft(t.pos, '#ffe27a', 0.8, 0.6, 8);
      break;
    case 'ws1':
      F.burst(p, 'arrow', 18, { v: 6 });
      break;
    case 'ws2':
      F.burst(p, 'nature', 22, { s: 1.2 });
      if (t) thorns(t.pos, 0.9, 4, 1.3);
      break;
    case 'ws3':
      F.burst(p, 'nature', 14);
      if (t) thorns(t.pos, 1, 1, 3.6);
      break;
    case 'ws7':
    case 's_ws1':
      F.burst(p, 'light', 40, { s: 1.4, v: 8 });
      if (t) {
        F.ring(t.pos, '#fff0a0', 3.4, 0.4);
        shaft(t.pos, '#fff0a0', 0.9, 0.7, 9);
        rocks(t.pos, 1.5, 5, 3);
      }
      G.shake?.(0.3);
      break;
    case 's_sc1':
      if (t) {
        bolt(t.pos.clone().setY(t.pos.y + 0.5));
        F.ring(t.pos, '#a8d8ff', 4.5, 0.5);
      }
      A.play('lightning');
      break;
    default:
      F.burst(p, a.fx, 16);
  }
}
export { chestOf };
