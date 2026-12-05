if (process.env.NODE_ENV !== 'test' || process.env.DB_NAME !== 'taller_palomo_test' || process.env.SCRUM50_PG_INTEGRATION !== '1') throw new Error('SCRUM-50 requiere opt-in y exclusivamente taller_palomo_test.');
const {randomUUID,randomInt}=require('crypto');
const {QueryTypes}=require('sequelize');
const express=require('express'),request=require('supertest');
const db=require('../../src/config/database');
const Repuesto=require('../../src/models/Repuesto_Insumo'),Proveedor=require('../../src/models/Proveedor');
const {registrarIngresoStock}=require('../../src/services/ingresoStockService');
const router=require('../../src/routes/repuestoRoutes');
if(db.getDatabaseName()!=='taller_palomo_test'||db.getDialect()!=='postgres')throw new Error('Conexión no autorizada.');
const marca='SCRUM50_IT_'+randomUUID(),claves=[],solicitudes=new Map(),hooks=[];
let cuit,clave,baseline,n=0;
const sql=(q,replacements={},transaction)=>db.query(q,{replacements,type:QueryTypes.SELECT,transaction});
const app=express();app.use(express.json());app.use('/api/repuestos',router);app.use((e,_req,res,_next)=>res.status(e.statusCode||500).json({success:false,mensaje:e.message}));
const ruta=(c=clave)=>'/api/repuestos/'+encodeURIComponent(c.codigo)+'/'+c.cuit_proveedor;
const solicitud=(extra={},c=clave)=>{const d={solicitud_id:randomUUID(),cantidad:2,confirmado:true,...extra};if(!solicitudes.has(d.solicitud_id))solicitudes.set(d.solicitud_id,c);return d;};
const ingresar=(d,c=clave)=>request(app).post(ruta(c)+'/stock/ingresos').send(d);
const leer=async(c=clave)=>(await sql('SELECT * FROM repuestos_insumos WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor',c))[0];
const constancias=(c=clave)=>sql('SELECT * FROM solicitudes_incremento_stock WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor',c);
const huellas=async()=>{
 const r={};for(const [tabla,orden]of[['repuestos_insumos','codigo,cuit_proveedor'],['proveedores','cuit'],['historial_precios_repuestos','id'],['configuracion_precios','id'],['solicitudes_incremento_stock','solicitud_id']])r[tabla]=(await sql("SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY "+orden+")::text,'[]')) AS huella FROM "+tabla+' r'))[0].huella;return r;
};
const crear=async(extra={})=>{
 const c={codigo:marca+'_'+(++n),cuit_proveedor:cuit};
 await Repuesto.create({...c,descripcion:marca,activo:true,unidad_medida:'Unidad',es_fraccionable:false,stock_actual:4,stock_minimo:5,precio_costo_unidad:100,precio_venta_unidad:150,...extra});claves.push(c);return c;
};
const retirar=()=>{for(const [modelo,tipo,nombre]of hooks.splice(0))modelo.removeHook(tipo,nombre);};
beforeAll(async()=>{
 if((await sql('SELECT current_database() AS base'))[0].base!=='taller_palomo_test')throw new Error('Base efectiva no autorizada.');
 const [esquema]=await sql("SELECT to_regclass('public.solicitudes_incremento_stock') IS NOT NULL AS preparado");
 if(!esquema.preparado)throw new Error('MIGRACIÓN PENDIENTE: aplicar manualmente backend/migrations/20261026_scrum50.sql en taller_palomo_test. La suite no crea tablas.');
 await sql('SELECT activo,fecha_actualizacion_precios FROM repuestos_insumos LIMIT 0');baseline=await huellas();
 cuit='97'+String(randomInt(0,1000000000)).padStart(9,'0');await Proveedor.create({cuit,razon_social:marca,activo:true});
 console.info('PostgreSQL taller_palomo_test; fixtures '+marca);
});
beforeEach(async()=>{clave=await crear();});
afterEach(async()=>{retirar();});
afterAll(async()=>{
 try{
  retirar();
  if(cuit){
   await db.transaction(async transaction=>{
    const [p]=await sql('SELECT razon_social FROM proveedores WHERE cuit=:cuit FOR UPDATE',{cuit},transaction);if(p?.razon_social!==marca)throw new Error('Limpieza rechazada: proveedor ajeno.');
    for(const [solicitud_id,c]of solicitudes)await db.query('DELETE FROM solicitudes_incremento_stock WHERE solicitud_id=:solicitud_id AND codigo=:codigo AND cuit_proveedor=:cuit_proveedor',{replacements:{solicitud_id,...c},transaction});
    for(const c of claves){if(!c.codigo.startsWith(marca+'_')||c.cuit_proveedor!==cuit)throw new Error('Identidad ajena.');expect(await sql('SELECT id FROM historial_precios_repuestos WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor',c,transaction)).toEqual([]);await db.query('DELETE FROM repuestos_insumos WHERE codigo=:codigo AND cuit_proveedor=:cuit_proveedor',{replacements:c,transaction});}
    await db.query('DELETE FROM proveedores WHERE cuit=:cuit AND razon_social=:marca',{replacements:{cuit,marca},transaction});
   });
   expect(await sql('SELECT codigo FROM repuestos_insumos WHERE cuit_proveedor=:cuit',{cuit})).toEqual([]);expect(await sql('SELECT cuit FROM proveedores WHERE cuit=:cuit',{cuit})).toEqual([]);
  }
  if(baseline){expect(await huellas()).toEqual(baseline);console.info('Limpieza exacta y huellas de cinco tablas verificadas; ningún dato ajeno modificado.');}
 }finally{await db.close();}
});
test('ingreso aditivo conserva precios/fecha/mínimo y actualiza indicadores de SCRUM-51',async()=>{
 const antes=await leer(),r=await ingresar(solicitud());expect(r.status).toBe(200);expect(r.body.repetido).toBe(false);expect(r.body.data.stock_resultante).toBe('6.00');
 const despues=await leer();expect(despues).toMatchObject({stock_actual:'6.00',stock_minimo:antes.stock_minimo,precio_costo_unidad:antes.precio_costo_unidad,precio_venta_unidad:antes.precio_venta_unidad,fecha_actualizacion_precios:antes.fecha_actualizacion_precios});
 const q=await request(app).get('/api/repuestos').query({buscar:clave.codigo});expect(q.body.data[0].estado_stock).toBe('disponible');expect(q.body.resumen.necesitan_reposicion).toBe(0);expect(await constancias()).toHaveLength(1);
});
test.each([0,-1,'2',null,true,0.001,100000000])('cantidad inválida %p no escribe',async cantidad=>{const antes=await leer();expect((await ingresar(solicitud({cantidad}))).status).toBe(400);expect(await leer()).toEqual(antes);expect(await constancias()).toEqual([]);});
test.each([NaN,Infinity,-Infinity])('no finito %p se rechaza por servicio real',async cantidad=>{const antes=await leer();await expect(registrarIngresoStock(clave,solicitud({cantidad}))).rejects.toMatchObject({statusCode:400});expect(await leer()).toEqual(antes);});
test('fraccionable respeta decimales exactos; no fraccionable los rechaza',async()=>{
 expect((await ingresar(solicitud({cantidad:0.5}))).status).toBe(400);
 const c=await crear({es_fraccionable:true,unidad_medida:'Litros',stock_actual:0.1});expect((await ingresar(solicitud({cantidad:0.2},c),c)).status).toBe(200);expect((await leer(c)).stock_actual).toBe('0.30');
});
test('admite límite exacto y rechaza desborde sin constancia',async()=>{
 const c=await crear({es_fraccionable:true,stock_actual:'99999999.98'});expect((await ingresar(solicitud({cantidad:0.01},c),c)).status).toBe(200);const antes=await leer(c);expect((await ingresar(solicitud({cantidad:0.01},c),c)).status).toBe(400);expect(await leer(c)).toEqual(antes);expect(await constancias(c)).toHaveLength(1);
});
test('inexistente y baja lógica no admiten aumentos',async()=>{
 const inexistente={...clave,codigo:marca+'_NO_EXISTE'};expect((await ingresar(solicitud({},inexistente),inexistente)).status).toBe(404);
 expect((await request(app).delete(ruta())).status).toBe(200);const antes=await leer();expect((await ingresar(solicitud())).status).toBe(404);expect(await leer()).toEqual(antes);
});
test('dos ingresos concurrentes conservan ambas cantidades',async()=>{const r=await Promise.all([ingresar(solicitud({cantidad:2})),ingresar(solicitud({cantidad:3}))]);expect(r.map(x=>x.status)).toEqual([200,200]);expect((await leer()).stock_actual).toBe('9.00');expect(await constancias()).toHaveLength(2);});
test('diez confirmaciones concurrentes del mismo UUID suman una vez',async()=>{const d=solicitud();const r=await Promise.all(Array.from({length:10},()=>ingresar(d)));expect(r.every(x=>x.status===200)).toBe(true);expect(r.filter(x=>!x.body.repetido)).toHaveLength(1);expect((await leer()).stock_actual).toBe('6.00');expect(await constancias()).toHaveLength(1);});
test('respuesta perdida, otro ingreso y reintento conservan la respuesta original sin duplicar',async()=>{
 const d=solicitud();const primera=await ingresar(d);await ingresar(solicitud({cantidad:3}));const r=await ingresar(d);expect(r.status).toBe(200);expect(r.body.repetido).toBe(true);expect(r.body.data).toEqual(primera.body.data);expect((await leer()).stock_actual).toBe('9.00');
});
test('UUID reutilizado con otra cantidad o artículo da 409',async()=>{
 const d=solicitud();expect((await ingresar(d)).status).toBe(200);expect((await ingresar({...d,cantidad:3})).status).toBe(409);const otro=await crear();expect((await ingresar(d,otro)).status).toBe(409);expect((await leer()).stock_actual).toBe('6.00');expect((await leer(otro)).stock_actual).toBe('4.00');
});
test('PUT de formulario viejo rechaza stock y no pisa un ingreso',async()=>{
 expect((await ingresar(solicitud())).status).toBe(200);const antes=await leer();expect((await request(app).put(ruta()).send({descripcion:'viejo',stock_actual:4})).status).toBe(400);expect(await leer()).toEqual(antes);
 expect((await request(app).put(ruta()).send({descripcion:marca+' editado',stock_minimo:7})).status).toBe(200);expect((await leer()).stock_actual).toBe('6.00');
});
test('contexto de unidad cambiado y falta de confirmación no escriben',async()=>{
 const antes=await leer();expect((await ingresar(solicitud({unidad_medida_esperada:'Litros'}))).status).toBe(409);expect((await ingresar(solicitud({confirmado:false}))).status).toBe(400);expect(await leer()).toEqual(antes);
});
test('replay confirmado tras baja devuelve constancia y no altera stock',async()=>{const d=solicitud();await ingresar(d);await request(app).delete(ruta());const antes=await leer();const r=await ingresar(d);expect(r.status).toBe(200);expect(r.body.repetido).toBe(true);expect(await leer()).toEqual(antes);});
test.each(['stock','constancia'])('error SQL después de %s revierte el aumento y permite reintentar',async etapa=>{
 const d=solicitud(),antes=await leer();const nombre=marca+etapa;
 if(etapa==='stock'){
  Repuesto.addHook('afterUpdate',nombre,async(r,o)=>{if(r.codigo===clave.codigo)await db.query('SELECT 1/0',{transaction:o.transaction});});hooks.push([Repuesto,'afterUpdate',nombre]);
 }else{
  db.addHook('afterQuery',nombre,async(o,q)=>{if(q.sql?.startsWith('INSERT INTO solicitudes_incremento_stock')&&q.sql.includes(d.solicitud_id))await db.query('SELECT 1/0',{transaction:o.transaction});});hooks.push([db,'afterQuery',nombre]);
 }
 await expect(registrarIngresoStock(clave,d)).rejects.toMatchObject({original:{code:'22012'}});retirar();expect(await leer()).toEqual(antes);expect(await constancias()).toEqual([]);expect((await ingresar(d)).status).toBe(200);expect((await leer()).stock_actual).toBe('6.00');
});
test('alta permite stock inicial sin constancia automática',async()=>{
 const c={codigo:marca+'_'+(++n),cuit_proveedor:cuit};claves.push(c);const r=await request(app).post('/api/repuestos').send({...c,descripcion:marca,unidad_medida:'Unidad',es_fraccionable:false,stock_actual:7,stock_minimo:1,precio_costo_unidad:100,precio_venta_unidad:150});expect(r.status).toBe(201);expect((await leer(c)).stock_actual).toBe('7.00');expect(await constancias(c)).toEqual([]);
});
