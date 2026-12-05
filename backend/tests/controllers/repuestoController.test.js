jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/config/database', () => ({ transaction: jest.fn(async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } })) }));
jest.mock('../../src/models/HistorialPrecioRepuesto', () => ({ create: jest.fn() }));
jest.mock('../../src/models/ConfiguracionPrecios', () => ({}));
// Pruebas sin PostgreSQL: mock del modelo para proteger la lógica de baja y listado.
jest.mock('../../src/models/Repuesto_Insumo', () => ({
  findOne: jest.fn(),
  findAll: jest.fn(),
  create: jest.fn(),
}));

const Repuesto = require('../../src/models/Repuesto_Insumo');
const {
  createRepuestoInsumo, listarRepuestosInsumos, getRepuestoInsumo,
  updateRepuestoInsumo, deleteRepuestoInsumo,
} = require('../../src/controllers/repuestoController');

const ejecutar = async (handler, params = {}, body = {}) => {
  const req = { params, body };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const next = jest.fn();
  await handler(req, res, next);
  return { res, next };
};

const identidad = { codigo: 'REP-001', cuit_proveedor: '20123456789' };
const activo = () => ({
  ...identidad, activo: true, es_fraccionable: false,
  stock_actual: '4.00', stock_minimo: '2.00',
  update: jest.fn().mockResolvedValue(undefined),
  destroy: jest.fn(),
});

beforeEach(() => jest.clearAllMocks());

describe('Repuestos/Insumos: catálogo y baja lógica', () => {
  test('GET /repuestos lista únicamente activos', async () => {
    Repuesto.findAll.mockResolvedValue([activo()]);
    const { res } = await ejecutar(listarRepuestosInsumos);
    expect(Repuesto.findAll).toHaveBeenCalledWith(expect.objectContaining({ where: { activo: true } }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  test('GET por clave compuesta exige activo', async () => {
    Repuesto.findOne.mockResolvedValue(activo());
    const { res } = await ejecutar(getRepuestoInsumo, identidad);
    expect(Repuesto.findOne).toHaveBeenCalledWith({ where: { ...identidad, activo: true } });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('DELETE desactiva la fila SIN borrarla físicamente', async () => {
    const repuesto = activo();
    Repuesto.findOne.mockResolvedValue(repuesto);
    const { res } = await ejecutar(deleteRepuestoInsumo, identidad);
    expect(repuesto.update).toHaveBeenCalledWith({ activo: false }, expect.objectContaining({ transaction: expect.any(Object) }));
    expect(repuesto.destroy).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('DELETE de un registro ya inactivo devuelve 404', async () => {
    Repuesto.findOne.mockResolvedValue(null);
    const { next } = await ejecutar(deleteRepuestoInsumo, identidad);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });

  test('PUT solo modifica registros activos', async () => {
    const repuesto = activo();
    Repuesto.findOne.mockResolvedValue(repuesto);
    const { res } = await ejecutar(updateRepuestoInsumo, identidad, { descripcion: 'Filtro actualizado' });
    expect(Repuesto.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { ...identidad, activo: true }, lock: 'UPDATE' }));
    expect(repuesto.update).toHaveBeenCalledWith({ descripcion: 'Filtro actualizado' }, expect.objectContaining({ transaction: expect.any(Object) }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('PUT rechaza stock negativo', async () => {
    const repuesto = activo();
    Repuesto.findOne.mockResolvedValue(repuesto);
    const { next } = await ejecutar(updateRepuestoInsumo, identidad, { stock_actual: -1 });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
    expect(repuesto.update).not.toHaveBeenCalled();
  });

  test('POST no reutiliza la clave compuesta de un registro inactivo', async () => {
    Repuesto.findOne.mockResolvedValue({ ...identidad, activo: false });
    const { res } = await ejecutar(createRepuestoInsumo, {}, {
      ...identidad, descripcion: 'Filtro', unidad_medida: 'Unidad', es_fraccionable: false,
      stock_actual: 0, stock_minimo: 0, precio_costo_unidad: 100, precio_venta_unidad: 150,
    });
    expect(res.status).toHaveBeenCalledWith(409);
    expect(Repuesto.create).not.toHaveBeenCalled();
  });
});
