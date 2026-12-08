// Körperbau als Baum (Strichfigur): Knoten + Kanten mit Länge. Blätter = Spitzen (Klappen)
// des späteren Modells. Vorlagen werden über Regler (Längen, Anzahl) erzeugt.
// Längen sind relativ (Körper ≈ 1); die Lage der Knoten dient nur der Anzeige (Seitenansicht).

export const TEMPLATES = {
  vierbeiner: {
    name: 'Vierbeiner',
    params: {
      koerper: { label: 'Körper', min: 0.3, max: 2, step: 0.05, value: 1 },
      hals: { label: 'Hals', min: 0, max: 1.5, step: 0.05, value: 0.4 },
      kopf: { label: 'Kopf', min: 0.1, max: 1, step: 0.05, value: 0.35 },
      beine: { label: 'Beine', min: 0.2, max: 1.5, step: 0.05, value: 0.6 },
      schwanz: { label: 'Schwanz', min: 0, max: 1.5, step: 0.05, value: 0.5 },
      ohren: { label: 'Ohren/Hörner', min: 0, max: 2, step: 1, value: 2, count: true },
      ohrlaenge: { label: 'Ohrlänge', min: 0.05, max: 0.8, step: 0.05, value: 0.2 },
    },
  },
  vogel: {
    name: 'Vogel',
    params: {
      koerper: { label: 'Körper', min: 0.3, max: 1.5, step: 0.05, value: 0.6 },
      hals: { label: 'Hals', min: 0, max: 1.5, step: 0.05, value: 0.6 },
      kopf: { label: 'Kopf/Schnabel', min: 0.1, max: 0.8, step: 0.05, value: 0.3 },
      fluegel: { label: 'Flügel', min: 0.2, max: 2, step: 0.05, value: 1 },
      beine: { label: 'Beine', min: 0, max: 1.2, step: 0.05, value: 0.4 },
      schwanz: { label: 'Schwanz', min: 0, max: 1.2, step: 0.05, value: 0.5 },
    },
  },
  insekt: {
    name: 'Insekt',
    params: {
      koerper: { label: 'Hinterleib', min: 0.2, max: 1.5, step: 0.05, value: 0.6 },
      brust: { label: 'Brust', min: 0.1, max: 1, step: 0.05, value: 0.3 },
      kopf: { label: 'Kopf', min: 0.05, max: 0.6, step: 0.05, value: 0.15 },
      beine: { label: 'Beine', min: 0.2, max: 1.5, step: 0.05, value: 0.7 },
      beinpaare: { label: 'Beinpaare', min: 1, max: 4, step: 1, value: 3, count: true },
      fuehler: { label: 'Fühler', min: 0, max: 1.2, step: 0.05, value: 0.5 },
      fluegel: { label: 'Flügel', min: 0, max: 1.5, step: 0.05, value: 0 },
    },
  },
  skorpion: {
    name: 'Skorpion',
    params: {
      koerper: { label: 'Körper', min: 0.3, max: 2, step: 0.05, value: 1 },
      schwanz: { label: 'Schwanz', min: 0, max: 2, step: 0.05, value: 1.2 },
      kopf: { label: 'Kopf', min: 0.05, max: 0.6, step: 0.05, value: 0.15 },
      scheren: { label: 'Scheren', min: 0.2, max: 1.5, step: 0.05, value: 0.8 },
      beine: { label: 'Beine', min: 0.2, max: 1.5, step: 0.05, value: 0.6 },
      beinpaare: { label: 'Beinpaare', min: 1, max: 4, step: 1, value: 4, count: true },
    },
  },
};

export function defaultParams(template) {
  const p = {};
  for (const [k, d] of Object.entries(TEMPLATES[template].params)) p[k] = d.value;
  return p;
}

// Baum aufbauen: add(von, Länge, Winkel in Grad, Name) hängt einen Knoten an
function builder() {
  const nodes = [{ id: 0, x: 0, y: 0, name: 'Hüfte' }], edges = [];
  const add = (from, len, deg, name) => {
    const r = deg * Math.PI / 180, f = nodes[from];
    const id = nodes.length;
    nodes.push({ id, x: f.x + Math.cos(r) * len, y: f.y + Math.sin(r) * len, name });
    edges.push({ a: from, b: id, length: len });
    return id;
  };
  return { nodes, edges, add };
}

export function buildTree(template, params) {
  const p = { ...defaultParams(template), ...params };
  const { nodes, edges, add } = builder();
  const legPair = (at, len, deg, name) => { add(at, len, deg - 4, name + ' links'); add(at, len, deg + 4, name + ' rechts'); };

  if (template === 'vierbeiner') {
    const sh = add(0, p.koerper, 0, 'Schulter');
    const neckTop = p.hals > 0 ? add(sh, p.hals, 60, 'Hals') : sh;
    const head = add(neckTop, p.kopf, 0, 'Kopf');
    legPair(0, p.beine, -90, 'Hinterbein');
    legPair(sh, p.beine, -90, 'Vorderbein');
    if (p.schwanz > 0) add(0, p.schwanz, 160, 'Schwanz');
    for (let i = 0; i < p.ohren; i++) add(neckTop, p.ohrlaenge, 100 + i * 25, 'Ohr ' + (i + 1));
    nodes[head].tip = true;
  } else if (template === 'vogel') {
    const sh = add(0, p.koerper, 0, 'Brust');
    const neckTop = p.hals > 0 ? add(sh, p.hals, 70, 'Hals') : sh;
    add(neckTop, p.kopf, 0, 'Schnabel');
    add(sh, p.fluegel, 120, 'Flügel links'); add(sh, p.fluegel, 128, 'Flügel rechts');
    if (p.beine > 0) legPair(0, p.beine, -80, 'Bein');
    if (p.schwanz > 0) add(0, p.schwanz, 190, 'Schwanz');
  } else if (template === 'insekt') {
    const br = add(0, p.brust, 0, 'Brust');
    const head = add(br, p.kopf, 0, 'Kopf');
    if (p.fuehler > 0) { add(head, p.fuehler, 50, 'Fühler links'); add(head, p.fuehler, 58, 'Fühler rechts'); }
    for (let i = 0; i < p.beinpaare; i++) {
      // Beine verteilt entlang der Brust; ab 2 Paaren eigener Knoten je Ansatz
      const at = p.beinpaare === 1 ? br : add(0, p.brust * (0.25 + 0.75 * i / (p.beinpaare - 1)), 0, 'Ansatz ' + (i + 1));
      legPair(at, p.beine, -60 - i * 25, 'Bein ' + (i + 1));
    }
    if (p.fluegel > 0) { add(br, p.fluegel, 150, 'Flügel links'); add(br, p.fluegel, 158, 'Flügel rechts'); }
    add(0, p.koerper, 180, 'Hinterleib');
  } else if (template === 'skorpion') {
    // Längsachse Schwanz – Hüfte – Bein-Ansätze – Brust – Kopf; Beinpaar 1 vorn, hinterstes an der Hüfte
    let at = 0;
    for (let i = p.beinpaare; i >= 1; i--) {
      if (i < p.beinpaare) at = add(at, p.koerper / p.beinpaare, 0, 'Ansatz ' + i);
      legPair(at, p.beine, -55 - (p.beinpaare - i) * 22, 'Bein ' + i);
    }
    const br = add(at, p.koerper / p.beinpaare, 0, 'Brust');
    add(br, p.kopf, 0, 'Kopf');
    legPair(br, p.scheren, 15, 'Schere');
    if (p.schwanz > 0) add(0, p.schwanz, 120, 'Schwanz');
  } else {
    throw new Error('Unbekannte Vorlage: ' + template);
  }
  return finish({ template, params: p, nodes, edges });
}

function finish(tree) {
  const deg = tree.nodes.map(() => 0);
  for (const e of tree.edges) { deg[e.a]++; deg[e.b]++; }
  tree.leaves = tree.nodes.filter((n, i) => deg[i] === 1).map(n => n.id);
  tree.totalLength = tree.edges.reduce((s, e) => s + e.length, 0);
  return tree;
}

// Speicherformat (JSON): Vorlage + Regler + optional Foto. Der Baum wird daraus neu erzeugt.
export function treeToJSON(tree, photo = null) {
  return JSON.stringify({ falt_tree: 1, template: tree.template, params: tree.params, photo }, null, 1);
}

export function treeFromJSON(text) {
  const d = typeof text === 'string' ? JSON.parse(text) : text;
  if (!d.falt_tree || !TEMPLATES[d.template]) throw new Error('Keine Körperbau-Datei');
  const params = {};
  for (const [k, def] of Object.entries(TEMPLATES[d.template].params)) {
    const v = +d.params?.[k];
    params[k] = Number.isFinite(v) ? Math.min(def.max, Math.max(def.min, v)) : def.value;
  }
  return { tree: buildTree(d.template, params), photo: d.photo || null };
}
