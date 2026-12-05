const crypto = require('node:crypto');

// SCRUM-153: utilidades de autenticación sin dependencias externas.
// - Contraseñas: scrypt con sal aleatoria por usuario ("scrypt$<sal>$<hash>").
// - Sesión: token firmado con HMAC-SHA256 ("<payload base64url>.<firma base64url>").

const ROL_ADMINISTRADOR = 'administrador';
const DURACION_SESION_MS = 8 * 60 * 60 * 1000; // una jornada de trabajo
const LARGO_MINIMO_PASSWORD = 8;
const LARGO_CLAVE = 64;

const derivar = (password, sal) => new Promise((resolve, reject) => {
  crypto.scrypt(password, sal, LARGO_CLAVE, (error, clave) => (error ? reject(error) : resolve(clave)));
});

const hashearPassword = async (password) => {
  if (typeof password !== 'string' || password.length < LARGO_MINIMO_PASSWORD) {
    throw new Error(`La contraseña debe tener al menos ${LARGO_MINIMO_PASSWORD} caracteres.`);
  }
  const sal = crypto.randomBytes(16).toString('base64url');
  const clave = await derivar(password, sal);
  return `scrypt$${sal}$${clave.toString('base64url')}`;
};

const verificarPassword = async (password, almacenado) => {
  if (typeof password !== 'string' || typeof almacenado !== 'string') return false;
  const [algoritmo, sal, hash] = almacenado.split('$');
  if (algoritmo !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const obtenido = await derivar(password, sal);
  return esperado.length === obtenido.length && crypto.timingSafeEqual(esperado, obtenido);
};

// Se usa para comparar en tiempo parecido cuando el usuario no existe.
const HASH_SENUELO = 'scrypt$c2VudWVsbw$' + Buffer.alloc(LARGO_CLAVE).toString('base64url');

let secretoGenerado = null;
const obtenerSecreto = () => {
  const secreto = process.env.SESION_SECRETO;
  if (secreto && secreto.length >= 32) return secreto;
  if (!secretoGenerado) {
    secretoGenerado = crypto.randomBytes(48).toString('base64url');
    if (process.env.NODE_ENV !== 'test') {
      console.warn('⚠️ SESION_SECRETO no está configurado (mínimo 32 caracteres): las sesiones se invalidan al reiniciar el servidor.');
    }
  }
  return secretoGenerado;
};

const firmar = (datos) => crypto.createHmac('sha256', obtenerSecreto()).update(datos).digest('base64url');

const crearToken = (usuario, ahora = Date.now()) => {
  const payload = Buffer.from(JSON.stringify({
    sub: usuario.id,
    rol: usuario.rol,
    iat: ahora,
    exp: ahora + DURACION_SESION_MS
  })).toString('base64url');
  return `${payload}.${firmar(payload)}`;
};

// Devuelve el contenido del token o null si es inválido, fue alterado o venció.
const leerToken = (token, ahora = Date.now()) => {
  if (typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [payload, firma] = partes;
  const esperada = Buffer.from(firmar(payload));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !crypto.timingSafeEqual(esperada, recibida)) return null;
  try {
    const datos = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!Number.isInteger(datos.sub) || typeof datos.exp !== 'number' || datos.exp <= ahora) return null;
    return datos;
  } catch {
    return null;
  }
};

module.exports = {
  ROL_ADMINISTRADOR,
  DURACION_SESION_MS,
  LARGO_MINIMO_PASSWORD,
  HASH_SENUELO,
  hashearPassword,
  verificarPassword,
  crearToken,
  leerToken
};
