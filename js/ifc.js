// Exporta el modelo en IFC4 (formato BIM abierto): se abre en Revit, ArchiCAD, FreeCAD, BIMvision, etc.
import { Q, COLUMNA, LOSETA_POR_Q } from './catalogo.js';
import { sistemaDe, infoSistema, coronaDe, columnasDe } from './sistemas.js';
import { filasDeTramo } from './modelo.js';
import { ladoExterior } from './ambientes.js';
import { normRect, postesTerraza, techoTerraza } from './exterior.js';
import { MUEBLES } from './muebles.js';

const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function guid() {
  let s = '0123'[Math.floor(Math.random() * 4)];
  for (let i = 0; i < 21; i++) s += B64[Math.floor(Math.random() * 64)];
  return s;
}
const str = (s) => "'" + String(s).replace(/'/g, "''").replace(/\\/g, '\\\\').replace(/[^\x20-\x7e]/g, (c) => `\\X2\\${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\\X0\\`) + "'";
const r = (v) => { const t = (Math.round(v * 100000) / 100000).toString(); return t.includes('.') || t.includes('e') ? t : t + '.'; };

export function exportarIFC(proy, res, amb, cant) {
  const L = [];
  let id = 0;
  const e = (txt) => { id++; L.push(`#${id}=${txt};`); return `#${id}`; };
  const cfg = proy.config;
  const P3 = (x, y, z) => e(`IFCCARTESIANPOINT((${r(x)},${r(y)},${r(z)}))`);
  const P2 = (x, y) => e(`IFCCARTESIANPOINT((${r(x)},${r(y)}))`);
  const D3 = (x, y, z) => e(`IFCDIRECTION((${r(x)},${r(y)},${r(z)}))`);
  const origen = P3(0, 0, 0), dz = D3(0, 0, 1), dx = D3(1, 0, 0);
  const ejes0 = e(`IFCAXIS2PLACEMENT3D(${origen},${dz},${dx})`);
  const ctx = e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ejes0},$)`);
  const body = e(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const u1 = e('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), u2 = e('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), u3 = e('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), u4 = e('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)');
  const unidades = e(`IFCUNITASSIGNMENT((${u1},${u2},${u3},${u4}))`);
  const proyecto = e(`IFCPROJECT(${str(guid())},$,${str(proy.nombre)},${str(infoSistema(proy.config).descripcion)},$,$,$,(${ctx}),${unidades})`);
  const plSitio = e(`IFCLOCALPLACEMENT($,${ejes0})`);
  const sitio = e(`IFCSITE(${str(guid())},$,'Terreno',$,$,${plSitio},$,$,.ELEMENT.,$,$,$,$,$)`);
  const plEdif = e(`IFCLOCALPLACEMENT(${plSitio},${e(`IFCAXIS2PLACEMENT3D(${P3(0, 0, 0)},$,$)`)})`);
  const edificio = e(`IFCBUILDING(${str(guid())},$,${str(proy.nombre)},$,$,${plEdif},$,$,.ELEMENT.,$,$,$)`);
  const plNivel = e(`IFCLOCALPLACEMENT(${plEdif},${e(`IFCAXIS2PLACEMENT3D(${P3(0, 0, 0)},$,$)`)})`);
  const nivel = e(`IFCBUILDINGSTOREY(${str(guid())},$,'Nivel 1',$,$,${plNivel},$,$,.ELEMENT.,0.)`);
  e(`IFCRELAGGREGATES(${str(guid())},$,$,$,${proyecto},(${sitio}))`);
  e(`IFCRELAGGREGATES(${str(guid())},$,$,$,${sitio},(${edificio}))`);
  e(`IFCRELAGGREGATES(${str(guid())},$,$,$,${edificio},(${nivel}))`);

  const elementos = [];
  const colores = {};
  const estilo = (hex) => {
    if (colores[hex]) return colores[hex];
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const rgb = e(`IFCCOLOURRGB($,${r(c[0])},${r(c[1])},${r(c[2])})`);
    const ss = e(`IFCSURFACESTYLESHADING(${rgb},0.)`);
    colores[hex] = e(`IFCSURFACESTYLE($,.BOTH.,(${ss}))`);
    return colores[hex];
  };
  // caja extruida (x,y,z = esquina mínima en coordenadas IFC; Y norte = -y del plano)
  const caja = (x, y, z, sx, sy, sz, color) => {
    const prof = e(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${e(`IFCAXIS2PLACEMENT2D(${P2(sx / 2, sy / 2)},$)`)},${r(sx)},${r(sy)})`);
    const solido = e(`IFCEXTRUDEDAREASOLID(${prof},${e(`IFCAXIS2PLACEMENT3D(${P3(x, y, z)},$,$)`)},${dz},${r(sz)})`);
    if (color) e(`IFCSTYLEDITEM(${solido},(${estilo(color)}),$)`);
    return solido;
  };
  const producto = (tipo, nombre, solidos, extra = '') => {
    const rep = e(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solidos.join(',')}))`);
    const forma = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const pl = e(`IFCLOCALPLACEMENT(${plNivel},${e(`IFCAXIS2PLACEMENT3D(${P3(0, 0, 0)},$,$)`)})`);
    const el = e(`${tipo}(${str(guid())},$,${str(nombre)},$,$,${pl},${forma},$${extra})`);
    elementos.push(el);
    return el;
  };
  const props = (el, nombre, pares) => {
    const ps = pares.map(([k, v]) => e(`IFCPROPERTYSINGLEVALUE(${str(k)},$,${typeof v === 'number' ? (Number.isInteger(v) ? `IFCINTEGER(${v})` : `IFCREAL(${r(v)})`) : `IFCLABEL(${str(v)})`},$)`));
    const pset = e(`IFCPROPERTYSET(${str(guid())},$,${str(nombre)},$,(${ps.join(',')}))`);
    e(`IFCRELDEFINESBYPROPERTIES(${str(guid())},$,$,$,(${el}),${pset})`);
  };
  const X = (q) => q * Q, Y = (q) => -q * Q;
  const sis = sistemaDe(cfg), deLoseta = sis === 'loseta', vc = coronaDe(cfg);
  const s = deLoseta ? COLUMNA.seccion : 0.15, g = deLoseta ? cfg.gruesoLoseta : infoSistema(cfg).grueso, hL = cfg.altoLoseta;
  const est = cant.datos.estructura;
  const emb = est ? est.emb : Math.max(0.5, cfg.largoColumna - cfg.altoMuro - 0.05);
  const largoCol = est ? est.largo : Number(cfg.largoColumna);
  const total = Math.round(cfg.altoMuro / hL);

  // Columnas
  for (const c of columnasDe(cfg, res)) {
    const el = producto('IFCCOLUMN', deLoseta ? `Columna pretensada 13x13 (${c.tipo})` : 'Columna de concreto 15x15', [caja(X(c.p[0]) - s / 2, Y(c.p[1]) - s / 2, -emb, s, s, cfg.altoMuro + 0.05 + emb, '#7d8288')], ',.COLUMN.');
    if (deLoseta) props(el, 'Pset_Prefabricado', [['Fabricante', 'Concretera Total'], ['Seccion', '13x13 cm'], ['Largo', largoCol], ['TipoRanuras', c.tipo], ['Resistencia', '5000 PSI']]);
  }
  // Muros de losetas (un muro por tramo, una caja por bloque de filas)
  for (const t of res.tramos) {
    if (t.tipo === 'vano' || t.tipo === 'error') continue;
    const f = filasDeTramo(t, cfg);
    // en bloque no hay columna en todos los nudos: la pared va de nudo a nudo, sin huecos
    const Lm = sis === 'colado' ? t.largo * Q + g : sis === 'bloque' ? t.largo * Q : t.largo * Q - s + 0.04, s0 = sis === 'colado' ? -g / 2 : sis === 'bloque' ? 0 : s / 2 - 0.02;
    const color = !deLoseta ? '#cfcac1' : LOSETA_POR_Q[t.largo]?.color || '#999999';
    const bloques = [];
    if (f.abajo) bloques.push([0, f.abajo]);
    if (f.arriba) bloques.push([total - f.arriba, f.arriba]);
    const sol = bloques.map(([i0, n]) => (t.horizontal
      ? caja(X(t.p1[0]) + s0, Y(t.p1[1]) - g / 2, i0 * hL, Lm, g, n * hL, color)
      : caja(X(t.p1[0]) - g / 2, Y(t.p2[1]) + s0, i0 * hL, g, Lm, n * hL, color)));
    if (sol.length) {
      const el = producto('IFCWALL', `${infoSistema(cfg).corto} ${(t.largo * Q).toFixed(2)} m`, sol, ',.SOLIDWALL.');
      if (deLoseta) props(el, 'Pset_Prefabricado', [['Fabricante', 'Concretera Total'], ['LargoLoseta', t.largo * Q], ['CantidadLosetas', f.total], ['AltoLoseta', hL], ['Exterior', ladoExterior(t, amb.exterior) ? 'Si' : 'No']]);
    }
    if (t.tipo === 'puerta' || t.tipo === 'ventana') {
      const z0 = t.tipo === 'puerta' ? 0 : f.abajo * hL, z1 = (total - f.arriba) * hL;
      const sol2 = t.horizontal ? caja(X(t.p1[0]) + s / 2, Y(t.p1[1]) - 0.02, z0, Lm - 0.04, 0.04, z1 - z0, t.tipo === 'puerta' ? '#a0703c' : '#7fd3e6')
        : caja(X(t.p1[0]) - 0.02, Y(t.p2[1]) + s / 2, z0, 0.04, Lm - 0.04, z1 - z0, t.tipo === 'puerta' ? '#a0703c' : '#7fd3e6');
      if (t.tipo === 'puerta') producto('IFCDOOR', `Puerta ${(t.largo * Q).toFixed(2)} m`, [sol2], `,${r(z1 - z0)},${r(t.largo * Q)},.DOOR.,.SINGLE_SWING_LEFT.,$`);
      else producto('IFCWINDOW', `Ventana ${(t.largo * Q).toFixed(2)} m`, [sol2], `,${r(z1 - z0)},${r(t.largo * Q)},.WINDOW.,.SINGLE_PANEL.,$`);
    }
  }
  // Viga corona sobre cada muro
  for (const m of proy.muros) {
    const x0 = Math.min(m.a[0], m.b[0]), x1 = Math.max(m.a[0], m.b[0]), y0 = Math.min(m.a[1], m.b[1]), y1 = Math.max(m.a[1], m.b[1]), a = vc.ancho;
    producto('IFCBEAM', 'Viga corona VC-1', [caja(X(x0) - a / 2, Y(y1) - a / 2, vc.abajo, (x1 - x0) * Q + a, (y1 - y0) * Q + a, vc.alto, '#0f766e')], ',.BEAM.');
  }
  // Piso y fundaciones
  const cj = res.caja;
  const ePiso = sis === 'colado' ? Math.max(0.1, cfg.pisoEspesor) : cfg.pisoEspesor;
  producto('IFCSLAB', 'Piso de concreto', [caja(X(cj.minX), Y(cj.maxY), -ePiso, (cj.maxX - cj.minX) * Q, (cj.maxY - cj.minY) * Q, ePiso, '#c9c2b6')], ',.FLOOR.');
  if (est && est.fundacion === 'corrido') {
    // cimiento corrido bajo cada muro + dado en cada columna
    const A = est.corrido.ancho, H = est.corrido.alto, z0 = -est.desplante;
    for (const m of proy.muros) {
      const x0 = Math.min(m.a[0], m.b[0]), x1 = Math.max(m.a[0], m.b[0]), y0 = Math.min(m.a[1], m.b[1]), y1 = Math.max(m.a[1], m.b[1]);
      const sol = y0 === y1 ? caja(X(x0) - A / 2, Y(y0) - A / 2, z0, (x1 - x0) * Q + A, A, H, '#a7a29a') : caja(X(x0) - A / 2, Y(y1) - A / 2, z0, A, (y1 - y0) * Q + A, H, '#a7a29a');
      const el = producto('IFCFOOTING', `Cimiento corrido CC-1 ${Math.round(A * 100)}x${Math.round(H * 100)}`, [sol], ',.STRIP_FOOTING.');
      props(el, 'Pset_Fundacion', [['Refuerzo', '4 varillas 3/8 + estribos 1/4 @ 20 cm'], ['Concreto', '3000 PSI']]);
    }
    if (deLoseta) for (const c of res.columnas) producto('IFCFOOTING', 'Dado de columna 35x35', [caja(X(c.p[0]) - 0.175, Y(c.p[1]) - 0.175, z0 + H, 0.35, 0.35, est.desplante - H, '#c9c2b6')], ',.PAD_FOOTING.');
  } else for (const c of res.columnas) producto('IFCFOOTING', 'Zapata Z-1', [caja(X(c.p[0]) - cfg.zapata / 2, Y(c.p[1]) - cfg.zapata / 2, -emb - cfg.zapataAlto, cfg.zapata, cfg.zapata, cfg.zapataAlto, '#a7a29a')], ',.PAD_FOOTING.');
  // Techo
  for (const tc of (cant.datos.cubierta?.partes || (cant.datos.techo ? [cant.datos.techo] : []))) {
    const pts = [];
    const ss = tc.dos ? [-tc.alero, tc.luzMuros / 2, tc.luzMuros + tc.alero] : [-tc.alero, tc.luzMuros + tc.alero];
    const H = (sv) => cfg.altoMuro + (Number(cfg.realce) || 0) + (tc.dos ? Math.min(sv, tc.luzMuros - sv) : tc.luzMuros - sv) * tc.p + vc.sobre;
    const abajo = ss.map((sv) => [tc.ejeX ? -sv : sv, H(sv)]);
    const arriba = [...ss].reverse().map((sv) => [tc.ejeX ? -sv : sv, H(sv) + 0.05]);
    const poli = [...abajo, ...arriba, abajo[0]].map(([a, b]) => P2(a, b));
    const prof = e(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${e(`IFCPOLYLINE((${poli.join(',')}))`)})`);
    const pos = tc.ejeX
      ? e(`IFCAXIS2PLACEMENT3D(${P3(tc.x0 - tc.alero, -tc.y0, 0)},${D3(1, 0, 0)},${D3(0, 1, 0)})`)
      : e(`IFCAXIS2PLACEMENT3D(${P3(tc.x0, -(tc.y0 - tc.alero), 0)},${D3(0, -1, 0)},${D3(1, 0, 0)})`);
    const sol = e(`IFCEXTRUDEDAREASOLID(${prof},${pos},${dz},${r(tc.largo)})`);
    e(`IFCSTYLEDITEM(${sol},(${estilo('#b03a2e')}),$)`);
    const el = producto('IFCROOF', `Techo de zinc (${cfg.techoTipo})`, [sol], `,${tc.cuatro ? '.HIP_ROOF.' : tc.dos ? '.GABLE_ROOF.' : '.SHED_ROOF.'}`);
    props(el, 'Pset_Techo', [['Cubierta', 'Lamina zinc troquelada cal. 26'], ['Pendiente', cfg.pendiente], ['Area', Math.round(tc.area * 100) / 100]]);
  }
  // Terrazas: losa y postes
  for (const t of proy.terrazas || []) {
    const r = normRect(t), tt = techoTerraza(t, cj, cfg);
    producto('IFCSLAB', 'Losa de terraza', [caja(X(r.x0), Y(r.y1), -0.1, (r.x1 - r.x0) * Q, (r.y1 - r.y0) * Q, 0.1, '#d8cfc0')], ',.FLOOR.');
    for (const p of postesTerraza(t, proy.muros)) producto('IFCCOLUMN', 'Poste de terraza', [caja(X(p[0]) - 0.075, Y(p[1]) - 0.075, 0, 0.15, 0.15, tt.hBajo, '#7d8288')], ',.COLUMN.');
  }
  // Muebles (cajas simples)
  for (const m of proy.muebles || []) {
    const d = MUEBLES[m.tipo]; if (!d) continue;
    const giro = (m.rot || 0) % 180 !== 0, w = giro ? d.d : d.w, dd = giro ? d.w : d.d;
    producto('IFCFURNITURE', d.nombre, [caja(X(m.x) - w / 2, Y(m.y) - dd / 2, 0, w, dd, d.h, d.color)], ',.NOTDEFINED.');
  }
  // Espacios (cuartos)
  const espacios = [];
  for (const a of amb.ambientes) {
    if (a.auto) continue;
    const rc = a.rect;
    const sol = caja(X(rc.x0), Y(rc.y1), 0, (rc.x1 - rc.x0) * Q, (rc.y1 - rc.y0) * Q, cfg.altoMuro, null);
    const rep = e(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${sol}))`);
    const forma = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const pl = e(`IFCLOCALPLACEMENT(${plNivel},${e(`IFCAXIS2PLACEMENT3D(${P3(0, 0, 0)},$,$)`)})`);
    espacios.push(e(`IFCSPACE(${str(guid())},$,${str(a.nombre)},$,$,${pl},${forma},${str(a.nombre)},.ELEMENT.,.INTERNAL.,$)`));
  }
  if (espacios.length) e(`IFCRELAGGREGATES(${str(guid())},$,$,$,${nivel},(${espacios.join(',')}))`);
  e(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${str(guid())},$,$,$,(${elementos.join(',')}),${nivel})`);

  const fecha = new Date().toISOString().slice(0, 19);
  const cab = [
    'ISO-10303-21;', 'HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');",
    `FILE_NAME(${str((proy.nombre || 'casa') + '.ifc')},'${fecha}',(''),(''),'Prefabricados','Prefabricados','');`,
    "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', 'DATA;',
  ];
  return [...cab, ...L, 'ENDSEC;', 'END-ISO-10303-21;'].join('\n');
}
