// Druckfertiger Export des Musters (M6): Seiten-Layout in mm → SVG oder PDF.
// Berg = Strich-Punkt, Tal = gestrichelt, Rand = durchgezogen (auch in Schwarz-Weiß unterscheidbar).

export const PAGES = { A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] };
const MARGIN = 12, HEAD = 22, FOOT = 14; // mm
export const STYLE = {
  M: { color: [0.82, 0, 0], width: 0.35, dash: [6, 1.5, 0.8, 1.5] },
  V: { color: [0, 0.2, 0.82], width: 0.35, dash: [3, 2] },
  B: { color: [0, 0, 0], width: 0.5, dash: null },
  F: { color: [0.55, 0.55, 0.55], width: 0.2, dash: [0.6, 1.2] },
};
const st = a => STYLE[a] || STYLE.F;

// opts: page ('A4'…), paperCm (längere Papierseite in cm, leer = Seite füllen), title
export function layoutPage(fold, { page = 'A4', paperCm = null, title = '' } = {}) {
  const V = fold.vertices_coords;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of V) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const bw = x1 - x0 || 1, bh = y1 - y0 || 1;
  let [pw, ph] = PAGES[page] || PAGES.A4;
  if (bw > bh * 1.05) [pw, ph] = [ph, pw]; // Querformat für breites Papier
  const aw = pw - 2 * MARGIN, ah = ph - 2 * MARGIN - HEAD - FOOT;
  const fit = Math.min(aw / bw, ah / bh);
  const want = paperCm > 0 ? paperCm * 10 / Math.max(bw, bh) : fit;
  const s = Math.min(fit, want);
  const w = bw * s, h = bh * s;
  const ox = (pw - w) / 2, oy = MARGIN + HEAD + (ah - h) / 2;
  const P = ([x, y]) => [ox + (x - x0) * s, oy + (y1 - y) * s]; // y nach unten
  const order = { F: 0, U: 0, V: 1, M: 2, B: 3, C: 3 };
  const lines = fold.edges_vertices.map(([a, b], i) => ({ p: P(V[a]), q: P(V[b]), a: fold.edges_assignment[i] }))
    .sort((l, m) => (order[l.a] ?? 0) - (order[m.a] ?? 0));
  const cm = v => (v / 10).toFixed(1).replace('.', ',');
  const fy = ph - MARGIN - 4;
  const deko = [ // Legende + Kontrollstrecke 5 cm
    { p: [MARGIN, fy - 1], q: [MARGIN + 12, fy - 1], a: 'M' },
    { p: [MARGIN + 30, fy - 1], q: [MARGIN + 42, fy - 1], a: 'V' },
    { p: [MARGIN + 58, fy - 1], q: [MARGIN + 70, fy - 1], a: 'B' },
    { p: [pw - MARGIN - 50, fy - 1], q: [pw - MARGIN, fy - 1], a: 'B' },
    { p: [pw - MARGIN - 50, fy - 3], q: [pw - MARGIN - 50, fy + 1], a: 'B' },
    { p: [pw - MARGIN, fy - 3], q: [pw - MARGIN, fy + 1], a: 'B' },
  ];
  const texts = [
    { x: MARGIN, y: MARGIN + 7, size: 16, bold: true, text: title || fold.frame_title || 'Faltmuster' },
    { x: MARGIN, y: MARGIN + 14, size: 9, text: `Papier ${cm(w)} × ${cm(h)} cm · Seite ${page}`
      + (want > fit + 1e-6 ? ` · verkleinert (gewünscht ${cm(Math.max(bw, bh) * want)} cm)` : '') + ' · in Originalgröße drucken' },
    { x: MARGIN + 14, y: fy, size: 8, text: 'Berg' },
    { x: MARGIN + 44, y: fy, size: 8, text: 'Tal' },
    { x: MARGIN + 72, y: fy, size: 8, text: 'Rand' },
    { x: pw - MARGIN - 50, y: fy - 4, size: 8, text: 'Kontrolle: 5 cm' },
  ];
  return { pw, ph, scale: s, paper: [w, h], lines, deko, texts };
}

const n = v => +v.toFixed(3);
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rgb = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

function svgLine(l) {
  const s = st(l.a);
  return `<line x1="${n(l.p[0])}" y1="${n(l.p[1])}" x2="${n(l.q[0])}" y2="${n(l.q[1])}" data-a="${l.a}" stroke="${rgb(s.color)}" stroke-width="${s.width}"`
    + (s.dash ? ` stroke-dasharray="${s.dash.join(' ')}"` : '') + ' stroke-linecap="butt"/>';
}

export function toSVG(lay) {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${n(lay.pw)}mm" height="${n(lay.ph)}mm" viewBox="0 0 ${n(lay.pw)} ${n(lay.ph)}">`,
    `<rect x="0" y="0" width="${n(lay.pw)}" height="${n(lay.ph)}" fill="#fff" data-deko="1" stroke="none"/>`,
    '<g id="cp">', ...lay.lines.map(svgLine), '</g>',
    '<g data-deko="1" font-family="Helvetica, Arial, sans-serif" fill="#000">', ...lay.deko.map(svgLine),
    ...lay.texts.map(t => `<text x="${n(t.x)}" y="${n(t.y)}" font-size="${n(t.size * 0.3528)}"${t.bold ? ' font-weight="bold"' : ''}>${esc(t.text)}</text>`),
    '</g></svg>'];
  return out.join('\n');
}

// ---------- kleiner PDF-Writer (1 Seite, Linien + Helvetica-Text) ----------
const PT = 72 / 25.4;
const WIN = { '–': 0x96, '—': 0x97, '„': 0x84, '“': 0x93, '”': 0x94, '€': 0x80 };
function pdfStr(t) {
  let s = '';
  for (const ch of String(t)) {
    let c = WIN[ch] ?? ch.codePointAt(0);
    if (c > 255) c = 63; // '?'
    if (ch === '(' || ch === ')' || ch === '\\') s += '\\' + ch;
    else if (c < 32 || c > 126) s += '\\' + c.toString(8).padStart(3, '0');
    else s += String.fromCharCode(c);
  }
  return `(${s})`;
}

export function toPDF(lay) {
  const H = lay.ph * PT, f = v => (v * PT).toFixed(2), fy = v => (H - v * PT).toFixed(2);
  const ops = ['1 J 0 j'];
  let cur = '';
  for (const l of [...lay.lines, ...lay.deko]) {
    const s = st(l.a), key = l.a;
    if (key !== cur) {
      ops.push(`${s.color.join(' ')} RG ${f(s.width)} w [${(s.dash || []).map(f).join(' ')}] 0 d`);
      cur = key;
    }
    ops.push(`${f(l.p[0])} ${fy(l.p[1])} m ${f(l.q[0])} ${fy(l.q[1])} l S`);
  }
  ops.push('0 0 0 rg');
  for (const t of lay.texts) ops.push(`BT /${t.bold ? 'F2' : 'F1'} ${t.size} Tf ${f(t.x)} ${fy(t.y)} Td ${pdfStr(t.text)} Tj ET`);
  const content = ops.join('\n');
  const font = b => `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${b ? '-Bold' : ''} /Encoding /WinAnsiEncoding >>`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(lay.pw)} ${H.toFixed(2)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    font(false), font(true),
  ];
  let pdf = '%PDF-1.4\n';
  const offs = objs.map((o, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, c => c.charCodeAt(0)); // nur ASCII
}

// Kleines Vorschaubild (SVG-Text) für die Sammlung
export function thumbSVG(fold, size = 96) {
  const V = fold.vertices_coords;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of V) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const s = (size - 4) / Math.max(x1 - x0, y1 - y0 || 1), c = { M: '#e5604c', V: '#4c8de5', B: '#e8edf2' };
  const P = ([x, y]) => `${n(2 + (x - x0) * s)},${n(2 + (y1 - y) * s)}`;
  const ls = fold.edges_vertices.map(([a, b], i) => {
    const k = fold.edges_assignment[i];
    return c[k] ? `<path d="M${P(V[a])}L${P(V[b])}" stroke="${c[k]}"/>` : '';
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><g stroke-width="1" fill="none">${ls}</g></svg>`;
}
