jest.mock('../../src/services/repuestoGeneralService',()=>({listar:jest.fn(),crear:jest.fn(),editar:jest.fn(),consultarCatalogo:jest.fn(),clasificar:jest.fn()}));
jest.mock('../../src/controllers/repuestoController',()=>({createRepuestoInsumo:jest.fn(),listarRepuestosInsumos:jest.fn(),getRepuestoInsumo:jest.fn(),updateRepuestoInsumo:jest.fn(),deleteRepuestoInsumo:jest.fn(),reservasRepuestoInsumo:jest.fn()}));
jest.mock('../../src/controllers/preciosRepuestoController',()=>({actualizarPrecios:jest.fn(),consultarHistorial:jest.fn(),consultarRecargo:jest.fn(),actualizarRecargo:jest.fn(),sugerirPrecio:jest.fn()}));
jest.mock('../../src/controllers/ingresoStockController',()=>({ingresarStock:jest.fn()}));
const express=require('express'),request=require('supertest');
const s=require('../../src/services/repuestoGeneralService');
const c=require('../../src/controllers/repuestoGeneralController');
const app=express();app.use(express.json());
app.use('/api/repuestos-generales',require('../../src/routes/repuestoGeneralRoutes'));
app.use('/api/repuestos',require('../../src/routes/repuestoRoutes'));
app.use((error,_req,res,_next)=>res.status(error.statusCode||500).json({success:false,mensaje:error.message}));
beforeEach(()=>jest.resetAllMocks());
test('GET lista grupos',async()=>{
 s.listar.mockResolvedValue([{id:1,nombre:'Aceite',activo:true}]);const r=await request(app).get('/api/repuestos-generales');expect(r.status).toBe(200);expect(r.body).toEqual({success:true,data:[{id:1,nombre:'Aceite',activo:true}]});
});
test('POST crea grupo',async()=>{
 s.crear.mockResolvedValue({id:1,nombre:'Aceite',activo:true});const r=await request(app).post('/api/repuestos-generales').send({nombre:'Aceite'});expect(r.status).toBe(201);expect(s.crear).toHaveBeenCalledWith({nombre:'Aceite'});
});
test('PUT edita grupo',async()=>{
 s.editar.mockResolvedValue({id:1,nombre:'Filtro'});expect((await request(app).put('/api/repuestos-generales/1').send({nombre:'Filtro'})).status).toBe(200);expect(s.editar).toHaveBeenCalledWith('1',{nombre:'Filtro'});
});
test('GET catalogo estatico devuelve grupos y Sin clasificar',async()=>{
 const resultado={data:[],sin_clasificar:{id:null,nombre:'Sin clasificar',variantes:[]}};s.consultarCatalogo.mockResolvedValue(resultado);const r=await request(app).get('/api/repuestos-generales/catalogo');expect(r.status).toBe(200);expect(r.body).toEqual({success:true,...resultado});
});
test('PATCH clasificacion respeta codigo y proveedor',async()=>{
 s.clasificar.mockResolvedValue({codigo:'A/B',cuit_proveedor:'20000000001',marca:'Bosch'});const r=await request(app).patch('/api/repuestos/A%2FB/20000000001/clasificacion').send({marca:'Bosch',repuesto_general_id:1});expect(r.status).toBe(200);expect(s.clasificar).toHaveBeenCalledWith({codigo:'A/B',cuit_proveedor:'20000000001'},{marca:'Bosch',repuesto_general_id:1});
});
test.each(['listar','crear','editar','catalogo','clasificar'])('controlador %s delega errores sin ocultarlos',async nombre=>{
 const metodo={listar:'listar',crear:'crear',editar:'editar',catalogo:'consultarCatalogo',clasificar:'clasificar'}[nombre];
 const error=Object.assign(new Error('Error de negocio'),{statusCode:400});s[metodo].mockRejectedValue(error);
 const next=jest.fn(),res={status:jest.fn().mockReturnThis(),json:jest.fn()};
 await c[nombre]({params:{id:'1'},body:{}},res,next);expect(next).toHaveBeenCalledWith(error);expect(res.json).not.toHaveBeenCalled();
});
test('ruta propaga 400, 404 y 500',async()=>{
 for(const statusCode of [400,404,500]){s.editar.mockRejectedValue(Object.assign(new Error('fallo'),{statusCode}));expect((await request(app).put('/api/repuestos-generales/1').send({nombre:'X'})).status).toBe(statusCode);}
});

test('el catalogo plano conserva su ruta y formato independiente',async()=>{
 const plano=require('../../src/controllers/repuestoController');
 const respuesta={success:true,data:[{codigo:'A',cuit_proveedor:'20000000001',estado_stock:'disponible'}],resumen:{total:1,disponibles:1,necesitan_reposicion:0,sin_stock:0},total_filtrados:1};
 plano.listarRepuestosInsumos.mockImplementation((_req,res)=>res.status(200).json(respuesta));
 const r=await request(app).get('/api/repuestos');expect(r.status).toBe(200);expect(r.body).toEqual(respuesta);
 expect(s.consultarCatalogo).not.toHaveBeenCalled();
});
