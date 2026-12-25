// Dibuja las hojas de planos en pantalla (SVG), PDF (jsPDF) y AutoCAD (DXF R12).
import { infoSistema, sistemaDe } from './sistemas.js';
import { esc as escHtml } from './editor2d.js';
import { ESCALAS, FT, PAPELES, medidasLamina, anchoLetras } from './dibujo.js';

export function escalaPara(bb, anchoMm, altoMm) {
  const w = bb.x1 - bb.x0, h = bb.y1 - bb.y0;
  return ESCALAS.find((e) => (w * 1000) / e <= anchoMm && (h * 1000) / e <= altoMm) || 500;
}

// ---------------- SVG (vista previa en la app) ----------------
export function hojaSVG(hoja) {
  const bb = hoja.bbox();
  const esc = hoja.esc || escalaPara(bb, 195, 160);
  const f = esc / 1000; // mm de papel → metros de modelo
  const out = [];
  for (const p of hoja.prims) {
    const dash = p.dash ? ` stroke-dasharray="${2 * f} ${1.2 * f}"` : '';
    if (p.t === 'linea') out.push(`<line x1="${p.a[0]}" y1="${p.a[1]}" x2="${p.b[0]}" y2="${p.b[1]}" stroke="${p.c}" stroke-width="${p.w * f}"${dash}/>`);
    else if (p.t === 'poli') out.push(`<polyline points="${p.pts.map((q) => q.join(',')).join(' ')}" fill="${p.closed && p.fill ? p.fill : 'none'}" stroke="${p.c}" stroke-width="${p.w * f}"${dash}${p.closed ? '' : ''}/>`.replace('<polyline', p.closed ? '<polygon' : '<polyline'));
    else if (p.t === 'rect') out.push(`<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${p.fill || 'none'}" stroke="${p.stroke || 'none'}" stroke-width="${(p.lw || 0.1) * f}"${dash}/>`);
    else if (p.t === 'circulo') out.push(`<circle cx="${p.c[0]}" cy="${p.c[1]}" r="${p.r}" fill="${p.fill || 'none'}" stroke="${p.stroke || 'none'}" stroke-width="${(p.lw || 0.1) * f}"/>`);
    else if (p.t === 'texto') {
      const anchor = p.align === 'left' ? 'start' : p.align === 'right' ? 'end' : 'middle';
      const rot = p.rot ? ` transform="rotate(${-p.rot} ${p.p[0]} ${p.p[1]})"` : '';
      out.push(`<text x="${p.p[0]}" y="${p.p[1]}" font-size="${p.h * FT * f}" text-anchor="${anchor}" dominant-baseline="middle" fill="${p.c}"${p.bold ? ' font-weight="700"' : ''}${rot}>${escHtml(p.s)}</text>`);
    }
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bb.x0} ${bb.y0} ${bb.x1 - bb.x0} ${bb.y1 - bb.y0}" style="font-family:Helvetica,Arial,sans-serif;background:#fff">${out.join('')}</svg>`, escala: esc };
}

// ---------------- PDF ----------------
const hex = (h) => (h && h.startsWith('#') ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] : [0, 0, 0]);
let L = medidasLamina('carta'), PW = L.PW, PH = L.PH, MG = L.MG, HC = L.HC, K = L.k;
function usarPapel(papel) { L = medidasLamina(papel); ({ PW, PH, MG, HC } = L); K = L.k; return L; }

// Marco y cajetín: proyecto, propietario, contenido, escala, fecha, responsables y número de lámina
function marco(doc, proy, codigo, titulo, n, total, escala) {
  const cfg = proy.config, y0 = PH - MG - HC, k = K, an = PW - 2 * MG, x = (f) => MG + an * f;
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(20); doc.setLineWidth(0.2); doc.rect(MG - 1.6 * k, MG - 1.6 * k, an + 3.2 * k, PH - 2 * MG + 3.2 * k); doc.setLineWidth(0.7); doc.rect(MG, MG, an, PH - 2 * MG);
  doc.setLineWidth(0.5); doc.line(MG, y0, PW - MG, y0);
  const cols = [0, 0.3, 0.5, 0.71, 0.88, 1], y1 = y0 + HC / 2;
  doc.setLineWidth(0.25); for (const c of cols.slice(1, -1)) doc.line(x(c), y0, x(c), PH - MG);
  for (const [a, b] of [[1, 2], [2, 3], [3, 4]]) doc.line(x(cols[a]), y1, x(cols[b]), y1);
  const celda = (c, arriba, rot, val, o = {}) => {
    const X = x(cols[c]) + 1.8 * k, Y = arriba ? y0 : y1, w = x(cols[c + 1]) - x(cols[c]) - 3.6 * k;
    doc.setTextColor(110); doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2 * k); doc.text(rot, X, Y + 2.7 * k);
    let fs = (o.fs || 8.2) * k; while (anchoLetras(val, o.bold) * fs / 2.835 > w && fs > 4.5 * k) fs -= 0.3 * k;
    doc.setTextColor(15); doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(fs); doc.text(val, X, Y + (o.dy || 7.6) * k);
  };
  celda(0, true, 'PROYECTO', String(proy.nombre || 'Vivienda').toUpperCase(), { bold: true, fs: 13, dy: 8.8 });
  doc.setFont('helvetica', 'normal'); const desc = infoSistema(cfg).descripcion; let fd = 6.3 * k; while (anchoLetras(desc) * fd / 2.835 > an * 0.3 - 3.6 * k && fd > 4 * k) fd -= 0.1 * k;
  doc.setFontSize(fd); doc.setTextColor(60); doc.text(desc, MG + 1.8 * k, y0 + 13 * k);
  doc.setFontSize(5.4 * k); doc.setTextColor(150, 80, 0); doc.text('BORRADOR. No válido para construir sin revisión y firma profesional.', MG + 1.8 * k, y0 + 17.6 * k);
  celda(1, true, 'PROPIETARIO', cfg.cliente || '____________________'); celda(1, false, 'UBICACIÓN', cfg.direccion || '____________________');
  celda(2, true, 'CONTENIDO', titulo.toUpperCase(), { bold: true }); celda(2, false, 'ESCALA', escala ? `1:${escala} en ${L.nombre}` : 'Sin escala');
  celda(3, true, 'DISEÑÓ', '____________________'); celda(3, false, 'REVISÓ Y FIRMÓ (No. LICENCIA)', '____________________');
  doc.setTextColor(110); doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2 * k); doc.text('LÁMINA', x(0.88) + 1.8 * k, y0 + 2.7 * k);
  doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(23 * k); doc.text(codigo, x(0.94), y0 + 12.2 * k, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2 * k); doc.text(`${n} de ${total}   ·   ${new Date().toLocaleDateString('es')}`, x(0.94), y0 + 17.8 * k, { align: 'center' });
}

function dibujarPrims(doc, hoja, area) {
  const bb = hoja.bbox();
  const esc = hoja.esc || escalaPara(bb, area.w, area.h);
  const k = 1000 / esc;
  const ox = area.x + (area.w - (bb.x1 - bb.x0) * k) / 2 - bb.x0 * k;
  const oy = area.y + (area.h - (bb.y1 - bb.y0) * k) / 2 - bb.y0 * k;
  const X = (x) => ox + x * k, Y = (y) => oy + y * k;
  for (const p of hoja.prims) {
    doc.setLineDashPattern(p.dash ? [1.6, 1] : [], 0);
    if (p.t === 'linea') { doc.setDrawColor(...hex(p.c)); doc.setLineWidth(p.w); doc.line(X(p.a[0]), Y(p.a[1]), X(p.b[0]), Y(p.b[1])); }
    else if (p.t === 'poli') {
      doc.setDrawColor(...hex(p.c)); doc.setLineWidth(p.w);
      const pts = p.pts.map(([x, y]) => [X(x), Y(y)]);
      if (p.closed && p.fill) {
        doc.setFillColor(...hex(p.fill));
        const rel = pts.slice(1).map((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]);
        doc.lines(rel, pts[0][0], pts[0][1], [1, 1], 'FD', true);
      } else for (let i = 0; i < pts.length - 1; i++) doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    } else if (p.t === 'rect') {
      const hasFill = p.fill && p.fill !== 'none', hasStroke = p.stroke && p.stroke !== 'none';
      if (hasFill) doc.setFillColor(...hex(p.fill));
      if (hasStroke) { doc.setDrawColor(...hex(p.stroke)); doc.setLineWidth(p.lw || 0.1); }
      doc.rect(X(p.x), Y(p.y), p.w * k, p.h * k, hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'S');
    } else if (p.t === 'circulo') {
      const hasFill = p.fill && p.fill !== 'none';
      if (hasFill) doc.setFillColor(...hex(p.fill));
      doc.setDrawColor(...hex(p.stroke || '#000000')); doc.setLineWidth(p.lw || 0.1);
      doc.circle(X(p.c[0]), Y(p.c[1]), Math.max(p.r * k, 0.3), hasFill ? 'FD' : 'S');
    } else if (p.t === 'texto') {
      doc.setTextColor(...hex(p.c)); doc.setFont('helvetica', p.bold ? 'bold' : 'normal');
      doc.setFontSize(p.h * FT * 2.835);
      doc.text(p.s, X(p.p[0]), Y(p.p[1]), { align: p.align || 'center', baseline: 'middle', angle: p.rot || 0 });
    }
  }
  doc.setLineDashPattern([], 0);
  return esc;
}

function columnaDerecha(doc, hoja, x, y, w) {
  const k = K, tope = PH - MG - HC - 3 * k;
  const titulo = (t) => { doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6 * k); doc.text(t.toUpperCase(), x, y); doc.setDrawColor(20); doc.setLineWidth(0.35); doc.line(x, y + 1.3 * k, x + w, y + 1.3 * k); y += 5.6 * k; };
  if (hoja.leyenda.length) {
    titulo('Simbología');
    for (const l of hoja.leyenda) {
      const cx = x + 3.6 * k, cy = y - 0.9 * k, c = hex(l.color || '#111111'), trazo = (gr = 0.25) => { doc.setDrawColor(...c); doc.setLineWidth(gr); };
      doc.setLineDashPattern([], 0); trazo();
      if (l.tipo === 'color') { doc.setFillColor(...c); doc.setDrawColor(90); doc.setLineWidth(0.12); doc.rect(x, cy - 1.4 * k, 7 * k, 2.8 * k, 'FD'); }
      else if (l.tipo === 'llave') { doc.setFillColor(...c); for (const s of [-1, 1]) doc.lines([[s * 2.2 * k, -1.3 * k], [0, 2.6 * k]], cx, cy, [1, 1], 'F', true); }
      else if (l.tipo === 'linea') { trazo(0.6); doc.line(x, cy, x + 7 * k, cy); }
      else if (l.tipo === 'punteada') { doc.setLineDashPattern([1.3, 0.9], 0); trazo(0.3); doc.line(x, cy, x + 7 * k, cy); doc.setLineDashPattern([], 0); }
      else if (l.tipo === 'flecha') { trazo(0.3); doc.setFillColor(...c); doc.line(x, cy, x + 5.5 * k, cy); doc.lines([[-2 * k, -0.7 * k], [0, 1.4 * k]], x + 7 * k, cy, [1, 1], 'F', true); }
      else if (l.tipo === 'col') { doc.setFillColor(20); doc.rect(cx - 1.2 * k, cy - 1.2 * k, 2.4 * k, 2.4 * k, 'F'); }
      else if (l.tipo === 'cuadro') { doc.setLineDashPattern([1, 0.6], 0); doc.rect(x + 1 * k, cy - 1.5 * k, 5 * k, 3 * k); doc.setLineDashPattern([], 0); }
      else if (l.tipo === 'luz') { const r = 1.5 * k, d = r * 0.7071; doc.circle(cx, cy, r); doc.line(cx - d, cy - d, cx + d, cy + d); doc.line(cx - d, cy + d, cx + d, cy - d); }
      else if (l.tipo === 'toma') { doc.circle(cx, cy, 1.2 * k); for (const e of [-0.45, 0.45]) doc.line(cx + e * k, cy - 1.5 * k, cx + e * k, cy + 1.5 * k); }
      else if (l.tipo === 'apagador') { doc.circle(cx, cy, 1.4 * k); doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4 * k); doc.text('S', cx, cy, { align: 'center', baseline: 'middle' }); }
      else if (l.tipo === 'panel') { doc.rect(cx - 1 * k, cy - 1.6 * k, 2 * k, 3.2 * k); doc.setFillColor(20); doc.lines([[2 * k, 0], [-2 * k, 3.2 * k]], cx - 1 * k, cy - 1.6 * k, [1, 1], 'F', true); }
      else if (l.tipo === 'puerta') { doc.circle(cx, cy, 1.7 * k); doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(4.4 * k); doc.text('P-n', cx, cy, { align: 'center', baseline: 'middle' }); }
      else if (l.tipo === 'ventana') { const r = 1.9 * k, p = Array.from({ length: 6 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 3), cy + r * Math.sin(i * Math.PI / 3)]); doc.lines(p.slice(1).map((q, i) => [q[0] - p[i][0], q[1] - p[i][1]]), ...p[0], [1, 1], 'S', true); doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(4.4 * k); doc.text('V-n', cx, cy, { align: 'center', baseline: 'middle' }); }
      else if (l.tipo === 'corte') { doc.setFillColor(20); doc.lines([[3.4 * k, 0], [-1.7 * k, -2.6 * k]], cx - 1.7 * k, cy, [1, 1], 'F', true); doc.setFillColor(255); doc.circle(cx, cy + 0.2 * k, 1.4 * k, 'FD'); doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(4.8 * k); doc.text('A', cx, cy + 0.2 * k, { align: 'center', baseline: 'middle' }); }
      doc.setTextColor(25); doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6 * k);
      const ren = doc.splitTextToSize(l.texto, w - 9.5 * k); doc.text(ren, x + 9 * k, y); y += Math.max(4.6, ren.length * 2.9 + 1.7) * k;
    }
    y += 2.4 * k;
  }
  const alNotas = hoja.notas.length ? 8 + hoja.notas.length * 8 : 0;
  if (hoja.tabla) {
    const t = hoja.tabla, n = t.cab.length, filas = t.filas; titulo(t.titulo);
    let fs = 6.4 * k; const med = (v, b) => anchoLetras(v, b) * fs / 2.835 + 1.8 * k;
    const nat = () => t.cab.map((c, i) => Math.max(med(c, true), ...filas.map((f) => med(f[i] ?? '')))); let anchos = nat();
    while (anchos.reduce((a, b) => a + b, 0) > w && fs > 4.6 * k) { fs -= 0.2 * k; anchos = nat(); }
    const suma = anchos.reduce((a, b) => a + b, 0), extra = w - suma; if (extra >= 0) anchos = anchos.map((a) => a + extra / n); else { const g = anchos.indexOf(Math.max(...anchos)); anchos[g] += extra; }
    const paso = Math.min(3.7 * k, Math.max(2.6 * k, (tope - y - Math.min(alNotas, 30) * k) / (filas.length + 1.6))); if (paso < fs / 2.835 * 1.25) fs = paso * 2.835 / 1.25;
    const izq = anchos.map((_, i) => x + anchos.slice(0, i).reduce((a, b) => a + b, 0)), y0 = y - paso * 0.75; let fin = y0;
    doc.setFontSize(fs); doc.setFont('helvetica', 'bold'); doc.setFillColor(228, 231, 235); doc.rect(x, y0, w, paso, 'F'); doc.setTextColor(15); t.cab.forEach((c, i) => doc.text(String(c), izq[i] + 0.9 * k, y)); y += paso; fin += paso;
    for (const f of filas) {
      if (y > tope) break;
      const neg = /^total/i.test(String(f[0])) || /^total/i.test(String(f[1])); doc.setFont('helvetica', neg ? 'bold' : 'normal');
      f.forEach((v, i) => { let q = String(v); while (q.length > 3 && med(q) > anchos[i] + 0.6) q = q.slice(0, -2) + '…'; doc.text(q, izq[i] + 0.9 * k, y); });
      doc.setDrawColor(190); doc.setLineWidth(0.1); doc.line(x, y + paso * 0.25, x + w, y + paso * 0.25); y += paso; fin += paso;
    }
    doc.setDrawColor(90); doc.setLineWidth(0.18); doc.rect(x, y0, w, fin - y0); for (const q of izq.slice(1)) doc.line(q, y0, q, fin);
    y += 4.6 * k;
  }
  if (hoja.notas.length && y < tope - 8 * k) {
    titulo('Notas'); doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4 * k); doc.setTextColor(35);
    hoja.notas.forEach((nt, i) => { const ren = doc.splitTextToSize(nt, w - 4.5 * k); if (y + ren.length * 2.8 * k > tope + 2) return; doc.text(`${i + 1}.`, x, y); doc.text(ren, x + 4.2 * k, y); y += (ren.length * 2.75 + 1.1) * k; });
  }
  return y;
}

// Una lámina completa: marco, cajetín, dibujo, simbología, cuadro y notas
function lamina(doc, proy, h, n, total) {
  const k = K, xC = PW - MG - L.COL - 2 * k;
  const esc = dibujarPrims(doc, h, { x: MG + 3 * k, y: MG + 3 * k, w: L.w, h: L.h });
  doc.setDrawColor(20); doc.setLineWidth(0.25); doc.line(xC, MG, xC, PH - MG - HC);
  columnaDerecha(doc, h, xC + 2.4 * k, MG + 5.5 * k, L.COL - 2.8 * k);
  marco(doc, proy, h.codigo, h.titulo, n, total, h.sinEscala ? null : esc);
}

// Imita lo necesario de jsPDF para que la lámina en pantalla salga del mismo código que el PDF
class PapelSVG {
  constructor() { this.o = []; this.d = '#000'; this.fc = '#000'; this.tc = '#000'; this.lw = 0.2; this.fs = 10; this.bold = false; this.dash = ''; }
  _c(a) { const [r, g = r, b = r] = a; return `rgb(${r},${g},${b})`; }
  setDrawColor(...a) { this.d = this._c(a); } setFillColor(...a) { this.fc = this._c(a); } setTextColor(...a) { this.tc = this._c(a); }
  setLineWidth(w) { this.lw = w; } setFontSize(s) { this.fs = s; } setFont(_, e) { this.bold = e === 'bold'; } setLineDashPattern(p) { this.dash = p.length ? ` stroke-dasharray="${p.join(' ')}"` : ''; }
  _e(m) { return `fill="${/F/.test(m) ? this.fc : 'none'}" stroke="${/S|D/.test(m) ? this.d : 'none'}" stroke-width="${this.lw}"${this.dash}`; }
  _n(...v) { return v.map((x) => Math.round(x * 1000) / 1000); }
  line(a, b, c, d) { const [x1, y1, x2, y2] = this._n(a, b, c, d); this.o.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${this.d}" stroke-width="${this.lw}"${this.dash}/>`); }
  rect(a, b, c, d, m = 'S') { const [x, y, w, h] = this._n(a, b, c, d); this.o.push(`<rect x="${Math.min(x, x + w)}" y="${Math.min(y, y + h)}" width="${Math.abs(w)}" height="${Math.abs(h)}" ${this._e(m)}/>`); }
  circle(a, b, c, m = 'S') { const [x, y, r] = this._n(a, b, c); this.o.push(`<circle cx="${x}" cy="${y}" r="${r}" ${this._e(m)}/>`); }
  lines(l, x, y, _s, m = 'S') { const p = [[x, y]]; for (const [a, b] of l) p.push([p[p.length - 1][0] + a, p[p.length - 1][1] + b]); this.o.push(`<polygon points="${p.map((q) => this._n(...q).join(',')).join(' ')}" ${this._e(m)}/>`); }
  splitTextToSize(t, w) { const out = []; let r = ''; for (const p of String(t).split(' ')) { const q = r ? r + ' ' + p : p; if (r && anchoLetras(q, this.bold) * this.fs / 2.835 > w) { out.push(r); r = p; } else r = q; } return [...out, r]; }
  text(t, x, y, o = {}) {
    const T = Array.isArray(t) ? t : [t], mm = this.fs / 2.835, dy = o.baseline === 'middle' ? mm * 0.35 : 0;
    T.forEach((s, i) => { const [X, Y] = this._n(x, y + i * mm * 1.15), g = o.angle ? ` transform="rotate(${-o.angle} ${X} ${Y})"` : ''; this.o.push(`<text x="${X}" y="${Y}" dy="${Math.round(dy * 1000) / 1000}" font-size="${Math.round(mm * 1000) / 1000}" text-anchor="${o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start'}" fill="${this.tc}"${this.bold ? ' font-weight="700"' : ''}${g}>${escHtml(String(s))}</text>`); });
  }
}
export function laminaSVG(proy, h, n = 1, total = 1) {
  usarPapel(proy.config.papel); const doc = new PapelSVG(); lamina(doc, proy, h, n, total);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" style="font-family:Helvetica,Arial,sans-serif;background:#fff">${doc.o.join('')}</svg>`;
}

function tablaPaginada(doc, proy, cab, anchos, filas, opts) {
  let y = opts.y;
  const x = MG + 6;
  const encabezado = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setFillColor(232, 238, 245);
    doc.rect(x, y - 3.4, anchos.reduce((a, b) => a + b, 0), 5, 'F');
    let cx = x; cab.forEach((c, i) => { doc.text(c, i >= 2 ? cx + anchos[i] - 1.5 : cx + 1.5, y, { align: i >= 2 ? 'right' : 'left' }); cx += anchos[i]; }); y += 5;
  };
  encabezado();
  for (const f of filas) {
    if (y > PH - MG - HC - 5) { opts.nuevaPagina(); y = MG + 16; encabezado(); }
    doc.setFont('helvetica', f.negrita ? 'bold' : 'normal'); doc.setFontSize(f.titulo ? 8.5 : 7.5);
    if (f.titulo) { doc.setFillColor(245, 247, 250); doc.rect(x, y - 3.4, anchos.reduce((a, b) => a + b, 0), 4.6, 'F'); }
    let cx = x; f.celdas.forEach((v, i) => { doc.text(String(v), i >= 2 ? cx + anchos[i] - 1.5 : cx + 1.5, y, { align: i >= 2 ? 'right' : 'left' }); cx += anchos[i]; });
    doc.setDrawColor(230); doc.setLineWidth(0.1); doc.line(x, y + 1.2, x + anchos.reduce((a, b) => a + b, 0), y + 1.2);
    y += 4.6;
  }
  return y;
}

const cs = (n) => 'C$ ' + Math.round(n).toLocaleString('es');

export function pdfCompleto(proy, hojas, pres, desg, cant, revision = []) {
  const { jsPDF } = window.jspdf;
  usarPapel(proy.config.papel);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PH, PW] });
  // Las letras estándar del PDF no traen ² ni ³: se cambian por 2 y 3
  const limpiar = (t) => String(t).replace(/²/g, '2').replace(/³/g, '3').replace(/\u2212/g, '-');
  const textoOriginal = doc.text.bind(doc);
  doc.text = (t, ...a) => textoOriginal(Array.isArray(t) ? t.map(limpiar) : limpiar(t), ...a);
  const deLoseta = sistemaDe(proy.config) === 'loseta';
  const total = hojas.length + (deLoseta ? 3 : 2) + (revision.length ? 1 : 0);
  let n = 1;
  // Portada / índice
  marco(doc, proy, 'G-0', 'Portada e índice', n++, total);
  const d = cant.datos, k = K, izq = MG + 8 * k, util = PW - 2 * MG - 16 * k, alto = PH - 2 * MG - HC, fachada = hojas.find((h) => h.portada)?.portada();
  doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(22 * k); doc.text(String(proy.nombre || 'Vivienda').toUpperCase(), izq, MG + 14 * k);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5 * k); doc.setTextColor(90); doc.text('JUEGO DE PLANOS DE VIVIENDA', izq, MG + 20 * k);
  if (fachada) dibujarPrims(doc, fachada, { x: izq, y: MG + 23 * k, w: util, h: alto * 0.47 });
  // abajo: datos, índice en dos columnas y aviso
  const yb = MG + 23 * k + alto * 0.47 + 7 * k, cx = [izq, izq + util * 0.33, izq + util * 0.55, izq + util * 0.78];
  const cab = (t, x, w) => { doc.setTextColor(15); doc.setFont('helvetica', 'bold'); doc.setFontSize(8 * k); doc.text(t, x, yb); doc.setDrawColor(20); doc.setLineWidth(0.35); doc.line(x, yb + 1.4 * k, x + w, yb + 1.4 * k); };
  cab('DATOS DEL PROYECTO', cx[0], util * 0.29); cab('ÍNDICE DE PLANOS', cx[1], util * 0.41); cab('IMPORTANTE', cx[3], util * 0.22);
  const datos = [
    ['Área', `${d.areaInterior.toFixed(1)} m²`], ['Medida', `${(d.caja?.ancho || 0).toFixed(2)} × ${(d.caja?.fondo || 0).toFixed(2)} m`], ['Paredes', infoSistema(proy.config).descripcion],
    ['Techo', `Zinc cal. 26 a ${proy.config.techoTipo}, pendiente ${proy.config.pendiente} %`], ['Costo', `${cs(pres.total)} (US$ ${Math.round(pres.usd).toLocaleString('es')})`], ['Por m²', cs(pres.porM2)],
  ];
  let y = yb + 6 * k; doc.setFontSize(7 * k);
  for (const [t, v] of datos) { doc.setFont('helvetica', 'bold'); doc.text(t, cx[0], y); doc.setFont('helvetica', 'normal'); const ren = doc.splitTextToSize(v, util * 0.29 - 15 * k); doc.text(ren, cx[0] + 14 * k, y); y += (ren.length * 2.9 + 1.4) * k; }
  const indice = [['G-0', 'Portada e índice'], ...hojas.map((h) => [h.codigo, h.titulo]), ['P-1', 'Presupuesto llave en mano'], ...(deLoseta ? [['D-1', 'Desglose de piezas prefabricadas']] : []), ...(revision.length ? [['R-1', 'Memoria de revisión técnica']] : [])], mitad = Math.ceil(indice.length / 2);
  indice.forEach(([c, t], i) => { const x = cx[i < mitad ? 1 : 2], q = yb + 6 * k + (i % mitad) * 4.3 * k; doc.setFont('helvetica', 'bold'); doc.text(c, x, q); doc.setFont('helvetica', 'normal'); doc.text(t, x + 9 * k, q); });
  doc.setFontSize(6.6 * k); doc.setTextColor(120, 80, 0);
  doc.text(doc.splitTextToSize('Este juego de planos es un BORRADOR generado automáticamente. Para el permiso de construcción, los planos estructurales (E), eléctricos (IE) e hidrosanitarios (IH) deben ser revisados, ajustados y firmados por un ingeniero o arquitecto colegiado. Precios de referencia: confirmar en ferretería y pedir cotización de losetas y columnas a Concretera Total.', util * 0.22), cx[3], yb + 6 * k);

  // Hojas de planos
  for (const h of hojas) {
    doc.addPage(); lamina(doc, proy, h, n++, total);
  }

  // Presupuesto
  doc.addPage(); marco(doc, proy, 'P-1', 'Presupuesto llave en mano', n, total);
  doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Presupuesto estimado', MG + 6, MG + 9);
  const filas = [];
  for (const [cat, g] of Object.entries(pres.cats)) {
    filas.push({ titulo: true, negrita: true, celdas: [cat, '', '', `US$ ${Math.round(g.total / proy.config.tipoCambio).toLocaleString('es')}`, cs(g.total)] });
    for (const f of [...g.filas, ...g.mo].map((x) => (x.mo ? { ...x, nombre: 'Mano de obra: ' + x.nombre } : x))) filas.push({ celdas: [f.nombre.length > 70 ? f.nombre.slice(0, 69) + '…' : f.nombre, f.unidad, f.cant.toLocaleString('es'), f.precio ? cs(f.precio) : 'cotizar', f.precio ? cs(f.total) : '—'] });
  }
  filas.push({ negrita: true, celdas: ['Materiales', '', '', `US$ ${Math.round(pres.materiales / proy.config.tipoCambio).toLocaleString('es')}`, cs(pres.materiales)] });
  filas.push({ celdas: ['Mano de obra', '', '', `US$ ${Math.round(pres.manoObra / proy.config.tipoCambio).toLocaleString('es')}`, cs(pres.manoObra)] });
  filas.push({ celdas: [`Imprevistos (${proy.config.imprevistos} %)`, '', '', '', cs(pres.imprevistos)] });
  if (pres.utilidad) filas.push({ celdas: [`Utilidad (${proy.config.utilidad} %)`, '', '', '', cs(pres.utilidad)] });
  filas.push({ titulo: true, negrita: true, celdas: ['TOTAL ESTIMADO', '', '', `US$ ${Math.round(pres.usd).toLocaleString('es')}`, cs(pres.total)] });
  let pag = n;
  tablaPaginada(doc, proy, ['Concepto', 'Unidad', 'Cantidad', 'Precio unit.', 'Total'], [130, 22, 28, 32, 40], filas, {
    y: MG + 17, nuevaPagina: () => { doc.addPage(); marco(doc, proy, 'P-1', 'Presupuesto (continuación)', pag, total); },
  });
  n++;
  // Desglose de piezas (solo en el sistema de losetas)
  if (deLoseta) {
  doc.addPage(); marco(doc, proy, 'D-1', 'Desglose de piezas prefabricadas', n, total);
  doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Desglose de piezas — pedido a Concretera Total', MG + 6, MG + 9);
  const fd = [
    ...desg.losetas.map((l) => ({ celdas: [`Loseta ${l.medida}`, 'pza', l.cantidad, `${l.pesoU} kg`, `${l.peso.toLocaleString('es')} kg`] })),
    { negrita: true, celdas: ['Total losetas', '', desg.totalLosetas, '', `${desg.pesoLosetas.toLocaleString('es')} kg`] },
    ...desg.columnas.map((c) => ({ celdas: [`Columna ${c.tipo}`, 'pza', c.cantidad, '', ''] })),
    { negrita: true, celdas: [`Total columnas 13×13 cm de ${desg.largoColumna}`, '', desg.totalColumnas, '', ''] },
  ];
  const y = tablaPaginada(doc, proy, ['Pieza', 'Unidad', 'Cantidad', 'Peso c/u', 'Peso total'], [110, 22, 28, 32, 40], fd, { y: MG + 17, nuevaPagina: () => doc.addPage() });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110, 80, 10);
  doc.text(doc.splitTextToSize(`Losetas de ${proy.config.altoLoseta} m de alto y ${proy.config.gruesoLoseta} m de grueso; pared de ${proy.config.altoMuro} m (${desg.filas} filas). La ficha técnica no indica qué letra (A–F) corresponde a cada forma de columna: confirmar con Concretera Total, tel. (505) 2279-8710.`, 230), MG + 6, y + 6);
  } else n--;
  // Memoria de revisión técnica
  if (revision.length) {
    doc.addPage(); n++; marco(doc, proy, 'R-1', 'Memoria de revisión técnica', n, total);
    doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Memoria de revisión técnica', MG + 6, MG + 9);
    const marcas = { ok: 'OK', aviso: 'REVISAR', error: 'CORREGIR', info: 'NOTA' };
    const col = { ok: [22, 163, 74], aviso: [217, 119, 6], error: [220, 38, 38], info: [37, 99, 235] };
    let yy = MG + 17, colX = MG + 6;
    for (const r of revision) {
      const lineas = doc.splitTextToSize(`${r.area}: ${r.titulo}${r.detalle ? ' — ' + r.detalle : ''}`, 105);
      if (yy + lineas.length * 3.6 > PH - MG - HC - 3) { if (colX > MG + 100) break; colX = MG + 135; yy = MG + 17; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...col[r.nivel]); doc.text(marcas[r.nivel], colX, yy);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(30); doc.text(lineas, colX + 17, yy);
      yy += lineas.length * 3.6 + 1.4;
    }
  }
  return doc.output('blob');
}

// ---------------- DXF (todas las hojas lado a lado) ----------------
const ACI = [[1, [255, 0, 0]], [2, [255, 255, 0]], [3, [0, 255, 0]], [4, [0, 255, 255]], [5, [0, 0, 255]], [6, [255, 0, 255]], [7, [0, 0, 0]], [8, [128, 128, 128]], [9, [192, 192, 192]], [30, [255, 127, 0]], [34, [127, 63, 0]], [150, [0, 127, 255]], [94, [0, 127, 0]]];
function aci(hx) {
  const [r, g, b] = hex(hx || '#000000');
  let best = 7, bd = Infinity;
  for (const [n, [R, G, B]] of ACI) { const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
const dxfTxt = (s) => String(s).replace(/[–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[^\x20-\xff]/g, '?');

export function dxfCompleto(proy, hojas) {
  const E = [];
  const n = (v) => (Math.round(v * 10000) / 10000).toString();
  let ox = 0;
  const capas = new Set();
  for (const h of hojas) {
    const bb = h.bbox();
    const dx = ox - bb.x0, dy = -bb.y0;
    const X = (x) => x + dx, Y = (y) => -(y + dy);
    const capa = `${h.codigo.replace('-', '')}_${h.capa}`; capas.add(capa);
    const lin = (a, b, p) => E.push('0', 'LINE', '8', capa, '62', String(aci(p.c || p.stroke)), ...(p.dash ? ['6', 'DASHED'] : []), '10', n(X(a[0])), '20', n(Y(a[1])), '30', '0', '11', n(X(b[0])), '21', n(Y(b[1])), '31', '0');
    for (const p of h.prims) {
      if (p.t === 'linea') lin(p.a, p.b, p);
      else if (p.t === 'poli') { for (let i = 0; i < p.pts.length - 1; i++) lin(p.pts[i], p.pts[i + 1], p); if (p.closed) lin(p.pts[p.pts.length - 1], p.pts[0], p); }
      else if (p.t === 'rect') {
        if (p.fill && p.fill !== 'none' && p.fill !== '#ffffff') E.push('0', 'SOLID', '8', capa, '62', String(aci(p.fill)), '10', n(X(p.x)), '20', n(Y(p.y)), '30', '0', '11', n(X(p.x + p.w)), '21', n(Y(p.y)), '31', '0', '12', n(X(p.x)), '22', n(Y(p.y + p.h)), '32', '0', '13', n(X(p.x + p.w)), '23', n(Y(p.y + p.h)), '33', '0');
        if (p.stroke && p.stroke !== 'none') { const q = { c: p.stroke, dash: p.dash }; lin([p.x, p.y], [p.x + p.w, p.y], q); lin([p.x + p.w, p.y], [p.x + p.w, p.y + p.h], q); lin([p.x + p.w, p.y + p.h], [p.x, p.y + p.h], q); lin([p.x, p.y + p.h], [p.x, p.y], q); }
      } else if (p.t === 'circulo') E.push('0', 'CIRCLE', '8', capa, '62', String(aci(p.stroke)), '10', n(X(p.c[0])), '20', n(Y(p.c[1])), '30', '0', '40', n(p.r));
      else if (p.t === 'texto') {
        const hh = p.h * FT * 0.1; // a escala 1:100
        const al = p.align === 'left' ? 0 : p.align === 'right' ? 2 : 1;
        E.push('0', 'TEXT', '8', capa, '62', String(aci(p.c)), '10', n(X(p.p[0])), '20', n(Y(p.p[1])), '30', '0', '40', n(hh), '1', dxfTxt(p.s));
        if (p.rot) E.push('50', n(p.rot));
        if (al) E.push('72', String(al), '73', '2', '11', n(X(p.p[0])), '21', n(Y(p.p[1])), '31', '0'); else E.push('73', '2', '11', n(X(p.p[0])), '21', n(Y(p.p[1])), '31', '0');
      }
    }
    // título y textos de la hoja
    const tx = (x, y, s, hh = 0.25) => E.push('0', 'TEXT', '8', capa, '62', '7', '10', n(x), '20', n(y), '30', '0', '40', n(hh), '1', dxfTxt(s));
    tx(ox, 2.0, `${h.codigo}  ${h.titulo.toUpperCase()}`, 0.5);
    tx(ox, 1.3, proy.nombre, 0.3);
    let ty = -0.2; const cx = ox + (bb.x1 - bb.x0) + 1;
    for (const l of h.leyenda) { tx(cx, ty, '- ' + l.texto, 0.18); ty -= 0.32; }
    if (h.tabla) { ty -= 0.3; tx(cx, ty, h.tabla.titulo.toUpperCase(), 0.22); ty -= 0.4; tx(cx, ty, h.tabla.cab.join(' | '), 0.16); ty -= 0.3; for (const f of h.tabla.filas) { tx(cx, ty, f.join(' | '), 0.16); ty -= 0.28; } }
    for (const nt of h.notas) { ty -= 0.1; tx(cx, ty, nt, 0.16); ty -= 0.28; }
    ox += (bb.x1 - bb.x0) + 10;
  }
  const capasTxt = [...capas].flatMap((c) => ['0', 'LAYER', '2', c, '70', '0', '62', '7', '6', 'CONTINUOUS']);
  const out = [
    '0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_1252', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', '2',
    '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0',
    '0', 'LTYPE', '2', 'DASHED', '70', '0', '3', '__ __ __', '72', '65', '73', '2', '40', '0.3', '49', '0.2', '49', '-0.1',
    '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(capas.size), ...capasTxt, '0', 'ENDTAB',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES', ...E, '0', 'ENDSEC', '0', 'EOF',
  ];
  const txt = out.join('\r\n') + '\r\n';
  const bytes = new Uint8Array(txt.length);
  for (let i = 0; i < txt.length; i++) bytes[i] = txt.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: 'application/dxf' });
}
