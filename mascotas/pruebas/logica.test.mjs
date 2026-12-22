// Ejecutar: node --test mascotas/pruebas/logica.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sumarMeses, edad, cuando, siguienteToma, proximos } from '../logica.js';

const hoy = new Date(2026, 11, 22, 10, 0);

test('sumar meses no desborda', () => {
  assert.equal(sumarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(sumarMeses('2026-12-15', 3), '2027-03-15');
});

test('edad y fechas relativas', () => {
  assert.equal(edad('2022-03-10', hoy), '4 años');
  assert.equal(edad('2026-10-23', hoy), '1 mes');
  assert.equal(cuando('2026-12-23', hoy), 'Mañana');
  assert.equal(cuando('2026-12-20', hoy), 'Hace 2 días');
});

test('tomas de medicina', () => {
  assert.equal(siguienteToma('2026-12-31T20:00', 12, ''), '2027-01-01T08:00');
  assert.equal(siguienteToma('2026-12-22T09:00', 24, '2026-12-22'), null);
  assert.equal(siguienteToma('2026-12-22T09:00', 0, ''), null);
});

test('una dosis nueva sustituye a la anterior', () => {
  const base = { petId: 'a', tipo: 'vacuna', creado: 1 };
  const r = [
    { ...base, id: '1', titulo: 'Rabia', fecha: '2025-12-01', proxima: '2026-12-01' },
    { ...base, id: '2', titulo: ' rábia ', fecha: '2026-12-22', proxima: '2027-12-22' },
    { ...base, id: '3', titulo: 'Moquillo', fecha: '2026-01-01', proxima: '2027-01-01' }
  ];
  assert.deepEqual(proximos(r).map((p) => p.registro.id), ['3', '2']);
});

test('desparasitación combinada cubre interna y externa', () => {
  const base = { petId: 'a', tipo: 'desparasitacion', creado: 1 };
  const r = [
    { ...base, id: '1', clase: 'Interna', fecha: '2026-09-01', proxima: '2026-12-01' },
    { ...base, id: '2', clase: 'Interna y externa', fecha: '2026-12-22', proxima: '2027-03-22' }
  ];
  assert.deepEqual(proximos(r).map((p) => p.registro.id), ['2']);
});
