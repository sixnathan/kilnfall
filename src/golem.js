import * as T from 'three';
import { V, C, mat, mesh, clamp, lerp, smooth, damp, angDiff, rnd, stretch, elbow, veil, closed } from './util.js';
import { height, collide } from './land.js';
import { trim, RAW } from './cleave.js';
const lathe = (pts, n = 9) => new T.LatheGeometry(closed(pts), n);

/** A golem of stacked pots. Its mind is a small state machine:
    asleep > waking > stalk > (slam | sweep | rush) > stalk. A parry sends it to recoil, a full posture bar to stagger.
    Slam and sweep glint just before they land: parry on the glint. A rush glows teal and cannot be blocked: dodge or jump. */
/* It is cut down a bit at a time. Each time its health falls past one of these it loses whatever the blade was nearest: a fist and
   then the rest of that arm, a leg, its head, or a slab of its belly. What is left has to manage: a golem with one leg hops on a crutch
   of an arm, with none it hauls itself along, without a head it gropes about, and with no arms left it throws its whole body. */
const LOSSES = [.88, .75, .62, .49, .36, .23, .1], TAU = Math.PI * 2;
const SIZE = 1.75; // an ordinary golem stands well over twice as tall as the knight, and a giant taller than a kiln
export class Golem {
  constructor(scene, x, z, s = 1) {
    this.scene = scene; this.boss = s > 1.4; s *= SIZE; this.s = s; this.r = 1.0 * s; this.pos = V(x, height(x, z), z); this.face = Math.atan2(-x, -z);
    this.hp = this.max = this.boss ? 76 : 24; this.post = 0; this.postMax = this.boss ? 18 : 8; this.calm = 9; this.state = 'asleep'; this.t = 0; this.up = 0; this.phase = rnd(6); this.cool = rnd(.3, 1); this.flash = 0; this.push = V(); this.lean = 0;
    const g = this.g = new T.Group(); g.scale.setScalar(s); g.rotation.order = 'YXZ'; scene.add(g);
    this.clay = mat(this.boss ? 0x2a7d86 : C.clay, { emissive: 0xffa060, emissiveIntensity: 0 }); const band = mat(this.boss ? C.scarf : C.glaze), dark = mat(C.clayDark);
    this.glow = new T.MeshBasicMaterial({ color: C.ember });
    [this.clay, band, dark, this.glow].forEach(m => veil(m, 1.1));
    const b = this.body = new T.Group(); g.add(b);
    mesh(lathe([[.45, 0], [.95, .45], [1.08, 1], [.8, 1.55], [.5, 1.75], [.62, 1.9], [.45, 1.9]]), this.clay, 0, 0, 0, b);
    mesh(new T.CylinderGeometry(1.1, 1.06, .2, 9), band, 0, .95, 0, b);
    for (const [x, y, r] of [[-.25, .5, .5], [.1, .62, -.7], [.32, .42, .4]]) mesh(new T.BoxGeometry(.09, .42, .1), this.glow, x, y, .9, b).rotation.z = r;
    const h = this.head = new T.Group(); h.position.y = 2; b.add(h);
    mesh(lathe([[.2, 0], [.44, .15], [.48, .42], [.3, .66], [.4, .78], [.25, .78]], 8), this.clay, 0, 0, 0, h);
    this.eyes = [-.17, .17].map(x => mesh(new T.BoxGeometry(.15, .1, .1), this.glow, x, .34, .43, h));
    this.arms = [-1, 1].map(k => ({ k, up: mesh(new T.CylinderGeometry(.2, .24, 1, 7), dark, 0, 0, 0, g), sh: mesh(new T.IcosahedronGeometry(.42, 0), band, 0, 0, 0, g), el: mesh(new T.IcosahedronGeometry(.31, 1), dark, 0, 0, 0, g),
      fore: mesh(lathe([[.22, -.75], [.3, -.5], [.5, -.05], [.52, .3], [.36, .55], [0, .58]], 8), this.clay, 0, 0, 0, g), S: V(), E: V(), H: V(k * 1.3, .6, .4), cut: 0 }));
    this.legs = [-1, 1].map(k => ({ k, cut: 0, m: mesh(new T.CylinderGeometry(.34, .44, .85, 7), dark, 0, 0, 0, g) }));
    this.draw(0);
  }
  get busy() { return ['slam', 'sweep', 'rush'].includes(this.state); }
  go(s) { this.state = s; this.t = 0; this.done = false; }
  /** boost doubles a riposte or a finished recipe; a broken golem takes more, most of all from heavies. */
  hit(m, from, boost, g) {
    if (this.state === 'dead') return false;
    const open = this.state === 'stagger'; this.hp -= m.dmg * boost * (open ? (m.heavy ? 2.5 : 1.5) : 1); if (!open) this.post += m.post * boost; this.calm = 0; this.flash = 1;
    this.push.copy(this.pos).sub(from).setY(0).normalize().multiplyScalar(m.push / this.s); this.lean = -.18 - Math.min(.5, m.dmg * boost * .085); this.tw = (this.tw || 0) - (m.side || 0) * Math.min(1, .45 + m.dmg * .09); this.reel = Math.min(1, .3 + m.dmg * .13); this.gash(from, m); // it is knocked the way the blade was going
    this.lost ??= 0; for (let n = 0; n < 2 && this.hp > 0 && this.lost < LOSSES.length && this.hp / this.max <= LOSSES[this.lost]; n++) { this.lost++; this.lose(g, from); }
    if (this.hp <= 0) this.die(g); else if (this.state === 'asleep') this.go('waking'); else if (this.post >= this.postMax) this.crack(g);
    return true;
  }
  get lame() { return this.legs.filter(l => l.cut).length; }
  get armed() { return this.arms.filter(a => a.cut < 2); }
  /** Off comes the nearest thing that is still on. */
  lose(g, from) {
    this.g.updateMatrixWorld(true); const s = this.s, left = this.hp / this.max, W = (o, v) => v.clone().applyMatrix4(o.matrixWorld), mid = W(this.body, V(0, 1, 0)), at = g.at ?? from, out = at.clone().sub(mid).setY(0).normalize(), n = g.plane.n, lean = (v, k) => v.addScaledVector(n, k * (n.dot(v) < 0 ? -1 : 1)).normalize(), all = [];
    const may = (p, cost, go) => all.push({ d: p.distanceTo(at) / s + cost + rnd(.5), go });
    for (const a of this.arms) { const S = W(this.g, a.S), E = W(this.g, a.E), H = W(a.fore, V(0, -.05, 0)); if (a.cut === 0) may(H, 0, () => { a.cut = 1; return [trim([a.fore], H, lean(H.clone().sub(E).normalize(), .5), RAW.ember), H]; }); else if (a.cut === 1) may(E, .4, () => { a.cut = 2; const P = S.clone().lerp(E, .5); return [trim([a.up], P, lean(E.clone().sub(S).normalize(), .4), RAW.ember, [a.el, a.fore]), P]; }); }
    if (left < .7) for (const l of this.legs) if (!l.cut) { const P = W(l.m, V(0, .08, 0)); may(P, this.lame ? .9 : .2, () => { l.cut = 1; return [trim([l.m], P, lean(V(0, -1, 0), .3), RAW.ember), P]; }); }
    if (left < .55 && !this.headless) { const P = W(this.head, V(0, .2, 0)); may(P, .3, () => { this.headless = true; return [trim([this.head], P, lean(V(0, 1, 0), .35), RAW.ember, this.eyes), P]; }); }
    if ((this.shaved ??= 0) < 3) { const o = out.clone().applyAxisAngle(UP, rnd(-.7, .7)); o.y = rnd(-.2, .55); o.normalize(); const P = mid.clone().addScaledVector(o, (.74 - this.shaved * .04) * s); may(P, .95 + this.shaved * .5, () => { this.shaved++; return [trim(this.body.children.filter(c => c !== this.head), P, o, RAW.ember), P]; }); }
    all.sort((a, b) => a.d - b.d); if (!all.length) return; const [bits, P] = all[0].go(); this.dye(bits); this.maim = 1; this.maimed = this.arms.find(a => a.cut && W(this.g, a.S).distanceTo(P) < 1.6 * s) || null; g.sever(this, bits, P, out);
  }
  /** What has come off no longer changes with the golem it came from. */
  dye(bits) { const m = new Map(); for (const k of bits) if (k.m && k.m !== RAW.ember) { if (!m.has(k.m)) { const c = k.m === this.glow ? RAW.ember : mat(k.m.color.getHex()); m.set(k.m, c); } k.m = m.get(k.m); } }
  /** Every blow leaves an open cut in the clay, glowing from inside. */
  gash(from, m) {
    const a = Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - this.face + rnd(-.45, .45), y = rnd(.5, 1.4), r = y < 1 ? lerp(.95, 1.08, clamp((y - .45) / .55)) : lerp(1.08, .84, clamp((y - 1) / .5)), o = mesh(new T.OctahedronGeometry(1), this.glow, Math.sin(a) * r, y, Math.cos(a) * r, this.body); o.scale.set(.3 + Math.min(.35, m.dmg * .07), .055, .07); o.rotation.set(0, a, m.side ? m.side * rnd(-.5, -.1) : Math.PI / 2 + rnd(-.2, .2), 'YXZ'); o.castShadow = false;
    (this.gashes ??= []).push(o); if (this.gashes.length > 9) this.body.remove(this.gashes.shift());
  }
  crack(g) { this.post = 0; this.go('stagger'); g.sound('crack'); }
  parried(g) { this.post += this.boss ? 4 : 3; this.calm = 0; if (this.post >= this.postMax) this.crack(g); else { this.go('recoil'); this.cool = .5; } }
  die(g) {
    this.go('dead'); this.g.updateMatrixWorld(true); this.clay.emissiveIntensity = 0; g.split(this); this.scene.remove(this.g); // it comes apart where the blade went
    g.killed(this);
  }
  dispose() { this.scene.remove(this.g); }
  update(dt, hero, g) {
    this.t += dt; this.calm += dt; if (this.calm > 2.5 && !this.busy) this.post = Math.max(0, this.post - dt * 2);
    if (this.state === 'dead') { if (this.t > 1) this.gone = true; return; }
    const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), alive = hero.state !== 'dead';
    let walk = 0, turn = 0; const quick = this.boss && this.hp < this.max / 2 ? 1.35 : 1;
    switch (this.state) {
      case 'asleep': if (alive && dist < (this.boss ? 17 : 11)) { this.go('waking'); g.sound('wake'); } break;
      case 'waking': this.up = smooth(clamp(this.t / 1.1)); turn = 2; if (this.t > 1.2) this.go('stalk'); break;
      case 'stalk': turn = 3.2; this.cool -= dt * quick; if (!alive || !g.fight) break;
        if (dist > this.r + 1.7) walk = (this.boss ? 3.1 : 2.6) * quick;
        // only two golems may swing at once; the rest keep circling
        if (this.cool < 0 && (dist < this.r + 2.3 || (dist > this.r + 4 && dist < this.r + 8 && Math.random() < dt)) && g.attackers() < 2) { this.go(dist > this.r + 3 ? 'rush' : Math.random() < .5 ? 'slam' : 'sweep'); this.side = Math.random() < .5 ? -1 : 1; if (this.armed.length === 1) this.side = -this.armed[0].k; g.sound('groan'); } break;
      case 'slam': { const hitAt = .85 / quick; if (this.t < hitAt * .75) turn = 3.5;
        if (!this.done && this.t > hitAt) { this.done = true; const p = V(Math.sin(this.face), 0, Math.cos(this.face)).multiplyScalar(1.7 * this.s).add(this.pos); g.shock(this, p, 2.1 * this.s, this.boss ? 2 : 1); }
        if (this.t > hitAt + .85) { this.go('stalk'); this.cool = rnd(.7, 1.6); } break; }
      case 'sweep': { const a = .65 / quick; if (this.t < a) turn = 3; else if (this.t < a + .25) { walk = 3; const rel = Math.abs(angDiff(this.face, want)); if (!this.done && dist < this.r + 1.25 * this.s && rel < 1.7) { this.done = g.strike(this, 1, 4, 2.2); } }
        if (this.t > a + .8) { this.go('stalk'); this.cool = rnd(.5, 1.3); } break; }
      case 'rush': if (this.t < .7) turn = 4; else if (this.t < 1.25) { walk = 13; if (!this.done && dist < this.r + .9) this.done = g.strike(this, 1, 9, 2.4, true); }
        if (this.t > 1.9) { this.go('stalk'); this.cool = rnd(.8, 1.6); } break;
      case 'recoil': if (this.t > .75) this.go('stalk'); break;
      case 'stagger': if (this.t > 2.4) { this.go('stalk'); this.post = this.postMax * .6; // missed your chance: it stands up still shaken
        this.cool = .5; } break;
    }
    if (this.maim > .35) walk = Math.min(walk, .3); else if (walk < 6) walk *= [1, .8, .6][this.lame]; const aim = want + (this.headless && this.state === 'stalk' ? Math.sin(this.phase * .7 + this.calm * 1.7) * .55 : 0); // without eyes it can only guess
    this.tv = damp(this.tv || 0, clamp(angDiff(this.face, aim) * 5, -turn, turn), 9, dt); this.face += this.tv * dt; walk = this.go2 = walk > 6 ? walk : damp(Math.min(this.go2 || 0, 5), walk, 6, dt); const treads = walk > .4; // heavy things are slow to start and slow to stop
    this.pos.x += (Math.sin(this.face) * walk + this.push.x) * dt; this.pos.z += (Math.cos(this.face) * walk + this.push.z) * dt; this.push.multiplyScalar(Math.exp(-7 * dt)); collide(this.pos, this.r);
    for (const o of g.golems) if (o !== this && o.state !== 'dead') { const ex = this.pos.x - o.pos.x, ez = this.pos.z - o.pos.z, e = Math.hypot(ex, ez) || .1, m = this.r + o.r + .4; if (e < m) { this.pos.x += ex / e * (m - e) * .5; this.pos.z += ez / e * (m - e) * .5; } }
    if (dist < this.r + .4 && !hero.ghost && hero.over(this) < 2.4 * this.s) { const e = dist || .1; hero.pos.x += dx / e * (this.r + .4 - dist); hero.pos.z += dz / e * (this.r + .4 - dist); }
    this.pos.y = height(this.pos.x, this.pos.z);
    const was = Math.sin(this.phase); this.phase += dt * walk * 2 / Math.sqrt(this.s); if (treads && was * Math.sin(this.phase) < 0) g.step(this, dist);
    this.walk = damp(this.walk || 0, clamp(walk / 2), 8, dt); this.draw(dt);
  }
  draw(dt) {
    const u = this.up, st = this.state, t = this.t, w = this.walk || 0, ph = this.phase, q = this.boss && this.hp < this.max / 2 ? 1.35 : 1;
    let lean = 0, twist = 0, snap = 9; const H = this.arms.map(a => V(a.k * lerp(1.0, 1.35, u), lerp(.35, .75, u), lerp(.95, .35, u) + Math.sin(ph) * a.k * -.4 * w));
    if (st === 'slam') { const a = .85 / q;
      if (t < a - .12) { H.forEach((h, i) => h.set((i * 2 - 1) * .6, 3.7, -.1)); lean = -.22; snap = 6; } else { H.forEach((h, i) => h.set((i * 2 - 1) * .5, .4, 1.75)); lean = .5; snap = 26; } }
    if (st === 'sweep') { const a = .65 / q, k = t < a ? 0 : smooth(clamp((t - a) / .28)), an = this.side * lerp(-2.1, 1.7, k); H[this.side < 0 ? 1 : 0].set(Math.sin(an) * 1.9, 1.15, Math.cos(an) * 1.9); twist = this.side * lerp(-.7, .8, k); snap = t < a ? 6 : 30; }
    if (st === 'rush') { H.forEach((h, i) => h.set((i * 2 - 1) * (t < .7 ? 1.6 : .8), 1.3, t < .7 ? -.8 : 1.5)); lean = t < .7 ? -.2 : .45; snap = t < .7 ? 6 : 20; }
    if (st === 'recoil') { H.forEach((h, i) => h.set((i * 2 - 1) * 1.7, 2.3, -.7)); lean = -.35; snap = 24; }
    if (st === 'stagger') { H.forEach((h, i) => h.set((i * 2 - 1) * 1.6, .5, -.3)); lean = -.3 + Math.sin(t * 9) * .05; }
    // whatever it has lost, the rest makes up for
    const lame = this.lame, bare = !this.armed.length, idle = st === 'stalk' || st === 'waking', c = this.age = (this.age || 0) + dt, mm = this.maim = Math.max(0, (this.maim || 0) - dt * 1.1), hurt = smooth(clamp(mm * 2.2)); let tilt = 0, sit = 0, hop = 0, reach = 0; if (st !== 'sweep') this.tw = angDiff(0, this.tw || 0);
    if (idle && this.headless && lame < 2) { H.forEach((h, i) => h.set((i * 2 - 1) * (.75 + Math.sin(c * 1.3 + i) * .35), 1.25 + Math.sin(c * 2.1 + i * 2) * .3, 1.25 + Math.sin(c * 1.7 + i * 3) * .3)); tilt += Math.sin(c * 1.6) * .11; lean += .1 + Math.sin(c * 1.1) * .08; }
    if (lame === 1) { const l = this.legs.find(l => l.cut), i = l.k < 0 ? 0 : 1, up = Math.abs(Math.sin(ph)); hop = up * .42 * w; sit = .1; tilt -= l.k * (.13 + .1 * (1 - up) * w); if (idle && this.arms[i].cut < 2) { H[i].set(l.k * 1.35, .12 + up * .5 * w, .35 + Math.cos(ph) * .5 * w); tilt -= l.k * .1; } if (st === 'rush' && t > .65) hop = Math.sin(clamp((t - .65) / .6) * Math.PI) * 1.1; }
    if (lame === 2) { sit = .78; if (idle) { lean += bare ? .15 + Math.sin(ph * 2) * .45 * w : .32 + Math.sin(ph * 2) * .1 * w; hop = bare ? Math.max(0, Math.sin(ph * 2)) * .4 * w : 0; tilt += Math.cos(ph) * .16 * w; reach = Math.sin(ph * 2) * .22 * w; H.forEach((h, i) => { const a = ph + i * Math.PI; h.set((i * 2 - 1) * 1.05, .1 + Math.max(0, Math.cos(a)) * .7 * w, 1.05 + Math.sin(a) * .65 * w); }); } if (st === 'rush' && t > .65) hop = Math.sin(clamp((t - .65) / .6) * Math.PI) * 1.3; if (st === 'slam') H.forEach(h => h.y = Math.min(h.y, 3)); }
    if (bare) { if (st === 'slam') { const a = .85 / q; lean = t < a - .12 ? -.6 : .95; hop += t < a - .12 ? .15 : 0; reach += t < a - .12 ? -.3 : .7; snap = t < a - .12 ? 6 : 26; } // nothing left to hit with but itself
      if (st === 'sweep') { const a = .65 / q, k = t < a ? 0 : smooth(clamp((t - a) / .45)); twist = this.side * lerp(-.8, TAU, k); snap = t < a ? 6 : 40; hop += Math.sin(k * Math.PI) * .35; reach += Math.sin(k * Math.PI) * .7; } if (st === 'rush') lean += t < .7 ? -.15 : .4; }
    else if (this.armed.length === 1) { const k = this.armed[0].k; tilt -= k * .09; if (st === 'slam') { const a = .85 / q; twist = k * (t < a - .12 ? .55 : -.5); H[k < 0 ? 0 : 1].x *= .4; } if (st === 'sweep') twist *= 1.5; } // one arm has to do the work of two
    if (hurt > 0) { tilt += Math.sin(mm * 17) * .2 * mm; if (idle) { sit += hurt * .22; lean += hurt * .22; if (this.maimed) this.arms.forEach((a, i) => { if (a !== this.maimed && a.cut < 2) H[i].lerp(V(this.maimed.k * .75, 1.2, .95), hurt); }); } } // it clutches the place
    this.arms.forEach((a, i) => { if (a.cut === 2) H[i].set(a.k * (1.7 + Math.sin(c * 7) * .15), 1.5 + Math.sin(c * (6 + mm * 26) + i) * (.35 + mm * .7) + (st === 'slam' && t < .7 ? 1 : 0), .5 + Math.cos(c * 5) * .3); }); // a stump still tries
    this.sit = damp(this.sit || 0, sit, 7, dt); this.hop = damp(this.hop || 0, hop, 22, dt); this.tip = damp(this.tip || 0, tilt, 8, dt); this.reach = damp(this.reach || 0, reach, 16, dt);
    this.flash = Math.max(0, this.flash - dt * 7); this.clay.emissiveIntensity = this.flash * .55; this.clay.color.set(this.boss ? 0x2a7d86 : C.clay).lerp(SCORCH, .94 * (1 - clamp(this.hp / this.max))); // no bars: the clay blackens as it is hurt, and shakes when it is about to break
    const at = st === 'slam' ? .85 / q : .65 / q, glint = (st === 'slam' || st === 'sweep') && t > at - .24 && t < at + .02; this.glowS = damp(this.glowS || 1, glint ? 2.1 : 1, 30, dt); this.eyes.forEach(e => e.scale.setScalar(this.glowS));
    this.glow.color.set(st === 'asleep' ? C.ink : glint ? 0xffffff : st === 'rush' && t < 1.25 ? C.glaze : st === 'stagger' ? C.clayDark : C.ember);
    this.lean = damp(this.lean, lean, 9, dt); this.tw = damp(this.tw || 0, twist, snap, dt);
    this.g.position.copy(this.pos); const edge = st === 'dead' || st === 'stagger' ? 0 : clamp((this.post / this.postMax - .55) / .45); this.g.position.x += Math.sin(this.phase + performance.now() * .07) * .05 * edge + Math.sin(performance.now() * .11) * .09 * this.flash; /* and it judders while a blow bites */ this.g.rotation.y = this.face; const y = lerp(-.15, .72, u) + Math.abs(Math.sin(ph)) * .1 * w * (lame ? 0 : 1) - this.sit * u + this.hop;
    this.reel = damp(this.reel || 0, 0, 5, dt); this.body.position.y = y - this.reel * .22; this.body.position.z = -this.reel * .3 + this.reach; this.body.rotation.set(this.lean, this.tw, Math.sin(ph) * .06 * w + this.tip); this.head.rotation.x = lerp(.6, -this.lean * .5, u); this.head.position.y = lerp(1.55, 1.8, u);
    this.arms.forEach((a, i) => {
      a.H.lerp(H[i], 1 - Math.exp(-snap * dt)); a.S.set(a.k * 1.0, 1.4, 0).applyEuler(this.body.rotation); a.S.y += y; a.S.z += this.reach; a.sh.position.copy(a.S);
      const h = a.H.clone(); elbow(a.S, h, 1.15, 1.25, V(a.k, .2, -.7), a.E); stretch(a.up, a.S, a.E); a.el.position.copy(a.E); a.fore.position.copy(h); a.fore.quaternion.setFromUnitVectors(UP, h.sub(a.E).normalize());
    });
    for (const l of this.legs) { const p = ph + (l.k > 0 ? Math.PI : 0); const one = lame === 1; l.m.position.set(l.k * (one && !l.cut ? .28 : .5), .4 * u + (one ? this.hop + (l.cut ? .12 : 0) : lame ? -.12 : Math.max(0, Math.cos(p)) * .25 * w), one ? (l.cut ? -.25 : Math.cos(ph * 2) * .18 * w) : lame ? -.35 + this.reach : Math.sin(p) * .4 * w); l.m.rotation.x = damp(l.m.rotation.x, lame === 2 ? .9 : one && l.cut ? .5 : 0, 7, dt); }
  }
}
const UP = V(0, 1, 0), SCORCH = new T.Color(0x2b1a30);
