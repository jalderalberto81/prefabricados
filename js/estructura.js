// Estructura del sistema de columnas y losetas tal como se construye en el mercado centroamericano
// (Nicaragua, Costa Rica, El Salvador). Referencias:
//  - LanammeUCR (2021): en este sistema las columnas son el elemento crítico; la solera (viga corona)
//    da apoyo lateral a las paredes y no debe haber más de 6 m sin apoyo (Código Sísmico de C.R.).
//    Solera ensayada: perfil C 150×50×2.37 mm soldado a las columnas con varilla doblada.
//  - Manual JICA / VMVDU El Salvador (sistema bloque-panel): solera de fundación corrida de 40×30 cm
//    con 4 Ø3/8" y estribos Ø1/4" @ 20 cm, desplante mínimo 50 cm bajo el terreno, columnas coladas en
//    la fundación; solera de coronamiento mínima 15×15 cm con 4 Ø3/8"; un solo nivel; culatas con piezas
//    cortadas a la pendiente; casas de más de 50 m² con revisión estructural.
import { Q, COLUMNA } from './catalogo.js';
import { sistemaDe, columnasDe, CIMIENTO } from './sistemas.js';

export const SISTEMA = {
  largosColumna: [3.3, 3.8],
  empotramientoMin: 0.55, // lo mínimo que se entierra una columna (desplante ≥ 0.50 m + base)
  desplanteMin: 0.5,
  corrido: { ancho: 0.4, alto: 0.3, barras: 4, sepEstribo: 0.2 },
  dado: 0.35, // pedestal de concreto alrededor de cada columna, desde el cimiento hasta el piso
  soleraConcreto: { ancho: 0.15, alto: 0.15, barras: 4, sepEstribo: 0.15 },
  maxSinApoyo: 6, // m de pared sin pared perpendicular
};

// Columna más corta que deja el empotramiento mínimo
export function columnaPara(altoSobrePiso) {
  return SISTEMA.largosColumna.find((L) => L - altoSobrePiso - 0.05 >= SISTEMA.empotramientoMin) || null;
}

const toca = (A, B) => (A.maxX === B.minX || B.maxX === A.minX) && A.minY < B.maxY && B.minY < A.maxY
  || (A.maxY === B.minY || B.maxY === A.minY) && A.minX < B.maxX && B.minX < A.maxX;

export function calcularEstructura(proy, res, cub) {
  const cfg = proy.config;
  const alto = Number(cfg.altoMuro);
  const auto = cfg.columnaAuto === undefined || Number(cfg.columnaAuto) === 1;
  const largo = auto ? (columnaPara(alto) || 3.8) : Number(cfg.largoColumna);
  const emb = largo - alto - 0.05;
  const desplante = Math.max(SISTEMA.desplanteMin + 0.1, emb + 0.05); // fondo de la zanja bajo el piso
  const avisos = [];
  if (!columnaPara(alto)) avisos.push(`Con paredes de ${alto.toFixed(2)} m ni la columna de 3.80 m queda bien enterrada (mínimo ${SISTEMA.empotramientoMin} m).`);
  if (emb < SISTEMA.empotramientoMin) avisos.push(`La columna de ${largo.toFixed(2)} m solo queda enterrada ${emb.toFixed(2)} m; usa la de 3.80 m.`);

  // Culatas: la pared triangular bajo el techo en los extremos de un techo a dos aguas o una agua
  const culatas = [];
  const sobrePiso38 = 3.8 - emb; // lo que sobresale una columna de 3.80 enterrada igual que las demás
  for (const p of cub?.partes || []) {
    if (p.cuatro) continue;
    const C = p.caja;
    const extremos = p.ejeX
      ? [{ fijo: C.minX, eje: 'x', desde: C.minY, hasta: C.maxY, borde: { minX: C.minX, maxX: C.minX, minY: C.minY, maxY: C.maxY } }, { fijo: C.maxX, eje: 'x', desde: C.minY, hasta: C.maxY, borde: { minX: C.maxX, maxX: C.maxX, minY: C.minY, maxY: C.maxY } }]
      : [{ fijo: C.minY, eje: 'y', desde: C.minX, hasta: C.maxX, borde: { minX: C.minX, maxX: C.maxX, minY: C.minY, maxY: C.minY } }, { fijo: C.maxY, eje: 'y', desde: C.minX, hasta: C.maxX, borde: { minX: C.minX, maxX: C.maxX, minY: C.maxY, maxY: C.maxY } }];
    for (const ex of extremos) {
      // si el extremo da contra otra parte del techo (casa en L/T/U) no hay culata ahí
      const otra = (cub.partes || []).some((o) => o !== p && toca(o.caja, C) && (ex.eje === 'x' ? (o.caja.maxX === ex.fijo || o.caja.minX === ex.fijo) && o.caja.minY < C.maxY && C.minY < o.caja.maxY : (o.caja.maxY === ex.fijo || o.caja.minY === ex.fijo) && o.caja.minX < C.maxX && C.minX < o.caja.maxX));
      if (otra) continue;
      const luz = p.luzMuros, subida = p.subida;
      const cols = res.columnas.filter((c) => (ex.eje === 'x' ? c.p[0] === ex.fijo && c.p[1] > ex.desde && c.p[1] < ex.hasta : c.p[1] === ex.fijo && c.p[0] > ex.desde && c.p[0] < ex.hasta)).length;
      const conLosetas = alto + subida + 0.05 <= sobrePiso38;
      culatas.push({
        tipo: conLosetas ? 'losetas' : 'lamina', luz, subida, columnas: conLosetas ? cols : 0,
        area: luz * subida / 2,
        viga: p.dos ? 2 * Math.hypot(luz / 2, subida) : Math.hypot(luz, subida),
      });
    }
  }
  const metrosMuro = res.metrosMuro || 0; // todos los muros, con puertas y ventanas
  const nCol = res.columnas.length;
  const colCulata = culatas.reduce((a, c) => a + c.columnas, 0);
  const soleraTipo = cfg.solera === 'concreto' ? 'concreto' : 'metalica';
  // anclajes: cada columna se suelda a la solera; cada viga o cercha se ancla con 2 angulares
  const apoyos = (cub?.partes || []).reduce((a, p) => a + p.nVigas * 2, 0) + (cub ? cub.armado.medias.length + cub.armado.limatesas.length : 0);
  const sis = sistemaDe(cfg);
  if (sis !== 'loseta') {
    // bloque confinado o concreto colado: no hay piezas prefabricadas
    const C = CIMIENTO[sis], cols = columnasDe(cfg, res);
    for (const c of culatas) { c.tipo = sis === 'bloque' ? 'bloque' : 'lamina'; c.columnas = 0; }
    return {
      sistema: sis, corrido: C, largo: alto + C.desplante, emb: C.desplante, desplante: C.desplante, auto, avisos: [], culatas, colCulata: 0,
      nCol: cols.length, cols, columnas: {}, fundacion: 'corrido', solera: 'concreto', metrosSolera: metrosMuro, anclajes: apoyos, seccion: 0.15, metrosMuro,
    };
  }
  return {
    sistema: sis, corrido: SISTEMA.corrido, cols: res.columnas,
    largo, emb, desplante, auto, avisos, culatas, colCulata, nCol,
    columnas: { [largo]: nCol - (largo === 3.8 ? 0 : colCulata), ...(largo === 3.8 ? {} : { 3.8: colCulata }) },
    fundacion: cfg.fundacion === 'zapatas' ? 'zapatas' : 'corrido',
    solera: soleraTipo, metrosSolera: metrosMuro, anclajes: nCol + apoyos,
    seccion: COLUMNA.seccion, metrosMuro,
  };
}
export { Q };
