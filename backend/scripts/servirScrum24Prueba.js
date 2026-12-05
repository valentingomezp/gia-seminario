// Vista manual de los fixtures creados por probarScrum24Postgres.js. Sin sync ni DDL.
const { cargarEntorno } = require('../src/config/databaseOptions');
cargarEntorno();
const destino = process.env.DB_NAME;
if (!/^scrum24_\d+_[0-9a-f]{8}_test$/.test(destino || '')) throw new Error('Seleccione explícitamente una base descartable de SCRUM-24.');
process.env.NODE_ENV = 'test';
const app = require('../src/index');
const { sequelize } = require('../src/models');
(async () => {
  const [{ base }] = await sequelize.query('SELECT current_database() AS base', { type: sequelize.QueryTypes.SELECT });
  if (base !== destino) throw new Error('La conexión efectiva no coincide con la base descartable');
  const server = app.listen(3000, '127.0.0.1', () => console.log(`API manual SCRUM-24: http://localhost:3000 · ${base} · sin sincronizar esquema`));
  server.on('error', async (error) => { console.error(error.message); await sequelize.close(); process.exitCode = 1; });
})().catch(async (error) => { console.error(error.message); await sequelize.close(); process.exitCode = 1; });
