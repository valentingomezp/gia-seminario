jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/config/database', () => ({ transaction: jest.fn(async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } })) }));
jest.mock('../../src/models/Repuesto_Insumo', () => ({ findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() }));
jest.mock('../../src/models/HistorialPrecioRepuesto', () => ({ create: jest.fn(), findAll: jest.fn() }));
jest.mock('../../src/models/ConfiguracionPrecios', () => ({ findByPk: jest.fn() }));
const express = require('express');
const request = require('supertest');
const router = require('../../src/routes/repuestoRoutes');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const Historial = require('../../src/models/HistorialPrecioRepuesto');
const Configuracion = require('../../src/models/ConfiguracionPrecios');
const app = express(); app.use(express.json()); app.use('/api/repuestos', router);
app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ success: false, mensaje: err.message }));
const ruta = '/api/repuestos/REP-1/20123456789';
let repuesto;
beforeEach(() => {
  jest.clearAllMocks();
  repuesto = { codigo: 'REP-1', cuit_proveedor: '20123456789', activo: true, precio_costo_unidad: '100.00', precio_venta_unidad: '150.00', update: jest.fn().mockResolvedValue(undefined) };
  Repuesto.findOne.mockResolvedValue(repuesto); Historial.findAll.mockResolvedValue([]);
  Configuracion.findByPk.mockResolvedValue({ porcentaje_recargo: '25.00', update: jest.fn().mockResolvedValue({ porcentaje_recargo: 30 }) });
});
test('GET recargo usa ruta estática antes de la clave compuesta', async () => {
  const r = await request(app).get('/api/repuestos/configuracion/precios');
  expect(r.status).toBe(200); expect(r.body.data.porcentaje_recargo).toBe('25.00'); expect(Repuesto.findOne).not.toHaveBeenCalled();
});
test('POST sugerencia usa recargo persistido, sin escrituras', async () => {
  const r = await request(app).post('/api/repuestos/precios/sugerencia').send({ precio_costo_unidad: 100 });
  expect(r.status).toBe(200); expect(r.body.data).toEqual({ precio_venta_sugerido: 125, porcentaje_recargo: 25 });
  expect(Historial.create).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
});
test('permite previsualizar un recargo sin guardarlo', async () => {
  const r = await request(app).post('/api/repuestos/precios/sugerencia').send({ precio_costo_unidad: 10.05, porcentaje_recargo: 10 });
  expect(r.status).toBe(200); expect(r.body.data.precio_venta_sugerido).toBe(11.06);
});
test('PATCH confirma cambios y devuelve resultado', async () => {
  const r = await request(app).patch(ruta + '/precios').send({ precio_venta_unidad: 160, confirmado: true });
  expect(r.status).toBe(200); expect(r.body.cambiado).toBe(true); expect(Historial.create).toHaveBeenCalled();
});
test('PATCH sin confirmación devuelve 400 sin escribir', async () => {
  const r = await request(app).patch(ruta + '/precios').send({ precio_venta_unidad: 160 });
  expect(r.status).toBe(400); expect(r.body.mensaje).toMatch(/confirmar/); expect(Historial.create).not.toHaveBeenCalled();
});
test('PATCH sin body devuelve 400', async () => {
  const r = await request(app).patch(ruta + '/precios'); expect(r.status).toBe(400);
});
test('PUT rechaza precios en la vía general sin modificar descripción', async () => {
  const r = await request(app).put(ruta).send({ descripcion: 'Filtro nuevo', precio_venta_unidad: 160 });
  expect(r.status).toBe(400); expect(repuesto.update).not.toHaveBeenCalled();
});
test('GET historial filtra por ambas claves y ordena fecha e id', async () => {
  Historial.findAll.mockResolvedValue([{ id: '7', costo_anterior: '100.00', costo_nuevo: '100.00', venta_anterior: '150.00', venta_nueva: '160.00' }]);
  const r = await request(app).get(ruta + '/precios/historial');
  expect(r.status).toBe(200); expect(r.body.data[0].id).toBe('7');
  expect(Historial.findAll).toHaveBeenCalledWith({ where: { codigo: 'REP-1', cuit_proveedor: '20123456789' }, order: [['fecha_actualizacion', 'DESC'], ['id', 'DESC']] });
});
test('historial permanece consultable tras baja lógica', async () => {
  Repuesto.findOne.mockResolvedValue({ ...repuesto, activo: false });
  const r = await request(app).get(ruta + '/precios/historial'); expect(r.status).toBe(200);
});
test('historial de repuesto inexistente devuelve 404', async () => {
  Repuesto.findOne.mockResolvedValue(null);
  const r = await request(app).get(ruta + '/precios/historial'); expect(r.status).toBe(404); expect(Historial.findAll).not.toHaveBeenCalled();
});
test('PUT recargo exige confirmación y no modifica precios', async () => {
  expect((await request(app).put('/api/repuestos/configuracion/precios').send({ porcentaje_recargo: 30 })).status).toBe(400);
  expect((await request(app).put('/api/repuestos/configuracion/precios').send({ porcentaje_recargo: 30, confirmado: true })).status).toBe(200);
  expect(Historial.create).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
});
