import * as T from 'three';
import { V, C, mat, mesh, soft, spring, clamp, lerp, smooth, damp, angDiff, dir, elbow, rnd } from './util.js';
import { height, footing, collide, wide } from './land.js';
import { Skin } from './skin.js';

/* A small cat with a sword in its teeth. It runs on four legs with the blade in its teeth, and rears up to swing it in both front paws.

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
/* SWINGS. The cat rears up and takes the greatsword in both front paws. A cut is not a set of poses: it is the blade going
   round one great circle. `tilt` leans that circle (0 level, -PI/2 upright, over the head) and the blade's angle on it runs
   `from` > `to`: 0 is straight ahead, + is to the cat's left, and beyond PI is behind its back. Until `a` the blade is hauled
   back; from `a` to `b` it gathers speed, passes the front at its fastest and runs on until its weight is spent. The body is
   worked out from the blade: hips first, blade dragging behind, then the blade pulling the cat along after it.
   Where one cut ends the next begins, so a string is one unbroken path. */
const UPRIGHT = -Math.PI / 2;
/* THE STRING: click, click, click. A set order of five sharing one reach, arc and damage; the fifth is the finisher. */
const LIGHT = { light: 1, live: [.34, .46], cancel: .6, dur: 1.05, dmg: 1.75, post: 1.75, stop: .1, push: 4, range: 2.3, arc: 1.25, lunge: [.2, .44, 1.7] };
export const STRING = [
  { ...LIGHT, side: 1, cut: { from: -2.4, to: 2.2, tilt: -.32, a: .2, b: .7 } }, // right to left, falling a little
  { ...LIGHT, side: -1, cut: { from: 2.55, to: -2.2, tilt: -.5, a: .19, b: .7 } }, // back the same way, rising to the shoulder
  { ...LIGHT, side: 1, cut: { from: -2.55, to: 2.3, tilt: -.95, a: .2, b: .7 } }, // steeply down across the body
  { ...LIGHT, side: 1, cut: { from: 2.6, to: TAU + 1.9, tilt: -.1, a: .06, b: .7, spin: 1, sink: .1 } }, // and lets it carry on round, turning with it
  { ...LIGHT, side: 0, thud: 1, last: 1, dmg: 3.5, post: 3.5, push: 9, stop: .18, live: [.47, .57], cancel: .92, dur: 1.45, lunge: [.3, .5, 1.7], cut: { from: 4.05, to: TAU + .5, tilt: UPRIGHT, a: .34, b: .51, drop: 1 } }, // up behind the back, over the head, into the ground
];
/* IN THE AIR the same click is a downswing, or a thrust when a direction is held. */
const FLY = { ...LIGHT, air: 1, live: [.2, .32], cancel: .5, dur: .85 };
const AIR = {
  airDown: { ...FLY, side: 0, fall: .16, lunge: [.1, .28, 1.4], cut: { from: -2.2, to: .5, tilt: UPRIGHT, a: .12, b: .3, drop: 1 } },
  airThrust: { ...FLY, live: [.18, .27], cancel: .42, dur: .76, side: 0, hang: .29, push: 6, lunge: [.15, .32, 4.8], keys: [[.09, [-.55, .2, 0, 0, .05, -.5, -.3, .1, 0, -.3, .9, 0]], [.16, [-.65, .25, 0, 0, .08, -.6, -.4, .12, 0, -.42, 1, 0]], [.22, [.3, -.02, 0, .05, 0, .3, 1.15, 0, 0, .4, -1, 0]], [.33, [.3, -.08, 0, 0, 0, .3, 1.15, -.05, 0, .32, -.9, 0]]] }, // gathers up, then one long line behind the point
};
/* HEAVIES: R plus a direction picks one. Longer to haul back, further to go round. */
const HEAVY = { heavy: 1, dmg: 4.5, post: 4.5, stop: .18, push: 9, cancel: 1.02, dur: 1.5 };
export const MOVES = {
  leftH: { ...HEAVY, side: 1, live: [.46, .88], lunge: [.4, .85, 2.4], cut: { from: -2.9, to: TAU + 1.7, tilt: -.22, a: .34, b: 1, spin: 1, sink: .12 } }, // the great whirl: once and a half round
  rightH: { ...HEAVY, side: -1, live: [.46, .88], lunge: [.4, .85, 2.4], cut: { from: 2.9, to: -TAU - 1.7, tilt: -.45, a: .34, b: 1, spin: -1, sink: .08 } }, // the other way, low then rising
  thrustH: { ...HEAVY, side: 0, live: [.42, .62], cancel: .9, dur: 1.3, lunge: [.36, .58, 5.4], cut: { from: -.12, to: -.02, tilt: -.6, a: .36, b: .5, thrust: 1 } }, // drawn back to the hip, then everything behind the point
  riseH: { ...HEAVY, side: 0, dmg: 3.8, post: 6, push: 2, cancel: .86, dur: 1.3, live: [.36, .62], lunge: [.28, .5, 1.2], jump: [.4, 9.5], cut: { from: 2.45, to: -2, tilt: -1.15, a: .26, b: .74 } }, // dragged up out of the ground, and the cat goes up with it
  downH: { ...HEAVY, side: 0, dmg: 6, post: 6, stop: .22, cancel: 1.05, dur: 1.6, live: [.54, .7], hop: 2.2, hopAt: .2, slam: 3.4, land: .66, lunge: [.2, .62, 3.4], cut: { from: 3.75, to: TAU + .5, tilt: UPRIGHT, a: .46, b: .66, drop: 1 } }, // a leap with the whole sword overhead
  plunge: { ...HEAVY, side: 0, dmg: 4, post: 4, dur: 1.05, live: [.1, .5], cancel: .7, dive: .24, slam: 2.6, lunge: [0, .24, .6], cut: { from: -2.2, to: .5, tilt: UPRIGHT, a: .1, b: .3, drop: 1 } },
  dart: { side: 1, dur: .85, live: [.12, .34], cancel: .5, dmg: 3, post: 3, stop: .1, push: 1, ghost: 1, lunge: [.1, .34, 5], keys: [[.1, [-.4, 0, .1, .05, .25, -.6, -.7, 0, 0, -.2, .3, .1]], [.24, [.3, 0, -.25, .15, 0, .3, .6, 0, 0, .25, -1, 0]], [.42, [.7, 0, .1, 0, .32, .6, .9, 0, 0, .2, 0, 0]], [.56, [.6, 0, .08, 0, .3, .5, .8, 0, 0, .16, 0, .1]]] },
};
/** How far through the swing the blade is. It starts reluctantly, whips through the middle and takes a long time to stop. A drop only gets faster. */
const travel = (c, t) => { const u = clamp((t - c.a) / (c.b - c.a)); return c.drop ? u ** 2.3 : 1 - (1 - u ** 1.9) ** 3.1; };
const P = { climb: [0, 1.4, 0, 0, .02, 0, 0, -.45, 0, .02, 0, .95], idle: [0, 0, 0, 0, 0, 0, 0, .05, 0, 0, 0, .75], ready: [0, -.05, 0, 0, .12, -.12, .05, .12, .08, 0, 0, .25], run: [0, 0, 0, 0, .02, 0, 0, .04, 0, 0, 0, .8], sprint: [0, 0, 0, 0, .05, 0, 0, .05, 0, 0, 0, 1], air: [0, .1, 0, 0, 0, 0, 0, .05, 0, 0, 0, .5],
  tuck: [0, 0, 0, 0, .12, 0, 0, -.8, 0, 0, 1, 1], slide: [0, .12, .15, 0, .32, .3, -.2, .1, 0, 0, 0, .2], guard: [.15, .06, 0, 0, .12, .35, 1, .05, -.35, -.05, 0, 0], parry: [.5, .4, .15, .1, 0, .5, 1.1, .5, -.8, .15, 0, 0], sit: [0, .62, 0, 0, .1, 0, 0, -.52, 0, 0, 0, .95], stretch: [0, -.38, 0, 0, .13, 0, 0, .5, 0, -.08, 0, .8], loaf: [0, .02, 0, 0, .4, .35, .35, -.3, .1, 0, 0, 1], broke: [0, -.15, .25, 0, .36, .2, .3, -.7, .4, 0, 0, .6] };
/** Turn keys into a curve: slopes are zero where a value turns round and shared where it passes through. */
function curve(keys) {
  const n = keys.length, sl = keys.map(() => []);
  for (let j = 0; j < 12; j++) for (let i = 0; i < n; i++) { if (!i || i === n - 1) { sl[i][j] = 0; continue; } const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], a = (keys[i][1][j] - keys[i - 1][1][j]) / h0, b = (keys[i + 1][1][j] - keys[i][1][j]) / h1; sl[i][j] = a * b <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b); }
  return t => { if (t <= keys[0][0]) return [...keys[0][1]]; if (t >= keys[n - 1][0]) return [...keys[n - 1][1]]; let i = 0; while (t > keys[i + 1][0]) i++; const [t0, p] = keys[i], [t1, q] = keys[i + 1], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    return p.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * sl[i][j] + (3 * u2 - 2 * u3) * q[j] + (u3 - u2) * h * sl[i + 1][j]); };
}
/** A black coat shows its shape by the light that slides along its edges, so it gets a sheen. */
const BLACK = 0x262334;
function sleek(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim=1.-max(dot(normal,normalize(vViewPosition)),0.);totalEmissiveRadiance+=vec3(.11,.095,.17)*(step(.6,rim)+step(.8,rim))*smoothstep(.2,.7,normal.y);'); }; return m; }
const Y = V(0, 1, 0), HIP = .61, LEG = .36, wrap = p => { for (let i = 0; i < 3; i++) p[i] = angDiff(0, p[i]); };

export class Hero {
  constructor(scene) {
    Object.assign(this, { pos: V(), vel: V(), face: 0, pose: [...P.idle], pv: Array(12).fill(0), phase: 0, runW: 0, yaw: { x: 0, v: 0 }, go: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, nod: { x: 0, v: 0 }, still: 0, wash: 0, doze: 0, slope: 0, gallop: false, q: 0, surge: 0, lv: 0, bank: 0, lag: 0, sq: 0, sqv: 0, clock: 0, blink: 2, look: 0, lk: 0, heft: 1, dip: 0, dipv: 0, max: 6, postMax: 10, fluff: 1, curl: .3, rise: .3, air: 0 });
    const fur = sleek(mat(BLACK)), gold = mat(C.scarf), g = (p, x = 0, y = 0, z = 0) => { const o = new T.Group(); o.rotation.order = 'YXZ'; o.position.set(x, y, z); p.add(o); return o; };
    this.root = new T.Group(); scene.add(this.root); const b = this.body = g(this.root);
    this.chest = g(b); this.rump = g(b);
    const coat = fur, plain = () => new T.Color(1, 1, 1);
    this.trunk = new Skin(b, coat, 34, 18, plain); this.brush = new Skin(b, coat, 30, 10, plain);
    this.collar = soft(new T.TorusGeometry(.112, .022, 6, 18), gold, 0, .185, .405, this.chest); this.collar.rotation.x = -.75; // a thin collar
    const h = this.head = g(this.chest, 0, .33, .5); soft(new T.IcosahedronGeometry(.215, 3).scale(1.04, .9, 1.02), fur, 0, 0, 0, h); soft(new T.IcosahedronGeometry(.1, 3).scale(1.15, .72, 1.1), fur, 0, -.065, .17, h);
    this.ears = [-1, 1].map(k => { const e = g(h, k * .125, .13, -.03); soft(new T.ConeGeometry(.085, .27, 8).scale(1, 1, .6), fur, 0, .1, 0, e); return e; });
    this.eyes = [-1, 1].map(k => { const e = g(h, k * .1, .025, .178); e.rotation.y = k * .42; const o = new T.Mesh(new T.SphereGeometry(.05, 10, 8).scale(1.1, .95, .4), new T.MeshBasicMaterial({ color: 0xd8f26a })); o.rotation.z = k * .3; e.add(o); const i = new T.Mesh(new T.SphereGeometry(.024, 8, 6).scale(.5, 1.7, .5), new T.MeshBasicMaterial({ color: 0x120a1c })); i.position.z = .015; e.add(i); return e; });
    // THE GREATSWORD, longer than the cat. It runs along +Y of this group; the grip is between the teeth
    const w = this.sword = g(this.root), iron = mat(0xa9a6c4), blade = new T.Shape([[-.1, .3], [-.1, 1.72], [0, 2.02], [.1, 1.72], [.1, .3], [.06, .24], [-.06, .24]].map(p => new T.Vector2(...p)));
    mesh(new T.CylinderGeometry(.032, .032, .56, 6), mat(0x4a2b3f), 0, -.06, 0, w); mesh(new T.IcosahedronGeometry(.065, 0), gold, 0, -.36, 0, w); mesh(new T.BoxGeometry(.5, .07, .09), gold, 0, .23, 0, w); [-1, 1].forEach(k => mesh(new T.IcosahedronGeometry(.055, 0), gold, k * .25, .23, 0, w));
    mesh(new T.ExtrudeGeometry(blade, { depth: .085, bevelEnabled: false }).translate(0, 0, -.0425), iron, 0, 0, 0, w);
    this.edge = new T.MeshBasicMaterial({ color: 0xded9ea }); [-1, 1].forEach(k => mesh(new T.BoxGeometry(.03, 1.42, .092), this.edge, k * .094, 1.01, 0, w)); mesh(new T.BoxGeometry(.035, 1.1, .095), mat(0x6f6b8c), 0, .86, 0, w);
    // order: front left, front right, hind left, hind right
    this.legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([s, f]) => ({ s, f, skin: new Skin(b, coat, 14, 10, plain), paw: mesh(new T.IcosahedronGeometry(.092, 1).scale(.72, .5, 1), fur, 0, 0, 0, b), h: V(), e: V(), p: V(), a: V(), t: 1, v: null }));
    this.body.traverse(o => { if (o.material === fur) o.receiveShadow = false; }); // its own shadow would only muddy a black coat
    this.reset();
  }
  reset(keep) {
    if (!keep) { this.pos.set(0, height(0, 2), 2); this.face = 0; this.legs.forEach(l => { l.p.set(l.s * .14, 0, 2 + l.f * .3); l.t = 1; }); }
    Object.assign(this, { hp: this.max, post: 0, state: 'move', t: 0, inv: keep ? 1.5 : 0, buffer: null, y: 0, vy: 0, moveName: null, step: 0, stepT: 0, counter: 0, lastParry: 9, haste: 0, feintT: 0, flick: 0, calm: 9, air2: true, thrust: false, mantle: 0, sink: 0, deck: false, hurtT: 0, wall: null, wallT: 0, hold: null, grip: 0, vault: 0, reachT: 0, cph: 0, hw: 0, th: -1.6, ta: 0, grip2: null }); this.vel.set(0, 0, 0); this.yaw.v = this.go.x = this.go.v = 0;
  }
  /** How far the cat is above a golem's ground. */
  over(g) { return this.y + (this.deck ? this.pos.y - g.pos.y : 0); }
  get ghost() { return this.state === 'roll' || this.state === 'slide' || (this.state === 'swing' && this.mv.ghost); }
  /** Set the skeleton from a pose. The drawing and the hit test both use this, so the blade cuts where it is seen. */
  rig(p, bob = 0, flex = 0, flip = 0, B = null) {
    this.root.position.set(this.pos.x, this.pos.y + this.y - this.mantle, this.pos.z); this.root.rotation.y = this.face;
    this.body.position.set(0, HIP - p[4] + p[3] + bob, p[9]); this.body.rotation.set(-p[1] + flip, p[0], p[2]);
    this.chest.rotation.set(flex, p[5] * .5, 0); this.rump.rotation.set(-flex, -p[5] * .5, 0); this.head.rotation.set(-p[7] - flex * .8, p[6], p[8]);
    const s = p[11] * 1.15, sw = this.sword; if (B) this.body.position.x = -B.d.x * .13 * B.w; // the cat hangs out against the weight of the blade
    for (const o of [this.body, this.chest, this.head]) o.updateMatrix(); const m = this.body.matrix.clone().multiply(this.chest.matrix), S = V(0, .02, .3).applyMatrix4(m); m.multiply(this.head.matrix);
    sw.position.set(0, -.11, .28).applyMatrix4(m); sw.quaternion.setFromRotationMatrix(m).multiply(new T.Quaternion().setFromUnitVectors(Y, V(-Math.cos(s), 0, -Math.sin(s)))); // in the teeth
    if (B && B.w > .001) { // in the paws: they go ahead of the chest and are drawn towards wherever the blade is
      const d = B.d, at = S.clone().add(V(d.x * .34, d.y * .2 - .1, d.z * .22 + .3).multiplyScalar(1)).add(V(0, 0, B.push)); const low = (.05 - at.y) / 2.02; if (d.y < low) { const h = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - low * low) / h; d.x *= k; d.z *= k; d.y = low; B.e.addScaledVector(d, -B.e.dot(d)).normalize(); }
      sw.position.lerp(at, B.w); sw.quaternion.slerp(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(B.e, d, B.e.clone().cross(d))), B.w);
    }
  }
  /** Where the blade is on its circle at time t: direction d, and e, the way its edge is going. */
  blade(t) {
    const M = this.mv, c = M.cut, k = smooth(clamp(t / c.a)), f = travel(c, t), th = (t < c.a ? lerp(this.th0, c.from, k) : lerp(c.from, c.to, f)), ta = lerp(this.ta0, c.tilt, smooth(clamp(t / Math.max(c.a, .16))));
    const w = Math.max(this.hw0 * (1 - clamp(t / .1)), smooth(clamp(t / .15))) * (1 - smooth(clamp((t - M.cancel - .06) / .3))), sag = smooth(clamp((t - c.b) / .35)) * .28;
    return this.arcAt(th, ta, w, sag, c.thrust ? lerp(-.42 * k, .34, f) : 0);
  }
  arcAt(th, ta, w, sag = 0, push = 0) { const s = Math.sin(th), c = Math.cos(th), d = V(s * Math.cos(ta), s * Math.sin(ta) - sag, c).normalize(), e = V(c * Math.cos(ta), c * Math.sin(ta), -s); e.addScaledVector(d, -e.dot(d)).normalize(); return { d, e, w, th, ta, push }; }
  /** The body that goes with the blade. It looks a moment ahead, because the hips turn before the sword does. */
  follow(t) {
    const M = this.mv, c = M.cut, lead = this.blade(t + .07), now = this.blade(t), f = travel(c, t + .07), round = c.spin ? c.spin * TAU * f : 0, th = lead.th - (c.from > Math.PI && !c.spin ? TAU : 0) - round, side = clamp(c.tilt === UPRIGHT || c.thrust ? 0 : th, -2.6, 2.6);
    const load = smooth(clamp(t / c.a)) * (1 - clamp(f * 2.2)), spent = smooth(clamp((f - .35) / .65)), up = smooth(clamp(t / .17)), down = smooth(clamp((t - M.cancel) / (M.dur - M.cancel)));
    let a = c.thrust ? lerp(.95, .42, f) : c.drop ? lerp(1.34, .5, f) : 1.12 + load * .1 - spent * .2; a += now.d.z * .12 * (1 - load) * (c.drop ? 0 : 1); a *= up;
    const spin = round + side * .32, twist = side * .3, sink = (c.sink || 0) + load * .09 + spent * (c.drop ? .24 : .13);
    const p = [spin, a, twist * up, Math.sin(a) * .29 + (c.drop ? load * .06 : 0), sink * up, side * .1, clamp(-side * .42, -1, 1), -a * .92 - (c.drop ? f * .15 : 0), 0, .29 * (Math.cos(a) - 1) + up * .13 - load * .15 + spent * .2, 0, .2];
    return down ? p.map((v, i) => i < 3 ? lerp(v, Math.round(v / TAU) * TAU, down) : lerp(v, P.ready[i], down)) : p;
  }
  /** The greatsword is heavy. Unless it is being swung or carried at a run its tip sinks to the ground, lands with a thump and drags. */
  hang(dt) {
    const st = this.state, rest = this.flick <= 0 && this.y < .05 && (st === 'broke' || st === 'hurt' || st === 'dead' || (st === 'move' && !this.gallop)); this.touch = false; this.thump = 0;
    const was = this.heft; this.heft = damp(was, rest ? 1 : 0, rest ? 9 : 30, dt); if (this.heft < .004) { this.heft = 0; return; }
    const w = this.sword; w.updateWorldMatrix(true, false); const e = w.matrixWorld.elements, d = V(e[4], e[5], e[6]).normalize(), el = Math.asin(clamp(d.y, -1, 1)); if (was < .02) { this.dip = el; this.dipv = 0; }
    const a = Math.atan2(d.x, d.z) - clamp(this.yaw.v * .09, -.5, .5) * this.heft, tx = e[12] + Math.sin(a) * 1.8, tz = e[14] + Math.cos(a) * 1.8, f = footing(tx, tz, this.pos.y), low = Math.asin(clamp((f + .05 - e[13]) / 2, -.8, .5));
    this.dipv -= 24 * dt; this.dip += this.dipv * dt; if (this.dip <= low) { if (this.dipv < -2.2) { this.thump = -this.dipv; this.dipv *= -.22; } else { this.dipv = 0; this.touch = rest; } this.dip = low; }
    const t = lerp(el, this.dip, this.heft), to = V(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)), hq = this.root.getWorldQuaternion(new T.Quaternion()), turn = new T.Quaternion().setFromUnitVectors(d, to);
    w.quaternion.premultiply(hq).premultiply(turn).premultiply(hq.invert()); this.tip = V(e[12], e[13], e[14]).addScaledVector(to, 2); this.tip.y = f;
  }
  start(id, target, yaw, g) {
    let m; if (id === 'string') { if (this.stepT <= 0) this.step = 0; m = STRING[this.step]; this.beat = this.step + 1; this.step = (this.step + 1) % STRING.length; this.stepT = m.cancel + .5; } else { m = MOVES[id] || AIR[id]; this.step = 0; this.beat = 0; }
    Object.assign(this, { mv: m, state: 'swing', moveName: id, t: 0, hits: new Set(), cuts: new Set(), last: null, landed: false, leapt: false, reach: m.lunge[2], aim: yaw, boost: 1 });
    if (target) { const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z, d = Math.hypot(dx, dz); this.aim = Math.atan2(dx, dz); this.reach = m.ghost ? d + target.r + 1.5 : clamp(d - target.r - 1.05, -.1, m.lunge[2] * 1.5); }
    if (this.counter > 0) { this.boost = 2; this.counter = 0; }
    wrap(this.pose); this.thrown = false; g.sound('coil');
    if (m.cut) { // pick the blade up from wherever the last cut left it
      const c = m.cut, near = this.hw > .4 && !c.thrust; this.hw0 = this.hw; this.th0 = near ? this.th + Math.round((c.from - this.th) / TAU) * TAU : lerp(c.from, 0, .2); if (near && Math.abs(this.th0 - c.from) > 2.6) this.th0 = lerp(c.from, this.th0, .35); this.ta0 = near ? this.ta : c.tilt; this.gap = [...this.pose]; const p0 = this.follow(0); this.gap = this.pose.map((v, i) => v - p0[i]); return;
    }
    const keys = m.keys[0][0] === 0 ? m.keys : [[0, [...this.pose]], ...m.keys], last = keys[keys.length - 1];
    this.clip = curve(last[0] < m.dur ? [...keys, [m.dur, last[1].map((v, i) => i < 3 ? Math.round(v / TAU) * TAU : lerp(v, P.ready[i], .85))]] : keys);
    this.gap = this.pose.map((v, i) => v - keys[0][1][i]);
  }
  poseAt(t) { if (this.mv.dive && this.y > 0) t = Math.min(t, this.mv.dive); const k = 1 - smooth(clamp(t / .15)); return (this.mv.cut ? this.follow(t) : this.clip(t)).map((v, i) => v + this.gap[i] * k); }
  update(dt, inp, g) {
    this.clock += dt; for (const k of ['inv', 'stepT', 'counter', 'flick', 'wallT', 'hurtT', 'feintT', 'grip', 'reachT', 'vault']) this[k] -= dt; for (const k of ['t', 'lastParry', 'calm']) this[k] += dt;
    const st = this.state, m = this.mv, up = this.y > .02, want = V(inp.x, 0, inp.z), moving = want.length() > .15;
    if (this.calm > RULES.postureWait && (st === 'guard' || (st === 'move' && !inp.sprint))) this.post = Math.max(0, this.post - dt * RULES.postureRate * (st === 'guard' ? RULES.guardRate : 1) * RULES.byHealth[clamp(Math.ceil(this.hp / this.max * 4) - 1, 0, 3)]);
    if (this.calm > 5 && this.hp > 0 && this.hp < this.max && (this.calm - 5) % 1.2 < dt) { this.hp++; g.ui(); }
    for (const k of ['jump', 'dodge', 'parry']) if (inp[k]) this.buffer = [k, .16];
    if (inp.slash || (inp.held && st === 'swing' && m.light && this.t > m.live[1] && !this.buffer)) this.buffer = ['slash', .34, 'string']; if (inp.heavy) this.buffer = ['slash', .34, inp.heavy];
    if (this.buffer && (this.buffer[1] -= dt) < 0) this.buffer = null;
    const windup = st === 'swing' && this.t < m.live[0], after = st === 'swing' && this.t > m.live[1] && !(m.dive && up);
    const free = st === 'move' || (st === 'swing' && this.t > m.cancel && !(m.dive && up)) || (st === 'guard' && this.t > .1) || (st === 'roll' && this.t > RULES.dodge * .8) || st === 'slide' || st === 'climb';
    if (this.buffer) {
      const [k, , pick] = this.buffer; let used = true;
      if (k === 'parry' && (free || after || (windup && this.feintT <= 0)) && !up) { if (windup) this.feintT = RULES.feintRest; this.haste = this.lastParry < RULES.parryReset ? Math.min(3, this.haste + 1) : 0; this.window = RULES.parry[this.haste]; this.lastParry = 0; this.state = 'guard'; this.t = 0; }
      else if (k === 'dodge' && (free || after) && (!up || this.air2)) { this.state = !up && inp.sprint && moving && Math.hypot(this.vel.x, this.vel.z) > 7.5 ? 'slide' : 'roll'; this.t = 0; this.inv = this.state === 'roll' ? RULES.dodgeSafe : .3; this.back = !moving; if (up) { this.air2 = false; this.vy = 2.5; } if (moving) this.face = Math.atan2(want.x, want.z); g.sound('roll'); g.dust(this.root.position, 5); }
      else if (k === 'jump' && st === 'climb' && moving && want.x * this.wall.x + want.z * this.wall.z < .3) { this.reachT = .26; g.sound('jump'); g.dust(this.root.position, 3); } // a leap up the wall; jump away from it, or with nothing held, kicks off
      else if (k === 'jump' && (free || after)) { if (st === 'climb') this.wallT = .16;
        if (this.wallT > 0 && up && !(this.wall.top - this.pos.y - this.y < 2 && this.air2 && want.x * this.wall.x + want.z * this.wall.z < -.3)) { // (a ledge within reach, and leaning into it, is climbed instead)
          const n = this.wall; this.grip = .35; this.vy = 8.6; this.vel.set(n.x * 8.5, 0, n.z * 8.5); this.face = Math.atan2(n.x, n.z); this.wallT = 0; this.air2 = true; this.go.x = 8.5; g.dust(this.root.position, 6); }
        else if (!up) { this.vy = st === 'slide' ? 9.6 : 8.6; this.y = .03; } else if (this.air2) { this.vy = 7.6; this.air2 = false; g.dust(this.root.position, 4); } else used = false;
        if (used) { if (moving && this.wallT !== 0) { const s = Math.max(4.6, Math.hypot(this.vel.x, this.vel.z)), w = Math.atan2(want.x, want.z); this.vel.x = Math.sin(w) * s; this.vel.z = Math.cos(w) * s; this.go.x = s; } // it pushes off the way it means to go
          this.state = 'move'; this.sqv = 5; g.sound('jump'); }
      }
      else if (k === 'slash' && (free || (st === 'roll' && this.t > .1))) { if (st === 'climb') this.grip = .4; const id = st === 'roll' || st === 'slide' ? 'dart' : up ? pick !== 'string' ? 'plunge' : moving && !this.thrust ? 'airThrust' : 'airDown' : pick; if (id === 'airThrust') { this.thrust = true; this.face = Math.atan2(want.x, want.z); } this.start(id, g.nearest(id === 'dart' ? 6 : id === 'airThrust' ? 5 : id === 'string' ? 4 : 6.5), id === 'airThrust' ? this.face : inp.yaw, g); }
      else used = false;
      if (used) this.buffer = null;
    }
    let goal = P.idle, turn = 0, flip = 0; const was = this.y; this.fresh = this.prior !== this.state; this.prior = this.state; if (this.state !== 'move' && this.state !== 'guard') this.yaw.v *= Math.exp(-10 * dt);
    if (this.state === 'move' || this.state === 'guard') {
      const gd = this.state === 'guard', speed = !moving ? 0 : gd ? 2 : (inp.sprint ? 10.5 : 5.4) * (1 - (this.load || 0) * .35), v = want.clone().normalize().multiplyScalar(speed * Math.min(1, want.length()));
      if (gd) { const n = g.nearest(9); turn = angDiff(this.face, n ? Math.atan2(n.pos.x - this.pos.x, n.pos.z - this.pos.z) : inp.yaw); goal = P.guard; if (!inp.guard && this.t > .3) this.state = 'move'; }
      else { if (moving) turn = angDiff(this.face, Math.atan2(want.x, want.z)); goal = up ? P.air : moving ? inp.sprint ? P.sprint : P.run : g.fight && g.nearest(9) ? P.ready : this.rest(); }
      // the body turns on a spring and mostly goes where it faces, so a change of mind becomes a curve; a hard turn is paid for in speed
      const Yw = this.yaw; Yw.x = 0; const by = spring(Yw, turn, gd ? 16 : up ? 6 : lerp(13, 9.5, clamp(this.go.x / 10)), dt); this.face += by;
      if (this.fresh) { this.go.x = Math.max(0, this.vel.x * Math.sin(this.face) + this.vel.z * Math.cos(this.face)); this.go.v = 0; }
      spring(this.go, v.length() * (gd ? 1 : lerp(1, .35, clamp((Math.abs(turn) - .5) / 2))), up ? (moving ? 6 : 2.5) : moving ? (inp.sprint ? 6 : 9) : 8.5, dt);
      if (this.go.x > 6.5 && this.clock > (this.skid || 0) && !up && (!moving || Math.abs(turn) > 1.6)) { this.skid = this.clock + .5; g.dust(this.root.position, 6); } // braking hard or doubling back throws up sand
      const w = moving ? Math.atan2(want.x, want.z) : this.course ?? this.face, c = gd ? w : this.face + clamp(angDiff(this.face, w), -.9, .9) * .45; this.course = moving ? w : this.face; if (gd && moving) this.course = w;
      const k = up ? 7 : 16; this.vel.x = damp(this.vel.x, Math.sin(c) * this.go.x, k, dt); this.vel.z = damp(this.vel.z, Math.cos(c) * this.go.x, k, dt);
    } else if (this.state === 'climb') {
      const s = this.hold, a = Math.atan2(this.wall.x, this.wall.z), top = s.top ?? -99, alt = this.pos.y + this.y, into = -(want.x * this.wall.x + want.z * this.wall.z), across = want.x * Math.cos(a) - want.z * Math.sin(a);
      const beat = .55 + .9 * Math.sin(this.cph * Math.PI) ** 2, rise = this.reachT > 0 ? 8.5 : (Math.abs(into) > .25 ? into * (into > 0 ? inp.sprint ? 4.8 : 3.5 : 4.4) : 0) * beat; // it goes up in pulls, a pair of paws at a time
      this.go.x = damp(this.go.x, rise, 16, dt); this.go.v = 0; this.side = damp(this.side || 0, Math.abs(across) > .3 ? across * 2.6 : 0, 12, dt); this.vy = 0; this.vel.set(0, 0, 0);
      const c = this.cph; this.cph += (Math.abs(this.go.x) + Math.abs(this.side)) * dt * 1.25; if (Math.floor(this.cph) !== Math.floor(c)) { g.sound('pad'); const p = this.pos.clone(); p.y = alt + .5; g.dust(p, 1); }
      this.y = Math.max(0, this.y + this.go.x * dt); const h = this.pos.y + this.y, R = wide(s, h + .5) + .42, b = a + this.side / R * dt; this.wall.x = Math.sin(b); this.wall.z = Math.cos(b); this.pos.x = damp(this.pos.x, s.x + this.wall.x * R, 20, dt); this.pos.z = damp(this.pos.z, s.z + this.wall.z * R, 20, dt); this.face += angDiff(this.face, b + Math.PI) * (1 - Math.exp(-16 * dt));
      goal = P.climb.slice(); goal[1] -= Math.atan2(clamp(wide(s, h + .2) - wide(s, h + .95), 0, .8), .75); goal[2] = Math.sin(this.cph * Math.PI) * .1 + this.side * .06; goal[5] = Math.cos(this.cph * Math.PI) * .16;
      if (h > top + .1) { this.state = 'move'; this.go.x = 0; } // what it held on to has gone
      else if (h > top - .72 && this.go.x > .2) { this.state = 'move'; this.grip = .5; this.vault = .5; this.vy = 7.2; this.go.x = 3.6; this.vel.set(-this.wall.x * 3.6, 0, -this.wall.z * 3.6); g.sound('jump'); } // over the lip
      else if (this.y === 0 && rise <= 0) { this.state = 'move'; this.grip = .2; this.go.x = 0; }
    } else if (this.state === 'swing') {
      const M = this.mv, [a, b] = M.lunge, prev = this.t - dt; this.face += angDiff(this.face, this.aim) * (1 - Math.exp(-25 * dt));
      const s = t => smooth(clamp((t - a) / (b - a))), step = (s(this.t) - s(prev)) * this.reach / Math.max(dt, 1e-4); this.vel.set(Math.sin(this.face) * step, 0, Math.cos(this.face) * step); if (M.light && moving) this.vel.addScaledVector(want, this.t < M.live[0] - .06 ? 1.6 : this.t < M.live[1] ? .8 : .5); // keep moving through the string
      if (!this.thrown && this.t >= M.live[0] - .05) { this.thrown = true; g.heave(M, this); } // the moment the weight goes
      if (M.hop) this.y = Math.sin(clamp((this.t - M.hopAt) / (M.land - M.hopAt)) * Math.PI) * M.hop;
      if (M.jump && !this.leapt && this.t >= M.jump[0]) { this.leapt = true; this.vy = M.jump[1]; this.y = Math.max(this.y, .03); }
      if (M.dive) { if (this.t > .12 && this.y > 0) this.vy = -24; if (this.y > 0) this.t = Math.min(this.t, M.dive); } else if (M.fall) this.vy = this.t < M.fall ? Math.max(this.vy * Math.exp(-14 * dt), .2) : up ? Math.min(this.vy, -17) : this.vy;
      else if (M.hang) { if (up && this.t < M.hang) this.vy = 25 * dt; } else if (up && !M.jump) this.vy = Math.max(this.vy, -1.5);
      for (let i = 1; i <= 5; i++) { // sample between frames, so a fast edge never skips past a body
        const t = prev + dt * i / 5; if (t < M.live[0] - .06 || t > M.live[1] + .1) continue; const tb = this.mv.dive && this.y > 0 ? Math.min(t, this.mv.dive) : t; this.rig(this.poseAt(t), 0, 0, 0, M.cut ? this.blade(tb) : null); this.sword.updateWorldMatrix(true, false); const base = V(0, .3, 0).applyMatrix4(this.sword.matrixWorld), tip = V(0, 2, 0).applyMatrix4(this.sword.matrixWorld); g.edge(base, tip, this.last, M, this, t >= M.live[0] - .05 && t <= M.live[1] + .05); this.last = tip;
        g.trail(base, tip, this.boost > 1 ? 2 : 1); if (!M.light && t >= M.live[0] && t <= M.live[1]) g.cut(base, tip, M, this); }
      if (M.light && this.t >= M.live[0] && prev <= M.live[1]) { g.arc(M, this); if (!this.landed) { this.landed = true; if (M.thud) g.dust(this.pos, 7); if (M.thud) { g.thud(this.pos); g.scar(this, 1.1, 1.5); } } }
      if (M.hop && !this.landed && this.t >= M.land) { this.landed = true; g.land(this, M); }
      const np = this.poseAt(this.t); if (dt > 1e-3) this.pv = np.map((v, i) => clamp((v - this.pose[i]) / dt, -20, 20)); this.pose = np; if (this.t > M.dur || (this.t > M.cancel + .06 && moving && !this.buffer)) this.state = 'move';
    } else if (this.state === 'roll') { const k = clamp(this.t / RULES.dodge), s = 10.5 * (1 - k * .6) * (this.back ? -.85 : 1); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); flip = smooth(k) * TAU * (this.back ? -1 : 1); goal = P.tuck; if (k >= 1) this.state = 'move'; }
    else if (this.state === 'slide') { const s = 12.5 * (1 - this.t * .75); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); goal = P.slide; if (rnd(1) < .5) g.dust(this.pos, 1); if (this.t > .65) this.state = 'move'; }
    else { this.vel.multiplyScalar(Math.exp(-6 * dt)); goal = P.broke; if (this.state !== 'dead' && this.t > (this.state === 'broke' ? RULES.broken : .32)) this.state = 'move'; if (this.state === 'dead' && this.t > 1.8) { this.reset(true); g.ui(); } }
    if (this.state !== 'climb' && !(this.state === 'swing' && this.mv.hop) && (this.y > 0 || this.vy > 0)) { this.vy -= 25 * dt; this.y = Math.max(0, this.y + this.vy * dt); }
    if (this.y === 0 && was > 0) { this.sqv = clamp(this.vy * .45, -7, -2); this.sink = clamp(-this.vy * .024, 0, .26); g.sound('pad'); this.air2 = true; this.thrust = false; g.dust(this.pos, 4); if (this.state === 'swing' && this.mv.fall) { g.dust(this.pos, 5); g.thud(this.pos); } if (this.state === 'swing' && this.mv.dive) g.land(this, this.mv); this.vy = 0; }
    if (goal !== P.sit && goal !== P.stretch && goal !== P.loaf) this.wash = this.doze = 0; if (this.state !== 'move' || moving || up || (g.fight && g.nearest(9))) this.still = 0; else this.still += dt;
    if (this.flick > 0) goal = P.parry;
    if (this.state !== 'swing') { // a spring carries the body's speed out of a slash and into whatever comes next
      wrap(this.pose); const w = this.flick > 0 || this.state === 'guard' ? 32 : this.state === 'roll' ? 24 : this.still > 1 ? 4.5 : 10, e = Math.exp(-w * dt);
      for (let i = 0; i < 12; i++) { const x = this.pose[i] - goal[i], j = (this.pv[i] + w * x) * dt; this.pv[i] = (this.pv[i] - w * j) * e; this.pose[i] = goal[i] + (x + j) * e; }
    }
    this.pos.addScaledVector(this.vel, dt); const hop = this.state === 'swing' && this.mv.hop, alt = this.pos.y + (hop ? 0 : this.y), n = this.state === 'climb' ? null : collide(this.pos, .4, alt); if (!n) this.shove = 0; if (n) { this.wall = n; this.wallT = .16;
      // jump at something tall and keep pushing and the claws go in; a run straight at it does the same
      const push = want.x * n.x + want.z * n.z, tall = n.s.climb && n.top - alt; if (this.state === 'move' && this.grip <= 0 && tall > .8 && ((this.y > .12 && this.vy < 6 && push < -.35) || (this.y < .05 && push < -.75 && tall > 1.2 && (this.shove = (this.shove || 0) + dt) > (inp.sprint ? .03 : .22)))) { this.shove = 0; this.state = 'climb'; this.t = 0; this.hold = n.s; this.go.x = clamp(this.vy, 1, 6); this.side = 0; this.vy = 0; this.air2 = true; this.thrust = false; if (this.y < .05) this.y = .06; this.sqv = -3; g.sound('pad'); g.dust(this.root.position, 3); } }
    // what is underfoot: walking off an edge is a fall, and just reaching one is enough to scramble up
    const f = footing(this.pos.x, this.pos.z, alt); this.mantle = damp(this.mantle, 0, 14, dt); this.deck = f > height(this.pos.x, this.pos.z) + .05;
    if (hop) this.pos.y = damp(this.pos.y, f, 12, dt); else if (this.y > 0) { if (alt < f) this.mantle += f - alt; this.pos.y = f; this.y = Math.max(alt - f, .001); if (alt < f && this.vault > 0) { this.vault = this.vy = this.y = 0; this.go.x = 1; this.vel.multiplyScalar(.3); this.air2 = true; this.sqv = -3; g.sound('pad'); } } else if (f < this.pos.y - .4) { this.y = this.pos.y - f; this.pos.y = f; this.vy = 0; } else this.pos.y = damp(this.pos.y, f, 22, dt);
    const near = this.state === 'move' && !inp.sprint && g.nearest(8); this.look = near ? clamp(angDiff(this.face, Math.atan2(near.pos.x - this.pos.x, near.pos.z - this.pos.z)), -1, 1) : 0;
    this.draw(Math.max(dt, 1e-4), flip, turn, inp.sprint && moving); if (this.footfall) { g.sound('pad'); g.dust(this.pos, 1); }
    if (this.thump) { g.sound('set'); g.dust(this.tip, 2); } if (this.touch && Math.hypot(this.vel.x, this.vel.z) > .8) g.groove(this.tip);
  }
  /** Where something carried is held. */
  above(b) { return V(this.pos.x, this.pos.y + this.y + 1.25 - b.low, this.pos.z); }
  /** Left alone a cat sits, washes, gets up to stretch, and in the end curls up. */
  rest() {
    const t = this.still; this.doze = t > 24 ? 1 : 0; this.wash = t > 6 && t < 11 ? 1 : 0;
    return t < 3 ? P.idle : t < 13 ? P.sit : t < 15.2 ? P.stretch : t < 17 ? P.idle : t < 24 ? P.sit : P.loaf;
  }
  draw(dt, flip, turn, sprint) {
    const st = this.state, c = this.clock, sp = Math.hypot(this.vel.x, this.vel.z), up = this.y > .05, bad = st === 'hurt' || st === 'broke', gait = (st === 'move' || st === 'guard') && !up, p = [...this.pose], yaw = this.face + p[0];
    this.runW = damp(this.runW, gait ? clamp((sp - .2) / 1.4) : 0, gait ? 12 : 20, dt); const run = this.runW; if (sp > 7.4) this.gallop = true; if (sp < 6.2 || !gait) this.gallop = false; this.q = damp(this.q, this.gallop ? 1 : 0, 13, dt); const q = this.q; // in one gait or the other, changing within a stride
    // two gaits, both a cat's and not a dog's. The prowl: each hind paw follows the front paw of its own side, one foot at a time and nearly
    // in a single line, shoulders sliding, back low and head held still. The bound: hind pair, then front pair, the spine folding and opening like a bow
    const A = lerp(lerp(.16, .4, clamp(sp / 5.4)), .62, q), duty = lerp(lerp(.62, .42, clamp(sp / 5.4)), .27, q); const beat0 = Math.floor(this.phase); this.phase += dt * sp * duty / (2 * A); this.footfall = q > .5 && gait && Math.floor(this.phase) !== beat0; const ph = this.phase, w = ph * TAU, br = Math.sin(c * 2.2) * (1 - run);
    const bob = run * lerp(.01 * Math.cos(w * 2), .09 * Math.sin(w + 2.4), q) + br * .008, flex = run * q * .52 * Math.sin(w + .6), rock = run * lerp(.012 * Math.sin(w * 2), .12 * Math.sin(w + 1.2), q);
    this.surge = damp(this.surge, up ? 0 : clamp((this.lv - sp) / dt * .009, -.2, .16), 7, dt); this.lv = sp; const tv = st === 'move' ? clamp(this.yaw.v / 7, -1, 1) : 0; this.bank = spring(this.lean, tv * clamp(sp / 7) * .5, 9, dt); spring(this.nod, st === 'move' ? clamp(turn, -1.1, 1.1) : 0, 14, dt); this.lag = damp(this.lag, -tv * 1.2 - p[5] * 1.1, 6, dt); const ax = Math.sin(this.face) * .35, az = Math.cos(this.face) * .35; this.slope = damp(this.slope, up || this.deck ? 0 : clamp((height(this.pos.x + ax, this.pos.z + az) - height(this.pos.x - ax, this.pos.z - az)) / .7, -.6, .6), 10, dt); this.lk = damp(this.lk, st === 'move' ? this.look || (run < .2 && st === 'move' ? Math.sin(c * .45) * Math.sin(c * .17) * .8 : 0) : 0, 7, dt);
    if (st !== 'swing') { p[1] += rock - this.surge + this.slope * .8 + (up ? clamp(this.vy * .045, -.4, .45) : 0); p[2] -= this.bank; p[4] += run * lerp(.08, .1, q); p[2] += Math.sin(w) * .05 * run * (1 - q); p[5] += tv * .75 + Math.sin(w) * .15 * run * (1 - q); p[6] -= Math.sin(w) * .1 * run * (1 - q); p[6] += this.lk * .7 + this.nod.x * .6; // the head goes first, then the spine, then the feet
      p[7] -= rock * .85 + this.slope * .5 - this.surge * .7 + br * .03; }
    this.sink = damp(this.sink, 0, 6, dt); if (st !== 'swing') { p[4] += this.sink; p[7] -= this.sink * .6; }
    this.washW = damp(this.washW || 0, this.wash, 5, dt); this.dozeW = damp(this.dozeW || 0, this.doze, 2, dt); if (this.washW > .01) { p[7] += this.washW * (-.35 + Math.sin(c * 7) * .16); p[6] += this.washW * .4; } p[4] += this.dozeW * br * .012;
    if (st === 'dead') p[2] = 1.45 * clamp(this.t * 4), p[4] = .34 * clamp(this.t * 4);
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.28, .28); this.root.scale.set(1 - this.sq * .5, 1 + this.sq, 1 - this.sq * .5);
    const prowl = this.prowl = damp(this.prowl || 0, st === 'move' && !up ? run : 0, 9, dt), hy = prowl * lerp(.1, .15, q), hz = prowl * lerp(.06, .1, q); this.head.position.set(0, .33 - hy - bob * .7 * prowl, .5 + hz); this.collar.position.set(0, .185 - hy * .5, .405 + hz * .5); // the head goes low and forward, and floats level while the body works
    let B = null; if (st === 'swing' && this.mv.cut) { B = this.blade(this.t); this.hw = B.w; this.th = B.th; this.ta = B.ta; } else { this.hw = damp(this.hw, 0, 9, dt); if (this.hw > .01) B = this.arcAt(this.th, this.ta, this.hw, .28); } const hold = this.hw;
    this.rig(p, bob, flex, flip, B); this.hang(dt); this.body.visible = !(this.hurtT > 0 && this.inv > 0 && st !== 'roll' && Math.floor(this.inv * 16) % 2);
    for (const o of [this.body, this.chest, this.rump]) o.updateMatrix(); const cm = this.chest.matrix, rm = this.rump.matrix, inv = this.body.matrix.clone().invert();
    const R1 = (y, z) => V(0, y, z).applyMatrix4(rm), C1 = (y, z) => V(0, y, z).applyMatrix4(cm), waist = R1(0, -.02).add(C1(0, .02)).multiplyScalar(.5); waist.y += flex * .3 - .012 + br * .006;
    this.trunk.lay([R1(.05, -.53), R1(.03, -.46), R1(0, -.27), waist, C1(-.01, .2), C1(.08, .37), C1(.21 - hy * .6, .43 + hz * .6), C1(.3 - hy, .47 + hz)], [.01, .1, .15, .118 + br * .005, .168, .135, .095, .07], [.01, .115, .175, .13, .205, .165, .105, .075], Y);
    this.blink -= dt; if (this.blink < 0) this.blink = rnd(1.5, 5); this.eyes.forEach(e => e.scale.y = st === 'dead' || this.blink < .1 || this.dozeW > .6 ? .12 : this.washW > .5 ? .4 : bad ? 1.3 : st === 'swing' || st === 'guard' ? .6 : 1);
    this.ears.forEach((e, i) => { const s = i * 2 - 1, back = bad || q > .5 || st === 'swing' || st === 'roll' ? -.8 : 0; e.rotation.x = damp(e.rotation.x, back, 14, dt); e.rotation.z = -s * (.2 - back * .4) + (Math.sin(c * 1.3 + i * 9) > .985 ? .25 : 0); });
    // paws: planted in the world until the body leaves them behind; a stride blends over that; off the ground they gather or stretch
    const cy = Math.cos(yaw), sy = Math.sin(yaw), fy = Math.cos(this.face), fs = Math.sin(this.face), W = (x, z, o) => o.set(this.pos.x + x * cy + z * sy, 0, this.pos.z - x * sy + z * cy), lx = sp > .2 ? (this.vel.x * cy - this.vel.z * sy) / sp : 0, lz = sp > .2 ? (this.vel.x * sy + this.vel.z * cy) / sp : 1;
    this.air = damp(this.air, st === 'roll' || up || (st === 'swing' && !this.mv.cut && p[3] > .12) ? 1 : 0, 22, dt); const air = this.air, wide = 1 + p[4] * 1.1, gather = p[10], v = clamp(this.vy / 8, -1, 1);
    this.legs.forEach((l, i) => {
      l.h.set(l.s * .13, -.05, l.f * .27).applyMatrix4(l.f > 0 ? cm : rm); const zz = (hold > .4 ? l.f < 0 ? -.13 + l.s * .1 * Math.sign(Math.sin(this.th)) : .3 : l.f * .29 * wide + p[9]) + (st === 'swing' ? 0 : l.f < 0 ? clamp(p[1] - .15) * .5 : clamp(-p[1] - .15) * .9 - this.dozeW * .1), xx = l.s * lerp(.14, .19, hold) * wide, home = W(xx, zz, V()); home.x += this.vel.x * .06; home.z += this.vel.z * .06;
      const o = this.legs[3 - i], rest = this.legs.every(k => k === l || k === o || k.t >= .55); if (l.p.distanceTo(home) > 1.5 || (hold > .4 && l.f > 0)) { l.p.copy(home); l.t = 1; }
      if (l.t < 1) { l.t = Math.min(1, l.t + dt / .11); l.p.lerpVectors(l.a, home, smooth(l.t)); } else if (run < .5 && rest && l.p.distanceTo(home) > .15) { l.t = 0; l.a.copy(l.p); }
      const off = lerp((l.s > 0 ? 0 : .5) + (l.f > 0 ? .25 : 0), (l.f > 0 ? .48 : 0) + (l.s > 0 ? 0 : .06), q); let u = (ph + off) % 1; const down = u < duty, k = down ? u / duty : (u - duty) / (1 - duty), back = 2 * A * (1 - duty) / duty, z = down ? lerp(A, -A, k) : lerp(-A, A, smooth(k)) - back * k * (1 - k) * (1 - 2 * k), /* leaves and lands at the speed of the ground, so it never skates */ lift = down ? 0 : Math.sin(k * Math.PI) * lerp(.14, .2, q), sx = xx * lerp(.85, .4, run) + lx * z, sz = zz + lz * z;
      l.h.y += run * lerp(l.f > 0 ? .04 : .02, 0, q) * Math.cos((u - duty / 2) * TAU); // the shoulder rides up over a planted paw
      if (run > .5) { W(sx, sz, l.p); l.t = 1; }
      const gy = clamp(footing(l.p.x, l.p.z, this.pos.y) - this.pos.y, -.25, .25) * (up ? 0 : 1), px = l.p.x - this.pos.x, pz = l.p.z - this.pos.z, foot = V(px * fy - pz * fs, gy + .05 + Math.sin(l.t * Math.PI) * .1, px * fs + pz * fy), sw = V(sx * Math.cos(p[0]) + sz * Math.sin(p[0]), gy + .05 + lift, -sx * Math.sin(p[0]) + sz * Math.cos(p[0])); foot.lerp(sw, run).applyMatrix4(inv);
      const jump = l.f > 0 ? V(l.s * .13, -.34 + Math.max(v, 0) * .14, .5 - Math.max(-v, 0) * .06) : V(l.s * .13, -.42 + Math.max(v, 0) * .06, -.4 - v * .22), tuck = V(l.s * .12, -.28, l.f * .14), long = V(l.s * .13, -.2, l.f * .82), fly = jump.lerp(gather < 0 ? long : tuck, Math.abs(gather)); foot.lerp(fly, air); if (st === 'climb') { const u = (this.cph / 2 + (l.s * l.f > 0 ? 0 : .5)) % 1, far = this.go.x < -.2 ? -1 : 1, on = u < .6; foot.set(l.s * .2, on ? -.4 : -.4 + Math.sin((u - .6) / .4 * Math.PI) * .16, l.f * .34 + (on ? lerp(.2, -.2, u / .6) : lerp(-.2, .2, smooth((u - .6) / .4))) * far); } /* claws hold, pull past, and reach again */ if (i === 0 && this.washW > .01) foot.lerp(V(.07, .13 + Math.sin(c * 7) * .04, .66), this.washW); // one paw up to be licked
      if (l.f > 0 && hold > .01) foot.lerp(V(0, l.s < 0 ? .11 : -.2, 0).applyQuaternion(this.sword.quaternion).add(this.sword.position).applyMatrix4(inv), smooth(clamp(hold * 1.6))); // both front paws on the grip
      l.v = l.v ? l.v.lerp(foot, 1 - Math.exp(-(hold > .3 && l.f > 0 ? 220 : run > .5 && !air ? 90 : 34) * dt)) : foot.clone(); const t = l.v.clone(); elbow(l.h, t, LEG, LEG, V(0, 0, -l.f), l.e); const hi = l.h.clone().lerp(l.e, .5), lo = l.e.clone().lerp(t, .5); hi.z += l.f * .02; lo.z -= l.f * -.012;
      l.skin.lay([l.h, hi, l.e, lo, t], l.f > 0 ? [.062, .058, .042, .034, .042] : [.07, .088, .046, .034, .042], l.f > 0 ? [.09, .078, .047, .035, .045] : [.115, .112, .052, .036, .045], V(0, 0, 1)); l.paw.position.copy(t); l.paw.position.z += .03; l.paw.rotation.x = run * (down ? 0 : (1 - k) * .9);
    });
    // tail: a chain of angles that trails each turn, streams at a gallop and bristles when hurt
    this.fluff = damp(this.fluff, bad ? 2.2 : 1, 12, dt); this.lag += this.dozeW * dt * 15; this.curl = damp(this.curl, this.dozeW > .3 ? 0 : st === 'roll' ? .5 : q > .5 ? .07 : up ? .08 : bad ? 0 : lerp(.24, .13, run), 7, dt); this.rise = damp(this.rise, this.dozeW > .3 ? -.05 : bad ? 1.2 : q > .5 ? -.12 : up ? .3 : lerp(.05, -.3, run), 7, dt);
    let at = V(0, .07, -.44).applyMatrix4(rm); const T1 = [at]; for (let i = 0; i < 8; i++) { const y = Math.PI + this.lag * i * .2 + Math.sin(c * 2 + w * .5 * run - i * .6) * (.05 + i * .035), nx = at.clone().addScaledVector(dir(y, this.rise + this.curl * i + Math.sin(w - i * .5) * .12 * q), .15); T1.push(nx); at = nx; }
    const thick = [.042, .038, .036, .035, .034, .033, .031, .026, .006].map((r, i) => r * (1 + (this.fluff - 1) * Math.min(1, i / 2))); this.brush.lay(T1, thick, thick, Y);
    this.edge.color.set(this.counter > 0 ? 0xfff3b0 : this.flick > 0 ? C.glaze : 0xded9ea); this.root.updateMatrixWorld(true);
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
