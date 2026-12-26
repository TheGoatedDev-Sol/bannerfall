// Shared game state, saved characters, and everything derived from level, gear, spec and oaths.
import { CLASSES, RACES, SPECS, OATHS, SLOTS, QUESTS, MOBS, MAX_LEVEL, xpNeed } from './data.js';
import { makeItem, setLook } from './items.js';
import { clamp } from './util.js';

export const G = {
  units: [],
  objs: [],
  P: null,
  me: null,
  target: null,
  time: 0,
  mode: 'boot',
  set: { q: 2, sfx: 0.6, music: 0.4, lock: 1, names: 1, shake: 1, turn: 1, help: 1, fps: 0 },
};
export const GEAR = [...SLOTS, 'main', 'off', 'charm'];
export const BAG = 28;
const KEY = 'bannerfall.v1',
  SKEY = 'bannerfall.settings';
export function loadAll() {
  try {
    const s = JSON.parse(localStorage.getItem(SKEY) || '{}');
    Object.assign(G.set, s);
  } catch {}
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(l) ? l.filter(c => c && RACES[c.race] && CLASSES[c.cls]).map(fix) : [];
  } catch {
    return [];
  }
}
export function storeAll(l) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
    return true;
  } catch {
    return false;
  }
}
export const storeSet = () => {
  try {
    localStorage.setItem(SKEY, JSON.stringify(G.set));
  } catch {}
};
// Bring an older or damaged save up to the current shape
export function fix(c) {
  const d = {
    lv: 1,
    xp: 0,
    coins: 0,
    renown: 0,
    bag: [],
    eq: {},
    quests: {},
    done: {},
    oaths: {},
    hunt: {},
    mile: {},
    ways: { vale: 1 },
    inn: 'vale',
    looks: {},
    tm: {},
    played: 0,
    kills: 0,
    duels: 0,
    rivals: 0,
    body: 0,
    skin: 0,
    hair: 0,
    hairCol: 0,
    eye: 0,
    feat: 0,
    height: 1,
    build: 1,
    seen: {},
    track: [],
    title: '',
  };
  for (const k in d) if (c[k] === undefined || c[k] === null) c[k] = d[k];
  c.lv = clamp(Math.floor(+c.lv) || 1, 1, MAX_LEVEL);
  c.xp = Math.max(0, +c.xp || 0);
  if (!Array.isArray(c.bag)) c.bag = [];
  c.bag = c.bag.slice(0, BAG);
  while (c.bag.length < BAG) c.bag.push(null);
  for (const id in c.quests) if (!id.startsWith('b:') && !QUESTS.some(q => q.id === id)) delete c.quests[id];
  for (const id in c.quests) if (id.startsWith('b:') && !MOBS[id.split(':')[1]]) delete c.quests[id];
  if (!c.bar) c.bar = null;
  return c;
}
export function newChar(o) {
  const c = fix({ ...o, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  const C = CLASSES[c.cls];
  for (const s of ['chest', 'legs', 'feet']) c.eq[s] = makeItem({ slot: s, lv: 1, q: 1, cls: c.cls, rnd: () => 0.5 });
  c.eq.main = makeItem({ slot: 'main', lv: 1, q: 1, cls: c.cls, wtype: C.wep, rnd: () => 0.5 });
  if (C.off) c.eq.off = makeItem({ slot: 'off', lv: 1, q: 1, cls: c.cls, rnd: () => 0.5 });
  c.bag[0] = consumable('potion', 1, 3);
  c.bag[1] = consumable('food', 1, 5);
  c.coins = 20;
  for (const s in c.eq) noteLook(c, c.eq[s]);
  return c;
}
export const lookKey = r => (r.sp ? 's:' + r.sp : r.pv ? 'p:' + r.pv : r.mat + r.t);
export const noteLook = (c, it) => {
  if (it?.ref) (c.looks[it.slot] || (c.looks[it.slot] = {}))[lookKey(it.ref)] = it.ref;
};
const POT = [
    [1, 'Small Healing Draught', 90],
    [7, 'Healing Draught', 220],
    [13, 'Strong Healing Draught', 380],
    [17, 'Grand Healing Draught', 520],
  ],
  FOOD = [
    [1, 'Oat Bread and Honey', 130],
    [7, 'Roast Gamebird', 300],
    [13, 'Kettle Stew', 520],
    [17, 'Ember-Seared Steak', 760],
  ];
export function consumable(kind, lv, n = 1) {
  const T = kind === 'potion' ? POT : FOOD;
  let i = 0;
  T.forEach((t, k) => {
    if (lv >= t[0]) i = k;
  });
  const t = T[i];
  return {
    id: (Date.now() % 1e9) + Math.floor(Math.random() * 1e6),
    kind,
    lv: t[0],
    n: t[1],
    amt: t[2],
    count: n,
    q: 1,
    val: [6, 25, 70, 120][i],
    ico: kind === 'potion' ? 'potion' : 'food',
    bg: kind === 'potion' ? '#8a2a2a' : '#6a5a2a',
    fg: kind === 'potion' ? '#ff7a6a' : '#e8b868',
  };
}
export const junk = (n, lv) => ({
  id: (Date.now() % 1e9) + Math.floor(Math.random() * 1e6),
  kind: 'junk',
  n,
  lv,
  count: 1,
  q: 0,
  val: Math.round(3 + lv * 2.2 + lv * lv * 0.12),
  ico: 'pawbag',
  bg: '#4a4440',
  fg: '#b8a890',
});
// ---- bags -----------------------------------------------------------------------------------
export function addItem(c, it) {
  if (it.count)
    for (const b of c.bag)
      if (b && b.kind === it.kind && b.n === it.n && b.count < 20) {
        const k = Math.min(20 - b.count, it.count);
        b.count += k;
        it.count -= k;
        if (!it.count) return true;
      }
  const i = c.bag.indexOf(null);
  if (i < 0) return false;
  c.bag[i] = it;
  return true;
}
export const freeSlots = c => c.bag.filter(b => !b).length;
export const countItem = (c, kind) => c.bag.reduce((a, b) => a + (b && b.kind === kind ? b.count : 0), 0);
export const canWear = (c, it) =>
  it &&
  !it.kind &&
  it.lv <= c.lv &&
  (it.slot === 'charm' ||
    (it.slot === 'main'
      ? [CLASSES[c.cls].wep, CLASSES[c.cls].alt].includes(it.w)
      : it.slot === 'off'
        ? CLASSES[c.cls].off === it.w
        : it.mat === CLASSES[c.cls].mat));
// ---- appearance -------------------------------------------------------------------------------
export function lookOf(c) {
  const gear = {};
  for (const s of SLOTS) {
    const it = c.eq[s];
    if (!it || c.tm[s] === 'hide') continue;
    gear[s] = c.tm[s] || it.ref;
  }
  return {
    race: c.race,
    body: c.body,
    skin: c.skin,
    hair: c.hair,
    hairCol: c.hairCol,
    eye: c.eye,
    feat: c.feat,
    height: c.height,
    build: c.build,
    gear,
  };
}
export const wepOf = c => [
  c.eq.main && { w: c.eq.main.w, t: c.eq.main.t },
  c.eq.off && { w: c.eq.off.w, t: c.eq.off.t },
];
// ---- numbers --------------------------------------------------------------------------------------
export const specOf = c => c.spec && SPECS[c.cls].find(s => s.id === c.spec);
export const hasOath = (c, id) => Object.values(c.oaths).includes(id);
export function stats(c) {
  const C = CLASSES[c.cls],
    R = RACES[c.race],
    L = c.lv,
    s = { might: 0, agility: 0, intellect: 0, stamina: 0, crit: 0 };
  let ar = 0,
    wd = 0;
  for (const k of GEAR) {
    const it = c.eq[k];
    if (!it) continue;
    for (const q in it.st) s[q] = (s[q] || 0) + it.st[q];
    ar += it.ar || 0;
    wd += it.dmg || 0;
  }
  const sp = specOf(c),
    m = {
      hp: 0,
      dmg: 0,
      dr: 0,
      crit: 0,
      haste: 0,
      speed: 0,
      dodge: 0,
      heal: 0,
      armor: 0,
      cost: 0,
      pet: 0,
      regen: 0,
      ...{},
    };
  const add = o => {
    for (const k in o) m[k] = (m[k] || 0) + o[k];
  };
  if (sp) add(sp.mods);
  m.hp += C.hp || 0;
  m.dmg += C.dmg || 0;
  const p = R.passive;
  add({
    hp: p.hp || 0,
    armor: p.armor || 0,
    crit: p.crit || 0,
    dodge: p.dodge || 0,
    dmg: p.power || 0,
    regen: p.regen || 0,
  });
  if (hasOath(c, 'iron')) m.hp += 0.1;
  if (hasOath(c, 'ember')) m.dmg += 0.06;
  if (hasOath(c, 'road')) m.speed += 0.1;
  if (hasOath(c, 'quiet')) m.cost += 0.2;
  if (hasOath(c, 'swift')) m.haste += 0.08;
  const prim = 10 + 2 * L + (s[C.stat] || 0),
    stam = 8 + L + s.stamina,
    armor = ar * (1 + m.armor),
    wep = wd || 2 + L * 0.4;
  const hp = Math.round((70 + 14 * L + stam * 6) * (1 + m.hp));
  return {
    prim,
    stam,
    armor: Math.round(armor),
    dr: armor / (armor + 60 + 27 * L),
    hp,
    crit: 0.05 + m.crit + s.crit / (30 + 7 * L),
    critR: s.crit,
    dodge: 0.03 + m.dodge,
    base: wep + prim * 0.4,
    wep,
    haste: m.haste,
    speed: m.speed,
    heal: m.heal,
    dmg: m.dmg,
    drm: m.dr,
    cost: m.cost,
    pet: m.pet,
    regen: m.regen,
    raw: s,
  };
}
export const mobHp = L => 44 + 36 * L,
  TUNE = { hit: 2.2, mp: 1.2, rest: 2.8 }, // creature strength, mana a second in a fight and out of one
  hitBase = L => 4.7 + 1.78 * L,
  mobHit = L => hitBase(L) * (1 + (TUNE.hit - 1) * Math.min(1, 0.125 + L * 0.0875)); // the first ten levels build up to it
// Ability list with spec changes applied
export function kit(c) {
  const C = CLASSES[c.cls],
    sp = specOf(c),
    l = C.ab.map(a => {
      const b = sp?.boost?.[a.id];
      if (!b) return a;
      const n = { ...a };
      for (const k in b) n[k] = k === 'cd' && b[k] === 0 ? 0 : (a[k] || 0) * b[k];
      return n;
    });
  if (sp) l.push({ ...sp.sig, lv: 5, sig: 1 });
  l.push({
    cost: 0,
    fx: {
      hearthborn: 'holy',
      thornkin: 'nature',
      grundel: 'steel',
      skarrow: 'wind',
      brannoc: 'quake',
      veilborn: 'shadow',
    }[c.race],
    lv: 1,
    ...RACES[c.race].active,
    racial: 1,
  });
  return l;
}
export const oathsDue = c => OATHS.filter(o => c.lv >= o.lv && !c.oaths[o.lv]);
export const need = c => xpNeed(c.lv);
export { setLook };
