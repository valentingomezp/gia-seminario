const express = require('express');
const { iniciarSesion } = require('../services/authService');
const requerirSesion = require('../middlewares/requerirSesion');

const router = express.Router();

// POST /api/auth/login  { usuario, password } -> { token, expira, usuario }
router.post('/login', async (req, res, next) => {
  try {
    const sesion = await iniciarSesion(req.body || {});
    return res.status(200).json({ success: true, mensaje: `Bienvenido, ${sesion.usuario.nombre}`, data: sesion });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, codigo: error.codigo, mensaje: error.message });
    }
    return next(error);
  }
});

// GET /api/auth/sesion -> datos del usuario de la sesión vigente (lo usa el frontend al recargar)
router.get('/sesion', requerirSesion, (req, res) => res.status(200).json({ success: true, data: req.usuario }));

module.exports = router;
