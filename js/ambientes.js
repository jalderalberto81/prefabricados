// Detecta los cuartos (espacios cerrados por muros) y calcula su área.
// Trabaja sobre una cuadrícula de celdas de 0.25 × 0.25 m.
import { Q } from './catalogo.js';

export function tipoAmbiente(nombre) {
  const n = String(nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/bano|sanitario|servicio sanitario|toilet/.test(n)) return 'bano';
  if (/cocina/.test(n)) return 'cocina';
  if (/sala|estar/.test(n)) return 'sala';
  if (/comedor/.test(n)) return 'comedor';
  if (/lavand|lavado/.test(n)) return 'lavanderia';
  if (/pasillo|paso|hall|vestibulo|recibidor/.test(n)) return 'pasillo';
  if (/terraza|corredor|porche|balcon/.test(n)) return 'terraza';
  if (/hab|dormitorio|cuarto|recamara|alcoba/.test(n)) return 'habitacion';
  if (/bodega|deposito|closet|vestidor/.test(n)) return 'bodega';
  if (/garaje|cochera|parqueo/.test(n)) return 'garaje';
  if (/estudio|oficina/.test(n)) return 'estudio';
  return 'otro';
}

// "3 dormitorios · 2 baños": los demás espacios (sala, cocina, pasillo…) no cuentan como cuartos
export function resumenCuartos(ambientes) {
  const t = (ambientes || []).map((a) => tipoAmbiente(a.nombre)), n = (x) => t.filter((y) => y === x).length, d = n('habitacion'), b = n('bano');
  return [d && `${d} ${d === 1 ? 'dormitorio' : 'dormitorios'}`, b && `${b} ${b === 1 ? 'baño' : 'baños'}`].filter(Boolean).join(' · ') || 'Sin dormitorios todavía';
}

const k = (i, j) => i + ',' + j;

export function detectarAmbientes(proy, res) {
  const c = res.caja;
  if (!c) return { ambientes: [], exterior: new Set(), regiones: [], celdaRegion: new Map() };
  const bloq = new Set();
  for (const t of res.tramos) {
    if (t.tipo === 'vano') continue;
    if (t.horizontal) { const y = t.p1[1]; for (let x = t.p1[0]; x < t.p2[0]; x++) bloq.add('h' + k(x, y)); }
    else { const x = t.p1[0]; for (let y = t.p1[1]; y < t.p2[1]; y++) bloq.add('v' + k(x, y)); }
  }
  const x0 = c.minX - 1, x1 = c.maxX, y0 = c.minY - 1, y1 = c.maxY;
  const dentro = (i, j) => i >= x0 && i <= x1 && j >= y0 && j <= y1;
  const vecinos = (i, j) => {
    const out = [];
    if (!bloq.has('v' + k(i + 1, j))) out.push([i + 1, j]);
    if (!bloq.has('v' + k(i, j))) out.push([i - 1, j]);
    if (!bloq.has('h' + k(i, j + 1))) out.push([i, j + 1]);
    if (!bloq.has('h' + k(i, j))) out.push([i, j - 1]);
    return out.filter(([a, b]) => dentro(a, b));
  };
  const llenar = (si, sj, marca) => {
    const pila = [[si, sj]], celdas = [];
    marca.add(k(si, sj));
    while (pila.length) {
      const [i, j] = pila.pop(); celdas.push([i, j]);
      for (const [a, b] of vecinos(i, j)) { const kk = k(a, b); if (!marca.has(kk)) { marca.add(kk); pila.push([a, b]); } }
    }
    return celdas;
  };
  const exterior = new Set();
  llenar(x0, y0, exterior);
  const visto = new Set(exterior);
  const regiones = [];
  const celdaRegion = new Map();
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    if (visto.has(k(i, j))) continue;
    const celdas = llenar(i, j, visto);
    const r = { id: regiones.length, celdas, etiquetas: [] };
    let a = Infinity, b = Infinity, cc = -Infinity, d = -Infinity;
    for (const [p, q] of celdas) { celdaRegion.set(k(p, q), r.id); a = Math.min(a, p); b = Math.min(b, q); cc = Math.max(cc, p + 1); d = Math.max(d, q + 1); }
    r.caja = { x0: a, y0: b, x1: cc, y1: d };
    regiones.push(r);
  }
  for (const et of proy.ambientes) {
    const id = celdaRegion.get(k(Math.floor(et.x), Math.floor(et.y)));
    if (id !== undefined) regiones[id].etiquetas.push(et);
  }
  // Un rectángulo por etiqueta (en espacios abiertos como sala-comedor-cocina se reparte)
  const ambientes = [];
  for (const r of regiones) {
    const ets = r.etiquetas.length ? r.etiquetas : [{ id: 'r' + r.id, nombre: 'Espacio', x: (r.caja.x0 + r.caja.x1) / 2, y: (r.caja.y0 + r.caja.y1) / 2, auto: true }];
    // Cada celda del espacio se asigna a la etiqueta más cercana (sirve para sala-comedor-cocina abiertas)
    const porEt = ets.map(() => ({ n: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }));
    for (const [p, q] of r.celdas) {
      let mejor = 0, dm = Infinity;
      ets.forEach((e, k) => { const d = (p + 0.5 - e.x) ** 2 + (q + 0.5 - e.y) ** 2; if (d < dm) { dm = d; mejor = k; } });
      const z = porEt[mejor]; z.n++; z.x0 = Math.min(z.x0, p); z.y0 = Math.min(z.y0, q); z.x1 = Math.max(z.x1, p + 1); z.y1 = Math.max(z.y1, q + 1);
    }
    ets.forEach((e, k) => {
      const z = porEt[k];
      const rect = z.n ? { x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1 } : { ...r.caja };
      ambientes.push({ id: e.id, nombre: e.nombre, tipo: tipoAmbiente(e.nombre), etiqueta: e, region: r.id, rect, area: z.n * Q * Q, auto: !!e.auto });
    });
  }
  // Puertas de cada ambiente
  for (const a of ambientes) {
    a.puertas = res.tramos.filter((t) => t.tipo === 'puerta' && tocaRect(t, a.rect) && tocaRegion(t, regiones[a.region], celdaRegion));
  }
  return { ambientes, exterior, regiones, celdaRegion };
}

function tocaRect(t, r) {
  const mx = (t.p1[0] + t.p2[0]) / 2, my = (t.p1[1] + t.p2[1]) / 2;
  return mx >= r.x0 - 0.01 && mx <= r.x1 + 0.01 && my >= r.y0 - 0.01 && my <= r.y1 + 0.01;
}
function tocaRegion(t, reg, celdaRegion) {
  const lados = t.horizontal
    ? [[t.p1[0], t.p1[1]], [t.p1[0], t.p1[1] - 1]]
    : [[t.p1[0], t.p1[1]], [t.p1[0] - 1, t.p1[1]]];
  return lados.some(([i, j]) => celdaRegion.get(k(i, j)) === reg.id);
}

// ¿El tramo da hacia afuera? Devuelve 'N','S','E','O' (lado exterior) o null
// ¿la pared se ve en la fachada de ese lado, o la tapa otra parte de la casa? (casas en L y en U)
export function seVe(t, lado, tramos, exterior) {
  const f = t.horizontal ? 1 : 0, e = 1 - f, s = lado === 'S' || lado === 'E' ? 1 : -1;
  return !tramos.some((o) => o !== t && o.horizontal === t.horizontal && (o.p1[f] - t.p1[f]) * s > 0 && o.p1[e] < t.p2[e] && o.p2[e] > t.p1[e] && ladoExterior(o, exterior) === lado);
}
export function ladoExterior(t, exterior) {
  const ext = (i, j) => exterior.has(k(i, j));
  const L = t.largo, mid = Math.floor(L / 2);
  if (t.horizontal) {
    const x = t.p1[0] + mid, y = t.p1[1];
    if (ext(x, y)) return 'S'; if (ext(x, y - 1)) return 'N';
  } else {
    const x = t.p1[0], y = t.p1[1] + mid;
    if (ext(x, y)) return 'E'; if (ext(x - 1, y)) return 'O';
  }
  return null;
}
