const service = require('../services/adicionalOtService');

const registrar = (operacion) => async (req, res, next) => {
  try {
    const { data, repetido } = await operacion(Number(req.params.id), req.body);
    return res.status(repetido ? 200 : 201).json({ success: true, mensaje: repetido ? 'El adicional ya estaba registrado' : 'Adicional registrado', repetido, data });
  } catch (error) {
    if (!error.statusCode) return next(error);
    return res.status(error.statusCode).json({
      success: false, mensaje: error.message, codigo: error.codigo,
      ...(error.precio_unitario_actual !== undefined && { precio_unitario_actual: error.precio_unitario_actual })
    });
  }
};

module.exports = { agregarServicio: registrar(service.agregarServicio), agregarRepuesto: registrar(service.agregarRepuesto) };
