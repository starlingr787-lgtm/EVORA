import * as db from './db.js';
import {
  TIPOS, FRECUENCIAS, titulo, detalle, edad, cuando, diasHasta, fecha, fechaCorta,
  hoyISO, sumarMeses, siguienteToma, proximos, numero
} from './logica.js';
import { crearPDF } from './pdf.js';

const $ = (s, el = document) => el.querySelector(s);
const barra = $('#barra'), vista = $('#vista'), hoja = $('#hoja');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESPECIES = ['Perro', 'Gato', 'Conejo', 'Ave', 'Roedor', 'Reptil', 'Pez', 'Otro'];
const EMOJI = { Perro: '🐶', Gato: '🐱', Conejo: '🐰', Ave: '🐦', Roedor: '🐹', Reptil: '🦎', Pez: '🐠', Otro: '🐾' };
const id = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

let mascotas = [], registros = [];
let filtro = 'todo';
let cargado = false; // no pintar (ni redirigir) antes de leer los datos

async function cargar() {
  [mascotas, registros] = await Promise.all([db.todos('mascotas'), db.todos('registros')]);
  mascotas.sort((a, b) => a.creado - b.creado);
  cargado = true;
}

function avisar(msg) {
  const a = $('#aviso');
  a.textContent = msg;
  a.classList.add('visible');
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => a.classList.remove('visible'), 2600);
}

const avatar = (m, clase = '') => m.foto
  ? `<img class="avatar ${clase}" src="${esc(m.foto)}" alt="">`
  : `<span class="avatar ${clase}" aria-hidden="true">${EMOJI[m.especie] || '🐾'}</span>`;

// ---------- Pantallas ----------
function pintar() {
  if (!cargado) return;
  const ruta = location.hash.match(/^#\/mascota\/(.+)$/);
  const m = ruta && mascotas.find((x) => x.id === ruta[1]);
  if (ruta && !m) { location.replace('#/'); return; }
  if (m) pantallaMascota(m); else pantallaInicio();
}

function tarjetaPendiente({ registro: r, para }, conMascota) {
  const n = diasHasta(para);
  const estado = n < 0 || (para.includes('T') && fecha(para) < new Date()) ? 'atrasado' : n <= 7 ? 'pronto' : '';
  const m = mascotas.find((x) => x.id === r.petId);
  const boton = r.tipo === 'medicina' ? 'Dada' : 'Hecho';
  return `<li class="tarjeta pendiente ${estado}">
    <span class="icono" aria-hidden="true">${TIPOS[r.tipo].icono}</span>
    <button class="texto" data-accion="editar" data-id="${r.id}">
      <span class="cuando">${estado === 'atrasado' ? 'Atrasado · ' : ''}${esc(cuando(para))}</span>
      <strong>${esc(titulo(r))}</strong>
      <span class="sub">${conMascota ? esc(m.nombre) + ' · ' : ''}${TIPOS[r.tipo].nombre}</span>
    </button>
    <button class="boton suave" data-accion="hecho" data-id="${r.id}" aria-label="${boton}: ${esc(titulo(r))}">${boton}</button>
  </li>`;
}

function pantallaInicio() {
  document.title = 'Huellas · Salud de tus mascotas';
  barra.innerHTML = `<h1><img src="icons/icon-192.png" alt="" width="36" height="36"> Huellas</h1>`;
  if (!mascotas.length) {
    vista.innerHTML = `<section class="vacio">
      <p class="grande" aria-hidden="true">🐾</p>
      <h2>Añade tu primera mascota</h2>
      <p>Lleva sus vacunas, peso, citas y medicinas. Todo se guarda solo en este dispositivo.</p>
      <button class="boton principal" data-accion="nueva-mascota">+ Añadir mascota</button>
    </section>`;
    return;
  }
  const lista = proximos(registros);
  vista.innerHTML = `
    <section>
      <h2>Lo próximo</h2>
      ${lista.length
        ? `<ul class="lista">${lista.map((p) => tarjetaPendiente(p, true)).join('')}</ul>`
        : `<p class="tarjeta nada">No hay nada pendiente. Entra en una mascota para añadir vacunas, citas o medicinas.</p>`}
    </section>
    <section>
      <h2>Mis mascotas</h2>
      <ul class="lista">${mascotas.map((m) => `
        <li><a class="tarjeta mascota" href="#/mascota/${m.id}">
          ${avatar(m)}
          <span class="texto"><strong>${esc(m.nombre)}</strong>
          <span class="sub">${esc([m.especie, edad(m.nacimiento)].filter(Boolean).join(' · '))}</span></span>
          <span class="flecha" aria-hidden="true">›</span>
        </a></li>`).join('')}
      </ul>
      <button class="boton principal" data-accion="nueva-mascota">+ Añadir mascota</button>
    </section>`;
}

function pantallaMascota(m) {
  document.title = `${m.nombre} · Huellas`;
  barra.innerHTML = `<a class="volver" href="#/" aria-label="Volver al inicio">‹ Inicio</a>
    <button class="enlace" data-accion="editar-mascota" data-id="${m.id}">Editar</button>`;
  const suyos = registros.filter((r) => r.petId === m.id);
  const pend = proximos(suyos);
  const hist = suyos.filter((r) => filtro === 'todo' || r.tipo === filtro)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  const pesos = suyos.filter((r) => r.tipo === 'peso').sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado - b.creado);

  vista.innerHTML = `
    <section class="ficha">
      ${avatar(m, 'xl')}
      <h1>${esc(m.nombre)}</h1>
      <p class="sub">${esc([m.especie, edad(m.nacimiento), m.nacimiento && `nació el ${fechaCorta(m.nacimiento)}`].filter(Boolean).join(' · '))}</p>
    </section>
    <section aria-label="Añadir registro">
      <div class="rejilla">${Object.entries(TIPOS).map(([t, v]) => `
        <button class="boton anadir" data-accion="nuevo" data-tipo="${t}" data-pet="${m.id}">
          <span aria-hidden="true">${v.icono}</span>${v.nombre}</button>`).join('')}
        <button class="boton anadir pdf" data-accion="pdf" data-pet="${m.id}"><span aria-hidden="true">📄</span>Exportar PDF</button>
      </div>
    </section>
    ${pend.length ? `<section><h2>Lo próximo</h2><ul class="lista">${pend.map((p) => tarjetaPendiente(p, false)).join('')}</ul></section>` : ''}
    <section>
      <h2>Peso</h2>
      <div class="tarjeta grafica" id="grafica"></div>
    </section>
    <section>
      <h2>Historial</h2>
      <div class="filtros" role="group" aria-label="Filtrar historial">
        ${[['todo', 'Todo'], ...Object.entries(TIPOS).map(([k, v]) => [k, v.plural])].map(([k, n]) =>
          `<button data-accion="filtro" data-f="${k}" aria-pressed="${filtro === k}">${n}</button>`).join('')}
      </div>
      ${hist.length ? `<ul class="lista">${hist.map((r) => `
        <li><button class="tarjeta registro" data-accion="editar" data-id="${r.id}">
          <span class="icono" aria-hidden="true">${TIPOS[r.tipo].icono}</span>
          <span class="texto"><span class="cuando">${esc(fechaCorta(r.fecha))}</span>
          <strong>${esc(titulo(r))}</strong>
          ${detalle(r) ? `<span class="sub">${esc(detalle(r))}</span>` : ''}</span>
        </button></li>`).join('')}</ul>`
        : `<p class="tarjeta nada">Sin registros todavía.</p>`}
    </section>`;
  grafica($('#grafica'), pesos);
}

// ---------- Gráfica de peso (SVG, eje X proporcional al tiempo) ----------
function grafica(caja, pesos) {
  if (!pesos.length) { caja.innerHTML = '<p class="nada">Registra un peso para ver la gráfica.</p>'; return; }
  const W = Math.max(280, caja.clientWidth - 24), H = 210, I = 40, D = 16, A = 14, B = 30;
  const t = pesos.map((p) => fecha(p.fecha).getTime());
  const kg = pesos.map((p) => p.kg);
  let min = Math.min(...kg), max = Math.max(...kg);
  const margen = (max - min) * 0.15 || max * 0.1 || 1;
  min = Math.max(0, min - margen); max += margen;
  // Marcas en números redondos
  const bruto = (max - min) / 3, pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((v) => v >= bruto);
  min = Math.floor(min / paso) * paso; max = Math.ceil(max / paso) * paso;
  const marcas = [];
  for (let v = min; v <= max + paso / 2; v += paso) marcas.push(Math.round(v * 1000) / 1000);

  const x = (v) => t.at(-1) === t[0] ? (I + W - D) / 2 : I + 6 + ((v - t[0]) / (t.at(-1) - t[0])) * (W - I - D - 6);
  const y = (v) => A + (1 - (v - min) / (max - min)) * (H - A - B);
  const pts = pesos.map((p, i) => [x(t[i]), y(p.kg)]);
  const corta = (iso) => fecha(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' });
  const ultimo = pesos.at(-1);
  const cambio = pesos.length > 1 ? ultimo.kg - pesos.at(-2).kg : 0;

  caja.innerHTML = `
    <p class="lectura" aria-live="polite"></p>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolución del peso: ${pesos.length} registros, último ${numero(ultimo.kg)} kilos">
      ${marcas.map((v) => `<line class="guia" x1="${I}" x2="${W - D}" y1="${y(v)}" y2="${y(v)}"/>
        <text class="eje" x="${I - 8}" y="${y(v) + 4}" text-anchor="end">${numero(v)}</text>`).join('')}
      <text class="eje" x="${pts[0][0]}" y="${H - 8}" text-anchor="${pesos.length > 1 ? 'start' : 'middle'}">${corta(pesos[0].fecha)}</text>
      ${pesos.length > 1 && t.at(-1) !== t[0] ? `<text class="eje" x="${W - D}" y="${H - 8}" text-anchor="end">${corta(ultimo.fecha)}</text>` : ''}
      <line class="cursor" y1="${A}" y2="${H - B}"/>
      ${pesos.length > 1 ? `<polyline class="linea" points="${pts.map((p) => p.join(',')).join(' ')}"/>` : ''}
      ${pts.map((p) => `<circle class="punto" cx="${p[0]}" cy="${p[1]}" r="4.5"/>`).join('')}
    </svg>
    ${pesos.length > 1 ? `<p class="sub">${cambio === 0 ? 'Sin cambios' : `${cambio > 0 ? '+' : '−'}${numero(Math.abs(cambio))} kg`} desde el peso anterior. Toca la gráfica para ver cada dato.</p>` : ''}`;

  const svg = $('svg', caja), cursor = $('.cursor', caja), puntos = caja.querySelectorAll('.punto');
  const marcar = (i) => {
    $('.lectura', caja).innerHTML = `<strong>${numero(pesos[i].kg)} kg</strong> <span>${esc(fechaCorta(pesos[i].fecha))}</span>`;
    puntos.forEach((c, j) => c.setAttribute('r', j === i ? 6.5 : 4.5));
    cursor.setAttribute('x1', pts[i][0]);
    cursor.setAttribute('x2', pts[i][0]);
  };
  const tocar = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let cerca = 0;
    pts.forEach((p, i) => { if (Math.abs(p[0] - px) < Math.abs(pts[cerca][0] - px)) cerca = i; });
    marcar(cerca);
  };
  svg.addEventListener('pointerdown', tocar);
  svg.addEventListener('pointermove', tocar);
  marcar(pesos.length - 1);
}

// ---------- Formularios ----------
function abrirHoja(tituloHoja, cuerpo, { alGuardar, alBorrar, textoBorrar = 'Borrar' }) {
  hoja.innerHTML = `<form novalidate>
    <div class="cabecera"><h2>${esc(tituloHoja)}</h2><button type="button" class="cerrar" aria-label="Cerrar">✕</button></div>
    ${cuerpo}
    <p class="error" role="alert"></p>
    <button class="boton principal" type="submit">Guardar</button>
    ${alBorrar ? `<button type="button" class="boton peligro">${textoBorrar}</button>` : ''}
  </form>`;
  const form = $('form', hoja);
  $('.cerrar', hoja).onclick = () => hoja.close();
  if (alBorrar) $('.peligro', hoja).onclick = alBorrar;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const boton = $('[type=submit]', form);
    if (boton.disabled) return;
    const malo = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
    if (malo) {
      const etiqueta = malo.closest('label')?.firstChild.textContent.trim();
      $('.error', form).textContent = `Revisa el campo «${etiqueta}».`;
      malo.focus();
      return;
    }
    boton.disabled = true;
    try {
      await alGuardar(Object.fromEntries(new FormData(form)), form);
      hoja.close();
      await cargar();
      pintar();
      avisar('Guardado');
    } catch (err) {
      console.error(err);
      $('.error', form).textContent = err.message?.startsWith('Revisa') ? err.message : 'No se pudo guardar. Puede que no quede espacio en el dispositivo.';
      boton.disabled = false;
    }
  };
  hoja.showModal();
  hoja.scrollTop = 0;
}

const campo = (etiqueta, nombre, { tipo = 'text', valor = '', req = false, extra = '' } = {}) =>
  `<label>${etiqueta}<input type="${tipo}" name="${nombre}" value="${esc(valor)}" ${req ? 'required' : ''} ${extra}></label>`;
const opciones = (etiqueta, nombre, lista, valor) =>
  `<label>${etiqueta}<select name="${nombre}">${lista.map(([v, t]) =>
    `<option value="${v}" ${String(v) === String(valor) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;

// Reduce la foto para que no llene el dispositivo.
function reducirFoto(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('Revisa la foto: no se pudo leer esa imagen.')); };
    img.src = url;
  });
}

function formMascota(m) {
  let foto = m?.foto || '';
  let leyendo = Promise.resolve();
  abrirHoja(m ? 'Editar mascota' : 'Nueva mascota', `
    <label class="foto">
      <span class="vista-foto">${foto ? `<img src="${esc(foto)}" alt="">` : '📷'}</span>
      <span>${foto ? 'Cambiar foto' : 'Añadir foto'}</span>
      <input type="file" accept="image/*" id="archivo">
    </label>
    ${campo('Nombre', 'nombre', { valor: m?.nombre, req: true, extra: 'maxlength="40" autocomplete="off"' })}
    ${opciones('Especie', 'especie', ESPECIES.map((e) => [e, e]), m?.especie || 'Perro')}
    ${campo('Fecha de nacimiento (aproximada vale)', 'nacimiento', { tipo: 'date', valor: m?.nacimiento, extra: `max="${hoyISO()}"` })}
  `, {
    alGuardar: async (d) => {
      await leyendo;
      if (!d.nombre.trim()) throw new Error('Revisa el campo «Nombre».');
      const nueva = { id: m?.id || id(), creado: m?.creado || Date.now(), nombre: d.nombre.trim(), especie: d.especie, nacimiento: d.nacimiento, foto };
      await db.guardar('mascotas', nueva);
      navigator.storage?.persist?.();
      if (!m) {
        await cargar(); // la ficha nueva necesita los datos antes de navegar
        location.hash = `#/mascota/${nueva.id}`;
      }
    },
    textoBorrar: 'Borrar mascota',
    alBorrar: m && (async () => {
      if (!confirm(`¿Borrar a ${m.nombre} y todo su historial? No se puede deshacer.`)) return;
      await db.borrarMascota(m.id);
      hoja.close();
      await cargar();
      location.hash = '#/';
      pintar();
    })
  });
  $('#archivo', hoja).onchange = (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    leyendo = reducirFoto(archivo).then((url) => {
      foto = url;
      $('.vista-foto', hoja).innerHTML = `<img src="${url}" alt="">`;
    }).catch((err) => { $('.error', hoja).textContent = err.message; });
  };
}

// `r` = registro que se edita; `base` = valores de partida al marcar "Hecho".
function formRegistro(tipo, petId, r, base = {}) {
  const v = r || base;
  const hoy = hoyISO();
  const atajos = (lista) => `<div class="atajos">${lista.map(([meses, n]) =>
    `<button type="button" data-meses="${meses}">${n}</button>`).join('')}</div>`;
  const campoFecha = (etiqueta = 'Fecha') => campo(etiqueta, 'fecha', { tipo: 'date', valor: v.fecha || hoy, req: true });
  const pasado = campo('Fecha', 'fecha', { tipo: 'date', valor: v.fecha || hoy, req: true, extra: `max="${hoy}"` });
  const notas = `<label>Notas<textarea name="notas" rows="2">${esc(v.notas)}</textarea></label>`;

  const cuerpos = {
    vacuna: () => campo('Vacuna', 'titulo', { valor: v.titulo, req: true, extra: 'placeholder="Rabia, polivalente…"' })
      + pasado + campo('Próxima dosis (opcional)', 'proxima', { tipo: 'date', valor: v.proxima })
      + atajos([[1, '+1 mes'], [12, '+1 año'], [36, '+3 años']]) + notas,
    desparasitacion: () => opciones('Tipo', 'clase', ['Interna', 'Externa', 'Interna y externa'].map((c) => [c, c]), v.clase || 'Interna')
      + campo('Producto (opcional)', 'titulo', { valor: v.titulo }) + pasado
      + campo('Próxima vez (opcional)', 'proxima', { tipo: 'date', valor: v.proxima })
      + atajos([[1, '+1 mes'], [3, '+3 meses'], [6, '+6 meses']]) + notas,
    peso: () => campo('Peso en kg', 'kg', { tipo: 'number', valor: v.kg, req: true, extra: 'step="0.001" min="0.001" max="2000" inputmode="decimal"' })
      + pasado + notas,
    cita: () => campo('Motivo', 'titulo', { valor: v.titulo, req: true, extra: 'placeholder="Revisión, peluquería…"' })
      + campoFecha() + campo('Hora (opcional)', 'hora', { tipo: 'time', valor: v.hora })
      + campo('Lugar (opcional)', 'lugar', { valor: v.lugar })
      + (r ? `<label class="casilla"><input type="checkbox" name="hecha" ${r.hecha ? 'checked' : ''}> Cita ya hecha</label>` : '') + notas,
    medicina: () => campo('Medicina', 'titulo', { valor: v.titulo, req: true })
      + campo('Dosis (opcional)', 'dosis', { valor: v.dosis, extra: 'placeholder="Media pastilla"' })
      + opciones('Frecuencia', 'cada', FRECUENCIAS, v.cada ?? 24)
      + campoFecha('Primera toma')
      + campo('Hora', 'hora', { tipo: 'time', valor: v.hora || '09:00', req: true })
      + campo('Último día (opcional)', 'fin', { tipo: 'date', valor: v.fin }) + notas
  };

  const nombre = TIPOS[tipo].nombre;
  abrirHoja(r ? `Editar ${nombre.toLowerCase()}` : `Añadir ${nombre.toLowerCase()}`, cuerpos[tipo](), {
    alGuardar: async (d) => {
      for (const k in d) d[k] = d[k].trim();
      if ('titulo' in d && tipo !== 'desparasitacion' && !d.titulo) throw new Error(`Revisa el campo «${tipo === 'cita' ? 'Motivo' : nombre}».`);
      if (d.proxima && d.proxima <= d.fecha) throw new Error('Revisa la próxima fecha: debe ser posterior.');
      if (d.fin && d.fin < d.fecha) throw new Error('Revisa el último día: es anterior a la primera toma.');
      const nuevo = { ...d, id: r?.id || id(), petId, tipo, creado: r?.creado || Date.now() };
      if (tipo === 'peso') nuevo.kg = Number(d.kg);
      if (tipo === 'cita') nuevo.hecha = r ? d.hecha === 'on' : d.fecha < hoy;
      if (tipo === 'medicina') {
        nuevo.cada = Number(d.cada);
        nuevo.tomas = r?.tomas || [];
        const igualPauta = r && r.fecha === d.fecha && r.hora === d.hora && r.cada === nuevo.cada;
        let sig = igualPauta && r.siguiente ? r.siguiente : `${d.fecha}T${d.hora}`;
        // Si la pauta no cambió, respeta las tomas ya dadas (también al ampliar el último día).
        if (igualPauta && !r.siguiente) sig = r.tomas.length ? siguienteToma(r.tomas.at(-1).de, nuevo.cada, d.fin) : null;
        nuevo.siguiente = sig && !(d.fin && sig.slice(0, 10) > d.fin) ? sig : null;
      }
      await db.guardar('registros', nuevo);
    },
    alBorrar: r && (async () => {
      if (!confirm('¿Borrar este registro?')) return;
      await db.borrar('registros', r.id);
      hoja.close();
      await cargar();
      pintar();
    })
  });

  hoja.querySelectorAll('[data-meses]').forEach((b) => {
    b.onclick = () => {
      const f = $('[name=fecha]', hoja).value || hoy;
      $('[name=proxima]', hoja).value = sumarMeses(f, Number(b.dataset.meses));
    };
  });
}

async function marcarHecho(r) {
  if (r.tipo === 'vacuna' || r.tipo === 'desparasitacion') {
    // Se registra la nueva aplicación; así queda en el historial.
    formRegistro(r.tipo, r.petId, null, { titulo: r.titulo, clase: r.clase });
    return;
  }
  const antes = structuredClone(r);
  if (r.tipo === 'cita') r.hecha = true;
  else {
    r.tomas = [...(r.tomas || []), { de: r.siguiente, el: new Date().toISOString() }];
    r.siguiente = siguienteToma(r.siguiente, r.cada, r.fin);
  }
  await db.guardar('registros', r);
  await cargar();
  pintar();
  const a = $('#aviso');
  avisar(antes.tipo === 'cita' ? 'Cita hecha. ' : 'Toma registrada. ');
  const deshacer = document.createElement('button');
  deshacer.textContent = 'Deshacer';
  deshacer.onclick = async () => {
    await db.guardar('registros', antes);
    await cargar();
    pintar();
    avisar('Deshecho');
  };
  a.append(deshacer);
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => a.classList.remove('visible'), 6000);
}

// ---------- PDF ----------
async function exportar(petId) {
  const m = mascotas.find((x) => x.id === petId);
  try {
    const { doc, nombre } = crearPDF(m, registros.filter((r) => r.petId === petId));
    const archivo = new File([doc.output('blob')], nombre, { type: 'application/pdf' });
    // En el móvil, el menú de compartir permite enviarlo por WhatsApp, correo o guardarlo.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], title: `Historial de ${m.nombre}` });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    doc.save(nombre);
    avisar('PDF descargado');
  } catch (e) {
    console.error(e);
    avisar('No se pudo crear el PDF');
  }
}

// ---------- Eventos ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-accion]');
  if (!b) return;
  const { accion, id: rid, tipo, pet, f } = b.dataset;
  const r = registros.find((x) => x.id === rid);
  if (accion === 'nueva-mascota') formMascota();
  else if (accion === 'editar-mascota') formMascota(mascotas.find((m) => m.id === rid));
  else if (accion === 'nuevo') formRegistro(tipo, pet);
  else if (accion === 'editar') formRegistro(r.tipo, r.petId, r);
  else if (accion === 'hecho') {
    if (r.tipo === 'cita' || r.tipo === 'medicina') b.disabled = true; // evita registrar dos veces con doble toque
    marcarHecho(r);
  }
  else if (accion === 'pdf') exportar(pet);
  else if (accion === 'filtro') {
    filtro = f;
    const y = scrollY;
    pintar();
    scrollTo(0, y);
  }
});

addEventListener('hashchange', () => { hoja.close(); filtro = 'todo'; pintar(); scrollTo(0, 0); });
addEventListener('resize', () => { if (!hoja.open) { const y = scrollY; pintar(); scrollTo(0, y); } });
// Al volver a la app otro día, actualiza "Hoy", "Mañana"…
document.addEventListener('visibilitychange', () => { if (!document.hidden && !hoja.open) pintar(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);

cargar().then(pintar).catch((e) => {
  console.error(e);
  vista.innerHTML = '<p class="tarjeta nada">No se pudo abrir el almacenamiento. Si estás en modo privado, abre la app en una ventana normal.</p>';
});
