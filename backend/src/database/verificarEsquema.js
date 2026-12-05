const { QueryTypes } = require('sequelize');
const { obtenerContrato } = require('./schemaContract');
const COLUMNAS = `SELECT table_name, column_name, data_type, character_maximum_length, numeric_precision, numeric_scale,
  is_nullable, column_default, is_identity FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name IN (:tablas)`;
// text[] evita que pg entregue los name[] del catálogo como texto sin parsear.
const RESTRICCIONES = `SELECT t.relname AS table_name, c.conname, c.contype, c.convalidated, c.confdeltype, c.confupdtype,
  ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum ORDER BY k.ord) AS columnas,
  rt.relname AS tabla_referida, rn.nspname AS esquema_referido,
  ARRAY(SELECT a.attname::text FROM unnest(c.confkey) WITH ORDINALITY k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid=c.confrelid AND a.attnum=k.attnum ORDER BY k.ord) AS claves_referidas,
  pg_get_constraintdef(c.oid) AS definicion
  FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
  LEFT JOIN pg_class rt ON rt.oid=c.confrelid LEFT JOIN pg_namespace rn ON rn.oid=rt.relnamespace
  WHERE n.nspname='public' AND t.relname IN (:tablas)`;
const INDICES = `SELECT t.relname AS table_name, i.indisunique, i.indisvalid, i.indisready, i.indpred IS NULL AS completo,
  ARRAY(SELECT a.attname::text FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(attnum,ord)
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.attnum WHERE k.ord<=i.indnkeyatts ORDER BY k.ord) AS columnas,
  i.indoption::smallint[] AS opciones
  FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND t.relname IN (:tablas)`;
const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mismoConjunto = (a, b) => iguales([...(a || [])].sort(), [...b].sort());
const normalizarCheck = (s) => s.toLowerCase().replace(/::(?:numeric|integer|bigint)/g, '').replace(/[\s"()]/g, '').replace(/^check/, '');
const evaluarCatalogo = (contrato, columnas, restricciones, indices, configuracion) => {
  const errores = [];
  for (const [tabla, esperado] of Object.entries(contrato)) {
    const campos = columnas.filter(c => c.table_name === tabla);
    if (!campos.length) { errores.push('Falta tabla public.' + tabla); continue; }
    for (const [nombre, e] of Object.entries(esperado.columnas)) {
      const c = campos.find(c => c.column_name === nombre), campo = tabla + '.' + nombre;
      if (!c) { errores.push('Falta columna ' + campo); continue; }
      if (c.data_type !== e.tipo || (e.largo && c.character_maximum_length !== null && Number(c.character_maximum_length) < e.largo) ||
          (e.precision && (Number(c.numeric_precision) !== e.precision || Number(c.numeric_scale) !== e.escala))) errores.push('Tipo o precisión incompatible en ' + campo);
      if (e.obligatorio && c.is_nullable !== 'NO') errores.push('Falta NOT NULL en ' + campo);
      if (e.nullable && c.is_nullable !== 'YES') errores.push('Debe admitir NULL en ' + campo);
      if (e.auto && c.is_identity !== 'YES' && !/nextval\(/i.test(c.column_default || '')) errores.push('Falta secuencia/identidad en ' + campo);
      if (typeof e.defecto === 'boolean' && !new RegExp('^' + String(e.defecto) + '(?:::boolean)?$').test(c.column_default || '')) errores.push('Default incompatible en ' + campo);
      if (e.defecto === 0 && !/^'?0(?:\.0+)?'?(?:::(?:numeric|integer|bigint))?$/.test(c.column_default || '')) errores.push('Default incompatible en ' + campo);
    }
    const r = restricciones.filter(c => c.table_name === tabla);
    if (!r.some(c => c.contype === 'p' && mismoConjunto(c.columnas, esperado.primaria))) errores.push('Falta PK compatible en ' + tabla);
    for (const unica of esperado.unicas) {
      if (!r.some(c => c.contype === 'u' && mismoConjunto(c.columnas, unica)) && !indices.some(i => i.table_name === tabla && i.indisunique && i.indisvalid && i.indisready && i.completo && mismoConjunto(i.columnas, unica))) errores.push('Falta unicidad en ' + tabla + '(' + unica.join(',') + ')');
    }
    for (const fk of esperado.referencias) {
      if (!r.some(c => c.contype === 'f' && c.convalidated && iguales(c.columnas, fk.columnas) && c.tabla_referida === fk.tabla && c.esquema_referido === 'public' && iguales(c.claves_referidas, fk.claves) && (!fk.restringir || (c.confdeltype === 'r' && c.confupdtype === 'r')))) errores.push('Falta FK válida en ' + tabla + '(' + fk.columnas.join(',') + ')');
    }
    for (const check of esperado.checks) if (!r.some(c => c.contype === 'c' && c.convalidated && normalizarCheck(c.definicion) === normalizarCheck(check))) errores.push('Falta CHECK en ' + tabla + ': ' + check);
  }
  if (!indices.some(i => i.table_name === 'historial_precios_repuestos' && i.indisvalid && i.indisready && i.completo && iguales(i.columnas?.slice(0,4), ['codigo','cuit_proveedor','fecha_actualizacion','id']) && (Number(i.opciones?.[2]) & 1) && (Number(i.opciones?.[3]) & 1))) errores.push('Falta índice de historial por repuesto, fecha DESC e id DESC (SCRUM-49)');
  if (!configuracion || !Number.isFinite(Number(configuracion.porcentaje_recargo)) || Number(configuracion.porcentaje_recargo) < 0 || Number(configuracion.porcentaje_recargo) > 999999.99) errores.push('Falta configuración inicial válida id=1 (SCRUM-49)');
  return errores;
};
const verificarEsquema = async (db, { transaction, contrato = obtenerContrato() } = {}) => {
  const options = { transaction, replacements: { tablas: Object.keys(contrato) }, type: QueryTypes.SELECT };
  const columnas = await db.query(COLUMNAS, options);
  const restricciones = await db.query(RESTRICCIONES, options);
  const indices = await db.query(INDICES, options);
  let configuracion;
  if (columnas.some(c => c.table_name === 'configuracion_precios' && c.column_name === 'porcentaje_recargo') && columnas.some(c => c.table_name === 'configuracion_precios' && c.column_name === 'id')) {
    [configuracion] = await db.query('SELECT porcentaje_recargo FROM public.configuracion_precios WHERE id=1', { transaction, type: QueryTypes.SELECT });
  }
  const errores = evaluarCatalogo(contrato, columnas, restricciones, indices, configuracion);
  if (errores.length) throw Object.assign(new Error('Esquema incompleto/incompatible. Prepare la base mediante el comando explícito db:prepare antes de iniciar.\n- ' + errores.join('\n- ')), { codigo: 'ESQUEMA_INCOMPLETO', errores });
  return { tablas: Object.keys(contrato), estado: 'Esquema base, SCRUM-49/50/51 y repuestos generales compatibles.' };
};
const verificarBase = async (db, database = db.getDatabaseName()) => {
  if (db.getDialect() !== 'postgres' || db.getDatabaseName() !== database) throw new Error('La conexión no coincide con la base PostgreSQL solicitada.');
  await db.authenticate();
  return db.transaction(async transaction => {
    await db.query('SET TRANSACTION READ ONLY', { transaction });
    const [actual] = await db.query('SELECT current_database() AS base', { transaction, type: QueryTypes.SELECT });
    if (actual.base !== database) throw new Error('La base efectiva no coincide con la solicitada.');
    return { base: actual.base, ...await verificarEsquema(db, { transaction }) };
  });
};
module.exports = { verificarEsquema, verificarBase, evaluarCatalogo, normalizarCheck, COLUMNAS, RESTRICCIONES, INDICES };
