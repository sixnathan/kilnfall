/* PICTURES. O stops the world and lets go of the mouse: drag a box and that piece of the picture is saved and copied, click for all of it, O or Esc to leave it.
   Cmd+Shift (or Win+Shift) begins the computer's own screenshot keys, whose cross could not move while the game held the mouse. So those stop the world and let go as well, with
   nothing drawn over the picture, until the next click or key. */
const MODIFIER = /^(Shift|Meta|Control|Alt|OS)/;

/** cv: the game's canvas. draw: paint it afresh. halt: forget whatever is held down. */
export function snapper(cv, draw, halt) {
  const veil = document.createElement('div'), box = document.createElement('div'); veil.id = 'snap'; veil.append(box); document.body.append(veil);
  let mode = null, from = null, locked = false; // mode: null, 'own' (O) or 'theirs' (the computer's keys)

  const open = m => { mode = m; from = null; locked = !!document.pointerLockElement; halt(); document.exitPointerLock?.(); box.style.display = 'none'; veil.className = m; };
  const close = () => { mode = from = null; veil.className = ''; if (locked) try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {} };

  const area = e => ({ x: Math.min(from.x, e.clientX), y: Math.min(from.y, e.clientY), w: Math.abs(e.clientX - from.x), h: Math.abs(e.clientY - from.y) });
  const small = a => a.w < 5 && a.h < 5; // a click, not a box

  /** Cut on whole art pixels, and as large as they are on the screen, so it stays sharp. */
  function take(a) {
    const css = parseFloat(cv.style.width) / cv.width, scale = Math.max(1, Math.round(css * (devicePixelRatio || 1))), cut = (v, max) => Math.min(max, Math.max(0, v));
    const right = Math.min(cv.width, Math.ceil(innerWidth / css)), bottom = Math.min(cv.height, Math.ceil(innerHeight / css)); // the canvas runs a little past the window
    const x = cut(Math.floor(a.x / css), right - 1), y = cut(Math.floor(a.y / css), bottom - 1), w = cut(Math.ceil((a.x + a.w) / css), right) - x, h = cut(Math.ceil((a.y + a.h) / css), bottom) - y;
    const out = document.createElement('canvas'); out.width = w * scale; out.height = h * scale; const c = out.getContext('2d'); c.imageSmoothingEnabled = false;
    draw(); c.drawImage(cv, x, y, w, h, 0, 0, out.width, out.height); // at once: the canvas is only sure to hold its picture until the browser has shown it
    const png = new Promise((ok, no) => out.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/png'));
    png.then(b => { const l = document.createElement('a'), d = new Date(), p = n => String(n).padStart(2, '0'); l.href = URL.createObjectURL(b); l.download = `kilnfall-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 10000); }).catch(() => {});
    try { navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).catch(() => {}); } catch {} // some browsers have no such clipboard: the file is saved all the same
    veil.animate([{ background: '#fff0d9' }, { background: '#fff0d900' }], 220);
  }

  // on the way down to the game, so that it hears nothing while it stands still
  addEventListener('keydown', e => {
    if (!mode) { if (e.metaKey && e.shiftKey) open('theirs'); else if (e.code === 'KeyO' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { open('own'); e.stopImmediatePropagation(); } return; }
    if (mode === 'theirs' && !e.repeat && !e.metaKey && !e.ctrlKey && !MODIFIER.test(e.code)) { close(); if (e.code === 'KeyO' || e.code === 'Escape') e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); if (mode === 'own' && !e.repeat && !e.metaKey && !e.ctrlKey && (e.code === 'KeyO' || e.code === 'Escape')) close();
  }, true);
  veil.addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'theirs') return; if (e.button !== 0) return close(); from = { x: e.clientX, y: e.clientY }; try { veil.setPointerCapture(e.pointerId); } catch {} });
  veil.addEventListener('pointermove', e => { if (!from) return; const a = area(e); box.style.cssText = small(a) ? 'display:none' : `left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px`; });
  veil.addEventListener('pointerup', e => { if (mode === 'theirs') return close(); if (!from) return; const a = area(e); take(small(a) ? { x: 0, y: 0, w: innerWidth, h: innerHeight } : a); close(); });
  veil.addEventListener('pointercancel', () => { from = null; box.style.display = 'none'; });
  return { get on() { return !!mode; } };
}
