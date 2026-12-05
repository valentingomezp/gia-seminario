const service = require('../services/ordenTrabajoService');
const reporteService = require('../services/reporteOtService');
const { ESTADOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { idValido } = require('../middlewares/validarOrdenTrabajo');
const { describirEnvio } = require('../services/notificacionesService');

// Las reglas de negocio responden con su mensaje; lo demás va al errorHandler.
const responderError = (error, res, next) => {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      mensaje: error.message,
      ...(error.errores && { errores: error.errores })
    });
  }
  return next(error);
};

const ordenTrabajoController = {
  /**
   * GET /api/ordenes-trabajo?estado=&abiertas=true&patente=&documento=
   */
  listar: async (req, res, next) => {
    try {
      const { estado, abiertas, patente, documento } = req.query;
      const nombres = Object.values(ESTADOS_ORDEN_TRABAJO);
      if (estado && !nombres.includes(estado)) {
        return res.status(400).json({ success: false, mensaje: `El estado debe ser uno de: ${nombres.join(', ')}` });
      }
      const data = await service.listarOrdenes({ estado, abiertas: abiertas === 'true', patente, documento });
      return res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-26: historial de OT cerradas (Finalizada o Cancelada), la última cerrada primero.
   * GET /api/ordenes-trabajo/historial?estado=&patente=&documento=&desde=&hasta=
   * Los filtros se validan antes en validarHistorial.
   */
  listarHistorial: async (req, res, next) => {
    try {
      const { estado, patente, documento, desde, hasta } = req.query;
      const data = await service.listarHistorial({ estado, patente, documento, desde, hasta });
      if (data.length === 0) {
        return res.status(200).json({
          success: true,
          mensaje: 'No hay órdenes de trabajo en el historial',
          total: 0,
          data: []
        });
      }
      return res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-26: reporte de costos y margen de las OT finalizadas.
   * GET /api/ordenes-trabajo/reporte-costos?desde=&hasta=
   * Las fechas se validan antes en validarReporte.
   */
  reporteCostos: async (req, res, next) => {
    try {
      const { desde, hasta } = req.query;
      const data = await reporteService.reporteCostos({ desde, hasta });
      return res.status(200).json({
        success: true,
        ...(data.ordenes.length === 0 && { mensaje: 'No hay órdenes de trabajo finalizadas en el período' }),
        data
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * Presupuestos aprobados que todavía no tienen OT
   * GET /api/ordenes-trabajo/por-generar?patente=&documento=
   */
  listarPorGenerar: async (req, res, next) => {
    try {
      const { patente, documento } = req.query;
      const data = await service.listarPorGenerar({ patente, documento });
      return res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * GET /api/ordenes-trabajo/:id
   */
  obtenerPorId: async (req, res, next) => {
    try {
      if (!idValido(req.params.id)) {
        return res.status(400).json({ success: false, mensaje: 'El número de orden de trabajo es inválido' });
      }
      return res.status(200).json({ success: true, data: await service.obtenerDetalle(Number(req.params.id)) });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-21: Genera la OT sin descontar stock
   * POST /api/ordenes-trabajo
   */
  generar: async (req, res, next) => {
    try {
      const { data, advertencias } = await service.generarOrden(req.body);
      return res.status(201).json({
        success: true,
        mensaje: `Orden de trabajo #${data.id} generada desde el presupuesto #${data.presupuesto_id}`,
        advertencias,
        data
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * OT directa para mantenimiento rápido: sin presupuesto previo.
   * POST /api/ordenes-trabajo/directa
   */
  generarDirecta: async (req, res, next) => {
    try {
      const { data, advertencias } = await service.generarOrdenDirecta(req.body);
      return res.status(201).json({
        success: true,
        mensaje: `Orden de trabajo #${data.id} generada de forma directa (mantenimiento rápido)`,
        advertencias,
        data
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-22: Actualiza el estado de la OT
   * PUT /api/ordenes-trabajo/:id/estado
   */
  actualizarEstado: async (req, res, next) => {
    try {
      const { data, stockDevuelto, reservaLiberada, advertencias = [], correo } = await service.actualizarEstado(Number(req.params.id), req.body);
      // SCRUM-164: al finalizar se descuenta lo reservado; al cancelar se libera la reserva.
      const extra = [stockDevuelto && 'Los repuestos volvieron al stock', reservaLiberada && 'Se liberó la reserva de repuestos']
        .filter(Boolean).map((t) => `. ${t}`).join('');
      const mensaje = data.estado === ESTADOS_ORDEN_TRABAJO.FINALIZADA
        ? `La OT #${data.id} se cerró y entregó. Los repuestos reservados se descontaron del stock`
        : `La OT #${data.id} pasó a estado ${data.estado}${extra}`;
      const aviso = correo ? `. ${describirEnvio(correo, 'El aviso de retiro')}` : '';
      return res.status(200).json({
        success: true,
        mensaje: `${mensaje}${aviso}${advertencias.length ? `. Atención: ${advertencias.join(' | ')}` : ''}`,
        data,
        ...(correo && { correo })
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  },

  /**
   * SCRUM-158: reenvía al cliente el aviso de que el vehículo está listo para retirar
   * POST /api/ordenes-trabajo/:id/aviso-retiro
   */
  reenviarAvisoRetiro: async (req, res, next) => {
    try {
      if (!idValido(req.params.id)) {
        return res.status(400).json({ success: false, mensaje: 'El número de orden de trabajo es inválido' });
      }
      const { data, correo } = await service.reenviarAvisoRetiro(Number(req.params.id));
      return res.status(correo.enviado ? 200 : 422).json({
        success: correo.enviado,
        mensaje: describirEnvio(correo, 'El aviso de retiro'),
        data,
        correo
      });
    } catch (error) {
      return responderError(error, res, next);
    }
  }
};

module.exports = ordenTrabajoController;
