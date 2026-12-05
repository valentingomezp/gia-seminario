import { useEffect, useRef, useState } from 'react';
import { clasificarRepuesto, listarRepuestosGenerales } from '../services/repuestoService';
const input = 'field';
const boton = 'btn btn-secondary';

export default function ClasificacionRepuesto({ inicial, grupos, onClose, onSaved, onBusy }) {
  const [datos,setDatos] = useState(inicial);
  const [remotos,setRemotos] = useState(null);
  const [ocupado,setOcupado] = useState(false);
  const [error,setError] = useState('');
  const selector = useRef(null);
  const cargando = !grupos && remotos===null;
  const opciones = grupos ?? remotos ?? [];
  useEffect(()=>{
    if (grupos) return;
    let vigente=true;
    listarRepuestosGenerales().then(r=>{if(vigente)setRemotos(r.data??[]);}).catch(e=>{if(vigente){setRemotos([]);setError(e?.response?.data?.mensaje||'No se pudieron cargar los grupos.');}});
    return ()=>{vigente=false;};
  },[grupos]);
  useEffect(()=>{if(!cargando)selector.current?.focus();},[cargando]);
  const guardar = async event => {
    event.preventDefault();if(ocupado)return;
    setOcupado(true);onBusy(true);setError('');
    try {
      await clasificarRepuesto(datos.articulo.codigo,datos.articulo.cuit_proveedor,{repuesto_general_id:datos.grupo===''?null:Number(datos.grupo),marca:datos.marca.trim()||null});
      await onSaved();
    } catch(e) {setError(e?.response?.data?.mensaje||'No se pudo completar la operación. Intentá nuevamente.');}
    finally {setOcupado(false);onBusy(false);}
  };
  return <section aria-label="Clasificar artículo" className="panel border-borde-destacado">
    <h3 className="panel-titulo mb-3">Grupo y marca: {datos.articulo.codigo} · CUIT {datos.articulo.cuit_proveedor}</h3>
    {error && <p role="alert" className="aviso aviso-error">{error}</p>}
    <form onSubmit={guardar}><fieldset disabled={ocupado||cargando} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div><label htmlFor="clasificar-grupo" className="label">Repuesto general</label><select ref={selector} id="clasificar-grupo" className={input} value={datos.grupo} onChange={e=>setDatos(c=>({...c,grupo:e.target.value}))}>
        <option value="">Sin clasificar</option>{opciones.filter(g=>g.id!==null && (g.activo || String(g.id)===datos.grupo)).map(g=><option key={g.id} value={g.id} disabled={!g.activo}>{g.nombre}{!g.activo?' (inactivo)':''}</option>)}
      </select></div>
      <div><label htmlFor="clasificar-marca" className="label">Marca</label><input id="clasificar-marca" maxLength={255} className={input} value={datos.marca} onChange={e=>setDatos(c=>({...c,marca:e.target.value}))}/></div>
      <div className="form-acciones sm:col-span-2"><button type="button" onClick={onClose} className={boton}>Cancelar clasificación</button><button disabled={datos.grupo!=='' && !opciones.some(g=>String(g.id)===datos.grupo && g.activo)} className="btn btn-primary">Guardar clasificación</button></div>
    </fieldset></form>
  </section>;
}
