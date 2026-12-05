// SCRUM-153: crea (o actualiza la contraseña de) un usuario administrador.
//
// Uso:
//   npm run usuario:admin -- --usuario admin --nombre "Dueño del taller"
// La contraseña se pide por consola sin mostrarse. Para automatizar, puede pasarse
// en la variable de entorno ADMIN_PASSWORD (nunca como argumento, queda en el historial).
const readline = require('node:readline');
const { LARGO_MINIMO_PASSWORD, ROL_ADMINISTRADOR, hashearPassword } = require('../src/utils/autenticacion');

const parsear = (args) => {
  const opciones = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--usuario') opciones.usuario = args[++i];
    else if (args[i] === '--nombre') opciones.nombre = args[++i];
    else throw new Error('Argumento desconocido: ' + args[i] + '. Use --usuario <usuario> [--nombre "<nombre>"].');
  }
  if (!opciones.usuario || !opciones.usuario.trim()) throw new Error('Falta --usuario <usuario>.');
  return opciones;
};

const preguntarOculto = (pregunta) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl._writeToOutput = (texto) => { if (texto.includes(pregunta)) process.stdout.write(texto); };
  rl.question(pregunta, (respuesta) => { process.stdout.write('\n'); rl.close(); resolve(respuesta); });
});

const pedirPassword = async () => {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  if (!process.stdin.isTTY) throw new Error('Sin terminal interactiva: defina ADMIN_PASSWORD.');
  const password = await preguntarOculto(`Contraseña (mínimo ${LARGO_MINIMO_PASSWORD} caracteres): `);
  const repetida = await preguntarOculto('Repetir contraseña: ');
  if (password !== repetida) throw new Error('Las contraseñas no coinciden.');
  return password;
};

const ejecutar = async (args = process.argv.slice(2)) => {
  const { usuario, nombre } = parsear(args);
  const password = await pedirPassword();
  const password_hash = await hashearPassword(password);
  const { sequelize, Usuario } = require('../src/models');
  try {
    await Usuario.sync(); // crea la tabla si el servidor todavía no la creó
    const existente = await Usuario.findOne({ where: { usuario: usuario.trim().toLowerCase() } });
    if (existente) {
      await existente.update({ password_hash, activo: true, rol: ROL_ADMINISTRADOR, ...(nombre ? { nombre } : {}) });
      return `Se actualizó la contraseña del administrador "${existente.usuario}".`;
    }
    const creado = await Usuario.create({ usuario, nombre: nombre || usuario, password_hash, rol: ROL_ADMINISTRADOR });
    return `Administrador "${creado.usuario}" creado en la base ${sequelize.getDatabaseName()}.`;
  } finally {
    await sequelize.close();
  }
};

if (require.main === module) {
  ejecutar().then((m) => console.log('✅ ' + m)).catch((e) => { console.error('No se pudo crear el administrador: ' + e.message); process.exitCode = 1; });
}
module.exports = { parsear, ejecutar };
