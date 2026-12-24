import * as T from 'three';
import { V, clamp } from './util.js';

/* One skin drawn along a line of joints. Separate balls and sticks show a seam at every joint; a tube run through the
   same joints on a smooth curve bends the way an animal does. Used for the body, each leg and the tail. */

const a = V(), b = V(), c = V(), n = V(), side = V(), up = V(), tan = V(), prev = V(), q = new T.Quaternion();

/** A smooth curve through all the given points, evenly read at u in 0..1. Works on vectors. */
export function along(points, u, out) {
  const m = points.length - 1, f = clamp(u) * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, t2 = t * t, t3 = t2 * t;
  const p1 = points[i], p2 = points[i + 1], p0 = points[Math.max(0, i - 1)], p3 = points[Math.min(m, i + 2)];
  for (const k of ['x', 'y', 'z']) out[k] = .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
  return out;
}
/** The same for plain numbers, but never overshooting, so a thin place between two thick ones stays thin. */
export function between(values, u) {
  const m = values.length - 1, f = clamp(u) * m, i = Math.min(m - 1, Math.floor(f)), t = f - i;
  return values[i] + (values[i + 1] - values[i]) * t * t * (3 - 2 * t);
}

export class Skin {
  /** colour(u, angle) gives each vertex its colour once, when the skin is made. */
  constructor(parent, material, rings, sides, colour) {
    this.rings = rings; this.sides = sides;
    const g = this.g = new T.BufferGeometry(), count = rings * sides, ix = [], cols = new Float32Array(count * 3);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(count * 3), 3));
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      colour(i / (rings - 1), j / sides * Math.PI * 2).toArray(cols, (i * sides + j) * 3);
      if (i < rings - 1) { const k = (j + 1) % sides, p = i * sides + j, r = i * sides + k; ix.push(p, p + sides, r, r, p + sides, r + sides); }
    }
    g.setAttribute('color', new T.BufferAttribute(cols, 3)); g.setIndex(ix);
    this.mesh = new T.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  /** points: joints from one end to the other. wide, tall: half-widths at each joint. top: which way is up at the start. */
  lay(points, wide, tall, top) {
    const { rings, sides } = this, P = this.g.attributes.position, N = this.g.attributes.normal;
    for (let i = 0; i < rings; i++) {
      const u = i / (rings - 1), e = .5 / (rings - 1); along(points, u, a); along(points, Math.min(1, u + e), b); along(points, Math.max(0, u - e), c); tan.subVectors(b, c).normalize();
      // carry the "up" of the last ring along the curve, so the skin never twists on itself
      if (!i) up.copy(top); else up.applyQuaternion(q.setFromUnitVectors(prev, tan));
      up.addScaledVector(tan, -up.dot(tan)).normalize(); side.crossVectors(up, tan).normalize(); prev.copy(tan);
      const w = between(wide, u), h = between(tall, u), taper = (between(wide, Math.min(1, u + e)) - between(wide, Math.max(0, u - e))) / Math.max(1e-4, b.distanceTo(c));
      for (let j = 0; j < sides; j++) {
        const t = j / sides * Math.PI * 2, s = Math.sin(t), k = Math.cos(t), at = i * sides + j;
        P.setXYZ(at, a.x + side.x * s * w + up.x * k * h, a.y + side.y * s * w + up.y * k * h, a.z + side.z * s * w + up.z * k * h);
        n.copy(side).multiplyScalar(s / Math.max(w, .01)).addScaledVector(up, k / Math.max(h, .01)).normalize().addScaledVector(tan, -taper).normalize(); N.setXYZ(at, n.x, n.y, n.z);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}
