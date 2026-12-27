import * as T from 'three';
import { V, mat, clamp } from './util.js';
import { height, solids, decks } from './land.js';
import { pads } from './ways.js';
import { props, RAW } from './cleave.js';

/* WHATEVER STANDS CAN COME DOWN. Most of the scenery is melted together into a few great meshes, so that it costs little to draw. When the blade first meets something in it, the shapes
   that make up that thing are looked for in the melt and lifted out of it, and from then on it is a thing like any other: it can be cut, felled, cut again, and in the end it grows back. */
const MOST = 7.5, tones = new Map(), dull = new Map();
const toned = (r, g, b) => { const q = x => Math.round(clamp(x) * 40), k = q(r) * 1681 + q(g) * 41 + q(b); if (!tones.has(k)) { const m = mat(0xffffff); m.color.setRGB(q(r) / 40, q(g) / 40, q(b) / 40); tones.set(k, m); } return tones.get(k); };
const plain = m => { if (m.isMeshBasicMaterial || !m.side) return m; if (!dull.has(m)) dull.set(m, mat(m.color.getHex(), { side: T.DoubleSide })); return dull.get(m); }; // cloth stops waving once it is off its pole
/** Which triangles hang together. Returns a list of lists of triangles. */
function shells(g) {
  if (g.userData.shells) return g.userData.shells; const P = g.attributes.position.array, ix = g.index?.array, n = ix ? ix.length : P.length / 3, out = [];
  if (g.userData.runs && !ix) { let a = 0; for (const b of g.userData.runs) { const l = new Uint32Array((b - a) / 3); for (let i = 0; i < l.length; i++) l[i] = a / 3 + i; out.push(l); a = b; } return g.userData.shells = out; }
  const seen = new Map(), up = new Int32Array(P.length / 3), id = new Int32Array(P.length / 3), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0, j = 0; j < P.length; i++, j += 3) { up[i] = i; const x = Math.round(P[j] * 250), y = Math.round(P[j + 1] * 250), z = Math.round(P[j + 2] * 250); let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), o; while ((o = seen.get(h)) !== undefined && (Math.abs(P[o * 3] - P[j]) > .005 || Math.abs(P[o * 3 + 1] - P[j + 1]) > .005 || Math.abs(P[o * 3 + 2] - P[j + 2]) > .005)) h = h + 1 | 0; if (o === undefined) seen.set(h, i); id[i] = o ?? i; }
  const v = i => id[ix ? ix[i] : i]; for (let i = 0; i < n; i += 3) { const a = root(v(i)); up[root(v(i + 1))] = a; up[root(v(i + 2))] = root(a); }
  const by = new Map(); for (let i = 0; i < n; i += 3) { const r = root(v(i)); let l = by.get(r); if (!l) by.set(r, l = []); l.push(i / 3); } for (const l of by.values()) out.push(l); return g.userData.shells = out;
}
const fits = m => m && !Array.isArray(m) && !m.transparent && (m.isMeshToonMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial);

export class Crumble {
  constructor(scene) {
    scene.updateMatrixWorld(true); const mine = new Set(); for (const k of props) for (const p of k.parts) p.traverse(o => mine.add(o)); this.scene = scene; this.known = new Set(props.map(k => k.solid)); this.seen = 0; this.next = 0; this.all = []; this.was = new Map(solids.map(s => [s, [s.x, s.z, s.top]]));
    for (const top of scene.children) top.traverse(o => { if (!o.isMesh || mine.has(o) || !fits(o.material)) return; const g = o.geometry; if (!g.attributes.position || !g.attributes.normal) return; g.boundingSphere || g.computeBoundingSphere(); const land = top.userData.land, inst = o.isInstancedMesh, r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (!land && !inst && r > 24 && !g.userData.runs) return; /* the ground, and what stands on the horizon */ if (!land && inst && o.count > 400) return; // reeds and flowers have their own way of being cut
      this.all.push({ o, top, land, inst, m: o.matrixWorld.clone(), c: inst ? null : g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), r, list: null }); });
  }
  /** The shapes in one mesh, and where in the world each of them is. */
  read(e) {
    if (e.list) return e.list; const g = e.o.geometry, P = g.attributes.position.array, ix = g.index?.array, v = V(), l = e.list = [];
    if (e.inst) { g.boundingBox || g.computeBoundingBox(); const m = new T.Matrix4(); for (let i = 0; i < e.o.count; i++) { e.o.getMatrixAt(i, m); const at = m.clone(), b = g.boundingBox.clone().applyMatrix4(m.premultiply(e.m)); if (!b.isEmpty() && b.max.y - b.min.y > .01) l.push({ e, i, at, b }); } return l; }
    for (const t of shells(g)) { const b = new T.Box3(); for (const i of t) for (let k = 0; k < 3; k++) { const j = (ix ? ix[i * 3 + k] : i * 3 + k) * 3; b.expandByPoint(v.set(P[j], P[j + 1], P[j + 2]).applyMatrix4(e.m)); } l.push({ e, t, b }); } return l;
  }
  /** A little at a time, before anybody asks: the shapes of the land he is in. */
  idle(p) { if (this.next++ % 5) return; const e = this.all.find(e => !e.list && e.land && Math.hypot(p.x - e.land.x, p.z - e.land.z) < e.land.r + 30); if (e) this.read(e); }
  still(e) { if (!e.o.parent || !e.o.visible) return false; const a = e.o.matrixWorld.elements, b = e.m.elements; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > .002) return false; return true; } // what moves by itself is let alone
  whole(q) { if (q.gone || !this.still(q.e)) return false; if (q.i === undefined) return true; const m = new T.Matrix4(); q.e.o.getMatrixAt(q.i, m); return m.equals(q.at); }
  /** Can this be broken at all? */
  open(s) { if (s.firm || s.strike || s.titan || s.loose || s.moves || !(s.top < 1e3) || s.top < -50 || s.r > MOST || this.known.has(s)) return false; const w = this.was.get(s); return !!w && w[0] === s.x && w[1] === s.z && w[2] === s.top; }
  near(x, z, r) { const l = []; for (const e of this.all) if (e.inst ? !e.land || Math.hypot(e.land.x - x, e.land.z - z) < e.land.r + 20 : Math.hypot(e.c.x - x, e.c.z - z) < e.r + r) for (const q of this.read(e)) if (q.b.min.x < x + r && q.b.max.x > x - r && q.b.min.z < z + r && q.b.max.z > z - r) l.push(q); return l; }
  /** Lift what belongs to this out of the melt. Returns the thing it has become, or null. */
  wake(s) {
    const r = s.r; let ring = solids.filter(o => o === s || (this.open(o) && Math.hypot(o.x - s.x, o.z - s.z) < Math.max(o.r, r) * .55)), R = Math.max(...ring.map(o => o.r)), top = Math.max(...ring.map(o => o.top)); const core = ring.find(o => o.r === R), ground = height(s.x, s.z), low = Math.min(...ring.map(o => o.base ?? ground)), all = this.near(core.x, core.z, R + 6).filter(q => this.whole(q)), c = V(), z = V();
    let take = all.filter(q => { q.b.getCenter(c); q.b.getSize(z); return Math.hypot(c.x - core.x, c.z - core.z) < R * 1.12 + .35 && Math.max(z.x, z.z) < R * 3 + 1.4 && c.y > low - 1.6 && c.y < top + 1.5 + R && q.b.max.y > ground + .12; });
    const tall = () => Math.max(...take.map(q => q.b.max.y)) - Math.min(...take.map(q => Math.max(q.b.min.y, ground))), row = () => { const box = take.reduce((a, q) => a.union(q.b), new T.Box3()); return box; };
    if (!take.length || tall() < Math.min(.5, (top - low) * .4)) { /* a wall, or a rail: one long thing with many round ones in it */
      const one = all.filter(q => { q.b.getSize(z); return Math.max(z.x, z.z) < 14 && z.y > .25 && q.b.min.x < s.x + .25 && q.b.max.x > s.x - .25 && q.b.min.z < s.z + .25 && q.b.max.z > s.z - .25 && q.b.max.y > low + .2 && q.b.min.y < top + .3; }).sort((a, b) => a.b.getSize(z).length() - b.b.getSize(c).length())[0]; if (!one) { s.firm = true; return null; }
      const b = one.b.clone().expandByScalar(.3); take = all.filter(q => q === one || (b.containsBox(q.b))); ring = solids.filter(o => o === s || (this.open(o) && o.x > b.min.x && o.x < b.max.x && o.z > b.min.z && o.z < b.max.z && o.top < one.b.max.y + 1.2 && o.top > one.b.min.y)); }
    const box = row(), spread = Math.max(...ring.map(o => Math.hypot(o.x - core.x, o.z - core.z))) > R * .6, root = take[0].e.land ? take[0].e.top : this.scene, g = new T.Group(); root.add(g); for (const q of take) this.lift(q, g); g.updateMatrixWorld(true);
    let main = null, most = 0; g.children.forEach(o => { const n = o.geometry.attributes.position.count; if (n > most) { most = n; main = o; } }); const cap = mat(main.material.color.clone().lerp(new T.Color(0xf0c795), .45).getHex()), old = ring.map(o => [o, o.top, o.lid]), y0 = Math.max(ground, low), H = Math.max(box.max.y, y0 + .5);
    const on = [...decks, ...pads].filter(d => !d.moves && d.top > y0 + .3 && d.top < H + 1 && Math.max(d.w ?? 0, d.d ?? 0) < R * 2.6 + 2 && d.x > box.min.x - .4 && d.x < box.max.x + .4 && d.z > box.min.z - .4 && d.z < box.max.z + .4).map(d => [d, d.top]); // the floors that stood on it go when it goes
    let now = H; const solid = { x: core.x, z: core.z, r: R, ...(core.prof ? { prof: core.prof, y: core.y, s: core.s } : {}), get top() { return now; }, set top(v) { now = v; for (const [o, t] of old) o.top = v >= H ? t : Math.min(t, v); for (const [d, t] of on) d.top = v >= H || v >= t - .25 ? t : -99; }, get lid() { return undefined; }, set lid(v) { for (const [o, , l] of old) o.lid = v === undefined || now >= H ? l : Math.min(v, o.r); } };
    const big = !spread && R > 1.2, k = { x: core.x, z: core.z, y: y0, top: H, r: big ? R : Math.min(R, 1.2), parts: [g], solid, cap, ...(big ? { big: true } : {}), ...(spread ? { feet: ring.map(o => ({ x: o.x, z: o.z })) } : {}), ...(H - y0 < 1.15 ? { hard: true } : {}), found: true };
    this.known.add(solid); for (const o of ring) this.known.add(o); props.push(k); return k;
  }
  /** Out of the great mesh, into one of its own for each colour. */
  lift(q, g) {
    q.gone = true; const o = q.e.o, G = o.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, C = G.attributes.color, ix = G.index?.array, by = new Map(), put = (m, geo, at) => { const n = new T.Mesh(geo, m); n.matrixAutoUpdate = false; n.matrix.copy(at); n.castShadow = o.castShadow; n.receiveShadow = o.receiveShadow; g.add(n); }, base = plain(o.material), at = q.i === undefined ? q.e.m : q.e.m.clone().multiply(q.at), tint = q.i !== undefined && o.instanceColor ? new T.Color().fromArray(o.instanceColor.array, q.i * 3) : null;
    const tris = q.t ?? { length: (ix ? ix.length : P.length / 3) / 3, all: true }; for (let i = 0; i < tris.length; i++) { const t = tris.all ? i : tris[i], a = ix ? ix[t * 3] : t * 3; let m = base; if ((C && o.material.vertexColors) || tint) { const c = o.material.color, r = C && o.material.vertexColors ? [C.getX(a), C.getY(a), C.getZ(a)] : [1, 1, 1]; m = toned(r[0] * c.r * (tint?.r ?? 1), r[1] * c.g * (tint?.g ?? 1), r[2] * c.b * (tint?.b ?? 1)); } let l = by.get(m); if (!l) by.set(m, l = { p: [], n: [] }); for (let k = 0; k < 3; k++) { const j = (ix ? ix[t * 3 + k] : t * 3 + k) * 3; l.p.push(P[j], P[j + 1], P[j + 2]); l.n.push(N[j], N[j + 1], N[j + 2]); } }
    for (const [m, l] of by) { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(l.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(l.n, 3)); put(m, b, at); }
    if (q.i !== undefined) { o.setMatrixAt(q.i, new T.Matrix4().makeScale(0, 0, 0)); o.instanceMatrix.needsUpdate = true; return; }
    if (q.e.list.length === 1) { o.layers.disable(0); o.userData.far = false; return; } /* it stays where it was, unseen: its land may still be holding on to it */ if (!q.e.own) { q.e.own = true; const s = G.userData.shells; o.geometry = G.clone(); o.geometry.userData = { ...G.userData, shells: s }; } // others may be using the same one
    const A = o.geometry; if (ix) { const I = A.index; for (const t of q.t) I.array[t * 3 + 1] = I.array[t * 3 + 2] = I.array[t * 3]; I.needsUpdate = true; } else { const p = A.attributes.position; let lo = 1e9, hi = 0; for (const t of q.t) { const j = t * 9; for (let k = 3; k < 9; k++) p.array[j + k] = p.array[j + k % 3]; if (j < lo) lo = j; if (j + 9 > hi) hi = j + 9; } p.addUpdateRange(lo, hi - lo); p.needsUpdate = true; }
  }
}
