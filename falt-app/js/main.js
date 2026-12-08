import { emptySquare, birdBase, parseFOLD, parseSVG, toFOLDText } from './fold.js';
import { FoldSim, earClip } from './sim.js';
import { CPView } from './cpview.js';
import { View3D } from './view3d.js';
import { checkFoldability } from './check.js';
import { TEMPLATES, buildTree, defaultParams, treeToJSON, treeFromJSON } from './tree.js';
import { TreeView } from './treeview.js';
import { generateCP } from './generate.js';
import { treeMakerCP } from './treemaker.js';
import { gridCP } from './bpgrid.js';
import { buildShaping, quadrupedHeight } from './shape.js';
import { buildTreeShaping } from './shapetree.js';
import { layoutPage, toSVG, toPDF, thumbSVG } from './export.js';
import { createCollection } from './collection.js';
import { saveFile } from './share.js';

const $ = s => document.querySelector(s);
const cpView = new CPView($('#cp'));
const view = new View3D($('#v3'));
cpView.onVertex = b => {
  const chk = $('#check-info');
  chk.classList.replace('ok', 'err');
  chk.textContent = `Knoten ${b.v} (${b.mountain} Berg / ${b.valley} Tal): ${b.errors.join(' · ')}`;
};
let fold, sim;
let shaping = null; // Ausformen (M7): { sh, k, t, play: null | 'step' | 'all' }
// Ausformen für Baum-Methode-CPs (A2): letztes erzeugtes Muster + alle FOLD-Objekte, die dazu passen
let treeGen = null; // { g, sh, folds: Set }
const canTreeShape = f => !!treeGen?.folds.has(f);
const gridFolds = new WeakSet(); // Raster-CPs (B1a): noch kein Ausformen (B1c)

function showCP(f, rep) {
  cpView.show(f, rep);
  const chk = $('#check-info');
  chk.classList.toggle('ok', rep.ok); chk.classList.toggle('err', !rep.ok);
  chk.textContent = rep.ok
    ? `✓ faltbar (${rep.checked} Knoten geprüft)`
    : `✗ ${rep.bad.length} von ${rep.checked} Knoten nicht flach faltbar – roten Punkt antippen`;
}

const longPaper = () => fold.vertices_coords.some(v => Math.abs(v[0]) > 0.55 || Math.abs(v[1]) > 0.55);
function load(f) {
  fold = f;
  shapeStop();
  showCP(fold, checkFoldability(fold));
  $('#shape-btn').hidden = gridFolds.has(fold) || !(canTreeShape(fold) || quadrupedHeight(fold));
  sim = new FoldSim(fold, { watch: true }); // A3: Regler mit Rampe, bei falschem Minimum automatisch neu
  sim.setPercent($('#pct').value / 100);
  view.setModel(sim.pos, sim.tris, fold.edges_vertices.map(([a, b], i) => ({ a, b, asg: fold.edges_assignment[i] })));
  // langes Papier (z. B. Raster-CP): Kamera auf das ganze Blatt ausrichten
  if (longPaper()) view.frame(sim.pos);
  $('#title').textContent = fold.frame_title || '';
  const cnt = k => fold.edges_assignment.filter(a => a === k).length;
  $('#cp-info').textContent = `${fold.vertices_coords.length} Punkte · ${cnt('M')} Berg · ${cnt('V')} Tal`;
  try { localStorage.setItem('falt.last', toFOLDText(fold)); } catch { /* voll */ }
}

// Simulation läuft je Bild mit festem Zeitbudget, damit das Tablet flüssig bleibt
function frame() {
  if (shaping) shapeFrame();
  else if (sim) {
    const t0 = performance.now();
    let steps = 0, v = 0;
    while (performance.now() - t0 < 9 && steps < 400) { v = sim.run(10); steps += 10; }
    view.update(sim.pos);
    const st = sim.status;
    $('#sim-info').textContent = st.startsWith('faltet') ? st + ' …' : st === 'in Ruhe' && !sim.judged && v >= 1e-3 ? 'faltet …' : st;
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

// ---------- Ausformen (M7): Standardschritte nach der Grundform ----------
function shapeStart() {
  let sh;
  if (canTreeShape(fold)) {
    try { sh = treeGen.sh ??= buildTreeShaping(treeGen.g); }
    catch (e) { alert('Ausformen nicht möglich:\n' + e.message); return; }
    treeGen.folds.add(sh.fold);
  } else {
    const h = quadrupedHeight(fold);
    if (!h) return;
    sh = buildShaping(h);
  }
  fold = sh.fold;
  showCP(fold, sh.check);
  const cnt = k => fold.edges_assignment.filter(a => a === k).length;
  $('#cp-info').textContent = `${fold.vertices_coords.length} Punkte · ${cnt('M')} Berg · ${cnt('V')} Tal · inkl. Ausform-Falten`;
  try { localStorage.setItem('falt.last', toFOLDText(fold)); } catch { /* voll */ }
  const tris = fold.faces_vertices.flatMap(f => earClip(fold.vertices_coords, f).flat());
  shaping = { sh, k: 0, t: 0, play: null };
  view.setModel(sh.pose(0, 0), tris, fold.edges_vertices.map(([a, b], i) => ({ a, b, asg: fold.edges_assignment[i] })));
  // Kamera so, dass Grundform und fertiges Tier ganz zu sehen sind
  const p0 = sh.pose(0, 0), p1 = sh.pose(sh.steps.length - 1, 1), both = new Float64Array(p0.length * 2);
  both.set(p0); both.set(p1, p0.length);
  view.frame(both);
  $('#shape-ctl').hidden = false;
  document.querySelector('.fold-ctl:not(.shape-ctl)').hidden = true;
  $('#sim-info').textContent = 'Ausformen';
  shapeUI();
}
function shapeStop() {
  shaping = null;
  $('#shape-ctl').hidden = true;
  document.querySelector('.fold-ctl:not(.shape-ctl)').hidden = false;
}
function shapeUI() {
  const { sh, k, t, play } = shaping, st = sh.steps[k];
  $('#shape-name').textContent = `Schritt ${k + 1}/${sh.steps.length}: ${st.name}`;
  $('#shape-hint').textContent = st.hint;
  $('#shape-t').value = Math.round(t * 100);
  $('#shape-play').textContent = play ? 'Halt' : 'Ablauf';
}
let lastT = 0;
function shapeFrame() {
  const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const s = shaping;
  if (s.play) {
    s.t = Math.min(1, s.t + dt / 1.6);
    if (s.t >= 1) {
      if (s.play === 'all' && s.k < s.sh.steps.length - 1) { s.k++; s.t = 0; } else s.play = null;
    }
    shapeUI();
    s.dirty = true;
  }
  if (s.dirty) { view.update(s.sh.pose(s.k, s.t)); s.dirty = false; }
}
function shapeSet(k, t, play = null) {
  Object.assign(shaping, { k, t, play, dirty: true });
  shapeUI();
}
$('#shape-t').addEventListener('input', e => shaping && shapeSet(shaping.k, e.target.value / 100));

// ---------- Körperbau-Editor (M4) ----------
const treeView = new TreeView($('#tree'));
let tree, photo = null;

function download(data, name, type = 'application/json') {
  saveFile(data, name, type).catch(e => { if (!/cancel/i.test(e?.message)) alert('Speichern fehlgeschlagen:\n' + e.message); });
}
const fileName = s => (s || 'muster').replace(/[^\wäöüÄÖÜß-]+/g, '_');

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
  // einfaches Layout (mit Ausformen) gibt es nur für Vierbeiner
  document.querySelectorAll('.simple-only').forEach(el => { el.hidden = tree.template !== 'vierbeiner'; });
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
  save: () => download(toFOLDText(fold), fileName(fold.frame_title) + '.fold'),
  print: () => { $('#pr-title').value = fold.frame_title || ''; openSheet('#print-sheet'); printPreview(); },
  pdf: () => download(toPDF(printLayout()), fileName($('#pr-title').value) + '.pdf', 'application/pdf'),
  svg: () => download(toSVG(printLayout()), fileName($('#pr-title').value) + '.svg', 'image/svg+xml'),
  coll: () => { $('#coll-name').value = currentName; openSheet('#coll-sheet'); renderColl(); },
  collSave: () => collSave(null),
  collUpdate: () => collSave(currentId),
  collExport: () => download(coll.exportText(), 'Falt-Sammlung.faltsammlung'),
  collImport: () => $('#coll-file').click(),
  view: () => { if (longPaper()) view.frame(sim.pos); else view.resetView(); cpView.resetView(); },
  generate: () => {
    const info = $('#gen-info');
    let note = '';
    if ($('#gen-grid').checked) {
      // Raster-Generator (B1a): Box-Pleating, Reihen entlang der Längsachse, Rechteck-Papier
      try {
        const g = gridCP(tree, { title: TEMPLATES[tree.template].name + ' (Raster)' }), L = g.layout, f = x => x.toFixed(2);
        const over = [];
        for (const r of L.rows) {
          for (const b of new Set(r.side)) if (L.F - b.len > 0.01) over.push(`${b.name.replace(/ (links|rechts)$/, '')} +${f(L.F - b.len)}`);
          if (r.center && L.F - r.center.len > 0.01) over.push(`${r.center.name} +${f(L.F - r.center.len)}`);
        }
        info.textContent = `Raster ${L.N} × ${Math.round(L.H * L.N)} · Papier 1 : ${f(L.H)} · ${L.rows.length} Reihen · Klappen ${f(L.F)} · Maßstab ${L.s.toFixed(3)}`
          + (g.stubs ? ` · ${g.stubs} Zusatzklappe${g.stubs > 1 ? 'n' : ''}` : '')
          + ` · ${g.check.ok ? 'gültig ✓' : 'Fehler ✗'}` + (over.length ? ` · Überschuss (einfalten): ${[...new Set(over)].join(', ')}` : '');
        treeGen = null; gridFolds.add(g.fold);
        setPct(0); load(g.fold); setMode('cp');
        $('#cp-info').textContent += ' · ' + info.textContent;
      } catch (e) { info.textContent = 'Raster: ' + e.message; }
      return;
    }
    if (!($('#gen-simple').checked && tree.template === 'vierbeiner')) {
      // Baum-Methode (M5b): jeder Baum, Ohren/Fühler als eigene Klappen
      try {
        const g = treeMakerCP(tree, { title: TEMPLATES[tree.template].name });
        const ck = checkFoldability(g.fold), L = g.layout;
        const stubs = L.W.nodes.filter(n => n.stub).length;
        info.textContent = `Baum-Methode · ${L.info.leaves.length - stubs} Klappen · Maßstab ${L.s.toFixed(3)}`
          + (stubs ? ` · ${stubs} Zusatzklappe${stubs > 1 ? 'n' : ''} (Papierrest, einfalten)` : '')
          + ` · ${ck.ok ? 'gültig ✓' : 'Fehler ✗'}`;
        treeGen = { g, sh: null, folds: new Set([g.fold]) };
        setPct(0); load(g.fold); setMode('cp');
        $('#cp-info').textContent += ' · ' + info.textContent;
        return;
      } catch (e) {
        if (tree.template !== 'vierbeiner') { info.textContent = 'Baum-Methode: ' + e.message; return; }
        note = ` · Baum-Methode ging nicht (${e.message}), einfaches Layout genommen`;
      }
    }
    try {
      const g = generateCP(tree, { square: $('#gen-square').checked });
      const p = g.packing, f = x => x.toFixed(2);
      const over = p.parts.filter(x => x.have - x.want > 0.01).map(x => `${{ hinterbeine: 'Hinterbeine', vorderbeine: 'Vorderbeine', schwanz: 'Schwanz', kopf: 'Kopf', koerper: 'Körper' }[x.name]} +${f(x.have - x.want)}`);
      info.textContent = `Papier 1 : ${f(p.height)} · Klappen ${f(p.flap)}, Körper ${f(p.body)} · ${g.check.ok ? 'gültig ✓' : 'Fehler ✗'}`
        + (over.length ? ` · Überschuss (einfalten): ${over.join(', ')}` : '') + note;
      setPct(0); load(g.fold); setMode('cp');
      $('#cp-info').textContent += ' · ' + info.textContent;
    } catch (e) { info.textContent = e.message; }
  },
  shape: () => { setPct(100); shapeStart(); },
  shapeNext: () => {
    const { k, t, sh } = shaping;
    if (t < 1) shapeSet(k, t, 'step');
    else if (k < sh.steps.length - 1) shapeSet(k + 1, 0, 'step');
  },
  shapePrev: () => {
    const { k, t } = shaping;
    if (t > 0) shapeSet(k, 0); else if (k > 0) shapeSet(k - 1, 0);
  },
  shapePlay: () => {
    const { k, t, sh, play } = shaping;
    if (play) return shapeSet(k, t);
    if (k === sh.steps.length - 1 && t >= 1) shapeSet(0, 0, 'all'); else shapeSet(k, t, 'all');
  },
  shapeOff: () => { load(fold); setPct(100); },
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

// ---------- Druck & Sammlung (M6) ----------
const printLayout = () => layoutPage(fold, { page: $('#pr-page').value, paperCm: +$('#pr-size').value || null, title: $('#pr-title').value });
function printPreview() {
  const lay = printLayout();
  $('#pr-prev').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toSVG(lay));
  $('#pr-info').textContent = `Papier ${(lay.paper[0] / 10).toFixed(1)} × ${(lay.paper[1] / 10).toFixed(1)} cm · Berg = Strich-Punkt, Tal = gestrichelt`;
}
['#pr-title', '#pr-page', '#pr-size'].forEach(s => $(s).addEventListener('input', printPreview));
function openSheet(s) { $(s).hidden = false; }
document.querySelectorAll('.sheet').forEach(sh => sh.addEventListener('click', e => {
  if (e.target === sh || e.target.hasAttribute('data-close')) sh.hidden = true;
}));

const coll = createCollection();
let currentId = null, currentName = '';
const svgURL = t => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t);
function collSave(id) {
  const name = $('#coll-name').value.trim() || fold.frame_title || 'Mein Modell';
  try {
    currentId = coll.save({ id, name, tree: JSON.parse(treeToJSON(tree, photo)), fold, thumb: thumbSVG(fold) });
    currentName = name;
    $('#coll-info').textContent = `„${name}“ gespeichert ✓`;
  } catch { $('#coll-info').textContent = 'Speicher voll – Modelle löschen oder Foto entfernen'; }
  renderColl();
}
function renderColl() {
  $('#coll-update').hidden = !currentId || !coll.get(currentId);
  const ul = $('#coll-list');
  ul.textContent = '';
  const items = coll.list();
  if (!items.length) { ul.append(Object.assign(document.createElement('li'), { textContent: 'Noch keine Modelle gespeichert.' })); return; }
  for (const e of items) {
    const li = document.createElement('li');
    li.classList.toggle('cur', e.id === currentId);
    const img = Object.assign(document.createElement('img'), { src: svgURL(e.thumb), alt: '' });
    const name = Object.assign(document.createElement('input'), { type: 'text', value: e.name });
    name.addEventListener('change', () => { coll.rename(e.id, name.value); if (e.id === currentId) currentName = name.value; });
    const date = Object.assign(document.createElement('small'), { textContent: new Date(e.updated).toLocaleDateString('de-DE') });
    const bt = (t, fn) => { const b = Object.assign(document.createElement('button'), { className: 'small', textContent: t }); b.addEventListener('click', fn); return b; };
    li.append(img, name, date,
      bt('Laden', () => collLoad(e.id)),
      bt('Datei', () => download(coll.exportText([e.id]), fileName(e.name) + '.faltsammlung')),
      bt('Löschen', () => { if (confirm(`„${e.name}“ löschen?`)) { coll.remove(e.id); if (e.id === currentId) currentId = null; renderColl(); } }));
    ul.append(li);
  }
}
function collLoad(id) {
  const m = coll.get(id);
  if (!m) return;
  try {
    const r = treeFromJSON(m.tree);
    loadTree(r.tree, r.photo);
    const f = parseFOLD(m.fold);
    f.frame_title = m.name;
    adoptTreeGen(f);
    setPct(0); load(f); setMode('cp');
    currentId = id; currentName = m.name;
    $('#coll-sheet').hidden = true;
  } catch (err) { alert('Modell konnte nicht geladen werden:\n' + err.message); }
}
$('#coll-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { $('#coll-info').textContent = `${coll.importText(await file.text())} Modell(e) importiert ✓`; }
  catch (err) { $('#coll-info').textContent = 'Import fehlgeschlagen: ' + err.message; }
  renderColl();
});

// Geladenes Muster aus dem aktuellen Körperbau neu erzeugen; passt es (Grundform oder ausgeformt),
// gibt es auch dafür „Ausformen“
const sameCP = (a, b) => a.vertices_coords.length === b.vertices_coords.length && a.edges_vertices.length === b.edges_vertices.length
  && a.vertices_coords.every(p => b.vertices_coords.some(q => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6));
function adoptTreeGen(f) {
  if (!tree || f.vertices_coords.length < 10) return;
  try {
    if (treeGen && [...treeGen.folds].some(x => sameCP(x, f))) { treeGen.folds.add(f); return; }
    const g = treeMakerCP(tree, { title: TEMPLATES[tree.template].name });
    const cand = { g, sh: null, folds: new Set([g.fold]) };
    if (sameCP(g.fold, f)) { treeGen = cand; treeGen.folds.add(f); return; }
    if (f.vertices_coords.length > g.fold.vertices_coords.length) {
      cand.sh = buildTreeShaping(g);
      if (sameCP(cand.sh.fold, f)) { treeGen = cand; treeGen.folds.add(cand.sh.fold); treeGen.folds.add(f); }
    }
  } catch { /* kein Baum-Methode-Muster */ }
}

let start;
try { const t = localStorage.getItem('falt.last'); if (t) start = parseFOLD(t); } catch { /* ignorieren */ }
load(start || emptySquare());
let startTree;
try { const t = localStorage.getItem('falt.tree'); if (t) startTree = treeFromJSON(t); } catch { /* ignorieren */ }
loadTree(startTree?.tree || buildTree('vierbeiner', {}), startTree?.photo || null);
requestAnimationFrame(frame);
setTimeout(() => { adoptTreeGen(fold); if (!shaping) $('#shape-btn').hidden = !(canTreeShape(fold) || quadrupedHeight(fold)); }, 50);
