// A3: Faltsimulation am Regler robust – Rampe zum Reglerziel + Wächter (Neustart bei falschem Minimum)
import test from 'node:test';
import assert from 'node:assert/strict';
import { FoldSim } from '../js/sim.js';
import { birdBase } from '../js/fold.js';
import { buildTree, TEMPLATES } from '../js/tree.js';
import { treeMakerCP } from '../js/treemaker.js';

function randomTree(seed) { // wie in test/generate.test.js
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nodes = [{ name: 'r' }], edges = [], nl = 4 + Math.floor(r() * 5), ni = 1 + Math.floor(r() * 3);
  for (let i = 1; i <= ni; i++) { nodes.push({ name: 'i' + i }); edges.push({ a: Math.floor(r() * i), b: i, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  for (let k = 0; k < nl; k++) { const id = nodes.length; nodes.push({ name: 'l' + k }); edges.push({ a: Math.floor(r() * (ni + 1)), b: id, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  return { nodes, edges };
}

// Regler wie in der App: schnell = Sprung auf 100 %, langsam = 1 % je 20 Schritte; laufen bis zum Urteil
function slide(f, proto, opts = {}) {
  const s = new FoldSim(f, { watch: true, ...opts });
  if (proto === 'langsam') for (let k = 1; k <= 100; k++) { s.setPercent(k / 100); s.run(20); }
  s.setPercent(1);
  for (let i = 0; i < 600 && !s.judged; i++) s.run(50);
  assert.ok(s.judged, 'Wächter hat geurteilt');
  return s;
}

const cases = [['Vogelbasis', birdBase()]];
for (const t of Object.keys(TEMPLATES)) cases.push([TEMPLATES[t].name, treeMakerCP(buildTree(t, {})).fold]);
for (let i = 0; i < 10; i++) cases.push(['Zufallsbaum ' + i, treeMakerCP(randomTree(100 + i)).fold]);

for (const proto of ['schnell', 'langsam']) {
  test(`Regler ${proto}: alle Vorlagen + 10 Zufallsbäume falten mit < 2 % Dehnung`, () => {
    for (const [name, f] of cases) {
      const s = slide(f, proto);
      assert.ok(s.strain() < 0.02, `${name}: Dehnung ${(s.strain() * 100).toFixed(2)} %`);
      assert.equal(s.status, 'in Ruhe', name);
    }
  });
}

test('Wächter: Sprung ohne Rampe landet im falschen Minimum, Neustart rettet', () => {
  for (const [name, t] of [['Insekt', buildTree('insekt', {})], ['Zufallsbaum 2', randomTree(102)]]) {
    const f = treeMakerCP(t).fold;
    const raw = new FoldSim(f, { rate: 0 });
    raw.setPercent(1); raw.run(4000);
    assert.ok(raw.strain() > 0.02, `${name} ohne Rampe/Wächter: ${(raw.strain() * 100).toFixed(1)} %`);
    const s = slide(f, 'schnell', { rate: 0 });
    assert.ok(s.attempt >= 1, `${name}: neu gefaltet`);
    assert.ok(s.strain() < 0.02, `${name}: Dehnung ${(s.strain() * 100).toFixed(2)} %`);
  }
});

test('Rampe: Prozent folgt dem Regler mit begrenzter Geschwindigkeit, auch rückwärts', () => {
  const s = new FoldSim(birdBase(), { rate: 0.01 });
  s.setPercent(1); s.run(10);
  assert.ok(Math.abs(s.percent - 0.1) < 1e-9);
  s.run(200);
  assert.equal(s.percent, 1);
  s.setPercent(0.5); s.run(20);
  assert.ok(Math.abs(s.percent - 0.8) < 1e-9);
  const t = new FoldSim(birdBase(), { rate: 0 });
  t.setPercent(0.7);
  assert.equal(t.percent, 0.7);
});

test('Wächter urteilt bei Zwischenstufen nicht (dort ist Dehnung normal)', () => {
  const s = new FoldSim(treeMakerCP(buildTree('insekt', {})).fold, { watch: true });
  s.setPercent(0.5); s.run(5000);
  assert.equal(s.judged, false);
  assert.equal(s.attempt, 0);
});
