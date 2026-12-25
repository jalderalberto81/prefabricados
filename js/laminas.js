// Láminas de arquitectura y electricidad: planta arquitectónica, modulación de losetas, iluminación, tomacorrientes y unifilar.
import { Q, LOSETA_POR_Q, LOSETAS } from './catalogo.js';
import { hojaPuerta, hojaDePuerta, boqueteDe, pasoDeVano, USOS_PUERTA } from './puertas.js';
import { alturasVentana } from './modelo.js';
import { ladoExterior, seVe } from './ambientes.js';
import { normRect, postesTerraza } from './exterior.js';
import { ladoHacia } from './revision.js';
import { sistemaDe, infoSistema, columnasDe, seccionColumna } from './sistemas.js';
import { Hoja, M, FT, anchoLetras, flecha, curva, dibujarEjes, ejesDe, cadena, tituloDibujo, estorbos, rotularCuartos, dibujarMueble, pisoCeramico } from './dibujo.js';

const NEGRO = '#111111', MURO = '#262b31';
const fillEsColor = (t) => t.tipo === 'muro' || t.tipo === 'error';

// Paredes, columnas, puertas y ventanas. modo: 'arq' (lámina final), 'color' (por medida de loseta) o 'tenue' (fondo de instalaciones y estructura)
export function dibujarPlanta(h, res, cfg, modo = 'arq') {
  const sis = sistemaDe(cfg), deLoseta = sis === 'loseta', arq = modo === 'arq', tenue = modo === 'tenue';
  const g = deLoseta ? (tenue ? Math.max(cfg.gruesoLoseta, 0.06) : 0.1) : infoSistema(cfg).grueso, s = seccionColumna(cfg), gris = tenue ? '#a9b1ba' : NEGRO;
  for (const t of res.tramos) {
    const [x1, y1, x2, y2] = [M(t.p1[0]), M(t.p1[1]), M(t.p2[0]), M(t.p2[1])], L = t.largo * Q;
    const color = modo === 'color' && deLoseta ? (LOSETA_POR_Q[t.largo]?.color || '#c0392b') : tenue ? '#d3d8de' : MURO, borde = modo === 'color' && fillEsColor(t) ? color : gris;
    const banda = (fill, lw = 0.1) => (t.horizontal ? h.rect(x1, y1 - g / 2, L, g, { fill, stroke: fill === '#ffffff' ? gris : borde, lw }) : h.rect(x1 - g / 2, y1, g, L, { fill, stroke: fill === '#ffffff' ? gris : borde, lw }));
    if (fillEsColor(t)) banda(color);
    else if (t.tipo === 'ventana') {
      banda('#ffffff', arq ? 0.25 : 0.1);
      const k = g * 0.12; for (const d of arq ? [-k, k] : [0]) h.linea(t.horizontal ? [x1, y1 + d] : [x1 + d, y1], t.horizontal ? [x2, y2 + d] : [x2 + d, y2], { w: 0.12, c: gris });
    } else if (t.tipo === 'puerta') {
      const j = hojaPuerta(t), o = [M(j.p[0]), M(j.p[1])], sx = j.u[0] + j.v[0], sy = j.u[1] + j.v[1], a0 = sy > 0 ? (sx > 0 ? 0 : 90) : sx < 0 ? 180 : 270, f = [o[0] + j.v[0] * L, o[1] + j.v[1] * L];
      if (arq) { // hoja con su espesor
        const e = 0.04, n = [j.u[0] * e, j.u[1] * e]; h.poli([o, f, [f[0] + n[0], f[1] + n[1]], [o[0] + n[0], o[1] + n[1]]], { closed: true, fill: '#ffffff', w: 0.22, c: gris });
        h.linea([x1, y1], [x2, y2], { w: 0.08, c: '#9aa3ad' });
      } else h.linea(o, f, { w: 0.18, c: gris });
      h.arco(o, L, a0, a0 + 90, { w: 0.1, c: gris });
    } else if (t.tipo === 'vano') { h.linea([x1, y1], [x2, y2], { w: 0.1, c: gris, dash: true }); }
  }
  const cc = tenue ? '#9aa3ad' : arq ? '#000000' : NEGRO;
  for (const c of columnasDe(cfg, res)) h.rect(M(c.p[0]) - s / 2, M(c.p[1]) - s / 2, s, s, { fill: cc, stroke: cc, lw: 0.1 });
}

export function dibujarTerrazas(h, proy, conPostes = true, arq = false) {
  const obst = [];
  for (const t of proy.terrazas || []) {
    const r = normRect(t), [x0, y0, x1, y1] = [M(r.x0), M(r.y0), M(r.x1), M(r.y1)], u = h.u, C = arq ? '#444b54' : '#7c5a3a';
    h.rect(x0, y0, x1 - x0, y1 - y0, { fill: arq ? '#ffffff' : '#faf5ea', stroke: C, lw: 0.2 });
    if (arq) { const o = { w: 0.07, c: '#c3c9d0' }; for (let x = x0 + 0.45; x < x1 - 0.05; x += 0.45) h.linea([x, y0], [x, y1], o); for (let y = y0 + 0.45; y < y1 - 0.05; y += 0.45) h.linea([x0, y], [x1, y], o); }
    if (conPostes) for (const p of postesTerraza(t, proy.muros)) h.rect(M(p[0]) - 0.075, M(p[1]) - 0.075, 0.15, 0.15, { fill: arq ? NEGRO : '#5b4636', stroke: NEGRO, lw: 0.05 });
    if (!arq) h.texto([(x0 + x1) / 2, y0 > M(0) && (y0 + y1) / 2 > 0 ? y1 - 1.8 * u : y0 + 1.8 * u], (t.nombre || 'Terraza').toUpperCase(), { h: 1.7, bold: true, c: C });
    obst.push({ t, caja: [x0, y0, x1, y1] });
  }
  return obst;
}
// Lo que ocupa la casa con sus terrazas
export function marcoCasa(proy, res, al = 0) {
  const c = res.caja, l = [[M(c.minX) - al, M(c.minY) - al, M(c.maxX) + al, M(c.maxY) + al], ...(proy.terrazas || []).map((t) => { const r = normRect(t); return [M(r.x0), M(r.y0), M(r.x1), M(r.y1)]; })];
  return [Math.min(...l.map((r) => r[0])), Math.min(...l.map((r) => r[1])), Math.max(...l.map((r) => r[2])), Math.max(...l.map((r) => r[3]))];
}
export function flechaNorte(h, cfg, x, y, r = 5) {
  const d = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] }[ladoHacia(cfg.frente || 'S', 'N')], n = [-d[1], d[0]], R = r * h.u, P = (a, b) => [x + d[0] * a * R + n[0] * b * R, y + d[1] * a * R + n[1] * b * R];
  h.circulo([x, y], R, { fill: '#ffffff', stroke: NEGRO, lw: 0.25 });
  h.poli([P(1, 0), P(-0.72, 0.55), P(-0.4, 0)], { closed: true, fill: NEGRO, c: NEGRO, w: 0.15 }); h.poli([P(1, 0), P(-0.72, -0.55), P(-0.4, 0)], { closed: true, fill: '#ffffff', c: NEGRO, w: 0.15 });
  h.texto(P(1.5, 0), 'N', { h: 3.2, bold: true });
}
// Ejes a cotas y total, arriba y a la izquierda: igual en todas las plantas
export function cotasGenerales(h, res, marco, { mm = 9, cruzar = false, vanos = false } = {}) {
  const c = res.caja, e = ejesDe(res), lados = vanos ? 6 : 0;
  cadena(h, e.x.map((q) => q.v), true, marco[1], -(mm + lados)); cadena(h, e.y.map((q) => q.v), false, marco[0], -(mm + lados));
  h.cota([M(c.minX), marco[1]], [M(c.maxX), marco[1]], (M(c.maxX - c.minX)).toFixed(2), 0, { h: 2.1, mm: -(mm + lados + 6) }); h.cota([marco[0], M(c.minY)], [marco[0], M(c.maxY)], (M(c.maxY - c.minY)).toFixed(2), 0, { h: 2.1, mm: -(mm + lados + 6) });
  dibujarEjes(h, res, marco, { mm: mm + lados + 11, cruzar });
}
export function pieDePlano(h, cfg, marco, n, texto, mm = 12) {
  const y = marco[3] + mm * h.u, x = tituloDibujo(h, marco[0], y, n, texto);
  flechaNorte(h, cfg, Math.max(x + 6 * h.u, marco[2] - 5 * h.u), y, 4.2);
}

// Puertas y ventanas agrupadas por tipo: la misma medida lleva el mismo código en planta y en el cuadro
export function tiposAberturas(res, amb, cfg) {
  const tipos = new Map(), de = new Map();
  for (const t of res.tramos) {
    if (t.tipo !== 'puerta' && t.tipo !== 'ventana') continue;
    const p = t.tipo === 'puerta', [v0, v1] = p ? [0, Number(cfg.altoPuerta)] : alturasVentana(t, cfg), ext = p && Boolean(ladoExterior(t, amb.exterior));
    // las puertas se agrupan por lo que hay que comprar: exterior principal, exterior de patio, o interior, y su hoja
    const uso = !p ? '' : t.uso === 'principal' ? 'principal' : ext ? 'servicio' : 'interior', hoja = p ? hojaDePuerta(t, cfg) : 0;
    const k = [t.tipo, t.largo, v0, v1, uso].join(); if (!tipos.has(k)) tipos.set(k, { p, ancho: M(t.largo), paso: p ? boqueteDe(t, cfg) : pasoDeVano(t, cfg), alto: v1 - v0, sillar: v0, ext, uso, hoja, n: 0 });
    const q = tipos.get(k); q.n++; de.set(t, q);
  }
  // puertas de la más importante a la menor (principal, patio, dormitorios, baños); ventanas de mayor a menor
  const orden = Object.keys(USOS_PUERTA);
  const lista = [...tipos.values()].sort((a, b) => b.p - a.p || orden.indexOf(a.uso) - orden.indexOf(b.uso) || b.ancho * b.alto - a.ancho * a.alto); let np = 0, nv = 0;
  for (const q of lista) q.cod = q.p ? `P-${++np}` : `V-${++nv}`;
  return { lista, de };
}

// ---------- A-1 Planta arquitectónica ----------
export function hojaPlanta(proy, res, amb, techo) {
  const h = new Hoja('A-1', 'Planta arquitectónica', 'ARQ'), cfg = proy.config, u = h.u, c = res.caja, F = marcoCasa(proy, res), sis = sistemaDe(cfg);
  pisoCeramico(h, amb);
  const terr = dibujarTerrazas(h, proy, true, true);
  for (const m of proy.muebles || []) dibujarMueble(h, m);
  dibujarPlanta(h, res, cfg, 'arq');
  // Puertas (círculo, en el barrido) y ventanas (hexágono, por fuera)
  const { lista, de } = tiposAberturas(res, amb, cfg), marcas = [];
  for (const [t, q] of de) {
    const m = [M((t.p1[0] + t.p2[0]) / 2), M((t.p1[1] + t.p2[1]) / 2)], r = 2.5 * u;
    if (q.p) { const j = hojaPuerta(t), L = M(t.largo), p = [M(j.p[0]) + (j.u[0] + j.v[0]) * L * 0.42, M(j.p[1]) + (j.u[1] + j.v[1]) * L * 0.42]; h.circulo(p, r, { fill: '#ffffff', stroke: NEGRO, lw: 0.18 }); h.texto(p, q.cod, { h: 1.6, bold: true }); marcas.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]); } else {
      const l = ladoExterior(t, amb.exterior) || (t.horizontal ? 'N' : 'O'), d = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] }[l], p = [m[0] + d[0] * 4 * u, m[1] + d[1] * 4 * u];
      h.poli(Array.from({ length: 6 }, (_, i) => [p[0] + r * 1.08 * Math.cos(i * Math.PI / 3), p[1] + r * 1.08 * Math.sin(i * Math.PI / 3)]), { closed: true, fill: '#ffffff', c: NEGRO, w: 0.18 }); h.texto(p, q.cod, { h: 1.6, bold: true });
    }
  }
  const evitar = [...estorbos(proy, res), ...marcas];
  rotularCuartos(h, amb, { alto: 2.3, evitar });
  for (const { t, caja: b } of terr) { // nombre de la terraza donde no tape las sillas
    const W = 24 * u, H = 7 * u, cand = []; for (let x = b[0] + W / 2; x <= b[2] - W / 2 + 0.01; x += 0.2) for (let y = b[1] + H / 2; y <= b[3] - H / 2 + 0.01; y += 0.2) cand.push([x, y]);
    const tapa = ([x, y]) => evitar.reduce((s, q) => s + Math.max(0, Math.min(x + W / 2, q[2]) - Math.max(x - W / 2, q[0])) * Math.max(0, Math.min(y + H / 2, q[3]) - Math.max(y - H / 2, q[1])), 0) * 5 + Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2) * 0.1;
    const p = cand.sort((a, z) => tapa(a) - tapa(z))[0] || [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], n = (t.nombre || 'Terraza').toUpperCase(), an = anchoLetras(n, true) * 2.1 * FT * u + u;
    h.rect(p[0] - an / 2, p[1] - 2.6 * u, an, 5.6 * u, { fill: '#ffffff', stroke: 'none' }); h.texto([p[0], p[1] - 1 * u], n, { h: 2.1, bold: true }); h.texto([p[0], p[1] + 1.6 * u], `${((b[2] - b[0]) * (b[3] - b[1])).toFixed(2)} m²`, { h: 1.8, c: '#444444' });
  }
  // Cotas: vanos de cada fachada, ejes y total
  const vanos = (lado) => { const k = lado === 'N' || lado === 'S' ? 0 : 1, v = k ? [M(c.minY), M(c.maxY)] : [M(c.minX), M(c.maxX)]; for (const t of res.tramos) if ((t.tipo === 'puerta' || t.tipo === 'ventana') && ladoExterior(t, amb.exterior) === lado && seVe(t, lado, res.tramos, amb.exterior)) v.push(M(t.p1[k]), M(t.p2[k])); return v; };
  for (const [l, hor, f, mm] of [['N', true, F[1], -9], ['O', false, F[0], -9], ['S', true, F[3], 9], ['E', false, F[2], 11]]) { const v = vanos(l), ej = ejesDe(res)[hor ? 'x' : 'y'].map((q) => q.v.toFixed(2)), mismos = (l === 'N' || l === 'O') && [...new Set(v.map((x) => x.toFixed(2)))].every((x) => ej.includes(x)); if (v.length > 2 && !mismos) cadena(h, v, hor, f, mm, { h: 1.6 }); } // si coincide con la cadena de ejes no se repite // sin vanos basta la cota total
  cotasGenerales(h, res, F, { mm: 9, vanos: true });
  // Marca de corte A-A' en las dos puntas
  if (techo) {
    const hor = !techo.ejeX, k = hor ? (techo.y0 + techo.y1) / 2 + 0.3 : (techo.x0 + techo.x1) / 2 + 0.3, r = 2.8 * u;
    const marca = (p, d) => { const s = hor ? [1, 0] : [0, 1], m = hor ? [0, -1] : [1, 0]; h.linea([p[0] - d[0] * 7 * u, p[1] - d[1] * 7 * u], p, { w: 0.5, c: NEGRO }); const q = [p[0] + d[0] * r, p[1] + d[1] * r]; h.poli([[q[0] - s[0] * r, q[1] - s[1] * r], [q[0] + s[0] * r, q[1] + s[1] * r], [q[0] + m[0] * r * 1.7, q[1] + m[1] * r * 1.7]], { closed: true, fill: NEGRO, c: NEGRO, w: 0.1 }); h.circulo(q, r, { fill: '#ffffff', stroke: NEGRO, lw: 0.3 }); h.texto(q, 'A', { h: 2.4, bold: true }); };
    if (hor) marca([F[2] + 22 * u, k], [1, 0]); else marca([k, F[3] + 21 * u], [0, 1]);
    if (hor) { marca([F[0] - 43 * u, k], [-1, 0]); } else marca([k, F[1] - 43 * u], [0, -1]);
  }
  dibujarAnotaciones(h, proy);
  pieDePlano(h, cfg, [F[0], F[1], F[2], F[3] + (techo?.ejeX ? 19 : 6) * u], '1', 'PLANTA ARQUITECTÓNICA');
  h.leyenda = [{ tipo: 'color', color: MURO, texto: sis === 'loseta' ? 'Pared de loseta y columna 13×13' : sis === 'bloque' ? 'Pared de bloque de 6" (15 cm)' : 'Pared de concreto colado (10 cm)' }, { tipo: 'puerta', texto: 'Puerta (ver cuadro)' }, { tipo: 'ventana', texto: 'Ventana (ver cuadro)' }, { tipo: 'corte', texto: 'Corte A-A, ver lámina A-3' }];
  h.tabla = { titulo: 'Cuadro de puertas y ventanas', cab: ['Cód.', 'A ejes', sis === 'loseta' ? 'Paso' : 'Boquete', 'Alto', 'Hoja / sillar', 'Cant.'], filas: lista.map((q) => [q.cod, q.ancho.toFixed(2), q.paso.toFixed(2), q.alto.toFixed(2), q.p ? (q.hoja ? `hoja ${q.hoja.toFixed(2)}` : 'no cabe') : `sillar ${q.sillar.toFixed(2)}`, q.n]) };
  h.notas = [`Medidas en metros, a ejes de ${sis === 'colado' ? 'pared' : 'columna'}. Las cotas mandan sobre el dibujo.`, `Altura libre de pared: ${Number(cfg.altoMuro).toFixed(2)} m.`, `Puertas de medida comercial con marco: ${lista.filter((q) => q.p).map((q) => `${q.cod} ${q.uso === 'principal' ? 'principal, metálica' : q.uso === 'servicio' ? 'de patio, metálica' : 'interior, de madera'}`).join('; ')}. ${sis === 'loseta' ? 'Paso = medida entre columnas.' : 'Boquete = hoja más marco, se deja en obra.'}`, 'Ventanas de aluminio y vidrio.', 'Verificar todas las medidas en obra antes de cortar o pedir piezas.'];
  return h;
}

// Cotas y notas que el usuario agregó a mano
export function dibujarAnotaciones(h, proy) {
  for (const an of proy.anotaciones || []) {
    if (an.tipo === 'texto') { h.texto([M(an.x), M(an.y)], an.texto || '', { h: 2 * (an.tam || 1), c: '#9d174d' }); continue; }
    const a = [M(an.a[0]), M(an.a[1])], b = [M(an.b[0]), M(an.b[1])], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!L) continue;
    const nx = -(b[1] - a[1]) / L * 0.1, ny = (b[0] - a[0]) / L * 0.1;
    h.linea(a, b, { w: 0.15, c: '#9d174d' }); h.linea([a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny], { w: 0.15, c: '#9d174d' }); h.linea([b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], { w: 0.15, c: '#9d174d' });
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    h.texto([(a[0] + b[0]) / 2 + nx * 1.6, (a[1] + b[1]) / 2 + ny * 1.6 - 0.12], `${L.toFixed(2)}${an.texto ? ' ' + an.texto : ''}`, { h: 1.7, c: '#9d174d', rot: -ang });
  }
}

// ---------- A-5 Modulación de losetas (para armar la casa) ----------
export function hojaModulacion(proy, res, amb) {
  const h = new Hoja('A-5', 'Modulación de losetas', 'MODUL'), cfg = proy.config, u = h.u, F = marcoCasa({ terrazas: [] }, res);
  dibujarPlanta(h, res, cfg, 'color');
  // medida de cada loseta, al lado de su pared
  for (const t of res.tramos) {
    if (!fillEsColor(t)) continue;
    const m = [M((t.p1[0] + t.p2[0]) / 2), M((t.p1[1] + t.p2[1]) / 2)], l = ladoExterior(t, amb.exterior), s = l === 'N' || l === 'O' ? 1 : l ? -1 : -1, d = 2.2 * u;
    h.texto(t.horizontal ? [m[0], m[1] + s * d] : [m[0] + s * d, m[1]], M(t.largo).toFixed(2), { h: 1.5, c: LOSETA_POR_Q[t.largo]?.color || '#c0392b', bold: true, ...(t.horizontal ? {} : { rot: 90 }) });
  }
  rotularCuartos(h, amb, { alto: 1.9, area: false, c: '#6b7280' });
  const ex = [...new Set(res.columnas.map((q) => q.p[0]))].map(M), ey = [...new Set(res.columnas.map((q) => q.p[1]))].map(M);
  const de = (hor) => { const c = res.caja, v = res.columnas.filter((q) => (hor ? q.p[1] === c.minY : q.p[0] === c.minX)).map((q) => M(q.p[hor ? 0 : 1])); return v.length > 1 ? v : hor ? ex : ey; };
  cadena(h, de(true), true, F[1], -7, { h: 1.5 }); cadena(h, de(false), false, F[0], -7, { h: 1.5 });
  cotasGenerales(h, res, F, { mm: 7, vanos: true });
  pieDePlano(h, cfg, F, '1', 'MODULACIÓN DE LOSETAS');
  h.leyenda = [...LOSETAS.filter((l) => res.losetas[l.q]).map((l) => ({ tipo: 'color', color: l.color, texto: `Loseta ${l.largo.toFixed(2)} m` })), { tipo: 'col', texto: 'Columna 13×13 cm' }];
  h.tabla = { titulo: 'Piezas', cab: ['Pieza', 'Cant.'], filas: [...LOSETAS.filter((l) => res.losetas[l.q]).map((l) => [`Loseta ${l.largo.toFixed(2)} × ${Number(cfg.altoLoseta).toFixed(2)} m`, res.losetas[l.q]]), ['Total de losetas', res.totalLosetas], ['Columnas 13×13 cm', res.columnas.length]] };
  h.notas = ['El número junto a cada pared es el largo de la loseta entre columnas.', `Cada paño lleva ${Math.round(cfg.altoMuro / cfg.altoLoseta)} filas de ${Number(cfg.altoLoseta).toFixed(2)} m; menos en puertas y ventanas.`, 'Plantar las columnas a ejes, aplomadas, antes de meter la loseta.'];
  return h;
}

// ---------- Electricidad ----------
const COL_CIRC = ['#b91c1c', '#1d4ed8', '#047857', '#7e22ce', '#c2410c', '#0e7490', '#a16207', '#be185d', '#475569', '#4d7c0f'];
const colorDe = (n) => COL_CIRC[(n - 1) % COL_CIRC.length];
const letra = (i) => 'abcdefghijklmnopqrstuvwxyz'[i % 26];
function panel(h, p) {
  const u = h.u, a = Math.max(0.08, 0.9 * u), b = Math.max(0.22, 2.4 * u);
  h.rect(p[0] - a, p[1] - b, 2 * a, 2 * b, { fill: '#ffffff', stroke: NEGRO, lw: 0.35 }); h.poli([[p[0] - a, p[1] - b], [p[0] + a, p[1] - b], [p[0] - a, p[1] + b]], { closed: true, fill: NEGRO, c: NEGRO, w: 0.1 });
  h.texto([p[0], p[1] - b - 1.6 * u], 'CC', { h: 2, bold: true });
}
// Une los puntos de un circuito uno tras otro y saca la flecha hacia el centro de carga
function cablear(h, ci, puntos, casa) {
  const u = h.u, c = colorDe(ci.n), quedan = [...puntos], d = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]);
  quedan.sort((a, b) => d(a, casa) - d(b, casa)); const hecho = [quedan.shift()], r = 1.7 * u;
  const borde = (a, b) => { const L = d({ p: a }, { p: b }) || 1; return [a[0] + (b[0] - a[0]) / L * Math.min(r, L / 2), a[1] + (b[1] - a[1]) / L * Math.min(r, L / 2)]; };
  while (quedan.length) {
    let m = null; for (const q of quedan) for (const k of hecho) { const x = d(q, k); if (!m || x < m.x) m = { x, q, k }; }
    quedan.splice(quedan.indexOf(m.q), 1); hecho.push(m.q); curva(h, borde(m.k.p, m.q.p), borde(m.q.p, m.k.p), { w: 0.2, c });
  }
  const a = hecho[0], L = d(a, casa) || 1; if (L < 14 * u) { curva(h, borde(a.p, casa.p), casa.p, { w: 0.2, c }); return; } // al lado del centro de carga
  // la flecha crece o se acorta hasta que su rótulo no quede encima de otro
  const v = [(casa.p[0] - a.p[0]) / L, (casa.p[1] - a.p[1]) / L], i = borde(a.p, casa.p), s = Math.abs(v[0]) > 0.5 ? [0, -1.7 * u] : [2.6 * u, 0]; h.rotulos ||= [];
  const f = [9, 6.5, 12, 15, 18].map((q) => Math.min(L * 0.8, q * u)).map((l) => [i[0] + v[0] * l, i[1] + v[1] * l]).find((q) => h.rotulos.every((r) => Math.abs(r[0] - q[0] - s[0]) > 5 * u || Math.abs(r[1] - q[1] - s[1]) > 2.4 * u)) || [i[0] + v[0] * 9 * u, i[1] + v[1] * 9 * u];
  h.rotulos.push([f[0] + s[0], f[1] + s[1]]); flecha(h, i, f, { c, w: 0.25, punta: 2 * u });
  h.rect(f[0] + s[0] - 2.4 * u, f[1] + s[1] - 1.1 * u, 4.8 * u, 2.2 * u, { fill: '#ffffff', stroke: 'none' }); h.texto([f[0] + s[0], f[1] + s[1]], `C-${ci.n}`, { h: 1.8, bold: true, c });
}
function fondoElectrico(h, proy, res, inst) {
  dibujarTerrazas(h, proy, false); dibujarPlanta(h, res, proy.config, 'tenue');
  return marcoCasa(proy, res);
}
const rodear = (h, l, r = 2.4) => l.map((e) => [e.p[0] - r * h.u, e.p[1] - r * h.u, e.p[0] + r * h.u, e.p[1] + r * h.u]);

export function hojaIluminacion(proy, res, amb, inst) {
  const h = new Hoja('IE-1', 'Planta de iluminación', 'ELECLUZ'), u = h.u, F = fondoElectrico(h, proy, res, inst), luces = inst.elec.filter((e) => e.tipo === 'luz'), ap = inst.elec.filter((e) => e.tipo === 'apagador');
  rotularCuartos(h, amb, { alto: 1.8, area: false, c: '#6b7280', evitar: [...rodear(h, luces, 3.4), ...rodear(h, ap, 3)] });
  // cada apagador con su letra; la luz que prende lleva la misma
  const de = new Map(); ap.forEach((a, i) => { a._l = letra(i); if (!de.has(a.enciende || a.amb)) de.set(a.enciende || a.amb, a); });
  for (const a of ap) { const suyas = luces.filter((l) => l.amb === (a.enciende || a.amb)); if (de.get(a.enciende || a.amb) !== a) continue; const l = suyas.sort((x, y) => Math.hypot(x.p[0] - a.p[0], x.p[1] - a.p[1]) - Math.hypot(y.p[0] - a.p[0], y.p[1] - a.p[1]))[0]; if (l) curva(h, a.p, l.p, { w: 0.15, c: '#6b7280', dash: true }, 0.2); }
  if (inst.panel) for (const ci of inst.circuitos) { const p = ci.items.filter((e) => e.tipo === 'luz'); if (p.length) cablear(h, ci, p, inst.panel); }
  for (const e of luces) {
    const [x, y] = e.p, r = 1.7 * u, k = r * 0.7071, l = de.get(e.amb)?._l || '';
    h.circulo([x, y], r, { fill: '#ffffff', stroke: NEGRO, lw: 0.3 }); h.linea([x - k, y - k], [x + k, y + k], { w: 0.18 }); h.linea([x - k, y + k], [x + k, y - k], { w: 0.18 });
    h.texto([x + 2.2 * u, y - 1.8 * u], `${e.circuito || ''}${l}`, { h: 1.7, bold: true, align: 'left', c: colorDe(e.circuito || 1) });
  }
  for (const a of ap) { h.circulo(a.p, 1.35 * u, { fill: '#ffffff', stroke: NEGRO, lw: 0.2 }); h.texto(a.p, 'S', { h: 2.1, bold: true }); h.texto([a.p[0] + 1.7 * u, a.p[1] + 1.1 * u], a._l, { h: 1.7, align: 'left', bold: true }); }
  if (inst.panel) panel(h, inst.panel.p);
  cotasGenerales(h, res, F, { mm: 5 }); pieDePlano(h, proy.config, F, '1', 'PLANTA DE ILUMINACIÓN', 9);
  h.leyenda = [{ tipo: 'luz', texto: 'Luminaria LED en cielo, 15 W' }, { tipo: 'apagador', texto: 'Apagador, a 1.20 m del piso' }, { tipo: 'linea', color: COL_CIRC[0], texto: 'Conduit PVC 1/2", 2#14 + 1#14 T' }, { tipo: 'punteada', color: '#6b7280', texto: 'Retorno del apagador' }, { tipo: 'panel', texto: 'CC: centro de carga' }, { tipo: 'flecha', color: COL_CIRC[0], texto: 'Va al centro de carga, circuito C-n' }];
  h.tabla = { titulo: 'Circuitos de alumbrado', cab: ['Circ.', 'Luces', 'Watts', 'Breaker', 'Cable'], filas: inst.circuitos.filter((c) => c.items.some((e) => e.tipo === 'luz')).map((c) => [`C-${c.n}`, c.puntos, c.watts, c.breaker, c.cable.replace(' THHN', '')]) };
  h.notas = ['La letra junto al apagador es la misma de las luces que prende.', 'Apagadores por dentro, del lado de la chapa. En exterior, tapa a prueba de agua.', 'La carga se calcula con 100 W por punto, aunque se use LED.'];
  return h;
}

export function hojaTomas(proy, res, amb, inst) {
  const h = new Hoja('IE-2', 'Planta de tomacorrientes', 'ELECTOM'), u = h.u, F = fondoElectrico(h, proy, res, inst), tomas = inst.elec.filter((e) => e.tipo === 'toma' || e.tipo === 'gfci'), c = res.caja;
  for (const m of proy.muebles || []) dibujarMueble(h, m, { c: '#c5cbd2', w: 0.1 });
  rotularCuartos(h, amb, { alto: 1.8, area: false, c: '#6b7280', evitar: [...rodear(h, tomas, 3.4), ...estorbos(proy, res)] });
  if (inst.panel) for (const ci of inst.circuitos) { const p = ci.items.filter((e) => e.tipo !== 'luz'); if (p.length) cablear(h, ci, p, inst.panel); }
  for (const e of tomas) {
    const [x, y] = e.p, r = 1.45 * u, col = colorDe(e.circuito || 1);
    h.circulo([x, y], r, { fill: e.dedicado ? '#e5e7eb' : '#ffffff', stroke: NEGRO, lw: 0.3 }); for (const s of [-0.35, 0.35]) h.linea([x + s * r, y - 1.25 * r], [x + s * r, y + 1.25 * r], { w: 0.22 });
    h.texto([x + 2 * u, y - 1.7 * u], String(e.circuito || ''), { h: 1.7, bold: true, align: 'left', c: col });
    if (e.tipo === 'gfci') h.texto([x, y + 2.7 * u], e.ambTipo === 'terraza' ? 'GFCI-WP' : 'GFCI', { h: 1.3 }); if (e.dedicado) h.texto([x, y + 2.7 * u], e.dedicado === 'Lavadora' ? 'LAV' : 'REF', { h: 1.3 });
  }
  if (inst.panel) {
    panel(h, inst.panel.p);
    // Acometida: del medidor en la fachada, por el lado más cercano al centro de carga
    const p = inst.panel.p, der = p[0] > (M(c.minX) + M(c.maxX)) / 2, xm = (der ? M(c.maxX) : M(c.minX)) + (der ? 1 : -1) * 2.6 * u, ym = M(c.maxY) - 0.6, G = { w: 0.5, c: NEGRO };
    h.poli([[xm, ym], [xm, p[1]], p], G); h.circulo([xm, ym], 2.3 * u, { fill: '#ffffff', stroke: NEGRO, lw: 0.4 }); h.texto([xm, ym], 'M', { h: 2.3, bold: true });
    h.texto([xm + (der ? 3 : -3) * u, ym + 0.2 * u], 'MEDIDOR', { h: 1.7, bold: true, align: der ? 'left' : 'right' });
  }
  cotasGenerales(h, res, F, { mm: 5 }); pieDePlano(h, proy.config, F, '1', 'PLANTA DE TOMACORRIENTES', 9);
  h.leyenda = [{ tipo: 'toma', texto: 'Tomacorriente doble polarizado, 120 V' }, { tipo: 'toma', texto: 'GFCI: con protección de tierra (WP: exterior)' }, { tipo: 'toma', texto: 'REF / LAV: circuito dedicado' }, { tipo: 'panel', texto: 'CC: centro de carga' }, { tipo: 'linea', color: NEGRO, texto: 'Acometida 3#6 en conduit 1"' }, { tipo: 'flecha', color: COL_CIRC[1], texto: 'Va al centro de carga, circuito C-n' }];
  h.tabla = { titulo: 'Circuitos de tomas', cab: ['Circ.', 'Descripción', 'Ptos', 'Breaker', 'Cable'], filas: inst.circuitos.filter((q) => q.items.some((e) => e.tipo !== 'luz')).map((q) => [`C-${q.n}`, q.desc, q.puntos, q.breaker, q.cable.replace(' THHN', '')]) };
  h.notas = ['Tomas a 0.40 m del piso; en cocina y lavamanos a 1.10 m.', 'Conduit PVC 1/2" con 2#12 + 1#12 de tierra.', 'Todo tomacorriente de baño, cocina, lavado y exterior va con GFCI.', 'El número junto a cada toma es su circuito.'];
  return h;
}

// Diagrama unifilar con la demanda de la casa
export function hojaUnifilar(proy, inst) {
  const h = new Hoja('IE-3', 'Diagrama unifilar y cargas', 'ELECUNI'); h.letra = 1.4; const n = inst.circuitos.length, W = inst.resumen.cargaW || 0, dem = Math.min(W, 3000) + Math.max(0, W - 3000) * 0.35, amp = dem / 240, fila = 0.95, y0 = 0, H = Math.max(n, 6) * fila, pr = amp <= 48 ? ['2P-60A', '3#6'] : ['2P-100A', '3#2'];
  h.texto([0, y0 - 2.1], 'RED ENEL 120/240 V', { h: 2, bold: true, align: 'left' });
  const ym = y0 + H / 2;
  h.poli([[0.9, y0 - 1.6], [0.9, ym]], { w: 0.4 }); h.poli([[0.9, ym], [5.6, ym]], { w: 0.4 });
  h.circulo([0.9, y0 + 0.4], 0.5, { fill: '#ffffff', stroke: NEGRO, lw: 0.35 }); h.texto([0.9, y0 + 0.4], 'M', { h: 3, bold: true }); h.texto([1.6, y0 + 0.4], 'Medidor', { h: 1.8, align: 'left' });
  h.texto([3.1, ym - 0.35], `${pr[1]} THHN + 1#8 T`, { h: 1.7 }); h.texto([3.1, ym + 0.35], 'conduit PVC 1"', { h: 1.7 });
  // centro de carga
  h.rect(5.6, y0 - 0.9, 4.6, H + 1.2, { fill: 'none', stroke: NEGRO, lw: 0.3, dash: true }); h.texto([7.9, y0 - 1.25], `CENTRO DE CARGA, ${inst.resumen.espacios} ESPACIOS`, { h: 1.9, bold: true });
  const breaker = (x, y, t, c = NEGRO) => { h.rect(x - 0.45, y - 0.17, 0.9, 0.34, { fill: '#ffffff', stroke: c, lw: 0.3 }); h.texto([x, y], t, { h: 1.35, bold: true, c }); };
  h.linea([5.6, ym], [7.5, ym], { w: 0.4 }); breaker(6.45, ym, pr[0]); h.linea([7.5, y0 - 0.3], [7.5, y0 + H - 0.35], { w: 1 });
  inst.circuitos.forEach((c, i) => {
    const y = y0 + i * fila + (H - n * fila) / 2 + 0.2, col = colorDe(c.n);
    h.linea([7.5, y], [12.2, y], { w: 0.3, c: col }); breaker(8.6, y, c.breaker, col);
    h.circulo([12.4, y], 0.2, { fill: '#ffffff', stroke: col, lw: 0.3 }); h.texto([10.9, y - 0.22], c.cable.replace('#', '2#').replace(' THHN', ''), { h: 1.4, c: '#444444' });
    h.texto([12.85, y], `C-${c.n}`, { h: 1.9, bold: true, align: 'left', c: col }); h.texto([14, y], c.desc, { h: 1.8, align: 'left' }); h.texto([19.6, y], `${c.puntos} pto${c.puntos === 1 ? '' : 's'}`, { h: 1.7, align: 'right', c: '#444444' }); h.texto([22, y], `${c.watts.toLocaleString('es')} W`, { h: 1.8, align: 'right' });
  });
  h.poli([[6.2, y0 + H + 0.3], [6.2, y0 + H + 1.3]], { w: 0.25 }); [0.5, 0.32, 0.14].forEach((w, i) => h.linea([6.2 - w, y0 + H + 1.3 + i * 0.15], [6.2 + w, y0 + H + 1.3 + i * 0.15], { w: 0.25 })); h.texto([7, y0 + H + 1.35], 'Varilla de cobre 5/8" × 8\', cable #8', { h: 1.7, align: 'left' });
  tituloDibujo(h, 0, y0 + H + 3.2, '1', 'DIAGRAMA UNIFILAR', false).toFixed(1);
  h.prims = h.prims.filter((p) => !(p.t === 'texto' && /^ESCALA/.test(p.s))); h.sinEscala = true;
  h.tabla = { titulo: 'Resumen de cargas', cab: ['Concepto', 'Valor'], filas: [['Carga instalada', `${W.toLocaleString('es')} W`], ['Primeros 3000 W al 100 %', `${Math.min(W, 3000).toLocaleString('es')} W`], ['El resto al 35 %', `${Math.round(Math.max(0, W - 3000) * 0.35).toLocaleString('es')} W`], ['Demanda', `${Math.round(dem).toLocaleString('es')} W`], ['Corriente a 240 V', `${amp.toFixed(1)} A`], ['Breaker principal', pr[0]], ['Circuitos', n], ['Espacios libres', inst.resumen.espacios - n - 2]] };
  h.notas = ['Demanda según el método del Código Eléctrico (NEC/CIEN).', 'Repartir los circuitos entre las dos fases para que queden balanceadas.', 'Si se agrega aire acondicionado o ducha eléctrica, cada uno lleva su circuito y se revisa el principal.', 'Diseño y firma: ingeniero eléctrico con licencia.'];
  return h;
}
