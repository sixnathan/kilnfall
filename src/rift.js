import * as T from 'three';
import { V, clamp, smooth, rnd } from './util.js';
import { SEAL } from './arms.js';

/* THE SEAM. While he uses it the world stands still. Every click takes him clean through whatever is in front of him and leaves a bright line where he went, and nothing happens. He can do it
   five times. When he stops he straightens up and snaps the blade still, and everything that he did happens at once: every line opens, to the edge of the world and up the sky, and
   whatever it went through is in pieces. R ends it another way, or stands by itself: round he goes, and the lines run out from him in every direction.
   Then they draw together to cracks, and after a while the cracks mend as well, and the world is whole. */
const GAPE = 1.5, NARROW = 2.3, MEND = 5.5, WHOLE = 7, FAR = 60, SIGHT = 150, MANY = 8, MOST = 5, WAIT = .5, WRATH = 400, SLIP = .26, HOLD = 1.05, SHUT = 1.3;
export class Rift {
  constructor(o) { Object.assign(this, o, { hush: false, t: -1, dim: 0, todo: [], scars: [], lines: [], due: [], next: 0, idle: 0, flash: 0 }); const list = () => ({ value: Array.from({ length: MANY }, () => new T.Vector4(0, 0, 0, 1)) }); this.u = { split: { value: new T.Vector4(.5, .5, 1.36, 0) }, tear: { value: new T.Vector2() }, rent: { value: new T.Vector3() }, crackA: list(), crackB: { value: Array.from({ length: MANY }, () => new T.Vector4()) }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() }, him: { value: new T.Vector3() } }; }
  // split: middle, lean, how far the two halves of the picture have slipped. tear: how wide it gapes, how bright the line is. rent: a flash, how much colour is gone
  // crackA: where it begins, which way it goes. crackB: how high the ground is there, how far it reaches, how wide it gapes, how much of it has mended
  /** It is landing: he does not begin again until it has. */
  get busy() { return this.t >= 0 && this.t < SHUT - .15; }
  /** Five, and no more; and he cannot hold the world still for ever. */
  get full() { return this.lines.length >= MOST || this.held > 3.2; }
  /** The moment the weight goes. */
  open(h) { this.h = h; const p = h.mv.rift; if (p === 'dash') { this.go = this.line(h.pos.clone().addScaledVector(V(Math.sin(h.face), 0, Math.cos(h.face)), -1.5), h.face, 1); this.lines.push(this.go); this.snd.play('zap'); this.snd.play('great'); this.jolt(.12, 7, 0); } else { this.snd.play(p === 'snap' ? 'chill' : 'rend'); this.snd.play('great'); } }
  /** A line on the world that has not opened yet. */
  line(at, face, reach) { const f = V(Math.sin(face), 0, Math.cos(face)), i = this.next++ % MANY; this.scars = this.scars.filter(s => s.i !== i); at.y = this.floor(at.x, at.z, at.y + .5); this.u.crackA.value[i].set(at.x, at.z, f.x, f.z); this.u.crackB.value[i].set(at.y, reach, -1, 0); return { i, t: 0, at, f, r: V(-f.z, 0, f.x), reach, puff: 3 }; }
  /** How far along a line somebody is, and how far to the side of it. */
  where(s, p) { const x = p.x - s.at.x, z = p.z - s.at.z; return [x * s.f.x + z * s.f.z, x * s.r.x + z * s.r.z]; }
  /** Everything that he did, now. */
  land(star) {
    const h = this.hero; if (star) { const n = MANY - this.lines.length; for (let i = 0; i < n; i++) this.lines.push(this.line(h.pos.clone(), h.face + (i + (this.lines.length ? .5 : 0)) / n * Math.PI * 2, 1)); }
    this.due = this.lines.map((s, i) => ({ s: Object.assign(s, { set: h.hits, wide: star ? .5 : 1 }), t: SLIP + i * (star ? .02 : .06) })); this.star = star; this.lines = []; this.go = null; this.t = 0; /* there is a line from one side of everything to the other, and for a moment nothing happens */ this.jolt(.2, 8, 0); this.snd.play('rend');
  }
  part(s) {
    const { G, snd, r, f } = { ...this, ...s }; if (this.now?.set !== s.set || !this.now) this.flash = .3; this.now = s; this.scars.push(s); snd.play('cleave'); snd.play('boom'); this.jolt(.5, 9, .03);
    const side = p => this.where(s, p)[1] < 0 ? -1 : 1, on = (p, wide) => { const [w, o] = this.where(s, p); return w > -4 && w < SIGHT && Math.abs(o) < wide + Math.max(0, w) * .2; };
    for (const g of this.foes()) if (!g.titan && g.state !== 'dead' && on(g.pos, 9 + (g.r || 0))) { const k = side(g.pos); for (let n = 0; n < 6 && g.state !== 'dead'; n++) { G.plane = { n: r.clone().multiplyScalar(k).add(V(0, .45, 0)).normalize(), dir: r.clone().multiplyScalar(k).addScaledVector(f, .5).normalize() }; G.at = g.pos.clone().setY(g.pos.y + 1.2 * g.s); g.hit({ dmg: WRATH, post: WRATH, push: 6, side: 0, heavy: 1, crush: 1, quiet: 1 }, s.at, 1, G); } } // there is nothing that lives through it
    const hill = this.hill(); if (hill && on(hill.pos, 30)) hill.sunder(G);
    for (const o of this.birds.all) if (!o.gone && on(o.pos, 5)) G.fell(o, r.clone(), f.clone());
    const reach = (x, z, rad) => { const [w, o] = this.where(s, { x, z }); return w > -2 && w < FAR && Math.abs(o) < 3 + rad + Math.max(0, w) * .07 ? Math.max(w, .1) : 0; };
    for (const k of this.props) { if (k.arm || k.top - k.y < .8 || k.top < k.y) continue; const w = reach(k.x, k.z, k.r); if (w) this.todo.push({ k, s, w }); } for (const k of this.solids) { if (k.r < .3 || !this.crumble.open(k)) continue; const w = reach(k.x, k.z, k.r); if (w) this.todo.push({ k, s, w }); }
    this.todo.sort((a, b) => a.w - b.w); this.todo.length = Math.min(this.todo.length, 110); // nearest first, going outwards
  }
  /** One crack, as it gets older. */
  age(s, real) {
    const B = this.u.crackB.value[s.i], t = s.t += real, was = t - real, last = s === this.now; B.y = Math.min(500, B.y + real * (80 + B.y * 14));
    B.z = t < NARROW ? (1 - (1 - clamp(t / .25)) ** 4) * (1 - smooth(clamp((t - GAPE) / (NARROW - GAPE)))) * s.wide : 0; B.w = t < MEND ? 0 : smooth(clamp((t - MEND) / (WHOLE - MEND)));
    while (s.puff < Math.min(B.y, 50) && t < 1) { const p = s.at.clone().addScaledVector(s.f, s.puff); p.y = this.floor(p.x, p.z) + .2; this.fx.burst('puffs', p, 2, 5, .16 + s.puff * .004, .7, [0xffffff, 0xd9ccff]); this.fx.burst('shards', p, 3, 8, .16, 1.2, [0xb79cf0, 0x5a4a8c, 0xffffff]); s.puff += 4 + s.puff * .12; }
    if (t < GAPE) for (const b of [...this.G.cleaver.loose]) { /* what lies about slides in, and is gone */ if (b.held || b.dead || b.axis || b.t < .5) continue; const p = b.g.position, [w, o] = this.where(s, p); if (w < 1 || w > 70 || Math.abs(o) > 11) continue; if (Math.abs(o) < .7 + w * .05) { this.G.eat(b); continue; } b.still = false; b.v.addScaledVector(s.r, -Math.sign(o) * 34 * real); if (b.v.y < 1) b.v.y += 26 * real; }
    if (last) { if (was < GAPE && t >= GAPE) this.snd.play('hum'); if (was < NARROW && t >= NARROW) { this.snd.play('boom'); this.jolt(.22, 4, 0); } if (was < MEND && t >= MEND) this.snd.play('chill'); }
    if (t < WHOLE) return true; B.set(0, 0, 0, 0); return false;
  }
  update(real, now) {
    this.held = this.hush ? (this.held || 0) + real : 0; const h = this.hero, G = this.G, S = this.u.split.value, Q = this.u.tear.value, W = this.u.rent.value, M = h.state === 'swing' && h.mv.rift ? h.mv : null, at = this.u.crackB.value;
    if (M && h.t < (M.at ?? M.live[1]) && this.said !== h.hits) this.hush = true; // from the moment he moves, nothing else does
    if (M?.rift === 'dash' && this.go && h.thrown) { const [w] = this.where(this.go, h.pos); at[this.go.i].y = Math.max(at[this.go.i].y, w + 4); if (h.t < M.live[1] + .03) this.fx.burst('flies', h.pos.clone().setY(h.pos.y + h.y + 1), 3, 2, .08, .8, [0xffffff, 0xb79cf0, 0xffe6a0]); if (h.t < M.cancel) this.idle = 0; }
    if (M && M.at && h.t >= M.at && this.said !== h.hits) { this.said = h.hits; this.land(M.rift === 'star'); }
    if (this.lines.length && (!M || M.rift === 'dash')) { this.idle += real; const free = h.state === 'move' || (M && h.t > M.cancel);
      if (free && !h.buffer && (this.idle > WAIT - .06 || this.full)) h.start(SEAL, h.face, G); else if (this.idle > 1.4) this.land(false); }
    else if (this.hush && !M && !this.lines.length && this.t < 0) this.hush = false; // he was stopped, or thought better of it
    if (this.t >= 0) { const was = this.t, t = this.t += real, go = t < SLIP ? 0 : 1 - (1 - clamp((t - SLIP) / .4)) ** 3, back = smooth(clamp((t - HOLD) / (SHUT - HOLD))) ** 2, o = go * (1 - back); S.w = o * .13; Q.x = o * (.036 + Math.sin(t * 9) * .002); Q.y = t < SLIP ? clamp(t / .05) : o > 0 ? .9 : clamp(1 - (t - SHUT) / .35);
      if (was < SLIP) this.hush = t < SLIP; if (was < SLIP && t >= SLIP) { this.jolt(.6, 14, .08); this.snd.play('boom'); this.snd.play('shatter'); } if (was < SHUT && t >= SHUT) { this.snd.play('boom'); this.jolt(.4, 8, 0); } if (t > SHUT + .4) { this.t = -1; S.w = Q.x = Q.y = 0; }
      const p = h.pos.clone().setY(h.pos.y + h.y + 1.15).project(this.cam); S.x = clamp(p.x * .5 + .5, .2, .8); S.y = clamp(p.y * .5 + .5, .2, .75); if (p.z > 1) S.x = S.y = .5; }
    for (const d of [...this.due]) if ((d.t -= real) <= 0) { this.due.splice(this.due.indexOf(d), 1); this.part(d.s); }
    const wide = this.now && this.now.t < GAPE; this.dim += ((this.hush ? 1 : wide || this.due.length ? .6 : 0) - this.dim) * (1 - Math.exp(-(this.hush ? 14 : 4) * real));
    this.u.eye.value.copy(this.cam.position); this.u.turn.value.setFromMatrix4(this.cam.matrixWorld); this.u.him.value.copy(h.root.position);
    this.scars = this.scars.filter(s => this.age(s, real)); this.flash *= Math.exp(-9 * real); W.x = this.flash; W.y = this.dim;
    for (let i = 0; i < 2 && this.todo.length && !this.hush; i++) { let { k, s } = this.todo.shift(); if (!k.parts) k = this.crumble.open(k) ? this.crumble.wake(k) : null; if (!k || k.top < k.y || k.top - k.y < .8) continue; const e = this.where(s, k)[1] < 0 ? -1 : 1, n = V(0, 1, 0).addScaledVector(s.r, e * rnd(.3, .7)).normalize(), d = s.r.clone().multiplyScalar(e).addScaledVector(s.f, .4).normalize(), l = G.cleaver.cut(k, k.y + (k.top - k.y) * rnd(.3, .55), n, d, now) ?? []; k.back = now + WHOLE + 3; /* and when the crack has mended, so has this */ for (const o of l) if (o && !o.dead && !o.axis) o.v.addScaledVector(d, 2.5); if (k.leaf !== undefined) this.fx.burst('shards', V(k.x, k.top + 1, k.z), 10, 5, .14, 1.2, [k.leaf, 0xffffff]); }
  }
}
export const RENT = {
  head: `uniform vec4 split;uniform vec2 tear;uniform vec3 rent;vec2 w;float gash;uniform vec4 crackA[${MANY}];uniform vec4 crackB[${MANY}];uniform vec3 eye,him;uniform mat3 turn;
    float rh(float n){return fract(sin(n*78.233+3.7)*43758.5453);}
    float zig(float c){float i=floor(c);return mix(rh(i),rh(i+1.),c-i)*2.-1.;}
    /* m is how far off the thing in the picture is. Whatever stands within the crack is not there any more: one looks through it at somewhere else */
    void crack(inout vec3 k,float m){float any=0.;for(int i=0;i<${MANY};i++)any+=crackB[i].y;if(any<=0.)return;vec3 v=turn*vec3((w*2.-1.)*lens,-1.);float A=dot(v.xz,v.xz),B=dot(eye.xz,v.xz),C=dot(eye.xz,eye.xz)-90000.,far=A>1e-5?(-B+sqrt(max(B*B-A*C,0.)))/A:1e4;m=min(m,far);vec3 P=eye+v*m;
      vec3 e=P-him;if(dot(e.xz,e.xz)<2.2&&e.y>.07&&e.y<3.6)return;float px1=m*lens.y*px.y*2.,D=1e4,S=1.,hot=0.;
      for(int i=0;i<${MANY};i++){float L=crackB[i].y;if(L<=0.)continue;float G=crackB[i].z,mend=crackB[i].w,wait=step(G,-.5);G=max(G,0.); /* one that has not opened yet is only a bright line */L=min(L,500.*(1.-mend)*(1.-mend)+2.);vec4 a=crackA[i];vec2 q=P.xz-a.xy;float s=dot(q,a.zw);if(s<.6||s>L)continue;float o=dot(q,vec2(-a.w,a.z)),sc=.55+s*.04;if(abs(o)>sc*7.)continue;
        float y=P.y-crackB[i].x,top=mix((20.+s*.78)*(1.+G*1.4),2.6,wait),h=clamp(1.-max(y,0.)/top,0.,1.),c=log(s+3.)*9.+y/sc*.42+float(i)*31.,x=o-(zig(c)*.85+zig(c*2.7+9.)*.3)*sc*(1.-G*.62)*(1.-wait*.9);
        float wd=(.34+.3*rh(floor(c*1.3)))*(1.-mend*.8);wd=mix(wd,1.75+.25*zig(c*1.7),G)*(1.-wait)*sc*pow(h,.6)*smoothstep(.6,3.,s)*smoothstep(L,L*.8,s);
        float j=floor(c*.42),t=fract(c*.42),sd=rh(j+5.)<.5?-1.:1.,b=abs(x-sd*(t*2.6+G*1.7)*sc-zig(c*3.3)*.22*sc)-wd*mix(.55,.14,G)*(1.-t);b=rh(j+17.)<.62&&t>.03&&h>.02&&mend<.05&&wait<.5?b:1e4;float d=h>0.?min(abs(x)-max(wd,px1*.45*step(.01,h)),b):1e4;if(d/sc<D/S){D=d;S=sc;hot=max(max(G,wait),smoothstep(0.,.15,mend));}}
      if(D>S*2.5)return;vec3 n=normalize(v);if(D<0.){vec2 g=vec2(atan(n.x,n.z)*70.,n.y*80.),c=floor(g);float q=rh(dot(c,vec2(1.,57.31)));float neb=.5+.5*sin(n.x*7.+sin(n.y*9.+n.z*4.)*2.);k=mix(vec3(.018,.006,.05),vec3(.13,.035,.25),neb*neb)+vec3(.02,.12,.15)*smoothstep(.45,1.,sin(n.y*11.-n.x*5.))+vec3(.9,.93,1.)*step(.968,q)*(.3+.8*rh(q*91.));k+=vec3(.34,.2,.62)*exp(D/(S*.4))*hot*.8;}
      k=mix(k,vec3(.8,.72,1.25)+hot*.35,smoothstep(max((.05+.06*hot)*S,px1*(.9+hot*.5)),0.,abs(D))*.95);k+=vec3(.2,.13,.42)*exp(-max(D,0.)/(S*(.35+hot*.35)))*(.4+hot*.35)*step(0.,D);}`,
  /* w is the place in the picture to look at from here: each half has moved along the line, and away from it */
  main: `float asp=px.y/px.x;vec2 p=u-split.xy;p.x*=asp;vec2 L=vec2(cos(split.z),sin(split.z)),N=vec2(-L.y,L.x);float sd=dot(p,N),sg=sd<0.?-1.:1.;gash=abs(sd)-tear.x;
      vec2 mv=(L*split.w+N*tear.x)*sg;mv.x/=asp;w=clamp(u-mv,vec2(.001),vec2(.999));`,
  /* on the one side it is as it was. On the other it is night, and everything is the wrong way round */
  tail: `
      if(gash<0.){vec2 c=floor(u/px/2.);float h=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5);k=vec3(.012,.004,.03)+vec3(.8,.9,1.)*step(.982,h)*(.4+.6*fract(h*91.));}
      k=mix(k,vec3(1.6),tear.y*smoothstep(.007,.0,abs(gash)));k=mix(k,vec3(.86,.8,1.),rent.x);`,
  /* before the crack is drawn, so that it alone keeps its light */
  pale: `k=mix(k,vec3(dot(k,vec3(.3,.55,.15)))*vec3(.6,.58,.86),rent.y*.72);float half2=clamp(split.w/.1,0.,1.)*step(sd,0.);k=mix(k,(vec3(.62)-k*.62).bgr*vec3(.62,.5,1.1)+vec3(.02,.0,.07),half2);`,
};
