import * as T from 'three';
import { V, C, mat, facet, clamp, rnd } from './util.js';
import { floor } from './land.js';
class Pool {
  constructor(scene, geo, m, n, grav, bounce) { this.n = n; this.i = 0; this.grav = grav; this.bounce = bounce; this.m = new T.InstancedMesh(facet(geo), m, n); this.m.frustumCulled = false; this.o = new T.Object3D(); this.c = new T.Color(); scene.add(this.m);
    this.a = Array.from({ length: n }, () => ({ p: V(), v: V(), r: V(), t: 0, d: 1, s: 0 })); for (let i = 0; i < n; i++) this.m.setColorAt(i, this.c.set(0xffffff)); }
  add(p, v, s, d, col) { const i = this.i = (this.i + 1) % this.n, a = this.a[i]; a.p.copy(p); a.v.copy(v); a.s = s; a.t = 0; a.out = false; a.d = d; a.r.set(rnd(6), rnd(6), rnd(6)); this.m.setColorAt(i, this.c.set(col)); this.m.instanceColor.needsUpdate = true; }
  update(dt) { let any = false; this.a.forEach((a, i) => { if (a.out) return; any = true; a.t += dt; const k = a.t / a.d; a.out = k >= 1; if (k < 1) { a.v.y -= this.grav * dt; a.p.addScaledVector(a.v, dt); if (this.bounce) { const f = floor(a.p.x, a.p.z, a.p.y + .3) + .05; if (a.p.y < f) { a.p.y = f; a.v.y *= -.4; a.v.x *= .6; a.v.z *= .6; } } else a.v.multiplyScalar(Math.exp(-3 * dt)); }
    this.o.position.copy(a.p); this.o.rotation.set(a.r.x + a.t * 5, a.r.y, a.r.z + a.t * 4); this.o.scale.setScalar(k < 1 ? a.s * (1 - k * k) : 0); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); if (any) this.m.instanceMatrix.needsUpdate = true; }
}
const N = 160, LIFE = .15, MARKS = 260;
export class FX {
  constructor(scene) {
    this.shards = new Pool(scene, new T.TetrahedronGeometry(1), mat(0xffffff), 180, 20, true); this.puffs = new Pool(scene, new T.IcosahedronGeometry(1, 0), mat(0xffffff), 90, -.6, false); this.sparks = new Pool(scene, new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 90, 9, false);
    this.feathers = new Pool(scene, new T.PlaneGeometry(.55, 1.7), mat(0xffffff, { side: T.DoubleSide }), 60, 2.6, false); this.flies = new Pool(scene, new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 40, -.12, false); this.pts = []; this.quiet = 9; this.stroke = 0; this.run = 0; const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 8), 4));
    const ix = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.ribbon = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); this.ribbon.frustumCulled = false; scene.add(this.ribbon);
    // marks in the sand: each is a flat tapering quad that fades
    const mg = this.mg = new T.BufferGeometry(), mi = []; mg.setAttribute('position', new T.BufferAttribute(new Float32Array(MARKS * 12), 3)); mg.setAttribute('color', new T.BufferAttribute(new Float32Array(MARKS * 16), 4)); for (let i = 0; i < MARKS; i++) { const q = i * 4; mi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } mg.setIndex(mi);
    this.marks = Array.from({ length: MARKS }, () => ({ t: 9, d: 1 })); this.mk = 0; const mm = new T.Mesh(mg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); mm.frustumCulled = false; scene.add(mm);
    this.rings = Array.from({ length: 4 }, () => { const m = new T.Mesh(new T.RingGeometry(.93, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })); m.visible = false; scene.add(m); return { m, t: 9, r: 1 }; });
  }
  /** The blade's wake: a thin streak behind the tip, only where the blade is really moving. Each stroke is its own; nothing joins two. */
  trail(b, t, power) {
    let l = this.pts[this.pts.length - 1]; if (this.quiet > .07 || !l) { this.stroke++; this.run = 0; l = null; } this.quiet = 0;
    const step = l ? l.t.distanceTo(t) : 0; if (l && step < .07) return; this.run += step;
    this.pts.push({ b: b.clone(), t: t.clone(), age: 0, power, id: this.stroke, in: Math.min(1, this.run / 1.4) }); if (this.pts.length > N) this.pts.shift();
  }
  mark(a, b, wa, wb, d, y, ink = 1) { const i = this.mk = (this.mk + 1) % MARKS, P = this.mg.attributes.position, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l; Object.assign(this.marks[i], { t: 0, d, ink });
    [[a, wa], [a, -wa], [b, wb], [b, -wb]].forEach(([p, w], j) => { const x = p.x + nx * w, z = p.z + nz * w; P.setXYZ(i * 4 + j, x, floor(x, z, y + .4) + .03, z); }); P.needsUpdate = true; }
  /** The line a dragged blade leaves. */
  groove(p) { const l = this.last; if (l && l.distanceTo(p) < .16) return; if (l && l.distanceTo(p) < .7) this.mark(l, p, .035, .035, 5, p.y); this.last = p.clone(); }
  /** A footprint: a narrow heel and a broad toe. */
  print(p, face, y) { const f = V(Math.sin(face), 0, Math.cos(face)); this.mark(p.clone().addScaledVector(f, -.13).setY(y), p.clone().addScaledVector(f, .2).setY(y), .065, .11, 9, y, .75); }
  /** One deep cut and a few cracks running out of it. */
  scar(p, face, long) { const at = (a, r) => V(p.x + Math.sin(face + a) * r, p.y, p.z + Math.cos(face + a) * r), mid = at(0, long * .2); this.mark(at(Math.PI, long * .55), mid, .015, .13, 8, p.y); this.mark(mid, at(0, long * .8), .13, .01, 8, p.y);
    for (const a of [-.75, .55, 2.5]) { const r = long * rnd(.2, .3), k = at(a + rnd(-.2, .2), r); this.mark(p, k, .05, .035, 8, p.y); this.mark(k, at(a * .7, r + long * rnd(.12, .22)), .035, .005, 8, p.y); } }
  ring(p, r, col) { const k = this.rings.reduce((a, b) => a.t > b.t ? a : b); k.t = 0; k.r = r; k.m.position.copy(p); k.m.position.y = floor(p.x, p.z, p.y + .5) + .15; k.m.material.color.set(col); }
  burst(pool, p, n, sp, s, d, cols) { for (let i = 0; i < n; i++) this[pool].add(p, V(rnd(-1, 1), rnd(.1, 1.3), rnd(-1, 1)).multiplyScalar(sp * rnd(.4, 1)), s * rnd(.5, 1.2), d * rnd(.6, 1.2), cols[i % cols.length]); }
  update(dt, real) {
    this.shards.update(dt); this.puffs.update(dt); this.sparks.update(dt); this.feathers.update(dt); this.flies.update(dt);
    this.quiet += dt; this.pts.forEach(p => p.age += dt); this.pts = this.pts.filter(p => p.age < LIFE); // it ages with the fight, so it holds still with the blade when a blow lands
    const MK = this.mg.attributes.color; this.marks.forEach((m, i) => { m.t += dt; const a = .5 * (m.ink ?? 1) * clamp((m.d - m.t) / (m.d * .6)); for (let j = 0; j < 4; j++) MK.setXYZW(i * 4 + j, .16, .045, .05, a); }); MK.needsUpdate = true;
    const P = this.g.attributes.position, K = this.g.attributes.color, n = this.pts.length;
    this.pts.forEach((p, i) => { const k = 1 - p.age / LIFE, b = p.b.clone().lerp(p.t, 1 - .5 * k * p.in), a = k * k * p.in * (p.power > 1 ? .6 : .42);
      P.setXYZ(i * 2, b.x, b.y, b.z); P.setXYZ(i * 2 + 1, p.t.x, p.t.y, p.t.z); K.setXYZW(i * 2, 1, .5, .22, 0); K.setXYZW(i * 2 + 1, 1, p.power > 1 ? .72 : .62, .32, a); });
    const X = this.g.index; for (let i = 0; i < n - 1; i++) { const q = i * 2, on = this.pts[i].id === this.pts[i + 1].id; [q, q + 1, q + 2, q + 1, q + 3, q + 2].forEach((v, j) => X.setX(i * 6 + j, on ? v : q)); }
    P.needsUpdate = K.needsUpdate = X.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (const r of this.rings) { r.t += dt; const k = r.t / .38; r.m.visible = k < 1; if (k < 1) { const s = r.r * (1 - (1 - k) ** 3); r.m.scale.set(s, 1, s); r.m.material.opacity = .4 * (1 - k) ** 2; } }
  }
}
/** Every sound is made here from noise and oscillators; there are no samples. */
export class Sound {
  start() { if (this.x) return this.x.resume(); const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const x = this.x = new A(); this.out = x.createGain(); this.out.gain.value = .5; this.out.connect(x.destination);
    const len = x.sampleRate * 2.4, ir = x.createBuffer(2, len, x.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; } // a wide, dry valley
    const cv = x.createConvolver(), wet = x.createGain(), send = x.createGain(); cv.buffer = ir; wet.gain.value = .55; send.gain.value = .16; cv.connect(wet).connect(x.destination); this.wet = wet; this.out.connect(send).connect(cv); this.bus = x.createGain(); this.bus.gain.value = .5; this.bus.connect(x.destination); this.hall = x.createGain(); this.hall.gain.value = .6; this.bus.connect(this.hall).connect(cv); this.heat = 0; this.bar = 0; this.next = x.currentTime + .3; this.at = 7;
    const b = this.nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise(9e4, 260, 260, .035, true); }
  mute() { if (!this.x) return; this.off = !this.off; this.out.gain.value = this.bus.gain.value = this.off ? 0 : .5; }
  /** One note of the music: f in hertz, starting at t, swelling for `a` seconds and dying away over d. */
  note(type, f, t, a, d, vol, cut = 0) { const x = this.x, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.value = f; o.detune.value = rnd(-5, 5); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); let e = o; if (cut) { const q = x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); e = q; } e.connect(g).connect(this.bus); o.start(t); o.stop(t + a + d + .05); }
  drum(t, f, d, vol) { const x = this.x, o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + .07); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(this.bus); o.start(t); o.stop(t + d + .05); }
  tick(t, f, vol) { const x = this.x, s = x.createBufferSource(), q = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.nb; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 2; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .07); s.connect(q).connect(g).connect(this.bus); s.start(t, rnd(1)); s.stop(t + .1); }
  /** The music is made up as it goes along. Alone it is a slow chord and a few plucked notes; when something is after the knight, drums and a bass come up under it. */
  score(fight, night, dt) {
    const x = this.x; if (!x || x.state !== 'running') return; this.heat += (fight - this.heat) * (1 - Math.exp(-(fight > this.heat ? 1.6 : .45) * dt)); if (this.next < x.currentTime - .4) this.next = x.currentTime + .05;
    while (this.next < x.currentTime + .14) { const t = this.next, i = this.bar % 8, n = Math.floor(this.bar / 16) % 4, H = this.heat, root = [0, -2, -4, 3][n], hz = k => 73.42 * 2 ** (k / 12), S = [0, 3, 5, 7, 10], pick = k => S[(k % 5 + 5) % 5] + 12 * Math.floor(k / 5); this.next += H > .3 ? .27 : .31; this.bar++;
      if (this.bar % 16 === 1) for (const k of [0, 7, n === 0 ? 15 : 16, 19]) this.note(k === 0 ? 'sawtooth' : 'triangle', hz(root + k + (k ? 12 : 0)), t, 1.5, 4.2, k === 0 ? .09 : .055, k === 0 ? 240 : 900);
      if (Math.random() < [.62, .12, .34, .2, .5, .12, .34, .28][i] * (1 - H * .35) * (1 - night * .3)) { this.at = Math.max(4, Math.min(16, this.at + Math.round(rnd(-2.4, 2.4)))); const f = hz(pick(this.at) + (night > .5 ? 12 : 0)), v = rnd(.09, .16); this.note('sine', f, t, .004, 1.5, v); this.note('sine', f * 3.01, t, .003, .3, v * .25); this.note('triangle', f, t, .003, .5, v * .3); }
      if (H > .12) { const v = Math.min(1, H * 1.3); if ([0, 3, 6].includes(i)) this.drum(t, i ? 58 : 46, i ? .3 : .55, (i ? .42 : .75) * v); if ([2, 4, 5, 7].includes(i)) this.tick(t, i === 4 ? 1500 : 3200, (i === 4 ? .5 : .16) * v); if ([0, 3, 5].includes(i)) this.note('triangle', hz(root), t, .008, .34, .3 * v, 420); if (H > .85) { this.drum(t + .135, 80, .14, .22); if (i % 2 === 0) this.note('sawtooth', hz(root + (i === 6 ? 13 : 12)), t, .01, .26, .07, 700); } }
    }
  }
  noise(dur, f0, f1, vol, loop) { const x = this.x, t = x.currentTime, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.nb; s.loop = !!loop; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(f0, t); if (!loop) f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(loop ? vol : .001, t); if (!loop) { g.gain.linearRampToValueAtTime(vol, t + dur * .25); g.gain.exponentialRampToValueAtTime(.001, t + dur); } s.connect(f).connect(g).connect(this.out); s.start(t, rnd(1)); if (!loop) s.stop(t + dur); }
  tone(type, f0, f1, dur, vol, at = 0) { const x = this.x, t = x.currentTime + at, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur); }
  play(n, k = 0) { if (!this.x) return; const N = (...a) => this.noise(...a), O = (...a) => this.tone(...a), r = rnd(.92, 1.08);
    ({ swing: () => { N(.26, 260 + k * 60, 1250 - k * 200, .85); O('sine', 95, 48, .24, .3); }, great: () => { N(.42, 170, 1000, 1.15); O('sine', 80, 34, .4, .5); }, coil: () => N(.3, 180, 420, .14), pad: () => { O('sine', 88 * r, 42, .11, .28); N(.06, 420, 160, .22); }, lift: () => { N(.14, 500, 1100, .3); O('sine', 90 * r, 60, .12, .3); }, heavy: () => { O('sine', 70, 52, .2, .5); N(.2, 260, 150, .4); }, chop: () => { N(.09, 4200, 900, .55); O('triangle', 300 * r, 90, .12, .4); }, cleave: () => { N(.13, 3800, 700, .7); O('triangle', 240 * r, 70, .18, .55); O('sine', 110, 40, .22, .6); }, set: () => { O('sine', 105 * r, 44, .16, .4); N(.09, 1500, 300, .3); }, tread: () => { O('sine', 92 * r, 40, .13, .2 + k * .12); N(.045, 3600 * r, 1900, .07 + k * .05); O('triangle', 1350 * r, 760, .035, .035 + k * .02); }, flutter: () => { for (let i = 0; i < 7; i++) setTimeout(() => N(.07, 900 * r, 420, .3 - i * .03), i * 62); for (let i = 0; i < 3; i++) O('sine', rnd(2300, 2900), rnd(3100, 3600), .07, .05, .05 + i * .13); }, bird: () => { N(.12, 3200, 600, .6); N(.3, 1300, 380, .25); O('sine', 2900 * r, 1500, .13, .1); }, mow: () => N(.2, 2400, 5200, .3), pot: () => { N(.22, 2600, 500, .8); for (let i = 0; i < 4; i++) O('triangle', rnd(800, 1900), rnd(400, 800), .13, .15, i * .03); }, leap: () => N(.45, 300, 1900, .5), jump: () => N(.16, 500, 1500, .25), parry: () => { O('triangle', 1850, 1750, .5, .4); O('sine', 2790, 2700, .7, .25); O('square', 620, 300, .08, .15); N(.07, 5000, 2500, .9); }, block: () => { O('triangle', 420 * r, 260, .16, .4); N(.1, 1400, 500, .7); }, roll: () => N(.3, 900, 250, .35),
      bell: () => { [[98, 5, .6], [196.5, 4, .4], [236, 3.2, .28], [294, 2.6, .22], [393, 1.8, .16], [527, 1.1, .1]].forEach(([f, d, v]) => O('sine', f, f * .995, d, v)); N(.08, 2600, 700, .6); O('sine', 60, 40, .4, .7); },
      clink: () => { O('triangle', 1250 * r, 900 * r, .16, .3); O('sine', 2130 * r, 1900 * r, .1, .16); N(.09, 3000, 900, .8); O('sine', 135, 42, .26, 1); N(.16, 600, 120, .7); },
      crack: () => { N(.35, 2600, 300, .9); O('triangle', 620, 180, .3, .35); }, boom: () => { O('sine', 120, 34, .5, 1); N(.4, 420, 70, 1.2); }, step: () => O('sine', 75, 38, .16, .35),
      wake: () => { O('sawtooth', 48, 82, .9, .16); N(.9, 200, 700, .3); }, groan: () => O('sawtooth', 92 * r, 58, .5, .13), hurt: () => { O('square', 330, 95, .22, .18); N(.15, 1200, 300, .6); },
      shatter: () => { for (let i = 0; i < 7; i++) O('triangle', rnd(700, 2300), rnd(400, 900), rnd(.1, .3), .16, i * .045); N(.6, 3200, 260, 1); O('sine', 140, 36, .5, .8); } })[n]?.(); }
}
