// Lógica del proyecto: muros, aberturas, tramos, columnas y desglose de piezas.
// Coordenadas en "q" (1 q = 0.25 m). y crece hacia el frente de la casa.
import { espacios } from './minimos.js';
import { orientarPuertas } from './puertas.js';
import { tipoAmbiente } from './ambientes.js';
import { Q, LOSETA_POR_Q, LOSETAS, Q_MIN, Q_MAX, CONFIG_INICIAL, TIPOS_COLUMNA } from './catalogo.js';

let contador = 1;
export const nuevoId = (p) => `${p}${Date.now().toString(36)}${(contador++).toString(36)}`;

// Versión del formato de los archivos de proyecto. Cada cambio de formato agrega un paso en migrar().
export const ESQUEMA = 5;
export function proyectoVacio(nombre = 'Mi casa') {
  return { version: 1, esquema: ESQUEMA, nombre, config: { ...CONFIG_INICIAL }, muros: [], ambientes: [] };
}
// Pone al día proyectos guardados con versiones anteriores del programa
export function migrar(p) {
  let v = Number(p.esquema) || 1;
  if (v < 2) { // v2: terrazas, muebles, lote y anotaciones
    for (const k of ['muebles', 'terrazas', 'anotaciones']) p[k] ||= [];
    v = 2;
  }
  if (v < 3) { // v3: estructura del sistema de mercado (cimiento corrido, solera, columna automática)
    p.config ||= {};
    if (p.config.largoColumna && p.config.columnaAuto === undefined) p.config.columnaAuto = 1;
    if (p.instal && !Array.isArray(p.instal.extras)) p.instal.extras = [];
    v = 3;
  }
  if (v < 4) { // v4: casa llave en mano, con repello y cielo raso, y mano de obra por rubro en vez de un porcentaje
    p.config ||= {};
    p.config.repello = 1;
    if (!p.config.cielo || p.config.cielo === 'no') p.config.cielo = 'pvc';
    delete p.config.manoObra;
    // pared de 6 losetas (3.00 m) y trámites fuera del costo de la casa; todo se puede cambiar en Presupuesto
    if (Number(p.config.altoMuro) === 2.5) p.config.altoMuro = 3;
    if (Number(p.config.imprevistos) === 10) p.config.imprevistos = 5;
    p.config.permisos = 0; p.config.estudioSuelo = 0;
    v = 4;
  }
  if (v < 5) { // v5: láminas con cajetín, pensadas para tabloide (carta sigue disponible en Ajustes)
    p.config ||= {};
    if (p.config.papel === 'carta') p.config.papel = 'tabloide';
    v = 5;
  }
  p.esquema = v;
  delete p._rev;
  return p;
}

// Muro normalizado: horizontal (a.y == b.y, a.x < b.x) o vertical (a.x == b.x, a.y < b.y)
export function normalizarMuro(m) {
  const [ax, ay] = m.a, [bx, by] = m.b;
  if (ay === by && ax > bx) return { ...m, a: [bx, by], b: [ax, ay], aberturas: invertir(m, ax - bx) };
  if (ax === bx && ay > by) return { ...m, a: [bx, by], b: [ax, ay], aberturas: invertir(m, ay - by) };
  return m;
}
function invertir(m, largo) {
  return (m.aberturas || []).map((ab) => ({ ...ab, pos: largo - ab.pos - ab.ancho, ...(typeof ab.bisagra === 'number' ? { bisagra: 1 - ab.bisagra } : {}) }));
}

export const largoMuro = (m) => Math.abs(m.b[0] - m.a[0]) + Math.abs(m.b[1] - m.a[1]);
export const esHorizontal = (m) => m.a[1] === m.b[1];
export function puntoEn(m, t) {
  return esHorizontal(m) ? [m.a[0] + t, m.a[1]] : [m.a[0], m.a[1] + t];
}

// Divide un largo libre en losetas del catálogo, lo más parejas posible
export function dividir(f) {
  if (f <= 0) return [];
  if (f < Q_MIN) return null; // sobra un pedazo que no existe en el catálogo
  const n = Math.ceil(f / Q_MAX);
  const base = Math.floor(f / n), resto = f % n;
  const piezas = [];
  for (let i = 0; i < n; i++) piezas.push(base + (i < resto ? 1 : 0));
  return piezas.sort((a, b) => b - a);
}

// Puntos donde otros muros tocan el interior de este muro (ahí va una columna sí o sí)
export function puntosForzados(m, muros) {
  const L = largoMuro(m), pts = new Set();
  const h = esHorizontal(m);
  for (const o of muros) {
    if (o === m) continue;
    for (const p of [o.a, o.b]) {
      const t = h ? (p[1] === m.a[1] ? p[0] - m.a[0] : -1) : (p[0] === m.a[0] ? p[1] - m.a[1] : -1);
      if (t > 0 && t < L) pts.add(t);
    }
    // cruces: el otro muro atraviesa este (perpendicular)
    if (esHorizontal(o) !== h) {
      const c = h ? [o.a[0], m.a[1]] : [m.a[0], o.a[1]];
      const dentroO = h ? (c[1] > o.a[1] && c[1] < o.b[1]) : (c[0] > o.a[0] && c[0] < o.b[0]);
      const t = h ? c[0] - m.a[0] : c[1] - m.a[1];
      if (dentroO && t > 0 && t < L) pts.add(t);
    }
  }
  return [...pts].sort((a, b) => a - b);
}

// Tramos de un muro: cada tramo va entre dos columnas
// tipo: 'muro' | 'puerta' | 'ventana' | 'vano'
export function tramosDeMuro(m, muros, avisos = []) {
  const L = largoMuro(m);
  const forz = puntosForzados(m, muros);
  const abs = [...(m.aberturas || [])].sort((a, b) => a.pos - b.pos);
  const tramos = [];
  let cursor = 0;
  const libre = (desde, hasta) => {
    const cortes = [desde, ...forz.filter((t) => t > desde && t < hasta), hasta];
    for (let i = 0; i < cortes.length - 1; i++) {
      const f = cortes[i + 1] - cortes[i];
      const piezas = dividir(f);
      if (piezas === null) {
        avisos.push({ muro: m.id, msg: `Sobra un pedazo de ${(f * Q).toFixed(2)} m en un muro. No hay loseta de esa medida: mueve una puerta/ventana o cambia el largo del muro.`, t: cortes[i] });
        tramos.push({ desde: cortes[i], largo: f, tipo: 'error' });
        continue;
      }
      let p = cortes[i];
      for (const q of piezas) { tramos.push({ desde: p, largo: q, tipo: 'muro' }); p += q; }
    }
  };
  for (const ab of abs) {
    if (ab.pos < cursor) { avisos.push({ muro: m.id, msg: 'Hay dos aberturas encimadas en un muro.', t: ab.pos }); continue; }
    if (ab.pos + ab.ancho > L) { avisos.push({ muro: m.id, msg: 'Una abertura se sale del muro.', t: ab.pos }); continue; }
    for (const t of forz) if (t > ab.pos && t < ab.pos + ab.ancho) avisos.push({ muro: m.id, msg: `La ${ab.tipo} choca con una columna donde llega otro muro.`, t: ab.pos });
    if (ab.tipo !== 'vano' && !LOSETA_POR_Q[ab.ancho]) avisos.push({ muro: m.id, msg: `El ancho de ${ab.tipo} ${(ab.ancho * Q).toFixed(2)} m no coincide con ninguna loseta (va una loseta encima).`, t: ab.pos });
    libre(cursor, ab.pos);
    tramos.push({ desde: ab.pos, largo: ab.ancho, tipo: ab.tipo, abertura: ab.id });
    cursor = ab.pos + ab.ancho;
  }
  libre(cursor, L);
  return tramos.map((t) => ({ ...t, muro: m.id, p1: puntoEn(m, t.desde), p2: puntoEn(m, t.desde + t.largo), horizontal: esHorizontal(m) }));
}

// Desde y hasta qué altura va una ventana. Las de baño van arriba de la vista (privacidad).
export function alturasVentana(t, cfg) {
  if (!t?.alta) return [Number(cfg.antepecho), Number(cfg.altoVentana)];
  const paso = cfg.altoLoseta, h = Math.min(cfg.altoVentanaBano ?? 2.5, cfg.altoMuro);
  return [Math.min(cfg.antepechoBano ?? 2, h - paso), h];
}
// Filas de losetas abajo y arriba de cada tramo (acepta el tramo o solo su tipo)
export function filasDeTramo(tramo, cfg) {
  const tipo = typeof tramo === 'string' ? tramo : tramo.tipo;
  const total = Math.round(cfg.altoMuro / cfg.altoLoseta);
  if (tipo === 'muro') return { abajo: total, arriba: 0, total };
  if (tipo === 'puerta') { const a = Math.max(0, total - Math.round(cfg.altoPuerta / cfg.altoLoseta)); return { abajo: 0, arriba: a, total: a }; }
  if (tipo === 'ventana') {
    const [desde, hasta] = alturasVentana(tramo, cfg);
    const ab = Math.round(desde / cfg.altoLoseta);
    const ar = Math.max(0, total - Math.round(hasta / cfg.altoLoseta));
    return { abajo: ab, arriba: ar, total: ab + ar };
  }
  return { abajo: 0, arriba: 0, total: 0 };
}

const clave = (p) => `${p[0]},${p[1]}`;

// Ventanas que dan a un baño: van altas, salvo que el usuario diga otra cosa (abertura.alta)
function marcarVentanasAltas(proy, muros, tramos, esp) {
  const ven = tramos.filter((t) => t.tipo === 'ventana');
  if (!ven.length) return;
  const banos = new Set();
  for (const a of proy.ambientes || []) if (tipoAmbiente(a.nombre) === 'bano') banos.add(esp.en(a.x, a.y));
  banos.delete(-1);
  const ab = new Map(muros.flatMap((m) => (m.aberturas || []).map((a) => [a.id, a])));
  for (const t of ven) {
    const [x, y] = t.p1, propia = ab.get(t.abertura)?.alta;
    t.alta = typeof propia === 'boolean' ? propia : banos.has(esp.en(x, y)) || banos.has(t.horizontal ? esp.en(x, y - 1) : esp.en(x - 1, y));
  }
}

// Calcula todo: tramos, columnas, desglose y avisos
export function calcular(proy) {
  const cfg = proy.config;
  const avisos = [];
  const muros = proy.muros.map(normalizarMuro);
  const tramos = muros.flatMap((m) => tramosDeMuro(m, muros, avisos));
  const esp = proy.ambientes ? espacios(muros) : null; // las vistas previas solo necesitan las losetas
  if (esp) { marcarVentanasAltas(proy, muros, tramos, esp); orientarPuertas(proy, { muros, tramos }, esp); }
  const nodos = new Map();
  const nodo = (p) => { const k = clave(p); if (!nodos.has(k)) nodos.set(k, { p, dirs: new Set() }); return nodos.get(k); };
  for (const t of tramos) {
    const n1 = nodo(t.p1), n2 = nodo(t.p2);
    if (t.tipo !== 'vano') { n1.dirs.add(t.horizontal ? 'E' : 'S'); n2.dirs.add(t.horizontal ? 'O' : 'N'); }
  }
  const columnas = [...nodos.values()].map((n) => ({ p: n.p, dirs: [...n.dirs], tipo: tipoColumna(n.dirs) }));

  const losetas = {}; // q -> cantidad
  for (const l of LOSETAS) losetas[l.q] = 0;
  let pesoLosetas = 0;
  for (const t of tramos) {
    if (!LOSETA_POR_Q[t.largo] || t.tipo === 'vano' || t.tipo === 'error') continue;
    const n = filasDeTramo(t, cfg).total;
    losetas[t.largo] += n;
    pesoLosetas += n * LOSETA_POR_Q[t.largo].peso;
  }
  const colTipos = {};
  for (const c of columnas) colTipos[c.tipo] = (colTipos[c.tipo] || 0) + 1;

  // Medidas generales
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const m of muros) for (const p of [m.a, m.b]) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); }
  const caja = muros.length ? { minX, minY, maxX, maxY, ancho: (maxX - minX) * Q, fondo: (maxY - minY) * Q } : null;
  const metrosMuro = muros.reduce((s, m) => s + largoMuro(m) * Q, 0);
  const totalLosetas = Object.values(losetas).reduce((a, b) => a + b, 0);
  return { muros, tramos, columnas, losetas, totalLosetas, pesoLosetas, colTipos, avisos, caja, metrosMuro };
}

export function tipoColumna(dirs) {
  const n = dirs.size;
  if (n === 4) return 'cruz';
  if (n === 3) return 't';
  if (n === 2) return (dirs.has('E') && dirs.has('O')) || (dirs.has('N') && dirs.has('S')) ? 'paso' : 'esquina';
  if (n === 1) return 'final';
  return 'libre';
}
export { TIPOS_COLUMNA };

// Muro más cercano a un punto (en q). Devuelve { muro, t, dist }
export function muroCercano(muros, x, y, maxDist = 1.5) {
  let mejor = null;
  for (const m0 of muros) {
    const m = normalizarMuro(m0);
    let t, d;
    if (esHorizontal(m)) { t = Math.min(Math.max(x - m.a[0], 0), largoMuro(m)); d = Math.hypot(x - (m.a[0] + t), y - m.a[1]); }
    else { t = Math.min(Math.max(y - m.a[1], 0), largoMuro(m)); d = Math.hypot(x - m.a[0], y - (m.a[1] + t)); }
    if (d <= maxDist && (!mejor || d < mejor.dist)) mejor = { muro: m0, t, dist: d };
  }
  return mejor;
}
