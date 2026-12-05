import {beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PreciosRepuesto from './PreciosRepuesto';
import * as api from '../services/repuestoService';
vi.mock('../services/repuestoService',()=>({consultarRepuesto:vi.fn(),consultarRecargo:vi.fn(),consultarHistorialPrecios:vi.fn(),actualizarPreciosRepuesto:vi.fn(),guardarRecargo:vi.fn(),sugerirPrecio:vi.fn()}));
const repuesto={codigo:'REP-1',cuit_proveedor:'20123456789',precio_costo_unidad:'100.00',precio_venta_unidad:'150.00',fecha_actualizacion_precios:null};
let onClose,onSaved;
beforeEach(()=>{
 vi.resetAllMocks();onClose=vi.fn();onSaved=vi.fn();
 api.consultarRepuesto.mockResolvedValue({data:repuesto});api.consultarRecargo.mockResolvedValue({data:{porcentaje_recargo:'30.00'}});api.consultarHistorialPrecios.mockResolvedValue({data:[]});
 api.sugerirPrecio.mockResolvedValue({data:{porcentaje_recargo:30,precio_venta_sugerido:130}});
 api.actualizarPreciosRepuesto.mockResolvedValue({data:repuesto,mensaje:'Precios actualizados.'});api.guardarRecargo.mockResolvedValue({data:{porcentaje_recargo:'20.00'},mensaje:'Recargo guardado.'});
});
const abrir=async()=>{
 render(<PreciosRepuesto repuesto={repuesto} onClose={onClose} onSaved={onSaved}/>);await screen.findByLabelText('Nuevo costo ($) *');return userEvent.setup();
};
const cambiar=async(user,label,value)=>{const campo=screen.getByLabelText(label);await user.clear(campo);if(value!=='')await user.type(campo,value);};
const costo='Nuevo costo ($) *',venta='Nuevo precio de venta ($) *';
const guardar=()=>screen.getByRole('button',{name:'Guardar cambios',exact:true});
const avanzada=async user=>user.click(screen.getByText('Configuración avanzada'));

it('muestra resumen y solo dos campos visibles, con avanzada e historial cerrados',async()=>{
 await abrir();expect(screen.getByLabelText(costo)).toHaveValue(100);expect(screen.getByLabelText(venta)).toHaveValue(150);expect(screen.getByLabelText(costo)).toBeVisible();expect(screen.getByLabelText(venta)).toBeVisible();expect(screen.getByLabelText('Recargo del taller (%)')).not.toBeVisible();
 const resumen=screen.getByLabelText('Precios actuales');expect(resumen).toHaveTextContent(/100,00/);expect(resumen).toHaveTextContent(/150,00/);
 expect(screen.getByText('Configuración avanzada').closest('details')).not.toHaveAttribute('open');expect(screen.getByText('Historial de precios').closest('details')).not.toHaveAttribute('open');
 expect(guardar()).toBeDisabled();expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();expect(api.guardarRecargo).not.toHaveBeenCalled();expect(api.consultarHistorialPrecios).toHaveBeenCalledWith('REP-1','20123456789');
});
it('cambiar costo no calcula ni modifica la venta automaticamente',async()=>{
 const user=await abrir();await cambiar(user,costo,'120');expect(screen.getByLabelText(venta)).toHaveValue(150);expect(guardar()).toBeEnabled();expect(api.sugerirPrecio).not.toHaveBeenCalled();expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
});
it('Aplicar sugerido usa el costo nuevo y el recargo guardado del servidor, sin persistir',async()=>{
 const user=await abrir();api.sugerirPrecio.mockResolvedValue({data:{porcentaje_recargo:30,precio_venta_sugerido:156}});await cambiar(user,costo,'120');await user.click(screen.getByRole('button',{name:'Aplicar sugerido'}));
 expect(api.sugerirPrecio).toHaveBeenCalledExactlyOnceWith({precio_costo_unidad:120});expect(screen.getByLabelText(venta)).toHaveValue(156);expect(screen.getByRole('status')).toHaveTextContent('Sugerido aplicado');expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();expect(api.guardarRecargo).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Cancelar',exact:true}));expect(onClose).toHaveBeenCalled();
});
it('un recargo editado sin guardar no se usa en el sugerido ni se guarda con precios',async()=>{
 const user=await abrir();await avanzada(user);await cambiar(user,'Recargo del taller (%)','20');await user.click(screen.getByRole('button',{name:'Aplicar sugerido'}));
 expect(api.sugerirPrecio).toHaveBeenCalledWith({precio_costo_unidad:100});expect(screen.getByLabelText(venta)).toHaveValue(130);
 await user.click(guardar());await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));await waitFor(()=>expect(onSaved).toHaveBeenCalled());expect(api.guardarRecargo).not.toHaveBeenCalled();
 expect(api.actualizarPreciosRepuesto.mock.calls[0][2]).not.toHaveProperty('porcentaje_recargo');
});
it('respeta el importe sugerido por el servidor sin aplicar otro redondeo',async()=>{
 const user=await abrir();api.sugerirPrecio.mockResolvedValue({data:{porcentaje_recargo:10,precio_venta_sugerido:110.55}});await cambiar(user,costo,'100.50');await user.click(screen.getByRole('button',{name:'Aplicar sugerido'}));expect(screen.getByLabelText(venta)).toHaveValue(110.55);
});
it('rechaza sugeridos fuera de rango y conserva la venta escrita',async()=>{
 const user=await abrir();api.sugerirPrecio.mockResolvedValue({data:{porcentaje_recargo:999999.99,precio_venta_sugerido:100000000}});await user.click(screen.getByRole('button',{name:'Aplicar sugerido'}));expect(await screen.findByRole('alert')).toHaveTextContent('supera el importe');expect(screen.getByLabelText(venta)).toHaveValue(150);expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
});
it('error de sugerencia no modifica venta ni recargo',async()=>{
 const user=await abrir();api.sugerirPrecio.mockRejectedValue({response:{data:{mensaje:'No se pudo calcular el sugerido'}}});await user.click(screen.getByRole('button',{name:'Aplicar sugerido'}));expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo calcular');expect(screen.getByLabelText(venta)).toHaveValue(150);expect(api.guardarRecargo).not.toHaveBeenCalled();
});
it('Guardar cambios muestra confirmacion breve de ambos precios antes de enviar',async()=>{
 const user=await abrir();await cambiar(user,costo,'110');await cambiar(user,venta,'170');await user.click(guardar());
 const revision=screen.getByRole('region',{name:'Confirmación de cambios'});expect(within(revision).getByText(/Costo:/)).toHaveTextContent(/100,00.*110,00/);expect(within(revision).getByText(/Venta:/)).toHaveTextContent(/150,00.*170,00/);expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));await waitFor(()=>expect(onSaved).toHaveBeenCalled());
 expect(api.actualizarPreciosRepuesto).toHaveBeenCalledExactlyOnceWith('REP-1','20123456789',{precio_costo_unidad:110,precio_venta_unidad:170,confirmado:true,precios_anteriores:{precio_costo_unidad:100,precio_venta_unidad:150}});expect(api.guardarRecargo).not.toHaveBeenCalled();
 expect(screen.getByRole('status')).toHaveTextContent('Precios actualizados.');
});
it('permite volver de la confirmacion sin perder la edicion y cancelar sin escrituras',async()=>{
 const user=await abrir();await cambiar(user,venta,'170');await user.click(guardar());await user.click(screen.getByRole('button',{name:'Volver sin guardar'}));expect(screen.getByLabelText(venta)).toHaveValue(170);await user.click(screen.getByRole('button',{name:'Cancelar',exact:true}));expect(onClose).toHaveBeenCalled();expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
});
it('actualiza solamente el costo manteniendo la venta manual',async()=>{
 const user=await abrir();await cambiar(user,costo,'120');await user.click(guardar());await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));await waitFor(()=>expect(api.actualizarPreciosRepuesto).toHaveBeenCalledWith('REP-1','20123456789',expect.objectContaining({precio_costo_unidad:120,precio_venta_unidad:150})));
});
it.each([[costo,'0'],[costo,'-1'],[costo,'100000000'],[costo,'100.001'],[costo,''],[venta,'0'],[venta,'90'],[venta,'150.001'],[venta,'']])('bloquea valores invalidos en %s: %s',async(label,value)=>{
 const user=await abrir();await cambiar(user,label,value);expect(guardar()).toBeDisabled();expect(screen.getByRole('alert')).toBeVisible();await user.click(guardar());expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
});
it('no permite cambios equivalentes ni enviar el formulario sin cambios',async()=>{
 const user=await abrir();expect(guardar()).toBeDisabled();await cambiar(user,costo,'100.0');expect(guardar()).toBeDisabled();fireEvent.submit(guardar().closest('form'));expect(screen.getByRole('alert')).toHaveTextContent('No hay cambios');expect(screen.queryByRole('region',{name:'Confirmación de cambios'})).not.toBeInTheDocument();expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();
});
it('confirmacion concurrente mantiene los precios anteriores y muestra el conflicto',async()=>{
 api.actualizarPreciosRepuesto.mockRejectedValue({response:{status:409,data:{mensaje:'Los precios cambiaron durante la edición. Cierre y vuelva a abrir la actualización.'}}});
 const user=await abrir();await cambiar(user,venta,'170');await user.click(guardar());await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Los precios cambiaron');expect(onSaved).not.toHaveBeenCalled();expect(screen.getByRole('region',{name:'Confirmación de cambios'})).toBeVisible();expect(api.actualizarPreciosRepuesto.mock.calls[0][2].precios_anteriores).toEqual({precio_costo_unidad:100,precio_venta_unidad:150});
});
it('evita dos actualizaciones al confirmar repetidamente',async()=>{
 let resolver;api.actualizarPreciosRepuesto.mockImplementation(()=>new Promise(resolve=>{resolver=resolve;}));const user=await abrir();await cambiar(user,venta,'170');await user.click(guardar());await user.dblClick(screen.getByRole('button',{name:'Confirmar y guardar'}));expect(api.actualizarPreciosRepuesto).toHaveBeenCalledTimes(1);await act(async()=>resolver({data:{...repuesto,precio_venta_unidad:'170.00'},mensaje:'Precios actualizados.'}));expect(onSaved).toHaveBeenCalledTimes(1);
});
it('recargo avanzado conserva su confirmacion independiente sin actualizar precios',async()=>{
 const user=await abrir();await avanzada(user);await cambiar(user,'Recargo del taller (%)','20');await user.click(screen.getByRole('button',{name:'Guardar recargo del taller'}));expect(api.guardarRecargo).not.toHaveBeenCalled();expect(screen.getByRole('region',{name:'Confirmación de cambios'})).toHaveTextContent('30.00 % → 20 %');
 await user.click(screen.getByRole('button',{name:'Confirmar y guardar'}));await waitFor(()=>expect(api.guardarRecargo).toHaveBeenCalledWith({porcentaje_recargo:20,confirmado:true}));expect(api.actualizarPreciosRepuesto).not.toHaveBeenCalled();expect(screen.getByLabelText(venta)).toHaveValue(150);expect(await screen.findByText('Recargo guardado.')).toBeVisible();
});
it('avanzada valida recargo y no guarda al cancelar su confirmacion',async()=>{
 const user=await abrir();await avanzada(user);await cambiar(user,'Recargo del taller (%)','-1');await user.click(screen.getByRole('button',{name:'Guardar recargo del taller'}));expect(screen.getByRole('alert')).toHaveTextContent('El recargo debe estar');expect(api.guardarRecargo).not.toHaveBeenCalled();await cambiar(user,'Recargo del taller (%)','20');await user.click(screen.getByRole('button',{name:'Guardar recargo del taller'}));await user.click(screen.getByRole('button',{name:'Volver sin guardar'}));expect(api.guardarRecargo).not.toHaveBeenCalled();
});
it('historial cerrado se puede expandir para consultar fechas y ambos precios',async()=>{
 api.consultarHistorialPrecios.mockResolvedValue({data:[{id:7,costo_anterior:'90.00',costo_nuevo:'100.00',venta_anterior:'140.00',venta_nueva:'150.00',fecha_actualizacion:'2026-10-26T15:00:00Z'}]});const user=await abrir();expect(screen.getByRole('table')).not.toBeVisible();await user.click(screen.getByText('Historial de precios'));const tabla=screen.getByRole('table');expect(tabla).toHaveTextContent(/90,00.*100,00/);expect(tabla).toHaveTextContent(/140,00.*150,00/);expect(tabla).toHaveTextContent('2026');
});
it('historial vacio muestra un mensaje al desplegar',async()=>{
 const user=await abrir();await user.click(screen.getByText('Historial de precios'));expect(screen.getByText('Sin actualizaciones de precios registradas.')).toBeVisible();
});
it('bloquea edicion si falla la carga y permite cerrar',async()=>{
 api.consultarRecargo.mockRejectedValue(new Error('offline'));render(<PreciosRepuesto repuesto={repuesto} onClose={onClose} onSaved={onSaved}/>);expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo completar');expect(screen.queryByRole('button',{name:'Guardar cambios'})).not.toBeInTheDocument();await userEvent.click(screen.getByRole('button',{name:'Cerrar precios'}));expect(onClose).toHaveBeenCalled();
});
