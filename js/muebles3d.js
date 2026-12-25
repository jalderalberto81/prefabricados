// Forma de cada mueble y aparato en la vista 3D, armada con cajas y cilindros.
// Medidas en metros, centradas en el mueble; z negativo es el respaldo (la pared) e "y" es la altura de la base.
import { MUEBLES } from './muebles.js';

const BLANCO = '#f8fafc', MADERA = '#8b6b4a', CLARA = '#a07c55', OSCURO = '#1f2937', METAL = '#9ca3af';
const caja = (w, h, d, x, y, z, color, mas) => ({ f: 'caja', w, h, d, x, y, z, color, ...mas });
const cil = (r, h, x, y, z, color, mas) => ({ f: 'cil', r, h, x, y, z, color, ...mas });
const patas = (w, d, h, color, g = 0.05) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => caja(g, h, g, a * (w / 2 - g), 0, b * (d / 2 - g), color));

export function partes3D(tipo) {
  const m = MUEBLES[tipo]; if (!m) return [];
  const { w, d, h, color } = m, at = -d / 2; // at = respaldo
  switch (tipo) {
    case 'cama2': case 'cama1': {
      const n = tipo === 'cama2' ? 2 : 1, a = (w - 0.16) / n, p = [caja(w, 0.28, d, 0, 0, 0, MADERA), caja(w - 0.06, 0.2, d - 0.08, 0, 0.28, 0.02, BLANCO), caja(w - 0.03, 0.06, d * 0.62, 0, 0.45, d * 0.18, '#7d9bb5'), caja(w, 0.95, 0.06, 0, 0, at + 0.03, MADERA)];
      for (let i = 0; i < n; i++) p.push(caja(a - 0.08, 0.1, 0.34, -w / 2 + 0.08 + a * (i + 0.5), 0.48, at + 0.28, '#ffffff'));
      return p;
    }
    case 'ropero': return [caja(w, h, d - 0.03, 0, 0, -0.015, color), ...[-1, 1].map((s) => caja(w / 2 - 0.03, h - 0.12, 0.03, s * w / 4, 0.08, d / 2 - 0.015, CLARA)), ...[-1, 1].map((s) => caja(0.02, 0.25, 0.02, s * 0.05, 0.95, d / 2 + 0.01, METAL))];
    case 'mesanoche': return [caja(w, 0.45, d, 0, 0, 0, color), cil(0.05, 0.16, 0, 0.45, 0, METAL), cil(0.11, 0.16, 0, 0.6, 0, '#fde9b8')];
    case 'escritorio': return [caja(w, 0.04, d, 0, h - 0.04, 0, color), ...patas(w, d, h - 0.04, MADERA), caja(0.55, 0.34, 0.03, 0, h + 0.06, at + 0.15, OSCURO), caja(0.42, 0.05, 0.42, 0, 0.42, d / 2 + 0.05, '#475569'), caja(0.42, 0.45, 0.05, 0, 0.47, d / 2 + 0.26, '#475569'), cil(0.03, 0.42, 0, 0, d / 2 + 0.05, METAL)];
    case 'sofa3': case 'sofa1': {
      const n = tipo === 'sofa3' ? 3 : 1, a = (w - 0.3) / n, p = [caja(w, 0.28, d, 0, 0.06, 0, color), caja(w, 0.74, 0.2, 0, 0.06, at + 0.1, color), ...[-1, 1].map((s) => caja(0.15, 0.52, d, s * (w / 2 - 0.075), 0.06, 0, color))];
      for (let i = 0; i < n; i++) p.push(caja(a - 0.02, 0.13, d - 0.24, -w / 2 + 0.15 + a * (i + 0.5), 0.34, 0.1, '#98a3b1'));
      return p;
    }
    case 'mesacentro': return [caja(w, 0.05, d, 0, h - 0.05, 0, color), ...patas(w, d, h - 0.05, MADERA)];
    case 'tv': return [caja(w, 0.45, d, 0, 0, 0, color), caja(1.15, 0.66, 0.05, 0, 0.55, at + 0.12, '#0b0f17')];
    case 'comedor4': case 'comedor6': {
      const n = m.sillas / 2, p = [caja(w, 0.05, d, 0, h - 0.05, 0, color), ...patas(w, d, h - 0.05, MADERA, 0.07)];
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = -w / 2 + w * (i + 0.5) / n, z = s * (d / 2 + 0.2); p.push(caja(0.4, 0.05, 0.4, x, 0.42, z, MADERA), caja(0.4, 0.45, 0.04, x, 0.47, z + s * 0.18, MADERA), ...patas(0.4, 0.4, 0.42, MADERA, 0.035).map((q) => ({ ...q, x: q.x + x, z: q.z + z }))); }
      return p;
    }
    case 'cocinaL': case 'mesada': case 'isla': {
      const p = [caja(w, 0.08, d - 0.08, 0, 0, -0.04, OSCURO), caja(w, 0.78, d - 0.04, 0, 0.08, -0.02, color), caja(w + 0.02, 0.04, d + 0.02, 0, 0.86, 0, '#6b6f76')];
      const n = Math.round(w / 0.5); for (let i = 1; i < n; i++) p.push(caja(0.012, 0.74, 0.01, -w / 2 + w * i / n, 0.1, d / 2 - 0.035, METAL));
      if (tipo === 'cocinaL') p.push(caja(0.55, 0.012, 0.4, -w / 2 + 0.425, 0.898, 0, '#cfd6dd'), caja(0.46, 0.014, 0.31, -w / 2 + 0.425, 0.9, 0.01, '#8d99a6'), cil(0.015, 0.25, -w / 2 + 0.425, 0.9, at + 0.1, METAL));
      if (tipo === 'isla') for (const x of [-0.45, 0, 0.45]) p.push(cil(0.16, 0.05, x, 0.62, d / 2 + 0.2, MADERA), cil(0.03, 0.62, x, 0, d / 2 + 0.2, METAL));
      return p;
    }
    case 'estufa': return [caja(w, h, d, 0, 0, 0, '#d1d5db'), caja(w - 0.1, 0.42, 0.02, 0, 0.22, d / 2 + 0.005, OSCURO), caja(w, 0.12, 0.05, 0, h, at + 0.025, METAL), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => cil(0.09, 0.02, a * 0.14, h, b * 0.14 + 0.02, OSCURO))];
    case 'refri': return [caja(w, h, d - 0.04, 0, 0, -0.02, color), caja(w - 0.02, 1.12, 0.04, 0, 0.04, d / 2 - 0.02, '#e5e7eb'), caja(w - 0.02, 0.54, 0.04, 0, 1.19, d / 2 - 0.02, '#e5e7eb'), ...[0.7, 1.24].map((y) => caja(0.025, 0.35, 0.03, -w / 2 + 0.07, y, d / 2 + 0.015, METAL))];
    case 'inodoro': return [caja(w, 0.4, 0.18, 0, 0.36, at + 0.09, BLANCO), caja(w + 0.02, 0.03, 0.2, 0, 0.76, at + 0.09, '#e2e8f0'), caja(0.22, 0.34, 0.42, 0, 0, -0.02, BLANCO), cil(0.19, 0.08, 0, 0.32, 0.09, BLANCO, { largo: 1.2 }), cil(0.19, 0.025, 0, 0.4, 0.09, '#e2e8f0', { largo: 1.2 })];
    case 'lavamanos': return [caja(w - 0.08, 0.72, d - 0.06, 0, 0, -0.02, CLARA), caja(w, 0.12, d, 0, 0.72, 0, BLANCO), cil(0.16, 0.012, 0, 0.836, 0.03, '#b9c6d2', { largo: 0.75 }), cil(0.015, 0.16, 0, 0.84, at + 0.07, METAL), caja(w - 0.05, 0.7, 0.02, 0, 1.15, at + 0.02, '#cfe3ee')];
    case 'ducha': return [caja(w, 0.08, d, 0, 0, 0, '#e8eef3'), cil(0.05, 0.01, 0, 0.08, 0, METAL), caja(w, 1.85, 0.015, 0, 0.08, d / 2 - 0.01, '#bfe3ee', { alfa: 0.35 }), cil(0.012, 2.0, 0, 0.08, at + 0.05, METAL), cil(0.1, 0.03, 0, 2.06, at + 0.16, METAL)];
    case 'pila': return [caja(w, 0.75, d - 0.06, 0, 0, -0.03, '#b8bfc7'), caja(w, 0.12, d, 0, 0.75, 0, color), caja(0.4, 0.012, 0.4, -w / 2 + 0.28, 0.866, 0, '#7f93a6'), caja(0.4, 0.03, 0.4, w / 2 - 0.27, 0.87, 0, '#dbe2e9')];
    case 'lavadora': return [caja(w, h, d, 0, 0, 0, '#f1f5f9'), caja(w - 0.04, 0.12, 0.02, 0, h - 0.14, d / 2 + 0.005, METAL), cil(0.19, 0.03, 0, 0.42, d / 2 + 0.01, OSCURO, { acostado: true })];
    case 'auto': return [caja(w, 0.55, d, 0, 0.3, 0, color), caja(w - 0.2, 0.55, d * 0.5, 0, 0.85, 0.15, '#334155'), caja(w - 0.22, 0.04, d * 0.46, 0, 1.4, 0.15, color), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => cil(0.32, 0.2, a * (w / 2 - 0.08), 0.22, b * d * 0.31, '#111827', { deLado: true }))];
    case 'planta': return [cil(0.06, h - w / 2, 0, 0, 0, '#6b4f2e'), { f: 'bola', r: w / 2, x: 0, y: h - w, z: 0, color }];
    default: return [caja(w, h, d, 0, 0, 0, color)];
  }
}
