const { SITUACION_INGRESO } = require('../constants/presupuestoConstants');

const redondear = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

/**
 * Subtotal de una línea de servicio.
 * recargoDescuento es un porcentaje: positivo = recargo, negativo = descuento.
 */
const calcularSubtotalServicio = (precioUnitario, cantidad, recargoDescuento = 0) =>
  redondear(Number(precioUnitario) * Number(cantidad) * (1 + Number(recargoDescuento || 0) / 100));

const calcularSubtotalRepuesto = (precioUnitario, cantidad) =>
  redondear(Number(precioUnitario) * Number(cantidad));

const sumarSubtotales = (detalles = []) =>
  redondear(detalles.reduce((acc, d) => acc + Number(d.subtotal), 0));

const calcularTotales = (detalleServicios = [], detalleRepuestos = []) => {
  const totalServicios = sumarSubtotales(detalleServicios);
  const totalRepuestosEInsumos = sumarSubtotales(detalleRepuestos);
  return {
    totalServicios,
    totalRepuestosEInsumos,
    total: redondear(totalServicios + totalRepuestosEInsumos)
  };
};

const calcularSituacion = (diagnostico, cantidadLineas = 0) => {
  if (cantidadLineas > 0) return SITUACION_INGRESO.PRESUPUESTADO;
  return diagnostico && String(diagnostico).trim() !== ''
    ? SITUACION_INGRESO.PENDIENTE_PRESUPUESTO
    : SITUACION_INGRESO.PENDIENTE_REVISION;
};

module.exports = {
  redondear,
  calcularSubtotalServicio,
  calcularSubtotalRepuesto,
  calcularTotales,
  calcularSituacion
};
