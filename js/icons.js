// Painted square icons for abilities and items, drawn on demand and kept as images.
import { setLook } from './items.js';
import { WEAPON_TIERS, QUAL } from './data.js';
const mem = new Map();
const P = {
  // glyphs in a 64 by 64 box
  sword: 'M46 8l8 2 2 8-28 27-10-10zM16 37l11 11-4 4-4-3-8 8-5-5 8-8-3-4z',
  axe: 'M40 6c12 2 18 10 18 22-8-4-14-4-20 0L16 58l-7-6 24-26c4-6 8-12 7-20z',
  mace: 'M42 6l6 5 8 0 1 8 4 6-5 6-1 8-8 0-6 4-6-6-20 21-8-8 21-20-5-6 5-7 0-8 8 0z',
  dagger: 'M54 6c2 16-8 28-22 36l-9-9C32 20 40 10 54 6zM20 34l11 11-4 4-4-3-9 9-5-5 9-9-3-4z',
  bow: 'M16 6c26 4 40 22 42 42l-5-1C48 30 36 16 18 11zM15 9l3 0 37 38-3 3zM8 56l26-28 3 3-26 28zM42 22l-3 13 4 0 6-6z',
  arrow: 'M58 6L52 28 45 21 22 44 24 52 14 58 12 52 6 50 12 40 20 42 43 19 36 12z',
  shield: 'M32 5c8 6 16 8 24 8 0 22-6 38-24 47C14 51 8 35 8 13c8 0 16-2 24-8zm0 9v36c10-7 14-18 15-30-6 0-10-2-15-6z',
  heart: 'M32 56C12 42 6 32 7 21c1-12 18-16 25-3 7-13 24-9 25 3 1 11-5 21-25 35z',
  flame:
    'M34 4c4 14 20 20 18 38-1 12-10 18-20 18S13 54 12 42c-1-9 5-14 8-22 3 4 4 6 5 10 7-8 10-16 9-26zm-2 32c-5 6-8 9-7 14s4 6 7 6 7-2 7-7-4-7-7-13z',
  snow: 'M29 4h6v14l9-7 4 5-13 9v4l4-2 11-13 6 3-6 11 12 3-1 6-16 1-4 3 4 3 16 1 1 6-12 3 5 11-6 3-11-13-3-2v4l13 9-4 5-9-7v5h-6v-5l-9 7-4-5 13-9v-4l-4 2L15 53l-6-3 6-11-12-3 1-6 16-1 4-3-4-3-16-1-1-6 12-3-5-11 6-3 11 13 3 2v-4L16 16l4-5 9 7z',
  drop: 'M32 5c10 16 19 25 19 37 0 11-9 18-19 18s-19-7-19-18C13 30 22 21 32 5zm-9 35c0 8 5 12 10 13-5-4-7-8-6-15z',
  moon: 'M42 6C22 10 16 30 26 44c7 10 20 11 29 6C48 60 32 63 20 54 6 43 6 22 20 11 27 6 35 4 42 6z',
  sun: 'M32 19a13 13 0 110 26 13 13 0 010-26zM29 3h6l1 11h-8zM29 61h6l1-11h-8zM3 29v6l11 1v-8zM61 29v6l-11 1v-8zM11 15l4-4 9 7-6 6zM53 15l-4-4-9 7 6 6zM11 49l4 4 9-7-6-6zM53 49l-4 4-9-7 6-6z',
  star: 'M32 4l8 19 21 2-16 14 5 21-18-11-18 11 5-21L3 25l21-2z',
  leaf: 'M56 6C30 6 10 16 9 38c0 6 2 10 5 13 8-16 18-24 30-30-12 9-21 19-26 34l-6 5 4 1 5-7c22 4 38-18 35-48z',
  paw: 'M32 30c10 0 18 12 16 20-2 9-10 6-16 6s-14 3-16-6c-2-8 6-20 16-20zM14 20c5 0 8 6 7 11s-6 5-9 1-3-12 2-12zM50 20c-5 0-8 6-7 11s6 5 9 1 3-12-2-12zM25 7c5 0 7 6 6 11s-6 6-9 1-2-12 3-12zM39 7c-5 0-7 6-6 11s6 6 9 1 2-12-3-12z',
  fist: 'M14 22c0-6 8-7 9-2 0-7 10-8 11-1 1-6 10-5 11 1 2-5 9-3 9 3v14c0 14-8 22-20 22S14 50 13 38zM13 38c4 4 10 4 16 1l12-2-1-5-14 1c-5 0-10-1-13-3z',
  eye: 'M32 14c14 0 24 10 29 18-5 8-15 18-29 18S8 40 3 32c5-8 15-18 29-18zm0 6a12 12 0 100 24 12 12 0 000-24zm0 6a6 6 0 110 12 6 6 0 010-12z',
  wind: 'M6 22h30c8 0 8-10 1-10-4 0-6 3-5 6l-6 0c0-8 6-12 12-12 14 0 14 22-2 22H6zM6 32h42c14 0 14 20 1 20-7 0-11-5-10-10h6c0 6 8 5 8-1 0-3-2-4-5-4H6zM10 42h20c10 0 9 15 0 15-5 0-8-3-8-7h5c1 3 5 2 5-1 0-2-1-2-3-2H10z',
  swirl:
    'M32 6c16 0 27 12 26 27-1 13-11 22-23 21-10-1-17-9-16-18 1-8 7-13 14-12 6 1 10 6 9 12-1 4-4 7-8 6l1-5c4-1 3-7-2-7-9 0-10 14-1 17 9 2 17-5 17-14C49 21 42 13 32 13 20 13 12 23 13 35c1 9 6 17 14 21C14 54 6 44 6 32 6 17 18 6 32 6z',
  root: 'M30 4h6c-1 10 0 16 4 22 6-1 10-6 12-12l5 3c-3 8-8 13-15 15 1 8 6 12 16 13l-1 6c-8 0-14-2-18-7-1 6 1 11 6 15l-5 3c-6-5-8-10-8-17-4 8-10 14-20 15l-2-6c10-1 16-8 18-17-8 3-15 2-22-2l3-5c7 4 14 3 19-1 3-7 3-16 2-25z',
  boot: 'M22 5h20l-2 28c3 6 18 8 19 16v9H36l-4-5-3 5H18c-2-10 5-22 4-34z',
  bolt: 'M38 3L12 36h15L20 61l32-36H36z',
  thorn:
    'M8 58C20 44 26 34 28 22L16 14l14 2C33 8 38 5 44 4c-5 5-7 9-7 14l17-5-17 13c-1 6-3 11-6 16l20-4-24 10c-5 5-11 9-19 10z',
  storm:
    'M18 34C6 34 4 18 16 17 18 5 38 3 42 15c14-2 18 18 4 19zM22 38l-8 11h7l-4 12 14-16h-7l5-7zM42 38l-7 9h6l-3 10 12-14h-6l4-5z',
  spear: 'M59 5L52 27l-7-5L12 55l-7 4 4-7 33-33-5-7z',
  roar: 'M8 14l20 6c6 2 8 8 8 12s-2 10-8 12L8 50l8-12-6-6 6-6zM42 16c10 8 10 24 0 32l-3-4c6-6 6-18 0-24zM51 8c14 13 14 35 0 48l-4-4c12-11 12-29 0-40z',
  meteor: 'M60 4L42 30a17 17 0 11-9-12zM26 28a11 11 0 100 22 11 11 0 000-22zM50 4L36 15l-5-2zM60 16L46 32l-1-5z',
  fan: 'M32 60L6 18l8-3 8 6 1-13h7l2 12 4-12h7l-1 13 9-6 7 4z',
  cross: 'M12 6l20 18L52 6l6 6-18 20 18 20-6 6-20-18-20 18-6-6 18-20L6 12z',
  burst: 'M32 2l5 17 15-9-9 15 18 7-18 5 9 16-15-10-5 18-5-18-15 10 9-16L2 32l19-7-9-15 15 9z',
  wisp: 'M34 6c10 6 20 14 18 28-2 12-12 18-22 16C20 48 16 40 19 32c-6 4-8 10-6 18C4 42 8 26 20 20c8-3 14-6 14-14zm-3 22a8 8 0 100 16 8 8 0 000-16z',
  wing: 'M4 14C24 8 46 10 60 6 60 24 50 32 40 36c4 2 8 2 11 1-6 8-14 10-21 9 2 3 5 5 8 5-16 8-26-2-28-14z',
  whip: 'M10 56l8-14 6 4-8 14zM20 40C26 20 40 8 54 14c10 5 6 18-4 18-8 0-8-9-2-10 4 0 4 4 2 5 4 0 6-6 0-8C40 16 32 28 27 43z',
  volley: 'M12 4l6 24-4-2-2 12-3-12-4 2zM32 12l7 26-5-2-2 14-3-14-5 2zM52 4l6 24-4-2-2 12-3-12-4 2zM8 52h48v5H8z',
  ring: 'M32 6a26 26 0 110 52 26 26 0 010-52zm0 7a19 19 0 100 38 19 19 0 000-38zm0 7l4 8 8 4-8 4-4 8-4-8-8-4 8-4z',
  rain: 'M18 28C6 28 5 14 16 13 18 3 38 2 42 12c13-1 16 16 4 16zM16 34l-5 12M28 34l-6 16M40 34l-6 14M50 34l-6 14M14 34h5l-6 14h-5zM29 34h5l-8 20h-5zM45 34h5l-7 17h-5z',
  bomb: 'M28 20a20 20 0 110 40 20 20 0 010-40zM36 16l8 6-5 6-8-6zM42 14C46 6 54 6 56 12l4-4-2 8 5 2-7 2-2 6-3-6-4 0 4-4c0-4-4-4-6 0z',
  bell: 'M32 4c4 0 5 4 5 6 11 4 13 14 14 28l6 9H7l6-9c1-14 3-24 14-28 0-2 1-6 5-6zM25 50h14c0 10-14 10-14 0z',
  bag: 'M22 14c0-12 20-12 20 0l8 6c8 14 8 34-2 38H16C6 54 6 34 14 20zM27 14h10c0-6-10-6-10 0zM20 32v5h24v-5z',
  potion:
    'M25 4h14v7l-3 2v11c12 5 16 14 14 24-2 9-9 12-18 12s-16-3-18-12c-2-10 2-19 14-24V13l-3-2zM20 40c-2 8 2 14 12 14s14-6 12-14c-8 4-16-4-24 0z',
  food: 'M12 40C6 24 22 6 40 10c14 4 18 20 8 30-6 6-14 6-20 4l-8 8c2 6-6 9-8 4-5-1-3-9 3-8zM36 18c-8-2-14 4-14 10 6-6 10-8 14-10z',
  coin: 'M32 6a26 26 0 110 52 26 26 0 010-52zm0 6a20 20 0 100 40 20 20 0 000-40zM28 20h8v24h-8z',
  scroll:
    'M14 8h34c8 0 8 12 0 12v30c0 8-6 8-8 8H16c8 0 8-8 8-10V20c-14 0-16-12-10-12zM30 24v3h12v-3zM30 32v3h12v-3zM30 40v3h12v-3z',
  helm: 'M32 6c16 0 24 12 24 28v16l-12 6V38l-9-3v14h-6V35l-9 3v18L8 50V34C8 18 16 6 32 6z',
  shoulder:
    'M6 46c0-22 14-34 30-34 14 0 22 10 22 24l-8 4c-2-6-6-8-12-8 4 4 5 8 4 14l-14 4c0-6-2-10-6-12 0 6-2 10-6 12z',
  chest: 'M18 8l8 4h12l8-4 12 10-6 12-4-2v28H16V28l-4 2-6-12z',
  gloves:
    'M20 58V36l-9-9 4-5 9 6V10c0-5 6-5 6 0v14h2V7c0-5 6-5 6 0v17h2V10c0-5 6-5 6 0v18h2v-9c0-5 6-4 6 0 0 16 0 24-8 31v8z',
  belt: 'M4 24h56v17H42v5H22v-5H4zM27 28v13h10V28z',
  legs: 'M16 6h32l4 52H37l-5-34-5 34H12z',
  back: 'M20 6h24c2 16 6 34 12 50-8-4-10 2-16 0s-8 4-14 2-10-2-18 0C16 42 20 24 20 6z',
  charm:
    'M14 4c6 14 12 18 18 20 6-2 12-6 18-20l4 2c-4 14-10 20-18 24a15 15 0 11-8 0C20 26 14 20 10 6zM32 36a8 8 0 100 16 8 8 0 000-16z',
  staff: 'M44 4c10 2 14 14 6 20-4 3-9 2-11-1L13 60l-7-5 26-36c-3-8 4-16 12-15zm0 7c-5 0-7 6-3 8s8-6 3-8z',
  greatsword: 'M50 4l10 0 0 10-34 34-10-10zM12 36l16 16-5 4-6-5-8 9-5-5 9-8-5-6z',
  pawbag: 'M8 20h48v34H8zM22 20c0-14 20-14 20 0h-5c0-8-10-8-10 0z',
  skull:
    'M32 5c16 0 25 10 25 24 0 8-4 12-8 15v13H15V44c-4-3-8-7-8-15C7 15 16 5 32 5zM21 26a6 7 0 100 14 6 7 0 000-14zM43 26a6 7 0 100 14 6 7 0 000-14zM32 38l-4 8h8z',
  horse: 'M22 58c2-14 0-20-8-22l-8 4c-4-6 8-18 16-24l2-10 7 7c16 2 26 18 26 45z',
  book: 'M6 12c10-4 20-2 26 3 6-5 16-7 26-3v40c-10-4-20-2-26 3-6-5-16-7-26-3zM30 20v29h4V20z',
  map: 'M6 14l17-6 18 6 17-6v42l-17 6-18-6-17 6zM22 14v31l3 1V15zM40 19v31l3-1V18z',
  gear: 'M27 4h10l2 8 6 3 8-3 6 9-6 6v7l6 6-6 9-8-3-6 3-2 9H27l-2-9-6-3-8 3-6-9 6-6v-7l-6-6 6-9 8 3 6-3zM32 23a9 9 0 100 18 9 9 0 000-18z',
  person: 'M32 6a11 11 0 110 24 11 11 0 010-24zM10 58c0-18 10-24 22-24s22 6 22 24z',
  quest: 'M26 6h12l-2 34h-8zM32 46a6 6 0 110 12 6 6 0 010-12z',
};
const SLOTG = {
  head: 'helm',
  shoulder: 'shoulder',
  back: 'back',
  chest: 'chest',
  hands: 'gloves',
  waist: 'belt',
  legs: 'legs',
  feet: 'boot',
  charm: 'charm',
};
const WG = {
  greatsword: 'greatsword',
  greataxe: 'axe',
  mace: 'mace',
  bow: 'bow',
  staff: 'staff',
  dagger: 'dagger',
  spiritstaff: 'root',
  shield: 'shield',
};
const lum = (h, f) => {
  const n = parseInt(h.slice(1), 16),
    c = [n >> 16, (n >> 8) & 255, n & 255].map(v =>
      Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))),
    );
  return `rgb(${c})`;
};
function draw(glyph, bg, fg, fg2) {
  const key = [glyph, bg, fg, fg2].join();
  if (mem.has(key)) return mem.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    q = g.createRadialGradient(24, 18, 4, 32, 34, 46);
  q.addColorStop(0, lum(bg, 0.72));
  q.addColorStop(0.55, lum(bg, 0.36));
  q.addColorStop(1, lum(bg, 0.1));
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 0.16;
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = i % 2 ? '#fff' : '#000';
    g.lineWidth = 1 + ((i * 7) % 5);
    g.beginPath();
    const y = (i * 37) % 70;
    g.moveTo(-4, y);
    g.quadraticCurveTo(32, y - 14 + ((i * 13) % 28), 70, y - 8 + ((i * 5) % 16));
    g.stroke();
  }
  g.globalAlpha = 1;
  const p = new Path2D(P[glyph] || P.star);
  g.save();
  g.translate(32, 32);
  g.scale(0.82, 0.82);
  g.translate(-32, -32);
  g.shadowColor = lum(bg, 1.2);
  g.shadowBlur = 12;
  g.fillStyle = '#000';
  g.fill(p, 'evenodd');
  g.shadowBlur = 0;
  g.save();
  g.translate(1.6, 2.4);
  g.fillStyle = 'rgba(0,0,0,.75)';
  g.fill(p, 'evenodd');
  g.restore();
  const f = g.createLinearGradient(10, 4, 50, 60);
  f.addColorStop(0, lum(fg, 1.65));
  f.addColorStop(0.45, fg);
  f.addColorStop(1, fg2 || lum(fg, 0.5));
  g.fillStyle = f;
  g.fill(p, 'evenodd');
  g.clip(p, 'evenodd');
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,255,255,.35)';
  g.translate(1.4, 1.8);
  g.stroke(p);
  g.restore();
  const s = g.createLinearGradient(0, 0, 0, 64);
  s.addColorStop(0, 'rgba(255,255,255,.28)');
  s.addColorStop(0.18, 'rgba(255,255,255,0)');
  s.addColorStop(0.8, 'rgba(0,0,0,0)');
  s.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  const u = c.toDataURL('image/jpeg', 0.9);
  mem.set(key, u);
  return u;
}
export const abIcon = a => draw(a.ico, a.col || '#a08a60', lum2(a.col || '#d8c08a'));
const lum2 = h => {
  const n = parseInt(h.slice(1), 16),
    m = Math.max(n >> 16, (n >> 8) & 255, n & 255);
  return m < 200
    ? '#' +
        [n >> 16, (n >> 8) & 255, n & 255]
          .map(v =>
            Math.min(255, Math.round((v * 210) / m))
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
    : h;
};
export const glyph = (n, bg = '#5a4a34', fg = '#e8d4a0') => draw(n, bg, fg);
export function itemIcon(it) {
  if (it.kind) return draw(it.ico || 'potion', it.bg || '#4a4038', it.fg || '#e8d4a0');
  if (it.slot === 'main' || it.slot === 'off') {
    const w = WEAPON_TIERS[it.t || 0];
    return draw(WG[it.w] || 'sword', QUAL[it.q].c === '#ffffff' ? '#6a6258' : lumHex(QUAL[it.q].c), w[1], w[2]);
  }
  if (it.slot === 'charm')
    return draw('charm', '#4a5a7a', ['#8fd0c0', '#d8a868', '#e8e0d0', '#ffb040', '#c8d0d8', '#c8c0ff'][it.ico || 0]);
  const L = setLook(it.ref);
  return draw(SLOTG[it.slot], L.c2, L.c1, L.c3);
}
const lumHex = h => h;
