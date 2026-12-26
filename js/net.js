// Other people. Uses the shared room when the page offers one, a browser channel between local tabs otherwise,
// and copies saves to the player's private storage when that exists. Everything received is treated as untrusted.
import { G, fix, storeAll } from './core.js';
import { RACES, CLASSES, SLOTS, PVPSET, WEAPON_N } from './data.js';
import * as U from './units.js';
import * as C from './combat.js';
import * as SP from './spells.js';
import { clamp, angDiff, dist2 } from './util.js';

let room = null,
  bc = null,
  me = Math.random().toString(36).slice(2, 12),
  peers = new Map(),
  t = 0,
  my = {},
  db = null,
  uid = null,
  cloudT = 0,
  beat = 0;
const num = (v, a, b, d = 0) => {
    v = +v;
    return Number.isFinite(v) ? clamp(v, a, b) : d;
  },
  int = (v, a, b) => Math.round(num(v, a, b)),
  clean = (s, n = 14) =>
    String(s ?? '')
      .replace(/[^\p{L}\p{N} '’.,!?:;()-]/gu, '')
      .slice(0, n);
export const count = () => peers.size;
export async function start() {
  try {
    bc = new BroadcastChannel('bannerfall');
    bc.onmessage = e => {
      const m = e.data;
      if (!m || m.from === me) return;
      if (m.p) state(m.from, m.p);
      else if (m.bye) gone(m.from);
      else event(m.t, m.d, m.from);
    };
    addEventListener('pagehide', () => bc.postMessage({ from: me, bye: 1 }));
  } catch {}
  if (!window.claude?.use) return;
  window.claude
    .use('room')
    .then(r => {
      if (!r) return;
      room = r;
      bc?.close();
      bc = null;
      const no = () => {};
      r.onPeers(c => {
        for (const p of c.left) gone(p.peer);
        for (const p of [...c.joined, ...c.updated])
          if (!p.sameTab && p.kind === 'viewer') state(p.peer, p.presence);
          else if (p.sameTab) me = p.peer;
      }, no);
      for (const k of ['hit', 'heal', 'act', 'chat'])
        r.on(
          k,
          m => {
            if (!m.sameTab) event(k, m.data, m.peer);
          },
          no,
        );
      push(true);
    })
    .catch(() => {});
  Promise.all([window.claude.use('db'), window.claude.use('user')])
    .then(async ([d, u]) => {
      if (!d || !u) return;
      uid = await u.id();
      if (!uid) return;
      const s = await d.collection('data/users/' + uid).get();
      if (s.metadata?.fromCache) return;
      db = d;
      let ch = 0;
      for (const q of s.docs) {
        const x = q.data()?.c;
        if (!x || !RACES[x.race] || !CLASSES[x.cls]) continue;
        const c = fix(JSON.parse(JSON.stringify(x))),
          i = G.chars.findIndex(y => y.id === c.id);
        if (i < 0) {
          if (G.chars.length < 8 && !(G.set.gone || []).includes(c.id)) {
            G.chars.push(c);
            ch = 1;
          }
        } else if ((c.when || 0) > (G.chars[i].when || 0) && G.chars[i] !== G.P) {
          G.chars[i] = c;
          ch = 1;
        }
      }
      if (ch) {
        storeAll(G.chars);
        if (G.mode === 'select') G.ui.select();
      }
    })
    .catch(() => {});
}
export function cloud(now) {
  if (!db || !G.P || (!now && Date.now() - cloudT < 60000) || Date.now() - cloudT < 8000) return;
  cloudT = Date.now();
  const c = JSON.parse(JSON.stringify(G.P));
  db.doc('data/users/' + uid + '/' + c.id)
    .set({ c })
    .catch(() => {});
}
export function forget(id) {
  G.set.gone = [...(G.set.gone || []), id].slice(-40);
  if (db)
    db.doc('data/users/' + uid + '/' + id)
      .delete()
      .catch(() => {});
}
const send = (k, d) => {
  if (room) room.emit(k, d).catch(() => {});
  else bc?.postMessage({ from: me, t: k, d });
};
export function look() {
  push(true);
}
function push(full) {
  if (!G.P || G.mode !== 'play') return;
  const c = G.P,
    u = G.me,
    s = {};
  if (full || !my.n) {
    const g = {};
    for (const k of SLOTS) {
      const r = c.tm[k] === 'hide' ? null : c.tm[k] || c.eq[k]?.ref;
      if (r) g[k] = r.sp ? 's' : r.pv ? 'p' + r.pv : r.mat[0] + r.t;
    }
    Object.assign(s, {
      n: c.name,
      v: [c.race, c.cls, c.body, c.skin, c.hair, c.hairCol, c.eye, c.feat, +c.height.toFixed(2), +c.build.toFixed(2)],
      g,
      w: [c.eq.main ? [c.eq.main.w, c.eq.main.t] : 0, c.eq.off ? [c.eq.off.w, c.eq.off.t] : 0],
      tt: c.title || '',
    });
  }
  s.s = [
    +u.pos.x.toFixed(1),
    +u.pos.y.toFixed(1),
    +u.pos.z.toFixed(1),
    +u.ry.toFixed(2),
    +(u.st.speed || 0).toFixed(1),
    c.lv,
    Math.round(u.hp),
    u.maxHp,
    (u.air ? 1 : 0) |
      (u.mount ? 2 : 0) |
      (u.dead ? 4 : 0) |
      (u.stealth ? 8 : 0) |
      (u.pvp ? 16 : 0) |
      (u.sit ? 32 : 0) |
      (u.combat ? 64 : 0) |
      (u.cast ? 128 : 0) |
      (u.swim ? 256 : 0),
  ];
  const j = JSON.stringify(s);
  if (j === my.j && (room || Date.now() - beat < 2000)) return;
  beat = Date.now();
  my = { ...my, ...s, j };
  delete my.j;
  if (room) room.presence(s).catch(() => {});
  else bc?.postMessage({ from: me, p: { ...my } });
  my.j = j;
}
export function leave() {
  if (room) room.presence({ s: null, n: null }).catch(() => {});
  else bc?.postMessage({ from: me, bye: 1 });
  my = {};
  for (const k of [...peers.keys()]) gone(k);
}
const MATS = { c: 'cloth', l: 'leather', m: 'mail', p: 'plate' };
function state(id, p) {
  if (G.mode !== 'play') return;
  if (!p?.n || !Array.isArray(p.s) || !Array.isArray(p.v)) {
    gone(id);
    return;
  }
  const [race, cls] = p.v;
  if (!Object.hasOwn(RACES, race) || !Object.hasOwn(CLASSES, cls)) return;
  let u = peers.get(id);
  const lk = JSON.stringify([p.v, p.g, p.w]);
  if (!u) {
    if (peers.size > 40) return;
    u = U.unit({ kind: 'peer', peer: id, n: clean(p.n) || 'Traveller', height: 1.9, radius: 0.45 });
    u.pos.set(num(p.s[0], -720, 720), num(p.s[1], -20, 200), num(p.s[2], -720, 720));
    u.to = [u.pos.x, u.pos.y, u.pos.z, 0];
    u.think = dt => think(u, dt);
    peers.set(id, u);
    G.ui?.say(`${u.n} is here.`, 'sys');
  }
  if (lk !== u.lk && lk.length < 1500) {
    u.lk = lk;
    u.n = clean(p.n) || 'Traveller';
    u.title = CLASSES[cls].n;
    u.cls = cls;
    const gear = {};
    for (const k of SLOTS) {
      const r = p.g?.[k];
      if (typeof r !== 'string') continue;
      if (r === 's') gear[k] = { sp: cls };
      else if (r[0] === 'p' && PVPSET[r.slice(1)] && r.length > 3) gear[k] = { pv: r.slice(1) };
      else if (MATS[r[0]]) gear[k] = { mat: MATS[r[0]], t: int(r.slice(1), 0, 9) };
    }
    u.look = {
      race,
      body: int(p.v[2], 0, 1),
      skin: int(p.v[3], 0, 5),
      hair: int(p.v[4], 0, 5),
      hairCol: int(p.v[5], 0, 7),
      eye: int(p.v[6], 0, 5),
      feat: int(p.v[7], 0, 3),
      height: num(p.v[8], 0.92, 1.08, 1),
      build: num(p.v[9], 0.9, 1.12, 1),
      gear,
    };
    const w = x => (Array.isArray(x) && Object.hasOwn(WEAPON_N, x[0]) ? { w: x[0], t: int(x[1], 0, 9) } : null);
    u.wep = w(p.w?.[0]);
    u.off = w(p.w?.[1]);
    if (u.model) {
      u.model.setLook(u.look);
      u.model.setWeapons(u.wep, u.off);
    }
  }
  const s = p.s,
    f = int(s[8], 0, 1023);
  u.to = [num(s[0], -720, 720), num(s[1], -20, 200), num(s[2], -720, 720), num(s[3], -1e4, 1e4)];
  if (dist2(u.to[0], u.to[2], u.pos.x, u.pos.z) > 25) {
    u.pos.set(u.to[0], u.to[1], u.to[2]);
    u.ry = u.to[3];
  }
  u.sp = num(s[4], -20, 20);
  u.lv = int(s[5], 1, 20);
  u.maxHp = int(s[7], 1, 99999);
  u.hp = Math.min(u.maxHp, int(s[6], 0, 99999));
  u.f = f;
  u.pvp = !!(f & 16) && G.me.pvp;
  const d = f & 4 ? 1 : 0;
  if (!!u.dead !== !!d) {
    u.dead = d ? 0.001 : 0;
    if (d && Date.now() - (u.hitAt || 0) < 12000) {
      u.hitAt = 0;
      G.beat?.(u);
    }
  }
  u.stealthy = f & 8 ? 1 : 0;
  u.seen = Date.now();
}
function think(u, dt) {
  const k = 1 - Math.exp(-dt * 9),
    [x, y, z, r] = u.to;
  if (dist2(x, z, u.pos.x, u.pos.z) > 25) u.pos.set(x, y, z);
  u.pos.x += (x - u.pos.x) * k;
  u.pos.y += (y - u.pos.y) * k;
  u.pos.z += (z - u.pos.z) * k;
  u.ry += angDiff(u.ry, r) * k;
  Object.assign(u.st, {
    speed: u.sp,
    air: !!(u.f & 1),
    ride: false,
    sit: !!(u.f & 32),
    combat: !!(u.f & 64),
    cast: !!(u.f & 128),
    swim: !!(u.f & 256),
  });
  u.model?.setSheath?.(!(u.f & 64));
  if (!room && Date.now() - u.seen > 9000) gone(u.peer);
}
function gone(id) {
  const u = peers.get(id);
  if (!u) return;
  peers.delete(id);
  U.removeUnit(u);
}
function event(k, d, from) {
  const u = peers.get(from);
  if (!u || G.mode !== 'play' || !d || typeof d !== 'object') return;
  const now = Date.now();
  u.ev = (u.ev || []).filter(x => now - x < 1000);
  if (u.ev.length > 14) return;
  u.ev.push(now);
  const m = G.me;
  if (k === 'chat') {
    const s = clean(d.s, 160);
    if (!s) return;
    u.bubble = { t: s, u: G.time + 7 };
    G.ui.chat(u.n, s);
  } else if (k === 'hit') {
    if (d.to !== me || !m.pvp || !u.pvp || m.dead || dist2(u.pos.x, u.pos.z, m.pos.x, m.pos.z) > 60) return;
    const cap = 8 + u.lv * 9;
    C.damage(null, m, Math.min(cap * 3, num(d.n, 0, 3000)) * 0.55, { school: typeof d.k === 'string' ? d.k : 'phys' });
    m.lastBy = { u, t: G.time };
  } else if (k === 'heal') {
    if (d.to !== me || m.dead || dist2(u.pos.x, u.pos.z, m.pos.x, m.pos.z) > 50) return;
    C.heal(null, m, Math.min(m.maxHp * 0.5, num(d.n, 0, 3000)));
  } else if (k === 'act') {
    const a = [...CLASSES[u.cls].ab, ...Object.values(RACES).map(r => r.active)].find(x => x.id === d.a);
    if (!a || !u.model || (u.dist ?? 99) > 60) return;
    const t =
      d.to === me
        ? m
        : peers.get(d.to) ||
          G.units.find(
            x =>
              x.kind === 'mob' &&
              !x.dead &&
              Array.isArray(d.at) &&
              dist2(x.pos.x, x.pos.z, num(d.at[0], -720, 720), num(d.at[1], -720, 720)) < 6,
          );
    u.model.play(a.range > 8 ? (CLASSES[u.cls].wep === 'bow' ? 'bow' : 'cast') : 'swing1', 0.5);
    if ((a.range || 0) > 8 && t && ['bolt', 'dot'].includes(a.t))
      C.shotFrom(u, t, a.fx, 28, p => SP.impact(p, a, t), SP.missile(a.fx, a.id));
    else if (t || !C.needsFoe(a)) SP.show(u, t || null, a);
  }
}
export const act = (a, t) => {
  if (peers.size) send('act', { a: a.id, to: t?.peer, at: t ? [+t.pos.x.toFixed(1), +t.pos.z.toFixed(1)] : null });
};
export const hit = (u, n, c, k) => ((u.hitAt = Date.now()), send('hit', { to: u.peer, n: Math.round(n), c, k })),
  heal = (u, n) => send('heal', { to: u.peer, n: Math.round(n) }),
  chat = s => send('chat', { s: clean(s, 160) });
export function tick(dt) {
  if ((t += dt) > 0.12) {
    t = 0;
    push();
  }
}
export { clean };
