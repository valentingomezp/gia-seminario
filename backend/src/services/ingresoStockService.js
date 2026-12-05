const { QueryTypes } = require('sequelize');
const db = require('../config/database');
const Repuesto = require('../models/Repuesto_Insumo');
const { errorStock, MAXIMO_CENTESIMAS, centesimas, decimal, validarCantidad } = require('../utils/stock');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const registrarIngresoStock = async (clave, datos = {}) => {
  if (datos.confirmado !== true) throw errorStock('Confirme explícitamente el ingreso de stock.');
  if (typeof datos.solicitud_id !== 'string' || !UUID.test(datos.solicitud_id)) throw errorStock('La solicitud debe tener un identificador UUID v4 válido.');
  const aumento = validarCantidad(datos.cantidad);
  const solicitud_id = datos.solicitud_id.toLowerCase();
  const identidad = { codigo: clave.codigo, cuit_proveedor: clave.cuit_proveedor };
  return db.transaction(async (transaction) => {
    // Serializa el mismo UUID global, incluso si se lo reenvía para otro artículo.
    // Una colisión del hash solo serializa solicitudes distintas; nunca las confunde.
    await db.query('SELECT pg_advisory_xact_lock(hashtext(:solicitud_id))', { replacements: { solicitud_id }, transaction });
    const [existente] = await db.query('SELECT * FROM solicitudes_incremento_stock WHERE solicitud_id = :solicitud_id', { replacements: { solicitud_id }, type: QueryTypes.SELECT, transaction });
    if (existente) {
      if (existente.codigo !== identidad.codigo || existente.cuit_proveedor !== identidad.cuit_proveedor || centesimas(existente.cantidad) !== aumento) {
        throw errorStock('Ese identificador ya corresponde a otra solicitud. No se realizó otro incremento.', 409, 'SOLICITUD_CONFLICTO');
      }
      // Repetir una operación ya confirmada no escribe, incluso tras una baja posterior.
      return { data: existente, repetido: true };
    }
    const repuesto = await Repuesto.findOne({ where: { ...identidad, activo: true }, transaction, lock: transaction.LOCK.UPDATE });
    if (!repuesto) throw errorStock('Repuesto o insumo activo no encontrado.', 404, 'REPUESTO_NO_DISPONIBLE');
    validarCantidad(datos.cantidad, repuesto.es_fraccionable);
    if ((Object.hasOwn(datos, 'unidad_medida_esperada') && datos.unidad_medida_esperada !== repuesto.unidad_medida) ||
        (Object.hasOwn(datos, 'es_fraccionable_esperado') && datos.es_fraccionable_esperado !== repuesto.es_fraccionable)) {
      throw errorStock('La unidad o fraccionabilidad cambió. Vuelva a abrir el ingreso y revise la cantidad.', 409, 'UNIDAD_CAMBIADA');
    }
    try { validarCantidad(Number(repuesto.stock_actual), repuesto.es_fraccionable, true); }
    catch { throw errorStock('El stock vigente no es compatible con el artículo; requiere revisión.', 409, 'STOCK_INCOMPATIBLE'); }
    const nuevo = centesimas(repuesto.stock_actual) + aumento;
    if (nuevo > MAXIMO_CENTESIMAS) throw errorStock('El aumento supera el stock máximo de 99999999.99.', 400, 'STOCK_EXCEDIDO');
    const resultado = { solicitud_id, ...identidad, cantidad: decimal(aumento), stock_resultante: decimal(nuevo) };
    // La lectura bajo FOR UPDATE y esta escritura comparten transacción con el UUID.
    await repuesto.update({ stock_actual: resultado.stock_resultante }, { transaction });
    await db.query('INSERT INTO solicitudes_incremento_stock (solicitud_id, codigo, cuit_proveedor, cantidad, stock_resultante) VALUES (:solicitud_id, :codigo, :cuit_proveedor, :cantidad, :stock_resultante)', { replacements: resultado, transaction });
    return { data: resultado, repetido: false };
  });
};
module.exports = { registrarIngresoStock };
