const { Op } = require('sequelize');
const {
  sequelize,
  Cliente,
  Vehiculo,
  Estado,
  Presupuesto,
  DetalleServicio,
  DetalleRepuestoInsumo,
  RepuestoInsumo,
  OrdenTrabajo,
  DetalleOtServicio,
  DetalleOtRepuesto,
  HistorialEstadoOt,
  Servicio
} = require('../models');
const { calcularSubtotalServicio, calcularSubtotalRepuesto } = require('../utils/calculosPresupuesto');
const { buscarIngresoSinPresupuestar } = require('../utils/ingresos');
const { AMBITO_PRESUPUESTO, ESTADOS_PRESUPUESTO } = require('../constants/presupuestoConstants');
const {
  AMBITO_ORDEN_TRABAJO,
  ESTADOS_ORDEN_TRABAJO,
  TRANSICIONES_ORDEN_TRABAJO,
  ESTADOS_ABIERTOS_ORDEN_TRABAJO,
  ESTADOS_FINALES_ORDEN_TRABAJO
} = require('../constants/ordenTrabajoConstants');
const { calcularTotales } = require('../utils/calculosPresupuesto');
const { MAXIMO_CENTESIMAS, centesimas, decimal, validarCantidad } = require('../utils/stock');
const { reservasPorArticulo, reservadoDe, disponibleDe } = require('./reservaStockService');
const notificaciones = require('./notificacionesService');

const errorOt = (mensaje, statusCode, errores) =>
  Object.assign(new Error(mensaje), { statusCode, ...(errores && { errores }) });

const ATRIBUTOS_CLIENTE = ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email'];
const ATRIBUTOS_VEHICULO = ['id', 'patente', 'marca', 'modelo', 'anio', 'color'];
const ATRIBUTOS_PRESUPUESTO = [
  'id', 'motivo', 'diagnostico', 'kilometraje', 'nivel_combustible', 'estado_visual', 'fecha_hora_inicio'
];

const DIAGNOSTICO_OT_DIRECTA = 'Mantenimiento rápido: OT generada de forma directa, sin presupuesto previo.';
const HISTORIAL_OT_DIRECTA = 'Generada de forma directa (mantenimiento rápido, sin presupuesto previo)';

const estadoOt = (nombre) => Estado.obtenerPorNombre(nombre, AMBITO_ORDEN_TRABAJO);

const claveRepuesto = (codigo, cuit) => `${codigo}|${cuit}`;

const clavesDeLineas = (lineas) => ({
  [Op.or]: lineas.map((l) => ({ codigo: l.codigo_repuesto, cuit_proveedor: l.cuit_proveedor }))
});

const filtrosPersona = ({ patente, documento }) => ({
  cliente: documento ? { where: { documento: String(documento).trim() }, required: true } : {},
  vehiculo: patente ? { where: { patente: String(patente).trim().toUpperCase() }, required: true } : {}
});

// Los bloqueos siempre se toman en el mismo orden para evitar interbloqueos entre OT simultáneas.
const bloquearRepuestos = async (lineas, transaction) => {
  if (lineas.length === 0) return new Map();
  const repuestos = await RepuestoInsumo.findAll({
    where: clavesDeLineas(lineas),
    order: [['codigo', 'ASC'], ['cuit_proveedor', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE
  });
  return new Map(repuestos.map((r) => [claveRepuesto(r.codigo, r.cuit_proveedor), r]));
};

const numerarLinea = (linea) => ({
  ...linea,
  cantidad: Number(linea.cantidad),
  precio_unitario_historico: Number(linea.precio_unitario_historico),
  subtotal: Number(linea.subtotal),
  ...(linea.recargo_descuento !== undefined && { recargo_descuento: Number(linea.recargo_descuento) })
});

// Una OT directa se reconoce por el diagnóstico que el sistema deja en su presupuesto interno.
const esDirecta = (presupuesto) => presupuesto?.diagnostico === DIAGNOSTICO_OT_DIRECTA;

// SCRUM-164: situación de cada repuesto de la OT respecto del stock.
//   reservado  -> la OT está abierta: el repuesto está apartado pero sigue en el stock físico
//   descontado -> se usó: salió del stock al cerrar y entregar la OT
//   liberado   -> la OT se canceló antes de usarlo: la reserva volvió a quedar disponible
const estadoStockLinea = (linea, estadoOt) => {
  if (linea.stock_descontado) return 'descontado';
  return ESTADOS_ABIERTOS_ORDEN_TRABAJO.includes(estadoOt) ? 'reservado' : 'liberado';
};

const serializarDetalle = (orden) => {
  const { estado, servicios = [], repuestos = [], historial = [], ...json } = orden.toJSON();
  const lineasServicios = servicios.map(numerarLinea);
  const lineasRepuestos = repuestos.map((r) => ({ ...numerarLinea(r), estado_stock: estadoStockLinea(r, estado.nombre) }));
  return {
    ...json,
    estado: estado.nombre,
    es_directa: esDirecta(json.presupuesto),
    transiciones: TRANSICIONES_ORDEN_TRABAJO[estado.nombre] || [],
    servicios: lineasServicios,
    repuestos: lineasRepuestos,
    totales: calcularTotales(lineasServicios, lineasRepuestos),
    historial: historial.map((h) => ({
      id: h.id,
      estado_anterior: h.estadoAnterior ? h.estadoAnterior.nombre : null,
      estado_nuevo: h.estadoNuevo.nombre,
      fecha_hora: h.fecha_hora,
      observacion: h.observacion
    }))
  };
};

const obtenerDetalle = async (id) => {
  const orden = await OrdenTrabajo.findByPk(id, {
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO },
      { model: Estado, as: 'estado', attributes: ['id', 'nombre'] },
      { model: Presupuesto, as: 'presupuesto', attributes: ATRIBUTOS_PRESUPUESTO },
      { model: DetalleOtServicio, as: 'servicios' },
      { model: DetalleOtRepuesto, as: 'repuestos' },
      {
        model: HistorialEstadoOt,
        as: 'historial',
        include: [
          { model: Estado, as: 'estadoAnterior', attributes: ['nombre'] },
          { model: Estado, as: 'estadoNuevo', attributes: ['nombre'] }
        ]
      }
    ],
    order: [
      [{ model: DetalleOtServicio, as: 'servicios' }, 'numero_item', 'ASC'],
      [{ model: DetalleOtRepuesto, as: 'repuestos' }, 'numero_item', 'ASC'],
      [{ model: HistorialEstadoOt, as: 'historial' }, 'id', 'ASC']
    ]
  });
  if (!orden) throw errorOt(`No existe la orden de trabajo #${id}`, 404);
  return serializarDetalle(orden);
};

const listarOrdenes = async ({ estado, abiertas, patente, documento } = {}) => {
  let estados = Object.values(ESTADOS_ORDEN_TRABAJO);
  if (abiertas) estados = [...ESTADOS_ABIERTOS_ORDEN_TRABAJO];
  if (estado) estados = estados.filter((nombre) => nombre === estado);

  const filtros = filtrosPersona({ patente, documento });
  const ordenes = await OrdenTrabajo.findAll({
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE, ...filtros.cliente },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO, ...filtros.vehiculo },
      {
        model: Estado,
        as: 'estado',
        attributes: ['id', 'nombre'],
        where: { nombre: estados, ambito: AMBITO_ORDEN_TRABAJO },
        required: true
      },
      { model: Presupuesto, as: 'presupuesto', attributes: ['id', 'motivo', 'diagnostico'] },
      { model: DetalleOtServicio, as: 'servicios', attributes: ['id', 'subtotal'], required: false },
      { model: DetalleOtRepuesto, as: 'repuestos', attributes: ['id', 'subtotal'], required: false }
    ],
    order: [['fecha_generacion', 'DESC'], ['id', 'DESC']]
  });

  return ordenes.map((orden) => ({
    id: orden.id,
    estado: orden.estado.nombre,
    presupuesto_id: orden.presupuesto_id,
    es_directa: esDirecta(orden.presupuesto),
    motivo: orden.presupuesto.motivo,
    fecha_generacion: orden.fecha_generacion,
    fecha_inicio_trabajo: orden.fecha_inicio_trabajo,
    fecha_cierre: orden.fecha_cierre,
    total: calcularTotales(orden.servicios, orden.repuestos).total,
    cliente: orden.cliente,
    vehiculo: orden.vehiculo
  }));
};

// SCRUM-26: historial de OT cerradas (Finalizada o Cancelada).
// Las fechas llegan como 'AAAA-MM-DD' y se toma el día completo, en la hora local del servidor.
const inicioDelDia = (fecha) => new Date(`${fecha}T00:00:00`);
const finDelDia = (fecha) => new Date(`${fecha}T23:59:59.999`);

const listarHistorial = async ({ estado, patente, documento, desde, hasta } = {}) => {
  const estados = estado ? [estado] : [...ESTADOS_FINALES_ORDEN_TRABAJO];

  // El rango se aplica sobre la fecha de cierre: es cuando la OT entra al historial.
  const fechaCierre = {};
  if (desde) fechaCierre[Op.gte] = inicioDelDia(desde);
  if (hasta) fechaCierre[Op.lte] = finDelDia(hasta);

  const filtros = filtrosPersona({ patente, documento });
  const ordenes = await OrdenTrabajo.findAll({
    where: desde || hasta ? { fecha_cierre: fechaCierre } : {},
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE, ...filtros.cliente },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO, ...filtros.vehiculo },
      {
        model: Estado,
        as: 'estado',
        attributes: ['id', 'nombre'],
        where: { nombre: estados, ambito: AMBITO_ORDEN_TRABAJO },
        required: true
      },
      { model: Presupuesto, as: 'presupuesto', attributes: ['id', 'motivo', 'diagnostico'] },
      { model: DetalleOtServicio, as: 'servicios', attributes: ['id', 'subtotal'], required: false },
      { model: DetalleOtRepuesto, as: 'repuestos', attributes: ['id', 'subtotal'], required: false }
    ],
    // La última cerrada primero.
    order: [['fecha_cierre', 'DESC'], ['id', 'DESC']]
  });

  return ordenes.map((orden) => ({
    id: orden.id,
    estado: orden.estado.nombre,
    presupuesto_id: orden.presupuesto_id,
    es_directa: esDirecta(orden.presupuesto),
    motivo: orden.presupuesto.motivo,
    fecha_generacion: orden.fecha_generacion,
    fecha_inicio_trabajo: orden.fecha_inicio_trabajo,
    fecha_cierre: orden.fecha_cierre,
    total: calcularTotales(orden.servicios, orden.repuestos).total,
    cliente: orden.cliente,
    vehiculo: orden.vehiculo
  }));
};

// Presupuestos aprobados que todavía no generaron OT, con el stock vigente de cada repuesto.
const listarPorGenerar = async ({ patente, documento } = {}) => {
  const estadoAprobado = await Estado.findOne({
    where: { nombre: ESTADOS_PRESUPUESTO.APROBADO, ambito: AMBITO_PRESUPUESTO }
  });
  if (!estadoAprobado) return [];

  const filtros = filtrosPersona({ patente, documento });
  const presupuestos = await Presupuesto.findAll({
    where: { estado_id: estadoAprobado.id },
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE, ...filtros.cliente },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO, ...filtros.vehiculo },
      { model: OrdenTrabajo, as: 'ordenTrabajo', attributes: ['id'], required: false },
      { model: DetalleServicio, as: 'detalleServicios', required: false },
      { model: DetalleRepuestoInsumo, as: 'detalleRepuestos', required: false }
    ],
    order: [['fecha_hora_inicio', 'ASC']]
  });

  const pendientes = presupuestos.filter((p) => !p.ordenTrabajo);
  const lineasRepuestos = pendientes.flatMap((p) => p.detalleRepuestos);
  const repuestos = lineasRepuestos.length
    ? await RepuestoInsumo.findAll({
        where: clavesDeLineas(lineasRepuestos),
        attributes: ['codigo', 'cuit_proveedor', 'stock_actual', 'unidad_medida']
      })
    : [];
  const articulos = new Map(repuestos.map((r) => [claveRepuesto(r.codigo, r.cuit_proveedor), r]));
  // SCRUM-164: lo que ya está reservado por otras OT no cuenta como disponible.
  const reservas = lineasRepuestos.length ? await reservasPorArticulo(lineasRepuestos) : new Map();

  return pendientes.map((p) => ({
    id: p.id,
    fecha_hora_inicio: p.fecha_hora_inicio,
    motivo: p.motivo,
    diagnostico: p.diagnostico,
    total: calcularTotales(p.detalleServicios, p.detalleRepuestos).total,
    cliente: p.cliente,
    vehiculo: p.vehiculo,
    servicios: p.detalleServicios.map((l) => ({ id: l.id, nombre: l.nombre, cantidad: Number(l.cantidad) })),
    repuestos: p.detalleRepuestos.map((l) => {
      const articulo = articulos.get(claveRepuesto(l.codigo_repuesto, l.cuit_proveedor));
      return {
        id: l.id,
        codigo: l.codigo_repuesto,
        descripcion: l.descripcion,
        cantidad: Number(l.cantidad),
        unidad_medida: articulo ? articulo.unidad_medida : null,
        stock_actual: articulo ? Number(articulo.stock_actual) : 0,
        stock_reservado: articulo ? Number(decimal(reservadoDe(reservas, articulo.codigo, articulo.cuit_proveedor))) : 0,
        stock_disponible: articulo ? Number(decimal(disponibleDe(articulo, reservas))) : 0,
        alcanza: Boolean(articulo) && disponibleDe(articulo, reservas) >= centesimas(l.cantidad)
      };
    })
  }));
};

const validarPresupuestoGenerable = async (presupuestoId, transaction) => {
  const presupuesto = await Presupuesto.findByPk(presupuestoId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!presupuesto) throw errorOt(`No se puede generar la OT: no existe el presupuesto #${presupuestoId}`, 404);

  const estado = await Estado.findByPk(presupuesto.estado_id, { transaction });
  if (estado?.nombre !== ESTADOS_PRESUPUESTO.APROBADO) {
    throw errorOt(
      `No se puede generar la OT: el presupuesto #${presupuestoId} está en estado '${estado?.nombre ?? 'desconocido'}' y debe estar Aprobado`,
      409
    );
  }

  const existente = await OrdenTrabajo.findOne({ where: { presupuesto_id: presupuesto.id }, transaction });
  if (existente) throw errorOt(`El presupuesto #${presupuestoId} ya generó la OT #${existente.id}`, 409);

  return presupuesto;
};

const validarVehiculoDisponible = async (presupuesto, transaction) => {
  // Serializa la generación por vehículo: dos solicitudes simultáneas no pueden abrir dos OT.
  const vehiculo = await Vehiculo.findByPk(presupuesto.vehiculo_id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!vehiculo?.activo) throw errorOt('No se puede generar la OT: el vehículo está dado de baja', 409);

  const cliente = await Cliente.findByPk(presupuesto.cliente_id, { transaction });
  if (!cliente?.activo) throw errorOt('No se puede generar la OT: el cliente está dado de baja', 409);

  const abierta = await OrdenTrabajo.findOne({
    where: { vehiculo_id: vehiculo.id },
    include: [{
      model: Estado,
      as: 'estado',
      attributes: [],
      required: true,
      where: { nombre: ESTADOS_ABIERTOS_ORDEN_TRABAJO, ambito: AMBITO_ORDEN_TRABAJO }
    }],
    transaction
  });
  if (abierta) {
    throw errorOt(`El vehículo ${vehiculo.patente} ya tiene abierta la OT #${abierta.id}. Finalizala o cancelala antes de generar otra`, 409);
  }
};

const copiarLineaServicio = (linea, ordenId) => ({
  orden_trabajo_id: ordenId,
  servicio_id: linea.servicio_id,
  numero_item: linea.numero_item,
  nombre: linea.nombre,
  cantidad: linea.cantidad,
  precio_unitario_historico: linea.precio_unitario_historico,
  recargo_descuento: linea.recargo_descuento,
  subtotal: linea.subtotal
});

const copiarLineaRepuesto = (linea, ordenId) => ({
  orden_trabajo_id: ordenId,
  stock_descontado: false,
  codigo_repuesto: linea.codigo_repuesto,
  cuit_proveedor: linea.cuit_proveedor,
  numero_item: linea.numero_item,
  descripcion: linea.descripcion,
  cantidad: linea.cantidad,
  precio_unitario_historico: linea.precio_unitario_historico,
  subtotal: linea.subtotal
});

// SCRUM-164: se compara contra el stock DISPONIBLE (stock físico menos lo reservado por otras OT
// abiertas), sumando las líneas que piden el mismo artículo.
const buscarFaltantes = (lineasRepuestos, articulos, reservas = new Map()) => {
  const pedidos = new Map();
  for (const linea of lineasRepuestos) {
    const k = claveRepuesto(linea.codigo_repuesto, linea.cuit_proveedor);
    const previo = pedidos.get(k);
    pedidos.set(k, { linea: previo?.linea || linea, cantidad: (previo?.cantidad || 0n) + centesimas(linea.cantidad) });
  }
  return [...pedidos.entries()].flatMap(([k, { linea, cantidad }]) => {
    const articulo = articulos.get(k);
    const etiqueta = `${linea.codigo_repuesto} (${linea.descripcion})`;
    if (!articulo) return [`${etiqueta}: el artículo ya no existe`];
    const disponible = disponibleDe(articulo, reservas);
    if (disponible < cantidad) {
      const reservado = reservadoDe(reservas, articulo.codigo, articulo.cuit_proveedor);
      const detalle = reservado > 0n ? ` (stock ${Number(articulo.stock_actual)}, reservado en otras OT ${Number(decimal(reservado))})` : '';
      return [`${etiqueta}: se necesitan ${Number(decimal(cantidad))} y hay ${Number(decimal(disponible))} disponibles${detalle}`];
    }
    return [];
  });
};

const textoOpcional = (valor) => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

// Verifica el stock disponible, crea la OT con una copia de las líneas (que quedan reservadas)
// y registra el estado inicial. Lo comparten la generación desde un presupuesto (SCRUM-21) y la OT directa.
const crearOrden = async ({ presupuesto, lineasServicios, lineasRepuestos, texto, observacionHistorial, estadoInicial }, transaction) => {
  // El bloqueo de los artículos serializa las reservas: dos OT simultáneas no pueden apartar la misma unidad.
  const articulos = await bloquearRepuestos(lineasRepuestos, transaction);
  const reservas = lineasRepuestos.length ? await reservasPorArticulo(lineasRepuestos, { transaction }) : new Map();
  const faltantes = buscarFaltantes(lineasRepuestos, articulos, reservas);
  if (faltantes.length > 0) {
    throw errorOt('No se puede generar la OT: no hay stock suficiente', 409, faltantes);
  }

  const orden = await OrdenTrabajo.create({
    presupuesto_id: presupuesto.id,
    cliente_id: presupuesto.cliente_id,
    vehiculo_id: presupuesto.vehiculo_id,
    estado_id: estadoInicial.id,
    observaciones: texto
  }, { transaction });

  await DetalleOtServicio.bulkCreate(lineasServicios.map((l) => copiarLineaServicio(l, orden.id)), { transaction });
  await DetalleOtRepuesto.bulkCreate(lineasRepuestos.map((l) => copiarLineaRepuesto(l, orden.id)), { transaction });

  await HistorialEstadoOt.create({
    orden_trabajo_id: orden.id,
    estado_anterior_id: null,
    estado_nuevo_id: estadoInicial.id,
    observacion: observacionHistorial
  }, { transaction });

  return orden;
};

// SCRUM-21: genera la OT desde un presupuesto aprobado. SCRUM-164: sus repuestos quedan reservados.
const generarOrden = async ({ presupuesto_id, observaciones }) => {
  const estadoInicial = await estadoOt(ESTADOS_ORDEN_TRABAJO.PENDIENTE);
  const texto = textoOpcional(observaciones);

  const { ordenId, advertencias } = await sequelize.transaction(async (transaction) => {
    const presupuesto = await validarPresupuestoGenerable(Number(presupuesto_id), transaction);
    await validarVehiculoDisponible(presupuesto, transaction);

    const lineasServicios = await DetalleServicio.findAll({
      where: { presupuesto_id: presupuesto.id }, order: [['numero_item', 'ASC']], transaction
    });
    const lineasRepuestos = await DetalleRepuestoInsumo.findAll({
      where: { presupuesto_id: presupuesto.id }, order: [['numero_item', 'ASC']], transaction
    });

    const orden = await crearOrden({
      presupuesto,
      lineasServicios,
      lineasRepuestos,
      texto,
      observacionHistorial: `Generada desde el presupuesto #${presupuesto.id}`,
      estadoInicial
    }, transaction);

    return { ordenId: orden.id, advertencias: [] };
  });

  return { data: await obtenerDetalle(ordenId), advertencias };
};

// --- OT directa (mantenimiento rápido) ---
// Para trabajos simples (cambio de aceite, filtros, etc.) el taller no presupuesta: el cliente
// pide el trabajo y se hace. Para no romper la trazabilidad (toda OT cuelga de un presupuesto),
// el sistema registra internamente un presupuesto ya Aprobado con las mismas líneas y genera la OT
// en la misma transacción. Si algo falla, no queda ni el presupuesto ni la OT.

const clavePedido = (codigo, cuit) => `${codigo}|${cuit}`;

// Arma las líneas con el precio vigente del catálogo (snapshot), igual que un presupuesto.
const armarLineasDirectas = async ({ servicios = [], repuestos = [] }, transaction) => {
  const idsServicios = servicios.map((s) => Number(s.servicio_id));
  const serviciosDB = idsServicios.length
    ? await Servicio.findAll({ where: { id: idsServicios, activo: true }, transaction })
    : [];
  const mapaServicios = new Map(serviciosDB.map((s) => [Number(s.id), s]));
  const serviciosFaltantes = idsServicios.filter((id) => !mapaServicios.has(id));
  if (serviciosFaltantes.length) {
    throw errorOt(`Los siguientes servicios no existen o están dados de baja: ${serviciosFaltantes.join(', ')}`, 404);
  }

  const pedidos = repuestos.map((r) => ({
    codigo: String(r.codigo).trim(),
    cuit_proveedor: String(r.cuit_proveedor).trim(),
    cantidad: Number(r.cantidad)
  }));
  const repuestosDB = pedidos.length
    ? await RepuestoInsumo.findAll({
        where: { activo: true, [Op.or]: pedidos.map(({ codigo, cuit_proveedor }) => ({ codigo, cuit_proveedor })) },
        transaction
      })
    : [];
  const mapaRepuestos = new Map(repuestosDB.map((r) => [clavePedido(r.codigo, r.cuit_proveedor), r]));

  const lineasServicios = servicios.map((s, i) => {
    const servicio = mapaServicios.get(Number(s.servicio_id));
    const cantidad = Number(s.cantidad);
    const recargo = Number(s.recargo_descuento || 0);
    const precio = Number(servicio.precio_base);
    return {
      servicio_id: servicio.id,
      numero_item: i + 1,
      nombre: servicio.nombre,
      cantidad,
      precio_unitario_historico: precio,
      recargo_descuento: recargo,
      subtotal: calcularSubtotalServicio(precio, cantidad, recargo)
    };
  });

  const lineasRepuestos = pedidos.map((p, i) => {
    const repuesto = mapaRepuestos.get(clavePedido(p.codigo, p.cuit_proveedor));
    if (!repuesto) {
      throw errorOt(`El repuesto/insumo '${p.codigo}' (CUIT ${p.cuit_proveedor}) no existe o está dado de baja`, 404);
    }
    if (!repuesto.es_fraccionable && !Number.isInteger(p.cantidad)) {
      throw errorOt(`El repuesto/insumo '${p.codigo}' no es fraccionable: la cantidad debe ser un número entero`, 400);
    }
    const precio = Number(repuesto.precio_venta_unidad);
    return {
      codigo_repuesto: repuesto.codigo,
      cuit_proveedor: repuesto.cuit_proveedor,
      numero_item: i + 1,
      descripcion: repuesto.descripcion,
      cantidad: p.cantidad,
      precio_unitario_historico: precio,
      subtotal: calcularSubtotalRepuesto(precio, p.cantidad)
    };
  });

  return { lineasServicios, lineasRepuestos };
};

const generarOrdenDirecta = async ({
  documento, patente, motivo, kilometraje, nivel_combustible, servicios = [], repuestos = [], observaciones
}) => {
  const estadoInicial = await estadoOt(ESTADOS_ORDEN_TRABAJO.PENDIENTE);
  const estadoAprobado = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.APROBADO, AMBITO_PRESUPUESTO);
  const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);

  const ordenId = await sequelize.transaction(async (transaction) => {
    const dni = String(documento).trim();
    const cliente = await Cliente.findOne({ where: { documento: dni, activo: true }, transaction });
    if (!cliente) throw errorOt(`No se puede generar la OT: el cliente con DNI ${dni} no existe`, 404);

    const patenteNormalizada = String(patente).trim().toUpperCase();
    const vehiculo = await Vehiculo.findOne({ where: { patente: patenteNormalizada, activo: true }, transaction });
    if (!vehiculo) throw errorOt(`No se puede generar la OT: no existe el vehículo con patente ${patenteNormalizada}`, 404);
    if (vehiculo.cliente_id !== cliente.id) {
      throw errorOt(`El vehículo ${patenteNormalizada} no pertenece al cliente con DNI ${dni}`, 409);
    }

    // Bloquea el vehículo y rechaza si ya tiene una OT abierta.
    await validarVehiculoDisponible({ vehiculo_id: vehiculo.id, cliente_id: cliente.id }, transaction);

    // Si el vehículo ya ingresó por el circuito normal, se sigue con ese ingreso para no dejarlo colgado.
    const ingreso = await buscarIngresoSinPresupuestar(vehiculo.id, estadoPendiente.id, { transaction });
    if (ingreso) {
      throw errorOt(
        `El vehículo ${patenteNormalizada} tiene el ingreso #${ingreso.id} pendiente de revisión/presupuesto: continuá el trabajo desde ese ingreso`,
        409
      );
    }

    const { lineasServicios, lineasRepuestos } = await armarLineasDirectas({ servicios, repuestos }, transaction);

    const ahora = new Date();
    const presupuesto = await Presupuesto.create({
      cliente_id: cliente.id,
      vehiculo_id: vehiculo.id,
      estado_id: estadoAprobado.id,
      motivo: String(motivo).trim(),
      diagnostico: DIAGNOSTICO_OT_DIRECTA,
      fecha_hora_inicio: ahora,
      fecha_vigencia: ahora,
      kilometraje: kilometraje === undefined || kilometraje === null || kilometraje === '' ? null : Number(kilometraje),
      nivel_combustible: nivel_combustible || null
    }, { transaction });

    if (lineasServicios.length) {
      await DetalleServicio.bulkCreate(lineasServicios.map((l) => ({ ...l, presupuesto_id: presupuesto.id })), { transaction });
    }
    if (lineasRepuestos.length) {
      await DetalleRepuestoInsumo.bulkCreate(lineasRepuestos.map((l) => ({ ...l, presupuesto_id: presupuesto.id })), { transaction });
    }

    const orden = await crearOrden({
      presupuesto,
      lineasServicios,
      lineasRepuestos,
      texto: textoOpcional(observaciones),
      observacionHistorial: HISTORIAL_OT_DIRECTA,
      estadoInicial
    }, transaction);

    return orden.id;
  });

  return { data: await obtenerDetalle(ordenId), advertencias: [] };
};

const devolverStock = async (ordenId, transaction) => {
  const lineas = await DetalleOtRepuesto.findAll({ where: { orden_trabajo_id: ordenId, stock_descontado: true }, transaction });
  const articulos = await bloquearRepuestos(lineas, transaction);
  for (const linea of lineas) {
    const articulo = articulos.get(claveRepuesto(linea.codigo_repuesto, linea.cuit_proveedor));
    if (!articulo) throw errorOt(`No se puede devolver al stock: el artículo ${linea.codigo_repuesto} ya no existe`, 409);
    const nuevo = centesimas(articulo.stock_actual) + centesimas(linea.cantidad);
    if (nuevo > MAXIMO_CENTESIMAS) throw errorOt(`No se puede devolver al stock: ${linea.codigo_repuesto} supera el máximo permitido`, 409);
    await articulo.update({ stock_actual: decimal(nuevo) }, { transaction });
  }
  return lineas.length > 0;
};

// SCRUM-25: la fila de OT ya está bloqueada; los adicionales toman el mismo bloqueo.
const descontarStockPendiente = async (ordenId, transaction) => {
  const lineas = await DetalleOtRepuesto.findAll({ where: { orden_trabajo_id: ordenId }, transaction });
  const pendientes = lineas.filter((linea) => linea.stock_descontado === false);
  const articulos = await bloquearRepuestos(pendientes, transaction);
  const consumos = new Map();
  for (const linea of pendientes) {
    const clave = claveRepuesto(linea.codigo_repuesto, linea.cuit_proveedor);
    const articulo = articulos.get(clave);
    if (!articulo) throw errorOt(`No se puede cerrar la OT: el artículo ${linea.codigo_repuesto} (CUIT ${linea.cuit_proveedor}) ya no existe`, 409);
    let cantidad;
    try {
      cantidad = validarCantidad(Number(linea.cantidad), articulo.es_fraccionable);
      validarCantidad(Number(articulo.stock_actual), articulo.es_fraccionable, true);
    } catch {
      throw errorOt(`No se puede cerrar la OT: cantidad o stock incompatible de ${linea.codigo_repuesto} (CUIT ${linea.cuit_proveedor})`, 409);
    }
    consumos.set(clave, (consumos.get(clave) || 0n) + cantidad);
  }

  // Validar el total agrupado de todos los artículos antes de escribir.
  const faltantes = [];
  for (const [clave, cantidad] of consumos) {
    const articulo = articulos.get(clave);
    if (centesimas(articulo.stock_actual) < cantidad) {
      faltantes.push(`${articulo.codigo} (CUIT ${articulo.cuit_proveedor}): se necesitan ${decimal(cantidad)} y hay ${articulo.stock_actual}`);
    }
  }
  if (faltantes.length) throw errorOt('No se puede cerrar y entregar la OT: no hay stock suficiente', 409, faltantes);

  const advertencias = [];
  for (const [clave, cantidad] of consumos) {
    const articulo = articulos.get(clave);
    const nuevo = centesimas(articulo.stock_actual) - cantidad;
    await articulo.update({ stock_actual: decimal(nuevo) }, { transaction });
    if (nuevo <= centesimas(articulo.stock_minimo)) {
      advertencias.push(`${articulo.codigo} (CUIT ${articulo.cuit_proveedor}) quedó con stock ${decimal(nuevo)}: necesita reposición`);
    }
  }
  if (pendientes.length) {
    await DetalleOtRepuesto.update({ stock_descontado: true }, {
      where: { id: pendientes.map((linea) => linea.id), stock_descontado: false }, transaction
    });
  }
  return advertencias;
};

// SCRUM-22: actualiza el estado según el DTE y deja constancia en el historial.
const actualizarEstado = async (id, { estado, observacion }) => {
  const texto = observacion && observacion.trim() ? observacion.trim() : null;

  const { stockDevuelto, reservaLiberada, advertencias } = await sequelize.transaction(async (transaction) => {
    const orden = await OrdenTrabajo.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!orden) throw errorOt(`No se puede actualizar el estado: no existe la OT #${id}`, 404);

    const estadoActual = await Estado.findByPk(orden.estado_id, { transaction });
    const permitidas = TRANSICIONES_ORDEN_TRABAJO[estadoActual.nombre] || [];
    if (!permitidas.includes(estado)) {
      const ayuda = permitidas.length ? `Puede pasar a: ${permitidas.join(', ')}` : 'Es un estado final';
      throw errorOt(`La OT #${id} está en estado '${estadoActual.nombre}' y no puede pasar a '${estado}'. ${ayuda}`, 409);
    }

    const estadoDestino = await Estado.obtenerPorNombre(estado, AMBITO_ORDEN_TRABAJO, { transaction });
    const ahora = new Date();
    const cambios = { estado_id: estadoDestino.id };
    if (estado === ESTADOS_ORDEN_TRABAJO.EN_PROCESO && !orden.fecha_inicio_trabajo) cambios.fecha_inicio_trabajo = ahora;
    if (estado === ESTADOS_ORDEN_TRABAJO.FINALIZADA || estado === ESTADOS_ORDEN_TRABAJO.CANCELADA) cambios.fecha_cierre = ahora;
    const avisos = estado === ESTADOS_ORDEN_TRABAJO.FINALIZADA
      ? await descontarStockPendiente(orden.id, transaction) : [];
    if (estado === ESTADOS_ORDEN_TRABAJO.FINALIZADA) cambios.fecha_entrega = ahora;

    // Compatibilidad histórica: solo devolver líneas ya descontadas al cancelar desde Pendiente.
    const cancelaSinIniciar = estado === ESTADOS_ORDEN_TRABAJO.CANCELADA && estadoActual.nombre === ESTADOS_ORDEN_TRABAJO.PENDIENTE;
    const devuelto = cancelaSinIniciar && await devolverStock(orden.id, transaction);
    if (devuelto) cambios.stock_devuelto = true;
    // SCRUM-164: al cancelar, lo que estaba reservado y no se usó vuelve a estar disponible.
    const reservaLiberada = estado === ESTADOS_ORDEN_TRABAJO.CANCELADA &&
      (await DetalleOtRepuesto.count({ where: { orden_trabajo_id: orden.id, stock_descontado: false }, transaction })) > 0;

    await orden.update(cambios, { transaction });
    await HistorialEstadoOt.create({
      orden_trabajo_id: orden.id,
      estado_anterior_id: estadoActual.id,
      estado_nuevo_id: estadoDestino.id,
      fecha_hora: ahora,
      observacion: texto
    }, { transaction });

    return { stockDevuelto: devuelto, reservaLiberada, advertencias: avisos };
  });

  const data = await obtenerDetalle(id);
  // SCRUM-158: al quedar lista se avisa al cliente. Se hace después del COMMIT y nunca
  // revierte el cambio de estado: el resultado del envío se informa aparte.
  const correo = estado === ESTADOS_ORDEN_TRABAJO.LISTA_PARA_RETIRAR
    ? await notificaciones.avisarListoParaRetirar(data) : undefined;
  return { data, stockDevuelto, reservaLiberada, advertencias, ...(correo && { correo }) };
};

// SCRUM-158: reenviar el aviso de que el vehículo está listo para retirar.
const reenviarAvisoRetiro = async (id) => {
  const data = await obtenerDetalle(id);
  return { data, correo: await notificaciones.avisarListoParaRetirar(data) };
};

module.exports = {
  listarOrdenes,
  listarHistorial,
  listarPorGenerar,
  obtenerDetalle,
  generarOrden,
  generarOrdenDirecta,
  actualizarEstado,
  reenviarAvisoRetiro,
  DIAGNOSTICO_OT_DIRECTA
};
