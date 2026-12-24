import * as T from 'three';
import { V, clamp, mat, veil, rnd } from './util.js';
import { height, solids, wide } from './land.js';

/* Cutting things in two. slice() really divides the triangles along the plane the blade moved in and closes both ends,
   so whatever is cut comes apart exactly where the sword went. What is cut off topples or tumbles, and is then a thing
   like any other: it can be cut again, picked up and thrown. */

const UP = V(0, 1, 0), q = new T.Quaternion(), LIFE = 50, MOST = 48, CRUMB = .42;
/** Things that can be cut: { x, z, y, top, r, parts, solid, cap }. hard and big ones take a heavy; feet are the places a thing with several legs stands. */
export const props = [];
export const RAW = { wood: mat(0xf0c795), clay: mat(0xe58a5c), ember: mat(0xff9a4a, { emissive: 0xc24a12, emissiveIntensity: .8 }), flesh: mat(0xf0705c) };
const caps = new Set(Object.values(RAW)); caps.forEach(m => veil(m, 1.1));

/** Divide one mesh by the plane through P with normal N into sides[0], in front, and sides[1], behind. Pieces are in world space. */
function part(o, P, N, cap, sides) {
  const u = V(1, 0, 0); if (Math.abs(N.x) > .8) u.set(0, 0, 1); u.cross(N).normalize(); const w = N.clone().cross(u), nm = new T.Matrix3().getNormalMatrix(o.matrixWorld);
  if (o.userData.whole) { const c = new T.Box3().setFromObject(o).getCenter(V()); sides[c.sub(P).dot(N) > 0 ? 0 : 1].push({ whole: o }); return; }
  const g = o.geometry, A = g.attributes.position, B = g.attributes.normal, ix = g.index, n = ix ? ix.count : A.count, out = [{ p: [], n: [] }, { p: [], n: [] }], rim = [];
  const put = (s, ...vs) => vs.forEach(v => { out[s].p.push(v.p.x, v.p.y, v.p.z); out[s].n.push(v.n.x, v.n.y, v.n.z); }), mid = (a, b) => { const t = a.d / (a.d - b.d); return { p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize() }; };
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(j => { const k = ix ? ix.getX(i + j) : i + j, p = V().fromBufferAttribute(A, k).applyMatrix4(o.matrixWorld); return { p, n: V().fromBufferAttribute(B, k).applyMatrix3(nm).normalize(), d: p.clone().sub(P).dot(N) }; }), s = v.map(a => a.d > 0 ? 0 : 1);
    if (s[0] === s[1] && s[1] === s[2]) { put(s[0], ...v); continue; }
    const l = s[0] === s[1] ? 2 : s[0] === s[2] ? 1 : 0, a = v[l], b = v[(l + 1) % 3], c = v[(l + 2) % 3], ab = mid(a, b), ac = mid(a, c); // one corner stands alone on its side
    put(s[l], a, ab, ac); put(1 - s[l], ab, b, c, ab, c, ac); rim.push(ab.p, ac.p);
  }
  out.forEach((k, s) => k.p.length && sides[s].push({ ...k, m: o.material }));
  if (rim.length > 5 && !caps.has(o.material)) { // the freshly cut face. (An older cut face is flat, and needs none)
    const f = [[], []]; for (const [a, b, c] of fill(rim, u, w)) { f[1].push(...a.toArray(), ...b.toArray(), ...c.toArray()); f[0].push(...a.toArray(), ...c.toArray(), ...b.toArray()); }
    if (f[0].length) f.forEach((p, s) => { const d = N.clone().multiplyScalar(s ? 1 : -1), k = []; for (let i = 0; i < p.length; i += 3) k.push(d.x, d.y, d.z); sides[s].push({ p, n: k, m: cap }); });
  }
}
/** Join the edges of a cut into outlines, find which are holes in which, and fill them with triangles that face along u x w. */
function fill(rim, u, w) {
  const key = p => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`, at = new Map(), used = new Set(), loops = [], tri = [];
  for (let i = 0; i < rim.length; i += 2) { const a = key(rim[i]), b = key(rim[i + 1]); if (a === b) { used.add(i); continue; } for (const k of [a, b]) { if (!at.has(k)) at.set(k, []); at.get(k).push(i); } }
  const order = []; for (const l of at.values()) if (l.length === 1) order.push(l[0]); for (let i = 0; i < rim.length; i += 2) order.push(i); // begin at loose ends, if there are any
  for (const i of order) { if (used.has(i)) continue; used.add(i); const free = at.get(key(rim[i])).length === 1, l = free ? [rim[i], rim[i + 1]] : [rim[i + 1], rim[i]];
    for (;;) { const k = key(l[l.length - 1]), n = at.get(k).find(j => !used.has(j)); if (n === undefined) break; used.add(n); l.push(key(rim[n]) === k ? rim[n + 1] : rim[n]); } if (key(l[0]) === key(l[l.length - 1])) l.pop(); if (l.length > 2) loops.push(l); }
  const flat = loops.map(l => { const q = l.map(p => new T.Vector2(p.dot(u), p.dot(w))); return { l, q, area: Math.abs(T.ShapeUtils.area(q)), holes: [] }; }).filter(k => k.area > 1e-5).sort((a, b) => b.area - a.area), outer = [];
  const inside = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i].y > p.y !== q[j].y > p.y && p.x < (q[j].x - q[i].x) * (p.y - q[i].y) / (q[j].y - q[i].y) + q[i].x) c = !c; return c; };
  for (const k of flat) { const o = outer.find(o => inside(k.q[0], o.q)); if (o) o.holes.push(k); else outer.push(k); }
  for (const o of outer) { const turn = (k, ccw) => { if (T.ShapeUtils.area(k.q) > 0 !== ccw) { k.q.reverse(); k.l.reverse(); } }; turn(o, true); o.holes.forEach(h => turn(h, false)); const all = [o, ...o.holes].flatMap(k => k.l);
    for (const t of T.ShapeUtils.triangulateShape(o.q, o.holes.map(h => h.q))) { const [a, b, c] = t.map(i => all[i]), A = b.clone().sub(a), B = c.clone().sub(a), up = A.cross(B).dot(u.clone().cross(w)) > 0; tri.push(up ? [a, b, c] : [a, c, b]); } }
  return tri;
}
const shown = parts => { const l = []; for (const r of parts) { r.updateWorldMatrix(true, true); r.traverse(o => o.isMesh && o.visible && l.push(o)); } return l; };
/** Divide everything in `parts`. Returns [in front, behind], each a list of pieces. */
export function slice(parts, P, N, cap) { const sides = [[], []]; for (const o of shown(parts)) part(o, P, N, cap, sides); return sides; }
/** Everything in `parts`, uncut. */
export const entire = parts => slice(parts, V(0, -1e4, 0), UP, RAW.clay)[0];
/** Cut the end off something that is still alive and moving: what lies in front of the plane is returned, and the parts keep the rest, with a closed end.
    Whatever is in `all` comes away complete. */
export function trim(parts, P, N, cap, all = []) {
  const off = [], hide = [];
  for (const o of shown(parts)) {
    const s = [[], []]; part(o, P, N, cap, s); if (!s[0].length) continue; off.push(...s[0]); if (!s[1].length) { hide.push(o); continue; }
    const inv = o.matrixWorld.clone().invert(), nm = new T.Matrix3().getNormalMatrix(inv), v = V(), own = k => { const g = new T.BufferGeometry(), f = (a, go) => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) go(v.set(a[i], a[i + 1], a[i + 2])).toArray(r, i); return new T.BufferAttribute(r, 3); }; g.setAttribute('position', f(k.p, v => v.applyMatrix4(inv))); g.setAttribute('normal', f(k.n, v => v.applyMatrix3(nm).normalize())); return g; };
    o.geometry = own(s[1][0]); if (s[1][1]) { const c = new T.Mesh(own(s[1][1]), cap); c.castShadow = true; o.add(c); }
  }
  if (all.length) { off.push(...entire(all)); hide.push(...shown(all)); } hide.forEach(o => o.visible = false); return off;
}
/** Make one object out of pieces, turning about O. */
function solidify(pieces, O) {
  const g = new T.Group(), pts = [], box = new T.Box3(), v = V(); g.position.copy(O); g.userData.own = [];
  for (const k of pieces) {
    if (k.whole) { const o = new T.Mesh(k.whole.geometry, k.whole.material); k.whole.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.position.sub(O); o.castShadow = true; o.userData.whole = true; g.add(o); continue; }
    for (let i = 0; i < k.p.length; i += 3) { k.p[i] -= O.x; k.p[i + 1] -= O.y; k.p[i + 2] -= O.z; box.expandByPoint(v.set(k.p[i], k.p[i + 1], k.p[i + 2])); }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(k.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(k.n, 3)); const o = new T.Mesh(b, k.m); o.castShadow = o.receiveShadow = true; g.add(o); g.userData.own.push(b);
    const step = Math.max(1, Math.floor(k.p.length / 3 / 14)) * 3; for (let i = 0; i < k.p.length; i += step) pts.push(V(k.p[i], k.p[i + 1], k.p[i + 2]));
  }
  const size = box.getSize(V()); return { g, pts, box, size, r: size.length() / 2, bulk: size.x * size.y * size.z * .55 };
}
const centre = pieces => { const b = new T.Box3(), v = V(); for (const k of pieces) if (k.p) for (let i = 0; i < k.p.length; i += 3) b.expandByPoint(v.set(k.p[i], k.p[i + 1], k.p[i + 2])); return b.isEmpty() ? null : b.getCenter(V()); };
const AXES = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];

export class Cleaver {
  constructor(scene) { this.scene = scene; this.loose = []; }
  free(g) { this.scene.remove(g); g.userData.own.forEach(b => b.dispose()); }
  unblock(b) { if (b.block) { for (const s of b.block) { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); } b.block = null; } }
  drop(b) { this.unblock(b); this.free(b.g); b.dead = true; this.loose = this.loose.filter(o => o !== b); }
  add(b) { this.scene.add(b.g); this.loose.push(b); if (this.loose.length > MOST) for (const o of this.loose) if (o.t < LIFE && !o.held) { o.t = LIFE; break; } return b; } // too many, and the sand takes the oldest
  /** A piece that flies: thrown at v, turning at w. */
  toss(pieces, v, w, cap = RAW.clay) { const c = centre(pieces); return c && this.add({ ...solidify(pieces, c), v, w, cap, t: 0, hits: 0 }); }
  /** Cut something clean in two and let both halves go. */
  halves(parts, P, N, dir, cap, power = 1, dye) {
    if (N.y < 0) N = N.clone().negate(); const [a, b] = slice(parts, P, N, cap), side = V(N.x, 0, N.z), spin = V(dir.z, 0, -dir.x); if (dye) { dye(a); dye(b); }
    return [this.toss(a, dir.clone().multiplyScalar(3.2 * power).addScaledVector(side, 2.4 * power).add(V(0, 2.6 * power, 0)), spin.clone().multiplyScalar(2.6).add(V(0, rnd(-1, 1), 0)), cap),
      this.toss(b, dir.clone().multiplyScalar(-.5 * power).addScaledVector(side, -2 * power), spin.multiplyScalar(-.8), cap)].filter(Boolean);
  }
  /** Where the blade, from a to b, meets a loose piece, or null. A blade that passes just over something on the ground still finds it. */
  touch(b, a, t, low) {
    const mid = b.box.getCenter(V()).applyQuaternion(b.g.quaternion).add(b.g.position); if (mid.distanceTo(a) > b.r + 4) return null; const inv = b.g.quaternion.clone().invert(), p = V();
    for (const dy of low && b.hits | b.still ? [0, .35, .7, 1.05] : [0]) for (let i = 0; i <= 1; i += .1) { p.lerpVectors(a, t, i); p.y -= dy; p.sub(b.g.position).applyQuaternion(inv); if (b.box.distanceToPoint(p) < .14) return b.box.clampPoint(p, V()); } return null;
  }
  /** Cut a loose piece again. `at` is in the piece's own frame. */
  again(b, at, N, dir) {
    const c = b.box.getCenter(V()), s = b.size.toArray(), long = s.indexOf(Math.max(...s)), P = at.clone().sub(c); P.set(...P.toArray().map((v, i) => clamp(v, -s[i] * .3, s[i] * .3))).add(c).applyQuaternion(b.g.quaternion).add(b.g.position); // never a sliver off the end
    const ax = AXES[long].clone().applyQuaternion(b.g.quaternion), along = N.dot(ax); N = N.clone(); if (s[long] > 1.7 * [...s].sort((a, b) => a - b)[1] && Math.abs(along) < .75) N.addScaledVector(ax, along < 0 ? -1.3 : 1.3).normalize(); // logs are cut across, not split along
    b.g.updateMatrixWorld(true); const sides = slice([b.g], P, N, b.cap), was = b.v?.clone().multiplyScalar(.4) ?? V(), out = []; this.drop(b);
    sides.forEach((k, i) => { const e = i ? -1 : 1, o = this.toss(k, was.clone().addScaledVector(N, e * 1.7).addScaledVector(dir, i ? .4 : 1.6).add(V(0, i ? 1.4 : 2.6, 0)), V(dir.z, 0, -dir.x).multiplyScalar(e * rnd(1, 3)).add(V(0, rnd(-2, 2), 0)), b.cap); if (!o) return; if (Math.max(...o.size.toArray()) < CRUMB) this.drop(o); else out.push(o); });
    return out;
  }
  /** Break a loose piece up, n times over. */
  burst(b, n) { let l = [b]; for (let i = 0; i < n; i++) l = l.flatMap(o => { const s = o.size.toArray(), N = AXES[s.indexOf(Math.max(...s))].clone().add(V(rnd(-.4, .4), rnd(-.4, .4), rnd(-.4, .4))).normalize().applyQuaternion(o.g.quaternion); return this.again(o, o.box.getCenter(V()), N, V(rnd(-1, 1), 0, rnd(-1, 1)).normalize()); }); return l; }
  /** The blade meets something that stands: tree, pillar, pole, boulder, arch or kiln. */
  cut(k, at, N, dir, now) {
    if (N.y < 0) N = N.clone().negate(); k.back = now + 40; k.first ??= { parts: k.parts, top: k.top, solidTop: k.solid.top, lid: k.solid.lid };
    if (k.hard) { const P = V(k.x, (k.y + k.top) / 2, k.z); this.halves(k.parts, P, N, dir, k.cap, .8); this.vanish(k); return; }
    const least = k.feet ? .985 : k.big ? .85 : .6; if (N.y < least) { N = V(N.x, 0, N.z).normalize().multiplyScalar(Math.sqrt(1 - least * least)); N.y = least; } // tall things are always cut across, however steep the stroke
    const y = clamp(at, k.y + .45, k.top - .3), P = V(k.x, y, k.z), [a, b] = slice(k.parts, P, N, k.cap), R = k.big ? wide(k.solid, y) : k.r; k.parts.forEach(o => k.first.parts.includes(o) ? o.visible = false : this.free(o));
    const low = solidify(b, V()); this.scene.add(low.g); k.parts = [low.g]; const tall = k.top - y; k.top = y; k.solid.top = y; if (k.big) k.solid.lid = R;
    if (tall < 1.3) return this.toss(a, dir.clone().multiplyScalar(3.5).add(V(0, 2.5, 0)), V(dir.z, 0, -dir.x).multiplyScalar(3), k.cap);
    if (k.fall) dir = k.fall.clone().multiplyScalar(k.fall.dot(dir) < 0 ? -1 : 1); // an arch can only go over flat
    const o = solidify(a, P.clone().addScaledVector(dir, R * .8)); return this.add({ ...o, pts: o.pts.filter(p => p.y > .7), all: o.pts, cap: k.cap, axis: V(dir.z, 0, -dir.x), dir, a: 0, av: k.big ? .4 : .75, tall, big: k.big, t: 0, hits: 0 });
  }
  /** It is gone from where it stood, until it comes back. */
  vanish(k) { k.parts.forEach(o => k.first.parts.includes(o) ? o.visible = false : this.free(o)); k.parts = []; k.top = -99; k.solid.top = -99; }
  /** The nearest loose piece within reach of p. */
  near(p, reach) { let best = null, m = reach; const v = V(); for (const b of this.loose) { if (b.held || b.t > LIFE || (b.axis && !b.still)) continue; v.copy(p).sub(b.g.position).applyQuaternion(q.copy(b.g.quaternion).invert()); const d = b.box.distanceToPoint(v); if (d < m) { m = d; best = b; } } return best; }
  /** Take hold of a piece: from here on somebody else moves it. */
  take(b) {
    this.unblock(b); const c = b.box.getCenter(V()); b.g.children.forEach(o => o.position.sub(c)); b.g.position.add(c.clone().applyQuaternion(b.g.quaternion)); (b.all ?? b.pts).forEach(p => p.sub(c)); b.pts = b.all ?? b.pts; b.all = null; b.box.translate(c.negate()); // turn about the middle
    b.held = true; b.still = false; b.axis = null; b.v = V(); b.w = V(); b.low = Math.min(...b.pts.map(p => V().copy(p).applyQuaternion(b.g.quaternion).y)); return b;
  }
  /** Let go of it. */
  hurl(b, v, w, hard) { b.held = false; b.v = v; b.w = w; b.t = Math.min(b.t, .3); b.hits = 0; b.thrown = hard; }
  settle(b) { // big pieces that have come to rest are in the way, and can be stood on
    b.still = true; const s = b.size.toArray(), i = s.indexOf(Math.max(...s)), fat = [...s].sort((a, b) => a - b)[1]; if (fat < .75) return; let top = -99; const v = V(); for (const p of b.all ?? b.pts) top = Math.max(top, v.copy(p).applyQuaternion(b.g.quaternion).y + b.g.position.y);
    const c = b.box.getCenter(V()).applyQuaternion(b.g.quaternion).add(b.g.position), ax = AXES[i].clone().applyQuaternion(b.g.quaternion), n = Math.ceil(s[i] / fat); if (top - height(c.x, c.z) < .5) return; b.block = [];
    for (let j = 0; j < n; j++) { const u = (n > 1 ? j / (n - 1) - .5 : 0) * (s[i] - fat), o = { x: c.x + ax.x * u, z: c.z + ax.z * u, r: fat * .4, top: top - .06, loose: b }; b.block.push(o); solids.push(o); }
  }
  update(dt, now, hero, G) {
    for (const k of props) if (k.first && now > k.back && Math.hypot(k.x - hero.x, k.z - hero.z) > 12) { k.parts.forEach(o => this.free(o)); k.parts = k.first.parts; k.parts.forEach(o => o.visible = true); k.top = k.first.top; k.solid.top = k.first.solidTop; k.solid.lid = k.first.lid; k.first = null; }
    const p = V(); for (const b of [...this.loose]) {
      if (b.dead || b.held) continue; b.t += dt; if (b.t > LIFE) { this.unblock(b); b.g.position.y -= dt * Math.max(1.1, b.r * .7); if (b.t > LIFE + 2.5) this.drop(b); continue; } // in the end the sand takes it
      if (b.still) continue;
      if (b.axis) { // felled: it turns over the edge of its stump, slowly and then all at once
        b.av += 15 / Math.max(1.6, b.tall) * Math.sin(b.a + .14) * dt; b.a += b.av * dt; b.g.quaternion.setFromAxisAngle(b.axis, b.a); let deep = 0, far = null;
        for (const k of b.pts) { p.copy(k).applyQuaternion(b.g.quaternion).add(b.g.position); const d = height(p.x, p.z) - p.y; if (d > deep) { deep = d; far = p.clone(); } }
        if (far && b.av > 0) { if (!b.hits++) { G.felled(b.g.position, b.dir, b.tall, far, b); if (b.big) { this.burst(b, 3); continue; } } b.a -= b.av * dt; b.av *= -.16; if (Math.abs(b.av) < .12) this.settle(b); } else if (b.a > 2.4) this.settle(b);
        continue;
      }
      b.v.y -= 22 * dt; b.g.position.addScaledVector(b.v, dt); const s = b.w.length(); if (s > .001) b.g.quaternion.premultiply(q.setFromAxisAngle(p.copy(b.w).divideScalar(s), s * dt));
      if (b.foe && G.pelted(b)) continue; if (b.thrown && G.pelt(b)) continue;
      let deep = 0, low = null; for (const k of b.pts) { p.copy(k).applyQuaternion(b.g.quaternion); const d = height(p.x + b.g.position.x, p.z + b.g.position.z) - p.y - b.g.position.y; if (d > deep) { deep = d; low = p.clone(); } }
      if (low) { b.g.position.y += deep; if (b.foe) { b.foe = null; G.thump(b.g.position, 9); G.crash(b); continue; } if (b.frail && b.thrown && b.v.y < -4) { G.crash(b); continue; } b.thrown = false; if (b.v.y < -3) { if (b.hits++ < 2) G.thump(b.g.position, -b.v.y); b.v.y *= -.22; } else { b.hits ||= 1; b.v.y = Math.max(0, b.v.y); } const e = Math.exp(-7 * dt); b.v.x *= e; b.v.z *= e; b.w.multiplyScalar(Math.exp(-3.5 * dt)).addScaledVector(low.cross(UP), 13 * dt); if (b.t > 2.5 && b.w.length() < .25) this.settle(b); } // its weight rolls it over whatever corner it stands on
    }
  }
}
