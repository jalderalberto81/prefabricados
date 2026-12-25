// Amuebla los cuartos como lo haría un diseñador: camas lejos de la puerta, cocina bajo la ventana,
// ducha al fondo, aparatos contra la pared y todas las puertas y pasos libres.
import { calcular, nuevoId } from './modelo.js';
import { tipoAmbiente } from './ambientes.js';
import { MUEBLES } from './muebles.js';
import { cajaMueble } from './puertas.js';

// `zonas`: [{ nombre, x0, y0, x1, y1 }]. Respeta los muebles que ya existen. Devuelve lo que no cupo.
export function amueblar(p, zonas, { id = nuevoId, zona = null, dentro = () => true } = {}) {
  const faltan = [];
  const res = calcular(p), cajas = [], puertas = [], angostas = [], ventanas = [];
  for (const m of p.muebles) if (MUEBLES[m.tipo]) cajas.push(cajaMueble(m));
  for (const t of res.tramos) {
    const [x0, y0] = t.p1, [x1, y1] = t.p2;
    if (t.tipo === 'puerta') angostas.push(t.horizontal ? [x0, y0 - 2.5, x1, y1 + 2.5] : [x0 - 2.5, y0, x1 + 2.5, y1]);
    if (t.tipo === 'puerta') puertas.push(t.horizontal ? [x0, y0 - 3.6, x1, y1 + 3.6] : [x0 - 3.6, y0, x1 + 3.6, y1]);
    if (t.tipo === 'ventana') ventanas.push([x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3]);
  }
  const pared = res.tramos.filter((t) => t.tipo !== 'puerta' && t.tipo !== 'vano');
  const corta = (a, b, e = 0.05) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;
  const dims = (tipo, rot) => { const d = MUEBLES[tipo], g = rot % 180 !== 0; return [(g ? d.d : d.w) * 4, (g ? d.w : d.d) * 4]; };
  const caja = (tipo, x, y, rot) => { const [w, h] = dims(tipo, rot); return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; };
  const libre = (z, c, alto = 0) => {
    if (c[0] < z.x0 + 0.19 || c[1] < z.y0 + 0.19 || c[2] > z.x1 - 0.19 || c[3] > z.y1 - 0.19) return false;
    if (cajas.some((o) => corta(c, o)) || (['bano', 'lavanderia', 'bodega'].includes(tipoAmbiente(z.nombre)) ? angostas : puertas).some((o) => corta(c, o))) return false;
    if (!dentro(z, c)) return false;
    if (alto > 1 && ventanas.some((o) => corta(c, o, 0))) return false;
    // no atraviesa contrafuertes ni otros muros
    return !res.tramos.some((t) => corta(c, [Math.min(t.p1[0], t.p2[0]) - 0.2, Math.min(t.p1[1], t.p2[1]) - 0.2, Math.max(t.p1[0], t.p2[0]) + 0.2, Math.max(t.p1[1], t.p2[1]) + 0.2], 0.02));
  };
  const agregar = (tipo, x, y, rot) => { cajas.push(caja(tipo, x, y, rot)); const m = { id: id('u'), tipo, x: +x.toFixed(2), y: +y.toFixed(2), rot }; p.muebles.push(m); return m; };
  const previos = new Set(p.muebles.map((m) => m.id));
  const ROT = { N: 0, E: 90, S: 180, O: 270 };
  const conPared = (z, lado, a, b) => { // hay muro detrás de todo el mueble
    const h = lado === 'N' || lado === 'S', c = { N: z.y0, S: z.y1, O: z.x0, E: z.x1 }[lado];
    for (let t = a + 0.25; t < b; t += 0.5) if (!pared.some((q) => q.horizontal === h && (h ? q.p1[1] : q.p1[0]) === c && t >= (h ? q.p1[0] : q.p1[1]) && t <= (h ? q.p2[0] : q.p2[1]))) return false;
    return true;
  };
  // Recarga un mueble contra una pared; `pref(t, lado)` ordena las posiciones (menor es mejor)
  const poner = (z, tipo, ls, pref = () => 0) => {
    const ya = p.muebles.find((m) => m.tipo === tipo && previos.has(m.id) && m.x > z.x0 && m.x < z.x1 && m.y > z.y0 && m.y < z.y1);
    if (ya) { previos.delete(ya.id); return { ...ya, lado: { 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[(ya.rot || 0) % 360] }; }
    const d = MUEBLES[tipo]; let mejor = null;
    ls.forEach((lado, k) => {
      const h = lado === 'N' || lado === 'S', [a, b] = h ? [z.x0, z.x1] : [z.y0, z.y1], W = d.w * 4, D = d.d * 4;
      for (let t = a + 0.2 + W / 2; t <= b - 0.2 - W / 2 + 1e-6; t += 0.1) {
        const x = lado === 'O' ? z.x0 + 0.2 + D / 2 : lado === 'E' ? z.x1 - 0.2 - D / 2 : t, y = lado === 'N' ? z.y0 + 0.2 + D / 2 : lado === 'S' ? z.y1 - 0.2 - D / 2 : t;
        const v = k * 100 + pref(x, y, lado, t, (a + b) / 2);
        if (mejor && v >= mejor.v) continue;
        if (libre(z, caja(tipo, x, y, ROT[lado]), d.h) && conPared(z, lado, t - W / 2, t + W / 2)) mejor = { v, x, y, lado };
      }
    });
    return mejor && { ...agregar(tipo, mejor.x, mejor.y, ROT[mejor.lado]), lado: mejor.lado };
  };
  const centrado = (x, y, l, t, c) => Math.abs(t - c), cerca = (m) => (x, y) => Math.hypot(x - m.x, y - m.y), lejosDe = (m) => (x, y) => 50 - Math.hypot(x - m.x, y - m.y);
  const obligar = (m, z, que) => { if (m) return m; faltan.push(`no cabe ${que} en ${z.nombre}`); return { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2, lado: 'N' }; };
  const puertaDe = (z) => { const q = puertas.map((c) => ({ x: (c[0] + c[2]) / 2, y: (c[1] + c[3]) / 2 })).filter((c) => c.x >= z.x0 && c.x <= z.x1 && c.y >= z.y0 && c.y <= z.y1); return q[0] || { x: (z.x0 + z.x1) / 2, y: z.y1 }; };
  const dosCamas = (z, lado) => {
    const h = lado === 'N' || lado === 'S', [a, b] = h ? [z.x0, z.x1] : [z.y0, z.y1], D = 1.9 * 4, prof = lado === 'N' ? z.y0 + 0.2 + D / 2 : lado === 'S' ? z.y1 - 0.2 - D / 2 : lado === 'O' ? z.x0 + 0.2 + D / 2 : z.x1 - 0.2 - D / 2;
    let m = null;
    for (let c = a + 5.4; c <= b - 5.4 + 1e-6; c += 0.2) {
      const p2 = [-3, 3].map((k) => (h ? [c + k, prof] : [prof, c + k]));
      if (!p2.every(([x, y]) => libre(z, caja('cama1', x, y, ROT[lado]), 0.5)) || !conPared(z, lado, c - 5, c + 5)) continue;
      const v = Math.abs(c - (a + b) / 2); if (!m || v < m.v) m = { v, p2, c };
    }
    if (!m) return null;
    for (const [x, y] of m.p2) agregar('cama1', x, y, ROT[lado]);
    const e = 0.2 + 0.8, q = lado === 'N' ? [m.c, z.y0 + e] : lado === 'S' ? [m.c, z.y1 - e] : lado === 'O' ? [z.x0 + e, m.c] : [z.x1 - e, m.c];
    agregar('mesanoche', q[0], q[1], ROT[lado]);
    return { x: h ? m.c : prof, y: h ? prof : m.c, lado };
  };
  const OP = { N: 'S', S: 'N', E: 'O', O: 'E' };
  for (const z of zonas) {
    const t = tipoAmbiente(z.nombre), W = z.x1 - z.x0, H = z.y1 - z.y0, pu = puertaDe(z);
    const dl = { N: pu.y - z.y0, S: z.y1 - pu.y, O: pu.x - z.x0, E: z.x1 - pu.x }, porLejos = ['N', 'S', 'O', 'E'].sort((a, b) => dl[b] - dl[a]);
    if (t === 'habitacion') {
      const grande = /principal/.test(z.nombre), doble = grande || W * H >= 150;
      // cuarto de hijos: dos camas individuales con la mesa de noche al medio, si caben
      const pareja = /[34]$/.test(z.nombre) && W * H >= 140 ? porLejos.map((l) => dosCamas(z, l)).find(Boolean) : null;
      const cama = pareja || obligar(poner(z, doble ? 'cama2' : 'cama1', porLejos, centrado), z, 'la cama');
      if (!pareja) poner(z, 'mesanoche', [cama.lado], cerca(cama)); if (doble && !pareja) poner(z, 'mesanoche', [cama.lado], cerca(cama));
      if (!grande || !zonas.some((o) => o.nombre === 'Vestidor')) obligar(poner(z, 'ropero', ['N', 'S', 'E', 'O'].filter((l) => l !== cama.lado), lejosDe(cama)), z, 'el ropero');
      if (grande && W * H > 220) poner(z, 'tv', [OP[cama.lado]], cerca(cama));
      if (!grande && W * H >= 165) poner(z, 'escritorio', ['N', 'E', 'O', 'S'], lejosDe(cama));
    } else if (t === 'bano') {
      const largo = W > H ? ['N', 'S'] : ['O', 'E'];
      const du = /medio/i.test(z.nombre) ? pu : obligar(poner(z, 'ducha', ['N', 'S', 'O', 'E'], (x, y, l) => lejosDe(pu)(x, y) - { N: 0, S: 100, O: 200, E: 300 }[l]), z, 'la ducha');
      const enD = largo.slice().sort((a, b) => dl[b] - dl[a]);
      const ino = obligar(poner(z, 'inodoro', [...enD, 'N', 'S', 'O', 'E'], cerca(du)), z, 'el inodoro');
      obligar(poner(z, 'lavamanos', [ino.lado, ...enD, 'N', 'S', 'O', 'E'], cerca(ino)), z, 'el lavamanos');
    } else if (t === 'lavanderia') {
      const pi = obligar(poner(z, 'pila', ['N', 'S', 'O', 'E'], cerca({ x: z.x0, y: z.y0 })), z, 'la pila');
      obligar(poner(z, 'lavadora', [pi.lado, 'O', 'N', 'S', 'E'], cerca(pi)), z, 'la lavadora');
    } else if (t === 'bodega') {
      const r = obligar(poner(z, 'ropero', ['E', 'N', 'S', 'O'], lejosDe(pu)), z, 'el ropero'); poner(z, 'ropero', [r.lado, 'N', 'S'], cerca(r));
    } else if (t === 'estudio') {
      const e = obligar(poner(z, 'escritorio', ['S', 'E', 'O', 'N'], centrado), z, 'el escritorio'); poner(z, 'sofa3', porLejos.filter((l) => l === 'O' || l === 'E'), lejosDe(e)); poner(z, 'ropero', ['N', 'E', 'O'], lejosDe(e));
    } else if (t === 'cocina') {
      const v = ventanas.map((c) => ({ x: (c[0] + c[2]) / 2, y: (c[1] + c[3]) / 2 })).find((c) => c.x >= z.x0 && c.x <= z.x1 && c.y >= z.y0 - 1 && c.y <= z.y1) || { x: z.x0, y: z.y0 };
      const c = obligar(poner(z, 'cocinaL', ['N', 'E', 'O'], cerca(v)), z, 'el mueble de cocina');
      const otros = ['O', 'E'].sort((a, b) => dl[b] - dl[a]);
      obligar(poner(z, 'refri', [...otros, c.lado], cerca(c)), z, 'la refrigeradora');
      poner(z, 'mesada', [c.lado, ...otros], cerca(c)) || poner(z, 'mesada', otros, cerca(c));
      const cx = (z.x0 + z.x1) / 2; for (let y = z.y0 + 8; y < z.y1 - 1.5; y += 0.25) if (W >= 12 && H >= 12 && libre(z, [cx - 3.6, y - 3.4, cx + 3.6, y + 2.6])) { agregar('isla', cx, y, 0); break; }
    } else if (t === 'sala') {
      // grupo de sala: TV en la pared, mesa al centro y sofá de frente
      let g = null;
      for (const lado of ['E', 'O', 'S', 'N']) {
        const h = lado === 'N' || lado === 'S', [a, b] = h ? [z.x0, z.x1] : [z.y0, z.y1];
        for (let s = a + 4.4; s <= b - 4.4; s += 0.25) for (const f of [13, 12, 11, 10]) {
          const c = lado === 'E' ? [z.x1 - 0.2 - f, s - 4.1, z.x1 - 0.2, s + 4.1] : lado === 'O' ? [z.x0 + 0.2, s - 4.1, z.x0 + 0.2 + f, s + 4.1] : lado === 'S' ? [s - 4.1, z.y1 - 0.2 - f, s + 4.1, z.y1 - 0.2] : [s - 4.1, z.y0 + 0.2, s + 4.1, z.y0 + 0.2 + f];
          if (!libre(z, c) || !conPared(z, lado, s - 3.2, s + 3.2)) continue;
          const v = Math.abs(s - (a + b) / 2) - f * 0.6 + (h ? 3 : 0); if (!g || v < g.v) g = { v, lado, s, f };
        }
      }
      if (!obligar(g, z, 'el juego de sala').s) continue;
      const at = (k) => (g.lado === 'E' ? [z.x1 - 0.2 - k, g.s] : g.lado === 'O' ? [z.x0 + 0.2 + k, g.s] : g.lado === 'S' ? [g.s, z.y1 - 0.2 - k] : [g.s, z.y0 + 0.2 + k]);
      agregar('tv', ...at(0.8), ROT[g.lado]); agregar('sofa3', ...at(g.f - 1.7), ROT[OP[g.lado]]); agregar('mesacentro', ...at(g.f - 5.4), ROT[g.lado]);
    }
  }
  for (const z of zonas.filter((q) => tipoAmbiente(q.nombre) === 'comedor')) {
    let ok = null;
    for (const tipo of ['comedor6', 'comedor4']) for (const rot of z.x1 - z.x0 >= z.y1 - z.y0 ? [0, 90] : [90, 0]) {
      if (ok) break;
      const [w, h] = dims(tipo, rot), hol = 2.2, mw = w / 2 + (rot ? hol : 0.8), mh = h / 2 + (rot ? 0.8 : hol), cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2;
      for (let dx = -8; dx <= 8; dx += 0.5) for (let dy = -8; dy <= 8; dy += 0.5) { const v = Math.hypot(dx, dy); if ((!ok || v < ok.v) && libre(z, [cx + dx - mw, cy + dy - mh, cx + dx + mw, cy + dy + mh])) ok = { v, x: cx + dx, y: cy + dy, tipo, rot }; }
    }
    if (obligar(ok, z, 'la mesa').tipo) agregar(ok.tipo, ok.x, ok.y, ok.rot);
  }
  if (!zona) return faltan; // en un proyecto existente solo se agregan muebles
  for (const t of p.terrazas) if (/cochera/i.test(t.nombre)) agregar('auto', (t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, 180); else for (const [x, y] of (t.y1 <= 0 ? [t.y0 + 2.5] : [t.y1 - 2.5]).flatMap((y) => [[t.x0 + 2.5, y], [t.x1 - 2.5, y]])) agregar('planta', x, y, 0);
  // Cada nombre donde menos estorbe
  for (const a of p.ambientes) {
    const z = zonas.find((q) => q.nombre === a.nombre), w = Math.min(z.x1 - z.x0, a.nombre.length * 0.62) / 2, k = z.abierto ? 0.3 : 0.5; let m = null;
    const cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2, rx = Math.max(0, (z.x1 - z.x0) * k - w), ry = Math.max(0, (z.y1 - z.y0) * k - 1.5);
    for (let x = cx - rx; x <= cx + rx + 0.01; x += 0.5) for (let y = cy - ry; y <= cy + ry + 0.01; y += 0.5) {
      if (zona(Math.floor(x), Math.floor(y)) !== z) continue;
      const c = [x - w, y - 1, x + w, y + 1.2], tapa = cajas.reduce((s, o) => s + Math.max(0, Math.min(c[2], o[2]) - Math.max(c[0], o[0])) * Math.max(0, Math.min(c[3], o[3]) - Math.max(c[1], o[1])), 0);
      const v = tapa * 4 + Math.hypot(x - cx, y - cy) * 0.2; if (!m || v < m.v) m = { v, x, y };
    }
    if (m) { a.x = m.x; a.y = m.y; }
  }
  return faltan;
}
