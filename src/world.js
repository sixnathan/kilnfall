import * as T from 'three';
import { V, C, mat, mesh, facet, veil, closed, clamp, smooth, rnd } from './util.js';
import { RADIUS, POND, height, solids } from './land.js';
import { places, pots } from './places.js';
import { Cleaver, props, RAW } from './cleave.js';
export const uniforms = { time: { value: 0 }, hero: { value: V() } };
function kiln(scene, x, z, s, m) {
  const g = new T.Group(); g.position.set(x, height(x, z) - .2, z); g.scale.setScalar(s); scene.add(g);
  const prof = [[2.3, 0], [2.5, 1], [2.1, 2.3], [1, 3.4], [.72, 4.2], [.62, 7], [.85, 7.1], [.85, 7.5], [.5, 7.5]];
  mesh(new T.LatheGeometry(closed(prof, .3), 9), m, 0, 0, 0, g);
  const mouth = mesh(new T.CylinderGeometry(.75, .75, .3, 8), new T.MeshBasicMaterial({ color: C.ink }), 0, .95, 2.3, g);
  mouth.rotation.x = Math.PI / 2;
  const solid = { x, z, r: 2.5 * s, neck: g.position.y + 3.2 * s, y: g.position.y, s, prof, lid: .85 * s, top: g.position.y + 7.5 * s, climb: true }; solids.push(solid); props.push({ x, z, y: g.position.y, top: solid.top, r: 2.5 * s, parts: [g], solid, cap: RAW.ember, big: true });
  return { mouth, top: V(x, g.position.y + 7.5 * s, z), lit: false };
}
export function build(scene) {
  scene.fog = new T.Fog(0xf59a7c, 32, 105);
  const sky = new T.Mesh(new T.SphereGeometry(160, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){vec3 d=normalize(p);float h=floor(clamp(d.y*1.6+.1,0.,1.)*9.)/9.;
      vec3 c=mix(vec3(.92,.32,.2),vec3(.16,.36,.46),smoothstep(0.,.75,h));
      float s=dot(d,normalize(vec3(-.55,.3,.78)));c=mix(c,vec3(1.,.72,.36),step(.985,s));
      gl_FragColor=vec4(c,1.);}` }));
  scene.add(sky);
  scene.add(new T.HemisphereLight(0xffc9a8, 0x4d4a8c, 1.5));
  const sun = new T.DirectionalLight(0xffd9a0, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 80 }); sun.shadow.bias = -.002; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);

  const g = new T.PlaneGeometry(170, 170, 150, 150).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals(); const f = g, q = f.attributes.position, cols = new Float32Array(q.count * 3), c = new T.Color(), c2 = new T.Color();
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), z = q.getZ(i), y = q.getY(i), r = Math.hypot(x, z);
    // broad washes of colour that run into one another: sand, a teal hollow, dusk on the dunes
    c.set(0xe9b08c).lerp(c2.set(0x35908c), smooth(clamp((-.5 - y) / .5))).lerp(c2.set(0xc4605a), smooth(clamp((r - RADIUS + 3) / 5))).lerp(c2.set(0x6d3a66), smooth(clamp((r - RADIUS - 4) / 16))); // trodden paths lead from the middle to each place
    let near = 9; for (const [a, b] of [[POND.x, POND.z], [18, -4], [-14, -23], [18, 24]]) { const l = a * a + b * b, t = clamp((x * a + z * b) / l, 0, .86), bend = Math.sin(t * 6) * 1.2; near = Math.min(near, Math.hypot(x - a * t + b / Math.sqrt(l) * bend, z - b * t - a / Math.sqrt(l) * bend)); }
    c.lerp(c2.set(0xc98468), smooth(clamp((2.3 - near) / 1.6)) * .75); c.toArray(cols, i * 3);
  }
  f.setAttribute('color', new T.BufferAttribute(cols, 3));
  const ground = new T.Mesh(f, mat(0xffffff, { vertexColors: true })); ground.receiveShadow = true; scene.add(ground);

  const brick = veil(mat(0xb04a4a), 1), pale = veil(mat(0xe9c7a0), 1);
  const home = kiln(scene, 0, -9, 1.25, pale);
  [[-27, -20], [25, -27], [33, 14], [-34, 15], [4, 37], [-12, -50], [48, -20], [-52, -8], [26, 52]].forEach(([x, z], i) => kiln(scene, x, z, .8 + (i % 3) * .3, brick));

  const alive = places(scene, uniforms), taken = (x, z, m) => Math.hypot(x, z) < 6.5 || Math.hypot(x - POND.x, z - POND.z) < POND.r - .4 || solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + m);

  // glaze-reeds: they sway, and lean away from whoever walks through
  const blade = new T.ConeGeometry(.055, 1, 3, 3).translate(0, .5, 0), rm = mat(0x2f8f8c);
  rm.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'uniform float time;uniform vec3 hero;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 at=instanceMatrix[3].xyz;float k=position.y*position.y;vec2 a=at.xz-hero.xz;float gust=.5+.5*sin(at.x*.16+at.z*.07+time*.9)*sin(time*.23+at.z*.05);float n=length(a);
      transformed.xz+=k*(vec2(sin(time*1.7+at.x*.6),cos(time*1.3+at.z*.5))*.07*(.4+gust)-vec2(.3,.06)*gust+a/max(n,.1)*smoothstep(1.6,.2,n)*.8);`); };
  const N = 1900, reeds = new T.InstancedMesh(facet(blade), rm, N), o = new T.Object3D();
  for (let i = 0; i < N; i++) {
    const b = Math.floor(i / 50), a = b * 2.4, R = 13 + (b * 7.3) % 28, w = rnd(6.28), s = Math.sqrt(rnd()) * 2.3, shore = b < 9; // nine clumps stand round the pond
    const x = (shore ? POND.x + Math.cos(b * .7) * (POND.r + .9) : Math.cos(a) * R) + Math.cos(w) * s * (shore ? .7 : 1), z = (shore ? POND.z + Math.sin(b * .7) * (POND.r + .9) : Math.sin(a) * R) + Math.sin(w) * s * (shore ? .7 : 1);
    o.position.set(x, height(x, z) - .05, z); o.scale.set(1, rnd(.6, 1.35), 1); if (taken(x, z, .1)) o.scale.setScalar(0); o.rotation.y = rnd(6); o.updateMatrix(); reeds.setMatrixAt(i, o.matrix);
    reeds.setColorAt(i, c.set([0xffffff, 0xbdf5d8, 0xffd9a0][i % 7 ? i % 2 : 2]));
  }
  reeds.frustumCulled = false; scene.add(reeds);
  // reeds can be mown; the stubs grow back
  const M = reeds.instanceMatrix, full = Float32Array.from(M.array), stub = new Map(), tall = (i, k) => { for (const j of [4, 5, 6]) M.array[i * 16 + j] = full[i * 16 + j] * k; M.needsUpdate = true; };
  const mow = (now, near, test) => { const cut = []; for (let i = 0; i < N; i++) { const j = i * 16; if (!full[j + 5] || stub.has(i)) continue; const x = full[j + 12], z = full[j + 14]; if (Math.abs(x - near.x) > 6 || Math.abs(z - near.z) > 6 || !test(x, z)) continue; stub.set(i, now); tall(i, .22); cut.push(V(x, full[j + 13] + .4, z)); } return cut; };
  const grow = now => { for (const [i, t] of stub) { const k = clamp((now - t - 12) / 6); if (k > 0) tall(i, .22 + .78 * smooth(k)); if (k === 1) stub.delete(i); } };
  for (let i = 0; i < 14; i++) { // shards of old pots, half buried
    const a = rnd(6.28), r = rnd(11, 43), x = Math.cos(a) * r, z = Math.sin(a) * r; if (taken(x, z, 1)) continue;
    const m = mesh(new T.CylinderGeometry(rnd(.4, .8), rnd(.3, .5), rnd(.5, 1.1), 7, 1, true, 0, rnd(2, 5)), i % 4 ? brick : pale, x, height(x, z) + .1, z, scene);
    m.material.side = T.DoubleSide; m.rotation.set(rnd(-.6, .6), rnd(6), rnd(-.6, .6));
  }
  return { sky, sun, home, alive: t => { alive(t); grow(t); }, pots, mow, cleaver: new Cleaver(scene) };
}
