// El techo se arma completo en los planos (4 aguas, L y U) y las tuberías van en una red, no una por aparato
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcular } from '../js/modelo.js';
import { detectarAmbientes } from '../js/ambientes.js';
import { calcularInstalaciones } from '../js/instalaciones.js';
import { calcularCantidades } from '../js/cantidades.js';
import { generarPlanos } from '../js/planos.js';
import { laminaSVG } from '../js/render.js';
import { medidasLamina } from '../js/dibujo.js';

const cat = JSON.parse(readFileSync(new URL('../ejemplos/plantillas.json', import.meta.url)));
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segs = (t) => t.pts.slice(1).map((b, i) => [t.pts[i], b]);
const enSeg = (p, [a, b]) => { const L = d(a, b); if (!L) return d(p, a) < 0.02; const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L ** 2)); return d(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]) < 0.02; };
// metros en que dos tubos corren uno encima del otro
const encima = (s, q) => { let t = 0; const n = Math.ceil(d(...s) / 0.05); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, p = [s[0][0] + (s[1][0] - s[0][0]) * k, s[0][1] + (s[1][1] - s[0][1]) * k], u = Math.abs((s[1][0] - s[0][0]) * (q[1][0] - q[0][0]) + (s[1][1] - s[0][1]) * (q[1][1] - q[0][1])) / (d(...s) * d(...q) || 1); if (u > 0.99 && enSeg(p, q)) t += d(...s) / n; } return t; };

const [parte, de_] = (process.env.PARTE || '1/1').split('/').map(Number); let n = 0, claro = 0;
for (const { id, proyecto } of cat.filter((_, k) => k % de_ === parte - 1)) for (const techoTipo of ['dos aguas', 'cuatro aguas', 'una agua']) for (const fosa of [0, 1]) {
  const p = { ...proyecto, config: { ...proyecto.config, techoTipo, fosa } }, r = calcular(p), a = detectarAmbientes(p, r), i = calcularInstalaciones(p, r, a), c = calcularCantidades(p, r, a, i), de = `${id} ${techoTipo}`; n++;
  // ---- Techo ----
  const cub = c.datos.cubierta, A = cub.armado, hojas = generarPlanos(p, r, a, i, c);
  for (const l of [A.perlines, [...A.vigas, ...A.medias]]) assert.ok(l.length > 2, `${de}: techo sin armar`);
  for (const q of [...A.quiebres, ...A.perlines, ...A.medias, ...A.vigas]) assert.ok([...q.a, ...q.b, q.largo].every(Number.isFinite) && q.largo > 0.1, `${de}: pieza de techo sin medida`);
  for (const papel of fosa ? ['carta'] : ['tabloide']) for (const h of papel === p.config.papel ? hojas : generarPlanos({ ...p, config: { ...p.config, papel } }, r, a, i, c)) {
    const svg = laminaSVG({ ...p, config: { ...p.config, papel } }, h, 1, 15), b = h.bbox(), m = medidasLamina(papel); assert.ok(!/NaN|undefined|Infinity/.test(svg), `${de} ${h.codigo}: valor malo en la lámina`);
    assert.ok((b.x1 - b.x0) / h.u <= m.w + 0.01 && (b.y1 - b.y0) / h.u <= m.h + 0.01, `${de} ${h.codigo}: no cabe en ${papel}`);
  }
  if (techoTipo === 'cuatro aguas') {
    assert.ok(A.limatesas.length >= 4 && A.medias.length >= 2, `${de}: faltan limatesas o medias vigas`);
    const t = cub.principal, m = t.luzMuros / 2; for (const v of t.vigas) assert.ok(v.s >= m - 0.01 && v.s <= t.largoMuros - m + 0.01, `${de}: viga completa en la punta del techo`);
  } else assert.equal(A.limatesas.length, 0, de);
  if (cub.partes.length > 1) assert.ok(A.limahoyas.length, `${de}: faltan limahoyas`);
  // los perlines cubren todo el techo: su largo por la separación da más o menos el área
  const k = A.mPerlin * p.config.sepPerlin / cub.area; assert.ok(k > 0.9 && k < 1.6, `${de}: perlines ${k.toFixed(2)}`);
  // ningún perlín queda con un claro mayor que la separación de vigas (se mira el faldón: en cada fila, distancia entre apoyos)
  const apoyos = [...A.vigas, ...A.medias, ...A.quiebres.filter((q) => q.clase !== 'cumbrera')];
  for (const q of A.perlines) {
    const e = Math.abs(q.b[0] - q.a[0]) > 1e-6 ? 0 : 1, f = q.a[1 - e], [u, v] = [q.a[e], q.b[e]].sort((x, y) => x - y);
    const en = apoyos.flatMap((s) => { const [x, y] = [s.a[1 - e], s.b[1 - e]]; if (Math.min(x, y) > f + 0.05 || Math.max(x, y) < f - 0.05 || Math.abs(x - y) < 1e-6) return []; return [s.a[e] + (s.b[e] - s.a[e]) * (f - x) / (y - x)]; }).filter((x) => x > u - 0.05 && x < v + 0.05);
    const l = [u, ...en, v].sort((x, y) => x - y), max = Math.max(...l.slice(1).map((x, i) => x - l[i]));
    claro = Math.max(claro, max); assert.ok(max <= Number(p.config.sepVigas) + 0.75, `${de}: perlín con claro de ${max.toFixed(2)} m en ${JSON.stringify([q.a, q.b])}`);
  }
  // plano, lista de piezas y presupuesto dicen lo mismo
  const e4 = hojas.find((h) => h.codigo === 'E-4'), kg = cub.piezas.filter((x) => x.mat === 'perlin6').reduce((s, x) => s + x.metros, 0);
  assert.equal(e4.tabla.filas.length, cub.piezas.length); assert.ok(!kg || c.items.some((x) => x.id === 'perlin6'));
  if (techoTipo !== 'una agua') assert.ok(hojas.find((h) => h.codigo === 'A-4').prims.filter((x) => String(x.s).startsWith('P =')).length >= (techoTipo === 'cuatro aguas' ? 4 : 2), `${de}: faldón sin pendiente`);
  // ---- Tuberías ----
  const agua = i.tuberias.filter((t) => t.tipo.startsWith('agua')), neg = i.tuberias.filter((t) => t.tipo.startsWith('negras'));
  assert.equal(agua.filter((t) => t.tipo === 'agua34').length, 1, `${de}: debe haber una sola tubería principal`);
  for (const [red, nombre] of [[agua, 'agua'], [neg, 'drenaje']]) {
    const S = red.flatMap((t, j) => segs(t).map((s) => ({ s, j })));
    for (const h of i.hidro) assert.ok(S.some(({ s }) => enSeg(h.p, s)), `${de}: ${h.nombre} sin ${nombre}`);
    // toda la red está conectada
    const vistos = new Set([0]), cola = [0];
    while (cola.length) { const x = cola.pop(); red.forEach((t, j) => { if (!vistos.has(j) && (segs(red[x]).some((s) => t.pts.some((q) => enSeg(q, s))) || segs(t).some((s) => red[x].pts.some((q) => enSeg(q, s))))) { vistos.add(j); cola.push(j); } }); }
    assert.equal(vistos.size, red.length, `${de}: ${nombre} con tubos sueltos`);
    for (let x = 0; x < S.length; x++) for (let y = x + 1; y < S.length; y++) if (S[x].j !== S[y].j) assert.ok(encima(S[x].s, S[y].s) < 0.3, `${de}: dos tubos de ${nombre} por el mismo lugar`);
  }
  // por el frente no entra un tubo por aparato
  const y = r.caja.maxY * 0.25 - 0.02; assert.ok(agua.flatMap(segs).filter(([u, v]) => (u[1] - y) * (v[1] - y) < 0).length <= 1, `${de}: varias tuberías paralelas desde el medidor`);
  for (const t of neg.filter((x) => x.colector)) assert.ok(d(t.pts[0], t.pts[1]) <= 14.01, `${de}: más de 14 m sin caja`);
  assert.ok(i.cajas.filter((x) => x.final).length === 1 && i.cajas.every((x) => x.n && x.prof >= 0.35));
}
console.log(`OK: techo armado y redes de agua y drenaje en ${n} combinaciones; claro máximo de perlín ${claro.toFixed(2)} m`);
