const { idValido } = require('./validarOrdenTrabajo');
const { validarCantidad } = require('../utils/stock');
const { esDecimalValido } = require('../utils/precios');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const errorAdicional = (mensaje, statusCode = 400, codigo = 'DATOS_INVALIDOS', extra = {}) =>
  Object.assign(new Error(mensaje), { statusCode, codigo, ...extra });

// También se usa en el servicio para proteger llamadas que no pasen por HTTP.
const validarDatosAdicional = (id, datos, tipo) => {
  if (!idValido(id)) throw errorAdicional('El número de orden de trabajo es inválido');
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw errorAdicional('El cuerpo de la solicitud es inválido');
  if (typeof datos.solicitud_id !== 'string' || !UUID.test(datos.solicitud_id)) throw errorAdicional('La solicitud debe tener un UUID v4 válido');
  validarCantidad(datos.cantidad, tipo === 'repuesto');
  if (!esDecimalValido(datos.precio_unitario_esperado, { cero: true })) throw errorAdicional('El precio revisado debe ser un número no negativo con hasta dos decimales');
  if (tipo === 'servicio') {
    if (!idValido(datos.servicio_id)) throw errorAdicional('Seleccione un servicio válido del catálogo');
  } else {
    if (typeof datos.codigo_repuesto !== 'string' || !datos.codigo_repuesto.trim() || datos.codigo_repuesto.length > 255 ||
        typeof datos.cuit_proveedor !== 'string' || !/^\d{11}$/.test(datos.cuit_proveedor)) throw errorAdicional('Indique código y CUIT del proveedor del repuesto');
    if (typeof datos.unidad_medida_esperada !== 'string' || !datos.unidad_medida_esperada.trim() || datos.unidad_medida_esperada.length > 255 ||
        typeof datos.es_fraccionable_esperado !== 'boolean') throw errorAdicional('Revise la unidad de medida y fraccionabilidad del repuesto');
  }
};

const validarAdicional = (tipo) => (req, res, next) => {
  try { validarDatosAdicional(req.params.id, req.body, tipo); return next(); }
  catch (error) {
    if (!error.statusCode) return next(error);
    return res.status(error.statusCode).json({ success: false, mensaje: error.message, codigo: error.codigo });
  }
};

module.exports = { validarAdicional, validarDatosAdicional, errorAdicional };
