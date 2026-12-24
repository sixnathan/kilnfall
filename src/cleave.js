import * as T from 'three';
import { V, clamp, mat, rnd } from './util.js';
import { height } from './land.js';

/* Cutting things in two. slice() really divides the triangles along the plane the blade moved in and closes both ends,
   so whatever is cut comes apart exactly where the sword went. What is cut off then topples or tumbles. */

const UP = V(0, 1, 0), q = new T.Quaternion(), nm = new T.Matrix3();
/** Things that can be cut: { x, z, y, top, r, parts, solid, cap, hard }. places.js fills this in. */
export const props = [];

/** Divide everything in `parts` by the plane through P with normal N. Returns [in front, behind], each a list of pieces in world space. */
export function slice(parts, P, N, cap) {
  const sides = [[], []], u = V(1, 0, 0); if (Math.abs(N.x) > .8) u.set(0, 0, 1); u.cross(N).normalize(); const w = N.clone().cross(u);
  for (const root of parts) { root.updateWorldMatrix(true, true); root.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.whole) { const c = new T.Box3().setFromObject(o).getCenter(V()); sides[c.sub(P).dot(N) > 0 ? 0 : 1].push({ whole: o }); return; }
    const g = o.geometry, A = g.attributes.position, B = g.attributes.normal, ix = g.index, n = ix ? ix.count : A.count, out = [{ p: [], n: [] }, { p: [], n: [] }], rim = []; nm.getNormalMatrix(o.matrixWorld);
    const put = (s, ...vs) => vs.forEach(v => { out[s].p.push(v.p.x, v.p.y, v.p.z); out[s].n.push(v.n.x, v.n.y, v.n.z); }), mid = (a, b) => { const t = a.d / (a.d - b.d); return { p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize() }; };
    for (let i = 0; i < n; i += 3) {
      const v = [0, 1, 2].map(j => { const k = ix ? ix.getX(i + j) : i + j, p = V().fromBufferAttribute(A, k).applyMatrix4(o.matrixWorld); return { p, n: V().fromBufferAttribute(B, k).applyMatrix3(nm).normalize(), d: p.clone().sub(P).dot(N) }; }), s = v.map(a => a.d > 0 ? 0 : 1);
      if (s[0] === s[1] && s[1] === s[2]) { put(s[0], ...v); continue; }
      const l = s[0] === s[1] ? 2 : s[0] === s[2] ? 1 : 0, a = v[l], b = v[(l + 1) % 3], c = v[(l + 2) % 3], ab = mid(a, b), ac = mid(a, c); // one corner stands alone on its side
      put(s[l], a, ab, ac); put(1 - s[l], ab, b, c, ab, c, ac); rim.push(ab.p, ac.p);
    }
    out.forEach((k, s) => k.p.length && sides[s].push({ ...k, m: o.material }));
    if (rim.length > 5) { // the freshly cut face
      const c = rim.reduce((a, b) => a.add(b), V()).divideScalar(rim.length), r = rim.map(p => { const d = p.clone().sub(c); return { p, a: Math.atan2(d.dot(w), d.dot(u)) }; }).sort((a, b) => a.a - b.a), f = [[], []];
      r.forEach((a, i) => { const b = r[(i + 1) % r.length].p; f[1].push(...c.toArray(), ...a.p.toArray(), ...b.toArray()); f[0].push(...c.toArray(), ...b.toArray(), ...a.p.toArray()); });
      f.forEach((p, s) => { const d = N.clone().multiplyScalar(s ? 1 : -1), k = []; for (let i = 0; i < p.length; i += 3) k.push(d.x, d.y, d.z); sides[s].push({ p, n: k, m: cap }); });
    }
  }); }
  return sides;
}
/** Make one object out of pieces, turning about O. */
function solidify(pieces, O) {
  const g = new T.Group(), pts = []; g.position.copy(O); g.userData.own = [];
  for (const k of pieces) {
    if (k.whole) { const o = new T.Mesh(k.whole.geometry, k.whole.material); k.whole.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.position.sub(O); o.castShadow = true; o.userData.whole = true; g.add(o); continue; }
    for (let i = 0; i < k.p.length; i += 3) { k.p[i] -= O.x; k.p[i + 1] -= O.y; k.p[i + 2] -= O.z; }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(k.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(k.n, 3)); const o = new T.Mesh(b, k.m); o.castShadow = o.receiveShadow = true; g.add(o); g.userData.own.push(b);
    const step = Math.max(1, Math.floor(k.p.length / 3 / 14)) * 3; for (let i = 0; i < k.p.length; i += step) pts.push(V(k.p[i], k.p[i + 1], k.p[i + 2]));
  }
  return { g, pts };
}
const centre = pieces => { const b = new T.Box3(), v = V(); for (const k of pieces) if (k.p) for (let i = 0; i < k.p.length; i += 3) b.expandByPoint(v.set(k.p[i], k.p[i + 1], k.p[i + 2])); return b.isEmpty() ? null : b.getCenter(V()); };

export class Cleaver {
  constructor(scene) { this.scene = scene; this.loose = []; }
  drop(g) { this.scene.remove(g); g.userData.own.forEach(b => b.dispose()); }
  /** Pieces that fly: thrown at v, turning at w. */
  toss(pieces, v, w) { const c = centre(pieces); if (!c) return; const { g, pts } = solidify(pieces, c); this.scene.add(g); this.loose.push({ g, pts, v, w, t: 0, hits: 0 }); }
  /** Cut something clean in two and let both halves go. */
  halves(parts, P, N, dir, cap, power = 1) {
    if (N.y < 0) N = N.clone().negate(); const [a, b] = slice(parts, P, N, cap), side = V(N.x, 0, N.z), spin = V(dir.z, 0, -dir.x);
    this.toss(a, dir.clone().multiplyScalar(3.2 * power).addScaledVector(side, 2.4 * power).add(V(0, 2.6 * power, 0)), spin.clone().multiplyScalar(2.6).add(V(0, rnd(-1, 1), 0)));
    this.toss(b, dir.clone().multiplyScalar(-.5 * power).addScaledVector(side, -2 * power), spin.multiplyScalar(-.8));
  }
  /** The blade meets something that stands: tree, pillar, pole or boulder. */
  cut(k, at, N, dir, now) {
    if (N.y < 0) N = N.clone().negate(); k.back = now + 40; k.first ??= { parts: k.parts, top: k.top, solidTop: k.solid.top };
    if (k.hard) { const P = V(k.x, (k.y + k.top) / 2, k.z); this.halves(k.parts, P, N, dir, k.cap, .8); k.parts.forEach(o => o.visible = false); k.parts = []; k.top = -99; k.solid.top = -99; return; }
    if (N.y < .6) { N = V(N.x, 0, N.z).normalize().multiplyScalar(.8); N.y = .6; } // tall things are always cut across, however steep the stroke
    const y = clamp(at, k.y + .45, k.top - .3), P = V(k.x, y, k.z), [a, b] = slice(k.parts, P, N, k.cap); k.parts.forEach(o => k.first.parts.includes(o) ? o.visible = false : this.drop(o));
    const low = solidify(b, V()); this.scene.add(low.g); k.parts = [low.g]; const tall = k.top - y; k.top = y; k.solid.top = y;
    if (tall < 1.3) return this.toss(a, dir.clone().multiplyScalar(3.5).add(V(0, 2.5, 0)), V(dir.z, 0, -dir.x).multiplyScalar(3));
    const O = P.clone().addScaledVector(dir, k.r * .8), { g, pts } = solidify(a, O); this.scene.add(g); this.loose.push({ g, pts: pts.filter(p => p.y > .7), axis: V(dir.z, 0, -dir.x), dir, a: 0, av: .75, tall, t: 0, hits: 0, r: k.r });
  }
  update(dt, now, hero, G) {
    for (const k of props) if (k.first && now > k.back && Math.hypot(k.x - hero.x, k.z - hero.z) > 12) { k.parts.forEach(o => this.drop(o)); k.parts = k.first.parts; k.parts.forEach(o => o.visible = true); k.top = k.first.top; k.solid.top = k.first.solidTop; k.first = null; }
    const p = V(); this.loose = this.loose.filter(b => {
      b.t += dt; if (b.t > 7) { b.g.position.y -= dt * 1.1; if (b.t > 9.5) { this.drop(b.g); return false; } return true; } // in the end the sand takes it
      if (b.still) return true;
      if (b.axis) { // felled: it turns over the edge of its stump, slowly and then all at once
        b.av += 15 / Math.max(1.6, b.tall) * Math.sin(b.a + .14) * dt; b.a += b.av * dt; b.g.quaternion.setFromAxisAngle(b.axis, b.a); let deep = 0, far = null;
        for (const k of b.pts) { p.copy(k).applyQuaternion(b.g.quaternion).add(b.g.position); const d = height(p.x, p.z) - p.y; if (d > deep) { deep = d; far = p.clone(); } }
        if (far && b.av > 0) { if (!b.hits++) G.felled(b.g.position, b.dir, b.tall, far); b.a -= b.av * dt; b.av *= -.16; if (Math.abs(b.av) < .12) b.still = true; } else if (b.a > 2.4) b.still = true;
        return true;
      }
      b.v.y -= 22 * dt; b.g.position.addScaledVector(b.v, dt); const s = b.w.length(); if (s > .001) b.g.quaternion.premultiply(q.setFromAxisAngle(p.copy(b.w).divideScalar(s), s * dt));
      let deep = 0, low = null; for (const k of b.pts) { p.copy(k).applyQuaternion(b.g.quaternion); const d = height(p.x + b.g.position.x, p.z + b.g.position.z) - p.y - b.g.position.y; if (d > deep) { deep = d; low = p.clone(); } }
      if (low) { b.g.position.y += deep; if (b.v.y < -3) { if (b.hits++ < 2) G.thump(b.g.position, -b.v.y); b.v.y *= -.22; } else b.v.y = Math.max(0, b.v.y); const e = Math.exp(-7 * dt); b.v.x *= e; b.v.z *= e; b.w.multiplyScalar(Math.exp(-3.5 * dt)).addScaledVector(low.cross(UP), 13 * dt); if (b.t > 2.5 && b.w.length() < .25) b.still = true; } // its weight rolls it over whatever corner it stands on
      return true;
    });
  }
}
export const RAW = { wood: mat(0xf0c795), clay: mat(0xe58a5c), ember: mat(0xff9a4a, { emissive: 0xc24a12, emissiveIntensity: .8 }) };
