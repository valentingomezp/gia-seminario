// Crea una base NUEVA y exclusivamente descartable; jamás reutiliza taller_palomo_test.
// No aplica migraciones ni sincroniza la base configurada en .env.
const { Client } = require('pg');
const { randomBytes } = require('crypto');
const { spawnSync } = require('child_process');
const { cargarEntorno, opcionesBase } = require('../src/config/databaseOptions');

async function main() {
  const opciones = opcionesBase(cargarEntorno());
  if (!['localhost', '127.0.0.1', '::1'].includes(opciones.host)) throw new Error('Este ejecutor solo crea bases descartables en PostgreSQL local.');
  const database = `scrum24_${Date.now()}_${randomBytes(4).toString('hex')}_test`;
  if (!/^scrum24_\d+_[0-9a-f]{8}_test$/.test(database)) throw new Error('Nombre descartable inválido');
  const admin = new Client({ host: opciones.host, port: opciones.port, user: opciones.username, password: opciones.password, database: 'postgres', connectionTimeoutMillis:5000 });
  try {
    await admin.connect();
    const { rows: [actual] } = await admin.query('SELECT current_database() AS base');
    if (actual.base !== 'postgres') throw new Error('Conexión administrativa inesperada');
    // Sin IF NOT EXISTS: un nombre existente nunca se toma como permiso para destruirlo.
    await admin.query(`CREATE DATABASE "${database}" ENCODING 'UTF8' TEMPLATE template0`);
  } finally { await admin.end(); }
  console.log(`Base nueva exclusivamente descartable: ${database} (${opciones.host}:${opciones.port}).`);
  const result = spawnSync(process.execPath, [require.resolve('jest/bin/jest'), '--runInBand', '--config', 'jest.scrum24.integration.config.js'], {
    cwd: require('path').resolve(__dirname, '..'), stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test', DB_NAME: database, OT_PG_INTEGRATION: '1', SCRUM24_ISOLATED_DB: database }
  });
  console.log(`Se conserva ${database} para inspeccionar las pruebas; es descartable y no es una base de aplicación.`);
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
