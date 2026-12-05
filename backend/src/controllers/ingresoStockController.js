const { registrarIngresoStock } = require('../services/ingresoStockService');
const ingresarStock = async (req, res, next) => {
  try {
    const resultado = await registrarIngresoStock(req.params, req.body || {});
    return res.status(200).json({ success: true, ...resultado, mensaje: resultado.repetido ? 'El ingreso ya estaba registrado; no se duplicó el aumento.' : 'Ingreso de stock registrado correctamente.' });
  } catch (error) {
    if (error.original?.code === 'ER_NO_SUCH_TABLE') return res.status(503).json({ success: false, codigo: 'MIGRACION_PENDIENTE', mensaje: 'Falta aplicar la migración técnica de idempotencia de SCRUM-50.' });
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, codigo: error.codigo, mensaje: error.message });
    return next(error);
  }
};
module.exports = { ingresarStock };
