// M5 – Allgemeiner CP-Generator nach der Baum-Methode (Lang/TreeMaker)
//  1. Baum → Klappen und Baumpfade zwischen den Blättern
//  2. Kreis-/Flusspacking: Blattpunkte im Einheitsquadrat, Maßstab s maximal, |qi−qj| ≥ s·dij
//  3. Aktive Pfade (Gleichheit) → Polygone; Ecken/Rand/Polygone mit Stubs (kurze Zusatzklappen)
//     so lange zerlegen, bis alles aktive Dreiecke sind
//  4. Je Dreieck ein Hasenohr-Molekül (Grate zum Inkreismittelpunkt, Scharniere senkrecht zu den
//     Seiten an jedem Verzweigungsknoten des Baums), danach Berg/Tal per Suche (lokal flach faltbar)
// Ergebnis: einachsige Grundform, in der jede Klappe genau ihre Baumlänge hat.

import { foldFromSegments } from './fold.js';

const EPS = 1e-9, SNAP = 2e-5; // SNAP: kleinster Abstand neuer Baumknoten zu bestehenden

// ---------- 1. Baum ----------
export function treeInfo(tree) {
  const n = tree.nodes.length, adj = tree.nodes.map(() => []);
  tree.edges.forEach((e, k) => { adj[e.a].push([e.b, e.length, k]); adj[e.b].push([e.a, e.length, k]); });
  const dist = [], prev = [];
  for (let s = 0; s < n; s++) {
    const d = new Array(n).fill(Infinity), p = new Array(n).fill(-1), st = [s];
    d[s] = 0;
    while (st.length) { const v = st.pop(); for (const [w, l] of adj[v]) if (d[w] === Infinity) { d[w] = d[v] + l; p[w] = v; st.push(w); } }
    dist.push(d); prev.push(p);
  }
  const leaves = adj.map((a, i) => a.length === 1 ? i : -1).filter(i => i >= 0);
  return { n, adj, dist, prev, leaves };
}

// Knoten auf dem Pfad a→b (ohne a, b) mit Abstand von a
export function pathNodes(info, a, b) {
  const out = [];
  for (let v = info.prev[a][b]; v !== a && v >= 0; v = info.prev[a][v]) out.push([v, info.dist[a][v]]);
  return out.reverse();
}

// Klappen: Blatt bis zum nächsten Verzweigungsknoten (Grad ≥ 3)
export function flapsOf(tree, info = treeInfo(tree)) {
  return info.leaves.map(i => {
    let v = i, from = -1, len = 0;
    for (;;) {
      const nx = info.adj[v].filter(([w]) => w !== from);
      if (v !== i && info.adj[v].length !== 2) break;
      if (!nx.length) break;
      from = v; len += nx[0][1]; v = nx[0][0];
    }
    return { leaf: i, name: tree.nodes[i].name, hub: v, length: len };
  });
}

// ---------- 2. Packing ----------
function rng(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Bedingungen: |qi − R(qj)| ≥ s·dij, R = keine Spiegelung (e = −1) oder Spiegelung an einer
// Papierkante (e = 0..3: x=0, x=1, y=0, y=1). Die Spiegelbedingung verhindert, dass Papier am Rand
// „abgeschnitten“ wird (dort wäre sonst keine Stub-Klappe mit Länge ≥ 0 möglich).
const REFL = [q => [-q[0], q[1]], q => [2 - q[0], q[1]], q => [q[0], -q[1]], q => [q[0], 2 - q[1]]];
const FLIP = [0, 0, 1, 1];
function consOf(n) { const c = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let e = -1; e < 4; e++) c.push([i, j, e]); return c; }
function cVal(q, D, [i, j, e]) { const b = e < 0 ? q[j] : REFL[e](q[j]); return Math.hypot(q[i][0] - b[0], q[i][1] - b[1]) / D[i][j]; }
function cGrad(q, D, [i, j, e]) { // Gradient nach qi und qj
  const b = e < 0 ? q[j] : REFL[e](q[j]), dx = q[i][0] - b[0], dy = q[i][1] - b[1], d = Math.hypot(dx, dy) || 1e-12;
  const gi = [dx / d / D[i][j], dy / d / D[i][j]], gj = [-gi[0], -gi[1]];
  if (e >= 0) gj[FLIP[e]] *= -1;
  return [gi, gj];
}
const minRatio = (q, D, C) => Math.min(...C.map(c => cVal(q, D, c)));

export function packLeaves(D, { starts = 24, iters = 600, seed = 7, snapLoss = 0.06 } = {}) {
  const n = D.length, rand = rng(seed), clamp = v => Math.min(1, Math.max(0, v)), C = consOf(n);
  let best = null;
  for (let st = 0; st < starts; st++) {
    let q = D.map(() => { const t = rand() * 4, k = Math.floor(t), f = t - k; return [[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k]; });
    if (st % 3 === 2) q = q.map(() => [rand(), rand()]);
    let step = 0.05;
    for (let it = 0; it < iters; it++) {
      const beta = 20 + it * 0.5, g = q.map(() => [0, 0]), v = C.map(c => cVal(q, D, c)), m = Math.min(...v);
      let Z = 0; const w = v.map(x => { const y = Math.exp(-beta * (x - m) / m); Z += y; return y; });
      C.forEach((c, k) => { if (w[k] / Z < 1e-6) return; const [gi, gj] = cGrad(q, D, c); g[c[0]][0] += w[k] / Z * gi[0]; g[c[0]][1] += w[k] / Z * gi[1]; g[c[1]][0] += w[k] / Z * gj[0]; g[c[1]][1] += w[k] / Z * gj[1]; });
      for (let i = 0; i < n; i++) { // leichte Vorliebe für den Rand
        const [x, y] = q[i], b = [x, 1 - x, y, 1 - y], k = b.indexOf(Math.min(...b));
        g[i][k < 2 ? 0 : 1] += (k % 2 ? 1 : -1) * 0.02;
      }
      const gn = Math.max(1e-12, ...g.map(u => Math.hypot(u[0], u[1])));
      q = q.map((p, i) => [clamp(p[0] + step * g[i][0] / gn), clamp(p[1] + step * g[i][1] / gn)]);
      step *= 0.993;
    }
    const s = minRatio(q, D, C);
    if (!best || s > best.scale) best = { pos: q, scale: s };
  }
  let res = polish(D, best.pos, C);
  // Ecken bevorzugt besetzen: nahes Blatt in die Ecke schieben, wenn der Maßstab kaum leidet
  for (const c of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    if (res.pos.some(p => p[0] === c[0] && p[1] === c[1])) continue;
    const k = res.pos.map((p, i) => [Math.hypot(p[0] - c[0], p[1] - c[1]), i]).sort((a, b) => a[0] - b[0])[0][1];
    const q = res.pos.map(p => p.slice()); q[k] = c.slice();
    const r2 = polish(D, q, C);
    if (r2.scale >= res.scale * (1 - snapLoss)) res = r2;
  }
  return res;
}

// Aktive Bedingungen exakt machen: Gauß-Newton (Randkoordinaten fest)
function polish(D, q0, C) {
  const q = q0.map(p => p.map(v => (v < 2e-3 ? 0 : v > 1 - 2e-3 ? 1 : v)));
  for (let round = 0; round < 4; round++) {
    let s = minRatio(q, D, C);
    const act = C.filter(c => cVal(q, D, c) < s * (1 + 2e-3));
    const fixed = q.map(p => p.map(v => v === 0 || v === 1));
    const vars = []; q.forEach((p, i) => p.forEach((v, k) => { if (!fixed[i][k]) vars.push([i, k]); }));
    const col = new Map(vars.map(([i, k], c) => [i * 2 + k, c])), nv = vars.length + 1;
    for (let it = 0; it < 30; it++) {
      const J = [], R = [];
      for (const c of act) {
        const row = new Array(nv).fill(0), [gi, gj] = cGrad(q, D, c), Dij = D[c[0]][c[1]];
        [[c[0], gi], [c[1], gj]].forEach(([a, g]) => g.forEach((v, k) => { const cc = col.get(a * 2 + k); if (cc !== undefined) row[cc] += v * Dij; }));
        row[nv - 1] = -Dij; J.push(row); R.push((cVal(q, D, c) - s) * Dij);
      }
      const dx = minNorm(J, R);
      if (!dx) break;
      vars.forEach(([a, k], c) => { q[a][k] = Math.min(1, Math.max(0, q[a][k] - dx[c])); });
      s -= dx[nv - 1];
      if (Math.max(...R.map(Math.abs)) < 1e-14) break;
    }
  }
  return { pos: q, scale: minRatio(q, D, C) };
}

// kleinste Lösung von J·x = R (über J·Jᵀ)
function minNorm(J, R) {
  const m = J.length; if (!m) return null;
  const A = J.map(a => J.map(b => a.reduce((s, v, k) => s + v * b[k], 0)));
  for (let i = 0; i < m; i++) A[i][i] += 1e-13;
  const y = solve(A, R.slice()); if (!y) return null;
  return J[0].map((_, k) => J.reduce((s, row, i) => s + row[k] * y[i], 0));
}
function solve(A, b) {
  const n = b.length; A = A.map(r => r.slice());
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-18) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]);
}

// ---------- 3. Aktive Pfade, Polygone, Stubs ----------
function workTree(tree) {
  return { nodes: tree.nodes.map(n => ({ name: n.name })), edges: tree.edges.map(e => ({ a: e.a, b: e.b, length: e.length })) };
}

// Baumabstand von einem Punkt t = (Kante k, Anteil lam) zum Knoten v
const dT = (info, W, k, lam, v) => { const e = W.edges[k]; return Math.min(info.dist[e.a][v] + lam * e.length, info.dist[e.b][v] + (1 - lam) * e.length); };

// Bester Stub: maximiere ℓ = min_k (|p − qk|/s − dT(t, k)) über Parameter x (p = pos(x), t auf Kante k)
// Mustersuche je Baumkante, danach exakt per Newton auf den aktiven Bedingungen.
function bestStub(pos, nx, inside, P, info, W, s, starts = [Array(nx).fill(0.5)], corners = null) {
  const pts = corners ? corners.map(k => [k, P.get(k)]) : [...P.entries()];
  // Kandidaten-Kanten: bei Polygonen nur der Teilbaum, den die Ecken aufspannen
  const onSub = corners && new Set(corners.flatMap(a => corners.flatMap(b => [a, ...pathNodes(info, a, b).map(v => v[0]), b])));
  const edgeOk = k => !onSub || (onSub.has(W.edges[k].a) && onSub.has(W.edges[k].b));
  const terms = (x, k) => { const p = pos(x), lam = x[nx]; return pts.map(([v, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) / s - dT(info, W, k, lam, v)); };
  const val = (x, k) => Math.min(...terms(x, k));
  const ok = x => x[nx] >= 0 && x[nx] <= 1 && inside(x);
  const dirs = [];
  for (let m = 0; m < 3 ** (nx + 1); m++) { const d = []; let r = m; for (let i = 0; i <= nx; i++) { d.push((r % 3) - 1); r = Math.floor(r / 3); } if (d.some(Boolean)) dirs.push(d); }
  let best = null;
  for (let k = 0; k < W.edges.length; k++) for (const lam0 of [0.05, 0.5, 0.95]) for (const x0 of starts) {
    if (!edgeOk(k)) continue;
    let x = [...x0, lam0];
    if (!ok(x)) continue;
    let v = val(x, k), h = 0.1;
    for (let it = 0; h > 1e-8 && it < 3000; it++) {
      let moved = false;
      for (const d of dirs) { const y = x.map((c, i) => c + d[i] * h); if (!ok(y)) continue; const w = val(y, k); if (w > v + 1e-15) { x = y; v = w; moved = true; break; } }
      if (!moved) h /= 2;
    }
    if (!best || v > best.len + 1e-12) best = { x, k, len: v };
  }
  if (!best) throw new Error('Kein Startpunkt für Stub (' + nx + ')');
  // exakt: λ an 0/1 einrasten, dann Newton auf (x…, ℓ) mit allen fast aktiven Termen
  const { k } = best, Lk = W.edges[k].length; // nahe an einem Knoten → einrasten (sonst fast doppelte Scharniere)
  const refine = (x0, snap) => {
    let x = x0.slice(), len;
    if (snap) { if (x[nx] * Lk < SNAP) x[nx] = 0; else if ((1 - x[nx]) * Lk < SNAP) x[nx] = 1; else return null; }
    const free = x.map((c, i) => i < nx || (c > 0 && c < 1));
    len = val(x, k);
    const act = terms(x, k).map((t, i) => [t, i]).filter(([t]) => t < len + 1e-6).map(([, i]) => i);
    for (let it = 0; it < 40; it++) {
      const T = terms(x, k), R = act.map(i => T[i] - len);
      if (Math.max(...R.map(Math.abs)) < 1e-14) break;
      const J = act.map(() => []);
      x.forEach((c, j) => { if (!free[j]) return; const y = x.slice(); y[j] += 1e-7; const T2 = terms(y, k); act.forEach((i, r) => J[r].push((T2[i] - T[i]) / 1e-7)); });
      J.forEach(row => row.push(-1));
      const dx = minNorm(J, R); if (!dx) break;
      let c = 0; const y = x.map((v, j) => (free[j] ? v - dx[c++] : v));
      if (!ok(y)) break;
      x = y; len -= dx[c];
    }
    len = val(x, k); // exakt: kleinster Term (andere Terme ≥ ℓ)
    return ok(x) && len >= 0 ? { x, len } : null;
  };
  const r = refine(best.x, true) || refine(best.x, false);
  if (!r) throw new Error('Stub nicht bestimmbar');
  const { x, len } = r, p = pos(x), lam = x[nx];
  for (const [v, q] of P) if (Math.hypot(p[0] - q[0], p[1] - q[1]) / s - dT(info, W, k, lam, v) < len - 1e-9) throw new Error('Stub verletzt Abstand');
  return { p, k, lam, len };
}

// Viereck: Stub, der zu allen vier Ecken aktiv ist (zerlegt in vier Dreiecke); Newton je Baumkante
function quadStub(face, P, info, W, s) {
  const ps = face.map(k => P.get(k)), cen = [0, 1].map(c => ps.reduce((a, p) => a + p[c], 0) / 4);
  const sub = new Set(face.flatMap(a => face.flatMap(b => [a, ...pathNodes(info, a, b).map(v => v[0]), b])));
  let best = null;
  for (let k = 0; k < W.edges.length; k++) {
    if (!sub.has(W.edges[k].a) || !sub.has(W.edges[k].b)) continue;
    for (const lam0 of [0.1, 0.5, 0.9]) {
      let x = [...cen, lam0, 0.05];
      for (let it = 0; it < 60; it++) {
        const R = face.map(v => { const q = P.get(v); return Math.hypot(x[0] - q[0], x[1] - q[1]) / s - dT(info, W, k, x[2], v) - x[3]; });
        if (Math.max(...R.map(Math.abs)) < 1e-14) break;
        const J = face.map(v => { const q = P.get(v), d = Math.hypot(x[0] - q[0], x[1] - q[1]) || 1e-12, h = 1e-7;
          return [(x[0] - q[0]) / d / s, (x[1] - q[1]) / d / s, -(dT(info, W, k, x[2] + h, v) - dT(info, W, k, x[2] - h, v)) / (2 * h), -1]; });
        const dx = solve(J, R); if (!dx) break;
        x = x.map((v, i) => v - dx[i]);
      }
      const R = face.map(v => { const q = P.get(v); return Math.hypot(x[0] - q[0], x[1] - q[1]) / s - dT(info, W, k, x[2], v) - x[3]; });
      if (!(Math.max(...R.map(Math.abs)) < 1e-12) || x[2] < -1e-12 || x[2] > 1 + 1e-12 || x[3] < 0 || !inPoly([x[0], x[1]], ps)) continue;
      const lam = Math.min(1, Math.max(0, x[2])), Lk = W.edges[k].length;
      if ((lam > 0 && lam * Lk < SNAP) || (lam < 1 && (1 - lam) * Lk < SNAP)) continue;
      if ([...P].some(([v, q]) => Math.hypot(x[0] - q[0], x[1] - q[1]) / s - dT(info, W, k, lam, v) < x[3] - 1e-9)) continue;
      if (!best || x[3] > best.len) best = { p: [x[0], x[1]], k, lam: lam < 1e-9 ? 0 : lam > 1 - 1e-9 ? 1 : lam, len: x[3] };
    }
  }
  return best;
}

// Stub einhängen (ggf. Kante teilen)
function insertStub(W, { k, lam, len }) {
  const e = W.edges[k];
  let t = lam === 0 ? e.a : lam === 1 ? e.b : -1;
  if (t < 0) {
    t = W.nodes.length; W.nodes.push({ name: 'Ansatz' });
    W.edges.push({ a: t, b: e.b, length: (1 - lam) * e.length });
    e.b = t; e.length *= lam;
  }
  const id = W.nodes.length; W.nodes.push({ name: 'Stub', stub: true });
  W.edges.push({ a: t, b: id, length: len });
  return id;
}

const isActive = (a, b, d, s) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - s * d) < 1e-10;

function activeEdges(P, info, s) {
  const ids = [...P.keys()], E = [];
  for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
    const a = ids[x], b = ids[y];
    if (isActive(P.get(a), P.get(b), info.dist[a][b], s)) E.push([a, b]);
  }
  const on = (p, a, b) => Math.abs(Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(p[0] - b[0], p[1] - b[1]) - Math.hypot(b[0] - a[0], b[1] - a[1])) < 1e-9;
  const keep = E.filter(([a, b]) => !ids.some(c => c !== a && c !== b && on(P.get(c), P.get(a), P.get(b))));
  const out = [];
  for (const e of keep.sort((u, v) => dist2(P, u) - dist2(P, v))) if (!out.some(f => crosses(P, e, f))) out.push(e);
  return out;
}
const dist2 = (P, [a, b]) => Math.hypot(P.get(a)[0] - P.get(b)[0], P.get(a)[1] - P.get(b)[1]);
function crosses(P, [a, b], [c, d]) {
  if (a === c || a === d || b === c || b === d) return false;
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const A = P.get(a), B = P.get(b), C = P.get(c), Dd = P.get(d);
  return o(A, B, C) * o(A, B, Dd) < 0 && o(C, Dd, A) * o(C, Dd, B) < 0;
}

// Flächen des planaren Graphen (innen, gegen den Uhrzeigersinn)
function facesOf(P, E) {
  const nb = new Map();
  for (const [a, b] of E) { (nb.get(a) || nb.set(a, []).get(a)).push(b); (nb.get(b) || nb.set(b, []).get(b)).push(a); }
  const ang = (a, b) => Math.atan2(P.get(b)[1] - P.get(a)[1], P.get(b)[0] - P.get(a)[0]);
  for (const [a, l] of nb) l.sort((x, y) => ang(a, x) - ang(a, y));
  const seen = new Set(), faces = [];
  for (const [a, b] of E) for (const [u0, v0] of [[a, b], [b, a]]) {
    if (seen.has(u0 + ',' + v0)) continue;
    const f = []; let u = u0, v = v0;
    while (!seen.has(u + ',' + v)) {
      seen.add(u + ',' + v); f.push(u);
      const l = nb.get(v), i = l.indexOf(u), w = l[(i - 1 + l.length) % l.length];
      u = v; v = w;
    }
    if (polyArea(f.map(x => P.get(x))) > 1e-12) faces.push(f);
  }
  return faces;
}
// Startpunkte im (evtl. nicht konvexen) Polygon: Rasterpunkte mit größtem Randabstand
function innerStarts(ps) {
  const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]), c = [];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const p = [x0 + (x1 - x0) * i / 24, y0 + (y1 - y0) * j / 24];
    if (inPoly(p, ps)) c.push([Math.min(...ps.map((a, k) => segDist(p, a, ps[(k + 1) % ps.length]))), p]);
  }
  c.sort((a, b) => b[0] - a[0]);
  return c.filter((x, i) => i === 0 || i === Math.floor(c.length / 3)).map(x => x[1]);
}
function polyArea(ps) { let A = 0; ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]; A += p[0] * q[1] - q[0] * p[1]; }); return A / 2; }
function inPoly(p, ps) { // Strahltest, nicht konvexe Polygone erlaubt; Punkte nahe am Rand zählen nicht
  let c = false;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i], b = ps[(i + 1) % ps.length];
    if (segDist(p, a, b) < 1e-9) return false;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) c = !c;
  }
  return c;
}

const PERIM = p => { const [x, y] = p; return y < EPS ? x : x > 1 - EPS ? 1 + y : y > 1 - EPS ? 3 - x : x < EPS ? 4 - y : -1; };

export function layout(tree, opts = {}) {
  const W = workTree(tree);
  let info = treeInfo(W);
  const leaves = info.leaves, D = leaves.map(i => leaves.map(j => info.dist[i][j]));
  const pk = packLeaves(D, opts);
  const s = pk.scale, P = new Map(leaves.map((l, k) => [l, pk.pos[k]]));
  const add = st => { if (st.len < -1e-9) throw new Error('Stub mit negativer Länge'); st.len = Math.max(0, st.len); P.set(insertStub(W, st), st.p); info = treeInfo(W); };
  // Papierecken
  for (const c of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    if ([...P.values()].some(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < 1e-9)) continue;
    add(bestStub(() => c, 0, () => true, P, info, W, s));
  }
  // Rand: aufeinanderfolgende Randpunkte müssen aktiv sein
  for (let guard = 0; ; guard++) {
    const B = [...P.entries()].filter(([, p]) => PERIM(p) >= 0).sort((u, v) => PERIM(u[1]) - PERIM(v[1]));
    const gap = B.map(([a, p], i) => [a, B[(i + 1) % B.length][0], p, B[(i + 1) % B.length][1]])
      .find(([a, b, p, q]) => !isActive(p, q, info.dist[a][b], s));
    if (!gap) break;
    if (guard > 40) throw new Error('Rand lässt sich nicht schließen');
    const [, , A, Bp] = gap;
    add(bestStub(x => [A[0] + (Bp[0] - A[0]) * x[0], A[1] + (Bp[1] - A[1]) * x[0]], 1, x => x[0] > 1e-6 && x[0] < 1 - 1e-6, P, info, W, s));
  }
  // Polygone mit Stubs in Dreiecke zerlegen
  let faces;
  for (let guard = 0; ; guard++) {
    faces = facesOf(P, activeEdges(P, info, s));
    const big = faces.find(f => f.length > 3);
    if (!big) break;
    if (guard > 60) throw new Error('Zerlegung in Dreiecke gelingt nicht');

    const ps = big.map(k => P.get(k));
    const q4 = big.length === 4 && quadStub(big, P, info, W, s);
    if (q4) { add(q4); continue; }
    let st;
    try { st = bestStub(x => [x[0], x[1]], 2, x => inPoly(x, ps), P, info, W, s, innerStarts(ps), big); }
    catch { st = bestStub(x => [x[0], x[1]], 2, x => inPoly(x, ps), P, info, W, s, innerStarts(ps)); }
    add(st); continue;
    add(bestStub(x => [x[0], x[1]], 2, x => inPoly(x, ps), P, info, W, s, innerStarts(ps), big));
  }
  const area = faces.reduce((a, f) => a + polyArea(f.map(k => P.get(k))), 0);
  if (Math.abs(area - 1) > 1e-6) throw new Error('Dreiecke decken das Papier nicht ab');
  return { W, info, s, P, triangles: faces, leaves, packing: pk };
}

// ---------- 4. Moleküle (Hasenohr) + Berg/Tal ----------
export function moleculeSegments(L) {
  const { info, P, triangles, s } = L;
  const segs = [], deg = info.adj.map(a => a.length);
  const inner = p => p[0] > EPS && p[0] < 1 - EPS && p[1] > EPS && p[1] < 1 - EPS;
  const add = (a, b, kind) => segs.push({ a, b, assignment: 'U', kind, free: kind === 'hinge' || (kind === 'axial' && (inner(a) || inner(b))) || (kind === 'ridge' && inner(a)) });
  for (const c of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]]) segs.push({ a: c[0], b: c[1], assignment: 'B' });
  for (const tri of triangles) {
    const Q = tri.map(k => P.get(k));
    const len = [0, 1, 2].map(i => Math.hypot(Q[(i + 1) % 3][0] - Q[(i + 2) % 3][0], Q[(i + 1) % 3][1] - Q[(i + 2) % 3][1]));
    const per = len[0] + len[1] + len[2];
    const I = [0, 1].map(c => (len[0] * Q[0][c] + len[1] * Q[1][c] + len[2] * Q[2][c]) / per);
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3], A = Q[i], B = Q[(i + 1) % 3], dab = info.dist[a][b];
      if (!onBorder(A, B)) add(A, B, 'axial');
      add(A, I, 'ridge');
      // Scharniere: Verzweigungsknoten auf dem Pfad a→b
      const ra = (len[(i + 2) % 3] + len[(i + 1) % 3] - len[i]) / 2; // Tangentenlänge an a
      for (const [v, x] of pathNodes(info, a, b)) {
        if (deg[v] < 3) continue;
        const u = x / dab, F = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
        const xa = u * Math.hypot(A[0] - B[0], A[1] - B[1]);
        let R;
        if (Math.abs(xa - ra) < 1e-9) R = I;
        else {
          const [C, xc] = xa < ra ? [A, xa] : [B, Math.hypot(A[0] - B[0], A[1] - B[1]) - xa];
          const rc = xa < ra ? ra : Math.hypot(A[0] - B[0], A[1] - B[1]) - ra; // Tangentenlänge an C
          R = [C[0] + (I[0] - C[0]) * xc / rc, C[1] + (I[1] - C[1]) * xc / rc]; // auf dem Grat C→I
        }
        if (Math.hypot(F[0] - R[0], F[1] - R[1]) > 1e-9) add(F, R, 'hinge');
      }
    }
  }
  return segs;
}
const onBorder = (A, B) => (Math.abs(A[0] - B[0]) < EPS && (A[0] < EPS || A[0] > 1 - EPS)) || (Math.abs(A[1] - B[1]) < EPS && (A[1] < EPS || A[1] > 1 - EPS));

// Lokal flach faltbar? Sektoren + Zuordnung (±1); Kawasaki wird vorausgesetzt
function flatFoldable(sec, asg) {
  sec = sec.slice(); asg = asg.slice();
  while (sec.length > 2) {
    const n = sec.length; let done = false;
    for (let i = 0; i < n; i++) {
      const p = (i - 1 + n) % n, q = (i + 1) % n;
      if (sec[i] <= sec[p] + 1e-9 && sec[i] <= sec[q] + 1e-9 && asg[i] !== asg[q]) {
        // Sektor i liegt zwischen Falte i und i+1: zusammenklappen
        const merged = sec[p] - sec[i] + sec[q];
        const ns = [], na = [];
        for (let k = 0; k < n; k++) { if (k === i || k === q) continue; ns.push(k === p ? merged : sec[k]); na.push(asg[k]); }
        // Falten i und q entfallen; Sektor p übernimmt q
        sec = ns; asg = na; done = true; break;
      }
    }
    if (!done) return false;
  }
  return sec.length === 2 ? asg[0] === asg[1] : true;
}

export function assignMV(fold) {
  const V = fold.vertices_coords, E = fold.edges_vertices, A = fold.edges_assignment;
  const inc = V.map(() => []), border = V.map(() => false);
  E.forEach(([a, b], i) => {
    if (A[i] === 'B') { border[a] = border[b] = true; return; }
    if (A[i] === 'F') return;
    inc[a].push(i); inc[b].push(i);
  });
  const verts = [];
  V.forEach((p, v) => {
    if (border[v] || !inc[v].length) return;
    const rays = inc[v].map(e => { const w = E[e][0] === v ? E[e][1] : E[e][0]; return { e, ang: Math.atan2(V[w][1] - p[1], V[w][0] - p[0]) }; }).sort((x, y) => x.ang - y.ang);
    const sec = rays.map((r, i) => (i < rays.length - 1 ? rays[i + 1].ang : rays[0].ang + 2 * Math.PI) - r.ang);
    verts.push({ v, edges: rays.map(r => r.e), sec });
  });
  // Je Knoten alle lokal flach faltbaren Zuordnungen (Bitmaske: 1 = Berg); Kanten-Domänen 1=M, 2=V, 3=offen
  const ne = E.length, dom = new Uint8Array(ne);
  // Einachsige Grundform: alle Grate gleich (Berg), Achsen bevorzugt Tal, Scharniere frei
  verts.forEach(x => x.edges.forEach(e => { dom[e] = fold.kind?.[e] === 'ridge!' ? 1 : fold.kind?.[e] === 'axial!' ? 2 : 3; }));
  for (const x of verts) {
    const n = x.edges.length; x.tab = [];
    if (n % 2 || n > 18) { x.tab = null; continue; }
    for (let m = 0; m < 1 << n; m++) {
      let c = 0; for (let i = 0; i < n; i++) c += (m >> i) & 1;
      if (Math.abs(2 * c - n) !== 2) continue;
      if (flatFoldable(x.sec, x.edges.map((_, i) => ((m >> i) & 1 ? 1 : -1)))) x.tab.push(m);
    }
    if (!x.tab.length) throw new Error('Knoten nicht flach faltbar');
  }
  const vOf = E.map(() => []);
  verts.forEach((x, k) => x.edges.forEach(e => vOf[e].push(k)));
  const fits = (x, m, d) => x.edges.every((e, i) => d[e] & ((m >> i) & 1 ? 1 : 2));
  // Propagation; liefert false bei Widerspruch
  const propagate = (d, queue) => {
    const inQ = new Uint8Array(verts.length); queue.forEach(k => { inQ[k] = 1; });
    while (queue.length) {
      const k = queue.pop(); inQ[k] = 0; const x = verts[k];
      if (!x.tab) continue;
      const allow = new Uint8Array(x.edges.length); let any = false;
      for (const m of x.tab) if (fits(x, m, d)) { any = true; x.edges.forEach((e, i) => { allow[i] |= (m >> i) & 1 ? 1 : 2; }); }
      if (!any) return false;
      x.edges.forEach((e, i) => {
        const nd = d[e] & allow[i];
        if (nd !== d[e]) { d[e] = nd; for (const k2 of vOf[e]) if (!inQ[k2]) { inQ[k2] = 1; queue.push(k2); } }
      });
    }
    return true;
  };
  const pref = e => (fold.kind?.[e]?.startsWith('ridge') ? 1 : 2);
  let steps = 0;
  const search = d => {
    if (++steps > 20000) throw new Error('Berg/Tal-Suche zu aufwendig');
    let e = -1;
    for (let i = 0; i < ne; i++) if (d[i] === 3) { e = i; break; }
    if (e < 0) return verts.every(x => x.tab || (Math.abs(x.edges.filter(f => d[f] === 1).length * 2 - x.edges.length) === 2 && flatFoldable(x.sec, x.edges.map(f => (d[f] === 1 ? 1 : -1))))) ? d : null;
    for (const z of [pref(e), 3 - pref(e)]) {
      const d2 = d.slice(); d2[e] = z;
      if (propagate(d2, vOf[e].slice())) { const r = search(d2); if (r) return r; }
    }
    return null;
  };
  if (!propagate(dom, verts.map((_, k) => k))) throw new Error('Keine flach faltbare Berg/Tal-Zuordnung gefunden');
  const res = search(dom);
  if (!res) throw new Error('Keine flach faltbare Berg/Tal-Zuordnung gefunden');
  const val = [...res].map(z => (z === 1 ? 1 : z === 2 ? -1 : 0));
  E.forEach((_, e) => { if (val[e]) { A[e] = val[e] === 1 ? 'M' : 'V'; fold.edges_foldAngle[e] = val[e] === 1 ? -180 : 180; } });
  return fold;
}

// ---------- Gesamt ----------
export function treeMakerCP(tree, opts = {}) {
  const L = layout(tree, opts);
  const segs = moleculeSegments(L);
  const fold = foldFromSegments(segs, { title: opts.title || 'Baum-Methode' });
  // Kantenart (Grat/Scharnier/Achse) je FOLD-Kante über Mittelpunkt bestimmen
  fold.kind = fold.edges_vertices.map(([a, b]) => {
    const m = [(fold.vertices_coords[a][0] + fold.vertices_coords[b][0]) / 2, (fold.vertices_coords[a][1] + fold.vertices_coords[b][1]) / 2];
    const sg = segs.find(sg => sg.kind && segDist(m, sg.a, sg.b) < 1e-7);
    return sg ? sg.kind + (sg.free ? '' : '!') : 'border';
  });
  assignMV(fold);
  const kind = fold.kind; delete fold.kind;
  return { fold, layout: L, kind };
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
