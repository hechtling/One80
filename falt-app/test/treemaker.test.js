import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, TEMPLATES } from '../js/tree.js';
import { treeInfo, flapsOf, packLeaves, packBoundary, treeMakerCP } from '../js/treemaker.js';
import { checkFoldability } from '../js/check.js';
import { FoldSim } from '../js/sim.js';

const star = L => ({ nodes: [{ name: 'c' }, ...L.map((_, i) => ({ name: 'l' + i }))], edges: L.map((l, i) => ({ a: 0, b: i + 1, length: l })) });
function randomParams(t, seed) {
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296), p = {};
  for (const [k, d] of Object.entries(TEMPLATES[t].params)) p[k] = d.min + Math.round(r() * (d.max - d.min) / d.step) * d.step;
  return p;
}
const trees = [['vierbeiner', {}], ['vogel', {}], ['insekt', {}], ['insekt', randomParams('insekt', 5)], ['vierbeiner', randomParams('vierbeiner', 11)]];

test('Schritt 1: Klappen = Blatt bis Verzweigung, Ohren eigene Klappen', () => {
  const t = buildTree('vierbeiner', { hals: 0.4, kopf: 0.35, ohren: 2, ohrlaenge: 0.2, beine: 0.6, schwanz: 0.5 });
  const f = Object.fromEntries(flapsOf(t).map(x => [x.name, x.length]));
  assert.equal(f['Ohr 1'], 0.2); assert.equal(f['Kopf'], 0.35); assert.equal(f['Hinterbein links'], 0.6); assert.equal(f['Schwanz'], 0.5);
  const g = flapsOf(buildTree('vierbeiner', { ohren: 0, hals: 0.4, kopf: 0.35 }));
  assert.ok(Math.abs(g.find(x => x.name === 'Kopf').length - 0.75) < 1e-9); // ohne Ohren: Hals + Kopf
});

for (const [name, params] of trees) test(`Schritt 2: Packing hält alle Abstände ein (${name} ${JSON.stringify(params).slice(0, 40)})`, () => {
  const info = treeInfo(buildTree(name, params)), D = info.leaves.map(i => info.leaves.map(j => info.dist[i][j]));
  const chk = (pos, scale, D) => {
    assert.ok(scale > 0.05, `Maßstab ${scale}`);
    for (const p of pos) assert.ok(p.every(v => v >= 0 && v <= 1));
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++)
      assert.ok(Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]) >= scale * D[i][j] - 1e-12);
  };
  const a = packLeaves(D); chk(a.pos, a.scale, D);
  const b = packBoundary(info); chk(b.pos, b.scale, b.order.map(i => b.order.map(j => info.dist[i][j])));
  for (const p of b.pos) assert.ok(p.some(v => v === 0 || v === 1), 'Blatt am Rand');
});

for (const L of [[1, 1, 1, 1], [1, 0.8, 1, 0.8], [1, 1, 0.5], [1, 1, 1]]) test(`Schritte 3–5: Stern ${L} → Universal-Molekül, gültiger CP, faltet mit richtigen Klappen`, () => {
  const g = treeMakerCP(star(L)), { P, s, info } = g.layout;
  for (const p of P.values()) assert.ok(p.some(v => v === 0 || v === 1)); // alle Blätter am Rand
  assert.ok(checkFoldability(g.fold).ok);
  const sim = new FoldSim(g.fold);
  for (let p = 0.05; p <= 1.0001; p += 0.05) { sim.setPercent(p); sim.run(800); }
  sim.run(3000);
  assert.ok(sim.strain() < 0.02, `Dehnung ${sim.strain()}`);
  // Klappenlängen in der Grundform: Spitze → Fußpunkt des Verzweigungs-Scharniers
  const V = g.fold.vertices_coords, X = i => [0, 1, 2].map(k => sim.pos[3 * i + k]);
  const vid = p => V.findIndex(v => Math.hypot(v[0] + 0.5 - p[0], v[1] + 0.5 - p[1]) < 1e-7);
  // (Baum mit Stubs: Klappe = Blatt bis zum nächsten Verzweigungsknoten; längere Pfade über Scharniere)
  const pathNodesHas = (inf, a, b, len) => Math.abs(Math.hypot(P.get(a)[0] - P.get(b)[0], P.get(a)[1] - P.get(b)[1]) - s * inf.dist[a][b]) < 1e-9 && inf.dist[a][b] > len;
  for (const { leaf, length } of flapsOf(g.layout.W, info)) {
    const q = P.get(leaf), other = [...P.keys()].find(k => k !== leaf && pathNodesHas(info, leaf, k, length)), r = P.get(other);
    const u = s * length / Math.hypot(r[0] - q[0], r[1] - q[1]), hub = [q[0] + (r[0] - q[0]) * u, q[1] + (r[1] - q[1]) * u];
    const d = Math.hypot(...X(vid(q)).map((c, k) => c - X(vid(hub))[k]));
    assert.ok(Math.abs(d - s * length) < 0.05 * s * length, `Klappe ${leaf}: ${d} statt ${s * length}`);
  }
});
