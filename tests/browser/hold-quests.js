// Every new quest from offer to reward: reachable giver, right level, goal counts, reward paid, next one unlocks
import { make } from '/tests/browser/driver.js';
const G = window.BF,
  { TR, U, tele, L } = G.mods,
  H = await import('/js/holds.js');
export async function quests() {
  await make('hearthborn', 'warbrand', 'Quester', 0);
  G.R.setAnimationLoop(null);
  const c = G.P,
    m = G.me,
    bad = [];
  let ok = 0;
  for (const u of G.units)
    if (u.kind === 'mob') {
      u.passive = 1;
      u.hate.clear();
    }
  const tick = n => {
    for (let i = 0; i < n; i++) {
      m.hp = m.maxHp;
      G.tick(1, 0.05);
    }
  };
  for (const q of H.HOLD_QUESTS) {
    c.lv = q.lv;
    L.refresh(true);
    c.quests = {};
    c.track = [];
    c.done = {};
    c.bag.fill(null, 4);
    if (q.pre && L.accept(q.id) && c.quests[q.id]) {
      bad.push(q.id + ' opens before ' + q.pre);
      c.quests = {};
    }
    for (const p of [].concat(q.pre || [])) c.done[p] = 1;
    const giver = G.units.find(u => u.npc === q.by);
    if (!giver) {
      bad.push(q.id + ' no giver ' + q.by);
      continue;
    }
    L.accept(q.id);
    if (!c.quests[q.id]) {
      bad.push(q.id + ' cannot be taken at level ' + q.lv);
      continue;
    }
    if (q.goal.drop) {
      const k = q.goal.drop[0];
      let n = 0;
      while (!L.goalOf(q).ready && n++ < 60) {
        const u = U.spawnMob(k, m.pos.x + 2, m.pos.z);
        u.tagged = m;
        L.killed(u);
        u.dead = 0.1;
        u.dist = 2;
        L.loot(u);
        U.removeUnit(u);
      }
      q.took = n;
    } else if (q.goal.kill) {
      const [k, n] = q.goal.kill;
      if (!G.units.some(u => u.mob === k)) bad.push(q.id + ' nothing called ' + k + ' in the world');
      for (let i = 0; i < n; i++) {
        if (L.goalOf(q).ready) {
          bad.push(q.id + ' ready early');
          break;
        }
        const u = U.spawnMob(k, m.pos.x + 3, m.pos.z);
        u.tagged = m;
        L.killed(u);
        U.removeUnit(u);
      }
    } else if (q.goal.go) {
      tele(...TR.toWorld(q.z, q.goal.go.slice(1)));
      tick(20);
    } else if (q.goal.use)
      for (const o of G.objs.filter(x => x.id === q.goal.use[0])) {
        if (L.goalOf(q).ready) break;
        if (m.dead) G.revive(true);
        tele(o.x + 0.9, o.z + 0.9);
        tick(6);
        G.useNear();
        tick(60);
      }
    else {
      bad.push(q.id + ' untested goal ' + Object.keys(q.goal));
      continue;
    }
    if (!L.goalOf(q).ready) {
      bad.push(q.id + ' goal never completes');
      continue;
    }
    const c0 = c.coins,
      x0 = c.xp + c.lv * 1e6;
    L.turnin(q.id);
    if (!c.done[q.id]) bad.push(q.id + ' cannot be handed in');
    else if (c.coins <= c0 || c.xp + c.lv * 1e6 <= x0) bad.push(q.id + ' pays nothing');
    else ok++;
  }
  return (
    JSON.stringify(H.HOLD_QUESTS.filter(q => q.took).map(q => q.id + ': ' + q.took + ' kills')) +
    ` ${ok}/${H.HOLD_QUESTS.length} complete\n${bad.join('\n')}`
  );
}
