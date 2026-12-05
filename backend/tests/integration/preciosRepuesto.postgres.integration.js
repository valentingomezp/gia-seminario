// Integración opt-in con PostgreSQL real; sin importar index.js, sync ni migraciones.
// Cada borrado está limitado a una clave de esta ejecución y a su proveedor propio.
if (process.env.NODE_ENV !== 'test' || process.env.DB_NAME !== 'taller_palomo_test' || process.env.SCRUM49_PG_INTEGRATION !== '1') {
  throw new Error('Integración autorizada únicamente con NODE_ENV=test, DB_NAME=taller_palomo_test y SCRUM49_PG_INTEGRATION=1.');
}
const { randomUUID, randomInt } = require('crypto');
const express = require('express');
const request = require('supertest');
const { QueryTypes } = require('sequelize');
const sequelize = require('../../src/config/database');
const Proveedor = require('../../src/models/Proveedor');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const Historial = require('../../src/models/HistorialPrecioRepuesto');
const Configuracion = require('../../src/models/ConfiguracionPrecios');
const precios = require('../../src/services/preciosRepuestoService');
const router = require('../../src/routes/repuestoRoutes');
const errorHandler = require('../../src/middlewares/errorHandler');

if (sequelize.getDialect() !== 'postgres' || sequelize.getDatabaseName() !== 'taller_palomo_test') {
  throw new Error('La conexión efectiva debe ser PostgreSQL/taller_palomo_test.');
}
const runId = 'SCRUM49_IT_' + randomUUID();
const proveedoresPropios = new Map();
const repuestosPropios = [];
const hooksPropios = [];
const erroresHttp = [];
const app = express();
app.use(express.json());
app.use('/api/repuestos', router);
app.use((err, req, res, next) => {
  erroresHttp.push(err);
  // Los 400/404/409 esperados no necesitan el log genérico; misma respuesta pública.
  if ([400, 404, 409].includes(err.statusCode)) return res.status(err.statusCode).json({ success: false, mensaje: err.message });
  return errorHandler(err, req, res, next);
});
let baseVerificada = false;
let proveedorPrincipal;
let clave;
let contador = 0;
let transaccionRecargo;
let configuracionOriginal;
let totalRepuestos = 0;
let totalHistorial = 0;

const filas = (sql, replacements = {}, transaction) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
const ruta = (identidad = clave) => '/api/repuestos/' + encodeURIComponent(identidad.codigo) + '/' + encodeURIComponent(identidad.cuit_proveedor);
const leer = async (identidad = clave) => (await filas('SELECT * FROM repuestos_insumos WHERE codigo = :codigo AND cuit_proveedor = :cuit_proveedor', identidad))[0];
const historial = (identidad = clave) => filas('SELECT * FROM historial_precios_repuestos WHERE codigo = :codigo AND cuit_proveedor = :cuit_proveedor ORDER BY id', identidad);
const estado = async (identidad = clave) => ({ repuesto: await leer(identidad), historial: await historial(identidad) });
const cambiar = (datos, identidad = clave) => request(app).patch(ruta(identidad) + '/precios').send({ confirmado: true, ...datos });
const gancho = (modelo, tipo, callback) => {
  const nombre = runId + '_' + hooksPropios.length;
  modelo.addHook(tipo, nombre, callback);
  hooksPropios.push({ modelo, tipo, nombre });
};
const retirarHooks = () => {
  for (const { modelo, tipo, nombre } of hooksPropios.splice(0)) modelo.removeHook(tipo, nombre);
};
const crearProveedor = async () => {
  const cuit = '99' + String(randomInt(0, 1000000000)).padStart(9, '0');
  // Crear, nunca reutilizar ni actualizar un proveedor existente.
  const proveedor = await Proveedor.create({ cuit, razon_social: runId, activo: true });
  proveedoresPropios.set(cuit, proveedor.razon_social);
  return cuit;
};
const crearRepuesto = async (cuit, codigo = runId + '_' + (++contador)) => {
  if (!proveedoresPropios.has(cuit) || !codigo.startsWith(runId + '_')) throw new Error('Fixture fuera del espacio de prueba.');
  const identidad = { codigo, cuit_proveedor: cuit };
  repuestosPropios.push(identidad);
  const r = await request(app).post('/api/repuestos').send({
    ...identidad, descripcion: runId, unidad_medida: 'Unidad', es_fraccionable: false,
    stock_actual: 4, stock_minimo: 2, precio_costo_unidad: 100, precio_venta_unidad: 150,
  });
  expect(r.status).toBe(201);
  totalRepuestos += 1;
  return identidad;
};
const limpiarRepuestos = async () => {
  if (!baseVerificada) return;
  for (const identidad of [...repuestosPropios]) {
    if (!identidad.codigo.startsWith(runId + '_') || !proveedoresPropios.has(identidad.cuit_proveedor)) throw new Error('Limpieza rechazada: identidad ajena.');
    await sequelize.transaction(async (transaction) => {
      const [proveedor] = await filas('SELECT razon_social FROM proveedores WHERE cuit = :cuit FOR UPDATE', { cuit: identidad.cuit_proveedor }, transaction);
      if (proveedor?.razon_social !== runId) throw new Error('Limpieza rechazada: el proveedor no pertenece a esta ejecución.');
      const h = await filas('SELECT id FROM historial_precios_repuestos WHERE codigo = :codigo AND cuit_proveedor = :cuit_proveedor', identidad, transaction);
      await sequelize.query('DELETE FROM historial_precios_repuestos WHERE codigo = :codigo AND cuit_proveedor = :cuit_proveedor', { replacements: identidad, transaction });
      await sequelize.query('DELETE FROM repuestos_insumos WHERE codigo = :codigo AND cuit_proveedor = :cuit_proveedor', { replacements: identidad, transaction });
      totalHistorial += h.length;
    });
    expect(await leer(identidad)).toBeUndefined();
    expect(await historial(identidad)).toEqual([]);
    repuestosPropios.splice(repuestosPropios.indexOf(identidad), 1);
  }
};

beforeAll(async () => {
  const [conexion] = await filas('SELECT current_database() AS base');
  if (conexion.base !== 'taller_palomo_test') throw new Error('Base efectiva no autorizada; no se escribirá ningún dato.');
  baseVerificada = true;
  // Comprobar esquema existente. Estas pruebas nunca lo crean ni lo alteran.
  await filas('SELECT fecha_actualizacion_precios FROM repuestos_insumos LIMIT 0');
  await filas('SELECT id, costo_anterior, costo_nuevo, venta_anterior, venta_nueva, fecha_actualizacion FROM historial_precios_repuestos LIMIT 0');
  [configuracionOriginal] = await filas('SELECT * FROM configuracion_precios WHERE id = 1');
  if (!configuracionOriginal) throw new Error('Falta la configuración inicial de la migración SCRUM-49.');
  console.info('PostgreSQL verificado: taller_palomo_test; fixtures: ' + runId);
});
afterEach(async () => {
  retirarHooks();
  try {
    if (transaccionRecargo && !transaccionRecargo.finished) await transaccionRecargo.rollback();
  } finally {
    transaccionRecargo = undefined;
    await limpiarRepuestos();
  }
});
afterAll(async () => {
  try {
    retirarHooks();
    if (transaccionRecargo && !transaccionRecargo.finished) await transaccionRecargo.rollback();
    await limpiarRepuestos();
    for (const [cuit, razon_social] of proveedoresPropios) {
      await sequelize.query('DELETE FROM proveedores WHERE cuit = :cuit AND razon_social = :razon_social', { replacements: { cuit, razon_social } });
      expect(await filas('SELECT cuit FROM proveedores WHERE cuit = :cuit', { cuit })).toEqual([]);
    }
    if (baseVerificada && configuracionOriginal) {
      expect((await filas('SELECT * FROM configuracion_precios WHERE id = 1'))[0]).toEqual(configuracionOriginal);
    }
    console.info('Limpieza verificada: ' + totalRepuestos + ' repuestos, ' + totalHistorial + ' historiales y ' + proveedoresPropios.size + ' proveedores propios; recargo original conservado.');
  } finally { await sequelize.close(); }
});

describe('SCRUM-49 / PostgreSQL real / Repuestos', () => {
  beforeAll(async () => {
    // Validar TODOS los campos del modelo antes de crear el primer fixture.
    const columnas = Object.values(Repuesto.getAttributes()).map((atributo) => '"' + atributo.field + '"').join(', ');
    try { await filas('SELECT ' + columnas + ' FROM repuestos_insumos LIMIT 0'); }
    catch (error) {
      throw new Error('Esquema de Repuestos incompatible: ' + error.message + '. Regularizar el esquema de taller_palomo_test antes de reintentar; la suite no aplica migraciones.');
    }
    proveedorPrincipal = await crearProveedor();
  });
  beforeEach(async () => {
    erroresHttp.length = 0;
    clave = await crearRepuesto(proveedorPrincipal);
  });
  test('alta inicial conserva precios sin fecha ni historial ficticios', async () => {
    const r = await leer();
    expect(r.precio_costo_unidad).toBe('100.00'); expect(r.precio_venta_unidad).toBe('150.00');
    expect(r.fecha_actualizacion_precios).toBeNull(); expect(await historial()).toEqual([]);
  });
  test.each([
    ['costo', { precio_costo_unidad: 110 }, '110.00', '150.00'],
    ['venta', { precio_venta_unidad: 160 }, '100.00', '160.00'],
  ])('actualiza únicamente %s, persiste historial y fecha del servidor', async (_campo, datos, costo, venta) => {
    const inicio = Date.now();
    const r = await cambiar(datos); expect(r.status).toBe(200); expect(r.body.cambiado).toBe(true);
    // SELECT fuera de la transacción del servicio: se verifican datos ya confirmados.
    const vigente = await leer(), h = await historial();
    expect(vigente).toMatchObject({ precio_costo_unidad: costo, precio_venta_unidad: venta });
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ ...clave, costo_anterior: '100.00', costo_nuevo: costo, venta_anterior: '150.00', venta_nueva: venta });
    expect(vigente.fecha_actualizacion_precios).toEqual(h[0].fecha_actualizacion);
    expect(h[0].fecha_actualizacion.getTime()).toBeGreaterThanOrEqual(inicio);
    expect(h[0].fecha_actualizacion.getTime()).toBeLessThanOrEqual(Date.now());
    const consulta = await request(app).get(ruta() + '/precios/historial');
    expect(consulta.status).toBe(200); expect(consulta.body.data).toHaveLength(1);
  });
  test('sin cambios no agrega historial ni modifica fecha/updated_at', async () => {
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    const antes = await estado();
    const r = await cambiar({ precio_costo_unidad: 100, precio_venta_unidad: 160 });
    expect(r.status).toBe(200); expect(r.body.cambiado).toBe(false); expect(await estado()).toEqual(antes);
  });
  test('venta igual al costo es válida', async () => {
    expect((await cambiar({ precio_venta_unidad: 100 })).status).toBe(200);
    expect((await leer()).precio_venta_unidad).toBe('100.00'); expect(await historial()).toHaveLength(1);
  });
  test.each([0, -1, 'no-numérico', '160', null, true, 1.001, 100000000])('rechaza importe %p en costo y venta sin tocar datos', async (valor) => {
    const antes = await estado();
    for (const campo of ['precio_costo_unidad', 'precio_venta_unidad']) {
      const r = await cambiar({ [campo]: valor }); expect(r.status).toBe(400);
      expect(await estado()).toEqual(antes);
    }
  });
  test.each([NaN, Infinity, -Infinity])('rechaza valor no finito %p antes de escribir (servicio real)', async (valor) => {
    const antes = await estado();
    // JSON convierte estos valores a null: se comprueban directamente en el servicio.
    for (const campo of ['precio_costo_unidad', 'precio_venta_unidad']) {
      await expect(precios.actualizarPrecios(clave, { [campo]: valor, confirmado: true })).rejects.toMatchObject({ statusCode: 400 });
      expect(await estado()).toEqual(antes);
    }
  });
  test('rechaza venta inferior al costo y costo superior a venta', async () => {
    const antes = await estado();
    expect((await cambiar({ precio_venta_unidad: 99.99 })).status).toBe(400);
    expect((await cambiar({ precio_costo_unidad: 150.01 })).status).toBe(400);
    expect(await estado()).toEqual(antes);
  });
  test('sin confirmación no escribe precios, historial ni fecha', async () => {
    const antes = await estado();
    const r = await request(app).patch(ruta() + '/precios').send({ precio_venta_unidad: 160 });
    expect(r.status).toBe(400); expect(await estado()).toEqual(antes);
  });
  test('edición general cambia descripción/unidad/mínimo y preserva stock e importes, historial y fecha específica', async () => {
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    const antes = await estado();
    const r = await request(app).put(ruta()).send({ descripcion: runId + ' editado', unidad_medida: 'Litros', stock_minimo: 3, fecha_actualizacion_precios: '2000-01-01T00:00:00Z' });
    expect(r.status).toBe(200);
    const despues = await estado();
    expect(despues.repuesto).toMatchObject({ descripcion: runId + ' editado', unidad_medida: 'Litros', stock_actual: antes.repuesto.stock_actual, stock_minimo: '3.00', precio_costo_unidad: antes.repuesto.precio_costo_unidad, precio_venta_unidad: antes.repuesto.precio_venta_unidad, fecha_actualizacion_precios: antes.repuesto.fecha_actualizacion_precios });
    expect(despues.historial).toEqual(antes.historial);
  });
  test('PUT general rechaza precios sin aplicar cambios parciales', async () => {
    const antes = await estado();
    const r = await request(app).put(ruta()).send({ descripcion: 'No debe guardarse', precio_venta_unidad: 160 });
    expect(r.status).toBe(400); expect(await estado()).toEqual(antes);
  });
  test('baja lógica impide modificar y conserva consulta del historial', async () => {
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    expect((await request(app).delete(ruta())).status).toBe(200);
    const antes = await estado(); expect(antes.repuesto.activo).toBe(false);
    expect((await cambiar({ precio_venta_unidad: 170 })).status).toBe(404);
    expect((await request(app).put(ruta()).send({ descripcion: 'No guardar' })).status).toBe(404);
    const r = await request(app).get(ruta() + '/precios/historial');
    expect(r.status).toBe(200); expect(r.body.data).toHaveLength(1); expect(await estado()).toEqual(antes);
  });
  test('revisión obsoleta devuelve 409 sin sobrescribir precios', async () => {
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    const antes = await estado();
    const r = await cambiar({ precio_venta_unidad: 170, precios_anteriores: { precio_costo_unidad: 100, precio_venta_unidad: 150 } });
    expect(r.status).toBe(409); expect(await estado()).toEqual(antes);
  });
  test('dos actualizaciones concurrentes registran una cadena consistente con bloqueo real', async () => {
    const respuestas = await Promise.all([cambiar({ precio_costo_unidad: 110 }), cambiar({ precio_venta_unidad: 160 })]);
    expect(respuestas.map((r) => r.status)).toEqual([200, 200]);
    expect(await leer()).toMatchObject({ precio_costo_unidad: '110.00', precio_venta_unidad: '160.00' });
    const h = await historial(); expect(h).toHaveLength(2);
    expect(h[0]).toMatchObject({ costo_anterior: '100.00', venta_anterior: '150.00' });
    expect(h[1]).toMatchObject({ costo_anterior: h[0].costo_nuevo, venta_anterior: h[0].venta_nueva, costo_nuevo: '110.00', venta_nueva: '160.00' });
  });
  test('igual código con otro proveedor mantiene precios e historial independientes', async () => {
    const otro = await crearRepuesto(await crearProveedor(), clave.codigo);
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    expect(await leer(otro)).toMatchObject({ precio_costo_unidad: '100.00', precio_venta_unidad: '150.00', fecha_actualizacion_precios: null });
    expect(await historial(otro)).toEqual([]);
    expect((await cambiar({ precio_costo_unidad: 120 }, otro)).status).toBe(200);
    expect((await historial())[0]).toMatchObject({ costo_nuevo: '100.00', venta_nueva: '160.00' });
    expect((await historial(otro))[0]).toMatchObject({ costo_nuevo: '120.00', venta_nueva: '150.00' });
  });
  test.each([
    ['después de INSERT del historial', Historial, 'afterCreate'],
    ['después de UPDATE de precio y fecha', Repuesto, 'afterUpdate'],
  ])('PostgreSQL revierte todo si falla %s', async (_etapa, modelo, tipo) => {
    // Partir de fecha e historial existentes para comprobar que también se preservan.
    expect((await cambiar({ precio_venta_unidad: 160 })).status).toBe(200);
    const antes = await estado(); let errorProvocado = false;
    gancho(modelo, tipo, async (registro, options) => {
      if (registro.codigo !== clave.codigo || registro.cuit_proveedor !== clave.cuit_proveedor) return;
      errorProvocado = true;
      // Error SQL real y local a la transacción, sin DDL ni cambios de esquema.
      await sequelize.query('SELECT 1 / 0', { transaction: options.transaction });
    });
    await expect(precios.actualizarPrecios(clave, { precio_costo_unidad: 110, precio_venta_unidad: 170, confirmado: true })).rejects.toMatchObject({ name: 'SequelizeDatabaseError', original: { code: '22012' } });
    expect(errorProvocado).toBe(true); retirarHooks();
    expect(await estado()).toEqual(antes);
    // La conexión sigue utilizable y la siguiente actualización es válida.
    expect((await cambiar({ precio_venta_unidad: 165 })).status).toBe(200);
    expect(await historial()).toHaveLength(2);
    expect((await leer()).precio_venta_unidad).toBe('165.00');
  });
});

// La configuración se verifica aun si falta un requisito previo del CRUD de Repuestos.
// Las huellas evitan imprimir valores de registros preexistentes si una aserción falla.
const huellasDePrecios = async () => {
  const repuestos = await filas("SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY codigo, cuit_proveedor)::text, '[]')) AS huella FROM (SELECT codigo, cuit_proveedor, precio_costo_unidad, precio_venta_unidad, fecha_actualizacion_precios FROM repuestos_insumos) r");
  const historia = await filas("SELECT md5(COALESCE(jsonb_agg(to_jsonb(h) ORDER BY id)::text, '[]')) AS huella FROM historial_precios_repuestos h");
  return { repuestos, historia };
};
describe('SCRUM-49 / PostgreSQL real / Configuración', () => {
  test('recargo se escribe y relee en PostgreSQL sin modificar la configuración compartida al terminar', async () => {
    const antes = await huellasDePrecios();
    // Singleton existente: enrutar solo este modelo a una transacción de prueba.
    // Son INSERT/UPDATE/SELECT reales; ningún modelo ni consulta se reemplaza por mocks.
    transaccionRecargo = await sequelize.transaction();
    const original = await filas('SELECT * FROM configuracion_precios WHERE id = 1 FOR UPDATE', {}, transaccionRecargo);
    gancho(Configuracion, 'beforeFind', (options) => { options.transaction = transaccionRecargo; });
    gancho(Configuracion, 'beforeSave', (_instance, options) => { options.transaction = transaccionRecargo; });
    for (const porcentaje of [0, 12.5, 37.25]) {
      const r = await request(app).put('/api/repuestos/configuracion/precios').send({ porcentaje_recargo: porcentaje, confirmado: true });
      expect(r.status).toBe(200);
      expect(Number((await filas('SELECT porcentaje_recargo FROM configuracion_precios WHERE id = 1', {}, transaccionRecargo))[0].porcentaje_recargo)).toBe(porcentaje);
      const lectura = await request(app).get('/api/repuestos/configuracion/precios');
      expect(Number(lectura.body.data.porcentaje_recargo)).toBe(porcentaje);
      const sugerencia = await request(app).post('/api/repuestos/precios/sugerencia').send({ precio_costo_unidad: 100 });
      expect(sugerencia.status).toBe(200); expect(sugerencia.body.data).toEqual({ porcentaje_recargo: porcentaje, precio_venta_sugerido: 100 + porcentaje });
    }
    const redondeo = await request(app).post('/api/repuestos/precios/sugerencia').send({ precio_costo_unidad: 10.05, porcentaje_recargo: 10 });
    expect(redondeo.body.data.precio_venta_sugerido).toBe(11.06);
    expect(await filas('SELECT * FROM configuracion_precios WHERE id = 1')).toEqual(original);
    expect(await huellasDePrecios()).toEqual(antes);
    retirarHooks(); await transaccionRecargo.rollback(); transaccionRecargo = undefined;
    expect(await filas('SELECT * FROM configuracion_precios WHERE id = 1')).toEqual(original);
  });
  test('recargo inválido o sin confirmar no cambia PostgreSQL', async () => {
    const antes = await filas('SELECT * FROM configuracion_precios WHERE id = 1');
    for (const porcentaje of [-1, 1.001, '20', null, 1000000]) {
      expect((await request(app).put('/api/repuestos/configuracion/precios').send({ porcentaje_recargo: porcentaje, confirmado: true })).status).toBe(400);
    }
    expect((await request(app).put('/api/repuestos/configuracion/precios').send({ porcentaje_recargo: 25 })).status).toBe(400);
    expect(await filas('SELECT * FROM configuracion_precios WHERE id = 1')).toEqual(antes);
  });
});
