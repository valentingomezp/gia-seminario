// SCRUM-26: ruta del historial de OT. El servicio se simula: acá se prueba la validación
// de filtros y la respuesta HTTP, sin base de datos. La consulta real está en
// tests/integration/ordenTrabajo.postgres.integration.js.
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

const app = express();
app.use(express.json());
app.use('/api/ordenes-trabajo', require('../../src/routes/ordenTrabajoRoutes'));
app.use((error, _req, res, _next) => res.status(500).json({ success: false, mensaje: error.message }));

const RUTA = '/api/ordenes-trabajo/historial';
const FILA = { id: 7, estado: 'Finalizada', fecha_cierre: '2026-11-05T15:00:00.000Z', total: 1550 };

beforeEach(() => {
  jest.resetAllMocks();
  service.listarHistorial.mockResolvedValue([FILA]);
});

describe('GET /api/ordenes-trabajo/historial (SCRUM-26)', () => {
  it('devuelve las OT cerradas y pasa los filtros al servicio', async () => {
    const res = await request(app).get(RUTA).query({
      estado: 'Finalizada', patente: 'AB123CD', documento: '35123456', desde: '2026-11-01', hasta: '2026-11-30'
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, total: 1, data: [FILA] });
    expect(service.listarHistorial).toHaveBeenCalledWith({
      estado: 'Finalizada', patente: 'AB123CD', documento: '35123456', desde: '2026-11-01', hasta: '2026-11-30'
    });
  });

  it('no confunde /historial con el número de una OT', async () => {
    await request(app).get(RUTA);

    expect(service.listarHistorial).toHaveBeenCalledTimes(1);
    expect(service.obtenerDetalle).not.toHaveBeenCalled();
  });

  it('sin resultados responde 200 con un mensaje claro', async () => {
    service.listarHistorial.mockResolvedValue([]);

    const res = await request(app).get(RUTA);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, mensaje: 'No hay órdenes de trabajo en el historial', total: 0, data: [] });
  });

  it('acepta un solo extremo del rango de fechas', async () => {
    expect((await request(app).get(RUTA).query({ desde: '2026-11-01' })).status).toBe(200);
    expect((await request(app).get(RUTA).query({ hasta: '2026-11-30' })).status).toBe(200);
  });

  it.each(['Pendiente', 'En proceso', 'En espera', 'Inventado'])('rechaza el estado %s porque no es final', async (estado) => {
    const res = await request(app).get(RUTA).query({ estado });

    expect(res.status).toBe(400);
    expect(res.body.errores).toEqual(['El estado debe ser uno de: Finalizada, Cancelada']);
    expect(service.listarHistorial).not.toHaveBeenCalled();
  });

  it.each(['01/11/2026', '2026-13-01', '2026-02-30', '2026-1-5', 'ayer'])('rechaza la fecha mal formada %s', async (fecha) => {
    const res = await request(app).get(RUTA).query({ desde: fecha });

    expect(res.status).toBe(400);
    expect(res.body.errores).toEqual(['La fecha "desde" debe tener el formato AAAA-MM-DD']);
    expect(service.listarHistorial).not.toHaveBeenCalled();
  });

  it('rechaza una fecha repetida en la consulta', async () => {
    const res = await request(app).get(`${RUTA}?hasta=2026-11-01&hasta=2026-11-02`);

    expect(res.status).toBe(400);
    expect(service.listarHistorial).not.toHaveBeenCalled();
  });

  it('rechaza un rango con "desde" posterior a "hasta"', async () => {
    const res = await request(app).get(RUTA).query({ desde: '2026-11-30', hasta: '2026-11-01' });

    expect(res.status).toBe(400);
    expect(res.body.errores).toEqual(['La fecha "desde" no puede ser posterior a la fecha "hasta"']);
  });

  it('un error inesperado pasa al manejador de errores', async () => {
    service.listarHistorial.mockRejectedValue(new Error('Se cayó la base'));

    expect((await request(app).get(RUTA)).status).toBe(500);
  });
});
