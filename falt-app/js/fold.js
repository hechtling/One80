// Datenmodell auf Basis des FOLD-Formats (https://github.com/edemaine/fold)
// Ein Muster (Crease Pattern) besteht aus:
//   vertices_coords  [[x,y], ...]          Punkte in der Papierebene
//   edges_vertices   [[a,b], ...]          Kanten zwischen Punkten
//   edges_assignment ['B'|'M'|'V'|'F'|'U'] Rand / Berg / Tal / flach / unbekannt
//   edges_foldAngle  [Grad, ...]           Ziel-Faltwinkel (Tal +, Berg -)
//   faces_vertices   [[a,b,c,...], ...]    Flächen, gegen den Uhrzeigersinn

const FULL = { M: -180, V: 180, F: 0, B: 0, U: 0, C: 0 };

export function defaultAngle(assignment) {
  return FULL[assignment] ?? 0;
}

// ---------- Aufbau aus Strecken (gemeinsamer Weg für SVG, Vorlagen, Editor) ----------

// segs: [{a:[x,y], b:[x,y], assignment, foldAngle?}]
export function foldFromSegments(segs, { title = '' } = {}) {
  const pts = [];
  for (const s of segs) pts.push(s.a, s.b);
  const size = bboxSize(pts) || 1;
  const eps = size * 1e-7;

  // 1) Alle Schnittpunkte als Teilungsparameter je Strecke sammeln
  const cuts = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const hit = intersect(segs[i], segs[j], eps);
      if (!hit) continue;
      for (const [k, t] of hit) cuts[k === 0 ? i : j].push(t);
    }
  }

  // 2) Punkte zusammenführen (Raster-Hash mit Toleranz)
  const verts = [];
  const grid = new Map();
  const tol = size * 1e-6;
  const key = (x, y) => `${Math.round(x / tol)},${Math.round(y / tol)}`;
  function vid(x, y) {
    const gx = Math.round(x / tol), gy = Math.round(y / tol);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const id = grid.get(`${gx + dx},${gy + dy}`);
      if (id !== undefined) return id;
    }
    verts.push([x, y]);
    grid.set(key(x, y), verts.length - 1);
    return verts.length - 1;
  }

  // 3) Kanten erzeugen, Doppelte entfernen (echte Falz schlägt Rand/Flach)
  const rank = { M: 3, V: 3, F: 1, U: 0, B: 2, C: 2 };
  const edgeMap = new Map();
  segs.forEach((s, i) => {
    const ts = [...new Set(cuts[i].map(t => Math.round(t * 1e9) / 1e9))].sort((p, q) => p - q);
    let prev = null;
    for (const t of ts) {
      const id = vid(s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t);
      if (prev !== null && prev !== id) {
        const k = prev < id ? `${prev}_${id}` : `${id}_${prev}`;
        const old = edgeMap.get(k);
        const asg = s.assignment || 'U';
        if (!old || rank[asg] > rank[old.assignment]) {
          edgeMap.set(k, { v: [prev, id], assignment: asg, foldAngle: s.foldAngle ?? defaultAngle(asg) });
        }
      }
      prev = id;
    }
  });

  const edges = [...edgeMap.values()];
  const fold = {
    file_spec: 1.1,
    file_creator: 'Falt-App',
    frame_title: title,
    frame_classes: ['creasePattern'],
    vertices_coords: verts,
    edges_vertices: edges.map(e => e.v),
    edges_assignment: edges.map(e => e.assignment),
    edges_foldAngle: edges.map(e => e.foldAngle),
  };
  fold.faces_vertices = computeFaces(fold);
  markBoundary(fold);
  return fold;
}

function bboxSize(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return Math.max(x1 - x0, y1 - y0);
}

// Schnitt zweier Strecken -> [[0,t_i],[1,t_j]] oder null; auch kollineare Überlappung
function intersect(s, u, eps) {
  const [ax, ay] = s.a, [bx, by] = s.b, [cx, cy] = u.a, [dx, dy] = u.b;
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  const lr = Math.hypot(rx, ry), ls = Math.hypot(sx, sy);
  if (Math.abs(den) < eps * (lr + ls)) {
    // parallel: kollinear?
    const cross = (cx - ax) * ry - (cy - ay) * rx;
    if (Math.abs(cross) > eps * lr) return null;
    const out = [];
    const proj = (px, py, ox, oy, vx, vy, l2) => ((px - ox) * vx + (py - oy) * vy) / l2;
    for (const [px, py] of [u.a, u.b]) {
      const t = proj(px, py, ax, ay, rx, ry, lr * lr);
      if (t > 0 && t < 1) out.push([0, t]);
    }
    for (const [px, py] of [s.a, s.b]) {
      const t = proj(px, py, cx, cy, sx, sy, ls * ls);
      if (t > 0 && t < 1) out.push([1, t]);
    }
    return out.length ? out : null;
  }
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const v = ((cx - ax) * ry - (cy - ay) * rx) / den;
  const et = eps / lr, ev = eps / ls;
  if (t < -et || t > 1 + et || v < -ev || v > 1 + ev) return null;
  return [[0, Math.min(1, Math.max(0, t))], [1, Math.min(1, Math.max(0, v))]];
}

// ---------- Flächen aus dem planaren Graphen ----------

export function computeFaces(fold) {
  const V = fold.vertices_coords;
  const nb = V.map(() => []);
  fold.edges_vertices.forEach(([a, b]) => { nb[a].push(b); nb[b].push(a); });
  const ang = (a, b) => Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]);
  nb.forEach((list, a) => list.sort((p, q) => ang(a, p) - ang(a, q)));

  const used = new Set();
  const faces = [];
  for (let a = 0; a < V.length; a++) {
    for (const b of nb[a]) {
      if (used.has(`${a}_${b}`)) continue;
      const face = [];
      let u = a, v = b, guard = 0;
      while (!used.has(`${u}_${v}`) && guard++ < 10000) {
        used.add(`${u}_${v}`);
        face.push(u);
        // an v: nächster Nachbar im Uhrzeigersinn von u aus -> Fläche links (CCW)
        const list = nb[v];
        const i = list.indexOf(u);
        const w = list[(i - 1 + list.length) % list.length];
        u = v; v = w;
      }
      if (face.length >= 3 && signedArea(V, face) > 1e-12 * bboxSize(V) ** 2) faces.push(face);
    }
  }
  return faces;
}

export function signedArea(V, face) {
  let s = 0;
  for (let i = 0; i < face.length; i++) {
    const [x0, y0] = V[face[i]], [x1, y1] = V[face[(i + 1) % face.length]];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

// Kanten, die nur an einer Fläche liegen, sind Rand
function markBoundary(fold) {
  const count = new Map();
  for (const f of fold.faces_vertices) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      count.set(k, (count.get(k) || 0) + 1);
    }
  }
  fold.edges_vertices.forEach(([a, b], i) => {
    const k = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (count.get(k) === 1) { fold.edges_assignment[i] = 'B'; fold.edges_foldAngle[i] = 0; }
  });
}

// ---------- Ein- und Ausgabe ----------

export function normalize(fold) {
  // auf Einheitsgröße (längste Seite 1, Mitte im Ursprung) skalieren – nur Kopie der Punkte
  const V = fold.vertices_coords;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of V) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const s = Math.max(x1 - x0, y1 - y0) || 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { ...fold, vertices_coords: V.map(([x, y]) => [(x - cx) / s, (y - cy) / s]) };
}

export function parseFOLD(text) {
  const f = typeof text === 'string' ? JSON.parse(text) : text;
  if (!f.vertices_coords || !f.edges_vertices) throw new Error('FOLD-Datei ohne vertices_coords/edges_vertices');
  const segs = f.edges_vertices.map(([a, b], i) => {
    const asg = (f.edges_assignment?.[i] || 'U').toUpperCase();
    const ang = f.edges_foldAngle?.[i];
    return { a: f.vertices_coords[a].slice(0, 2), b: f.vertices_coords[b].slice(0, 2), assignment: asg, foldAngle: ang ?? defaultAngle(asg) };
  });
  // über Strecken neu aufbauen: so sind Flächen und Schnittpunkte immer konsistent
  return normalize(foldFromSegments(segs, { title: f.frame_title || f.file_title || '' }));
}

export function toFOLDText(fold) {
  return JSON.stringify(fold, null, 1);
}

// SVG im Origami-Simulator-Stil: rot = Berg, blau = Tal, schwarz = Rand,
// gelb/grau = flach; opacity = Anteil des vollen Faltwinkels.
export function parseSVG(text, DOMParserImpl = globalThis.DOMParser) {
  const doc = new DOMParserImpl().parseFromString(text, 'image/svg+xml');
  const segs = [];
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    const tag = el.tagName.toLowerCase().replace(/^svg:/, '');
    if (isDeko(el)) continue; // Legende/Text aus unserem Druck-Export
    const asg = colorToAssignment(styleOf(el, 'stroke'));
    const op = parseFloat(styleOf(el, 'opacity') ?? styleOf(el, 'stroke-opacity') ?? '1');
    const angle = defaultAngle(asg) * (isFinite(op) ? op : 1);
    const push = (a, b) => segs.push({ a, b, assignment: asg, foldAngle: angle });
    const n = k => parseFloat(el.getAttribute(k) || '0');
    if (tag === 'line') push([n('x1'), n('y1')], [n('x2'), n('y2')]);
    else if (tag === 'rect') {
      const x = n('x'), y = n('y'), w = n('width'), h = n('height');
      const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      for (let k = 0; k < 4; k++) segs.push({ a: p[k], b: p[(k + 1) % 4], assignment: 'B', foldAngle: 0 });
    } else if (tag === 'polyline' || tag === 'polygon') {
      const nums = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
      const p = [];
      for (let k = 0; k + 1 < nums.length; k += 2) p.push([nums[k], nums[k + 1]]);
      for (let k = 0; k + 1 < p.length; k++) push(p[k], p[k + 1]);
      if (tag === 'polygon' && p.length > 2) push(p[p.length - 1], p[0]);
    } else if (tag === 'path') {
      const p = simplePath(el.getAttribute('d') || '');
      for (const poly of p) for (let k = 0; k + 1 < poly.length; k++) push(poly[k], poly[k + 1]);
    }
  }
  if (!segs.length) throw new Error('Keine Linien in der SVG-Datei gefunden');
  // SVG-y zeigt nach unten -> spiegeln, damit Ober-/Unterseite stimmen
  for (const s of segs) { s.a = [s.a[0], -s.a[1]]; s.b = [s.b[0], -s.b[1]]; }
  return normalize(foldFromSegments(segs));
}

function isDeko(el) {
  for (let e = el; e && e.getAttribute; e = e.parentNode) if (e.getAttribute('data-deko')) return true;
  return false;
}

function styleOf(el, prop) {
  const st = el.getAttribute('style');
  if (st) {
    const m = st.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`));
    if (m) return m[1].trim();
  }
  return el.getAttribute(prop);
}

function colorToAssignment(c) {
  if (!c) return 'B';
  c = c.toLowerCase().trim();
  const named = { red: '#ff0000', blue: '#0000ff', black: '#000000', yellow: '#ffff00', green: '#00ff00', magenta: '#ff00ff', gray: '#808080', grey: '#808080' };
  if (named[c]) c = named[c];
  let r, g, b;
  let m;
  if ((m = c.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/))) [r, g, b] = m.slice(1).map(h => parseInt(h + h, 16));
  else if ((m = c.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/))) [r, g, b] = m.slice(1).map(h => parseInt(h, 16));
  else if ((m = c.match(/rgb\(\s*(\d+)\D+(\d+)\D+(\d+)/))) [r, g, b] = m.slice(1).map(Number);
  else return 'B';
  if (r > 150 && g < 100 && b < 100) return 'M';
  if (b > 150 && r < 100 && g < 100) return 'V';
  if (r < 60 && g < 60 && b < 60) return 'B';
  return 'F';
}

// nur M/L/H/V/Z (absolut und relativ) – reicht für Linien-CPs
function simplePath(d) {
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  const polys = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = 'M', i = 0;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case 'M': { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; sx = x; sy = y; cur = [[x, y]]; polys.push(cur); cmd = rel ? 'l' : 'L'; break; }
      case 'L': { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; cur.push([x, y]); break; }
      case 'H': { const nx = num(); x = rel ? x + nx : nx; cur.push([x, y]); break; }
      case 'V': { const ny = num(); y = rel ? y + ny : ny; cur.push([x, y]); break; }
      case 'Z': x = sx; y = sy; cur?.push([x, y]); break;
      default: i++; // Kurven werden ignoriert
    }
  }
  return polys;
}

// ---------- Vorlagen ----------

const sq = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

export function emptySquare() {
  const segs = sq.map((p, i) => ({ a: p, b: sq[(i + 1) % 4], assignment: 'B' }));
  return foldFromSegments(segs, { title: 'Leeres Quadrat' });
}

// Vogelbasis (Grundform des Kranichs). Papier-Oberseite zeigt nach +z.
export function birdBase() {
  const h = 0.5 - 0.5 * Math.tan(Math.PI / 8); // Abstand der Kite-Punkte vom Mittelpunkt
  const P = [[0, -h], [h, 0], [0, h], [-h, 0]];       // Punkte auf den Mittellinien
  const E = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]]; // Kantenmitten
  const segs = [];
  sq.forEach((p, i) => segs.push({ a: p, b: sq[(i + 1) % 4], assignment: 'B' }));
  // Diagonalen: eine wird ganz Tal, die andere bleibt in der flachen Vogelbasis ungefaltet
  // (Mittellinie der Blütenblätter) – so gilt Maekawa in der Mitte (4 Berg / 2 Tal)
  segs.push({ a: sq[0], b: sq[2], assignment: 'V' });
  segs.push({ a: sq[1], b: sq[3], assignment: 'F' });
  for (let i = 0; i < 4; i++) {
    segs.push({ a: [0, 0], b: P[i], assignment: 'M' });   // innere Mittellinien
    segs.push({ a: P[i], b: E[i], assignment: 'V' });     // äußere Mittellinien
    // jede Ecke zu den beiden benachbarten Kite-Punkten
    segs.push({ a: sq[i], b: P[i], assignment: 'M' });
    segs.push({ a: sq[(i + 1) % 4], b: P[i], assignment: 'M' });
  }
  return foldFromSegments(segs, { title: 'Vogelbasis (Kranich)' });
}
