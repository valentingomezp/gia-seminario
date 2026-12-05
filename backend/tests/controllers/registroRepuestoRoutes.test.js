jest.mock('../../src/config/database',()=>({transaction:jest.fn()}));
jest.mock('../../src/models/Repuesto_Insumo',()=>({findOne:jest.fn(),findAll:jest.fn(),create:jest.fn()}));
jest.mock('../../src/models',()=>({RepuestoGeneral:{findOne:jest.fn()}}));
jest.mock('../../src/models/HistorialPrecioRepuesto',()=>({create:jest.fn()}));
jest.mock('../../src/models/ConfiguracionPrecios',()=>({}));
const express=require('express'),request=require('supertest');
const db=require('../../src/config/database');
const Repuesto=require('../../src/models/Repuesto_Insumo');
const {RepuestoGeneral}=require('../../src/models');
const app=express();app.use(express.json());app.use('/api/repuestos',require('../../src/routes/repuestoRoutes'));
app.use((error,_req,res,_next)=>res.status(error.statusCode||500).json({success:false,mensaje:error.message}));
const datos={codigo:' A ',cuit_proveedor:'20000000001',descripcion:' Articulo ',unidad_medida:' Unidad ',es_fraccionable:false,stock_actual:0,stock_minimo:0,precio_costo_unidad:10,precio_venta_unidad:15};
let t,confirmar,revertir;
beforeEach(()=>{
 jest.resetAllMocks();t={LOCK:{UPDATE:'UPDATE'}};confirmar=jest.fn();revertir=jest.fn();
 db.transaction.mockImplementation(async cb=>{try{const resultado=await cb(t);confirmar();return resultado;}catch(error){revertir();throw error;}});
 Repuesto.findOne.mockResolvedValue(null);Repuesto.create.mockImplementation(async cuerpo=>cuerpo);RepuestoGeneral.findOne.mockResolvedValue({id:1,activo:true});
});
test('alta incluye clasificacion y marca en una unica escritura transaccional',async()=>{
 const r=await request(app).post('/api/repuestos').send({...datos,repuesto_general_id:1,marca:' Bosch '});
 expect(r.status).toBe(201);expect(r.body.data).toMatchObject({codigo:'A',cuit_proveedor:datos.cuit_proveedor,repuesto_general_id:1,marca:'Bosch',stock_actual:0,stock_minimo:0});
 expect(RepuestoGeneral.findOne).toHaveBeenCalledWith({where:{id:1,activo:true},transaction:t,lock:'UPDATE'});
 expect(Repuesto.create).toHaveBeenCalledTimes(1);expect(Repuesto.create).toHaveBeenCalledWith(expect.objectContaining({repuesto_general_id:1,marca:'Bosch'}),{transaction:t});
 expect(RepuestoGeneral.findOne.mock.invocationCallOrder[0]).toBeLessThan(Repuesto.create.mock.invocationCallOrder[0]);expect(confirmar).toHaveBeenCalledTimes(1);expect(revertir).not.toHaveBeenCalled();
});
test.each([{}, {repuesto_general_id:null,marca:null}])('alta anterior o sin clasificacion sigue siendo valida %p',async extra=>{
 const r=await request(app).post('/api/repuestos').send({...datos,...extra});expect(r.status).toBe(201);expect(r.body.data).toMatchObject({repuesto_general_id:null,marca:null});expect(RepuestoGeneral.findOne).not.toHaveBeenCalled();
});
test.each(['inexistente','inactivo'])('grupo %s impide crear parcialmente el articulo',async()=>{
 RepuestoGeneral.findOne.mockResolvedValue(null);const r=await request(app).post('/api/repuestos').send({...datos,repuesto_general_id:1,marca:'Bosch'});
 expect(r.status).toBe(400);expect(r.body.mensaje).toMatch(/inactivo/);expect(Repuesto.create).not.toHaveBeenCalled();expect(revertir).toHaveBeenCalledTimes(1);expect(confirmar).not.toHaveBeenCalled();
});
test.each([{repuesto_general_id:0},{repuesto_general_id:'abc'},{repuesto_general_id:[]},{marca:8},{marca:''},{marca:'x'.repeat(256)}])('validaciones de clasificacion impiden SQL %p',async extra=>{
 expect((await request(app).post('/api/repuestos').send({...datos,...extra})).status).toBe(400);expect(db.transaction).not.toHaveBeenCalled();expect(Repuesto.create).not.toHaveBeenCalled();
});
test.each(['stock_actual','stock_minimo','precio_costo_unidad','precio_venta_unidad'])('no convierte campo vacio %s a cero',async campo=>{
 expect((await request(app).post('/api/repuestos').send({...datos,[campo]:''})).status).toBe(400);expect(Repuesto.create).not.toHaveBeenCalled();
});
test('precios invalidos y stock no fraccionable conservan sus validaciones',async()=>{
 for(const extra of [{precio_venta_unidad:0},{precio_costo_unidad:0},{precio_venta_unidad:9},{precio_venta_unidad:10.001},{stock_actual:0.25}]) expect((await request(app).post('/api/repuestos').send({...datos,...extra})).status).toBe(400);
 expect(Repuesto.create).not.toHaveBeenCalled();
});
test('admite stock fraccionable explicito y marca sin grupo',async()=>{
 const r=await request(app).post('/api/repuestos').send({...datos,es_fraccionable:true,stock_actual:0.25,marca:'Bosch'});expect(r.status).toBe(201);expect(r.body.data).toMatchObject({stock_actual:0.25,marca:'Bosch',repuesto_general_id:null});
});
test('fallo de escritura revierte la transaccion sin confirmar',async()=>{
 Repuesto.create.mockRejectedValue(new Error('Fallo de escritura'));expect((await request(app).post('/api/repuestos').send({...datos,repuesto_general_id:1})).status).toBe(500);expect(revertir).toHaveBeenCalledTimes(1);expect(confirmar).not.toHaveBeenCalled();
});
test.each([true,false])('clave compuesta duplicada activa=%s conserva 409 y no inserta',async activo=>{
 Repuesto.findOne.mockResolvedValue({activo});expect((await request(app).post('/api/repuestos').send(datos)).status).toBe(409);expect(Repuesto.create).not.toHaveBeenCalled();expect(revertir).toHaveBeenCalled();
});
