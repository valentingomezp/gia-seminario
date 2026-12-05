const { verificarBase } = require('./database/verificarEsquema');
const iniciarServidor = async ({ app, sequelize, port = 3000, verificar = verificarBase, logger = console }) => {
  const resultado = await verificar(sequelize);
  // Nunca se llama a sync, ni se aplica DDL desde el servidor.
  const servidor = await new Promise((resolve, reject) => {
    const escuchando = app.listen(port);
    escuchando.once('error', reject);
    escuchando.once('listening', () => {
      escuchando.removeListener('error', reject);
      resolve(escuchando);
    });
  });
  logger.log('PostgreSQL verificado: ' + resultado.base + '. API en puerto ' + port + '.');
  return servidor;
};
module.exports = { iniciarServidor };
