jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/models',()=>({
 sequelize:{transaction:jest.fn()},RepuestoGeneral:{findAll:jest.fn(),findOne:jest.fn(),create:jest.fn()},
 RepuestoInsumo:{findAll:jest.fn(),findOne:jest.fn()},Proveedor:{},
}));
const m=require('../../src/models');
const s=require('../../src/services/repuestoGeneralService');
const t={LOCK:{UPDATE:'UPDATE'}};
let grupo,articulo;
beforeEach(()=>{
 jest.resetAllMocks();
 m.sequelize.transaction.mockImplementation(cb=>cb(t));
 grupo={id:1,nombre:'Filtro',activo:true,update:jest.fn()};
 articulo={codigo:'A',cuit_proveedor:'20000000001',update:jest.fn()};
 m.RepuestoGeneral.findOne.mockResolvedValue(grupo);m.RepuestoInsumo.findOne.mockResolvedValue(articulo);
});
test('lista grupos activos e inactivos ordenados',async()=>{
 m.RepuestoGeneral.findAll.mockResolvedValue([grupo]);expect(await s.listar()).toEqual([grupo]);
 expect(m.RepuestoGeneral.findAll).toHaveBeenCalledWith({order:[['nombre','ASC'],['id','ASC']]});
});
test('crea grupo activo con nombre normalizado',async()=>{
 await s.crear({nombre:' Filtro '});expect(m.RepuestoGeneral.create).toHaveBeenCalledWith({nombre:'Filtro',activo:true});
});
test.each([{},null,[],{nombre:''},{nombre:7},{nombre:'x'.repeat(256)},{nombre:'Filtro',activo:false}])('rechaza alta invalida %p',async datos=>{
 await expect(s.crear(datos)).rejects.toMatchObject({statusCode:400});expect(m.RepuestoGeneral.create).not.toHaveBeenCalled();
});
test('edita nombre y estado sin cascada a articulos',async()=>{
 expect(await s.editar('1',{nombre:' Aceite ',activo:false})).toBe(grupo);
 expect(grupo.update).toHaveBeenCalledWith({nombre:'Aceite',activo:false},{transaction:t});
 expect(m.RepuestoGeneral.findOne).toHaveBeenCalledWith({where:{id:1},transaction:t,lock:'UPDATE'});
 expect(m.RepuestoInsumo.findOne).not.toHaveBeenCalled();
});
test('grupo inexistente devuelve 404',async()=>{
 m.RepuestoGeneral.findOne.mockResolvedValue(null);await expect(s.editar(1,{activo:false})).rejects.toMatchObject({statusCode:404});
});
test.each([0,-1,'abc','1.5',2147483648,null,[],[1],true])('rechaza ID invalido %p',async id=>{
 await expect(s.editar(id,{activo:true})).rejects.toMatchObject({statusCode:400});expect(m.sequelize.transaction).not.toHaveBeenCalled();
});
test.each([{},null,{activo:'false'},{nombre:''},{stock_actual:10}])('rechaza edicion invalida %p',async datos=>{
 await expect(s.editar(1,datos)).rejects.toMatchObject({statusCode:400});expect(grupo.update).not.toHaveBeenCalled();
});
test('clasifica por clave compuesta bloqueando grupo y articulo en misma transaccion',async()=>{
 const clave={codigo:'A',cuit_proveedor:'20000000001'};
 expect(await s.clasificar(clave,{repuesto_general_id:1,marca:' Bosch '})).toBe(articulo);
 expect(m.RepuestoGeneral.findOne).toHaveBeenCalledWith({where:{id:1,activo:true},transaction:t,lock:'UPDATE'});
 expect(m.RepuestoInsumo.findOne).toHaveBeenCalledWith({where:{...clave,activo:true},transaction:t,lock:'UPDATE'});
 expect(articulo.update).toHaveBeenCalledWith({repuesto_general_id:1,marca:'Bosch'},{transaction:t});
 expect(m.RepuestoGeneral.findOne.mock.invocationCallOrder[0]).toBeLessThan(m.RepuestoInsumo.findOne.mock.invocationCallOrder[0]);
});
test('permite desclasificar y borrar marca con null',async()=>{
 await s.clasificar(articulo,{repuesto_general_id:null,marca:null});
 expect(m.RepuestoGeneral.findOne).not.toHaveBeenCalled();
 expect(articulo.update).toHaveBeenCalledWith({repuesto_general_id:null,marca:null},{transaction:t});
});
test('marca sola no cambia grupo',async()=>{
 await s.clasificar(articulo,{marca:'Marca'});expect(articulo.update).toHaveBeenCalledWith({marca:'Marca'},{transaction:t});
});
test('grupo inexistente o inactivo impide asignacion',async()=>{
 m.RepuestoGeneral.findOne.mockResolvedValue(null);
 await expect(s.clasificar(articulo,{repuesto_general_id:1})).rejects.toMatchObject({statusCode:400});
 expect(articulo.update).not.toHaveBeenCalled();expect(m.RepuestoInsumo.findOne).not.toHaveBeenCalled();
});
test('articulo inexistente o inactivo devuelve 404',async()=>{
 m.RepuestoInsumo.findOne.mockResolvedValue(null);await expect(s.clasificar(articulo,{marca:null})).rejects.toMatchObject({statusCode:404});
});
test.each([{},null,{marca:''},{marca:1},{marca:'x'.repeat(256)},{repuesto_general_id:false},{repuesto_general_id:[]},{stock_actual:10},{precio_venta_unidad:20},{codigo:'OTRO'},{cuit_proveedor:'OTRO'},{activo:false}])('rechaza clasificacion invalida %p',async datos=>{
 await expect(s.clasificar(articulo,datos)).rejects.toMatchObject({statusCode:400});expect(articulo.update).not.toHaveBeenCalled();
});
test('catalogo usa dos consultas con proveedor, conserva decimales y estados sin sumar unidades',async()=>{
 m.RepuestoGeneral.findAll.mockResolvedValue([{id:1,nombre:'Aceite',activo:true},{id:2,nombre:'Viejo',activo:false},{id:3,nombre:'Vacio',activo:true}]);
 const fila=(codigo,id,actual,minimo,unidad,proveedor)=>({get:()=>({codigo,cuit_proveedor:'20000000001',repuesto_general_id:id,marca:null,descripcion:'Articulo',unidad_medida:unidad,stock_actual:actual,stock_minimo:minimo,precio_venta_unidad:'15.00',proveedor})});
 m.RepuestoInsumo.findAll.mockResolvedValue([fila('A',1,'5.00','2.00','Litros',{razon_social:'Proveedor'}),fila('B',1,'2.00','2.00','Unidad'),fila('C',null,'0.00','0.00','Unidad'),fila('D',2,'1.00','0.00','Unidad')]);
 const r=await s.consultarCatalogo();
 expect(r.data[0].variantes.map(v=>v.estado_stock)).toEqual(['disponible','reponer']);
 expect(r.data[0].variantes[0]).toMatchObject({stock_actual:'5.00',precio_venta_unidad:'15.00',proveedor:{cuit:'20000000001',razon_social:'Proveedor'}});
 expect(r.data[0].variantes[1].proveedor.razon_social).toBeNull();
 expect(r.sin_clasificar).toMatchObject({id:null,nombre:'Sin clasificar',variantes:[expect.objectContaining({codigo:'C',estado_stock:'sin_stock'})]});
 expect(r.data[1]).toMatchObject({activo:false,variantes:[expect.objectContaining({codigo:'D'})]});
 expect(r.data[2].variantes).toEqual([]);expect(r.data[0]).not.toHaveProperty('stock_actual');
 expect(m.RepuestoGeneral.findAll).toHaveBeenCalledTimes(1);expect(m.RepuestoInsumo.findAll).toHaveBeenCalledTimes(1);
 expect(m.RepuestoInsumo.findAll).toHaveBeenCalledWith(expect.objectContaining({where:{activo:true},include:[expect.objectContaining({as:'proveedor',required:false})]}));
});
test('catalogo vacio mantiene Sin clasificar',async()=>{
 m.RepuestoGeneral.findAll.mockResolvedValue([]);m.RepuestoInsumo.findAll.mockResolvedValue([]);
 expect(await s.consultarCatalogo()).toEqual({data:[],sin_clasificar:{id:null,nombre:'Sin clasificar',variantes:[]}});
});

test('si un grupo cambia entre lecturas no reclasifica silenciosamente',async()=>{
 m.RepuestoGeneral.findAll.mockResolvedValue([]);
 m.RepuestoInsumo.findAll.mockResolvedValue([{get:()=>({codigo:'A',cuit_proveedor:'20000000001',repuesto_general_id:1,stock_actual:1,stock_minimo:0})}]);
 await expect(s.consultarCatalogo()).rejects.toMatchObject({statusCode:409});
});
test('fallo de persistencia se propaga dentro de la transaccion',async()=>{
 const error=new Error('fallo de escritura');articulo.update.mockRejectedValue(error);
 await expect(s.clasificar(articulo,{marca:'Marca'})).rejects.toBe(error);
});
