// Desglose de piezas prefabricadas y descarga de archivos
import { LOSETAS, TIPOS_COLUMNA } from './catalogo.js';
import { columnaPara } from './estructura.js';

export function desglose(res, cfg) {
  const losetas = LOSETAS.map((l) => ({ medida: `${l.largo.toFixed(2)} m`, color: l.color, cantidad: res.losetas[l.q], pesoU: l.peso, peso: res.losetas[l.q] * l.peso }));
  const orden = ['esquina', 'paso', 't', 'cruz', 'final', 'libre'];
  const columnas = orden.filter((k) => res.colTipos[k]).map((k) => ({ tipo: TIPOS_COLUMNA[k], cantidad: res.colTipos[k] }));
  return {
    losetas, columnas,
    totalLosetas: res.totalLosetas, pesoLosetas: res.pesoLosetas,
    totalColumnas: res.columnas.length,
    largoColumna: `${(cfg.columnaAuto === undefined || Number(cfg.columnaAuto) === 1 ? (columnaPara(Number(cfg.altoMuro)) || 3.8) : Number(cfg.largoColumna)).toFixed(2)} m`,
    filas: Math.round(cfg.altoMuro / cfg.altoLoseta),
  };
}

export function descargar(nombre, contenido, tipo) {
  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const nombreArchivo = (s) => (s || 'casa').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').slice(0, 60);
