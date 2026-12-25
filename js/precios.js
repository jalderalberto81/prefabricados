// Precios de REFERENCIA en córdobas (C$). Todos se pueden editar en la app.
// `fuente`: tienda donde se leyó el precio publicado en línea (diciembre 2026); 'Estimado' = no hay precio publicado.
// Las tiendas no indican si incluyen IVA: confirma siempre con una cotización.
export const FECHA_PRECIOS = 'diciembre 2026';
// Secciones del presupuesto, en el orden en que se construye (casa llave en mano)
export const SECCIONES = {
  'Preliminares y trámites': { color: '#475569', que: 'Trazo, equipo y conexiones de agua y luz. El permiso y el estudio de suelo son opcionales.' },
  Fundaciones: { color: '#78716c', que: 'Zanja, cimiento corrido de concreto de 3000 PSI con hierro de 3/8" y 1/4", y dados de columnas.', bloque: 'Zanja, cimiento corrido, hilada de arranque y viga asísmica.', colado: 'Zanja y vigas de cimiento coladas con concreto premezclado, junto con la losa.' },
  Paredes: {
    color: '#2563eb', que: 'Columnas pretensadas y losetas de Concretera Total, flete y montaje.',
    bloque: 'Bloque de 6", columnas, viga intermedia y jambas de concreto con hierro de 3/8".',
    colado: 'Concreto premezclado de 3000 PSI en camión, bomba, formaleta y malla de hierro: paredes de 10 cm.',
  },
  'Viga corona y realce': { color: '#0f766e', que: 'Viga corona de 15 cm de alto sobre todas las paredes, soldada a cada columna y, si se pide, recuadro metálico para subir el techo.', bloque: 'Viga corona de concreto de 15×20 cm sobre todas las paredes, con 4 varillas de 3/8".', colado: 'Refuerzo de 4 varillas de 3/8" en los últimos 20 cm de la pared, colado junto con ella.' },
  Techo: { color: '#b91c1c', que: 'Perlines, vigas apoyadas en las paredes (cerchas solo donde no hay apoyo), zinc calibre 26, aislante, cumbrera, canales y bajantes.' },
  'Contrapiso de concreto': { color: '#a16207', que: 'Losa de concreto de 2500 PSI bajo toda la casa y las terrazas.', colado: 'Losa de 10 cm con malla de hierro, colada con concreto premezclado.' },
  'Piso cerámico': { color: '#c2410c', que: 'Cerámica, pegamento, calichado y rodapié.' },
  Electricidad: { color: '#ca8a04', que: 'Luces, tomas, GFCI, apagadores, cable, tubería, panel, breakers y polo a tierra.' },
  'Agua y drenaje': { color: '#0891b2', que: 'Tubería de agua potable, aguas negras, cajas de registro y reserva de agua.' },
  'Baños': { color: '#7c3aed', que: 'Inodoro, lavamanos, ducha, azulejo, espejo y accesorios, ya instalados.' },
  'Cocina y lavado': { color: '#db2777', que: 'Mueble de cocina, pantry, azulejo de salpicadero, lavandero y salida de lavadora.' },
  'Repello y fino': { color: '#92400e', que: 'Repello de 1.5 cm y fino en las dos caras de las paredes.', colado: 'Solo resane y fino: la pared sale lisa de la formaleta y no necesita repello.' },
  Pintura: { color: '#16a34a', que: 'Sellador y dos manos de pintura.' },
  'Cielo raso': { color: '#0ea5e9', que: 'Cielo de PVC o gypsum con su estructura.' },
  'Puertas y ventanas': { color: '#9333ea', que: 'Puertas con marco y cerradura, ventanas y verjas de seguridad.' },
  Exteriores: { color: '#65a30d', que: 'Acera perimetral, muro, portón y barandas.' },
  Entrega: { color: '#64748b', que: 'Botado de ripio, limpieza final y entrega.' },
};
export const queSeccion = (cat, cfg) => SECCIONES[cat][cfg?.sistema] || SECCIONES[cat].que;
export const PRECIOS_BASE = {
  // Losetas y columnas: Concretera Total no publica precios
  los_8: { nombre: 'Loseta 2.00 m', unidad: 'pza', precio: 420, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_7: { nombre: 'Loseta 1.75 m', unidad: 'pza', precio: 370, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_6: { nombre: 'Loseta 1.50 m', unidad: 'pza', precio: 315, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_5: { nombre: 'Loseta 1.25 m', unidad: 'pza', precio: 265, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_4: { nombre: 'Loseta 1.00 m', unidad: 'pza', precio: 210, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_3: { nombre: 'Loseta 0.75 m', unidad: 'pza', precio: 160, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  los_2: { nombre: 'Loseta 0.50 m', unidad: 'pza', precio: 110, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  columna: { nombre: 'Columna pretensada 13×13 cm × 3.30 m', unidad: 'pza', precio: 880, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  columna38: { nombre: 'Columna pretensada 13×13 cm × 3.80 m', unidad: 'pza', precio: 960, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  flete: { nombre: 'Transporte de piezas prefabricadas', unidad: 'global', precio: 8000, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  // Bloque confinado y concreto colado
  bloque: { nombre: 'Bloque de concreto 6" (15×20×40 cm)', unidad: 'unid', precio: 36, cat: 'Paredes', fuente: 'El Constructor (Rivas)' },
  tabla: { nombre: 'Tabla 1"×12" × 3 varas', unidad: 'pza', precio: 440, cat: 'Paredes', fuente: 'El Constructor (Rivas)' },
  flete_mat: { nombre: 'Transporte de bloques y materiales', unidad: 'global', precio: 5000, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  premezclado: { nombre: 'Concreto premezclado 3000 PSI puesto en obra', unidad: 'm³', precio: 6200, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  bomba: { nombre: 'Bomba para colar las paredes', unidad: 'global', precio: 12000, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  var46: { nombre: 'Varilla corrugada 4.6 mm grado 70 × 6 m', unidad: 'pza', precio: 67.85, cat: 'Paredes', fuente: 'SINSA' },
  formaleta_alq: { nombre: 'Alquiler de formaleta para paredes', unidad: 'm²', precio: 160, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  plywood: { nombre: 'Plywood fenólico 1/2" 4×8 pies', unidad: 'pza', precio: 1288, cat: 'Paredes', fuente: 'SINSA' },
  cuarton: { nombre: 'Cuartón 2"×2" × 14 pies', unidad: 'pza', precio: 327.31, cat: 'Paredes', fuente: 'SINSA' },
  desmoldante: { nombre: 'Desmoldante, separadores y curador', unidad: 'm²', precio: 15, cat: 'Paredes', fuente: 'Estimado', estimado: true },
  cemento: { nombre: 'Cemento gris (bolsa 42.5 kg)', unidad: 'bolsa', precio: 450, cat: 'Fundaciones', fuente: 'El Constructor (Rivas)' },
  arena: { nombre: 'Arena', unidad: 'm³', precio: 700, cat: 'Fundaciones', fuente: 'El Constructor (Rivas)' },
  piedrin: { nombre: 'Piedrín triturado 1/2"', unidad: 'm³', precio: 1560, cat: 'Fundaciones', fuente: 'El Constructor (Rivas)' },
  var38: { nombre: 'Varilla corrugada 3/8" × 6 m', unidad: 'pza', precio: 161, cat: 'Fundaciones', fuente: 'El Constructor (Rivas)' },
  var14: { nombre: 'Varilla lisa 1/4" × 6 m', unidad: 'pza', precio: 64, cat: 'Fundaciones', fuente: 'El Constructor (Rivas)' },
  alambre: { nombre: 'Alambre de amarre #18', unidad: 'lb', precio: 37.6, cat: 'Fundaciones', fuente: 'SINSA' },
  solera_c: { nombre: 'Perfil C 6"×2" chapa 14 × 6 m (solera / viga corona)', unidad: 'pza', precio: 1269, cat: 'Viga corona y realce', fuente: 'SINSA' },
  anclaje: { nombre: 'Anclaje (varilla doblada o angular + perno)', unidad: 'unid', precio: 85, cat: 'Viga corona y realce', fuente: 'Estimado', estimado: true },
  tubo2: { nombre: 'Tubo cuadrado 2"×2" chapa 16 × 6 m (recuadro)', unidad: 'pza', precio: 1029, cat: 'Viga corona y realce', fuente: 'SINSA' },
  fibrocemento: { nombre: 'Lámina de fibrocemento 4×8 pies, 8 mm', unidad: 'pza', precio: 739, cat: 'Viga corona y realce', fuente: 'SINSA' },
  perlin4: { nombre: 'Perlín 2"×4" 1/16" × 6 m', unidad: 'pza', precio: 821.34, cat: 'Techo', fuente: 'SINSA' },
  perlin6: { nombre: 'Perlín galvanizado 2"×6" chapa 14 × 6 m', unidad: 'pza', precio: 1269, cat: 'Techo', fuente: 'SINSA' },
  zinc: { nombre: 'Lámina zinc troquelada cal. 26', unidad: 'm lineal', precio: 202.49, cat: 'Techo', fuente: 'SINSA' },
  cumbrera: { nombre: 'Cumbrera / botaguas', unidad: 'm lineal', precio: 313.18, cat: 'Techo', fuente: 'SINSA' },
  tornillo: { nombre: 'Tornillo de techo punta broca 2"', unidad: 'unid', precio: 1.86, cat: 'Techo', fuente: 'SINSA' },
  limahoya: { nombre: 'Limahoya (canal de unión de techos)', unidad: 'm lineal', precio: 313.18, cat: 'Techo', fuente: 'Estimado', estimado: true },
  soldadura: { nombre: 'Soldadura, anticorrosivo y consumibles', unidad: 'global', precio: 4500, cat: 'Techo', fuente: 'Estimado', estimado: true },
  aislante: { nombre: 'Aislante térmico Prodex 3 mm', unidad: 'm²', precio: 167.51, cat: 'Techo', fuente: 'SINSA' },
  canal: { nombre: 'Canoa PVC de lluvia', unidad: 'm lineal', precio: 266.17, cat: 'Techo', fuente: 'SINSA' },
  bajante: { nombre: 'Bajante PVC 3" con accesorios', unidad: 'unid', precio: 850, cat: 'Techo', fuente: 'Estimado', estimado: true },
  ceramica: { nombre: 'Cerámica de piso 48×48', unidad: 'm²', precio: 385.01, cat: 'Piso cerámico', fuente: 'SINSA' },
  pegamento: { nombre: 'Pegamento para cerámica (thin set) 20 kg', unidad: 'bolsa', precio: 222.49, cat: 'Piso cerámico', fuente: 'SINSA' },
  fragua: { nombre: 'Calichado, rodapié y separadores', unidad: 'm²', precio: 35, cat: 'Piso cerámico', fuente: 'Estimado', estimado: true },
  luminaria: { nombre: 'Plafón LED', unidad: 'unid', precio: 336.9, cat: 'Electricidad', fuente: 'SINSA' },
  toma: { nombre: 'Tomacorriente doble 15 A', unidad: 'unid', precio: 36.22, cat: 'Electricidad', fuente: 'El Halcón' },
  gfci: { nombre: 'Tomacorriente GFCI 15 A', unidad: 'unid', precio: 419.61, cat: 'Electricidad', fuente: 'SINSA' },
  apagador: { nombre: 'Apagador sencillo con placa', unidad: 'unid', precio: 120, cat: 'Electricidad', fuente: 'Estimado', estimado: true },
  caja_oct: { nombre: 'Caja octogonal', unidad: 'unid', precio: 43.32, cat: 'Electricidad', fuente: 'SINSA' },
  caja_rect: { nombre: 'Caja PVC 2×4', unidad: 'unid', precio: 16.54, cat: 'Electricidad', fuente: 'SINSA' },
  cable12: { nombre: 'Cable THHN #12', unidad: 'm', precio: 36.75, cat: 'Electricidad', fuente: 'SINSA' },
  cable14: { nombre: 'Cable THHN #14', unidad: 'm', precio: 23.85, cat: 'Electricidad', fuente: 'SINSA' },
  conduit: { nombre: 'Tubo conduit PVC 1/2" × 3 m', unidad: 'pza', precio: 31.19, cat: 'Electricidad', fuente: 'Ferretería Jenny' },
  panel_8: { nombre: 'Centro de carga 8 espacios', unidad: 'unid', precio: 1235, cat: 'Electricidad', fuente: 'SINSA' },
  panel_12: { nombre: 'Centro de carga 12 espacios', unidad: 'unid', precio: 4187.02, cat: 'Electricidad', fuente: 'SINSA' },
  panel: { nombre: 'Centro de carga 16 espacios', unidad: 'unid', precio: 4517.36, cat: 'Electricidad', fuente: 'SINSA' },
  panel_24: { nombre: 'Centro de carga 24 espacios', unidad: 'unid', precio: 5607.47, cat: 'Electricidad', fuente: 'SINSA' },
  breaker: { nombre: 'Breaker 1 polo 15–20 A', unidad: 'unid', precio: 123.1, cat: 'Electricidad', fuente: 'SINSA' },
  breaker2: { nombre: 'Breaker principal 2 polos 50 A', unidad: 'unid', precio: 999, cat: 'Electricidad', fuente: 'SINSA' },
  tierra: { nombre: 'Varilla polo a tierra 5/8" + conector', unidad: 'unid', precio: 614.46, cat: 'Electricidad', fuente: 'SINSA' },
  acometida: { nombre: 'Acometida (cable #6, base de medidor)', unidad: 'global', precio: 3500, cat: 'Electricidad', fuente: 'Estimado', estimado: true },
  pvc12: { nombre: 'Tubo PVC 1/2" agua potable × 6 m', unidad: 'pza', precio: 149.01, cat: 'Agua y drenaje', fuente: 'SINSA' },
  pvc34: { nombre: 'Tubo PVC 3/4" agua potable × 6 m', unidad: 'pza', precio: 215, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  pvc2: { nombre: 'Tubo PVC 2" sanitario × 6 m', unidad: 'pza', precio: 238, cat: 'Agua y drenaje', fuente: 'SINSA' },
  pvc4: { nombre: 'Tubo PVC 4" sanitario × 6 m', unidad: 'pza', precio: 750, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  accesorios: { nombre: 'Accesorios PVC por punto (codos, tees, pegamento)', unidad: 'punto', precio: 180, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  caja_reg: { nombre: 'Caja de registro (materiales)', unidad: 'unid', precio: 1500, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  llave_paso: { nombre: 'Llave de paso 1/2" de bronce', unidad: 'unid', precio: 459, cat: 'Agua y drenaje', fuente: 'SINSA' },
  fosa: { nombre: 'Fosa séptica y pozo de absorción', unidad: 'global', precio: 28000, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  tanque: { nombre: 'Tanque 1100 L con base metálica elevada', unidad: 'unid', precio: 16049, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  cisterna: { nombre: 'Cisterna 2500 L enterrada + bomba 1/2 HP + hidroneumático', unidad: 'global', precio: 45000, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true },
  inodoro: { nombre: 'Inodoro (en combo con lavamanos)', unidad: 'unid', precio: 3900, cat: 'Baños', fuente: 'SINSA' },
  lavamanos: { nombre: 'Lavamanos de pedestal equipado (en combo)', unidad: 'unid', precio: 1899, cat: 'Baños', fuente: 'SINSA' },
  ducha: { nombre: 'Ducha (regadera, llave y desagüe)', unidad: 'unid', precio: 1300, cat: 'Baños', fuente: 'Estimado', estimado: true },
  azulejo: { nombre: 'Azulejo de pared 30×45', unidad: 'm²', precio: 439, cat: 'Baños', fuente: 'SINSA' },
  bano_acc: { nombre: 'Espejo y accesorios (toallero, papelera, jabonera)', unidad: 'juego', precio: 1094.55, cat: 'Baños', fuente: 'SINSA' },
  lavatrastos: { nombre: 'Pantry de acero inoxidable 1 tina con llave', unidad: 'unid', precio: 4159, cat: 'Cocina y lavado', fuente: 'Estimado', estimado: true },
  gabinete: { nombre: 'Mueble bajo de cocina con sobre', unidad: 'm lineal', precio: 5500, cat: 'Cocina y lavado', fuente: 'Estimado', estimado: true },
  lavandero: { nombre: 'Lavandero (pila)', unidad: 'unid', precio: 3500, cat: 'Cocina y lavado', fuente: 'Estimado', estimado: true },
  lavadora: { nombre: 'Salida para lavadora (llave + desagüe)', unidad: 'unid', precio: 450, cat: 'Cocina y lavado', fuente: 'Estimado', estimado: true },
  fino: { nombre: 'Repello fino Drytec gris 40 kg', unidad: 'bolsa', precio: 319.08, cat: 'Repello y fino', fuente: 'SINSA' },
  pintura: { nombre: 'Pintura látex (galón)', unidad: 'galón', precio: 743.4, cat: 'Pintura', fuente: 'SINSA' },
  sellador: { nombre: 'Sellador de pared (galón)', unidad: 'galón', precio: 650, cat: 'Pintura', fuente: 'Estimado', estimado: true },
  cielo_pvc: { nombre: 'Cielo raso de tablilla PVC con estructura y molduras', unidad: 'm²', precio: 255, cat: 'Cielo raso', fuente: 'Estimado', estimado: true },
  cielo_gypsum: { nombre: 'Cielo raso de gypsum 1/2" con estructura y pasta', unidad: 'm²', precio: 340, cat: 'Cielo raso', fuente: 'Estimado', estimado: true },
  puerta_int: { nombre: 'Puerta interior Fibran 6 tableros', unidad: 'unid', precio: 1579, cat: 'Puertas y ventanas', fuente: 'SINSA' },
  puerta_ext: { nombre: 'Puerta metálica lisa de exterior (precio de la de 0.90 × 2.10)', unidad: 'unid', precio: 3791.95, cat: 'Puertas y ventanas', fuente: 'SINSA' },
  marco: { nombre: 'Marco, bisagras y molduras', unidad: 'unid', precio: 700, cat: 'Puertas y ventanas', fuente: 'Estimado', estimado: true },
  cerradura: { nombre: 'Cerradura de dormitorio o baño', unidad: 'unid', precio: 250, cat: 'Puertas y ventanas', fuente: 'Estimado', estimado: true },
  cerradura_ext: { nombre: 'Cerradura de seguridad de parche con cilindro', unidad: 'unid', precio: 719, cat: 'Puertas y ventanas', fuente: 'SINSA' },
  ventana: { nombre: 'Ventana corrediza de PVC o aluminio con vidrio', unidad: 'm²', precio: 2957.64, cat: 'Puertas y ventanas', fuente: 'SINSA' },
  verja: { nombre: 'Verja metálica de seguridad con apertura interior', unidad: 'm²', precio: 1900, cat: 'Puertas y ventanas', fuente: 'Estimado', estimado: true },
  porton: { nombre: 'Portón metálico', unidad: 'unid', precio: 18000, cat: 'Exteriores', fuente: 'Estimado', estimado: true },
  baranda: { nombre: 'Baranda metálica', unidad: 'm lineal', precio: 1100, cat: 'Exteriores', fuente: 'Estimado', estimado: true },
  equipo: { nombre: 'Alquiler de herramientas y equipo', unidad: 'global', precio: 9000, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true },
  permisos: { nombre: 'Permiso de construcción y firma de planos', unidad: 'global', precio: 15000, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true },
  estudio_suelo: { nombre: 'Estudio de suelo y topografía', unidad: 'global', precio: 18000, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true },
  conexion_agua: { nombre: 'Conexión de agua potable (ENACAL)', unidad: 'global', precio: 6500, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true },
  conexion_luz: { nombre: 'Conexión eléctrica y medidor (ENEL / Disnorte-Dissur)', unidad: 'global', precio: 5500, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true },
  limpieza: { nombre: 'Limpieza y botado de ripio', unidad: 'global', precio: 3000, cat: 'Entrega', fuente: 'Estimado', estimado: true },
  // Mano de obra por rubro (destajo). Nadie publica estas tarifas: son estimadas con rendimientos usuales
  // (por persona y día: repello 12 m², cerámica 10, pintura 40, techo 20, cielo 12) y cuadrilla de albañil y ayudante. Ajústalas con tu maestro de obra
  mo_trazo: { nombre: 'Trazo, niveles y limpieza inicial', unidad: 'm²', precio: 25, cat: 'Preliminares y trámites', fuente: 'Estimado', estimado: true, mo: true },
  mo_excavacion: { nombre: 'Excavación de zanjas', unidad: 'm³', precio: 180, cat: 'Fundaciones', fuente: 'Estimado', estimado: true, mo: true },
  mo_fundacion: { nombre: 'Armado y colado de cimiento', unidad: 'm lineal', precio: 170, cat: 'Fundaciones', fuente: 'Estimado', estimado: true, mo: true },
  mo_columna: { nombre: 'Colocación y aplome de columnas', unidad: 'unid', precio: 170, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_loseta: { nombre: 'Montaje de losetas', unidad: 'unid', precio: 45, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_bloque: { nombre: 'Pegado de bloque', unidad: 'm²', precio: 140, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_confin: { nombre: 'Armado, formaleta y colado de columnas, vigas y jambas', unidad: 'm lineal', precio: 90, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_formaleta: { nombre: 'Armar y quitar formaleta', unidad: 'm²', precio: 70, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_malla: { nombre: 'Amarre de la malla de hierro', unidad: 'm²', precio: 45, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_colado: { nombre: 'Colado y vibrado de paredes', unidad: 'm³', precio: 450, cat: 'Paredes', fuente: 'Estimado', estimado: true, mo: true },
  mo_resane: { nombre: 'Resane y fino', unidad: 'm²', precio: 45, cat: 'Repello y fino', fuente: 'Estimado', estimado: true, mo: true },
  mo_corona_colado: { nombre: 'Armado de la viga corona dentro de la formaleta', unidad: 'm lineal', precio: 36, cat: 'Viga corona y realce', fuente: 'Estimado', estimado: true, mo: true },
  mo_solera: { nombre: 'Colocación de viga corona', unidad: 'm lineal', precio: 90, cat: 'Viga corona y realce', fuente: 'Estimado', estimado: true, mo: true },
  mo_realce: { nombre: 'Recuadro metálico y forro sobre la pared', unidad: 'm lineal', precio: 220, cat: 'Viga corona y realce', fuente: 'Estimado', estimado: true, mo: true },
  mo_techo: { nombre: 'Estructura, perlines y zinc', unidad: 'm²', precio: 160, cat: 'Techo', fuente: 'Estimado', estimado: true, mo: true },
  mo_canal: { nombre: 'Instalación de canales', unidad: 'm lineal', precio: 50, cat: 'Techo', fuente: 'Estimado', estimado: true, mo: true },
  mo_contrapiso: { nombre: 'Conformación y colado de contrapiso', unidad: 'm²', precio: 110, cat: 'Contrapiso de concreto', fuente: 'Estimado', estimado: true, mo: true },
  mo_ceramica: { nombre: 'Instalación de cerámica', unidad: 'm²', precio: 150, cat: 'Piso cerámico', fuente: 'Estimado', estimado: true, mo: true },
  mo_elec: { nombre: 'Instalación eléctrica por punto', unidad: 'punto', precio: 300, cat: 'Electricidad', fuente: 'Estimado', estimado: true, mo: true },
  mo_panel: { nombre: 'Panel, acometida y pruebas', unidad: 'global', precio: 2500, cat: 'Electricidad', fuente: 'Estimado', estimado: true, mo: true },
  mo_hidro: { nombre: 'Fontanería por punto (agua y desagüe)', unidad: 'punto', precio: 500, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true, mo: true },
  mo_caja: { nombre: 'Construcción de caja de registro', unidad: 'unid', precio: 900, cat: 'Agua y drenaje', fuente: 'Estimado', estimado: true, mo: true },
  mo_aparato: { nombre: 'Instalación de aparatos', unidad: 'unid', precio: 600, cat: 'Baños', fuente: 'Estimado', estimado: true, mo: true },
  mo_azulejo: { nombre: 'Instalación de azulejo', unidad: 'm²', precio: 190, cat: 'Baños', fuente: 'Estimado', estimado: true, mo: true },
  mo_cocina: { nombre: 'Instalación de cocina y lavado', unidad: 'global', precio: 3500, cat: 'Cocina y lavado', fuente: 'Estimado', estimado: true, mo: true },
  mo_repello: { nombre: 'Repello y fino', unidad: 'm²', precio: 130, cat: 'Repello y fino', fuente: 'Estimado', estimado: true, mo: true },
  mo_pintura: { nombre: 'Pintura, 2 manos', unidad: 'm²', precio: 40, cat: 'Pintura', fuente: 'Estimado', estimado: true, mo: true },
  mo_cielo: { nombre: 'Instalación de cielo raso', unidad: 'm²', precio: 110, cat: 'Cielo raso', fuente: 'Estimado', estimado: true, mo: true },
  mo_puerta: { nombre: 'Instalación de puertas', unidad: 'unid', precio: 450, cat: 'Puertas y ventanas', fuente: 'Estimado', estimado: true, mo: true },
  mo_ventana: { nombre: 'Instalación de ventanas y verjas', unidad: 'm²', precio: 350, cat: 'Puertas y ventanas', fuente: 'Estimado', estimado: true, mo: true },
  mo_acera: { nombre: 'Colado de acera y pisos exteriores', unidad: 'm²', precio: 110, cat: 'Exteriores', fuente: 'Estimado', estimado: true, mo: true },
  mo_perimetral: { nombre: 'Muro perimetral completo', unidad: 'm lineal', precio: 650, cat: 'Exteriores', fuente: 'Estimado', estimado: true, mo: true },
  mo_limpieza: { nombre: 'Limpieza final y entrega', unidad: 'm²', precio: 20, cat: 'Entrega', fuente: 'Estimado', estimado: true, mo: true },
};

// Precios por defecto guardados por el usuario (se comparten entre proyectos)
let PRECIOS_USUARIO = {};
export function setPreciosUsuario(p) { PRECIOS_USUARIO = p || {}; }
export function preciosDe(proy) {
  const p = {};
  for (const [k, v] of Object.entries(PRECIOS_BASE)) p[k] = { ...v, precio: proy.precios?.[k] ?? PRECIOS_USUARIO[k] ?? v.precio, propio: (proy.precios?.[k] ?? PRECIOS_USUARIO[k]) !== undefined, delProyecto: proy.precios?.[k] !== undefined };
  return p;
}

export function presupuesto(items, proy, area) {
  const P = preciosDe(proy);
  const cfg = proy.config;
  const todas = items.map((it) => {
    const pr = P[it.id] || { nombre: it.desc, unidad: it.unidad, precio: 0, cat: it.cat };
    return { ...it, nombre: it.desc || pr.nombre, generico: pr.nombre, unidad: pr.unidad, cat: it.cat || pr.cat, precio: pr.precio, fuente: pr.propio ? 'Tu precio' : pr.fuente, mo: !!pr.mo, total: Math.round(it.cant * pr.precio * 100) / 100 };
  }).filter((f) => f.cant > 0);
  const cats = {};
  for (const c of Object.keys(SECCIONES)) {
    const de = todas.filter((f) => f.cat === c); if (!de.length) continue;
    const mats = de.filter((f) => !f.mo), mo = de.filter((f) => f.mo), suma = (l) => l.reduce((a, f) => a + f.total, 0);
    cats[c] = { filas: mats, mo, materiales: suma(mats), manoObra: suma(mo), total: suma(de) };
  }
  const filas = todas.filter((f) => !f.mo), filasMO = todas.filter((f) => f.mo);
  const materiales = filas.reduce((s, f) => s + f.total, 0);
  const manoObra = filasMO.reduce((s, f) => s + f.total, 0);
  const imprevistos = (materiales + manoObra) * cfg.imprevistos / 100;
  // Utilidad del constructor (para cotizar a clientes; 0 % si es para tu propia casa)
  const utilidad = (materiales + manoObra + imprevistos) * (Number(cfg.utilidad) || 0) / 100;
  const total = materiales + manoObra + imprevistos + utilidad;
  const sinPrecio = todas.filter((f) => !f.precio);
  // precios de referencia sin tienda que los publique (losetas, columnas, mano de obra, trámites)
  const estimados = todas.filter((f) => P[f.id]?.estimado && P[f.id].precio === PRECIOS_BASE[f.id]?.precio && !proy.precios?.[f.id]);
  return { filas, filasMO, cats, materiales, manoObra, imprevistos, utilidad, total, usd: total / cfg.tipoCambio, porM2: area ? total / area : 0, sinPrecio, estimados };
}
