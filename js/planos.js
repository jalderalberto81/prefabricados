// Genera el JUEGO DE PLANOS como dibujos vectoriales (en metros, y hacia abajo).
// Cada hoja es una lista de "primitivas" que luego se dibujan en pantalla (SVG), PDF o AutoCAD (DXF).
import { Q, LOSETA_POR_Q, COLUMNA, LOSETAS } from './catalogo.js';
import { hojaPuerta } from './puertas.js';
import { filasDeTramo, alturasVentana } from './modelo.js';
import { ladoExterior, seVe } from './ambientes.js';
import { normRect, postesTerraza, techoTerraza, areaConstruible } from './exterior.js';
import { MUEBLES } from './muebles.js';
import { SISTEMA } from './estructura.js';
import { ladoHacia } from './revision.js';
import { sistemaDe, infoSistema, coronaDe, columnasDe, seccionColumna } from './sistemas.js';
import { Hoja, M, FT, anchoLetras, ampliar, aEscala, ejesDe, cadena, flecha, nivel, tituloDibujo, mover, detalle, rotularCuartos, dibujarMueble, medidasLamina } from './dibujo.js';
import { dibujarPlanta, dibujarTerrazas, dibujarAnotaciones, flechaNorte, marcoCasa, cotasGenerales, pieDePlano, hojaPlanta, hojaModulacion, hojaIluminacion, hojaTomas, hojaUnifilar } from './laminas.js';

const nombresCuartos = (h, amb, area = true, alto = 2.4) => rotularCuartos(h, amb, { alto, area, evitar: h.evitar || [], c: '#6b7280' });

const claro = (hex, f = 0.65) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * f).toString(16).padStart(2, '0')).join('');

const VC_COLOR = '#0f766e'; // viga corona (solera)

// ---------- Fachadas (elevaciones) ----------
function alturaTecho(techo, s) { // s: distancia desde el lado alto/inicio a lo ancho (perpendicular a la cumbrera)
  const L = techo.luzMuros, p = techo.p, H = techo.hAlero + techo.alero * p; // = altoMuro
  if (techo.dos) return H + Math.min(s, L - s) * p;
  return H + (L - s) * p; // una agua: alto atrás (s=0), bajo al frente
}

function arbol(h, [x, y], alto) {
  const c = '#9aa7a0', r = alto * 0.3; h.linea([x, y], [x, y - alto * 0.55], { w: 0.4, c });
  for (const [dx, dy, k] of [[0, -0.72, 1], [-0.55, -0.6, 0.72], [0.55, -0.62, 0.7], [0.1, -0.9, 0.66]]) h.circulo([x + dx * r, y + dy * alto], r * k, { fill: '#f1f5f2', stroke: c, lw: 0.13 });
}
function persona(h, [x, y]) {
  const c = '#7b838c'; h.circulo([x, y - 1.6], 0.11, { fill: c, stroke: c, lw: 0.1 });
  h.poli([[x - 0.17, y - 1.42], [x + 0.17, y - 1.42], [x + 0.13, y - 0.8], [x + 0.11, y], [x + 0.02, y], [x, y - 0.72], [x - 0.03, y], [x - 0.12, y], [x - 0.13, y - 0.8]], { closed: true, fill: c, c, w: 0.1 });
}
function dibujarElevacion(h, res, amb, cfg, techo, lado, ox, oy, titulo, partes, proyT, muros) {
  const c = res.caja;
  const X0 = M(c.minX), X1 = M(c.maxX), Y0 = M(c.minY), Y1 = M(c.maxY);
  const W = lado === 'S' || lado === 'N' ? X1 - X0 : Y1 - Y0;
  const u = (x, y) => (lado === 'S' ? x - X0 : lado === 'N' ? X1 - x : lado === 'E' ? Y1 - y : y - Y0);
  const P = (uu, hh) => [ox + uu, oy - hh];
  const hL = cfg.altoLoseta, s = seccionColumna(cfg), vc = coronaDe(cfg), deLoseta = sistemaDe(cfg) === 'loseta';
  const total = Math.round(cfg.altoMuro / hL);
  // techo: se dibuja cada parte de la cubierta (casas en L, U o T tienen varias)
  const suelo = P;
  // de lo más lejano a lo más cercano
  const cerca = (t) => ({ S: t.y1, N: -t.y0, E: t.x1, O: -t.x0 })[lado], tam = (t) => (t.x1 - t.x0) * (t.y1 - t.y0);
  for (const tp of [...(partes || (techo ? [techo] : []))].sort((a, b) => cerca(a) - cerca(b) || tam(a) - tam(b))) {
    const P = (uu, hh) => suelo(uu, hh + vc.sobre);
    const rango = lado === 'S' ? [tp.x0 - X0, tp.x1 - X0] : lado === 'N' ? [X1 - tp.x1, X1 - tp.x0] : lado === 'E' ? [Y1 - tp.y1, Y1 - tp.y0] : [tp.y0 - Y0, tp.y1 - Y0];
    const ua = rango[0], Wp = rango[1] - rango[0];
    const paralela = (tp.ejeX && (lado === 'S' || lado === 'N')) || (!tp.ejeX && (lado === 'E' || lado === 'O'));
    if (paralela && tp.cuatro) {
      const r = Math.min((Wp + 2 * tp.alero) / 2, tp.luzMuros / 2 + tp.alero), U = (q) => ua + (lado === 'N' || lado === 'E' ? Wp - q : q), a0 = -tp.e0, a1 = Wp + tp.e1;
      h.poli([P(U(a0), tp.hAlero), P(U(a1), tp.hAlero), P(U(a1 - (tp.h1 ? r : 0)), tp.hCumbrera + 0.08), P(U(a0 + (tp.h0 ? r : 0)), tp.hCumbrera + 0.08)], { closed: true, fill: '#e9edf1', w: 0.3 });
      for (let q = a0 + 0.4; q < a1; q += 0.4) { const t0 = Math.min(1, tp.h0 ? (q - a0) / r : 1, tp.h1 ? (a1 - q) / r : 1); h.linea(P(U(q), tp.hAlero), P(U(q), tp.hAlero + (tp.hCumbrera + 0.08 - tp.hAlero) * t0), { w: 0.08, c: '#a3abb3' }); }
      h.linea(P(U(a0), tp.hAlero - 0.15), P(U(a1), tp.hAlero - 0.15), { w: 0.3 });
    } else if (paralela) {
      const ladoAlto = tp.dos ? null : (tp.ejeX ? 'N' : 'O');
      const hBase = tp.dos ? tp.hAlero : (lado === ladoAlto ? tp.hCumbrera + tp.alero * tp.p : tp.hAlero);
      const hTop = tp.dos ? tp.hCumbrera : tp.hCumbrera + tp.alero * tp.p;
      h.poli([P(ua - tp.alero, hBase), P(ua + Wp + tp.alero, hBase), P(ua + Wp + tp.alero, hTop + 0.08), P(ua - tp.alero, hTop + 0.08)], { closed: true, fill: '#e9edf1', w: 0.3 });
      for (let uu = ua - tp.alero + 0.4; uu < ua + Wp + tp.alero; uu += 0.4) h.linea(P(uu, hBase), P(uu, hTop + 0.08), { w: 0.08, c: '#a3abb3' });
      h.linea(P(ua - tp.alero, hBase - 0.15), P(ua + Wp + tp.alero, hBase - 0.15), { w: 0.3 });
    } else {
      const sDe = (uLocal) => (tp.ejeX ? (lado === 'O' ? uLocal : Wp - uLocal) : (lado === 'S' ? uLocal : Wp - uLocal));
      const pts = [];
      for (let k = 0; k <= 40; k++) { const ul = -tp.alero + (Wp + 2 * tp.alero) * k / 40; pts.push(P(ua + ul, alturaTecho(tp, sDe(ul)))); }
      if (tp.cuatro) h.poli([...pts, P(ua + Wp + tp.alero, tp.hAlero)], { closed: true, fill: '#e9edf1', w: 0.3 });
      if (tp.cuatro) for (let ul = -tp.alero + 0.4; ul < Wp + tp.alero; ul += 0.4) h.linea(P(ua + ul, tp.hAlero), P(ua + ul, alturaTecho(tp, sDe(ul))), { w: 0.08, c: '#a3abb3' });
      else {
        const culata = [];
        for (let k = 0; k <= 30; k++) { const ul = Wp * k / 30; culata.push(P(ua + ul, Math.max(cfg.altoMuro, alturaTecho(tp, sDe(ul))))); }
        h.poli([P(ua, cfg.altoMuro), ...culata, P(ua + Wp, cfg.altoMuro)], { closed: true, fill: '#f1f3f5', w: 0.12, c: '#9aa3ad' });
      }
      h.poli(pts, { w: 0.4 });
      if (!tp.cuatro) h.poli(pts.map(([x, y]) => [x, y - 0.12]), { w: 0.2 });
    }
  }
  // muros de esta fachada
  const terrazas = (cual) => { for (const t of proyT || []) {
    const r = normRect(t), tt = techoTerraza(t, c, cfg), us = [u(M(r.x0), M(r.y0)), u(M(r.x1), M(r.y1))], a = Math.min(...us), b = Math.max(...us);
    const frente = lado === 'S' ? r.y1 >= c.maxY : lado === 'N' ? r.y0 <= c.minY : lado === 'E' ? r.x1 >= c.maxX : r.x0 <= c.minX;
    // terraza de un patio: se ve si está pegada a una pared que da a este lado
    const patio = !frente && res.tramos.some((q) => ladoExterior(q, amb.exterior) === lado && seVe(q, lado, res.tramos, amb.exterior) && (q.horizontal ? q.p1[1] === (lado === 'S' ? r.y0 : r.y1) && q.p1[0] < r.x1 && q.p2[0] > r.x0 : q.p1[0] === (lado === 'E' ? r.x0 : r.x1) && q.p1[1] < r.y1 && q.p2[1] > r.y0));
    if ((frente || patio) !== cual) continue;
    const z = (x, y) => tt.hAlto - (tt.lado === 'N' ? y - M(r.y0) : tt.lado === 'S' ? M(r.y1) - y : tt.lado === 'O' ? x - M(r.x0) : M(r.x1) - x) * tt.p;
    h.rect(ox + a, oy - 0.1, b - a, 0.1, { fill: '#d6d3cd', stroke: '#555555', lw: 0.15 });
    for (const p of postesTerraza(t, muros)) { const q = u(M(p[0]), M(p[1])), zz = z(M(p[0]), M(p[1])); h.rect(ox + q - 0.075, oy - zz, 0.15, zz, { fill: '#c9c5bd', stroke: '#111111', lw: 0.2 }); }
    const es = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y]) => [u(M(x), M(y)), z(M(x), M(y))]), iz = es.filter((q) => Math.abs(q[0] - a) < 1e-6).map((q) => q[1]), de = es.filter((q) => Math.abs(q[0] - b) < 1e-6).map((q) => q[1]);
    const plano = Math.abs(Math.max(...iz) - Math.max(...de)) < 1e-6 && Math.max(...iz) - Math.min(...iz) > 1e-6, g = 0.1, v = 0.15;
    if (plano) { h.poli([P(a - v, Math.min(...iz)), P(b + v, Math.min(...de)), P(b + v, Math.max(...de) + g), P(a - v, Math.max(...iz) + g)], { closed: true, fill: '#e3e8ec', w: 0.3 }); for (let q = a + 0.25; q < b + v; q += 0.4) h.linea(P(q, Math.min(...iz)), P(q, Math.max(...iz) + g), { w: 0.08, c: '#a3abb3' }); h.linea(P(a - v, Math.min(...iz) - 0.12), P(b + v, Math.min(...iz) - 0.12), { w: 0.3 }); }
    else h.poli([P(a, iz[0]), P(b, de[0]), P(b, de[0] + g), P(a, iz[0] + g)], { closed: true, fill: '#e3e8ec', w: 0.3 });
  } };
  terrazas(false);
  const nodos = new Map();
  for (const t of res.tramos) {
    if (t.tipo === 'vano' || t.tipo === 'error') continue;
    if (ladoExterior(t, amb.exterior) !== lado || !seVe(t, lado, res.tramos, amb.exterior)) continue;
    const ua = u(M(t.p1[0]), M(t.p1[1])), ub = u(M(t.p2[0]), M(t.p2[1]));
    const a = Math.min(ua, ub), b = Math.max(ua, ub);
    const liso = Number(cfg.repello) === 1, color = liso ? '#f4f2ee' : '#e9e7e2';
    const f = filasDeTramo(t, cfg);
    const filas = [];
    for (let i = 0; i < f.abajo; i++) filas.push(i);
    for (let i = total - f.arriba; i < total; i++) filas.push(i);
    if (deLoseta && !liso) for (const i of filas) h.rect(ox + a, oy - (i + 1) * hL, b - a, hL, { fill: color, stroke: '#a3a9b0', lw: 0.08 });
    else for (const [de, n] of [[0, f.abajo], [total - f.arriba, f.arriba]]) if (n) h.rect(ox + a, oy - (de + n) * hL, b - a, n * hL, { fill: color, stroke: color, lw: 0.05 }); // pared repellada, sin juntas
    if (t.tipo === 'ventana') {
      const v0 = f.abajo * hL, v1 = (total - f.arriba) * hL;
      h.rect(ox + a + 0.05, oy - v1, b - a - 0.1, v1 - v0, { fill: '#dfe7ec', stroke: '#111111', lw: 0.3 });
      h.linea(P((a + b) / 2, v0), P((a + b) / 2, v1), { w: 0.2, c: '#111111' }); h.linea(P(a + 0.12, v0 + (v1 - v0) * 0.45), P(a + (b - a) * 0.3, v0 + (v1 - v0) * 0.8), { w: 0.1, c: '#8b98a3' });
    }
    if (t.tipo === 'puerta') {
      const v1 = (total - f.arriba) * hL;
      h.rect(ox + a + 0.03, oy - v1, b - a - 0.06, v1, { fill: '#d9d4cb', stroke: '#111111', lw: 0.25 });
      for (const [q0, q1] of [[0.12, 0.45], [0.52, 0.9]]) h.rect(ox + a + (b - a) * 0.2, oy - v1 * q1, (b - a) * 0.6, v1 * (q1 - q0), { fill: 'none', stroke: '#777777', lw: 0.12 });
      h.circulo(P(b - 0.15, 1.0), 0.03, { fill: '#7a4b1f' });
    }
    nodos.set(a.toFixed(3), a); nodos.set(b.toFixed(3), b);
  }
  // recuadro metálico forrado que sube el techo
  const realce = Number(cfg.realce) || 0;
  if (realce > 0 && nodos.size) {
    // va encima de la viga corona
    const us = [...nodos.values()], a = Math.min(...us), b = Math.max(...us);
    h.rect(ox + a, oy - vc.arriba - realce, b - a, realce, { fill: '#e7e2d8', stroke: '#555555', lw: 0.15 });
    h.texto(P((a + b) / 2, vc.arriba + realce / 2 - 0.05), `RECUADRO METÁLICO FORRADO +${realce.toFixed(2)} m`, { h: 1.5 });
  }
  if (deLoseta && Number(cfg.repello) !== 1) for (const uu of nodos.values()) h.rect(ox + uu - s / 2, oy - cfg.altoMuro - 0.05, s, cfg.altoMuro + 0.05, { fill: '#cfd3d7', stroke: '#777777', lw: 0.1 });
  // viga corona y sombra del alero sobre la pared
  if (nodos.size) { const us = [...nodos.values()], a = Math.min(...us) - s / 2, b = Math.max(...us) + s / 2; h.rect(ox + a, oy - vc.arriba, b - a, vc.alto, { fill: '#e2dfd8', stroke: '#555555', lw: 0.15 }); h.rect(ox + a, oy - vc.abajo, b - a, 0.16, { fill: '#c3c6c9', stroke: 'none' }); h.linea(P(a, 0), P(a, vc.arriba), { w: 0.35 }); h.linea(P(b, 0), P(b, vc.arriba), { w: 0.35 }); }
  terrazas(true);
  // terreno, vegetación y una persona para la escala
  const u5 = h.u; const uT = (proyT || []).flatMap((t) => { const r = normRect(t); return [u(M(r.x0), M(r.y0)), u(M(r.x1), M(r.y1))]; }), m0 = Math.min(0, ...uT), m1 = Math.max(W, ...uT);
  arbol(h, P(m0 - 1.9, 0), 3.4); arbol(h, P(m1 + 1.5, 0), 2.5); persona(h, P(m0 - 0.55, 0));
  h.linea(P(m0 - 3.2, 0), P(m1 + 2.6, 0), { w: 0.7, c: '#111111' });
  const xN = m1 + 2.8, marca = (z, t, c, b) => { h.linea(P(xN - 0.4, z), P(xN, z), { w: 0.1, c: c || '#777777' }); nivel(h, P(xN + 2 * u5, z), t, { c, bold: b }); };
  marca(0, 'NPT ±0.00'); marca(vc.arriba, `+${vc.arriba.toFixed(2)} viga corona`, VC_COLOR);
  if (techo) { const H = Math.max(...(partes || [techo]).map((t) => (t.dos ? t.hCumbrera : t.hCumbrera + t.alero * t.p))) + vc.sobre; marca(H, `+${H.toFixed(2)} cumbrera`); }
  tituloDibujo(h, ox, oy + 7 * h.u, { S: '1', N: '2', O: '3', E: '4' }[lado], titulo, lado === 'S');
  return W;
}

function hojaElevaciones(proy, res, amb, techo, cubierta, est, enPortada = false) {
  const h = new Hoja('A-2', 'Elevaciones (fachadas)', 'ELEV');
  const c = res.caja, cfg = proy.config;
  const A = (c.maxX - c.minX) * Q, F = (c.maxY - c.minY) * Q;
  const alto = (techo ? Math.max(...(cubierta?.partes || [techo]).map((t) => t.hCumbrera)) + 1 : cfg.altoMuro + 1) + 1 + 12 * h.u;
  // cuánto ocupa cada fachada con sus porches, árboles y niveles
  const T = marcoCasa(proy, res), extra = 6 + 30 * h.u, sal = { S: [M(c.minX) - T[0], T[2] - M(c.maxX)], N: [T[2] - M(c.maxX), M(c.minX) - T[0]], O: [M(c.minY) - T[1], T[3] - M(c.maxY)], E: [T[3] - M(c.maxY), M(c.minY) - T[1]] };
  const fila = [['S', A, 'ELEVACIÓN FRONTAL'], ['N', A, 'ELEVACIÓN POSTERIOR'], ['O', F, 'ELEVACIÓN LATERAL IZQUIERDA'], ['E', F, 'ELEVACIÓN LATERAL DERECHA']], an = (l, w) => sal[l][0] + w + sal[l][1] + extra;
  const { w: PWm } = medidasLamina(cfg.papel), seis = PWm * h.u; let x = 0, y = 1;
  for (const [l, w, t] of enPortada ? fila.slice(0, 1) : fila) { if (x > 0 && x + an(l, w) > seis) { x = 0; y++; } dibujarElevacion(h, res, amb, cfg, techo, l, x + sal[l][0], alto * y, t, cubierta?.partes, proy.terrazas, proy.muros); x += an(l, w); }
  const P = medidasLamina(cfg.papel);
  if (!enPortada) h.portada = () => aEscala(P.PW - 2 * P.MG - 16 * P.k, (P.PH - 2 * P.MG - P.HC) * 0.47, () => hojaElevaciones(proy, res, amb, techo, cubierta, est, true));
  h.leyenda = [{ tipo: 'color', color: '#f4f2ee', texto: Number(cfg.repello) ? 'Pared repellada y pintada' : 'Pared a la vista, sellada' }, { tipo: 'color', color: '#e9edf1', texto: 'Zinc troquelado cal. 26' }, { tipo: 'color', color: '#dfe7ec', texto: 'Ventana de aluminio y vidrio' }];
  const tiposCul = new Set((est?.culatas || []).map((c) => c.tipo));
  h.notas = [proy.config.techoTipo === 'cuatro aguas' ? 'Techo a cuatro aguas, sin culatas.' : tiposCul.has('bloque') ? 'Culatas de bloque con viga inclinada de concreto.' : tiposCul.has('losetas') && !tiposCul.has('lamina') ? 'Culatas de losetas cortadas sobre columnas de 3.80 m.' : 'Culatas cerradas con lámina sobre marco de perlín.', `Acabado: ${Number(proy.config.repello) ? 'repello, fino y pintura' : 'pintura sobre loseta'}.`];
  return h;
}

// ---------- A-3 Corte ----------
function hojaCorte(proy, res, amb, techo, cant) {
  const h = new Hoja('A-3', 'Corte A-A', 'CORTE');
  const cfg = proy.config, c = res.caja;
  if (!techo) return h;
  const ejeX = techo.ejeX;
  const corte = ejeX ? (techo.x0 + techo.x1) / 2 + 0.3 : (techo.y0 + techo.y1) / 2 + 0.3;
  const ini = ejeX ? M(c.minY) : M(c.minX);
  const L = techo.luzMuros;
  const P = (uu, hh) => [uu, -hh];
  const sis = sistemaDe(cfg), vc = coronaDe(cfg), g = sis === 'loseta' ? Math.max(cfg.gruesoLoseta, 0.06) : infoSistema(cfg).grueso;
  const est = cant?.datos?.estructura;
  const emb = est ? est.emb : Math.max(0.5, cfg.largoColumna - cfg.altoMuro - 0.05);
  const prof = est ? est.desplante : emb + cfg.zapataAlto;
  const C = est?.corrido || SISTEMA.corrido;
  // terreno y piso
  h.rect(-1.5, 0, L + 3, prof + 0.15, { fill: '#f1ede5', stroke: 'none' });
  h.linea(P(-1.5, 0), P(L + 1.5, 0), { w: 0.6 });
  h.rect(0, 0, L, cfg.pisoEspesor, { fill: '#c9c2b6', stroke: '#555555', lw: 0.15 });
  // alas de la casa que siguen más allá del corte (L, U o T): su pared y su techo, vistos de lado
  const alas = (cant?.datos?.cubierta?.partes || []).filter((t) => t !== techo && t.ejeX !== ejeX && (ejeX ? (t.x0 + t.x1) / 2 > corte : (t.y0 + t.y1) / 2 < corte)).flatMap((t) => {
    const [a, b] = ejeX ? [t.y0 - ini, t.y1 - ini] : [t.x0 - ini, t.x1 - ini], hC = t.hCumbrera + vc.sobre, hA = t.hAlero + vc.sobre, medio = t.luzMuros / 2 + t.alero;
    return [[1, b], [-1, a]].filter(([s, v]) => (s > 0 ? v > L + 0.3 : v < -0.3)).map(([s, v]) => ({ s, v, hC, hA, al: t.alero, r: t.cuatro ? medio : 0, borde: s > 0 ? L : 0 }));
  });
  for (const w of alas) {
    const GR = '#8a929b', x0 = Math.min(w.borde, w.v), an = Math.abs(w.v - w.borde), pb = w.borde + w.s * techo.alero, pv = w.v + w.s * w.al;
    h.rect(w.s > 0 ? x0 : x0 - 1.5, 0, an + 1.5, prof + 0.15, { fill: '#f1ede5', stroke: 'none' }); h.linea(P(w.borde, 0), P(w.v + w.s * 1.2, 0), { w: 0.6 });
    h.rect(x0, -Number(cfg.altoMuro), an, Number(cfg.altoMuro), { fill: '#fbfaf8', stroke: GR, lw: 0.2 });
    h.poli([P(techo.dos ? L / 2 : w.borde, w.hC), P(pv - w.s * w.r, w.hC), P(pv, w.hA), P(pb, w.hA)], { closed: true, fill: '#eef1f4', c: GR, w: 0.2 });
    for (let q = pb + w.s * 0.4; (pv - q) * w.s > 0.1; q += w.s * 0.4) h.linea(P(q, w.hA), P(q, Math.min(w.hC, w.r ? w.hA + (w.hC - w.hA) * Math.abs(pv - q) / w.r : w.hC)), { w: 0.07, c: '#c3c9cf' });
  }
  const der = Math.max(L, ...alas.filter((w) => w.s > 0).map((w) => w.v)), hayPared = (a, b) => (a > -0.01 && b < L + 0.01) || alas.some((w) => (w.s > 0 ? a >= w.borde - 0.01 && b <= w.v + 0.01 : a >= w.v - 0.01 && b <= w.borde + 0.01));
  // puertas y ventanas que se ven al fondo, detrás del corte
  { const e = ejeX ? 1 : 0, lejos = ejeX ? 1 : -1, cerca = new Map(), cand = res.tramos.filter((t) => t.horizontal !== ejeX && t.tipo !== 'vano' && t.tipo !== 'error' && (M(t.p1[1 - e]) - corte) * lejos > 0);
    for (const t of cand) for (let q = t.p1[e]; q < t.p2[e]; q++) { const d = Math.abs(M(t.p1[1 - e]) - corte); if (!cerca.has(q) || d < cerca.get(q).d) cerca.set(q, { d, t }); }
    for (const t of cand) {
      if (t.tipo === 'muro') continue; let visto = true; for (let q = t.p1[e]; q < t.p2[e]; q++) if (cerca.get(q).t !== t) visto = false; if (!visto) continue;
      const [z0, z1] = t.tipo === 'puerta' ? [0, Number(cfg.altoPuerta)] : alturasVentana(t, cfg), a = M(t.p1[e]) - ini, w = M(t.largo), o = { fill: 'none', stroke: '#8a929b', lw: 0.15 }; if (!hayPared(a, a + w)) continue;
      h.rect(a, -z1, w, z1 - z0, o); h.rect(a + 0.05, -z1 + 0.05, w - 0.1, z1 - z0 - (z0 ? 0.1 : 0.05), { ...o, lw: 0.1 }); if (z0) h.linea(P(a + w / 2, z0), P(a + w / 2, z1), { w: 0.1, c: '#8a929b' }); else h.circulo(P(a + w - 0.13, 1), 0.03, { stroke: '#8a929b' });
    } }
  // muros cortados
  const cortados = res.tramos.filter((t) => t.horizontal === ejeX && (ejeX ? (M(t.p1[0]) < corte && M(t.p2[0]) > corte) : (M(t.p1[1]) < corte && M(t.p2[1]) > corte)));
  const total = Math.round(cfg.altoMuro / cfg.altoLoseta);
  for (const t of cortados) {
    const uu = (ejeX ? M(t.p1[1]) : M(t.p1[0])) - ini;
    if (t.tipo === 'vano') continue;
    const f = filasDeTramo(t, cfg);
    // juntas según el sistema: cada loseta, cada hilada de bloque o pared de una pieza
    const trozos = f.abajo + f.arriba >= total ? [[0, cfg.altoMuro]] : [[0, f.abajo * cfg.altoLoseta], [(total - f.arriba) * cfg.altoLoseta, cfg.altoMuro]];
    for (const [a, b] of trozos) {
      const paso = sis === 'loseta' ? cfg.altoLoseta : sis === 'bloque' ? 0.2 : b - a;
      for (let z = a; z < b - 0.001; z += paso) { const alto = Math.min(paso, b - z); h.rect(uu - g / 2, -(z + alto), g, alto, { fill: '#555555', stroke: '#222222', lw: 0.1 }); }
    }
    // cimiento corrido al fondo de la zanja
    h.rect(uu - C.ancho / 2, prof - C.alto, C.ancho, C.alto, { fill: '#a7a29a', stroke: '#222222', lw: 0.15 });
    if (sis !== 'loseta') h.rect(uu - g / 2, 0, g, prof - C.alto, { fill: '#8b8680', stroke: '#222222', lw: 0.1 }); // arranque de la pared
    // viga corona (perfil C o concreto)
    if (!vc.metalica) h.rect(uu - vc.ancho / 2, -vc.arriba, vc.ancho, vc.alto, { fill: '#a7a29a', stroke: VC_COLOR, lw: 0.25 });
    else h.poli([[uu - 0.025, -cfg.altoMuro - 0.15], [uu - 0.05, -cfg.altoMuro - 0.15], [uu - 0.05, -cfg.altoMuro], [uu + 0.05, -cfg.altoMuro], [uu + 0.05, -cfg.altoMuro - 0.15], [uu + 0.025, -cfg.altoMuro - 0.15]], { w: 0.4, c: VC_COLOR });
  }
  // columnas y zapatas en los extremos (detalle típico)
  if (sis === 'loseta') for (const uu of [0, L]) {
    h.rect(uu - 0.065, -cfg.altoMuro - 0.05, 0.13, cfg.altoMuro + 0.05 + emb, { fill: 'none', stroke: '#777777', lw: 0.12, dash: true });
    if (est?.fundacion === 'zapatas') h.rect(uu - cfg.zapata / 2, emb, cfg.zapata, cfg.zapataAlto, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
    else h.rect(uu - SISTEMA.dado / 2, 0, SISTEMA.dado, prof - C.alto, { fill: 'none', stroke: '#555555', lw: 0.12 });
  }
  // techo: perfil, lámina, vigas y perlines
  const pts = [];
  for (let k = 0; k <= 60; k++) { const uu = -techo.alero + (L + 2 * techo.alero) * k / 60; pts.push(P(uu, alturaTecho(techo, uu) + vc.sobre)); }
  h.poli(pts, { w: 0.35 });
  h.poli(pts.map(([a, b]) => [a, b + 0.17]), { w: 0.2, c: '#555555' });
  const faldones = techo.dos ? [[-techo.alero, L / 2], [L / 2, L + techo.alero]] : [[-techo.alero, L + techo.alero]];
  for (const [a, b] of faldones) {
    const n = techo.filasPerlin;
    for (let i = 0; i < n; i++) {
      const uu = a + (b - a) * i / (n - 1);
      h.rect(uu - 0.025, -(alturaTecho(techo, uu) + vc.sobre), 0.05, 0.1, { fill: '#2e86de', stroke: '#1f4e9c', lw: 0.08 });
    }
  }
  // cielo raso, persona y ejes
  if (cfg.cielo && cfg.cielo !== 'no') { h.linea(P(0, cfg.altoMuro - 0.05), P(L, cfg.altoMuro - 0.05), { w: 0.3, c: '#555555' }); h.texto(P(L / 2, cfg.altoMuro - 0.05 - 1.6 * h.u), `Cielo raso de ${cfg.cielo === 'pvc' ? 'PVC' : 'gypsum'}`, { h: 1.6, c: '#555555' }); }
  const u = h.u, tx = der + 1.7, hCumb = (techo.dos ? techo.hCumbrera : techo.hCumbrera + techo.alero * techo.p) + vc.sobre;
  { const murosU = [0, L, ...cortados.map((t) => (ejeX ? M(t.p1[1]) : M(t.p1[0])) - ini)].sort((a, b) => a - b), i = murosU.slice(1).reduce((b, v, k) => (v - murosU[k] > murosU[b + 1] - murosU[b] ? k : b), 0); persona(h, P(murosU[i] + 0.45, 0)); }
  const eje = ejesDe(res), jes = (ejeX ? eje.y : eje.x).filter((q) => q.v >= ini - 1e-6 && q.v <= ini + L + 1e-6), yE = hCumb + 13 * u; let antes = -Infinity;
  for (const q of jes) { const x = q.v - ini, alto = x - antes < 7 * u ? 7.5 * u : 0; antes = alto ? -Infinity : x; h.linea(P(x, yE + alto), P(x, -prof - 0.2), { w: 0.12, c: '#8a929b', dash: true }); h.circulo(P(x, yE + alto + 3 * u), 3 * u, { fill: '#ffffff', stroke: '#111111', lw: 0.25 }); h.texto(P(x, yE + alto + 3 * u), q.n, { h: 3, bold: true }); }
  cadena(h, jes.map((q) => q.v - ini), true, prof, 7); h.cota([0, prof], [L, prof], L.toFixed(2), 0, { h: 2.1, mm: 13 });
  const marca = (z, t, c, b) => { h.linea(P(der + 0.75, z), P(tx, z), { w: 0.1, c: c || '#777777' }); nivel(h, P(tx + 2.5 * u, z), t, { c, bold: b }); };
  marca(0, 'NPT ±0.00'); marca(vc.arriba, `+${vc.arriba.toFixed(2)} arriba de viga corona (${vc.alto.toFixed(2)} m)`, VC_COLOR, true); marca(hCumb, `+${hCumb.toFixed(2)} cumbrera`); marca(-prof, `-${prof.toFixed(2)} fondo de zanja`);
  h.cota(P(L + 0.65, vc.abajo), P(L + 0.65, 0), `${vc.abajo.toFixed(2)}`, 0, { h: 1.9 });
  const vP = alas.some((w) => w.s > 0) ? L * 0.2 : L * 0.7; h.texto(P(vP, alturaTecho(techo, vP) + vc.sobre + 5 * u), `P = ${cfg.pendiente} %`, { h: 2 });
  // nombres de cuartos cortados (el más cercano a la línea de corte, sin encimar)
  const puestos = [];
  const cand = amb.ambientes.filter((a) => !a.auto && (ejeX ? (M(a.rect.x0) < corte && M(a.rect.x1) > corte) : (M(a.rect.y0) < corte && M(a.rect.y1) > corte)))
    .sort((a, b) => Math.abs((ejeX ? M(a.etiqueta.x) : M(a.etiqueta.y)) - corte) - Math.abs((ejeX ? M(b.etiqueta.x) : M(b.etiqueta.y)) - corte));
  for (const a of cand) {
    const um = (ejeX ? M(a.etiqueta.y) : M(a.etiqueta.x)) - ini;
    if (puestos.some((v) => Math.abs(v - um) < 1.6)) continue;
    puestos.push(um);
    const n = a.nombre.toUpperCase(), w = (anchoLetras(n, true) * 2 * FT + 1.5) * u, z = Number(cfg.altoMuro) - 0.42; h.rect(um - w / 2, -z - 1.6 * u, w, 3.2 * u, { fill: '#ffffff', stroke: 'none' }); h.texto(P(um, z), n, { h: 2, bold: true });
  }
  tituloDibujo(h, 0, prof + 21 * h.u, 'A', 'CORTE TRANSVERSAL A-A');
  h.leyenda = [{ tipo: 'color', color: '#555555', texto: sis === 'loseta' ? 'Loseta cortada' : sis === 'bloque' ? 'Bloque cortado' : 'Concreto colado cortado' }, { tipo: 'color', color: '#a7a29a', texto: 'Concreto (cimiento / solera)' }, { tipo: 'color', color: '#2e86de', texto: 'Perlín 2"×4"' }];
  h.notas = [sis === 'loseta' ? `Columna de ${(est?.largo || cfg.largoColumna).toFixed(2)} m enterrada ${emb.toFixed(2)} m en cimiento corrido y dado.` : `${infoSistema(cfg).descripcion}.`, `Viga corona: ${vc.texto}.`, `La viga corona va de +${vc.abajo.toFixed(2)} a +${vc.arriba.toFixed(2)} m, sobre todas las paredes (lámina E-3).`];
  return h;
}

// ---------- Techo ----------
const VIGA = {
  viga4: { color: '#d35400', texto: 'Viga perlín 2"×4" doble' },
  viga6: { color: '#8e44ad', texto: 'Viga perlín 2"×6" doble' },
  cercha: { color: '#c2185b', texto: 'Cercha de perlín 2"×4" doble' },
};

const ROJO = '#c0392b', AZUL_P = '#2e86de';
// Borde de los aleros: los lados de cada parte que no quedan debajo de otra
function contornoTecho(partes) {
  const R = partes.map((t) => [t.x0 - t.alero, t.y0 - t.alero, t.x1 + t.alero, t.y1 + t.alero]), out = [];
  R.forEach((r, k) => {
    for (const [e, fijo] of [[0, r[1]], [0, r[3]], [1, r[0]], [1, r[2]]]) { // e = eje por el que corre el lado
      let libres = [[r[e], r[e + 2]]];
      R.forEach((o, j) => {
        const f = 1 - e; if (j === k || fijo <= o[f] + 1e-6 || fijo >= o[f + 2] - 1e-6) return;
        libres = libres.flatMap(([a, b]) => [[a, Math.min(b, o[e])], [Math.max(a, o[e + 2]), b]].filter(([x, y]) => y - x > 0.01));
      });
      for (const [a, b] of libres) out.push(e ? [[fijo, a], [fijo, b]] : [[a, fijo], [b, fijo]]);
    }
  });
  return out;
}
// Marco general para acotar por fuera de aleros y terrazas
function marcoTecho(proy, partes) {
  const R = partes.map((t) => [t.x0 - t.alero, t.y0 - t.alero, t.x1 + t.alero, t.y1 + t.alero]), T = (proy.terrazas || []).map((t) => { const r = normRect(t); return [M(r.x0), M(r.y0), M(r.x1), M(r.y1)]; });
  const caja = (l) => [Math.min(...l.map((r) => r[0])), Math.min(...l.map((r) => r[1])), Math.max(...l.map((r) => r[2])), Math.max(...l.map((r) => r[3]))];
  return { techo: caja(R), todo: caja([...R, ...T]) };
}
// ---------- A-4 Planta de techos ----------
function hojaTecho(proy, res, amb, techo, cubierta, cant) {
  const h = new Hoja('A-4', 'Planta de techos', 'TECHO');
  const cfg = proy.config;
  if (!techo || !cubierta) return h;
  dibujarPlanta(h, res, cfg, 'tenue');
  const { partes, armado } = cubierta, { techo: B, todo: T } = marcoTecho(proy, partes);
  for (const [a, b] of contornoTecho(partes)) h.linea(a, b, { w: 0.45, c: '#111111' });
  for (const q of armado.quiebres) h.linea(q.a, q.b, { w: q.clase === 'cumbrera' ? 0.55 : 0.4, c: q.clase === 'limahoya' ? VC_COLOR : ROJO });
  // Un rótulo por tipo de línea, sobre la más larga
  for (const [clase, txt] of [['cumbrera', 'CUMBRERA'], ['limatesa', 'LIMATESA'], ['limahoya', 'LIMAHOYA']]) {
    const q = armado.quiebres.filter((x) => x.clase === clase).sort((x, y) => y.largo - x.largo)[0]; if (!q || q.largo < 1.5) continue;
    let ang = Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0]) * 180 / Math.PI; if (ang > 89.9) ang -= 180; if (ang < -90.1) ang += 180;
    const r = ang * Math.PI / 180;
    h.texto([(q.a[0] + q.b[0]) / 2 + Math.sin(r) * 0.2, (q.a[1] + q.b[1]) / 2 - Math.cos(r) * 0.2], txt, { h: 1.6, bold: true, c: clase === 'limahoya' ? VC_COLOR : ROJO, rot: -ang });
  }
  // Cada faldón con su caída: flecha en el centro de lo que se ve de él
  let nF = 0;
  for (const t of partes) for (const f of t.faldonesP) {
    let n = 0, sx = 0, sy = 0; const pts = [];
    for (let u = 0.15; u < f.largo; u += 0.3) for (let v = 0.15; v < f.run; v += 0.3) {
      const x = f.o[0] + f.u[0] * u + f.n[0] * v, y = f.o[1] + f.u[1] * u + f.n[1] * v;
      if (Math.abs(armado.altura(x, y) - f.z(x, y)) < 1e-6) { n++; sx += x; sy += y; pts.push([x, y]); }
    }
    if (n * 0.09 < 1.5) continue;
    nF++;
    const m = [sx / n, sy / n], c = pts.reduce((b, q) => (Math.hypot(q[0] - m[0], q[1] - m[1]) < Math.hypot(b[0] - m[0], b[1] - m[1]) ? q : b)), l = 0.65;
    flecha(h, [c[0] + f.n[0] * l, c[1] + f.n[1] * l], [c[0] - f.n[0] * l, c[1] - f.n[1] * l], { w: 0.3 });
    if (f.n[0]) h.texto([c[0], c[1] - 0.28], `P = ${cfg.pendiente} %`, { h: 2 }); else h.texto([c[0] + 0.2, c[1]], `P = ${cfg.pendiente} %`, { h: 2, align: 'left' });
  }
  for (const t of proy.terrazas || []) {
    const r = normRect(t), tt = techoTerraza(t, res.caja, cfg);
    h.rect(M(r.x0), M(r.y0), M(r.x1 - r.x0), M(r.y1 - r.y0), { fill: 'none', stroke: '#7c5a3a', lw: 0.35 });
    const cx = M(r.x0 + r.x1) / 2, cy = M(r.y0 + r.y1) / 2;
    const dir = { N: [0, 1], S: [0, -1], O: [1, 0], E: [-1, 0] }[tt.lado], baja = tt.hBajo < tt.hAlto ? 1 : -1;
    flecha(h, [cx - dir[0] * 0.5 * baja, cy - dir[1] * 0.5 * baja], [cx + dir[0] * 0.5 * baja, cy + dir[1] * 0.5 * baja], { c: '#7c5a3a' });
    h.texto([cx + (dir[0] ? 0 : 0.25), cy + (dir[0] ? 0.4 : 0)], `Terraza P = ${Math.round(tt.p * 100)} %`, { h: 1.8, c: '#7c5a3a', align: dir[0] ? 'center' : 'left' });
  }
  // Bajantes de lluvia en las esquinas de los aleros
  const nBaj = cant.items.find((i) => i.id === 'bajante')?.cant || 0;
  if (nBaj) {
    const esq = partes.flatMap((t) => [[t.x0 - t.alero, t.y1 + t.alero], [t.x1 + t.alero, t.y1 + t.alero], [t.x1 + t.alero, t.y0 - t.alero], [t.x0 - t.alero, t.y0 - t.alero]]).filter((q) => Math.abs(armado.altura(...q) + techo.alero * techo.p) < 1e-3);
    for (const [x, y] of esq.slice(0, nBaj)) { h.circulo([x, y], 0.12, { fill: '#ffffff', stroke: AZUL_P, lw: 0.3 }); h.texto([x + (x < (B[0] + B[2]) / 2 ? -0.2 : 0.2), y + 0.05], 'BAP Ø3"', { h: 1.5, c: AZUL_P, align: x < (B[0] + B[2]) / 2 ? 'right' : 'left' }); }
  }
  const [X0, Y0, X1, Y1] = B, c = res.caja;
  cadena(h, [X0, M(c.minX), M(c.maxX), X1], true, T[1], -7); cadena(h, [Y0, M(c.minY), M(c.maxY), Y1], false, T[0], -7);
  cotasGenerales(h, res, T, { mm: 13 }); pieDePlano(h, cfg, T, '1', 'PLANTA DE TECHOS', 11);
  h.leyenda = [
    ...(armado.cumbreras.length ? [{ tipo: 'linea', color: ROJO, texto: armado.limatesas.length ? 'Cumbrera y limatesas' : 'Cumbrera' }] : []),
    ...(armado.limahoyas.length ? [{ tipo: 'linea', color: VC_COLOR, texto: 'Limahoya (canal)' }] : []),
    { tipo: 'linea', color: '#111111', texto: 'Borde de alero' }, ...(nBaj ? [{ tipo: 'linea', color: AZUL_P, texto: 'BAP: bajante de lluvia' }] : []),
  ];
  const alto = (z) => `+${(Number(cfg.altoMuro) + (Number(cfg.realce) || 0) + coronaDe(cfg).sobre + z).toFixed(2)} m`, zMax = Math.max(0, ...armado.quiebres.flatMap((q) => [q.za, q.zb]), ...(techo.dos ? [] : partes.map((t) => t.subida)));
  h.tabla = { titulo: 'Cubierta', cab: ['Dato', 'Valor'], filas: [
    ['Tipo', cfg.techoTipo], ['Faldones', String(nF)], ['Pendiente', `${cfg.pendiente} %`], ['Alero', `${Number(cfg.alero).toFixed(2)} m`],
    ['Nivel de alero', alto(-techo.alero * techo.p)], [techo.dos ? 'Nivel de cumbrera' : 'Nivel más alto', alto(zMax)], ['Área de lámina', `${cubierta.area.toFixed(1)} m²`],
    ...[['Cumbrera', armado.mCumbrera], ['Limatesas', armado.mLimatesa], ['Limahoyas', armado.mLimahoya]].filter(([, v]) => v > 0).map(([k, v]) => [k, `${v.toFixed(1)} m`]),
  ] };
  h.notas = [`Cubierta ${cubierta.forma}: lámina de zinc troquelada cal. 26. Las flechas indican hacia dónde corre el agua.`, 'Vigas, perlines y detalles de armado: ver hoja E-4.', armado.limahoyas.length ? 'Limahoya: canal de zinc liso con 20 cm a cada lado, bajo la lámina, y sellador.' : 'Cumbrera y limatesas con capote de zinc, traslape de 15 cm y sellador.'];
  return h;
}

// ---------- E-4 Estructura de techo ----------
const C_MEDIA = '#0e7490', C_LT = ROJO;
// parte: 'todo' (planta y detalles juntos), 'planta' o 'detalles' (lámina aparte, E-5)
function hojaArmadoTecho(proy, res, amb, techo, cubierta, parte = 'todo') {
  const solo = parte === 'detalles', h = new Hoja(solo ? 'E-5' : 'E-4', solo ? 'Detalles de techo' : 'Estructura de techo', 'ESTTECHO'); if (solo) { h.letra = 1.2; h.sinEscala = true; }
  const cfg = proy.config; if (!techo || !cubierta) return h;
  const { partes, armado: A, piezas } = cubierta, { techo: B, todo: T } = marcoTecho(proy, partes), vc = coronaDe(cfg);
  dibujarPlanta(h, res, cfg, 'tenue');
  for (const [a, b] of contornoTecho(partes)) h.linea(a, b, { w: 0.3, c: '#111111' });
  for (const q of A.perlines) h.linea(q.a, q.b, { w: 0.12, c: AZUL_P, dash: true });
  for (const v of A.medias) h.linea(v.a, v.b, { w: 0.3, c: C_MEDIA });
  for (const v of A.vigas) h.linea(v.a, v.b, { w: 0.4, c: VIGA[v.tipo].color });
  for (const q of A.quiebres) h.linea(q.a, q.b, { w: q.clase === 'cumbrera' ? 0.35 : 0.55, c: q.clase === 'limahoya' ? VC_COLOR : C_LT });
  // Marcas: junto al alero, por fuera
  const marca = { cercha: 'C-1', viga4: 'V-1', viga6: 'V-2' }, marcaM = { viga4: 'MV-1', viga6: 'MV-2' }, puestas = [];
  const rotulo = (p, t, c, o = {}) => { if (puestas.some((q) => Math.abs(q[0] - p[0]) < 7 * h.u && Math.abs(q[1] - p[1]) < 2.2 * h.u)) return; puestas.push(p); h.texto(p, t, { h: 1.6, bold: true, c, ...o }); };
  const fuera = (v, d = 2.2 * h.u) => { const u = Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1]), bajo = v.za === undefined || v.za <= v.zb ? [v.a, v.b] : [v.b, v.a]; return [bajo[0][0] - (bajo[1][0] - bajo[0][0]) / u * d * (Math.abs(v.b[0] - v.a[0]) < 1e-6 ? 1 : 1.7), bajo[0][1] - (bajo[1][1] - bajo[0][1]) / u * d]; };
  for (const v of A.vigas) { rotulo(fuera(v), marca[v.tipo], VIGA[v.tipo].color); rotulo(fuera({ a: v.b, b: v.a }), marca[v.tipo], VIGA[v.tipo].color); }
  for (const v of A.medias) rotulo(fuera(v), marcaM[v.tipo], C_MEDIA);
  for (const q of [...A.limatesas, ...A.limahoyas]) if (q.largo > 1) { const m = [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]; h.circulo(m, 2 * h.u, { fill: '#ffffff', stroke: q.clase === 'limahoya' ? VC_COLOR : C_LT, lw: 0.2 }); h.texto(m, q.clase === 'limahoya' ? 'LH' : 'LT', { h: 1.5, bold: true, c: q.clase === 'limahoya' ? VC_COLOR : C_LT }); }
  // Cadena de cotas entre vigas del cuerpo principal
  const t0 = partes[0], e = t0.ejeX ? 0 : 1, ini = e ? t0.y0 : t0.x0, lados = [ini, ini + t0.largoMuros, ...t0.vigas.map((v) => ini + v.s)];
  const lado = t0.faldonesP[0];
  for (const m of A.medias) if (Math.abs((m.a[1 - e] - m.b[1 - e])) > 0.01 && Math.abs(m.a[1 - e] - lado.o[1 - e]) < 0.01) lados.push(m.a[e]);
  const pos = [...new Set(lados.map((x) => +x.toFixed(2)))].sort((x, y) => x - y);
  if (e) cadena(h, pos, false, T[0], -9, { h: 1.6 }); else cadena(h, pos, true, T[1], -7, { h: 1.6 });
  cotasGenerales(h, res, T, { mm: 14 });

  // ---- Detalles, a la derecha de la planta ----
  const ox = T[2] + 1 + 14 * h.u, nDet = h.prims.length; let n2 = 0, n3 = 0;
  if (parte !== 'planta') detalle(h, [ox, T[1]], () => {
  const W = t0.luzMuros, al = t0.alero, k = Math.min(1, 7 / (W + 2 * al)), hay = (x) => piezas.some((p) => p.marca === x), GR = '#c4c9ce';
  const tit = (x, y, t, sub) => { h.texto([x, y], t, { h: 2.2, bold: true, align: 'left' }); if (sub) h.texto([x, y + 0.4], sub, { h: 1.5, align: 'left', c: '#555555' }); };
  // D-1: la viga o cercha de lado a lado
  const esCercha = hay('C-1'), col = esCercha ? VIGA.cercha.color : VIGA[t0.vigas[0].tipo].color;
  let y0 = T[1] + 0.1;
  tit(ox, y0, `D-1. ${esCercha ? 'CERCHA C-1' : `VIGA ${hay('V-1') ? 'V-1' : 'V-2'}`}`, esCercha ? 'Perlín 2"×4" doble, soldado; cuerdas, tensor, pendolón y diagonales' : 'Perlín doble soldado en cajón, sobre paredes y parales');
  const alt = (v) => (t0.dos ? Math.min(v, W - v) : W - v) * t0.p, sub = t0.subida, base = y0 + 1.15 + (sub + al * t0.p + 0.2) * k, D = (v, z) => [ox + (v + al) * k, base - z * k];
  for (const v of [0, W]) h.rect(...D(v - 0.07, 0), 0.14 * k, 0.55 * k, { fill: GR, stroke: '#222222', lw: 0.12 });
  for (const v of [0, W]) h.rect(...D(v - 0.09, 0), 0.18 * k, vc.alto * k, { fill: '#99d5cd', stroke: VC_COLOR, lw: 0.2 });
  const cuerda = t0.dos ? [D(-al, alt(-al)), D(W / 2, sub), D(W + al, alt(W + al))] : [D(-al, alt(-al)), D(W + al, alt(W + al))];
  h.poli(cuerda, { w: 0.9, c: col });
  h.poli(cuerda.map(([x, y]) => [x, y - 0.16 * k]), { w: 0.25, c: '#6b7280' });
  const dxP = cfg.sepPerlin / Math.sqrt(1 + t0.p ** 2); for (let i = 0; i * dxP <= t0.run + 1e-6; i++) for (const s of t0.dos ? [-al + i * dxP, W + al - i * dxP] : [W + al - i * dxP]) { const q = D(s, alt(s)); h.rect(q[0] - 0.05, q[1] - 0.13 * k, 0.1, 0.1 * k, { fill: AZUL_P, stroke: AZUL_P, lw: 0.05 }); }
  if (esCercha) {
    h.linea(D(0, 0), D(W, 0), { w: 0.7, c: col });
    if (t0.dos) { h.linea(D(W / 2, 0), D(W / 2, sub), { w: 0.5, c: col }); for (const s of [1, -1]) { h.linea(D(W / 2, 0), D(W / 2 + s * W / 4, sub / 2), { w: 0.5, c: col }); h.linea(D(W / 2 + s * W / 4, 0), D(W / 2 + s * W / 4, sub / 2), { w: 0.4, c: col }); } }
    else for (let i = 1; i < 4; i++) { h.linea(D(W * i / 4, 0), D(W * i / 4, alt(W * i / 4)), { w: 0.4, c: col }); h.linea(D(W * i / 4, 0), D(W * (i - 1) / 4, alt(W * (i - 1) / 4)), { w: 0.4, c: col }); }
  } else for (const v of t0.dos ? [W / 2] : [W / 3]) { h.linea(D(v, 0), D(v, alt(v)), { w: 0.4, c: col, dash: true }); h.texto([D(v, 0)[0], D(v, 0)[1] + 0.3], 'paral sobre pared interior', { h: 1.5, c: '#555555' }); }
  h.cota(D(0, 0), D(W, 0), `${W.toFixed(2)} m entre paredes`, 0.8 * k + 0.35, { h: 1.7 });
  h.cota(D(W, sub), D(W, 0), `${sub.toFixed(2)}`, (al + 0.35) * k + 0.3, { h: 1.6 });
  // D-2: apoyo en la viga corona, ampliado
  y0 = base + 2.5; n2 = h.prims.length; const z = 4, cx = ox + 1.1, by = y0 + 3.3, E = (x, y) => [cx + x * z, by - y * z], p = t0.p;
  tit(ox, y0, 'D-2. APOYO EN EL ALERO', 'Viga soldada a la viga corona con 2 angulares');
  h.rect(...E(-0.075, 0), 0.15 * z, 0.16 * z, { fill: GR, stroke: '#222222', lw: 0.15 });
  h.rect(...E(-0.075, vc.alto > 0.2 ? 0.2 : vc.alto), 0.15 * z, Math.min(0.2, vc.alto) * z, { fill: '#99d5cd', stroke: VC_COLOR, lw: 0.3 });
  const hc = Math.min(0.2, vc.alto), Vg = (x, d) => E(x, hc + 0.02 + x * p + d);
  h.poli([Vg(-0.25, 0), Vg(0.55, 0), Vg(0.55, 0.1), Vg(-0.25, 0.1)], { closed: true, fill: '#f6d7bd', c: VIGA.viga4.color, w: 0.3 });
  h.poli([E(0.08, hc - 0.07), E(0.08, hc + 0.1), E(0.1, hc + 0.1), E(0.1, hc - 0.07)], { closed: true, fill: '#6b7280', c: '#222222', w: 0.12 });
  for (const x of [-0.2, 0.4]) h.poli([Vg(x, 0.1), Vg(x + 0.05, 0.1), Vg(x + 0.05, 0.2), Vg(x, 0.2)], { closed: true, fill: '#cfe3f8', c: AZUL_P, w: 0.25 });
  h.poli([Vg(-0.27, 0.205), Vg(0.55, 0.205)], { w: 0.5, c: '#374151' });
  const guia = (q, y, t) => { const x = cx + 0.55 * z + 0.45; h.linea(q, [x - 0.08, y], { w: 0.1, c: '#555555' }); h.texto([x, y + 0.04], t, { h: 1.5, align: 'left' }); };
  guia(Vg(0.5, 0.205), by - 2.35, 'Zinc cal. 26, tornillo con arandela'); guia(Vg(0.45, 0.15), by - 1.85, `Perlín P-1 2"×4" @ ${cfg.sepPerlin} m`); guia(Vg(0.5, 0.04), by - 1.35, 'Viga, media viga o cercha'); guia(E(0.1, hc - 0.03), by - 0.75, 'Angular 2"×2"×1/8", L = 10 cm, a cada lado'); guia(E(0.07, hc / 2), by - 0.25, `Viga corona VC-1 (+${vc.arriba.toFixed(2)})`);
  // D-3: nudo de cumbrera (y limatesas)
  y0 = by + 1.7; n3 = h.prims.length; const n = [ox + 1.6, y0 + 2.1], cu = A.limatesas.length > 0;
  tit(ox, y0, cu ? 'D-3. NUDO DE LIMATESAS (PLANTA)' : t0.dos ? 'D-3. NUDO DE CUMBRERA' : 'D-3. EMPALME DE PERLINES', cu ? 'Las dos limatesas y la media viga llegan a la cercha o viga principal' : t0.dos ? 'Las dos aguas se unen con platina' : 'Unión de dos perlines de 6 m');
  if (cu) {
    const tira = (a, b, g, c, f) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), w = [-(b[1] - a[1]) / L * g, (b[0] - a[0]) / L * g]; h.poli([[a[0] + w[0], a[1] + w[1]], [b[0] + w[0], b[1] + w[1]], [b[0] - w[0], b[1] - w[1]], [a[0] - w[0], a[1] - w[1]]], { closed: true, fill: f, c, w: 0.2 }); };
    tira([n[0], n[1] - 1.1], [n[0], n[1] + 1.1], 0.13, col, '#f6d9e4'); tira(n, [n[0] + 1.6, n[1]], 0.07, C_LT, '#ffffff'); tira(n, [n[0] - 1.5, n[1]], 0.09, C_MEDIA, '#d5edf3');
    for (const s of [1, -1]) tira(n, [n[0] - 1.05, n[1] + s * 1.05], 0.12, C_LT, '#f7d6d1');
    h.rect(n[0] - 0.3, n[1] - 0.3, 0.6, 0.6, { fill: '#9aa3ad', stroke: '#222222', lw: 0.25 });
    for (const [q, dy, t] of [[[n[0] + 0.3, n[1] - 0.2], -0.9, 'Platina 20×20 cm × 1/4", soldada'], [[n[0] + 1.6, n[1]], -0.25, 'Cumbrera: 2 perlines P-1'], [[n[0] + 0.1, n[1] + 0.8], 0.4, `${esCercha ? 'Cercha C-1' : 'Viga'} principal`], [[n[0] - 0.8, n[1] + 0.85], 1.05, 'LT: 2 perlines 2"×6", 45° en planta']]) { h.linea(q, [n[0] + 1.95, n[1] + dy], { w: 0.1, c: '#555555' }); h.texto([n[0] + 2.05, n[1] + dy + 0.04], t, { h: 1.5, align: 'left' }); }
  } else if (t0.dos) {
    const F = (x, y) => [n[0] + x * z, n[1] + 0.4 - y * z];
    for (const s of [1, -1]) { h.poli([F(0, 0), F(s * 0.38, -0.38 * p), F(s * 0.38, 0.1 - 0.38 * p), F(0, 0.1)], { closed: true, fill: '#f6d7bd', c: col, w: 0.3 }); h.poli([F(s * 0.05, 0.1 - 0.05 * p), F(s * 0.1, 0.1 - 0.1 * p), F(s * 0.1, 0.2 - 0.1 * p), F(s * 0.05, 0.2 - 0.05 * p)], { closed: true, fill: '#cfe3f8', c: AZUL_P, w: 0.25 }); h.linea(F(0, 0.205), F(s * 0.4, 0.205 - 0.4 * p), { w: 0.4, c: '#374151' }); }
    h.poli([F(-0.17, 0.235 - 0.17 * p), F(0, 0.24), F(0.17, 0.235 - 0.17 * p)], { w: 0.7, c: C_LT }); h.rect(...F(-0.1, 0.085), 0.2 * z, 0.09 * z, { fill: '#9aa3ad', stroke: '#222222', lw: 0.2 });
    for (const [q, dy, t] of [[F(0.12, 0.215), -0.75, 'Capote de zinc (cumbrera)'], [F(0.09, 0.14), -0.2, '2 perlines P-1 en la cumbrera'], [F(0.09, 0.03), 0.35, 'Platina 20×10 cm × 3/16" a cada lado']]) { h.linea(q, [n[0] + 1.95, n[1] + dy], { w: 0.1, c: '#555555' }); h.texto([n[0] + 2.05, n[1] + dy + 0.04], t, { h: 1.5, align: 'left' }); }
  } else {
    h.rect(n[0] - 1.4, n[1] - 0.2, 1.7, 0.35, { fill: '#cfe3f8', stroke: AZUL_P, lw: 0.25 }); h.rect(n[0] - 0.3, n[1] - 0.15, 1.7, 0.35, { fill: 'none', stroke: AZUL_P, lw: 0.25 }); h.cota([n[0] - 0.3, n[1] + 0.2], [n[0] + 0.3, n[1] + 0.2], '0.30', 0.35, { h: 1.5 }); h.texto([n[0], n[1] + 1], 'Traslape sobre una viga, con soldadura en los dos bordes', { h: 1.5 });
  }
  });
  // Título al pie; si llega hasta debajo de los detalles, baja para no pisarlos
  if (solo) { // D-3 al lado de D-2
    const a = h.bbox(n2, n3), b = h.bbox(n3); mover(h, n3, 1, [0, 0], [a.x1 + 10 * h.u - b.x0, a.y0 - b.y0]); h.prims = h.prims.slice(nDet);
    h.notas = ['Soldar con 6011 y pintar con anticorrosivo.', 'Ver la planta y las piezas en la lámina E-4. Secciones finales según el ingeniero.']; return h;
  }
  if (parte === 'planta') pieDePlano(h, cfg, T, '1', 'ESTRUCTURA DE TECHO', 12);
  else { const d = h.bbox(nDet), n0 = h.prims.length; pieDePlano(h, cfg, T, '1', 'ESTRUCTURA DE TECHO', 12); const b = h.bbox(n0); if (b.x1 > d.x0 && b.y0 < d.y1) mover(h, n0, 1, [0, 0], [0, d.y1 - b.y0]); }

  const usa = Object.keys(VIGA).filter((q) => A.vigas.some((v) => v.tipo === q));
  h.leyenda = [...usa.map((q) => ({ tipo: 'linea', color: VIGA[q].color, texto: `${marca[q]} ${VIGA[q].texto}` })), ...(A.medias.length ? [{ tipo: 'linea', color: C_MEDIA, texto: 'MV Media viga' }] : []),
    ...(A.cumbreras.length || A.limatesas.length ? [{ tipo: 'linea', color: C_LT, texto: A.limatesas.length ? 'LT Limatesa / cumbrera' : 'Cumbrera' }] : []), ...(A.limahoyas.length ? [{ tipo: 'linea', color: VC_COLOR, texto: 'LH Limahoya' }] : []), { tipo: 'linea', color: AZUL_P, texto: `P-1 Perlín 2"×4" @ ${cfg.sepPerlin} m` }];
  h.tabla = { titulo: 'Piezas de techo', cab: ['Marca', 'Sección', 'Cant.', 'Máx. m', 'Total m'], filas: piezas.map((q) => [q.marca, q.seccion.replace(/^(\d) perlines /, '$1× ').replace(/^Perlín /, '1× '), q.cant, q.largo.toFixed(2), q.metros.toFixed(1)]) };
  h.notas = ['Cada viga se apoya con parales en las paredes interiores que cruza. Claro libre hasta 4.5 m: 2"×4" doble; hasta 6 m: 2"×6" doble; mayor: cercha.', 'Total m: metros de perlín, ya contada la pieza doble. Largos medidos sobre la pendiente, con alero.', ...(partes.length > 1 && A.limahoyas.length && t0.dos ? ['La parte del ala que entra se arma sobre el techo principal, con parales a sus vigas.'] : []), 'Soldar con 6011 y pintar con anticorrosivo. Secciones finales según el ingeniero.', ...(parte === 'planta' ? ['Detalles en la lámina E-5.'] : [])];
  return h;
}

// ---------- E-1 Fundaciones ----------
function hojaFundaciones(proy, res, amb, techo, cant) {
  const est = cant.datos.estructura;
  if (est && est.sistema !== 'loseta') return hojaFundacionesMuro(proy, res, amb, cant);
  if (est && est.fundacion === 'zapatas') return hojaFundacionesZapatas(proy, res, amb, techo, cant);
  const h = new Hoja('E-1', 'Planta de fundaciones', 'FUND');
  const cfg = proy.config, c = res.caja, C = SISTEMA.corrido, dd = SISTEMA.dado;
  // cimiento corrido bajo TODAS las paredes (también bajo puertas: amarra las columnas)
  for (const m of proy.muros) {
    const [ax, ay] = [M(Math.min(m.a[0], m.b[0])), M(Math.min(m.a[1], m.b[1]))], [bx, by] = [M(Math.max(m.a[0], m.b[0])), M(Math.max(m.a[1], m.b[1]))];
    if (ay === by) h.rect(ax - C.ancho / 2, ay - C.ancho / 2, bx - ax + C.ancho, C.ancho, { fill: '#e3ded6', stroke: '#555555', lw: 0.12 });
    else h.rect(ax - C.ancho / 2, ay - C.ancho / 2, C.ancho, by - ay + C.ancho, { fill: '#e3ded6', stroke: '#555555', lw: 0.12 });
  }
  for (const col of res.columnas) {
    const x = M(col.p[0]), y = M(col.p[1]);
    h.rect(x - dd / 2, y - dd / 2, dd, dd, { fill: '#c9c2b6', stroke: '#222222', lw: 0.15 });
    h.rect(x - 0.065, y - 0.065, 0.13, 0.13, { fill: '#111111', stroke: '#111111', lw: 0.05 });
  }
  const z = cfg.zapata;
  for (const t of proy.terrazas || []) for (const p of postesTerraza(t, proy.muros)) {
    h.rect(M(p[0]) - z / 2, M(p[1]) - z / 2, z, z, { fill: 'none', stroke: '#7c5a3a', lw: 0.18, dash: true });
    h.rect(M(p[0]) - 0.065, M(p[1]) - 0.065, 0.13, 0.13, { fill: '#5b4636', stroke: '#5b4636', lw: 0.05 });
  }
  { const T = marcoCasa(proy, res, 0.3); cotasGenerales(h, res, T, { mm: 6, cruzar: true }); pieDePlano(h, cfg, T, '1', 'PLANTA DE FUNDACIONES', 11); }
  nombresCuartos(h, amb, false, 1.8);
  // Detalle CC-1: cimiento corrido, dado y columna
  const emb = est.emb, prof = est.desplante;
  const dx = M(c.maxX) + 2, dy = M(c.minY) + 1;
  const k = 2.2;
  const D = (x, y) => [dx + x * k, dy + y * k];
  detalle(h, [M(c.maxX), M(c.minY)], () => {
  const guia = (x, y, yt, t) => { h.poli([D(x, y), D(1.12, yt), D(1.21, yt)], { w: 0.1, c: '#555555' }); h.circulo(D(x, y), 0.03, { fill: '#555555', stroke: '#555555', lw: 0.05 }); h.texto(D(1.25, yt), t, { h: 1.7, align: 'left' }); };
  h.texto(D(0.3, -0.35), 'DETALLE CC-1', { h: 2.4, bold: true });
  h.texto(D(0.3, -0.2), 'Cimiento corrido y columna colada', { h: 1.6 });
  const top = 0.5; // nivel de piso
  h.rect(...D(-0.5, top - 0.02), 1.6 * k, (prof + 0.12) * k, { fill: '#f3ede3', stroke: '#f3ede3', lw: 0.01 });
  h.linea(D(-0.5, top), D(1.1, top), { w: 0.4 });
  h.rect(...D(0.3 - C.ancho / 2, top + prof - C.alto), C.ancho * k, C.alto * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
  for (const [bx, by] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) h.circulo(D(0.3 + bx * (C.ancho / 2 - 0.06), top + prof - C.alto / 2 + by * (C.alto / 2 - 0.06)), 0.05, { fill: '#111111', stroke: '#111111' });
  h.rect(...D(0.3 - dd / 2, top), dd * k, (prof - C.alto) * k, { fill: '#d7d2ca', stroke: '#222222', lw: 0.15 });
  h.rect(...D(0.3 - 0.065, top - 0.6), 0.13 * k, (emb + 0.6) * k, { fill: '#777777', stroke: '#222222', lw: 0.15 });
  h.rect(...D(0.3 + dd / 2, top - cfg.pisoEspesor), 0.6 * k, cfg.pisoEspesor * k, { fill: '#c9c2b6', stroke: '#555555', lw: 0.1 });
  guia(0.3 + C.ancho / 2 - 0.12, top + prof - C.alto / 2, top + prof - C.alto / 2 - 0.06, `Cimiento corrido ${C.ancho.toFixed(2)}×${C.alto.toFixed(2)} m`);
  h.texto(D(1.25, top + prof - C.alto / 2 + 0.06), `${C.barras} Ø3/8", estribos Ø1/4" @ ${C.sepEstribo.toFixed(2)} m`, { h: 1.7, align: 'left' });
  guia(0.3 + dd / 2 - 0.04, top + (prof - C.alto) * 0.6, top + (prof - C.alto) * 0.6, `Dado ${dd.toFixed(2)}×${dd.toFixed(2)} m, 4 Ø3/8"`);
  guia(0.3, top - 0.3, top - 0.3, `Columna ${est.largo.toFixed(2)} m, enterrada ${emb.toFixed(2)} m`);
  h.texto(D(1.25, top - 0.05), 'NPT ±0.00', { h: 1.7, align: 'left' });
  h.texto(D(1.25, top + prof), `−${prof.toFixed(2)} fondo de zanja`, { h: 1.7, align: 'left' });
  });
  h.leyenda = [{ tipo: 'color', color: '#e3ded6', texto: `Cimiento corrido CC-1 ${C.ancho.toFixed(2)}×${C.alto.toFixed(2)} m` }, { tipo: 'color', color: '#c9c2b6', texto: `Dado ${dd.toFixed(2)} m en cada columna` }, { tipo: 'col', texto: 'Columna pretensada' }];
  const d = cant.datos;
  h.tabla = { titulo: 'Concreto 3000 PSI', cab: ['Elemento', 'm³'], filas: [['Cimiento corrido', d.volViga.toFixed(2)], ['Dados', d.volDado.toFixed(2)], ...(d.volSolera ? [['Solera de concreto', d.volSolera.toFixed(2)]] : []), ['Piso (2500 PSI)', d.volPiso.toFixed(2)], ...(d.volAcera ? [['Acera (2500 PSI)', d.volAcera.toFixed(2)]] : [])] };
  h.notas = [`Cimiento corrido bajo ${est.metrosMuro.toFixed(1)} m de pared, desplante ${prof.toFixed(2)} m (mínimo 0.50 m bajo terreno natural).`, 'Colar las columnas aplomadas dentro del cimiento y el dado; no rellenar con tierra.', 'Suelo y dimensiones a confirmar por el ingeniero con el estudio de suelo.', 'Recubrimiento mínimo 5 cm.'];
  return h;
}

function hojaFundacionesZapatas(proy, res, amb, techo, cant) {
  const h = new Hoja('E-1', 'Planta de fundaciones', 'FUND');
  const cfg = proy.config, c = res.caja;
  const z = cfg.zapata, va = cfg.vigaAncho;
  for (const t of res.tramos) {
    if (t.tipo === 'error') continue;
    const [x1, y1] = [M(t.p1[0]), M(t.p1[1])], L = t.largo * Q;
    if (t.horizontal) h.rect(x1, y1 - va / 2, L, va, { fill: '#e3ded6', stroke: '#555555', lw: 0.12 });
    else h.rect(x1 - va / 2, y1, va, L, { fill: '#e3ded6', stroke: '#555555', lw: 0.12 });
  }
  for (const col of res.columnas) {
    const x = M(col.p[0]), y = M(col.p[1]);
    h.rect(x - z / 2, y - z / 2, z, z, { fill: 'none', stroke: '#222222', lw: 0.18, dash: true });
    h.rect(x - 0.065, y - 0.065, 0.13, 0.13, { fill: '#111111', stroke: '#111111', lw: 0.05 });
  }
  for (const t of proy.terrazas || []) for (const p of postesTerraza(t, proy.muros)) {
    h.rect(M(p[0]) - z / 2, M(p[1]) - z / 2, z, z, { fill: 'none', stroke: '#7c5a3a', lw: 0.18, dash: true });
    h.rect(M(p[0]) - 0.065, M(p[1]) - 0.065, 0.13, 0.13, { fill: '#5b4636', stroke: '#5b4636', lw: 0.05 });
  }
  { const T = marcoCasa(proy, res, 0.3); cotasGenerales(h, res, T, { mm: 6, cruzar: true }); pieDePlano(h, cfg, T, '1', 'PLANTA DE FUNDACIONES', 11); }
  nombresCuartos(h, amb, false, 1.8);
  // Detalle típico de zapata a la derecha
  const emb = cant.datos.emb;
  const dx = M(c.maxX) + 2, dy = M(c.minY) + 1;
  const k = 2.2; // el detalle se dibuja más grande
  const D = (x, y) => [dx + x * k, dy + y * k];
  detalle(h, [M(c.maxX), M(c.minY)], () => {
  const guia = (x, y, yt, t) => { h.poli([D(x, y), D(1.12, yt), D(1.21, yt)], { w: 0.1, c: '#555555' }); h.circulo(D(x, y), 0.03, { fill: '#555555', stroke: '#555555', lw: 0.05 }); h.texto(D(1.25, yt), t, { h: 1.7, align: 'left' }); };
  h.texto(D(0.3, -0.25), 'DETALLE ZAPATA Z-1', { h: 2.4, bold: true });
  h.linea(D(-0.5, 0.5), D(1.1, 0.5), { w: 0.4 });
  const top = 0.5; // nivel de piso en el detalle
  h.rect(...D(0.3 - z / 2, top + emb), z * k, cfg.zapataAlto * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
  h.rect(...D(0.3 - 0.2, top + cfg.vigaAlto), 0.4 * k, (emb - cfg.vigaAlto) * k, { fill: '#d7d2ca', stroke: '#222222', lw: 0.15 });
  h.rect(...D(0.3 - va / 2 - 0.25, top), (va + 0.5) * k, cfg.vigaAlto * k, { fill: '#c9c2b6', stroke: '#222222', lw: 0.15 });
  h.rect(...D(0.3 - 0.065, top - 0.6), 0.13 * k, (emb + 0.6) * k, { fill: '#777777', stroke: '#222222', lw: 0.15 });
  guia(0.3 + z / 2 - 0.05, top + emb + cfg.zapataAlto / 2, top + emb + cfg.zapataAlto / 2, `Zapata ${z.toFixed(2)}×${z.toFixed(2)}×${cfg.zapataAlto.toFixed(2)} m`);
  h.texto(D(1.25, top + emb + cfg.zapataAlto / 2 + 0.12), 'parrilla Ø3/8" @ 0.15 m', { h: 1.7, align: 'left' });
  guia(0.3, top - 0.3, top - 0.3, `Columna empotrada ${emb.toFixed(2)} m`);
  guia(0.3 + va / 2 + 0.1, top + cfg.vigaAlto / 2, top + cfg.vigaAlto / 2, `Viga amarre ${va.toFixed(2)}×${cfg.vigaAlto.toFixed(2)} m, 4 Ø3/8"`);
  h.texto(D(1.25, top + cfg.vigaAlto / 2 + 0.12), 'estribos Ø1/4" @ 0.15 m', { h: 1.7, align: 'left' });
  h.texto(D(1.25, top - 0.05), 'NPT ±0.00', { h: 1.7, align: 'left' });
  });
  h.leyenda = [{ tipo: 'color', color: '#e3ded6', texto: `Viga de amarre ${va.toFixed(2)}×${cfg.vigaAlto.toFixed(2)} m` }, { tipo: 'cuadro', texto: `Zapata Z-1 ${z.toFixed(2)}×${z.toFixed(2)} m` }, { tipo: 'col', texto: 'Columna pretensada' }];
  const d = cant.datos;
  h.tabla = { titulo: 'Concreto 3000 PSI', cab: ['Elemento', 'm³'], filas: [['Zapatas', d.volZap.toFixed(2)], ['Dados', d.volDado.toFixed(2)], ['Vigas de amarre', d.volViga.toFixed(2)], ['Piso (2500 PSI)', d.volPiso.toFixed(2)]] };
  h.notas = [`Total ${res.columnas.length} zapatas Z-1.`, 'Suelo a verificar por el ingeniero.', 'Recubrimiento mínimo 5 cm.'];
  return h;
}

// ---------- IH-1 Hidrosanitario ----------
function aparato(h, a) {
  const [x, y] = a.p;
  const azul = '#1f6fb2';
  if (a.tipo === 'inodoro') { h.rect(x - 0.2, y - 0.3, 0.4, 0.18, { fill: '#ffffff', stroke: azul, lw: 0.18 }); h.circulo([x, y + 0.08], 0.2, { fill: '#ffffff', stroke: azul, lw: 0.18 }); }
  else if (a.tipo === 'lavamanos') { h.rect(x - 0.25, y - 0.2, 0.5, 0.4, { fill: '#ffffff', stroke: azul, lw: 0.18 }); h.circulo([x, y], 0.12, { fill: 'none', stroke: azul, lw: 0.12 }); }
  else if (a.tipo === 'ducha') { h.rect(x - 0.4, y - 0.4, 0.8, 0.8, { fill: 'none', stroke: azul, lw: 0.18, dash: true }); h.linea([x - 0.4, y - 0.4], [x + 0.4, y + 0.4], { w: 0.1, c: azul }); h.linea([x - 0.4, y + 0.4], [x + 0.4, y - 0.4], { w: 0.1, c: azul }); }
  else if (a.tipo === 'lavatrastos') { h.rect(x - 0.4, y - 0.25, 0.8, 0.5, { fill: '#ffffff', stroke: azul, lw: 0.18 }); h.rect(x - 0.32, y - 0.17, 0.3, 0.34, { fill: 'none', stroke: azul, lw: 0.1 }); h.rect(x + 0.02, y - 0.17, 0.3, 0.34, { fill: 'none', stroke: azul, lw: 0.1 }); }
  else if (a.tipo === 'lavandero') { h.rect(x - 0.3, y - 0.3, 0.6, 0.6, { fill: '#eaf3fb', stroke: azul, lw: 0.18 }); h.linea([x - 0.3, y], [x + 0.3, y], { w: 0.1, c: azul }); }
  else if (a.tipo === 'lavadora') { h.rect(x - 0.3, y - 0.3, 0.6, 0.6, { fill: '#ffffff', stroke: azul, lw: 0.18 }); h.circulo([x, y], 0.2, { fill: 'none', stroke: azul, lw: 0.12 }); }
}
// Baños ampliados a la derecha de la planta, si caben en el papel
function detallesBanos(h, proy, amb, inst) {
  const u = h.u, hid = (a) => inst.hidro.some((q) => q.amb === a.id), grupos = [];
  for (const a of amb.ambientes.filter((x) => (x.tipo === 'bano' || x.tipo === 'lavanderia') && hid(x))) {
    let g = { r: [M(a.rect.x0), M(a.rect.y0), M(a.rect.x1), M(a.rect.y1)], n: [a.nombre] };
    for (let i = grupos.length - 1; i >= 0; i--) { const o = grupos[i]; if (o.r[0] <= g.r[2] + 0.3 && o.r[2] >= g.r[0] - 0.3 && o.r[1] <= g.r[3] + 0.3 && o.r[3] >= g.r[1] - 0.3) { g = { r: [Math.min(o.r[0], g.r[0]), Math.min(o.r[1], g.r[1]), Math.max(o.r[2], g.r[2]), Math.max(o.r[3], g.r[3])], n: [...o.n, ...g.n] }; grupos.splice(i, 1); } }
    grupos.push(g);
  }
  if (!grupos.length) return;
  const e = u * 1000, esc = [150, 100, 75, 50, 25].find((s) => e / s >= 1.5) || 25, k = e / esc, b = h.bbox(), pm = medidasLamina(proy.config.papel), libre = pm.w * u - (b.x1 - b.x0) - 16 * u, prims = [...h.prims], x = b.x1 + 12 * u; let y = b.y0 + 4 * u, n = 2;
  for (const g of grupos) {
    const v = [g.r[0] - 0.4, g.r[1] - 0.4, g.r[2] + 0.4, g.r[3] + 0.4], W = (v[2] - v[0]) * k, H = (v[3] - v[1]) * k, t = `DETALLE ${g.n.length > 1 ? 'DE BAÑOS' : g.n[0].toUpperCase()}`; if (Math.max(W, (Math.max(34, anchoLetras(t, true) * 3.4 * FT) + 12) * u) > libre || y + H + 18 * u - b.y0 > pm.h * u) continue;
    ampliar(h, prims, v, [x, y], k); tituloDibujo(h, x, y + H + 7 * u, String(n), t, false, esc);
    h.rect(v[0], v[1], v[2] - v[0], v[3] - v[1], { fill: 'none', stroke: '#111111', lw: 0.2, dash: true }); h.circulo([v[0], v[1]], 2.2 * u, { fill: '#ffffff', stroke: '#111111', lw: 0.25 }); h.texto([v[0], v[1]], n, { h: 2, bold: true });
    y += H + 20 * u; n++;
  }
}
const SIGLA = { inodoro: 'WC', lavamanos: 'LM', ducha: 'DU', lavatrastos: 'LT', lavandero: 'PI', lavadora: 'LA' };
function hojaHidro(proy, res, amb, inst) {
  const h = new Hoja('IH-1', 'Instalaciones hidrosanitarias', 'HIDRO');
  dibujarPlanta(h, res, proy.config, 'tenue');
  dibujarTerrazas(h, proy, false);
  for (const m of proy.muebles || []) if (['inodoro', 'lavamanos', 'ducha', 'cocinaL', 'pila', 'lavadora'].includes(m.tipo)) dibujarMueble(h, m, { c: '#8fa3b5', w: 0.13 });
  h.evitar = [...inst.hidro.map((a) => [a.p[0] - 0.45, a.p[1] - 0.45, a.p[0] + 0.45, a.p[1] + 0.45]), ...inst.tuberias.flatMap((t) => t.pts.slice(1).map((b, i) => [Math.min(b[0], t.pts[i][0]) - 0.08, Math.min(b[1], t.pts[i][1]) - 0.08, Math.max(b[0], t.pts[i][0]) + 0.08, Math.max(b[1], t.pts[i][1]) + 0.08]))];
  nombresCuartos(h, amb, false, 1.8);
  const AG = '#1f6fb2', NG = '#7a4b1f', c = res.caja, xm = (M(c.minX) + M(c.maxX)) / 2;
  const mayor = (l) => l.pts.slice(1).map((b, i) => [l.pts[i], b]).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0];
  const MU = { inodoro: 'inodoro', lavamanos: 'lavamanos', ducha: 'ducha', lavatrastos: 'cocinaL', lavandero: 'pila', lavadora: 'lavadora' };
  for (const a of inst.hidro) if (!(proy.muebles || []).some((m) => m.tipo === MU[a.tipo] && Math.hypot(M(m.x) - a.p[0], M(m.y) - a.p[1]) < 0.3)) aparato(h, a);
  for (const t of inst.tuberias) {
    if (t.tipo.startsWith('agua')) h.poli(t.pts, { w: t.tipo === 'agua34' ? 0.55 : 0.25, c: AG });
    else h.poli(t.pts, { w: t.tipo === 'negras4' ? 0.5 : 0.28, c: NG, dash: true });
  }
  for (const a of inst.hidro) { h.circulo(a.p, 1.6 * h.u, { fill: '#ffffff', stroke: AG, lw: 0.2, fijo: true }); h.texto(a.p, SIGLA[a.tipo] || '', { h: 1.2, bold: true, c: AG }); }
  // Sentido, diámetro y pendiente de cada tubería importante
  for (const t of inst.tuberias) {
    if (t.tipo === 'agua' || t.tipo === 'negras2') continue;
    const [a, b] = mayor(t), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.4) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], f = t.tipo === 'agua34' ? 0.5 : 0.5, q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], col = t.tipo === 'agua34' ? AG : NG;
    flecha(h, [q[0] - u[0] * 0.2, q[1] - u[1] * 0.2], [q[0] + u[0] * 0.2, q[1] + u[1] * 0.2], { c: col, punta: 0.3 });
    const txt = t.tipo === 'agua34' ? 'Agua Ø3/4"' : 'Ø4"  s = 2 %'; if (L < 2.2) continue;
    if (Math.abs(u[0]) > 0.5) h.texto([q[0], q[1] - 0.22], txt, { h: 1.5, c: col }); else h.texto([q[0] + (q[0] < xm === (t.tipo !== 'agua34') ? -0.22 : 0.22), q[1]], txt, { h: 1.5, c: col, rot: 90 });
  }
  for (const v of inst.ventilas) { h.circulo([v.p[0] + 0.38, v.p[1] - 0.2], 0.09, { fill: '#ffffff', stroke: NG, lw: 0.25 }); h.texto([v.p[0] + 0.52, v.p[1] - 0.15], 'V 2"', { h: 1.2, c: NG, align: 'left' }); }
  for (const l of inst.llaves) { const [x, y] = l.p; for (const s of [-1, 1]) h.poli([[x, y], [x + s * 0.14, y - 0.09], [x + s * 0.14, y + 0.09]], { closed: true, fill: AG, c: AG, w: 0.1 }); }
  for (const cj of inst.cajas) {
    const [x, y] = cj.p, izq = x < xm;
    h.rect(x - 0.25, y - 0.25, 0.5, 0.5, { fill: '#f3ede3', stroke: NG, lw: 0.3 }); h.linea([x - 0.25, y - 0.25], [x + 0.25, y + 0.25], { w: 0.1, c: NG });
    // rótulo por fuera del colector: arriba o abajo si corre horizontal, a un lado si baja
    const ys = inst.cajas.map((q) => q.p[1]), xs = inst.cajas.map((q) => q.p[0]), arr = y < M(c.minY), aba = y > M(c.maxY), punta = cj.final || cj.esquina || ((arr || aba) && (x === Math.min(...xs) || x === Math.max(...xs)) && x !== xm && (x < M(c.minX) || x > M(c.maxX)));
    const v = !punta && (arr || aba), o = v ? { align: 'center' } : { align: izq ? 'right' : 'left' }, px = v ? x : x + (izq ? -0.35 : 0.35), py = v ? (arr ? y - 0.6 : y + 0.5) : y - 0.02;
    h.texto([px, py], cj.n, { h: 1.6, bold: true, c: NG, ...o });
    h.texto([px, py + 0.24], `prof. ${cj.prof.toFixed(2)}`, { h: 1.3, c: NG, ...o });
  }
  { const T = marcoCasa(proy, res), R = [Math.min(T[0], ...inst.cajas.map((q) => q.p[0] - 11 * h.u)), Math.min(T[1], ...inst.cajas.map((q) => q.p[1] - 5 * h.u)), T[2], Math.max(T[3], ...inst.cajas.map((q) => q.p[1])) + 1.8]; cotasGenerales(h, res, R, { mm: 5 }); pieDePlano(h, proy.config, R, '1', 'PLANTA HIDROSANITARIA', 8); }
  const fin = inst.cajas.find((q) => q.final), fosa = Number(proy.config.fosa) === 1;
  if (fin) { const d = fosa ? -1 : 1; flecha(h, [fin.p[0], fin.p[1] + d * 0.25], [fin.p[0], fin.p[1] + d * 1.1], { c: NG, w: 0.5 }); h.texto([fin.p[0], fin.p[1] + d * 1.35], fosa ? 'A FOSA SÉPTICA' : 'A RED DE AGUAS NEGRAS', { h: 1.6, bold: true, c: NG }); }
  detallesBanos(h, proy, amb, inst);
  if (inst.medidor) {
    const [mx, my] = inst.medidor;
    h.rect(mx - 0.22, my - 0.15, 0.44, 0.3, { fill: '#ffffff', stroke: AG, lw: 0.3 }); h.texto([mx, my + 0.04], 'M', { h: 1.4, bold: true, c: AG });
    h.linea([mx, my + 0.15], [mx, my + 1], { w: 0.55, c: AG }); const junto = fin && Math.abs(fin.p[0] - mx) < 4, iz = junto && fin.p[0] > mx; h.texto(junto ? [mx + (iz ? -0.35 : 0.35), my + 0.6] : [mx, my + 1.25], 'MEDIDOR ENACAL', { h: 1.6, bold: true, c: AG, align: junto ? (iz ? 'right' : 'left') : 'center' });
  }
  const r = inst.resumen;
  h.leyenda = [{ tipo: 'linea', color: AG, texto: 'Agua: principal 3/4" y ramales 1/2"' }, { tipo: 'llave', color: AG, texto: 'Llave de paso' }, { tipo: 'punteada', color: NG, texto: 'Aguas negras 4" (gruesa) y 2"' }, { tipo: 'color', color: '#f3ede3', texto: 'CR: caja de registro' }];
  h.tabla = { titulo: 'Aparatos y tuberías', cab: ['Elemento', 'Cant.'], filas: [
    ...Object.entries(r.aparatos || {}).filter(([, n]) => n).map(([k, n]) => [`${SIGLA[k]}  ${inst.hidro.find((a) => a.tipo === k)?.nombre || k}`, n]),
    ...(inst.hidro.length ? [['Agua 3/4" principal (m)', r.agua34.toFixed(1)], ['Agua 1/2" ramales (m)', r.agua12.toFixed(1)], ['Drenaje 2" (m)', r.des2.toFixed(1)], ['Drenaje 4" (m)', r.des4.toFixed(1)], ['Cajas de registro', r.cajas], ['Llaves de paso', r.llaves]] : []),
  ] };
  h.notas = ['El agua entra por una sola tubería principal y cada cuarto tiene su ramal con llave de paso.', 'Drenaje con pendiente de 2 % y uniones en yee a 45°. V 2": ventilación sobre el techo.', 'En los cruces, el agua va al menos 30 cm por encima del drenaje.', ...(fosa ? ['Con fosa séptica se recomienda una trampa de grasa a la salida de la cocina.'] : []), 'prof.: hondura del fondo de la caja. Ajustar al nivel real del terreno y de la calle.'];
  return h;
}

// ---------- A-0 Planta de conjunto (terreno) ----------
function hojaConjunto(proy, res, cant) {
  const h = new Hoja('A-0', 'Planta de conjunto', 'CONJ');
  const c = res.caja, l = proy.lote, cfg = proy.config, tc = cant.datos.techo;
  { const T = marcoCasa(proy, res, 0.7), r = l && normRect(l), R = r ? [Math.min(T[0], M(r.x0)), Math.min(T[1], M(r.y0)), Math.max(T[2], M(r.x1)), Math.max(T[3], M(r.y1)) + 2] : T; pieDePlano(h, cfg, R, '1', 'PLANTA DE CONJUNTO', 14); }
  if (l) {
    const r = normRect(l), a = areaConstruible(l);
    h.rect(M(r.x0), M(r.y0), M(r.x1 - r.x0), M(r.y1 - r.y0), { fill: '#eef6ea', stroke: '#16a34a', lw: 0.45 });
    h.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, { fill: 'none', stroke: '#16a34a', lw: 0.15, dash: true });
    h.cota([M(r.x0), M(r.y1)], [M(r.x1), M(r.y1)], `${M(r.x1 - r.x0).toFixed(2)} m`, 1.0, { h: 2.4 });
    h.cota([M(r.x1), M(r.y0)], [M(r.x1), M(r.y1)], `${M(r.y1 - r.y0).toFixed(2)} m`, 1.0, { h: 2.4 });
    // distancias de la casa a los linderos
    h.cota([M(r.x0), M(c.minY) + 0.6], [M(c.minX), M(c.minY) + 0.6], `${M(c.minX - r.x0).toFixed(2)}`, 0, { h: 1.8 });
    h.cota([M(c.maxX), M(c.minY) + 0.6], [M(r.x1), M(c.minY) + 0.6], `${M(r.x1 - c.maxX).toFixed(2)}`, 0, { h: 1.8 });
    h.cota([M(c.minX) + 0.6, M(r.y0)], [M(c.minX) + 0.6, M(c.minY)], `${M(c.minY - r.y0).toFixed(2)}`, 0, { h: 1.8 });
    h.cota([M(c.minX) + 0.6, M(c.maxY)], [M(c.minX) + 0.6, M(r.y1)], `${M(r.y1 - c.maxY).toFixed(2)}`, 0, { h: 1.8 });
    h.texto([M(r.x0 + r.x1) / 2, M(r.y1) + 2.2], 'CALLE / ACCESO', { h: 2.4, bold: true, c: '#555555' });
    if (Number(cfg.muroPerimetral)) {
      const pw = Number(cfg.portonAncho) || 3, cx = M(r.x0 + r.x1) / 2;
      h.poli([[cx - pw / 2, M(r.y1)], [M(r.x0), M(r.y1)], [M(r.x0), M(r.y0)], [M(r.x1), M(r.y0)], [M(r.x1), M(r.y1)], [cx + pw / 2, M(r.y1)]], { w: 0.7, c: '#334155' });
      h.texto([cx, M(r.y1) + 0.9], `Portón ${pw.toFixed(2)} m · muro perimetral de losetas, ${Number(cfg.altoPerimetral || 2).toFixed(2)} m de alto`, { h: 1.7 });
    }
  }
  dibujarTerrazas(h, proy, false);
  // huella real de la casa (en L, T o U se dibuja cada cuerpo) y la proyección del techo
  const cuerpos = cant.datos.cubierta?.partes || (tc ? [tc] : []);
  if (cuerpos.length) for (const t of cuerpos) {
    h.rect(t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0, { fill: '#cfd6de', stroke: 'none' });
  } else h.rect(M(c.minX), M(c.minY), c.ancho, c.fondo, { fill: '#cfd6de', stroke: '#222222', lw: 0.4 });
  // solo el borde de afuera: sin líneas donde se juntan los cuerpos
  for (const [a, b] of contornoTecho(cuerpos)) h.linea(a, b, { w: 0.15, c: '#555555', dash: true });
  for (const [a, b] of contornoTecho(cuerpos.map((t) => ({ ...t, alero: 0.01 })))) h.linea(a, b, { w: 0.4, c: '#222222' });
  for (const q of cant.datos.cubierta?.armado?.quiebres || []) h.linea(q.a, q.b, { w: 0.2, c: '#6b7280' });
  if (!l) cotasGenerales(h, res, marcoCasa(proy, res, 0.7), { mm: 5 });
  // el nombre va en el cuerpo más grande, no en el patio
  const mayor = [...cuerpos].sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0] || { x0: M(c.minX), x1: M(c.maxX), y0: M(c.minY), y1: M(c.maxY) };
  const cx = (mayor.x0 + mayor.x1) / 2, cy = (mayor.y0 + mayor.y1) / 2, vivienda = cant.datos.areaInterior || c.ancho * c.fondo;
  h.rect(cx - 12 * h.u, cy - 2.5 * h.u, 24 * h.u, 8 * h.u, { fill: '#cfd6de', stroke: 'none' }); h.texto([cx, cy], 'VIVIENDA', { h: 2.6, bold: true });
  h.texto([cx, cy + 3.6 * h.u], `${c.ancho.toFixed(2)} × ${c.fondo.toFixed(2)} m`, { h: 1.8 });
  const areaLote = l ? M(normRect(l).x1 - normRect(l).x0) * M(normRect(l).y1 - normRect(l).y0) : 0;
  const construida = vivienda + (cant.datos.areaTerr || 0);
  h.leyenda = [...(l ? [{ tipo: 'color', color: '#eef6ea', texto: 'Terreno' }, { tipo: 'cuadro', texto: 'Área construible (retiros)' }] : [{ tipo: 'cuadro', texto: 'Proyección del techo' }]), { tipo: 'color', color: '#cfd6de', texto: 'Vivienda' }, { tipo: 'color', color: '#f3ead8', texto: 'Terraza / porche' }];
  h.tabla = { titulo: 'Cuadro de áreas', cab: ['Concepto', 'm²'], filas: [
    ...(l ? [['Terreno', areaLote.toFixed(2)]] : []), ['Vivienda', vivienda.toFixed(2)], ['Terrazas', (cant.datos.areaTerr || 0).toFixed(2)], ['Total construido', construida.toFixed(2)],
    ...(l ? [['Ocupación del suelo (FOS)', ((construida / areaLote) * 100).toFixed(1) + ' %']] : []),
  ] };
  h.notas = l ? [`Retiros: frente ${l.retiroFrente ?? 2} m, fondo ${l.retiroFondo ?? 1.5} m, laterales ${l.retiroLados ?? 1} m.`, 'Verificar retiros exigidos por la alcaldía.'] : ['Dibuja el lote con la herramienta Lote para ver retiros y ocupación.'];
  return h;
}

// ---------- C-1 Cronograma ----------
function hojaCronograma(proy, crono) {
  const h = new Hoja('C-1', 'Cronograma de obra', 'CRONO'); h.letra = 1.4; h.sinEscala = true;
  const dia = Math.min(0.5, 30 / crono.totalDias), fila = 1.0, x0 = 11;
  const fmtF = (f) => f.toLocaleDateString('es', { day: '2-digit', month: 'short' });
  h.texto([0, -0.5 - 8.5 * h.u], `Duración estimada: ${crono.totalDias} días hábiles (${crono.semanas} semanas) con ${crono.cuadrilla} trabajadores`, { h: 2.6, bold: true, align: 'left' });
  for (let k = 0; k <= crono.totalDias; k += 6) {
    h.linea([x0 + k * dia, -0.4], [x0 + k * dia, crono.etapas.length * fila], { w: 0.08, c: '#cfd6de' });
    h.texto([x0 + k * dia, -0.4 - 1.8 * h.u], `S${k / 6 + 1}`, { h: 1.6, c: '#555555' });
  }
  crono.etapas.forEach((e, i) => {
    const y = i * fila;
    h.texto([0, y + 0.45], e.nombre, { h: 1.9, align: 'left' });
    h.rect(x0 + e.ini * dia, y + 0.15, Math.max(e.dias * dia, 0.2), 0.6, { fill: e.color, stroke: e.color, lw: 0.05 });
    h.texto([x0 + e.fin * dia + 0.25, y + 0.45], `${e.dias} d · ${fmtF(e.desde)}`, { h: 1.5, align: 'left', c: '#555555' });
  });
  h.tabla = { titulo: 'Flujo de pagos semanal (C$)', cab: ['Semana', 'Monto'], filas: crono.flujo.map((f) => [`S${f.semana} (${fmtF(f.desde)})`, Math.round(f.monto).toLocaleString('es')]) };
  h.notas = [`Inicio: ${crono.inicio.toLocaleDateString('es')}. Fin estimado: ${crono.finFecha.toLocaleDateString('es')}.`, 'Días hábiles de lunes a sábado. Rendimientos aproximados.'];
  return h;
}

// ---------- E-2 Detalles constructivos ----------
function hojaDetalles(proy, res, cant) {
  const h = new Hoja('E-2', 'Detalles constructivos', 'DETALLE'); h.letra = 1.3; h.sinEscala = true;
  const cfg = proy.config, est = cant.datos.estructura, tc = cant.datos.techo;
  const gris = '#777777', conc = '#a7a29a', g = Math.max(0.04, Number(cfg.gruesoLoseta) || 0.05), s = COLUMNA.seccion;
  const titulo = (x, y, t, sub) => { h.texto([x, y], t, { h: 2.4, bold: true, align: 'left' }); if (sub) h.texto([x, y + 0.45], sub, { h: 1.6, align: 'left', c: '#555555' }); };
  // 1. Tipos de columna en planta (escala 1:10 aprox.)
  const k1 = 7, ra = 0.045, rp = 0.025;
  titulo(0, 0, '1. TIPOS DE COLUMNA', 'Planta, 13×13 cm con ranuras para la loseta');
  const tipos = [['Final', ['E']], ['Esquina', ['E', 'S']], ['Paso', ['O', 'E']], ['T', ['O', 'E', 'S']], ['Cruz', ['N', 'S', 'E', 'O']]];
  tipos.forEach(([nom, dirs], i) => {
    const cx = 0.8 + i * 2.1, cy = 2.2, L = s * k1;
    h.rect(cx - L / 2, cy - L / 2, L, L, { fill: gris, stroke: '#222222', lw: 0.2 });
    for (const d of dirs) {
      const w = ra * k1, dp = rp * k1;
      if (d === 'E') h.rect(cx + L / 2 - dp, cy - w / 2, dp, w, { fill: '#ffffff', stroke: '#222222', lw: 0.12 });
      if (d === 'O') h.rect(cx - L / 2, cy - w / 2, dp, w, { fill: '#ffffff', stroke: '#222222', lw: 0.12 });
      if (d === 'S') h.rect(cx - w / 2, cy + L / 2 - dp, w, dp, { fill: '#ffffff', stroke: '#222222', lw: 0.12 });
      if (d === 'N') h.rect(cx - w / 2, cy - L / 2, w, dp, { fill: '#ffffff', stroke: '#222222', lw: 0.12 });
    }
    h.texto([cx, cy + L / 2 + 0.5], nom, { h: 1.8 });
    h.texto([cx, cy + L / 2 + 0.85], `${res.colTipos[{ Final: 'final', Esquina: 'esquina', Paso: 'paso', T: 't', Cruz: 'cruz' }[nom]] || 0} pzas`, { h: 1.5, c: '#555555' });
  });
  // 2. Unión loseta-columna (planta)
  const ox2 = 11.5;
  titulo(ox2, 0, '2. UNIÓN LOSETA–COLUMNA', 'Planta; la loseta entra en la ranura y se sella');
  { const cx = ox2 + 2.2, cy = 2.2, L = s * k1, w = ra * k1, dp = rp * k1, gl = g * k1;
    h.rect(cx - L / 2, cy - L / 2, L, L, { fill: gris, stroke: '#222222', lw: 0.2 });
    for (const sg of [-1, 1]) {
      h.rect(sg > 0 ? cx + L / 2 - dp : cx - L / 2, cy - w / 2, dp, w, { fill: '#ffffff', stroke: '#222222', lw: 0.12 });
      const x0 = sg > 0 ? cx + L / 2 - dp + 0.04 : cx - L / 2 - 1.6;
      h.rect(x0, cy - gl / 2, 1.6 + dp - 0.04, gl, { fill: '#cfd6dc', stroke: '#222222', lw: 0.15 });
    }
    h.texto([cx, cy - L / 2 - 0.35], 'Columna 13×13 cm, 5000 PSI', { h: 1.6 });
    h.texto([cx + 2.4, cy + 0.6], `Loseta ${(g * 100).toFixed(0)} cm`, { h: 1.6 });
    h.texto([cx, cy + L / 2 + 0.55], 'Juntas selladas con mortero 1:3 o sellador elastomérico por fuera', { h: 1.5, c: '#555555' });
  }
  // 3. Solera y anclaje del techo (corte)
  const ox3 = 0, oy3 = 6.2, k3 = 3.2;
  titulo(ox3, oy3, '3. VIGA CORONA Y ANCLAJE DEL TECHO', est?.solera === 'concreto' ? 'Solera de concreto 15×15 cm, 4 Ø3/8", estribos Ø1/4" @ 15 cm' : 'Perfil C 6"×2" chapa 14 soldado a cada columna');
  { const cx = ox3 + 2.5, base = oy3 + 5.6, D = (x, y) => [cx + x * k3, base - y * k3];
    h.rect(...D(-s / 2, 0.6), s * k3, 0.6 * k3, { fill: gris, stroke: '#222222', lw: 0.15 });
    for (let i = 0; i < 2; i++) h.rect(...D(-g / 2, (i + 1) * 0.25), g * k3, 0.25 * k3, { fill: '#cfd6dc', stroke: '#222222', lw: 0.1 });
    if (est?.solera === 'concreto') { h.rect(...D(-0.075, 0.75), 0.15 * k3, 0.15 * k3, { fill: conc, stroke: '#222222', lw: 0.2 }); for (const [a, b] of [[-0.045, 0.645], [0.045, 0.645], [-0.045, 0.705], [0.045, 0.705]]) h.circulo(D(a, b), 0.05, { fill: '#111111', stroke: '#111111' }); }
    else { h.poli([D(-0.025, 0.75), D(-0.05, 0.75), D(-0.05, 0.6), D(0.05, 0.6), D(0.05, 0.75), D(0.025, 0.75)], { w: 0.35 }); h.poli([D(0, 0.45), D(0, 0.66)], { w: 0.25, c: '#b45309' }); h.texto(D(0.25, 0.5), 'Varilla 3/8" doblada, colada en la columna y soldada al perfil', { h: 1.5, align: 'left' }); }
    // viga de techo y angular
    h.poli([D(-0.6, 0.78), D(0.6, 0.78 + 1.2 * (cfg.pendiente / 100)), D(0.6, 0.93 + 1.2 * (cfg.pendiente / 100)), D(-0.6, 0.93)], { closed: true, fill: '#dbeafe', w: 0.2 });
    h.poli([D(0.06, 0.75), D(0.06, 0.86), D(0.13, 0.86)], { w: 0.3, c: '#b45309' });
    h.texto(D(0.25, 0.86), 'Angular 2"×2"×1/8" + perno 3/8" (2 por viga)', { h: 1.5, align: 'left' });
    h.texto(D(0.65, 1.05), 'Viga o cercha de perlín soldada', { h: 1.5, align: 'left' });
    h.texto(D(0.25, 0.2), 'Losetas', { h: 1.5, align: 'left' });
  }
  // 4. Culata
  const ox4 = 11.5, oy4 = 6.2;
  const cul = est?.culatas?.[0];
  if (cul) titulo(ox4, oy4, '4. CULATA', cul.tipo === 'losetas' ? 'Losetas cortadas a la pendiente sobre columnas de 3.80 m' : 'Cerrada con lámina sobre marco de perlín 2"×4"');
  if (cul && tc) {
    const L = cul.luz, sub = cul.subida, k4 = Math.min(1, 8 / L), x0 = ox4 + 0.5, base = oy4 + 4.6, D = (x, y) => [x0 + x * k4, base - y * k4];
    const H = Number(cfg.altoMuro);
    h.rect(...D(0, H), L * k4, H * k4, { fill: '#eef0f2', stroke: '#222222', lw: 0.2 });
    const tri = tc.dos ? [D(0, H), D(L / 2, H + sub), D(L, H)] : [D(0, H), D(0, H + sub), D(L, H)];
    h.poli(tri, { closed: true, fill: cul.tipo === 'losetas' ? '#cfd6dc' : '#e9edf1', w: 0.3 });
    if (cul.tipo === 'losetas') for (let y = H + cfg.altoLoseta; y < H + sub; y += cfg.altoLoseta) { const w = tc.dos ? L * (1 - (y - H) / sub) : L * (1 - (y - H) / sub); h.linea(D(tc.dos ? (L - w) / 2 : 0, y), D(tc.dos ? (L + w) / 2 : w, y), { w: 0.1 }); }
    else for (let x = 0.8; x < L; x += 0.8) h.linea(D(x, H), D(x, H + (tc.dos ? Math.min(x, L - x) : L - x) * (sub / (tc.dos ? L / 2 : L))), { w: 0.08, c: '#9aa3ad' });
    h.texto(D(L / 2, H / 2), `Luz ${L.toFixed(2)} m · sube ${sub.toFixed(2)} m`, { h: 1.6 });
  }
  // 5. Dintel de puerta
  const ox5 = cul ? 0 : ox4, oy5 = cul ? 13.4 : oy4, k5 = cul ? 1.1 : 1.5;
  titulo(ox5, oy5, `${cul ? 5 : 4}. PUERTA ENTRE COLUMNAS`, 'La loseta de arriba trabaja como dintel; no se corta');
  { const x0 = ox5 + 0.6, base = oy5 + 1 + Number(cfg.altoMuro) * k5, D = (x, y) => [x0 + x * k5, base - y * k5], H = Number(cfg.altoMuro), P = Number(cfg.altoPuerta), A = 1.0;
    for (const x of [0, A]) h.rect(...D(x - s / 2, H), s * k5, H * k5, { fill: gris, stroke: '#222222', lw: 0.15 });
    for (let y = P; y < H; y += cfg.altoLoseta) h.rect(...D(s / 2, y + cfg.altoLoseta), (A - s) * k5, cfg.altoLoseta * k5, { fill: '#cfd6dc', stroke: '#222222', lw: 0.12 });
    h.rect(...D(s / 2, P), (A - s) * k5, P * k5, { fill: '#f6e7d4', stroke: '#8b5e3c', lw: 0.15 });
    h.texto(D(A + 0.25, P + 0.2), `Puerta de ${A.toFixed(2)} m × ${P.toFixed(2)} m`, { h: 1.5, align: 'left' });
    h.texto(D(A + 0.25, H - 0.15), 'Loseta dintel (pieza completa)', { h: 1.5, align: 'left' });
  }
  // Cuadro de acabados
  const cielo = { no: 'Sin cielo', pvc: 'PVC', gypsum: 'Gypsum' }[cfg.cielo] || 'Sin cielo';
  h.tabla = { titulo: 'Cuadro de acabados', cab: ['Elemento', 'Acabado'], filas: [
    ['Piso', `Concreto ${(cfg.pisoEspesor * 100).toFixed(1)} cm${Number(cfg.ceramica) ? ' + cerámica' : ' lujado'}`],
    ['Paredes', `${Number(cfg.repello) ? 'Repello, fino' : 'Juntas selladas'} + pintura`],
    ['Cielo', cielo],
    ['Techo', `Zinc cal. 26${Number(cfg.aislante) ? ' + aislante' : ''}`],
    ['Puertas', 'Sólidas con marco'],
    ['Ventanas', 'Aluminio, vidrio 4 mm'],
    ['Baños', 'Enchape 1.80 m en ducha'],
    ['Exterior', `${Number(cfg.acera) ? 'Acera 0.80 m' : 'Sin acera'}${Number(cfg.canales) ? ' + canales' : ''}`],
  ] };
  h.notas = ['Detalles típicos del sistema de columnas y losetas; dimensiones finales según el ingeniero.', 'Soldaduras con electrodo E6013 y anticorrosivo.'];
  return h;
}

// ---------- E-1 y E-2 para bloque confinado y concreto colado ----------
function hojaFundacionesMuro(proy, res, amb, cant) {
  const h = new Hoja('E-1', 'Planta de fundaciones', 'FUND'), cfg = proy.config, c = res.caja, est = cant.datos.estructura, C = est.corrido, g = infoSistema(cfg).grueso, bloque = est.sistema === 'bloque', mu = cant.datos.muro;
  const banda = (an, o) => { for (const m of proy.muros) { const x0 = M(Math.min(m.a[0], m.b[0])), y0 = M(Math.min(m.a[1], m.b[1])), x1 = M(Math.max(m.a[0], m.b[0])), y1 = M(Math.max(m.a[1], m.b[1])); h.rect(x0 - an / 2, y0 - an / 2, x1 - x0 + an, y1 - y0 + an, o); } };
  banda(C.ancho, { fill: '#e3ded6', stroke: '#555555', lw: 0.12 }); banda(g, { fill: '#b8b2a7', stroke: '#777777', lw: 0.08 });
  for (const k of est.cols) h.rect(M(k.p[0]) - 0.075, M(k.p[1]) - 0.075, 0.15, 0.15, { fill: '#111111', stroke: '#111111', lw: 0.05 });
  for (const t of proy.terrazas || []) for (const p of postesTerraza(t, proy.muros)) { h.rect(M(p[0]) - 0.25, M(p[1]) - 0.25, 0.5, 0.5, { fill: 'none', stroke: '#7c5a3a', lw: 0.18, dash: true }); h.rect(M(p[0]) - 0.075, M(p[1]) - 0.075, 0.15, 0.15, { fill: '#5b4636', stroke: '#5b4636', lw: 0.05 }); }
  nombresCuartos(h, amb, false, 1.8);
  const x0 = M(c.minX), x1 = M(c.maxX), y0 = M(c.minY), y1 = M(c.maxY);
  { const T = marcoCasa(proy, res, 0.3); cotasGenerales(h, res, T, { mm: 6, cruzar: true }); pieDePlano(h, cfg, T, '1', 'PLANTA DE FUNDACIONES', 11); }
  // detalle en corte
  const k = 3.4, ox = x1 + 2.6, base = y0 + 3, D = (x, y) => [ox + x * k, base - y * k], prof = C.desplante;
  detalle(h, [x1, y0], () => {
  h.texto([ox, y0 - 0.2], 'DETALLE CC-1', { h: 2.4, bold: true });
  h.rect(...D(-0.45, 0), 0.9 * k, (prof + 0.08) * k, { fill: '#f3ede3', stroke: '#f3ede3', lw: 0.01 });
  h.rect(...D(-C.ancho / 2, -prof + C.alto), C.ancho * k, C.alto * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) h.circulo(D(a * (C.ancho / 2 - 0.05), -prof + C.alto / 2 + b * (C.alto / 2 - 0.05)), 0.05, { fill: '#111111', stroke: '#111111' });
  const filas = []; // [alto, texto, x de la pieza señalada]
  if (bloque) {
    h.rect(...D(-g / 2, -0.2), g * k, (prof - C.alto - 0.2) * k, { fill: '#cbc5ba', stroke: '#222222', lw: 0.15 });
    h.rect(...D(-g / 2, 0), g * k, 0.2 * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
    for (let i = 0; i < 2; i++) h.rect(...D(-g / 2, (i + 1) * 0.2), g * k, 0.2 * k, { fill: '#cbc5ba', stroke: '#222222', lw: 0.12 });
    h.rect(...D(g / 2, 0), 0.35 * k, cfg.pisoEspesor * k, { fill: '#c9c2b6', stroke: '#555555', lw: 0.1 });
    filas.push([0.3, 'Bloque de 6" (15×20×40)', 0.03], [-0.13, 'Viga asísmica 15×20, 4 Ø3/8"', 0.03], [-0.27, 'Hilada de arranque', 0.03]);
  } else {
    h.rect(...D(-g / 2, 0.4), g * k, (0.4 + prof - C.alto) * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
    h.linea(D(0, 0.4), D(0, -prof + 0.05), { w: 0.25, c: '#b45309' });
    h.rect(...D(g / 2, 0), 0.35 * k, 0.1 * k, { fill: '#c9c2b6', stroke: '#555555', lw: 0.12 });
    filas.push([0.3, 'Pared de concreto de 10 cm', 0.03], [0.18, 'Malla Ø4.6 mm @ 15 cm', 0], [-0.04, 'Losa de 10 cm, Ø4.6 mm @ 20 cm', 0.3], [-0.16, 'Pines Ø3/8" @ 30 cm', 0]);
  }
  filas.push([-prof + C.alto / 2, `Cimiento ${C.ancho.toFixed(2)}×${C.alto.toFixed(2)} m, ${C.barras} Ø3/8"`, C.ancho / 2 - 0.1], [-prof + C.alto / 2 - 0.09, `estribos Ø1/4" @ ${C.sepEstribo.toFixed(2)} m`], [-prof - 0.05, `−${prof.toFixed(2)} fondo de zanja`], [0.05, 'NPT ±0.00']);
  // de arriba hacia abajo, sin que un texto pise a otro
  let previo = Infinity;
  for (const [y, t, px] of filas.sort((a, b) => b[0] - a[0])) { previo = Math.min(y, previo - 0.085); h.texto(D(0.56, previo), t, { h: 1.6, align: 'left' }); if (px != null) { h.poli([D(px, y), D(0.47, previo), D(0.54, previo)], { w: 0.1, c: '#555555' }); h.circulo(D(px, y), 0.03, { fill: '#555555', stroke: '#555555', lw: 0.05 }); } }
  });
  h.leyenda = [{ tipo: 'color', color: '#e3ded6', texto: `Cimiento corrido ${C.ancho.toFixed(2)}×${C.alto.toFixed(2)} m` }, { tipo: 'color', color: '#b8b2a7', texto: bloque ? 'Pared de bloque' : 'Pared colada' }, ...(bloque ? [{ tipo: 'col', texto: 'Columna 15×15 cm, 4 Ø3/8"' }] : []), ...((proy.terrazas || []).length ? [{ tipo: 'cuadro', texto: 'Dado 0.50×0.50 m bajo poste de porche' }] : [])];
  h.tabla = { titulo: 'Concreto 3000 PSI', cab: ['Elemento', 'm³'], filas: bloque ? [['Cimiento corrido', mu.volCim.toFixed(2)], ['Viga asísmica', mu.volAsis.toFixed(2)], ['Columnas, viga intermedia y jambas', mu.volElem.toFixed(2)], ['Viga corona', mu.volCorona.toFixed(2)]] : [['Cimiento', mu.volCim.toFixed(2)], ['Losa', mu.volLosa.toFixed(2)], ['Paredes', mu.volMuro.toFixed(2)], ['Viajes de camión (7 m³)', String(mu.camiones)]] };
  h.notas = [`Cimiento bajo ${est.metrosMuro.toFixed(1)} m de pared.`, bloque ? 'Dejar las varillas de cada columna ancladas en el cimiento.' : 'Colar primero cimiento y losa; dejar los pines y las tuberías antes de armar las paredes.', 'Dimensiones y suelo por verificar por el ingeniero.'];
  return h;
}
function hojaDetallesMuro(proy, res, cant) {
  const h = new Hoja('E-2', 'Detalles constructivos', 'DETALLE'); h.letra = 1.3; h.sinEscala = true; const cfg = proy.config, est = cant.datos.estructura, bloque = est.sistema === 'bloque', g = infoSistema(cfg).grueso, H = Number(cfg.altoMuro), mu = cant.datos.muro;
  const titulo = (x, y, t, sub) => { h.texto([x, y], t, { h: 2.4, bold: true, align: 'left' }); h.texto([x, y + 0.45], sub, { h: 1.6, align: 'left', c: '#555555' }); };
  const conc = '#a7a29a', blo = '#d6d1c7', punto = (p) => h.circulo(p, 0.06, { fill: '#111111', stroke: '#111111' });
  // Línea que une el texto con lo que señala
  const guia = (de, a, t, o = {}) => { h.linea(de, a, { w: 0.1, c: '#555555' }); h.circulo(de, 0.04, { fill: '#555555', stroke: '#555555', lw: 0.05 }); h.texto([a[0] + 0.12, a[1]], t, { h: 1.6, align: 'left', ...o }); };
  // 1. Esquina en planta
  const k = 6, X = 1, Y = 1.4;
  titulo(0, 0, '1. ESQUINA EN PLANTA', bloque ? 'Columna de concreto 15×15 cm amarrada al bloque' : 'Pared continua, con refuerzo en la esquina');
  h.rect(X, Y, 0.95 * k, g * k, { fill: bloque ? blo : conc, stroke: '#222222', lw: 0.15 }); h.rect(X, Y, g * k, 0.55 * k, { fill: bloque ? blo : conc, stroke: '#222222', lw: 0.15 });
  if (bloque) {
    h.rect(X, Y, g * k, g * k, { fill: conc, stroke: '#222222', lw: 0.2 });
    for (const a of [0.035, 0.115]) for (const b of [0.035, 0.115]) punto([X + a * k, Y + b * k]);
    h.linea([X + (g + 0.4) * k, Y], [X + (g + 0.4) * k, Y + g * k], { w: 0.15 });
    guia([X + 0.075 * k, Y + 0.1 * k], [X + 1.9, Y + g * k + 1.3], 'Columna: 4 Ø3/8", aros Ø1/4" @ 15 cm'); guia([X + 0.4 * k, Y + 0.1 * k], [X + 2.9, Y + g * k + 0.6], 'Bloque 15×20×40 cm, con mortero 1:4');
    h.rect(X + 0.02 * k, Y + 0.02 * k, (g - 0.04) * k, (g - 0.04) * k, { fill: 'none', stroke: '#b45309', lw: 0.25 });
  } else {
    h.linea([X + 0.05 * k, Y + 0.05 * k], [X + 0.95 * k, Y + 0.05 * k], { w: 0.25, c: '#b45309' }); h.linea([X + 0.05 * k, Y + 0.05 * k], [X + 0.05 * k, Y + 0.55 * k], { w: 0.25, c: '#b45309' });
    for (let a = 0.05; a < 0.95; a += 0.15) h.circulo([X + a * k, Y + 0.05 * k], 0.035, { fill: '#b45309', stroke: '#b45309' });
    punto([X + 0.03 * k, Y + 0.03 * k]); punto([X + 0.08 * k, Y + 0.08 * k]);
    guia([X + 0.35 * k, Y + 0.05 * k], [X + 2.6, Y + g * k + 0.6], 'Malla Ø4.6 mm @ 15 cm, al centro'); guia([X + 0.08 * k, Y + 0.08 * k], [X + 1.6, Y + g * k + 1.3], '2 Ø3/8" en esquinas y cruces');
  }
  // 2. Pared con puerta y ventana en elevación
  const ox = 11.5, base = 5.6, e = 1.3, D = (x, y) => [ox + x * e, base - y * e], P = Number(cfg.altoPuerta), v0 = Number(cfg.antepecho), v1 = Number(cfg.altoVentana), L = 5;
  titulo(ox, 0, '2. PARED CON PUERTA Y VENTANA', bloque ? 'Refuerzo alrededor de los huecos y viga intermedia' : 'Refuerzo de 3/8" alrededor de los huecos');
  h.rect(...D(0, H), L * e, H * e, { fill: bloque ? blo : '#cfcac1', stroke: '#222222', lw: 0.2 });
  if (bloque) {
    for (let y = 0.2; y < H; y += 0.2) h.linea(D(0, y), D(L, y), { w: 0.06, c: '#a39d92' });
    for (const x of [0, 2.4, L - 0.15]) h.rect(...D(x, H), 0.15 * e, H * e, { fill: conc, stroke: '#222222', lw: 0.12 });
    h.rect(...D(0, P + 0.15), L * e, 0.15 * e, { fill: conc, stroke: '#222222', lw: 0.12 });
  } else for (let x = 0.3; x < L; x += 0.3) h.linea(D(x, 0), D(x, H), { w: 0.05, c: '#b45309' });
  const vc = coronaDe(cfg);
  h.rect(...D(0, vc.arriba), L * e, vc.alto * e, { fill: '#99d5cd', stroke: VC_COLOR, lw: 0.2 });
  h.rect(...D(0.9, P), 0.9 * e, P * e, { fill: '#f6e7d4', stroke: '#8b5e3c', lw: 0.2 }); h.rect(...D(3.1, v1), 1.25 * e, (v1 - v0) * e, { fill: '#d6f0f6', stroke: '#0097b2', lw: 0.2 });
  for (const [a, b, c, d] of [[0.85, 0, 1.85, P + 0.05], [3.05, v0 - 0.05, 4.4, v1 + 0.05]]) h.poli([D(a, b), D(a, d), D(c, d), D(c, b), ...(b ? [D(a, b)] : [])], { w: 0.3, c: '#b45309' });
  guia(D(L - 0.3, vc.arriba - 0.1), D(L + 0.3, vc.arriba - 0.1), `Viga corona (+${vc.arriba.toFixed(2)})`, { c: VC_COLOR }); if (bloque) guia(D(L - 0.3, P + 0.075), D(L + 0.3, P + 0.075), 'Viga intermedia 15×15 cm');
  guia(D(4.4, 1.3), D(L + 0.3, 1.3), bloque ? 'Jambas de 10×15 cm, 2 Ø3/8"' : '2 Ø3/8" en cada borde'); if (bloque) guia(D(L - 0.075, 0.5), D(L + 0.3, 0.5), 'Columna 15×15 cm @ 3.00 m máx.');
  // 3. Orden de trabajo
  titulo(0, 7.4, '3. ORDEN DE TRABAJO', bloque ? 'Pared por pared' : 'Todo listo antes de que llegue el camión');
  const pasos = bloque ? ['1. Zanja, cimiento y varillas de las columnas.', '2. Hilada de arranque y viga asísmica al nivel del piso.', '3. Bloque hasta la altura de puertas; colar columnas y viga intermedia.', '4. Bloque hasta arriba; colar columnas y viga corona.', '5. Tuberías, repello, fino y techo.']
    : ['1. Zanja, cimiento y losa; dejar pines y tuberías.', '2. Amarrar la malla y el refuerzo de los huecos.', '3. Colocar cajas eléctricas, tubería de agua y drenajes; probar con presión.', '4. Armar, aplomar y apuntalar la formaleta con desmoldante.', `5. Colar las paredes con bomba (${mu.volMuro.toFixed(1)} m³) y vibrar sin parar.`, '6. Quitar formaleta, curar 7 días y resanar.'];
  pasos.forEach((t, i) => h.texto([0, 8.6 + i * 0.55], t, { h: 1.7, align: 'left' }));
  h.tabla = { titulo: 'Resumen', cab: ['Dato', 'Valor'], filas: bloque ? [['Pared de bloque', `${mu.m2Blo.toFixed(1)} m²`], ['Columnas 15×15', String(est.nCol)], ['Separación máxima', '3.00 m']] : [['Espesor de pared', '10 cm'], ['Formaleta', `${mu.contacto.toFixed(0)} m²`], ['Concreto en paredes', `${mu.volMuro.toFixed(1)} m³`]] };
  h.notas = ['Detalles usuales para vivienda de un piso; dimensiones y hierro finales según el ingeniero.', bloque ? 'Mojar el bloque antes de repellar.' : 'Con el molde alquilado el costo baja al construir varias casas seguidas.'];
  return h;
}

// ---------- E-3 Viga corona ----------
function hojaVigaCorona(proy, res, amb, cant) {
  const h = new Hoja('E-3', 'Planta de viga corona', 'CORONA');
  const cfg = proy.config, c = res.caja, est = cant.datos.estructura, s = seccionColumna(cfg), H = Number(cfg.altoMuro), vc = coronaDe(cfg), sis = sistemaDe(cfg), an = vc.ancho;
  for (const m of proy.muros) {
    const x0 = M(Math.min(m.a[0], m.b[0])), y0 = M(Math.min(m.a[1], m.b[1])), x1 = M(Math.max(m.a[0], m.b[0])), y1 = M(Math.max(m.a[1], m.b[1]));
    h.rect(x0 - an / 2, y0 - an / 2, x1 - x0 + an, y1 - y0 + an, { fill: '#99d5cd', stroke: VC_COLOR, lw: 0.2 });
  }
  for (const k of est.cols) h.rect(M(k.p[0]) - s / 2, M(k.p[1]) - s / 2, s, s, { fill: '#111111', stroke: '#111111', lw: 0.05 });
  nombresCuartos(h, amb, false, 1.8);
  const x0 = M(c.minX), x1 = M(c.maxX), y0 = M(c.minY), y1 = M(c.maxY);
  { const T = marcoCasa({ terrazas: [] }, res, 0.2); cotasGenerales(h, res, T, { mm: 6, cruzar: true }); pieDePlano(h, cfg, T, '1', 'PLANTA DE VIGA CORONA', 11); }
  // Detalle en corte, con sus alturas
  const k = 8, cx = x1 + 3.2, base = y0 + 7, D = (x, y) => [cx + x * k, base - y * k], g = sis === 'loseta' ? Math.max(0.04, Number(cfg.gruesoLoseta) || 0.05) : infoSistema(cfg).grueso;
  const b0 = 0.6 + vc.abajo - H, b1 = 0.6 + vc.arriba - H;
  detalle(h, [x1, y0], () => {
  h.texto([cx, y0 - 0.2], 'DETALLE VC-1', { h: 2.4, bold: true });
  if (sis === 'loseta') { h.rect(...D(-s / 2, 0.6), s * k, 0.6 * k, { fill: '#c4c9ce', stroke: '#222222', lw: 0.15 }); for (let i = 0; i < 2; i++) h.rect(...D(-g / 2, 0.1 + (i + 1) * 0.25), g * k, 0.25 * k, { fill: '#8d959d', stroke: '#222222', lw: 0.12 }); }
  else if (sis === 'bloque') for (let i = 0; i < 3; i++) h.rect(...D(-g / 2, (i + 1) * 0.2), g * k, 0.2 * k, { fill: '#d6d1c7', stroke: '#222222', lw: 0.12 });
  else h.rect(...D(-g / 2, 0.6), g * k, 0.6 * k, { fill: '#a7a29a', stroke: '#222222', lw: 0.2 });
  if (vc.metalica) h.poli([D(-0.025, b1), D(-0.05, b1), D(-0.05, b0), D(0.05, b0), D(0.05, b1), D(0.025, b1)], { w: 0.6, c: VC_COLOR });
  else { const a = an / 2 - 0.025; h.rect(...D(-an / 2, b1), an * k, vc.alto * k, { fill: sis === 'colado' ? '#99d5cd' : '#a7a29a', stroke: VC_COLOR, lw: 0.35 }); for (const x of [-a, a]) for (const y of [b0 + 0.035, b1 - 0.035]) h.circulo(D(x, y), 0.05, { fill: '#111111', stroke: '#111111' }); }
  h.cota(D(-0.2, b1), D(-0.2, b0), vc.alto.toFixed(2), 0, { h: 1.8 });
  const pared = { loseta: 'Loseta y columna 13×13 cm', bloque: 'Bloque de 6"', colado: 'Pared de concreto de 10 cm' }[sis];
  for (const [y, t, b] of [[b1, `+${vc.arriba.toFixed(2)} arriba de la viga corona`, 1], [b0, `+${vc.abajo.toFixed(2)} abajo de la viga corona`, 1], [0.2, pared, 0]]) { if (b) h.linea(D(0.09, y), D(0.2, y), { w: 0.12, c: VC_COLOR }); h.texto(D(b ? 0.22 : 0.12, y), t, { h: 1.7, align: 'left', bold: !!b, c: b ? VC_COLOR : '#111111' }); }
  });
  h.leyenda = [{ tipo: 'color', color: '#99d5cd', texto: 'Viga corona VC-1' }, ...(est.cols.length ? [{ tipo: 'col', texto: 'Columna (punto de anclaje)' }] : [])];
  h.tabla = { titulo: 'Viga corona VC-1', cab: ['Dato', 'Valor'], filas: [['Sección', vc.metalica ? 'Perfil C 6"×2" ch. 14' : `Concreto ${Math.round(an * 100)}×${Math.round(vc.alto * 100)} cm`], ['Alto', `${vc.alto.toFixed(2)} m`], ['Desde / hasta', `+${vc.abajo.toFixed(2)} / +${vc.arriba.toFixed(2)} m`], ['Largo total', `${est.metrosSolera.toFixed(1)} m`]] };
  h.notas = [`${vc.texto}.`, 'Corre continua sobre todas las paredes, también sobre puertas y ventanas; amarra la casa arriba.', 'Sección y anclajes los confirma el ingeniero.'];
  return h;
}

export function generarPlanos(proy, res, amb, inst, cant, crono) {
  if (!res.caja) return [];
  const techo = cant.datos.techo, { w, h } = medidasLamina(proy.config.papel), en = (hacer) => aEscala(w, h, hacer), loseta = sistemaDe(proy.config) === 'loseta';
  // si los detalles no dejan que la planta salga grande, van en su propia lámina
  const armado = (parte) => en(() => hojaArmadoTecho(proy, res, amb, techo, cant.datos.cubierta, parte));
  const hojasArmado = () => { const junta = armado('todo'), sola = techo ? armado('planta') : junta; return junta.esc <= sola.esc * 1.35 ? [junta] : [sola, armado('detalles')]; };
  return [
    ...(proy.lote || (proy.terrazas || []).length ? [en(() => hojaConjunto(proy, res, cant))] : []),
    en(() => hojaPlanta(proy, res, amb, techo)),
    en(() => hojaElevaciones(proy, res, amb, techo, cant.datos.cubierta, cant.datos.estructura)),
    en(() => hojaCorte(proy, res, amb, techo, cant)),
    en(() => hojaTecho(proy, res, amb, techo, cant.datos.cubierta, cant)),
    ...(loseta ? [en(() => hojaModulacion(proy, res, amb))] : []),
    en(() => hojaFundaciones(proy, res, amb, techo, cant)),
    en(() => (loseta ? hojaDetalles(proy, res, cant) : hojaDetallesMuro(proy, res, cant))),
    en(() => hojaVigaCorona(proy, res, amb, cant)),
    ...hojasArmado(),
    en(() => hojaIluminacion(proy, res, amb, inst)),
    en(() => hojaTomas(proy, res, amb, inst)),
    en(() => hojaUnifilar(proy, inst)),
    en(() => hojaHidro(proy, res, amb, inst)),
    ...(crono ? [en(() => hojaCronograma(proy, crono))] : []),
  ];
}
