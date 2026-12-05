const { Op } = require('sequelize');
const {
  sequelize,
  Presupuesto,
  Estado,
  Cliente,
  Vehiculo,
  Servicio,
  RepuestoInsumo,
  DetalleServicio,
  DetalleRepuestoInsumo,
  OrdenTrabajo
} = require('../models');
const {
  AMBITO_PRESUPUESTO,
  ESTADOS_PRESUPUESTO,
  SITUACION_INGRESO,
  DIAS_VIGENCIA_DEFECTO
} = require('../constants/presupuestoConstants');
const {
  calcularSubtotalServicio,
  calcularSubtotalRepuesto,
  calcularTotales,
  calcularSituacion
} = require('../utils/calculosPresupuesto');
const { buscarIngresoSinPresupuestar } = require('../utils/ingresos');
const { reservasPorArticulo, conDisponibilidad } = require('../services/reservaStockService');
const notificaciones = require('../services/notificacionesService');
const { patenteParcial, documentoParcial } = require('../utils/busquedaParcial');

/**
 * Error de regla de negocio: se traduce a una respuesta HTTP controlada
 * (el resto de errores se delega al errorHandler con next(error)).
 */
class ErrorNegocio extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

const ATRIBUTOS_CLIENTE = ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email'];
const ATRIBUTOS_VEHICULO = ['id', 'patente', 'marca', 'modelo', 'anio', 'color'];

const idValido = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

const includeCompleto = () => [
  { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE },
  { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO },
  { model: Estado, as: 'estado', attributes: ['id', 'nombre'] },
  { model: DetalleServicio, as: 'detalleServicios' },
  { model: DetalleRepuestoInsumo, as: 'detalleRepuestos' },
  { model: OrdenTrabajo, as: 'ordenTrabajo', attributes: ['id'], required: false }
];

const ordenDetalle = () => [
  [{ model: DetalleServicio, as: 'detalleServicios' }, 'numero_item', 'ASC'],
  [{ model: DetalleRepuestoInsumo, as: 'detalleRepuestos' }, 'numero_item', 'ASC']
];

const numerarDetalle = (detalle) => ({
  ...detalle,
  cantidad: Number(detalle.cantidad),
  precio_unitario_historico: Number(detalle.precio_unitario_historico),
  subtotal: Number(detalle.subtotal),
  ...(detalle.recargo_descuento !== undefined && { recargo_descuento: Number(detalle.recargo_descuento) })
});

const serializarPresupuesto = (presupuesto) => {
  const json = presupuesto.toJSON();
  const detalleServicios = (json.detalleServicios || []).map(numerarDetalle);
  const detalleRepuestos = (json.detalleRepuestos || []).map(numerarDetalle);
  return {
    ...json,
    detalleServicios,
    detalleRepuestos,
    totales: calcularTotales(detalleServicios, detalleRepuestos)
  };
};

/**
 * DTE: verificarVencimiento
 * Todo presupuesto Pendiente cuya vigencia ya pasó se mueve a Vencido.
 * Si fecha_vigencia es null (ingreso aún sin presupuestar) nunca vence.
 * Se ejecuta al consultar/transicionar, así no hace falta un proceso programado.
 */
const verificarVencimientos = async () => {
  const estadoPendiente = await Estado.findOne({
    where: { nombre: ESTADOS_PRESUPUESTO.PENDIENTE, ambito: AMBITO_PRESUPUESTO }
  });
  if (!estadoPendiente) return;

  const estadoVencido = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.VENCIDO, AMBITO_PRESUPUESTO);
  await Presupuesto.update(
    { estado_id: estadoVencido.id },
    { where: { estado_id: estadoPendiente.id, fecha_vigencia: { [Op.lt]: new Date() } } }
  );
};

const mapearFila = (p) => {
  const servicios = p.detalleServicios || [];
  const repuestos = p.detalleRepuestos || [];
  return {
    id: p.id,
    estado: p.estado ? p.estado.nombre : undefined,
    fecha_hora_inicio: p.fecha_hora_inicio,
    fecha_vigencia: p.fecha_vigencia,
    motivo: p.motivo,
    kilometraje: p.kilometraje,
    nivel_combustible: p.nivel_combustible,
    estado_visual: p.estado_visual,
    diagnostico: p.diagnostico,
    situacion: calcularSituacion(p.diagnostico, servicios.length + repuestos.length),
    total: calcularTotales(servicios, repuestos).total,
    orden_trabajo_id: p.ordenTrabajo ? p.ordenTrabajo.id : null,
    vehiculo: p.vehiculo,
    cliente: p.cliente
  };
};

const consultarPresupuestos = async ({ estadoIds, patente, documento, orden = 'ASC' }) => {
  // Coincidencias parciales: se filtra mientras se escribe la patente o el DNI.
  const porDocumento = documentoParcial(documento);
  const porPatente = patenteParcial(patente);
  const filtroCliente = porDocumento ? { where: porDocumento, required: true } : {};
  const filtroVehiculo = porPatente ? { where: porPatente, required: true } : {};

  const presupuestos = await Presupuesto.findAll({
    where: { estado_id: estadoIds },
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE, ...filtroCliente },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO, ...filtroVehiculo },
      { model: Estado, as: 'estado', attributes: ['id', 'nombre'] },
      { model: DetalleServicio, as: 'detalleServicios', attributes: ['id', 'subtotal'], required: false },
      { model: DetalleRepuestoInsumo, as: 'detalleRepuestos', attributes: ['id', 'subtotal'], required: false },
      { model: OrdenTrabajo, as: 'ordenTrabajo', attributes: ['id'], required: false }
    ],
    order: [['fecha_hora_inicio', orden]]
  });

  // SCRUM-158: si el presupuesto ya se envió por correo (cuándo, a quién y cuántas veces).
  const envios = await notificaciones.enviosPorReferencia(notificaciones.TIPO_PRESUPUESTO, presupuestos.map((p) => p.id));
  return presupuestos.map((p) => ({ ...mapearFila(p), envio_correo: envios.get(p.id) || null }));
};

/**
 * DTE: transición Pendiente -> destino (aprobar / rechazar).
 * Aprobado, Rechazado y Vencido son estados finales: no admiten más transiciones.
 */
const transicionarPresupuesto = ({ destino, verbo, participio, requiereDetalle }) => async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!idValido(id)) {
      return res.status(400).json({ success: false, mensaje: 'El número de presupuesto es inválido' });
    }

    const presupuesto = await Presupuesto.findByPk(id, {
      include: [
        { model: DetalleServicio, as: 'detalleServicios', attributes: ['id'] },
        { model: DetalleRepuestoInsumo, as: 'detalleRepuestos', attributes: ['id'] }
      ]
    });
    if (!presupuesto) {
      throw new ErrorNegocio(404, `No se puede ${verbo}: no existe el presupuesto #${id}`);
    }

    const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);
    if (presupuesto.estado_id !== estadoPendiente.id) {
      const estadoActual = await Estado.findByPk(presupuesto.estado_id);
      throw new ErrorNegocio(
        409,
        `No se puede ${verbo}: el presupuesto #${id} ya está en estado '${estadoActual ? estadoActual.nombre : 'desconocido'}'`
      );
    }

    // Si la vigencia ya pasó, el presupuesto vence en lugar de transicionar
    if (presupuesto.fecha_vigencia && new Date(presupuesto.fecha_vigencia) < new Date()) {
      const estadoVencido = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.VENCIDO, AMBITO_PRESUPUESTO);
      await presupuesto.update({ estado_id: estadoVencido.id });
      throw new ErrorNegocio(
        409,
        `No se puede ${verbo}: el presupuesto #${id} venció el ${new Date(presupuesto.fecha_vigencia).toLocaleDateString('es-AR')}`
      );
    }

    const cantidadLineas = (presupuesto.detalleServicios || []).length + (presupuesto.detalleRepuestos || []).length;
    if (requiereDetalle && cantidadLineas === 0) {
      throw new ErrorNegocio(409, `No se puede ${verbo}: el presupuesto #${id} no tiene servicios ni repuestos cargados`);
    }

    const estadoDestino = await Estado.obtenerPorNombre(destino, AMBITO_PRESUPUESTO);
    // Actualización condicional: evita pisar un cambio de estado hecho en paralelo
    const [filas] = await Presupuesto.update(
      { estado_id: estadoDestino.id },
      { where: { id: presupuesto.id, estado_id: estadoPendiente.id } }
    );
    if (filas === 0) {
      throw new ErrorNegocio(409, `No se puede ${verbo}: el presupuesto #${id} cambió de estado mientras se procesaba`);
    }

    const actualizado = await Presupuesto.findByPk(id, { include: includeCompleto(), order: ordenDetalle() });
    return res.status(200).json({
      success: true,
      mensaje: `Presupuesto #${id} ${participio} correctamente`,
      data: serializarPresupuesto(actualizado)
    });
  } catch (error) {
    if (error instanceof ErrorNegocio) {
      return res.status(error.status).json({ success: false, mensaje: error.message });
    }
    next(error);
  }
};

const presupuestoController = {
  /**
   * SCRUM-19: Lista los presupuestos/ingresos en estado Pendiente
   * GET /api/presupuestos/pendientes?situacion=&patente=&documento=
   */
  listarPendientes: async (req, res, next) => {
    try {
      const { situacion, patente, documento } = req.query;

      if (situacion && !Object.values(SITUACION_INGRESO).includes(situacion)) {
        return res.status(400).json({
          success: false,
          mensaje: `La situación debe ser una de: ${Object.values(SITUACION_INGRESO).join(', ')}`
        });
      }

      const vacio = {
        success: true,
        mensaje: 'No hay ingresos pendientes de revisión/presupuesto',
        total: 0,
        data: []
      };

      // Primero se vencen los presupuestos cuya vigencia ya pasó
      await verificarVencimientos();

      const estadoPendiente = await Estado.findOne({
        where: { nombre: ESTADOS_PRESUPUESTO.PENDIENTE, ambito: AMBITO_PRESUPUESTO }
      });
      // Si todavía no se generó ningún presupuesto, el estado aún no existe en el catálogo
      if (!estadoPendiente) return res.status(200).json(vacio);

      const filas = await consultarPresupuestos({ estadoIds: estadoPendiente.id, patente, documento });
      const data = filas.filter((d) => !situacion || d.situacion === situacion);

      if (data.length === 0) return res.status(200).json(vacio);

      return res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Historial: presupuestos que ya salieron de Pendiente (Aprobado, Rechazado, Vencido)
   * GET /api/presupuestos/historial?estado=&patente=&documento=
   */
  listarHistorial: async (req, res, next) => {
    try {
      const { estado, patente, documento } = req.query;
      const finales = [ESTADOS_PRESUPUESTO.APROBADO, ESTADOS_PRESUPUESTO.RECHAZADO, ESTADOS_PRESUPUESTO.VENCIDO];

      if (estado && !finales.includes(estado)) {
        return res.status(400).json({
          success: false,
          mensaje: `El estado debe ser uno de: ${finales.join(', ')}`
        });
      }

      const vacio = { success: true, mensaje: 'No hay presupuestos en el historial', total: 0, data: [] };

      await verificarVencimientos();

      const estados = await Estado.findAll({
        where: { ambito: AMBITO_PRESUPUESTO, nombre: estado ? estado : finales }
      });
      if (estados.length === 0) return res.status(200).json(vacio);

      const data = await consultarPresupuestos({
        estadoIds: estados.map((e) => e.id),
        patente,
        documento,
        orden: 'DESC' // los más recientes primero
      });
      if (data.length === 0) return res.status(200).json(vacio);

      return res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
      next(error);
    }
  },

  /**
   * DTE: aprobar (Pendiente -> Aprobado). Requiere que el presupuesto tenga detalle.
   * PUT /api/presupuestos/:id/aprobar
   */
  aprobarPresupuesto: transicionarPresupuesto({
    destino: ESTADOS_PRESUPUESTO.APROBADO,
    verbo: 'aprobar',
    participio: 'aprobado',
    requiereDetalle: true
  }),

  /**
   * DTE: rechazar (Pendiente -> Rechazado)
   * PUT /api/presupuestos/:id/rechazar
   */
  rechazarPresupuesto: transicionarPresupuesto({
    destino: ESTADOS_PRESUPUESTO.RECHAZADO,
    verbo: 'rechazar',
    participio: 'rechazado',
    requiereDetalle: false
  }),

  /**
   * Devuelve un presupuesto con su detalle y totales
   * GET /api/presupuestos/:id
   */
  obtenerPorId: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!idValido(id)) {
        return res.status(400).json({ success: false, mensaje: 'El número de presupuesto es inválido' });
      }

      await verificarVencimientos();

      const presupuesto = await Presupuesto.findByPk(id, {
        include: includeCompleto(),
        order: ordenDetalle()
      });

      if (!presupuesto) {
        return res.status(404).json({ success: false, mensaje: `No existe el presupuesto #${id}` });
      }

      return res.status(200).json({ success: true, data: serializarPresupuesto(presupuesto) });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Catálogo activo (servicios y repuestos/insumos) para armar un presupuesto
   * GET /api/presupuestos/catalogo
   */
  obtenerCatalogo: async (req, res, next) => {
    try {
      const [servicios, repuestos] = await Promise.all([
        Servicio.findAll({
          where: { activo: true },
          attributes: ['id', 'nombre', 'descripcion', 'precio_base'],
          order: [['nombre', 'ASC']]
        }),
        RepuestoInsumo.findAll({
          attributes: [
            'codigo', 'cuit_proveedor', 'descripcion', 'unidad_medida',
            'es_fraccionable', 'stock_actual', 'precio_venta_unidad'
          ],
          order: [['descripcion', 'ASC']]
        })
      ]);

      // SCRUM-164: se informa lo disponible (stock menos lo reservado por OT abiertas).
      const reservas = await reservasPorArticulo();
      return res.status(200).json({ success: true, data: { servicios, repuestos: repuestos.map((r) => conDisponibilidad(r, reservas)) } });
    } catch (error) {
      next(error);
    }
  },

  /**
   * SCRUM-20: Genera y emite un presupuesto en estado Pendiente
   * Si el vehículo tiene un ingreso con revisión técnica (SCRUM-17/18) se completa ESE ingreso
   * (conserva su motivo, diagnóstico y condiciones de entrada); si no tiene ninguno, se crea uno nuevo.
   * POST /api/presupuestos
   * body: { documento, patente, motivo, diagnostico?, servicios: [...], repuestos: [...], dias_vigencia? }
   */
  crearPresupuesto: async (req, res, next) => {
    let t;
    try {
      const { documento, patente, motivo, diagnostico, servicios = [], repuestos = [], dias_vigencia } = req.body;

      // 1. Cliente: debe existir y estar activo
      const dni = String(documento).trim();
      const cliente = await Cliente.findOne({ where: { documento: dni, activo: true } });
      if (!cliente) {
        throw new ErrorNegocio(404, `No se puede generar el presupuesto: el cliente con DNI ${dni} no existe`);
      }

      // 2. Vehículo: debe existir, estar activo y pertenecer al cliente
      const patenteNormalizada = String(patente).trim().toUpperCase();
      const vehiculo = await Vehiculo.findOne({ where: { patente: patenteNormalizada, activo: true } });
      if (!vehiculo) {
        throw new ErrorNegocio(404, `No se puede generar el presupuesto: no existe el vehículo con patente ${patenteNormalizada}`);
      }
      if (vehiculo.cliente_id !== cliente.id) {
        throw new ErrorNegocio(409, `El vehículo ${patenteNormalizada} no pertenece al cliente con DNI ${dni}`);
      }

      // 2.b Ingreso previo: si el vehículo tiene uno sin presupuestar, se completa ese
      const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);
      const ingresoPrevio = await buscarIngresoSinPresupuestar(vehiculo.id, estadoPendiente.id);
      if (ingresoPrevio && !(ingresoPrevio.diagnostico && String(ingresoPrevio.diagnostico).trim())) {
        throw new ErrorNegocio(
          409,
          `El vehículo ${patenteNormalizada} tiene el ingreso #${ingresoPrevio.id} pendiente de revisión técnica: registrá la revisión antes de presupuestar`
        );
      }

      // 3. Servicios: deben existir y estar activos
      const idsServicios = servicios.map((s) => Number(s.servicio_id));
      const serviciosDB = idsServicios.length
        ? await Servicio.findAll({ where: { id: idsServicios, activo: true } })
        : [];
      const mapaServicios = new Map(serviciosDB.map((s) => [Number(s.id), s]));
      const serviciosFaltantes = idsServicios.filter((sid) => !mapaServicios.has(sid));
      if (serviciosFaltantes.length > 0) {
        throw new ErrorNegocio(
          404,
          `Los siguientes servicios no existen o están dados de baja: ${serviciosFaltantes.join(', ')}`
        );
      }

      // 4. Repuestos/insumos: deben existir y respetar la fraccionabilidad
      const clave = (codigo, cuit) => `${codigo}|${cuit}`;
      const pedidos = repuestos.map((r) => ({
        codigo: String(r.codigo).trim(),
        cuit_proveedor: String(r.cuit_proveedor).trim(),
        cantidad: Number(r.cantidad)
      }));
      const repuestosDB = pedidos.length
        ? await RepuestoInsumo.findAll({
            where: {
              [Op.or]: pedidos.map(({ codigo, cuit_proveedor }) => ({ codigo, cuit_proveedor }))
            }
          })
        : [];
      const mapaRepuestos = new Map(repuestosDB.map((r) => [clave(r.codigo, r.cuit_proveedor), r]));

      const advertencias = [];
      const reservas = repuestosDB.length ? await reservasPorArticulo(repuestosDB) : new Map();
      pedidos.forEach((p) => {
        const repuesto = mapaRepuestos.get(clave(p.codigo, p.cuit_proveedor));
        if (!repuesto) {
          throw new ErrorNegocio(
            404,
            `El repuesto/insumo '${p.codigo}' (CUIT ${p.cuit_proveedor}) no existe o está dado de baja`
          );
        }
        if (!repuesto.es_fraccionable && !Number.isInteger(p.cantidad)) {
          throw new ErrorNegocio(
            400,
            `El repuesto/insumo '${p.codigo}' no es fraccionable: la cantidad debe ser un número entero`
          );
        }
        // Presupuestar no reserva stock (se reserva al generar la OT), pero se avisa
        const { stock_disponible: disponible } = conDisponibilidad(repuesto, reservas);
        if (p.cantidad > Number(disponible)) {
          advertencias.push(
            `Stock insuficiente de '${p.codigo}': se presupuestan ${p.cantidad} y hay ${Number(disponible)} disponibles`
          );
        }
      });

      // 5. Armar las líneas con el precio vigente congelado (snapshot)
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
        const repuesto = mapaRepuestos.get(clave(p.codigo, p.cuit_proveedor));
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

      // 6. Guardar presupuesto + detalle de forma atómica
      const dias = dias_vigencia ? Number(dias_vigencia) : DIAS_VIGENCIA_DEFECTO;
      const ahora = new Date();
      const fechaVigencia = new Date(ahora.getTime() + dias * 24 * 60 * 60 * 1000);

      t = await sequelize.transaction();

      let presupuesto;
      if (ingresoPrevio) {
        // Se completa el ingreso existente: motivo, diagnóstico y condiciones de entrada se conservan.
        // Actualización condicional: evita presupuestar dos veces el mismo ingreso en paralelo
        const [filas] = await Presupuesto.update(
          { fecha_vigencia: fechaVigencia },
          { where: { id: ingresoPrevio.id, estado_id: estadoPendiente.id, fecha_vigencia: null }, transaction: t }
        );
        if (filas === 0) {
          throw new ErrorNegocio(409, `El ingreso #${ingresoPrevio.id} cambió mientras se generaba el presupuesto`);
        }
        presupuesto = ingresoPrevio;
      } else {
        presupuesto = await Presupuesto.create({
          cliente_id: cliente.id,
          vehiculo_id: vehiculo.id,
          estado_id: estadoPendiente.id,
          motivo: String(motivo).trim(),
          diagnostico: diagnostico && String(diagnostico).trim() ? String(diagnostico).trim() : null,
          fecha_hora_inicio: ahora,
          fecha_vigencia: fechaVigencia
        }, { transaction: t });
      }

      if (lineasServicios.length) {
        await DetalleServicio.bulkCreate(
          lineasServicios.map((l) => ({ ...l, presupuesto_id: presupuesto.id })),
          { transaction: t }
        );
      }
      if (lineasRepuestos.length) {
        await DetalleRepuestoInsumo.bulkCreate(
          lineasRepuestos.map((l) => ({ ...l, presupuesto_id: presupuesto.id })),
          { transaction: t }
        );
      }

      await t.commit();

      // 7. Devolver el presupuesto generado (lectura fuera de la transacción)
      const generado = await Presupuesto.findByPk(presupuesto.id, {
        include: includeCompleto(),
        order: ordenDetalle()
      });

      // SCRUM-158: el presupuesto emitido se envía al cliente por correo. Un fallo en el
      // envío no anula el presupuesto: se informa y se puede reenviar.
      const correo = await notificaciones.enviarPresupuesto(presupuesto.id, { validar: false });
      const base = ingresoPrevio
        ? `Presupuesto generado y emitido exitosamente sobre el ingreso #${ingresoPrevio.id}`
        : 'Presupuesto generado y emitido exitosamente';

      return res.status(201).json({
        success: true,
        mensaje: `${base}. ${notificaciones.describirEnvio(correo, 'El presupuesto')}`,
        advertencias,
        correo,
        data: serializarPresupuesto(generado)
      });
    } catch (error) {
      if (t && !t.finished) await t.rollback();
      if (error instanceof ErrorNegocio) {
        return res.status(error.status).json({ success: false, mensaje: error.message });
      }
      next(error);
    }
  }
};

/**
 * SCRUM-158: reenvía el presupuesto al cliente por correo
 * POST /api/presupuestos/:id/correo
 */
presupuestoController.enviarPorCorreo = async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) {
      return res.status(400).json({ success: false, mensaje: 'El número de presupuesto es inválido' });
    }
    await verificarVencimientos();
    const id = Number(req.params.id);
    const correo = await notificaciones.enviarPresupuesto(id);
    const envios = await notificaciones.enviosPorReferencia(notificaciones.TIPO_PRESUPUESTO, [id]);
    return res.status(correo.enviado ? 200 : 422).json({
      success: correo.enviado,
      mensaje: notificaciones.describirEnvio(correo, 'El presupuesto'),
      correo,
      envio_correo: envios.get(id) || null
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, mensaje: error.message });
    return next(error);
  }
};

module.exports = presupuestoController;
