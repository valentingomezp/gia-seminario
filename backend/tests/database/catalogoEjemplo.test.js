const {BASE_PRUEBA,grupos,proveedores}=require('../../scripts/datos/catalogoEjemplo');
const {parsear,validarArticulo,auditarDestino,ejecutar}=require('../../scripts/cargarCatalogoEjemplo');
const {estadoDeStock}=require('../../src/services/consultaStockService');
test('plan no abre conexiones y contiene seis grupos y dieciseis variantes',async()=>{
 const plan=await ejecutar(['--plan']);expect(plan.modo).toMatch(/sin conexion/);expect(plan.grupos).toHaveLength(6);expect(grupos.flatMap(g=>g.variantes)).toHaveLength(16);
});
test.each(['taller_mecanico','taller_palomo_dev','taller_palomo_test','postgres','otra_test'])('rechaza base %s antes de conectar',database=>{
 expect(()=>parsear(['--database',database,'--apply'])).toThrow();
});
test('requiere nombre exacto y autorizacion explicita',()=>{
 expect(parsear(['--database',BASE_PRUEBA,'--apply'])).toEqual({apply:true,database:BASE_PRUEBA});
 expect(()=>parsear(['--database',BASE_PRUEBA])).toThrow();expect(()=>parsear(['--apply'])).toThrow();
});
test('ejemplos pasan las validaciones vigentes y usan claves estables unicas',()=>{
 const filas=grupos.flatMap(g=>g.variantes);expect(new Set(filas.map(v=>JSON.stringify([v.codigo,v.cuit_proveedor]))).size).toBe(16);expect(new Set(filas.map(v=>v.codigo)).size).toBe(16);
 for(const fila of filas){expect(()=>validarArticulo({...fila,repuesto_general_id:1})).not.toThrow();expect(fila.precio_venta_unidad).toBeGreaterThanOrEqual(fila.precio_costo_unidad);expect(proveedores.some(p=>p.cuit===fila.cuit_proveedor)).toBe(true);}
 const pesos=[5,4,3,2,7,6,5,4,3,2,1];for(const proveedor of proveedores){expect(proveedor.cuit).toMatch(/^\d{11}$/);expect([...proveedor.cuit].reduce((s,d,i)=>s+Number(d)*pesos[i],0)%11).toBe(0);expect(proveedor.razon_social).toMatch(/^DEMO/);}
});
test('conserva cantidades pedidas y permite ver los tres estados generales',()=>{
 expect(grupos.map(g=>g.variantes.map(v=>[v.stock_actual,v.stock_minimo]))).toEqual([[[20,5],[3,5],[0,4]],[[15,5],[3,6],[10,4]],[[20,5],[0,5],[7,4]],[[12,4],[2,5],[8,3]],[[24,8],[6,10]],[[10,3],[8,2]]]);
 const estados=grupos.map(g=>g.variantes.some(v=>estadoDeStock(v)==='sin_stock')?'sin_stock':g.variantes.some(v=>estadoDeStock(v)==='reponer')?'reponer':'disponible');
 expect(estados).toEqual(['sin_stock','reponer','sin_stock','reponer','reponer','disponible']);
});
test('rechaza datos que violan las reglas de precios y stock',()=>{
 const fila=grupos[0].variantes[0];expect(()=>validarArticulo({...fila,precio_venta_unidad:1})).toThrow();expect(()=>validarArticulo({...fila,stock_actual:-1})).toThrow();
});
test('auditoria aborta si la conexion efectiva apunta a otra base',async()=>{
 const db={query:jest.fn().mockResolvedValue([{base:'taller_mecanico'}])};await expect(auditarDestino(db,{})).rejects.toThrow();expect(db.query).toHaveBeenCalledTimes(1);
});
test('auditoria aborta ante clientes ajenos a la prueba',async()=>{
 const db={query:jest.fn().mockResolvedValueOnce([{base:BASE_PRUEBA}]).mockResolvedValueOnce([{n:'1'}])};await expect(auditarDestino(db,{})).rejects.toThrow(/ajenos/);
});
