// A second small renderer: the turning figure in the character window, and the portraits in the unit frames.
import * as THREE from 'three';
import { Char } from './models.js';
import { makeModel } from './creatures.js';
import { G } from './core.js';
import { ZONES, CLASSES } from './data.js';
import { clamp } from './util.js';
// how much of a head fills the frame, and how far above the neck it is centred, both as a share of the body's height
const FACE = {
    hearthborn: [0.26, 0.062],
    thornkin: [0.255, 0.062],
    grundel: [0.35, 0.08],
    skarrow: [0.285, 0.06],
    brannoc: [0.285, 0.055],
    veilborn: [0.25, 0.062],
  },
  HOME = {
    hearthborn: 'vale',
    thornkin: 'gloam',
    grundel: 'frost',
    skarrow: 'amber',
    brannoc: 'moor',
    veilborn: 'cinder',
  };
const mixc = (a, b, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    A = p(a),
    B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join()})`;
};
function backdrop(g, S, z, glow, seed) {
  // a small painted view of home: sky, a light behind the head, ridges and drifting sparks
  let k = seed * 97 + 13;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, mixc(z.sky[0], '#0a0c1c', 0.3));
  sky.addColorStop(0.62, z.sky[1]);
  sky.addColorStop(1, z.fog);
  g.fillStyle = sky;
  g.fillRect(0, 0, S, S);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(S * 0.5, S * 0.5);
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI / 7 + rnd() * 0.12);
    const r = g.createLinearGradient(0, 0, 0, -S * 0.8);
    r.addColorStop(0, glow + '50');
    r.addColorStop(1, glow + '00');
    g.fillStyle = r;
    g.beginPath();
    g.moveTo(-4, 0);
    g.lineTo(-S * 0.07, -S);
    g.lineTo(S * 0.07, -S);
    g.lineTo(4, 0);
    g.fill();
  }
  g.restore();
  const h = g.createRadialGradient(S * 0.5, S * 0.46, 0, S * 0.5, S * 0.46, S * 0.58);
  h.addColorStop(0, glow + 'b0');
  h.addColorStop(0.55, glow + '48');
  h.addColorStop(1, glow + '00');
  g.fillStyle = h;
  g.fillRect(0, 0, S, S);
  for (let l = 0; l < 3; l++) {
    const y0 = S * (0.6 + l * 0.12);
    g.fillStyle = mixc(z.grass, l < 1 ? z.fog : '#141018', [0.55, 0.38, 0.66][l]);
    g.beginPath();
    g.moveTo(0, S);
    const a = rnd() * 6,
      b = rnd() * 6;
    for (let x = 0; x <= S; x += 4)
      g.lineTo(x, y0 + Math.sin((x / S) * 6 + a) * S * 0.05 + Math.sin((x / S) * 17 + b) * S * 0.018);
    g.lineTo(S, S);
    g.fill();
  }
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const x = rnd() * S,
      y = rnd() * S,
      r = 1 + rnd() * 4.5,
      q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, 'rgba(255,240,200,.75)');
    q.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
}
export class Stage {
  constructor() {
    this.c = document.createElement('canvas');
    this.R = new THREE.WebGLRenderer({ canvas: this.c, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.R.toneMapping = THREE.ACESFilmicToneMapping;
    this.R.toneMappingExposure = 1.15;
    this.S = new THREE.Scene();
    this.S.add(new THREE.HemisphereLight(0xffeedd, 0x6a5a5a, 2.1));
    const k = new THREE.DirectionalLight(0xfff0d8, 2.8);
    k.position.set(2, 3, 4);
    const r = new THREE.DirectionalLight(0x9fc0ff, 1.8);
    r.position.set(-3, 2, -3);
    this.S.add(k, r);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.05, 60);
    this.ry = 0.35;
    this.zoom = 0;
    this.shots = new Map();
    this.host = null;
    this.sz = '';
    this.c.className = 'stage';
    let d = null;
    this.c.addEventListener('pointerdown', e => {
      d = [e.clientX, this.ry];
      this.c.setPointerCapture?.(e.pointerId);
    });
    this.c.addEventListener('pointermove', e => {
      if (d) this.ry = d[1] + (e.clientX - d[0]) * 0.011;
    });
    this.c.addEventListener('pointerup', () => {
      d = null;
    });
    this.c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom = clamp(this.zoom - Math.sign(e.deltaY) * 0.34);
      },
      { passive: false },
    );
  }
  look(look, wep, drawn) {
    if (!this.ch) {
      this.ch = new Char(look);
      this.S.add(this.ch.root);
    }
    this.ch.setLook(look);
    this.ch.setWeapons(wep[0], wep[1]);
    this.drawn = drawn;
  }
  mount(el) {
    this.host = el;
    el.append(this.c);
    this.sz = '';
  }
  frame(dt) {
    if (!this.host?.isConnected || !this.ch) return;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    const key = w + 'x' + h;
    if (key !== this.sz) {
      this.sz = key;
      this.R.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      this.R.setSize(w, h);
      this.cam.aspect = w / h;
      this.cam.updateProjectionMatrix();
    }
    this.z = (this.z ?? 0) + (this.zoom - (this.z ?? 0)) * Math.min(1, dt * 8);
    const c = this.ch,
      H = c.height,
      d = (H * 2.75 + 0.5) * (1 - this.z * 0.66),
      y = H * (0.55 + this.z * 0.33);
    c.root.visible = true;
    c.root.position.set(0, 0, 0);
    c.root.rotation.y = this.ry;
    c.setSheath(!this.drawn);
    c.update(dt, { speed: 0, combat: this.drawn });
    this.cam.position.set(0, y + H * 0.06, d);
    this.cam.lookAt(0, y, 0);
    this.R.render(this.S, this.cam);
  }
  portrait(u, force) {
    // one still per kind of creature or person
    const key =
      u.kind === 'mob' || u.kind === 'pet' ? (u.mob || u.pet) + (u.stir || '') : u.kind === 'npc' ? u.npc : u.id;
    if (!force && this.shots.has(key)) return this.shots.get(key);
    let m;
    const beast = (u.kind === 'mob' || u.kind === 'pet') && u.m.m !== 'man';
    try {
      m = beast
        ? makeModel(u.m.m, u.m.o)
        : u.kind === 'mob'
          ? makeModel('man', { ...u.m.o, v: u.v })
          : new Char(u.look || u.model.look);
    } catch {
      return '';
    }
    const S = 192;
    this.R.setPixelRatio(1);
    this.R.setSize(S, S);
    this.cam.aspect = 1;
    this.cam.updateProjectionMatrix();
    if (this.ch) this.ch.root.visible = false;
    this.S.add(m.root);
    m.root.rotation.y = beast ? 0.72 : 0.4;
    m.update(0.4, { speed: 0 });
    m.update(0.4, { speed: 0 });
    m.root.updateMatrixWorld(true);
    const at = new THREE.Vector3(),
      race = u.look?.race || m.look?.race;
    let view,
      up = 0;
    if (beast) {
      const f = m.e?.face;
      if (f) {
        const [p, l] = f,
          q = Math.min(1.35, Math.max(1, (m.height * 0.34) / (l * m.s)));
        at.set(p[0], p[1], p[2] + l * 0.3)
          .multiplyScalar(m.s)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), m.root.rotation.y);
        view = l * m.s * 2.25 * q;
        up = view * 0.1;
      } else {
        at.set(0, m.height * 0.52, 0);
        view = Math.max(m.height * 1.25, m.radius * 1.9);
        up = view * 0.3;
      }
    } else {
      m.boneWorld('head', at);
      const k = FACE[race] || FACE.hearthborn;
      view = k[0] * m.height;
      at.y += k[1] * m.height;
    }
    const d = view / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
    this.cam.position.set(at.x, at.y + up, at.z + d);
    this.cam.lookAt(at);
    this.R.render(this.S, this.cam);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'),
      person = u === G.me || u.kind === 'peer' || u.kind === 'rival',
      id = person ? HOME[race] : u.m?.z || u.zone,
      z = ZONES.find(z => z.id === id) || ZONES[1];
    backdrop(g, S, z, (person && CLASSES[u === G.me ? G.P.cls : u.cls]?.col) || z.sun, String(key).length);
    g.shadowColor = 'rgba(0,0,0,.55)';
    g.shadowBlur = 12;
    g.drawImage(this.c, 0, 0, S, S);
    g.shadowBlur = 0;
    const v = g.createRadialGradient(S / 2, S * 0.46, S * 0.3, S / 2, S / 2, S * 0.56);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(12,6,2,.62)');
    g.fillStyle = v;
    g.fillRect(0, 0, S, S);
    let url = '';
    try {
      url = c.toDataURL('image/png');
    } catch {}
    this.S.remove(m.root);
    m.dispose();
    this.sz = '';
    this.shots.set(key, url);
    return url;
  }
}
