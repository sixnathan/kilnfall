import * as T from 'three';
import { forge, spec, any, KINDS_OF } from './arms.js';
import { height, solids, SITES } from './land.js';
import { props, RAW } from './cleave.js';

/** Stand a blade of this kind in the ground at k, in place of what was there. */
export function setIn(k, kind, scene) {
  k.parts?.forEach(o => scene.remove(o)); const g = forge(kind), l = spec(kind).len, deep = Math.min(.9, l * .3); g.position.set(k.x, k.y + l - deep, k.z); g.rotation.set(Math.PI + (k.tx || 0), k.turn || 0, k.tz || 0); scene.add(g); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  k.arm = kind; k.parts = [g]; if (kind === 'seam') { for (const [r, c, a] of [[.05, 0xffffff, .6], [.24, 0xcdbcff, .2], [.6, 0xb79cf0, .1]]) { const o = new T.Mesh(new T.CylinderGeometry(r, r, 160, 10, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: a, fog: false, depthWrite: false })); o.position.set(k.x, k.y + 80, k.z); scene.add(o); k.parts.push(o); } g.rotation.set(Math.PI, k.turn || 0, 0); } /* it stands dead straight in a shaft of light that can be seen from anywhere */ k.top = k.y + l - deep + .5; k.solid.top = k.top; return k;
}
/** Where they stand: one of each round the courtyard, and more where the war was. */
const SPOTS = [[8.5, 9, 'falchion'], [-9.5, 7.5, 'glaive'], [-10, -7, 'reed'], [9.5, -8, 'monolith'], [13, 1, 'axe'], [-13, 0, 'flamberge'], [1, 14, 'hammer'], [-46, -49, 'long'], [92, 23.5, 'hammer'], [-14, 80, 'bough'], [8, -84, 'mirror'], [-30, 62, 'rime'], [1, -46, 'crescent'], [78, 50, 'saw'], [-80, 40, 'scythe'], [30, 84, 'needle'], [46, 40, 'anchor'], [48, -66, 'cleaver'], [17, -10, 'fang'], [-17, 10, 'club'], [16, 18, 'pike'], [-18, -18, 'twinblade'], [-5, -17, 'comet'], [32, -8, 'mace'], [-34, 30, 'spade'], [36, 24, 'wheel'], [-40, -20, 'gate'], [20, 48, 'fan'], [-8, 44, 'oar'], [60, -4, 'horse'], [-64, 46, 'lantern'], [16, -62, 'trident'], [-52, 74, 'jaw'], [70, 40, 'banner'], [-80, -30, 'sickle'], [98, -36, 'pick'], [-6, 12, 'fish'], [6, -13, 'umbrella'], [12, -16, 'drill'], [-15, -11, 'whip'], [19, 8, 'fist'], [-20, 2, 'mimic'], [26, -26, 'broom'], [-28, -34, 'snake'], [-30, 14, 'scissors'], [44, 8, 'flail'], [8, 34, 'eye'], [-46, 20, 'hand'], [34, 60, 'sails'], [-12, -60, 'hive'], [64, 10, 'fork']];
export function plantAll(scene) {
  const { x: X, z: Z } = SITES.swords, kinds = KINDS_OF.filter(k => k !== 'great'); let n = 0;
  const put = (x, z, kind, up) => { let a = 0; while (a < 12 && solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + .7)) { x += Math.sin(a * 2.4) * .8; z += Math.cos(a * 2.4) * .8; a++; } const i = n++, solid = { x, z, r: .2, top: 0 }, k = { x, z, y: up ?? height(x, z), r: .2, solid, cap: RAW.clay, turn: i * 1.3, tx: Math.sin(i * 3) * .13, tz: Math.cos(i * 5) * .13 }; solids.push(solid); props.push(setIn(k, kind, scene)); };
  for (const [x, z, k] of SPOTS) put(x, z, any(k));
  // THE SEAM: one visit in fifteen it stands somewhere far from here. An address that ends in #seam always has it, close by
  if (location.hash === '#seam') put(3, 8, 'seam'); else if (Math.random() < 1 / 15) { const l = [[-96, 66], [104, 52], [-104, -62], [34, -108], [-34, 112], [112, -70]]; put(...l[Math.floor(Math.random() * l.length)], 'seam'); }
  let i = 0; for (const k of props) if (!k.arm && !k.solid.climb && k.parts?.length === 1 && Math.hypot(k.x - X, k.z - Z) < 21 && k.r < .33 && k.top - k.y > 1.2 && k.parts[0].children.length === 5) { k.r = .2; k.turn = i * 1.3; k.tx = Math.sin(i * 3) * .13; k.tz = Math.cos(i * 5) * .13; setIn(k, any(kinds[(i++ * 8 + 3) % kinds.length]), scene); } // every one that is not a tower
  const left = []; return (x, z, kind, y) => { if (kind) { put(x, z, kind, y); return props[props.length - 1]; } put(x, z, Math.random() < 1 / 150 ? 'seam' : any()); left.push(props[props.length - 1]); if (left.length > 9) { const o = left.shift(); if (!o.first) { o.parts.forEach(q => scene.remove(q)); solids.splice(solids.indexOf(o.solid), 1); props.splice(props.indexOf(o), 1); } } }; // what a fallen one leaves behind
}
