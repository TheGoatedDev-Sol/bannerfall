// Quests, loot, shops, levelling, hunting ledger, specs and oaths: everything that changes your character.
import {
  G,
  addItem,
  canWear,
  consumable,
  countItem,
  freeSlots,
  junk,
  kit,
  lookOf,
  need,
  noteLook,
  stats,
  storeAll,
  wepOf,
  GEAR,
  specOf,
  oathsDue,
} from './core.js';
import {
  CLASSES,
  MOBS,
  NPCS,
  OBJ,
  OATHS,
  QUESTS,
  SLOTS,
  SLOT_FROM,
  ZONES,
  ZI,
  HOLDS,
  MAX_LEVEL,
  mobXp,
  questXp,
} from './data.js';
import { makeItem, score, tierOf, coins } from './items.js';
import { RNG, hashStr, clamp } from './util.js';
import * as A from './audio.js';

export const Q = Object.fromEntries(QUESTS.map(q => [q.id, q])),
  NPCN = Object.fromEntries(NPCS.map(n => [n[0], n]));
const say = (t, k) => G.ui?.say(t, k),
  P = () => G.P;
// ---- saving ------------------------------------------------------------------------------------------
export function save(now) {
  const c = P(),
    m = G.me;
  if (!c || !m) return;
  c.pos = [m.pos.x, m.pos.z, m.ry];
  if (G.duel) c.pos = G.duel.back;
  c.hp = m.dead ? 1 : m.hp / m.maxHp;
  c.res = m.res;
  c.when = Date.now();
  const i = G.chars.findIndex(x => x.id === c.id);
  if (i >= 0) G.chars[i] = c;
  else G.chars.push(c);
  if (!storeAll(G.chars) && !G.warned) {
    G.warned = 1;
    say('This browser is not letting the game save. Progress will be lost when you close the page.', 'bad');
  }
  G.net?.cloud?.(now);
}
export function refresh(full) {
  // after gear, spec or level changes
  const m = G.me,
    c = P(),
    f = m.maxHp ? m.hp / m.maxHp : 1;
  m.T = stats(c);
  m.maxHp = m.T.hp;
  m.hp = clamp(full ? m.maxHp : Math.round(f * m.maxHp), 1, m.maxHp);
  m.lv = c.lv;
  m.kit = kit(c);
  G.ui?.unit();
  G.ui?.bar(true);
  G.ui?.redraw();
}
export function relook() {
  const m = G.me,
    w = wepOf(P());
  m.model.setLook(lookOf(P()));
  m.model.setWeapons(w[0], w[1]);
  G.ui?.portrait(m, true);
  G.net?.look?.();
}
// ---- quests ----------------------------------------------------------------------------------------------
export const isB = id => id.startsWith('b:');
export function quest(id) {
  if (!isB(id)) return Q[id];
  const [, k, n, lv] = id.split(':'),
    m = MOBS[k];
  if (OBJ[k]) {
    const [w, z] = k.split('_'),
      T = {
        herb: [
          'Gathering: ',
          `The apothecaries are short of ${OBJ[k].n}, and the season is short too. ${n} good plants, roots and all.`,
        ],
        banner: [
          'Burning: ',
          `Somebody has been putting old war banners up again. ${n} are to come down, by fire, so that they stay down.`,
        ],
        crate: [
          'Salvage: ',
          `A supply train was lost in this country. ${n} crates are still out there. Bring back what the weather has left.`,
        ],
      }[w];
    return {
      id,
      z,
      lv: +lv,
      by: 'board',
      n: T[0] + OBJ[k].n,
      goal: { use: [k, +n] },
      txt: T[1] + '\n\nPaid on return, by any people, to any people.',
      done: 'The contract is stamped and paid.',
      bounty: 1,
    };
  }
  return {
    id,
    z: m.z,
    lv: +lv,
    by: 'board',
    n: 'Contract: ' + m.n,
    goal: { kill: [k, +n] },
    txt: `Wanted: ${n} of the beasts known as ${m.n}. ${m.passive ? 'They will run. Head them off.' : m.neutral ? 'They mind their own business until struck, and then they mind yours.' : 'They will come to you.'}\n\nPaid on proof, by any people, to any people.`,
    done: 'The contract is stamped and paid.',
    bounty: 1,
  };
}
export function goalOf(q) {
  const g = q.goal,
    st = P()?.quests[q.id] || { n: 0 };
  let need = 1,
    label = '';
  if (g.kill) {
    need = g.kill[1];
    label = MOBS[g.kill[0]].n + ' slain';
  } else if (g.drop) {
    need = g.drop[2];
    label = g.drop[1];
  } else if (g.use) {
    need = g.use[1];
    label = OBJ[g.use[0]].v + ': ' + OBJ[g.use[0]].n;
  } else if (g.go) {
    label = 'Scout ' + g.go[0];
  } else if (g.talk) {
    need = 0;
    label = 'Speak with ' + NPCN[g.talk][1];
  } else if (g.beacon) {
    need = g.beacon;
    label = 'Beacons lit';
  } else if (g.rival) {
    need = g.rival;
    label = 'Rivals defeated';
  } else if (g.duel) {
    need = g.duel;
    label = 'Ring fights won';
  }
  return { have: Math.min(st.n, need), need, label, ready: st.n >= need };
}
export const ender = q => q.goal.talk || q.by;
export const needLv = q => {
  const g = q.goal,
    m = MOBS[(g.kill || g.drop)?.[0]];
  return Math.max(1, m?.boss || m?.named || g.duel || g.rival || g.beacon ? q.lv : m?.tough ? q.lv - 1 : q.lv - 2);
}; // ordinary work can be taken two levels early
export const canTake = q => {
  const c = P();
  return !c.done[q.id] && !c.quests[q.id] && c.lv >= needLv(q) && (!q.pre || c.done[q.pre]);
};
export const offers = npc => QUESTS.filter(q => q.by === npc && canTake(q));
export const later = npc => {
  const c = P();
  return QUESTS.filter(
    q =>
      q.by === npc &&
      !c.done[q.id] &&
      !c.quests[q.id] &&
      (!q.pre || c.done[q.pre]) &&
      needLv(q) > c.lv &&
      needLv(q) <= c.lv + 2,
  );
};
export const turnins = npc =>
  Object.keys(P().quests)
    .map(quest)
    .filter(q => (npc === 'board' ? q.bounty : !q.bounty && ender(q) === npc));
export function mark(npc) {
  const t = turnins(npc);
  if (t.some(q => goalOf(q).ready)) return '?';
  if (npc === 'board') return '';
  if (offers(npc).length) return '!';
  if (t.length) return 'g?';
  if (later(npc).length) return 'g!';
  return '';
}
export function reward(q) {
  const c = P(),
    sc = q.lv < c.lv - 5 ? 0.3 : 1,
    r = {
      xp: c.lv >= MAX_LEVEL ? 0 : Math.round(questXp(q.lv) * (q.bounty ? 1 : q.q === 3 ? 1.6 : 1) * sc),
      coins: Math.round((14 + q.lv * q.lv * 2.6 + q.lv * 12) * (q.q === 3 ? 2.5 : 1)),
      renown: q.z === 'field' ? 60 : 0,
    };
  if (q.slot) {
    const s = q.slot === 'off' && !CLASSES[c.cls].off ? 'charm' : q.slot,
      rnd = RNG(hashStr(q.id + c.id));
    r.item = makeItem({
      slot: s,
      lv: Math.min(20, q.lv + (q.q === 3 ? 1 : 0)),
      q: q.q || 2,
      cls: c.cls,
      wtype: s === 'main' ? CLASSES[c.cls].wep : null,
      rnd,
    });
  }
  return r;
}
export function accept(id) {
  const c = P(),
    q = quest(id);
  if (Object.keys(c.quests).length >= 25) {
    G.ui.err('Your quest log is full.');
    return false;
  }
  if (!q.bounty && !canTake(q)) return false;
  if (c.quests[id]) return false;
  c.quests[id] = { n: 0 };
  if (c.track.length < 6) c.track.push(id);
  say('Quest accepted: ' + q.n, 'quest');
  A.play('quest');
  if (goalOf(q).ready && !q.goal.talk) say(q.n + ' (Complete)', 'quest');
  G.questsChanged();
  save();
  return true;
}
export function abandon(id) {
  const c = P();
  delete c.quests[id];
  c.track = c.track.filter(x => x !== id);
  say('Quest abandoned: ' + quest(id).n, 'quest');
  G.questsChanged();
  save();
}
export function progress(kind, key, n = 1) {
  const c = P();
  let ch = 0;
  for (const id in c.quests) {
    const q = quest(id),
      g = q.goal[kind];
    if (g === undefined) continue;
    const st = c.quests[id];
    if (kind === 'go' ? id !== key : Array.isArray(g) && g[0] !== key) continue;
    const G0 = goalOf(q);
    if (G0.ready) continue;
    if (kind === 'drop' && Math.random() > 0.72) continue;
    st.n += n;
    ch = 1;
    const g1 = goalOf(q);
    say(`${g1.label}: ${g1.have}/${g1.need}`, 'prog');
    G.ui.err(`${g1.label}: ${g1.have}/${g1.need}`, 1);
    if (g1.ready) {
      A.play('done', 0.5);
      say(q.n + ' (Complete)', 'quest');
    }
  }
  if (ch) G.questsChanged();
  return ch;
}
export function turnin(id) {
  const c = P(),
    q = quest(id);
  if (!c.quests[id] || !goalOf(q).ready) return false;
  const r = reward(q);
  if (r.item && !freeSlots(c)) {
    G.ui.err('Your bags are full. Make room for the reward first.');
    return false;
  }
  delete c.quests[id];
  c.track = c.track.filter(x => x !== id);
  for (const k in c.quests) if (c.track.length < 6 && !c.track.includes(k) && !c.quests[k].h) c.track.push(k);
  if (q.bounty) {
    c.bounties = (c.bounties || 0) + 1;
    if (c.bounties % 5 === 0) {
      const s = GEAR[Math.floor(Math.random() * GEAR.length)],
        lv = Math.min(20, c.lv);
      say("Five contracts paid. The board owes you a hunter's share.", 'level');
      gain(
        makeItem({
          slot: (s === 'off' && !CLASSES[c.cls].off) || SLOT_FROM[s] > tierOf(lv) ? 'chest' : s,
          lv,
          q: 3,
          cls: c.cls,
        }),
      );
    }
  } else c.done[id] = 1;
  A.play('done');
  say('Quest complete: ' + q.n, 'quest');
  money(r.coins);
  if (r.item) gain(r.item);
  if (r.renown) renown(r.renown);
  xp(r.xp, 1);
  G.questsChanged();
  save(1);
  return true;
}
// three contracts on each town's board; a new set whenever you finish them or gain a level
export function contracts(z) {
  const c = P(),
    r = RNG(hashStr(z + c.lv + ':' + (c.bounties || 0) + c.id)),
    zl = ZONES[ZI[z]].lv,
    pool = Object.keys(MOBS).filter(
      k => MOBS[k].z === z && !MOBS[k].boss && !MOBS[k].named && MOBS[k].lv[0] <= c.lv + 1,
    ),
    out = [];
  while (pool.length && out.length < 3) {
    const k = pool.splice(Math.floor(r() * pool.length), 1)[0],
      m = MOBS[k];
    if (Object.keys(c.quests).some(x => x.startsWith('b:' + k + ':'))) continue;
    const tot = m.at.reduce((a, b) => a + b[3], 0);
    out.push(
      `b:${k}:${m.tough ? 5 : Math.min(tot + 2, r.int(9, 13))}:${clamp(m.lv[1], zl[0], Math.max(zl[0], Math.min(zl[1], c.lv + 1)))}`,
    );
  }
  const w = ['herb', 'banner', 'crate'][(c.bounties || 0) % 3] + '_' + z;
  if (OBJ[w] && zl[0] <= c.lv + 1 && !Object.keys(c.quests).some(x => x.startsWith('b:' + w + ':')))
    out.push(`b:${w}:${r.int(6, 8)}:${clamp(c.lv, zl[0], zl[1])}`);
  return out;
}
// ---- levelling -----------------------------------------------------------------------------------------------
export function xp(n, quiet) {
  const c = P();
  if (c.lv >= MAX_LEVEL || !(n > 0)) return;
  n = Math.round(n);
  c.xp += n;
  G.ui.float(G.me, `+${n} XP`, '#c48aff');
  say(`You gain ${n} experience.`, 'xp');
  let up = 0;
  while (c.lv < MAX_LEVEL && c.xp >= need(c)) {
    c.xp -= need(c);
    c.lv++;
    up++;
  }
  if (c.lv >= MAX_LEVEL) c.xp = 0;
  if (up) {
    refresh(true);
    G.me.res = CLASSES[c.cls].res === 'Fury' ? G.me.res : 100;
    A.play('level');
    G.levelFx();
    const l = [];
    for (const a of G.me.kit) if (a.lv > c.lv - up && a.lv <= c.lv && !a.racial) l.push(a);
    G.ui.levelUp(c.lv, l);
    say(`Welcome to level ${c.lv}!`, 'level');
    for (const a of l) say(`New ability: ${a.n}`, 'level');
    if (c.lv >= 5 && !c.spec) say('You can choose a specialisation. Press N.', 'level');
    if (oathsDue(c).length) say('An oath is waiting to be sworn. Press N.', 'level');
    if (c.lv >= 20 && c.lv - up < 20)
      say('You have earned your mount. Press R to ride, 30% faster than on foot.', 'level');
    G.questsChanged();
    save(1);
  }
  G.ui.xp();
}
export const money = n => {
  if (!n) return;
  P().coins += n;
  if (n > 0) {
    say('You receive ' + coins(n), 'loot');
    A.play('coin', 0.6);
    G.ui.float(
      G.me,
      '+' +
        (n >= 10000 ? Math.floor(n / 10000) + 'g ' : '') +
        (n >= 100 ? (Math.floor(n / 100) % 100) + 's ' : '') +
        (n % 100) +
        'c',
      '#ffd75a',
    );
  }
  G.ui?.redraw();
};
export const renown = n => {
  P().renown += n;
  say(`You gain ${n} renown.`, 'renown');
};
export function gain(it, quiet) {
  const ok = addItem(P(), it);
  if (!ok) {
    G.ui.err('Your bags are full.');
    return false;
  }
  if (!quiet) {
    say('You receive ' + G.ui.link(it), 'loot');
    G.ui.toast(it);
  }
  G.ui?.redraw();
  return true;
}
// ---- the kill: experience, ledger, loot --------------------------------------------------------------------------
export const MILE = [10, 25, 50, 100],
  RANK = ['', 'Tracker', 'Hunter', 'Stalker', 'Master'];
const beaten = {}; // real players: full reward once every ten minutes for each name, and none for the far weaker
export function killed(u) {
  if (u.kind === 'peer') {
    const c = P(),
      t = Date.now();
    say('You defeated ' + u.n + '.', 'level');
    if (u.lv < c.lv - 4 || t - (beaten[u.n] || 0) < 6e5) return;
    beaten[u.n] = t;
    c.rivals++;
    renown(Math.round(25 + u.lv * 2));
    progress('rival');
    xp(mobXp(u.lv) * 2.5);
    return;
  }
  const c = P();
  if (u.kind === 'rival') {
    c.rivals++;
    const k = Math.round(25 + u.lv * 2);
    renown(k);
    progress('rival');
    xp(mobXp(u.lv) * 2.5);
    u.lootable = null;
    money(Math.round(20 + u.lv * 12));
    return;
  }
  if (u.kind !== 'mob') return;
  const m = u.m,
    d = u.lv - c.lv;
  c.kills++;
  if (!u.summon) {
    c.hunt[u.mob] = (c.hunt[u.mob] || 0) + 1;
    const i = MILE.indexOf(c.hunt[u.mob]);
    if (i >= 0 && !m.boss) {
      say(`${RANK[i + 1]} of ${m.n}: ${MILE[i]} taken.`, 'level');
      G.ui.banner(`${m.n}: ${RANK[i + 1]}`, `${MILE[i]} entered in your hunting ledger`);
      A.play('done');
      xp(questXp(Math.min(c.lv, m.lv[1])) * [0.35, 0.6, 0.9, 1.4][i]);
      money(Math.round((10 + m.lv[1] * 14) * (i + 1)));
      c.mile[u.mob] = i + 1;
    }
  }
  if (d > -6)
    xp(
      mobXp(u.lv) *
        (1 + Math.max(-0.8, Math.min(0.25, d * 0.05 * (d < 0 ? 2 : 1)))) *
        (m.boss ? 6 : m.tough || (u.summon ? 0.2 : 1)),
    );
  progress('kill', u.mob);
  progress('drop', u.mob);
  if (u.summon) return;
  const L = { coins: 0, items: [] },
    R = Math.random;
  const C0 = purse(u.lv);
  if (m.m === 'man') L.coins = Math.round(C0 * (m.gold || 1) * (0.6 + R() * 0.8));
  else if (!m.boss && R() < (m.passive ? 0.05 : 0.09)) {
    L.coins = Math.round(C0 * (1 + R()));
    L.odd = 1;
  }
  if (m.boss) L.coins = 150 + u.lv * u.lv * 9;
  if (R() < (m.boss || m.cap ? 1 : 0.6)) L.items.push(junk(m.loot, u.lv * (m.boss ? 2 : 1)));
  const it = (q, lv) => {
      const s = GEAR[Math.floor(R() * GEAR.length)];
      if ((s === 'off' && !CLASSES[c.cls].off) || SLOT_FROM[s] > tierOf(lv))
        return makeItem({ slot: ['chest', 'legs', 'feet', 'hands', 'waist'][Math.floor(R() * 5)], lv, q, cls: c.cls });
      return makeItem({ slot: s, lv, q, cls: c.cls });
    },
    lv = clamp(u.lv, 1, 20);
  if (m.boss) {
    L.items.push(it(3, lv), it(lv >= 20 ? 4 : 3, lv));
    if (m.boss > 1) L.items.push(specialPiece(c));
  } else if (m.cap) L.items.push(it(R() < 0.45 ? 3 : 2, lv));
  else if (m.named && R() < 0.5) L.items.push(it(3, lv));
  else if (R() < (m.tough ? 0.3 : 0.1)) L.items.push(it(R() < 0.1 ? 3 : R() < 0.5 ? 2 : 1, lv));
  else if (R() < 0.04) L.items.push(it(0, lv));
  if (R() < 0.05) L.items.push(consumable('potion', lv));
  u.loot = L;
  u.lootable = L.coins || L.items.length ? 1 : null;
}
// what an ordinary person of that level has in their pockets, in copper
export const purse = L => 7 + L * 5 + L * L * 0.3;
// strongboxes in the goblin and thug dens: yours again after a quarter of an hour
export const BOX_T = 9e5,
  boxLeft = z => Math.max(0, (P()?.box?.[z] || 0) + BOX_T - Date.now());
export function openBox(z) {
  const c = P(),
    h = HOLDS[z],
    lv = clamp(h.lv, 1, 20),
    R = Math.random;
  if (boxLeft(z)) return false;
  if (freeSlots(c) < 2) {
    G.ui.err('Make room in your bags first.');
    return false;
  }
  (c.box ??= {})[z] = Date.now();
  money(Math.round(purse(lv) * (5.5 + R() * 3)));
  const tr = junk(h.trove[Math.floor(R() * h.trove.length)], lv);
  tr.val = Math.round(tr.val * 2.5);
  gain(tr);
  const s = GEAR[Math.floor(R() * GEAR.length)],
    ok = !((s === 'off' && !CLASSES[c.cls].off) || SLOT_FROM[s] > tierOf(lv));
  gain(makeItem({ slot: ok ? s : 'legs', lv, q: R() < 0.22 ? 3 : 2, cls: c.cls }));
  if (R() < 0.5 && freeSlots(c)) gain(consumable('potion', lv, 2));
  save();
  return true;
}
function specialPiece(c) {
  const have = c.looks || {},
    k = 's:' + c.cls,
    miss = SLOTS.filter(s => !have[s]?.[k]),
    s = (miss.length ? miss : SLOTS)[Math.floor(Math.random() * (miss.length || SLOTS.length))];
  return makeItem({ slot: s, lv: 20, q: 4, cls: c.cls, ref: { sp: c.cls } });
}
export function loot(u) {
  const L = u.loot;
  if (!u.lootable || !L) return false;
  if (L.coins) {
    if (L.odd) say("It had swallowed somebody's purse.", 'sys');
    money(L.coins);
    L.coins = 0;
  }
  A.play('loot');
  while (L.items.length) {
    if (!gain(L.items[0])) return false;
    L.items.shift();
  }
  u.lootable = null;
  u.loot = null;
  u.dead = Math.max(u.dead, 12.5);
  save();
  return true;
}
// ---- bags and gear -------------------------------------------------------------------------------------------------
export function equip(i) {
  const c = P(),
    it = c.bag[i];
  if (!it) return;
  if (it.kind) return useItem(i);
  if (!canWear(c, it)) {
    G.ui.err(it.lv > c.lv ? `Requires level ${it.lv}.` : 'You cannot wear that.');
    return;
  }
  if (G.me.combat && !['main', 'off'].includes(it.slot)) {
    G.ui.err('You cannot change armour in combat.');
    return;
  }
  const old = c.eq[it.slot] || null;
  c.eq[it.slot] = it;
  c.bag[i] = old;
  noteLook(c, it);
  A.play('equip');
  relook();
  refresh();
  save();
}
export function unequip(s) {
  const c = P();
  if (!c.eq[s]) return;
  if (G.me.combat) {
    G.ui.err('You cannot change gear in combat.');
    return;
  }
  const i = c.bag.indexOf(null);
  if (i < 0) {
    G.ui.err('Your bags are full.');
    return;
  }
  c.bag[i] = c.eq[s];
  delete c.eq[s];
  A.play('equip');
  relook();
  refresh();
  save();
}
export function useItem(i) {
  const c = P(),
    it = c.bag[i],
    m = G.me;
  if (!it) return;
  if (m.dead) return;
  if (it.kind === 'potion') {
    if ((c.potT || 0) > G.time) {
      G.ui.err('Potions are not ready yet.');
      return;
    }
    if (m.hp >= m.maxHp && !(CLASSES[P().cls].res === 'Mana' && m.res < 90)) {
      G.ui.err('You are already at full health.');
      return;
    }
    c.potT = G.time + 60;
    G.heal(it.amt);
    if (CLASSES[P().cls].res === 'Mana') m.res = Math.min(100, m.res + 20);
    G.fx.column(m.pos, 'blood', 3, 24);
    A.play('heal');
  } else if (it.kind === 'food') {
    if (m.combat) {
      G.ui.err('You cannot eat while fighting.');
      return;
    }
    if (m.moving || m.mount || m.swim) {
      G.ui.err('You need to stand still to eat.');
      return;
    }
    m.sit = 1;
    m.eat = {
      r: (it.amt / 15) * (m.maxHp / Math.max(m.maxHp, it.amt * 1.2) < 1 ? 1 : m.maxHp / (it.amt * 1.2)),
      t: 15,
    };
    G.buff({ id: 'eat', n: 'Eating', dur: 15, ico: 'food', col: '#c89a4a' });
    A.play('ui');
  } else return;
  if (--it.count <= 0) c.bag[i] = null;
  G.ui.redraw();
  G.ui.bar();
}
export const quick = kind => {
  const i = P().bag.findIndex(b => b && b.kind === kind);
  if (i < 0) G.ui.err(kind === 'potion' ? 'You have no potions.' : 'You have no food.');
  else useItem(i);
};
export function best() {
  const c = P();
  let n = 0;
  for (let i = 0; i < c.bag.length; i++) {
    const it = c.bag[i];
    if (canWear(c, it) && score(it) > score(c.eq[it.slot]) + 0.5) {
      equip(i);
      n++;
    }
  }
  if (!n) G.ui.err('You are already wearing your best.');
}
export function sort() {
  const c = P(),
    o = { potion: 0, food: 1, junk: 9 },
    l = c.bag
      .filter(Boolean)
      .sort((a, b) => (a.kind ? o[a.kind] : 5) - (b.kind ? o[b.kind] : 5) || b.q - a.q || b.lv - a.lv);
  c.bag = [...l, ...Array(c.bag.length - l.length).fill(null)];
  G.ui.redraw();
}
export function setTm(s, ref) {
  const c = P();
  if (ref) c.tm[s] = ref;
  else delete c.tm[s];
  A.play('equip', 0.6);
  relook();
  G.ui.redraw();
  save();
}
// ---- shops --------------------------------------------------------------------------------------------------------------
export function stock(role, z) {
  const c = P(),
    r = RNG(hashStr(role + z + c.cls)),
    ZL = z === 'field' ? [c.lv, c.lv] : ZONES[ZI[z]].lv,
    L = clamp(c.lv, ZL[0], ZL[1]);
  if (/goods|inn/.test(role))
    return [consumable('potion', L, 5), consumable('food', L, 5), ...(L > 7 ? [consumable('potion', L - 6, 5)] : [])];
  if (role === 'renown') {
    const m = CLASSES[c.cls].mat;
    return SLOTS.map((s, i) => ({
      ...makeItem({ slot: s, lv: 20, q: 3, cls: c.cls, ref: { pv: m }, rnd: RNG(400 + i) }),
      ren: { chest: 900, legs: 800, head: 800, shoulder: 700 }[s] || 500,
    })).concat([{ ...makeItem({ slot: 'charm', lv: Math.min(20, c.lv), q: 3, cls: c.cls, rnd: RNG(77) }), ren: 250 }]);
  }
  const out = [];
  if (role === 'armour')
    for (const lv of new Set([Math.max(ZL[0], L - 1), L]))
      for (const s of SLOTS) {
        if (SLOT_FROM[s] > tierOf(lv)) continue;
        out.push(makeItem({ slot: s, lv, q: lv === L ? 2 : 1, cls: c.cls, rnd: r }));
      }
  else if (role === 'weapons')
    for (const lv of new Set([Math.max(ZL[0], L - 2), L])) {
      const C = CLASSES[c.cls];
      for (const w of [C.wep, C.alt].filter(Boolean))
        out.push(makeItem({ slot: 'main', lv, q: lv === L ? 2 : 1, cls: c.cls, wtype: w, rnd: r }));
      if (C.off) out.push(makeItem({ slot: 'off', lv, q: lv === L ? 2 : 1, cls: c.cls, rnd: r }));
      out.push(makeItem({ slot: 'charm', lv, q: 2, cls: c.cls, rnd: r }));
    }
  return out;
}
export const price = it => Math.round(it.val * (it.kind ? 1 : 4 + Math.max(0, (it.lv || 1) - 3) * 0.6));
export function buy(it) {
  const c = P();
  if (it.ren) {
    if (c.renown < it.ren) {
      G.ui.err('Not enough renown.');
      return;
    }
    if (!freeSlots(c)) {
      G.ui.err('Your bags are full.');
      return;
    }
    c.renown -= it.ren;
    const n = { ...it, id: Date.now() % 1e9 };
    delete n.ren;
    gain(n);
  } else {
    const n = it.count || 1,
      p = price(it) * n;
    if (c.coins < p) {
      G.ui.err('You cannot afford that.');
      return;
    }
    const x = { ...it, st: it.st && { ...it.st }, id: (Date.now() % 1e9) + Math.floor(Math.random() * 999) };
    if (!freeSlots(c) && !(it.kind && c.bag.some(b => b?.n === it.n && b.count + n <= 20))) {
      G.ui.err('Your bags are full.');
      return;
    }
    c.coins -= p;
    gain(x);
    A.play('coin');
  }
  G.ui.redraw();
  G.ui.bar();
  save();
}
export function sell(i) {
  const c = P(),
    it = c.bag[i];
  if (!it) return;
  c.bag[i] = null;
  const v = it.kind && it.kind !== 'junk' ? Math.round(it.val * 0.25) * it.count : it.val * (it.count || 1);
  (G.buyback = G.buyback || []).unshift({ it, v });
  G.buyback.length = Math.min(6, G.buyback.length);
  money(Math.max(1, v));
  save();
}
export function buyBack(k) {
  const b = G.buyback?.[k],
    c = P();
  if (!b) return;
  if (c.coins < b.v) {
    G.ui.err('You cannot afford that.');
    return;
  }
  if (gain(b.it, 1)) {
    c.coins -= b.v;
    G.buyback.splice(k, 1);
  }
  G.ui.redraw();
}
export function sellJunk() {
  const c = P();
  let n = 0;
  for (let i = 0; i < c.bag.length; i++)
    if (c.bag[i] && c.bag[i].q === 0) {
      const it = c.bag[i];
      c.bag[i] = null;
      n += it.val * (it.count || 1);
    }
  if (n) money(n);
  else G.ui.err('You have no grey items to sell.');
  G.ui.redraw();
}
// ---- spec, oaths, travel ------------------------------------------------------------------------------------------------------
export function setSpec(id) {
  const c = P();
  if (c.lv < 5) {
    G.ui.err('Specialisations open at level 5.');
    return;
  }
  if (G.me.combat) {
    G.ui.err('You cannot do that in combat.');
    return;
  }
  c.spec = id;
  for (const p of [...(G.pets || [])]) p.life = 0;
  refresh();
  G.bars();
  G.fx.column(G.me.pos, 'arcane', 4, 50);
  A.play('level', 0.5);
  say(`You are now a ${specOf(c).n} ${CLASSES[c.cls].n}.`, 'level');
  save();
}
export function setOath(lv, id) {
  const c = P();
  if (c.lv < lv) {
    G.ui.err(`Opens at level ${lv}.`);
    return;
  }
  if (G.me.combat) {
    G.ui.err('You cannot do that in combat.');
    return;
  }
  c.oaths[lv] = id;
  refresh();
  G.fx.column(G.me.pos, 'holy', 4, 50);
  A.play('holy');
  say('Sworn: ' + OATHS.find(o => o.lv === lv).o.find(o => o.id === id).n, 'level');
  save();
}
export { score, coins, canWear, price as cost, countItem };
