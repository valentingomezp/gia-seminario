if (process.env.NODE_ENV !== 'test' || process.env.DB_NAME !== 'taller_palomo_test' || process.env.SCRUM51_PG_INTEGRATION !== '1') throw new Error('SCRUM-51 requiere opt-in y exclusivamente taller_palomo_test.');
const { randomUUID, randomInt } = require('crypto');
const { QueryTypes } = require('sequelize');
const express = require('express');
const request = require('supertest');
const db = require('../../src/config/database');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const Proveedor = require('../../src/models/Proveedor');
const router = require('../../src/routes/repuestoRoutes');
if (db.getDatabaseName() !== 'taller_palomo_test' || db.getDialect() !== 'postgres') throw new Error('Conexión no autorizada.');
const marca = 'SCRUM51_IT_' + randomUUID();
const claves = [], proveedores = [];
let baseline, inicial;
const sql = (q, replacements = {}, transaction) => db.query(q, { type: QueryTypes.SELECT, replacements, transaction });
const huellaGlobal = async () => {
  const resultado = {};
  for (const [tabla, orden] of [['repuestos_insumos', 'codigo, cuit_proveedor'], ['proveedores', 'cuit'], ['historial_precios_repuestos', 'id'], ['configuracion_precios', 'id']]) {
    resultado[tabla] = (await sql("SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY " + orden + ")::text, '[]')) AS huella FROM " + tabla + ' r'))[0].huella;
  }
  return resultado;
};
const snapshot = async () => ({
  repuestos: await sql('SELECT * FROM repuestos_insumos WHERE cuit_proveedor IN (:cuits) ORDER BY codigo, cuit_proveedor', { cuits: proveedores }),
  historial: await sql('SELECT * FROM historial_precios_repuestos WHERE cuit_proveedor IN (:cuits) ORDER BY id', { cuits: proveedores }),
  configuracion: await sql('SELECT * FROM configuracion_precios ORDER BY id'),
});
const app = express();app.use('/api/repuestos', router);
app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ success: false, mensaje: err.message }));
const consultar = (q = {}) => request(app).get('/api/repuestos').query({ buscar: marca, ...q });
const resumen = { total: 7, disponibles: 1, necesitan_reposicion: 6, sin_stock: 3 };
beforeAll(async () => {
  if ((await sql('SELECT current_database() AS base'))[0].base !== 'taller_palomo_test') throw new Error('Base efectiva no autorizada.');
  await sql('SELECT activo, fecha_actualizacion_precios FROM repuestos_insumos LIMIT 0');
  await sql('SELECT id FROM historial_precios_repuestos LIMIT 0');
  baseline = await huellaGlobal();
  // Todo el alta de fixtures se confirma junto; nunca se reutiliza un proveedor.
  const nuevosProveedores = ['99' + String(randomInt(0, 1000000000)).padStart(9, '0'), '98' + String(randomInt(0, 1000000000)).padStart(9, '0')];
  const nuevosArticulos = [
    ['A', 6, 2, 'Disponible', true, false, nuevosProveedores[0]],
    ['B', 2, 5, 'Bajo', true, false, nuevosProveedores[0]],
    ['C', 3, 3, 'Igual', true, false, nuevosProveedores[0]],
    ['D', 0, 2, 'Agotado', true, false, nuevosProveedores[0]],
    ['E', 0, 0, 'Cero mínimo', true, false, nuevosProveedores[0]],
    ['F', 0.75, 1.25, 'Fraccionable', true, true, nuevosProveedores[0]],
    ['G', 0, 1, 'Inactivo', false, false, nuevosProveedores[0]],
    ['A', 0, 3, 'Otro proveedor', true, false, nuevosProveedores[1]],
  ].map(([sufijo, actual, minimo, descripcion, activo, fraccionable, cuit]) => ({ codigo: marca + '-' + sufijo, cuit_proveedor: cuit, descripcion: marca + ' ' + descripcion, activo, es_fraccionable: fraccionable, unidad_medida: fraccionable ? 'Litros' : 'Unidad', stock_actual: actual, stock_minimo: minimo, precio_costo_unidad: 100, precio_venta_unidad: 150 }));
  await db.transaction(async transaction => {
    for (const cuit of nuevosProveedores) await Proveedor.create({ cuit, razon_social: marca, activo: true }, { transaction });
    for (const r of nuevosArticulos) await Repuesto.create(r, { transaction });
  });
  proveedores.push(...nuevosProveedores);
  claves.push(...nuevosArticulos.map(({ codigo, cuit_proveedor }) => ({ codigo, cuit_proveedor })));
  inicial = await snapshot();
  console.info('PostgreSQL taller_palomo_test: ' + marca + ', 8 artículos propios (7 activos).');
});
afterEach(async () => { if (inicial) expect(await snapshot()).toEqual(inicial); });
afterAll(async () => {
  try {
    if (claves.length) {
      await db.transaction(async transaction => {
        for (const clave of claves) {
          if (!clave.codigo.startsWith(marca + '-') || !proveedores.includes(clave.cuit_proveedor)) throw new Error('Identidad de limpieza no autorizada.');
          const [p] = await sql('SELECT razon_social FROM proveedores WHERE cuit = :cuit FOR UPDATE', { cuit: clave.cuit_proveedor }, transaction);
          if (p?.razon_social !== marca) throw new Error('Proveedor ajeno; se rechaza limpieza.');
          // No debería haber historial: se verifica y se preserva cualquier anomalía para revisión.
          expect(await sql('SELECT id FROM historial_precios_repuestos WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor', clave, transaction)).toEqual([]);
          await db.query('DELETE FROM repuestos_insumos WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor', { replacements: clave, transaction });
        }
        for (const cuit of proveedores) await db.query('DELETE FROM proveedores WHERE cuit=:cuit AND razon_social=:marca', { replacements: { cuit, marca }, transaction });
      });
      expect(await sql('SELECT codigo FROM repuestos_insumos WHERE cuit_proveedor IN (:cuits)', { cuits: proveedores })).toEqual([]);
      expect(await sql('SELECT cuit FROM proveedores WHERE cuit IN (:cuits)', { cuits: proveedores })).toEqual([]);
    }
    if (baseline) expect(await huellaGlobal()).toEqual(baseline);
    console.info('Limpieza verificada: 8 artículos y 2 proveedores propios; huellas originales de las 4 tablas conservadas.');
  } finally { await db.close(); }
});
test('lista activos por clave compuesta y excluye la baja incluso sin búsqueda', async () => {
  const r = await request(app).get('/api/repuestos');expect(r.status).toBe(200);
  const propios = r.body.data.filter(a => a.codigo.startsWith(marca));
  expect(propios).toHaveLength(7);expect(propios.every(a => a.activo === true)).toBe(true);
  expect(propios.filter(a => a.codigo === marca + '-A')).toHaveLength(2);
});
test('clasificación real en límites, decimales, unidades y resumen', async () => {
  const r = await consultar();expect(r.status).toBe(200);expect(r.body.resumen).toEqual(resumen);
  const porCodigo = Object.fromEntries(r.body.data.filter(a => a.cuit_proveedor === proveedores[0]).map(a => [a.codigo.slice(-1), a]));
  expect(porCodigo.A.estado_stock).toBe('disponible');
  for (const c of ['B','C','F']) expect(porCodigo[c].estado_stock).toBe('reponer');
  for (const c of ['D','E']) expect(porCodigo[c]).toMatchObject({ estado_stock: 'sin_stock', necesita_reposicion: true });
  expect(porCodigo.F).toMatchObject({ stock_actual: '0.75', stock_minimo: '1.25', es_fraccionable: true, unidad_medida: 'Litros' });
});
test.each([['disponible',1],['reponer',6],['sin_stock',3]])('filtro %s devuelve %p artículos, con resumen previo al estado', async (estado,n) => {
  const r = await consultar({ estado });expect(r.status).toBe(200);expect(r.body.data).toHaveLength(n);expect(r.body.total_filtrados).toBe(n);expect(r.body.resumen).toEqual(resumen);
});
test('búsqueda por código y descripción, sin distinguir mayúsculas, y por CUIT', async () => {
  expect((await consultar({ buscar: marca + '-A' })).body.data).toHaveLength(2);
  const r = await consultar({ buscar: marca.toLowerCase() + ' fraccionable' });expect(r.body.data).toHaveLength(1);expect(r.body.resumen.total).toBe(1);
  expect((await consultar({ buscar: proveedores[0] })).body.data).toHaveLength(6);
  expect((await consultar({ buscar: marca + ' inexistente' })).body.resumen).toEqual({ total:0,disponibles:0,necesitan_reposicion:0,sin_stock:0 });
});
test('orden de reposición y desempate por clave compuesta', async () => {
  const r = await consultar({ orden:'reposicion' });expect(r.body.data.map(a=>a.estado_stock)).toEqual(['sin_stock','sin_stock','sin_stock','reponer','reponer','reponer','disponible']);
  const c = await consultar({ buscar: marca + '-A', orden:'codigo' });expect(c.body.data.map(a=>a.cuit_proveedor)).toEqual([...proveedores].sort());
});
test('consultas inválidas dan 400 sin tocar cantidades, precios ni historial', async () => {
  for(const q of [{estado:'otro'},{orden:'otro'},{buscar:'x'.repeat(201)}]) expect((await consultar(q)).status).toBe(400);
});
