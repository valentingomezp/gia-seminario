const express = require('express');
const router = express.Router();
const vehiculoController = require('../controllers/vehiculoController');
const validarVehiculo = require('../middlewares/validarVehiculo');
const validarModificacionVehiculo = require('../middlewares/validarModificacionVehiculo');

// Registrar (requiere todos los datos obligatorios)
router.post('/', validarVehiculo, vehiculoController.registrarVehiculo);

// Modificar (valida solo los datos que se envíen)
router.put('/:id', validarModificacionVehiculo, vehiculoController.modificarVehiculo);

// Resto de rutas...
router.get('/', vehiculoController.obtenerVehiculos);
router.get('/cliente/:documento', vehiculoController.obtenerPorClienteDoc);
router.get('/patente/:patente', vehiculoController.obtenerPorPatente);
router.get('/patente/:patente/ficha', vehiculoController.obtenerFicha); // SCRUM-44
router.delete('/:id', vehiculoController.eliminarVehiculo);

module.exports = router;