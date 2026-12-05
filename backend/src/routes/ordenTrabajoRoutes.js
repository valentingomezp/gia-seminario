const express = require('express');
const router = express.Router();
const ordenTrabajoController = require('../controllers/ordenTrabajoController');
const adicional = require('../controllers/adicionalOtController');
const { validarAdicional } = require('../middlewares/validarAdicionalOt');
const {
  validarGeneracion, validarOrdenDirecta, validarCambioEstado, validarHistorial, validarReporte
} = require('../middlewares/validarOrdenTrabajo');

// IMPORTANTE: las rutas fijas van antes que '/:id'
router.get('/por-generar', ordenTrabajoController.listarPorGenerar);
// SCRUM-26: historial de OT cerradas
router.get('/historial', validarHistorial, ordenTrabajoController.listarHistorial);
// SCRUM-26: reporte de costos y margen de las OT finalizadas
router.get('/reporte-costos', validarReporte, ordenTrabajoController.reporteCostos);
router.get('/', ordenTrabajoController.listar);
router.get('/:id', ordenTrabajoController.obtenerPorId);

// SCRUM-21: generar orden de trabajo
router.post('/', validarGeneracion, ordenTrabajoController.generar);
// OT directa para mantenimiento rápido (sin presupuesto previo)
router.post('/directa', validarOrdenDirecta, ordenTrabajoController.generarDirecta);

// SCRUM-22: actualizar estado de la orden de trabajo
router.put('/:id/estado', validarCambioEstado, ordenTrabajoController.actualizarEstado);
// SCRUM-158: reenviar el aviso de retiro al cliente
router.post('/:id/aviso-retiro', ordenTrabajoController.reenviarAvisoRetiro);

// SCRUM-24: nuevas líneas; las rutas y reglas anteriores se conservan.
router.post('/:id/servicios-adicionales', validarAdicional('servicio'), adicional.agregarServicio);
router.post('/:id/repuestos-adicionales', validarAdicional('repuesto'), adicional.agregarRepuesto);

module.exports = router;
