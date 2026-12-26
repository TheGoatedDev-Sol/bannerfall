// Animals. One anatomical builder makes every four-legged species from measurements; birds, reptiles,
// spiders and crabs have their own. Each returns skinned geometry, its bones and a pose function.
import * as THREE from 'three';
import { Geo, K, LOD, mix, shade, rgb } from './geo.js';
import { paintMat } from './paint.js';
import { RNG, clamp, lerp, smooth, TAU, damp, noise } from './util.js';
import { Char } from './models.js';

// Head outlines from nape (0) to nose (1): z, half width, top, bottom
const HEADS = {
  canine: {
    p: [
      [-0.12, 0.15, 0.14, -0.16],
      [0.04, 0.215, 0.2, -0.2],
      [0.2, 0.245, 0.235, -0.215],
      [0.36, 0.215, 0.2, -0.21],
      [0.48, 0.15, 0.115, -0.185],
      [0.6, 0.112, 0.07, -0.155],
      [0.78, 0.094, 0.05, -0.135],
      [0.92, 0.08, 0.035, -0.115],
      [1, 0.045, 0.0, -0.085],
    ],
    eye: [0.4, 0.118, 0.085, 0.042],
    ear: [0.1, 0.13, 0.19],
    nose: [0.99, 0.012, 0.042],
  },
  feline: {
    p: [
      [-0.14, 0.18, 0.15, -0.18],
      [0.05, 0.275, 0.27, -0.26],
      [0.28, 0.315, 0.31, -0.29],
      [0.48, 0.29, 0.27, -0.29],
      [0.62, 0.22, 0.17, -0.27],
      [0.76, 0.185, 0.1, -0.25],
      [0.9, 0.165, 0.06, -0.23],
      [1, 0.09, 0.0, -0.17],
    ],
    eye: [0.6, 0.155, 0.115, 0.056],
    ear: [0.14, 0.19, 0.24],
    nose: [0.985, 0.03, 0.055],
  },
  bear: {
    p: [
      [-0.14, 0.18, 0.17, -0.18],
      [0.04, 0.28, 0.27, -0.25],
      [0.24, 0.315, 0.3, -0.28],
      [0.42, 0.265, 0.23, -0.265],
      [0.56, 0.165, 0.11, -0.22],
      [0.7, 0.14, 0.07, -0.19],
      [0.86, 0.125, 0.05, -0.17],
      [0.96, 0.1, 0.025, -0.15],
      [1, 0.055, 0, -0.1],
    ],
    eye: [0.52, 0.125, 0.105, 0.03],
    ear: [0.08, 0.2, 0.22],
    nose: [0.99, 0.015, 0.06],
  },
  deer: {
    p: [
      [-0.08, 0.11, 0.1, -0.11],
      [0.06, 0.15, 0.155, -0.16],
      [0.22, 0.168, 0.17, -0.21],
      [0.38, 0.148, 0.135, -0.2],
      [0.55, 0.108, 0.08, -0.155],
      [0.75, 0.084, 0.03, -0.125],
      [0.92, 0.078, 0.005, -0.115],
      [1, 0.045, -0.025, -0.085],
    ],
    eye: [0.34, 0.137, 0.07, 0.036],
    ear: [0.04, 0.11, 0.1],
    nose: [0.985, -0.015, 0.045],
  },
  horse: {
    p: [
      [-0.08, 0.1, 0.12, -0.13],
      [0.05, 0.14, 0.16, -0.2],
      [0.2, 0.155, 0.165, -0.27],
      [0.36, 0.14, 0.13, -0.235],
      [0.52, 0.108, 0.085, -0.165],
      [0.72, 0.09, 0.035, -0.13],
      [0.9, 0.092, 0.005, -0.125],
      [1, 0.05, -0.035, -0.095],
    ],
    eye: [0.33, 0.13, 0.075, 0.034],
    ear: [0.02, 0.075, 0.15],
    nose: null,
  },
  pig: {
    p: [
      [-0.12, 0.21, 0.22, -0.22],
      [0.05, 0.24, 0.25, -0.28],
      [0.24, 0.225, 0.17, -0.27],
      [0.42, 0.175, 0.075, -0.235],
      [0.6, 0.128, 0.01, -0.2],
      [0.78, 0.102, -0.03, -0.17],
      [0.92, 0.096, -0.045, -0.165],
      [1, 0.1, -0.04, -0.17],
    ],
    eye: [0.36, 0.165, 0.075, 0.024],
    ear: [0.02, 0.16, 0.2],
    nose: null,
  },
  bovine: {
    p: [
      [-0.08, 0.17, 0.15, -0.17],
      [0.08, 0.225, 0.2, -0.24],
      [0.25, 0.21, 0.17, -0.26],
      [0.45, 0.165, 0.11, -0.21],
      [0.66, 0.135, 0.05, -0.17],
      [0.85, 0.138, 0.025, -0.165],
      [1, 0.085, -0.03, -0.12],
    ],
    eye: [0.33, 0.195, 0.07, 0.032],
    ear: [0.02, 0.19, 0.08],
    nose: [0.985, -0.01, 0.075],
  },
  rabbit: {
    p: [
      [-0.12, 0.17, 0.15, -0.17],
      [0.1, 0.26, 0.26, -0.25],
      [0.36, 0.28, 0.28, -0.26],
      [0.6, 0.225, 0.2, -0.23],
      [0.84, 0.15, 0.08, -0.19],
      [1, 0.07, 0.0, -0.1],
    ],
    eye: [0.46, 0.235, 0.1, 0.06],
    ear: [0.02, 0.1, 0.22],
    nose: [0.99, 0.0, 0.035],
  },
  rhino: {
    p: [
      [-0.08, 0.2, 0.2, -0.23],
      [0.08, 0.235, 0.22, -0.3],
      [0.3, 0.2, 0.14, -0.3],
      [0.52, 0.17, 0.09, -0.27],
      [0.74, 0.165, 0.1, -0.26],
      [0.92, 0.145, 0.06, -0.24],
      [1, 0.085, -0.02, -0.18],
    ],
    eye: [0.4, 0.175, 0.03, 0.02],
    ear: [-0.0, 0.15, 0.2],
    nose: null,
  },
  elephant: {
    p: [
      [-0.16, 0.28, 0.3, -0.3],
      [0.02, 0.37, 0.43, -0.4],
      [0.24, 0.39, 0.44, -0.42],
      [0.46, 0.32, 0.34, -0.41],
      [0.64, 0.22, 0.17, -0.36],
      [0.8, 0.165, 0.03, -0.3],
    ],
    eye: [0.5, 0.285, 0.02, 0.028],
    ear: null,
    nose: null,
  },
  badger: {
    p: [
      [-0.12, 0.17, 0.16, -0.17],
      [0.06, 0.22, 0.2, -0.2],
      [0.26, 0.23, 0.2, -0.2],
      [0.46, 0.17, 0.12, -0.175],
      [0.66, 0.11, 0.05, -0.14],
      [0.88, 0.085, 0.02, -0.115],
      [1, 0.045, -0.01, -0.075],
    ],
    eye: [0.5, 0.125, 0.07, 0.026],
    ear: [0.1, 0.18, 0.13],
    nose: [0.99, 0.005, 0.045],
  },
};
// Species: T shoulder height, L body length, D chest depth, waist and rump depth as shares, W half width of chest,
// nk [up, forward, base radius, throat radius], hl head length, tilt nose-down angle, leg radius, foot, tail [length, radius, droop]
const Q = {
  wolf: {
    hd: 'canine',
    T: 0.82,
    L: 0.98,
    D: 0.37,
    W: 0.135,
    ww: 0.72,
    wd: 0.62,
    rd: 0.72,
    nk: [0.13, 0.2, 0.17, 0.125],
    hl: 0.33,
    tilt: 0.22,
    leg: 0.036,
    foot: 'paw',
    tail: [0.5, 0.055, 1.1],
    ear: [0.12, 0.055],
    furL: 0.055,
    ruff: 1,
    teeth: 1,
  },
  fox: {
    hd: 'canine',
    T: 0.42,
    L: 0.52,
    D: 0.17,
    W: 0.07,
    ww: 0.8,
    wd: 0.68,
    rd: 0.8,
    nk: [0.08, 0.1, 0.085, 0.065],
    hl: 0.2,
    tilt: 0.2,
    leg: 0.018,
    foot: 'paw',
    tail: [0.42, 0.062, 1.0],
    ear: [0.1, 0.04],
    furL: 0.04,
    bush: 1,
  },
  hyena: {
    hd: 'canine',
    T: 0.84,
    L: 0.92,
    D: 0.38,
    W: 0.135,
    ww: 0.78,
    wd: 0.72,
    rd: 0.62,
    rp: 0.13,
    nk: [0.2, 0.22, 0.18, 0.13],
    hl: 0.33,
    tilt: 0.3,
    leg: 0.036,
    foot: 'paw',
    tail: [0.32, 0.035, 1.2],
    ear: [0.1, 0.062, 1],
    furL: 0.03,
    crest: 1,
    teeth: 1,
    wide: 1.15,
  },
  jackal: {
    hd: 'canine',
    T: 0.5,
    L: 0.62,
    D: 0.2,
    W: 0.078,
    ww: 0.76,
    wd: 0.62,
    rd: 0.76,
    nk: [0.12, 0.12, 0.09, 0.068],
    hl: 0.22,
    tilt: 0.22,
    leg: 0.02,
    foot: 'paw',
    tail: [0.36, 0.042, 1.15],
    ear: [0.13, 0.045],
    furL: 0.03,
  },
  lynx: {
    hd: 'feline',
    T: 0.62,
    L: 0.72,
    D: 0.25,
    W: 0.1,
    ww: 0.84,
    wd: 0.72,
    rd: 0.92,
    rp: -0.04,
    nk: [0.1, 0.14, 0.12, 0.1],
    hl: 0.2,
    tilt: 0.1,
    leg: 0.034,
    foot: 'paw',
    tail: [0.14, 0.035, 0.7],
    ear: [0.1, 0.04],
    tuft: 1,
    furL: 0.045,
    cheeks: 1,
    teeth: 1,
  },
  leopard: {
    hd: 'feline',
    T: 0.68,
    L: 1.02,
    D: 0.27,
    W: 0.115,
    ww: 0.84,
    wd: 0.74,
    rd: 0.92,
    nk: [0.08, 0.17, 0.135, 0.11],
    hl: 0.235,
    tilt: 0.1,
    leg: 0.038,
    foot: 'paw',
    tail: [0.95, 0.034, 1.05],
    ear: [0.052, 0.045, 1],
    furL: 0.02,
    teeth: 1,
    claws: 1,
  },
  lion: {
    hd: 'feline',
    T: 1.05,
    L: 1.4,
    D: 0.42,
    W: 0.175,
    ww: 0.8,
    wd: 0.72,
    rd: 0.84,
    nk: [0.15, 0.24, 0.2, 0.16],
    hl: 0.36,
    tilt: 0.12,
    leg: 0.058,
    foot: 'paw',
    tail: [0.95, 0.032, 1.15],
    ear: [0.075, 0.06, 1],
    furL: 0.016,
    teeth: 1,
    claws: 1,
    tailtuft: 1,
    mane: 'lion',
  },
  bear: {
    hd: 'bear',
    T: 0.98,
    L: 1.36,
    D: 0.52,
    W: 0.235,
    ww: 1,
    wd: 0.92,
    rd: 0.98,
    rp: 0.06,
    hump: 0.09,
    nk: [0.0, 0.26, 0.24, 0.19],
    hl: 0.4,
    tilt: 0.16,
    leg: 0.085,
    foot: 'pawL',
    tail: [0.09, 0.045, 0.8],
    ear: [0.085, 0.06, 1],
    furL: 0.07,
    teeth: 1,
    claws: 1,
  },
  boar: {
    hd: 'pig',
    T: 0.72,
    L: 0.98,
    D: 0.4,
    W: 0.15,
    ww: 0.95,
    wd: 0.85,
    rd: 0.8,
    rp: 0.05,
    hump: 0.05,
    nk: [-0.02, 0.17, 0.19, 0.17],
    hl: 0.43,
    tilt: 0.28,
    leg: 0.03,
    foot: 'hoof',
    tail: [0.24, 0.016, 1.35],
    ear: [0.13, 0.05],
    furL: 0.045,
    tusk: 1,
    crest: 2,
    disc: 1,
    tailtuft: 1,
  },
  warthog: {
    hd: 'pig',
    T: 0.7,
    L: 0.92,
    D: 0.34,
    W: 0.145,
    ww: 0.96,
    wd: 0.9,
    rd: 0.85,
    nk: [0.03, 0.16, 0.15, 0.14],
    hl: 0.46,
    tilt: 0.34,
    leg: 0.028,
    foot: 'hoof',
    tail: [0.34, 0.014, 0.2],
    ear: [0.11, 0.05],
    furL: 0.012,
    tusk: 1.8,
    crest: 3,
    disc: 1,
    warts: 1,
    tailtuft: 1,
    hide: K.leather,
  },
  badger: {
    hd: 'badger',
    T: 0.3,
    L: 0.62,
    D: 0.2,
    W: 0.13,
    ww: 1.05,
    wd: 1,
    rd: 1,
    nk: [-0.01, 0.1, 0.1, 0.085],
    hl: 0.2,
    tilt: 0.12,
    leg: 0.03,
    foot: 'pawL',
    tail: [0.13, 0.035, 0.8],
    ear: [0.035, 0.03, 1],
    furL: 0.045,
    claws: 1,
    teeth: 1,
  },
  deer: {
    hd: 'deer',
    T: 1.02,
    L: 1.02,
    D: 0.36,
    W: 0.13,
    ww: 0.92,
    wd: 0.82,
    rd: 0.84,
    nk: [0.44, 0.26, 0.15, 0.078],
    hl: 0.31,
    tilt: 0.55,
    leg: 0.026,
    foot: 'hoof',
    tail: [0.15, 0.032, 1.1],
    ear: [0.17, 0.05],
    furL: 0.018,
    graze: 1,
  },
  elk: {
    hd: 'deer',
    T: 1.42,
    L: 1.42,
    D: 0.54,
    W: 0.2,
    ww: 0.92,
    wd: 0.84,
    rd: 0.82,
    hump: 0.05,
    nk: [0.5, 0.36, 0.24, 0.13],
    hl: 0.46,
    tilt: 0.52,
    leg: 0.04,
    foot: 'hoof',
    tail: [0.13, 0.04, 1.1],
    ear: [0.2, 0.06],
    furL: 0.035,
    antler: 1.5,
    ruff: 2,
    graze: 1,
  },
  gazelle: {
    hd: 'deer',
    T: 0.76,
    L: 0.74,
    D: 0.27,
    W: 0.095,
    ww: 0.84,
    wd: 0.76,
    rd: 0.82,
    nk: [0.34, 0.18, 0.1, 0.055],
    hl: 0.23,
    tilt: 0.55,
    leg: 0.018,
    foot: 'hoof',
    tail: [0.2, 0.02, 1.2],
    ear: [0.15, 0.035],
    furL: 0.008,
    ringhorn: 1,
    graze: 1,
    tailtuft: 1,
  },
  goat: {
    hd: 'deer',
    T: 0.86,
    L: 0.95,
    D: 0.38,
    W: 0.15,
    ww: 1,
    wd: 0.94,
    rd: 0.86,
    nk: [0.28, 0.2, 0.16, 0.11],
    hl: 0.27,
    tilt: 0.5,
    leg: 0.032,
    foot: 'hoof',
    tail: [0.12, 0.03, 0.4],
    ear: [0.12, 0.035],
    furL: 0.055,
    curl: 1,
    beard: 1,
    graze: 1,
  },
  zebra: {
    hd: 'horse',
    T: 1.28,
    L: 1.36,
    D: 0.54,
    W: 0.215,
    ww: 1,
    wd: 0.92,
    rd: 0.92,
    nk: [0.46, 0.36, 0.25, 0.13],
    hl: 0.5,
    tilt: 0.72,
    leg: 0.042,
    foot: 'hoof',
    tail: [0.62, 0.028, 1.35],
    ear: [0.14, 0.045, 1],
    furL: 0.008,
    mohawk: 1,
    tailtuft: 2,
    graze: 1,
  },
  horse: {
    hd: 'horse',
    T: 1.52,
    L: 1.56,
    D: 0.6,
    W: 0.225,
    ww: 0.98,
    wd: 0.88,
    rd: 0.9,
    nk: [0.62, 0.4, 0.28, 0.14],
    hl: 0.58,
    tilt: 0.74,
    leg: 0.048,
    foot: 'hoof',
    tail: [0.85, 0.06, 1.35],
    ear: [0.13, 0.045],
    furL: 0.008,
    horsemane: 1,
    tailtuft: 3,
    graze: 1,
  },
  buffalo: {
    hd: 'bovine',
    T: 1.45,
    L: 1.75,
    D: 0.76,
    W: 0.31,
    ww: 0.98,
    wd: 0.9,
    rd: 0.86,
    rp: 0.05,
    hump: 0.06,
    nk: [-0.02, 0.34, 0.32, 0.24],
    hl: 0.55,
    tilt: 0.5,
    leg: 0.066,
    foot: 'hoof',
    tail: [0.75, 0.028, 1.4],
    ear: [0.24, 0.07],
    furL: 0.012,
    boss: 1,
    hide: K.leather,
    tailtuft: 1,
    graze: 0.8,
  },
  rhino: {
    hd: 'rhino',
    T: 1.55,
    L: 2.1,
    D: 0.86,
    W: 0.4,
    ww: 1,
    wd: 0.96,
    rd: 0.92,
    hump: 0.08,
    nk: [-0.12, 0.42, 0.38, 0.29],
    hl: 0.78,
    tilt: 0.36,
    leg: 0.105,
    foot: 'pad',
    tail: [0.55, 0.03, 1.4],
    ear: [0.16, 0.06],
    hide: K.leather,
    horn: 1,
    folds: 1,
    graze: 0.8,
  },
  elephant: {
    hd: 'elephant',
    T: 2.7,
    L: 2.5,
    D: 1.25,
    W: 0.56,
    ww: 1.02,
    wd: 1,
    rd: 0.94,
    rp: 0.12,
    hump: 0.05,
    nk: [0.12, 0.42, 0.52, 0.42],
    hl: 0.95,
    tilt: 0.1,
    leg: 0.19,
    foot: 'pad',
    tail: [1.05, 0.04, 1.45],
    hide: K.leather,
    trunk: 1,
    tusks: 1,
    bigear: 1,
    tailtuft: 1,
  },
  mammoth: {
    hd: 'elephant',
    T: 2.9,
    L: 2.45,
    D: 1.4,
    W: 0.62,
    ww: 1,
    wd: 0.96,
    rd: 0.85,
    rp: 0.34,
    hump: 0.22,
    nk: [0.2, 0.4, 0.56, 0.46],
    hl: 1,
    tilt: 0.1,
    leg: 0.2,
    foot: 'pad',
    tail: [0.6, 0.05, 1.45],
    trunk: 1,
    tusks: 2,
    bigear: 0.4,
    furL: 0.14,
    shag: 1,
  },
  rabbit: {
    hd: 'rabbit',
    T: 0.24,
    L: 0.32,
    D: 0.16,
    W: 0.075,
    ww: 1.1,
    wd: 1.1,
    rd: 1.25,
    rp: -0.05,
    nk: [0.05, 0.05, 0.07, 0.06],
    hl: 0.13,
    tilt: 0.2,
    leg: 0.013,
    foot: 'paw',
    tail: [0.06, 0.035, 0.3],
    ear: [0.17, 0.028],
    furL: 0.028,
    hop: 1,
    graze: 0.6,
  },
  croc: {
    flat: 1,
    T: 0.42,
    L: 1.75,
    D: 0.3,
    W: 0.3,
    ww: 1.08,
    wd: 1.02,
    rd: 0.9,
    nk: [-0.03, 0.22, 0.2, 0.19],
    hl: 0.85,
    leg: 0.055,
    tail: [1.75, 0.17, 0.16],
    hide: K.scale,
    croc: 1,
  },
  komodo: {
    flat: 1,
    T: 0.46,
    L: 1.3,
    D: 0.28,
    W: 0.2,
    ww: 1.15,
    wd: 1.05,
    rd: 0.9,
    nk: [0.12, 0.4, 0.15, 0.12],
    hl: 0.42,
    leg: 0.055,
    tail: [1.6, 0.115, 0.2],
    hide: K.scale,
    tongue: 1,
  },
};
export const QUADS = Object.keys(Q);
const _hx = (a, b) => Math.hypot(a, b);
function quad(kind, o) {
  const q = Q[kind],
    g = new Geo();
  g.skin = true;
  const { T, L, D, W } = q,
    rp = q.rp || 0,
    hump = q.hump || 0,
    flat = q.flat,
    kd = q.hide || K.fur,
    r = RNG(kind.length * 13 + 7),
    c = rgb(o.c),
    c2 = rgb(o.c2 || shade(c, 0.5)),
    c3 = rgb(o.c3 || mix(c, '#ffffff', 0.45));
  const Wr = W * (q.ww + 0.12) * 0.96,
    Ww = W * q.ww,
    Dw = D * q.wd,
    Dr = D * q.rd,
    belly = T - D;
  const J = [],
    par = [],
    bone = (p, pa) => {
      J.push(p);
      par.push(pa);
      return J.length - 1;
    };
  bone([0, T - rp - Dr * 0.4, -L * 0.33], -1);
  bone([0, T - D * 0.4, L * 0.14], 0);
  const n0 = [0, T + hump * 0.4 - D * 0.3, L * 0.4];
  bone(n0, 1);
  const hp = [0, n0[1] + q.nk[0], n0[2] + q.nk[1]];
  bone(hp, 2);
  const hl = q.hl,
    tilt = q.tilt || 0,
    ca = Math.cos(tilt),
    sa = Math.sin(tilt);
  const P = (x, y, z) => [x * hl, hp[1] + (y * ca - z * sa) * hl, hp[2] + (z * ca + y * sa) * hl];
  bone(P(0, -0.1, 0.22), 3);
  // --- coat: dark along the spine, pale underneath, species markings on top
  const mk = o.mk ?? 0,
    under = o.under ?? 0.85,
    back = o.back ?? 0.7;
  const coat = part => (x, y, z) => {
    const top =
      part === 'leg'
        ? belly + D * 0.4
        : part === 'neck' || part === 'head'
          ? null
          : T - (z < 0 ? rp * clamp(-z / (L * 0.33)) : 0);
    let v = top === null ? 0 : (y - (T - D)) / D,
      m;
    const n = noise(x * 7 + 31, (y + z) * 7 + 31) - 0.5;
    if (part === 'body') {
      m = mix(c, c3, under * smooth(0.38, 0.02, v + n * 0.2));
      m = mix(m, c2, back * smooth(0.68, 1.02, v + n * 0.25));
    } else if (part === 'leg') {
      m = mix(c, c3, under * 0.55 * smooth(0, W * 0.5, W * 0.55 - Math.abs(x)) * smooth(belly * 0.5, belly, y));
      const hgt = y / (belly + 0.001);
      if (o.sock) m = mix(m, o.sock, smooth(o.sockH ?? 0.62, (o.sockH ?? 0.62) - 0.22, hgt + n * 0.15));
      m = mix(m, c2, back * smooth(0.68, 1.02, v + n * 0.25));
    } else m = c;
    return shade(m, 0.9 + 0.22 * n + 0.1 * smooth(0, T, y));
  };
  const neckCol = (x, y, z) => {
    const t = clamp((z - n0[2]) / Math.max(0.05, hp[2] - n0[2])),
      my = lerp(n0[1], hp[1], t),
      R = lerp(q.nk[2], q.nk[3], t);
    const v = (y - my) / R,
      n = noise(x * 8 + 11, y * 8 + 11) - 0.5;
    let m = mix(c, c3, under * smooth(-0.15, -0.8, v + n * 0.4));
    m = mix(m, c2, back * smooth(0.45, 0.95, v + n * 0.3));
    if (o.throat) m = mix(m, o.throat, smooth(0.1, -0.5, v));
    return shade(m, 0.95 + 0.2 * n);
  };
  let trunkB;
  const earB = [],
    tl0 = q.tail[0];
  const HD = q.hd && HEADS[q.hd];
  const headCol = (x, y, z) => {
    const dy = y - hp[1],
      dz = z - hp[2],
      Z = (dz * ca - dy * sa) / hl,
      Y = (dy * ca + dz * sa) / hl,
      X = Math.abs(x) / hl;
    let m = mix(c, c2, back * 0.5 * smooth(0.05, 0.22, Y));
    m = mix(m, c3, under * smooth(-0.02, -0.12, Y));
    const f = o.face;
    if (f === 'canine') {
      m = mix(m, c3, 0.8 * smooth(0.42, 0.56, Z) * smooth(0.06, -0.01, Y - 0.02));
      m = mix(m, c3, 0.7 * smooth(0.09, 0.17, X) * smooth(0.2, 0.32, Z) * smooth(0.05, -0.02, Y));
      m = mix(m, c2, 0.55 * smooth(0.35, 0.5, Z) * smooth(0.06, 0.02, X));
    }
    if (f === 'cat') {
      m = mix(m, c3, 0.85 * smooth(0.68, 0.8, Z) * smooth(0.05, -0.02, Y));
      m = mix(m, c3, 0.7 * Math.exp(-((X - 0.15) ** 2) / 0.003 - (Y - 0.2) ** 2 / 0.002 - (Z - 0.55) ** 2 / 0.01));
    }
    if (f === 'badger') {
      const st = smooth(0.035, 0.055, X) * smooth(0.17, 0.14, X);
      m = mix('#efe9de', '#17151a', st * smooth(1, 0.85, Z));
      if (Y < -0.1) m = rgb('#1a181c');
    }
    if (f === 'gazelle') {
      m = mix(m, '#fff4e4', 0.8 * smooth(0.02, 0.06, X) * smooth(0.11, 0.08, X) * smooth(0.2, 0.4, Z));
      m = mix(m, '#3a2418', 0.85 * smooth(0.09, 0.115, X) * smooth(0.36, 0.45, Z) * smooth(0.95, 0.7, Z));
    }
    if (f === 'muzzle') m = mix(m, o.muz || '#2a2220', smooth(0.68, 0.86, Z));
    if (f === 'pale') m = mix(m, o.muz || c3, 0.8 * smooth(0.45, 0.62, Z));
    if (f === 'dark') m = mix(m, o.muz || '#17120f', smooth(0.3, 0.62, Z) * 0.9);
    if (HD) {
      const e = HD.eye;
      m = shade(
        m,
        1 - 0.55 * Math.exp(-(((Z - e[0]) / 0.06) ** 2) - ((Y - e[2]) / 0.05) ** 2 - ((X - e[1]) / 0.06) ** 2),
      );
      m = shade(m, 1 - 0.3 * smooth(0.0, 0.04, 0.04 - Math.abs(Y + 0.13 - 0.02)) * smooth(0.5, 0.6, Z));
    }
    return m;
  };
  const hsp = kd === K.leather ? { spec: 0.04 } : {};
  const glowMk = f => (mk ? (x, y, z) => -mk * f : 0),
    S = { kind: kd, seg: 26, sub: 4, ...hsp };
  // --- body
  const rg = (z, w, top, bot, b) => ({
    p: [0, (top + bot) / 2, z * L],
    rx: w,
    rz: (top - bot) / 2,
    u: [1, 0, 0],
    v: [0, 1, 0],
    b,
  });
  const tr = T - rp;
  const b0 = g.count();
  g.loft(
    [
      rg(-0.54, Wr * 0.22, tr - 0.3 * Dr, tr - 0.55 * Dr, [[0, 1]]),
      rg(-0.5, Wr * 0.66, tr - 0.14 * Dr, tr - 0.72 * Dr, [[0, 1]]),
      rg(-0.42, Wr * 0.94, tr - 0.03 * Dr, tr - 0.9 * Dr, [[0, 1]]),
      rg(-0.3, Wr, tr, tr - Dr, [[0, 1]]),
      rg(-0.13, Ww * 1.02, T - rp * 0.7, T - rp * 0.6 - Dw, [
        [0, 0.7],
        [1, 0.3],
      ]),
      rg(0.05, (Ww + W) * 0.51, T - rp * 0.2, T - (Dw + D) * 0.5, [
        [0, 0.3],
        [1, 0.7],
      ]),
      rg(0.22, W, T + hump * 0.8, T - D, [[1, 1]]),
      rg(0.36, W * 0.94, T + hump, T - D * 0.96, [[1, 1]]),
      rg(0.46, W * 0.72, T + hump * 0.4 - 0.08 * D, T - D * 0.86, [[1, 1]]),
      rg(0.53, W * 0.34, T - 0.3 * D, T - D * 0.7, [[1, 1]]),
    ],
    { ...S, sq: flat ? 1.15 : 1.06, color: coat('body'), glow: glowMk(1), fl: flat ? 0 : 1 },
  );
  const b1 = g.count();
  // --- neck and head
  const nm = [0, lerp(n0[1], hp[1], 0.5) + q.nk[0] * 0.06 + 0.01, lerp(n0[2], hp[2], 0.5) - q.nk[0] * 0.12];
  g.tube(
    [[0, n0[1] - q.nk[0] * 0.2, n0[2] - L * 0.1], n0, nm, [0, hp[1] - 0.02 * hl, hp[2]]],
    [
      [W * 0.5, q.nk[2] * 0.7],
      [W * 0.78, q.nk[2]],
      [lerp(W * 0.7, q.nk[3], 0.55), lerp(q.nk[2], q.nk[3], 0.55)],
      [q.nk[3] * 0.92, q.nk[3]],
    ],
    {
      ...S,
      seg: 22,
      color: neckCol,
      glow: glowMk(1),
      bones: [
        [[1, 1]],
        [
          [1, 0.7],
          [2, 0.3],
        ],
        [[2, 1]],
        [
          [2, 0.4],
          [3, 0.6],
        ],
      ],
      up: [1, 0, 0],
      fl: q.ruff ? 1.5 : flat ? 0 : 1,
    },
  );
  const n1 = g.count();
  g.weld(b1, n1, b0, b1, W * 0.5);
  const hb = [[3, 1]],
    tube = (pts, rr, op) =>
      g.tube(
        pts.map(p => P(...p)),
        rr.map(v => (Array.isArray(v) ? v.map(e => e * hl) : v * hl)),
        { b: hb, ...op },
      ),
    ball = (x, y, z, rx, ry, rz, op) => {
      const p = P(x, y, z);
      g.ball(p[0], p[1], p[2], rx * hl, ry * hl, rz * hl, { b: hb, ...op });
    };
  const hr = (z, w, t, bt, bn) => ({
    p: P(0, (t + bt) / 2, z),
    rx: w * hl,
    rz: ((t - bt) / 2) * hl,
    u: [1, 0, 0],
    v: [0, ca, sa],
    b: bn,
  });
  if (flat) reptileHead();
  else {
    const lip = 0.42,
      rs = HD.p.map(a => hr(a[0], a[1] * (q.wide || 1), a[2], a[0] > lip ? lerp(a[2], a[3], 0.74) : a[3], hb));
    const h0 = g.count();
    g.loft(rs, {
      ...S,
      seg: 28,
      color: headCol,
      glow: glowMk(0.8),
      fl: (x, y, z) => {
        const Z = ((z - hp[2]) * ca - (y - hp[1]) * sa) / hl;
        const Y = ((y - hp[1]) * ca + (z - hp[2]) * sa) / hl,
          X = Math.abs(x) / hl,
          e = HD.eye;
        return (
          lerp(1, 0.12, smooth(0.2, 0.6, Z)) *
          (q.cheeks ? 1.3 : 0.8) *
          smooth(0.05, 0.13, Math.hypot(Z - e[0], Y - e[2], X - e[1]))
        );
      },
      b: hb,
    });
    g.weld(h0, g.count(), b1, n1, hl * 0.3);
    if (!q.trunk) {
      const jw = HD.p
        .filter(a => a[0] >= 0.2)
        .map(a => hr(a[0] * 0.97, a[1] * 0.95 * (q.wide || 1), lerp(a[2], a[3], 0.66), a[3] - 0.03, [[4, 1]]));
      g.loft(jw, {
        ...S,
        seg: 18,
        sub: 3,
        color: (x, y, z) => mix(headCol(x, y - 0.1 * hl, z), o.jaw || c3, 0.5),
        fl: 0.15,
      });
      const ms = HD.p
        .filter(a => a[0] >= 0.4 && a[0] < 0.97)
        .map(a => hr(a[0] * 0.98, a[1] * 0.7 * (q.wide || 1), lerp(a[2], a[3], 0.68), lerp(a[2], a[3], 0.8), hb));
      if (ms.length > 1) g.loft(ms, { kind: K.skin, color: '#5a1c1e', seg: 10, spec: 0.4 });
    }
    if (HD.nose) {
      const [z, y, w] = HD.nose;
      ball(0, y, z - 0.012, w, w * 0.72, w * 0.55, { kind: K.skin, spec: 0.8, color: o.nose || '#1a1416', seg: 12 });
      for (const s of [-1, 1])
        ball(s * w * 0.5, y - w * 0.15, z + w * 0.38, w * 0.22, w * 0.2, w * 0.16, { color: '#050404', seg: 7 });
    } else if (q.hd !== 'elephant')
      for (const s of [-1, 1]) {
        const a = HD.p[HD.p.length - 2];
        ball(s * a[1] * 0.55, lerp(a[2], a[3], 0.35), a[0] + (q.disc ? 0.08 : 0.05), 0.018, 0.026, 0.02, {
          color: '#0c0808',
          seg: 8,
        });
      }
    if (q.disc) {
      const a = HD.p[HD.p.length - 1];
      g.loft(
        [
          hr(0.975, a[1] * 1.02, a[2] + 0.01, a[3] + 0.035, hb),
          hr(1.01, a[1] * 1.08, a[2] + 0.018, a[3] + 0.028, hb),
          hr(1.022, a[1] * 0.9, a[2], a[3] + 0.045, hb),
        ],
        { kind: K.skin, color: '#7a5650', seg: 16, spec: 0.4 },
      );
      for (const s of [-1, 1])
        ball(s * 0.042, (a[2] + a[3]) / 2 + 0.02, 1.02, 0.022, 0.028, 0.01, { color: '#1a0c0c', seg: 8 });
    }
    const [ez, ex, ey, er] = HD.eye,
      ew = q.wide || 1;
    for (const s of [-1, 1]) {
      const E = [s * ex * ew, ey, ez],
        out = q.hd === 'feline' || q.hd === 'canine' || q.hd === 'bear' ? 0.55 : 1.25;
      ball(E[0], E[1], E[2], er, er * 0.92, er, { color: o.eye || '#6a3f16', spec: 1, glow: o.eg ?? 0.08, seg: 12 });
      const dx = Math.sin(out) * er * 0.62,
        dz = Math.cos(out) * er * 0.62;
      ball(E[0] + s * dx, E[1] + 0.004, E[2] + dz, er * 0.55, er * (q.hd === 'feline' ? 0.7 : 0.55), er * 0.55, {
        color: '#070505',
        spec: 1,
        seg: 10,
      });
      ball(E[0] + s * dx * 1.5 - 0.004, E[1] + er * 0.42, E[2] + dz * 1.5, er * 0.2, er * 0.2, er * 0.16, {
        color: '#ffffff',
        glow: 0.8,
        seg: 6,
      });
      tube(
        [
          [E[0] - s * er * 0.7, E[1] + er * 0.5, E[2] + er * (out < 1 ? 0.9 : 0.2)],
          [E[0] + s * er * 0.2, E[1] + er * 1.02, E[2] + er * 0.35],
          [E[0] + s * er * 0.35, E[1] + er * 0.55, E[2] - er * 1.05],
        ],
        [er * 0.22, er * 0.42, er * 0.2],
        { kind: kd, color: shade(headCol(...P(...E)), 0.8), seg: 7, sub: 3 },
      );
    }
    if (q.ear && HD.ear) {
      const [az, ax, ay] = HD.ear,
        [eh, ewd, round] = q.ear,
        H = eh / hl,
        w = ewd / hl,
        side = ['deer', 'bovine', 'horse', 'goat'].includes(q.hd) && kind !== 'zebra' && kind !== 'horse';
      for (const s of [-1, 1]) {
        const eb = bone(P(s * ax * ew, ay, az), 3);
        const d = side
            ? [s * 0.8, 0.55, -0.25]
            : q.hd === 'pig'
              ? [s * 0.5, 0.8, -0.1]
              : kind === 'rabbit'
                ? [s * 0.22, 1, -0.35]
                : [s * 0.32, 1, round ? 0 : -0.08],
          at = (t, x, z) => [s * ax * ew + d[0] * H * t + x, ay + d[1] * H * t, az + d[2] * H * t + z];
        const pf = round ? [0.75, 1, 1.02, 0.85, 0.3] : [0.7, 1, 0.92, 0.56, 0.06],
          ts = [0, 0.3, 0.58, 0.83, 1];
        for (const [inn, col, th] of [
          [0, shade(o.ear || mix(c, c2, 0.5), 0.9), 0.34],
          [1, o.earIn || mix('#c08a7a', c3, 0.35), 0.18],
        ])
          g.tube(
            ts.map(t => P(...at(t, 0, inn * w * 0.17))),
            pf.map(v => [w * v * (inn ? 0.72 : 1) * hl, w * th * v * hl]),
            {
              kind: inn ? K.skin : kd,
              color: col,
              seg: 12,
              sub: 3,
              up: side ? [0, 0, 1] : [0, 0, 1],
              b: [[eb, 1]],
              fl: 0.3,
            },
          );
        if (q.tuft)
          tube([at(0.95, 0, 0), at(1.45, 0, -0.02)], [w * 0.16, 0.002], {
            kind: K.fur,
            color: '#141214',
            seg: 5,
            b: [[eb, 1]],
          });
      }
    }
    if (q.teeth)
      for (const s of [-1, 1]) {
        const zt = q.hd === 'feline' ? 0.9 : 0.86,
          a = HD.p.find(e => e[0] >= zt - 0.03),
          wx = a[1] * 0.62 * ew;
        tube(
          [
            [s * wx, lerp(a[2], a[3], 0.7), zt],
            [s * wx, lerp(a[2], a[3], 0.7) - 0.1, zt + 0.012],
          ],
          [0.02, 0.003],
          { color: '#f2ead6', spec: 0.6, seg: 6 },
        );
        for (let i = 0; i < 4; i++)
          tube(
            [
              [s * wx * 1.03, lerp(a[2], a[3], 0.7), zt - 0.09 - i * 0.06],
              [s * wx * 1.03, lerp(a[2], a[3], 0.7) - 0.035, zt - 0.09 - i * 0.06],
            ],
            [0.014, 0.003],
            { color: '#efe6d0', seg: 5 },
          );
      }
    if (q.tusk)
      for (const s of [-1, 1]) {
        const k = q.tusk;
        tube(
          [
            [s * 0.09, -0.15, 0.72],
            [s * (0.15 + 0.03 * k), -0.13 + 0.02 * k, 0.78],
            [s * (0.16 + 0.05 * k), -0.02 + 0.08 * k, 0.8],
            [s * (0.12 + 0.04 * k), 0.06 + 0.11 * k, 0.77],
          ],
          [0.03 * k ** 0.4, 0.028 * k ** 0.4, 0.02, 0.003],
          { kind: K.stone, spec: 0.5, color: '#efe4c8', seg: 8, sub: 3 },
        );
      }
    if (q.warts)
      for (const s of [-1, 1])
        for (const [x, y, z, e] of [
          [0.17, -0.02, 0.46, 0.045],
          [0.13, -0.06, 0.66, 0.035],
        ])
          ball(s * x, y, z, e, e, e, { kind: K.leather, color: shade(c, 0.85), seg: 9 });
    horns();
    if (q.trunk) trunk();
  }
  // --- legs
  const legs = [];
  const lr = q.leg;
  if (flat) sprawl();
  else
    for (const [F, s] of [
      [1, -1],
      [1, 1],
      [0, -1],
      [0, 1],
    ]) {
      const pad = q.foot === 'pad',
        x0 = s * (F ? W * 0.68 : Wr * 0.7),
        x1 = s * (F ? W * 0.7 : Wr * 0.74) * (pad ? 0.92 : 1),
        pb = F ? 1 : 0,
        ey = F ? belly + D * 0.1 : belly + D * 0.06;
      const ft = q.foot === 'hoof' ? lr * 2.1 : pad ? lr * 0.8 : lr * 0.95;
      const A = F ? [x0, T - D * 0.42, L * 0.27] : [x0, tr - Dr * 0.3, -L * 0.34],
        B = F ? [x1, ey, L * 0.2] : [x1 * 1.02, ey, -L * 0.24],
        C = F ? [x1, lerp(ft, ey, 0.44), L * 0.225] : [x1, lerp(ft, ey, pad ? 0.42 : 0.52), -L * (pad ? 0.33 : 0.43)],
        E = F ? [x1, ft, L * 0.235] : [x1, ft, -L * (pad ? 0.34 : 0.385)];
      const a = bone(A, pb),
        b = bone(B, a),
        d = bone(C, b),
        e = bone(E, d);
      legs.push([a, b, d, e, F, s]);
      const mu = F ? [D * 0.23, D * 0.25] : [Wr * 0.5, Dr * 0.44],
        big = pad ? 1.25 : 1,
        knee = q.foot === 'hoof' ? 1.32 : 1.12;
      const mid = (p, z, t, dz) => [lerp(p[0], z[0], t), lerp(p[1], z[1], t), lerp(p[2], z[2], t) + dz];
      const pts = [
        [A[0] * 0.84, A[1] + D * (F ? 0.3 : 0.16), A[2] - (F ? L * 0.015 : 0)],
        [A[0] * 0.98, A[1], A[2]],
        mid(A, B, 0.6, F ? 0 : L * 0.012),
        B,
        mid(B, C, 0.4, F ? 0.0 : -lr * 0.3),
        mid(B, C, 0.82, 0),
        C,
        mid(C, E, 0.3, 0),
        mid(C, E, 0.8, 0),
        E,
      ];
      const rr = [
        [W * 0.16, mu[1] * 0.62],
        [W * 0.32, mu[1]],
        [W * 0.36, mu[1] * (F ? 0.72 : 0.86)],
        [Math.max(lr * 1.75, W * 0.26), F ? D * 0.15 : Dr * 0.27],
        [lr * 1.55 * big, lr * (F ? 1.8 : 2.1) * big],
        [lr * 1.14 * big, lr * (F ? 1.22 : 1.35) * big],
        [lr * knee * big, lr * (F ? knee : knee * 1.25) * big],
        [lr * 0.92 * big, lr * 1.02 * big],
        [lr * 0.9 * big, lr * 1.0 * big],
        [lr * 1.16 * big, lr * 1.24 * big],
      ];
      const l0 = g.count();
      g.tube(pts, rr, {
        ...S,
        seg: 16,
        sub: 3,
        up: [1, 0, 0],
        color: coat('leg'),
        glow: mk ? (x, y, z) => -mk * (o.legmk ?? 1) : 0,
        bones: [
          [[pb, 1]],
          [
            [pb, 0.6],
            [a, 0.4],
          ],
          [[a, 1]],
          [
            [a, 0.5],
            [b, 0.5],
          ],
          [[b, 1]],
          [
            [b, 0.8],
            [d, 0.2],
          ],
          [
            [b, 0.5],
            [d, 0.5],
          ],
          [[d, 1]],
          [
            [d, 0.8],
            [e, 0.2],
          ],
          [
            [d, 0.4],
            [e, 0.6],
          ],
        ],
        fl: (x, y) => lerp(0.12, 0.9, smooth(belly * 0.55, belly * 1.1, y)) * (q.shag ? 1.4 : 1),
      });
      g.weld(l0, l0 + 160, b0, b1, D * 0.22);
      const eb = [[e, 1]];
      if (q.foot === 'hoof') {
        for (const t of kind === 'zebra' || kind === 'horse' ? [0] : [-1, 1])
          g.loft(
            [
              { p: [E[0] + t * lr * 0.5, 0, E[2] + lr * 0.75], rx: lr * (t ? 0.72 : 1.35), rz: lr * 1.45 },
              { p: [E[0] + t * lr * 0.45, lr * 1.0, E[2] + lr * 0.42], rx: lr * (t ? 0.62 : 1.18), rz: lr * 1.2 },
              { p: [E[0] + t * lr * 0.3, lr * 2.3, E[2] + lr * 0.1], rx: lr * (t ? 0.6 : 1.05), rz: lr * 1.02 },
            ],
            { kind: K.stone, spec: 0.3, color: o.hoof || '#2a2220', b: eb, seg: 12 },
          );
      } else if (pad) {
        g.loft(
          [
            { p: [E[0], 0, E[2] + lr * 0.12], rx: lr * 1.32, rz: lr * 1.42 },
            { p: [E[0], lr * 0.3, E[2] + lr * 0.1], rx: lr * 1.34, rz: lr * 1.42 },
            { p: [E[0], lr * 0.95, E[2]], rx: lr * 1.2, rz: lr * 1.24 },
          ],
          { kind: q.shag ? K.fur : kd, color: shade(c, 0.8), b: eb, seg: 18 },
        );
        for (let i = -2; i <= 2; i++)
          g.ball(
            E[0] + Math.sin(i * 0.42) * lr * 1.22,
            lr * 0.24,
            E[2] + lr * 0.12 + Math.cos(i * 0.42) * lr * 1.3,
            lr * 0.26,
            lr * 0.24,
            lr * 0.16,
            { kind: K.stone, color: '#b8a890', b: eb, seg: 7 },
          );
      } else {
        const pl = (q.foot === 'pawL' ? 1.5 : 1.15) * (F ? 1.12 : 1),
          pw = lr * 1.42,
          pc = coat('leg')(E[0], 0.02, E[2]);
        g.loft(
          [
            [-0.9, 0.8, 0.75, 0.9],
            [-0.1, 1.08, 1.0, 1.0],
            [0.9, 1.16, 0.82, 0.82],
            [1.7 * pl, 1.02, 0.55, 0.56],
          ].map(v => ({
            p: [E[0], v[3] * lr * 0.9, E[2] + v[0] * lr],
            rx: pw * v[1] * 0.92,
            rz: lr * v[2] * 0.92,
            u: [1, 0, 0],
            v: [0, 1, 0],
          })),
          { ...S, seg: 14, sub: 2, color: pc, b: eb, fl: 0.15 },
        );
        for (let i = 0; i < 4; i++) {
          const t = (i - 1.5) / 1.5,
            tx = E[0] + t * pw * 0.74,
            tz = E[2] + lr * (1.75 * pl + 0.35 - Math.abs(t) * 0.4);
          g.ball(tx, lr * 0.42, tz, lr * 0.4, lr * 0.42, lr * 0.62, {
            kind: kd,
            color: shade(pc, 1.04),
            b: eb,
            seg: 9,
            fl: 0.1,
          });
          const cl = q.claws ? (q.hd === 'bear' ? 1.7 : 1) : 0.6;
          g.tube(
            [
              [tx, lr * 0.44, tz + lr * 0.45],
              [tx, lr * 0.36, tz + lr * (0.55 + 0.32 * cl)],
              [tx, lr * 0.05, tz + lr * (0.62 + 0.5 * cl)],
            ],
            [lr * 0.13, lr * 0.1, 0.001],
            { color: q.hd === 'bear' ? '#3a3028' : '#2a2422', spec: 0.5, b: eb, seg: 6 },
          );
        }
      }
    }
  // --- tail
  const [tl, tw, td] = q.tail,
    tb = [0, tr - Dr * (flat ? 0.4 : 0.16), -L * (flat ? 0.5 : 0.51)],
    tp = t => {
      const a = lerp(td * 0.55, td * 1.12, t);
      return [0, tb[1] - Math.sin(a) * tl * t, tb[2] - Math.cos(a) * tl * t];
    };
  const t1 = bone(tb, 0),
    t2 = bone(tp(0.35), t1),
    t3 = bone(tp(0.68), t2);
  {
    const bush = q.bush
      ? [0.5, 0.85, 1.25, 1.1, 0.1]
      : tl > 0.3 && !flat && kd === K.fur && !q.tailtuft && tw > 0.04
        ? [0.62, 1, 1.12, 0.8, 0.06]
        : flat
          ? [1.5, 1.0, 0.62, 0.32, 0.04]
          : [1.25, 1, 0.85, 0.72, 0.4];
    g.tube(
      [[0, tb[1] + (flat ? 0 : 0.02), tb[2] + L * 0.06], tp(0.2), tp(0.5), tp(0.8), tp(1)],
      bush.map((v, i) => [tw * v, tw * v * (flat ? 1.05 : 1)]),
      {
        ...S,
        seg: 14,
        sub: 3,
        up: [1, 0, 0],
        bones: [
          [
            [0, 0.5],
            [t1, 0.5],
          ],
          [[t1, 1]],
          [[t2, 1]],
          [[t3, 1]],
          [[t3, 1]],
        ],
        color: (x, y, z) => {
          const t = clamp(_hx(y - tb[1], z - tb[2]) / tl);
          let m = mix(c2, c, 0.4);
          if (o.tip) m = mix(m, o.tip, smooth(0.72, 0.84, t));
          if (flat) m = mix(c, c2, smooth(-0.02, 0.06, y - tp(t)[1]));
          return m;
        },
        glow: glowMk(1),
        fl: tw > 0.035 ? 1 : 0.2,
      },
    );
    if (q.tailtuft)
      for (let i = 0; i < 6 + 6 * (q.tailtuft - 1); i++) {
        const a = i * 2.4,
          st = q.tailtuft === 3 ? 0.12 + (0.7 * (i % 6)) / 6 : q.tailtuft === 2 ? 0.55 + (0.3 * (i % 3)) / 3 : 0.86,
          p = tp(st),
          R = tw * (q.tailtuft === 3 ? 0.8 : 0.9),
          l = tl * (q.tailtuft === 3 ? 0.42 : 0.3);
        g.tube(
          [
            p,
            [p[0] + Math.cos(a) * R, p[1] - l * 0.4, p[2] + Math.sin(a) * R - l * 0.1],
            [p[0] + Math.cos(a) * R * 0.5, p[1] - l, p[2] - l * 0.14 + Math.sin(a) * R * 0.5],
          ],
          [tw * 0.5, tw * 0.62, 0.003],
          { kind: K.fur, color: o.mane || o.tip || c2, seg: 6, sub: 2, b: [[t3, 1]] },
        );
      }
  }
  manes();
  function horns() {
    const st = { kind: K.stone, spec: 0.3, color: o.horn || '#8a7a64', seg: 9, sub: 3 };
    for (const s of [-1, 1]) {
      const an = o.antler ?? q.antler;
      if (an) {
        const k = an,
          R = [
            [s * 0.06, 0.14, 0.08],
            [s * 0.16 * k, 0.5 * k, -0.12],
            [s * 0.42 * k, 0.86 * k, -0.1],
            [s * 0.46 * k, 1.28 * k, 0.1],
          ];
        const col = { ...st, kind: K.bark, color: '#c6ab80' };
        tube(R, [0.045, 0.04, 0.032, 0.004], col);
        for (const [i, t, d] of [
          [0, 0.3, [0.05, 0.12, 0.4], 0.34],
          [1, 0.1, [0.1, 0.25, 0.38], 0.34],
          [1, 0.85, [0.3, 0.25, -0.1], 0.34],
          [2, 0.45, [-0.12, 0.38, 0.22], 0.36],
          [2, 0.7, [0.28, 0.3, -0.12], 0.28],
        ]) {
          const a = R[i].map((v, j) => lerp(v, R[i + 1][j], t));
          tube(
            [
              a,
              [a[0] + s * d[0] * k * 0.55, a[1] + d[1] * k * 0.4, a[2] + d[2] * k * 0.6],
              [a[0] + s * d[0] * k * 0.7, a[1] + d[1] * k, a[2] + d[2] * k * 0.8],
            ],
            [0.028, 0.022, 0.003],
            { ...col, seg: 7 },
          );
        }
      }
      if (q.ringhorn)
        tube(
          [
            [s * 0.07, 0.13, 0.14],
            [s * 0.11, 0.4, 0.02],
            [s * 0.17, 0.72, -0.12],
            [s * 0.14, 1.05, -0.1],
          ],
          [0.042, 0.038, 0.028, 0.004],
          { ...st, color: (x, y) => shade('#3a2f28', 0.8 + 0.5 * (Math.sin(y * 260) > 0 ? 1 : 0)) },
        );
      if (q.curl) {
        const cp = [],
          cq = [];
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * 5;
          cp.push([s * (0.1 + i * 0.034), 0.12 + Math.sin(a) * 0.36, 0.06 - (1 - Math.cos(a)) * 0.32]);
          cq.push(0.15 * (1 - i * 0.072));
        }
        tube(cp, cq, { ...st, sub: 2, color: (x, y, z, i) => shade('#b8a27a', 0.78 + 0.35 * (((i / 10) | 0) % 2)) });
      }
      if (q.boss) {
        tube(
          [
            [s * 0.02, 0.19, 0.1],
            [s * 0.22, 0.2, 0.06],
            [s * 0.5, 0.03, -0.02],
            [s * 0.72, 0.16, -0.06],
            [s * 0.7, 0.42, -0.04],
          ],
          [
            [0.1, 0.07],
            [0.1, 0.07],
            [0.066, 0.06],
            [0.042, 0.04],
            [0.004, 0.004],
          ],
          { ...st, color: '#4a423a', seg: 12 },
        );
      }
      if (q.beard && s > 0)
        for (let i = 0; i < 7; i++)
          tube(
            [
              [(i - 3) * 0.018, -0.17, 0.62],
              [(i - 3) * 0.02, -0.36, 0.6],
              [(i - 3) * 0.008, -0.6 + Math.abs(i - 3) * 0.05, 0.52],
            ],
            [0.028, 0.03, 0.003],
            { kind: K.fur, color: o.mane || c2, seg: 6, sub: 2 },
          );
      if (q.cheeks)
        for (let i = 0; i < 5; i++)
          tube(
            [
              [s * 0.24, -0.02 - i * 0.05, 0.32 - i * 0.02],
              [s * 0.36, -0.14 - i * 0.05, 0.26],
              [s * 0.34, -0.34 - i * 0.04, 0.22],
            ],
            [0.05, 0.045, 0.003],
            { kind: K.fur, color: mix(c3, c, i * 0.15), seg: 6, sub: 2 },
          );
      if (q.teeth && q.hd === 'feline')
        for (let i = 0; i < 3; i++)
          tube(
            [
              [s * 0.1, -0.07 - i * 0.025, 0.93],
              [s * 0.34, -0.08 - i * 0.05, 0.9],
            ],
            [0.004, 0.001],
            { color: '#f4f0e8', seg: 4 },
          );
    }
    if (q.horn) {
      tube(
        [
          [0, 0.02, 0.82],
          [0, 0.22, 0.9],
          [0, 0.5, 0.92],
          [0, 0.72, 0.8],
        ],
        [
          [0.095, 0.1],
          [0.07, 0.075],
          [0.04, 0.042],
          [0.004, 0.004],
        ],
        st,
      );
      tube(
        [
          [0, 0.08, 0.58],
          [0, 0.22, 0.6],
          [0, 0.34, 0.56],
        ],
        [
          [0.075, 0.08],
          [0.045, 0.05],
          [0.004, 0.004],
        ],
        st,
      );
    }
    if (q.folds)
      for (const [z, w] of [
        [-0.1, 1.02],
        [0.2, 1.03],
        [0.38, 0.98],
      ]) {
        const p = [];
        for (let i = 0; i <= 18; i++) {
          const a = -0.6 + (i / 18) * (Math.PI + 1.2);
          p.push([
            Math.cos(a) * W * w * (z > 0.3 ? 0.92 : 1),
            T - D * 0.5 + Math.sin(a) * D * 0.53 + (z > 0 ? hump * 0.8 * Math.max(0, Math.sin(a)) : 0),
            z * L + 0.06 * Math.cos(a * 2),
          ]);
        }
        g.tube(p, 0.018, {
          kind: K.leather,
          spec: 0.03,
          color: shade(c, 0.9),
          seg: 7,
          b:
            z < 0
              ? [
                  [0, 0.6],
                  [1, 0.4],
                ]
              : [[1, 1]],
          open: 1,
        });
      }
  }
  function trunk() {
    let pr = 3;
    const pts = [
        [0, -0.05, 0.66],
        [0, -0.22, 0.92],
        [0, -0.62, 1.02],
        [0, -1.1, 0.98],
        [0, -1.55, 0.98],
        [0, -1.8, 1.12],
      ],
      bn = [hb];
    for (let i = 1; i < 5; i++) {
      pr = bone(P(...pts[i]), pr);
      bn.push([[pr, 1]]);
    }
    bn.push([[pr, 1]]);
    trunkB = pr;
    tube(
      pts,
      [
        [0.17, 0.19],
        [0.135, 0.15],
        [0.105, 0.115],
        [0.082, 0.09],
        [0.064, 0.07],
        [0.05, 0.055],
      ],
      {
        ...S,
        kind: kd,
        seg: 16,
        sub: 4,
        color: (x, y) => shade(q.shag ? c : mix(c, c3, 0.2), 0.92 + 0.1 * Math.sin(y * 60)),
        bones: bn,
        up: [1, 0, 0],
        fl: 0.5,
      },
    );
    g.loft(
      [
        hr(0.3, 0.2, -0.3, -0.42, [[4, 1]]),
        hr(0.55, 0.15, -0.33, -0.46, [[4, 1]]),
        hr(0.74, 0.07, -0.36, -0.45, [[4, 1]]),
      ],
      { ...S, seg: 14, sub: 2, color: shade(c, 0.9), fl: 0.5 },
    );
    for (const s of [-1, 1]) {
      const k = q.tusks;
      tube(
        k === 1
          ? [
              [s * 0.17, -0.22, 0.62],
              [s * 0.25, -0.5, 0.82],
              [s * 0.27, -0.68, 1.12],
              [s * 0.22, -0.66, 1.42],
            ]
          : [
              [s * 0.17, -0.22, 0.62],
              [s * 0.34, -0.75, 0.9],
              [s * 0.5, -1.05, 1.4],
              [s * 0.42, -0.95, 1.95],
              [s * 0.12, -0.5, 2.2],
            ],
        k === 1 ? [0.06, 0.058, 0.045, 0.006] : [0.075, 0.075, 0.066, 0.048, 0.006],
        { kind: K.stone, spec: 0.5, color: '#efe4c8', seg: 12, sub: 4 },
      );
      const eb = bone(P(s * 0.36, 0.16, 0.12), 3),
        k2 = q.bigear;
      g.sheet(
        7,
        8,
        (u, v) => {
          const e = Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.82)) * (1 - v * 0.15);
          return P(
            s * (0.35 + u * 0.3 * k2),
            0.34 * (k2 < 1 ? 0.7 : 1) - v * 1.0 * k2,
            0.12 - u * 0.72 * k2 * e + Math.sin(u * 3 + v * 4) * 0.025,
          );
        },
        { kind: kd, col: (u, v) => shade(mix(c, '#c08a7a', u > 0.8 ? 0.2 : 0), 0.82 + 0.2 * (1 - v)), b: [[eb, 1]] },
      );
      earB.push([eb, s]);
    }
  }
  function manes() {
    const tuft = (p, d, l, w, bn, col) =>
      g.tube(
        [
          p,
          p.map((v, i) => v + d[i] * l * 0.5 + (i === 1 ? 0.03 * l : 0)),
          p.map((v, i) => v + d[i] * l - (i === 1 ? l * 0.28 : 0)),
        ],
        [w * 0.8, w, 0.003],
        { kind: K.fur, color: col, seg: 6, sub: 2, b: bn },
      );
    const nk = (t, a, k) => {
      const y = lerp(n0[1], hp[1], t),
        z = lerp(n0[2], hp[2], t),
        R = lerp(q.nk[2], q.nk[3], t);
      return [Math.cos(a) * lerp(W * 0.74, q.nk[3], t) * k, y + Math.sin(a) * R * k, z];
    };
    if ((o.mane3 ?? q.mane) === 'lion') {
      const mc = o.mane || '#4a2a16';
      for (let i = 0; i < 150; i++) {
        const t = r() * 1.12 - 0.06,
          a = r() * TAU,
          p = nk(Math.min(1, t), a, 0.88),
          d = [Math.cos(a) * 0.75, Math.sin(a) * 0.62 - 0.18, t > 0.8 ? 0.15 : -0.45];
        tuft(
          p,
          d,
          0.24 + r() * 0.14,
          0.045,
          t > 0.72
            ? hb
            : t > 0.3
              ? [[2, 1]]
              : [
                  [1, 0.6],
                  [2, 0.4],
                ],
          mix(mix(mc, o.mane2 || c, clamp(t * 0.9 - 0.1)), '#000000', r() * 0.25),
        );
      }
      for (let i = 0; i < 26; i++) {
        const a = -0.5 + (i / 25) * (Math.PI + 1);
        const p = P(Math.cos(a) * 0.3, 0.02 + Math.sin(a) * 0.28, 0.12);
        tuft(p, [Math.cos(a), Math.sin(a) * 0.9 + 0.05, -0.1], 0.17, 0.045, hb, mix(o.mane2 || c, mc, r() * 0.5));
      }
    }
    if (q.crest) {
      const n = 26,
        mc = o.mane || c2;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        let p, bn;
        const hi = q.crest === 1 ? 0.1 : q.crest === 2 ? 0.1 : 0.2;
        if (t < 0.35) {
          p = nk(1 - t / 0.35, Math.PI / 2, 0.92);
          bn = t < 0.12 ? hb : [[2, 1]];
        } else {
          const z = lerp(0.4, -0.3, (t - 0.35) / 0.65);
          p = [0, T + (z > 0.1 ? hump * 0.9 : 0) - (z < 0 ? rp * -z * 2.6 : 0) - 0.015, z * L];
          bn =
            z > 0
              ? [[1, 1]]
              : [
                  [0, 0.6],
                  [1, 0.4],
                ];
        }
        for (const s of [-1, 1])
          tuft(
            [p[0] + s * 0.012, p[1], p[2]],
            [s * (q.crest === 3 ? 0.5 : 0.16), 0.8, -0.65],
            hi * (1 - t * 0.5) * (0.85 + r() * 0.3),
            0.02 + D * 0.02,
            bn,
            shade(mc, 0.8 + r() * 0.5),
          );
      }
    }
    if (q.mohawk)
      for (let i = 0; i < 26; i++) {
        const t = i / 25,
          p = nk(t, Math.PI / 2, 0.9);
        g.box(p[0], p[1] - 0.01, p[2] - 0.02, 0.026, 0.13, 0.055, {
          kind: K.fur,
          bevel: 0.01,
          color: ((i / 2) | 0) % 2 ? '#1a1614' : '#ece4d6',
          b:
            t > 0.8
              ? hb
              : t > 0.3
                ? [[2, 1]]
                : [
                    [1, 0.5],
                    [2, 0.5],
                  ],
        });
      }
    if (q.horsemane) {
      const mc = o.mane || '#1c1614';
      for (let i = 0; i < 44; i++) {
        const t = r(),
          p = nk(t, Math.PI / 2 - 0.1, 0.94),
          s = i % 5 ? 1 : -1,
          l = 0.26 + r() * 0.14;
        g.tube(
          [
            p,
            [p[0] + s * 0.07, p[1] + 0.02, p[2] - 0.02],
            [p[0] + s * (0.13 + 0.03 * r()), p[1] - l * 0.55, p[2] - 0.03],
            [p[0] + s * 0.13, p[1] - l, p[2] - 0.02],
          ],
          [0.024, 0.03, 0.028, 0.003],
          {
            kind: K.fur,
            color: shade(mc, 0.8 + r() * 0.5),
            seg: 6,
            sub: 3,
            b:
              t > 0.8
                ? hb
                : t > 0.3
                  ? [[2, 1]]
                  : [
                      [1, 0.5],
                      [2, 0.5],
                    ],
          },
        );
      }
      for (let i = 0; i < 7; i++)
        tube(
          [
            [(i - 3) * 0.012, 0.15, 0.04],
            [(i - 3) * 0.025, 0.18, 0.2],
            [(i - 3) * 0.03, 0.08, 0.36],
          ],
          [0.03, 0.034, 0.003],
          { kind: K.fur, color: mc, seg: 6, sub: 2 },
        );
    }
    if (q.ruff === 2)
      for (let i = 0; i < 46; i++) {
        const t = r() * 0.9,
          a = -Math.PI / 2 + (r() - 0.5) * 2.4,
          p = nk(t, a, 0.9);
        tuft(
          p,
          [Math.cos(a) * 0.5, -0.75, -0.1],
          0.2,
          0.05,
          t > 0.5
            ? [[2, 1]]
            : [
                [1, 0.5],
                [2, 0.5],
              ],
          shade(c2, 0.75 + r() * 0.4),
        );
      }
    if (q.shag) {
      for (let i = 0; i < 150; i++) {
        const z = r.range(-0.46, 0.5),
          s = r.sign(),
          y = T - D * r.range(0.55, 0.95);
        tuft(
          [s * W * (1 - Math.abs(z) * 0.35), y, z * L],
          [s * 0.25, -1, -0.05],
          0.42 + r() * 0.28,
          0.085,
          z > 0 ? [[1, 1]] : [[0, 1]],
          mix(c, c2, r() * 0.8),
        );
      }
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        tuft(
          P(Math.cos(a) * 0.26, 0.34, 0.1 + Math.sin(a) * 0.26),
          [Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5],
          0.3,
          0.09,
          hb,
          mix(c, c2, r()),
        );
      }
    }
    if (o.saddle) {
      const y = T + hump * 0.6;
      g.loft(
        [-0.2, -0.1, 0.02, 0.12].map((z, i) => ({
          p: [0, y - 0.1, z * L],
          rx: W * 1.1,
          rz: 0.125,
          u: [1, 0, 0],
          v: [0, 1, 0],
        })),
        {
          kind: K.cloth,
          color: o.saddle,
          seg: 20,
          open: 1,
          double: 1,
          b: [
            [1, 0.5],
            [0, 0.5],
          ],
        },
      );
      g.sheet(
        10,
        3,
        (u, v) => {
          const a = lerp(-0.35, Math.PI + 0.35, u);
          return [Math.cos(a) * W * 1.12, T - D * 0.4 + Math.sin(a) * D * 0.45, lerp(-0.24, 0.16, v) * L];
        },
        {
          kind: K.cloth,
          col: (u, v) => (u < 0.06 || u > 0.94 || v === 0 || v === 1 ? rgb('#e0b84a') : rgb(o.saddle)),
          b: [
            [1, 0.5],
            [0, 0.5],
          ],
        },
      );
      g.loft(
        [
          [-0.2, 0.1, 0.1],
          [-0.13, 0.15, 0.035],
          [0, 0.13, 0.02],
          [0.1, 0.1, 0.06],
          [0.14, 0.05, 0.12],
        ].map(v => ({
          p: [0, y + 0.03 + v[2] * 0.5, v[0] * L * 0.85 - 0.03],
          rx: v[1],
          rz: 0.035 + v[2] * 0.3,
          u: [1, 0, 0],
          v: [0, 1, 0],
        })),
        {
          kind: K.leather,
          spec: 0.4,
          color: '#6a3f22',
          seg: 16,
          sub: 3,
          b: [
            [1, 0.5],
            [0, 0.5],
          ],
        },
      );
      for (const s of [-1, 1])
        g.tube(
          [
            [s * W * 1.1, T - D * 0.15, 0.02],
            [s * W * 1.2, T - D * 0.5, 0.04],
            [s * W * 1.2, T - D * 0.72, 0.05],
          ],
          [
            [0.03, 0.01],
            [0.026, 0.01],
            [0.05, 0.02],
          ],
          { kind: K.leather, color: '#4a2c18', seg: 7, b: [[1, 1]] },
        );
      if (HD) {
        for (const z of [0.5, 0.1]) {
          const a = HD.p.reduce((m, e) => (Math.abs(e[0] - z) < Math.abs(m[0] - z) ? e : m)),
            p = [];
          for (let i = 0; i <= 12; i++) {
            const t = (i / 12) * TAU;
            p.push([Math.cos(t) * (a[1] + 0.012), (a[2] + a[3]) / 2 + Math.sin(t) * ((a[2] - a[3]) / 2 + 0.015), a[0]]);
          }
          tube(
            p,
            p.map(() => 0.016),
            { kind: K.leather, color: '#4a2c18', seg: 6 },
          );
        }
      }
    }
  }
  function reptileHead() {
    const cr = q.croc,
      hc = (x, y, z) =>
        mix(
          mix(c3, c, smooth(hp[1] - 0.08, hp[1] - 0.01, y)),
          c2,
          0.5 * smooth(hp[1] + 0.02, hp[1] + 0.1, y + noise(x * 20 + 9, z * 20) * 0.05),
        );
    const pf = cr
      ? [
          [-0.08, 0.26, 0.15, -0.02],
          [0.08, 0.28, 0.17, -0.03],
          [0.24, 0.25, 0.165, -0.03],
          [0.38, 0.165, 0.1, -0.035],
          [0.55, 0.128, 0.072, -0.035],
          [0.75, 0.112, 0.06, -0.035],
          [0.9, 0.12, 0.07, -0.035],
          [1, 0.07, 0.04, -0.02],
        ]
      : [
          [-0.1, 0.23, 0.2, -0.05],
          [0.1, 0.26, 0.23, -0.06],
          [0.35, 0.24, 0.21, -0.06],
          [0.6, 0.19, 0.15, -0.06],
          [0.85, 0.14, 0.1, -0.05],
          [1, 0.06, 0.04, -0.02],
        ];
    g.loft(
      pf.map(a => hr(a[0], a[1], a[2], a[3], hb)),
      { ...S, color: hc, fl: 0 },
    );
    g.loft(
      pf.map(a => hr(a[0] * 0.985, a[1] * 0.92, a[3] - 0.012, a[3] - (cr ? 0.085 : 0.1), [[4, 1]])),
      { ...S, seg: 18, sub: 3, color: mix(c3, c, 0.3), fl: 0 },
    );
    g.loft(
      pf.slice(1, -1).map(a => hr(a[0], a[1] * 0.84, a[3] + 0.012, a[3] - 0.02, hb)),
      { kind: K.skin, color: '#a85a50', seg: 10 },
    );
    for (const s of [-1, 1]) {
      if (cr)
        ball(s * 0.13, 0.185, 0.24, 0.06, 0.055, 0.075, { kind: K.scale, color: hc(0, hp[1] + 0.05, hp[2]), seg: 12 });
      ball(s * (cr ? 0.155 : 0.2), cr ? 0.2 : 0.13, cr ? 0.27 : 0.5, 0.034, 0.034, 0.04, {
        color: o.eye || '#d8b43a',
        spec: 1,
        glow: 0.15,
        seg: 10,
      });
      ball(s * (cr ? 0.175 : 0.222), cr ? 0.205 : 0.132, cr ? 0.28 : 0.505, 0.012, 0.026, 0.014, {
        color: '#060505',
        spec: 1,
        seg: 7,
      });
      if (cr) ball(s * 0.04, 0.078, 0.93, 0.028, 0.02, 0.035, { kind: K.scale, color: c2, seg: 8 });
      const nT = cr ? 13 : 0;
      for (let i = 0; i < nT; i++) {
        const z = 0.36 + i * 0.047,
          a = pf.find(e => e[0] >= z) || pf[6],
          big = i % 4 === 1 ? 1.7 : 1;
        tube(
          [
            [s * a[1] * 0.93, a[3] + 0.01, z],
            [s * a[1] * 0.97, a[3] - 0.045 * big, z],
          ],
          [0.013 * big ** 0.5, 0.002],
          { color: '#f0e8d0', spec: 0.5, seg: 5 },
        );
        tube(
          [
            [s * a[1] * 0.86, a[3] - 0.02, z + 0.022],
            [s * a[1] * 0.9, a[3] + 0.028, z + 0.022],
          ],
          [0.011, 0.002],
          { color: '#e8dcc0', seg: 5, b: [[4, 1]] },
        );
      }
    }
    if (q.tongue)
      for (const s of [-1, 1])
        tube(
          [
            [0, -0.055, 0.7],
            [0, -0.07, 1.1],
            [s * 0.05, -0.09, 1.3],
          ],
          [0.018, 0.014, 0.002],
          { kind: K.skin, color: '#d8b050', seg: 6, b: [[4, 1]] },
        );
    if (cr)
      for (let i = 0; i < 26; i++)
        for (const s of [-1, 1]) {
          const z = lerp(L * 0.42, -L * 0.5 - tl0 * 0.8, i / 25),
            on = z > -L * 0.5,
            t = on ? 0 : (-L * 0.5 - z) / tl0,
            y = on
              ? T + 0.0 - (z < -0.2 * L ? rp : 0) - 0.02
              : T - D * 0.36 - Math.sin(0.05) * t - t * 0.28 + 0.12 * (1 - t),
            x = s * (on ? W * 0.26 : 0.06 * (1 - t));
          g.tube(
            [
              [x, y, z + 0.05],
              [x, y + 0.07 * (1 - t * 0.2), z],
              [x, y, z - 0.06],
            ],
            [
              [0.03, 0.02],
              [0.018, 0.03],
              [0.02, 0.02],
            ],
            { kind: K.scale, color: shade(c2, 0.8), seg: 5, b: z > 0 ? [[1, 1]] : on ? [[0, 1]] : [[tailRef(t), 1]] },
          );
        }
  }
  function sprawl() {
    for (const [F, s] of [
      [1, -1],
      [1, 1],
      [0, -1],
      [0, 1],
    ]) {
      const pb = F ? 1 : 0,
        z = F ? L * 0.27 : -L * 0.33,
        A = [s * W * 0.75, T - D * 0.55, z],
        B = [s * (W + 0.17), T - D * 0.5, z + (F ? -0.05 : 0.1)],
        C = [s * (W + 0.22), 0.06, z + (F ? 0.06 : 0.0)];
      const a = bone(A, pb),
        b = bone(B, a),
        e = bone(C, b);
      legs.push([a, b, e, e, F, s]);
      g.tube(
        [
          [A[0] * 0.8, A[1], A[2]],
          [lerp(A[0], B[0], 0.5), A[1] + 0.02, lerp(A[2], B[2], 0.5)],
          B,
          [lerp(B[0], C[0], 0.6), lerp(B[1], C[1], 0.5), lerp(B[2], C[2], 0.5)],
          C,
        ],
        [
          [lr * 1.9, lr * 2.1],
          [lr * 1.5, lr * 1.65],
          [lr * 1.15, lr * 1.15],
          [lr * 0.95, lr * 0.95],
          [lr * 0.9, lr],
        ],
        {
          ...S,
          seg: 14,
          sub: 3,
          color: (x, y) => mix(c, c2, 0.4 * smooth(0.1, T, y)),
          bones: [
            [[pb, 1]],
            [[a, 1]],
            [
              [a, 0.5],
              [b, 0.5],
            ],
            [[b, 1]],
            [[e, 1]],
          ],
          fl: 0,
        },
      );
      for (let i = 0; i < 5; i++) {
        const t = -0.9 + i * 0.45,
          l = 0.15;
        g.tube(
          [
            [C[0], 0.045, C[2]],
            [C[0] + Math.sin(t) * l * 0.6 + s * 0.02, 0.035, C[2] + Math.cos(t) * l * 0.6],
            [C[0] + Math.sin(t) * l + s * 0.03, 0.015, C[2] + Math.cos(t) * l],
          ],
          [lr * 0.55, lr * 0.38, 0.004],
          { kind: kd, color: shade(c, 0.8), b: [[e, 1]], seg: 7 },
        );
      }
    }
  }
  function tailRef() {
    return 0;
  }
  return {
    g,
    J,
    par,
    face: [hp, hl],
    pose: quadPose(q, { legs, t1, t2, t3, trunkB, flat, belly }),
    h: Math.max(T + hump, hp[1] + hl * 0.35) + (q.antler || o.antler ? 0.4 : 0),
    r: Math.max(W * 1.6, L * 0.42),
    stride: 1,
    seat: T + hump * 0.6 + 0.02,
    stepLen: Math.max(0.2, belly),
    top: T,
  };
}
// gaits: walk, trot and gallop blend with speed; heads look about, tails swish, grazers graze
function quadPose(q, { legs, t1, t2, t3, trunkB, flat, belly }) {
  const WALK = [0.25, 0.75, 0, 0.5],
    GAL = [0.5, 0.6, 0, 0.12],
    cat = q.hd === 'feline',
    heavy = q.foot === 'pad';
  return (R, s, st) => {
    const t = st.t,
      m = Math.min(1, s.mv * 1.4),
      run = heavy ? 0 : smooth(2.6, 5.2, s.mv / Math.max(0.35, belly)),
      p = st.phase,
      br = Math.sin(t * 1.6) * 0.012;
    const sway = Math.sin(p) * m;
    const atk = s.atk ? Math.sin(Math.min(1, s.atk) * Math.PI) : 0,
      wind = s.atk && s.atk < 0.35 ? Math.sin((s.atk / 0.35) * Math.PI) : 0;
    const gz = s.eat && q.graze && !m ? smooth(-0.2, 0.3, Math.sin(t * 0.23 + st.seed)) : 0;
    st.gz = damp(st.gz || 0, gz, 2, 0.016);
    if (q.hop && m > 0.1) {
      const h = Math.max(0, Math.sin(p)),
        g = Math.cos(p);
      R(0, -h * 0.35 + g * 0.15, 0, 0, 0, h * belly * 1.7, 0);
      R(1, h * 0.35 - g * 0.15);
      R(2, -0.1);
      R(3, 0.1);
      for (const [a, b, d, e, F] of legs) {
        R(a, F ? g * 0.9 : -g * 1.1);
        R(b, F ? -h * 0.6 : h * 0.9);
        R(d, F ? h * 0.5 : -h * 0.8);
        R(e, 0);
      }
      return;
    }
    const flex = Math.sin(p) * 0.16 * run;
    R(
      0,
      -flex + (s.roar && q.hd === 'bear' ? -0.9 * s.roar0 : 0),
      flat ? sway * 0.16 : sway * 0.02,
      Math.sin(p) * 0.025 * m * (1 - run),
      0,
      (Math.abs(Math.sin(p)) * 0.05 * m + run * Math.max(0, Math.sin(p + 0.8)) * 0.12) * belly - wind * 0.06 * belly,
      0,
    );
    R(1, flex * 1.7 + br, flat ? -sway * 0.24 : -sway * 0.03);
    const look = m || atk ? 0 : Math.sin(t * 0.37 + st.seed) * 0.35 * (1 - st.gz),
      G = (q.graze || 0) * st.gz;
    R(2, br - flex * 0.8 + G * 1.05 - atk * 0.25 + run * 0.18 + wind * -0.2, look * 0.45);
    R(
      3,
      Math.sin(p * 2) * 0.035 * m + G * 0.55 + (s.roar ? -0.35 : 0) - run * 0.12 + atk * 0.2,
      look * 0.6,
      Math.sin(t * 0.21) * 0.05,
    );
    R(
      4,
      (s.roar ? 0.55 : 0) +
        atk * 0.62 +
        (G > 0.8 ? Math.max(0, Math.sin(t * 6)) * 0.12 : 0) +
        (q.teeth && s.combat ? 0.16 : 0),
    );
    legs.forEach(([a, b, d, e, F, S], i) => {
      const ph = p + TAU * lerp(WALK[i], GAL[i], run),
        sn = Math.sin(ph),
        cs = Math.cos(ph),
        li = Math.max(0, cs) * m,
        A = lerp(0.36, 0.72, run) * m * (heavy ? 0.75 : 1);
      if (flat) {
        R(a, 0, S * -sn * 0.5 * m, S * li * 0.35);
        R(b, 0, 0, -S * li * 0.3);
        return;
      }
      let u = -sn * A + (F ? 0.02 : -0.02) * m,
        l = 0,
        f = 0,
        tq = 0;
      if (F) {
        l = -li * lerp(0.45, 0.75, run);
        f = li * lerp(1.0, 1.5, run);
        tq = li * 0.5;
      } else {
        u -= run * 0.1;
        l = li * lerp(0.45, 0.8, run);
        f = -li * lerp(0.6, 1.0, run) - Math.max(0, sn) * 0.1 * m;
        tq = li * 0.4;
      }
      if (atk && F && (cat || q.hd === 'bear') && S > 0) {
        u -= atk * 1.1;
        l -= atk * 0.5;
        f += atk * 0.6;
      }
      if (s.roar && q.hd === 'bear' && F) {
        u += 0.5;
        l -= 0.4;
      }
      if (G && F) u += (S * 0.22 - 0.05) * G;
      if (s.sit) {
        u += F ? -0.9 : -1.2;
        l += F ? 1.6 : 2;
      }
      R(a, u, 0, atk && F && S > 0 ? 0.2 * atk : 0);
      R(b, l);
      R(d, f);
      if (e !== d) R(e, tq + sn * 0.15 * m);
    });
    const sw = Math.sin(t * (m ? 3 : 1.1) + st.seed),
      lift = run * 0.55 + (s.combat ? 0.15 : 0);
    R(t1, flat ? 0 : lift * 0.8, sw * (flat ? 0.12 : 0.16) + (flat ? -sway * 0.3 : 0), 0);
    R(t2, flat ? 0 : lift * 0.3, sw * 0.22 + (flat ? -Math.sin(p - 0.8) * 0.35 * m : 0));
    R(
      t3,
      flat ? 0 : cat ? 0.5 * Math.sin(t * 0.9) : 0,
      Math.sin(t * 1.1 - 0.8 + st.seed) * 0.26 + (flat ? -Math.sin(p - 1.6) * 0.4 * m : 0),
    );
    if (trunkB)
      for (let i = 3; i >= 0; i--)
        R(
          trunkB - i,
          Math.sin(t * 0.9 - (3 - i) * 0.7) * 0.07 - atk * 0.45 - (s.roar ? 0.5 : 0),
          0,
          Math.sin(t * 0.7 - (3 - i) * 0.6) * 0.1,
        );
    st.lunge = atk * q.L * 0.38;
  };
}
// ---- birds ---------------------------------------------------------------------------------
const BIRD = {
  // body length, leg length, neck [up, fwd], head size, beak [length, radius, hook], wing span share
  ostrich: {
    b: 0.62,
    w: 0.34,
    leg: 1.15,
    lr: 0.042,
    nk: [0.95, 0.28],
    nr: [0.1, 0.05],
    hs: 0.1,
    bk: [0.16, 0.05, 0.1],
    bare: 1,
    wing: 0.5,
    run: 1,
    plume: 1,
  },
  heron: {
    b: 0.3,
    w: 0.12,
    leg: 0.62,
    lr: 0.013,
    nk: [0.42, 0.16],
    nr: [0.055, 0.03],
    hs: 0.058,
    bk: [0.24, 0.022, 0.05],
    wing: 1,
    crest: 1,
  },
  vulture: {
    b: 0.34,
    w: 0.17,
    leg: 0.3,
    lr: 0.022,
    nk: [0.17, 0.17],
    nr: [0.08, 0.045],
    hs: 0.062,
    bk: [0.12, 0.03, 0.7],
    bare: 1,
    wing: 1.9,
    ruff: 1,
    fly: 1,
  },
  owl: {
    b: 0.21,
    w: 0.14,
    leg: 0.12,
    lr: 0.018,
    nk: [0.13, 0.06],
    nr: [0.1, 0.085],
    hs: 0.1,
    bk: [0.036, 0.016, 0.9],
    wing: 1.5,
    owl: 1,
    fly: 1,
  },
  eagle: {
    b: 0.32,
    w: 0.15,
    leg: 0.24,
    lr: 0.022,
    nk: [0.17, 0.13],
    nr: [0.085, 0.06],
    hs: 0.072,
    bk: [0.11, 0.032, 0.9],
    wing: 1.9,
    fly: 1,
  },
  raven: {
    b: 0.2,
    w: 0.09,
    leg: 0.16,
    lr: 0.011,
    nk: [0.1, 0.08],
    nr: [0.055, 0.045],
    hs: 0.05,
    bk: [0.095, 0.02, 0.2],
    wing: 1.5,
    fly: 1,
  },
};
function bird(kind, o) {
  const q = BIRD[kind],
    g = new Geo();
  g.skin = true;
  const c = rgb(o.c),
    c2 = rgb(o.c2),
    c3 = rgb(o.c3 || mix(c, '#ffffff', 0.4)),
    F = K.fur,
    r = RNG(5),
    Y = q.leg + q.w * 0.7,
    B = q.b;
  const J = [],
    par = [],
    bone = (p, a) => {
      J.push(p);
      par.push(a);
      return J.length - 1;
    };
  bone([0, Y, 0], -1);
  const nb = [0, Y + q.w * 0.35, B * 0.62],
    hp = [0, nb[1] + q.nk[0], nb[2] + q.nk[1]],
    mid = [0, lerp(nb[1], hp[1], 0.5), lerp(nb[2], hp[2], 0.5) + (q.nk[0] > 0.4 ? 0.06 : 0)];
  bone(nb, 0);
  bone(mid, 1);
  bone(hp, 2);
  const bc = (x, y, z) => {
    const v = (y - Y) / q.w,
      n = noise(x * 20 + 9, z * 20 + 9) - 0.5;
    return shade(
      mix(mix(c3, c, smooth(-0.7, 0.1, v + n * 0.5)), c2, 0.6 * smooth(0.3, 0.9, v + n * 0.3)),
      0.9 + n * 0.3,
    );
  };
  g.loft(
    [
      [-1.05, 0.12, 0.1, 0.12],
      [-0.75, 0.6, 0.55, 0.12],
      [-0.3, 0.95, 0.92, 0.04],
      [0.15, 1, 1, 0],
      [0.55, 0.78, 0.82, 0.1],
      [0.82, 0.36, 0.4, 0.3],
    ].map(v => ({
      p: [0, Y + v[3] * q.w, v[0] * B],
      rx: v[1] * q.w,
      rz: v[2] * q.w,
      u: [1, 0, 0],
      v: [0, 1, 0],
      b:
        v[0] > 0.6
          ? [
              [0, 0.5],
              [1, 0.5],
            ]
          : [[0, 1]],
    })),
    { kind: F, color: bc, seg: 22, sub: 4, glow: o.mk ? -o.mk : 0 },
  );
  const nkc = q.bare ? rgb(o.skin || '#d89a86') : c;
  g.tube(
    [[0, nb[1] - q.w * 0.2, nb[2] - B * 0.2], nb, mid, hp],
    [[q.nr[0] * 1.6, q.nr[0] * 1.7], q.nr[0] * 1.15, lerp(q.nr[0], q.nr[1], 0.6), q.nr[1]],
    {
      kind: q.bare ? K.skin : F,
      color: q.bare ? nkc : (x, y, z) => mix(c3, c, smooth(-0.02, 0.04, z < hp[2] ? 0.04 : -0.02)),
      seg: 14,
      sub: 4,
      bones: [
        [[0, 1]],
        [[1, 1]],
        [[2, 1]],
        [
          [2, 0.4],
          [3, 0.6],
        ],
      ],
      up: [1, 0, 0],
    },
  );
  const hs = q.hs,
    hb = [[3, 1]],
    P = (x, y, z) => [x * hs, hp[1] + y * hs, hp[2] + z * hs],
    T = (pts, rr, op) =>
      g.tube(
        pts.map(p => P(...p)),
        rr.map(v => (Array.isArray(v) ? v.map(e => e * hs) : v * hs)),
        { b: hb, ...op },
      ),
    Bl = (x, y, z, a, b, d, op) => {
      const p = P(x, y, z);
      g.ball(...p, a * hs, b * hs, d * hs, { b: hb, ...op });
    };
  Bl(0, 0.35, 0.15, q.owl ? 1.12 : 0.82, 0.86, q.owl ? 0.95 : 1, {
    kind: q.bare ? K.skin : F,
    color: q.bare ? nkc : o.head || c,
    seg: 18,
    rows: 12,
    glow: o.mk ? -o.mk * 0.6 : 0,
  });
  if (q.owl)
    for (const s of [-1, 1]) {
      Bl(s * 0.42, 0.38, 0.72, 0.52, 0.56, 0.24, {
        kind: F,
        color: (x, y) => mix(c3, c2, smooth(0.38, 0.52, _hx(x / hs - s * 0.42, (y - hp[1]) / hs - 0.38))),
        seg: 16,
      });
      Bl(s * 0.42, 0.4, 0.88, 0.24, 0.24, 0.16, { color: '#ffb020', spec: 1, glow: 0.3, seg: 12 });
      Bl(s * 0.42, 0.4, 1.0, 0.13, 0.14, 0.08, { color: '#050404', spec: 1, seg: 10 });
      T(
        [
          [s * 0.5, 1.0, 0.3],
          [s * 0.66, 1.5, 0.18],
        ],
        [
          [0.2, 0.1],
          [0.01, 0.01],
        ],
        { kind: F, color: c2, seg: 6 },
      );
    }
  else
    for (const s of [-1, 1]) {
      Bl(s * 0.66, 0.45, 0.5, 0.19, 0.19, 0.19, { color: o.eye || '#3a2010', spec: 1, glow: 0.1, seg: 10 });
      Bl(s * 0.78, 0.46, 0.56, 0.1, 0.11, 0.1, { color: '#040303', spec: 1, seg: 8 });
      if (kind === 'eagle' || kind === 'vulture')
        T(
          [
            [s * 0.35, 0.72, 0.85],
            [s * 0.72, 0.72, 0.5],
            [s * 0.75, 0.62, 0.1],
          ],
          [0.06, 0.11, 0.04],
          { kind: q.bare ? K.skin : F, color: shade(o.head || nkc, 0.75), seg: 6, sub: 2 },
        );
    }
  {
    const [l, br, hk] = q.bk.map((v, i) => (i < 2 ? v / hs : v)),
      by = q.owl ? 0.18 : 0.28,
      bz = q.owl ? 0.85 : 0.85;
    const col = { kind: K.stone, spec: 0.5, color: o.beak || '#c8963a', seg: 12, sub: 4 };
    T(
      [
        [0, by, bz - 0.1],
        [0, by + br * 0.1, bz + l * 0.45],
        [0, by - br * 0.2 - hk * br * 0.3, bz + l * 0.85],
        [0, by - br * (0.4 + hk * 1.5), bz + l * (1 - hk * 0.06)],
      ],
      [[br * 1.05, br], [br * 0.85, br * 0.8], [br * 0.55, br * 0.5], 0.02],
      col,
    );
    T(
      [
        [0, by - br * 0.85, bz - 0.1],
        [0, by - br * 0.8, bz + l * 0.4],
        [0, by - br * 0.75, bz + l * 0.78],
      ],
      [[br * 0.85, br * 0.4], [br * 0.6, br * 0.3], 0.02],
      { ...col, color: shade(o.beak || '#c8963a', 0.75) },
    );
  }
  if (q.crest)
    for (let i = 0; i < 4; i++)
      T(
        [
          [(i - 1.5) * 0.2, 0.9, -0.1],
          [(i - 1.5) * 0.25, 1.05, -1.2],
          [(i - 1.5) * 0.3, 0.6, -2.4 - i * 0.2],
        ],
        [0.12, 0.1, 0.01],
        { kind: F, color: '#1a1c24', seg: 6, sub: 2 },
      );
  if (q.ruff)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU,
        p = [Math.cos(a) * 0.07, nb[1] + 0.02 + Math.sin(a) * 0.06, nb[2] + 0.03];
      g.tube(
        [
          p,
          [p[0] * 1.9, p[1] + Math.sin(a) * 0.05, p[2] - 0.03],
          [p[0] * 2.3, p[1] + Math.sin(a) * 0.06 - 0.05, p[2] - 0.11],
        ],
        [0.024, 0.026, 0.002],
        { kind: F, color: mix(c3, c, r() * 0.4), seg: 6, sub: 2, b: [[1, 1]] },
      );
    }
  if (q.plume)
    for (let i = 0; i < 90; i++) {
      const a = r.range(-0.5, Math.PI + 0.5),
        z = r.range(-1.1, 0.35);
      const p = [Math.cos(a) * q.w * 0.85 * (1 - Math.max(0, -z - 0.5) * 0.6), Y + Math.sin(a) * q.w * 0.85, z * B],
        w = z < -0.75 || Math.abs(Math.cos(a)) > 0.93;
      g.tube([p, [p[0] * 1.25, p[1] + 0.06, p[2] - 0.12], [p[0] * 1.3, p[1] - 0.1, p[2] - 0.3]], [0.05, 0.066, 0.004], {
        kind: F,
        color: w ? '#f0eae0' : shade(c, 0.7 + r() * 0.6),
        seg: 6,
        sub: 2,
        b: [[0, 1]],
      });
    }
  const legs = [];
  for (const s of [-1, 1]) {
    const x = s * q.w * 0.48,
      A = [x, Y - q.w * 0.25, -0.02],
      K1 = [x, q.leg * 0.82 + 0.02, q.leg * 0.16],
      H = [x, q.leg * 0.42, -q.leg * 0.12],
      E = [x, 0.025, 0.0],
      a = bone(A, 0),
      b = bone(K1, a),
      d = bone(H, b);
    legs.push([a, b, d, s]);
    g.tube(
      [
        A,
        [x, lerp(A[1], K1[1], 0.5), lerp(A[2], K1[2], 0.5)],
        K1,
        [x, lerp(K1[1], H[1], 0.5), lerp(K1[2], H[2], 0.5)],
        H,
      ],
      [[q.lr * 3.2, q.lr * 4], [q.lr * 2.7, q.lr * 3.2], [q.lr * 1.7, q.lr * 1.9], q.lr * 1.15, q.lr * 1.1],
      {
        kind: q.bare && kind === 'ostrich' ? K.skin : F,
        color: kind === 'ostrich' ? o.skin || '#d89a86' : bc(0, Y - q.w * 0.5, 0),
        seg: 12,
        sub: 3,
        bones: [
          [[a, 1]],
          [[a, 1]],
          [
            [a, 0.5],
            [b, 0.5],
          ],
          [[b, 1]],
          [
            [b, 0.5],
            [d, 0.5],
          ],
        ],
      },
    );
    g.tube([H, [x, q.leg * 0.2, -q.leg * 0.06], E], [q.lr, q.lr * 0.85, q.lr * 0.95], {
      kind: K.scale,
      color: o.legs || '#b8904a',
      seg: 9,
      sub: 2,
      b: [[d, 1]],
    });
    const tl = q.lr * (kind === 'heron' ? 8 : 4.6);
    for (const t of [-0.5, 0, 0.5, Math.PI]) {
      const l = t === Math.PI ? tl * 0.6 : tl;
      g.tube(
        [E, [x + Math.sin(t) * l * 0.6, 0.02, Math.cos(t) * l * 0.6], [x + Math.sin(t) * l, 0.004, Math.cos(t) * l]],
        [q.lr * 0.8, q.lr * 0.6, 0.002],
        { kind: K.scale, color: o.legs || '#b8904a', seg: 7, sub: 2, b: [[d, 1]] },
      );
    }
  }
  // wings and tail feathers
  const wg = [],
    fe = (p, d, l, w, bn, col) => {
      const e = p.map((v, i) => v + d[i] * l);
      g.tube(
        [p, p.map((v, i) => lerp(v, e[i], 0.4)), p.map((v, i) => lerp(v, e[i], 0.85) + (i === 1 ? -l * 0.02 : 0)), e],
        [
          [w * 0.5, 0.004],
          [w, 0.006],
          [w * 0.85, 0.005],
          [0.004, 0.002],
        ],
        {
          kind: F,
          color: (x, y, z) => mix(col, c2, 0.8 * smooth(0.45, 1, _hx(_hx(x - p[0], y - p[1]), z - p[2]) / l)),
          seg: 6,
          sub: 2,
          up: [0, 1, 0],
          b: [[bn, 1]],
        },
      );
    };
  const span = B * q.wing * 1.15;
  for (const s of [-1, 1]) {
    const A = [s * q.w * 0.72, Y + q.w * 0.45, B * 0.38],
      W2 = [s * (q.w * 0.7 + span * 0.45), Y + q.w * 0.55, B * 0.5],
      tip = [s * (q.w * 0.7 + span), Y + q.w * 0.5, B * 0.3],
      a = bone(A, 0),
      b = bone(W2, a);
    wg.push([a, b, s]);
    g.tube(
      [[A[0] * 0.6, A[1], A[2]], A, W2, tip],
      [[0.05 * B * 2.4, 0.1 * B * 1.6], [0.05 * B * 2, 0.09 * B * 1.5], 0.06 * B, 0.012],
      {
        kind: F,
        color: c,
        seg: 10,
        sub: 3,
        bones: [
          [[0, 1]],
          [[a, 1]],
          [
            [a, 0.5],
            [b, 0.5],
          ],
          [[b, 1]],
        ],
      },
    );
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        p = A.map((v, k) => lerp(v, W2[k], t));
      fe(p, [s * 0.12 * t, -0.04, -1], B * 0.95 * Math.min(1, q.wing), B * 0.13, a, mix(c, c2, 0.35));
      fe([p[0], p[1] + 0.012, p[2]], [s * 0.1 * t, -0.02, -1], B * 0.45, B * 0.12, a, c);
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        p = W2.map((v, k) => lerp(v, tip[k], t)),
        an = lerp(0.1, 1.25, t);
      fe(p, [s * Math.sin(an), -0.03, -Math.cos(an)], B * lerp(0.95, 1.05, t), B * 0.12, b, mix(c, c2, 0.6));
      fe([p[0], p[1] + 0.012, p[2]], [s * Math.sin(an), 0, -Math.cos(an)], B * 0.4, B * 0.1, b, c);
    }
  }
  const tb = bone([0, Y + q.w * 0.1, -B * 0.85], 0);
  if (!q.plume)
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.12;
      fe(
        [0, Y + q.w * 0.12 + 0.004 * i, -B * 0.75],
        [Math.sin(a), -0.12, -Math.cos(a)],
        B * 1.05,
        B * 0.13,
        tb,
        i % 2 ? c : mix(c, c2, 0.3),
      );
    }
  const up = q.owl ? -0.75 : 0;
  const pose = (R, s, st, bones) => {
    const m = Math.min(1, s.mv * 1.3),
      p = st.phase,
      t = st.t,
      fly = s.fly ? 1 : 0,
      atk = s.atk ? Math.sin(s.atk * Math.PI) : 0,
      G = s.eat && !m && !fly ? smooth(0, 0.3, Math.sin(t * 0.3 + st.seed)) : 0;
    st.gz = damp(st.gz || 0, G, 3, 0.016);
    st.fl = damp(st.fl ?? fly, fly, 4, 0.016);
    const f = st.fl,
      flap = Math.sin(t * (q.wing > 1.7 ? 5 : 8)) * (Math.sin(t * 0.5 + st.seed) > -0.2 ? 1 : 0.15);
    R(
      0,
      lerp(Math.sin(p * 2) * 0.03 * m + up, 0.12, f),
      0,
      Math.sin(p) * 0.05 * m * (1 - f),
      0,
      Math.abs(Math.sin(p)) * 0.06 * m * q.leg * (1 - f) + flap * -0.06 * f,
      0,
    );
    const nod = Math.sin(p * 2) * 0.12 * m;
    R(1, -up * 0.6 * (1 - f) + nod * 0.5 + st.gz * (kind === 'ostrich' ? 1.5 : 0.8) + atk * 0.8 + f * 0.4, 0);
    R(
      2,
      -up * 0.4 * (1 - f) - nod * 0.5 + st.gz * 0.6 + atk * 0.4 + f * 0.1,
      Math.sin(t * 0.5 + st.seed) * 0.2 * (1 - m),
    );
    R(3, -st.gz * 0.2 - f * 0.4, Math.sin(t * 0.7 + st.seed) * (q.owl ? 0.9 : 0.4) * (1 - m));
    legs.forEach(([a, b, d], i) => {
      const ph = p + i * Math.PI,
        sn = Math.sin(ph),
        li = Math.max(0, Math.cos(ph)) * m;
      R(a, lerp(-sn * 0.6 * m - up, 0.9, f));
      R(b, lerp(li * 0.9, 0.3, f));
      R(d, lerp(-li * 0.9, 0.4, f));
    });
    for (const [a, b, s2] of wg) {
      const f2 = clamp(f + (s.combat && !fly ? 0.35 + 0.25 * Math.sin(t * 9) : 0));
      bones[a].scale.x = lerp(0.2, 1, f2);
      R(a, 0, s2 * 0.1 * (1 - f2), s2 * (flap * 0.55 * f - 1.05 * (1 - f2)));
      R(b, 0, 0, s2 * (flap * 0.35 * f - 0.2 * (1 - f2)));
    }
    R(tb, lerp(0.12, 0, f));
    st.lunge = atk * B * 0.6;
  };
  return {
    g,
    J,
    par,
    face: [hp, hs * 2.4],
    pose,
    h: hp[1] + hs * 1.6,
    r: Math.max(q.w * 1.6, B * 0.8),
    stepLen: q.leg * 0.8,
    seat: Y + q.w * 0.8,
  };
}
function bat(o) {
  const g = new Geo();
  g.skin = true;
  const Y = 0.5,
    c = rgb(o.c),
    J = [
      [0, Y, 0],
      [0, Y + 0.06, 0.16],
    ],
    par = [-1, 0],
    wg = [];
  g.loft(
    [
      [-0.2, 0.03, 0.03],
      [-0.08, 0.09, 0.09],
      [0.06, 0.1, 0.11],
      [0.16, 0.06, 0.07],
    ].map(v => ({ p: [0, Y, v[0]], rx: v[1], rz: v[2], u: [1, 0, 0], v: [0, 1, 0] })),
    { kind: K.fur, color: c, seg: 14, sub: 3 },
  );
  g.ball(0, Y + 0.07, 0.2, 0.075, 0.07, 0.085, { kind: K.fur, color: mix(c, '#c08a60', 0.25), b: [[1, 1]], seg: 14 });
  g.ball(0, Y + 0.05, 0.28, 0.036, 0.032, 0.035, { kind: K.skin, color: '#3a2826', b: [[1, 1]], seg: 9 });
  for (const s of [-1, 1]) {
    g.tube(
      [
        [s * 0.045, Y + 0.11, 0.18],
        [s * 0.075, Y + 0.2, 0.17],
        [s * 0.085, Y + 0.27, 0.15],
      ],
      [
        [0.034, 0.012],
        [0.036, 0.01],
        [0.003, 0.002],
      ],
      { kind: K.skin, color: '#4a3432', b: [[1, 1]], seg: 9, sub: 3 },
    );
    g.ball(s * 0.042, Y + 0.09, 0.265, 0.011, 0.011, 0.011, { color: '#0a0606', spec: 1, b: [[1, 1]], seg: 7 });
    const A = [s * 0.08, Y + 0.05, 0.06],
      W = [s * 0.42, Y + 0.1, 0.14],
      a = J.push(A) - 1;
    par.push(0);
    const b = J.push(W) - 1;
    par.push(a);
    wg.push([a, b, s]);
    const tips = [
      [s * 0.98, Y + 0.05, 0.0],
      [s * 0.86, Y + 0.02, -0.24],
      [s * 0.62, Y, -0.34],
      [s * 0.36, Y - 0.01, -0.32],
      [s * 0.07, Y - 0.02, -0.18],
    ];
    g.tube([A, W], [0.018, 0.013], { kind: K.skin, color: '#5a3e36', b: [[a, 1]], seg: 7 });
    tips.forEach(
      (p, i) => i < 4 && g.tube([W, p], [0.009, 0.003], { kind: K.skin, color: '#5a3e36', b: [[b, 1]], seg: 5 }),
    );
    const ring = [...tips];
    for (let i = 0; i < 4; i++) {
      const p = ring[i],
        n = ring[i + 1],
        m = [((p[0] + n[0]) / 2) * 0.94, (p[1] + n[1]) / 2, (p[2] + n[2]) / 2 + 0.045];
      g.poly(
        [W, p, m, n, A],
        i === 3
          ? [
              [0, 1, 2],
              [0, 2, 3],
              [0, 3, 4],
            ]
          : [
              [0, 1, 2],
              [0, 2, 3],
            ],
        { kind: K.skin, color: shade('#4a2f2c', 0.9 + i * 0.06), double: 1, b: [[i === 3 ? a : b, 1]] },
      );
    }
  }
  const pose = (R, s, st) => {
    const t = st.t,
      f = Math.sin(t * 11),
      atk = s.atk ? Math.sin(s.atk * Math.PI) : 0;
    R(0, s.dead ? 0 : -0.15, 0, 0, 0, Math.sin(t * 11 + 1.6) * 0.05 + Math.sin(t * 1.7) * 0.1, 0);
    R(1, 0.15 - atk * 0.4, Math.sin(t * 0.8) * 0.3);
    for (const [a, b, S] of wg) {
      R(a, 0, 0, S * f * 0.75);
      R(b, 0, 0, S * Math.sin(t * 11 - 0.9) * 0.6);
    }
    st.lunge = atk * 0.5;
  };
  return { g, J, par, pose, h: 0.8, r: 0.35, stepLen: 1, fly: 1 };
}
function scorpion(o) {
  const g = new Geo();
  g.skin = true;
  const c = rgb(o.c),
    c2 = rgb(o.c2),
    J = [[0, 0.28, 0]],
    par = [-1],
    bone = (p, a) => {
      J.push(p);
      par.push(a);
      return J.length - 1;
    },
    SH = { kind: K.leather, spec: 0.7, seg: 18, sub: 3 };
  for (let i = 0; i < 7; i++) {
    const z = 0.42 - i * 0.15,
      w = [0.2, 0.25, 0.28, 0.28, 0.25, 0.2, 0.13][i];
    g.ball(0, 0.3, z, w, 0.13 - i * 0.004, 0.115, { ...SH, color: mix(c, c2, (i % 2) * 0.35), seg: 18 });
  }
  for (const s of [-1, 1]) g.ball(s * 0.05, 0.41, 0.44, 0.02, 0.02, 0.02, { color: '#050404', spec: 1, seg: 8 });
  let pr = 0;
  const tail = [],
    tp = [
      [0, 0.32, -0.6],
      [0, 0.42, -0.82],
      [0, 0.64, -0.98],
      [0, 0.9, -1.0],
      [0, 1.12, -0.86],
      [0, 1.2, -0.62],
    ];
  tp.forEach((p, i) => {
    pr = bone(p, pr);
    tail.push(pr);
    const n = tp[i + 1] || [0, 1.12, -0.42];
    g.tube(
      [-0.12, 0.12, 0.5, 0.88, 1.1].map(t => p.map((v, k) => lerp(v, n[k], t))),
      [0.05, 0.078, 0.092 - i * 0.003, 0.08, 0.05],
      { ...SH, color: mix(c, c2, (i % 2) * 0.35), b: [[pr, 1]], seg: 14 },
    );
  });
  g.tube(
    [
      [0, 1.14, -0.42],
      [0, 1.08, -0.27],
      [0, 0.93, -0.2],
    ],
    [0.05, 0.032, 0.002],
    { kind: K.stone, spec: 0.8, color: '#1a0f0a', b: [[pr, 1]], seg: 9, sub: 3 },
  );
  const legs = [],
    claws = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 0.32 - i * 0.19,
        a = bone([s * 0.2, 0.3, z], 0),
        zz = z + (1.2 - i) * 0.16;
      legs.push([a, s, i]);
      g.tube(
        [
          [s * 0.18, 0.3, z],
          [s * 0.46, 0.48, lerp(z, zz, 0.5)],
          [s * 0.72, 0.24, zz],
          [s * 0.86, 0.0, zz + 0.02],
        ],
        [0.045, 0.04, 0.03, 0.004],
        { ...SH, color: mix(c, c2, 0.3), b: [[a, 1]], seg: 9 },
      );
    }
    const a = bone([s * 0.17, 0.3, 0.46], 0),
      b = bone([s * 0.5, 0.34, 0.78], a);
    claws.push([a, b, s]);
    g.tube(
      [
        [s * 0.15, 0.3, 0.46],
        [s * 0.42, 0.36, 0.56],
        [s * 0.5, 0.34, 0.8],
      ],
      [0.055, 0.06, 0.055],
      { ...SH, color: c, b: [[a, 1]], seg: 11 },
    );
    g.ball(s * 0.49, 0.34, 0.95, 0.13, 0.1, 0.19, { ...SH, color: c, b: [[b, 1]] });
    for (const e of [-1, 1])
      g.tube(
        [
          [s * 0.49 + e * 0.07, 0.34, 1.06],
          [s * 0.49 + e * 0.1, 0.34, 1.22],
          [s * 0.49 + e * 0.02, 0.34, 1.36],
        ],
        [0.055, 0.042, 0.004],
        { ...SH, color: shade(c2, 0.8), b: [[b, 1]], seg: 9 },
      );
  }
  const pose = (R, s, st) => {
    const m = Math.min(1, s.mv * 1.5),
      t = st.t,
      atk = s.atk ? Math.sin(s.atk * Math.PI) : 0;
    R(0, 0, 0, 0, 0, Math.sin(t * 2) * 0.01, 0);
    legs.forEach(([a, S, i]) => {
      const ph = st.phase * 2 + i * Math.PI + (S > 0 ? Math.PI : 0);
      R(a, 0, Math.sin(ph) * 0.3 * m * S, S * Math.max(0, Math.cos(ph)) * 0.3 * m);
    });
    tail.forEach((b, i) =>
      R(
        b,
        (i < 2 ? -0.12 : 0.1) * Math.sin(t * 1.2) * 0.5 + atk * (i > 1 ? 0.28 : 0.1),
        Math.sin(t * 0.8 - i * 0.4) * 0.06,
      ),
    );
    for (const [a, b, S] of claws) {
      R(a, 0, S * (-0.15 + Math.sin(t * 1.1 + S) * 0.08) - S * atk * 0.3);
      R(b, 0, S * 0.1);
    }
    st.lunge = atk * 0.4;
  };
  return { g, J, par, pose, h: 1.25, r: 0.7, stepLen: 0.5 };
}
function turtle(o) {
  const g = new Geo();
  g.skin = true;
  const c = rgb(o.c),
    c2 = rgb(o.c2),
    J = [
      [0, 0.32, 0],
      [0, 0.3, 0.52],
      [0, 0.34, 0.78],
      [0, 0.3, 0.84],
    ],
    par = [-1, 0, 1, 2],
    legs = [];
  const sh = (x, y, z) => {
    const a = (Math.atan2(x, z) * 13) / TAU,
      rr = _hx(x, z * 0.8),
      e = Math.min(Math.abs(a - Math.round(a)) * (rr + 0.1) * 3, Math.abs(((rr * 5) % 1) - 0.5));
    return mix(shade(c2, 0.55), mix(c, c2, noise(x * 9 + 9, z * 9 + 9)), smooth(0.02, 0.1, e));
  };
  g.loft(
    [
      [0.24, 0.5, 0.62],
      [0.3, 0.56, 0.68],
      [0.42, 0.52, 0.62],
      [0.58, 0.38, 0.46],
      [0.68, 0.2, 0.25],
      [0.71, 0.03, 0.04],
    ].map(v => ({ p: [0, v[0], -0.02], rx: v[1], rz: v[2], f: a => 1 + 0.03 * Math.cos(a * 13) })),
    { kind: K.scale, spec: 0.4, color: sh, seg: 39, sub: 4 },
  );
  for (let k = -1; k <= 1; k++)
    for (let i = 0; i < 6; i++) {
      const z = 0.42 - i * 0.17,
        y = 0.69 - Math.abs(k) * 0.13 - Math.abs(i - 2.4) * 0.04;
      g.tube(
        [
          [k * 0.24, y - 0.05, z + 0.06],
          [k * 0.25, y + 0.05, z - 0.02],
          [k * 0.24, y - 0.05, z - 0.09],
        ],
        [0.05, 0.032, 0.02],
        { kind: K.scale, color: shade(c2, 0.75), seg: 7, sub: 2 },
      );
    }
  g.ball(0, 0.25, -0.02, 0.46, 0.08, 0.58, { kind: K.leather, color: '#b8a870', seg: 18 });
  const sk = { kind: K.scale, color: (x, y) => mix('#a89a68', shade(c, 0.85), smooth(0.2, 0.34, y)), seg: 16, sub: 3 };
  g.tube(
    [
      [0, 0.3, 0.42],
      [0, 0.31, 0.6],
      [0, 0.35, 0.74],
    ],
    [0.15, 0.125, 0.12],
    { ...sk, bones: [[[0, 1]], [[1, 1]], [[2, 1]]] },
  );
  g.loft(
    [
      [0.7, 0.1, 0.1, 0.36],
      [0.8, 0.155, 0.13, 0.37],
      [0.92, 0.13, 0.11, 0.36],
      [1.02, 0.08, 0.075, 0.345],
      [1.07, 0.03, 0.05, 0.32],
    ].map(v => ({ p: [0, v[3], v[0]], rx: v[1], rz: v[2], u: [1, 0, 0], v: [0, 1, 0] })),
    { ...sk, b: [[2, 1]] },
  );
  g.loft(
    [
      [0.76, 0.12, 0.035, 0.25],
      [0.92, 0.1, 0.03, 0.25],
      [1.03, 0.05, 0.02, 0.26],
    ].map(v => ({ p: [0, v[3], v[0]], rx: v[1], rz: v[2], u: [1, 0, 0], v: [0, 1, 0] })),
    { ...sk, b: [[3, 1]] },
  );
  for (const s of [-1, 1]) {
    g.ball(s * 0.105, 0.43, 0.92, 0.024, 0.024, 0.026, { color: '#c8a030', spec: 1, b: [[2, 1]], seg: 9 });
    g.ball(s * 0.122, 0.432, 0.935, 0.012, 0.014, 0.014, { color: '#040303', spec: 1, b: [[2, 1]], seg: 7 });
    for (const z of [0.34, -0.4]) {
      const a = J.push([s * 0.36, 0.28, z]) - 1;
      par.push(0);
      legs.push([a, s, z]);
      g.tube(
        [
          [s * 0.32, 0.28, z],
          [s * 0.56, 0.22, z + 0.06],
          [s * 0.64, 0.05, z + 0.1],
        ],
        [0.12, 0.11, 0.1],
        { ...sk, b: [[a, 1]] },
      );
      for (let i = -2; i <= 2; i++)
        g.tube(
          [
            [s * 0.65 + i * 0.035, 0.05, z + 0.16],
            [s * 0.66 + i * 0.05, 0.02, z + 0.28],
          ],
          [0.024, 0.003],
          { color: '#2a241a', b: [[a, 1]], seg: 6 },
        );
    }
  }
  const tb = J.push([0, 0.28, -0.6]) - 1;
  par.push(0);
  g.tube(
    [
      [0, 0.28, -0.55],
      [0, 0.2, -0.8],
      [0, 0.1, -1.05],
    ],
    [0.08, 0.05, 0.006],
    { ...sk, b: [[tb, 1]] },
  );
  const pose = (R, s, st) => {
    const m = Math.min(1, s.mv * 1.6),
      p = st.phase,
      atk = s.atk ? Math.sin(s.atk * Math.PI) : 0;
    R(0, 0, 0, Math.sin(p) * 0.05 * m, 0, 0, 0);
    R(1, -atk * 0.2 + Math.sin(st.t * 0.9) * 0.04, Math.sin(st.t * 0.4) * 0.2 * (1 - m), 0, 0, 0, atk * 0.22);
    R(2, -atk * 0.3 - (s.roar ? 0.3 : 0), Math.sin(st.t * 0.4) * 0.2);
    R(3, atk * 0.7 + (s.roar ? 0.6 : 0));
    legs.forEach(([a, S, z], i) => {
      const ph = p + (i % 3 ? Math.PI : 0);
      R(a, 0, S * -Math.sin(ph) * 0.45 * m, S * Math.max(0, Math.cos(ph)) * 0.25 * m);
    });
    R(tb, 0, Math.sin(st.t) * 0.2);
    st.lunge = atk * 0.2;
  };
  return { g, J, par, pose, h: 0.85, r: 0.75, stepLen: 0.35 };
}
function spider(o) {
  const g = new Geo();
  g.skin = true;
  const J = [
      [0, 0.62, 0],
      [0, 0.62, -0.28],
    ],
    par = [-1, 0],
    legs = [],
    c = o.c,
    c2 = o.c2;
  g.ball(0, 0.62, 0.14, 0.27, 0.2, 0.32, { kind: K.fur, color: c, b: [[0, 1]], seg: 12 });
  g.ball(0, 0.82, -0.62, 0.44, 0.4, 0.56, {
    kind: K.fur,
    color: (x, y, z) => {
      const s = Math.abs(x) < 0.1 + 0.06 * Math.sin(z * 16) && y > 0.9;
      return s ? c2 : shade(c, 0.7 + 0.5 * clamp(y - 0.4));
    },
    b: [[1, 1]],
    seg: 16,
    rows: 10,
    glow: 0,
  });
  for (let i = 0; i < 5; i++)
    g.ball(0, 1.19 - Math.abs(i - 1.6) * 0.035, -0.34 - i * 0.14, 0.07 - i * 0.006, 0.04, 0.055, {
      color: c2,
      glow: 0.75,
      b: [[1, 1]],
      seg: 7,
    });
  for (const [x, y, q] of [
    [0.07, 0.74, 0.04],
    [0.16, 0.71, 0.032],
    [0.05, 0.67, 0.024],
    [0.13, 0.64, 0.022],
  ])
    for (const s of [-1, 1])
      g.ball(s * x, y, 0.4 - Math.abs(x) * 0.4, q, q, q, { color: '#ff5a6a', glow: 1, b: [[0, 1]], seg: 7 });
  for (const s of [-1, 1])
    g.tube(
      [
        [s * 0.08, 0.56, 0.4],
        [s * 0.11, 0.46, 0.54],
        [s * 0.06, 0.3, 0.52],
      ],
      [0.055, 0.042, 0.004],
      { kind: K.plate, color: '#1c1822', b: [[0, 1]], seg: 7 },
    );
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const a = (i - 1.5) * 0.52,
        dx = Math.cos(a) * s,
        dz = -Math.sin(a),
        A = [dx * 0.22, 0.62, 0.1 + dz * 0.2],
        N = [dx * 0.75, 1.12, 0.1 + dz * 0.8],
        F = [dx * 1.35, 0.02, 0.1 + dz * 1.4],
        b0 = J.push(A) - 1;
      par.push(0);
      const b1 = J.push(N) - 1;
      par.push(b0);
      g.tube([A, [lerp(A[0], N[0], 0.5), 0.95, lerp(A[2], N[2], 0.5)], N], [0.055, 0.062, 0.05], {
        kind: K.fur,
        color: c,
        seg: 6,
        b: [[b0, 1]],
      });
      g.tube([N, [lerp(N[0], F[0], 0.4), 0.72, lerp(N[2], F[2], 0.4)], F], [0.05, 0.038, 0.006], {
        kind: K.fur,
        color: shade(c2, 0.55),
        seg: 6,
        b: [[b1, 1]],
      });
      legs.push([b0, b1, i, s, dx, dz]);
    }
  const pose = (R, s, st) => {
    const p = st.phase * 1.5,
      m = Math.min(1, s.mv),
      lu = s.atk ? Math.sin(clamp(s.atk) * Math.PI) : 0;
    R(0, -lu * 0.4, 0, 0, 0, Math.sin(st.t * 2) * 0.02 + lu * 0.15, 0);
    R(1, Math.sin(st.t * 1.6) * 0.05 + lu * 0.2);
    for (const [a, b, i, sd] of legs) {
      const w = p + ((i + (sd > 0 ? 1 : 0)) % 2) * Math.PI,
        up = Math.max(0, Math.cos(w)) * m,
        f = i === 0 ? lu : 0;
      R(a, 0, -Math.sin(w) * 0.32 * m * sd, sd * (up * 0.35 + f * 0.9));
      R(b, 0, 0, -sd * (up * 0.2 - f * 0.3));
    }
    st.lunge = lu * 0.4;
  };
  return { g, J, par, pose, h: 1.35, r: 0.8, stride: 1.9 };
}
function serpent(o) {
  const g = new Geo();
  g.skin = true;
  const c = rgb(o.c),
    c2 = rgb(o.c2),
    n = 16,
    J = [],
    par = [],
    P = [],
    Rr = [],
    B2 = [];
  const path = i => {
    const t = i / (n - 1);
    if (i === 0) return [0, 0.82, 0.62];
    if (i === 1) return [0, 0.74, 0.42];
    if (i === 2) return [0, 0.44, 0.38];
    if (i === 3) return [0, 0.17, 0.24];
    const a = (i - 3) * 0.82;
    return [Math.sin(a) * 0.34 * smooth(3, 6, i) * (1 - t * 0.3), 0.1 * (1 - t * 0.5), 0.2 - (i - 3) * 0.2];
  };
  const hood = o.hood ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const p = path(i),
      t = i / (n - 1);
    J.push(p);
    par.push(i - 1);
    P.push(p);
    const r0 = i === 0 ? 0.062 : i < 3 ? 0.075 : 0.105 * (1 - Math.max(0, t - 0.45) ** 1.3 * 2.15);
    Rr.push(
      i === 1 && hood
        ? [0.2, 0.05]
        : i === 2 && hood
          ? [0.14, 0.07]
          : [Math.max(0.006, r0), Math.max(0.005, r0 * 0.92)],
    );
    B2.push([[i, 1]]);
  }
  g.tube(P, Rr, {
    kind: K.scale,
    spec: 0.5,
    seg: 18,
    sub: 4,
    up: [1, 0, 0],
    bones: B2,
    color: (x, y, z) => {
      const k = Math.sin(z * 15 + Math.sin(x * 9) * 2) > 0.25 ? 1 : 0,
        belly =
          z > 0.3 && y > 0.2 ? smooth(0.4 + (y - 0.44) * 0.35, 0.46 + (y - 0.44) * 0.35, z) : smooth(0.05, 0.02, y);
      return mix(mix(c, c2, k * 0.75), '#d8c89a', belly * 0.9);
    },
  });
  const H = [0, 0.84, 0.66],
    hb = [[0, 1]],
    hd = (rows, op) =>
      g.loft(
        rows.map(v => ({ p: [0, H[1] + v[3], H[2] + v[0]], rx: v[1], rz: v[2], u: [1, 0, 0], v: [0, 1, 0] })),
        { kind: K.scale, spec: 0.5, seg: 16, sub: 4, b: hb, ...op },
      );
  hd(
    [
      [-0.08, 0.055, 0.05, 0],
      [0, 0.098, 0.056, 0.008],
      [0.08, 0.1, 0.052, 0.008],
      [0.16, 0.07, 0.04, 0],
      [0.215, 0.044, 0.026, -0.006],
      [0.235, 0.015, 0.01, -0.008],
    ],
    { color: mix(c, c2, 0.25) },
  );
  J.push([0, 0.81, 0.66]);
  par.push(0);
  const jb = J.length - 1;
  hd(
    [
      [0, 0.08, 0.016, -0.045],
      [0.1, 0.076, 0.016, -0.045],
      [0.2, 0.034, 0.01, -0.038],
    ],
    { color: '#c8b88a', b: [[jb, 1]] },
  );
  hd(
    [
      [0.0, 0.07, 0.01, -0.032],
      [0.1, 0.068, 0.01, -0.032],
      [0.19, 0.03, 0.006, -0.028],
    ],
    { kind: K.skin, color: '#c86a6a' },
  );
  for (const s of [-1, 1]) {
    g.ball(s * 0.076, H[1] + 0.032, H[2] + 0.1, 0.016, 0.017, 0.02, {
      color: '#d8a828',
      spec: 1,
      glow: 0.2,
      b: hb,
      seg: 10,
    });
    g.ball(s * 0.086, H[1] + 0.033, H[2] + 0.104, 0.007, 0.014, 0.008, { color: '#050404', spec: 1, b: hb, seg: 7 });
    g.tube(
      [
        [s * 0.03, H[1] - 0.02, H[2] + 0.18],
        [s * 0.03, H[1] - 0.075, H[2] + 0.17],
      ],
      [0.007, 0.0008],
      { color: '#f4eede', b: hb, seg: 6 },
    );
    g.tube(
      [
        [0, H[1] - 0.032, H[2] + 0.18],
        [0, H[1] - 0.036, H[2] + 0.3],
        [s * 0.02, H[1] - 0.04, H[2] + 0.36],
      ],
      [0.006, 0.005, 0.001],
      { color: '#8a1c24', b: hb, seg: 5 },
    );
  }
  const pose = (R, s, st) => {
    const t = st.t,
      m = Math.min(1, s.mv * 2),
      p = st.phase,
      atk = s.atk ? Math.sin(s.atk * Math.PI) : 0;
    R(0, 0.05 * Math.sin(t * 1.2) - atk * 0.4, Math.sin(t * 0.5) * 0.15);
    R(1, 0.08 * Math.sin(t * 1.1) + atk * 0.7, Math.sin(t * 0.6) * 0.1);
    R(2, atk * 0.5, 0);
    for (let i = 3; i < n; i++) R(i, 0, Math.sin(p * 1.6 + i * 0.9) * 0.24 * m + Math.sin(t * 0.8 + i) * 0.03);
    R(jb, atk * 0.9 + (s.roar ? 0.8 : 0));
    st.lunge = atk * 0.6;
  };
  return { g, J, par, pose, h: 1.05, r: 0.5, stepLen: 0.5 };
}
function shelled(o, k) {
  const g = new Geo();
  g.skin = true;
  const J = [[0, 0.4, 0]],
    par = [-1],
    legs = [],
    c = o.c,
    c2 = o.c2,
    r = RNG(21),
    claws = [];
  const crab = k === 'crab';
  const gl = o.glow ? 0.9 : 0;
  g.loft(
    [
      [0.26, 0.3],
      [0.3, 0.62],
      [0.44, 0.68],
      [0.6, 0.5],
      [0.7, 0.22],
      [0.72, 0.02],
    ].map(([y, w]) => ({
      p: [0, y, 0],
      rx: w * (crab ? 1 : 0.62),
      rz: w * (crab ? 0.72 : 1),
      f: a => 1 + 0.04 * Math.sin(a * 9),
    })),
    {
      seg: 16,
      kind: crab ? K.stone : K.plate,
      spec: crab ? 0.3 : 0.8,
      color: (x, y, z) =>
        !crab && Math.abs(x) < 0.025 && y > 0.4 ? shade(c, 0.4) : mix(shade(c, 0.7), c, clamp((y - 0.3) * 3)),
      b: [[0, 1]],
    },
  );
  if (crab)
    for (let i = 0; i < 9; i++) {
      const a = r() * TAU,
        d = r() * 0.42;
      g.ball(Math.cos(a) * d, 0.66 - d * d * 0.7, Math.sin(a) * d * 0.7, 0.06, 0.06, 0.06, {
        kind: K.stone,
        color: c2,
        glow: gl,
        b: [[0, 1]],
        seg: 7,
      });
    }
  else {
    g.ball(0, 0.42, 0.72, 0.22, 0.17, 0.2, { kind: K.plate, color: shade(c, 0.7), b: [[0, 1]], seg: 9 });
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1])
        g.ball(s * 0.24, 0.64 - i * 0.03, 0.25 - i * 0.32, 0.08, 0.03, 0.09, {
          kind: K.plate,
          color: c2,
          b: [[0, 1]],
          seg: 7,
        });
    g.tube(
      [
        [0, 0.5, 0.85],
        [0, 0.72, 1.05],
        [0, 0.95, 1.08],
      ],
      [0.075, 0.05, 0.004],
      { kind: K.plate, color: c2, b: [[0, 1]], seg: 7 },
    );
  }
  for (const s of [-1, 1]) {
    const ex = crab ? 0.14 : 0.13,
      ez = crab ? 0.5 : 0.84;
    if (crab)
      g.tube(
        [
          [s * ex, 0.55, 0.42],
          [s * ex, 0.74, 0.5],
        ],
        0.022,
        { kind: K.stone, color: c, b: [[0, 1]] },
      );
    g.ball(s * ex, crab ? 0.76 : 0.48, ez, 0.045, 0.045, 0.045, { color: '#141014', spec: 1, b: [[0, 1]], seg: 8 });
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.55 + (crab ? -0.25 : 0),
        dx = Math.cos(a) * s,
        dz = Math.sin(a),
        w = crab ? 0.55 : 0.36,
        A = [dx * w, 0.38, dz * 0.5],
        N = [dx * (w + 0.3), 0.58, dz * 0.72],
        F = [dx * (w + 0.55), 0.01, dz * 0.95],
        b = J.push(A) - 1;
      par.push(0);
      g.tube([A, N, F], [0.055, 0.05, 0.008], { kind: K.plate, spec: 0.4, color: shade(c, 0.8), b: [[b, 1]], seg: 6 });
      legs.push([b, i, s]);
    }
    if (crab) {
      const b = J.push([s * 0.5, 0.4, 0.32]) - 1;
      par.push(0);
      claws.push([b, s]);
      g.tube(
        [
          [s * 0.5, 0.4, 0.32],
          [s * 0.8, 0.46, 0.5],
          [s * 0.72, 0.46, 0.74],
        ],
        [0.07, 0.075, 0.08],
        { kind: K.stone, spec: 0.3, color: c, b: [[b, 1]], seg: 7 },
      );
      const S = s > 0 ? 1.25 : 0.9;
      g.ball(s * 0.66, 0.47, 0.88, 0.14 * S, 0.12 * S, 0.18 * S, {
        kind: K.stone,
        spec: 0.3,
        color: mix(c, c2, 0.35),
        b: [[b, 1]],
        seg: 9,
      });
      g.tube(
        [
          [s * 0.74, 0.5, 0.98],
          [s * 0.72, 0.52, 1.14],
          [s * 0.6, 0.5, 1.24],
        ],
        [0.07 * S, 0.05 * S, 0.004],
        { kind: K.stone, color: c2, b: [[b, 1]], seg: 6 },
      );
      g.tube(
        [
          [s * 0.56, 0.46, 0.98],
          [s * 0.5, 0.46, 1.12],
          [s * 0.56, 0.46, 1.22],
        ],
        [0.05 * S, 0.035 * S, 0.004],
        { kind: K.stone, color: c2, b: [[b, 1]], seg: 6 },
      );
    }
  }
  const pose = (R, s, st) => {
    const p = st.phase * 2,
      m = Math.min(1, s.mv),
      lu = s.atk ? Math.sin(clamp(s.atk) * Math.PI) : 0;
    R(0, -lu * 0.25, 0, 0, 0, Math.sin(st.t * 2) * 0.015, 0);
    for (const [b, i, sd] of legs) {
      const w = p + i * 2.1 + (sd > 0 ? 0 : 1.05);
      R(b, 0, Math.sin(w) * 0.35 * m, sd * Math.max(0, Math.cos(w)) * 0.3 * m);
    }
    for (const [b, sd] of claws) R(b, -Math.sin(st.t * 1.4 + sd) * 0.1 - lu * 0.7, -sd * lu * 0.5, 0);
    st.lunge = lu * 0.4;
  };
  return { g, J, par, pose, h: 1, r: 0.7, stride: 1.4 };
}
function frog(o) {
  const g = new Geo();
  g.skin = true;
  const J = [
      [0, 0.3, 0],
      [0, 0.42, 0.3],
      [-0.24, 0.3, -0.2],
      [0.24, 0.3, -0.2],
    ],
    par = [-1, 0, 0, 0],
    c = o.c,
    c2 = o.c2;
  g.ball(0, 0.32, -0.02, 0.3, 0.23, 0.36, {
    kind: K.skin,
    spec: 0.6,
    color: (x, y, z) => mix('#e8e8b0', noise(x * 9 + 9, z * 9 + 9) > 0.6 ? shade(c, 0.65) : c, smooth(0.2, 0.32, y)),
    b: [[0, 1]],
    seg: 13,
  });
  g.ball(0, 0.38, 0.28, 0.24, 0.15, 0.19, {
    kind: K.skin,
    spec: 0.6,
    color: (x, y) => mix('#e8e8b0', c, smooth(0.3, 0.38, y)),
    b: [[1, 1]],
    seg: 12,
  });
  g.ball(0, 0.25, 0.3, 0.13, 0.1, 0.1, { color: c2, glow: 0.8, b: [[1, 1]], seg: 9 });
  for (const s of [-1, 1]) {
    g.ball(s * 0.14, 0.53, 0.3, 0.075, 0.075, 0.07, { kind: K.skin, color: c, b: [[1, 1]], seg: 8 });
    g.ball(s * 0.16, 0.54, 0.345, 0.045, 0.05, 0.035, { color: '#ffd84a', b: [[1, 1]], seg: 8 });
    g.ball(s * 0.167, 0.54, 0.374, 0.03, 0.014, 0.012, { color: '#0e0c0a', b: [[1, 1]], seg: 6 });
    const b = s < 0 ? 2 : 3;
    g.tube(
      [
        [s * 0.22, 0.3, -0.18],
        [s * 0.44, 0.3, 0.02],
        [s * 0.42, 0.06, -0.24],
        [s * 0.46, 0.02, 0.02],
      ],
      [0.11, 0.08, 0.05, 0.03],
      { kind: K.skin, color: c, b: [[b, 1]], seg: 7 },
    );
    g.ball(s * 0.47, 0.02, 0.08, 0.1, 0.02, 0.11, { kind: K.skin, color: shade(c, 0.8), b: [[b, 1]], seg: 7 });
    g.tube(
      [
        [s * 0.2, 0.24, 0.24],
        [s * 0.27, 0.1, 0.32],
        [s * 0.27, 0.02, 0.4],
      ],
      [0.055, 0.042, 0.05],
      { kind: K.skin, color: c, b: [[0, 1]], seg: 6 },
    );
  }
  const pose = (R, s, st) => {
    const m = Math.min(1, s.mv),
      h = Math.max(0, Math.sin(st.phase * 1.4)) * m;
    R(0, -h * 0.5, 0, 0, 0, h * 0.55, 0);
    R(1, h * 0.3 + Math.sin(st.t * 2) * 0.03);
    R(2, h * 1.4);
    R(3, h * 1.4);
  };
  return { g, J, par, pose, h: 0.8, r: 0.4, stride: 1.8 };
}

const BUILD = {
  spider,
  serpent,
  frog,
  bat,
  scorpion,
  turtle,
  crab: q => shelled(q, 'crab'),
  beetle: q => shelled(q, 'beetle'),
};
const COATS = { stripes: 1, rosettes: 2, spots: 3, tiger: 4, patches: 5, net: 6 };
const cache = new Map();
function make(kind, o, lod) {
  LOD.q = lod;
  try {
    return Q[kind] ? quad(kind, o) : BIRD[kind] ? bird(kind, o) : BUILD[kind](o);
  } finally {
    LOD.q = 1;
  }
}
export class Beast {
  constructor(kind, o = {}) {
    const key = kind + JSON.stringify({ ...o, s: 0 });
    let e = cache.get(key);
    if (!e) {
      const b = make(kind, o, 1),
        far = make(kind, o, 0.5);
      e = { ...b, geo: b.g.build(), far: far.g.build(), G: b.g };
      b.g = far.g = null;
      cache.set(key, e);
    }
    this.kind = kind;
    this.e = e;
    this.o = o;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.mat = paintMat({ detail: 1 });
    this.coat(this.mat);
    const s = o.s || 1;
    this.s = s;
    const bones = e.J.map(() => new THREE.Bone());
    e.J.forEach((p, i) => {
      const q = e.par[i] < 0 ? [0, 0, 0] : e.J[e.par[i]];
      bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (e.par[i] >= 0) bones[e.par[i]].add(bones[i]);
    });
    const m = new THREE.SkinnedMesh(e.geo, this.mat);
    m.add(bones[0]);
    m.updateMatrixWorld(true);
    this.skel = new THREE.Skeleton(bones);
    m.bind(this.skel, new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.scale.setScalar(s);
    this.mesh = m;
    this.bones = bones;
    this.tilt.add(m);
    this.height = e.h * s;
    this.radius = e.r * s;
    this.st = { phase: Math.random() * 6, t: Math.random() * 20, lunge: 0, seed: Math.random() * 6 };
    this.atk = 0;
    this.dead = 0;
    this.base = e.J[0];
    this.cur = e.J.map(() => [0, 0, 0]);
    this.near = 1;
  }
  coat(m) {
    const u = m.userData,
      o = this.o,
      q = Q[this.kind];
    u.uCoat.value = COATS[o.coat] || 0;
    if (o.pc) u.uCoatC.value.set(o.pc);
    u.uCoatP.value.set(o.freq || 10, q ? q.T - q.D : 0.5, o.sc || 26, 0);
  }
  // how far away the viewer is decides which version is drawn; hair only up close
  detail(d, hq) {
    const near = d < 42 ? 1 : 0;
    if (near !== this.near) {
      this.near = near;
      this.mesh.geometry = near ? this.e.geo : this.e.far;
    }
    const q = Q[this.kind],
      L = this.o.furL ?? q?.furL ?? 0,
      want = hq && d < 24 && L > 0.006;
    if (want && !this.fur) {
      if (this.e.shell === undefined) {
        this.e.shell = this.e.G.shells(9);
        this.e.G = null;
      }
      if (this.e.shell) {
        const m = paintMat({ detail: 1, fur: 1, furL: L });
        this.coat(m);
        m.userData.uFlash = this.mat.userData.uFlash;
        m.userData.uFade = this.mat.userData.uFade;
        const f = new THREE.SkinnedMesh(this.e.shell, m);
        f.bind(this.skel, new THREE.Matrix4());
        f.scale.copy(this.mesh.scale);
        f.frustumCulled = false;
        f.receiveShadow = true;
        this.tilt.add(f);
        this.fur = f;
      } else this.fur = { visible: false, position: {}, dummy: 1 };
    }
    if (this.fur) this.fur.visible = !!want;
  }
  play(n, d = 0.7) {
    if (n === 'roar') {
      this.roar = 1;
      return;
    }
    if (n === 'hit') return;
    this.atk = 0.001;
    this.ad = d;
  }
  update(dt, s) {
    const st = this.st,
      e = this.e;
    st.t += dt;
    const mv = Math.max(Math.abs(s.speed || 0), Math.abs(s.strafe || 0)) / this.s,
      len = (e.stepLen || 0.6) * lerp(2.1, 4.6, smooth(1, 6, mv / (e.stepLen || 0.6)));
    st.phase += ((dt * mv) / len) * TAU * ((s.speed || 0) < 0 ? -1 : 1);
    if (this.atk) {
      this.atk += dt / (this.ad || 0.7);
      if (this.atk >= 1) this.atk = 0;
    }
    if (this.roar) {
      this.roar -= dt / 1.4;
      if (this.roar < 0) this.roar = 0;
    }
    st.lunge = 0;
    const k = 1 - Math.exp(-dt * 16);
    if (!s.dead || this.dead < 0.9)
      e.pose(
        (b, x, y = 0, z = 0, px, py, pz) => {
          const c = this.cur[b];
          if (!c) return;
          c[0] += (x - c[0]) * k;
          c[1] += (y - c[1]) * k;
          c[2] += (z - c[2]) * k;
          this.bones[b].rotation.set(c[0], c[1], c[2]);
          if (py !== undefined)
            this.bones[b].position.set(
              (b ? 0 : this.base[0]) + px,
              (b ? this.bones[b].position.y : this.base[1]) + (b ? 0 : py),
              (b ? e.J[b][2] - e.J[e.par[b]][2] : this.base[2]) + pz,
            );
        },
        {
          mv: s.stun ? 0 : mv,
          atk: this.atk,
          eat: s.eat,
          dead: s.dead,
          sit: s.sit,
          combat: s.combat,
          fly: s.air || s.fly,
          roar: this.roar,
          roar0: this.roar
            ? Math.sin((Math.min(1, (1 - this.roar) * 3) * Math.PI) / 2) * Math.min(1, this.roar * 4)
            : 0,
        },
        st,
        this.bones,
      );
    this.dead = damp(this.dead, s.dead ? 1 : 0, s.dead ? 5 : 20, dt);
    this.tilt.rotation.z = this.dead * 1.45;
    this.tilt.position.y = this.dead * this.radius * 0.3;
    this.mesh.position.z = st.lunge * this.s;
    if (this.fur && !this.fur.dummy) this.fur.position.z = this.mesh.position.z;
  }
  setSheath() {}
  flash(r, g, b, a) {
    this.mat.userData.uFlash.value.set(r, g, b, a);
  }
  fade(v) {
    this.mat.userData.uFade.value = v;
  }
  dispose() {
    this.root.removeFromParent();
    this.mat.dispose();
    if (this.fur && !this.fur.dummy) this.fur.material.dispose();
    this.skel.dispose();
  }
}
// Build whatever a mob entry describes: an animal, or a person in armour
export function makeModel(m, o) {
  if (m !== 'man') return new Beast(m, o);
  const gear = {};
  if (o.mat)
    for (const s of ['chest', 'legs', 'feet', 'hands', 'waist', 'shoulder', 'head', ...(o.t > 4 ? ['back'] : [])])
      if (!(s === 'head' && (o.bare || (o.races && (o.v || 0) % 3 !== 1)))) gear[s] = { mat: o.mat, t: o.t };
  const v = o.v || 0;
  const look = {
    race: o.races ? o.races[v % o.races.length] : o.race,
    ...(o.skins
      ? {
          skinC: o.skins[v % o.skins.length],
          eyeC: '#ffd24a',
          crown: o.crown,
          hairC: ['#2a2018', '#4a3420', '#1c1a1c'][v % 3],
        }
      : {}),
    body: o.races ? (v >> 1) % 2 : v % 2,
    skin: v % 6,
    hair: v % 5,
    hairCol: (v * 3) % 8,
    eye: v % 6,
    feat: v % 4,
    gear,
  };
  const c = new Char(look, { scale: (o.s || 1) * (o.scale || 1) });
  if (o.wep) c.setWeapons({ w: o.wep, t: Math.min(9, o.t || 1) }, o.off ? { w: o.off, t: o.t } : null);
  c.radius = 0.45 * c.scale;
  return c;
}
