// Arma la escena 3D de cada modelo en los tres sistemas, sin navegador ni tarjeta gráfica.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import * as modulo from 'node:module';
if (!modulo.register) { console.log('AVISO: la prueba del 3D necesita Node 20.6 o más nuevo'); process.exit(0); }
const raiz = new URL('../vendor/three/', import.meta.url).href;
modulo.register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${raiz}three.module.js', format: 'module', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${raiz}addons/' + s.slice(13), format: 'module', shortCircuit: true };
  return n(s, c);
}
export async function load(u, c, n) { return n(u, u.includes('/vendor/three/') ? { ...c, format: 'module' } : c); }`));
// lienzo de mentira: las texturas solo dibujan en él
const nada = () => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nada()), apply: () => nada(), set: () => true });
const lienzo = () => ({ width: 0, height: 0, style: {}, getContext: () => nada(), addEventListener() {} });
globalThis.document = { createElement: lienzo, createElementNS: lienzo };
const THREE = await import('three');
const { Vista3D } = await import('../js/vista3d.js');
const { migrar, calcular } = await import('../js/modelo.js');
const { CONFIG_INICIAL } = await import('../js/catalogo.js');
const { detectarAmbientes } = await import('../js/ambientes.js');
const { calcularInstalaciones } = await import('../js/instalaciones.js');
const { calcularCantidades } = await import('../js/cantidades.js');
const leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const plantillas = leer('../ejemplos/plantillas.json');
// cada mueble tiene forma propia, dentro de su medida (las sillas y banquetas salen hacia el frente)
const { MUEBLES } = await import('../js/muebles.js'), { partes3D } = await import('../js/muebles3d.js');
for (const [k, m] of Object.entries(MUEBLES)) {
  const p = partes3D(k); assert.ok(p.length >= 2, `${k}: sin forma`);
  for (const q of p) { assert.ok([q.x, q.y, q.z].every(Number.isFinite) && q.y >= 0, k); assert.ok(Math.abs(q.x) + (q.w || 0) / 2 <= m.w / 2 + 0.03, `${k}: se sale de su ancho`); }
}
let escenas = 0;
for (const pl of plantillas) for (const sistema of ['loseta', 'bloque', 'colado']) {
  const proy = migrar(structuredClone(pl.proyecto)); proy.config = { ...CONFIG_INICIAL, ...proy.config, sistema };
  const res = calcular(proy), amb = detectarAmbientes(proy, res), inst = calcularInstalaciones(proy, res, amb);
  const { techo, cubierta, estructura } = calcularCantidades(proy, res, amb, inst).datos;
  for (const modo of ['real', 'piezas']) {
    const v = Object.create(Vista3D.prototype);
    Object.assign(v, { modo, verTecho: true, verMuebles: true, mats: {}, grupo: new THREE.Group(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), controls: { target: new THREE.Vector3(), update() {} }, sol: new THREE.DirectionalLight() });
    v.construir({ res, cfg: proy.config, techo, cubierta, estructura, proy }, true);
    assert.ok(v.grupo.children.length > 40, `${pl.id} ${sistema} ${modo}: escena vacía`);
    const caja = new THREE.Box3().setFromObject(v.grupo);
    assert.ok(Number.isFinite(caja.max.y) && caja.max.y > proy.config.altoMuro, `${pl.id} ${sistema}: sin techo`);
    escenas++;
  }
}
console.log(`OK: ${escenas} escenas 3D armadas`);
process.exit(0);
