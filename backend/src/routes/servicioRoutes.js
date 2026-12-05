const express = require('express');
const router = express.Router();
const servicioController = require('../controllers/servicioController');

// SCRUM-31: Consultar lista de servicios y precios
router.get('/', servicioController.consultarServicios);

// Consultar servicio por id
router.get('/:id', servicioController.consultarServicioPorId);

// SCRUM-28: Registrar tipo de servicio
router.post('/', servicioController.registrarServicio);

// SCRUM-29: Modificar tipo de servicio
router.put('/:id', servicioController.modificarServicio);

// SCRUM-30: Registrar baja del servicio (baja lógica)
router.delete('/:id', servicioController.bajaServicio);

module.exports = router;