import { SISTEMA } from './estructura.js';
import { ladoExterior } from './ambientes.js';
// Revisión técnica del proyecto, como la haría un arquitecto y un ingeniero.
// Usa valores de referencia comunes en Nicaragua y la región; la alcaldía puede pedir otros.
import { Q } from './catalogo.js';
import { normalizarMuro, esHorizontal, alturasVentana } from './modelo.js';
import { medirCuartos, minimoDe } from './minimos.js';
import { anchoLibre, hojaDePuerta, pasoDeVano, marcoDe, ALTO_HOJA, USOS_PUERTA } from './puertas.js';

const MIN = {
  iluminacion: 1 / 8, // área de ventana ≥ 1/8 del piso
  alturaLibre: 2.4,
  puertaPrincipal: 0.9,
  muroSinArriostrar: 6,
  pendienteZinc: 15,
  empotramiento: 0.6,
};

export function revisarProyecto(proy, res, amb, inst, cant) {
  const cfg = proy.config, out = [];
  const add = (area, nivel, titulo, detalle = '') => out.push({ area, nivel, titulo, detalle });
  if (!res.caja) return out;

  // ---------- Arquitectura ----------
  // ventanas por cuarto (ventana del lado interior del muro)
  const ventanas = {};
  for (const t of res.tramos.filter((x) => x.tipo === 'ventana')) {
    const celdas = t.horizontal ? [[t.p1[0], t.p1[1]], [t.p1[0], t.p1[1] - 1]] : [[t.p1[0], t.p1[1]], [t.p1[0] - 1, t.p1[1]]];
    const mx = (t.p1[0] + t.p2[0]) / 2, my = (t.p1[1] + t.p2[1]) / 2;
    for (const [i, j] of celdas) {
      const reg = amb.celdaRegion.get(i + ',' + j);
      if (reg === undefined) continue;
      const cand = amb.ambientes.filter((a) => a.region === reg);
      const a = cand.sort((u, v) => dist(u.rect, mx, my) - dist(v.rect, mx, my))[0];
      if (a) ventanas[a.id] = (ventanas[a.id] || 0) + t.largo * Q * (alturasVentana(t, cfg)[1] - alturasVentana(t, cfg)[0]);
    }
  }
  const medidas = medirCuartos(proy);
  for (const a of amb.ambientes.filter((x) => !x.auto)) {
    const m = medidas.get(a.id), min = minimoDe(a.nombre);
    if (m?.primero && min) {
      if (m.partes.length) add('Arquitectura', 'error', `${m.nombre}: más chico que el mínimo`, `El espacio ${m.partes.join(' y ')}. Selecciona el cuarto y usa «Ampliar al mínimo».`);
      else add('Arquitectura', 'ok', `${m.nombre}: ${m.area.toFixed(2)} m², cumple el mínimo de ${m.minArea ? m.minArea.toFixed(2) + ' m²' : m.minLado.toFixed(2) + ' m de ancho'}`);
    }
    if (['habitacion', 'sala', 'comedor', 'cocina', 'estudio'].includes(a.tipo)) {
      // los ambientes abiertos entre sí comparten la luz de todas sus ventanas
      const juntos = amb.ambientes.filter((o) => o.region === a.region && !o.auto);
      if (juntos.find((o) => ['habitacion', 'sala', 'comedor', 'cocina', 'estudio'].includes(o.tipo)) === a) {
        const v = juntos.reduce((t, o) => t + (ventanas[o.id] || 0), 0), req = juntos.reduce((t, o) => t + o.area, 0) * MIN.iluminacion, nom = juntos.length > 1 ? m?.nombre || a.nombre : a.nombre;
        if (!v) add('Arquitectura', 'error', `${nom} no tiene ventana`, 'Todo cuarto habitable necesita luz y ventilación natural.');
        else if (v < req) add('Arquitectura', 'aviso', `${nom}: poca ventana (${v.toFixed(2)} m²)`, `Para buena luz y ventilación se recomiendan ${req.toFixed(2)} m² (1/8 del piso).`);
      }
    }
    if (a.tipo === 'bano' && !ventanas[a.id]) add('Arquitectura', 'aviso', `${a.nombre} sin ventana`, 'Instala un extractor de aire con salida al exterior.');
  }
  if (cfg.altoMuro < MIN.alturaLibre) add('Arquitectura', 'error', `Altura de pared de ${cfg.altoMuro} m`, `La altura libre mínima recomendada es ${MIN.alturaLibre} m.`);
  else if (cfg.altoMuro < 2.75) add('Arquitectura', 'aviso', `Pared baja: ${cfg.altoMuro.toFixed(2)} m`, 'Con 3.00 m la casa es más fresca y se siente más amplia. Cámbialo en Presupuesto → Qué incluye la casa.');
  else add('Arquitectura', 'ok', `Paredes de ${cfg.altoMuro.toFixed(2)} m de alto`);
  // Clima cálido: techo de zinc sin aislante y paredes bajas hacen la casa muy caliente
  if (!Number(cfg.aislante) && cfg.cielo === 'no') add('Arquitectura', 'aviso', 'Techo de zinc sin aislante ni cielo', 'El zinc al sol pasa de 60 °C: agrega aislante bajo la lámina o cielo falso (Ajustes).');
  else add('Arquitectura', 'ok', 'Techo con protección térmica', Number(cfg.aislante) ? 'Aislante reflectivo bajo el zinc.' : 'Cielo falso.');
  // Orientación: el sol de la tarde pega en la fachada que mira al oeste
  const oeste = ladoHacia(cfg.frente || 'S', 'O');
  const venOeste = res.tramos.filter((t) => t.tipo === 'ventana' && ladoExterior(t, amb.exterior) === oeste).reduce((a, t) => a + t.largo * Q, 0);
  if (venOeste > 3 && cfg.alero < 0.9) add('Arquitectura', 'aviso', `${venOeste.toFixed(1)} m de ventanas mirando al oeste`, 'El sol de la tarde calienta mucho esa fachada: usa alero de 0.90 m o más, una terraza o celosías en esas ventanas.');
  else add('Arquitectura', 'ok', 'Orientación al sol', `Fachada oeste con ${venOeste.toFixed(1)} m de ventana.`);
  if (!['tanque', 'cisterna'].includes(cfg.agua)) add('Instalaciones', 'aviso', 'Sin tanque de reserva de agua', 'En gran parte de Nicaragua el agua llega por horas: agrega un tanque elevado o cisterna (Ajustes → Partidas).');
  if (!Number(cfg.acera)) add('Arquitectura', 'aviso', 'Sin acera perimetral', 'La acera aleja el agua de lluvia de la fundación y protege la base de las paredes.');
  const puertasExt = res.tramos.filter((t) => t.tipo === 'puerta' && esExterior(t, amb));
  if (!puertasExt.length) add('Arquitectura', 'error', 'La casa no tiene puerta hacia afuera');
  else {
    const mayor = Math.max(...puertasExt.map((t) => t.largo * Q));
    if (mayor < MIN.puertaPrincipal) add('Arquitectura', 'aviso', `Puerta principal de ${mayor.toFixed(2)} m`, 'Para accesibilidad (silla de ruedas, muebles) usa 1.00 m.');
    else add('Arquitectura', 'ok', `Puerta principal de ${mayor.toFixed(2)} m`);
    if (puertasExt.length < 2 && cant.datos.areaInterior > 60) add('Arquitectura', 'aviso', 'Solo hay una salida', 'En casas de más de 60 m² conviene una segunda puerta (servicio o emergencia).');
  }

  // ---------- Seguridad y puertas ----------
  const SE = 'Seguridad y puertas', puertas = res.tramos.filter((t) => t.tipo === 'puerta');
  for (const t of puertas) {
    const nom = `Puerta entre ${t.entre.join(' y ')}`;
    if (t.choca.length) add(SE, 'error', `${nom}: estorba`, `Al abrir o pasar choca con ${t.choca.join(', ')}. Mueve la puerta o lo que estorba, o cambia el lado en que abre.`);
    // solo hojas que se venden, con su marco, en el paso que deja el vano
    const hoja = hojaDePuerta(t, cfg), vano = (t.largo * Q).toFixed(2), paso = pasoDeVano(t, cfg).toFixed(2);
    if (!hoja) add(SE, 'error', `${nom}: no cabe ninguna puerta`, `El vano de ${vano} m deja ${paso} m de paso, y la hoja más angosta que se vende (0.70 m) necesita 0.77 m con su marco. Dale 1.00 m al vano.`);
    else if (t.uso === 'principal' && hoja < 0.9) add(SE, 'aviso', `Puerta principal angosta: hoja de ${hoja.toFixed(2)} m`, `En un vano de ${vano} m solo cabe una hoja de ${hoja.toFixed(2)} m. La entrada de la casa lleva hoja de 0.90 o 1.00 m (por ahí entran los muebles): dale 1.25 m al vano.`);
    else if ((cfg.sistema || 'loseta') === 'loseta' && pasoDeVano(t, cfg) - hoja - marcoDe(hoja) > 0.03) add(SE, 'aviso', `${nom}: el vano no calza con una puerta`, `Entre columnas quedan ${paso} m y la hoja que cabe es de ${hoja.toFixed(2)} m: sobran ${((pasoDeVano(t, cfg) - hoja - marcoDe(hoja)) * 100).toFixed(0)} cm que habría que rellenar. En losetas calzan justos el vano de 1.00 m (hoja de 0.80) y el de 1.25 m (hoja de 1.00).`);
    if (t.exterior && t.entre[t.abre] === 'afuera') add(SE, 'aviso', `${nom}: abre hacia afuera`, 'Con la bisagra afuera es más fácil forzarla: es mejor que abra hacia adentro.');
  }
  if (puertas.length) {
    const grupos = Object.keys(USOS_PUERTA).map((u) => [u, puertas.filter((t) => t.uso === u)]).filter(([, l]) => l.length);
    add(SE, 'ok', 'Puertas de medida comercial', grupos.map(([u, l]) => `${USOS_PUERTA[u].nombre}: hoja de ${[...new Set(l.map((t) => hojaDePuerta(t, cfg).toFixed(2)))].join(' y ')} m (${l.length})`).join(' · ') + '. Son hojas que se venden hechas, cada una con su marco.');
    if (Number(cfg.altoPuerta) < ALTO_HOJA + 0.03) add(SE, 'aviso', `Alto de las puertas: el vano mide ${Number(cfg.altoPuerta).toFixed(2)} m y la hoja que se vende, ${ALTO_HOJA.toFixed(2)} m`,
      (cfg.sistema || 'loseta') === 'loseta' ? 'Las losetas van en filas de 0.50 m, así que el vano queda a 2.00 o a 2.50 m. Antes de comprar puertas confirma con el fabricante de las losetas cómo remata sobre la puerta: hoja a 2.00 m hecha a la medida, o vano de 2.50 m con un montante fijo arriba de la puerta de 2.10 m.'
        : 'En bloque y concreto el boquete se deja a la medida: pon el alto de puerta en 2.15 m en Ajustes para una hoja de 2.10 m con su marco.');
  }
  if (puertas.length && !puertas.some((t) => t.choca.length)) add(SE, 'ok', `${puertas.length} puertas abren sin estorbar`, 'Cada hoja abre hacia el cuarto y contra la pared, sin tocar muebles, aparatos ni otras puertas.');
  const venBano = res.tramos.filter((t) => t.tipo === 'ventana' && amb.ambientes.some((a) => a.tipo === 'bano' && [[t.p1[0], t.p1[1]], t.horizontal ? [t.p1[0], t.p1[1] - 1] : [t.p1[0] - 1, t.p1[1]]].some(([i, j]) => amb.celdaRegion.get(i + ',' + j) === a.region)));
  const bajas = venBano.filter((t) => alturasVentana(t, cfg)[0] < 1.8);
  if (bajas.length) add(SE, 'error', `${bajas.length} ventanas de baño a la altura de la vista`, 'Desde afuera se puede ver a quien se está bañando: la ventana debe empezar a 1.80 m o más.');
  else if (venBano.length) add(SE, 'ok', `Ventanas de baño altas, desde ${alturasVentana(venBano[0], cfg)[0].toFixed(2)} m del piso`, 'Ventilan sin que se vea hacia adentro. Usa vidrio opaco.');
  if (puertas.some((t) => t.exterior)) add(SE, 'ok', 'Puertas exteriores metálicas con cerradura de seguridad', 'Incluidas en el presupuesto, con cerrojo.');
  if (Number(cfg.verjas ?? 1)) add(SE, 'ok', 'Verjas en las ventanas exteriores', 'En los dormitorios deben poder abrirse desde adentro, para salir en una emergencia.');
  else add(SE, 'aviso', 'Ventanas sin verjas', 'Puedes incluirlas en Presupuesto → Qué incluye la casa.');

  // ---------- Estructura ----------
  const est = cant.datos.estructura;
  if (est && est.sistema === 'bloque') {
    add('Estructura', 'ok', `Bloque confinado con ${est.nCol} columnas de 15×15 cm`, 'Columnas en esquinas, cruces y extremos, y a no más de 3 m en paredes largas. Lleva viga asísmica, viga intermedia y viga corona.');
    add('Estructura', 'ok', 'Cimiento corrido 40×25 cm bajo todas las paredes', `Zanja de ${est.desplante.toFixed(2)} m.`);
  } else if (est && est.sistema === 'colado') {
    add('Estructura', 'ok', 'Paredes de concreto de 10 cm coladas en sitio', 'Malla de varilla de 4.6 mm a cada 15 cm y refuerzo de 3/8" en esquinas, cruces y bordes de puertas y ventanas.');
    add('Estructura', 'aviso', 'Dejar las tuberías y cajas dentro antes de colar', 'Después de colar no se debe picar la pared. Revisa luz y agua con el plano en mano antes de cerrar la formaleta.');
    add('Estructura', 'aviso', 'Acceso para el camión mezclador', 'El camión y la bomba necesitan calle firme hasta el terreno. Confírmalo con la concretera antes de escoger este sistema.');
  } else add('Estructura', 'ok', 'Distancia entre columnas', 'Todas las losetas miden 2.00 m o menos. En este sistema la columna es el elemento crítico (ensayos LanammeUCR): no se deben separar más.');
  if (est && est.sistema !== 'loseta') {
    add('Estructura', 'info', 'Diseño estructural', 'Las medidas de paredes, vigas y hierro son usuales para un piso; deben calcularlas y firmarlas un ingeniero civil (RNC-07).');
    if (est.sistema === 'colado' && est.culatas.length) add('Estructura', 'info', 'Culatas de lámina', 'Los triángulos bajo el techo se cierran con lámina. Con techo a cuatro aguas no hacen falta.');
  } else if (est) {
    for (const a of est.avisos) add('Estructura', 'error', 'Columnas', a);
    if (!est.avisos.length) add('Estructura', 'ok', `Columnas de ${est.largo.toFixed(2)} m enterradas ${est.emb.toFixed(2)} m`, `Coladas dentro del cimiento corrido y de un dado de ${Math.round(SISTEMA.dado * 100)} cm. Zanja de ${est.desplante.toFixed(2)} m bajo el piso.`);
    if (est.fundacion === 'zapatas') add('Estructura', 'aviso', 'Fundación con zapatas aisladas', 'El sistema de columnas y losetas se construye con cimiento corrido bajo todas las paredes (40×30 cm, 4 Ø3/8"). Cámbialo en Ajustes → Fundaciones.');
    else add('Estructura', 'ok', 'Cimiento corrido 40×30 cm bajo todas las paredes', '4 varillas de 3/8" y estribos de 1/4" a cada 20 cm, como en los manuales del sistema.');
    add('Estructura', 'ok', est.solera === 'metalica' ? 'Solera de perfil C 6"×2" chapa 14 soldada a cada columna' : 'Solera de concreto 15×15 cm con 4 Ø3/8"', 'La solera amarra las columnas arriba y reparte el viento y el sismo entre las paredes.');
    const lam = est.culatas.filter((c) => c.tipo === 'lamina'), los = est.culatas.filter((c) => c.tipo === 'losetas');
    if (los.length) add('Estructura', 'ok', `${los.length} culatas de losetas sobre columnas de 3.80 m`, 'Losetas cortadas a la pendiente, con viga de culata de perfil C.');
    if (lam.length) add('Estructura', 'aviso', `${lam.length} culatas de ${lam[0].subida.toFixed(2)} m de alto cerradas con lámina`, `La columna de 3.80 m no alcanza para subir losetas hasta la cumbrera. La culata de lámina es el punto más débil con viento fuerte: considera techo a cuatro aguas (sin culatas) en Ajustes → Techo.`);
    if (cfg.techoTipo === 'cuatro aguas') add('Estructura', 'ok', 'Techo a cuatro aguas', 'No tiene culatas: es la forma que mejor resiste huracanes y vientos fuertes.');
    if (cant.datos.areaInterior > 50) add('Estructura', 'info', 'Revisión estructural obligatoria', `Los manuales del sistema piden revisión estructural para casas de más de 50 m² (esta tiene ${cant.datos.areaInterior.toFixed(0)} m²).`);
  }
  for (const l of murosLargos(proy, res)) add('Estructura', 'aviso', `Muro de ${l.largo.toFixed(2)} m sin muro transversal`, `Hay ${l.tramo.toFixed(2)} m seguidos sin otro muro que lo amarre (máximo recomendado ${MIN.muroSinArriostrar} m). Agrega un muro, un contrafuerte o una columna doble.`);
  if (cfg.pendiente < MIN.pendienteZinc) add('Estructura', 'error', `Pendiente de techo de ${cfg.pendiente} %`, 'La lámina de zinc necesita al menos 15 % para no filtrar agua.');
  if (cfg.pendiente > 45) add('Estructura', 'aviso', `Pendiente de techo de ${cfg.pendiente} %`, 'Pendientes muy altas reciben más viento; revisa los anclajes.');
  if (cfg.alero > 1) add('Estructura', 'aviso', `Alero de ${cfg.alero} m`, 'Aleros de más de 1 m necesitan refuerzo contra el viento.');
  const cub = cant.datos.cubierta;
  if (cub?.partes.some((t) => t.cerchas)) add('Estructura', 'info', 'Techo con cerchas', `Hay ${cub.partes.reduce((n, t) => n + t.vigas.filter((v) => v.tipo === 'cercha').length, 0)} puntos con más de 6 m sin pared que apoye: ahí el presupuesto usa cerchas de perlín; en el resto, vigas sobre las paredes.`);
  if (cub && cub.partes.length > 1) add('Estructura', 'info', `Techo ${cub.forma}`, `${cub.partes.length} techos unidos con ${cub.limahoya.toFixed(1)} m de limahoya. Sellar bien las uniones.`);
  add('Estructura', 'info', 'Zona sísmica', 'Nicaragua es zona sísmica alta (RNC-07): el diseño estructural y el estudio de suelo deben revisarlos un ingeniero civil.');

  // ---------- Instalaciones ----------
  const r = inst.resumen || {};
  if (r.circuitos) add('Instalaciones', 'ok', `${r.circuitos} circuitos eléctricos, ${r.espacios} espacios en el centro de carga`, 'Iluminación en #14, tomas en #12, GFCI en baños y cocina, circuitos dedicados para refrigeradora y lavadora.');
  if (r.cargaW > 9000) add('Instalaciones', 'aviso', `Carga instalada de ${(r.cargaW / 1000).toFixed(1)} kW`, 'Consulta con la distribuidora si necesitas acometida de mayor capacidad.');
  const tramosLargos = (inst.tuberias || []).filter((t) => t.tipo === 'negras4' && longitud(t.pts) > 15);
  if (tramosLargos.length) add('Instalaciones', 'aviso', 'Tubería de aguas negras de más de 15 m sin caja', 'Agrega una caja de registro intermedia para poder limpiar la tubería.');
  if (r.banos && !Number(cfg.fosa)) add('Instalaciones', 'info', 'Sin fosa séptica en el presupuesto', 'Si no hay red de alcantarillado, actívala en Ajustes → Partidas.');

  // ---------- Terreno ----------
  if (proy.lote) {
    const l = proy.lote, areaLote = (l.x1 - l.x0) * (l.y1 - l.y0) * Q * Q;
    const fos = ((cant.datos.areaInterior || res.caja.ancho * res.caja.fondo) + (cant.datos.areaTerr || 0)) / areaLote;
    if (fos > 0.7) add('Terreno', 'aviso', `Ocupación del lote: ${(fos * 100).toFixed(0)} %`, 'Muchas alcaldías piden dejar al menos 30 % del terreno libre.');
    else add('Terreno', 'ok', `Ocupación del lote: ${(fos * 100).toFixed(0)} %`);
  } else add('Terreno', 'info', 'No se ha dibujado el lote', 'Dibújalo (tecla L) para revisar retiros y ocupación.');
  return out;
}

const dist = (r, x, y) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
const longitud = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.abs(p[0] - pts[i][0]) + Math.abs(p[1] - pts[i][1]), 0);
// Lado de la planta (N = arriba, S = abajo/frente, E = derecha, O = izquierda) que mira hacia un punto cardinal real
const ORDEN = ['N', 'E', 'S', 'O'];
export function ladoHacia(frente, cardinal) {
  // la fachada de abajo (S en la planta) mira hacia "frente"; las demás giran en el mismo sentido
  const giro = (ORDEN.indexOf(frente) - ORDEN.indexOf('S') + 4) % 4;
  return ORDEN[(ORDEN.indexOf(cardinal) - giro + 4) % 4];
}
function esExterior(t, amb) {
  const celdas = t.horizontal ? [[t.p1[0], t.p1[1]], [t.p1[0], t.p1[1] - 1]] : [[t.p1[0], t.p1[1]], [t.p1[0] - 1, t.p1[1]]];
  return celdas.some(([i, j]) => amb.exterior.has(i + ',' + j));
}
// Muros rectos con más de 6 m entre apoyos transversales
function murosLargos(proy, res) {
  const lineas = new Map();
  for (const m0 of proy.muros) {
    const m = normalizarMuro(m0), h = esHorizontal(m);
    const k = (h ? 'h' : 'v') + (h ? m.a[1] : m.a[0]);
    (lineas.get(k) || lineas.set(k, []).get(k)).push(h ? [m.a[0], m.b[0]] : [m.a[1], m.b[1]]);
  }
  const out = [];
  for (const [k, ints] of lineas) {
    const h = k[0] === 'h', fijo = Number(k.slice(1));
    ints.sort((a, b) => a[0] - b[0]);
    const unidos = [];
    for (const it of ints) { const u = unidos[unidos.length - 1]; if (u && it[0] <= u[1]) u[1] = Math.max(u[1], it[1]); else unidos.push([...it]); }
    for (const [a, b] of unidos) {
      // apoyos: columnas sobre la línea con ranura perpendicular
      const apoyos = res.columnas.filter((c) => (h ? c.p[1] === fijo && c.p[0] >= a && c.p[0] <= b : c.p[0] === fijo && c.p[1] >= a && c.p[1] <= b))
        .filter((c) => c.dirs.some((d) => (h ? d === 'N' || d === 'S' : d === 'E' || d === 'O')))
        .map((c) => (h ? c.p[0] : c.p[1]));
      const pts = [...new Set([a, b, ...apoyos])].sort((x, y) => x - y);
      let mayor = 0;
      for (let i = 1; i < pts.length; i++) mayor = Math.max(mayor, pts[i] - pts[i - 1]);
      if (mayor * Q > MIN.muroSinArriostrar) out.push({ largo: (b - a) * Q, tramo: mayor * Q });
    }
  }
  return out;
}
