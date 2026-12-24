import * as T from 'three';
import { V, C, seen, leafGap, clamp, damp, spring, angDiff, rnd } from './util.js';
import { build, uniforms } from './world.js';
import { height, floor, solids, sight, wet, wide, POND } from './land.js';
import { Hero } from './hero.js';
import { Golem } from './golem.js';
import { FX, Sound } from './fx.js';
import { props, entire, RAW } from './cleave.js';
import { Birds, FEATHERS } from './birds.js';
const $ = i => document.getElementById(i), cv = $('c');
const R = new T.WebGLRenderer({ canvas: cv, antialias: false }); R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = T.BasicShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(52, 1, .3, 220), world = build(scene), hero = new Hero(scene), fx = new FX(scene), birds = new Birds(scene), snd = new Sound();

/* Picture: the scene is drawn small, inked wherever depth jumps, then scaled up without smoothing. */
const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(4, 4) });
const post = new T.ShaderMaterial({ depthTest: false, uniforms: { c: { value: rt.texture }, d: { value: rt.depthTexture }, px: { value: new T.Vector2() }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D c,d;uniform vec2 px;uniform float hurt;
    float z(vec2 o){float n=.3,f=220.,v=texture2D(d,u+o*px).x*2.-1.;return 2.*n*f/(f+n-v*(f-n));}
    void main(){vec3 k=texture2D(c,u).rgb;float m=z(vec2(0.));
      float e=max(z(vec2(1.,0.))+z(vec2(-1.,0.)),z(vec2(0.,1.))+z(vec2(0.,-1.)))-2.*m;
      float ink=step(.05*m+.12,e)*smoothstep(48.,14.,m);
      k=k/(1.+max(max(k.r,k.g),k.b)*.22)*1.12;k=mix(k,vec3(.042,.017,.065),ink*.85);
      vec2 q=u-.5;k=mix(k,vec3(.75,.06,.08),hurt*smoothstep(.2,.75,length(q)));
      gl_FragColor=vec4(pow(clamp(k,0.,1.),vec3(1./2.2)),1.);}` });
const quadS = new T.Scene(), quadC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quadS.add(new T.Mesh(new T.PlaneGeometry(2, 2), post));
// about 360 lines, and every art pixel an exact number of screen pixels, or they shimmer as things move
function size() { const q = devicePixelRatio || 1, s = Math.max(1, Math.round(innerHeight * q / 360)), W = Math.ceil(innerWidth * q / s), H = Math.ceil(innerHeight * q / s); R.setSize(W, H, false); cv.style.width = W * s / q + 'px'; cv.style.height = H * s / q + 'px'; rt.setSize(W, H); post.uniforms.px.value.set(1 / W, 1 / H); cam.aspect = W / H; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();

/* Input. Click runs the set string. R plus the direction held picks a heavy; 1 to 5 pick one outright. */
const NUM = ['leftH', 'rightH', 'thrustH', 'riseH', 'downH'];
const keys = new Set(), press = {}; let holding = false, guard = false, yaw = 0, pitch = .3, looked = 0, stick = { x: 0, y: 0 }, pad = {};
const k = c => keys.has(c) ? 1 : 0, axes = () => { let x = k('KeyD') - k('KeyA') + stick.x, y = k('KeyW') - k('KeyS') + stick.y; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; };
const picked = () => { const [x, y] = axes(); return Math.hypot(x, y) < .3 ? 'downH' : Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'leftH' : 'rightH') : y > 0 ? 'thrustH' : 'riseH'; };
const down = () => { snd.start(); holding = true; press.slash = true; }, heavy = id => { snd.start(); press.heavy = id || picked(); }, up = () => holding = false, parry = () => { snd.start(); guard = true; press.parry = true; };
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey) return; snd.start(); keys.add(e.code);
  if (e.code === 'KeyJ') down(); if (/^Digit[1-5]$/.test(e.code)) heavy(NUM[e.code[5] - 1]); if (e.code === 'KeyR') heavy(); if (e.code === 'KeyF') parry(); if (e.code === 'KeyQ') press.dodge = true; if (e.code === 'KeyE') press.grab = true; if (e.code === 'Space') press.jump = true;
  if (e.code === 'KeyG') spawn(1); if (e.code === 'KeyB') spawn(1.75); if (e.code === 'KeyP') peace(); if (e.code === 'KeyX') clear(); if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyJ') up(); if (e.code === 'KeyF') guard = false; });
addEventListener('blur', () => { keys.clear(); holding = guard = false; }); addEventListener('contextmenu', e => e.preventDefault());
const look = (x, y) => { yaw -= x; pitch = clamp(pitch + y, .02, 1.1); looked = 1.5; }, touches = {};
cv.addEventListener('pointerdown', e => { if (!document.pointerLockElement) try { cv.setPointerCapture(e.pointerId); } catch {} // capture throws under pointer lock
  if (e.pointerType !== 'mouse') { document.body.classList.add('t'); touches[e.pointerId] = { x: e.clientX, y: e.clientY, move: e.clientX < innerWidth / 2 }; return; }
  if (!document.pointerLockElement) try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch {} });
// with two buttons down only mousedown and mouseup report the second one
cv.addEventListener('mousedown', e => { if (document.body.classList.contains('t')) return; if (e.button === 0) down(); if (e.button === 2) parry(); });
addEventListener('mouseup', e => { if (e.button === 0) up(); if (e.button === 2) guard = false; });
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') return look(e.movementX * .0028, e.movementY * .002);
  const t = touches[e.pointerId]; if (!t) return; if (t.move) stick = { x: clamp((e.clientX - t.x) / 50, -1, 1), y: clamp((t.y - e.clientY) / 50, -1, 1) }; else { look((e.clientX - t.x) * .007, (e.clientY - t.y) * .005); t.x = e.clientX; t.y = e.clientY; } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (touches[e.pointerId]?.move) stick = { x: 0, y: 0 }; delete touches[e.pointerId]; });
const btn = (id, a, b) => { $(id).onpointerdown = e => { e.preventDefault(); a(); }; $(id).onpointerup = $(id).onpointercancel = b || null; };
btn('bA', () => down(), up); btn('bH', () => heavy()); btn('bP', parry, () => guard = false); btn('bD', () => press.dodge = true); btn('bJ', () => press.jump = true); btn('bG', () => { snd.start(); press.grab = true; }); if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('t');
function gamepad() { const p = navigator.getGamepads?.()?.find?.(Boolean); if (!p) return; const dz = v => Math.abs(v) < .18 ? 0 : v, b = i => p.buttons[i]?.pressed, on = (n, i, f, g) => { if (b(i) && !pad[n]) f(); if (!b(i) && pad[n]) g?.(); pad[n] = b(i); }; stick = { x: dz(p.axes[0]), y: -dz(p.axes[1]) }; if (dz(p.axes[2]) || dz(p.axes[3])) look(dz(p.axes[2]) * .045, dz(p.axes[3]) * .03);
  on('a', 2, () => down(), up); on('h', 3, () => heavy()); on('p', 4, parry, () => guard = false); on('d', 1, () => press.dodge = true); on('j', 0, () => press.jump = true); on('g', 5, () => press.grab = true); pad.sprint = b(10) || b(6); }

/* The sandbox */
let gaze = 0, tall = 0, held = 0, rest = 0, pace = 1, stop = 0, shake = 0, golems = [], hurtFx = 0, clock = 0, sprintCam = 0, punch = 0, tilt = 0, kick = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 } }, big = 6, room = 1, loft = 0, splash = 0, focus = null, load = null;
$('hp').innerHTML = '<i></i>'.repeat(hero.max); const ui = () => { [...$('hp').children].forEach((e, i) => e.className = i < hero.hp ? '' : 'off'); $('hp').ariaLabel = `Health ${Math.max(0, hero.hp)} of ${hero.max}`; };
function spawn(s = 1, at) { if (golems.length >= 8) return; let x, z, n = 0; do { const a = yaw + rnd(-.8, .8), r = rnd(9, 14); [x, z] = at || [hero.pos.x + Math.sin(a) * r, hero.pos.z + Math.cos(a) * r]; if (Math.hypot(x, z) > 40) { x *= .5; z *= .5; } } while (!at && ++n < 20 && solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 1.2 + s * 1.75)); const g = new Golem(scene, x, z, s); if (!at) g.go('waking'); golems.push(g); return g; }
function peace() { G.fight = !G.fight; snd.play(G.fight ? 'wake' : 'block'); }
function clear() { golems.forEach(g => g.dispose()); golems = []; }
const G = {
  fight: true, ui, get golems() { return golems; }, sound: (n, a) => snd.play(n, a), trail: (a, b, h) => fx.trail(a, b, h),
  dust: (p, n) => fx.burst('puffs', p, Math.ceil(n * .6), 2.4, .13, .5, wet(p) ? [0x8fd3c8, 0xc4ece2] : [0xf7cfa4, 0xffe3c2]), attackers: () => golems.filter(g => g.busy).length,
  nearest(max) { let best = null, bs = 1e9; for (const g of golems) { if (g.state === 'dead') continue; const d = g.pos.distanceTo(hero.pos) - g.r, a = Math.abs(angDiff(hero.face, Math.atan2(g.pos.x - hero.pos.x, g.pos.z - hero.pos.z))), s = d + a * 1.2; if (d < max && s < bs) { bs = s; best = g; } } return best; },
  cut(b, t, m, h) { if (t.y < h.pos.y + 1.1) { const ux = t.x - b.x, uz = t.z - b.z, l = ux * ux + uz * uz || 1; G.mow((x, z) => { const i = clamp(((x - b.x) * ux + (z - b.z) * uz) / l); return Math.hypot(b.x + ux * i - x, b.z + uz * i - z) < .3; }); } for (const q of world.pots) if (!q.gone) for (let i = 0; i <= 1; i += .2) { const p = b.clone().lerp(t, i); if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + .15 && Math.abs(p.y - q.y) < 1.4) { G.smash(q); break; } } for (const g of golems) { if (h.hits.has(g) || g.state === 'dead') continue; for (let i = 0; i <= 1; i += .25) { const p = b.clone().lerp(t, i); if (Math.hypot(p.x - g.pos.x, p.z - g.pos.z) < g.r + .12 && p.y < g.pos.y + 3.2 * g.s) { h.hits.add(g); G.at = p; if (g.hit(m, h.pos, h.boost, G)) G.impact(p, m, g, h.boost); break; } } } },
  /** The instant a blow is let go: the air, the stamp of the front foot, and the camera dragged after the blade. */
  heave(m, h) { snd.play(m.heavy || m.last ? 'great' : 'swing', m.side < 0 ? 1 : 0); snd.play('pad'); if (h.y < .05) G.dust(h.pos, m.heavy ? 4 : 2); const w = m.heavy || m.last ? 1.5 : 1; kick.x.v += (m.side || 0) * -4.2 * w; kick.y.v += (m.side ? -1 : -4.4) * w; kick.z.v += 2.6 * w; },
  /** An iron foot comes down. */
  tread(h, fast) { snd.play('tread', fast ? 1 : 0); G.dust(h.pos, fast ? 2 : 1); if (fast) shake = Math.max(shake, .035); },
  touchdown(h, v) { snd.play('tread', 1); if (v > 6) { snd.play('step'); shake = Math.max(shake, Math.min(.22, v * .013)); G.dust(h.pos, 5); } },
  thud(p) { snd.play('step'); shake = Math.max(shake, .16); fx.ring(p, 1.7, 0xffe3c2); },
  groove(p) { if (!wet(p)) fx.groove(p); },
  /** A blade brought down hard splits the ground, `at` metres ahead of the knight. */
  scar(h, at, long) { const p = V(Math.sin(h.face), 0, Math.cos(h.face)).multiplyScalar(at).add(h.pos); if (!wet(p)) fx.scar(p, h.face, long); },
  mow(test) { const cut = world.mow(clock, hero.pos, test); cut.forEach((p, i) => { if (i < 14) fx.burst('shards', p, 1, 4, .11, .9, [0x2f8f8c, 0x59b7a2]); }); if (cut.length) snd.play('mow'); },
  /** The string's one shared hit shape: a wedge in front of the knight. */
  plane: { n: V(.2, .95, 0).normalize(), dir: V(0, 0, 1) },
  /** Called all along every stroke with where the blade is and where its tip was: this is what cuts the world. */
  edge(b, t, was, m, h, live) {
    if (!was) return; const mv = t.clone().sub(was); if (mv.lengthSq() < 1e-4) return; const n = t.clone().sub(b).cross(mv); if (n.lengthSq() < 1e-7) return; n.normalize();
    const away = V(Math.sin(h.face), 0, Math.cos(h.face)), dir = mv.setY(0); if (dir.lengthSq() > 1e-6) dir.normalize(); dir.multiplyScalar(1).addScaledVector(away, .5).normalize(); G.plane = { n, dir }; if (!live) return; b = b.clone().addScaledVector(t.clone().sub(b), -.5); // from the hands outwards, so nothing pressed close is missed
    const ux = t.x - b.x, uz = t.z - b.z, l = ux * ux + uz * uz || 1, at = o => { const i = clamp(((o.x - b.x) * ux + (o.z - b.z) * uz) / l); return [Math.hypot(b.x + ux * i - o.x, b.z + uz * i - o.z), b.y + (t.y - b.y) * i]; }, near = o => o.feet ? o.feet.map(at).sort((a, b) => a[0] - b[0])[0] : at(o);
    for (const o of [...world.cleaver.loose].sort((a, b) => b.bulk - a.bulk)) { if ((h.cuts.loose || 0) > 3) break; /* the biggest few, or one swing would make gravel of everything */ if (o.held || o.dead || o.t < .22 || h.cuts.has(o)) continue; const p = world.cleaver.touch(o, b, t, h.y < .4); if (!p) continue; h.cuts.add(o); h.cuts.loose = (h.cuts.loose || 0) + 1; const c = p.clone().applyQuaternion(o.g.quaternion).add(o.g.position), l = world.cleaver.again(o, p, n, dir); snd.play(o.frail ? 'pot' : 'chop'); if (o.bulk > .5) stop = Math.max(stop, .035); punch = Math.max(punch, 2); shake = Math.max(shake, .08); fx.burst('shards', c, l.length < 2 ? 9 : 5, 4, .1, .8, [o.cap.color.getHex(), o.g.children[0]?.material.color.getHex() ?? 0xffffff]); }
    for (const o of birds.struck(b, t)) G.fell(o, n, dir);
    for (const k of props) { if (h.cuts.has(k) || Math.abs(k.x - b.x) > 7 || Math.abs(k.z - b.z) > 7 || k.top - k.y < .8 && !k.hard || k.top < k.y) continue; const [d, y] = near(k), R = k.big ? wide(k.solid, y) : k.r; if (d > R + .18 || y < k.y - .2 || y > k.top + .15) continue; h.cuts.add(k);
      const p = k.feet ? b.clone().lerp(t, .7) : V(k.x, y, k.z).addScaledVector(away, -R); if ((k.hard || k.big) && !m.heavy && !m.last) { G.chip(p, k.big ? k.cap.color : k.parts[0].material.color); continue; } // a boulder takes a heavy, or the end of the string
      if (k.leaf !== undefined) fx.burst('shards', V(k.x, k.top + 1, k.z), 16, 5, .14, 1.4, [k.leaf, 0x59b7a2]); world.cleaver.cut(k, y, n, dir, clock); snd.play('cleave'); if (k.r > .2) snd.play('clink'); stop = Math.max(stop, k.big ? .2 : k.hard ? .11 : k.r > .2 ? .06 : 0); punch = Math.max(punch, k.hard ? 6 : 3); shake = Math.max(shake, k.hard ? .3 : .14); fx.burst('shards', p, k.hard ? 16 : 8, 5, .12, .9, [k.cap.color.getHex(), k.parts[0]?.material?.color?.getHex() ?? k.cap.color.getHex()]); }
    for (const s of solids) { if (s.r < .7 || s.loose || h.cuts.has(s) || props.some(k => k.solid === s) || Math.abs(s.x - b.x) > s.r + 3) continue; const y = (b.y + t.y) / 2, [d, q] = near(s); if (q > (s.top ?? 99) || d > wide(s, y) + .05) continue; h.cuts.add(s); const e = V(b.x - s.x, 0, b.z - s.z).normalize().multiplyScalar(wide(s, y)); G.chip(V(s.x + e.x, y, s.z + e.z), new T.Color(0xb04a4a)); }
  },
  chip(p, col) { snd.play('clink'); fx.burst('sparks', p, 7, 7, .07, .25, [C.apricot, C.ember]); fx.burst('shards', p, 7, 5, .12, .9, [col.getHex()]); shake = Math.max(shake, .12); },
  /** A golem that has had enough falls in two. */
  split(g) { const s = g.s, P = g.pos.clone(); P.y += clamp(1.25, .8, 1.9) * s; for (const o of world.cleaver.halves([g.g], P, G.plane.n, G.plane.dir, RAW.ember, 1.15, l => g.dye(l))) { world.cleaver.burst(o, g.boss ? 3 : 2); } snd.play('cleave'); },
  /** Something comes off a golem that is not finished yet. */
  sever(g, bits, P, out) { world.cleaver.toss(bits, G.plane.dir.clone().multiplyScalar(2.4).addScaledVector(out, 1.6).add(V(0, 4.2, 0)), V(rnd(-5, 5), rnd(-3, 3), rnd(-5, 5)), RAW.ember); snd.play('cleave'); snd.play('crack'); stop = Math.max(stop, .12); punch = Math.max(punch, 5); shake = Math.max(shake, .25); fx.burst('shards', P, 12, 6, .14, 1.1, [C.clay, C.clayDark, C.ember]); fx.burst('sparks', P, 10, 7, .09, .4, [C.scarf, C.ember]); },
  /* Picking up. The knight takes the nearest loose thing within reach. Grab again tosses it up in front, to be cut out of the air; slash throws it. */
  grab(h) {
    if (load) return G.release(h, 'lob'); if (h.state !== 'move' || h.y > .3) return; const c = world.cleaver, p = V(Math.sin(h.face), 0, Math.cos(h.face)).multiplyScalar(.7).add(h.pos); p.y += .5; let b = c.near(p, 1.15), pot = null, d = 1.5;
    for (const q of world.pots) { const e = Math.hypot(q.x - p.x, q.z - p.z) - q.r; if (!q.gone && e < d && Math.abs(q.y - h.pos.y) < 1.2) { d = e; pot = q; } }
    if (pot && !(b && b.g.position.distanceTo(p) < d + .3)) { b = c.toss(entire([pot.o]), V(), V(), RAW.clay); b.frail = pot; pot.gone = clock + 25; pot.solid.top = -99; pot.o.visible = false; }
    else if (!b) { const k = props.find(k => k.hard && k.r < .75 && k.top > k.y && Math.hypot(k.x - p.x, k.z - p.z) < k.r + 1); if (k) { b = c.toss(entire(k.parts), V(), V(), k.cap); k.back = clock + 40; k.first ??= { parts: k.parts, top: k.top, solidTop: k.solid.top, lid: k.solid.lid }; c.vanish(k); } }
    if (!b) return; if (b.bulk > 2.6) { snd.play('heavy'); shake = Math.max(shake, .1); G.dust(b.g.position, 3); h.strain = .45; return; } // too heavy: cut it smaller
    load = c.take(b); load.from = b.g.position.clone(); load.turn = b.g.quaternion.clone(); load.face = h.face; load.at = 0; h.load = clamp(.25 + b.bulk * .6, .25, 1); h.lift = .3; snd.play('lift'); },
  release(h, how) { const b = load; load = null; h.load = 0; if (!b || b.dead) return; const f = V(Math.sin(h.face), 0, Math.cos(h.face)), run = V(h.vel.x, 0, h.vel.z), w = V(f.z, 0, -f.x); // a turn end over end
    if (how === 'throw') { const n = G.nearest(16), a = n && Math.abs(angDiff(h.face, Math.atan2(n.pos.x - h.pos.x, n.pos.z - h.pos.z))) < .7; if (a) f.copy(n.pos).sub(h.pos).setY(0).normalize(); const far = a ? n.pos.distanceTo(h.pos) : 11, sp = 17 - Math.min(5, b.bulk * 3.5); world.cleaver.hurl(b, f.clone().multiplyScalar(sp).addScaledVector(run, .3).add(V(0, clamp(11 * far / sp - 1.2 * sp / far, 1, 7), 0)), w.multiplyScalar(6), true); snd.play('great'); h.fling = .34; kick.z.v += 3; }
    else if (how === 'lob') { world.cleaver.hurl(b, f.clone().multiplyScalar(2).addScaledVector(run, .9).add(V(0, 7.2, 0)), w.multiplyScalar(1.6), false); snd.play('leap'); h.fling = .26; }
    else world.cleaver.hurl(b, run.multiplyScalar(.5).addScaledVector(f, 1.5), w, false); },
  carry(dt, h) { if (!load) return; if (load.dead) { load = null; h.load = 0; return; } if (['hurt', 'broke', 'dead', 'climb', 'swing', 'guard'].includes(h.state)) return G.release(h, 'drop');
    load.at = Math.min(1, load.at + dt / .28); const k = load.at * load.at * (3 - 2 * load.at), p = h.above(load); load.g.position.lerpVectors(load.from, p, k); load.g.position.y += Math.sin(k * Math.PI) * .25; load.g.quaternion.setFromAxisAngle(V(0, 1, 0), h.face - load.face).multiply(load.turn); },
  /** Something thrown has hit. Returns true if that was the end of it. */
  pelt(b) { if (b.v.length() < 5) return false; const p = b.g.position, r = Math.min(b.r, 1); for (const o of birds.all) if (!o.gone && o.pos.distanceTo(p) < r + .5) G.fell(o, V(rnd(-1, 1), .5, rnd(-1, 1)).normalize(), b.v.clone().setY(0).normalize()); for (const k of world.pots) if (!k.gone && Math.hypot(k.x - p.x, k.z - p.z) < k.r + r && Math.abs(k.y + .4 - p.y) < .9) G.smash(k);
    for (const g of golems) if (g.state !== 'dead' && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < g.r + r * .7 && p.y - g.pos.y < 3.1 * g.s) { const n = clamp(1.6 + b.bulk * 2.6, 1.6, 5); G.at = p.clone(); G.plane = { n: V(rnd(-.4, .4), 1, rnd(-.4, .4)).normalize(), dir: b.v.clone().setY(0).normalize() }; if (g.hit({ dmg: n, post: n * 1.4, push: 5, side: 0, stop: .1 }, p.clone().sub(b.v), 1, G)) G.impact(p.clone(), { dmg: n, stop: .1, side: 0 }, g); b.thrown = false; b.v.multiplyScalar(-.25).add(V(0, 3, 0)); if (b.frail || b.bulk > .1) { G.crash(b); return true; } return false; } return false; },
  /** It breaks where it lands. */
  crash(b) { snd.play(b.frail ? 'pot' : 'crack'); fx.burst('shards', b.g.position, 8, 5, .12, 1, [b.cap.color.getHex(), b.frail?.col ?? C.clayDark]); world.cleaver.burst(b, 2); },
  /** A bird is cut out of the air. */
  fell(o, n, dir) { birds.cut(o, n, dir, world.cleaver, G); snd.play('bird'); fx.burst('feathers', o.pos, 14, 5, .1, 2.2, FEATHERS); fx.burst('puffs', o.pos, 4, 2, .1, .45, [0xfff0d9]); stop = Math.max(stop, .05); punch = Math.max(punch, 3); shake = Math.max(shake, .1); },
  thump(p, v) { snd.play('step'); G.dust(p, 4); shake = Math.max(shake, Math.min(.2, v * .02)); },
  /** A tree or pillar comes down, on whoever is under it. */
  felled(a, dir, tall, far) { snd.play('boom'); snd.play('crack'); shake = Math.max(shake, .4 * clamp(1.4 - hero.pos.distanceTo(far) / 20)); for (let i = .4; i <= 1; i += .2) { const p = a.clone().addScaledVector(dir, tall * i); p.y = height(p.x, p.z) + .1; G.dust(p, 5); }
    const under = (x, z, r) => { const dx = x - a.x, dz = z - a.z, t = clamp(dx * dir.x + dz * dir.z, 0, tall); return Math.hypot(dx - dir.x * t, dz - dir.z * t) < r; }; for (const q of world.pots) if (!q.gone && under(q.x, q.z, 1)) G.smash(q);
    for (const g of golems) if (g.state !== 'dead' && under(g.pos.x, g.pos.z, g.r + .7)) { const m = { dmg: 6, post: 8, push: 4, side: 0, stop: .12 }, p = g.pos.clone(); p.y += 1.6 * g.s; G.at = p; if (g.hit(m, a, 1, G)) G.impact(p, m, g); } },
  arc(m, h) { if (!h.landed && h.y < .8) G.mow((x, z) => { const dx = x - h.pos.x, dz = z - h.pos.z; return Math.hypot(dx, dz) < m.range + .3 && Math.abs(angDiff(h.face, Math.atan2(dx, dz))) < m.arc; }); for (const q of world.pots) if (!q.gone) { const dx = q.x - h.pos.x, dz = q.z - h.pos.z, d = Math.hypot(dx, dz); if (d - q.r < m.range && Math.abs(angDiff(h.face, Math.atan2(dx, dz))) < m.arc && Math.abs(q.y - h.pos.y - h.y) < 1.8) G.smash(q); } for (const g of golems) { if (h.hits.has(g) || g.state === 'dead') continue; const dx = g.pos.x - h.pos.x, dz = g.pos.z - h.pos.z, d = Math.hypot(dx, dz) || .1; if (d - g.r > m.range || Math.abs(angDiff(h.face, Math.atan2(dx, dz))) > m.arc || h.over(g) > 3.2 * g.s) continue;
    h.hits.add(g); G.at = V(g.pos.x - dx / d * g.r, h.pos.y + h.y + rnd(.3, 2.2) * g.s, g.pos.z - dz / d * g.r); if (g.hit(m, h.pos, h.boost, G)) G.impact(V(g.pos.x - dx / d * g.r, h.pos.y + h.y + .85, g.pos.z - dz / d * g.r), m, g, h.boost); } },
  impact(p, m, g, boost = 1) { focus = g; punch = Math.max(punch, 2 + m.dmg * boost * 2.2); stop = Math.max(stop, m.stop * (boost > 1 ? 1.5 : 1)); shake = Math.max(shake, .08 + m.dmg * .06); snd.play('clink'); if (m.dmg * boost > 3) snd.play('boom'); kick.z.v += 3 + m.dmg * boost * .8; kick.x.v += (m.side || 0) * -3; fx.burst('shards', p, 4 + m.dmg * 4 | 0, 6, .16, 1.1, [g.boss ? 0x2a7d86 : C.clay, C.clayDark, C.glaze]); fx.burst('sparks', p, 5 * boost, 6, .07, .22, [C.apricot, C.ember]); if (boost > 1) fx.ring(p, 2, C.scarf); },
  land(h, m) { const p = V(Math.sin(h.face), 0, Math.cos(h.face)).multiplyScalar(m.dive ? .8 : 1.7).add(h.pos); p.y = floor(p.x, p.z, h.pos.y + .5) + .1; G.dust(p, 12); shake = Math.max(shake, .36); snd.play('boom'); fx.ring(p, m.slam, C.scarf); G.scar(h, m.dive ? .8 : 1.7, 2.1); for (const g of golems) if (!h.hits.has(g) && g.state !== 'dead' && g.pos.distanceTo(p) < m.slam + g.r * .5) { h.hits.add(g); const q = g.pos.clone(); q.y += 1; G.at = q; if (g.hit({ ...m, dmg: 2, heavy: 0 }, h.pos, h.boost, G)) G.impact(q, m, g); } },
  smash(q) { q.gone = clock + 25; q.solid.top = -99; world.cleaver.halves([q.o], V(q.x, q.y + q.r * .9, q.z), G.plane.n, G.plane.dir, RAW.clay, .9); q.o.visible = false; const p = V(q.x, q.y + q.r, q.z); snd.play('pot'); fx.burst('shards', p, 7, 5.5, .12, 1.2, [q.col, C.clayDark, q.col]); punch = Math.max(punch, 1.5); },
  shock(g, p, r, n) { p.y = height(p.x, p.z); snd.play('boom'); fx.ring(p, r, C.ember); G.dust(p, 12); fx.burst('shards', p, 8, 5, .14, .8, [0xc97a5a, 0xf2b98a]); shake = Math.max(shake, .38 * clamp(1.6 - hero.pos.distanceTo(p) / 14)); if (hero.pos.distanceTo(p) < r + .2) G.strike(g, n, 5, .7); },
  /** One blow on the hero. Returns true once the blow is spent. */
  strike(g, dmg, post, clear, unblockable) {
    if (hero.over(g) > clear) return false; const r = hero.take(g.pos, dmg, post, unblockable), at = V(Math.sin(hero.face), .75, Math.cos(hero.face)).add(hero.pos); if (r === 'miss') return !!unblockable; focus = g; // a rush that has been dodged once is spent
    if (r === 'parry') { g.parried(G); snd.play('parry'); stop = .13; shake = .2; fx.burst('sparks', at, 16, 9, .09, .32, [C.glaze, C.scarf]); fx.ring(hero.pos, 2.6, C.glaze); }
    else if (r === 'block') { snd.play('block'); stop = .05; shake = .22; fx.burst('sparks', at, 8, 6, .09, .3, [C.scarf, C.ember]); }
    else { if (r === 'broke') snd.play('crack'); else snd.play('hurt'); stop = .09; shake = .45; hurtFx = 1; ui(); } return true; },
  step(g, d) { snd.play('step'); if (d < 12) shake = Math.max(shake, .045 * g.s); else if (d < 26) shake = Math.max(shake, .02 * g.s); const p = g.pos.clone(); p.y += .1; G.dust(p, 5); },
  killed(g) { const p = g.pos.clone(); p.y += 1.4; stop = g.boss ? .3 : .16; shake = .6; snd.play('shatter'); fx.burst('shards', p, 20, 9, .18, 1.6, [C.clay, C.clayDark, C.glaze]); fx.burst('sparks', p, 26, 9, .14, .7, [C.scarf, C.ember]); G.dust(p, 14); },
};
[[0, 15], [-18, 6], [19, 8]].forEach(p => spawn(1, p)); ui(); cv.focus();

const camP = V(0, 4, -8), camT = V(0, 1, 2), eye = { x: { x: 0, v: 0 }, y: { x: 1, v: 0 }, z: { x: 2, v: 0 } }, far = { x: 0, v: 0 }, near = { x: 0, v: 0 }, swing = { x: 0, v: 0 };
function tick(real) {
  gamepad(); clock += real; if (stop > held + .001 && clock < rest) stop = Math.max(0, held); else if (stop > held + .001) rest = clock + .3 + stop; /* one catch to a swing: it must not stutter through rubble */ pace = damp(pace, stop > 0 ? .1 : 1, stop > 0 ? 60 : 22, real); const slow = pace; stop = held = Math.max(0, stop - real); const dt = real * slow, [mx, my] = axes();
  yaw += (k('ArrowLeft') - k('ArrowRight')) * 2.4 * real; pitch = clamp(pitch + (k('ArrowDown') - k('ArrowUp')) * real, .02, 1.1); looked -= real; yaw -= spring(swing, looked < 0 && hero.state === 'move' ? mx * .9 : 0, 4, real) * real;
  const touchRun = Object.values(touches).some(t => t.move) && Math.hypot(stick.x, stick.y) > .98;
  const inp = { x: Math.sin(yaw) * my - Math.cos(yaw) * mx, z: Math.cos(yaw) * my + Math.sin(yaw) * mx, yaw, sprint: !!(k('ShiftLeft') || k('ShiftRight') || pad.sprint || touchRun), held: holding, guard, ...press }; for (const n in press) delete press[n]; if (inp.grab) G.grab(hero); if (load && inp.slash) { delete inp.slash; holding = inp.held = false; G.release(hero, 'throw'); }
  const n = Math.max(1, Math.ceil(real * 120 - .01)); // small equal steps: the same motion whatever the display does
  for (let i = 0; i < n; i++) { hero.update(dt / n, inp, G); golems.forEach(g => g.update(dt / n, hero, G)); for (const e of ['slash', 'heavy', 'parry', 'dodge', 'jump']) delete inp[e]; } golems = golems.filter(g => !g.gone); fx.update(dt, real); world.alive(clock); G.carry(dt, hero); birds.update(dt, hero, G); world.cleaver.update(dt, clock, hero.pos, G); for (const q of world.pots) if (q.gone && clock > q.gone && Math.hypot(q.x - hero.pos.x, q.z - hero.pos.z) > 8) { q.gone = 0; q.solid.top = q.top; q.o.visible = true; } if (wet(hero.pos) && hero.y < .05 && Math.hypot(hero.vel.x, hero.vel.z) > 2 && clock > splash) { splash = clock + .13; const p = hero.pos.clone(); p.y = POND.water - .01; G.dust(p, 3); } uniforms.time.value = clock; uniforms.hero.value.copy(hero.pos);
  $('hud').style.opacity = hero.hp < hero.max || hero.post > .1 || G.nearest(9) ? 1 : 0; $('post').style.opacity = hero.post > .15 ? 1 : 0; $('post').style.width = clamp(hero.post / hero.postMax) * 100 + '%';
  if (focus && (focus.state === 'dead' || focus.pos.distanceTo(hero.pos) > 18)) focus = null;
  // the faster the knight runs, the further back and lower the camera hangs
  const tg = G.nearest(9), pull = spring(near, tg ? .2 : 0, 3, real), foc = hero.pos.clone(), sp = Math.hypot(hero.vel.x, hero.vel.z); if (tg) foc.lerp(tg.pos, pull); else near.x = near.v = 0; foc.x += hero.vel.x * .15; foc.z += hero.vel.z * .15; foc.y = hero.pos.y + 1.15 + Math.min(hero.y, 2) * .6 + Math.max(hero.y - 2, 0); if (hero.state === 'climb' && looked < 0) yaw += angDiff(yaw, hero.face) * (1 - Math.exp(-2.5 * real)); sprintCam = spring(far, clamp((sp - 5) / 3.6) * (hero.state === 'move' ? 1 : .5), 2.4, real);
  ['x', 'y', 'z'].forEach(a => camT[a] = spring(eye[a], foc[a], a === 'y' ? 7 : 11, real)); const D = (big = damp(big, tg ? 4.6 + tg.s * 2.1 : 6, 2, real)) + sprintCam * 2.2 + clamp((1 - cam.aspect) * 4, 0, 2), py = Math.max(.02, pitch - sprintCam * .1 - (gaze = damp(gaze, tg ? Math.min(.3, tg.s * .085) : 0, 2.5, real))), cp = V(camT.x - Math.sin(yaw) * Math.cos(py) * D, camT.y + Math.sin(py) * D, camT.z - Math.cos(yaw) * Math.cos(py) * D); cp.y = Math.max(cp.y, height(cp.x, cp.z) + .5); // with a wall behind the knight the camera first looks for a clear view from higher up, and only then comes closer
  let see = sight(camT, cp), climb = 0; const over = a => { const q = Math.min(1.25, py + a); return V(camT.x - Math.sin(yaw) * Math.cos(q) * D, camT.y + Math.sin(q) * D, camT.z - Math.cos(yaw) * Math.cos(q) * D); };
  for (let a = .2; see < .75 && a < 1.2 - py; a += .2) { const s = sight(camT, over(a)); if (s > see + .08) { see = s; climb = a; } }
  loft = damp(loft, climb, climb > loft ? 7 : 2.5, real); if (loft > .01) { cp.copy(over(loft)); cp.y = Math.max(cp.y, height(cp.x, cp.z) + .5); see = sight(camT, cp); } see = Math.max(see, .3);
  room = see < room ? damp(room, see, 14, real) : damp(room, see, 3, real); camP.copy(camT).lerp(cp, room);
  punch = damp(punch, 0, 9, real); const fov = 52 + sprintCam * 9 - Math.min(punch * .6, 7); // the lens jumps in on a hit and the frame leans with the swing
  tilt = damp(tilt, hero.state === 'swing' ? Math.sin(hero.th) * hero.hw * .045 : 0, 10, real); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  shake = damp(shake, 0, 8, real); for (const a of 'xyz') spring(kick[a], 0, 11, real); cam.position.copy(camP).add(V(Math.cos(yaw) * -kick.x.x + Math.sin(yaw) * kick.z.x, kick.y.x, Math.sin(yaw) * kick.x.x + Math.cos(yaw) * kick.z.x)).add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(shake * .22)); tall = damp(tall, tg ? tg.s * 1.15 : 0, 2.5, real); /* look up at them: the glint in the eyes is the warning */ cam.lookAt(camT.x, camT.y + tall, camT.z); cam.rotateZ(tilt - kick.x.x * .1);
  world.sky.position.copy(cam.position); world.sun.target.position.copy(hero.pos); world.sun.position.copy(hero.pos).add(V(-22, 24, 20)); hurtFx = damp(hurtFx, 0, 4, real); post.uniforms.hurt.value = hurtFx * .7;
}
function draw() { cam.updateMatrixWorld(); for (const o of birds.all) o.g.visible = !o.gone && o.g.position.distanceToSquared(cam.position) > 9; /* none in the lens */ seen.value.copy(hero.pos); leafGap.value = hero.deck && hero.y < .4 ? 1.8 : -.6; seen.value.y += hero.y + 1; seen.value.applyMatrix4(cam.matrixWorldInverse); R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(null); R.render(quadS, quadC); }
let last = 0, manual = false;
const recent = []; // the clock is read with a little wobble; the middle of the last few readings is what the display is really doing
R.setAnimationLoop(t => { if (manual) return; const raw = clamp((t - last) / 1000, .001, .05); last = t; recent.push(raw); if (recent.length > 9) recent.shift(); const mid = [...recent].sort((a, b) => a - b)[recent.length >> 1]; tick(Math.abs(raw - mid) < mid * .4 ? mid : raw); draw(); });
if (location.hostname === 'localhost') window.kiln = { close(d) { cam.position.copy(hero.root.position).add(V(-Math.sin(yaw) * d, 1.4, -Math.cos(yaw) * d)); cam.lookAt(hero.root.position.clone().add(V(0, 1, 0))); draw(); }, get load() { return load; }, get clock() { return clock; }, birds, props, solids, cleaver: world.cleaver, hero, G, press, spawn, look: (y, p) => { yaw = y; pitch = p ?? pitch; }, hold: v => { holding = v; }, guard: v => { guard = v; if (v) press.parry = true; }, clear, sim(n, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) tick(dt); }, step(n, dt) { this.sim(n, dt); draw(); } };
