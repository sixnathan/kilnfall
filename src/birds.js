import * as T from 'three';
import { V, C, mat, mesh, clamp, lerp, damp, angDiff, rnd } from './util.js';
import { height, floor, solids, wet } from './land.js';
import { RAW } from './cleave.js';

/* Birds. One flock wheels over the basin, one keeps sweeping low past the knight, within reach of a leap, and two
   small parties peck about on the sand until somebody runs at them. Every bird is solid all through, so the blade
   can part it anywhere. A new one flies in from the dunes to take the place of one that is lost. */

const bone = mat(0xfff0d9), dusk = mat(0x4a2f55), gold = mat(C.scarf);
const FEATHERS = [0xfff0d9, 0xffffff, 0x6b4a72];

/** A flat board from x = 0 to `l`, narrowing from depth `a` to depth `b` and swept back by `s`. */
function board(l, a, b, s, thick, side) {
  const g = new T.BoxGeometry(l, thick, 1).translate(l / 2, 0, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) / l; p.setZ(i, p.getZ(i) * lerp(a, b, k) - s * k); p.setY(i, p.getY(i) * lerp(1, .5, k)); }
  return side < 0 ? g.rotateZ(Math.PI) : g; // turned over, not mirrored, so that its faces still point outwards
}
const SHAPE = {
  body: new T.IcosahedronGeometry(.17, 1).scale(.9, .88, 1.9), head: new T.IcosahedronGeometry(.115, 1).translate(0, .1, .33), beak: new T.ConeGeometry(.045, .17, 5).rotateX(Math.PI / 2).translate(0, .08, .5),
  tail: board(.36, .12, .3, 0, .05, 1).rotateY(Math.PI / 2).translate(0, .02, -.24),
};
const IN = .4, OUT = .48;

class Bird {
  constructor(scene, party, i) {
    this.party = party; this.i = i; this.pos = V(); this.vel = V(0, 0, 1); this.yaw = rnd(6); this.bank = 0; this.nose = 0; this.beat = rnd(6); this.effort = 1; this.fold = 0; this.peck = 0; this.wait = rnd(2); this.scare = 0; this.gone = 0; this.down = false;
    this.slot = V(rnd(-1, 1) * 1.3 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .75, rnd(-.5, .5), -Math.ceil(i / 2) * 1.15); // a loose V behind the first
    const g = this.g = new T.Group(); g.rotation.order = 'YXZ'; g.scale.setScalar(rnd(.95, 1.2)); scene.add(g);
    mesh(SHAPE.body, bone, 0, 0, 0, g); mesh(SHAPE.head, bone, 0, 0, 0, g); mesh(SHAPE.beak, gold, 0, 0, 0, g).castShadow = false; mesh(SHAPE.tail, dusk, 0, 0, 0, g);
    this.wings = [1, -1].map(s => { const a = new T.Group(), b = new T.Group(); a.rotation.order = b.rotation.order = 'YZX'; a.position.set(.09 * s, .06, .06); b.position.x = IN * s; g.add(a); a.add(b); mesh(board(IN, .3, .25, .02, .06, s), bone, 0, 0, 0, a); mesh(board(OUT, .25, .07, .2, .045, s), dusk, 0, 0, 0, b); return { s, a, b }; });
  }
  /** Fly in from beyond the dunes. */
  arrive(near) { const a = rnd(6.28); this.pos.set(near.x + Math.sin(a) * 50, 0, near.z + Math.cos(a) * 50); this.pos.y = height(this.pos.x, this.pos.z) + rnd(5, 9); this.vel.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(8); this.down = false; this.gone = 0; this.g.visible = true; }
  startle(from, hard = 1) { const d = this.pos.clone().sub(from).setY(0).normalize(); if (this.down) { this.down = false; this.effort = 1.5; this.vel.set(d.x * 4.5 + rnd(-1.5, 1.5), rnd(4.5, 6), d.z * 4.5 + rnd(-1.5, 1.5)); } else this.vel.addScaledVector(d, 4 * hard).add(V(0, 2.5 * hard, 0)); this.scare = rnd(.6, 1.1); }
  fly(dt, goal, speed) {
    const p = this.pos, v = this.vel, to = goal.clone().sub(p), d = to.length() || 1, ground = this.under = (this.beats = (this.beats ?? this.i) + 1) % 4 && this.under !== undefined ? this.under : Math.max(roof(p.x, p.z), roof(p.x + v.x * .5, p.z + v.z * .5), roof(p.x + v.x, p.z + v.z)); // looking down every fourth beat is enough
    this.scare -= dt; if (this.scare < 0) { to.multiplyScalar(Math.min(speed * 1.5, speed * .55 + d * .8) / d); const k = 1 - Math.exp(-2.6 * dt); v.x += (to.x - v.x) * k; v.z += (to.z - v.z) * k; v.y += (clamp(to.y, -4, 4) - v.y) * k; } else v.y = damp(v.y, 2.5, 1.5, dt);
    if (!this.landing && p.y < ground + 1.1) v.y = damp(v.y, 6, 7, dt); // over whatever is coming, in good time
    p.addScaledVector(v, dt); p.y = Math.max(p.y, height(p.x, p.z) + .2);
    const flat = Math.hypot(v.x, v.z), want = flat > .4 ? Math.atan2(v.x, v.z) : this.yaw, turn = angDiff(this.yaw, want); this.yaw += turn * (1 - Math.exp(-7 * dt));
    this.bank = damp(this.bank, clamp(-turn * 2.6, -.9, .9), 5, dt); this.nose = damp(this.nose, clamp(-Math.atan2(v.y, flat + 2), -.7, .7), 6, dt);
    const work = clamp(.35 + v.y * .28 + Math.sin(this.beat * .13 + this.i) * .5, .06, 1.25); this.effort = damp(this.effort, this.landing ? 1.2 : work, 3, dt); this.fold = damp(this.fold, 0, 14, dt); this.peck = 0;
  }
  sit(dt) { // pecking, looking about, and a hop now and then
    this.wait -= dt; if (this.wait < 0) { const r = Math.random(); this.wait = rnd(.35, 1.4); this.dip = r < .55 ? 1 : 0; if (r > .8) { this.hop = .22; this.turn = this.yaw + rnd(-1.2, 1.2); } }
    if (this.hop > 0) { this.hop -= dt; this.yaw += angDiff(this.yaw, this.turn) * (1 - Math.exp(-12 * dt)); this.pos.x += Math.sin(this.yaw) * 1.5 * dt; this.pos.z += Math.cos(this.yaw) * 1.5 * dt; }
    const f = floor(this.pos.x, this.pos.z, this.pos.y + .5); this.pos.y = f + .19 + Math.sin(clamp((this.hop || 0) / .22) * Math.PI) * .16; this.vel.set(0, 0, 0);
    this.peck = damp(this.peck, this.dip ? .75 + Math.max(0, Math.sin(this.wait * 16)) * .25 : 0, 16, dt); this.fold = damp(this.fold, 1, 9, dt); this.effort = damp(this.effort, 0, 9, dt); this.bank = damp(this.bank, 0, 10, dt); this.nose = damp(this.nose, 0, 10, dt);
  }
  draw(dt) {
    this.beat += dt * (9 + this.effort * 9); const e = this.effort, up = Math.sin(this.beat), late = Math.sin(this.beat - 1), k = 1 - this.fold;
    this.g.position.copy(this.pos); this.g.position.y -= up * .07 * e * k; this.g.rotation.set(this.nose + this.peck * .85, this.yaw, this.bank);
    for (const { s, a, b } of this.wings) { a.rotation.set(0, s * this.fold * 1.42, s * k * (up * .75 * e + .12)); b.rotation.set(0, s * this.fold * .12, s * k * (late * .6 * e - .1)); }
  }
}
/** The top of whatever stands here, leaves and all. Things with no top are the ribs and the great pots: high enough to go round. */
function roof(x, z) { let f = height(x, z); for (const s of solids) if (s.top > f && Math.abs(x - s.x) < 3 && Math.hypot(x - s.x, z - s.z) < Math.max(s.lid ? s.lid * 2.2 : 0, s.r) + .5) f = s.top; return f; }

/** Open sand to come down on. */
const PATCHES = [[3, 7], [-7, 1], [8, -3], [-3, -11], [16, 7], [-14, 10], [3, 19], [-17, -9], [22, 14], [-25, 5], [9, -20], [-12, -28], ...Array.from({ length: 40 }, (_, i) => { const a = i * 2.39996, r = 24 + Math.sqrt(i / 40) * 78; return [Math.sin(a) * r, Math.cos(a) * r]; })];

export class Birds {
  constructor(scene) {
    this.mid = V(); this.t = rnd(20);
    this.parties = [['high', 6], ['low', 5], ['sand', 4], ['sand', 3]].map(([kind, n], j) => { const p = { kind, j, goal: V(), up: 0, head: 0 }; p.birds = Array.from({ length: n }, (_, i) => new Bird(scene, p, i)); return p; }); this.all = this.parties.flatMap(p => p.birds);
    for (const p of this.parties) { if (p.kind === 'sand') p.spot = PATCHES[p.j === 2 ? 0 : 5]; this.lead(p, 0, V()); for (const b of p.birds) { this.place(p, b, b.pos); if (p.kind === 'sand') { b.down = true; b.fold = 1; b.effort = 0; b.pos.y = height(b.pos.x, b.pos.z) + .19; } } }
  }
  /** Where a party is making for. */
  lead(p, dt, hero) {
    const t = this.t, g = p.goal, was = g.clone();
    if (p.kind === 'high') { const a = t * .21, r = 25 + Math.sin(t * .13) * 5; g.set(this.mid.x * .8 + Math.sin(a) * r, 0, this.mid.z * .8 + Math.cos(a) * r); g.y = height(g.x, g.z) + 7.5 + Math.sin(t * .17) * 2; }
    else if (p.kind === 'low') { const a = t * .5; g.set(this.mid.x + Math.sin(a) * 12, 0, this.mid.z + Math.sin(a * 2) * 5.5); g.y = height(g.x, g.z) + 2.5 + Math.sin(a) ** 2 * 2.6; } // a figure of eight that crosses over the knight
    else if (p.up > 0) { p.up -= dt; const a = t * .8 + p.j; g.set(p.spot[0] + Math.sin(a) * 7, 0, p.spot[1] + Math.cos(a) * 7); g.y = height(g.x, g.z) + 4.5; } else g.set(p.spot[0], height(...p.spot), p.spot[1]);
    if (g.distanceToSquared(was) > 1e-6) p.head = Math.atan2(g.x - was.x, g.z - was.z);
  }
  place(p, b, out) { const s = Math.sin(p.head), c = Math.cos(p.head), k = b.slot; if (p.kind === 'sand') return out.copy(p.goal).add(V(Math.sin(b.i * 2.4) * (.5 + b.i * .4), 0, Math.cos(b.i * 2.4) * (.5 + b.i * .4))); return out.set(p.goal.x + k.x * c + k.z * s, p.goal.y + k.y, p.goal.z - k.x * s + k.z * c); }
  update(dt, hero, G) {
    this.t += dt; this.mid.x = damp(this.mid.x, hero.pos.x, .7, dt); this.mid.z = damp(this.mid.z, hero.pos.z, .7, dt);
    const near = Math.hypot(hero.vel.x, hero.vel.z) > 3.2 ? 4.6 : 1.7, goal = V(); // anyone who creeps gets much closer than one that runs
    for (const p of this.parties) {
      this.lead(p, dt, hero.pos);
      if (p.kind === 'sand' && p.birds.some(b => b.down && !b.gone && b.pos.distanceTo(hero.pos) < near)) this.flush(p, hero.pos, G);
      for (const b of p.birds) {
        if (b.gone) { if (this.t > b.gone) b.arrive(this.mid); else continue; }
        if (b.down) b.sit(dt); else {
          this.place(p, b, goal); b.landing = p.kind === 'sand' && p.up <= 0 && Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z) < 5; if (p.kind === 'sand' && !b.landing && p.up <= 0) goal.y += 4;
          b.fly(dt, goal, b.landing ? 3.2 : 7.5); if (b.landing && b.pos.y < height(b.pos.x, b.pos.z) + .3 && b.scare < 0) { b.down = true; b.hop = 0; }
        }
        b.draw(dt);
      }
    }
  }
  /** Up they all go, and come down again somewhere quieter. */
  flush(p, from, G) { const far = PATCHES.filter(q => Math.hypot(q[0] - from.x, q[1] - from.z) > 11 && !this.parties.some(o => o !== p && o.spot === q) && !wet(V(q[0], 0, q[1]))); far.sort((a, b) => Math.hypot(a[0] - from.x, a[1] - from.z) - Math.hypot(b[0] - from.x, b[1] - from.z)); p.spot = far[Math.floor(rnd(Math.min(3, far.length)))]; p.up = rnd(4, 7); p.birds.forEach(b => b.gone || b.startle(from)); G.sound('flutter'); }
  /** Which birds the blade, from b to t, is passing through. */
  struck(b, t) { const ab = t.clone().sub(b), l = ab.lengthSq() || 1; return this.all.filter(o => { if (o.gone) return false; const d = o.pos.clone().sub(b); d.addScaledVector(ab, -clamp(d.dot(ab) / l)); return Math.hypot(d.x, d.z) < .75 && Math.abs(d.y) < 1.1; }); }
  /** One bird becomes two halves and a cloud of feathers. */
  cut(o, n, dir, cleaver, G) {
    const level = V(0, 1, 0).applyQuaternion(o.g.quaternion), N = n.clone(); if (Math.abs(N.dot(level)) > .75) N.addScaledVector(V(0, 0, 1).applyQuaternion(o.g.quaternion), .8).normalize(); // never sliced flat like a loaf: through the body
    cleaver.halves([o.g], o.pos, N, dir, RAW.flesh, 1); o.g.visible = false; o.gone = this.t + rnd(9, 15); o.down = false;
    if (o.party.kind === 'sand' && o.party.birds.some(b => b.down && !b.gone)) this.flush(o.party, o.pos, G); for (const b of this.all) if (!b.gone && !b.down && b.scare < 0 && b.pos.distanceTo(o.pos) < 6) b.startle(o.pos, .8);
  }
}
export { FEATHERS };
