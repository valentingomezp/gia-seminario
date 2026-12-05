const router = require('express').Router();
const controlador = require('../controllers/repuestoGeneralController');
router.get('/catalogo',controlador.catalogo);
router.get('/',controlador.listar);
router.post('/',controlador.crear);
router.put('/:id',controlador.editar);
module.exports = router;
