// 2D-Ansicht des Musters als SVG; Verschieben mit einem Finger, Zoomen per Pinch/Mausrad.
const NS = 'http://www.w3.org/2000/svg';

export class CPView {
  constructor(svg) {
    this.svg = svg;
    this.view = { x: -0.6, y: -0.6, w: 1.2, h: 1.2 };
    this.g = document.createElementNS(NS, 'g');
    this.g.setAttribute('transform', 'scale(1,-1)'); // y nach oben
    svg.appendChild(this.g);
    this.initGestures();
    new ResizeObserver(() => this.apply()).observe(svg);
  }

  // report: Ergebnis von checkFoldability – fehlerhafte Knoten werden rot markiert
  show(fold, report) {
    this.g.textContent = '';
    const V = fold.vertices_coords;
    for (const f of fold.faces_vertices) {
      const p = document.createElementNS(NS, 'polygon');
      p.setAttribute('points', f.map(i => V[i].join(',')).join(' '));
      p.setAttribute('class', 'paper');
      this.g.appendChild(p);
    }
    const order = { F: 0, U: 0, V: 1, M: 2, B: 3, C: 3 };
    const idx = fold.edges_vertices.map((_, i) => i).sort((a, b) => order[fold.edges_assignment[a]] - order[fold.edges_assignment[b]]);
    for (const i of idx) {
      const [a, b] = fold.edges_vertices[i];
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', V[a][0]); l.setAttribute('y1', V[a][1]);
      l.setAttribute('x2', V[b][0]); l.setAttribute('y2', V[b][1]);
      l.setAttribute('class', 'e-' + fold.edges_assignment[i]);
      l.setAttribute('stroke-width', '0.006');
      l.setAttribute('stroke-linecap', 'round');
      this.g.appendChild(l);
    }
    for (const b of report?.bad || []) {
      const c = document.createElementNS(NS, 'circle');
      const [x, y] = V[b.v];
      c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', '0.022');
      c.setAttribute('class', 'bad');
      const t = document.createElementNS(NS, 'title');
      t.textContent = b.errors.join('\n');
      c.appendChild(t);
      c.addEventListener('pointerdown', e => { e.stopPropagation(); this.onVertex?.(b); });
      this.g.appendChild(c);
    }
    let x0 = -0.5, x1 = 0.5, y0 = -0.5, y1 = 0.5; // ganzes Blatt zeigen (auch langes Rechteck-Papier)
    for (const [x, y] of V) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    this.box = { x0, x1, y0, y1 };
    this.resetView();
  }

  resetView() {
    const b = this.box || { x0: -0.5, x1: 0.5, y0: -0.5, y1: 0.5 }, m = 0.1 * Math.max(b.x1 - b.x0, b.y1 - b.y0);
    this.view = { x: b.x0 - m, y: -b.y1 - m, w: b.x1 - b.x0 + 2 * m, h: b.y1 - b.y0 + 2 * m }; // y gespiegelt (scale(1,-1))
    this.apply();
  }

  apply() {
    const r = this.svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Seitenverhältnis halten, Mitte bleibt
    const v = this.view, cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    const s = Math.max(v.w / r.width, v.h / r.height);
    const w = r.width * s, h = r.height * s;
    this.svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    this.scale = s;
    this.cur = { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  initGestures() {
    const pts = new Map();
    let last = null;
    const svg = this.svg;
    const state = () => {
      const a = [...pts.values()];
      if (a.length === 1) return { x: a[0].x, y: a[0].y, d: 0 };
      const [p, q] = a;
      return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y) };
    };
    svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); last = state(); });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, e);
      const s = state();
      if (last && pts.size <= 2) {
        this.view.x -= (s.x - last.x) * this.scale;
        this.view.y -= (s.y - last.y) * this.scale;
        if (pts.size === 2 && last.d && s.d) this.zoom(last.d / s.d, s.x, s.y);
        this.apply();
      }
      last = s;
    });
    const up = e => { pts.delete(e.pointerId); last = pts.size ? state() : null; };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.001), e.clientX, e.clientY); this.apply(); }, { passive: false });
  }

  zoom(f, clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    const v = this.cur || this.view;
    const px = v.x + (clientX - r.left) * this.scale, py = v.y + (clientY - r.top) * this.scale;
    const w = Math.min(20, Math.max(0.02, v.w * f)), k = w / v.w;
    this.view = { x: px - (px - v.x) * k, y: py - (py - v.y) * k, w, h: v.h * k };
  }
}
