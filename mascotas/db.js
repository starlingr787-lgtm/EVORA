// Datos en el propio dispositivo (IndexedDB).
let abierta;

function abrir() {
  abierta ||= new Promise((ok, mal) => {
    const req = indexedDB.open('huellas', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('mascotas', { keyPath: 'id' });
      req.result.createObjectStore('registros', { keyPath: 'id' });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => mal(req.error);
  });
  return abierta;
}

async function tx(almacenes, modo, fn) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(almacenes, modo);
    const res = fn(t);
    t.oncomplete = () => ok(res?.result);
    t.onerror = t.onabort = () => mal(t.error);
  });
}

export const todos = (almacen) => tx(almacen, 'readonly', (t) => t.objectStore(almacen).getAll());
export const guardar = (almacen, obj) => tx(almacen, 'readwrite', (t) => { t.objectStore(almacen).put(obj); });
export const borrar = (almacen, id) => tx(almacen, 'readwrite', (t) => { t.objectStore(almacen).delete(id); });

export const borrarMascota = (id) => tx(['mascotas', 'registros'], 'readwrite', (t) => {
  t.objectStore('mascotas').delete(id);
  t.objectStore('registros').openCursor().onsuccess = (e) => {
    const c = e.target.result;
    if (!c) return;
    if (c.value.petId === id) c.delete();
    c.continue();
  };
});
