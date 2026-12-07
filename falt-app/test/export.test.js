import test from 'node:test';
import assert from 'node:assert/strict';
import { birdBase } from '../js/fold.js';
import { buildTree, treeToJSON, treeFromJSON } from '../js/tree.js';
import { generateCP } from '../js/generate.js';
import { layoutPage, toSVG, toPDF, thumbSVG } from '../js/export.js';
import { createCollection } from '../js/collection.js';

const cpLines = svg => [...svg.split('<g id="cp">')[1].split('</g>')[0].matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)" data-a="(\w)"[^>]*>/g)]
  .map(m => ({ p: [+m[1], +m[2]], q: [+m[3], +m[4]], a: m[5], tag: m[0] }));

test('SVG-Export: alle Kanten mit richtiger Zuordnung und Linienart', () => {
  const fold = birdBase();
  const lay = layoutPage(fold, { title: 'Kranich' });
  const lines = cpLines(toSVG(lay));
  assert.equal(lines.length, fold.edges_vertices.length);
  // jede Kante des Musters genau einmal, mit gleicher Zuordnung (Punkte zurückgerechnet)
  const V = fold.vertices_coords, s = lay.scale;
  const xs = V.map(v => v[0]), ys = V.map(v => v[1]);
  const x0 = Math.min(...xs), y1 = Math.max(...ys);
  const ox = lay.lines.reduce((m, l) => Math.min(m, l.p[0], l.q[0]), Infinity);
  const oy = lay.lines.reduce((m, l) => Math.min(m, l.p[1], l.q[1]), Infinity);
  const key = (p, q) => [p, q].map(([x, y]) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)}`).sort().join('|');
  const want = new Map(fold.edges_vertices.map(([a, b], i) => [key(V[a], V[b]), fold.edges_assignment[i]]));
  const back = ([x, y]) => [x0 + (x - ox) / s, y1 - (y - oy) / s];
  for (const l of lines) assert.equal(want.get(key(back(l.p), back(l.q))), l.a);
  const cnt = k => lines.filter(l => l.a === k).length;
  for (const k of ['M', 'V', 'B']) assert.equal(cnt(k), fold.edges_assignment.filter(a => a === k).length, k);
  // Schwarz-Weiß unterscheidbar: Berg und Tal mit verschiedenem Strichmuster, Rand durchgezogen
  const dash = k => lines.find(l => l.a === k).tag.match(/stroke-dasharray="([^"]+)"/)?.[1];
  assert.ok(dash('M') && dash('V') && dash('M') !== dash('V'));
  assert.equal(dash('B'), undefined);
});

test('Seitenlayout: Rand, Titel, Papiergröße, Rechteck-Seitenverhältnis', () => {
  const sq = layoutPage(birdBase(), { page: 'A4', paperCm: 15, title: 'X' });
  assert.ok(Math.abs(sq.paper[0] - 150) < 1e-6 && Math.abs(sq.paper[1] - 150) < 1e-6);
  for (const l of sq.lines) for (const [x, y] of [l.p, l.q]) assert.ok(x >= 12 && x <= sq.pw - 12 && y >= 12 && y <= sq.ph - 12);
  assert.ok(sq.texts.some(t => t.text === 'X') && sq.texts.some(t => /15,0 × 15,0 cm/.test(t.text)));
  const big = layoutPage(birdBase(), { page: 'A4', paperCm: 50 });
  assert.ok(big.paper[0] < 200 && /verkleinert/.test(big.texts[1].text));
  const g = generateCP(buildTree('vierbeiner', {}), { square: false });
  const r = layoutPage(g.fold, {});
  const asp = g.packing.height; // Papier 1 : height
  assert.ok(Math.abs(Math.max(...r.paper) / Math.min(...r.paper) - Math.max(asp, 1 / asp)) < 1e-6);
});

test('PDF: gültiger Aufbau (xref-Offsets) und Linien je Kante', () => {
  const lay = layoutPage(birdBase(), { title: 'Kranich – Größe' });
  const pdf = String.fromCharCode(...toPDF(lay));
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF'));
  const xref = +pdf.match(/startxref\n(\d+)/)[1];
  assert.ok(pdf.slice(xref).startsWith('xref'));
  const offs = [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map(m => +m[1]);
  offs.forEach((o, i) => assert.ok(pdf.slice(o).startsWith(`${i + 1} 0 obj`)));
  assert.equal((pdf.match(/ l S/g) || []).length, lay.lines.length + lay.deko.length);
  assert.ok(pdf.includes('(Kranich \\226 Gr\\366\\337e)'));
  const len = +pdf.match(/\/Length (\d+)/)[1];
  assert.equal(pdf.match(/>>\nstream\n([\s\S]*?)\nendstream/)[1].length, len);
});

test('Sammlung: speichern/laden-Rundreise, umbenennen, löschen, Import/Export', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  const c = createCollection(storage);
  const tree = buildTree('vierbeiner', { hals: 0.9 });
  const fold = generateCP(tree).fold;
  const id = c.save({ name: ' Fuchs ', tree: JSON.parse(treeToJSON(tree, null)), fold, thumb: thumbSVG(fold) });
  const m = createCollection(storage).get(id); // frische Instanz liest aus dem Speicher
  assert.equal(m.name, 'Fuchs');
  assert.deepEqual(m.fold, JSON.parse(JSON.stringify(fold)));
  assert.deepEqual(treeFromJSON(m.tree).tree.params, tree.params);
  assert.ok(m.thumb.startsWith('<svg'));
  c.save({ name: 'Vogel', tree: m.tree, fold: birdBase() });
  assert.deepEqual(c.list().map(e => e.name).sort(), ['Fuchs', 'Vogel']);
  c.rename(id, 'Wolf');
  assert.equal(c.get(id).name, 'Wolf');
  c.save({ id, name: 'Wolf', tree: m.tree, fold: birdBase() }); // überschreiben
  assert.equal(c.list().length, 2);
  assert.equal(c.get(id).fold.edges_vertices.length, birdBase().edges_vertices.length);
  const text = c.exportText();
  c.remove(id);
  assert.equal(c.get(id), null);
  assert.deepEqual(c.list().map(e => e.name), ['Vogel']);
  const mem2 = new Map();
  const c2 = createCollection({ getItem: k => mem2.get(k) ?? null, setItem: (k, v) => mem2.set(k, v), removeItem: k => mem2.delete(k) });
  assert.equal(c2.importText(text), 2);
  assert.deepEqual(c2.list().map(e => e.name).sort(), ['Vogel', 'Wolf']);
  assert.throws(() => c2.importText('{"x":1}'));
});
