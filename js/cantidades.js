// Cálculo de cantidades de obra (lo que hay que comprar) para toda la casa.
import { Q, LOSETAS, LOSETA_POR_Q, COLUMNA } from './catalogo.js';
import { filasDeTramo, alturasVentana } from './modelo.js';
import { ladoExterior } from './ambientes.js';
import { normRect, postesTerraza, techoTerraza, areaConstruible } from './exterior.js';
import { calcularCubierta } from './techo.js';
import { calcularEstructura, SISTEMA } from './estructura.js';
import { dividir } from './modelo.js';
import { sistemaDe, cantidadesMuro } from './sistemas.js';

// Dosificación por m³ de concreto (bolsas de 42.5 kg, m³ de arena y piedrín)
const MEZCLA = {
  c3000: { cemento: 9.0, arena: 0.5, piedrin: 0.7 }, // fundaciones
  c2500: { cemento: 7.5, arena: 0.55, piedrin: 0.8 }, // piso
};
const DESP = 1.05; // 5 % de desperdicio
const si = (v) => Number(v) === 1 || v === true || v === '1';

export { geometriaTecho } from './techo.js';

export function calcularCantidades(proy, res, amb, inst) {
  const cfg = proy.config;
  const items = [];
  const add = (cat, id, cant, desc, extra = {}) => items.push({ cat, id, cant: Math.round(cant * 100) / 100, desc, ...extra });
  const nCol = res.columnas.length;
  const tramosSolidos = res.tramos.filter((t) => t.tipo !== 'vano' && t.tipo !== 'error');
  // m² de pared de un tramo: en losetas va por filas enteras; en bloque y concreto colado, con las alturas reales
  const m2Tramo = (t) => { if (sistemaDe(cfg) === 'loseta') return t.largo * Q * filasDeTramo(t, cfg).total * cfg.altoLoseta; const H = Number(cfg.altoMuro), v = t.tipo === 'ventana' ? alturasVentana(t, cfg) : null; return t.largo * Q * Math.max(0, t.tipo === 'muro' ? H : t.tipo === 'puerta' ? H - Number(cfg.altoPuerta) : H - (Math.min(H, v[1]) - v[0])); };
  const mMuro = tramosSolidos.reduce((s, t) => s + t.largo * Q, 0);
  const areaInterior = amb.ambientes.reduce((s, a) => s + a.area, 0);
  // Terrazas y porches: losa, postes con zapata y techo de una agua
  const terr = (proy.terrazas || []).map((t) => {
    const r = normRect(t);
    return { area: (r.x1 - r.x0) * (r.y1 - r.y0) * Q * Q, postes: postesTerraza(t, proy.muros).length, techo: techoTerraza(t, res.caja, cfg) };
  });
  const areaTerr = terr.reduce((a, t) => a + t.area, 0), postesT = terr.reduce((a, t) => a + t.postes, 0);

  // Cubierta y estructura del sistema (columnas, fundación corrida, solera, culatas)
  const cub = calcularCubierta(res, amb, cfg);
  const g = cub?.principal || null;
  const est = calcularEstructura(proy, res, cub);

  const sis = sistemaDe(cfg), deLoseta = sis === 'loseta';
  // 1. Prefabricado
  if (deLoseta) {
  for (const l of LOSETAS) add('Paredes', 'los_' + l.q, res.losetas[l.q]);
  const culLos = est.culatas.filter((c) => c.tipo === 'losetas');
  if (culLos.length) {
    const area = culLos.reduce((a, c) => a + c.area, 0);
    add('Paredes', 'los_8', Math.ceil(area / (2 * cfg.altoLoseta) * 1.25), `Loseta 2.00 m para cortar en culatas (${area.toFixed(1)} m² de triángulo)`);
  }
  for (const [L, n] of Object.entries(est.columnas)) if (n > 0) add('Paredes', Number(L) === 3.8 ? 'columna38' : 'columna', n, `Columna pretensada 13×13 cm × ${Number(L).toFixed(2)} m${Number(L) === 3.8 && est.largo !== 3.8 ? ' (culatas)' : ''}`);
  if (postesT) add('Paredes', 'columna', postesT, `Columna pretensada 13×13 cm para terraza (${postesT} postes)`);
  add('Paredes', 'flete', 1);
  }

  // 2. Fundaciones
  const emb = est.emb;
  const mFund = est.metrosMuro; // la fundación corre bajo todas las paredes, también bajo puertas
  const mezcla = (vol, tipo) => Object.fromEntries(Object.entries(MEZCLA[tipo]).map(([k, v]) => [k, v * vol]));
  let volZap = 0, volDado = 0, volViga = 0, exc = 0, m38 = 0, m14 = 0;
  const volZapT = postesT * cfg.zapata * cfg.zapata * cfg.zapataAlto;
  if (est.fundacion === 'corrido') {
    // Sistema de mercado: cimiento corrido 40×30 cm (4 Ø3/8", estribos Ø1/4" @ 20 cm) bajo todas las paredes
    // y un dado de concreto que abraza cada columna desde el cimiento hasta el piso.
    const C = SISTEMA.corrido;
    volViga = mFund * C.ancho * C.alto;
    volDado = nCol * (SISTEMA.dado ** 2 - COLUMNA.seccion ** 2) * Math.max(0, est.desplante - C.alto);
    exc = mFund * C.ancho * est.desplante + nCol * Math.max(0, 0.5 - C.ancho) * 0.5 * est.desplante; // el concreto se cuela contra la zanja; se ensancha en cada columna
    m38 = mFund * C.barras * 1.1 + nCol * 4 * (est.desplante - 0.05); // + 4 bastones por dado
    m14 = (mFund / C.sepEstribo) * (2 * (C.ancho + C.alto) - 0.2) + nCol * 3 * 4 * SISTEMA.dado;
  } else {
    const volZapC = nCol * cfg.zapata * cfg.zapata * cfg.zapataAlto;
    volZap = volZapC;
    volDado = nCol * (0.4 * 0.4 - COLUMNA.seccion ** 2) * Math.max(0, emb - cfg.vigaAlto);
    volViga = mMuro * cfg.vigaAncho * cfg.vigaAlto;
    exc = nCol * 0.8 * 0.8 * (emb + cfg.zapataAlto) + mMuro * 0.4 * (cfg.vigaAlto + 0.1);
    const barrasZap = Math.ceil(cfg.zapata / 0.15) + 1;
    m38 = mMuro * 4 * 1.1 + nCol * barrasZap * 2 * (cfg.zapata - 0.1);
    m14 = (mMuro / 0.15) * (2 * (cfg.vigaAncho + cfg.vigaAlto) - 0.1);
  }
  if (postesT) { const b = Math.ceil(cfg.zapata / 0.15) + 1; m38 += postesT * b * 2 * (cfg.zapata - 0.1); }
  // Solera de concreto (si se escoge en vez de la metálica)
  let volSolera = 0;
  if (est.solera === 'concreto') {
    const S = SISTEMA.soleraConcreto;
    volSolera = est.metrosSolera * S.ancho * S.alto;
    m38 += est.metrosSolera * S.barras * 1.1;
    m14 += (est.metrosSolera / S.sepEstribo) * (2 * (S.ancho + S.alto) - 0.1);
  }
  const volFund = (volZap + volDado + volViga + volZapT + volSolera) * DESP;
  const volPiso = (areaInterior + areaTerr) * cfg.pisoEspesor * DESP;
  const concreto = (cat, vol, tipo, que) => {
    const m = mezcla(vol, tipo);
    add(cat, 'cemento', Math.ceil(m.cemento), `Cemento para ${que} (${vol.toFixed(1)} m³ de concreto)`);
    add(cat, 'arena', m.arena, `Arena para ${que}`); add(cat, 'piedrin', m.piedrin, `Piedrín para ${que}`);
  };
  const FU = 'Fundaciones', VC = 'Viga corona y realce';
  let muro = null;
  if (deLoseta) {
  concreto(FU, volFund, 'c3000', est.fundacion === 'corrido' ? 'cimiento corrido y dados' : 'zapatas y vigas');
  add(FU, 'var38', Math.ceil(m38 / 6 * DESP));
  add(FU, 'var14', Math.ceil(m14 / 6 * DESP));
  add(FU, 'alambre', Math.ceil((m38 + m14) * 0.02 * 2.2));
  add(FU, 'mo_excavacion', exc, `Excavación ${est.fundacion === 'corrido' ? `de zanja ${SISTEMA.corrido.ancho.toFixed(2)} × ${est.desplante.toFixed(2)} m` : 'para zapatas y vigas'}`);
  add(FU, 'mo_fundacion', mFund);
  add('Paredes', 'mo_columna', nCol + postesT);
  add('Paredes', 'mo_loseta', res.totalLosetas);
  add(VC, 'mo_solera', est.metrosSolera);
  } else {
    const m2Muro = tramosSolidos.reduce((a, t) => a + m2Tramo(t), 0);
    muro = cantidadesMuro({ cfg, res, est, add, concreto, m2Muro, areaPiso: areaInterior + areaTerr, postesT });
    exc = muro.exc;
  }
  // Contrapiso de toda la casa y terrazas
  if (sis !== 'colado') concreto('Contrapiso de concreto', volPiso, 'c2500', `contrapiso de ${(cfg.pisoEspesor * 100).toFixed(1)} cm`);
  add('Contrapiso de concreto', 'mo_contrapiso', areaInterior + areaTerr);
  // Recuadro metálico para subir el techo sobre la pared exterior, forrado con fibrocemento
  const realce = Number(cfg.realce) || 0, mExt = res.tramos.filter((t) => ladoExterior(t, amb.exterior)).reduce((a, t) => a + t.largo * Q, 0);
  if (realce > 0 && mExt) {
    const parales = Math.ceil(mExt / 1.2) + 4, ml = mExt * 2 + parales * realce + parales * Math.hypot(1.2, realce) * 0.25;
    add(VC, 'tubo2', Math.ceil(ml / 5.8 * DESP), `Tubo cuadrado 2"×2" × 6 m: recuadro de ${realce.toFixed(2)} m sobre ${mExt.toFixed(1)} m de pared`);
    add(VC, 'fibrocemento', Math.ceil(mExt * realce * 2 / 2.97 * 1.1), 'Fibrocemento 8 mm para forrar el recuadro por las dos caras');
    add(VC, 'mo_realce', mExt);
  }

  // 3. Techo (rectangular, en L, U o T; dos aguas, cuatro aguas o una agua)
  if (cub) {
    const metros = (mat) => cub.piezas.reduce((a, x) => a + (x.mat === mat ? x.metros : 0), 0), mViga = metros('perlin6'), usa = (mat) => [...new Set(cub.piezas.filter((x) => x.mat === mat).map((x) => ({ Cercha: 'cerchas', Viga: 'vigas', 'Media viga': 'medias vigas', Limatesa: 'limatesas', Limahoya: 'limahoyas', 'Perlín': 'perlines', Parales: 'parales' })[x.pieza]))].join(', ');
    const culLam = est.culatas.filter((c) => c.tipo === 'lamina');
    const mVigaCulata = est.culatas.reduce((a, c) => a + (c.tipo === 'bloque' ? 0 : c.viga), 0) + culLam.reduce((a, c) => a + c.luz * 1.5, 0); // + parales de la culata de lámina
    add('Techo', 'perlin4', Math.ceil((metros('perlin4') + mVigaCulata) / 5.8 * DESP), `Perlín 2"×4" chapa 16 × 6 m (${usa('perlin4')}${est.culatas.some((c) => c.tipo !== 'bloque') ? ', marcos de culata' : ''})`);
    if (mViga) add('Techo', 'perlin6', Math.ceil(mViga / 5.8 * DESP), `Perlín 2"×6" chapa 14 × 6 m (${usa('perlin6')}, dobles)`);
    if (est.solera === 'metalica') add(VC, 'solera_c', Math.ceil(est.metrosSolera / 5.8 * DESP), `Perfil C 6"×2" chapa 14 (solera sobre ${est.metrosSolera.toFixed(1)} m de pared, soldada a cada columna)`);
    add(VC, 'anclaje', est.anclajes, deLoseta ? `Anclajes: ${est.nCol} columna-solera y ${est.anclajes - est.nCol} viga-solera` : 'Anclajes de vigas de techo a la viga corona');
    const hastialLam = culLam.reduce((a, c) => a + c.area, 0);
    const mlZinc = cub.area / cfg.anchoLamina + hastialLam * 2 / cfg.anchoLamina;
    add('Techo', 'zinc', Math.ceil(mlZinc * DESP), `Lámina zinc troquelada cal. 26 (${cub.area.toFixed(1)} m² de techo ${cub.forma}${hastialLam ? ' + culatas de lámina' : ''})`);
    if (cub.cumbrera || cub.limatesa) add('Techo', 'cumbrera', Math.ceil(cub.cumbrera + cub.limatesa), `Cumbrera${cub.limatesa ? ' y limatesas' : ''}`);
    if (cub.limahoya) add('Techo', 'limahoya', Math.ceil(cub.limahoya), `Limahoya (canal de unión de techos), ${cub.limahoya.toFixed(1)} m`);
    add('Techo', 'tornillo', Math.ceil(cub.area * 6 * DESP), 'Tornillo de techo con arandela (6 por m²)');
    add('Techo', 'soldadura', 1 + Math.floor(cub.area / 150));
    if (si(cfg.aislante)) add('Techo', 'aislante', Math.ceil(cub.area * 1.05), 'Aislante térmico reflectivo bajo el zinc (baja el calor y el ruido de la lluvia)');
    if (si(cfg.canales)) {
      // canal en los aleros bajos (los lados largos de cada parte); un bajante cada 8 m
      const mCanal = cub.partes.reduce((a, t) => a + (t.cuatro ? 2 * (t.largo + t.luzMuros + 2 * t.alero) : t.dos ? 2 * t.largo : t.largo), 0);
      add('Techo', 'canal', Math.ceil(mCanal), 'Canal de lluvia en aleros');
      add('Techo', 'mo_canal', mCanal);
      add('Techo', 'bajante', Math.max(2, Math.ceil(mCanal / 8)), 'Bajante de lluvia (uno cada 8 m de canal)');
    }
  }
  const areaTechoTotal = (cub?.area || 0) + terr.reduce((a, t) => a + t.techo.area, 0);
  if (areaTechoTotal) add('Techo', 'mo_techo', areaTechoTotal);
  for (const [i, t] of terr.entries()) {
    const tt = t.techo, n = terr.length > 1 ? ` ${i + 1}` : '';
    add('Techo', 'perlin4', Math.ceil(tt.filasPerlin * tt.largo / 5.8 * DESP), `Perlín 2"×4" para techo de terraza${n}`);
    add('Techo', 'perlin6', Math.ceil(tt.largo * 2 / 5.8 * DESP), `Perlín 2"×6" (viga frontal) de terraza${n}`);
    add('Techo', 'zinc', Math.ceil(tt.laminas * (tt.faldon + 0.05) * DESP), `Lámina zinc para terraza${n} (${tt.laminas} de ${tt.faldon.toFixed(2)} m)`);
    add('Techo', 'tornillo', Math.ceil(tt.laminas * tt.filasPerlin * 3 * DESP), `Tornillos de techo de terraza${n}`);
  }

  // 4. Eléctrico
  const r = inst.resumen;
  if (r) {
    add('Electricidad', 'luminaria', r.luces);
    add('Electricidad', 'toma', r.tomas);
    add('Electricidad', 'gfci', r.gfci);
    add('Electricidad', 'apagador', r.apagadores);
    add('Electricidad', 'caja_oct', r.luces);
    add('Electricidad', 'caja_rect', r.tomas + r.gfci + r.apagadores);
    add('Electricidad', 'cable12', Math.ceil(r.cable12 * 1.1));
    add('Electricidad', 'cable14', Math.ceil(r.cable14 * 1.1));
    add('Electricidad', 'conduit', Math.ceil(r.conduit / 3 * 1.1));
    add('Electricidad', r.espacios <= 8 ? 'panel_8' : r.espacios <= 12 ? 'panel_12' : r.espacios <= 16 ? 'panel' : 'panel_24', 1);
    add('Electricidad', 'breaker', r.circuitos);
    add('Electricidad', 'breaker2', 1);
    add('Electricidad', 'tierra', 1);
    add('Electricidad', 'acometida', 1);
    add('Electricidad', 'mo_elec', r.luces + r.tomas + r.gfci + r.apagadores);
    add('Electricidad', 'mo_panel', 1);
    // Hidrosanitario
    const DEL_BANO = ['inodoro', 'lavamanos', 'ducha'], COC = 'Cocina y lavado';
    for (const [k, n] of Object.entries(r.aparatos)) add(DEL_BANO.includes(k) ? 'Baños' : COC, k, n);
    const enBano = DEL_BANO.reduce((a, k) => a + (r.aparatos[k] || 0), 0);
    if (enBano) add('Baños', 'mo_aparato', enBano);
    // Azulejo: 1.20 m de alto en todo el baño y 2.00 m en la ducha; salpicadero de 0.60 m en cocina
    const banos = amb.ambientes.filter((a) => a.tipo === 'bano'), per = (a) => 2 * ((a.rect.x1 - a.rect.x0) + (a.rect.y1 - a.rect.y0)) * Q;
    const m2Azu = banos.reduce((s, a) => s + per(a) * 1.2 + (/medio/i.test(a.nombre) ? 0 : 2.7 * 0.8), 0);
    if (m2Azu) { add('Baños', 'azulejo', Math.ceil(m2Azu * 1.08)); add('Baños', 'pegamento', Math.ceil(m2Azu / 4)); add('Baños', 'mo_azulejo', m2Azu); add('Baños', 'bano_acc', banos.length); }
    const nCoc = amb.ambientes.filter((a) => a.tipo === 'cocina').length;
    if (nCoc) {
      const ml = (proy.muebles || []).reduce((s, m) => s + (m.tipo === 'cocinaL' ? 2 : m.tipo === 'mesada' ? 1.2 : m.tipo === 'isla' ? 1.6 : 0), 0) || nCoc * 2.4;
      if (si(cfg.muebleCocina ?? 1)) add(COC, 'gabinete', ml);
      add(COC, 'azulejo', Math.ceil(ml * 0.6 * 1.08), 'Azulejo para salpicadero de cocina'); add(COC, 'pegamento', Math.ceil(ml * 0.6 / 4)); add(COC, 'mo_azulejo', ml * 0.6);
    }
    if (inst.hidro.length > enBano) add(COC, 'mo_cocina', 1);
    add('Agua y drenaje', 'mo_hidro', inst.hidro.length);
    add('Agua y drenaje', 'mo_caja', r.cajas);
    add('Agua y drenaje', 'pvc34', Math.ceil(r.agua34 * 1.1 / 6), 'Tubo PVC 3/4" × 6 m (tubería principal de agua)');
    add('Agua y drenaje', 'pvc12', Math.ceil(r.agua12 * 1.15 / 6), 'Tubo PVC 1/2" × 6 m (ramales de agua por cuarto)');
    // ventilación sanitaria: un tubo de 2" de unos 4 m por baño, saliendo sobre el techo
    add('Agua y drenaje', 'pvc2', Math.ceil((r.des2 + r.banos * 4) * 1.15 / 6), 'Tubo PVC 2" (drenajes y ventilación de baños) × 6 m');
    add('Agua y drenaje', 'pvc4', Math.ceil(r.des4 * 1.15 / 6));
    add('Agua y drenaje', 'accesorios', inst.hidro.length);
    add('Agua y drenaje', 'caja_reg', r.cajas);
    add('Agua y drenaje', 'llave_paso', r.llaves, 'Llave de paso (general y una por cuarto con agua)');
    if (cfg.agua === 'tanque' || cfg.agua === 'cisterna') add('Agua y drenaje', 'tanque', 1, 'Tanque de 1100 L elevado (reserva para cortes de agua)');
    if (cfg.agua === 'cisterna') add('Agua y drenaje', 'cisterna', 1);
    if (si(cfg.fosa)) {
      const hab = amb.ambientes.filter((a) => a.tipo === 'habitacion').length;
      const personas = Math.max(4, hab * 2);
      add('Agua y drenaje', 'fosa', 1, `Fosa séptica y pozo de absorción para ${personas} personas (≈ ${(personas * 0.4).toFixed(1)} m³)`);
    }
  }

  // 5. Puertas, ventanas y acabados
  let pInt = 0, pExt = 0, m2Ven = 0, m2VenExt = 0;
  for (const t of res.tramos) {
    if (t.tipo === 'puerta') (ladoExterior(t, amb.exterior) ? pExt++ : pInt++);
    if (t.tipo === 'ventana') { const [d, h] = alturasVentana(t, cfg), m = t.largo * Q * (h - d); m2Ven += m; if (ladoExterior(t, amb.exterior)) m2VenExt += m; }
  }
  const PV = 'Puertas y ventanas';
  add(PV, 'puerta_int', pInt); add(PV, 'puerta_ext', pExt); add(PV, 'marco', pInt + pExt);
  add(PV, 'cerradura', pInt); add(PV, 'cerradura_ext', pExt); add(PV, 'mo_puerta', pInt + pExt);
  add(PV, 'ventana', m2Ven); if (si(cfg.verjas ?? 1)) add(PV, 'verja', m2VenExt);
  add(PV, 'mo_ventana', m2Ven);
  if (Number(cfg.ceramica)) {
    const PC = 'Piso cerámico';
    add(PC, 'ceramica', Math.ceil(areaInterior * 1.08)); add(PC, 'pegamento', Math.ceil(areaInterior / 4)); add(PC, 'fragua', areaInterior); add(PC, 'mo_ceramica', areaInterior);
  }
  // en bloque también se repellan y pintan las culatas y la viga corona, que va sobre la pared
  const m2Pared = (tramosSolidos.reduce((s, t) => s + m2Tramo(t), 0) + (realce > 0 ? mExt * realce : 0) + (sis === 'bloque' ? est.culatas.reduce((a, c) => a + c.area, 0) + est.metrosMuro * 0.2 : 0)) * 2;
  if (si(cfg.repello) && sis === 'colado') {
    // la pared colada sale lisa: solo se resanan poros y juntas de la formaleta
    add('Repello y fino', 'fino', Math.ceil(m2Pared / 16), 'Fino Drytec 40 kg para resane'); add('Repello y fino', 'mo_resane', m2Pared);
  } else if (si(cfg.repello)) {
    // repello de 1.5 cm con mortero 1:4 (0.12 bolsas de cemento y 0.018 m³ de arena por m²) y fino de 3 mm
    const RE = 'Repello y fino';
    add(RE, 'cemento', Math.ceil(m2Pared * 0.12 * DESP), `Cemento para repello (${Math.round(m2Pared)} m², dos caras)`);
    add(RE, 'arena', m2Pared * 0.018 * DESP, 'Arena para repello');
    add(RE, 'fino', Math.ceil(m2Pared / 8)); add(RE, 'mo_repello', m2Pared);
  }
  if (si(cfg.pintura ?? 1)) {
  add('Pintura', 'sellador', Math.ceil(m2Pared / 35));
  add('Pintura', 'pintura', Math.ceil(m2Pared * 2 / 30), `Pintura látex, 2 manos (${Math.round(m2Pared)} m² de pared)`);
  add('Pintura', 'mo_pintura', m2Pared);
  }
  if (cfg.cielo === 'pvc' || cfg.cielo === 'gypsum') { add('Cielo raso', 'cielo_' + cfg.cielo, Math.ceil(areaInterior * 1.05)); add('Cielo raso', 'mo_cielo', areaInterior); }

  // 6. Exterior: muro perimetral, portón y barandas
  let perim = null;
  if (si(cfg.muroPerimetral) && proy.lote) {
    const l = normRect(proy.lote);
    const lados = [[l.x0, l.x1], [l.x0, l.x1], [l.y0, l.y1], [l.y0, l.y1]];
    const porton = Math.round((Number(cfg.portonAncho) || 3) / Q);
    let largoTotal = 0, cols = 0; const los = {};
    lados.forEach(([a, b], k) => {
      let L = b - a;
      if (k === 1) L -= porton; // el portón va en el frente
      largoTotal += L;
      const piezas = dividir(Math.max(0, L)) || [];
      cols += piezas.length + (k === 1 ? 2 : 1);
      for (const q of piezas) los[q] = (los[q] || 0) + 1;
    });
    const filas = Math.round((Number(cfg.altoPerimetral) || 2) / cfg.altoLoseta);
    for (const [q, n] of Object.entries(los)) add('Exteriores', 'los_' + q, n * filas, `Loseta ${(q * Q).toFixed(2)} m para muro perimetral`);
    add('Exteriores', 'columna', cols, `Columna pretensada para muro perimetral (${cols})`);
    const vol = (largoTotal * Q * SISTEMA.corrido.ancho * SISTEMA.corrido.alto + cols * SISTEMA.dado ** 2 * 0.4) * DESP; // cimiento corrido + dados
    add('Exteriores', 'cemento', Math.ceil(vol * MEZCLA.c3000.cemento), 'Cemento para fundación del muro perimetral');
    add('Exteriores', 'arena', vol * MEZCLA.c3000.arena, 'Arena para fundación del muro perimetral');
    add('Exteriores', 'piedrin', vol * MEZCLA.c3000.piedrin, 'Piedrín para fundación del muro perimetral');
    add('Exteriores', 'var38', Math.ceil(largoTotal * Q * 4 * 1.1 / 6 * DESP), 'Varilla 3/8" para viga del muro perimetral');
    add('Exteriores', 'porton', 1, `Portón metálico de ${(Number(cfg.portonAncho) || 3).toFixed(2)} m`);
    add('Exteriores', 'mo_perimetral', largoTotal * Q);
    perim = { largo: largoTotal * Q, cols, filas, vol };
  }
  if (si(cfg.baranda) && terr.length) {
    let ml = 0;
    for (const t of proy.terrazas) { const r2 = normRect(t); const pegado = techoTerraza(t, res.caja, cfg).lado; ml += 2 * ((r2.x1 - r2.x0) + (r2.y1 - r2.y0)) * Q - (pegado ? ((pegado === 'N' || pegado === 'S') ? (r2.x1 - r2.x0) : (r2.y1 - r2.y0)) * Q : 0) - 1.2; }
    add('Exteriores', 'baranda', Math.max(0, Math.ceil(ml)), 'Baranda metálica de terraza (deja 1.20 m de entrada)');
  }

  // Acera perimetral de 0.80 m (protege la fundación del agua de lluvia) y acceso
  let volAcera = 0;
  if (si(cfg.acera) && res.caja) {
    const perimetroCasa = (cub?.perimetro || (res.caja.ancho + res.caja.fondo) * 2);
    const m2Acera = perimetroCasa * 0.8 + 3.2;
    volAcera = m2Acera * 0.075 * DESP;
    const ma = mezcla(volAcera, 'c2500');
    add('Exteriores', 'mo_acera', m2Acera);
    add('Exteriores', 'cemento', Math.ceil(ma.cemento), `Cemento para acera perimetral (${m2Acera.toFixed(1)} m²)`);
    add('Exteriores', 'arena', ma.arena, 'Arena para acera perimetral');
    add('Exteriores', 'piedrin', ma.piedrin, 'Piedrín para acera perimetral');
  }

  // 7. Generales (lo que todo presupuesto serio incluye)
  if (si(cfg.estudioSuelo)) add('Preliminares y trámites', 'estudio_suelo', 1, 'Estudio de suelo y topografía (lo pide el ingeniero para diseñar la fundación)');
  if (si(cfg.acometidas)) { add('Preliminares y trámites', 'conexion_agua', 1); add('Preliminares y trámites', 'conexion_luz', 1); }
  if (si(cfg.equipo)) add('Preliminares y trámites', 'equipo', 1, 'Alquiler de herramientas y equipo (mezcladora, andamios, vibrador)');
  if (si(cfg.permisos)) add('Preliminares y trámites', 'permisos', 1, 'Permiso de construcción y firma de planos por profesional');
  add('Entrega', 'limpieza', 1, 'Botado de ripio');
  add('Entrega', 'mo_limpieza', areaInterior);
  add('Preliminares y trámites', 'mo_trazo', areaInterior + areaTerr);

  if (!res.caja && !terr.length) items.length = 0; // sin casa dibujada no hay nada que cobrar (ni tanque ni acometidas)
  return {
    items,
    datos: { areaInterior, areaTerr, postesT, terr, cubierta: cub, estructura: est, muro, perim, caja: res.caja, mMuro, volFund: muro ? muro.volCim + (muro.volAsis || 0) : volFund, volPiso: muro?.volLosa ?? volPiso, volZap, volViga, volDado, volSolera, volAcera, exc, emb, realce, mExt, techo: g, m2Pared, pInt, pExt, m2Ven },
  };
}
