import * as T from 'three';
import { V, C, mat, mesh, soft, veil, leafGap, closed, rnd } from './util.js';
import { height, solids, decks, POND, SITES } from './land.js';
import { props, RAW } from './cleave.js';

/* The landmarks. Each is a few big plain shapes that can be told apart from across the basin, and each is for moving on. */

const rock = mat(0xb9604f), cap = mat(0xe2a07c), pale = mat(0xe9c7a0), brick = mat(0xb04a4a), bark = mat(0x5a3350), leaf = mat(0x2f8f8c), leaf2 = mat(0x44a894), bloom = mat(0xf0a8ac, { emissive: 0x6b2f3c }), bloom2 = mat(0xffd0c4, { emissive: 0x6b3a3c });
[leaf, leaf2, bloom, bloom2].forEach(m => veil(m, leafGap)); veil(bark, .4);
const crowns = [], glazed = mat(0x44a894); [rock, cap, pale, brick, glazed].forEach(m => veil(m, 1.6)); // the camera looks through these too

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
  const { x, z } = SITES.steps, y = height(x, z); block(scene, x - 7.2, z + 2.6, 1.5, y + 1); block(scene, x, z, 6, y + 1.9); block(scene, x + 1.4, z - 1, 4, y + 3.7); block(scene, x + 2.2, z - 1.6, 2.3, y + 5.5);
  block(scene, x + 1, z + 7.4, 1.3, y + 1); tree(scene, x - 3.4, z + 3, y + 1.8, .72); tree(scene, x + 2.9, z - 2.3, y + 5.4, .62);
}
function bridge(scene) { // a waterway that has lost most of its spans; run it and leap the gaps
  const X = SITES.bridge.x + 3, z = SITES.bridge.z, xs = [-15, -9, -3, 3, 9].map(x => x + X), y = Math.max(...xs.map(x => height(x, z))) + 3.5;
  xs.forEach(x => { mesh(new T.CylinderGeometry(.85, 1.1, y - height(x, z) + .7, 10), brick, x, (y + height(x, z)) / 2 - .85, z, scene); solids.push({ x, z, r: .95, top: y - .5 }); });
  deck(scene, X - 12, z, 8, 2.4, y); deck(scene, X - 2.6, z, 4.2, 2.4, y); deck(scene, X + 6.2, z, 8, 2.4, y);
  block(scene, X - 18.6, z + .4, 1.3, y - 1.7, brick, pale, 10); block(scene, X - 20.6, z + 2.4, 1.2, y - 2.8, brick, pale, 10); block(scene, X + 12.6, z + .6, 1.3, y - 1.7, brick, pale, 10); block(scene, X + 14.4, z + 2.7, 1.2, y - 2.8, brick, pale, 10);
}
function ribs(scene) { // what is left of a pot as big as a house; a tunnel to run through
  const a = .75; for (let i = 0; i < 5; i++) { const x = SITES.ribs.x + Math.sin(a) * (i - 2) * 2.7, z = SITES.ribs.z + Math.cos(a) * (i - 2) * 2.7, R = [3.1, 3.8, 4.1, 3.8, 3][i], y = height(x, z) - .3;
    const o = soft(new T.TorusGeometry(R, .34, 7, 22, Math.PI * (i === 3 ? .68 : 1)), i % 2 ? pale : brick, x, y, z, scene); o.rotation.y = a; const feet = (i === 3 ? [1] : [1, -1]).map(s => ({ x: x + Math.cos(a) * R * s, z: z - Math.sin(a) * R * s, r: .4 })); solids.push(...feet);
    props.push({ x, z, y, top: y + R + .34, r: .4, parts: [o], feet, fall: V(Math.sin(a), 0, Math.cos(a)), cap: RAW.clay, solid: { get top() { return feet[0].top; }, set top(v) { feet.forEach(f => f.top = v); } } }); } // both legs go together
}
function giant(scene) { // far off, over the dunes: the great kiln, still smoking
  const m = mat(0x8d4350), g = new T.Group(); g.position.set(-116, 3, -112); g.scale.setScalar(7.5); scene.add(g);
  mesh(new T.LatheGeometry([[2.9, 0], [3, 1], [2.3, 2.6], [1.2, 3.7], [.9, 4.6], [.8, 6.4], [1.05, 6.5], [1.05, 6.9], [.6, 6.9]].map(p => new T.Vector2(...p)), 12), m, 0, 0, 0, g).castShadow = false;
  const puffs = Array.from({ length: 9 }, () => { const o = new T.Mesh(new T.IcosahedronGeometry(1, 2), mat(0xc98a86)); scene.add(o); return o; });
  return t => puffs.forEach((o, i) => { const f = (i / 9 + t * .018) % 1; o.position.set(-116 + f * f * 48, 55 + f * 36, -112 + Math.sin(i * 2 + f * 5) * 1.5); o.scale.setScalar((2.4 + f * 9) * Math.min(1, f * 8, (1 - f) * 3)); });
}
const SHAPES = [[[.22, 0], [.42, .3], [.4, .62], [.2, .84], [.27, .96], [.16, .96]], [[.26, 0], [.5, .22], [.52, .46], [.34, .62], [.38, .7], [.26, .7]], [[.18, 0], [.32, .3], [.34, .8], [.15, 1.15], [.2, 1.3], [.1, 1.3]]];
const out = ([x, z, ...a]) => { const r = Math.hypot(x, z), k = r < 15 ? 1 : 2.35; return [x * k, z * k, ...a]; }, clear = (x, z, m) => !solids.some(s => Math.hypot(s.x - x, s.z - z) < Math.min(s.r, 9) + m) && Math.hypot(x - POND.x, z - POND.z) > POND.r + m;
export const pots = []; // to be broken. They are back when nobody is looking
function pot(scene, x, z, s, i) {
  const y = height(x, z), col = [0xb04a4a, 0xe9c7a0, 0x3c9a94][i % 3], o = new T.Group(); o.position.set(x, y - .04, z); o.rotation.y = i; o.scale.setScalar(s); scene.add(o);
  mesh(new T.LatheGeometry(closed(SHAPES[i % 3]), 9), [brick, pale, glazed][i % 3], 0, 0, 0, o);
  const solid = { x, z, r: .42 * s, top: y + [.96, .7, 1.3][i % 3] * s }; solids.push(solid); pots.push({ x, y, z, r: .45 * s, o, col, solid, top: solid.top, gone: 0 });
}
function stones(scene) { // a broken ring round the courtyard, and boulders half sunk in the sand
  [[.5, 3.2], [.95, 1.1], [1.75, 3.8], [2.35, .9], [3.95, 2.6], [4.5, 1.2], [5.1, 3.9], [5.75, 1.7]].forEach(([a, h], i) => { const x = Math.sin(a) * 9.6, z = Math.cos(a) * 9.6, y = height(x, z), parts = []; mesh(new T.CylinderGeometry(.62, .7, .4, 10), pale, x, y + .1, z, scene); parts.push(mesh(new T.CylinderGeometry(.46, .54, h, 9), i % 2 ? pale : brick, x, y + h / 2, z, scene)); if (h > 3) parts.push(mesh(new T.CylinderGeometry(.66, .5, .35, 10), pale, x, y + h, z, scene)); const top = y + h + (h > 3 ? .17 : 0), solid = { x, z, r: h > 3 ? .62 : .56, top, climb: true }; solids.push(solid); props.push({ x, z, y, top, r: .5, parts, solid, cap: RAW.clay }); });
  const g = new T.IcosahedronGeometry(1, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 + Math.sin(q.getX(i) * 5 + q.getZ(i) * 3) * .1; q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); }
  [[13, 9, 1.1], [14.4, 10, .6], [-12, -8, 1.3], [-10.4, -7.4, .6], [30, 7, 1.4], [28.5, 8.4, .8], [-31, -9, 1.5], [5, 31, 1.2], [6.8, 31.6, .7], [-24, 12, 1], [16, -34, 1.6], [18, -33, .9], [-37, 5, 1.3], [38, -8, 1.5], [-6, 16, .7], [-20, -34, 1.4], ...wild(44, 3, 1.7)].map(out).forEach(([x, z, s], i) => { if (!clear(x, z, s + .8)) return; const o = mesh(g.clone(), i % 3 ? rock : cap, x, height(x, z) + s * .3, z, scene); o.scale.set(s * 1.15, s * .8, s); o.rotation.y = i * 1.7; const y = height(x, z), solid = { x, z, r: s, top: y + s * 1.02, climb: true }; solids.push(solid); props.push({ x, z, y, top: solid.top, r: s, parts: [o], solid, cap: RAW.clay, hard: true }); });
}
function banners(scene, uniforms) { // tall cloths beside the paths; they show which way the wind is going
  const cloth = [C.scarf, 0x3c9a94].map(col => { const m = mat(col, { side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x;transformed.z+=sin(q*3.4-time*4.+modelMatrix[3].x)*.2*q;transformed.y-=q*q*.1;'); }; return m; });
  [[4.2, 12.6], [-7.5, 11.2], [12.2, 1.6], [12.6, -5.4], [-7.6, -12.2], [-4.4, -18.8], [14.6, 15.6], [-21, 15], [70, 30], [66, -40], [-30, -50], [-60, 26], [14, -78], [20, 70], [-62, -34], [84, 40]].forEach(([x, z], i) => { const y = height(x, z), h = 4.6 - i % 3 * .5; const parts = [mesh(new T.CylinderGeometry(.05, .08, h, 6), bark, x, y + h / 2, z, scene), mesh(new T.IcosahedronGeometry(.11, 0), pale, x, y + h, z, scene)]; const o = new T.Mesh(new T.PlaneGeometry(1.7, 1.05, 10, 1).translate(.85, 0, 0), cloth[i % 2]); o.position.set(x, y + h - .7, z); o.rotation.y = 2.8; o.castShadow = true; scene.add(o); o.userData.whole = true; parts.push(o); const solid = { x, z, r: .12 }; solids.push(solid); props.push({ x, z, y, top: y + h, r: .1, parts, solid, cap: RAW.wood }); });
}
/** `n` spots strewn over the whole basin, the same every time: [x, z, size], as `out` wants them. */
const wild = (n, seed, big) => Array.from({ length: n }, (_, i) => { const q = k => { const v = Math.sin((i + 1) * 12.9898 * k + seed * 78.233) * 43758.5453; return v - Math.floor(v); }, a = i * 2.39996 + seed, r = 16 + Math.sqrt((i + q(1) * .8) / n) * 29; return [Math.sin(a) * r, Math.cos(a) * r, .6 + q(2) * big]; });
/** Things that glow at night. */
export const lamps = [];
const lamp = (g, x, y, z, parent) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: C.ink })); m.position.set(x, y, z); parent.add(m); lamps.push(m); return m; };
/** Great turntables that carry whoever stands on them. */
export const spins = [];
const lathe = (pts, n = 12) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
const steel = mat(0x8d97b0), gold = mat(0xf2c14e), stone = mat(0x8a5a72); [steel, gold, stone].forEach(m => veil(m, 1.6));

function spire(scene) { // a watchtower with its stair on the outside. Walk up it: the top looks over everything
  const { x, z, y } = SITES.spire, n = 46, rise = .33, R = 4.35, H = n * rise + .1; mesh(new T.CylinderGeometry(3.1, 3.7, H + 1, 12), brick, x, y + H / 2 - .5, z, scene); mesh(new T.CylinderGeometry(3.5, 3.2, .5, 12), pale, x, y + H - .25, z, scene); solids.push({ x, z, r: 3.45, top: y + H, climb: true });
  for (let i = 0; i < n; i++) { const a = i * .235, sx = x + Math.sin(a) * R, sz = z + Math.cos(a) * R, top = y + (i + 1) * rise; mesh(new T.CylinderGeometry(1.15, .8, .42, 7), i % 2 ? pale : cap, sx, top - .21, sz, scene); solids.push({ x: sx, z: sz, r: 1.1, top, base: i ? top - .5 : -99 }); }
  for (let i = 0; i < 4; i++) { const a = i * 1.55 + .5; lamp(new T.BoxGeometry(.5, 1, .3), x + Math.sin(a) * 3.35, y + 3 + i * 3.2, z + Math.cos(a) * 3.35, scene).rotation.y = a; }
  const a0 = n * .235; for (let i = 0; i < 9; i++) { const a = a0 + .55 + i * .6; if (i < 8) mesh(new T.BoxGeometry(.9, i % 3 === 1 ? 1.5 : .8, .45), brick, x + Math.sin(a) * 3.1, y + H + .3, z + Math.cos(a) * 3.1, scene).rotation.y = a; } // broken battlements
}
function idol(scene) { // the first of the tomcats, in stone, as tall as a tower. Its eyes open at night
  const { x, z, y } = SITES.idol, g = new T.Group(); g.position.set(x, y, z); scene.add(g); block(scene, x, z, 8.6, y + 1.1, stone, pale, 16);
  mesh(lathe([[0, 1], [5, 1], [5.2, 2.6], [4.4, 5], [3.1, 8.2], [2.5, 9.6], [0, 9.6]], 14), stone, 0, 0, 0, g); mesh(new T.IcosahedronGeometry(3, 1).scale(1.1, .9, 1), stone, 0, 11.6, .3, g); for (const k of [-1, 1]) { mesh(new T.ConeGeometry(1.15, 2.9, 4).scale(1, 1, .6), stone, k * 1.75, 14.6, 0, g).rotation.z = -k * .22; mesh(new T.IcosahedronGeometry(1.05, 1).scale(1.1, .8, .8), stone, k * .62, 10.8, 3, g); lamp(new T.IcosahedronGeometry(.52, 1).scale(1.2, .7, .5), k * 1.2, 12.1, 2.9, g).rotation.z = k * .25;
    mesh(new T.CylinderGeometry(.95, 1.15, 6.4, 8), stone, k * 1.7, 4.2, 3.7, g).rotation.x = -.12; mesh(new T.IcosahedronGeometry(1.3, 1).scale(1, .65, 1.3), stone, k * 1.7, 1.6, 4.9, g); mesh(new T.IcosahedronGeometry(2.4, 1).scale(.8, .95, 1.15), stone, k * 3.5, 2.6, .7, g); solids.push({ x: x + k * 1.7, z: z + 4.6, r: 1.25, top: y + 2.4, climb: true }); }
  mesh(lathe([[2.55, 9], [2.9, 9.2], [2.9, 9.8], [2.5, 10]], 12), gold, 0, 0, 0, g); const tail = mesh(new T.TorusGeometry(6, .75, 7, 22, 3.6), stone, 0, 1.6, 0, g); tail.rotation.set(Math.PI / 2, 0, -.6); const w = sword(6.6); w.position.set(0, 7.4, 6.6); w.rotation.x = Math.PI; g.add(w); solids.push({ x, z: z + 6.6, r: .6, top: y + 8.9 });
  solids.push({ x, z, r: 5.1, y, s: 1, prof: [[5, 0], [5.2, 2.6], [4.4, 5], [3.1, 8.2], [2.6, 9.6], [3.1, 11.6], [1.7, 14.2]], top: y + 14.2, lid: 1.7, climb: true });
}
/** A sword of any size, pointing up, from the middle of its guard. */
function sword(l) { const g = new T.Group(), w = l * .085; mesh(new T.CylinderGeometry(w * .72, w, l * .9, 4).scale(1, 1, .28), steel, 0, l * .45, 0, g); mesh(new T.ConeGeometry(w * .72, l * .1, 4).scale(1, 1, .28), steel, 0, l * .95, 0, g); mesh(new T.BoxGeometry(l * .27, l * .04, l * .05), gold, 0, 0, 0, g); mesh(new T.CylinderGeometry(l * .018, l * .02, l * .2, 7), bark, 0, -l * .11, 0, g); mesh(new T.IcosahedronGeometry(l * .034, 0), gold, 0, -l * .22, 0, g); return g; }
function swords(scene) { // somebody lost a war here. They can all be cut down
  const { x: X, z: Z } = SITES.swords; for (let i = 0; i < 26; i++) { const a = i * 2.39996, d = i ? 3.6 + Math.sqrt(i) * 3.1 : 0, x = X + Math.sin(a) * d, z = Z + Math.cos(a) * d, l = i ? 2.1 + (i * 7 % 5) * .55 + (i % 6 === 0 ? 3.4 : 0) : 14, y = height(x, z), g = sword(l), deep = l * .3; g.position.set(x, y + l - deep, z); g.rotation.set(Math.PI + Math.sin(i * 3) * .14, 0, Math.cos(i * 5) * .14); g.rotation.y = i * 1.3; scene.add(g); const top = y + l * 1.2 - deep, solid = { x, z, r: Math.max(.16, l * .075), top, climb: l > 5 }; solids.push(solid); props.push({ x, z, y, top, r: Math.max(.15, l * .07), parts: [g], solid, cap: RAW.clay }); }
}
function bell(scene) { // hit it
  const { x, z, y } = SITES.bell; for (const k of [-1, 1]) { mesh(new T.CylinderGeometry(1, 1.35, 9, 10), brick, x, y + 4.3, z + k * 5, scene); mesh(new T.CylinderGeometry(1.5, 1.6, .7, 10), pale, x, y + .3, z + k * 5, scene); solids.push({ x, z: z + k * 5, r: 1.2, top: y + 8.6, climb: true }); }
  deck(scene, x, z, 2.6, 14, y + 9.3); mesh(lathe([[0, .9], [1.8, 0], [2.3, .25], [.6, 1.5], [0, 2.1]], 4), cap, x, y + 9.2, z, scene).scale.set(.8, 1, 2.6);
  const g = new T.Group(); g.position.set(x, y + 8.6, z); scene.add(g); mesh(new T.CylinderGeometry(.13, .13, 2, 6), bark, 0, -.8, 0, g); mesh(lathe([[0, -6.6], [1.6, -6.9], [2.05, -7.1], [1.75, -6.2], [1.45, -4.4], [1.25, -2.9], [.7, -2], [0, -1.8]], 14), gold, 0, 0, 0, g); mesh(lathe([[1.62, -5.2], [1.75, -5.1], [1.75, -4.8], [1.55, -4.7]], 14), brick, 0, 0, 0, g); mesh(new T.IcosahedronGeometry(.45, 1), bark, 0, -7, 0, g);
  const s = { x, z, r: 1.7, top: y + 6.8, base: y + 1.5, strike(d) { s.a = d.x * .9; s.b = d.z * .9; } }; solids.push(s); let ax = 0, az = 0, vx = 0, vz = 0, was = 0; return t => { const dt = Math.min(.05, t - was); was = t; if (s.a !== undefined) { vx += s.a; vz += s.b; s.a = undefined; } vx += (-ax * 5 - vx * .22) * dt; vz += (-az * 5 - vz * .22) * dt; ax += vx * dt; az += vz * dt; g.rotation.set(-az, 0, ax); };
}
function wheel(scene) { // the wheel the golems were thrown on. It has never stopped turning, and it takes you with it
  const { x, z, y } = SITES.wheel, g = new T.Group(); g.position.set(x, y, z); scene.add(g); mesh(new T.CylinderGeometry(9, 9.3, .8, 28), cap, 0, .5, 0, g); mesh(new T.CylinderGeometry(9.35, 9.35, .3, 28), brick, 0, .4, 0, g); for (const r of [4.6, 6.4, 8.2]) { const o = new T.Mesh(new T.RingGeometry(r, r + .22, 40).rotateX(-Math.PI / 2), brick); o.position.y = .915; o.receiveShadow = true; g.add(o); }
  mesh(lathe([[0, .8], [2.4, .8], [3.1, 1.8], [3.2, 3.2], [2.5, 4.8], [1.6, 5.8], [1.9, 6.6], [2.1, 6.7], [1.7, 6.6], [1.3, 5.9], [0, 5.6]], 13), glazed, 0, 0, 0, g); mesh(new T.TorusGeometry(3.18, .16, 6, 26).rotateX(Math.PI / 2), pale, 0, 2.7, 0, g); for (let i = 0; i < 5; i++) { const a = i * 1.257, o = mesh(lathe(SHAPES[i % 3], 9), [brick, pale, glazed][i % 3], Math.sin(a) * 7.3, .9, Math.cos(a) * 7.3, g); o.scale.setScalar(1.2); }
  solids.push({ x, z, r: 9.1, top: y + .9, climb: true }, { x, z, r: 3.1, y, s: 1, prof: [[2.4, .8], [3.1, 1.8], [3.2, 3.2], [2.5, 4.8], [1.7, 5.8], [2, 6.6]], top: y + 6.6, lid: 2, climb: true }); const w = .16; spins.push({ x, z, r: 9.1, top: [y + .9, y + 6.6], w }); return t => { g.rotation.y = t * w; };
}
function mesas(scene) { // three flat-topped rocks with bridges slung between them, each higher than the last
  const { x, z } = SITES.mesas, ax = x - 9, az = z + 6, bx = x + 7, cz = z - 10, y = Math.max(height(ax, az), height(bx, az), height(bx, cz)); block(scene, ax, az, 5.2, y + 4.6); block(scene, bx, az, 5, y + 4.6); block(scene, bx - .6, az - .8, 3.2, y + 8); block(scene, bx, cz, 5.2, y + 8); block(scene, bx + .8, cz - .8, 2.9, y + 11.6);
  deck(scene, (ax + bx) / 2, az, 8.6, 2.2, y + 4.7); deck(scene, bx, (az + cz) / 2 - .6, 2.2, 9.6, y + 8.1); block(scene, ax - 6.6, az + 1, 1.7, y + 1.5); block(scene, ax - 4.6, az + 4, 1.6, y + 3); tree(scene, ax + 1, az + 2.6, y + 4.5, .8); tree(scene, bx + 2.8, cz + 2.6, y + 7.9, .7, bloom, bloom2); tree(scene, bx + 1.2, cz - 1.4, y + 11.5, .9);
}
function jars(scene) { // the potters' yard: rows of jars, some taller than a golem. Go on
  const { x: X, z: Z } = SITES.jars; for (let i = 0; i < 30; i++) { const c = i % 6, w = Math.floor(i / 6); if ((c === 2 || c === 3) && w === 2 || i * 7 % 11 === 0) continue; pot(scene, X + (c - 2.5) * 3.3 + Math.sin(i * 4) * .3, Z + (w - 2) * 3.6 + Math.cos(i * 7) * .3, 1.3 + (i * 5 % 7) * .24, i); }
  const g = new T.Group(), s = 7.4, y = SITES.jars.y; g.position.set(X, y - .1, Z); g.scale.setScalar(s); scene.add(g); mesh(lathe(closed(SHAPES[0]), 12), glazed, 0, 0, 0, g); mesh(new T.TorusGeometry(.425, .02, 6, 20).rotateX(Math.PI / 2), gold, 0, .42, 0, g); const solid = { x: X, z: Z, r: .43 * s, y: y - .1, s, prof: [[.24, 0], [.42, .3], [.4, .62], [.2, .84], [.27, .96]], top: y - .1 + .96 * s, lid: .27 * s, climb: true }; solids.push(solid); props.push({ x: X, z: Z, y, top: solid.top, r: .43 * s, parts: [g], solid, cap: RAW.clay, big: true });
}
function grove(scene) { // blossom, a ring of old trees, and a table in the middle for nobody
  const { x, z, y } = SITES.grove; block(scene, x, z, 1.9, y + .8, stone, pale, 9); for (let i = 0; i < 17; i++) { const a = i * 2.39996, d = 6.4 + Math.sqrt(i) * 2.9, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; tree(scene, px, pz, height(px, pz) - .1, 1 + i % 4 * .2, bloom, bloom2); } for (let i = 0; i < 6; i++) { const a = i * 1.047 + .3; lamp(new T.IcosahedronGeometry(.22, 1), x + Math.sin(a) * 4, y + 1.35, z + Math.cos(a) * 4, scene); mesh(new T.CylinderGeometry(.16, .24, 1.2, 6), stone, x + Math.sin(a) * 4, y + .5, z + Math.cos(a) * 4, scene); }
}
function mill(scene) { // four patched sails, still going round
  const { x, z, y } = SITES.mill, H = 10.5; mesh(lathe([[3.2, -.6], [2.9, 1], [2.1, 7], [1.9, H - 1.6], [2.3, H - 1.4], [2.3, H - 1.1], [0, H - 1.1]], 9), pale, x, y, z, scene); mesh(new T.ConeGeometry(2.5, 2.4, 9), brick, x, y + H + .1, z, scene); lamp(new T.BoxGeometry(.7, 1.1, .4), x, y + 5, z - 2.35, scene); mesh(new T.BoxGeometry(1.3, 2.2, .4), bark, x, y + 1, z - 2.85, scene);
  solids.push({ x, z, r: 3, y, s: 1, prof: [[3, 0], [2.9, 1], [2.1, 7], [2.2, H - 1.2], [1, H + .6]], top: y + H + .6, lid: 1, climb: true }); const g = new T.Group(); g.position.set(x, y + H - 2, z - 2.9); scene.add(g); mesh(new T.CylinderGeometry(.35, .35, 1.6, 8).rotateX(Math.PI / 2), bark, 0, 0, .4, g);
  for (let i = 0; i < 4; i++) { const a = new T.Group(); a.rotation.z = i * Math.PI / 2; g.add(a); mesh(new T.BoxGeometry(.2, 6.6, .18), bark, 0, 3.4, 0, a); mesh(new T.BoxGeometry(1.5, i === 2 ? 3 : 4.9, .07), [cap, brick, pale, glazed][i], .85, i === 2 ? 3.1 : 4, .02, a); } return t => { g.rotation.z = t * .45; };
}
export function places(scene, uniforms) {
  courtyard(scene); const a = pond(scene, uniforms); steps(scene); bridge(scene); ribs(scene); const live = [spire, idol, bell, swords, wheel, mesas, jars, grove, mill].map(f => f(scene)).filter(Boolean), b = giant(scene); stones(scene); banners(scene, uniforms);
  [[4, -7], [5, -7.8], [4.7, -6.2], [-4.4, -7.2], [-5.2, -8], [11, 5.4], [11.8, 6.2], [-9.6, 5], [-10.6, 5.8], [-10.4, 4.4], [15.4, 20], [20.6, 28], [22, 27], [-12.2, 14.6], [-13.4, 14], [-24, -17], [-23.2, -18.2], [22, -24], [23.4, -23.6], [16, -11.8], [15.4, -2.4], [30.4, 12.4], [-31, 13], [-30.4, 14.2], [2, 34], [6, 35], [-7, -28.4], [1, -28]].map(out).forEach(([x, z], i) => { const s = .8 + i * 7 % 5 * .11; if (clear(x, z, s * .5)) pot(scene, x, z, s, i); });
  [[-9, -15, .9], [12, -14, 1.1], [-23, -5, 1.2], [-30, 2, .85], [8, 24, .8], [30, 25, 1.15], [-26, 33, 1], [35, 0, .9], [-5, -36, 1.1], [-34, -13, 1], ...wild(46, 8, .5)].map(out).forEach(([x, z, s]) => { if (clear(x, z, 3.2)) tree(scene, x, z, height(x, z) - .1, s); });
  return t => { a(t); b(t); for (const f of live) f(t); for (const { o, p } of crowns) { o.rotation.z = Math.sin(t * .8 + p) * .03; o.rotation.x = Math.sin(t * .63 + p * 2) * .025; } };
}
