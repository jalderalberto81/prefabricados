// Base de dibujo de las láminas: la hoja, las cotas, los ejes, los rótulos y los símbolos.
// Las posiciones van en metros de la casa; lo que es "de papel" (letras, separación de cotas, globos) va en mm × h.u,
// así todo sale del tamaño correcto a cualquier escala.
import { Q } from './catalogo.js';
import { MUEBLES, dibujo2D } from './muebles.js';
import { hojaPuerta, cajaMueble } from './puertas.js';

export const FT = 0.92; // relación alto de texto (mm) → tamaño de letra
export const M = (q) => q * Q;
export const ESCALAS = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500];

// Ancho de las letras Helvetica (milésimas del tamaño), del espacio a la ~
const LETRAS = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
export function anchoLetras(s, negrita = false) {
  let t = 0; for (const c of String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')) t += LETRAS[c.charCodeAt(0) - 32] || 556;
  return t / 1000 * (negrita ? 1.07 : 1);
}

// Tamaño de papel (horizontal), en mm, y cuánto queda para el dibujo después del cajetín y la columna de notas
export const PAPELES = { carta: [279.4, 215.9, 'carta'], tabloide: [431.8, 279.4, 'tabloide 11×17"'], archd: [914.4, 609.6, '24×36" (ARCH D)'] };
export function medidasLamina(papel) {
  const [PW, PH, nombre] = PAPELES[papel] || PAPELES.carta, k = PW > 800 ? 2 : PW > 400 ? 1.25 : 1, MG = 8 * (k > 1.5 ? 1.5 : 1), HC = 21 * k, COL = 64 * k;
  return { PW, PH, nombre, k, MG, HC, COL, w: PW - 2 * MG - COL - 9 * k, h: PH - 2 * MG - HC - 6 * k };
}

let U = 0.1; // metros de casa por mm de papel (1:100)
// Dibuja la hoja a la escala más grande que cabe en el papel
export function aEscala(ancho, alto, hacer) {
  let h = null, min = 0; // lo que mide el dibujo solo puede crecer con la escala: las que ya se sabe que no alcanzan se saltan
  for (const e of ESCALAS) {
    if (e < min && e !== ESCALAS.at(-1)) continue;
    U = e / 1000; h = hacer(); h.esc = e;
    const b = h.bbox(); if ((b.x1 - b.x0) / U <= ancho && (b.y1 - b.y0) / U <= alto) break;
    min = Math.max((b.x1 - b.x0) / ancho, (b.y1 - b.y0) / alto) * 1000;
  }
  U = 0.1;
  return h;
}

export class Hoja {
  constructor(codigo, titulo, capa = 'GENERAL') { this.codigo = codigo; this.titulo = titulo; this.prims = []; this.leyenda = []; this.tabla = null; this.notas = []; this.capa = capa; this.u = U; this.letra = 1; }
  _p(o) { this.prims.push({ capa: this.capa, ...o }); return this; }
  linea(a, b, o = {}) { return this._p({ t: 'linea', a, b, w: 0.25, c: '#222222', ...o }); }
  poli(pts, o = {}) { return this._p({ t: 'poli', pts, w: 0.25, c: '#222222', ...o }); }
  rect(x, y, w, h, o = {}) { return this._p({ t: 'rect', x, y, w: w, h, lw: 0.25, stroke: '#222222', ...o }); }
  circulo(c, r, o = {}) { return this._p({ t: 'circulo', c, r, lw: 0.25, stroke: '#222222', ...o }); }
  // Letra mínima de 1.8 mm para que se lea impresa; `letra` agranda la de esquemas y detalles
  texto(p, s, o = {}) { const alto = o.h ?? 2.2; return this._p({ t: 'texto', p, s: String(s), align: 'center', c: '#111111', ...o, h: (alto >= 1.5 ? Math.max(1.8, alto) : alto) * this.letra }); }
  arco(c, r, a1, a2, o = {}) {
    const pts = []; const n = 14;
    for (let i = 0; i <= n; i++) { const a = (a1 + (a2 - a1) * i / n) * Math.PI / 180; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    return this.poli(pts, o);
  }
  // Cota horizontal o vertical con rayita a 45°, como se acota en arquitectura. `off` en metros; o.mm = separación en mm de papel
  cota(a, b, txt, off = 0.5, o = {}) {
    const hor = Math.abs(b[1] - a[1]) < 1e-6, d = o.mm !== undefined ? o.mm * this.u : off, k = 0.9 * this.u, th = Math.max(1.8, o.h || 2), sep = (th * 0.5 + 0.6) * this.u, c = o.c || '#333333';
    const P = (q) => (hor ? [q[0], a[1] + d] : [a[0] + d, q[1]]), A = P(a), B = P(b), L = Math.abs(hor ? B[0] - A[0] : B[1] - A[1]), s = Math.sign(d) || 1;
    this.linea(A, B, { w: 0.13, c });
    for (const [q, z] of [[A, a], [B, b]]) {
      this.linea([q[0] - k, q[1] + k], [q[0] + k, q[1] - k], { w: 0.3, c });
      const lejos = Math.min(Math.abs(d), 2.2 * this.u); // línea de referencia corta
      if (Math.abs(d) > 0.02) this.linea(hor ? [q[0], q[1] + s * k] : [q[0] + s * k, q[1]], hor ? [q[0], q[1] - s * lejos] : [q[0] - s * lejos, q[1]], { w: 0.1, c });
    }
    // si no cabe entre las rayitas, el texto sube un renglón
    const cabe = anchoLetras(txt) * th * FT * this.u < L - 0.4 * this.u, e = cabe ? sep : sep + th * 1.05 * this.u;
    this.texto(hor ? [(A[0] + B[0]) / 2, A[1] - e] : [A[0] - e, (A[1] + B[1]) / 2], txt, { h: th, c: '#111111', ...(hor ? {} : { rot: 90 }) });
    return this;
  }
  bbox(de = 0, a = this.prims.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const p of this.prims.slice(de, a)) {
      if (p.t === 'linea') { add(...p.a); add(...p.b); }
      else if (p.t === 'poli') p.pts.forEach((q) => add(...q));
      else if (p.t === 'rect') { add(p.x, p.y); add(p.x + p.w, p.y + p.h); }
      else if (p.t === 'circulo') { add(p.c[0] - p.r, p.c[1] - p.r); add(p.c[0] + p.r, p.c[1] + p.r); }
      else if (p.t === 'texto') {
        const w = anchoLetras(p.s, p.bold) * p.h * FT * this.u, m = p.h * 0.5 * this.u, i = p.align === 'left' ? 0 : p.align === 'right' ? -w : -w / 2;
        if (p.rot) { add(p.p[0] - m, p.p[1] - w / 2); add(p.p[0] + m, p.p[1] + w / 2); } else { add(p.p[0] + i, p.p[1] - m); add(p.p[0] + i + w, p.p[1] + m); }
      }
    }
    const m = 2 * this.u;
    return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
  }
}

// Agranda f veces (desde el punto o) y corre d los dibujos hechos a partir del número `de`; las letras no cambian
export function mover(h, de, f, o = [0, 0], d = [0, 0], hasta = h.prims.length) {
  const T = (p) => [o[0] + (p[0] - o[0]) * f + d[0], o[1] + (p[1] - o[1]) * f + d[1]];
  for (let i = de; i < hasta; i++) {
    const p = h.prims[i];
    h.prims[i] = p.t === 'linea' ? { ...p, a: T(p.a), b: T(p.b) } : p.t === 'poli' ? { ...p, pts: p.pts.map(T) } : p.t === 'texto' ? { ...p, p: T(p.p) } : p.t === 'circulo' ? { ...p, c: T(p.c), r: p.r * f }
      : { ...p, x: T([p.x, p.y])[0], y: T([p.x, p.y])[1], w: p.w * f, h: p.h * f };
  }
}
// Los detalles conservan su tamaño de papel aunque la planta vaya a 1:125 o menos; si no, sus textos se enciman
export function detalle(h, o, hacer) {
  const f = Math.max(1, h.u / 0.1), de = h.prims.length;
  h.u /= f; hacer(); h.u *= f; if (f > 1) mover(h, de, f, o);
}
export function flecha(h, a, b, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], k = o.punta || 2.4 * h.u;
  h.linea(a, b, { w: 0.25, ...o });
  h.poli([b, [b[0] - u[0] * k - u[1] * k * 0.35, b[1] - u[1] * k + u[0] * k * 0.35], [b[0] - u[0] * k + u[1] * k * 0.35, b[1] - u[1] * k - u[0] * k * 0.35]], { closed: true, fill: o.c || '#222222', w: 0.1, c: o.c || '#222222' });
}

// Curva suave entre dos puntos (conexiones eléctricas)
export function curva(h, a, b, o = {}, k = 0.14) {
  const m = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * k, (a[1] + b[1]) / 2 - (b[0] - a[0]) * k], pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, s = 1 - t; pts.push([s * s * a[0] + 2 * s * t * m[0] + t * t * b[0], s * s * a[1] + 2 * s * t * m[1] + t * t * b[1]]); }
  h.poli(pts, o); return pts;
}

// ---------- Ejes ----------
// Números de izquierda a derecha y letras de arriba hacia abajo, en las paredes que mandan
const ABC = 'ABCDEFGHJKLMNPQRSTUVW';
export function ejesDe(res) {
  const c = res.caja, sacar = (hor) => {
    const largo = new Map(), k = hor ? 1 : 0;
    for (const t of res.tramos) if (t.horizontal === hor && t.tipo !== 'vano') largo.set(t.p1[k], (largo.get(t.p1[k]) || 0) + t.largo);
    const ext = hor ? [c.minY, c.maxY] : [c.minX, c.maxX];
    const orden = [...largo].filter(([v, l]) => ext.includes(v) || l >= 6).sort((a, b) => ext.includes(b[0]) - ext.includes(a[0]) || b[1] - a[1]), ok = [];
    for (const [v] of orden) if (ok.every((q) => Math.abs(q - v) >= 3)) ok.push(v);
    return ok.sort((a, b) => a - b).map((v, i) => ({ v: M(v), n: hor ? ABC[i % ABC.length] : String(i + 1) }));
  };
  return { x: sacar(false), y: sacar(true) };
}
// Globos arriba y a la izquierda. marco = lo que ocupa el dibujo; mm = distancia de papel hasta el globo
export function dibujarEjes(h, res, marco, { mm = 24, cruzar = false } = {}) {
  const e = ejesDe(res), r = 3 * h.u, c = res.caja, G = '#7a828c', o = { w: 0.13, c: G, dash: true };
  const poner = (lista, hor) => {
    let ant = -Infinity;
    for (const q of lista) {
      const pegado = q.v - ant < 2 * r + 0.6 * h.u, lejos = mm * h.u + (pegado ? 2 * r + 1.2 * h.u : 0), b = hor ? marco[0] - lejos : marco[1] - lejos;
      if (!pegado) ant = q.v; else ant = -Infinity;
      const fin = cruzar ? (hor ? M(c.maxX) + 0.4 : M(c.maxY) + 0.4) : (hor ? M(c.minX) : M(c.minY)) - 1.5 * h.u;
      if (hor) { h.linea([b, q.v], [fin, q.v], o); h.circulo([b - r, q.v], r, { fill: '#ffffff', stroke: '#111111', lw: 0.25 }); h.texto([b - r, q.v], q.n, { h: 3, bold: true }); }
      else { h.linea([q.v, b], [q.v, fin], o); h.circulo([q.v, b - r], r, { fill: '#ffffff', stroke: '#111111', lw: 0.25 }); h.texto([q.v, b - r], q.n, { h: 3, bold: true }); }
    }
  };
  poner(e.x, false); poner(e.y, true);
  return e;
}
// Cadena de cotas entre posiciones. hor = se mide a lo ancho; fijo = de dónde se separa
export function cadena(h, pos, hor, fijo, mm, o = {}) {
  const v = [...new Set(pos.map((x) => +x.toFixed(3)))].sort((a, b) => a - b);
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > 0.05) h.cota(hor ? [v[i - 1], fijo] : [fijo, v[i - 1]], hor ? [v[i], fijo] : [fijo, v[i]], (v[i] - v[i - 1]).toFixed(2), 0, { h: 1.7, ...o, mm });
}

// ---------- Rótulos ----------
// Título bajo el dibujo, con su escala; a la derecha la escala gráfica
export function tituloDibujo(h, x, y, n, texto, grafica = true, esc = h.u * 1000) {
  const u = h.u, r = 3.6 * u;
  h.circulo([x + r, y], r, { fill: '#ffffff', stroke: '#111111', lw: 0.35 }); h.texto([x + r, y], n, { h: 3.2, bold: true });
  const w = Math.max(anchoLetras(texto, true) * 3.4 * FT * h.letra, 34) * u;
  h.texto([x + 2 * r + 1.6 * u, y - 2.2 * u], texto, { h: 3.4, bold: true, align: 'left' });
  h.linea([x + 2 * r, y], [x + 2 * r + w + 4 * u, y], { w: 0.4, c: '#111111' });
  h.texto([x + 2 * r + 1.6 * u, y + 2.2 * u], `ESCALA 1:${Math.round(esc)}`, { h: 2, align: 'left', c: '#444444' });
  const fin = x + 2 * r + w + 12 * u; if (!grafica) return fin;
  const paso = u >= 0.2 ? 2 : 1;
  for (let i = 0; i < 4; i++) h.rect(fin + i * paso, y - 0.6 * u, paso, 1.2 * u, { fill: i % 2 ? '#ffffff' : '#111111', stroke: '#111111', lw: 0.15 });
  for (let i = 0; i <= 4; i += 2) h.texto([fin + i * paso, y + 2.2 * u], `${i * paso}${i === 4 ? ' m' : ''}`, { h: 1.7 });
  return fin + 4 * paso + 6 * u;
}

const choca = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
// Lo que un rótulo no debe tapar: muebles y barrido de puertas
export function estorbos(proy, res) {
  const out = (proy.muebles || []).filter((m) => MUEBLES[m.tipo]).map((m) => cajaMueble(m).map(M));
  for (const t of res.tramos) if (t.tipo === 'puerta') { const j = hojaPuerta(t), a = [M(j.p[0]), M(j.p[1])], b = [a[0] + (j.u[0] + j.v[0]) * M(t.largo), a[1] + (j.u[1] + j.v[1]) * M(t.largo)]; out.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); }
  return out;
}
// Nombre de cada cuarto en el lugar más libre, partido en dos renglones si el cuarto es angosto
export function rotularCuartos(h, amb, { alto = 2.4, area = true, evitar = [], fondo = true, c = '#111111' } = {}) {
  const u = h.u, puestos = [];
  for (const a of amb.ambientes) {
    if (a.auto) continue;
    const nombre = a.nombre.toUpperCase(), p = nombre.split(' '), k = Math.ceil(p.length / 2), al = area ? `${a.area.toFixed(2)} m²` : null;
    const cortes = [[nombre], ...(p.length > 1 ? [[p.slice(0, k).join(' '), p.slice(k).join(' ')]] : [])], angosto = Math.min(a.rect.x1 - a.rect.x0, a.rect.y1 - a.rect.y0) * Q < 1.8;
    // Formas de escribirlo, de la preferida a la más apretada: en dos renglones, más chico, sin área o a lo largo del pasillo
    const formas = cortes.flatMap((ren, i) => [[1, true], [0.85, true], [0.85, false]].flatMap(([f, m2], j) => [false, ...(angosto && !i ? [true] : [])].map((rot) => {
      const t = alto * f, W = (Math.max(...ren.map((r) => anchoLetras(r, true) * t * FT), al && m2 ? anchoLetras(al) * 1.9 * FT : 0) + 1) * u, H = (ren.length * t * 1.25 + (al && m2 ? 2.6 : 0) + 0.6) * u;
      return { ren, t, al: m2 ? al : null, rot, W: rot ? H : W, H: rot ? W : H, pena: i * 0.12 + j * 0.15 + (rot ? 0.3 : 0) };
    })));
    const e = [M(a.etiqueta.x), M(a.etiqueta.y)], enCuarto = (x, y) => amb.celdaRegion.get(`${Math.floor(x / Q + 1e-6)},${Math.floor(y / Q + 1e-6)}`) === a.region;
    const tapa = (b) => [...evitar, ...puestos].reduce((s, q) => s + choca(b, q), 0), caja = (f, x, y) => [x - f.W / 2, y - f.H / 2, x + f.W / 2, y + f.H / 2];
    let mejor = null;
    for (const f of formas) for (let x = M(a.rect.x0) + 0.125; x < M(a.rect.x1); x += 0.125) for (let y = M(a.rect.y0) + 0.125; y < M(a.rect.y1); y += 0.125) {
      const d = Math.hypot(x - e[0], y - e[1]); if (d > 3) continue;
      const b = caja(f, x, y), g = 0.06;
      if (mejor && d * 0.15 + f.pena >= mejor.costo) continue;
      const fuera = [[b[0] - g, b[1] - g], [b[2] + g, b[1] - g], [b[2] + g, b[3] + g], [b[0] - g, b[3] + g], [x, b[1] - g], [x, b[3] + g], [b[0] - g, y], [b[2] + g, y]].filter((q) => !enCuarto(...q)).length;
      const costo = d * 0.15 + f.pena + fuera * 3 + tapa(b) * 6;
      if (!mejor || costo < mejor.costo) mejor = { costo, x, y, b, f };
    }
    mejor ||= { x: e[0], y: e[1], f: formas[0], b: caja(formas[0], ...e) };
    const { x, y, b, f } = mejor;
    if (fondo && tapa(b) < 0.02) h.rect(b[0], b[1], f.W, f.H, { fill: '#ffffff', stroke: 'none' });
    puestos.push(b);
    let v = -(f.rot ? f.W : f.H) / 2 + (0.3 + f.t * 0.62) * u; const en = () => (f.rot ? [x + v, y] : [x, y + v]), giro = f.rot ? { rot: 90 } : {};
    for (const r of f.ren) { h.texto(en(), r, { h: f.t, bold: true, c, ...giro }); v += f.t * 1.25 * u; }
    v += 0.1 * u; if (f.al) h.texto(en(), f.al, { h: 1.9, c: '#444444', ...giro });
  }
  return puestos;
}

// ---------- Muebles y aparatos: los mismos símbolos del editor ----------
export function dibujarMueble(h, m, o = {}) {
  const d = MUEBLES[m.tipo]; if (!d) return;
  const a = ((m.rot || 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), ox = M(m.x), oy = M(m.y), c = o.c || '#5b6470', w = o.w || 0.13, fill = '#ffffff';
  const T = (x, y) => [ox + x * co - y * si, oy + x * si + y * co];
  for (const [, tag, at] of dibujo2D(m.tipo, '#000', '#fff').matchAll(/<(\w+) ([^>]*)\/?>/g)) {
    const v = Object.fromEntries([...at.matchAll(/([\w-]+)="([^"]*)"/g)].map((q) => [q[1], Number(q[2])]));
    if (tag === 'rect') h.poli([T(v.x, v.y), T(v.x + v.width, v.y), T(v.x + v.width, v.y + v.height), T(v.x, v.y + v.height)], { closed: true, fill, c, w });
    else if (tag === 'line') h.linea(T(v.x1, v.y1), T(v.x2, v.y2), { c, w });
    else if (tag === 'circle') h.circulo(T(v.cx, v.cy), v.r, { fill, stroke: c, lw: w });
    else if (tag === 'ellipse') { const pts = []; for (let i = 0; i < 20; i++) { const g = i / 20 * 2 * Math.PI; pts.push(T(v.cx + v.rx * Math.cos(g), v.cy + v.ry * Math.sin(g))); } h.poli(pts, { closed: true, fill, c, w }); }
  }
}
// Cuadrícula de cerámica en baños y lavandería
export function pisoCeramico(h, amb, tipos = ['bano', 'lavanderia']) {
  for (const a of amb.ambientes) {
    if (!tipos.includes(a.tipo)) continue;
    const R = a.rect, n = (R.x1 - R.x0) * (R.y1 - R.y0), celdas = [...amb.celdaRegion.values()].filter((v) => v === a.region).length; if (celdas < n * 0.98 || celdas > n * 1.02) continue;
    const o = { w: 0.07, c: '#b9c0c8' }, paso = 0.33;
    for (let x = M(R.x0) + paso; x < M(R.x1); x += paso) h.linea([x, M(R.y0)], [x, M(R.y1)], o);
    for (let y = M(R.y0) + paso; y < M(R.y1); y += paso) h.linea([M(R.x0), y], [M(R.x1), y], o);
  }
}
// Marca de nivel (triángulo) con su texto
export function nivel(h, p, txt, o = {}) {
  const u = h.u, k = 1.5 * u;
  h.poli([p, [p[0] - k * 0.7, p[1] - k], [p[0] + k * 0.7, p[1] - k]], { closed: true, fill: '#ffffff', c: o.c || '#111111', w: 0.2 });
  h.linea([p[0] - 3 * u, p[1]], [p[0] + 3 * u, p[1]], { w: 0.2, c: o.c || '#111111' });
  h.texto([p[0] + 2 * u, p[1] - 1.7 * u], txt, { h: 1.8, align: 'left', c: o.c || '#111111', bold: o.bold });
}

// Ampliación de una parte del dibujo: recorta la ventana v = [x0, y0, x1, y1] y la repite en o, k veces más grande, con la letra al mismo tamaño
export function ampliar(h, prims, v, o, k) {
  const T = (p) => [o[0] + (p[0] - v[0]) * k, o[1] + (p[1] - v[1]) * k], dentro = (p) => p[0] >= v[0] && p[0] <= v[2] && p[1] >= v[1] && p[1] <= v[3];
  const recta = (a, b) => { // Liang-Barsky
    let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]];
    for (const [p, q] of [[-d[0], a[0] - v[0]], [d[0], v[2] - a[0]], [-d[1], a[1] - v[1]], [d[1], v[3] - a[1]]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) return null; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
    }
    return t1 - t0 > 1e-6 ? [t0, t1].map((t) => [a[0] + d[0] * t, a[1] + d[1] * t]) : null;
  };
  const area = (pts) => { // Sutherland-Hodgman
    let r = pts;
    for (const [e, lim, s] of [[0, v[0], 1], [0, v[2], -1], [1, v[1], 1], [1, v[3], -1]]) {
      const en = (p) => (p[e] - lim) * s >= 0, out = [];
      r.forEach((p, i) => { const q = r[(i + r.length - 1) % r.length]; if (en(p) !== en(q)) { const t = (lim - q[e]) / (p[e] - q[e]); out.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]); } if (en(p)) out.push(p); });
      r = out; if (!r.length) break;
    }
    return r;
  };
  for (const p of prims) {
    if (p.t === 'linea') { const r = recta(p.a, p.b); if (r) h._p({ ...p, a: T(r[0]), b: T(r[1]) }); }
    else if (p.t === 'poli' && p.closed) { const r = area(p.pts); if (r.length > 2) h._p({ ...p, pts: r.map(T) }); }
    else if (p.t === 'poli') { if (p.pts.every(dentro)) h._p({ ...p, pts: p.pts.map(T) }); else for (let i = 1; i < p.pts.length; i++) { const r = recta(p.pts[i - 1], p.pts[i]); if (r) h._p({ ...p, pts: r.map(T) }); } }
    else if (p.t === 'rect') { const a = [Math.max(p.x, v[0]), Math.max(p.y, v[1])], b = [Math.min(p.x + p.w, v[2]), Math.min(p.y + p.h, v[3])]; if (b[0] - a[0] > 1e-6 && b[1] - a[1] > 1e-6) { const q = T(a); h._p({ ...p, x: q[0], y: q[1], w: (b[0] - a[0]) * k, h: (b[1] - a[1]) * k }); } }
    else if (p.t === 'circulo') { if (dentro(p.c)) h._p({ ...p, c: T(p.c), r: p.fijo ? p.r : p.r * k }); }
    else if (p.t === 'texto' && dentro(p.p)) h._p({ ...p, p: T(p.p) });
  }
  h.rect(o[0], o[1], (v[2] - v[0]) * k, (v[3] - v[1]) * k, { fill: 'none', stroke: '#111111', lw: 0.3 });
}
