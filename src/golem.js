import * as T from 'three';
import { V, C, mat, mesh, clamp, lerp, smooth, damp, angDiff, rnd, stretch, elbow, veil, closed } from './util.js';
import { height, collide } from './land.js';
import { trim, entire, RAW } from './cleave.js';
const lathe = (pts, n = 9) => new T.LatheGeometry(closed(pts), n);

/** Golems. Their minds are one small state machine: asleep > waking > stalk > (an attack) > stalk. A parry sends one to recoil, a full
    posture bar to stagger. Every attack answers to the same few rules, whoever makes it: if the eyes glint white just before it lands, parry on
    the glint; if they glow teal it cannot be blocked, so jump or dodge; and a boulder can be parried back, or cut in two in the air. */
/* It is cut down a bit at a time. Each time its health falls past one of these, or its guard breaks, it loses whatever the blade was nearest: a fist and
   then the rest of that arm, a leg, its head, a slab of its belly, or something only its own kind has. What is left has to manage: a golem with one leg
   hops on a crutch of an arm, with none it hauls itself along, without a head it gropes about, and with no arms left it throws its whole body. */
const LOSSES = [.9, .8, .7, .6, .5, .4, .3, .2, .1], TAU = Math.PI * 2;
const SIZE = 2.3; // how big golems are: an ordinary one is some four times as tall as the knight
/** The moment each attack lands. A flurry lands three times. */
const LANDS = { slam: [.85], sweep: [.65], chop: [.95], leap: [1.4], flurry: [.6, 1.15, 1.7] }, TEAL = { rush: 1.25, spin: 1.2, quake: .95, buck: 1.4 };
/* The four builds. hip: how high the body rides; sw, sh, sz: where the shoulders are; up, lo: arm lengths; ky, kz: how much higher and further than a pot it
   reaches; head: height and how far forward; r: girth; far: reach of a sweep; h: height beside a pot; prof: its outline, for cuts to lie on; mid: its middle. */
export const KINDS = {
  pot: { hp: 24, hip: .72, ll: .85, sw: 1, sh: 1.4, sz: 0, up: 1.15, lo: 1.25, ky: 1, kz: 1, head: [1.8, 0], r: 1, far: 1.25, h: 1, mid: 1, pace: 1, fist: 1, prof: [[.45, 0], [.95, .45], [1.08, 1], [.8, 1.55]], near: ['slam', 'sweep', 'slam', 'flurry'], away: ['rush', 'hurl'], col: 0xc9563f, big: 0x2a7d86, band: C.glaze },
  tower: { hp: 24, hip: 1.1, ll: 1.35, sw: .78, sh: 2.2, sz: 0, up: 1.45, lo: 1.6, ky: 1.45, kz: 1.3, head: [2.62, 0], r: .85, far: 1.75, h: 1.45, mid: 1.3, pace: .85, fist: .82, prof: [[.6, 0], [.66, 1], [.74, 2]], near: ['chop', 'spin', 'sweep'], away: ['chop', 'hurl', 'spin'], col: 0x6f9a82, big: 0x3f62a0, band: C.scarf },
  brute: { hp: 30, hip: .5, ll: .62, sw: 1.32, sh: 1.35, sz: .25, up: 1.05, lo: 1.15, ky: 1, kz: 1.05, head: [1.12, .92], r: 1.15, far: 1.2, h: .92, mid: .95, pace: 1.1, fist: 1.42, prof: [[.8, 0], [1.2, .6], [1.3, 1.1], [.9, 1.7]], near: ['slam', 'quake', 'sweep'], away: ['leap', 'leap', 'rush'], col: 0x77628f, big: 0x54407a, band: C.apricot },
  beast: { hp: 28, hip: .78, ll: 1.05, sw: .85, sh: .6, sz: .95, up: .95, lo: 1.05, ky: .8, kz: 1.35, head: [.55, 1.2], r: 1.2, far: 1.3, h: .95, mid: .7, pace: 1.35, fist: .9, prof: [[1.1, 0], [1.25, .4], [1.05, .95], [.6, 1.4]], near: ['flurry', 'quake', 'flurry', 'sweep'], away: ['rush', 'hurl'], col: 0xb84a3c, big: 0x2f6b55, band: C.bone } };
const DYED = new Map();
export class Golem {
  constructor(scene, x, z, s = 1, kind = 'pot') {
    const K = this.K = KINDS[kind]; this.kind = kind; this.scene = scene; this.boss = s > 1.4; s *= SIZE; this.s = s; this.r = K.r * s; this.h = K.h; this.pos = V(x, height(x, z), z); this.face = Math.atan2(-x, -z); this.home = this.pos.clone();
    this.hp = this.max = K.hp * (this.boss ? 3.1 : 1); this.post = 0; this.postMax = this.boss ? 18 : 8; this.calm = 9; this.state = 'asleep'; this.t = 0; this.up = 0; this.phase = rnd(6); this.cool = rnd(.3, 1); this.flash = 0; this.push = V(); this.lean = 0; this.n = 0; this.short = 0; this.sunk = 0; this.wounds = []; this.risen = 1; const crown = this.crown = Math.max(K.prof[K.prof.length - 1][1], K.head[0] + .75);
    this.perch = { golem: this, x, z, y: this.pos.y, s, r: this.r, prof: [...K.prof, [.42, crown]], top: this.pos.y + crown * s, climb: true, dx: 0, dz: 0, turn: 0 }; // what the knight holds on to when he climbs it
    const g = this.g = new T.Group(); g.scale.setScalar(s); g.rotation.order = 'YXZ'; scene.add(g);
    this.tint = this.boss ? K.big : K.col; this.clay = mat(this.tint, { emissive: 0xffa060, emissiveIntensity: 0 }); const band = mat(this.boss && kind === 'pot' ? C.scarf : K.band), dark = mat(C.clayDark);
    this.glow = new T.MeshBasicMaterial({ color: C.ember });
    [this.clay, band, dark, this.glow].forEach(m => veil(m, 1.1));
    const b = this.body = new T.Group(); g.add(b); this.drums = []; this.plates = [];
    const cyl = (a, c, h, n = 9) => new T.CylinderGeometry(a, c, h, n), rock = (r, n = 0) => new T.IcosahedronGeometry(r, n), runes = (z, y, k, p = b) => { for (const [x, u, r] of [[-.25, .5, .5], [.1, .62, -.7], [.32, .42, .4]]) mesh(new T.BoxGeometry(.09 * k, .42 * k, .1), this.glow, x * k, y + (u - .5) * k, z, p).rotation.z = r; };
    const h = this.head = new T.Group(); b.add(h); const eyes = (x, y, z, w = .15, t = .1) => this.eyes = [-x, x].map(x => mesh(new T.BoxGeometry(w, t, .1), this.glow, x, y, z, h));
    if (kind === 'pot') { // stacked pots
      mesh(lathe([[.45, 0], [.95, .45], [1.08, 1], [.8, 1.55], [.5, 1.75], [.62, 1.9], [.45, 1.9]]), this.clay, 0, 0, 0, b); mesh(cyl(1.1, 1.06, .2), band, 0, .95, 0, b); runes(.9, .5, 1);
      mesh(lathe([[.2, 0], [.44, .15], [.48, .42], [.3, .66], [.4, .78], [.25, .78]], 8), this.clay, 0, 0, 0, h); eyes(.17, .34, .43); }
    if (kind === 'tower') { // four drums, one on another, and nothing holding them together
      [[.6, .56], [.7, .6], [.62, .56], [.8, .74]].forEach(([w, t], i) => { const d = new T.Group(), y = [0, .58, 1.2, 1.78][i]; d.position.y = y; d.rotation.y = i * .7; b.add(d); mesh(lathe([[w * .82, 0], [w, t * .22], [w, t * .74], [w * .84, t]], 8), i % 2 ? this.clay : this.clay, 0, 0, 0, d); mesh(cyl(w * 1.03, w * 1.03, .1, 8), i % 2 ? band : dark, 0, t * .5, 0, d); this.drums.push({ g: d, y, h: t + .02, w }); }); runes(.72, .32, .8, this.drums[3].g); this.drums[3].g.rotation.y = 0;
      mesh(lathe([[.26, 0], [.3, .5], [.42, .62], [.3, .95], [.12, 1.12], [0, 1.12]], 7), this.clay, 0, 0, 0, h); mesh(cyl(.45, .45, .09, 7), band, 0, .62, 0, h); eyes(.11, .32, .29, .11, .2); }
    if (kind === 'brute') { // a hunched heap of rock, plated down the back
      const o = mesh(rock(1, 1).scale(1.3, .95, 1.05), this.clay, 0, .95, 0, b); mesh(cyl(.75, .95, .5, 8), dark, 0, .2, 0, b); mesh(rock(.62, 1).scale(1.5, .7, .8), dark, 0, 1.45, .35, b); runes(1.03, .9, 1.1);
      for (const [x, y, z, a, k] of [[-.72, 1.62, -.42, .5, .62], [.72, 1.6, -.4, -.5, .66], [0, 1.72, -.72, 0, .72], [0, 1.05, -1.02, 0, .6]]) { mesh(rock(k * .62, 0).scale(1, .4, 1), this.glow, x * .92, y * .95, z * .92, b); const p = mesh(cyl(k * .5, k * .92, k * .55, 5), band, x, y, z, b); p.rotation.set(y < 1.3 ? -1.45 : -.55, a, -a, 'YXZ'); this.plates.push(p); }
      mesh(rock(.42, 1).scale(1, .85, 1), this.clay, 0, .15, 0, h); mesh(new T.BoxGeometry(.72, .16, .3), dark, 0, .34, .22, h); [-1, 1].forEach(k => mesh(new T.ConeGeometry(.09, .34, 5), band, k * .22, -.05, .38, h)); eyes(.17, .19, .38, .16, .09); }
    if (kind === 'beast') { // a kiln that got up on four legs, still lit
      mesh(lathe([[.75, 0], [1.2, .15], [1.25, .4], [1.05, .95], [.6, 1.35], [.42, 1.45]], 10), this.clay, 0, 0, 0, b).scale.z = 1.12; mesh(cyl(1.24, 1.28, .16, 10), band, 0, .42, 0, b).scale.z = 1.12; mesh(new T.BoxGeometry(.5, .42, .12), this.glow, 0, .7, -1.12, b).rotation.x = .35;
      const c = mesh(lathe([[.4, 0], [.34, .5], [.3, .85], [.42, .95], [.4, 1.05]], 8), dark, 0, 1.38, -.15, b); this.plates.push(c); for (const k of [-1, 1]) { mesh(rock(.2), this.glow, k * .88, 1, .1, b); const p = mesh(rock(.42, 0).scale(.6, 1, 1.2), band, k * 1.02, .92, .1, b); this.plates.push(p); }
      mesh(rock(.46, 1).scale(1.1, .72, 1), this.clay, 0, .12, 0, h); mesh(new T.BoxGeometry(.6, .13, .5), dark, 0, -.17, .12, h); [-1, 1].forEach(k => mesh(new T.ConeGeometry(.1, .5, 5), band, k * .36, .5, -.1, h).rotation.z = -k * .45); eyes(.2, .16, .4, .17, .1); }
    const F = K.fist, thin = kind === 'tower' ? .78 : kind === 'brute' ? 1.3 : 1;
    this.arms = [-1, 1].map(k => ({ k, up: mesh(cyl(.2 * thin, .24 * thin, 1, 7), dark, 0, 0, 0, g), sh: mesh(rock(.42 * (kind === 'beast' ? .75 : thin > 1 ? 1.12 : 1)), band, 0, 0, 0, g), el: mesh(rock(.31 * thin, 1), dark, 0, 0, 0, g),
      fore: mesh(kind === 'beast' ? new T.ConeGeometry(.42, 1.7, 5).translate(0, .1, 0) : kind === 'tower' ? cyl(.46, .2, 2.1, 6).translate(0, -.42, 0) : lathe([[.22, -.75], [.3, -.5], [.5, -.05], [.52, .3], [.36, .55], [0, .58]].map(([a, y]) => [a * F, y > -.2 ? y * F : y]), 8), this.clay, 0, 0, 0, g), S: V(), E: V(), H: V(k * 1.3, .6, .4), cut: 0 }));
    this.legs = (kind === 'beast' ? [[-1, .7], [1, .7], [-1, -.75], [1, -.75]] : [[-1, 0], [1, 0]]).map(([k, z]) => ({ k, z, cut: 0, m: mesh(cyl(.34 * thin, .44 * thin * (kind === 'beast' ? .62 : 1), K.ll, 7), dark, 0, 0, 0, g) })); this.four = this.legs.length > 2;
    this.draw(0);
  }
  get busy() { return this.state in LANDS || this.state in TEAL || this.state === 'hurl'; }
  get quick() { return this.boss && this.hp < this.max / 2 ? 1.35 : 1; }
  /** Seconds until the next thing that can be parried. */
  get due() { const l = LANDS[this.state]; if (!l) return 9; const n = l.map(a => a / this.quick - this.t).filter(d => d > -.02); return n.length ? n[0] : 9; }
  go(s) { if (this.rock) this.fumble(); this.state = s; this.t = 0; this.done = false; this.n = 0; }
  /** Whatever it was about to throw falls out of its hand. */
  fumble() { const b = this.rock; this.rock = null; if (b && !b.dead) { b.held = false; b.v = V(0, 1, 0); b.w = V(rnd(-2, 2), 0, rnd(-2, 2)); } }
  /** What next? Never the same thing twice running if it can help it, and nothing it no longer has the limbs for. */
  choose(close) {
    const n = this.armed.length, can = a => a === 'flurry' ? n > 1 : a === 'hurl' || a === 'chop' ? n > 0 : a === 'spin' || a === 'leap' || a === 'quake' ? this.lame < 2 : true, all = (close ? this.K.near : this.K.away).filter(can), l = all.filter(a => a !== this.last), p = l.length ? l : all.length ? all : [close ? 'slam' : 'rush'];
    this.last = p[Math.floor(Math.random() * p.length)]; this.side = Math.random() < .5 ? -1 : 1; if (n === 1) this.side = -this.armed[0].k; this.arm = n ? this.armed[Math.floor(Math.random() * n)] : null; return this.last;
  }
  /** boost doubles a riposte or a finished recipe; a broken golem takes more, most of all from heavies. */
  hit(m, from, boost, g) {
    if (this.state === 'dead') return false;
    const open = this.state === 'stagger'; this.hp -= m.dmg * boost * (open ? (m.heavy ? 2.5 : 1.5) : 1); if (!open) this.post += m.post * boost; this.calm = 0; this.flash = 1;
    this.push.copy(this.pos).sub(from).setY(0).normalize().multiplyScalar(m.push / this.s); this.lean = -.18 - Math.min(.5, m.dmg * boost * .085); this.tw = (this.tw || 0) - (m.side || 0) * Math.min(1, .45 + m.dmg * .09); this.reel = Math.min(1, .3 + m.dmg * .13); this.gash(from, m); // it is knocked the way the blade was going
    this.lost ??= 0; for (let n = 0; n < 2 && this.hp > 0 && this.lost < LOSSES.length && this.hp / this.max <= LOSSES[this.lost]; n++) { this.lost++; this.lose(g, from); }
    if (this.hp <= 0) this.die(g); else if (this.state === 'asleep') this.go('waking'); else if (this.post >= this.postMax) this.crack(g);
    return true;
  }
  get lame() { const n = this.legs.filter(l => l.cut).length; return this.four ? [0, 0, 1, 2, 2][n] : n; } // on four legs one can be spared
  get armed() { return this.arms.filter(a => a.cut < 2); }
  /** Off comes the nearest thing that is still on. */
  lose(g, from) {
    this.g.updateMatrixWorld(true); const s = this.s, left = this.hp / this.max, W = (o, v) => v.clone().applyMatrix4(o.matrixWorld), mid = W(this.body, V(0, Math.max(.4, this.K.mid - this.short * .5), 0)), at = g.at ?? from, out = at.clone().sub(mid).setY(0).normalize(), n = g.plane.n, lean = (v, k) => v.addScaledVector(n, k * (n.dot(v) < 0 ? -1 : 1)).normalize(), all = [];
    const may = (p, cost, go) => all.push({ d: p.distanceTo(at) / s + cost + rnd(.5), go });
    for (const a of this.arms) { const S = W(this.g, a.S), E = W(this.g, a.E), H = W(a.fore, V(0, -.05, 0)); if (a.cut === 0) may(H, 0, () => { a.cut = 1; return [trim([a.fore], H, lean(H.clone().sub(E).normalize(), .5), RAW.ember), H]; }); else if (a.cut === 1) may(E, .4, () => { a.cut = 2; const P = S.clone().lerp(E, .5); return [trim([a.up], P, lean(E.clone().sub(S).normalize(), .4), RAW.ember, [a.el, a.fore]), P]; }); }
    if (left < (this.four ? .95 : .72)) for (const l of this.legs) if (!l.cut) { const P = W(l.m, V(0, .1 * this.K.ll, 0)); may(P, this.four ? .1 : this.lame ? .9 : .2, () => { l.cut = 1; return [trim([l.m], P, lean(V(0, -1, 0), .3), RAW.ember), P]; }); }
    if ((left < .55 || this.ridden) && !this.headless) { const P = W(this.head, V(0, .2, 0)); may(P, .3, () => { this.headless = true; { const e = this.K.prof[this.K.prof.length - 1]; this.crown = e[1] + .3; this.perch.prof = [...this.K.prof, [e[0] * .8, this.crown]]; } return [trim([this.head], P, lean(V(0, 1, 0), .35), RAW.ember, this.eyes), P]; }); }
    if (this.drums.length > 2) { const d = this.drums[0], P = W(d.g, V(0, d.h / 2, 0)); may(P, -.1, () => { const l = entire([d.g]); d.g.traverse(o => o.visible = false); this.drums.shift(); this.short += d.h; for (const o of this.gashes ?? []) this.body.remove(o); this.gashes = []; g.sound('boom'); return [l, P]; }); } // knocked out from under it, and the rest comes down on what is left
    for (const p of this.plates) { const P = W(p, V()); may(P, -.35, () => { const l = entire([p]); p.visible = false; this.plates = this.plates.filter(o => o !== p); return [l, P]; }); }
    if ((this.shaved ??= 0) < 3) { const o = out.clone().applyAxisAngle(UP, rnd(-.7, .7)); o.y = rnd(-.2, .55); o.normalize(); const P = mid.clone().addScaledVector(o, (this.K.prof[1][0] * .78 - this.shaved * .04) * s); may(P, (this.drums.length ? 1.5 : .95) + this.shaved * .5, () => { this.shaved++; return [trim(this.body.children.filter(c => c !== this.head), P, o, RAW.ember), P]; }); }
    all.sort((a, b) => a.d - b.d); if (!all.length) return; const [bits, P] = all[0].go(); this.dye(bits); this.maim = 1; this.wounds.push(this.body.worldToLocal(P.clone())); if (this.wounds.length > 4) this.wounds.shift(); this.maimed = this.arms.find(a => a.cut && W(this.g, a.S).distanceTo(P) < 1.6 * s) || null; g.sever(this, bits, P, out);
  }
  /** What has come off no longer changes with the golem it came from. */
  dye(bits) { const m = new Map(); for (const k of bits) if (k.m && k.m !== RAW.ember) { if (!m.has(k.m)) { const h = k.m.color.getHex(); if (k.m !== this.glow && !DYED.has(h)) DYED.set(h, mat(h)); m.set(k.m, k.m === this.glow ? RAW.ember : DYED.get(h)); } k.m = m.get(k.m); } }
  /** Every blow leaves an open cut in the clay, glowing from inside. */
  gash(from, m) {
    const a = Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - this.face + rnd(-.45, .45), p = this.K.prof, y = rnd(p[1][1] * .8 + .1, p[p.length - 1][1] * .92 - this.short), i = Math.max(0, p.findIndex(q => q[1] >= y + this.short) - 1), r = lerp(p[i][0], p[i + 1][0], clamp((y + this.short - p[i][1]) / (p[i + 1][1] - p[i][1]))), o = mesh(new T.OctahedronGeometry(1), this.glow, Math.sin(a) * r, y, Math.cos(a) * r, this.body); o.scale.set(.3 + Math.min(.35, m.dmg * .07), .055, .07); o.rotation.set(0, a, m.side ? m.side * rnd(-.5, -.1) : Math.PI / 2 + rnd(-.2, .2), 'YXZ'); o.castShadow = false;
    (this.gashes ??= []).push(o); if (this.gashes.length > 9) this.body.remove(this.gashes.shift());
  }
  crack(g) { this.post = 0; this.go('stagger'); g.sound('crack'); if (this.hp > 0 && this.hp < this.max) this.lose(g, g.knight.pos); } // and with its guard goes a piece of it
  parried(g) { this.post += this.boss ? 4 : 3; this.calm = 0; if (this.post >= this.postMax) this.crack(g); else if (this.state !== 'flurry' || this.n > 2) { this.go('recoil'); this.cool = .5; } } // a flurry is not over until all of it has been turned aside
  die(g) {
    this.go('dead'); this.perch.gone = true; this.g.updateMatrixWorld(true); this.gashes = []; this.clay.emissiveIntensity = 0; g.split(this); this.scene.remove(this.g); // it comes apart where the blade went
    g.killed(this);
  }
  dispose() { this.perch.gone = true; if (this.rock) this.fumble(); this.scene.remove(this.g); }
  update(dt, hero, g) {
    this.t += dt; this.calm += dt; if (this.calm > 2.5 && !this.busy) this.post = Math.max(0, this.post - dt * 2);
    if (this.state === 'dead') { if (this.t > 1) this.gone = true; return; }
    const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), alive = hero.state !== 'dead', heed = this.r + (Math.hypot(hero.vel.x, hero.vel.z) > 3.4 ? 5 : 3) * (this.boss ? 1.3 : 1); let goal = want; // how near he can come: nearer still if he walks
    if (this.state === 'asleep' && dist > 75) { this.g.visible = false; return; } this.g.visible = true;
    let walk = 0, turn = 0; const quick = this.quick, K = this.K, s = this.s, ridden = this.ridden = hero.state === 'climb' && hero.hold === this.perch, x0 = this.pos.x, z0 = this.pos.z, f0 = this.face; this.ride = ridden ? (this.ride || 0) + dt : Math.max(0, (this.ride || 0) - dt * 2); if (ridden && this.state === 'asleep') this.go('waking');
    switch (this.state) {
      case 'asleep': if (alive && g.fight && dist < heed) { this.go('waking'); g.sound('wake'); } break;
      case 'waking': this.up = smooth(clamp(this.t / 1.1)); turn = 2; if (this.t > 1.2) this.go('stalk'); break;
      case 'home': { const hx = this.home.x - this.pos.x, hz = this.home.z - this.pos.z; if (ridden || (alive && g.fight && (dist < heed || this.calm < .3))) { this.go('stalk'); break; } if (Math.hypot(hx, hz) < 1.5 || this.t > 25) { this.go('settle'); break; } goal = Math.atan2(hx, hz); turn = 2.2; walk = 2.6 * K.pace; break; } // he got away: back to bed
      case 'settle': this.up = 1 - smooth(clamp(this.t / 1.6)); if (this.t > 1.7) this.go('asleep'); break;
      case 'stalk': if (!ridden && this.calm > 2 && dist > (this.boss ? 32 : 24)) { this.go('home'); break; } turn = 3.2; this.cool -= dt * quick; if (ridden) { turn = 1.5; walk = 2.2; if (this.ride > (this.boss ? 4.6 : 3.4)) { this.go('buck'); g.sound('groan'); } break; } if (!alive || !g.fight) break;
        if (dist > this.r + 1.7) walk = (this.boss ? 3.7 : 3) * K.pace * quick;
        // only two golems may swing at once; the rest keep circling
        if (this.cool < 0 && (dist < this.r + 2.4 || (dist > this.r + 3.6 && dist < this.r + 11 && Math.random() < dt * 1.4)) && g.attackers() < 2) { this.go(this.choose(dist < this.r + 3)); g.sound('groan'); } break;
      case 'slam': { const hitAt = .85 / quick; if (this.t < hitAt * .75) turn = 3.5;
        if (!this.done && this.t > hitAt) { this.done = true; const p = V(Math.sin(this.face), 0, Math.cos(this.face)).multiplyScalar((K.r + .7) * s).add(this.pos); g.shock(this, p, 2 * s, this.boss ? 2 : 1); }
        if (this.t > hitAt + .85) { this.go('stalk'); this.cool = rnd(.7, 1.6); } break; }
      case 'sweep': { const a = .65 / quick; if (this.t < a) turn = 3; else if (this.t < a + .25) { walk = 3; const rel = Math.abs(angDiff(this.face, want)); if (!this.done && dist < this.r + K.far * s && rel < 1.7) { this.done = g.strike(this, 1, 4, 2.2); } }
        if (this.t > a + .8) { this.go('stalk'); this.cool = rnd(.5, 1.3); } break; }
      case 'rush': if (this.t < .7) turn = 4; else if (this.t < 1.25) { walk = 13; if (!this.done && dist < this.r + .9) this.done = g.strike(this, 1, 9, 2.4, true); }
        if (this.t > 1.9) { this.go('stalk'); this.cool = rnd(.8, 1.6); } break;
      case 'chop': { const a = .95 / quick; if (this.t < a * .78) turn = 3; // one long arm, straight down: narrow, but it reaches
        if (!this.done && this.t > a) { this.done = true; const f = V(Math.sin(this.face), 0, Math.cos(this.face)), far = this.r + 2.7 * s, on = dx * f.x + dz * f.z, off = Math.abs(dx * f.z - dz * f.x); g.split_ground(this, f, far); if (on > 0 && on < far && off < .42 * s + .4) g.strike(this, this.boss ? 2 : 1, 5, .7); }
        if (this.t > a + 1.15) { this.go('stalk'); this.cool = rnd(.6, 1.4); } break; }
      case 'flurry': { const l = LANDS.flurry, i = this.n; if (i < 3) { const a = l[i] / quick; if (this.t < a) { turn = 3.4; if (dist > this.r + 1) walk = 3.4; } else { walk = 2; if (!this.done && dist < this.r + K.far * s && Math.abs(angDiff(this.face, want)) < 1.6) { this.done = true; this.n = i + 1; g.strike(this, 1, 3, 2.2); if (this.state !== 'flurry') break; this.done = false; } else if (this.t > a + .28) { this.n = i + 1; this.done = false; } } }
        if (this.t > l[2] / quick + .95) { this.go('stalk'); this.cool = rnd(.7, 1.5); } break; }
      case 'spin': if (this.t < .7) turn = 3; else if (this.t < 2) { walk = 4.5; turn = 1.2; if (!this.done && this.t > .82 && this.t < 1.16 && dist < this.r + 1.25 * s) this.done = g.strike(this, 1, 8, .4, true); } if (this.t > 2.9) { this.go('stalk'); this.cool = rnd(.8, 1.6); } break; // arms out, down low: over it or through it
      case 'quake': { const a = .95 / quick; if (this.t < a * .8) turn = 2; if (!this.done && this.t > a) { this.done = true; g.wave(this, this.pos.clone(), this.r * .8, this.r + 11); } if (this.t > a + 1.1) { this.go('stalk'); this.cool = rnd(.7, 1.5); } break; }
      case 'leap': { const a = .65 / quick, b = 1.4 / quick; if (this.t < a) { turn = 4; this.from = null; } else if (this.t < b) { if (!this.from) { this.from = this.pos.clone(); const k = Math.max(0, Math.min(dist - this.r - .7, 15)) / (dist || 1); this.to = V(dx * k, 0, dz * k).divideScalar(b - a); g.sound('great'); g.dust(this.pos, 10); } this.pos.addScaledVector(this.to, dt); }
        else if (!this.done) { this.done = true; g.shock(this, this.pos.clone(), this.r + .95 * s, this.boss ? 2 : 1); } if (this.t > b + 1) { this.go('stalk'); this.cool = rnd(.8, 1.6); } break; }
      case 'hurl': { const a = 1.05 / quick; if (this.t < a) turn = 3.6; if (!this.rock && !this.done && this.t > .42 / quick) { this.rock = g.boulder(this); g.dust(this.palm(), 6); } if (!this.done && this.t > a) { this.done = true; const b = this.rock; this.rock = null; if (b && !b.dead) g.fling(this, b); } if (this.t > a + .8) { this.go('stalk'); this.cool = rnd(.6, 1.4); } break; }
      case 'buck': if (this.t > 1.2 && !this.done) { this.done = true; if (ridden) g.shake(this); } turn = this.t > .6 && this.t < 1.4 ? 9 : 0; this.ride = 0; if (this.t > 2) { this.go('stalk'); this.cool = .5; } break; // whoever is still holding on is thrown
      case 'recoil': if (this.t > .75) this.go('stalk'); break;
      case 'stagger': if (this.t > 2.4) { this.go('stalk'); this.post = this.postMax * .6; // missed your chance: it stands up still shaken
        this.cool = .5; } break;
    }
    if (this.maim > .35) walk = Math.min(walk, .3); else if (walk < 6) walk *= [1, .8, .6][this.lame]; const aim = goal + (this.headless && this.state === 'stalk' ? Math.sin(this.phase * .7 + this.calm * 1.7) * .55 : 0); // without eyes it can only guess
    this.tv = damp(this.tv || 0, clamp(angDiff(this.face, aim) * 5, -turn, turn), 9, dt); this.face += this.tv * dt; walk = this.go2 = walk > 6 ? walk : damp(Math.min(this.go2 || 0, 5), walk, 6, dt); const treads = walk > .4; // heavy things are slow to start and slow to stop
    this.pos.x += (Math.sin(this.face) * walk + this.push.x) * dt; this.pos.z += (Math.cos(this.face) * walk + this.push.z) * dt; this.push.multiplyScalar(Math.exp(-7 * dt)); collide(this.pos, this.r);
    for (const o of g.golems) if (o !== this && o.state !== 'dead') { const ex = this.pos.x - o.pos.x, ez = this.pos.z - o.pos.z, e = Math.hypot(ex, ez) || .1, m = this.r + o.r + .4; if (e < m) { this.pos.x += ex / e * (m - e) * .5; this.pos.z += ez / e * (m - e) * .5; } }
    this.aloft = this.state === 'leap' && this.t > .65 / quick && this.t < 1.4 / quick; if (!ridden && dist < this.r + .4 && !this.aloft && !hero.ghost && hero.over(this) < 2.4 * this.s) { const e = dist || .1, by = Math.min(this.r + .4 - dist, 13 * dt); hero.pos.x += dx / e * by; hero.pos.z += dz / e * by; }
    this.pos.y = height(this.pos.x, this.pos.z); { const h = this.perch; h.dx += this.pos.x - x0; h.dz += this.pos.z - z0; h.turn += angDiff(f0, this.face); h.x = this.pos.x; h.z = this.pos.z; h.y = this.pos.y + (this.body.position.y - this.sunk) * s; h.top = h.y + this.crown * s; }
    if (this.risen < 1) { this.risen = Math.min(1, this.risen + dt / 1.3); if (Math.random() < dt * 26) { const a = rnd(6.28); g.dust(V(this.pos.x + Math.sin(a) * this.r, this.pos.y + .1, this.pos.z + Math.cos(a) * this.r), 4); } }
    const beat = this.lame === 1 ? Math.sin : Math.cos, was = beat(this.phase); this.phase += dt * walk * 3.49 / this.s; if (treads && !this.aloft && was * beat(this.phase) < 0) g.step(this, dist);
    this.walk = damp(this.walk || 0, clamp(walk / 2), 8, dt); this.draw(dt); if (this.rock && !this.rock.dead) { this.rock.g.position.copy(this.palm()).y += this.rock.r * .7; }
    if (this.wounds.length && Math.random() < dt * 7 * this.wounds.length) g.ember(this.body.localToWorld(this.wounds[Math.floor(Math.random() * this.wounds.length)].clone())); if (this.kind === 'beast' && this.up > .5 && this.plates[0]?.visible && Math.random() < dt * 5) g.smoke(this.body.localToWorld(V(0, 2.5, -.15)));
  }
  /** Where the hand it throws with is. */
  palm() { const a = this.arm ?? this.arms[1]; return a.fore.getWorldPosition(V()); }
  draw(dt) {
    const u = this.up, st = this.state, t = this.t, w = this.walk || 0, ph = this.phase, q = this.quick, K = this.K;
    let lean = 0, twist = 0, snap = 9; const H = this.arms.map(a => V(a.k * lerp(1.0, 1.35, u), lerp(.35, .75, u), lerp(.95, .35, u) + Math.sin(ph) * a.k * -.4 * w));
    if (st === 'slam') { const a = .85 / q;
      if (t < a - .12) { H.forEach((h, i) => h.set((i * 2 - 1) * .6, 3.7, -.1)); lean = -.22; snap = 6; } else { H.forEach((h, i) => h.set((i * 2 - 1) * .5, .4, 1.75)); lean = .5; snap = 26; } }
    if (st === 'sweep') { const a = .65 / q, k = t < a ? 0 : smooth(clamp((t - a) / .28)), an = this.side * lerp(-2.1, 1.7, k); H[this.side < 0 ? 1 : 0].set(Math.sin(an) * 1.9, 1.15, Math.cos(an) * 1.9); twist = this.side * lerp(-.7, .8, k); snap = t < a ? 6 : 30; }
    if (st === 'rush') { H.forEach((h, i) => h.set((i * 2 - 1) * (t < .7 ? 1.6 : .8), 1.3, t < .7 ? -.8 : 1.5)); lean = t < .7 ? -.2 : .45; snap = t < .7 ? 6 : 20; }
    if (st === 'chop') { const a = .95 / q, i = this.arms.indexOf(this.arm), o = 1 - i; if (H[i]) { if (t < a - .12) { H[i].set(this.arm.k * .3, 3.7, -.5); H[o].set(-this.arm.k * 1.3, .9, .7); lean = -.24; twist = -this.arm.k * .35; snap = 7; } else { H[i].set(0, .1, 2.75); H[o].set(-this.arm.k * 1.2, 1.3, -.8); lean = .82; twist = this.arm.k * .25; snap = 27; } } }
    if (st === 'flurry') { const i = Math.max(0, LANDS.flurry.findIndex(a => t < a / q + .3)), last = t > LANDS.flurry[2] / q + .3, j = last ? 2 : i, a = LANDS.flurry[j] / q, sd = this.side * (j % 2 ? -1 : 1), k = t < a ? 0 : smooth(clamp((t - a) / .24)), an = sd * lerp(-1.75, 1.35, k); H[sd < 0 ? 1 : 0].set(Math.sin(an) * 1.8, lerp(1.7, .9, k), Math.cos(an) * 1.8); twist = sd * lerp(-.55, .6, k); lean = .12 + k * .15; snap = t < a ? 11 : 30; }
    if (st === 'spin') { const k = clamp((t - .7) / 1.2), an = this.side * (t < .7 ? -1.1 * smooth(clamp(t / .5)) : lerp(-1.1, TAU * 2, k + (k - k * k) * .25)); twist = t > 1.9 ? this.side * TAU * 2 : an; lean = .06; snap = t < .7 ? 7 : 34; H.forEach((h, i) => { const b = an + (i ? 1 : -1) * Math.PI / 2; h.set(Math.sin(b) * 2, .22, Math.cos(b) * 1.55); }); }
    if (st === 'quake') { const a = .95 / q; if (t < a - .12) { H.forEach((h, i) => h.set((i * 2 - 1) * 1.15, 3.3, .2)); lean = -.3; snap = 6; } else { H.forEach((h, i) => h.set((i * 2 - 1) * 1.05, .12, 1.15)); lean = .45; snap = 28; } }
    if (st === 'leap') { const a = .65 / q, b = 1.4 / q; if (t < a) { H.forEach((h, i) => h.set((i * 2 - 1) * 1.5, .5, -.9)); lean = .4; } else if (t < b - .14) { H.forEach((h, i) => h.set((i * 2 - 1) * 1.1, 3.4, .2)); lean = -.15; snap = 12; } else { H.forEach((h, i) => h.set((i * 2 - 1) * 1, .15, 1.4)); lean = .5; snap = 28; } }
    if (st === 'hurl') { const i = this.arms.indexOf(this.arm), a = 1.05 / q; if (H[i]) { const k = this.arm.k; if (t < a * .42) { H[i].set(k * 1.05, .05, 1.25); lean = .45; twist = -k * .3; snap = 10; } else if (t < a + .02) { H[i].set(k * .75, 3.3, -.7); lean = -.28; twist = k * .5; snap = 9; } else { H[i].set(k * .1, 1.5, 2.3); lean = .4; twist = -k * .5; snap = 26; } } }
    if (st === 'buck') { const k = clamp((t - .55) * 3) * clamp((1.6 - t) * 3); H.forEach((h, i) => h.set((i * 2 - 1) * (t < .55 ? .7 : 1.9), t < .55 ? .5 : 2.2, t < .55 ? .9 : 0)); lean = (t < .55 ? .4 : -.1) + Math.sin(t * 21) * .22 * k; twist = Math.sin(t * 16) * .7 * k; snap = t < .55 ? 7 : 22; }
    if (st === 'recoil') { H.forEach((h, i) => h.set((i * 2 - 1) * 1.7, 2.3, -.7)); lean = -.35; snap = 24; }
    if (st === 'stagger') { H.forEach((h, i) => h.set((i * 2 - 1) * 1.6, .5, -.3)); lean = -.3 + Math.sin(t * 9) * .05; }
    // whatever it has lost, the rest makes up for
    const a0 = { slam: .85 / q, chop: .95 / q, quake: .95 / q, sweep: .65 / q }[st]; let coil = 0, jar = 0; if (a0) { coil = t < a0 - .12 ? smooth(clamp(t / (a0 - .12))) : 0; jar = t > a0 ? clamp(1 - (t - a0) / .5) ** 2 : 0; if (st === 'sweep') twist -= this.side * coil * .45; else { lean -= coil * .2; if (coil) for (const h of H) { h.y -= (1 - coil) * .9; h.z -= coil * .35; h.x += Math.sin(t * 55) * .035 * coil * coil; } } } // it goes on gathering itself until it lets go, and the blow jars all of it
    const lame = this.lame, bare = !this.armed.length, idle = st === 'stalk' || st === 'waking' || st === 'home' || st === 'settle', c = this.age = (this.age || 0) + dt, mm = this.maim = Math.max(0, (this.maim || 0) - dt * 1.1), hurt = smooth(clamp(mm * 2.2)); let tilt = 0, sit = coil * .1 + jar * .26, hop = 0, reach = 0; if (st !== 'sweep' && st !== 'spin') this.tw = angDiff(0, this.tw || 0);
    if (st === 'leap') { const a = .65 / q, b = 1.4 / q; sit = t < a ? K.hip * .55 : t > b ? K.hip * .5 * clamp(1 - (t - b) * 1.6) : 0; if (t > a && t < b) hop = Math.sin((t - a) / (b - a) * Math.PI) * 2; } if (st === 'quake') { const a = .95 / q, k = clamp((t - a + .4) / .4); hop = k < 1 ? Math.sin(k * Math.PI) * .45 : 0; }
    if (idle && this.headless && lame < 2) { H.forEach((h, i) => h.set((i * 2 - 1) * (.75 + Math.sin(c * 1.3 + i) * .35), 1.25 + Math.sin(c * 2.1 + i * 2) * .3, 1.25 + Math.sin(c * 1.7 + i * 3) * .3)); tilt += Math.sin(c * 1.6) * .11; lean += .1 + Math.sin(c * 1.1) * .08; }
    if (this.four && lame < 2) for (const l of this.legs) if (l.cut) { tilt -= l.k * .09; lean += l.z * .12; sit += .06; } // it sags towards the missing corner
    if (lame === 1 && !this.four) { const l = this.legs.find(l => l.cut), i = l.k < 0 ? 0 : 1, up = Math.abs(Math.sin(ph)); hop = up * .42 * w; sit = .1; tilt -= l.k * (.13 + .1 * (1 - up) * w); if (idle && this.arms[i].cut < 2) { H[i].set(l.k * 1.35, .12 + up * .5 * w, .35 + Math.cos(ph) * .5 * w); tilt -= l.k * .1; } if (st === 'rush' && t > .65) hop = Math.sin(clamp((t - .65) / .6) * Math.PI) * 1.1; }
    if (lame === 2) { sit = K.hip + .06; if (idle) { lean += bare ? .15 + Math.sin(ph * 2) * .45 * w : .32 + Math.sin(ph * 2) * .1 * w; hop = bare ? Math.max(0, Math.sin(ph * 2)) * .4 * w : 0; tilt += Math.cos(ph) * .16 * w; reach = Math.sin(ph * 2) * .22 * w; H.forEach((h, i) => { const a = ph + i * Math.PI; h.set((i * 2 - 1) * 1.05, .1 + Math.max(0, Math.cos(a)) * .7 * w, 1.05 + Math.sin(a) * .65 * w); }); } if (st === 'rush' && t > .65) hop = Math.sin(clamp((t - .65) / .6) * Math.PI) * 1.3; if (st === 'slam') H.forEach(h => h.y = Math.min(h.y, 3)); }
    if (bare) { if (st === 'slam') { const a = .85 / q; lean = t < a - .12 ? -.6 : .95; hop += t < a - .12 ? .15 : 0; reach += t < a - .12 ? -.3 : .7; snap = t < a - .12 ? 6 : 26; } // nothing left to hit with but itself
      if (st === 'sweep') { const a = .65 / q, k = t < a ? 0 : smooth(clamp((t - a) / .45)); twist = this.side * lerp(-.8, TAU, k); snap = t < a ? 6 : 40; hop += Math.sin(k * Math.PI) * .35; reach += Math.sin(k * Math.PI) * .7; } if (st === 'rush') lean += t < .7 ? -.15 : .4; }
    else if (this.armed.length === 1) { const k = this.armed[0].k; tilt -= k * .09; if (st === 'slam') { const a = .85 / q; twist = k * (t < a - .12 ? .55 : -.5); H[k < 0 ? 0 : 1].x *= .4; } if (st === 'sweep') twist *= 1.5; } // one arm has to do the work of two
    if (hurt > 0) { tilt += Math.sin(mm * 17) * .2 * mm; if (idle) { sit += hurt * .22; lean += hurt * .22; if (this.maimed) this.arms.forEach((a, i) => { if (a !== this.maimed && a.cut < 2) H[i].lerp(V(this.maimed.k * .75, 1.2, .95), hurt); }); } } // it clutches the place
    this.arms.forEach((a, i) => { if (a.cut === 2) H[i].set(a.k * (1.7 + Math.sin(c * 7) * .15), 1.5 + Math.sin(c * (6 + mm * 26) + i) * (.35 + mm * .7) + (st === 'slam' && t < .7 ? 1 : 0), .5 + Math.cos(c * 5) * .3); }); // a stump still tries
    for (const h of H) { h.x *= .6 + K.sw * .4; h.y = h.y > 1 ? 1 + (h.y - 1) * K.ky : h.y; if (h.z > 0) h.z *= K.kz; } if (this.short) for (const h of H) if (h.y > 1) h.y = Math.max(1, h.y - this.sunk);
    this.sit = damp(this.sit || 0, sit, 7, dt); this.sunk = Math.min(this.short, this.sunk + dt * (this.fell = this.sunk < this.short ? (this.fell || 0) + 14 * dt : 0)); this.drums.forEach(d => d.g.position.y = d.y - this.sunk); this.hop = damp(this.hop || 0, hop, 22, dt); this.tip = damp(this.tip || 0, tilt, 8, dt); this.reach = damp(this.reach || 0, reach, 16, dt);
    this.flash = Math.max(0, this.flash - dt * 7); this.clay.emissiveIntensity = this.flash * .55; this.clay.color.set(this.tint).lerp(SCORCH, .85 * (1 - clamp(this.hp / this.max))); // no bars: the clay blackens as it is hurt, and shakes when it is about to break
    const glint = this.due < .24; this.glowS = damp(this.glowS || 1, glint ? 2.1 : 1, 30, dt); this.eyes.forEach(e => e.scale.setScalar(this.glowS));
    this.glow.color.set(st === 'asleep' ? C.ink : glint ? 0xffffff : st in TEAL && t < TEAL[st] / (st === 'quake' ? q : 1) ? C.glaze : st === 'stagger' ? C.clayDark : C.ember);
    this.leanV = (this.leanV || 0) + ((lean - this.lean) * 150 - (this.leanV || 0) * 14) * dt; this.lean += this.leanV * dt; /* so much weight overshoots, and rocks back */ this.tw = damp(this.tw || 0, twist, snap, dt);
    this.g.position.copy(this.pos); this.g.position.y -= (1 - smooth(this.risen)) * (this.crown + .6) * this.s; const edge = st === 'dead' || st === 'stagger' ? 0 : clamp((this.post / this.postMax - .55) / .45); this.g.position.x += Math.sin(this.phase + performance.now() * .07) * .05 * edge + Math.sin(performance.now() * .11) * .09 * this.flash; /* and it judders while a blow bites */ this.g.rotation.y = this.face; const y = lerp(-.15, K.hip, u) + Math.abs(Math.cos(ph)) * .15 * w * (lame ? 0 : 1) - this.sit * u + this.hop;
    this.reel = damp(this.reel || 0, 0, 5, dt); this.body.position.y = y - this.reel * .22; this.body.position.z = -this.reel * .3 + this.reach; this.body.rotation.set(this.lean, this.tw, -Math.cos(ph) * .085 * w * (lame ? 0 : 1) + this.tip); const over = this.body.position.x = Math.cos(ph) * .1 * w * (lame ? 0 : 1), br = Math.sin(c * (st === 'asleep' ? 1.1 : 2.2)) * (st === 'asleep' ? .022 : .008) + jar * .07; this.body.scale.set(1 + br * .6, 1 - br, 1 + br * .6); /* from one foot to the other, and it breathes */ this.head.rotation.x = lerp(.6, -this.lean * .5, u); this.head.position.set(0, lerp(K.head[0] - .25, K.head[0], u) - this.sunk, K.head[1]);
    this.arms.forEach((a, i) => {
      a.H.lerp(H[i], 1 - Math.exp(-snap * dt)); a.S.set(a.k * K.sw, K.sh - this.sunk, K.sz).applyEuler(this.body.rotation); a.S.y += y; a.S.x += over; a.S.z += this.reach; a.sh.position.copy(a.S);
      const h = a.H.clone(); elbow(a.S, h, K.up, K.lo, V(a.k, .2, -.7), a.E); stretch(a.up, a.S, a.E); a.el.position.copy(a.E); a.fore.position.copy(h); a.fore.quaternion.setFromUnitVectors(UP, h.sub(a.E).normalize());
    });
    if (this.four) for (const l of this.legs) { const p = ph + (l.k * l.z > 0 ? Math.PI : 0), up = Math.max(0, Math.cos(p)) * w; l.m.position.set(l.k * (.98 + (lame === 2 ? .2 : 0)), K.ll * .45 * u + (l.cut ? .15 - this.sit * .4 : up * .3) + this.hop, l.z * 1.15 + Math.sin(p) * .45 * w); l.m.rotation.set(-Math.sin(p) * .3 * w, 0, l.k * (.3 + (lame === 2 ? .5 : 0))); }
    else for (const l of this.legs) { const p = ph + (l.k > 0 ? Math.PI : 0); const one = lame === 1; l.m.position.set(l.k * (one && !l.cut ? .28 : .5 * (.35 + K.sw * .65)), K.ll * .47 * u + (one ? 0 : st === 'leap' || st === 'quake' ? this.hop : 0) + (one ? this.hop + (l.cut ? .12 : 0) : lame ? -.12 : Math.max(0, Math.cos(p)) * .25 * w), one ? (l.cut ? -.25 : Math.cos(ph * 2) * .18 * w) : lame ? -.35 + this.reach : Math.sin(p) * .45 * w); l.m.rotation.x = damp(l.m.rotation.x, lame === 2 ? .9 : one && l.cut ? .5 : 0, 7, dt); }
  }
}
const UP = V(0, 1, 0), SCORCH = new T.Color(0x2b1a30);
