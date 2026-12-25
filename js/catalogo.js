// Catálogo de piezas de Concretera Total (Nicaragua)
// Fuente: ficha técnica "Casas y muros prefabricados"
// https://concreteratotal.com/wp-content/uploads/2026/06/ficha_tecnica_casas_y_muros_prefabricados.pdf
//
// Todas las medidas del programa se guardan en "cuartos" (q): 1 q = 0.25 m.
// Así evitamos errores de decimales: 2.00 m = 8 q, 1.75 m = 7 q, etc.

export const Q = 0.25; // metros por unidad de cuadrícula

export const LOSETAS = [
  { q: 8, largo: 2.0, peso: 80, color: '#1f4e9c' },
  { q: 7, largo: 1.75, peso: 65, color: '#2e86de' },
  { q: 6, largo: 1.5, peso: 60, color: '#16a085' },
  { q: 5, largo: 1.25, peso: 52, color: '#27ae60' },
  { q: 4, largo: 1.0, peso: 38, color: '#e67e22' },
  { q: 3, largo: 0.75, peso: 30, color: '#d35400' },
  { q: 2, largo: 0.5, peso: 20, color: '#c0392b' },
];

export const LOSETA_POR_Q = Object.fromEntries(LOSETAS.map((l) => [l.q, l]));
export const Q_MIN = 2; // 0.50 m
export const Q_MAX = 8; // 2.00 m

export const COLUMNA = {
  seccion: 0.13, // 13 x 13 cm
  ranuraInterior: 0.042,
  ranuraExterior: 0.052,
  largos: [3.3, 3.8],
  resistencia: '5000 PSI (352 kg/cm²)',
  // Pesos de la ficha por tipo (kg). La ficha NO dice qué forma es cada letra.
  pesos: {
    A: { 3.3: 140, 3.8: 160 },
    B: { 3.3: 130, 3.8: 150 },
    'C y D': { 3.3: 110, 3.8: 140 },
    E: { 3.3: 103, 3.8: 130 },
    F: { 3.3: 100, 3.8: 120 },
  },
};

// Tipos de columna según las ranuras que necesita (los calcula el programa)
export const TIPOS_COLUMNA = {
  final: 'Final (1 ranura)',
  esquina: 'Esquina (2 ranuras en L)',
  paso: 'Paso (2 ranuras en línea)',
  t: 'T (3 ranuras)',
  cruz: 'Cruz (4 ranuras)',
  libre: 'Sin ranura',
};

export const CONFIG_INICIAL = {
  sistema: 'loseta', // 'loseta' | 'bloque' | 'colado' (concreto premezclado con formaleta)
  formaleta: 'alquilada', // solo para 'colado': 'alquilada' | 'madera'
  pintura: 1,
  altoLoseta: 0.5, // NO está en la ficha: confirmar con Concretera
  gruesoLoseta: 0.05, // NO está en la ficha: confirmar
  altoMuro: 3.0, // 6 losetas: más fresca y cómoda que las 5 losetas (2.50 m) de la casa mínima
  largoColumna: 3.8,
  columnaAuto: 1, // el programa elige 3.30 o 3.80 m según la altura de la pared
  altoPuerta: 2.0,
  antepecho: 1.0, // altura de la ventana desde el piso
  altoVentana: 2.0, // altura de la parte de arriba de la ventana
  antepechoBano: 2.0, // ventana del baño: arriba de la vista, para que nadie vea desde afuera
  altoVentanaBano: 2.5,
  realce: 0, // m que se sube el techo sobre la pared con un recuadro metálico
  verjas: 1, // verjas de seguridad en ventanas
  muebleCocina: 1,
  // Techo
  techoTipo: 'dos aguas', // 'dos aguas' | 'cuatro aguas' | 'una agua'
  pendiente: 25, // % (mínimo recomendado para zinc: 15 %)
  alero: 0.6, // m que sale el techo fuera de la pared
  sepPerlin: 0.9, // m entre perlines
  sepVigas: 3.0, // m entre vigas de techo
  anchoLamina: 0.8, // ancho útil de la lámina de zinc (m)
  solera: 'metalica', // viga corona: 'metalica' (perfil C 6"×2" chapa 14) | 'concreto' (15×15 cm)
  aislante: 1, // aislante térmico bajo el zinc
  canales: 1, // canales y bajantes de lluvia
  // Fundaciones (sistema de mercado: cimiento corrido con columnas coladas en la fundación)
  fundacion: 'corrido', // 'corrido' | 'zapatas'
  zapata: 0.6, // solo si fundacion = 'zapatas'
  zapataAlto: 0.25,
  vigaAncho: 0.2, // viga de amarre (cimiento corrido) bajo los muros
  vigaAlto: 0.25,
  // Piso y acabados
  pisoEspesor: 0.075,
  ceramica: 1, // 1 = sí lleva cerámica
  // Costos
  tipoCambio: 36.62, // C$ por 1 US$
  imprevistos: 5, // %
  utilidad: 0, // % de ganancia del constructor (para cotizar a clientes)
  equipo: 1, // incluir alquiler de herramientas y equipo
  permisos: 0, // incluir permiso de construcción y firma de planos
  // Partidas opcionales
  cielo: 'pvc', // 'no' | 'pvc' | 'gypsum'
  repello: 1,
  fosa: 0,
  muroPerimetral: 0,
  altoPerimetral: 2.0,
  portonAncho: 3.0,
  baranda: 0,
  acera: 1, // acera perimetral de 0.80 m
  agua: 'tanque', // 'no' | 'tanque' (elevado 1100 L) | 'cisterna' (cisterna + bomba + tanque)
  papel: 'tabloide', // tamaño del PDF de planos: 'carta' | 'tabloide' | 'archd'
  frente: 'S', // hacia dónde mira el frente de la casa: N, E, S u O
  acometidas: 1, // conexiones de ENACAL y ENEL
  estudioSuelo: 0,
  // Obra y cliente
  fechaInicio: '', // AAAA-MM-DD
  cuadrilla: 4, // trabajadores
  cliente: '',
  direccion: '',
};
