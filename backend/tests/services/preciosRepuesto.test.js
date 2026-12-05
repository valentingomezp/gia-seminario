// Aisladas: ningún modelo ni configuración real de PostgreSQL se carga.
jest.mock('../../src/config/database', () => ({ transaction: jest.fn() }));
jest.mock('../../src/models/Repuesto_Insumo', () => ({ findOne: jest.fn() }));
jest.mock('../../src/models/HistorialPrecioRepuesto', () => ({ create: jest.fn(), findAll: jest.fn() }));
jest.mock('../../src/models/ConfiguracionPrecios', () => ({ findByPk: jest.fn() }));
const sequelize = require('../../src/config/database');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const Historial = require('../../src/models/HistorialPrecioRepuesto');
const Configuracion = require('../../src/models/ConfiguracionPrecios');
const servicio = require('../../src/services/preciosRepuestoService');
const { validarPrecios, validarRecargo, calcularSugerido } = require('../../src/utils/precios');
const { validarRepuesto } = require('../../src/middlewares/validarRepuesto');
const clave = { codigo: 'REP-1', cuit_proveedor: '20123456789' };
let repuesto, transaction;
beforeEach(() => {
  jest.resetAllMocks();
  transaction = { LOCK: { UPDATE: 'UPDATE' }, commit: jest.fn(), rollback: jest.fn() };
  sequelize.transaction.mockImplementation(async (cb) => {
    try { const r = await cb(transaction); transaction.commit(); return r; }
    catch (e) { transaction.rollback(); throw e; }
  });
  repuesto = { ...clave, activo: true, precio_costo_unidad: '100.00', precio_venta_unidad: '150.00', fecha_actualizacion_precios: null, update: jest.fn().mockResolvedValue(undefined) };
  Repuesto.findOne.mockResolvedValue(repuesto);
  Historial.create.mockResolvedValue({ id: 1 });
});

describe('Reglas monetarias', () => {
  test.each([0, -1, NaN, Infinity, -Infinity, '100', null, true, {}, 1.001, 0.009, 100000000])('rechaza costo o venta inválidos: %p', (v) => {
    expect(() => validarPrecios(v, 150)).toThrow();
    expect(() => validarPrecios(1, v)).toThrow();
  });
  test('venta igual al costo es válida, inferior no', () => {
    expect(() => validarPrecios(100, 100)).not.toThrow();
    expect(() => validarPrecios(100, 99.99)).toThrow(/inferior/);
    expect(() => validarPrecios(99999999.99, 99999999.99)).not.toThrow();
  });
  test.each([[100, 0, 100], [100, 30, 130], [10.05, 10, 11.06], [0.01, 50, 0.02], [1.01, 0.5, 1.02]])('costo %p con recargo %p produce %p', (c, r, esperado) => {
    expect(calcularSugerido(c, r)).toBe(esperado);
  });
  test.each([-1, 0.001, Infinity, NaN, '20', null, 1000000])('rechaza recargo inválido: %p', (r) => expect(() => validarRecargo(r)).toThrow());
  test('calcular no persiste nada', () => {
    calcularSugerido(100, 20);
    expect(Historial.create).not.toHaveBeenCalled();
    expect(repuesto.update).not.toHaveBeenCalled();
    expect(Configuracion.findByPk).not.toHaveBeenCalled();
  });
  test('alta aplica las mismas reglas de precio', () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() }, next = jest.fn();
    validarRepuesto({ body: { ...clave, unidad_medida: 'Unidad', precio_costo_unidad: 0, precio_venta_unidad: 1 } }, res, next);
    expect(res.status).toHaveBeenCalledWith(400); expect(next).not.toHaveBeenCalled();
  });
});

describe('Actualización transaccional', () => {
  test.each([{ precio_costo_unidad: 110 }, { precio_venta_unidad: 160 }])('actualiza independientemente %p con historial íntegro', async (datos) => {
    const r = await servicio.actualizarPrecios(clave, { ...datos, confirmado: true });
    expect(r.cambiado).toBe(true);
    expect(Repuesto.findOne).toHaveBeenCalledWith({ where: { ...clave, activo: true }, transaction, lock: 'UPDATE' });
    const esperado = { precio_costo_unidad: 100, precio_venta_unidad: 150, ...datos };
    expect(Historial.create).toHaveBeenCalledWith({ ...clave, costo_anterior: '100.00', venta_anterior: '150.00', costo_nuevo: esperado.precio_costo_unidad, venta_nueva: esperado.precio_venta_unidad, fecha_actualizacion: expect.any(Date) }, { transaction });
    const fecha = Historial.create.mock.calls[0][0].fecha_actualizacion;
    expect(repuesto.update).toHaveBeenCalledWith({ ...esperado, fecha_actualizacion_precios: fecha }, { transaction });
    expect(transaction.commit).toHaveBeenCalled();
  });
  test('sin cambio conserva la fecha y no inserta historial', async () => {
    const r = await servicio.actualizarPrecios(clave, { precio_costo_unidad: 100, confirmado: true });
    expect(r.cambiado).toBe(false); expect(Historial.create).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
  });
  test.each([{}, { confirmado: false }, { confirmado: 'true' }])('exige confirmación explícita: %p', async (datos) => {
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, ...datos })).rejects.toMatchObject({ statusCode: 400 });
    expect(Historial.create).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
  });
  test('rechaza solicitud sin importes', async () => {
    await expect(servicio.actualizarPrecios(clave, { confirmado: true })).rejects.toMatchObject({ statusCode: 400 });
  });
  test('rechaza venta menor al nuevo costo', async () => {
    await expect(servicio.actualizarPrecios(clave, { precio_costo_unidad: 151, confirmado: true })).rejects.toMatchObject({ statusCode: 400 });
    expect(Historial.create).not.toHaveBeenCalled();
  });
  test('rechaza precio inválido antes de insertar', async () => {
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 200.001, confirmado: true })).rejects.toMatchObject({ statusCode: 400 });
    expect(repuesto.update).not.toHaveBeenCalled();
  });
  test('un repuesto inactivo no admite modificación', async () => {
    Repuesto.findOne.mockResolvedValue(null);
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, confirmado: true })).rejects.toMatchObject({ statusCode: 404 });
    expect(Historial.create).not.toHaveBeenCalled();
  });
  test('rechaza sobrescritura de una revisión desactualizada', async () => {
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, confirmado: true, precios_anteriores: { precio_costo_unidad: 100, precio_venta_unidad: 140 } })).rejects.toMatchObject({ statusCode: 409 });
    expect(Historial.create).not.toHaveBeenCalled();
  });
  test('cada lectura bloqueada usa los valores vigentes para el siguiente historial', async () => {
    await servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, confirmado: true });
    repuesto.precio_venta_unidad = '160.00';
    await servicio.actualizarPrecios(clave, { precio_venta_unidad: 170, confirmado: true });
    expect(Historial.create.mock.calls[1][0]).toMatchObject({ venta_anterior: '160.00', venta_nueva: 170 });
  });
  test('fallo del historial propaga error y revierte la transacción sin actualizar precios', async () => {
    Historial.create.mockRejectedValue(new Error('historial falló'));
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, confirmado: true })).rejects.toThrow('historial falló');
    expect(transaction.rollback).toHaveBeenCalled(); expect(transaction.commit).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
  });
  test('fallo del precio revierte la misma transacción que insertó historial', async () => {
    repuesto.update.mockRejectedValue(new Error('precio falló'));
    await expect(servicio.actualizarPrecios(clave, { precio_venta_unidad: 160, confirmado: true })).rejects.toThrow('precio falló');
    expect(transaction.rollback).toHaveBeenCalled(); expect(transaction.commit).not.toHaveBeenCalled();
    expect(Historial.create.mock.calls[0][1].transaction).toBe(repuesto.update.mock.calls[0][1].transaction);
  });
  test('PUT general no admite precios, incluso si no cambian', async () => {
    await expect(servicio.actualizarDatos(clave, { descripcion: 'Filtro', precio_costo_unidad: 100 })).rejects.toMatchObject({ statusCode: 400 });
    expect(repuesto.update).not.toHaveBeenCalled(); expect(Historial.create).not.toHaveBeenCalled();
  });
  test('edición general no escribe precios ni fecha específica', async () => {
    await servicio.actualizarDatos(clave, { descripcion: ' Filtro ', stock_minimo: 5, fecha_actualizacion_precios: new Date() });
    expect(repuesto.update).toHaveBeenCalledWith({ descripcion: 'Filtro', stock_minimo: 5 }, { transaction });
    expect(Historial.create).not.toHaveBeenCalled();
  });
});

describe('Configuración persistente', () => {
  test('recupera el recargo guardado y admite cero', async () => {
    const config = { porcentaje_recargo: '25.00', update: jest.fn().mockResolvedValue({ porcentaje_recargo: '0.00' }) };
    Configuracion.findByPk.mockResolvedValue(config);
    expect(await servicio.consultarConfiguracion()).toBe(config);
    expect(await servicio.guardarRecargo({ porcentaje_recargo: 0, confirmado: true })).toEqual({ porcentaje_recargo: '0.00' });
    expect(config.update).toHaveBeenCalledWith({ porcentaje_recargo: 0 });
    expect(Historial.create).not.toHaveBeenCalled(); expect(repuesto.update).not.toHaveBeenCalled();
  });
  test('rechaza guardar sin confirmar', async () => {
    await expect(servicio.guardarRecargo({ porcentaje_recargo: 10 })).rejects.toMatchObject({ statusCode: 400 });
    expect(Configuracion.findByPk).not.toHaveBeenCalled();
  });
  test('informa configuración faltante sin inventar un valor', async () => {
    Configuracion.findByPk.mockResolvedValue(null);
    await expect(servicio.consultarConfiguracion()).rejects.toMatchObject({ statusCode: 503 });
  });
});
