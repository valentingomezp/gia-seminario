const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { QueryTypes } = require('sequelize');
const { verificarEsquema } = require('./verificarEsquema');
const MIGRACIONES = [
  '0001_esquema_base.sql',
  '20261026_scrum49.sql',
  '20261026_scrum50.sql',
  '20261028_reparar_restricciones_precios.sql',
  '20261028_repuestos_generales.sql'
];
const leerPlan = () => MIGRACIONES.map(nombre => {
  const sql = fs.readFileSync(path.resolve(__dirname, '../../migrations', nombre), 'utf8').replace(/\r\n/g, '\n');
  return { nombre, sql, sha256: createHash('sha256').update(sql).digest('hex') };
});
const validarNombre = (database) => {
  if (typeof database !== 'string' || !/^[a-z][a-z0-9_]{0,62}$/.test(database) || ['postgres', 'template0', 'template1'].includes(database)) throw new Error('Indique --database con el nombre explícito de una base del proyecto; no se admiten bases del sistema.');
  return database;
};
const cuerpoMigracion = (sql) => {
  const limpio = sql.replace(/--[^\n]*/g, '').trim();
  if (!/^BEGIN;\s*[\s\S]*COMMIT;$/.test(limpio)) throw new Error('La migración debe tener un único envoltorio BEGIN/COMMIT.');
  const cuerpo = limpio.replace(/^BEGIN;\s*/, '').replace(/COMMIT;$/, '').trim();
  if (/\b(?:BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\s*;/i.test(cuerpo) || /\b(?:DROP|TRUNCATE)\b/i.test(cuerpo)) throw new Error('Migración fuera del contrato transaccional y aditivo.');
  return cuerpo;
};
const prepararEsquema = async (db, { database, apply = false, plan = leerPlan(), verificar = verificarEsquema } = {}) => {
  validarNombre(database);
  if (apply !== true) throw new Error('No se aplicó nada. La preparación requiere --apply y --database explícitos.');
  if (db.getDialect() !== 'postgres' || db.getDatabaseName() !== database) throw new Error('DB_NAME no coincide con --database; no se aplicó nada.');
  if (!Array.isArray(plan)) throw new Error('El plan debe ser un arreglo de migraciones; no se aplicó nada.');
  const cuerpos = plan.map(m => ({ ...m, cuerpo: cuerpoMigracion(m.sql) }));
  return db.transaction(async transaction => {
    const [actual] = await db.query('SELECT current_database() AS base', { transaction, type: QueryTypes.SELECT });
    if (actual.base !== database) throw new Error('Base efectiva distinta a la autorizada; se cancela antes del DDL.');
    await db.query("SET LOCAL lock_timeout = '5s'", { transaction });
    await db.query("SET LOCAL statement_timeout = '60s'", { transaction });
    await db.query('SET LOCAL search_path TO public', { transaction });
    await db.query('SELECT pg_advisory_xact_lock(20261027, 3)', { transaction });
    for (const migracion of cuerpos) await db.query(migracion.cuerpo, { transaction });
    // Una incompatibilidad revierte TODA la preparación, también las tablas nuevas.
    await verificar(db, { transaction });
    return { base: actual.base, migraciones: plan.map(({ nombre, sha256 }) => ({ nombre, sha256 })), estado: 'Preparación confirmada sin reinicializar datos.' };
  });
};
module.exports = { MIGRACIONES, leerPlan, validarNombre, cuerpoMigracion, prepararEsquema };
