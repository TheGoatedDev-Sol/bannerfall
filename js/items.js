// Item creation, stats and prices.
import {
  ARMOUR,
  SPECIAL,
  PVPSET,
  PIECE,
  HELM_N,
  SLOT_FROM,
  TIER_LV,
  WEAPON_TIERS,
  WEAPON_N,
  CLASSES,
  ITEM_WORDS,
  SLOTS,
  QUAL,
} from './data.js';
export const tierOf = L => {
  let t = 0;
  TIER_LV.forEach((v, i) => {
    if (L >= v) t = i;
  });
  return t;
};
const W = {
  head: 0.9,
  shoulder: 0.75,
  back: 0.55,
  chest: 1.15,
  hands: 0.65,
  waist: 0.6,
  legs: 1,
  feet: 0.65,
  main: 1.25,
  off: 0.7,
  charm: 0.7,
};
const ARM = { cloth: 0.5, leather: 0.85, mail: 1.25, plate: 1.7 };
let uid = Date.now() % 1e9;
export function setLook(ref) {
  // ref: {mat,t} | {sp:cls} | {pv:mat}
  const r = ref.sp ? SPECIAL[ref.sp] : ref.pv ? PVPSET[ref.pv] : null;
  if (r)
    return {
      name: r[0],
      mat: r[1],
      c1: r[2],
      c2: r[3],
      c3: r[4],
      sh: r[5],
      he: r[6],
      ch: r[7],
      gl: r[8] || 0,
      t: 9,
      sp: 1,
    };
  const a = ARMOUR[ref.mat][ref.t];
  return {
    name: a[0],
    mat: ref.mat,
    c1: a[1],
    c2: a[2],
    c3: a[3],
    sh: a[4],
    he: a[5],
    ch: a[6],
    gl: a[7] || 0,
    t: ref.t,
  };
}
export const weaponAvg = L => 5 + 1.15 * L;
export function makeItem({ slot, lv, q = 2, cls, mat, ref, rnd = Math.random, wtype }) {
  const C = CLASSES[cls];
  let t = tierOf(lv);
  const it = { id: ++uid, slot, lv, q, st: {} };
  const stat = C.stat,
    w = W[slot],
    pts = (1.6 + 0.62 * lv) * w * QUAL[q].m;
  if (SLOTS.includes(slot)) {
    mat = mat || C.mat;
    if (SLOT_FROM[slot] > t) t = SLOT_FROM[slot];
    it.ref = ref || { mat, t };
    const L = setLook(it.ref);
    it.mat = L.mat;
    const noun = slot === 'head' ? HELM_N[L.he] || PIECE[mat].head : PIECE[L.mat][slot];
    it.n = L.name + ' ' + noun;
    it.ar = Math.round((3 + 1.7 * lv) * w * ARM[L.mat] * (0.8 + QUAL[q].m * 0.25));
  } else if (slot === 'charm') {
    it.n =
      ['River-Stone', 'Knotted Cord', 'Bone Whistle', 'Amber Drop', 'Tin Star', 'Moon Sliver'][Math.floor(rnd() * 6)] +
      ' Charm';
    it.ico = Math.floor(rnd() * 6);
  } else {
    it.w = slot === 'off' ? C.off : wtype || (C.alt && rnd() < 0.5 ? C.alt : C.wep);
    it.t = t;
    const names = WEAPON_N[it.w];
    it.n = WEAPON_TIERS[t][0] + ' ' + names[t < 3 ? 0 : t < 7 ? 1 : 2];
    if (it.w === 'shield') it.ar = Math.round((6 + 4 * lv) * QUAL[q].m);
    else it.dmg = (Math.round(weaponAvg(lv) * (0.75 + QUAL[q].m * 0.25) * 10) / 10) * (slot === 'off' ? 0.5 : 1);
  }
  const r = rnd();
  const split = r < 0.35 ? [0.55, 0.35, 0.1] : r < 0.7 ? [0.4, 0.5, 0.1] : [0.45, 0.3, 0.25];
  if (q >= 1) {
    it.st[stat] = Math.max(1, Math.round(pts * split[0]));
    it.st.stamina = Math.max(1, Math.round(pts * split[1]));
  }
  if (q >= 2 && pts * split[2] >= 0.8) it.st.crit = Math.round(pts * split[2]);
  if (q === 2 && !it.ref?.sp && !it.ref?.pv) it.n += ' of ' + ITEM_WORDS[Math.floor(rnd() * ITEM_WORDS.length)];
  if (q === 0) it.n = 'Battered ' + it.n;
  it.val = Math.max(1, Math.round((2 + lv * lv * 0.35) * w * [0.5, 1, 2.2, 5, 10][q]));
  return it;
}
export const score = it =>
  it ? Object.values(it.st).reduce((a, b) => a + b, 0) + (it.ar || 0) * 0.12 + (it.dmg || 0) * 1.6 : 0;
export function countLooks() {
  let n = 0,
    sets = 0;
  for (const m in ARMOUR)
    ARMOUR[m].forEach((_, t) => {
      sets++;
      for (const s of SLOTS) if (t >= SLOT_FROM[s]) n++;
    });
  const x = Object.keys(SPECIAL).length + Object.keys(PVPSET).length;
  return { sets: sets + x, pieces: n + x * SLOTS.length };
}
export const coins = c => {
  const g = Math.floor(c / 10000),
    s = Math.floor(c / 100) % 100,
    k = c % 100;
  return (
    (g ? `<i class="g">${g}</i>` : '') + (s ? `<i class="s">${s}</i>` : '') + (k || !c ? `<i class="k">${k}</i>` : '')
  );
};
