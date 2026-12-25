// Aplicación principal: estado, guardado, historial, paneles y menús
import { LOSETAS, CONFIG_INICIAL, Q, LOSETA_POR_Q } from './catalogo.js';
import { proyectoVacio, calcular, muroCercano, largoMuro, esHorizontal, nuevoId, migrar } from './modelo.js';
import { Editor2D, esc } from './editor2d.js';
import { desglose, descargar, nombreArchivo } from './exportar.js';
import { detectarAmbientes } from './ambientes.js';
import { calcularInstalaciones, PUNTOS } from './instalaciones.js';
import { calcularCantidades } from './cantidades.js';
import { presupuesto, preciosDe, setPreciosUsuario, PRECIOS_BASE, SECCIONES, FECHA_PRECIOS, queSeccion } from './precios.js';
import { minimoDe, medirCuartos, cuartosChicos, acompanar } from './minimos.js';
import { ampliarCuarto, ampliarAlMinimo } from './ampliar.js';
import { amueblar } from './amueblar.js';
import { dibujo2D } from './muebles.js';
import { SISTEMAS, NIVELES, nivelDe, sistemaDe, infoSistema } from './sistemas.js';
import { generarPlanos } from './planos.js';
import { hojaSVG, laminaSVG, pdfCompleto, dxfCompleto } from './render.js';
import { exportarIFC } from './ifc.js';
import { abrirAlmacen } from './almacen.js';
import { icono, ponerIconos } from './iconos.js';
import { MUEBLES, opcionesMuebles } from './muebles.js';
import { normRect, revisarLote, techoTerraza } from './exterior.js';
import { calcularCronograma } from './cronograma.js';
import { revisarProyecto } from './revision.js';
import { prepararProyecto, configLimpia } from './preparar.js';
import { cotizacionPDF, svgAPng } from './cotizacion.js';
import * as ed from './edicion.js';
import * as al from './alinear.js';
import { trazoPuerta } from './puertas.js';
import { listaCompras, textoWhatsApp, enlaceWhatsApp, comprasPDF, PROVEEDORES } from './compras.js';

const $ = (s) => document.querySelector(s);
const CLAVE_ULTIMO = 'prefabricado.ultimo';
const COLORES_CAT = { ...Object.fromEntries(Object.entries(SECCIONES).map(([k, v]) => [k, v.color])), Imprevistos: '#94a3b8', Utilidad: '#1e293b' };

let almacen, proyId = null;
let proy = prepararProyecto(proyectoVacio());
let res, amb, inst, cant, pres, crono, avisosLote = [], revision = [];
let hojas = null, hojaActiva = 0;
let deshacerPila = [], rehacerPila = [];
let vista3d = null, mini3d = null, primera3d = true;
let sel = null, multi = null, portapapeles = null;
let empresa = {};
let plantillas = [];

function calcularTodo() {
  Object.assign(proy.config, configLimpia(proy.config)); // un valor imposible escrito en un formulario vuelve al de fábrica
  res = calcular(proy);
  amb = detectarAmbientes(proy, res);
  inst = calcularInstalaciones(proy, res, amb);
  cant = calcularCantidades(proy, res, amb, inst);
  pres = presupuesto(cant.items, proy, cant.datos.areaInterior);
  crono = res.caja ? calcularCronograma(proy, res, inst, cant, pres) : null;
  avisosLote = revisarLote(proy, res.caja);
  revision = revisarProyecto(proy, res, amb, inst, cant);
  hojas = null;
}
const obtenerHojas = () => (hojas ||= generarPlanos(proy, res, amb, inst, cant, crono));
const datos3D = () => ({ res, cfg: proy.config, techo: cant.datos.techo, cubierta: cant.datos.cubierta, estructura: cant.datos.estructura, proy });

// ---------- editor ----------
const NO_CABE = 'El muro no cabe ahí: quedaría un hueco sin loseta o encima de otro muro.';
// Si el movimiento se quedó corto porque un cuarto llegaría a menos de su mínimo, lo explica
function esTope(s, pedido, dq) {
  if (s.tipo !== 'muro' || Math.abs(pedido[0]) + Math.abs(pedido[1]) <= Math.abs(dq[0]) + Math.abs(dq[1])) return '';
  const p = structuredClone(proy.muros), m = proy.muros.find((x) => x.id === s.muro);
  ed.moverMuro(p, s.muro, esHorizontal(m) ? pedido[1] : pedido[0]);
  const c = al.vigilarMinimos(proy)(p)[0];
  return c ? `Hasta ahí: ${c.nombre} no puede ser más chico (mínimo ${[c.minArea ? c.minArea + ' m²' : '', c.minLado ? c.minLado.toFixed(2) + ' m de ancho' : ''].filter(Boolean).join(' y ')})` : '';
}
const editor = new Editor2D($('#lienzo'), $('#ayuda'), {
  ajustarTrazo: (a, b) => al.ajustarTrazo(proy.muros, a, b),
  ajustarRectangulo: (a, b) => al.ajustarRectangulo(proy.muros, a, b),
  previaTrazo(a, b, rect) { const p = structuredClone(proy.muros); if (rect) ed.agregarRectangulo(p, a, b); else ed.agregarMuro(p, a, b); al.alinear(p); return previaPiezas(p); },
  agregarMuro(a, b) { cambiar(() => { if (!ed.agregarMuro(proy.muros, a, b).length) aviso('Ese muro ya existe.'); }); },
  agregarRectangulo(a, b) { cambiar(() => ed.agregarRectangulo(proy.muros, a, b)); },
  agregarTerraza(a, b) { const t = { id: nuevoId('t'), nombre: 'Terraza', x0: a[0], y0: a[1], x1: b[0], y1: b[1] }; cambiar(() => proy.terrazas.push(normRect(t))); seleccionar({ tipo: 'terraza', id: t.id }); usarHerramienta('seleccionar'); },
  agregarLote(a, b) { cambiar(() => { proy.lote = { ...normRect({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] }), retiroFrente: proy.lote?.retiroFrente ?? 2, retiroFondo: proy.lote?.retiroFondo ?? 1.5, retiroLados: proy.lote?.retiroLados ?? 1 }; }); seleccionar({ tipo: 'lote' }); usarHerramienta('seleccionar'); },
  agregarAbertura(tipo, x, y) {
    const c = muroCercano(proy.muros, x, y);
    if (!c) return aviso('Haz clic encima de un muro.');
    const m = c.muro, L = largoMuro(m);
    const ancho = Number($('#anchoAbertura')?.value || (tipo === 'ventana' ? 6 : 4));
    if (ancho > L) return aviso('El muro es más corto que esa abertura.');
    const pos = Math.min(Math.max(Math.round(c.t - ancho / 2), 0), L - ancho);
    const id = nuevoId('a');
    cambiar(() => m.aberturas.push({ id, tipo, pos, ancho }), { fija: id });
    seleccionar({ tipo: 'abertura', muro: m.id, id });
  },
  async agregarAmbiente(x, y) { const nombre = await pedirNombre(); if (!nombre) return; const id = nuevoId('r'); cambiar(() => proy.ambientes.push({ id, x, y, nombre })); if (sinAmueblar().some((a) => a.id === id)) equipar([id]); },
  agregarMueble(tipo, x, y, rot) { const id = nuevoId('u'); cambiar(() => proy.muebles.push({ id, tipo, x, y, rot })); },
  async agregarTexto(x, y) { const texto = await pedirNombre('Texto de la nota', false); if (texto) { const id = nuevoId('n'); cambiar(() => proy.anotaciones.push({ id, tipo: 'texto', x, y, texto })); seleccionar({ tipo: 'anotacion', id }); } },
  agregarCota(a, b) { const id = nuevoId('n'); cambiar(() => proy.anotaciones.push({ id, tipo: 'cota', a, b })); },
  agregarPunto(tipo, x, y) { const id = nuevoId('i'); cambiar(() => { proy.instal ||= {}; (proy.instal.extras ||= []).push({ id, tipo, x, y }); }); seleccionar({ tipo: 'punto', clave: 'x:' + id }); },
  borrar(x, y) { const t = tocarTodo(x, y); if (t) borrarSel(t); },
  tocar: (x, y) => tocarTodo(x, y),
  enMulti: (s) => ed.enMulti(multi, s),
  seleccionar(s, shift) {
    if (shift && s) { multi ||= ed.multiVacio(); if (sel) ed.alternarEnMulti(multi, sel); ed.alternarEnMulti(multi, s); sel = null; return seleccionar(null, ed.tamMulti(multi) ? multi : null); }
    seleccionar(s, null);
  },
  seleccionarArea(r, aditivo) { const m = ed.seleccionarArea(proy, r, aditivo && multi ? multi : ed.multiVacio()); seleccionar(null, ed.tamMulti(m) ? m : null); },
  mover(s, dq) {
    if (s.tipo === 'punto') { const k = moverPunto(s.clave, dq); return seleccionar({ tipo: 'punto', clave: k || s.clave }); }
    if (s.tipo === 'anotacion') { cambiar(() => { const an = proy.anotaciones.find((x) => x.id === s.id); if (!an) return; if (an.tipo === 'texto') { an.x += dq[0]; an.y += dq[1]; } else { an.a = [an.a[0] + dq[0], an.a[1] + dq[1]]; an.b = [an.b[0] + dq[0], an.b[1] + dq[1]]; } }); return seleccionar(s); }
    const pedido = dq; dq = al.ajustarMovimiento(proy, s, dq, multi);
    const tope = esTope(s, pedido, dq);
    if (!dq[0] && !dq[1]) { if (s.tipo === 'muro') { aviso(tope || NO_CABE); if (tope) toast(tope); } return seleccionar(s.tipo === 'multi' ? null : s, s.tipo === 'multi' ? multi : null); }
    cambiar(() => ed.aplicarMovimiento(proy, s, dq, multi), { fija: s.tipo === 'abertura' ? s.id : null, seguir: true }); if (tope) toast(tope); if (s.tipo !== 'multi') seleccionar(s, null); else editor.setSeleccion(null, multi); },
  previa(s, dq) {
    if (s.tipo === 'punto') { const p = buscarPunto(s.clave); return p ? `<circle cx="${p.p[0] + dq[0] * Q}" cy="${p.p[1] + dq[1] * Q}" r="0.18" fill="#2563eb" fill-opacity=".5"/>` : ''; }
    if (s.tipo === 'anotacion') { const an = proy.anotaciones.find((x) => x.id === s.id); if (!an) return ''; return an.tipo === 'texto' ? `<circle cx="${(an.x + dq[0]) * Q}" cy="${(an.y + dq[1]) * Q}" r="0.25" fill="#2563eb" fill-opacity=".5"/>` : `<line x1="${(an.a[0] + dq[0]) * Q}" y1="${(an.a[1] + dq[1]) * Q}" x2="${(an.b[0] + dq[0]) * Q}" y2="${(an.b[1] + dq[1]) * Q}" stroke="#2563eb" stroke-width="0.05" stroke-dasharray="0.15 0.08"/>`; }
    const p = structuredClone({ muros: proy.muros, ambientes: proy.ambientes, muebles: proy.muebles, terrazas: proy.terrazas, lote: proy.lote });
    ed.aplicarMovimiento(p, s, al.ajustarMovimiento(proy, s, dq, multi), multi);
    acompanar(proy, p);
    al.alinear(p.muros, s.tipo === 'abertura' ? s.id : null);
    const out = p.muros.map((m) => `<line x1="${m.a[0] * Q}" y1="${m.a[1] * Q}" x2="${m.b[0] * Q}" y2="${m.b[1] * Q}" stroke="#2563eb" stroke-opacity=".55" stroke-dasharray="0.15 0.08" stroke-width="0.08"/>`);
    for (const t of p.terrazas) out.push(`<rect x="${t.x0 * Q}" y="${t.y0 * Q}" width="${(t.x1 - t.x0) * Q}" height="${(t.y1 - t.y0) * Q}" fill="none" stroke="#2563eb" stroke-dasharray="0.15 0.08" stroke-width="0.05"/>`);
    for (const m of p.muebles) { const d = MUEBLES[m.tipo]; if (d) out.push(`<rect x="${-d.w / 2}" y="${-d.d / 2}" width="${d.w}" height="${d.d}" fill="#2563eb" fill-opacity=".15" stroke="#2563eb" stroke-width="0.03" transform="translate(${m.x * Q} ${m.y * Q}) rotate(${m.rot || 0})"/>`); }
    for (const a of p.ambientes) if (s.tipo === 'ambiente' && a.id === s.id) out.push(`<circle cx="${a.x * Q}" cy="${a.y * Q}" r="0.3" fill="#2563eb" fill-opacity=".5"/>`);
    out.push(previaPiezas(p.muros));
    if (s.tipo === 'lote' && p.lote) out.push(`<rect x="${p.lote.x0 * Q}" y="${p.lote.y0 * Q}" width="${(p.lote.x1 - p.lote.x0) * Q}" height="${(p.lote.y1 - p.lote.y0) * Q}" fill="none" stroke="#16a34a" stroke-width="0.08"/>`);
    return out.join('');
  },
  areas: () => Object.fromEntries(amb.ambientes.map((a) => [a.id, a.area])),
  coords: (x, y) => { $('#coordenadas').textContent = `X ${x.toFixed(2)}  ·  Y ${y.toFixed(2)} m`; },
});

// `fija`: abertura que el usuario acaba de tocar. `alinear: false` deja los muros tal como vienen.
function cambiar(fn, { fija = null, alinear = true, seguir = false } = {}) {
  const previo = seguir ? structuredClone(proy) : null;
  deshacerPila.push(JSON.stringify(proy)); if (deshacerPila.length > 200) deshacerPila.shift(); rehacerPila = [];
  const antes = JSON.stringify(proy.muros);
  fn();
  if (seguir) acompanar(previo, proy); // nombres, muebles y terrazas siguen a sus paredes
  if (alinear && JSON.stringify(proy.muros) !== antes) {
    const n = al.alinear(proy.muros, fija).filter((id) => id !== fija).length;
    if (n) toast(n === 1 ? 'Se corrió 1 puerta o ventana para que cuadren las losetas' : `Se corrieron ${n} puertas o ventanas para que cuadren las losetas`);
  }
  refrescar(); programarGuardado();
}
// Dibuja las losetas y columnas de los muros que cambian respecto al plano actual (vista previa)
function previaPiezas(muros) {
  const huella = (m) => JSON.stringify([m.a, m.b, m.aberturas.map((x) => [x.pos, x.ancho])]);
  const actual = new Map(proy.muros.map((m) => [m.id, huella(m)]));
  const ids = new Set(muros.filter((m) => actual.get(m.id) !== huella(m)).map((m) => m.id));
  const fs = Math.max(0.15, 11 / editor.vista.escala), out = [];
  for (const t of calcular({ config: proy.config, muros }).tramos) {
    if (!ids.has(t.muro)) continue;
    const [x1, y1, x2, y2] = [...t.p1, ...t.p2].map((v) => v * Q), mal = t.tipo === 'error';
    const col = mal ? '#ef4444' : t.tipo === 'muro' ? LOSETA_POR_Q[t.largo].color : '#64748b';
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${t.tipo === 'muro' || mal ? 0.12 : 0.04}"/>`);
    for (const [x, y] of [[x1, y1], [x2, y2]]) out.push(`<rect x="${x - 0.08}" y="${y - 0.08}" width="0.16" height="0.16" fill="#111"/>`);
    const x = (x1 + x2) / 2 - (t.horizontal ? 0 : 0.16), y = (y1 + y2) / 2 - (t.horizontal ? 0.16 : 0);
    out.push(`<text x="${x}" y="${y}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="${col}" stroke="#fff" stroke-width="${fs * 0.2}" paint-order="stroke"${t.horizontal ? '' : ` transform="rotate(-90 ${x} ${y})"`}>${m2(t.largo)}</text>`);
  }
  return out.join('');
}
// ---------- baños, cocina y lavado terminados ----------
const EQUIPO = { bano: ['inodoro', 'lavamanos', 'ducha'], cocina: ['cocinaL', 'refri'], lavanderia: ['pila', 'lavadora'] };
function sinAmueblar() {
  return amb.ambientes.filter((a) => !a.auto && EQUIPO[a.tipo] && EQUIPO[a.tipo].some((t) => !(t === 'ducha' && /medio/i.test(a.nombre)) && !proy.muebles.some((m) => m.tipo === t && amb.celdaRegion.get(`${Math.floor(m.x)},${Math.floor(m.y)}`) === a.region)));
}
function equipar(ids) {
  const zonas = sinAmueblar().filter((a) => ids.includes(a.id)).map((a) => ({ nombre: a.nombre, region: a.region, ...a.rect }));
  if (!zonas.length) return;
  const reg = amb.celdaRegion, dentro = (z, c) => [[0, 0], [0, 1], [1, 0], [1, 1]].every(([i, j]) => reg.get(`${Math.floor(c[i * 2])},${Math.floor(c[j * 2 + 1])}`) === z.region);
  let faltan = [];
  cambiar(() => { faltan = amueblar(proy, zonas, { dentro }); });
  toast(faltan.length ? `Revisa: ${faltan.join(', ')}` : zonas.length === 1 ? `${zonas[0].nombre}: equipado` : 'Baños, cocina y lavado equipados');
}
const activa = (v) => $('#vista-' + v).classList.contains('activa');
function refrescar() {
  calcularTodo();
  if (sel && !existeSel(sel)) sel = null;
  if (multi) { for (const k of ['muros', 'ambientes', 'muebles', 'terrazas']) { const ids = new Set((k === 'muros' ? proy.muros : proy[k]).map((x) => x.id)); for (const id of [...multi[k]]) if (!ids.has(id)) multi[k].delete(id); } if (!ed.tamMulti(multi)) multi = null; }
  editor.sel = sel; editor.multi = multi;
  editor.actualizar(proy, res, inst);
  $('#nombre').value = proy.nombre; $('#selSistema').value = sistemaDe(proy.config);
  pintarLateral(); pintarPropiedades();
  if (activa('piezas')) pintarPiezas();
  if (activa('planos')) pintarPlanos();
  if (activa('costos')) pintarCostos();
  if (activa('obra')) pintarObra();
  if (activa('revision')) pintarRevision();
  const nErr = revision.filter((x) => x.nivel === 'error').length, nAv = revision.filter((x) => x.nivel === 'aviso').length;
  const ins = $('#insRevision'); ins.textContent = nErr || nAv || ''; ins.className = 'insignia ' + (nErr ? 'error' : 'aviso');
  if (vista3d && activa('v3d')) vista3d.construir(datos3D(), false);
  if (mini3d && !$('#tresMini').hidden) mini3d.construir(datos3D(), false);
}
let avisoTimer;
function aviso(msg) {
  const a = $('#ayuda'); a.textContent = msg; a.classList.add('alerta');
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => editor._ayuda(), 2600);
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }
const cs = (n) => 'C$ ' + Math.round(n).toLocaleString('es');
const usd = (n) => 'US$ ' + Math.round(n).toLocaleString('es');
const m2 = (q) => (q * Q).toFixed(2);

// ---------- miniatura del plano (para la galería) ----------
function miniaturaSVG(p) {
  const pts = p.muros.flatMap((m) => [m.a, m.b]).concat((p.terrazas || []).flatMap((t) => [[t.x0, t.y0], [t.x1, t.y1]]));
  if (!pts.length) return '';
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs) - 2, y0 = Math.min(...ys) - 2, w = Math.max(...xs) - x0 + 2, h = Math.max(...ys) - y0 + 2;
  const terr = (p.terrazas || []).map((t) => `<rect x="${t.x0}" y="${t.y0}" width="${t.x1 - t.x0}" height="${t.y1 - t.y0}" fill="#d6b98c" fill-opacity=".35"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}">${terr}${p.muros.map((m) => `<line x1="${m.a[0]}" y1="${m.a[1]}" x2="${m.b[0]}" y2="${m.b[1]}" stroke="#334155" stroke-width="0.6" stroke-linecap="square"/>`).join('')}</svg>`;
}

// Plano bonito para el catálogo: paredes, puertas, ventanas, muebles y nombres
function planoCatalogo(p) {
  const r0 = calcular(p), t0 = p.terrazas || [], xs = [r0.caja.minX, r0.caja.maxX, ...t0.flatMap((t) => [t.x0, t.x1])], ys = [r0.caja.minY, r0.caja.maxY, ...t0.flatMap((t) => [t.y0, t.y1])];
  const x0 = Math.min(...xs) * Q - 0.3, y0 = Math.min(...ys) * Q - 0.3, w = Math.max(...xs) * Q - x0 + 0.3, h = Math.max(...ys) * Q - y0 + 0.3;
  const linea = (t, c, g) => `<line x1="${t.p1[0] * Q}" y1="${t.p1[1] * Q}" x2="${t.p2[0] * Q}" y2="${t.p2[1] * Q}" stroke="${c}" stroke-width="${g}" stroke-linecap="square"/>`;
  // piso de cada cuarto con un tono según su uso
  const am = detectarAmbientes(p, r0), TONO = { habitacion: '#ecd9bd', bano: '#cfe6ee', cocina: '#f1ece2', sala: '#f1ece2', comedor: '#f1ece2', pasillo: '#f1ece2', lavanderia: '#d9e4e8', bodega: '#e3d3ba', estudio: '#dfe3d3' };
  const piso = [...am.celdaRegion].map(([c, n]) => { const [i, j] = c.split(',').map(Number), a = am.ambientes.find((q) => q.region === n); return `<rect x="${i * Q}" y="${j * Q}" width="${Q + 0.01}" height="${Q + 0.01}" fill="${TONO[a?.tipo] || '#f1ece2'}"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" class="plano-modelo"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e4ead9"/>`
    + t0.map((t) => `<rect x="${t.x0 * Q}" y="${t.y0 * Q}" width="${(t.x1 - t.x0) * Q}" height="${(t.y1 - t.y0) * Q}" fill="#d9cbb4"/>`).join('') + piso
    + `<g>${p.muebles.map((m) => `<g transform="translate(${m.x * Q} ${m.y * Q}) rotate(${m.rot || 0})">${dibujo2D(m.tipo, '#6b6257', m.tipo === 'planta' ? '#8fb07a' : ['cama1', 'cama2', 'sofa3', 'sofa1'].includes(m.tipo) ? '#ffffff' : ['ropero', 'mesanoche', 'escritorio', 'comedor4', 'comedor6', 'mesacentro', 'tv'].includes(m.tipo) ? '#c9a77c' : '#fbfbfa')}</g>`).join('')}</g>`
    + r0.tramos.map((t) => (t.tipo === 'muro' ? linea(t, '#2b2f36', 0.14) : t.tipo === 'ventana' ? linea(t, '#5fb6d9', 0.12) : t.tipo === 'puerta' ? `<path d="${trazoPuerta(t).arco}" fill="none" stroke="#6b6257" stroke-width="0.03"/>` : '')).join('')
    + am.ambientes.map((a) => {
      // el nombre va completo si cabe; si no, corto; y si tampoco, se omite
      const fs = Math.min(0.42, w / 34), cabe = (a.rect.x1 - a.rect.x0) * Q, n = a.nombre.replace('Hab. principal', 'Principal').replace('Habitación', 'Hab.');
      const x = [n, n.split(' ')[0]].find((v) => v.length * fs * 0.58 < cabe); if (!x) return '';
      return `<text x="${(a.rect.x0 + a.rect.x1) * Q / 2 + (a.auto ? 0 : (a.etiqueta.x - (a.rect.x0 + a.rect.x1) / 2) * Q * (x === n ? 0.5 : 0))}" y="${a.etiqueta.y * Q}" font-size="${fs}" font-weight="600" text-anchor="middle" fill="#1f2328" stroke="#ffffff" stroke-opacity=".85" stroke-width="0.1" paint-order="stroke">${esc(x)}</text>`;
    }).join('') + '</svg>';
}

// ---------- guardado ----------
let guardarTimer = null, enCurso = null, pendiente = false, sucio = false, cambiosN = 0, serie = 0;
function estado(t) { $('#estadoGuardado').textContent = t; }
function programarGuardado() { sucio = true; cambiosN++; estado('Sin guardar…'); clearTimeout(guardarTimer); guardarTimer = setTimeout(guardarYa, 800); }
// Devuelve una promesa que dice si TODO quedó guardado; si ya hay un guardado en curso, espera a ese mismo.
function guardarYa() {
  clearTimeout(guardarTimer);
  if (!almacen) return Promise.resolve(false);
  if (enCurso) { pendiente = true; return enCurso; }
  enCurso = (async () => {
    let ok;
    do { pendiente = false; ok = await guardarUna(); } while (pendiente && ok);
    return ok;
  })().finally(() => { enCurso = null; });
  return enCurso;
}
async function guardarUna() {
  const p = proy, n = cambiosN, s = serie; // lo que se guarda es el proyecto de ESTE momento, aunque luego se abra otro
  try {
    p.miniatura = miniaturaSVG(p);
    if (!proyId) { const id = await almacen.crear(p); if (s !== serie) return true; proyId = id; }
    else {
      const id = proyId;
      try { await almacen.guardar(id, p); } catch (e) {
        if (e.status !== 409) throw e;
        // conflicto: otra persona guardó este proyecto mientras lo tenías abierto
        if (confirm(`${e.message}.\n\nAceptar: guardar TU versión encima (la otra queda en Versiones → Guardado automático).\nCancelar: cargar la versión de la otra persona.`)) await almacen.guardar(id, p, true);
        else {
          const otro = prepararProyecto(await almacen.abrir(id));
          if (s === serie) { proy = otro; reiniciarEstado(); refrescar(); toast('Cargada la versión más reciente'); sucio = false; estado('✓ Conectado'); }
          return true;
        }
      }
    }
    if (s === serie) {
      if (n === cambiosN) sucio = false;
      localStorage.setItem(CLAVE_ULTIMO, proyId);
      estado(`✓ Guardado ${new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`);
    }
    return true;
  } catch (e) {
    estado('⚠ No se pudo guardar'); toast('No se pudo guardar: ' + e.message);
    if (s === serie) { clearTimeout(guardarTimer); guardarTimer = setTimeout(guardarYa, 15000); } // se vuelve a intentar solo
    return false;
  }
}
function reiniciarEstado() { deshacerPila = []; rehacerPila = []; sel = null; multi = null; primera3d = true; serie++; }
// Antes de cambiar de proyecto: guarda el actual y, si no se pudo, pregunta antes de perder los cambios
async function soltarActual() {
  await guardarYa();
  return !sucio || confirm('Los últimos cambios de este proyecto NO se pudieron guardar.\n\n¿Continuar de todos modos? Esos cambios se perderán.');
}
// Pone un proyecto en pantalla; si algo falla al calcularlo o dibujarlo, se queda el que estaba
function mostrarProyecto(p, id) {
  const antes = [proy, proyId];
  try { proy = prepararProyecto(p); proyId = id; reiniciarEstado(); sucio = false; clearTimeout(guardarTimer); refrescar(); editor.ajustar(); return true; }
  catch (e) { console.error(e); [proy, proyId] = antes; reiniciarEstado(); try { refrescar(); } catch { /* ya se avisó */ } return false; }
}
async function abrirProyecto(id) {
  if (!(await soltarActual())) return;
  let p; try { p = await almacen.abrir(id); } catch (e) { return alert('No se pudo abrir: ' + e.message); }
  if (mostrarProyecto(p, id)) { localStorage.setItem(CLAVE_ULTIMO, id); toast('Proyecto abierto'); }
  else alert('Ese proyecto tiene datos dañados y no se pudo abrir. Puedes recuperar una versión anterior desde Versiones.');
}
async function nuevoProyecto(p) {
  if (!(await soltarActual())) return false;
  if (!mostrarProyecto(p, null)) return false;
  await guardarYa(); return true;
}

// ---------- selección ----------
// Anotaciones y puntos de instalación (además de lo que ya detecta edicion.tocar)
function buscarPunto(clave) { return inst && [...inst.elec, ...inst.hidro].find((p) => p.clave === clave); }
function tocarTodo(x, y) {
  const mx = x * Q, my = y * Q;
  if (editor.capaInst || editor.herramienta === 'punto') {
    let mejor = null, dm = 0.3;
    for (const p of [...inst.elec, ...inst.hidro]) { const d = Math.hypot(p.p[0] - mx, p.p[1] - my); if (d < dm) { dm = d; mejor = p; } }
    if (mejor) return { tipo: 'punto', clave: mejor.clave };
  }
  for (const an of proy.anotaciones || []) {
    if (an.tipo === 'texto' && Math.hypot(an.x - x, an.y - y) < 1.4) return { tipo: 'anotacion', id: an.id };
    if (an.tipo === 'cota') {
      const [ax, ay] = an.a, [bx, by] = an.b, L2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2));
      if (Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y) < 0.8) return { tipo: 'anotacion', id: an.id };
    }
  }
  return ed.tocar(proy, x, y);
}
// La primera vez que se edita a mano un punto automático, todo su cuarto queda "fijado": sus puntos pasan a
// ser puntos propios con código estable. Así, si luego cambias otro cuarto, nada se mueve ni reaparece.
function fijarCuarto(clave) {
  if (clave.startsWith('x:')) return clave;
  const p = buscarPunto(clave); if (!p) return null;
  proy.instal ||= {}; proy.instal.extras ||= []; proy.instal.manual ||= {};
  let nueva = null;
  for (const e of [...inst.elec, ...inst.hidro]) {
    if (e.amb !== p.amb || e.extra) continue;
    const id = nuevoId('i');
    proy.instal.extras.push({ id, tipo: e.tipo, x: Math.round(e.p[0] * 100) / 100, y: Math.round(e.p[1] * 100) / 100, amb: e.amb, ...(e.dedicado ? { dedicado: e.dedicado } : {}) });
    if (e.clave === clave) nueva = 'x:' + id;
  }
  proy.instal.manual[p.amb] = true;
  return nueva;
}
function moverPunto(clave, dq) {
  const p = buscarPunto(clave); if (!p) return;
  const nuevo = [Math.round((p.p[0] + dq[0] * Q) * 100) / 100, Math.round((p.p[1] + dq[1] * Q) * 100) / 100];
  let k = clave;
  cambiar(() => {
    k = fijarCuarto(clave);
    const x = (proy.instal.extras || []).find((e) => 'x:' + e.id === k); if (x) { x.x = nuevo[0]; x.y = nuevo[1]; }
  });
  return k;
}
function existeSel(s) {
  if (s.tipo === 'punto') return !!buscarPunto(s.clave);
  if (s.tipo === 'anotacion') return (proy.anotaciones || []).some((a) => a.id === s.id);
  if (s.tipo === 'ambiente') return proy.ambientes.some((a) => a.id === s.id);
  if (s.tipo === 'mueble') return proy.muebles.some((a) => a.id === s.id);
  if (s.tipo === 'terraza') return proy.terrazas.some((a) => a.id === s.id);
  if (s.tipo === 'lote') return !!proy.lote;
  const m = proy.muros.find((x) => x.id === s.muro);
  return !!m && (s.tipo === 'muro' || m.aberturas.some((a) => a.id === s.id));
}
function seleccionar(s, m = null) { sel = s; multi = m; editor.setSeleccion(s, m); pintarPropiedades(); }
function borrarSel(s) {
  if (!s) return;
  cambiar(() => {
    if (s.tipo === 'ambiente') proy.ambientes = proy.ambientes.filter((a) => a.id !== s.id);
    else if (s.tipo === 'mueble') proy.muebles = proy.muebles.filter((a) => a.id !== s.id);
    else if (s.tipo === 'terraza') proy.terrazas = proy.terrazas.filter((a) => a.id !== s.id);
    else if (s.tipo === 'lote') delete proy.lote;
    else if (s.tipo === 'anotacion') proy.anotaciones = proy.anotaciones.filter((a) => a.id !== s.id);
    else if (s.tipo === 'punto') {
      const k = fijarCuarto(s.clave);
      proy.instal.extras = (proy.instal.extras || []).filter((e) => 'x:' + e.id !== k);
    }
    else if (s.tipo === 'abertura') { const m = proy.muros.find((x) => x.id === s.muro); if (m) m.aberturas = m.aberturas.filter((a) => a.id !== s.id); }
    else proy.muros = proy.muros.filter((m) => m.id !== s.muro);
  });
  seleccionar(null);
}
function accionMulti(acc) {
  if (!multi) return;
  if (acc === 'copiar') { portapapeles = ed.copiar(proy, multi); return toast(`${ed.tamMulti(multi)} elementos copiados`); }
  if (acc === 'duplicar') { const c = ed.copiar(proy, multi); let n; cambiar(() => { n = ed.pegar(proy, c); }); return seleccionar(null, n); }
  const m = multi;
  if (acc === 'borrar') { cambiar(() => ed.borrarMulti(proy, m)); return seleccionar(null); }
  cambiar(() => { if (acc === 'espejoH') ed.espejo(proy, m, 'h'); if (acc === 'espejoV') ed.espejo(proy, m, 'v'); if (acc === 'rotar') ed.rotar90(proy, m); });
  seleccionar(null, m);
}

// ---------- inspector ----------
const opcionesAncho = (actual, conVano) => [...new Set([2, 3, 4, 5, 6, 7, 8, ...(conVano ? [10, 12, 16] : []), actual])].sort((a, b) => a - b).map((q) => `<option value="${q}" ${q === actual ? 'selected' : ''}>${m2(q)}</option>`).join('');
const boton = (txt, ic, attrs = '', clase = 'btn') => `<button class="${clase}" ${attrs}>${ic ? icono(ic, 15) : ''}${txt}</button>`;
function extraAbertura(ab) {
  const t = res.tramos.find((x) => x.abertura === ab.id); if (!t) return '';
  if (ab.tipo === 'puerta' && t.entre) return `<div class="extra-ab"><span>Abre hacia <b>${esc(t.entre[t.abre])}</b>${t.choca.length ? `<br><b style="color:var(--peligro)">Choca con ${esc(t.choca.join(', '))}</b>` : ''}</span>${boton('Otro lado', 'espejoV', `data-ab="${ab.id}" data-campo="abre"`)}${boton('Bisagra', 'espejoH', `data-ab="${ab.id}" data-campo="bisagra"`)}</div>`;
  if (ab.tipo === 'ventana') return `<div class="extra-ab"><span>${t.alta ? 'Alta, para privacidad' : 'Altura normal'}</span>${boton(t.alta ? 'Bajarla' : 'Subirla', '', `data-ab="${ab.id}" data-campo="alta"`)}</div>`;
  return '';
}
function pintarPropiedades() {
  const c = $('#propiedades');
  if (multi) {
    const n = ed.tamMulti(multi);
    c.innerHTML = `<div class="prop"><div class="titulo">${n} elementos <span class="chip">selección</span></div>
      <div class="ayuda-prop">${multi.muros.size} muros · ${multi.ambientes.size} nombres · ${multi.muebles.size} muebles · ${multi.terrazas.size} terrazas</div>
      <div class="botones-prop">${boton('Copiar', 'copiar', 'data-m="copiar"')}${boton('Duplicar', 'mas', 'data-m="duplicar"')}${boton('Espejo ↔', 'espejoH', 'data-m="espejoH"')}${boton('Espejo ↕', 'espejoV', 'data-m="espejoV"')}${boton('Rotar 90°', 'rotar', 'data-m="rotar"')}${boton('Borrar', 'borrar', 'data-m="borrar"', 'btn peligro')}</div>
      <div class="ayuda-prop">Arrastra para mover el grupo · flechas: 25 cm · ⌘C / ⌘V / ⌘D</div></div>`;
    return;
  }
  if (!sel) {
    c.innerHTML = `<div class="prop"><div class="titulo">Nada seleccionado</div><div class="ayuda-prop">Con <kbd>S</kbd> haz clic en un muro, puerta, mueble o terraza para editar sus medidas. Arrastra en un espacio vacío para seleccionar varios.</div></div>`;
    return;
  }
  if (sel.tipo === 'punto') {
    const p = buscarPunto(sel.clave);
    const circ = p && inst.circuitos.find((ci) => ci.items.includes(p));
    const manual = !!proy.instal?.manual?.[p?.amb];
    c.innerHTML = `<div class="prop"><div class="titulo">${esc(PUNTOS[p?.tipo] || 'Punto')} <span class="chip">${p?.extra ? (manual ? 'fijado a mano' : 'agregado') : 'automático'}</span></div>
      <div class="kv"><span>Cuarto</span><b>${esc(p?.ambNombre || '—')}</b></div>
      ${circ ? `<div class="kv"><span>Circuito</span><b>C-${circ.n} · ${esc(circ.desc)} · ${circ.breaker}</b></div>` : ''}
      <div class="kv"><span>Posición</span><b>${p?.p[0].toFixed(2)}, ${p?.p[1].toFixed(2)} m</b></div>
      <div class="botones-prop">${manual ? boton('Volver a automático en este cuarto', 'deshacer', 'data-p="autoCuarto"') : ''}${boton('Quitar', 'borrar', 'data-p="borrar"', 'btn peligro')}</div>
      <div class="ayuda-prop">Arrastra el punto para moverlo. Los cambios ajustan circuitos, cable, tubería y presupuesto.</div></div>`;
    return;
  }
  if (sel.tipo === 'anotacion') {
    const an = proy.anotaciones.find((x) => x.id === sel.id);
    c.innerHTML = `<div class="prop"><div class="titulo">${an.tipo === 'texto' ? 'Nota' : 'Cota manual'}</div>
      <label>${an.tipo === 'texto' ? 'Texto' : 'Texto adicional'} <input data-p="textoAnot" value="${esc(an.texto || '')}"></label>
      ${an.tipo === 'cota' ? `<div class="kv"><span>Medida</span><b>${(Math.hypot(an.b[0] - an.a[0], an.b[1] - an.a[1]) * Q).toFixed(2)} m</b></div>` : `<label>Tamaño <select data-p="tamAnot">${[[0.8, 'Pequeño'], [1, 'Normal'], [1.5, 'Grande']].map(([v, t]) => `<option value="${v}" ${(an.tam || 1) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`}
      <div class="botones-prop">${boton('Borrar', 'borrar', 'data-p="borrar"', 'btn peligro')}</div>
      <div class="ayuda-prop">Las cotas y notas salen en la planta A-1, el PDF y el DXF.</div></div>`;
    return;
  }
  if (sel.tipo === 'ambiente') {
    const a = proy.ambientes.find((x) => x.id === sel.id), info = amb.ambientes.find((x) => x.id === sel.id);
    const med = medirCuartos(proy).get(a.id), min = minimoDe(a.nombre), falta = sinAmueblar().some((x) => x.id === a.id);
    c.innerHTML = `<div class="prop"><div class="titulo">Cuarto <span class="chip">${info?.tipo || ''}</span></div>
      <label>Nombre <input data-p="nombreAmb" value="${esc(a.nombre)}"></label>
      <div class="kv"><span>Área</span><b>${info ? info.area.toFixed(2) + ' m²' : '—'}</b></div>
      ${med?.caja ? `<label>Ancho (m) <input data-p="ambW" type="number" step="0.25" min="0.5" value="${m2(med.caja.x1 - med.caja.x0)}"></label>
      <label>Fondo (m) <input data-p="ambD" type="number" step="0.25" min="0.5" value="${m2(med.caja.y1 - med.caja.y0)}"></label>` : ''}
      ${min ? `<div class="kv"><span>Mínimo ${esc(min.nombre.toLowerCase())}</span><b>${[min.area ? min.area.toFixed(2) + ' m²' : '', `lado ${min.lado.toFixed(2)} m`].filter(Boolean).join(' · ')}</b></div>` : ''}
      ${med?.partes?.length ? `<div class="ayuda-prop" style="color:var(--peligro)">El espacio ${esc(med.partes.join(' y '))}.</div>` : ''}
      <div class="ayuda-prop">${med?.abierto ? `Espacio abierto: ${esc(med.nombre)}. ` : ''}Al ampliar crece toda la sección de la casa, sin quitarle espacio a los otros cuartos.</div>
      <div class="botones-prop">${med?.falta ? boton('Ampliar al mínimo', 'mas', 'data-p="ampliarMin"', 'btn-primario') : ''}${falta ? boton('Equipar', 'mueble', 'data-p="equipar"') : ''}${boton('Borrar nombre', 'borrar', 'data-p="borrar"', 'btn peligro')}</div></div>`;
    return;
  }
  if (sel.tipo === 'mueble') {
    const m = proy.muebles.find((x) => x.id === sel.id), d = MUEBLES[m.tipo];
    c.innerHTML = `<div class="prop"><div class="titulo">Mueble <span class="chip">${d.grupo}</span></div>
      <label>Tipo <select data-p="tipoMueble">${opcionesMuebles(m.tipo)}</select></label>
      <div class="kv"><span>Medidas</span><b>${d.w} × ${d.d} × ${d.h} m</b></div>
      <div class="kv"><span>Giro</span><b>${m.rot || 0}°</b></div>
      <div class="botones-prop">${boton('Girar 90°', 'rotar', 'data-p="girar"')}${boton('Duplicar', 'copiar', 'data-p="dupMueble"')}${boton('Borrar', 'borrar', 'data-p="borrar"', 'btn peligro')}</div></div>`;
    return;
  }
  if (sel.tipo === 'terraza') {
    const t = proy.terrazas.find((x) => x.id === sel.id), tt = techoTerraza(t, res.caja, proy.config);
    c.innerHTML = `<div class="prop"><div class="titulo">Terraza / porche</div>
      <label>Nombre <input data-p="nombreTerr" value="${esc(t.nombre || 'Terraza')}"></label>
      <label>Ancho (m) <input data-p="terrW" type="number" step="0.25" min="1" value="${m2(t.x1 - t.x0)}"></label>
      <label>Fondo (m) <input data-p="terrD" type="number" step="0.25" min="1" value="${m2(t.y1 - t.y0)}"></label>
      <div class="kv"><span>Área</span><b>${(m2(t.x1 - t.x0) * m2(t.y1 - t.y0)).toFixed(2)} m²</b></div>
      <div class="kv"><span>Techo</span><b>una agua · ${Math.round(tt.p * 100)} %</b></div>
      <div class="kv"><span>Pegada a la casa</span><b>${tt.lado ? 'sí' : 'no'}</b></div>
      <div class="botones-prop">${boton('Borrar terraza', 'borrar', 'data-p="borrar"', 'btn peligro')}</div></div>`;
    return;
  }
  if (sel.tipo === 'lote') {
    const l = proy.lote;
    c.innerHTML = `<div class="prop"><div class="titulo">Terreno / lote</div>
      <label>Frente (m) <input data-p="loteW" type="number" step="0.25" value="${m2(l.x1 - l.x0)}"></label>
      <label>Fondo (m) <input data-p="loteD" type="number" step="0.25" value="${m2(l.y1 - l.y0)}"></label>
      <div class="subt">Retiros</div>
      <label>Frente (m) <input data-p="retiroFrente" type="number" step="0.25" min="0" value="${l.retiroFrente ?? 2}"></label>
      <label>Fondo (m) <input data-p="retiroFondo" type="number" step="0.25" min="0" value="${l.retiroFondo ?? 1.5}"></label>
      <label>Laterales (m) <input data-p="retiroLados" type="number" step="0.25" min="0" value="${l.retiroLados ?? 1}"></label>
      <div class="kv"><span>Área del lote</span><b>${(m2(l.x1 - l.x0) * m2(l.y1 - l.y0)).toFixed(1)} m²</b></div>
      <div class="botones-prop">${boton('Borrar lote', 'borrar', 'data-p="borrar"', 'btn peligro')}</div></div>`;
    return;
  }
  const m = proy.muros.find((x) => x.id === sel.muro);
  const L = largoMuro(m), h = esHorizontal(m);
  const tr = res.tramos.filter((t) => t.muro === m.id && (t.tipo === 'muro' || t.tipo === 'error'));
  const filas = m.aberturas.slice().sort((a, b) => a.pos - b.pos).map((ab) => `
    <div class="fila-ab ${sel.tipo === 'abertura' && sel.id === ab.id ? 'sel' : ''}">
      <select data-ab="${ab.id}" data-campo="tipo">${['puerta', 'ventana', 'vano'].map((t) => `<option ${t === ab.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <input data-ab="${ab.id}" data-campo="pos" type="number" step="0.25" min="0" value="${m2(ab.pos)}" title="Distancia desde el inicio del muro (m)">
      <select data-ab="${ab.id}" data-campo="ancho" title="Ancho (m)">${opcionesAncho(ab.ancho, ab.tipo === 'vano')}</select>
      <button data-ab="${ab.id}" data-campo="borrar" title="Quitar">${icono('cerrar', 14)}</button>
      ${extraAbertura(ab)}
    </div>`).join('');
  c.innerHTML = `<div class="prop"><div class="titulo">Muro <span class="chip">${h ? 'horizontal' : 'vertical'}</span></div>
    <label>Largo (m) <input data-p="largo" type="number" step="0.25" min="0.5" value="${m2(L)}"></label>
    <div class="kv"><span>Inicio</span><b>${m2(m.a[0])}, ${m2(m.a[1])} m</b></div>
    <div class="subt">Losetas</div>
    <div class="losetas-muro">${tr.map((t) => `<span style="background:${LOSETA_POR_Q[t.largo]?.color || '#ef4444'}">${m2(t.largo)}</span>`).join('') || '<span style="background:#94a3b8">—</span>'}</div>
    <div class="subt">Puertas, ventanas y vanos</div>
    ${m.aberturas.length ? '<div class="fila-ab" style="font-size:11px;color:var(--texto3)"><span>Tipo</span><span>Desde</span><span>Ancho</span><span></span></div>' : ''}
    ${filas || '<div class="ayuda-prop">Ninguna.</div>'}
    <div class="botones-prop">${boton('Puerta', 'mas', 'data-p="agregar" data-tipo="puerta"')}${boton('Ventana', 'mas', 'data-p="agregar" data-tipo="ventana"')}${boton('Vano', 'mas', 'data-p="agregar" data-tipo="vano"')}${boton('Borrar', 'borrar', 'data-p="borrar"', 'btn peligro')}</div>
    <div class="ayuda-prop">Arrastra el muro para moverlo; los muros conectados lo siguen.</div></div>`;
}
$('#propiedades').addEventListener('change', (e) => {
  const t = e.target, p = t.dataset.p;
  const num = (v) => Math.round(Number(v) / Q);
  if (p === 'textoAnot') return cambiar(() => { const a = proy.anotaciones.find((x) => x.id === sel.id); if (a) a.texto = t.value.trim(); });
  if (p === 'tamAnot') return cambiar(() => { const a = proy.anotaciones.find((x) => x.id === sel.id); if (a) a.tam = Number(t.value); });
  if (p === 'nombreAmb') return cambiar(() => { const a = proy.ambientes.find((x) => x.id === sel.id); if (a) a.nombre = t.value.trim() || a.nombre; });
  if (p === 'ambW' || p === 'ambD') {
    const pedido = num(t.value); let hecho; const copia = structuredClone(proy), id = sel.id; hecho = ampliarCuarto(copia, id, p === 'ambW' ? 0 : 1, pedido);
    if (JSON.stringify(copia.muros) === JSON.stringify(proy.muros)) { pintarPropiedades(); return toast('No se puede: ese cuarto o uno vecino quedaría bajo su mínimo, o no cuadran las losetas.'); }
    cambiar(() => Object.assign(proy, copia));
    if (hecho !== pedido) toast(`Quedó de ${m2(hecho)} m: es lo más cercano que se arma con losetas`);
    return;
  }
  if (p === 'tipoMueble') return cambiar(() => { const m = proy.muebles.find((x) => x.id === sel.id); if (m) m.tipo = t.value; });
  if (p === 'nombreTerr') return cambiar(() => { const a = proy.terrazas.find((x) => x.id === sel.id); if (a) a.nombre = t.value.trim() || 'Terraza'; });
  if (p === 'terrW' || p === 'terrD') return cambiar(() => { const a = proy.terrazas.find((x) => x.id === sel.id); const v = num(t.value); if (a && v >= 4) { if (p === 'terrW') a.x1 = a.x0 + v; else a.y1 = a.y0 + v; } });
  if (p === 'loteW' || p === 'loteD') return cambiar(() => { const v = num(t.value); if (v >= 8) { if (p === 'loteW') proy.lote.x1 = proy.lote.x0 + v; else proy.lote.y1 = proy.lote.y0 + v; } });
  if (p && p.startsWith('retiro')) return cambiar(() => { proy.lote[p] = Math.max(0, Number(t.value) || 0); });
  const m = sel && proy.muros.find((x) => x.id === sel.muro);
  if (!m) return;
  if (p === 'largo') {
    const pedido = num(t.value), largo = al.ajustarLargo(proy.muros, m.id, pedido, proy);
    if (largo === largoMuro(m)) { pintarPropiedades(); return aviso('El muro no puede quedar de esa medida: no caben sus puertas y ventanas, o un cuarto quedaría bajo su mínimo.'); }
    cambiar(() => ed.cambiarLargo(proy.muros, m.id, largo), { seguir: true });
    if (largo !== pedido) toast(`Largo ajustado a ${m2(largo)} m: es lo más cercano que se arma con losetas`);
    return;
  }
  const ab = m.aberturas.find((a) => a.id === t.dataset.ab);
  if (!ab) return;
  cambiar(() => {
    if (t.dataset.campo === 'tipo') ab.tipo = t.value;
    if (t.dataset.campo === 'pos') ab.pos = Math.min(Math.max(num(t.value), 0), largoMuro(m) - ab.ancho);
    if (t.dataset.campo === 'ancho') { ab.ancho = Number(t.value); ab.pos = Math.min(ab.pos, Math.max(0, largoMuro(m) - ab.ancho)); }
  }, { fija: ab.id });
});
$('#propiedades').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.m) return accionMulti(t.dataset.m);
  if (t.dataset.p === 'borrar') return borrarSel(sel);
  if (t.dataset.p === 'autoCuarto') { const amb0 = buscarPunto(sel.clave)?.amb; cambiar(() => { delete proy.instal.manual[amb0]; proy.instal.extras = proy.instal.extras.filter((e) => e.amb !== amb0); }); return seleccionar(null); }
  if (t.dataset.p === 'ampliarMin') return arreglarMinimos(sel.id);
  if (t.dataset.p === 'equipar') return equipar([sel.id]);
  if (t.dataset.p === 'girar') return cambiar(() => { const m = proy.muebles.find((x) => x.id === sel.id); if (m) m.rot = ((m.rot || 0) + 90) % 360; });
  if (t.dataset.p === 'dupMueble') { const m = proy.muebles.find((x) => x.id === sel.id); const id = nuevoId('u'); cambiar(() => proy.muebles.push({ ...m, id, x: m.x + 4, y: m.y + 4 })); return seleccionar({ tipo: 'mueble', id }); }
  const m = sel && proy.muros.find((x) => x.id === sel.muro);
  if (!m) return;
  if (['abre', 'bisagra', 'alta'].includes(t.dataset.campo)) {
    const k = t.dataset.campo, tr = res.tramos.find((x) => x.abertura === t.dataset.ab), ab = m.aberturas.find((a) => a.id === t.dataset.ab);
    return cambiar(() => { if (k === 'alta') ab.alta = !tr.alta; else { ab.abre = tr.abre; ab.bisagra = tr.bisagra; ab[k] = 1 - ab[k]; } });
  }
  if (t.dataset.campo === 'borrar') return cambiar(() => { m.aberturas = m.aberturas.filter((a) => a.id !== t.dataset.ab); });
  if (t.dataset.p === 'agregar') {
    const ancho = t.dataset.tipo === 'ventana' ? 6 : 4, L = largoMuro(m);
    if (ancho > L) return aviso('El muro es muy corto.');
    const id = nuevoId('a');
    cambiar(() => m.aberturas.push({ id, tipo: t.dataset.tipo, pos: Math.max(0, Math.round((L - ancho) / 2)), ancho }), { fija: id });
    seleccionar({ tipo: 'abertura', muro: m.id, id });
  }
});

// ---------- sistema de construcción ----------
// El mismo plano se construye con losetas, bloque o concreto colado; el selector está en la barra, el resumen, los planos y los ajustes
const selectorSistema = () => `<select data-sel-sistema aria-label="Sistema de construcción">${Object.entries(SISTEMAS).map(([k, x]) => `<option value="${k}" ${k === sistemaDe(proy.config) ? 'selected' : ''}>${x.nombre}</option>`).join('')}</select>`;
document.addEventListener('change', (e) => {
  const s = e.target.closest('[data-sel-sistema]'); if (!s || !SISTEMAS[s.value] || s.value === sistemaDe(proy.config)) return;
  cambiar(() => { proy.config.sistema = s.value; }); hojaActiva = Math.min(hojaActiva, obtenerHojas().length - 1);
  toast(`${SISTEMAS[s.value].nombre}: cambiaron los planos, el presupuesto y el 3D`);
});

// ---------- panel lateral ----------
function pintarLateral() {
  const c = res.caja, area = cant.datos.areaInterior;
  $('#resumen').innerHTML = `
    <div class="kv"><span>Medidas</span><b>${c ? `${c.ancho.toFixed(2)} × ${c.fondo.toFixed(2)} m` : '—'}</b></div>
    <div class="kv"><span>Área de cuartos</span><b>${area.toFixed(1)} m²</b></div>
    ${cant.datos.areaTerr ? `<div class="kv"><span>Terrazas</span><b>${cant.datos.areaTerr.toFixed(1)} m²</b></div>` : ''}
    <div class="kv"><span>Sistema</span>${selectorSistema()}</div>
    ${sistemaDe(proy.config) === 'loseta' ? `<div class="kv"><span>Columnas · losetas</span><b>${res.columnas.length} · ${res.totalLosetas}</b></div>` : ''}
    <div class="kv"><span>Duración</span><b>${crono ? `${crono.semanas} semanas` : '—'}</b></div>
    <div class="kv grande"><span>Costo estimado</span><b>${usd(pres.usd)}</b></div>
    <div class="kv"><span>${cs(pres.total)}</span><b>${area ? usd(pres.usd / area) + '/m²' : ''}</b></div>`;
  $('#btnAlinear').hidden = !res.avisos.length;
  $('#btnMinimos').hidden = !cuartosChicos(proy).length;
  $('#btnEquipar').hidden = !sinAmueblar().length;
  const avisos = [...res.avisos.map((a) => a.msg), ...avisosLote, ...revision.filter((x) => x.nivel === 'error').map((x) => x.titulo + (x.detalle ? ' — ' + x.detalle : ''))];
  if (proy.muros.length && !proy.ambientes.length) avisos.push('Ponle nombre a los cuartos (tecla N) para calcular luces, tomas, baños y cocina.');
  if (pres.sinPrecio.length) avisos.push(`${pres.sinPrecio.length} materiales sin precio.`);
  if (pres.estimados.some((f) => /^(los_|columna)/.test(f.id))) avisos.push('Losetas y columnas con precio estimado: pon tu cotización de Concretera Total en Presupuesto.');
  $('#avisos').innerHTML = avisos.length ? avisos.map((a) => `<li>${icono('alerta', 15)}<span>${esc(a)}</span></li>`).join('') : `<li class="ok">${icono('check', 15)}<span>Todo cuadra con las losetas del catálogo.</span></li>`;
  $('#leyenda').innerHTML = LOSETAS.map((l) => `<li><i style="background:${l.color}"></i>${l.largo.toFixed(2)} m<b>${res.losetas[l.q]}</b></li>`).join('');
}

// Para planos que ya traían huecos: acomoda todas las puertas y ventanas de una vez (se puede deshacer)
$('#btnAlinear').addEventListener('click', () => {
  const p = structuredClone(proy.muros), n = al.alinear(p).length;
  if (n) cambiar(() => { proy.muros = p; });
  const quedan = res.avisos.length;
  toast(quedan ? `Quedan ${quedan} avisos: hay que mover un muro` : `Listo: ${n} puertas o ventanas acomodadas, sin huecos`);
});

function arreglarMinimos(id = null) {
  const p = structuredClone(proy), n = ampliarAlMinimo(p, id);
  if (n) cambiar(() => Object.assign(proy, p));
  const quedan = cuartosChicos(proy);
  toast(!id && quedan.length ? `Queda por ampliar: ${quedan.map((c) => c.nombre).join(', ')}` : n ? (n === 1 ? 'Cuarto ampliado a su medida mínima' : `${n} cuartos ampliados a su medida mínima`) : 'No se pudo ampliar: mueve un muro a mano');
}
$('#btnMinimos').addEventListener('click', () => arreglarMinimos());
$('#btnEquipar').addEventListener('click', () => equipar(sinAmueblar().map((a) => a.id)));

// ---------- opciones de herramienta ----------
function pintarOpciones() {
  const h = editor.herramienta, o = $('#opHerramienta');
  const ancho = (def) => `<span>Ancho</span><select id="anchoAbertura">${opcionesAncho(def, h === 'vano')}</select>`;
  const txt = {
    seleccionar: `${icono('seleccionar', 15)}<span>Seleccionar · Shift+clic agrega · arrastra en vacío para elegir varios</span>`,
    muro: `${icono('muro', 15)}<span>Muro · escribe el largo y Enter · se pega a esquinas cercanas</span>`,
    rect: `${icono('rect', 15)}<span>Cuarto de 4 muros · clic en dos esquinas</span>`,
    puerta: ancho(4), ventana: ancho(6), vano: ancho(8),
    ambiente: `${icono('nombre', 15)}<span>Clic dentro de un cuarto para nombrarlo</span>`,
    mueble: `<span>Mueble</span><select id="selMueble">${opcionesMuebles(editor.mueble)}</select><button class="btn-op" id="rotMueble" title="Girar (.)">${icono('rotar', 15)}${editor.rotMueble}°</button>`,
    terraza: `${icono('terraza', 15)}<span>Terraza o porche · clic en dos esquinas, pegada a una pared</span>`,
    lote: `${icono('lote', 15)}<span>Terreno · clic en dos esquinas (luego ajusta retiros en Propiedades)</span>`,
    borrar: `${icono('borrar', 15)}<span>Clic en lo que quieras borrar</span>`,
    mover: `${icono('mover', 15)}<span>Arrastra para mover la vista</span>`,
    cota: `${icono('cotaLibre', 15)}<span>Cota manual · clic en dos puntos (se pega a esquinas)</span>`,
    texto: `${icono('texto', 15)}<span>Nota · clic donde va el texto</span>`,
    punto: `<span>Punto</span><select id="selPunto">${Object.entries(PUNTOS).map(([k, v]) => `<option value="${k}" ${k === editor.tipoPunto ? 'selected' : ''}>${v}</option>`).join('')}</select><span>Rosado = cambiado a mano</span>`,
  };
  o.innerHTML = txt[h] || '';
  $('#selMueble')?.addEventListener('change', (e) => { editor.mueble = e.target.value; });
  $('#selPunto')?.addEventListener('change', (e) => { editor.tipoPunto = e.target.value; });
  $('#rotMueble')?.addEventListener('click', () => { editor.rotMueble = (editor.rotMueble + 90) % 360; pintarOpciones(); });
}

// ---------- piezas ----------
function pintarPiezas() {
  if (sistemaDe(proy.config) !== 'loseta') {
    const g = ['Fundaciones', 'Paredes', 'Viga corona y realce'].filter((k) => pres.cats[k]);
    $('#piezas').innerHTML = `<div class="hoja"><h2>Materiales de la estructura</h2><p class="sub">${esc(proy.nombre)} · ${esc(infoSistema(proy.config).descripcion)}</p>
      ${g.map((k) => `<h3>${esc(k)}</h3><table><thead><tr><th>Material</th><th class="n">Cantidad</th></tr></thead><tbody>${pres.cats[k].filas.map((f) => `<tr><td>${esc(f.nombre)}</td><td class="n">${f.cant.toLocaleString('es')} ${esc(f.unidad)}</td></tr>`).join('')}</tbody></table>`).join('')}
      <p class="nota">Este sistema no usa piezas prefabricadas. Para volver a losetas, cambia el sistema en la barra de arriba.</p></div>`;
    return;
  }
  const d = desglose(res, proy.config), cfg = proy.config;
  $('#piezas').innerHTML = `<div class="hoja">
    <h2>Pedido de piezas</h2><p class="sub">${esc(proy.nombre)} · sistema Concretera Total</p>
    <div class="tarjetas"><div><span>Losetas</span><b>${d.totalLosetas}</b><small> piezas</small></div><div><span>Columnas 13×13</span><b>${d.totalColumnas + (cant.datos.postesT || 0)}</b><small> de ${d.largoColumna}</small></div><div><span>Peso total</span><b>${(d.pesoLosetas / 1000).toFixed(1)}</b><small> toneladas</small></div><div><span>Filas por pared</span><b>${d.filas}</b><small> de ${cfg.altoLoseta} m</small></div></div>
    <table><thead><tr><th>Loseta</th><th class="n">Cantidad</th><th class="n">Peso c/u</th><th class="n">Peso total</th></tr></thead>
    <tbody>${d.losetas.map((l) => `<tr><td><span style="display:inline-block;width:20px;height:8px;background:${l.color};border-radius:2px;margin-right:8px"></span>${l.medida}</td><td class="n">${l.cantidad}</td><td class="n">${l.pesoU} kg</td><td class="n">${l.peso.toLocaleString('es')} kg</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td class="n">${d.totalLosetas}</td><td></td><td class="n">${d.pesoLosetas.toLocaleString('es')} kg</td></tr></tfoot></table>
    <table><thead><tr><th>Columna pretensada 13 × 13 cm</th><th class="n">Cantidad</th></tr></thead>
    <tbody>${d.columnas.map((k) => `<tr><td>${k.tipo}</td><td class="n">${k.cantidad}</td></tr>`).join('')}${cant.datos.postesT ? `<tr><td>Postes de terraza</td><td class="n">${cant.datos.postesT}</td></tr>` : ''}</tbody>
    <tfoot><tr><td>Total (largo ${d.largoColumna})</td><td class="n">${d.totalColumnas + (cant.datos.postesT || 0)}</td></tr></tfoot></table>
    <p class="nota">Losetas de ${cfg.altoLoseta} m de alto y ${cfg.gruesoLoseta} m de grueso. Confirma con Concretera Total qué letra (A–F) es cada forma de columna.</p>
  </div>`;
}

// ---------- planos ----------
function pintarPlanos() {
  const hs = obtenerHojas();
  if (!hs.length) { $('#hojaSvg').innerHTML = '<div class="info">Dibuja la casa primero.</div>'; $('#listaHojas').innerHTML = ''; return; }
  hojaActiva = Math.min(hojaActiva, hs.length - 1);
  $('#listaHojas').innerHTML = `<div class="sis-planos"><span>Sistema de construcción</span>${selectorSistema()}<small>${esc(infoSistema(proy.config).descripcion)}</small></div>` + hs.map((h, i) => `<button data-hoja="${i}" class="hoja ${i === hojaActiva ? 'activa' : ''}"><b>${h.codigo}</b>${esc(h.titulo)}</button>`).join('')
    + `<div class="exportar">${boton('Todo en PDF', 'pdf', 'data-accion="pdf"', 'btn-primario')}${boton('AutoCAD (.dxf)', 'cad', 'data-accion="dxf"')}${boton('Revit (.ifc)', 'bim', 'data-accion="ifc"')}</div>`;
  const h = hs[hojaActiva];
  $('#hojaSvg').innerHTML = `<div class="papel lamina">${laminaSVG(proy, h, hojaActiva + 2, hs.length + (sistemaDe(proy.config) === 'loseta' ? 3 : 2) + (revision.length ? 1 : 0))}</div>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-hoja]'); if (!b) return; hojaActiva = Number(b.dataset.hoja); pintarPlanos(); });
// Un clic en la lámina la agranda en ese punto; otro clic la vuelve a mostrar entera
$('#hojaSvg').addEventListener('click', (e) => {
  const p = e.target.closest('.papel'); if (!p) return;
  const c = $('#hojaSvg'), r = p.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
  p.classList.toggle('grande');
  c.scrollLeft = p.offsetLeft - c.offsetLeft + p.offsetWidth * fx - c.clientWidth / 2; c.scrollTop = p.offsetTop - c.offsetTop + p.offsetHeight * fy - c.clientHeight / 2;
});

// ---------- presupuesto ----------
function barrasCategorias() {
  const partes = [...Object.entries(pres.cats).map(([k, g]) => [k, g.total]), ['Imprevistos', pres.imprevistos], ['Utilidad', pres.utilidad || 0]].filter(([, v]) => v > 0);
  return `<div class="barras-cat">${partes.map(([k, v]) => `<div title="${k}: ${cs(v)}" style="width:${(v / pres.total) * 100}%;background:${COLORES_CAT[k] || '#94a3b8'}"></div>`).join('')}</div>
    <div class="leyenda-cat">${partes.map(([k, v]) => `<span><i style="background:${COLORES_CAT[k] || '#94a3b8'}"></i>${k} ${((v / pres.total) * 100).toFixed(0)} %</span>`).join('')}</div>`;
}
const TIENDAS = { 'El Halcón': 'https://www.elhalcon.com.ni', 'El Constructor (Rivas)': 'https://calculadorasdeobra.com/precios-materiales-rivas/', SINSA: 'https://www.sinsa.com.ni', 'Ferretería Jenny': 'https://www.ferreteriajenny.com' };
const us2 = (n) => 'US$ ' + n.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Lo que incluye la casa llave en mano, para prender y apagar sin salir del presupuesto
const INCLUYE = [
  ['altoMuro', 'Altura de las paredes', [[3, '3.00 m'], [2.5, '2.50 m']]],
  ['repello', 'Repello y fino', [[1, 'Sí'], [0, 'No']]], ['cielo', 'Cielo raso', [['pvc', 'PVC'], ['gypsum', 'Gypsum'], ['no', 'No']]], ['ceramica', 'Piso cerámico', [[1, 'Sí'], [0, 'No']]],
  ['formaleta', 'Formaleta', [['alquilada', 'Alquilada'], ['madera', 'De plywood']], 'colado'], ['pintura', 'Pintura', [[1, 'Sí'], [0, 'No']]],
  ['solera', 'Viga corona', [['metalica', 'Metálica 6"×2"'], ['concreto', 'Concreto 15×15']], 'loseta'], ['realce', 'Subir el techo con recuadro metálico', [[0, 'No'], [0.6, '+0.60 m'], [0.3, '+0.30 m']]], ['muebleCocina', 'Mueble de cocina', [[1, 'Sí'], [0, 'No']]], ['aislante', 'Aislante bajo el zinc', [[1, 'Sí'], [0, 'No']]], ['canales', 'Canales de lluvia', [[1, 'Sí'], [0, 'No']]], ['acera', 'Acera perimetral', [[1, 'Sí'], [0, 'No']]], ['agua', 'Tanque de agua', [['tanque', 'Elevado 1100 L'], ['cisterna', 'Cisterna y bomba'], ['no', 'No']]],
  ['verjas', 'Verjas en ventanas', [[1, 'Sí'], [0, 'No']]], ['permisos', 'Permiso y firma de planos', [[0, 'Aparte'], [1, 'Incluir']]], ['estudioSuelo', 'Estudio de suelo', [[0, 'Aparte'], [1, 'Incluir']]],
];
// La misma casa con cada sistema de pared y cada nivel de acabado; un clic en el precio la cambia
function tablaSistemas() {
  const cfg = proy.config, sis = sistemaDe(cfg), niv = nivelDe(cfg), area = cant.datos.areaInterior;
  if (!area) return '';
  const costo = (sistema, n) => { const q = { ...proy, config: { ...cfg, sistema, ...(n ? NIVELES[n].cfg : {}) } }, c = calcularCantidades(q, res, amb, inst); return presupuesto(c.items, q, area).usd; };
  const cols = [...Object.keys(NIVELES), ...(niv ? [] : [null])];
  return `<h3>La misma casa con otro sistema o acabado</h3><p class="nota">Toca un precio para cambiar toda la casa: presupuesto, planos, 3D y lista de compras.</p>
    <div class="tabla-ancha"><table class="sistemas"><thead><tr><th>Sistema de paredes</th>${cols.map((n) => `<th class="n">${n ? NIVELES[n].nombre : 'A tu medida'}</th>`).join('')}</tr></thead>
    <tbody>${Object.entries(SISTEMAS).map(([k, x]) => `<tr><td><b>${x.nombre}</b><small>${x.nota}</small></td>${cols.map((n) => { const v = costo(k, n), act = k === sis && n === niv; return `<td class="n"><button type="button" data-sistema="${k}" data-nivel="${n || ''}" class="${act ? 'activa' : ''}" aria-pressed="${act}"><b>${usd(v)}</b><small>${usd(v / area)}/m²</small></button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <ul class="niveles">${Object.values(NIVELES).map((n) => `<li><b>${n.nombre}:</b> ${n.que}</li>`).join('')}</ul>`;
}
function pintarCostos() {
  const P = preciosDe(proy), cfg = proy.config, area = cant.datos.areaInterior, tc = cfg.tipoCambio;
  const fila = (f) => {
    const estim = pres.estimados.some((x) => x.id === f.id), url = TIENDAS[f.fuente];
    return `<tr class="${f.mo ? 'mo' : ''}"><td>${f.mo ? '<span class="etq-mo">Mano de obra</span> ' : ''}${esc(f.nombre)}</td><td class="n">${f.cant.toLocaleString('es')} ${esc(f.unidad)}</td>
      <td class="n"><input class="precio ${!f.precio || estim ? 'cero' : ''}" aria-label="Precio de ${esc(f.nombre)}" type="number" min="0" step="0.01" data-precio="${f.id}" value="${P[f.id]?.precio ?? 0}"></td>
      <td class="fuente">${url ? `<a href="${url}" target="_blank" rel="noopener">${f.fuente}</a>` : estim ? '<span style="color:var(--aviso)">≈ Estimado</span>' : f.fuente}</td>
      <td class="n">${f.precio ? cs(f.total) : '<i style="color:var(--aviso)">cotizar</i>'}</td><td class="n">${us2(f.total / tc)}</td></tr>`;
  };
  const secciones = Object.entries(pres.cats).map(([cat, g], i) => `<details class="seccion" data-sec="${esc(cat)}" ${seccionesAbiertas.has(cat) ? 'open' : ''}><summary><i style="background:${COLORES_CAT[cat]}"></i><span class="tit"><b>${i + 1}. ${esc(cat)}</b><small>${esc(queSeccion(cat, cfg))}</small></span>
      <span class="montos"><small>Material ${cs(g.materiales)}</small><small>Mano de obra ${cs(g.manoObra)}</small></span><span class="monto"><b>${usd(g.total / tc)}</b><small>${cs(g.total)}</small></span></summary>
      <table><thead><tr><th>Concepto</th><th class="n">Cantidad</th><th class="n">Precio unit. C$</th><th>Fuente</th><th class="n">Total C$</th><th class="n">Total US$</th></tr></thead><tbody>${g.filas.map(fila).join('')}${g.mo.map(fila).join('')}</tbody></table></details>`).join('');
  const total = (t, v, k = '') => `<tr class="${k}"><td>${t}</td><td class="n">${cs(v)}</td><td class="n">${usd(v / tc)}</td></tr>`;
  $('#costos').innerHTML = `<div class="hoja">
    <h2>Presupuesto: ${esc(infoSistema(cfg).nombre.toLowerCase())}, ${nivelDe(cfg) ? NIVELES[nivelDe(cfg)].nombre.toLowerCase() : 'a tu medida'}</h2><p class="sub">${esc(proy.nombre)} · ${area.toFixed(1)} m² de vivienda${cant.datos.areaTerr ? ` + ${cant.datos.areaTerr.toFixed(1)} m² de terraza` : ''} · dólar a C$ ${tc}</p>
    <div class="tarjetas">
      <div class="destacada"><span>Total</span><b>${usd(pres.usd)}</b><small>${cs(pres.total)} · ${area ? usd(pres.usd / area) : '—'}/m²</small></div>
      <div><span>Materiales</span><b>${usd(pres.materiales / tc)}</b><small>${cs(pres.materiales)}</small></div>
      <div><span>Mano de obra</span><b>${usd(pres.manoObra / tc)}</b><small>${cs(pres.manoObra)} · ${pres.total ? Math.round(pres.manoObra / pres.total * 100) : 0} % del total</small></div>
      <div><span>Imprevistos (${cfg.imprevistos} %)</span><b>${usd(pres.imprevistos / tc)}</b><small>${cs(pres.imprevistos)}</small></div>
      ${pres.utilidad ? `<div><span>Utilidad (${cfg.utilidad} %)</span><b>${usd(pres.utilidad / tc)}</b><small>${cs(pres.utilidad)}</small></div>` : ''}
    </div>
    ${barrasCategorias()}
    ${tablaSistemas()}
    <h3>Qué incluye la casa</h3>
    <div class="incluye">${INCLUYE.filter((x) => !x[3] || x[3] === sistemaDe(cfg)).map(([k, t, ops]) => `<label>${t}<select data-incluye="${k}">${ops.map(([v, x]) => `<option value="${v}" ${String(cfg[k]) === String(v) ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="cab-secciones"><h3>Secciones de la obra</h3>${boton('Abrir todas', '', 'data-secciones="abrir"')}${boton('Cerrar todas', '', 'data-secciones="cerrar"')}</div>
    ${secciones}
    <table class="totales"><tbody>${total('Materiales', pres.materiales)}${total('Mano de obra', pres.manoObra)}${total(`Imprevistos ${cfg.imprevistos} %`, pres.imprevistos)}${pres.utilidad ? total(`Utilidad ${cfg.utilidad} %`, pres.utilidad) : ''}</tbody><tfoot>${total('TOTAL', pres.total)}</tfoot></table>
    <p class="nota">Para comparar: Arcon (Nicaragua) estima US$ 390/m² para una casa prefabricada de 80 m², y una guía de noviembre de 2026 da US$ 250 a 350/m² la económica y 400 a 550/m² la estándar con cielo y cerámica. Precios publicados en línea en ${FECHA_PRECIOS} por SINSA, Ferretería Jenny, El Halcón y El Constructor; casi ninguna tienda indica si incluye IVA. ${pres.estimados.length ? `<b>≈ Estimado</b>: ${pres.estimados.length} renglones sin precio publicado (losetas, columnas, mano de obra, hierro y trámites) que suman ${cs(pres.estimados.reduce((a, f) => a + f.total, 0))}. Cámbialos por tu cotización de Concretera Total (WhatsApp +505 8851-5019) y de tu maestro de obra.` : ''}</p>
    <div class="botones">${boton('Guardar como precios por defecto', 'guardar', 'data-accion="preciosDefecto"', 'btn-primario')}${boton('Usar precios por defecto', 'deshacer', 'data-accion="usarDefecto"')}${boton('Dólar, imprevistos y utilidad', 'ajustes', 'data-accion="config"')}${boton('Cotización (PDF)', 'cotizacion', 'data-accion="cotizacion"')}${boton('Excel (.csv)', 'csv', 'data-accion="csv"')}</div>
    <div class="botones">${boton('Importar precios (Excel .csv)', 'subir', 'data-accion="importarPrecios"')}${boton('Plantilla de precios', 'csv', 'data-accion="plantillaPrecios"')}${almacen.tipo === 'servidor' ? boton('Historial de precios', 'historial', 'data-accion="historialPrecios"') : ''}</div>
  </div>`;
}
const seccionesAbiertas = new Set();
$('#costos').addEventListener('toggle', (e) => { const k = e.target.dataset?.sec; if (k) { if (e.target.open) seccionesAbiertas.add(k); else seccionesAbiertas.delete(k); } }, true);
$('#costos').addEventListener('click', (e) => { const b = e.target.closest('[data-secciones]'); if (b) document.querySelectorAll('#costos details').forEach((d) => { d.open = b.dataset.secciones === 'abrir'; }); });
$('#costos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sistema]'); if (!b) return;
  const { sistema, nivel } = b.dataset;
  cambiar(() => Object.assign(proy.config, { sistema }, nivel ? NIVELES[nivel].cfg : {}));
  toast(`${SISTEMAS[sistema].nombre}${nivel ? ', ' + NIVELES[nivel].nombre.toLowerCase() : ''}`);
});
$('#costos').addEventListener('change', (e) => { const k = e.target.dataset.incluye; if (k) cambiar(() => { proy.config[k] = typeof CONFIG_INICIAL[k] === 'string' ? e.target.value : Number(e.target.value); }); });
function presupuestoCSV() {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`, num = (v) => String(Math.round(v * 100) / 100).replace('.', ','), tc = proy.config.tipoCambio;
  const l = [['Sección', 'Tipo', 'Concepto', 'Cantidad', 'Unidad', 'Precio unitario C$', 'Total C$', 'Total US$', 'Fuente'].map(q).join(';')];
  for (const [cat, g] of Object.entries(pres.cats)) {
    for (const f of [...g.filas, ...g.mo]) l.push([q(cat), q(f.mo ? 'Mano de obra' : 'Material'), q(f.nombre), num(f.cant), q(f.unidad), num(f.precio), num(f.total), num(f.total / tc), q(f.fuente || '')].join(';'));
    l.push([q(cat), q('Subtotal'), '', '', '', '', num(g.total), num(g.total / tc), ''].join(';'));
  }
  for (const [t, v] of [['Materiales', pres.materiales], ['Mano de obra', pres.manoObra], [`Imprevistos ${proy.config.imprevistos} %`, pres.imprevistos], [`Utilidad ${proy.config.utilidad || 0} %`, pres.utilidad || 0], ['TOTAL', pres.total]]) l.push([q(''), q(t), '', '', '', '', num(v), num(v / tc), ''].join(';'));
  return '\ufeff' + l.join('\r\n');
}
document.addEventListener('change', (e) => { const id = e.target.dataset?.precio; if (!id) return; const v = Number(e.target.value); cambiar(() => { proy.precios[id] = isFinite(v) && v >= 0 ? v : 0; }); });

// ---------- revisión técnica ----------
function pintarRevision() {
  const ic = { ok: 'check', aviso: 'alerta', error: 'alerta', info: 'info' };
  const n = (k) => revision.filter((x) => x.nivel === k).length;
  const grupos = {};
  for (const r of revision) (grupos[r.area] ||= []).push(r);
  const orden = { error: 0, aviso: 1, info: 2, ok: 3 };
  $('#revision').innerHTML = `<div class="hoja">
    <h2>Revisión técnica</h2><p class="sub">Revisión automática de arquitectura, estructura, instalaciones y terreno, con valores de referencia usuales en Nicaragua. No reemplaza la firma de un profesional colegiado.</p>
    <div class="tarjetas"><div><span>Errores</span><b style="color:var(--peligro)">${n('error')}</b></div><div><span>Avisos</span><b style="color:var(--aviso)">${n('aviso')}</b></div><div><span>Correctos</span><b style="color:var(--ok)">${n('ok')}</b></div><div><span>Notas</span><b>${n('info')}</b></div></div>
    ${Object.entries(grupos).map(([g, items]) => `<div class="rev-grupo">${g}</div>${items.sort((a, b) => orden[a.nivel] - orden[b.nivel]).map((r) => `<div class="rev ${r.nivel}">${icono(ic[r.nivel], 18)}<div><b>${esc(r.titulo)}</b>${r.detalle ? `<span>${esc(r.detalle)}</span>` : ''}</div></div>`).join('')}`).join('')}
  </div>`;
}

// ---------- obra: cronograma, pagos y comparar ----------
let obraTab = 'cronograma';
function pintarObra() {
  if (!crono) { $('#obra').innerHTML = '<div class="hoja"><h2>Obra</h2><p class="sub">Dibuja la casa primero.</p></div>'; return; }
  const pest = [['cronograma', 'Cronograma', 'calendario'], ['control', 'Control de gastos y avance', 'obra'], ['compras', 'Lista de compras', 'carrito']];
  const cab = `<div class="segmento sub-pest">${pest.map(([k, t, ic]) => `<button data-obra="${k}" class="${obraTab === k ? 'activa' : ''}">${icono(ic, 15)}${t}</button>`).join('')}</div>`;
  const cuerpo = obraTab === 'control' ? htmlControl() : obraTab === 'compras' ? htmlCompras() : htmlCronograma();
  $('#obra').innerHTML = `<div class="hoja">${cab}${cuerpo}</div>`;
}
const fCorta = (d) => d.toLocaleDateString('es', { day: '2-digit', month: 'short' });
function htmlCronograma() {
  const anchoDia = 100 / crono.totalDias;
  const cab = Array.from({ length: crono.semanas }, (_, i) => `<span style="left:${(i * 6 + 3) * anchoDia}%">S${i + 1}</span>`).join('');
  const filas = crono.etapas.map((e) => `<div class="fila"><span>${esc(e.nombre)}</span><div class="pista" style="--dia:${anchoDia}%"><div class="barra-g" style="left:${e.ini * anchoDia}%;width:${Math.max(e.dias * anchoDia, 1.5)}%;background:${e.color}">${e.dias} d</div></div><span style="color:var(--texto2);font-size:12px">${fCorta(e.desde)} – ${fCorta(e.hasta)}</span></div>`).join('');
  const max = Math.max(...crono.flujo.map((x) => x.monto)) || 1;
  const W = 900, H = 200, bw = W / crono.flujo.length;
  const barras = crono.flujo.map((x, i) => { const h = (x.monto / max) * (H - 40); return `<rect x="${i * bw + bw * 0.18}" y="${H - 22 - h}" width="${bw * 0.64}" height="${h}" rx="4" fill="#2563eb"/><text x="${i * bw + bw / 2}" y="${H - 6}" font-size="12" text-anchor="middle" fill="currentColor">S${x.semana}</text><text x="${i * bw + bw / 2}" y="${H - 28 - h}" font-size="10.5" text-anchor="middle" fill="currentColor">${Math.round(x.monto / 1000)}k</text>`; }).join('');
  const linea = crono.flujo.map((x, i) => `${i * bw + bw / 2},${H - 22 - (x.acumulado / pres.total) * (H - 40)}`).join(' ');
  return `<h2>Cronograma de obra</h2><p class="sub">Del ${crono.inicio.toLocaleDateString('es')} al ${crono.finFecha.toLocaleDateString('es')} · ${crono.totalDias} días hábiles con ${crono.cuadrilla} trabajadores</p>
    <div class="botones">${boton('Fecha de inicio y cuadrilla', 'calendario', 'data-accion="config"')}${boton('Comparar con otro proyecto', 'comparar', 'data-accion="comparar"')}</div>
    <div class="gantt"><div class="fila"><span></span><div class="cab-g">${cab}</div><span></span></div>${filas}</div>
    <h3>Flujo de pagos por semana</h3>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;color:var(--texto2)">${barras}<polyline points="${linea}" fill="none" stroke="#f59e0b" stroke-width="2.5"/></svg>
    <div class="leyenda-cat"><span><i style="background:#2563eb"></i>Pago de la semana (miles de C$)</span><span><i style="background:#f59e0b"></i>Acumulado</span></div>
    <table><thead><tr><th>Semana</th><th>Desde</th><th class="n">Pago</th><th class="n">Acumulado</th></tr></thead><tbody>${crono.flujo.map((x) => `<tr><td>S${x.semana}</td><td>${fCorta(x.desde)}</td><td class="n">${cs(x.monto)}</td><td class="n">${cs(x.acumulado)}</td></tr>`).join('')}</tbody></table>
    <p class="nota">Rendimientos aproximados para cuadrillas con experiencia. Días hábiles de lunes a sábado; ajusta la cuadrilla y la fecha en Ajustes.</p>`;
}
// Control de obra: gastos reales contra presupuesto y avance físico por etapa (valor ganado)
function datosControl() {
  const ob = proy.obra || {}, gastos = ob.gastos || [], avance = ob.avance || {};
  const porEtapa = crono.etapas.map((e) => {
    const gastado = gastos.filter((g) => g.etapa === e.id).reduce((a, g) => a + g.monto, 0);
    const av = Math.min(100, Math.max(0, Number(avance[e.id]) || 0));
    return { ...e, gastado, av, ganado: e.costo * av / 100 };
  });
  const sinEtapa = gastos.filter((g) => !crono.etapas.some((e) => e.id === g.etapa)).reduce((a, g) => a + g.monto, 0);
  const gastado = gastos.reduce((a, g) => a + g.monto, 0), ganado = porEtapa.reduce((a, e) => a + e.ganado, 0);
  const avanceFis = pres.total ? ganado / pres.total * 100 : 0;
  const proyeccion = ganado > 0 ? gastado / ganado * pres.total : null;
  return { gastos, porEtapa, sinEtapa, gastado, ganado, avanceFis, proyeccion };
}
function htmlControl() {
  const d = datosControl();
  const hoy = new Date().toISOString().slice(0, 10);
  const estado = (e) => !e.gastado && !e.av ? '<span class="chip">sin iniciar</span>' : e.gastado > e.ganado * 1.1 && e.gastado - e.ganado > 2000 ? '<span class="chip mal">gasta de más</span>' : e.av >= 100 ? '<span class="chip bien">terminada</span>' : '<span class="chip">en curso</span>';
  // curva S: planificado vs real por semana
  const W = 900, H = 220, n = crono.semanas, X = (i) => 40 + (i / Math.max(1, n)) * (W - 60), Yv = (v) => H - 24 - (v / Math.max(pres.total, d.gastado, 1)) * (H - 44);
  const plan = [`${X(0)},${Yv(0)}`, ...crono.flujo.map((x, i) => `${X(i + 1)},${Yv(x.acumulado)}`)].join(' ');
  const real = []; let acum = 0;
  const semana = (f) => Math.floor((new Date(f + 'T12:00:00') - crono.inicio) / (7 * 864e5));
  const porSem = {}; for (const g of d.gastos) { const k = Math.max(0, semana(g.fecha)); porSem[k] = (porSem[k] || 0) + g.monto; }
  const ult = Math.max(-1, ...Object.keys(porSem).map(Number));
  real.push(`${X(0)},${Yv(0)}`); for (let i = 0; i <= ult; i++) { acum += porSem[i] || 0; real.push(`${X(i + 1)},${Yv(acum)}`); }
  const ejes = Array.from({ length: n + 1 }, (_, i) => `<text x="${X(i)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="currentColor">${i ? 'S' + i : ''}</text>`).join('');
  return `<h2>Control de gastos y avance</h2><p class="sub">Anota lo que pagas y el avance de cada etapa. El sistema compara contra el presupuesto y te avisa si una etapa se está pasando.</p>
    <div class="tarjetas"><div><span>Presupuesto</span><b>${cs(pres.total)}</b></div><div><span>Gastado</span><b>${cs(d.gastado)}</b><span>${pres.total ? (d.gastado / pres.total * 100).toFixed(0) : 0} % del presupuesto</span></div><div><span>Avance físico</span><b>${d.avanceFis.toFixed(0)} %</b></div>
      <div><span>Costo final proyectado</span><b style="color:${d.proyeccion && d.proyeccion > pres.total * 1.03 ? 'var(--peligro)' : 'var(--ok)'}">${d.proyeccion ? cs(d.proyeccion) : '—'}</b><span>${d.proyeccion ? (d.proyeccion > pres.total ? 'por encima' : 'dentro') + ' del presupuesto' : 'anota avance para calcular'}</span></div></div>
    <table class="tabla-obra"><thead><tr><th>Etapa</th><th class="n">Presupuesto</th><th class="n">Gastado</th><th class="n">Avance</th><th class="n">Valor del avance</th><th class="n">Diferencia</th><th></th></tr></thead><tbody>
    ${d.porEtapa.map((e) => `<tr><td><i class="punto-c" style="background:${e.color}"></i>${esc(e.nombre)}</td><td class="n">${cs(e.costo)}</td><td class="n">${cs(e.gastado)}</td><td class="n"><input type="number" min="0" max="100" step="5" data-avance="${e.id}" value="${e.av}" class="mini-num"> %</td><td class="n">${cs(e.ganado)}</td><td class="n" style="color:${e.gastado - e.ganado > 0 ? 'var(--peligro)' : 'var(--ok)'}">${e.gastado || e.ganado ? (e.gastado - e.ganado > 0 ? '+' : '') + cs(e.gastado - e.ganado) : '—'}</td><td>${estado(e)}</td></tr>`).join('')}
    ${d.sinEtapa ? `<tr><td>Otros gastos</td><td></td><td class="n">${cs(d.sinEtapa)}</td><td colspan="4"></td></tr>` : ''}</tbody></table>
    <h3>Curva S: planificado contra real</h3>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;color:var(--texto2)"><line x1="40" y1="${H - 24}" x2="${W - 20}" y2="${H - 24}" stroke="currentColor" stroke-opacity=".3"/>${ejes}<polyline points="${plan}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="6 4"/>${real.length > 1 ? `<polyline points="${real.join(' ')}" fill="none" stroke="#db2777" stroke-width="3"/>` : ''}</svg>
    <div class="leyenda-cat"><span><i style="background:#2563eb"></i>Planificado (acumulado)</span><span><i style="background:#db2777"></i>Gastado real (acumulado)</span></div>
    <h3>Registrar un gasto</h3>
    <form id="formGasto" class="form-gasto">
      <input name="fecha" type="date" value="${hoy}" required>
      <select name="etapa">${crono.etapas.map((e) => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('')}<option value="otro">Otros</option></select>
      <input name="concepto" placeholder="Concepto (ej. 40 bolsas de cemento)" required>
      <input name="proveedor" placeholder="Proveedor o trabajador" list="listaProv">
      <datalist id="listaProv">${Object.values(PROVEEDORES).map((p) => `<option>${esc(p.nombre)}</option>`).join('')}<option>Planilla semanal</option></datalist>
      <input name="monto" type="number" min="0" step="0.01" placeholder="Monto C$" required>
      <button class="btn-primario">${icono('mas', 15)}Agregar</button>
    </form>
    ${d.gastos.length ? `<table><thead><tr><th>Fecha</th><th>Etapa</th><th>Concepto</th><th>Proveedor</th><th class="n">Monto</th><th></th></tr></thead><tbody>
    ${[...d.gastos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((g) => `<tr><td>${esc(g.fecha)}</td><td>${esc(crono.etapas.find((e) => e.id === g.etapa)?.nombre || 'Otros')}</td><td>${esc(g.concepto)}</td><td>${esc(g.proveedor || '')}</td><td class="n">${cs(g.monto)}</td><td><button class="icono-btn" data-borrar-gasto="${g.id}" title="Borrar">${icono('cerrar', 14)}</button></td></tr>`).join('')}</tbody></table>
    <div class="botones">${boton('Gastos en Excel (.csv)', 'csv', 'data-obra-acc="csvGastos"')}</div>` : '<p class="nota">Todavía no hay gastos registrados.</p>'}`;
}
function htmlCompras() {
  const grupos = listaCompras(pres, proy);
  const opc = (f, k) => Object.entries(PROVEEDORES).map(([c, p]) => `<option value="${c}" ${c === k ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('');
  return `<h2>Lista de compras por proveedor</h2><p class="sub">Cantidades redondeadas a unidades de compra. Marca lo que ya compraste; el pedido de WhatsApp solo incluye lo pendiente.</p>
    <div class="botones">${boton('Lista de compras (PDF)', 'pdf', 'data-obra-acc="pdfCompras"', 'btn-primario')}</div>
    ${grupos.map((g) => {
      const pend = g.filas.filter((f) => !f.comprado).length;
      return `<div class="grupo-compra"><div class="cab-compra"><div><b>${esc(g.nombre)}</b><span>${esc(g.nota)} · ${g.filas.length} materiales · ${pend} pendientes · ${cs(g.total)}</span></div>
      ${g.clave !== 'servicios' ? `<div class="botones">${boton('Copiar pedido', 'copiar', `data-copiar-pedido="${g.clave}"`)}<a class="btn" target="_blank" rel="noopener" href="${enlaceWhatsApp(g, proy)}">${icono('mensaje', 15)}WhatsApp${g.wa ? ' ' + esc(g.nombre) : ''}</a></div>` : ''}</div>
      <table><tbody>${g.filas.map((f) => `<tr class="${f.comprado ? 'comprado' : ''}"><td style="width:28px"><input type="checkbox" data-comprado="${f.id}" ${f.comprado ? 'checked' : ''}></td><td>${esc(f.nombre)}</td><td class="n"><b>${Number.isInteger(f.pedir) ? f.pedir : f.pedir.toFixed(1)}</b> ${esc(f.unidad || '')}</td><td class="n">${f.precio ? cs(f.total) : '<i style="color:var(--aviso)">cotizar</i>'}</td><td style="width:180px"><select data-prov="${f.id}" class="sel-prov">${opc(f, g.clave)}</select></td></tr>`).join('')}</tbody></table></div>`;
    }).join('')}`;
}
$('#obra').addEventListener('click', async (e) => {
  const t = e.target.closest('button,a'); if (!t) return;
  if (t.dataset.obra) { obraTab = t.dataset.obra; return pintarObra(); }
  if (t.dataset.borrarGasto) return cambiar(() => { proy.obra.gastos = proy.obra.gastos.filter((g) => g.id !== t.dataset.borrarGasto); });
  if (t.dataset.copiarPedido) {
    const g = listaCompras(pres, proy).find((x) => x.clave === t.dataset.copiarPedido);
    try { await navigator.clipboard.writeText(textoWhatsApp(g, proy)); toast('Pedido copiado: pégalo en WhatsApp o correo'); } catch { prompt('Copia el pedido:', textoWhatsApp(g, proy)); }
    return;
  }
  const acc = t.dataset.obraAcc, base = nombreArchivo(proy.nombre);
  if (acc === 'pdfCompras') return descargar(base + '_compras.pdf', comprasPDF(listaCompras(pres, proy), proy));
  if (acc === 'csvGastos') {
    const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
    const l = ['Fecha;Etapa;Concepto;Proveedor;Monto C$', ...(proy.obra?.gastos || []).map((g) => [g.fecha, q(crono.etapas.find((x) => x.id === g.etapa)?.nombre || 'Otros'), q(g.concepto), q(g.proveedor || ''), g.monto.toFixed(2).replace('.', ',')].join(';'))];
    return descargar(base + '_gastos.csv', '﻿' + l.join('\n'), 'text/csv;charset=utf-8');
  }
});
$('#obra').addEventListener('submit', (e) => {
  if (e.target.id !== 'formGasto') return;
  e.preventDefault();
  const f = new FormData(e.target), monto = Number(f.get('monto'));
  if (!(monto > 0)) return;
  cambiar(() => { proy.obra ||= {}; (proy.obra.gastos ||= []).push({ id: nuevoId('g'), fecha: f.get('fecha'), etapa: f.get('etapa'), concepto: String(f.get('concepto')).trim(), proveedor: String(f.get('proveedor') || '').trim(), monto }); });
  toast('Gasto registrado');
});
$('#obra').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.avance) return cambiar(() => { proy.obra ||= {}; (proy.obra.avance ||= {})[t.dataset.avance] = Math.min(100, Math.max(0, Number(t.value) || 0)); });
  if (t.dataset.comprado) return cambiar(() => { proy.compras ||= {}; (proy.compras.comprado ||= {})[t.dataset.comprado] = t.checked; if (!t.checked) delete proy.compras.comprado[t.dataset.comprado]; });
  if (t.dataset.prov) return cambiar(() => { proy.compras ||= {}; (proy.compras.proveedor ||= {})[t.dataset.prov] = t.value; });
});
async function abrirComparar(elegir) {
  const dlg = $('#dlgComparar');
  const lista = (await almacen.listar()).filter((p) => p.id !== proyId);
  const vers = proyId ? await almacen.versiones(proyId).catch(() => []) : [];
  $('#selComparar').innerHTML = (lista.length ? `<optgroup label="Otros proyectos">${lista.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</optgroup>` : '')
    + (vers.length ? `<optgroup label="Versiones de este proyecto">${vers.map((v) => `<option value="v:${v.id}">${esc(v.nombre)} · ${new Date(v.fecha).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}</option>`).join('')}</optgroup>` : '')
    || '<option value="">(no hay otros proyectos ni versiones)</option>';
  if (elegir) $('#selComparar').value = elegir;
  dlg.showModal();
  const comparar = async () => {
    const id = $('#selComparar').value; if (!id) { $('#tablaComparar').innerHTML = '<p class="nota">Crea otro proyecto o guarda una versión para comparar.</p>'; return; }
    const otro = prepararProyecto(id.startsWith('v:') ? await almacen.abrirVersion(proyId, id.slice(2)) : await almacen.abrir(id));
    if (id.startsWith('v:')) otro.nombre = 'Versión: ' + ($('#selComparar').selectedOptions[0]?.textContent || '');
    const r2 = calcular(otro), a2 = detectarAmbientes(otro, r2), i2 = calcularInstalaciones(otro, r2, a2), c2 = calcularCantidades(otro, r2, a2, i2), p2 = presupuesto(c2.items, otro, c2.datos.areaInterior);
    const cr2 = r2.caja ? calcularCronograma(otro, r2, i2, c2, p2) : null;
    const filasC = [
      ['Área de vivienda', cant.datos.areaInterior, c2.datos.areaInterior, (v) => v.toFixed(1) + ' m²'],
      ['Losetas', res.totalLosetas, r2.totalLosetas, (v) => String(v)], ['Columnas', res.columnas.length, r2.columnas.length, (v) => String(v)],
      ...[...new Set([...Object.keys(pres.cats), ...Object.keys(p2.cats)])].map((k) => [k, pres.cats[k]?.total || 0, p2.cats[k]?.total || 0, cs]),
      ['De eso, mano de obra', pres.manoObra, p2.manoObra, cs], ['TOTAL C$', pres.total, p2.total, cs], ['TOTAL US$', pres.usd, p2.usd, usd],
      ['US$ por m²', pres.usd / Math.max(1, cant.datos.areaInterior), p2.usd / Math.max(1, c2.datos.areaInterior), usd],
      ['Duración (días)', crono?.totalDias || 0, cr2?.totalDias || 0, (v) => String(v)],
    ];
    $('#tablaComparar').innerHTML = `<table class="tabla-comp" style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left">Concepto</th><th style="text-align:right">${esc(proy.nombre)}</th><th style="text-align:right">${esc(otro.nombre)}</th><th style="text-align:right">Diferencia</th></tr></thead><tbody>${filasC.map(([k, a, b, fmt]) => `<tr><td>${k}</td><td style="text-align:right">${fmt(a)}</td><td style="text-align:right">${fmt(b)}</td><td style="text-align:right;color:${b - a > 0 ? 'var(--peligro)' : 'var(--ok)'}">${b - a > 0 ? '+' : ''}${fmt(b - a)}</td></tr>`).join('')}</tbody></table>`;
  };
  $('#selComparar').onchange = comparar; comparar();
}

document.addEventListener('click', (e) => { if (e.target.closest?.('[data-cerrar]')) e.target.closest('dialog').close(); });
// ---------- pestañas ----------
async function asegurar3D(cont, mini) { const { Vista3D } = await import('./vista3d.js'); return new Vista3D(cont, { mini, preservar: true }); }
async function irA(v) {
  document.querySelectorAll('.pestanas button').forEach((x) => x.classList.toggle('activa', x.dataset.vista === v));
  document.querySelectorAll('.vista').forEach((x) => x.classList.toggle('activa', x.id === 'vista-' + v));
  if (v === 'piezas') pintarPiezas();
  if (v === 'planos') pintarPlanos();
  if (v === 'costos') pintarCostos();
  if (v === 'obra') pintarObra();
  if (v === 'revision') pintarRevision();
  if (v === 'v3d') {
    try {
      if (!vista3d) { vista3d = await asegurar3D($('#tres'), false); vista3d.onRecorrido = (on) => { $('#nota3d').textContent = on ? 'Recorrido: W A S D o flechas para caminar · mouse para mirar · Shift para correr · Esc para salir' : 'Arrastra para girar · rueda para acercar · clic derecho para desplazar'; }; }
      vista3d.visible = true; vista3d._tam(); vista3d.construir(datos3D(), primera3d); primera3d = false;
    } catch (err) { $('#tres').innerHTML = '<p style="padding:20px">No se pudo cargar la vista 3D.</p>'; console.error(err); }
  } else if (vista3d) vista3d.visible = false;
  if (v === 'plano') { editor._aplicarVista(); editor.dibujar(); }
}
document.querySelectorAll('.pestanas button').forEach((b) => b.addEventListener('click', () => irA(b.dataset.vista)));
document.querySelectorAll('#modo3d button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#modo3d button').forEach((x) => x.classList.toggle('activa', x === b));
  if (vista3d) { vista3d.modo = b.dataset.modo; vista3d.construir(datos3D(), false); }
}));
document.querySelectorAll('[data-3d]').forEach((b) => b.addEventListener('click', () => {
  if (!vista3d) return;
  const k = b.dataset['3d'];
  if (k === 'techo') { vista3d.verTecho = !vista3d.verTecho; vista3d.techo.visible = vista3d.verTecho; b.classList.toggle('on', !vista3d.verTecho); }
  if (k === 'muebles') { vista3d.verMuebles = !vista3d.verMuebles; vista3d.muebles.visible = vista3d.verMuebles; b.classList.toggle('on', !vista3d.verMuebles); }
  if (k === 'recorrido') vista3d.recorrido();
}));

// ---------- herramientas, modos y teclado ----------
function usarHerramienta(h) {
  document.querySelectorAll('#herramientas [data-h]').forEach((x) => x.classList.toggle('activa', x.dataset.h === h));
  editor.setHerramienta(h); pintarOpciones();
}
document.querySelectorAll('#herramientas [data-h]').forEach((b) => b.addEventListener('click', () => usarHerramienta(b.dataset.h)));
document.querySelectorAll('#modoPlano button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#modoPlano button').forEach((x) => x.classList.toggle('activa', x === b));
  editor.modo = b.dataset.modo; editor.dibujar();
}));
$('#btnCotas').classList.add('on');
$('#btnInst').addEventListener('click', () => { editor.capaInst = !editor.capaInst; $('#btnInst').classList.toggle('on', editor.capaInst); editor.dibujar(); });
$('#btnCotas').addEventListener('click', () => { editor.cotas = !editor.cotas; $('#btnCotas').classList.toggle('on', editor.cotas); editor.dibujar(); });
$('#btnDividir').addEventListener('click', async () => {
  const m = $('#tresMini'); m.hidden = !m.hidden; $('#btnDividir').classList.toggle('on', !m.hidden);
  if (!m.hidden) { if (!mini3d) mini3d = await asegurar3D(m, true); mini3d.visible = true; mini3d._tam(); mini3d.construir(datos3D(), true); } else if (mini3d) mini3d.visible = false;
  requestAnimationFrame(() => { editor._aplicarVista(); editor.ajustar(); });
});
$('#deshacer').addEventListener('click', deshacer);
$('#rehacer').addEventListener('click', rehacer);
$('#zoomMas').addEventListener('click', () => editor.zoom(1.25));
$('#zoomMenos').addEventListener('click', () => editor.zoom(0.8));
$('#ajustar').addEventListener('click', () => editor.ajustar());
function deshacer() { if (deshacerPila.length) { rehacerPila.push(JSON.stringify(proy)); proy = prepararProyecto(JSON.parse(deshacerPila.pop())); refrescar(); programarGuardado(); } }
function rehacer() { if (rehacerPila.length) { deshacerPila.push(JSON.stringify(proy)); proy = prepararProyecto(JSON.parse(rehacerPila.pop())); refrescar(); programarGuardado(); } }
const ATAJOS = { s: 'seleccionar', m: 'muro', r: 'rect', p: 'puerta', v: 'ventana', a: 'vano', n: 'ambiente', u: 'mueble', t: 'terraza', l: 'lote', b: 'borrar', h: 'mover', c: 'cota', x: 'texto', e: 'punto' };
window.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); return e.shiftKey ? rehacer() : deshacer(); }
  if (mod && k === 'y') { e.preventDefault(); return rehacer(); }
  if (mod && k === 's') { e.preventDefault(); return guardarYa(); }
  if (!activa('plano')) return;
  if (mod && k === 'a') { e.preventDefault(); return seleccionar(null, ed.todo(proy)); }
  if (mod && k === 'c') { if (multi) accionMulti('copiar'); else if (sel) { const m = ed.multiVacio(); ed.alternarEnMulti(m, sel); portapapeles = ed.copiar(proy, m); toast('Copiado'); } return; }
  if (mod && k === 'v') { if (portapapeles) { let n; cambiar(() => { n = ed.pegar(proy, portapapeles); }); seleccionar(null, n); } return; }
  if (mod && k === 'd') { e.preventDefault(); if (multi) accionMulti('duplicar'); return; }
  if (mod || e.altKey) return;
  if (editor.herramienta === 'muro' && editor.inicio && /^[0-9.,]$|^Enter$|^Backspace$/.test(e.key)) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { if (multi) { e.preventDefault(); return accionMulti('borrar'); } if (sel) { e.preventDefault(); return borrarSel(sel); } }
  if ((sel || multi) && e.key.startsWith('Arrow')) {
    e.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!multi && (sel.tipo === 'punto' || sel.tipo === 'anotacion')) return editor.cb.mover(sel, d);
    const s = multi ? { tipo: 'multi' } : sel, dq = al.ajustarMovimiento(proy, s, d, multi, true);
    if (!dq[0] && !dq[1]) return s.tipo === 'muro' && (esHorizontal(proy.muros.find((x) => x.id === s.muro)) ? d[1] : d[0]) ? aviso(esTope(s, d, dq) || NO_CABE) : undefined;
    cambiar(() => ed.aplicarMovimiento(proy, s, dq, multi), { fija: s.tipo === 'abertura' ? s.id : null, seguir: true }); return multi ? editor.setSeleccion(null, multi) : seleccionar(s);
  }
  if (e.key === '.' && editor.herramienta !== 'mueble') {
    if (sel?.tipo === 'mueble') return cambiar(() => { const m = proy.muebles.find((x) => x.id === sel.id); m.rot = ((m.rot || 0) + 90) % 360; });
    if (multi) return accionMulti('rotar');
  }
  if (e.key === '.' && editor.herramienta === 'mueble') return pintarOpciones();
  if (k === 'f') return editor.ajustar();
  if (e.key === 'Escape') { seleccionar(null); return; }
  if (ATAJOS[k]) usarHerramienta(ATAJOS[k]);
});
$('#nombre').addEventListener('change', (e) => cambiar(() => { proy.nombre = e.target.value.trim() || 'Mi casa'; }));

// ---------- tema ----------
function ponerTema(t) {
  document.documentElement.dataset.tema = t; localStorage.setItem('prefabricado.tema', t);
  $('#btnTema').innerHTML = icono(t === 'oscuro' ? 'sol' : 'luna');
  editor.dibujar(); if (activa('planos')) pintarPlanos();
}
$('#btnTema').addEventListener('click', () => ponerTema(document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro'));

// ---------- proyectos ----------
const tarjeta = (p, extra = '') => `<div class="tarjeta-proy ${p.id === proyId ? 'actual' : ''}" data-abrir="${p.id}">
  <div class="mini">${p.miniatura ? `<img alt="" src="data:image/svg+xml,${encodeURIComponent(p.miniatura)}">` : icono('casa', 40)}</div>
  <div class="datos"><b>${esc(p.nombre)}</b><span>${p.ancho ? `${p.ancho.toFixed(2)} × ${p.fondo.toFixed(2)} m · ` : ''}${esc(String(p.cuartos))} · ${new Date(p.modificado).toLocaleDateString('es', { day: '2-digit', month: 'short' })}</span></div>
  ${extra}</div>`;
// Catálogo de modelos con filtros
const filtro = { hab: '', banos: '', area: '' };
const RANGOS = [['', 'Cualquier tamaño'], ['0-70', 'Hasta 70 m²'], ['71-100', '71 a 100 m²'], ['101-150', '101 a 150 m²'], ['151-999', '151 a 200 m²']];
const costoModelo = new Map(); let clavePrecios = '';
function costoDe(t) {
  const k = JSON.stringify(Object.values(preciosDe({})).map((x) => x.precio)); if (k !== clavePrecios) { clavePrecios = k; costoModelo.clear(); }
  if (!costoModelo.has(t.id)) { const p = prepararProyecto(structuredClone(t.proyecto)), r = calcular(p), a = detectarAmbientes(p, r), i = calcularInstalaciones(p, r, a), c = calcularCantidades(p, r, a, i); costoModelo.set(t.id, presupuesto(c.items, p, c.datos.areaInterior).usd); }
  return costoModelo.get(t.id);
}
function pintarCatalogo() {
  const [a0, a1] = (filtro.area || '0-999').split('-').map(Number);
  const l = plantillas.filter((t) => !t.ficha || ((!filtro.hab || t.ficha.hab === Number(filtro.hab)) && (!filtro.banos || (filtro.banos === '3' ? t.ficha.banos >= 3 : t.ficha.banos === Number(filtro.banos))) && t.ficha.area >= a0 && t.ficha.area <= a1));
  const seg = (k, ops) => `<div class="segmento">${ops.map(([v, x]) => `<button data-filtro="${k}" data-valor="${v}" class="${filtro[k] === v ? 'activa' : ''}">${x}</button>`).join('')}</div>`;
  $('#filtrosCatalogo').innerHTML = `<span>Dormitorios</span>${seg('hab', [['', 'Todos'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']])}<span>Baños</span>${seg('banos', [['', 'Todos'], ['1', '1'], ['2', '2'], ['3', '3 o más']])}<select data-filtro="area" aria-label="Tamaño">${RANGOS.map(([v, x]) => `<option value="${v}" ${filtro.area === v ? 'selected' : ''}>${x}</option>`).join('')}</select><small>${l.length} de ${plantillas.length} modelos</small>`;
  $('#galeriaPlantillas').innerHTML = l.map((t) => {
    const f = t.ficha, et = f ? [f.principalConBano && 'Principal con baño', f.banoCompartido && 'Baño compartido', f.vestidor && 'Vestidor', f.lavado && 'Cuarto de lavado', f.estudio && 'Estudio', f.forma !== 'Rectangular' && f.forma].filter(Boolean) : [];
    return `<div class="tarjeta-proy modelo" data-plantilla="${t.id}" tabindex="0" role="button"><div class="mini">${planoCatalogo(t.proyecto)}</div><div class="datos"><b>${esc(t.titulo)} · ${f.area} m²</b><span>${f.hab} dormitorios · ${f.banos} ${f.banos === 1 ? 'baño' : 'baños'} · ${f.ancho} × ${f.fondo} m</span><p>${esc(t.nota || '')}</p><div class="etiquetas">${et.map((x) => `<i>${x}</i>`).join('')}</div><strong>${usd(costoDe(t))} <small>llave en mano, estimado</small></strong></div></div>`;
  }).join('') || '<p class="sub">No hay modelos con esa combinación. Cambia un filtro.</p>';
}
$('#filtrosCatalogo').addEventListener('click', (e) => { const b = e.target.closest('button[data-filtro]'); if (b) { filtro[b.dataset.filtro] = b.dataset.valor; pintarCatalogo(); } });
$('#filtrosCatalogo').addEventListener('change', (e) => { if (e.target.dataset.filtro) { filtro.area = e.target.value; pintarCatalogo(); } });
$('#galeriaPlantillas').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.click(); });
async function mostrarProyectos() {
  const dlg = $('#dlgProyectos');
  $('#dondeGuarda').textContent = almacen.tipo === 'servidor' ? '· guardados en el servidor' : '· guardados en este navegador';
  $('#empezarNuevo').innerHTML = `<div class="tarjeta-proy nueva" data-plantilla="vacio"><div class="mini">${icono('mas', 40)}</div><div class="datos"><b>En blanco</b><span>Empieza desde cero</span></div></div>`
    + `<div class="tarjeta-proy nueva" data-accion="abrir"><div class="mini">${icono('proyectos', 36)}</div><div class="datos"><b>Importar .json</b><span>Desde un archivo</span></div></div>`;
  pintarCatalogo();
  $('#listaProyectos').innerHTML = '<p class="sub">Cargando…</p>';
  if (!dlg.open) dlg.showModal();
  try {
    const lista = await almacen.listar();
    $('#listaProyectos').innerHTML = lista.length ? lista.map((p) => tarjeta(p, `<div class="acciones"><button data-dup="${p.id}" title="Duplicar">${icono('copiar', 15)}</button><button data-del="${p.id}" title="Borrar">${icono('borrar', 15)}</button></div>`)).join('') : '<p class="sub">Todavía no hay proyectos.</p>';
  } catch (e) { $('#listaProyectos').innerHTML = `<p class="nota">Error: ${esc(e.message)}</p>`; }
}
$('#btnProyectos').addEventListener('click', () => { guardarYa().then(mostrarProyectos); });
$('#dlgProyectos').addEventListener('click', async (e) => {
  const dup = e.target.closest('[data-dup]'), del = e.target.closest('[data-del]');
  if (dup) { e.stopPropagation(); await almacen.duplicar(dup.dataset.dup); return mostrarProyectos(); }
  if (del) {
    e.stopPropagation();
    if (!confirm('¿Borrar este proyecto? (en el servidor queda una copia en la carpeta de respaldos)')) return;
    await almacen.borrar(del.dataset.del);
    if (del.dataset.del === proyId) { proyId = null; proy = prepararProyecto(proyectoVacio()); reiniciarEstado(); refrescar(); }
    return mostrarProyectos();
  }
  const pl = e.target.closest('[data-plantilla]');
  if (pl) {
    $('#dlgProyectos').close();
    if (pl.dataset.plantilla === 'vacio') { const n = prompt('Nombre del proyecto nuevo:', 'Mi casa'); if (n !== null) await nuevoProyecto(proyectoVacio(n.trim() || 'Mi casa')); }
    else { const t = plantillas.find((x) => x.id === pl.dataset.plantilla); await nuevoProyecto(JSON.parse(JSON.stringify(t.proyecto))); }
    return;
  }
  const ab = e.target.closest('[data-abrir]');
  if (ab) { $('#dlgProyectos').close(); abrirProyecto(ab.dataset.abrir); }
});

// ---------- exportar y menús ----------
$('#btnExportar').addEventListener('click', (e) => { e.stopPropagation(); $('#menuExportar').hidden = !$('#menuExportar').hidden; });
document.addEventListener('click', () => { $('#menuExportar').hidden = true; });
async function imagen3DActual(tipo = 'image/png') {
  if (vista3d && activa('v3d')) return vista3d.captura(tipo);
  const { imagen3D } = await import('./vista3d.js');
  return imagen3D(datos3D(), 1400, 800, tipo);
}
let numeroCot = 0;
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-accion]'); if (!b) return;
  const acc = b.dataset.accion, base = nombreArchivo(proy.nombre);
  if (acc === 'abrir') { $('#dlgProyectos').open && $('#dlgProyectos').close(); return $('#archivo').click(); }
  if (acc === 'guardar') return descargar(base + '.json', JSON.stringify(proy, null, 1), 'application/json');
  if (acc === 'atajos') return $('#dlgAtajos').showModal();
  if (acc === 'config') return abrirConfig();
  if (acc === 'empresa') return abrirEmpresa();
  if (acc === 'comparar') return abrirComparar();
  if (acc === 'versiones') { $('#menuExportar').hidden = true; return abrirVersiones(); }
  if (acc === 'historialPrecios') return abrirHistorial();
  if (acc === 'importarPrecios') return $('#archivoPrecios').click();
  if (acc === 'plantillaPrecios') return descargar('plantilla_precios.csv', plantillaPreciosCSV(), 'text/csv;charset=utf-8');
  if (['miClave', 'usuarios', 'exportarTodo', 'importarTodo', 'respaldarAhora', 'salir'].includes(acc)) { $('#menuUsuario').hidden = true; return accionUsuario(acc); }
  if (acc === 'csv') return descargar(base + '_presupuesto.csv', presupuestoCSV(), 'text/csv;charset=utf-8');
  if (acc === 'preciosDefecto') {
    const P = preciosDe(proy), nuevos = soloCambiados(Object.fromEntries(Object.keys(PRECIOS_BASE).map((k) => [k, P[k].precio])));
    try { setPreciosUsuario(await almacen.guardarPrecios(nuevos)); cambiar(() => { proy.precios = {}; }); toast('Precios guardados para todos tus proyectos'); } catch (err) { alert('No se pudieron guardar: ' + err.message); }
    return;
  }
  if (acc === 'usarDefecto') { if (confirm('¿Quitar los precios propios de este proyecto?')) cambiar(() => { proy.precios = {}; }); return; }
  if (!res.caja && ['pdf', 'dxf', 'ifc', 'cotizacion', 'captura'].includes(acc)) return toast('Primero dibuja la casa');
  try {
    if (acc === 'pdf') { toast('Preparando los planos…'); descargar(base + '_planos.pdf', pdfCompleto(proy, obtenerHojas(), pres, desglose(res, proy.config), cant, revision)); }
    if (acc === 'dxf') descargar(base + '_planos.dxf', dxfCompleto(proy, obtenerHojas()));
    if (acc === 'ifc') descargar(base + '.ifc', exportarIFC(proy, res, amb, cant), 'application/x-step');
    if (acc === 'captura') { const url = await imagen3DActual(); const a = document.createElement('a'); a.href = url; a.download = base + '_3d.png'; a.click(); }
    if (acc === 'cotizacion') {
      toast('Preparando la cotización…');
      const img3d = await imagen3DActual('image/jpeg');
      const hojaA1 = obtenerHojas().find((h) => h.codigo === 'A-1');
      const imgPlano = hojaA1 ? await svgAPng(hojaSVG(hojaA1).svg, 1800) : null;
      numeroCot = Number(localStorage.getItem('prefabricado.numCot') || 0) + 1; localStorage.setItem('prefabricado.numCot', numeroCot);
      descargar(base + '_cotizacion.pdf', cotizacionPDF({ proy, empresa, pres, cant, amb, crono, img3d, imgPlano, numero: String(numeroCot).padStart(4, '0') }));
    }
  } catch (err) { console.error(err); alert('No se pudo exportar: ' + err.message); }
});
$('#archivo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  let p; try { p = JSON.parse(await f.text()); if (!p || !Array.isArray(p.muros)) throw 0; } catch { return alert('Ese archivo no es un proyecto válido.'); }
  if (!(await nuevoProyecto(p)) && !sucio) alert('Ese archivo no es un proyecto válido.');
  e.target.value = '';
});

function abrirConfig() {
  const dlg = $('#dlgConfig'), f = dlg.querySelector('form');
  for (const [k, v] of Object.entries(proy.config)) if (f.elements[k]) f.elements[k].value = v;
  const solo = () => { for (const el of f.querySelectorAll('[data-solo]')) el.hidden = el.dataset.solo !== f.elements.sistema.value; }; f.elements.sistema.onchange = solo; solo();
  if (!proy.config.fechaInicio) f.elements.fechaInicio.value = new Date().toISOString().slice(0, 10);
  dlg.returnValue = ''; dlg.showModal();
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    cambiar(() => {
      for (const k of Object.keys(proy.config)) {
        const el = f.elements[k]; if (!el) continue;
        if (typeof CONFIG_INICIAL[k] === 'string') proy.config[k] = el.value;
        else { const v = Number(el.value); if (isFinite(v) && el.value !== '') proy.config[k] = v; }
      }
    });
  };
}
function abrirEmpresa() {
  const dlg = $('#dlgEmpresa'), f = dlg.querySelector('form');
  if ($('#dlgConfig').open) $('#dlgConfig').close('cancelar');
  for (const k of ['nombre', 'telefono', 'correo', 'direccion', 'validez']) f.elements[k].value = empresa[k] ?? (k === 'validez' ? 15 : '');
  f.elements.logo.value = '';
  $('#logoVista').innerHTML = empresa.logo ? `<img src="${esc(empresa.logo)}" alt="logo">` : '';
  let logo = empresa.logo;
  f.elements.logo.onchange = async () => {
    const file = f.elements.logo.files[0]; if (!file) return;
    const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
    const k = Math.min(1, 600 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); logo = c.toDataURL('image/png');
    $('#logoVista').innerHTML = `<img src="${logo}" alt="logo">`;
  };
  dlg.returnValue = ''; dlg.showModal();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    const nuevo = { logo };
    for (const k of ['nombre', 'telefono', 'correo', 'direccion', 'validez']) nuevo[k] = f.elements[k].value;
    try { empresa = await almacen.guardarEmpresa(nuevo); toast('Datos de la empresa guardados'); } catch (err) { alert('No se pudo guardar: ' + err.message); }
  };
}
function pedirNombre(titulo = 'Nombre del cuarto', lista = true) {
  return new Promise((ok) => {
    const dlg = $('#dlgNombre'); $('#txtNombre').value = ''; $('#tituloNombre').textContent = titulo;
    if (lista) $('#txtNombre').setAttribute('list', 'nombresCuartos'); else $('#txtNombre').removeAttribute('list'); dlg.returnValue = ''; dlg.showModal();
    dlg.onclose = () => ok(dlg.returnValue === 'ok' ? $('#txtNombre').value.trim() : '');
  });
}
window.addEventListener('beforeunload', (e) => { if (sucio) { guardarYa(); e.preventDefault(); } });

// ---------- precios desde Excel (CSV) e historial ----------
// Solo se guardan los precios que difieren de los de fábrica (así el historial muestra cambios reales)
const soloCambiados = (p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => PRECIOS_BASE[k] && v !== PRECIOS_BASE[k].precio));
function plantillaPreciosCSV() {
  const P = preciosDe(proy);
  const l = ['clave;descripcion;unidad;categoria;precio_C$', ...Object.keys(PRECIOS_BASE).map((k) => [k, `"${P[k].nombre.replace(/"/g, '""')}"`, P[k].unidad, P[k].cat, String(P[k].precio).replace('.', ',')].join(';'))];
  return '\ufeff' + l.join('\n');
}
function leerCSV(texto) {
  const lineas = texto.replace(/^\ufeff/, '').split(/\r?\n/).filter((x) => x.trim());
  if (!lineas.length) return [];
  const sep = [';', '\t', ','].sort((a, b) => lineas[0].split(b).length - lineas[0].split(a).length)[0];
  const partir = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  const cab = partir(lineas[0]).map((x) => x.toLowerCase());
  const iK = cab.findIndex((x) => /clave|c[oó]digo|id/.test(x)), iP = cab.findIndex((x) => /precio/.test(x));
  if (iK < 0 || iP < 0) throw new Error('El archivo necesita las columnas «clave» y «precio». Descarga la plantilla para ver el formato.');
  return lineas.slice(1).map(partir).map((c) => ({ clave: c[iK], precio: Number(String(c[iP]).replace(/[^0-9,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) }));
}
$('#archivoPrecios').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const filas = leerCSV(await f.text());
    const P = preciosDe(proy), base = Object.fromEntries(Object.keys(PRECIOS_BASE).map((k) => [k, P[k].precio]));
    let suben = 0, bajan = 0, desconocidas = 0;
    for (const { clave, precio } of filas) {
      if (!(clave in PRECIOS_BASE)) { desconocidas++; continue; }
      if (!Number.isFinite(precio) || precio < 0 || precio === base[clave]) continue;
      if (precio > base[clave]) suben++; else bajan++;
      base[clave] = precio;
    }
    if (!suben && !bajan) return toast('No hay precios nuevos en ese archivo' + (desconocidas ? ` (${desconocidas} claves desconocidas)` : ''));
    if (!confirm(`Se actualizarán ${suben + bajan} precios: ${suben} suben y ${bajan} bajan${desconocidas ? ` (se ignoran ${desconocidas} claves desconocidas)` : ''}.\n\n¿Guardarlos como precios por defecto para todos tus proyectos?`)) return;
    setPreciosUsuario(await almacen.guardarPrecios(soloCambiados(base)));
    cambiar(() => { for (const k of Object.keys(proy.precios)) if (k in base) delete proy.precios[k]; });
    toast('Precios importados');
  } catch (err) { alert('No se pudo leer el archivo: ' + err.message); }
});
async function abrirHistorial() {
  const h = await almacen.historialPrecios().catch(() => []);
  const nom = (k) => PRECIOS_BASE[k]?.nombre || k;
  $('#listaHistorial').innerHTML = h.length ? h.map((x) => `<div class="hist"><b>${new Date(x.fecha).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}</b> · ${esc(x.usuario || '')}
    <table><tbody>${x.cambios.map((c) => `<tr><td>${esc(nom(c.clave))}</td>${(() => { const a = c.antes ?? PRECIOS_BASE[c.clave]?.precio ?? 0, d = c.despues ?? PRECIOS_BASE[c.clave]?.precio ?? 0; return `<td class="n">${cs(a)}${c.antes == null ? ' <small>(fábrica)</small>' : ''}</td><td class="n">→ ${cs(d)}${c.despues == null ? ' <small>(fábrica)</small>' : ''}</td><td class="n" style="color:${d > a ? 'var(--peligro)' : 'var(--ok)'}">${a ? (((d - a) / a) * 100).toFixed(1) + ' %' : ''}</td>`; })()}</tr>`).join('')}</tbody></table></div>`).join('') : '<p class="nota">Todavía no hay cambios de precios registrados.</p>';
  $('#dlgHistorial').showModal();
}

// ---------- versiones ----------
async function abrirVersiones() {
  if (!proyId) await guardarYa();
  await pintarVersiones();
  $('#dlgVersiones').showModal();
}
async function pintarVersiones() {
  const l = await almacen.versiones(proyId).catch(() => []);
  $('#listaVersiones').innerHTML = l.length ? `<table><thead><tr><th>Versión</th><th>Fecha</th><th>Por</th><th></th></tr></thead><tbody>${l.map((v) => `<tr><td>${v.tipo === 'auto' ? '<span class="chip">auto</span> ' : ''}${esc(v.nombre)}</td><td>${new Date(v.fecha).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${esc(v.autor || '')}</td>
    <td class="n" style="white-space:nowrap">${boton('Comparar', 'comparar', `data-ver-comparar="${v.id}"`)}${boton('Restaurar', 'deshacer', `data-ver-restaurar="${v.id}"`)}${v.tipo === 'guardada' ? `<button class="icono-btn" data-ver-borrar="${v.id}" title="Borrar">${icono('cerrar', 14)}</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="nota">Todavía no hay versiones guardadas.</p>';
}
$('#formVersion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nombre = e.target.elements.nombre.value.trim(); if (!nombre) return;
  await guardarYa();
  try { await almacen.guardarVersion(proyId, nombre, proy); e.target.reset(); toast('Versión guardada'); pintarVersiones(); } catch (err) { alert('No se pudo guardar: ' + err.message); }
});
$('#listaVersiones').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.verComparar) { $('#dlgVersiones').close(); return abrirComparar('v:' + b.dataset.verComparar); }
  if (b.dataset.verBorrar) { if (confirm('¿Borrar esta versión?')) { await almacen.borrarVersion(proyId, b.dataset.verBorrar); pintarVersiones(); } return; }
  if (b.dataset.verRestaurar) {
    if (!confirm('¿Volver a esta versión? Antes se guarda una versión del estado actual por si quieres regresar.')) return;
    try {
      await guardarYa(); await almacen.guardarVersion(proyId, 'Antes de restaurar', proy);
      const v = prepararProyecto(await almacen.abrirVersion(proyId, b.dataset.verRestaurar));
      cambiar(() => { for (const k of Object.keys(proy)) delete proy[k]; Object.assign(proy, v); }, { alinear: false });
      $('#dlgVersiones').close(); editor.ajustar(); toast('Versión restaurada');
    } catch (err) { alert('No se pudo restaurar: ' + err.message); }
  }
});

// ---------- usuarios, sesión y respaldos ----------
let yo = null;
function pedirClaves(titulo, conActual) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog" class="dlg"><h3>${esc(titulo)}</h3>${conActual ? '<label>Contraseña actual<input name="actual" type="password" required></label>' : ''}<label>Nueva contraseña<input name="clave" type="password" minlength="6" required></label><label>Repítela<input name="clave2" type="password" minlength="6" required></label><menu><button value="cancelar" formnovalidate>Cancelar</button><button value="ok" class="btn-primario">Guardar</button></menu></form>`;
    document.body.append(d); d.showModal();
    d.addEventListener('close', () => { const f = d.querySelector('form').elements; const r = d.returnValue === 'ok' ? { actual: f.actual?.value, clave: f.clave.value, clave2: f.clave2.value } : null; d.remove(); if (r && r.clave !== r.clave2) { alert('Las contraseñas no coinciden'); return ok(null); } ok(r); });
  });
}
async function accionUsuario(acc) {
  try {
    if (acc === 'salir') { await guardarYa(); await almacen.salir(); location.reload(); return; }
    if (acc === 'miClave') { const c = await pedirClaves('Cambiar mi contraseña', true); if (c) { await almacen.cambiarUsuario(yo.usuario, { actual: c.actual, clave: c.clave }); toast('Contraseña cambiada'); } return; }
    if (acc === 'usuarios') { await pintarUsuarios(); return $('#dlgUsuarios').showModal(); }
    if (acc === 'exportarTodo') { await guardarYa(); const b = await almacen.exportarTodo(); return descargar(`prefabricados-respaldo-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b), 'application/json'); }
    if (acc === 'importarTodo') return $('#archivoRespaldo').click();
    if (acc === 'respaldarAhora') { const r = await almacen.respaldarAhora(); return toast('Respaldo creado: ' + r.respaldo); }
  } catch (err) { alert(err.message); }
}
$('#archivoRespaldo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const b = JSON.parse(await f.text());
    if (b.tipo !== 'prefabricados-respaldo') throw new Error('Ese archivo no es un respaldo de Prefabricados.');
    if (!confirm(`El respaldo es del ${new Date(b.fecha).toLocaleString('es')} y trae ${Object.keys(b.proyectos).length} proyectos.\nLos proyectos con el mismo código se reemplazan (antes se hace un respaldo de lo actual). ¿Continuar?`)) return;
    const r = await almacen.importarTodo(b);
    setPreciosUsuario(await almacen.precios()); empresa = await almacen.empresa();
    toast(`Respaldo restaurado: ${r.proyectos} proyectos`);
    if (proyId && b.proyectos[proyId]) { proy = prepararProyecto(await almacen.abrir(proyId)); reiniciarEstado(); refrescar(); }
  } catch (err) { alert('No se pudo restaurar: ' + err.message); }
});
async function pintarUsuarios() {
  const l = await almacen.usuarios();
  $('#listaUsuarios').innerHTML = `<table><thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th></th></tr></thead><tbody>${l.map((u) => `<tr><td>${esc(u.nombre)}${u.usuario === yo.usuario ? ' <span class="chip">tú</span>' : ''}</td><td>${esc(u.usuario)}</td>
    <td><select data-rol="${esc(u.usuario)}"><option value="usuario" ${u.rol === 'usuario' ? 'selected' : ''}>Usuario</option><option value="admin" ${u.rol === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
    <td class="n" style="white-space:nowrap">${boton('Nueva contraseña', 'ajustes', `data-u-clave="${esc(u.usuario)}"`)}${u.usuario !== yo.usuario ? `<button class="icono-btn" data-u-borrar="${esc(u.usuario)}" title="Borrar">${icono('cerrar', 14)}</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
}
$('#listaUsuarios').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.uClave) { const c = await pedirClaves('Nueva contraseña para ' + b.dataset.uClave, false); if (c) { await almacen.cambiarUsuario(b.dataset.uClave, { clave: c.clave }); toast('Contraseña cambiada'); } }
    if (b.dataset.uBorrar && confirm(`¿Borrar el usuario ${b.dataset.uBorrar}?`)) { await almacen.borrarUsuario(b.dataset.uBorrar); pintarUsuarios(); }
  } catch (err) { alert(err.message); }
});
$('#listaUsuarios').addEventListener('change', async (e) => {
  const u = e.target.dataset.rol; if (!u) return;
  try { await almacen.cambiarUsuario(u, { rol: e.target.value }); toast('Rol cambiado'); } catch (err) { alert(err.message); pintarUsuarios(); }
});
$('#formUsuario').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target.elements;
  try { await almacen.crearUsuario({ nombre: f.nombre.value, usuario: f.usuario.value, clave: f.clave.value, rol: f.rol.value }); e.target.reset(); toast('Usuario agregado'); pintarUsuarios(); } catch (err) { alert(err.message); }
});
$('#btnUsuario').addEventListener('click', (e) => { e.stopPropagation(); $('#menuUsuario').hidden = !$('#menuUsuario').hidden; });
document.addEventListener('click', (e) => { if (!e.target.closest('#menuUsuario')) $('#menuUsuario').hidden = true; });
function mostrarUsuario() {
  $('#quienSoy').innerHTML = yo?.sinAuth ? `<b>Sin contraseña</b><span>${almacen.tipo === 'servidor' ? 'AUTH=off en el servidor' : 'Guardando en este navegador'}</span>` : `<b>${esc(yo?.nombre || '')}</b><span>${esc(yo?.usuario || '')} · ${yo?.rol === 'admin' ? 'administrador' : 'usuario'}</span>`;
  document.querySelectorAll('#menuUsuario [data-solo-auth]').forEach((x) => { x.hidden = !!yo?.sinAuth; });
  document.querySelectorAll('#menuUsuario [data-solo-admin]').forEach((x) => { if (yo?.rol !== 'admin') x.hidden = true; });
  document.querySelectorAll('#menuUsuario [data-solo-servidor]').forEach((x) => { if (almacen.tipo !== 'servidor') x.hidden = true; });
}
// Pantalla de entrada: pide usuario y contraseña (o crea el primer administrador)
function pantallaEntrar(configurar) {
  return new Promise((ok) => {
    const p = $('#pantallaEntrar'), f = $('#formEntrar');
    p.hidden = false;
    $('#tituloEntrar').textContent = configurar ? 'Crea tu usuario administrador' : 'Entrar';
    $('#subEntrar').textContent = configurar ? 'Es la primera vez que se usa este servidor. Este usuario podrá agregar a los demás.' : 'Escribe tu usuario y contraseña.';
    $('#campoNombre').hidden = !configurar; $('#btnEntrar').textContent = configurar ? 'Crear y entrar' : 'Entrar';
    f.elements.clave.autocomplete = configurar ? 'new-password' : 'current-password';
    f.onsubmit = async (e) => {
      e.preventDefault(); $('#errorEntrar').textContent = '';
      try {
        const u = configurar ? await almacen.configurar(f.elements.usuario.value, f.elements.nombre.value, f.elements.clave.value) : await almacen.entrar(f.elements.usuario.value, f.elements.clave.value);
        p.hidden = true; f.reset(); ok(u);
      } catch (err) { $('#errorEntrar').textContent = err.message; }
    };
    setTimeout(() => f.elements[configurar ? 'nombre' : 'usuario'].focus(), 50);
  });
}
async function asegurarSesion() {
  try { return await almacen.sesion(); } catch (err) {
    if (err.status !== 401) throw err;
    const r = await fetch('api/sesion').then((x) => x.json()).catch(() => ({}));
    return pantallaEntrar(!!r.configurar);
  }
}
window.addEventListener('sesion-vencida', async () => { if (!$('#pantallaEntrar').hidden) return; yo = await pantallaEntrar(false); mostrarUsuario(); toast('Sesión renovada'); });

// ---------- inicio ----------
(async () => {
  ponerIconos();
  ponerTema(document.documentElement.dataset.tema || 'claro');
  pintarOpciones();
  almacen = await abrirAlmacen();
  yo = await asegurarSesion(); mostrarUsuario();
  try { setPreciosUsuario(await almacen.precios()); } catch { /* sin precios propios */ }
  try { empresa = await almacen.empresa(); } catch { empresa = {}; }
  try { plantillas = await (await fetch('ejemplos/plantillas.json')).json(); } catch { plantillas = []; }
  const ultimo = localStorage.getItem(CLAVE_ULTIMO);
  // se abre el último proyecto; si está dañado o ya no existe, el siguiente de la lista, y si no hay, un modelo
  const lista = await almacen.listar().catch(() => []);
  let abierto = false;
  for (const id of [ultimo, ...lista.map((x) => x.id)].filter((x, i, l) => x && l.indexOf(x) === i).slice(0, 6)) {
    try { const p = prepararProyecto(await almacen.abrir(id)); proy = p; proyId = id; refrescar(); abierto = true; break; } catch (e) { console.error('No se pudo abrir', id, e); }
  }
  if (!abierto) {
    proyId = null;
    try { proy = prepararProyecto(JSON.parse(JSON.stringify((plantillas.find((t) => t.id === 'c92') || plantillas[0]).proyecto))); refrescar(); }
    catch { proy = prepararProyecto(proyectoVacio()); refrescar(); }
  }
  editor._ayuda();
  requestAnimationFrame(() => editor.ajustar());
  if (!proyId) await guardarYa(); else estado(almacen.tipo === 'servidor' ? '✓ Conectado' : 'Guardando en este navegador');
})();
