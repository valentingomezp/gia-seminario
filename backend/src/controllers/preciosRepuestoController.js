const Repuesto = require('../models/Repuesto_Insumo');
const Historial = require('../models/HistorialPrecioRepuesto');
const servicio = require('../services/preciosRepuestoService');
const { calcularSugerido } = require('../utils/precios');

const actualizarPrecios = async (req, res, next) => {
  try {
    const resultado = await servicio.actualizarPrecios(req.params, req.body || {});
    return res.status(200).json({ success: true, ...resultado,
      mensaje: resultado.cambiado ? 'Precios actualizados correctamente.' : 'Los precios no cambiaron; no se generó historial.' });
  } catch (error) { return next(error); }
};
const consultarHistorial = async (req, res, next) => {
  try {
    const clave = { codigo: req.params.codigo, cuit_proveedor: req.params.cuit_proveedor };
    // El historial sigue disponible para repuestos dados de baja.
    const repuesto = await Repuesto.findOne({ where: clave });
    if (!repuesto) return res.status(404).json({ success: false, mensaje: 'Repuesto o insumo no encontrado.' });
    const data = await Historial.findAll({ where: clave, order: [['fecha_actualizacion', 'DESC'], ['id', 'DESC']] });
    return res.status(200).json({ success: true, data });
  } catch (error) { return next(error); }
};
const consultarRecargo = async (_req, res, next) => {
  try { return res.status(200).json({ success: true, data: await servicio.consultarConfiguracion() }); }
  catch (error) { return next(error); }
};
const actualizarRecargo = async (req, res, next) => {
  try { return res.status(200).json({ success: true, mensaje: 'Recargo del taller guardado.', data: await servicio.guardarRecargo(req.body || {}) }); }
  catch (error) { return next(error); }
};
const sugerirPrecio = async (req, res, next) => {
  try {
    const datos = req.body || {};
    const configuracion = await servicio.consultarConfiguracion();
    const porcentaje = Object.hasOwn(datos, 'porcentaje_recargo') ? datos.porcentaje_recargo : Number(configuracion.porcentaje_recargo);
    return res.status(200).json({ success: true, data: {
      porcentaje_recargo: porcentaje,
      precio_venta_sugerido: calcularSugerido(datos.precio_costo_unidad, porcentaje),
    } });
  } catch (error) { return next(error); }
};
module.exports = { actualizarPrecios, consultarHistorial, consultarRecargo, actualizarRecargo, sugerirPrecio };
