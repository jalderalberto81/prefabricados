// Cubierta (techo) para casas de cualquier forma con muros a 90°: rectangulares, en L, en U o en T.
// La planta se divide en rectángulos; cada uno lleva su propio techo a dos aguas (o una agua)
// y donde se unen se forman limahoyas (canales de unión).
import { Q } from './catalogo.js';
import { armarTecho, piezasTecho } from './armadotecho.js';

// Divide un conjunto de celdas (q) en rectángulos grandes (el más grande primero)
export function rectangulos(celdas) {
  const set = new Set(celdas.map(([i, j]) => i + ',' + j));
  if (!set.size) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [i, j] of celdas) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  const res = [];
  while (set.size) {
    // rectángulo de área máxima con el método del histograma
    const alt = new Array(W).fill(0);
    let mejor = null;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) alt[i] = set.has((x0 + i) + ',' + (y0 + j)) ? alt[i] + 1 : 0;
      const pila = [];
      for (let i = 0; i <= W; i++) {
        const h = i < W ? alt[i] : 0;
        let ini = i;
        while (pila.length && pila[pila.length - 1][1] >= h) {
          const [pi, ph] = pila.pop();
          const area = ph * (i - pi);
          if (ph && (!mejor || area > mejor.area)) mejor = { area, x0: x0 + pi, x1: x0 + i, y0: y0 + j - ph + 1, y1: y0 + j + 1 };
          ini = pi;
        }
        pila.push([ini, h]);
      }
    }
    if (!mejor) break;
    for (let i = mejor.x0; i < mejor.x1; i++) for (let j = mejor.y0; j < mejor.y1; j++) set.delete(i + ',' + j);
    res.push({ minX: mejor.x0, maxX: mejor.x1, minY: mejor.y0, maxY: mejor.y1 });
  }
  return res;
}

// Techo de un rectángulo (en metros). Mismos datos que usan los planos, el 3D y el IFC.
export function geometriaTecho(caja, cfg, ejeForzado) {
  if (!caja) return null;
  const x0 = caja.minX * Q, x1 = caja.maxX * Q, y0 = caja.minY * Q, y1 = caja.maxY * Q;
  const al = cfg.alero, p = cfg.pendiente / 100;
  const ejeX = typeof ejeForzado === 'boolean' ? ejeForzado : (x1 - x0) >= (y1 - y0); // la cumbrera va a lo largo del lado más largo
  const largoMuros = ejeX ? x1 - x0 : y1 - y0;
  const luzMuros = ejeX ? y1 - y0 : x1 - x0;
  const largo = largoMuros + 2 * al;
  const dos = cfg.techoTipo !== 'una agua';
  const cuatro = cfg.techoTipo === 'cuatro aguas'; // a cuatro aguas no hay culatas: mejor contra viento y sismo
  const run = dos ? luzMuros / 2 + al : luzMuros + 2 * al;
  const faldon = run * Math.sqrt(1 + p * p);
  const faldones = dos ? 2 : 1;
  const base = Number(cfg.altoMuro) + (Number(cfg.realce) || 0); // con recuadro, el techo arranca más arriba
  const hAlero = base - al * p;
  const hCumbrera = base + (dos ? luzMuros / 2 : luzMuros) * p;
  return {
    dos, cuatro, ejeX, x0, x1, y0, y1,
    // cuatro aguas: la cumbrera es más corta y salen 4 limatesas desde las esquinas
    largoCumbrera: cuatro ? Math.max(0, largoMuros - luzMuros) : largoMuros + 2 * al,
    limatesa: cuatro ? 4 * Math.sqrt(2 * (luzMuros / 2 + al) ** 2 + ((luzMuros / 2 + al) * p) ** 2) : 0, alero: al, p, largo, largoMuros, luzMuros, run, faldon, faldones, hAlero, hCumbrera,
    filasPerlin: Math.ceil(faldon / cfg.sepPerlin) + 1,
    nVigas: Math.ceil(largoMuros / cfg.sepVigas) + 1, sepVigas: Number(cfg.sepVigas),
    laminasPorFaldon: Math.ceil(largo / cfg.anchoLamina),
    area: faldon * largo * faldones,
    hastial: cuatro ? 0 : dos ? luzMuros * (luzMuros / 2 * p) : luzMuros * (luzMuros * p),
    subida: (dos ? luzMuros / 2 : luzMuros) * p, // cuánto sube el techo sobre la pared
    // La luz grande no se puede cubrir con vigas sueltas: se usan cerchas (armaduras) de perlín
    cerchas: luzMuros > 6,
  };
}

// Cada viga descansa en las paredes que cruza (exteriores e interiores, con su solera). El claro libre más grande
// decide la pieza: hasta 4.5 m viga doble 2"×4", hasta 6 m viga doble 2"×6", y más de 6 m cercha.
function apoyarVigas(t, tramos) {
  const i = t.ejeX ? 0 : 1, a0 = (i ? t.y0 : t.x0) / Q, a1 = (i ? t.y1 : t.x1) / Q, b0 = (i ? t.x0 : t.y0) / Q, b1 = (i ? t.x1 : t.y1) / Q;
  // a cuatro aguas las vigas completas van solo de punta a punta de la cumbrera; el resto son medias vigas (armadotecho.js)
  const s0 = t.cuatro ? t.luzMuros / 2 : 0, tramo = Math.max(0, t.largoMuros - 2 * s0);
  t.nVigas = tramo > 0.3 ? Math.ceil(tramo / t.sepVigas - 1e-9) + 1 : 1;
  t.vigas = Array.from({ length: t.nVigas }, (_, k) => {
    const s = t.nVigas > 1 ? s0 + tramo * k / (t.nVigas - 1) : t.largoMuros / 2;
    const c = Math.min(a1 - 0.01, Math.max(a0 + 0.01, a0 + s / Q)), ap = new Set([b0, b1]);
    for (const s of tramos) {
      if (s.tipo === 'vano') continue;
      if (s.horizontal === t.ejeX) { if (s.p1[i] <= c && s.p2[i] >= c) ap.add(s.p1[1 - i]); }
      else if (Math.abs(s.p1[i] - c) <= 2) for (let q = s.p1[1 - i]; q <= s.p2[1 - i]; q++) ap.add(q); // corre sobre una pared
    }
    const v = [...ap].filter((q) => q >= b0 && q <= b1).sort((x, y) => x - y);
    const claro = Math.max(...v.slice(1).map((q, n) => q - v[n])) * Q;
    return { s, claro, tipo: claro > 6 ? 'cercha' : claro > 4.5 ? 'viga6' : 'viga4' };
  });
  t.cerchas = t.vigas.some((v) => v.tipo === 'cercha');
  return t;
}

// Cubierta completa de la casa
export function calcularCubierta(res, amb, cfg) {
  const c = res.caja;
  if (!c) return null;
  // celdas techadas = todo lo que no es exterior dentro de la casa
  const celdas = [];
  for (let i = c.minX; i < c.maxX; i++) for (let j = c.minY; j < c.maxY; j++) if (!amb.exterior.has(i + ',' + j)) celdas.push([i, j]);
  let rects = rectangulos(celdas);
  // los pedacitos muy angostos (menos de 1 m) se unen al vecino: no vale la pena un techo aparte
  rects = rects.filter((r, k) => k === 0 || Math.min(r.maxX - r.minX, r.maxY - r.minY) >= 4);
  // Las alas (casa en L, T o U) llevan la cumbrera perpendicular al cuerpo principal, como se construye en obra:
  // así el ala "entra" en el techo principal con dos limahoyas en vez de formar una canal plana.
  if (!rects.length) return null; // muros que todavía no cierran ningún cuarto: no hay nada que techar
  const P = rects[0];
  const partes = rects.map((r, k) => {
    let eje;
    if (k > 0) {
      const bordeH = (r.minY === P.maxY || r.maxY === P.minY) && r.minX < P.maxX && P.minX < r.maxX;
      const bordeV = (r.minX === P.maxX || r.maxX === P.minX) && r.minY < P.maxY && P.minY < r.maxY;
      const fondo = bordeH ? r.maxY - r.minY : r.maxX - r.minX, ancho = bordeH ? r.maxX - r.minX : r.maxY - r.minY;
      if ((bordeH || bordeV) && fondo >= 0.6 * ancho) eje = bordeV; // borde horizontal → cumbrera en Y
    }
    return apoyarVigas({ ...geometriaTecho(r, cfg, eje), caja: r }, res.tramos);
  });
  const areaPlanta = celdas.length * Q * Q;
  // perímetro exterior (para aleros): bordes de celdas techadas que dan al exterior
  const techada = new Set(celdas.map(([i, j]) => i + ',' + j));
  let bordes = 0;
  for (const [i, j] of celdas) for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (!techada.has(a + ',' + b)) bordes++;
  const perimetro = bordes * Q;
  const p = cfg.pendiente / 100, k = Math.sqrt(1 + p * p);
  const areaHoriz = areaPlanta + perimetro * cfg.alero + 4 * cfg.alero * cfg.alero;
  const area = areaHoriz * k;
  // cumbrera, limatesas, limahoyas, perlines y vigas salen de los faldones reales
  const armado = armarTecho(partes, cfg), { mLimahoya: limahoya, mCumbrera: cumbrera, mLimatesa: limatesa } = armado;
  const hastial = partes.reduce((s, t) => s + t.hastial, 0);
  return {
    partes, principal: partes[0], areaPlanta, perimetro, areaHoriz, area, limahoya, cumbrera, hastial, limatesa,
    armado, piezas: piezasTecho(armado, partes), perlinM: armado.mPerlin,
    forma: partes.length === 1 ? 'rectangular' : partes.length === 2 ? 'en L' : partes.length === 3 ? 'en U o T' : 'compuesta',
  };
}
