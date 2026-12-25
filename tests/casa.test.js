// Mínimos, ampliar por secciones, puertas, ventanas de baño, presupuesto llave en mano y catálogo
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calcular, alturasVentana, migrar } from '../js/modelo.js';
import { detectarAmbientes } from '../js/ambientes.js';
import { calcularInstalaciones } from '../js/instalaciones.js';
import { calcularCantidades } from '../js/cantidades.js';
import { presupuesto, SECCIONES, PRECIOS_BASE } from '../js/precios.js';
import { calcularCronograma } from '../js/cronograma.js';
import { revisarProyecto } from '../js/revision.js';
import { listaCompras } from '../js/compras.js';
import { medirCuartos, cuartosChicos } from '../js/minimos.js';
import { hojaDePuerta, pasoDeVano, marcoDe } from '../js/puertas.js';
import { tipoAmbiente } from '../js/ambientes.js';
import { ampliarCuarto, ampliarAlMinimo } from '../js/ampliar.js';
import { amueblar } from '../js/amueblar.js';

const leer = (f) => JSON.parse(readFileSync(new URL('../ejemplos/' + f, import.meta.url)));
const todo = (p) => { p.precios ||= {}; const r = calcular(p), a = detectarAmbientes(p, r), i = calcularInstalaciones(p, r, a), c = calcularCantidades(p, r, a, i), b = presupuesto(c.items, p, c.datos.areaInterior); return { r, a, i, c, b, rev: revisarProyecto(p, r, a, i, c) }; };
const cat = leer('plantillas.json');

// Catálogo: 10 modelos o más, de 50 a 200 m², con 3, 4 y 5 cuartos; ninguno con errores
assert.ok(cat.length >= 10); assert.ok(cat.filter((t) => t.ficha.hab === 5).length <= 2); assert.ok(cat.some((t) => t.ficha.area <= 52) && cat.some((t) => t.ficha.area >= 198));
for (const h of [2, 3, 4, 5]) assert.ok(cat.some((t) => t.ficha.hab === h));
for (const t of cat) {
  const { r, a, i, b, c, rev } = todo(t.proyecto);
  assert.deepEqual(r.avisos, [], t.titulo); assert.deepEqual(cuartosChicos(t.proyecto), [], t.titulo);
  assert.deepEqual(rev.filter((x) => x.nivel === 'error'), [], t.titulo);
  // medidas estándar: la puerta de la calle es la más ancha, luego dormitorios y patio, y la de baño la menor
  const pu = r.tramos.filter((x) => x.tipo === 'puerta'), hoja = (u) => pu.filter((x) => x.uso === u).map((x) => hojaDePuerta(x, t.proyecto.config));
  assert.equal(pu.filter((x) => x.uso === 'principal').length, 1, t.titulo + ': una sola puerta principal');
  assert.ok(hoja('principal')[0] >= 1 - 1e-9, t.titulo + ': puerta principal de 1.00 m');
  // en losetas solo calzan dos hojas comerciales: 0.80 m (vano de 1.00) en interiores y patio, y 1.00 m (vano de 1.25) en la entrada
  for (const x of pu) { const h = hojaDePuerta(x, t.proyecto.config); assert.ok(x.uso === 'principal' ? h === 1 : h === 0.8, `${t.titulo}: hoja de ${h}`); assert.ok(pasoDeVano(x, t.proyecto.config) - h - marcoDe(h) < 0.011, t.titulo + ': la puerta calza justa entre columnas'); }
  assert.deepEqual(rev.filter((x) => /angosta|no calza|no cabe/.test(x.titulo)), [], t.titulo);
  // dormitorios de 3.00 × 3.00 m o más (9 m²), principal de 10.5 m² o más, baños de 1.50 × 2.00 m o más; hay un baño al que se entra sin pasar por un dormitorio
  for (const q of a.ambientes) {
    if (q.tipo === 'habitacion') assert.ok(q.area >= (/principal/i.test(q.nombre) ? 10.5 : 9) - 1e-9, `${t.titulo} ${q.nombre}: ${q.area} m²`);
    if (q.tipo === 'bano') assert.ok(q.area >= 3 - 1e-9, `${t.titulo} ${q.nombre}: ${q.area} m²`);
  }
  assert.ok(pu.some((x) => x.uso === 'bano' && x.entre.some((n) => tipoAmbiente(n) === 'bano') && !x.entre.some((n) => ['habitacion', 'bodega'].includes(tipoAmbiente(n)))), t.titulo + ': baño para visitas');
  // tomas y apagadores van pegados a una pared de verdad; la refrigeradora tiene su toma detrás
  const paredes = r.tramos.filter((x) => !['vano', 'puerta'].includes(x.tipo));
  const aPared = (p) => Math.min(...paredes.map((w) => Math.hypot(...[0, 1].map((n) => p[n] - Math.max(w.p1[n] / 4, Math.min(w.p2[n] / 4, p[n]))))));
  for (const e of i.elec) if (e.tipo !== 'luz') assert.ok(aPared(e.p) < 0.25, `${t.titulo}: ${e.tipo} de ${e.ambNombre} suelto a ${aPared(e.p).toFixed(2)} m de la pared`);
  const refri = t.proyecto.muebles.find((x) => x.tipo === 'refri'), tomaRefri = i.elec.find((e) => e.dedicado === 'Refrigeradora');
  assert.ok(Math.hypot(refri.x / 4 - tomaRefri.p[0], refri.y / 4 - tomaRefri.p[1]) < 0.6, `${t.titulo}: refrigeradora lejos de su toma`);
  for (const x of r.tramos.filter((y) => y.tipo === 'puerta')) { assert.deepEqual(x.choca, [], t.titulo); assert.notEqual(x.entre[x.abre], 'afuera'); if (!x.exterior) assert.ok(!/^Pasillo/.test(x.entre[x.abre]), `${t.titulo}: puerta hacia el pasillo`); }
  assert.ok(t.ficha.hab <= 5); assert.ok(t.proyecto.muebles.filter((m) => /^cama/.test(m.tipo)).length >= t.ficha.hab, `${t.titulo}: dormitorio sin cama`); for (const k of ['cocinaL', 'refri', 'sofa3', 'tv', 'inodoro', 'lavamanos', 'ducha', 'ropero']) assert.ok(t.proyecto.muebles.some((m) => m.tipo === k), `${t.titulo}: falta ${k}`);
  for (const x of a.ambientes.filter((y) => y.tipo === 'bano')) for (const k of ['inodoro', 'lavamanos', 'ducha']) assert.ok(i.hidro.some((h) => h.amb === x.id && h.tipo === k), `${t.titulo}: ${x.nombre} sin ${k}`);
  for (const s of Object.keys(SECCIONES)) assert.ok(b.cats[s]?.total > 0, `${t.titulo}: falta ${s}`);
  const suma = Object.values(b.cats).reduce((s, g) => s + g.total, 0);
  assert.ok(Math.abs(suma - b.materiales - b.manoObra) < 0.01);
  // las etapas reparten todo el presupuesto y la lista de compras no lleva mano de obra
  const cr = calcularCronograma(t.proyecto, r, i, c, b);
  assert.ok(Math.abs(cr.flujo.reduce((s, x) => s + x.monto, 0) - b.total) / b.total < 0.001, `${t.titulo}: el flujo de pagos no suma el total`);
}
// Todo renglón calculado existe en la lista de precios
for (const it of todo(cat[3].proyecto).c.items) assert.ok(PRECIOS_BASE[it.id], it.id);

// Ventanas de baño arriba de la vista; se puede cambiar a mano
{
  const p = structuredClone(cat[0].proyecto), v = calcular(p).tramos.filter((t) => t.alta);
  assert.equal(v.length, 1); assert.ok(alturasVentana(v[0], p.config)[0] >= 1.8);
  p.muros.flatMap((m) => m.aberturas).find((x) => x.id === v[0].abertura).alta = false;
  assert.ok(todo(p).rev.some((x) => x.nivel === 'error' && /altura de la vista/.test(x.titulo)));
}
// Un mueble detrás de la puerta se detecta
{
  const p = structuredClone(cat[0].proyecto), d = calcular(p).tramos.find((t) => t.tipo === 'puerta');
  p.muebles.push({ id: 'x', tipo: 'ropero', x: (d.p1[0] + d.p2[0]) / 2, y: (d.p1[1] + d.p2[1]) / 2, rot: 0 });
  assert.ok(todo(p).rev.some((x) => x.nivel === 'error' && /estorba/.test(x.titulo)));
}
// Ampliar cualquier cuarto no deja huecos ni achica a los demás
{
  let n = 0;
  for (const t of [cat[0], cat[4], cat[9]]) for (const a of t.proyecto.ambientes) for (const eje of [0, 1]) {
    const p = structuredClone(t.proyecto), m0 = medirCuartos(p), c = m0.get(a.id).caja, L = eje ? c.y1 - c.y0 : c.x1 - c.x0;
    const r = ampliarCuarto(p, a.id, eje, L + 4), m1 = medirCuartos(p); n++;
    assert.ok(r > L, `${t.titulo} ${a.nombre}`); assert.deepEqual(calcular(p).avisos, []); assert.deepEqual(cuartosChicos(p), []);
    for (const [id, m] of m1) assert.ok(m.area >= m0.get(id).area - 1e-9, `${t.titulo}: ${m.nombre} se achicó`);
    assert.ok(calcular(p).caja.ancho * calcular(p).caja.fondo > 0);
  }
  console.log(`OK: ${n} ampliaciones por sección sin huecos ni cuartos achicados`);
}
// Un cuarto muy chico se lleva a su mínimo, y se equipa el baño
{
  const W = (id, a, b, aberturas = []) => ({ id, a, b, aberturas });
  const p = { config: { ...cat[0].proyecto.config }, muros: [W('1', [0, 0], [20, 0]), W('2', [0, 14], [20, 14]), W('3', [0, 0], [0, 14]), W('4', [20, 0], [20, 14], [{ id: 'e', tipo: 'puerta', pos: 5, ancho: 4 }]), W('5', [4, 0], [4, 14], [{ id: 'd', tipo: 'puerta', pos: 6, ancho: 4 }])], ambientes: [{ id: 'b', nombre: 'Baño', x: 2, y: 7 }, { id: 'h', nombre: 'Sala', x: 12, y: 7 }], muebles: [], terrazas: [], anotaciones: [] };
  assert.equal(cuartosChicos(p).length, 1); assert.equal(ampliarAlMinimo(p), 1); assert.equal(cuartosChicos(p).length, 0); assert.deepEqual(calcular(p).avisos, []);
  const c = medirCuartos(p).get('b').caja;
  assert.deepEqual(amueblar(p, [{ nombre: 'Baño', ...c }]), []); assert.equal(p.muebles.length, 3);
}
// Los proyectos viejos pasan a llave en mano
{ const v = migrar({ esquema: 3, config: { cielo: 'no', repello: 0, manoObra: 40 } }); assert.deepEqual([v.config.cielo, v.config.repello, v.config.manoObra], ['pvc', 1, undefined]); }
// Recuadro de 0.60 m: suma tubo y sube el techo
{
  const p = structuredClone(cat[2].proyecto), a = todo(p); p.config.realce = 0.6; const b = todo(p);
  assert.ok(b.b.cats['Viga corona y realce'].total > a.b.cats['Viga corona y realce'].total); assert.ok(b.b.filas.some((f) => f.id === 'tubo2'));
  assert.ok(Math.abs(b.c.datos.techo.hCumbrera - a.c.datos.techo.hCumbrera - 0.6) < 1e-9);
  const l = JSON.stringify(listaCompras(a.b, p)); assert.ok(!l.includes('mo_'));
}
console.log(`OK: ${cat.length} modelos sin errores, puertas libres, baños privados y presupuesto por secciones`);

// La misma casa con los tres sistemas de pared y los tres acabados: mismo plano, juego completo de planos y precios coherentes
{
  const { SISTEMAS, NIVELES, columnasDe } = await import('../js/sistemas.js'), { generarPlanos } = await import('../js/planos.js'), { proyectoIFC } = await import('../js/ifc.js').then((x) => ({ proyectoIFC: Object.values(x).find((f) => typeof f === 'function') }));
  for (const t of cat.filter((x) => ['c50', 'c92', 'c145'].includes(x.id))) for (const sistema of Object.keys(SISTEMAS)) {
    const usd = [];
    for (const n of Object.keys(NIVELES)) {
      const p = { ...t.proyecto, config: { ...t.proyecto.config, sistema, ...NIVELES[n].cfg } }, { r, a, i, c, b, rev } = todo(p); usd.push(b.usd);
      assert.ok(b.sinPrecio.length === 0 && b.filas.every((f) => Number.isFinite(f.total)), `${t.id} ${sistema}: renglón sin precio`);
      if (n !== 'completa') continue;
      for (const s of Object.keys(SECCIONES)) assert.ok(b.cats[s]?.total > 0, `${t.id} ${sistema}: falta ${s}`);
      assert.deepEqual(rev.filter((x) => x.nivel === 'error'), []);
      const hojas = generarPlanos(p, r, a, i, c); assert.ok(hojas.some((h) => h.codigo === 'E-3'));
      assert.equal(Number(hojas.find((h) => h.codigo === 'A-0').tabla.filas.find((x) => x[0] === 'Vivienda')[1]), Number(c.datos.areaInterior.toFixed(2)), `${t.id}: el patio no cuenta como vivienda`);
      for (const h of hojas) assert.ok(!/NaN|undefined/.test(JSON.stringify([h.prims, h.notas, h.tabla])) && !/null/.test(JSON.stringify(h.prims)), `${t.id} ${sistema}: ${h.codigo} con datos vacíos`);
      if (sistema !== 'loseta') assert.ok(!b.filas.some((f) => /^(los_|columna)/.test(f.id)));
      if (sistema === 'colado') assert.ok(b.filas.filter((f) => f.id === 'premezclado').length === 3);
      if (sistema === 'bloque') { // ninguna pared pasa de 3 m sin columna
        const col = new Set(columnasDe(p.config, r).map((k) => k.p.join(',')));
        for (const m of p.muros) { const k = m.a[0] === m.b[0] ? 1 : 0, f = m.a[1 - k], a0 = Math.min(m.a[k], m.b[k]), a1 = Math.max(m.a[k], m.b[k]); let u = a0; for (let q = a0; q <= a1; q++) if (col.has((k ? [f, q] : [q, f]).join(','))) { assert.ok(q - u <= 12, `${t.id}: ${(q - u) / 4} m sin columna`); u = q; } assert.ok(a1 - u <= 12); }
      }
    }
    assert.ok(usd[0] < usd[1] && usd[1] < usd[2]);
  }
  console.log('OK: losetas, bloque y concreto colado con sus planos, cantidades y tres niveles de acabado');
}
