// Terrazas/porches con techo y el lote (terreno) con sus retiros.
import { Q } from './catalogo.js';
import { normalizarMuro, esHorizontal } from './modelo.js';

export const normRect = (r) => ({ ...r, x0: Math.min(r.x0, r.x1), x1: Math.max(r.x0, r.x1), y0: Math.min(r.y0, r.y1), y1: Math.max(r.y0, r.y1) });

// ¿El punto (q) está sobre algún muro de la casa?
function sobreMuro(muros, x, y) {
  return muros.some((m0) => {
    const m = normalizarMuro(m0);
    return esHorizontal(m) ? y === m.a[1] && x >= m.a[0] && x <= m.b[0] : x === m.a[0] && y >= m.a[1] && y <= m.b[1];
  });
}

// Lado de la terraza pegado a la casa ('N','S','E','O') o null
export function ladoPegado(t, caja) {
  if (!caja) return null;
  const r = normRect(t);
  const solapaX = r.x1 > caja.minX && r.x0 < caja.maxX, solapaY = r.y1 > caja.minY && r.y0 < caja.maxY;
  if (r.y0 === caja.maxY && solapaX) return 'N';
  if (r.y1 === caja.minY && solapaX) return 'S';
  if (r.x0 === caja.maxX && solapaY) return 'O';
  if (r.x1 === caja.minX && solapaY) return 'E';
  return null;
}

// Postes de la terraza (q), máximo 3 m entre postes, sin poner postes donde ya hay muro
export function postesTerraza(t, muros) {
  const r = normRect(t);
  const pts = new Map();
  const lado = (a, b, fijo, horiz) => {
    const L = b - a, n = Math.max(1, Math.ceil(L / 12));
    for (let i = 0; i <= n; i++) {
      const v = Math.round(a + (L * i) / n);
      const p = horiz ? [v, fijo] : [fijo, v];
      if (!sobreMuro(muros, p[0], p[1])) pts.set(p.join(','), p);
    }
  };
  lado(r.x0, r.x1, r.y0, true); lado(r.x0, r.x1, r.y1, true);
  lado(r.y0, r.y1, r.x0, false); lado(r.y0, r.y1, r.x1, false);
  return [...pts.values()];
}

// Techo de una agua de la terraza: baja alejándose de la casa
export function techoTerraza(t, caja, cfg) {
  const r = normRect(t);
  const lado = ladoPegado(r, caja) || 'N';
  const ancho = (r.x1 - r.x0) * Q, fondo = (r.y1 - r.y0) * Q;
  const luz = lado === 'N' || lado === 'S' ? fondo : ancho; // dirección de la pendiente
  const largo = lado === 'N' || lado === 'S' ? ancho : fondo;
  const hAlto = cfg.altoMuro - 0.05;
  const p = Math.max(0.08, Math.min(0.15, (hAlto - 2.2) / Math.max(luz, 0.5)));
  const hBajo = hAlto - luz * p;
  const faldon = luz * Math.sqrt(1 + p * p);
  return { lado, luz, largo, p, hAlto, hBajo, faldon, area: faldon * largo, filasPerlin: Math.ceil(faldon / cfg.sepPerlin) + 1, laminas: Math.ceil(largo / cfg.anchoLamina) };
}

// Revisa que la casa y las terrazas queden dentro del área construible del lote
export function revisarLote(proy, caja) {
  const l = proy.lote;
  if (!l || !caja) return [];
  const r = normRect(l);
  const ret = { frente: Math.round((l.retiroFrente ?? 2) / Q), fondo: Math.round((l.retiroFondo ?? 1.5) / Q), lados: Math.round((l.retiroLados ?? 1) / Q) };
  const ok = { x0: r.x0 + ret.lados, x1: r.x1 - ret.lados, y0: r.y0 + ret.fondo, y1: r.y1 - ret.frente };
  const avisos = [];
  const dentro = (x0, y0, x1, y1) => x0 >= ok.x0 && x1 <= ok.x1 && y0 >= ok.y0 && y1 <= ok.y1;
  if (!dentro(caja.minX, caja.minY, caja.maxX, caja.maxY)) avisos.push('La casa se sale del área construible del lote (revisa los retiros).');
  for (const t of proy.terrazas || []) { const n = normRect(t); if (!(n.x0 >= r.x0 && n.x1 <= r.x1 && n.y0 >= r.y0 && n.y1 <= r.y1)) avisos.push('Una terraza se sale del lote.'); }
  return avisos;
}
export function areaConstruible(l) {
  const r = normRect(l);
  return { x0: r.x0 * Q + (l.retiroLados ?? 1), x1: r.x1 * Q - (l.retiroLados ?? 1), y0: r.y0 * Q + (l.retiroFondo ?? 1.5), y1: r.y1 * Q - (l.retiroFrente ?? 2) };
}
