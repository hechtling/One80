// A2 – Ausformen für CPs der Baum-Methode (treemaker.js): aus der Grundform ein Tier in 3D
//
// Wie in shape.js (M7) Starrkörper-Faltung statt Feder-Simulation. Die Grundform faltet exakt flach
// (Spiegelung je Fläche); jede Fläche gehört über die Molekül-Seitenflächen zu einem Baumpunkt und damit
// zu einer Klappe (Blatt bis Verzweigung) oder zum Körper. In der flachen Grundform liegen alle Spitzen
// auf der Achse (h = 0), jede Klappe zeigt längs der Achse und hängt am Scharnier x = x_Knoten.
//   1. Verdünnen  – ganze Grundform ziehharmonikaartig auf die Streifenhöhe w falten (alle Lagen
//                   zusammen ⇒ immer gültig; die neuen Falten sind Höhenlinien des Moleküls)
//   2. Ausrichten – je Klappe Umstülpen: Spiegelung an einer Geraden kurz hinter dem Scharnier, die
//                   den ganzen Streifen kreuzt (Beine nach unten, Kopf/Schwanz/Flügel/Fühler nach oben)
//   3. Spreizen   – linke/rechte Beine und Flügel um ihre Umstülp-Gerade aus der Ebene drehen
// Jede Bewegung dreht eine Flächengruppe um eine Gerade, auf der alle mit dem Rest geteilten Punkte
// liegen ⇒ keine Dehnung. Neue Falzlinien kommen in den CP (Berg/Tal aus der Drehrichtung), der
// erweiterte CP wird mit check.js geprüft. Lokale Koordinaten: x = Achse (vorn +), h = Höhe;
// 3D: x, z = h (oben), y = seitlich (+y = links).

import { foldFromSegments } from './fold.js';
import { checkFoldability } from './check.js';
import { flapsOf } from './treemaker.js';
import { ap, mul, det, reflect, norm, rotate, to3, flatMaps, centroid, onSeg, inPoly, interiorPoint } from './shape.js';

const DEG = Math.PI / 180;
export const TREE_SHAPE_STEPS = [
  { name: 'Klappen verdünnen', hint: 'Grundform ziehharmonikaartig auf schmale Höhe falten (alle Lagen zusammen)' },
  { name: 'Klappen ausrichten', hint: 'Beine nach unten, Kopf, Schwanz, Flügel und Fühler nach oben umstülpen' },
  { name: 'Spreizen', hint: 'Linke und rechte Beine bzw. Flügel auseinanderziehen' },
];

// Rolle einer Klappe aus dem Namen der Spitze; Zielrichtung (Grad, 0 = vorn, 90 = oben) und Spreizung
const ROLES = [
  { re: /Stub/, role: 'stub' },
  { re: /Kopf|Schnabel/, role: 'head', dir: 65, spread: 0 },
  { re: /Hinterleib/, role: 'tail', dir: 175, spread: 0 },
  { re: /Schwanz/, role: 'tail', dir: 135, spread: 0 },
  { re: /Flügel/, role: 'wing', dir: 95, spread: 50 },
  { re: /Ohr|Fühler/, role: 'feeler', dir: 75, spread: 25 },
  { re: /bein|Bein/, role: 'leg', dir: -90, spread: 18 },
];
function roleOf(name) {
  for (const r of ROLES) if (r.re.test(name)) return { ...r };
  return { role: 'leg', dir: -90, spread: 18 }; // freie Bäume: Spitzen als Beine
}

// g: Ergebnis von treeMakerCP (fold, layout, faces). opts: { spread: Faktor für die Spreizung }
// Treffen sich neue und alte Falten fast in einem Punkt, stimmt Kawasaki dort nur bis auf Rundungsfehler;
// dann mit etwas anderer Streifenhöhe neu ausformen (die Linien liegen danach woanders).
export function buildTreeShaping(g, opts = {}) {
  let sh;
  for (let k = 0; k < 6; k++) {
    sh = shapeOnce(g, { ...opts, wScale: (opts.wScale ?? 1) * (1 - 0.017 * k) });
    if (sh.check.ok) return sh;
  }
  return sh;
}

function shapeOnce(g, opts) {
  const base = g.fold, L = g.layout, { info, W, s } = L, D = info.dist;
  const V0 = base.vertices_coords;
  if (!g.faces?.length) throw new Error('Ausformen: Muster ohne Moleküldaten');

  // ---------- flache Grundform und Achsen-Rahmen ----------
  const M = flatMaps(base);
  const img = V0.map(() => null);
  base.faces_vertices.forEach((fv, fi) => fv.forEach(v => { img[v] ??= ap(M[fi], V0[v]); }));
  const bnd = new Set();
  base.edges_vertices.forEach(([a, b], i) => { if (base.edges_assignment[i] === 'B') { bnd.add(a); bnd.add(b); } });
  const bp = [...bnd].map(v => img[v]);
  const c0 = bp.reduce((c, p) => [c[0] + p[0] / bp.length, c[1] + p[1] / bp.length], [0, 0]);
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of bp) { const dx = p[0] - c0[0], dy = p[1] - c0[1]; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let es = [Math.cos(ang), Math.sin(ang)], eh = [-es[1], es[0]];
  const hOf = p => (p[0] - c0[0]) * eh[0] + (p[1] - c0[1]) * eh[1];
  if (img.reduce((m, p) => m + (p ? hOf(p) : 0), 0) < 0) eh = [-eh[0], -eh[1]];

  // ---------- Flächen → Baumpunkt → Klappe ----------
  const flaps = flapsOf(W, info).map(f => {
    const name = W.nodes[f.leaf].name || '', stub = !!W.nodes[f.leaf].stub;
    return { ...f, name, ...(stub ? { role: 'stub' } : roleOf(name)) };
  });
  // Molekül-Seitenflächen liegen in Papierkoordinaten 0…1, der CP in −0,5…0,5
  const mFaces = g.faces.map(f => ({ ...f, q: f.q.map(p => [p[0] - 0.5, p[1] - 0.5]) }));
  const treePoint = p => {
    let best = null, bd = Infinity;
    for (const f of mFaces) {
      const dd = inPoly(p, f.q) ? 0 : Math.min(...f.q.map((a, i) => segDist(p, a, f.q[(i + 1) % f.q.length])));
      if (dd < bd) { bd = dd; best = f; if (!dd) break; }
    }
    const A = [best.a.p[0] - 0.5, best.a.p[1] - 0.5], B = [best.b.p[0] - 0.5, best.b.p[1] - 0.5];
    const u = norm([B[0] - A[0], B[1] - A[1]]);
    return { a: best.a.leaf, b: best.b.leaf, x: ((p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1] + best.a.e) / s };
  };
  // Abstand Baumpunkt (Pfad a→b, x von a) zu Knoten w
  const dTo = ({ a, b, x }, w) => { const m = (D[a][b] + D[a][w] - D[b][w]) / 2; return (D[a][w] + D[b][w] - D[a][b]) / 2 + Math.abs(x - m); };
  const flapOf = tp => {
    for (let i = 0; i < flaps.length; i++) {
      const f = flaps[i], dl = dTo(tp, f.leaf), dv = dTo(tp, f.hub);
      if (dl < f.length - 1e-9 && Math.abs(dl + dv - f.length) < 1e-7) return i;
    }
    return -1;
  };
  const faceInfo = base.faces_vertices.map((fv, fi) => {
    const poly = fv.map(v => V0[v]), p = interiorPoint(poly), tp = treePoint(p);
    const q = ap(M[fi], p);
    return { poly, flap: flapOf(tp), tp, x: (q[0] - c0[0]) * es[0] + (q[1] - c0[1]) * es[1] };
  });

  // Lage der Klappen längs der Achse: Spitze x_tip, Richtung σ (Scharnier → Spitze), Scharnier x_hub
  const xOf = p => (p[0] - c0[0]) * es[0] + (p[1] - c0[1]) * es[1];
  for (const [i, f] of flaps.entries()) {
    const lp = L.P.get(f.leaf), tip = [lp[0] - 0.5, lp[1] - 0.5];
    const vi = V0.findIndex(v => Math.hypot(v[0] - tip[0], v[1] - tip[1]) < 1e-7);
    f.xTip = xOf(img[vi]);
    const fc = faceInfo.find(fi => fi.flap === i);
    f.sigma = fc && fc.x < f.xTip ? 1 : -1; // Spitze liegt vorn (σ = +1) oder hinten
    f.xHub = f.xTip - f.sigma * s * f.length;
  }
  // Lage eines Baumknotens auf der Achse: von einer Spitze aus den Pfad entlang; in der Grundform kehrt
  // die Richtung an jedem Verzweigungsknoten um (alle Äste eines Knotens liegen auf derselben Seite)
  const realFlap = flaps.find(f => f.role !== 'stub') || flaps[0];
  const nodeX = v => {
    const f = realFlap;
    let cur = f.leaf, x = f.xTip, dir = -f.sigma;
    while (cur !== v) {
      const nx = info.prev[v][cur], e = W.edges.find(e => (e.a === cur && e.b === nx) || (e.b === cur && e.a === nx));
      x += dir * s * e.length;
      cur = nx;
      if (cur !== v && info.adj[cur].length >= 3) dir = -dir;
    }
    return x;
  };
  // vorn = Seite von Kopf/Fühlern gegenüber Schwanz/Hinterleib. Maßgeblich ist, wo der Kopf-Ast am Körper
  // hängt (z. B. Schulter), nicht das Kopf-Scharnier: ein langer Hals liegt in der Grundform über dem Körper
  // nach hinten, sein Ende kann hinter der Hüfte liegen.
  // Ohne Schwanz (z. B. Vogel mit Schwanz 0) gilt der Wurzelknoten des Baums (Hüfte) als hinten.
  const tailF = flaps.find(f => f.role === 'tail'), heads = flaps.filter(f => f.role === 'head' || f.role === 'feeler');
  const backN = tailF ? tailF.hub : 0;
  const anchor = f => {
    const root = backN;
    for (let v = info.prev[root][f.hub]; v >= 0 && v !== root; v = info.prev[root][v]) if (info.adj[v].length >= 3) return v;
    return f.hub;
  };
  const xf = heads.length && heads.some(f => anchor(f) !== backN) ? heads.reduce((m, f) => m + nodeX(anchor(f)), 0) / heads.length : null;
  const xb = xf !== null ? nodeX(backN) : null;
  if (xf !== null && xb !== null && xf < xb) {
    es = [-es[0], -es[1]];
    for (const f of flaps) { f.xTip = -f.xTip; f.xHub = -f.xHub; f.sigma = -f.sigma; }
    faceInfo.forEach(fi => { fi.x = -fi.x; });
  }
  const frame = [es[0], es[1], eh[0], eh[1], -(es[0] * c0[0] + es[1] * c0[1]), -(eh[0] * c0[0] + eh[1] * c0[1])];

  // Beine: hinten etwas nach hinten, vorn etwas nach vorn (steht stabiler, liest sich als Tier)
  const legHubs = flaps.filter(f => f.role === 'leg').map(f => f.xHub);
  if (legHubs.length) {
    const xc = (Math.min(...legHubs) + Math.max(...legHubs)) / 2, span = Math.max(...legHubs) - xc;
    for (const f of flaps) if (f.role === 'leg' && span > 1e-6) f.dir = -90 - 15 * (xc - f.xHub) / span;
  }
  // links/rechts: aus dem Namen, sonst abwechselnd je Rolle
  const alt = {};
  for (const f of flaps) {
    f.side = /links/.test(f.name) ? 1 : /rechts/.test(f.name) ? -1 : (alt[f.role] = -(alt[f.role] || -1));
  }

  // ---------- Streifenhöhe w ----------
  const Hmax = Math.max(...img.filter(Boolean).map(p => (p[0] - c0[0]) * eh[0] + (p[1] - c0[1]) * eh[1]));
  const core = flaps.filter(f => f.role !== 'stub' && f.role !== 'feeler').map(f => f.length * s);
  // höchstens ~9 Falten: sehr kurze Klappen bestimmen w nicht (sie bleiben dann längs der Achse liegen)
  let w = Math.min(Hmax / 2, Math.max(Hmax / 10, (opts.thin ?? 0.35) * Math.min(...(core.length ? core : [Hmax]))));
  // keine Faltlinie durch einen bestehenden Punkt (sonst Knoten mit vielen Falten): w leicht verschieben
  const hv = img.filter(Boolean).map(p => (p[0] - c0[0]) * eh[0] + (p[1] - c0[1]) * eh[1]);
  w *= opts.wScale ?? 1;
  for (let k = 0; k < 40; k++) {
    const nFold = Math.ceil(Hmax / w - 1e-9) - 1;
    const bad = hv.some(h => { for (let j = 1; j <= nFold; j++) if (Math.abs(h - j * w) < 2e-4) return true; return false; });
    if (!bad) break;
    w *= 0.997;
  }
  const nFold = Math.max(0, Math.ceil(Hmax / w - 1e-9) - 1);

  // ---------- Stücke (Teilflächen) mit Abbildung CP → flache Lage ----------
  let pieces = base.faces_vertices.map((fv, fi) => ({
    poly: faceInfo[fi].poly, A: mul(frame, M[fi]), flap: faceInfo[fi].flap, tp: faceInfo[fi].tp, hist: {}, member: {},
  }));
  const newSegs = [];
  // Gerade durch P mit Richtung Dd (flach); Stücke der Auswahl auf der Seite von distalPt werden Mitglied
  function flatOp(key, P, Dd, select, distalPt, alpha) {
    Dd = norm(Dd);
    const N = [-Dd[1], Dd[0]], sd = p => (p[0] - P[0]) * N[0] + (p[1] - P[1]) * N[1];
    const sgn = sd(distalPt) > 0 ? 1 : -1, eps = 1e-9;
    const out = [];
    for (const pc of pieces) {
      if (!select(pc)) { out.push(pc); continue; }
      const d = pc.poly.map(p => sgn * sd(ap(pc.A, p)));
      if (d.some(x => x > eps) && d.some(x => x < -eps)) {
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
        if (cut.length !== 2) throw new Error('Ausformen: Fläche nicht konvex');
        const front = det(pc.A) > 0 ? -1 : 1;
        const D3 = to3(Dd), n3 = to3([sgn * N[0], sgn * N[1]]);
        const vy = D3[2] * n3[0] - D3[0] * n3[2];
        newSegs.push({ a: cut[0], b: cut[1], assignment: vy * front * alpha > 0 ? 'V' : 'M', foldAngle: 0, key });
        out.push({ ...pc, poly: pos, hist: { ...pc.hist }, member: { ...pc.member } }, { ...pc, poly: neg, hist: { ...pc.hist }, member: { ...pc.member } });
      } else out.push(pc);
    }
    pieces = out;
    for (const pc of pieces) {
      if (!select(pc)) continue;
      if (sgn * sd(ap(pc.A, centroid(pc.poly))) > eps) pc.member[key] = { P, D: Dd, alpha };
    }
  }
  const snapshot = k => pieces.forEach(pc => { pc.hist[k] = pc.A; });
  const applyFlat = key => pieces.forEach(pc => { const m = pc.member[key]; if (m) pc.A = mul(reflect(m.P, m.D), pc.A); });

  // 1. Verdünnen: abwechselnd an h = w (alles darüber) und h = 0 (alles darunter) falten
  for (let j = 0; j < nFold; j++) {
    snapshot('z' + j);
    const top = j % 2 === 0;
    flatOp('z' + j, [0, top ? w : 0], [1, 0], () => true, [0, top ? w + 1 : -1], top ? 180 : -180);
    applyFlat('z' + j);
  }
  snapshot('r');

  // 2. Umstülpen: im Klappen-Rahmen (x' = σ(x − x_hub), Klappe zeigt nach +x') eine Gerade unter dem
  //    Winkel θ/2 durch (δ, 0) (nach oben) bzw. (δ, w) (nach unten); θ = 180° ⇒ senkrechte Gerade
  //    (Klappe zeigt danach in die Gegenrichtung). Alle Linien liegen im Streifen 0 ≤ h ≤ w.
  const spreadK = opts.spread ?? 1, ops = [];
  function revFold(key, { xHub, sigma, len, dir, side = 1, spread = 0 }, select, idx) {
    // Eckpunkte der betroffenen Lagen (flach): die Gerade soll keinem davon zu nahe kommen
    const pts = pieces.filter(select).flatMap(pc => pc.poly.map(p => ap(pc.A, p)));
    let delta = 0.08 * len + 1e-4 * (idx + 1);
    for (let k = 0; k < 60; k++) {
      const g = lineOf(delta);
      if (!g || pts.every(p => Math.abs((p[0] - g.P[0]) * g.D[1] - (p[1] - g.P[1]) * g.D[0]) > 1.5e-3)) break;
      delta *= 1.013;
    }
    const g = lineOf(delta);
    if (!g) return null;
    const { P, D, al } = g;
    spread *= spreadK;
    let sg = 1; // Drehsinn so, dass die Spreizung zur richtigen Seite zeigt
    if (spread) {
      const probe = a => rotate(to3([xHub + sigma * len * 0.9, w / 2]), to3(P), to3(D), a * DEG)[1];
      sg = Math.sign(probe(180 - spread)) === side ? 1 : -1;
    }
    const op = { key, P, D, sg, spread, turn: 2 * al };
    flatOp(key, P, D, select, [xHub + sigma * len, 0], 180 * sg);
    applyFlat(key);
    ops.push(op);
    return op;
    function lineOf(delta) {
      const T = [sigma * Math.cos(dir * DEG), Math.sin(dir * DEG)];
      const th = Math.atan2(T[1], T[0]);                      // Zielwinkel im Klappen-Rahmen
      if (Math.abs(th) < 10 * DEG) return null;               // zeigt schon richtig
      const al = bestAngle(th, delta);
      if (al === null) return null;                           // Klappe zu kurz zum Umstülpen
      const Pl = [delta, al > 0 ? 0 : w], Dl = [Math.cos(al), Math.sin(al)];
      return { P: [xHub + sigma * Pl[0], Pl[1]], D: norm([sigma * Dl[0], Dl[1]]), al };
    }
    // Winkel der Geraden im Klappen-Rahmen. Normal θ/2 (Spitze zeigt genau in Zielrichtung); die Gerade
    // muss den Streifen dann innerhalb von 70 % der Klappe kreuzen, sonst steiler. Bei kurzen Klappen
    // (Länge nur wenig über w) reicht die Spitze so kaum in Zielrichtung: dann die Gerade wählen, mit der
    // die Spitze am weitesten in Zielrichtung reicht (Kreuzung bis 95 % der Klappe, Richtung ±45°).
    function bestAngle(th, delta) {
      const sgA = Math.sign(th), Tt = [Math.cos(th), Math.sin(th)];
      const reach = al => { // Spitze (len, 0) an der Geraden gespiegelt, Anteil in Zielrichtung
        const P0 = [delta, al > 0 ? 0 : w], D0 = [Math.cos(al), Math.sin(al)];
        const vx = len - P0[0], vy = -P0[1], dd = vx * D0[0] + vy * D0[1];
        const q = [P0[0] + 2 * dd * D0[0] - vx, P0[1] + 2 * dd * D0[1] - vy];
        return q[0] * Tt[0] + q[1] * Tt[1];
      };
      const minA = Math.atan2(w, Math.max(1e-6, 0.7 * len - delta));
      let al = minA <= 80 * DEG ? (Math.abs(th / 2) < minA ? sgA * minA : th / 2) : null;
      if (al !== null && reach(al) >= 0.6 * len) return al;
      let best = al, br = al === null ? 0.3 * len : reach(al);
      const lo = Math.atan2(w, Math.max(1e-6, 0.95 * len - delta));
      for (let k = 0; k <= 60; k++) {
        const a = sgA * (lo + (85 * DEG - lo) * k / 60);
        if (Math.abs(2 * a - th) > 45 * DEG) continue;
        const r = reach(a);
        if (r > br + 1e-9) { br = r; best = a; }
      }
      return best;
    }
  }
  const done = new Set();
  // Hals lang genug, um als Ganzes umgestülpt zu werden? (Gerade höchstens 60° steil innerhalb von 70 %;
  // sonst wird der Kopf direkt umgestülpt, der kurze Hals bleibt Teil des Körpers)
  const canRev = len => len > 0 && Math.atan2(w, 0.62 * len) <= 60 * DEG;
  // Kopf am Ende eines Halses (innere Kante, z. B. Schulter → Hals → Kopf): der Hals liegt in der Grundform
  // nach hinten über dem Körper (an jedem Verzweigungsknoten zeigen alle Äste in dieselbe Richtung).
  // Erst Kopf/Ohren am Halsende nach außen umstülpen, dann den ganzen Hals an seinem Ansatz nach vorn-oben.
  const headF = flaps.find(f => f.role === 'head');
  const rootN = flaps.find(f => f.role === 'tail')?.hub ?? 0;
  if (headF && headF.hub !== rootN) {
    let b = info.prev[rootN][headF.hub];
    while (b >= 0 && b !== rootN && info.adj[b].length < 3) b = info.prev[rootN][b];
    const h = headF.hub, inGroup = tp => tp && dTo(tp, b) > 1e-9 && dTo(tp, h) < dTo(tp, b) + D[b][h] - 1e-9;
    const group = flaps.filter(f => f.role !== 'stub' && inGroup({ a: f.leaf, b: f.leaf, x: 0 }));
    const xb = nodeX(b);
    const neckLen = b >= 0 ? s * D[b][h] : 0;
    const sigN = Math.sign(nodeX(h) - xb);
    if (b >= 0 && b !== rootN && canRev(neckLen) && group.length && group.every(f => f.hub === h && (f.role === 'head' || f.role === 'feeler')) && Math.abs(Math.abs(xb - nodeX(h)) - s * D[b][h]) < 1e-6) {
      group.forEach(f => {
        const i = flaps.indexOf(f);
        const op = revFold('h' + i, { xHub: f.xHub, sigma: f.sigma, len: f.length * s, dir: f.sigma > 0 ? 180 : 0 }, pc => pc.flap === i, i);
        if (op) op.phase = 0;
        done.add(i);
      });
      revFold('neck', { xHub: xb, sigma: sigN, len: neckLen, dir: 60 }, pc => inGroup(pc.tp), flaps.length);
    }
  }
  for (const [i, f] of flaps.entries()) {
    if (f.role === 'stub' || f.dir === undefined || done.has(i)) continue;
    const op = revFold('f' + i, { xHub: f.xHub, sigma: f.sigma, len: f.length * s, dir: f.dir, side: f.side, spread: f.spread || 0 }, pc => pc.flap === i, i);
    if (op) f.turn = op.turn;
  }

  // ---------- erweiterter CP ----------
  const segs = [];
  base.edges_vertices.forEach(([a, b], i) => segs.push({ a: V0[a], b: V0[b], assignment: base.edges_assignment[i] }));
  segs.push(...newSegs);
  const fold = foldFromSegments(segs, { title: (base.frame_title || 'Baum-Methode') + ' (ausgeformt)' });
  fold.edges_foldAngle = fold.edges_vertices.map(([a, b], i) => {
    const asg = fold.edges_assignment[i];
    if (asg !== 'M' && asg !== 'V') return 0;
    const m = [(fold.vertices_coords[a][0] + fold.vertices_coords[b][0]) / 2, (fold.vertices_coords[a][1] + fold.vertices_coords[b][1]) / 2];
    return newSegs.some(sg => onSeg(m, sg.a, sg.b)) ? 0 : asg === 'M' ? -180 : 180;
  });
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
  // Nullpunkt längs der Achse: Mitte des Körpers (vorn/hinten des Tieres), ohne Körperflächen Mitte von allem
  const bodyP = pieces.filter(pc => pc.flap < 0);
  const fin = (bodyP.length ? bodyP : pieces).map(pc => pc.poly.map(p => ap(pc.hist.r, p))).flat();
  const xMid = (Math.min(...fin.map(p => p[0])) + Math.max(...fin.map(p => p[0]))) / 2;
  function place(pc, p, k, t) {
    if (k === 0) {
      if (!nFold) return to3(ap(pc.hist.r, p));
      const u = Math.min(nFold - 1e-9, t * nFold), j = Math.floor(u), f = u - j;
      let q = to3(ap(pc.hist['z' + j], p));
      const m = pc.member['z' + j];
      if (m) q = rotate(q, to3(m.P), to3(m.D), m.alpha * f * DEG);
      return q;
    }
    // Umstülpen in der Reihenfolge der flachen Schritte (spätere Geraden liegen in unbewegten Teilen)
    let q = to3(ap(pc.hist.r, p));
    // Kopf/Ohren am Halsende (phase 0) zuerst, danach Hals und alle übrigen Klappen
    const two = ops.some(op => op.phase === 0), cl = x => Math.max(0, Math.min(1, x));
    for (const op of ops) {
      if (!pc.member[op.key]) continue;
      const tt = !two ? t : op.phase === 0 ? cl(2 * t) : cl(2 * t - 1);
      const a = k === 1 ? 180 * tt : 180 - op.spread * (k === 2 ? t : 1);
      q = rotate(q, to3(op.P), to3(op.D), op.sg * a * DEG);
    }
    return q;
  }
  function pose(k, t) {
    const pos = new Float64Array(V.length * 3);
    V.forEach((p, i) => {
      const q = place(vPiece[i], p, k, t);
      pos[3 * i] = q[0] - xMid; pos[3 * i + 1] = q[1]; pos[3 * i + 2] = q[2];
    });
    return pos;
  }
  const region = V.map((_, i) => { const fl = vPiece[i].flap; return fl < 0 ? 'body' : flaps[fl].role; });
  const tips = flaps.map(f => {
    const lp = L.P.get(f.leaf), tip = [lp[0] - 0.5, lp[1] - 0.5];
    return { name: f.name, role: f.role, side: f.side, v: V.findIndex(v => Math.hypot(v[0] - tip[0], v[1] - tip[1]) < 1e-7) };
  });
  // 3D-Lage eines Baumknotens (Mittel der CP-Punkte, deren Baumpunkt der Knoten ist), z. B. Hüfte/Schulter
  const nodeVerts = new Map();
  function nodePos(node, k, t) {
    if (!nodeVerts.has(node)) nodeVerts.set(node, V.map((p, i) => (dTo(treePoint(p), node) < 1e-6 ? i : -1)).filter(i => i >= 0));
    const vs = nodeVerts.get(node);
    if (!vs.length) return null;
    const P = pose(k, t), c = [0, 0, 0];
    for (const i of vs) for (let d = 0; d < 3; d++) c[d] += P[3 * i + d] / vs.length;
    return c;
  }
  return { ops, newSegs, fold, check: checkFoldability(fold), steps: TREE_SHAPE_STEPS, pose, region, tips, flaps, w, nFold, xMid, nodePos, scale: s };
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
