const express = require('express');
const {
  createRepuestoInsumo,
  listarRepuestosInsumos,
  getRepuestoInsumo,
  updateRepuestoInsumo,
  deleteRepuestoInsumo,
  reservasRepuestoInsumo,
} = require('../controllers/repuestoController');
const { validarRepuesto } = require('../middlewares/validarRepuesto');

const { actualizarPrecios, consultarHistorial, consultarRecargo, actualizarRecargo, sugerirPrecio } = require('../controllers/preciosRepuestoController');
const { ingresarStock } = require('../controllers/ingresoStockController');
const router = express.Router();
router.patch('/:codigo/:cuit_proveedor/clasificacion', require('../controllers/repuestoGeneralController').clasificar);
router.post('/:codigo/:cuit_proveedor/stock/ingresos', ingresarStock);

router.get('/configuracion/precios', consultarRecargo);
router.put('/configuracion/precios', actualizarRecargo);
router.post('/precios/sugerencia', sugerirPrecio);
router.patch('/:codigo/:cuit_proveedor/precios', actualizarPrecios);
router.get('/:codigo/:cuit_proveedor/precios/historial', consultarHistorial);
// SCRUM-164: reservas de OT abiertas sobre el artículo
router.get('/:codigo/:cuit_proveedor/reservas', reservasRepuestoInsumo);

router.post('/', validarRepuesto, createRepuestoInsumo);
router.get('/', listarRepuestosInsumos);
router.get('/:codigo/:cuit_proveedor', getRepuestoInsumo);
router.put('/:codigo/:cuit_proveedor', updateRepuestoInsumo);
router.delete('/:codigo/:cuit_proveedor', deleteRepuestoInsumo);

module.exports = router;
