import * as T from 'three';
import { V, C, mat, mesh, facet, veil, closed, clamp, lerp, smooth, rnd } from './util.js';
import { RADIUS, POND, SITES, height, solids } from './land.js';
import { places, pots, lamps } from './places.js';
import { Cleaver, props, RAW } from './cleave.js';
export const uniforms = { time: { value: 0 }, hero: { value: V() } };
const mouths = [];
function kiln(scene, x, z, s, m) {
  const g = new T.Group(); g.position.set(x, height(x, z) - .2, z); g.scale.setScalar(s); scene.add(g);
  const prof = [[2.3, 0], [2.5, 1], [2.1, 2.3], [1, 3.4], [.72, 4.2], [.62, 7], [.85, 7.1], [.85, 7.5], [.5, 7.5]];
  mesh(new T.LatheGeometry(closed(prof, .3), 9), m, 0, 0, 0, g);
  const mouth = mesh(new T.CylinderGeometry(.75, .75, .3, 8), veil(new T.MeshBasicMaterial({ color: C.ink }), 1), 0, .95, 2.3, g);
  mouth.rotation.x = Math.PI / 2; mouths.push(mouth);
  const solid = { x, z, r: 2.5 * s, neck: g.position.y + 3.2 * s, y: g.position.y, s, prof, lid: .85 * s, top: g.position.y + 7.5 * s, climb: true }; solids.push(solid); props.push({ x, z, y: g.position.y, top: solid.top, r: 2.5 * s, parts: [g], solid, cap: RAW.ember, big: true });
  return { mouth, top: V(x, g.position.y + 7.5 * s, z), lit: false };
}
export function build(scene) {
  scene.fog = new T.Fog(0xf59a7c, 38, 185);
  const sky = new T.Mesh(new T.SphereGeometry(300, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { low: { value: new T.Color() }, high: { value: new T.Color() }, disc: { value: new T.Color() }, to: { value: V(0, 1, 0) }, star: { value: 0 }, time: uniforms.time },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 low,high,disc,to;uniform float star,time;float hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}void main(){vec3 d=normalize(p);float h=floor(clamp(d.y*1.6+.1,0.,1.)*9.)/9.;
      vec3 c=mix(low,high,smoothstep(0.,.75,h));vec3 q=floor(d*150.);float n=fract(sin(dot(q,vec3(12.99,78.23,37.72)))*43758.5);c+=star*step(.9975,n)*smoothstep(.02,.35,d.y)*vec3(.75,.8,1.);
      float s=dot(d,to);c=mix(c,disc,step(mix(.985,.9925,star),s));
      if(d.y>.03){vec2 w=d.xz/(d.y+.16);w=vec2(w.x*.55+time*.006,w.y*1.5);float k=ns(w)*.6+ns(w*2.3+7.)*.28+ns(w*5.1)*.12,a=smoothstep(.03,.12,d.y);vec3 lit=mix(low,disc,.3);c=mix(c,mix(c,lit,.42-star*.26),step(.6,k*a));c=mix(c,mix(c,lit,.4-star*.24),step(.69,k*a));}
      gl_FragColor=vec4(c,1.);}` }));
  scene.add(sky);
  const dome = new T.HemisphereLight(0xffc9a8, 0x4d4a8c, 1.5); scene.add(dome);
  const sun = new T.DirectionalLight(0xffd9a0, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 80 }); sun.shadow.bias = -.002; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);

  const g = new T.PlaneGeometry(2, 2, 224, 224).rotateX(-Math.PI / 2), p = g.attributes.position, span = u => { const a = Math.abs(u); return Math.sign(u) * (a < .9 ? a / .9 * 120 : 120 + (a - .9) * 700); }; for (let i = 0; i < p.count; i++) { p.setX(i, span(p.getX(i))); p.setZ(i, span(p.getZ(i))); } // fine where he walks, coarse beyond
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals(); const f = g, q = f.attributes.position, cols = new Float32Array(q.count * 3), c = new T.Color(), c2 = new T.Color();
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), z = q.getZ(i), y = q.getY(i), r = Math.hypot(x, z);
    // broad washes of colour that run into one another: sand, a teal hollow, dusk on the dunes
    c.set(0xe9b08c).lerp(c2.set(0x35908c), smooth(clamp((-.5 - y) / .5))).lerp(c2.set(0xc4605a), smooth(clamp((r - RADIUS + 3) / 5))).lerp(c2.set(0x6d3a66), smooth(clamp((r - RADIUS - 4) / 16))); // trodden paths lead from the middle to each place
    let near = 9; for (const [a, b] of [POND, ...Object.values(SITES)].map(s => [s.x, s.z])) { const l = a * a + b * b, t = clamp((x * a + z * b) / l, 0, .88), bend = Math.sin(t * 9) * 2.4; near = Math.min(near, Math.hypot(x - a * t + b / Math.sqrt(l) * bend, z - b * t - a / Math.sqrt(l) * bend)); }
    c.lerp(c2.set(0xc98468), smooth(clamp((2.3 - near) / 1.6)) * .75); c.toArray(cols, i * 3);
  }
  f.setAttribute('color', new T.BufferAttribute(cols, 3));
  const sand = mat(0xffffff, { vertexColors: true }); // wind-combed ripples close by, and the shadows of clouds going over
  sand.onBeforeCompile = s => { s.uniforms.time = uniforms.time; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = 'varying vec3 vW;uniform float time;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {vec2 p=vW.xz;float far=length(vViewPosition),cl=sin(p.x*.041+time*.045+sin(p.y*.037)*1.5)*sin(p.y*.053-time*.021+sin(p.x*.031+2.)*1.6);
      float pat=sin(p.x*.17+1.)*sin(p.y*.14+sin(p.x*.09)*2.),rp=sin(p.y*4.2+p.x*1.7+sin(p.x*.9+p.y*.3)*1.3+sin(p.y*.4)*2.);
      diffuseColor.rgb*=1.+.1*step(.72,rp)*step(.12,pat)*(1.-smoothstep(12.,24.,far));diffuseColor.rgb*=1.-.17*step(.34,cl)-.07*step(.27,cl);}`); };
  const ground = new T.Mesh(f, sand); ground.receiveShadow = true; scene.add(ground);

  const brick = veil(mat(0xb04a4a), 1), pale = veil(mat(0xe9c7a0), 1);
  const home = kiln(scene, 0, -9, 1.25, pale);
  [[-34, -30], [28, -34], [30, 24], [-42, 20], [6, 46], [-14, -84], [74, -14], [-92, -50], [62, 88], [-74, 74], [128, -56], [-134, 10], [-60, 122], [118, 60]].forEach(([x, z], i) => kiln(scene, x, z, .8 + (i % 3) * .3, brick));

  const alive = places(scene, uniforms), taken = (x, z, m) => Math.hypot(x, z) < 6.5 || Math.hypot(x - POND.x, z - POND.z) < POND.r - .4 || solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + m);

  // glaze-reeds: they sway, and lean away from whoever walks through
  const blade = new T.ConeGeometry(.055, 1, 3, 3).translate(0, .5, 0), rm = mat(0x2f8f8c);
  rm.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'uniform float time;uniform vec3 hero;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 at=instanceMatrix[3].xyz;float k=position.y*position.y;vec2 a=at.xz-hero.xz;float gust=.5+.5*sin(at.x*.16+at.z*.07+time*.9)*sin(time*.23+at.z*.05);float n=length(a);
      transformed.xz+=k*(vec2(sin(time*1.7+at.x*.6),cos(time*1.3+at.z*.5))*.07*(.4+gust)-vec2(.3,.06)*gust+a/max(n,.1)*smoothstep(1.6,.2,n)*.8);`); };
  const N = 4400, reeds = new T.InstancedMesh(facet(blade), rm, N), o = new T.Object3D();
  for (let i = 0; i < N; i++) {
    const b = Math.floor(i / 50), a = b * 2.4, R = 13 + (b * 11.7) % 92, w = rnd(6.28), s = Math.sqrt(rnd()) * 2.3, shore = b < 9; // nine clumps stand round the pond
    const x = (shore ? POND.x + Math.cos(b * .7) * (POND.r + .9) : Math.cos(a) * R) + Math.cos(w) * s * (shore ? .7 : 1), z = (shore ? POND.z + Math.sin(b * .7) * (POND.r + .9) : Math.sin(a) * R) + Math.sin(w) * s * (shore ? .7 : 1);
    o.position.set(x, height(x, z) - .05, z); o.scale.set(1, rnd(.6, 1.35), 1); if (taken(x, z, .1)) o.scale.setScalar(0); o.rotation.y = rnd(6); o.updateMatrix(); reeds.setMatrixAt(i, o.matrix);
    reeds.setColorAt(i, c.set([0xffffff, 0xbdf5d8, 0xffd9a0][i % 7 ? i % 2 : 2]));
  }
  reeds.frustumCulled = false; scene.add(reeds);
  // reeds can be mown; the stubs grow back
  const M = reeds.instanceMatrix, full = Float32Array.from(M.array), stub = new Map(), tall = (i, k) => { for (const j of [4, 5, 6]) M.array[i * 16 + j] = full[i * 16 + j] * k; M.needsUpdate = true; };
  const mow = (now, near, test) => { const cut = []; for (let i = 0; i < N; i++) { const j = i * 16; if (!full[j + 5] || stub.has(i)) continue; const x = full[j + 12], z = full[j + 14]; if (Math.abs(x - near.x) > 6 || Math.abs(z - near.z) > 6 || !test(x, z)) continue; stub.set(i, now); tall(i, .22); cut.push(V(x, full[j + 13] + .4, z)); } return cut; };
  const grow = now => { for (const [i, t] of stub) { const k = clamp((now - t - 12) / 6); if (k > 0) tall(i, .22 + .78 * smooth(k)); if (k === 1) stub.delete(i); } };
  for (let i = 0; i < 44; i++) { // shards of old pots, half buried
    const a = rnd(6.28), r = rnd(11, 105), x = Math.cos(a) * r, z = Math.sin(a) * r; if (taken(x, z, 1)) continue;
    const m = mesh(new T.CylinderGeometry(rnd(.4, .8), rnd(.3, .5), rnd(.5, 1.1), 7, 1, true, 0, rnd(2, 5)), i % 4 ? brick : pale, x, height(x, z) + .1, z, scene);
    m.material.side = T.DoubleSide; m.rotation.set(rnd(-.6, .6), rnd(6), rnd(-.6, .6));
  }
  /* One day takes seven minutes and starts in the evening. Each row: when, horizon, zenith, haze, light from above, light from below and how much, sun or moon and how much, how much night. */
  const L = (r, g, b) => new T.Color(r, g, b), H = h => new T.Color(h), evening = [L(.92, .32, .2), L(.16, .36, .46), H(0xf59a7c), H(0xffc9a8), H(0x4d4a8c), 1.5, H(0xffd9a0), 3.1, 0], dark = [L(.075, .12, .27), L(.012, .025, .085), H(0x35427a), H(0x8fa6ea), H(0x3a3168), 1.35, H(0xb4c8ff), 1.7, 1];
  const DAY = [[0, ...evening], [.14, ...evening], [.21, L(.5, .13, .22), L(.05, .1, .24), H(0x8a4a6c), H(0xb897c8), H(0x453a78), 1.45, H(0xff9a78), 0, .5], [.29, ...dark], [.55, ...dark], [.62, L(.55, .3, .4), L(.1, .16, .34), H(0x9a7396), H(0xc4b4dc), H(0x54508c), 1.45, H(0xffc0a0), 0, .4], [.7, L(.98, .55, .4), L(.24, .4, .58), H(0xf2b09a), H(0xffd8c4), H(0x6a6498), 1.5, H(0xffd0a8), 2.7, 0], [.84, L(.95, .74, .5), L(.12, .45, .6), H(0xefc79a), H(0xffeccc), H(0x6f7aa8), 1.6, H(0xfff0cc), 3.2, 0], [1, ...evening]], mix = new T.Color(), hearth = H(C.ember), cold = H(C.ink), self = { night: 0 };
  const light = (now, at) => { const t = now / 420 % 1; let i = 0; while (t > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], k = smooth(clamp((t - a[0]) / (b[0] - a[0]))), col = n => mix.copy(a[n]).lerp(b[n], k), num = n => lerp(a[n], b[n], k), U = sky.material.uniforms, moon = t > .21 && t < .62;
    U.low.value.copy(col(1)); U.high.value.copy(col(2)); scene.fog.color.copy(col(3)); dome.color.copy(col(4)); dome.groundColor.copy(col(5)); dome.intensity = num(6); sun.color.copy(col(7)); sun.intensity = num(8); const n = self.night = num(9); U.star.value = clamp(n * 1.6 - .5); U.disc.value.copy(moon ? mix.setRGB(.8, .88, 1) : mix.setRGB(1, .72, .36));
    const u = moon ? (t - .21) / .41 : t > .6 ? (t - .62) / .59 : (t + .38) / .59, up = Math.sin(clamp(u) * Math.PI); U.to.value.set(moon ? .62 : -.55, moon ? -.12 + up * .62 : -.1 + Math.min(up * .75, .55) * (t < .21 ? .95 : 1), moon ? .6 : .78).normalize(); if (moon) sun.position.copy(at).add(V(24, 24, 18)); else sun.position.copy(at).add(V(-22, 24, 20));
    for (const m of [...mouths, ...lamps]) m.material.color.copy(cold).lerp(hearth, clamp(n * 1.5) * (.82 + .18 * Math.sin(now * 9 + m.id) * Math.sin(now * 5.3))); };
  return Object.assign(self, { light, sky, sun, home, alive: t => { alive(t); grow(t); }, pots, mow, cleaver: new Cleaver(scene) });
}
