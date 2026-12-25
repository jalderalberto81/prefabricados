// Deja un proyecto listo para calcular, venga de donde venga (servidor, archivo importado, versión vieja):
// completa lo que falta y corrige los valores que harían fallar o colgar el cálculo.
import { CONFIG_INICIAL } from './catalogo.js';
import { migrar, nuevoId } from './modelo.js';

// medidas que no pueden ser cero ni negativas (dividen o definen pasos de un ciclo)
const POSITIVAS = ['altoLoseta', 'gruesoLoseta', 'altoMuro', 'largoColumna', 'altoPuerta', 'altoVentana', 'altoVentanaBano', 'sepPerlin', 'sepVigas',
  'anchoLamina', 'zapata', 'zapataAlto', 'vigaAncho', 'vigaAlto', 'pisoEspesor', 'tipoCambio', 'cuadrilla', 'altoPerimetral', 'portonAncho'];
const OPCIONES = {
  sistema: ['loseta', 'bloque', 'colado'], formaleta: ['alquilada', 'madera'], techoTipo: ['dos aguas', 'cuatro aguas', 'una agua'],
  solera: ['metalica', 'concreto'], fundacion: ['corrido', 'zapatas'], cielo: ['no', 'pvc', 'gypsum'], agua: ['no', 'tanque', 'cisterna'],
  papel: ['carta', 'tabloide', 'archd'], frente: ['N', 'E', 'S', 'O'],
};
const TOPE = { pendiente: 100, imprevistos: 100, utilidad: 100, altoMuro: 6, alero: 2, sepPerlin: 3, sepVigas: 8, realce: 2, cuadrilla: 50 };
const MINIMO = { altoLoseta: 0.1, sepPerlin: 0.3, sepVigas: 0.5, anchoLamina: 0.3, altoMuro: 1.5, cuadrilla: 1 };

export function configLimpia(config) {
  const c = { ...CONFIG_INICIAL, ...(config && typeof config === 'object' ? config : {}) };
  for (const [k, def] of Object.entries(CONFIG_INICIAL)) {
    const v = c[k];
    if (typeof def === 'number') {
      const n = v === '' || v === null || typeof v === 'boolean' ? (v === true ? 1 : v === false ? 0 : NaN) : Number(v);
      if (!Number.isFinite(n) || n < 0 || (n === 0 && POSITIVAS.includes(k))) c[k] = def;
      else if (k in MINIMO && n < MINIMO[k]) c[k] = MINIMO[k];
      else if (k in TOPE && n > TOPE[k]) c[k] = TOPE[k];
      else if (typeof v !== 'number') c[k] = n;
    } else if (OPCIONES[k]) { if (!OPCIONES[k].includes(v)) c[k] = def; }
    else if (typeof v !== 'string') c[k] = v == null ? def : String(v);
  }
  return c;
}

const punto = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const RECT = ['x0', 'y0', 'x1', 'y1'];
const conId = (e, pre) => { if (typeof e.id !== 'string' || !/^[\w:.-]{1,40}$/.test(e.id)) e.id = nuevoId(pre); };
const lista = (x) => (Array.isArray(x) ? x.filter((e) => e && typeof e === 'object') : []);

export function prepararProyecto(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('El archivo no es un proyecto de Prefabricados');
  if (!Array.isArray(p.muros)) p.muros = [];
  migrar(p);
  p.config = configLimpia(p.config);
  p.precios = p.precios && typeof p.precios === 'object' && !Array.isArray(p.precios) ? p.precios : {};
  p.muros = lista(p.muros).filter((m) => punto(m.a) && punto(m.b));
  for (const m of p.muros) {
    m.aberturas = lista(m.aberturas).filter((a) => Number.isFinite(a.pos) && a.ancho > 0 && ['puerta', 'ventana', 'vano'].includes(a.tipo));
    for (const a of m.aberturas) conId(a, 'a');
  }
  p.ambientes = lista(p.ambientes).filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y));
  p.muebles = lista(p.muebles).filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y));
  for (const u of p.muebles) u.rot = Number(u.rot) || 0;
  p.anotaciones = lista(p.anotaciones);
  p.terrazas = lista(p.terrazas).filter((t) => RECT.every((k) => Number.isFinite(t[k])));
  if (p.lote && !(typeof p.lote === 'object' && RECT.every((k) => Number.isFinite(p.lote[k])))) delete p.lote;
  if (p.lote) for (const k of ['retiroFrente', 'retiroFondo', 'retiroLados']) if (k in p.lote) p.lote[k] = Math.max(0, Number(p.lote[k]) || 0);
  // los códigos van dentro del HTML de la pantalla: solo letras, números y guiones (un archivo ajeno no puede colar otra cosa)
  for (const [l, pre] of [[p.muros, 'm'], [p.ambientes, 'r'], [p.muebles, 'u'], [p.terrazas, 't'], [p.anotaciones, 'n']]) for (const e of l) conId(e, pre);
  return p;
}
