const destino = process.env.SCRUM24_ISOLATED_DB;
if (process.env.NODE_ENV !== 'test' || process.env.OT_PG_INTEGRATION !== '1' || destino !== process.env.DB_NAME || !/^scrum24_\d+_[0-9a-f]{8}_test$/.test(destino || '')) {
  throw new Error('SCRUM-24 requiere una base nueva creada por scripts/probarScrum24Postgres.js');
}
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const request = require('supertest');
const app = require('../../src/index');
const { sequelize, Cliente, Vehiculo, Proveedor, Servicio, RepuestoInsumo, Estado, Presupuesto, DetalleServicio, DetalleRepuestoInsumo, OrdenTrabajo, DetalleOtServicio, DetalleOtRepuesto } = require('../../src/models');
const precios = require('../../src/services/preciosRepuestoService');
const CUIT = '30000000001';
const RUTA = '/api/ordenes-trabajo';
let contador = 0, servicio, aprobado;
const crearArticulo = (extra = {}) => RepuestoInsumo.create({ codigo: `A${++contador}`, cuit_proveedor: CUIT, descripcion: 'Aceite', unidad_medida: 'Unidad', stock_actual: 10, stock_minimo: 1, precio_costo_unidad: 100, precio_venta_unidad: 150, ...extra });
const crearOrden = async ({ articulo, estado = 'En proceso' } = {}) => {
  const n = ++contador;
  const cliente = await Cliente.create({ nombre: 'Ana', apellido: 'Paz', documento: `A${n}`, telefono: '351', email: `a${n}@x.com` });
  const vehiculo = await Vehiculo.create({ patente: `AC${String(n).padStart(3, '0')}DD`, marca: 'Fiat', modelo: 'Uno', cliente_id: cliente.id });
  const presupuesto = await Presupuesto.create({ cliente_id: cliente.id, vehiculo_id: vehiculo.id, estado_id: aprobado.id, motivo: 'Revisión' });
  await DetalleServicio.create({ presupuesto_id: presupuesto.id, servicio_id: servicio.id, numero_item: 1, nombre: servicio.nombre, cantidad: 1, precio_unitario_historico: 1000, subtotal: 1000 });
  if (articulo) await DetalleRepuestoInsumo.create({ presupuesto_id: presupuesto.id, codigo_repuesto: articulo.codigo, cuit_proveedor: CUIT, numero_item: 1, descripcion: articulo.descripcion, cantidad: 1, precio_unitario_historico: 150, subtotal: 150 });
  const generada = await request(app).post(RUTA).send({ presupuesto_id: presupuesto.id });
  expect(generada.status).toBe(201);
  const id = generada.body.data.id;
  if (estado !== 'Pendiente') {
    expect((await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'En proceso' })).status).toBe(200);
    if (estado !== 'En proceso') expect((await request(app).put(`${RUTA}/${id}/estado`).send({ estado, observacion: 'Prueba' })).status).toBe(200);
  }
  return { id, presupuesto };
};
const datosServicio = (extra = {}) => ({ solicitud_id: randomUUID(), servicio_id: servicio.id, cantidad: 2, precio_unitario_esperado: 1000, ...extra });
const datosRepuesto = (a, extra = {}) => ({ solicitud_id: randomUUID(), codigo_repuesto: a.codigo, cuit_proveedor: a.cuit_proveedor, cantidad: 2, precio_unitario_esperado: Number(a.precio_venta_unidad), unidad_medida_esperada: a.unidad_medida, es_fraccionable_esperado: a.es_fraccionable, ...extra });
const agregar = (id, tipo, datos) => request(app).post(`${RUTA}/${id}/${tipo}-adicionales`).send(datos);
const stock = async (a) => Number((await a.reload()).stock_actual);

beforeAll(async () => {
  const [{ base }] = await sequelize.query('SELECT current_database() AS base', { type: sequelize.QueryTypes.SELECT });
  if (base !== destino || sequelize.getDatabaseName() !== destino) throw new Error('Destino efectivo distinto a la base descartable nueva');
  const [{ cantidad }] = await sequelize.query("SELECT COUNT(*)::int AS cantidad FROM pg_tables WHERE schemaname = 'public'", { type: sequelize.QueryTypes.SELECT });
  if (cantidad !== 0) throw new Error('La suite requiere una base nueva vacía; no se eliminarán tablas existentes.');
  await sequelize.sync();
  await Proveedor.create({ cuit: CUIT, razon_social: 'Proveedor testing' });
  servicio = await Servicio.create({ nombre: 'Cambio de aceite', precio_base: 1000 });
  aprobado = await Estado.obtenerPorNombre('Aprobado', 'Presupuesto');
});
afterAll(async () => { await sequelize.close(); });

it('migración aditiva conserva una línea anterior y es repetible', async () => {
  const { id } = await crearOrden();
  const anterior = (await DetalleOtServicio.findOne({ where: { orden_trabajo_id: id } })).toJSON();
  // Solo en esta base recién creada: reproducir las tablas anteriores sin los cuatro campos.
  const qi = sequelize.getQueryInterface();
  for (const tabla of ['detalle_ot_servicios', 'detalle_ot_repuestos']) {
    await qi.removeColumn(tabla, 'es_adicional');
    await qi.removeColumn(tabla, 'solicitud_id');
  }
  const sql = fs.readFileSync(path.resolve(__dirname, '../../migrations/20261109_scrum24.sql'), 'utf8');
  await sequelize.query(sql);
  await sequelize.query(sql);
  const conservada = (await DetalleOtServicio.findByPk(anterior.id)).toJSON();
  expect(conservada).toEqual({ ...anterior, es_adicional: false, solicitud_id: null });
});

it('servicio y repuesto actualizan total sin tocar presupuesto ni originales', async () => {
  const a = await crearArticulo();
  const { id, presupuesto } = await crearOrden({ articulo: a });
  const antes = presupuesto.toJSON();
  const sOriginal = (await DetalleServicio.findOne({ where: { presupuesto_id: presupuesto.id } })).toJSON();
  const rOriginal = (await DetalleRepuestoInsumo.findOne({ where: { presupuesto_id: presupuesto.id } })).toJSON();
  const s = await agregar(id, 'servicios', datosServicio());
  expect(s.status).toBe(201);
  expect(s.body.data.servicios[1]).toMatchObject({ es_adicional: true, nombre: servicio.nombre, precio_unitario_historico: 1000, cantidad: 2, subtotal: 2000, numero_item: 2 });
  const r = await agregar(id, 'repuestos', datosRepuesto(a));
  expect(r.status).toBe(201);
  expect(r.body.data.totales.total).toBe(3450);
  expect(r.body.data.repuestos).toHaveLength(2);
  expect(await stock(a)).toBe(10);
  expect(r.body.data.repuestos.every(linea => linea.stock_descontado === false)).toBe(true);
  expect((await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Finalizada' })).status).toBe(200);
  expect(await stock(a)).toBe(7);
  expect((await presupuesto.reload()).toJSON()).toEqual(antes);
  expect((await DetalleServicio.findByPk(sOriginal.id)).toJSON()).toEqual(sOriginal);
  expect((await DetalleRepuestoInsumo.findByPk(rOriginal.id)).toJSON()).toEqual(rOriginal);
});
it.each(['En proceso', 'En espera'])('admite ambos tipos en %s', async (estado) => {
  const { id } = await crearOrden({ estado });
  const a = await crearArticulo();
  expect((await agregar(id, 'servicios', datosServicio())).status).toBe(201);
  expect((await agregar(id, 'repuestos', datosRepuesto(a))).status).toBe(201);
});
it.each(['Pendiente', 'Finalizada', 'Cancelada'])('bloquea ambos tipos en %s', async (estado) => {
  const { id } = await crearOrden({ estado });
  const a = await crearArticulo();
  expect((await agregar(id, 'servicios', datosServicio())).status).toBe(409);
  expect((await agregar(id, 'repuestos', datosRepuesto(a))).status).toBe(409);
  expect(await stock(a)).toBe(10);
});
it('idempotencia concurrente registra una línea y el cierre la consume una vez', async () => {
  const { id } = await crearOrden();
  const a = await crearArticulo();
  const datos = datosRepuesto(a);
  const respuestas = await Promise.all(Array.from({ length: 4 }, () => agregar(id, 'repuestos', datos)));
  expect(respuestas.map((r) => r.status).sort()).toEqual([200, 200, 200, 201]);
  expect(await stock(a)).toBe(10);
  expect(await DetalleOtRepuesto.count({ where: { solicitud_id: datos.solicitud_id } })).toBe(1);
  await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Finalizada' });
  await a.update({ activo: false });
  expect((await agregar(id, 'repuestos', datos)).status).toBe(200);
  expect(await stock(a)).toBe(8);
  expect((await agregar(id, 'repuestos', { ...datos, cantidad: 3 })).status).toBe(409);
});
it('UUID global no cruza tipos ni órdenes', async () => {
  const a = await crearOrden(), b = await crearOrden(), r = await crearArticulo();
  const datos = datosServicio();
  expect((await agregar(a.id, 'servicios', datos)).status).toBe(201);
  expect((await agregar(b.id, 'servicios', datos)).status).toBe(409);
  expect((await agregar(a.id, 'repuestos', datosRepuesto(r, { solicitud_id: datos.solicitud_id }))).status).toBe(409);
});
it('si falla la respuesta después del COMMIT, el UUID recupera la línea pendiente sin duplicarla', async () => {
  const { id } = await crearOrden(), a = await crearArticulo();
  const datos = datosRepuesto(a);
  OrdenTrabajo.addHook('afterFind', 'scrum24-respuesta', (_orden, opciones) => {
    if (opciones.include?.length) throw new Error('Fallo inducido al leer el detalle después del COMMIT');
  });
  try { expect((await agregar(id, 'repuestos', datos)).status).toBe(500); }
  finally { OrdenTrabajo.removeHook('afterFind', 'scrum24-respuesta'); }
  expect(await stock(a)).toBe(10);
  expect(await DetalleOtRepuesto.count({ where: { solicitud_id: datos.solicitud_id } })).toBe(1);
  const repetida = await agregar(id, 'repuestos', datos);
  expect(repetida.status).toBe(200);
  expect(repetida.body.repetido).toBe(true);
  expect(await stock(a)).toBe(10);
});
it('mismo código con otro proveedor consume únicamente su propia existencia', async () => {
  const { id } = await crearOrden(), a = await crearArticulo();
  await Proveedor.create({ cuit: '30000000002', razon_social: 'Otro proveedor' });
  const otro = await crearArticulo({ codigo: a.codigo, cuit_proveedor: '30000000002' });
  expect((await agregar(id, 'repuestos', datosRepuesto(otro))).status).toBe(201);
  expect(await stock(otro)).toBe(10);
  expect((await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Finalizada' })).status).toBe(200);
  expect(await stock(otro)).toBe(8);
  expect(await stock(a)).toBe(10);
});
it('altas simultáneas numeran ítems distintos', async () => {
  const { id } = await crearOrden();
  const respuestas = await Promise.all(Array.from({ length: 5 }, () => agregar(id, 'servicios', datosServicio())));
  expect(respuestas.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
  const lineas = await DetalleOtServicio.findAll({ where: { orden_trabajo_id: id }, order: [['numero_item', 'ASC']] });
  expect(lineas.map((l) => l.numero_item)).toEqual([1, 2, 3, 4, 5, 6]);
});
it('dos OT registran adicionales sin reserva y compiten por stock al cerrar', async () => {
  const a = await crearOrden(), b = await crearOrden(), r = await crearArticulo({ stock_actual: 3 });
  const respuestas = await Promise.all([agregar(a.id, 'repuestos', datosRepuesto(r)), agregar(b.id, 'repuestos', datosRepuesto(r))]);
  expect(respuestas.map((res) => res.status).sort()).toEqual([201, 201]);
  expect(await stock(r)).toBe(3);
  const cierres = await Promise.all([a, b].map(orden => request(app).put(`${RUTA}/${orden.id}/estado`).send({ estado: 'Finalizada' })));
  expect(cierres.map(res => res.status).sort()).toEqual([200, 409]);
  expect(await stock(r)).toBe(1);
});
it('cierre y alta simultáneos respetan el bloqueo de la OT', async () => {
  const { id } = await crearOrden(), r = await crearArticulo();
  const respuestas = await Promise.all([agregar(id, 'repuestos', datosRepuesto(r)), request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Finalizada' })]);
  expect(respuestas[1].status).toBe(200);
  expect([201, 409]).toContain(respuestas[0].status);
  expect(await stock(r)).toBe(respuestas[0].status === 201 ? 8 : 10);
});
it('rollback real si falla la inserción de un adicional, sin consumo de stock', async () => {
  const { id } = await crearOrden(), a = await crearArticulo();
  const datos = datosRepuesto(a);
  const hook = () => { throw new Error('Fallo inducido al insertar adicional'); };
  DetalleOtRepuesto.addHook('afterCreate', 'scrum24-rollback', hook);
  try { expect((await agregar(id, 'repuestos', datos)).status).toBe(500); }
  finally { DetalleOtRepuesto.removeHook('afterCreate', 'scrum24-rollback'); }
  expect(await DetalleOtRepuesto.count({ where: { solicitud_id: datos.solicitud_id } })).toBe(0);
  expect(await stock(a)).toBe(10);
  expect((await agregar(id, 'repuestos', datos)).status).toBe(201);
  expect(await stock(a)).toBe(10);
});
it('fraccionabilidad, stock insuficiente y artículos no disponibles no escriben', async () => {
  const { id } = await crearOrden();
  const a = await crearArticulo({ stock_actual: 0.3, es_fraccionable: true, unidad_medida: 'Litro' });
  expect((await agregar(id, 'repuestos', datosRepuesto(a, { cantidad: 0.1 }))).status).toBe(201);
  expect(await stock(a)).toBe(0.3);
  expect((await agregar(id, 'repuestos', datosRepuesto(a, { cantidad: 1 }))).body.codigo).toBe('STOCK_INSUFICIENTE');
  const entero = await crearArticulo();
  expect((await agregar(id, 'repuestos', datosRepuesto(entero, { cantidad: 0.5 }))).status).toBe(400);
  await entero.update({ activo: false });
  expect((await agregar(id, 'repuestos', datosRepuesto(entero))).status).toBe(404);
  expect((await agregar(id, 'servicios', datosServicio({ servicio_id: 2147483647 }))).status).toBe(404);
});
it('precio vigente exige revisión y luego se conserva histórico', async () => {
  const { id } = await crearOrden();
  const a = await crearArticulo();
  const datos = datosRepuesto(a);
  await precios.actualizarPrecios({ codigo: a.codigo, cuit_proveedor: CUIT }, { precio_venta_unidad: 170, confirmado: true });
  const rechazo = await agregar(id, 'repuestos', datos);
  expect(rechazo.status).toBe(409);
  expect(rechazo.body).toMatchObject({ codigo: 'PRECIO_CAMBIADO', precio_unitario_actual: 170 });
  expect((await agregar(id, 'repuestos', { ...datos, precio_unitario_esperado: 170 })).status).toBe(201);
  await precios.actualizarPrecios({ codigo: a.codigo, cuit_proveedor: CUIT }, { precio_venta_unidad: 190, confirmado: true });
  const detalle = await request(app).get(`${RUTA}/${id}`);
  expect(detalle.body.data.repuestos[0]).toMatchObject({ precio_unitario_historico: 170, subtotal: 340 });
});
it('reporte SCRUM-26 toma adicionales y costo según created_at de cada línea', async () => {
  const a = await crearArticulo();
  const { id } = await crearOrden({ articulo: a });
  const original = await DetalleOtRepuesto.findOne({ where: { orden_trabajo_id: id } });
  await new Promise((resolve) => setTimeout(resolve, 15));
  await precios.actualizarPrecios({ codigo: a.codigo, cuit_proveedor: CUIT }, { precio_costo_unidad: 120, precio_venta_unidad: 180, confirmado: true });
  await a.reload();
  await new Promise((resolve) => setTimeout(resolve, 15));
  expect((await agregar(id, 'repuestos', datosRepuesto(a))).status).toBe(201);
  expect((await agregar(id, 'servicios', datosServicio())).status).toBe(201);
  const adicional = await DetalleOtRepuesto.findOne({ where: { orden_trabajo_id: id, es_adicional: true } });
  expect(adicional.createdAt.getTime()).toBeGreaterThan(original.createdAt.getTime());
  await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Finalizada' });
  const res = await request(app).get(`${RUTA}/reporte-costos`);
  expect(res.status).toBe(200);
  expect(res.body.data.ordenes.find((o) => o.id === id)).toMatchObject({ cobrado_servicios: 3000, cobrado_repuestos: 510, total_cobrado: 3510, costo_repuestos: 340, ganancia: 3170 });
  const historial = await request(app).get(`${RUTA}/historial`);
  expect(historial.body.data.find((o) => o.id === id).total).toBe(3510);
});
it('cancelar trabajo iniciado no consume ni devuelve adicionales pendientes', async () => {
  const { id } = await crearOrden(), a = await crearArticulo();
  await agregar(id, 'repuestos', datosRepuesto(a));
  expect((await request(app).put(`${RUTA}/${id}/estado`).send({ estado: 'Cancelada', observacion: 'Retiro' })).status).toBe(200);
  expect(await stock(a)).toBe(10);
});
