import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree } from '../js/tree.js';
import { generateCP } from '../js/generate.js';
import { buildShaping, quadrupedHeight } from '../js/shape.js';
import { FoldSim } from '../js/sim.js';
import { parseFOLD, toFOLDText } from '../js/fold.js';

for (const square of [true, false]) {
  const name = square ? 'Quadrat' : 'Rechteck';
  const g = generateCP(buildTree('vierbeiner', { koerper: 1.4 }), { square });
  const h = quadrupedHeight(g.fold);
  const sh = buildShaping(h);
  const V = sh.fold.vertices_coords, E = sh.fold.edges_vertices;

  test(`Ausformen (${name}): erweiterter CP ist gültig und wird wiedererkannt`, () => {
    assert.ok(Math.abs(h - g.packing.height) < 1e-9);
    assert.ok(sh.check.ok, JSON.stringify(sh.check.bad));
    assert.ok(V.length > g.fold.vertices_coords.length, 'neue Falzlinien');
    assert.equal(quadrupedHeight(parseFOLD(toFOLDText(sh.fold))), h);
  });

  test(`Ausformen (${name}): alle Schritte ohne Dehnung`, () => {
    let worst = 0;
    for (let k = 0; k < sh.steps.length; k++) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const p = sh.pose(k, t);
      for (const [a, b] of E) {
        const l0 = Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1]);
        const l1 = Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]);
        worst = Math.max(worst, Math.abs(l1 - l0) / l0);
      }
    }
    assert.ok(worst < 1e-6, `Dehnung ${worst}`);
  });

  test(`Ausformen (${name}): Beine unten, Kopf vorn, Schwanz hinten`, () => {
    const p = sh.pose(sh.steps.length - 1, 1), P = i => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
    const at = (x, y) => V.findIndex(v => Math.abs(v[0] - x) < 1e-9 && Math.abs(v[1] - y) < 1e-9);
    const bodyZ = Math.min(...V.map((_, i) => i).filter(i => sh.region[i] === 'body').map(i => P(i)[2]));
    const legs = [[-0.5, -h / 2], [0.5, -h / 2], [-0.5, h / 2], [0.5, h / 2]].map(([x, y]) => P(at(x, y)));
    for (const l of legs) assert.ok(l[2] < bodyZ - 0.1, `Beinspitze ${l[2]} unter Körper ${bodyZ}`);
    assert.ok(legs[0][1] * legs[1][1] < 0, 'linkes/rechtes Bein getrennt');
    const tail = P(at(0, -h / 2)), head = P(at(0, h / 2));
    const hip = P(at(0, -h / 2 + 0.25)), sh2 = P(at(0, h / 2 - 0.25));
    assert.ok(tail[0] < hip[0] - 0.1 && tail[2] > 0.05, 'Schwanz hinten oben');
    assert.ok(head[0] > sh2[0] + 0.1 && head[2] > 0.05, 'Kopf vorn oben');
  });

  test(`Ausformen (${name}): Feder-Simulation faltet den erweiterten CP weiter zur Grundform`, () => {
    const s = new FoldSim(sh.fold);
    for (let q = 0.1; q <= 1.0001; q += 0.1) { s.setPercent(q); s.run(500); }
    s.run(3000);
    assert.ok(s.strain() < 0.02, `Dehnung ${s.strain()}`);
  });
}
