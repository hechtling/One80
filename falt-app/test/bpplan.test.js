import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, TEMPLATES } from '../js/tree.js';
import { gridCP, gridLayout } from '../js/bpgrid.js';
import { planTree, planCP, gridPlan } from '../js/bpplan.js';
import { foldFlat } from '../js/sim.js';

// B1b2b1 – Rechteckplan → Box-Pleating-Muster

// B1a-Reihen-Layout als Gitterplan (zwei Spalten, Reihen = Reihenhöhen) in Rasterfeldern
function b1aPlan(L) {
  const Y = L.Y.map(y => Math.round(y * L.N));
  return gridPlan([0, L.N / 2, L.N], Y);
}
function randomGrid(seed, maxCols = 3, maxSize = 11) {
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cum = k => { const a = [0]; for (let j = 0; j < k; j++) a.push(a[j] + 1 + Math.floor(r() * maxSize)); return a; };
  return gridPlan(cum(1 + Math.floor(r() * maxCols)), cum(1 + Math.floor(r() * maxCols)));
}
// Punkte auf dem halben Raster, Falten unter Vielfachen von 45°
function assertBP(g, plan, label) {
  const V = g.fold.vertices_coords, W = plan.W;
  for (const [x, y] of V) for (const c of [(x + 0.5) * W * 2, (y + plan.H / W / 2) * W * 2]) assert.ok(Math.abs(c - Math.round(c)) < 1e-7, `${label}: Punkt ${x},${y} nicht auf dem Raster`);
  g.fold.edges_vertices.forEach(([a, b]) => {
    const ang = Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]) * 4 / Math.PI;
    assert.ok(Math.abs(ang - Math.round(ang)) < 1e-9, `${label}: Falte nicht unter 0°/45°/90°`);
  });
}
// Gefaltet: Abstand Spitze → erster Knoten = Kantenlänge im induzierten Baum
function flapErrors(plan, g, s) {
  const T = g.tree, V = g.fold.vertices_coords, W = plan.W;
  const vid = ([x, y]) => V.findIndex(v => Math.abs(v[0] - (x / W - 0.5)) < 1e-9 && Math.abs(v[1] - (y / W - plan.H / W / 2)) < 1e-9);
  const P = i => [0, 1, 2].map(k => s.pos[3 * i + k]);
  const out = [];
  T.edges.forEach(e => {
    for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) {
      if (T.nodes[a].deg !== 1) continue;
      const tip = vid(T.nodes[a].at[0]), nd = T.nodes[b].at.map(vid).filter(i => i >= 0);
      assert.ok(tip >= 0 && nd.length, 'Spitze/Knoten nicht im CP');
      const d = Math.min(...nd.map(j => Math.hypot(...P(tip).map((c, k) => c - P(j)[k])))) * W;
      out.push(Math.abs(d - e.length) / e.length);
    }
  });
  return out;
}

test('Rechteckplan: B1a-Reihen als Gitterplan = gleiches Muster wie gridCP, Klappen N/4', () => {
  for (const t of Object.keys(TEMPLATES)) {
    const L = gridLayout(buildTree(t, {})), plan = b1aPlan(L);
    const g = planCP(plan), ref = gridCP(buildTree(t, {}));
    assert.ok(g.check.ok, t + ' ' + JSON.stringify(g.check.bad));
    assertBP(g, plan, t);
    // gleiche Punkte und gleich viele Kanten wie das Reihen-Layout
    const key = v => v.map(c => Math.round(c * 1e6)).join(',');
    assert.deepEqual(new Set(g.fold.vertices_coords.map(key)), new Set(ref.fold.vertices_coords.map(key)), t + ': Punkte');
    assert.equal(g.fold.edges_vertices.length, ref.fold.edges_vertices.length, t + ': Kanten');
    // induzierter Baum: jeder Gitterpunkt eine Spitze, alle Klappen N/4 (B1a: alle Klappen ¼ Papierbreite)
    const leaves = g.tree.nodes.filter(n => n.deg === 1);
    assert.equal(leaves.length, 3 * L.Y.length, t + ': Spitzen');
    for (const e of g.tree.edges) if (g.tree.nodes[e.a].deg === 1 || g.tree.nodes[e.b].deg === 1) assert.equal(e.length, L.N / 4, t + ': Klappenlänge');
  }
});

test('Rechteckplan: innere Kreuzung = Spitze, Gitter 2 × 2 Quadrate = Stern mit 9 Klappen', () => {
  const T = planTree(gridPlan([0, 4, 8], [0, 4, 8]));
  const leaves = T.nodes.filter(n => n.deg === 1);
  assert.equal(leaves.length, 9);
  assert.ok(leaves.some(n => n.at.some(([x, y]) => x === 4 && y === 4)), 'Mitte ist Spitze');
  assert.equal(T.nodes.length, 10); // ein Knoten in der Mitte
  for (const e of T.edges) assert.equal(e.length, 2);
});

test('Rechteckplan: T-Stoß faltet ein Molekül in sich → abgelehnt', () => {
  for (const y of [1, 2, 4, 6]) {
    const plan = { W: 8, H: 8, rects: [{ x0: 0, y0: 0, x1: 4, y1: 8 }, { x0: 4, y0: 0, x1: 8, y1: y }, { x0: 4, y0: y, x1: 8, y1: 8 }] };
    assert.throws(() => planTree(plan), /gefaltet/);
  }
});

test('Rechteckplan: Zufallsgitter → gültiger CP auf dem Raster, Berg/Tal gefunden', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const plan = randomGrid(seed), label = JSON.stringify(plan.rects.map(r => [r.x0, r.y0, r.x1, r.y1]));
    const g = planCP(plan);
    assert.ok(g.check.ok, label + ' ' + JSON.stringify(g.check.bad));
    assertBP(g, plan, label);
  }
});

for (const [name, plan] of [
  ['B1a Vogel', b1aPlan(gridLayout(buildTree('vogel', {})))],
  ['drei Spalten, Mitte quer', gridPlan([0, 2, 18, 20], [0, 12, 24])],
  ['Zufallsgitter 5', randomGrid(5)],
  ['Zufallsgitter 9 (ungerade Maße)', randomGrid(9)],
]) {
  test(`Rechteckplan: ${name} faltet, Klappenlängen = induzierter Baum`, () => {
    const g = planCP(plan), s = foldFlat(g.fold);
    assert.ok(s.strain() < 0.02, 'Dehnung ' + s.strain());
    const err = flapErrors(plan, g, s);
    assert.ok(err.length >= 4);
    assert.ok(Math.max(...err) < 0.02, 'Klappenlänge weicht ab: ' + Math.max(...err));
  });
}
