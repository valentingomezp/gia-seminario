// Patente sin espacios ni guiones y en mayúsculas, para comparar lo que se escribe con lo registrado.
export const normalizarPatente = (valor) => String(valor || '').replace(/[\s-]/g, '').toUpperCase();

// Validación previa al envío: cada problema queda asociado a su campo.
const ANIO_MAXIMO = new Date().getFullYear() + 1;
export const validarDatosVehiculo = (datos, { alta = true } = {}) => {
  const errores = {};
  const patente = normalizarPatente(datos.patente);
  if (!patente) errores.patente = 'Ingresá la patente.';
  else if (!/^[A-Z0-9]+$/.test(patente)) errores.patente = 'La patente solo puede tener letras y números (ej: AB123CD o ABC123).';
  else if (patente.length < 5 || patente.length > 10) errores.patente = 'La patente debe tener entre 5 y 10 caracteres (ej: AB123CD o ABC123).';
  if (alta && !String(datos.marca || '').trim()) errores.marca = 'Ingresá la marca.';
  if (alta && !String(datos.modelo || '').trim()) errores.modelo = 'Ingresá el modelo.';
  if (datos.anio !== '' && datos.anio !== null && datos.anio !== undefined) {
    const anio = Number(datos.anio);
    if (!Number.isInteger(anio) || anio < 1900 || anio > ANIO_MAXIMO) errores.anio = `El año debe estar entre 1900 y ${ANIO_MAXIMO}.`;
  }
  if (alta && !datos.documento) errores.documento = 'Elegí el cliente dueño del vehículo.';
  if (!alta && datos.documento !== undefined && datos.documento !== '' && !/^\d{7,9}$/.test(String(datos.documento).trim())) {
    errores.documento = 'El DNI debe tener entre 7 y 9 números.';
  }
  return errores;
};

