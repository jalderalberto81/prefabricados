// Cronograma de obra (días hábiles, lunes a sábado) y flujo de pagos semanal.
// Rendimientos aproximados por trabajador y día; ajusta la cuadrilla en Ajustes.

export function calcularCronograma(proy, res, inst, cant, pres) {
  const cfg = proy.config;
  const n = Math.max(2, Number(cfg.cuadrilla) || 4);
  const d = cant.datos;
  const dias = (x) => Math.max(1, Math.ceil(x));
  const r = inst.resumen || {};
  const puntosElec = (r.luces || 0) + (r.tomas || 0) + (r.gfci || 0) + (r.apagadores || 0);
  const losetas = res.totalLosetas, cols = res.columnas.length + (d.postesT || 0);
  const areaTecho = (d.cubierta?.area || d.techo?.area || 0) + (d.terr || []).reduce((a, t) => a + t.techo.area, 0);
  const sec = (...cs) => cs.reduce((t, c) => t + (pres.cats[c]?.total || 0), 0);
  const excav = pres.filasMO.find((f) => f.id === 'mo_excavacion')?.total || 0;
  // cada etapa: nombre, días, depende de (índice), solape (días antes de terminar la anterior), costo
  const colado = cfg.sistema === 'colado', dPiso = dias((d.areaInterior + (d.areaTerr || 0)) / (9 * n)); // en concreto colado la losa de piso se cuela con el cimiento, antes de las paredes
  const etapas = [
    { id: 'prel', nombre: 'Permisos, limpieza, trazo y niveles', dias: 2, color: '#64748b', costo: sec('Preliminares y trámites') },
    { id: 'exc', nombre: 'Excavación', dias: dias(d.exc / (1.2 * n)), color: '#a16207', costo: excav },
    { id: 'fund', nombre: colado ? 'Cimiento y losa de piso' : 'Cimiento', dias: dias(d.volFund / (0.6 * n)) + 3 + (colado ? dPiso : 0), color: '#78716c', costo: sec('Fundaciones') - excav + (colado ? sec('Contrapiso de concreto') : 0) },
    { id: 'mont', ...(cfg.sistema === 'bloque' ? { nombre: 'Paredes de bloque, columnas y vigas', dias: dias(d.m2Pared / 2 / (3 * n)) + 4 } : cfg.sistema === 'colado' ? { nombre: 'Hierro, formaleta y colado de paredes', dias: dias(d.m2Pared / 2 / (8 * n)) + 3 } : { nombre: 'Montaje de columnas y losetas', dias: dias(cols / (2.5 * n) + losetas / (18 * n)) }), color: '#2563eb', costo: sec('Paredes') },
    { id: 'hidro', nombre: 'Tuberías hidrosanitarias', dias: dias(((r.agua || 0) + (r.des2 || 0) + (r.des4 || 0)) / (12 * n) + (r.cajas || 0) * 0.5), color: '#0891b2', costo: sec('Agua y drenaje'), solape: 'mont' },
    { id: 'techo', nombre: 'Estructura de techo y zinc', dias: dias(areaTecho / (7 * n)), color: '#b91c1c', costo: sec('Techo', 'Viga corona y realce') },
    { id: 'elec', nombre: 'Instalación eléctrica', dias: dias(puntosElec / (4 * n) + 1), color: '#ca8a04', costo: sec('Electricidad'), solape: 'techo' },
    ...(sec('Repello y fino') ? [{ id: 'repello', nombre: 'Repello y fino', dias: dias(d.m2Pared / ((cfg.sistema === 'colado' ? 30 : 12) * n)), color: '#92400e', costo: sec('Repello y fino'), solape: 'elec' }] : []),
    ...(colado ? [] : [{ id: 'piso', nombre: 'Piso de concreto', dias: dPiso + 2, color: '#57534e', costo: sec('Contrapiso de concreto') }]),
    { id: 'puertas', nombre: 'Puertas y ventanas', dias: dias(((d.pInt || 0) + (d.pExt || 0)) / 3 + (d.m2Ven || 0) / 8), color: '#7c3aed', costo: sec('Puertas y ventanas') },
    { id: 'acab', nombre: 'Cerámica, cielo, pintura, baños y cocina', dias: dias((Number(cfg.ceramica) ? d.areaInterior / (5 * n) : 0) + d.m2Pared / (30 * n) + (inst.hidro?.length || 0) * 0.3), color: '#16a34a', costo: sec('Piso cerámico', 'Pintura', 'Baños', 'Cocina y lavado', 'Cielo raso') },
    ...(sec('Exteriores') ? [{ id: 'ext', nombre: 'Muro perimetral, portón y exteriores', dias: dias(sec('Exteriores') / 25000 / n * 4) + 2, color: '#65a30d', costo: sec('Exteriores'), solape: colado ? 'puertas' : 'piso' }] : []),
    { id: 'entrega', nombre: 'Limpieza final y entrega', dias: 1, color: '#0f172a', costo: sec('Entrega') },
  ];
  // Fechas (en días hábiles desde el inicio)
  let fin = 0; const porId = {};
  for (const e of etapas) {
    let ini = fin;
    if (e.solape && porId[e.solape]) ini = Math.max(porId[e.solape].ini + Math.ceil(porId[e.solape].dias / 2), 0);
    e.ini = ini; e.fin = ini + e.dias;
    fin = Math.max(fin, e.fin);
    porId[e.id] = e;
  }
  const totalDias = Math.max(...etapas.map((e) => e.fin));
  // imprevistos repartidos
  const sumaCostos = etapas.reduce((a, e) => a + e.costo, 0) || 1;
  for (const e of etapas) e.costo = (e.costo / sumaCostos) * pres.total;
  // fechas reales (saltando domingos)
  const inicio = cfg.fechaInicio ? new Date(cfg.fechaInicio + 'T08:00:00') : new Date();
  const fechaHabil = (k) => { const f = new Date(inicio); let c = 0; while (f.getDay() === 0) f.setDate(f.getDate() + 1); while (c < k) { f.setDate(f.getDate() + 1); if (f.getDay() !== 0) c++; } return f; };
  for (const e of etapas) { e.desde = fechaHabil(e.ini); e.hasta = fechaHabil(Math.max(e.ini, e.fin - 1)); }
  // flujo semanal (6 días hábiles por semana)
  const semanas = Math.ceil(totalDias / 6);
  const flujo = Array.from({ length: semanas }, (_, i) => ({ semana: i + 1, desde: fechaHabil(i * 6), monto: 0 }));
  for (const e of etapas) for (let k = e.ini; k < e.fin; k++) flujo[Math.floor(k / 6)].monto += e.costo / e.dias;
  let acum = 0; for (const f of flujo) { acum += f.monto; f.acumulado = acum; }
  return { etapas, totalDias, semanas, flujo, inicio, finFecha: fechaHabil(totalDias - 1), cuadrilla: n };
}
