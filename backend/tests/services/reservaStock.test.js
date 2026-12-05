// SCRUM-164: reserva de repuestos en Órdenes de Trabajo.
// Los repuestos de una OT abierta quedan reservados: siguen en el stock físico pero no están
// disponibles para otra OT. Se descuentan al finalizar y la reserva se libera al cancelar.
jest.mock('../../src/config/database', () => ({ query: jest.fn() }));
jest.mock('../../src/models', () => ({
  sequelize: { transaction: jest.fn() },
  Cliente: { findOne: jest.fn(), findByPk: jest.fn() },
  Vehiculo: { findOne: jest.fn(), findByPk: jest.fn() },
  Estado: { findByPk: jest.fn(), findOne: jest.fn(), obtenerPorNombre: jest.fn() },
  Presupuesto: { create: jest.fn(), findAll: jest.fn(), findByPk: jest.fn() },
  DetalleServicio: { bulkCreate: jest.fn(), findAll: jest.fn() },
  DetalleRepuestoInsumo: { bulkCreate: jest.fn(), findAll: jest.fn() },
  RepuestoInsumo: { findAll: jest.fn(), findOne: jest.fn() },
  Servicio: { findAll: jest.fn(), findOne: jest.fn() },
  OrdenTrabajo: { create: jest.fn(), findOne: jest.fn(), findByPk: jest.fn() },
  DetalleOtServicio: { bulkCreate: jest.fn(), findOne: jest.fn(), max: jest.fn(), create: jest.fn() },
  DetalleOtRepuesto: { bulkCreate: jest.fn(), findOne: jest.fn(), max: jest.fn(), create: jest.fn(), findAll: jest.fn(), update: jest.fn(), count: jest.fn() },
  HistorialEstadoOt: { create: jest.fn() }
}));

const db = require('../../src/config/database');
const models = require('../../src/models');
const reserva = require('../../src/services/reservaStockService');
const { generarOrdenDirecta, obtenerDetalle, actualizarEstado, DIAGNOSTICO_OT_DIRECTA } = require('../../src/services/ordenTrabajoService');
const { agregarRepuesto } = require('../../src/services/adicionalOtService');

const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const filtro = { codigo: 'FIL-01', cuit_proveedor: '30111111118' };
// Lo que devuelve la consulta de reservas: cantidad apartada por OT abiertas.
const reservado = (cantidad) => db.query.mockResolvedValue([{ codigo: 'FIL-01', cuit_proveedor: '30111111118', reservado: cantidad }]);

beforeEach(() => {
  jest.resetAllMocks();
  db.query.mockResolvedValue([]);
});

describe('cálculo de stock reservado y disponible', () => {
  it('consulta solo líneas sin descontar de OT abiertas, agrupadas por artículo', async () => {
    reservado('3.50');
    const reservas = await reserva.reservasPorArticulo([filtro], { transaction, excluirOt: 9 });
    const [sql, opciones] = db.query.mock.calls[0];
    expect(sql).toContain('d.stock_descontado = false');
    expect(sql).toContain('GROUP BY d.codigo_repuesto, d.cuit_proveedor');
    expect(sql).toContain('d.orden_trabajo_id <> :excluirOt');
    expect(opciones.replacements).toMatchObject({
      ambito: 'OrdenTrabajo', abiertos: ['Pendiente', 'En proceso', 'En espera', 'Lista para retirar'], codigos: ['FIL-01'], excluirOt: 9
    });
    expect(opciones.transaction).toBe(transaction);
    expect(reservas.get('FIL-01|30111111118')).toBe(350n);
  });

  it('sin artículos no consulta la base', async () => {
    expect((await reserva.reservasPorArticulo([])).size).toBe(0);
    expect(db.query).not.toHaveBeenCalled();
  });

  it('disponible = stock - reservado, sin bajar de cero', () => {
    const reservas = new Map([['FIL-01|30111111118', 400n]]);
    expect(reserva.conDisponibilidad({ ...filtro, stock_actual: '10.00' }, reservas))
      .toMatchObject({ stock_actual: '10.00', stock_reservado: '4.00', stock_disponible: '6.00' });
    expect(reserva.conDisponibilidad({ ...filtro, stock_actual: '3.00' }, reservas))
      .toMatchObject({ stock_reservado: '4.00', stock_disponible: '0.00' });
    expect(reserva.conDisponibilidad({ codigo: 'OTRO', cuit_proveedor: '1', stock_actual: '2.50' }, reservas))
      .toMatchObject({ stock_reservado: '0.00', stock_disponible: '2.50' });
  });

  it('lista las OT que tienen reservado un artículo', async () => {
    db.query.mockResolvedValue([{ orden_trabajo_id: '12', estado: 'En proceso', fecha_generacion: '2026-11-20', patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos', apellido: 'Pérez', nombre: 'Ana', cantidad: '2.00' }]);
    expect(await reserva.listarReservas(filtro)).toEqual([{
      orden_trabajo_id: 12, estado: 'En proceso', fecha_generacion: '2026-11-20', cantidad: 2,
      vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' }, cliente: { apellido: 'Pérez', nombre: 'Ana' }
    }]);
    expect(db.query.mock.calls[0][1].replacements).toMatchObject({ codigo: 'FIL-01', cuit: '30111111118' });
  });
});

describe('generar una OT reserva sus repuestos', () => {
  const ESTADOS = {
    'Pendiente|OrdenTrabajo': { id: 1, nombre: 'Pendiente' },
    'Aprobado|Presupuesto': { id: 2, nombre: 'Aprobado' },
    'Pendiente|Presupuesto': { id: 3, nombre: 'Pendiente' }
  };
  const pedido = (cantidad) => ({
    documento: '35123456', patente: 'AB123CD', motivo: 'Cambio de filtro', servicios: [],
    repuestos: [{ ...filtro, cuit_proveedor: filtro.cuit_proveedor, cantidad }]
  });

  beforeEach(() => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    models.Estado.obtenerPorNombre.mockImplementation(async (nombre, ambito) => ESTADOS[`${nombre}|${ambito}`]);
    models.Cliente.findOne.mockResolvedValue({ id: 10, activo: true });
    models.Cliente.findByPk.mockResolvedValue({ id: 10, activo: true });
    models.Vehiculo.findOne.mockResolvedValue({ id: 20, cliente_id: 10, activo: true, patente: 'AB123CD' });
    models.Vehiculo.findByPk.mockResolvedValue({ id: 20, activo: true, patente: 'AB123CD' });
    models.OrdenTrabajo.findOne.mockResolvedValue(null);
    models.Presupuesto.findAll.mockResolvedValue([]);
    models.Servicio.findAll.mockResolvedValue([]);
    models.RepuestoInsumo.findAll.mockResolvedValue([{
      ...filtro, descripcion: 'Filtro de aceite', precio_venta_unidad: '500.00', stock_actual: '5.00', es_fraccionable: false, activo: true
    }]);
    models.Presupuesto.create.mockResolvedValue({ id: 77, cliente_id: 10, vehiculo_id: 20 });
    models.OrdenTrabajo.create.mockResolvedValue({ id: 50 });
    models.OrdenTrabajo.findByPk.mockResolvedValue({
      toJSON: () => ({ id: 50, estado: { nombre: 'Pendiente' }, presupuesto: { diagnostico: DIAGNOSTICO_OT_DIRECTA }, servicios: [], repuestos: [], historial: [] })
    });
  });

  it('permite generar si alcanza lo disponible (stock 5, reservado 3, pide 2)', async () => {
    reservado('3.00');
    await generarOrdenDirecta(pedido(2));
    expect(models.DetalleOtRepuesto.bulkCreate).toHaveBeenCalledWith(
      [expect.objectContaining({ codigo_repuesto: 'FIL-01', cantidad: 2, stock_descontado: false })], { transaction }
    );
  });

  it('rechaza si lo reservado por otras OT deja poco disponible (stock 5, reservado 4, pide 2)', async () => {
    reservado('4.00');
    await expect(generarOrdenDirecta(pedido(2))).rejects.toMatchObject({
      statusCode: 409,
      errores: [expect.stringContaining('hay 1 disponibles (stock 5, reservado en otras OT 4)')]
    });
    expect(models.OrdenTrabajo.create).not.toHaveBeenCalled();
  });
});

describe('estado de cada repuesto en el detalle de la OT', () => {
  const detalle = (estado, repuestos) => models.OrdenTrabajo.findByPk.mockResolvedValue({
    toJSON: () => ({ id: 5, estado: { nombre: estado }, presupuesto: {}, servicios: [], historial: [], repuestos })
  });
  const linea = (stock_descontado) => ({ id: 1, cantidad: '1.00', precio_unitario_historico: '10.00', subtotal: '10.00', stock_descontado });

  it.each([
    ['Pendiente', false, 'reservado'],
    ['En proceso', false, 'reservado'],
    ['En espera', false, 'reservado'],
    ['Lista para retirar', false, 'reservado'],
    ['Finalizada', true, 'descontado'],
    ['Cancelada', false, 'liberado'],
    ['Cancelada', true, 'descontado']
  ])('OT %s con stock_descontado=%p -> %s', async (estado, descontado, esperado) => {
    detalle(estado, [linea(descontado)]);
    const { repuestos } = await obtenerDetalle(5);
    expect(repuestos[0].estado_stock).toBe(esperado);
  });
});

describe('cancelar una OT libera la reserva', () => {
  it('informa reservaLiberada cuando había repuestos sin usar', async () => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    const orden = { id: 7, estado_id: 2, update: jest.fn() };
    models.OrdenTrabajo.findByPk.mockImplementation(async (_id, opciones) => (opciones?.lock ? orden : {
      toJSON: () => ({ id: 7, estado: { nombre: 'Cancelada' }, presupuesto: {}, servicios: [], repuestos: [], historial: [] })
    }));
    models.Estado.findByPk.mockResolvedValue({ id: 2, nombre: 'En proceso' });
    models.Estado.obtenerPorNombre.mockResolvedValue({ id: 5, nombre: 'Cancelada' });
    models.DetalleOtRepuesto.count.mockResolvedValue(2);

    const resultado = await actualizarEstado(7, { estado: 'Cancelada' });
    expect(resultado.reservaLiberada).toBe(true);
    // No se toca el stock físico: lo reservado nunca salió.
    expect(models.RepuestoInsumo.findAll).not.toHaveBeenCalled();
  });
});

describe('un repuesto adicional también respeta lo reservado', () => {
  const uuid = 'b1b08ad2-45d7-4da2-bafd-87475d6c2177';
  const datos = { solicitud_id: uuid, codigo_repuesto: 'FIL-01', cuit_proveedor: '30111111118', cantidad: 2, precio_unitario_esperado: 150, unidad_medida_esperada: 'Unidad', es_fraccionable_esperado: false };

  beforeEach(() => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    models.sequelize.query = jest.fn();
    models.OrdenTrabajo.findByPk.mockResolvedValue({ id: 7, estado_id: 3 });
    models.Estado.findByPk.mockResolvedValue({ nombre: 'En proceso', ambito: 'OrdenTrabajo' });
    models.RepuestoInsumo.findOne.mockResolvedValue({
      ...filtro, descripcion: 'Filtro', activo: true, precio_venta_unidad: '150.00', stock_actual: '5.00', es_fraccionable: false, unidad_medida: 'Unidad'
    });
    models.DetalleOtRepuesto.max.mockResolvedValue(1);
  });

  it('rechaza si el stock está reservado por otras OT', async () => {
    reservado('4.00');
    await expect(agregarRepuesto(7, datos)).rejects.toMatchObject({ statusCode: 409, codigo: 'STOCK_INSUFICIENTE' });
    expect(models.DetalleOtRepuesto.create).not.toHaveBeenCalled();
  });

  it('lo registra (y queda reservado) si alcanza lo disponible', async () => {
    reservado('3.00');
    models.OrdenTrabajo.findByPk.mockResolvedValueOnce({ id: 7, estado_id: 3 }).mockResolvedValue({
      toJSON: () => ({ id: 7, estado: { nombre: 'En proceso' }, presupuesto: {}, servicios: [], repuestos: [], historial: [] })
    });
    await agregarRepuesto(7, datos);
    expect(models.DetalleOtRepuesto.create).toHaveBeenCalledWith(expect.objectContaining({ cantidad: 2, stock_descontado: false }), { transaction });
  });
});
