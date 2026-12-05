jest.mock('../../src/services/adicionalOtService', () => ({ agregarServicio: jest.fn(), agregarRepuesto: jest.fn() }));
const express = require('express');
const request = require('supertest');
const service = require('../../src/services/adicionalOtService');
const app = express();
app.use(express.json());
app.use('/api/ordenes-trabajo', require('../../src/routes/ordenTrabajoRoutes'));
app.use((error, _req, res, _next) => res.status(500).json({ mensaje: error.message }));
const datos = { solicitud_id: 'b1b08ad2-45d7-4da2-bafd-87475d6c2177', servicio_id: 2, cantidad: 1, precio_unitario_esperado: 100 };
const ruta = '/api/ordenes-trabajo/7/servicios-adicionales';
beforeEach(() => { jest.resetAllMocks(); service.agregarServicio.mockResolvedValue({ data: { id: 7 }, repetido: false }); });
it('nuevo adicional 201; reintento 200', async () => {
  expect((await request(app).post(ruta).send(datos)).status).toBe(201);
  expect(service.agregarServicio).toHaveBeenCalledWith(7, datos);
  service.agregarServicio.mockResolvedValue({ data: { id: 7 }, repetido: true });
  const repetida = await request(app).post(ruta).send(datos);
  expect(repetida.status).toBe(200);
  expect(repetida.body.repetido).toBe(true);
});
it.each([{ solicitud_id: 'invalido' }, { cantidad: 0 }, { cantidad: 0.5 }, { servicio_id: null }, { precio_unitario_esperado: '100' }, { precio_unitario_esperado: -1 }])('400 no invoca servicio: %p', async (extra) => {
  expect((await request(app).post(ruta).send({ ...datos, ...extra })).status).toBe(400);
  expect(service.agregarServicio).not.toHaveBeenCalled();
});
it('id inválido y cuerpo ausente', async () => {
  expect((await request(app).post(ruta.replace('/7/', '/0/')).send(datos)).status).toBe(400);
  expect((await request(app).post(ruta)).status).toBe(400);
});
it('repuesto exige identidad compuesta y contexto de unidad', async () => {
  const r = ruta.replace('servicios', 'repuestos');
  expect((await request(app).post(r).send(datos)).status).toBe(400);
  const repuesto = { ...datos, codigo_repuesto: 'R1', cuit_proveedor: '30000000001', unidad_medida_esperada: 'Unidad', es_fraccionable_esperado: false };
  service.agregarRepuesto.mockResolvedValue({ data: { id: 7 }, repetido: false });
  expect((await request(app).post(r).send(repuesto)).status).toBe(201);
  expect((await request(app).post(r).send({ ...repuesto, cuit_proveedor: '123' })).status).toBe(400);
});
it.each([400, 404, 409])('preserva HTTP %i y precio para nueva revisión', async (statusCode) => {
  service.agregarServicio.mockRejectedValue(Object.assign(new Error('Revise el importe'), { statusCode, codigo: 'PRECIO_CAMBIADO', precio_unitario_actual: 120 }));
  const res = await request(app).post(ruta).send(datos);
  expect(res.status).toBe(statusCode);
  expect(res.body).toMatchObject({ success: false, mensaje: 'Revise el importe', codigo: 'PRECIO_CAMBIADO', precio_unitario_actual: 120 });
});
it('error inesperado pasa al middleware', async () => {
  service.agregarServicio.mockRejectedValue(new Error('fallo'));
  expect((await request(app).post(ruta).send(datos)).status).toBe(500);
});
