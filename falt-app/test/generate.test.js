import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree } from '../js/tree.js';
import { generateCP, flapsFromTree, pack } from '../js/generate.js';
import { FoldSim } from '../js/sim.js';

function fold(f) {
  const s = new FoldSim(f);
  for (let p = 0.1; p <= 1.0001; p += 0.1) { s.setPercent(p); s.run(500); }
  s.run(3000);
  const worst = Math.max(...s.creases.filter(c => !c.facet).map(c => Math.abs(c.theta - c.target)));
  return { s, strain: s.strain(), worst: worst * 180 / Math.PI };
}

test('Klappen aus dem Vierbeiner-Baum', () => {
  const f = flapsFromTree(buildTree('vierbeiner', { koerper: 1, beine: 0.6, schwanz: 0.5, hals: 0.4, kopf: 0.35, ohrlaenge: 0.2 }));
  assert.equal(f.hinterbeine, 0.6);
  assert.equal(f.schwanz, 0.5);
  assert.ok(Math.abs(f.kopf - 0.75) < 1e-9);
  assert.equal(f.koerper, 1);
  assert.throws(() => flapsFromTree(buildTree('vogel', {})));
});

test('Packung: alle Klappen passen, Rechteck-Papier trifft Körperlänge', () => {
  const fl = flapsFromTree(buildTree('vierbeiner', { koerper: 1.5 }));
  for (const sq of [true, false]) {
    const p = pack(fl, { square: sq });
    for (const x of p.parts) assert.ok(x.want <= x.have + 1e-9, x.name);
  }
  const r = pack(fl, { square: false });
  assert.ok(Math.abs(r.body - fl.koerper * r.scale) < 1e-9);
});

for (const square of [true, false]) {
  test(`Vierbeiner-CP (${square ? 'Quadrat' : 'Rechteck'}) ist gültig und faltet zur Grundform`, () => {
    const g = generateCP(buildTree('vierbeiner', { koerper: 1.4 }), { square });
    assert.ok(g.check.ok, JSON.stringify(g.check.bad));
    const { s, strain, worst } = fold(g.fold);
    console.log(square ? 'Quadrat' : 'Rechteck', 'Dehnung', strain.toFixed(4), 'max. Winkelfehler°', worst.toFixed(1));
    assert.ok(strain < 0.02);
    assert.ok(worst < 15);
    // Grundform: alle sechs Spitzen liegen auf der Achse, Hüfte–Schulter-Abstand = Körperlänge
    const V = g.fold.vertices_coords, P = i => [0, 1, 2].map(k => s.pos[3 * i + k]);
    const at = (x, y) => V.findIndex(v => Math.abs(v[0] - x) < 1e-9 && Math.abs(v[1] - y) < 1e-9);
    const h = g.packing.height, d = (a, b) => Math.hypot(...a.map((c, k) => c - b[k]));
    const hip = P(at(-0.5, -h / 2 + 0.25)), sh = P(at(-0.5, h / 2 - 0.25));
    assert.ok(Math.abs(d(hip, sh) - g.packing.body) < 0.03, `Körper ${d(hip, sh)}`);
    for (const [x, y, hub] of [[-0.5, -h / 2, hip], [0.5, -h / 2, hip], [0, -h / 2, hip], [-0.5, h / 2, sh], [0, h / 2, sh]])
      assert.ok(Math.abs(d(P(at(x, y)), hub) - 0.25) < 0.03, `Spitze ${x},${y}`);
  });
}
