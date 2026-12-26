// Levels one character after another from 1 to 20 by questing, and records how each death happened.
// Progress is in window.LEVELLING; it ends with `end: true`.
export async function level(list, until = 20) {
  await import('/tests/browser/fast-timers.js');
  while (!['select', 'create'].includes(window.BF?.mode)) await new Promise(r => setTimeout(r, 400));
  const G = window.BF,
    T = await import('/tests/browser/driver.js'),
    out = (window.LEVELLING = { runs: {}, deaths: [] });
  G.R.setAnimationLoop(null);
  // Nothing is drawn during a run, so bodies need not be posed. This makes it several times faster.
  for (const [file, type] of [
    ['models', 'Char'],
    ['creatures', 'Beast'],
  ])
    (await import(`/js/${file}.js`))[type].prototype.update = () => {};
  const die = G.die;
  G.die = by => {
    const m = G.me,
      foes = G.units.filter(u => u.hate?.has(m) && !u.dead);
    out.deaths.push([
      G.P.cls,
      G.P.lv,
      by ? `${by.n} ${by.lv}` : 'world',
      foes.length,
      foes.map(u => u.lv).join(),
      T.S.began,
    ]);
    die(by);
  };
  const started = Date.now();
  out.now = () => {
    const s = T.state();
    return {
      cls: G.P.cls,
      lv: s.lv,
      quests: s.done,
      hours: +(s.clock / 60).toFixed(1),
      deaths: s.deaths,
      minutesAtLevel: Object.values(s.lvAt).join(),
      seconds: Math.round((Date.now() - started) / 1000),
      stuck: s.stuck,
      errors: s.errs,
      notes: T.log.filter(x => !/DIED|near\(|unreachable|spec/.test(x)).slice(-12),
    };
  };
  (async () => {
    for (const [race, cls, spec = 0] of list) {
      Object.assign(T.S, { deaths: 0, t0: 0, kills: {}, lv: {}, stuck: [], by: {}, used: {} });
      Object.assign(T.S, { bounties: 0, skip: new Set(), travel: 0, read: 0, kc: 0 });
      T.log.length = 0;
      await T.make(race, cls, 'L' + cls.slice(0, 6), spec);
      try {
        await T.run(4000, until);
        out.runs[cls + spec] = { ...out.now(), used: T.S.used };
      } catch (e) {
        out.runs[cls + spec] = { ...out.now(), failed: e.stack };
      }
    }
    out.end = true;
  })();
  return 'started';
}
