// backend/src/routes/proveedorRoutes.js
const express = require('express');
const router = express.Router();
const proveedorController = require('../controllers/proveedorController');

router.get('/', proveedorController.listarProveedores);
router.post('/', proveedorController.registrarProveedor);
router.get('/:cuit', proveedorController.consultarProveedor);
router.put('/:cuit', proveedorController.modificarProveedor);
router.delete('/:cuit', proveedorController.bajaProveedor);

module.exports = router;