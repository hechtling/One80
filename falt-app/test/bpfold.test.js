import test from 'node:test';
import assert from 'node:assert/strict';
import { bpPattern, bpSlack } from '../js/bpfold.js';
import { foldFlat } from '../js/sim.js';

// Baum aus [[Name, Elternname, Länge]] (Wurzelknoten "root" mit Länge 0 zum ersten Knoten)
function mk(spec) {
  const nodes = [{ name: 'root' }], edges = [];
  for (const [nm, par, len] of spec) { nodes.push({ name: nm }); edges.push({ a: nodes.findIndex(n => n.name === par), b: nodes.length - 1, length: len }); }
  return { nodes, edges };
}
const tipsOf = (t, pos) => new Map(Object.entries(pos).map(([nm, p]) => [t.nodes.findIndex(n => n.name === nm), p]));
const len = (t, nm) => t.edges.find(e => t.nodes[e.b].name === nm).length;

// Beispiele (Längen in Rasterschritten)
const CASES = {
  // gleich lange Klappen, zwei Reihen (wie B1a)
  Reihen: [[['H', 'root', 0], ['S', 'H', 2], ['hl', 'H', 2], ['hr', 'H', 2], ['t', 'H', 2], ['vl', 'S', 2], ['vr', 'S', 2], ['k', 'S', 2]],
    { hl: [0, 0], t: [4, 0], hr: [8, 0], vl: [0, 6], k: [4, 6], vr: [8, 6] }, 8, 6],
  // drei kurze Klappen unten, zwei lange oben, Fluss dazwischen
  'kurz/lang': [[['A', 'root', 0], ['B', 'A', 1], ['a1', 'A', 1], ['a2', 'A', 1], ['a3', 'A', 1], ['b1', 'B', 2], ['b2', 'B', 2]],
    { a1: [0, 0], a2: [2, 0], a3: [4, 0], b1: [0, 4], b2: [4, 4] }, 4, 4],
  // vier kurze unten, zwei dreimal so lange oben
  'kurz/dreifach': [[['A', 'root', 0], ['B', 'A', 1], ['a1', 'A', 1], ['a2', 'A', 1], ['a3', 'A', 1], ['a4', 'A', 1], ['b1', 'B', 3], ['b2', 'B', 3]],
    { a1: [0, 0], a2: [2, 0], a3: [4, 0], a4: [6, 0], b1: [0, 5], b2: [6, 5] }, 6, 5],
  // drei Bänder: kurz – lang – kurz, zwei Flüsse
  'drei Bänder': [[['A', 'root', 0], ['B', 'A', 1], ['C', 'B', 1], ['a1', 'A', 1], ['a2', 'A', 1], ['a3', 'A', 1], ['b1', 'B', 2], ['b2', 'B', 2], ['c1', 'C', 1], ['c2', 'C', 1], ['c3', 'C', 1]],
    { a1: [0, 0], a2: [2, 0], a3: [4, 0], b1: [0, 4], b2: [4, 4], c1: [0, 8], c2: [2, 8], c3: [4, 8] }, 4, 8],
};

for (const [name, [spec, pos, W, H]] of Object.entries(CASES)) test(`B1b2a Raster-Muster ${name}: gültig, auf dem Raster, faltet, Klappenlängen`, () => {
  const t = mk(spec), tips = tipsOf(t, pos);
  const r = bpPattern(t, tips, { W, H });
  assert.ok(r.ok, r.errors.join('; '));
  const V = r.fold.vertices_coords, E = r.fold.edges_vertices;
  // Punkte auf dem halben Raster, Falten nur 0°/45°/90°
  for (const [x, y] of V) for (const c of [(x + 0.5) * W, y * W + H / 2]) assert.ok(Math.abs(c * 2 - Math.round(c * 2)) < 1e-9, `Punkt ${x},${y} nicht auf dem Raster`);
  E.forEach(([a, b]) => { const ang = (Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]) * 180 / Math.PI + 360) % 45; assert.ok(Math.min(ang, 45 - ang) < 1e-6, 'schräge Falte'); });
  assert.ok(r.fold.edges_assignment.every(a => a !== 'U'), 'Falte ohne Berg/Tal');
  // Simulation
  const sim = foldFlat(r.fold);
  assert.ok(sim.strain() < 0.02, `Dehnung ${sim.strain()}`);
  // Klappenlängen: Spitze → Punkt im Abstand der Klappenlänge längs des Randes (Klappenansatz) in der Grundform
  const vid = p => V.findIndex(v => Math.hypot(v[0] - (p[0] / W - 0.5), v[1] - (p[1] - H / 2) / W) < 1e-9);
  const X = i => [0, 1, 2].map(k => sim.pos[3 * i + k] * W);
  for (const [l, q] of tips) {
    const f = len(t, t.nodes[l].name), tip = vid(q);
    const hubs = [[f, 0], [-f, 0], [0, f], [0, -f]].map(([dx, dy]) => [q[0] + dx, q[1] + dy]).filter(p => p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H && vid(p) >= 0);
    assert.ok(tip >= 0 && hubs.length, `Klappe ${t.nodes[l].name}: kein Ansatzpunkt`);
    for (const p of hubs) {
      const d = Math.hypot(...X(tip).map((c, k) => c - X(vid(p))[k]));
      assert.ok(Math.abs(d - f) < 0.05 * f, `Klappe ${t.nodes[l].name}: ${d.toFixed(3)} statt ${f}`);
    }
  }
});

test('B1b2a Raster-Muster: gleiches Muster bei jeder Wurzel, lockeres Papier und zu nahe Spitzen werden erkannt', () => {
  const [spec, pos, W, H] = CASES['kurz/lang'], t = mk(spec), tips = tipsOf(t, pos);
  const counts = [...tips.keys()].map(root => bpPattern(t, tips, { W, H, root }).fold.edges_vertices.length);
  assert.ok(counts.every(c => c === counts[0]));
  // lockerer Rand: oben zwischen zwei kurzen Klappen bleibt Papier übrig
  const t2 = mk([['A', 'root', 0], ['B', 'A', 1], ['t', 'A', 2], ['al', 'A', 2], ['ar', 'A', 2], ['bl', 'B', 1], ['br', 'B', 1]]);
  const r2 = bpPattern(t2, tipsOf(t2, { al: [0, 0], t: [4, 0], ar: [8, 0], bl: [0, 5], br: [8, 5] }), { W: 8, H: 5 });
  assert.ok(!r2.ok && /Rand nicht straff/.test(r2.errors[0]));
  const r3 = bpPattern(t, tipsOf(t, { ...pos, b1: [0, 3] }), { W, H });
  assert.ok(!r3.ok && r3.errors.some(e => /zu nah/.test(e)));
});

test('B1b2b1 Schlupf: Beispiele straff; Skorpion mit straffem Rand, aber lockerer Mitte wird abgelehnt', () => {
  for (const [spec, pos, W, H] of Object.values(CASES)) { const t = mk(spec); assert.equal(bpSlack(t, tipsOf(t, pos), { W, H }).max, 0); }
  // Skorpion (Rasterlängen: Beine 3, Scheren 4, Schwanz 6, Kopf 2, Körperabschnitte 1), alle Spitzen am Rand,
  // Rand lückenlos aus aktiven bündigen Paaren (zwei Zusatzklappen Z an der Hüfte), N = 26
  const t = mk([['A3', 'root', 1], ['A2', 'A3', 1], ['A1', 'A2', 1], ['Br', 'A1', 1], ['Kopf', 'Br', 2], ['Schl', 'Br', 4], ['Schr', 'Br', 4], ['Schwanz', 'root', 6],
    ['B1l', 'A1', 3], ['B1r', 'A1', 3], ['B2l', 'A2', 3], ['B2r', 'A2', 3], ['B3l', 'A3', 3], ['B3r', 'A3', 3], ['B4l', 'root', 3], ['B4r', 'root', 3], ['Zl', 'root', 2], ['Zr', 'root', 2]]);
  const N = 26, L = { Kopf: [13, 26], B1l: [7, 26], B2l: [0, 26], Schl: [0, 17], B3l: [0, 7], B4l: [0, 0], Zl: [5, 0], Schwanz: [13, 0] }, pos = { ...L };
  for (const [k, p] of Object.entries(L)) if (/l$/.test(k)) pos[k.replace(/l$/, 'r')] = [N - p[0], p[1]];
  const tips = tipsOf(t, pos), sl = bpSlack(t, tips, { W: N, H: N });
  assert.ok(sl.max >= 10, `Schlupf ${sl.max}`);
  const t0 = Date.now(), r = bpPattern(t, tips, { W: N, H: N });
  assert.ok(!r.ok && r.errors.length === 1 && /im Inneren locker/.test(r.errors[0]), r.errors.join('; '));
  assert.ok(Date.now() - t0 < 2000, 'Ablehnung soll schnell gehen');
});

test('B1b2b2 Beinblock: Skorpion-Layout straff (Schlupf 0), gültiges Raster-Muster, flache Grundform mit richtigen Klappenlängen', async () => {
  const { buildTree } = await import('../js/tree.js');
  const { bpScorpionBlock, bpLayoutErrors } = await import('../js/bpfold.js');
  const { flatMaps, ap } = await import('../js/shape.js');
  const { FoldSim } = await import('../js/sim.js');
  const r = bpScorpionBlock(buildTree('skorpion', {}));
  assert.deepEqual(r.errors, []);
  assert.equal(r.W, 20); assert.equal(r.H, 26);
  assert.equal(bpSlack(r.tree, r.tips, r).max, 0);
  assert.equal(r.extra, 7, 'Zusatzklappen: 2 Ecken unten, 5 im Kopfbereich');
  // Klappenlängen (Raster 5 je Baumlänge): Beine 3, Scheren 4, Schwanz 6 (1 + 5), Kopf 2 (0,75 → 1, verlängert)
  const L = nm => r.tree.edges.find(e => r.tree.nodes[e.b].name === nm).length;
  assert.equal(L('Bein 1 links'), 3); assert.equal(L('Schere rechts'), 4); assert.equal(L('Schwanz') + L('Schwanzwurzel'), 6); assert.equal(r.kopf, 2);
  // Muster: gültig, ganze Rasterpunkte, nur 0°/45°/90°
  const p = bpPattern(r.tree, r.tips, r);
  assert.ok(p.ok, p.errors.join('; '));
  const V = p.fold.vertices_coords, W = r.W, H = r.H;
  for (const [x, y] of V) for (const c of [(x + 0.5) * W, y * W + H / 2]) assert.ok(Math.abs(c - Math.round(c)) < 1e-9, `Punkt ${x},${y} nicht auf dem Raster`);
  p.fold.edges_vertices.forEach(([a, b]) => { const ang = (Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]) * 180 / Math.PI + 360) % 45; assert.ok(Math.min(ang, 45 - ang) < 1e-6); });
  // Flache Grundform per Spiegelung: jeder Punkt landet aus allen Flächen an derselben Stelle
  const M = flatMaps(p.fold), P = [];
  p.fold.faces_vertices.forEach((fv, fi) => fv.forEach(v => { const q = ap(M[fi], V[v]);
    if (!P[v]) P[v] = q; else assert.ok(Math.hypot(q[0] - P[v][0], q[1] - P[v][1]) < 1e-9, 'Grundform nicht eindeutig'); }));
  // Klappenlängen in der Grundform: Spitze → Ansatzpunkt im Abstand der Klappenlänge (±5 %)
  const vid = q => V.findIndex(v => Math.hypot(v[0] - (q[0] / W - 0.5), v[1] - (q[1] - H / 2) / W) < 1e-9);
  let checked = 0;
  for (const [l, q] of r.tips) {
    const f = r.tree.edges.find(e => e.b === l).length, tip = vid(q); // bis zum Elternknoten (Schwanz: Schwanzwurzel)
    for (const [dx, dy] of [[f, 0], [-f, 0], [0, f], [0, -f]]) {
      const h = vid([q[0] + dx, q[1] + dy]); if (h < 0) continue;
      const d = Math.hypot(P[tip][0] - P[h][0], P[tip][1] - P[h][1]) * W;
      assert.ok(Math.abs(d - f) < 0.05 * f, `${r.tree.nodes[l].name}: ${d.toFixed(3)} statt ${f}`); checked++;
    }
  }
  assert.ok(checked >= r.tips.size);
  // Simulator: die Grundform ist ein Gleichgewicht (bleibt flach, keine Dehnung)
  const s = new FoldSim(p.fold, { rate: 0 });
  P.forEach((q, i) => { s.pos[3 * i] = q[0]; s.pos[3 * i + 1] = q[1]; s.pos[3 * i + 2] = 0; });
  s.creases.forEach(c => { c.theta = c.facet ? 0 : c.target; }); s.percent = s.target = 1; s.updateSub();
  s.run(200);
  assert.ok(s.strain() < 0.02, `Dehnung ${s.strain()}`);
  // Gegenprobe: ohne Zusatzklappen im Kopfbereich bleibt Papier locker
  const t0 = { ...r.tree, nodes: r.tree.nodes, edges: r.tree.edges }, tips0 = new Map([...r.tips].filter(([l]) => !/Ansatz|Brust/.test(r.tree.nodes[l].name)));
  assert.ok(bpLayoutErrors(t0, tips0, r).some(e => /locker/.test(e)));
});
