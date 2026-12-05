import {beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,within,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RepuestosInsumos from './RepuestoInsumo';
import * as servicio from '../services/repuestoService';
vi.mock('../services/repuestoService',()=>({
 consultarCatalogoAgrupado:vi.fn(),crearRepuestoGeneral:vi.fn(),clasificarRepuesto:vi.fn(),listarRepuestosGenerales:vi.fn(),
 listarRepuestos:vi.fn(),registrarRepuesto:vi.fn(),modificarRepuesto:vi.fn(),darDeBajaRepuesto:vi.fn(),
 consultarRepuesto:vi.fn(),registrarIngresoStock:vi.fn(),consultarRecargo:vi.fn(),consultarHistorialPrecios:vi.fn(),actualizarPreciosRepuesto:vi.fn(),guardarRecargo:vi.fn(),sugerirPrecio:vi.fn(),
}));
const a={codigo:'ACE-1',cuit_proveedor:'20000000001',repuesto_general_id:1,marca:'Shell',descripcion:'Aceite 10W40',proveedor:{cuit:'20000000001',razon_social:'Proveedor Uno'},unidad_medida:'Litros',stock_actual:'0.75',stock_minimo:'1.25',precio_venta_unidad:'180.00',estado_stock:'reponer'};
const b={...a,cuit_proveedor:'20000000002',marca:'YPF',proveedor:{cuit:'20000000002',razon_social:'Proveedor Dos'},unidad_medida:'Unidad',stock_actual:'9.00',stock_minimo:'2.00',estado_stock:'disponible'};
const c={...a,codigo:'FILTRO',repuesto_general_id:null,marca:null,stock_actual:'0.00',estado_stock:'sin_stock'};
const respuesta=()=>({success:true,data:[{id:1,nombre:'Aceite de motor',activo:true,variantes:[a,b]},{id:2,nombre:'Pastillas de freno',activo:true,variantes:[]},{id:3,nombre:'Grupo anterior',activo:false,variantes:[]}],sin_clasificar:{id:null,nombre:'Sin clasificar',variantes:[c]}});
const abrir=async(user,nombre='Aceite de motor')=>user.click(await screen.findByRole('button',{name:new RegExp(nombre)}));
const control=(nombre,codigo,cuit)=>within(screen.getByRole('group',{name:'Acciones de '+codigo+' proveedor '+cuit})).getByRole('button',{name:nombre,exact:true});
const elegirAccion=async(user,nombre,codigo,cuit)=>{
 await user.click(control('Más acciones',codigo,cuit));
 await user.click(screen.getByRole('menuitem',{name:nombre,exact:true}));
};
beforeEach(()=>{
 vi.resetAllMocks();localStorage.clear();
 servicio.listarRepuestosGenerales.mockResolvedValue({success:true,data:[{id:1,nombre:'Aceite de motor',activo:true},{id:2,nombre:'Pastillas de freno',activo:true},{id:3,nombre:'Inactivo',activo:false}]});
 servicio.consultarCatalogoAgrupado.mockResolvedValue(respuesta());
 servicio.consultarRepuesto.mockImplementation(async(codigo,cuit)=>({success:true,data:{...(cuit===b.cuit_proveedor?b:a),codigo,cuit_proveedor:cuit,es_fraccionable:true,precio_costo_unidad:'100.00'}}));
 servicio.consultarRecargo.mockResolvedValue({data:{porcentaje_recargo:'0.00'}});
 servicio.consultarHistorialPrecios.mockResolvedValue({data:[]});
 servicio.modificarRepuesto.mockResolvedValue({success:true,mensaje:'Actualizado'});
 servicio.darDeBajaRepuesto.mockResolvedValue({success:true,mensaje:'Baja realizada'});
 servicio.clasificarRepuesto.mockResolvedValue({success:true});
 servicio.crearRepuestoGeneral.mockResolvedValue({success:true,data:{id:4,nombre:'Nuevo',activo:true}});
 servicio.listarRepuestos.mockResolvedValue({data:[{...a,es_fraccionable:true}],resumen:{total:1}});
});
it('inicia agrupado, colapsa y expande con teclado y aria-controls',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);
 const grupo=await screen.findByRole('button',{name:/Aceite de motor/});expect(grupo).toHaveAttribute('aria-expanded','false');expect(grupo).toHaveTextContent('2 variantes');
 expect(screen.queryByRole('table')).not.toBeInTheDocument();grupo.focus();await user.keyboard('{Enter}');
 expect(grupo).toHaveAttribute('aria-expanded','true');expect(document.getElementById(grupo.getAttribute('aria-controls'))).not.toHaveAttribute('hidden');
 const tabla=screen.getByRole('table',{name:'Variantes de Aceite de motor'});expect(tabla).toHaveTextContent('Shell');expect(tabla).toHaveTextContent('Proveedor Dos');expect(tabla).toHaveTextContent('0,75 Litros');expect(tabla).toHaveTextContent('1,25 Litros');expect(tabla).toHaveTextContent('9 Unidad');
 expect(within(tabla).getByText('Reponer')).toHaveClass('text-contenido-alerta-800');expect(within(tabla).getByText('Disponible')).toHaveClass('text-contenido-exito-700');
 await user.keyboard(' ');expect(grupo).toHaveAttribute('aria-expanded','false');expect(screen.queryByRole('table')).not.toBeInTheDocument();
 expect(servicio.listarRepuestos).not.toHaveBeenCalled();
});
it('Sin clasificar es desplegable y conserva el estado sin stock',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await abrir(user,'Sin clasificar');const tabla=screen.getByRole('table',{name:'Variantes de Sin clasificar'});expect(tabla).toHaveTextContent('FILTRO');expect(within(tabla).getByText('Sin stock')).toHaveClass('text-contenido-error-700');expect(tabla).toHaveTextContent('Sin marca');
});
it.each(['Shell','YPF','20000000002','Proveedor Dos','10W40','ACE-1','Aceite de motor'])('busca %s por grupo o campos de variante',async buscar=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 await user.type(screen.getByLabelText('Buscar en el catálogo'),buscar);await user.click(screen.getByRole('button',{name:'Buscar',exact:true}));
 const tabla=screen.getByRole('table',{name:'Variantes de Aceite de motor'});expect(tabla).toBeVisible();
 if(['Shell','YPF','20000000002','Proveedor Dos'].includes(buscar)) expect(within(tabla).getAllByRole('row')).toHaveLength(2);
 expect(screen.getByRole('status')).toHaveTextContent(buscar);expect(screen.queryByRole('button',{name:/Pastillas de freno/})).not.toBeInTheDocument();
 await user.click(screen.getByRole('button',{name:'Limpiar filtros'}));expect(screen.queryByRole('status')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:/Pastillas de freno/})).toBeInTheDocument();
});
it('filtra por estado sin alterar cantidades y permite contraer con filtros activos',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 await user.selectOptions(screen.getByLabelText('Estado de stock'),'sin_stock');
 expect(screen.queryByRole('button',{name:/Aceite de motor/})).not.toBeInTheDocument();expect(screen.getByRole('table')).toHaveTextContent('FILTRO');
 const grupo=screen.getByRole('button',{name:/Sin clasificar/});await user.click(grupo);expect(grupo).toHaveAttribute('aria-expanded','false');
 await user.selectOptions(screen.getByLabelText('Estado de stock'),'reponer');expect(screen.getAllByRole('table')).toHaveLength(2);
 expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(1);
});
it('clasifica con ambas claves, normaliza marca y recarga',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await abrir(user);
 await elegirAccion(user,'Grupo y marca','ACE-1','20000000002');
 expect(screen.getByLabelText('Marca')).toHaveValue('YPF');
 const selector=screen.getByLabelText('Repuesto general');expect(within(selector).queryByRole('option',{name:/Grupo anterior/})).not.toBeInTheDocument();
 await user.selectOptions(selector,'2');await user.clear(screen.getByLabelText('Marca'));await user.type(screen.getByLabelText('Marca'),' Bosch ');
 await user.click(screen.getByRole('button',{name:'Guardar clasificación'}));
 await waitFor(()=>expect(servicio.clasificarRepuesto).toHaveBeenCalledWith('ACE-1','20000000002',{repuesto_general_id:2,marca:'Bosch'}));
 await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));expect(servicio.modificarRepuesto).not.toHaveBeenCalled();
});
it('desclasifica y borra marca explicitamente con null',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await abrir(user);await elegirAccion(user,'Grupo y marca','ACE-1','20000000001');
 await user.selectOptions(screen.getByLabelText('Repuesto general'),'');await user.clear(screen.getByLabelText('Marca'));await user.click(screen.getByRole('button',{name:'Guardar clasificación'}));
 await waitFor(()=>expect(servicio.clasificarRepuesto).toHaveBeenCalledWith('ACE-1','20000000001',{repuesto_general_id:null,marca:null}));
});
it('error de clasificacion conserva el formulario para corregirlo',async()=>{
 const user=userEvent.setup();servicio.clasificarRepuesto.mockRejectedValue({response:{data:{mensaje:'Grupo inactivo'}}});render(<RepuestosInsumos/>);await abrir(user);
 await elegirAccion(user,'Grupo y marca','ACE-1','20000000001');await user.click(screen.getByRole('button',{name:'Guardar clasificación'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Grupo inactivo');expect(screen.getByLabelText('Marca')).toHaveValue('Shell');
});
it('crea grupo, evita doble envio y muestra grupos vacios',async()=>{
 const user=userEvent.setup();let resolver;servicio.crearRepuestoGeneral.mockImplementation(()=>new Promise(resolve=>{resolver=resolve;}));render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 await user.click(screen.getByRole('button',{name:'Agregar',exact:true}));await user.type(screen.getByLabelText('Nombre del repuesto'),' Nuevo ');await user.dblClick(screen.getByRole('button',{name:'Guardar',exact:true}));expect(servicio.crearRepuestoGeneral).toHaveBeenCalledTimes(1);expect(servicio.crearRepuestoGeneral).toHaveBeenCalledWith({nombre:'Nuevo'});
 const datos=respuesta();datos.data.push({id:4,nombre:'Nuevo',activo:true,variantes:[]});servicio.consultarCatalogoAgrupado.mockResolvedValue(datos);await act(async()=>resolver({success:true}));
 await abrir(user,'Nuevo');const panel=document.getElementById(screen.getByRole('button',{name:/Nuevo \(0 variantes\)/}).getAttribute('aria-controls'));expect(within(panel).getByText('Sin variantes activas.')).toBeVisible();
});
it('recupera errores de carga mediante actualizar y conserva acceso al plano',async()=>{
 const user=userEvent.setup();servicio.consultarCatalogoAgrupado.mockRejectedValueOnce({response:{data:{mensaje:'Sin conexion'}}});render(<RepuestosInsumos/>);expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexion');
 await user.click(screen.getByRole('button',{name:'Actualizar catálogo'}));await screen.findByRole('button',{name:/Aceite de motor/});
 await user.click(screen.getByRole('button',{name:'Vista detallada'}));expect(await screen.findByRole('table')).toHaveTextContent('ACE-1');expect(servicio.listarRepuestos).toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Vista agrupada'}));expect(await screen.findByRole('button',{name:/Aceite de motor/})).toBeInTheDocument();
});
it('edicion consulta detalle completo y conserva fraccionabilidad',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await abrir(user);await elegirAccion(user,'Modificar repuesto','ACE-1','20000000002');
 const dialogo=await screen.findByRole('dialog');expect(within(dialogo).getByLabelText(/Es fraccionable/)).toBeChecked();
 await user.click(within(dialogo).getByRole('button',{name:'Guardar cambios'}));await waitFor(()=>expect(servicio.modificarRepuesto).toHaveBeenCalledWith('ACE-1','20000000002',expect.objectContaining({es_fraccionable:true})));
 await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));
});
it('baja logica conserva proveedor y refresca el agrupado',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await abrir(user);await user.click(control('Dar de baja','ACE-1','20000000002'));
 await user.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Si, dar de baja'.replace('Si','Sí')}));
 await waitFor(()=>expect(servicio.darDeBajaRepuesto).toHaveBeenCalledWith('ACE-1','20000000002'));await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));
});
it('ingreso usa modal existente, UUID y clave completa; recarga al confirmar',async()=>{
 const user=userEvent.setup();servicio.registrarIngresoStock.mockResolvedValue({success:true,mensaje:'Ingreso registrado.',data:{stock_resultante:'12.00'}});render(<RepuestosInsumos/>);await abrir(user);
 await user.click(control('Ingresar stock','ACE-1','20000000002'));await user.type(await screen.findByLabelText('Cantidad a ingresar *'),'3');await user.click(screen.getByRole('button',{name:'Previsualizar ingreso'}));expect(servicio.registrarIngresoStock).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Confirmar ingreso'}));await waitFor(()=>expect(servicio.registrarIngresoStock).toHaveBeenCalledWith('ACE-1','20000000002',expect.objectContaining({cantidad:3,confirmado:true,solicitud_id:expect.any(String)})));
 await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));expect(servicio.modificarRepuesto).not.toHaveBeenCalled();
});
it('precios usa modal existente y actualiza el agrupado solo tras confirmar',async()=>{
 const user=userEvent.setup();servicio.actualizarPreciosRepuesto.mockResolvedValue({success:true,mensaje:'Precios actualizados.',data:{...b,precio_venta_unidad:'210.00'}});render(<RepuestosInsumos/>);await abrir(user);
 await user.click(control('Actualizar precios','ACE-1','20000000002'));const venta=await screen.findByLabelText('Nuevo precio de venta ($) *');await user.clear(venta);await user.type(venta,'210');await user.click(screen.getByRole('button',{name:'Guardar cambios'}));expect(servicio.actualizarPreciosRepuesto).not.toHaveBeenCalled();
 const datos=respuesta();datos.data[0].variantes[1]={...b,precio_venta_unidad:'210.00'};servicio.consultarCatalogoAgrupado.mockResolvedValue(datos);
 await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 await waitFor(()=>expect(screen.getByRole('table',{name:'Variantes de Aceite de motor'})).toHaveTextContent('210,00'));
 expect(servicio.actualizarPreciosRepuesto).toHaveBeenCalledWith('ACE-1','20000000002',expect.any(Object));
});

it('al reabrir un ingreso pendiente conserva el UUID y no prepara otro aumento',async()=>{
 const user=userEvent.setup();servicio.registrarIngresoStock.mockRejectedValueOnce(new Error('Respuesta perdida'));
 servicio.registrarIngresoStock.mockResolvedValueOnce({success:true,mensaje:'Ingreso registrado.',data:{stock_resultante:'12.00'}});
 render(<RepuestosInsumos/>);await abrir(user);await user.click(control('Ingresar stock','ACE-1','20000000002'));
 await user.type(await screen.findByLabelText('Cantidad a ingresar *'),'3');await user.click(screen.getByRole('button',{name:'Previsualizar ingreso'}));await user.click(screen.getByRole('button',{name:'Confirmar ingreso'}));
 await screen.findByRole('button',{name:'Reintentar misma solicitud'});const primera=servicio.registrarIngresoStock.mock.calls[0][2];
 await user.click(screen.getByRole('button',{name:'Cerrar ingreso de stock'}));await user.click(control('Ingresar stock','ACE-1','20000000002'));
 await user.click(await screen.findByRole('button',{name:'Reintentar misma solicitud'}));
 await waitFor(()=>expect(servicio.registrarIngresoStock).toHaveBeenCalledTimes(2));expect(servicio.registrarIngresoStock.mock.calls[1]).toEqual(['ACE-1','20000000002',primera]);
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
it('no reemplaza una recarga reciente con una respuesta anterior',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 let resolverAnterior;servicio.consultarCatalogoAgrupado.mockImplementationOnce(()=>new Promise(resolve=>{resolverAnterior=resolve;}));
 await user.click(screen.getByRole('button',{name:'Actualizar catálogo'}));
 const datos=respuesta();datos.data.push({id:4,nombre:'Nuevo',activo:true,variantes:[]});servicio.consultarCatalogoAgrupado.mockResolvedValue(datos);
 await user.click(screen.getByRole('button',{name:'Agregar',exact:true}));await user.type(screen.getByLabelText('Nombre del repuesto'),'Nuevo');await user.click(screen.getByRole('button',{name:'Guardar',exact:true}));await screen.findByRole('button',{name:/Nuevo \(0 variantes\)/});
 await act(async()=>resolverAnterior(respuesta()));expect(screen.getByRole('button',{name:/Nuevo \(0 variantes\)/})).toBeInTheDocument();
});
it('informa errores de alta sin crear grupos ficticios',async()=>{
 const user=userEvent.setup();servicio.crearRepuestoGeneral.mockRejectedValue({response:{data:{mensaje:'No se pudo crear el grupo'}}});render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 await user.click(screen.getByRole('button',{name:'Agregar',exact:true}));await user.type(screen.getByLabelText('Nombre del repuesto'),'Nuevo');await user.click(screen.getByRole('button',{name:'Guardar',exact:true}));expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo crear el grupo');expect(screen.getByLabelText('Nombre del repuesto')).toHaveValue('Nuevo');expect(screen.queryByRole('button',{name:/Nuevo \(0 variantes\)/})).not.toBeInTheDocument();
});

it('Agregar abre un modal compacto con foco inicial y Cancelar lo devuelve al boton',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 expect(screen.queryByLabelText('Nombre del repuesto')).not.toBeInTheDocument();
 expect(screen.queryByText(/Consulta rápida/)).not.toBeInTheDocument();
 const agregar=screen.getByRole('button',{name:'Agregar',exact:true});await user.click(agregar);
 const dialogo=screen.getByRole('dialog',{name:'Agregar repuesto general'});const nombre=within(dialogo).getByLabelText('Nombre del repuesto');
 expect(nombre).toHaveFocus();expect(nombre).toBeRequired();expect(nombre).toHaveAttribute('maxlength','255');
 expect(within(dialogo).getByRole('button',{name:'Guardar',exact:true})).toBeInTheDocument();
 await user.type(nombre,'Sin guardar');await user.click(within(dialogo).getByRole('button',{name:'Cancelar',exact:true}));
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(agregar).toHaveFocus();expect(servicio.crearRepuestoGeneral).not.toHaveBeenCalled();
});
it('el modal cierra con Escape y mantiene Tab y Shift+Tab dentro',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 const agregar=screen.getByRole('button',{name:'Agregar',exact:true});await user.click(agregar);
 const nombre=screen.getByLabelText('Nombre del repuesto');const guardar=screen.getByRole('button',{name:'Guardar',exact:true});
 await user.tab({shift:true});expect(guardar).toHaveFocus();await user.tab();expect(nombre).toHaveFocus();
 await user.tab();expect(screen.getByRole('button',{name:'Cancelar',exact:true})).toHaveFocus();await user.tab();expect(guardar).toHaveFocus();await user.tab();expect(nombre).toHaveFocus();
 await user.keyboard('{Escape}');expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(agregar).toHaveFocus();expect(servicio.crearRepuestoGeneral).not.toHaveBeenCalled();
});
it('Guardar cierra el modal tras crear y restaura el foco mientras recarga',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});const agregar=screen.getByRole('button',{name:'Agregar',exact:true});await user.click(agregar);
 await user.type(screen.getByLabelText('Nombre del repuesto'),'Filtro');await user.click(screen.getByRole('button',{name:'Guardar',exact:true}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());expect(agregar).toHaveFocus();expect(servicio.crearRepuestoGeneral).toHaveBeenCalledWith({nombre:'Filtro'});
 await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));
});
it('rechaza nombres compuestos solo por espacios sin cerrar el modal',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});await user.click(screen.getByRole('button',{name:'Agregar',exact:true}));
 await user.type(screen.getByLabelText('Nombre del repuesto'),'   ');await user.click(screen.getByRole('button',{name:'Guardar',exact:true}));
 expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('El nombre es obligatorio.');expect(servicio.crearRepuestoGeneral).not.toHaveBeenCalled();
});

it.each([
 ['agotadas', [a,{...b,estado_stock:'sin_stock'}], 'Sin stock'],
 ['reposicion',[a,b],'Reponer'],
 ['disponibles',[{...a,estado_stock:'disponible'},b],'Disponible'],
 ['vacio',[],'Sin artículos'],
])('grupo %s conserva el estado sin desplegar ni mostrar conteo de problemas',async(_caso,variantes,estado)=>{
 const datos=respuesta();datos.data[0].variantes=variantes;servicio.consultarCatalogoAgrupado.mockResolvedValue(datos);render(<RepuestosInsumos/>);
 const grupo=await screen.findByRole('button',{name:/Aceite de motor/});expect(grupo).toHaveAttribute('aria-expanded','false');expect(within(grupo).getByText(estado)).toBeVisible();
 expect(grupo).not.toHaveTextContent('con problemas de stock');
 expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
it('el estado general conserva faltantes aunque el filtro muestre solo disponibles',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});await user.selectOptions(screen.getByLabelText('Estado de stock'),'disponible');
 const grupo=screen.getByRole('button',{name:/Aceite de motor/});expect(within(grupo).getByText('Reponer')).toBeVisible();expect(grupo).toHaveTextContent('(1 variante)');expect(grupo).not.toHaveTextContent('con problemas de stock');
 const tabla=screen.getByRole('table',{name:'Variantes de Aceite de motor'});expect(within(tabla).getByText('Disponible')).toBeInTheDocument();expect(within(tabla).queryByText('Reponer')).not.toBeInTheDocument();
});
const abrirAlta=async user=>{
 await user.click(screen.getByRole('button',{name:'Registrar repuesto o insumo',exact:true}));
 await waitFor(()=>expect(screen.getByLabelText('Repuesto general')).not.toBeDisabled());
 return screen.getByLabelText('Código *').closest('form');
};
const completarAlta=async(user,form)=>{
 await user.type(within(form).getByLabelText('Código *'),'NUEVO');await user.type(within(form).getByLabelText('CUIT proveedor *'),'20000000001');
 await user.selectOptions(within(form).getByLabelText('Unidad de medida *'),'Unidad');
 await user.type(within(form).getByLabelText('Stock actual *'),'0');await user.type(within(form).getByLabelText('Stock mínimo *'),'0');
 await user.type(within(form).getByLabelText('Precio costo unitario ($) *'),'10');await user.type(within(form).getByLabelText('Precio venta unitario ($) *'),'15');
};
it('alta inicia numeros vacios y placeholders; los campos obligatorios no se envian vacios',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);const form=await abrirAlta(user);
 const numeros=within(form).getAllByRole('spinbutton');expect(numeros).toHaveLength(4);for(const campo of numeros){expect(campo).toHaveValue(null);expect(campo).toBeRequired();expect(campo.getAttribute('placeholder')).toMatch(/^Ej:/);}
 expect(within(form).getByLabelText('Repuesto general')).toHaveValue('');expect(within(form).queryByRole('option',{name:'Inactivo'})).not.toBeInTheDocument();
 await user.click(within(form).getByRole('button',{name:'Registrar repuesto o insumo'}));expect(servicio.registrarRepuesto).not.toHaveBeenCalled();
});
it.each([true,false])('alta atomica con clasificacion=%s admite ceros explicitos y recarga catalogo',async clasificado=>{
 const user=userEvent.setup();servicio.registrarRepuesto.mockResolvedValue({success:true,mensaje:'Registrado'});render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 const form=await abrirAlta(user);await completarAlta(user,form);
 if(clasificado){await user.selectOptions(within(form).getByLabelText('Repuesto general'),'1');await user.type(within(form).getByLabelText('Marca'),' Bosch ');}
 await user.click(within(form).getByRole('button',{name:'Registrar repuesto o insumo'}));
 await waitFor(()=>expect(servicio.registrarRepuesto).toHaveBeenCalledWith(expect.objectContaining({codigo:'NUEVO',cuit_proveedor:'20000000001',stock_actual:0,stock_minimo:0,precio_costo_unidad:10,precio_venta_unidad:15,repuesto_general_id:clasificado?1:null,marca:clasificado?'Bosch':null})));
 expect(servicio.clasificarRepuesto).not.toHaveBeenCalled();await waitFor(()=>expect(servicio.consultarCatalogoAgrupado).toHaveBeenCalledTimes(2));
});
it('rechazo de grupo en alta conserva datos y no inicia una clasificacion separada',async()=>{
 const user=userEvent.setup();servicio.registrarRepuesto.mockRejectedValue({response:{data:{mensaje:'El grupo no existe o esta inactivo.'}}});render(<RepuestosInsumos/>);const form=await abrirAlta(user);await completarAlta(user,form);await user.selectOptions(within(form).getByLabelText('Repuesto general'),'1');
 await user.click(within(form).getByRole('button',{name:'Registrar repuesto o insumo'}));expect(await screen.findByRole('alert')).toHaveTextContent('inactivo');expect(within(form).getByLabelText('Código *')).toHaveValue('NUEVO');expect(servicio.clasificarRepuesto).not.toHaveBeenCalled();
});

it('una entrega de formulario con campos vacios tampoco los convierte a cero',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);const form=await abrirAlta(user);fireEvent.submit(form);
 expect(await screen.findByRole('alert')).toHaveTextContent('campos obligatorios de stock y precios');expect(servicio.registrarRepuesto).not.toHaveBeenCalled();
});
it('editar conserva los valores reales guardados, incluido un stock minimo cero',async()=>{
 const user=userEvent.setup();servicio.consultarRepuesto.mockResolvedValue({data:{...a,es_fraccionable:true,stock_minimo:'0.00'}});render(<RepuestosInsumos/>);await abrir(user);await elegirAccion(user,'Modificar repuesto','ACE-1','20000000001');
 const dialogo=await screen.findByRole('dialog');expect(within(dialogo).getByLabelText('Stock mínimo *')).toHaveValue(0);expect(within(dialogo).getByLabelText('Stock actual (solo lectura)')).toHaveValue('0.75');
});

it('cabeceras muestran cantidad junto al nombre con singular, plural y cero, sin texto adicional',async()=>{
 render(<RepuestosInsumos/>);
 const aceite=await screen.findByRole('button',{name:/Aceite de motor/});
 expect(aceite).toHaveTextContent('Aceite de motor (2 variantes)');
 expect(within(aceite).getByText('(2 variantes)')).toHaveClass('text-sm','text-contenido-secundario','font-normal');
 expect(within(aceite).getByText('Reponer')).toHaveClass('ml-auto','shrink-0');
 const sinClasificar=screen.getByRole('button',{name:/Sin clasificar/});
 expect(sinClasificar).toHaveTextContent('Sin clasificar (1 variante)');
 expect(within(sinClasificar).getByText('Sin stock')).toHaveClass('ml-auto','shrink-0');
 expect(screen.getByRole('button',{name:/Pastillas de freno/})).toHaveTextContent('Pastillas de freno (0 variantes)');
 expect(screen.queryByText(/con problemas de stock/)).not.toBeInTheDocument();
});

it('selector segmentado muestra la vista activa, permite teclado y conserva su ubicacion',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos/>);await screen.findByRole('button',{name:/Aceite de motor/});
 const selector=screen.getByRole('group',{name:'Vista del catálogo'});
 const agrupada=within(selector).getByRole('button',{name:'Vista agrupada'}),detallada=within(selector).getByRole('button',{name:'Vista detallada'});
 expect(within(selector).getAllByRole('button')).toHaveLength(2);expect(selector).toHaveClass('inline-flex','w-full','sm:w-auto');
 expect(agrupada).toHaveAttribute('aria-pressed','true');expect(agrupada).toHaveClass('bg-superficie','border-borde-destacado','text-contenido-titulo','font-semibold');
 expect(detallada).toHaveAttribute('aria-pressed','false');expect(detallada).toHaveClass('bg-superficie-suave','text-contenido-apoyo');
 const resumen=screen.getByRole('region',{name:'Resumen de stock'});expect(selector.compareDocumentPosition(resumen)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 detallada.focus();await user.keyboard('{Enter}');await screen.findByRole('table');
 expect(detallada).toHaveAttribute('aria-pressed','true');expect(detallada).toHaveClass('bg-superficie','border-borde-destacado','text-contenido-titulo','font-semibold');
 expect(agrupada).toHaveAttribute('aria-pressed','false');expect(agrupada).toHaveClass('bg-superficie-suave','text-contenido-apoyo');
 await user.click(agrupada);await screen.findByRole('button',{name:/Aceite de motor/});expect(agrupada).toHaveAttribute('aria-pressed','true');expect(detallada).toHaveAttribute('aria-pressed','false');
});
