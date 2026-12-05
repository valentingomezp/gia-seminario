const { QueryTypes } = require('sequelize');
const { obtenerContrato, esRestrictiva } = require('./schemaContract');

// Comprobación de solo lectura del esquema MySQL/MariaDB (information_schema). No crea ni modifica nada.
const COLUMNAS = `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name, DATA_TYPE AS data_type,
  CHARACTER_MAXIMUM_LENGTH AS character_maximum_length, NUMERIC_PRECISION AS numeric_precision, NUMERIC_SCALE AS numeric_scale,
  IS_NULLABLE AS is_nullable, COLUMN_DEFAULT AS column_default, EXTRA AS extra
  FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (:tablas)`;
const CLAVES = `SELECT k.TABLE_NAME AS table_name, k.CONSTRAINT_NAME AS constraint_name, tc.CONSTRAINT_TYPE AS tipo,
  k.COLUMN_NAME AS column_name, k.ORDINAL_POSITION AS posicion,
  k.REFERENCED_TABLE_NAME AS tabla_referida, k.REFERENCED_COLUMN_NAME AS clave_referida,
  rc.DELETE_RULE AS delete_rule, rc.UPDATE_RULE AS update_rule
  FROM information_schema.KEY_COLUMN_USAGE k
  JOIN information_schema.TABLE_CONSTRAINTS tc
    ON tc.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND tc.TABLE_NAME = k.TABLE_NAME AND tc.CONSTRAINT_NAME = k.CONSTRAINT_NAME
  LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
    ON rc.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND rc.TABLE_NAME = k.TABLE_NAME AND rc.CONSTRAINT_NAME = k.CONSTRAINT_NAME
  WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME IN (:tablas)
  ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`;
const INDICES = `SELECT TABLE_NAME AS table_name, INDEX_NAME AS index_name, NON_UNIQUE AS non_unique,
  SEQ_IN_INDEX AS posicion, COLUMN_NAME AS column_name
  FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (:tablas)
  ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`;
// CHECK_CONSTRAINTS existe desde MySQL 8.0.16 y MariaDB 10.2 (las versiones que hacen cumplir los CHECK).
const CHECKS = `SELECT CONSTRAINT_NAME AS nombre, CHECK_CLAUSE AS definicion
  FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`;
const CONFIGURACION = 'SELECT porcentaje_recargo FROM configuracion_precios WHERE id = 1';

const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mismoConjunto = (a, b) => iguales([...(a || [])].sort(), [...b].sort());
const normalizarCheck = (s) => String(s).toLowerCase().replace(/[\s`"()]/g, '').replace(/^check/, '');

// Agrupa las filas de KEY_COLUMN_USAGE / STATISTICS por restricción o índice, con sus columnas en orden.
const agrupar = (filas, nombre) => {
  const grupos = new Map();
  for (const f of filas) {
    const clave = f.table_name + '\u0000' + f[nombre];
    if (!grupos.has(clave)) grupos.set(clave, { ...f, columnas: [], claves_referidas: [] });
    const g = grupos.get(clave);
    g.columnas.push(f.column_name);
    if (f.clave_referida) g.claves_referidas.push(f.clave_referida);
  }
  return [...grupos.values()];
};

const coincideDefecto = (esperado, actual) => {
  const valor = actual === null || actual === undefined ? null : String(actual).replace(/^'(.*)'$/, '$1');
  if (typeof esperado === 'boolean') return valor === (esperado ? '1' : '0');
  if (esperado === 0) return /^0(?:\.0+)?$/.test(valor || '');
  return true;
};

const evaluarCatalogo = (contrato, columnas, claves, indices, checks, configuracion) => {
  const errores = [];
  const restricciones = agrupar(claves, 'constraint_name');
  const indicesAgrupados = agrupar(indices, 'index_name');
  for (const [tabla, esperado] of Object.entries(contrato)) {
    const campos = columnas.filter((c) => c.table_name === tabla);
    if (!campos.length) { errores.push('Falta tabla ' + tabla); continue; }
    for (const [nombre, e] of Object.entries(esperado.columnas)) {
      const c = campos.find((x) => x.column_name === nombre), campo = tabla + '.' + nombre;
      if (!c) { errores.push('Falta columna ' + campo); continue; }
      if (String(c.data_type).toLowerCase() !== e.tipo ||
          (e.largo && c.character_maximum_length !== null && Number(c.character_maximum_length) < e.largo) ||
          (e.precision && (Number(c.numeric_precision) !== e.precision || Number(c.numeric_scale) !== e.escala))) errores.push('Tipo o precisión incompatible en ' + campo);
      if (e.obligatorio && c.is_nullable !== 'NO') errores.push('Falta NOT NULL en ' + campo);
      if (e.nullable && c.is_nullable !== 'YES') errores.push('Debe admitir NULL en ' + campo);
      if (e.auto && !/auto_increment/i.test(c.extra || '')) errores.push('Falta AUTO_INCREMENT en ' + campo);
      if (!coincideDefecto(e.defecto, c.column_default)) errores.push('Default incompatible en ' + campo);
    }
    const r = restricciones.filter((x) => x.table_name === tabla);
    if (!r.some((x) => x.tipo === 'PRIMARY KEY' && mismoConjunto(x.columnas, esperado.primaria))) errores.push('Falta PK compatible en ' + tabla);
    for (const unica of esperado.unicas) {
      const hay = r.some((x) => x.tipo === 'UNIQUE' && mismoConjunto(x.columnas, unica)) ||
        indicesAgrupados.some((i) => i.table_name === tabla && Number(i.non_unique) === 0 && mismoConjunto(i.columnas, unica));
      if (!hay) errores.push('Falta unicidad en ' + tabla + '(' + unica.join(',') + ')');
    }
    for (const fk of esperado.referencias) {
      const hay = r.some((x) => x.tipo === 'FOREIGN KEY' && iguales(x.columnas, fk.columnas) && x.tabla_referida === fk.tabla &&
        iguales(x.claves_referidas, fk.claves) && (!fk.restringir || (esRestrictiva(x.delete_rule) && esRestrictiva(x.update_rule))));
      if (!hay) errores.push('Falta FK válida en ' + tabla + '(' + fk.columnas.join(',') + ')');
    }
    for (const check of esperado.checks) {
      const actual = checks.find((x) => x.nombre === check.nombre);
      if (!actual || normalizarCheck(actual.definicion) !== normalizarCheck(check.expresion)) errores.push('Falta CHECK en ' + tabla + ': ' + check.expresion);
    }
  }
  const historial = indicesAgrupados.find((i) => i.table_name === 'historial_precios_repuestos' && i.index_name === 'historial_precios_repuesto_fecha_idx');
  if (contrato.historial_precios_repuestos && !iguales(historial?.columnas?.slice(0, 4), ['codigo', 'cuit_proveedor', 'fecha_actualizacion', 'id'])) {
    errores.push('Falta índice de historial por repuesto y fecha (SCRUM-49)');
  }
  if (contrato.configuracion_precios && (!configuracion || !Number.isFinite(Number(configuracion.porcentaje_recargo)) ||
      Number(configuracion.porcentaje_recargo) < 0 || Number(configuracion.porcentaje_recargo) > 999999.99)) {
    errores.push('Falta configuración inicial válida id=1 (SCRUM-49)');
  }
  return errores;
};

const verificarEsquema = async (db, { transaction, contrato = obtenerContrato() } = {}) => {
  const options = { transaction, replacements: { tablas: Object.keys(contrato) }, type: QueryTypes.SELECT };
  const columnas = await db.query(COLUMNAS, options);
  const claves = await db.query(CLAVES, options);
  const indices = await db.query(INDICES, options);
  let checks;
  try { checks = await db.query(CHECKS, { transaction, type: QueryTypes.SELECT }); }
  catch { throw new Error('El servidor de base de datos no informa restricciones CHECK. Se requiere MySQL 8.0.16+ o MariaDB 10.2+.'); }
  let configuracion;
  if (columnas.some((c) => c.table_name === 'configuracion_precios' && c.column_name === 'porcentaje_recargo')) {
    [configuracion] = await db.query(CONFIGURACION, { transaction, type: QueryTypes.SELECT });
  }
  const errores = evaluarCatalogo(contrato, columnas, claves, indices, checks, configuracion);
  if (errores.length) {
    throw Object.assign(new Error('Esquema incompleto o incompatible. Importe backend/migrations/001_esquema_mysql.sql en phpMyAdmin o ejecute npm run db:prepare antes de iniciar.\n- ' + errores.join('\n- ')), { codigo: 'ESQUEMA_INCOMPLETO', errores });
  }
  return { tablas: Object.keys(contrato), estado: 'Esquema MySQL completo y compatible.' };
};

// Solo hace SELECT: no abre transacciones de escritura ni modifica la base.
const verificarBase = async (db, database = db.getDatabaseName()) => {
  if (db.getDialect() !== 'mysql' || db.getDatabaseName() !== database) throw new Error('La conexión no coincide con la base MySQL solicitada.');
  await db.authenticate();
  const [actual] = await db.query('SELECT DATABASE() AS base', { type: QueryTypes.SELECT });
  if (actual?.base !== database) throw new Error('La base efectiva no coincide con la solicitada.');
  return { base: actual.base, ...await verificarEsquema(db) };
};

module.exports = { verificarEsquema, verificarBase, evaluarCatalogo, normalizarCheck, agrupar, COLUMNAS, CLAVES, INDICES, CHECKS, CONFIGURACION };
