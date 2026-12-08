// M5 – Allgemeiner CP-Generator nach der Baum-Methode (Lang/TreeMaker)
//  1. Baum → Klappen und Baumpfade zwischen den Blättern
//  2. Kreis-/Flusspacking: Blattpunkte im Einheitsquadrat, Maßstab s maximal, |qi−qj| ≥ s·dij
//  3. Aktive Pfade (Gleichheit) → Polygone; Ecken/Rand/Polygone mit Stubs (kurze Zusatzklappen)
//     so lange zerlegen, bis alles aktive Dreiecke sind
//  4. Je Dreieck ein Hasenohr-Molekül (Grate zum Inkreismittelpunkt, Scharniere senkrecht zu den
//     Seiten an jedem Verzweigungsknoten des Baums), danach Berg/Tal per Suche (lokal flach faltbar)
// Ergebnis: einachsige Grundform, in der jede Klappe genau ihre Baumlänge hat.

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';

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

// ---------- 3. Rand-Layout: alle Blätter auf dem Papierrand, Lücken mit Rand-Stubs schließen ----------
// Liegen alle Blätter am Rand (in Baumreihenfolge), sind alle Höhenlinien der Grundform offen; das
// Universal-Molekül (Schritt 4) braucht dann keine inneren Stubs und Berg/Tal folgt dem Standardmuster.
export function workTree(tree) {
  return { nodes: tree.nodes.map(n => ({ name: n.name })), edges: tree.edges.map(e => ({ a: e.a, b: e.b, length: e.length })) };
}
export const PERIM = p => { const [x, y] = p; return y < EPS ? x : x > 1 - EPS ? 1 + y : y > 1 - EPS ? 3 - x : x < EPS ? 4 - y : -1; };
const AT = t => { t = ((t % 4) + 4) % 4; const k = Math.floor(t), f = t - k; return [[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k]; };
const TAN = t => [[1, 0], [0, 1], [-1, 0], [0, -1]][Math.floor(((t % 4) + 4) % 4)];

// Blätter in Baumreihenfolge (Tiefensuche, Kinder zufällig gemischt)
function dfsOrder(info, rand) {
  const out = [], seen = new Set();
  const go = v => { seen.add(v); if (info.adj[v].length === 1 && out.length + seen.size > 1) out.push(v);
    const nb = info.adj[v].map(x => x[0]).filter(w => !seen.has(w));
    for (let i = nb.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [nb[i], nb[j]] = [nb[j], nb[i]]; } // gleich auf allen Engines
    nb.forEach(go); };
  go(info.leaves[0]);
  if (!out.includes(info.leaves[0])) out.unshift(info.leaves[0]);
  return out;
}

// Packing auf dem Rand: Parameter t ∈ [0,4) je Blatt, Soft-Min-Gradient, viele Starts
export function packBoundary(info, { starts = 30, iters = 500, seed = 7 } = {}) {
  const rand = rng(seed), cands = [];
  let best = null;
  for (let st = 0; st < starts; st++) {
    const order = dfsOrder(info, rand), n = order.length;
    const D = order.map(i => order.map(j => info.dist[i][j])), C = consOf(n);
    const gaps = order.map((v, i) => D[i][(i + 1) % n]), tot = gaps.reduce((a, b) => a + b, 0);
    let acc = rand() * 4, t = gaps.map(g => { const v = acc; acc += 4 * g / tot; return v; });
    let step = 0.03;
    for (let it = 0; it < iters; it++) {
      const q = t.map(AT), v = C.map(c => cVal(q, D, c)), m = Math.max(1e-9, Math.min(...v)), beta = 30 + it;
      const g = t.map(() => 0); let Z = 0;
      const w = v.map(x => { const y = Math.exp(-beta * (x - m) / m); Z += y; return y; });
      C.forEach((c, k) => { if (w[k] / Z < 1e-6) return; const [gi, gj] = cGrad(q, D, c), ti = TAN(t[c[0]]), tj = TAN(t[c[1]]);
        g[c[0]] += w[k] / Z * (gi[0] * ti[0] + gi[1] * ti[1]); g[c[1]] += w[k] / Z * (gj[0] * tj[0] + gj[1] * tj[1]); });
      const gn = Math.max(1e-12, ...g.map(Math.abs));
      // Ecken anziehen (Ecke = Blatt spart Stubs)
      t = t.map((x, i) => x + step * g[i] / gn);
      t.forEach((y, i) => { // je Ecke höchstens ein Blatt
        const r = Math.round(y);
        if (Math.abs(y - r) < 0.01 * (it / iters) && !t.some((z, j) => j !== i && (z === r || Math.abs(((z - r) % 4 + 6) % 4 - 2) < Math.abs(y - r)))) t[i] = r;
      });
      step *= 0.993;
    }
    const pos = t.map(AT), s = minRatio(pos, D, C);
    cands.push({ order, t: t.map(x => ((x % 4) + 4) % 4), scale: s });
    if (!best || s > best.scale) best = { order, pos, scale: s, D, C };
  }
  cands.sort((a, b) => b.scale - a.scale);
  let r = polish(best.D, best.pos, best.C);
  for (const c of [[0, 0], [1, 0], [1, 1], [0, 1]]) { // nahes Blatt in die Ecke, wenn der Maßstab kaum leidet
    if (r.pos.some(p => p[0] === c[0] && p[1] === c[1])) continue;
    const k = r.pos.map((p, i) => [Math.hypot(p[0] - c[0], p[1] - c[1]), i]).sort((a, b) => a[0] - b[0])[0][1];
    const q = r.pos.map(p => p.slice()); q[k] = c.slice();
    const r2 = polish(best.D, q, best.C);
    if (r2.scale >= r.scale * 0.94) r = r2;
  }
  return { order: best.order, pos: r.pos, scale: r.scale, cands };
}

// ---------- 3a. Rand-Kette ohne Lücken ----------
// Reihenfolge der Blätter am Rand fest (aus packBoundary). Auf jeder Seite liegen benachbarte Blätter
// exakt aktiv (|qi − qj| = s·dij); Schlupf bleibt nur an den Ecken. Eine Ecke ist entweder mit einem
// Blatt besetzt oder bekommt einen Ecken-Stub, der mit beiden Nachbarn aktiv ist. Liegen an beiden Enden
// einer Seite Eck-Blätter, nimmt ein Seiten-Stub zwischen zwei Nachbarn den Rest auf.
// Stubs setzen nie innerhalb einer Klappe an (sonst wäre die Klappe dort geknickt und zu kurz).
function chainSetup(info, order, F) {
  const D = info.dist;
  // Baumpunkt x auf dem Pfad a→b in Abstand d von a: Abstand zu q = h + |d − m|
  const proj = (a, b, q) => ({ h: (D[a][q] + D[b][q] - D[a][b]) / 2, m: (D[a][q] - D[b][q] + D[a][b]) / 2 });
  // Abstand zweier Baumpunkte (Pfad a1→b1 bei d1, Pfad a2→b2 bei d2) über die Projektionen
  const dPP = (x1, x2) => {
    const p = proj(x1.a, x1.b, x2.a), r = proj(x1.a, x1.b, x2.b);
    // x2 liegt auf Pfad a2→b2; Abstand von x1 zu a2 und b2 bekannt → Abstand zu x2 im Baum
    const da = p.h + Math.abs(x1.d - p.m), db = r.h + Math.abs(x1.d - r.m), L = D[x2.a][x2.b];
    // Punkt x2 auf Pfad a2-b2: Abstand von x1 = Höhe über dem Pfad + Abstand auf dem Pfad
    const hh = (da + db - L) / 2, mm = (da - db + L) / 2;
    return hh + Math.abs(x2.d - mm);
  };
  return { D, proj, dPP, F, order, info };
}

// Aufbau je Ecken-Schema (unabhängig von s): Folge der Einträge am Rand und die vier Seiten
function chainPlan(S, spec) {
  const n = S.order.length, seq = [];
  for (let i = 0; i < n; i++) {
    seq.push({ i, corner: spec.findIndex(c => c.leaf === i) });
    spec.forEach((c, k) => { if (c.gap === i) seq.push({ i: -1, corner: k }); });
  }
  const cs = seq.map((e, j) => [e.corner, j]).filter(x => x[0] >= 0);
  if (cs.length !== 4) return null;
  const st = cs.findIndex(x => x[0] === 0);
  for (let k = 0; k < 4; k++) if (cs[(st + k) % 4][0] !== k) return null;
  const N = seq.length, at = j => seq[((j % N) + N) % N], sides = [], kinds = [];
  for (let k = 0; k < 4; k++) {
    const j0 = cs[(st + k) % 4][1], j1 = cs[(st + k + 1) % 4][1];
    const ent = []; for (let j = j0; ; j++) { ent.push(at(j)); if (((j - j1) % N + N) % N === 0 && j !== j0) break; }
    const inner = ent.slice(1, -1), m = inner.length, lf0 = ent[0].i >= 0, lf1 = ent[m + 1].i >= 0;
    if (inner.some(e => e.i < 0) || (!lf0 && !lf1 && m === 0)) return null;
    const kind = lf0 && lf1 ? 'gap' : !lf0 && !lf1 ? 'off' : null;
    if (kind) kinds.push(kind === 'gap' ? Array.from({ length: m + 1 }, (_, r) => r) : Array.from({ length: 9 }, (_, r) => r / 8));
    sides.push({ k, ent: ent.map(e => e.i), m, lf0, lf1, kind });
  }
  const corners = [];
  seq.forEach((e, j) => { if (e.i < 0) corners.push({ corner: e.corner, ia: at(j - 1).i, ib: at(j + 1).i }); });
  return { spec, sides, corners, kinds };
}

function chainEval(S, plan, s, choice) {
  const { D, proj, dPP, F, order } = S, n = order.length;
  const pos = new Array(n), stubs = [], sExact = [];
  let worst = Infinity;
  const need = v => { if (v < worst) worst = v; };
  let ci = 0; // Index in choice
  for (const { k, ent, m, lf0, lf1, kind } of plan.sides) {
    const u = new Array(m + 2);
    const d = j => D[order[ent[j]]][order[ent[j + 1]]];
    if (lf0) u[0] = 0; if (lf1) u[m + 1] = 1;
    let gapAt = -1;
    if (kind === 'gap') {
      let tot = 0; for (let j = 0; j <= m; j++) tot += d(j);
      sExact.push(1 / tot); // bei diesem Maßstab schließt die Seite ohne Stub
      gapAt = Math.min(m, Math.max(0, Math.round(choice[ci++] ?? 0)));
      for (let j = 1; j <= gapAt; j++) u[j] = u[j - 1] + s * d(j - 1);
      for (let j = m; j > gapAt; j--) u[j] = u[j + 1] - s * d(j);
    } else if (lf0) { for (let j = 1; j <= m; j++) u[j] = u[j - 1] + s * d(j - 1); }
    else if (lf1) { for (let j = m; j >= 1; j--) u[j] = u[j + 1] - s * d(j); }
    else {
      let len = 0; for (let j = 1; j < m; j++) len += s * d(j);
      const f = Math.min(1, Math.max(0, choice[ci++] ?? 0.5));
      u[1] = f * (1 - len); for (let j = 2; j <= m; j++) u[j] = u[j - 1] + s * d(j - 1);
      need(Math.min(u[1], 1 - u[m]) / s);
    }
    for (let j = 1; j <= m; j++) { need(u[j] / s); need((1 - u[j]) / s); pos[ent[j]] = AT(k + Math.min(1, Math.max(0, u[j]))); }
    if (lf0) pos[ent[0]] = AT(k);
    if (lf1) pos[ent[m + 1]] = AT(k + 1);
    if (gapAt >= 0) { // Seiten-Stub zwischen ent[gapAt] und ent[gapAt+1]
      const ia = ent[gapAt], ib = ent[gapAt + 1], a = order[ia], b = order[ib], g = (u[gapAt + 1] - u[gapAt]) / s - D[a][b];
      need(g);
      if (g > 1e-9) stubs.push({ kind: 'side', a, b, ia, ib, len: g / 2 });
    }
  }
  // Blattpaare
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) need(Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]) / s - D[order[i]][order[j]]);
  // Ecken-Stubs: mit beiden Nachbarn aktiv
  plan.corners.forEach(({ corner, ia, ib }) => {
    const a = order[ia], b = order[ib], c = AT(corner);
    const ca = Math.hypot(c[0] - pos[ia][0], c[1] - pos[ia][1]) / s, cb = Math.hypot(c[0] - pos[ib][0], c[1] - pos[ib][1]) / s;
    const len = (ca + cb - D[a][b]) / 2;
    // nodeStubs: Ansatz am nächsten Verzweigungsknoten; der Ecken-Stub ist dann nur zu einem Nachbarn aktiv,
    // die Lücke zum anderen schließt ein zweiter Stub am selben Knoten (Seiten-Stub zwischen Ecke und Blatt)
    const nodes = S.nodeStubs ? pathNodes(S.info, a, b).filter(([v, x]) => S.info.adj[v].length >= 3 && x >= F.get(a) - 1e-12 && x <= D[a][b] - F.get(b) + 1e-12) : [];
    if (!nodes.length || nodes.some(([, x]) => Math.abs(x - (ca - len)) < 1e-9)) { stubs.push({ kind: 'corner', a, b, ia, ib, len, d: ca - len, p: c }); return; }
    let best = null;
    for (const [, x] of nodes) {
      const la = ca - x, lb = cb - (D[a][b] - x), l = Math.min(la, lb), toA = la <= lb;
      const far = toA ? ib : ia, qf = pos[far], cf = toA ? cb : ca, df = toA ? D[a][b] - x : x, g2 = (cf - l - df) / 2;
      const f = (l + g2) / cf, p2 = [c[0] + (qf[0] - c[0]) * f, c[1] + (qf[1] - c[1]) * f];
      const st = [{ kind: 'corner', a, b, ia, ib, len: l, d: x, p: c, all: true }, { kind: 'pair', a, b, ia, ib, len: g2, d: x, p: p2, all: true }];
      let w = Math.min(l, g2);
      for (const t of st) for (let q = 0; q < n; q++) { const pr = proj(a, b, order[q]); w = Math.min(w, Math.hypot(t.p[0] - pos[q][0], t.p[1] - pos[q][1]) / s - pr.h - Math.abs(x - pr.m) - t.len); }
      if (!best || w > best.w) best = { w, st };
    }
    need(best.w);
    stubs.push(...best.st.filter(t => t.kind === 'corner' || t.len > 1e-9));
  });
  // Seiten-Stubs: Ansatz frei auf dem Pfad (beste Lage), Punkt auf der Strecke a-b
  for (const t of stubs) if (t.kind === 'side') {
    const pa = pos[t.ia], pb = pos[t.ib], L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const lo = F.get(t.a), hi = D[t.a][t.b] - F.get(t.b);
    let best = null;
    // nodeStubs: Ansatz nur an Verzweigungsknoten (sonst knickt der Körper in der Grundform im Zickzack)
    const ds = S.nodeStubs ? pathNodes(S.info, t.a, t.b).filter(([v, x]) => S.info.adj[v].length >= 3 && x >= lo - 1e-12 && x <= hi + 1e-12).map(v => v[1])
      : Array.from({ length: 17 }, (_, r) => lo + (hi - lo) * r / 16);
    for (const dd of ds.length ? ds : [lo]) {
      const f = s * (dd + t.len) / L, p = [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f];
      let w = Infinity;
      for (let q = 0; q < n; q++) { if (q === t.ia || q === t.ib) continue; const pr = proj(t.a, t.b, order[q]); w = Math.min(w, Math.hypot(p[0] - pos[q][0], p[1] - pos[q][1]) / s - pr.h - Math.abs(dd - pr.m) - t.len); }
      if (!best || w > best.w) best = { w, dd, p };
    }
    t.d = best.dd; t.p = best.p;
  }
  for (const t of stubs) {
    need(t.d - F.get(t.a)); need(D[t.a][t.b] - F.get(t.b) - t.d);
    for (let q = 0; q < n; q++) {
      if (!t.all && (q === t.ia || q === t.ib)) continue;
      const pr = proj(t.a, t.b, order[q]);
      need(Math.hypot(t.p[0] - pos[q][0], t.p[1] - pos[q][1]) / s - pr.h - Math.abs(t.d - pr.m) - t.len);
    }
  }
  for (let i = 0; i < stubs.length; i++) for (let j = i + 1; j < stubs.length; j++) {
    const A = stubs[i], B = stubs[j];
    need(Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1]) / s - dPP(A, B) - A.len - B.len);
  }
  return { worst, pos, stubs, sExact };
}

// Bestes Ecken-Schema und größter Maßstab für eine Reihenfolge (aus einem weichen Ergebnis)
function chainSolve(S, cand) {
  const { order } = S, n = order.length, t = cand.t;
  const opts = [];
  for (let k = 0; k < 4; k++) {
    // letztes Blatt vor der Ecke k (zyklisch) und erstes danach
    let i = -1; for (let j = 0; j < n; j++) if (t[j] <= k + 1e-12 && (i < 0 || t[j] > t[i])) i = j;
    if (i < 0) i = t.indexOf(Math.max(...t));
    const j = (i + 1) % n, o = [{ gap: i }];
    const dist4 = (x, y) => { const v = Math.abs(x - y) % 4; return Math.min(v, 4 - v); };
    if (dist4(t[i], k) < 0.4) o.push({ leaf: i });
    if (dist4(t[j], k) < 0.4) o.push({ leaf: j });
    opts.push(o);
  }
  const specs = [[]];
  for (const o of opts) { const nx = []; for (const sp of specs) for (const x of o) nx.push([...sp, x]); specs.splice(0, specs.length, ...nx); }
  // freie Wahl (Versatz/Seitenlücke) für festes s durch Koordinatensuche
  const optimize = (plan, s, init, sweeps) => {
    let ch = init.slice(), cur = chainEval(S, plan, s, ch);
    for (let sweep = 0; sweep < sweeps; sweep++) plan.kinds.forEach((vals, c) => {
      for (const v of vals) { if (v === ch[c]) continue; const c2 = ch.slice(); c2[c] = v; const e = chainEval(S, plan, s, c2); if (e.worst > cur.worst) { cur = e; ch = c2; } }
    });
    return { ch, res: cur };
  };
  // grob: von oben nach unten den ersten zulässigen Maßstab suchen
  const coarse = [];
  for (const spec of specs) {
    const lv = spec.filter(c => c.leaf !== undefined).map(c => c.leaf);
    if (new Set(lv).size !== lv.length) continue;
    const plan = chainPlan(S, spec);
    if (!plan) continue;
    let ch = plan.kinds.map(v => v[Math.floor(v.length / 2)]);
    const floor = coarse.length >= 3 ? coarse.map(c => c.s).sort((a, b) => b - a)[2] : 0; // schlechter als Platz 3: aufhören
    for (let k = 0; k <= 12; k++) {
      const sv = cand.scale * (1.04 - 0.04 * k);
      if (sv < floor - 1e-12) break;
      const r = optimize(plan, sv, ch, 1);
      ch = r.ch;
      if (r.res.worst >= -1e-12) { coarse.push({ plan, s: sv, hi: cand.scale * (1.08 - 0.04 * k), ch }); break; }
    }
  }
  coarse.sort((a, b) => b.s - a.s);
  let best = null;
  for (const c of coarse.slice(0, 3)) { // fein: Bisektion zwischen zulässig und unzulässig
    let lo = c.s, hi = c.hi, ch = c.ch, good = optimize(c.plan, lo, ch, 2);
    if (good.res.worst < -1e-12) continue;
    ch = good.ch; good = { s: lo, ...good.res };
    for (let it = 0; it < 22; it++) {
      const mid = (lo + hi) / 2, r = optimize(c.plan, mid, ch, 2);
      if (r.res.worst >= -1e-12) { lo = mid; ch = r.ch; good = { s: mid, ...r.res }; } else hi = mid;
    }
    for (const sx of good.sExact) { // fast geschlossene Seite: Maßstab exakt einrasten (kein Mini-Stub)
      if (Math.abs(sx - good.s) > 1e-5 * good.s) continue;
      const r = optimize(c.plan, sx, ch, 2);
      if (r.res.worst >= -1e-9) { good = { s: sx, ...r.res }; break; }
    }
    if (!best || good.s > best.s) best = { ...good, spec: c.plan.spec };
  }
  return best;
}

// Baumpunkt in Abstand x von a auf dem Pfad a→b als (Kante, Anteil)
function pointOnPath(info, W, a, b, x) {
  const nodes = [a, ...pathNodes(info, a, b).map(v => v[0]), b];
  for (let i = 0; i < nodes.length - 1; i++) {
    const u = nodes[i], v = nodes[i + 1], du = info.dist[a][u], dv = info.dist[a][v];
    if (x <= dv + 1e-12 || i === nodes.length - 2) {
      const k = W.edges.findIndex(e => (e.a === u && e.b === v) || (e.a === v && e.b === u)), e = W.edges[k];
      const f = Math.min(1, Math.max(0, (x - du) / (dv - du)));
      return { k, lam: e.a === u ? f : 1 - f };
    }
  }
}
const dT = (info, W, k, lam, v) => { const e = W.edges[k]; return Math.min(info.dist[e.a][v] + lam * e.length, info.dist[e.b][v] + (1 - lam) * e.length); };

function insertStub(W, { k, lam, len }) {
  const e = W.edges[k];
  if (lam * e.length < SNAP) lam = 0; else if ((1 - lam) * e.length < SNAP) lam = 1;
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

export function layout(tree, opts = {}) {
  const W = workTree(tree);
  let info = treeInfo(W);
  const pk = packBoundary(info, opts);
  let s = pk.scale, P = new Map(pk.order.map((l, k) => [l, pk.pos[k]]));
  // bevorzugt: lückenlose Rand-Kette (Schlupf nur an den Ecken)
  const F = new Map(flapsOf(W, info).map(f => [f.leaf, f.length]));
  let chain = null;
  const seen = new Set(), cands = [];
  for (const c of pk.cands) { // gleiche Reihenfolge mit ähnlicher Lage nur einmal
    const key = c.order.map((l, i) => l + ':' + Math.round(c.t[i] * 8) % 32).sort().join();
    if (!seen.has(key)) { seen.add(key); cands.push(c); }
  }
  // Zusatzklappen bevorzugt nur an Verzweigungsknoten (gerader Körper in der Grundform); freier Ansatz auf
  // dem Pfad nur, wenn das mehr als 12 % Maßstab bringt (ein Zickzack-Körper ist als Tier kaum brauchbar)
  const solveAll = nodeStubs => {
    let best = null;
    for (const cand of cands.slice(0, opts.chainCands ?? 6)) {
      const idx = cand.order.map((_, i) => i).sort((x, y) => cand.t[x] - cand.t[y]);
      const S = chainSetup(info, idx.map(i => cand.order[i]), F);
      const r = chainSolve({ ...S, nodeStubs }, { t: idx.map(i => cand.t[i]), scale: cand.scale });
      if (r && (!best || r.s > best.s)) best = { ...r, order: S.order };
    }
    return best;
  };
  chain = solveAll(false);
  if (opts.nodeStubs !== false) {
    const cn = solveAll(true);
    if (cn && (!chain || cn.s >= (1 - (opts.nodeStubLoss ?? 0.12)) * chain.s)) chain = cn;
  }
  if (chain && chain.s > 0.8 * pk.scale) {
    s = chain.s; P = new Map(chain.order.map((l, k) => [l, chain.pos[k]]));
    for (const t of chain.stubs) {
      const st = pointOnPath(info, W, t.a, t.b, t.d);
      P.set(insertStub(W, { ...st, len: Math.max(0, t.len) }), t.p); info = treeInfo(W);
    }
  }
  info = closeBoundary(W, info, s, P);
  return { W, info, s, P, packing: pk, chain: !!chain && s === chain.s };
}

// Randlücken schließen: Ecken ohne Blatt und nicht aktive Nachbarn am Rand bekommen Stubs (ändert W und P)
export function closeBoundary(W, info, s, P) {
  const slack = (p, k, lam, len) => Math.min(...[...P].map(([v, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) / s - dT(info, W, k, lam, v) - len));
  const add = (p, st) => { P.set(insertStub(W, st), p); info = treeInfo(W); };
  // Ansatz nicht innerhalb einer Blattkante (sonst würde eine Klappe geteilt): dort nur am inneren Ende
  const leafEnd = k => { const e = W.edges[k]; return info.adj[e.a].length === 1 ? 'a' : info.adj[e.b].length === 1 ? 'b' : null; };
  const allowed = (k, lam) => { const l = leafEnd(k); return !l || (l === 'a' ? lam === 1 : lam === 0); };
  for (let guard = 0; ; guard++) {
    if (guard > 60) throw new Error('Rand lässt sich nicht schließen');
    const B = [...P.entries()].sort((u, v) => PERIM(u[1]) - PERIM(v[1]));
    // Lücke: Nachbarn nicht aktiv oder eine Papierecke dazwischen (sonst wäre die Ecke abgeschnitten)
    const gi = B.findIndex(([a, p], i) => { const [b, q] = B[(i + 1) % B.length]; let ta = PERIM(p), tb = PERIM(q); if (tb <= ta) tb += 4;
      return Math.floor(ta + 1e-12) + 1 < tb - 1e-12 || !isActive(p, q, info.dist[a][b], s); });
    if (gi < 0) break;
    const [a, A] = B[gi], [b, Bq] = B[(gi + 1) % B.length], ta = PERIM(A);
    let tb = PERIM(Bq); if (tb <= ta) tb += 4;
    const corner = Math.floor(ta + 1e-12) + 1;
    if (corner < tb - 1e-12) { // Ecke dazwischen: Ecken-Stub mit größter Länge (Baumpunkt frei)
      const c = AT(corner);
      let best = null;
      for (let k = 0; k < W.edges.length; k++) {
        let lo = 0, hi = 1; const f = lam => slack(c, k, lam, 0);
        for (let it = 0; it < 100; it++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (f(m1) < f(m2)) lo = m1; else hi = m2; }
        for (const lam of [0, 1, (lo + hi) / 2]) { if (!allowed(k, lam)) continue; const v = f(lam); if (!best || v > best.len + 1e-12) best = { k, lam, len: v }; }
      }
      if (best.len < -1e-9) throw new Error('Ecke abgeschnitten');
      best.len = Math.max(0, best.len);
      add(c, best); continue;
    }
    // gleiche Seite: Stub zu a und b aktiv, Ansatz auf dem Pfad a→b (Knoten bevorzugt)
    const Dab = info.dist[a][b], len = (Math.hypot(Bq[0] - A[0], Bq[1] - A[1]) / s - Dab) / 2;
    const xs = [...pathNodes(info, a, b).map(v => v[1]), ...Array.from({ length: 41 }, (_, i) => Dab * i / 40)];
    let best = null;
    for (const x of xs) {
      const st = pointOnPath(info, W, a, b, x), u = s * (x + len) / Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
      const p = [A[0] + (Bq[0] - A[0]) * u, A[1] + (Bq[1] - A[1]) * u];
      if (!allowed(st.k, st.lam)) continue;
      const sl = slack(p, st.k, st.lam, len), node = st.lam === 0 || st.lam === 1;
      const score = sl + (node ? 1e-3 : 0);
      if (sl > -1e-9 && (!best || score > best.score)) best = { p, ...st, len, score };
    }
    if (!best) throw new Error('Randlücke nicht schließbar');
    add(best.p, best);
  }
  return info;
}

// ---------- 4. Universal-Molekül (Lang): Polygon gleichmäßig einrücken ----------
// Ecken laufen auf den Winkelhalbierenden (Grate), Seiten verkürzen sich; wird ein nicht benachbartes
// Paar aktiv, teilt eine Gusset-Falte das Polygon. Scharniere = Höhenlinien des Baums (senkrecht zu den
// Seiten an jedem Verzweigungsknoten), je Seitenfläche aus dem Baumabstand berechnet.
export function moleculeSegments(L) {
  const { info, P, s } = L;
  const deg = info.adj.map(a => a.length), segs = [];
  for (const c of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]]) segs.push({ a: c[0], b: c[1], assignment: 'B' });
  // fix: Berg/Tal aus der Schichtung; soft: Regel ist hier nicht sicher (Gussets, Grat über dem Median) →
  // wird zuerst mit, im Rückfall ohne Festlegung versucht
  const add = (a, b, kind, fix, pref, soft = false) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-10) segs.push({ a, b, assignment: 'U', kind, fix, pref, soft }); };
  const faces = [], rings = [];
  const poly0 = [...P.entries()].sort((u, v) => PERIM(u[1]) - PERIM(v[1])).map(([leaf, p]) => ({ p, leaf, e: 0 }));
  // Schichtung (Lang): jede Höhenlinie der Grundform umläuft den flach gelegten Baum. Um eine Spitze herum
  // (Grat) ist die Wende konvex, an einem Verzweigungsknoten konkav (Schritt zwischen zwei Ästen) – außer
  // an genau einer Ecke je Knoten (Rückseite des Knotens). Konvex = Tal, konkav = Berg; Gussets = Berg.
  const m0 = poly0.length, posOf = new Map(poly0.map((v, k) => [v.leaf, k]));
  const cutOf = new Map(); // Knoten → Randposition k: Rückseite zwischen Blatt k und k+1
  for (let v = 0; v < info.n; v++) {
    if (deg[v] < 3) continue;
    const lab = poly0.map(x => info.prev[x.leaf][v]); // erster Schritt von v Richtung Blatt
    const ch = []; for (let k = 0; k < m0; k++) if (lab[k] !== lab[(k + 1) % m0]) ch.push(k);
    // Wahl der Rückseite: L.cut (Test/Variante) oder die längste Randstrecke
    const gap = k => { const a = PERIM(poly0[k].p), b = PERIM(poly0[(k + 1) % m0].p); return ((b - a) % 4 + 4) % 4; };
    const pick = L.cuts?.get(v), par = info.prev[0][v];
    let k0;
    if (typeof pick === 'number') k0 = ch[pick % ch.length];
    else if (pick === 'parentL' && par >= 0) k0 = ch.find(k => lab[(k + 1) % m0] === par);
    else if (pick === 'parentR' && par >= 0) k0 = ch.find(k => lab[k] === par);
    if (k0 === undefined) k0 = ch.reduce((x, y) => (gap(y) > gap(x) + 1e-9 ? y : x), ch[0]);
    cutOf.set(v, k0);
  }
  const hingeMV = (v, a, b) => { // Seite a→b (gegen den Uhrzeigersinn) kreuzt Knoten v
    const ka = posOf.get(a), kb = posOf.get(b), c = cutOf.get(v);
    const inArc = ((c - ka) % m0 + m0) % m0 < ((kb - ka) % m0 + m0) % m0;
    return inArc ? 'V' : 'M';
  };
  // Grat der Ecke b zwischen den Seiten a→b und b→c: bis zur Höhe des Medians w (Treffpunkt der Pfade a, b, c)
  // läuft die Höhenlinie um die Spitze b herum (konvex, Tal); darüber wechselt sie bei w direkt von Ast a zu
  // Ast c, also wie ein Scharnier an w. Kreuzt der Grat die Scharnierlinie von w, wird er dort geteilt.
  const ridge = (P0, P1, e0, e1, a, b, c, kind) => {
    const D = info.dist, eb = s * (D[a][b] + D[b][c] - D[a][c]) / 2;
    if (a === c || e1 <= eb + 1e-9) { add(P0, P1, kind, 'V', 'V'); return; }
    let w = b; for (const [v, x] of pathNodes(info, b, a)) if (Math.abs(s * x - eb) < 1e-9) w = v;
    const mv = deg[w] >= 3 ? hingeMV(w, a, c) : 'V';
    if (e0 >= eb - 1e-9) { add(P0, P1, kind, mv, mv, true); return; }
    const f = (eb - e0) / (e1 - e0), X = [P0[0] + f * (P1[0] - P0[0]), P0[1] + f * (P1[1] - P0[1])];
    add(P0, X, kind, 'V', 'V'); add(X, P1, kind, mv, mv, true);
  };
  const red = (u, v) => s * info.dist[u.leaf][v.leaf] - u.e - v.e;
  const shrink = (poly, depth) => {
    if (depth > 200) throw new Error('Molekül: zu viele Ereignisse');
    // doppelte Punkte entfernen
    poly = poly.filter((v, i) => Math.hypot(v.p[0] - poly[(i + 1) % poly.length].p[0], v.p[1] - poly[(i + 1) % poly.length].p[1]) > 1e-10 || poly.length === 1);
    const n = poly.length;
    if (n <= 2 || Math.abs(polyArea(poly.map(v => v.p))) < 1e-13) {
      // Endlinie eines zur Strecke geschrumpften Moleküls: Richtung ergibt sich aus den Nachbarfalten (Suche)
      for (let i = 0; i + 1 < n; i++) add(poly[i].p, poly[i + 1].p, 'ridge', undefined, 'V');
      return;
    }
    const geo = poly.map((v, i) => {
      const a = poly[(i - 1 + n) % n].p, b = poly[(i + 1) % n].p, p = v.p;
      const u1 = norm([a[0] - p[0], a[1] - p[1]]), u2 = norm([b[0] - p[0], b[1] - p[1]]);
      const cosA = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])), al = Math.acos(cosA);
      let bis = [u1[0] + u2[0], u1[1] + u2[1]];
      if (Math.hypot(...bis) < 1e-9) bis = [-u2[1], u2[0]]; // gestreckter Winkel: Normale nach innen
      bis = norm(bis);
      const sh = Math.sin(al / 2);
      return { w: [bis[0] / sh, bis[1] / sh], c: Math.cos(al / 2) / sh, straight: al > Math.PI - 1e-7 };
    });
    // nächstes Ereignis
    let tC = Infinity;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, den = geo[i].c + geo[j].c, len = dist(poly[i].p, poly[j].p); if (den > 1e-12) tC = Math.min(tC, len / den); }
    let tS = Infinity, split = null;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const t = splitTime(poly[i], poly[j], geo[i], geo[j], red(poly[i], poly[j]));
      if (t < tS - 1e-12) { tS = t; split = [i, j]; }
    }
    const t = Math.min(tC, tS);
    if (!Number.isFinite(t)) throw new Error('Molekül: kein Ereignis');
    const np = poly.map((v, i) => ({ p: [v.p[0] + t * geo[i].w[0], v.p[1] + t * geo[i].w[1]], leaf: v.leaf, e: v.e + t * geo[i].c }));
    if (t > 1e-13) {
      // Ringe (Höhenlinien) in diesem Abschnitt für die Berg/Tal-Bedingung merken
      for (const f of [0.13, 0.31, 0.5, 0.69, 0.87]) rings.push(poly.map((v, i) => [v.p[0] + f * t * geo[i].w[0], v.p[1] + f * t * geo[i].w[1]]));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        ridge(poly[i].p, np[i].p, poly[i].e, np[i].e, poly[(i - 1 + n) % n].leaf, poly[i].leaf, poly[j].leaf, geo[i].straight ? 'ridge0' : 'ridge');
        faces.push({ q: [poly[i].p, poly[j].p, np[j].p, np[i].p], a: poly[i], b: poly[j] });
      }
    }
    if (tS < tC - 1e-9) { // gleichzeitig: erst Seite schrumpfen lassen (Paar wird dadurch benachbart, kein Gusset)
      const [i, j] = split;
      add(np[i].p, np[j].p, 'gusset', 'M', 'M', true);
      shrink(np.slice(i, j + 1), depth + 1);
      shrink([...np.slice(j), ...np.slice(0, i + 1)], depth + 1);
    } else shrink(np, depth + 1);
  };
  shrink(poly0, 0);
  // Scharniere je Seitenfläche
  for (const f of faces) {
    const A = f.a.p, B = f.b.p, Lab = dist(A, B); if (Lab < 1e-12) continue;
    const u = [(B[0] - A[0]) / Lab, (B[1] - A[1]) / Lab], nrm = [-u[1], u[0]];
    for (const [v, x0] of pathNodes(info, f.a.leaf, f.b.leaf)) {
      if (deg[v] < 3) continue;
      const x = s * x0 - f.a.e; if (x <= 1e-10) continue;
      const F = [A[0] + u[0] * x, A[1] + u[1] * x], seg = clipLine(F, nrm, f.q);
      if (seg) { const mv = hingeMV(v, f.a.leaf, f.b.leaf); add(seg[0], seg[1], 'hinge', mv, mv); }
    }
  }
  segs.rings = rings; segs.faces = faces;
  return segs;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const norm = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
// erster Zeitpunkt t ≥ 0, an dem |Pi(t) − Pj(t)| = reduzierter Pfad(t)
function splitTime(vi, vj, gi, gj, Lr) {
  const d = [vj.p[0] - vi.p[0], vj.p[1] - vi.p[1]], dw = [gj.w[0] - gi.w[0], gj.w[1] - gi.w[1]], C = gi.c + gj.c;
  const f = t => Math.hypot(d[0] + t * dw[0], d[1] + t * dw[1]) - (Lr - t * C);
  if (f(0) < 1e-11) return 0;
  const a = dw[0] ** 2 + dw[1] ** 2 - C * C, b = 2 * (d[0] * dw[0] + d[1] * dw[1] + Lr * C), c = d[0] ** 2 + d[1] ** 2 - Lr * Lr;
  const roots = Math.abs(a) < 1e-14 ? [-c / b] : (() => { const D = b * b - 4 * a * c; if (D < 0) return []; const r = Math.sqrt(D); return [(-b - r) / (2 * a), (-b + r) / (2 * a)]; })();
  let best = Infinity;
  for (const t of roots) if (t > 0 && Lr - t * C >= -1e-12 && Math.abs(f(t)) < 1e-9) best = Math.min(best, t);
  return best;
}
// Gerade F + τ·n an konvexem Viereck (gegen Uhrzeigersinn) abschneiden
function clipLine(F, n, q) {
  let lo = -Infinity, hi = Infinity;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], e = [b[0] - a[0], b[1] - a[1]];
    if (Math.hypot(...e) < 1e-13) continue;
    const num = e[0] * (F[1] - a[1]) - e[1] * (F[0] - a[0]), den = e[0] * n[1] - e[1] * n[0]; // links von e: num + τ·den ≥ 0
    if (Math.abs(den) < 1e-14) { if (num < -1e-12) return null; continue; }
    const t = -num / den; if (den > 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
  }
  if (!(hi - lo > 1e-10)) return null;
  return [[F[0] + lo * n[0], F[1] + lo * n[1]], [F[0] + hi * n[0], F[1] + hi * n[1]]];
}
function polyArea(ps) { let A = 0; ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]; A += p[0] * q[1] - q[0] * p[1]; }); return A / 2; }

// Lokal flach faltbar? Sektoren + Zuordnung (±1); Kawasaki wird vorausgesetzt
function flatFoldable(sec, asg) {
  sec = sec.slice(); asg = asg.slice();
  while (sec.length > 2) {
    const n = sec.length; let done = false;
    for (let i = 0; i < n; i++) {
      const p = (i - 1 + n) % n, q = (i + 1) % n;
      if (sec[i] <= sec[p] + 1e-6 && sec[i] <= sec[q] + 1e-6 && asg[i] !== asg[q]) {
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

export function assignMV(fold, { seed = 0 } = {}) {
  let rs = seed * 7919 + 1; const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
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
  verts.forEach(x => x.edges.forEach(e => { dom[e] = fold.fix?.[e] === 'M' ? 1 : fold.fix?.[e] === 'V' ? 2 : 3; }));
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
  const pref = e => (fold.pref?.[e] === 'M' ? 1 : 2);
  // Ring-Bedingung: jede Höhenlinie ist ein flach gefalteter geschlossener Ring → #Tal − #Berg = 2
  const rings = fold.rings || [];
  const ringsOk = d => rings.every(r => { let v = 0, m = 0, u = 0; for (const e of r) { if (d[e] === 1) m++; else if (d[e] === 2) v++; else u++; }
    return [2, -2].some(t => { const a2 = t - v + m + u; return a2 >= 0 && a2 <= 2 * u && a2 % 2 === 0; }); });
  let steps = 0;
  const search = d => {
    if (++steps > 20000) throw new Error('Berg/Tal-Suche zu aufwendig');
    let e = -1;
    for (let i = 0; i < ne; i++) if (d[i] === 3) { e = i; break; }
    if (e < 0) return verts.every(x => x.tab || (Math.abs(x.edges.filter(f => d[f] === 1).length * 2 - x.edges.length) === 2 && flatFoldable(x.sec, x.edges.map(f => (d[f] === 1 ? 1 : -1))))) ? d : null;
    const p0 = seed && fold.kind?.[e] === 'hinge' && rnd() < 0.3 ? 3 - pref(e) : pref(e);
    for (const z of [p0, 3 - p0]) {
      const d2 = d.slice(); d2[e] = z;
      if (propagate(d2, vOf[e].slice()) && ringsOk(d2)) { const r = search(d2); if (r) return r; }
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
// Gerade weiterlaufende Falten gleicher Art (Scharnier über mehrere Stufen des Moleküls, Grat ohne Ereignis)
// zu einer Strecke zusammenfassen: sonst entstehen winzige Kantenstücke, die die Simulation verlangsamen.
// Kreuzungen mit anderen Falten trennt foldFromSegments ohnehin wieder auf.
function mergeCollinear(segs) {
  const key = p => Math.round(p[0] * 1e8) + ',' + Math.round(p[1] * 1e8);
  const out = segs.filter(g => !g.kind), groups = new Map();
  for (const g of segs) if (g.kind) { const k = g.kind + '|' + g.fix + '|' + g.pref + '|' + g.soft; if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ ...g }); }
  for (const list of groups.values()) {
    let changed = true;
    while (changed) {
      changed = false;
      const at = new Map();
      list.forEach((g, i) => { if (!g) return; for (const p of [g.a, g.b]) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
      for (const [k, ids] of at) {
        if (ids.length !== 2) continue;
        const [g, h] = ids.map(i => list[i]);
        if (!g || !h) continue;
        const pg = key(g.a) === k ? g.b : g.a, ph = key(h.a) === k ? h.b : h.a, m = key(g.a) === k ? g.a : g.b;
        const cr = (pg[0] - m[0]) * (ph[1] - m[1]) - (pg[1] - m[1]) * (ph[0] - m[0]);
        const dot = (pg[0] - m[0]) * (ph[0] - m[0]) + (pg[1] - m[1]) * (ph[1] - m[1]);
        if (Math.abs(cr) > 1e-12 * (1 + Math.hypot(pg[0] - m[0], pg[1] - m[1]) * Math.hypot(ph[0] - m[0], ph[1] - m[1]) * 1e6) || dot >= 0) continue;
        list[ids[0]] = { ...g, a: pg, b: ph }; list[ids[1]] = null; changed = true;
      }
    }
    out.push(...list.filter(Boolean));
  }
  out.rings = segs.rings; out.faces = segs.faces;
  return out;
}

export function treeMakerCP(tree, opts = {}) {
  if (opts.layout) return buildCP(opts.layout, opts);
  // Rückfall: scheitert das Muster (Geometrie oder Berg/Tal), weitere Layouts mit anderem Packing-Startwert probieren
  // Zuletzt Zusatzklappen auch frei auf dem Pfad ansetzen (Körper dann evtl. im Zickzack, siehe layout)
  let err;
  const runs = [];
  for (let k = 0; k < (opts.tries ?? 4); k++) runs.push({ seed: 7 + 101 * k });
  if (opts.nodeStubs !== false) runs.push({ seed: 7, nodeStubs: false }, { seed: 108, nodeStubs: false });
  for (const r of runs) {
    try {
      const g = buildCP(layout(tree, { ...opts, ...r }), { ...opts, lenient: false });
      if (checkFoldability(g.fold).ok) return g;
      err = new Error('Muster nicht flach faltbar');
    } catch (e) { err = e; }
  }
  if (opts.lenient) return buildCP(layout(tree, { ...opts, seed: 7 }), opts);
  throw err;
}
function buildCP(L, opts) {
  L.cuts = opts.cuts;
  const segs = mergeCollinear(moleculeSegments(L));
  const fold = foldFromSegments(segs, { title: opts.title || 'Baum-Methode' });
  // Kantenart (Grat/Scharnier/Achse) je FOLD-Kante über Mittelpunkt bestimmen
  fold.kind = fold.edges_vertices.map(([a, b]) => {
    const m = [(fold.vertices_coords[a][0] + fold.vertices_coords[b][0]) / 2, (fold.vertices_coords[a][1] + fold.vertices_coords[b][1]) / 2];
    const sg = segs.find(sg => sg.kind && segDist(m, sg.a, sg.b) < 1e-7);
    return sg || {};
  });
  fold.fix = fold.kind.map(k => k.fix); fold.pref = fold.kind.map(k => k.pref);
  const soft = fold.kind.map(k => k.soft); fold.kind = fold.kind.map(k => k.kind || 'border');
  // Berg/Tal: feste Zuordnung aus der Schichtung; passt sie an einem Knoten nicht, zuerst nur die unsicheren
  // Falten (Gussets, Grate über dem Median) freigeben, zuletzt alles (Suche mit Höhenlinien-Ringen).
  const fix0 = fold.fix.slice();
  let mvStage = -1;
  for (const stage of [0, 1]) {
    fold.fix = fix0.map((f, e) => (stage === 0 || !soft[e] ? f : undefined));
    try { assignMV(fold); mvStage = stage; break; } catch { /* nächste Stufe */ }
  }
  if (mvStage < 0) {
    mvStage = 2;
    const V = fold.vertices_coords;
    fold.fix = fold.kind.map(() => undefined);
    fold.rings = segs.rings.map(r => {
      const set = new Set();
      r.forEach((a, i) => { const b = r[(i + 1) % r.length];
        fold.edges_vertices.forEach(([u, w], e) => { if (fold.edges_assignment[e] === 'B') return;
          if (segCross(a, b, V[u], V[w]) || segDist(a, V[u], V[w]) < 1e-9) set.add(e); }); }); // Ringecken liegen auf Graten
      return [...set];
    }).filter((x, i, all) => x.length && all.findIndex(y => y.join() === x.join()) === i);
    try { assignMV(fold, { seed: opts.mvSeed || 0 }); } catch (e) { if (!opts.lenient) throw e; fold.mvError = e.message; }
    delete fold.rings;
  }
  fold.vertices_coords = fold.vertices_coords.map(([x, y]) => [x - 0.5, y - 0.5]); // App-Konvention: Papier −0,5…0,5
  const kind = fold.kind; delete fold.kind; delete fold.fix; delete fold.pref;
  return { fold, layout: L, kind, mvStage, faces: segs.faces };
}
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
