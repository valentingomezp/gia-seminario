// SCRUM-26: ruta del reporte de costos. El cálculo se simula: acá se prueba la validación
// de fechas y la respuesta HTTP, sin base de datos.
jest.mock('../../src/services/ordenTrabajoService', () => ({
  listarOrdenes: jest.fn(),
  listarHistorial: jest.fn(),
  listarPorGenerar: jest.fn(),
  obtenerDetalle: jest.fn(),
  generarOrden: jest.fn(),
  actualizarEstado: jest.fn()
}));
jest.mock('../../src/services/reporteOtService', () => ({ reporteCostos: jest.fn() }));

const express = require('express');
const request = require('supertest');
const service = require('../../src/services/ordenTrabajoService');
const reporteService = require('../../src/services/reporteOtService');

const app = express();
app.use(express.json());
app.use('/api/ordenes-trabajo', require('../../src/routes/ordenTrabajoRoutes'));
app.use((error, _req, res, _next) => res.status(500).json({ success: false, mensaje: error.message }));

const RUTA = '/api/ordenes-trabajo/reporte-costos';
const REPORTE = {
  resumen: { cantidad_ordenes: 1, total_cobrado: 1550, costo_repuestos: 300, ganancia: 1250, margen_porcentaje: 80.6 },
  ordenes: [{ id: 7, total_cobrado: 1550, costo_repuestos: 300, ganancia: 1250, margen_porcentaje: 80.6 }]
};

beforeEach(() => {
  jest.resetAllMocks();
  reporteService.reporteCostos.mockResolvedValue(REPORTE);
});

describe('GET /api/ordenes-trabajo/reporte-costos (SCRUM-26)', () => {
  it('devuelve el resumen y las OT, y pasa el período al cálculo', async () => {
    const res = await request(app).get(RUTA).query({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: REPORTE });
    expect(reporteService.reporteCostos).toHaveBeenCalledWith({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('no confunde /reporte-costos con el número de una OT', async () => {
    await request(app).get(RUTA);

    expect(reporteService.reporteCostos).toHaveBeenCalledTimes(1);
    expect(service.obtenerDetalle).not.toHaveBeenCalled();
  });

  it('sin OT finalizadas en el período avisa con un mensaje', async () => {
    reporteService.reporteCostos.mockResolvedValue({ resumen: { cantidad_ordenes: 0 }, ordenes: [] });

    const res = await request(app).get(RUTA);

    expect(res.status).toBe(200);
    expect(res.body.mensaje).toBe('No hay órdenes de trabajo finalizadas en el período');
  });

  it.each([
    [{ desde: '2026-02-30' }, 'La fecha "desde" debe tener el formato AAAA-MM-DD'],
    [{ hasta: '30/11/2026' }, 'La fecha "hasta" debe tener el formato AAAA-MM-DD'],
    [{ desde: '2026-11-30', hasta: '2026-11-01' }, 'La fecha "desde" no puede ser posterior a la fecha "hasta"']
  ])('rechaza el período inválido %p', async (query, error) => {
    const res = await request(app).get(RUTA).query(query);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ mensaje: 'Filtros inválidos para el reporte de costos', errores: [error] });
    expect(reporteService.reporteCostos).not.toHaveBeenCalled();
  });

  it('un error inesperado pasa al manejador de errores', async () => {
    reporteService.reporteCostos.mockRejectedValue(new Error('Se cayó la base'));

    expect((await request(app).get(RUTA)).status).toBe(500);
  });
});
