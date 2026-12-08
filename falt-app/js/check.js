// Faltbarkeits-Prüfung je Knoten (lokale Flachfaltbarkeit):
//   Maekawa:   |#Berg − #Tal| = 2
//   Kawasaki:  Summe jedes zweiten Winkels = 180°
//   Groß-klein-groß: ein strikt kleinster Sektor braucht verschiedene Faltrichtungen an seinen Rändern
// Randknoten werden nicht geprüft. Globale Schichtung (Durchdringung) prüft dies nicht.

const TOL = 1e-6; // Radiant
const TOL_SECTOR = 1e-5; // "strikt kleiner" erst ab 0,0006° (gleich große Sektoren sind sonst Rechenrauschen)
// Lagegenauigkeit der Punkte (relativ zur Papiergröße; foldFromSegments legt Punkte erst ab 1e-6 zusammen).
// Eine Kante der Länge L hat damit eine Richtungsunsicherheit von POS/L: bei sehr kurzen Kanten (z. B. wo
// eine neue Falte beim Ausformen knapp an einem Knoten vorbeiläuft) wäre TOL allein strenger als die Daten.
const POS = 1e-7;

export function checkFoldability(fold) {
  const V = fold.vertices_coords, E = fold.edges_vertices, A = fold.edges_assignment;
  const inc = V.map(() => []);
  const onBorder = new Array(V.length).fill(false);
  E.forEach(([a, b], i) => {
    if (A[i] === 'B' || A[i] === 'C') { onBorder[a] = onBorder[b] = true; return; }
    if (A[i] === 'F') return; // flache Hilfslinie: zählt nicht
    inc[a].push({ to: b, asg: A[i] }); inc[b].push({ to: a, asg: A[i] });
  });

  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of V) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pos = POS * (Math.max(x1 - x0, y1 - y0) || 1);

  const vertices = [];
  V.forEach((p, v) => {
    if (onBorder[v] || !inc[v].length) return;
    const rays = inc[v]
      .map(r => ({ asg: r.asg, ang: Math.atan2(V[r.to][1] - p[1], V[r.to][0] - p[0]), len: Math.hypot(V[r.to][1] - p[1], V[r.to][0] - p[0]) }))
      .sort((x, y) => x.ang - y.ang);
    const n = rays.length;
    const sec = rays.map((r, i) => i < n - 1 ? rays[i + 1].ang - r.ang : rays[0].ang + 2 * Math.PI - r.ang);
    const errors = [];

    const m = rays.filter(r => r.asg === 'M').length, va = rays.filter(r => r.asg === 'V').length;
    const unknown = n - m - va;
    if (n % 2) errors.push(`ungerade Anzahl Falten (${n})`);
    if (!unknown && Math.abs(m - va) !== 2) errors.push(`Maekawa: ${m} Berg / ${va} Tal (Differenz muss 2 sein)`);

    if (n % 2 === 0) {
      let alt = 0;
      sec.forEach((s, i) => { alt += i % 2 ? -s : s; });
      const tol = TOL * n + rays.reduce((t, r) => t + 2 * pos / r.len, 0);
      if (Math.abs(alt) > tol) errors.push(`Kawasaki: Winkelsummen weichen um ${deg(Math.abs(alt) / 2)}° von 180° ab`);
    }

    if (!unknown && n >= 4) {
      for (let i = 0; i < n; i++) {
        const prev = sec[(i + n - 1) % n], next = sec[(i + 1) % n];
        if (sec[i] < prev - TOL_SECTOR && sec[i] < next - TOL_SECTOR && rays[i].asg === rays[(i + 1) % n].asg) {
          errors.push(`Groß-klein-groß: beide Falten am ${deg(sec[i])}°-Sektor sind ${rays[i].asg === 'M' ? 'Berg' : 'Tal'}`);
          break;
        }
      }
    }
    vertices.push({ v, degree: n, mountain: m, valley: va, unknown, errors, ok: !errors.length });
  });

  const bad = vertices.filter(x => !x.ok);
  return { ok: !bad.length, checked: vertices.length, bad, vertices };
}

function deg(r) { const d = r * 180 / Math.PI; return d >= 0.1 ? +d.toFixed(1) : +d.toPrecision(2); }
