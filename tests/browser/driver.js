// A player robot: drives the real game functions, so quest chains and balance can be tested quickly.
const G = window.BF,
  { U, C, L, TR } = G.mods;
const tele = (x, z, ry) => {
  const p = G.me.pos;
  S.travel += (Math.hypot(x - p.x, z - p.z) / 7) * 1.2;
  G.mods.tele(x, z, ry);
};
export const sleep = t => new Promise(r => setTimeout(r, t));
export const errs = [],
  log = [];
addEventListener('error', e => errs.push(e.message + ' ' + e.filename?.split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => errs.push('' + (e.reason?.stack || e.reason)));
export const clock = () => Math.round((G.time - S.t0 + S.travel + S.read + S.kc * 3) / 60);
const note = s => log.push(`[${G.P.lv}] ${s}`),
  K = G.keys,
  tick = (n, dt = 0.05) => G.tick(n, dt);
export const S = { deaths: 0, t0: 0, kills: {}, lv: {}, stuck: [], travel: 0, read: 0, kc: 0 };
const D = u => Math.hypot(u.pos.x - G.me.pos.x, u.pos.z - G.me.pos.z),
  clearKeys = () => {
    for (const k in K) K[k] = 0;
  };
export function make(race, cls, name = 'Bot' + cls.slice(0, 5), spec = 0) {
  G.ui.mk = null;
  if (G.mode === 'play') G.leave();
  G.ui.create();
  Object.assign(G.ui.mk, { race, cls, name });
  return import('/js/core.js').then(m => {
    const c = m.newChar({
      race,
      cls,
      name,
      body: 0,
      skin: 0,
      hair: 0,
      hairCol: 1,
      eye: 0,
      feat: 0,
      height: 1,
      build: 1,
    });
    c.botspec = spec;
    G.enter(c);
    G.ui.closeTop();
    return c;
  });
}
function hold() {
  const m = G.me;
  if (m.dead) {
    S.deaths++;
    const w = G.units
      .filter(x => x.hate?.size || x.dist < 6)
      .filter(x => x !== m && x.kind !== 'npc' && x.kind !== 'pet')
      .map(x => x.n + x.lv)
      .slice(0, 5)
      .join('+');
    S.by = S.by || {};
    const kk = '[' + G.P.lv + '] ' + (window.LASTBY || '?');
    S.by[kk] = (S.by[kk] || 0) + 1;
    void w;
    note('DIED in ' + G.zone + ' to ' + (G.target?.n || '?'));
    for (const id of ['x']) void id;
    tick(20);
    G.revive();
    tick(4);
    m.hp = m.maxHp;
  }
}
async function growth() {
  const c = G.P,
    m = await import('/js/data.js'),
    X = await import('/js/core.js');
  if (X.countItem(c, 'potion') < 3) {
    const p = L.stock('goods', 'vale')[0];
    c.coins -= Math.min(c.coins, L.price(p) * 5);
    X.addItem(c, X.consumable('potion', c.lv, 5));
    S.pots = (S.pots || 0) + 5;
  }
  for (const [i] of c.bag.entries()) void i;
  if (!G.me.combat) {
    L.best();
    L.sellJunk?.();
    if (c.bag.filter(Boolean).length > 22)
      for (let i = 0; i < c.bag.length; i++) {
        const it = c.bag[i];
        if (it && !it.kind) L.sell(i);
      }
    if (c.lv >= 5 && !c.spec) {
      L.setSpec(m.SPECS[c.cls][c.botspec || 0].id);
      note('spec ' + c.spec);
    }
    for (const o of m.OATHS)
      if (c.lv >= o.lv && !c.oaths[o.lv]) {
        L.setOath(o.lv, o.o[(c.botspec || 0) % o.o.length].id);
      }
  }
  if (!S.lv[c.lv]) {
    S.lv[c.lv] = clock();
  }
}
export function fight(u, max = 90) {
  const m = G.me;
  G.setTarget(u);
  G.me.auto = 1;
  const t0 = G.time;
  let hp0 = u.hp,
    idle = 0;
  S.began = Math.round((m.hp / m.maxHp) * 100); // health at the start of the fight, for the death record

  const melee = G.P.cls === 'warbrand' || G.P.cls === 'dawnwarden' || G.P.cls === 'duskblade';
  while (!u.dead && !u.gone && !m.dead && G.time - t0 < max) {
    const at = G.units.filter(x => x !== u && x.hate?.has(m) && !x.dead && x.dist < 30).sort((a, b) => a.hp - b.hp)[0];
    if (at && u.hp === u.maxHp && !u.hate.size) {
      u = at;
      G.setTarget(u);
      m.auto = 1;
    }
    const d = D(u),
      want = melee ? 3 : 20;
    m.ry = Math.atan2(u.pos.x - m.pos.x, u.pos.z - m.pos.z);
    const dz = u.boss && u.act && u.act.k !== 'charge' && d < 15 && !m.cast?.ch && window.DODGE !== 0;
    if (dz) {
      m.cast = null;
      m.ry = Math.atan2(m.pos.x - u.pos.x, m.pos.z - u.pos.z) + (u.act.k === 'cone' || u.act.k === 'tail' ? 1.2 : 0);
      K.KeyW = 1;
      tick(2);
      continue;
    }
    if (
      u.boss &&
      window.DODGE !== 0 &&
      G.fx.live?.some(e => e.warn && e.p && Math.hypot(e.p.x - m.pos.x, e.p.z - m.pos.z) < 3.8)
    ) {
      m.ry += 1.6;
      K.KeyW = 1;
      m.cast = null;
      tick(4);
      continue;
    }
    const blk = C.why(m.kit[0]) === 'Something is in the way.';
    K.KeyW = (blk || d > want + (u.radius || 0.5)) && !m.cast ? 1 : 0;
    if (u.duel === 0 || u.kind === 'npc') return true;
    m.auto = 1;
    if (G.target !== u) G.setTarget(u);
    if (m.hp < m.maxHp * 0.35) L.quick('potion');
    // Losing: vanish if the class can, and come back rested
    const gone = m.hp < m.maxHp * 0.3 && !u.boss && m.kit.find(a => a.t === 'stealth' && (a.lv || 1) <= G.P.lv);
    if (gone && !m.cast && C.cdLeft(gone) <= 0 && !C.why(gone)) {
      C.use(gone, 1);
      clearKeys();
      m.auto = 0;
      tick(60);
      return false;
    }
    if (!m.cast && m.gcd <= 0) {
      const ks = [...m.kit].reverse().filter(a => (a.lv || 1) <= G.P.lv);
      for (const a of ks) {
        if (['stealth', 'blink', 'back', 'speed'].includes(a.t) || (a.t === 'pet' && G.pets.some(p => !p.dead)))
          continue;
        if (a.t === 'nova' && d > (a.r || 8)) continue;
        if (a.mods?.dr && m.hp > m.maxHp * 0.6) continue;
        if (['heal', 'hot', 'shield', 'self', 'healall', 'heal2'].includes(a.t) && m.hp > m.maxHp * 0.6 && !a.mods?.dmg)
          continue;
        if (a.fin && m.cp < 4) continue;
        if (C.cdLeft(a) > 0 || C.why(a)) continue;
        const r0 = m.res,
          c0 = m.cast,
          g0 = m.gcd;
        C.use(a, 1);
        if (m.cast !== c0 || m.gcd !== g0 || m.res !== r0) {
          S.used = S.used || {};
          S.used[a.id] = (S.used[a.id] || 0) + 1;
          break;
        }
      }
    }
    tick(2);
    if (u.hp >= hp0) {
      if (++idle > 400) {
        S.stuck.push(`${u.n} at ${u.pos.x | 0},${u.pos.z | 0} d=${d | 0} hp=${u.hp}/${u.maxHp}`);
        clearKeys();
        return false;
      }
    } else idle = 0;
    hp0 = u.hp;
  }
  clearKeys();
  m.auto = 0;
  return u.dead > 0 || u.gone;
}
function calm() {
  const m = G.me;
  for (let i = 0; i < 40 && !m.dead; i++) {
    const a = G.units
      .filter(x => x.hate?.has(m) && !x.dead && !x.gone && x.kind !== 'npc')
      .sort((p, q) => D(p) - D(q))[0];
    if (!a) break;
    if (!fight(a)) break;
  }
  hold();
}
// What a careful player does between fights: finish off what is attacking, then rest until mostly recovered
function rest() {
  const m = G.me;
  calm();
  const low = () => m.hp < m.maxHp * 0.85 || (G.P.cls !== 'warbrand' && m.res < 60);
  if (low()) {
    // Combat lingers for a few seconds after the last blow, so wait for it to pass instead of giving up
    for (let i = 0; i < 90 && !m.dead && (m.hp < m.maxHp * 0.95 || low()); i++) {
      if (G.units.some(u => u.hate?.has(m) && !u.dead && u.kind !== 'npc')) calm();
      if (!m.combat) m.sit = 1;
      tick(20);
    }
    m.sit = 0;
  }
}
// Stand where the target can be reached in a straight line, as when walking up to it
function lineUp(u) {
  const m = G.me;
  if (D(u) > 60 || U.clearWay(m.pos.x, m.pos.z, u.pos.x, u.pos.z, 0.5, -1)) return;
  for (let r = 16; r > 4; r -= 2)
    for (let q = 0; q < 6.3; q += 0.35) {
      const x = u.pos.x + Math.sin(q) * r,
        z = u.pos.z + Math.cos(q) * r;
      if (TR.height(x, z) > -0.6 && U.clearWay(x, z, u.pos.x, u.pos.z, 0.5, -1)) {
        tele(x, z);
        tick(3);
        return;
      }
    }
}
export function hunt(k) {
  // find, reach and kill one of a kind
  const m = G.me;
  rest();
  let l = G.units.filter(u => u.mob === k && !u.dead && !u.gone && !u.evade);
  if (!l.length) {
    tick(100);
    return false;
  }
  l.sort((a, b) => D(a) - D(b));
  const u = l[0];
  if (D(u) > 45) {
    // Come in from the side with the fewest other enemies, as somebody who can see them would
    let best = null,
      least = 1e9;
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4,
        r = 23 - (i % 4) * 3,
        x = u.pos.x + Math.cos(a) * r,
        z = u.pos.z + Math.sin(a) * r;
      if (TR.height(x, z) < -0.6) continue;
      const near = G.units.filter(
        o => o !== u && o.kind === 'mob' && !o.dead && !o.passive && Math.hypot(o.pos.x - x, o.pos.z - z) < 15,
      ).length;
      if (near < least) {
        least = near;
        best = [x, z];
      }
    }
    if (best) tele(...best);
    tick(8);
  }
  if (!m.combat) lineUp(u);
  if (u.missed && !u.hate.size) {
    tele(u.pos.x + 3, u.pos.z);
    tick(2);
  }
  const ok = fight(u);
  u.missed = ok ? 0 : 1;
  if (ok) {
    S.kills[k] = (S.kills[k] || 0) + 1;
    S.kc++;
  }
  hold();
  if (!m.dead)
    for (const x of G.units)
      if (x.lootable && x.dead && D(x) < 25) {
        if (D(x) > 5) {
          tele(x.pos.x + 1.5, x.pos.z);
          tick(1);
        }
        L.loot(x);
      }
  calm();
  return ok;
}
const goNpc = id => {
  const u = G.units.find(x => x.npc === id);
  if (!u) {
    note('NO NPC ' + id);
    return null;
  }
  tele(u.pos.x + Math.sin(u.ry) * 2.5, u.pos.z + Math.cos(u.ry) * 2.5);
  tick(4);
  const n = D(u);
  if (n > 6.5) note(`far from ${id}: ${n.toFixed(1)}`);
  return u;
};
export async function quest(id) {
  const q = L.quest(id),
    g = q.goal,
    c = G.P,
    m = G.me;
  let guard = 0;
  while (!L.goalOf(q).ready && guard++ < 200) {
    if (!c.quests[id]) return false;
    await growth();
    if (g.kill || g.drop) hunt((g.kill || g.drop)[0]);
    else if (g.use) {
      rest();
      const o = G.objs
        .filter(o => o.kind === 'obj' && o.id === g.use[0] && !o.off)
        .sort((a, b) => Math.hypot(a.x - m.pos.x, a.z - m.pos.z) - Math.hypot(b.x - m.pos.x, b.z - m.pos.z))[0];
      if (!o) {
        tick(200);
        continue;
      }
      tele(o.x + 2, o.z + 1.5);
      tick(3);
      calm();
      if (Math.hypot(o.x - m.pos.x, o.z - m.pos.z) > o.r) {
        note(`object ${o.id} unreachable by ${Math.hypot(o.x - m.pos.x, o.z - m.pos.z).toFixed(1)}`);
        tele(o.x, o.z);
        tick(1);
      }
      if (G.near() !== o) note('near() is ' + (G.near()?.n || 'nothing') + ' not ' + o.n);
      G.useNear();
      tick(55);
      calm();
    } else if (g.go) {
      rest();
      const p = TR.toWorld(q.z, g.go.slice(1));
      tele(p[0], p[1]);
      tick(12);
      const h = TR.height(m.pos.x, m.pos.z);
      if (h < -0.9 || Math.hypot(p[0] - m.pos.x, p[1] - m.pos.z) > 8) note(`go spot ${id} bad h=${h.toFixed(1)}`);
      if (!L.goalOf(q).ready) {
        note(`go ${id} not triggered`);
        tick(20);
      }
      calm();
    } else if (g.beacon) {
      if (G.beacons.every(b => b.own === 1)) {
        tick(100);
        calm();
        continue;
      }
      const b = G.beacons.find(b => b.own !== 1) || G.beacons[0];
      tele(b.x + 4, b.z + 2);
      for (let i = 0; i < 60 && b.own !== 1; i++) {
        tick(10);
        calm();
      }
      if (b.own === 1) G.beacons.forEach(x => x !== b && 0);
    } else if (g.rival) {
      const r = G.units.find(u => u.kind === 'rival' && !u.dead);
      if (!r) {
        tele(TR.FIELD.beacons[0][1], TR.FIELD.beacons[0][2]);
        tick(120);
        continue;
      }
      if (D(r) > 30) tele(r.pos.x + 12, r.pos.z);
      tick(3);
      fight(r);
      hold();
      calm();
    } else if (g.duel) {
      hold();
      calm();
      tick(140);
      G.startDuel();
      await sleep(900);
      tick(100);
      if (G.duel) fight(G.duel.r);
      tick(80);
      await sleep(900);
      tick(10);
    }
    if (guard % 8 === 0) await sleep(0);
  }
  const ok = L.goalOf(q).ready;
  if (!ok) note(`FAILED ${id} ${L.goalOf(q).have}/${L.goalOf(q).need}`);
  return ok;
}
const far = q => {
  const g = q.goal,
    k = (g.kill || g.drop)?.[0],
    m = G.me.pos;
  const p = k
    ? TR.toWorld(q.z, (MB[k].at || [[0, 0]])[0])
    : g.go
      ? TR.toWorld(q.z, g.go.slice(1))
      : TR.toWorld(q.z, [0, 0]);
  return Math.hypot(p[0] - m.x, p[1] - m.z);
};
const MB = (await import('/js/data.js')).MOBS;
const board = z => {
  const b = G.objs.find(
    o => o.kind === 'board' && o.zone === ['vale', 'gloam', 'amber', 'moor', 'frost', 'cinder', 'field'].indexOf(z),
  ) || { x: TR.TOWN[z][0], z: TR.TOWN[z][1] };
  tele(b.x + 1.5, b.z + 1.5);
};
export async function run(limit = 200, until = 20) {
  const { QUESTS } = await import('/js/data.js');
  S.t0 = S.t0 || G.time;
  let idleN = 0;
  for (let i = 0; i < limit && G.mode === 'play'; i++) {
    const c = G.P;
    await growth();
    const open = Object.keys(c.quests)
        .map(L.quest)
        .filter(q => !L.goalOf(q).ready && !S.skip?.has(q.id) && (q.bounty || q.lv <= c.lv || q.goal.talk)),
      done0 = Object.keys(c.quests).filter(k => L.goalOf(L.quest(k)).ready),
      rdy = done0.length;
    const handin = !open.length || rdy >= 6 || (rdy && !open.some(q => q.z === L.quest(done0[0]).z));
    if (handin)
      for (const q of Object.keys(c.quests)) {
        const x = L.quest(q);
        if (!L.goalOf(x).ready) continue;
        S.read += 12;
        if (x.bounty) board(x.z);
        else {
          goNpc(L.ender(x));
          if (!L.turnins(L.ender(x)).some(y => y.id === q)) note('ender does not list ' + q);
        }
        if (!L.turnin(q)) {
          L.sellJunk();
          for (let i = 0; i < c.bag.length; i++) if (c.bag[i] && !c.bag[i].kind) L.sell(i);
          if (!L.turnin(q)) note('turnin refused ' + q);
        }
      }
    if (handin)
      for (const q of QUESTS)
        if (L.canTake(q) && Object.keys(c.quests).length < 22 && c.lv >= until - 20) {
          const u = goNpc(q.by);
          if (!u) continue;
          if (!L.offers(q.by).some(x => x.id === q.id)) note('not offered ' + q.id);
          L.accept(q.id);
          S.read += 18;
        }
    const l = Object.keys(c.quests)
      .map(L.quest)
      .filter(q => !S.skip?.has(q.id) && !L.goalOf(q).ready)
      .filter(q => q.bounty || q.lv <= c.lv || q.goal.talk)
      .sort((a, b) => a.lv + (a.q ? 1.5 : 0) - (b.lv + (b.q ? 1.5 : 0)) || far(a) - far(b));
    if (!l.length && Object.keys(c.quests).some(k => L.goalOf(L.quest(k)).ready)) continue;
    if (!l.length && c.lv >= until) {
      note('finished, skipped ' + [...(S.skip || [])]);
      break;
    }
    if (!l.length) {
      if (c.lv >= until && QUESTS.every(q => c.done[q.id])) {
        note('ALL QUESTS DONE');
        break;
      }
      const zs = ['vale', 'gloam', 'amber', 'moor', 'frost', 'cinder'],
        z = zs[c.lv < 4 ? 0 : Math.min(5, Math.floor((c.lv - 1) / 3))];
      board(z);
      const cs = L.contracts(z),
        b = cs[(S.bounties || 0) % (cs.length || 1)] || L.contracts(zs[Math.max(0, zs.indexOf(z) - 1)])[0];
      if (!b) {
        note('nothing to do at ' + z);
        if (++idleN > 3) break;
        continue;
      }
      S.bounties = (S.bounties || 0) + 1;
      L.accept(b);
      continue;
    }
    const ok = await quest(l[0].id);
    if (!ok) {
      S.skip = S.skip || new Set();
      S.skip.add(l[0].id);
    }
    await sleep(0);
  }
  S.min = Math.round((G.time - S.t0) / 60);
  return state();
}
export const state = () => ({
  lv: G.P.lv,
  xp: G.P.xp,
  done: Object.keys(G.P.done).length,
  deaths: S.deaths,
  min: Math.round((G.time - S.t0) / 60),
  lvAt: S.lv,
  clock: clock(),
  travel: Math.round(S.travel / 60),
  read: Math.round(S.read / 60),
  bounties: S.bounties,
  stuck: S.stuck.slice(-12),
  errs: [...new Set(errs)].slice(0, 6),
  coins: G.P.coins,
  by: S.by,
  used: S.used,
  kills: G.P.kills,
  log: log.slice(-40),
});
export async function all(list) {
  const A = (window.ALL = {});
  for (const [r, c, s] of list) {
    Object.assign(S, {
      deaths: 0,
      t0: 0,
      kills: {},
      lv: {},
      stuck: [],
      by: {},
      used: {},
      bounties: 0,
      skip: new Set(),
      travel: 0,
      read: 0,
      kc: 0,
    });
    log.length = 0;
    await make(r, c, 'B' + c.slice(0, 6), s);
    try {
      A[c + s] = await run(4000);
    } catch (e) {
      A[c + s] = { fail: e.stack };
    }
  }
  A.end = 1;
}
export const brief = () =>
  Object.fromEntries(
    Object.entries(window.ALL)
      .filter(([k]) => k !== 'end')
      .map(([k, r]) => [
        k,
        r.fail || [
          r.lv,
          r.done,
          'deaths ' + r.deaths,
          'min ' + r.min,
          'HOURS ' + (r.clock / 60).toFixed(1),
          'travel ' + r.travel,
          'L5 ' + r.lvAt[5] + ' L10 ' + r.lvAt[10] + ' L15 ' + r.lvAt[15],
          'b' + r.bounties,
          r.stuck.length,
          r.errs,
          JSON.stringify(r.by),
          JSON.stringify(r.used),
          r.log.filter(x => !/unreach|near\(/.test(x)).slice(-14),
        ],
      ]),
  );

export async function lab(cls, L, specI = 0, n = 8, count = 1, q = 2, above = 0) {
  // average cost of a fair fight at one level
  const D0 = await import('/js/data.js'),
    I = await import('/js/items.js'),
    X = await import('/js/core.js');
  await make('hearthborn', cls, 'Lab', specI);
  const c = G.P,
    m = G.me;
  c.lv = L;
  if (L >= 5) c.spec = D0.SPECS[cls][specI].id;
  for (const s of [...D0.SLOTS, 'main', 'off', 'charm']) {
    if (s === 'off' && !D0.CLASSES[cls].off) continue;
    if (D0.SLOT_FROM[s] > I.tierOf(L)) continue;
    c.eq[s] = I.makeItem({ slot: s, lv: Math.max(1, L - 1), q, cls });
  }
  L0();
  function L0() {
    G.mods.L.refresh(true);
  }
  const A0 = TR.ARENA,
    k =
      Object.keys(D0.MOBS).find(k => {
        const x = D0.MOBS[k];
        return !x.boss && !x.passive && !x.tough && !x.caster && x.lv[0] <= L && x.lv[1] >= L;
      }) || 'vwolf';
  let lost = 0,
    t = 0,
    dead = 0,
    low = 0;
  c.bag.fill(null);
  for (let i = 0; i < n; i++) {
    for (const u of [...G.units]) if (u.lab) U.removeUnit(u);
    m.dead = 0;
    m.st.dead = false;
    m.hp = m.maxHp;
    m.res = D0.CLASSES[cls].res === 'Fury' ? 0 : 100;
    m.cds = {};
    m.buffs.length = 0;
    m.cast = null;
    tele(A0[0], A0[1]);
    tick(2);
    const us = [];
    for (let j = 0; j < count; j++) {
      const u = U.spawnMob(k, A0[0] + 9 + j * 2, A0[1] + j * 3);
      u.lv = L + above;
      u.maxHp = u.hp = X.mobHp(u.lv);
      u.hit = X.mobHit(u.lv);
      u.lab = 1;
      us.push(u);
    }
    tick(3);
    if (cls === 'spiritcaller' || (cls === 'wildstalker' && specI === 1)) {
      const p = m.kit.find(a => a.t === 'pet' && (a.lv || 1) <= L);
      if (p && !G.pets.length) {
        C.use(p, 1);
        tick(40);
        m.res = 100;
      }
    }
    const a = G.time;
    for (const u of us) if (!u.dead && !m.dead) fight(u, 60);
    t += G.time - a;
    if (m.dead) {
      dead++;
      lost += 1;
      G.revive(true);
    } else lost += 1 - m.hp / m.maxHp;
    low += m.res;
    tick(10);
  }
  for (const u of [...G.units]) if (u.lab) U.removeUnit(u);
  return `${cls} s${specI} L${L} x${count} +${above}: ${(t / n).toFixed(1)}s lost ${((lost / n) * 100).toFixed(0)}% dead ${dead}/${n} res ${(low / n).toFixed(0)}`;
}

{
  const d0 = G.die;
  G.die = by => {
    window.LASTBY = by ? by.n + ' ' + by.lv : 'world';
    d0(by);
  };
}
export async function boss(cls, k, L, specI = 0, n = 5) {
  const D0 = await import('/js/data.js'),
    I = await import('/js/items.js'),
    X = await import('/js/core.js');
  await make('hearthborn', cls, 'Lab', specI);
  const c = G.P,
    m = G.me;
  c.lv = L;
  if (L >= 5) c.spec = D0.SPECS[cls][specI].id;
  for (const s of [...D0.SLOTS, 'main', 'off', 'charm']) {
    if ((s === 'off' && !D0.CLASSES[cls].off) || D0.SLOT_FROM[s] > I.tierOf(L)) continue;
    c.eq[s] = I.makeItem({ slot: s, lv: Math.max(1, L - 1), q: 2, cls });
  }
  for (const o of D0.OATHS) if (L >= o.lv) c.oaths[o.lv] = o.o[0].id;
  G.mods.L.refresh(true);
  let w = 0,
    t = 0,
    hp = 0;
  for (let i = 0; i < n; i++) {
    c.bag.fill(null);
    c.bag[0] = X.consumable('potion', L, 5);
    c.potT = 0;
    m.dead = 0;
    m.st.dead = false;
    m.hp = m.maxHp;
    m.res = D0.CLASSES[cls].res === 'Fury' ? 0 : 100;
    m.cds = {};
    m.buffs.length = 0;
    m.cast = null;
    const u = G.units.find(x => x.mob === k);
    if (u.dead || u.hate.size) {
      u.dead = 0;
      u.st.dead = false;
      u.hp = u.maxHp;
      u.hate.clear();
      u.evade = 0;
      u.pos.copy(u.home);
      u.buffs.length = 0;
      u.rage = 0;
      u.act = null;
    }
    const r = Math.random() * 6;
    tele(u.home.x + Math.cos(r) * 24, u.home.z + Math.sin(r) * 24);
    tick(6);
    const p = m.kit.find(a => a.t === 'pet' && (a.lv || 1) <= L);
    if (p && !G.pets.length) {
      C.use(p, 1);
      tick(40);
    }
    const a = G.time;
    fight(u, 200);
    t += G.time - a;
    if (!m.dead && u.dead) {
      w++;
      hp += m.hp / m.maxHp;
    } else {
      hp -= 0;
      if (m.dead) G.revive(true);
      lastb.push((u.hp / u.maxHp).toFixed(2));
    }
    tick(5);
  }
  return `${cls}${specI} ${k} L${L}: won ${w}/${n} ${(t / n).toFixed(0)}s left ${((hp / Math.max(1, w)) * 100).toFixed(0)}% bossleft ${lastb.splice(0)}`;
}
const lastb = [];

export const brief2 = () =>
  JSON.stringify([
    Object.entries(window.ALL)
      .filter(x => x[0] !== 'end')
      .map(([k, r]) => [
        k,
        r.fail,
        r.lv,
        r.done,
        (r.clock / 60).toFixed(1) + 'h',
        'b' + r.bounties,
        'd' + r.deaths,
        't' + r.travel,
        Object.values(r.lvAt || {}).join(),
        r.errs,
        r.stuck,
        Object.entries(r.by || {})
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5),
        r.log?.filter(x => !/unreach|near\(|DIED|spec/.test(x)),
      ]),
    state().lv,
    state().done,
    state().clock,
    state().errs,
  ]);
// A whole raid: gate to leader, resting between pulls
export async function raid(cls, id, L, specI = 0, n = 2, kill = 1) {
  const D0 = await import('/js/data.js'),
    I = await import('/js/items.js'),
    X = await import('/js/core.js');
  await make('hearthborn', cls, 'Raid', specI);
  const c = G.P,
    m = G.me;
  c.lv = L;
  if (L >= 5) c.spec = D0.SPECS[cls][specI].id;
  for (const s of [...D0.SLOTS, 'main', 'off', 'charm']) {
    if ((s === 'off' && !D0.CLASSES[cls].off) || D0.SLOT_FROM[s] > I.tierOf(L)) continue;
    c.eq[s] = I.makeItem({ slot: s, lv: Math.max(1, L - 1), q: 2, cls });
  }
  for (const o of D0.OATHS) if (L >= o.lv) c.oaths[o.lv] = o.o[0].id;
  G.mods.L.refresh(true);
  const h = TR.HOLD[id],
    out = [];
  for (let i = 0; i < n; i++) {
    c.bag.fill(null);
    c.bag[0] = X.consumable('potion', L, 5);
    c.potT = 0;
    if (m.dead) G.revive(true);
    m.hp = m.maxHp;
    m.res = D0.CLASSES[cls].res === 'Fury' ? 0 : 100;
    m.cds = {};
    m.buffs.length = 0;
    tele(...h.at(0, h.R + 12));
    tick(6);
    const camp = G.units.filter(u => u.kind === 'mob' && u.post);
    for (const u of camp)
      if (Math.hypot(u.home.x - h.x, u.home.z - h.z) < h.R + 14) {
        u.dead = 0;
        u.st.dead = false;
        u.hidden = false;
        u.hp = u.maxHp;
        u.hate.clear();
        u.evade = 0;
        u.buffs.length = 0;
        u.rage = 0;
        u.act = null;
        u.pos.copy(u.home);
        if (u.model) u.model.root.visible = true;
      }
    const L1 = camp.filter(u => Math.hypot(u.home.x - h.x, u.home.z - h.z) < h.R + 14),
      boss = L1.find(u => /^c_/.test(u.mob)),
      t0 = G.time;
    let deaths = 0,
      by = [],
      kills = 0,
      bd = 0,
      bt = 0;
    for (;;) {
      const a =
        L1.filter(u => !u.dead && !u.gone && u !== boss).sort((p, q) => p.dist - q.dist)[0] ||
        (boss.dead ? null : boss);
      if (!a || deaths > 8) break;
      for (
        let k = 0;
        k < 160 && (m.hp < m.maxHp * 0.9 || (D0.CLASSES[cls].res !== 'Fury' && m.res < 80)) && !m.fight;
        k++
      )
        tick(10);
      const p = m.kit.find(x => x.t === 'pet' && (x.lv || 1) <= L);
      if (p && !G.pets.length) {
        C.use(p, 1);
        tick(40);
      }
      const b0 = G.time;
      if (a === boss) {
        c.bag[0] = X.consumable('potion', L, 5);
        c.potT = 0;
      }
      if (a.dist > 32) {
        const d = Math.hypot(a.pos.x - m.pos.x, a.pos.z - m.pos.z),
          f = (d - 24) / d;
        tele(m.pos.x + (a.pos.x - m.pos.x) * f, m.pos.z + (a.pos.z - m.pos.z) * f);
        tick(4);
      }
      if (!U.clearWay(m.pos.x, m.pos.z, a.pos.x, a.pos.z, 0.5, -1)) {
        let bs = null;
        for (let r = 16; r > 4 && !bs; r -= 2)
          for (let q = 0; q < 6.3 && !bs; q += 0.35) {
            const x = a.pos.x + Math.sin(q) * r,
              z = a.pos.z + Math.cos(q) * r;
            if (U.clearWay(x, z, a.pos.x, a.pos.z, 0.5, -1)) bs = [x, z];
          }
        if (bs) {
          tele(...bs);
          tick(3);
        }
      }
      fight(a, 60);
      if (m.dead) {
        deaths++;
        if (a === boss) {
          bd++;
          bt = a.hp / a.maxHp;
        }
        by.push(window.LASTBY);
        G.revive(true);
        tele(...h.at(0, h.R + 12));
        m.hp = m.maxHp;
        m.res = D0.CLASSES[cls].res === 'Fury' ? 0 : 100;
        tick(8);
      } else {
        if (a.dead) kills++;
        if (a === boss) bt = G.time - b0;
      }
      tick(5);
      await sleep(0);
    }
    out.push(
      `kills ${kills}/${L1.length} deaths ${deaths} (leader ${bd}) ${((G.time - t0) / 60).toFixed(1)}min leader ${boss.dead ? 'down in ' + bt.toFixed(0) + 's' : 'alive ' + bt} [${by}]`,
    );
  }
  return `${cls} ${id} L${L}: ` + out.join(' | ');
}
