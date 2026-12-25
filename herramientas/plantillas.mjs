// Genera el catálogo de modelos (ejemplos/plantillas.json).
// Cada modelo se describe por sus cuartos; el programa pone muros, puertas, ventanas y muebles,
// y NO se publica si tiene un hueco sin loseta, un cuarto bajo el mínimo o un error en la revisión técnica.
import { writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { calcular, normalizarMuro, esHorizontal } from '../js/modelo.js';
import { detectarAmbientes, tipoAmbiente } from '../js/ambientes.js';
import { calcularInstalaciones } from '../js/instalaciones.js';
import { calcularCantidades } from '../js/cantidades.js';
import { revisarProyecto } from '../js/revision.js';
import { CONFIG_INICIAL } from '../js/catalogo.js';
import { amueblar } from '../js/amueblar.js';
import { alinear, contarFallas } from '../js/alinear.js';
import { cajaMueble } from '../js/puertas.js';
import { cuartosChicos } from '../js/minimos.js';

// Medidas en q (1 q = 0.25 m), y crece hacia el frente. '*' = parte del espacio abierto (sin muros entre ellos).
// v: ventanas puestas a mano [x0, y0, x1, y1]; las demás se calculan.
// Puertas: 'A|B' o 'A|B>' (hacia el final del muro). 'fuera' = exterior.
const Z = (nombre, x0, y0, x1, y1) => ({ nombre: nombre.replace('*', ''), abierto: nombre.endsWith('*'), x0, y0, x1, y1 });
const MODELOS = [
  { id: 'c50', nombre: 'Jocote', nota: 'Compacta: dos dormitorios con baño al centro y cocina con ventana', z: [
    Z('Hab. principal', 0, 0, 14, 12), Z('Habitación 2', 0, 12, 14, 25), Z('Baño', 14, 0, 20, 8), Z('Pasillo*', 14, 8, 20, 16),
    Z('Cocina*', 20, 0, 33, 9), Z('Comedor*', 20, 9, 33, 16), Z('Sala*', 14, 16, 33, 25)],
    p: ['Hab. principal|Pasillo', 'Habitación 2|Pasillo', 'Baño|Pasillo', 'fuera|Sala', 'fuera|Cocina>'], t: [['Porche', 14, 25, 33, 32]] },
  { id: 'c60', nombre: 'Marañón', nota: 'Dos dormitorios amplios y cuarto de lavado junto a la cocina', z: [
    Z('Hab. principal', 0, 0, 14, 12), Z('Habitación 2', 0, 12, 14, 26), Z('Baño', 14, 0, 20, 8), Z('Pasillo*', 14, 8, 20, 16),
    Z('Cocina*', 20, 0, 33, 9), Z('Lavado', 33, 0, 40, 9), Z('Comedor*', 20, 9, 40, 17), Z('Sala*', 14, 16, 40, 26)],
    p: ['Hab. principal|Pasillo', 'Habitación 2|Pasillo', 'Baño|Pasillo', 'Lavado|Comedor', 'fuera|Lavado>', 'fuera|Sala'], t: [['Porche', 14, 26, 30, 33]] },
  { id: 'c65', nombre: 'Guayaba', nota: 'Tres dormitorios de 3 × 3 m y un baño al pasillo, en 73 m²', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Baño', 24, 0, 30, 12), Z('Cocina*', 30, 0, 42, 11),
    Z('Pasillo*', 0, 12, 30, 16), Z('Hab. principal', 0, 16, 14, 28), Z('Comedor*', 30, 11, 42, 21), Z('Sala*', 14, 16, 42, 28)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'fuera|Sala', 'fuera|Cocina>'], t: [['Porche', 14, 28, 30, 35]] },
  { id: 'c77', nombre: 'Tamarindo', nota: 'Principal con baño propio, baño compartido y cuarto de lavado', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Baño', 24, 0, 30, 12), Z('Cocina*', 30, 0, 40, 11), Z('Lavado', 40, 0, 47, 11),
    Z('Pasillo*', 0, 12, 30, 16), Z('Hab. principal', 0, 16, 14, 28), Z('Baño principal', 14, 16, 20, 28), Z('Comedor*', 30, 11, 47, 19), Z('Sala*', 20, 16, 47, 28)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Baño principal', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 20, 28, 38, 35]], v: [[22, 28, 26, 28]] },
  { id: 'c79', nombre: 'Malinche', nota: 'Para lotes angostos: solo 7 m de frente', z: [
    Z('Habitación 2', 0, 0, 12, 13), Z('Habitación 3', 0, 13, 12, 26), Z('Pasillo*', 12, 0, 16, 26), Z('Hab. principal', 16, 0, 28, 14),
    Z('Baño principal', 16, 14, 28, 20), Z('Baño', 16, 20, 28, 26), Z('Cocina*', 14, 26, 28, 36), Z('Comedor*', 0, 26, 14, 36), Z('Sala*', 0, 36, 28, 47)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Hab. principal|Pasillo', 'Hab. principal|Baño principal>', 'Baño|Pasillo', 'fuera|Pasillo', 'fuera|Sala'], t: [['Porche', 0, 47, 28, 55], ['Lavado y patio', 12, -8, 28, 0]] },
  { id: 'c92', nombre: 'Madroño', nota: 'Principal con vestidor y baño, sala y comedor amplios', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Baño', 24, 0, 30, 12), Z('Cocina*', 30, 0, 40, 12), Z('Lavado', 40, 0, 46, 12),
    Z('Pasillo*', 0, 12, 30, 16), Z('Hab. principal', 0, 16, 15, 32), Z('Vestidor', 15, 16, 21, 22), Z('Baño principal', 15, 22, 21, 32), Z('Comedor*', 30, 12, 46, 22), Z('Sala*', 21, 16, 46, 32)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala>'], t: [['Porche', 21, 32, 46, 40]] },
  { id: 'c94', nombre: 'Laurel', nota: 'Cuatro dormitorios y dos baños en menos de 100 m²', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Baño', 24, 0, 30, 12), Z('Cocina*', 30, 0, 43, 11), Z('Lavado', 43, 0, 50, 11),
    Z('Pasillo*', 0, 12, 32, 16), Z('Hab. principal', 0, 16, 14, 31), Z('Baño principal', 14, 16, 20, 31), Z('Habitación 4', 20, 16, 32, 31), Z('Comedor*', 30, 11, 50, 20), Z('Sala*', 32, 18, 50, 31)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Baño principal', 'Habitación 4|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 32, 31, 50, 39]] },
  { id: 'c114', nombre: 'Guanacaste', nota: 'Tres dormitorios, estudio y sala de TV aparte', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Estudio', 24, 0, 35, 12), Z('Baño', 35, 0, 41, 12), Z('Cocina*', 41, 0, 53, 12), Z('Lavado', 53, 0, 60, 12),
    Z('Pasillo*', 0, 12, 41, 16), Z('Hab. principal', 0, 16, 14, 32), Z('Vestidor', 14, 16, 20, 22), Z('Baño principal', 14, 22, 20, 32), Z('Sala de TV', 20, 16, 34, 32), Z('Comedor*', 41, 12, 60, 22), Z('Sala*', 34, 16, 60, 32)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Estudio|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Sala de TV|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 34, 32, 52, 40]] },
  { id: 'c116', nombre: 'Cedro', nota: 'Cuatro dormitorios con área social de más de 40 m²', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Habitación 3', 12, 0, 24, 12), Z('Habitación 4', 24, 0, 36, 12), Z('Baño', 36, 0, 42, 12), Z('Cocina*', 42, 0, 52, 12), Z('Lavado', 52, 0, 59, 12),
    Z('Pasillo*', 0, 12, 42, 16), Z('Hab. principal', 0, 16, 16, 32), Z('Vestidor', 16, 16, 22, 22), Z('Baño principal', 16, 22, 22, 32), Z('Comedor*', 42, 12, 59, 32), Z('Sala*', 22, 16, 42, 32)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 22, 32, 42, 41]], v: [[47, 32, 53, 32]] },
  { id: 'c128', nombre: 'Caoba', nota: 'Baño compartido entre dos dormitorios, más baño de visitas', z: [
    Z('Habitación 2', 0, 0, 12, 12), Z('Baño compartido', 12, 0, 18, 12), Z('Habitación 3', 18, 0, 30, 12), Z('Habitación 4', 30, 0, 42, 12), Z('Baño', 42, 0, 48, 12), Z('Cocina*', 48, 0, 58, 12), Z('Lavado', 58, 0, 65, 12),
    Z('Pasillo*', 0, 12, 48, 16), Z('Hab. principal', 0, 16, 16, 32), Z('Vestidor', 16, 16, 22, 22), Z('Baño principal', 16, 22, 22, 32), Z('Comedor*', 46, 12, 65, 32), Z('Sala*', 22, 16, 46, 32)],
    p: ['Habitación 2|Pasillo>', 'Habitación 2|Baño compartido>', 'Habitación 3|Baño compartido>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 26, 32, 46, 41]], v: [[52, 32, 58, 32]] },
  { id: 'c144', nombre: 'Pochote', nota: 'Cuatro dormitorios, estudio y cochera techada', z: [
    Z('Habitación 2', 0, 0, 13, 13), Z('Habitación 3', 13, 0, 26, 13), Z('Habitación 4', 26, 0, 39, 13), Z('Baño', 39, 0, 45, 13), Z('Cocina*', 45, 0, 58, 13), Z('Lavado', 58, 0, 64, 13),
    Z('Pasillo*', 0, 13, 45, 17), Z('Hab. principal', 0, 17, 17, 36), Z('Vestidor', 17, 17, 24, 24), Z('Baño principal', 17, 24, 24, 36), Z('Estudio', 24, 17, 36, 36), Z('Comedor*', 45, 13, 64, 24), Z('Sala*', 36, 17, 64, 36)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Estudio|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 36, 36, 56, 45], ['Cochera', 64, 14, 76, 36]] },
  { id: 'c145', nombre: 'Ceibo', nota: 'En U alrededor de un patio: cuatro dormitorios y estudio con luz natural', z: [
    Z('Habitación 2', 0, 0, 13, 13), Z('Habitación 3', 0, 13, 13, 26), Z('Baño', 0, 26, 13, 32), Z('Baño principal', 0, 32, 13, 38), Z('Pasillo*', 13, 0, 17, 38), Z('Hab. principal', 0, 38, 17, 52),
    Z('Sala*', 17, 0, 36, 16), Z('Comedor*', 36, 0, 51, 16), Z('Cocina*', 51, 0, 68, 12), Z('Pasillo 2*', 51, 12, 55, 37), Z('Lavado', 55, 12, 68, 18), Z('Baño 3', 55, 18, 68, 24), Z('Habitación 4', 55, 24, 68, 37), Z('Estudio', 51, 37, 68, 52)],
    p: ['Habitación 2|Pasillo>', 'Habitación 3|Pasillo', 'Baño|Pasillo', 'Hab. principal|Baño principal', 'Hab. principal|Pasillo', 'Lavado|Pasillo 2', 'fuera|Lavado', 'Baño 3|Pasillo 2', 'Habitación 4|Pasillo 2', 'Estudio|Pasillo 2', 'S:Sala|fuera', 'fuera|Cocina'], t: [['Terraza del patio', 17, 16, 51, 27]],
    v: [[40, 16, 47, 16], [17, 29, 17, 35], [17, 42, 17, 48], [51, 28, 51, 34], [51, 41, 51, 47]] },
  { id: 'c153', nombre: 'Genízaro', nota: 'Cinco dormitorios para familia grande, tres baños y cochera', z: [
    Z('Habitación 2', 0, 0, 12, 13), Z('Baño compartido', 12, 0, 18, 13), Z('Habitación 3', 18, 0, 30, 13), Z('Habitación 4', 30, 0, 42, 13), Z('Baño', 42, 0, 48, 13), Z('Cocina*', 48, 0, 61, 13), Z('Lavado', 61, 0, 68, 13),
    Z('Pasillo*', 0, 13, 48, 17), Z('Hab. principal', 0, 17, 16, 36), Z('Vestidor', 16, 17, 23, 24), Z('Baño principal', 16, 24, 23, 36), Z('Habitación 5', 23, 17, 35, 36), Z('Comedor*', 48, 13, 68, 24), Z('Sala*', 35, 17, 68, 36)],
    p: ['Habitación 2|Pasillo>', 'Habitación 2|Baño compartido>', 'Habitación 3|Baño compartido>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Habitación 5|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 35, 36, 56, 45], ['Cochera', 68, 14, 80, 36]] },
  { id: 'c155', nombre: 'Almendro', nota: 'En L, con cuatro dormitorios, estudio y terraza protegida', z: [
    Z('Habitación 2', 0, 0, 12, 13), Z('Baño compartido', 12, 0, 18, 13), Z('Habitación 3', 18, 0, 30, 13), Z('Habitación 4', 30, 0, 42, 13), Z('Baño', 42, 0, 48, 13), Z('Cocina*', 48, 0, 58, 13), Z('Lavado', 58, 0, 65, 13),
    Z('Pasillo*', 0, 13, 48, 17), Z('Hab. principal', 0, 17, 16, 32), Z('Vestidor', 16, 17, 22, 23), Z('Baño principal', 16, 23, 22, 32), Z('Estudio', 22, 17, 34, 32), Z('Comedor*', 41, 13, 65, 32), Z('Sala*', 41, 32, 65, 50), Z('Recibidor*', 34, 17, 41, 32)],
    p: ['Habitación 2|Pasillo>', 'Habitación 2|Baño compartido>', 'Habitación 3|Baño compartido>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Estudio|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Recibidor'], t: [['Terraza', 22, 32, 41, 46]], v: [[41, 36, 41, 42]] },
  { id: 'c180', nombre: 'Roble', nota: 'Cuatro dormitorios grandes, estudio, vestidor y cochera', z: [
    Z('Habitación 2', 0, 0, 14, 14), Z('Baño compartido', 14, 0, 20, 14), Z('Habitación 3', 20, 0, 34, 14), Z('Habitación 4', 34, 0, 48, 14), Z('Baño', 48, 0, 54, 14), Z('Cocina*', 54, 0, 66, 14), Z('Lavado', 66, 0, 72, 14),
    Z('Pasillo*', 0, 14, 54, 18), Z('Hab. principal', 0, 18, 18, 40), Z('Vestidor', 18, 18, 26, 28), Z('Baño principal', 18, 28, 26, 40), Z('Estudio', 26, 18, 40, 40), Z('Comedor*', 54, 14, 72, 27), Z('Sala*', 40, 18, 72, 40)],
    p: ['Habitación 2|Pasillo>', 'Habitación 2|Baño compartido>', 'Habitación 3|Baño compartido>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Baño|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Estudio|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 40, 40, 62, 50], ['Cochera', 72, 18, 84, 40]] },
  { id: 'c200', nombre: 'Ceiba', nota: 'La más completa: cinco dormitorios, cuatro baños, estudio y cochera', z: [
    Z('Habitación 2', 0, 0, 14, 14), Z('Baño compartido', 14, 0, 20, 14), Z('Habitación 3', 20, 0, 34, 14), Z('Habitación 4', 34, 0, 48, 14), Z('Baño 4', 48, 0, 54, 14), Z('Baño visitas', 54, 0, 60, 14), Z('Cocina*', 60, 0, 73, 14), Z('Lavado', 73, 0, 80, 14),
    Z('Pasillo*', 0, 14, 60, 18), Z('Hab. principal', 0, 18, 20, 40), Z('Vestidor', 20, 18, 28, 28), Z('Baño principal', 20, 28, 28, 40), Z('Habitación 5', 28, 18, 42, 40), Z('Estudio', 42, 18, 54, 40), Z('Comedor*', 60, 14, 80, 27), Z('Sala*', 54, 18, 80, 40)],
    p: ['Habitación 2|Pasillo>', 'Habitación 2|Baño compartido>', 'Habitación 3|Baño compartido>', 'Habitación 3|Pasillo', 'Habitación 4|Pasillo', 'Habitación 4|Baño 4>', 'Baño visitas|Pasillo', 'Hab. principal|Pasillo>', 'Hab. principal|Vestidor', 'Hab. principal|Baño principal', 'Habitación 5|Pasillo', 'Estudio|Pasillo', 'Lavado|Comedor', 'fuera|Lavado', 'fuera|Sala'], t: [['Porche', 54, 40, 76, 50], ['Cochera', 80, 18, 92, 40]] },
];

const falla = (m, msg) => { throw Object.assign(new Error(`${m.id} ${m.nombre}: ${msg}`), { puntos: m.puntos || 100 }); };

// `variante[i]`: qué posición posible usa la puerta i (sin valor = la preferida)
function construir(mod, variante = {}, opciones = []) {
  let n = 1; const id = (p) => p + (n++);
  const maxX = Math.max(...mod.z.map((r) => r.x1)), maxY = Math.max(...mod.z.map((r) => r.y1));
  // la última zona que cubre una celda manda (permite describir sala y comedor traslapados)
  const zona = (x, y) => { let r = null; for (const z of mod.z) if (x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1 && (!r || !r.abierto || z.abierto)) r = r && r.abierto && z.abierto ? r : z; return r; };
  const g = (z) => (z ? (z.abierto ? 'abierto' : z.nombre) : null);
  // aristas de muro: h[x,y] = arriba de la celda; v[x,y] = a la izquierda
  const muro = { h: (x, y) => g(zona(x, y)) !== g(zona(x, y - 1)), v: (x, y) => g(zona(x, y)) !== g(zona(x - 1, y)) };
  const muros = [];
  for (let y = 0; y <= maxY; y++) for (let x = 0; x < maxX; x++) if (muro.h(x, y)) { const a = x; while (x < maxX && muro.h(x, y)) x++; muros.push({ id: id('m'), a: [a, y], b: [x, y], aberturas: [] }); }
  for (let x = 0; x <= maxX; x++) for (let y = 0; y < maxY; y++) if (muro.v(x, y)) { const a = y; while (y < maxY && muro.v(x, y)) y++; muros.push({ id: id('m'), a: [x, a], b: [x, y], aberturas: [] }); }
  const toca = (m, x, y) => x >= m.a[0] && x <= m.b[0] && y >= m.a[1] && y <= m.b[1];
  const eje = (m) => (esHorizontal(m) ? 0 : 1);
  const nudos = (m) => { const i = eje(m), s = new Set([m.a[i], m.b[i]]); for (const o of muros) if (eje(o) !== i && ((o.a[1 - i] <= m.a[1 - i] && o.b[1 - i] >= m.a[1 - i])) && o.a[i] >= m.a[i] && o.a[i] <= m.b[i]) s.add(o.a[i]); return [...s].sort((a, b) => a - b); };
  // Tramos de más de 6 m: contrafuerte corto, de preferencia donde cambia el ambiente
  for (const m of [...muros]) {
    const i = eje(m), ns = nudos(m), c = m.a[1 - i];
    const cab = (t) => { const p = (s) => (i ? zona(c + (s < 0 ? -1 : 0), t) : zona(t, c + (s < 0 ? -1 : 0))); return [-1, 1].find((s) => p(s)?.abierto); };
    const lim = mod.z.filter((z) => z.abierto).flatMap((z) => (i ? [z.y0, z.y1] : [z.x0, z.x1]));
    for (let k = 1; k < ns.length; k++) {
      let a = ns[k - 1]; const b = ns[k];
      for (let n = Math.ceil((b - a) / 24); n > 1; n--) {
        const ideal = a + (b - a) / n, cands = [];
        for (let t = a + 6; t <= b - 6; t++) if (t - a <= 24 && b - t <= 24 * (n - 1) && cab(t)) cands.push(t);
        cands.sort((u, v) => (lim.includes(v) - lim.includes(u)) || Math.abs(u - ideal) - Math.abs(v - ideal));
        if (!cands.length) break;
        const t = cands[0], s = cab(t);
        muros.push(normalizarMuro({ id: id('m'), a: i ? [c, t] : [t, c], b: i ? [c + 3 * s, t] : [t, c + 3 * s], aberturas: [] }));
        a = t;
      }
    }
  }
  // Tramo más largo de muro entre dos zonas, sin columnas intermedias
  const lados = (m, t) => { const c = m.a[eje(m) ? 0 : 1]; return eje(m) ? [zona(c - 1, t), zona(c, t)] : [zona(t, c - 1), zona(t, c)]; };
  const tramos = (fa, fb) => {
    const out = [];
    for (const m of muros) {
      const ns = nudos(m), i = eje(m); let ini = null;
      for (let t = m.a[i]; t <= m.b[i]; t++) {
        const ok = t < m.b[i] && (([p, q]) => (fa(p) && fb(q)) || (fa(q) && fb(p)))(lados(m, t));
        if (ini !== null && (!ok || ns.includes(t))) { out.push({ m, a: ini, b: t }); ini = null; }
        if (ok && ini === null) ini = t;
      }
    }
    return out.sort((u, v) => (v.b - v.a) - (u.b - u.a));
  };
  const es = (nom) => (z) => (nom === 'fuera' ? !z : z?.nombre === nom);
  const conexiones = [];
  for (const [nd, d0] of mod.p.entries()) {
    const fin = d0.endsWith('>'), [A, B] = d0.replace('>', '').replace('S:', '').split('|');
    const ext = A === 'fuera' || B === 'fuera';
    let cs = tramos(es(A), es(B)).filter((t) => t.b - t.a >= 3);
    // la entrada principal va al frente de la casa (abajo)
    if (ext && [A, B].some((x) => ['Sala', 'Recibidor'].includes(x))) cs = cs.filter((t) => eje(t.m) === 0 && !lados(t.m, t.a)[1]);
    if (ext && [A, B].includes('Cocina')) cs = cs.filter((t) => eje(t.m) === 1);
    if (ext && [A, B].includes('Lavado')) cs = cs.filter((t) => eje(t.m) === 1).concat(cs.filter((t) => eje(t.m) === 0));
    const principal = ext && [A, B].some((x) => ['Sala', 'Recibidor'].includes(x));
    if (!cs.length) falla(mod, 'no hay muro para la puerta ' + d0);
    const lugares = [];
    for (const t of cs) {
      // la entrada principal lleva vano de 1.25 m (hoja de 1.00 m); las demás, de 1.00 m
      const i = eje(t.m), L = t.b - t.a, w = principal && (L === 5 || L >= 7) ? 5 : L >= 4 && L !== 5 ? 4 : L === 5 ? 5 : L, sep = L - w >= 4 ? 2 : 0, pref = fin ? t.b - w - sep : t.a + sep;
      const usado = (p) => t.m.aberturas.some((a) => p < a.pos + a.ancho + t.m.a[i] && p + w > a.pos + t.m.a[i]);
      const ps = []; for (let p = t.a; p <= t.b - w; p++) if (p - t.a !== 1 && t.b - w - p !== 1 && !usado(p)) ps.push(p);
      ps.sort((u, v) => Math.abs(u - pref) - Math.abs(v - pref));
      for (const p of ps) lugares.push({ m: t.m, pos: p - t.m.a[i], ancho: w });
    }
    opciones[nd] = lugares.length;
    const l = lugares[Math.min(variante[nd] || 0, lugares.length - 1)]; if (!l) falla(mod, 'no cabe la puerta ' + d0);
    l.m.aberturas.push({ id: id('a'), tipo: 'puerta', pos: l.pos, ancho: l.ancho });
    conexiones.push([A, B]);
  }
  for (const [x0, y0, x1, y1] of mod.v || []) {
    const m = muros.find((w) => esHorizontal(w) === (y0 === y1) && toca(w, x0, y0) && toca(w, x1, y1)); if (!m) falla(mod, 'no hay muro para la ventana ' + [x0, y0]);
    m.aberturas.push({ id: id('a'), tipo: 'ventana', pos: x0 - m.a[0] + y0 - m.a[1], ancho: x1 - x0 + y1 - y0 });
  }
  // Ventanas: 1/8 del piso o más; en baños una alta y pequeña
  for (const z of mod.z) {
    const t = tipoAmbiente(z.nombre);
    if (!['habitacion', 'sala', 'comedor', 'cocina', 'estudio', 'bano'].includes(t)) continue;
    let falta = t === 'bano' ? 2 : Math.ceil((z.x1 - z.x0) * (z.y1 - z.y0) / 16 / 2 * (z.abierto ? 1.35 : 1));
    if (t === 'cocina') falta = Math.max(falta, 6);
    let veces = 0;
    for (const s of tramos((x) => x === z, (x) => !x)) {
      if (falta <= 0 || (t === 'bano' && veces)) break;
      const i = eje(s.m), ocup = s.m.aberturas.map((a) => [a.pos + s.m.a[i], a.pos + a.ancho + s.m.a[i]]).filter(([a, b]) => b > s.a && a < s.b).sort((a, b) => a[0] - b[0]);
      let c = s.a; const libres = [];
      for (const [a, b] of [...ocup, [s.b, s.b]]) { if (a - c >= 6) libres.push([c, a]); c = b; }
      for (const [a, b] of libres.sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))) {
        if (falta <= 0) break;
        const L = b - a, k = Math.max(1, Math.min(Math.ceil(falta / Math.min(8, L - 4)), Math.max(1, Math.floor((L - 1) / 5))));
        let w = t === 'bano' ? 2 : Math.min(8, Math.max(4, Math.ceil(falta / k)), k > 1 ? Math.floor((L - 2) / k) : L - 4); if (w < 2) continue;
        for (let j = 0; j < k; j++) s.m.aberturas.push({ id: id('a'), tipo: 'ventana', pos: Math.round(a + L * (j + 0.5) / k - w / 2) - s.m.a[i], ancho: w });
        falta -= w * k; veces++;
      }
    }
  }
  alinear(muros);
  const ambientes = mod.z.map((z) => ({ id: id('r'), nombre: z.nombre, x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }));
  const proyecto = { version: 1, nombre: `Modelo ${mod.nombre}`, config: { ...CONFIG_INICIAL, techoTipo: 'cuatro aguas' }, muros, ambientes, muebles: [], terrazas: (mod.t || []).map(([nombre, x0, y0, x1, y1]) => ({ id: id('t'), nombre, x0, y0, x1, y1 })), anotaciones: [] };
  proyecto.faltan = amueblar(proyecto, mod.z, { id, zona });
  // el televisor no va delante de una ventana
  for (const tv of proyecto.muebles.filter((q) => q.tipo === 'tv')) {
    const [x0, y0, x1, y1] = cajaMueble(tv);
    for (const m of muros) m.aberturas = m.aberturas.filter((a) => {
      if (a.tipo !== 'ventana') return true; const i = eje(m), p = m.a[i] + a.pos, c = m.a[1 - i], [u0, u1, w0, w1] = i ? [y0, y1, x0, x1] : [x0, x1, y0, y1];
      return !(p < u1 - 0.2 && p + a.ancho > u0 + 0.2 && c > w0 - 0.6 && c < w1 + 0.6);
    });
  }
  return proyecto;
}

// ---------- verificación ----------
function verificar(mod, p) {
  const r = calcular(p), amb = detectarAmbientes(p, r), inst = calcularInstalaciones(p, r, amb), cant = calcularCantidades(p, r, amb, inst);
  if (r.avisos.length) falla(mod, 'losetas: ' + JSON.stringify(r.avisos));
  const chicos = cuartosChicos(p); if (chicos.length) falla(mod, 'mínimos: ' + JSON.stringify(chicos));
  const auto = amb.ambientes.filter((a) => a.auto); if (auto.length) falla(mod, 'espacio sin nombre ' + JSON.stringify(auto.map((a) => a.rect)));
  const rev = revisarProyecto(p, r, amb, inst, cant), mal = rev.filter((x) => x.nivel === 'error' || (x.nivel === 'aviso' && !/oeste|kW|Alto de las puertas/.test(x.titulo)));
  if (mal.length) falla({ ...mod, puntos: mal.length }, 'revisión: ' + mal.map((x) => x.titulo + ' ' + x.detalle).join(' | '));
  // la puerta de un cuarto o baño nunca abre hacia el pasillo
  const alPasillo = r.tramos.filter((t) => t.tipo === 'puerta' && !t.exterior && /^(Pasillo|Recibidor)/.test(t.entre[t.abre]));
  if (alPasillo.length) falla({ ...mod, puntos: alPasillo.length }, 'abre hacia el pasillo: ' + alPasillo.map((t) => t.entre.join('-')).join(', '));
  // Se llega a todo desde la calle sin atravesar un dormitorio (salvo su propio baño o vestidor)
  const reg = (i, j) => amb.celdaRegion.get(i + ',' + j) ?? -1, vec = new Map();
  for (const t of r.tramos.filter((x) => x.tipo === 'puerta')) {
    const [i, j] = t.p1, [a, b] = t.horizontal ? [reg(i, j), reg(i, j - 1)] : [reg(i, j), reg(i - 1, j)];
    for (const [u, v] of [[a, b], [b, a]]) (vec.get(u) || vec.set(u, new Set()).get(u)).add(v);
  }
  const tipoR = (n) => amb.ambientes.find((a) => a.region === n)?.tipo, llega = new Set([-1]), cola = [-1];
  while (cola.length) { const u = cola.shift(); if (u >= 0 && ['habitacion', 'bano', 'bodega'].includes(tipoR(u))) continue; for (const v of vec.get(u) || []) if (!llega.has(v)) { llega.add(v); cola.push(v); } }
  for (const a of amb.ambientes) if (!llega.has(a.region)) {
    const privado = ['bano', 'bodega'].includes(a.tipo) && [...(vec.get(a.region) || [])].some((v) => tipoR(v) === 'habitacion' && llega.has(v));
    if (!privado) falla(mod, 'no se llega a ' + a.nombre);
  }
  const de = (t) => amb.ambientes.filter((a) => a.tipo === t);
  const conHab = (a) => [...(vec.get(a.region) || [])].filter((v) => tipoR(v) === 'habitacion').length;
  return {
    area: Math.round(amb.ambientes.reduce((s, a) => s + a.area, 0)), ancho: r.caja.ancho, fondo: r.caja.fondo, hab: de('habitacion').length, banos: de('bano').length,
    principalConBano: de('bano').some((a) => conHab(a) === 1), banoCompartido: de('bano').some((a) => conHab(a) === 2), lavado: de('lavanderia').length > 0, estudio: de('estudio').length > 0, vestidor: de('bodega').length > 0,
    forma: r.caja.ancho * r.caja.fondo - amb.ambientes.reduce((s, a) => s + a.area, 0) < 1 ? 'Rectangular' : mod.id === 'c145' ? 'En U con patio' : 'En L',
  };
}

// Prueba posiciones de puertas hasta que ninguna estorbe y todo pase la revisión
function buscar(mod) {
  const probar = (v) => {
    const op = [];
    try { const proyecto = construir(mod, v, op), falt = proyecto.faltan; delete proyecto.faltan; let ficha; try { ficha = verificar(mod, proyecto); } catch (e) { if (falt.length) { e.message += ' | ' + falt.join(' | '); e.puntos += 10 * falt.length; } throw e; } if (falt.length) falla({ ...mod, puntos: 10 * falt.length }, falt.join(' | ')); if (contarFallas(proyecto.muros, { puntas: false })) falla(mod, 'muros con fallas'); return { ok: { ficha, proyecto }, puntos: 0, op, v }; } catch (e) { if (e.puntos === undefined) throw e; return { e, puntos: e.puntos, op, v }; }
  };
  let mejor = probar({}); const base = mejor.op.slice(), fin = Date.now() + 20000;
  for (let salto = 0; !mejor.ok && Date.now() < fin; salto++) {
    let mejoro = false;
    for (let i = 0; i < mod.p.length && !mejor.ok; i++) for (let k = 0; k < Math.min(base[i] || 12, 12); k++) {
      if ((mejor.v[i] || 0) === k) continue;
      const r = probar({ ...mejor.v, [i]: k });
      if (r.puntos < mejor.puntos) { mejor = r; mejoro = true; } if (mejor.ok) break;
    }
    if (!mejoro && !mejor.ok) { // pares de puertas (dos que se estorban entre sí)
      par: for (let i = 0; i < mod.p.length; i++) for (let j = i + 1; j < mod.p.length; j++) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
        if (Date.now() > fin) break par;
        const r = probar({ ...mejor.v, [i]: a, [j]: b }); if (r.puntos < mejor.puntos) { mejor = r; mejoro = true; break par; }
      }
      if (!mejoro) break;
    }
  }
  return mejor;
}
// Cada modelo se busca en su propio proceso, para usar varios núcleos: `--uno id` devuelve un modelo en JSON
if (process.argv[2] === '--uno') {
  const mod = MODELOS.find((m) => m.id === process.argv[3]), r = buscar(mod);
  process.stdout.write(JSON.stringify(r.ok ? { id: mod.id, titulo: `Modelo ${mod.nombre}`, nota: mod.nota, ...r.ok } : { error: r.e.message }));
} else {
  const solo = process.argv[2], lista = MODELOS.filter((m) => !solo || solo.split(',').includes(m.id)), hechos = new Map(), cola = [...lista];
  const uno = (id) => new Promise((ok, mal) => execFile(process.execPath, [fileURLToPath(import.meta.url), '--uno', id], { maxBuffer: 1e8 }, (e, out) => (e ? mal(e) : ok(JSON.parse(out)))));
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, async () => { while (cola.length) { const m = cola.shift(); hechos.set(m.id, await uno(m.id)); } }));
  const salida = lista.map((m) => hechos.get(m.id)), errores = salida.filter((x) => x.error);
  for (const { id, titulo, ficha, proyecto } of salida.filter((x) => !x.error)) console.log(id.padEnd(5), titulo.padEnd(18), `${ficha.area} m²  ${ficha.ancho}×${ficha.fondo}  ${ficha.hab} dormitorios  ${ficha.banos} baños  ${proyecto.muebles.length} muebles`);
  if (errores.length) { console.error('\n' + errores.map((x) => x.error).join('\n')); process.exit(1); }
  if (!solo) { writeFileSync(new URL('../ejemplos/plantillas.json', import.meta.url), JSON.stringify(salida)); console.log(`OK catálogo: ${salida.length} modelos`); }
}
