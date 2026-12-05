jest.mock('../../src/config/database', () => ({ transaction: jest.fn(), query: jest.fn() }));
jest.mock('../../src/models/Repuesto_Insumo', () => ({ findOne: jest.fn() }));
const db = require('../../src/config/database');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const { registrarIngresoStock } = require('../../src/services/ingresoStockService');
const { validarCantidad } = require('../../src/utils/stock');
const { validarRepuesto, validarDatosModificados } = require('../../src/middlewares/validarRepuesto');
const clave = { codigo:'REP-50', cuit_proveedor:'20123456789' };
const id='b1b08ad2-45d7-4da2-bafd-87475d6c2177';
const datos = (extra={}) => ({ cantidad:2, confirmado:true, solicitud_id:id, ...extra });
let r,t;
beforeEach(() => {
  jest.resetAllMocks();
  t={LOCK:{UPDATE:'UPDATE'},commit:jest.fn(),rollback:jest.fn()};
  db.transaction.mockImplementation(async cb=>{try {const resultado=await cb(t);t.commit();return resultado;}catch(e){t.rollback();throw e;}});
  db.query.mockImplementation(async q=>q.startsWith('SELECT *')?[]:[[],{}]);
  r={...clave, activo:true, stock_actual:'4.00',es_fraccionable:false,unidad_medida:'Unidad',update:jest.fn().mockResolvedValue(undefined)};
  Repuesto.findOne.mockResolvedValue(r);
});
test('suma bajo bloqueo y confirma UUID y stock en una sola transacción', async()=>{
  expect(await registrarIngresoStock(clave,datos())).toMatchObject({repetido:false,data:{stock_resultante:'6.00',cantidad:'2.00',solicitud_id:id}});
  expect(Repuesto.findOne).toHaveBeenCalledWith({where:{...clave,activo:true},transaction:t,lock:'UPDATE'});
  expect(r.update).toHaveBeenCalledWith({stock_actual:'6.00'},{transaction:t});
  expect(db.query.mock.calls.at(-1)[1]).toMatchObject({transaction:t,replacements:{...clave,solicitud_id:id,cantidad:'2.00',stock_resultante:'6.00'}});
  expect(t.commit).toHaveBeenCalled();
});
test('fraccionable suma centésimas exactas',async()=>{r.es_fraccionable=true;r.stock_actual='0.10';const x=await registrarIngresoStock(clave,datos({cantidad:0.2}));expect(x.data.stock_resultante).toBe('0.30');});
test.each([0,-1,NaN,Infinity,-Infinity,'2',null,true,{},0.001,100000000])('rechaza cantidad %p sin abrir transacción',async cantidad=>{
  await expect(registrarIngresoStock(clave,datos({cantidad}))).rejects.toMatchObject({statusCode:400});expect(db.transaction).not.toHaveBeenCalled();
});
test('no fraccionable rechaza fracciones sin escribir',async()=>{await expect(registrarIngresoStock(clave,datos({cantidad:0.5}))).rejects.toMatchObject({statusCode:400});expect(r.update).not.toHaveBeenCalled();});
test('admite límite exacto y rechaza desborde',async()=>{r.es_fraccionable=true;r.stock_actual='99999999.98';expect((await registrarIngresoStock(clave,datos({cantidad:0.01}))).data.stock_resultante).toBe('99999999.99');r.update.mockClear();await expect(registrarIngresoStock(clave,datos({cantidad:0.02}))).rejects.toMatchObject({codigo:'STOCK_EXCEDIDO'});expect(r.update).not.toHaveBeenCalled();});
test('inexistente o inactivo devuelve 404',async()=>{Repuesto.findOne.mockResolvedValue(null);await expect(registrarIngresoStock(clave,datos())).rejects.toMatchObject({statusCode:404});expect(r.update).not.toHaveBeenCalled();});
test.each([{confirmado:false},{confirmado:'true'},{solicitud_id:'otro'}])('exige confirmación e id válido %p',async extra=>{await expect(registrarIngresoStock(clave,datos(extra))).rejects.toMatchObject({statusCode:400});expect(db.transaction).not.toHaveBeenCalled();});
test('reintentar UUID confirmado no vuelve a tocar artículo',async()=>{
  const existente={...clave,solicitud_id:id,cantidad:'2.00',stock_resultante:'6.00'};
  db.query.mockImplementation(async q=>q.startsWith('SELECT *')?[existente]:[]);
  expect(await registrarIngresoStock(clave,datos())).toEqual({data:existente,repetido:true});expect(Repuesto.findOne).not.toHaveBeenCalled();expect(r.update).not.toHaveBeenCalled();
});
test.each([{cantidad:'3.00'},{codigo:'OTRO'},{cuit_proveedor:'20999999999'}])('UUID con otro contenido se rechaza %p',async extra=>{
  db.query.mockImplementation(async q=>q.startsWith('SELECT *')?[{...clave,solicitud_id:id,cantidad:'2.00',...extra}]:[]);
  await expect(registrarIngresoStock(clave,datos())).rejects.toMatchObject({statusCode:409,codigo:'SOLICITUD_CONFLICTO'});expect(r.update).not.toHaveBeenCalled();
});
test('rechaza contexto de unidad desactualizado',async()=>{await expect(registrarIngresoStock(clave,datos({unidad_medida_esperada:'Litros'}))).rejects.toMatchObject({codigo:'UNIDAD_CAMBIADA'});expect(r.update).not.toHaveBeenCalled();});
test('fallo de la constancia revierte la transacción del stock',async()=>{
  db.query.mockImplementation(async q=>{if(q.startsWith('INSERT INTO solicitudes_incremento_stock'))throw new Error('fallo persistencia');return [];});
  await expect(registrarIngresoStock(clave,datos())).rejects.toThrow('fallo persistencia');expect(t.rollback).toHaveBeenCalled();expect(t.commit).not.toHaveBeenCalled();
});
test.each([0,4,100])('edición general rechaza stock incluso si vale %p',stock_actual=>expect(validarDatosModificados({stock_actual},r).join(' ')).toMatch(/Registrar ingreso/));
test('alta conserva saldo inicial y valida fraccionabilidad',()=>{
  const next=jest.fn(),res={status:jest.fn().mockReturnThis(),json:jest.fn()};
  const base={codigo:'X',cuit_proveedor:clave.cuit_proveedor,unidad_medida:'Unidad',precio_costo_unidad:1,precio_venta_unidad:1,stock_actual:3};
  validarRepuesto({body:base},res,next);expect(next).toHaveBeenCalled();next.mockClear();
  validarRepuesto({body:{...base,stock_actual:0.5}},res,next);expect(res.status).toHaveBeenCalledWith(400);expect(next).not.toHaveBeenCalled();
  expect(()=>validarCantidad(0,true,true)).not.toThrow();
});

test('endpoint informa migración pendiente sin escribir stock',async()=>{
 const {ingresarStock}=require('../../src/controllers/ingresoStockController');
 db.query.mockRejectedValue(Object.assign(new Error('tabla ausente'),{original:{code:'ER_NO_SUCH_TABLE'}}));
 const res={status:jest.fn().mockReturnThis(),json:jest.fn()},next=jest.fn();await ingresarStock({params:clave,body:datos()},res,next);
 expect(res.status).toHaveBeenCalledWith(503);expect(res.json).toHaveBeenCalledWith(expect.objectContaining({codigo:'MIGRACION_PENDIENTE'}));expect(r.update).not.toHaveBeenCalled();expect(t.rollback).toHaveBeenCalled();expect(next).not.toHaveBeenCalled();
});
