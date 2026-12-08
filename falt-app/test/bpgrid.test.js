import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, TEMPLATES } from '../js/tree.js';
import { gridCP, spineRows, MAX_ERR, squarePack, squarePackAuto, borderPack } from '../js/bpgrid.js';
import { treeInfo } from '../js/treemaker.js';
import { foldFlat } from '../js/sim.js';

// B1a – Raster-Generator (Box-Pleating), Reihen-Layout

function randomParams(t, seed) {
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = {};
  for (const [n, d] of Object.entries(TEMPLATES[t].params)) p[n] = +(d.min + Math.round(r() * (d.max - d.min) / d.step) * d.step).toFixed(2);
  return p;
}

// Raster: alle Punkte auf Rasterpunkten, alle Falten unter Vielfachen von 45°
function assertOnGrid(g, label) {
  const { N, H } = g.layout, V = g.fold.vertices_coords;
  assert.ok(Math.abs(H * N - Math.round(H * N)) < 1e-9, `${label}: Höhe nicht auf dem Raster`);
  for (const [x, y] of V) for (const c of [(x + 0.5) * N, (y + H / 2) * N]) assert.ok(Math.abs(c - Math.round(c)) < 1e-7, `${label}: Punkt ${x},${y} nicht auf dem Raster`);
  g.fold.edges_vertices.forEach(([a, b]) => {
    const ang = Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]) * 4 / Math.PI;
    assert.ok(Math.abs(ang - Math.round(ang)) < 1e-9, `${label}: Falte nicht unter 0°/45°/90°`);
  });
}

test('Raster-Generator: Skorpion → Reihen entlang der Längsachse', () => {
  const S = spineRows(buildTree('skorpion', {}));
  assert.deepEqual(S.rows.map(r => r.name), ['Zusatz', 'Bein 4', 'Bein 3', 'Bein 2', 'Bein 1', 'Schere']);
  assert.equal(S.F, 0.8); // längste Seitenklappe (Scheren)
  assert.equal(S.rows[0].center.name, 'Schwanz');
  assert.ok(Math.abs(S.rows[0].sigma - 0.8) < 1e-9); // Zusatzreihe im Abstand F von der Schwanzspitze
  assert.equal(S.rows[5].center.name, 'Kopf');
  assert.ok(Math.abs(S.rows[5].center.len - 0.15) < 1e-9);
  // Beine im Abstand Körper/4 hintereinander
  for (let r = 1; r < 5; r++) assert.ok(Math.abs(S.rows[r + 1].sigma - S.rows[r].sigma - 0.25) < 1e-9);
});

test('Raster-Generator: alle Vorlagen + Zufallsparameter → gültiger CP, 100 % auf dem Raster', () => {
  for (const t of Object.keys(TEMPLATES)) for (const seed of [0, 1, 2, 3, 4, 5]) {
    const p = seed ? randomParams(t, seed) : {}, label = `${t} ${JSON.stringify(p)}`;
    const g = gridCP(buildTree(t, p));
    assert.ok(g.check.ok, label + ' ' + JSON.stringify(g.check.bad));
    assertOnGrid(g, label);
    assert.ok(g.layout.maxErr <= MAX_ERR + 1e-12, label + ' Raster zu grob');
    assert.ok([8, 12, 16, 20, 24, 28, 32].includes(g.layout.N));
  }
});

for (const [t, p] of [['vierbeiner', {}], ['vogel', {}], ['insekt', {}], ['skorpion', {}], ['skorpion', randomParams('skorpion', 3)], ['insekt', randomParams('insekt', 2)]]) {
  test(`Raster-Generator: ${t} ${JSON.stringify(p)} faltet zur Grundform mit richtigen Klappen`, () => {
    const g = gridCP(buildTree(t, p)), L = g.layout, V = g.fold.vertices_coords;
    const s = foldFlat(g.fold);
    assert.ok(s.strain() < 0.02, 'Dehnung ' + s.strain());
    const at = (x, y) => { const i = V.findIndex(v => Math.abs(v[0] - x + 0.5) < 1e-9 && Math.abs(v[1] - y + L.H / 2) < 1e-9); assert.ok(i >= 0, `Punkt ${x},${y}`); return i; };
    const P = i => [0, 1, 2].map(k => s.pos[3 * i + k]);
    const d = (a, b) => Math.hypot(...a.map((c, k) => c - b[k]));
    L.Y.forEach((y, r) => {
      // Achsenpunkt M_r = Scharnierlinie ¼ über bzw. unter der Reihe, wo sie Rand und Mittellinie trifft (liegt
      // auf der Achse); alle drei Klappen der Reihe haben dorthin die Länge ¼
      for (const yh of [y + 0.25, y - 0.25]) {
        if (yh < 0 || yh > L.H) continue;
        const h = [at(0, yh), at(0.5, yh), at(1, yh)];
        assert.ok(d(P(h[0]), P(h[1])) < 0.02 && d(P(h[1]), P(h[2])) < 0.02, `${t} Reihe ${r}: Achsenpunkt nicht gemeinsam`);
        for (const x of [0, 0.5, 1]) {
          const e = d(P(at(x, y)), P(h[1]));
          assert.ok(Math.abs(e - 0.25) < 0.02, `${t} Reihe ${r} Klappe x=${x}: ${e.toFixed(3)}`);
        }
      }
      // Körperabschnitt bis zur nächsten Reihe = Baumlänge · Maßstab (bis auf das Raster)
      if (r + 1 < L.Y.length) {
        const seg = d(P(at(0, y + 0.25)), P(at(0, L.Y[r + 1] - 0.25)));
        const want = L.s * (L.rows[r + 1].sigma - L.rows[r].sigma);
        assert.ok(Math.abs(seg - want) < MAX_ERR + 0.02, `${t} Körperabschnitt ${r}: ${seg.toFixed(3)} statt ${want.toFixed(3)}`);
      }
    });
  });
}

// B1b1 – Quadrat-Packing auf dem Raster (L∞-Bedingung, jede Klappe in eigener Länge)
function assertSquarePack(tree, p, label) {
  const info = treeInfo(tree);
  assert.equal(p.leaves.length, info.leaves.length, label);
  for (const [x, y] of p.grid) {
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x <= p.N && y >= 0 && y <= p.N, `${label}: Spitze ${x},${y} nicht auf dem Raster`);
  }
  const P = p.leaves.map(l => p.pos.get(l));
  let tight = 0;
  p.leaves.forEach((a, i) => p.leaves.forEach((b, j) => {
    if (j <= i) return;
    const linf = Math.max(Math.abs(P[i][0] - P[j][0]), Math.abs(P[i][1] - P[j][1]));
    assert.ok(linf >= p.s * info.dist[a][b] - 1e-12, `${label}: ${p.names[i]}–${p.names[j]} zu nah`);
    if (linf < p.s * info.dist[a][b] + 1e-12) tight++;
  }));
  assert.ok(tight >= 1 && tight === p.active.length, `${label}: Engpass-Paare`);
}

test('Quadrat-Packing: Skorpion auf dem Quadrat, Spitzen auf dem Raster, symmetrisch', () => {
  const tree = buildTree('skorpion', {}), p = squarePackAuto(tree);
  assertSquarePack(tree, p, 'Skorpion');
  // deutlich besser als das Reihen-Layout auf ein Quadrat gezwängt (Maßstab je Papierbreite / Höhe = 0,109)
  const g = gridCP(tree).layout;
  assert.ok(g.s / g.H < 0.11);
  assert.ok(p.s >= 0.19, 'Maßstab ' + p.s);
  assert.ok(p.N <= 32);
  // links/rechts gespiegelt, unpaarige Spitzen (Kopf, Schwanz) auf der Mittellinie
  p.names.forEach((nm, i) => {
    const q = p.grid[i];
    if (/ links$/.test(nm)) { const r = p.grid[p.names.indexOf(nm.replace(/links$/, 'rechts'))]; assert.deepEqual(r, [p.N - q[0], q[1]], nm); }
    if (!/links|rechts/.test(nm)) assert.equal(q[0], p.N / 2, nm);
  });
  // verschiedene Klappenlängen bleiben erhalten (Scheren 0,8, Beine 0,6, Schwanz 1,2)
  const len = nm => p.flaps.get(p.leaves[p.names.indexOf(nm)]);
  assert.ok(Math.abs(len('Schere links') - 0.8) < 1e-9 && Math.abs(len('Bein 2 links') - 0.6) < 1e-9 && Math.abs(len('Schwanz') - 1.2) < 1e-9);
  // gleich in jedem Lauf (fester Startwert)
  assert.deepEqual(squarePackAuto(tree).grid, p.grid);
});

test('Quadrat-Packing: alle Vorlagen, Zufallsparameter und freier Baum ohne Paare', () => {
  for (const t of Object.keys(TEMPLATES)) for (const seed of [0, 1, 2]) {
    const p0 = seed ? randomParams(t, seed) : {}, tree = buildTree(t, p0);
    const p = squarePack(tree, { N: 16, starts: 20, iters: 1500 });
    assertSquarePack(tree, p, `${t} ${JSON.stringify(p0)}`);
    assert.ok(p.symmetric && p.s > 0.1, `${t}: Maßstab ${p.s}`);
  }
  // freier Baum (Stern mit 5 Armen verschiedener Länge, keine links/rechts-Namen) ⇒ ohne Symmetrie
  const nodes = [{ id: 0, name: 'Mitte' }], edges = [];
  [0.5, 0.7, 0.9, 1.1, 0.3].forEach((l, k) => { nodes.push({ id: k + 1, name: 'Arm ' + k }); edges.push({ a: 0, b: k + 1, length: l }); });
  const star = { nodes, edges };
  const p = squarePack(star, { N: 16 });
  assert.equal(p.symmetric, false);
  assertSquarePack(star, p, 'Stern');
  assert.ok(p.s > 0.3, 'Stern Maßstab ' + p.s);
});

// ---------- B1b2a – Rand-Packing auf dem ganzzahligen Raster ----------
// Unabhängig nachgerechnet: ganzzahlige Baumlängen (Blattkanten aufgerundet), Baumabstände per Floyd-Warshall,
// Spitzen auf Rasterpunkten des Rands, max(|dx|, |dy|) ≥ Baumabstand für alle Paare.
function assertBorderPack(tree, p, label) {
  const n = tree.nodes.length, deg = new Array(n).fill(0);
  tree.edges.forEach(e => { deg[e.a]++; deg[e.b]++; });
  const D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
  for (const e of tree.edges) {
    const leaf = deg[e.a] === 1 || deg[e.b] === 1, len = leaf ? Math.ceil(e.length * p.k - 1e-9) : Math.max(1, Math.round(e.length * p.k));
    // Klappen nie zu kurz, Überschuss unter einer Rastereinheit
    if (leaf) assert.ok(len / p.k >= e.length - 1e-9 && len / p.k < e.length + 1 / p.k, `${label}: Klappenlänge`);
    D[e.a][e.b] = D[e.b][e.a] = Math.max(1, len);
  }
  for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) D[i][j] = Math.min(D[i][j], D[i][m] + D[m][j]);
  const leaves = [...p.grid.keys()], N = p.N;
  assert.equal(leaves.length, deg.filter(d => d === 1).length, `${label}: alle Spitzen platziert`);
  for (const l of leaves) {
    const [x, y] = p.grid.get(l);
    assert.ok(Number.isInteger(x) && Number.isInteger(y), `${label}: ${tree.nodes[l].name} nicht auf dem Raster`);
    assert.ok(x === 0 || y === 0 || x === N || y === N, `${label}: ${tree.nodes[l].name} nicht am Rand`);
    assert.ok(x >= 0 && y >= 0 && x <= N && y <= N, `${label}: außerhalb`);
  }
  for (const a of leaves) for (const b of leaves) {
    if (a >= b) continue;
    const [p1, p2] = [p.grid.get(a), p.grid.get(b)];
    assert.ok(Math.max(Math.abs(p1[0] - p2[0]), Math.abs(p1[1] - p2[1])) >= D[a][b], `${label}: ${tree.nodes[a].name} – ${tree.nodes[b].name} zu nah`);
  }
  assert.ok(Math.abs(p.s - p.k / N) < 1e-12);
}

test('Rand-Packing (B1b2a): Skorpion auf dem Quadrat ≥ 0,18, ganzzahliges Raster, diagonal gespiegelt', () => {
  const tree = buildTree('skorpion', {});
  const p = borderPack(tree);
  assertBorderPack(tree, p, 'Skorpion');
  assert.ok(p.s >= 0.18, 'Maßstab ' + p.s); // Ziel B1b2 (≥ 80 % der Baum-Methode 0,220); Quadrat-Packing B1b1 0,196
  assert.equal(p.symmetric, 'diag');
  const at = nm => p.grid.get(tree.nodes.findIndex(x => x.name === nm));
  // Spiegelung an der Diagonale; Schwanz und Kopf in den Ecken auf der Diagonale
  for (const nd of tree.nodes) if (/ links$/.test(nd.name)) assert.deepEqual(at(nd.name.replace(/links$/, 'rechts')), [...at(nd.name)].reverse(), nd.name);
  assert.deepEqual(at('Schwanz'), [0, 0]);
  assert.deepEqual(at('Kopf'), [p.N, p.N]);
  // unsymmetrisch etwas größer, gleiche Bedingungen
  const u = borderPack(tree, { symmetric: false });
  assertBorderPack(tree, u, 'Skorpion frei');
  assert.ok(u.s >= p.s - 1e-12);
  assert.deepEqual([...borderPack(tree).grid], [...p.grid]); // gleich in jedem Lauf
});

test('Rand-Packing (B1b2a): alle Vorlagen, Zufallsparameter, k = 4/8 und freier Baum', () => {
  for (const t of Object.keys(TEMPLATES)) for (const seed of [0, 1, 2]) for (const k of [4, 8]) {
    const p0 = seed ? randomParams(t, seed) : {}, tree = buildTree(t, p0);
    const p = borderPack(tree, { k, orders: 80, tries: 500 });
    assertBorderPack(tree, p, `${t} k=${k} ${JSON.stringify(p0)}`);
    // symmetrisch, sobald höchstens zwei Spitzen ohne Partner sind (Vierbeiner mit einem Ohr: drei)
    const names = tree.leaves.map(l => tree.nodes[l].name), unpaired = names.filter(nm => !/ (links|rechts)$/.test(nm) && !/^Ohr [12]$/.test(nm) || (/^Ohr/.test(nm) && names.filter(x => /^Ohr/.test(x)).length !== 2));
    assert.equal(!!p.symmetric, unpaired.length <= 2, `${t}: Symmetrie ${p.symmetric}`);
    assert.ok(p.s > 0.1, `${t}: Maßstab ${p.s}`);
  }
  const nodes = [{ id: 0, name: 'Mitte' }], edges = [];
  [0.5, 0.7, 0.9, 1.1, 0.3].forEach((l, k) => { nodes.push({ id: k + 1, name: 'Arm ' + k }); edges.push({ a: 0, b: k + 1, length: l }); });
  const star = { nodes, edges }, p = borderPack(star, { k: 6 });
  assert.equal(p.symmetric, false);
  assertBorderPack(star, p, 'Stern');
  assert.ok(p.s > 0.3, 'Stern ' + p.s);
});
