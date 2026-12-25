import * as T from 'three';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
/** Direction from yaw (0 = ahead, + = the character's left) and pitch. Pitch past 90 degrees goes over the head. */
export const dir = (yaw, pitch, out = V()) =>
  out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

export const C = { ink: 0x3a2348, coral: 0xe8705a, apricot: 0xffb45e, bone: 0xfff0d9, glaze: 0x54d0c0,
  deep: 0x1f6f7a, clay: 0xc9563f, clayDark: 0x8d3a45, coat: 0x2c4a86, scarf: 0xffd23f, skin: 0xb9714e, ember: 0xff7a2a };

// A face turned away from the sun is simply in shade. Asking the shadow map about it only gives scratchy patterns.
{ const k = 'lights_fragment_begin', a = 'getShadow( directionalShadowMap[ i ]'; if (!T.ShaderChunk[k].includes(a)) console.warn('shadow patch no longer fits this three.js'); T.ShaderChunk[k] = T.ShaderChunk[k].replace(a, 'step( .1, dot( geometryNormal, directLight.direction ) ) * ' + a); }
/** Close a turned shape: a flat base, and a mouth with a floor inside, so that no pot can be seen through. */
export const closed = (pts, deep = .12) => { const [r, y] = pts[0], [R, Y] = pts[pts.length - 1]; return [...(r ? [[0, y]] : []), ...pts, ...(R ? [[R * .92, Y - deep], [0, Y - deep]] : [])].map(p => new T.Vector2(...p)); };

const steps = new T.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, T.RedFormat);
steps.minFilter = steps.magFilter = T.NearestFilter; steps.needsUpdate = true;
export const mat = (color, o = {}) => new T.MeshToonMaterial({ color, gradientMap: steps, ...o });

/** Where the knight is, as the camera sees it. main.js keeps this up to date. */
export const seen = { value: V(0, 0, -9) }, leafGap = { value: -.6 }; // on top of a tree the leaves underfoot stay
/** Never hide the knight: whatever this is put on opens a round window where it comes between the camera and the knight.
    `gap` is how much nearer than the knight a thing must be, so that what stands beside it stays whole. */
export function veil(m, gap = 0) {
  m.onBeforeCompile = s => { s.uniforms.seen = seen; s.uniforms.gap = gap.value === undefined ? { value: gap } : gap;
    s.vertexShader = 'varying vec3 vPeek;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPeek=mvPosition.xyz;');
    s.fragmentShader = 'varying vec3 vPeek;uniform vec3 seen;uniform float gap;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nfloat along=dot(vPeek,seen)/dot(seen,seen);if(along<1.-gap/length(seen)&&(length(vPeek)<1.4||(length(vPeek-seen*along)<1.5*along&&vPeek.y>(seen.y-.75)*along)))discard;'); };
  return m;
}

/** Un-share the corners so that every face takes the light as one flat facet. */
export function facet(g) { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }
export function mesh(g, m, x = 0, y = 0, z = 0, parent) {
  const o = new T.Mesh(facet(g), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
  parent?.add(o); return o;
}
/** The same, left smooth: for soft things, which would flicker if every facet caught the light on its own. */
export function soft(g, m, x = 0, y = 0, z = 0, parent) { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent?.add(o); return o; }
/** A critically damped spring: starts gently, arrives gently, never overshoots. s = { x, v }. */
export function spring(s, goal, w, dt) { const d = s.x - goal, e = Math.exp(-w * dt), j = (s.v + w * d) * dt; s.v = (s.v - w * j) * e; s.x = goal + (d + j) * e; return s.x; }
const UP = V(0, 1, 0), d = V();
/** Lay a unit-long mesh between two points. */
export function stretch(m, a, b) {
  d.subVectors(b, a); const l = d.length() || 1e-4;
  m.position.addVectors(a, b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.y = l;
}
const ax = V(), pl = V();
/** Two-bone IK. Returns the elbow, and pulls an unreachable target back within reach. */
export function elbow(s, t, a, b, pole, out) {
  ax.subVectors(t, s); let l = ax.length() || 1e-4; ax.divideScalar(l);
  if (l > a + b - .01) { l = a + b - .01; t.copy(s).addScaledVector(ax, l); }
  const k = clamp((a * a - b * b + l * l) / (2 * l), -a, a);
  pl.copy(pole).addScaledVector(ax, -pole.dot(ax)).normalize();
  return out.copy(s).addScaledVector(ax, k).addScaledVector(pl, Math.sqrt(Math.max(0, a * a - k * k)));
}
