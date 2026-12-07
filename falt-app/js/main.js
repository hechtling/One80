import { emptySquare, birdBase, parseFOLD, parseSVG, toFOLDText } from './fold.js';
import { FoldSim } from './sim.js';
import { CPView } from './cpview.js';
import { View3D } from './view3d.js';
import { checkFoldability } from './check.js';
import { TEMPLATES, buildTree, defaultParams, treeToJSON, treeFromJSON } from './tree.js';
import { TreeView } from './treeview.js';
import { generateCP } from './generate.js';

const $ = s => document.querySelector(s);
const cpView = new CPView($('#cp'));
const view = new View3D($('#v3'));
cpView.onVertex = b => {
  const chk = $('#check-info');
  chk.classList.replace('ok', 'err');
  chk.textContent = `Knoten ${b.v} (${b.mountain} Berg / ${b.valley} Tal): ${b.errors.join(' · ')}`;
};
let fold, sim;

function load(f) {
  fold = f;
  const rep = checkFoldability(fold);
  cpView.show(fold, rep);
  const chk = $('#check-info');
  chk.classList.toggle('ok', rep.ok); chk.classList.toggle('err', !rep.ok);
  chk.textContent = rep.ok
    ? `✓ faltbar (${rep.checked} Knoten geprüft)`
    : `✗ ${rep.bad.length} von ${rep.checked} Knoten nicht flach faltbar – roten Punkt antippen`;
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

// ---------- Körperbau-Editor (M4) ----------
const treeView = new TreeView($('#tree'));
let tree, photo = null;

function download(text, name, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function saveTree() {
  try {
    localStorage.setItem('falt.tree', treeToJSON(tree, photo));
    $('#tree-info').textContent = `${tree.leaves.length} Spitzen · Gesamtlänge ${tree.totalLength.toFixed(2)} · gespeichert ✓`;
  } catch {
    $('#tree-info').textContent = 'Speicher voll – Foto evtl. zu groß';
  }
}

function setTree(t, refit = true) {
  tree = t;
  const b = treeView.box;
  const outside = !b || t.nodes.some(n => n.x < b.x || n.x > b.x + b.w || -n.y < b.y || -n.y > b.y + b.h);
  if (refit || outside) treeView.show(tree); else { treeView.tree = tree; treeView.draw(); }
  saveTree();
}

function buildParamUI() {
  const box = $('#tree-params');
  box.textContent = '';
  for (const [k, d] of Object.entries(TEMPLATES[tree.template].params)) {
    const lab = document.createElement('label'); lab.textContent = d.label; lab.htmlFor = 'tp-' + k;
    const inp = Object.assign(document.createElement('input'), { type: 'range', id: 'tp-' + k, min: d.min, max: d.max, step: d.step, value: tree.params[k] });
    const out = document.createElement('output');
    const fmt = v => d.count ? String(v) : (+v).toFixed(2);
    out.textContent = fmt(tree.params[k]);
    inp.addEventListener('input', () => {
      out.textContent = fmt(inp.value);
      setTree(buildTree(tree.template, { ...tree.params, [k]: +inp.value }), false);
    });
    box.append(lab, inp, out);
  }
}

function applyPhoto() {
  treeView.setPhoto(photo);
  $('#photo-ctl').style.display = photo ? '' : 'none';
  if (photo) { $('#photo-w').value = photo.w; $('#photo-o').value = photo.opacity; }
}

function loadTree(t, ph) {
  setTree(t);
  photo = ph;
  applyPhoto();
  $('#tree-tpl').value = t.template;
  buildParamUI();
  saveTree();
}

for (const [k, d] of Object.entries(TEMPLATES)) $('#tree-tpl').append(new Option(d.name, k));
$('#tree-tpl').addEventListener('change', e => loadTree(buildTree(e.target.value, defaultParams(e.target.value)), photo));
$('#photo-w').addEventListener('input', e => { photo.w = +e.target.value; applyPhoto(); saveTree(); });
$('#photo-o').addEventListener('input', e => { photo.opacity = +e.target.value; applyPhoto(); saveTree(); });
treeView.onPhotoMoved = saveTree;

// Foto verkleinern (max. 1024 px, JPEG), damit es in den lokalen Speicher passt
$('#photo-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const b = treeView.box;
  photo = { src: c.toDataURL('image/jpeg', 0.8), x: b.x, y: b.y, w: b.w, aspect: c.height / c.width, opacity: 0.5 };
  applyPhoto();
  saveTree();
});

function setMode(m) {
  $('#cp-pane').classList.toggle('mode-tree', m === 'tree');
  document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  if (m === 'tree') { treeView.fit(); treeView.draw(); } else cpView.apply();
}
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

const actions = {
  photo: () => $('#photo-file').click(),
  photoOff: () => { photo = null; applyPhoto(); saveTree(); },
  treeSave: () => download(treeToJSON(tree, photo), TEMPLATES[tree.template].name + '.falt'),
  new: () => { setPct(0); load(emptySquare()); },
  bird: () => load(birdBase()),
  open: () => $('#file').click(),
  save: () => download(toFOLDText(fold), (fold.frame_title || 'muster').replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.fold'),
  view: () => { view.resetView(); cpView.resetView(); },
  generate: () => {
    const info = $('#gen-info');
    try {
      const g = generateCP(tree, { square: $('#gen-square').checked });
      const p = g.packing, f = x => x.toFixed(2);
      const over = p.parts.filter(x => x.have - x.want > 0.01).map(x => `${{ hinterbeine: 'Hinterbeine', vorderbeine: 'Vorderbeine', schwanz: 'Schwanz', kopf: 'Kopf', koerper: 'Körper' }[x.name]} +${f(x.have - x.want)}`);
      info.textContent = `Papier 1 : ${f(p.height)} · Klappen ${f(p.flap)}, Körper ${f(p.body)} · ${g.check.ok ? 'gültig ✓' : 'Fehler ✗'}`
        + (over.length ? ` · Überschuss (einfalten): ${over.join(', ')}` : '');
      setPct(0); load(g.fold); setMode('cp');
      $('#cp-info').textContent += ' · ' + info.textContent;
    } catch (e) { info.textContent = e.message; }
  },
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
    if (/"falt_tree"/.test(text)) { const r = treeFromJSON(text); loadTree(r.tree, r.photo); setMode('tree'); return; }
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
let startTree;
try { const t = localStorage.getItem('falt.tree'); if (t) startTree = treeFromJSON(t); } catch { /* ignorieren */ }
loadTree(startTree?.tree || buildTree('vierbeiner', {}), startTree?.photo || null);
requestAnimationFrame(frame);
