// Entry point: checks for WebGL 2, runs the loading screen and starts the game.
const $ = id => document.getElementById(id),
  tales = [
    'Six peoples burned their flags, and the war was over.',
    'The giants had been lying there long before anyone thought to fight over them.',
    'Beasts that sleep beside a giant wake up warm, and larger than they were.',
    'Seek out the bounty board in every town. Somebody always needs something hunted.',
    'On the Burned Field nobody is your enemy until they decide to be.',
  ];
let ti = 0;
const tt = setInterval(() => {
  ti = (ti + 1) % tales.length;
  $('tale').textContent = tales[ti];
}, 4200);
const report = (k, t) => {
  $('lbar').style.width = Math.round(k * 100) + '%';
  if (t) $('lsay').textContent = t;
};
const fail = (h, t) => {
  clearInterval(tt);
  $('tale').textContent = h;
  $('lsay').textContent = t;
  $('load').classList.add('bad');
};
async function start(data) {
  try {
    if (!document.createElement('canvas').getContext('webgl2')) {
      fail(
        'This browser cannot draw the world.',
        'Bannerfall needs WebGL 2. Try a current version of Chrome, Edge or Firefox on a desktop computer, with hardware acceleration on.',
      );
      return;
    }
    report(0.03);
    const game = await import('./game.js');
    await game.boot(report);
    clearInterval(tt);
    $('load').classList.add('done');
    setTimeout(() => $('load').remove(), 900);
    // Hosts with hot reload keep the current character across an update; elsewhere this does nothing.
    const G = window.BF;
    try {
      window.claude?.hot?.snapshot(() => {
        if (G.P) G.mods.L.save(1);
        return { id: G.P?.id };
      });
    } catch {}
    if (data?.id) {
      const c = G.chars.find(x => x.id === data.id);
      if (c) G.enter(c);
    }
  } catch (e) {
    console.error(e);
    fail(
      'Something went wrong while building the world.',
      'Reload the page to try again. If it keeps happening, check your connection. (' + (e?.message || e) + ')',
    );
  }
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data ?? {});
