// Two tabs, two characters: do they see each other, talk, heal and fight as they should?
import { make, sleep } from '/tests/browser/driver.js';
const G = window.BF,
  { TR, tele, U, C } = G.mods;
export async function join(name, race, cls, off, pvp) {
  G.R.setAnimationLoop(null);
  await make(race, cls, name);
  G.ui.closeTop();
  const Z = pvp ? [30, 40] : [TR.TOWN.vale[0], TR.TOWN.vale[1] - 10];
  tele(Z[0] + off, Z[1], off ? -Math.PI / 2 : Math.PI / 2);
  G.P.lv = 10;
  G.mods.L.refresh(true);
  G.me.hp = G.me.maxHp;
  for (const u of G.units) if (u.kind === 'rival') U.removeUnit(u);
  pump();
  return name;
}
export const seen = () =>
  G.units
    .filter(u => u.kind === 'peer')
    .map(u => ({
      n: u.n,
      lv: u.lv,
      title: u.title,
      hp: u.hp,
      max: u.maxHp,
      pvp: u.pvp,
      at: [u.pos.x | 0, u.pos.z | 0],
      bubble: u.bubble?.t,
      model: !!u.model,
      dead: !!u.dead,
    }));
export function pump() {
  if (window.PUMP) return;
  window.PUMP = 1;
  const c = new MessageChannel();
  let last = 0;
  c.port1.onmessage = () => {
    const n = performance.now();
    if (n - last > 45) {
      last = n;
      G.loop(n);
    }
    setTimeout(() => c.port2.postMessage(0), 1);
  };
  c.port2.postMessage(0);
}
export async function duel(name, n = 3) {
  const u = G.units.find(x => x.kind === 'peer' && x.n === name);
  if (!u) return 'not seen';
  for (const r of G.units)
    if (r.kind === 'rival' || r.kind === 'mob') {
      r.hate.clear();
      r.passive = 1;
    }
  G.setTarget(u);
  const out = [u.dist | 0, u.pvp, u.hp];
  for (let i = 0; i < n; i++) {
    G.me.ry = Math.atan2(u.pos.x - G.me.pos.x, u.pos.z - G.me.pos.z);
    const a = G.me.kit[0];
    out.push(C.why(a) || 'ok');
    C.use(a, 1);
    const t = performance.now();
    while (performance.now() - t < 2600) await sleep(10);
  }
  out.push(u.hp, !!u.model);
  return out;
}
