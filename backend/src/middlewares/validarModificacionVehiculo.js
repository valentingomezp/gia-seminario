// middlewares/validarModificacionVehiculo.js

const validarModificacionVehiculo = (req, res, next) => {
  const { patente, anio, color, documento } = req.body;
  const errores = [];

  // 1. Si se envía la patente, validar formato
  if (patente !== undefined) {
    if (typeof patente !== 'string' || patente.trim().length < 6) {
      errores.push('La patente debe ser un texto válido con al menos 6 caracteres.');
    }
  }

  // 2. Si se envía el año, validar que sea un número válido
  if (anio !== undefined && anio !== null && anio !== '') {
    const anioNum = Number(anio);
    const anioActual = new Date().getFullYear();
    if (isNaN(anioNum) || anioNum < 1900 || anioNum > anioActual + 1) {
      errores.push(`El año debe ser un número entre 1900 y ${anioActual + 1}.`);
    }
  }

  // 3. Si se envía el documento del cliente, validar que sea un número o DNI válido
  if (documento !== undefined) {
    if (!documento || String(documento).trim().length < 7) {
      errores.push('El documento del cliente debe ser un DNI válido.');
    }
  }

  // Si hay errores de formato, responder antes de llegar al controlador
  if (errores.length > 0) {
    return res.status(400).json({
      success: false,
      mensaje: 'Errores de validación en los datos enviados',
      errores
    });
  }

  next();
};

module.exports = validarModificacionVehiculo;