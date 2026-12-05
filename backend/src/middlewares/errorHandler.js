/**
 * Middleware centralizado para manejo de errores de la API
 */
const errorHandler = (err, req, res, next) => {
  console.error('Error capturado en middleware:', err);

  // Error de clave única duplicada en Sequelize (ej: patente ya registrada)
  if (err.name === 'SequelizeUniqueConstraintError') {
    const camposDuplicados = err.errors.map(e => e.message || `${e.path} ya se encuentra registrado`);
    return res.status(409).json({
      success: false,
      mensaje: 'Conflicto de unicidad de datos',
      errores: camposDuplicados
    });
  }

  // Error de validación de modelos en Sequelize
  if (err.name === 'SequelizeValidationError') {
    const erroresValidacion = err.errors.map(e => e.message);
    return res.status(400).json({
      success: false,
      mensaje: 'Error de validación en la base de datos',
      errores: erroresValidacion
    });
  }

  // Error de clave foránea en Sequelize (ej: cliente inexistente)
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({
      success: false,
      mensaje: 'La referencia a la entidad relacionada no existe o no es válida',
      detalle: err.parent ? (err.parent.detail ?? err.parent.sqlMessage) : undefined
    });
  }

  // Error general del servidor
  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    mensaje: err.message || 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

module.exports = errorHandler;

