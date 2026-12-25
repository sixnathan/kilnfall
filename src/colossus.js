import * as T from 'three';
import { V, C, mat, mesh, clamp, lerp, smooth, damp, angDiff, rnd, stretch, elbow, veil } from './util.js';
import { height, solids, wide } from './land.js';
import { entire, props, RAW } from './cleave.js';

/* THE COLOSSUS. A hill at the edge of the basin that turns out to be somebody. Strike it and it gets up.

   It is beaten from the ground upwards, and what it is made of can be climbed and stood on while it moves:
     1  it walks. Cut its ankles, or climb a leg and drive the sword in, until both legs give way;
     2  it has come down on its belly. Climb on to its hips and break the three seals set round its chest, and the glazed tiles fall off;
     3  climb the bare chest, then the head, and break the crown.
   It keeps the golems' rules: white means parry, teal means jump or get out of the way, and a boulder can be sent back. */

const HIPS = 5.5, CHEST = 6, HEAD = 4.4; // how tall each storey is
const STAND = 9, KNEEL = -.6, SLEEP = -3.9; // how high the lowest one rides above the ground
const UPPER = 10.5, LOWER = 10.5, EDGE = 33, STEP = 1.15, TAU = Math.PI * 2, UP = V(0, 1, 0);
const LANDS = { slam: 1.25, swat: 1.15 }, TEAL = { stomp: 1.3, quake: 1.2, shudder: 1.1, kick: 1.1 };

/** A storey of rock: round enough to walk on, rough enough to look like a hill. */
function crag(prof, n, m, top, parent) {
  const pts = [[0, prof[0][1]], ...prof, [0, prof[prof.length - 1][1]]].map(p => new T.Vector2(...p)), g = new T.LatheGeometry(pts, n), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), k = 1 + (Math.sin(a * 3 + y * 1.7) * .03 + Math.sin(a * 5 - y * 2.3) * .025) * (Math.hypot(x, z) > .1 ? 1 : 0); P.setX(i, x * k); P.setZ(i, z * k); }
  mesh(g, m, 0, 0, 0, parent); const [r, y] = prof[prof.length - 1]; mesh(new T.CylinderGeometry(r * 1.01, r * 1.05, .5, n), top, 0, y - .235, 0, parent);
}

export class Colossus {
  constructor(scene, x, z) {
    Object.assign(this, { scene, pos: V(x, height(x, z), z), face: Math.atan2(-x, -z), phase: 0, state: 'asleep', t: 0, hips: SLEEP, v: 0, cool: 1, s: 3.6, r: 9, h: 1, boss: true, tint: 0x9a6a62, ride: 0, flash: 0, jolt: 0, look: 0, last: '', side: 1, spot: V(), next: 0, clock: 0, sunk: 0 });
    const g = this.g = new T.Group(); scene.add(g); const v = m => veil(m, 1.1);
    const rock = v(mat(this.tint)), deep = v(mat(0x6d4a5c)), moss = v(mat(0x4f9a78)), leaf = v(mat(0x3c8574)), bark = v(mat(0x7a4a3c)), pale = v(mat(0xe9c7a0)), tile = v(mat(0x2f8f8c));
    this.glow = v(new T.MeshBasicMaterial({ color: C.ink })); const ball = (r, d = 0) => new T.IcosahedronGeometry(r, d), cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n);
    const tier = (prof, tall, n) => { const o = new T.Group(); g.add(o); crag(prof, n, rock, moss, o); const s = { titan: this, x, z, r: Math.max(...prof.map(p => p[0])), y: 0, s: 1, prof, lid: prof[prof.length - 1][0], top: 0, base: 0, climb: true, turn: 0, dx: 0, dy: 0, dz: 0, face: this.face, tall }; solids.push(s); return { g: o, s }; };
    const A = this.A = tier([[6.8, 0], [9, 1.6], [8.8, HIPS]], HIPS, 13), B = this.B = tier([[5.5, 0], [5.9, 2.6], [5, CHEST]], CHEST, 11), H = this.H = tier([[2.3, 0], [2.9, 1.5], [2.5, HEAD]], HEAD, 9); this.tiers = [A, B, H];
    const tree = (o, a, r, y, k) => { const t = new T.Group(); t.position.set(Math.sin(a) * r, y, Math.cos(a) * r); t.scale.setScalar(k); o.g.add(t); mesh(cyl(.12, .2, 1.6, 5), bark, 0, .8, 0, t); mesh(ball(.95), leaf, 0, 2, 0, t).rotation.y = a; mesh(ball(.6), moss, .5, 2.5, .2, t); };
    [[.75, 7.7, 1.2], [-1.1, 6.6, .8], [2.7, 7.9, 1.35], [3.6, 6.7, .9]].forEach(([a, r, k]) => tree(A, a, r, HIPS, k)); [[1, 4.2, .8], [-2.4, 4.1, 1]].forEach(([a, r, k]) => tree(B, a, r, CHEST, k));
    for (const [a, h] of [[-.7, 1.7], [-.95, .8], [1.25, 1.1]]) mesh(cyl(.32, .38, h), pale, Math.sin(a) * 8.1, HIPS + h / 2, Math.cos(a) * 8.1, A.g); // somebody once built up here
    for (let i = 0; i < 9; i++) { const a = i * 2.4, o = mesh(ball(rnd(.5, 1.1)), i % 2 ? deep : rock, Math.sin(a) * 8.7, rnd(.8, 4.4), Math.cos(a) * 8.7, A.g); o.rotation.set(a, a, 0); }
    // glazed tiles all round the chest: nothing to hold on to until they are gone
    this.tiles = []; for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU, o = mesh(new T.BoxGeometry(3.7, 4.3, .45), i % 2 ? tile : pale, Math.sin(a) * 5.75, 3.05, Math.cos(a) * 5.75, B.g); o.rotation.set(-.05, a, 0, 'YXZ'); this.tiles.push(o); }
    // the face: a brow, two deep eyes, a jaw of broken pillars
    mesh(new T.BoxGeometry(4.4, .75, 1.3), deep, 0, 3.15, 2.2, H.g); this.eyes = [-1, 1].map(k => mesh(new T.BoxGeometry(.85, .5, .4), this.glow, k * .95, 2.45, 2.75, H.g)); for (let i = -2; i < 3; i++) mesh(cyl(.26, .2, 1 - Math.abs(i) * .15, 5), pale, i * .55, .9, 2.85 - Math.abs(i) * .15, H.g);
    [-1, 1].forEach(k => { const o = mesh(new T.ConeGeometry(.6, 3.4, 5), pale, k * 2.9, 4.1, 0, H.g); o.rotation.z = -k * .6; });
    // marks: the places where it can be hurt
    const mark = (id, hp, r, s) => { const m = { titan: this, id, hp, max: hp, pos: V(), r, s, h: .5, state: 'mark', tint: this.tint, flash: 0, m: v(new T.MeshBasicMaterial({ color: C.ink })), hit: (...a) => this.hurt(m, ...a) }; return m; };
    this.legs = [-1, 1].map(k => { const o = new T.Group(); g.add(o); const shaft = mesh(cyl(2.1, 1.8, 1, 9), rock, 0, 0, 0, o); mesh(cyl(1.95, 2.5, 1.5, 9), deep, 0, .75, 0, o); for (let i = -1; i < 2; i++) mesh(ball(.75), pale, i * 1.15, .45, 2.05 - Math.abs(i) * .3, o);
      const m = mark('leg', 15, 2.35, 1.4), ring = mesh(cyl(2.14, 2.24, .5, 9), m.m, 0, 1.95, 0, o), knot = [0, 1, 2, 3].map(i => mesh(new T.OctahedronGeometry(.55), m.m, Math.sin(i * TAU / 4) * 1.95, 5.2, Math.cos(i * TAU / 4) * 1.95, o)), s = { titan: this, leg: true, x, z, r: 2.5, y: 0, s: 1, prof: [[2.5, 0], [2.2, 1.5], [2.05, 9]], top: -99, base: 99, lid: 0, climb: true, cap: true, turn: 0, dx: 0, dy: 0, dz: 0, face: 0 }; solids.push(s); o.visible = false;
      return { k, g: o, shaft, m, s, ring, knot, x: 0, z: 0, y: 0, t: 1, a: V(), b: V() }; });
    this.seals = [0, 2.2, -2.2].map(a => { const m = mark('seal', 8.5, .85, 1); m.a = a; const o = m.g = new T.Group(); o.position.set(Math.sin(a) * 5.95, 1.6, Math.cos(a) * 5.95); o.rotation.y = a; B.g.add(o); const w = mesh(new T.TorusGeometry(1.05, .24, 5, 8), deep, 0, 0, .15, o); m.gem = mesh(new T.OctahedronGeometry(.85), m.m, 0, 0, .1, o); w.castShadow = false; return m; });
    this.crown = mark('crown', 30, .8, 1); this.gems = [[0, 0, 1.5, .55], [.55, .2, .95, .4], [-.45, .35, 1.05, .4], [.05, -.55, .85, .42]].map(([a, b, h, r]) => { const o = mesh(new T.ConeGeometry(r, h, 5), this.crown.m, a, HEAD + h / 2 - .05, b, H.g); o.rotation.set(b * .4, 0, -a * .4); return o; });
    this.post = { titan: this, x, z, r: .72, top: -99, y: 0, base: 99, lid: 0 }; solids.push(this.post); this.marks = [...this.legs.map(l => l.m), ...this.seals, this.crown];
    this.arms = [-1, 1].map(k => { const o = { k, up: mesh(cyl(1.15, 1.35, 1, 7), deep, 0, 0, 0, g), lo: mesh(cyl(1.75, 1.05, 1, 8), rock, 0, 0, 0, g), sh: mesh(ball(2.15, 1), moss, 0, 0, 0, g), el: mesh(ball(1.45), deep, 0, 0, 0, g), hand: new T.Group(), S: V(), E: V(), H: V() }; g.add(o.hand); mesh(ball(1.9, 1).scale(1.1, .85, 1.1), rock, 0, 0, 0, o.hand); for (let i = -1; i < 2; i++) mesh(ball(.8), deep, i * 1.1, -.35, 1.45 - Math.abs(i) * .2, o.hand); mesh(cyl(2.2, 2.2, .55, 8), this.glow, 0, .7, 0, o.hand); return o; });
    this.place(0); this.arms.forEach(a => { this.rest(a, a.H); }); this.pose(0);
  }
  get heart() { return this.hips + 4; }
  get awake() { return this.phase > 0 && this.phase < 4; }
  get due() { const l = LANDS[this.state]; return l === undefined || this.done ? 9 : l - this.t; }
  go(s) { if (this.rock && s !== 'hurl') this.fumble(); this.state = s; this.t = 0; this.done = false; }
  fumble() { const b = this.rock; this.rock = null; if (b && !b.dead) { b.held = false; b.v = V(); b.w = V(1, 0, 1); } }
  /** Can this be hurt just now? */
  open(m) { return m.state !== 'dead' && (this.phase === 0 ? m.id === 'crown' : this.phase === 1 ? m.id === 'leg' && this.hips > 4 : this.phase === 2 ? m.id === 'seal' && this.state !== 'fall' : this.phase === 3 && m.id === 'crown'); }
  wake(G) { if (this.phase) return; this.phase = 1; this.go('rise'); G.sound('wake'); G.sound('groan'); G.sound('boom'); this.legs.forEach(l => { const p = this.at(l.k * 4.6, 0); l.x = p.x; l.z = p.z; l.y = 0; l.g.visible = true; }); }
  /** A place given to its left and in front of it. */
  at(side, ahead) { const s = Math.sin(this.face), c = Math.cos(this.face); return V(this.pos.x + side * c + ahead * s, 0, this.pos.z - side * s + ahead * c); }
  hurt(k, m, from, boost, G) {
    if (this.phase === 0) { this.wake(G); return true; } if (!this.open(k)) { G.sound('clink'); return false; }
    k.hp -= m.dmg * boost; k.flash = 1; this.flash = 1; this.jolt = Math.max(this.jolt, .12); if (k.hp > 0) return true;
    k.state = 'dead'; G.crumble(k, G.at ?? k.pos); this.cool = Math.max(this.cool, 1.4);
    if (k.id === 'leg') this.legs.every(l => l.m.state === 'dead') ? this.go('buckle') : this.go('reel');
    else if (k.id === 'seal') { k.gem.visible = false; this.seals.every(o => o.state === 'dead') ? this.shed(G) : this.go('reel'); }
    else { this.phase = 4; this.go('dying'); G.sound('groan'); G.sound('crack'); }
    return true;
  }
  /** The knight, hanging on, drives the sword in. */
  pierce(s, m, p, h, G) {
    if (this.phase === 0) { this.wake(G); return; } const l = this.legs.find(l => l.s === s), k = l ? l.m : s === this.H.s ? this.crown : null; if (!k || !this.open(k)) { G.chip(p, new T.Color(this.tint)); return; }
    G.at = p; if (this.hurt(k, { ...m, dmg: m.dmg * 1.35 }, h.pos, h.counter > 0 ? 2 : 1, G)) G.impact(p, m, k);
  }
  /** The tiles come off its chest, and there is something to climb. */
  shed(G) { this.phase = 3; this.go('reel'); this.g.updateMatrixWorld(true); for (const o of this.tiles) { const p = o.getWorldPosition(V()), v = p.clone().sub(this.pos).setY(0).normalize().multiplyScalar(rnd(6, 10)); G.cleaver.toss(entire([o]), v.setY(rnd(4, 8)), V(rnd(-4, 4), rnd(-2, 2), rnd(-4, 4)), RAW.clay); o.visible = false; } this.B.s.climb = true; G.sound('shatter'); G.sound('boom'); G.quiver(.5, this.pos); }
  parried(G) { this.go('reel'); }
  /** Its own boulder comes back. True if it hit. */
  batter(b, G) { if (!this.awake) return false; const p = b.g.position; if (!this.tiers.some(({ s }) => p.y > s.base - 1 && p.y < s.top + 1 && Math.hypot(p.x - s.x, p.z - s.z) < s.r + b.r * .5)) return false; const k = this.marks.filter(m => this.open(m)).sort((a, c) => a.pos.distanceTo(p) - c.pos.distanceTo(p))[0]; if (this.phase < 4 && this.state !== 'fall' && this.state !== 'buckle' && this.state !== 'rise') this.go('reel'); if (k) { G.at = k.pos.clone(); this.hurt(k, { dmg: 5 }, p, 1, G); } G.quiver(.4, p); G.sound('boom'); return true; }
  /** Which storey the knight is on: 0 for the ground, 1 hips, 2 chest, 3 head. */
  storey(h) { const y = h.pos.y + h.y; let n = 0; if (h.state === 'climb') return 0; this.tiers.forEach(({ s }, i) => { if (y > s.top - .4 && Math.hypot(h.pos.x - s.x, h.pos.z - s.z) < s.lid + .3) n = i + 1; }); return n; }
  /** Something a blow can come from. */
  from(p) { return { pos: p, boss: true, s: 3, r: 2, h: 1, state: 'blow', tint: this.tint, parried: G => this.parried(G) }; }
  update(dt, hero, G) {
    this.t += dt; this.clock += dt; const st = this.state, t = this.t, dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), on = this.on = this.storey(hero), held = this.held = hero.state === 'climb' && hero.hold?.titan === this, there = hero.state !== 'dead' && G.fight && dist < 60; this.ride = held ? this.ride + dt : 0;
    let turn = 0, hips = this.phase === 0 ? SLEEP : this.phase === 1 ? STAND : KNEEL, quick = this.phase === 3 ? 1.12 : 1;
    if (st === 'rise') { const k = smooth(clamp(t / 4)); this.hips = lerp(SLEEP, STAND, k); G.quiver(.12, this.pos); if (Math.random() < dt * 40) { const a = rnd(TAU); G.dust(V(this.pos.x + Math.sin(a) * 9, this.pos.y + .3, this.pos.z + Math.cos(a) * 9), 6); } if (t > 4) { G.sound('groan'); G.quiver(.4, this.pos); this.go(on || held ? 'shudder' : 'stalk'); this.cool = 1.4; } }
    else if (st === 'stalk') {
      this.cool -= dt * quick; turn = this.phase === 1 ? .55 : on || held ? 0 : .4;
      if (this.ride > (this.phase === 1 ? 5.5 : 7)) { this.ride = 0; this.go(hero.hold.leg ? 'kick' : 'shudder'); G.sound('groan'); }
      else if (there && this.cool < 0 && !held && !this.legs.some(l => l.t < 1)) { const l = on ? ['swat', 'shudder', 'swat'] : dist > 17 ? ['hurl'] : this.phase === 1 ? ['slam', 'stomp', 'slam'] : ['slam', 'quake', 'slam'], n = l.filter(a => a !== this.last); if (on || dist < 26 + rnd(12)) { this.last = rnd() < .35 ? l[0] : (n.length ? n : l)[Math.floor(rnd((n.length || l.length)))]; this.go(this.last); this.side = angDiff(this.face, want) < 0 ? -1 : 1; if (this.last === 'swat') this.side = rnd() < .5 ? -1 : 1; G.sound('groan'); } }
    }
    else if (st === 'slam') { if (this.phase === 1) hips = STAND - 3; if (t < .95) { turn = .5; this.spot.copy(hero.pos); const d = Math.min(dist, 15.5), a = this.face + clamp(angDiff(this.face, want), -1.9, 1.9); this.spot.set(this.pos.x + Math.sin(a) * d, 0, this.pos.z + Math.cos(a) * d); }
      if (!this.done && t > LANDS.slam) { this.done = true; const p = this.spot.clone(); p.y = height(p.x, p.z); this.crush(p, 3, G); const f = V(this.pos.x - hero.pos.x, 0, this.pos.z - hero.pos.z).normalize().multiplyScalar(1.5).add(hero.pos); f.y = p.y; G.shock(this.from(f), p, 3.5, 1); if (this.state !== 'slam') return this.place(dt, hero); G.quiver(.35, p); } if (t > 2.7) this.end(); }
    else if (st === 'stomp') { const l = this.legs[this.foot ??= Math.hypot(this.legs[0].x - hero.pos.x, this.legs[0].z - hero.pos.z) < Math.hypot(this.legs[1].x - hero.pos.x, this.legs[1].z - hero.pos.z) ? 0 : 1], a = TEAL.stomp; l.y = t < a - .16 ? smooth(clamp(t / .8)) * 4 : Math.max(0, 4 * (1 - (t - a + .16) / .16)); if (!this.done && t > a) { this.done = true; l.y = 0; this.land(l, G, hero, true); const p = V(l.x, height(l.x, l.z), l.z); G.wave(this.from(p), p.clone(), 2.6, 21); } if (t > 2.4) { this.foot = null; this.end(); } }
    else if (st === 'quake') { if (!this.done && t > TEAL.quake) { this.done = true; const p = this.pos.clone(); G.wave(this.from(p), p.clone(), 9, 24); G.quiver(.5, p); } if (t > 2.5) this.end(); }
    else if (st === 'shudder') { this.jolt = Math.max(this.jolt, t < TEAL.shudder ? .1 + t * .12 : 0); if (!this.done && t > TEAL.shudder) { this.done = true; if (held) G.shake(this); else if (on) { const s = this.tiers[on - 1].s, p = V(s.x, s.top, s.z), in_ = on === 3 ? .8 : this.tiers[on].s.prof[0][0]; G.wave(this.from(p), p.clone(), in_ - 1.2, s.lid + .4, s.top); } G.sound('boom'); G.quiver(.4, this.pos); } if (t > 2) this.end(); }
    else if (st === 'kick') { this.jolt = Math.max(this.jolt, .06 + t * .1); if (!this.done && t > TEAL.kick) { this.done = true; if (held) G.shake(this); } if (t > 1.8) this.end(); }
    else if (st === 'swat') { const s = this.tiers[Math.max(0, on - 1)].s; if (t < .85) { this.spot.set(Math.atan2(hero.pos.x - s.x, hero.pos.z - s.z), hero.pos.y, Math.max(2.4, Math.hypot(hero.pos.x - s.x, hero.pos.z - s.z))); this.pivot = s; }
      if (!this.done && t > LANDS.swat) { this.done = true; const a = Math.atan2(hero.pos.x - this.pivot.x, hero.pos.z - this.pivot.z), sd = this.swing > 0 ? 1 : -1; if (on && Math.abs(hero.pos.y - this.spot.y) < 1 && Math.abs(angDiff(a, this.spot.x)) * this.spot.z < 2.6) { const f = hero.state === 'guard' ? hero.face : a + Math.PI, p = V(hero.pos.x + Math.sin(f) * 1.4 - Math.cos(a) * sd * .8, hero.pos.y, hero.pos.z + Math.cos(f) * 1.4 + Math.sin(a) * sd * .8); G.strike(this.from(p), 1, 4, 2); if (this.state !== 'swat') return this.place(dt, hero); } G.sound('great'); } if (t > 2.1) this.end(); }
    else if (st === 'hurl') { turn = t < 1.1 ? .8 : 0; if (this.phase === 1) hips = STAND - (t < .8 ? 3.5 : 0); if (!this.rock && !this.done && t > .75) { this.rock = G.boulder(this); this.crushed = 0; } if (!this.done && t > 1.75) { this.done = true; const b = this.rock; this.rock = null; if (b && !b.dead) G.fling(this, b); } if (t > 2.7) this.end(); }
    else if (st === 'reel') { this.jolt = Math.max(this.jolt, .05); if (t > 3) this.end(.6); }
    else if (st === 'buckle') { this.jolt = Math.max(this.jolt, .14); hips = STAND - 1; if (Math.hypot(dx, dz) < 10.5 && !on) this.shoo(hero, dt); if (t > 1.1) { this.go('fall'); this.v = 0; this.phase = 2; G.sound('crack'); this.g.updateMatrixWorld(true); this.legs.forEach(l => { const p = V(l.x, 0, l.z), b = G.cleaver.toss(entire([l.g]), p.sub(this.pos).setY(0).normalize().multiplyScalar(4).setY(2), V(rnd(-1, 1), 0, rnd(-1, 1)), RAW.ember); if (b) G.cleaver.burst(b, 2); l.g.visible = false; l.s.top = -99; l.s.base = 99; }); } }
    else if (st === 'fall') { if (dist < 10 && !on) this.shoo(hero, dt); this.v += 22 * dt; this.hips -= this.v * dt; if (this.hips <= KNEEL) { this.hips = KNEEL; this.B.s.climb = false; this.crush(this.pos, 9.5, G, true); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; G.dust(V(this.pos.x + Math.sin(a) * 9.5, this.pos.y + .3, this.pos.z + Math.cos(a) * 9.5), 7); } G.sound('boom'); G.sound('shatter'); G.quiver(.9, this.pos); this.go('reel'); } }
    else if (st === 'dying') { this.jolt = Math.max(this.jolt, .1 + t * .12); G.quiver(.12 + t * .1, this.pos); if (Math.random() < dt * 60) { const a = rnd(TAU), s = this.tiers[Math.floor(rnd(3))].s; G.ember(V(s.x + Math.sin(a) * s.r, lerp(s.base, s.top, rnd()), s.z + Math.cos(a) * s.r)); } if (t > 1.7) { G.toppled(this); this.dispose(); this.gone = true; return; } }
    if (this.awake && st !== 'rise' && st !== 'fall') this.hips = damp(this.hips, hips, st === 'slam' && t > 1 ? 9 : 2.6, dt);
    if (!there) turn = 0; this.tv = damp(this.tv || 0, clamp(angDiff(this.face, want) * 2, -turn, turn), 3, dt); if (this.awake) this.face += this.tv * dt; if (this.phase === 1) this.walk(dt, hero, G, dist, want, st === 'stalk' && there);
    this.look = damp(this.look, this.awake && on < 3 && !(held && hero.hold === this.H.s) ? clamp(angDiff(this.face, want), -1, 1) : this.look, 2, dt); this.place(dt, hero); this.pose(dt, hero);
    if (this.rock && !this.rock.dead) this.rock.g.position.copy(this.palm()).y += 1.7;
  }
  end(c = rnd(1.1, 2.1)) { this.go('stalk'); this.cool = c; }
  palm() { return this.arms[this.side < 0 ? 0 : 1].H.clone(); }
  /** Whoever is underneath gets out of the way of it. */
  shoo(h, dt) { const x = h.pos.x - this.pos.x, z = h.pos.z - this.pos.z, d = Math.hypot(x, z) || .1; h.pos.x += x / d * 17 * dt; h.pos.z += z / d * 17 * dt; }
  /** One foot at a time, and the hill comes after. */
  walk(dt, hero, G, dist, want, may) {
    const rising = this.state === 'rise', [a, b] = this.legs, moving = this.legs.find(l => l.t < 1);
    if (moving) { const l = moving; l.t = Math.min(1, l.t + dt / (STEP * (this.legs.some(o => o.m.state === 'dead') ? 1.35 : 1))); const k = smooth(clamp(l.t * 1.08)); l.x = lerp(l.a.x, l.b.x, k); l.z = lerp(l.a.z, l.b.z, k); l.y = Math.sin(Math.min(1, l.t ** .85) * Math.PI) * 2.8; if (l.t === 1) { l.y = 0; this.land(l, G, hero); this.wait = .3; } }
    else if (may && (this.wait = (this.wait || 0) - dt) < 0) {
      const go = clamp(dist - 8, 0, 4.4), c = V(this.pos.x + Math.sin(want) * go, 0, this.pos.z + Math.cos(want) * go), r = Math.hypot(c.x, c.z); if (r > EDGE) c.multiplyScalar(EDGE / r); const l = this.legs[this.next], sx = Math.cos(this.face), sz = -Math.sin(this.face), to = V(c.x + sx * l.k * 4.6, 0, c.z + sz * l.k * 4.6);
      if (Math.hypot(to.x - l.x, to.z - l.z) > 1.3) { l.a.set(l.x, 0, l.z); l.b.copy(to); l.t = 0; } this.next = 1 - this.next;
    }
    if (rising) return; const sway = moving ? Math.sin(moving.t * Math.PI) * -.9 * moving.k : 0, X = (a.x + b.x) / 2 + Math.cos(this.face) * sway, Z = (a.z + b.z) / 2 - Math.sin(this.face) * sway; this.pos.x = damp(this.pos.x, X, 3, dt); this.pos.z = damp(this.pos.z, Z, 3, dt);
  }
  /** A foot comes down, on whatever is there. */
  land(l, G, hero, hard) { const p = V(l.x, height(l.x, l.z), l.z); G.sound('boom'); G.sound('step'); G.quiver(hard ? .5 : .28, p); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; G.dust(V(p.x + Math.sin(a) * 2.8, p.y + .2, p.z + Math.cos(a) * 2.8), 4); } this.crush(p, 3.2, G); const d = Math.hypot(hero.pos.x - p.x, hero.pos.z - p.z); if (d < 3 && hero.over({ pos: p }) < 1.5 && hero.state !== 'climb') G.strike(this.from(p), 1, 6, 1.5, true); this.crush(this.pos, 8.6, G, false, this.pos.y + this.hips + .3); }
  /** Trees, pillars, kilns and golems fare alike. */
  crush(p, r, G, all, above = -99) {
    let n = 0; for (const k of props) { if (k.top <= k.y || k.top < above) continue; const d = Math.hypot(k.x - p.x, k.z - p.z); if (d > r + Math.min(k.r, 1)) continue; const dir = V(k.x - p.x, 0, k.z - p.z); if (dir.lengthSq() < .01) dir.set(1, 0, 0); dir.normalize(); if (k.first || k.top - k.y < 1.2) { k.first ??= { parts: k.parts, top: k.top, solidTop: k.solid.top, lid: k.solid.lid }; G.cleaver.vanish(k); } else if (n++ < 4) G.cleaver.cut(k, (k.y + k.top) / 2, V(rnd(-.2, .2), 1, rnd(-.2, .2)).normalize(), dir, G.now); k.back = G.now + 90; }
    if (n) G.sound('crack'); if (above < 0) for (const g of G.golems) if (g.state !== 'dead' && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < r + g.r * .5) { G.at = g.pos.clone(); g.hit({ dmg: 9, post: 9, push: 9, side: 0, stop: 0 }, p, 1, G); }
  }
  /** Set every storey where it now is, and take whoever is standing on it along. */
  place(dt, hero) {
    this.pos.y = dt ? damp(this.pos.y, height(this.pos.x, this.pos.z), 2, dt) : height(this.pos.x, this.pos.z); let y = this.pos.y + this.hips - this.sunk; const list = [];
    this.tiers.forEach(({ g, s }, i) => { const f = this.face + (i === 2 ? this.look : 0); list.push([s, this.pos.x, y, this.pos.z, f, y + s.tall]); g.rotation.y = f; g.position.set(this.pos.x, y, this.pos.z); y += s.tall; });
    const up = this.phase === 1; for (const l of this.legs) if (up) { const b = height(l.x, l.z) + l.y - (this.state === 'rise' ? (1 - smooth(clamp(this.t / 4))) * 9 : 0), tall = this.pos.y + this.hips + 2 - b; list.push([l.s, l.x, b, l.z, this.face, Math.min(this.pos.y + this.hips + .4, b + 11)]); l.g.position.set(l.x, b, l.z); l.g.rotation.y = this.face; l.shaft.scale.y = Math.max(1, tall); l.shaft.position.y = tall / 2; l.m.pos.set(l.x, b, l.z); }
    let under = null; if (hero && hero.state !== 'climb') for (const { s } of this.tiers) if (Math.abs(hero.pos.y - s.top) < .45 && Math.hypot(hero.pos.x - s.x, hero.pos.z - s.z) < s.lid) under = s;
    for (const [s, x, b, z, f, top] of list) {
      const mx = x - s.x, mz = z - s.z, my = b - s.y, r = angDiff(s.face, f), fresh = s.base === 99;
      if (hero && !fresh) {
        if (hero.state === 'climb' && hero.hold === s) { s.dx += mx; s.dy += my; s.dz += mz; s.turn += r; } else s.dx = s.dy = s.dz = s.turn = 0;
        if (under === s) { const c = Math.cos(r), n = Math.sin(r), go = p => { const a = p.x - s.x, d = p.z - s.z; p.x = x + a * c + d * n; p.z = z - a * n + d * c; }; go(hero.pos); hero.face += r; hero.aim += r; for (const l of hero.legs) { go(l.p); go(l.a); } if (hero.y < .02) hero.pos.y = top; }
      }
      s.x = x; s.z = z; s.y = b; s.base = this.state === 'fall' && s === this.A.s ? 99 : b; s.face = f; s.top = top;
    }
    const h = this.H.s; Object.assign(this.post, { x: h.x, z: h.z, base: h.top, top: this.crown.state === 'dead' ? -99 : h.top + 1.1 }); this.crown.pos.set(h.x, h.top, h.z);
    for (const m of this.seals) { const a = this.face + m.a; m.pos.set(this.pos.x + Math.sin(a) * 5.4, this.B.s.y, this.pos.z + Math.cos(a) * 5.4); }
  }
  /** Where a hand lies when it has nothing to do. */
  rest(a, out) { if (this.phase === 1) return out.copy(this.at(a.k * 10.5, 2.5 + Math.sin(this.clock * .9 + a.k) * .5)).setY(this.pos.y + this.hips - 4.5); const p = this.at(a.k * 12.2, 5); return out.copy(p).setY(height(p.x, p.z) + (this.phase ? 1.2 : -4)); }
  /** Arms, eyes and trembling: everything that is only looked at. */
  pose(dt, hero) {
    const st = this.state, t = this.t, y0 = this.pos.y + this.hips; this.jolt = damp(this.jolt, 0, 6, dt); this.flash = Math.max(0, this.flash - dt * 5); this.g.position.set(Math.sin(this.clock * 61), Math.sin(this.clock * 47) * .4, Math.sin(this.clock * 53)).multiplyScalar(this.jolt);
    this.arms.forEach((a, i) => {
      const mine = (this.side < 0 ? 0 : 1) === i, to = this.rest(a, V()); let snap = 3.2;
      if (st === 'slam' && mine) { const g = height(this.spot.x, this.spot.z); if (t < 1.06) { to.copy(this.spot).lerp(this.pos, .25).setY(g + 14); snap = 5; } else { to.copy(this.spot).setY(g + 1.1); snap = 26; } }
      if (st === 'quake') { const p = this.at(a.k * 7, 10); to.copy(p).setY(height(p.x, p.z) + (t < TEAL.quake - .16 ? 13 : 1.1)); snap = t < TEAL.quake - .16 ? 5 : 26; }
      if (st === 'swat' && mine && this.pivot) { const k = t < .95 ? 0 : smooth(clamp((t - .95) / .4)), w = this.swing = -(a.k), an = this.spot.x + w * lerp(-1.5, 1.5, k), R = this.spot.z + .9; to.set(this.pivot.x + Math.sin(an) * R, this.spot.y + 1.5, this.pivot.z + Math.cos(an) * R); snap = t < .95 ? 6 : 34; }
      if (st === 'hurl' && mine) { const p = t < .8 ? this.at(a.k * 8, 9) : t < 1.7 ? this.at(a.k * 7.5, -3) : this.at(a.k * 2, 12); to.copy(p).setY(t < .8 ? height(p.x, p.z) + 1.2 : t < 1.7 ? y0 + 16 : y0 + 9); snap = t < 1.7 ? 6 : 20; }
      if (st === 'reel' || st === 'dying' || st === 'buckle') { to.copy(this.at(a.k * 11, 3)).setY(y0 + (st === 'reel' ? 9 : 14) + Math.sin(this.clock * 5 + a.k) * 1.2); snap = 5; }
      a.H.lerp(to, dt ? 1 - Math.exp(-snap * dt) : 1); a.S.copy(this.at(a.k * 6.2, 0)).setY(y0 + HIPS + 4.4); const h = a.H.clone(); elbow(a.S, h, UPPER, LOWER, this.at(a.k * 3, -.6).sub(this.at(0, 0)).setY(1.4), a.E); stretch(a.up, a.S, a.E); stretch(a.lo, a.E, h); a.sh.position.copy(a.S); a.el.position.copy(a.E); a.hand.position.copy(h); a.hand.rotation.y = this.face; const seen = this.phase > 0; a.sh.visible = true; for (const o of [a.up, a.lo, a.el, a.hand]) o.visible = seen;
    });
    const white = this.due < .3 && this.due > -.05, teal = st in TEAL && t < TEAL[st]; this.glow.color.set(!this.awake && st !== 'dying' ? C.ink : white ? 0xffffff : teal ? C.glaze : st === 'reel' ? C.clayDark : C.ember); this.eyes.forEach(e => e.scale.setScalar(white ? 1.6 : 1));
    for (const m of this.marks) { m.flash = Math.max(0, m.flash - dt * 6); const o = this.open(m); m.m.color.set(m.state === 'dead' ? C.ink : m.flash > .3 ? 0xffffff : o ? this.phase ? C.scarf : C.ember : 0x5a4456); if (o && m.state !== 'dead') m.m.color.multiplyScalar(.82 + .18 * Math.sin(this.clock * 4)); }
    this.gems.forEach(o => o.visible = this.crown.state !== 'dead');
  }
  dispose() { if (this.rock) this.fumble(); for (const s of [...this.tiers.map(o => o.s), ...this.legs.map(l => l.s), this.post]) { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); s.top = -99; } this.scene.remove(this.g); }
}
