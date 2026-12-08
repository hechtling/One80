// B1b2b1 – Rechteckplan → Box-Pleating-Muster (Baukasten)
//
// Ein Rechteckplan teilt das Papier (Breite W, Höhe H, ganzzahlig in Rasterfeldern) mit achsparallelen
// Achslinien (Höhe 0 der Grundform) in Rechtecke. Jedes Rechteck faltet als Rechteck-Molekül (wie B1a):
//   Rechteck a × b (a = kurze Seite): die beiden Ecken jeder kurzen Seite treffen sich im Mittelpunkt M bzw. M'
//   der Seite (Abstand a/2), M–M' hat die Länge b − a. Grate: 45° von jeder Ecke bis M/M' (Mitte im Abstand
//   a/2 von der kurzen Seite) und der Mittelgrat M–M'. Jeder Punkt einer Seite gehört zu genau einem Baumpunkt
//   (die Seite läuft isometrisch über den Baum: Ecke → M → M' → Ecke).
// Der Baum der ganzen Grundform entsteht durch Verkleben: Punkte gemeinsamer Seiten sind derselbe Baumpunkt
// („induzierter Baum“, `planTree`). Ungültig ist ein Plan, wenn das Verkleben einen Kreis ergibt oder ein
// Molekül in sich faltet (zwei seiner Baumpunkte fallen zusammen).
// Folgerung (geprüft): T-Stöße sind nie gültig – der Stoßpunkt ist Ecke (Spitze) der beiden kleinen Rechtecke,
// die Seite des großen Rechtecks müsste dort umkehren. Gültige Pläne sind daher Gitter: jede Achslinie läuft
// von Rand zu Rand (`gridPlan`), und jeder Gitterpunkt ist eine Spitze (innere Kreuzungen = Klappen im Inneren).
// In Stichproben (600 Zufallsgitter, gerade und ungerade Maße) war jedes Gitter gültig, und die gefalteten
// Klappenlängen stimmten auf 0,2 % mit dem induzierten Baum.
// Scharniere = Höhenlinien der Verzweigungsknoten: von jedem Seitenpunkt, der auf einen Knoten (Grad ≥ 3)
// fällt, senkrecht ins Rechteck bis zum Grat. Damit liegen alle Falten auf 0°/45°/90° und, bei ganzzahligen
// Rechtecken, alle Punkte auf dem halben Raster.
// Grenze: Das Molekül verlangt an beiden Enden jeder kurzen Seite gleich weit entfernte Verzweigungen. Klappen
// unterschiedlicher Länge direkt nebeneinander gehen daher nur mit Überschuss oder mit Box-Pleating-„Gadgets“
// (andere Moleküle), die hier nicht umgesetzt sind.

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';
import { assignMV } from './treemaker.js';

// Rechteck → Hilfsgrößen (alles in halben Rasterfeldern, damit a/2 ganzzahlig bleibt)
function rectInfo(r) {
  const x0 = 2 * r.x0, y0 = 2 * r.y0, x1 = 2 * r.x1, y1 = 2 * r.y1, w = x1 - x0, h = y1 - y0;
  if (!(w > 0 && h > 0)) throw new Error('Rechteckplan: leeres Rechteck');
  const a = Math.min(w, h), b = Math.max(w, h), horiz = w <= h; // horiz: kurze Seiten waagrecht (unten/oben)
  return { x0, y0, x1, y1, w, h, a, b, horiz };
}
// Ecken A (x0,y0), B (x1,y0), C (x1,y1), D (x0,y1). M1 verbindet A+B (horiz) bzw. A+D, M2 C+D bzw. B+C.
// Lokaler Baumpunkt: Eckast (c, j) mit 0 ≤ j < a/2 oder Mittelpfad (m, k) mit 0 ≤ k ≤ b − a (k = 0: M1)
function localKey(R, c, j) {
  const half = R.a / 2;
  if (j < half) return `c${c}:${j}`;
  const m1 = R.horiz ? c === 0 || c === 1 : c === 0 || c === 3;
  return `m:${m1 ? 0 : R.b - R.a}`;
}
// Punkt auf der Seite s (0 unten A→B, 1 rechts B→C, 2 oben D→C, 3 links A→D) im Abstand t vom Anfang
function sidePoint(R, s, t) {
  const L = s % 2 === 0 ? R.w : R.h, short = L === R.a && (s % 2 === 0) === R.horiz;
  const [c1, c2] = [[0, 1], [1, 2], [3, 2], [0, 3]][s];
  const half = R.a / 2;
  if (short || L === R.a) return t <= half ? localKey(R, c1, t) : localKey(R, c2, L - t);
  if (t <= half) return localKey(R, c1, t);
  if (t >= L - half) return localKey(R, c2, L - t);
  // lange Seite: Mittelpfad, gezählt ab M1 (M1 liegt bei Ecke c1, wenn c1 zu M1 gehört)
  const fromM1 = R.horiz ? c1 === 0 || c1 === 1 : c1 === 0 || c1 === 3;
  return `m:${fromM1 ? t - half : R.b - R.a - (t - half)}`;
}
function sideXY(R, s, t) {
  return [[R.x0 + t, R.y0], [R.x1, R.y0 + t], [R.x0 + t, R.y1], [R.x0, R.y0 + t]][s];
}
function localEdges(R) {
  const out = [], half = R.a / 2;
  for (let c = 0; c < 4; c++) for (let j = 0; j < half; j++) out.push([localKey(R, c, j), localKey(R, c, j + 1)]);
  for (let k = 0; k < R.b - R.a; k++) out.push([`m:${k}`, `m:${k + 1}`]);
  return out;
}

// Induzierter Baum des Plans. Liefert kompakten Baum (Knoten mit Grad ≠ 2) mit Längen in Rasterfeldern,
// Lage der Spitzen und je Rechteckseite die Baumknoten (für Scharniere).
export function planTree(plan) {
  const R = plan.rects.map(rectInfo);
  const parent = new Map();
  const find = k => { let r = k; while (parent.get(r) !== r) r = parent.get(r); let x = k; while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; } return r; };
  const id = (ri, k) => { const g = ri + '|' + k; if (!parent.has(g)) parent.set(g, g); return g; };
  const union = (p, q) => { const a = find(p), b = find(q); if (a !== b) parent.set(a, b); };
  const at = new Map(); // Papierpunkt → Baumpunkt (erster gesehener)
  R.forEach((r, ri) => {
    for (const e of localEdges(r)) { id(ri, e[0]); id(ri, e[1]); }
    for (let s = 0; s < 4; s++) {
      const L = s % 2 === 0 ? r.w : r.h;
      for (let t = 0; t <= L; t++) {
        const g = id(ri, sidePoint(r, s, t)), xy = sideXY(r, s, t).join(',');
        if (at.has(xy)) union(at.get(xy), g); else at.set(xy, g);
      }
    }
  });
  // Graph über die Klassen
  const adj = new Map(), seenE = new Set();
  R.forEach((r, ri) => {
    for (const [p, q] of localEdges(r)) {
      const a = find(ri + '|' + p), b = find(ri + '|' + q);
      if (a === b) throw new Error('Rechteckplan: Kante fällt auf einen Punkt');
      const k = a < b ? a + '~' + b : b + '~' + a;
      if (seenE.has(k)) continue;
      seenE.add(k);
      for (const [u, v] of [[a, b], [b, a]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push(v); }
    }
  });
  const V = [...adj.keys()];
  if (seenE.size !== V.length - 1) throw new Error(`Rechteckplan: Verkleben ergibt keinen Baum (${seenE.size} Kanten, ${V.length} Punkte)`);
  // Jedes Molekül muss als Teilbaum erhalten bleiben: fallen zwei seiner Baumpunkte zusammen, würde das
  // Rechteck in sich gefaltet (z. B. Ecke eines Nachbarn mitten auf dem Mittelgrat) – nicht flach faltbar
  R.forEach((r, ri) => {
    const keys = new Set(localEdges(r).flat());
    const cls = new Set([...keys].map(k => find(ri + '|' + k)));
    if (cls.size !== keys.size) throw new Error(`Rechteckplan: Rechteck ${ri} (${r.x0 / 2},${r.y0 / 2})–(${r.x1 / 2},${r.y1 / 2}) wird beim Verkleben gefaltet`);
  });
  // Lage je Klasse (für Spitzen und Scharniere)
  const where = new Map();
  for (const [xy, g] of at) { const c = find(g); if (!where.has(c)) where.set(c, []); where.get(c).push(xy.split(',').map(v => v / 2)); }
  // Kompakter Baum: Knoten = Grad ≠ 2; Kantenlänge in Rasterfeldern (halbe Felder / 2)
  const deg = c => adj.get(c).length;
  const keyNodes = V.filter(c => deg(c) !== 2), idx = new Map(keyNodes.map((c, i) => [c, i]));
  const nodes = keyNodes.map(c => ({ cls: c, deg: deg(c), at: where.get(c) || [] }));
  const edges = [], done = new Set();
  for (const c of keyNodes) for (const n0 of adj.get(c)) {
    let prev = c, cur = n0, len = 1;
    while (!idx.has(cur)) { const nx = adj.get(cur).find(v => v !== prev); prev = cur; cur = nx; len++; }
    const k = [c, n0].join('>');
    if (done.has(k)) continue;
    done.add(k); done.add([cur, prev].join('>'));
    edges.push({ a: idx.get(c), b: idx.get(cur), length: len / 2 });
  }
  return { R, nodes, edges, find, isNode: c => adj.has(c) && deg(c) >= 3, deg };
}

// Falten des Plans (Papierkoordinaten in Rasterfeldern)
export function planSegments(plan, T = planTree(plan)) {
  const segs = [], W = plan.W, H = plan.H;
  const add = (a, b, kind) => { if (a[0] !== b[0] || a[1] !== b[1]) segs.push({ a, b, assignment: kind === 'border' ? 'B' : 'U', kind }); };
  [[0, 0], [W, 0], [W, H], [0, H]].forEach((p, i, C) => add(p, C[(i + 1) % 4], 'border'));
  const onBorder = (p, q) => (p[0] === q[0] && (p[0] === 0 || p[0] === W)) || (p[1] === q[1] && (p[1] === 0 || p[1] === H));
  T.R.forEach((r, ri) => {
    const C = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(p => p.map(v => v / 2));
    C.forEach((p, i) => { const q = C[(i + 1) % 4]; if (!onBorder(p, q)) add(p, q, 'axis'); });
    // Grate
    const h2 = r.a / 4; // a/2 in Rasterfeldern
    let M1, M2;
    if (r.horiz) { M1 = [C[0][0] + h2, C[0][1] + h2]; M2 = [C[0][0] + h2, C[3][1] - h2]; add(C[0], M1, 'ridge'); add(C[1], M1, 'ridge'); add(C[3], M2, 'ridge'); add(C[2], M2, 'ridge'); }
    else { M1 = [C[0][0] + h2, C[0][1] + h2]; M2 = [C[1][0] - h2, C[0][1] + h2]; add(C[0], M1, 'ridge'); add(C[3], M1, 'ridge'); add(C[1], M2, 'ridge'); add(C[2], M2, 'ridge'); }
    add(M1, M2, 'ridge');
    // Scharniere: von Seitenpunkten auf Verzweigungsknoten senkrecht nach innen bis zum Grat
    for (let s = 0; s < 4; s++) {
      const L = s % 2 === 0 ? r.w : r.h, P = s % 2 === 0 ? r.h : r.w;
      for (let t = 1; t < L; t++) {
        if (!T.isNode(T.find(ri + '|' + sidePoint(r, s, t)))) continue;
        const depth = Math.min(t, L - t, P / 2), p = sideXY(r, s, t).map(v => v / 2);
        const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][s];
        add(p, [p[0] + n[0] * depth / 2, p[1] + n[1] * depth / 2], 'hinge');
      }
    }
  });
  return segs;
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

// Plan → CP (Koordinaten wie in der App: Papierbreite 1, Mitte im Ursprung) mit Berg/Tal und Prüfung
export function planCP(plan, opts = {}) {
  const T = planTree(plan), segs = planSegments(plan, T);
  const S = plan.W; // Papierbreite 1 wie gridCP (lange Blätter: Höhe H/W)
  const fold = foldFromSegments(segs.map(g => ({ ...g, a: g.a.map(v => v / S), b: g.b.map(v => v / S) })), { title: opts.title || 'Raster (Rechteckplan)' });
  const V = fold.vertices_coords;
  const kind = fold.edges_vertices.map(([a, b]) => {
    const m = [(V[a][0] + V[b][0]) / 2 * S, (V[a][1] + V[b][1]) / 2 * S];
    return (segs.find(g => segDist(m, g.a, g.b) < 1e-7) || {}).kind || 'border';
  });
  // Berg/Tal: einachsige Grundform – Grate Berg, Achsen/Scharniere bevorzugt Tal, Rest per Suche
  fold.kind = kind;
  fold.pref = kind.map(k => (k === 'ridge' ? 'M' : 'V'));
  assignMV(fold, { seed: opts.mvSeed || 0 });
  delete fold.kind; delete fold.pref;
  const snap = v => Math.round(v * 2 * S) / (2 * S);
  fold.vertices_coords = V.map(([x, y]) => [snap(x) - 0.5, snap(y) - plan.H / S / 2]);
  return { fold, tree: T, kind, check: checkFoldability(fold) };
}

// Gitterplan: Spaltengrenzen xs und Reihengrenzen ys (aufsteigend, ab 0), jede Zelle ein Rechteck
export function gridPlan(xs, ys) {
  const rects = [];
  for (let r = 0; r + 1 < ys.length; r++) for (let c = 0; c + 1 < xs.length; c++) rects.push({ x0: xs[c], y0: ys[r], x1: xs[c + 1], y1: ys[r + 1] });
  return { W: xs[xs.length - 1], H: ys[ys.length - 1], rects };
}
