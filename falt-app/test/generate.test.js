import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree } from '../js/tree.js';
import { generateCP, flapsFromTree, pack } from '../js/generate.js';
import { FoldSim, foldFlat } from '../js/sim.js';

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

// ---------- M5: allgemeiner Generator nach der Baum-Methode ----------
import { treeMakerCP, flapsOf } from '../js/treemaker.js';
import { checkFoldability } from '../js/check.js';

function randomTree(seed) { // zufälliger Baum mit 4–8 Spitzen und freien Längen
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nodes = [{ name: 'r' }], edges = [], nl = 4 + Math.floor(r() * 5), ni = 1 + Math.floor(r() * 3);
  for (let i = 1; i <= ni; i++) { nodes.push({ name: 'i' + i }); edges.push({ a: Math.floor(r() * i), b: i, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  for (let k = 0; k < nl; k++) { const id = nodes.length; nodes.push({ name: 'l' + k }); edges.push({ a: Math.floor(r() * (ni + 1)), b: id, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  return { nodes, edges };
}
const m5 = [['Vierbeiner', buildTree('vierbeiner', {})], ['Vogel', buildTree('vogel', {})], ['Insekt', buildTree('insekt', {})], ['Zufallsbaum', randomTree(3)]];

for (const [name, tree] of m5) test(`M5 Baum-Methode: ${name} – Packing, gültiger CP, Simulation, Klappenlängen`, () => {
  const g = treeMakerCP(tree), { P, s, info, W } = g.layout;
  // Packing: alle Blattabstände ≥ Maßstab · Baumabstand, alle Spitzen auf dem Papier
  const ls = [...P.keys()];
  for (const p of P.values()) assert.ok(p.every(v => v >= -1e-12 && v <= 1 + 1e-12));
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
    const a = P.get(ls[i]), b = P.get(ls[j]);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= s * info.dist[ls[i]][ls[j]] - 1e-9, `Abstand ${ls[i]}–${ls[j]}`);
  }
  // alle Klappen des Baums kommen vor (Stubs sind zusätzliche Klappen)
  const orig = flapsOf(tree).length, all = flapsOf(W, info);
  assert.ok(all.length >= orig);
  // CP gültig
  assert.ok(checkFoldability(g.fold).ok, 'CP nicht flach faltbar');
  // Simulation
  const sim = foldFlat(g.fold);
  assert.ok(sim.strain() < 0.02, `Dehnung ${sim.strain()}`);
  // Klappenlängen in der Grundform: Spitze → Verzweigungspunkt auf einem aktiven Pfad (±5 %)
  const V = g.fold.vertices_coords, X = i => [0, 1, 2].map(k => sim.pos[3 * i + k]);
  const vid = p => V.findIndex(v => Math.hypot(v[0] + 0.5 - p[0], v[1] + 0.5 - p[1]) < 1e-6);
  const active = (a, b) => Math.abs(Math.hypot(P.get(a)[0] - P.get(b)[0], P.get(a)[1] - P.get(b)[1]) - s * info.dist[a][b]) < 1e-7;
  let checked = 0;
  for (const { leaf, length } of all) {
    const other = ls.find(k => k !== leaf && active(leaf, k) && info.dist[leaf][k] > length + 1e-9);
    if (other === undefined) continue;
    const q = P.get(leaf), r = P.get(other), u = s * length / Math.hypot(r[0] - q[0], r[1] - q[1]);
    const hub = vid([q[0] + (r[0] - q[0]) * u, q[1] + (r[1] - q[1]) * u]);
    assert.ok(hub >= 0, `kein Faltpunkt am Klappenansatz von ${leaf}`);
    const d = Math.hypot(...X(vid(q)).map((c, k) => c - X(hub)[k]));
    assert.ok(Math.abs(d - s * length) < 0.05 * s * length, `Klappe ${leaf}: ${d.toFixed(4)} statt ${(s * length).toFixed(4)}`);
    checked++;
  }
  assert.ok(checked >= orig, `nur ${checked} von ${orig} Klappen geprüft`);
});
