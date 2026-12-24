import * as T from 'three';
import { V, C, mat, mesh, soft, veil, leafGap, closed, rnd } from './util.js';
import { height, solids, decks, POND } from './land.js';
import { props, RAW } from './cleave.js';

/* The landmarks. Each is a few big plain shapes that can be told apart from across the basin, and each is for moving on. */

const rock = mat(0xb9604f), cap = mat(0xe2a07c), pale = mat(0xe9c7a0), brick = mat(0xb04a4a), bark = mat(0x5a3350), leaf = mat(0x2f8f8c), leaf2 = mat(0x44a894), bloom = mat(0xf0a8ac, { emissive: 0x6b2f3c }), bloom2 = mat(0xffd0c4, { emissive: 0x6b3a3c });
[leaf, leaf2, bloom, bloom2].forEach(m => veil(m, leafGap)); veil(bark, .4);
const crowns = [], glazed = mat(0x44a894);

/** A round block to stand on: sides of one colour, top of another. */
function block(scene, x, z, r, top, side = rock, lid = cap, n = 14) {
  const foot = height(x, z) - 1.2, h = top - foot; mesh(new T.CylinderGeometry(r * .97, r * 1.05, h - .16, n), side, x, foot + h / 2 - .08, z, scene); mesh(new T.CylinderGeometry(r, r, .18, n), lid, x, top - .09, z, scene);
  solids.push({ x, z, r, top, climb: true });
}
function deck(scene, x, z, w, d, top) { mesh(new T.BoxGeometry(w, .5, d), pale, x, top - .25, z, scene); mesh(new T.BoxGeometry(w, .22, d * .3), brick, x, top - .6, z, scene); decks.push({ x, z, w, d, top }); }
export function tree(scene, x, z, y, s, a = leaf, b = leaf2) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = rnd(6); scene.add(g);
  soft(new T.CylinderGeometry(.17, .36, 4, 9).translate(0, 1.8, 0), bark, 0, 0, 0, g).rotation.z = .06; const crown = new T.Group(); crown.position.y = 3.6; g.add(crown);
  for (const [px, py, pz, r, m] of [[0, 1.2, 0, 1.75, a], [1.35, .75, .4, 1.15, a], [-1.2, .85, -.5, 1.25, a], [.2, 2.3, .1, 1.1, b]]) soft(new T.IcosahedronGeometry(r, 2).scale(1, .78, 1), m, px, py, pz, crown);
  const solid = { x, z, r: .4 * s, top: y + 6.65 * s, lid: .85 * s, climb: true }; solids.push(solid); props.push({ x, z, y, top: y + 3.7 * s, r: .32 * s, parts: [g], solid, cap: RAW.wood, leaf: a.color.getHex() }); crowns.push({ o: crown, p: x + z });
}

function courtyard(scene) { // the round floor in the middle, where most fights start
  const flat = (a, b, m, y) => { const o = new T.Mesh((a ? new T.RingGeometry(a, b, 40) : new T.CircleGeometry(b, 40)).rotateX(-Math.PI / 2), m); o.position.y = y; o.receiveShadow = true; scene.add(o); };
  flat(0, 5.4, mat(0xd99a7e), .02); flat(4.5, 4.9, mat(0xb8655a), .035); flat(1.5, 1.8, mat(0xb8655a), .035);
}
function pond(scene, uniforms) {
  const m = new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec3 w;varying float d;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 v=viewMatrix*p;d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `varying vec3 w;varying float d;uniform float time;uniform vec3 hero;void main(){vec2 q=w.xz-vec2(${POND.x}.,${POND.z}.);float r=length(q);
      vec3 c=mix(vec3(.035,.2,.23),vec3(.07,.36,.35),smoothstep(3.,8.5,r));
      float s=sin(w.z*2.6+sin(w.x*.7+time*.6)*1.3+time*.5)*sin(w.x*.9-time*.35);c=mix(c,vec3(.2,.52,.47),step(.86,s)*.6);
      float h=length(w.xz-hero.xz),near=smoothstep(2.6,.4,h)*smoothstep(1.2,.2,abs(hero.y-w.y));c=mix(c,vec3(.45,.75,.68),step(.72,sin(h*9.-time*9.))*near*.6);
      c=mix(c,vec3(.913,.323,.202),smoothstep(32.,105.,d));gl_FragColor=vec4(c,1.);}` });
  const o = new T.Mesh(new T.CircleGeometry(POND.r + .8, 48).rotateX(-Math.PI / 2), m); o.position.set(POND.x, POND.water, POND.z); scene.add(o);
  const at = (a, r) => [POND.x + Math.sin(a) * r, POND.z + Math.cos(a) * r], top = POND.water + .35;
  [[2.6, 6.9, .95], [2.75, 4.4, .85], [5.6, 6.9, .95], [5.45, 4.4, .85], [4.1, 5.6, 1.1], [1.1, 5.4, 1.1]].forEach(([a, r, s], i) => block(scene, ...at(a, r), s, top + (i > 3 ? .5 : 0), brick, pale, 12)); // dishes to hop across on
  block(scene, POND.x, POND.z, 2.3, top + .3, rock, cap, 14); tree(scene, POND.x - .7, POND.z + .6, top + .2, 1.05, bloom, bloom2);
  const n = 34, petals = new T.InstancedMesh(new T.PlaneGeometry(.13, .1), new T.MeshBasicMaterial({ color: 0xf5b5a6, side: T.DoubleSide }), n), seeds = Array.from({ length: n }, () => [rnd(1), rnd(6.28), rnd(.4, 2.6), rnd(.06, .11)]), k = new T.Object3D(); petals.frustumCulled = false; scene.add(petals);
  return t => { seeds.forEach(([u, a, r, v], i) => { const f = (u + t * v) % 1; k.position.set(POND.x + Math.sin(a) * r + f * 3.5 + Math.sin(t * 1.4 + a) * .4, POND.water + .04 + 5.4 * (1 - f), POND.z + Math.cos(a) * r + Math.cos(t * 1.1 + a) * .4); k.rotation.set(t * 1.7 + a, a, t + a); k.scale.setScalar(Math.min(1, f * 8, (1 - f) * 8)); k.updateMatrix(); petals.setMatrixAt(i, k.matrix); }); petals.instanceMatrix.needsUpdate = true; };
}
function steps(scene) { // the stepped rock: one leap to each ledge, and the whole basin to look at from the top
  const x = 24, z = -7, y = height(x, z); block(scene, x - 7.2, z + 2.6, 1.5, y + 1); block(scene, x, z, 6, y + 1.9); block(scene, x + 1.4, z - 1, 4, y + 3.7); block(scene, x + 2.2, z - 1.6, 2.3, y + 5.5);
  block(scene, x + 1, z + 7.4, 1.3, y + 1); tree(scene, x - 3.4, z + 3, y + 1.8, .72); tree(scene, x + 2.9, z - 2.3, y + 5.4, .62);
}
function bridge(scene) { // a waterway that has lost most of its spans; run it and leap the gaps
  const z = -25, xs = [-15, -9, -3, 3, 9], y = Math.max(...xs.map(x => height(x, z))) + 3.5;
  xs.forEach(x => { mesh(new T.CylinderGeometry(.85, 1.1, y - height(x, z) + .7, 10), brick, x, (y + height(x, z)) / 2 - .85, z, scene); solids.push({ x, z, r: .95, top: y - .5 }); });
  deck(scene, -12, z, 8, 2.4, y); deck(scene, -2.6, z, 4.2, 2.4, y); deck(scene, 6.2, z, 8, 2.4, y);
  block(scene, -18.6, z + .4, 1.3, y - 1.7, brick, pale, 10); block(scene, -20.6, z + 2.4, 1.2, y - 2.8, brick, pale, 10); block(scene, 12.6, z + .6, 1.3, y - 1.7, brick, pale, 10); block(scene, 14.4, z + 2.7, 1.2, y - 2.8, brick, pale, 10);
}
function ribs(scene) { // what is left of a pot as big as a house; a tunnel to run through
  const a = .75; for (let i = 0; i < 5; i++) { const x = 18 + Math.sin(a) * (i - 2) * 2.7, z = 24 + Math.cos(a) * (i - 2) * 2.7, R = [3.1, 3.8, 4.1, 3.8, 3][i], y = height(x, z) - .3;
    const o = soft(new T.TorusGeometry(R, .34, 7, 22, Math.PI * (i === 3 ? .68 : 1)), i % 2 ? pale : brick, x, y, z, scene); o.rotation.y = a; for (const s of i === 3 ? [1] : [1, -1]) solids.push({ x: x + Math.cos(a) * R * s, z: z - Math.sin(a) * R * s, r: .4 }); }
}
function giant(scene) { // far off, over the dunes: the great kiln, still smoking
  const m = mat(0x8d4350), g = new T.Group(); g.position.set(-62, 2, -74); g.scale.setScalar(5.2); scene.add(g);
  mesh(new T.LatheGeometry([[2.9, 0], [3, 1], [2.3, 2.6], [1.2, 3.7], [.9, 4.6], [.8, 6.4], [1.05, 6.5], [1.05, 6.9], [.6, 6.9]].map(p => new T.Vector2(...p)), 12), m, 0, 0, 0, g).castShadow = false;
  const puffs = Array.from({ length: 9 }, () => { const o = new T.Mesh(new T.IcosahedronGeometry(1, 2), mat(0xc98a86)); scene.add(o); return o; });
  return t => puffs.forEach((o, i) => { const f = (i / 9 + t * .018) % 1; o.position.set(-62 + f * f * 34, 38 + f * 26, -74 + Math.sin(i * 2 + f * 5) * 1.5); o.scale.setScalar((1.6 + f * 6) * Math.min(1, f * 8, (1 - f) * 3)); });
}
const SHAPES = [[[.22, 0], [.42, .3], [.4, .62], [.2, .84], [.27, .96], [.16, .96]], [[.26, 0], [.5, .22], [.52, .46], [.34, .62], [.38, .7], [.26, .7]], [[.18, 0], [.32, .3], [.34, .8], [.15, 1.15], [.2, 1.3], [.1, 1.3]]];
export const pots = []; // to be broken. They are back when nobody is looking
function pot(scene, x, z, s, i) {
  const y = height(x, z), col = [0xb04a4a, 0xe9c7a0, 0x3c9a94][i % 3], o = new T.Group(); o.position.set(x, y - .04, z); o.rotation.y = i; o.scale.setScalar(s); scene.add(o);
  mesh(new T.LatheGeometry(closed(SHAPES[i % 3]), 9), [brick, pale, glazed][i % 3], 0, 0, 0, o);
  const solid = { x, z, r: .42 * s, top: y + [.96, .7, 1.3][i % 3] * s }; solids.push(solid); pots.push({ x, y, z, r: .45 * s, o, col, solid, top: solid.top, gone: 0 });
}
function stones(scene) { // a broken ring round the courtyard, and boulders half sunk in the sand
  [[.5, 3.2], [.95, 1.1], [1.75, 3.8], [2.35, .9], [3.95, 2.6], [4.5, 1.2], [5.1, 3.9], [5.75, 1.7]].forEach(([a, h], i) => { const x = Math.sin(a) * 9.6, z = Math.cos(a) * 9.6, y = height(x, z), parts = []; mesh(new T.CylinderGeometry(.62, .7, .4, 10), pale, x, y + .1, z, scene); parts.push(mesh(new T.CylinderGeometry(.46, .54, h, 9), i % 2 ? pale : brick, x, y + h / 2, z, scene)); if (h > 3) parts.push(mesh(new T.CylinderGeometry(.66, .5, .35, 10), pale, x, y + h, z, scene)); const top = y + h + (h > 3 ? .17 : 0), solid = { x, z, r: h > 3 ? .62 : .56, top, climb: true }; solids.push(solid); props.push({ x, z, y, top, r: .5, parts, solid, cap: RAW.clay }); });
  const g = new T.IcosahedronGeometry(1, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 + Math.sin(q.getX(i) * 5 + q.getZ(i) * 3) * .1; q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); }
  [[13, 9, 1.1], [14.4, 10, .6], [-12, -8, 1.3], [-10.4, -7.4, .6], [30, 7, 1.4], [28.5, 8.4, .8], [-31, -9, 1.5], [5, 31, 1.2], [6.8, 31.6, .7], [-24, 12, 1], [16, -34, 1.6], [18, -33, .9], [-37, 5, 1.3], [38, -8, 1.5], [-6, 16, .7], [-20, -34, 1.4]].forEach(([x, z, s], i) => { const o = mesh(g.clone(), i % 3 ? rock : cap, x, height(x, z) + s * .3, z, scene); o.scale.set(s * 1.15, s * .8, s); o.rotation.y = i * 1.7; const y = height(x, z), solid = { x, z, r: s, top: y + s * 1.02, climb: true }; solids.push(solid); props.push({ x, z, y, top: solid.top, r: s, parts: [o], solid, cap: RAW.clay, hard: true }); });
}
function banners(scene, uniforms) { // tall cloths beside the paths; they show which way the wind is going
  const cloth = [C.scarf, 0x3c9a94].map(col => { const m = mat(col, { side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x;transformed.z+=sin(q*3.4-time*4.+modelMatrix[3].x)*.2*q;transformed.y-=q*q*.1;'); }; return m; });
  [[4.2, 12.6], [-7.5, 11.2], [12.2, 1.6], [12.6, -5.4], [-7.6, -12.2], [-4.4, -18.8], [14.6, 15.6], [-21, 15]].forEach(([x, z], i) => { const y = height(x, z), h = 4.6 - i % 3 * .5; const parts = [mesh(new T.CylinderGeometry(.05, .08, h, 6), bark, x, y + h / 2, z, scene), mesh(new T.IcosahedronGeometry(.11, 0), pale, x, y + h, z, scene)]; const o = new T.Mesh(new T.PlaneGeometry(1.7, 1.05, 10, 1).translate(.85, 0, 0), cloth[i % 2]); o.position.set(x, y + h - .7, z); o.rotation.y = 2.8; o.castShadow = true; scene.add(o); o.userData.whole = true; parts.push(o); const solid = { x, z, r: .12 }; solids.push(solid); props.push({ x, z, y, top: y + h, r: .1, parts, solid, cap: RAW.wood }); });
}
function birds(scene) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, .5, 0, 0, -.35, 1.3, 0, -.25, 0, 0, .5, -1.3, 0, -.25, 0, 0, -.35], 3)); const m = new T.MeshBasicMaterial({ color: 0x4a2b4a, side: T.DoubleSide }), all = Array.from({ length: 7 }, () => { const o = new T.Mesh(g.clone(), m); scene.add(o); return o; });
  return t => all.forEach((o, i) => { const a = t * .11 + i * .13 + (i > 3 ? 2.6 : 0), r = 34 + i % 3 * 3, q = o.geometry.attributes.position, up = Math.sin(t * 5 + i * 1.7) * .5 * (Math.sin(t * .5 + i) > -.2 ? 1 : .15); o.position.set(Math.sin(a) * r, 17 + i % 4 + Math.sin(t * .4 + i) * 1.2, Math.cos(a) * r); o.rotation.set(0, a + Math.PI / 2, -.25); q.setY(2, up); q.setY(4, up); q.needsUpdate = true; });
}
export function places(scene, uniforms) {
  courtyard(scene); const a = pond(scene, uniforms); steps(scene); bridge(scene); ribs(scene); const b = giant(scene), d = birds(scene); stones(scene); banners(scene, uniforms);
  [[4, -7], [5, -7.8], [4.7, -6.2], [-4.4, -7.2], [-5.2, -8], [11, 5.4], [11.8, 6.2], [-9.6, 5], [-10.6, 5.8], [-10.4, 4.4], [15.4, 20], [20.6, 28], [22, 27], [-12.2, 14.6], [-13.4, 14], [-24, -17], [-23.2, -18.2], [22, -24], [23.4, -23.6], [16, -11.8], [15.4, -2.4], [30.4, 12.4], [-31, 13], [-30.4, 14.2], [2, 34], [6, 35], [-7, -28.4], [1, -28]].forEach(([x, z], i) => pot(scene, x, z, .8 + i * 7 % 5 * .11, i));
  [[-9, -15, .9], [12, -14, 1.1], [-23, -5, 1.2], [-30, 2, .85], [8, 24, .8], [30, 25, 1.15], [-26, 33, 1], [35, 0, .9], [-5, -36, 1.1], [-34, -13, 1]].forEach(([x, z, s]) => tree(scene, x, z, height(x, z) - .1, s));
  return t => { a(t); b(t); d(t); for (const { o, p } of crowns) { o.rotation.z = Math.sin(t * .8 + p) * .03; o.rotation.x = Math.sin(t * .63 + p * 2) * .025; } };
}
