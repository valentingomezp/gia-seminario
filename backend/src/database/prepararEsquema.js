const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { QueryTypes } = require('sequelize');
const { verificarEsquema } = require('./verificarEsquema');

// Archivos de esquema, en orden. El mismo archivo se puede importar a mano desde phpMyAdmin.
const MIGRACIONES = ['001_esquema_mysql.sql'];
const BASES_DEL_SISTEMA = ['mysql', 'information_schema', 'performance_schema', 'sys'];

const leerPlan = () => MIGRACIONES.map((nombre) => {
  const sql = fs.readFileSync(path.resolve(__dirname, '../../migrations', nombre), 'utf8').replace(/\r\n/g, '\n');
  return { nombre, sql, sha256: createHash('sha256').update(sql).digest('hex') };
});

// Hostinger usa nombres como u123456789_taller: letras, números y guion bajo.
const validarNombre = (database) => {
  if (typeof database !== 'string' || !/^[A-Za-z0-9_]{1,64}$/.test(database) || BASES_DEL_SISTEMA.includes(database.toLowerCase())) {
    throw new Error('Indique --database con el nombre explícito de una base del proyecto; no se admiten bases del sistema.');
  }
  return database;
};

// Separa el archivo en sentencias. Solo se admiten operaciones aditivas.
const sentencias = (sql) => {
  const sinComentarios = sql.split('\n').filter((linea) => !/^\s*--/.test(linea)).join('\n');
  const lista = sinComentarios.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
  for (const s of lista) {
    // ("ON DELETE"/"ON UPDATE" de las claves foráneas sí se admiten: solo se miran sentencias que empiezan así).
    if (/\b(?:DROP|TRUNCATE)\b/i.test(s) || /^\s*(?:UPDATE|ALTER|DELETE|RENAME|REPLACE)\b/i.test(s)) throw new Error('El esquema contiene una operación no aditiva; no se aplicó nada.');
    if (/^\s*(?:START\s+TRANSACTION|BEGIN|COMMIT|ROLLBACK)\b/i.test(s)) throw new Error('El esquema no debe manejar transacciones propias.');
  }
  return lista;
};

// En MySQL cada CREATE TABLE se confirma solo (no hay DDL transaccional). Por eso el esquema es
// repetible: si algo falla a mitad de camino, se corrige la causa y se vuelve a ejecutar.
const prepararEsquema = async (db, { database, apply = false, plan = leerPlan(), verificar = verificarEsquema } = {}) => {
  validarNombre(database);
  if (apply !== true) throw new Error('No se aplicó nada. La preparación requiere --apply y --database explícitos.');
  if (db.getDialect() !== 'mysql' || db.getDatabaseName() !== database) throw new Error('DB_NAME no coincide con --database; no se aplicó nada.');
  if (!Array.isArray(plan)) throw new Error('El plan debe ser un arreglo de migraciones; no se aplicó nada.');
  const cuerpos = plan.map((m) => ({ ...m, sentencias: sentencias(m.sql) }));
  const [actual] = await db.query('SELECT DATABASE() AS base', { type: QueryTypes.SELECT });
  if (actual?.base !== database) throw new Error('Base efectiva distinta a la autorizada; se cancela antes de crear tablas.');
  for (const migracion of cuerpos) for (const sentencia of migracion.sentencias) await db.query(sentencia);
  await verificar(db);
  return { base: actual.base, migraciones: plan.map(({ nombre, sha256 }) => ({ nombre, sha256 })), estado: 'Esquema preparado sin borrar ni modificar datos existentes.' };
};

module.exports = { MIGRACIONES, leerPlan, validarNombre, sentencias, prepararEsquema };
