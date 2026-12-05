// Solo permite la base descartable creada y auditada en esta sesion.
// No ejecuta migraciones, UPDATE, DELETE, sync ni operaciones de Git.
const assert = require('node:assert/strict');
const {BASE_PRUEBA,proveedores,grupos} = require('./datos/catalogoEjemplo');
const normalizar = nombre => nombre.trim().normalize('NFC').toLocaleLowerCase('es-AR');
const parsear = args => {
  if (!args.length || (args.length===1 && args[0]==='--plan')) return {apply:false};
  if (args.length===3 && args[0]==='--database' && args[1]===BASE_PRUEBA && args[2]==='--apply') return {apply:true,database:BASE_PRUEBA};
  throw new Error('Solo se admite --plan o --database '+BASE_PRUEBA+' --apply. No se aceptan bases de desarrollo ni produccion.');
};
const validarArticulo = datos => {
  const {validarRepuesto} = require('../src/middlewares/validarRepuesto');
  let valido=false,fallo;
  const res={status(){return this;},json(cuerpo){fallo=cuerpo;}};
  validarRepuesto({body:datos},res,()=>{valido=true;});
  if (!valido) throw new Error('Ejemplo invalido '+datos.codigo+': '+(fallo?.errores||[]).join(' '));
};
const auditarDestino = async (db,transaction) => {
  const {QueryTypes}=require('sequelize');
  const leer=sql=>db.query(sql,{transaction,type:QueryTypes.SELECT});
  const [actual]=await leer('SELECT DATABASE() AS base');assert.equal(actual.base,BASE_PRUEBA);
  for (const tabla of ['clientes','vehiculos','servicios']) assert.equal(Number((await leer('SELECT COUNT(*) AS n FROM '+tabla))[0].n),0,'Se detectaron registros ajenos a las pruebas conocidas.');
  const claves=new Set(grupos.flatMap(g=>g.variantes.map(v=>JSON.stringify([v.codigo,v.cuit_proveedor]))));
  claves.add(JSON.stringify(['LEGACY','20000000001']));claves.add(JSON.stringify(['NUEVO','20000000001']));
  for (const articulo of await leer('SELECT codigo,cuit_proveedor FROM repuestos_insumos')) assert.ok(claves.has(JSON.stringify([articulo.codigo,articulo.cuit_proveedor])),'La base contiene articulos ajenos a estas pruebas.');
  const nombres=new Set(['grupo ficticio',...grupos.map(g=>normalizar(g.nombre))]);
  for (const grupo of await leer('SELECT nombre FROM repuestos_generales')) assert.ok(nombres.has(normalizar(grupo.nombre)),'Grupo ajeno a estas pruebas.');
  const permitidos=new Map([['20000000001','Proveedor ficticio'],...proveedores.map(p=>[p.cuit,p.razon_social])]);
  for (const proveedor of await leer('SELECT cuit,razon_social FROM proveedores')) assert.equal(proveedor.razon_social,permitidos.get(proveedor.cuit),'Proveedor ajeno a estas pruebas.');
  for (const tabla of ['historial_precios_repuestos','solicitudes_incremento_stock']) {
    for (const fila of await leer('SELECT codigo,cuit_proveedor FROM '+tabla)) assert.ok(claves.has(JSON.stringify([fila.codigo,fila.cuit_proveedor])),'Historial ajeno a estas pruebas.');
  }
};
const cargarDatos = async ({db,Proveedor,RepuestoGeneral,RepuestoInsumo}) => db.transaction(async transaction => {
  const {QueryTypes}=require('sequelize');
  const {validarGrupoActivo}=require('../src/services/repuestoGeneralService');
  await require('../src/database/bloqueos').bloquearSolicitud(db,'carga-catalogo-ejemplo',transaction);
  await auditarDestino(db,transaction);
  const tablas=['clientes','vehiculos','servicios','proveedores','repuestos_generales','repuestos_insumos','configuracion_precios','historial_precios_repuestos','solicitudes_incremento_stock'];
  const snapshot=async()=>{
    const resultado={};
    for(const tabla of tablas)resultado[tabla]=(await db.query('SELECT * FROM `'+tabla+'`',{transaction,type:QueryTypes.SELECT})).map(fila=>({fila}));
    return resultado;
  };
  const antes=await snapshot();
  const resultado={base:BASE_PRUEBA,generales_preparados:grupos.length,variantes_preparadas:grupos.reduce((n,g)=>n+g.variantes.length,0),generales_creados:0,variantes_creadas:0,proveedores_creados:0,variantes_omitidas:[],catalogo:[]};
  for (const datos of proveedores) {
    const existente=await Proveedor.findOne({where:{cuit:datos.cuit},transaction});
    if (existente) {assert.equal(existente.razon_social,datos.razon_social);assert.equal(existente.activo,true,'Proveedor de prueba inactivo; no se modifica.');}
    else {await Proveedor.create(datos,{transaction});resultado.proveedores_creados++;}
  }
  const existentes=await RepuestoGeneral.findAll({transaction,lock:transaction.LOCK.UPDATE});
  const porNombre=new Map();
  for(const g of existentes){const clave=normalizar(g.nombre);if(porNombre.has(clave))throw new Error('Nombre de grupo ambiguo; no se asignan variantes automaticamente.');porNombre.set(clave,g);}
  const {estadoDeStock}=require('../src/services/consultaStockService');
  for (const grupo of grupos) {
    let general=porNombre.get(normalizar(grupo.nombre));
    if (general) assert.equal(general.activo,true,'Grupo existente inactivo; no se reactiva.');
    else {general=await RepuestoGeneral.create({nombre:grupo.nombre,activo:true},{transaction});porNombre.set(normalizar(grupo.nombre),general);resultado.generales_creados++;}
    await validarGrupoActivo(general.id,transaction);
    const variantes=[];
    for (const ejemplo of grupo.variantes) {
      const datos={...ejemplo,repuesto_general_id:general.id};validarArticulo(datos);
      const actual=await RepuestoInsumo.findOne({where:{codigo:datos.codigo,cuit_proveedor:datos.cuit_proveedor},transaction});
      let articulo=actual;
      if (actual) resultado.variantes_omitidas.push(datos.codigo);
      else {articulo=await RepuestoInsumo.create({...datos,activo:true},{transaction});resultado.variantes_creadas++;}
      variantes.push({codigo:articulo.codigo,marca:articulo.marca,estado_stock:estadoDeStock(articulo),activo:articulo.activo});
    }
    const activas=variantes.filter(v=>v.activo);
    const estado_general=!activas.length?'sin_articulos':activas.some(v=>v.estado_stock==='sin_stock')?'sin_stock':activas.some(v=>v.estado_stock==='reponer')?'reponer':'disponible';
    resultado.catalogo.push({nombre:grupo.nombre,estado_general,variantes});
  }
  const despues=await snapshot();
  for(const tabla of tablas){const filas=new Set(despues[tabla].map(r=>JSON.stringify(r.fila)));for(const fila of antes[tabla])assert.ok(filas.has(JSON.stringify(fila.fila)),'Se modifico un registro preexistente en '+tabla);}
  return resultado;
});
const ejecutar = async (args=process.argv.slice(2)) => {
  const opciones=parsear(args);
  if (!opciones.apply) return {modo:'plan sin conexion ni escrituras',base:BASE_PRUEBA,proveedores,grupos};
  const {cargarEntorno,opcionesBase}=require('../src/config/databaseOptions');
  const env=cargarEntorno({...process.env,DB_ENV_FILE:process.env.DB_ENV_FILE||'.env.test',DB_NAME:BASE_PRUEBA});
  const conexion=opcionesBase(env);
  assert.ok(['localhost','127.0.0.1','::1'].includes(conexion.host),'Esta carga requiere MySQL local.');
  Object.assign(process.env,{DB_NAME:BASE_PRUEBA,DB_USER:conexion.username,DB_PASSWORD:conexion.password,DB_HOST:conexion.host,DB_PORT:String(conexion.port)});
  const modelos=require('../src/models');
  const {verificarBase}=require('../src/database/verificarEsquema');
  try {await verificarBase(modelos.sequelize,BASE_PRUEBA);return await cargarDatos({db:modelos.sequelize,...modelos});}
  finally {await modelos.sequelize.close();}
};
if(require.main===module)ejecutar().then(r=>console.log(JSON.stringify(r,null,2))).catch(error=>{console.error('No se completo la carga: '+error.message);process.exitCode=1;});
module.exports={parsear,validarArticulo,auditarDestino,cargarDatos,ejecutar};
