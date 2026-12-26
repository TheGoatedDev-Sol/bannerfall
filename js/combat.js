// The rules: damage, healing, buffs, casting, and what each kind of ability does.
import * as THREE from 'three';
import { G, hasOath, TUNE } from './core.js';
import { CLASSES } from './data.js';
import { SCHOOL } from './fx.js';
import { height, collide, lineBlocked } from './terrain.js';
import { clamp, angDiff, dist2, TAU } from './util.js';
import * as U from './units.js';
import * as SP from './spells.js';
import * as A from './audio.js';

const V = () => new THREE.Vector3(),
  jobs = [];
let clock = 0;
export const after = (t, f) => {
  jobs.push([clock + t, f]);
};
G.later = after;
export function clearJobs() {
  jobs.length = 0;
}
export function runJobs(dt) {
  clock += dt;
  for (let i = 0; i < jobs.length; i++)
    if (jobs[i][0] <= clock) {
      const f = jobs[i][1];
      jobs.splice(i--, 1);
      f();
    }
}
// ---- buffs ------------------------------------------------------------------------------------------
export const has = (u, k) => {
  let m = 0;
  for (const b of u.buffs) if (b[k]) m = Math.max(m, b[k]);
  return m;
};
export const mod = (u, k) => {
  let m = 0;
  for (const b of u.buffs) if (b.mods?.[k]) m += b.mods[k];
  return m;
};
export const speedOf = u => (has(u, 'stun') || has(u, 'root') ? 0 : 1 - has(u, 'slow') * (u.boss ? 0.4 : 1));
export function buff(u, b, by) {
  if (u.dead) return;
  if (u.boss && (b.stun || b.root)) {
    text(u, 'Immune', '#cfcfcf');
    return;
  }
  if (b.stun && u.kind !== 'mob') {
    u.dimT = u.dimT > G.time ? u.dimT : 0;
    const k = u.dimT ? (u.dim = (u.dim || 1) * 0.5) : (u.dim = 1);
    u.dimT = G.time + 15;
    if (k < 0.3) {
      text(u, 'Immune', '#cfcfcf');
      return;
    }
    b = { ...b, dur: b.dur * k };
  }
  const o = u.buffs.find(x => x.id === b.id && x.by === by);
  if (o) Object.assign(o, b, { t: b.dur, tk: o.tk ?? 1 });
  else u.buffs.push({ ...b, t: b.dur, by, tk: 1 });
  if (u === G.me) G.ui?.buffs();
  if (b.stun && u.cast) u.cast = null;
}
export const unbuff = (u, id) => {
  const i = u.buffs.findIndex(b => b.id === id);
  if (i >= 0) {
    u.buffs.splice(i, 1);
    if (u === G.me) G.ui?.buffs();
  }
};
export function tickBuffs(u, dt) {
  if (u.dead) {
    u.buffs.length = 0;
    return;
  }
  let ch = 0;
  for (let i = u.buffs.length - 1; i >= 0; i--) {
    const b = u.buffs[i];
    if (!b) continue;
    b.t -= dt;
    b.tk -= dt;
    if (b.tk <= 0) {
      b.tk += 1;
      if (b.dps) {
        damage(b.by, u, b.dps, { school: b.school, dot: 1 });
        G.fx.burst(SP.chestOf(u), b.school, 3, { light: 0, smoke: 0, s: 0.7 });
        if (u.dead) return;
      }
      if (b.hps) heal(b.by, u, b.hps, 1);
      if (b.mods?.hot) heal(u, u, u.maxHp * b.mods.hot, 1);
    }
    if (b.aura || b.stun || b.dps)
      if (Math.random() < dt * 9 && (u.dist ?? 0) < 40)
        G.fx.aura(
          b.stun ? u.pos.clone().setY(u.pos.y + (u.height || 1.8)) : u.pos,
          b.stun ? 'light' : b.school || b.aura,
          b.stun ? 0.3 : 1.7,
          b.stun ? 0.4 : 0.55,
        );
    if (b.t <= 0) {
      u.buffs.splice(i, 1);
      ch = 1;
      b.end?.();
    }
  }
  if (ch && u === G.me) G.ui?.buffs();
  if (u.shield && (u.shT -= dt) <= 0) u.shield = 0;
}
export const text = (u, s, col, big) => G.ui?.float(u, s, col, big);
export const foesOf = u => {
  const l = [];
  if (!G.me.dead) l.push(G.me);
  for (const p of G.pets || []) if (!p.dead) l.push(p);
  return l;
};
export function knock(u, a, v) {
  const k = { x: Math.sin(a) * v, z: Math.cos(a) * v, t: 0.28 };
  if (u === G.me) {
    G.me.push = k;
  } else if (!u.boss) u.kn = k;
}
// ---- hits ----------------------------------------------------------------------------------------------
// Creatures get in each other's way: each blow is lighter the more of them are fighting you at once
const CROWD = [1, 1, 0.86, 0.76, 0.7];
const crowd = { t: -1, n: 0 };
function crowding(m) {
  if (Math.abs(G.time - crowd.t) > 0.4) {
    crowd.t = G.time;
    crowd.n = G.units.filter(u => u.kind === 'mob' && !u.dead && u.hate.has(m)).length;
  }
  return CROWD[Math.min(crowd.n, CROWD.length - 1)];
}
const lvlMod = (a, b) => 1 + clamp((a.lv - b.lv) * 0.04, -0.4, 0.2);
export function damage(by, u, n, o = {}) {
  if (!u || u.dead || u.gone || (u.evade && u.kind === 'mob')) {
    if (u?.evade) text(u, 'Evade', '#cfcfcf');
    return 0;
  }
  const me = G.me;
  let crit = 0;
  const B = by || u;
  if (by && !o.dot) {
    const dodge = (u.T?.dodge || (u.kind === 'mob' ? 0.04 : 0)) + mod(u, 'dodge');
    if (Math.random() < Math.min(0.8, dodge) && !has(u, 'stun') && (o.melee || u === me)) {
      text(u, o.melee ? 'Dodge' : 'Miss', '#e8e8e8');
      if (u.kind === 'mob') U.anger(u, by);
      return 0;
    }
  }
  if (by) {
    n *= lvlMod(B, u) * (1 + mod(by, 'dmg'));
    if (by.T && by.kind !== 'pet') {
      n *= 1 + by.T.dmg;
      if (Math.random() < by.T.crit + mod(by, 'crit') && !o.nocrit) {
        crit = 1;
        n *= 1.8;
      }
    }
    if (by === me) {
      if (hasOath(G.P, 'hunt') && u.hp > u.maxHp * 0.7) n *= 1.2;
      if (hasOath(G.P, 'giant') && me.hp > me.maxHp * 0.7) n *= 1.12;
      if (u.kind !== 'mob' && hasOath(G.P, 'none')) n *= 1.08;
    }
  }
  let dr = 1 - Math.min(0.75, mod(u, 'dr') + (u.T?.drm || 0));
  if (u.T && (o.melee || o.school === 'phys' || o.school === 'arrow')) dr *= 1 - u.T.dr;
  else if (u.T) dr *= 1 - u.T.dr * 0.4;
  if (u === me) {
    if (by?.kind === 'mob' && !by.boss) dr *= crowding(me);
    if (hasOath(G.P, 'last') && me.hp < me.maxHp * 0.35) dr *= 0.7;
    if (by && by.kind !== 'mob' && hasOath(G.P, 'none')) dr *= 0.92;
  }
  n = Math.max(1, Math.round(n * dr));
  if (u.shield > 0) {
    const a = Math.min(u.shield, n);
    u.shield -= a;
    n -= a;
    if (n <= 0) {
      text(u, 'Absorb', '#cfe4ff');
      if (u === me) G.ui?.unit();
      return 0;
    }
  }
  if (u.kind === 'peer') {
    G.net?.hit(u, n, crit, o.school);
    if (by === me) {
      me.fight = 5.5;
      if (hasOath(G.P, 'thirst')) heal(me, me, n * 0.06, 1);
      if (o.leech) heal(me, me, n * o.leech, 1);
    }
    text(u, n, crit ? '#ffe04a' : '#ffffff', crit);
    return n;
  }
  u.hp -= n;
  u.fl = 0.16;
  if (by && u.kind !== 'me') U.anger(u, by === me || by.kind === 'pet' ? by : by, n);
  if (u.kind === 'mob' && (by === me || (by?.kind === 'pet' && by.owner === me))) u.tagged = me;
  if (by === me || by?.owner === me || u === me)
    text(u, n, u === me ? '#ff5a4a' : by === me ? (crit ? '#ffd83a' : o.dot ? '#ffb87a' : '#ffffff') : '#c8b8e8', crit);
  if (u === me) {
    me.fight = 5.5;
    me.hurt = 1;
    if (!o.dot) {
      A.play('hurt', 0.6);
      G.shake?.(Math.min(0.5, (n / me.maxHp) * 2));
    }
    if (G.P.cls === 'warbrand') me.res = Math.min(100, me.res + Math.min(14, 3 + (n / me.maxHp) * 120));
    if (me.cast && !o.dot && !me.cast.ch) me.cast.t = Math.min(me.cast.d, me.cast.t + 0.25);
    if (me.mount) G.dismount();
    if (me.stealth) unstealth();
    if (me.sit) me.sit = 0;
    if (me.eat) {
      me.eat = null;
      unbuff(me, 'eat');
    }
  } else if (!o.dot && (u.dist ?? 0) < 45) {
    const v = clamp(1 - (u.dist || 0) / 45);
    A.play(crit ? 'crit' : o.melee ? 'hit' : A.SCHOOL_SOUND[o.school] || 'hit', v * (by === me ? 0.75 : 0.3));
    if (crit && by === me) G.shake?.(0.18);
    if (Math.random() < 0.3) U.snd(u, 1);
  }
  if (by === me) {
    me.fight = 5.5;
    if (hasOath(G.P, 'thirst')) heal(me, me, n * 0.06, 1);
    if (o.leech) heal(me, me, n * o.leech);
  }
  if (u.duel && u.hp <= u.maxHp * 0.02) {
    u.hp = 1;
    G.duelEnd?.(true, u);
    return n;
  }
  if (u.hp <= 0) {
    if (u === me && G.duel) {
      me.hp = 1;
      G.duelEnd(false);
      return n;
    }
    if (u === me && hasOath(G.P, 'dawn') && (me.dawn || 0) < G.time) {
      me.dawn = G.time + 180;
      me.hp = me.maxHp * 0.3;
      SP.shaft(me.pos, '#ffe9a0', 2, 1.4);
      G.ui?.say('Oath of One More Dawn saves you.', 'good');
      return n;
    }
    kill(u, by);
  }
  return n;
}
export function heal(by, u, n, quiet) {
  if (!u || u.dead) return;
  if (by?.T) n *= 1 + (by.T.heal || 0);
  if (u === G.me && hasOath(G.P, 'mend')) n *= 1.25;
  n = Math.round(n);
  if (u.kind === 'peer') {
    G.net?.heal(u, n);
    text(u, '+' + n, '#6aff7a');
    return;
  }
  const h = Math.min(n, u.maxHp - u.hp);
  u.hp += h;
  if (h > 0 && (u === G.me || by === G.me) && !(quiet && h < u.maxHp * 0.015)) text(u, '+' + h, '#6aff7a');
}
export function kill(u, by) {
  u.hp = 0;
  u.dead = 0.001;
  u.cast = null;
  u.buffs.length = 0;
  u.st.dead = true;
  u.st.speed = 0;
  if (u === G.me) {
    G.die(by);
    return;
  }
  U.snd(u, 0);
  u.hate.clear();
  if (G.target === u) {
    G.me.auto = 0;
  }
  G.onKill(u, by);
}
export function shotFrom(u, t, school, speed, done, o = {}) {
  const p = SP.chestOf(u);
  p.x += Math.sin(u.ry) * 0.6;
  p.z += Math.cos(u.ry) * 0.6;
  if (o.mesh) o.mesh.position.copy(p);
  A.play(school === 'arrow' || school === 'light' ? 'bow' : 'cast', clamp(1 - (u.dist || 0) / 40) * 0.5);
  G.fx.shoot(
    p,
    out => {
      if (t.gone || (t.dead && t.dead > 0.4)) return false;
      out.copy(t.pos).y += (t.height || 1.8) * 0.58;
      return true;
    },
    school,
    speed,
    p => done(p),
    o,
  );
}
// ---- the player's abilities -------------------------------------------------------------------------------
const me = () => G.me;
export const cdLeft = a => Math.max(0, (me().cds[a.id] || 0) - G.time);
export const costOf = a => Math.round((a.cost || 0) * (1 - Math.min(0.5, me().T.cost)));
export function why(a, t = G.target) {
  // a reason it cannot be used, or nothing
  const u = me(),
    P = G.P;
  if (u.dead) return 'You are dead.';
  if ((a.lv || 1) > P.lv) return `Learned at level ${a.lv}.`;
  if (cdLeft(a) > 0) return 'Not ready yet.';
  if (costOf(a) > u.res) return `Not enough ${CLASSES[P.cls].res.toLowerCase()}.`;
  if (has(u, 'stun')) return 'You are stunned.';
  if (u.swim && a.cast) return 'You cannot do that while swimming.';
  if (needsFoe(a)) {
    if (!t || t === u) return 'You have no target.';
    if (!U.hostile(t)) return 'You cannot attack that.';
    if (t.evade) return 'It is out of reach.';
    const d = gap(t);
    if (d > (a.range || 5)) return 'Too far away.';
    if (a.min && d < a.min) return 'Too close.';
    if (Math.abs(angDiff(u.ry, Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z))) > 1.9 && a.t !== 'charge')
      return 'You are facing the wrong way.';
    const b = lineBlocked(u.pos.x, u.pos.z, t.pos.x, t.pos.z, u.pos.y + 1.7, t.pos.y + Math.min(2, t.height || 1.7));
    if (b && d > 6) return 'Something is in the way.';
  }
  return '';
}
export const gap = t => Math.max(0, me().pos.distanceTo(t.pos) - (t.radius || 0.5) - 0.3);
export const needsFoe = a =>
  ['melee', 'bolt', 'dot', 'charge', 'channel', 'chain', 'behind'].includes(a.t) ||
  (a.t === 'ground' && a.at !== 'self');
const isMe = t => !t || t === me() || !(t.kind === 'peer' && !t.pvp); // healing goes to a selected friendly player, otherwise to yourself
export function use(a, quiet) {
  const u = me();
  if (!u || G.mode !== 'play') return;
  if (u.mount) G.dismount();
  if (needsFoe(a) && !U.attackable(G.target)) G.nextTarget?.(1);
  const w = why(a);
  if (w) {
    if (!quiet) {
      G.ui.err(w);
      A.play('err', 0.6);
    }
    return false;
  }
  if (u.cast) {
    if (u.cast.ch || u.cast.t < 0.35) {
      u.queue = { a, t: G.time + 0.45 };
    } else if (!quiet) G.ui.err('You are already casting.');
    return false;
  }
  if (u.gcd > 0 && !a.nogcd) {
    if (u.gcd < 0.45) u.queue = { a, t: G.time + 0.5 };
    return false;
  }
  const h = 1 + u.T.haste + mod(u, 'haste');
  if (u.sit) u.sit = 0;
  if (u.eat) {
    u.eat = null;
    unbuff(u, 'eat');
  }
  u.gcd = u.gcdD = Math.max(0.95, 1.45 / h);
  if (needsFoe(a)) {
    u.auto = 1;
    u.sheathT = 6;
  }
  const t = G.target;
  if (a.cast) {
    if (u.moving) {
      u.gcd = 0;
      G.ui.err('You cannot do that while moving.');
      return false;
    }
    const d = a.cast / h;
    u.cast = {
      n: a.n,
      t: d,
      d,
      a,
      tgt: t,
      fn: () => {
        const e =
          needsFoe(a) && (t.dead || t.gone || gap(t) > (a.range || 5) + 6)
            ? 'Your target is gone.'
            : costOf(a) > u.res
              ? 'Not enough ' + CLASSES[G.P.cls].res.toLowerCase() + '.'
              : '';
        if (e) {
          G.ui.err(e);
          return;
        }
        fire(a, t);
      },
    };
    A.play('cast', 0.6);
    return true;
  }
  fire(a, t);
  return true;
}
const cp = n => {
  const u = me();
  u.cp = clamp((u.cp || 0) + n, 0, 5);
  G.ui?.unit();
};
function fire(a, t) {
  const u = me(),
    P = G.P,
    T = u.T,
    b = T.base,
    F = G.fx;
  u.res = clamp(u.res - costOf(a) + (a.gen || 0), 0, 100);
  if (a.cd) u.cds[a.id] = G.time + a.cd;
  if (a.sig || a.lv >= 9 || a.racial) A.play(A.SCHOOL_SOUND[a.fx] || 'cast', 0.6);
  u.sheathT = 6;
  const strikeMul = u.amb && needsFoe(a) ? 1 + u.amb : 1;
  if (u.stealth && a.t !== 'stealth') {
    unstealth();
  }
  if (strikeMul > 1) u.amb = 0;
  let k = (a.k || 0) * strikeMul;
  if (a.exec && t && t.hp < t.maxHp * 0.35) k *= a.exec;
  if (a.fin) {
    k += a.fin * (u.cp || 0);
    u.cp = 0;
  }
  const D = (x, mul, o = {}) =>
    damage(u, x, b * mul * (0.92 + Math.random() * 0.16), { school: a.fx, leech: a.leech, ...o });
  const m = u.model,
    bow = CLASSES[P.cls].wep === 'bow';
  const extras = x => {
    if (x.dead) return;
    if (a.stun) buff(x, { id: a.id + 's', n: a.n, dur: a.stun, stun: 1, ico: a.ico, col: a.col, bad: 1 }, u);
    if (a.root) buff(x, { id: a.id + 'r', n: a.n, dur: a.root, root: 1, ico: a.ico, col: a.col, bad: 1 }, u);
    if (a.slow) buff(x, { id: a.id + 'w', n: a.n, dur: a.dur, slow: a.slow, ico: a.ico, col: a.col, bad: 1 }, u);
    if (a.dot) {
      const d = a.dotdur || a.dur;
      buff(
        x,
        {
          id: a.id + 'd',
          n: a.n,
          dur: d + 0.05,
          dps: (b * a.dot * strikeMul) / d,
          school: a.fx,
          ico: a.ico,
          col: a.col,
          bad: 1,
          end: a.burst
            ? () => {
                if (!x.dead) {
                  D(x, a.burst);
                  SP.impact(SP.chestOf(x), { id: 's_ew1' }, x);
                }
              }
            : null,
        },
        u,
      );
    }
    if (a.cp && P.cls === 'duskblade') cp(a.cp);
  };
  const near = (p, r, f) => {
    for (const x of [...G.units])
      if (
        U.attackable(x) &&
        dist2(x.pos.x, x.pos.z, p.x, p.z) < r + (x.radius || 0.5) &&
        Math.abs(x.pos.y - p.y) < 8 &&
        !(x.kind === 'mob' && (x.passive || x.neutral) && !x.hate.size && x !== t && G.set.safe !== 0)
      )
        f(x);
  };
  const mel =
    P.cls === 'warbrand'
      ? ['cleave', 'swing1', 'swing2']
      : P.cls === 'duskblade'
        ? ['stab', 'stabL', 'swing2']
        : ['swing1', 'swing2'];
  switch (a.t) {
    case 'melee':
      m.play(
        a.id === 'wb6' || a.id === 's_dw3'
          ? 'slam'
          : a.id === 'dw5'
            ? 'raise'
            : mel[(u.sw = ((u.sw || 0) + 1) % mel.length)],
        0.55,
      );
      SP.show(u, t, a);
      A.play('swing', 0.6);
      after(a.id === 'dw5' ? 0.36 : 0.16, () => {
        if (t.dead) return;
        D(t, k, { melee: 1 });
        extras(t);
      });
      break;
    case 'bolt':
    case 'dot':
      if (a.t === 'dot' && !a.bolt && (a.range || 5) < 10) {
        m.play(mel[0], 0.5);
        SP.show(u, t, a);
        D(t, k, { melee: 1 });
        extras(t);
        break;
      }
      if (a.id === 'ew3' || a.id === 'sc4') {
        m.play('cast', 0.5);
        SP.show(u, t, a);
        D(t, k);
        extras(t);
        break;
      }
      m.play(bow ? 'bow' : 'cast', 0.5);
      shotFrom(
        u,
        t,
        a.fx,
        bow ? 46 : a.id === 'ew5' ? 38 : 27,
        p => {
          SP.impact(p, a, t);
          if (!t.dead) {
            D(t, k, bow ? { school: 'arrow' } : {});
            extras(t);
          }
          if (a.aoe) near(t.pos, a.aoe, x => x !== t && D(x, k * 0.6));
        },
        SP.missile(a.fx, a.id),
      );
      break;
    case 'charge':
    case 'behind': {
      const e = t;
      u.dash = {
        to: e,
        sp: a.leap ? 26 : a.t === 'behind' ? 60 : 30,
        leap: a.leap,
        T: 0,
        max: 1.4,
        y0: u.pos.y,
        d0: Math.max(1, gap(e)),
        done: () => {
          u.ry = Math.atan2(e.pos.x - u.pos.x, e.pos.z - u.pos.z);
          if (a.t === 'behind') {
            const q = e.ry + Math.PI;
            u.pos.x = e.pos.x + Math.sin(q) * ((e.radius || 0.5) + 1.2);
            u.pos.z = e.pos.z + Math.cos(q) * ((e.radius || 0.5) + 1.2);
            u.ry = Math.atan2(e.pos.x - u.pos.x, e.pos.z - u.pos.z);
            F.burst(SP.chestOf(u), 'shadow', 22);
          }
          m.play(a.leap ? 'slam' : 'swing1', 0.5);
          if (a.aoe) {
            F.ring(u.pos, '#ffb060', a.aoe, 0.7);
            F.burst(u.pos, 'meteor', 50, { s: 1.6, v: 9, up: 1 });
            SP.rocks(u.pos, a.aoe, 18, 9);
            A.play('quake');
            G.shake?.(0.9);
            near(u.pos, a.aoe, x => {
              D(x, k);
              extras(x);
            });
          } else {
            F.burst(SP.chestOf(e), a.fx, 16);
            F.slash(SP.chestOf(u), u.ry, a.fx, 2);
            G.shake?.(0.25);
            D(e, k, { melee: 1 });
            extras(e);
          }
        },
      };
      if (a.t === 'behind') SP.show(u, t, { ...a, id: 'db7' });
      else SP.show(u, t, a);
      m.play(a.leap ? 'raise' : 'roar', 0.5);
      break;
    }
    case 'nova':
      m.play(P.cls === 'emberweaver' ? 'cast' : 'slam', 0.55);
      SP.show(u, null, a);
      after(0.1, () => {
        near(u.pos, a.r, x => {
          D(x, k);
          extras(x);
        });
        if (a.healk) heal(u, u, b * a.healk);
        if (a.shpct) {
          u.shield = u.maxHp * a.shpct;
          u.shT = 12;
        }
      });
      break;
    case 'buff':
      m.play('roar', 0.8);
      SP.show(u, null, a);
      buff(u, { id: a.id, n: a.n, dur: a.dur, mods: a.mods, ico: a.ico, col: a.col, aura: a.fx }, u);
      break;
    case 'heal':
    case 'hot': {
      const w = isMe(t) ? u : t;
      m.play('raise', 0.7);
      SP.show(u, w, a);
      A.play('heal', 0.7);
      if (a.pct) heal(u, u, u.maxHp * a.pct);
      else if (a.t === 'heal') heal(u, w, (T.wep * 0.5 + T.prim * 0.55) * a.k * (0.95 + Math.random() * 0.1));
      else {
        const n = ((T.wep * 0.5 + T.prim * 0.55) * a.k) / a.dur;
        if (w.kind === 'peer') heal(u, w, n * a.dur);
        else buff(w, { id: a.id, n: a.n, dur: a.dur + 0.05, hps: n, ico: a.ico, col: a.col, aura: a.fx }, u);
      }
      break;
    }
    case 'shield':
      m.play('raise', 0.6);
      SP.show(u, null, a);
      u.shield = a.pct ? u.maxHp * a.pct : (T.wep * 0.5 + T.prim * 0.55) * a.k;
      u.shT = a.dur;
      buff(
        u,
        {
          id: a.id,
          n: a.n,
          dur: a.dur,
          ico: a.ico,
          col: a.col,
          end: () => {
            u.shield = 0;
          },
        },
        u,
      );
      break;
    case 'ground': {
      const c = a.at === 'self' ? u.pos.clone() : t.pos.clone();
      c.y = height(c.x, c.z);
      m.play(bow ? 'bow' : 'raise', 0.7);
      if (a.fall) {
        SP.meteor(c, a.r, 1, () =>
          near(c, a.r, x => {
            D(x, k);
          }),
        );
        break;
      }
      SP.show(u, { pos: c }, a);
      for (let i = 0; i < a.ticks; i++)
        after(0.35 + (i * a.dur) / a.ticks, () => {
          near(c, a.r, x => {
            D(x, k, bow ? { school: 'arrow' } : {});
            if (a.slow) buff(x, { id: a.id + 'w', n: a.n, dur: 1.6, slow: a.slow, ico: a.ico, col: a.col, bad: 1 }, u);
          });
        });
      break;
    }
    case 'channel': {
      u.cast = {
        n: a.n,
        t: a.dur,
        d: a.dur,
        ch: 1,
        a,
        tgt: t,
        tick: 0,
        every: a.dur / a.ticks,
        hit: () => {
          if (t.dead || t.gone || gap(t) > a.range + 4) {
            u.cast = null;
            return;
          }
          if (a.beam) {
            F.beam(SP.chestOf(u), SP.chestOf(t), '#c8d8ff', 0.5, 0, 0.16);
            F.beam(SP.chestOf(u), SP.chestOf(t), '#ffffff', 0.4, 0.06, 0.06);
            F.burst(SP.chestOf(t), 'arcane', 12);
            SP.shaft(t.pos, '#b8c8ff', 0.8, 0.5, 10);
            D(t, k);
          } else if (a.melee) {
            const q = Math.random() * TAU,
              p = SP.chestOf(t);
            F.slash(p, q, 'shadow', 2.4, (Math.random() - 0.5) * 2.4);
            F.slash(p, q + 2, 'shadow', 1.9, (Math.random() - 0.5) * 2.4, -1);
            if (Math.random() < 0.5)
              F.smoke.add(
                p.x + Math.sin(q) * 1.6,
                p.y - 0.4,
                p.z + Math.cos(q) * 1.6,
                0,
                0.4,
                0,
                0.6,
                0.8,
                1.8,
                '#3a2a55',
                0.6,
              );
            F.burst(p, 'blood', 5, { light: 0, smoke: 0 });
            m.play(['stab', 'stabL'][(u.sw = 1 - (u.sw || 0))], 0.28);
            D(t, k, { melee: 1 });
            cp(a.cp || 0);
          } else {
            m.play('bow', 0.3);
            shotFrom(
              u,
              t,
              'arrow',
              50,
              p => {
                F.burst(p, 'arrow', 8);
                if (!t.dead) D(t, k, { school: 'arrow' });
              },
              SP.missile('arrow'),
            );
          }
        },
      };
      u.gcd = Math.max(u.gcd, a.dur);
      break;
    }
    case 'chain': {
      m.play('cast', 0.5);
      A.play('lightning');
      let from = SP.chestOf(u);
      const hit = new Set(),
        jump = (x, n, mul) => {
          const p = SP.chestOf(x);
          F.beam(from, p, '#ffffff', 0.22, 0.4, 0.025);
          F.beam(from, p, '#4a90ff', 0.4, 0.6, 0.07);
          F.beam(from, p, '#7ab8ff', 0.3, 0.9, 0.03);
          F.burst(p, 'lightning', 18);
          F.ring(x.pos, '#a8d0ff', 1.8, 0.3);
          hit.add(x);
          D(x, mul);
          from = p;
          if (n > 1)
            after(0.13, () => {
              let bst = null,
                bd = 13;
              for (const y of G.units)
                if (U.attackable(y) && !hit.has(y) && !(y.kind === 'mob' && (y.passive || y.neutral) && !y.hate.size)) {
                  const d = dist2(y.pos.x, y.pos.z, x.pos.x, x.pos.z);
                  if (d < bd) {
                    bd = d;
                    bst = y;
                  }
                }
              if (bst) jump(bst, n - 1, mul * 0.8);
            });
        };
      jump(t, a.n2 || 3, k);
      break;
    }
    case 'blink': {
      SP.show(u, null, a);
      let q = u.pos.clone();
      for (let i = 0; i < a.dist * 2; i++) {
        const n = q.clone();
        n.x += Math.sin(u.ry) * 0.5;
        n.z += Math.cos(u.ry) * 0.5;
        const x = n.x,
          z = n.z;
        collide(n, 0.45, n.y);
        if (
          Math.hypot(n.x - x, n.z - z) > 0.2 ||
          Math.abs(height(n.x, n.z) - height(q.x, q.z)) > 0.75 ||
          Math.hypot(n.x, n.z) > 660
        )
          break;
        n.y = Math.max(height(n.x, n.z), q.y > height(q.x, q.z) + 0.5 ? q.y : -9);
        q = n;
      }
      u.pos.copy(q);
      for (const id of [...u.buffs]) if (id.root) unbuff(u, id.id);
      after(0.02, () => SP.show(u, null, a));
      break;
    }
    case 'back':
      SP.show(u, null, a);
      u.vy = 5.4;
      u.air = 1;
      u.pos.y += 0.1;
      u.mv = [-Math.sin(u.ry) * 15, -Math.cos(u.ry) * 15];
      for (const id of [...u.buffs]) if (id.slow || id.root) unbuff(u, id.id);
      break;
    case 'leap':
      SP.show(u, null, a);
      u.vy = 11;
      u.air = 1;
      u.glide = 1;
      u.pos.y += 0.1;
      u.mv = [Math.sin(u.ry) * 13, Math.cos(u.ry) * 13];
      u.fallY = -1e9;
      break;
    case 'stealth':
      SP.show(u, null, a);
      u.stealth = 1;
      u.stT = a.dur;
      if (a.amb) u.amb = a.amb;
      u.auto = 0;
      for (const x of G.units)
        if (x.kind === 'mob' && x.hate.has(u) && !x.boss) {
          x.hate.delete(u);
          if (!x.hate.size) U.reset(x);
        } else if (x.kind === 'rival') x.hate.delete(u);
      buff(u, { id: 'stealth', n: a.n, dur: a.dur, ico: a.ico, col: a.col }, u);
      break;
    case 'pet': {
      m.play('raise', 0.8);
      SP.show(u, null, a);
      A.play('done', 0.3);
      callPet(a.pet || 'wolf');
      break;
    }
  }
  if (a.t !== 'pet') G.net?.act?.(a, t);
  G.ui?.unit();
  G.ui?.bar();
}
export function callPet(k) {
  for (const p of [...(G.pets || [])]) {
    G.pets.splice(G.pets.indexOf(p), 1);
    U.removeUnit(p);
  }
  const u = me(),
    T = u.T,
    L = G.P.lv,
    bo = 1 + T.pet,
    wolf = k === 'wolf';
  const p = U.unit({
    kind: 'pet',
    pet: k,
    owner: u,
    n: wolf ? 'Greymuzzle' : 'Tusk',
    lv: L,
    ghost: wolf,
    m: {
      m: k,
      o: wolf
        ? { c: '#8fe8e0', c2: '#3aa0a8', c3: '#e8ffff', s: 1.1, eye: '#ffffff', eg: 1 }
        : { c: '#6a5040', c2: '#2c211a', c3: '#8a745c', s: 1, mane: '#241a14' },
    },
    v: 1,
    height: 1.2,
    radius: 0.6,
  });
  p.maxHp = p.hp = Math.round((60 + 17 * L) * (1 + T.pet * 0.7));
  p.hit = T.base * 0.55 * bo;
  p.pos.copy(u.pos);
  p.pos.x -= 2;
  p.ry = u.ry;
  p.reach = 2.4;
  p.T = null;
  (G.pets = G.pets || []).push(p);
}
export function unstealth() {
  const u = me();
  u.stealth = 0;
  unbuff(u, 'stealth');
}
// one frame of the player's casting, swinging and recovery
export function tickMe(dt) {
  const u = me(),
    P = G.P,
    T = u.T,
    C = CLASSES[P.cls];
  u.gcd = Math.max(0, u.gcd - dt);
  u.fight = Math.max(0, u.fight - dt);
  let chased = 0;
  for (const x of G.units)
    if (!x.dead && !x.evade && x.hate.has(u) && !x.passive) {
      chased = 1;
      break;
    }
  const was = u.combat;
  u.combat = u.fight > 0 || chased;
  if (u.combat !== was) G.ui?.combat(u.combat);
  u.long = u.combat ? (u.long || 0) + dt : 0;
  tickBuffs(u, dt);
  if (u.dead) return;
  if (u.stealth && (u.stT -= dt) <= 0) {
    unstealth();
    u.amb = 0;
  }
  const fury = C.res === 'Fury',
    mana = C.res === 'Mana';
  u.res = clamp(
    u.res +
      dt *
        (fury
          ? u.combat
            ? 0
            : -2.5
          : mana
            ? u.combat
              ? TUNE.mp + clamp(((u.long || 0) - 18) / 12) * 2.4
              : TUNE.rest
            : C.res === 'Focus'
              ? 9
              : 10.5),
    0,
    100,
  );
  if (!u.combat) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * dt * 0.028 * (1 + T.regen) * (u.sit ? 1.6 : 1));
    if (u.cp && Math.random() < dt * 0.1) cp(-1);
  }
  if (u.eat) {
    u.hp = Math.min(u.maxHp, u.hp + u.eat.r * dt);
    u.res = Math.min(100, u.res + (fury ? 0 : 9 * dt));
    if ((u.eat.t -= dt) <= 0 || !u.sit) {
      u.eat = null;
      unbuff(u, 'eat');
    }
  }
  if (u.cast) {
    const c = u.cast;
    c.t -= dt;
    if (c.ch) {
      c.tick -= dt;
      if (c.tick <= 0) {
        c.tick += c.every;
        c.hit();
      }
    } else if (Math.random() < dt * 40) {
      const s = c.a?.fx || 'light',
        o = V();
      for (const h of ['handR', 'handL']) {
        u.model.boneWorld(h, o);
        G.fx.glow.add(
          o.x,
          o.y,
          o.z,
          Math.random() - 0.5,
          0.5,
          Math.random() - 0.5,
          0.35,
          0.42,
          0.05,
          (SCHOOL[s] || SCHOOL.light)[1],
          0.8,
        );
      }
      if (Math.random() < 0.3) G.fx.aura(u.pos, s, 1.4, 0.8);
    }
    if (u.moving && !c.move) {
      u.cast = null;
      if (!c.ch) {
        u.gcd = 0;
        G.ui.err('Interrupted.');
      }
    } else if (c.t <= 0) {
      u.cast = null;
      if (!c.ch) c.fn();
    }
  }
  if (u.queue && !u.cast && u.gcd <= 0) {
    const q = u.queue;
    u.queue = null;
    if (q.t > G.time - 0.2) use(q.a, 1);
  }
  const t = G.target;
  if (u.auto && !U.attackable(t)) u.auto = 0;
  u.swing -= dt;
  if (u.auto && u.swing <= 0 && !u.cast && !u.mount && !has(u, 'stun')) {
    const bow = C.wep === 'bow',
      cast = /staff/.test(C.wep),
      R = bow ? 34 : 3.2,
      d = gap(t);
    if (
      d < R &&
      Math.abs(angDiff(u.ry, Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z))) < 1.7 &&
      !(bow && u.moving && d > 34)
    ) {
      const sp = { greatsword: 2.6, greataxe: 2.8, mace: 2.3, dagger: 1.6, bow: 2.4 }[P.eq.main?.w] || 2.6;
      u.swing = sp / (1 + T.haste + mod(u, 'haste'));
      u.sheathT = 6;
      if (u.stealth) unstealth();
      const n = T.base * sp * 0.3 * (cast ? 0.6 : 1);
      if (bow) {
        u.model.play('bow', 0.5);
        shotFrom(
          u,
          t,
          'arrow',
          46,
          p => {
            G.fx.burst(p, 'arrow', 5, { light: 0 });
            if (!t.dead) damage(u, t, n * (0.9 + Math.random() * 0.2), { school: 'arrow' });
          },
          SP.missile('arrow'),
        );
      } else {
        u.sw = ((u.sw || 0) + 1) % 2;
        u.model.play(P.cls === 'duskblade' ? ['stab', 'stabL'][u.sw] : ['swing1', 'swing2'][u.sw], 0.55);
        A.play('swing', 0.4);
        after(0.17, () => {
          if (t.dead) return;
          damage(u, t, n * (0.9 + Math.random() * 0.2), { melee: 1 });
          if (fury) u.res = Math.min(100, u.res + 13);
        });
      }
    }
  }
}
