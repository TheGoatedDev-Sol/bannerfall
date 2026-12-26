// Everything drawn over the world: frames, bars, windows, nameplates, the map, and the character creator.
import * as THREE from 'three';
import { newChar, storeAll, storeSet, specOf, wepOf, lookOf, lookKey, oathsDue } from './core.js';
import {
  RACES,
  CLASSES,
  SPECS,
  OATHS,
  SLOTS,
  SLOT_N,
  QUAL,
  ZONES,
  ZI,
  PLACES,
  HOLDS,
  MOBS,
  NPCS,
  OBJ,
  QUESTS,
  ARMOUR,
  SLOT_FROM,
  NAME_PARTS,
  MAX_LEVEL,
  xpNeed,
  TIER_LV,
} from './data.js';
import { setLook, tierOf, score, coins } from './items.js';
import { abIcon, itemIcon, glyph } from './icons.js';
import { Stage } from './stage.js';
import * as TR from './terrain.js';
import * as L from './logic.js';
import * as C from './combat.js';
import * as U from './units.js';
import * as A from './audio.js';
import { clean } from './net.js';
import { esc, clamp, dist2, TAU } from './util.js';

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)],
  KEYL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  pct = v => Math.round(v * 100) + '%',
  cap = s => s[0].toUpperCase() + s.slice(1);
let G;
const STAT = {
    might: 'Might',
    agility: 'Agility',
    intellect: 'Intellect',
    stamina: 'Stamina',
    crit: 'Critical rating',
  },
  MATN = { cloth: 'Cloth', leather: 'Leather', mail: 'Mail', plate: 'Plate' };
const qc = q => QUAL[q].c,
  time = s => (s >= 60 ? Math.ceil(s / 60) + 'm' : s >= 3 ? Math.ceil(s) : s.toFixed(1));
const HELP = [
  ['W S', 'Forward, backward'],
  ['A D', 'Turn (strafe while right mouse is held)'],
  ['Q E', 'Strafe'],
  ['Space', 'Jump'],
  ['Right mouse drag', 'Steer your character'],
  ['Left mouse drag', 'Look around'],
  ['Both mouse buttons', 'Run forward'],
  ['Mouse wheel', 'Zoom, all the way in for first person'],
  ['Num Lock or middle click', 'Autorun'],
  ['Tab', 'Target the nearest enemy'],
  ['Left click', 'Select'],
  ['Right click', 'Attack, talk, loot or use'],
  ['F', 'Use the nearest thing'],
  ['T', 'Start or stop attacking'],
  ['1 to 0, - and =', 'Action bar'],
  ['Z', 'Draw or sheathe weapon'],
  ['X', 'Sit'],
  ['R', 'Mount (level 20)'],
  ['C', 'Character'],
  ['B', 'Bags'],
  ['L', 'Quest log'],
  ['M', 'World map'],
  ['P', 'Spellbook'],
  ['N', 'Specialisation and oaths'],
  ['G', 'Wardrobe'],
  ['K', 'Hunting ledger'],
  ['H', "Open yourself to other players' attacks"],
  ['V', 'Nameplates'],
  ['Enter', 'Chat'],
  ['F1', 'Target yourself'],
  ['Esc', 'Close, clear target, menu'],
];
export class UI {
  constructor(g) {
    G = g;
    this.fl = [];
    this.log = [];
    this.win = null;
    this.v = new THREE.Vector3();
    this.plates = new Map();
    this.mm = 0;
  }
  resize(w, h) {
    const c = this.cv;
    if (!c) return;
    const d = Math.min(2, devicePixelRatio || 1);
    c.width = w * d;
    c.height = h * d;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    this.dpr = d;
  }
  async init() {
    this.stage = new Stage();
    this.cv = $('#over');
    this.g = this.cv.getContext('2d');
    try {
      await Promise.race([document.fonts.load('600 14px "Alegreya Sans"'), new Promise(r => setTimeout(r, 1500))]);
    } catch {}
    $('#hud').innerHTML =
      `<div id="me" class="uf" data-a="self"><div class="pt"><img alt=""><b class="lv"></b></div><div class="bars"><div class="nm"></div><div class="bar hp"><i></i><u></u><span></span></div><div class="bar res"><i></i><span></span></div><div class="cps"></div></div></div>
<div id="tg" class="uf" hidden><div class="bars"><div class="nm"></div><div class="bar hp"><i></i><u></u><span></span></div><div class="bar cs"><i></i><span></span></div><div class="tb"></div></div><div class="pt"><img alt=""><b class="lv"></b></div></div><div id="pet" class="uf" hidden><div class="bars"><div class="nm"></div><div class="bar hp"><i></i><u></u></div></div></div>
<div id="buffs"></div><div id="mini"><canvas width="360" height="360"></canvas><div class="ring"></div><button data-a="open:map" title="World map (M)">N</button><div class="zn"></div><div class="ck"></div></div><div id="track"></div>
<div id="cast" hidden><i></i><span></span></div><div id="cap" hidden><b></b><div class="bar"><i></i></div></div><div id="err"></div><div id="ban"><b></b><span></span></div><div id="warn"></div><div id="near" hidden></div>
<div id="bot"><div id="abar"></div><div id="xp" data-tip="xp"><i></i><span></span></div><div id="menu">${[
        ['char', 'person', 'Character', 'C'],
        ['bags', 'bag', 'Bags', 'B'],
        ['spells', 'book', 'Spellbook', 'P'],
        ['spec', 'star', 'Specialisation and oaths', 'N'],
        ['quests', 'quest', 'Quests', 'L'],
        ['ledger', 'paw', 'Hunting ledger', 'K'],
        ['looks', 'chest', 'Wardrobe', 'G'],
        ['map', 'map', 'Map', 'M'],
        ['menu', 'gear', 'Menu', 'Esc'],
      ]
        .map(
          ([a, i, n, k]) =>
            `<button data-a="open:${a}" data-tip="txt:${n} (${k})" id="mb-${a}"><img src="${glyph(i)}" alt="${n}"></button>`,
        )
        .join('')}</div></div>
<div id="chat"><div id="log"></div><input id="say" maxlength="160" placeholder="Enter to chat" autocomplete="off" spellcheck="false"></div><div id="toasts"></div><div id="fade"></div><div id="dead" hidden></div><div id="hurt"></div><div id="cnt"></div>`;
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      const [a, ...r] = b.dataset.a.split(':');
      A.start();
      this.do(a, r.join(':'), b, e);
    });
    document.addEventListener('contextmenu', e => {
      const b = e.target.closest('[data-r]');
      if (b) {
        e.preventDefault();
        const [a, ...r] = b.dataset.r.split(':');
        this.do(a, r.join(':'), b, e);
      }
    });
    document.addEventListener('input', e => {
      const b = e.target.closest('[data-i]');
      if (b) this.inp(b.dataset.i, b.type === 'checkbox' ? b.checked : b.value, b);
    });
    document.addEventListener('mousemove', e => {
      this.mx = e.clientX;
      this.my = e.clientY;
      const t = e.target.closest?.('[data-tip]');
      if (t !== this.tipEl || (t && t.dataset.tip !== this.tipK)) {
        this.tipEl = t;
        this.tipK = t?.dataset.tip;
        this.tip(t ? this.tipHtml(t.dataset.tip) : '');
      }
      if (t) this.placeTip();
    });
    document.addEventListener('mousedown', e => {
      if (!e.target.closest('#tip,.fly')) this.fly('');
    });
    document.addEventListener('dragstart', e => {
      const b = e.target.closest('[data-d]');
      if (!b) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData('text/plain', b.dataset.d);
      this.tip('');
    });
    document.addEventListener('dragover', e => {
      if (e.target.closest('[data-slot]') || this.dragBar) e.preventDefault();
    });
    document.addEventListener('drop', e => {
      const s = e.target.closest('[data-slot]'),
        d = e.dataTransfer.getData('text/plain');
      if (!s || !G.P || !d) return;
      e.preventDefault();
      const i = +s.dataset.slot,
        b = G.P.bar;
      if (d.startsWith('bar:')) {
        const j = +d.slice(4);
        [b[i], b[j]] = [b[j], b[i]];
      } else if (d.startsWith('ab:')) b[i] = d.slice(3);
      this.bar(true);
      L.save();
    });
    $('#say').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const v = clean(e.target.value, 160).trim();
        e.target.value = '';
        e.target.blur();
        if (v) {
          G.me.bubble = { t: v, u: G.time + 6 };
          this.chat(G.P.name, v);
          G.net.chat(v);
        }
      }
      if (e.key === 'Escape') {
        e.target.value = '';
        e.target.blur();
      }
    });
  }
  // ---- choosing and making a character ---------------------------------------------------------------------
  select() {
    $('#hud').hidden = true;
    $('#wins').innerHTML = '';
    this.win = null;
    this.fl.length = 0;
    this.tip('');
    this.g.clearRect(0, 0, 9999, 9999);
    $('#front').hidden = false;
    document.body.className = 'front';
    if (!G.chars.length) return this.create();
    this.sel =
      G.chars.find(c => c.id === this.sel?.id) || [...G.chars].sort((a, b) => (b.when || 0) - (a.when || 0))[0];
    this.drawSel();
  }
  drawSel(del) {
    const s = this.sel;
    G.backdrop(s.race);
    G.showChar(lookOf(s), wepOf(s));
    G.dollZoom = 0;
    $('#front').innerHTML =
      `<h1 class="logo">Bannerfall</h1><div class="panel roster"><h2>Your characters</h2><div class="list">${G.chars.map(c => `<button class="ch ${c === s ? 'on' : ''}" data-a="pick:${c.id}"><b>${esc(c.name)}</b><span>Level ${c.lv} ${RACES[c.race].n} <em style="color:${CLASSES[c.cls].col}">${CLASSES[c.cls].n}</em></span><small>${c.pos ? ZONES[TR.zoneAt(...c.pos)].n : 'Lanternford'}</small></button>`).join('')}</div><div class="row">${G.chars.length < 8 ? '<button class="btn" data-a="create">New character</button>' : ''}<button class="btn quiet" data-a="del">Delete</button></div>${del ? `<div class="ask">Delete ${esc(s.name)} for good?<div class="row"><button class="btn red" data-a="del2">Delete ${esc(s.name)}</button><button class="btn quiet" data-a="pick:${s.id}">Keep</button></div></div>` : ''}</div><button class="btn big enter" data-a="enter">Enter the world</button><p class="hint">Drag to turn. Scroll to look closer.</p>`;
  }
  create() {
    const R = Object.keys(RACES),
      K = Object.keys(CLASSES),
      r = a => a[Math.floor(Math.random() * a.length)];
    if (!this.mk)
      this.mk = {
        race: 'hearthborn',
        cls: 'warbrand',
        body: 0,
        skin: 0,
        hair: 0,
        hairCol: 1,
        eye: 0,
        feat: 0,
        height: 1,
        build: 1,
        name: '',
        lv: 1,
        set: '',
      };
    void R;
    void K;
    void r;
    if (!this.mk.name) this.mk.name = this.rndName();
    this.drawMk();
  }
  rndName() {
    const p = NAME_PARTS[this.mk?.race || 'hearthborn'],
      f = a => a[Math.floor(Math.random() * a.length)];
    for (let i = 0; i < 9; i++) {
      const n = f(p[0]) + f(p[1]);
      if (n.length > 2 && !G.chars.some(c => c.name === n)) return cap(n);
    }
    return 'Wanderer';
  }
  mkLook() {
    const m = this.mk,
      K = CLASSES[m.cls],
      t = tierOf(m.lv),
      g = {};
    if (m.set !== 'bare')
      for (const s of SLOTS) {
        if (m.set === 'sp') g[s] = { sp: m.cls };
        else if (m.set === 'pv') g[s] = { pv: K.mat };
        else if (t >= SLOT_FROM[s]) g[s] = { mat: K.mat, t };
      }
    const wt = m.set === 'sp' || m.set === 'pv' ? 9 : t;
    return [
      {
        race: m.race,
        body: m.body,
        skin: m.skin,
        hair: m.hair,
        hairCol: m.hairCol,
        eye: m.eye,
        feat: m.feat,
        height: m.height,
        build: m.build,
        gear: g,
      },
      m.set === 'bare' ? [null, null] : [{ w: K.wep, t: wt }, K.off ? { w: K.off, t: wt } : null],
    ];
  }
  mkShow() {
    G.backdrop(this.mk.race);
    G.showChar(...this.mkLook());
  }
  drawMk() {
    const m = this.mk,
      R = RACES[m.race],
      K = CLASSES[m.cls];
    this.mkShow();
    const sw = (k, l) =>
        l
          .map(
            (c, i) =>
              `<button class="sw ${m[k] === i ? 'on' : ''}" style="background:${c}" data-a="mk:${k}:${i}" aria-label="${k} ${i + 1}"></button>`,
          )
          .join(''),
      ch = (k, l) =>
        `<div class="step"><button data-a="cyc:${k}:-1" aria-label="Previous">‹</button><span>${l[m[k]]}</span><button data-a="cyc:${k}:1" aria-label="Next">›</button></div>`,
      set = setLook(this.mkLook()[0].gear.chest || { mat: K.mat, t: 0 });
    $('#front').innerHTML = `<div class="panel mk left"><h2>People</h2><div class="g3">${Object.entries(RACES)
      .map(([k, r]) => `<button class="pickb ${k === m.race ? 'on' : ''}" data-a="mk:race:${k}">${r.n}</button>`)
      .join('')}</div><h2>Class</h2><div class="g3 cls">${Object.entries(CLASSES)
      .map(
        ([k, c]) =>
          `<button class="pickb ${k === m.cls ? 'on' : ''}" data-a="mk:cls:${k}"><img src="${abIcon({ ico: c.ico, col: c.col })}" alt="">${c.n}</button>`,
      )
      .join(
        '',
      )}</div><h2>Appearance</h2><div class="opt"><label>Body</label><div class="seg"><button class="${m.body ? '' : 'on'}" data-a="mk:body:0">One</button><button class="${m.body ? 'on' : ''}" data-a="mk:body:1">Two</button></div><label>${m.race === 'skarrow' ? 'Feathers' : m.race === 'brannoc' ? 'Fur' : m.race === 'thornkin' ? 'Bark' : 'Skin'}</label><div class="sws">${sw('skin', R.skins)}</div><label>${m.race === 'skarrow' ? 'Crest' : 'Hair'}</label>${ch('hair', R.styles)}<label>Colour</label><div class="sws">${sw('hairCol', R.hair)}</div><label>Eyes</label><div class="sws">${sw('eye', R.eyes)}</div><label>Feature</label>${ch('feat', R.feats)}<label>Height</label><input type="range" min=".93" max="1.07" step=".01" value="${m.height}" data-i="height"><label>Build</label><input type="range" min=".91" max="1.11" step=".01" value="${m.build}" data-i="build"></div><button class="btn quiet" data-a="rnd">Surprise me</button></div>
<div class="panel mk right"><h2>${R.n}</h2><p class="tag">${R.tag}</p><p>${R.d}</p><p class="pas"><b>${R.pd.split(':')[0]}</b>${R.pd.slice(R.pd.indexOf(':') + 1)}<br><b>${R.active.n}</b> ${R.active.d}</p><h2 style="color:${K.col}">${K.n}</h2><p class="tag">${K.role}. ${MATN[K.mat]} armour.</p><p>${K.d}</p><div class="abs">${K.ab.map(a => `<img src="${abIcon(a)}" alt="${a.n}" data-tip="mkab:${m.cls}:${a.id}">`).join('')}</div><div class="spl">${SPECS[m.cls].map(s => `<div data-tip="mkab:${m.cls}:${s.sig.id}"><img src="${abIcon({ ico: s.ico, col: K.col })}" alt=""><b>${s.n}</b><span>${s.role}</span></div>`).join('')}</div></div>
<div class="panel mk foot"><div class="arm"><label>See your armour at level <b>${m.lv}</b> <em>${m.set === 'bare' ? 'No armour' : set.name}</em></label><input type="range" min="1" max="20" value="${m.lv}" data-i="lv"><div class="seg"><button class="${m.set ? '' : 'on'}" data-a="mk:set:">Levelling</button><button class="${m.set === 'sp' ? 'on' : ''}" data-a="mk:set:sp">Final boss set</button><button class="${m.set === 'pv' ? 'on' : ''}" data-a="mk:set:pv">PvP set</button><button class="${m.set === 'bare' ? 'on' : ''}" data-a="mk:set:bare">None</button></div></div><div class="nmr"><input id="nm" maxlength="14" value="${esc(m.name)}" data-i="name" aria-label="Name" autocomplete="off" spellcheck="false"><button class="btn quiet" data-a="nm">New name</button><button class="btn big" data-a="make">Create ${esc(R.n)} ${K.n}</button>${G.chars.length ? '<button class="btn quiet" data-a="back">Back</button>' : ''}</div><p class="bad" id="nerr"></p></div>`;
  }
  // ---- entering and leaving --------------------------------------------------------------------------------------
  play() {
    $('#front').hidden = true;
    $('#hud').hidden = false;
    document.body.className = 'play';
    $('#log').innerHTML = '';
    this.portrait(G.me, true);
    this.unit();
    this.xp();
    this.target();
    this.buffs();
    $('#dead').hidden = true;
  }
  intro() {
    this.open('intro');
  }
  dlg(id, title, body, o = {}) {
    let w = $('#w-' + id);
    if (!w) {
      w = document.createElement('div');
      w.id = 'w-' + id;
      w.className = 'panel win ' + (o.c || '');
      $('#wins').append(w);
      this.dragWin(w);
    }
    w.innerHTML = `<div class="hd"><h2>${title}</h2><button class="x" data-a="close:${id}" aria-label="Close">×</button></div><div class="bd">${body}</div>`;
    return w;
  }
  dragWin(w) {
    w.addEventListener('mousedown', e => {
      $$('.win').forEach(x => (x.style.zIndex = ''));
      w.style.zIndex = 5;
      if (!e.target.closest('.hd') || e.target.closest('button')) return;
      const r = w.getBoundingClientRect(),
        dx = e.clientX - r.left,
        dy = e.clientY - r.top;
      w.style.transform = 'none';
      const mv = q => {
          w.style.left = clamp(q.clientX - dx, 0, innerWidth - 80) + 'px';
          w.style.top = clamp(q.clientY - dy, 0, innerHeight - 50) + 'px';
          w.style.right = w.style.bottom = 'auto';
        },
        up = () => {
          removeEventListener('mousemove', mv);
          removeEventListener('mouseup', up);
        };
      addEventListener('mousemove', mv);
      addEventListener('mouseup', up);
    });
  }
  isOpen(id) {
    return !!$('#w-' + id);
  }
  open(id, arg, keep) {
    if (this.isOpen(id) && !keep && !arg) {
      this.close(id);
      return;
    }
    if (!G.P) return;
    this.arg = this.arg || {};
    if (arg !== undefined) this.arg[id] = arg;
    else if (!keep) this.arg[id] = '';
    if (!keep) {
      A.play('open', 0.5);
      const T = {
        talk: 0,
        char: 0,
        map: 0,
        quests: 0,
        spells: 0,
        spec: 0,
        ledger: 0,
        looks: 0,
        menu: 0,
        help: 0,
        intro: 0,
      };
      if (id in T) for (const k in T) if (k !== id && this.isOpen(k)) this.close(k, 1);
      if (id === 'talk' && this.isOpen('intro')) this.close('intro');
    }
    this['w_' + id]?.(this.arg[id]);
    this.tip('');
  }
  close(id, q) {
    const w = $('#w-' + id);
    if (!w) return;
    if (w.contains(this.stage.c)) this.stage.host = null;
    w.remove();
    this.tip('');
    this.fly('');
    if (!q) A.play('ui', 0.4);
    if (id === 'talk') {
      G.talkTo = null;
      this.shop = null;
      this.redrawBags();
    }
  }
  closeTalk() {
    this.close('talk');
  }
  closeTop() {
    if ($('.fly')) {
      this.fly('');
      return true;
    }
    const l = $$('.win');
    if (!l.length) return false;
    for (const w of l) this.close(w.id.slice(2), 1);
    A.play('ui', 0.4);
    return true;
  }
  redraw() {
    if (!G.P) return;
    for (const k of ['char', 'bags', 'spec', 'spells', 'looks']) if (this.isOpen(k)) this.open(k, undefined, 1);
    if (this.shop && this.isOpen('talk')) this.shopDraw();
    this.xp();
  }
  redrawBags() {
    if (this.isOpen('bags')) this.open('bags', undefined, 1);
  }
  // ---- windows ------------------------------------------------------------------------------------------------------
  w_intro() {
    const T = NPCS.find(n => n[0] === 'maeve');
    this.dlg(
      'intro',
      `Welcome, ${esc(G.P.name)}`,
      `<p>Six peoples burned their flags to end the Banner War. Nobody is on anybody's side any more, which is the first good news in a hundred years.</p><p>But the giants who fell here long before the war are getting warm, and the beasts that sleep beside them are waking up large.</p><div class="keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span><span><kbd>Right mouse</kbd> steer</span><span><kbd>Tab</kbd> target</span><span><kbd>1</kbd> attack</span><span><kbd>F</kbd> talk and use</span><span><kbd>M</kbd> map</span></div><p>Speak to <b>${T[1]}</b>. Look for the gold <b class="q">!</b> above ${''}her head, and on the small map.</p><div class="row"><button class="btn big" data-a="close:intro">Begin</button><button class="btn quiet" data-a="open:help">All controls</button></div>`.replace(
        'above her head',
        'overhead',
      ),
      { c: 'narrow' },
    );
  }
  w_help() {
    this.dlg(
      'help',
      'Controls',
      `<div class="ctl">${HELP.map(([k, t]) => `<b>${k}</b><span>${t}</span>`).join('')}</div>`,
      { c: 'mid' },
    );
  }
  w_menu() {
    const s = G.set,
      sl = (k, n, mn, mx, st) =>
        `<label>${n}</label><input type="range" min="${mn}" max="${mx}" step="${st}" value="${s[k]}" data-i="set:${k}">`,
      ck = (k, n) =>
        `<label for="s-${k}">${n}</label><input type="checkbox" id="s-${k}" ${s[k] ? 'checked' : ''} data-i="set:${k}">`;
    this.dlg(
      'menu',
      'Menu',
      `<h3>Graphics</h3><div class="seg">${['Low', 'Medium', 'High', 'Ultra'].map((n, i) => `<button class="${s.q === i ? 'on' : ''}" data-a="q:${i}">${n}</button>`).join('')}</div><h3>Settings</h3><div class="opt">${sl('sfx', 'Sound', 0, 1, 0.05)}${sl('music', 'Music', 0, 1, 0.05)}${sl('turn', 'Mouse speed', 0.3, 2.2, 0.1)}${ck('lock', 'Hide the pointer while steering')}${ck('names', 'Nameplates')}${ck('shake', 'Camera shake')}${ck('auto', 'Lower graphics if the game runs slowly')}${ck('fps', 'Show frame rate')}</div><div class="col"><button class="btn quiet" data-a="open:help">Controls</button><button class="btn quiet" data-a="stuck">I am stuck: take me to the nearest shrine</button><button class="btn" data-a="logout">Save and change character</button></div><p class="dim">The game saves by itself in this browser.</p>`,
      { c: 'narrow' },
    );
  }
  slotHtml(s) {
    const it = G.P.eq[s];
    return `<button class="it ${it ? '' : 'mt'}" ${it ? `style="--q:${qc(it.q)}"` : ''} data-a="slot:${s}" data-r="uneq:${s}" data-tip="eq:${s}" aria-label="${SLOT_N[s]}"><img src="${it ? itemIcon(it) : glyph({ head: 'helm', back: 'back', shoulder: 'shoulder', chest: 'chest', hands: 'gloves', waist: 'belt', legs: 'legs', feet: 'boot', main: 'sword', off: 'shield', charm: 'charm' }[s], '#3a342c', '#5a5246')}" alt=""></button>`;
  }
  w_char() {
    const c = G.P,
      T = G.me.T,
      K = CLASSES[c.cls],
      sp = specOf(c),
      prim = K.stat,
      keep = this.isOpen('char') && $('#w-char .doll');
    const st = (n, v, t) => `<div data-tip="txt:${t}"><span>${n}</span><b>${v}</b></div>`;
    const body = `<div class="cs"><div class="cl">${['head', 'shoulder', 'back', 'chest'].map(s => this.slotHtml(s)).join('')}</div><div class="doll"></div><div class="cl">${['hands', 'waist', 'legs', 'feet'].map(s => this.slotHtml(s)).join('')}</div><div class="wp">${['main', 'off', 'charm'].map(s => this.slotHtml(s)).join('')}</div><div class="stt"><h3>${sp ? sp.n + ' ' : ''}${K.n}, level ${c.lv}</h3>${st('Health', G.me.maxHp, 'How much damage you can take.')}${st(STAT[prim], T.prim, `Raises the damage and healing of everything you do.`)}${st('Stamina', T.stam, 'Each point adds 6 health.')}${st('Armour', T.armor, `Blocks ${pct(T.dr)} of physical damage from enemies of your level.`)}${st('Weapon damage', T.wep.toFixed(1), 'The base of every strike and spell.')}${st('Attack power', Math.round(T.base * (1 + T.dmg)), 'Weapon damage plus your main stat, with all bonuses. Abilities multiply this.')}${st('Critical chance', (T.crit * 100).toFixed(1) + '%', 'Critical hits do 80% more damage.')}${st('Haste', pct(T.haste), 'Faster casts and attacks.')}${st('Dodge', pct(T.dodge), 'Chance to avoid a blow completely.')}${T.heal ? st('Healing', '+' + pct(T.heal), 'Bonus to all healing you do.') : ''}${T.drm ? st('Damage taken', '-' + pct(T.drm), 'Reduction from your specialisation.') : ''}${st('Run speed', pct(1 + T.speed), 'Compared with normal running.')}<div class="row"><button class="btn quiet" data-a="best">Wear best</button><button class="btn quiet" data-a="open:looks">Wardrobe</button><button class="btn quiet" data-a="drawn">Draw weapon</button></div></div></div><p class="dim">Click a slot to swap. Right-click to take off. Drag the figure to turn it, scroll to zoom.</p>`;
    if (keep) this.stage.host = null;
    const w = this.dlg('char', esc(c.name) + (c.title ? ', ' + esc(c.title) : ''), body, { c: 'char' });
    this.stage.look(lookOf(c), wepOf(c), this.drawn);
    this.stage.mount($('.doll', w));
  }
  itemBtn(it, i, a) {
    return `<button class="it" style="--q:${qc(it.q)}" ${a} data-tip="${i}"><img src="${itemIcon(it)}" alt="${esc(it.n)}">${it.count > 1 ? `<i>${it.count}</i>` : ''}${!it.kind && L.canWear(G.P, it) && score(it) > score(G.P.eq[it.slot]) + 0.5 ? '<em>▲</em>' : ''}</button>`;
  }
  w_bags() {
    const c = G.P;
    this.dlg(
      'bags',
      'Bags',
      `<div class="grid">${c.bag.map((it, i) => (it ? this.itemBtn(it, 'bag:' + i, `data-a="bag:${i}" data-r="bag:${i}"`) : '<span class="it mt"></span>')).join('')}</div><div class="row sp"><span class="coin">${coins(c.coins)}</span><button class="btn quiet" data-a="sort">Tidy</button><button class="btn quiet" data-a="best">Wear best</button></div><p class="dim">${this.shop ? 'Click an item to sell it.' : 'Click to wear, eat or drink. A green arrow means better than what you have on.'}</p>`,
      { c: 'bags' },
    );
  }
  w_spells() {
    const c = G.P,
      k = G.me.kit;
    this.dlg(
      'spells',
      'Spellbook',
      `<div class="sb">${k
        .map(a => {
          const on = (a.lv || 1) <= c.lv;
          return `<div class="sp ${on ? '' : 'lk'}" data-tip="ab:${a.id}"><img src="${abIcon(a)}" alt="" ${on ? `draggable="true" data-d="ab:${a.id}"` : ''}><div><b>${a.n}</b><span>${a.racial ? RACES[c.race].n + ' ability' : a.sig ? specOf(c).n + ' ability' : on ? 'Level ' + a.lv : 'Learned at level ' + a.lv}</span></div></div>`;
        })
        .join(
          '',
        )}</div><p class="dim">Drag an ability onto the action bar to move it. ${c.spec ? '' : 'Choose a specialisation at level 5 for one more.'}</p>`,
      { c: 'mid' },
    );
  }
  w_spec() {
    const c = G.P,
      K = CLASSES[c.cls];
    this.dlg(
      'spec',
      'Specialisation and oaths',
      `<h3>Specialisation ${c.lv < 5 ? '<em>opens at level 5</em>' : c.spec ? '<em>change it any time you are not fighting</em>' : '<em class="q">choose one</em>'}</h3><div class="g3 specs">${SPECS[c.cls].map(s => `<div class="card ${c.spec === s.id ? 'on' : ''}"><img src="${abIcon({ ico: s.ico, col: K.col })}" alt=""><b>${s.n}</b><span>${s.role}</span><p>${s.d}</p><div class="sig" data-tip="mkab:${c.cls}:${s.sig.id}"><img src="${abIcon(s.sig)}" alt=""><span>${s.sig.n}</span></div><button class="btn ${c.spec === s.id ? 'quiet' : ''}" data-a="spec:${s.id}" ${c.lv < 5 || c.spec === s.id ? 'disabled' : ''}>${c.spec === s.id ? 'Active' : 'Choose'}</button></div>`).join('')}</div><h3>Oaths <em>swear one at each step</em></h3>${OATHS.map(o => `<div class="oath ${c.lv < o.lv ? 'lk' : ''}"><b>Level ${o.lv}</b><div class="g3">${o.o.map(x => `<button class="card o ${c.oaths[o.lv] === x.id ? 'on' : ''}" data-a="oath:${o.lv}:${x.id}" ${c.lv < o.lv ? 'disabled' : ''}><img src="${abIcon({ ico: x.ico, col: '#c8a860' })}" alt=""><span><b>${x.n}</b>${x.d}</span></button>`).join('')}</div></div>`).join('')}`,
      { c: 'wide' },
    );
  }
  w_quests(id) {
    const c = G.P,
      l = Object.keys(c.quests).map(L.quest);
    this.qsel = id || (c.quests[this.qsel] ? this.qsel : l[0]?.id);
    const q = this.qsel && c.quests[this.qsel] && L.quest(this.qsel),
      g = q && L.goalOf(q);
    const by = {};
    for (const x of l) (by[ZONES[ZI[x.z]].n] = by[ZONES[ZI[x.z]].n] || []).push(x);
    this.dlg(
      'quests',
      `Quest log <small>${l.length}/25</small>`,
      `<div class="ql"><div class="qn">${
        l.length
          ? Object.entries(by)
              .map(
                ([z, a]) =>
                  `<h4>${z}</h4>${a.map(x => `<button class="${x.id === this.qsel ? 'on' : ''}" data-a="qs:${x.id}"><span class="${this.qcol(x.lv)}">[${x.lv}] ${x.n}</span>${L.goalOf(x).ready ? '<em>Done</em>' : ''}</button>`).join('')}`,
              )
              .join('')
          : '<p>No quests yet. Look for a gold <b class="q">!</b> over someone in town.</p>'
      }</div><div class="qt parch">${q ? `<h3>${q.n}</h3><p>${esc(q.txt).replace(/\n+/g, '</p><p>')}</p><h4>To do</h4><p>${g.label}${g.need ? `: ${g.have}/${g.need}` : ''}</p>${g.ready && !q.goal.talk ? `<p><b>Return to ${q.bounty ? 'the bounty board in ' + ZONES[ZI[q.z]].town : L.NPCN[L.ender(q)][1]}.</b></p>` : ''}${this.rewHtml(L.reward(q))}<div class="row"><button class="btn" data-a="trk:${q.id}">${c.track.includes(q.id) ? 'Stop tracking' : 'Track'}</button><button class="btn quiet" data-a="mapq:${q.id}">Show on map</button><button class="btn quiet" data-a="aban:${q.id}">Abandon</button></div>` : ''}</div></div>`,
      { c: 'wide' },
    );
  }
  qcol(lv) {
    const d = lv - G.P.lv;
    return d >= 4 ? 'c5' : d >= 2 ? 'c4' : d >= -2 ? 'c3' : d >= -5 ? 'c2' : 'c1';
  }
  rewHtml(r) {
    return `<h4>Reward</h4><div class="rw">${r.item ? `<span class="ri">${this.tmp(r.item)}<b style="color:${qc(r.item.q)}">${r.item.n}</b></span>` : ''}<span class="coin">${coins(r.coins)}</span>${r.xp ? `<span>${r.xp} experience</span>` : ''}${r.renown ? `<span>${r.renown} renown</span>` : ''}</div>`;
  }
  tmp(it) {
    this.tmps = this.tmps || [];
    if (this.tmps.length > 200) this.tmps = [];
    this.tmps.push(it);
    return `<span class="it" style="--q:${qc(it.q)}" data-tip="tmp:${this.tmps.length - 1}"><img src="${itemIcon(it)}" alt=""></span>`;
  }
  w_ledger(z) {
    const c = G.P;
    this.lz = z || this.lz || ZONES[Math.max(1, G.zone)].id;
    const l = Object.entries(MOBS).filter(([, m]) => m.z === this.lz),
      tot = Object.values(c.hunt).reduce((a, b) => a + b, 0),
      sp = Object.keys(MOBS).filter(k => c.hunt[k]).length;
    this.dlg(
      'ledger',
      'Hunting ledger',
      `<div class="seg z">${ZONES.map(q => `<button class="${q.id === this.lz ? 'on' : ''}" data-a="open:ledger:${q.id}">${q.n.replace('The ', '')}</button>`).join('')}</div><div class="led">${l
        .map(([k, m]) => {
          const n = c.hunt[k] || 0,
            i = L.MILE.findIndex(x => n < x),
            nx = i < 0 ? 100 : L.MILE[i],
            rk = L.RANK[c.mile[k] || 0];
          return `<div class="lm ${n ? '' : 'un'}"><img src="${n ? this.stage.portrait({ kind: 'mob', mob: k, m, v: 0 }) : glyph('paw', '#3a342c', '#5a5246')}" alt=""><div><b>${n ? m.n : 'Not yet met'}</b><span>${m.boss ? 'Legendary beast' : m.passive ? 'Runs when hurt' : m.neutral ? 'Fights back' : 'Attacks on sight'}, level ${m.lv[0]}${m.lv[1] > m.lv[0] ? '–' + m.lv[1] : ''}</span>${m.boss ? `<span>${n ? 'Slain ' + n + (n > 1 ? ' times' : ' time') : ''}</span>` : `<div class="bar"><i style="width:${(n / nx) * 100}%"></i><span>${n}/${nx}${rk ? ' · ' + rk : ''}</span></div>`}</div></div>`;
        })
        .join(
          '',
        )}</div><div class="row sp"><span>${sp} of ${Object.keys(MOBS).length} kinds, ${tot} taken. Rewards at 10, 25, 50 and 100 of each.</span>${
        this.titles().length
          ? `<span>Title <select data-i="title"><option value="">None</option>${this.titles()
              .map(t => `<option ${c.title === t ? 'selected' : ''}>${t}</option>`)
              .join('')}</select></span>`
          : ''
      }</div>`,
      { c: 'wide' },
    );
  }
  titles() {
    const c = G.P,
      o = [],
      m = Object.values(c.mile).filter(x => x >= 4).length,
      b = Object.keys(MOBS).filter(k => MOBS[k].boss && c.hunt[k]);
    if (c.done.v6) o.push('Friend of the Lantern');
    if (m >= 1) o.push('Master Hunter');
    if (c.rivals >= 10) o.push('Bannerless');
    if (c.duels >= 5) o.push('Ringfighter');
    if (b.length >= 6) o.push('Giant-Friend');
    if (c.lv >= 20) o.push('Who Walked the Ring');
    return o;
  }
  w_looks(s) {
    const c = G.P,
      K = CLASSES[c.cls];
    this.ls = s || this.ls || 'chest';
    if (!SLOTS.includes(this.ls)) this.ls = 'chest';
    const have = c.looks[this.ls] || {},
      all = [];
    ARMOUR[K.mat].forEach((_, t) => {
      if (t >= SLOT_FROM[this.ls]) all.push({ mat: K.mat, t });
    });
    all.push({ sp: c.cls }, { pv: K.mat });
    for (const k in have) if (!all.some(r => lookKey(r) === k)) all.push(have[k]);
    const cur = c.tm[this.ls],
      n = SLOTS.reduce((a, x) => a + Object.keys(c.looks[x] || {}).length, 0);
    const w = this.dlg(
      'looks',
      'Wardrobe',
      `<div class="lk2"><div class="doll"></div><div><div class="seg z">${SLOTS.map(x => `<button class="${x === this.ls ? 'on' : ''}" data-a="open:looks:${x}">${SLOT_N[x]}</button>`).join('')}</div><div class="looks"><button class="card l ${cur ? '' : 'on'}" data-a="tm:real"><img src="${c.eq[this.ls] ? itemIcon(c.eq[this.ls]) : glyph('chest', '#3a342c', '#5a5246')}" alt=""><span><b>What you are wearing</b></span></button><button class="card l ${cur === 'hide' ? 'on' : ''}" data-a="tm:hide"><img src="${glyph('cross', '#3a342c', '#8a7a64')}" alt=""><span><b>Hide this piece</b></span></button>${all
        .map(r => {
          const k = lookKey(r),
            S = setLook(r),
            ok = have[k];
          return `<button class="card l ${cur && cur !== 'hide' && lookKey(cur) === k ? 'on' : ''} ${ok ? '' : 'lk'}" data-a="tm:${k}" ${ok ? '' : 'data-try="1"'}><img src="${itemIcon({ slot: this.ls, ref: r, q: 2 })}" alt=""><span><b>${S.name}</b>${ok ? 'Collected' : r.sp ? 'Dropped by the last great beast' : r.pv ? 'Bought with renown' : 'Found around level ' + TIER_LV[r.t]}</span></button>`;
        })
        .join(
          '',
        )}</div></div></div><p class="dim">${n} looks collected. Wearing something once keeps its look for good. Looks never change your stats. Click one you do not own to try it on here.</p>`,
      { c: 'wide' },
    );
    this.stage.look(lookOf(c), wepOf(c), this.drawn);
    this.stage.mount($('.doll', w));
  }
  // ---- the map ----------------------------------------------------------------------------------------------------------
  w_map(mode) {
    const w = this.dlg(
      'map',
      mode === 'travel' ? 'Where to?' : 'The Ring',
      `<div class="mp"><canvas width="1240" height="1240"></canvas><div class="mk2"></div></div><p class="dim">${mode === 'travel' ? 'Choose a lit waystone to travel there.' : 'Travel between waystones by using one. Your lamp takes you home from anywhere:'} ${mode === 'travel' ? '' : `<button class="btn quiet" data-a="hearth">Follow the lamp to ${G.P.inn === 'field' ? 'the camp' : ZONES[ZI[G.P.inn]].town}</button>`}</p>`,
      { c: 'map' },
    );
    this.mapMode = mode;
    const g = $('canvas', w).getContext('2d');
    g.imageSmoothingQuality = 'high';
    const k = 1240 / 1440;
    g.save();
    g.beginPath();
    g.arc(620, 620, 604, 0, TAU);
    g.clip();
    g.filter = 'saturate(.8) sepia(.22) contrast(1.05)';
    g.drawImage(TR.mapCanvas, 0, 0, 1240, 1240);
    g.filter = 'none';
    const v = g.createRadialGradient(620, 620, 360, 620, 620, 610);
    v.addColorStop(0, 'rgba(40,24,10,0)');
    v.addColorStop(1, 'rgba(40,24,10,.75)');
    g.fillStyle = v;
    g.fillRect(0, 0, 1240, 1240);
    g.restore();
    void k;
    this.mapMarks();
  }
  mapMarks() {
    const w = $('#w-map');
    if (!w) return;
    const c = G.P,
      P = (x, z) => `left:${(((x + 720) / 1440) * 100).toFixed(2)}%;top:${(((z + 720) / 1440) * 100).toFixed(2)}%`,
      o = [],
      T = this.mapMode === 'travel';
    ZONES.forEach((z, i) => {
      const [x, y] = TR.CENTER[i];
      o.push(
        `<div class="zn" style="${P(x * 1.06, y * 1.06 - (i ? 88 : 60))}"><b>${z.n}</b><span class="${this.qcol(z.lv[0] + 1)}">${z.pvp ? 'Lawless, ' : ''}Level ${z.lv[0]}–${z.lv[1]}</span></div>`,
      );
    });
    for (const id of [...Object.keys(PLACES), 'field']) {
      const t = id === 'field' ? TR.FIELD.camp : TR.TOWN[id],
        on = c.ways[id];
      o.push(
        `<button class="wy ${on ? 'on' : ''} ${T ? 'tr' : ''}" style="${P(t[0], t[1])}" ${T && on ? `data-a="travel:${id}"` : T ? 'disabled' : ''} data-tip="txt:${id === 'field' ? 'Truce Camp' : ZONES[ZI[id]].town}${on ? '' : ' (waystone not found yet)'}">${id === 'field' ? 'Truce Camp' : ZONES[ZI[id]].town}</button>`,
      );
    }
    if (!T) {
      for (const id in PLACES)
        if (c.seen[id]) {
          const [x, z] = TR.toWorld(id, PLACES[id].giant.p);
          o.push(`<i class="ld" style="${P(x, z)}" data-tip="txt:${PLACES[id].giant.n}"></i>`);
        }
      for (const id in HOLDS)
        if (c.seen['h_' + id]) {
          const h = TR.HOLD[id];
          o.push(
            `<i class="ld hd" style="${P(h.x, h.z)}" data-tip="txt:${esc(HOLDS[id].n)}, ${HOLDS[id].sub.toLowerCase()}. Strongbox: ${L.boxLeft(id) ? 'empty for ' + Math.ceil(L.boxLeft(id) / 60000) + ' min' : 'full'}"></i>`,
          );
        }
      for (const a of this.areas(true))
        for (const s of a.s)
          o.push(
            `<i class="ar" style="${P(s[0], s[1])};width:${s[2] / 7.2}%;height:${s[2] / 7.2}%" data-tip="txt:${esc(a.q.n)}: ${esc(L.goalOf(a.q).label)}"></i>`,
          );
      for (const u of G.units)
        if (u.kind === 'npc') {
          const m = L.mark(u.npc);
          if (m === '!' || m === '?')
            o.push(`<b class="qm" style="${P(u.pos.x, u.pos.z - 26)}" data-tip="txt:${esc(u.n)}">${m}</b>`);
        }
    }
    o.push(
      `<i class="yo" style="${P(G.me.pos.x, G.me.pos.z)};transform:translate(-50%,-50%) rotate(${180 - G.me.ry * 57.3}deg)"></i>`,
    );
    $('.mk2', w).innerHTML = o.join('');
  }
  areas(all) {
    // where each quest wants you to go
    const c = G.P,
      o = [];
    for (const id of all ? Object.keys(c.quests) : c.track) {
      if (!c.quests[id]) continue;
      const q = L.quest(id),
        g = L.goalOf(q),
        s = [];
      if (g.ready) {
        if (q.bounty) {
          const b = G.objs.find(x => x.kind === 'board' && x.id === q.z);
          s.push([b.x, b.z, 8]);
        } else {
          const u = G.units.find(x => x.npc === L.ender(q));
          if (u) s.push([u.home.x, u.home.z, 8]);
        }
      } else {
        const k = (q.goal.kill || q.goal.drop)?.[0];
        if (k)
          for (const a of MOBS[k].at) {
            const p = TR.toWorld(MOBS[k].z, a);
            s.push([p[0], p[1], a[2] + 8]);
          }
        else if (q.goal.use) {
          for (const x of G.objs) if (x.kind === 'obj' && x.id === q.goal.use[0] && !x.off) s.push([x.x, x.z, 10]);
        } else if (q.goal.go) {
          const p = TR.toWorld(q.z, q.goal.go.slice(1));
          s.push([p[0], p[1], 14]);
        } else if (q.goal.beacon) for (const b of G.beacons) s.push([b.x, b.z, 14]);
        else if (q.goal.rival) s.push([0, 0, 90]);
        else if (q.goal.duel) s.push([...TR.ARENA, 22]);
      }
      if (s.length) o.push({ q, s, ready: g.ready });
    }
    return o;
  }
  // ---- talking to people ----------------------------------------------------------------------------------------------------
  talk(u) {
    this.shop = null;
    if (/guard/.test(u.role) || (u.role === 'folk' && !L.offers(u.npc).length && !L.turnins(u.npc).length)) {
      u.bubble = { t: u.bark || 'Keep your weapon clean and your fire small.', u: G.time + 6 };
      A.play('ui', 0.5);
      return;
    }
    G.talkTo = { u, x: u.pos.x, z: u.pos.z };
    u.model?.play('wave', 1.4);
    const id = u.npc,
      q = [...L.turnins(id).filter(x => L.goalOf(x).ready), ...L.offers(id)];
    if (q.length === 1 && u.role === 'quest') return this.qdlg(q[0].id);
    this.gossip(u);
  }
  gossip(u) {
    G.talkTo.u = u;
    const id = u.npc,
      t = L.turnins(id),
      o = L.offers(id),
      b = [];
    for (const q of t.filter(q => L.goalOf(q).ready))
      b.push(`<button class="gs" data-a="qd:${q.id}"><b class="q">?</b>${q.n}</button>`);
    for (const q of o) b.push(`<button class="gs" data-a="qd:${q.id}"><b class="q">!</b>${q.n}</button>`);
    for (const q of t.filter(q => !L.goalOf(q).ready))
      b.push(`<button class="gs" data-a="qd:${q.id}"><b class="dim">?</b>${q.n}</button>`);
    for (const q of L.later(id))
      b.push(
        `<button class="gs" disabled><b class="dim">!</b><span class="dim">${q.n} (from level ${L.needLv(q)})</span></button>`,
      );
    const r = u.role;
    if (/armour|weapons|goods|renown/.test(r))
      b.push(`<button class="gs" data-a="shop:${r.replace('quest ', '')}"><b>◆</b>Show me what you have</button>`);
    if (r === 'inn')
      b.push(
        `<button class="gs" data-a="inn"><b>◆</b>Light my lamp here</button><button class="gs" data-a="shop:inn"><b>◆</b>Food and drink</button><button class="gs" data-a="sleep"><b>◆</b>Rest until ${G.sky.night > 0.5 ? 'morning' : 'night'}</button>`,
      );
    if (r === 'trainer')
      b.push(
        '<button class="gs" data-a="open:spec"><b>◆</b>Specialisations and oaths</button><button class="gs" data-a="open:spells"><b>◆</b>What can I learn?</button>',
      );
    if (/arena/.test(r))
      b.push(
        `<button class="gs" data-a="duel" ${G.P.lv < 5 ? 'disabled' : ''}><b>◆</b>Step into the ring${G.P.lv < 5 ? ' (level 5)' : ''}</button>`,
      );
    const line =
      {
        armour: 'Good armour is quiet armour. Except the bells. Some people like bells.',
        weapons: 'Sharp end away from friends.',
        goods: 'Red ones are potions. The other red ones are jam.',
        inn: 'Boots off, weapons by the door, stories by the fire.',
        trainer: 'Nobody can teach you what you are. I can show you what you might be good at.',
        renown: 'Renown spends the same whoever you used to fight for.',
        arena: 'Two walk in. Both walk out. That is the only rule I keep.',
      }[r.replace('quest ', '')] ||
      u.bark ||
      (o.length || t.length
        ? 'There you are. I could use a hand.'
        : 'Nothing for you just now. Come back when you have seen a little more of the road.');
    this.dlg(
      'talk',
      `${esc(u.n)}<small>${esc(u.title)}</small>`,
      `<div class="gh"><img src="${this.stage.portrait(u)}" alt=""><p>${line}</p></div>${b.join('')}`,
      { c: 'talk' },
    );
    A.play('open', 0.5);
  }
  qdlg(id) {
    const q = L.quest(id),
      c = G.P,
      has = c.quests[id],
      g = L.goalOf(q),
      fin = has && g.ready,
      u = G.talkTo?.u;
    const r = L.reward(q);
    this.dlg(
      'talk',
      u ? `${esc(u.n)}<small>${esc(u.title)}</small>` : 'Bounty Board',
      `<div class="parch"><h3>${q.n}</h3><p>${esc(fin ? q.done : has ? 'You are not finished yet. ' + g.label + `: ${g.have}/${g.need}.` : q.txt).replace(/\n+/g, '</p><p>')}</p>${fin ? '' : `<h4>To do</h4><p>${g.label}${g.need ? ': ' + g.need : ''}</p>`}${this.rewHtml(r)}</div><div class="row">${fin ? `<button class="btn big" data-a="qfin:${id}">Complete quest</button>` : has ? '' : `<button class="btn big" data-a="qacc:${id}">Accept</button>`}<button class="btn quiet" data-a="qback">${fin || has ? 'Back' : 'Not now'}</button></div>`,
      { c: 'talk' },
    );
    A.play('open', 0.4);
  }
  board(o) {
    this.shop = null;
    G.talkTo = { board: o, x: o.x, z: o.z };
    const z = ZONES[ZI[o.id]],
      ready = L.turnins('board').filter(q => L.goalOf(q).ready),
      mine = L.turnins('board').filter(q => !L.goalOf(q).ready),
      nw = L.contracts(o.id);
    this.dlg(
      'talk',
      `Bounty Board<small>${z.town}</small>`,
      `<p>Pinned notices, most of them claw-marked. Contracts pay anyone who brings proof.</p>${ready.map(q => `<button class="gs" data-a="qd:${q.id}"><b class="q">?</b>${q.n} (${L.goalOf(q).need})</button>`).join('')}${nw
        .map(L.quest)
        .map(
          q =>
            `<button class="gs" data-a="qd:${q.id}"><b class="q">!</b><span class="${this.qcol(q.lv)}">[${q.lv}]</span> ${q.n} (${L.goalOf(q).need})</button>`,
        )
        .join(
          '',
        )}${mine.map(q => `<button class="gs" data-a="qd:${q.id}"><b class="dim">?</b>${q.n} (${L.goalOf(q).have}/${L.goalOf(q).need})</button>`).join('')}${nw.length + ready.length + mine.length ? '' : '<p>Nothing here for someone of your level. Try a board further along the road.</p>'}`,
      { c: 'talk' },
    );
    A.play('open', 0.5);
  }
  back() {
    const t = G.talkTo;
    if (!t) return this.close('talk');
    if (t.board) this.board(t.board);
    else {
      const u = t.u;
      if (L.offers(u.npc).length || L.turnins(u.npc).length || u.role !== 'quest') this.gossip(u);
      else this.close('talk');
    }
  }
  shopOpen(r) {
    const u = G.talkTo?.u;
    if (!u) return;
    this.shop = { r, l: L.stock(r, u.zone), u };
    this.shopDraw();
    if (!this.isOpen('bags')) this.open('bags');
    else this.redrawBags();
  }
  shopDraw() {
    const s = this.shop,
      c = G.P;
    this.dlg(
      'talk',
      `${esc(s.u.n)}<small>${esc(s.u.title)}</small>`,
      `<div class="shop">${s.l
        .map((it, i) => {
          const p = it.ren || L.price(it) * (it.count || 1),
            ok = it.ren ? c.renown >= p : c.coins >= p;
          return `<button class="si ${ok ? '' : 'no'}" data-a="buy:${i}" data-tip="shop:${i}"><span class="it" style="--q:${qc(it.q)}"><img src="${itemIcon(it)}" alt="">${it.count > 1 ? `<i>${it.count}</i>` : ''}${!it.kind && L.canWear(c, it) && score(it) > score(c.eq[it.slot]) + 0.5 ? '<em>▲</em>' : ''}</span><span><b style="color:${qc(it.q)}">${it.n}</b>${it.ren ? `<small>${p} renown</small>` : `<small class="coin">${coins(p)}</small>`}</span></button>`;
        })
        .join(
          '',
        )}</div>${s.r === 'renown' ? `<p>You have <b>${c.renown}</b> renown. Earn it from rivals and beacons on the Burned Field, and in the Pit Ring.</p>` : ''}${G.buyback?.length ? `<h4>Buy back</h4><div class="bb">${G.buyback.map((b, i) => `<button class="it" style="--q:${qc(b.it.q)}" data-a="bback:${i}" data-tip="bb:${i}"><img src="${itemIcon(b.it)}" alt=""></button>`).join('')}</div>` : ''}<div class="row"><button class="btn quiet" data-a="junk">Sell all grey items</button><button class="btn quiet" data-a="qback">Back</button></div>`,
      { c: 'talk' },
    );
  }
  // ---- clicks -------------------------------------------------------------------------------------------------------------------
  do(a, r, el, ev) {
    const m = this.mk,
      c = G.P;
    switch (a) {
      case 'pick':
        this.sel = G.chars.find(x => x.id === r);
        this.drawSel();
        A.play('ui');
        break;
      case 'create':
        this.create();
        A.play('ui');
        break;
      case 'back':
        this.select();
        break;
      case 'del':
        this.drawSel(1);
        break;
      case 'del2': {
        const id = this.sel.id;
        G.chars = G.chars.filter(x => x.id !== id);
        storeAll(G.chars);
        G.net.forget(id);
        storeSet();
        this.sel = null;
        this.select();
        break;
      }
      case 'enter':
        this.goIn(this.sel);
        break;
      case 'mk': {
        const [k, v] = r.split(':');
        if (k === 'race' && m.race !== v) {
          const own = !NAME_PARTS || m.typed;
          m.race = v;
          m.hair = Math.min(m.hair, 5);
          if (!own) m.name = this.rndName();
        } else m[k] = ['race', 'cls', 'set'].includes(k) ? v : +v;
        if (['skin', 'hair', 'hairCol', 'eye', 'feat'].includes(k)) G.dollZoom = k === 'skin' ? 0.3 : 1;
        if (['set', 'cls', 'race'].includes(k)) G.dollZoom = 0;
        A.play('ui');
        this.drawMk();
        break;
      }
      case 'cyc': {
        const [k, d] = r.split(':'),
          n = (k === 'hair' ? RACES[m.race].styles : RACES[m.race].feats).length;
        m[k] = (m[k] + +d + n) % n;
        G.dollZoom = 1;
        A.play('ui');
        this.drawMk();
        break;
      }
      case 'rnd': {
        const f = n => Math.floor(Math.random() * n);
        Object.assign(m, {
          body: f(2),
          skin: f(6),
          hair: f(RACES[m.race].styles.length),
          hairCol: f(8),
          eye: f(6),
          feat: f(RACES[m.race].feats.length),
          height: +(1 + (Math.random() - 0.5) * 0.12).toFixed(2),
          build: +(1 + (Math.random() - 0.5) * 0.16).toFixed(2),
        });
        G.dollZoom = 0.5;
        this.drawMk();
        break;
      }
      case 'nm':
        m.name = this.rndName();
        m.typed = 0;
        $('#nm').value = m.name;
        break;
      case 'make': {
        const n = clean($('#nm').value).trim().replace(/\s+/g, ' ');
        if (n.length < 2) {
          $('#nerr').textContent = 'Give your character a name of at least two letters.';
          return;
        }
        if (G.chars.some(x => x.name.toLowerCase() === n.toLowerCase())) {
          $('#nerr').textContent = 'You already have a character with that name.';
          return;
        }
        const o = { ...m, name: n };
        delete o.lv;
        delete o.set;
        delete o.typed;
        const ch = newChar(o);
        G.chars.push(ch);
        storeAll(G.chars);
        this.mk = null;
        this.sel = ch;
        this.goIn(ch);
        break;
      }
      case 'open': {
        const [w, g] = r.split(':');
        this.open(w, g);
        break;
      }
      case 'close':
        this.close(r);
        break;
      case 'self':
        G.setTarget(G.me);
        break;
      case 'q':
        G.set.q = +r;
        G.set.auto = 0;
        G.quality();
        this.open('menu', undefined, 1);
        break;
      case 'logout':
        if (G.me.combat) {
          this.err('Not while fighting.');
          return;
        }
        G.leave();
        break;
      case 'stuck':
        if (G.me.combat || G.duel) {
          this.err('Not while fighting.');
          return;
        }
        this.close('menu');
        this.fade(() => {
          const z = Math.max(1, G.zone),
            id = ZONES[z].id,
            y = TR.toWorld(id, PLACES[id].yard);
          G.mods.tele(y[0] + 3, y[1] + 3);
        });
        break;
      case 'slot':
        this.slotFly(r, el);
        break;
      case 'uneq':
        L.unequip(r);
        break;
      case 'best':
        L.best();
        break;
      case 'drawn':
        this.drawn = !this.drawn;
        this.stage.drawn = this.drawn;
        break;
      case 'sort':
        L.sort();
        break;
      case 'bag':
        if (this.shop) L.sell(+r);
        else L.equip(+r);
        this.tip('');
        break;
      case 'fe':
        this.fly('');
        L.equip(+r);
        break;
      case 'use':
        G.slot(+r);
        break;
      case 'spec':
        L.setSpec(r);
        this.open('spec', undefined, 1);
        break;
      case 'oath': {
        const [lv, id] = r.split(':');
        L.setOath(+lv, id);
        this.open('spec', undefined, 1);
        break;
      }
      case 'qs':
        this.open('quests', r);
        break;
      case 'trk':
        if (c.quests[r]) c.quests[r].h = c.track.includes(r) ? 1 : 0;
        c.track = c.track.includes(r) ? c.track.filter(x => x !== r) : [...c.track, r].slice(-6);
        this.quests();
        this.open('quests', r);
        break;
      case 'mapq':
        this.open('map', 'show');
        break;
      case 'aban':
        if (el.dataset.sure) {
          L.abandon(r);
          this.qsel = null;
          this.open('quests', undefined, 1);
        } else {
          el.dataset.sure = 1;
          el.textContent = 'Click again to abandon';
        }
        break;
      case 'tm': {
        const s = this.ls;
        if (r === 'real') L.setTm(s, null);
        else if (r === 'hide') L.setTm(s, 'hide');
        else if (el.dataset.try) {
          const K = CLASSES[c.cls],
            ref = r.startsWith('s:')
              ? { sp: r.slice(2) }
              : r.startsWith('p:')
                ? { pv: r.slice(2) }
                : { mat: K.mat, t: +r.slice(K.mat.length) },
            l = lookOf(c);
          l.gear = { ...l.gear, [s]: ref };
          this.stage.look(l, wepOf(c), this.drawn);
          A.play('ui');
        } else L.setTm(s, c.looks[s][r]);
        break;
      }
      case 'travel':
        this.close('map', 1);
        G.travel(r);
        break;
      case 'hearth':
        this.close('map', 1);
        G.hearth();
        break;
      case 'qd':
        this.qdlg(r);
        break;
      case 'qacc':
        if (L.accept(r)) this.back();
        break;
      case 'qfin':
        if (L.turnin(r)) {
          const q = L.quest(r),
            u = G.talkTo?.u;
          const nx = u && QUESTS.find(x => x.pre === q.id && x.by === u.npc && L.canTake(x));
          if (nx) this.qdlg(nx.id);
          else this.back();
        }
        break;
      case 'qback':
        this.shop = null;
        this.redrawBags();
        this.back();
        break;
      case 'shop':
        this.shopOpen(r);
        break;
      case 'buy':
        L.buy(this.shop.l[+r]);
        break;
      case 'bback':
        L.buyBack(+r);
        break;
      case 'junk':
        L.sellJunk();
        break;
      case 'inn': {
        const u = G.talkTo.u;
        G.rest(u.zone, 1);
        A.play('fire', 0.5);
        this.close('talk');
        break;
      }
      case 'sleep':
        this.close('talk');
        this.fade(() => {
          G.sky.t = G.sky.night > 0.5 ? 0.3 : 0.82;
          G.sky.first = true;
          G.me.hp = G.me.maxHp;
        });
        break;
      case 'duel':
        this.close('talk');
        G.startDuel();
        break;
      case 'revive':
        $('#dead').hidden = true;
        this.fade(() => G.revive());
        break;
      case 'item':
        break;
    }
  }
  goIn(c) {
    A.play('quest');
    this.fade(() => G.enter(c));
  }
  inp(k, v, el) {
    const m = this.mk;
    if (k === 'name') {
      m.name = v;
      m.typed = 1;
      $('#nerr').textContent = '';
    } else if (k === 'height' || k === 'build') {
      m[k] = +v;
      G.dollZoom = 0;
      clearTimeout(this.ht);
      this.ht = setTimeout(() => this.mkShow(), 30);
    } else if (k === 'lv') {
      m.lv = +v;
      if (m.set) {
        m.set = '';
      }
      G.dollZoom = 0;
      this.mkShow();
      const a = $('.arm');
      $('b', a).textContent = v;
      $('em', a).textContent = setLook(this.mkLook()[0].gear.chest).name;
      $$('.seg button', a).forEach((b, i) => b.classList.toggle('on', !i));
    } else if (k === 'title') {
      G.P.title = v;
      el.blur();
      L.save();
      G.net.look();
    } else if (k.startsWith('set:')) {
      const q = k.slice(4);
      G.set[q] = typeof v === 'boolean' ? +v : +v;
      A.vol.sfx = G.set.sfx;
      A.vol.music = G.set.music;
      A.setVol();
      storeSet();
    }
  }
  slotFly(s, el) {
    const c = G.P,
      l = c.bag
        .map((it, i) => [it, i])
        .filter(([it]) => it && it.slot === s && L.canWear(c, it))
        .sort((a, b) => score(b[0]) - score(a[0]));
    this.fly(
      `<h4>${SLOT_N[s]}</h4>${l.length ? `<div class="bb">${l.map(([it, i]) => this.itemBtn(it, 'bag:' + i, `data-a="fe:${i}"`)).join('')}</div>` : '<p>Nothing else in your bags fits here.</p>'}<div class="row">${c.eq[s] ? `<button class="btn quiet" data-a="uneq:${s}">Take off</button>` : ''}${SLOTS.includes(s) ? `<button class="btn quiet" data-a="open:looks:${s}">Change look</button>` : ''}</div>`,
      el,
    );
  }
  fly(h, el) {
    $('.fly')?.remove();
    if (!h) return;
    const f = document.createElement('div');
    f.className = 'panel fly';
    f.innerHTML = h;
    $('#wins').append(f);
    const r = el.getBoundingClientRect();
    f.style.left = clamp(r.right + 8, 8, innerWidth - f.offsetWidth - 8) + 'px';
    f.style.top = clamp(r.top, 8, innerHeight - f.offsetHeight - 8) + 'px';
  }
  // ---- tooltips ------------------------------------------------------------------------------------------------------------------------
  tip(h) {
    const t = $('#tip');
    t.hidden = !h;
    if (h) {
      t.innerHTML = h;
      this.placeTip();
    } else this.tipK = null;
  }
  placeTip() {
    const t = $('#tip'),
      w = t.offsetWidth,
      h = t.offsetHeight;
    let x = this.mx + 16,
      y = this.my + 14;
    if (x + w > innerWidth - 6) x = this.mx - w - 12;
    if (y + h > innerHeight - 6) y = Math.max(6, this.my - h - 12);
    t.style.transform = `translate(${Math.max(4, x)}px,${y}px)`;
  }
  tipHtml(k) {
    const [a, ...r] = k.split(':'),
      v = r.join(':'),
      c = G.P;
    switch (a) {
      case 'txt':
        return `<p>${esc(v)}</p>`;
      case 'bag':
        return c?.bag[+v] ? this.itTip(c.bag[+v], 1) : '';
      case 'eq':
        return c.eq[v] ? this.itTip(c.eq[v]) : `<b>${SLOT_N[v]}</b><p>Empty</p>`;
      case 'shop':
        return this.shop?.l[+v] ? this.itTip(this.shop.l[+v], 1, 1) : '';
      case 'bb':
        return G.buyback?.[+v] ? this.itTip(G.buyback[+v].it, 1) + `<p class="coin">${coins(G.buyback[+v].v)}</p>` : '';
      case 'tmp':
        return this.itTip(this.tmps[+v], 1);
      case 'ab':
      case 'bar': {
        const id = a === 'bar' ? c.bar[+v] : v;
        if (!id) return '';
        if (id[0] === '#')
          return `<b>${id === '#potion' ? 'Drink a potion' : 'Eat'}</b><p>${id === '#potion' ? 'Uses the first healing draught in your bags. Once a minute.' : 'Sit and eat to recover health. Not while fighting.'}</p>`;
        const x = G.me.kit.find(q => q.id === id);
        return x ? this.abTip(x, CLASSES[c.cls]) : '';
      }
      case 'mkab': {
        const [cl, id] = r,
          x = CLASSES[cl].ab.find(q => q.id === id) || SPECS[cl].map(s => s.sig).find(q => q.id === id);
        return this.abTip(x, CLASSES[cl], 1);
      }
      case 'buff': {
        const b = G.me.buffs[+v];
        return b ? `<b>${esc(b.n)}</b><p>${this.buffTxt(b)}</p>` : '';
      }
      case 'tb': {
        const b = G.target?.buffs[+v];
        return b ? `<b>${esc(b.n)}</b><p>${this.buffTxt(b)}</p>` : '';
      }
      case 'xp':
        return c.lv >= MAX_LEVEL
          ? '<b>Level 20</b><p>As far as this road goes, for now.</p>'
          : `<b>Experience</b><p>${c.xp} of ${xpNeed(c.lv)} to level ${c.lv + 1}</p>`;
    }
    return '';
  }
  buffTxt(b) {
    const o = [];
    if (b.dps) o.push(`${Math.round(b.dps)} damage each second.`);
    if (b.hps) o.push(`Heals ${Math.round(b.hps)} each second.`);
    if (b.stun) o.push('Stunned.');
    if (b.root) o.push('Cannot move.');
    if (b.slow) o.push(`Moves ${pct(b.slow)} slower.`);
    const M = {
      dmg: 'more damage',
      dr: 'less damage taken',
      haste: 'faster attacks',
      crit: 'more critical chance',
      dodge: 'more dodge',
      speed: 'faster movement',
    };
    for (const k in b.mods || {})
      o.push(k === 'hot' ? `Heals ${pct(b.mods[k])} of health each second.` : `${pct(b.mods[k])} ${M[k] || k}.`);
    if (b.id === 'stealth') o.push('Enemies cannot see you.');
    if (b.id === 'eat') o.push('Recovering health.');
    return o.join(' ') || 'Absorbing damage.';
  }
  abTip(a, K, bare) {
    const T = !bare && G.me?.T,
      d = n => Math.round(T.base * (1 + T.dmg) * n),
      o = [];
    if (T) {
      if (a.t === 'heal' && !a.pct)
        o.push(`Heals about ${Math.round((T.wep * 0.5 + T.prim * 0.55) * a.k * (1 + T.heal))}.`);
      else if (a.t === 'hot')
        o.push(`Heals about ${Math.round((T.wep * 0.5 + T.prim * 0.55) * a.k * (1 + T.heal))} in all.`);
      else if (a.t === 'shield')
        o.push(`Absorbs about ${Math.round(a.pct ? G.me.maxHp * a.pct : (T.wep * 0.5 + T.prim * 0.55) * a.k)}.`);
      else if (a.k) {
        const n = a.ticks || 1;
        o.push(
          `${d(a.k * n)} damage${n > 1 ? ' in all' : ''}${a.fin ? `, plus ${d(a.fin)} for each opening` : ''}${a.dot ? `, then ${d(a.dot)} over ${a.dotdur || a.dur} sec` : ''}.`,
        );
      }
    }
    const c = a.cost && !a.racial ? Math.round(a.cost * (T ? 1 - Math.min(0.5, T.cost) : 1)) : 0;
    return `<b>${a.n}</b>${(a.lv || 1) > (G.P?.lv || 0) && !bare ? `<p class="bad">Learned at level ${a.lv}</p>` : bare && a.lv ? `<p class="dim">Level ${a.lv}</p>` : ''}<div class="two"><span>${c ? c + ' ' + K.res : 'No cost'}</span><span>${a.range ? (a.range <= 6 ? 'Melee range' : a.range + ' m range') : ''}</span></div><div class="two"><span>${a.cast ? +(a.cast / (T ? 1 + T.haste : 1)).toFixed(1) + ' sec cast' : a.t === 'channel' ? 'Channelled' : 'Instant'}</span><span>${a.cd ? +a.cd.toFixed(1) + ' sec cooldown' : ''}</span></div><p class="gold">${a.d}</p>${o.length ? `<p>${o.join(' ')}</p>` : ''}`;
  }
  itTip(it, cmp, buy) {
    const c = G.P,
      cur = cmp && !it.kind && c?.eq[it.slot],
      one = (x, h) => {
        if (x.kind)
          return `<b style="color:${qc(x.q)}">${x.n}</b><p>${x.kind === 'potion' ? `Restores ${x.amt} health at once${CLASSES[G.P.cls].res === 'Mana' ? ', and 20 mana' : ''}. Once a minute.` : x.kind === 'food' ? `Sit and eat to restore at least ${x.amt} health over 15 sec.` : "A hunter's trophy. Any shop will buy it."}</p>${buy ? '' : `<p class="coin">${coins(Math.max(1, x.kind === 'junk' ? x.val : Math.round(x.val * 0.25)))}</p>`}`;
        const S = x.ref && setLook(x.ref);
        return `${h ? `<small>${h}</small>` : ''}<b style="color:${qc(x.q)}">${esc(x.n)}</b><div class="two"><span>${SLOT_N[x.slot]}</span><span>${x.mat ? MATN[x.mat] : x.w ? cap(x.w.replace('great', 'great ').replace('spiritstaff', 'spirit staff')) : ''}</span></div>${x.dmg ? `<p>${x.dmg.toFixed(1)} weapon damage</p>` : ''}${x.ar ? `<p>${x.ar} armour</p>` : ''}${Object.entries(
          x.st,
        )
          .map(([k, v]) => `<p class="good">+${v} ${STAT[k]}</p>`)
          .join(
            '',
          )}<p class="${x.lv > (c?.lv || 1) ? 'bad' : 'dim'}">Level ${x.lv} ${QUAL[x.q].n.toLowerCase()}</p>${S?.sp ? `<p class="gold">Part of the ${S.name} set</p>` : ''}${!L.canWear(c, x) && x.lv <= c.lv ? '<p class="bad">Your class cannot wear this</p>' : ''}${x.ref && !c.looks[x.slot]?.[lookKey(x.ref)] ? '<p class="new">New look for your wardrobe</p>' : ''}${buy ? '' : `<p class="coin">${coins(x.val)}</p>`}`;
      };
    if (!cur || cur === it) return one(it);
    const df = [];
    const all = new Set([...Object.keys(it.st), ...Object.keys(cur.st)]);
    for (const k of all) {
      const q = (it.st[k] || 0) - (cur.st[k] || 0);
      if (q) df.push(`<span class="${q > 0 ? 'good' : 'bad'}">${q > 0 ? '+' : ''}${q} ${STAT[k]}</span>`);
    }
    for (const [k, n] of [
      ['ar', 'armour'],
      ['dmg', 'weapon damage'],
    ]) {
      const q = +((it[k] || 0) - (cur[k] || 0)).toFixed(1);
      if (q) df.push(`<span class="${q > 0 ? 'good' : 'bad'}">${q > 0 ? '+' : ''}${q} ${n}</span>`);
    }
    return `<div class="cmp"><div>${one(it)}<hr><small>If you wear this</small><div class="df">${df.join('') || 'No change'}</div></div><div>${one(cur, 'Wearing now')}</div></div>`;
  }
  // ---- messages -----------------------------------------------------------------------------------------------------------------------------
  link(it) {
    return `<b style="color:${qc(it.q)}">[${esc(it.n)}]</b>${it.count > 1 ? ' ×' + it.count : ''}`;
  }
  say(t, k = '') {
    const l = $('#log');
    if (!l) return;
    const d = document.createElement('div');
    d.className = 'm ' + k;
    d.innerHTML = k === 'loot' ? t : esc(t);
    l.append(d);
    while (l.children.length > 80) l.firstChild.remove();
    l.scrollTop = l.scrollHeight;
    if (k === 'boss') this.warn(t);
  }
  chat(n, s) {
    const l = $('#log'),
      d = document.createElement('div');
    d.className = 'm chat';
    const b = document.createElement('b');
    b.textContent = n + ': ';
    d.append(b, s);
    l.append(d);
    l.scrollTop = l.scrollHeight;
  }
  focusChat() {
    $('#say').focus();
  }
  err(t, ok) {
    const e = $('#err');
    e.textContent = t;
    e.className = ok ? 'ok' : '';
    e.style.animation = 'none';
    void e.offsetWidth;
    e.style.animation = '';
    e.classList.add('go');
  }
  warn(t) {
    const e = $('#warn');
    e.textContent = t;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  banner(a, b) {
    const e = $('#ban');
    $('b', e).textContent = a;
    $('span', e).innerHTML = b;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  zone(z) {
    this.banner(z.n, z.sub);
    $('#mini .zn').textContent = z.n;
    $('#mini').classList.toggle('pvp', !!z.pvp);
  }
  levelUp(lv, l) {
    this.banner('Level ' + lv, l.length ? 'New: ' + l.map(a => a.n).join(', ') : 'You feel stronger');
    this.unit();
    this.xp();
    const d = $('#mb-spec');
    d.classList.toggle('new', (lv >= 5 && !G.P.spec) || oathsDue(G.P).length > 0);
  }
  toast(it) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.style.setProperty('--q', qc(it.q));
    d.innerHTML = `<img src="${itemIcon(it)}" alt=""><span style="color:${qc(it.q)}">${esc(it.n)}${it.count > 1 ? ' ×' + it.count : ''}</span>${!it.kind && L.canWear(G.P, it) && score(it) > score(G.P.eq[it.slot]) + 0.5 ? '<em>Better than yours. Press B.</em>' : ''}`;
    const t = $('#toasts');
    t.append(d);
    while (t.children.length > 4) t.firstChild.remove();
    setTimeout(() => d.remove(), 4600);
  }
  count(n, fn) {
    const e = $('#cnt');
    const go = () => {
      if (n <= 0) {
        e.textContent = '';
        fn();
        return;
      }
      e.textContent = n === 1 ? 'Fight!' : n - 1;
      A.play('ui', 0.8);
      n--;
      C.after(1, go);
    };
    go();
  }
  fade(fn) {
    const f = $('#fade');
    f.classList.add('on');
    G.freeze = 1;
    setTimeout(() => {
      try {
        fn();
      } finally {
        setTimeout(() => {
          f.classList.remove('on');
          G.freeze = 0;
        }, 130);
      }
    }, 330);
  }
  dead(by) {
    const d = $('#dead');
    d.innerHTML = `<h2>You have fallen</h2><p>${by ? esc('Slain by ' + by.n) : 'The world was not kind.'}</p><button class="btn big" data-a="revive">Wake at the shrine</button>`;
    setTimeout(() => {
      if (G.me?.dead) d.hidden = false;
    }, 900);
    this.unit();
  }
  boss(u) {
    this.banner(u.n, 'Legendary beast');
    A.play('horn');
  }
  combat(on) {
    document.body.classList.toggle('fight', on);
  }
  capture(b, k = 0) {
    const e = $('#cap');
    e.hidden = !b;
    if (b) {
      $('b', e).textContent = 'Lighting the ' + b.n;
      $('i', e).style.width = k * 100 + '%';
    }
  }
  ping(u) {
    this.pings = [...(this.pings || []).filter(x => !x.dead && !x.gone), u].slice(-3);
  }
  // ---- frames and bars ----------------------------------------------------------------------------------------------------------------------------
  portrait(u, f) {
    const s = this.stage.portrait(u, f);
    if (u === G.me) $('#me img').src = s;
    return s;
  }
  unit() {
    const m = G.me,
      c = G.P,
      K = CLASSES[c.cls],
      e = $('#me');
    $('.nm', e).textContent = c.name;
    $('.lv', e).textContent = c.lv;
    $('.bar.res i', e).style.background = `linear-gradient(${K.resCol}, color-mix(in srgb, ${K.resCol} 55%, #000))`;
    $('.cps', e).innerHTML =
      c.cls === 'duskblade' ? [0, 1, 2, 3, 4].map(i => `<i class="${i < m.cp ? 'on' : ''}"></i>`).join('') : '';
  }
  target() {
    const t = G.target,
      e = $('#tg');
    e.hidden = !t;
    $$('#abar .use').length;
    if (!t) return;
    $('.nm', e).textContent = t.n;
    const foe = U.hostile(t) || t.kind === 'mob';
    e.className =
      'uf ' +
      (t.boss ? 'boss ' : t.m?.tough ? 'elite ' : '') +
      (foe ? (t.passive || t.neutral ? 'neu' : 'foe') : 'fri');
    const l = $('.lv', e);
    l.textContent = t.lv >= G.P.lv + 8 ? '??' : t.lv;
    l.className = 'lv ' + (foe ? this.qcol(t.lv) : '');
    $('.pt img', e).src = this.stage.portrait(t);
    this.tgB = '';
  }
  buffs() {
    const m = G.me;
    $('#buffs').innerHTML = m.buffs
      .map(
        (b, i) =>
          `<div class="bf ${b.bad ? 'bad' : ''}" data-tip="buff:${i}"><img src="${abIcon({ ico: b.ico || 'star', col: b.col })}" alt=""><span></span></div>`,
      )
      .join('');
  }
  xp() {
    const c = G.P,
      n = xpNeed(c.lv),
      k = c.lv >= MAX_LEVEL ? 1 : c.xp / n;
    $('#xp i').style.width = k * 100 + '%';
    $('#xp span').textContent = c.lv >= MAX_LEVEL ? 'Level 20' : `${c.xp} / ${n}`;
    const up = c.bag.some(it => it && !it.kind && L.canWear(c, it) && score(it) > score(c.eq[it.slot]) + 0.5);
    $('#mb-bags').classList.toggle('new', up);
    $('#mb-spec').classList.toggle('new', (c.lv >= 5 && !c.spec) || oathsDue(c).length > 0);
  }
  bar(re) {
    if (!re || !G.P?.bar) return;
    $('#abar').innerHTML = G.P.bar
      .map((id, i) => {
        const p = id?.[0] === '#',
          a = id && !p && G.me.kit.find(x => x.id === id),
          lk = a && (a.lv || 1) > G.P.lv;
        return `<button class="ab ${id ? '' : 'mt'} ${lk ? 'lk' : ''}" data-slot="${i}" data-a="use:${i}" data-tip="bar:${i}" ${id ? `draggable="true" data-d="bar:${i}"` : ''}>${id ? `<img draggable="false" src="${p ? itemIcon({ kind: id.slice(1), ico: id.slice(1), bg: id === '#potion' ? '#8a2a2a' : '#6a5a2a', fg: id === '#potion' ? '#ff7a6a' : '#e8b868' }) : abIcon(a)}" alt="">` : ''}<canvas width="52" height="52"></canvas><span class="k">${KEYL[i]}</span>${lk ? `<span class="n">${a.lv}</span>` : p ? '<span class="c"></span>' : ''}<b></b></button>`;
      })
      .join('');
    this.sl = $$('#abar .ab').map(e => ({ e, g: $('canvas', e).getContext('2d'), t: $('b', e), c: $('.c', e), k: -1 }));
  }
  flashSlot(i) {
    const e = this.sl?.[i]?.e;
    if (!e) return;
    e.classList.remove('hit');
    void e.offsetWidth;
    e.classList.add('hit');
  }
  quests() {
    const c = G.P,
      A0 = c.track.filter(id => c.quests[id]);
    $('#track').innerHTML = A0.length
      ? `<h3>Quests</h3>` +
        A0.map(id => {
          const q = L.quest(id),
            g = L.goalOf(q);
          return `<button data-a="open:quests:${id}"><b class="${g.ready ? 'q' : ''}">${q.n}</b><span>${g.ready && !q.goal.talk ? 'Return to ' + (q.bounty ? 'a bounty board' : L.NPCN[L.ender(q)][1]) : g.label + (g.need ? `: ${g.have}/${g.need}` : '')}</span></button>`;
        }).join('')
      : '';
    if (this.isOpen('quests')) this.open('quests', undefined, 1);
    this.want = {};
    for (const id in c.quests) {
      const q = L.quest(id),
        g = L.goalOf(q),
        k = (q.goal.kill || q.goal.drop)?.[0];
      if (k && !g.ready) this.want[k] = `${g.have}/${g.need}`;
    }
    this.mk0 = {};
    for (const n of NPCS) this.mk0[n[0]] = L.mark(n[0]);
    this.boardQ = L.turnins('board').some(q => L.goalOf(q).ready);
    this.ar = null;
  }
  float(u, s, col, big) {
    if (this.fl.length > 60) this.fl.shift();
    const me = u === G.me;
    const n = this.fl.filter(f => f.u === u && f.t < 0.5).length;
    this.fl.push({
      u,
      s: String(s),
      col,
      big,
      t: 0,
      x: (me ? -30 : 0) + (Math.random() - 0.5) * 46,
      y: n * 17,
      p: u.pos.clone(),
      h: u.height || 1.8,
      me,
    });
  }
  // ---- every frame ----------------------------------------------------------------------------------------------------------------------------------------
  frame(dt) {
    this.stage.frame(dt);
    if (G.mode !== 'play') return;
    const m = G.me,
      c = G.P,
      K = CLASSES[c.cls];
    const setBar = (el, k, t, sh) => {
      $('i', el).style.width = clamp(k) * 100 + '%';
      const u = $('u', el);
      if (u) u.style.width = clamp(sh || 0) * 100 + '%';
      const s = $('span', el);
      if (s && s.textContent !== t) s.textContent = t;
    };
    setBar($('#me .hp'), m.hp / m.maxHp, `${Math.ceil(Math.max(0, m.hp))} / ${m.maxHp}`, m.shield / m.maxHp);
    setBar($('#me .res'), m.res / 100, `${Math.floor(m.res)} ${K.res}`);
    const t = G.target;
    if (t && !t.gone) {
      setBar($('#tg .hp'), t.hp / t.maxHp, t.dead ? 'Dead' : `${Math.ceil(t.hp)} / ${t.maxHp}`, t.shield / t.maxHp);
      const cs = $('#tg .cs'),
        q = t.cast;
      cs.style.visibility = q && q.n ? 'visible' : 'hidden';
      if (q?.n) setBar(cs, 1 - q.t / q.d, q.n);
      const b = t.buffs.map(x => x.id).join();
      if (b !== this.tgB) {
        this.tgB = b;
        $('#tg .tb').innerHTML = t.buffs
          .slice(0, 8)
          .map(
            (x, i) =>
              `<div class="bf ${x.bad ? 'bad' : ''}" data-tip="tb:${i}"><img src="${abIcon({ ico: x.ico || 'star', col: x.col })}" alt=""></div>`,
          )
          .join('');
      }
    }
    const p = G.pets[0];
    $('#pet').hidden = !p;
    if (p) {
      $('#pet .nm').textContent = p.n;
      setBar($('#pet .hp'), p.hp / p.maxHp);
    }
    const cb = $('#cast'),
      q = m.cast;
    cb.hidden = !q;
    if (q) {
      $('i', cb).style.width = clamp(q.ch ? q.t / q.d : 1 - q.t / q.d) * 100 + '%';
      const s = $('span', cb),
        tx = `${q.n}  ${Math.max(0, q.t).toFixed(1)}`;
      s.textContent = tx;
    }
    $$('#buffs span').forEach((s, i) => {
      const b = m.buffs[i];
      if (b) s.textContent = b.t > 599 ? '' : time(b.t);
    });
    m.hurt = Math.max(0, (m.hurt || 0) - dt * 2.5);
    $('#hurt').style.opacity = Math.max(
      m.hurt * 0.5,
      m.hp < m.maxHp * 0.3 && !m.dead ? 0.45 + Math.sin(G.time * 5) * 0.15 : 0,
    );
    if ((this.bt = (this.bt || 0) - dt) < 0) {
      this.bt = 0.05;
      this.slots();
    }
    if ((this.mm -= dt) < 0) {
      this.mm = 0.06;
      this.mini();
    }
    if ((this.nt = (this.nt || 0) - dt) < 0) {
      this.nt = 0.15;
      const n = G.near(),
        e = $('#near');
      e.hidden = !n || !!m.cast;
      if (n) {
        const tx = n.dead
          ? 'Loot'
          : n.pos
            ? 'Talk to ' + n.n
            : n.kind === 'way'
              ? 'Use waystone'
              : n.kind === 'board'
                ? 'Read bounty board'
                : OBJ[n.id].v + ' ' + n.n.toLowerCase();
        if (e.dataset.t !== tx) {
          e.dataset.t = tx;
          e.innerHTML = `<kbd>F</kbd>${esc(tx)}`;
        }
      }
      const h = G.sky.t * 24,
        hh = Math.floor(h),
        mi = Math.floor(((h % 1) * 60) / 10) * 10;
      $('#mini .ck').textContent =
        `${hh}:${String(mi).padStart(2, '0')}` +
        (G.set.fps ? `  ${Math.round(G.fps)} fps` : '') +
        (G.net.count() ? `  ${G.net.count() + 1} here` : '');
      if (this.isOpen('map') && (this.mpT = (this.mpT || 0) + 1) % 7 === 0) {
        const y = $('#w-map .yo');
        if (y) {
          y.style.left = (m.pos.x + 720) / 14.4 + '%';
          y.style.top = (m.pos.z + 720) / 14.4 + '%';
          y.style.transform = `translate(-50%,-50%) rotate(${180 - m.ry * 57.3}deg)`;
        }
      }
      this.hover();
    }
    this.over(dt);
  }
  hover() {
    const el = document.elementFromPoint(G.mouse.x, G.mouse.y);
    if (!el || el.id !== 'view' || G.mouse.l || G.mouse.r) {
      this.hv = null;
      if (el?.id === 'view') document.body.dataset.cur = '';
      return;
    }
    const u = G.mods.pick(G.mouse.x, G.mouse.y);
    this.hv = u;
    document.body.dataset.cur = !u
      ? ''
      : !u.pos
        ? 'use'
        : u.dead
          ? 'loot'
          : U.hostile(u)
            ? 'atk'
            : u.kind === 'npc'
              ? 'talk'
              : '';
  }
  slots() {
    const m = G.me,
      c = G.P,
      t = G.target;
    this.sl?.forEach((s, i) => {
      const id = c.bar[i];
      if (!id) return;
      let k = 0,
        txt = '',
        cl = '';
      if (id[0] === '#') {
        const n = L.countItem(c, id.slice(1));
        if (s.c && s.c.textContent !== String(n)) s.c.textContent = n;
        s.e.classList.toggle('un', !n);
        const l = id === '#potion' ? (c.potT || 0) - G.time : 0;
        if (l > 0) {
          k = l / 60;
          txt = time(l);
        }
      } else {
        const a = m.kit.find(x => x.id === id);
        if (!a) return;
        if ((a.lv || 1) > c.lv) return;
        const l = C.cdLeft(a);
        if (l > m.gcd) {
          k = l / a.cd;
          txt = time(l);
        } else if (m.gcd > 0) k = m.gcd / m.gcdD;
        cl =
          C.costOf(a) > m.res
            ? 'poor'
            : t && C.needsFoe(a) && U.attackable(t) && (C.gap(t) > (a.range || 5) || (a.min && C.gap(t) < a.min))
              ? 'far'
              : '';
        if (s.cl !== cl) {
          s.cl = cl;
          s.e.classList.toggle('poor', cl === 'poor');
          s.e.classList.toggle('far', cl === 'far');
        }
        const act = m.cast?.a?.id === id;
        if (act !== s.act) {
          s.act = act;
          s.e.classList.toggle('act', act);
        }
      }
      if (Math.abs(k - s.k) > 0.003 || (k === 0 && s.k !== 0)) {
        s.k = k;
        const g = s.g;
        g.clearRect(0, 0, 52, 52);
        if (k > 0) {
          g.fillStyle = 'rgba(0,0,0,.68)';
          g.beginPath();
          g.moveTo(26, 26);
          g.arc(26, 26, 40, -Math.PI / 2 + (1 - k) * TAU, -Math.PI / 2 + TAU);
          g.fill();
        }
      }
      if (s.tx !== txt) {
        s.tx = txt;
        s.t.textContent = txt;
      }
    });
  }
  mini() {
    const g = $('#mini canvas').getContext('2d'),
      m = G.me,
      R = 180,
      RG = 95,
      k = R / RG,
      N = TR.mapCanvas.width,
      px = ((m.pos.x + 720) / 1440) * N,
      pz = ((m.pos.z + 720) / 1440) * N,
      s = (RG / 1440) * N;
    g.save();
    g.clearRect(0, 0, 360, 360);
    g.beginPath();
    g.arc(R, R, R - 4, 0, TAU);
    g.clip();
    g.fillStyle = '#2a2620';
    g.fillRect(0, 0, 360, 360);
    g.imageSmoothingEnabled = true;
    g.drawImage(TR.mapCanvas, px - s, pz - s, s * 2, s * 2, 0, 0, 360, 360);
    const at = (x, z) => [R + (x - m.pos.x) * k, R + (z - m.pos.z) * k];
    if (!this.ar || (this.arT = (this.arT || 0) - 1) < 0) {
      this.ar = this.areas();
      this.arT = 20;
    }
    let nb = null,
      nd = 1e9;
    for (const a of this.ar) {
      let b = null,
        bd = 1e9;
      for (const q of a.s) {
        const d = dist2(q[0], q[1], m.pos.x, m.pos.z) - q[2];
        if (d < bd) {
          bd = d;
          b = q;
        }
        if (!a.ready) {
          const [x, y] = at(q[0], q[1]);
          g.fillStyle = 'rgba(90,170,255,.22)';
          g.strokeStyle = 'rgba(150,205,255,.8)';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x, y, q[2] * k, 0, TAU);
          g.fill();
          g.stroke();
        }
      }
      if (b && bd > RG - b[2] * 0) {
        const an = Math.atan2(b[1] - m.pos.z, b[0] - m.pos.x);
        g.save();
        g.translate(R + Math.cos(an) * (R - 24), R + Math.sin(an) * (R - 24));
        g.rotate(an);
        g.fillStyle = a.ready ? '#ffd23a' : '#8fc8ff';
        g.strokeStyle = '#1a1208';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(15, 0);
        g.lineTo(-8, 10);
        g.lineTo(-3, 0);
        g.lineTo(-8, -10);
        g.closePath();
        g.stroke();
        g.fill();
        g.restore();
      }
      if (bd < nd) {
        nd = bd;
        nb = b;
      }
    }
    void nb;
    const dot = (x, z, c, r = 5) => {
        const [a, b] = at(x, z);
        g.fillStyle = '#120c06';
        g.beginPath();
        g.arc(a, b, r + 1.5, 0, TAU);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.arc(a, b, r, 0, TAU);
        g.fill();
      },
      tx = (x, z, s0, c) => {
        const [a, b] = at(x, z);
        g.font = '700 30px "Alegreya Sans"';
        g.textAlign = 'center';
        g.lineWidth = 6;
        g.strokeStyle = '#1a1208';
        g.strokeText(s0, a, b + 10);
        g.fillStyle = c;
        g.fillText(s0, a, b + 10);
      };
    for (const o of G.objs)
      if (dist2(o.x, o.z, m.pos.x, m.pos.z) < RG * 1.05) {
        if (o.kind === 'way') dot(o.x, o.z, '#8fe8ff', 7);
        else if (o.kind === 'board') {
          if (this.boardQ) tx(o.x, o.z, '?', '#ffd23a');
          else dot(o.x, o.z, '#d8a860', 6);
        } else if (o.kind === 'beacon') dot(o.x, o.z, ['#c8c0b8', '#ffd060', '#ff4a3a'][o.own], 8);
        else if (o.kind === 'obj' && !o.off && G.wants(o)) dot(o.x, o.z, '#8fc8ff', 5);
      }
    for (const u of G.units) {
      if (u === m || u.hidden || (u.dist ?? 999) > RG * 1.05) continue;
      if (u.kind === 'npc') {
        const q = this.mk0?.[u.npc];
        if (q === '!' || q === '?') tx(u.pos.x, u.pos.z, q, '#ffd23a');
        else if (q === 'g?') tx(u.pos.x, u.pos.z, '?', '#a8a8a8');
        else if (!/guard|folk|done/.test(u.role)) dot(u.pos.x, u.pos.z, '#8fe070', 4);
      } else if (u.kind === 'rival' && !u.dead) dot(u.pos.x, u.pos.z, '#ff4a3a', 6);
      else if (u.kind === 'peer') dot(u.pos.x, u.pos.z, '#6ab8ff', 6);
      else if (u.kind === 'mob' && !u.dead && (u.hate.has(m) || u.stir || u.boss))
        dot(u.pos.x, u.pos.z, u.stir ? '#ff9a3a' : '#ff4a3a', u.boss || u.stir ? 8 : 5);
    }
    g.save();
    g.translate(R, R);
    g.rotate(Math.PI - m.ry);
    g.fillStyle = '#fff4d0';
    g.strokeStyle = '#1a1208';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(10, 11);
    g.lineTo(0, 5);
    g.lineTo(-10, 11);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
    g.restore();
  }
  proj(x, y, z) {
    const v = this.v.set(x, y, z).project(G.cam);
    if (v.z > 1) return null;
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  }
  over(dt) {
    // names, quest marks, speech and combat numbers
    const g = this.g,
      m = G.me,
      W = innerWidth,
      H = innerHeight,
      cp = G.cam.position;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
    const txt = (s, x, y, f, c, w = 3) => {
      g.font = f;
      g.lineWidth = w;
      g.strokeStyle = 'rgba(10,6,2,.85)';
      g.strokeText(s, x, y);
      g.fillStyle = c;
      g.fillText(s, x, y);
    };
    const FN = '"Alegreya Sans", sans-serif';
    const l = [];
    for (const u of G.units) {
      if (!u.model || u.hidden || u.dist > 46) continue;
      if (u === m && !(u.bubble && u.bubble.u > G.time)) continue;
      if (u.dead && !u.lootable) continue;
      l.push(u);
    }
    l.sort((a, b) => (b.dist || 0) - (a.dist || 0));
    for (const u of l) {
      const top = u.dead ? 0.9 : (u.height || 1.8) + (u.stealthy ? 0 : 0.28),
        P = this.proj(u.pos.x, u.pos.y + top + (u === m && m.mount ? 0.9 : 0), u.pos.z);
      if (!P || P[0] < -80 || P[0] > W + 80 || P[1] < -40 || P[1] > H + 40) continue;
      if ((u.losT = (u.losT || 0) - dt) < 0) {
        u.losT = 0.25 + Math.random() * 0.15;
        const d = Math.hypot(cp.x - u.pos.x, cp.z - u.pos.z);
        u.los = d < 3 || !TR.lineBlocked(cp.x, cp.z, u.pos.x, u.pos.z, cp.y, u.pos.y + top);
      }
      if (!u.los && u !== m) continue;
      let [x, y] = P;
      x = Math.round(x);
      y = Math.round(y);
      const a = clamp((46 - u.dist) / 10);
      g.globalAlpha = u === m ? 1 : a;
      const foe = u.kind === 'mob' || u.kind === 'rival' || (u.kind === 'peer' && u.pvp),
        T = u === G.target,
        hv = this.hv === u;
      if (u.dead) {
        const b = Math.sin(G.time * 4) * 2;
        g.font = '700 15px ' + FN;
        txt('✦', x, y + b, '700 20px ' + FN, '#ffe08a');
        g.globalAlpha = 1;
        continue;
      }
      if (u !== m) {
        if (foe) {
          const hurt = u.hp < u.maxHp,
            show = (G.set.names && (u.dist < 26 || T || hv)) || T || hurt;
          if (show && (!u.passive || hurt || T || hv || u.dist < 15)) {
            const col = u.kind !== 'mob' ? '#ff6a5a' : u.passive ? '#f0e8a0' : u.neutral ? '#ffd84a' : '#ff5a48',
              w = T ? 104 : 82,
              bh = T ? 9 : 7;
            if (hurt || T || u.hate.size) {
              g.fillStyle = 'rgba(8,5,2,.8)';
              g.fillRect(x - w / 2 - 1.5, y - bh - 1.5, w + 3, bh + 3);
              g.fillStyle = col === '#f0e8a0' ? '#a8a040' : col === '#ffd84a' ? '#c89a20' : '#c02a1e';
              g.fillRect(x - w / 2, y - bh, w * clamp(u.hp / u.maxHp), bh);
              g.fillStyle = 'rgba(255,255,255,.2)';
              g.fillRect(x - w / 2, y - bh, w * clamp(u.hp / u.maxHp), bh * 0.4);
              if (T) {
                g.strokeStyle = '#ffe8b0';
                g.lineWidth = 1.5;
                g.strokeRect(x - w / 2 - 2, y - bh - 2, w + 4, bh + 4);
              }
              if (u.cast?.n) {
                g.fillStyle = 'rgba(8,5,2,.8)';
                g.fillRect(x - w / 2 - 1, y + 3, w + 2, 6);
                g.fillStyle = '#ffc040';
                g.fillRect(x - w / 2, y + 4, w * clamp(1 - u.cast.t / u.cast.d), 4);
              }
              y -= bh + 5;
            }
            txt(`${u.boss ? '♛ ' : ''}${u.n}`, x, y - 2, `600 ${T ? 15 : 13.5}px ${FN}`, col);
            const wq = this.want?.[u.mob];
            if (wq) txt(wq, x, y - 17, '700 14px ' + FN, '#8fc8ff');
            else if (u.title && (T || hv || u.stir)) txt(u.title, x, y - 17, `500 12px ${FN}`, '#e8d8b8');
          }
        } else if (u.kind === 'npc') {
          const q = this.mk0?.[u.npc];
          if (G.set.names || T || hv || q) {
            txt(u.n, x, y - (u.title ? 13 : 2), '600 14px ' + FN, '#a8ec80');
            if (u.title && u.dist < 24) txt(`${u.title}`, x, y, '500 12px ' + FN, '#d8ecc8');
          }
          if (q) {
            const s = clamp(1.25 - u.dist / 60, 0.6, 1.2),
              by = y - 26 + Math.sin(G.time * 2.4) * 2;
            txt(
              q.slice(-1),
              x,
              by,
              `700 ${Math.round(46 * s)}px Almendra, serif`,
              q[0] === 'g' ? '#a8a8a8' : '#ffcf2a',
              6,
            );
          }
        } else if (u.kind === 'pet') {
          if (T || hv || u.dist < 14) txt(u.n, x, y - 2, '500 12.5px ' + FN, '#9fe8d8');
        } else txt(u.n, x, y - 2, '600 14px ' + FN, u.kind === 'peer' ? '#8fc8ff' : '#fff');
      }
      if (u.bubble && u.bubble.u > G.time) {
        g.font = '500 14px ' + FN;
        const ws = u.bubble.t.split(' '),
          ln = [''];
        for (const w of ws) {
          if (g.measureText(ln[ln.length - 1] + ' ' + w).width > 210) ln.push(w);
          else ln[ln.length - 1] += (ln[ln.length - 1] ? ' ' : '') + w;
        }
        const bw = Math.max(...ln.map(s => g.measureText(s).width)) + 22,
          bh = ln.length * 17 + 14,
          by = y - 30 - bh;
        g.fillStyle = 'rgba(250,240,214,.95)';
        g.strokeStyle = 'rgba(60,36,14,.9)';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(x - bw / 2, by, bw, bh, 9);
        g.fill();
        g.stroke();
        g.fillStyle = '#2a1a0c';
        ln.forEach((s, i) => g.fillText(s, x, by + 20 + i * 17));
      }
      g.globalAlpha = 1;
    }
    for (const o of G.objs) {
      if (o.kind !== 'board' && o.kind !== 'way' && this.hv !== o) continue;
      const d = dist2(o.x, o.z, m.pos.x, m.pos.z);
      if (d > (this.hv === o ? 60 : 16)) continue;
      const P = this.proj(o.x, o.y + (o.kind === 'way' ? 5.2 : o.kind === 'board' ? 3 : 2.4), o.z);
      if (P) {
        txt(o.n, P[0], P[1], '600 14px ' + FN, '#ffe8b0');
        if (o.kind === 'board' && this.boardQ) txt('?', P[0], P[1] - 18, '700 40px Almendra, serif', '#ffcf2a', 6);
      }
    }
    for (let i = this.fl.length - 1; i >= 0; i--) {
      const f = this.fl[i];
      f.t += dt;
      const L0 = f.big ? 1.5 : 1.15;
      if (f.t > L0) {
        this.fl.splice(i, 1);
        continue;
      }
      if (!f.u.gone && !f.u.dead) f.p.copy(f.u.pos);
      const P = this.proj(f.p.x, f.p.y + f.h * (f.me ? 0.75 : 0.95), f.p.z);
      if (!P) continue;
      const k = f.t / L0,
        s = f.big ? 1 + Math.max(0, 0.55 - f.t * 3.2) : 1 + Math.max(0, 0.25 - f.t * 2);
      g.globalAlpha = clamp((1 - k) * 2.4);
      const xp = f.s.endsWith('XP');
      txt(
        f.s,
        P[0] + f.x,
        P[1] - f.y - 12 - (f.me && !xp ? -k * 52 : k * 66),
        `700 ${Math.round((f.big ? 34 : xp ? 19 : f.me ? 20 : 23) * s)}px ${FN}`,
        f.col,
        4,
      );
    }
    g.globalAlpha = 1;
  }
}
