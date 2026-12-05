import AccionesRepuesto from './AccionesRepuesto';
import ClasificacionRepuesto from './ClasificacionRepuesto';
import StockRepuesto, { ReservasRepuesto } from './StockRepuesto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Plus } from 'lucide-react';
import { consultarCatalogoAgrupado, crearRepuestoGeneral, consultarRepuesto } from '../services/repuestoService';

const input = 'field';
const boton = 'btn btn-secondary';
const claveDe = r => JSON.stringify([r.codigo, r.cuit_proveedor]);
const texto = v => String(v ?? '').toLocaleLowerCase('es-AR');
const cantidad = v => Number(v).toLocaleString('es-AR', {maximumFractionDigits:2});
const dinero = v => Number(v).toLocaleString('es-AR', {style:'currency',currency:'ARS'});
const errorTexto = e => e?.response?.data?.mensaje || 'No se pudo completar la operación. Intentá nuevamente.';
const estados = {
  disponible:{nombre:'Disponible',clase:'bg-superficie-exito-50 text-contenido-exito-700 border-borde-exito-200'},
  reponer:{nombre:'Reponer',clase:'bg-superficie-alerta-50 text-contenido-alerta-800 border-borde-alerta-200'},
  sin_stock:{nombre:'Sin stock',clase:'bg-superficie-error-50 text-contenido-error-700 border-borde-error-200'},
};

export default function CatalogoAgrupado({ revision, onEditar, onBaja, onIngreso, onPrecios }) {
  const [grupos,setGrupos] = useState([]);
  const [recargando,setCargando] = useState(true);
  const [revisionCargada,setRevisionCargada] = useState(null);
  const cargando = recargando || revisionCargada !== revision;
  const [ocupado,setOcupado] = useState(false);
  const [mensaje,setMensaje] = useState(null);
  const [filtro,setFiltro] = useState('');
  const [busqueda,setBusqueda] = useState('');
  const [estado,setEstado] = useState('todos');
  const [orden,setOrden] = useState('descripcion');
  const [expandidos,setExpandidos] = useState({});
  const [nombre,setNombre] = useState('');
  const [mostrarCrear,setMostrarCrear] = useState(false);
  const botonAgregar = useRef(null);
  const modalCrear = useRef(null);
  const [clasificacion,setClasificacion] = useState(null);
  const [reservas,setReservas] = useState(null);
  const ultima = useRef(0);
  const cargar = useCallback(() => {
    const id = ++ultima.current;
    return consultarCatalogoAgrupado()
      .then(respuesta => {
        if (id !== ultima.current) return false;
        setGrupos([...(respuesta.data ?? []),respuesta.sin_clasificar ?? {id:null,nombre:'Sin clasificar',variantes:[]}]);
        return true;
      })
      .catch(error => {
        if (id === ultima.current) {setGrupos([]);setMensaje({error:true,texto:errorTexto(error)});}
        return false;
      })
      .finally(() => {
        if (id === ultima.current) {setCargando(false);setRevisionCargada(revision);}
      });
  },[revision]);
  useEffect(() => { cargar(); return () => {ultima.current += 1;}; },[cargar,revision]);

  useEffect(() => {
    if (!mostrarCrear) return;
    const modal = modalCrear.current;
    const controles = () => [...modal.querySelectorAll('input:not(:disabled), button:not(:disabled)')];
    const enfocarPrimero = () => controles()[0]?.focus();
    enfocarPrimero();
    const teclado = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMostrarCrear(false);
      }
      if (event.key === 'Tab') {
        const elementos = controles();
        const primero = elementos[0], ultimo = elementos.at(-1);
        if (event.shiftKey && document.activeElement === primero) {
          event.preventDefault(); ultimo?.focus();
        } else if (!event.shiftKey && document.activeElement === ultimo) {
          event.preventDefault(); primero?.focus();
        }
      }
    };
    const retenerFoco = event => {
      if (!modal.contains(event.target)) enfocarPrimero();
    };
    document.addEventListener('keydown', teclado);
    document.addEventListener('focusin', retenerFoco);
    const anterior = botonAgregar.current;
    return () => {
      document.removeEventListener('keydown', teclado);
      document.removeEventListener('focusin', retenerFoco);
      anterior?.focus();
    };
  }, [mostrarCrear]);

  const filtrosActivos = Boolean(busqueda || estado !== 'todos');
  const buscar = e => {e.preventDefault();setBusqueda(filtro.trim());setExpandidos({});};
  const limpiar = () => {setFiltro('');setBusqueda('');setEstado('todos');setExpandidos({});};
  const buscados = grupos.map(g => {
    const activas = g.variantes.filter(r=>r.activo!==false);
    const estadoGeneral = !activas.length ? {nombre:'Sin artículos',clase:'bg-lienzo text-contenido-apoyo border-borde'}
      : activas.some(r=>r.estado_stock==='sin_stock') ? estados.sin_stock
      : activas.some(r=>r.estado_stock==='reponer') ? estados.reponer
      : activas.every(r=>r.estado_stock==='disponible') ? estados.disponible
      : {nombre:'Estado no informado',clase:'bg-lienzo text-contenido-apoyo border-borde'};
    return {...g,estadoGeneral,variantes:g.variantes.filter(r =>
    [g.nombre,r.codigo,r.marca,r.descripcion,r.cuit_proveedor,r.proveedor?.razon_social].some(v=>texto(v).includes(texto(busqueda))))};
  });
  const articulos = buscados.flatMap(g=>g.variantes);
  const resumen = {total:articulos.length,disponibles:articulos.filter(r=>r.estado_stock==='disponible').length,
    reponer:articulos.filter(r=>['reponer','sin_stock'].includes(r.estado_stock)).length,sin_stock:articulos.filter(r=>r.estado_stock==='sin_stock').length};
  const comparar = (a,b) => String(a ?? '').localeCompare(String(b ?? ''),'es',{sensitivity:'base'});
  const prioridad = {sin_stock:0,reponer:1,disponible:2};
  const visibles = buscados.map(g=>({...g,variantes:g.variantes.filter(r=>estado==='todos' || (estado==='reponer' ? ['reponer','sin_stock'].includes(r.estado_stock) : r.estado_stock===estado)).sort((a,b)=>
    (orden==='reposicion' ? (prioridad[a.estado_stock]??3)-(prioridad[b.estado_stock]??3) : 0) ||
    (orden==='codigo' ? comparar(a.codigo,b.codigo) : comparar(a.descripcion,b.descripcion)) || comparar(a.codigo,b.codigo) || comparar(a.cuit_proveedor,b.cuit_proveedor))
  })).filter(g=>!filtrosActivos || g.variantes.length>0 || (estado==='todos' && texto(g.nombre).includes(texto(busqueda))));

  const crear = async e => {
    e.preventDefault();if (ocupado) return;
    if (!nombre.trim()) {setMensaje({error:true,texto:'El nombre es obligatorio.'});return;}
    setOcupado(true);setMensaje(null);
    try {
      await crearRepuestoGeneral({nombre:nombre.trim()});setNombre('');setMostrarCrear(false);
      setCargando(true);
      if (await cargar()) setMensaje({texto:'Repuesto general creado.'});
      else setMensaje({error:true,texto:'Grupo creado, pero no se pudo recargar el catálogo. Actualizá el catálogo.'});
    } catch(error) {setMensaje({error:true,texto:errorTexto(error)});} finally {setOcupado(false);}
  };
  const editar = async r => {
    setOcupado(true);setMensaje(null);
    try {const respuesta=await consultarRepuesto(r.codigo,r.cuit_proveedor);onEditar(respuesta.data);}
    catch(error) {setMensaje({error:true,texto:errorTexto(error)});} finally {setOcupado(false);}
  };

  return <><div className="space-y-5" inert={mostrarCrear || undefined}>
    {mensaje && !mostrarCrear && <p role="alert" className={mensaje.error?'aviso aviso-error':'aviso aviso-exito'}>{mensaje.texto}</p>}
    <section aria-label="Resumen de stock" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="resumen">Con stock suficiente <strong className="text-contenido-exito-700">{cargando?'—':resumen.disponibles}</strong></div>
      <div className="resumen">Necesitan reposición <strong className="text-contenido-alerta-700">{cargando?'—':resumen.reponer}</strong><span className="text-xs text-contenido-secundario">Incluye artículos sin stock</span></div>
      <div className="resumen">Agotados <strong className="text-contenido-error-700">{cargando?'—':resumen.sin_stock}</strong></div>
      <p className="sm:col-span-3 text-xs text-contenido-secundario">Resumen de {cargando?'—':resumen.total} variantes que coinciden con la búsqueda, antes del filtro de estado. Cada proveedor cuenta por separado.</p>
    </section>
    <section className="panel space-y-4">
      <form onSubmit={buscar} className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1"><label htmlFor="buscar-grupos" className="label">Buscar en el catálogo</label><input id="buscar-grupos" type="search" maxLength={200} value={filtro} onChange={e=>setFiltro(e.target.value)} placeholder="Grupo, marca, código, descripción o proveedor..." className={input} /></div>
        <button className={boton}>Buscar</button>
        <button type="button" disabled={cargando||ocupado} onClick={()=>{setMensaje(null);setCargando(true);cargar();}} className={boton}><RefreshCw aria-hidden="true" size={16} />Actualizar catálogo</button>
      </form>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label htmlFor="estado-agrupado" className="label">Estado de stock</label><select id="estado-agrupado" value={estado} onChange={e=>{setEstado(e.target.value);setExpandidos({});}} className={input}><option value="todos">Todos los estados</option><option value="disponible">Disponibles</option><option value="reponer">Necesitan reposición (incluye sin stock)</option><option value="sin_stock">Sin stock</option></select></div>
        <div><label htmlFor="orden-agrupado" className="label">Ordenar variantes</label><select id="orden-agrupado" value={orden} onChange={e=>setOrden(e.target.value)} className={input}><option value="descripcion">Descripción</option><option value="codigo">Código y proveedor</option><option value="reposicion">Priorizar reposición</option></select></div>
      </div>
      {filtrosActivos && <div role="status" className="aviso aviso-info mb-0 block">Filtros activos: {busqueda && <span>Búsqueda: {busqueda}. </span>}{estado!=='todos' && <span>Estado: {estado}. </span>}Se muestran las variantes coincidentes. <button type="button" onClick={limpiar} className="underline font-medium">Limpiar filtros</button></div>}
    </section>
    {clasificacion && <ClasificacionRepuesto key={claveDe(clasificacion.articulo)} inicial={clasificacion} grupos={grupos} onClose={()=>setClasificacion(null)} onBusy={setOcupado} onSaved={async()=>{
      setClasificacion(null);setCargando(true);
      if(await cargar())setMensaje({texto:'Clasificación actualizada.'});
      else setMensaje({error:true,texto:'Clasificación guardada, pero no se pudo recargar el catálogo. Actualizá el catálogo.'});
    }}/>}
    <div className="flex items-center justify-between gap-3">
      <h2 className="panel-titulo">Grupos de repuestos</h2>
      <button ref={botonAgregar} type="button" aria-disabled={ocupado} onClick={()=>{if (ocupado) return;setNombre('');setMensaje(null);setMostrarCrear(true);}} className={boton} aria-haspopup="dialog"><Plus aria-hidden="true" size={16} />Agregar</button>
    </div>
    <div aria-busy={cargando} className="space-y-3">
      {cargando ? <p className="vacio">Cargando repuestos...</p> : <>
        {visibles.length===0 && <p className="vacio">No se encontraron variantes que coincidan con los filtros.</p>}
        {visibles.map(g=>{
          const clave=String(g.id??'sin-clasificar'),abierto=expandidos[clave]??filtrosActivos;
          return <section key={clave} className="overflow-hidden rounded-xl border border-borde bg-superficie">
            <h3><button type="button" aria-expanded={abierto} aria-controls={'variantes-'+clave} onClick={()=>setExpandidos(x=>({...x,[clave]:!abierto}))} className="w-full p-4 flex items-center gap-3 text-left font-semibold text-contenido-fuerte hover:bg-lienzo focus-visible:ring-2 focus-visible:ring-foco">
              {abierto?<ChevronDown aria-hidden="true" size={19} className="shrink-0"/>:<ChevronRight aria-hidden="true" size={19} className="shrink-0"/>}
              <span className="min-w-0 flex-1 break-words">{g.nombre}{g.activo===false?' (inactivo)':''}{' '}<span className="text-sm font-normal text-contenido-secundario whitespace-nowrap">({g.variantes.length} {g.variantes.length===1?'variante':'variantes'})</span></span>
              <span title="Estado de todas las variantes activas del grupo" className={'ml-auto shrink-0 whitespace-nowrap rounded border px-2 py-1 text-xs font-medium '+g.estadoGeneral.clase}>{g.estadoGeneral.nombre}</span>
            </button></h3>
            <div id={'variantes-'+clave} hidden={!abierto}>
              {g.variantes.length===0?<p className="p-4 text-sm text-contenido-secundario">Sin variantes activas.</p>:<div className="overflow-x-auto p-3 md:p-0"><table aria-label={'Variantes de '+g.nombre} className="tabla tabla-cards md:min-w-[900px]">
                <thead><tr>{['Marca','Repuesto','Proveedor','Stock disponible','Punto de reposición','Precio venta','Estado stock','Acciones'].map(t=><th key={t}>{t}</th>)}</tr></thead>
                <tbody>{g.variantes.map(r=>{
                  const e=estados[r.estado_stock]??{nombre:'Estado no informado',clase:'bg-lienzo text-contenido-apoyo'};
                  return <tr key={claveDe(r)}>
                    <td data-label="Marca">{r.marca||'Sin marca'}</td><td data-label="Repuesto"><strong className="block text-contenido-fuerte">{r.codigo}</strong><span className="text-contenido-secundario">{r.descripcion||'Sin descripción'}</span></td>
                    <td data-label="Proveedor"><span className="block">{r.proveedor?.razon_social||'Razón social no disponible'}</span><span className="text-contenido-secundario">CUIT {r.cuit_proveedor}</span></td>
                    <td data-label="Stock disponible" className="whitespace-nowrap"><StockRepuesto repuesto={r} onVerReservas={setReservas}/></td><td data-label="Punto de reposición" className="whitespace-nowrap">{cantidad(r.stock_minimo)} {r.unidad_medida}</td><td data-label="Precio venta" className="whitespace-nowrap">{dinero(r.precio_venta_unidad)}</td>
                    <td data-label="Estado stock"><span className={'inline-block rounded border px-2 py-1 text-xs '+e.clase}>{e.nombre}</span></td>
                    <td><AccionesRepuesto repuesto={r} disabled={ocupado} onIngreso={onIngreso} onPrecios={onPrecios} onBaja={onBaja} onEditar={editar} onClasificar={articulo=>{setMensaje(null);setClasificacion({articulo,grupo:articulo.repuesto_general_id==null?'':String(articulo.repuesto_general_id),marca:articulo.marca??''});}}/></td>
                  </tr>;
                })}</tbody>
              </table></div>}
            </div>
          </section>;
        })}
      </>}
    </div>
  </div>
    {mostrarCrear && <div className="modal-fondo">
      <div ref={modalCrear} role="dialog" aria-modal="true" aria-labelledby="crear-grupo-titulo" className="modal sm:max-w-sm">
        <h3 id="crear-grupo-titulo" className="modal-titulo mb-4">Agregar repuesto general</h3>
        {mensaje?.error && <p role="alert" className="aviso aviso-error">{mensaje.texto}</p>}
        <form onSubmit={crear} aria-busy={ocupado}>
          <label htmlFor="nuevo-grupo" className="label">Nombre del repuesto</label>
          <input id="nuevo-grupo" required maxLength={255} value={nombre} onChange={e=>setNombre(e.target.value)} className={input} />
          <div className="form-acciones mt-5">
            <button type="button" onClick={()=>setMostrarCrear(false)} className="btn btn-secondary">Cancelar</button>
            <button type="submit" disabled={ocupado} className="btn btn-primary">{ocupado?'Guardando...':'Guardar'}</button>
          </div>
        </form>
      </div>
    </div>}
    {reservas && <ReservasRepuesto repuesto={reservas} onClose={()=>setReservas(null)}/>}
  </>;
}
