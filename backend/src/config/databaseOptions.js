const path = require('path');
const dotenv = require('dotenv');
const BACKEND = path.resolve(__dirname, '../..');
const cargarEntorno = (env = process.env) => {
  const archivo = path.resolve(BACKEND, env.DB_ENV_FILE || '.env');
  // El entorno del proceso tiene prioridad; nunca sobrescribir .env ni sus valores.
  const resultado = dotenv.config({ path: archivo, override: false, quiet: true, processEnv: env });
  if (env.DB_ENV_FILE && resultado.error) throw new Error('No se pudo leer el DB_ENV_FILE indicado; revise el archivo antes de conectar.');
  return env;
};
// MySQL / MariaDB (Hostinger y phpMyAdmin). Las fechas se guardan en UTC.
const opcionesBase = (env) => {
  if (typeof env.DB_NAME !== 'string' || !env.DB_NAME.trim()) throw new Error('Falta DB_NAME. Configure explícitamente la base del entorno; no se usa una base por defecto.');
  if (typeof env.DB_USER !== 'string' || !env.DB_USER.trim()) throw new Error('Falta DB_USER. Configure el usuario MySQL del entorno.');
  const puerto = Number(env.DB_PORT || 3306);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new Error('DB_PORT debe ser un puerto válido.');
  if (env.DB_DIALECT && env.DB_DIALECT !== 'mysql') throw new Error('Este proyecto requiere MySQL o MariaDB (DB_DIALECT=mysql).');
  return {
    database: env.DB_NAME.trim(), username: env.DB_USER.trim(), password: env.DB_PASSWORD ?? '',
    host: env.DB_HOST || 'localhost', port: puerto, dialect: 'mysql',
    logging: false,
    timezone: '+00:00',
    // DECIMAL y BIGINT llegan como texto, igual que con PostgreSQL: el código ya los convierte.
    dialectOptions: { charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true, decimalNumbers: false },
    define: { timestamps: true, underscored: true, freezeTableName: false, charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
    pool: { max: 5, min: 0, acquire: 30000, idle: 10000 },
  };
};
module.exports = { cargarEntorno, opcionesBase };
