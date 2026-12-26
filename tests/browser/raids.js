// Runs whole raids for several classes at several places
export async function go(list, classes, n = 1) {
  window.ERR = [];
  addEventListener('error', e => window.ERR.push(e.message));
  await import('/tests/browser/fast-timers.js');
  for (let i = 0; i < 90 && !['select', 'create'].includes(window.BF?.mode); i++)
    await new Promise(r => setTimeout(r, 400));
  window.BF.R.setAnimationLoop(null);
  const T = await import('/tests/browser/driver.js');
  window.RR = [];
  (async () => {
    for (const [k, L] of list)
      for (const c of classes) {
        try {
          window.RR.push(await T.raid(c, k, L, 0, n));
        } catch (e) {
          window.RR.push(c + k + ' ERR ' + e.stack.slice(0, 300));
        }
      }
    window.RR.push('END');
  })();
  return 'started';
}
