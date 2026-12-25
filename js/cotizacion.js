// Cotización para el cliente en PDF: portada con imagen 3D, plano, desglose por rubros y forma de pago.
import { infoSistema } from './sistemas.js';
const PW = 215.9, PH = 279.4, M = 16; // carta vertical
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const cs = (n) => 'C$ ' + Math.round(n).toLocaleString('es');
const us = (n) => 'US$ ' + Math.round(n).toLocaleString('es');
const limpiar = (t) => String(t).replace(/²/g, '2').replace(/³/g, '3').replace(/[–—−]/g, '-');

export function cotizacionPDF({ proy, empresa = {}, pres, cant, amb, crono, img3d, imgPlano, numero }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const t0 = doc.text.bind(doc); doc.text = (t, ...a) => t0(Array.isArray(t) ? t.map(limpiar) : limpiar(t), ...a);
  const azul = [37, 99, 235], oscuro = [15, 23, 42], gris = [100, 116, 139];
  const cfg = proy.config;
  const hoy = new Date();
  const validez = Number(empresa.validez) || 15;
  const vence = new Date(hoy.getTime() + validez * 864e5);
  const fecha = (d) => d.toLocaleDateString('es', { day: '2-digit', month: 'long', year: 'numeric' });

  const encabezado = () => {
    doc.setFillColor(...oscuro); doc.rect(0, 0, PW, 30, 'F');
    let x = M;
    if (empresa.logo) { try { const p = doc.getImageProperties(empresa.logo); const h = 18, w = Math.min(50, (p.width / p.height) * h); doc.setFillColor(255, 255, 255); doc.roundedRect(x - 2, 6, w + 4, h + 2, 2, 2, 'F'); doc.addImage(empresa.logo, x, 7, w, h); x += w + 8; } catch { /* logo inválido */ } }
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text(empresa.nombre || 'Cotización de vivienda prefabricada', x, 15);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(203, 213, 225);
    doc.text([empresa.telefono, empresa.correo, empresa.direccion].filter(Boolean).join('   ·   ') || infoSistema(cfg).descripcion, x, 22);
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text(`COTIZACIÓN N.º ${numero}`, PW - M, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(fecha(hoy), PW - M, 20, { align: 'right' });
  };
  const pie = (n) => {
    doc.setDrawColor(226, 232, 240); doc.line(M, PH - 14, PW - M, PH - 14);
    doc.setFontSize(7.5); doc.setTextColor(...gris);
    doc.text(`Cotización válida hasta el ${fecha(vence)}. Precios en córdobas; tipo de cambio C$ ${cfg.tipoCambio} por US$.`, M, PH - 9);
    doc.text(`Página ${n}`, PW - M, PH - 9, { align: 'right' });
  };

  // ---- Página 1 ----
  encabezado();
  let y = 42;
  doc.setTextColor(...oscuro); doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
  doc.text(proy.nombre, M, y); y += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...gris);
  doc.text([cfg.cliente ? `Cliente: ${cfg.cliente}` : null, cfg.direccion ? `Obra: ${cfg.direccion}` : null].filter(Boolean).join('    ') || infoSistema(cfg).descripcion, M, y); y += 6;
  if (img3d) { const w = PW - 2 * M, h = w * 0.52; doc.addImage(img3d, 'JPEG', M, y, w, h); y += h + 6; }
  // datos clave
  const d = cant.datos, caja = d.caja;
  const cuartos = amb.ambientes.filter((a) => !a.auto);
  const nHab = cuartos.filter((a) => a.tipo === 'habitacion').length, nBan = cuartos.filter((a) => a.tipo === 'bano').length;
  const datos = [
    ['Área de vivienda', `${d.areaInterior.toFixed(1)} m²`], ['Medidas', caja ? `${caja.ancho.toFixed(2)} × ${caja.fondo.toFixed(2)} m` : '—'],
    ['Habitaciones', String(nHab)], ['Baños', String(nBan)],
    ...(d.areaTerr ? [['Terraza / porche', `${d.areaTerr.toFixed(1)} m²`]] : []),
    ['Duración estimada', crono ? `${crono.semanas} semanas` : '—'],
  ];
  const cw = (PW - 2 * M) / 3;
  datos.forEach(([k, v], i) => {
    const cx = M + (i % 3) * cw, cy = y + Math.floor(i / 3) * 15;
    doc.setFillColor(241, 245, 249); doc.roundedRect(cx, cy, cw - 3, 12.5, 2, 2, 'F');
    doc.setFontSize(7.5); doc.setTextColor(...gris); doc.text(k, cx + 3, cy + 4.5);
    doc.setFontSize(11.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...oscuro); doc.text(v, cx + 3, cy + 10); doc.setFont('helvetica', 'normal');
  });
  y += Math.ceil(datos.length / 3) * 15 + 4;
  // total destacado
  doc.setFillColor(...azul); doc.roundedRect(M, y, PW - 2 * M, 22, 3, 3, 'F');
  doc.setTextColor(255, 255, 255); doc.setFontSize(9); doc.text('INVERSIÓN TOTAL ESTIMADA', M + 6, y + 8);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text(cs(pres.total), M + 6, y + 17);
  doc.setFontSize(12); doc.text(us(pres.usd), PW - M - 6, y + 17, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(`${us(pres.usd / Math.max(1, d.areaInterior))} por m²`, PW - M - 6, y + 8, { align: 'right' });
  pie(1);

  // ---- Página 2: plano y desglose ----
  doc.addPage(); encabezado(); y = 40;
  doc.setTextColor(...oscuro); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Distribución', M, y); y += 4;
  if (imgPlano) { const p = doc.getImageProperties(imgPlano); const w = PW - 2 * M, h = Math.min(80, (p.height / p.width) * w); const ww = (p.width / p.height) * h; doc.addImage(imgPlano, 'JPEG', M + (w - ww) / 2, y, ww, h); y += h + 6; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Desglose por rubro', M, y); y += 6;
  const rubros = [...Object.entries(pres.cats).map(([k, g]) => [k, g.total]), ['Imprevistos', pres.imprevistos], ['Administración y utilidad', pres.utilidad || 0]].filter(([, v]) => v > 0);
  // en la misma página deben caber todos los rubros, la forma de pago y las firmas
  const paso = Math.min(7, Math.max(4.6, (PH - y - 92) / rubros.length));
  doc.setFontSize(paso < 6 ? 8.5 : 9.5);
  for (const [k, v] of rubros) {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...oscuro); doc.text(k, M + 2, y);
    doc.text(`${cs(v)}   ${us(v / cfg.tipoCambio)}`, PW - M - 2, y, { align: 'right' });
    const frac = v / pres.total; doc.setFillColor(219, 234, 254); doc.rect(M + 55, y - 3, (PW - 2 * M - 125) * frac, 3.2, 'F');
    doc.setTextColor(...gris); doc.text(`${(frac * 100).toFixed(0)} %`, M + 58 + (PW - 2 * M - 125) * frac, y);
    doc.setDrawColor(226, 232, 240); doc.line(M, y + paso * 0.31, PW - M, y + paso * 0.31); y += paso;
  }
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...oscuro); doc.setFontSize(11); doc.text('TOTAL', M + 2, y + 1); doc.text(cs(pres.total), PW - M - 2, y + 1, { align: 'right' }); y += 10;
  // forma de pago
  doc.setFontSize(13); doc.text('Forma de pago sugerida', M, y); y += 6;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
  const pagos = [['Anticipo al firmar (compra de materiales de estructura)', 0.4], ['Al terminar paredes y techo', 0.35], ['Al terminar instalaciones y piso', 0.15], ['Contra entrega', 0.1]];
  for (const [k, p] of pagos) { doc.text(`${(p * 100).toFixed(0)} %  —  ${k}`, M + 2, y); doc.text(cs(pres.total * p), PW - M - 2, y, { align: 'right' }); y += 6; }
  y += 4;
  doc.setFontSize(8); doc.setTextColor(...gris);
  const notas = doc.splitTextToSize(`Casa llave en mano. Incluye materiales y mano de obra de: ${Object.keys(pres.cats).join(', ').toLowerCase()}. No incluye: terreno${pres.cats['Repello y fino'] ? '' : ', repello'}${pres.cats['Cielo raso'] ? '' : ', cielo raso'}, muebles sueltos ni electrodomésticos. Las cantidades son estimadas y se confirman con el plano final firmado por el profesional responsable.`, PW - 2 * M);
  doc.text(notas, M, y); y += notas.length * 3.6 + 12;
  doc.setDrawColor(148, 163, 184);
  doc.line(M, y + 10, M + 70, y + 10); doc.line(PW - M - 70, y + 10, PW - M, y + 10);
  doc.setTextColor(...oscuro); doc.setFontSize(8.5);
  doc.text(empresa.nombre || 'Constructor', M, y + 15); doc.text(cfg.cliente || 'Cliente', PW - M - 70, y + 15);
  pie(2);
  return doc.output('blob');
}

// Convierte un SVG en imagen JPEG (para meterla en el PDF)
export function svgAPng(svg, ancho = 1600) {
  return new Promise((ok, mal) => {
    const vb = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const alto = Math.round(ancho * vb[3] / vb[2]);
    const conTam = svg.replace('<svg ', `<svg width="${ancho}" height="${alto}" `);
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = ancho; c.height = alto; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, ancho, alto); x.drawImage(img, 0, 0); ok(c.toDataURL('image/jpeg', 0.9)); };
    img.onerror = mal;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(conTam);
  });
}
