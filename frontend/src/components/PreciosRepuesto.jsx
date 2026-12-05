import { useEffect, useState } from 'react';
import Campo from './CampoRepuesto';
import { consultarRepuesto, consultarRecargo, consultarHistorialPrecios, actualizarPreciosRepuesto, guardarRecargo, sugerirPrecio } from '../services/repuestoService';

const dinero = v => Number(v).toLocaleString('es-AR', { style:'currency', currency:'ARS' });
const fecha = v => v ? new Date(v).toLocaleString('es-AR') : 'Sin actualizaciones registradas';
const decimal = (v, max=99999999.99, cero=false) => /^\d+(\.\d{1,2})?$/.test(String(v)) && Number.isFinite(Number(v)) && (cero?Number(v)>=0:Number(v)>0) && Number(v)<=max;
const errorTexto = e => e?.response?.data?.errores?.join(' ') || e?.response?.data?.mensaje || 'No se pudo completar la operación. Intentá nuevamente.';
const boton = 'btn btn-primary';
const secundario = 'btn btn-secondary';

export default function PreciosRepuesto({ repuesto, onClose, onSaved }) {
  const [actual,setActual] = useState(null);
  const [costo,setCosto] = useState('');
  const [venta,setVenta] = useState('');
  const [recargo,setRecargo] = useState('');
  const [recargoGuardado,setRecargoGuardado] = useState('');
  const [historial,setHistorial] = useState([]);
  const [cargando,setCargando] = useState(true);
  const [ocupado,setOcupado] = useState(false);
  const [error,setError] = useState('');
  const [mensaje,setMensaje] = useState('');
  const [revision,setRevision] = useState(null);

  useEffect(()=>{
    let vigente=true;
    Promise.all([consultarRepuesto(repuesto.codigo,repuesto.cuit_proveedor),consultarRecargo(),consultarHistorialPrecios(repuesto.codigo,repuesto.cuit_proveedor)])
      .then(([r,c,h])=>{
        if(!vigente)return;
        setActual(r.data);setCosto(String(r.data.precio_costo_unidad));setVenta(String(r.data.precio_venta_unidad));
        setRecargo(String(c.data.porcentaje_recargo));setRecargoGuardado(String(c.data.porcentaje_recargo));setHistorial(h.data);
      }).catch(e=>{if(vigente)setError(errorTexto(e));})
      .finally(()=>{if(vigente)setCargando(false);});
    return ()=>{vigente=false;};
  },[repuesto.codigo,repuesto.cuit_proveedor]);

  const errorPrecios = !decimal(costo)||!decimal(venta)
    ? 'Los precios deben ser mayores que cero, tener hasta dos decimales y no superar 99999999.99.'
    : Number(venta)<Number(costo) ? 'El precio de venta no puede ser inferior al costo.' : '';
  const hayCambios = actual && (Number(costo)!==Number(actual.precio_costo_unidad)||Number(venta)!==Number(actual.precio_venta_unidad));
  const limpiarMensajes = ()=>{setError('');setMensaje('');};
  const revisar = event => {
    event.preventDefault();if(ocupado)return;limpiarMensajes();
    if(errorPrecios)return setError(errorPrecios);
    if(!hayCambios)return setError('No hay cambios en los precios para guardar.');
    setRevision('precios');
  };
  const aplicarSugerido = async () => {
    if(ocupado)return;limpiarMensajes();
    if(!decimal(costo))return setError('Revisá el costo: debe ser positivo, con hasta dos decimales y dentro del rango permitido.');
    setOcupado(true);
    try {
      // El servidor consulta el recargo persistido y aplica su redondeo habitual.
      const r=await sugerirPrecio({precio_costo_unidad:Number(costo)});
      if(!decimal(r.data.precio_venta_sugerido))throw new Error('sugerido fuera de rango');
      setVenta(String(r.data.precio_venta_sugerido));
      setRecargoGuardado(String(r.data.porcentaje_recargo));
      setMensaje('Sugerido aplicado (recargo guardado: '+r.data.porcentaje_recargo+' %).');
    } catch(e) {setError(e.message==='sugerido fuera de rango'?'El sugerido supera el importe permitido o no es válido. Ingresá otro precio.':errorTexto(e));}
    finally {setOcupado(false);}
  };
  const revisarRecargo = () => {
    if(ocupado)return;limpiarMensajes();
    if(!decimal(recargo,999999.99,true))return setError('El recargo debe estar entre 0 y 999999.99, con hasta dos decimales.');
    if(Number(recargo)===Number(recargoGuardado))return setError('El recargo no cambió.');
    setRevision('recargo');
  };
  const confirmar = async () => {
    if(ocupado||!revision)return;
    if(revision==='precios' && (errorPrecios||!hayCambios))return setError(errorPrecios||'No hay cambios en los precios para guardar.');
    setOcupado(true);setError('');
    try {
      if(revision==='recargo') {
        const r=await guardarRecargo({porcentaje_recargo:Number(recargo),confirmado:true});
        setRecargoGuardado(String(r.data.porcentaje_recargo));setMensaje(r.mensaje||'Recargo del taller guardado.');setRevision(null);
      } else {
        const r=await actualizarPreciosRepuesto(repuesto.codigo,repuesto.cuit_proveedor,{
          precio_costo_unidad:Number(costo),precio_venta_unidad:Number(venta),confirmado:true,
          precios_anteriores:{precio_costo_unidad:Number(actual.precio_costo_unidad),precio_venta_unidad:Number(actual.precio_venta_unidad)},
        });
        setMensaje(r.mensaje||'Precios actualizados.');onSaved(r);
      }
    } catch(e) {setError(errorTexto(e));}
    finally {setOcupado(false);}
  };

  return <div className="modal-fondo">
    <div role="dialog" aria-modal="true" aria-labelledby="precios-titulo" className="modal space-y-4 sm:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <div><h3 id="precios-titulo" className="modal-titulo">Actualizar precios</h3><p className="text-sm text-contenido-secundario">{repuesto.codigo} · CUIT {repuesto.cuit_proveedor}</p></div>
        <button type="button" disabled={ocupado} onClick={onClose} aria-label="Cerrar precios" className={secundario}>Cerrar</button>
      </div>
      {cargando && <p role="status">Cargando precios...</p>}
      {error && <p role="alert" className="aviso aviso-error mb-0">{error}</p>}
      {mensaje && <p role="status" className="aviso aviso-exito mb-0">{mensaje}</p>}
      {actual && <>
        <div aria-label="Precios actuales" className="grid grid-cols-2 gap-3 rounded-lg bg-superficie-suave p-3 text-sm">
          <p><span className="block text-contenido-secundario">Costo actual</span><strong>{dinero(actual.precio_costo_unidad)}</strong></p>
          <p><span className="block text-contenido-secundario">Precio de venta actual</span><strong>{dinero(actual.precio_venta_unidad)}</strong></p>
        </div>
        {!revision ? <form onSubmit={revisar} noValidate>
          <fieldset disabled={ocupado} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Campo id="precio-costo" titulo="Nuevo costo ($)" type="number" required min="0.01" step="0.01" value={costo} onChange={v=>{setCosto(v);limpiarMensajes();}}/>
              <Campo id="precio-venta" titulo="Nuevo precio de venta ($)" type="number" required min="0.01" step="0.01" value={venta} onChange={v=>{setVenta(v);limpiarMensajes();}}/>
            </div>
            {errorPrecios && !error && <p role="alert" className="text-sm text-contenido-error-700">{errorPrecios}</p>}
            {!errorPrecios && !hayCambios && <p className="text-xs text-contenido-secundario">No hay cambios en los precios para guardar.</p>}
            <button type="button" disabled={!decimal(costo)} onClick={aplicarSugerido} className="btn btn-secondary btn-sm">Aplicar sugerido</button>
            <details className="border-t border-borde pt-3">
              <summary className="cursor-pointer text-sm font-medium text-contenido-apoyo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco rounded">Configuración avanzada</summary>
              <div className="space-y-3 pt-3">
                <Campo id="precio-recargo" titulo="Recargo del taller (%)" type="number" min="0" step="0.01" value={recargo} onChange={v=>{setRecargo(v);limpiarMensajes();}}/>
                <p className="text-xs text-contenido-secundario">Recargo guardado: {recargoGuardado} %. Aplicar sugerido usa el recargo guardado. Guardar precios no modifica esta configuración global.</p>
                <button type="button" disabled={Number(recargo)===Number(recargoGuardado)} className={secundario} onClick={revisarRecargo}>Guardar recargo del taller</button>
              </div>
            </details>
            <div className="form-acciones">
              <button type="button" onClick={onClose} className={secundario}>Cancelar</button>
              <button type="submit" disabled={Boolean(errorPrecios)||!hayCambios} className={boton}>Guardar cambios</button>
            </div>
          </fieldset>
        </form> : <section aria-label="Confirmación de cambios" className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4">
          <h4 className="font-semibold">{revision==='recargo'?'Confirmar recargo del taller':'Confirmar precios'}</h4>
          {revision==='recargo'?<p className="text-sm">Recargo: {recargoGuardado} % → {recargo} %. No modifica los precios de los repuestos.</p>:<div className="text-sm space-y-1">
            <p>Costo: {dinero(actual.precio_costo_unidad)} → {dinero(costo)}</p>
            <p>Venta: {dinero(actual.precio_venta_unidad)} → {dinero(venta)}</p>
          </div>}
          <div className="form-acciones">
            <button type="button" disabled={ocupado} onClick={()=>{setRevision(null);limpiarMensajes();}} className={secundario}>Volver sin guardar</button>
            <button type="button" disabled={ocupado} className={boton} onClick={confirmar}>{ocupado?'Guardando...':'Confirmar y guardar'}</button>
          </div>
        </section>}
        <details className="border-t border-borde pt-3">
          <summary className="cursor-pointer text-sm font-medium text-contenido-apoyo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco rounded">Historial de precios</summary>
          <p className="text-xs text-contenido-secundario mt-3">Última actualización: {fecha(actual.fecha_actualizacion_precios)}</p>
          {!historial.length?<p className="text-sm text-contenido-secundario mt-2">Sin actualizaciones de precios registradas.</p>:<div className="overflow-x-auto mt-3"><table className="tabla tabla-cards">
            <thead className="bg-lienzo"><tr><th className="p-2">Fecha y hora</th><th className="p-2">Costo anterior → nuevo</th><th className="p-2">Venta anterior → nueva</th></tr></thead>
            <tbody>{historial.map(h=><tr key={h.id}><td className="p-2">{fecha(h.fecha_actualizacion)}</td><td className="p-2">{dinero(h.costo_anterior)} → {dinero(h.costo_nuevo)}</td><td className="p-2">{dinero(h.venta_anterior)} → {dinero(h.venta_nueva)}</td></tr>)}</tbody>
          </table></div>}
        </details>
      </>}
    </div>
  </div>;
}
