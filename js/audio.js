// All sound is made in the browser: short synthesised effects and slow music that changes with the zone.
let ac = null,
  out,
  sfx,
  mus,
  noiseB,
  zone = -1,
  night = 0,
  timer = 0,
  step = 0;
export const vol = { sfx: 0.6, music: 0.4 };
export function start() {
  if (ac) {
    ac.resume?.().catch(() => {});
    return;
  }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    sfx = ac.createGain();
    mus = ac.createGain();
    const rv = ac.createConvolver(),
      L = ac.sampleRate * 2.4,
      ir = ac.createBuffer(2, L, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6);
    }
    rv.buffer = ir;
    const w = ac.createGain();
    w.gain.value = 0.5;
    mus.connect(out);
    mus.connect(rv);
    rv.connect(w);
    w.connect(out);
    const w2 = ac.createGain();
    w2.gain.value = 0.12;
    sfx.connect(out);
    sfx.connect(w2);
    w2.connect(rv);
    noiseB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const n = noiseB.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    setVol();
    ac.resume?.().catch(() => {});
  } catch {
    ac = null;
  }
}
export function setVol() {
  if (!ac) return;
  sfx.gain.value = vol.sfx;
  mus.gain.value = vol.music * 0.5;
}
const env = (g, t, a, d, v) => {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
};
function tone(f, d, v, o = {}) {
  const t = ac.currentTime + (o.at || 0),
    s = ac.createOscillator(),
    g = ac.createGain();
  s.type = o.type || 'sine';
  s.frequency.setValueAtTime(f, t);
  if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + d);
  env(g, t, o.a ?? 0.005, d, v);
  let n = s;
  if (o.lp) {
    const l = ac.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = o.lp;
    s.connect(l);
    n = l;
  }
  n.connect(g);
  g.connect(o.bus || sfx);
  s.start(t);
  s.stop(t + d + (o.a || 0) + 0.05);
  return s;
}
function noise(d, v, f, o = {}) {
  const t = ac.currentTime + (o.at || 0),
    s = ac.createBufferSource(),
    b = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = noiseB;
  s.loop = true;
  b.type = o.type || 'bandpass';
  b.Q.value = o.q ?? 1;
  b.frequency.setValueAtTime(f, t);
  if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + d);
  env(g, t, o.a ?? 0.004, d, v);
  s.connect(b);
  b.connect(g);
  g.connect(sfx);
  s.start(t, Math.random());
  s.stop(t + d + (o.a || 0) + 0.05);
}
const R = (a, b) => a + Math.random() * (b - a);
const bank = {
  swing: v => noise(0.18, 0.35 * v, 900, { to: 2600, q: 0.8, a: 0.03 }),
  hit: v => {
    noise(0.09, 0.7 * v, 420, { type: 'lowpass' });
    tone(R(110, 140), 0.12, 0.5 * v, { to: 50 });
    noise(0.05, 0.3 * v, 2600);
  },
  crit: v => {
    bank.hit(v * 1.2);
    tone(720, 0.25, 0.16 * v, { type: 'triangle', to: 1400 });
  },
  clang: v => {
    for (const f of [820, 1340, 2210]) tone(f * R(0.97, 1.03), 0.35, 0.09 * v, { type: 'triangle' });
    noise(0.05, 0.3 * v, 4000);
  },
  hurt: v => {
    noise(0.12, 0.5 * v, 300, { type: 'lowpass' });
    tone(95, 0.14, 0.45 * v, { to: 55 });
  },
  bow: v => {
    noise(0.12, 0.4 * v, 1800, { to: 500 });
    tone(190, 0.12, 0.3 * v, { type: 'triangle', to: 80 });
  },
  step: v => noise(0.06, 0.11 * v, R(260, 420), { type: 'lowpass' }),
  stepw: v => noise(0.14, 0.16 * v, R(700, 1100), { q: 0.6 }),
  splash: v => noise(0.4, 0.5 * v, 900, { to: 300, q: 0.5 }),
  jump: v => noise(0.1, 0.1 * v, 600),
  land: v => {
    noise(0.09, 0.28 * v, 220, { type: 'lowpass' });
  },
  fire: v => {
    noise(0.5, 0.5 * v, 500, { to: 160, q: 0.5 });
    tone(90, 0.35, 0.4 * v, { to: 40 });
  },
  frost: v => {
    for (let i = 0; i < 5; i++) tone(R(1800, 4200), 0.22, 0.06 * v, { type: 'triangle', at: i * 0.03 });
    noise(0.25, 0.25 * v, 5200, { q: 2 });
  },
  holy: v => {
    for (const [i, f] of [523, 659, 784, 1046].entries()) tone(f, 0.7, 0.09 * v, { at: i * 0.04, type: 'triangle' });
  },
  nature: v => {
    noise(0.3, 0.25 * v, 1400, { to: 500 });
    tone(330, 0.3, 0.12 * v, { type: 'triangle', to: 220 });
  },
  shadow: v => {
    tone(160, 0.5, 0.3 * v, { type: 'sawtooth', to: 60, lp: 700 });
    noise(0.35, 0.18 * v, 700, { to: 200 });
  },
  arcane: v => {
    tone(500, 0.35, 0.14 * v, { type: 'triangle', to: 1500 });
    tone(760, 0.35, 0.1 * v, { type: 'sine', to: 300 });
  },
  lightning: v => {
    noise(0.35, 0.7 * v, 3000, { to: 300, q: 0.4 });
    noise(0.05, 0.6 * v, 6000);
  },
  quake: v => {
    tone(60, 0.7, 0.8 * v, { to: 28 });
    noise(0.5, 0.6 * v, 160, { type: 'lowpass' });
  },
  cast: v => {
    noise(0.5, 0.1 * v, 800, { to: 2400, a: 0.3 });
    tone(220, 0.5, 0.05 * v, { to: 440, a: 0.3, type: 'triangle' });
  },
  heal: v => {
    for (const [i, f] of [440, 554, 659, 880].entries()) tone(f, 0.5, 0.09 * v, { at: i * 0.06 });
  },
  coin: v => {
    tone(2300, 0.12, 0.1 * v, { type: 'triangle' });
    tone(3100, 0.2, 0.08 * v, { type: 'triangle', at: 0.06 });
  },
  loot: v => {
    noise(0.12, 0.2 * v, 1500);
    tone(600, 0.12, 0.08 * v, { type: 'triangle' });
  },
  equip: v => {
    noise(0.08, 0.3 * v, 1200);
    tone(420, 0.1, 0.12 * v, { type: 'triangle', at: 0.04 });
    tone(1240, 0.12, 0.06 * v, { type: 'triangle', at: 0.05 });
  },
  ui: v => tone(700, 0.05, 0.05 * v, { type: 'triangle' }),
  open: v => noise(0.12, 0.13 * v, 1100, { to: 2200 }),
  err: v => tone(180, 0.16, 0.13 * v, { type: 'square', lp: 700 }),
  quest: v => {
    for (const [i, f] of [392, 523, 659, 784].entries()) tone(f, 0.6, 0.13 * v, { at: i * 0.11, type: 'triangle' });
  },
  done: v => {
    for (const [i, f] of [392, 494, 587, 784, 988].entries()) {
      tone(f, 0.8, 0.13 * v, { at: i * 0.1, type: 'triangle' });
      tone(f / 2, 0.8, 0.08 * v, { at: i * 0.1 });
    }
  },
  level: v => {
    for (const [i, f] of [262, 330, 392, 523, 659, 784, 1046].entries()) {
      tone(f, 1.4, 0.13 * v, { at: i * 0.08, type: 'triangle' });
      tone(f * 1.5, 1.2, 0.05 * v, { at: i * 0.08 + 0.05 });
    }
    noise(1.2, 0.12 * v, 6000, { a: 0.5 });
    tone(65, 1.6, 0.5 * v, { at: 0.1 });
  },
  bell: v => {
    for (const [f, d] of [
      [220, 2.6],
      [331, 2],
      [552, 1.4],
      [881, 0.9],
    ])
      tone(f, d, 0.14 * v);
  },
  horn: v => {
    for (const f of [147, 220, 294]) tone(f, 1.6, 0.16 * v, { type: 'sawtooth', lp: 700, a: 0.15 });
  },
  death: v => {
    for (const [i, f] of [330, 294, 247, 196].entries()) tone(f, 1.2, 0.14 * v, { at: i * 0.28, type: 'triangle' });
  },
  hoof: v => {
    noise(0.05, 0.22 * v, 340, { type: 'lowpass' });
    tone(120, 0.05, 0.14 * v, { to: 70 });
  },
};
// voices of animals by build and temper
export function voice(kind, size = 1, v = 1, hurt = 0) {
  if (!ac || v < 0.03) return;
  const f =
      ((kind === 'bird'
        ? 900
        : kind === 'cat'
          ? 150
          : kind === 'dog'
            ? 210
            : kind === 'bear'
              ? 95
              : kind === 'pig'
                ? 170
                : kind === 'huge'
                  ? 70
                  : kind === 'hiss'
                    ? 0
                    : kind === 'deer'
                      ? 330
                      : 150) /
        Math.sqrt(size)) *
      R(0.92, 1.08),
    d = hurt ? 0.22 : kind === 'huge' ? 1.3 : 0.6;
  if (kind === 'gob') {
    for (let i = 0; i < (hurt ? 1 : 4); i++)
      tone(R(300, 460) / size, 0.1, 0.13 * v, {
        type: 'sawtooth',
        to: R(180, 340) / size,
        at: i * R(0.09, 0.13),
        lp: 1900,
      });
    return;
  }
  if (kind === 'hiss') {
    noise(d, 0.3 * v, 4200, { q: 0.6, a: 0.08 });
    return;
  }
  if (kind === 'bird') {
    for (let i = 0; i < 3; i++)
      tone(f * R(0.9, 1.2), 0.12, 0.12 * v, { type: 'sawtooth', to: f * 0.6, at: i * 0.13, lp: 2400 });
    return;
  }
  const t = ac.currentTime,
    o = ac.createOscillator(),
    m = ac.createOscillator(),
    mg = ac.createGain(),
    l = ac.createBiquadFilter(),
    g = ac.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f * (kind === 'dog' ? 1.2 : 0.8), t);
  o.frequency.linearRampToValueAtTime(f * 1.25, t + d * 0.3);
  o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d);
  m.frequency.value = kind === 'deer' ? 9 : R(24, 38);
  mg.gain.value = f * 0.28;
  m.connect(mg);
  mg.connect(o.frequency);
  l.type = 'lowpass';
  l.Q.value = 4;
  l.frequency.setValueAtTime(f * 3, t);
  l.frequency.linearRampToValueAtTime(f * 7, t + d * 0.35);
  l.frequency.linearRampToValueAtTime(f * 2, t + d);
  env(g, t, d * 0.15, d * 0.85, 0.5 * v);
  o.connect(l);
  l.connect(g);
  g.connect(sfx);
  o.start(t);
  m.start(t);
  o.stop(t + d + 0.1);
  m.stop(t + d + 0.1);
  noise(d, 0.16 * v, f * 5, { q: 0.5, a: d * 0.2 });
}
export const play = (n, v = 1) => {
  if (ac && v > 0.03 && vol.sfx > 0) (bank[n] || bank.ui)(v);
};
export const SCHOOL_SOUND = {
  fire: 'fire',
  meteor: 'fire',
  frost: 'frost',
  holy: 'holy',
  sunburst: 'holy',
  light: 'holy',
  nature: 'nature',
  poison: 'nature',
  spirit: 'arcane',
  arcane: 'arcane',
  shadow: 'shadow',
  lightning: 'lightning',
  quake: 'quake',
  blood: 'hit',
  phys: 'hit',
  steel: 'clang',
  wind: 'swing',
  arrow: 'bow',
  arrows: 'bow',
};
// Music: root, scale, tempo and colour for each zone
const M = [
  [98, [0, 2, 3, 5, 7, 8, 10], 0.62, 'sawtooth'],
  [146.8, [0, 2, 4, 5, 7, 9, 11], 0.5, 'triangle'],
  [130.8, [0, 2, 3, 6, 7, 9, 10], 0.72, 'sine'],
  [123.5, [0, 2, 4, 6, 7, 9, 10], 0.46, 'triangle'],
  [110, [0, 1, 3, 5, 7, 8, 10], 0.8, 'sine'],
  [116.5, [0, 2, 3, 5, 7, 10, 12], 0.74, 'triangle'],
  [92.5, [0, 1, 4, 5, 7, 8, 10], 0.56, 'sawtooth'],
];
const deg = (m, n) => m[0] * Math.pow(2, (m[1][((n % 7) + 7) % 7] + 12 * Math.floor(n / 7)) / 12);
let mel = 7,
  chord = 0,
  combat = 0;
export function music(dt, z, nt, fight) {
  if (!ac || vol.music <= 0) return;
  combat += ((fight ? 1 : 0) - combat) * Math.min(1, dt * 1.2);
  if (z !== zone) {
    zone = z;
    step = 0;
  }
  night = nt;
  timer -= dt;
  if (timer > 0) return;
  const m = M[z < 0 ? 1 : z],
    b = m[2] * (1 - combat * 0.4);
  timer += b;
  if (timer < -0.5) timer = 0;
  const s = step++ % 32,
    t = o => ({ bus: mus, ...o });
  if (s % 16 === 0) {
    chord = [0, 3, 4, 5, 2, 0][Math.floor(Math.random() * 6)];
    for (const [i, k] of [0, 2, 4, 7].entries())
      tone(
        deg(m, chord + k) * (i ? 1 : 0.5),
        b * 17,
        i ? 0.05 : 0.1,
        t({ type: m[3], lp: 700 + 300 * (1 - night), a: b * 4 }),
      );
  }
  if (Math.random() < (s % 2 ? 0.28 : 0.66) * (combat > 0.5 ? 0.4 : 1)) {
    mel += Math.round(R(-2.4, 2.4));
    if (mel < 5) mel += 3;
    if (mel > 16) mel -= 4;
    const n = s % 8 === 0 ? chord + 7 + [0, 2, 4][Math.floor(Math.random() * 3)] : mel;
    const f = deg(m, n);
    tone(f, 1.6, 0.085, t({ type: 'triangle' }));
    tone(f * 2, 0.9, 0.025, t({}));
    if (Math.random() < 0.2) tone(deg(m, n + 2), 1.4, 0.05, t({ at: b / 2, type: 'triangle' }));
  }
  if (combat > 0.3) {
    if (s % 4 === 0) tone(62, 0.3, 0.5 * combat, t({ to: 34 }));
    if (s % 4 === 3 || s % 8 === 6) tone(92, 0.16, 0.28 * combat, t({ to: 50 }));
    if (s % 2 === 0) tone(deg(m, chord) * 0.5, b * 1.2, 0.1 * combat, t({ type: 'sawtooth', lp: 420 }));
  }
}
