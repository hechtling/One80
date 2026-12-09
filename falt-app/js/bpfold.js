// B1b2a – Raster-Muster mit verschieden langen Klappen: Grundfalten + Plissee-Fortsetzung
//
// Eingabe: Baum mit ganzzahligen Kantenlängen (Rasterschritte), Spitzen auf Rasterpunkten eines W × H-Papiers.
// Bedingung für alle Spitzenpaare: max(|dx|, |dy|) ≥ Baumabstand (Quadrate statt Kreise, siehe B1b1).
//
// Warum nicht das Universal-Molekül? Mit Kreisen (euklidisch) entstehen schräge Gussets; Rechteck-Moleküle
// mit 45°-Graten verlangen gleich lange Klappen an allen vier Ecken (B1a). Hier stattdessen:
//   1. Höhe im Baum z(p) = max_i (Baumabstand(Wurzel, i) − d∞(p, Spitze i)) – „Pyramiden“ mit quadratischem
//      Grundriss. Ihre Knicke sind die Grate (45°) und die Trennlinien zwischen Klappen (waagrecht/senkrecht).
//   2. Höhenlinien (Scharniere): je Verzweigungsknoten v und Ast S der Rand der Vereinigung der Quadrate mit
//      Radius Baumabstand(v, i), i ∈ S – Quadrate um die Klappen, Flüsse als Streifen dazwischen.
//   3. Achsen: aktive, bündige Paare (gleiche x- oder y-Koordinate, Abstand = Baumabstand) im Inneren.
//   4. Plissee-Fortsetzung: Wo ein Knoten Kawasaki (abwechselnde Winkelsumme 0) verletzt, endet eine Falte
//      „offen“ – typisch, wo die Scharniere einer kurzen Klappe auf eine lange Klappe treffen. Dort wird ein
//      Strahl in einer der 8 Rasterrichtungen ergänzt (bevorzugt geradeaus), der bis zur nächsten Falte läuft;
//      das wiederholt sich, bis alle Knoten passen. Die Falte läuft dann als geschlossene Plissee-Schleife
//      durch die lange Klappe (an deren Graten gespiegelt) zurück zu einer anderen offenen Stelle.
//   5. Berg/Tal per Suche (`assignMV`), Prüfung mit `check.js`.
// Voraussetzung: das Papier ist straff, d. h. der Rand besteht lückenlos aus aktiven bündigen Paaren und
// innen hat kein Punkt Schlupf (`bpSlack`; sonst läuft die Fortsetzung aus dem Ruder). Lücken mit Zusatzklappen zu
// schließen ist der nächste Schritt (B1b2b).
// Alle Punkte liegen auf dem Raster mit halben Schritten (1/(2W) der Papierbreite) oder feiner, nur Falten
// unter 0°/45°/90°.

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';
import { treeInfo, assignMV } from './treemaker.js';

const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]; // 0°, 45°, … 315°
const K = 8; // interne Koordinaten ×8 (Raster 1/8 Schritt), alles ganzzahlig

const dInf = (p, q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]));
function firstStep(info, v, l) { let u = l; while (info.prev[v][u] !== v) u = info.prev[v][u]; return u; }

// Schlupf (lockeres Papier): Ein Punkt p ist straff, wenn er auf einem kürzesten Weg (L∞) zwischen zwei
// Spitzen liegt, deren Abstand genau ihr Baumabstand ist: min_{i<j} d∞(p,i) + d∞(p,j) − D(i,j) = 0. Sonst ist das
// Papier dort nicht festgelegt. Die Plissee-Fortsetzung füllt solche Stellen mit dichten Falten im 1/8-Raster
// oder endet gar nicht (Skorpion mit allen Spitzen am Rand: Schlupf 14 in der Mitte, 881 Strahlen, 2000 Kanten).
// Geprüft auf dem halben Raster. Liefert größten Schlupf, Stelle und Zahl der lockeren Punkte.
export function bpSlack(tree, tips, { W, H }) {
  const info = treeInfo(tree), L = [...tips.keys()], Q = L.map(l => tips.get(l)), n = L.length;
  const D = L.map(a => L.map(b => info.dist[a][b]));
  let max = 0, worst = null, loose = 0;
  for (let i2 = 0; i2 <= 2 * W; i2++) for (let j2 = 0; j2 <= 2 * H; j2++) {
    const p = [i2 / 2, j2 / 2], d = Q.map(q => dInf(p, q));
    let m = Infinity;
    for (let i = 0; i < n && m > 0; i++) for (let j = i + 1; j < n; j++) { const s = d[i] + d[j] - D[i][j]; if (s < m) { m = s; if (m <= 0) break; } }
    if (m > 0) { loose++; if (m > max) { max = m; worst = p; } }
  }
  return { max, worst, loose };
}

// Prüfung der Eingabe: Abstände und straffer Rand. Liefert Fehlertexte (leer = in Ordnung).
export function bpLayoutErrors(tree, tips, { W, H }) {
  const info = treeInfo(tree), L = [...tips.keys()], Q = L.map(l => tips.get(l)), err = [];
  const name = l => tree.nodes[l].name;
  for (const q of Q) if (!(q[0] >= 0 && q[0] <= W && q[1] >= 0 && q[1] <= H) || q.some(c => !Number.isInteger(c))) err.push(`Spitze ${q} nicht auf dem Raster`);
  for (const e of tree.edges) if (!Number.isInteger(e.length) || e.length < 0) err.push('Kantenlängen müssen ganze Rasterschritte sein');
  const active = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const d = dInf(Q[i], Q[j]), D = info.dist[L[i]][L[j]];
    if (d < D) err.push(`zu nah: ${name(L[i])} – ${name(L[j])} (${d} < ${D})`);
    if (d === D && (Q[i][0] === Q[j][0] || Q[i][1] === Q[j][1])) active.push([Q[i], Q[j]]);
  }
  // Rand: jede Einheitsstrecke liegt auf einem aktiven bündigen Paar
  const covered = (a, b) => active.some(([p, q]) => [a, b].every(r =>
    (p[0] === q[0] && r[0] === p[0] && r[1] >= Math.min(p[1], q[1]) && r[1] <= Math.max(p[1], q[1])) ||
    (p[1] === q[1] && r[1] === p[1] && r[0] >= Math.min(p[0], q[0]) && r[0] <= Math.max(p[0], q[0]))));
  const gaps = [];
  for (let x = 0; x < W; x++) for (const y of [0, H]) if (!covered([x, y], [x + 1, y])) gaps.push([x + 0.5, y]);
  for (let y = 0; y < H; y++) for (const x of [0, W]) if (!covered([x, y], [x, y + 1])) gaps.push([x, y + 0.5]);
  if (gaps.length) err.push(`Rand nicht straff (lockeres Papier) bei ${gaps.slice(0, 3).map(g => `(${g})`).join(', ')}${gaps.length > 3 ? ' …' : ''}`);
  // Inneres: kein Schlupf (nur prüfen, wenn sonst alles passt – kostet bei großem Raster etwas Zeit)
  if (!err.length) {
    const sl = bpSlack(tree, tips, { W, H });
    if (sl.max > 0) err.push(`Papier im Inneren locker bei (${sl.worst}) (Schlupf ${sl.max}, ${sl.loose} Punkte) – dort fehlen Klappen/Zusatzklappen`);
  }
  return err;
}

// Schritte 1–3: Grundfalten als Richtungsmasken je Gitterpunkt (×K)
function baseCreases(tree, tips, { W, H, root }) {
  const info = treeInfo(tree), L = [...tips.keys()], Q = L.map(l => tips.get(l)), n = L.length;
  if (root === undefined) root = L[0];
  const Dr = L.map(l => info.dist[root][l]);
  const dirs = new Map();
  const put = (x, y, d) => { const k = x + ',' + y; dirs.set(k, (dirs.get(k) || 0) | (1 << d)); };
  const line = (a, b) => { // Strecke in ×K-Koordinaten, Richtung aus DIRS
    const ax = Math.round(a[0] * K), ay = Math.round(a[1] * K), bx = Math.round(b[0] * K), by = Math.round(b[1] * K);
    const dx = Math.sign(bx - ax), dy = Math.sign(by - ay), d = DIRS.findIndex(v => v[0] === dx && v[1] === dy);
    for (let x = ax, y = ay; x !== bx || y !== by; x += dx, y += dy) { put(x, y, d); put(x + dx, y + dy, (d + 4) % 8); }
  };
  // 1) Knicke von z auf dem Halbgitter: je Quadrat 4 Dreiecke (unten, rechts, oben, links), z ist darin linear
  const z = (x, y) => { let m = -Infinity; for (let k = 0; k < n; k++) m = Math.max(m, Dr[k] - dInf([x, y], Q[k])); return m; };
  const h = 0.5, nx = W / h, ny = H / h;
  const tri = (i, j, t) => { const x0 = i * h, y0 = j * h, P = [[x0, y0], [x0 + h, y0], [x0 + h, y0 + h], [x0, y0 + h]];
    return [P[t], P[(t + 1) % 4], [x0 + h / 2, y0 + h / 2]]; };
  const grad = ([a, b, c]) => { const fa = z(...a), fb = z(...b), fc = z(...c), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    return [((fb - fa) * (c[1] - a[1]) - (fc - fa) * (b[1] - a[1])) / det, ((fc - fa) * (b[0] - a[0]) - (fb - fa) * (c[0] - a[0])) / det]; };
  const G = [];
  for (let i = 0; i < nx; i++) { G.push([]); for (let j = 0; j < ny; j++) G[i].push([0, 1, 2, 3].map(t => grad(tri(i, j, t)))); }
  const differ = (a, b) => Math.abs(a[0] - b[0]) > 1e-9 || Math.abs(a[1] - b[1]) > 1e-9;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    for (let t = 0; t < 4; t++) if (differ(G[i][j][t], G[i][j][(t + 1) % 4])) { const P = tri(i, j, t); line(P[1], P[2]); }
    if (i + 1 < nx && differ(G[i][j][1], G[i + 1][j][3])) line([(i + 1) * h, j * h], [(i + 1) * h, (j + 1) * h]);
    if (j + 1 < ny && differ(G[i][j][2], G[i][j + 1][0])) line([i * h, (j + 1) * h], [(i + 1) * h, (j + 1) * h]);
  }
  // 2) Höhenlinien je Verzweigungsknoten und Ast
  const idx = new Map(L.map((l, k) => [l, k]));
  for (let v = 0; v < info.n; v++) {
    if (info.adj[v].length < 3) continue;
    for (const [w] of info.adj[v]) {
      const S = L.filter(l => l !== v && firstStep(info, v, l) === w);
      if (!S.length) continue;
      const inside = (x, y) => S.some(l => dInf([x, y], Q[idx.get(l)]) < info.dist[v][l] - 1e-9);
      for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++)
        if (inside((i + 0.5) * h, (j - 0.5) * h) !== inside((i + 0.5) * h, (j + 0.5) * h)) line([i * h, j * h], [(i + 1) * h, j * h]);
      for (let i = 1; i < nx; i++) for (let j = 0; j < ny; j++)
        if (inside((i - 0.5) * h, (j + 0.5) * h) !== inside((i + 0.5) * h, (j + 0.5) * h)) line([i * h, j * h], [i * h, (j + 1) * h]);
    }
  }
  // 3) Achsen im Inneren
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const [p, q] = [Q[i], Q[j]], D = info.dist[L[i]][L[j]];
    if (dInf(p, q) !== D || (p[0] !== q[0] && p[1] !== q[1])) continue;
    const border = (p[0] === q[0] && (p[0] === 0 || p[0] === W)) || (p[1] === q[1] && (p[1] === 0 || p[1] === H));
    if (!border) line(p, q);
  }
  return dirs;
}

// Kawasaki auf der Richtungsmaske (8 Richtungen, Sektoren in 45°-Schritten)
function kawasaki(m) {
  const ds = []; for (let d = 0; d < 8; d++) if (m >> d & 1) ds.push(d);
  if (ds.length < 2 || ds.length % 2) return false;
  let s = 0; for (let i = 0; i < ds.length; i++) s += (i % 2 ? -1 : 1) * (((ds[(i + 1) % ds.length] - ds[i]) + 8) % 8 || 8);
  return s === 0;
}

// Schritt 4: offene Falten fortsetzen
function propagate(dirs, W, H, maxRays = 400) {
  const WK = W * K, HK = H * K, rays = [];
  const put = (x, y, d) => { const k = x + ',' + y; dirs.set(k, (dirs.get(k) || 0) | (1 << d)); };
  const onBorder = (x, y) => x === 0 || y === 0 || x === WK || y === HK;
  const inPaper = (x, y) => x >= 0 && y >= 0 && x <= WK && y <= HK;
  while (rays.length < maxRays) {
    let bad = null;
    for (const [k, m] of dirs) { const [x, y] = k.split(',').map(Number); if (!onBorder(x, y) && !kawasaki(m)) { bad = [x, y, m]; break; } }
    if (!bad) return { ok: true, rays };
    const [x, y, m] = bad;
    const straight = d => ((m >> ((d + 4) % 8)) & 1 ? 0 : 1); // gegenüber einer bestehenden Falte = geradeaus
    let pick = null;
    const one = []; for (let d = 0; d < 8; d++) if (!(m >> d & 1) && kawasaki(m | 1 << d)) one.push(d);
    if (one.length) pick = [one.sort((a, b) => straight(a) - straight(b))[0]];
    else {
      const two = [];
      for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if (!(m >> a & 1) && !(m >> b & 1) && kawasaki(m | 1 << a | 1 << b)) two.push([a, b]);
      if (!two.length) return { ok: false, rays, stuck: [x / K, y / K] };
      pick = two.sort((p, q) => straight(p[0]) + straight(p[1]) - straight(q[0]) - straight(q[1]))[0];
    }
    for (const d of pick) {
      let cx = x, cy = y;
      for (;;) {
        const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
        if (!inPaper(nx, ny)) break;
        put(cx, cy, d); put(nx, ny, (d + 4) % 8); cx = nx; cy = ny;
        if (onBorder(cx, cy) || (dirs.get(cx + ',' + cy) & ~(1 << ((d + 4) % 8)))) break;
      }
      rays.push([[x / K, y / K], [cx / K, cy / K]]);
    }
  }
  return { ok: false, rays };
}

// Masken → Strecken (gerade Läufe zusammengefasst)
function segments(dirs, W, H) {
  const segs = [[[0, 0], [W, 0]], [[W, 0], [W, H]], [[W, H], [0, H]], [[0, H], [0, 0]]].map(([a, b]) => ({ a, b, assignment: 'B' }));
  const WK = W * K, HK = H * K;
  for (const [k, m] of dirs) {
    const [x, y] = k.split(',').map(Number);
    for (let d = 0; d < 4; d++) {
      if (!(m >> d & 1) || (m >> (d + 4) & 1)) continue; // nur am Anfang eines geraden Laufs
      let x2 = x, y2 = y;
      while ((dirs.get(x2 + ',' + y2) >> d) & 1) { x2 += DIRS[d][0]; y2 += DIRS[d][1]; }
      const alongBorder = (x === 0 && x2 === 0) || (y === 0 && y2 === 0) || (x === WK && x2 === WK) || (y === HK && y2 === HK);
      if (!alongBorder) segs.push({ a: [x / K, y / K], b: [x2 / K, y2 / K], assignment: 'U' });
    }
  }
  return segs;
}

// Gesamt. Koordinaten im Ergebnis wie in der App: Papierbreite 1, Mitte im Ursprung.
export function bpPattern(tree, tips, { W, H, root, title = 'Raster (verschiedene Klappen)', maxRays } = {}) {
  const errors = bpLayoutErrors(tree, tips, { W, H });
  if (errors.length) return { ok: false, errors };
  const dirs = baseCreases(tree, tips, { W, H, root });
  const pr = propagate(dirs, W, H, maxRays);
  if (!pr.ok) return { ok: false, errors: [pr.stuck ? `Falte bei (${pr.stuck}) lässt sich nicht fortsetzen` : 'Plissee-Fortsetzung endet nicht'], rays: pr.rays };
  const fold = foldFromSegments(segments(dirs, W, H), { title });
  try { assignMV(fold); } catch (e) { return { ok: false, errors: [e.message], fold, rays: pr.rays }; }
  // Punkte exakt auf das Raster legen (Schnittpunkte haben sonst Rundungsfehler um 1e-10)
  fold.vertices_coords = fold.vertices_coords.map(([x, y]) => [Math.round(x * K) / K / W - 0.5, (Math.round(y * K) / K - H / 2) / W]);
  const check = checkFoldability(fold);
  return { ok: check.ok, errors: check.ok ? [] : ['Muster nicht flach faltbar'], fold, check, rays: pr.rays, W, H };
}
