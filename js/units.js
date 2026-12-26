// Everyone in the world who is not the player: spawning, wandering, hunting, fleeing and coming home.
import * as THREE from 'three';
import { G, mobHp, mobHit, hitBase, stats, newChar } from './core.js';
import { MOBS, NPCS, ZI, RIVAL_NAMES, CLASSES, RACES, PLACES, QUESTS } from './data.js';
import { HOLD_MOVES } from './holds.js';
import {
  toWorld,
  TOWN,
  FIELD,
  ARENA,
  HOLD,
  height,
  collide,
  roadDist,
  zoneAt,
  slopeAt,
  lineBlocked,
} from './terrain.js';
import { SPOTS } from './props.js';
import { makeModel } from './creatures.js';
import { Char } from './models.js';
import { makeItem } from './items.js';
import { RNG, TAU, angDiff, damp, clamp, dist2, hashStr } from './util.js';
import * as C from './combat.js';
import * as A from './audio.js';

const V = () => new THREE.Vector3();
let uid = 1;
const VOICE = {
  wolf: 'dog',
  fox: 'dog',
  jackal: 'dog',
  hyena: 'dog',
  lynx: 'cat',
  lion: 'cat',
  leopard: 'cat',
  bear: 'bear',
  badger: 'bear',
  boar: 'pig',
  warthog: 'pig',
  buffalo: 'huge',
  rhino: 'huge',
  elephant: 'huge',
  mammoth: 'huge',
  deer: 'deer',
  elk: 'deer',
  gazelle: 'deer',
  zebra: 'deer',
  goat: 'deer',
  ostrich: 'bird',
  heron: 'bird',
  owl: 'bird',
  vulture: 'bird',
  croc: 'hiss',
  komodo: 'hiss',
  serpent: 'hiss',
  spider: 'hiss',
  scorpion: 'hiss',
  crab: 'hiss',
  turtle: 'hiss',
  bat: 'hiss',
};
export const snd = (u, hurt) => {
  const d = G.me ? dist2(u.pos.x, u.pos.z, G.me.pos.x, G.me.pos.z) : 0,
    v = clamp(1 - d / 42) * 0.7;
  if (u.m?.o?.race === 'imp') A.voice('gob', u.m.o.scale || 1, v * 0.7, hurt);
  else if (u.m?.m && u.m.m !== 'man') A.voice(VOICE[u.m.m], u.m.o.s || 1, v, hurt);
};
export function unit(o) {
  const u = {
    id: 'u' + uid++,
    pos: V(),
    vel: V(),
    ry: 0,
    buffs: [],
    hp: 1,
    maxHp: 1,
    lv: 1,
    dead: 0,
    swing: 0,
    st: { speed: 0 },
    hate: new Map(),
    ...o,
  };
  G.units.push(u);
  return u;
}
export function removeUnit(u) {
  u.gone = 1;
  if (u.model) {
    u.model.dispose();
    u.model = null;
  }
  const i = G.units.indexOf(u);
  if (i >= 0) G.units.splice(i, 1);
  if (G.target === u) G.target = null;
}

// Ground that lower-level quests send people to, with the lowest level sent there: [x, z, radius, level]
const tooTough = (m, lv) => !m.passive && !m.boss && m.lv[0] > lv && (m.lv[0] + m.lv[1]) / 2 >= lv + 1.5;
function questGround() {
  const low = {},
    out = { field: [] };
  for (const q of QUESTS) {
    const k = (q.goal.kill || q.goal.drop || q.goal.use)?.[0];
    if (k) low[k] = Math.min(low[k] ?? 99, q.lv);
  }
  for (const z in PLACES) {
    out[z] = [];
    for (const k in PLACES[z].objs)
      if (low[k]) for (const p of PLACES[z].objs[k]) out[z].push([...toWorld(z, p), 22, low[k]]);
  }
  for (const k in MOBS) {
    const m = MOBS[k];
    if (low[k] && !m.boss && !m.named && !m.posts && PLACES[m.z])
      for (const a of m.at) out[m.z].push([...toWorld(m.z, a), a[2] + 5, low[k]]);
  }
  return out;
}
// Would somebody of this level, standing here, be noticed by something well above them?
export const dangerAt = (x, z, lv, reach = 22) =>
  G.units.some(u => u.kind === 'mob' && tooTough(u.m, lv) && dist2(u.home.x, u.home.z, x, z) < reach);
export function populate() {
  const ground = questGround();
  const r = RNG(1717);
  const dens = Object.values(MOBS)
    .filter(m => m.named)
    .map(m => toWorld(m.z, m.at[0])); // named beasts keep the ground about them clear
  for (const k in MOBS) {
    const m = MOBS[k];
    const Y = m.z === 'field' ? [FIELD.camp[0], FIELD.camp[1] - 8] : toWorld(m.z, PLACES[m.z].yard);
    for (const camp of m.at) {
      const [out, along, R, n] = camp,
        c = toWorld(m.z, [out, along]);
      if (m.posts && camp === m.at[0]) {
        for (const [t, d] of m.posts) {
          const p = HOLD[m.z].at(t, d),
            v = V().set(p[0], 0, p[1]);
          for (let i = 0; i < 6 && collide(v, 0.8); i++);
          const u = spawnMob(k, v.x, v.z, r);
          u.wander = m.cap ? 0 : 5;
          u.post = 1;
          u.ry = Math.atan2(v.x - HOLD[m.z].x, v.z - HOLD[m.z].z);
        }
        continue;
      }
      for (let i = 0; i < n; i++) {
        let x = c[0],
          z = c[1];
        for (let t = 0; t < 160; t++) {
          const a = r() * TAU,
            d = Math.sqrt(r()) * R * (1 + clamp((t - 30) / 90)); // look further out when the ground is taken
          x = c[0] + Math.cos(a) * d;
          z = c[1] + Math.sin(a) * d;
          const y = height(x, z),
            T = TOWN[m.z];
          const wet = ['croc', 'turtle', 'crab', 'frog', 'heron'].includes(m.m);
          if (
            y < (wet ? -0.9 : 0.5) ||
            y > 60 ||
            (!m.boss && slopeAt(x, z) > 0.9 && t < 30) ||
            (T && dist2(x, z, T[0], T[1]) < 52) ||
            (HOLD[m.z] && dist2(x, z, HOLD[m.z].x, HOLD[m.z].z) < HOLD[m.z].R + (m.passive ? 6 : 15)) ||
            dist2(x, z, Y[0], Y[1]) < 38 ||
            (!m.named && !m.passive && !m.boss && dens.some(d => dist2(x, z, d[0], d[1]) < 24)) ||
            (!m.boss && collide({ x, y, z }, m.tough ? 2 : 1)) ||
            (m.z !== 'field' && zoneAt(x, z) !== ZI[m.z]) ||
            (!m.boss && roadDist(x, z) < 5 && t < 30) ||
            (t < 130 && !m.named && ground[m.z].some(g => tooTough(m, g[3]) && dist2(x, z, g[0], g[1]) < g[2]))
          )
            continue;
          break;
        }
        if (m.boss) {
          x = c[0];
          z = c[1];
        }
        spawnMob(k, x, z, r);
      }
    }
  }
  for (const [id, n, title, z, at, race, mat, t, role, bark] of NPCS) {
    const T = z === 'field' ? FIELD.camp : TOWN[z],
      S = SPOTS[z];
    let p, ry, home;
    const rr = RNG(hashStr(id));
    if (Array.isArray(at)) {
      p = [T[0] + at[0], T[1] + at[1]];
      ry = Math.atan2(T[0] - p[0], T[1] - p[1]);
    } else if (/^stall/.test(at)) {
      const s = S.stalls[+at[5]] || [T[0] + 9, T[1] - 9 + +at[5] * 5, 0];
      ry = s[2] || 0;
      p = [s[0] - Math.sin(ry) * 1.7, s[1] - Math.cos(ry) * 1.7];
    } else if (at === 'inn') {
      p = [S.inn[0], S.inn[1]];
      ry = S.inn[2];
    } else if (at === 'trainer') {
      p = [T[0] - 6, T[1] - 7];
      ry = Math.atan2(T[0] - p[0], T[1] - p[1]);
    } else if (at === 'arena') {
      p = [ARENA[0], ARENA[1]];
      const a = Math.atan2(TOWN.amber[1] - ARENA[1], TOWN.amber[0] - ARENA[0]);
      p[0] += Math.cos(a) * 25;
      p[1] += Math.sin(a) * 25;
      ry = Math.atan2(TOWN.amber[0] - p[0], TOWN.amber[1] - p[1]);
    } else {
      const a = rr() * TAU,
        d = at === 'guard' ? 34 : rr.range(8, 17);
      p = [T[0] + Math.cos(a) * d, T[1] + Math.sin(a) * d];
      ry = rr() * TAU;
      home = 1;
    }
    const v = V().set(p[0], 0, p[1]);
    collide(v, 0.6);
    const g = hashStr(id),
      cls = {
        plate: g % 2 ? 'warbrand' : 'dawnwarden',
        mail: 'wildstalker',
        leather: g % 2 ? 'duskblade' : 'spiritcaller',
        cloth: 'emberweaver',
      }[mat];
    const gear = {};
    for (const s of [
      'chest',
      'legs',
      'feet',
      ...(t > 2 ? ['hands', 'waist', 'shoulder'] : []),
      ...(/guard/.test(role) ? ['head', 'hands', 'waist', 'shoulder'] : []),
      ...(t > 5 || g % 4 === 0 ? ['back'] : []),
    ])
      gear[s] = { mat, t: Math.min(9, t) };
    const u = unit({
      kind: 'npc',
      npc: id,
      n,
      title,
      role,
      bark,
      zone: z,
      look: {
        race,
        body: g % 2,
        skin: (g >>> 3) % 6,
        hair: (g >>> 6) % 5,
        hairCol: (g >>> 9) % 8,
        eye: (g >>> 12) % 6,
        feat: (g >>> 15) % 4,
        gear,
        height: id === 'tib' ? 0.66 : 1,
      },
      wep: /guard/.test(role) || id === 'garrow' ? { w: CLASSES[cls].wep, t: Math.min(9, t) } : null,
      lv: /guard/.test(role) ? 25 : Math.min(20, 5 + t * 2),
      ry,
      ry0: ry,
      wander: home && at !== 'guard' ? 9 : at === 'guard' ? 26 : 0,
      friend: 1,
      height: 2,
    });
    u.pos.set(v.x, height(v.x, v.z), v.z);
    u.home = u.pos.clone();
    u.maxHp = u.hp = 5000;
    u.wt = 3 + rr() * 9;
  }
}
export function spawnMob(k, x, z, r = Math.random) {
  const m = MOBS[k],
    lv = m.lv[0] + Math.floor(r() ** 1.5 * (m.lv[1] - m.lv[0] + 1)); // the lower levels are the common ones
  const u = unit({
    kind: 'mob',
    mob: k,
    m,
    n: m.n,
    lv,
    ry: r() * TAU,
    wander: m.boss ? 0 : m.passive ? 13 : 9,
    passive: m.passive,
    neutral: m.neutral,
    boss: m.boss,
    title: m.title ? m.title : m.boss ? 'Legendary beast' : m.named ? 'Named beast' : '',
    aggro: m.boss ? 17 : m.cap ? 9 : m.posts ? 9.5 : 11,
  });
  u.maxHp = u.hp = Math.round(
    mobHp(lv) * (m.boss ? (m.boss > 1 ? 8.5 : 6) : m.tough ? m.tough * 1.5 : m.passive ? 0.7 : 1),
  );
  u.hit =
    (m.boss ? hitBase : mobHit)(lv) *
    (m.boss
      ? m.boss > 1
        ? 1.45
        : 1.25
      : m.tough || m.named
        ? (1 + ((m.tough || 1) - 1) * 0.5) * Math.sqrt(hitBase(lv) / mobHit(lv))
        : 1);
  u.runs = m.boss ? 5.7 : m.m === 'man' ? 6.6 : ['turtle', 'crab', 'frog'].includes(m.m) ? 4.6 : m.passive ? 8.2 : 7.6;
  u.reach = 2.2 + (m.o.s || 1) * 0.5 + (m.boss ? 2 : 0) + (['elephant', 'mammoth', 'rhino'].includes(m.m) ? 1.6 : 0);
  u.pos.set(x, height(x, z), z);
  u.home = u.pos.clone();
  u.wt = r() * 8;
  u.v = Math.floor(r() * 12);
  u.flyH = m.fly ? 1.6 + r() * 1.4 : 0;
  u.st.fly = !!m.fly;
  return u;
}
// Give a body to units close enough to see, and take it back when they are far away
let budget = 0;
export function bodies(dt) {
  budget = 1;
  const p = G.me.pos,
    hq = G.set.q > 0;
  let furs = 0;
  const vis = [80, 105, 125, 140][G.set.q];
  const near = [];
  for (const u of G.units)
    if (u !== G.me) {
      u.dist = dist2(u.pos.x, u.pos.z, p.x, p.z);
      if (!u.hidden && (u.dist < vis + 40 || u.model)) near.push([u.dist, u]);
    }
  near.sort((a, b) => a[0] - b[0]);
  for (const [d, u] of near) {
    if (d < vis && !u.model && budget > 0) {
      build(u);
      budget--;
    } else if (d > vis + 18 && u.model) {
      u.model.dispose();
      u.model = null;
    }
    if (u.model) {
      const on = d < vis + 10;
      u.model.root.visible = on;
      if (on) {
        const f = hq && furs < [0, 5, 9, 14][G.set.q];
        if (f && d < 24) furs++;
        u.model.detail?.(d, f);
        const sh = d < 48;
        if (u.model.mesh.castShadow !== sh) u.model.mesh.castShadow = sh;
      }
    }
  }
}
export function build(u) {
  if (u.kind === 'mob' || u.kind === 'pet') {
    u.model = makeModel(u.m.m, u.m.m === 'man' ? { ...u.m.o, v: u.v, ...(u.m.boss ? { v: 2 } : {}) } : u.m.o);
    u.height = u.model.height || 1.8;
    u.radius = u.model.radius || 0.5;
    if (u.m.m === 'man') u.model.setSheath(false);
  } else {
    u.model = new Char(u.look);
    if (u.wep) u.model.setWeapons(u.wep, u.off);
    u.height = u.model.height;
    u.radius = 0.45;
    if (u.kind === 'npc') u.model.setSheath(true);
  }
  u.model.root.position.copy(u.pos);
  u.model.root.rotation.y = u.ry;
  if (u.kind === 'pet' && u.ghost) {
    u.model.flash(0.35, 0.9, 0.85, 0.45);
  }
  if (u.dead) u.model.dead = 1;
  G.scene.add(u.model.root);
  u.model.fade(0);
  u.fadeIn = 0;
}
export const hostile = u =>
  u && !u.dead && !u.gone && (u.kind === 'mob' || u.kind === 'rival' || (u.kind === 'peer' && u.pvp));
export const attackable = u => hostile(u) && !u.evade;
// ---- movement for computer-controlled units -------------------------------------------------------
const tmp = V();
const climbs = (u, a, L = 1.6) => {
  const x = u.pos.x,
    z = u.pos.z,
    h = height(x, z),
    h1 = height(x + Math.sin(a) * L, z + Math.cos(a) * L),
    h2 = height(x + Math.sin(a) * L * 2, z + Math.cos(a) * L * 2);
  return h1 - h < L * 1.1 && h2 - h1 < L * 1.1 && h1 > -0.9 && h2 > -0.9;
}; // ground a person could follow on
function step(u, tx, tz, sp, dt, stop = 0.3) {
  const dx = tx - u.pos.x,
    dz = tz - u.pos.z,
    d = Math.hypot(dx, dz);
  if (d < stop) {
    u.st.speed = 0;
    return true;
  }
  const want = Math.atan2(dx, dz) + (u.steer || 0);
  u.ry += angDiff(u.ry, want) * Math.min(1, dt * 9);
  sp *= C.speedOf(u);
  if (sp <= 0.01) {
    u.st.speed = 0;
    return false;
  }
  const f = Math.max(0.25, Math.cos(angDiff(u.ry, want)));
  const L = Math.min(d, sp * f * dt);
  tmp.set(u.pos.x + Math.sin(u.ry) * L, 0, u.pos.z + Math.cos(u.ry) * L);

  const hit = u.flyH ? false : collide(tmp, Math.min(0.9, u.radius || 0.5), u.pos.y + (u.leap || 0));
  if (hit) {
    const mv = Math.hypot(tmp.x - u.pos.x, tmp.z - u.pos.z);
    if (mv < L * 0.5) {
      u.stuck = (u.stuck || 0) + dt;
      if (!u.steer) u.steer = (Math.random() < 0.5 ? -1 : 1) * 1.1;
    }
  } else {
    u.stuck = 0;
  }
  if (!hit && u.steer) {
    u.steer *= Math.exp(-dt * 1.5);
    if (Math.abs(u.steer) < 0.1) u.steer = 0;
  }
  const h = height(tmp.x, tmp.z);
  if (h < -1.6 && !u.flyH && u.kind !== 'peer' && u.kind !== 'pet' && !u.hate.size && !u.evade) {
    u.st.speed = 0;
    return true;
  }
  u.pos.x = tmp.x;
  u.pos.z = tmp.z;
  u.st.speed = sp * f;
  return false;
}
// ---- finding a way: straight when nothing stands between, round the obstacle when something does ----
const nv = V(),
  wetOk = u => ['croc', 'turtle', 'frog', 'heron', 'crab'].includes(u.m?.m);
let navT = 0;
const open = (x, z, r, lo, up = 0) => {
  const h = height(x, z);
  nv.set(x, 0, z);
  return h > lo && !collide(nv, r, h + up);
}; // up: how high it can jump
export function clearWay(ax, az, bx, bz, r = 0.5, lo = 0.1, up = 0) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.45);
  for (let k = 1; k <= n; k++) if (!open(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, r, lo, up)) return false;
  return true;
}
export function route(ax, az, bx, bz, r = 0.5, lo = 0.1, up = 0) {
  // A* over metre squares, then pulled tight. ends as near as it can get
  const M = 40,
    x0 = Math.floor(Math.min(ax, bx)) - M,
    z0 = Math.floor(Math.min(az, bz)) - M,
    W = Math.ceil(Math.max(ax, bx)) + M - x0,
    Hh = Math.ceil(Math.max(az, bz)) + M - z0;
  if (W * Hh > 36000) return null;
  const g = new Float32Array(W * Hh).fill(1e9),
    from = new Int32Array(W * Hh).fill(-1),
    st = new Uint8Array(W * Hh),
    heap = [];
  const X = k => x0 + (k % W),
    Z = k => z0 + ((k / W) | 0),
    est = k => Math.hypot(X(k) - bx, Z(k) - bz),
    push = (k, f) => {
      let i = heap.push([f, k]) - 1;
      while (i) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    },
    pop = () => {
      const t = heap[0],
        e = heap.pop();
      if (heap.length) {
        heap[0] = e;
        for (let i = 0; ;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (heap[c + 1]?.[0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return t[1];
    };
  const s = (Math.round(az) - z0) * W + Math.round(ax) - x0;
  g[s] = 0;
  push(s, est(s));
  let best = s,
    bd = est(s),
    n = 0;
  if (!open(X(s), Z(s), r, lo, up))
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const q = s + j * W + i,
          sx = X(q),
          sz = Z(q);
        if (q !== s && open(sx, sz, r, lo, up) && clearWay(ax, az, sx, sz, r * 0.8, lo, up)) {
          g[q] = Math.hypot(sx - ax, sz - az);
          st[q] = 1;
          push(q, g[q] + est(q));
        }
      }
  while (heap.length && n++ < 9000) {
    const k = pop();
    if (st[k] === 2) continue;
    st[k] = 2;
    const d = est(k);
    if (d < bd) {
      bd = d;
      best = k;
    }
    if (d < 0.8) break;
    const cx = k % W,
      cz = (k / W) | 0,
      h = height(X(k), Z(k));
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        if ((!i && !j) || cx + i < 0 || cz + j < 0 || cx + i >= W || cz + j >= Hh) continue;
        const q = k + j * W + i;
        if (st[q] >= 2) continue;
        const c = g[k] + (i && j ? 1.414 : 1);
        if (c >= g[q]) continue;
        if (!st[q]) {
          st[q] = open(X(q), Z(q), r, lo, up) && Math.abs(height(X(q), Z(q)) - h) < 1.5 ? 1 : 3;
          if (st[q] === 3) continue;
        }
        if (i && j && !open(X(k) + i * 0.5, Z(k) + j * 0.5, r, lo, up)) continue;
        g[q] = c;
        from[q] = k;
        push(q, c + est(q));
      }
  }
  const raw = [];
  for (let k = best; k >= 0 && k !== s; k = from[k]) raw.unshift([X(k), Z(k)]);
  if (bd < 1.2 && clearWay(...(raw.at(-1) || [ax, az]), bx, bz, r, lo, up)) raw.push([bx, bz]);
  const out = [];
  let p = [ax, az];
  for (let i = 0; i < raw.length;) {
    let j = Math.min(raw.length - 1, i + 24);
    while (j > i && !clearWay(...p, ...raw[j], r, lo, up)) j--;
    out.push((p = raw[j]));
    i = j + 1;
  }
  out.near = bd;
  return out;
}
function go(u, x, z, sp, dt, stop = 0.3) {
  // like step, but looks where it is going
  const up = sp > 3 ? 1.5 : 0;
  u.leap = up;
  if (u.flyH || u.pos.y > height(u.pos.x, u.pos.z) + 1.6) return step(u, x, z, sp, dt, stop);
  let P = u.nav;
  const r = Math.min(0.8, u.radius || 0.5),
    lo = wetOk(u) || u.hate?.size ? -1.5 : 0.1;
  if (!P || dist2(P.x, P.z, x, z) > 2.5 || u.stuck > 0.5) {
    const d = dist2(u.pos.x, u.pos.z, x, z);
    let way = null;
    if (d > 1.2 && !clearWay(u.pos.x, u.pos.z, x, z, r * 0.9, lo, up)) {
      if (G.time < navT && P && !(u.stuck > 2)) {
        P.x = x;
        P.z = z;
      } else {
        navT = G.time + 0.06;
        way = route(u.pos.x, u.pos.z, x, z, r, lo, up);
        u.steer = 0;
      }
    }
    if (!P || way || G.time >= navT || !P.way) P = u.nav = { x, z, way, i: 0 };
    u.stuck = 0;
  }
  const w = P.way;
  if (!w || P.i >= w.length) {
    if (w && w.near > 1.5) {
      u.st.speed = 0;
      return true;
    }
    return step(u, x, z, sp, dt, stop);
  }
  if (step(u, w[P.i][0], w[P.i][1], sp, dt, 0.45)) P.i++;
  return false;
}
const stroll = (u, R, wet) => {
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * TAU,
      d = Math.random() * R,
      x = u.home.x + Math.cos(a) * d,
      z = u.home.z + Math.sin(a) * d;
    if (
      open(x, z, (u.radius || 0.5) + 0.7, wet ? -1 : 0.4) &&
      clearWay(u.pos.x, u.pos.z, x, z, u.radius || 0.5, wet ? -1.4 : 0.1)
    )
      return [x, z];
  }
  if (u.kind !== 'npc') return null;
  for (let k = 0; k < 6; k++) {
    const a = Math.random() * TAU,
      d = Math.random() * R,
      x = u.home.x + Math.cos(a) * d,
      z = u.home.z + Math.sin(a) * d;
    if (open(x, z, 1.1, 0.4) && !(route(u.pos.x, u.pos.z, x, z)?.near > 1.5)) return [x, z];
  }
  return null;
}; // somewhere in plain sight
export const ground = u =>
  Math.max(
    height(u.pos.x, u.pos.z),
    u.m?.m && ['croc', 'turtle', 'frog', 'heron', 'crab'].includes(u.m.m) ? -1.1 : -1.15,
  );
export function face(u, t, dt, k = 10) {
  u.ry += angDiff(u.ry, Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z)) * Math.min(1, dt * k);
}
export function topHate(u) {
  let b = null,
    m = -1;
  for (const [t, v] of u.hate) {
    if (t.dead || t.gone || t.stealth || dist2(t.pos.x, t.pos.z, u.pos.x, u.pos.z) > 70) {
      u.hate.delete(t);
      continue;
    }
    if (v > m) {
      m = v;
      b = t;
    }
  }
  return b;
}
export function anger(u, by, n = 1) {
  if (u.dead || u.evade || !by || by.dead) return;
  const first = !u.hate.size;
  u.hate.set(by, (u.hate.get(by) || 0) + n);
  if (first) {
    u.tm = 0;
    if (!u.passive) {
      snd(u);
      u.model?.play('roar');
      if (u.m?.m === 'man')
        for (const o of G.units)
          if (
            o !== u &&
            o.kind === 'mob' &&
            o.m.m === 'man' &&
            !o.m.cap &&
            !o.dead &&
            !o.hate.size &&
            !o.evade &&
            dist2(o.pos.x, o.pos.z, u.pos.x, u.pos.z) < 7
          )
            o.hate.set(by, 1);
    }
    if (u.boss) G.ui?.boss(u);
  }
}
export function reset(u) {
  u.hate.clear();
  u.act = null;
  u.rage = 0;
  u.next = undefined;
  u.evade = 1;
  u.buffs.length = 0;
  u.ph = 0;
  u.cast = null;
  u.flee = 0;
  for (const a of u.adds || []) removeUnit(a);
  u.adds = null;
}
const sees = (u, t) => !lineBlocked(u.pos.x, u.pos.z, t.pos.x, t.pos.z, u.pos.y + 1.7, t.pos.y + 1.7); // a clear shot, the same rule players have
function mobAI(u, dt) {
  const me = G.me,
    s = u.st;
  s.combat = u.hate.size > 0;
  s.eat = false;
  s.stun = C.has(u, 'stun') > 0;
  if (s.stun) {
    s.speed = 0;
    u.cast = null;
    return;
  }
  if (u.evade) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * dt * 0.4);
    if (go(u, u.home.x, u.home.z, 11, dt, 1) || (u.evT = (u.evT || 0) + dt) > 12) {
      u.pos.copy(u.home);
      u.evade = 0;
      u.evT = 0;
      u.hp = u.maxHp;
    }
    return;
  }
  if (u.passive && u.hate.size) {
    u.flee = (u.flee || 0) + dt;
    const t = topHate(u) || me;
    if (u.flee > 11 || dist2(u.pos.x, u.pos.z, u.home.x, u.home.z) > 60) {
      u.flee = 0;
      reset(u);
      return;
    }
    let a = Math.atan2(u.pos.x - t.pos.x, u.pos.z - t.pos.z) + Math.sin(u.flee * 1.7 + u.v) * 0.7;
    if (!u.flyH && !climbs(u, a)) {
      const o = [0.7, -0.7, 1.4, -1.4, 2.1, -2.1].map(k => a + (u.v % 2 ? k : -k)).find(b => climbs(u, b));
      if (o === undefined) {
        s.speed = 0;
        face(u, t, dt);
        return;
      }
      a = o;
    }
    step(
      u,
      u.pos.x + Math.sin(a) * 8,
      u.pos.z + Math.cos(a) * 8,
      u.runs * (u.flee < 1.8 ? 1 : u.hp < u.maxHp * 0.5 ? 0.42 : 0.54),
      dt,
    );
    return;
  }
  if (!u.hate.size) {
    if (!u.passive && !u.neutral && !me.dead && !me.stealth && !G.safe) {
      const d = u.dist ?? 99,
        gap = me.lv - u.lv,
        R = u.boss ? u.aggro : clamp(u.aggro - Math.max(0, gap - 1) * 1.6 + Math.max(0, -gap) * 0.7, 3.2, 16);
      if (
        d < R &&
        gap < 9 &&
        Math.abs(me.pos.y - u.pos.y) < 7 &&
        !(u.post && d > 3 && lineBlocked(u.pos.x, u.pos.z, me.pos.x, me.pos.z, u.pos.y + 1.6, me.pos.y + 1.6))
      ) {
        anger(u, me, 1);
        return;
      }
    }
    if (u.adds === undefined && G.pets)
      for (const p of G.pets)
        if (!u.passive && !u.neutral && !p.dead && dist2(p.pos.x, p.pos.z, u.pos.x, u.pos.z) < 6) anger(u, p, 1);
    if (u.goal) {
      if (step(u, u.goal[0], u.goal[1], u.passive ? 1.7 : 1.9, dt, 0.6) || (u.wt -= dt) < -9) {
        u.goal = null;
        u.wt = 3 + Math.random() * 8;
      }
    } else {
      s.speed = 0;
      s.eat = u.v % 3 !== 0 && u.wt > 1.2 && u.wt < 7;
      s.sit = false;
      if ((u.wt -= dt) < 0 && u.wander) {
        u.goal = stroll(u, u.wander, wetOk(u));
        u.wt = u.goal ? 0 : 2;
      }
    }
    return;
  }
  const t = topHate(u);
  if (!t || dist2(u.pos.x, u.pos.z, u.home.x, u.home.z) > (u.boss ? 48 : 55)) {
    reset(u);
    return;
  }
  u.tgt = t;
  const d = dist2(u.pos.x, u.pos.z, t.pos.x, t.pos.z),
    reach = u.reach + (t.radius || 0.5);
  u.tm += dt;
  if ((u.boss || HOLD_MOVES[u.mob]) && bossAI(u, t, d, dt)) return;
  if (u.cast) {
    s.speed = 0;
    face(u, t, dt);
    u.cast.t -= dt;
    s.cast = true;
    if (u.cast.t <= 0) {
      const c = u.cast;
      u.cast = null;
      s.cast = false;
      c.fn();
    }
    return;
  }
  s.cast = false;
  if (u.m.caster && d < 24 && d > 3.5 && sees(u, t)) {
    s.speed = 0;
    face(u, t, dt);
    u.swing -= dt;
    if (u.swing <= 0) {
      u.swing = 2.4;
      u.cast = {
        t: 1.5,
        fn: () => {
          if (t.dead) return;
          u.model?.play({ arrow: 'bow', phys: 'swing1' }[u.m.caster] || 'cast');
          C.shotFrom(u, t, u.m.caster, u.m.caster === 'arrow' ? 34 : 20, () =>
            C.damage(u, t, u.hit * 1.15 * (0.85 + Math.random() * 0.3), { school: u.m.caster }),
          );
        },
      };
    }
    return;
  }
  if (d > reach * 0.8) {
    const k = C.has(u, 'root');
    if (k) {
      s.speed = 0;
      face(u, t, dt);
    } else {
      const spread = (u.v / 12 - 0.5) * 1.6,
        a = Math.atan2(u.pos.x - t.pos.x, u.pos.z - t.pos.z) + spread * clamp(d / 8, 0, 1);
      go(u, t.pos.x + Math.sin(a) * reach * 0.62, t.pos.z + Math.cos(a) * reach * 0.62, u.runs, dt, 0.2);
    }
  } else {
    s.speed = 0;
    face(u, t, dt);
  }
  u.swing -= dt;
  if (d <= reach * 1.06 && u.swing <= 0) {
    u.swing = (u.boss ? 2.6 : 2) / (1 + C.mod(u, 'haste'));
    u.model?.play(['swing1', 'swing2'][u.v++ % 2], 0.7);
    if (Math.random() < 0.25) snd(u);
    C.after(0.28, () => {
      if (!u.dead && !t.dead && dist2(u.pos.x, u.pos.z, t.pos.x, t.pos.z) < reach + 2.2)
        C.damage(u, t, u.hit * (0.85 + Math.random() * 0.3), { melee: 1 });
    });
  }
}
// ---- the six great beasts. every big attack is shown on the ground before it lands -------------------
const MOVES = {
  b_vale: ['charge', 'slam'],
  b_gloam: ['brood', 'cone', 'slam'],
  b_amber: ['slam', 'roar', 'charge'],
  b_moor: ['cone', 'tail', 'slam'],
  b_frost: ['slam', 'roar', 'cone'],
  b_cinder: ['charge', 'quake', 'slam', 'fire'],
};
function bossAI(u, t, d, dt) {
  const s = u.st;
  if (u.act) {
    const a = u.act;
    a.t += dt;
    s.speed = 0;
    if (a.k === 'charge') {
      if (a.t < 1.3) {
        u.ry += angDiff(u.ry, a.ry) * Math.min(1, dt * 9);
      } else {
        s.speed = 17;
        const L = 17 * dt;
        tmp.set(u.pos.x + Math.sin(a.ry) * L, 0, u.pos.z + Math.cos(a.ry) * L);
        u.pos.x = tmp.x;
        u.pos.z = tmp.z;
        a.go = (a.go || 0) + L;
        for (const p of C.foesOf(u))
          if (!a.hit.has(p) && dist2(p.pos.x, p.pos.z, u.pos.x, u.pos.z) < 3.4) {
            a.hit.add(p);
            C.damage(u, p, u.hit * 1.7, { school: 'phys' });
            C.knock(p, a.ry, 9);
          }
        if (a.go > a.len) {
          u.act = null;
        }
      }
      return true;
    }
    if (a.t >= a.d) {
      a.fn();
      u.act = null;
      u.swing = 1.2;
    }
    return true;
  }
  u.next = (u.next ?? 5) - dt;
  const hp = u.hp / u.maxHp;
  if (!u.rage && hp < 0.3) {
    u.rage = 1;
    C.buff(
      u,
      { id: 'rage', n: 'Enraged', dur: 600, mods: { haste: 0.3, dmg: 0.15 }, ico: 'roar', col: '#ff4a2a', bad: 1 },
      u,
    );
    G.ui?.say(u.n + ' becomes enraged!', 'boss');
    u.model?.play('roar');
    snd(u);
  }
  if (u.next > 0 || d > 26) return false;
  const M = MOVES[u.mob] || HOLD_MOVES[u.mob],
    k = M[(u.ph = ((u.ph || 0) + 1) % M.length)];
  u.next = (u.rage ? 6 : 8.5) + Math.random() * 2;
  const col = '#ff3a1a',
    at = u.pos.clone();
  at.y = height(at.x, at.z);
  const hitIn = (p, r, dmg, arc, dir, kn) => {
    for (const f of C.foesOf(u)) {
      const x = f.pos.x - p.x,
        z = f.pos.z - p.z;
      if (Math.hypot(x, z) > r + 0.3 || (f.air && f.pos.y - ground(f) > 1.4 && kn)) continue;
      if (arc && Math.abs(angDiff(Math.atan2(x, z), dir)) > arc) continue;
      C.damage(u, f, dmg, { school: 'phys' });
      if (kn) C.knock(f, Math.atan2(x, z), kn);
    }
  };
  if (k === 'charge') {
    const ry = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z),
      len = Math.min(24, d + 7);
    for (let i = 1; i <= 4; i++) {
      const p = V().set(u.pos.x + (Math.sin(ry) * len * i) / 4, 0, u.pos.z + (Math.cos(ry) * len * i) / 4);
      p.y = height(p.x, p.z);
      G.fx.circle(p, col, 3, 1.3 + i * 0.25, { warn: 1 });
    }
    u.act = { k, t: 0, ry, len, hit: new Set() };
    u.model?.play('roar');
    snd(u);
    G.ui?.warn('Step aside!');
    return true;
  }
  if (k === 'slam' || k === 'quake') {
    const r = k === 'quake' ? 13 : 8.5,
      d2 = k === 'quake' ? 2.6 : 1.9;
    G.fx.circle(at, col, r, d2, { warn: 1 });
    G.ui?.warn(k === 'quake' ? 'The ground is about to burst. Get out!' : 'Get out of the circle!');
    u.model?.play('roar');
    u.act = {
      k,
      t: 0,
      d: d2,
      fn: () => {
        G.fx.ring(at, '#ffb060', r, 0.7);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          G.fx.burst(
            V().set(at.x + Math.cos(a) * r * 0.6, at.y + 0.3, at.z + Math.sin(a) * r * 0.6),
            k === 'quake' ? 'fire' : 'quake',
            8,
            { light: 1 },
          );
        }
        A.play('quake');
        G.shake?.(0.8);
        u.model?.play('swing1');
        hitIn(at, r, u.hit * (k === 'quake' ? 3 : 2.2), 0, 0, 7);
      },
    };
    return true;
  }
  if (k === 'cone' || k === 'tail') {
    const dir = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z) + (k === 'tail' ? Math.PI : 0),
      r = 12,
      arc = k === 'tail' ? 1.3 : 0.75;
    G.fx.circle(at, col, r, 1.7, { warn: 1, arc, dir });
    G.ui?.warn(
      k === 'tail'
        ? 'Its tail is swinging. Stay off its back!'
        : u.boss
          ? 'Get to one side of it!'
          : 'A wide swing is coming. Get to one side!',
    );
    u.act = {
      k,
      t: 0,
      d: 1.7,
      fn: () => {
        A.play('swing');
        snd(u);
        u.model?.play('swing1');
        for (let i = 0; i < 7; i++) {
          const a = dir + (i / 6 - 0.5) * arc * 2;
          G.fx.burst(
            V().set(at.x + Math.sin(a) * 7, at.y + 1, at.z + Math.cos(a) * 7),
            u.mob === 'b_gloam' ? 'poison' : 'phys',
            7,
            { light: 1 },
          );
        }
        hitIn(at, r, u.hit * 2.1, arc, dir, 8);
      },
    };
    if (k === 'cone') u.ry = dir;
    return true;
  }
  if (k === 'roar') {
    u.model?.play('roar');
    snd(u);
    G.ui?.warn(u.boss ? 'A roar shakes the ground!' : 'A dreadful shout!');
    G.fx.ring(at, '#ffe0b0', 16, 1);
    for (const f of C.foesOf(u))
      if (dist2(f.pos.x, f.pos.z, u.pos.x, u.pos.z) < 16) {
        C.damage(u, f, u.hit * 0.7, { school: 'phys' });
        C.buff(f, { id: 'dread', n: 'Dread', dur: 5, slow: 0.5, ico: 'roar', col: '#8a6aa8', bad: 1 }, u);
      }
    return false;
  }
  if (k === 'fire') {
    G.ui?.warn('Fire under your feet. Keep moving!');
    for (let i = 0; i < 5; i++)
      C.after(i * 0.8, () => {
        if (u.dead || u.evade || !u.hate.size) return;
        const f = topHate(u);
        if (!f) return;
        const p = f.pos.clone();
        p.y = height(p.x, p.z);
        G.fx.circle(p, col, 3.6, 1.3, { warn: 1 });
        C.after(1.3, () => {
          G.fx.burst(p, 'meteor', 26, { s: 1.6, up: 1.4 });
          A.play('fire');
          if (!u.dead) hitIn(p, 3.6, u.hit * 1.3);
        });
      });
    return false;
  }
  if (k === 'brood') {
    if ((u.adds || []).filter(a => !a.dead).length < 2) {
      G.ui?.warn('She calls her children!');
      u.adds = u.adds || [];
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * TAU,
          q = spawnMob('gspider', u.pos.x + Math.cos(a) * 5, u.pos.z + Math.sin(a) * 5);
        q.maxHp = q.hp = Math.round(q.maxHp * 0.4);
        q.hit *= 0.6;
        q.summon = 1;
        q.hate.set(t, 1);
        u.adds.push(q);
        G.fx.burst(q.pos, 'shadow', 10);
      }
    }
    return false;
  }
  return false;
}
// ---- people of the towns ----------------------------------------------------------------------------
function npcAI(u, dt) {
  const s = u.st,
    me = G.me;
  s.combat = false;
  if (/guard/.test(u.role)) {
    let foe = null;
    for (const o of G.units)
      if (
        o.kind === 'mob' &&
        !o.dead &&
        o.hate.size &&
        !o.evade &&
        !o.passive &&
        dist2(o.pos.x, o.pos.z, u.pos.x, u.pos.z) < 16
      ) {
        foe = o;
        break;
      }
    if (foe) {
      u.model?.setSheath?.(false);
      s.combat = true;
      if (dist2(foe.pos.x, foe.pos.z, u.pos.x, u.pos.z) > 3) go(u, foe.pos.x, foe.pos.z, 8, dt, 2.4);
      else {
        s.speed = 0;
        face(u, foe, dt);
        if ((u.swing -= dt) <= 0) {
          u.swing = 1.6;
          u.model?.play('swing1');
          C.damage(u, foe, foe.maxHp * 0.22, { melee: 1 });
        }
      }
      return;
    }
    if (u.model && !u.model.sheath) u.model.setSheath(true);
  }
  if (u.dist < 5 && !me.dead) {
    s.speed = 0;
    u.goal = null;
    face(u, me, dt, 4);
    if (u.bark && u.dist < 4.5 && !(u.said > G.time)) {
      u.said = G.time + 40 + Math.random() * 30;
      u.bubble = { t: u.bark, u: G.time + 6 };
      u.model?.play('wave', 1.4);
    }
    return;
  }
  if (!u.wander) {
    s.speed = 0;
    u.ry += angDiff(u.ry, u.ry0) * Math.min(1, dt * 3);
    return;
  }
  if (u.goal) {
    if (go(u, u.goal[0], u.goal[1], 1.9, dt, 0.5) || (u.gt = (u.gt || 0) + dt) > 45) {
      u.goal = null;
      u.gt = 0;
      u.wt = 3 + Math.random() * 10;
    }
  } else {
    s.speed = 0;
    if ((u.wt -= dt) < 0) {
      u.goal = stroll(u, u.wander) || (dist2(u.pos.x, u.pos.z, u.home.x, u.home.z) > 6 ? [u.home.x, u.home.z] : null);
      if (!u.goal) u.wt = 2;
    }
  }
}
// ---- your companion ------------------------------------------------------------------------------------
function petAI(u, dt) {
  const o = u.owner,
    s = u.st,
    t =
      o === G.me
        ? G.me.dead
          ? null
          : attackable(G.target) && (G.target.hate.has(G.me) || G.me.auto)
            ? G.target
            : [...G.units].find(x => x.kind === 'mob' && !x.dead && !x.evade && x.hate.has(G.me))
        : null;
  s.stun = false;
  if (o.gone || (u.life !== undefined && (u.life -= dt) < 0)) {
    G.fx.burst(u.pos, 'spirit', 14);
    removeUnit(u);
    return;
  }
  const od = dist2(u.pos.x, u.pos.z, o.pos.x, o.pos.z);
  if (od > 45) {
    u.pos.copy(o.pos);
  }
  if (t && od < 40) {
    s.combat = true;
    const d = dist2(u.pos.x, u.pos.z, t.pos.x, t.pos.z),
      R = 2.2 + (t.radius || 0.5);
    if (d > R) go(u, t.pos.x, t.pos.z, 9.5, dt, R * 0.9);
    else {
      s.speed = 0;
      face(u, t, dt);
      if ((u.swing -= dt) <= 0) {
        u.swing = 1.7 / (1 + C.mod(o, 'haste'));
        u.model?.play('swing1', 0.6);
        C.after(0.2, () => !t.dead && C.damage(u, t, u.hit * (0.85 + Math.random() * 0.3), { melee: 1, pet: 1 }));
      }
    }
    return;
  }
  s.combat = false;
  if (!o.combat) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.06 * dt);
  if (od > 3.6) {
    go(u, o.pos.x + Math.sin(o.ry + 2.2) * 2, o.pos.z + Math.cos(o.ry + 2.2) * 2, od > 9 ? 13 : 7.5, dt, 0.7);
  } else s.speed = 0;
}
// ---- rivals: other wanderers on the Burned Field and in the ring. they use your rules --------------------
export function spawnRival(x, z, lv, o = {}) {
  const cls = o.cls || Object.keys(CLASSES)[Math.floor(Math.random() * 6)],
    race = Object.keys(RACES)[Math.floor(Math.random() * 6)],
    K = CLASSES[cls],
    c = newChar({
      race,
      cls,
      name: o.n || RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)],
      body: Math.random() < 0.5 ? 0 : 1,
      skin: Math.floor(Math.random() * 6),
      hair: Math.floor(Math.random() * 5),
      hairCol: Math.floor(Math.random() * 8),
      eye: Math.floor(Math.random() * 6),
      feat: Math.floor(Math.random() * 4),
    });
  c.lv = lv;
  for (const s of [
    'head',
    'shoulder',
    'back',
    'chest',
    'hands',
    'waist',
    'legs',
    'feet',
    'main',
    ...(K.off ? ['off'] : []),
  ])
    c.eq[s] = makeItem({ slot: s, lv: Math.max(1, lv - 1), q: 2, cls });
  const T = stats(c),
    gear = {};
  for (const s in c.eq) if (c.eq[s].ref) gear[s] = c.eq[s].ref;
  const u = unit({
    kind: 'rival',
    n: c.name,
    title: K.n,
    cls,
    c,
    lv,
    look: { race, body: c.body, skin: c.skin, hair: c.hair, hairCol: c.hairCol, eye: c.eye, feat: c.feat, gear },
    wep: { w: c.eq.main.w, t: c.eq.main.t },
    off: c.eq.off && { w: c.eq.off.w, t: c.eq.off.t },
    ...o.x,
  });
  u.maxHp = u.hp = Math.round(T.hp * (o.x?.duel ? 1.15 : 1));
  u.T = T;
  u.range = ['wildstalker', 'emberweaver', 'spiritcaller'].includes(cls) ? 22 : 3;
  u.pos.set(x, height(x, z), z);
  u.home = u.pos.clone();
  u.cds = {};
  u.gcd = 1;
  return u;
}
function rivalAI(u, dt) {
  const s = u.st,
    me = G.me;
  if (u.frozen > G.time) {
    s.speed = 0;
    s.combat = true;
    u.model?.setSheath?.(false);
    face(u, me, dt);
    return;
  }
  u.model?.setSheath?.(!u.hate.size);
  s.combat = u.hate.size > 0;
  s.stun = C.has(u, 'stun') > 0;
  if (s.stun) {
    s.speed = 0;
    u.cast = null;
    s.cast = false;
    return;
  }
  u.gcd -= dt;
  if (!u.hate.size) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.05 * dt);
    if (
      !me.dead &&
      !me.stealth &&
      (u.dist ?? 99) < (u.duel ? 90 : 20) &&
      !G.safe &&
      (u.duel || !G.units.some(x => x !== u && x.kind === 'rival' && !x.dead && x.hate.has(me)))
    ) {
      u.hate.set(me, 1);
      return;
    }
    if (u.goal) {
      if (go(u, u.goal[0], u.goal[1], 7, dt, 3) || (u.wt -= dt) < -40) {
        u.goal = null;
        u.wt = 6 + Math.random() * 8;
      }
    } else {
      s.speed = 0;
      if ((u.wt = (u.wt ?? 2) - dt) < 0) {
        const b = FIELD.beacons[Math.floor(Math.random() * 3)];
        u.goal = [b[1] + (Math.random() - 0.5) * 8, b[2] + (Math.random() - 0.5) * 8];
        u.wt = 0;
      }
    }
    return;
  }
  const t = topHate(u);
  if (!t || (!u.duel && dist2(u.pos.x, u.pos.z, 0, 0) > 210)) {
    u.hate.clear();
    u.goal = null;
    return;
  }
  const d = dist2(u.pos.x, u.pos.z, t.pos.x, t.pos.z);
  if (u.cast) {
    s.speed = 0;
    s.cast = true;
    face(u, t, dt);
    if ((u.cast.t -= dt) <= 0) {
      u.cast.fn();
      u.cast = null;
      s.cast = false;
    }
    return;
  }
  s.cast = false;
  const K = CLASSES[u.cls],
    root = C.has(u, 'root') > 0,
    dmg = k => u.T.base * k * 0.52;
  if (u.gcd <= 0) {
    const go = (a, cd, f) => {
      if ((u.cds[a.id] || 0) > G.time || a.lv > u.lv) return false;
      u.cds[a.id] = G.time + cd;
      u.gcd = 1.6;
      f(a);
      return true;
    };
    const ab = K.ab;
    let ok = 0;
    if (u.hp < u.maxHp * 0.45)
      for (const a of ab)
        if (!ok && (a.t === 'heal' || a.t === 'hot' || a.t === 'shield'))
          ok = go(a, 22, () => {
            G.fx.column(u.pos, a.fx, 3, 20);
            C.heal(u, u, u.maxHp * 0.2);
          });
    if (!ok && d < u.range + 1.5) {
      const clear = sees(u, t);
      for (const a of [...ab].reverse()) {
        if (ok) break;
        if (['bolt', 'dot', 'chain', 'melee'].includes(a.t) && (a.range || 5) >= d && (d < 6 || clear)) {
          ok = go(a, Math.max(a.cd, a === ab[0] ? 0 : 7), () => {
            const f = () => {
              if (t.dead || u.dead) return;
              const hit = () => {
                C.damage(u, t, dmg(a.k + (a.dot || 0) * 0.5) * (0.9 + Math.random() * 0.2), {
                  school: a.fx,
                  melee: a.t === 'melee',
                });
                if (a.root)
                  C.buff(t, { id: a.id, n: a.n, dur: a.root * 0.6, root: 1, ico: a.ico, col: a.col, bad: 1 }, u);
                if (a.slow)
                  C.buff(t, { id: a.id, n: a.n, dur: a.dur, slow: a.slow, ico: a.ico, col: a.col, bad: 1 }, u);
                if (a.stun)
                  C.buff(t, { id: a.id, n: a.n, dur: a.stun * 0.5, stun: 1, ico: a.ico, col: a.col, bad: 1 }, u);
              };
              if (a.range > 8) {
                u.model?.play(K.wep === 'bow' ? 'bow' : 'cast', 0.5);
                C.shotFrom(u, t, a.fx, 26, hit);
              } else {
                u.model?.play('swing1', 0.5);
                G.fx.slash(u.pos.clone().setY(u.pos.y + 1.2), u.ry, a.fx);
                hit();
              }
            };
            if (a.cast) u.cast = { t: a.cast, n: a.n, d: a.cast, fn: f };
            else f();
          });
        } else if (a.t === 'nova' && d < a.r - 1)
          ok = go(a, a.cd + 6, () => {
            G.fx.ring(u.pos, a.col, a.r);
            C.damage(u, t, dmg(a.k), { school: a.fx });
            if (a.root) C.buff(t, { id: a.id, n: a.n, dur: 2, root: 1, ico: a.ico, col: a.col, bad: 1 }, u);
          });
        else if (a.t === 'buff')
          ok = go(a, a.cd, () => {
            C.buff(u, { id: a.id, n: a.n, dur: a.dur, mods: a.mods, ico: a.ico, col: a.col }, u);
            G.fx.column(u.pos, a.fx, 3, 20);
          });
      }
    }
    if (!ok && u.range < 5 && d > 6 && d < 24)
      for (const a of ab)
        if (!ok && (a.t === 'charge' || a.t === 'behind') && a.lv <= u.lv)
          ok = go(a, a.cd + 4, () => {
            u.dash = { t: 0.5, to: t };
          });
  }
  if (u.dash) {
    u.dash.t -= dt;
    const e = u.dash.to;
    step(u, e.pos.x, e.pos.z, 26, dt, 2);
    if (u.dash.t <= 0 || d < 2.6) u.dash = null;
    return;
  }
  if (root) {
    s.speed = 0;
    face(u, t, dt);
    return;
  }
  u.side = u.side || (Math.random() < 0.5 ? -1 : 1);
  if (Math.random() < dt * 0.4) u.side *= -1;
  if (d > u.range * 0.85 || (d > 6 && u.range > 8 && !sees(u, t))) go(u, t.pos.x, t.pos.z, 7, dt, 1.6);
  else if (u.range > 8 && d < 8) {
    const a = Math.atan2(u.pos.x - t.pos.x, u.pos.z - t.pos.z) + u.side * 0.6;
    step(u, u.pos.x + Math.sin(a) * 5, u.pos.z + Math.cos(a) * 5, 5.2, dt);
  } else if (u.range < 8) {
    const a = Math.atan2(u.pos.x - t.pos.x, u.pos.z - t.pos.z) + u.side * dt * 2.2;
    step(u, t.pos.x + Math.sin(a) * 2, t.pos.z + Math.cos(a) * 2, 4.5, dt, 0.1);
    face(u, t, dt);
  } else {
    s.speed = 0;
    face(u, t, dt);
  }
}
export function update(dt) {
  for (const u of [...G.units]) {
    if (u === G.me || u.gone) continue;
    const far = (u.dist ?? 999) > 150;
    if (far && !u.hate.size && !u.evade && u.kind !== 'rival' && !u.dead) continue;
    C.tickBuffs(u, dt);
    if (u.kind === 'peer')
      u.think?.(dt); // other players lie where they fell until they themselves get up
    else if (u.dead) {
      u.dead += dt;
      if (u.dead > (u.lootable ? 90 : u.summon ? 5 : 14) && u.model) {
        u.model.fade(clamp(1 - (u.dead - (u.lootable ? 90 : u.summon ? 5 : 14)) / 1.5));
      }
      if (u.dead > (u.lootable ? 92 : u.summon ? 7 : 16)) {
        u.st.dead = false;
        if (u.summon || u.once || u.kind === 'rival' || u.kind === 'pet') {
          removeUnit(u);
          continue;
        }
        u.hidden = 1;
        if (u.model) {
          u.model.dispose();
          u.model = null;
        }
        if (u.dead > (u.boss ? 100 : u.m?.cap ? 300 : u.post ? 240 : 42) && (u.dist ?? 99) > 9) {
          u.hidden = 0;
          u.dead = 0;
          u.hp = u.maxHp;
          u.pos.copy(u.home);
          u.lootable = null;
          u.buffs.length = 0;
          u.hate.clear();
          u.rage = 0;
          u.ph = 0;
          u.act = null;
          u.next = 5;
          u.tagged = null;
          u.adds = null;
        }
      }
    } else if (u.kind === 'mob') mobAI(u, dt);
    else if (u.kind === 'npc') npcAI(u, dt);
    else if (u.kind === 'pet') petAI(u, dt);
    else if (u.kind === 'rival') rivalAI(u, dt);
    if (u.gone) continue;
    if (u.kn) {
      u.kn.t -= dt;
      const q = tmp.set(u.pos.x + u.kn.x * dt, 0, u.pos.z + u.kn.z * dt);
      collide(q, 0.5, u.pos.y);
      u.pos.x = q.x;
      u.pos.z = q.z;
      if (u.kn.t <= 0) u.kn = null;
    }
    if (u.kind !== 'peer') {
      const gy =
        ground(u) +
        (u.flyH && !u.dead ? u.flyH * (u.hate.size && !u.passive ? 0.45 : 1) : 0) +
        (u.leap && u.st.speed > 3 && !open(u.pos.x, u.pos.z, 1.2, -99) && open(u.pos.x, u.pos.z, 1.2, -99, 1.5)
          ? 1.05
          : 0);
      u.pos.y = u.flyH ? damp(u.pos.y, gy, 5, dt) : damp(u.pos.y, gy, 18, dt);
    }
    if (u.model && u.model.root.visible) {
      const m = u.model;
      m.root.position.copy(u.pos);
      m.root.rotation.y = u.ry;
      if (u.fadeIn < 1) {
        u.fadeIn = Math.min(1, u.fadeIn + dt * 2);
        m.fade(u.fadeIn);
      } else if (u.stealthy !== undefined) m.fade(u.stealthy ? 0.4 : 1);
      if (u.fl > 0) {
        u.fl -= dt;
        const k = Math.max(0, u.fl / 0.16) * 0.55;
        if (u.ghost) m.flash(0.35, 0.9, 0.85, 0.45);
        else m.flash(1, 0.9, 0.8, k);
      }
      u.st.dead = u.dead > 0;
      const skip = u.dist > 60 ? 3 : u.dist > 34 ? 2 : 1;
      u.ac = (u.ac || 0) + dt;
      if ((u.fr = (u.fr || 0) + 1) % skip === 0) {
        m.update(Math.min(0.1, u.ac), u.st);
        u.ac = 0;
      }
    }
  }
}
