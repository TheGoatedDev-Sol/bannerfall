// Walks every road with the same movement code and keys a player uses, and draws a sheet of zone views.
import { sleep, make, errs } from '/tests/browser/driver.js';
const G = window.BF,
  { TR, tele } = G.mods,
  D = await import('/js/data.js');
export async function roads() {
  G.R.setAnimationLoop(null);
  await make('hearthborn', 'warbrand', 'Walker');
  G.ui.closeTop();
  const out = [];

  let tot = 0;
  for (const [i, r] of TR.ROADS.entries())
    for (const dir of [1, -1]) {
      const pts = dir > 0 ? r : [...r].reverse();
      tele(pts[0][0], pts[0][1], 0);
      const m = G.me;
      let k = 1,
        stuck = 0,
        t = 0,
        bad = [],
        lx = m.pos.x,
        lz = m.pos.z,
        len = 0;
      while (k < pts.length && t < 900) {
        m.hp = m.maxHp;
        m.dead = 0;
        m.buffs.length = 0;
        m.push = null;
        const p = pts[k],
          dx = p[0] - m.pos.x,
          dz = p[1] - m.pos.z;
        if (Math.hypot(dx, dz) < 2.5) {
          k++;
          continue;
        }
        m.ry = Math.atan2(dx, dz);
        G.keys.KeyW = 1;

        G.tick(6, 0.033);
        t += 0.2;
        const mv = Math.hypot(m.pos.x - lx, m.pos.z - lz);
        len += mv;
        if (mv < 0.35) stuck++;
        else stuck = 0;
        if (stuck > 12) {
          bad.push([p[0] | 0, p[1] | 0, D.ZONES[TR.zoneAt(p[0], p[1])].id, 'h' + TR.height(p[0], p[1]).toFixed(1)]);
          tele(p[0], p[1]);
          k++;
          stuck = 0;
        }
        lx = m.pos.x;
        lz = m.pos.z;
      }
      delete G.keys.KeyW;
      tot += len;
      if (bad.length || k < pts.length)
        out.push(`road ${i} ${dir > 0 ? 'out' : 'back'}: stuck at ${JSON.stringify(bad)} reached ${k}/${pts.length}`);
      await sleep(0);
    }
  return `${TR.ROADS.length} roads both ways, ${tot | 0} m walked\n${out.join('\n') || 'never stuck'}\nerrors ${errs.length}`;
}
export async function views(time = 0.4, zs = ['vale', 'gloam', 'amber', 'moor', 'frost', 'cinder', 'field']) {
  G.R.setAnimationLoop(null);
  if (G.mode !== 'play') {
    await make('thornkin', 'wildstalker', 'Viewer');
    G.ui.closeTop();
  }
  G.me.model.root.visible = true;
  const W = 640,
    H = 366,
    c = document.createElement('canvas');
  c.width = W * 3;
  const L = [];
  for (const z of zs) {
    if (z === 'field') {
      L.push([z, 20, 60, 0]);
      continue;
    }
    const P = D.PLACES[z],
      T = TR.TOWN[z],
      g = TR.toWorld(z, P.giant.p);
    const a = Math.atan2(g[0] - T[0], g[1] - T[1]);
    L.push([z + ' town', T[0] - Math.sin(a) * 26, T[1] - Math.cos(a) * 26, a]);
    const u = (T[0] - g[0]) / Math.hypot(T[0] - g[0], T[1] - g[1]),
      v = (T[1] - g[1]) / Math.hypot(T[0] - g[0], T[1] - g[1]);
    L.push([z + ' giant', g[0] + u * 58, g[1] + v * 58, Math.atan2(-u, -v)]);
  }
  c.height = H * Math.ceil(L.length / 3);
  const g = c.getContext('2d');
  let i = 0;
  for (const [n, x, z, ry] of L) {
    G.sky.t = time;
    tele(x, z, ry);
    G.view.pitch = 0.16;
    G.view.want = G.view.dist = 7;
    for (let k = 0; k < 5; k++) {
      G.me.hp = G.me.maxHp;
      await sleep(40);
      G.loop(performance.now());
    }
    const v = document.querySelector('#view'),
      X = (i % 3) * W,
      Y = Math.floor(i / 3) * H;
    g.drawImage(v, X, Y, W, H);
    g.fillStyle = '#000a';
    g.fillRect(X, Y, 200, 26);
    g.fillStyle = '#fff';
    g.font = '600 17px sans-serif';
    g.fillText(n, X + 8, Y + 19);
    i++;
  }
  let e = document.querySelector('#sheet');
  if (!e) {
    e = document.createElement('div');
    e.id = 'sheet';
    e.style.cssText = 'position:fixed;inset:0;z-index:200;background:#000;overflow:auto';
    document.body.append(e);
  }
  e.innerHTML = '';
  c.style.cssText = 'width:100%;display:block';
  e.append(c);
  return i;
}
