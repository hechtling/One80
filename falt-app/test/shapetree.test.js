import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, TEMPLATES } from '../js/tree.js';
import { treeMakerCP } from '../js/treemaker.js';
import { buildTreeShaping } from '../js/shapetree.js';
import { checkFoldability } from '../js/check.js';

// größte Längenänderung einer Kante gegenüber dem CP über mehrere Zwischenlagen
function maxStretch(sh) {
  const F = sh.fold, V = F.vertices_coords;
  let worst = 0;
  for (let k = 0; k < sh.steps.length; k++) for (const t of [0, 0.3, 0.5, 0.8, 1]) {
    const P = sh.pose(k, t);
    for (const [a, b] of F.edges_vertices) {
      const d3 = Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]);
      worst = Math.max(worst, Math.abs(d3 - Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1])));
    }
  }
  return worst;
}

function randomTree(seed) { // wie in generate.test.js
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nodes = [{ name: 'r' }], edges = [], nl = 4 + Math.floor(r() * 5), ni = 1 + Math.floor(r() * 3);
  for (let i = 1; i <= ni; i++) { nodes.push({ name: 'i' + i }); edges.push({ a: Math.floor(r() * i), b: i, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  for (let k = 0; k < nl; k++) { const id = nodes.length; nodes.push({ name: 'l' + k }); edges.push({ a: Math.floor(r() * (ni + 1)), b: id, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  return { nodes, edges };
}

for (const tpl of ['vierbeiner', 'vogel', 'insekt']) {
  test(`A2 Ausformen (Baum-Methode): ${TEMPLATES[tpl].name} ergibt ein Tier ohne Dehnung`, () => {
    const g = treeMakerCP(buildTree(tpl, {}));
    const sh = buildTreeShaping(g);
    // erweiterter CP gültig und enthält alle Falten der Grundform
    assert.ok(sh.check.ok, JSON.stringify(sh.check.bad.slice(0, 3)));
    assert.ok(checkFoldability(sh.fold).ok);
    const has = p => sh.fold.vertices_coords.some(q => Math.abs(p[0] - q[0]) < 1e-7 && Math.abs(p[1] - q[1]) < 1e-7);
    assert.ok(g.fold.vertices_coords.every(has));
    assert.ok(sh.fold.edges_assignment.filter(a => a === 'M' || a === 'V').length > g.fold.edges_assignment.filter(a => a === 'M' || a === 'V').length);
    // Starrkörper: keine Kante ändert ihre Länge, in keiner Zwischenlage
    const st = maxStretch(sh);
    assert.ok(st < 1e-6, `Dehnung ${st}`);
    // Grundform (Schritt 1, t = 0): flach, alle Punkte in einer Ebene
    const P0 = sh.pose(0, 0);
    for (let i = 0; i < P0.length; i += 3) assert.ok(Math.abs(P0[i + 1]) < 1e-9);
    // Endlage: Spitzen zeigen in die erwartete Richtung (x vorn, z oben, y links)
    const P = sh.pose(sh.steps.length - 1, 1), tip = t => [P[3 * t.v], P[3 * t.v + 1], P[3 * t.v + 2]];
    const legs = sh.tips.filter(t => t.role === 'leg');
    assert.ok(legs.length >= 2);
    const zs = sh.fold.vertices_coords.map((_, i) => P[3 * i + 2]);
    const top = Math.max(...zs);
    for (const t of sh.tips) {
      const [x, y, z] = tip(t);
      if (t.role === 'leg') {
        assert.ok(z < -0.03, `${t.name} unten (z ${z})`);
        assert.equal(Math.sign(y), t.side, `${t.name} Seite`);
      }
      if (t.role === 'wing') { assert.ok(z > 0.1, `${t.name} oben`); assert.equal(Math.sign(y), t.side, `${t.name} Seite`); }
      if (t.role === 'feeler') assert.ok(z > 0.02, `${t.name} oben (z ${z})`);
      if (t.role === 'head') { assert.ok(z > 0.05 && x > 0, `${t.name} vorn oben (x ${x}, z ${z})`); }
      if (t.role === 'tail') assert.ok(x < 0, `${t.name} hinten (x ${x})`);
    }
    // Kopf bzw. Fühler sind die vordersten Spitzen
    const front = sh.tips.filter(t => t.role === 'head' || t.role === 'feeler').map(t => tip(t)[0]);
    const back = sh.tips.filter(t => t.role === 'tail').map(t => tip(t)[0]);
    assert.ok(Math.max(...front) > Math.max(...back));
    if (tpl === 'vierbeiner') { // Hals nach vorn oben: Kopf ist der höchste Punkt
      const head = tip(sh.tips.find(t => t.role === 'head'));
      assert.ok(head[2] > top - 0.02, `Kopf oben ${head[2]} / ${top}`);
    }
    console.log(TEMPLATES[tpl].name, 'Streifen', sh.w.toFixed(3), '·', sh.nFold, 'Ziehharmonika-Falten ·', sh.ops.length, 'Umstülp-Falten ·', sh.fold.vertices_coords.length, 'Punkte');
  });
}

test('A2 Ausformen: Zufallsbäume und zufällige Vorlagen-Parameter – CP gültig, keine Dehnung', () => {
  let x = 4242; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const trees = [3, 1007, 1021, 1077, 1154, 1189].map(randomTree);
  for (let i = 0; i < 6; i++) {
    const tpl = Object.keys(TEMPLATES)[i % 3], p = {};
    for (const [k, d] of Object.entries(TEMPLATES[tpl].params)) p[k] = d.count ? d.min + Math.floor(r() * (d.max - d.min + 1)) : +(d.min + r() * (d.max - d.min)).toFixed(2);
    trees.push(buildTree(tpl, p));
  }
  for (const [i, tree] of trees.entries()) {
    const sh = buildTreeShaping(treeMakerCP(tree));
    assert.ok(sh.check.ok, `Baum ${i}: ${JSON.stringify(sh.check.bad.slice(0, 2))}`);
    const st = maxStretch(sh);
    assert.ok(st < 1e-6, `Baum ${i}: Dehnung ${st}`);
  }
});

test('A2b Körper gestreckt: Vierbeiner Hüfte–Schulter ≥ 80 % der Baumlänge × Maßstab', () => {
  let x = 77; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const params = [{}, { hals: 0 }, { koerper: 1.6, beine: 0.4 }, { koerper: 2, beine: 0.3, schwanz: 0.1 }];
  for (let i = 0; i < 6; i++) {
    const p = {};
    for (const [k, d] of Object.entries(TEMPLATES.vierbeiner.params)) p[k] = d.count ? d.min + Math.floor(r() * (d.max - d.min + 1)) : +(d.min + r() * (d.max - d.min)).toFixed(2);
    params.push(p);
  }
  for (const p of params) {
    const tree = buildTree('vierbeiner', p), g = treeMakerCP(tree);
    // Standard-Vierbeiner: Zusatzklappen setzen an Verzweigungsknoten an, nicht mitten auf dem Körper
    if (!Object.keys(p).length) assert.ok(!g.layout.W.nodes.some(n => n.name === 'Ansatz'));
    const sh = buildTreeShaping(g);
    assert.ok(sh.check.ok, JSON.stringify(p));
    const a = sh.nodePos(0, 2, 1), b = sh.nodePos(1, 2, 1); // Hüfte, Schulter in der Endlage
    const ratio = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / (sh.scale * tree.params.koerper);
    assert.ok(ratio >= 0.8, `Hüfte–Schulter nur ${(100 * ratio).toFixed(0)} % ${JSON.stringify(p)}`);
    assert.ok(b[0] > a[0], 'Schulter vor der Hüfte');
  }
});

test('A2c Ausformen-Richtungen bei Extremwerten (kurze Beine/Hals/Schwanz, kein Schwanz)', () => {
  // Fälle aus tools/stichprobe.mjs, die vorher falsch zeigten; Schwelle wie dort: 30 % der Klappenlänge
  const cases = [
    ['vogel', { koerper: 0.52, hals: 1.22, kopf: 0.73, fluegel: 1, beine: 0.53, schwanz: 0.12 }],      // kurzer Schwanz
    ['vogel', { koerper: 0.79, hals: 0.16, kopf: 0.1, fluegel: 0.31, beine: 1.01, schwanz: 0 }],        // ohne Schwanz
    ['vierbeiner', { koerper: 0.72, hals: 0.09, kopf: 0.47, beine: 1.41, schwanz: 0.54, ohren: 2, ohrlaenge: 0.29 }], // kurzer Hals
    ['vogel', { koerper: 0.72, hals: 1.03, kopf: 0.58, fluegel: 1.87, beine: 0.28, schwanz: 0.46 }],    // kurze Beine
    ['insekt', { koerper: 0.6, brust: 0.68, kopf: 0.31, beine: 0.28, beinpaare: 3, fuehler: 0.82, fluegel: 0.98 }],
    ['insekt', { koerper: 0.27, brust: 0.39, kopf: 0.3, beine: 0.32, beinpaare: 4, fuehler: 0.55, fluegel: 0.56 }],
  ];
  for (const [tpl, p] of cases) {
    const g = treeMakerCP(buildTree(tpl, p)), sh = buildTreeShaping(g), s = g.layout.s;
    assert.ok(sh.check.ok, `${tpl} ${JSON.stringify(p)}: CP ungültig`);
    assert.ok(maxStretch(sh) < 1e-6, `${tpl} ${JSON.stringify(p)}: Dehnung`);
    const P = sh.pose(sh.steps.length - 1, 1);
    for (const t of sh.tips) {
      const [x, y, z] = [P[3 * t.v], P[3 * t.v + 1], P[3 * t.v + 2]];
      const len = sh.flaps.find(f => f.name === t.name).length * s, at = `${tpl} ${JSON.stringify(p)} ${t.name}`;
      if (t.role === 'leg') { assert.ok(z < -0.3 * len, `${at} unten (z ${z}, Länge ${len})`); assert.equal(Math.sign(y), t.side, `${at} Seite`); }
      if (t.role === 'wing') assert.ok(z > 0.3 * len, `${at} oben`);
      if (t.role === 'head') assert.ok(z > 0.05 && x > 0, `${at} vorn oben (x ${x}, z ${z})`);
      if (t.role === 'tail') assert.ok(x < 0, `${at} hinten (x ${x})`);
    }
  }
});
