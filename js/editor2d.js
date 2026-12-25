// Editor del plano en 2D (SVG). Las unidades del SVG son metros; el modelo usa q (0.25 m).
import { Q, LOSETA_POR_Q, COLUMNA } from './catalogo.js';
import { MUEBLES, dibujo2D } from './muebles.js';
import { trazoPuerta } from './puertas.js';
import { normRect, postesTerraza, areaConstruible } from './exterior.js';

const NS = 'http://www.w3.org/2000/svg';
const fmt = (m) => m.toFixed(2);
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export class Editor2D {
  constructor(svg, ayuda, callbacks) {
    this.svg = svg; this.ayuda = ayuda; this.cb = callbacks;
    this.herramienta = 'seleccionar';
    this.modo = 'arq'; // 'arq' (arquitectónico) | 'piezas' (colores de losetas)
    this.cotas = true;
    this.capaInst = true; this.tipoPunto = 'toma'; this.inst = null;
    this.inicio = null; this.cursor = null; this.cursorLibre = null;
    this.teclado = '';
    this.sel = null; this.multi = null;
    this.arrastre = null; this.marco = null;
    this.espacio = false;
    this.mueble = 'cama2'; this.rotMueble = 0;
    this.vista = { x: -2, y: -2, escala: 40 };
    this.punteros = new Map();
    this.res = null; this.proy = null;
    this._eventos();
    new ResizeObserver(() => { this._aplicarVista(); this.dibujar(); }).observe(svg);
  }

  setHerramienta(h) { this.herramienta = h; this.inicio = null; this.teclado = ''; this._ayuda(); this.dibujar(); }
  setSeleccion(sel, multi = null) { this.sel = sel; this.multi = multi; this.dibujar(); }

  _ayuda() {
    const t = {
      seleccionar: 'Clic para seleccionar · Shift+clic agrega · arrastra en un espacio vacío para seleccionar varios · arrastra un elemento para moverlo.',
      muro: this.inicio ? `Clic donde termina, o escribe el largo y Enter${this.teclado ? ` → ${this.teclado} m` : ''}. Esc para terminar.` : 'Clic donde empieza el muro. Se pega a las esquinas cercanas.',
      rect: this.inicio ? 'Clic en la esquina opuesta del cuarto.' : 'Clic en una esquina del cuarto (crea 4 muros de una vez).',
      puerta: 'Clic sobre un muro para poner una puerta.',
      ventana: 'Clic sobre un muro para poner una ventana.',
      vano: 'Clic sobre un muro para abrir un vano (sin loseta).',
      ambiente: 'Clic dentro de un cuarto para ponerle nombre.',
      mueble: 'Clic para colocar el mueble · tecla . para girarlo.',
      terraza: this.inicio ? 'Clic en la esquina opuesta de la terraza.' : 'Clic en una esquina de la terraza o porche (pégala a una pared de la casa).',
      lote: this.inicio ? 'Clic en la esquina opuesta del terreno.' : 'Clic en una esquina del terreno.',
      borrar: 'Clic sobre cualquier elemento para borrarlo.',
      cota: this.inicio ? 'Clic en el segundo punto de la cota.' : 'Clic en el primer punto de la cota.',
      texto: 'Clic donde quieras poner la nota.',
      punto: 'Clic para colocar el punto · arrastra los existentes con Seleccionar · Borrar los quita.',
      mover: 'Arrastra para mover la vista.',
    };
    this.ayuda.textContent = t[this.herramienta] || '';
    this.ayuda.classList.remove('alerta');
  }

  // ---------- vista ----------
  _aplicarVista() {
    const r = this.svg.getBoundingClientRect();
    const v = this.vista;
    if (!r.width) return;
    this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${r.width / v.escala} ${r.height / v.escala}`);
  }
  ajustar() {
    const r = this.svg.getBoundingClientRect();
    if (!r.width) return;
    let c = this.res?.caja ? { x0: this.res.caja.minX * Q, y0: this.res.caja.minY * Q, x1: this.res.caja.maxX * Q, y1: this.res.caja.maxY * Q } : null;
    const extra = [...(this.proy?.terrazas || []), ...(this.proy?.lote ? [this.proy.lote] : [])].map(normRect);
    for (const t of extra) { const b = { x0: t.x0 * Q, y0: t.y0 * Q, x1: t.x1 * Q, y1: t.y1 * Q }; c = c ? { x0: Math.min(c.x0, b.x0), y0: Math.min(c.y0, b.y0), x1: Math.max(c.x1, b.x1), y1: Math.max(c.y1, b.y1) } : b; }
    const [x0, y0, x1, y1] = c ? [c.x0 - 1.5, c.y0 - 1.5, c.x1 + 1.5, c.y1 + 1.5] : [-1, -1, 15, 12];
    const e = Math.min(r.width / (x1 - x0), r.height / (y1 - y0)) || 40;
    this.vista = { escala: e, x: x0 - (r.width / e - (x1 - x0)) / 2, y: y0 - (r.height / e - (y1 - y0)) / 2 };
    this._aplicarVista(); this.dibujar();
  }
  zoom(f, sx, sy) {
    const r = this.svg.getBoundingClientRect();
    if (sx === undefined) { sx = r.left + r.width / 2; sy = r.top + r.height / 2; }
    const v = this.vista;
    const wx = v.x + (sx - r.left) / v.escala, wy = v.y + (sy - r.top) / v.escala;
    v.escala = Math.min(400, Math.max(6, v.escala * f));
    v.x = wx - (sx - r.left) / v.escala; v.y = wy - (sy - r.top) / v.escala;
    this._aplicarVista(); this.dibujar();
  }
  aMundo(cx, cy) {
    const r = this.svg.getBoundingClientRect();
    return [this.vista.x + (cx - r.left) / this.vista.escala, this.vista.y + (cy - r.top) / this.vista.escala];
  }

  // Puntos importantes para el imán: esquinas de muros, terrazas y lote
  _puntosImanes() {
    const pts = [];
    for (const m of this.proy?.muros || []) pts.push(m.a, m.b);
    for (const t of this.proy?.terrazas || []) pts.push([t.x0, t.y0], [t.x1, t.y1], [t.x0, t.y1], [t.x1, t.y0]);
    return pts;
  }
  _iman(q) {
    if (!['muro', 'rect', 'terraza', 'lote', 'cota'].includes(this.herramienta)) return q;
    let mejor = null;
    for (const p of this._puntosImanes()) { const d = Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); if (d <= 1 && (!mejor || d < mejor.d)) mejor = { p, d }; }
    if (mejor) return [...mejor.p];
    if (this.herramienta === 'cota' || this.herramienta === 'lote') return q;
    // Sin esquina cerca: se pega al muro que esté a 0.25 m, para no dejar un hueco sin loseta
    const r = [...q];
    for (const m of this.proy?.muros || []) {
      const i = m.a[1] === m.b[1] ? 0 : 1, j = 1 - i; // i: eje del muro, j: eje perpendicular
      if (Math.abs(q[j] - m.a[j]) === 1 && q[i] >= Math.min(m.a[i], m.b[i]) && q[i] <= Math.max(m.a[i], m.b[i])) r[j] = m.a[j];
    }
    return r;
  }

  // Punto final ajustado a las losetas (se guarda el último porque se pide en cada movimiento del puntero)
  _ajustado(a, b, rect) {
    const k = `${a}|${b}|${rect}`;
    if (this._aj?.k !== k || this._aj.muros !== this.res) {
      const fin = rect ? this.cb.ajustarRectangulo(a, b) : this.cb.ajustarTrazo(a, b);
      this._aj = { k, muros: this.res, fin, svg: this.cb.previaTrazo(a, fin, rect) };
    }
    return this._aj;
  }

  // ---------- eventos ----------
  _eventos() {
    const s = this.svg;
    s.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || Math.abs(e.deltaY) > 40 || e.deltaMode) this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
      else { this.vista.x += e.deltaX / this.vista.escala; this.vista.y += e.deltaY / this.vista.escala; this._aplicarVista(); this.dibujar(); }
    }, { passive: false });
    s.addEventListener('contextmenu', (e) => e.preventDefault());
    s.addEventListener('pointerdown', (e) => {
      s.setPointerCapture(e.pointerId);
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, boton: e.button, shift: e.shiftKey });
      if (this.punteros.size === 2) { this._pinch = this._datosPinch(); this.arrastre = null; this.marco = null; }
      this._movido = false;
      if (this.herramienta === 'seleccionar' && e.button === 0 && !this.espacio && this.punteros.size === 1) {
        const [wx, wy] = this.aMundo(e.clientX, e.clientY);
        const hit = this.cb.tocar(wx / Q, wy / Q);
        if (hit && !e.shiftKey) {
          const enGrupo = this.multi && this.cb.enMulti(hit);
          this.arrastre = { sel: enGrupo ? { tipo: 'multi' } : hit, x0: wx / Q, y0: wy / Q, dq: [0, 0] };
        } else if (!hit) this.marco = { x0: wx, y0: wy, x1: wx, y1: wy, aditivo: e.shiftKey };
      }
    });
    s.addEventListener('pointermove', (e) => {
      const p = this.punteros.get(e.pointerId);
      const [wx, wy] = this.aMundo(e.clientX, e.clientY);
      this.cursorLibre = [wx, wy];
      this.cursor = this._iman([Math.round(wx / Q), Math.round(wy / Q)]);
      this.cb.coords?.(this.cursor[0] * Q, this.cursor[1] * Q);
      if (!p) { this.dibujar(); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 4) this._movido = true;
      if (this.punteros.size === 2 && this._pinch) {
        const d = this._datosPinch();
        this.zoom(d.dist / this._pinch.dist, d.cx, d.cy);
        this.vista.x -= (d.cx - this._pinch.cx) / this.vista.escala; this.vista.y -= (d.cy - this._pinch.cy) / this.vista.escala;
        this._pinch = d; this._aplicarVista(); this._movido = true; return;
      }
      if (this.arrastre && this._movido) { this.arrastre.dq = [Math.round(wx / Q - this.arrastre.x0), Math.round(wy / Q - this.arrastre.y0)]; this.dibujar(); return; }
      if (this.marco && this._movido) { this.marco.x1 = wx; this.marco.y1 = wy; this.dibujar(); return; }
      const panear = this.herramienta === 'mover' || this.espacio || p.boton === 1 || p.boton === 2 || (this._movido && e.pointerType === 'touch');
      if (panear) { this.vista.x -= dx / this.vista.escala; this.vista.y -= dy / this.vista.escala; this._aplicarVista(); }
      this.dibujar();
    });
    const fin = (e) => {
      const p = this.punteros.get(e.pointerId);
      const eraUno = this.punteros.size === 1;
      this.punteros.delete(e.pointerId);
      if (this.punteros.size < 2) this._pinch = null;
      if (this.arrastre) {
        const a = this.arrastre; this.arrastre = null;
        if (this._movido && (a.dq[0] || a.dq[1])) { this.cb.mover(a.sel, a.dq); return; }
      }
      if (this.marco) {
        const m = this.marco; this.marco = null;
        if (this._movido) { this.cb.seleccionarArea({ x0: Math.min(m.x0, m.x1) / Q, y0: Math.min(m.y0, m.y1) / Q, x1: Math.max(m.x0, m.x1) / Q, y1: Math.max(m.y0, m.y1) / Q }, m.aditivo); return; }
      }
      if (p && eraUno && !this._movido && e.type === 'pointerup' && p.boton === 0 && !this.espacio) {
        const [wx, wy] = this.aMundo(e.clientX, e.clientY);
        this._tocar(wx, wy, p.shift);
      }
      this.dibujar();
    };
    s.addEventListener('pointerup', fin);
    s.addEventListener('pointercancel', fin);
    s.addEventListener('pointerleave', () => { if (!this.punteros.size) { this.cursor = null; this.dibujar(); } });
    window.addEventListener('keydown', (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
      if (e.key === ' ') { this.espacio = true; this.svg.style.cursor = 'grab'; e.preventDefault(); return; }
      if (e.key === 'Escape') { this.inicio = null; this.teclado = ''; this._ayuda(); this.dibujar(); return; }
      if (this.herramienta === 'mueble' && e.key === '.') { this.rotMueble = (this.rotMueble + 90) % 360; this.dibujar(); return; }
      if (this.herramienta === 'muro' && this.inicio) {
        if (/^[0-9.,]$/.test(e.key)) { this.teclado += e.key === ',' ? '.' : e.key; this._ayuda(); this.dibujar(); e.preventDefault(); return; }
        if (e.key === 'Backspace' && this.teclado) { this.teclado = this.teclado.slice(0, -1); this._ayuda(); e.preventDefault(); return; }
        if (e.key === 'Enter' && this.teclado) { this._muroPorTeclado(); e.preventDefault(); }
      }
    });
    window.addEventListener('keyup', (e) => { if (e.key === ' ') { this.espacio = false; this.svg.style.cursor = ''; } });
  }
  _datosPinch() {
    const [a, b] = [...this.punteros.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  _muroPorTeclado() {
    const largo = Math.round(parseFloat(this.teclado) / Q);
    this.teclado = '';
    if (!largo || !this.cursor) return this._ayuda();
    const dx = this.cursor[0] - this.inicio[0], dy = this.cursor[1] - this.inicio[1];
    const pedido = Math.abs(dx) >= Math.abs(dy) ? [this.inicio[0] + Math.sign(dx || 1) * largo, this.inicio[1]] : [this.inicio[0], this.inicio[1] + Math.sign(dy || 1) * largo];
    const { fin } = this._ajustado(this.inicio, pedido, false);
    this.cb.agregarMuro(this.inicio, fin);
    this.inicio = fin; this._ayuda(); this.dibujar();
  }

  _tocar(wx, wy, shift) {
    const q = this._iman([Math.round(wx / Q), Math.round(wy / Q)]);
    const qx = wx / Q, qy = wy / Q;
    const h = this.herramienta;
    if (h === 'seleccionar') this.cb.seleccionar(this.cb.tocar(qx, qy), shift);
    else if (h === 'muro') {
      if (!this.inicio) this.inicio = q;
      else {
        const fin = this._orto(this.inicio, q);
        if (fin[0] === this.inicio[0] && fin[1] === this.inicio[1]) this.inicio = null;
        else { const f = this._ajustado(this.inicio, fin, false).fin; this.cb.agregarMuro(this.inicio, f); this.inicio = f; }
      }
      this.teclado = ''; this._ayuda(); this.dibujar();
    } else if (h === 'cota') {
      if (!this.inicio) this.inicio = q;
      else { if (q[0] !== this.inicio[0] || q[1] !== this.inicio[1]) this.cb.agregarCota(this.inicio, q); this.inicio = null; }
      this._ayuda(); this.dibujar();
    } else if (h === 'texto') this.cb.agregarTexto(Math.round(qx), Math.round(qy));
    else if (h === 'punto') this.cb.agregarPunto(this.tipoPunto, Math.round(wx / 0.05) * 0.05, Math.round(wy / 0.05) * 0.05);
    else if (h === 'rect' || h === 'terraza' || h === 'lote') {
      if (!this.inicio) this.inicio = q;
      else {
        if (q[0] !== this.inicio[0] && q[1] !== this.inicio[1]) ({ rect: this.cb.agregarRectangulo, terraza: this.cb.agregarTerraza, lote: this.cb.agregarLote })[h](this.inicio, h === 'rect' ? this._ajustado(this.inicio, q, true).fin : q);
        this.inicio = null;
      }
      this._ayuda(); this.dibujar();
    } else if (h === 'puerta' || h === 'ventana' || h === 'vano') this.cb.agregarAbertura(h, qx, qy);
    else if (h === 'ambiente') this.cb.agregarAmbiente(q[0], q[1]);
    else if (h === 'mueble') this.cb.agregarMueble(this.mueble, Math.round(qx), Math.round(qy), this.rotMueble);
    else if (h === 'borrar') this.cb.borrar(qx, qy);
  }
  _orto(a, b) { return Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]]; }

  // ---------- dibujo ----------
  actualizar(proy, res, inst) { this.proy = proy; this.res = res; this.inst = inst; this.dibujar(); }

  dibujar() {
    if (!this.res || !this.proy) return;
    const { tramos, columnas, caja } = this.res;
    const e = this.vista.escala, lw = 1 / e;
    const C = { r1: css('--rejilla1'), r2: css('--rejilla2'), muro: css('--muro') || '#374151', texto: css('--texto'), texto2: css('--texto2'), acento: css('--acento'), lienzo: css('--lienzo') };
    const out = [];
    out.push(`<defs>
      <pattern id="g1" width="${Q}" height="${Q}" patternUnits="userSpaceOnUse"><path d="M ${Q} 0 L 0 0 0 ${Q}" fill="none" stroke="${C.r1}" stroke-width="${lw}"/></pattern>
      <pattern id="g4" width="1" height="1" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="url(#g1)"/><path d="M 1 0 L 0 0 0 1" fill="none" stroke="${C.r2}" stroke-width="${lw}"/></pattern>
      <pattern id="achurado" width="0.12" height="0.12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.12" stroke="${C.muro}" stroke-width="0.02"/></pattern>
      <pattern id="piso" width="0.5" height="0.5" patternUnits="userSpaceOnUse"><rect width="0.5" height="0.5" fill="none" stroke="${C.r2}" stroke-width="${lw * 0.8}"/></pattern>
    </defs>
    <rect x="-1000" y="-1000" width="2000" height="2000" fill="url(#g4)"/>`);
    // Lote
    const l = this.proy.lote;
    if (l) {
      const r = normRect(l), a = areaConstruible(l);
      out.push(`<rect x="${r.x0 * Q}" y="${r.y0 * Q}" width="${(r.x1 - r.x0) * Q}" height="${(r.y1 - r.y0) * Q}" fill="#16a34a" fill-opacity=".05" stroke="#16a34a" stroke-width="${2 * lw}" stroke-dasharray="${0.4} ${0.12} ${0.06} ${0.12}"/>`);
      out.push(`<rect x="${a.x0}" y="${a.y0}" width="${a.x1 - a.x0}" height="${a.y1 - a.y0}" fill="none" stroke="#16a34a" stroke-opacity=".6" stroke-width="${lw}" stroke-dasharray="${0.15} ${0.1}"/>`);
      out.push(`<text x="${r.x0 * Q + 0.2}" y="${r.y0 * Q + 0.45}" font-size="${Math.max(0.22, 12 / e)}" fill="#16a34a" font-weight="700">LOTE ${fmt((r.x1 - r.x0) * Q)} × ${fmt((r.y1 - r.y0) * Q)} m</text>`);
      if (Number(this.proy.config.muroPerimetral)) {
        const pw = (Number(this.proy.config.portonAncho) || 3), cx = (r.x0 + r.x1) * Q / 2;
        const X0 = r.x0 * Q, X1 = r.x1 * Q, Y0 = r.y0 * Q, Y1 = r.y1 * Q;
        out.push(`<polyline points="${cx - pw / 2},${Y1} ${X0},${Y1} ${X0},${Y0} ${X1},${Y0} ${X1},${Y1} ${cx + pw / 2},${Y1}" fill="none" stroke="${C.muro}" stroke-width="0.12"/>`);
        out.push(`<text x="${cx}" y="${Y1 + 0.45}" font-size="${Math.max(0.2, 11 / e)}" text-anchor="middle" fill="${C.texto2}">PORTÓN ${fmt(pw)} m</text>`);
      }
    }
    // Piso interior (en modo arquitectónico)
    if (this.modo === 'arq' && caja) out.push(`<rect x="${caja.minX * Q}" y="${caja.minY * Q}" width="${caja.ancho}" height="${caja.fondo}" fill="${C.lienzo}"/><rect x="${caja.minX * Q}" y="${caja.minY * Q}" width="${caja.ancho}" height="${caja.fondo}" fill="url(#piso)"/>`);
    // Terrazas
    for (const t of this.proy.terrazas || []) {
      const r = normRect(t);
      out.push(`<rect x="${r.x0 * Q}" y="${r.y0 * Q}" width="${(r.x1 - r.x0) * Q}" height="${(r.y1 - r.y0) * Q}" fill="#d6b98c" fill-opacity=".22" stroke="#a07c55" stroke-width="${1.5 * lw}" stroke-dasharray="${0.2} ${0.1}"/>`);
      for (const p of postesTerraza(t, this.proy.muros)) out.push(`<rect x="${p[0] * Q - 0.075}" y="${p[1] * Q - 0.075}" width="0.15" height="0.15" fill="#7c5a3a"/>`);
      out.push(`<text x="${(r.x0 + r.x1) * Q / 2}" y="${(r.y0 + r.y1) * Q / 2}" font-size="${Math.max(0.2, 11 / e)}" text-anchor="middle" fill="#7c5a3a" font-weight="600">${esc(t.nombre || 'TERRAZA')}</text>`);
    }
    // Muebles
    const tinta = C.texto2;
    for (const m of this.proy.muebles || []) {
      if (!MUEBLES[m.tipo]) continue;
      out.push(`<g transform="translate(${m.x * Q} ${m.y * Q}) rotate(${m.rot || 0})" opacity=".85">${dibujo2D(m.tipo, tinta, 'none')}</g>`);
    }
    // Selección (debajo)
    out.push(this._resaltados());
    const grosor = 0.12;
    for (const t of tramos) {
      const [x1, y1] = [t.p1[0] * Q, t.p1[1] * Q], [x2, y2] = [t.p2[0] * Q, t.p2[1] * Q];
      const col = this.modo === 'piezas' ? (LOSETA_POR_Q[t.largo]?.color || '#c0392b') : C.muro;
      const g = this.modo === 'piezas' ? grosor : 0.1;
      const banda = (fill, op = 1) => t.horizontal
        ? `<rect x="${x1}" y="${y1 - g / 2}" width="${x2 - x1}" height="${g}" fill="${fill}" fill-opacity="${op}"/>`
        : `<rect x="${x1 - g / 2}" y="${y1}" width="${g}" height="${y2 - y1}" fill="${fill}" fill-opacity="${op}"/>`;
      if (t.tipo === 'muro') out.push(banda(col));
      else if (t.tipo === 'ventana') {
        out.push(banda(col, 0.18));
        out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0ea5e9" stroke-width="0.03"/>`);
        const o = 0.045; out.push(t.horizontal ? `<line x1="${x1}" y1="${y1 - o}" x2="${x2}" y2="${y2 - o}" stroke="#0ea5e9" stroke-width="${lw}"/><line x1="${x1}" y1="${y1 + o}" x2="${x2}" y2="${y2 + o}" stroke="#0ea5e9" stroke-width="${lw}"/>` : `<line x1="${x1 - o}" y1="${y1}" x2="${x2 - o}" y2="${y2}" stroke="#0ea5e9" stroke-width="${lw}"/><line x1="${x1 + o}" y1="${y1}" x2="${x2 + o}" y2="${y2}" stroke="#0ea5e9" stroke-width="${lw}"/>`);
      } else if (t.tipo === 'puerta') {
        const { hoja, arco } = trazoPuerta(t), col = t.choca?.length ? '#ef4444' : null;
        out.push(`<path d="${arco}" fill="${col || C.acento}" fill-opacity="${col ? 0.15 : 0.05}" stroke="${col || C.texto2}" stroke-width="${1.2 * lw}"/>`);
        out.push(`<path d="${hoja}" stroke="${col || C.texto}" stroke-width="${2.2 * lw}"/>`);
      } else if (t.tipo === 'vano') out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.texto2}" stroke-dasharray="0.08 0.08" stroke-width="0.02"/>`);
      else out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ef4444" stroke-dasharray="0.1 0.06" stroke-width="${grosor * 1.4}"/>`);
      if (this.cotas && e > 34 && t.tipo !== 'vano') {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        const fs = Math.min(0.19, 10.5 / e);
        const tx = t.horizontal ? `x="${mx}" y="${my - 0.14}"` : `x="${mx - 0.14}" y="${my}" transform="rotate(-90 ${mx - 0.14} ${my})"`;
        out.push(`<text ${tx} font-size="${fs}" text-anchor="middle" fill="${t.tipo === 'error' ? '#ef4444' : C.texto2}">${fmt(t.largo * Q)}</text>`);
      }
    }
    const s = COLUMNA.seccion;
    for (const c of columnas) out.push(`<rect x="${c.p[0] * Q - s / 2}" y="${c.p[1] * Q - s / 2}" width="${s}" height="${s}" fill="${this.modo === 'piezas' ? '#111' : C.texto}"/>`);
    // Nombres de cuartos con área
    const areas = this.cb.areas?.() || {};
    for (const a of this.proy.ambientes) {
      const fs = Math.max(0.2, 12.5 / e);
      out.push(`<text x="${a.x * Q}" y="${a.y * Q}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="${C.texto}" letter-spacing="0.01">${esc(a.nombre.toUpperCase())}</text>`);
      if (areas[a.id]) out.push(`<text x="${a.x * Q}" y="${a.y * Q + fs * 1.15}" font-size="${fs * 0.8}" text-anchor="middle" fill="${C.texto2}">${areas[a.id].toFixed(2)} m²</text>`);
    }
    // Cotas generales
    if (caja) {
      const fs = Math.max(0.2, 11.5 / e);
      const y = caja.minY * Q - 0.6, x = caja.minX * Q - 0.6;
      const tick = (x0, y0, ang) => `<line x1="${x0 - 0.08}" y1="${y0 + 0.08}" x2="${x0 + 0.08}" y2="${y0 - 0.08}" stroke="${C.texto2}" stroke-width="${1.4 * lw}" transform="rotate(${ang} ${x0} ${y0})"/>`;
      out.push(`<line x1="${caja.minX * Q}" y1="${y}" x2="${caja.maxX * Q}" y2="${y}" stroke="${C.texto2}" stroke-width="${lw}"/>${tick(caja.minX * Q, y, 0)}${tick(caja.maxX * Q, y, 0)}`);
      out.push(`<text x="${(caja.minX + caja.maxX) * Q / 2}" y="${y - 0.14}" font-size="${fs}" text-anchor="middle" fill="${C.texto}" font-weight="600">${fmt(caja.ancho)} m</text>`);
      out.push(`<line x1="${x}" y1="${caja.minY * Q}" x2="${x}" y2="${caja.maxY * Q}" stroke="${C.texto2}" stroke-width="${lw}"/>${tick(x, caja.minY * Q, 90)}${tick(x, caja.maxY * Q, 90)}`);
      const my = (caja.minY + caja.maxY) * Q / 2;
      out.push(`<text x="${x - 0.14}" y="${my}" font-size="${fs}" text-anchor="middle" fill="${C.texto}" font-weight="600" transform="rotate(-90 ${x - 0.14} ${my})">${fmt(caja.fondo)} m</text>`);
    }
    // Anotaciones manuales
    for (const an of this.proy.anotaciones || []) out.push(dibujarAnotacion(an, C.acento2 || '#be185d', e, lw));
    // Capa de instalaciones
    if ((this.capaInst || this.herramienta === 'punto') && this.inst) {
      for (const p of [...this.inst.elec, ...this.inst.hidro]) out.push(simboloInst(p, e));
    }
    // Arrastre
    if (this.arrastre && (this.arrastre.dq[0] || this.arrastre.dq[1])) out.push(this.cb.previa(this.arrastre.sel, this.arrastre.dq));
    // Marco de selección
    if (this.marco) {
      const m = this.marco;
      out.push(`<rect x="${Math.min(m.x0, m.x1)}" y="${Math.min(m.y0, m.y1)}" width="${Math.abs(m.x1 - m.x0)}" height="${Math.abs(m.y1 - m.y0)}" fill="${C.acento}" fill-opacity=".08" stroke="${C.acento}" stroke-width="${lw}" stroke-dasharray="${4 * lw} ${3 * lw}"/>`);
    }
    out.push(this._previaHerramienta(C, e, lw, grosor));
    this.svg.innerHTML = out.join('');
  }

  _resaltados() {
    const out = [];
    const marca = (a, b) => `<line x1="${a[0] * Q}" y1="${a[1] * Q}" x2="${b[0] * Q}" y2="${b[1] * Q}" stroke="#facc15" stroke-opacity=".75" stroke-width="0.34" stroke-linecap="round"/>`;
    const lista = [];
    if (this.sel) lista.push(this.sel);
    if (this.multi) {
      for (const id of this.multi.muros) lista.push({ tipo: 'muro', muro: id });
      for (const id of this.multi.ambientes) lista.push({ tipo: 'ambiente', id });
      for (const id of this.multi.muebles) lista.push({ tipo: 'mueble', id });
      for (const id of this.multi.terrazas) lista.push({ tipo: 'terraza', id });
    }
    for (const s of lista) {
      if (s.tipo === 'muro' || s.tipo === 'abertura') {
        const m = this.proy.muros.find((x) => x.id === s.muro); if (!m) continue;
        let a = m.a, b = m.b;
        if (s.tipo === 'abertura') {
          const ab = m.aberturas.find((x) => x.id === s.id);
          if (ab) { const h = m.a[1] === m.b[1]; a = h ? [m.a[0] + ab.pos, m.a[1]] : [m.a[0], m.a[1] + ab.pos]; b = h ? [a[0] + ab.ancho, a[1]] : [a[0], a[1] + ab.ancho]; }
        }
        out.push(marca(a, b));
      } else if (s.tipo === 'ambiente') { const am = this.proy.ambientes.find((x) => x.id === s.id); if (am) out.push(`<circle cx="${am.x * Q}" cy="${am.y * Q - 0.08}" r="0.5" fill="#facc15" fill-opacity=".45"/>`); }
      else if (s.tipo === 'mueble') { const mu = (this.proy.muebles || []).find((x) => x.id === s.id); const d = mu && MUEBLES[mu.tipo]; if (d) out.push(`<rect x="${-d.w / 2 - 0.06}" y="${-d.d / 2 - 0.06}" width="${d.w + 0.12}" height="${d.d + 0.12}" fill="#facc15" fill-opacity=".35" transform="translate(${mu.x * Q} ${mu.y * Q}) rotate(${mu.rot || 0})"/>`); }
      else if (s.tipo === 'terraza') { const t = (this.proy.terrazas || []).find((x) => x.id === s.id); if (t) { const r = normRect(t); out.push(`<rect x="${r.x0 * Q}" y="${r.y0 * Q}" width="${(r.x1 - r.x0) * Q}" height="${(r.y1 - r.y0) * Q}" fill="#facc15" fill-opacity=".25" stroke="#facc15" stroke-width="0.08"/>`); } }
      else if (s.tipo === 'punto') { const p = this.inst && [...this.inst.elec, ...this.inst.hidro].find((x) => x.clave === s.clave); if (p) out.push(`<circle cx="${p.p[0]}" cy="${p.p[1]}" r="0.32" fill="#facc15" fill-opacity=".55"/>`); }
      else if (s.tipo === 'anotacion') { const an = (this.proy.anotaciones || []).find((x) => x.id === s.id); if (an) out.push(an.tipo === 'texto' ? `<circle cx="${an.x * Q}" cy="${an.y * Q}" r="0.4" fill="#facc15" fill-opacity=".5"/>` : marca(an.a, an.b)); }
      else if (s.tipo === 'lote' && this.proy.lote) { const r = normRect(this.proy.lote); out.push(`<rect x="${r.x0 * Q}" y="${r.y0 * Q}" width="${(r.x1 - r.x0) * Q}" height="${(r.y1 - r.y0) * Q}" fill="none" stroke="#facc15" stroke-width="0.12"/>`); }
    }
    return out.join('');
  }

  _previaHerramienta(C, e, lw, grosor) {
    const out = [];
    const h = this.herramienta;
    if (!this.cursor) return '';
    if (['muro', 'rect', 'terraza', 'lote'].includes(h)) {
      let c = this.inicio && h === 'muro' ? this._orto(this.inicio, this.cursor) : this.cursor, piezas = '';
      const i = this.inicio;
      if (i && ((h === 'muro' && (c[0] !== i[0] || c[1] !== i[1])) || (h === 'rect' && c[0] !== i[0] && c[1] !== i[1]))) ({ fin: c, svg: piezas } = this._ajustado(i, c, h === 'rect'));
      // Guías de alineación con esquinas existentes
      for (const p of this._puntosImanes()) {
        if (p[0] === c[0] && p[1] !== c[1]) out.push(`<line x1="${p[0] * Q}" y1="${p[1] * Q}" x2="${c[0] * Q}" y2="${c[1] * Q}" stroke="#ec4899" stroke-width="${lw}" stroke-dasharray="${3 * lw} ${3 * lw}"/>`);
        if (p[1] === c[1] && p[0] !== c[0]) out.push(`<line x1="${p[0] * Q}" y1="${p[1] * Q}" x2="${c[0] * Q}" y2="${c[1] * Q}" stroke="#ec4899" stroke-width="${lw}" stroke-dasharray="${3 * lw} ${3 * lw}"/>`);
        if (p[0] === c[0] && p[1] === c[1]) out.push(`<rect x="${p[0] * Q - 6 * lw}" y="${p[1] * Q - 6 * lw}" width="${12 * lw}" height="${12 * lw}" fill="none" stroke="#ec4899" stroke-width="${2 * lw}"/>`);
      }
      out.push(`<circle cx="${c[0] * Q}" cy="${c[1] * Q}" r="${4.5 * lw}" fill="${C.acento}"/>`);
      if (this.inicio) {
        const [ax, ay] = [this.inicio[0] * Q, this.inicio[1] * Q], [bx, by] = [c[0] * Q, c[1] * Q];
        if (h === 'muro') {
          const L = Math.abs(bx - ax) + Math.abs(by - ay);
          out.push(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${C.acento}" stroke-opacity=".6" stroke-width="${grosor}"/>`);
          out.push(this._etiqueta((ax + bx) / 2, (ay + by) / 2 - 0.35, this.teclado ? `${this.teclado} m ⏎` : `${fmt(L)} m`, C, e));
        } else {
          const col = h === 'lote' ? '#16a34a' : h === 'terraza' ? '#a07c55' : C.acento;
          out.push(`<rect x="${Math.min(ax, bx)}" y="${Math.min(ay, by)}" width="${Math.abs(bx - ax)}" height="${Math.abs(by - ay)}" fill="${col}" fill-opacity=".08" stroke="${col}" stroke-width="${h === 'rect' ? grosor : 2 * lw}" stroke-opacity=".7"/>`);
          out.push(this._etiqueta((ax + bx) / 2, (ay + by) / 2, `${fmt(Math.abs(bx - ax))} × ${fmt(Math.abs(by - ay))} m`, C, e));
        }
      }
      out.push(piezas);
      if (this.inicio) out.push(`<circle cx="${this.inicio[0] * Q}" cy="${this.inicio[1] * Q}" r="${6 * lw}" fill="none" stroke="${C.acento}" stroke-width="${2 * lw}"/>`);
    }
    if (h === 'cota') {
      const c = this.cursor;
      out.push(`<circle cx="${c[0] * Q}" cy="${c[1] * Q}" r="${4.5 * lw}" fill="#be185d"/>`);
      if (this.inicio) out.push(dibujarAnotacion({ tipo: 'cota', a: this.inicio, b: c }, '#be185d', e, lw));
    }
    if (h === 'punto' && this.cursorLibre) out.push(`<g opacity=".6">${simboloInst({ tipo: this.tipoPunto, p: this.cursorLibre }, e)}</g>`);
    if (h === 'mueble' && this.cursorLibre && MUEBLES[this.mueble]) {
      const x = Math.round(this.cursorLibre[0] / Q) * Q, y = Math.round(this.cursorLibre[1] / Q) * Q;
      out.push(`<g transform="translate(${x} ${y}) rotate(${this.rotMueble})" opacity=".7">${dibujo2D(this.mueble, C.acento, C.acento + '22')}</g>`);
    }
    return out.join('');
  }
  _etiqueta(x, y, txt, C, e) {
    const fs = Math.max(0.22, 12.5 / e), w = txt.length * fs * 0.58 + fs;
    return `<rect x="${x - w / 2}" y="${y - fs * 0.85}" width="${w}" height="${fs * 1.5}" rx="${fs * 0.35}" fill="${C.acento}"/><text x="${x}" y="${y + fs * 0.12}" font-size="${fs}" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="middle">${txt}</text>`;
  }
}

// Cota libre o nota de texto (coordenadas en q)
export function dibujarAnotacion(an, col, e, lw) {
  const fs = Math.max(0.2, 11.5 / e);
  if (an.tipo === 'texto') return `<text x="${an.x * Q}" y="${an.y * Q}" font-size="${fs * (an.tam || 1)}" fill="${col}" font-weight="600" text-anchor="middle">${esc(an.texto || '')}</text>`;
  const [ax, ay] = [an.a[0] * Q, an.a[1] * Q], [bx, by] = [an.b[0] * Q, an.b[1] * Q];
  const L = Math.hypot(bx - ax, by - ay); if (!L) return '';
  const nx = -(by - ay) / L * 0.08, ny = (bx - ax) / L * 0.08;
  const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI, rot = ang > 90 || ang < -90 ? ang + 180 : ang;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  return `<g stroke="${col}" stroke-width="${1.3 * lw}"><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/><line x1="${ax - nx}" y1="${ay - ny}" x2="${ax + nx}" y2="${ay + ny}"/><line x1="${bx - nx}" y1="${by - ny}" x2="${bx + nx}" y2="${by + ny}"/></g>`
    + `<text x="${mx}" y="${my}" dy="${-0.1}" font-size="${fs}" fill="${col}" font-weight="700" text-anchor="middle" transform="rotate(${rot} ${mx} ${my})">${fmt(L)}${an.texto ? ' ' + esc(an.texto) : ''}</text>`;
}
// Símbolo de punto eléctrico o sanitario (coordenadas en metros)
export function simboloInst(pt, e) {
  const [x, y] = pt.p, r = 0.13, k = pt.movido || pt.extra ? '#be185d' : '#d97706', az = pt.movido || pt.extra ? '#be185d' : '#0284c7';
  const lw = 1.4 / e;
  if (pt.tipo === 'luz') return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${k}" stroke-width="${lw}"/><path d="M${x - r * 0.7} ${y - r * 0.7}L${x + r * 0.7} ${y + r * 0.7}M${x - r * 0.7} ${y + r * 0.7}L${x + r * 0.7} ${y - r * 0.7}" stroke="${k}" stroke-width="${lw}"/>`;
  if (pt.tipo === 'toma' || pt.tipo === 'gfci') return `<circle cx="${x}" cy="${y}" r="${r * 0.75}" fill="#fff" stroke="${k}" stroke-width="${lw}"/><path d="M${x - 0.04} ${y - 0.05}v0.1M${x + 0.04} ${y - 0.05}v0.1" stroke="${k}" stroke-width="${lw}"/>${pt.tipo === 'gfci' ? `<text x="${x}" y="${y - 0.15}" font-size="0.12" text-anchor="middle" fill="${k}" font-weight="700">GFCI</text>` : ''}${pt.dedicado ? `<text x="${x}" y="${y - 0.15}" font-size="0.12" text-anchor="middle" fill="${k}" font-weight="700">${pt.dedicado.slice(0, 4).toUpperCase()}</text>` : ''}`;
  if (pt.tipo === 'apagador') return `<text x="${x}" y="${y + 0.07}" font-size="0.22" text-anchor="middle" fill="${k}" font-weight="800">S</text>`;
  const letra = { inodoro: 'WC', lavamanos: 'LV', ducha: 'DU', lavatrastos: 'LT', lavandero: 'PI', lavadora: 'LA' }[pt.tipo] || 'H';
  return `<rect x="${x - 0.16}" y="${y - 0.12}" width="0.32" height="0.24" rx="0.05" fill="#fff" stroke="${az}" stroke-width="${lw}"/><text x="${x}" y="${y + 0.05}" font-size="0.13" text-anchor="middle" fill="${az}" font-weight="700">${letra}</text>`;
}

export function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
export { NS };
