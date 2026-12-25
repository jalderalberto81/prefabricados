import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calcular, dividir, proyectoVacio } from '../js/modelo.js';
import { LOSETA_POR_Q } from '../js/catalogo.js';

assert.deepEqual(dividir(14), [7, 7]);
assert.deepEqual(dividir(18), [6, 6, 6]);
assert.deepEqual(dividir(9), [5, 4]);
assert.equal(dividir(1), null);

const p = JSON.parse(readFileSync(new URL('../ejemplos/casa-12x9.json', import.meta.url)));
const r = calcular(p);
assert.equal(r.avisos.length, 0, JSON.stringify(r.avisos));
for (const t of r.tramos) if (t.tipo !== 'vano') assert.ok(LOSETA_POR_Q[t.largo], 'tramo fuera de catálogo ' + t.largo);
assert.equal(r.caja.ancho, 12); assert.equal(r.caja.fondo, 9);
console.log('columnas', r.columnas.length, r.colTipos);
console.log('losetas', r.losetas, 'total', r.totalLosetas, 'peso', r.pesoLosetas, 'kg');

// muro con sobrante de 0.25 debe avisar
const v = proyectoVacio(); v.muros.push({ id: 'x', a: [0, 0], b: [9, 0], aberturas: [{ id: 'd', tipo: 'puerta', pos: 1, ancho: 4 }] });
assert.equal(calcular(v).avisos.length, 1);
console.log('OK: todas las pruebas pasaron');

// --- Cuartos, instalaciones, cantidades, presupuesto, planos e IFC ---
import { CONFIG_INICIAL } from '../js/catalogo.js';
import { detectarAmbientes } from '../js/ambientes.js';
import { calcularInstalaciones } from '../js/instalaciones.js';
import { calcularCantidades } from '../js/cantidades.js';
import { presupuesto } from '../js/precios.js';
import { generarPlanos } from '../js/planos.js';
import { exportarIFC } from '../js/ifc.js';
p.config = { ...CONFIG_INICIAL, ...p.config };
const amb = detectarAmbientes(p, r);
assert.equal(amb.ambientes.length, 10, 'debe encontrar 10 cuartos');
const areaTotal = amb.ambientes.reduce((s, a) => s + a.area, 0);
assert.ok(Math.abs(areaTotal - 108) < 0.01, 'el área de los cuartos debe sumar 108 m²: ' + areaTotal);
const inst = calcularInstalaciones(p, r, amb);
assert.equal(inst.resumen.aparatos.inodoro, 2);
assert.ok(inst.circuitos.length >= 4);
const cant = calcularCantidades(p, r, amb, inst);
assert.ok(cant.datos.techo.area > 108, 'el techo cubre más que la casa');
const pres = presupuesto(cant.items, p, cant.datos.areaInterior);
assert.ok(pres.total > 0);
const hojas = generarPlanos(p, r, amb, inst, cant);
assert.deepEqual(hojas.map((h) => h.codigo), ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'E-1', 'E-2', 'E-3', 'E-4', 'IE-1', 'IE-2', 'IE-3', 'IH-1']);
const ifc = exportarIFC(p, r, amb, cant);
assert.equal((ifc.match(/=IFCCOLUMN\(/g) || []).length, r.columnas.length);
console.log(`OK: ${amb.ambientes.length} cuartos, ${inst.circuitos.length} circuitos, total C$ ${Math.round(pres.total).toLocaleString('es')}`);

// --- Terraza, lote, cronograma, edición múltiple y plantillas ---
import { calcularCronograma } from '../js/cronograma.js';
import * as ed from '../js/edicion.js';
import { postesTerraza } from '../js/exterior.js';
const pt = JSON.parse(JSON.stringify(p));
pt.terrazas = [{ id: 't1', x0: 0, y0: 36, x1: 48, y1: 48 }];
pt.lote = { x0: -8, y0: -8, x1: 56, y1: 64, retiroFrente: 2, retiroFondo: 1.5, retiroLados: 1 };
pt.muebles = [{ id: 'u1', tipo: 'cama2', x: 7, y: 7, rot: 0 }];
const rt = calcular(pt), at = detectarAmbientes(pt, rt), it = calcularInstalaciones(pt, rt, at), ct = calcularCantidades(pt, rt, at, it), prt = presupuesto(ct.items, pt, ct.datos.areaInterior);
assert.equal(ct.datos.areaTerr, 36, 'terraza de 12 × 3 m');
assert.ok(postesTerraza(pt.terrazas[0], pt.muros).length >= 5);
assert.ok(prt.total > pres.total, 'la terraza sube el costo');
const cr = calcularCronograma(pt, rt, it, ct, prt);
assert.ok(cr.totalDias > 20 && cr.totalDias < 200, 'duración razonable: ' + cr.totalDias);
assert.ok(Math.abs(cr.flujo.reduce((a, f) => a + f.monto, 0) - prt.total) < 1, 'el flujo suma el total');
const hojas2 = generarPlanos(pt, rt, at, it, ct, cr);
assert.equal(hojas2[0].codigo, 'A-0'); assert.equal(hojas2[hojas2.length - 1].codigo, 'C-1');
assert.match(exportarIFC(pt, rt, at, ct), /IFCFURNITURE/);
// copiar, pegar, espejo y rotar mantienen los muros válidos
const pe = JSON.parse(JSON.stringify(p));
const todos = ed.todo(pe);
const copia = ed.copiar(pe, todos); const pegado = ed.pegar(pe, copia, [60, 0]);
assert.equal(pe.muros.length, p.muros.length * 2);
ed.espejo(pe, pegado, 'h'); ed.rotar90(pe, pegado);
assert.equal(calcular(pe).avisos.length, 0, 'espejo y rotación no rompen las losetas');
const pl = JSON.parse(readFileSync(new URL('../ejemplos/plantillas.json', import.meta.url)));
for (const t of pl) assert.equal(calcular(t.proyecto).avisos.length, 0, t.id);
console.log(`OK: terraza, lote, cronograma (${cr.totalDias} días), edición múltiple y ${pl.length} plantillas`);

// --- Auditoría: techos en L, revisión técnica, partidas opcionales e instalaciones editables ---
import { calcularCubierta } from '../js/techo.js';
import { revisarProyecto } from '../js/revision.js';
const pL = proyectoVacio();
const W = (id, a, b) => ({ id, a, b, aberturas: [] });
pL.muros.push(W('1', [0, 0], [40, 0]), W('2', [40, 0], [40, 16]), W('3', [16, 16], [40, 16]), W('4', [16, 16], [16, 32]), W('5', [0, 32], [16, 32]), W('6', [0, 0], [0, 32]));
const rL = calcular(pL), aL = detectarAmbientes(pL, rL), cub = calcularCubierta(rL, aL, pL.config);
assert.equal(cub.partes.length, 2, 'casa en L = 2 cuerpos de techo');
assert.ok(cub.limahoya > 0, 'la L lleva limahoya');
assert.equal(cub.areaPlanta, 56);
const rev = revisarProyecto(p, r, amb, inst, cant);
assert.ok(rev.some((x) => x.area === 'Estructura') && rev.some((x) => x.area === 'Arquitectura'));
const po = JSON.parse(JSON.stringify(p));
Object.assign(po.config, { cielo: 'pvc', repello: 1, fosa: 1, utilidad: 12 });
const ao = detectarAmbientes(po, r), io = calcularInstalaciones(po, r, ao), co = calcularCantidades(po, r, ao, io), pro = presupuesto(co.items, po, co.datos.areaInterior);
for (const k of ['cielo_pvc', 'fosa']) assert.ok(co.items.some((i) => i.id === k), 'falta ' + k);
assert.ok(pro.utilidad > 0 && pro.total > pres.total);
// quitar, mover y agregar puntos
const pi = JSON.parse(JSON.stringify(p));
const clave = inst.elec.find((e) => e.tipo === 'toma').clave;
pi.instal = { quitar: [clave], mover: {}, extras: [{ id: 'z', tipo: 'luz', x: 1, y: 1 }, { id: 'w', tipo: 'lavamanos', x: 2, y: 2 }] };
const ii = calcularInstalaciones(pi, r, amb);
assert.equal(ii.resumen.tomas, inst.resumen.tomas - 1);
assert.equal(ii.resumen.luces, inst.resumen.luces + 1);
assert.equal(ii.hidro.length, inst.hidro.length + 1);
console.log(`OK: techo en L (${cub.area.toFixed(1)} m²), ${rev.length} puntos de revisión, partidas opcionales e instalaciones editables`);
// un cuarto "fijado" a mano ya no genera puntos automáticos: solo quedan los propios
{
  const pm = JSON.parse(JSON.stringify(p));
  const cuarto = inst.elec[0].amb;
  const propios = inst.elec.filter((e) => e.amb === cuarto).map((e, k) => ({ id: 'm' + k, tipo: e.tipo, x: e.p[0], y: e.p[1], amb: cuarto }));
  pm.instal = { manual: { [cuarto]: true }, extras: propios.slice(1) };
  const im = calcularInstalaciones(pm, r, amb);
  assert.equal(im.elec.length, inst.elec.length - 1, 'quitar un punto de un cuarto fijado');
  assert.ok(im.elec.filter((e) => e.amb === cuarto).every((e) => e.extra));
  console.log('OK: instalaciones fijadas por cuarto');
}
