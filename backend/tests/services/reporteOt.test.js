// SCRUM-26: cálculo del reporte de costos. Se prueban las funciones puras, sin base de datos.
jest.mock('../../src/models', () => ({}));
jest.mock('../../src/models/HistorialPrecioRepuesto', () => ({}));

const { costoUnitarioEn, calcularRentabilidad, margenPorcentaje } = require('../../src/services/reporteOtService');

const cambio = (fecha, costo_anterior, costo_nuevo) => ({ fecha_actualizacion: new Date(fecha), costo_anterior, costo_nuevo });

describe('costoUnitarioEn: costo de un repuesto en una fecha', () => {
  const historial = [
    cambio('2026-03-01T10:00:00', '100.00', '120.00'),
    cambio('2026-06-01T10:00:00', '120.00', '150.00')
  ];

  it('sin cambios de precio usa el costo actual', () => {
    expect(costoUnitarioEn('2026-05-01T00:00:00', [], '90.50')).toBe(90.5);
  });

  it('antes del primer cambio usa el costo anterior a ese cambio', () => {
    expect(costoUnitarioEn('2026-02-15T00:00:00', historial, '150.00')).toBe(100);
  });

  it('entre dos cambios usa el costo nuevo del último cambio ya hecho', () => {
    expect(costoUnitarioEn('2026-04-10T00:00:00', historial, '150.00')).toBe(120);
  });

  it('después del último cambio usa su costo nuevo', () => {
    expect(costoUnitarioEn('2026-07-01T00:00:00', historial, '999.00')).toBe(150);
  });

  it('un cambio en el mismo instante ya cuenta', () => {
    expect(costoUnitarioEn('2026-03-01T10:00:00', historial, '150.00')).toBe(120);
  });

  it('sin historial ni repuesto no inventa un costo', () => {
    expect(costoUnitarioEn('2026-05-01T00:00:00', [], undefined)).toBeNull();
    expect(costoUnitarioEn('2026-05-01T00:00:00', undefined, null)).toBeNull();
  });
});

describe('calcularRentabilidad: cobrado, costo y ganancia de una OT', () => {
  it('suma servicios y repuestos cobrados y descuenta el costo de los repuestos', () => {
    const { centavos, repuestos_sin_costo } = calcularRentabilidad({
      servicios: [{ subtotal: '1100.00' }],
      repuestos: [{ subtotal: '450.00', cantidad: '3.00', costo_unitario: 100 }]
    });

    expect(centavos).toEqual({ cobradoServicios: 110000, cobradoRepuestos: 45000, total: 155000, costoRepuestos: 30000, ganancia: 125000 });
    expect(repuestos_sin_costo).toBe(0);
  });

  it('la mano de obra no tiene costo: una OT solo de servicios es toda ganancia', () => {
    const { centavos } = calcularRentabilidad({ servicios: [{ subtotal: '25000.00' }], repuestos: [] });
    expect(centavos.ganancia).toBe(2500000);
  });

  it('respeta cantidades fraccionarias sin errores de redondeo', () => {
    const { centavos } = calcularRentabilidad({
      servicios: [],
      repuestos: [{ subtotal: '0.30', cantidad: '0.10', costo_unitario: 1.1 }]
    });
    expect(centavos.costoRepuestos).toBe(11);
  });

  it('un repuesto sin costo conocido se informa y no se cuenta como costo', () => {
    const { centavos, repuestos_sin_costo } = calcularRentabilidad({
      servicios: [],
      repuestos: [{ subtotal: '100.00', cantidad: 1, costo_unitario: null }]
    });
    expect(repuestos_sin_costo).toBe(1);
    expect(centavos.costoRepuestos).toBe(0);
  });
});

describe('margenPorcentaje', () => {
  it('es la ganancia sobre lo cobrado, con un decimal', () => {
    expect(margenPorcentaje(125000, 155000)).toBe(80.6);
    expect(margenPorcentaje(1, 3)).toBe(33.3);
  });

  it('sin nada cobrado no hay margen', () => {
    expect(margenPorcentaje(0, 0)).toBeNull();
  });

  it('puede ser negativo si se vendió por debajo del costo', () => {
    expect(margenPorcentaje(-100, 1000)).toBe(-10);
  });
});
