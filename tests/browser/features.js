// Checks the parts the quest robot does not: controls, mounts, travel, death, duel, shops, bags, wardrobe, saving.
import { sleep, make, errs } from '/tests/browser/driver.js';
const G = window.BF,
  { C, L, TR, tele } = G.mods,
  out = [];
const ok = (n, v, x = '') => out.push(`${v ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const ev = (t, code) => dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })),
  cv = document.querySelector('#view');
const hold = async (codes, ms) => {
  codes.forEach(c => ev('keydown', c));
  await sleep(ms);
  codes.forEach(c => ev('keyup', c));
};
const ms = (t, x, y, b = 0, el = cv) =>
  el.dispatchEvent(new MouseEvent(t, { clientX: x, clientY: y, button: b, bubbles: true, cancelable: true }));
export async function run() {
  // the preview pane throttles animation frames to 1 fps, so drive the real game step from a timer
  G.R.setAnimationLoop(null);
  let lt = performance.now();
  setInterval(() => {
    const n = performance.now();
    let d = Math.min((n - lt) / 1000, 0.4);
    lt = n;
    while (d > 1e-3 && G.mode === 'play') {
      const k = Math.min(d, 0.04);
      G.tick(1, k);
      d -= k;
    }
    if (G.mode === 'play') G.ui.frame(0.03);
  }, 25);
  const X = await import('/js/core.js'),
    D = await import('/js/data.js'),
    I = await import('/js/items.js');
  const c = await make('hearthborn', 'warbrand', 'Feature');
  const m = G.me;
  const T0 = TR.TOWN.vale;
  tele(T0[0] - 2, T0[1] + 5);
  m.ry = 0;
  G.view.yaw = 0;
  await sleep(300);
  const P = () => [m.pos.x, m.pos.z];
  let a = P();
  await hold(['KeyW'], 700);
  let b = P();
  ok('W runs forward', b[1] - a[1] > 2.5 && Math.abs(b[0] - a[0]) < 1, `${(b[1] - a[1]).toFixed(1)}m`);
  const sp = b[1] - a[1];
  a = P();
  await hold(['KeyS'], 500);
  b = P();
  ok('S backs up slower', a[1] - b[1] > 1 && a[1] - b[1] < sp, (a[1] - b[1]).toFixed(1));
  const r0 = m.ry;
  await hold(['KeyA'], 300);
  ok('A turns left', m.ry - r0 > 0.4, (m.ry - r0).toFixed(2));
  const r1 = m.ry;
  await hold(['KeyD'], 300);
  ok('D turns right', m.ry - r1 < -0.4);
  m.ry = 0;
  G.view.yaw = 0;
  a = P();
  await hold(['KeyQ'], 400);
  b = P();
  ok('Q strafes left (+X)', b[0] - a[0] > 1, (b[0] - a[0]).toFixed(1));
  a = P();
  await hold(['KeyE'], 400);
  b = P();
  ok('E strafes right', b[0] - a[0] < -1);
  const y0 = m.pos.y;
  let top = 0;
  ev('keydown', 'Space');
  ev('keyup', 'Space');
  for (let i = 0; i < 12; i++) {
    await sleep(50);
    top = Math.max(top, m.pos.y - y0);
  }
  ok('Space jumps', top > 1 && top < 2.2, top.toFixed(2));
  await sleep(500);
  ok('lands', !m.air);
  const lk = G.set.lock;
  G.set.lock = 0;
  const y1 = G.view.yaw;
  ms('mousedown', 700, 400, 0);
  ms('mousemove', 760, 400, 0, window);
  ms('mousemove', 820, 400, 0, window);
  ok('left drag looks without turning', Math.abs(G.view.yaw - y1) > 0.2 && Math.abs(m.ry) < 0.01);
  ms('mouseup', 820, 400, 0, window);
  ms('mousedown', 700, 400, 2);
  ms('mousemove', 750, 400, 2, window);
  ms('mousemove', 800, 400, 2, window);
  await sleep(120);
  ok('right drag steers body', Math.abs(m.ry - G.view.yaw) < 0.02 && Math.abs(m.ry) > 0.05, m.ry.toFixed(2));
  a = P();
  ms('mousedown', 800, 400, 0);
  await sleep(400);
  b = P();
  ok('both buttons run', Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.2);
  ms('mouseup', 800, 400, 0, window);
  ms('mouseup', 800, 400, 2, window);
  G.set.lock = lk;
  ok('buttons released', !G.mouse.l && !G.mouse.r);
  const d0 = G.view.want;
  cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -300, bubbles: true, cancelable: true }));
  ok('wheel zooms in', G.view.want < d0, `${d0}→${G.view.want}`);
  G.view.want = 9;
  ev('keydown', 'NumLock');
  ev('keyup', 'NumLock');
  a = P();
  await sleep(350);
  b = P();
  ok('Num Lock autoruns', Math.hypot(b[0] - a[0], b[1] - a[1]) > 1);
  await hold(['KeyS'], 80);
  ok('S stops autorun', !m.run);
  for (const [k, w] of [
    ['KeyC', 'char'],
    ['KeyB', 'bags'],
    ['KeyL', 'quests'],
    ['KeyM', 'map'],
    ['KeyP', 'spells'],
    ['KeyN', 'spec'],
    ['KeyG', 'looks'],
    ['KeyK', 'ledger'],
    ['KeyO', 'help'],
  ]) {
    G.ui.closeTop();
    ev('keydown', k);
    ev('keyup', k);
    await sleep(30);
    ok(k + ' opens ' + w, G.ui.isOpen(w));
  }
  ev('keydown', 'Escape');
  ev('keyup', 'Escape');
  ok('Esc closes windows', !document.querySelector('.win'));
  ev('keydown', 'Escape');
  ev('keyup', 'Escape');
  if (!G.ui.isOpen('menu')) {
    ev('keydown', 'Escape');
    ev('keyup', 'Escape');
  }
  ok('Esc opens menu', G.ui.isOpen('menu'));
  G.ui.closeTop();
  // shops
  c.lv = 12;
  L.refresh(true);
  c.coins = 99999;
  for (const role of ['armour', 'weapons', 'goods']) {
    const l = L.stock(role, 'moor');
    ok(role + ' shop stocked', l.length > 1, l.length);
    const co = c.coins,
      n = c.bag.filter(Boolean).length;
    L.buy(l[0]);
    ok(role + ' buy', c.coins < co && (c.bag.filter(Boolean).length > n || role === 'goods'));
  }
  let i = c.bag.findIndex(q => q && !q.kind);
  const co = c.coins;
  L.sell(i);
  ok('sell', c.coins > co && !c.bag[i]);
  L.buyBack(0);
  ok(
    'buy back',
    c.bag.some(q => q && !q.kind),
  );
  const hp = m.maxHp;
  const it = I.makeItem({ slot: 'chest', lv: 12, q: 3, cls: 'warbrand' });
  X.addItem(c, it);
  L.equip(c.bag.indexOf(it));
  ok('equip changes stats', c.eq.chest === it && m.maxHp > hp, `${hp}→${m.maxHp}`);
  ok('look saved to wardrobe', !!c.looks.chest?.[X.lookKey(it.ref)]);
  L.setTm('head', 'hide');
  L.setTm('chest', Object.values(c.looks.chest)[0]);
  ok('transmog keeps stats', m.maxHp > hp);
  L.unequip('chest');
  ok('unequip', !c.eq.chest);
  L.equip(c.bag.indexOf(it));
  const cloth = I.makeItem({ slot: 'legs', lv: 5, q: 2, cls: 'emberweaver' }),
    hi = I.makeItem({ slot: 'legs', lv: 19, q: 2, cls: 'warbrand' });
  X.addItem(c, cloth);
  X.addItem(c, hi);
  L.equip(c.bag.indexOf(hi));
  ok('cannot wear too high', c.eq.legs !== hi);
  L.sort();
  const full = c.bag.length;
  while (X.freeSlots(c)) X.addItem(c, I.makeItem({ slot: 'feet', lv: 3, q: 1, cls: 'warbrand' }));
  ok(
    'full bag refuses',
    L.gain(I.makeItem({ slot: 'feet', lv: 3, q: 1, cls: 'warbrand' })) === false && c.bag.length === full,
  );
  c.bag.fill(null);
  L.refresh();
  // food, potion
  m.hp = m.maxHp * 0.3;
  X.addItem(c, X.consumable('food', 12, 5));
  X.addItem(c, X.consumable('potion', 12, 5));
  m.combat = 0;
  m.fight = 0;
  L.quick('food');
  const h0 = m.hp;
  await sleep(1600);
  ok('eating heals and sits', m.hp > h0 + 5 && m.sit, `${h0 | 0}→${m.hp | 0}`);
  await hold(['KeyW'], 120);
  ok('moving stops eating', !m.eat);
  const h1 = m.hp;
  L.quick('potion');
  ok('potion heals', m.hp > h1 + 20);
  // mount: speed is measured in game steps, so it does not depend on the frame rate
  const runSpeed = () => {
    tele(...TR.toWorld('vale', [60, 0]));
    ev('keydown', 'KeyW');
    G.tick(15, 0.033);
    const from = P();
    G.tick(30, 0.033);
    const to = P();
    ev('keyup', 'KeyW');
    return Math.hypot(to[0] - from[0], to[1] - from[1]) / (30 * 0.033);
  };
  tele(T0[0] - 2, T0[1] + 5);
  m.ry = 0;
  ev('keydown', 'KeyR');
  ev('keyup', 'KeyR');
  await sleep(2400);
  ok('no mount before 20', !m.mount);
  const lv0 = c.lv;
  c.lv = 20;
  L.refresh(true);
  const onFoot = runSpeed();
  tele(T0[0] - 2, T0[1] + 5);
  ev('keydown', 'KeyR');
  ev('keyup', 'KeyR');
  await sleep(2400);
  ok('R mounts', !!m.mount);
  const mounted = runSpeed();
  ok(
    'mounted is 30% faster',
    Math.abs(mounted / onFoot - 1.3) < 0.02,
    `${onFoot.toFixed(2)} to ${mounted.toFixed(2)} m/s`,
  );
  ev('keydown', 'KeyR');
  ev('keyup', 'KeyR');
  await sleep(200);
  ok('R dismounts', !m.mount);
  c.lv = lv0;
  // travel and death
  c.ways = { vale: 1, frost: 1 };
  G.travel('frost');
  await sleep(1100);
  ok('waystone travel', G.zone === D.ZI.frost, D.ZONES[G.zone].n);
  C.kill(m, null);
  await sleep(1300);
  ok('death window', !document.querySelector('#dead').hidden);
  document.querySelector('[data-a=revive]').click();
  await sleep(1000);
  ok('revive', !m.dead && m.hp > 1);
  G.rest('vale', 1);
  G.hearth();
  await sleep(300);
  ok('lamp home starts', !!m.cast || G.zone === 1);
  m.fight = 0;
  for (let q = 0; q < 14 && G.zone !== 1; q++) await sleep(800);
  ok('lamp home arrives', G.zone === 1);
  // duel, win and lose
  for (const win of [1, 0]) {
    const n = c.duels || 0;
    m.hp = m.maxHp;
    m.combat = 0;
    m.fight = 0;
    for (const u of G.units) u.hate?.delete(m);
    G.startDuel();
    await sleep(6500);
    ok('duel starts', !!G.duel && G.duel.r.hate.size > 0);
    if (win) C.damage(m, G.duel.r, 1e6, { dot: 1 });
    else C.damage(G.duel.r, m, 1e6, { dot: 1 });
    await sleep(5500);
    ok(
      win ? 'duel won and returned' : 'duel lost and returned',
      !G.duel && c.duels === n + win && !m.dead && G.zone === 1,
      D.ZONES[G.zone].n,
    );
  }
  // save, leave, load
  const s0 = JSON.stringify([c.lv, c.coins, c.eq.chest.n]);
  L.save();
  G.leave();
  await sleep(900);
  const j = JSON.parse(localStorage.getItem('bannerfall.v1'));
  const l = (Array.isArray(j) ? j : j.chars || Object.values(j)).find?.(q => q.name === 'Feature');
  ok('saved', l && JSON.stringify([l.lv, l.coins, l.eq.chest.n]) === s0);
  ok('select screen', G.mode === 'select' && !document.querySelector('#front').hidden);
  document.querySelector('[data-a=enter]').click();
  await sleep(1200);
  ok('enter again', G.mode === 'play' && G.P.lv >= 1);
  return (
    out.filter(x => window.VERB || x.startsWith('FAIL')).join('\n') +
    `\n${out.filter(x => x.startsWith('ok')).length}/${out.length} passed; script errors: ${errs.length ? errs.slice(0, 5).join(' | ') : 'none'}`
  );
}
