import * as T from 'three';
import { V, clamp, lerp, damp, smooth, angDiff, rnd, mat } from './util.js';
import { footing, waters, POND } from './land.js';

/* RIDING. R while pushing ahead, with anything that was made for getting about, and he gets on it, and stays on it until something stops him: a blow, or himself.
   Getting off is never hard: R again, or dodge, or grab, or hold the guard until he has come to a stop on the ground.
   Every one has laws of its own. While he is on:   push to steer    jump: leap, climb, or flap    guard: brake, or come down    slash: a trick, all round him
                                                   kick: a burst of speed, during which nothing touches him    R, dodge, grab: off, and he keeps the speed he had
   A ride: top speed, turn (radians a second), acc; pose(r) his body [turn, back, tip, rise, sink, twist, look, nod, tilt, fore, curl]; hold how the weapon lies (at: from the ground
   between his feet); feet(s, r) for the left (s = 1) and the right; gear for the weapon's moving parts; dmg, w, cut: what he does to whatever is in the way. */
const TAU = Math.PI * 2, DEG = 180 / Math.PI, sea = (x, z) => { let y = -99; if (Math.hypot(x - POND.x, z - POND.z) < POND.r - .6) y = POND.water; for (const w of waters) if (w.top > y && Math.hypot(x - w.x, z - w.z) < w.r) y = w.top; return y; };
const blow = (h, S, k = 1) => ({ heavy: 1, crush: 1, dmg: S.dmg * h.kit.dmg * k, post: S.dmg * 1.3 * k, push: S.push ?? 9, stop: .015, side: 0, sends: S.sends || 'on', dreg: h.kit.dreg, live: [0, 1] });
const ask = (h, r) => ({ face: r.a, y: 1, cuts: new Set(), hits: new Set(), pos: h.pos, boost: 1, state: 'ride' });
const at = (h, r, f, s, y) => V(h.pos.x + Math.sin(r.a) * f + Math.cos(r.a) * s, r.alt + y, h.pos.z + Math.cos(r.a) * f - Math.sin(r.a) * s);
const stamp = (h, g, slam, dmg = 4) => { h.peak = -99; h.fallen = 0; const was = h.hits; h.hits = new Set(); g.land(h, { slam, dmg: dmg * h.kit.dmg, post: dmg, push: 8, stop: .03, side: 0, heavy: 1, crush: 1, dreg: h.kit.dreg }); h.hits = was; };

export const RIDES = {
  // The sea came with him. He floats, goes faster downhill, and leaves the ground at the top of every rise
  surf: { top: 15, turn: 2.7, acc: 1.6, leap: 9, slope: 1.3, crest: 1, floats: 1, dmg: 2.4, w: .9, whole: .75, pivot: 0, sends: 'out', feet: s => V(s * .1, .17, s > 0 ? .44 : -.36),
    gear: { ride: r => r.k, bank: 0, pitch: r => r.air ? clamp(r.vs * 3, -18, 26) : 0, yaw: 0 }, hold: { o: [-.18, -.3, .3], d: [-.2, -.35, .9], e: [1, 0, 0], off: [.8, .35, -.1] },
    pose: r => [1.15, -.12 + (r.air ? .1 : 0), -r.bank * .5, 0, .3 - (r.air ? .1 : 0) + Math.abs(r.bank) * .3, -.25, -.95, 0, 0, .04, 0],
    tick(r, h, dt, inp, g) { if (!r.air && Math.random() < dt * (10 + Math.abs(r.w) * 26)) g.dust(at(h, r, -.8, 0, 0), 1); } },
  // The longer he goes straight the faster it goes, and there is not much that stops it. It does not like corners. A trick tips out the stones
  wheelbarrow: { top: 13, turn: 2, acc: 1.1, leap: 7.5, slope: 1.1, crest: 1, dmg: 4.2, w: 1, whole: .6, pivot: 0, feet: s => V(s * .27, .98, .72), push: 13,
    gear: { ride: r => r.k, by: .56, bz: .16, pitch: r => r.air ? clamp(r.vs * 2, -14, 16) : 0, yaw: 0, bank: 0, load: 0, spin: r => 8 + r.v * 1.6 }, hold: { o: [.12, -.42, .4], d: [0, -.55, .8], e: [1, 0, 0], off: [.7, .75, 0] },
    pose: r => [0, .34, -r.bank * .7, .02, .1 + Math.max(0, Math.sin(r.t * 17)) * .03, 0, 0, .18, 0, -.12, .2],
    tick(r, h, dt, inp, g) { r.run = clamp((r.run || 0) + dt * (Math.abs(r.w) > .9 ? -.8 : .22), 0, 1); r.more = r.run * 11; r.turnK = 1 - r.run * .45; if (!r.air && Math.random() < dt * (8 + r.run * 30)) g.dust(at(h, r, .7, 0, 0), 1); if (r.run > .6 && Math.random() < dt * 26) g.spark(at(h, r, .8, 0, .1)); },
    trick(r, h, g) { r.load = 1; for (const az of [-60, -30, 0, 30, 60]) g.loose({ kind: 'stone', from: 'low', az, el: 14, speed: 20 + r.v * .6, grav: 16, bounce: 1, size: 1.3, push: 7, dmg: .5 }, { ...blow(h, this, 1), shotDmg: 5 * h.kit.dmg }, h); g.sound('boom'); g.sound('rattle'); r.hop(6); } },
  // It is lit. It goes where he points it, up when he pulls, and it never stops of its own accord. A trick drops the coals
  rocketmaul: { fly: 1, top: 19, cruise: 15, turn: 1.9, acc: 1.8, climb: 9, sink: .9, fall: 9, hover: 1.4, roof: 34, dmg: 4, w: 1, cut: .5, whole: 1, push: 12, feet: s => V(s * .2, .62, -.62 - .1 * s),
    gear: { gim: -90, burn: r => .9 + r.k * .5 + (r.rush > 0 ? .8 : 0), ahead: 0 }, hold: { at: [-.1, .78, .62], d: [0, -.06, -1], e: [1, 0, 0], two: 1 }, tilt: 1,
    pose: r => [0, -1.02, 0, -.05, 0, 0, 0, .75, 0, -.12, 0],
    tick(r, h, dt, inp, g) { if (Math.random() < dt * 26) g.puff(at(h, r, -2.4, 0, .5), 1); if ((r.roar = (r.roar || 0) - dt) < 0) { r.roar = .5; g.sound('gust'); } },
    trick(r, h, g) { for (const az of [-26, -9, 9, 26]) g.loose({ kind: 'coal', from: 'low', az, el: -20, speed: 22, grav: 18, blast: 1.9, size: 1.5, push: 6, dmg: .55 }, { ...blow(h, this), shotDmg: 5 * h.kit.dmg }, h); g.sound('boom'); r.hop(3); } },
  // It cannot stand still. Hold the jump and every bounce goes higher; whatever it comes down on is sorry. A trick stamps
  pogo: { top: 9.5, cruise: 0, turn: 5, acc: 3, grav: 26, dmg: 0, whole: .35, feet: s => V(s * .22, .92, .02), noram: 1,
    gear: { sq: r => r.sq || 0, ride: 0 }, hold: { at: [0, 2.08, .24], d: [0, -1, 0], e: [1, 0, 0], two: 1 },
    pose: r => [0, r.air ? -.06 : -.2, -r.bank * .3, .66, r.air ? 0 : .22, 0, 0, r.vs < -4 ? -.3 : 0, 0, -.02, 0],
    start(r) { r.air = true; r.vs = 9; r.big = 0; },
    land(r, h, g) { r.sq = 1; r.big = r.want ? Math.min(6, r.big + 1) : Math.max(0, r.big - 1); const deep = r.stomp ? 4 : 1.9 + r.big * .35; stamp(h, g, deep, (r.stomp ? 7 : 2.6) + r.big * .7); r.air = true; r.vs = r.stomp ? 15 : 9 + r.big * 1.9; r.stomp = false; h.sqv = 6; g.sound('spring'); },
    jump(r) { r.want = true; }, trick(r, h, g) { if (r.stomp) return; r.stomp = true; r.vs = Math.max(r.vs, 5); r.wait = .16; g.sound('coil'); },
    tick(r, h, dt, inp) { r.want = inp.hop; r.sq = damp(r.sq || 0, r.vs > 6 ? -.8 : 0, 12, dt); if (r.stomp && (r.wait -= dt) < 0) r.vs = Math.min(r.vs, -30); } },
  // From bough to bough, whether there is a bough or not. Let go at the top of the swing with the jump, and he flies
  grapple: { own: 'swing', top: 22, turn: 2.2, dmg: 3.4, w: .8, cut: .4, whole: .8, hold: { o: [.1, .56, .1], d: [.05, 1, .1], e: [1, 0, 0], off: [.75, .1, -.2] },
    pose: r => [0, r.rope ? clamp(-r.vs * .05, -.5, .6) : -.3, -r.bank * .4, 0, 0, .3, 0, .15, 0, 0, r.rope ? 0 : .35] },
  // It holds him wherever he likes, as high as he likes, for as long as he likes. A trick brings the blades down round him
  propeller: { fly: 1, still: 1, top: 11, cruise: 0, turn: 4.5, acc: 2.2, climb: 8, sink: 0, fall: 8, hover: .5, roof: 46, dmg: 2.2, w: .5, whole: .7, wide: 3, lean: 1, gust: 1,
    gear: { open: 1, spin: r => 30 + r.climb * 10 + (r.rush > 0 ? 30 : 0) }, hold: { at: [-.08, 1.9, .16], d: [0, 1, 0], e: [1, 0, 0], two: 1 },
    pose: r => [0, -.08, 0, 0, 0, 0, 0, .1, 0, 0, .08],
    tick(r, h, dt, inp, g) { if (h.y < 3.5 && Math.random() < dt * 16) { const a = rnd(TAU); g.dust(V(h.pos.x + Math.sin(a) * 1.5, h.pos.y, h.pos.z + Math.cos(a) * 1.5), 1); } } },
  // Nobody can reach him up there, and walls are things to step over. A trick puts a foot down
  stilts: { top: 12.5, turn: 3.2, acc: 2.4, leap: 8, dmg: 2, w: .55, cut: .2, whole: .5, high: h => 1.72 * h.kit.size, pivot: -1.4,
    gear: { leg: 1, leg2: 1 }, hold: { at: [-.44, 1.06, .1], d: [0, -1, 0], e: [0, 0, 1], off: [.44, -.42, .12] }, mate: [0, -1, 0],
    feet: (s, r) => { const a = Math.sin(r.ph) * -s * .36 * r.go; return V(s * .36, .1 + Math.max(0, Math.cos(r.ph) * s) * .2 * r.go, .1 + a * .95); },
    pose: r => [0, -.06 - r.go * .1, Math.cos(r.ph) * .07 * r.go - r.bank * .4, .03, .02, Math.sin(r.ph) * .2, 0, -.1, 0, 0, 0],
    tick(r, h, dt, inp, g) { r.go = damp(r.go || 0, r.air ? .2 : clamp(r.v / 7), 6, dt); const was = Math.floor((r.ph || 0) / Math.PI); r.ph = (r.ph || 0) + r.v * dt * .95; const a = Math.sin(r.ph) * .36 * r.go; r.hold.d = [0, -1, a]; r.mate = [0, -1, -a]; if (!r.air && r.v > 2 && Math.floor(r.ph / Math.PI) !== was) { g.sound('step'); g.quake(.05); g.dust(V(h.pos.x, h.pos.y, h.pos.z), 3); } },
    trick(r, h, g) { r.hop(5); r.stampT = 1; }, land(r, h, g) { if (r.stampT) { r.stampT = 0; stamp(h, g, 3.6, 6); } } },
  // Close to the ground it is quickest: it skims. It takes him up if he asks. A trick rolls it right over, bristles and all
  broom: { fly: 1, top: 17, cruise: 7, turn: 2.8, acc: 2, climb: 8, sink: 2.4, fall: 11, hover: 1.15, roof: 32, dmg: 2, w: .9, cut: .6, whole: 1.1, gust: 1, tilt: 1, barrel: 1, feet: s => V(s * .26, .3, .02 - .12 * s),
    gear: {}, hold: { at: [-.06, .86, .66], d: [0, .05, -1], e: [1, 0, 0], two: 1 }, pose: r => [0, -.42 - clamp(r.v / 17) * .22, 0, .02, 0, 0, 0, .3, 0, -.1, 0],
    tick(r, h, dt, inp, g) { r.more = h.y < 2.4 ? 4 : 0; if (h.y < 2 && Math.random() < dt * 18) g.dust(at(h, r, -1.6, 0, -.8), 1); } },
  // On one wheel, and it burns the road. A wall is only more road: it goes straight up
  wheel: { top: 17, turn: 3.4, acc: 1.5, leap: 8.5, slope: .8, crest: 1, climbs: 1, dmg: 2.8, w: .6, whole: 1, pivot: 0, dismantle: 1, feet: (s, r) => V(s * .2, r.hub + .04, s * .05), gear: {},
    hold: { at: [0, 1.9, .16], d: [0, -1, 0], e: [0, 0, 1], two: 1 }, pose: r => [0, -.14 - clamp(r.v / 17) * .14, 0, r.hub - .02, .14 + Math.sin(r.t * 9) * .02, 0, 0, .1, 0, -.04, 0],
    tick(r, h, dt, inp, g) { if (r.wheel) r.wheel.rotation.z -= r.v * dt / .64; if (r.v > 7 && Math.random() < dt * 34) g.spark(at(h, r, -.4, rnd(-.1, .1), .1)); if (!r.air && (r.lay = (r.lay || 0) - r.v * dt) < 0) { r.lay = 1.7; g.fire?.(V(h.pos.x, h.pos.y, h.pos.z), 2.4); } } },
  // He goes round and round and the mill goes round and round, and whatever is near comes along. Hold the jump and it lifts
  sails: { fly: 1, still: 1, top: 10, cruise: 0, turn: 6, acc: 2, climb: 5.5, sink: 3, fall: 9, hover: .06, roof: 16, dmg: 1.7, every: .24, always: 1, w: 1, whirr: 30, wide: 2.6, whole: .25, pull: 1, push: 3, sends: 'out',
    gear: {}, hold: { at: [-.66, 1.32, .2], d: [-1, .06, .12], e: [0, 0, 1], two: 1 }, feet: (s, r) => r.lift > .3 ? V(s * .3, .12, -.3) : V(s * .24, .1 + Math.max(0, Math.sin(r.t * 14 + s)) * .1, 0),
    pose: r => [0, .16, .1, 0, .08, -.5, .2, 0, 0, 0, 0],
    tick(r, h, dt, inp, g) { r.spin = (r.spin || 0) - dt * (r.rush > 0 ? 21 : 12.5); r.lift = h.y; if ((r.hum = (r.hum || 0) - dt) < 0) { r.hum = .3; g.sound('whip', 1); } if (Math.random() < dt * 14) { const a = rnd(TAU); g.dust(V(h.pos.x + Math.sin(a) * 2, h.pos.y + .1, h.pos.z + Math.cos(a) * 2), 1); } } },
  // Under. Nothing can touch him there and walls have no roots. The jump brings him up through whatever is standing on him, and down he goes again
  drill: { top: 13, turn: 3.6, acc: 2.4, grav: 24, dmg: 2.6, w: .7, cut: .3, whirr: 60, whole: .4, under: 1, sends: 'up', gear: {}, hold: { at: [-.05, 1.35, .3], d: [0, .86, .5], e: [1, 0, 0], two: 1 },
    pose: r => [0, r.air ? 0 : -.3, 0, 0, 0, 0, 0, .3, 0, 0, 0],
    start(r, h, g) { r.air = true; r.vs = 5.5; },
    jump(r, h, g) { if (r.air) return; r.air = true; r.vs = 15.5; g.sound('boom'); g.sound('shatter'); g.burst(V(h.pos.x, h.pos.y + .4, h.pos.z), 22); g.quake(.35); stamp(h, g, 3, 6.5); },
    land(r, h, g) { g.sound('crack'); g.burst(V(h.pos.x, h.pos.y + .2, h.pos.z), 12); g.quake(.18); },
    trick(r, h, g) { this.jump(r, h, g); },
    tick(r, h, dt, inp, g) { r.deep = damp(r.deep || 0, r.air ? 0 : 2.55, r.air ? 30 : 13, dt); if (!r.air || r.deep > .6) h.inv = Math.max(h.inv, .1); const d = r.air ? r.vs > 0 ? [0, 1, .1] : [0, -.95, .3] : [0, .86, .5]; r.hold.d = d; r.pitch = r.air && r.vs < 0 ? damp(r.pitch || 0, 1.1, 5, dt) : damp(r.pitch || 0, 0, 14, dt); if (!r.air) { r.solid = false; if ((r.dig = (r.dig || 0) - r.v * dt) < 0) { r.dig = .75; const p = V(h.pos.x, h.pos.y, h.pos.z); g.dust(p, 4); g.burst(p, 2); } if ((r.crackd = (r.crackd || 0) - r.v * dt) < 0) { r.crackd = 1.5; g.scar({ face: r.a, pos: h.pos }, .4, 1.3); } if ((r.hum = (r.hum || 0) - dt) < 0) { r.hum = .28; g.sound('rattle'); } } else r.solid = true; } },
  // It is always just about to take off. Enormous slow leaps; between them his heels plough the sand
  kite: { top: 15, turn: 2.4, acc: 1.5, leap: 11.5, twice: 1, grav: 8.5, slope: .3, floats: 1, dmg: 1.8, w: .7, whole: 1, pivot: 0, gear: { out: .8, sail: 0 }, hold: { at: [-.04, 1.5, .62], d: [0, .8, .6], e: [1, 0, 0], two: 1 },
    feet: (s, r) => r.air ? V(s * .2, .2, -.36 - s * .1) : V(s * .22, .1, .42 + s * .08), pose: r => r.air ? [0, -.5, 0, 0, 0, 0, 0, .4, 0, 0, 0] : [0, .5, 0, 0, .24, 0, 0, -.3, 0, -.16, 0],
    tick(r, h, dt, inp, g) { if (r.air && inp.hop && r.vs < 0) r.vs = Math.max(r.vs, -2.2); if (!r.air && Math.random() < dt * 24) g.dust(at(h, r, .5, rnd(-.2, .2), 0), 1); if ((r.fl = (r.fl || 0) - dt) < 0) { r.fl = .7; g.sound('flutter'); } } },
  // It carries him off, in its own time. Every press of the jump is another puff of wind, and there is no end of them
  umbrella: { top: 9.5, cruise: 2, turn: 2.6, acc: 1, grav: 7, soft: 1.5, twice: 99, leap: 7.5, dmg: 1.6, w: .8, whole: 1.3, whirr: 4, gust: 1, wide: 2.2, gear: {}, hold: { at: [-.12, 1.72, .22], d: [.02, 1, .1], e: [1, 0, 0] },
    pose: r => [0, r.air ? -.05 : 0, Math.sin(r.t * 1.7) * .1, 0, 0, Math.sin(r.t * 1.3) * .15, 0, .12, 0, 0, r.vs > 2 ? .25 : 0], start(r) { r.air = true; r.vs = 7; },
    land(r) { r.air = true; r.vs = 3.4; }, tick(r, h, dt, inp, g) { r.pitch = Math.sin(r.t * 1.1) * .1 + clamp(r.v / 10) * .2; if (Math.random() < dt * 6) g.mote(at(h, r, 0, rnd(-1, 1), rnd(1, 3)), 0xfff0d9); } },
  // Six feet along, and downhill all the way. On the flat it dawdles; on a slope nothing in the valley is faster
  coffin: { top: 11, turn: 1.9, acc: .9, leap: 7, slope: 4.2, crest: 1, floats: 1, dmg: 4.4, w: .9, whole: .8, pivot: 0, push: 14, gear: { lid: r => r.sw ? .7 : 0 }, hold: { at: [0, .24, -.2], d: [0, .02, 1], e: [0, 1, 0], off: [.75, .7, .1] },
    feet: s => V(s * .26, .5, 1.42), pose: r => [0, .3 + (r.air ? .15 : 0), -r.bank * .6, 0, .46, 0, 0, .2, 0, .66, 0],
    tick(r, h, dt, inp, g) { if (!r.air && Math.random() < dt * (6 + r.v)) g.dust(at(h, r, -.3, rnd(-.4, .4), 0), 1); if (!r.air && r.v > 14 && Math.random() < dt * 30) g.spark(at(h, r, .3, rnd(-.4, .4), .1)); } },
};

/** The wheel of the wheel is not a part by itself until somebody rides it. */
function hub(w, k) { if (w.userData.hub) return w.userData.hub; const y = 1.3 * k, G = new T.Group(); G.position.set(0, y, 0); w.add(G); w.updateMatrixWorld(true); for (const o of [...w.children]) { if (!o.isMesh) continue; const c = new T.Box3().setFromObject(o, true), a = w.worldToLocal(c.getCenter(V())); if (Math.abs(a.y - y) < .8 * k && c.getSize(V()).length() > .01 && a.y > .75 * k) G.attach(o); } return w.userData.hub = G; }

export function mount(h, g) {
  const S = RIDES[h.kit.kind], k = h.kit.size, sp = Math.hypot(h.vel.x, h.vel.z), alt = h.pos.y + h.y; if (h.away) g.recall?.(); if (h.riding) h.unhitch(false); h.hitch({ own: 1 });
  const r = Object.assign(h.riding, { S, solid: true, a: h.face, v: Math.max(sp, S.still ? 0 : S.top * .55), alt, vs: 0, air: alt - h.pos.y > .3, w: 0, bank: 0, k: 0, t: 0, climb: 0, rush: 0, cool: 0, ramT: 0, more: 0, turnK: 1, whole: S.whole, pivot: S.pivot, whirr: S.whirr, fly: S.fly, hub: .68 * k, high: S.high ? S.high(h) : 0, mate: S.mate });
  r.hold = { ...S.hold }; if (r.hold.at) { r.hold.at = [...r.hold.at]; if (S.dismantle) { r.hold.at[1] = 1.96 * k; r.wheel = hub(h.sword.children[0], k); } else if (S === RIDES.pogo) r.hold.at[1] = 2.12 * k; else if (S === RIDES.stilts) r.hold.at[1] = 2.86 * k - r.high; } r.hold.o ??= [0, 0, 0];
  r.gear = {}; for (const n in S.gear) { const f = S.gear[n]; r.gear[n] = typeof f === 'function' ? () => f(r) : f; } if (S.feet) r.feet = s => S.feet(s, r); r.body = S.pose(Object.assign(r, { go: 0, ph: 0 }));
  r.hop = v => { r.vs = Math.max(r.vs, v); r.air = true; }; r.ask = ask(h, r); r.step = step; r.key = key; r.end = end; if (r.high) { r.alt += r.high * .2; r.rise = .2; }
  h.boost = 1; h.sqv = 6; g.sound('leap'); g.sound('great'); g.dust(h.pos, 8); if (S.start) S.start(r, h, g); else if (!S.fly && !r.air) r.hop(4.5); return r;
}
function end(h) { h.rodeAt = h.clock; h.root.rotation.set(0, h.face, 0); if (this.wheel) this.wheel.rotation.z = 0; if (this.S.under) { h.y = Math.max(h.y, .05); h.vy = Math.max(h.vy, 6); } h.grip = .5; h.spun = false; h.inv = Math.max(h.inv, .2); }
function key(h, k, pick, g) {
  const r = this, S = r.S, R = k === 'slash' && pick !== 'string'; if (R && r.t < .25) return true; /* the same press that got him on */ if (k === 'dodge' || k === 'grab' || R) { h.unhitch(false); h.vy = Math.max(h.vy, 4); h.air2 = true; g.sound('roll'); h.sqv = 5; g.dust(h.pos, 5); return true; }
  if (k === 'jump') { if (S.own) r.let = true; else if (S.jump) S.jump(r, h, g); else if (!S.fly && (!r.air || (r.twice = r.twice ?? S.twice ?? 0) > 0)) { if (r.air && !S.grav) return true; if (r.air) r.twice--; r.vs = Math.max(r.vs * .4, 0) + S.leap; r.air = true; h.sqv = 5; g.sound('jump'); g.sound(S.gust || S.grav < 9 ? 'gust' : 'leap'); g.dust(h.pos, 6); } return true; }
  if ((k !== 'slash' && k !== 'kick') || r.cool > 0) return true;
  if (k === 'kick') { r.rush = 1; r.cool = 1.5; h.inv = Math.max(h.inv, .9); h.sqv = -5; g.sound('boom'); g.sound('gust'); g.punch(5); g.ringAt(h.pos, 3); g.dust(h.pos, 12); if (S.fly) r.vs += 2; return true; } // everything it has
  r.cool = .5; if (S.trick) { S.trick(r, h, g); return true; } r.sw = { t: 0, d: (r.way = -(r.way || -1)), ask: ask(h, r), M: blow(h, S, 1.5), last: null, R: (S.wide || 1.4) + h.len * .75 }; r.sw.M.sends = 'out'; g.sound('great'); return true;
}
function step(h, dt, inp, g) {
  const r = this, S = r.S, push = Math.min(1, Math.hypot(inp.x, inp.z)), on = push > .2, brake = inp.guard && !S.fly; r.t += dt; r.k = Math.min(1, r.k + dt / .22); r.cool -= dt; r.rush -= dt / .9;
  const off = on ? clamp(angDiff(r.a, Math.atan2(inp.x, inp.z)), -1.5, 1.5) : 0, quick = S.still ? 1 : lerp(1.5, 1, clamp(r.v / S.top)); r.w = damp(r.w, clamp(off * 3, -1, 1) * S.turn * r.turnK * quick, 7, dt); r.a += r.w * dt; h.face = r.a; r.bank = damp(r.bank, clamp(r.w * r.v / S.top * .26, -.75, .75), 7, dt);
  const f = V(Math.sin(r.a), 0, Math.cos(r.a));
  if (S.own === 'swing') swing(r, h, dt, inp, g); else {
    S.tick?.(r, h, dt, inp, g);
    const top = ((on ? S.top * (inp.sprint ? 1.22 : 1) * lerp(.6, 1, push) : S.cruise ?? S.top * .6) + r.more * (on ? 1 : .4)) * (1 - clamp(r.grade || 0, -.5, .35) * (S.slope || 0)) * (r.rush > 0 ? 1.7 : 1) * (brake || (inp.guard && r.alt - h.pos.y < (S.hover || 0) + 1.5) ? .12 : 1); r.v = damp(r.v, Math.max(0, top), r.rush > 0 ? 9 : inp.guard ? 3 : top < r.v ? .8 : S.acc, dt); r.v = Math.min(r.v, 34);
    // walls: some it climbs; into others he runs, and comes off them the way a ball would
    const n = h.wallT > .14 && r.solid ? h.wall : null, head = n ? -(f.x * n.x + f.z * n.z) : 0; r.bump = (r.bump || 0) - dt; r.scale = damp(r.scale || 0, 0, 9, dt);
    if (n && S.climbs && head > .25 && n.top < 90 && n.top > r.alt - .2) { r.alt += Math.max(7, r.v * .75) * dt; r.vs = 6; r.air = true; r.scale = 1; r.v = Math.max(r.v, 8); } else if (n && head > .55 && r.v > 7 && r.bump < 0) { r.bump = .35; const q = 2 * (f.x * n.x + f.z * n.z); r.a = Math.atan2(f.x - q * n.x, f.z - q * n.z); r.v *= .6; r.run = 0; g.sound('boom'); g.quake(.25); g.dust(h.pos, 9); h.sqv = -5; } else if (n && head > 0) r.v *= Math.exp(-head * 4 * dt);
    // up and down
    let gy = footing(h.pos.x, h.pos.z, r.alt - r.high * .75); const wave = S.floats || S.fly ? sea(h.pos.x, h.pos.z) : -99; if (gy < wave) gy = wave;
    if (S.fly) {
      const want = inp.hop ? S.climb : inp.guard ? -S.fall : r.alt - gy > S.hover + .4 ? -S.sink : 0; r.climb = damp(r.climb, clamp(want / S.climb, -1, 1), 5, dt); r.vs = damp(r.vs, want, 4.5, dt); r.alt += r.vs * dt; const low = gy + S.hover * smooth(r.k); if (r.alt < low) { r.alt = damp(r.alt, low, 12, dt); if (r.alt < gy) r.alt = gy; r.vs = Math.max(r.vs, 0); } if (r.alt > gy + S.roof) r.vs = Math.min(r.vs, 0), r.alt = damp(r.alt, gy + S.roof, 2, dt); r.air = r.alt - gy > .4;
      if (S.tilt) r.pitch = damp(r.pitch || 0, clamp(-r.vs * .06, -.55, .55), 6, dt); else if (S.lean) r.pitch = damp(r.pitch || 0, clamp(r.v / S.top) * .42, 5, dt);
    } else {
      gy += r.high * (r.rise = Math.min(1, (r.rise ?? 1) + dt * 3));
      if (r.air) { r.vs -= (S.grav || 24) * dt; if (S.soft) r.vs = Math.max(r.vs, -S.soft); r.alt += r.vs * dt; r.grade = damp(r.grade || 0, 0, 4, dt); if (r.alt <= gy && r.vs <= 0) { const v = r.vs; r.alt = gy; r.air = false; r.vs = 0; r.twice = undefined; h.sqv = clamp(v * .4, -6, -1.5); g.touchdown(h, -v); g.dust(h.pos, 5); S.land?.(r, h, g); } }
      else { const up = (gy - r.alt) / Math.max(dt, 1e-4), sp = Math.max(r.v, 1); r.grade = damp(r.grade || 0, clamp(up / sp, -.8, .8), 7, dt); if (gy < r.alt - .5 || (S.crest && r.v > 9 && (r.lifted || 0) > 2.6 && up < r.lifted - 3.2)) { r.air = true; r.vs = Math.max(0, (r.lifted || 0) * 1.15); r.lifted = 0; } else { r.lifted = damp(r.lifted || 0, clamp(up, -9, 9), 12, dt); r.alt = gy < r.alt ? gy : damp(r.alt, gy, 40, dt); } }
      if (!S.under && !S.soft) r.pitch = damp(r.pitch || 0, r.scale > .3 ? -1.15 : r.air ? clamp(-r.vs * .035, -.35, .4) : clamp(-(r.grade || 0) * .8, -.6, .6), 9, dt);
    }
    h.vel.set(f.x * r.v, 0, f.z * r.v); if (!h.riding) return true; h.place(h.pos.x, r.alt, h.pos.z);
  }
  // brought to a stop with the guard held, he steps off
  { const gy = Math.max(footing(h.pos.x, h.pos.z, r.alt - r.high * .75), S.floats || S.fly || S.own ? sea(h.pos.x, h.pos.z) : -99) + r.high, low = r.alt - gy < (S.fly ? S.hover + .35 : S.own ? .6 : S.soft || S === RIDES.pogo ? .5 : .12); r.halt = inp.guard && low && r.t > .5 ? (r.halt || 0) + dt : S.soft || S === RIDES.pogo || S.own ? r.halt || 0 : 0; if (!inp.guard) r.halt = 0; if (r.halt > (S.soft || S === RIDES.pogo || S.own ? .03 : .12) && (r.v < 3.5 || r.halt > 1)) { h.unhitch(false); g.sound('pad'); return true; } }
  if (S.barrel) r.barrel = r.sw ? TAU * r.sw.d * smooth(clamp(r.sw.t / .42)) : 0; else if (!S.always) r.spin = r.sw ? TAU * r.sw.d * smooth(clamp(r.sw.t / .42)) : 0;
  h.gone = V(h.vel.x, 0, h.vel.z); if (h.gone.length() > 15) h.gone.setLength(15); r.body = S.pose(r); r.odd = !r.odd;
  // whatever is in the way
  if ((r.ramT -= dt) < 0) { r.ramT = S.every || .35; r.ask = ask(h, r); r.was = null; r.M = blow(h, S, clamp(.4 + r.v / S.top * .7, .4, 1.8) * (r.rush > 0 ? 1.6 : 1)); }
  if (r.odd && !S.noram && r.M) {
    if (S.always) { const a = r.a + r.spin - 1.5, b = V(h.pos.x, r.alt + 1.2, h.pos.z), t = V(b.x + Math.sin(a) * (h.len + .9), b.y - .2, b.z + Math.cos(a) * (h.len + .9)); if (r.was) { g.edge(b, t, r.was, r.M, r.ask, true); g.cut(b, t, r.M, r.ask); } r.was = t; }
    else if (r.v > 5.5 || r.rush > 0) { const w = S.w, y = S.cut ?? .34, b = at(h, r, 1, -w, y - r.high * .9), t = at(h, r, 1, w, y - r.high * .9); if (r.was && r.was.distanceTo(t) < 4) { g.edge(b, t, r.was, r.M, r.ask, true); g.cut(b, t, r.M, r.ask); } r.was = t; }
  }
  if (S.pull) for (const o of g.golems) { if (!o.small || o.state === 'dead' || o.state === 'asleep') continue; const d = h.pos.clone().sub(o.pos).setY(0), l = d.length(); if (l > 1.7 && l < 6) o.push.addScaledVector(V(d.z, 0, -d.x).addScaledVector(d, .8).normalize(), 26 * dt); }
  if (r.sw) { const q = r.sw, u0 = q.t; q.t += dt; for (let i = 1; i <= 2; i++) { const a = r.a + q.d * TAU * smooth(clamp(lerp(u0, q.t, i / 2) / .42)), y = r.alt + (r.high ? -r.high + .9 : .9), b = V(h.pos.x, y, h.pos.z), t = V(b.x + Math.sin(a) * q.R, y, b.z + Math.cos(a) * q.R); if (q.last) { g.edge(b, t, q.last, q.M, q.ask, true); g.cut(b, t, q.M, q.ask); } q.last = t; g.trail(b.clone().lerp(t, .6), t, 1); } if (q.t > .46) { if (S.gust) g.blast?.(h, 6); r.sw = null; } }
  return true;
}
/** A rope, a point to hang it from, and his own weight. */
function swing(r, h, dt, inp, g) {
  const p = V(h.pos.x, r.alt, h.pos.z), f = V(Math.sin(r.a), 0, Math.cos(r.a)), gy = footing(p.x, p.z, r.alt); r.fv ??= V(f.x * Math.max(9, r.v), 7, f.z * Math.max(9, r.v)); r.free = (r.free ?? .28) - dt; const v = r.fv;
  v.y -= 21 * dt; { const flat = Math.hypot(v.x, v.z), way = Math.atan2(v.x, v.z), to = way + clamp(angDiff(way, r.a), -1, 1) * (1 - Math.exp(-3.2 * dt)), sp = damp(flat, inp.guard ? 3 : r.rush > 0 ? 27 : Math.max(11, Math.min(flat, r.S.top)), r.rush > 0 ? 5 : inp.guard ? 3 : 1.4, dt); v.x = Math.sin(to) * sp; v.z = Math.cos(to) * sp; }
  if (inp.guard && r.rope) { r.rope = null; r.free = .2; } /* the guard lets go of the rope, and he comes down */
  if (!r.rope && !inp.guard && r.free < 0 && (v.y < 1.5 || r.alt - gy < 2)) { const s = g.sightline?.(20), real = s && s.at.y > r.alt + 4; r.rope = real ? s.at.clone() : p.clone().addScaledVector(f, 7.5).add(V(0, clamp(11 - (r.alt - gy) * .32, 1, 11), 0)); r.len = Math.min(r.rope.distanceTo(p.clone().setY(p.y + 1.9)), 12); r.hung = 0; r.let = false; g.sound('whip'); g.sound('clink'); g.spark(r.rope); }
  p.addScaledVector(v, dt); if (r.rope) { r.hung += dt; const q = p.clone().setY(p.y + 1.9), d = q.sub(r.rope), l = d.length(); r.len = Math.max(4, r.len - dt * 1.6); if (l > r.len) { d.divideScalar(l); const out = v.dot(d), sp = v.length(); if (out > 0) { v.addScaledVector(d, -out); if (v.length() > 1) v.setLength(Math.min(26, sp)); } p.addScaledVector(d, r.len - l); } const past = (p.x - r.rope.x) * f.x + (p.z - r.rope.z) * f.z; if (r.let || past > r.len * .62 || r.hung > 2.2) { if (r.let) { v.y = Math.max(v.y, 4) + 6; g.sound('jump'); } else v.y = Math.max(v.y, 5); r.rope = null; r.free = .34; r.let = false; } } else r.let = false;
  if (h.wallT > .14 && h.wall) { const n = h.wall, k = v.x * n.x + v.z * n.z; if (k < 0) { v.x -= 1.4 * k * n.x; v.z -= 1.4 * k * n.z; v.y = Math.max(v.y, 6); r.a = Math.atan2(v.x, v.z); r.rope = null; r.free = .2; } }
  const low = Math.max(footing(p.x, p.z, p.y), sea(p.x, p.z)) + .25; if (p.y < low) { p.y = low; if (v.y < 0) v.y = 2; if (Math.random() < dt * 30) g.dust(h.pos, 1); } r.alt = p.y; r.vs = v.y; r.v = Math.hypot(v.x, v.z); r.pitch = damp(r.pitch || 0, r.rope ? clamp(-v.y * .05, -.6, .5) : .2, 6, dt);
  h.vel.set((p.x - h.pos.x) / Math.max(dt, 1e-4), 0, (p.z - h.pos.z) / Math.max(dt, 1e-4)); if (h.vel.length() > 30) h.vel.setLength(30); h.place(h.pos.x, r.alt, h.pos.z);
}
