// SCRUM-159: el reporte de costos informa los totales por repuesto del período (para los gráficos).
jest.mock('../../src/models', () => ({
  OrdenTrabajo: { findAll: jest.fn() },
  RepuestoInsumo: { findAll: jest.fn() },
  Cliente: {}, Vehiculo: {}, Estado: {}, Presupuesto: {}, DetalleOtServicio: {}, DetalleOtRepuesto: {}
}));
jest.mock('../../src/models/HistorialPrecioRepuesto', () => ({ findAll: jest.fn() }));

const models = require('../../src/models');
const Historial = require('../../src/models/HistorialPrecioRepuesto');
const { reporteCostos } = require('../../src/services/reporteOtService');

const linea = (codigo, cantidad, subtotal, fecha) => ({
  codigo_repuesto: codigo, cuit_proveedor: '30', descripcion: `Repuesto ${codigo}`, cantidad, subtotal, createdAt: new Date(fecha)
});

beforeEach(() => {
  jest.resetAllMocks();
  models.OrdenTrabajo.findAll.mockResolvedValue([
    { id: 1, fecha_cierre: new Date('2026-09-10'), servicios: [{ subtotal: '1000.00' }], repuestos: [linea('A', '2.00', '400.00', '2026-09-01'), linea('B', '1.00', '900.00', '2026-09-01')] },
    { id: 2, fecha_cierre: new Date('2026-10-10'), servicios: [], repuestos: [linea('A', '1.00', '250.00', '2026-10-05')] }
  ]);
  models.RepuestoInsumo.findAll.mockResolvedValue([
    { codigo: 'A', cuit_proveedor: '30', precio_costo_unidad: '150.00', precio_venta_unidad: '250.00' },
    { codigo: 'B', cuit_proveedor: '30', precio_costo_unidad: '500.00', precio_venta_unidad: '900.00' }
  ]);
  // A costaba 100 hasta octubre y después 150.
  Historial.findAll.mockResolvedValue([
    { codigo: 'A', cuit_proveedor: '30', costo_anterior: '100.00', costo_nuevo: '150.00', fecha_actualizacion: new Date('2026-10-01') }
  ]);
});

it('suma cantidad, cobrado y costo histórico por repuesto, del más costoso al menos', async () => {
  const { repuestos } = await reporteCostos();
  expect(repuestos).toEqual([
    { codigo: 'B', cuit_proveedor: '30', descripcion: 'Repuesto B', cantidad: 1, cobrado: 900, costo: 500, sin_costo: false, precio_costo_actual: 500, precio_venta_actual: 900 },
    // 2 × 100 (septiembre) + 1 × 150 (octubre)
    { codigo: 'A', cuit_proveedor: '30', descripcion: 'Repuesto A', cantidad: 3, cobrado: 650, costo: 350, sin_costo: false, precio_costo_actual: 150, precio_venta_actual: 250 }
  ]);
});

it('sin órdenes no hay repuestos', async () => {
  models.OrdenTrabajo.findAll.mockResolvedValue([]);
  expect((await reporteCostos()).repuestos).toEqual([]);
});
