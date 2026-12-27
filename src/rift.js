import * as T from 'three';
import { V, clamp, smooth, rnd } from './util.js';

/* THE SEAM. There is one, and most of the time there is none. It has a single blow. He lifts it, the colour goes out of everything, and a blade of light as long as a tower comes down.
   The world opens along that line, from his feet to the edge of it and up the sky, and the two halves slip. What stood in the way is in two, and what lies about is drawn in.
   Then it draws together to a crack, and after a while the crack mends as well, from the far end back to him, and the world is whole. */
const SLIP = .17, GAPE = 1.5, NARROW = 2.3, MEND = 6, WHOLE = 7.6, FAR = 46, SIGHT = 150, MANY = 4;
export const AGES = { GAPE, NARROW, MEND, WHOLE };
export class Rift {
  constructor(o) { Object.assign(this, o, { t: -1, dim: 0, todo: [], scars: [], next: 0 }); const list = () => ({ value: Array.from({ length: MANY }, () => new T.Vector4(0, 0, 0, 1)) }); this.u = { slip: { value: new T.Vector4(0, 1, 0, 0) }, rent: { value: new T.Vector3() }, crackA: list(), crackB: { value: Array.from({ length: MANY }, () => new T.Vector4()) }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() }, him: { value: new T.Vector3() } }; }
  // slip: which way the line runs, how far the halves have slipped, and how near is too near. rent: a flash, how much colour is gone
  // crackA: where it begins, which way it goes. crackB: how high the ground is there, how far it reaches, how wide it gapes, how much of it has mended
  open(h) { if (this.t >= 0 && !this.done) this.part(); this.t = 0; this.done = false; const f = V(Math.sin(h.face), 0, Math.cos(h.face)); this.f = f; this.r = V(-f.z, 0, f.x); this.h = h; this.at = h.pos.clone().addScaledVector(f, .8); this.at.y += 1.15; this.snd.play('rend'); this.snd.play('great'); }
  /** How far ahead a place is, if the blow reaches it. */
  ahead(p, side = 1.35) { const x = p.x - this.h.pos.x, z = p.z - this.h.pos.z, l = Math.hypot(x, z); const w = x * this.f.x + z * this.f.z; return (l < FAR && w > l * Math.cos(side)) || (l < SIGHT && w > l * .94) ? Math.max(l, .01) : 0; }
  off(p) { return (p.x - this.at.x) * this.r.x + (p.z - this.at.z) * this.r.z; }
  part() {
    const { G, snd, f, r } = this, i = this.next++ % MANY; this.done = true; snd.play('boom'); snd.play('cleave'); snd.play('shatter'); this.jolt(.6, 14, .09);
    this.at.copy(this.h.pos).addScaledVector(f, .8); this.at.y += 1.15; this.u.crackA.value[i].set(this.at.x, this.at.z, f.x, f.z); this.u.crackB.value[i].set(this.at.y - 1.15, 2, 0, 0); this.scars = this.scars.filter(s => s.i !== i); this.scars.push(this.now = { i, t: 0, at: this.at.clone(), f: f.clone(), r: r.clone(), puff: 3 });
    for (const g of this.foes()) if (!g.titan && g.state !== 'dead' && this.ahead(g.pos)) { const s = this.off(g.pos) < 0 ? -1 : 1; G.plane = { n: r.clone().multiplyScalar(s).add(V(0, .45, 0)).normalize(), dir: r.clone().multiplyScalar(s).addScaledVector(f, .5).normalize() }; G.at = g.pos.clone().setY(g.pos.y + 1.2 * g.s); g.hit({ dmg: g.boss || g.s > 2 ? 40 : 70, post: 40, push: 5, side: 0, heavy: 1, crush: 1, quiet: 1 }, this.h.pos, 1, G); }
    const hill = this.hill(); if (hill && this.ahead(hill.pos)) hill.sunder(G);
    for (const o of this.birds.all) if (!o.gone && this.ahead(o.pos)) G.fell(o, r.clone(), f.clone());
    this.todo = this.props.filter(k => { if (k.arm || k.top - k.y < .8 || k.top < k.y) return false; const l = this.ahead(V(k.x, 0, k.z)); if (!l) return false; k.away = l; return true; }).concat(this.solids.filter(s => { if (s.r < .3 || !this.crumble.open(s)) return false; const l = this.ahead(V(s.x, 0, s.z)); if (!l || l > FAR) return false; s.away = l; return true; })).sort((a, b) => a.away - b.away).slice(0, 80); // nearest first, going outwards
  }
  /** One crack, as it gets older. */
  age(s, real) {
    const B = this.u.crackB.value[s.i], t = s.t += real, was = t - real; B.y = Math.min(500, B.y + real * (60 + B.y * 12));
    B.z = t < NARROW ? (1 - (1 - clamp(t / .3)) ** 4) * (1 - smooth(clamp((t - GAPE) / (NARROW - GAPE)))) : 0; B.w = t < MEND ? 0 : smooth(clamp((t - MEND) / (WHOLE - MEND)));
    while (s.puff < Math.min(B.y, 60) && t < 1) { const p = s.at.clone().addScaledVector(s.f, s.puff); p.y = this.floor(p.x, p.z) + .2; this.fx.burst('puffs', p, 3, 5, .16 + s.puff * .004, .7, [0xffffff, 0xd9ccff]); this.fx.burst('shards', p, 4, 8, .16, 1.2, [0xb79cf0, 0x5a4a8c, 0xffffff]); s.puff += 3 + s.puff * .1; }
    if (t < GAPE) for (const b of [...this.G.cleaver.loose]) { /* what lies about slides in, and is gone */ if (b.held || b.dead || b.axis || b.t < .5) continue; const p = b.g.position, x = p.x - s.at.x, z = p.z - s.at.z, w = x * s.f.x + z * s.f.z, o = x * s.r.x + z * s.r.z; if (w < 1 || w > 70 || Math.abs(o) > 11) continue; if (Math.abs(o) < .7 + w * .05) { this.G.eat(b); continue; } b.still = false; b.v.addScaledVector(s.r, -Math.sign(o) * 34 * real); if (b.v.y < 1) b.v.y += 26 * real; }
    if (was < GAPE && t >= GAPE) this.snd.play('hum'); if (was < NARROW && t >= NARROW) { this.snd.play('boom'); this.jolt(.22, 4, 0); } if (was < MEND && t >= MEND) this.snd.play('chill');
    if (t < WHOLE) return true; B.set(0, 0, 0, 0); return false;
  }
  update(real, now) {
    const h = this.hero, winding = h.state === 'swing' && h.mv.rift && this.t < 0 && h.t < h.mv.live[1], S = this.u.slip.value, W = this.u.rent.value, wide = this.now && this.now.t < GAPE; this.dim += ((winding || (this.t >= 0 && !this.done) ? 1 : wide ? .75 : 0) - this.dim) * (1 - Math.exp(-(winding ? 6 : 4) * real));
    this.u.eye.value.copy(this.cam.position); this.u.turn.value.setFromMatrix4(this.cam.matrixWorld); this.u.him.value.copy(h.root.position);
    if (this.t >= 0) { this.t += real; if (this.t >= SLIP && !this.done) this.part(); if (this.t > SLIP + .6) this.t = -1; }
    this.scars = this.scars.filter(s => this.age(s, real)); const s = this.now, g = s && s.t < NARROW ? this.u.crackB.value[s.i].z : 0; if (s) S.set(s.f.x, s.f.z, g * .03, this.cam.position.distanceTo(h.root.position) + 1.6); W.x = s ? Math.exp(-s.t * 9) * (s.t < .8 ? .3 : 0) : 0; W.y = this.dim;
    for (let i = 0; i < 2 && this.todo.length; i++) { let k = this.todo.shift(); if (!k.parts) k = this.crumble.open(k) ? this.crumble.wake(k) : null; if (!k || k.top < k.y || k.top - k.y < .8) continue; const side = Math.sign(this.off(k)) || 1, n = V(0, 1, 0).addScaledVector(this.r, side * rnd(.3, .7)).normalize(), d = this.r.clone().multiplyScalar(side).addScaledVector(this.f, .4).normalize(), l = this.G.cleaver.cut(k, k.y + (k.top - k.y) * rnd(.3, .55), n, d, now) ?? []; k.back = now + WHOLE + 3; /* and when the crack has mended, so has this */ for (const o of l) if (o && !o.dead && !o.axis) o.v.addScaledVector(d, 2.5); if (k.leaf !== undefined) this.fx.burst('shards', V(k.x, k.top + 1, k.z), 10, 5, .14, 1.2, [k.leaf, 0xffffff]); }
  }
}
export const RENT = {
  head: `uniform vec4 slip;uniform vec3 rent;vec2 w;uniform vec4 crackA[${MANY}];uniform vec4 crackB[${MANY}];uniform vec3 eye,him;uniform mat3 turn;
    float rh(float n){return fract(sin(n*78.233+3.7)*43758.5453);}
    float zig(float c){float i=floor(c);return mix(rh(i),rh(i+1.),c-i)*2.-1.;}
    /* m is how far off the thing in the picture is. Whatever stands within the crack is not there any more: one looks through it at somewhere else */
    void crack(inout vec3 k,float m){if(crackB[0].y+crackB[1].y+crackB[2].y+crackB[3].y<=0.)return;vec3 v=turn*vec3((u*2.-1.)*lens,-1.);float A=dot(v.xz,v.xz),B=dot(eye.xz,v.xz),C=dot(eye.xz,eye.xz)-90000.,far=A>1e-5?(-B+sqrt(max(B*B-A*C,0.)))/A:1e4;m=min(m,far);vec3 P=eye+v*m;
      vec3 e=P-him;if(dot(e.xz,e.xz)<2.2&&e.y>.07&&e.y<3.6)return;float px1=m*lens.y*px.y*2.,D=1e4,S=1.,hot=0.;
      for(int i=0;i<${MANY};i++){float L=crackB[i].y;if(L<=0.)continue;float G=crackB[i].z,mend=crackB[i].w;L=min(L,500.*(1.-mend)*(1.-mend)+2.);vec4 a=crackA[i];vec2 q=P.xz-a.xy;float s=dot(q,a.zw);if(s<.6||s>L)continue;float o=dot(q,vec2(-a.w,a.z)),sc=.55+s*.04;if(abs(o)>sc*7.)continue;
        float y=P.y-crackB[i].x,top=(20.+s*.78)*(1.+G*1.4),h=clamp(1.-max(y,0.)/top,0.,1.),c=log(s+3.)*9.+y/sc*.42+float(i)*31.,x=o-(zig(c)*.85+zig(c*2.7+9.)*.3)*sc*(1.-G*.62);
        float wd=(.34+.3*rh(floor(c*1.3)))*(1.-mend*.8);wd=mix(wd,1.75+.25*zig(c*1.7),G)*sc*pow(h,.6)*smoothstep(.6,3.,s)*smoothstep(L,L*.8,s);
        float j=floor(c*.42),t=fract(c*.42),sd=rh(j+5.)<.5?-1.:1.,b=abs(x-sd*(t*2.6+G*1.7)*sc-zig(c*3.3)*.22*sc)-wd*mix(.55,.14,G)*(1.-t);b=rh(j+17.)<.62&&t>.03&&h>.02&&mend<.05?b:1e4;float d=h>0.?min(abs(x)-max(wd,px1*.45*step(.01,h)),b):1e4;if(d/sc<D/S){D=d;S=sc;hot=max(G,smoothstep(0.,.15,mend));}}
      if(D>S*2.5)return;vec3 n=normalize(v);if(D<0.){vec2 g=vec2(atan(n.x,n.z)*70.,n.y*80.),c=floor(g);float q=rh(dot(c,vec2(1.,57.31)));float neb=.5+.5*sin(n.x*7.+sin(n.y*9.+n.z*4.)*2.);k=mix(vec3(.018,.006,.05),vec3(.13,.035,.25),neb*neb)+vec3(.02,.12,.15)*smoothstep(.45,1.,sin(n.y*11.-n.x*5.))+vec3(.9,.93,1.)*step(.968,q)*(.3+.8*rh(q*91.));k+=vec3(.34,.2,.62)*exp(D/(S*.4))*hot*.8;}
      k=mix(k,vec3(.8,.72,1.25)+hot*.35,smoothstep(max((.05+.06*hot)*S,px1*(.9+hot*.5)),0.,abs(D))*.95);k+=vec3(.2,.13,.42)*exp(-max(D,0.)/(S*(.35+hot*.35)))*(.4+hot*.35)*step(0.,D);}`,
  /* w is the place in the picture to look at from here: on one side of the line the world has gone up a little, and on the other down */
  main: `w=u;if(slip.z>.0002&&z(vec2(0.))>slip.w){vec3 v0=turn*vec3((u*2.-1.)*lens,-1.);w.y+=(dot(v0.xz,vec2(-slip.y,slip.x))<0.?-1.:1.)*slip.z*smoothstep(0.,.45,dot(normalize(v0).xz,slip.xy));w=clamp(w,vec2(.001),vec2(.999));if(z(vec2(0.))<slip.w)w=u;}`,
  tail: `k=mix(k,vec3(.86,.8,1.),rent.x);`,
  /* before the crack is drawn, so that it alone keeps its light */
  pale: `k=mix(k,vec3(dot(k,vec3(.3,.55,.15)))*vec3(.6,.58,.86),rent.y*.72);`,
};
