// Datos ficticios y claves estables: no se derivan de articulos reales.
const BASE_PRUEBA = 'catalogo_migracion_1e3aca3c50ac417380db38c63a051afb_test';
const cuitDePrueba = base => {
  const pesos=[5,4,3,2,7,6,5,4,3,2];
  const resto=11-[...base].reduce((s,d,i)=>s+Number(d)*pesos[i],0)%11;
  return base+String(resto===11?0:resto===10?9:resto);
};
const proveedores=[
  {cuit:cuitDePrueba('3099999900'),razon_social:'DEMO - Lubricantes del Taller (prueba)',activo:true},
  {cuit:cuitDePrueba('3099999901'),razon_social:'DEMO - Repuestos del Taller (prueba)',activo:true},
];
const fila=(codigo,marca,descripcion,stock_actual,stock_minimo,precio_costo_unidad,precio_venta_unidad,unidad_medida,proveedor=1)=>({
  codigo:'DEMO-'+codigo,marca,descripcion:descripcion+' (DEMO)',stock_actual,stock_minimo,
  precio_costo_unidad,precio_venta_unidad,unidad_medida,es_fraccionable:unidad_medida==='Litros',cuit_proveedor:proveedores[proveedor].cuit,
});
const grupos=[
  {nombre:'Aceite de motor',variantes:[
    fila('ACE-SHELL-10W40','Shell','Shell Helix 10W40',20,5,9000,12500,'Litros',0),
    fila('ACE-YPF-10W40','YPF','YPF Elaion 10W40',3,5,8500,11500,'Litros',0),
    fila('ACE-CASTROL-15W40','Castrol','Castrol GTX 15W40',0,4,10000,14000,'Litros',0),
  ]},
  {nombre:'Filtro de aire',variantes:[
    fila('FA-BOSCH','Bosch','Filtro de aire Bosch',15,5,7000,10500,'Unidad'),
    fila('FA-MANN','MANN-FILTER','Filtro de aire MANN-FILTER',3,6,9000,13000,'Unidad'),
    fila('FA-FRAM','FRAM','Filtro de aire FRAM',10,4,6500,9500,'Unidad'),
  ]},
  {nombre:'Filtro de aceite',variantes:[
    fila('FO-BOSCH','Bosch','Filtro de aceite Bosch',20,5,5500,8000,'Unidad'),
    fila('FO-MANN','MANN-FILTER','Filtro de aceite MANN-FILTER',0,5,7000,10000,'Unidad'),
    fila('FO-FRAM','FRAM','Filtro de aceite FRAM',7,4,5000,7500,'Unidad'),
  ]},
  {nombre:'Pastillas de freno',variantes:[
    fila('PF-BOSCH','Bosch','Pastillas de freno Bosch',12,4,35000,49000,'Juegos'),
    fila('PF-FRASLE','Fras-le','Pastillas de freno Fras-le',2,5,28000,40000,'Juegos'),
    fila('PF-TRW','TRW','Pastillas de freno TRW',8,3,33000,46000,'Juegos'),
  ]},
  {nombre:'Bujías',variantes:[
    fila('BUJ-NGK','NGK','Bujías NGK',24,8,4500,6500,'Unidad'),
    fila('BUJ-BOSCH','Bosch','Bujías Bosch',6,10,4000,6000,'Unidad'),
  ]},
  {nombre:'Líquido refrigerante',variantes:[
    fila('REF-TOTAL','Total','Liquido refrigerante Total',10,3,4500,6500,'Litros',0),
    fila('REF-VALVOLINE','Valvoline','Liquido refrigerante Valvoline',8,2,5000,7200,'Litros',0),
  ]},
];
module.exports={BASE_PRUEBA,proveedores,grupos};
