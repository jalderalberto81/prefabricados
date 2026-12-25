// Sentido de apertura de las puertas: hacia qué lado abre y dónde va la bisagra, para que la hoja
// no golpee paredes, muebles, aparatos ni otras puertas, y no estorbe en los pasillos.
import { Q, COLUMNA } from './catalogo.js';
import { espacios } from './minimos.js';
import { tipoAmbiente } from './ambientes.js';
import { MUEBLES } from './muebles.js';

const E = COLUMNA.seccion / 2 / Q; // media columna, en q
const COMUN = ['sala', 'comedor', 'cocina', 'pasillo', 'terraza', 'garaje', 'otro'];
export const anchoLibre = (t) => t.largo * Q - COLUMNA.seccion;

// Las puertas NO se hacen a cualquier medida: se usan las hojas que se venden (0.70, 0.80, 0.90 y 1.00 m de ancho por 2.10 m)
// y cada una necesita su marco. En losetas el vano va en módulos de 0.25 m a ejes y la columna de 13 cm le quita paso, así que
// solo dos calzan justas, sin rellenos:  vano 1.00 → paso 0.87 = hoja 0.80 + marco de madera;  vano 1.25 → paso 1.12 = hoja 1.00 + marco metálico.
// En bloque y concreto colado el boquete se deja en obra a la medida de la puerta (hoja + marco).
export const HOJAS = [0.7, 0.8, 0.9, 1.0];
export const ALTO_HOJA = 2.1;
export const marcoDe = (hoja) => (hoja >= 1 ? 0.12 : 0.07); // los dos lados: metálico de 6 cm o de madera de 3.5 cm
export const USOS_PUERTA = {
  principal: { nombre: 'Principal', material: 'metálica' },
  servicio: { nombre: 'Patio o servicio', material: 'metálica' },
  interior: { nombre: 'Dormitorio', material: 'madera' },
  bano: { nombre: 'Baño o vestidor', material: 'madera' },
};
const esLoseta = (cfg) => (cfg.sistema || 'loseta') === 'loseta';
// Paso que queda en el vano: entre columnas (losetas) o el vano completo (bloque y concreto)
export const pasoDeVano = (t, cfg = {}) => t.largo * Q - (esLoseta(cfg) ? COLUMNA.seccion : 0);
// La hoja comercial más ancha que cabe con su marco; 0 si no cabe ninguna
export function hojaDePuerta(t, cfg = {}) {
  const paso = pasoDeVano(t, cfg);
  return HOJAS.filter((h) => h + marcoDe(h) <= paso + 0.005).pop() || 0;
}
// Boquete que se deja en obra: en losetas es el paso entre columnas; en bloque y concreto, hoja + marco
export function boqueteDe(t, cfg = {}) { const h = hojaDePuerta(t, cfg); return esLoseta(cfg) || !h ? pasoDeVano(t, cfg) : h + marcoDe(h); }
function clasificarPuertas(puertas) {
  const peso = { sala: 3, pasillo: 2, comedor: 1 }, adentro = (t) => tipoAmbiente(t.entre.find((n) => n !== 'afuera') || '');
  const ext = puertas.filter((t) => t.exterior);
  const principal = ext.slice().sort((a, b) => (peso[adentro(b)] || 0) - (peso[adentro(a)] || 0) || b.largo - a.largo)[0];
  for (const t of puertas) {
    t.uso = t === principal ? 'principal' : t.exterior ? 'servicio' : t.entre.some((n) => ['bano', 'bodega'].includes(tipoAmbiente(n))) ? 'bano' : 'interior';
  }
}

// Punto de la bisagra, dirección a lo largo del muro (u) y hacia donde abre (v)
export function hojaPuerta(t, abre = t.abre ?? 1, bisagra = t.bisagra ?? 0) {
  const p = bisagra ? t.p2 : t.p1, s = bisagra ? -1 : 1, n = abre ? 1 : -1;
  return { p, u: t.horizontal ? [s, 0] : [0, s], v: t.horizontal ? [0, n] : [n, 0], r: t.largo };
}
// Trazo SVG de la hoja abierta y su arco, en metros
export function trazoPuerta(t) {
  const h = hojaPuerta(t), P = (d) => `${(h.p[0] + d[0] * h.r) * Q} ${(h.p[1] + d[1] * h.r) * Q}`, r = h.r * Q;
  const hoja = `M ${h.p[0] * Q} ${h.p[1] * Q} L ${P(h.v)}`;
  return { hoja, arco: `${hoja} A ${r} ${r} 0 0 ${h.v[0] * h.u[1] - h.v[1] * h.u[0] > 0 ? 1 : 0} ${P(h.u)}` };
}
// ¿El barrido de la hoja (un cuarto de círculo) toca la caja [x0, y0, x1, y1]?
function barre(h, c) {
  const eje = (d) => { const a = (c[0] - h.p[0]) * d[0] + (c[1] - h.p[1]) * d[1], b = (c[2] - h.p[0]) * d[0] + (c[3] - h.p[1]) * d[1]; return [Math.min(a, b) - E, Math.max(a, b) - E]; };
  const [u0, u1] = eje(h.u), [v0, v1] = eje(h.v);
  return u1 > 0.02 && v1 > 0.02 && Math.hypot(Math.max(u0, 0), Math.max(v0, 0)) < h.r - 2 * E - 0.02;
}
function puntosHoja(h) {
  const out = [], r = h.r - 2 * E;
  for (const k of [0.35, 0.7, 1]) for (let a = 0; a <= 6; a++) { const g = (a / 6) * Math.PI / 2, x = E + Math.cos(g) * r * k, y = Math.sin(g) * r * k; out.push([h.p[0] + h.u[0] * x + h.v[0] * y, h.p[1] + h.u[1] * x + h.v[1] * y]); }
  return out;
}
const seCruzan = (a, b) => [[a, b], [b, a]].some(([m, n]) => puntosHoja(m).some((q) => barre(n, [q[0] - 0.05, q[1] - 0.05, q[0] + 0.05, q[1] + 0.05])));

export function cajaMueble(m) {
  const d = MUEBLES[m.tipo], g = (m.rot || 0) % 180 !== 0, silla = d.sillas ? 0.42 : 0;
  const w = (g ? d.d + 2 * silla : d.w) / Q / 2, h = (g ? d.w : d.d + 2 * silla) / Q / 2;
  return [m.x - w, m.y - h, m.x + w, m.y + h];
}

// Escribe en cada tramo de puerta: abre (0 = arriba/izquierda, 1 = abajo/derecha), bisagra (0 = inicio, 1 = final),
// entre (nombres de los dos lados), exterior y choca (lo que estorba, vacío si está bien).
export function orientarPuertas(proy, res, esp = espacios(res.muros)) {
  const puertas = res.tramos.filter((t) => t.tipo === 'puerta');
  if (!puertas.length) return;
  const nombres = new Map();
  for (const a of proy.ambientes || []) { const n = esp.en(a.x, a.y); if (n >= 0) (nombres.get(n) || nombres.set(n, []).get(n)).push(a.nombre); }
  const comun = (n) => (nombres.get(n) || ['otro']).some((x) => COMUN.includes(tipoAmbiente(x)));
  const ab = new Map(res.muros.flatMap((m) => (m.aberturas || []).map((a) => [a.id, a])));
  const paredes = res.tramos.filter((t) => !['puerta', 'vano'].includes(t.tipo)).map((t) => [t.p1[0] - E, t.p1[1] - E, t.p2[0] + E, t.p2[1] + E]);
  const muebles = (proy.muebles || []).filter((m) => MUEBLES[m.tipo]).map((m) => ({ c: cajaMueble(m), nombre: MUEBLES[m.tipo].nombre.toLowerCase() }));
  const datos = puertas.map((t) => {
    const lados = t.horizontal ? [esp.en(t.p1[0], t.p1[1] - 1), esp.en(t.p1[0], t.p1[1])] : [esp.en(t.p1[0] - 1, t.p1[1]), esp.en(t.p1[0], t.p1[1])];
    t.exterior = lados.includes(-1);
    t.entre = lados.map((n) => (n < 0 ? 'afuera' : (nombres.get(n) || ['cuarto sin nombre']).slice().sort((a, b) => Math.sign(distNombre(proy, a, t) - distNombre(proy, b, t)))[0]));
    const propia = ab.get(t.abertura) || {}, ops = [];
    for (const abre of [0, 1]) for (const bisagra of [0, 1]) {
      if (typeof propia.abre === 'number' && propia.abre !== abre) continue;
      if (typeof propia.bisagra === 'number' && propia.bisagra !== bisagra) continue;
      const h = hojaPuerta(t, abre, bisagra), este = lados[abre], otro = lados[1 - abre];
      let costo = este < 0 ? 60 : otro < 0 ? 0 : comun(este) && !comun(otro) ? 40 : !comun(este) && !comun(otro) && tipoAmbiente(t.entre[abre]) === 'habitacion' ? 8 : 0;
      if (paredes.some((c) => barre(h, c))) costo += 500;
      costo += 100 * muebles.filter((m) => barre(h, m.c)).length;
      // la hoja abierta queda contra la pared más cercana
      let d = 0; while (d < 4 && esp.en(h.p[0] - h.u[0] * (d + 0.5) + h.v[0] * 0.5, h.p[1] - h.u[1] * (d + 0.5) + h.v[1] * 0.5) === este) d++;
      ops.push({ abre, bisagra, h, costo: costo + d * 2 + bisagra * 0.1 });
    }
    ops.sort((a, b) => a.costo - b.costo);
    return { t, ops, op: ops[0] };
  });
  clasificarPuertas(puertas);
  const roces = (d, op) => datos.filter((o) => o !== d && seCruzan(op.h, o.op.h));
  for (let k = 0; k < 3; k++) for (const d of datos) d.op = d.ops.map((o) => ({ o, c: o.costo + 80 * roces(d, o).length })).sort((a, b) => a.c - b.c)[0].o;
  for (const d of datos) {
    const { t, op } = d; t.abre = op.abre; t.bisagra = op.bisagra; t.choca = [];
    if (paredes.some((c) => barre(op.h, c))) t.choca.push('una pared');
    for (const m of muebles) {
      // también debe quedar libre el paso de 0.60 m a cada lado de la puerta
      const [x0, y0, x1, y1] = t.horizontal ? [t.p1[0] + E, t.p1[1] - 2.4, t.p2[0] - E, t.p1[1] + 2.4] : [t.p1[0] - 2.4, t.p1[1] + E, t.p1[0] + 2.4, t.p2[1] - E];
      const paso = m.c[0] < x1 - 0.1 && m.c[2] > x0 + 0.1 && m.c[1] < y1 - 0.1 && m.c[3] > y0 + 0.1;
      if (paso || barre(op.h, m.c)) t.choca.push(m.nombre);
    }
    for (const o of roces(d, op)) t.choca.push(`la puerta entre ${o.t.entre.join(' y ')}`);
  }
}
const distNombre = (proy, nombre, t) => { const a = proy.ambientes.find((x) => x.nombre === nombre); return Math.hypot(a.x - t.p1[0], a.y - t.p1[1]); };
