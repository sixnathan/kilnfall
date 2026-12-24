import * as T from 'three';
import { V, C, mat, mesh, soft, spring, clamp, lerp, smooth, damp, angDiff, dir, stretch, elbow, rnd } from './util.js';
import { height, collide } from './world.js';
import { Skin } from './skin.js';

/* A small cat with a sword in its teeth. The blade is fixed to the head, so every slash is made by the whole body.

   pose = [spin, pitch, roll, lift, crouch, bend, head yaw, head pitch, head roll, forward, legs, sweep]
     spin and bend are + to the left, pitch is + nose up; roll of -1.5 on the head stands the blade upright;
     legs 1 = gathered in; sweep 0 = blade straight out to the right, 1 = laid back along the flank. */
const TAU = Math.PI * 2;

/* RULES OF THE FIGHT, in seconds. Everything defensive reads from here. */
export const RULES = {
  parry: [.2, .133, .067, 0], parryReset: .5, // each hasty press shrinks the window; half a second's calm or a parry restores it
  riposte: 1.1, feintRest: .8, // after a parry the next slash hits double; a feint has to rest
  dodge: .5, dodgeSafe: .4, // the last tenth of a dodge can be hit
  postureWait: 1, postureRate: 2.4, guardRate: 2, byHealth: [.1, .33, .66, 1], // hurt cats recover posture slowly; holding guard doubles it
  broken: 1.2,
};
/* THE STRING: click, click, click. A set order of five. All share LIGHT, so timing, reach and arc never change. */
const LIGHT = { light: 1, live: [.17, .24], cancel: .38, dur: .64, dmg: 1, post: 1, stop: .05, push: 1.6, range: 2, arc: 1.2, lunge: [.07, .23, 1.3] };
export const STRING = [
  // 1. winds back to the right and whips round
  { ...LIGHT, keys: [[0, [-.2, 0, 0, 0, .06, -.2, -.3, 0, 0, 0, 0, .4]], [.1, [-.8, -.04, -.2, 0, .18, -.6, -1.05, -.1, -.2, -.18, 0, .2]], [.2, [.35, .05, .15, .12, .04, .4, 1, 0, .1, .22, 0, 0]], [.29, [.95, .02, .22, .04, .12, .6, 1.15, 0, .1, .22, 0, 0]], [.64, [.4, 0, .05, 0, .1, .3, .7, 0, 0, .05, 0, .2]]] },
  // 2. keeps turning: a full leaping spin
  { ...LIGHT, keys: [[0, [.75, 0, .15, 0, .12, .5, .95, 0, .05, .14, 0, .1]], [.1, [2.9, .1, -.3, .42, 0, -.3, .1, .1, -.1, 0, .7, 0]], [.2, [6.6, .05, .2, .34, 0, .4, 1, 0, .1, .2, .5, 0]], [.31, [7.2, 0, .2, 0, .2, .55, 1.1, 0, .1, .2, 0, 0]], [.64, [TAU + .3, 0, .05, 0, .12, .2, .5, 0, 0, .04, 0, .2]]] },
  // 3. springs off the ground and rolls in the air, the blade a wheel
  { ...LIGHT, keys: [[0, [.4, 0, .05, 0, .16, .3, .6, 0, 0, .06, 0, .1]], [.09, [.1, .15, .4, .04, .24, 0, 0, .1, .2, -.12, .2, 0]], [.2, [0, .12, -2.7, .8, 0, 0, 0, 0, 0, .22, .8, 0]], [.3, [0, -.05, -4.9, .72, 0, 0, 0, 0, 0, .25, .8, 0]], [.42, [0, -.1, -TAU, .04, .2, 0, 0, 0, 0, .15, .2, 0]], [.64, [0, 0, -TAU, 0, .1, 0, 0, 0, 0, 0, 0, .2]]] },
  // 4. rears right up with the blade overhead and drops it with all four feet
  { ...LIGHT, thud: 1, keys: [[0, [0, 0, 0, 0, .14, 0, 0, 0, -.2, .08, 0, .1]], [.1, [0, 1.05, 0, .3, 0, 0, 0, .45, -1.5, -.16, .5, 0]], [.2, [0, .05, 0, .2, 0, 0, 0, -.75, -1.5, .24, .3, 0]], [.29, [0, -.22, 0, 0, .26, 0, 0, -1.15, -1.5, .28, 0, 0]], [.64, [0, -.05, 0, 0, .16, -.2, -.3, -.4, -.6, .06, 0, .2]]] },
  // 5. coils to the floor, cuts, is carried round high in the air and lands in a held crouch
  { ...LIGHT, thud: 1, last: 1, dmg: 2, post: 2, push: 6, stop: .12, cancel: .84, dur: 1.12, keys: [[0, [0, -.15, 0, 0, .22, -.1, -.15, -.7, -1, .15, 0, .1]], [.1, [-1.1, -.08, -.25, 0, .32, -.8, -1.15, -.1, -.2, -.26, 0, .1]], [.2, [.4, .1, .2, .3, 0, .5, 1.05, 0, .1, .26, .3, 0]], [.34, [3.8, .1, -.35, 1.05, 0, .1, .6, .1, 0, .2, .9, 0]], [.46, [6.2, 0, -.15, .75, 0, .2, .8, 0, 0, .15, .8, 0]], [.57, [TAU + .75, -.06, .12, 0, .32, .6, 1.1, .1, .1, .14, 0, 0]], [.84, [TAU + .7, -.06, .1, 0, .3, .55, 1.05, .12, .08, .12, 0, 0]], [1.12, [TAU, 0, 0, 0, .08, 0, 0, 0, 0, 0, 0, .35]]] },
];
/* IN THE AIR the same click is a downswing, or a thrust when a direction is held. Same timing and hit shape as the string. */
const AIR = {
  airDown: { ...LIGHT, air: 1, fall: .13, keys: [[.1, [0, 1, 0, 0, 0, 0, 0, .55, -1.5, -.12, .7, 0]], [.2, [0, -.6, 0, 0, 0, 0, 0, -.7, -1.5, .22, .2, 0]], [.3, [0, -.35, 0, 0, .2, 0, 0, -1.1, -1.5, .24, .1, 0]], [.44, [0, -.1, 0, 0, .26, 0, 0, -.8, -1.2, .12, 0, 0]]] }, // hangs, rears back, and comes down with the blade
  airThrust: { ...LIGHT, air: 1, hang: .27, push: 3, lunge: [.1, .28, 4.2], keys: [[.1, [-.5, .2, 0, 0, .05, -.5, -.3, .1, 0, -.3, .9, 0]], [.19, [.3, -.02, 0, .05, 0, .3, 1.15, 0, 0, .3, -1, 0]], [.3, [.3, -.08, 0, 0, 0, .3, 1.15, -.05, 0, .25, -.9, 0]]] }, // gathers up, then one long line behind the point
};
/* HEAVIES: R plus a direction picks one. */
export const MOVES = {
  leftH: { heavy: 1, dur: .95, live: [.29, .5], cancel: .68, dmg: 3, post: 3, stop: .1, push: 6, lunge: [.24, .46, 1.8], keys: [[.25, [-1.3, -.08, -.3, 0, .32, -.9, -1.2, -.1, -.2, -.25, 0, .1]], [.38, [2.4, .05, .25, .4, 0, .4, .9, 0, .1, .15, .6, 0]], [.52, [TAU + .7, 0, .25, .05, .18, .6, 1.1, 0, .1, .2, 0, 0]], [.74, [TAU + .5, 0, .1, 0, .2, .4, .9, 0, 0, .1, 0, 0]]] }, // flat whirl to the left
  rightH: { heavy: 1, dur: .95, live: [.29, .5], cancel: .68, dmg: 3, post: 3, stop: .1, push: 6, lunge: [.24, .46, 1.8], keys: [[.25, [1.3, -.05, .25, 0, .32, .9, 1.2, 0, .2, -.2, 0, 0]], [.38, [-2, 0, -.4, .1, .1, -.3, 0, 0, -.3, .1, .3, 0]], [.52, [-TAU - .4, .1, -.3, .3, 0, -.5, -.6, .1, -.3, .1, .2, 0]], [.74, [-TAU - .2, 0, -.05, 0, .18, -.3, -.4, 0, 0, 0, 0, .1]]] }, // the other way, low then rising
  thrustH: { heavy: 1, dur: .88, live: [.3, .48], cancel: .62, dmg: 3, post: 2, stop: .1, push: 4, lunge: [.27, .44, 5], keys: [[.25, [-.5, -.1, 0, 0, .34, -.5, -.3, 0, 0, -.38, 0, 0]], [.36, [.35, .06, 0, .3, 0, .3, 1.1, 0, 0, .3, -.8, 0]], [.52, [.3, -.06, 0, .02, .2, .3, 1.1, -.05, 0, .25, 0, 0]]] }, // one long pounce behind the point
  riseH: { heavy: 1, dur: .85, live: [.26, .5], cancel: .5, dmg: 2.5, post: 4, stop: .09, push: 1, lunge: [.22, .38, 1], jump: [.25, 9.5], keys: [[.23, [0, -.3, 0, 0, .36, 0, 0, -.9, -1.5, -.15, 0, 0]], [.36, [0, 2.6, 0, .1, 0, 0, 0, .3, -1.5, .15, .5, 0]], [.52, [0, 5.4, 0, .05, 0, 0, 0, .2, -1.5, 0, .8, 0]], [.64, [0, TAU, 0, 0, 0, 0, 0, 0, -.6, 0, .3, 0]]] }, // backflip that drags the blade upward
  downH: { heavy: 1, dur: 1.05, live: [.38, .56], cancel: .82, dmg: 4, post: 4, stop: .14, push: 8, hop: 1.9, slam: 3.1, land: .52, lunge: [.1, .5, 3.4], keys: [[.12, [0, -.1, 0, 0, .36, 0, 0, .1, -.6, -.2, 0, 0]], [.3, [0, -1.2, 0, 0, 0, 0, 0, .5, -1.5, 0, .9, 0]], [.52, [0, -TAU - .2, 0, 0, .2, 0, 0, -1.1, -1.5, .2, 0, 0]], [.78, [0, -TAU - .1, 0, 0, .32, 0, 0, -1, -1.5, .16, 0, 0]]] }, // front flip into a slam
  plunge: { dur: .66, live: [.1, .4], cancel: .45, dmg: 2.5, post: 2.5, stop: .1, push: 4, dive: .2, slam: 2.2, lunge: [0, .2, .6], keys: [[.1, [0, .5, 0, 0, 0, 0, 0, .3, -1.5, 0, .8, 0]], [.2, [0, -1, 0, 0, 0, 0, 0, -.6, -1.5, .1, .8, 0]], [.4, [0, -.2, 0, 0, .34, 0, 0, -1, -1.5, .1, 0, 0]]] },
  dart: { dur: .56, live: [.05, .26], cancel: .34, dmg: 2, post: 2, stop: .07, push: 0, ghost: 1, lunge: [.02, .26, 5], keys: [[.06, [0, 0, .2, .1, .1, -.2, -.3, 0, 0, 0, -.8, 0]], [.22, [0, 0, -.25, .15, 0, .1, .1, 0, 0, .15, -1, 0]], [.36, [0, 0, 0, 0, .22, .3, .3, 0, 0, 0, 0, .1]]] },
};
const P = { idle: [0, 0, 0, 0, 0, 0, 0, .05, 0, 0, 0, .75], ready: [0, -.05, 0, 0, .12, -.12, .05, .12, .08, 0, 0, .25], run: [0, 0, 0, 0, .02, 0, 0, .04, 0, 0, 0, .8], sprint: [0, 0, 0, 0, .05, 0, 0, .05, 0, 0, 0, 1], air: [0, .1, 0, 0, 0, 0, 0, .05, 0, 0, 0, .5],
  tuck: [0, 0, 0, 0, .12, 0, 0, -.8, 0, 0, 1, 1], slide: [0, .12, .15, 0, .32, .3, -.2, .1, 0, 0, 0, .2], guard: [.15, .06, 0, 0, .12, .35, 1, .05, -.35, -.05, 0, 0], parry: [.5, .4, .15, .1, 0, .5, 1.1, .5, -.8, .15, 0, 0], sit: [0, .62, 0, 0, .1, 0, 0, -.52, 0, 0, 0, .95], stretch: [0, -.38, 0, 0, .13, 0, 0, .5, 0, -.08, 0, .8], loaf: [0, .02, 0, 0, .4, .35, .35, -.3, .1, 0, 0, 1], broke: [0, -.15, .25, 0, .36, .2, .3, -.7, .4, 0, 0, .6] };
/** Turn keys into a curve: slopes are zero where a value turns round and shared where it passes through. */
function curve(keys) {
  const n = keys.length, sl = keys.map(() => []);
  for (let j = 0; j < 12; j++) for (let i = 0; i < n; i++) { if (!i || i === n - 1) { sl[i][j] = 0; continue; } const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], a = (keys[i][1][j] - keys[i - 1][1][j]) / h0, b = (keys[i + 1][1][j] - keys[i][1][j]) / h1; sl[i][j] = a * b <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b); }
  return t => { if (t <= keys[0][0]) return [...keys[0][1]]; if (t >= keys[n - 1][0]) return [...keys[n - 1][1]]; let i = 0; while (t > keys[i + 1][0]) i++; const [t0, p] = keys[i], [t1, q] = keys[i + 1], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    return p.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * sl[i][j] + (3 * u2 - 2 * u3) * q[j] + (u3 - u2) * h * sl[i + 1][j]); };
}
const Y = V(0, 1, 0), HIP = .56, LEG = .33, wrap = p => { for (let i = 0; i < 3; i++) p[i] = angDiff(0, p[i]); };

export class Hero {
  constructor(scene) {
    Object.assign(this, { pos: V(), vel: V(), face: 0, pose: [...P.idle], pv: Array(12).fill(0), phase: 0, runW: 0, yaw: { x: 0, v: 0 }, go: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, nod: { x: 0, v: 0 }, still: 0, wash: 0, doze: 0, slope: 0, gallop: false, q: 0, surge: 0, lv: 0, bank: 0, lag: 0, sq: 0, sqv: 0, clock: 0, blink: 2, look: 0, lk: 0, max: 6, postMax: 10, fluff: 1, curl: .3, rise: .3, air: 0 });
    const fur = mat(0x5b5470), bone = mat(C.bone), gold = mat(C.scarf), g = (p, x = 0, y = 0, z = 0) => { const o = new T.Group(); o.rotation.order = 'YXZ'; o.position.set(x, y, z); p.add(o); return o; };
    this.root = new T.Group(); scene.add(this.root); const b = this.body = g(this.root);
    this.chest = g(b); this.rump = g(b);
    const coat = mat(0xffffff, { vertexColors: true }), dark = new T.Color(0x5b5470), belly = new T.Color(0x7a7190), pale = new T.Color(C.bone), plain = () => dark;
    this.trunk = new Skin(b, coat, 30, 16, (u, t) => Math.cos(t) < -.72 && u > .12 && u < .8 ? belly : dark); this.brush = new Skin(b, coat, 26, 10, u => u > .74 ? pale : dark);
    mesh(new T.CylinderGeometry(.165, .195, .1, 12), gold, 0, .17, .39, this.chest).rotation.x = .85;
    const h = this.head = g(this.chest, 0, .29, .47); soft(new T.IcosahedronGeometry(.25, 3).scale(1.08, .92, 1), fur, 0, 0, 0, h); soft(new T.IcosahedronGeometry(.12, 3).scale(1.15, .75, 1), bone, 0, -.08, .2, h);
    this.ears = [-1, 1].map(s => { const e = g(h, s * .15, .16, -.02); mesh(new T.ConeGeometry(.11, .25, 4), fur, 0, .1, 0, e); return e; });
    this.eyes = [-1, 1].map(s => mesh(new T.BoxGeometry(.075, .1, .05), new T.MeshBasicMaterial({ color: C.glaze }), s * .115, .03, .22, h));
    const w = this.sword = g(h, 0, -.1, .27); // the blade runs along +Y of this group
    mesh(new T.CylinderGeometry(.03, .03, .36, 5), mat(C.ink), 0, 0, 0, w); mesh(new T.BoxGeometry(.17, .05, .08), mat(C.clay), 0, .2, 0, w); mesh(new T.BoxGeometry(.085, 1.25, .05), mat(0xf7e6d2, { emissive: 0x443a44 }), -.02, .84, 0, w);
    this.edge = new T.MeshBasicMaterial({ color: C.ember }); mesh(new T.BoxGeometry(.03, 1.3, .055), this.edge, .035, .86, 0, w);
    // order: front left, front right, hind left, hind right
    this.legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([s, f]) => ({ s, f, skin: new Skin(b, coat, 14, 10, plain), paw: mesh(new T.IcosahedronGeometry(.075, 0).scale(1, .7, 1.25), bone, 0, 0, 0, b), h: V(), e: V(), p: V(), a: V(), t: 1, v: null }));
    this.rope = Array.from({ length: 6 }, () => ({ p: V(), o: V() })); this.cloth = this.rope.slice(1).map((_, i) => { const t = mesh(new T.BoxGeometry(.15 - i * .014, 1, .035), gold); scene.add(t); return t; });
    this.reset();
  }
  reset(keep) {
    if (!keep) { this.pos.set(0, height(0, 2), 2); this.face = 0; this.rope.forEach((n, i) => { n.p.set(0, .8, 2 - i * .15); n.o.copy(n.p); }); this.legs.forEach(l => { l.p.set(l.s * .14, 0, 2 + l.f * .3); l.t = 1; }); }
    Object.assign(this, { hp: this.max, post: 0, state: 'move', t: 0, inv: keep ? 1.5 : 0, buffer: null, y: 0, vy: 0, moveName: null, step: 0, stepT: 0, counter: 0, lastParry: 9, haste: 0, feintT: 0, flick: 0, calm: 9, air2: true, thrust: false, hurtT: 0, wall: null, wallT: 0 }); this.vel.set(0, 0, 0); this.yaw.v = this.go.x = this.go.v = 0;
  }
  get ghost() { return this.state === 'roll' || this.state === 'slide' || (this.state === 'swing' && this.mv.ghost); }
  /** Set the skeleton from a pose. The drawing and the hit test both use this, so the blade cuts where it is seen. */
  rig(p, bob = 0, flex = 0, flip = 0) {
    this.root.position.set(this.pos.x, this.pos.y + this.y, this.pos.z); this.root.rotation.y = this.face;
    this.body.position.set(0, HIP - p[4] + p[3] + bob, p[9]); this.body.rotation.set(-p[1] + flip, p[0], p[2]);
    this.chest.rotation.set(flex, p[5] * .5, 0); this.rump.rotation.set(-flex, -p[5] * .5, 0); this.head.rotation.set(-p[7] - flex * .8, p[6], p[8]);
    const s = p[11] * 1.15; this.sword.quaternion.setFromUnitVectors(Y, V(-Math.cos(s), 0, -Math.sin(s)));
  }
  start(id, target, yaw, g) {
    let m; if (id === 'string') { if (this.stepT <= 0) this.step = 0; m = STRING[this.step]; this.beat = this.step + 1; this.step = (this.step + 1) % STRING.length; this.stepT = m.cancel + .5; } else { m = MOVES[id] || AIR[id]; this.step = 0; this.beat = 0; }
    Object.assign(this, { mv: m, state: 'swing', moveName: id, t: 0, hits: new Set(), landed: false, leapt: false, reach: m.lunge[2], aim: yaw, boost: 1 });
    if (target) { const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z, d = Math.hypot(dx, dz); this.aim = Math.atan2(dx, dz); this.reach = m.ghost ? d + target.r + 1.5 : clamp(d - target.r - 1.05, -.1, m.lunge[2] * 1.5); }
    if (this.counter > 0) { this.boost = 2; this.counter = 0; }
    wrap(this.pose); const keys = m.keys[0][0] === 0 ? m.keys : [[0, [...this.pose]], ...m.keys], last = keys[keys.length - 1];
    this.clip = curve(last[0] < m.dur ? [...keys, [m.dur, last[1].map((v, i) => i < 3 ? Math.round(v / TAU) * TAU : lerp(v, P.ready[i], .8))]] : keys);
    this.gap = this.pose.map((v, i) => v - keys[0][1][i]); g.sound(m.heavy || m.last ? 'leap' : 'swing', this.beat % 2);
  }
  poseAt(t) { if (this.mv.dive && this.y > 0) t = Math.min(t, this.mv.dive); const k = 1 - smooth(clamp(t / .15)); return this.clip(t).map((v, i) => v + this.gap[i] * k); }
  update(dt, inp, g) {
    this.clock += dt; for (const k of ['inv', 'stepT', 'counter', 'flick', 'wallT', 'hurtT', 'feintT']) this[k] -= dt; for (const k of ['t', 'lastParry', 'calm']) this[k] += dt;
    const st = this.state, m = this.mv, up = this.y > .02, want = V(inp.x, 0, inp.z), moving = want.length() > .15;
    if (this.calm > RULES.postureWait && (st === 'guard' || (st === 'move' && !inp.sprint))) this.post = Math.max(0, this.post - dt * RULES.postureRate * (st === 'guard' ? RULES.guardRate : 1) * RULES.byHealth[clamp(Math.ceil(this.hp / this.max * 4) - 1, 0, 3)]);
    if (this.calm > 5 && this.hp > 0 && this.hp < this.max && (this.calm - 5) % 1.2 < dt) { this.hp++; g.ui(); }
    for (const k of ['jump', 'dodge', 'parry']) if (inp[k]) this.buffer = [k, .16];
    if (inp.slash || (inp.held && st === 'swing' && m.light && this.t > m.live[1] && !this.buffer)) this.buffer = ['slash', .34, 'string']; if (inp.heavy) this.buffer = ['slash', .34, inp.heavy];
    if (this.buffer && (this.buffer[1] -= dt) < 0) this.buffer = null;
    const windup = st === 'swing' && this.t < m.live[0], after = st === 'swing' && this.t > m.live[1] && !(m.dive && up);
    const free = st === 'move' || (st === 'swing' && this.t > m.cancel && !(m.dive && up)) || (st === 'guard' && this.t > .1) || (st === 'roll' && this.t > RULES.dodge * .8) || st === 'slide';
    if (this.buffer) {
      const [k, , pick] = this.buffer; let used = true;
      if (k === 'parry' && (free || after || (windup && this.feintT <= 0)) && !up) { if (windup) this.feintT = RULES.feintRest; this.haste = this.lastParry < RULES.parryReset ? Math.min(3, this.haste + 1) : 0; this.window = RULES.parry[this.haste]; this.lastParry = 0; this.state = 'guard'; this.t = 0; }
      else if (k === 'dodge' && (free || after) && (!up || this.air2)) { this.state = !up && inp.sprint && moving && Math.hypot(this.vel.x, this.vel.z) > 7.5 ? 'slide' : 'roll'; this.t = 0; this.inv = this.state === 'roll' ? RULES.dodgeSafe : .3; this.back = !moving; if (up) { this.air2 = false; this.vy = 2.5; } if (moving) this.face = Math.atan2(want.x, want.z); g.sound('roll'); g.dust(this.root.position, 5); }
      else if (k === 'jump' && (free || after)) {
        if (this.wallT > 0 && up) { const n = this.wall; this.vy = 8.6; this.vel.set(n.x * 8.5, 0, n.z * 8.5); this.face = Math.atan2(n.x, n.z); this.wallT = 0; this.air2 = true; g.dust(this.root.position, 6); }
        else if (!up) { this.vy = st === 'slide' ? 9.6 : 8.6; this.y = .03; } else if (this.air2) { this.vy = 7.6; this.air2 = false; g.dust(this.root.position, 4); } else used = false;
        if (used) { this.state = 'move'; this.sqv = 5; g.sound('jump'); }
      }
      else if (k === 'slash' && (free || (st === 'roll' && this.t > .1))) { const id = st === 'roll' || st === 'slide' ? 'dart' : up ? pick !== 'string' ? 'plunge' : moving && !this.thrust ? 'airThrust' : 'airDown' : pick; if (id === 'airThrust') { this.thrust = true; this.face = Math.atan2(want.x, want.z); } this.start(id, g.nearest(id === 'dart' ? 6 : id === 'airThrust' ? 5 : id === 'string' ? 4 : 6.5), id === 'airThrust' ? this.face : inp.yaw, g); }
      else used = false;
      if (used) this.buffer = null;
    }
    let goal = P.idle, turn = 0, flip = 0; const was = this.y; this.fresh = this.prior !== this.state; this.prior = this.state; if (this.state !== 'move' && this.state !== 'guard') this.yaw.v *= Math.exp(-10 * dt);
    if (this.state === 'move' || this.state === 'guard') {
      const gd = this.state === 'guard', speed = !moving ? 0 : gd ? 2 : inp.sprint ? 10.5 : 5.4, v = want.clone().normalize().multiplyScalar(speed * Math.min(1, want.length()));
      if (gd) { const n = g.nearest(9); turn = angDiff(this.face, n ? Math.atan2(n.pos.x - this.pos.x, n.pos.z - this.pos.z) : inp.yaw); goal = P.guard; if (!inp.guard && this.t > .3) this.state = 'move'; }
      else { if (moving) turn = angDiff(this.face, Math.atan2(want.x, want.z)); goal = up ? P.air : moving ? inp.sprint ? P.sprint : P.run : g.fight && g.nearest(9) ? P.ready : this.rest(); }
      // the body turns on a spring and mostly goes where it faces, so a change of mind becomes a curve; a hard turn is paid for in speed
      const Yw = this.yaw; Yw.x = 0; const by = spring(Yw, turn, gd ? 16 : up ? 6 : lerp(13, 9.5, clamp(this.go.x / 10)), dt); this.face += by;
      if (this.fresh) { this.go.x = Math.max(0, this.vel.x * Math.sin(this.face) + this.vel.z * Math.cos(this.face)); this.go.v = 0; }
      spring(this.go, v.length() * (gd ? 1 : lerp(1, .35, clamp((Math.abs(turn) - .5) / 2))), up ? 3 : moving ? (inp.sprint ? 6 : 9) : 8.5, dt);
      if (this.go.x > 6.5 && this.clock > (this.skid || 0) && !up && (!moving || Math.abs(turn) > 1.6)) { this.skid = this.clock + .5; g.dust(this.root.position, 6); } // braking hard or doubling back throws up sand
      const w = moving ? Math.atan2(want.x, want.z) : this.course ?? this.face, c = gd ? w : this.face + clamp(angDiff(this.face, w), -.9, .9) * .45; this.course = moving ? w : this.face; if (gd && moving) this.course = w;
      const k = up ? 3.5 : 16; this.vel.x = damp(this.vel.x, Math.sin(c) * this.go.x, k, dt); this.vel.z = damp(this.vel.z, Math.cos(c) * this.go.x, k, dt);
    } else if (this.state === 'swing') {
      const M = this.mv, [a, b] = M.lunge, prev = this.t - dt; this.face += angDiff(this.face, this.aim) * (1 - Math.exp(-25 * dt));
      const s = t => smooth(clamp((t - a) / (b - a))), step = (s(this.t) - s(prev)) * this.reach / Math.max(dt, 1e-4); this.vel.set(Math.sin(this.face) * step, 0, Math.cos(this.face) * step); if (M.light && moving) this.vel.addScaledVector(want, this.reach > .1 ? 2.2 : 1.2); // keep moving through the string
      if (M.hop) this.y = Math.sin(clamp((this.t - .12) / (M.land - .12)) * Math.PI) * M.hop;
      if (M.jump && !this.leapt && this.t >= M.jump[0]) { this.leapt = true; this.vy = M.jump[1]; this.y = Math.max(this.y, .03); }
      if (M.dive) { if (this.t > .12 && this.y > 0) this.vy = -24; if (this.y > 0) this.t = Math.min(this.t, M.dive); } else if (M.fall) this.vy = this.t < M.fall ? Math.max(this.vy * Math.exp(-14 * dt), .2) : up ? Math.min(this.vy, -13) : this.vy;
      else if (M.hang) { if (up && this.t < M.hang) this.vy = 25 * dt; } else if (up && !M.jump) this.vy = Math.max(this.vy, -1.5);
      for (let i = 1; i <= 5; i++) { // sample between frames, so a fast edge never skips past a body
        const t = prev + dt * i / 5; if (t < M.live[0] - .06 || t > M.live[1] + .1) continue; this.rig(this.poseAt(t)); this.sword.updateWorldMatrix(true, false); const base = V(0, .3, 0).applyMatrix4(this.sword.matrixWorld), tip = V(0, 1.6, 0).applyMatrix4(this.sword.matrixWorld);
        g.trail(base, tip, this.boost > 1 ? 2 : 1); if (!M.light && t >= M.live[0] && t <= M.live[1]) g.cut(base, tip, M, this); }
      if (M.light && this.t >= M.live[0] && prev <= M.live[1]) { g.arc(M, this); if (!this.landed) { this.landed = true; if (M.thud) g.dust(this.pos, 7); if (M.thud) g.thud(this.pos); } }
      if (M.hop && !this.landed && this.t >= M.land) { this.landed = true; g.land(this, M); }
      const np = this.poseAt(this.t); if (dt > 1e-3) this.pv = np.map((v, i) => clamp((v - this.pose[i]) / dt, -20, 20)); this.pose = np; if (this.t > M.dur || (this.t > M.cancel + .06 && moving && !this.buffer)) this.state = 'move';
    } else if (this.state === 'roll') { const k = clamp(this.t / RULES.dodge), s = 10.5 * (1 - k * .6) * (this.back ? -.85 : 1); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); flip = smooth(k) * TAU * (this.back ? -1 : 1); goal = P.tuck; if (k >= 1) this.state = 'move'; }
    else if (this.state === 'slide') { const s = 12.5 * (1 - this.t * .75); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); goal = P.slide; if (rnd(1) < .5) g.dust(this.pos, 1); if (this.t > .65) this.state = 'move'; }
    else { this.vel.multiplyScalar(Math.exp(-6 * dt)); goal = P.broke; if (this.state !== 'dead' && this.t > (this.state === 'broke' ? RULES.broken : .32)) this.state = 'move'; if (this.state === 'dead' && this.t > 1.8) { this.reset(true); g.ui(); } }
    if (!(this.state === 'swing' && this.mv.hop) && (this.y > 0 || this.vy > 0)) { this.vy -= 25 * dt; this.y = Math.max(0, this.y + this.vy * dt); }
    if (this.y === 0 && was > 0) { this.sqv = clamp(this.vy * .45, -7, -2); this.air2 = true; this.thrust = false; g.dust(this.pos, 4); if (this.state === 'swing' && this.mv.fall) { g.dust(this.pos, 5); g.thud(this.pos); } if (this.state === 'swing' && this.mv.dive) g.land(this, this.mv); this.vy = 0; }
    if (goal !== P.sit && goal !== P.stretch && goal !== P.loaf) this.wash = this.doze = 0; if (this.state !== 'move' || moving || up || (g.fight && g.nearest(9))) this.still = 0; else this.still += dt;
    if (this.flick > 0) goal = P.parry;
    if (this.state !== 'swing') { // a spring carries the body's speed out of a slash and into whatever comes next
      wrap(this.pose); const w = this.flick > 0 || this.state === 'guard' ? 32 : this.state === 'roll' ? 24 : this.still > 1 ? 4.5 : 10, e = Math.exp(-w * dt);
      for (let i = 0; i < 12; i++) { const x = this.pose[i] - goal[i], j = (this.pv[i] + w * x) * dt; this.pv[i] = (this.pv[i] - w * j) * e; this.pose[i] = goal[i] + (x + j) * e; }
    }
    this.pos.addScaledVector(this.vel, dt); const n = collide(this.pos, .4); if (n) { this.wall = n; this.wallT = .16; } this.pos.y = damp(this.pos.y, height(this.pos.x, this.pos.z), 22, dt);
    const near = this.state === 'move' && !inp.sprint && g.nearest(8); this.look = near ? clamp(angDiff(this.face, Math.atan2(near.pos.x - this.pos.x, near.pos.z - this.pos.z)), -1, 1) : 0;
    this.draw(Math.max(dt, 1e-4), flip, turn, inp.sprint && moving);
  }
  /** Left alone a cat sits, washes, gets up to stretch, and in the end curls up. */
  rest() {
    const t = this.still; this.doze = t > 24 ? 1 : 0; this.wash = t > 6 && t < 11 ? 1 : 0;
    return t < 3 ? P.idle : t < 13 ? P.sit : t < 15.2 ? P.stretch : t < 17 ? P.idle : t < 24 ? P.sit : P.loaf;
  }
  draw(dt, flip, turn, sprint) {
    const st = this.state, c = this.clock, sp = Math.hypot(this.vel.x, this.vel.z), up = this.y > .05, bad = st === 'hurt' || st === 'broke', gait = (st === 'move' || st === 'guard') && !up, p = [...this.pose], yaw = this.face + p[0];
    this.runW = damp(this.runW, gait ? clamp((sp - .2) / 1.4) : 0, gait ? 12 : 20, dt); const run = this.runW; if (sp > 7.4) this.gallop = true; if (sp < 6.2 || !gait) this.gallop = false; this.q = damp(this.q, this.gallop ? 1 : 0, 13, dt); const q = this.q; // in one gait or the other, changing within a stride
    // two gaits: a trot, legs moving in diagonal pairs, and a gallop, hind pair then front pair with a moment off the ground
    const A = lerp(lerp(.16, .4, clamp(sp / 5.4)), .56, q), duty = lerp(.5, .3, clamp(sp / 5.4) * .5 + q * .5); this.phase += dt * sp * duty / (2 * A); const ph = this.phase, w = ph * TAU, br = Math.sin(c * 2.2) * (1 - run);
    const bob = run * lerp(.028 * Math.cos(w * 2), .1 * Math.sin(w + 2.4), q) + br * .008, flex = run * q * .34 * Math.sin(w + .6), rock = run * lerp(.025 * Math.sin(w * 2), .15 * Math.sin(w + 1.2), q);
    this.surge = damp(this.surge, up ? 0 : clamp((this.lv - sp) / dt * .009, -.2, .16), 7, dt); this.lv = sp; const tv = st === 'move' ? clamp(this.yaw.v / 7, -1, 1) : 0; this.bank = spring(this.lean, tv * clamp(sp / 7) * .5, 9, dt); spring(this.nod, st === 'move' ? clamp(turn, -1.1, 1.1) : 0, 14, dt); this.lag = damp(this.lag, -tv * 1.2 - p[5] * 1.1, 6, dt); const ax = Math.sin(this.face) * .35, az = Math.cos(this.face) * .35; this.slope = damp(this.slope, up ? 0 : clamp((height(this.pos.x + ax, this.pos.z + az) - height(this.pos.x - ax, this.pos.z - az)) / .7, -.6, .6), 10, dt); this.lk = damp(this.lk, st === 'move' ? this.look || (run < .2 && st === 'move' ? Math.sin(c * .45) * Math.sin(c * .17) * .8 : 0) : 0, 7, dt);
    if (st !== 'swing') { p[1] += rock - this.surge + this.slope * .8 + (up ? clamp(this.vy * .045, -.4, .45) : 0); p[2] -= this.bank; p[5] += tv * .75 + Math.sin(w) * .08 * run * (1 - q); p[6] += this.lk * .7 + this.nod.x * .6; // the head goes first, then the spine, then the feet
      p[7] -= rock * .85 + this.slope * .5 - this.surge * .7 + br * .03; }
    this.washW = damp(this.washW || 0, this.wash, 5, dt); this.dozeW = damp(this.dozeW || 0, this.doze, 2, dt); if (this.washW > .01) { p[7] += this.washW * (-.35 + Math.sin(c * 7) * .16); p[6] += this.washW * .4; } p[4] += this.dozeW * br * .012;
    if (st === 'dead') p[2] = 1.45 * clamp(this.t * 4), p[4] = .34 * clamp(this.t * 4);
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.28, .28); this.root.scale.set(1 - this.sq * .5, 1 + this.sq, 1 - this.sq * .5);
    this.rig(p, bob, flex, flip); this.body.visible = !(this.hurtT > 0 && this.inv > 0 && st !== 'roll' && Math.floor(this.inv * 16) % 2);
    for (const o of [this.body, this.chest, this.rump]) o.updateMatrix(); const cm = this.chest.matrix, rm = this.rump.matrix, inv = this.body.matrix.clone().invert();
    const R1 = (y, z) => V(0, y, z).applyMatrix4(rm), C1 = (y, z) => V(0, y, z).applyMatrix4(cm), waist = R1(0, -.02).add(C1(0, .02)).multiplyScalar(.5); waist.y += flex * .3 - .012 + br * .006;
    this.trunk.lay([R1(.05, -.53), R1(.03, -.46), R1(0, -.27), waist, C1(-.01, .2), C1(.08, .37), C1(.21, .43), C1(.3, .47)], [.01, .15, .2, .175 + br * .006, .195, .155, .12, .06], [.01, .16, .215, .19, .235, .175, .13, .06], Y);
    this.blink -= dt; if (this.blink < 0) this.blink = rnd(1.5, 5); this.eyes.forEach(e => e.scale.y = st === 'dead' || this.blink < .1 || this.dozeW > .6 ? .12 : this.washW > .5 ? .4 : bad ? 1.3 : st === 'swing' || st === 'guard' ? .6 : 1);
    this.ears.forEach((e, i) => { const s = i * 2 - 1, back = bad || q > .5 || st === 'swing' || st === 'roll' ? -.8 : 0; e.rotation.x = damp(e.rotation.x, back, 14, dt); e.rotation.z = -s * (.2 - back * .4) + (Math.sin(c * 1.3 + i * 9) > .985 ? .25 : 0); });
    // paws: planted in the world until the body leaves them behind; a stride blends over that; off the ground they gather or stretch
    const cy = Math.cos(yaw), sy = Math.sin(yaw), fy = Math.cos(this.face), fs = Math.sin(this.face), W = (x, z, o) => o.set(this.pos.x + x * cy + z * sy, 0, this.pos.z - x * sy + z * cy), lx = sp > .2 ? (this.vel.x * cy - this.vel.z * sy) / sp : 0, lz = sp > .2 ? (this.vel.x * sy + this.vel.z * cy) / sp : 1;
    this.air = damp(this.air, st === 'roll' || up || (st === 'swing' && p[3] > .12) ? 1 : 0, 22, dt); const air = this.air, wide = 1 + p[4] * 1.1, gather = p[10], v = clamp(this.vy / 8, -1, 1);
    this.legs.forEach((l, i) => {
      l.h.set(l.s * .13, -.05, l.f * .27).applyMatrix4(l.f > 0 ? cm : rm); const zz = l.f * .29 * wide + p[9] + (st === 'swing' ? 0 : l.f < 0 ? clamp(p[1] - .15) * .5 : clamp(-p[1] - .15) * .9 - this.dozeW * .1), xx = l.s * .14 * wide, home = W(xx, zz, V()); home.x += this.vel.x * .06; home.z += this.vel.z * .06;
      const o = this.legs[3 - i], rest = this.legs.every(k => k === l || k === o || k.t >= .55); if (l.p.distanceTo(home) > 1.5) { l.p.copy(home); l.t = 1; }
      if (l.t < 1) { l.t = Math.min(1, l.t + dt / .11); l.p.lerpVectors(l.a, home, smooth(l.t)); } else if (run < .5 && rest && l.p.distanceTo(home) > .15) { l.t = 0; l.a.copy(l.p); }
      const off = lerp(l.s * l.f > 0 ? 0 : .5, (l.f > 0 ? .52 : 0) + (l.s > 0 ? 0 : .1), q); let u = (ph + off) % 1; const down = u < duty, k = down ? u / duty : (u - duty) / (1 - duty), back = 2 * A * (1 - duty) / duty, z = down ? lerp(A, -A, k) : lerp(-A, A, smooth(k)) - back * k * (1 - k) * (1 - 2 * k), /* leaves and lands at the speed of the ground, so it never skates */ lift = down ? 0 : Math.sin(k * Math.PI) * lerp(.13, .24, q), sx = xx * .85 + lx * z, sz = zz + lz * z;
      if (run > .5) { W(sx, sz, l.p); l.t = 1; }
      const gy = clamp(height(l.p.x, l.p.z) - this.pos.y, -.25, .25) * (up ? 0 : 1), px = l.p.x - this.pos.x, pz = l.p.z - this.pos.z, foot = V(px * fy - pz * fs, gy + .05 + Math.sin(l.t * Math.PI) * .1, px * fs + pz * fy), sw = V(sx * Math.cos(p[0]) + sz * Math.sin(p[0]), gy + .05 + lift, -sx * Math.sin(p[0]) + sz * Math.cos(p[0])); foot.lerp(sw, run).applyMatrix4(inv);
      const jump = l.f > 0 ? V(l.s * .13, -.34 + Math.max(v, 0) * .14, .5 - Math.max(-v, 0) * .06) : V(l.s * .13, -.42 + Math.max(v, 0) * .06, -.4 - v * .22), tuck = V(l.s * .12, -.28, l.f * .14), long = V(l.s * .13, -.2, l.f * .82), fly = jump.lerp(gather < 0 ? long : tuck, Math.abs(gather)); foot.lerp(fly, air); if (i === 0 && this.washW > .01) foot.lerp(V(.07, .13 + Math.sin(c * 7) * .04, .66), this.washW); // one paw up to be licked
     
      l.v = l.v ? l.v.lerp(foot, 1 - Math.exp(-(run > .5 && !air ? 90 : 34) * dt)) : foot.clone(); const t = l.v.clone(); elbow(l.h, t, LEG, LEG, V(0, 0, -l.f), l.e); const hi = l.h.clone().lerp(l.e, .5), lo = l.e.clone().lerp(t, .5); hi.z += l.f * .02; lo.z -= l.f * -.012;
      l.skin.lay([l.h, hi, l.e, lo, t], l.f > 0 ? [.07, .075, .055, .045, .05] : [.08, .095, .06, .042, .05], l.f > 0 ? [.09, .09, .06, .045, .05] : [.13, .125, .068, .045, .05], V(0, 0, 1)); l.paw.position.copy(t); l.paw.position.z += .03; l.paw.rotation.x = run * (down ? 0 : (1 - k) * .9);
    });
    // tail: a chain of angles that trails each turn, streams at a gallop and bristles when hurt
    this.fluff = damp(this.fluff, bad ? 2.2 : 1, 12, dt); this.lag += this.dozeW * dt * 15; this.curl = damp(this.curl, this.dozeW > .3 ? 0 : st === 'roll' ? .5 : q > .5 ? .03 : up ? .08 : bad ? 0 : lerp(.24, .1, run), 7, dt); this.rise = damp(this.rise, this.dozeW > .3 ? -.05 : bad ? 1.2 : q > .5 ? .1 : up ? .3 : lerp(.05, .35, run), 7, dt);
    let at = V(0, .07, -.44).applyMatrix4(rm); const T1 = [at]; for (let i = 0; i < 8; i++) { const y = Math.PI + this.lag * i * .2 + Math.sin(c * 2 + w * .5 * run - i * .6) * (.05 + i * .035), nx = at.clone().addScaledVector(dir(y, this.rise + this.curl * i + Math.sin(w - i * .5) * .12 * q), .13); T1.push(nx); at = nx; }
    const thick = [.05, .052, .05, .048, .047, .046, .044, .038, .008].map((r, i) => r * (1 + (this.fluff - 1) * Math.min(1, i / 2))); this.brush.lay(T1, thick, thick, Y);
    this.edge.color.set(this.counter > 0 ? 0xfff3b0 : this.flick > 0 ? C.glaze : C.ember); this.root.updateMatrixWorld(true);
    const g1 = 1.6 + Math.sin(c * .7) * 1.4, R = this.rope; // a breeze
    R[0].p.set(.05, .22, .28).applyMatrix4(this.chest.matrixWorld); for (let i = 1; i < R.length; i++) { const k = R[i], o = k.p.clone(); k.p.add(k.p.clone().sub(k.o).multiplyScalar(.9)); k.p.y -= 5 * dt * dt; k.p.x -= g1 * i * dt * dt; k.o.copy(o); }
    for (let k = 0; k < 3; k++) for (let i = 1; i < R.length; i++) { const d = R[i].p.clone().sub(R[i - 1].p); R[i].p.copy(R[i - 1].p).add(d.setLength(.15)); R[i].p.y = Math.max(R[i].p.y, this.pos.y + .08); } this.cloth.forEach((t, i) => stretch(t, R[i].p, R[i + 1].p));
  }
  /** What happens when a blow arrives: 'miss', 'parry', 'block', 'broke' or 'hit'. */
  take(from, dmg, post, unblockable) {
    if (this.inv > 0 || (this.ghost && this.state !== 'roll') || this.state === 'dead') return 'miss';
    this.calm = 0; const d = this.pos.clone().sub(from).setY(0).normalize(), front = Math.abs(angDiff(this.face, Math.atan2(-d.x, -d.z))) < 1.7;
    if (this.state === 'guard' && front && !unblockable) {
      if (this.t <= this.window) { this.flick = .22; this.counter = RULES.riposte; this.post = Math.min(this.postMax - .1, this.post + .5); this.lastParry = 9; this.haste = 0; this.inv = .25; return 'parry'; } // a parry costs a little posture but can never break it
      this.post += post; this.vel.copy(d).multiplyScalar(6); if (this.post < this.postMax) return 'block'; this.post = 0; this.state = 'broke'; this.t = 0; return 'broke';
    }
    this.hp -= dmg; this.inv = this.hurtT = .9; this.buffer = null; this.t = 0; this.state = this.hp <= 0 ? 'dead' : 'hurt'; this.vel.copy(d).multiplyScalar(9); this.face = Math.atan2(-d.x, -d.z); return 'hit';
  }
}
