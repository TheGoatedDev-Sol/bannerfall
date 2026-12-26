// Background tabs get one timer a second; messages are not slowed, so short waits go through a channel instead.
const st = window.setTimeout.bind(window),
  ch = new MessageChannel(),
  q = [];
ch.port1.onmessage = () => q.shift()?.();
window.setTimeout = (f, t = 0, ...a) =>
  typeof f === 'function' && t <= 20 ? (q.push(() => f(...a)), ch.port2.postMessage(0), 0) : st(f, t, ...a);
