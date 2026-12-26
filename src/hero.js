import * as T from 'three';
import { V, C, mat, mesh, spring, stretch, clamp, lerp, smooth, damp, angDiff, elbow, rnd } from './util.js';
import { height, footing, collide, wide } from './land.js';

/* A tomcat the size of a bear, in as much old plate as he can carry: moss on the shoulders, a torn cloak, and a greatsword
   longer than he is. He drags it when he walks and puts it over his shoulder to run.

   pose = [spin, lean, roll, lift, crouch, twist, head yaw, head pitch, head roll, forward, curl]
     spin and twist are + to the left, lean is + backwards, head pitch is + up; curl 1 = rolled into a ball. */
const TAU = Math.PI * 2;

/* RULES OF THE FIGHT, in seconds. Everything defensive reads from here. */
export const RULES = {
  parry: [.2, .133, .067, 0], parryReset: .5, // each hasty press shrinks the window; half a second's calm or a parry restores it
  riposte: 1.1, feintRest: .8, // after a parry the next slash hits double; a feint has to rest
  slip: .24, // a dodge begun this late, just before the blow, earns the same double hit as a parry
  dodge: .5, dodgeSafe: .4, // the last tenth of a dodge can be hit
  postureWait: 1, postureRate: 2.4, guardRate: 2, byHealth: [.1, .33, .66, 1], // hurt cats recover posture slowly; holding guard doubles it
  broken: 1.2,
};
/* SWINGS. The knight takes the greatsword in both hands. A cut is not a set of poses: it is the blade going
   round one great circle. `tilt` leans that circle (0 level, -PI/2 upright, over the head) and the blade's angle on it runs
   `from` > `to`: 0 is straight ahead, + is to his left, and beyond PI is behind his back. Until `a` the blade is hauled
   back; from `a` to `b` it gathers speed, passes the front at its fastest and runs on until its weight is spent. The body is
   worked out from the blade: hips first, blade dragging behind, then the blade pulling him along after it.
   Where one cut ends the next begins, so a string is one unbroken path. */
const UPRIGHT = -Math.PI / 2;
/* THE STRING: click, click, click. A set order of five sharing one reach, arc and damage; the fifth is the finisher. */
const LIGHT = { light: 1, live: [.34, .46], cancel: .6, dur: 1.05, dmg: 1.75, post: 1.75, stop: .05, push: 4, range: 2.3, arc: 1.25, lunge: [.2, .44, 1.7] };
export const STRING = [
  { ...LIGHT, side: 1, cut: { from: -2.4, to: 2.2, tilt: -.32, a: .2, b: .7 } }, // right to left, falling a little
  { ...LIGHT, side: -1, cut: { from: 2.55, to: -2.2, tilt: -.5, a: .19, b: .7 } }, // back the same way, rising to the shoulder
  { ...LIGHT, side: 1, cut: { from: -2.55, to: 2.3, tilt: -.95, a: .2, b: .7 } }, // steeply down across the body
  { ...LIGHT, side: 1, cut: { from: 2.6, to: TAU + 1.9, tilt: -.1, a: .06, b: .7, spin: 1, sink: .1 } }, // and lets it carry on round, turning with it
  { ...LIGHT, side: 0, thud: 1, last: 1, dmg: 3.5, post: 3.5, push: 9, stop: .08, live: [.47, .57], cancel: .92, dur: 1.45, lunge: [.3, .5, 1.7], cut: { from: 4.05, to: TAU + .5, tilt: UPRIGHT, a: .34, b: .51, drop: 1 } }, // up behind the back, over the head, into the ground
];
/* IN THE AIR the same click is a downswing, or a thrust when a direction is held. */
const FLY = { ...LIGHT, air: 1, live: [.2, .32], cancel: .5, dur: .85 };
const AIR = {
  airDown: { ...FLY, side: 0, fall: .16, lunge: [.1, .28, 1.4], cut: { from: -2.2, to: .5, tilt: UPRIGHT, a: .12, b: .3, drop: 1 } },
  airThrust: { ...FLY, live: [.18, .27], cancel: .42, dur: .76, side: 0, hang: .29, push: 6, lunge: [.15, .32, 4.8], cut: { from: -.1, to: -.02, tilt: -.5, a: .16, b: .25, thrust: 1 } }, // gathers up, then one long line behind the point
};
/* HEAVIES: R plus a direction picks one. Longer to haul back, further to go round.
   `link` is when the next cut may begin, `sends` is where it throws what it cuts, `drift` is how fast he can walk while it goes round. */
const HEAVY = { heavy: 1, dmg: 4.5, post: 4.5, stop: .09, push: 9, cancel: 1.02, dur: 1.5 };
export const MOVES = {
  leftH: { ...HEAVY, side: 1, link: .92, sends: 'out', drift: 2.4, live: [.46, .88], lunge: [.4, .85, 2.4], cut: { from: -2.9, to: TAU + 1.15, tilt: -.22, a: .34, b: 1, spin: 1, sink: .12 } }, // the great whirl: once and a half round
  rightH: { ...HEAVY, side: -1, link: .92, sends: 'out', drift: 2.4, live: [.46, .88], lunge: [.4, .85, 2.4], cut: { from: 2.9, to: -TAU - 1.15, tilt: -.45, a: .34, b: 1, spin: -1, sink: .08 } }, // the other way, low then rising
  thrustH: { ...HEAVY, side: 0, link: .7, dig: .12, sends: 'on', live: [.42, .62], cancel: .9, dur: 1.3, lunge: [.36, .58, 5.4], cut: { from: -.12, to: -.02, tilt: -.6, a: .36, b: .5, thrust: 1 } }, // drawn back to the hip, then everything behind the point
  riseH: { ...HEAVY, side: 0, link: .7, dig: .3, sends: 'up', dmg: 3.8, post: 6, push: 2, cancel: .86, dur: 1.3, live: [.36, .62], lunge: [.28, .5, 1.2], jump: [.4, 9.5], cut: { from: -2.45, to: 2, tilt: 1.15, a: .26, b: .74 } }, // dragged up out of the ground, and he goes up with it
  downH: { ...HEAVY, side: 0, link: .88, dig: .34, dmg: 6, post: 6, stop: .12, cancel: 1.05, dur: 1.6, live: [.54, .7], hop: 2.2, hopAt: .2, slam: 3.4, land: .66, lunge: [.2, .62, 3.4], cut: { from: 3.75, to: TAU + .5, tilt: UPRIGHT, a: .46, b: .66, drop: 1 } }, // a leap with the whole sword overhead
  plunge: { ...HEAVY, side: 0, dmg: 4, post: 4, dur: 1.05, live: [.1, .5], cancel: .7, dive: .24, slam: 2.6, lunge: [0, .24, .6], cut: { from: -2.2, to: .5, tilt: UPRIGHT, a: .1, b: .3, drop: 1 } },
  dart: { side: 1, dur: .85, live: [.12, .34], cancel: .5, dmg: 3, post: 3, stop: .05, push: 1, ghost: 1, lunge: [.1, .34, 5], cut: { from: -2.3, to: 2, tilt: -.12, a: .1, b: .42, sink: .14 } }, // straight through and past
};
/** The direction k of the way round from a to b, at an even pace. */
const arc = (a, b, k) => { const w = Math.acos(clamp(a.dot(b), -1, 1)), s = Math.sin(w); return s < .01 ? a.clone().lerp(b, k).normalize() : a.clone().multiplyScalar(Math.sin((1 - k) * w) / s).addScaledVector(b, Math.sin(k * w) / s).normalize(); };
/** How far through the swing the blade is. It starts reluctantly, whips through the middle and takes a long time to stop. A drop only gets faster. */
const travel = (c, t) => { const u = clamp((t - c.a) / (c.b - c.a)); return c.drop ? u ** 2 : 1 - (1 - u ** 1.75) ** 2.5; };
const P = { climb: [0, 0, 0, 0, 0, 0, 0, .35, 0, 0, 0], idle: [0, .05, 0, 0, .01, -.08, .08, 0, 0, 0, 0], ready: [0, -.04, 0, 0, .09, -.38, .38, .04, 0, 0, 0], run: [0, -.04, 0, 0, .02, 0, 0, .05, 0, 0, 0], sprint: [0, -.36, 0, 0, .07, -.12, .1, .2, 0, 0, 0], air: [0, .08, 0, 0, 0, -.18, .18, .02, 0, 0, 0], stand: [0, .07, 0, 0, 0, 0, 0, .03, 0, 0, 0], landed: [0, -.3, 0, 0, .5, .2, -.1, -.1, 0, 0, .05],
  tuck: [0, -.35, 0, 0, .4, 0, 0, -.5, 0, 0, 1], slide: [0, .62, .12, 0, .52, .3, -.25, -.45, 0, 0, .25], guard: [0, -.08, 0, 0, .16, .3, -.28, .04, 0, 0, 0], parry: [.18, .06, 0, 0, .06, .5, -.5, .1, 0, .1, 0], shoulder: [0, .05, -.03, 0, .02, -.14, .1, .04, -.05, 0, 0], kneel: [0, -.16, 0, 0, .52, 0, 0, -.5, 0, 0, .1], broke: [0, -.5, .12, 0, .3, .25, .1, -.5, .25, -.05, .3] };
const HOLD = { poise: [[.1, .5, -.05], [.12, -.3, .95], [1, .1, 0]], drive: [[.22, .1, .5], [.12, -.3, .95], [1, .1, 0]], // how the sword is held when it is not being swung: the hand, from the right shoulder, then which way the blade points, then its edge
  trail: [[-.2, -.62, .05], [-.3, -.42, -.86], [.2, -.9, .37]], shoulder: [[.1, -.32, .5], [-.12, .66, -.74], [.1, .79, .6]], back: [[.38, .2, -.54], [.42, -.88, -.2], [.9, .43, 0]], guard: [[.16, -.18, .58], [.93, .34, .12], [-.34, .93, 0]], parry: [[.22, 0, .62], [.62, .75, .22], [-.77, .63, 0]], tuck: [[.1, -.42, .2], [-.25, -.25, -.93], [.2, -.95, .2]], rest: [[-.1, -.44, .42], [-.2, .86, -.47], [1, 0, 0]], plant: [[0, 0, 0], [-.06, -1, .05], [1, 0, 0]] };
/** Old iron. One plain colour, so that every limb can be told from the next, and moss only where rain would lie. */
function worn(color, moss = .5) { const m = mat(color); m.onBeforeCompile = s => {
  s.vertexShader = 'varying vec3 vO,vU;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vU=normal;');
  s.fragmentShader = 'varying vec3 vO,vU;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float u=normalize(vU).y,n=sin(vO.x*7.+vO.z*3.)*sin(vO.z*8.-vO.x*2.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.24,.06),step(${(1.12 - moss * .5).toFixed(2)},u+n*.16));`); }; m.customProgramCacheKey = () => 'worn' + moss; return m; }
const Y = V(0, 1, 0), HIP = 1, THIGH = .49, SHIN = .49, ARM = .53, STOUT = 1.34, wrap = p => { for (let i = 0; i < 3; i++) p[i] = angDiff(0, p[i]); };

export class Hero {
  constructor(scene) {
    Object.assign(this, { pos: V(), vel: V(), face: 0, pose: [...P.idle], pv: Array(11).fill(0), phase: 0, runW: 0, yaw: { x: 0, v: 0 }, go: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, nod: { x: 0, v: 0 }, still: 0, slope: 0, gallop: false, q: 0, surge: 0, lv: 0, bank: 0, sq: 0, sqv: 0, clock: 0, look: 0, lk: 0, heft: 1, dip: 0, dipv: 0, max: 6, postMax: 10, air: 0, mode: 'trail', load: 0, strain: 0, fling: 0, lift: 0, stab: 0 });
    const iron = worn(0x93adc4), dull = worn(0x4a5a72, .2), plate = mat(0x4a5a72), trim = mat(0xd0a04a), under = mat(0x2c2838), cloth = mat(0x5b4fa6, { side: T.DoubleSide }), leather = mat(0x5a3a35), g = (p, x = 0, y = 0, z = 0) => { const o = new T.Group(); o.rotation.order = 'YXZ'; o.position.set(x, y, z); p.add(o); return o; }, cyl = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n), ball = (r, n = 1) => new T.IcosahedronGeometry(r, n);
    const R = this.root = new T.Group(); scene.add(R); const b = this.body = g(R), c = this.chest = g(b, 0, .1, 0);
    mesh(cyl(.27, .28, .22).scale(1, 1, .84), under, 0, 0, 0, b); mesh(cyl(.3, .43, .28).scale(1, 1, .86), dull, 0, -.11, 0, b); mesh(cyl(.315, .315, .09).scale(1, 1, .86), leather, 0, .05, 0, b); mesh(new T.BoxGeometry(.14, .12, .06), mat(0xb98a3c), 0, .05, .27, b);
    mesh(cyl(.42, .3, .48).scale(1, 1, .78), iron, 0, .28, 0, c); mesh(ball(.29, 1).scale(1.2, .95, .72), iron, 0, .33, .13, c); mesh(ball(.27, 1).scale(1.25, .9, .6), dull, 0, .34, -.14, c); mesh(cyl(.19, .37, .12).scale(1, 1, .8), dull, 0, .57, 0, c); mesh(cyl(.14, .15, .12), under, 0, .63, 0, c);
    // one great shoulder plate, and on the other side what is left of its fellow
    const big = g(c, .47, .49, 0); big.rotation.z = -.32; mesh(ball(.3, 1).scale(1, .74, 1.02), iron, 0, .02, 0, big); mesh(cyl(.28, .31, .1), dull, .03, -.1, 0, big); mesh(cyl(.24, .28, .1), trim, .06, -.19, 0, big); const small = g(c, -.46, .48, 0); small.rotation.z = .3; mesh(ball(.235, 1).scale(1, .8, 1), dull, 0, 0, 0, small); mesh(cyl(.2, .23, .09), trim, -.03, -.1, 0, small);
    // the head: a big black tomcat's, with an iron cap between the ears and guards down the cheeks
    const h = this.head = g(c, 0, .66, .04), fur = this.fur = mat(0x2c2839), pale = mat(0x575069), pink = mat(0xd98a94);
    mesh(cyl(.2, .27, .16), fur, 0, -.03, -.01, h); mesh(ball(.255, 1).scale(1.12, .95, 1), fur, 0, .17, 0, h); for (const k of [-1, 1]) { mesh(ball(.12, 1).scale(1.1, .8, .8), fur, k * .17, .09, .09, h); mesh(ball(.075, 1).scale(1.05, .8, .9), pale, k * .058, .085, .235, h); for (const y of [.1, .065]) mesh(new T.BoxGeometry(.2, .01, .01), pale, k * .24, y, .2, h).rotation.set(0, k * .35, k * (y - .08) * 5); }
    mesh(ball(.05, 0).scale(1.3, .7, .7), pink, 0, .13, .285, h); mesh(ball(.075, 0).scale(1, .6, 1), fur, 0, .02, .2, h);
    this.ears = [-1, 1].map(k => { const e = g(h, k * .165, .4, -.01); e.rotation.z = -k * .28; mesh(new T.ConeGeometry(.115, .27, 4).scale(1, 1, .6), fur, 0, .08, 0, e); mesh(new T.ConeGeometry(.068, .18, 4).scale(1, 1, .5), pink, 0, .06, .034, e); return e; });
    mesh(cyl(.15, .3, .17, 10).scale(1, 1, 1), iron, 0, .355, -.01, h); mesh(cyl(.308, .312, .05, 10).scale(1, 1, 1), trim, 0, .272, -.005, h); mesh(new T.BoxGeometry(.05, .17, .05), trim, 0, .345, .245, h).rotation.x = -.6; for (const k of [-1, 1]) mesh(new T.BoxGeometry(.045, .22, .17), iron, k * .272, .13, -.03, h);
    this.glint = new T.MeshBasicMaterial({ color: 0xe6f59a }); this.eyes = [-1, 1].map(k => { const e = mesh(ball(.052, 1).scale(1.15, .85, .5), this.glint, k * .1, .195, .225, h); e.rotation.z = k * .25; mesh(new T.BoxGeometry(.014, .066, .02), mat(0x0d0a14), 0, 0, .022, e); return e; }); this.eyes.forEach(e => e.castShadow = false);
    const green = mat(0x5f8f3a), dark = mat(0x3c6b34), tuft = (p, x, y, z, s) => { mesh(ball(.075 * s, 0).scale(1.3, .55, 1.2), green, x, y, z, p); mesh(ball(.05 * s, 0).scale(1.2, .6, 1), dark, x + .06 * s, y - .01, z + .05 * s, p); }; tuft(big, .02, .23, -.06, 1.8); tuft(c, -.16, .57, -.17, 1.3); tuft(small, 0, .17, .03, 1.1); this.pads = [big, small].map(o => ({ o, z: o.rotation.z, up: 0, fore: 0 }));
    // the tail: a chain that comes out under the cloak and is always a little late
    this.tail = Array.from({ length: 8 }, (_, i) => ({ m: mesh(cyl(.088 - i * .005, .092 - i * .005, 1, 7), fur, 0, 0, 0, R), p: V(), k: mesh(ball(.09 - i * .005, 1), fur, 0, 0, 0, R) })); this.wag = { x: 0, v: 0 };
    // the cloak: rows of a cloth that trail behind the shoulders, torn along the bottom
    this.cols = 7; this.rows = 9; const cg = this.cg = new T.PlaneGeometry(1, 1, this.cols - 1, this.rows - 1), cl = this.cloak = new T.Mesh(cg, cloth); cl.castShadow = true; cl.frustumCulled = false; R.add(cl); this.tear = [.82, 1, .8, .96, .84, 1.02, .78]; this.sway = Array.from({ length: this.rows }, () => V());
    this.tab = mesh(new T.BoxGeometry(.27, .48, .025).translate(0, -.24, 0), mat(0x5b4fa6), 0, -.02, .39, b);
    // stout: everything on the trunk is let out sideways and front to back, the height stays
    for (const o of [...b.children, ...c.children]) if (o.isMesh) { o.scale.x *= STOUT; o.scale.z *= STOUT; o.position.x *= STOUT; o.position.z *= STOUT; } for (const o of c.children) if (o.isMesh && o.position.y > .2 && o.position.y < .5) { o.scale.x *= 1.1; o.scale.z *= 1.14; o.scale.y *= 1.06; } for (const o of [big, small]) { o.position.x *= STOUT * 1.02; o.scale.setScalar(1.12); } h.scale.setScalar(1.3); h.position.y -= .02;
    // THE GREATSWORD. It runs along +Y of this group from the grip
    const w = this.sword = g(R), steel = mat(0xa9a6c4), gold = worn(0xb08a3e, .3), shape = new T.Shape([[-.1, .3], [-.1, 1.05], [-.075, 1.1], [-.1, 1.17], [-.1, 1.72], [0, 2.02], [.1, 1.72], [.1, .78], [.08, .74], [.1, .68], [.1, .3], [.06, .24], [-.06, .24]].map(p => new T.Vector2(...p)));
    mesh(cyl(.032, .032, .56, 6), mat(0x4a2b3f), 0, -.06, 0, w); mesh(ball(.065, 0), gold, 0, -.36, 0, w); mesh(new T.BoxGeometry(.5, .07, .09), gold, 0, .23, 0, w); [-1, 1].forEach(k => mesh(ball(.055, 0), gold, k * .25, .23, 0, w));
    mesh(new T.ExtrudeGeometry(shape, { depth: .085, bevelEnabled: false }).translate(0, 0, -.0425), steel, 0, 0, 0, w);
    this.edge = new T.MeshBasicMaterial({ color: 0xded9ea }); [[-1, .68, .7], [-1, 1.45, .5], [1, .5, .34], [1, 1.25, .9]].forEach(([k, y, l]) => mesh(new T.BoxGeometry(.03, l, .092), this.edge, k * .09, y, 0, w)); mesh(new T.BoxGeometry(.035, 1.1, .095), mat(0x6f6b8c), 0, .86, 0, w); mesh(ball(.05, 0).scale(1, 1.4, 1.1), dark, .05, .36, 0, w);
    for (const o of w.children) { o.scale.x *= 1.28; o.position.x *= 1.28; } // broad enough to be read at a glance
    const rod = (a, b, m) => mesh(cyl(b, a, 1, 7), m, 0, 0, 0, R);
    this.arms = [1, -1].map(s => ({ s, up: rod(.2, .18, fur), lo: rod(.165, .205, dull), bi: mesh(ball(.215, 1), fur, 0, 0, 0, R), el: mesh(ball(.2, 0), dull, 0, 0, 0, R), hand: mesh(ball(.17, 1).scale(1.05, .9, 1.1), fur, 0, 0, 0, R), S: V(), S0: V(), E: V(), v: null }));
    for (const a of this.arms) { mesh(cyl(.225, .215, .2, 8), trim, 0, .36, 0, a.lo); for (const x of [-.09, 0, .09]) mesh(ball(.062, 0), pale, x, .11 - Math.abs(x) * .25, .07, a.hand); } // a gold cuff and grey toes, so that each arm can be followed down to its paw
    this.legs = [1, -1].map(s => ({ s, up: rod(.265, .205, dull), lo: rod(.23, .175, iron), kn: mesh(ball(.22, 0), iron, 0, 0, 0, R), foot: mesh(new T.BoxGeometry(.32, .18, .52).translate(0, 0, .08), plate, 0, 0, 0, R), H: V(), K: V(), p: V(), a: V(), t: 1, v: null }));
    const q = this.legs[0].foot.geometry.attributes.position; for (const l of this.legs) { const q = l.foot.geometry.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) > .1) { q.setX(i, q.getX(i) * .7); if (q.getY(i) > 0) q.setY(i, -.01); } l.foot.geometry.computeVertexNormals(); } // pointed iron shoes
    this.so = V(...HOLD.trail[0]); this.sd = V(...HOLD.trail[1]).normalize(); this.se = V(...HOLD.trail[2]).normalize(); this.reset();
  }
  reset(keep) {
    this.stab = 0;
    if (!keep) { this.pos.set(0, height(0, 2), 2); this.face = 0; this.legs.forEach(l => { l.p.set(l.s * .16, 0, 2); l.t = 1; }); }
    Object.assign(this, { hp: this.max, post: 0, state: 'move', t: 0, inv: keep ? 1.5 : 0, buffer: null, y: 0, vy: 0, moveName: null, step: 0, stepT: 0, counter: 0, lastParry: 9, haste: 0, feintT: 0, flick: 0, calm: 9, air2: true, thrust: false, mantle: 0, sink: 0, deck: false, hurtT: 0, wall: null, wallT: 0, hold: null, grip: 0, vault: 0, somer: 0, reachT: 0, cph: 0, hw: 0, two: 0, lead: 1, free: true, home: 1, th: -1.6, ta: 0 }); this.vel.set(0, 0, 0); this.yaw.v = this.go.x = this.go.v = 0;
  }
  /** How far he is above a golem's ground. */
  over(g) { return this.y + (this.deck ? this.pos.y - g.pos.y : 0); }
  get ghost() { return this.state === 'roll' || this.state === 'slide' || (this.state === 'swing' && this.mv.ghost); }
  /** Set the skeleton from a pose. The drawing and the hit test both use this, so the blade cuts where it is seen. */
  rig(p, bob = 0, flip = 0, B = null) {
    this.root.position.set(this.pos.x, this.pos.y + this.y - this.mantle, this.pos.z); this.root.rotation.y = this.face; const curl = Math.max(0, p[10]);
    this.body.position.set(this.ox || 0, HIP - p[4] + p[3] + bob, p[9]); this.body.rotation.set(-p[1] * .55 + flip, p[0], p[2]); // he hangs out against the weight of the blade
    this.chest.rotation.set(-p[1] * .6 + curl * .95, p[5], 0); this.head.rotation.set(-p[7] + p[1] * .78 + curl * .3, p[6], p[8]);
    for (const o of [this.body, this.chest, this.head]) o.updateMatrix(); const m = this.cm = this.body.matrix.clone().multiply(this.chest.matrix), sw = this.sword;
    for (const a of this.arms) a.S0.copy(a.S.set(a.s * .56, .47, 0).applyMatrix4(m));
    const place = (d, e) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(e, d, e.clone().cross(d))), S = this.arms[1].S; if (this.mode === 'plant') this.so.lerp(V(-.74, 1.42, .42).sub(S), this.kneel || 0); sw.position.copy(S).add(this.so); const e = this.se.clone().addScaledVector(this.sd, -this.se.dot(this.sd)).normalize(); sw.quaternion.copy(place(this.sd, e));
    if (flip) { const c = this.body.position, q = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), flip); sw.position.sub(c).applyQuaternion(q.clone().multiply(new T.Quaternion())).add(c); sw.quaternion.premultiply(q); sw.position.lerp(V(0, .1, .1).applyMatrix4(m), .3); }
    if (B && B.w > .001) { // both hands go ahead of the chest and are drawn towards wherever the blade is
      const d = B.d, at = V(0, .2, .1).applyMatrix4(m).add(V(d.x * .5, d.y * .42 - .06, d.z * .36 + .4)).add(V(0, 0, B.push)), low = (.05 - at.y) / 2.02; if (d.y < low) { const h = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - low * low) / h; d.x *= k; d.z *= k; d.y = low; B.e.addScaledVector(d, -B.e.dot(d)).normalize(); }
      sw.position.lerp(at, B.w); sw.quaternion.copy(place(d, B.e));
    }
    const both = Math.max(B ? B.w : 0, this.two || 0), y = Y.clone().applyQuaternion(sw.quaternion), v = V(); if (B) for (const [a, g, k] of [[this.arms[1], .12, 1], [this.arms[0], -.2, both]]) { v.copy(sw.position).addScaledVector(y, g).sub(a.S); a.S.addScaledVector(v.normalize(), .13 * k * B.w); } /* the shoulders go with the arms */ if (!flip || B) for (let n = 0; n < 4; n++) for (const [a, g, k] of [[this.arms[1], .12, 1], [this.arms[0], this.mode === 'guard' ? .5 : -.2, both]]) { v.copy(sw.position).addScaledVector(y, g).sub(a.S); const l = v.length(), o = l - ARM * 1.96; if (o > 0) sw.position.addScaledVector(v, -o / l * k); } // the grip is never further off than his arms are long
  }
  /** Where the blade is at time t: direction d, and e, the way its edge is going. First it is hauled from wherever it really was to the start of its circle,
      going up and over if the straight way would be through him; then round the circle. */
  blade(t) {
    const M = this.mv, c = M.cut, w = this.hw0 || smooth(clamp(t / Math.min(.24, c.a))), f = travel(c, t), sag = smooth(clamp((t - c.b) / .35)) * .28; if (t >= c.a) { const B = this.arcAt(lerp(c.from, c.to, f), c.tilt, w, sag, c.thrust ? lerp(-.42, .34, f) : 0); B.e.multiplyScalar(this.flat); return B; }
    const k = smooth(clamp(t / c.a)), B = this.arcAt(c.from, c.tilt, w, 0, c.thrust ? -.42 * k : 0), far = clamp((.35 - this.d0.dot(B.d)) / 1.1), mid = this.d0.clone().add(B.d).addScaledVector(V(0, .94, .34), far * 2.4).normalize(), d = arc(arc(this.d0, mid, k), arc(mid, B.d, k), k); // one curve, bent upwards, turned through evenly
    const e = this.e0.clone().lerp(B.e.multiplyScalar(this.flat), k); e.addScaledVector(d, -e.dot(d)); if (e.lengthSq() < .01) e.set(d.z, 0, -d.x); B.d = d; B.e = e.normalize(); B.th = lerp(this.th0, c.from, k); return B;
  }
  arcAt(th, ta, w, sag = 0, push = 0) { const s = Math.sin(th), c = Math.cos(th), d = V(s * Math.cos(ta), s * Math.sin(ta) - sag, c).normalize(), e = V(c * Math.cos(ta), c * Math.sin(ta), -s); e.addScaledVector(d, -e.dot(d)).normalize(); return { d, e, w, th, ta, push }; }
  /** The body that goes with the blade. It looks a moment ahead, because the hips turn before the sword does. */
  follow(t) {
    const M = this.mv, c = M.cut, lead = this.blade(t + .07), f = travel(c, t + .07), round = c.spin ? c.spin * TAU * f : 0, th = lead.th - (c.from > Math.PI && !c.spin ? TAU : 0) - round, side = clamp(c.tilt === UPRIGHT || c.thrust ? 0 : th, -2.6, 2.6);
    const load = smooth(clamp(t / c.a)) * (c.drop ? 1 - smooth(clamp((t - c.a + .04) / .2)) : 1 - smooth(clamp(f * 1.5))), spent = c.drop ? smooth(clamp((t - c.a - .01) / .26)) : smooth(clamp((f - .2) / .8)), up = smooth(clamp(t / .22)), down = smooth(clamp((t - M.cancel) / (M.dur - M.cancel)));
    const whip = 4 * f * (1 - f), back = c.drop ? load * .6 : c.thrust ? load * .16 : load * .26, fore = c.drop ? spent * 1.02 : c.thrust ? f * .52 : .08 + whip * .2 + spent * .24, tw = c.thrust ? lerp(-1.05, .5, f) : side * .42, spin = round + side * .3; // he winds up tall and wide, and comes down behind the blade
    const p = [spin, (back - fore) * up, side * -.11 * up, c.drop ? load * .09 : 0, ((c.sink || 0) + .05 + (M.dig || 0) * (M.hop ? Math.sin(clamp(t / (M.hopAt + .08)) * Math.PI) : load) /* down first, to go up */ + load * (c.drop ? -.02 : .12) + whip * .1 + spent * (c.drop ? .36 : .14)) * up, tw * up, clamp(-(side * .58 + (c.thrust ? tw * .8 : 0)), -1.1, 1.1), (fore - back) * .35, 0, -load * .24 + spent * .3 + (c.thrust ? f * .2 : 0), 0];
    return down ? p.map((v, i) => i < 3 ? lerp(v, Math.round(v / TAU) * TAU, down) : lerp(v, P.ready[i], down)) : p;
  }
  /** The greatsword is heavy. Unless it is being swung, shouldered or put away its tip sinks to the ground, lands with a thump and drags. */
  hang(dt) {
    const st = this.state, rest = this.flick <= 0 && this.y < .05 && (st === 'broke' || st === 'hurt' || st === 'dead' || ((st === 'move' || st === 'swing') && this.free && this.home > .75 && this.mode === 'trail')); this.touch = false; this.thump = 0;
    const was = this.heft; this.heft = damp(was, rest ? 1 : 0, rest ? 9 : 30, dt); if (this.heft < .004) { this.heft = 0; return; }
    const w = this.sword; w.updateWorldMatrix(true, false); const e = w.matrixWorld.elements, d = V(e[4], e[5], e[6]).normalize(), el = Math.asin(clamp(d.y, -1, 1)); if (was < .02) { this.dip = el; this.dipv = 0; }
    const a = Math.atan2(d.x, d.z) - clamp(this.yaw.v * .09, -.5, .5) * this.heft, tx = e[12] + Math.sin(a) * 1.8, tz = e[14] + Math.cos(a) * 1.8, f = footing(tx, tz, this.pos.y), low = Math.asin(clamp((f + .05 - e[13]) / 2, -.8, .5));
    this.dipv -= 24 * dt; this.dip += this.dipv * dt; if (this.dip <= low) { if (this.dipv < -2.2) { this.thump = -this.dipv; this.dipv *= -.22; } else { this.dipv = 0; this.touch = rest; } this.dip = low; }
    const t = lerp(el, this.dip, this.heft), to = V(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)), hq = this.root.getWorldQuaternion(new T.Quaternion()), turn = new T.Quaternion().setFromUnitVectors(d, to);
    w.quaternion.premultiply(hq).premultiply(turn).premultiply(hq.invert()); this.tip = V(e[12], e[13], e[14]).addScaledVector(to, 2); this.tip.y = f;
  }
  start(id, target, yaw, g) {
    let m; if (id === 'string') { if (this.stepT <= 0) this.step = 0; m = STRING[this.step]; this.beat = this.step + 1; this.step = (this.step + 1) % STRING.length; this.stepT = m.cancel + .5; } else { m = MOVES[id] || AIR[id]; this.step = 0; this.beat = 0; }
    Object.assign(this, { mv: m, state: 'swing', moveName: id, t: 0, hits: new Set(), cuts: new Set(), last: null, landed: false, leapt: false, reach: m.lunge[2], aim: yaw, boost: 1, prey: target, lap: false });
    const run = up => up || m.ghost ? 0 : .8; this.mx = this.vel.x * run(m.air || m.dive); this.mz = this.vel.z * run(m.air || m.dive); /* he does not stop dead to swing: the run goes into the blow */ this.track(yaw);
    if (this.counter > 0) { this.boost = 2; this.counter = 0; }
    wrap(this.pose); this.thrown = false; g.sound('coil');
    // pick the blade up from exactly where it is
    const c = m.cut, near = this.hw > .4 && !c.thrust, q = this.sword.quaternion; this.d0 = V(0, 1, 0).applyQuaternion(q); this.e0 = V(1, 0, 0).applyQuaternion(q); this.flat = this.e0.dot(this.arcAt(c.from, c.tilt, 1).e) < 0 ? -1 : 1; // it has two edges, so it never needs turning over
    if (this.drawn) { this.so.copy(this.sword.position).sub(this.arms[1].S0); this.sd.copy(this.d0); this.se.copy(this.e0); } this.hw0 = near ? 1 : 0; this.quick = near && m.heavy ? 1 + .35 * clamp((this.d0.dot(this.arcAt(c.from, c.tilt, 1).d) + .4) / .8) : 1; /* the blade is up already, so it takes less hauling, unless it has to come right round */ this.heft = 0; this.th0 = near ? this.th + Math.round((c.from - this.th) / TAU) * TAU : c.from * .3; this.lead = near ? -this.lead : 1; for (const l of this.legs) { l.a.copy(l.p); l.t = 1; l.set = false; }
    this.gap = [...this.pose]; const p0 = this.follow(0); this.gap = this.pose.map((v, i) => v - p0[i]);
  }
  /** Keep the blow pointed at what it is meant for, and long enough to get there. */
  track(yaw) {
    const m = this.mv, g = this.prey; if (!g || g.state === 'dead') { this.aim = yaw; return; } const dx = g.pos.x - this.pos.x, dz = g.pos.z - this.pos.z, d = Math.hypot(dx, dz); this.aim = Math.atan2(dx, dz); if (this.t > m.lunge[0]) return;
    const run = Math.max(0, (this.mx * dx + this.mz * dz) / (d || 1)) / 6; this.reach = m.ghost ? Math.min(d + g.r + 1.5, 7) : clamp(d - g.r - 1.05 - run, -.1, m.lunge[2] * 1.5);
  }
  poseAt(t) { if (this.mv.dive && this.y > 0) t = Math.min(t, this.mv.dive); const k = 1 - smooth(clamp(t / .2)); return this.follow(t).map((v, i) => v + this.gap[i] * k); }
  update(dt, inp, g) {
    this.clock += dt; for (const k of ['inv', 'stepT', 'counter', 'flick', 'wallT', 'hurtT', 'feintT', 'grip', 'reachT', 'vault', 'strain', 'fling', 'lift', 'stab']) this[k] -= dt; for (const k of ['t', 'lastParry', 'calm']) this[k] += dt;
    const st = this.state, m = this.mv, up = this.y > .02, want = V(inp.x, 0, inp.z), moving = want.length() > .15;
    if (this.calm > RULES.postureWait && (st === 'guard' || (st === 'move' && !inp.sprint))) this.post = Math.max(0, this.post - dt * RULES.postureRate * (st === 'guard' ? RULES.guardRate : 1) * RULES.byHealth[clamp(Math.ceil(this.hp / this.max * 4) - 1, 0, 3)]);
    if (this.calm > 5 && this.hp > 0 && this.hp < this.max && (this.calm - 5) % 1.2 < dt) { this.hp++; g.ui(); }
    for (const k of ['jump', 'dodge', 'parry']) if (inp[k]) this.buffer = [k, .16];
    const kept = this.buffer?.[2] && this.buffer[2] !== 'string' && st === 'swing'; // a heavy asked for in the middle of a swing is remembered until the swing is done
    if (inp.heavy && inp.swap && st === 'swing' && m.heavy && this.t < .16 && !up && MOVES[inp.heavy]) { const b = this.boost; this.start(inp.heavy, g.nearest(6.5), inp.yaw, g); this.boost = b; return this.update(0, { ...inp, heavy: null, swap: null }, g); }
    if ((inp.slash && !kept) || (inp.held && st === 'swing' && m.light && this.t > m.live[1] && !this.buffer)) this.buffer = ['slash', st === 'swing' && m.heavy ? 1.1 : .34, 'string']; if (inp.heavy) this.buffer = ['slash', st === 'swing' ? 1.3 : .34, inp.heavy];
    if (this.buffer && (this.buffer[1] -= dt) < 0) this.buffer = null;
    const windup = st === 'swing' && this.t < m.live[0], after = st === 'swing' && this.t > m.live[1] && !(m.dive && up);
    const free = st === 'move' || (st === 'swing' && this.t > (this.buffer?.[0] !== 'slash' ? m.cancel : m.light && !m.last && kept ? m.live[1] + .05 : m.link ?? m.cancel) && !(m.dive && up)) || (st === 'guard' && this.t > .1) || (st === 'roll' && this.t > RULES.dodge * .8) || st === 'slide' || st === 'climb';
    if (this.buffer) {
      const [k, , pick] = this.buffer; let used = true;
      if (k === 'slash' && st === 'climb' && (this.hold.golem || this.hold.titan)) { if (this.stab <= 0) { this.stab = .46; this.driven = false; g.sound('coil'); } else used = false; } // up here he does not swing: he drives it in
      else if (k === 'parry' && (free || after || (windup && this.feintT <= 0)) && !up) { if (windup) this.feintT = RULES.feintRest; this.haste = this.lastParry < RULES.parryReset ? Math.min(3, this.haste + 1) : 0; this.window = RULES.parry[this.haste]; this.lastParry = 0; this.state = 'guard'; this.t = 0; }
      else if (k === 'dodge' && (free || after) && (!up || this.air2)) { this.state = !up && inp.sprint && moving && Math.hypot(this.vel.x, this.vel.z) > 6.4 ? 'slide' : 'roll'; this.t = 0; this.slipped = false; this.inv = this.state === 'roll' ? RULES.dodgeSafe : .3; this.back = !moving; if (up) { this.air2 = false; this.vy = 2.5; } if (moving) this.face = Math.atan2(want.x, want.z); g.sound('roll'); g.dust(this.root.position, 3); }
      else if (k === 'jump' && st === 'climb' && moving && want.x * this.wall.x + want.z * this.wall.z < .3) { this.reachT = .26; g.sound('jump'); g.dust(this.root.position, 3); } // a leap up the wall; jump away from it, or with nothing held, kicks off
      else if (k === 'jump' && (free || after)) { if (st === 'climb') this.wallT = .16;
        if (this.wallT > 0 && up && !(this.wall.top - this.pos.y - this.y < 2 && this.air2 && want.x * this.wall.x + want.z * this.wall.z < -.3)) { // (a ledge within reach, and leaning into it, is climbed instead)
          const n = this.wall; this.grip = .35; this.vy = 8.6; this.vel.set(n.x * 8.5, 0, n.z * 8.5); this.face = Math.atan2(n.x, n.z); this.wallT = 0; this.air2 = true; this.go.x = 8.5; g.dust(this.root.position, 6); }
        else if (!up) { this.vy = st === 'slide' ? 9.6 : 8.6; this.y = .03; } else if (this.air2) { this.vy = 8.2; this.air2 = false; this.somer = .001; g.dust(this.root.position, 4); } else used = false;
        if (used) { if (moving && this.wallT !== 0) { const s = Math.max(4.6, Math.hypot(this.vel.x, this.vel.z)), w = Math.atan2(want.x, want.z); this.vel.x = Math.sin(w) * s; this.vel.z = Math.cos(w) * s; this.go.x = s; } // it pushes off the way it means to go
          this.state = 'move'; this.sqv = 5; g.sound('jump'); }
      }
      else if (k === 'slash' && (free || (st === 'roll' && this.t > .1))) { if (st === 'climb') this.grip = .4; const id = st === 'roll' || st === 'slide' ? 'dart' : up ? pick !== 'string' ? 'plunge' : moving && !this.thrust ? 'airThrust' : 'airDown' : pick; if (id === 'airThrust') { this.thrust = true; this.face = Math.atan2(want.x, want.z); } this.start(id, g.nearest(id === 'dart' ? 6 : id === 'airThrust' ? 5 : id === 'string' ? 4 : 6.5), id === 'airThrust' ? this.face : inp.yaw, g); }
      else used = false;
      if (used) this.buffer = null;
    }
    let goal = P.idle, turn = 0, flip = 0; if (this.somer) { this.somer += dt / (st === 'move' && this.y > .05 ? .52 : .2); if (this.somer >= 1 || this.state === 'roll' || this.state === 'climb') this.somer = 0; } const over = this.over2 = TAU * smooth(this.somer); /* head over heels, sword and all; a cut begun on the way round finishes it */ const was = this.y; this.fresh = this.prior !== this.state; this.prior = this.state; if (this.state !== 'move' && this.state !== 'guard') this.yaw.v *= Math.exp(-10 * dt);
    if (this.state === 'move' || this.state === 'guard') {
      const gd = this.state === 'guard', speed = !moving ? 0 : gd ? 2 : (inp.sprint ? 9.6 : 4.9) * (1 - (this.load || 0) * .35), v = want.clone().normalize().multiplyScalar(speed * Math.min(1, want.length()));
      if (gd) { const n = g.nearest(9); turn = angDiff(this.face, n ? Math.atan2(n.pos.x - this.pos.x, n.pos.z - this.pos.z) : inp.yaw); goal = P.guard; if (!inp.guard && this.t > .3) this.state = 'move'; }
      else { if (moving) turn = angDiff(this.face, Math.atan2(want.x, want.z)); goal = up ? P.air : moving ? inp.sprint ? P.sprint : P.run : g.fight && g.nearest(9) ? P.ready : this.rest(); }
      // the body turns on a spring and mostly goes where it faces, so a change of mind becomes a curve; a hard turn is paid for in speed
      const Yw = this.yaw; Yw.x = 0; const by = spring(Yw, turn, gd ? 16 : up ? 6 : lerp(11, 7.5, clamp(this.go.x / 9)), dt); this.face += by;
      if (this.fresh) { this.go.x = Math.max(0, this.vel.x * Math.sin(this.face) + this.vel.z * Math.cos(this.face)); this.go.v = 0; }
      spring(this.go, v.length() * (gd ? 1 : lerp(1, .35, clamp((Math.abs(turn) - .5) / 2))), up ? (moving ? 6 : 2.5) : moving ? (inp.sprint ? 5.2 : 7) : 7, dt); // all that iron is slow to get going and slow to stop
      if (this.go.x > 6 && this.clock > (this.skid || 0) && !up && (!moving || Math.abs(turn) > 1.6)) { this.skid = this.clock + .5; g.dust(this.root.position, 6); } // braking hard or doubling back throws up sand
      const w = moving ? Math.atan2(want.x, want.z) : this.course ?? this.face, c = gd ? w : this.face + clamp(angDiff(this.face, w), -.9, .9) * .45; this.course = moving ? w : this.face; if (gd && moving) this.course = w;
      const k = up ? 7 : 16; this.vel.x = damp(this.vel.x, Math.sin(c) * this.go.x, k, dt); this.vel.z = damp(this.vel.z, Math.cos(c) * this.go.x, k, dt);
    } else if (this.state === 'climb') {
      const s = this.hold, G = s.golem, K = s.titan; if (G || K) { const a = Math.atan2(this.wall.x, this.wall.z) + s.turn; this.wall.x = Math.sin(a); this.wall.z = Math.cos(a); this.face += s.turn; this.pos.x += s.dx; this.pos.z += s.dz; if (K) this.y += s.dy; s.dx = s.dy = s.dz = s.turn = 0; if (this.stab > 0 && this.stab < .22 && !this.driven) { this.driven = true; if (K) g.pierce(K, this); else g.stab(G, this); } } const a = Math.atan2(this.wall.x, this.wall.z), top = s.top ?? -99, alt = this.pos.y + this.y, into = -(want.x * this.wall.x + want.z * this.wall.z), across = want.x * Math.cos(a) - want.z * Math.sin(a);
      const beat = .55 + .9 * Math.sin(this.cph * Math.PI) ** 2, rise = this.stab > 0 ? 0 : this.reachT > 0 ? 8.5 : (Math.abs(into) > .25 ? into * (into > 0 ? inp.sprint ? 4.8 : G ? 4.4 : 3.5 : 4.4) : 0) * beat; // it goes up in pulls, a pair of paws at a time
      this.go.x = damp(this.go.x, rise, 16, dt); this.go.v = 0; this.side = damp(this.side || 0, Math.abs(across) > .3 ? across * 2.6 : 0, 12, dt); this.vy = 0; this.vel.set(0, 0, 0);
      const c = this.cph; this.cph += (Math.abs(this.go.x) + Math.abs(this.side)) * dt * 1.25; if (Math.floor(this.cph) !== Math.floor(c)) { g.sound('pad'); const p = this.pos.clone(); p.y = alt + .5; g.dust(p, 1); }
      this.y = Math.max(0, this.y + this.go.x * dt); const h = this.pos.y + this.y, R = wide(s, h + .5) + .42, b = a + this.side / R * dt; this.wall.x = Math.sin(b); this.wall.z = Math.cos(b); this.pos.x = damp(this.pos.x, s.x + this.wall.x * R, 20, dt); this.pos.z = damp(this.pos.z, s.z + this.wall.z * R, 20, dt); this.face += angDiff(this.face, b + Math.PI) * (1 - Math.exp(-16 * dt));
      goal = [...P.climb]; goal[1] -= Math.atan2(clamp(wide(s, h + .2) - wide(s, h + .95), 0, .8), .75); goal[2] = Math.sin(this.cph * Math.PI) * .1 + this.side * .06; goal[5] = Math.cos(this.cph * Math.PI) * .22;
      if (this.stab > 0) { const k = this.stab > .22 ? -1 : 1; goal[1] += k < 0 ? .5 : -.35; goal[5] += k < 0 ? -.5 : .25; }
      if (G) { if (s.gone) { this.state = 'move'; this.grip = .5; this.vy = 6; this.vel.set(this.wall.x * 4, 0, this.wall.z * 4); this.go.x = 0; } else { this.y = Math.min(this.y, Math.max(.05, top - 1.35 - this.pos.y)); if (this.y < .06 && rise < 0) { this.state = 'move'; this.grip = .3; } } }
      else if (h > top + .1) { this.state = 'move'; this.go.x = 0; } else if (s.cap) { this.y = Math.min(this.y, Math.max(.05, top - 1.5 - this.pos.y)); if (this.y < .06 && rise < 0) { this.state = 'move'; this.grip = .3; } } // what it held on to has gone
      else if (h > top - .72 && this.go.x > .2) { this.state = 'move'; this.grip = .5; this.vault = .5; this.vy = 7.2; this.go.x = 3.6; this.vel.set(-this.wall.x * 3.6, 0, -this.wall.z * 3.6); g.sound('jump'); } // over the lip
      else if (this.y === 0 && rise <= 0) { this.state = 'move'; this.grip = .2; this.go.x = 0; }
    } else if (this.state === 'swing') {
      const M = this.mv, [a, b] = M.lunge, more = this.t < M.cut.a ? dt * (this.quick - 1) : 0, prev = this.t - dt; this.t += more; if (this.t < M.live[0] && !M.air && !M.ghost) this.track(inp.yaw); this.face += angDiff(this.face, this.aim) * (1 - Math.exp(-15 * dt));
      const s = t => smooth(clamp((t - a) / (b - a))), step = (s(this.t) - s(prev)) * this.reach / Math.max(dt, 1e-4); this.vel.set(Math.sin(this.face) * step, 0, Math.cos(this.face) * step); if (M.light && moving) this.vel.addScaledVector(want, this.t < M.live[0] - .06 ? 1.6 : this.t < M.live[1] ? .8 : .5); // keep moving through the string
      if (M.drift && moving && this.t > M.lunge[0]) this.vel.addScaledVector(want, M.drift); { const e = Math.exp(-6 * dt); this.vel.x += this.mx; this.vel.z += this.mz; this.mx *= e; this.mz *= e; } if (M.sends === 'out' && !this.lap && this.t > lerp(M.cut.a, M.cut.b, .45)) { this.lap = true; this.cuts = new Set(); } // the second time round it cuts again
      if (!this.thrown && this.t >= M.live[0] - .05) { this.thrown = true; g.heave(M, this); } // the moment the weight goes
      if (M.hop) this.y = Math.sin(clamp((this.t - M.hopAt) / (M.land - M.hopAt)) * Math.PI) * M.hop;
      if (M.jump && !this.leapt && this.t >= M.jump[0]) { this.leapt = true; this.vy = M.jump[1]; this.y = Math.max(this.y, .03); }
      if (M.dive) { if (this.t > .12 && this.y > 0) this.vy = -24; if (this.y > 0) this.t = Math.min(this.t, M.dive); } else if (M.fall) this.vy = this.t < M.fall ? Math.max(this.vy * Math.exp(-14 * dt), .2) : up ? Math.min(this.vy, -17) : this.vy;
      else if (M.hang) { if (up && this.t < M.hang) this.vy = 25 * dt; } else if (up && !M.jump) this.vy = Math.max(this.vy, -1.5);
      for (let i = 1; i <= 3; i++) { // sample between frames, so a fast edge never skips past a body
        const t = prev + (this.t - prev) * i / 3; if (t < M.live[0] - .06 || t > M.live[1] + .1) continue; const tb = this.mv.dive && this.y > 0 ? Math.min(t, this.mv.dive) : t; this.rig(this.poseAt(t), 0, over, this.blade(tb)); this.sword.updateWorldMatrix(true, false); const base = V(0, .3, 0).applyMatrix4(this.sword.matrixWorld), tip = V(0, 2, 0).applyMatrix4(this.sword.matrixWorld); g.edge(base, tip, this.last, M, this, t >= M.live[0] - .05 && t <= M.live[1] + .05); this.last = tip;
        g.trail(base, tip, this.boost > 1 ? 2 : 1); if (!M.light && t >= M.live[0] && t <= M.live[1]) g.cut(base, tip, M, this); }
      if (M.light && this.t >= M.live[0] && prev <= M.live[1]) { g.arc(M, this); if (!this.landed) { this.landed = true; if (M.thud) g.dust(this.pos, 7); if (M.thud) { g.thud(this.pos); g.scar(this, 1.1, 1.5); } } }
      if (M.hop && !this.landed && this.t >= M.land) { this.landed = true; g.land(this, M); }
      const np = this.poseAt(this.t); if (dt > 1e-3) this.pv = np.map((v, i) => clamp((v - this.pose[i]) / dt, -20, 20)); this.pose = np; if (this.t > M.dur || (this.t > M.cancel + .06 && moving && !this.buffer)) this.state = 'move';
    } else if (this.state === 'roll') { const k = clamp(this.t / RULES.dodge), s = 10.5 * (1 - k * .6) * (this.back ? -.85 : 1); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); flip = smooth(k) * TAU * (this.back ? -1 : 1); goal = P.tuck; if (k >= 1) this.state = 'move'; }
    else if (this.state === 'slide') { const s = 12.5 * (1 - this.t * .75); this.vel.set(Math.sin(this.face) * s, 0, Math.cos(this.face) * s); goal = P.slide; if (rnd(1) < .5) g.dust(this.pos, 1); if (this.t > .65) this.state = 'move'; }
    else { this.vel.multiplyScalar(Math.exp(-6 * dt)); goal = P.broke; if (this.state !== 'dead' && this.t > (this.state === 'broke' ? RULES.broken : .32)) this.state = 'move'; if (this.state === 'dead' && this.t > 1.8) { this.reset(true); g.ui(); } }
    if (this.state !== 'climb' && !(this.state === 'swing' && this.mv.hop) && (this.y > 0 || this.vy > 0)) { this.vy -= 25 * dt; this.y = Math.max(0, this.y + this.vy * dt); }
    if (this.y > 0) this.peak = Math.max(this.peak ?? -99, this.pos.y + this.y); // the further he falls on something, the harder it lands
    if (this.y === 0 && was > 0) { this.fallen = (this.peak ?? this.pos.y) - this.pos.y; this.peak = -99; this.sqv = clamp(this.vy * .45, -7, -2); this.sink = clamp(-this.vy * .036, 0, .4); g.touchdown(this, -this.vy); this.air2 = true; this.thrust = false; g.dust(this.pos, 4); if (this.state === 'swing' && this.mv.fall) { g.dust(this.pos, 5); g.thud(this.pos); } if (this.state === 'swing' && this.mv.dive) g.land(this, this.mv); this.vy = 0; }
    if (this.state !== 'move' || this.load || moving || up || (g.fight && g.nearest(9))) this.still = 0; else this.still += dt;
    this.landT = (this.landT || 0) - dt; if (this.y === 0 && was > 0 && this.fallen > 3.2 && !moving && this.state === 'move') this.landT = .5; if (moving || this.state !== 'move') this.landT = 0; if (this.landT > 0) goal = P.landed;
    if (this.flick > 0) goal = P.parry; if (over && this.state !== 'roll') { flip = over; if (this.somer < .72 && this.state === 'move') goal = P.tuck; }
    if (this.state !== 'swing') { // a spring carries the body's speed out of a slash and into whatever comes next
      wrap(this.pose); const w = this.flick > 0 || this.state === 'guard' ? 32 : this.state === 'roll' ? 24 : over ? 15 : this.still > 1 ? 4 : 9, e = Math.exp(-w * dt);
      for (let i = 0; i < 11; i++) { const x = this.pose[i] - goal[i], j = (this.pv[i] + w * x) * dt; this.pv[i] = (this.pv[i] - w * j) * e; this.pose[i] = goal[i] + (x + j) * e; }
    }
    this.pos.addScaledVector(this.vel, dt); const hop = this.state === 'swing' && this.mv.hop, alt = this.pos.y + (hop ? 0 : this.y), at = this.pos.clone(), n = this.state === 'climb' ? null : collide(this.pos, .4, alt); if (n) { const x = this.pos.x - at.x, z = this.pos.z - at.z, d = Math.hypot(x, z), most = (Math.hypot(this.vel.x, this.vel.z) + 12) * dt; if (d > most) { this.pos.x = at.x + x * most / d; this.pos.z = at.z + z * most / d; } } /* eased out, never thrown */ if (!n) this.shove = 0; if (n) { this.wall = n; this.wallT = .16;
      // jump at something tall and keep pushing and he gets a grip; a run straight at it does the same
      const push = want.x * n.x + want.z * n.z, tall = n.s.climb && n.top - alt; if (this.state === 'move' && this.grip <= 0 && tall > .8 && ((this.y > .12 && this.vy < 6 && push < -.35) || (this.y < .05 && push < -.75 && tall > 1.2 && (this.shove = (this.shove || 0) + dt) > (inp.sprint ? .03 : .22)))) { this.shove = 0; this.state = 'climb'; this.t = 0; this.stab = 0; this.hold = n.s; this.go.x = clamp(this.vy, 1, 6); this.side = 0; this.vy = 0; this.air2 = true; this.thrust = false; if (this.y < .05) this.y = .06; this.sqv = -3; g.sound('pad'); g.dust(this.root.position, 3); } }
    if (this.state === 'move' && this.grip <= 0 && this.y > .25 && this.vy < 6.5 && moving) for (const q of g.golems) { const h = q.perch, dx = this.pos.x - q.pos.x, dz = this.pos.z - q.pos.z, d = Math.hypot(dx, dz) || .1; // jump at a golem and he gets a hold of it
      if (q.state === 'dead' || q.risen < 1 || d > q.r + .75 || alt > h.top - .6 || (want.x * dx + want.z * dz) / d > -.35) continue; this.state = 'climb'; this.t = 0; this.stab = 0; this.hold = h; h.dx = h.dz = h.turn = 0; this.wall = { x: dx / d, z: dz / d, top: h.top, s: h }; this.go.x = clamp(this.vy, 1, 6); this.side = 0; this.vy = 0; this.air2 = true; this.thrust = false; this.sqv = -3; g.sound('clink'); g.dust(this.root.position, 3); break; }
    // what is underfoot: walking off an edge is a fall, and just reaching one is enough to scramble up
    const f = footing(this.pos.x, this.pos.z, alt); this.mantle = damp(this.mantle, 0, 14, dt); this.deck = f > height(this.pos.x, this.pos.z) + .05;
    if (hop) this.pos.y = damp(this.pos.y, f, 12, dt); else if (this.y > 0) { if (alt < f) this.mantle += f - alt; this.pos.y = f; this.y = Math.max(alt - f, .001); if (alt < f && this.vault > 0) { this.vault = this.vy = this.y = 0; this.go.x = 1; this.vel.multiplyScalar(.3); this.air2 = true; this.sqv = -3; g.sound('pad'); } } else if (f < this.pos.y - .4) { this.y = this.pos.y - f; this.pos.y = f; this.vy = 0; } else this.pos.y = damp(this.pos.y, f, 22, dt);
    const near = this.state === 'move' && !inp.sprint && g.nearest(8); this.look = near ? clamp(angDiff(this.face, Math.atan2(near.pos.x - this.pos.x, near.pos.z - this.pos.z)), -1, 1) : 0;
    this.draw(Math.max(dt, 1e-4), flip, turn, inp.sprint && moving); if (this.footfall) g.tread(this, inp.sprint);
    if (this.thump) { g.sound('set'); g.dust(this.tip, 2); } if (this.touch && Math.hypot(this.vel.x, this.vel.z) > .8) g.groove(this.tip);
  }
  /** Where something carried is held: over his head, in both hands. */
  above(b) { return V(this.pos.x + Math.sin(this.face) * .08, this.pos.y + this.y + 2.12 - b.low - (this.crouch || 0) * .9, this.pos.z + Math.cos(this.face) * .08); }
  /** Left alone he shoulders the sword and looks about, and in the end goes down on one knee beside it. */
  rest() { return this.still < 1.1 ? P.idle : this.still < 20 ? P.stand : P.kneel; }
  /** How the sword ought to be held just now. */
  stance(up) { const st = this.state; return st === 'climb' && this.stab > 0 ? this.stab > .22 ? 'poise' : 'drive' : this.load || st === 'climb' ? 'back' : this.flick > 0 ? 'parry' : st === 'guard' ? 'guard' : st === 'roll' || this.somer ? 'tuck' : st === 'move' && (this.gallop || up) || st === 'slide' ? 'shoulder' : st === 'move' && this.still >= 1.1 ? this.still < 20 ? 'rest' : 'plant' : 'trail'; }
  draw(dt, flip, turn, sprint) {
    const st = this.state, c = this.clock, sp = Math.hypot(this.vel.x, this.vel.z), up = this.y > .05, gait = (st === 'move' || st === 'guard') && !up, p = [...this.pose], yaw = this.face + p[0];
    this.runW = damp(this.runW, gait ? clamp((sp - .2) / 1.4) : 0, gait ? 12 : 18, dt); const run = this.runW; if (sp > 6.4) this.gallop = true; if (sp < 5.3 || !gait) this.gallop = false; this.q = damp(this.q, this.gallop ? 1 : 0, 8, dt); const q = this.q;
    // the walk and the run. Each step comes down heel first with all his weight on it: he sinks, tips over the planted leg, and has to haul himself up again
    const k0 = clamp(sp / 4.7), A = lerp(lerp(.2, .43, k0), .47, q), duty = lerp(lerp(.66, .4, k0), .27, q), step0 = Math.floor(this.phase * 2); this.phase += dt * sp * duty / (2 * A); this.footfall = run > .4 && gait && Math.floor(this.phase * 2) !== step0; const ph = this.phase, w = ph * TAU, br = Math.sin(c * 1.7) * (1 - run);
    const bob = run * lerp(.034, .08, q) * -Math.cos(w * 2 - .9) + br * .006;
    this.surge = damp(this.surge, up ? 0 : clamp((this.lv - sp) / dt * .008, -.16, .22), 6, dt); this.lv = sp; const tv = st === 'move' ? clamp(this.yaw.v / 6, -1, 1) : 0; this.bank = spring(this.lean, tv * clamp(sp / 7) * .32, 8, dt); spring(this.nod, st === 'move' ? clamp(turn, -1.1, 1.1) : 0, 14, dt);
    const ax = Math.sin(this.face) * .35, az = Math.cos(this.face) * .35; this.slope = damp(this.slope, up || this.deck ? 0 : clamp((height(this.pos.x + ax, this.pos.z + az) - height(this.pos.x - ax, this.pos.z - az)) / .7, -.6, .6), 10, dt); this.lk = damp(this.lk, st === 'move' ? this.look || (run < .2 && this.still < 20 ? Math.sin(c * .45) * Math.sin(c * .17) * .8 : 0) : 0, 5, dt);
    const ease = this.ease = damp(this.ease ?? 1, st === 'swing' ? 0 : 1, 11, dt), q0 = [...p]; { p[1] += this.surge - this.slope * .3 + (up && st !== 'swing' ? clamp(this.vy * .022, -.24, .1) - clamp(sp / 9) * .16 : 0) + br * .012 - run * .035 * Math.cos(w * 2 - .4); p[2] += Math.cos(w) * lerp(.075, .05, q) * run - this.bank; p[4] += run * lerp(.05, .07, q); p[0] += Math.sin(w) * .15 * run; p[5] += -Math.sin(w) * lerp(.32, .46, q) * run + tv * .35; p[6] += Math.sin(w) * .17 * run + this.lk * .8 + this.nod.x * .6; p[7] -= this.surge * .5; }
    this.sink = damp(this.sink, 0, 4.5, dt); this.sqv += (-this.sq * 200 - this.sqv * 18) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.28, .28); p[4] += this.sink + Math.max(0, -this.sq) * .4; p[1] -= this.sink * .7; p.forEach((v, i) => p[i] = lerp(q0[i], v, ease)); // all of this fades out for a swing and back in after it, never at a stroke
    if (this.lift > 0) { const k = Math.sin(clamp(this.lift / .3) * Math.PI); p[4] += k * .3; p[1] -= k * .6; } if (this.strain > 0) { p[4] += .28; p[1] -= .55 + Math.sin(c * 50) * .03; } if (this.fling > 0) p[1] -= Math.sin(clamp(this.fling / .34) * Math.PI) * .5; if (this.load && gait) p[4] += this.load * .08;
    if (st === 'dead') { const k = smooth(clamp(this.t * 2.2)); p[1] = 1.5 * k; p[4] = .88 * k; p[7] = -.2; } this.crouch = p[4];
    const mode = this.stance(up), swinging = st === 'swing' && this.t < this.mv.cancel + .1, [o, d, e] = HOLD[mode], rate = mode === 'guard' || mode === 'parry' || mode === 'drive' || mode === 'poise' ? 24 : mode === 'tuck' ? 22 : 8, S = this.arms[1].S0; if (mode !== this.mode) { this.dip = 0; this.via = false; } this.mode = mode;
    let B = null; if (swinging) { B = this.blade(this.t); this.hw = B.w; this.th = B.th; this.ta = B.ta; this.free = false; }
    else { // from wherever the last cut left it the sword goes back to how it is carried, round the front of him if need be
      if (!this.free) { this.free = true; this.via = false; this.hw = 0; if (this.drawn) { this.so.copy(this.sword.position).sub(S); this.sd.copy(Y).applyQuaternion(this.sword.quaternion); this.se.set(1, 0, 0).applyQuaternion(this.sword.quaternion); } }
      const to = V(...d).normalize(), ed = V(...e).normalize(), dot = this.sd.dot(to), r = 1 - Math.exp(-rate * dt); if (this.se.dot(ed) < 0) ed.negate(); this.home = dot; const over = V(-.45, .7, .5).normalize(); if (dot > .2 || this.sd.dot(over) > .75) this.via = true; if (!this.via) to.copy(over); this.so.lerp(V(...o), r); this.sd.lerp(to, r); if (this.sd.lengthSq() < .05) this.sd.set(0, 1, .3); this.sd.normalize(); this.se.lerp(ed, r).normalize(); }
    this.ox = damp(this.ox || 0, B ? -B.d.x * .11 * B.w : 0, 13, dt); this.drawn = true; const hold = this.hold2 = damp(this.hold2 || 0, st === 'swing' ? 1 : 0, 10, dt); this.two = damp(this.two || 0, swinging || mode === 'guard' || mode === 'parry' || (st === 'swing' && this.home < .5) ? 1 : 0, swinging ? 24 : 9, dt);
    { const k = this.sq * .3; this.root.scale.set(1 - k * .5, 1 + k, 1 - k * .5); } this.rig(p, bob, flip, B); this.hang(dt); this.root.visible = !(this.hurtT > 0 && this.inv > 0 && st !== 'roll' && Math.floor(this.inv * 16) % 2);
    const bm = this.body.matrix, cm = this.cm, kneel = this.kneel = damp(this.kneel || 0, (mode === 'plant' && this.still >= 20) || this.landT > 0 ? 1 : 0, this.landT > 0 ? 22 : 5, dt); this.tab.rotation.x = -clamp(sp * .05 + run * Math.abs(Math.sin(w)) * .3, 0, .9) + p[1] * .5;
    { const flat = this.flat2 = damp(this.flat2 || 0, st === 'guard' || st === 'hurt' || st === 'broke' || st === 'swing' || this.gallop ? 1 : 0, 10, dt); this.ears.forEach((e, i) => { const k = i ? 1 : -1, tw = Math.max(0, Math.sin(c * .9 + i * 2.1) - .96) * 9; e.rotation.set(-flat * .55, 0, -k * (.28 + flat * .35 + tw * .25)); }); } // ears go back for a fight
    this.brush(dt, bm, sp, c, flip, yaw);
    // feet: planted in the world until he has moved off them; a stride blends over that; in the air they hang from the body
    const cy = Math.cos(yaw), sy = Math.sin(yaw), fy = Math.cos(this.face), fs = Math.sin(this.face), W = (x, z, o) => o.set(this.pos.x + x * cy + z * sy, 0, this.pos.z - x * sy + z * cy), lx = sp > .2 ? (this.vel.x * cy - this.vel.z * sy) / sp : 0, lz = sp > .2 ? (this.vel.x * sy + this.vel.z * cy) / sp : 1;
    this.air = damp(this.air, st === 'roll' || st === 'dead' || st === 'slide' || up ? 1 : 0, 18, dt); const air = this.air, vf = clamp(this.vy / 8, -1, 1), curl = Math.max(0, p[10]);
    const kneeYaw = st === 'swing' && this.mv.cut.spin ? p[0] : p[0] * .5;
    this.legs.forEach((l, i) => {
      l.H.set(l.s * .225, -.05, 0).applyMatrix4(bm); const lead = l.s === this.lead, xx = l.s * lerp(lerp(.27, .22, run), .36, hold), zz = lerp(l.s * .05, lead ? .5 : -.44, hold), turnd = st === 'swing' && this.mv.cut.spin ? yaw : this.face, hc = Math.cos(turnd), hs = Math.sin(turnd), home = V(this.pos.x + xx * hc + zz * hs, 0, this.pos.z - xx * hs + zz * hc); let hoist = 0; home.x += this.vel.x * .07; home.z += this.vel.z * .07;
      const [la, lb] = st === 'swing' ? this.mv.lunge : [0, 0], sk = st !== 'swing' ? 1 : lead ? clamp((this.t - la + .1) / (lb - la + .04)) : clamp((this.t - la - .05) / (lb - la + .08)), whirl = st === 'swing' && this.mv.cut.spin && this.t > this.mv.cut.a && this.t < this.mv.cut.b + .05;
      if (whirl) { l.p.lerp(home, 1 - Math.exp(-24 * dt)); l.t = 1; l.set = true; hoist = lead ? .05 : .03; } // he turns on the balls of his feet
      else if (st === 'swing' && !l.set) { if (sk <= 0) l.p.copy(l.a); else { l.p.lerpVectors(l.a, home, smooth(sk)); hoist = Math.sin(sk * Math.PI) * (lead ? .17 : .05); if (sk >= 1) l.set = true; } l.t = 1; } // one long step into the cut, and the back foot dragged up after it
      else if (l.p.distanceTo(home) > 1.3) { l.p.copy(home); l.t = 1; } const other = this.legs[1 - i];
      if (l.t < 1) { l.t = Math.min(1, l.t + dt / .17); l.p.lerpVectors(l.a, home, smooth(l.t)); } else if (run < .5 && other.t >= 1 && (st !== 'swing' || l.set) && l.p.distanceTo(home) > (st === 'swing' ? .4 : .17)) { l.t = 0; l.a.copy(l.p); }
      const u = (ph + (l.s > 0 ? 0 : .5)) % 1, on = u < duty, k = on ? u / duty : (u - duty) / (1 - duty), back = 2 * A * (1 - duty) / duty, z = on ? lerp(A, -A, k) : lerp(-A, A, smooth(k)) - back * k * (1 - k) * (1 - 2 * k) * .6, high = on ? 0 : Math.sin(k * Math.PI) * lerp(.13, .2, q) + Math.sin(clamp(k * 1.7) * Math.PI) * lerp(.05, .24, q), sx = l.s * .21 + lx * z, sz = lz * z;
      if (run > .5) { W(sx, sz, l.p); l.t = 1; }
      const gy = clamp(footing(l.p.x, l.p.z, this.pos.y) - this.pos.y, -.3, .3) * (up ? 0 : 1), px = l.p.x - this.pos.x, pz = l.p.z - this.pos.z, foot = V(px * fy - pz * fs, gy + .1 + Math.sin(l.t * Math.PI) * .1 + hoist, px * fs + pz * fy), sw = V(sx * Math.cos(p[0]) + sz * Math.sin(p[0]), gy + .1 + high, -sx * Math.sin(p[0]) + sz * Math.cos(p[0])); foot.lerp(sw, run); if (kneel > .01) foot.lerp(l.s > 0 ? V(.15, gy + .09, .34) : V(-.14, gy + .1, -.42), kneel);
      const fly = st === 'dead' ? V(l.s * .2, -.8, .06) : st === 'slide' ? V(l.s * .18, l.s > 0 ? -.72 : -.5, l.s > 0 ? .42 : .3) : V(l.s * .18, (l.s > 0 ? -.55 - Math.max(-vf, 0) * .3 : -.84) + (1 - Math.abs(vf)) * .16, l.s > 0 ? .42 - Math.max(-vf, 0) * .2 : -.44 - vf * .1).lerp(V(l.s * .18, -.34, .28), curl); foot.lerp(fly.applyMatrix4(bm), air);
      if (st === 'climb') { const u = (this.cph / 2 + (l.s > 0 ? .5 : 0)) % 1, r = u < .6 ? lerp(.16, -.16, u / .6) : lerp(-.16, .16, smooth((u - .6) / .4)); foot.set(l.s * .24, .22 + r * (this.go.x < -.2 ? -1 : 1), .3 - (u < .6 ? 0 : Math.sin((u - .6) / .4 * Math.PI) * .14)); }
      l.v = l.v ? l.v.lerp(foot, 1 - Math.exp(-(run > .5 && air < .1 ? 240 : 26) * dt)) : foot.clone(); const t = l.v.clone(); elbow(l.H, t, THIGH, SHIN, V(Math.sin(kneeYaw + l.s * .25), 0, Math.cos(kneeYaw + l.s * .25)).applyAxisAngle(V(1, 0, 0), air > .5 ? flip : 0), l.K); stretch(l.up, l.H, l.K); stretch(l.lo, l.K, t); l.kn.position.copy(l.K); l.kn.quaternion.copy(l.lo.quaternion); l.foot.position.copy(t);
      const toe = run * (on ? k < .2 ? -(1 - k * 5) * .35 : k > .7 ? (k - .7) * 2.2 : 0 : (1 - k) * .8 - k * .35) * (1 - air); l.foot.rotation.set(air > .5 ? -p[1] * .5 + flip + (st === 'slide' ? -.7 : .35) : toe + (kneel > .5 && l.s < 0 ? 1.1 : 0), (st === 'swing' && !this.mv.cut.spin ? 0 : p[0]) * (1 - run * .3) + l.s * (.14 + hold * (l.s === this.lead ? 0 : .5)), 0, 'YXZ');
    });
    // hands: on the grip, on the wall, on what he is carrying, or swinging with the stride
    const swq = this.sword.quaternion, on = y => V(0, y, 0).applyQuaternion(swq).add(this.sword.position), free = mode === 'back' && !swinging, two = smooth(this.two), lax = this.lax = damp(this.lax || 0, mode === 'rest' || mode === 'plant' ? 1 : 0, 7, dt), cq = new T.Quaternion().setFromRotationMatrix(cm);
    this.arms.forEach(a => {
      const right = a.s < 0, grip = right ? on(.12) : mode === 'guard' ? on(.5) : on(-.2), sw = Math.sin(w) * a.s * run; let t;
      if (this.load) t = V(a.s * .3, 2.14 - p[4] * .9, .1 + p[9]); else if (this.fling > 0) t = V(a.s * .22, lerp(1.35, 1.9, clamp(this.fling / .34)), .62); else if (this.strain > 0) t = V(a.s * .25, .45, .62);
      else if (st === 'climb') { const u = (this.cph / 2 + (right ? .5 : 0)) % 1, r = u < .6 ? lerp(.2, -.2, u / .6) : lerp(-.2, .2, smooth((u - .6) / .4)); t = V(a.s * .25, 1.62 + r * (this.go.x < -.2 ? -1 : 1) + (this.reachT > 0 ? .25 : 0), .36 - (u < .6 ? 0 : Math.sin((u - .6) / .4 * Math.PI) * .12)); }
      else t = V(a.s * .78, -.12 + Math.abs(sw) * lerp(.06, .16, q) + q * .12 * run, .1 - sw * lerp(.3, .44, q) + run * .06).lerp(V(a.s * .86, .3 - clamp(this.vy * .05, -.45, .3), .05), up ? .85 : 0).lerp(V(a.s * .2, -.02, .34), curl).applyMatrix4(cm);
      if (right && !free && !this.load && this.fling <= 0 && this.strain <= 0) t = grip; else if (!right && !this.load && this.fling <= 0 && this.strain <= 0) { if (lax > .01) t.lerp(V(.6, .02, .2).applyMatrix4(cm), lax * (1 - kneel)).lerp(V(.24, .66, .42), lax * kneel); if (two > .01) t.lerp(grip, two); } // at ease: a fist on the hip, or a forearm on the knee
      a.v = a.v ? a.v.lerp(t, 1 - Math.exp(-(right ? free ? 20 : (a.on = damp(a.on || 0, 1, 14, dt)) * 400 : lerp(20, 400, two * two)) * dt)) : t.clone(); if (right && free) a.on = .04; const at = a.v.clone(); const pole = V(a.s * .8, right ? -.75 : lerp(-.75, .1, lax * (1 - kneel)), -.35).applyQuaternion(cq); if (a.bend) pole.addScaledVector(a.bend.applyQuaternion(cq), 1.1); elbow(a.S, at, ARM, ARM, pole, a.E); { const n = a.E.clone().sub(a.S.clone().add(at).multiplyScalar(.5)); if (n.lengthSq() > 1e-3) a.bend = n.normalize().applyQuaternion(cq.clone().invert()); } /* it remembers which way it was bent, so it never flips over */ stretch(a.up, a.S, a.E); stretch(a.lo, a.E, at); a.el.position.copy(a.E); a.bi.position.copy(a.S).lerp(a.E, .52); a.bi.quaternion.copy(a.up.quaternion); { const flex = 1 - clamp(a.S.distanceTo(at) / (ARM * 2)); a.bi.scale.set(1 + flex * .35, 1.25 - flex * .2, 1 + flex * .35); } /* the arm bulges as it bends */ a.hand.position.copy(at); a.hand.quaternion.copy(a.lo.quaternion);
    });
    { const iq = cq.clone().invert(); this.pads.forEach((q, i) => { const a = this.arms[i], d = a.E.clone().sub(a.S).normalize().applyQuaternion(iq); q.up = damp(q.up, clamp(d.y + .75, 0, 1.5), 20, dt); q.fore = damp(q.fore, clamp(d.z, -.8, .9), 20, dt); q.o.rotation.set(-q.fore * .45, 0, q.z + a.s * q.up * .5); q.o.position.y = (i ? .48 : .49) + q.up * .07; }); } // the plates ride up on the arms
    const nap = st === 'dead' ? .1 : kneel > .7 ? .3 : (c * .23 + Math.sin(c * .7) * .3) % 1 < .03 ? .1 : st === 'hurt' || st === 'broke' ? .3 : st === 'swing' && this.t < this.mv.live[1] ? .6 : 1; this.lid = damp(this.lid ?? 1, nap, 34, dt);
    this.drape(dt, cm, sp, c); const wake = this.counter > 0 ? 0xfff3b0 : this.flick > 0 ? C.glaze : 0xe6f59a; this.glint.color.set(st === 'dead' ? 0x2a2a22 : kneel > .7 ? 0x6d7440 : wake); this.eyes.forEach(e => { const k = this.counter > 0 ? 1.5 : 1; e.scale.set(k, k * this.lid, k); });
    this.edge.color.set(this.counter > 0 ? 0xfff3b0 : this.flick > 0 ? C.glaze : 0xded9ea); this.root.updateMatrixWorld(true);
  }
  /** The tail hangs down inside the cloak, comes out below it and curls up. It streams when he runs and swings out when he turns. */
  brush(dt, bm, sp, c, flip, yaw) {
    const run = clamp(sp / 8), wag = spring(this.wag, clamp(-this.yaw.v * .12 - (this.state === 'swing' ? Math.cos(this.th) * .5 : 0), -.8, .8), 7, dt), slow = this.state === 'move' && sp < .3 ? 1 : .4; let a = V(0, -.1, -.34).applyMatrix4(bm); const back = V(0, 0, -1).applyAxisAngle(Y, yaw - this.face), side = V(back.z, 0, -back.x);
    this.tail.forEach((t, i) => { const u = i / 7, bend = lerp(-1.25, 1.35, smooth(clamp(u * 1.15))) * (1 - run * .75) + run * .08 + (this.y > .05 ? clamp(-this.vy * .06, -.4, .5) : 0), dir = V().addScaledVector(back, Math.cos(bend)).addScaledVector(Y, Math.sin(bend)).addScaledVector(side, wag * u * 1.2 + Math.sin(c * (1.5 + sp * .5) - i * .55) * .32 * u * slow).normalize(); if (flip) dir.applyAxisAngle(V(1, 0, 0), flip);
      const to = a.clone().addScaledVector(dir, .2); if (this.y < .05) to.y = Math.max(to.y, .1); t.v = t.v ? t.v.lerp(to, 1 - Math.exp(-(34 - i * 2.4) * dt)) : to.clone(); const d = t.v.clone().sub(a), l = d.length() || 1; t.v.copy(a).addScaledVector(d, .2 / l); stretch(t.m, a, t.v); t.k.position.copy(t.v); a = t.v.clone(); });
  }
  /** The cloak. Each row hangs from the one above and is late to follow it, so it streams, swings round on a turn and settles. */
  drape(dt, cm, sp, c) {
    const P = this.cg.attributes.position, n = this.rows, m = this.cols, inv = 1 / n, fy = Math.cos(this.face), fs = Math.sin(this.face), vx = this.vel.x * fy - this.vel.z * fs, vz = this.vel.x * fs + this.vel.z * fy, vy = this.y > .05 ? this.vy : 0, Lh = V(.46, .55, -.36).applyMatrix4(cm), Rh = V(-.46, .55, -.36).applyMatrix4(cm), back = V(0, 0, -1).transformDirection(cm), spin = this.yaw.v + (this.state === 'swing' ? Math.cos(this.th) * 2 : 0);
    let a = V(); for (let j = 0; j < n; j++) { const k = j * inv, s = this.sway[j]; if (j) { const to = V(-vx * .1 - spin * .07 * k, -1 - vy * .06, -vz * .13 - .12 + Math.sin(c * (3 + sp * .9) - j * .7) * (.045 + sp * .009)).normalize(); s.lerp(to, 1 - Math.exp(-(15 - k * 9) * dt)); a.addScaledVector(s.lengthSq() ? s : to, .135); }
      for (let i = 0; i < m; i++) { const u = i / (m - 1), x = lerp(Lh.x, Rh.x, u), y = lerp(Lh.y, Rh.y, u), z = lerp(Lh.z, Rh.z, u), cut = j === n - 1 ? this.tear[i] : 1, w = 1 + k * .85, f = j - (1 - cut) * 1.6, g = f / Math.max(1, j), mid = (u - .5) * (w - 1) * .5; let X = x - mid * 1.1 + a.x * g, Y0 = y + a.y * g, Z = z + a.z * g - Math.abs(Math.sin(u * Math.PI * 3)) * .035 * k - (1 - (u * 2 - 1) ** 2) * .05 - Math.min(.1, j * .05); if (this.y < .3) Y0 = Math.max(.03, Y0); P.setXYZ(j * m + i, X, Y0, Z); } }
    P.needsUpdate = true; this.cg.computeVertexNormals();
  }
  /** Something has just gone past him. If he left it to the last moment that is worth as much as a parry. */
  slip() { if (this.state !== 'roll' || this.t > RULES.slip || this.slipped) return; this.slipped = true; this.counter = RULES.riposte + .35; this.air2 = true; this.close = true; }
  /** What happens when a blow arrives: 'miss', 'parry', 'block', 'broke' or 'hit'. */
  take(from, dmg, post, unblockable) {
    this.slip(); if (this.inv > 0 || (this.ghost && this.state !== 'roll') || this.state === 'dead') return 'miss';
    this.calm = 0; const d = this.pos.clone().sub(from).setY(0).normalize(), front = Math.abs(angDiff(this.face, Math.atan2(-d.x, -d.z))) < 1.7;
    if (this.state === 'guard' && front && !unblockable) {
      if (this.t <= this.window) { this.flick = .22; this.counter = RULES.riposte; this.post = Math.min(this.postMax - .1, this.post + .5); this.lastParry = 9; this.haste = 0; this.inv = .25; return 'parry'; } // a parry costs a little posture but can never break it
      this.post += post; this.vel.copy(d).multiplyScalar(6); if (this.post < this.postMax) return 'block'; this.post = 0; this.state = 'broke'; this.t = 0; return 'broke';
    }
    this.hp -= dmg; this.inv = this.hurtT = .9; this.buffer = null; this.t = 0; this.state = this.hp <= 0 ? 'dead' : 'hurt'; this.vel.copy(d).multiplyScalar(9); this.face = Math.atan2(-d.x, -d.z); return 'hit';
  }
}
