import test from 'node:test';
import assert from 'node:assert/strict';
import { FoldSim } from '../js/sim.js';
import { birdBase, emptySquare, foldFromSegments, toFOLDText, parseFOLD } from '../js/fold.js';

test('Diederwinkel-Gradient stimmt mit finiten Differenzen', () => {
  const P = new Float64Array([0,0,0, 1,0,0.1, 0.3,0.8,0.2, 0.6,-0.7,0.4]);
  const g = new Float64Array(12);
  const th = FoldSim.dihedral(P, 0, 1, 2, 3, g);
  for (let i = 0; i < 12; i++) {
    const Q = P.slice(); Q[i] += 1e-6;
    const num = (FoldSim.dihedral(Q, 0, 1, 2, 3) - th) / 1e-6;
    assert.ok(Math.abs(num - g[i]) < 1e-4, `Komponente ${i}: ${num} vs ${g[i]}`);
  }
});

test('Tal = positiver Winkel (beide Seiten heben sich Richtung +z)', () => {
  // Kante a=(0,0)-b=(1,0); c links (y>0), d rechts (y<0) hochgeklappt
  const P = new Float64Array([0,0,0, 1,0,0, 0.5,1,0, 0.5,-0.7,0.7]);
  assert.ok(FoldSim.dihedral(P, 0, 1, 2, 3) > 0);
});

test('Muster: Vogelbasis hat 13 Punkte und 16 Dreiecke, FOLD-Rundreise', () => {
  const f = birdBase();
  assert.equal(f.vertices_coords.length, 13);
  assert.equal(f.faces_vertices.length, 16);
  const g = parseFOLD(toFOLDText(f));
  assert.equal(g.faces_vertices.length, 16);
  assert.equal(emptySquare().faces_vertices.length, 1);
});

test('Schnittpunkte werden geteilt', () => {
  const f = foldFromSegments([
    { a: [0,0], b: [1,1], assignment: 'V' }, { a: [1,0], b: [0,1], assignment: 'M' },
  ]);
  assert.equal(f.vertices_coords.length, 5);
  assert.equal(f.edges_vertices.length, 4);
});

test('Vogelbasis faltet sich bei 100 % mit kleiner Dehnung', () => {
  const s = new FoldSim(birdBase());
  for (let p = 0.1; p <= 1.0001; p += 0.1) { s.setPercent(p); s.run(800); }
  s.run(4000);
  const worst = Math.max(...s.creases.filter(c => !c.facet).map(c => Math.abs(c.theta - c.target)));
  console.log('Dehnung', s.strain().toFixed(4), 'max. Winkelfehler°', (worst * 180 / Math.PI).toFixed(1));
  assert.ok(s.strain() < 0.02);
  assert.ok(worst < 15 * Math.PI / 180);
});
