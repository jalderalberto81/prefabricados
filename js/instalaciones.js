// Instalaciones eléctricas e hidrosanitarias calculadas a partir de los cuartos.
// Son reglas prácticas para hacer un BORRADOR; un ingeniero las debe revisar y firmar.
import { Q } from './catalogo.js';
import { normRect } from './exterior.js';
import { calcularRedes } from './redes.js';

// Cantidad de puntos eléctricos por tipo de cuarto
const REGLAS_ELEC = {
  habitacion: (a) => ({ luces: a > 16 ? 2 : 1, tomas: 3, gfci: 0, apagadores: 1 }),
  sala: (a) => ({ luces: Math.max(1, Math.ceil(a / 12)), tomas: Math.max(3, Math.ceil(a / 5)), gfci: 0, apagadores: 1 }),
  comedor: () => ({ luces: 1, tomas: 2, gfci: 0, apagadores: 1 }),
  cocina: (a) => ({ luces: Math.max(1, Math.round(a / 9)), tomas: 2, gfci: 2, apagadores: 1, dedicado: 'Refrigeradora' }),
  bano: () => ({ luces: 1, tomas: 0, gfci: 1, apagadores: 1 }),
  lavanderia: () => ({ luces: 1, tomas: 0, gfci: 1, apagadores: 1, dedicado: 'Lavadora' }),
  pasillo: () => ({ luces: 1, tomas: 0, gfci: 0, apagadores: 1 }),
  terraza: () => ({ luces: 2, tomas: 0, gfci: 1, apagadores: 1 }),
  bodega: () => ({ luces: 1, tomas: 1, gfci: 0, apagadores: 1 }),
  garaje: () => ({ luces: 1, tomas: 1, gfci: 1, apagadores: 1 }),
  estudio: (a) => ({ luces: Math.max(1, Math.ceil(a / 12)), tomas: 3, gfci: 0, apagadores: 1 }),
  otro: (a) => ({ luces: Math.max(1, Math.ceil(a / 12)), tomas: Math.ceil(a / 8), gfci: 0, apagadores: 1 }),
};
// Aparatos sanitarios por tipo de cuarto
const REGLAS_HIDRO = {
  bano: ['ducha', 'inodoro', 'lavamanos'],
  cocina: ['lavatrastos'],
  lavanderia: ['lavandero', 'lavadora'],
};
export const APARATOS = {
  inodoro: { nombre: 'Inodoro', desague: 4, agua: true, uf: 3 },
  lavamanos: { nombre: 'Lavamanos', desague: 2, agua: true, uf: 1 },
  ducha: { nombre: 'Ducha', desague: 2, agua: true, uf: 2 },
  lavatrastos: { nombre: 'Lavatrastos', desague: 2, agua: true, uf: 2 },
  lavandero: { nombre: 'Lavandero (pila)', desague: 2, agua: true, uf: 2 },
  lavadora: { nombre: 'Salida lavadora', desague: 2, agua: true, uf: 2 },
};
// Si el aparato está dibujado como mueble, el punto de agua y desagüe sale justo de ahí
const MUEBLE_DE = { ducha: 'ducha', inodoro: 'inodoro', lavamanos: 'lavamanos', lavatrastos: 'cocinaL', lavandero: 'pila', lavadora: 'lavadora' };
const WATTS = { luz: 100, toma: 180, gfciCocina: 600, gfci: 180 };

const m = (q) => q * Q;
const manh = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

function puntoPuerta(a) {
  const t = a.puertas[0];
  if (!t) return null;
  return [m((t.p1[0] + t.p2[0]) / 2), m((t.p1[1] + t.p2[1]) / 2)];
}

function rectM(a) { return { x0: m(a.rect.x0), y0: m(a.rect.y0), x1: m(a.rect.x1), y1: m(a.rect.y1) }; }

function enRegion(p, a, amb) {
  const cr = amb.celdaRegion.get(`${Math.floor(p[0] / Q)},${Math.floor(p[1] / Q)}`);
  return cr === a.region;
}
function cercaDePuerta(p, a, dist = 0.6) {
  return a.puertas.some((t) => {
    const c = [m((t.p1[0] + t.p2[0]) / 2), m((t.p1[1] + t.p2[1]) / 2)];
    return Math.hypot(p[0] - c[0], p[1] - c[1]) < m(t.largo) / 2 + dist;
  });
}

// Lugares posibles sobre paredes de verdad: cada 0.25 m, a 0.20 m de la pared, por el lado de adentro del cuarto.
// En espacios abiertos (sala-comedor-cocina) cada lugar es del ambiente cuya etiqueta le queda más cerca.
const INS = 0.2;
function lugaresPared(res, amb, ambientes) {
  const out = [];
  for (const t of res.tramos) {
    if (t.tipo === 'vano' || t.tipo === 'puerta') continue;
    for (let k = 0; k < t.largo; k++) for (const s of [-1, 1]) {
      const c = t.horizontal ? [t.p1[0] + k, t.p1[1] - (s < 0 ? 1 : 0)] : [t.p1[0] - (s < 0 ? 1 : 0), t.p1[1] + k];
      const region = amb.celdaRegion.get(`${c[0]},${c[1]}`);
      if (region === undefined) continue;
      const p = t.horizontal ? [m(t.p1[0] + k + 0.5), m(t.p1[1]) + s * INS] : [m(t.p1[0]) + s * INS, m(t.p1[1] + k + 0.5)];
      const d = (a) => Math.hypot(a.etiqueta.x * Q - p[0], a.etiqueta.y * Q - p[1]);
      const de = ambientes.filter((a) => a.region === region).sort((a, b) => d(a) - d(b))[0];
      out.push({ p, region, amb: de?.id, ventana: t.tipo === 'ventana' });
    }
  }
  return out;
}
const lejos = (p, usados, min) => usados.every((u) => Math.hypot(u[0] - p[0], u[1] - p[1]) >= min);
const masCerca = (lista, p) => lista.reduce((b, l) => { const d = Math.hypot(l.p[0] - p[0], l.p[1] - p[1]); return !b || d < b.d - 1e-6 ? { l, d } : b; }, null);

export function calcularInstalaciones(proy, res, amb) {
  const elec = [], hidro = [];
  const c = res.caja;
  if (!c) return { elec, hidro, circuitos: [], panel: null, tuberias: [], cajas: [], llaves: [], ventilas: [],
    resumen: { luces: 0, tomas: 0, gfci: 0, apagadores: 0, circuitos: 0, espacios: 0, conduit: 0, cable12: 0, cable14: 0, cargaW: 0, agua: 0, agua12: 0, agua34: 0, des2: 0, des4: 0, cajas: 0, llaves: 0, aparatos: {}, banos: 0 } };
  const ambientes = amb.ambientes.filter((a) => !a.auto || a.area > 2);

  const lugares = lugaresPared(res, amb, ambientes);
  for (const a of ambientes) {
    const r = rectM(a);
    const W = r.x1 - r.x0, H = r.y1 - r.y0, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const regla = (REGLAS_ELEC[a.tipo] || REGLAS_ELEC.otro)(a.area);
    // Luces repartidas a lo largo del lado más largo
    for (let i = 0; i < regla.luces; i++) {
      const f = (i + 0.5) / regla.luces;
      const p = W >= H ? [r.x0 + W * f, cy] : [cx, r.y0 + H * f];
      elec.push({ tipo: 'luz', p, amb: a.id, ambNombre: a.nombre, ambTipo: a.tipo });
    }
    // Tomas repartidas en las paredes: junto al aparato que alimentan, o en los medios y cuartos de cada lado
    const ins = INS, base = { amb: a.id, ambNombre: a.nombre, ambTipo: a.tipo };
    const ideales = [
      [cx, r.y0 + ins], [r.x1 - ins, cy], [cx, r.y1 - ins], [r.x0 + ins, cy],
      [r.x0 + W * 0.25, r.y0 + ins], [r.x1 - ins, r.y0 + H * 0.75], [r.x0 + W * 0.75, r.y1 - ins], [r.x0 + ins, r.y0 + H * 0.25],
      [r.x0 + W * 0.75, r.y0 + ins], [r.x1 - ins, r.y0 + H * 0.25], [r.x0 + W * 0.25, r.y1 - ins], [r.x0 + ins, r.y0 + H * 0.75],
    ];
    const enCuarto = lugares.filter((l) => l.region === a.region), propios = enCuarto.filter((l) => l.amb === a.id), usados = [];
    const mueble = (tipo) => { const f = (proy.muebles || []).find((x) => x.tipo === tipo && enRegion([m(x.x), m(x.y)], a, amb)); return f && [m(f.x), m(f.y)]; };
    const poner = (tipo, extra, junto) => {
      for (const min of [0.9, 0.45]) {
        const libres = (junto ? enCuarto : propios).filter((l) => lejos(l.p, usados, junto ? 0.45 : min) && !cercaDePuerta(l.p, a, junto ? 0.1 : 0.4));
        if (!libres.length) continue;
        const p = junto ? masCerca(libres, junto).l.p : ideales.map((q) => masCerca(libres, q)).reduce((b, x) => (x.d < b.d - 0.35 ? x : b)).l.p;
        usados.push(p); elec.push({ tipo, ...extra, p, ...base });
        return;
      }
    };
    // el tomacorriente dedicado va primero (circuito solo para refrigeradora o lavadora, como pide el código eléctrico)
    if (regla.dedicado) poner('toma', { dedicado: regla.dedicado }, mueble(regla.dedicado === 'Lavadora' ? 'lavadora' : 'refri'));
    for (let i = 0; i < regla.gfci; i++) poner('gfci', {}, mueble({ bano: 'lavamanos', cocina: 'cocinaL', lavanderia: 'pila' }[a.tipo]));
    for (let i = 0; i < regla.tomas; i++) poner('toma', {});
    // Apagador por dentro, del lado de la chapa (no detrás de la hoja abierta)
    const pp = puntoPuerta(a);
    if (regla.apagadores) {
      const t = a.puertas[0];
      const entradas = ambientes.filter((o) => o.region === a.region).flatMap((o) => o.puertas).map((v) => [m((v.p1[0] + v.p2[0]) / 2), m((v.p1[1] + v.p2[1]) / 2)]);
      let q = entradas.sort((u, v) => manh(u, [cx, cy]) - manh(v, [cx, cy]))[0] || [r.x0 + ins, r.y0 + ins]; // sin puerta propia: por donde se entra
      if (t) {
        const fin = t.bisagra ? t.p1 : t.p2, s = t.bisagra ? -0.25 : 0.25;
        const lado = amb.celdaRegion.get(`${t.p1[0]},${t.p1[1]}`) === a.region ? ins : -ins;
        q = t.horizontal ? [m(fin[0]) + s, m(fin[1]) + lado] : [m(fin[0]) + lado, m(fin[1]) + s];
      }
      const muros = (t ? enCuarto : propios).filter((l) => !l.ventana && lejos(l.p, usados, 0.2));
      elec.push({ tipo: 'apagador', p: muros.length ? masCerca(muros, q).l.p : q, ...base });
    }
    // Aparatos sanitarios en las esquinas más lejanas de la puerta
    const aparatos = (REGLAS_HIDRO[a.tipo] || []).filter((x) => x !== 'ducha' || !/medio/i.test(a.nombre));
    if (aparatos.length) {
      const e = 0.4;
      let esquinas = [[r.x0 + e, r.y0 + e], [r.x1 - e, r.y0 + e], [r.x1 - e, r.y1 - e], [r.x0 + e, r.y1 - e]].filter((p) => enRegion(p, a, amb));
      const ref = pp || [cx, cy];
      esquinas.sort((u, v) => manh(v, ref) - manh(u, ref));
      // en espacios abiertos (cocina en sala-comedor) usar las esquinas contra pared
      aparatos.forEach((tipo, i) => {
        const mu = (proy.muebles || []).find((f) => f.tipo === MUEBLE_DE[tipo] && enRegion([m(f.x), m(f.y)], a, amb));
        const p = mu ? [m(mu.x), m(mu.y)] : esquinas[i] || [cx + (i - 1) * 0.6, cy];
        hidro.push({ tipo, p, amb: a.id, ambNombre: a.nombre, ...APARATOS[tipo] });
      });
    }
  }

  // Porches, corredores y patios techados: luz con su apagador adentro, junto a la puerta, y una toma a prueba de agua
  (proy.terrazas || []).forEach((t, i) => {
    const r = normRect(t), x0 = m(r.x0), x1 = m(r.x1), y0 = m(r.y0), y1 = m(r.y1), W = x1 - x0, H = y1 - y0, base = { amb: `terraza${i + 1}`, ambNombre: t.nombre || 'Terraza', ambTipo: 'terraza' };
    if (W * H < 2) return;
    const n = Math.max(W, H) > 4.5 ? 2 : 1; for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; elec.push({ tipo: 'luz', p: W >= H ? [x0 + W * f, (y0 + y1) / 2] : [(x0 + x1) / 2, y0 + H * f], ...base }); }
    // pared de la casa que da a la terraza
    const pared = res.tramos.filter((q) => (q.tipo === 'muro') && (q.horizontal ? (q.p1[1] === r.y0 || q.p1[1] === r.y1) && q.p1[0] >= r.x0 && q.p2[0] <= r.x1 : (q.p1[0] === r.x0 || q.p1[0] === r.x1) && q.p1[1] >= r.y0 && q.p2[1] <= r.y1));
    const q = pared.sort((a, b) => b.largo - a.largo)[0];
    if (q) elec.push({ tipo: 'gfci', p: q.horizontal ? [m((q.p1[0] + q.p2[0]) / 2), m(q.p1[1]) + (q.p1[1] === r.y0 ? INS : -INS)] : [m(q.p1[0]) + (q.p1[0] === r.x0 ? INS : -INS), m((q.p1[1] + q.p2[1]) / 2)], ...base });
    const cen = [(x0 + x1) / 2, (y0 + y1) / 2], pta = res.tramos.filter((v) => v.tipo === 'puerta' && ambientes.filter((a) => a.puertas.includes(v)).length === 1).map((v) => ({ v, c: [m((v.p1[0] + v.p2[0]) / 2), m((v.p1[1] + v.p2[1]) / 2)] })).sort((a, b) => manh(a.c, cen) - manh(b.c, cen))[0];
    const libres = pta && lugares.filter((l) => !l.ventana && ambientes.find((a) => a.puertas.includes(pta.v))?.region === l.region && elec.every((e) => Math.hypot(e.p[0] - l.p[0], e.p[1] - l.p[1]) > 0.3) && Math.hypot(l.p[0] - pta.c[0], l.p[1] - pta.c[1]) > m(pta.v.largo) / 2);
    if (libres?.length) elec.push({ tipo: 'apagador', p: masCerca(libres, pta.c).l.p, ...base });
  });

  // Ajustes manuales del usuario: quitar, mover o agregar puntos
  aplicarAjustes(proy.instal, elec, hidro, ambientes);

  // Panel (centro de carga): en lavandería o cocina, contra la pared
  const ambPanel = ambientes.find((a) => a.tipo === 'lavanderia') || ambientes.find((a) => a.tipo === 'cocina') || ambientes[0];
  // sobre una pared sin ventana, lejos del agua y de las puertas, y sin tapar otra salida
  const paraPanel = ambPanel ? lugares.filter((l) => l.region === ambPanel.region && !l.ventana && !cercaDePuerta(l.p, ambPanel, 0.15)).map((l) => ({ l, c: (l.amb === ambPanel.id ? 0 : 3) + Math.max(0, 1.1 - Math.min(9, ...hidro.map((h) => Math.hypot(h.p[0] - l.p[0], h.p[1] - l.p[1])))) * 6 + Math.max(0, 0.75 - Math.min(9, ...elec.filter((e) => e.tipo !== 'luz').map((e) => Math.hypot(e.p[0] - l.p[0], e.p[1] - l.p[1])))) * 12 + Math.hypot(l.p[0] - ambPanel.etiqueta.x * Q, l.p[1] - ambPanel.etiqueta.y * Q) * 0.1 })).sort((u, v) => u.c - v.c)[0]?.l : null;
  const panel = ambPanel ? { p: paraPanel?.p || [m(ambPanel.rect.x0) + 0.15, (m(ambPanel.rect.y0) + m(ambPanel.rect.y1)) / 2], amb: ambPanel.nombre } : { p: [m(c.minX) + 0.2, m(c.minY) + 0.2], amb: '' };

  // Circuitos
  const circuitos = [];
  const agrupar = (lista, max, desc, breaker, w, cable = '#12 THHN') => {
    for (let i = 0; i < lista.length; i += max) {
      const pts = lista.slice(i, i + max);
      circuitos.push({ n: circuitos.length + 1, desc, puntos: pts.length, watts: pts.reduce((s, p) => s + w(p), 0), breaker, cable, items: pts });
    }
  };
  // los puntos se agrupan por zona (a lo largo de la casa), para que ningún circuito cruce de punta a punta
  const eje = c.maxX - c.minX >= c.maxY - c.minY ? 0 : 1, porZona = (l) => [...l].sort((a, b) => a.p[eje] - b.p[eje] || a.p[1 - eje] - b.p[1 - eje]);
  const repartir = (l, max) => { const n = Math.ceil(l.length / max); return n ? Math.ceil(l.length / n) : max; }; // circuitos parejos
  const luces = porZona(elec.filter((e) => e.tipo === 'luz')), generales = porZona(elec.filter((e) => (e.tipo === 'toma' && !e.dedicado) || (e.tipo === 'gfci' && e.ambTipo === 'terraza'))); // la toma del porche sale de la zona que le queda al lado
  agrupar(luces, repartir(luces, 10), 'Alumbrado', '1P-15A', () => WATTS.luz, '#14 THHN');
  agrupar(generales, repartir(generales, 8), 'Tomas generales', '1P-20A', () => WATTS.toma);
  for (const d of elec.filter((e) => e.dedicado)) agrupar([d], 1, `Dedicado ${d.dedicado.toLowerCase()}`, '1P-20A', () => (d.dedicado === 'Lavadora' ? 1200 : 800));
  agrupar(elec.filter((e) => e.tipo === 'gfci' && e.ambTipo === 'cocina'), 2, 'Tomas cocina GFCI', '1P-20A', () => WATTS.gfciCocina);
  agrupar(porZona(elec.filter((e) => e.tipo === 'gfci' && e.ambTipo !== 'cocina' && e.ambTipo !== 'terraza')), 6, 'Tomas GFCI baños', '1P-20A', () => WATTS.gfci);
  for (const ci of circuitos) for (const it of ci.items) it.circuito = ci.n;
  const espacios = [4, 8, 12, 16, 20, 24].find((n) => n >= circuitos.length + 2) || 30;

  // Recorridos de tubería eléctrica (conduit) aproximados
  let conduit = 0;
  for (const e of elec) conduit += manh(panel.p, e.p) * 0.6 + 2.5;
  const cable12 = circuitos.filter((x) => x.cable === '#12 THHN').reduce((s, ci) => s + ci.items.reduce((t, e) => t + manh(panel.p, e.p) * 0.6 + 2.5, 0) * 3, 0);
  const cable14 = circuitos.filter((x) => x.cable === '#14 THHN').reduce((s, ci) => s + ci.items.reduce((t, e) => t + manh(panel.p, e.p) * 0.6 + 2.5, 0) * 3, 0)
    + elec.filter((e) => e.tipo === 'apagador').length * 4 * 2;

  const red = calcularRedes(hidro, ambientes, c, proy), { tuberias, cajas, medidor, llaves, ventilas } = red;

  const cuenta = (t) => elec.filter((e) => e.tipo === t).length;
  return {
    elec, hidro, circuitos, panel, tuberias, medidor, cajas, llaves, ventilas,
    resumen: {
      luces: cuenta('luz'), tomas: cuenta('toma'), gfci: cuenta('gfci'), apagadores: cuenta('apagador'),
      circuitos: circuitos.length, espacios, conduit, cable12, cable14,
      cargaW: circuitos.reduce((s, x) => s + x.watts, 0),
      agua: red.agua12 + red.agua34, agua12: red.agua12, agua34: red.agua34, des2: red.des2, des4: red.des4, cajas: cajas.length, llaves: llaves.length,
      aparatos: Object.fromEntries(Object.keys(APARATOS).map((k) => [k, hidro.filter((h) => h.tipo === k).length])),
      banos: ambientes.filter((a) => a.tipo === 'bano').length,
    },
  };
}

// Tipos que el usuario puede colocar a mano
export const PUNTOS = {
  luz: 'Luminaria', toma: 'Tomacorriente', gfci: 'Toma GFCI', apagador: 'Apagador',
  ...Object.fromEntries(Object.entries(APARATOS).map(([k, v]) => [k, v.nombre || k])),
};
const ELEC = ['luz', 'toma', 'gfci', 'apagador'];

// Cada punto automático recibe una clave estable (cuarto:tipo:n) para poder quitarlo o moverlo
function aplicarAjustes(aj, elec, hidro, ambientes) {
  const cont = {};
  for (const e of [...elec, ...hidro]) { const k = `${e.amb}:${e.tipo}${e.dedicado ? 'D' : ''}`; cont[k] = (cont[k] || 0) + 1; e.clave = `${k}:${cont[k]}`; }
  if (!aj) return;
  const quitar = new Set(aj.quitar || []), mover = aj.mover || {}, manual = aj.manual || {};
  for (const lista of [elec, hidro]) {
    for (let i = lista.length - 1; i >= 0; i--) {
      const e = lista[i];
      // cuartos "fijados": sus puntos ya no se generan solos, viven en extras (así no cambian al editar el plano)
      if (manual[e.amb] || quitar.has(e.clave)) lista.splice(i, 1);
      else if (mover[e.clave]) { e.p = [...mover[e.clave]]; e.movido = true; }
    }
  }
  for (const x of aj.extras || []) {
    if (!PUNTOS[x.tipo]) continue;
    const a = ambientes.find((r) => x.x >= m(r.rect.x0) && x.x <= m(r.rect.x1) && x.y >= m(r.rect.y0) && x.y <= m(r.rect.y1));
    const a2 = (x.amb && ambientes.find((r) => r.id === x.amb)) || a;
    const base = { p: [x.x, x.y], amb: a2?.id || 'ext', ambNombre: a2?.nombre || 'Exterior', ambTipo: a2?.tipo || 'otro', clave: 'x:' + x.id, extra: true, ...(x.dedicado ? { dedicado: x.dedicado } : {}) };
    if (ELEC.includes(x.tipo)) elec.push({ tipo: x.tipo, ...base });
    else hidro.push({ tipo: x.tipo, ...base, ...APARATOS[x.tipo] });
  }
}
