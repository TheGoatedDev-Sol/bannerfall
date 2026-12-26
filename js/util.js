// Shared maths: seeded random numbers, noise, easing and colour helpers.
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function RNG(seed = 1) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = a => a[Math.floor(r() * a.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}
export const hashStr = s => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const P = new Uint8Array(512);
{
  const r = RNG(90210);
  const a = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = a[i & 255];
}
export function noise(x, y) {
  // value noise, 0..1
  const xi = Math.floor(x),
    yi = Math.floor(y);
  let fx = x - xi,
    fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const X = xi & 255,
    Y = yi & 255;
  const h = (a, b) => P[P[a & 255] + (b & 255)] / 255;
  return lerp(lerp(h(X, Y), h(X + 1, Y), fx), lerp(h(X, Y + 1), h(X + 1, Y + 1), fx), fy);
}
export const fbm = (x, y, o = 4) => {
  let v = 0,
    a = 0.5,
    t = 0;
  for (let i = 0; i < o; i++) {
    v += a * noise(x, y);
    t += a;
    a *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
  }
  return v / t;
};
export const ridge = (x, y, o = 4) => {
  let v = 0,
    a = 0.5,
    t = 0;
  for (let i = 0; i < o; i++) {
    v += a * (1 - Math.abs(noise(x, y) * 2 - 1));
    t += a;
    a *= 0.5;
    x = x * 2.1 + 5.3;
    y = y * 2.1 + 1.7;
  }
  return v / t;
};
export const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
