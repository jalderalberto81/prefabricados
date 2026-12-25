// Sistemas para construir la MISMA casa: columnas y losetas, bloque confinado o concreto colado en sitio
// (casa "monolítica": se arma una formaleta, se amarra el hierro y se llena con concreto premezclado de camión).
// Son dimensiones usuales para vivienda de un piso; el diseño final lo firma un ingeniero (RNC-07 y MP-001).
import { Q, COLUMNA } from './catalogo.js';

export const SISTEMAS = {
  loseta: {
    nombre: 'Columnas y losetas', corto: 'Losetas', grueso: 0.05, corona: { alto: 0.15, sobre: true },
    descripcion: 'Columnas pretensadas 13×13 cm y losetas de concreto (Concretera Total)',
    nota: 'Rápido y sin formaleta. Las piezas llegan hechas.',
  },
  bloque: {
    nombre: 'Bloque confinado', corto: 'Bloque', grueso: 0.15, corona: { alto: 0.2, sobre: true },
    descripcion: 'Bloque de concreto de 6" (15×20×40 cm) confinado con columnas y vigas de concreto',
    nota: 'El más conocido por los albañiles. Más lento: lleva columnas, tres vigas y repello en las dos caras.',
  },
  colado: {
    nombre: 'Concreto colado en sitio', corto: 'Concreto colado', grueso: 0.1, corona: { alto: 0.2, sobre: false },
    descripcion: 'Paredes monolíticas de concreto de 10 cm coladas en sitio con formaleta y concreto premezclado',
    nota: 'Se arma el molde y el camión de la concretera lo llena. No lleva repello, solo resane. Rinde más cuando el molde se usa en varias casas.',
  },
};
export const sistemaDe = (cfg) => (SISTEMAS[cfg?.sistema] ? cfg.sistema : 'loseta');
export const infoSistema = (cfg) => SISTEMAS[sistemaDe(cfg)];
// Viga corona: de qué altura a qué altura va, y cuánto se levanta el techo sobre la pared
export function coronaDe(cfg) {
  const s = sistemaDe(cfg), c = SISTEMAS[s].corona, H = Number(cfg.altoMuro);
  const texto = s === 'bloque' ? 'Concreto 15×20 cm, 4 Ø3/8", estribos Ø1/4" @ 15 cm' : s === 'colado' ? 'Dentro de la pared: 4 Ø3/8" en los 20 cm de arriba, colada junto con el muro'
    : cfg.solera === 'concreto' ? 'Concreto 15×15 cm, 4 Ø3/8", estribos Ø1/4" @ 15 cm' : 'Perfil C 6"×2" chapa 14 (alto 15 cm), soldado a cada columna';
  const abajo = c.sobre ? H : H - c.alto, arriba = abajo + c.alto;
  return { alto: c.alto, abajo, arriba, sobre: arriba - H + 0.02, texto, metalica: s === 'loseta' && cfg.solera !== 'concreto', ancho: s === 'loseta' ? (cfg.solera === 'concreto' ? 0.15 : 0.1) : SISTEMAS[s].grueso };
}
export const CIMIENTO = {
  bloque: { ancho: 0.4, alto: 0.25, barras: 4, sepEstribo: 0.2, desplante: 0.6 },
  colado: { ancho: 0.3, alto: 0.3, barras: 4, sepEstribo: 0.2, desplante: 0.35 },
};

// Columnas de concreto del bloque confinado: esquinas, cruces, extremos y, en paredes largas, una cada 3 m como máximo
const MAX = 12;
export function columnasDe(cfg, res) {
  const s = sistemaDe(cfg);
  if (s === 'loseta') return res.columnas;
  if (s === 'colado') return [];
  const clave = (c) => c.p.join(','), quedan = new Map(res.columnas.filter((c) => c.tipo !== 'paso').map((c) => [clave(c), c]));
  for (const i of [0, 1]) {
    const lineas = new Map();
    for (const c of res.columnas) (lineas.get(c.p[1 - i]) || lineas.set(c.p[1 - i], []).get(c.p[1 - i])).push(c);
    for (const l of lineas.values()) {
      l.sort((a, b) => a.p[i] - b.p[i]);
      const unidas = (a, b) => res.tramos.some((t) => t.tipo !== 'vano' && t.horizontal === (i === 0) && t.p1[1 - i] === a.p[1 - i] && t.p1[i] <= a.p[i] && t.p2[i] >= b.p[i]);
      let ult = null;
      l.forEach((c, k) => {
        if (k && !unidas(l[k - 1], c)) ult = null;
        if (quedan.has(clave(c)) || ult === null) { ult = c.p[i]; if (unidas(c, l[k + 1] || c) || (k && unidas(l[k - 1], c))) quedan.set(clave(c), c); return; }
        const sig = l[k + 1];
        if (sig && unidas(c, sig) && sig.p[i] - ult > MAX) { quedan.set(clave(c), c); ult = c.p[i]; }
      });
    }
  }
  return [...quedan.values()];
}
export const seccionColumna = (cfg) => (sistemaDe(cfg) === 'loseta' ? COLUMNA.seccion : 0.15);

// Materiales y mano de obra de paredes, cimiento y viga corona para bloque y concreto colado.
// `add` agrega un renglón; `concreto` agrega cemento, arena y piedrín hechos en obra.
export function cantidadesMuro({ cfg, res, est, add, concreto, m2Muro, areaPiso, postesT }) {
  const s = sistemaDe(cfg), C = CIMIENTO[s], M = est.metrosMuro, H = Number(cfg.altoMuro), D = 1.05;
  const FU = 'Fundaciones', PA = 'Paredes', VC = 'Viga corona y realce', PI = 'Contrapiso de concreto';
  const hierro = (cat, m38, m14) => { add(cat, 'var38', Math.ceil(m38 / 6 * D)); if (m14) add(cat, 'var14', Math.ceil(m14 / 6 * D)); add(cat, 'alambre', Math.ceil((m38 + (m14 || 0)) * 0.044)); };
  const huecos = res.tramos.filter((t) => t.tipo === 'puerta' || t.tipo === 'ventana'), mHueco = huecos.reduce((a, t) => a + t.largo * Q * 2 + 2, 0);
  const volCim = M * C.ancho * C.alto, exc = M * C.ancho * C.desplante + postesT * 0.5 * 0.5 * 0.3, volPostes = postesT * (0.15 * 0.15 * 3 + 0.5 * 0.5 * 0.3);
  const arosCim = (M / C.sepEstribo) * (2 * (C.ancho + C.alto) - 0.2);
  add(FU, 'mo_excavacion', exc, `Excavación de zanja ${C.ancho.toFixed(2)} × ${C.desplante.toFixed(2)} m`);
  add(FU, 'mo_fundacion', M);
  if (s === 'bloque') {
    const nc = est.nCol, seccion = 0.15 * 0.15, aro = 0.5;
    // cimiento + una hilada de arranque + viga asísmica 15×20 al nivel del piso
    const volAsis = M * 0.15 * 0.2;
    concreto(FU, (volCim + volAsis) * D, 'c3000', 'cimiento corrido y viga asísmica');
    add(FU, 'bloque', Math.ceil(M * 2.5 * D), 'Bloque de 6" para la hilada de arranque bajo el piso');
    hierro(FU, M * 8 * 1.1, arosCim + (M / 0.15) * 0.6);
    // paredes: se descuenta el espacio de columnas y de la viga intermedia
    const m2Cul = est.culatas.reduce((a, c) => a + c.area, 0), m2Blo = Math.max(0, m2Muro - nc * 0.15 * H - M * 0.15) + m2Cul;
    add(PA, 'bloque', Math.ceil(m2Blo * 12.5 * D), `Bloque de 6" (${m2Blo.toFixed(0)} m², 12.5 por m²${m2Cul ? ', con culatas' : ''})`);
    add(PA, 'cemento', Math.ceil(m2Blo * 0.17 * D), 'Cemento para pegar bloque'); add(PA, 'arena', m2Blo * 0.022 * D, 'Arena para pegar bloque');
    // la culata de bloque remata con una viga inclinada de concreto
    const mCol = nc * (H + C.desplante), mJamba = huecos.length * 2 * 2, mCul = est.culatas.reduce((a, c) => a + (c.tipo === 'bloque' ? c.viga : 0), 0);
    const vol = mCol * seccion + (M + mCul) * seccion + mJamba * 0.1 * 0.15 + volPostes;
    concreto(PA, vol * D, 'c3000', `${nc} columnas 15×15, viga intermedia${mCul ? ', vigas de culata' : ''} y jambas`);
    hierro(PA, (mCol + M + mCul) * 4 * 1.1 + mJamba * 2 * 1.1 + postesT * 14, (mCol + M + mCul) / 0.15 * aro + mJamba / 0.2 * 0.3 + postesT * 10);
    const contacto = nc * H * 0.4 + (M + mCul) * 0.3 + mJamba * 0.3 + M * 0.4 + M * 0.4; // columnas y vigas (intermedia, corona y asísmica), dos lados
    add(PA, 'tabla', Math.ceil(contacto / 0.75 / 4), 'Tabla 1"×12" para formaleta de columnas y vigas (4 usos)');
    add(PA, 'flete_mat', 1);
    add(PA, 'mo_bloque', m2Blo); add(PA, 'mo_confin', mCol + M + mCul + mJamba + postesT * 3);
    // corona
    concreto(VC, M * 0.15 * 0.2 * D, 'c3000', 'viga corona 15×20 cm'); hierro(VC, M * 4 * 1.1, M / 0.15 * 0.6);
    add(VC, 'mo_solera', M);
    return { volCim, volAsis, volCorona: M * 0.03, volElem: vol, m2Blo, exc };
  }
  // ---- concreto colado: todo el concreto llega premezclado en camión ----
  const volMuro = m2Muro * SISTEMAS.colado.grueso * D, eLosa = Math.max(0.1, Number(cfg.pisoEspesor) || 0), volLosa = areaPiso * eLosa * D, volBase = (volCim + volPostes) * D, contacto = m2Muro * 2 + mHueco * 0.1;
  const camiones = (v) => Math.max(1, Math.ceil(v / 7));
  add(FU, 'premezclado', volBase, 'Concreto premezclado 3000 PSI para cimiento (vigas bajo las paredes)');
  hierro(FU, M * C.barras * 1.1 + (M / 0.3) * 0.7 + postesT * 14, arosCim + postesT * 10);
  if (postesT) add(PA, 'mo_confin', postesT * 3, 'Armado, formaleta y colado de los postes de terraza');
  add(PI, 'premezclado', volLosa, `Concreto premezclado para losa de ${Math.round(eLosa * 100)} cm (${camiones(volLosa + volBase)} viajes de camión con el cimiento)`);
  add(PI, 'var46', Math.ceil(areaPiso * 10 / 6 * D), 'Varilla corrugada 4.6 mm para parrilla de losa @ 20 cm');
  add(PA, 'premezclado', volMuro, `Concreto premezclado 3000 PSI para paredes de 10 cm (${camiones(volMuro)} viajes de camión)`);
  add(PA, 'bomba', 1);
  add(PA, 'var46', Math.ceil(m2Muro * 13.4 / 6 * 1.1), 'Varilla corrugada 4.6 mm, malla @ 15 cm en los dos sentidos');
  const nudos = res.columnas.filter((c) => c.tipo !== 'paso').length;
  hierro(PA, nudos * 2 * (H + 0.4) + mHueco * 2 * 1.2);
  if (cfg.formaleta === 'madera') {
    const hojas = Math.ceil(contacto / 2.97 / 3);
    add(PA, 'plywood', hojas, `Plywood fenólico para formaleta (${contacto.toFixed(0)} m² de contacto, colado en 3 etapas)`);
    add(PA, 'cuarton', hojas * 5, 'Cuartón 2"×2" × 14 pies para armar la formaleta');
  } else add(PA, 'formaleta_alq', contacto);
  add(PA, 'desmoldante', contacto);
  add(PA, 'mo_formaleta', contacto); add(PA, 'mo_malla', m2Muro); add(PA, 'mo_colado', volMuro);
  hierro(VC, M * 4 * 1.1, M / 0.2 * 0.4); add(VC, 'mo_corona_colado', M);
  return { volCim: volBase, volMuro, volLosa, contacto, exc, camiones: camiones(volBase + volLosa) + camiones(volMuro) };
}

// Niveles de acabado: qué se prende y qué se apaga
export const NIVELES = {
  gris: { nombre: 'Obra gris', que: 'Estructura, techo, piso de concreto, puertas, ventanas, luz y agua. Sin repello, pintura, cerámica ni cielo.', cfg: { repello: 0, pintura: 0, ceramica: 0, cielo: 'no', verjas: 0, muebleCocina: 0, aislante: 0, canales: 0, acera: 0, agua: 'no' } },
  economica: { nombre: 'Económica', que: 'Repellada y pintada, piso de concreto, baño y cocina funcionando. Sin cielo, cerámica, verjas, tanque ni mueble de cocina.', cfg: { repello: 1, pintura: 1, ceramica: 0, cielo: 'no', verjas: 0, muebleCocina: 0, aislante: 0, canales: 0, acera: 0, agua: 'no' } },
  completa: { nombre: 'Llave en mano', que: 'Todo terminado: cerámica, cielo PVC, verjas, mueble de cocina, tanque, canales y acera.', cfg: { repello: 1, pintura: 1, ceramica: 1, cielo: 'pvc', verjas: 1, muebleCocina: 1, aislante: 1, canales: 1, acera: 1, agua: 'tanque' } },
};
export const nivelDe = (cfg) => Object.keys(NIVELES).find((k) => Object.entries(NIVELES[k].cfg).every(([c, v]) => String(cfg[c]) === String(v))) || null;
