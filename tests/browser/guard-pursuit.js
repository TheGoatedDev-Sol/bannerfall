// Every guard is angered from several sides and must get to the player (or have a clear shot)
import { make, sleep } from '/tests/browser/driver.js';
const G = window.BF,
  { TR, U, tele } = G.mods;
export async function chase(ids) {
  await make('hearthborn', 'warbrand', 'Chase', 0);
  G.R.setAnimationLoop(null);
  const out = [],
    m = G.me;
  let n = 0;
  const t0 = performance.now();
  for (const id of ids) {
    const h = TR.HOLD[id],
      L = G.units.filter(u => u.post && Math.hypot(u.home.x - h.x, u.home.z - h.z) < h.R + 14);
    for (const u of L)
      for (const [t, d] of [
        [0, h.R * 0.55],
        [1.6, 7],
        [-1.6, 7],
        [3.1, 10],
        [0, h.R + 5],
      ]) {
        const p = h.at(t, d);
        let q = { x: p[0], y: 0, z: p[1] };
        for (let k = 0; k < 30 && TR.collide({ ...q }, 0.6); k++)
          q = { x: p[0] + Math.cos(k) * k * 0.25, y: 0, z: p[1] + Math.sin(k) * k * 0.25 };
        if (Math.hypot(q.x - u.home.x, q.z - u.home.z) > 32) continue;
        for (const o of G.units)
          if (o.kind === 'mob') {
            o.hate.clear();
            if (o !== u) {
              o.passive0 ??= o.passive;
              o.passive = 1;
            }
          }
        u.passive = 0;
        u.dead = 0;
        u.evade = 0;
        u.pos.copy(u.home);
        u.hp = u.maxHp;
        tele(q.x, q.z);
        m.stealth = 0;
        G.tick(1, 0.05);
        U.anger(u, m, 50);
        let ok = 0,
          ev = 0;
        const h0 = () => m.hp;
        for (let i = 0; i < 260 && !ok; i++) {
          const a = h0();
          G.tick(1, 0.05);
          if (m.hp < a) ok = i * 0.05 + 0.05;
          if (u.evade) ev = 1;
          m.hp = m.maxHp;
          m.dead = 0;
        }
        n++;
        if (!ok)
          out.push(
            `${id} ${u.mob} post ${[((Math.atan2(u.home.x - h.x, u.home.z - h.z) - h.g) % 6.283).toFixed(2), Math.hypot(u.home.x - h.x, u.home.z - h.z).toFixed(1)]} -> player ${[t, d.toFixed(0)]} never lands a hit${ev ? ' (gave up)' : ''} left ${Math.hypot(u.pos.x - m.pos.x, u.pos.z - m.pos.z).toFixed(1)}m`,
          );
        if (n % 6 === 0) await sleep(0);
      }
  }
  for (const o of G.units) if (o.passive0 !== undefined) o.passive = o.passive0;
  return `${n} chases in ${((performance.now() - t0) / 1000).toFixed(0)}s, ${out.length} failed\n` + out.join('\n');
}
