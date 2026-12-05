const Usuario = require('../models/Usuario');
const {
  ROL_ADMINISTRADOR, DURACION_SESION_MS, HASH_SENUELO, verificarPassword, crearToken, leerToken
} = require('../utils/autenticacion');

// SCRUM-153: inicio de sesión del administrador.

const MAX_INTENTOS = 5;
const BLOQUEO_MS = 5 * 60 * 1000;
const MENSAJE_CREDENCIALES = 'Usuario o contraseña incorrectos';

const errorAuth = (mensaje, statusCode, codigo) => Object.assign(new Error(mensaje), { statusCode, codigo });

// Intentos fallidos por nombre de usuario (en memoria: alcanza para un único servidor).
const intentos = new Map();

const verificarBloqueo = (clave, ahora) => {
  const registro = intentos.get(clave);
  if (registro?.bloqueadoHasta && registro.bloqueadoHasta > ahora) {
    const minutos = Math.ceil((registro.bloqueadoHasta - ahora) / 60000);
    throw errorAuth(`Demasiados intentos fallidos. Probá de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`, 429, 'BLOQUEADO');
  }
};

const registrarFallo = (clave, ahora) => {
  const registro = intentos.get(clave);
  const fallos = (registro?.bloqueadoHasta && registro.bloqueadoHasta <= ahora ? 0 : registro?.fallos || 0) + 1;
  intentos.set(clave, { fallos, bloqueadoHasta: fallos >= MAX_INTENTOS ? ahora + BLOQUEO_MS : null });
};

const datosPublicos = (usuario) => ({ id: usuario.id, usuario: usuario.usuario, nombre: usuario.nombre, rol: usuario.rol });

const iniciarSesion = async ({ usuario, password }, ahora = Date.now()) => {
  const clave = typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
  if (!clave || typeof password !== 'string' || password === '') {
    throw errorAuth('Ingresá el usuario y la contraseña.', 400, 'DATOS_INCOMPLETOS');
  }
  verificarBloqueo(clave, ahora);

  const encontrado = await Usuario.findOne({ where: { usuario: clave } });
  // Se compara igual aunque el usuario no exista, para no revelar cuáles existen.
  const coincide = await verificarPassword(password, encontrado ? encontrado.password_hash : HASH_SENUELO);
  if (!encontrado || !coincide || !encontrado.activo || encontrado.rol !== ROL_ADMINISTRADOR) {
    registrarFallo(clave, ahora);
    throw errorAuth(MENSAJE_CREDENCIALES, 401, 'CREDENCIALES_INVALIDAS');
  }

  intentos.delete(clave);
  await encontrado.update({ ultimo_acceso: new Date(ahora) });
  return {
    token: crearToken(encontrado, ahora),
    expira: new Date(ahora + DURACION_SESION_MS).toISOString(),
    usuario: datosPublicos(encontrado)
  };
};

// Valida el token y que el usuario siga activo como administrador.
const usuarioDeToken = async (token) => {
  const datos = leerToken(token);
  if (!datos) return null;
  const usuario = await Usuario.findByPk(datos.sub);
  if (!usuario || !usuario.activo || usuario.rol !== ROL_ADMINISTRADOR) return null;
  return datosPublicos(usuario);
};

const reiniciarIntentos = () => intentos.clear();

module.exports = { iniciarSesion, usuarioDeToken, reiniciarIntentos, MAX_INTENTOS, MENSAJE_CREDENCIALES };
