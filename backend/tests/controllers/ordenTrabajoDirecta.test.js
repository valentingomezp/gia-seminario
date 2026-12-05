// Ruta de la OT directa (mantenimiento rápido). El servicio se simula: acá se prueban la
// validación del pedido y la respuesta HTTP, sin base de datos.
jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/services/ordenTrabajoService', () => ({
  listarOrdenes: jest.fn(),
  listarHistorial: jest.fn(),
  listarPorGenerar: jest.fn(),
  obtenerDetalle: jest.fn(),
  generarOrden: jest.fn(),
  generarOrdenDirecta: jest.fn(),
  actualizarEstado: jest.fn()
}));
jest.mock('../../src/services/reporteOtService', () => ({ reporteCostos: jest.fn() }));

const express = require('express');
const request = require('supertest');
const service = require('../../src/services/ordenTrabajoService');

const app = express();
app.use(express.json());
app.use('/api/ordenes-trabajo', require('../../src/routes/ordenTrabajoRoutes'));
app.use((error, _req, res, _next) => res.status(500).json({ success: false, mensaje: error.message }));

const RUTA = '/api/ordenes-trabajo/directa';
const valido = (extra = {}) => ({
  documento: '35123456',
  patente: 'AB123CD',
  motivo: 'Cambio de aceite',
  servicios: [{ servicio_id: 4, cantidad: 1 }],
  repuestos: [],
  ...extra
});

beforeEach(() => {
  jest.resetAllMocks();
  service.generarOrdenDirecta.mockResolvedValue({ data: { id: 50, presupuesto_id: 77, es_directa: true }, advertencias: [] });
});

describe('POST /api/ordenes-trabajo/directa', () => {
  it('genera la OT y responde 201', async () => {
    const res = await request(app).post(RUTA).send(valido({ kilometraje: 85000, nivel_combustible: '1/2' }));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ success: true, data: { id: 50, es_directa: true } });
    expect(res.body.mensaje).toMatch(/#50 generada de forma directa/);
    expect(service.generarOrdenDirecta).toHaveBeenCalledWith(expect.objectContaining({ patente: 'AB123CD', kilometraje: 85000 }));
    expect(service.generarOrden).not.toHaveBeenCalled();
  });

  it('exige al menos un servicio o un repuesto', async () => {
    const res = await request(app).post(RUTA).send(valido({ servicios: [] }));

    expect(res.status).toBe(400);
    expect(res.body.mensaje).toBe('Datos inválidos para generar la orden de trabajo');
    expect(res.body.errores).toContain('La orden de trabajo debe incluir al menos un servicio o un repuesto/insumo');
    expect(service.generarOrdenDirecta).not.toHaveBeenCalled();
  });

  it('exige DNI, patente y motivo', async () => {
    const res = await request(app).post(RUTA).send(valido({ documento: '', patente: '', motivo: '  ' }));

    expect(res.status).toBe(400);
    expect(res.body.errores).toEqual(expect.arrayContaining([
      'El DNI del cliente es obligatorio',
      'La patente del vehículo es obligatoria',
      'El motivo del ingreso es obligatorio'
    ]));
  });

  it.each([-1, 1.5, 'mucho', 3000000])('rechaza el kilometraje %p', async (kilometraje) => {
    const res = await request(app).post(RUTA).send(valido({ kilometraje }));
    expect(res.status).toBe(400);
    expect(service.generarOrdenDirecta).not.toHaveBeenCalled();
  });

  it('rechaza un nivel de combustible desconocido', async () => {
    const res = await request(app).post(RUTA).send(valido({ nivel_combustible: 'medio' }));
    expect(res.status).toBe(400);
    expect(res.body.errores[0]).toMatch(/nivel de combustible/);
  });

  it('no acepta días de vigencia: la OT directa no se presupuesta', async () => {
    const res = await request(app).post(RUTA).send(valido({ dias_vigencia: 10 }));
    expect(res.status).toBe(400);
  });

  it('devuelve el error de negocio del servicio', async () => {
    service.generarOrdenDirecta.mockRejectedValue(Object.assign(new Error('No se puede generar la OT: no hay stock suficiente'), {
      statusCode: 409, errores: ['FIL-01 (Filtro): se necesitan 1 y hay 0']
    }));

    const res = await request(app).post(RUTA).send(valido());

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      mensaje: 'No se puede generar la OT: no hay stock suficiente',
      errores: ['FIL-01 (Filtro): se necesitan 1 y hay 0']
    });
  });

  it('la generación desde presupuesto sigue funcionando igual', async () => {
    service.generarOrden.mockResolvedValue({ data: { id: 8, presupuesto_id: 3 }, advertencias: [] });
    const res = await request(app).post('/api/ordenes-trabajo').send({ presupuesto_id: 3 });
    expect(res.status).toBe(201);
    expect(service.generarOrdenDirecta).not.toHaveBeenCalled();
  });
});
