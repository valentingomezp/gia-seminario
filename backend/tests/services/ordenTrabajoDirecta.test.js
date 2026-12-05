// OT directa (mantenimiento rápido): genera la OT sin presupuesto previo. Por dentro registra un
// presupuesto ya Aprobado con las mismas líneas, para conservar la trazabilidad. Modelos simulados.
jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/models', () => ({
  sequelize: { transaction: jest.fn() },
  Cliente: { findOne: jest.fn(), findByPk: jest.fn() },
  Vehiculo: { findOne: jest.fn(), findByPk: jest.fn() },
  Estado: { findByPk: jest.fn(), findOne: jest.fn(), obtenerPorNombre: jest.fn() },
  Presupuesto: { create: jest.fn(), findAll: jest.fn(), findByPk: jest.fn() },
  DetalleServicio: { bulkCreate: jest.fn(), findAll: jest.fn() },
  DetalleRepuestoInsumo: { bulkCreate: jest.fn(), findAll: jest.fn() },
  RepuestoInsumo: { findAll: jest.fn() },
  Servicio: { findAll: jest.fn() },
  OrdenTrabajo: { create: jest.fn(), findOne: jest.fn(), findByPk: jest.fn() },
  DetalleOtServicio: { bulkCreate: jest.fn() },
  DetalleOtRepuesto: { bulkCreate: jest.fn() },
  HistorialEstadoOt: { create: jest.fn() }
}));

const models = require('../../src/models');
const { generarOrdenDirecta, DIAGNOSTICO_OT_DIRECTA } = require('../../src/services/ordenTrabajoService');

const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const ESTADOS = {
  'Pendiente|OrdenTrabajo': { id: 1, nombre: 'Pendiente' },
  'Aprobado|Presupuesto': { id: 2, nombre: 'Aprobado' },
  'Pendiente|Presupuesto': { id: 3, nombre: 'Pendiente' }
};

const pedido = (extra = {}) => ({
  documento: ' 35123456 ',
  patente: 'ab123cd',
  motivo: 'Cambio de aceite y filtro',
  kilometraje: 85000,
  nivel_combustible: '1/2',
  servicios: [{ servicio_id: 4, cantidad: 1 }],
  repuestos: [{ codigo: 'FIL-01', cuit_proveedor: '30111111118', cantidad: 1 }],
  observaciones: 'Cliente espera en el taller',
  ...extra
});

let articulo;
beforeEach(() => {
  jest.resetAllMocks();
  models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
  models.Estado.obtenerPorNombre.mockImplementation(async (nombre, ambito) => ESTADOS[`${nombre}|${ambito}`]);
  models.Cliente.findOne.mockResolvedValue({ id: 10, activo: true });
  models.Cliente.findByPk.mockResolvedValue({ id: 10, activo: true });
  models.Vehiculo.findOne.mockResolvedValue({ id: 20, cliente_id: 10, activo: true, patente: 'AB123CD' });
  models.Vehiculo.findByPk.mockResolvedValue({ id: 20, activo: true, patente: 'AB123CD' });
  models.OrdenTrabajo.findOne.mockResolvedValue(null); // sin OT abierta
  models.Presupuesto.findAll.mockResolvedValue([]); // sin ingreso pendiente
  models.Servicio.findAll.mockResolvedValue([{ id: 4, nombre: 'Cambio de aceite', precio_base: '1000.00', activo: true }]);
  articulo = {
    codigo: 'FIL-01', cuit_proveedor: '30111111118', descripcion: 'Filtro de aceite',
    precio_venta_unidad: '500.00', stock_actual: '5.00', es_fraccionable: false, activo: true
  };
  models.RepuestoInsumo.findAll.mockResolvedValue([articulo]);
  models.Presupuesto.create.mockResolvedValue({ id: 77, cliente_id: 10, vehiculo_id: 20 });
  models.OrdenTrabajo.create.mockResolvedValue({ id: 50 });
  models.OrdenTrabajo.findByPk.mockResolvedValue({
    toJSON: () => ({
      id: 50,
      presupuesto_id: 77,
      estado: { nombre: 'Pendiente' },
      presupuesto: { id: 77, diagnostico: DIAGNOSTICO_OT_DIRECTA },
      servicios: [], repuestos: [], historial: []
    })
  });
});

it('genera la OT sin presupuesto previo y registra un presupuesto interno ya aprobado', async () => {
  const { data } = await generarOrdenDirecta(pedido());

  expect(models.Presupuesto.create).toHaveBeenCalledWith(expect.objectContaining({
    cliente_id: 10,
    vehiculo_id: 20,
    estado_id: 2, // Aprobado
    motivo: 'Cambio de aceite y filtro',
    diagnostico: DIAGNOSTICO_OT_DIRECTA,
    kilometraje: 85000,
    nivel_combustible: '1/2'
  }), { transaction });
  expect(models.DetalleServicio.bulkCreate).toHaveBeenCalledWith([expect.objectContaining({
    presupuesto_id: 77, servicio_id: 4, nombre: 'Cambio de aceite', precio_unitario_historico: 1000, subtotal: 1000
  })], { transaction });
  expect(models.DetalleRepuestoInsumo.bulkCreate).toHaveBeenCalledWith([expect.objectContaining({
    presupuesto_id: 77, codigo_repuesto: 'FIL-01', descripcion: 'Filtro de aceite', precio_unitario_historico: 500, subtotal: 500
  })], { transaction });
  expect(models.OrdenTrabajo.create).toHaveBeenCalledWith(expect.objectContaining({
    presupuesto_id: 77, cliente_id: 10, vehiculo_id: 20, estado_id: 1, observaciones: 'Cliente espera en el taller'
  }), { transaction });
  expect(models.DetalleOtRepuesto.bulkCreate).toHaveBeenCalledWith([expect.objectContaining({
    orden_trabajo_id: 50, codigo_repuesto: 'FIL-01', stock_descontado: false
  })], { transaction });
  expect(models.HistorialEstadoOt.create).toHaveBeenCalledWith(expect.objectContaining({
    orden_trabajo_id: 50, estado_nuevo_id: 1, observacion: expect.stringContaining('forma directa')
  }), { transaction });
  expect(data).toMatchObject({ id: 50, es_directa: true });
});

it('busca cliente y vehículo normalizando DNI y patente', async () => {
  await generarOrdenDirecta(pedido());
  expect(models.Cliente.findOne).toHaveBeenCalledWith({ where: { documento: '35123456', activo: true }, transaction });
  expect(models.Vehiculo.findOne).toHaveBeenCalledWith({ where: { patente: 'AB123CD', activo: true }, transaction });
});

it('acepta una OT solo con servicios y sin datos de ingreso', async () => {
  await generarOrdenDirecta(pedido({ repuestos: [], kilometraje: undefined, nivel_combustible: undefined }));
  expect(models.Presupuesto.create).toHaveBeenCalledWith(
    expect.objectContaining({ kilometraje: null, nivel_combustible: null }), { transaction }
  );
  expect(models.DetalleRepuestoInsumo.bulkCreate).not.toHaveBeenCalled();
  expect(models.OrdenTrabajo.create).toHaveBeenCalled();
});

it('rechaza si el vehículo no pertenece al cliente', async () => {
  models.Vehiculo.findOne.mockResolvedValue({ id: 20, cliente_id: 99, activo: true, patente: 'AB123CD' });
  await expect(generarOrdenDirecta(pedido())).rejects.toMatchObject({ statusCode: 409 });
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('rechaza si el cliente no existe', async () => {
  models.Cliente.findOne.mockResolvedValue(null);
  await expect(generarOrdenDirecta(pedido())).rejects.toMatchObject({ statusCode: 404 });
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('rechaza si el vehículo ya tiene una OT abierta', async () => {
  models.OrdenTrabajo.findOne.mockResolvedValue({ id: 31 });
  await expect(generarOrdenDirecta(pedido())).rejects.toThrow(/ya tiene abierta la OT #31/);
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('rechaza si el vehículo tiene un ingreso pendiente, para no dejarlo colgado', async () => {
  models.Presupuesto.findAll.mockResolvedValue([{ id: 12, detalleServicios: [], detalleRepuestos: [] }]);
  await expect(generarOrdenDirecta(pedido())).rejects.toThrow(/ingreso #12/);
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('rechaza servicios dados de baja', async () => {
  models.Servicio.findAll.mockResolvedValue([]);
  await expect(generarOrdenDirecta(pedido())).rejects.toMatchObject({ statusCode: 404 });
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('rechaza cantidades con decimales en repuestos no fraccionables', async () => {
  await expect(generarOrdenDirecta(pedido({ repuestos: [{ codigo: 'FIL-01', cuit_proveedor: '30111111118', cantidad: 1.5 }] })))
    .rejects.toMatchObject({ statusCode: 400 });
  expect(models.Presupuesto.create).not.toHaveBeenCalled();
});

it('sin stock suficiente no genera la OT (la transacción se deshace)', async () => {
  articulo.stock_actual = '0.00';
  await expect(generarOrdenDirecta(pedido())).rejects.toMatchObject({ statusCode: 409, errores: [expect.stringContaining('FIL-01')] });
  expect(models.OrdenTrabajo.create).not.toHaveBeenCalled();
});
