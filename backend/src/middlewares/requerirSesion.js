const { usuarioDeToken } = require('../services/authService');

// SCRUM-153: solo un administrador con sesión vigente puede usar la API.
// Espera el encabezado "Authorization: Bearer <token>".
const requerirSesion = async (req, res, next) => {
  try {
    const [esquema, token] = String(req.headers.authorization || '').split(' ');
    const usuario = esquema === 'Bearer' && token ? await usuarioDeToken(token) : null;
    if (!usuario) {
      return res.status(401).json({ success: false, codigo: 'SESION_INVALIDA', mensaje: 'Tu sesión no es válida o venció. Iniciá sesión nuevamente.' });
    }
    req.usuario = usuario;
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = requerirSesion;
