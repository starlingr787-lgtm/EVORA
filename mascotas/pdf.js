// Historial en PDF para el veterinario.
import { TIPOS, titulo, detalle, edad, fechaCorta, hoyISO, proximos } from './logica.js';

// Las fuentes estándar del PDF solo cubren el alfabeto latino (no emojis).
const limpio = (s) => String(s ?? '')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
  .replace(/[^\n\x20-\x7e\xa0-\xff]/g, '')
  .trim();

export function crearPDF(mascota, registros) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 16, ANCHO = 210 - M * 2, FONDO = 280;
  let y = M + 4;

  const salto = (alto) => {
    if (y + alto <= FONDO) return false;
    doc.addPage();
    y = M + 4;
    return true;
  };
  const texto = (t, { x = M, tam = 10.5, negrita = false, color = 30, ancho = ANCHO, interlinea = 5 } = {}) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal').setFontSize(tam).setTextColor(color);
    for (const linea of doc.splitTextToSize(limpio(t), ancho)) {
      salto(interlinea);
      doc.text(linea, x, y);
      y += interlinea;
    }
  };

  let anchoCab = ANCHO;
  if (mascota.foto) {
    try {
      const p = doc.getImageProperties(mascota.foto);
      const k = 32 / Math.max(p.width, p.height);
      doc.addImage(mascota.foto, 'JPEG', 210 - M - p.width * k, M, p.width * k, p.height * k);
      anchoCab -= 38;
    } catch { /* sin foto si no se puede leer */ }
  }
  texto(`Historial de salud de ${mascota.nombre}`, { tam: 18, negrita: true, ancho: anchoCab, interlinea: 8 });
  y += 1;
  texto(`Especie: ${mascota.especie}`, { ancho: anchoCab });
  if (mascota.nacimiento) texto(`Nacimiento: ${fechaCorta(mascota.nacimiento)} (${edad(mascota.nacimiento)})`, { ancho: anchoCab });
  const pesos = registros.filter((r) => r.tipo === 'peso').sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (pesos.length) texto(`Último peso: ${titulo(pesos.at(-1))} (${fechaCorta(pesos.at(-1).fecha)})`, { ancho: anchoCab });
  texto(`Generado el ${fechaCorta(hoyISO())}`, { color: 110, ancho: anchoCab });
  y = Math.max(y, M + 36);

  const seccion = (nombre) => {
    salto(20);
    y += 4;
    texto(nombre, { tam: 13, negrita: true, color: 20, interlinea: 3 });
    doc.setDrawColor(200).line(M, y, 210 - M, y);
    y += 6;
  };
  const fila = (cabeza, cuerpo, sub) => {
    salto(sub ? 11 : 6);
    const y0 = y;
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90).text(limpio(cabeza), M, y0);
    texto(cuerpo, { x: M + 32, ancho: ANCHO - 32, negrita: true });
    if (sub) texto(sub, { x: M + 32, ancho: ANCHO - 32, color: 90, tam: 9.5, interlinea: 4.5 });
    y += 2;
  };

  const pendientes = proximos(registros);
  if (pendientes.length) {
    seccion('Pendiente');
    for (const { registro: r, para } of pendientes) {
      const t = titulo(r);
      const nombre = TIPOS[r.tipo].nombre;
      fila(fechaCorta(para), t.startsWith(nombre) ? t : `${nombre}: ${t}`);
    }
  }

  for (const tipo of ['vacuna', 'desparasitacion', 'medicina', 'cita', 'peso']) {
    const lista = registros.filter((r) => r.tipo === tipo).sort((a, b) => b.fecha.localeCompare(a.fecha));
    if (!lista.length) continue;
    seccion(TIPOS[tipo].plural);
    for (const r of lista) fila(fechaCorta(r.fecha), titulo(r), detalle(r));
  }
  if (!registros.length) { y += 6; texto('Todavía no hay registros.'); }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i).setFontSize(8).setTextColor(130);
    doc.text(`Huellas · ${limpio(mascota.nombre)} · Página ${i} de ${paginas}`, M, 290);
  }
  const base = limpio(mascota.nombre).normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mascota';
  return { doc, nombre: `historial-${base}-${hoyISO()}.pdf` };
}
