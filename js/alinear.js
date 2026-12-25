// Alineación con las losetas del catálogo: acomoda puertas y ventanas, y busca la medida más cercana
// que se puede armar con losetas enteras (sin huecos de 0.25 m) al mover, estirar o dibujar muros.
import { normalizarMuro, largoMuro, esHorizontal, puntosForzados, tramosDeMuro } from './modelo.js';
import * as ed from './edicion.js';
import { espacios, medirCuartos, acompanarNombres } from './minimos.js';

const FALLA = 10000; // pesa más que cualquier corrimiento de una abertura
const clonar = (x) => JSON.parse(JSON.stringify(x));

// Mueve lo menos posible las aberturas de cada muro para que los paños entre columnas se armen con losetas.
// `fija` es el id de la abertura que el usuario acaba de tocar: se prefiere correr las demás.
// Devuelve los ids de las aberturas que cambiaron de lugar.
export function alinear(muros, fija = null) {
  for (let i = 0; i < muros.length; i++) muros[i] = normalizarMuro(muros[i]);
  const movidas = [];
  for (const m of muros) {
    const L = largoMuro(m), forz = puntosForzados(m, muros);
    const abs = [...(m.aberturas || [])].sort((a, b) => (a.pos + a.ancho / 2) - (b.pos + b.ancho / 2));
    if (!abs.length || abs.reduce((s, a) => s + a.ancho, 0) > L) continue;
    // fallas de un paño libre [d, h]: pedazos de 0.25 m entre columnas
    const pano = (d, h) => {
      let n = 0, c = d;
      for (const t of forz) if (t > d && t < h) { if (t - c === 1) n++; c = t; }
      return n + (h - c === 1 ? 1 : 0);
    };
    let mejor = new Map([[0, { costo: 0, pos: [] }]]); // fin de la última abertura -> mejor solución
    for (const ab of abs) {
      const sig = new Map();
      for (const [fin, s] of mejor) for (let p = fin; p + ab.ancho <= L; p++) {
        const choques = forz.filter((t) => t > p && t < p + ab.ancho).length;
        const costo = s.costo + FALLA * (pano(fin, p) + choques) + Math.abs(p - ab.pos) * (ab.id === fija ? 50 : 1);
        const k = p + ab.ancho;
        if (!sig.has(k) || costo < sig.get(k).costo) sig.set(k, { costo, pos: [...s.pos, p] });
      }
      mejor = sig;
    }
    let final = null;
    for (const [fin, s] of mejor) { const costo = s.costo + FALLA * pano(fin, L); if (!final || costo < final.costo) final = { costo, pos: s.pos }; }
    if (final) abs.forEach((ab, i) => { if (ab.pos !== final.pos[i]) { ab.pos = final.pos[i]; movidas.push(ab.id); } });
  }
  return movidas;
}

// Cuenta lo que no se puede construir: pedazos sin loseta, choques, muros encimados y puntas despegadas
export function contarFallas(murosOrig, { puntas = true } = {}) {
  const muros = murosOrig.map(normalizarMuro), avisos = [];
  let n = 0;
  for (const m of muros) {
    tramosDeMuro(m, muros, avisos);
    if (largoMuro(m) < 2) n++;
    for (const p of [m.a, m.b]) {
      const otros = muros.filter((o) => o !== m);
      if (otros.some((o) => ed.tocaMuro(o, p))) continue;
      if (puntas) n++;
      // a 0.25 m de otro muro: no cabe loseta en ese hueco
      if (otros.some((o) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some((d) => ed.tocaMuro(o, [p[0] + d[0], p[1] + d[1]])))) n++;
    }
  }
  for (let i = 0; i < muros.length; i++) for (let j = i + 1; j < muros.length; j++) {
    const a = muros[i], b = muros[j], h = esHorizontal(a) ? 0 : 1;
    if (esHorizontal(a) === esHorizontal(b) && a.a[1 - h] === b.a[1 - h] && Math.min(a.b[h], b.b[h]) > Math.max(a.a[h], b.a[h])) n++;
  }
  return n + avisos.length;
}

// Devuelve una función que dice qué cuartos quedarían más chicos que su mínimo (o más de lo que ya estaban)
export function vigilarMinimos(proy) {
  if (!proy.ambientes?.length) return () => [];
  const antes = { muros: proy.muros, ambientes: proy.ambientes }, e0 = espacios(antes.muros), base = medirCuartos(antes, e0);
  return (muros) => {
    const p = { muros, ambientes: clonar(proy.ambientes) }, e1 = espacios(muros);
    acompanarNombres(antes, p, e0, e1);
    return [...medirCuartos(p, e1)].filter(([id, m]) => m.primero && m.falta > (base.get(id)?.falta || 0) + 1e-6).map(([, m]) => m);
  };
}

// Prueba cada candidato (ordenados del más cercano al más lejano) y se queda con el primero que no agrega fallas.
// Si ninguno sirve devuelve el menos malo, o `siNo` cuando se indica.
function elegir(muros, candidatos, probar, opciones, siNo) {
  const base = clonar(muros); alinear(base);
  const antes = contarFallas(base, opciones);
  let mejor = null;
  for (const c of candidatos) {
    const p = clonar(muros);
    const extra = probar(p, c) || 0;
    alinear(p);
    const f = Math.max(0, contarFallas(p, opciones) - antes) + extra;
    if (!f) return c;
    if (!mejor || f < mejor.f) mejor = { f, c };
  }
  return siNo !== undefined ? siNo : mejor?.c;
}
// v, v±1, v±2… sin pasar por cero; con `adelante` solo hacia donde ya iba (para las flechas)
function cercanos(v, rango, adelante = false) {
  if (!v) return [0];
  const s = Math.sign(v), out = [v];
  for (let k = 1; k <= rango; k++) { out.push(v + s * k); if (!adelante && (v - s * k) * s > 0) out.push(v - s * k); }
  // si no cabe, se acerca hasta donde llegue el mínimo del cuarto
  if (!adelante) for (let k = Math.abs(v) - rango - 1; k > 0; k--) out.push(s * k);
  return out;
}

// Movimiento más cercano a dq que deja todo armado con losetas enteras ([0, 0] si el muro no cabe por ahí)
export function ajustarMovimiento(proy, sel, dq, multi, adelante = false) {
  if (sel.tipo === 'muro') {
    const m = proy.muros.find((x) => x.id === sel.muro);
    if (!m) return dq;
    const h = esHorizontal(m), d = h ? dq[1] : dq[0];
    if (!d) return [0, 0];
    const chicos = vigilarMinimos(proy);
    const r = elegir(proy.muros, cercanos(d, adelante ? 8 : 4, adelante), (p, c) => { ed.moverMuro(p, m.id, c); return chicos(p).length; }, {}, 0);
    return h ? [0, r] : [r, 0];
  }
  if (sel.tipo !== 'multi' || !multi?.muros.size || (!dq[0] && !dq[1])) return dq;
  let [dx, dy] = dq;
  // Un grupo pegado al resto de la casa se mueve en una sola dirección, estirando lo que lo une
  if (!multi.suelto && ed.unidosA(proy.muros, multi.muros).length) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
  const rango = dx && dy ? 2 : 3;
  const cands = cercanos(dx, rango, adelante).flatMap((x) => cercanos(dy, rango, adelante).map((y) => [x, y]))
    .sort((a, b) => (Math.abs(a[0] - dx) + Math.abs(a[1] - dy)) - (Math.abs(b[0] - dx) + Math.abs(b[1] - dy)));
  const chicos = multi.suelto ? () => [] : vigilarMinimos(proy);
  return elegir(proy.muros, cands, (p, c) => { ed.moverMuros(p, multi.muros, c, multi.suelto); return chicos(p).length; }, undefined, multi.suelto ? undefined : [0, 0]);
}

// Pedazos del trazo a-b que quedaron sin muro
function sinCubrir(muros, a, b) {
  const h = a[1] === b[1], i = h ? 0 : 1;
  let n = 0;
  for (let t = Math.min(a[i], b[i]); t < Math.max(a[i], b[i]); t++) {
    const p = h ? [t, a[1]] : [a[0], t], q = h ? [t + 1, a[1]] : [a[0], t + 1];
    if (!muros.some((m) => ed.tocaMuro(m, p) && ed.tocaMuro(m, q))) n++;
  }
  return n;
}
// Punto final más cercano para un muro dibujado desde a hasta b
export function ajustarTrazo(muros, a, b) {
  const h = a[1] === b[1], d = h ? b[0] - a[0] : b[1] - a[1];
  if (!d) return b;
  const fin = (c) => (h ? [a[0] + c, a[1]] : [a[0], a[1] + c]);
  const cands = cercanos(d, 3).filter((c) => Math.abs(c) >= 2);
  return fin(elegir(muros, cands, (p, c) => { ed.agregarMuro(p, a, fin(c)); return sinCubrir(p, a, fin(c)); }, { puntas: false }));
}
// Esquina opuesta más cercana para un cuarto dibujado desde a hasta b
export function ajustarRectangulo(muros, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (!dx || !dy) return b;
  const eje = (d) => cercanos(d, 2).filter((c) => Math.abs(c) >= 2);
  const cands = eje(dx).flatMap((x) => eje(dy).map((y) => [x, y]))
    .sort((p, q) => (Math.abs(p[0] - dx) + Math.abs(p[1] - dy)) - (Math.abs(q[0] - dx) + Math.abs(q[1] - dy)));
  const r = elegir(muros, cands, (p, [x, y]) => {
    const c = [a[0] + x, a[1] + y];
    ed.agregarRectangulo(p, a, c);
    return sinCubrir(p, a, [c[0], a[1]]) + sinCubrir(p, [c[0], a[1]], c) + sinCubrir(p, [a[0], c[1]], c) + sinCubrir(p, a, [a[0], c[1]]);
  }, { puntas: false });
  return [a[0] + r[0], a[1] + r[1]];
}
// Largo más cercano al pedido que se puede armar (nunca borra puertas ni ventanas)
export function ajustarLargo(muros, id, nuevo, proy = null) {
  const m = muros.find((x) => x.id === id), L = largoMuro(m);
  const minimo = Math.max(2, m.aberturas.reduce((s, a) => s + a.ancho, 0));
  const v = Math.max(minimo, nuevo);
  if (!Number.isFinite(v) || v === L) return L;
  const cands = [0, 1, -1, 2, -2, 3, -3, ...(v < L ? Array.from({ length: Math.max(0, L - v - 4) }, (_, k) => k + 4) : [])].map((k) => v + k).filter((c) => c >= minimo && c !== L);
  const chicos = proy ? vigilarMinimos(proy) : () => [];
  return elegir(muros, cands, (p, c) => { ed.cambiarLargo(p, id, c); return chicos(p).length; }, undefined, proy ? L : undefined);
}
