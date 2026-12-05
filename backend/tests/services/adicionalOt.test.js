jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/models', () => ({
  sequelize: { transaction: jest.fn(), query: jest.fn() },
  Cliente: { findByPk: jest.fn() }, Vehiculo: { findByPk: jest.fn() },
  Presupuesto: { findByPk: jest.fn() }, DetalleServicio: { findAll: jest.fn() }, DetalleRepuestoInsumo: { findAll: jest.fn() },
  OrdenTrabajo: { findByPk: jest.fn(), findOne: jest.fn(), create: jest.fn() }, Estado: { findByPk: jest.fn(), obtenerPorNombre: jest.fn() },
  Servicio: { findOne: jest.fn() }, RepuestoInsumo: { findOne: jest.fn(), findAll: jest.fn() },
  DetalleOtServicio: { findOne: jest.fn(), max: jest.fn(), create: jest.fn(), bulkCreate: jest.fn() },
  DetalleOtRepuesto: { findOne: jest.fn(), max: jest.fn(), create: jest.fn(), findAll: jest.fn(), update: jest.fn(), bulkCreate: jest.fn(), count: jest.fn() },
  HistorialEstadoOt: { create: jest.fn() }
}));
jest.mock('../../src/services/ordenTrabajoService', () => ({ obtenerDetalle: jest.fn() }));
const models = require('../../src/models');
const { obtenerDetalle } = require('../../src/services/ordenTrabajoService');
const { agregarServicio, agregarRepuesto } = require('../../src/services/adicionalOtService');
const uuid = 'b1b08ad2-45d7-4da2-bafd-87475d6c2177';
const servicio = (extra = {}) => ({ solicitud_id: uuid, servicio_id: 2, cantidad: 2, precio_unitario_esperado: 150, ...extra });
const repuesto = (extra = {}) => ({ solicitud_id: uuid, codigo_repuesto: 'R1', cuit_proveedor: '30000000001', cantidad: 2, precio_unitario_esperado: 150, unidad_medida_esperada: 'Unidad', es_fraccionable_esperado: false, ...extra });
const transaction = { LOCK: { UPDATE: 'UPDATE' } };
let articulo;
beforeEach(() => {
  jest.resetAllMocks();
  models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
  models.OrdenTrabajo.findByPk.mockResolvedValue({ id: 7, estado_id: 3 });
  models.Estado.findByPk.mockResolvedValue({ nombre: 'En proceso', ambito: 'OrdenTrabajo' });
  models.Servicio.findOne.mockResolvedValue({ id: 2, nombre: 'Cambio de aceite', activo: true, precio_base: '150.00' });
  articulo = { codigo: 'R1', cuit_proveedor: '30000000001', descripcion: 'Filtro', activo: true, precio_venta_unidad: '150.00', stock_actual: '10.00', es_fraccionable: false, unidad_medida: 'Unidad', update: jest.fn() };
  models.RepuestoInsumo.findOne.mockResolvedValue(articulo);
  models.DetalleOtServicio.max.mockResolvedValue(3);
  models.DetalleOtRepuesto.max.mockResolvedValue(1);
  obtenerDetalle.mockResolvedValue({ id: 7, totales: { total: 300 } });
});

it('congela servicio, numera bajo bloqueo y usa el total del detalle compartido', async () => {
  expect(await agregarServicio(7, servicio())).toEqual({ data: { id: 7, totales: { total: 300 } }, repetido: false });
  expect(models.OrdenTrabajo.findByPk).toHaveBeenCalledWith(7, { transaction, lock: 'UPDATE' });
  expect(models.Servicio.findOne).toHaveBeenCalledWith({ where: { id: 2 }, transaction, lock: 'UPDATE' });
  expect(models.DetalleOtServicio.create).toHaveBeenCalledWith({ orden_trabajo_id: 7, numero_item: 4, servicio_id: 2, nombre: 'Cambio de aceite', cantidad: 2, precio_unitario_historico: 150, subtotal: 300, recargo_descuento: 0, es_adicional: true, solicitud_id: uuid }, { transaction });
  expect(models.DetalleOtRepuesto.create).not.toHaveBeenCalled();
});
it('repuesto: registra una línea pendiente bajo transacción sin descontar stock', async () => {
  await agregarRepuesto(7, repuesto());
  expect(models.DetalleOtRepuesto.create).toHaveBeenCalledWith(expect.objectContaining({ numero_item: 2, codigo_repuesto: 'R1', cuit_proveedor: '30000000001', descripcion: 'Filtro', precio_unitario_historico: 150, subtotal: 300, es_adicional: true }), { transaction });
  expect(articulo.update).not.toHaveBeenCalled();
  const insertada = models.DetalleOtRepuesto.create.mock.calls[0][0];
  expect(insertada.stock_descontado).toBe(false);
  expect(insertada).not.toHaveProperty('createdAt');
  expect(insertada).not.toHaveProperty('costo_unitario_historico');
});
it.each(['En proceso', 'En espera'])('permite %s', async (nombre) => {
  models.Estado.findByPk.mockResolvedValue({ nombre, ambito: 'OrdenTrabajo' });
  await expect(agregarServicio(7, servicio())).resolves.toHaveProperty('repetido', false);
});
it.each(['Pendiente', 'Finalizada', 'Cancelada'])('bloquea %s sin escribir', async (nombre) => {
  models.Estado.findByPk.mockResolvedValue({ nombre, ambito: 'OrdenTrabajo' });
  await expect(agregarRepuesto(7, repuesto())).rejects.toMatchObject({ statusCode: 409, codigo: 'ESTADO_NO_PERMITIDO' });
  expect(articulo.update).not.toHaveBeenCalled();
  expect(models.DetalleOtRepuesto.create).not.toHaveBeenCalled();
});
it.each([0, -1, 1.001, '2', null, 100000000, NaN, Infinity])('rechaza cantidad %s antes de abrir transacción', async (cantidad) => {
  await expect(agregarRepuesto(7, repuesto({ cantidad }))).rejects.toHaveProperty('statusCode', 400);
  expect(models.sequelize.transaction).not.toHaveBeenCalled();
});
it('servicio exige cantidad entera', async () => {
  await expect(agregarServicio(7, servicio({ cantidad: 0.5 }))).rejects.toHaveProperty('statusCode', 400);
});
it('no existe OT', async () => {
  models.OrdenTrabajo.findByPk.mockResolvedValue(null);
  await expect(agregarServicio(7, servicio())).rejects.toHaveProperty('statusCode', 404);
});
it.each([null, { activo: false }])('rechaza servicio inexistente/inactivo %p', async (concepto) => {
  models.Servicio.findOne.mockResolvedValue(concepto);
  await expect(agregarServicio(7, servicio())).rejects.toHaveProperty('statusCode', 404);
});
it.each([null, { activo: false }])('rechaza repuesto inexistente/inactivo %p', async (concepto) => {
  models.RepuestoInsumo.findOne.mockResolvedValue(concepto);
  await expect(agregarRepuesto(7, repuesto())).rejects.toHaveProperty('statusCode', 404);
});
it('stock insuficiente no escribe', async () => {
  articulo.stock_actual = '1.00';
  await expect(agregarRepuesto(7, repuesto())).rejects.toHaveProperty('codigo', 'STOCK_INSUFICIENTE');
  expect(models.DetalleOtRepuesto.create).not.toHaveBeenCalled();
  expect(articulo.update).not.toHaveBeenCalled();
});
it('registra fracciones sin consumir el saldo vigente', async () => {
  Object.assign(articulo, { es_fraccionable: true, stock_actual: '0.30', unidad_medida: 'Litro' });
  await agregarRepuesto(7, repuesto({ cantidad: 0.1, unidad_medida_esperada: 'Litro', es_fraccionable_esperado: true }));
  expect(articulo.update).not.toHaveBeenCalled();
  expect(models.DetalleOtRepuesto.create).toHaveBeenCalledWith(expect.objectContaining({ cantidad: 0.1, stock_descontado: false }), { transaction });
});
it('no fraccionable rechaza fracciones', async () => {
  await expect(agregarRepuesto(7, repuesto({ cantidad: 0.5 }))).rejects.toHaveProperty('statusCode', 400);
});
it('cambio de unidad exige revisar', async () => {
  await expect(agregarRepuesto(7, repuesto({ unidad_medida_esperada: 'Litro' }))).rejects.toHaveProperty('codigo', 'UNIDAD_CAMBIADA');
});
it.each([agregarServicio, agregarRepuesto])('cambio de precio devuelve nuevo importe sin alta', async (agregar) => {
  const datos = agregar === agregarServicio ? servicio() : repuesto();
  datos.precio_unitario_esperado = 100;
  await expect(agregar(7, datos)).rejects.toMatchObject({ codigo: 'PRECIO_CAMBIADO', precio_unitario_actual: 150, statusCode: 409 });
  expect(models.DetalleOtServicio.create).not.toHaveBeenCalled();
  expect(models.DetalleOtRepuesto.create).not.toHaveBeenCalled();
});
it('reconoce UUID confirmado antes de validar estado, stock o catálogo', async () => {
  models.DetalleOtRepuesto.findOne.mockResolvedValue({ orden_trabajo_id: 7, codigo_repuesto: 'R1', cuit_proveedor: '30000000001', cantidad: '2.00', precio_unitario_historico: '150.00' });
  expect(await agregarRepuesto(7, repuesto({ solicitud_id: uuid.toUpperCase() }))).toHaveProperty('repetido', true);
  expect(models.OrdenTrabajo.findByPk).not.toHaveBeenCalled();
  expect(articulo.update).not.toHaveBeenCalled();
  expect(models.sequelize.query).toHaveBeenCalledWith(expect.stringContaining('bloqueos_solicitud'), expect.objectContaining({ transaction, replacements: { id: require('../../src/database/bloqueos').filaDeBloqueo(uuid) } }));
});
it.each([{ cantidad: 3 }, { codigo_repuesto: 'OTRO' }, { precio_unitario_esperado: 149 }])('UUID con otro contenido no duplica %p', async (extra) => {
  models.DetalleOtRepuesto.findOne.mockResolvedValue({ orden_trabajo_id: 7, ...repuesto(), precio_unitario_historico: 150 });
  await expect(agregarRepuesto(7, repuesto(extra))).rejects.toHaveProperty('codigo', 'SOLICITUD_CONFLICTO');
});
it('UUID no se puede usar en otro tipo ni OT', async () => {
  models.DetalleOtServicio.findOne.mockResolvedValue({ orden_trabajo_id: 7, ...servicio(), precio_unitario_historico: 150 });
  await expect(agregarRepuesto(7, repuesto())).rejects.toHaveProperty('codigo', 'SOLICITUD_CONFLICTO');
  await expect(agregarServicio(8, servicio())).rejects.toHaveProperty('codigo', 'SOLICITUD_CONFLICTO');
});
it('desborde monetario no intenta persistir', async () => {
  await expect(agregarServicio(7, servicio({ cantidad: 99999999 }))).rejects.toHaveProperty('statusCode', 400);
  expect(models.DetalleOtServicio.create).not.toHaveBeenCalled();
});
it('propaga fallo de inserción dentro de la transacción, sin leer un éxito', async () => {
  models.DetalleOtRepuesto.create.mockRejectedValue(new Error('fallo SQL'));
  await expect(agregarRepuesto(7, repuesto())).rejects.toThrow('fallo SQL');
  expect(obtenerDetalle).not.toHaveBeenCalled();
});

// Servicio real de cierre sobre modelos simulados: no importa ni conecta la base.
describe('SCRUM-25: cierre y cancelación con modelos simulados', () => {
  const { actualizarEstado, generarOrden } = jest.requireActual('../../src/services/ordenTrabajoService');
  let orden;
  let lineas;
  beforeEach(() => {
    articulo.stock_minimo = '2.00';
    orden = { id: 7, estado_id: 3, update: jest.fn() };
    models.OrdenTrabajo.findByPk.mockImplementation(async (_id, opciones) => opciones.include
      ? { toJSON: () => ({ id: 7, estado: { nombre: 'Finalizada' }, servicios: [], repuestos: [], historial: [] }) }
      : orden);
    models.Estado.obtenerPorNombre.mockResolvedValue({ id: 4 });
    models.RepuestoInsumo.findAll.mockResolvedValue([articulo]);
    lineas = [{ id: 1, codigo_repuesto: 'R1', cuit_proveedor: '30000000001', cantidad: '2.00', stock_descontado: false }];
    models.DetalleOtRepuesto.findAll.mockImplementation(async ({ where }) => lineas.filter(l =>
      where.stock_descontado === undefined || l.stock_descontado === where.stock_descontado));
  });

  it('generación conserva la comprobación de stock y copia originales pendientes sin consumo', async () => {
    models.Presupuesto.findByPk.mockResolvedValue({ id: 11, estado_id: 21, vehiculo_id: 3, cliente_id: 2 });
    models.Estado.findByPk.mockResolvedValue({ nombre: 'Aprobado' });
    models.Vehiculo.findByPk.mockResolvedValue({ id: 3, activo: true });
    models.Cliente.findByPk.mockResolvedValue({ id: 2, activo: true });
    models.OrdenTrabajo.create.mockResolvedValue({ id: 7 });
    models.DetalleServicio.findAll.mockResolvedValue([]);
    models.DetalleRepuestoInsumo.findAll.mockResolvedValue([{ ...lineas[0], numero_item: 1, descripcion: 'Filtro', precio_unitario_historico: '150.00', subtotal: '300.00' }]);
    const resultado = await generarOrden({ presupuesto_id: 11 });
    expect(resultado.advertencias).toEqual([]);
    expect(models.DetalleOtRepuesto.bulkCreate).toHaveBeenCalledWith([expect.objectContaining({ orden_trabajo_id: 7, stock_descontado: false, cantidad: '2.00', precio_unitario_historico: '150.00', subtotal: '300.00' })], { transaction });
    expect(articulo.update).not.toHaveBeenCalled();
    articulo.stock_actual = '1.00';
    models.OrdenTrabajo.create.mockClear();
    await expect(generarOrden({ presupuesto_id: 11 })).rejects.toHaveProperty('statusCode', 409);
    expect(models.OrdenTrabajo.create).not.toHaveBeenCalled();
  });

  it.each(['inexistente', 'cantidad inválida', 'stock incompatible'])('cierre rechaza artículo %s sin escrituras', async problema => {
    if (problema === 'inexistente') models.RepuestoInsumo.findAll.mockResolvedValue([]);
    if (problema === 'cantidad inválida') lineas[0].cantidad = '0.50';
    if (problema === 'stock incompatible') articulo.stock_actual = '-1.00';
    await expect(actualizarEstado(7, { estado: 'Finalizada' })).rejects.toHaveProperty('statusCode', 409);
    expect(articulo.update).not.toHaveBeenCalled();
    expect(orden.update).not.toHaveBeenCalled();
    expect(models.HistorialEstadoOt.create).not.toHaveBeenCalled();
  });

  it('agrupa originales y adicionales y marca solo las líneas pendientes en la misma transacción', async () => {
    lineas.push({ ...lineas[0], id: 2, es_adicional: true, cantidad: '3.00' }, { ...lineas[0], id: 3, cantidad: '9.00', stock_descontado: true });
    await actualizarEstado(7, { estado: 'Finalizada' });
    expect(articulo.update).toHaveBeenCalledTimes(1);
    expect(articulo.update).toHaveBeenCalledWith({ stock_actual: '5.00' }, { transaction });
    expect(models.DetalleOtRepuesto.update).toHaveBeenCalledWith({ stock_descontado: true }, { where: { id: [1, 2], stock_descontado: false }, transaction });
    const cambios = orden.update.mock.calls[0][0];
    expect(cambios.fecha_entrega).toBe(cambios.fecha_cierre);
    expect(cambios.fecha_entrega).toBeInstanceOf(Date);
    expect(orden.update.mock.calls[0][1]).toEqual({ transaction });
    expect(models.HistorialEstadoOt.create).toHaveBeenCalledWith(expect.objectContaining({ estado_nuevo_id: 4 }), { transaction });
  });

  it('stock insuficiente agrupado no escribe aunque cada línea individual alcance', async () => {
    articulo.stock_actual = '3.00';
    lineas.push({ ...lineas[0], id: 2 });
    await expect(actualizarEstado(7, { estado: 'Finalizada' })).rejects.toMatchObject({ statusCode: 409, errores: [expect.stringContaining('se necesitan 4.00')] });
    expect(articulo.update).not.toHaveBeenCalled();
    expect(orden.update).not.toHaveBeenCalled();
    expect(models.DetalleOtRepuesto.update).not.toHaveBeenCalled();
    expect(models.HistorialEstadoOt.create).not.toHaveBeenCalled();
  });

  it.each([{ datos: [] }, { datos: [{ id: 1, stock_descontado: true }] }])('sin pendientes entrega sin consultar ni escribir stock: $datos', async ({ datos }) => {
    lineas = datos;
    await actualizarEstado(7, { estado: 'Finalizada' });
    expect(models.RepuestoInsumo.findAll).not.toHaveBeenCalled();
    expect(articulo.update).not.toHaveBeenCalled();
    expect(models.DetalleOtRepuesto.update).not.toHaveBeenCalled();
    expect(orden.update).toHaveBeenCalledWith(expect.objectContaining({ fecha_entrega: expect.any(Date) }), { transaction });
  });

  it('cantidad fraccionaria conserva precisión y proveedor independiente', async () => {
    const otro = { ...articulo, cuit_proveedor: '30000000002', stock_actual: '0.30', es_fraccionable: true, update: jest.fn() };
    articulo.stock_actual = '0.30'; articulo.es_fraccionable = true;
    lineas = [{ ...lineas[0], cantidad: '0.10' }, { ...lineas[0], id: 2, cantidad: '0.20', cuit_proveedor: otro.cuit_proveedor }];
    models.RepuestoInsumo.findAll.mockResolvedValue([articulo, otro]);
    await actualizarEstado(7, { estado: 'Finalizada' });
    expect(articulo.update).toHaveBeenCalledWith({ stock_actual: '0.20' }, { transaction });
    expect(otro.update).toHaveBeenCalledWith({ stock_actual: '0.10' }, { transaction });
  });

  it.each(['En espera', 'Finalizada', 'Cancelada'])('no permite cierre desde %s ni vuelve a descontar', async (nombre) => {
    models.Estado.findByPk.mockResolvedValue({ nombre });
    await expect(actualizarEstado(7, { estado: 'Finalizada' })).rejects.toHaveProperty('statusCode', 409);
    expect(articulo.update).not.toHaveBeenCalled();
    expect(orden.update).not.toHaveBeenCalled();
  });

  it.each(['Pendiente', 'En proceso', 'En espera'])('cancelación nueva desde %s no modifica inventario', async (nombre) => {
    models.Estado.findByPk.mockResolvedValue({ nombre });
    await actualizarEstado(7, { estado: 'Cancelada', observacion: 'Desistió' });
    expect(articulo.update).not.toHaveBeenCalled();
    expect(orden.update.mock.calls[0][0]).not.toHaveProperty('stock_devuelto');
    expect(orden.update.mock.calls[0][0]).not.toHaveProperty('fecha_entrega');
  });

  it('cancelación pendiente devuelve solo históricos y no cambia su marcador', async () => {
    models.Estado.findByPk.mockResolvedValue({ nombre: 'Pendiente' });
    lineas.push({ ...lineas[0], id: 2, cantidad: '3.00', stock_descontado: true });
    await actualizarEstado(7, { estado: 'Cancelada', observacion: 'Desistió' });
    expect(articulo.update).toHaveBeenCalledWith({ stock_actual: '13.00' }, { transaction });
    expect(orden.update).toHaveBeenCalledWith(expect.objectContaining({ stock_devuelto: true }), { transaction });
    expect(models.DetalleOtRepuesto.update).not.toHaveBeenCalled();
  });

  it.each(['articulo', 'marcador', 'orden', 'historial'])('propaga el fallo de %s dentro de la transacción', async (punto) => {
    const destino = { articulo: articulo.update, marcador: models.DetalleOtRepuesto.update, orden: orden.update, historial: models.HistorialEstadoOt.create }[punto];
    destino.mockRejectedValueOnce(new Error('fallo SQL'));
    await expect(actualizarEstado(7, { estado: 'Finalizada' })).rejects.toThrow('fallo SQL');
    expect(models.OrdenTrabajo.findByPk).toHaveBeenCalledTimes(1); // No hay lectura de éxito post-COMMIT.
  });
});
