// Cálculos sin interfaz: fechas, edades y "lo próximo que toca".
const dos = (n) => String(n).padStart(2, '0');

export const aISO = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const hoyISO = (ahora = new Date()) => aISO(ahora);

// 'AAAA-MM-DD' o 'AAAA-MM-DDTHH:MM' en hora local (new Date('AAAA-MM-DD') sería UTC).
export function fecha(iso) {
  const [f, h = '00:00'] = iso.split('T');
  const [a, m, d] = f.split('-').map(Number);
  const [hh, mm] = h.split(':').map(Number);
  return new Date(a, m - 1, d, hh, mm);
}

export function diasHasta(iso, ahora = new Date()) {
  const a = fecha(iso.slice(0, 10));
  const b = fecha(hoyISO(ahora));
  return Math.round((a - b) / 86400000);
}

// Suma meses sin desbordar: 31 ene + 1 mes = 28/29 feb.
export function sumarMeses(iso, meses) {
  const d = fecha(iso);
  const dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + meses);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return aISO(d);
}

export const fechaCorta = (iso) =>
  fecha(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export function cuando(iso, ahora = new Date()) {
  const n = diasHasta(iso, ahora);
  const hora = iso.includes('T') ? ` · ${iso.slice(11)}` : '';
  if (n === 0) return `Hoy${hora}`;
  if (n === 1) return `Mañana${hora}`;
  if (n === -1) return `Ayer${hora}`;
  if (n < 0) return `Hace ${-n} días`;
  if (n <= 30) return `En ${n} días${hora}`;
  return fechaCorta(iso) + hora;
}

export function edad(nacimiento, ahora = new Date()) {
  if (!nacimiento) return '';
  const n = fecha(nacimiento);
  let meses = (ahora.getFullYear() - n.getFullYear()) * 12 + ahora.getMonth() - n.getMonth();
  if (ahora.getDate() < n.getDate()) meses--;
  if (meses < 1) {
    const d = Math.max(0, -diasHasta(nacimiento, ahora));
    return d === 1 ? '1 día' : `${d} días`;
  }
  if (meses < 12) return meses === 1 ? '1 mes' : `${meses} meses`;
  const anios = Math.floor(meses / 12);
  return anios === 1 ? '1 año' : `${anios} años`;
}

// --- Medicinas ---
export const FRECUENCIAS = [
  [8, 'Cada 8 horas'], [12, 'Cada 12 horas'], [24, 'Cada día'],
  [48, 'Cada 2 días'], [168, 'Cada semana'], [720, 'Cada 30 días'], [0, 'Una sola vez']
];
export const textoFrecuencia = (h) => FRECUENCIAS.find(([v]) => v === h)?.[1] ?? `Cada ${h} horas`;

// Toma siguiente a `actual`, o null si el tratamiento terminó.
export function siguienteToma(actual, cadaHoras, fin) {
  if (!cadaHoras) return null;
  const d = fecha(actual);
  if (cadaHoras % 24 === 0) d.setDate(d.getDate() + cadaHoras / 24); // conserva la hora con cambios de horario
  else d.setHours(d.getHours() + cadaHoras);
  const iso = `${aISO(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
  return fin && iso.slice(0, 10) > fin ? null : iso;
}

// --- Lo próximo ---
const clave = (t) => (t || '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

// ¿Hay una aplicación posterior que sustituye a este registro?
function sustituido(r, registros) {
  return registros.some((o) => {
    if (o === r || o.id === r.id || o.petId !== r.petId || o.tipo !== r.tipo) return false;
    const mismo = r.tipo === 'vacuna'
      ? clave(o.titulo) === clave(r.titulo)
      : o.clase === r.clase || o.clase === 'Interna y externa';
    if (!mismo) return false;
    return o.fecha > r.fecha || (o.fecha === r.fecha && o.creado > r.creado);
  });
}

export function proximos(registros) {
  const lista = [];
  for (const r of registros) {
    let para = null;
    if ((r.tipo === 'vacuna' || r.tipo === 'desparasitacion') && r.proxima && !sustituido(r, registros)) para = r.proxima;
    else if (r.tipo === 'cita' && !r.hecha) para = r.hora ? `${r.fecha}T${r.hora}` : r.fecha;
    else if (r.tipo === 'medicina' && r.siguiente) para = r.siguiente;
    if (para) lista.push({ registro: r, para });
  }
  return lista.sort((a, b) => a.para.localeCompare(b.para));
}

export const TIPOS = {
  vacuna: { nombre: 'Vacuna', plural: 'Vacunas', icono: '💉' },
  desparasitacion: { nombre: 'Desparasitación', plural: 'Desparasitación', icono: '🛡️' },
  peso: { nombre: 'Peso', plural: 'Peso', icono: '⚖️' },
  cita: { nombre: 'Cita', plural: 'Citas', icono: '🩺' },
  medicina: { nombre: 'Medicina', plural: 'Medicinas', icono: '💊' }
};

export const numero = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

export function titulo(r) {
  if (r.tipo === 'peso') return `${numero(r.kg)} kg`;
  if (r.tipo === 'desparasitacion') return r.titulo ? `${r.titulo} (${r.clase.toLowerCase()})` : `Desparasitación ${r.clase.toLowerCase()}`;
  return r.titulo;
}

export function detalle(r) {
  const p = [];
  if (r.tipo === 'vacuna' || r.tipo === 'desparasitacion') {
    if (r.proxima) p.push(`Próxima: ${fechaCorta(r.proxima)}`);
  }
  if (r.tipo === 'cita') {
    if (r.hora) p.push(r.hora);
    if (r.lugar) p.push(r.lugar);
    if (r.hecha) p.push('Hecha');
  }
  if (r.tipo === 'medicina') {
    if (r.dosis) p.push(r.dosis);
    p.push(textoFrecuencia(r.cada));
    if (r.fin) p.push(`Hasta ${fechaCorta(r.fin)}`);
    const n = r.tomas?.length || 0;
    if (n) p.push(n === 1 ? '1 toma registrada' : `${n} tomas registradas`);
    if (!r.siguiente) p.push('Terminado');
  }
  if (r.notas) p.push(r.notas);
  return p.join(' · ');
}
