const validarVehiculo = (req, res, next) => {
  const { patente, marca, modelo, documento, anio } = req.body;
  const errores = [];

  if (!patente || typeof patente !== 'string' || patente.trim() === '') {
    errores.push('La patente es obligatoria');
  } else {
    const patenteLimpia = patente.trim().toUpperCase();
    if (patenteLimpia.length < 5 || patenteLimpia.length > 10) {
      errores.push('La patente debe contener entre 5 y 10 caracteres');
    }
    req.body.patente = patenteLimpia;
  }

  if (!marca || typeof marca !== 'string' || marca.trim() === '') {
    errores.push('La marca es obligatoria');
  } else {
    req.body.marca = marca.trim();
  }

  if (!modelo || typeof modelo !== 'string' || modelo.trim() === '') {
    errores.push('El modelo es obligatorio');
  } else {
    req.body.modelo = modelo.trim();
  }

  // Nueva validación por Documento (DNI) en lugar de cliente_id
  if (!documento || typeof documento !== 'string' || documento.trim() === '') {
    errores.push('El DNI del cliente asociado es obligatorio');
  } else {
    req.body.documento = documento.trim();
  }

  if (anio !== undefined && anio !== null && anio !== '') {
    const anioNumero = Number(anio);
    const anioActual = new Date().getFullYear();
    if (isNaN(anioNumero) || !Number.isInteger(anioNumero) || anioNumero < 1900 || anioNumero > anioActual + 1) {
      errores.push(`El año debe ser un número entero entre 1900 y ${anioActual + 1}`);
    } else {
      req.body.anio = anioNumero;
    }
  }

  if (errores.length > 0) {
    return res.status(400).json({ success: false, mensaje: 'Errores de validación', errores });
  }

  next();
};

module.exports = validarVehiculo;