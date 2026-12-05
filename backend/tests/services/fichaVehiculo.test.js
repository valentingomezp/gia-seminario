const { armarFicha } = require('../../src/services/fichaVehiculoService');

const VEHICULO = { id: 1, patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos', cliente: { nombre: 'Ana', apellido: 'Paz' } };
const serv = (servicio_id, nombre, numero_item, subtotal, extra = {}) => ({ servicio_id, nombre, numero_item, cantidad: 1, precio_unitario_historico: subtotal, recargo_descuento: '0.00', subtotal: String(subtotal), ...extra });
const rep = (codigo, numero_item, cantidad, subtotal, extra = {}) => ({ codigo_repuesto: codigo, cuit_proveedor: '30712345016', descripcion: codigo, numero_item, cantidad: String(cantidad), precio_unitario_historico: subtotal / cantidad, subtotal: String(subtotal), ...extra });
const ot = (id, estado, generada, cerrada, km, servicios = [], repuestos = []) => ({
  id, estado, fecha_generacion: generada, fecha_cierre: cerrada, fecha_entrega: estado === 'Finalizada' ? cerrada : null,
  presupuesto: { motivo: `Motivo ${id}`, diagnostico: `Diag ${id}`, kilometraje: km, fecha_hora_inicio: generada },
  servicios, repuestos,
});

const ORDENES = [
  ot(1, 'Finalizada', '2026-02-01T10:00:00Z', '2026-02-01T18:00:00Z', 50000, [serv(10, 'Cambio de aceite y filtro', 1, 20000)], [rep('ACEITE', 1, 4, 40000)]),
  ot(2, 'Cancelada', '2026-04-01T10:00:00Z', '2026-04-02T10:00:00Z', 55000, [serv(20, 'Cambio de embrague', 1, 200000)]),
  ot(3, 'Finalizada', '2026-07-01T10:00:00Z', '2026-07-02T12:00:00Z', 60000,
    [serv(11, 'Alineación y balanceo', 2, 30000, { es_adicional: true }), serv(10, 'Cambio de aceite y filtro', 1, 25000)],
    [rep('FILTRO', 1, 1, 10000)]),
  ot(4, 'En proceso', '2026-11-01T10:00:00Z', null, 65000, [serv(10, 'Cambio de aceite y filtro', 1, 28000)]),
];
const VISITAS = [
  { fecha_hora_inicio: '2026-02-01T09:00:00Z', kilometraje: 50000 },
  { fecha_hora_inicio: '2026-11-10T09:00:00Z', kilometraje: 66000 }, // ingreso sin OT todavía
  { fecha_hora_inicio: '2026-04-01T09:00:00Z', kilometraje: null },
];

describe('SCRUM-44: ficha técnica del vehículo', () => {
  const ficha = armarFicha({ vehiculo: VEHICULO, ordenes: ORDENES, visitas: VISITAS });

  it('el historial va del trabajo más reciente al más antiguo, con líneas ordenadas y totales', () => {
    expect(ficha.historial.map((o) => o.id)).toEqual([4, 3, 2, 1]);
    const ot3 = ficha.historial[1];
    expect(ot3.servicios.map((s) => s.nombre)).toEqual(['Cambio de aceite y filtro', 'Alineación y balanceo']);
    expect(ot3.servicios[1].es_adicional).toBe(true);
    expect(ot3.totales).toEqual({ totalServicios: 55000, totalRepuestosEInsumos: 10000, total: 65000 });
    expect(ot3.kilometraje).toBe(60000);
    expect(ot3.motivo).toBe('Motivo 3');
  });

  it('el resumen solo suma lo cobrado en trabajos finalizados', () => {
    expect(ficha.resumen).toMatchObject({
      trabajos_finalizados: 2,
      trabajos_cancelados: 1,
      total_invertido: 125000, // 60000 + 65000; la cancelada y la abierta no cuentan
      ot_abierta: { id: 4, estado: 'En proceso' },
      cantidad_visitas: 3,
      kilometraje_actual: 66000,
    });
    expect(ficha.resumen.primera_visita).toEqual(new Date('2026-02-01T09:00:00Z'));
    expect(ficha.resumen.ultima_visita).toEqual(new Date('2026-11-10T09:00:00Z'));
  });

  it('últimos servicios: la vez más reciente de cada uno, solo de trabajos finalizados', () => {
    const porNombre = Object.fromEntries(ficha.ultimos_servicios.map((s) => [s.nombre, s]));
    expect(porNombre['Cambio de aceite y filtro']).toMatchObject({ kilometraje: 60000, orden_trabajo_id: 3, veces: 2 });
    expect(porNombre['Cambio de embrague']).toBeUndefined(); // estaba en la cancelada
    expect(ficha.ultimos_servicios[0].fecha >= ficha.ultimos_servicios[1].fecha).toBe(true);
  });

  it('un vehículo sin trabajos devuelve una ficha vacía coherente', () => {
    const vacia = armarFicha({ vehiculo: VEHICULO });
    expect(vacia.historial).toEqual([]);
    expect(vacia.ultimos_servicios).toEqual([]);
    expect(vacia.resumen).toMatchObject({ kilometraje_actual: null, total_invertido: 0, ot_abierta: null, cantidad_visitas: 0 });
  });
});
