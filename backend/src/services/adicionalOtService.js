const { sequelize, OrdenTrabajo, Estado, Servicio, RepuestoInsumo, DetalleOtServicio, DetalleOtRepuesto } = require('../models');
const { obtenerDetalle } = require('./ordenTrabajoService');
const { AMBITO_ORDEN_TRABAJO, ESTADOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { validarDatosAdicional, errorAdicional } = require('../middlewares/validarAdicionalOt');
const { centesimas, validarCantidad } = require('../utils/stock');
const { reservasPorArticulo, disponibleDe } = require('./reservaStockService');
const { centavos, esDecimalValido } = require('../utils/precios');
const { calcularSubtotalServicio, calcularSubtotalRepuesto } = require('../utils/calculosPresupuesto');

const PERMITIDOS = [ESTADOS_ORDEN_TRABAJO.EN_PROCESO, ESTADOS_ORDEN_TRABAJO.EN_ESPERA];

const coincide = (linea, id, datos, tipo) => Number(linea.orden_trabajo_id) === Number(id) &&
  Number(linea.cantidad) === datos.cantidad && Number(linea.precio_unitario_historico) === datos.precio_unitario_esperado &&
  (tipo === 'servicio' ? Number(linea.servicio_id) === Number(datos.servicio_id) :
    linea.codigo_repuesto === datos.codigo_repuesto && linea.cuit_proveedor === datos.cuit_proveedor);

const registrar = async (id, datos, tipo) => {
  validarDatosAdicional(id, datos, tipo);
  const solicitud_id = datos.solicitud_id.toLowerCase();
  const Modelo = tipo === 'servicio' ? DetalleOtServicio : DetalleOtRepuesto;
  const OtroModelo = tipo === 'servicio' ? DetalleOtRepuesto : DetalleOtServicio;
  const repetido = await sequelize.transaction(async (transaction) => {
    // Mismo UUID global para los dos tipos y todas las OT. Tomar antes de cualquier fila.
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:solicitud_id))', { replacements: { solicitud_id }, transaction });
    const anterior = await Modelo.findOne({ where: { solicitud_id }, transaction });
    const otro = await OtroModelo.findOne({ where: { solicitud_id }, transaction });
    if (otro || (anterior && !coincide(anterior, id, datos, tipo))) {
      throw errorAdicional('El UUID ya corresponde a otro adicional. No se registró una nueva línea.', 409, 'SOLICITUD_CONFLICTO');
    }
    // La repetición confirmada se reconoce aun si después cerraron la OT o dieron de baja el concepto.
    if (anterior) return true;

    const orden = await OrdenTrabajo.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!orden) throw errorAdicional(`No existe la orden de trabajo #${id}`, 404, 'OT_NO_ENCONTRADA');
    const estado = await Estado.findByPk(orden.estado_id, { transaction });
    if (estado?.ambito !== AMBITO_ORDEN_TRABAJO || !PERMITIDOS.includes(estado?.nombre)) {
      throw errorAdicional('Solo se pueden agregar adicionales en una OT En proceso o En espera.', 409, 'ESTADO_NO_PERMITIDO');
    }

    const where = tipo === 'servicio' ? { id: Number(datos.servicio_id) } :
      { codigo: datos.codigo_repuesto, cuit_proveedor: datos.cuit_proveedor };
    const Catalogo = tipo === 'servicio' ? Servicio : RepuestoInsumo;
    const concepto = await Catalogo.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
    if (!concepto?.activo) throw errorAdicional('El concepto no existe o está inactivo. Seleccione otro del catálogo.', 404, 'CONCEPTO_NO_DISPONIBLE');
    const precio = Number(tipo === 'servicio' ? concepto.precio_base : concepto.precio_venta_unidad);
    if (!esDecimalValido(precio, { cero: true })) throw errorAdicional('El precio vigente requiere revisión en el catálogo.', 409, 'PRECIO_INVALIDO');
    if (centavos(precio) !== centavos(datos.precio_unitario_esperado)) {
      throw errorAdicional('El precio cambió. Revise el nuevo importe y vuelva a confirmar.', 409, 'PRECIO_CAMBIADO', { precio_unitario_actual: precio });
    }

    if (tipo === 'repuesto') {
      if (datos.unidad_medida_esperada !== concepto.unidad_medida || datos.es_fraccionable_esperado !== concepto.es_fraccionable) {
        throw errorAdicional('La unidad o fraccionabilidad cambió. Revise nuevamente el artículo.', 409, 'UNIDAD_CAMBIADA');
      }
      const consumo = validarCantidad(datos.cantidad, concepto.es_fraccionable);
      try { validarCantidad(Number(concepto.stock_actual), concepto.es_fraccionable, true); }
      catch { throw errorAdicional('El stock vigente requiere revisión.', 409, 'STOCK_INCOMPATIBLE'); }
      // SCRUM-164: el adicional también se reserva, así que se compara con lo disponible
      // (stock físico menos lo reservado por las OT abiertas, incluida esta).
      const reservas = await reservasPorArticulo([concepto], { transaction });
      if (disponibleDe(concepto, reservas) < consumo) throw errorAdicional('No hay stock disponible suficiente para registrar el repuesto adicional (parte del stock está reservado en otras OT).', 409, 'STOCK_INSUFICIENTE');
    }

    const subtotal = tipo === 'servicio' ? calcularSubtotalServicio(precio, datos.cantidad) : calcularSubtotalRepuesto(precio, datos.cantidad);
    if (!esDecimalValido(subtotal, { cero: true, maximo: 9999999999.99 })) throw errorAdicional('El subtotal supera el máximo admitido para una línea.');
    // El bloqueo de la OT serializa la numeración con otros adicionales y con su cierre.
    const maximo = await Modelo.max('numero_item', { where: { orden_trabajo_id: orden.id }, transaction });
    const numero_item = Number(maximo || 0) + 1;
    if (numero_item > 2147483647) throw errorAdicional('Se alcanzó el máximo de ítems de la OT.', 409, 'ITEMS_EXCEDIDOS');
    await Modelo.create({
      orden_trabajo_id: orden.id, numero_item, es_adicional: true, solicitud_id,
      cantidad: datos.cantidad, precio_unitario_historico: precio, subtotal,
      ...(tipo === 'servicio' ? { servicio_id: concepto.id, nombre: concepto.nombre, recargo_descuento: 0 } :
        { codigo_repuesto: concepto.codigo, cuit_proveedor: concepto.cuit_proveedor, descripcion: concepto.descripcion || concepto.codigo, stock_descontado: false })
      // createdAt lo genera Sequelize en este momento; no se copia la fecha de generación de OT.
    }, { transaction });
    return false;
  });
  // Si esta lectura falla tras COMMIT, el cliente conserva el UUID para recuperar el resultado.
  return { data: await obtenerDetalle(Number(id)), repetido };
};

module.exports = {
  agregarServicio: (id, datos) => registrar(id, datos, 'servicio'),
  agregarRepuesto: (id, datos) => registrar(id, datos, 'repuesto')
};
