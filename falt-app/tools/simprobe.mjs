// Messung A3: Faltsimulation am Regler für Vorlagen + Zufallsbäume (Dehnung, Versuche des Wächters, Schritte/Zeit).
// Aufruf: node tools/simprobe.mjs [Anzahl Zufallsbäume] [Namen, z. B. insekt,zufall2]
import { buildTree, TEMPLATES } from '../js/tree.js';
import { treeMakerCP } from '../js/treemaker.js';
import { birdBase } from '../js/fold.js';
import { FoldSim } from '../js/sim.js';

function randomTree(seed) {
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nodes = [{ name: 'r' }], edges = [], nl = 4 + Math.floor(r() * 5), ni = 1 + Math.floor(r() * 3);
  for (let i = 1; i <= ni; i++) { nodes.push({ name: 'i' + i }); edges.push({ a: Math.floor(r() * i), b: i, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  for (let k = 0; k < nl; k++) { const id = nodes.length; nodes.push({ name: 'l' + k }); edges.push({ a: Math.floor(r() * (ni + 1)), b: id, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  return { nodes, edges };
}
const cases = [['Vogelbasis', birdBase()]];
for (const t of Object.keys(TEMPLATES)) cases.push([t, treeMakerCP(buildTree(t, {})).fold]);
const N = +process.argv[2] || 10;
for (let i = 0; i < N; i++) cases.push(['zufall' + i, treeMakerCP(randomTree(100 + i)).fold]);
// Regler-Abläufe wie in der App (Wächter an): schnell = Sprung auf 100 %, langsam = 1 % je 20 Schritte,
// Stopp = erst 50 %, dann 100 %; zurück = 100 % → 0 % → 100 %. Danach laufen bis zum Urteil des Wächters.
function slide(f, proto, opts = {}) {
  const s = new FoldSim(f, { watch: true, ...opts });
  const go = p => { s.setPercent(p); if (p < 1) s.run(3000); else for (let i = 0; i < 60000 && !s.judged; i += 50) s.run(50); };
  if (proto === 'schnell') go(1);
  else if (proto === 'langsam') { for (let k = 1; k <= 100; k++) { s.setPercent(k / 100); s.run(20); } go(1); }
  else if (proto === 'stopp') { go(0.5); go(1); }
  else if (proto === 'zurück') { go(1); go(0); go(1); }
  return s;
}
const only = process.argv[3]?.split(',');
for (const [name, f] of cases) {
  if (only && !only.includes(name)) continue;
  const out = [];
  for (const pn of ['schnell', 'langsam', 'stopp', 'zurück']) {
    const t0 = Date.now(), s = slide(f, pn);
    out.push(`${pn} ${(s.strain() * 100).toFixed(2)}%${s.attempt ? ' V' + (s.attempt + 1) : ''} (${s.age}/${Date.now() - t0}ms)`);
  }
  console.log(name.padEnd(11), f.vertices_coords.length, out.join(' · '));
}
