// M5 – Automatischer CP-Generator (erste, robuste Variante)
// Baum (Körperbau) → Klappenlängen → Packung/Maßstab → Box-Pleating-CP → (Prüfung M3, Simulation M2)
//
// Vierbeiner-Layout (Lang'sche Baummethode, aber mit fester Anordnung, alle Falten 45°/90°):
//   Hinterbeine = untere Ecken, Schwanz = Mitte unten, Vorderbeine = obere Ecken, Kopf = Mitte oben.
//   Jede Klappe hat die Länge L = ¼ der Papierbreite, der Körper (Hüfte–Schulter) die Länge H − 2L.
//   Zwei Rechteck-Moleküle (links/rechts der Mittellinie), Grate unter 45°, Scharniere waagrecht/senkrecht.
//   Quadratisches Papier ⇒ Körper = 2L; Rechteck-Papier ⇒ Körper frei einstellbar.
// Die Berg/Tal-Zuordnung wurde per Suche (Maekawa/Kawasaki/Groß-klein-groß + Simulation ohne
// Durchdringung) bestimmt und ist für alle Längen dieselbe (gleiche Winkel an jedem Knoten).

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';

const FLAP = 0.25; // Klappenlänge relativ zur Papierbreite

// Länge des Baumpfads zwischen zwei Knoten
function pathLength(tree, from, to) {
  const adj = tree.nodes.map(() => []);
  for (const e of tree.edges) { adj[e.a].push([e.b, e.length]); adj[e.b].push([e.a, e.length]); }
  const dist = new Map([[from, 0]]), stack = [from];
  while (stack.length) {
    const v = stack.pop();
    for (const [w, l] of adj[v]) if (!dist.has(w)) { dist.set(w, dist.get(v) + l); stack.push(w); }
  }
  return dist.get(to);
}

// Klappen aus dem Baum: je Spitze die Länge ab ihrer Verzweigung (Hüfte oder Schulter)
export function flapsFromTree(tree) {
  if (tree.template !== 'vierbeiner') throw new Error('Der Generator kann bisher nur Vierbeiner');
  const hip = 0, sh = tree.nodes.findIndex(n => n.name === 'Schulter');
  const leaf = re => tree.leaves.filter(i => re.test(tree.nodes[i].name));
  const len = (ids, hub) => Math.max(0, ...ids.map(i => pathLength(tree, hub, i)));
  const front = tree.leaves.filter(i => !/bein/.test(tree.nodes[i].name) && !/Schwanz/.test(tree.nodes[i].name));
  return {
    hinterbeine: len(leaf(/^Hinterbein/), hip),
    vorderbeine: len(leaf(/^Vorderbein/), sh),
    schwanz: len(leaf(/^Schwanz/), hip),
    kopf: len(front, sh), // Hals + Kopf bzw. Ohren (Ohren entstehen später aus der Kopfklappe)
    koerper: pathLength(tree, hip, sh),
  };
}

// Maßstab wählen (1D-Packung für das feste Layout): größtmöglicher Maßstab s, so dass alle
// Klappen in L passen und der Körper in die Papierhöhe. Liefert Papiermaße und Ausnutzung.
export function pack(flaps, { square = true } = {}) {
  const Lmax = Math.max(flaps.hinterbeine, flaps.vorderbeine, flaps.schwanz, flaps.kopf, 1e-6);
  let s = FLAP / Lmax, height;
  if (square) { s = Math.min(s, (1 - 2 * FLAP) / Math.max(flaps.koerper, 1e-6)); height = 1; }
  else height = 2 * FLAP + Math.max(flaps.koerper * s, 0.05);
  const want = k => flaps[k] * s;
  const parts = ['hinterbeine', 'vorderbeine', 'schwanz', 'kopf'].map(k => ({ name: k, want: want(k), have: FLAP }));
  parts.push({ name: 'koerper', want: want('koerper'), have: height - 2 * FLAP });
  return { scale: s, width: 1, height, flap: FLAP, body: height - 2 * FLAP, parts };
}

// Box-Pleating-CP für das Vierbeiner-Layout; Papier [-½,½] × [-h/2, h/2], Kopf oben
export function quadrupedCP(height = 1, title = 'Vierbeiner-Grundform') {
  const L = FLAP, y0 = -height / 2, y1 = height / 2, yA = y0 + L, yB = y1 - L;
  const segs = [];
  const add = (a, b, assignment) => segs.push({ a, b, assignment });
  const C = [[-0.5, y0], [0.5, y0], [0.5, y1], [-0.5, y1]];
  C.forEach((p, i) => add(p, C[(i + 1) % 4], 'B'));
  for (const xm of [-0.25, 0.25]) { // ein Molekül je Hälfte
    const xo = xm * 2, A = [xm, yA], B = [xm, yB]; // xo: Außenkante, 0: Mittellinie
    add([xo, y0], A, 'M'); add([0, y0], A, 'M'); // Grate zu Hinterbein und Schwanz
    add([xo, y1], B, 'M'); add([0, y1], B, 'M'); // Grate zu Vorderbein und Kopf
    add(A, B, 'V');                              // Grat entlang des Körpers
    add([xm, y0], A, 'V'); add([xm, y1], B, 'V'); // Scharniere zu den Ecken
  }
  add([-0.5, yA], [0.5, yA], 'V'); add([-0.5, yB], [0.5, yB], 'V'); // Hüfte / Schulter
  add([0, y0], [0, yA], 'V'); add([0, yA], [0, yB], 'M'); add([0, yB], [0, y1], 'V'); // Mittellinie
  return foldFromSegments(segs, { title });
}

// Gesamter Ablauf: Baum → Klappen → Packung → CP → Prüfung
export function generateCP(tree, opts = {}) {
  const flaps = flapsFromTree(tree);
  const packing = pack(flaps, opts);
  const fold = quadrupedCP(packing.height, 'Vierbeiner (generiert)');
  return { fold, flaps, packing, check: checkFoldability(fold) };
}
