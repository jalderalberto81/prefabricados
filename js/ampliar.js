// Ampliar un cuarto por secciones: se abre la casa por una línea y se corre todo lo que está de ese lado.
// Así ningún cuarto vecino se achica, y las puertas, ventanas y muebles se acomodan solos.
import { Q } from './catalogo.js';
import { normalizarMuro, esHorizontal, largoMuro } from './modelo.js';
import { alinear, contarFallas } from './alinear.js';
import { medirCuartos } from './minimos.js';
import { MUEBLES } from './muebles.js';
import { cajaMueble } from './puertas.js';

// Corre `d` q todo lo que está en la línea `corte` o más allá (eje 0 = x, 1 = y). Con d < 0 se angosta.
export function correrSeccion(proy, eje, corte, d) {
  const v = (c) => (c >= corte ? c + d : c);
  proy.muros = proy.muros.map((m0) => {
    const m = normalizarMuro(m0), i = esHorizontal(m) ? 0 : 1, a = [...m.a], b = [...m.b];
    a[eje] = v(a[eje]); b[eje] = v(b[eje]);
    const aberturas = (m.aberturas || []).map((ab) => (i === eje ? { ...ab, pos: v(m.a[i] + ab.pos) - a[i] } : ab));
    return { ...m, a, b, aberturas };
  });
  const k = eje ? 'y' : 'x';
  for (const a of proy.ambientes || []) a[k] = v(a[k]);
  // los muebles pegados a la pared que se corre se van con ella
  for (const m of proy.muebles || []) if (MUEBLES[m.tipo] && cajaMueble(m)[eje + 2] >= corte - 0.8) m[k] += d;
  for (const t of proy.terrazas || []) { t[k + '0'] = v(t[k + '0']); t[k + '1'] = v(t[k + '1']); }
  for (const an of proy.anotaciones || []) {
    if (an.tipo === 'texto') an[eje ? 'y' : 'x'] = v(an[eje ? 'y' : 'x']);
    else for (const k of ['a', 'b']) { an[k] = [...an[k]]; an[k][eje] = v(an[k][eje]); }
  }
  for (const e of proy.instal?.extras || []) if (e[k] >= corte * Q) e[k] += d * Q;
}

// Deja el cuarto `id` de `nuevo` q en ese eje (o lo más cercano que se arme). Devuelve la medida lograda.
export function ampliarCuarto(proy, id, eje, nuevo) {
  const m = medirCuartos(proy).get(id); if (!m?.caja) return null;
  const [c0, c1] = eje ? [m.caja.y0, m.caja.y1] : [m.caja.x0, m.caja.x1], L = c1 - c0, d = nuevo - L;
  if (!d || !Number.isFinite(d)) return L;
  const base = structuredClone(proy.muros); alinear(base);
  const antes = contarFallas(base), falta0 = medirCuartos(proy);
  const cands = d > 0 ? [d, d + 1, d + 2, d + 3, d - 1].filter((k) => k > 0) : Array.from({ length: -d }, (_, k) => d + k);
  for (const k of cands) {
    if (k < 0 && proy.muros.some((o) => [o.a, o.b].some((p) => p[eje] > c1 + k - 2 && p[eje] < c1 && p[eje] !== c1))) continue;
    const p = structuredClone(proy); correrSeccion(p, eje, c1, k); alinear(p.muros);
    if (p.muros.some((o) => largoMuro(o) < 2) || contarFallas(p.muros) > antes || [...medirCuartos(p)].some(([i, x]) => x.afuera !== falta0.get(i)?.afuera || x.falta > (falta0.get(i)?.falta || 0) + 1e-6)) continue;
    Object.assign(proy, p);
    return L + k;
  }
  return L;
}
// Amplía todos los cuartos (o solo `id`) que no llegan a su medida mínima. Devuelve cuántos arregló.
export function ampliarAlMinimo(proy, id = null) {
  let arreglados = 0;
  for (const a of proy.ambientes.map((x) => x.id)) {
    if (id && a !== id) continue;
    let m = medirCuartos(proy).get(a); if (!m?.falta || !m.primero) continue;
    for (let n = 0; m.falta > 1e-6 && n < 24; n++) {
      const W = m.caja.x1 - m.caja.x0, H = m.caja.y1 - m.caja.y0, eje = W <= H ? 0 : 1;
      if (ampliarCuarto(proy, a, eje, Math.min(W, H) + 1) === Math.min(W, H) && ampliarCuarto(proy, a, 1 - eje, Math.max(W, H) + 1) === Math.max(W, H)) break;
      m = medirCuartos(proy).get(a);
    }
    if (m.falta <= 1e-6) arreglados++;
  }
  return arreglados;
}
