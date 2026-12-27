import * as T from 'three';
import { V, C, mat, mesh, soft, veil, facet, closed, clamp, lerp, smooth, rnd, weld } from './util.js';
import { LANDS, height, solids, decks, waters, floor, OUTER, share } from './land.js';
import { block, deck, join, fuse, tree, pot, lamp, pots } from './places.js';
import { props, RAW } from './cleave.js';
import { landAt } from './lands/index.js';
import { drafts, pads, lines, uses } from './ways.js';
/** The running game, for things that lands do while it runs: game.G. */
export const game = { G: null };

/* The lands beyond the dunes are built here, each into a group of its own that is put out when it is far away. K is all a land gets to build with; its places are given
   from its own middle, in metres, and turned into places in the world here. */
export const spots = { packs: [], golems: [], beasts: [], arms: [] };
const cloths = new Map();
export function raise(scene, uniforms, own) {
  const live = [];
  for (const l of LANDS) {
    const g = new T.Group(); g.userData.land = l; scene.add(g); let seed = l.i * 977 + 13; const rand = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const v = seed / 2147483647; return b === undefined ? v * a : a + v * (b - a); }, from = { s: solids.length, w: waters.length }, X = x => l.x + x, Z = z => l.z + z, y = (x, z) => height(X(x), Z(z)), skins = new Map(), ticks = [];
    const K = { T, V, C, mat, mesh, soft, veil, facet, closed, clamp, lerp, smooth, rand, weld, join, RAW, uniforms, g, land: l, y,
      /** One material for each colour, and the camera sees through it when it is in the way. */
      skin: (c, o) => { const k = c + JSON.stringify(o || 0); if (!skins.has(k)) skins.set(k, veil(mat(c, o), 1)); return skins.get(k); },
      /** A piece of scenery: geometry, colour (or material), place, turn. Its height is above the ground there unless `abs`. */
      put: (geo, c, x, h, z, o = {}) => { const m = mesh(geo, typeof c === 'number' ? K.skin(c) : c, X(x), o.abs ?? y(x, z) + h, Z(z), g); if (o.turn) m.rotation.y = o.turn; if (o.tip) m.rotation.set(o.tip[0], o.tip[1], o.tip[2]); if (o.size) m.scale.setScalar(o.size); return m; },
      /** Several pieces that belong together: returns a group standing on the ground, to put children in with K.mesh(geo, material, x, y, z, group). */
      group: (x, z, turn = 0, h = 0) => { const o = new T.Group(); o.position.set(X(x), y(x, z) + h, Z(z)); o.rotation.y = turn; o.userData.still = true; g.add(o); return o; },
      /** Something that moves by itself: it is left alone by whatever melts the rest together. */
      moving: (x, z, turn = 0, h = 0) => { const o = K.group(x, z, turn, h); o.userData.still = false; return o; },
      /** Something round in the way, `tall` high. climb: he can climb it. lid: how wide the top is to stand on. */
      solid: (x, z, r, tall, o = {}) => { const s = { x: X(x), z: Z(z), r, top: (o.abs ?? y(x, z)) + tall, ...(o.climb ? { climb: true } : {}), ...(o.lid !== undefined ? { lid: o.lid } : {}), ...(o.base !== undefined ? { base: (o.abs ?? y(x, z)) + o.base } : {}) }; solids.push(s); return s; },
      /** A wall between two spots, as a row of round things. */
      wall: (x1, z1, x2, z2, r, tall, o) => { const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (r * 1.3))); for (let i = 0; i <= n; i++) K.solid(lerp(x1, x2, i / n), lerp(z1, z2, i / n), r, tall, o); },
      /** Something the blade can cut in two: the pieces that make it, and its solid. cap: the colour inside. hard: takes a heavy. */
      cut: (parts, x, z, r, tall, o = {}) => { for (const p of parts) if (p.parent !== g && !p.isMesh) g.add(p); const solid = o.solid || K.solid(x, z, r * 1.15, tall, { climb: o.climb }); props.push({ x: X(x), z: Z(z), y: y(x, z), top: y(x, z) + tall, r, parts, solid, cap: o.cap || RAW.wood, ...(o.hard ? { hard: true } : {}), ...(o.leaf !== undefined ? { leaf: o.leaf } : {}) }); },
      block: (x, z, r, tall, side, lid, n) => block(g, X(x), Z(z), r, y(x, z) + tall, side && K.skin(side), lid && K.skin(lid), n),
      /** A flat floor to stand on, w wide (x) and d deep (z), its top `tall` above the ground at that spot. Always square to the world. You can pass under it. */
      deck: (x, z, w, d, tall, c = 0x9a6a4a, o = {}) => { const top = o.abs !== undefined ? o.abs : y(x, z) + tall; mesh(new T.BoxGeometry(w, o.thick || .3, d), K.skin(c), X(x), top - (o.thick || .3) / 2, Z(z), g); decks.push({ x: X(x), z: Z(z), w, d, top }); return top; },
      tree: (x, z, s, a, b) => tree(g, X(x), Z(z), y(x, z) - .1, s, a && K.skin(a), b && K.skin(b)),
      pot: (x, z, s = 1, i = 0) => pot(g, X(x), Z(z), s, i),
      /** Something that glows at night: geometry, place above the ground or inside a group. */
      lamp: (geo, x, h, z, parent) => parent ? lamp(geo, x, h, z, parent) : lamp(geo, X(x), y(x, z) + h, Z(z), g),
      kiln: (x, z, s) => own.kiln(g, X(x), Z(z), s),
      /** Round water. level: how far its face is below (-) or above the ground of the land's middle. */
      water: (x, z, r, level, c = [.07, .36, .35], o = {}) => { const top = l.y + level; waters.push({ x: X(x), z: Z(z), r: r - .3, top: top + .02, ice: o.ice }); const m = new T.ShaderMaterial({ uniforms: { ...uniforms, tone: { value: new T.Color(...c) }, still: { value: o.still ?? 1 } }, vertexShader: 'varying vec3 w;varying float d;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 v=viewMatrix*p;d=-v.z;gl_Position=projectionMatrix*v;}', fragmentShader: `varying vec3 w;varying float d;uniform float time,night,still;uniform vec3 hero,haze,low,high,sunC,to,tone;void main(){vec3 c=tone;float s=sin(w.z*2.6+sin(w.x*.7+time*.6)*1.3+time*.5)*sin(w.x*.9-time*.35);c=mix(c,tone*1.9+.04,step(.86,s)*.5*still);float h=length(w.xz-hero.xz),near=smoothstep(2.6,.4,h)*smoothstep(1.2,.2,abs(hero.y-w.y));c=mix(c,tone*1.6+.25,step(.72,sin(h*9.-time*9.))*near*.6);c*=mix(1.,.38,night);vec3 e=normalize(w-cameraPosition);float sheen=pow(1.-abs(e.y),3.);c=mix(c,mix(high,low,sheen),.14+.55*sheen);vec3 b=reflect(e,normalize(vec3(sin(w.x*3.+time)*.05*still,1.,cos(w.z*4.-time*1.3)*.05*still)));c+=sunC*smoothstep(.985,.99,dot(b,to))*.7;c=mix(c,haze,smoothstep(38.,185.,d));gl_FragColor=vec4(c,1.);}` }); const o2 = new T.Mesh(new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2), m); o2.position.set(X(x), top, Z(z)); g.add(o2); return o2; },
      /** Cloth that waves: w long, h high, hung at its left edge. */
      cloth: (w, h, c, parent, x, y_, z, turn = 0) => { let m = cloths.get(c); if (!m) { m = mat(c, { side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x;transformed.z+=sin(q*3.4-time*4.+modelMatrix[3].x)*.14*q;'); }; m.customProgramCacheKey = () => 'cloth'; cloths.set(c, m); } const o = new T.Mesh(new T.PlaneGeometry(w, h, 8, 1).translate(w / 2, 0, 0), m); o.position.set(x, y_, z); o.rotation.y = turn; o.castShadow = true; (parent || g).add(o); o.userData.whole = true; return o; },
      /** Many of one thing in one draw: geometry, colour, list of [x, z, size, turn, height above ground]. */
      many: (geo, c, list) => { const m = new T.InstancedMesh(facet(geo), typeof c === 'number' ? K.skin(c) : c, list.length), o = new T.Object3D(); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; list.forEach(([x, z, s = 1, a = 0, h = 0], i) => { o.position.set(X(x), y(x, z) + h, Z(z)); o.scale.setScalar(s); o.rotation.y = a; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); g.add(m); return m; },
      /** Warm air that carries him up, `tall` metres high; v: how fast. It is drawn as well. */
      draft: (x, z, r, tall, v = 9, o = {}) => { const base = y(x, z), d = { x: X(x), z: Z(z), r, top: base + tall, v, base: base + (o.from ?? -1) }; drafts.push(d); if (!o.hidden) { const n = Math.round(6 + r * 4), m = new T.InstancedMesh(new T.PlaneGeometry(.07, 1.5), new T.MeshBasicMaterial({ color: o.color ?? 0xfff0d9, transparent: true, opacity: .4, side: T.DoubleSide, depthWrite: false }), n), q = new T.Object3D(), s = Array.from({ length: n }, () => [rand(6.28), Math.sqrt(rand()) * r * .9, rand(), rand(.7, 1.3)]); m.frustumCulled = false; g.add(m); ticks.push(t => { s.forEach(([a, l, p, k], i) => { const u = (p + t * v * .5 / tall * k) % 1, b = a + u * 2; q.position.set(d.x + Math.sin(b) * l, d.base + 1 + u * tall, d.z + Math.cos(b) * l); q.rotation.y = b; q.scale.set(1, Math.min(1, u * 6, (1 - u) * 6), 1); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.instanceMatrix.needsUpdate = true; }); } return d; },
      /** Something springy: whoever lands on it (or walks on) is thrown up at v (9 is his own jump, 16 is very high). h: how high its top is above the ground; it does not make the thing itself. */
      pad: (x, z, r, v, h = 0, o = {}) => { const p = { x: X(x), z: Z(z), r, v, top: (o.abs ?? y(x, z)) + h, dx: o.dx, dz: o.dz, on: o.on }; pads.push(p); return p; },
      /** A rope to slide down, from (x1, z1) h1 above the ground there, to (x2, z2). He jumps at it to catch it. The rope is drawn; the posts are yours. */
      line: (x1, z1, h1, x2, z2, h2, sag = 1) => { const l = { a: V(X(x1), y(x1, z1) + h1, Z(z1)), b: V(X(x2), y(x2, z2) + h2, Z(z2)), sag }; lines.push(l); const c = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return V(lerp(l.a.x, l.b.x, u), lerp(l.a.y, l.b.y, u) - sag * 4 * u * (1 - u), lerp(l.a.z, l.b.z, u)); }); mesh(new T.TubeGeometry(new T.CatmullRomCurve3(c), 24, .045, 4), K.skin(0x5a3a35), 0, 0, 0, g); return l; },
      /** fn(hero, G) when he presses the grab key within r of it. Return false for "nothing happened". */
      use: (x, z, r, fn, h) => { const u = { x: X(x), z: Z(z), r, fn, ...(h !== undefined ? { y: y(x, z) + h } : {}) }; uses.push(u); return u; },
      /** Something that answers when it is struck: round, r wide, from `base` to `tall` above the ground. fn(dir, move, G). bell: true also rings like the great bell. */
      gong: (x, z, r, base, tall, fn, o = {}) => { const s = K.solid(x, z, r, tall, { base }); s.strike = fn; s.bell = !!o.bell; return s; },
      /** The running game, once it runs (use it inside ticks and answers, not while building): G.hero, G.sound(name), G.dust(p, n), G.spark(p), G.puff(p), G.burst(p, n, colours), G.ringAt(p, r), G.quake(n), G.drop(p, { arm }), G.beast(kind, x, z), G.golems, G.now, G.night, G.load. World places, not land ones. */
      get game() { return game.G; }, X, Z, solids, decks, props,
      /** Is there room for something of radius r? */
      free: (x, z, r) => Math.hypot(x, z) < l.r - 4 && !solids.some(s => Math.hypot(s.x - X(x), s.z - Z(z)) < s.r + r) && !waters.some(w => Math.hypot(w.x - X(x), w.z - Z(z)) < w.r + r),
      tick: f => ticks.push(f) };
    const t = l.build(K); if (t) ticks.push(t); fuse(g, 0); for (const k of Object.keys(spots)) for (const q of l[k] || []) spots[k].push(Array.isArray(q) ? [X(q[0]), Z(q[1]), ...q.slice(2)] : { ...q, x: X(q.x), z: Z(q.z), land: l, ...(q.way ? { way: q.way.map(([a, b, ...c]) => [X(a), Z(b), ...c]) } : {}) }); live.push({ l, g, ticks });
  }
  const at = V(); return (t, hero) => { for (const { l, g, ticks } of live) { const d = Math.hypot(hero.x - l.x, hero.z - l.z); g.visible = d < l.r + 100; if (d < l.r + 45) { at.set(hero.x - l.x, hero.y - l.y, hero.z - l.z); for (const f of ticks) f(t, at); } } };
}
export { landAt, share, floor, pots };
