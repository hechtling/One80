// SVG-Ansicht des Körperbau-Baums mit optionalem Foto im Hintergrund.
// Foto mit einem Finger verschieben; Größe/Deckkraft über Regler.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
};

export class TreeView {
  constructor(svg) {
    this.svg = svg;
    this.photo = null; // {src, x, y, w, aspect, opacity} in Bildkoordinaten (y nach unten)
    this.initDrag();
    new ResizeObserver(() => this.fit()).observe(svg);
  }

  show(tree) {
    this.tree = tree;
    this.fit();
    this.draw();
  }

  // Sichtbereich an die Figur anpassen (nur bei neuer Vorlage / Größe, nicht beim Ziehen)
  fit() {
    if (!this.tree) return;
    const xs = this.tree.nodes.map(n => n.x), ys = this.tree.nodes.map(n => -n.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = 0.25 * Math.max(x1 - x0, y1 - y0, 0.5);
    const r = this.svg.getBoundingClientRect();
    let w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
    if (r.width && r.height) { const k = r.width / r.height; if (w / h < k) w = h * k; else h = w / k; }
    this.box = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
    this.svg.setAttribute('viewBox', `${this.box.x} ${this.box.y} ${w} ${h}`);
    this.unit = r.width ? w / r.width : 0.01; // Weltmaß je Bildschirmpixel
  }

  draw() {
    const svg = this.svg, t = this.tree, u = Math.max(this.box.w, this.box.h) / 100;
    svg.textContent = '';
    if (this.photo) {
      const p = this.photo;
      el('image', { href: p.src, x: p.x, y: p.y, width: p.w, height: p.w * p.aspect, opacity: p.opacity, preserveAspectRatio: 'none' }, svg);
    }
    const N = t.nodes, leaf = new Set(t.leaves);
    for (const e of t.edges) {
      const a = N[e.a], b = N[e.b];
      el('line', { x1: a.x, y1: -a.y, x2: b.x, y2: -b.y, class: 'limb', 'stroke-width': u * 1.2 }, svg);
      if (/rechts$/.test(N[e.b].name)) continue; // Paare nur einmal beschriften
      const lbl = el('text', { x: (a.x + b.x) / 2 + u, y: -(a.y + b.y) / 2 - u, 'font-size': u * 3.2, class: 'len' }, svg);
      lbl.textContent = e.length.toFixed(2);
    }
    for (const n of N) {
      const c = el('circle', { cx: n.x, cy: -n.y, r: u * (leaf.has(n.id) ? 2.2 : 1.6), class: leaf.has(n.id) ? 'tip' : 'joint' }, svg);
      el('title', {}, c).textContent = n.name;
    }
  }

  setPhoto(p) { this.photo = p; if (this.tree) this.draw(); }

  initDrag() {
    let last = null;
    const svg = this.svg;
    svg.addEventListener('pointerdown', e => { if (!this.photo) return; svg.setPointerCapture(e.pointerId); last = e; });
    svg.addEventListener('pointermove', e => {
      if (!last || !this.photo) return;
      this.photo.x += (e.clientX - last.clientX) * this.unit;
      this.photo.y += (e.clientY - last.clientY) * this.unit;
      last = e;
      this.draw();
    });
    const up = () => { if (last) { last = null; this.onPhotoMoved?.(); } };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
  }
}
