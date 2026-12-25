// Operaciones de edición del plano: muros sin duplicar, mover, girar, reflejar, copiar y seleccionar.
import { normalizarMuro, largoMuro, esHorizontal, nuevoId, muroCercano } from './modelo.js';
import { MUEBLES } from './muebles.js';
import { normRect } from './exterior.js';

// Agrega un muro de a a b, solo en las partes que no estén ya cubiertas por otro muro en la misma línea
export function agregarMuro(muros, a, b) {
  const m = normalizarMuro({ id: nuevoId('m'), a, b, aberturas: [] });
  const h = esHorizontal(m);
  const fijo = h ? m.a[1] : m.a[0];
  const ini = h ? m.a[0] : m.a[1], fin = h ? m.b[0] : m.b[1];
  const cubiertos = muros.map(normalizarMuro)
    .filter((o) => esHorizontal(o) === h && (h ? o.a[1] : o.a[0]) === fijo)
    .map((o) => (h ? [o.a[0], o.b[0]] : [o.a[1], o.b[1]]))
    .sort((x, y) => x[0] - y[0]);
  const libres = [];
  let cur = ini;
  for (const [c0, c1] of cubiertos) {
    if (c1 <= cur) continue;
    if (c0 >= fin) break;
    if (c0 > cur) libres.push([cur, Math.min(c0, fin)]);
    cur = Math.max(cur, c1);
  }
  if (cur < fin) libres.push([cur, fin]);
  const nuevos = libres.filter(([x, y]) => y - x >= 2).map(([x, y]) => ({ id: nuevoId('m'), a: h ? [x, fijo] : [fijo, x], b: h ? [y, fijo] : [fijo, y], aberturas: [] }));
  muros.push(...nuevos);
  return nuevos;
}

export function agregarRectangulo(muros, p, q) {
  const [x0, x1] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])], [y0, y1] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  return [
    ...agregarMuro(muros, [x0, y0], [x1, y0]), ...agregarMuro(muros, [x1, y0], [x1, y1]),
    ...agregarMuro(muros, [x0, y1], [x1, y1]), ...agregarMuro(muros, [x0, y0], [x0, y1]),
  ];
}

// ¿El punto p cae sobre el muro m (incluidas sus puntas)?
export function tocaMuro(m, p) {
  return p[0] >= Math.min(m.a[0], m.b[0]) && p[0] <= Math.max(m.a[0], m.b[0]) && p[1] >= Math.min(m.a[1], m.b[1]) && p[1] <= Math.max(m.a[1], m.b[1]);
}
const seTocan = (m, o) => tocaMuro(m, o.a) || tocaMuro(m, o.b) || tocaMuro(o, m.a) || tocaMuro(o, m.b);
// Muros que no están en `ids` pero tocan a alguno de ellos
export function unidosA(muros, ids) {
  const grupo = muros.filter((m) => ids.has(m.id));
  return muros.filter((o) => !ids.has(o.id) && grupo.some((m) => seTocan(m, o)));
}

// Mueve una punta del muro a lo largo de su eje; las aberturas se quedan en su lugar real
function correrPunta(m, k, d) {
  const i = esHorizontal(m) ? 0 : 1;
  m[k] = [...m[k]]; m[k][i] += d;
  if (k === 'a') m.aberturas = (m.aberturas || []).map((ab) => ({ ...ab, pos: ab.pos - d }));
}

// Mueve los muros `ids`; los que llegan a ellos se estiran y, si algo se despega, se cierra con un muro.
// Con `suelto` no toca a los demás (por ejemplo, un grupo recién pegado).
export function moverMuros(muros, ids, [dx, dy], suelto = false) {
  if (!dx && !dy) return;
  for (let i = 0; i < muros.length; i++) muros[i] = normalizarMuro(muros[i]);
  const grupo = muros.filter((m) => ids.has(m.id)), otros = muros.filter((m) => !ids.has(m.id));
  const puntas = [];
  if (!suelto) {
    const cambios = [];
    for (const o of otros) for (const k of ['a', 'b']) {
      const d = esHorizontal(o) ? dx : dy;
      if (d && grupo.some((m) => tocaMuro(m, o[k]))) cambios.push([o, k, d]);
    }
    for (const m of grupo) for (const p of [m.a, m.b]) if (otros.some((o) => tocaMuro(o, p))) puntas.push(p);
    for (const [o, k, d] of cambios) correrPunta(o, k, d);
  }
  for (const m of grupo) { m.a = [m.a[0] + dx, m.a[1] + dy]; m.b = [m.b[0] + dx, m.b[1] + dy]; }
  limpiar(muros);
  // Cierra el escalón que queda cuando el muro se separa de otro que seguía en la misma línea
  if (!dx || !dy) for (const p of puntas) if (muros.some((o) => !ids.has(o.id) && tocaMuro(o, p))) agregarMuro(muros, p, [p[0] + dx, p[1] + dy]);
}
// Mueve un muro de forma perpendicular; los muros que llegan a él se estiran para seguir conectados
export function moverMuro(muros, id, d) {
  const m = muros.find((x) => x.id === id);
  if (m && d) moverMuros(muros, new Set([id]), esHorizontal(m) ? [0, d] : [d, 0]);
}
function limpiar(muros) {
  for (let k = muros.length - 1; k >= 0; k--) {
    muros[k] = normalizarMuro(muros[k]);
    if (largoMuro(muros[k]) < 2) muros.splice(k, 1);
  }
}

// Cambia el largo de un muro. Lo que está unido a su punta final se mueve con ella.
export function cambiarLargo(muros, id, nuevo) {
  for (let i = 0; i < muros.length; i++) muros[i] = normalizarMuro(muros[i]);
  const m = muros.find((x) => x.id === id);
  if (!m || !(nuevo >= 2)) return;
  const h = esHorizontal(m), d = nuevo - largoMuro(m), fin = m.b;
  if (!d) return;
  const cruzados = muros.filter((o) => o !== m && esHorizontal(o) !== h && tocaMuro(o, fin));
  if (cruzados.length) return moverMuros(muros, new Set(cruzados.map((o) => o.id)), h ? [d, 0] : [0, d]);
  for (const o of muros) if (o !== m && esHorizontal(o) === h && o.a[0] === fin[0] && o.a[1] === fin[1]) correrPunta(o, 'a', d);
  correrPunta(m, 'b', d);
  limpiar(muros);
}

// ¿Qué hay debajo del puntero? (en q)
export function tocar(proy, x, y) {
  const amb = proy.ambientes.find((a) => Math.hypot(a.x - x, a.y - y) < 2);
  if (amb) return { tipo: 'ambiente', id: amb.id };
  const c = muroCercano(proy.muros, x, y, 1.2);
  if (c) {
    const ab = c.muro.aberturas.find((a) => c.t >= a.pos && c.t <= a.pos + a.ancho);
    return ab ? { tipo: 'abertura', muro: c.muro.id, id: ab.id } : { tipo: 'muro', muro: c.muro.id };
  }
  for (const m of [...(proy.muebles || [])].reverse()) {
    const d = MUEBLES[m.tipo]; if (!d) continue;
    const giro = (m.rot || 0) % 180 !== 0;
    const hw = (giro ? d.d : d.w) / 2 / 0.25, hd = (giro ? d.w : d.d) / 2 / 0.25;
    if (Math.abs(x - m.x) <= hw && Math.abs(y - m.y) <= hd) return { tipo: 'mueble', id: m.id };
  }
  for (const t of proy.terrazas || []) { const r = normRect(t); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return { tipo: 'terraza', id: t.id }; }
  if (proy.lote) { const r = normRect(proy.lote); const borde = Math.min(Math.abs(x - r.x0), Math.abs(x - r.x1), Math.abs(y - r.y0), Math.abs(y - r.y1)); if (x >= r.x0 - 1 && x <= r.x1 + 1 && y >= r.y0 - 1 && y <= r.y1 + 1 && borde < 1.2) return { tipo: 'lote' }; }
  return null;
}

// ---------- Selección múltiple ----------
export const multiVacio = () => ({ muros: new Set(), ambientes: new Set(), muebles: new Set(), terrazas: new Set() });
export const tamMulti = (m) => (m ? m.muros.size + m.ambientes.size + m.muebles.size + m.terrazas.size : 0);
export function enMulti(multi, s) {
  if (!multi || !s) return false;
  if (s.tipo === 'muro' || s.tipo === 'abertura') return multi.muros.has(s.muro);
  if (s.tipo === 'ambiente') return multi.ambientes.has(s.id);
  if (s.tipo === 'mueble') return multi.muebles.has(s.id);
  if (s.tipo === 'terraza') return multi.terrazas.has(s.id);
  return false;
}
export function alternarEnMulti(multi, s) {
  const conj = s.tipo === 'muro' || s.tipo === 'abertura' ? multi.muros : s.tipo === 'ambiente' ? multi.ambientes : s.tipo === 'mueble' ? multi.muebles : s.tipo === 'terraza' ? multi.terrazas : null;
  if (!conj) return;
  const id = s.tipo === 'muro' || s.tipo === 'abertura' ? s.muro : s.id;
  if (conj.has(id)) conj.delete(id); else conj.add(id);
}
export function seleccionarArea(proy, r, multi = multiVacio()) {
  const dentro = (x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  for (const m of proy.muros) if (dentro(...m.a) && dentro(...m.b)) multi.muros.add(m.id);
  for (const a of proy.ambientes) if (dentro(a.x, a.y)) multi.ambientes.add(a.id);
  for (const m of proy.muebles || []) if (dentro(m.x, m.y)) multi.muebles.add(m.id);
  for (const t of proy.terrazas || []) if (dentro(t.x0, t.y0) && dentro(t.x1, t.y1)) multi.terrazas.add(t.id);
  return multi;
}
export function todo(proy) {
  const m = multiVacio();
  proy.muros.forEach((x) => m.muros.add(x.id)); proy.ambientes.forEach((x) => m.ambientes.add(x.id));
  (proy.muebles || []).forEach((x) => m.muebles.add(x.id)); (proy.terrazas || []).forEach((x) => m.terrazas.add(x.id));
  return m;
}
function elementos(proy, multi) {
  return {
    muros: proy.muros.filter((x) => multi.muros.has(x.id)),
    ambientes: proy.ambientes.filter((x) => multi.ambientes.has(x.id)),
    muebles: (proy.muebles || []).filter((x) => multi.muebles.has(x.id)),
    terrazas: (proy.terrazas || []).filter((x) => multi.terrazas.has(x.id)),
  };
}
function cajaMulti(el) {
  const xs = [], ys = [];
  el.muros.forEach((m) => { xs.push(m.a[0], m.b[0]); ys.push(m.a[1], m.b[1]); });
  el.ambientes.forEach((a) => { xs.push(a.x); ys.push(a.y); });
  el.muebles.forEach((a) => { xs.push(a.x); ys.push(a.y); });
  el.terrazas.forEach((t) => { xs.push(t.x0, t.x1); ys.push(t.y0, t.y1); });
  if (!xs.length) return null;
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
// Aplica una transformación de puntos a todo lo seleccionado
function transformar(proy, multi, f, rotMueble = 0, espejo = null) {
  const el = elementos(proy, multi);
  for (const m of el.muros) {
    // el lado hacia donde abre una puerta fijada a mano también se voltea (la bisagra la corrige normalizarMuro)
    const h = m.a[1] === m.b[1];
    if (espejo ? (espejo === 'h') !== h : rotMueble && h) for (const a of m.aberturas || []) if (typeof a.abre === 'number') a.abre = 1 - a.abre;
    m.a = f(m.a); m.b = f(m.b);
  }
  for (const a of el.ambientes) [a.x, a.y] = f([a.x, a.y]);
  for (const a of el.muebles) {
    [a.x, a.y] = f([a.x, a.y]);
    let r = a.rot || 0;
    if (espejo === 'h') r = (360 - r) % 360; else if (espejo === 'v') r = (540 - r) % 360;
    a.rot = (r + rotMueble) % 360;
  }
  for (const t of el.terrazas) { [t.x0, t.y0] = f([t.x0, t.y0]); [t.x1, t.y1] = f([t.x1, t.y1]); Object.assign(t, normRect(t)); }
  limpiar(proy.muros);
}
export function moverMulti(proy, multi, d) {
  moverMuros(proy.muros, multi.muros, d, multi.suelto);
  transformar(proy, { ...multi, muros: new Set() }, ([x, y]) => [x + d[0], y + d[1]]);
}
export function espejo(proy, multi, eje) {
  const c = cajaMulti(elementos(proy, multi)); if (!c) return;
  if (eje === 'h') transformar(proy, multi, ([x, y]) => [c.x0 + c.x1 - x, y], 0, 'h');
  else transformar(proy, multi, ([x, y]) => [x, c.y0 + c.y1 - y], 0, 'v');
}
export function rotar90(proy, multi) {
  const c = cajaMulti(elementos(proy, multi)); if (!c) return;
  const cx = Math.round((c.x0 + c.x1) / 2), cy = Math.round((c.y0 + c.y1) / 2);
  transformar(proy, multi, ([x, y]) => [cx - (y - cy), cy + (x - cx)], 90);
}
export function borrarMulti(proy, multi) {
  proy.muros = proy.muros.filter((x) => !multi.muros.has(x.id));
  proy.ambientes = proy.ambientes.filter((x) => !multi.ambientes.has(x.id));
  proy.muebles = (proy.muebles || []).filter((x) => !multi.muebles.has(x.id));
  proy.terrazas = (proy.terrazas || []).filter((x) => !multi.terrazas.has(x.id));
}
export function copiar(proy, multi) { return JSON.parse(JSON.stringify(elementos(proy, multi))); }
export function pegar(proy, portapapeles, d = [4, 4]) {
  // si ya hay una copia justo ahí (pegar dos veces), la nueva se corre otro poco: nunca quedan muros encimados
  const ocupado = (dd) => portapapeles.muros.some((m) => proy.muros.some((x) => x.a[0] === m.a[0] + dd[0] && x.a[1] === m.a[1] + dd[1] && x.b[0] === m.b[0] + dd[0] && x.b[1] === m.b[1] + dd[1]))
    || portapapeles.terrazas.some((t) => (proy.terrazas || []).some((x) => x.x0 === t.x0 + dd[0] && x.y0 === t.y0 + dd[1] && x.x1 === t.x1 + dd[0]))
    || portapapeles.muebles.some((u) => (proy.muebles || []).some((x) => x.tipo === u.tipo && x.x === u.x + dd[0] && x.y === u.y + dd[1]));
  for (let k = 0; k < 40 && ocupado(d); k++) d = [d[0] + 4, d[1] + 4];
  const nuevo = multiVacio();
  nuevo.suelto = true; // la copia se mueve sin arrastrar los muros que toca
  const c = JSON.parse(JSON.stringify(portapapeles));
  for (const m of c.muros) { m.id = nuevoId('m'); m.a = [m.a[0] + d[0], m.a[1] + d[1]]; m.b = [m.b[0] + d[0], m.b[1] + d[1]]; m.aberturas.forEach((a) => { a.id = nuevoId('a'); }); proy.muros.push(m); nuevo.muros.add(m.id); }
  for (const a of c.ambientes) { a.id = nuevoId('r'); a.x += d[0]; a.y += d[1]; proy.ambientes.push(a); nuevo.ambientes.add(a.id); }
  for (const a of c.muebles) { a.id = nuevoId('u'); a.x += d[0]; a.y += d[1]; (proy.muebles ||= []).push(a); nuevo.muebles.add(a.id); }
  for (const t of c.terrazas) { t.id = nuevoId('t'); t.x0 += d[0]; t.x1 += d[0]; t.y0 += d[1]; t.y1 += d[1]; (proy.terrazas ||= []).push(t); nuevo.terrazas.add(t.id); }
  return nuevo;
}

export function aplicarMovimiento(proy, sel, dq, multi) {
  if (sel.tipo === 'multi') return moverMulti(proy, multi, dq);
  if (sel.tipo === 'ambiente') { const a = proy.ambientes.find((x) => x.id === sel.id); if (a) { a.x += dq[0]; a.y += dq[1]; } }
  else if (sel.tipo === 'mueble') { const a = (proy.muebles || []).find((x) => x.id === sel.id); if (a) { a.x += dq[0]; a.y += dq[1]; } }
  else if (sel.tipo === 'terraza') { const t = (proy.terrazas || []).find((x) => x.id === sel.id); if (t) { t.x0 += dq[0]; t.x1 += dq[0]; t.y0 += dq[1]; t.y1 += dq[1]; } }
  else if (sel.tipo === 'lote' && proy.lote) { const t = proy.lote; t.x0 += dq[0]; t.x1 += dq[0]; t.y0 += dq[1]; t.y1 += dq[1]; }
  else if (sel.tipo === 'abertura') {
    const m = proy.muros.find((x) => x.id === sel.muro);
    const ab = m?.aberturas.find((x) => x.id === sel.id);
    if (ab) ab.pos = Math.min(Math.max(ab.pos + (esHorizontal(m) ? dq[0] : dq[1]), 0), largoMuro(m) - ab.ancho);
  } else if (sel.tipo === 'muro') {
    const m = proy.muros.find((x) => x.id === sel.muro);
    if (m) moverMuro(proy.muros, m.id, esHorizontal(m) ? dq[1] : dq[0]);
  }
}
