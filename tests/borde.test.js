// Casos límite: proyecto en blanco, muros que aún no cierran, datos dañados o ajenos, en los tres sistemas
import assert from 'node:assert/strict';
import { calcular } from '../js/modelo.js';
import { detectarAmbientes } from '../js/ambientes.js';
import { calcularInstalaciones } from '../js/instalaciones.js';
import { calcularCantidades } from '../js/cantidades.js';
import { presupuesto } from '../js/precios.js';
import { calcularCronograma } from '../js/cronograma.js';
import { revisarProyecto } from '../js/revision.js';
import { generarPlanos } from '../js/planos.js';
import { laminaSVG } from '../js/render.js';
import { prepararProyecto, configLimpia } from '../js/preparar.js';
import { CONFIG_INICIAL } from '../js/catalogo.js';
import * as ed from '../js/edicion.js';

const caja = (w, h, x = 0, y = 0) => [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]].map((q, i) => ({ id: `m${x}${y}${i}`, a: [q[0] + x, q[1] + y], b: [q[2] + x, q[3] + y], aberturas: [] }));
const todo = (q) => {
  const p = prepararProyecto(structuredClone(q)), r = calcular(p), a = detectarAmbientes(p, r), i = calcularInstalaciones(p, r, a);
  const c = calcularCantidades(p, r, a, i), b = presupuesto(c.items, p, c.datos.areaInterior), cr = r.caja ? calcularCronograma(p, r, i, c, b) : null;
  const hs = generarPlanos(p, r, a, i, c, cr);
  revisarProyecto(p, r, a, i, c);
  return { p, r, a, i, c, b, cr, hs };
};

const casos = {
  'en blanco': { muros: [] },
  'sin nada': {},
  'solo terraza': { muros: [], terrazas: [{ id: 't', x0: 0, y0: 0, x1: 12, y1: 8 }] },
  'un muro': { muros: caja(16, 12).slice(0, 1) },
  'muros en L': { muros: caja(16, 12).slice(0, 2) },
  'muros en U': { muros: caja(16, 12).slice(0, 3) },
  'un cuarto': { muros: caja(16, 12) },
  'dos casas separadas': { muros: [...caja(16, 12), ...caja(12, 12, 30, 0)] },
  'cuarto diminuto': { muros: caja(2, 2) },
  'separación de perlín 0': { muros: caja(16, 16), config: { sepPerlin: 0, sepVigas: 0, anchoLamina: 0 } },
  'alto de loseta vacío': { muros: caja(16, 16), config: { altoLoseta: '', altoMuro: 'abc' } },
  'números con texto': { muros: caja(16, 16), config: { imprevistos: 'x', pendiente: 'x', alero: null, tipoCambio: 0, cuadrilla: -3, pisoEspesor: NaN } },
  'opciones inventadas': { muros: caja(16, 16), config: { sistema: 'adobe', techoTipo: 'plano', papel: 'A9', fundacion: 7, cielo: null } },
  'listas dañadas': { muros: [null, 5, { a: [0, 0] }, { a: [0, 0], b: ['x', 1] }, ...caja(16, 12)], ambientes: 'no', muebles: [null, { tipo: 'cama2', x: 'a', y: 2 }], terrazas: [{ x0: 1 }], anotaciones: 3, precios: [], lote: 'x' },
};
let n = 0;
for (const [nombre, q] of Object.entries(casos)) for (const sistema of ['loseta', 'bloque', 'colado']) {
  const etiqueta = `${nombre} (${sistema})`;
  let x;
  assert.doesNotThrow(() => { x = todo({ ...q, config: { sistema, ...q.config } }); }, etiqueta);
  assert.ok(Number.isFinite(x.b.total) && x.b.total >= 0, `${etiqueta}: total ${x.b.total}`);
  for (const it of x.c.items) assert.ok(Number.isFinite(it.cant) && it.cant >= 0, `${etiqueta}: cantidad de ${it.id} = ${it.cant}`);
  for (const h of x.hs) { const svg = laminaSVG(x.p, h, 1, x.hs.length); assert.ok(!/NaN|undefined|Infinity/.test(svg), `${etiqueta}: lámina ${h.codigo} con valores inválidos`); }
  n++;
}

// la configuración siempre queda con números válidos y opciones conocidas
{
  const c = configLimpia({ altoMuro: '3.5', sepPerlin: -1, pendiente: 900, tipoCambio: '36.9', repello: false, sistema: 'colado', cliente: 5 });
  assert.equal(c.altoMuro, 3.5); assert.equal(c.sepPerlin, CONFIG_INICIAL.sepPerlin); assert.equal(c.pendiente, 100);
  assert.equal(c.tipoCambio, 36.9); assert.equal(c.repello, 0); assert.equal(c.sistema, 'colado'); assert.equal(c.cliente, '5');
  assert.deepEqual(configLimpia(CONFIG_INICIAL), CONFIG_INICIAL, 'la configuración inicial no se toca');
  assert.throws(() => prepararProyecto(null)); assert.throws(() => prepararProyecto([]));
}
// un archivo ajeno no puede colar HTML por los códigos de los elementos
{
  const malo = '"><img src=x onerror=alert(1)>';
  const p = prepararProyecto({ muros: [{ id: malo, a: [0, 0], b: [8, 0], aberturas: [{ id: malo, tipo: 'puerta', pos: 2, ancho: 4 }, { id: 'a1', tipo: 'hueco', pos: 1, ancho: 2 }] }], muebles: [{ id: malo, tipo: 'cama2', x: 1, y: 1, rot: malo }], terrazas: [{ id: malo, x0: 0, y0: 0, x1: 4, y1: 4 }], lote: { x0: 0, y0: 0, x1: 40, y1: 80, retiroFrente: malo } });
  assert.ok(!JSON.stringify(p).includes('onerror'), 'quedó HTML dentro del proyecto');
  assert.equal(p.muros[0].aberturas.length, 1); assert.equal(p.muebles[0].rot, 0); assert.equal(p.lote.retiroFrente, 0);
}
// pegar dos veces no deja muros encimados
{
  const p = prepararProyecto({ muros: caja(16, 12), muebles: [{ id: 'u1', tipo: 'cama2', x: 4, y: 4 }] });
  const m = ed.multiVacio(); for (const w of p.muros) m.muros.add(w.id); m.muebles.add('u1');
  const copia = ed.copiar(p, m);
  ed.pegar(p, copia); ed.pegar(p, copia); ed.pegar(p, copia);
  const claves = p.muros.map((w) => [w.a, w.b].join());
  assert.equal(p.muros.length, 16); assert.equal(new Set(claves).size, 16, 'hay muros exactamente encimados');
  assert.equal(new Set(p.muebles.map((u) => u.x + ',' + u.y)).size, 4);
  assert.doesNotThrow(() => todo(p));
}
// el espejo voltea también el lado hacia donde abre una puerta fijada a mano
{
  const p = prepararProyecto({ muros: [{ id: 'v', a: [0, 0], b: [0, 12], aberturas: [{ id: 'a', tipo: 'puerta', pos: 2, ancho: 4, abre: 1, bisagra: 0 }] }, { id: 'h', a: [0, 0], b: [16, 0], aberturas: [{ id: 'b', tipo: 'puerta', pos: 2, ancho: 4, abre: 1, bisagra: 0 }] }] });
  const m = ed.multiVacio(); m.muros.add('v'); m.muros.add('h');
  ed.espejo(p, m, 'h');
  const ab = (id) => p.muros.flatMap((w) => w.aberturas).find((a) => a.id === id);
  assert.equal(ab('a').abre, 0, 'muro vertical: cambia de lado'); assert.equal(ab('a').bisagra, 0);
  assert.equal(ab('b').abre, 1, 'muro horizontal: mismo lado'); assert.equal(ab('b').bisagra, 1, 'la bisagra pasa a la otra punta'); assert.equal(ab('b').pos, 10);
  ed.espejo(p, m, 'h');
  assert.deepEqual([ab('a').abre, ab('b').abre, ab('b').bisagra, ab('b').pos], [1, 1, 0, 2], 'dos espejos dejan todo igual');
}
console.log(`borde: ${n} casos límite OK`);
