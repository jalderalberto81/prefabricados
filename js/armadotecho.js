// Armado del techo: de los planos inclinados de la cubierta salen TODAS las piezas (cumbrera, limatesas, limahoyas,
// perlines, vigas, cerchas y medias vigas) con su posición y su largo real. Los planos, las cantidades y el 3D usan esta misma lista.
import { Q } from './catalogo.js';

const EPS = 1e-6, PASO = 0.05, MIN = 0.3;

// Faldones de una parte del techo. Cada uno: esquina del alero (o), dirección del alero (u), hacia dónde sube (n), largo y fondo.
// e0 / e1 = cuánto se pasa el techo de la pared en cada punta; h0 / h1 = esa punta termina en faldón (cuatro aguas).
function faldonesDe(t) {
  const { alero: al, p, ejeX } = t, W = t.luzMuros, L = t.largoMuros;
  const P = (s, v) => (ejeX ? [t.x0 + s, t.y0 + v] : [t.x0 + v, t.y0 + s]);
  const D = (s, v) => (ejeX ? [s, v] : [v, s]);
  const run = t.dos ? W / 2 + al : W + 2 * al, a = -t.e0, b = L + t.e1, f = [];
  const f1 = (o, u, n, largo, r) => f.push({ o, u, n, largo, run: r, z: (x, y) => ((x - o[0]) * n[0] + (y - o[1]) * n[1] - al) * p });
  f1(P(a, W + al), D(1, 0), D(0, -1), b - a, run);
  if (t.dos) f1(P(a, -al), D(1, 0), D(0, 1), b - a, run);
  if (t.h0) f1(P(a, -al), D(0, 1), D(1, 0), W + 2 * al, run);
  if (t.h1) f1(P(b, -al), D(0, 1), D(-1, 0), W + 2 * al, run);
  const c1 = P(a, -al), c2 = P(b, W + al);
  t.dom = [c1[0], c1[1], c2[0], c2[1]];
  t.faldonesP = f;
}
const dentro = (r, x, y, e = EPS) => x >= r[0] - e && x <= r[2] + e && y >= r[1] - e && y <= r[3] + e;

export function armarTecho(partes, cfg) {
  const sep = Number(cfg.sepVigas), al = Number(cfg.alero), p = cfg.pendiente / 100, una = cfg.techoTipo === 'una agua';
  const [P0] = partes;
  for (const t of partes) {
    Object.assign(t, { e0: t.alero, e1: t.alero, h0: t.cuatro, h1: t.cuatro });
    // El ala (casa en L, T o U) entra en el techo principal hasta que su cumbrera topa con el faldón: ahí nacen las limahoyas
    if (t === P0 || una) continue;
    const A = P0.caja, B = t.caja, enY = !t.ejeX;
    const cabe = enY ? B.minX >= A.minX && B.maxX <= A.maxX : B.minY >= A.minY && B.maxY <= A.maxY;
    const ini = enY ? B.minY === A.maxY : B.minX === A.maxX, fin = enY ? B.maxY === A.minY : B.maxX === A.minX;
    const perp = t.ejeX !== P0.ejeX, fondoP = (enY ? A.maxY - A.minY : A.maxX - A.minX) * Q, medio = t.luzMuros / 2;
    if (!cabe || !(ini || fin) || !(perp || P0.cuatro)) continue;
    const topa = medio <= P0.luzMuros / 2 + EPS, d = topa ? medio : t.cuatro ? fondoP + al : P0.luzMuros / 2, k = ini ? 0 : 1;
    t['e' + k] = d; if (topa || !t.cuatro) t['h' + k] = false;
    t.union = k;
  }
  partes.forEach(faldonesDe);
  const rects = partes.map((t) => [t.x0, t.y0, t.x1, t.y1]);
  const enParte = (t, x, y) => dentro(t.dom, x, y) && (t.union === undefined || dentro(rects[partes.indexOf(t)], x, y, al + EPS) || dentro(P0.dom, x, y));
  const zParte = (t, x, y) => { if (!enParte(t, x, y)) return -Infinity; let z = Infinity; for (const f of t.faldonesP) z = Math.min(z, f.z(x, y)); return z; };
  const altura = (x, y) => { let z = -Infinity; for (const t of partes) z = Math.max(z, zParte(t, x, y)); return z; };
  // ¿el faldón f de la parte k es el que se ve en ese punto?
  const visible = (k, f) => (x, y) => {
    const z = f.z(x, y);
    if (zParte(partes[k], x, y) < z - EPS) return false;
    for (let j = 0; j < partes.length; j++) if (j !== k) { const o = zParte(partes[j], x, y); if (o > z + EPS || (j < k && o > z - EPS)) return false; }
    return true;
  };
  // recorta un segmento a los tramos donde se cumple la condición
  const recortar = (a, b, ok, min = MIN) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), en = (d) => [a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L], out = [];
    if (L < min) return out;
    const n = Math.ceil(L / PASO), si = (d) => ok(...en(d));
    const borde = (bueno, malo) => { for (let i = 0; i < 12; i++) { const m = (bueno + malo) / 2; if (si(m)) bueno = m; else malo = m; } return bueno; };
    let ini = null, ant = 0, antes = false;
    for (let i = 0; i <= n; i++) {
      const d = L * i / n, v = si(d);
      if (v && !antes) ini = i ? borde(d, ant) : 0;
      if (antes && (!v || i === n)) { const f = v ? L : borde(ant, d); if (f - ini >= min) out.push([en(ini), en(f)]); }
      antes = v; ant = d;
    }
    return out;
  };
  const pieza = ([a, b], extra) => { const za = altura(...a), zb = altura(...b), h = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, za, zb, largo: Math.hypot(h, zb - za), ...extra }; };

  // Quiebres: donde se cortan dos faldones. Hacia arriba es cumbrera o limatesa; hacia abajo, limahoya.
  const quiebres = [], todos = partes.flatMap((t, k) => t.faldonesP.map((f) => ({ f, t, k })));
  const caja = [Math.min(...partes.map((t) => t.dom[0])), Math.min(...partes.map((t) => t.dom[1])), Math.max(...partes.map((t) => t.dom[2])), Math.max(...partes.map((t) => t.dom[3]))];
  for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) {
    const A = todos[i].f, B = todos[j].f, g = [A.n[0] - B.n[0], A.n[1] - B.n[1]];
    if (!g[0] && !g[1]) continue;
    const c = (A.o[0] * A.n[0] + A.o[1] * A.n[1]) - (B.o[0] * B.n[0] + B.o[1] * B.n[1]); // g·x = c
    const G = Math.hypot(...g), n = [g[0] / G, g[1] / G], q = [n[0] * c / G, n[1] * c / G], d = [-n[1], n[0]];
    // tramo de la recta que cae en la caja general
    let s0 = -Infinity, s1 = Infinity;
    for (const e of [0, 1]) if (Math.abs(d[e]) > EPS) { const u = (caja[e] - q[e]) / d[e], v = (caja[e + 2] - q[e]) / d[e]; s0 = Math.max(s0, Math.min(u, v)); s1 = Math.min(s1, Math.max(u, v)); } else if (q[e] < caja[e] - EPS || q[e] > caja[e + 2] + EPS) s1 = -Infinity;
    if (!(s1 > s0)) continue;
    const m = 0.01, seg = [[q[0] + d[0] * s0, q[1] + d[1] * s0], [q[0] + d[0] * s1, q[1] + d[1] * s1]];
    for (const signo of [1, -1]) {
      const ok = (x, y) => {
        const z = altura(x, y);
        if (Math.abs(A.z(x, y) - z) > 1e-5 || Math.abs(zParte(todos[i].t, x, y) - z) > 1e-5 || Math.abs(zParte(todos[j].t, x, y) - z) > 1e-5) return false;
        const k = altura(x + n[0] * m, y + n[1] * m) + altura(x - n[0] * m, y - n[1] * m) - 2 * z;
        return Number.isFinite(k) && k * signo < -1e-5;
      };
      for (const s of recortar(...seg, ok, 0.15)) {
        const clase = signo < 0 ? 'limahoya' : g[0] && g[1] ? 'limatesa' : 'cumbrera', L = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
        // el mismo quiebre puede salir de dos parejas de faldones (alas al ras del cuerpo principal)
        const u = [(s[1][0] - s[0][0]) / L, (s[1][1] - s[0][1]) / L], sobre = (r) => [r.a, r.b].map((w) => (w[0] - s[0][0]) * u[0] + (w[1] - s[0][1]) * u[1]);
        const igual = quiebres.filter((r) => r.clase === clase && [r.a, r.b].every((w) => Math.abs((w[0] - s[0][0]) * u[1] - (w[1] - s[0][1]) * u[0]) < 0.02));
        let de = 0, a = L;
        for (const r of igual) { const [x, y] = sobre(r).sort((v, w) => v - w); if (y < de - 0.06 || x > a + 0.06) continue; de = Math.min(de, x); a = Math.max(a, y); quiebres.splice(quiebres.indexOf(r), 1); }
        quiebres.push(pieza([[s[0][0] + u[0] * de, s[0][1] + u[1] * de], [s[0][0] + u[0] * a, s[0][1] + u[1] * a]], { clase }));
      }
    }
  }
  // Una agua: donde un techo pega con otro va un tapajuntas/canal a lo largo de la pared común
  if (una) partes.forEach((A, i) => partes.slice(i + 1).forEach((B) => {
    const x0 = Math.max(A.x0, B.x0), x1 = Math.min(A.x1, B.x1), y0 = Math.max(A.y0, B.y0), y1 = Math.min(A.y1, B.y1);
    if ((x0 === x1 && y1 > y0) || (y0 === y1 && x1 > x0)) quiebres.push(pieza([[x0, y0], [x1, y1]], { clase: 'limahoya' }));
  }));

  // Perlines: filas paralelas al alero en cada faldón, cortadas en limatesas y limahoyas
  const perlines = [], medias = [], k2 = Math.sqrt(1 + p * p), dx = cfg.sepPerlin / k2;
  partes.forEach((t, k) => t.faldonesP.forEach((f) => {
    const n = Math.ceil(f.run / dx - 1e-9) + 1;
    for (let i = 0; i < n; i++) {
      const d = Math.min(i * dx, f.run), a = [f.o[0] + f.n[0] * d, f.o[1] + f.n[1] * d], b = [a[0] + f.u[0] * f.largo, a[1] + f.u[1] * f.largo];
      for (const s of recortar(a, b, visible(k, f))) perlines.push(pieza(s, { clase: 'perlin' }));
    }
  }));

  // Medias vigas: en las puntas de cuatro aguas y donde el ala entra en el techo principal; van de la pared (o limahoya) a la limatesa
  partes.forEach((t, k) => {
    const medio = t.luzMuros / 2, largo = t.faldonesP.slice(0, t.dos ? 2 : 1), fondoU = t.union === undefined ? 0 : t['e' + t.union];
    const poner = (f, dist) => {
      const a = [f.o[0] + f.u[0] * dist, f.o[1] + f.u[1] * dist], b = [a[0] + f.n[0] * f.run, a[1] + f.n[1] * f.run];
      // sigue mientras ese plano sea el de arriba, aunque ahí lo ponga otra parte de la casa (ala al ras del cuerpo principal)
      for (const s of recortar(a, b, (x, y) => Math.abs(altura(x, y) - f.z(x, y)) < 1e-5, 0.5)) {
        const e = f.n[0] ? 1 : 0, r = (q) => [q[0][1 - e], q[1][1 - e]].sort((v, w) => v - w), [u0, u1] = r(s);
        if (medias.some((o) => o.n[0] === f.n[0] && o.n[1] === f.n[1] && Math.abs(o.a[e] - s[0][e]) < 0.5 && Math.min(u1, r([o.a, o.b])[1]) - Math.max(u0, r([o.a, o.b])[0]) > 0.5 && Math.abs(o.k - k) > 0)) continue; // ya la puso la otra parte
        const m = pieza(s, { clase: 'media', n: f.n, k }), claro = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) - al;
        m.tipo = claro > 4.5 ? 'viga6' : 'viga4'; medias.push(m);
      }
    };
    for (const e of [0, 1]) {
      const enPunta = (s) => (e ? t.largoMuros - s : s) + t.e0; // distancia medida desde la punta e
      if (t['h' + e]) {
        const n = Math.ceil(medio / sep - 1e-9), cola = Number(t.union === e) * (t['e' + e] - al);
        for (const f of largo) for (let i = 1; i < n; i++) poner(f, enPunta(medio * i / n - cola)); // medias de los lados largos
        const punta = t.faldonesP[t.dos ? (e && t.h0 ? 3 : 2) : 1], m = Math.ceil(t.luzMuros / sep - 1e-9);
        const pos = new Set([al + medio]); for (let i = 1; i < m; i++) pos.add(+(al + t.luzMuros * i / m).toFixed(3));
        const lista = [...pos].sort((x, y) => x - y).filter((x, i, v) => x === al + medio || v.every((y) => y === x || y !== al + medio || Math.abs(x - y) > 0.45));
        for (const v of lista) poner(punta, v);
      }
      if (t.union === e) { // sobre el techo principal
        // reparte parejo desde la primera viga del ala hasta donde se acaba, sin pasar de la separación máxima
        const s0 = Math.min(medio, ...(t.vigas || []).map((v) => (e ? t.largoMuros - v.s : v.s))), n = Math.ceil((s0 + fondoU) / sep - 1e-9);
        for (const f of largo) for (let i = 1; i < n; i++) poner(f, enPunta(s0 - (s0 + fondoU) * i / n));
      }
    }
  });

  // Vigas y cerchas completas: de alero a alero, entre las puntas de la cumbrera
  const vigas = [];
  partes.forEach((t, k) => {
    const a = -t.alero, b = t.luzMuros + t.alero;
    for (const v of t.vigas) {
      const P = (w) => (t.ejeX ? [t.x0 + v.s, t.y0 + w] : [t.x0 + w, t.y0 + v.s]);
      // el alero no pasa cuando de ese lado sigue otra parte de la casa
      const tapa = (w, d) => { const q = P(w + d * 0.1); return rects.some((r, j) => j !== k && dentro(r, ...q)); };
      const w0 = tapa(0, -1) ? 0 : a, w1 = tapa(t.luzMuros, 1) ? t.luzMuros : b;
      v.a = P(w0); v.b = P(w1); v.medio = P(t.luzMuros / 2); v.clase = 'viga';
      v.largo = (w1 - w0) * k2;
      vigas.push(v);
    }
  });
  const suma = (l) => l.reduce((s, x) => s + x.largo, 0), de = (c) => quiebres.filter((q) => q.clase === c);
  return { quiebres, cumbreras: de('cumbrera'), limatesas: de('limatesa'), limahoyas: de('limahoya'), perlines, medias, vigas, altura, mPerlin: suma(perlines), mLimatesa: suma(de('limatesa')), mLimahoya: suma(de('limahoya')), mCumbrera: suma(de('cumbrera')) };
}

// Lista de piezas con sus marcas (la misma para el plano y para el presupuesto). `metros` ya incluye la pieza doble.
export function piezasTecho(arm, partes) {
  const filas = [], max = (l) => Math.max(...l.map((x) => x.largo));
  const add = (marca, pieza, seccion, mat, lista, veces, metros) => { if (lista.length) filas.push({ marca, pieza, seccion, mat, cant: lista.length, largo: max(lista), metros: metros ?? lista.reduce((s, x) => s + x.largo * veces, 0) }); };
  const S4 = '2 perlines 2"×4"', S6 = '2 perlines 2"×6"', deTipo = (l, t) => l.filter((v) => v.tipo === t);
  const cer = deTipo(arm.vigas, 'cercha');
  let mCer = 0, mPar = 0;
  for (const t of partes) for (const v of t.vigas) { if (v.tipo === 'cercha') mCer += 2 * (2 * t.faldon + t.luzMuros + 0.8 * t.luzMuros); else mPar += 2 * t.subida * 0.6; }
  add('C-1', 'Cercha', S4, 'perlin4', cer, 2, mCer); // cuerdas, tensor y diagonales, doble
  add('V-1', 'Viga', S4, 'perlin4', deTipo(arm.vigas, 'viga4'), 2);
  add('V-2', 'Viga', S6, 'perlin6', deTipo(arm.vigas, 'viga6'), 2);
  add('MV-1', 'Media viga', S4, 'perlin4', deTipo(arm.medias, 'viga4'), 2);
  add('MV-2', 'Media viga', S6, 'perlin6', deTipo(arm.medias, 'viga6'), 2);
  add('LT', 'Limatesa', S6, 'perlin6', arm.limatesas, 2);
  add('LH', 'Limahoya', S6, 'perlin6', partes[0].dos ? arm.limahoyas : [], 2);
  add('P-1', 'Perlín', 'Perlín 2"×4"', 'perlin4', arm.perlines, 1);
  const nPar = arm.vigas.length - cer.length;
  if (nPar && mPar > 0.5) filas.push({ marca: 'PA', pieza: 'Parales', seccion: 'Perlín 2"×4"', mat: 'perlin4', cant: nPar * 2, largo: Math.max(...partes.map((t) => t.subida)), metros: mPar });
  return filas;
}
