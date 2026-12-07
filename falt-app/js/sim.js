// Faltsimulator: Feder-Modell nach Ghassaei et al. ("Origami Simulator", 2018)
//  - Axialfedern auf allen Kanten halten die Längen
//  - Falzfedern drehen je zwei Dreiecke auf den Ziel-Diederwinkel
//  - Facettenfedern (Hilfskanten der Triangulierung) halten Flächen eben
// Explizite Integration mit Dämpfung; Papiergröße ist auf 1 normiert.

import { defaultAngle } from './fold.js';

export class FoldSim {
  constructor(fold, opts = {}) {
    this.axialK = opts.axialK ?? 20;
    this.creaseK = opts.creaseK ?? 0.7;
    this.facetK = opts.facetK ?? 0.7;
    this.damping = opts.damping ?? 0.45;
    this.dt = opts.dt ?? 0.004;
    this.percent = 0;
    this.build(fold);
  }

  build(fold) {
    const V = fold.vertices_coords;
    const n = V.length;
    this.n = n;
    this.pos = new Float64Array(n * 3);
    this.vel = new Float64Array(n * 3);
    this.force = new Float64Array(n * 3);
    V.forEach(([x, y], i) => { this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; });

    // Kanten-Info aus dem Muster
    const edgeInfo = new Map();
    fold.edges_vertices.forEach(([a, b], i) => {
      const asg = fold.edges_assignment?.[i] || 'U';
      const ang = fold.edges_foldAngle?.[i] ?? defaultAngle(asg);
      edgeInfo.set(ek(a, b), { asg, target: ang * Math.PI / 180, facet: false });
    });

    // Flächen triangulieren
    const tris = [];
    for (const f of fold.faces_vertices) {
      for (const t of earClip(V, f)) {
        tris.push(t);
        for (let k = 0; k < 3; k++) {
          const a = t[k], b = t[(k + 1) % 3];
          if (!edgeInfo.has(ek(a, b))) edgeInfo.set(ek(a, b), { asg: 'F', target: 0, facet: true });
        }
      }
    }
    this.tris = Int32Array.from(tris.flat());

    // Axialfedern
    const beams = [];
    for (const k of edgeInfo.keys()) {
      const [a, b] = k.split('_').map(Number);
      const L = Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1]);
      beams.push(a, b, L);
    }
    this.beams = Float64Array.from(beams);

    // Falz-/Facettenfedern: Kante a-b mit Flügelpunkten c (Dreieck links) und d
    const half = new Map();
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      for (let k = 0; k < 3; k++) half.set(`${t[k]}_${t[(k + 1) % 3]}`, t[(k + 2) % 3]);
    }
    const creases = [];
    for (const [k, info] of edgeInfo) {
      const [a, b] = k.split('_').map(Number);
      const c = half.get(`${a}_${b}`), d = half.get(`${b}_${a}`);
      if (c === undefined || d === undefined) continue; // Randkante
      const L = Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1]);
      const kk = (info.facet ? this.facetK : info.asg === 'F' || info.asg === 'U' ? this.facetK : this.creaseK) * L;
      creases.push({ a, b, c, d, k: kk, target: info.facet ? 0 : info.target, asg: info.asg, facet: info.facet, theta: 0 });
    }
    this.creases = creases;
  }

  setPercent(p) { this.percent = Math.max(0, Math.min(1, p)); }

  reset() {
    this.vel.fill(0);
  }

  // Diederwinkel (Vorzeichen: Tal > 0, Papier-Oberseite +z) und Gradient
  static dihedral(P, a, b, c, d, grad) {
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ex = P[b * 3] - ax, ey = P[b * 3 + 1] - ay, ez = P[b * 3 + 2] - az;
    const cx = P[c * 3] - ax, cy = P[c * 3 + 1] - ay, cz = P[c * 3 + 2] - az;
    const dx = P[d * 3] - ax, dy = P[d * 3 + 1] - ay, dz = P[d * 3 + 2] - az;
    // n1 = e x c (Dreieck a,b,c gegen Uhrzeigersinn), n2 = d x e (Dreieck b,a,d)
    const n1x = ey * cz - ez * cy, n1y = ez * cx - ex * cz, n1z = ex * cy - ey * cx;
    const n2x = dy * ez - dz * ey, n2y = dz * ex - dx * ez, n2z = dx * ey - dy * ex;
    const L2 = ex * ex + ey * ey + ez * ez, L = Math.sqrt(L2);
    const m1 = n1x * n1x + n1y * n1y + n1z * n1z, m2 = n2x * n2x + n2y * n2y + n2z * n2z;
    if (m1 < 1e-20 || m2 < 1e-20 || L < 1e-12) return null;
    const cosT = (n1x * n2x + n1y * n2y + n1z * n2z) / Math.sqrt(m1 * m2);
    const sx = n1y * n2z - n1z * n2y, sy = n1z * n2x - n1x * n2z, sz = n1x * n2y - n1y * n2x;
    const sinT = (sx * ex + sy * ey + sz * ez) / (L * Math.sqrt(m1 * m2));
    const theta = -Math.atan2(sinT, cosT);
    if (grad) {
      // dθ/dc = L/|n1|² n1, dθ/dd = L/|n2|² n2 (per Test gegen finite Differenzen geprüft)
      const g1 = L / m1, g2 = L / m2;
      const t1 = (cx * ex + cy * ey + cz * ez) / L2, t2 = (dx * ex + dy * ey + dz * ez) / L2;
      grad[6] = g1 * n1x; grad[7] = g1 * n1y; grad[8] = g1 * n1z;
      grad[9] = g2 * n2x; grad[10] = g2 * n2y; grad[11] = g2 * n2z;
      for (let k = 0; k < 3; k++) {
        grad[k] = -(1 - t1) * grad[6 + k] - (1 - t2) * grad[9 + k];
        grad[3 + k] = -t1 * grad[6 + k] - t2 * grad[9 + k];
      }
    }
    return theta;
  }

  step() {
    const P = this.pos, Vv = this.vel, F = this.force, B = this.beams;
    F.fill(0);
    // Axialfedern mit Dämpfung entlang der Feder
    for (let i = 0; i < B.length; i += 3) {
      const a = B[i] * 3, b = B[i + 1] * 3, L0 = B[i + 2];
      const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-12;
      const ux = dx / L, uy = dy / L, uz = dz / L;
      const k = this.axialK / L0;
      const rv = (Vv[b] - Vv[a]) * ux + (Vv[b + 1] - Vv[a + 1]) * uy + (Vv[b + 2] - Vv[a + 2]) * uz;
      const f = k * (L - L0) + this.damping * 2 * Math.sqrt(k) * rv;
      F[a] += f * ux; F[a + 1] += f * uy; F[a + 2] += f * uz;
      F[b] -= f * ux; F[b + 1] -= f * uy; F[b + 2] -= f * uz;
    }
    // Falz- und Facettenfedern
    const g = this._g || (this._g = new Float64Array(12));
    for (const cr of this.creases) {
      let th = FoldSim.dihedral(P, cr.a, cr.b, cr.c, cr.d, g);
      if (th === null) continue;
      // Winkel stetig halten (über ±180° hinaus)
      const diff = th - cr.theta;
      if (diff > Math.PI) th -= 2 * Math.PI; else if (diff < -Math.PI) th += 2 * Math.PI;
      cr.theta = th;
      const target = cr.facet ? 0 : cr.target * this.percent;
      const m = -cr.k * (th - target);
      const ids = [cr.a, cr.b, cr.c, cr.d];
      for (let j = 0; j < 4; j++) {
        const o = ids[j] * 3;
        F[o] += m * g[j * 3]; F[o + 1] += m * g[j * 3 + 1]; F[o + 2] += m * g[j * 3 + 2];
      }
    }
    // Integration (semi-implizit) + leichte globale Dämpfung
    const dt = this.dt;
    let mx = 0, my = 0, mz = 0;
    for (let i = 0; i < P.length; i += 3) {
      Vv[i] = (Vv[i] + F[i] * dt) * 0.999; Vv[i + 1] = (Vv[i + 1] + F[i + 1] * dt) * 0.999; Vv[i + 2] = (Vv[i + 2] + F[i + 2] * dt) * 0.999;
      mx += Vv[i]; my += Vv[i + 1]; mz += Vv[i + 2];
    }
    mx /= this.n; my /= this.n; mz /= this.n; // kein Wegdriften
    let maxV = 0;
    for (let i = 0; i < P.length; i += 3) {
      Vv[i] -= mx; Vv[i + 1] -= my; Vv[i + 2] -= mz;
      P[i] += Vv[i] * dt; P[i + 1] += Vv[i + 1] * dt; P[i + 2] += Vv[i + 2] * dt;
      maxV = Math.max(maxV, Math.abs(Vv[i]) + Math.abs(Vv[i + 1]) + Math.abs(Vv[i + 2]));
    }
    return maxV;
  }

  // n Schritte; liefert maximale Geschwindigkeit (für "in Ruhe"-Erkennung)
  run(n) {
    let v = 0;
    for (let i = 0; i < n; i++) v = this.step();
    return v;
  }

  // größte relative Längenabweichung (Qualitätsmaß)
  strain() {
    const P = this.pos, B = this.beams;
    let worst = 0;
    for (let i = 0; i < B.length; i += 3) {
      const a = B[i] * 3, b = B[i + 1] * 3;
      const L = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
      worst = Math.max(worst, Math.abs(L - B[i + 2]) / B[i + 2]);
    }
    return worst;
  }
}

function ek(a, b) { return a < b ? `${a}_${b}` : `${b}_${a}`; }

// Ohrenschneiden für (auch konkave) Flächen gegen den Uhrzeigersinn
export function earClip(V, face) {
  const idx = face.slice();
  const out = [];
  const cross = (o, a, b) => (V[a][0] - V[o][0]) * (V[b][1] - V[o][1]) - (V[a][1] - V[o][1]) * (V[b][0] - V[o][0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i - 1 + idx.length) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 1e-14) continue;
      if (idx.some(p => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) { // Notfall: Fächer
      for (let i = 1; i + 1 < idx.length; i++) out.push([idx[0], idx[i], idx[i + 1]]);
      return out;
    }
  }
  if (idx.length === 3) out.push(idx);
  return out;
}
