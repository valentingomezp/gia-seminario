import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import { registrarIngresoStock, listarRepuestos, actualizarPreciosRepuesto, modificarRepuesto, consultarHistorialPrecios, consultarRecargo, guardarRecargo, sugerirPrecio } from './repuestoService';
vi.mock('./api', () => ({ default: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), post: vi.fn() } }));
const codigo = 'REP /49';
const cuit = '20123456789';
const recurso = '/repuestos/REP%20%2F49/20123456789';
beforeEach(() => {
  vi.resetAllMocks();
  for (const metodo of Object.values(api)) metodo.mockResolvedValue({ data: { success: true } });
});
describe('Transporte HTTP de SCRUM-49', () => {
  it('precios utiliza PATCH de la clave compuesta con confirmación, sin PUT general', async () => {
    const datos = { precio_venta_unidad: 160, confirmado: true, precios_anteriores: { precio_costo_unidad: 100, precio_venta_unidad: 150 } };
    expect(await actualizarPreciosRepuesto(codigo, cuit, datos)).toEqual({ success: true });
    expect(api.patch).toHaveBeenCalledExactlyOnceWith(recurso + '/precios', datos);
    expect(api.put).not.toHaveBeenCalled();
  });
  it('edición general utiliza PUT, sin llamar al endpoint de precios', async () => {
    const datos = { descripcion: 'Filtro', unidad_medida: 'Unidad', stock_actual: 5 };
    await modificarRepuesto(codigo, cuit, datos);
    expect(api.put).toHaveBeenCalledExactlyOnceWith(recurso, datos);
    expect(api.patch).not.toHaveBeenCalled();
  });
  it('historial utiliza GET con ambas claves codificadas', async () => {
    await consultarHistorialPrecios(codigo, cuit);
    expect(api.get).toHaveBeenCalledExactlyOnceWith(recurso + '/precios/historial');
  });
  it('configuración usa sus rutas específicas y conserva la confirmación', async () => {
    await consultarRecargo();
    expect(api.get).toHaveBeenCalledExactlyOnceWith('/repuestos/configuracion/precios');
    const datos = { porcentaje_recargo: 25, confirmado: true };
    await guardarRecargo(datos);
    expect(api.put).toHaveBeenCalledExactlyOnceWith('/repuestos/configuracion/precios', datos);
  });
  it('sugerencia usa POST de cálculo y no envía ninguna escritura de precios', async () => {
    const datos = { precio_costo_unidad: 100, porcentaje_recargo: 25 };
    await sugerirPrecio(datos);
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/repuestos/precios/sugerencia', datos);
    expect(api.patch).not.toHaveBeenCalled(); expect(api.put).not.toHaveBeenCalled();
  });
});

it('listado envía búsqueda, estado y orden por GET, sin escrituras', async () => {
  const params = { buscar: 'aceite', estado: 'reponer', orden: 'reposicion' };
  await listarRepuestos(params);
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/repuestos', { params });
  expect(api.put).not.toHaveBeenCalled(); expect(api.patch).not.toHaveBeenCalled(); expect(api.post).not.toHaveBeenCalled();
});

it('ingreso usa POST específico con UUID y confirmación, sin reemplazar el saldo',async()=>{const datos={solicitud_id:'b1b08ad2-45d7-4da2-bafd-87475d6c2177',cantidad:2,confirmado:true};await registrarIngresoStock(codigo,cuit,datos);expect(api.post).toHaveBeenCalledExactlyOnceWith(recurso+'/stock/ingresos',datos);expect(api.put).not.toHaveBeenCalled();});


describe('Catalogo agrupado y clasificacion',()=>{
 it('consulta grupos y catalogo por sus rutas propias',async()=>{
  const {listarRepuestosGenerales,consultarCatalogoAgrupado}=await import('./repuestoService');
  await listarRepuestosGenerales();await consultarCatalogoAgrupado();
  expect(api.get.mock.calls).toEqual([['/repuestos-generales'],['/repuestos-generales/catalogo']]);
 });
 it('crea un grupo solamente con los datos proporcionados',async()=>{
  const {crearRepuestoGeneral}=await import('./repuestoService');await crearRepuestoGeneral({nombre:'Aceite'});
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/repuestos-generales',{nombre:'Aceite'});
 });
 it('clasifica conservando ambas claves codificadas y null para desclasificar',async()=>{
  const {clasificarRepuesto}=await import('./repuestoService');const datos={repuesto_general_id:null,marca:null};
  expect(await clasificarRepuesto(codigo,cuit,datos)).toEqual({success:true});
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(recurso+'/clasificacion',datos);expect(api.put).not.toHaveBeenCalled();
 });
});
