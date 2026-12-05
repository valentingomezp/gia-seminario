const {
  NIVELES_COMBUSTIBLE,
  KILOMETRAJE_MAXIMO,
  LARGO_MAXIMO_TEXTO
} = require('../constants/ingresoConstants');

const textoObligatorio = (valor) => valor !== undefined && valor !== null && String(valor).trim() !== '';

/**
 * SCRUM-17: valida el body de POST /api/ingresos
 * {
 *   documento: 'DNI del cliente', patente: 'AB123CD', motivo: '...',
 *   kilometraje: 85000, nivel_combustible: '1/2', estado_visual: '...'
 * }
 */
const validarIngreso = (req, res, next) => {
  const { documento, patente, motivo, kilometraje, nivel_combustible, estado_visual } = req.body || {};
  const errores = [];

  if (!textoObligatorio(documento)) {
    errores.push('El DNI del cliente es obligatorio');
  }

  if (!textoObligatorio(patente)) {
    errores.push('La patente del vehículo es obligatoria');
  } else if (!/^[A-Za-z0-9]+$/.test(String(patente).trim())) {
    errores.push('La patente no puede contener caracteres especiales');
  }

  if (!textoObligatorio(motivo)) {
    errores.push('El motivo de consulta es obligatorio');
  } else if (String(motivo).trim().length > LARGO_MAXIMO_TEXTO) {
    errores.push(`El motivo de consulta no puede superar los ${LARGO_MAXIMO_TEXTO} caracteres`);
  }

  if (!textoObligatorio(kilometraje)) {
    errores.push('El kilometraje es obligatorio');
  } else {
    const km = Number(kilometraje);
    if (!Number.isInteger(km) || km < 0 || km > KILOMETRAJE_MAXIMO) {
      errores.push(`El kilometraje debe ser un número entero entre 0 y ${KILOMETRAJE_MAXIMO}`);
    }
  }

  if (!textoObligatorio(nivel_combustible)) {
    errores.push('El nivel de combustible es obligatorio');
  } else if (!NIVELES_COMBUSTIBLE.includes(String(nivel_combustible))) {
    errores.push(`El nivel de combustible debe ser uno de: ${NIVELES_COMBUSTIBLE.join(', ')}`);
  }

  if (!textoObligatorio(estado_visual)) {
    errores.push('El estado visual inicial es obligatorio');
  } else if (String(estado_visual).trim().length > LARGO_MAXIMO_TEXTO) {
    errores.push(`El estado visual no puede superar los ${LARGO_MAXIMO_TEXTO} caracteres`);
  }

  if (errores.length > 0) {
    return res.status(400).json({
      success: false,
      mensaje: 'Datos inválidos para registrar el ingreso',
      errores
    });
  }

  next();
};

/**
 * SCRUM-18: valida el body de PUT /api/ingresos/:id/revision
 * { diagnostico: '...' }
 */
const validarRevision = (req, res, next) => {
  const { diagnostico } = req.body || {};
  const errores = [];

  if (typeof diagnostico !== 'string' || !diagnostico.trim()) {
    errores.push('El resultado de la revisión técnica es obligatorio');
  } else if (diagnostico.trim().length > LARGO_MAXIMO_TEXTO) {
    errores.push(`El resultado de la revisión no puede superar los ${LARGO_MAXIMO_TEXTO} caracteres`);
  }

  if (errores.length > 0) {
    return res.status(400).json({
      success: false,
      mensaje: 'Datos inválidos para registrar la revisión técnica',
      errores
    });
  }

  next();
};

module.exports = { validarIngreso, validarRevision };