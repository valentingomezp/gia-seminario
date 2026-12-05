const { ESTADOS_ORDEN_TRABAJO, ESTADOS_FINALES_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { LARGO_MAXIMO_TEXTO, KILOMETRAJE_MAXIMO, NIVELES_COMBUSTIBLE } = require('../constants/ingresoConstants');
const validarPresupuesto = require('./validarPresupuesto');

const MAXIMO_ID = 2147483647;

const idValido = (id) => /^\d+$/.test(String(id)) && Number(id) > 0 && Number(id) <= MAXIMO_ID;

const validarTexto = (valor, etiqueta) => {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') return `${etiqueta} debe ser un texto`;
  if (valor.length > LARGO_MAXIMO_TEXTO) return `${etiqueta} no puede superar los ${LARGO_MAXIMO_TEXTO} caracteres`;
  return null;
};

const responderInvalido = (res, mensaje, errores) =>
  res.status(400).json({ success: false, mensaje, errores });

// POST /api/ordenes-trabajo   body: { presupuesto_id, observaciones? }
const validarGeneracion = (req, res, next) => {
  const { presupuesto_id, observaciones } = req.body || {};
  const errores = [];
  if (!idValido(presupuesto_id)) errores.push('El número de presupuesto es inválido');
  const errorTexto = validarTexto(observaciones, 'Las observaciones');
  if (errorTexto) errores.push(errorTexto);
  if (errores.length) return responderInvalido(res, 'Datos inválidos para generar la orden de trabajo', errores);
  next();
};

// POST /api/ordenes-trabajo/directa (mantenimiento rápido, sin presupuesto previo)
// body: { documento, patente, motivo, kilometraje?, nivel_combustible?, servicios: [...], repuestos: [...], observaciones? }
// Las líneas se validan igual que en un presupuesto (validarPresupuesto).
const validarOrdenDirecta = (req, res, next) => {
  const { kilometraje, nivel_combustible, observaciones, motivo, dias_vigencia } = req.body || {};
  const errores = [];
  if (kilometraje !== undefined && kilometraje !== null && kilometraje !== '') {
    const km = Number(kilometraje);
    if (!Number.isInteger(km) || km < 0 || km > KILOMETRAJE_MAXIMO) {
      errores.push(`El kilometraje debe ser un entero entre 0 y ${KILOMETRAJE_MAXIMO}`);
    }
  }
  if (nivel_combustible !== undefined && nivel_combustible !== null && nivel_combustible !== ''
    && !NIVELES_COMBUSTIBLE.includes(nivel_combustible)) {
    errores.push(`El nivel de combustible debe ser uno de: ${NIVELES_COMBUSTIBLE.join(', ')}`);
  }
  const errorMotivo = validarTexto(motivo, 'El motivo');
  if (errorMotivo) errores.push(errorMotivo);
  const errorTexto = validarTexto(observaciones, 'Las observaciones');
  if (errorTexto) errores.push(errorTexto);
  if (dias_vigencia !== undefined) errores.push('Una OT directa no tiene vigencia: no envíes dias_vigencia');

  // Reutiliza las reglas de cliente, vehículo, motivo y líneas del presupuesto (es síncrona).
  let rechazo = null;
  const captura = { status: () => captura, json: (cuerpo) => { rechazo = cuerpo; return captura; } };
  validarPresupuesto(req, captura, () => {});
  if (rechazo) {
    const delPresupuesto = rechazo.errores || [rechazo.mensaje];
    errores.push(...delPresupuesto.map((e) => e.replace('El presupuesto debe incluir', 'La orden de trabajo debe incluir')));
  }

  if (errores.length) return responderInvalido(res, 'Datos inválidos para generar la orden de trabajo', errores);
  next();
};

// PUT /api/ordenes-trabajo/:id/estado   body: { estado, observacion? }
const validarCambioEstado = (req, res, next) => {
  const { estado, observacion } = req.body || {};
  const errores = [];
  const nombres = Object.values(ESTADOS_ORDEN_TRABAJO);
  if (!idValido(req.params.id)) errores.push('El número de orden de trabajo es inválido');
  if (!nombres.includes(estado)) errores.push(`El estado debe ser uno de: ${nombres.join(', ')}`);
  const errorTexto = validarTexto(observacion, 'La observación');
  if (errorTexto) errores.push(errorTexto);
  else if (estado === ESTADOS_ORDEN_TRABAJO.CANCELADA && !(observacion && observacion.trim())) {
    errores.push('Indicá el motivo de la cancelación');
  }
  if (errores.length) return responderInvalido(res, 'Datos inválidos para actualizar el estado', errores);
  next();
};

// 'AAAA-MM-DD' y que sea una fecha real (rechaza, por ejemplo, 2026-02-30).
const fechaValida = (valor) =>
  typeof valor === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
  !Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) &&
  new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) === valor;

// Rango opcional desde/hasta en AAAA-MM-DD. Lo usan el historial y el reporte de costos.
const erroresDeRango = ({ desde, hasta }) => {
  const errores = [];
  if (desde && !fechaValida(desde)) errores.push('La fecha "desde" debe tener el formato AAAA-MM-DD');
  if (hasta && !fechaValida(hasta)) errores.push('La fecha "hasta" debe tener el formato AAAA-MM-DD');
  // Con el formato AAAA-MM-DD, comparar los textos equivale a comparar las fechas.
  if (!errores.length && desde && hasta && desde > hasta) {
    errores.push('La fecha "desde" no puede ser posterior a la fecha "hasta"');
  }
  return errores;
};

// SCRUM-26: GET /api/ordenes-trabajo/historial?estado=&patente=&documento=&desde=&hasta=
const validarHistorial = (req, res, next) => {
  const { estado } = req.query;
  const errores = [];
  if (estado && !ESTADOS_FINALES_ORDEN_TRABAJO.includes(estado)) {
    errores.push(`El estado debe ser uno de: ${ESTADOS_FINALES_ORDEN_TRABAJO.join(', ')}`);
  }
  errores.push(...erroresDeRango(req.query));
  if (errores.length) return responderInvalido(res, 'Filtros inválidos para el historial', errores);
  next();
};

// SCRUM-26: GET /api/ordenes-trabajo/reporte-costos?desde=&hasta=
const validarReporte = (req, res, next) => {
  const errores = erroresDeRango(req.query);
  if (errores.length) return responderInvalido(res, 'Filtros inválidos para el reporte de costos', errores);
  next();
};

module.exports = { idValido, fechaValida, validarGeneracion, validarOrdenDirecta, validarCambioEstado, validarHistorial, validarReporte };
