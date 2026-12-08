// B1a – Raster-Generator (Box-Pleating), Reihen-Layout
// Alle Falten liegen auf 0°/45°/90°, alle Punkte auf einem Raster: von Hand genau vorfaltbar.
//
// Aufbau (Verallgemeinerung des festen Vierbeiner-Layouts aus M5 auf beliebig viele Reihen):
//   - Längsachse („Wirbelsäule“) des Baums liegt senkrecht in der Papiermitte (x = ½), Start (Schwanz,
//     Hinterleib) unten, Ende (Kopf, Schnabel) oben.
//   - Jedes Seitenast-Paar (Beine, Flügel, Scheren, Ohren …) bekommt eine Reihe r auf Höhe Y_r: die beiden
//     Klappen in den Seitenrand-Punkten (0, Y_r) und (1, Y_r), in der Mitte (½, Y_r) eine Mittelklappe
//     (unterste Reihe: Schwanz, oberste: Kopf, dazwischen Zusatzklappen).
//   - Zwischen zwei Reihen liegen je Hälfte ein Rechteck-Molekül (Breite ½, Höhe Δ_r). Alle Klappen haben
//     die Länge ¼ (Papierbreite 1); zu kurze Äste bekommen Überschuss (einfalten).
//   - Warum das stimmt: In einem Rechteck mit Blättern an den vier Ecken laufen die Grate unter 45° von den
//     Ecken zu zwei Spitzpunkten und dazwischen senkrecht (Universal-Molekül; Ecken-Winkel 90° ⇒ alle
//     Blätter schrumpfen gleich schnell). Beide Längsseiten müssen auf dem Mittelgrat auf denselben
//     Baumpunkt fallen ⇒ beide Blätter einer Reihe hängen im selben Achsenpunkt M_r im Abstand ¼, und
//     |M_r M_{r+1}| = Δ_r − ½. Die Diagonalen werden genau beim Zusammenfallen aktiv ⇒ keine schrägen
//     Gussets. Scharniere = Höhenlinien (Quadrate um jede Spitze) ⇒ waagrecht/senkrecht.
//   - Rasterung: Δ_r wird auf Vielfache von 1/N gerundet (Klappen ¼ und Spitzpunkte liegen für N = 4k
//     ohnehin auf dem Raster); die Körperabschnitte weichen dadurch um höchstens 1/(2N) ab.

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';
import { treeInfo, assignMV } from './treemaker.js';

const FLAP = 0.25; // Klappenlänge relativ zur Papierbreite

// Start und Ende der Längsachse: Schwanz/Hinterleib (sonst Wurzel) → Kopf/Schnabel
function spineEnds(tree, info) {
  const by = re => tree.nodes.findIndex(n => re.test(n.name));
  let start = by(/^(Schwanz|Hinterleib)$/);
  if (start < 0) start = 0;
  let end = by(/^(Kopf|Schnabel)$/);
  if (end < 0) { // weitester Knoten von der Wurzel
    end = 0; for (let v = 0; v < info.n; v++) if (info.dist[start][v] > info.dist[start][end]) end = v;
  }
  return { start, end };
}

// Längsachse und Reihen. Liefert Reihen mit σ = Abstand vom Start entlang der Achse (Baumlänge).
export function spineRows(tree) {
  const info = treeInfo(tree);
  const { start, end } = spineEnds(tree, info);
  const spine = [start];
  for (let v = start; v !== end;) { v = info.prev[end][v]; spine.push(v); }
  const onSpine = new Set(spine), sig = v => info.dist[start][v];
  // Seitenäste je Achsenknoten: Teilbaum (ohne Achse) mit Länge = weitestes Blatt
  const branches = [];
  for (const v of spine) {
    for (const [w] of info.adj[v]) {
      if (onSpine.has(w)) continue;
      const leaves = info.leaves.filter(l => pathFirst(info, v, l) === w);
      const len = Math.max(...leaves.map(l => info.dist[v][l]));
      const name = tree.nodes[leaves.length === 1 ? leaves[0] : w].name;
      branches.push({ at: v, sigma: sig(v), leaves, len, name });
    }
  }
  // Paare bilden: gleiche Namen bis auf links/rechts, übrige der Reihe nach je zwei
  const rows = [];
  const byNode = new Map();
  for (const b of branches) { if (!byNode.has(b.at)) byNode.set(b.at, []); byNode.get(b.at).push(b); }
  for (const v of spine) {
    const list = byNode.get(v) || [];
    const used = new Set();
    const base = b => b.name.replace(/ (links|rechts)$/, '');
    for (let i = 0; i < list.length; i++) {
      if (used.has(i)) continue;
      if (list[i].leaves.length > 1) { // Ast mit eigenem Paar (z. B. Bein-Ansatz abseits der Achse): eine Reihe
        used.add(i); rows.push({ sigma: sig(v), node: v, side: [list[i], list[i]], name: list[i].name }); continue;
      }
      let j = list.findIndex((b, k) => k > i && !used.has(k) && b.leaves.length === 1 && base(b) === base(list[i]) && /links|rechts/.test(b.name));
      if (j < 0) j = list.findIndex((b, k) => k > i && !used.has(k) && b.leaves.length === 1);
      used.add(i); if (j >= 0) used.add(j);
      const pair = j >= 0 ? [list[i], list[j]] : [list[i]];
      rows.push({ sigma: sig(v), node: v, side: pair, name: j >= 0 && base(list[j]) !== base(list[i]) ? base(list[i]).replace(/ \d+$/, '') : base(list[i]) });
    }
  }
  if (!rows.length) throw new Error('Raster: keine Seitenäste (Beine, Flügel …) an der Längsachse');
  const F = Math.max(...rows.flatMap(r => r.side.map(b => b.len)));
  // Ende/Start: Mittelklappe der äußersten Reihe; ist der Weg länger als F, eigene Reihe mit Zusatzklappen
  const total = sig(end), startLeaf = info.adj[start].length === 1, endLeaf = info.adj[end].length === 1;
  const first = rows[0], last = rows[rows.length - 1];
  if (startLeaf && first.sigma > F + 1e-9) rows.unshift({ sigma: F, node: null, side: [], name: 'Zusatz' });
  if (endLeaf && total - last.sigma > F + 1e-9) rows.push({ sigma: total - F, node: null, side: [], name: 'Zusatz' });
  rows.forEach(r => { r.center = null; });
  if (startLeaf) rows[0].center = { leaf: start, len: rows[0].sigma, name: tree.nodes[start].name };
  if (endLeaf) rows[rows.length - 1].center = { leaf: end, len: total - rows[rows.length - 1].sigma, name: tree.nodes[end].name };
  return { info, spine, start, end, rows, F, total };
}
function pathFirst(info, v, l) { // erster Schritt von v Richtung l
  let u = l; while (info.prev[v][u] !== v && info.prev[v][u] >= 0) u = info.prev[v][u];
  return u;
}

// Layout: Reihenhöhen auf dem Raster (Papierbreite 1, Höhe H)
// N = Rasterteilung der Papierbreite (Vielfaches von 4, damit Klappen ¼ auf dem Raster liegen). Ohne Angabe
// das gröbste Raster 8…32, bei dem kein Körperabschnitt mehr als 1/64 Papierbreite vom Baum abweicht.
export const MAX_ERR = 1 / 64;
export function gridLayout(tree, { N } = {}) {
  const S = spineRows(tree), s = FLAP / S.F;
  const make = N => {
    const g = 1 / N, Y = [0];
    for (let r = 0; r + 1 < S.rows.length; r++) {
      const want = 0.5 + s * (S.rows[r + 1].sigma - S.rows[r].sigma);
      Y.push(Y[r] + Math.max(0.5, Math.round(want / g) * g));
    }
    // Abweichung der Körperabschnitte durch das Raster (Papierbreiten)
    const segErr = S.rows.slice(1).map((r, k) => Y[k + 1] - Y[k] - 0.5 - s * (r.sigma - S.rows[k].sigma));
    return { ...S, s, N, g, Y, H: Y[Y.length - 1], segErr, maxErr: Math.max(0, ...segErr.map(Math.abs)) };
  };
  if (N) return make(N);
  let L;
  for (N = 8; N <= 32; N += 4) { L = make(N); if (L.maxErr <= MAX_ERR + 1e-12) break; }
  return L;
}

// Falten des Reihen-Layouts; Papier [0,1] × [0,H]
export function gridSegments(L) {
  const { Y, H } = L, segs = [];
  const add = (a, b, kind, extra = {}) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-12) segs.push({ a, b, assignment: kind === 'border' ? 'B' : 'U', kind, ...extra }); };
  const C = [[0, 0], [1, 0], [1, H], [0, H]];
  C.forEach((p, i) => add(p, C[(i + 1) % 4], 'border'));
  add([0.5, 0], [0.5, H], 'axis'); // Mittellinie (aktiver Pfad der Mittelklappen)
  for (let r = 1; r + 1 < Y.length; r++) add([0, Y[r]], [1, Y[r]], 'axis'); // Reihenlinien
  for (let r = 0; r + 1 < Y.length; r++) {
    const y0 = Y[r], y1 = Y[r + 1], a = y0 + 0.25, b = y1 - 0.25;
    for (const [x0, x1] of [[0, 0.5], [0.5, 1]]) {
      const xm = (x0 + x1) / 2;
      add([x0, y0], [xm, a], 'ridge'); add([x1, y0], [xm, a], 'ridge');
      add([x0, y1], [xm, b], 'ridge'); add([x1, y1], [xm, b], 'ridge');
      add([xm, a], [xm, b], 'ridge0'); // Mittelgrat (Rechteck zur Strecke geschrumpft)
      add([xm, y0], [xm, a], 'hinge'); add([xm, b], [xm, y1], 'hinge');
    }
    add([0, a], [1, a], 'hinge'); add([0, b], [1, b], 'hinge');
  }
  return segs;
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

// Gesamt: Baum → Reihen → Raster-CP → Berg/Tal → Prüfung. Koordinaten wie in der App: Mitte im Ursprung.
export function gridCP(tree, opts = {}) {
  const L = gridLayout(tree, opts);
  const segs = gridSegments(L);
  const fold = foldFromSegments(segs, { title: opts.title || 'Raster (Box-Pleating)' });
  const kind = fold.edges_vertices.map(([a, b]) => {
    const V = fold.vertices_coords, m = [(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2];
    return (segs.find(s => segDist(m, s.a, s.b) < 1e-9) || {}).kind || 'border';
  });
  // Berg/Tal: jedes Rechteck-Paar einer Reihe wie das feste Vierbeiner-Layout (M5), Reihenlinien per Suche
  // (lokal flach faltbar). opts.flip = 'alt' wendet jede zweite Reihe (Test; faltet beim Insekt nicht)
  const V = fold.vertices_coords, flipMode = opts.flip ?? 'same';
  fold.kind = kind;
  fold.fix = fold.edges_vertices.map(([a, b], e) => {
    const k = kind[e], m = [(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2];
    if (k === 'border' || (k === 'axis' && Math.abs(m[0] - 0.5) > 1e-9)) return undefined; // Reihenlinie
    const r = Math.max(0, L.Y.findIndex(y => y > m[1] + 1e-12) - 1), y0 = L.Y[r], y1 = L.Y[r + 1];
    // Reihe ohne Körperabschnitt (Δ = ½): beide Höhenlinien fallen zusammen, M5-Muster passt nicht ⇒ Suche
    if (y1 - y0 < 0.5 + 1e-9 && k !== 'ridge') return undefined;
    let mv;
    if (k === 'ridge') mv = 'M';
    else if (k === 'axis') mv = m[1] > y0 + 0.25 && m[1] < y1 - 0.25 ? 'M' : 'V';
    else mv = 'V'; // Mittelgrat, Scharniere
    const flip = flipMode === 'alt' ? r % 2 === 1 : false;
    return flip ? (mv === 'M' ? 'V' : 'M') : mv;
  });
  fold.pref = kind.map(() => 'V');
  assignMV(fold);
  delete fold.fix; delete fold.pref; delete fold.kind;
  // Punkte exakt auf das Raster legen (Schnittpunkte haben sonst Rundungsfehler um 1e-9)
  const snap = v => Math.round(v * L.N) / L.N;
  fold.vertices_coords = fold.vertices_coords.map(([x, y]) => [snap(x) - 0.5, snap(y) - L.H / 2]);
  const stubs = L.rows.reduce((n, r) => n + (r.center ? 0 : 1) + 2 - r.side.length, 0);
  return { fold, layout: L, kind, stubs, check: checkFoldability(fold) };
}

// ---------- B1b1 – Quadrat-Packing auf dem Raster (Grundlage für Raster-Muster auf quadratischem Papier) ----------
// Bei Falten unter 0°/45°/90° wird aus dem Kreis einer Klappe (Baum-Methode) ein Quadrat: Scharniere laufen
// waagrecht/senkrecht, also ist die Bedingung für zwei Spitzen i, j die Maximum-Norm (L∞):
//   max(|xi − xj|, |yi − yj|) ≥ s · Baumabstand(i, j)
// Jede Klappe behält ihre eigene Länge (kein Auslegen auf die längste Klappe wie im Reihen-Layout).
// Gesucht: Spitzen auf Rasterpunkten (k/N) des Einheitsquadrats mit größtem Maßstab s. Spiegelsymmetrisch zur
// senkrechten Mittellinie, wenn der Baum links/rechts-Paare hat (unpaarige Spitzen dann auf der Mittellinie).
// Suche: Zufallsstarts + lokale Verbesserung in ganzen Rasterschritten; Gleichstand wird über eine weiche
// Summe der knappen Paare aufgelöst (schiebt die Spitzen auseinander, bis der Engpass wandert).
// Messung (Dez. 2026, Standardvorlagen, N = 24): Skorpion 0,194 (Reihen-Layout auf dem Quadrat 0,109,
// Baum-Methode mit schrägen Falten 0,220); ohne Symmetrie und Raster höchstens ≈ 0,198.
function lcg(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function squarePack(tree, { N = 24, starts = 60, iters = 3000, seed = 7, symmetric = true } = {}) {
  if (N % 2) throw new Error('Quadrat-Packing: N muss gerade sein');
  const info = treeInfo(tree), L = info.leaves, n = L.length, names = L.map(l => tree.nodes[l].name);
  const D = L.map(a => L.map(b => info.dist[a][b]));
  const partner = nm => names.indexOf(nm.replace(/ links$/, ' rechts'));
  const mate = names.map(nm => (/ links$/.test(nm) ? partner(nm) : -1));
  const sym = symmetric && mate.some(m => m >= 0);
  const isRight = names.map((nm, i) => sym && mate.some(m => m === i));
  // freie Größen: je Paar die linke Spitze, je unpaarige (bei Symmetrie) nur y
  const free = []; for (let i = 0; i < n; i++) if (!isRight[i]) free.push({ i, axis: sym && mate[i] < 0 });
  const expand = v => {
    const q = new Array(n);
    free.forEach(({ i, axis }, k) => {
      q[i] = axis ? [N / 2, v[k][1]] : [v[k][0], v[k][1]];
      if (sym && mate[i] >= 0) q[mate[i]] = [N - v[k][0], v[k][1]];
    });
    return q;
  };
  const ratio = (q, i, j) => Math.max(Math.abs(q[i][0] - q[j][0]), Math.abs(q[i][1] - q[j][1])) / N / D[i][j];
  const score = q => {
    let s = Infinity, soft = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const r = ratio(q, i, j); if (r < s) s = r; soft += Math.exp(-40 * r); }
    return [s, -soft];
  };
  const better = (a, b) => a[0] > b[0] + 1e-12 || (a[0] > b[0] - 1e-12 && a[1] >= b[1]);
  const rand = lcg(seed), xMax = sym ? N / 2 : N, clamp = (v, hi) => Math.max(0, Math.min(hi, v));
  let best = null;
  for (let st = 0; st < starts; st++) {
    const v = free.map(({ axis }) => [axis ? N / 2 : Math.floor(rand() * (xMax + 1)), Math.floor(rand() * (N + 1))]);
    let sc = score(expand(v));
    for (let it = 0; it < iters; it++) {
      const k = Math.floor(rand() * free.length), old = v[k].slice(), r = 1 + Math.floor(rand() * 3);
      if (!free[k].axis) v[k][0] = clamp(v[k][0] + Math.round((rand() * 2 - 1) * r), xMax);
      v[k][1] = clamp(v[k][1] + Math.round((rand() * 2 - 1) * r), N);
      const sc2 = score(expand(v));
      if (better(sc2, sc)) sc = sc2; else v[k] = old;
    }
    if (!best || sc[0] > best.sc[0] + 1e-12) best = { sc, v: v.map(p => p.slice()) };
  }
  const grid = expand(best.v), s = best.sc[0];
  const active = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (ratio(grid, i, j) < s + 1e-12) active.push([L[i], L[j]]);
  return {
    N, s, symmetric: sym, leaves: L, names, grid,
    pos: new Map(L.map((l, k) => [l, [grid[k][0] / N, grid[k][1] / N]])),
    flaps: new Map(L.map(l => [l, flapLength(info, l)])), active,
  };
}
function flapLength(info, l) { // Blatt bis zum nächsten Verzweigungsknoten
  let v = l, from = -1, len = 0;
  for (;;) {
    const nx = info.adj[v].filter(([w]) => w !== from);
    if ((v !== l && info.adj[v].length !== 2) || !nx.length) return len;
    from = v; len += nx[0][1]; v = nx[0][0];
  }
}

// Gröbstes Raster (N = 8, 12 … 32), dessen Maßstab höchstens 3 % unter dem besten liegt: grobe Raster lassen
// sich von Hand leichter vorfalten.
export function squarePackAuto(tree, opts = {}) {
  const all = [];
  for (let N = 8; N <= 32; N += 4) all.push(squarePack(tree, { ...opts, N }));
  const top = Math.max(...all.map(p => p.s));
  return all.find(p => p.s >= 0.97 * top);
}
