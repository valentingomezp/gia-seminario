const { Op } = require('sequelize');
const {
  Presupuesto,
  Estado,
  Cliente,
  Vehiculo,
  DetalleServicio,
  DetalleRepuestoInsumo
} = require('../models');
const { AMBITO_PRESUPUESTO, ESTADOS_PRESUPUESTO } = require('../constants/presupuestoConstants');
const { calcularSituacion } = require('../utils/calculosPresupuesto');
const { buscarIngresoSinPresupuestar } = require('../utils/ingresos');

/**
 * Un "ingreso" es un Presupuesto en estado Pendiente que todavía no tiene detalle.
 * Su situación se deriva (no se persiste):
 *   - sin diagnóstico            -> PENDIENTE_REVISION    (SCRUM-17 lo deja así)
 *   - con diagnóstico, sin líneas -> PENDIENTE_PRESUPUESTO (SCRUM-18 lo deja así)
 *   - con servicios/repuestos    -> PRESUPUESTADO         (SCRUM-20)
 */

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

const obtenerIngreso = (id) =>
  Presupuesto.findByPk(id, {
    include: [
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO },
      { model: Estado, as: 'estado', attributes: ['id', 'nombre'] }
    ]
  });

const serializarIngreso = (ingreso, cantidadLineas = 0) => {
  const json = ingreso.toJSON();
  return {
    id: json.id,
    estado: json.estado ? json.estado.nombre : undefined,
    fecha_hora_inicio: json.fecha_hora_inicio,
    motivo: json.motivo,
    kilometraje: json.kilometraje,
    nivel_combustible: json.nivel_combustible,
    estado_visual: json.estado_visual,
    diagnostico: json.diagnostico,
    situacion: calcularSituacion(json.diagnostico, cantidadLineas),
    vehiculo: json.vehiculo,
    cliente: json.cliente
  };
};

const responderError = (error, res, next) => {
  if (error instanceof ErrorNegocio) {
    return res.status(error.status).json({ success: false, mensaje: error.message });
  }
  return next(error);
};

const ingresoController = {
  /**
   * Devuelve el ingreso del vehículo que todavía no fue presupuestado (o null).
   * Lo usa "Generar presupuesto" para completar motivo y diagnóstico automáticamente.
   * GET /api/ingresos/abierto?patente=AB123CD
   */
  obtenerIngresoAbierto: async (req, res, next) => {
    try {
      const patente = String(req.query.patente || '').trim().toUpperCase();
      if (!patente) {
        return res.status(400).json({ success: false, mensaje: 'La patente del vehículo es obligatoria' });
      }

      const vehiculo = await Vehiculo.findOne({ where: { patente, activo: true } });
      if (!vehiculo) {
        throw new ErrorNegocio(404, `No existe el vehículo con patente ${patente}`);
      }

      const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);
      const ingreso = await buscarIngresoSinPresupuestar(vehiculo.id, estadoPendiente.id);
      if (!ingreso) {
        return res.status(200).json({
          success: true,
          mensaje: `El vehículo ${patente} no tiene ingresos pendientes de presupuesto`,
          data: null
        });
      }

      const completo = await obtenerIngreso(ingreso.id);
      return res.status(200).json({ success: true, data: serializarIngreso(completo) });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-17: Registra el ingreso de un vehículo al taller.
   * Crea un Presupuesto en estado Pendiente, sin diagnóstico ni detalle y sin vigencia
   * (un ingreso sin presupuestar nunca vence).
   * POST /api/ingresos
   * body: { documento, patente, motivo, kilometraje, nivel_combustible, estado_visual }
   */
  registrarIngreso: async (req, res, next) => {
    try {
      const { documento, patente, motivo, kilometraje, nivel_combustible, estado_visual } = req.body;
      const km = Number(kilometraje);

      // 1. Cliente: debe existir y estar activo
      const dni = String(documento).trim();
      const cliente = await Cliente.findOne({ where: { documento: dni, activo: true } });
      if (!cliente) {
        throw new ErrorNegocio(404, `No se puede registrar el ingreso: el cliente con DNI ${dni} no existe`);
      }

      // 2. Vehículo: debe existir, estar activo y pertenecer al cliente
      const patenteNormalizada = String(patente).trim().toUpperCase();
      const vehiculo = await Vehiculo.findOne({ where: { patente: patenteNormalizada, activo: true } });
      if (!vehiculo) {
        throw new ErrorNegocio(404, `No se puede registrar el ingreso: no existe el vehículo con patente ${patenteNormalizada}`);
      }
      if (vehiculo.cliente_id !== cliente.id) {
        throw new ErrorNegocio(409, `El vehículo ${patenteNormalizada} no pertenece al cliente con DNI ${dni}`);
      }

      // 3. El vehículo no puede tener otro ingreso abierto
      //    (Pendiente y sin vencer: los que tienen vigencia vencida ya no cuentan)
      const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);
      const ingresoAbierto = await Presupuesto.findOne({
        where: {
          vehiculo_id: vehiculo.id,
          estado_id: estadoPendiente.id,
          [Op.or]: [{ fecha_vigencia: null }, { fecha_vigencia: { [Op.gte]: new Date() } }]
        }
      });
      if (ingresoAbierto) {
        throw new ErrorNegocio(
          409,
          `El vehículo ${patenteNormalizada} ya tiene un ingreso abierto (#${ingresoAbierto.id}) pendiente de revisión o presupuesto`
        );
      }

      // 4. El kilometraje no puede ser menor al del último ingreso registrado del vehículo
      const kmAnterior = await Presupuesto.max('kilometraje', { where: { vehiculo_id: vehiculo.id } });
      if (kmAnterior !== null && km < Number(kmAnterior)) {
        throw new ErrorNegocio(
          409,
          `El kilometraje (${km} km) no puede ser menor al del último ingreso del vehículo ${patenteNormalizada} (${kmAnterior} km)`
        );
      }

      // 5. Registrar el ingreso con las condiciones de entrada
      const ingreso = await Presupuesto.create({
        cliente_id: cliente.id,
        vehiculo_id: vehiculo.id,
        estado_id: estadoPendiente.id,
        motivo: String(motivo).trim(),
        kilometraje: km,
        nivel_combustible: String(nivel_combustible),
        estado_visual: String(estado_visual).trim(),
        diagnostico: null,
        fecha_hora_inicio: new Date(),
        fecha_vigencia: null
      });

      const creado = await obtenerIngreso(ingreso.id);
      return res.status(201).json({
        success: true,
        mensaje: `Ingreso #${ingreso.id} registrado. El vehículo ${patenteNormalizada} quedó pendiente de revisión técnica`,
        data: serializarIngreso(creado)
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-18: Registra el resultado de la revisión técnica (diagnóstico) de un ingreso.
   * Solo aplica a ingresos Pendientes sin diagnóstico y sin detalle cargado.
   * El ingreso pasa de PENDIENTE_REVISION a PENDIENTE_PRESUPUESTO.
   * PUT /api/ingresos/:id/revision
   * body: { diagnostico }
   */
  registrarRevision: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!idValido(id)) {
        return res.status(400).json({ success: false, mensaje: 'El número de ingreso es inválido' });
      }
      const diagnostico = String(req.body.diagnostico).trim();

      const ingreso = await Presupuesto.findByPk(id, {
        include: [
          { model: DetalleServicio, as: 'detalleServicios', attributes: ['id'] },
          { model: DetalleRepuestoInsumo, as: 'detalleRepuestos', attributes: ['id'] }
        ]
      });
      if (!ingreso) {
        throw new ErrorNegocio(404, `No se puede registrar la revisión: no existe el ingreso #${id}`);
      }

      const estadoPendiente = await Estado.obtenerPorNombre(ESTADOS_PRESUPUESTO.PENDIENTE, AMBITO_PRESUPUESTO);
      if (ingreso.estado_id !== estadoPendiente.id) {
        const estadoActual = await Estado.findByPk(ingreso.estado_id);
        throw new ErrorNegocio(
          409,
          `No se puede registrar la revisión: el ingreso #${id} ya está en estado '${estadoActual ? estadoActual.nombre : 'desconocido'}'`
        );
      }

      if (ingreso.diagnostico && String(ingreso.diagnostico).trim()) {
        throw new ErrorNegocio(409, `El ingreso #${id} ya tiene registrado el resultado de la revisión técnica`);
      }

      const cantidadLineas = (ingreso.detalleServicios || []).length + (ingreso.detalleRepuestos || []).length;
      if (cantidadLineas > 0) {
        throw new ErrorNegocio(409, `No se puede registrar la revisión: el ingreso #${id} ya fue presupuestado`);
      }

      // Actualización condicional: evita pisar una revisión registrada en paralelo
      const [filas] = await Presupuesto.update(
        { diagnostico },
        { where: { id: ingreso.id, estado_id: estadoPendiente.id, diagnostico: null } }
      );
      if (filas === 0) {
        throw new ErrorNegocio(409, `No se puede registrar la revisión: el ingreso #${id} cambió mientras se procesaba`);
      }

      const actualizado = await obtenerIngreso(id);
      return res.status(200).json({
        success: true,
        mensaje: `Revisión técnica del ingreso #${id} registrada. El vehículo quedó pendiente de presupuesto`,
        data: serializarIngreso(actualizado)
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  }
};

module.exports = ingresoController;