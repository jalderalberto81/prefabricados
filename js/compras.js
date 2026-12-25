// Lista de compras agrupada por proveedor, texto para WhatsApp y PDF de pedidos.
// El proveedor sale de la categoría del material; el usuario puede cambiarlo por material (proy.compras.proveedor).

export const PROVEEDORES = {
  concretera: { nombre: 'Concretera Total', wa: '50588515019', nota: 'Columnas, losetas y flete' },
  cementera: { nombre: 'Cementera (premezclado)', nota: 'Concreto en camión mezclador y bomba' },
  ferreteria: { nombre: 'Ferretería y materiales', nota: 'Cemento, arena, hierro, techo y acabados' },
  electrico: { nombre: 'Materiales eléctricos', nota: 'Cable, cajas, breakers y lámparas' },
  fontaneria: { nombre: 'Fontanería', nota: 'Tubería PVC, aparatos y accesorios' },
  carpinteria: { nombre: 'Puertas y ventanas', nota: 'Carpintería, aluminio y vidrio' },
  servicios: { nombre: 'Servicios y trámites', nota: 'No se compran en tienda' },
};

export function proveedorDe(f, proy) {
  const propio = proy.compras?.proveedor?.[f.id];
  if (propio && PROVEEDORES[propio]) return propio;
  if (/^(los_|columna|flete$)/.test(f.id)) return 'concretera';
  if (/^(premezclado|bomba)$/.test(f.id)) return 'cementera';
  if (f.cat === 'Electricidad') return 'electrico';
  if (/^(pvc|accesorios|llave_paso|tanque|cisterna|inodoro|lavamanos|ducha|bano_acc|lavatrastos|lavandero|lavadora)/.test(f.id)) return 'fontaneria';
  if (/^(puerta|ventana|porton|verja|marco|cerradura|gabinete|baranda)/.test(f.id)) return 'carpinteria';
  if (f.id === 'formaleta_alq') return 'servicios';
  if (f.cat === 'Preliminares y trámites' || f.cat === 'Entrega') return 'servicios';
  return 'ferreteria';
}

// Cantidades a pedir: se redondean hacia arriba a unidades enteras de compra
const redondear = (c, unidad) => (/^(m|ml|m²|m2|m³|m3)$/i.test(unidad || '') ? Math.ceil(c * 10) / 10 : Math.ceil(c - 1e-9));

export function listaCompras(pres, proy) {
  const grupos = {};
  // El mismo material se usa en varias secciones: en la compra va una sola vez, con el total
  const juntas = new Map();
  for (const f of pres.filas) {
    const j = juntas.get(f.id);
    if (j) { j.cant += f.cant; j.total += f.total; j.nombre = j.generico; } else juntas.set(f.id, { ...f });
  }
  for (const f of juntas.values()) {
    const k = proveedorDe(f, proy);
    (grupos[k] ||= { clave: k, ...PROVEEDORES[k], filas: [], total: 0 });
    const cant = redondear(f.cant, f.unidad);
    const comprado = !!proy.compras?.comprado?.[f.id];
    grupos[k].filas.push({ ...f, pedir: cant, comprado });
    grupos[k].total += f.total;
  }
  return Object.keys(PROVEEDORES).filter((k) => grupos[k]).map((k) => grupos[k]);
}

const n2 = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
export function textoWhatsApp(grupo, proy, conPrecio = false) {
  const pend = grupo.filas.filter((f) => !f.comprado);
  const l = [`*Pedido de materiales — ${proy.nombre}*`, `Proveedor: ${grupo.nombre}`];
  if (proy.config.direccion) l.push(`Entrega en: ${proy.config.direccion}`);
  l.push('');
  for (const f of pend) l.push(`• ${f.nombre}: *${n2(f.pedir)} ${f.unidad || ''}*${conPrecio && f.precio ? ` (C$ ${Math.round(f.total).toLocaleString('es')})` : ''}`);
  l.push('', 'Favor confirmar precio y disponibilidad. ¡Gracias!');
  return l.join('\n');
}
export function enlaceWhatsApp(grupo, proy) {
  return `https://wa.me/${grupo.wa || ''}?text=${encodeURIComponent(textoWhatsApp(grupo, proy))}`;
}

export function comprasPDF(grupos, proy) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const limpiar = (t) => String(t).replace(/²/g, '2').replace(/³/g, '3').replace(/[–—−]/g, '-');
  const t0 = doc.text.bind(doc); doc.text = (t, ...a) => t0(Array.isArray(t) ? t.map(limpiar) : limpiar(t), ...a);
  const W = 215.9, M = 16, H = 279.4;
  let y = 0, pagina = 0;
  const cab = () => {
    pagina++;
    doc.setFillColor(15, 23, 42); doc.rect(0, 0, W, 22, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Lista de compras por proveedor', M, 10);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(`${proy.nombre} · ${new Date().toLocaleDateString('es')}`, M, 16);
    doc.text(`Página ${pagina}`, W - M, 16, { align: 'right' });
    y = 32;
  };
  cab();
  for (const g of grupos) {
    if (g.clave === 'servicios') continue;
    if (y > H - 50) { doc.addPage(); cab(); }
    doc.setTextColor(37, 99, 235); doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.text(g.nombre, M, y);
    doc.setTextColor(100); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(g.nota || '', M, y + 4.5);
    y += 9;
    doc.setFillColor(241, 245, 249); doc.rect(M, y - 4, W - 2 * M, 6, 'F');
    doc.setTextColor(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
    doc.text('Material', M + 9, y); doc.text('Pedir', W - M - 62, y, { align: 'right' }); doc.text('Unidad', W - M - 48, y); doc.text('Estimado', W - M - 2, y, { align: 'right' });
    y += 6; doc.setFont('helvetica', 'normal');
    for (const f of g.filas) {
      if (y > H - 20) { doc.addPage(); cab(); }
      doc.setDrawColor(150); doc.rect(M + 1.5, y - 3, 3, 3); if (f.comprado) { doc.line(M + 1.5, y - 3, M + 4.5, y); doc.line(M + 4.5, y - 3, M + 1.5, y); }
      doc.setTextColor(f.comprado ? 150 : 30);
      doc.text(doc.splitTextToSize(f.nombre, 100)[0], M + 9, y); doc.text(n2(f.pedir), W - M - 62, y, { align: 'right' }); doc.text(f.unidad || '', W - M - 48, y);
      doc.text(f.precio ? 'C$ ' + Math.round(f.total).toLocaleString('es') : 'cotizar', W - M - 2, y, { align: 'right' });
      y += 5.2;
    }
    doc.setFont('helvetica', 'bold'); doc.setTextColor(30); doc.text(`Total estimado: C$ ${Math.round(g.total).toLocaleString('es')}`, W - M - 2, y + 1, { align: 'right' });
    doc.setFont('helvetica', 'normal'); y += 11;
  }
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text('Cantidades redondeadas hacia arriba a unidades de compra. Verifica precios con cada proveedor antes de pagar.', M, H - 10);
  return doc.output('blob');
}
