import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calcular, proyectoVacio, normalizarMuro, largoMuro, esHorizontal } from '../js/modelo.js';
import * as ed from '../js/edicion.js';
import * as al from '../js/alinear.js';
import { cuartosChicos, acompanar } from '../js/minimos.js';

const casa = () => JSON.parse(readFileSync(new URL('../ejemplos/casa-12x9.json', import.meta.url)));
const W = (id, a, b, aberturas = []) => ({ id, a, b, aberturas });
const clon = (x) => JSON.parse(JSON.stringify(x));
const real = (m, id) => { const n = normalizarMuro(m); return n.a[esHorizontal(n) ? 0 : 1] + n.aberturas.find((x) => x.id === id).pos; };

// Estirar desde el inicio del muro no corre las puertas ni ventanas de su lugar
{
  const p = casa(), v = p.muros.find((m) => m.id === 'm10'), antes = v.aberturas.map((x) => real(v, x.id));
  ed.moverMuro(p.muros, 'm1', -4);
  const d = p.muros.find((m) => m.id === 'm10');
  assert.deepEqual(d.aberturas.map((x) => real(d, x.id)), antes);
  assert.equal(largoMuro(d), 40);
}
// Mover cualquier muro de cualquier plantilla nunca deja huecos, choques ni puntas despegadas
const plantillas = JSON.parse(readFileSync(new URL('../ejemplos/plantillas.json', import.meta.url))).map((t) => t.proyecto);
let n = 0, exactos = 0;
// PARTE=i/n revisa solo una parte de los planos, para repartir el trabajo en varios procesos
const [parte, partes] = (process.env.PARTE || '1/1').split('/').map(Number);
for (const base of [casa(), ...plantillas].filter((_, k) => k % partes === parte - 1)) {
  const chicos0 = cuartosChicos(base).length, ref = al.contarFallas(base.muros), nAb = base.muros.reduce((s, m) => s + m.aberturas.length, 0);
  for (const m of base.muros) for (const d of [-9, -4, -3, -2, -1, 1, 2, 3, 4, 7, 11]) for (const adelante of [false, true]) {
    const p = clon(base), sel = { tipo: 'muro', muro: m.id }, h = esHorizontal(m);
    const dq = al.ajustarMovimiento(p, sel, h ? [0, d] : [d, 0], null, adelante);
    ed.aplicarMovimiento(p, sel, dq); acompanar(base, p); al.alinear(p.muros);
    const r = dq[0] + dq[1];
    n++; if (r === d) exactos++;
    assert.equal(calcular(p).avisos.length, 0, `${base.nombre} ${m.id} ${d} -> ${r}: ${JSON.stringify(calcular(p).avisos)}`);
    assert.ok(al.contarFallas(p.muros) <= ref, `${base.nombre} ${m.id} ${d} -> ${r} despega un muro`);
    assert.ok(cuartosChicos(p).length <= chicos0, `${base.nombre} ${m.id} ${d} -> ${r} deja un cuarto bajo el mínimo`);
    assert.equal(p.muros.reduce((s, x) => s + x.aberturas.length, 0), nAb, `${base.nombre} ${m.id} ${d} perdió una abertura`);
  }
}
// Cambiar el largo arrastra lo que está unido a la punta
{
  const p = casa(), L = al.ajustarLargo(p.muros, 'm1', 53);
  ed.cambiarLargo(p.muros, 'm1', L); al.alinear(p.muros);
  assert.equal(calcular(p).avisos.length, 0); assert.equal(al.contarFallas(p.muros), al.contarFallas(casa().muros));
  assert.equal(largoMuro(p.muros.find((m) => m.id === 'm4')), L, 'el muro de enfrente también crece');
}
// Mover un grupo estira los muros que quedaron fuera de la selección
{
  const p = casa(), multi = ed.multiVacio(); multi.muros.add('m14').add('m4');
  const dq = al.ajustarMovimiento(p, { tipo: 'multi' }, [5, 1], multi);
  assert.equal(dq[1], 0);
  ed.aplicarMovimiento(p, { tipo: 'multi' }, dq, multi); al.alinear(p.muros);
  assert.equal(calcular(p).avisos.length, 0);
  assert.ok(al.contarFallas(p.muros) <= al.contarFallas(casa().muros));
}
// Un muro partido en dos: al mover una mitad se cierra el escalón
{
  const ms = [W('1', [0, 0], [16, 0]), W('2', [16, 0], [32, 0]), W('3', [0, 0], [0, 16]), W('4', [32, 0], [32, 16]), W('5', [0, 16], [32, 16])];
  ed.moverMuro(ms, '2', -4);
  assert.equal(al.contarFallas(ms), 0);
}
// Dibujar: nada de 0.25 m, ni pedazos sueltos junto a otra columna
{
  const v = proyectoVacio(); v.muros.push(W('1', [0, 0], [20, 0]), W('2', [8, 0], [8, 12]));
  assert.deepEqual(al.ajustarTrazo(v.muros, [0, 12], [1, 12]), [2, 12]);
  assert.deepEqual(al.ajustarTrazo(v.muros, [0, 12], [7, 12]), [8, 12], 'se pega al muro que estaba a 0.25 m');
  const c = al.ajustarRectangulo(v.muros, [0, 0], [9, 12]);
  ed.agregarRectangulo(v.muros, [0, 0], c); al.alinear(v.muros);
  assert.equal(calcular(v).avisos.length, 0);
}
// La abertura que se toca manda: se corren las otras
{
  const ms = [W('1', [0, 0], [16, 0], [{ id: 'a', tipo: 'puerta', pos: 2, ancho: 4 }, { id: 'b', tipo: 'ventana', pos: 7, ancho: 6 }])];
  al.alinear(ms, 'b');
  assert.equal(ms[0].aberturas[1].pos, 7); assert.notEqual(ms[0].aberturas[0].pos, 2);
}
console.log(`OK: alineación con losetas (${n} movimientos de muros sin huecos, ${exactos} en la medida exacta pedida)`);
