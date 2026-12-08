// M7 – Ausformen: aus der Vierbeiner-Grundform (M5) ein Tier in 3D
//
// Weg: eigene Starrkörper-Faltung statt Feder-Simulation. Die Grundform faltet exakt flach;
// je Fläche ist ihre Lage eine Spiegelungs-Verkettung (Breitensuche über die Falten). Darauf
// werden die Standardschritte als Drehungen ganzer Flächengruppen um Geraden ausgeführt:
//   1. Klappen verdünnen      – Rücken samt Klappenwurzeln auf halbe Höhe einfalten (alle Lagen)
//   2. Kopf & Schwanz heraus  – Klappen um ihr Scharnier nach außen schwenken
//   3. Umstülpen              – Schwanz- und Kopfspitze nach oben umlegen
//   4. Beine nach unten       – Körperhälften öffnen, Beine um ihr Scharnier nach unten
//   5. Füße umstülpen         – Fußspitzen nach vorn
// Jede Drehachse geht durch alle Punkte, die die Gruppe mit dem Rest teilt ⇒ keine Dehnung.
// Wo eine Achse Flächen schneidet, wird ihr Urbild als neue Falzlinie in den CP eingetragen
// (Berg/Tal aus der Drehrichtung); der erweiterte CP wird mit check.js geprüft.
// Lokale Koordinaten der Grundform: s = Achse (Hüfte 0 … Schulter B), h = Höhe (Bauch 0 … Rücken L).
// 3D: x = s, z = h (oben), y = seitlich (+y = linke Papierhälfte).

import { quadrupedCP } from './generate.js';
import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';

const L = 0.25;
const DEG = Math.PI / 180;
export const SHAPE_STEPS = [
  { name: 'Klappen verdünnen', hint: 'Rücken und Klappenwurzeln auf halbe Höhe nach innen falten' },
  { name: 'Kopf & Schwanz herausklappen', hint: 'Klappen um ihr Scharnier nach außen schwenken' },
  { name: 'Umstülpen: Kopf & Schwanz', hint: 'Spitzen nach oben umlegen (Umstülpfalte)' },
  { name: 'Beine nach unten', hint: 'Körper öffnen, Beine nach unten ausklappen' },
  { name: 'Füße umstülpen', hint: 'Fußspitzen nach vorn knicken' },
];

// ---------- 2D-Affinabbildungen [a,b,c,d,e,f]: x' = a x + b y + e, y' = c x + d y + f ----------
export const ap = (m, [x, y]) => [m[0] * x + m[1] * y + m[4], m[2] * x + m[3] * y + m[5]];
export const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2],
  A[2] * B[1] + A[3] * B[3], A[0] * B[4] + A[1] * B[5] + A[4], A[2] * B[4] + A[3] * B[5] + A[5]];
export const det = m => m[0] * m[3] - m[1] * m[2];
export function reflect(P, D) { // Spiegelung an der Geraden durch P mit Richtung D (Einheitsvektor)
  const c = D[0] * D[0] - D[1] * D[1], s = 2 * D[0] * D[1];
  return [c, s, s, -c, P[0] - c * P[0] - s * P[1], P[1] - s * P[0] + c * P[1]];
}
export const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

// ---------- 3D-Drehung um eine Achse (Punkt P, Richtung D) ----------
export function rotate(p, P, D, a) {
  if (!a) return p;
  const v = [p[0] - P[0], p[1] - P[1], p[2] - P[2]], c = Math.cos(a), s = Math.sin(a);
  const k = D[0] * v[0] + D[1] * v[1] + D[2] * v[2];
  const x = [D[1] * v[2] - D[2] * v[1], D[2] * v[0] - D[0] * v[2], D[0] * v[1] - D[1] * v[0]];
  return [0, 1, 2].map(i => P[i] + v[i] * c + x[i] * s + D[i] * k * (1 - c));
}
export const to3 = ([s, h]) => [s, 0, h];

// Flache Lage der Grundform: je Fläche eine Isometrie CP → Ebene (Spiegelung an jeder M/V-Falte)
export function flatMaps(fold) {
  const F = fold.faces_vertices, V = fold.vertices_coords;
  const asg = new Map(), adj = new Map();
  const key = (a, b) => a < b ? `${a}_${b}` : `${b}_${a}`;
  fold.edges_vertices.forEach(([a, b], i) => asg.set(key(a, b), fold.edges_assignment[i]));
  F.forEach((fv, fi) => fv.forEach((a, k) => {
    const kk = key(a, fv[(k + 1) % fv.length]);
    if (!adj.has(kk)) adj.set(kk, []);
    adj.get(kk).push(fi);
  }));
  // Spannbaum über die jeweils längste Kante (kurze Kanten geben eine ungenaue Spiegelrichtung)
  const M = [];
  M[0] = [1, 0, 0, 1, 0, 0];
  const front = [];
  const open = fi => F[fi].forEach((a, k) => {
    const b = F[fi][(k + 1) % F[fi].length];
    front.push({ fi, a, b, len: Math.hypot(V[b][0] - V[a][0], V[b][1] - V[a][1]) });
  });
  open(0);
  while (front.length) {
    let bi = 0;
    for (let i = 1; i < front.length; i++) if (front[i].len > front[bi].len) bi = i;
    const { fi, a, b } = front[bi];
    front[bi] = front[front.length - 1]; front.pop();
    const kk = key(a, b);
    for (const g of adj.get(kk)) {
      if (M[g]) continue;
      const s = asg.get(kk);
      M[g] = s === 'M' || s === 'V' ? mul(M[fi], reflect(V[a], norm([V[b][0] - V[a][0], V[b][1] - V[a][1]]))) : M[fi];
      open(g);
    }
  }
  return M;
}

export const centroid = poly => poly.reduce((c, p) => [c[0] + p[0] / poly.length, c[1] + p[1] / poly.length], [0, 0]);

// Erkennt einen (ggf. schon erweiterten) Vierbeiner-CP aus generate.js; liefert die Papierhöhe
export function quadrupedHeight(fold) {
  const V = fold?.vertices_coords;
  if (!V?.length) return null;
  const xs = V.map(v => v[0]), ys = V.map(v => v[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  if (Math.abs(w - 1) > 1e-6 || Math.abs(Math.min(...xs) + 0.5) > 1e-6 || Math.abs(Math.min(...ys) + h / 2) > 1e-6) return null;
  const has = p => V.some(v => Math.abs(v[0] - p[0]) < 1e-6 && Math.abs(v[1] - p[1]) < 1e-6);
  return quadrupedCP(h).vertices_coords.every(has) ? h : null;
}

// Baut den erweiterten CP und die Bewegung. opts: Winkel in Grad
export function buildShaping(height = 1, opts = {}) {
  const o = { open: 65, tail: 80, head: 85, foot: 80, ...opts };
  const base = quadrupedCP(height);
  const B = height - 2 * L, y0 = -height / 2, yA = y0 + L, yB = -y0 - L, W = L / 2;
  const V0 = base.vertices_coords;
  const at = (x, y) => V0.findIndex(v => Math.abs(v[0] - x) < 1e-9 && Math.abs(v[1] - y) < 1e-9);

  // Grundform flach, dann in den lokalen Rahmen (s,h)
  const M = flatMaps(base);
  const img = i => { const f = base.faces_vertices.findIndex(fv => fv.includes(i)); return ap(M[f], V0[i]); };
  const hb = img(at(0, yA)), sb = img(at(0, yB)), ht = img(at(-L, yA));
  const es = norm([sb[0] - hb[0], sb[1] - hb[1]]);
  let eh = [-es[1], es[0]];
  if ((ht[0] - hb[0]) * eh[0] + (ht[1] - hb[1]) * eh[1] < 0) eh = [es[1], -es[0]];
  const frame = [es[0], es[1], eh[0], eh[1], -(es[0] * hb[0] + es[1] * hb[1]), -(eh[0] * hb[0] + eh[1] * hb[1])];

  const tagOf = ([x, y]) => {
    const part = y < yA ? 'H' : y > yB ? 'F' : 'body';
    if (part === 'body') return 'body';
    if (Math.abs(x) < L) return part === 'H' ? 'T' : 'K';
    return part + (x < 0 ? 'L' : 'R');
  };
  let pieces = base.faces_vertices.map((fv, fi) => {
    const poly = fv.map(v => V0[v]), c = centroid(poly);
    return { poly, A: mul(frame, M[fi]), tag: tagOf(c), side: c[0] < 0 ? 1 : -1, hist: [], member: {} };
  });

  // ---------- flache Schritte (Spiegelungen) ----------
  const newSegs = [];
  function flatOp(step, name, P, D, select, distalPt, alpha) {
    D = norm(D);
    const N = [-D[1], D[0]], sd = p => (p[0] - P[0]) * N[0] + (p[1] - P[1]) * N[1];
    const sgn = sd(distalPt) > 0 ? 1 : -1, eps = 1e-9;
    const alphaOf = pc => typeof alpha === 'function' ? alpha(pc) : alpha;
    const out = [];
    for (const pc of pieces) {
      if (!select(pc)) { out.push(pc); continue; }
      const d = pc.poly.map(p => sgn * sd(ap(pc.A, p)));
      if (d.some(x => x > eps) && d.some(x => x < -eps)) { // Fläche teilen
        const pos = [], neg = [], cut = [];
        pc.poly.forEach((p, i) => {
          const j = (i + 1) % pc.poly.length, q = pc.poly[j];
          if (d[i] >= -eps) pos.push(p);
          if (d[i] <= eps) neg.push(p);
          if (Math.abs(d[i]) <= eps) cut.push(p);
          if ((d[i] > eps && d[j] < -eps) || (d[i] < -eps && d[j] > eps)) {
            const t = d[i] / (d[i] - d[j]), x = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
            pos.push(x); neg.push(x); cut.push(x);
          }
        });
        // Berg/Tal: dreht die äußere Seite zur Vorderseite des Papiers hin ⇒ Tal
        const front = det(pc.A) > 0 ? -1 : 1;           // Vorderseiten-Normale = front · ŷ
        const D3 = to3(D), n3 = to3([sgn * N[0], sgn * N[1]]);
        const vy = D3[2] * n3[0] - D3[0] * n3[2];        // y-Anteil von D × n
        newSegs.push({ a: cut[0], b: cut[1], assignment: vy * front * alphaOf(pc) > 0 ? 'V' : 'M', foldAngle: 0, step });
        out.push({ ...pc, poly: pos, hist: [...pc.hist], member: { ...pc.member } }, { ...pc, poly: neg, hist: [...pc.hist], member: { ...pc.member } });
      } else out.push(pc);
    }
    pieces = out;
    for (const pc of pieces) {
      if (!select(pc)) continue;
      const c = ap(pc.A, centroid(pc.poly));
      if (sgn * sd(c) > eps) pc.member[step] = { name, P, D, alpha: alphaOf(pc) };
    }
  }
  const snapshot = k => pieces.forEach(pc => { pc.hist[k] = pc.A; });
  const applyFlat = k => pieces.forEach(pc => {
    const m = pc.member[k];
    if (m) pc.A = mul(reflect(m.P, m.D), pc.A);
  });

  // 1. Verdünnen: alle Lagen oberhalb h = L/2 nach unten (linke Hälfte nach +y, rechte nach −y)
  snapshot(0);
  flatOp(0, 'thin', [0, W], [1, 0], () => true, [0, L], pc => -180 * pc.side);
  applyFlat(0);
  // 2. Schwanz/Kopf um das Scharnier herausklappen
  snapshot(1);
  flatOp(1, 'tail', [0, 0], [0, 1], pc => pc.tag === 'T', [1, 0], 180);
  flatOp(1, 'head', [B, 0], [0, 1], pc => pc.tag === 'K', [B - 1, 0], -180);
  applyFlat(1);
  // 3. Umstülpen: Spitze an einer Geraden durch X so spiegeln, dass sie um θ nach oben zeigt
  snapshot(2);
  const tailX = [-0.07, 0], tailU = [-Math.cos(o.tail * DEG), Math.sin(o.tail * DEG)];
  const headX = [B + 0.07, 0], headU = [Math.cos(o.head * DEG), Math.sin(o.head * DEG)];
  const tailD = norm([tailU[0] - 1, tailU[1]]), headD = norm([headU[0] + 1, headU[1]]);
  flatOp(2, 'tailTip', tailX, tailD, pc => pc.tag === 'T', [-L, 0], 180);
  flatOp(2, 'headTip', headX, headD, pc => pc.tag === 'K', [B + L, 0], 180);
  applyFlat(2);
  snapshot(3);
  // 5. Füße (im CP als Falte, in 3D um o.foot Grad): senkrechte Gerade kurz vor der Beinspitze
  const F = 0.06;
  flatOp(4, 'foot', [L - F, 0], [0, 1], pc => pc.tag === 'HL' || pc.tag === 'HR', [L, 0], pc => -180 * pc.side);
  flatOp(4, 'foot', [B - L + F, 0], [0, 1], pc => pc.tag === 'FL' || pc.tag === 'FR', [B - L, 0], pc => -180 * pc.side);

  // ---------- erweiterter CP ----------
  const segs = [];
  base.edges_vertices.forEach(([a, b], i) => segs.push({ a: V0[a], b: V0[b], assignment: base.edges_assignment[i] }));
  segs.push(...newSegs);
  const fold = foldFromSegments(segs, { title: 'Vierbeiner (generiert, ausgeformt)' });
  // Neue Falten: Faltwinkel 0, damit die Feder-Simulation weiter nur die Grundform faltet
  fold.edges_foldAngle = fold.edges_vertices.map(([a, b], i) => {
    const asg = fold.edges_assignment[i];
    if (asg !== 'M' && asg !== 'V') return 0;
    const m = [(fold.vertices_coords[a][0] + fold.vertices_coords[b][0]) / 2, (fold.vertices_coords[a][1] + fold.vertices_coords[b][1]) / 2];
    const isNew = newSegs.some(s => onSeg(m, s.a, s.b));
    return isNew ? 0 : asg === 'M' ? -180 : 180;
  });

  // Fläche des neuen CP → Stück (über einen inneren Punkt)
  const V = fold.vertices_coords;
  const faceOf = fold.faces_vertices.map(fv => {
    const c = interiorPoint(fv.map(v => V[v]));
    const pc = pieces.find(p => inPoly(c, p.poly));
    if (!pc) throw new Error('Ausformen: Fläche ohne Zuordnung');
    return pc;
  });
  const vPiece = V.map(() => null);
  fold.faces_vertices.forEach((fv, fi) => fv.forEach(v => { vPiece[v] ??= faceOf[fi]; }));

  // ---------- 3D-Lage ----------
  // Schwanz-/Kopfspitze beim Öffnen: Drehwinkel φ um die Umstülp-Gerade, so dass die Mittellinie
  // der Spitze in der Symmetrieebene (y = 0) bleibt: a cos φ + b sin φ + c = 0
  function tipAngle(X, Dd, U, g) {
    const D = to3(Dd), m = to3(U), k = D[0] * m[0] + D[2] * m[2];
    const cy = D[2] * m[0] - D[0] * m[2];
    const a = (m[2] - D[2] * k) * Math.sin(g), b = cy * Math.cos(g), c = D[2] * k * Math.sin(g);
    const R = Math.hypot(a, b);
    if (R < 1e-12) return 0;
    const base = Math.atan2(b, a), d = Math.acos(Math.max(-1, Math.min(1, -c / R)));
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
    const r1 = wrap(base + d), r2 = wrap(base - d);
    return Math.abs(r1) < Math.abs(r2) ? r1 : r2;
  }
  const openAx = [1, 0, 0], up = [0, 0, 1];
  function placePiece(pc, p, k, t) {
    if (k < 3) {
      let q = to3(ap(pc.hist[k], p));
      const m = pc.member[k];
      if (m) q = rotate(q, to3(m.P), to3(m.D), m.alpha * t * DEG);
      return q;
    }
    const t3 = k === 3 ? t : 1, t4 = k === 4 ? t : 0;
    let q = to3(ap(pc.hist[3], p));
    const foot = pc.member[4];
    if (foot) q = rotate(q, to3(foot.P), up, -pc.side * o.foot * t4 * DEG);
    if (/^[HF][LR]$/.test(pc.tag)) {
      const hinge = pc.tag[0] === 'H' ? [0, 0, 0] : [B, 0, 0];
      q = rotate(q, hinge, up, (pc.tag[0] === 'H' ? 90 : -90) * pc.side * t3 * DEG);
    }
    const g = o.open * t3 * DEG;
    const tip = pc.member[2];
    if (tip) {
      const [X, Dd, U] = tip.name === 'tailTip' ? [tailX, tailD, tailU] : [headX, headD, headU];
      q = rotate(q, to3(X), to3(Dd), pc.side * tipAngle(X, Dd, U, g));
    }
    return rotate(q, [0, 0, 0], openAx, -pc.side * g);
  }

  // Lage aller Punkte für Schritt k (0…4) bei Fortschritt t (0…1); frühere Schritte fertig
  function pose(k, t) {
    const pos = new Float64Array(V.length * 3);
    V.forEach((p, i) => {
      const q = placePiece(vPiece[i], p, k, t);
      pos[3 * i] = q[0] - B / 2; pos[3 * i + 1] = q[1]; pos[3 * i + 2] = q[2];
    });
    return pos;
  }
  const region = V.map((_, i) => vPiece[i].tag);
  return { fold, check: checkFoldability(fold), steps: SHAPE_STEPS, pose, region, body: B };
}

export function onSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
  if (t < -1e-9 || t > 1 + 1e-9) return false;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) < 1e-7;
}
export function inPoly(p, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
// Punkt sicher im Inneren (auch bei nicht-konvexen Flächen): Mitte eines Ohr-Dreiecks
export function interiorPoint(poly) {
  const c = centroid(poly);
  if (inPoly(c, poly)) return c;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], d = poly[(i + 2) % poly.length];
    const m = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3];
    if (inPoly(m, poly)) return m;
  }
  return c;
}
