const express = require('express');
const router = express.Router();
const { createCliente, getClientes, getClienteByDoc, updateCliente, deleteCliente } = require('../controllers/clienteController');

// Crear un nuevo cliente (SCRUM-36)
router.post('/', createCliente);

// Consultar listado de todos los clientes activos (SCRUM-39)
router.get('/', getClientes);

// Consultar un cliente específico por clave (SCRUM-39)
router.get('/:documento', getClienteByDoc);


// Modificar datos de un cliente existente buscando solo por documento
router.put('/:documento', updateCliente);

// Dar de baja a un cliente buscando solo por documento
router.patch('/:documento/baja', deleteCliente);

module.exports = router;