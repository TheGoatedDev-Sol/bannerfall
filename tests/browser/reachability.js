// Can a player on foot walk to everything? Floods the whole world from Hearthvale with the player's own walking rules.
const G = window.BF,
  { TR } = G.mods,
  D = await import('/js/data.js');
export function reach() {
  const C = 1.5,
    R = 460,
    seen = new Uint8Array((2 * R + 1) ** 2),
    id = (i, j) => (j + R) * (2 * R + 1) + i + R,
    q = { x: 0, y: 0, z: 0 },
    H = (x, z) => TR.height(x, z);
  const step = (x0, z0, x1, z1) => {
    const n = 5,
      dx = (x1 - x0) / n,
      dz = (z1 - z0) / n,
      L = Math.hypot(dx, dz);
    let h = H(x0, z0);
    for (let k = 1; k <= n; k++) {
      const x = x0 + dx * k,
        z = z0 + dz * k,
        h1 = H(x, z);
      if (h1 > -1 && Math.max(h1, -1.15) - Math.max(h, -1.15) > L * 1.32) return false;
      q.x = x;
      q.z = z;
      q.y = 0;
      TR.collide(q, 0.42, Math.max(h1, -1.15) + 0.05);
      if (Math.hypot(q.x - x, q.z - z) > 0.02) return false;
      h = h1;
    }
    return true;
  };
  const st = [],
    T = TR.TOWN.vale;
  let s;
  for (let r = 0; r < 12 && !s; r++)
    for (let a = 0; a < 6.28; a += 0.5) {
      const i = Math.round((T[0] + Math.cos(a) * r * 1.5) / C),
        j = Math.round((T[1] + Math.sin(a) * r * 1.5) / C);
      if (step(i * C, j * C, i * C + C, j * C)) {
        s = [i, j];
        break;
      }
    }
  st.push(s);
  seen[id(...s)] = 1;
  let n = 0;
  while (st.length) {
    const [i, j] = st.pop();
    n++;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const x = i + a,
        y = j + b;
      if (
        Math.hypot(x, y) * C > 690 ||
        Math.abs(x) > R ||
        Math.abs(y) > R ||
        seen[id(x, y)] ||
        !step(i * C, j * C, x * C, y * C)
      )
        continue;
      seen[id(x, y)] = 1;
      st.push([x, y]);
    }
  }
  // the other way round: from which places can you walk back to town?
  const back = new Uint8Array(seen.length);
  st.push(s);
  back[id(...s)] = 1;
  while (st.length) {
    const [i, j] = st.pop();
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const x = i + a,
        y = j + b;
      if (
        Math.hypot(x, y) * C > 690 ||
        Math.abs(x) > R ||
        Math.abs(y) > R ||
        back[id(x, y)] ||
        !step(x * C, y * C, i * C, j * C)
      )
        continue;
      back[id(x, y)] = 1;
      st.push([x, y]);
    }
  }
  const traps = [],
    mark = new Uint8Array(seen.length);
  for (let j = -R; j <= R; j++)
    for (let i = -R; i <= R; i++) {
      if (!seen[id(i, j)] || back[id(i, j)] || mark[id(i, j)]) continue;
      let k = 0,
        sx = 0,
        sz = 0,
        lo = 99;
      const f = [[i, j]];
      mark[id(i, j)] = 1;
      while (f.length) {
        const [x, y] = f.pop();
        k++;
        sx += x;
        sz += y;
        lo = Math.min(lo, H(x * C, y * C));
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const X = x + a,
            Y = y + b;
          if (Math.abs(X) > R || Math.abs(Y) > R || mark[id(X, Y)] || !seen[id(X, Y)] || back[id(X, Y)]) continue;
          mark[id(X, Y)] = 1;
          f.push([X, Y]);
        }
      }
      if (k > 2)
        traps.push([
          k,
          Math.round((sx / k) * C),
          Math.round((sz / k) * C),
          +lo.toFixed(1),
          D.ZONES[TR.zoneAt((sx / k) * C, (sz / k) * C)].id,
        ]);
    }
  traps.sort((a, b) => b[0] - a[0]);
  const near = (x, z, r) => {
    const k = Math.ceil(r / C),
      a = Math.round(x / C),
      b = Math.round(z / C);
    let best = 1e9;
    for (let i = -k; i <= k; i++)
      for (let j = -k; j <= k; j++)
        if (Math.abs(a + i) <= R && Math.abs(b + j) <= R && seen[id(a + i, b + j)])
          best = Math.min(best, Math.hypot((a + i) * C - x, (b + j) * C - z));
    return best;
  };
  const bad = [],
    chk = (what, x, z, r) => {
      const d = near(x, z, 40);
      if (d > r) bad.push(`${what} at ${x | 0},${z | 0}: ${d > 99 ? 'over 40' : d.toFixed(1)} m short`);
    };
  const c = { obj: 0, mob: 0, npc: 0, go: 0 };
  for (const o of G.objs) {
    c.obj++;
    chk(o.kind + ' ' + (o.id || o.n), o.x, o.z, Math.max(2.5, (o.r || 4) - 0.3));
  }
  for (const u of G.units) {
    if (u.kind === 'npc') {
      c.npc++;
      chk('npc ' + u.npc, u.pos.x, u.pos.z, 5);
    } else if (u.kind === 'mob') {
      c.mob++;
      const h = u.home || u.pos;
      chk('mob ' + u.mob, h.x ?? h[0], h.z ?? h[1], 3.5);
    }
  }
  for (const Q of D.QUESTS)
    if (Q.goal.go) {
      c.go++;
      chk('scout ' + Q.id, ...TR.toWorld(Q.z, Q.goal.go.slice(1)), 9);
    }
  for (const b of G.beacons || []) chk('beacon', b.x, b.z, 7);
  return { cells: n, checked: c, bad, traps };
}
