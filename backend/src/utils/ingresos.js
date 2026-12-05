const { Presupuesto, DetalleServicio, DetalleRepuestoInsumo } = require('../models');

/**
 * Busca el ingreso del vehículo que todavía no fue presupuestado:
 * Presupuesto en estado Pendiente, sin vigencia y sin servicios ni repuestos cargados.
 * Puede estar pendiente de revisión (sin diagnóstico) o pendiente de presupuesto (con diagnóstico).
 * Devuelve null si el vehículo no tiene ninguno.
 */
const buscarIngresoSinPresupuestar = async (vehiculoId, estadoPendienteId, options = {}) => {
  const candidatos = await Presupuesto.findAll({
    where: { vehiculo_id: vehiculoId, estado_id: estadoPendienteId, fecha_vigencia: null },
    include: [
      { model: DetalleServicio, as: 'detalleServicios', attributes: ['id'], required: false },
      { model: DetalleRepuestoInsumo, as: 'detalleRepuestos', attributes: ['id'], required: false }
    ],
    order: [['fecha_hora_inicio', 'DESC']],
    ...options
  });

  return candidatos.find(
    (p) => (p.detalleServicios || []).length + (p.detalleRepuestos || []).length === 0
  ) || null;
};

module.exports = { buscarIngresoSinPresupuestar };