// Integracion opt-in: crea una base NUEVA desde template0 y nunca elimina bases.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const { QueryTypes } = require('sequelize');
const { cargarEntorno, opcionesBase } = require('../src/config/databaseOptions');

async function ejecutar() {
  if (process.argv.length !== 3 || process.argv[2] !== '--create-disposable-test-db') {
    throw new Error('Requiere --create-disposable-test-db; no acepta nombres de bases existentes.');
  }
  const database = 'catalogo_migracion_' + randomUUID().replace(/-/g, '') + '_test';
  const env = cargarEntorno({ ...process.env, DB_ENV_FILE: process.env.DB_ENV_FILE || '.env.test' });
  const opciones = opcionesBase(env);
  const admin = new Client({ host: opciones.host, port: opciones.port, user: opciones.username,
    password: opciones.password, database: 'postgres', connectionTimeoutMillis: 5000 });
  try {
    await admin.connect();
    const existente = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database]);
    assert.equal(existente.rowCount, 0, 'No se reutilizan bases existentes.');
    // Nombre generado internamente, solo letras, numeros y guiones bajos.
    assert.match(database, /^catalogo_migracion_[a-f0-9]{32}_test$/);
    await admin.query('CREATE DATABASE "' + database + '" TEMPLATE template0');
    console.log('Base nueva exclusivamente de prueba: ' + database);
  } finally { await admin.end(); }

  // Los modelos solo se importan despues de fijar la base nueva.
  process.env.DB_NAME = database;
  process.env.DB_USER = opciones.username;
  process.env.DB_PASSWORD = opciones.password;
  process.env.DB_HOST = opciones.host;
  process.env.DB_PORT = String(opciones.port);
  const db = require('../src/config/database');
  const { leerPlan, prepararEsquema } = require('../src/database/prepararEsquema');
  const { obtenerContrato } = require('../src/database/schemaContract');
  const { verificarEsquema, verificarBase } = require('../src/database/verificarEsquema');
  const { RepuestoInsumo, RepuestoGeneral } = require('../src/models');
  const select = sql => db.query(sql, { type: QueryTypes.SELECT });
  const snapshot = async () => {
    const datos = {};
    for (const tabla of ['proveedores','repuestos_insumos','historial_precios_repuestos','solicitudes_incremento_stock','configuracion_precios','repuestos_generales']) {
      datos[tabla] = await select('SELECT to_jsonb(t) AS fila FROM public.' + tabla + ' t ORDER BY to_jsonb(t)::text');
    }
    return datos;
  };
  const esquema = async () => ({
    columnas: await select("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position"),
    restricciones: await select("SELECT conrelid::regclass::text AS tabla,conname,pg_get_constraintdef(oid) AS definicion FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY tabla,conname"),
    indices: await select("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname"),
  });
  const falloFK = async operacion => {
    await assert.rejects(db.transaction(async transaction => {
      await operacion(transaction);
      throw new Error('La FK no rechazo la operacion');
    }), error => ['23001', '23503'].includes(error.original?.code));
  };
  try {
    const [actual] = await select('SELECT current_database() AS base');
    assert.equal(actual.base, database);
    const plan = leerPlan();
    const ultimo = plan.at(-1);
    assert.equal(ultimo.nombre, '20261028_repuestos_generales.sql');
    const contratoAnterior = obtenerContrato();
    delete contratoAnterior.repuestos_generales;
    delete contratoAnterior.repuestos_insumos.columnas.repuesto_general_id;
    delete contratoAnterior.repuestos_insumos.columnas.marca;
    contratoAnterior.repuestos_insumos.referencias = contratoAnterior.repuestos_insumos.referencias.filter(f => f.columnas[0] !== 'repuesto_general_id');
    await prepararEsquema(db, { database, apply: true, plan: plan.slice(0,-1),
      verificar: (conexion, opciones) => verificarEsquema(conexion, { ...opciones, contrato: contratoAnterior }) });
    await db.query("INSERT INTO proveedores (cuit,razon_social,created_at,updated_at) VALUES ('20000000001','Proveedor ficticio',NOW(),NOW())");
    await db.query("INSERT INTO repuestos_insumos (codigo,cuit_proveedor,descripcion,unidad_medida,stock_actual,stock_minimo,precio_costo_unidad,precio_venta_unidad,created_at,updated_at) VALUES ('LEGACY','20000000001','Articulo ficticio','Unidad',7,2,10,15,NOW(),NOW())");
    await db.query("INSERT INTO historial_precios_repuestos (codigo,cuit_proveedor,costo_anterior,costo_nuevo,venta_anterior,venta_nueva,fecha_actualizacion) VALUES ('LEGACY','20000000001',9,10,14,15,NOW())");
    await db.query("INSERT INTO solicitudes_incremento_stock (solicitud_id,codigo,cuit_proveedor,cantidad,stock_resultante) VALUES ('00000000-0000-4000-8000-000000000001','LEGACY','20000000001',1,7)");
    const antes = {};
    for (const tabla of ['proveedores','repuestos_insumos','historial_precios_repuestos','solicitudes_incremento_stock']) antes[tabla] = await select('SELECT to_jsonb(t) AS fila FROM ' + tabla + ' t');
    await prepararEsquema(db, { database, apply: true });
    for (const [tabla, filas] of Object.entries(antes)) {
      const despues = await select('SELECT to_jsonb(t) AS fila FROM ' + tabla + ' t');
      if (tabla === 'repuestos_insumos') {
        assert.equal(despues[0].fila.repuesto_general_id, null);
        assert.equal(despues[0].fila.marca, null);
        delete despues[0].fila.repuesto_general_id; delete despues[0].fila.marca;
      }
      assert.deepEqual(despues, filas);
    }
    await RepuestoInsumo.create({ codigo:'NUEVO',cuit_proveedor:'20000000001',unidad_medida:'Unidad',precio_costo_unidad:10,precio_venta_unidad:15 });
    const nuevo = await RepuestoInsumo.findOne({ where:{codigo:'NUEVO',cuit_proveedor:'20000000001'} });
    assert.equal(nuevo.repuesto_general_id,null); assert.equal(nuevo.marca,null);
    const grupo = await RepuestoGeneral.create({nombre:'Grupo ficticio'});
    await nuevo.update({repuesto_general_id:grupo.id});
    assert.equal((await grupo.getVariantes()).length,1);
    await falloFK(transaction => grupo.destroy({transaction}));
    await falloFK(transaction => nuevo.update({repuesto_general_id:2147483647},{transaction}));
    const datos = await snapshot(), estructura = await esquema();
    await prepararEsquema(db, { database, apply: true });
    assert.deepEqual(await snapshot(),datos);
    assert.deepEqual(await esquema(),estructura);
    const verificacion = await verificarBase(db,database);
    assert.equal(verificacion.tablas.length,9);
    console.log(JSON.stringify({base:database,migraciones:plan.map(m=>m.nombre),resultado:'OK',comprobaciones:['actualizacion de esquema anterior con datos ficticios preservados','articulos anteriores y nuevos sin grupo ni marca','asociacion uno a muchos','FK restrictiva y rechazo de grupo inexistente','segunda preparacion completa sin cambios en datos ni esquema','verificacion real de 9 tablas en solo lectura'],base_conservada:true},null,2));
  } finally { await db.close(); }
}
if (require.main === module) ejecutar().catch(error => { console.error(error.message); process.exitCode=1; });
module.exports = { ejecutar };
