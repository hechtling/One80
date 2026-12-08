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
    this.safety = opts.safety ?? 1;
    // Regler (A3): das Ziel wird mit höchstens `rate` je Lauf-Einheit angefahren (0 = sofort), ein Sprung des
    // Reglers wirkt also wie langsames Ziehen. `watch`: am Ziel in Ruhe die Dehnung prüfen und bei mehr als `tol`
    // flach mit langsamerem Ablauf neu falten (höchstens `retries` Mal, der beste Stand bleibt).
    this.rate = opts.rate ?? 1 / 600;
    this.watch = opts.watch ?? false;
    this.tol = opts.tol ?? 0.02;
    this.maxRetries = opts.retries ?? 3;
    this.restV = opts.restV ?? 1e-3;
    this.percent = 0; this.target = 0;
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
    this.pos0 = this.pos.slice();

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

    this.stiff = new Float64Array(n);
    this.updateSub();
    this.age = 0; this.saved = null;
    this.watchReset();
  }

  // Stabiler Zeitschritt: die steifste Stelle (kurze Kanten, spitze oder stark gestauchte Dreiecke) bestimmt
  // die Zahl der Teilschritte. Explizite Integration ist stabil für dt·ω < 2; hier mit Reserve dt·ω ≤ 1.
  updateSub() {
    const P = this.pos, B = this.beams, st = this.stiff;
    st.fill(0);
    for (let i = 0; i < B.length; i += 3) { const k = this.axialK / B[i + 2]; st[B[i]] += 2 * k; st[B[i + 1]] += 2 * k; }
    const h = (a, b, c) => { // Höhe von c über der Kante a-b (3D)
      const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2];
      const cx = P[c * 3] - P[a * 3], cy = P[c * 3 + 1] - P[a * 3 + 1], cz = P[c * 3 + 2] - P[a * 3 + 2];
      const L = Math.hypot(ex, ey, ez) || 1e-12;
      return Math.hypot(ey * cz - ez * cy, ez * cx - ex * cz, ex * cy - ey * cx) / L;
    };
    for (const cr of this.creases) {
      const g1 = 1 / Math.max(h(cr.a, cr.b, cr.c), 1e-9), g2 = 1 / Math.max(h(cr.a, cr.b, cr.d), 1e-9);
      const w = 2 * cr.k * (g1 + g2) ** 2;
      st[cr.a] += w; st[cr.b] += w; st[cr.c] += w; st[cr.d] += w;
    }
    let m = 1e-12; for (let i = 0; i < st.length; i++) if (st[i] > m) m = st[i];
    this.sub = Math.max(1, Math.min(64, Math.ceil(this.dt * Math.sqrt(m) / (this.safety ?? 1))));
  }

  setPercent(p) {
    const t = Math.max(0, Math.min(1, p));
    if (t !== this.target) { this.target = t; this.watchReset(); }
    if (!(this.rate > 0)) this.percent = t;
  }

  reset() {
    this.vel.fill(0);
  }

  // Wächter (A3) für ein neues Reglerziel zurücksetzen
  watchReset() {
    this.attempt = 0; this.calm = 0; this.judged = false; this.best = null;
    this.status = this.percent === this.target ? 'in Ruhe' : 'faltet';
  }

  // Flach neu anfangen (Wächter): Lage, Geschwindigkeit, Winkel, Zeitschritt zurück; ab dem 2. Versuch
  // kleine, feste Störung aus der Ebene, damit die Symmetrie anders gebrochen wird.
  restart() {
    this.pos.set(this.pos0); this.vel.fill(0);
    if (this.attempt >= 2) {
      let x = 977 * this.attempt;
      for (let i = 2; i < this.pos.length; i += 3) this.pos[i] = 1e-3 * (((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5);
    }
    for (const c of this.creases) c.theta = 0;
    this.percent = 0; this.saved = null; this.calm = 0;
    this.updateSub();
  }

  // Ein Lauf-Schritt des Wächters; v = aktuelle Höchstgeschwindigkeit
  watchTick(v) {
    if (this.percent !== this.target) { this.calm = 0; this.status = this.attempt ? `faltet neu (Versuch ${this.attempt + 1})` : 'faltet'; return; }
    if (this.judged) return;
    // Zwischenstufen nicht-starrer Muster sind von Natur aus gedehnt: geurteilt wird nur ganz gefaltet
    if (this.target < 1) { this.status = v < this.restV ? 'in Ruhe' : 'faltet'; return; }
    this.calm++;
    // Urteil: in Ruhe, oder nach 1500 Schritten schon klar gut (halbe Toleranz), spätestens nach 4000 Schritten
    let st;
    if (v >= this.restV && this.calm < 4000) {
      if (this.calm < 1500 || this.calm % 50) return;
      if ((st = this.strain()) > this.tol / 2) return;
    }
    st ??= this.strain();
    if (!this.best || st < this.best.strain) this.best = { strain: st, pos: this.pos.slice(), theta: this.creases.map(c => c.theta) };
    if (st > this.tol && this.attempt < this.maxRetries) {
      this.attempt++;
      this.restart();
      return;
    }
    if (this.best.strain < st) { // früherer Versuch war besser
      this.pos.set(this.best.pos); this.vel.fill(0);
      this.creases.forEach((c, i) => { c.theta = this.best.theta[i]; });
    }
    this.judged = true;
    const bs = this.best.strain;
    this.status = bs > this.tol ? `Dehnung ${(bs * 100).toFixed(1)} %` : 'in Ruhe';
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
    const dt = this.dt / this.sub, keep = Math.pow(0.999, 1 / this.sub); // Dämpfung je Zeiteinheit unabhängig von Teilschritten
    let mx = 0, my = 0, mz = 0;
    for (let i = 0; i < P.length; i += 3) {
      Vv[i] = (Vv[i] + F[i] * dt) * keep; Vv[i + 1] = (Vv[i + 1] + F[i + 1] * dt) * keep; Vv[i + 2] = (Vv[i + 2] + F[i + 2] * dt) * keep;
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
    for (let i = 0; i < n; i++) {
      if (this.percent !== this.target) {
        // Neuversuche des Wächters immer mit Rampe, jedes Mal halb so schnell
        const d = this.target - this.percent, r = this.attempt ? (this.rate || 1 / 600) / 2 ** this.attempt : this.rate > 0 ? this.rate : Infinity;
        this.percent = Math.abs(d) <= r ? this.target : this.percent + Math.sign(d) * r;
      }
      for (let k = 0; k < this.sub; k++) v = this.step();
      if (++this.age % 20 === 0) this.guard();
      if (this.watch) this.watchTick(v);
    }
    return v;
  }

  // Schutz gegen numerisches Aufschaukeln: springt die Dehnung plötzlich, zurück zum letzten guten Stand
  // und mit halbem Zeitschritt weiter (stark gestauchte Dreiecke machen das Modell örtlich steifer).
  guard() {
    const st = this.strain();
    if (this.saved && st > 0.3 && st > 3 * this.saved.strain + 0.1 && this.sub < 64) {
      this.pos.set(this.saved.pos); this.vel.set(this.saved.vel);
      this.creases.forEach((c, i) => { c.theta = this.saved.theta[i]; });
      this.sub = Math.min(64, this.sub * 2);
      this.retries = (this.retries || 0) + 1;
      return;
    }
    if (!this.saved) this.saved = { pos: new Float64Array(this.pos.length), vel: new Float64Array(this.vel.length), theta: new Float64Array(this.creases.length) };
    this.saved.pos.set(this.pos); this.saved.vel.set(this.vel);
    this.creases.forEach((c, i) => { this.saved.theta[i] = c.theta; });
    this.saved.strain = st;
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

// Triangulierung (auch konkaver) Flächen gegen den Uhrzeigersinn. Dynamische Programmierung über alle
// Triangulierungen: das schlechteste Dreieck (Fläche / längste Kante²) wird maximiert, damit gerade oder fast
// gerade Ecken keine Splitter-Dreiecke erzeugen (die würden die Simulation sprengen).
export function earClip(V, face) {
  const n = face.length;
  if (n <= 3) return n === 3 ? [face.slice()] : [];
  const P = face.map(k => V[k]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const quality = (i, k, j) => {
    const a = P[i], b = P[k], c = P[j], ar = cross(a, b, c);
    if (ar <= 0) return -1;
    return ar / Math.max((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, (b[0] - c[0]) ** 2 + (b[1] - c[1]) ** 2, (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2);
  };
  // Diagonale i-j liegt im Polygon: schneidet keine Kante echt und Mittelpunkt innen
  const diag = (i, j) => {
    if ((j - i + n) % n === 1 || (i - j + n) % n === 1) return true;
    const a = P[i], b = P[j];
    for (let e = 0; e < n; e++) {
      const f = (e + 1) % n;
      if (e === i || e === j || f === i || f === j) continue;
      const c = P[e], d = P[f];
      const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
      if (((d1 > 1e-15 && d2 < -1e-15) || (d1 < -1e-15 && d2 > 1e-15)) && ((d3 > 1e-15 && d4 < -1e-15) || (d3 < -1e-15 && d4 > 1e-15))) return false;
      if (Math.abs(d1) <= 1e-15 && Math.min(a[0], b[0]) - 1e-12 <= c[0] && c[0] <= Math.max(a[0], b[0]) + 1e-12 &&
          Math.min(a[1], b[1]) - 1e-12 <= c[1] && c[1] <= Math.max(a[1], b[1]) + 1e-12) return false; // Ecke auf der Diagonale
    }
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let inside = false;
    for (let e = 0, f = n - 1; e < n; f = e++) {
      const p = P[e], q = P[f];
      if ((p[1] > m[1]) !== (q[1] > m[1]) && m[0] < (q[0] - p[0]) * (m[1] - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside;
    }
    return inside;
  };
  const ok = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i < j && diag(i, j)));
  const best = Array.from({ length: n }, () => new Float64Array(n).fill(-Infinity)), cut = Array.from({ length: n }, () => new Int32Array(n));
  for (let i = 0; i + 1 < n; i++) best[i][i + 1] = Infinity;
  for (let len = 2; len < n; len++) {
    for (let i = 0; i + len < n; i++) {
      const j = i + len;
      if (!ok[i][j]) continue;
      for (let k = i + 1; k < j; k++) {
        if (!ok[i][k] || !ok[k][j]) continue;
        const v = Math.min(quality(i, k, j), best[i][k], best[k][j]);
        if (v > best[i][j]) { best[i][j] = v; cut[i][j] = k; }
      }
    }
  }
  if (!(best[0][n - 1] > 0)) { // Notfall: Fächer
    const out = [];
    for (let i = 1; i + 1 < n; i++) out.push([face[0], face[i], face[i + 1]]);
    return out;
  }
  const out = [];
  const rec = (i, j) => { if (j - i < 2) return; const k = cut[i][j]; out.push([face[i], face[k], face[j]]); rec(i, k); rec(k, j); };
  rec(0, n - 1);
  return out;
}

// Ganz falten: das Feder-Modell kann je nach Faltreihenfolge in einem falschen lokalen Minimum landen
// (nicht-starre Muster sind unterwegs stark gedehnt). Mehrere Abläufe probieren, den besten behalten.
export function foldFlat(fold, { protocols = [[20, 800], [10, 400], [1, 0], [40, 200]], relax = 3000, tol = 0.02, ...opts } = {}) {
  let best = null;
  for (const [steps, n] of protocols) {
    const s = new FoldSim(fold, opts);
    for (let k = 1; k <= steps; k++) { s.setPercent(k / steps); s.run(n); }
    s.run(relax);
    const st = s.strain();
    if (!best || st < best.strain()) best = s;
    if (st < tol) break;
  }
  return best;
}
