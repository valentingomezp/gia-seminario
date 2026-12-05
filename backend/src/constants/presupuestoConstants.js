const AMBITO_PRESUPUESTO = 'Presupuesto';

// Estados del DTE de Presupuesto. Por ahora solo se usa Pendiente (estado inicial).
const ESTADOS_PRESUPUESTO = Object.freeze({
  PENDIENTE: 'Pendiente',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
  VENCIDO: 'Vencido'
});

// Situación derivada de un presupuesto en estado Pendiente (no se persiste)
const SITUACION_INGRESO = Object.freeze({
  PENDIENTE_REVISION: 'PENDIENTE_REVISION',       // sin diagnóstico ni detalle
  PENDIENTE_PRESUPUESTO: 'PENDIENTE_PRESUPUESTO', // con diagnóstico, todavía sin detalle
  PRESUPUESTADO: 'PRESUPUESTADO'                  // ya tiene servicios/repuestos cargados
});

const DIAS_VIGENCIA_DEFECTO = 10;
const DIAS_VIGENCIA_MAXIMO = 90;

module.exports = {
  AMBITO_PRESUPUESTO,
  ESTADOS_PRESUPUESTO,
  SITUACION_INGRESO,
  DIAS_VIGENCIA_DEFECTO,
  DIAS_VIGENCIA_MAXIMO
};
