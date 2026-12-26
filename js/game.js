// The game itself: start-up, the frame loop, your movement and camera, and everything you can walk up to.
import * as THREE from 'three';
import { G, loadAll, storeSet, lookOf, wepOf, fix } from './core.js';
import { HOLD_AT } from './holds.js';
import { buildHolds } from './forts.js';
import { ZONES, ZI, PLACES, HOLDS, OBJ, CLASSES, MOBS, QUESTS, questXp } from './data.js';
import * as TR from './terrain.js';
import * as PR from './props.js';
import { shared } from './paint.js';
import { Geo, K } from './geo.js';
import { Char } from './models.js';
import { Beast } from './creatures.js';
import { FX } from './fx.js';
import * as A from './audio.js';
import * as U from './units.js';
import * as C from './combat.js';
import * as SP from './spells.js';
import * as L from './logic.js';
import * as N from './net.js';
import { UI } from './ui.js';
import { Bloom } from './bloom.js';
import { clamp, lerp, damp, angDiff, dist2, TAU, RNG, hashStr } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  $ = s => document.querySelector(s);
let R,
  S,
  cam,
  sky,
  grass,
  water,
  bulbs = [],
  drag = null,
  shakeK = 0,
  last = 0,
  saveT = 0;
export const keys = {},
  mouse = { x: 0, y: 0, l: 0, r: 0, mv: 0 },
  view = { yaw: 0, pitch: 0.28, dist: 9, want: 9, y: 0 };
Object.assign(G, { fxOn: 1, pets: [], chars: [], zone: 1, view, keys, mouse });
export const quality = () => {
  const q = G.set.q,
    dpr = Math.min(window.devicePixelRatio || 1, [1, 1, 1.5, 2][q]) * [0.75, 1, 1, 1][q];
  R.setPixelRatio(dpr);
  R.shadowMap.enabled = q > 0;
  sky.sun.castShadow = q > 0;
  const sz = [512, 1024, 2048, 3072][q];
  if (sky.sun.shadow.mapSize.x !== sz) {
    sky.sun.shadow.mapSize.set(sz, sz);
    sky.sun.shadow.map?.dispose();
    sky.sun.shadow.map = null;
  }
  grass.density = [0.25, 0.6, 1, 1.25][q];
  grass.update(focus(), true);
  G.fx.amount = [0.4, 0.7, 1, 1.2][q];
  resize();
  storeSet();
};
const focus = () => (G.mode === 'play' ? G.me.pos : G.spot || V());
function resize() {
  const w = innerWidth,
    h = innerHeight;
  R.setSize(w, h);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  G.ui?.resize(w, h);
}
// ---- loading ------------------------------------------------------------------------------------
export async function boot(report) {
  R = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.02;
  S = G.scene = new THREE.Scene();
  G.bloom = new Bloom(R);
  cam = G.cam = new THREE.PerspectiveCamera(62, 1, 0.15, 1500);
  G.R = R;
  const seg = (a, b) => k => report(a + (b - a) * clamp(k), null),
    say = (t, k) => report(k, t);
  say('Raising the land', 0.06);
  G.chars = loadAll();
  await TR.buildTerrain(S, seg(0.06, 0.34));
  water = TR.buildWater(S);
  say('Planting the forests', 0.36);
  await PR.plantTrees(S, seg(0.36, 0.52));
  say('Building the towns', 0.53);
  await PR.buildTowns(S, seg(0.53, 0.7));
  say('Laying the giants to rest', 0.71);
  await PR.buildLandmarks(S, seg(0.71, 0.8));
  say('Letting the goblins in', 0.8);
  await buildHolds(S, seg(0.8, 0.82));
  sky = G.sky = new TR.Sky(S);
  grass = new TR.Grass(S);
  G.fx = new FX(S);
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xffc080, 0, 16, 1.7);
    S.add(l);
    bulbs.push(l);
  }
  say('Waking the animals', 0.84);
  await pause();
  U.populate();
  things();
  say('Lighting the lanterns', 0.9);
  G.ui = new UI(G);
  await G.ui.init();
  quality();
  addEventListener('resize', resize);
  input();
  N.start();
  Object.assign(A.vol, { sfx: G.set.sfx, music: G.set.music });
  G.net = {
    hit: N.hit,
    heal: N.heal,
    act: N.act,
    look: N.look,
    cloud: N.cloud,
    chat: N.chat,
    forget: N.forget,
    count: N.count,
  };
  backdrop('hearthborn');
  say('Compiling the light', 0.95);
  await pause();
  sky.first = true;
  frameSelect(0.016);
  R.compile(S, cam);
  R.render(S, cam);
  report(1, 'Ready');
  G.mode = 'select';
  G.ui.select();
  last = performance.now();
  R.setAnimationLoop(loop);
}
const pause = () => new Promise(r => setTimeout(r, 0));
// ---- things in the world that can be used ---------------------------------------------------------
export const ways = {};
function things() {
  const O = G.objs;
  const mesh = (g, x, z, ry = 0, y) => {
    const m = new THREE.Mesh(g, PR.stoneMat);
    m.position.set(x, y ?? TR.height(x, z), z);
    m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    S.add(m);
    return m;
  };
  for (const id in PLACES) {
    const T = TR.TOWN[id],
      z = ZONES[ZI[id]];
    O.push((ways[id] = { kind: 'way', id, n: z.town + ' Waystone', x: T[0] + 1, z: T[1] - 7, r: 5 }));
    const G1 = TR.toWorld(id, PLACES[id].giant.p);
    O.push({ kind: 'land', id, n: PLACES[id].giant.n, x: G1[0], z: G1[1], r: 42, hid: 1 });
    // the bounty board goes to the first clear spot near the square
    let b = null;
    for (let k = 0; k < 60 && !b; k++) {
      const a = k * 2.4,
        d = 9 + k * 0.12,
        x = T[0] + Math.cos(a) * d,
        y = T[1] + Math.sin(a) * d;
      const p = V(x, 0, y);
      if (
        TR.collide(p, 1.5) ||
        TR.roadDist(x, y) < 2.6 ||
        G.units.some(u => u.kind === 'npc' && !u.wander && dist2(u.pos.x, u.pos.z, x, y) < 3.2)
      )
        continue;
      b = [x, y];
    }
    b = b || [T[0] + 8, T[1]];
    const g = new Geo();
    for (const s of [-1, 1]) g.cyl(s * 1.1, -0.5, 0, 0.1, 3.1, { kind: K.wood, color: '#5a3c26', seg: 7 });
    g.box(0, 0.9, 0, 2.3, 1.35, 0.12, { kind: K.wood, color: '#8a6440' }).box(0, 2.35, 0.05, 2.8, 0.14, 0.5, {
      kind: K.wood,
      color: '#5a3c26',
    });
    [
      [-0.7, 1.65, 0.1],
      [0.05, 1.5, -0.12],
      [0.72, 1.7, 0.06],
      [-0.3, 1.2, 0.2],
      [0.55, 1.15, -0.15],
    ].forEach(([x, y, a], i) =>
      g
        .at(x, y, 0.08, 0, 0, a)
        .box(0, -0.22, 0, 0.44, 0.5, 0.02, { kind: K.cloth, color: i % 2 ? '#efe2c0' : '#dcc89c', bevel: 0.005 })
        .box(0, 0.2, 0.02, 0.06, 0.06, 0.03, { color: '#c0392b' })
        .reset(),
    );
    const ry = Math.atan2(T[0] - b[0], T[1] - b[1]);
    mesh(g.build(), b[0], b[1], ry);
    TR.addCollider({ x: b[0], z: b[1], hw: 1.3, hd: 0.3, a: ry, top: TR.height(...b) + 2.4 });
    O.push({ kind: 'board', id, n: 'Bounty Board', x: b[0], z: b[1], r: 4.5, top: 3 });
  }
  const cp = TR.FIELD.camp;
  O.push((ways.field = { kind: 'way', id: 'field', n: 'Truce Camp Waystone', x: cp[0] - 5, z: cp[1] - 5, r: 5 }));
  for (const id in PLACES)
    for (const k in PLACES[id].objs) {
      const g = PR.questObject(k),
        dg = PR.doneObject(k);
      for (const p of PLACES[id].objs[k]) {
        let [x, z] = TR.toWorld(id, p);
        const q = V(x, 0, z);
        for (
          let i = 0;
          i < 30 &&
          (TR.height(q.x, q.z) < (k === 'bell' ? -0.7 : 0.4) || TR.collide(q, 1.4) || TR.roadDist(q.x, q.z) < 4);
          i++
        )
          q.set(x + Math.cos(i * 2.4) * i * 1.1, 0, z + Math.sin(i * 2.4) * i * 1.1);
        x = q.x;
        z = q.z;
        O.push({
          kind: 'obj',
          id: k,
          n: OBJ[k].n,
          x,
          z,
          r: 4.2,
          m: mesh(g, x, z, x),
          dm: dg && (d => ((d.visible = false), d))(mesh(dg, x, z, x)),
          off: 0,
          zone: ZI[id],
        });
      }
    }
  // the goblin and thug dens: their strongbox, and whatever else there is to take, free, light or burn
  for (const id in HOLDS) {
    const h = TR.HOLD[id],
      put = (oid, kind, [t, d], g, dg, more) => {
        const p = h.at(t, d),
          q = V(p[0], 0, p[1]);
        for (let i = 0; i < 40 && (TR.collide(q, kind === 'box' ? 1.1 : 0.9) || TR.height(q.x, q.z) < 0.3); i++)
          q.set(p[0] + Math.cos(i * 2.4) * i * 0.22, 0, p[1] + Math.sin(i * 2.4) * i * 0.22);
        const ry = Math.atan2(h.x - q.x, h.z - q.z),
          m = mesh(g, q.x, q.z, ry);
        m.userData.far = kind === 'box' ? 0 : 150;
        const dm = dg && mesh(dg, q.x, q.z, ry);
        if (dm) dm.visible = false;
        O.push({
          kind,
          id: oid,
          n: OBJ[oid].n,
          x: q.x,
          z: q.z,
          r: 3.8,
          m,
          dm,
          off: 0,
          zone: ZI[id],
          hold: id,
          ...more,
        });
      };
    put('box_' + id, 'box', HOLDS[id].box, PR.questObject('box_' + id), PR.doneObject('box_' + id));
    for (const k in HOLD_AT)
      if (k.endsWith('_' + id)) {
        const g = PR.questObject(k),
          dg = PR.doneObject(k);
        for (const a of HOLD_AT[k]) put(k, 'obj', a, g, dg);
      }
    O.push({ kind: 'hold', id, n: HOLDS[id].n, x: h.x, z: h.z, r: h.R + 16, hid: 1 });
  }
  // herbs, war banners and lost crates: scattered over each zone, clear of roads, towns and water
  for (const id in PLACES) {
    const T = TR.TOWN[id],
      r = RNG(hashStr('finds' + id)),
      used = [];
    for (const k of ['herb', 'banner', 'crate']) {
      const oid = k + '_' + id,
        lv = Math.min(...QUESTS.filter(q => q.goal.use?.[0] === oid).map(q => q.lv)),
        g = PR.questObject(oid);
      for (let n = 0, t = 0; n < 9 && t < 900; t++) {
        const [x, z] = TR.toWorld(id, [r.range(-120, 150), r.range(-150, 150)]),
          q = V(x, 0, z),
          h = TR.height(x, z),
          gap = t < 500 ? 42 : 22;
        if (
          h < 0.8 ||
          h > 45 ||
          TR.slopeAt(x, z) > 0.55 ||
          TR.zoneAt(x, z) !== ZI[id] ||
          TR.roadDist(x, z) < 7 ||
          dist2(x, z, ...T) < 55 ||
          TR.collide(q, 1.6) ||
          dist2(x, z, ...TR.toWorld(id, PLACES[id].lair)) < 34 ||
          (TR.HOLD[id] && dist2(x, z, TR.HOLD[id].x, TR.HOLD[id].z) < TR.HOLD[id].R + 12) ||
          used.some(u => dist2(u[0], u[1], x, z) < (u[2] === k ? gap : 9)) ||
          (t < 700 && U.dangerAt(x, z, lv))
        )
          continue;
        n++;
        used.push([x, z, k]);
        const m = mesh(g, x, z, r() * 6);
        m.visible = false;
        m.userData.far = 170;
        O.push({ kind: 'obj', id: oid, n: OBJ[oid].n, x, z, r: 3.8, m, off: 0, zone: ZI[id] });
      }
    }
  }
  const bm = PR.beaconMesh().build();
  TR.FIELD.beacons.forEach(([n, x, z], i) => {
    mesh(bm, x, z);
    O.push({ kind: 'beacon', i, n, x, z, r: 7, own: 0, cap: 0, y: TR.height(x, z) });
  });
  G.beacons = O.filter(o => o.kind === 'beacon');
  for (const o of O) o.y = o.y ?? TR.height(o.x, o.z);
}
// ---- character select backdrop: each people stands in a different land -----------------------------------
const BACK = {
    hearthborn: ['vale', 0.33, 52],
    thornkin: ['gloam', 0.36, 44],
    grundel: ['cinder', 0.3, 52],
    skarrow: ['amber', 0.31, 50],
    brannoc: ['frost', 0.36, 62],
    veilborn: ['moor', 0.9, 44],
  },
  spots = {};
function clearSpot(z, dist) {
  // open ground with the giant behind it and nothing between the camera and the character
  const g = TR.toWorld(z, PLACES[z].giant.p);
  let best = null,
    bs = -1e9;
  for (let i = 0; i < 520; i++) {
    const a = i * 2.39996,
      d = dist * (0.8 + (i % 9) * 0.07),
      x = g[0] + Math.cos(a) * d,
      zz = g[1] + Math.sin(a) * d,
      h = TR.height(x, zz);
    if (h < 0.7 || TR.slopeAt(x, zz) > 0.35 || TR.zoneAt(x, zz) !== ZI[z]) continue;
    const ry = Math.atan2(x - g[0], zz - g[1]);
    let ok = true,
      sc = -Math.max(0, TR.roadDist(x, zz) - 1.2) * 0.8;
    for (let k = -3; k < 8 && ok; k++)
      for (const o of [-2.4, 0, 2.4]) {
        const q = V(x + Math.sin(ry) * k + Math.cos(ry) * o, 0, zz + Math.cos(ry) * k - Math.sin(ry) * o);
        if (TR.collide(q, 1.1) || Math.abs(TR.height(q.x, q.z) - h) > 1.3) {
          ok = false;
          break;
        }
      }
    if (!ok) continue;
    for (let k = 6; k < d - 14; k += 3) {
      const q = V(x - Math.sin(ry) * k, 0, zz - Math.cos(ry) * k);
      if (TR.collide(q, 1.5)) sc -= 1.6;
      if (TR.height(q.x, q.z) > h + 3) sc -= 3;
    }
    if (sc > bs) {
      bs = sc;
      best = [x, zz, ry];
    }
  }
  return best || [g[0] + dist, g[1], Math.PI / 2];
}
export function backdrop(race) {
  const [z, t, d] = BACK[race];
  if (G.back === race) return;
  G.back = race;
  const [x, zz, ry] = spots[z] || (spots[z] = clearSpot(z, d));
  G.spot = V(x, TR.height(x, zz), zz);
  G.spotRy = ry;
  G.zone = ZI[z];
  sky.t = t;
  sky.first = true;
  grass?.update(G.spot, true);
}
export function showChar(look, wep) {
  if (!G.doll) {
    G.doll = new Char(look);
    S.add(G.doll.root);
    G.dollRy = 0;
  }
  G.doll.setLook(look);
  G.doll.setWeapons(wep[0], wep[1]);
  G.doll.root.visible = true;
}
function frameSelect(dt) {
  G.time += dt;
  shared.uTime.value += dt;
  const p = G.spot;
  sky.t = Math.max(0.02, sky.t - dt / 1080);
  if (G.doll) {
    G.doll.root.position.copy(p);
    G.doll.root.rotation.y = G.spotRy + (G.dollRy || 0);
    G.doll.setSheath(!(G.time % 14 > 9));
    G.doll.update(dt, { speed: 0, combat: G.time % 14 > 9 });
  }
  const z = G.dollZoom || 0;
  G.dollZ = damp(G.dollZ ?? z, z, 6, dt);
  const h = G.doll ? G.doll.height : 1.8,
    d = lerp(h * 1.05 + 2.5, h * 0.32 + 0.7, G.dollZ),
    a = G.spotRy,
    off =
      (document.querySelector('.mk') ? 0 : -370 / innerWidth) *
      d *
      Math.tan((cam.fov * Math.PI) / 360) *
      cam.aspect *
      -1;
  const ty = p.y + lerp(h * 0.52, h * 0.9, G.dollZ);
  cam.position.set(
    p.x + Math.sin(a) * d + Math.cos(a) * off,
    Math.max(ty + 0.25, TR.height(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d) + 0.5),
    p.z + Math.cos(a) * d - Math.sin(a) * off,
  );
  cam.lookAt(p.x + Math.cos(a) * off, ty, p.z - Math.sin(a) * off);
  cam.updateMatrixWorld();
  sky.update(dt, G.zone, p, water, cam);
  grass.update(p);
  lampsAt(p, dt);
  G.fx.ambient(G.zone, p, dt, sky.night);
  G.fx.update(dt, cam, R.domElement.height);
  fades(p);
}
// ---- entering the world ------------------------------------------------------------------------------------
export function enter(c) {
  G.P = fix(c);
  if (G.doll) {
    S.remove(G.doll.root);
    G.doll.dispose();
    G.doll = null;
  }
  const me = (G.me = U.unit({
    kind: 'me',
    n: c.name,
    cds: {},
    lv: c.lv,
    radius: 0.45,
    st: {},
    cp: 0,
    gcd: 0,
    swing: 0,
    fight: 0,
    res: 100,
  }));
  me.model = new Char(lookOf(c));
  const w = wepOf(c);
  me.model.setWeapons(w[0], w[1]);
  me.height = me.model.height;
  S.add(me.model.root);
  let p = c.pos;
  if (!p || !Number.isFinite(p[0] + p[1])) {
    const T = TR.TOWN.vale;
    p = [T[0] + 1.5, T[1] - 11.5, Math.PI];
    const a = Math.atan2(T[0] + 5 - p[0], T[1] + 3 - p[1]);
    p[2] = a;
  }
  me.pos.set(p[0], 0, p[1]);
  TR.collide(me.pos, 0.5);
  me.pos.y = Math.max(TR.height(me.pos.x, me.pos.z), -1.15);
  me.ry = p[2] || 0;
  view.yaw = me.ry;
  view.pitch = 0.24;
  view.y = me.pos.y;
  me.vy = 0;
  me.air = 0;
  me.fallY = me.pos.y;
  me.mv = [0, 0];
  G.mode = 'play';
  G.time = Math.max(G.time, 1);
  c.potT = 0;
  L.refresh(true);
  if (Number.isFinite(c.hp)) me.hp = Math.max(1, Math.round(me.maxHp * clamp(c.hp, 0.05, 1)));
  me.res = CLASSES[c.cls].res === 'Fury' ? 0 : Number.isFinite(c.res) ? c.res : 100;
  sky.t = 0.34;
  sky.first = true;
  G.zone = TR.zoneAt(me.pos.x, me.pos.z);
  G.zn = -1;
  G.back = null;
  G.ui.play();
  bars();
  questsChanged();
  grass.update(me.pos, true);
  L.save();
  G.spawned = 0;
  if (!c.seen.intro) {
    c.seen.intro = 1;
    G.ui.intro();
  }
  N.look();
}
export function leave() {
  L.save(1);
  N.leave();
  C.clearJobs();
  for (const u of [...G.units]) {
    if (u.kind === 'pet' || u.kind === 'rival' || u.summon || u === G.me) U.removeUnit(u);
    else {
      u.hate.clear();
      if (u.kind === 'mob' && !u.dead) {
        u.pos.copy(u.home);
        u.hp = u.maxHp;
        u.evade = 0;
      }
    }
  }
  if (G.duel) G.duel = null;
  if (G.mountM) {
    G.mountM.dispose();
    G.mountM = null;
  }
  G.pets = [];
  G.target = null;
  G.P = null;
  G.me = null;
  G.mode = 'select';
  G.ui.select();
}
G.leave = leave;
G.enter = enter;
G.showChar = showChar;
G.backdrop = backdrop;
G.quality = quality;
export function bars() {
  const c = G.P,
    ids = [...G.me.kit.filter(a => !a.sig && !a.racial).map(a => a.id)];
  const sig = G.me.kit.find(a => a.sig),
    rc = G.me.kit.find(a => a.racial),
    def = [...ids.slice(0, 8), sig?.id || null, rc.id, '#potion', '#food'];
  const ok = x => x === null || x === '#potion' || x === '#food' || G.me.kit.some(a => a.id === x);
  if (!Array.isArray(c.bar) || c.bar.length !== 12) c.bar = def;
  c.bar = c.bar.map(x => (ok(x) ? x : null));
  if (sig && !c.bar.includes(sig.id)) {
    const i = c.bar[8] === null ? 8 : c.bar.indexOf(null);
    if (i >= 0) c.bar[i] = sig.id;
  }
  G.ui.bar(true);
}
G.bars = bars;
// ---- hooks the rules call -------------------------------------------------------------------------------------
G.shake = k => {
  if (G.set.shake) shakeK = Math.max(shakeK, k);
};
G.heal = n => C.heal(G.me, G.me, n);
G.buff = b => C.buff(G.me, b, G.me);
G.levelFx = () => {
  const p = G.me.pos;
  SP.shaft(p, '#ffe08a', 2.2, 2.2, 22);
  G.fx.column(p, 'holy', 7, 120);
  G.fx.ring(p, '#ffe27a', 9, 1.2);
  G.fx.burst(SP.chestOf(G.me), 'sunburst', 60, { v: 9, s: 1.5 });
  G.me.model.play('roar', 1.2);
};
G.beat = u => L.killed(u);
G.onKill = (u, by) => {
  if (u.tagged === G.me || by === G.me || by?.owner === G.me || (u.kind === 'rival' && u.dead)) L.killed(u);
  if (u.kind === 'pet') {
    G.pets = G.pets.filter(p => p !== u);
    if (u.owner === G.me) G.ui.say(u.n + ' has fallen. Call again when you are ready.', 'bad');
  }
};
export function questsChanged() {
  G.ui.quests();
}
G.questsChanged = questsChanged;
G.die = by => {
  const m = G.me;
  m.auto = 0;
  m.cast = null;
  m.eat = null;
  m.sit = 0;
  dismount();
  A.play('death');
  for (const u of G.units)
    if (u.hate.has(m)) {
      u.hate.delete(m);
      if (u.kind === 'mob' && !u.hate.size) U.reset(u);
    }
  for (const p of [...G.pets]) U.removeUnit(p);
  G.pets = [];
  G.ui.dead(by);
  if (by && by.kind !== 'mob') G.ui.say(by.n + ' defeated you.', 'bad');
};
G.revive = here => {
  const m = G.me;
  if (!m.dead) return;
  m.dead = 0;
  m.st.dead = false;
  m.buffs.length = 0;
  if (!here) {
    const z = G.zone === 0 ? null : ZONES[G.zone].id,
      y = z ? TR.toWorld(z, PLACES[z].yard) : [TR.FIELD.camp[0], TR.FIELD.camp[1] - 8];
    tele(y[0] + 3, y[1] + 3);
  }
  m.hp = Math.round(m.maxHp * 0.6);
  m.res = CLASSES[G.P.cls].res === 'Fury' ? 0 : 60;
  SP.shaft(m.pos, '#a0d8ff', 1.8, 1.6);
  G.ui.unit();
  L.save();
};
export function tele(x, z, ry) {
  const m = G.me;
  m.pos.set(x, 0, z);
  TR.collide(m.pos, 0.6);
  m.pos.y = Math.max(TR.height(m.pos.x, m.pos.z), -1.15);
  m.vy = 0;
  m.air = 0;
  m.fallY = m.pos.y;
  m.mv = [0, 0];
  m.dash = null;
  m.push = null;
  if (ry !== undefined) {
    m.ry = ry;
    view.yaw = ry;
  }
  view.y = m.pos.y;
  sky.first = true;
  G.zone = TR.zoneAt(m.pos.x, m.pos.z);
  grass.update(m.pos, true);
  for (const p of G.pets) p.pos.copy(m.pos);
}
export function travel(id) {
  const c = G.P,
    w = ways[id];
  if (!w || !c.ways[id]) return;
  if (G.me.combat) {
    G.ui.err('You cannot travel while fighting.');
    return;
  }
  G.ui.fade(() => {
    tele(w.x + 2.4, w.z + 2.4);
    A.play('arcane');
    G.fx.column(G.me.pos, 'arcane', 4, 50);
    L.save();
  });
}
G.travel = travel;
G.rest = (z, set) => {
  if (set) {
    G.P.inn = z;
    G.ui.say('Your lamp now burns at ' + (ZONES[ZI[z]].town || 'the camp') + '.', 'level');
    L.save();
  }
};
G.hearth = () => {
  const m = G.me;
  if (m.combat) {
    G.ui.err('You cannot do that while fighting.');
    return;
  }
  if ((G.P.homeT || 0) > Date.now()) {
    G.ui.err(`Ready in ${Math.ceil((G.P.homeT - Date.now()) / 60000)} min.`);
    return;
  }
  if (m.mount) dismount();
  m.cast = {
    n: 'Follow the lamp home',
    t: 6,
    d: 6,
    fn: () => {
      G.P.homeT = Date.now() + 6e5;
      const w = ways[G.P.inn] || ways.vale;
      G.ui.fade(() => {
        tele(w.x + 2.4, w.z + 2.4);
        L.save();
      });
    },
  };
};
// ---- mounts: each people rides something different ---------------------------------------------------------------
export const MOUNTS = {
  hearthborn: [
    'horse',
    'Vale Courser',
    { c: '#7a4a2c', c2: '#2a1a14', c3: '#c89a70', s: 1.02, saddle: '#2f5a8a', sock: '#f0e8dc', sockH: 0.4 },
    1.5,
  ],
  thornkin: ['elk', 'Grove Elk', { c: '#8a6a48', c2: '#3a2a1e', c3: '#c8a880', s: 1.02, saddle: '#4a7a3a' }, 1.44],
  grundel: ['goat', 'Mountain Ram', { c: '#d8d0c0', c2: '#8a8070', c3: '#f0ece0', s: 1.32, saddle: '#a8402e' }, 1.12],
  skarrow: ['horse', 'Ash Strider', { c: '#4a4a54', c2: '#17161c', c3: '#8a8a98', s: 1, saddle: '#5a3f8a' }, 1.48],
  brannoc: ['bear', 'Cave Bear', { c: '#4a3424', c2: '#20160f', c3: '#7a5a40', s: 1.5, saddle: '#b8782e' }, 1.5],
  veilborn: [
    'leopard',
    'Moon Leopard',
    {
      c: '#c8c8dc',
      c2: '#6a6a88',
      c3: '#f4f4ff',
      s: 1.72,
      coat: 'rosette',
      pc: '#3a3a5a',
      freq: 13,
      saddle: '#4a3a8a',
      eye: '#8fd8ff',
    },
    1.12,
  ],
};
export function mount() {
  const m = G.me,
    c = G.P;
  if (m.mount) {
    dismount();
    return;
  }
  if (c.lv < 20) {
    G.ui.err('You can ride from level 20.');
    return;
  }
  if (m.combat) {
    G.ui.err('You cannot mount while fighting.');
    return;
  }
  if (m.swim) {
    G.ui.err('You cannot mount here.');
    return;
  }
  if (m.cast || m.dead) return;
  m.sit = 0;
  const [, n] = MOUNTS[c.race];
  m.cast = {
    n: 'Calling ' + n,
    t: 1.4,
    d: 1.4,
    fn: () => {
      m.mount = 1;
      const M = MOUNTS[c.race];
      if (!G.mountM) G.mountM = new Beast(M[0], M[2]);
      S.add(G.mountM.root);
      G.fx.burst(m.pos, 'wind', 18, { up: 0.1 });
      A.play('horn', 0.4);
      m.model.setSheath(true);
    },
  };
}
export function dismount() {
  const m = G.me;
  if (!m?.mount) return;
  m.mount = 0;
  if (G.mountM) G.scene.remove(G.mountM.root);
  G.fx.burst(m.pos, 'wind', 12, { up: 0.1 });
}
G.dismount = dismount;
G.mount = mount;
// ---- duels in the ring -----------------------------------------------------------------------------------------------
G.startDuel = () => {
  const m = G.me,
    c = G.P;
  if (G.duel || m.combat || m.dead) return;
  const back = [m.pos.x, m.pos.z, m.ry];
  G.ui.fade(() => {
    if (m.dead || G.me !== m) return;
    dismount();
    const A0 = TR.ARENA;
    tele(A0[0] - 9, A0[1], Math.PI / 2);
    m.hp = m.maxHp;
    const r = U.spawnRival(A0[0] + 9, A0[1], clamp(c.lv, 5, 20), { x: { duel: 1 } });
    r.ry = -Math.PI / 2;
    r.wait = 1;
    G.duel = { r, back };
    G.pets.forEach(p => p.pos.copy(m.pos));
    G.ui.count(4, () => {
      if (!G.duel) return;
      r.hate.set(m, 1);
      G.target = r;
      A.play('horn');
    });
    r.frozen = G.time + 4;
  });
};
G.duelEnd = won => {
  const D = G.duel;
  if (!D) return;
  G.duel = null;
  const m = G.me;
  m.buffs.length = 0;
  D.r.hate.clear();
  D.r.duel = 0;
  D.r.kind = 'npc';
  D.r.role = 'done';
  D.r.cast = null;
  if (won) {
    G.P.duels++;
    D.r.st.sit = true;
    A.play('done');
    G.ui.banner('Victory', D.r.n + ' yields');
    L.progress('duel');
    L.renown(40);
    L.xp(questXp(G.P.lv) * 0.5);
    L.money(60 + G.P.lv * 22);
  } else {
    A.play('death', 0.6);
    G.ui.banner('Defeat', 'You yield. No harm done.');
  }
  C.after(3.4, () =>
    G.ui.fade(() => {
      U.removeUnit(D.r);
      tele(...D.back);
      m.hp = m.maxHp;
      L.save();
    }),
  );
};
// ---- input: the same as the game it learned from ------------------------------------------------------------------------
function input() {
  const cv = $('#view'),
    typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  addEventListener('contextmenu', e => {
    if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault();
  });
  addEventListener('keydown', e => {
    A.start();
    if (typing()) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (G.mode !== 'play') return;
    if (
      ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Backspace'].includes(
        e.code,
      ) ||
      (e.altKey && e.code.startsWith('Digit'))
    )
      e.preventDefault();
    if (e.ctrlKey || e.metaKey) return;
    if (!e.repeat) {
      keys[e.code] = 1;
      press(e);
    }
  });
  addEventListener('keyup', e => {
    delete keys[e.code];
  });
  addEventListener('blur', () => {
    for (const k in keys) delete keys[k];
    mouse.l = mouse.r = 0;
  });
  cv.addEventListener('mousedown', e => {
    A.start();
    document.activeElement?.blur?.();
    if (G.mode === 'select') {
      drag = { sx: e.clientX, ry: G.dollRy || 0 };
      return;
    }
    if (G.mode !== 'play') return;
    if (e.button === 1) {
      e.preventDefault();
      G.me.run = !G.me.run;
      return;
    }
    mouse[e.button === 2 ? 'r' : 'l'] = 1;
    mouse.mv = mouse.l && mouse.r ? 99 : 0;
    mouse.dx = e.clientX;
    mouse.dy = e.clientY;
    mouse.px = e.clientX;
    mouse.py = e.clientY;
  });
  addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (drag) {
      G.dollRy = drag.ry + (e.clientX - drag.sx) * 0.01;
      return;
    }
    if (G.mode !== 'play' || !(mouse.l || mouse.r)) return;
    const locked = document.pointerLockElement === cv,
      dx = locked ? e.movementX : e.clientX - mouse.px,
      dy = locked ? e.movementY : e.clientY - mouse.py;
    mouse.px = e.clientX;
    mouse.py = e.clientY;
    mouse.mv += Math.abs(dx) + Math.abs(dy);
    if (mouse.mv < 4) return;
    if (!locked && G.set.lock && !mouse.asked) {
      mouse.asked = 1;
      try {
        const q = cv.requestPointerLock?.();
        q?.catch?.(() => {});
      } catch {}
    }
    document.body.classList.add('look');
    if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;
    const s = 0.0042 * G.set.turn;
    view.yaw -= dx * s;
    view.pitch = clamp(view.pitch + dy * s, -1.2, 1.45);
  });
  addEventListener('mouseup', e => {
    if (drag) {
      drag = null;
      return;
    }
    if (G.mode !== 'play') return;
    const b = e.button === 2 ? 'r' : 'l',
      was = mouse[b],
      small = mouse.mv < 6;
    if (e.button === 1) return;
    mouse[b] = 0;
    if (!mouse.l && !mouse.r) {
      mouse.asked = 0;
      if (document.pointerLockElement) document.exitPointerLock?.();
      document.body.classList.remove('look');
    }
    if (was && small) click(b === 'r', mouse.dx, mouse.dy);
  });
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const k = e.deltaMode ? 20 : 1;
      if (G.mode === 'select') {
        G.dollZoom = clamp((G.dollZoom || 0) - Math.sign(e.deltaY) * 0.25);
        return;
      }
      view.want = clamp(
        view.want * Math.exp(clamp(e.deltaY * k, -200, 200) * 0.0016) + (view.want < 0.6 && e.deltaY > 0 ? 1.2 : 0),
        0,
        24,
      );
      if (view.want < 0.9 && e.deltaY < 0) view.want = 0;
    },
    { passive: false },
  );
  addEventListener('beforeunload', () => {
    if (G.mode === 'play') L.save(1);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.mode === 'play') L.save(1);
  });
}
const NUMS = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
];
function press(e) {
  const k = e.code,
    ui = G.ui,
    m = G.me,
    i = NUMS.indexOf(k);
  if (i >= 0) {
    slot(i);
    return;
  }
  switch (k) {
    case 'Escape':
      if (ui.closeTop()) return;
      if (m.cast && !m.cast.move) {
        m.cast = null;
        m.gcd = 0;
      } else if (G.target) target(null);
      else ui.open('menu');
      break;
    case 'Tab':
      nextTarget(0, e.shiftKey);
      break;
    case 'NumLock':
      m.run = !m.run;
      break;
    case 'Enter':
    case 'NumpadEnter':
    case 'Slash':
      ui.focusChat();
      e.preventDefault();
      break;
    case 'KeyC':
      ui.open('char');
      break;
    case 'KeyB':
      ui.open('bags');
      break;
    case 'KeyL':
      ui.open('quests');
      break;
    case 'KeyN':
      ui.open('spec');
      break;
    case 'KeyP':
      ui.open('spells');
      break;
    case 'KeyM':
      ui.open('map');
      break;
    case 'KeyK':
    case 'KeyJ':
      ui.open('ledger');
      break;
    case 'KeyG':
      ui.open('looks');
      break;
    case 'KeyO':
      ui.open('help');
      break;
    case 'KeyR':
      mount();
      break;
    case 'KeyX':
      if (!m.mount && !m.combat && !m.moving && !m.swim) m.sit = !m.sit;
      break;
    case 'KeyZ':
      m.sheathT = m.model.sheath ? 1e9 : 0;
      break;
    case 'KeyF':
      useNear();
      break;
    case 'KeyT':
      if (U.attackable(G.target)) {
        m.auto = !m.auto;
      } else (nextTarget(1), (m.auto = U.attackable(G.target) ? 1 : 0));
      break;
    case 'KeyV':
      G.set.names = G.set.names ? 0 : 1;
      storeSet();
      break;
    case 'KeyH':
      pvp();
      break;
    case 'Space':
      m.jq = G.time + 0.12;
      if (m.sit) m.sit = 0;
      break;
    case 'F1':
      target(m);
      e.preventDefault();
      break;
  }
}
export function slot(i) {
  const id = G.P.bar[i];
  if (!id) return;
  G.ui.flashSlot(i);
  if (id === '#potion') return L.quick('potion');
  if (id === '#food') return L.quick('food');
  const a = G.me.kit.find(x => x.id === id);
  if (a) C.use(a);
}
G.slot = slot;
function pvp() {
  if (G.zone === 0) {
    G.ui.err('The Burned Field is always open to attack.');
    return;
  }
  G.me.flag = !G.me.flag;
  G.ui.say(
    G.me.flag ? 'You can now be attacked by other flagged players.' : 'You are no longer open to attack.',
    G.me.flag ? 'bad' : 'sys',
  );
}
G.pvp = pvp;
export function target(u) {
  if (u && (u.gone || u.hidden)) u = null;
  if (G.target !== u) {
    G.target = u;
    G.me.auto = 0;
    if (u) A.play('ui', 0.4);
    G.ui.target();
  }
}
G.setTarget = target;
export function nextTarget(silent, back) {
  const m = G.me;
  const l = G.units
    .filter(
      u =>
        U.attackable(u) &&
        u.dist < 40 &&
        u.model &&
        !(silent && u.kind === 'mob' && (u.passive || u.neutral) && !u.hate.size),
    )
    .filter(u => Math.abs(angDiff(view.yaw, Math.atan2(u.pos.x - m.pos.x, u.pos.z - m.pos.z))) < 1.15 || u.hate.has(m))
    .sort(
      (a, b) => (b.hate.has(m) - a.hate.has(m)) * 14 + a.dist - b.dist + ((a.passive ? 9 : 0) - (b.passive ? 9 : 0)),
    );
  if (!l.length) return;
  let i = l.indexOf(G.target);
  if (i < 0) {
    G.tabbed = new Set();
    i = 0;
  } else {
    G.tabbed = G.tabbed || new Set();
    G.tabbed.add(G.target);
    i = l.findIndex(u => !G.tabbed.has(u));
    if (i < 0) {
      G.tabbed.clear();
      G.tabbed.add(G.target);
      i = l.findIndex(u => u !== G.target);
      if (i < 0) i = 0;
    }
  }
  target(l[i]);
}
G.nextTarget = nextTarget;
const ray = new THREE.Raycaster(),
  nd = new THREE.Vector2();
export function pick(x, y) {
  // the unit or thing under the pointer
  nd.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  ray.setFromCamera(nd, cam);
  const o = ray.ray.origin,
    d = ray.ray.direction;
  let best = null,
    bt = 90;
  const test = (px, py, pz, r, h, u) => {
    const ex = px - o.x,
      ez = pz - o.z,
      dd = d.x * d.x + d.z * d.z;
    const t = Math.max(0, (ex * d.x + ez * d.z) / (dd || 1e-6));
    if (t > bt) return;
    const qx = o.x + d.x * t - px,
      qz = o.z + d.z * t - pz,
      qy = o.y + d.y * t;
    if (qx * qx + qz * qz < r * r && qy > py - 0.2 && qy < py + h) {
      bt = t;
      best = u;
    }
  };
  for (const u of G.units)
    if (u !== G.me && u.model && !u.hidden && (!u.dead || u.lootable))
      test(
        u.pos.x,
        u.pos.y,
        u.pos.z,
        Math.max(0.55, (u.radius || 0.5) * 1.15),
        u.dead ? Math.max(1, (u.radius || 0.5) * 1.6) : (u.height || 1.8) + 0.15,
        u,
      );
  for (const b of G.objs)
    if (!b.hid && !b.off && dist2(b.x, b.z, G.me.pos.x, G.me.pos.z) < 60)
      test(b.x, b.y, b.z, b.kind === 'beacon' ? 2 : 1.25, b.top || (b.kind === 'obj' ? 2 : 4.4), b);
  return best;
}
function click(right, x, y) {
  const u = pick(x, y);
  if (!u) {
    if (!right && !G.set.stick) target(null);
    return;
  }
  if (!u.pos) {
    if (right) useObj(u);
    return;
  }
  if (u.dead) {
    if (right) tryLoot(u);
    return;
  }
  target(u);
  if (right) act(u);
}
function act(u) {
  if (U.hostile(u)) {
    G.me.auto = 1;
    if (G.me.mount) dismount();
    return;
  }
  if (u.kind === 'npc') {
    if (dist2(u.pos.x, u.pos.z, G.me.pos.x, G.me.pos.z) > 6.5) {
      G.ui.err('Too far away.');
      return;
    }
    if (G.me.dead) return;
    u.ry = Math.atan2(G.me.pos.x - u.pos.x, G.me.pos.z - u.pos.z);
    G.ui.talk(u);
  }
}
function tryLoot(u) {
  if (dist2(u.pos.x, u.pos.z, G.me.pos.x, G.me.pos.z) > 6 + (u.radius || 0)) {
    G.ui.err('Too far away.');
    return;
  }
  L.loot(u);
  for (const o of G.units) if (o !== u && o.lootable && dist2(o.pos.x, o.pos.z, u.pos.x, u.pos.z) < 7) L.loot(o);
}
export function near() {
  const m = G.me;
  let b = null,
    bd = 1e9;
  if (m.dead) return null;
  for (const u of G.units) {
    if (u === m || u.hidden || !u.model) continue;
    const d = u.dist - (u.radius || 0.5);
    if (u.lootable && u.dead && d < 5 && d - 3 < bd) {
      b = u;
      bd = d - 3;
    } else if (
      u.kind === 'npc' &&
      u.role !== 'done' &&
      !/guard/.test(u.role) &&
      (u.role !== 'folk' || G.ui.mk0?.[u.npc]) &&
      d < 5 &&
      d < bd
    ) {
      b = u;
      bd = d;
    }
  }
  for (const o of G.objs) {
    if (o.hid || o.off || o.kind === 'beacon') continue;
    if (o.kind === 'obj' && !wants(o)) continue;
    if (o.kind === 'box' && m.combat) continue;
    const d = dist2(o.x, o.z, m.pos.x, m.pos.z);
    if (d < o.r && d < bd) {
      b = o;
      bd = d;
    }
  }
  return b;
}
G.near = near;
export const wants = o =>
  Object.keys(G.P.quests).some(id => {
    const q = L.quest(id);
    return q.goal.use?.[0] === o.id && !L.goalOf(q).ready;
  });
G.wants = wants;
function useNear() {
  const b = near();
  if (!b) return;
  if (b.dead) tryLoot(b);
  else if (b.pos) act(b);
  else useObj(b);
}
G.useNear = useNear;
function useObj(o) {
  const m = G.me;
  if (m.dead) return;
  if (dist2(o.x, o.z, m.pos.x, m.pos.z) > o.r + 1.5) {
    G.ui.err('Too far away.');
    return;
  }
  if (o.kind === 'way') {
    G.ui.open('map', 'travel');
    return;
  }
  if (o.kind === 'board') {
    G.ui.board(o);
    return;
  }
  if (o.kind === 'beacon') {
    G.ui.err('Stand beside the beacon to light it.', 1);
    return;
  }
  if (o.kind === 'box') {
    if (L.boxLeft(o.hold)) {
      G.ui.err(`Empty. Somebody will fill it again in ${Math.ceil(L.boxLeft(o.hold) / 60000)} min.`);
      return;
    }
    if (m.combat) {
      G.ui.err('Not while fighting.');
      return;
    }
    if (m.mount) dismount();
    if (m.cast) return;
    m.sit = 0;
    m.ry = Math.atan2(o.x - m.pos.x, o.z - m.pos.z);
    m.model.play('use', 3);
    m.cast = {
      n: 'Open the strongbox',
      t: 3,
      d: 3,
      use: 1,
      fn: () => {
        if (!L.openBox(o.hold)) return;
        A.play('loot');
        G.fx.burst(V(o.x, o.y + 0.8, o.z), 'light', 34, { up: 1.3 });
        world(0);
      },
    };
    return;
  }
  if (o.kind === 'obj') {
    if (!wants(o)) {
      G.ui.err('You have no reason to touch that.');
      return;
    }
    if (m.mount) dismount();
    if (m.cast) return;
    m.sit = 0;
    m.ry = Math.atan2(o.x - m.pos.x, o.z - m.pos.z);
    m.model.play('use', 2);
    m.cast = {
      n: `${OBJ[o.id].v} ${o.n}`,
      t: 2,
      d: 2,
      use: 1,
      fn: () => {
        if (o.off) return;
        o.off = G.time + 50;
        o.m.visible = false;
        if (o.dm) o.dm.visible = true;
        A.play(o.id === 'bell' ? 'bell' : 'quest', 0.7);
        G.fx.burst(
          V(o.x, o.y + 1, o.z),
          {
            lantern: 'fire',
            sack: 'light',
            hen: 'nature',
            page: 'light',
            keg: 'meteor',
            lamp: 'shadow',
            cage: 'light',
            flag: 'fire',
            scrap: 'light',
            spore: 'arcane',
            amberore: 'light',
            bell: 'spirit',
            cairn: 'frost',
            seal: 'fire',
            banner: 'fire',
            herb: 'nature',
            crate: 'light',
          }[o.id.split('_')[0]],
          26,
        );
        if (o.id.startsWith('keg')) {
          G.fx.ring(V(o.x, o.y + 0.2, o.z), '#ffb060', 5, 0.6);
          G.fx.burst(V(o.x, o.y + 1.4, o.z), 'fire', 40, { up: 1.8, s: 1.6 });
          A.play('quake');
          G.shake?.(0.7);
        }
        if (/^(banner|flag)/.test(o.id)) {
          G.fx.burst(V(o.x, o.y + 2.2, o.z), 'fire', 40, { up: 1.4 });
          A.play('fire', 0.7);
        }
        const amb = Object.keys(G.P.quests)
          .map(L.quest)
          .find(x => x.amb && x.goal.use?.[0] === o.id && !L.goalOf(x).ready)?.amb;
        L.progress('use', o.id);
        if (amb && Math.random() < 0.5) {
          G.ui.err('You hear steps behind you.');
          for (let i = 0; i < amb[1]; i++) {
            const a = m.ry + Math.PI + (Math.random() - 0.5),
              u = U.spawnMob(amb[0], m.pos.x + Math.sin(a) * 9, m.pos.z + Math.cos(a) * 9);
            u.once = 1;
            u.hate.set(m, 1);
          }
        }
      },
    };
  }
}
// ---- your body in the world ------------------------------------------------------------------------------------------------
const q = V(),
  nrm = V();
const gnd = (x, z) => TR.height(x, z);
function move(dt) {
  const u = G.me,
    T = u.T,
    K = keys,
    st = u.st;
  let f = 0,
    s = 0,
    turn = 0;
  const held = !u.dead && !C.has(u, 'stun'),
    busy = u.dash;
  if (held && !G.freeze) {
    if (K.KeyW || K.ArrowUp || (mouse.l && mouse.r)) {
      f = 1;
      if (K.KeyW || K.ArrowUp) u.run = 0;
    } else if (u.run) f = 1;
    if (K.KeyS || K.ArrowDown) {
      f = -1;
      u.run = 0;
    }
    if (K.KeyA || K.ArrowLeft) mouse.r ? s++ : turn++;
    if (K.KeyD || K.ArrowRight) mouse.r ? s-- : turn--;
    if (K.KeyQ) s++;
    if (K.KeyE) s--;
  }
  s = clamp(s, -1, 1);
  if (held && turn && !busy) {
    const a = turn * 3.05 * dt;
    u.ry += a;
    if (!mouse.l) view.yaw += a;
  }
  if (mouse.r && held && !busy && mouse.mv >= 4) u.ry = view.yaw;
  const swim = u.swim,
    wasAir = u.air;
  let sp = f < 0 ? 4.5 : 7;
  if (swim) sp = f < 0 ? 2.8 : 4.8;
  else if (u.mount) sp = f < 0 ? 5 : 9.1;
  sp *= (1 + T.speed + C.mod(u, 'speed')) * C.speedOf(u) * (u.stealth ? 0.85 : 1);
  const len = Math.hypot(f, s);
  let mx = 0,
    mz = 0;
  if (len) {
    const sn = Math.sin(u.ry),
      cs = Math.cos(u.ry);
    mx = ((sn * f + cs * s) / len) * sp;
    mz = ((cs * f - sn * s) / len) * sp;
  }
  u.moving = len > 0 && sp > 0.1;
  if (u.moving && u.sit) {
    u.sit = 0;
  }
  if (busy) {
    const D = u.dash,
      e = D.to;
    D.T += dt;
    const dx = e.pos.x - u.pos.x,
      dz = e.pos.z - u.pos.z,
      d = Math.hypot(dx, dz),
      stop = (e.radius || 0.5) + 1.4;
    u.ry = Math.atan2(dx, dz);
    if (!mouse.l) view.yaw += angDiff(view.yaw, u.ry) * Math.min(1, dt * 8);
    if (d <= stop + 0.1 || D.T > D.max || e.gone || C.has(u, 'stun')) {
      u.dash = null;
      u.air = 0;
      u.vy = 0;
      u.pos.y = Math.max(gnd(u.pos.x, u.pos.z), -1.15);
      u.fallY = u.pos.y;
      if (!e.gone && !e.dead && d < stop + 5) D.done();
    } else {
      const st0 = Math.min(d - stop, D.sp * dt);
      u.pos.x += (dx / d) * st0;
      u.pos.z += (dz / d) * st0;
      q.copy(u.pos);
      TR.collide(q, 0.4, u.pos.y);
      u.pos.x = q.x;
      u.pos.z = q.z;
      const k = clamp(1 - (d - stop) / D.d0);
      u.pos.y = Math.max(gnd(u.pos.x, u.pos.z), -1.15) + (D.leap ? Math.sin(k * Math.PI) * Math.min(6, D.d0 * 0.4) : 0);
      st.air = !!D.leap;
      st.speed = D.sp;
      G.fx.smoke.add(
        u.pos.x,
        gnd(u.pos.x, u.pos.z) + 0.2,
        u.pos.z,
        0,
        0.4,
        0,
        0.6,
        0.6,
        1.4,
        D.leap ? '#ff9a4a' : '#c8b8a0',
        0.4,
      );
    }
    st.strafe = 0;
    return;
  }
  const h0 = gnd(u.pos.x, u.pos.z);
  u.swim = h0 < -1.2 && u.pos.y < -0.7;
  if (u.swim && u.mount) dismount();
  if (u.jq > G.time && held && !u.air && !u.dead) {
    u.jq = 0;
    u.vy = u.swim ? 3 : 7.96;
    u.air = 1;
    u.pos.y += 0.02;
    u.fallY = u.pos.y;
    A.play(u.swim ? 'splash' : 'jump', 0.5);
    u.mv = [mx, mz];
  }
  if (!u.air) u.mv = [mx, mz];
  else if (u.moving && Math.hypot(...u.mv) < 1) {
    u.mv = [mx * 0.3, mz * 0.3];
  }
  if (u.glide && u.air) u.mv = [Math.sin(u.ry) * 11, Math.cos(u.ry) * 11];
  let vx = u.mv[0],
    vz = u.mv[1];
  if (u.push) {
    vx += u.push.x;
    vz += u.push.z;
    if ((u.push.t -= dt) <= 0) u.push = null;
  }
  const steps = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.3));
  for (let i = 0; i < steps; i++) {
    let dx = (vx * dt) / steps,
      dz = (vz * dt) / steps;
    const h = gnd(u.pos.x, u.pos.z),
      h1 = gnd(u.pos.x + dx, u.pos.z + dz),
      L0 = Math.hypot(dx, dz);
    if (L0 > 1e-5 && h1 > -1 && (u.air ? h1 > u.pos.y + 0.35 : h1 - h > L0 * 1.32)) {
      TR.normalAt(u.pos.x + dx, u.pos.z + dz, nrm);
      const nl = Math.hypot(nrm.x, nrm.z) || 1,
        ux = -nrm.x / nl,
        uz = -nrm.z / nl,
        up = dx * ux + dz * uz;
      if (up > 0) {
        dx -= ux * up;
        dz -= uz * up;
      }
      if (gnd(u.pos.x + dx, u.pos.z + dz) - h > L0 * 1.32) {
        dx = dz = 0;
      }
    }
    q.set(u.pos.x + dx, 0, u.pos.z + dz);
    TR.collide(q, 0.42, u.pos.y + 0.05);
    const R0 = Math.hypot(q.x, q.z);
    if (R0 > 690) {
      q.x *= 690 / R0;
      q.z *= 690 / R0;
    }
    u.pos.x = q.x;
    u.pos.z = q.z;
  }
  const g = Math.max(gnd(u.pos.x, u.pos.z), -1.15),
    sl = TR.slopeAt(u.pos.x, u.pos.z);
  if (u.air) {
    u.vy -= 19.3 * dt;
    if (u.glide && u.vy < -2.4) u.vy = -2.4;
    u.vy = Math.max(u.vy, -45);
    u.pos.y += u.vy * dt;
    u.fallY = Math.max(u.fallY, u.pos.y);
    if (u.pos.y <= g && u.vy <= 0) {
      const drop = u.glide ? 0 : u.fallY - g;
      u.pos.y = g;
      u.air = 0;
      u.vy = 0;
      u.glide = 0;
      if (g <= -1.1) A.play('splash');
      else A.play('land', 0.5);
      if (drop > 13 && g > -1) {
        const n = Math.round(u.maxHp * Math.min(1, (drop - 13) * 0.045));
        u.shield = 0;
        C.damage(null, u, n / (1 - u.T.dr * 0.4), { school: 'fall', dot: 1 });
      }
      u.fallY = g;
    }
  } else {
    if (u.pos.y - g > 0.55) {
      u.air = 1;
      u.vy = 0;
      u.fallY = u.pos.y;
    } else u.pos.y = g;
  }
  if (!u.air && !u.swim && sl > 1.75 && g > 0) {
    TR.normalAt(u.pos.x, u.pos.z, nrm);
    const nl = Math.hypot(nrm.x, nrm.z) || 1;
    q.set(u.pos.x + (nrm.x / nl) * 5 * dt, 0, u.pos.z + (nrm.z / nl) * 5 * dt);
    TR.collide(q, 0.42, u.pos.y);
    u.pos.x = q.x;
    u.pos.z = q.z;
  }
  // lava burns
  if (ZONES[G.zone].lava && gnd(u.pos.x, u.pos.z) < -0.25 && u.pos.y < 0.1 && !u.dead) {
    if ((u.burn = (u.burn || 0) + dt) > 0.5) {
      u.burn = 0;
      C.damage(null, u, u.maxHp * 0.06, { school: 'fire', dot: 1 });
      G.fx.burst(u.pos, 'fire', 10);
      A.play('fire', 0.5);
    }
  }
  Object.assign(st, {
    speed: u.moving && !u.air ? (f < 0 ? -1 : 1) * (f || s ? sp : 0) : 0,
    strafe: !f && s ? s * sp : 0,
    air: !!u.air,
    rise: u.vy > 0,
    swim: u.swim,
  });
  if (u.moving && !u.air && !swim) {
    u.stepT = (u.stepT || 0) - dt * sp;
    if (u.stepT <= 0) {
      u.stepT = u.mount ? 2.2 : 1.95;
      A.play(u.mount ? 'hoof' : g < 0.15 ? 'stepw' : 'step', 0.7);
      if (g < 0.1) G.fx.ring(V(u.pos.x, 0.02, u.pos.z), '#cfe8f0', 0.9, 0.5);
    }
  }
  if (wasAir && !u.air && G.zone >= 0)
    G.fx.smoke.add(u.pos.x, u.pos.y + 0.1, u.pos.z, 0, 0.3, 0, 0.5, 0.6, 1.6, '#b8a890', 0.3);
}
function pose(dt) {
  const u = G.me,
    m = u.model,
    st = u.st;
  st.dead = u.dead > 0;
  if (u.dead) u.dead += dt;
  st.combat = u.combat || u.auto;
  st.sit = !!u.sit;
  st.stun = C.has(u, 'stun') > 0;
  st.ride = !!u.mount;
  st.cast = !!(u.cast && !u.cast.ch && !u.cast.use && !u.cast.n.startsWith('Calling'));
  st.castT = u.cast ? 1 - u.cast.t / u.cast.d : 0;
  st.channel = !!(u.cast?.ch && u.cast.a?.beam);
  u.sheathT = Math.max(0, (u.sheathT || 0) - dt);
  m.setSheath(!!u.mount || !(u.sheathT > 0 || u.combat || u.auto || (st.cast && u.cast.a)));
  const root = m.root;
  root.position.copy(u.pos);
  let face = u.ry;
  u.vis = u.vis ?? u.ry;
  if (st.strafe && !u.air) face = u.ry + Math.sign(st.strafe) * 1.45;
  else if (st.speed > 0 && (keys.KeyQ || keys.KeyE || (mouse.r && (keys.KeyA || keys.KeyD))))
    face = u.ry + (keys.KeyQ || (mouse.r && keys.KeyA) ? 0.785 : -0.785) * (st.speed < 0 ? -1 : 1);
  u.vis += angDiff(u.vis, face) * Math.min(1, dt * 14);
  root.rotation.y = u.vis;
  st.twist = u.mount || u.swim ? 0 : angDiff(u.ry, u.vis);
  if (u.mount && G.mountM) {
    const M = MOUNTS[G.P.race],
      b = G.mountM,
      sp = Math.max(Math.abs(st.speed), Math.abs(st.strafe));
    b.root.position.copy(u.pos);
    b.root.rotation.y = u.vis;
    b.update(dt, { speed: st.speed < 0 ? st.speed : sp, air: u.air });
    b.detail(0, G.set.q > 0);
    st.rp = b.st.phase;
    const bob = Math.sin(b.st.phase * 2) * Math.min(0.06, sp * 0.008);
    root.position.y += M[3] * 1 - m.hipY * m.mesh.scale.y + 0.1 + bob;
  }
  if (u.fl > 0) {
    u.fl -= dt;
    m.flash(1, 0.3, 0.2, Math.max(0, u.fl / 0.16) * 0.4);
  }
  const fp = view.dist < 1;
  m.fade(u.stealth ? 0.42 : 1);
  root.visible = !fp;
  if (G.mountM) G.mountM.root.visible = !fp;
  m.detail(view.dist, G.set.q > 0);
  m.update(dt, st);
  if (u.stealth && Math.random() < dt * 12)
    G.fx.smoke.add(u.pos.x, u.pos.y + 0.3, u.pos.z, 0, 0.4, 0, 1, 0.6, 1.5, '#4a3a6a', 0.3);
}
function camera(dt) {
  const u = G.me,
    m = u.model;
  if (!mouse.l && !mouse.r && u.moving) view.yaw += angDiff(view.yaw, u.ry) * (1 - Math.exp(-dt * 3.2));
  view.y = u.air ? damp(view.y, u.pos.y, 16, dt) : damp(view.y, u.pos.y, 14, dt);
  if (Math.abs(view.y - u.pos.y) > 6) view.y = u.pos.y;
  const hh = u.mount ? MOUNTS[G.P.race][3] + m.height * 0.48 : m.height * (u.sit ? 0.5 : u.swim ? 0.78 : 0.93);
  u.hh = damp(u.hh ?? hh, hh, 8, dt);
  const tx = u.pos.x,
    ty = view.y + u.hh,
    tz = u.pos.z;
  const cp = Math.cos(view.pitch),
    dx = -Math.sin(view.yaw) * cp,
    dy = Math.sin(view.pitch),
    dz = -Math.cos(view.yaw) * cp;
  let D = view.want;
  if (D > 0) {
    const t = TR.lineBlocked(tx, tz, tx + dx * D, tz + dz * D, ty, ty + dy * D);
    if (t) D = Math.max(0.6, D * t - 0.3);
    let i = 0;
    while (i++ < 12 && D > 1 && gnd(tx + dx * D, tz + dz * D) + 0.35 > ty + dy * D) D *= 0.88;
    for (const l of PR.LAMPS)
      if (Math.abs(l[0] - tx) < 16 && Math.abs(l[2] - tz) < 16)
        for (
          let k = 0;
          k < 9 && D > 1 && Math.hypot(tx + dx * D - l[0], ty + dy * D - l[1], tz + dz * D - l[2]) < 1;
          k++
        )
          D -= 0.3;
  }
  view.dist = D < view.dist ? damp(view.dist, D, 30, dt) : damp(view.dist, D, 7, dt);
  const d = view.dist;
  cam.position.set(tx + dx * d, ty + dy * d, tz + dz * d);
  cam.position.y = Math.max(cam.position.y, gnd(cam.position.x, cam.position.z) + 0.3, u.swim ? 0.25 : -9);
  if (shakeK > 0.01) {
    shakeK *= Math.exp(-dt * 7);
    cam.position.x += (Math.random() - 0.5) * shakeK * 0.35;
    cam.position.y += (Math.random() - 0.5) * shakeK * 0.35;
  }
  const p0 = cam.position;
  cam.lookAt(p0.x - dx, p0.y - dy, p0.z - dz);
  cam.updateMatrixWorld();
}
// ---- lamps, fires, distance fading ---------------------------------------------------------------------------------------------
let lampT = 0,
  lampL = [];
function lampsAt(p, dt) {
  if ((lampT -= dt) < 0) {
    lampT = 0.4;
    lampL = PR.lights
      .map(l => [dist2(l.x, l.z, p.x, p.z), l])
      .filter(l => l[0] < 60)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 4);
    bulbs.forEach((b, i) => {
      const l = lampL[i];
      if (!l) {
        b.userData.w = 0;
        return;
      }
      b.userData.w = 1;
      if (b.userData.l !== l[1]) {
        b.userData.l = l[1];
        b.position.set(l[1].x, l[1].y, l[1].z);
        b.color.set(l[1].c);
        b.distance = l[1].r * 1.5;
        b.intensity = 0;
      }
    });
  }
  const n = Math.max(0.12, sky.night) * (G.zone === 2 || G.zone === 4 ? 1.35 : 1);
  for (const b of bulbs) b.intensity = damp(b.intensity, (b.userData.w || 0) * n * 26, 5, dt);
  for (const [x, y, z, k] of PR.fires)
    if (dist2(x, z, p.x, p.z) < 60) {
      if (Math.random() < dt * 34)
        G.fx.glow.add(
          x + (Math.random() - 0.5) * 0.5,
          y,
          z + (Math.random() - 0.5) * 0.5,
          0,
          1.3 + Math.random(),
          0,
          0.8,
          0.8 * k,
          0.1,
          Math.random() < 0.4 ? '#ffe08a' : '#ff7a2a',
          0.8,
        );
      if (Math.random() < dt * 5) G.fx.smoke.add(x, y + 1.1, z, 0.2, 1.2, 0, 2.6, 0.7, 2.2, '#6a6460', 0.22);
    }
}
function fades(p) {
  for (const m of PR.fades) {
    const c =
      m.userData.c ||
      (m.userData.c = (() => {
        m.computeBoundingSphere();
        const s = m.boundingSphere.clone().applyMatrix4(m.matrixWorld);
        return s;
      })());
    m.visible =
      Math.hypot(c.center.x - p.x, c.center.z - p.z) - c.radius < (m.userData.far || 300) * [0.6, 0.8, 1, 1.2][G.set.q];
  }
}
// ---- the Burned Field, giants, discoveries, stirred beasts ------------------------------------------------------------------------
function world(dt) {
  const m = G.me,
    c = G.P,
    p = m.pos;
  G.zone = TR.zoneAt(p.x, p.z);
  const z = ZONES[G.zone];
  let town = null;
  for (const k in TR.TOWN) if (dist2(p.x, p.z, ...TR.TOWN[k]) < 40) town = k;
  const camp = dist2(p.x, p.z, ...TR.FIELD.camp) < 24;
  G.town = town;
  G.safe = !!(town || camp) && !G.duel;
  m.pvp = (G.zone === 0 && !camp) || !!m.flag;
  if (G.zn !== G.zone) {
    G.zn = G.zone;
    G.ui.zone(z);
    if (G.zone === 0 && !c.seen.field) {
      c.seen.field = 1;
      G.ui.say(
        'This is a lawless zone. Rivals will attack on sight. Rivals are controlled by the game; other players may join them.',
        'bad',
      );
    }
  }
  for (const o of G.objs) {
    const d = dist2(o.x, o.z, p.x, p.z);
    if (o.kind === 'way' && d < 16 && !c.ways[o.id]) {
      c.ways[o.id] = 1;
      G.ui.banner('Waystone found', o.n);
      A.play('quest');
      L.xp(questXp(Math.max(c.lv, 2)) * 0.25);
      L.save();
    }
    if (o.kind === 'land' && d < o.r && !c.seen[o.id]) {
      c.seen[o.id] = 1;
      G.ui.banner(o.n, 'Discovered');
      A.play('quest');
      L.xp(questXp(ZONES[ZI[o.id]].lv[0] + 1) * 0.4);
    }
    if (o.kind === 'hold' && d < o.r && !c.seen['h_' + o.id]) {
      c.seen['h_' + o.id] = 1;
      G.ui.banner(o.n, HOLDS[o.id].sub);
      A.play('quest');
      L.xp(questXp(HOLDS[o.id].lv) * 0.35);
      L.save();
    }
    if (o.kind === 'box') {
      o.off = L.boxLeft(o.hold) ? 1e12 : 0;
      o.m.visible = !o.off && d < 150;
      o.dm.visible = !!o.off && d < 150;
      if (!o.off && d < 40 && Math.random() < 0.5)
        G.fx.spark.add(
          o.x + (Math.random() - 0.5) * 1.4,
          o.y + 0.7 + Math.random() * 0.6,
          o.z + (Math.random() - 0.5) * 1.1,
          0,
          0.6,
          0,
          1,
          0.5,
          0.05,
          '#ffd75a',
          1,
        );
    }
    if (o.kind === 'obj') {
      if (o.off && o.off < G.time) {
        o.off = 0;
        o.m.visible = true;
        if (o.dm) o.dm.visible = false;
      }
      if (o.m.userData.far) o.m.visible = !o.off && d < o.m.userData.far;
      if (!o.off && d < 60 && wants(o) && Math.random() < 0.5)
        G.fx.spark.add(
          o.x + (Math.random() - 0.5) * 1.6,
          o.y + 0.5 + Math.random() * 1.4,
          o.z + (Math.random() - 0.5) * 1.6,
          0,
          0.7,
          0,
          1,
          0.5,
          0.05,
          '#ffe89a',
          1,
        );
    }
  }
  for (const id in c.quests) {
    const x = L.quest(id),
      g = x.goal.go;
    if (!g || c.quests[id].n) continue;
    const w = TR.toWorld(x.z, g.slice(1)),
      d = dist2(w[0], w[1], p.x, p.z);
    if (d < 12 && !m.dead) {
      L.progress('go', id);
      A.play('quest');
      G.ui.banner(g[0][0].toUpperCase() + g[0].slice(1), 'Scouted');
    } else if (d < 90)
      for (let i = 0; i < 3; i++)
        G.fx.glow.add(
          w[0] + (Math.random() - 0.5) * 2,
          TR.height(...w) + Math.random() * 2,
          w[1] + (Math.random() - 0.5) * 2,
          0,
          3 + Math.random() * 2,
          0,
          1.6,
          0.7,
          0.1,
          '#ffe08a',
          0.6,
        );
  }
  // rivals roam the field while you are there
  const rv = G.units.filter(u => u.kind === 'rival' && !u.duel);
  if (G.zone === 0 && !G.duel) {
    if (rv.filter(r => !r.dead).length < 5 && (G.spawnT = (G.spawnT ?? 2) - 0.25) < 0) {
      G.spawnT = 9;
      for (let i = 0; i < 20; i++) {
        const b = TR.FIELD.beacons[Math.floor(Math.random() * 3)],
          a = Math.random() * TAU,
          x = b[1] + Math.cos(a) * 26,
          y = b[2] + Math.sin(a) * 26;
        if (dist2(x, y, p.x, p.z) < 48 || dist2(x, y, ...TR.FIELD.camp) < 50 || TR.height(x, y) < 0.4) continue;
        const r = U.spawnRival(x, y, clamp(c.lv + Math.floor(Math.random() * 3) - 1, 5, 20));
        r.hate.clear();
        break;
      }
    }
  } else for (const r of rv) if (r.dist > 90) U.removeUnit(r);
  if (G.zone === 0)
    for (const b of G.beacons) {
      const d = dist2(b.x, b.z, p.x, p.z),
        mine = d < 7.5 && !m.dead && !m.stealth,
        foe = rv.some(r => !r.dead && dist2(r.pos.x, r.pos.z, b.x, b.z) < 7.5);
      if (mine && !foe && b.own !== 1) {
        b.cap += 0.25;
        G.ui.capture(b, b.cap / 7);
        if (b.cap >= 7) {
          b.own = 1;
          b.cap = 0;
          b.t = G.time;
          A.play('horn');
          G.ui.banner(b.n, 'The beacon burns for you');
          L.progress('beacon');
          L.renown(20);
          L.xp(questXp(c.lv) * 0.12);
        }
      } else if (mine && b.own === 1) G.ui.capture(null);
      else if (!mine) {
        b.cap = Math.max(0, b.cap - 0.12);
        if (foe && b.own !== 2 && (b.foe = (b.foe || 0) + 0.25) > 12) {
          b.foe = 0;
          if (b.own === 1) G.ui.say('Rivals have taken the ' + b.n + '.', 'bad');
          b.own = 2;
        }
        if (b.own === 1 && G.time - b.t > 80) {
          b.own = 0;
          G.ui.say(`The ${b.n} has burned low. It can be lit again.`, 'sys');
        }
      }
      if (b.own === 1 && G.time - (b.pay || b.t) > 30) {
        b.pay = G.time;
        L.renown(5);
      }
      if (b.own && d < 90)
        for (let i = 0; i < 4; i++)
          G.fx.glow.add(
            b.x + (Math.random() - 0.5),
            b.y + 5 + Math.random() * 0.6,
            b.z + (Math.random() - 0.5),
            0,
            2.4 + Math.random() * 2,
            0,
            0.9,
            2,
            0.2,
            b.own === 1 ? '#ffd060' : '#ff4a3a',
            0.8,
          );
    }
  if (G.zone === 0) {
    const nb = G.beacons.find(b => dist2(b.x, b.z, p.x, p.z) < 7.5 && b.own !== 1);
    if (!nb) G.ui.capture(null);
  }
  // now and then a sleeping giant warms an animal
  if (G.zone > 0 && !town && !m.combat && !m.dead && (G.stirT = (G.stirT ?? 150) - 0.25) < 0) {
    G.stirT = 260 + Math.random() * 200;
    const pool = Object.keys(MOBS).filter(
      k =>
        MOBS[k].z === z.id &&
        !MOBS[k].boss &&
        MOBS[k].m !== 'man' &&
        !MOBS[k].tough &&
        !MOBS[k].passive &&
        Math.abs(MOBS[k].lv[1] - c.lv) < 4,
    );
    if (pool.length)
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * TAU,
          x = p.x + Math.cos(a) * 46,
          y = p.z + Math.sin(a) * 46;
        if (TR.height(x, y) < 0.6 || TR.slopeAt(x, y) > 0.7 || TR.zoneAt(x, y) !== G.zone) continue;
        const k = pool[Math.floor(Math.random() * pool.length)],
          b = MOBS[k],
          u = U.spawnMob(k, x, y);
        u.m = { ...b, o: { ...b.o, s: (b.o.s || 1) * 1.55, eye: '#ff7a2a', eg: 1 }, tough: 2.6 };
        u.n = 'Stirred ' + b.n;
        u.title = 'Warmed by a giant';
        u.stir = 1;
        u.lv = Math.min(20, b.lv[1] + 1);
        u.maxHp = u.hp = Math.round((44 + 30 * u.lv) * 3.4);
        u.hit = (5.5 + 1.75 * u.lv) * 1.35;
        u.passive = 0;
        u.neutral = 1;
        u.once = 1;
        G.ui.say(`The ground hums. A ${u.n} is close by.`, 'level');
        G.ui.ping(u);
        break;
      }
  }
  if (m.sit && !m.eat && Math.random() < 0.02) m.sitN = 1;
  if (m.dead) return;
  if (G.talkTo && dist2(G.talkTo.x, G.talkTo.z, p.x, p.z) > 10) G.ui.closeTalk();
}
// ---- the loop ------------------------------------------------------------------------------------------------------------------------
let wT = 0,
  fpsA = 60,
  lowT = 0;
export function step(dt) {
  G.time += dt;
  const u = G.me;
  C.runJobs(dt);
  if (!G.me) return;
  move(dt);
  if (!u.dead) C.tickMe(dt);
  if (!G.me) return;
  U.bodies(dt);
  U.update(dt);
  if ((wT -= dt) < 0) {
    wT = 0.25;
    world(0.25);
  }
  if (
    G.target &&
    (G.target.gone || G.target.hidden || (G.target.dist ?? 0) > 110 || (G.target.dead && G.target.dead > 20))
  )
    target(null);
  pose(dt);
  camera(dt);
}
G.draw = () => {
  R.render(S, cam);
  if (G.set.q > 1) G.bloom.draw(0.62 + sky.night * 0.3);
};
function loop(now) {
  const raw = (now - last) / 1000;
  last = now;
  let dt = Math.min(raw, 0.1);
  if (!(dt > 0)) return;
  fpsA += (1 / Math.max(raw, 0.001) - fpsA) * 0.05;
  G.fps = fpsA;
  if (document.hidden) return;
  if (G.mode === 'select') {
    frameSelect(dt);
    G.ui.frame(dt);
    A.music(dt, G.zone, sky.night, 0);
    G.draw();
    return;
  }
  if (G.mode !== 'play') return;
  shared.uTime.value += dt;
  let k = dt;
  while (k > 1e-4 && G.mode === 'play') {
    const s = Math.min(k, 0.04);
    step(s);
    k -= s;
  }
  if (G.mode !== 'play') return;
  const p = G.me.pos;
  sky.update(dt, G.zone, p, water, cam);
  grass.update(p);
  lampsAt(p, dt);
  fades(cam.position);
  G.fx.ambient(G.zone, p, dt, sky.night);
  G.fx.update(dt, cam, R.domElement.height);
  N.tick(dt);
  G.P.played += dt;
  if ((saveT += dt) > 20) {
    saveT = 0;
    L.save();
  }
  A.music(dt, G.zone, sky.night, G.me.combat);
  G.ui.frame(dt);
  G.draw();
  if (G.set.auto !== 0 && G.time > 12) {
    lowT = fpsA < 26 ? lowT + dt : 0;
    if (lowT > 7 && G.set.q > 0) {
      lowT = 0;
      G.set.q--;
      quality();
      G.ui.say('Graphics lowered one step to keep the game smooth. Change it under Esc, Settings.', 'sys');
    }
  }
}
G.tick = (n, dt = 0.033) => {
  for (let i = 0; i < n && G.mode === 'play'; i++) {
    step(dt);
    G.fx.update(dt, cam, 800);
  }
};
G.mods = { U, C, L, TR, PR, SP, N, A, tele, pick };
G.loop = loop;
window.BF = G;
