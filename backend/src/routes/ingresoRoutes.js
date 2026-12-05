const express = require('express');
const router = express.Router();
const ingresoController = require('../controllers/ingresoController');
const { validarIngreso, validarRevision } = require('../middlewares/validarIngreso');
 
// Ingreso del vehículo pendiente de presupuestar (para "Generar presupuesto")
router.get('/abierto', ingresoController.obtenerIngresoAbierto);
 
// SCRUM-17: registrar ingreso de vehículo
router.post('/', validarIngreso, ingresoController.registrarIngreso);
 
// SCRUM-18: registrar resultado de revisión técnica
router.put('/:id/revision', validarRevision, ingresoController.registrarRevision);
 
// La consulta de ingresos pendientes (SCRUM-19) ya existe en GET /api/presupuestos/pendientes
 
module.exports = router;