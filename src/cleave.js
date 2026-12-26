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

/* A piece is { p, n, m, runs }: corners, normals and a material, in world space. One piece may hold several closed shells; `runs` says where each ends,
   because every shell has to be closed on its own. */
let W = new Float32Array(9000), M = new Float32Array(9000), D = new Float32Array(3000);
/** Divide one mesh by the plane through P with normal N into sides[0], in front, and sides[1], behind. */
function part(o, P, N, cap, sides) {
  const g = o.geometry, A = g.attributes.position.array, B = g.attributes.normal.array, ix = g.index?.array, all = A.length / 3, e = o.matrixWorld.elements, f = new T.Matrix3().getNormalMatrix(o.matrixWorld).elements, pd = P.dot(N); let some = 0;
  if (D.length < all) { W = new Float32Array(all * 3); M = new Float32Array(all * 3); D = new Float32Array(all); }
  for (let i = 0, j = 0; i < all; i++, j += 3) {
    const x = A[j], y = A[j + 1], z = A[j + 2], X = W[j] = e[0] * x + e[4] * y + e[8] * z + e[12], Y = W[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13], Z = W[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const a = B[j], b = B[j + 1], c = B[j + 2], nx = f[0] * a + f[3] * b + f[6] * c, ny = f[1] * a + f[4] * b + f[7] * c, nz = f[2] * a + f[5] * b + f[8] * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); M[j] = nx * l; M[j + 1] = ny * l; M[j + 2] = nz * l;
    if ((D[i] = X * N.x + Y * N.y + Z * N.z - pd) > 0) some++;
  }
  const n = ix ? ix.length : all, runs = g.userData.runs ?? [n];
  if (!some || some === all) { // the blade never touched it
    let p, q; if (ix) { p = new Float32Array(n * 3); q = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { p[i * 3 + k] = W[ix[i] * 3 + k]; q[i * 3 + k] = M[ix[i] * 3 + k]; } } else { p = W.slice(0, n * 3); q = M.slice(0, n * 3); }
    sides[some ? 0 : 1].push({ p, n: q, m: o.material, runs }); return;
  }
  const u = V(1, 0, 0); if (Math.abs(N.x) > .8) u.set(0, 0, 1); u.cross(N).normalize(); const w = N.clone().cross(u);
  for (let r = 0, i = 0; r < runs.length; r++) {
    const out = [{ p: [], n: [] }, { p: [], n: [] }], rim = [];
    const put = (k, v) => { v *= 3; k.p.push(W[v], W[v + 1], W[v + 2]); k.n.push(M[v], M[v + 1], M[v + 2]); };
    const mid = (a, b) => { const t = D[a] / (D[a] - D[b]), s = 1 - t; a *= 3; b *= 3; const x = M[a] * s + M[b] * t, y = M[a + 1] * s + M[b + 1] * t, z = M[a + 2] * s + M[b + 2] * t, l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); return [W[a] * s + W[b] * t, W[a + 1] * s + W[b + 1] * t, W[a + 2] * s + W[b + 2] * t, x * l, y * l, z * l]; };
    const set = (k, v) => { k.p.push(v[0], v[1], v[2]); k.n.push(v[3], v[4], v[5]); };
    for (; i < runs[r]; i += 3) {
      const v = ix ? [ix[i], ix[i + 1], ix[i + 2]] : [i, i + 1, i + 2], s0 = D[v[0]] > 0 ? 0 : 1, s1 = D[v[1]] > 0 ? 0 : 1, s2 = D[v[2]] > 0 ? 0 : 1;
      if (s0 === s1 && s1 === s2) { const k = out[s0]; put(k, v[0]); put(k, v[1]); put(k, v[2]); continue; }
      const l = s0 === s1 ? 2 : s0 === s2 ? 1 : 0, a = v[l], b = v[(l + 1) % 3], c = v[(l + 2) % 3], ab = mid(a, b), ac = mid(a, c), k = out[D[a] > 0 ? 0 : 1], j = out[D[a] > 0 ? 1 : 0]; // one corner stands alone on its side
      put(k, a); set(k, ab); set(k, ac); set(j, ab); put(j, b); put(j, c); set(j, ab); put(j, c); set(j, ac); rim.push(V(ab[0], ab[1], ab[2]), V(ac[0], ac[1], ac[2]));
    }
    out.forEach((k, s) => k.p.length && sides[s].push({ ...k, m: o.material }));
    if (rim.length > 5 && !caps.has(o.material)) { // the freshly cut face. (An older cut face is flat, and needs none)
      const t = [[], []]; for (const [a, b, c] of fill(rim, u, w)) { t[1].push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); t[0].push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z); }
      if (t[0].length) t.forEach((p, s) => { const d = s ? 1 : -1, k = []; for (let i = 0; i < p.length; i += 3) k.push(N.x * d, N.y * d, N.z * d); sides[s].push({ p, n: k, m: cap }); });
    }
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
/* The furthest corner each way. A thing can only ever touch the ground with one of these, so they are all that need watching. */
const WAYS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) WAYS.push([x, y, z]);
/** Make one object out of pieces, turning about O: a single mesh for each material, so that a heap of rubble costs little to draw. */
function solidify(pieces, O) {
  const g = new T.Group(), by = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], best = WAYS.map(() => -1e9), far = WAYS.map(() => null); g.position.copy(O); g.userData.own = [];
  for (const k of pieces) { if (!by.has(k.m)) by.set(k.m, []); by.get(k.m).push(k); }
  for (const [m, l] of by) {
    const n = l.reduce((a, k) => a + k.p.length, 0), p = new Float32Array(n), q = new Float32Array(n), runs = []; let at = 0;
    for (const k of l) { p.set(k.p, at); q.set(k.n, at); for (const r of k.runs ?? [k.p.length / 3]) runs.push(at / 3 + r); at += k.p.length; }
    for (let i = 0; i < n; i += 3) { const x = p[i] -= O.x, y = p[i + 1] -= O.y, z = p[i + 2] -= O.z; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z;
      for (let j = 0; j < 26; j++) { const w = WAYS[j], d = w[0] * x + w[1] * y + w[2] * z; if (d > best[j]) { best[j] = d; far[j] = [x, y, z]; } } }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(p, 3)); b.setAttribute('normal', new T.BufferAttribute(q, 3)); b.userData.runs = runs; const o = new T.Mesh(b, m); o.receiveShadow = true; g.add(o); g.userData.own.push(b);
  }
  const box = new T.Box3(V(...lo), V(...hi)), size = box.getSize(V()), r = size.length() / 2, seen = new Set(), pts = []; for (const a of far) if (a) { const k = a.join(); if (!seen.has(k)) { seen.add(k); pts.push(V(...a)); } }
  for (const o of g.children) o.castShadow = r > .3; return { g, pts, box, size, r, bulk: size.x * size.y * size.z * .55 };
}
const centre = pieces => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const { p } of pieces) for (let i = 0; i < p.length; i++) { const k = i % 3, x = p[i]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } return lo[0] > hi[0] ? null : V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); };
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
    if (b.g.position.distanceTo(a) > b.r * 2 + 4) return null; const mid = b.box.getCenter(V()).applyQuaternion(b.g.quaternion).add(b.g.position); if (mid.distanceTo(a) > b.r + 4) return null; const inv = b.g.quaternion.clone().invert(), p = V();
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
  /** The blade meets something that stands: tree, pillar, pole, boulder, arch or kiln. Returns what has come loose. */
  cut(k, at, N, dir, now) {
    if (N.y < 0) N = N.clone().negate(); k.back = now + 40; k.first ??= { parts: k.parts, top: k.top, solidTop: k.solid.top, lid: k.solid.lid };
    if (k.hard) { const P = V(k.x, (k.y + k.top) / 2, k.z); const l = this.halves(k.parts, P, N, dir, k.cap, .8); this.vanish(k); return l; }
    const least = k.feet ? .985 : k.big ? .85 : .6; if (N.y < least) { N = V(N.x, 0, N.z).normalize().multiplyScalar(Math.sqrt(1 - least * least)); N.y = least; } // tall things are always cut across, however steep the stroke
    const y = clamp(at, k.y + .45, k.top - .3), P = V(k.x, y, k.z), [a, b] = slice(k.parts, P, N, k.cap), R = k.big ? wide(k.solid, y) : k.r; k.parts.forEach(o => k.first.parts.includes(o) ? o.visible = false : this.free(o));
    const low = solidify(b, V()); this.scene.add(low.g); k.parts = [low.g]; const tall = k.top - y; k.top = y; k.solid.top = y; if (k.big) k.solid.lid = R;
    if (tall < 1.3) return [this.toss(a, dir.clone().multiplyScalar(3.5).add(V(0, 2.5, 0)), V(dir.z, 0, -dir.x).multiplyScalar(3), k.cap)].filter(Boolean);
    if (k.fall) dir = k.fall.clone().multiplyScalar(k.fall.dot(dir) < 0 ? -1 : 1); // an arch can only go over flat
    const o = solidify(a, P.clone().addScaledVector(dir, R * .8)); return [this.add({ ...o, pts: o.pts.filter(p => p.y > .7), all: o.pts, cap: k.cap, axis: V(dir.z, 0, -dir.x), dir, a: 0, av: k.big ? .4 : .75, tall, big: k.big, t: 0, hits: 0 })];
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
  hurl(b, v, w, hard) { b.held = false; b.v = v; b.w = w; b.t = Math.min(b.t, .3); b.hits = 0; b.thrown = hard; b.flung = false; }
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
