const express = require('express');
const router = express.Router();
const presupuestoController = require('../controllers/presupuestoController');
const validarPresupuesto = require('../middlewares/validarPresupuesto');

// SCRUM-20: generar y emitir presupuesto
router.post('/', validarPresupuesto, presupuestoController.crearPresupuesto);

// IMPORTANTE: las rutas fijas van antes que '/:id'
// SCRUM-19: ingresos pendientes de revisión/presupuesto
router.get('/pendientes', presupuestoController.listarPendientes);

// Historial: presupuestos aprobados, rechazados o vencidos
router.get('/historial', presupuestoController.listarHistorial);

// Catálogo para armar el presupuesto
router.get('/catalogo', presupuestoController.obtenerCatalogo);

// Detalle de un presupuesto
router.get('/:id', presupuestoController.obtenerPorId);

// DTE de Presupuesto: Pendiente -> Aprobado / Rechazado
router.put('/:id/aprobar', presupuestoController.aprobarPresupuesto);
router.put('/:id/rechazar', presupuestoController.rechazarPresupuesto);

// SCRUM-158: reenviar el presupuesto por correo al cliente
router.post('/:id/correo', presupuestoController.enviarPorCorreo);

module.exports = router;
