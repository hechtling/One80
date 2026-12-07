import { emptySquare, birdBase, parseFOLD, parseSVG, toFOLDText } from './fold.js';
import { FoldSim } from './sim.js';
import { CPView } from './cpview.js';
import { View3D } from './view3d.js';

const $ = s => document.querySelector(s);
const cpView = new CPView($('#cp'));
const view = new View3D($('#v3'));
let fold, sim;

function load(f) {
  fold = f;
  cpView.show(fold);
  sim = new FoldSim(fold);
  sim.setPercent($('#pct').value / 100);
  view.setModel(sim.pos, sim.tris, fold.edges_vertices.map(([a, b], i) => ({ a, b, asg: fold.edges_assignment[i] })));
  $('#title').textContent = fold.frame_title || '';
  const cnt = k => fold.edges_assignment.filter(a => a === k).length;
  $('#cp-info').textContent = `${fold.vertices_coords.length} Punkte · ${cnt('M')} Berg · ${cnt('V')} Tal`;
  try { localStorage.setItem('falt.last', toFOLDText(fold)); } catch { /* voll */ }
}

// Simulation läuft je Bild mit festem Zeitbudget, damit das Tablet flüssig bleibt
function frame() {
  if (sim) {
    const t0 = performance.now();
    let steps = 0, v = 0;
    while (performance.now() - t0 < 9 && steps < 400) { v = sim.run(10); steps += 10; }
    view.update(sim.pos);
    $('#sim-info').textContent = v < 1e-3 ? 'in Ruhe' : 'faltet …';
  }
  view.render();
  requestAnimationFrame(frame);
}

function setPct(p) {
  $('#pct').value = p;
  $('#pct-out').textContent = `${p} %`;
  sim?.setPercent(p / 100);
}

$('#pct').addEventListener('input', e => setPct(+e.target.value));

const actions = {
  new: () => { setPct(0); load(emptySquare()); },
  bird: () => load(birdBase()),
  open: () => $('#file').click(),
  save: () => {
    const blob = new Blob([toFOLDText(fold)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (fold.frame_title || 'muster').replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.fold';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  view: () => { view.resetView(); cpView.resetView(); },
  flat: () => setPct(0),
  full: () => setPct(100),
};
document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => actions[b.dataset.act]()));

$('#file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const f = /\.svg$/i.test(file.name) || text.trimStart().startsWith('<') ? parseSVG(text) : parseFOLD(text);
    f.frame_title ||= file.name.replace(/\.\w+$/, '');
    setPct(0);
    load(f);
  } catch (err) {
    alert('Datei konnte nicht gelesen werden:\n' + err.message);
  }
});

let start;
try { const t = localStorage.getItem('falt.last'); if (t) start = parseFOLD(t); } catch { /* ignorieren */ }
load(start || emptySquare());
requestAnimationFrame(frame);
