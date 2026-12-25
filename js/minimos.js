// Medidas mínimas por tipo de cuarto, y lo que acompaña a los muros cuando se mueven (nombres, muebles, terrazas).
import { Q } from './catalogo.js';
import { normalizarMuro, esHorizontal } from './modelo.js';
import { tipoAmbiente } from './ambientes.js';
import { MUEBLES } from './muebles.js';

// area en m², lado = lado más corto en m. Medidas estándar de vivienda: un dormitorio de 3.00 × 3.00 m (cama, ropero y paso),
// principal de 3.00 × 3.50 m (cama matrimonial con paso a los dos lados) y baño completo de 1.50 × 2.00 m. Se pueden hacer más grandes, nunca más chicos.
export const MINIMOS = {
  principal: { nombre: 'Habitación principal', area: 10.5, lado: 3 },
  habitacion: { nombre: 'Habitación', area: 9, lado: 2.75 },
  bano: { nombre: 'Baño completo', area: 3, lado: 1.5 },
  medioBano: { nombre: 'Medio baño', area: 1.5, lado: 1 },
  cocina: { nombre: 'Cocina', area: 4.5, lado: 1.5 },
  sala: { nombre: 'Sala', area: 9, lado: 2.5 },
  comedor: { nombre: 'Comedor', area: 6, lado: 2.25 },
  lavanderia: { nombre: 'Cuarto de lavado', area: 2.25, lado: 1.5 },
  pasillo: { nombre: 'Pasillo', area: 0, lado: 1 },
  estudio: { nombre: 'Estudio', area: 7.5, lado: 2.5 },
  bodega: { nombre: 'Bodega o vestidor', area: 1.5, lado: 1 },
  garaje: { nombre: 'Garaje', area: 12.5, lado: 2.5 },
};
export function minimoDe(nombre) {
  const t = tipoAmbiente(nombre), n = String(nombre).toLowerCase();
  if (t === 'habitacion' && /principal|master|matrimonial/.test(n)) return MINIMOS.principal;
  if (t === 'bano' && /medio|visita|½|1\/2/.test(n)) return MINIMOS.medioBano;
  return MINIMOS[t] || null;
}

// Espacios cerrados, en una cuadrícula de 0.25 m. id[] = -1 afuera, 0..n-1 cada espacio.
export function espacios(murosOrig) {
  const muros = murosOrig.map(normalizarMuro);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of muros) { x0 = Math.min(x0, m.a[0]); y0 = Math.min(y0, m.a[1]); x1 = Math.max(x1, m.b[0]); y1 = Math.max(y1, m.b[1]); }
  if (!muros.length) return { en: () => -1, lista: [] };
  x0--; y0--; const W = x1 - x0 + 1, H = y1 - y0 + 1;
  const v = new Uint8Array(W * H), h = new Uint8Array(W * H); // muro a la izquierda / arriba de la celda
  for (const m of muros) {
    const hz = esHorizontal(m), ini = hz ? m.a[0] : m.a[1], fin = hz ? m.b[0] : m.b[1];
    const vanos = (m.aberturas || []).filter((a) => a.tipo === 'vano');
    for (let t = ini; t < fin; t++) {
      if (vanos.some((a) => t - ini >= a.pos && t - ini < a.pos + a.ancho)) continue;
      if (hz) h[(m.a[1] - y0) * W + t - x0] = 1; else v[(t - y0) * W + m.a[0] - x0] = 1;
    }
  }
  const id = new Int32Array(W * H).fill(-2), lista = [];
  const llenar = (s, n) => {
    const pila = [s], celdas = []; id[s] = n;
    while (pila.length) {
      const c = pila.pop(), i = c % W, j = (c / W) | 0; celdas.push(c);
      if (i + 1 < W && !v[c + 1] && id[c + 1] === -2) { id[c + 1] = n; pila.push(c + 1); }
      if (i > 0 && !v[c] && id[c - 1] === -2) { id[c - 1] = n; pila.push(c - 1); }
      if (j + 1 < H && !h[c + W] && id[c + W] === -2) { id[c + W] = n; pila.push(c + W); }
      if (j > 0 && !h[c] && id[c - W] === -2) { id[c - W] = n; pila.push(c - W); }
    }
    return celdas;
  };
  llenar(0, -1);
  for (let c = 0; c < id.length; c++) if (id[c] === -2) {
    const n = lista.length, celdas = llenar(c, n);
    const r = { n, celdas, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const k of celdas) { const i = k % W + x0, j = ((k / W) | 0) + y0; r.x0 = Math.min(r.x0, i); r.y0 = Math.min(r.y0, j); r.x1 = Math.max(r.x1, i + 1); r.y1 = Math.max(r.y1, j + 1); }
    lista.push(r);
  }
  const en = (x, y) => { const i = Math.floor(x) - x0, j = Math.floor(y) - y0; return i < 0 || j < 0 || i >= W || j >= H ? -1 : id[j * W + i]; };
  const punto = (c) => [c % W + x0 + 0.5, ((c / W) | 0) + y0 + 0.5];
  // Lado del cuadrado más grande que cabe = ancho libre real, también en cuartos en L
  const cuadrados = (r) => {
    const s = new Map(); let mayor = 0;
    for (const c of [...r.celdas].sort((a, b) => a - b)) { const k = 1 + Math.min(s.get(c - 1) || 0, s.get(c - W) || 0, s.get(c - W - 1) || 0); s.set(c, k); if (k > mayor) mayor = k; }
    return { s, mayor };
  };
  const ladoLibre = (r) => cuadrados(r).mayor;
  // Celdas donde no cabe una persona con holgura (paso más angosto que `ancho`)
  const angostas = (r, ancho) => {
    const { s } = cuadrados(r), ok = new Set();
    for (const [c, k] of s) if (k >= ancho) for (let a = 0; a < ancho; a++) for (let b = 0; b < ancho; b++) ok.add(c - a - b * W);
    return r.celdas.length - ok.size;
  };
  return { en, lista, punto, ladoLibre, angostas };
}

// Lo que le falta a cada cuarto con nombre para llegar al mínimo.
// En espacios abiertos (sala-comedor-cocina) se exige la suma de los mínimos de todos.
export function medirCuartos(proy, esp = espacios(proy.muros)) {
  const out = new Map(), grupos = new Map();
  for (const a of proy.ambientes || []) { const n = esp.en(a.x, a.y); if (n < 0) out.set(a.id, { afuera: true, falta: 0, partes: [] }); else (grupos.get(n) || grupos.set(n, []).get(n)).push(a); }
  for (const [n, ets] of grupos) {
    const r = esp.lista[n], mins = ets.map((e) => minimoDe(e.nombre)).filter(Boolean);
    const area = r.celdas.length * Q * Q, lado = esp.ladoLibre(r) * Q;
    const minArea = mins.reduce((s, m) => s + m.area, 0), minLado = Math.max(0, ...mins.map((m) => m.lado));
    const angosto = ets.some((e) => tipoAmbiente(e.nombre) === 'pasillo') ? esp.angostas(r, MINIMOS.pasillo.lado / Q) * Q * Q : 0;
    const partes = [];
    if (area < minArea - 1e-9) partes.push(`mide ${area.toFixed(2)} m² y el mínimo es ${minArea.toFixed(2)} m²`);
    if (lado < minLado - 1e-9) partes.push(`tiene ${lado.toFixed(2)} m de ancho libre y el mínimo es ${minLado.toFixed(2)} m`);
    if (angosto > 0 && lado >= minLado) partes.push(`tiene un paso de menos de ${MINIMOS.pasillo.lado.toFixed(2)} m`);
    const falta = Math.max(0, minArea - area) + Math.max(0, minLado - lado) * 4 + angosto;
    const nombre = ets.map((e) => e.nombre).join(' + ');
    for (const e of ets) out.set(e.id, { n, nombre, area, lado, minArea, minLado, falta, partes, abierto: ets.length > 1, primero: e === ets[0], caja: r });
  }
  return out;
}
// Avisos para mostrar, uno por espacio
export const cuartosChicos = (proy) => [...medirCuartos(proy)].filter(([, m]) => m.partes.length && m.primero).map(([id, m]) => ({ id, nombre: m.nombre, detalle: m.partes.join(' y ') }));

// Qué espacio nuevo corresponde a cada espacio viejo
function emparejar(e0, e1) {
  return e0.lista.map((r) => {
    const cuenta = new Map();
    for (const c of r.celdas) { const n = e1.en(...e0.punto(c)); if (n >= 0) cuenta.set(n, (cuenta.get(n) || 0) + 1); }
    let mejor = -1, val = 0;
    for (const [n, k] of cuenta) { const f = k / e1.lista[n].celdas.length; if (f > val) { val = f; mejor = n; } }
    return mejor;
  });
}
const mismos = (a, b, ks) => a && b && ks.every((k) => a[k] === b[k]);

// Los nombres se quedan en su cuarto aunque el muro les pase por encima
export function acompanarNombres(antes, proy, e0 = espacios(antes.muros), e1 = espacios(proy.muros)) {
  const par = emparejar(e0, e1);
  for (const a of proy.ambientes) {
    const v = antes.ambientes.find((x) => x.id === a.id);
    if (!mismos(v, a, ['x', 'y'])) continue;
    const n0 = e0.en(v.x, v.y), n1 = n0 < 0 ? -1 : par[n0];
    if (n1 < 0 || e1.en(a.x, a.y) === n1) continue;
    const r = e1.lista[n1]; let x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2;
    if (e1.en(x, y) !== n1) [x, y] = r.celdas.map(e1.punto).reduce((m, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? p : m));
    a.x = x; a.y = y;
  }
  return { e0, e1, par };
}
// Nombres, muebles y terrazas siguen a los muros que se movieron
export function acompanar(antes, proy) {
  const { e0, e1, par } = acompanarNombres(antes, proy);
  for (const m of proy.muebles || []) {
    const v = antes.muebles.find((x) => x.id === m.id), d = MUEBLES[m.tipo];
    if (!d || !mismos(v, m, ['x', 'y', 'rot'])) continue;
    const n0 = e0.en(v.x, v.y), n1 = n0 < 0 ? -1 : par[n0];
    if (n1 < 0) continue;
    const a = e0.lista[n0], b = e1.lista[n1], g = (m.rot || 0) % 180 !== 0;
    const eje = (p, a0, a1, b0, b1, medio) => {
      const q = a1 - p < p - a0 ? b1 - (a1 - p) : b0 + (p - a0); // conserva la distancia a la pared más cercana
      return b1 - b0 < 2 * medio ? (b0 + b1) / 2 : Math.min(Math.max(q, b0 + medio), b1 - medio);
    };
    const x = eje(m.x, a.x0, a.x1, b.x0, b.x1, (g ? d.d : d.w) / 2 / Q), y = eje(m.y, a.y0, a.y1, b.y0, b.y1, (g ? d.w : d.d) / 2 / Q);
    if (e1.en(x, y) === n1) { m.x = x; m.y = y; }
  }
  const m0 = antes.muros.map(normalizarMuro), m1 = new Map(proy.muros.map((m) => [m.id, normalizarMuro(m)]));
  // cuánto se movió el muro que coincide con un borde de la terraza (i: 0 = borde vertical, 1 = horizontal)
  const corrio = (i, c, lo, hi) => {
    for (const m of m0) {
      if (esHorizontal(m) !== (i === 1) || m.a[i] !== c || m.b[1 - i] < lo || m.a[1 - i] > hi) continue;
      const n = m1.get(m.id); if (n && n.a[i] !== c) return n.a[i] - c;
    }
    return 0;
  };
  for (const t of proy.terrazas || []) {
    if (!mismos(antes.terrazas.find((x) => x.id === t.id), t, ['x0', 'y0', 'x1', 'y1'])) continue;
    const o = { ...t }, c = { x: [corrio(0, o.x0, o.y0, o.y1), corrio(0, o.x1, o.y0, o.y1)], y: [corrio(1, o.y0, o.x0, o.x1), corrio(1, o.y1, o.x0, o.x1)] };
    // el borde pegado a la casa arrastra toda la terraza; los otros solo la estiran
    const pega = (i, v, lo, hi) => m0.some((m) => esHorizontal(m) === (i === 1) && m.a[i] === v && m.b[1 - i] > lo && m.a[1 - i] < hi);
    const vert = pega(1, o.y0, o.x0, o.x1) || pega(1, o.y1, o.x0, o.x1), hor = pega(0, o.x0, o.y0, o.y1) || pega(0, o.x1, o.y0, o.y1);
    const dy = c.y[0] || c.y[1], dx = c.x[0] || c.x[1];
    if (vert) { t.y0 += dy; t.y1 += dy; } else { t.y0 += c.y[0]; t.y1 += c.y[1]; }
    if (hor) { t.x0 += dx; t.x1 += dx; } else { t.x0 += c.x[0]; t.x1 += c.x[1]; }
    if (t.x1 - t.x0 < 4) t.x1 = t.x0 + 4;
    if (t.y1 - t.y0 < 4) t.y1 = t.y0 + 4;
  }
}
