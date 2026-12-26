// Attack every creature in the world once, from a few metres away, and say why if it cannot be brought down.
import { make, fight, sleep } from '/tests/browser/driver.js';
const G = window.BF,
  { TR, tele, C, L } = G.mods;
export async function hunt(cls = 'spiritcaller', part = 0, of = 1, keep = null) {
  G.R.setAnimationLoop(null);
  const c = await make('hearthborn', cls, 'Hunter');
  G.ui.closeTop();
  c.lv = 20;
  L.refresh(true);
  const m = G.me,
    bad = [];
  let n = 0;
  const l = G.units
    .filter(u => u.kind === 'mob' && !u.boss && (!keep || keep.includes(u.mob)))
    .filter((u, i) => i % of === part);
  for (const u of l) {
    if (u.dead || u.gone) continue;
    n++;
    m.dead = 0;
    m.hp = m.maxHp = 1e6;
    m.res = 100;
    m.push = null;
    m.buffs.length = 0;
    for (const x of G.units)
      if (x !== u && x.hate?.size) {
        x.hate.clear();
      }
    const a = Math.random() * 6.28;
    let x = u.pos.x,
      z = u.pos.z;
    for (let k = 0; k < 12; k++) {
      const b = a + k * 0.52,
        X = u.pos.x + Math.sin(b) * 9,
        Z = u.pos.z + Math.cos(b) * 9;
      if (TR.height(X, Z) > -0.5 && Math.abs(TR.height(X, Z) - u.pos.y) < 5) {
        x = X;
        z = Z;
        break;
      }
    }
    tele(x, z);
    G.tick(2, 0.05);
    u.hp = Math.min(u.hp, u.maxHp * 0.35);
    const w = {};
    const t0 = G.tick;
    G.tick = (a, b) => {
      const r = t0(a, b);
      if (!u.dead) {
        const y = C.why(m.kit[0]) || 'ok';
        w[y] = (w[y] || 0) + 1;
      }
      return r;
    };
    m.hp = m.maxHp = 1e6;
    fight(u, 45);
    G.tick = t0;
    if (!u.dead)
      bad.push([
        u.mob,
        u.pos.x | 0,
        u.pos.z | 0,
        'h' + u.pos.y.toFixed(1),
        'me h' + m.pos.y.toFixed(1),
        'd' + Math.hypot(u.pos.x - m.pos.x, u.pos.z - m.pos.z).toFixed(0),
        'hp' + (u.hp / u.maxHp).toFixed(2),
        'evade' + (u.evade || 0),
        'swim' + (m.swim ? 1 : 0),
        Object.entries(w)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2)
          .join(' '),
        m.dead ? 'DEAD' : '',
      ]);
    if (n % 5 === 0) await sleep(0);
    window.HP = [n, l.length, bad.length];
  }
  return { n, bad };
}
