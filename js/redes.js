// Redes de agua y drenaje. Agua: UNA tubería principal por fuera de la casa y un ramal por cuarto, del que salen los aparatos.
// Drenaje: un ramal por cuarto hasta su caja de registro, y un colector que rodea la casa hasta la calle o la fosa.
import { Q } from './catalogo.js';
import { normRect } from './exterior.js';

const m = (q) => q * Q;
const manh = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const largo = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const lim = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
const igual = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const limpiar = (pts) => pts.filter((p, i) => !i || !igual(p, pts[i - 1]));

// Punto más cercano de una red ya trazada. Cada tramo es {a, b} y el agua o el drenaje corre de a hacia b.
function cercano(red, p) {
  let mejor = null;
  for (const s of red) { const q = [lim(p[0], s.a[0], s.b[0]), lim(p[1], s.a[1], s.b[1])], d = manh(p, q); if (!mejor || d < mejor.d - 1e-6) mejor = { q, d, s }; }
  return mejor;
}
// ¿Cuánto de este recorrido va pegado y paralelo a otro tubo? (eso es lo que se ve como "varios tubos en la misma dirección")
function pegado(pts, red) {
  let t = 0;
  for (let i = 1; i < pts.length; i++) for (const s of red) for (const e of [0, 1]) {
    const f = 1 - e, a = pts[i - 1], b = pts[i];
    if (Math.abs(a[f] - b[f]) > 1e-6 || Math.abs(s.a[f] - s.b[f]) > 1e-6 || Math.abs(a[f] - s.a[f]) > 0.3) continue;
    t += Math.max(0, Math.min(Math.max(a[e], b[e]), Math.max(s.a[e], s.b[e])) - Math.max(Math.min(a[e], b[e]), Math.min(s.a[e], s.b[e])));
  }
  return t;
}
function ruta(p, red, otros = red) { // en escuadra, por el codo que menos se pega a otro tubo
  const { q, s } = cercano(red, p);
  const [r] = [[p, [p[0], q[1]], q], [p, [q[0], p[1]], q]].map(limpiar).map((pts) => ({ pts, c: pegado(pts, otros) })).sort((a, b) => a.c - b.c);
  return { pts: r.pts, s, q, c: manh(p, q) + 2 * r.c };
}
const tramos = (pts) => pts.slice(1).map((b, i) => ({ a: pts[i], b })).filter((s) => !igual(s.a, s.b));

const LADOS = (r, d) => [{ e: 0, v: r[1] - d }, { e: 0, v: r[3] + d }, { e: 1, v: r[0] - d }, { e: 1, v: r[2] + d }]; // e = eje por el que corre el lado
const enLado = (l, k) => (l.e ? [l.v, k] : [k, l.v]);

export function calcularRedes(hidro, ambientes, c, proy) {
  const casa = [m(c.minX), m(c.minY), m(c.maxX), m(c.maxY)], fosa = Number(proy.config.fosa) === 1;
  // las cajas y la tubería principal quedan fuera de terrazas y corredores, donde se pueden revisar
  const B = (proy.terrazas || []).map(normRect).reduce((b, r) => [Math.min(b[0], m(r.x0)), Math.min(b[1], m(r.y0)), Math.max(b[2], m(r.x1)), Math.max(b[3], m(r.y1))], casa);
  const grupos = new Map();
  hidro.forEach((h, i) => { const k = h.amb === 'ext' ? 'ext' + i : h.amb; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(h); });
  const vacio = { tuberias: [], cajas: [], llaves: [], ventilas: [], medidor: [B[0] - 0.35, B[3] + 0.6], agua12: 0, agua34: 0, des2: 0, des4: 0 };
  if (!hidro.length) return vacio;
  const tuberias = [], cajas = [], ventilas = [];

  // ---------- Aguas negras ----------
  const OFF = 1, R = [B[0] - OFF, B[1] - OFF, B[2] + OFF, B[3] + OFF];
  const orden = [...grupos.entries()].sort((a, b) => Number(b[1].some((h) => h.desague === 4)) - Number(a[1].some((h) => h.desague === 4)));
  const despues = []; // primero la tubería de 4" de todos los inodoros; los aparatos de 2" se le pegan después
  for (const [id, hs] of orden) {
    const ino = hs.filter((h) => h.desague === 4), cx = hs.reduce((s, h) => s + h.p[0], 0) / hs.length, cy = hs.reduce((s, h) => s + h.p[1], 0) / hs.length;
    const guia = ino[0] || [...hs].sort((a, b) => manh(a.p, [cx, cy]) - manh(b.p, [cx, cy]))[0];
    const lado = LADOS(R, 0).sort((a, b) => Math.abs(guia.p[1 - a.e] - a.v) - Math.abs(guia.p[1 - b.e] - b.v))[0];
    const k = lim(guia.p[lado.e], R[lado.e] + 1.2, R[lado.e + 2] - 1.2);
    let cj = cajas.filter((x) => x.lado.e === lado.e && x.lado.v === lado.v && Math.abs(x.p[lado.e] - k) < 2).sort((a, b) => Math.abs(a.p[lado.e] - k) - Math.abs(b.p[lado.e] - k))[0];
    if (!cj) { cj = { p: enLado(lado, k), lado, ambs: [], red4: [], red2: [] }; cajas.push(cj); }
    cj.ambs.push(id);
    const unir = (h, tipo) => {
      const red = tipo === 'negras4' ? cj.red4 : [...cj.red4, ...cj.red2];
      // el primero sale derecho a la pared y a la caja
      const { pts, s } = red.length ? ruta(h.p, red) : { pts: limpiar([h.p, enLado(lado, h.p[lado.e]), cj.p]) };
      // la unión va en yee a 45°, a favor de la corriente
      if (s && pts.length > 1) {
        const q = pts[pts.length - 1], a = pts[pts.length - 2], L = manh(a, q), S = manh(q, s.b), y = 0.2;
        const dir = [Math.sign(s.b[0] - s.a[0]), Math.sign(s.b[1] - s.a[1])], u = [Math.sign(q[0] - a[0]), Math.sign(q[1] - a[1])];
        if (L > y + 0.05 && S > y && Math.abs(dir[0]) !== Math.abs(u[0])) pts.splice(pts.length - 1, 1, [q[0] - u[0] * y, q[1] - u[1] * y], [q[0] + dir[0] * y, q[1] + dir[1] * y]);
      }
      if (pts.length < 2) return;
      (tipo === 'negras4' ? cj.red4 : cj.red2).push(...tramos(pts).filter((t) => t.a[0] === t.b[0] || t.a[1] === t.b[1] || Math.abs(t.a[0] - t.b[0]) < 1e-6 || Math.abs(t.a[1] - t.b[1]) < 1e-6));
      tuberias.push({ tipo, pts, amb: id });
    };
    for (const h of ino) { unir(h, 'negras4'); ventilas.push({ p: h.p, amb: id }); }
    const resto = hs.filter((h) => h.desague !== 4);
    despues.push(() => { while (resto.length) { // primero el más cercano a lo ya trazado
      const red = [...cj.red4, ...cj.red2], d = (h) => (red.length ? cercano(red, h.p).d : manh(h.p, cj.p));
      resto.sort((a, b) => d(a) - d(b)); unir(resto.shift(), 'negras2');
    } });
  }
  for (const f of despues) f();
  // Colector alrededor de la casa: cada caja sale por el lado más corto, y hay caja en cada esquina y cada 14 m
  const an = R[2] - R[0], al = R[3] - R[1], PER = 2 * (an + al);
  const aRing = (p) => (Math.abs(p[1] - R[1]) < 1e-6 ? p[0] - R[0] : Math.abs(p[0] - R[2]) < 1e-6 ? an + p[1] - R[1] : Math.abs(p[1] - R[3]) < 1e-6 ? an + al + R[2] - p[0] : 2 * an + al + R[3] - p[1]);
  const deRing = (s0) => { const s = ((s0 % PER) + PER) % PER; return s <= an ? [R[0] + s, R[1]] : s <= an + al ? [R[2], R[1] + s - an] : s <= 2 * an + al ? [R[2] - (s - an - al), R[3]] : [R[0], R[3] - (s - 2 * an - al)]; };
  const esq = [0, an, an + al, 2 * an + al], finales = fosa ? [esq[0], esq[1]] : [esq[3], esq[2]]; // fosa atrás, red pública al frente
  const mod = (x) => ((x % PER) + PER) % PER;
  const plan = finales.map((f) => {
    const lados = [[], []];
    for (const cj of cajas) { const d = mod(f - aRing(cj.p)); lados[d <= PER / 2 ? 0 : 1].push({ cj, d: Math.min(d, PER - d) }); }
    return { f, lados, L: lados.reduce((s, l) => s + Math.max(0, ...l.map((x) => x.d)), 0) };
  }).sort((a, b) => a.L - b.L)[0];
  const final = { p: deRing(plan.f), final: true, prof: 0.35 }, puestas = [];
  plan.lados.forEach((l, i) => {
    if (!l.length) return;
    const sg = i ? 1 : -1, max = Math.max(...l.map((x) => x.d)), nodos = l.map((x) => ({ d: x.d, cj: x.cj }));
    for (const e of esq) { const d = mod(i ? e - plan.f : plan.f - e); if (d > 0.01 && d < max && !nodos.some((x) => Math.abs(x.d - d) < 0.01)) nodos.push({ d, cj: { p: deRing(e), esquina: true } }); }
    nodos.sort((a, b) => b.d - a.d); nodos.push({ d: 0, cj: final });
    for (let k = 0; k < nodos.length - 1; k++) {
      const a = nodos[k], b = nodos[k + 1], L = a.d - b.d;
      if (L > 14) nodos.splice(k + 1, 0, { d: a.d - L / Math.ceil(L / 14), cj: { p: deRing(plan.f + sg * (a.d - L / Math.ceil(L / 14))), intermedia: true } });
      const s = nodos[k + 1];
      a.cj.prof = Math.max(a.cj.prof || 0, 0.35); s.cj.prof = Math.max(s.cj.prof || 0, 0.35, a.cj.prof + (a.d - s.d) * 0.02); // baja 2 %
      tuberias.push({ tipo: 'negras4', colector: true, pts: [a.cj.p, s.cj.p] });
      puestas.push(a.cj);
    }
  });
  puestas.push(final);
  puestas.forEach((x, i) => { x.n = x.final ? 'CR-F' : `CR-${i + 1}`; });

  // ---------- Agua potable ----------
  const negras = tuberias.flatMap((t) => tramos(t.pts));
  const probar = (derecha) => {
    const x = derecha ? B[2] + 0.35 : B[0] - 0.35, medidor = [x, B[3] + 0.6], red = [], out = [], llaves = [];
    const ys = hidro.map((h) => h.p[1]), arriba = Math.min(...ys) - 0.5, tronco = { a: medidor, b: [x, Math.min(arriba, medidor[1] - 0.6)] };
    red.push(tronco);
    const usados = [];
    const listo = (pts, amb) => { if (pts.length > 1) out.push({ tipo: 'agua', pts, amb }); };
    // cada cuarto con varios aparatos lleva su ramal pegado a la pared que menos tubo pide
    const pend = [...grupos.entries()].map(([id, hs]) => {
      if (hs.length === 1) return { id, hs, puntas: [hs[0].p], red: [], pts: [] };
      const a = ambientes.find((q) => q.id === id), r = a ? [m(a.rect.x0), m(a.rect.y0), m(a.rect.x1), m(a.rect.y1)] : [Math.min(...hs.map((h) => h.p[0])), Math.min(...hs.map((h) => h.p[1])), Math.max(...hs.map((h) => h.p[0])), Math.max(...hs.map((h) => h.p[1]))];
      const l = LADOS(r, a ? -0.12 : 0).map((s) => {
        const ks = hs.map((h) => h.p[s.e]), a0 = Math.min(...ks), a1 = Math.max(...ks);
        const lejos = Math.min(...[a0, a1].map((q) => Math.abs(enLado(s, q)[0] - x)));
        return { s, a0, a1, c: hs.reduce((t, h) => t + Math.abs(h.p[1 - s.e] - s.v), 0) + (a1 - a0) + lejos };
      }).sort((u, v) => u.c - v.c)[0];
      const ramal = [enLado(l.s, l.a0), enLado(l.s, l.a1)], suya = tramos(ramal), pts = suya.length ? [ramal] : [], base = suya.length ? suya : [{ a: ramal[0], b: ramal[0] }];
      for (const h of [...hs].sort((u, v) => Math.abs(u.p[1 - l.s.e] - l.s.v) - Math.abs(v.p[1 - l.s.e] - l.s.v))) { const t = ruta(h.p, base); if (t.pts.length > 1) { pts.push(t.pts); base.push(...tramos(t.pts)); } }
      return { id, hs, puntas: ramal, red: base, pts };
    });
    while (pend.length) {
      const d = (g) => Math.min(...g.puntas.map((p) => cercano(red, p).d));
      pend.sort((u, v) => d(u) - d(v));
      const g = pend.shift(), otros = [...red, ...negras];
      // se conecta por el punto del ramal que dé el recorrido más corto sin ir encima de otro tubo
      const [a0, a1 = a0] = g.puntas, n = Math.max(1, Math.round(manh(a0, a1) / 0.25)), r = Array.from({ length: n + 1 }, (_, i) => ruta([a0[0] + (a1[0] - a0[0]) * i / n, a0[1] + (a1[1] - a0[1]) * i / n], red, otros)).sort((u, v) => u.c - v.c)[0];
      if (r.s === tronco) usados.push(r.q[1]);
      listo(r.pts, g.id); red.push(...tramos(r.pts)); for (const q of g.pts) listo(q, g.id); red.push(...g.red);
      if (r.pts.length > 1 && !g.id.startsWith('ext')) { // llave del cuarto, al entrar
        const [a, b] = r.pts, L = manh(a, b), t = Math.min(0.35, L / 2); llaves.push({ p: [a[0] + (b[0] - a[0]) / (L || 1) * t, a[1] + (b[1] - a[1]) / (L || 1) * t], amb: g.id });
      }
    }
    const fin = [x, Math.min(...usados, medidor[1] - 0.6)], principal = [medidor, fin];
    llaves.unshift({ p: [x, medidor[1] - 0.45], general: true });
    const agua12 = out.reduce((s, t) => s + largo(t.pts), 0), agua34 = largo(principal);
    const cruce = tuberias.filter((t) => t.colector).reduce((s, t) => s + pegado(t.pts.map(([px, py]) => [px + (derecha ? -0.65 : 0.65), py]), [{ a: medidor, b: fin }]), 0);
    return { medidor, llaves, tuberias: [{ tipo: 'agua34', pts: principal }, ...out], agua12, agua34, puntaje: agua12 + agua34 + cruce * 0.4 };
  };
  const mejor = [probar(false), probar(true)].sort((a, b) => a.puntaje - b.puntaje)[0];
  const sumaDe = (t) => tuberias.filter((x) => x.tipo === t).reduce((s, x) => s + largo(x.pts), 0);
  return {
    medidor: mejor.medidor, llaves: mejor.llaves, ventilas, agua12: mejor.agua12, agua34: mejor.agua34, des2: sumaDe('negras2'), des4: sumaDe('negras4'),
    tuberias: [...mejor.tuberias, ...tuberias], cajas: puestas.map(({ p, n, prof, final: f, esquina, intermedia, ambs }) => ({ p, n, prof, ...(f ? { final: true } : {}), ...(esquina ? { esquina } : {}), ...(intermedia ? { intermedia } : {}), amb: ambs?.[0] })),
  };
}
