const { normalizarClasificacion } = require('../services/repuestoGeneralService');
const { validarCantidad } = require('../utils/stock');
const { validarPrecios } = require('../utils/precios');

const validarRepuesto = (req, res, next) => {
  const {
    codigo,
    cuit_proveedor,
    descripcion,
    es_fraccionable,
    unidad_medida,
    stock_actual,
    stock_minimo,
    precio_costo_unidad,
    precio_venta_unidad
  } = req.body || {};

  const errores = [];
  try { normalizarClasificacion(req.body || {}); }
  catch (error) { errores.push(error.message); }

  // 1. Validaciones de strings y campos obligatorios
  if (typeof codigo !== 'string' || codigo.trim() === '') {
    errores.push('El código es obligatorio ');
  }

  if (!cuit_proveedor || typeof cuit_proveedor !== 'string' || cuit_proveedor.trim().length !== 11) {
    errores.push('El CUIT del proveedor es obligatorio y debe tener exactamente 11 caracteres.');
  }


  if (!unidad_medida || typeof unidad_medida !== 'string' || unidad_medida.trim() === '') {
    errores.push('La unidad de medida es obligatoria.');
  }

  // 2. Validación de tipo Booleano (si viene incluido en la petición)
  if (es_fraccionable !== undefined && typeof es_fraccionable !== 'boolean') {
    errores.push('El campo es_fraccionable debe ser de tipo booleano (true o false).');
  }

  try {
    validarPrecios(precio_costo_unidad, precio_venta_unidad);
  } catch (error) {
    errores.push(error.message);
  }

  // 4. Validaciones de stock (suelen ser opcionales al crear porque pueden iniciar en 0)
  try { validarCantidad(stock_actual === undefined ? 0 : stock_actual, es_fraccionable ?? false, true); }
  catch (error) { errores.push(error.message); }

  if (stock_minimo !== undefined && (typeof stock_minimo !== 'number' || !Number.isFinite(stock_minimo) || stock_minimo < 0)) {
    errores.push('El stock mínimo debe ser un número positivo.');
  }

  // Interrupción del flujo si hay errores
  if (errores.length > 0) {
    return res.status(400).json({ 
      estado: 'error',
      mensaje: 'Errores de validación en los datos enviados',
      errores 
    });
  }

  // Pasa al controlador si no hay errores
  next();
};

// Campos que se pueden modificar mediante PUT
const CAMPOS_EDITABLES = [
  'descripcion',
  'es_fraccionable',
  'unidad_medida',
  'stock_minimo'
];

// Validaciones para modificar un repuesto existente
const validarDatosModificados = (datos, repuesto) => {
  const errores = [];
  if (Object.hasOwn(datos, 'precio_costo_unidad') || Object.hasOwn(datos, 'precio_venta_unidad')) {
    errores.push('Utilice Actualizar precios y confirme la operación para modificar importes.');
  }

  if (Object.hasOwn(datos, 'stock_actual')) errores.push('El stock actual no se modifica en la edición general. Utilice Registrar ingreso de stock.');
  if (datos.es_fraccionable === false && repuesto && !Number.isInteger(Number(repuesto.stock_actual))) errores.push('El stock vigente tiene fracciones; no se puede marcar como no fraccionable.');

  // Validar descripción
  if (datos.descripcion !== undefined) {
    if (
      typeof datos.descripcion !== 'string' ||
      datos.descripcion.trim() === ''
    ) {
      errores.push('La descripción debe ser un texto no vacío.');
    }
  }

  // Validar si es fraccionable
  if (datos.es_fraccionable !== undefined) {
    if (typeof datos.es_fraccionable !== 'boolean') {
      errores.push('El campo es_fraccionable debe ser booleano.');
    }
  }

  // Validar unidad de medida
  if (datos.unidad_medida !== undefined) {
    if (
      typeof datos.unidad_medida !== 'string' ||
      datos.unidad_medida.trim() === ''
    ) {
      errores.push('La unidad de medida es obligatoria.');
    }
  }

  // Validar campos numéricos
  const camposNumericos = [
    'stock_minimo'
  ];

  for (const campo of camposNumericos) {
    if (datos[campo] !== undefined) {
      if (
        typeof datos[campo] !== 'number' ||
        !Number.isFinite(datos[campo]) ||
        datos[campo] < 0
      ) {
        errores.push(
          `El campo ${campo} debe ser un número mayor o igual a 0.`
        );
      }
    }
  }

  return errores;
};

module.exports = {
  validarRepuesto,
  validarDatosModificados,
  CAMPOS_EDITABLES
};