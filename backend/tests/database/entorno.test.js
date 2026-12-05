const { EventEmitter } = require('events');
const fs = require('fs');
const { opcionesBase, cargarEntorno } = require('../../src/config/databaseOptions');
const { obtenerContrato } = require('../../src/database/schemaContract');
const { verificarBase, verificarEsquema, evaluarCatalogo, COLUMNAS, RESTRICCIONES, INDICES } = require('../../src/database/verificarEsquema');
const { prepararEsquema, leerPlan, cuerpoMigracion, validarNombre } = require('../../src/database/prepararEsquema');
const { parsear, ejecutar } = require('../../scripts/prepararBase');
const { iniciarServidor } = require('../../src/server');
let contrato, catalogo, db, t;
const catalogoValido = (contrato) => {
  const columnas = [], restricciones = [], indices = [];
  for (const [table_name, tabla] of Object.entries(contrato)) {
    for (const [column_name, campo] of Object.entries(tabla.columnas)) columnas.push({ table_name, column_name, data_type: campo.tipo, character_maximum_length: campo.largo ?? null, numeric_precision: campo.precision ?? null, numeric_scale: campo.escala ?? null, is_nullable: campo.obligatorio ? 'NO' : 'YES', is_identity: 'NO', column_default: campo.auto ? 'nextval(serie)' : campo.defecto === undefined || campo.defecto === null ? null : String(campo.defecto) });
    restricciones.push({ table_name, contype: 'p', columnas: tabla.primaria, convalidated: true });
    for (const columnas of tabla.unicas) restricciones.push({ table_name, contype: 'u', columnas, convalidated: true });
    for (const fk of tabla.referencias) restricciones.push({ table_name, contype: 'f', columnas: fk.columnas, tabla_referida: fk.tabla, esquema_referido: 'public', claves_referidas: fk.claves, convalidated: true, confdeltype: fk.restringir ? 'r' : 'c', confupdtype: fk.restringir ? 'r' : 'c' });
    for (const check of tabla.checks) restricciones.push({ table_name, contype: 'c', definicion: 'CHECK ((' + check + '))', convalidated: true });
  }
  indices.push({ table_name: 'historial_precios_repuestos', columnas: ['codigo','cuit_proveedor','fecha_actualizacion','id'], opciones: [0,0,3,3], indisvalid: true, indisready: true, completo: true });
  return { columnas, restricciones, indices, configuracion: { porcentaje_recargo: '0.00' } };
};
beforeEach(() => {
  contrato = obtenerContrato(); catalogo = catalogoValido(contrato);
  t = { commit: jest.fn(), rollback: jest.fn() };
  db = { getDatabaseName: () => 'taller_palomo_dev', getDialect: () => 'postgres', authenticate: jest.fn(), close: jest.fn(), sync: jest.fn(), query: jest.fn(), transaction: jest.fn(async cb => { try { const r = await cb(t); t.commit(); return r; } catch (e) { t.rollback(); throw e; } }) };
  db.query.mockImplementation(async sql => {
    if (sql === COLUMNAS) return catalogo.columnas;
    if (sql === RESTRICCIONES) return catalogo.restricciones;
    if (sql === INDICES) return catalogo.indices;
    if (sql.includes('current_database()')) return [{ base: 'taller_palomo_dev' }];
    if (sql.startsWith('SELECT porcentaje_recargo')) return catalogo.configuracion ? [catalogo.configuracion] : [];
    return [];
  });
});
test('configuración requiere nombre/usuario explícitos, PostgreSQL y puerto válido', () => {
  expect(() => opcionesBase({})).toThrow(/DB_NAME/);
  expect(() => opcionesBase({DB_NAME:'taller_palomo_dev'})).toThrow(/DB_USER/);
  expect(() => opcionesBase({DB_NAME:'x',DB_USER:'u',DB_PORT:'no'})).toThrow(/DB_PORT/);
  expect(() => opcionesBase({DB_NAME:'x',DB_USER:'u',DB_DIALECT:'sqlite'})).toThrow(/PostgreSQL/);
  const o = opcionesBase({DB_NAME:'taller_palomo_dev',DB_USER:'u'}); expect(o.password).toBe(''); expect(o.dialectOptions.options).toBe('-c search_path=public');
});
test('cargar entorno no sobrescribe variables explícitas ni archivos', () => {
  const env = { DB_NAME:'elegida', DB_USER:'explicito', DB_ENV_FILE: '.env.example' };
  const antes = fs.readFileSync('.env.example','utf8'); cargarEntorno(env);
  expect(env.DB_NAME).toBe('elegida'); expect(env.DB_USER).toBe('explicito'); expect(fs.readFileSync('.env.example','utf8')).toBe(antes);
});
test('plan explícito y ordenado no abre la conexión', async () => {
  expect(leerPlan().map(m=>m.nombre)).toEqual(['0001_esquema_base.sql','20261026_scrum49.sql','20261026_scrum50.sql','20261028_reparar_restricciones_precios.sql','20261028_repuestos_generales.sql']);
  const r = await ejecutar(['--database','taller_palomo_dev'],{db}); expect(r.modo).toMatch(/no se abrió/); expect(db.query).not.toHaveBeenCalled(); expect(db.transaction).not.toHaveBeenCalled();
});

test('CLI --apply ejecuta el mismo plan ordenado que muestra --plan, sin pasar el booleano plan', async () => {
  const previsto = await ejecutar(['--database', 'taller_palomo_dev', '--plan'], { db });
  const resultado = await ejecutar(['--database', 'taller_palomo_dev', '--apply'], { db });
  expect(resultado.migraciones).toEqual(previsto.migraciones);
  const plan = leerPlan().map(m => cuerpoMigracion(m.sql));
  const cuerpos = db.query.mock.calls.filter(([sql]) => plan.includes(sql));
  expect(cuerpos.map(([sql]) => sql)).toEqual(leerPlan().map(m => cuerpoMigracion(m.sql)));
  for (const [, opciones] of db.query.mock.calls) expect(opciones.transaction).toBe(t);
  expect(db.transaction).toHaveBeenCalledTimes(1);
  expect(t.commit).toHaveBeenCalledTimes(1);
  expect(t.rollback).not.toHaveBeenCalled();
  expect(db.close).toHaveBeenCalledTimes(1);
});

test.each([false, true, null, {}])('rechaza un plan incompatible (%p) antes de iniciar transacción o SQL', async plan => {
  await expect(prepararEsquema(db, { database: 'taller_palomo_dev', apply: true, plan })).rejects.toThrow(/El plan debe ser un arreglo de migraciones/);
  expect(db.transaction).not.toHaveBeenCalled();
  expect(db.query).not.toHaveBeenCalled();
});
test.each([[],['--apply'],['--database','postgres'],['--database','template0'],['--database','otro;sql'],['--database','x','--apply','--check'],['--database','x','--otra'],['--database','x','--plan','--apply']].map(args=>[args]))('rechaza CLI peligrosa o ambigua %p', args=>expect(()=>parsear(args)).toThrow());
test('sin apply o con nombre distinto no realiza SQL', async () => {
  await expect(prepararEsquema(db,{database:'taller_palomo_dev'})).rejects.toThrow(/--apply/);
  await expect(prepararEsquema(db,{database:'taller_mecanico_db',apply:true})).rejects.toThrow(/no coincide/); expect(db.query).not.toHaveBeenCalled();
});
test('base efectiva distinta aborta antes del primer DDL', async () => {
  db.query.mockResolvedValue([{base:'otra'}]); await expect(prepararEsquema(db,{database:'taller_palomo_dev',apply:true})).rejects.toThrow(/Base efectiva/);
  expect(db.query).toHaveBeenCalledTimes(1); expect(t.rollback).toHaveBeenCalled();
});
test('prepara base y luego 49/50 en la misma transacción, verifica antes de confirmar', async () => {
  const verificar = jest.fn().mockResolvedValue({});
  const r = await prepararEsquema(db,{database:'taller_palomo_dev',apply:true,verificar});
  const cuerpos = db.query.mock.calls.filter(([q])=>q.includes('CREATE TABLE IF NOT EXISTS'));
  expect(cuerpos).toHaveLength(4); expect(cuerpos[0][0]).toContain('CREATE TABLE IF NOT EXISTS repuestos_insumos'); expect(cuerpos[1][0]).toContain('CREATE TABLE IF NOT EXISTS configuracion_precios'); expect(cuerpos[2][0]).toContain('CREATE TABLE IF NOT EXISTS solicitudes_incremento_stock');
  for (const [,options] of db.query.mock.calls) expect(options.transaction).toBe(t);
  expect(verificar).toHaveBeenCalledWith(db,{transaction:t}); expect(t.commit).toHaveBeenCalled(); expect(r.migraciones).toHaveLength(5); expect(db.sync).not.toHaveBeenCalled();
});
test('fallo de una migración revierte sin seguir ni confirmar', async () => {
  const original=db.query.getMockImplementation();db.query.mockImplementation(async(q,o)=>{if(q.includes('CREATE TABLE IF NOT EXISTS configuracion_precios'))throw new Error('fallo SQL');return original(q,o);});
  await expect(prepararEsquema(db,{database:'taller_palomo_dev',apply:true})).rejects.toThrow('fallo SQL');expect(t.rollback).toHaveBeenCalled();expect(t.commit).not.toHaveBeenCalled();expect(db.query.mock.calls.some(([q])=>q.includes('CREATE TABLE IF NOT EXISTS solicitudes_incremento_stock'))).toBe(false);
});
test('incompatibilidad final revierte también las tablas recién preparadas', async () => {
  catalogo.restricciones=catalogo.restricciones.filter(c=>!(c.table_name==='solicitudes_incremento_stock'&&c.contype==='p'));
  await expect(prepararEsquema(db,{database:'taller_palomo_dev',apply:true})).rejects.toMatchObject({codigo:'ESQUEMA_INCOMPLETO'});expect(t.rollback).toHaveBeenCalled();expect(t.commit).not.toHaveBeenCalled();
});
test('verificación completa usa transacción de solo lectura y no DDL/DML', async () => {
  const r=await verificarBase(db);expect(r.tablas).toHaveLength(9);expect(db.query.mock.calls[0][0]).toBe('SET TRANSACTION READ ONLY');
  for(const [q]of db.query.mock.calls)expect(q).toMatch(/^(SELECT|SET TRANSACTION READ ONLY)/);expect(db.sync).not.toHaveBeenCalled();
});
test('base vacía enumera faltantes claramente, sin consultar una tabla inexistente',async()=>{
  catalogo.columnas=[];await expect(verificarBase(db)).rejects.toMatchObject({codigo:'ESQUEMA_INCOMPLETO',errores:expect.arrayContaining(['Falta tabla public.repuestos_insumos','Falta tabla public.solicitudes_incremento_stock'])});expect(db.query.mock.calls.some(([q])=>q.startsWith('SELECT porcentaje_recargo'))).toBe(false);
});
test.each(['activo','fecha_actualizacion_precios','stock_actual'])('detecta columna de integración faltante %s',async columna=>{
  catalogo.columnas=catalogo.columnas.filter(c=>!(c.table_name==='repuestos_insumos'&&c.column_name===columna));await expect(verificarEsquema(db,{transaction:t,contrato})).rejects.toThrow('repuestos_insumos.'+columna);
});
test.each(['p','f'])('detecta PK/FK compuesta faltante: %s',async tipo=>{
  const tabla=tipo==='p'?'repuestos_insumos':'historial_precios_repuestos';catalogo.restricciones=catalogo.restricciones.filter(c=>!(c.table_name===tabla&&c.contype===tipo));await expect(verificarEsquema(db,{transaction:t,contrato})).rejects.toThrow(tabla);
});
test('detecta precisión monetaria y nulabilidad incompatibles',async()=>{
  const c=catalogo.columnas.find(c=>c.table_name==='repuestos_insumos'&&c.column_name==='stock_actual');c.numeric_scale=3;c.is_nullable='YES';await expect(verificarEsquema(db,{transaction:t,contrato})).rejects.toThrow(/precisión/);
});
test('detecta unicidad, índice y configuración inicial faltantes',()=>{
  catalogo.restricciones=catalogo.restricciones.filter(c=>c.contype!=='u');catalogo.indices=[];
  const errores=evaluarCatalogo(contrato,catalogo.columnas,catalogo.restricciones,catalogo.indices,null);expect(errores.some(e=>e.includes('unicidad'))).toBe(true);expect(errores.some(e=>e.includes('índice'))).toBe(true);expect(errores.some(e=>e.includes('id=1'))).toBe(true);
});
test('no acepta un CHECK debilitado con OR true ni FK sin validar',()=>{
  const c=catalogo.restricciones.find(c=>c.table_name==='solicitudes_incremento_stock'&&c.contype==='c');c.definicion='CHECK (cantidad > 0 OR true)';const fk=catalogo.restricciones.find(c=>c.table_name==='solicitudes_incremento_stock'&&c.contype==='f');fk.convalidated=false;
  const e=evaluarCatalogo(contrato,catalogo.columnas,catalogo.restricciones,catalogo.indices,catalogo.configuracion);expect(e.some(x=>x.includes('CHECK'))).toBe(true);expect(e.some(x=>x.includes('FK'))).toBe(true);
});
test('el servidor no escucha si falta base o una migración; nunca sincroniza',async()=>{
  const app={listen:jest.fn()},verificar=jest.fn().mockRejectedValue(new Error('Falta SCRUM-50'));await expect(iniciarServidor({app,sequelize:db,verificar})).rejects.toThrow('Falta SCRUM-50');expect(app.listen).not.toHaveBeenCalled();expect(db.sync).not.toHaveBeenCalled();
});
test('el servidor escucha solamente después de una verificación exitosa',async()=>{
  const emisor=new EventEmitter();const app={listen:jest.fn(()=>{queueMicrotask(()=>emisor.emit('listening'));return emisor;})},logger={log:jest.fn()};await iniciarServidor({app,sequelize:db,logger});expect(app.listen).toHaveBeenCalledWith(3000);expect(t.commit).toHaveBeenCalled();expect(db.sync).not.toHaveBeenCalled();
});
test('migraciones aditivas cubren todos los campos de los modelos e idempotencia',()=>{
  const campos={};
  for(const m of leerPlan()){
    const cuerpo=cuerpoMigracion(m.sql);expect(cuerpo).not.toMatch(/\b(?:DROP|TRUNCATE)\b/i);
    for(const match of cuerpo.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*?)\);/g)){
      campos[match[1]] ||= new Set();for(const linea of match[2].split('\n')){const c=linea.match(/^\s*(\w+)\s+(?:SERIAL|BIGSERIAL|INTEGER|UUID|VARCHAR|NUMERIC|BOOLEAN|TIMESTAMPTZ|TEXT)\b/i);if(c)campos[match[1]].add(c[1]);}
    }
    for(const m of cuerpo.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+)/g)){campos[m[1]] ||= new Set();campos[m[1]].add(m[2]);}
  }
  for(const [tabla,t]of Object.entries(contrato))for(const campo of Object.keys(t.columnas))expect(campos[tabla]?.has(campo)).toBe(true);
  expect(leerPlan()[1].sql).toMatch(/ON CONFLICT \(id\) DO NOTHING/);expect(leerPlan()[2].sql).toContain('solicitud_id UUID PRIMARY KEY');
});
test('rechaza transacciones internas y operaciones destructivas en un plan',()=>{
  expect(()=>cuerpoMigracion('BEGIN; COMMIT; COMMIT;')).toThrow();expect(()=>cuerpoMigracion('BEGIN; TRUNCATE x; COMMIT;')).toThrow();expect(()=>validarNombre('template1')).toThrow();
});

test('un archivo de entorno explícito inexistente no permite conectar con valores accidentales',()=>{expect(()=>cargarEntorno({DB_NAME:'taller_palomo_dev',DB_USER:'u',DB_ENV_FILE:'archivo-inexistente-entorno-sprint3'})).toThrow(/DB_ENV_FILE/);});

test('un puerto ocupado no anuncia una API funcional',async()=>{
 const emisor=new EventEmitter(),logger={log:jest.fn()},app={listen:jest.fn(()=>{queueMicrotask(()=>emisor.emit('error',new Error('puerto ocupado')));return emisor;})};
 await expect(iniciarServidor({app,sequelize:db,logger})).rejects.toThrow('puerto ocupado');expect(logger.log).not.toHaveBeenCalled();
});


test('agrupación opcional conserva PK compuesta', () => {
 expect(contrato.repuestos_insumos.primaria).toEqual(['codigo','cuit_proveedor']);
 expect(contrato.repuestos_generales.primaria).toEqual(['id']);
 for(const campo of ['marca','repuesto_general_id']) expect(contrato.repuestos_insumos.columnas[campo]).toMatchObject({obligatorio:false,nullable:true});
 expect(contrato.repuestos_insumos.referencias).toContainEqual({columnas:['repuesto_general_id'],tabla:'repuestos_generales',claves:['id'],restringir:true});
});
test.each(['marca','repuesto_general_id'])('rechaza NOT NULL en %s', campo => {
 catalogo.columnas.find(c=>c.table_name==='repuestos_insumos'&&c.column_name===campo).is_nullable='NO';
 expect(evaluarCatalogo(contrato,catalogo.columnas,catalogo.restricciones,catalogo.indices,catalogo.configuracion)).toContain('Debe admitir NULL en repuestos_insumos.'+campo);
});
test.each(['c','n','a'])('rechaza borrado de grupo no restrictivo %s', accion => {
 catalogo.restricciones.find(c=>c.table_name==='repuestos_insumos'&&c.contype==='f'&&c.columnas[0]==='repuesto_general_id').confdeltype=accion;
 expect(evaluarCatalogo(contrato,catalogo.columnas,catalogo.restricciones,catalogo.indices,catalogo.configuracion)).toContain('Falta FK válida en repuestos_insumos(repuesto_general_id)');
});
test('modelos admiten artículos anteriores y relación restrictiva', async()=>{
 const {RepuestoInsumo,RepuestoGeneral}=require('../../src/models');
 const articulo=RepuestoInsumo.build({codigo:'LEGACY',cuit_proveedor:'20123456789',unidad_medida:'Unidad',precio_costo_unidad:10,precio_venta_unidad:15});
 await expect(articulo.validate()).resolves.toBe(articulo);
 expect(articulo.repuesto_general_id==null).toBe(true);expect(articulo.marca==null).toBe(true);
 expect(RepuestoGeneral.associations.variantes.target).toBe(RepuestoInsumo);
 expect(RepuestoInsumo.associations.repuesto_general.target).toBe(RepuestoGeneral);
 for(const a of [RepuestoGeneral.associations.variantes,RepuestoInsumo.associations.repuesto_general]){
 expect(a.foreignKey).toBe('repuesto_general_id');expect(a.options.onDelete).toBe('RESTRICT');expect(a.options.onUpdate).toBe('RESTRICT');
 }
 await expect(RepuestoGeneral.build({}).validate()).rejects.toThrow();
 expect(RepuestoGeneral.build({nombre:'Filtro de aire'}).activo).toBe(true);
});
test('migración de grupos no realiza asignaciones ni cambios de datos',()=>{
 const sql=cuerpoMigracion(leerPlan().find(m=>m.nombre==='20261028_repuestos_generales.sql').sql);
 expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE)\s+(?:INTO|FROM|repuestos_insumos)\b/i);
 expect(sql).toContain('ON UPDATE RESTRICT ON DELETE RESTRICT');
 expect(sql).toContain("conname = 'repuesto_insumo_general_fk'");
 expect(sql).not.toMatch(/ADD COLUMN IF NOT EXISTS (?:marca|repuesto_general_id)[^;]*NOT NULL/i);
});
