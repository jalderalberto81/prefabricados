// Catálogo de muebles para amueblar el plano (2D) y la vista 3D.
// Medidas en metros: w = ancho, d = fondo, h = alto.
export const MUEBLES = {
  cama2: { nombre: 'Cama matrimonial', w: 1.4, d: 1.9, h: 0.5, color: '#c9b79c', grupo: 'Dormitorio' },
  cama1: { nombre: 'Cama individual', w: 1.0, d: 1.9, h: 0.5, color: '#c9b79c', grupo: 'Dormitorio' },
  ropero: { nombre: 'Ropero', w: 1.2, d: 0.6, h: 2.0, color: '#8b6b4a', grupo: 'Dormitorio' },
  mesanoche: { nombre: 'Mesa de noche', w: 0.45, d: 0.4, h: 0.55, color: '#8b6b4a', grupo: 'Dormitorio' },
  escritorio: { nombre: 'Escritorio', w: 1.2, d: 0.6, h: 0.75, color: '#a07c55', grupo: 'Dormitorio' },
  sofa3: { nombre: 'Sofá 3 puestos', w: 2.0, d: 0.85, h: 0.8, color: '#7c8796', grupo: 'Sala' },
  sofa1: { nombre: 'Sillón', w: 0.85, d: 0.85, h: 0.8, color: '#7c8796', grupo: 'Sala' },
  mesacentro: { nombre: 'Mesa de centro', w: 1.0, d: 0.55, h: 0.4, color: '#a07c55', grupo: 'Sala' },
  tv: { nombre: 'Mueble de TV', w: 1.6, d: 0.4, h: 0.55, color: '#5b4636', grupo: 'Sala' },
  comedor4: { nombre: 'Comedor 4 sillas', w: 1.2, d: 0.8, h: 0.75, color: '#a07c55', grupo: 'Comedor', sillas: 4 },
  comedor6: { nombre: 'Comedor 6 sillas', w: 1.8, d: 0.9, h: 0.75, color: '#a07c55', grupo: 'Comedor', sillas: 6 },
  cocinaL: { nombre: 'Mueble de cocina', w: 2.0, d: 0.6, h: 0.9, color: '#e5e7eb', grupo: 'Cocina' },
  estufa: { nombre: 'Cocina / estufa', w: 0.6, d: 0.6, h: 0.9, color: '#9ca3af', grupo: 'Cocina' },
  refri: { nombre: 'Refrigeradora', w: 0.7, d: 0.7, h: 1.75, color: '#d1d5db', grupo: 'Cocina' },
  mesada: { nombre: 'Mesada de cocina', w: 1.2, d: 0.6, h: 0.9, color: '#e5e7eb', grupo: 'Cocina' },
  isla: { nombre: 'Isla de cocina', w: 1.6, d: 0.8, h: 0.9, color: '#d6d3d1', grupo: 'Cocina' },
  inodoro: { nombre: 'Inodoro', w: 0.4, d: 0.65, h: 0.75, color: '#f8fafc', grupo: 'Baño' },
  lavamanos: { nombre: 'Lavamanos', w: 0.55, d: 0.45, h: 0.85, color: '#f8fafc', grupo: 'Baño' },
  ducha: { nombre: 'Ducha', w: 0.9, d: 0.9, h: 0.1, color: '#dbeafe', grupo: 'Baño' },
  pila: { nombre: 'Lavandero (pila)', w: 1.0, d: 0.6, h: 0.9, color: '#cbd5e1', grupo: 'Lavandería' },
  lavadora: { nombre: 'Lavadora', w: 0.6, d: 0.6, h: 0.9, color: '#e5e7eb', grupo: 'Lavandería' },
  auto: { nombre: 'Carro', w: 1.8, d: 4.5, h: 1.5, color: '#64748b', grupo: 'Exterior' },
  planta: { nombre: 'Planta / árbol', w: 0.8, d: 0.8, h: 1.6, color: '#4d8b3c', grupo: 'Exterior' },
};

// Dibujo 2D del mueble (en metros, centrado en 0,0, sin rotar). Devuelve elementos SVG.
export function dibujo2D(tipo, trazo, relleno) {
  const m = MUEBLES[tipo]; if (!m) return '';
  const w = m.w, d = m.d, x = -w / 2, y = -d / 2;
  const R = (rx, ry, rw, rh, extra = '') => `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="0.04" fill="${relleno}" stroke="${trazo}" stroke-width="0.015" ${extra}/>`;
  const L = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${trazo}" stroke-width="0.012"/>`;
  const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${relleno}" stroke="${trazo}" stroke-width="0.012"/>`;
  switch (tipo) {
    case 'cama2': case 'cama1': {
      const n = tipo === 'cama2' ? 2 : 1, aw = (w - 0.2) / n;
      let s = R(x, y, w, d);
      for (let i = 0; i < n; i++) s += R(x + 0.1 + i * aw + 0.03, y + 0.08, aw - 0.06, 0.3);
      return s + L(x, y + 0.5, x + w, y + 0.5);
    }
    case 'sofa3': case 'sofa1': return R(x, y, w, d) + R(x + 0.12, y + 0.22, w - 0.24, d - 0.26) + L(x, y + 0.22, x + w, y + 0.22);
    case 'comedor4': case 'comedor6': {
      let s = '';
      const n = m.sillas / 2;
      for (let i = 0; i < n; i++) { const cx = x + w * (i + 0.5) / n; s += R(cx - 0.2, y - 0.42, 0.4, 0.38) + R(cx - 0.2, y + d + 0.04, 0.4, 0.38); }
      return s + R(x, y, w, d);
    }
    case 'estufa': return R(x, y, w, d) + C(-0.14, -0.14, 0.09) + C(0.14, -0.14, 0.09) + C(-0.14, 0.14, 0.09) + C(0.14, 0.14, 0.09);
    case 'refri': return R(x, y, w, d) + L(x, y + d * 0.35, x + w, y + d * 0.35) + `<text x="0" y="${d * 0.15}" font-size="0.16" text-anchor="middle" fill="${trazo}">R</text>`;
    case 'lavadora': return R(x, y, w, d) + C(0, 0.05, 0.2);
    case 'cocinaL': return R(x, y, w, d) + R(x + 0.15, y + 0.1, 0.55, 0.4) + C(x + 1.55, 0, 0.08) + C(x + 1.75, 0, 0.08);
    case 'mesada': return R(x, y, w, d) + L(x, y + 0.12, x + w, y + 0.12);
    case 'isla': return R(x, y, w, d) + C(-0.45, d / 2 + 0.2, 0.15) + C(0, d / 2 + 0.2, 0.15) + C(0.45, d / 2 + 0.2, 0.15);
    case 'inodoro': return R(x, y, w, 0.18) + `<ellipse cx="0" cy="0.09" rx="0.18" ry="0.23" fill="${relleno}" stroke="${trazo}" stroke-width="0.015"/>`;
    case 'lavamanos': return R(x, y, w, d) + `<ellipse cx="0" cy="0.03" rx="0.19" ry="0.13" fill="${relleno}" stroke="${trazo}" stroke-width="0.012"/>`;
    case 'ducha': return R(x, y, w, d) + L(x, y, x + w, y + d) + L(x + w, y, x, y + d) + C(0, 0, 0.06);
    case 'pila': return R(x, y, w, d) + R(x + 0.08, y + 0.1, 0.4, 0.4) + L(0.08, y + 0.15, 0.4, y + 0.15) + L(0.08, y + 0.3, 0.4, y + 0.3);
    case 'ropero': return R(x, y, w, d) + L(0, y, 0, y + d) + L(x, y + d - 0.05, x + w, y + d - 0.05);
    case 'planta': return `<circle cx="0" cy="0" r="${w / 2}" fill="${relleno}" stroke="${trazo}" stroke-width="0.015" stroke-dasharray="0.08 0.04"/>` + C(0, 0, 0.06);
    case 'auto': return R(x, y, w, d) + R(x + 0.15, y + 1.1, w - 0.3, 0.9) + R(x + 0.15, y + 2.6, w - 0.3, 0.8);
    case 'tv': return R(x, y, w, d) + L(x + 0.2, y + 0.05, x + w - 0.2, y + 0.05);
    default: return R(x, y, w, d);
  }
}

export function opcionesMuebles(sel) {
  const grupos = {};
  for (const [k, m] of Object.entries(MUEBLES)) (grupos[m.grupo] ||= []).push([k, m]);
  return Object.entries(grupos).map(([g, its]) => `<optgroup label="${g}">${its.map(([k, m]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${m.nombre} (${m.w}×${m.d})</option>`).join('')}</optgroup>`).join('');
}
