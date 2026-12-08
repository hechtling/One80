// Stichprobe Ausformen (A2b/A2c): 120 Zufallsfälle (Vorlagen mit zufälligen Reglern + freie Bäume)
// → Fehler, ungültige CPs, Spitzen-Richtungen (Schwelle 30 % der Klappenlänge), Ø Maßstab,
// Vierbeiner Hüfte–Schulter ≥ 80 %. Aufruf: node tools/stichprobe.mjs [Anzahl]
import { buildTree, TEMPLATES } from '../js/tree.js';
import { treeMakerCP } from '../js/treemaker.js';
import { buildTreeShaping } from '../js/shapetree.js';

function randomTree(seed) { // wie in test/generate.test.js
  let x = seed; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nodes = [{ name: 'r' }], edges = [], nl = 4 + Math.floor(r() * 5), ni = 1 + Math.floor(r() * 3);
  for (let i = 1; i <= ni; i++) { nodes.push({ name: 'i' + i }); edges.push({ a: Math.floor(r() * i), b: i, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  for (let k = 0; k < nl; k++) { const id = nodes.length; nodes.push({ name: 'l' + k }); edges.push({ a: Math.floor(r() * (ni + 1)), b: id, length: +(0.2 + r() * 0.8).toFixed(2) }); }
  return { nodes, edges };
}

const N = +process.argv[2] || 120;
let x = 1234; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
const st = { err: 0, invalid: 0, dirs: 0, scale: 0, body: [], why: {}, bad: [] };
const note = (k, what) => { st.why[k] = (st.why[k] || 0) + 1; return what; };
for (let i = 0; i < N; i++) {
  let tree, tpl = 'frei', p = { seed: 5000 + i };
  if (i % 4 === 3) tree = randomTree(5000 + i);
  else {
    tpl = Object.keys(TEMPLATES)[i % 4]; p = {};
    for (const [k, d] of Object.entries(TEMPLATES[tpl].params)) p[k] = d.count ? d.min + Math.floor(r() * (d.max - d.min + 1)) : +(d.min + r() * (d.max - d.min)).toFixed(2);
    tree = buildTree(tpl, p);
  }
  try {
    const g = treeMakerCP(tree), sh = buildTreeShaping(g);
    st.scale += g.layout.s;
    if (!sh.check.ok) { st.invalid++; st.bad.push([tpl, 'ungültig', p]); continue; }
    const P = sh.pose(sh.steps.length - 1, 1), wrong = [];
    for (const t of sh.tips) {
      const X = P[3 * t.v], Y = P[3 * t.v + 1], Z = P[3 * t.v + 2];
      const len = (sh.flaps.find(f => f.name === t.name)?.length ?? 1) * g.layout.s;
      if (t.role === 'leg' && !(Z < -0.3 * len)) wrong.push(note('Bein unten', t.name));
      else if (t.role === 'leg' && Math.sign(Y) !== t.side) wrong.push(note('Bein Seite', t.name));
      if (t.role === 'wing' && !(Z > 0.3 * len)) wrong.push(note('Flügel oben', t.name));
      if (t.role === 'head' && !(Z > 0.05 && X > 0)) wrong.push(note('Kopf vorn oben', t.name));
      if (t.role === 'tail' && !(X < 0)) wrong.push(note('Schwanz hinten', t.name));
    }
    if (!wrong.length) st.dirs++; else st.bad.push([tpl, wrong.join(', '), p]);
    if (tpl === 'vierbeiner') {
      const a = sh.nodePos(0, 2, 1), b = sh.nodePos(1, 2, 1);
      st.body.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / (g.layout.s * p.koerper));
    }
  } catch (e) { st.err++; st.bad.push([tpl, 'Fehler: ' + e.message, p]); }
}
for (const b of st.bad) console.log(b[0].padEnd(10), b[1], JSON.stringify(b[2]));
console.log(`\n${N} Fälle · Fehler ${st.err} · ungültig ${st.invalid} · alle Richtungen ok ${st.dirs}/${N} · Ø Maßstab ${(st.scale / (N - st.err)).toFixed(4)}`
  + ` · Vierbeiner Körper ≥ 80 %: ${st.body.filter(v => v >= 0.8).length}/${st.body.length}`);
console.log('Gründe:', JSON.stringify(st.why));
