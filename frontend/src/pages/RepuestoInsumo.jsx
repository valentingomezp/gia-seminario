import AccionesRepuesto from '../components/AccionesRepuesto';
import ClasificacionRepuesto from '../components/ClasificacionRepuesto';
import CatalogoAgrupado from '../components/CatalogoAgrupado';
import IngresoStock from '../components/IngresoStock';
import PreciosRepuesto from '../components/PreciosRepuesto';
import StockRepuesto, { ReservasRepuesto } from '../components/StockRepuesto';
import Campo from '../components/CampoRepuesto';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PackagePlus, Search, RefreshCw,
  Package, X, Save,
} from 'lucide-react';
import {
  listarRepuestos, registrarRepuesto, modificarRepuesto, darDeBajaRepuesto, listarRepuestosGenerales,
} from '../services/repuestoService';
import { PageHeader } from '../components/ui';

const nuevoRepuesto = () => ({
  codigo: '',
  cuit_proveedor: '',
  descripcion: '',
  unidad_medida: '',
  es_fraccionable: false,
  repuesto_general_id: null,
  marca: '',
  stock_actual: '',
  stock_minimo: '',
  precio_costo_unidad: '',
  precio_venta_unidad: '',
});

const claveDe = (r) => JSON.stringify([r.codigo, r.cuit_proveedor]);
const dinero = (valor) => Number(valor).toLocaleString('es-AR', {
  style: 'currency', currency: 'ARS', minimumFractionDigits: 2,
});
const mensajeError = (error, generico) => {
  const datos = error?.response?.data;
  if (Array.isArray(datos?.errores) && datos.errores.length) return datos.errores.join(' ');
  return datos?.mensaje || generico;
};
const ESTADOS_STOCK = {
  sin_stock: { etiqueta: 'Sin stock', estilo: 'bg-superficie-error-50 text-contenido-error-700 border-borde-error-200' },
  reponer: { etiqueta: 'Reponer', estilo: 'bg-superficie-alerta-50 text-contenido-alerta-800 border-borde-alerta-200' },
  disponible: { etiqueta: 'Disponible', estilo: 'bg-superficie-exito-50 text-contenido-exito-700 border-borde-exito-200' },
};
const cantidad = (v) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 2 });

// Valores sugeridos para el uso habitual del taller.
// Conservar nombres como "Unidad" y "Litros" evita modificar datos ya registrados.
const UNIDADES_MEDIDA = [
  'Unidad', 'Litros', 'Mililitros', 'Metros',
  'Kilogramos', 'Gramos', 'Pares', 'Juegos',
];

const inputClass = 'field';
const labelClass = 'label';

// Selector compartido por alta y modificación.
// Si un registro antiguo tiene otra unidad, se la muestra para no perder su valor.
function SelectorUnidadMedida({ id, value, onChange, required = false }) {
  const unidadExistente = value && !UNIDADES_MEDIDA.includes(value);
  return (
    <div>
      <label htmlFor={id} className={labelClass}>Unidad de medida{required && ' *'}</label>
      <select
        id={id}
        className={inputClass}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="" disabled>Seleccioná una unidad de medida...</option>
        {unidadExistente && <option value={value}>{value} (registrada anteriormente)</option>}
        {UNIDADES_MEDIDA.map((unidad) => (
          <option value={unidad} key={unidad}>{unidad}</option>
        ))}
      </select>
    </div>
  );
}

function RepuestosInsumos({ vistaInicial = 'agrupado' }) {
  const [vista, setVista] = useState(vistaInicial);
  const [revision, setRevision] = useState(0);
  const [pestana, setPestana] = useState('catalogo');
  const [catalogo, setCatalogo] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [orden, setOrden] = useState('descripcion');
  const [resumen, setResumen] = useState(null);
  const ultimaConsulta = useRef(0);
  const [datosCrear, setDatosCrear] = useState(nuevoRepuesto);
  const [gruposAlta, setGruposAlta] = useState([]);
  const [estadoGrupos, setEstadoGrupos] = useState('pendiente');
  const [repuestoAEditar, setRepuestoAEditar] = useState(null);
  const [datosEditar, setDatosEditar] = useState(null);
  const [repuestoABaja, setRepuestoABaja] = useState(null);
  const [clasificacionPlana, setClasificacionPlana] = useState(null);
  const [repuestoPrecios, setRepuestoPrecios] = useState(null);
  const [repuestoIngreso, setRepuestoIngreso] = useState(null);
  const [repuestoReservas, setRepuestoReservas] = useState(null);

  const notificar = (texto, tipo = 'exito') => setMensaje({ texto, tipo });

  const cargarCatalogo = useCallback(() => {
    const consultaId = ++ultimaConsulta.current;
    return listarRepuestos({ buscar: busqueda, estado: estadoFiltro, orden })
      .then((respuesta) => {
        if (consultaId !== ultimaConsulta.current) return false;
        setResumen(respuesta.resumen ?? null);
        setCatalogo(Array.isArray(respuesta.data) ? respuesta.data : []);
        return true;
      })
      .catch((error) => {
        if (consultaId !== ultimaConsulta.current) return false;
        setCatalogo([]); setResumen(null);
        notificar(mensajeError(error, 'No se pudo cargar el catálogo.'), 'error');
        return false;
      })
      .finally(() => {
        if (consultaId === ultimaConsulta.current) setCargando(false);
      });
  }, [busqueda, estadoFiltro, orden]);

  useEffect(() => {
    if (vista === 'plano') cargarCatalogo();
    return () => { ultimaConsulta.current += 1; };
  }, [cargarCatalogo, vista]);

  useEffect(() => {
    if (pestana !== 'registrar') return;
    let vigente = true;
    listarRepuestosGenerales().then(respuesta => {
      if (!vigente) return;
      setGruposAlta((respuesta.data ?? []).filter(g=>g.activo));
      setEstadoGrupos('listo');
    }).catch(error => {
      if (!vigente) return;
      setEstadoGrupos('error');
      notificar(mensajeError(error, 'No se pudieron cargar los repuestos generales. Podés registrar sin clasificación.'), 'error');
    });
    return () => { vigente = false; };
  }, [pestana]);

  const refrescarCatalogo = () => {
    if (vista === 'agrupado') {
      setRevision(r => r + 1);
      setCargando(false);
      return Promise.resolve(true);
    }
    return cargarCatalogo();
  };

  const buscar = (e) => {
    e.preventDefault();
    setMensaje(null); setCargando(true);
    if (busqueda === filtro.trim()) cargarCatalogo();
    else setBusqueda(filtro.trim());
  };
  const filtrados = catalogo;

  const cambiarPestana = (nueva) => {
    if (nueva === 'registrar' && pestana !== nueva) {setGruposAlta([]);setEstadoGrupos('cargando');}
    setPestana(nueva);
    setMensaje(null);
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (procesando) return;
    setMensaje(null);
    const camposNumericos = ['stock_actual','stock_minimo','precio_costo_unidad','precio_venta_unidad'];
    if (camposNumericos.some(campo=>datosCrear[campo].trim()==='')) {
      return notificar('Completá los campos obligatorios de stock y precios.', 'error');
    }
    if (datosCrear.repuesto_general_id !== null && (estadoGrupos !== 'listo' || !gruposAlta.some(g=>g.id===datosCrear.repuesto_general_id))) {
      return notificar('Seleccioná un repuesto general activo o Sin clasificar.', 'error');
    }
    const cuerpo = {
      ...datosCrear,
      marca: datosCrear.marca.trim() || null,
      codigo: datosCrear.codigo.trim(),
      cuit_proveedor: datosCrear.cuit_proveedor.trim(),
      descripcion: datosCrear.descripcion.trim(),
      unidad_medida: datosCrear.unidad_medida.trim(),
      stock_actual: Number(datosCrear.stock_actual),
      stock_minimo: Number(datosCrear.stock_minimo),
      precio_costo_unidad: Number(datosCrear.precio_costo_unidad),
      precio_venta_unidad: Number(datosCrear.precio_venta_unidad),
    };
    if (!/^\d{11}$/.test(cuerpo.cuit_proveedor)) {
      return notificar('El CUIT debe contener exactamente 11 dígitos.', 'error');
    }
    setProcesando(true);
    try {
      const respuesta = await registrarRepuesto(cuerpo);
      setDatosCrear(nuevoRepuesto());
      const actualizado = await refrescarCatalogo();
      setPestana('catalogo');
      if (actualizado) notificar(respuesta.mensaje || 'Repuesto registrado correctamente.');
      else notificar('Repuesto registrado, pero no se pudo actualizar el catálogo.', 'error');
    } catch (error) {
      notificar(mensajeError(error, 'No se pudo registrar el repuesto.'), 'error');
    } finally {
      setProcesando(false);
    }
  };

  const abrirEdicion = (r) => {
    setMensaje(null);
    setRepuestoAEditar(r);
    setDatosEditar({
      descripcion: r.descripcion ?? '',
      unidad_medida: r.unidad_medida,
      es_fraccionable: Boolean(r.es_fraccionable),
      stock_minimo: String(r.stock_minimo),
    });
  };

  const guardarEdicion = async (e) => {
    e.preventDefault();
    if (procesando || !repuestoAEditar) return;
    setMensaje(null);
    const cuerpo = {
      ...datosEditar,
      descripcion: datosEditar.descripcion.trim(),
      unidad_medida: datosEditar.unidad_medida.trim(),
      stock_minimo: Number(datosEditar.stock_minimo),
    };
    setProcesando(true);
    try {
      const respuesta = await modificarRepuesto(repuestoAEditar.codigo, repuestoAEditar.cuit_proveedor, cuerpo);
      setRepuestoAEditar(null);
      setDatosEditar(null);
      const actualizado = await refrescarCatalogo();
      if (actualizado) notificar(respuesta.mensaje || 'Cambios guardados correctamente.');
      else notificar('Cambios guardados, pero no se pudo actualizar el catálogo.', 'error');
    } catch (error) {
      notificar(mensajeError(error, 'No se pudo modificar el repuesto.'), 'error');
    } finally {
      setProcesando(false);
    }
  };

  const confirmarBaja = async () => {
    if (!repuestoABaja || procesando) return;
    setProcesando(true);
    setMensaje(null);
    try {
      const respuesta = await darDeBajaRepuesto(repuestoABaja.codigo, repuestoABaja.cuit_proveedor);
      setRepuestoABaja(null);
      const actualizado = await refrescarCatalogo();
      if (actualizado) notificar(respuesta.mensaje || 'Repuesto dado de baja correctamente.');
      else notificar('Baja realizada, pero no se pudo actualizar el catálogo.', 'error');
    } catch (error) {
      notificar(mensajeError(error, 'No se pudo dar de baja el repuesto.'), 'error');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="pagina">
      <PageHeader titulo="Repuestos e insumos" descripcion="Stock, precios y proveedor de cada artículo." />

      <div className="tabs">
        <button
          type="button" onClick={() => cambiarPestana('catalogo')}
          className={`tab ${pestana === 'catalogo' ? 'tab-activa' : ''}`}
        >
          <Package size={17} /> Catálogo y stock
        </button>
        <button
          type="button" onClick={() => cambiarPestana('registrar')}
          className={`tab ${pestana === 'registrar' ? 'tab-activa' : ''}`}
        >
          <PackagePlus size={17} /> Registrar repuesto o insumo
        </button>
      </div>

      {mensaje && (
        <div role="alert" className={`aviso ${mensaje.tipo === 'error' ? 'aviso-error' : 'aviso-exito'}`}>
          {mensaje.texto}
        </div>
      )}

      {pestana === 'catalogo' && <div className="inline-flex w-full sm:w-auto max-w-full items-stretch gap-1 rounded-lg border border-borde bg-superficie-suave p-1 mb-5" role="group" aria-label="Vista del catálogo">
        <button type="button" aria-pressed={vista==='agrupado'} className={'flex-1 whitespace-nowrap rounded-md border px-3 sm:px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 ring-offset-superficie '+(vista==='agrupado'?'bg-superficie border-borde-destacado text-contenido-titulo font-semibold shadow-sm':'bg-superficie-suave border-transparent text-contenido-apoyo font-medium hover:bg-superficie-lateral')} onClick={()=>setVista('agrupado')}>Vista agrupada</button>
        <button type="button" aria-pressed={vista==='plano'} className={'flex-1 whitespace-nowrap rounded-md border px-3 sm:px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 ring-offset-superficie '+(vista==='plano'?'bg-superficie border-borde-destacado text-contenido-titulo font-semibold shadow-sm':'bg-superficie-suave border-transparent text-contenido-apoyo font-medium hover:bg-superficie-lateral')} onClick={()=>setVista('plano')}>Vista detallada</button>
      </div>}
      {pestana === 'catalogo' && vista === 'agrupado' && <CatalogoAgrupado revision={revision} onEditar={abrirEdicion} onBaja={r=>{setMensaje(null);setRepuestoABaja(r);}} onIngreso={r=>{setMensaje(null);setRepuestoIngreso(r);}} onPrecios={r=>{setMensaje(null);setRepuestoPrecios(r);}} />}
      {pestana === 'catalogo' && vista === 'plano' && clasificacionPlana && <ClasificacionRepuesto key={claveDe(clasificacionPlana.articulo)} inicial={clasificacionPlana} onClose={()=>setClasificacionPlana(null)} onBusy={setProcesando} onSaved={async()=>{
        setClasificacionPlana(null);
        const actualizado=await refrescarCatalogo();
        notificar(actualizado?'Clasificación actualizada.':'Clasificación guardada, pero no se pudo recargar el catálogo.',actualizado?'exito':'error');
      }}/>}
      {pestana === 'catalogo' && vista === 'plano' && (
        <div className="space-y-6" aria-busy={cargando}>
          <section aria-label="Resumen de stock" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="resumen"><span className="block">Con stock suficiente</span><strong className="text-contenido-exito-700">{resumen?.disponibles ?? '—'}</strong></div>
            <div className="resumen"><span className="block">Necesitan reposición</span><strong className="text-contenido-alerta-700">{resumen?.necesitan_reposicion ?? '—'}</strong><span className="block text-xs text-contenido-secundario">Incluye artículos sin stock</span></div>
            <div className="resumen"><span className="block">Agotados</span><strong className="text-contenido-error-700">{resumen?.sin_stock ?? '—'}</strong></div>
            <p className="sm:col-span-3 text-xs text-contenido-secundario">Resumen de {resumen?.total ?? '—'} artículos activos que coinciden con la búsqueda, antes del filtro de estado. Cada proveedor cuenta por separado.</p>
          </section>
          <section className="panel">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5">
              <button type="button" onClick={() => { setMensaje(null); setCargando(true); cargarCatalogo(); }} disabled={cargando} className="btn btn-secondary"><RefreshCw size={16} /> Actualizar catálogo</button>
              <h2 className="panel-titulo">Catálogo completo <span className="font-normal text-contenido-secundario text-sm">({filtrados.length})</span></h2>
              <form onSubmit={buscar} className="flex flex-wrap items-center gap-2 w-full sm:w-auto"><div className="relative flex-1 min-w-0">
                <label htmlFor="filtro-repuestos" className="sr-only">Filtrar repuestos</label>
                <Search aria-hidden="true" size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-contenido-tenue" />
                <input id="filtro-repuestos" type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Código, descripción o CUIT..." maxLength={200} className={`${inputClass} pl-9`} />
              </div><button type="submit" className="btn btn-secondary">Buscar</button></form>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <div><label htmlFor="estado-stock" className={labelClass}>Estado de stock</label><select id="estado-stock" value={estadoFiltro} onChange={(e) => { setMensaje(null); setCargando(true); setEstadoFiltro(e.target.value); }} className={inputClass}>
                <option value="todos">Todos los estados</option><option value="disponible">Disponibles</option><option value="reponer">Necesitan reposición (incluye sin stock)</option><option value="sin_stock">Sin stock</option>
              </select></div>
              <div><label htmlFor="orden-stock" className={labelClass}>Ordenar artículos</label><select id="orden-stock" value={orden} onChange={(e) => { setMensaje(null); setCargando(true); setOrden(e.target.value); }} className={inputClass}>
                <option value="descripcion">Descripción</option><option value="reposicion">Priorizar reposición</option><option value="codigo">Código y proveedor</option>
              </select></div>
            </div>
            {cargando ? (
              <p className="vacio">Cargando repuestos...</p>
            ) : filtrados.length === 0 ? (
              <p className="vacio">{busqueda || estadoFiltro !== 'todos' ? 'No se encontraron repuestos que coincidan con la búsqueda y el estado.' : 'No hay repuestos activos registrados.'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla tabla-cards md:min-w-[790px]">
                  <thead>
                    <tr>
                      <th>Repuesto</th>
                      <th>CUIT proveedor</th>
                      <th className="text-right">Stock disponible</th><th className="text-right">Punto de reposición</th>
                      <th className="text-right">Precio venta</th>
                      <th>Estado stock</th>
                      <th className="text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.map((r) => {
                      const estado = ESTADOS_STOCK[r.estado_stock] ?? { etiqueta: 'Estado no informado', estilo: 'bg-lienzo text-contenido-apoyo' };
                      return (
                        <tr key={claveDe(r)}>
                          <td data-label="Repuesto"><strong className="block text-contenido-fuerte">{r.codigo}</strong><span className="text-contenido-secundario">{r.descripcion || 'Sin descripción'}</span></td>
                          <td data-label="CUIT proveedor" className="text-contenido-apoyo">{r.cuit_proveedor}</td>
                          <td data-label="Stock disponible" className="text-right"><StockRepuesto repuesto={r} onVerReservas={setRepuestoReservas} /></td>
                          <td data-label="Punto de reposición" className="text-right"><strong>{cantidad(r.stock_minimo)}</strong> <span className="text-contenido-secundario">{r.unidad_medida}</span></td>
                          <td data-label="Precio venta" className="text-right font-medium">{dinero(r.precio_venta_unidad)}</td>
                          <td data-label="Estado stock"><span className={`badge ${estado.estilo}`}>{estado.etiqueta}</span></td>
                          <td>
                            <AccionesRepuesto repuesto={r} disabled={procesando} onIngreso={articulo=>{setMensaje(null);setRepuestoIngreso(articulo);}} onPrecios={articulo=>{setMensaje(null);setRepuestoPrecios(articulo);}} onBaja={articulo=>{setMensaje(null);setRepuestoABaja(articulo);}} onEditar={abrirEdicion} onClasificar={articulo=>{setMensaje(null);setClasificacionPlana({articulo,grupo:articulo.repuesto_general_id==null?'':String(articulo.repuesto_general_id),marca:articulo.marca??''});}}/>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {pestana === 'registrar' && (
        <section className="panel form-angosto">
          <h2 className="panel-titulo mb-5">Registrar nuevo repuesto o insumo</h2>
          <form onSubmit={handleCrear} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Campo id="crear-codigo" titulo="Código" value={datosCrear.codigo} onChange={(v) => setDatosCrear((x) => ({ ...x, codigo: v }))} required placeholder="Ej: REP-001" />
            <Campo id="crear-cuit" titulo="CUIT proveedor" value={datosCrear.cuit_proveedor} onChange={(v) => setDatosCrear((x) => ({ ...x, cuit_proveedor: v }))} required placeholder="11 dígitos" />
            <div className="sm:col-span-2"><Campo id="crear-descripcion" titulo="Descripción" value={datosCrear.descripcion} onChange={(v) => setDatosCrear((x) => ({ ...x, descripcion: v }))} placeholder="Ej: Filtro de aceite" /></div>
            <div>
              <label htmlFor="crear-grupo" className={labelClass}>Repuesto general</label>
              <select id="crear-grupo" className={inputClass} disabled={estadoGrupos!=='listo'} value={datosCrear.repuesto_general_id ?? ''} onChange={e=>setDatosCrear(x=>({...x,repuesto_general_id:e.target.value===''?null:Number(e.target.value)}))}>
                <option value="">Sin clasificar</option>
                {gruposAlta.map(g=><option key={g.id} value={g.id}>{g.nombre}</option>)}
              </select>
              {estadoGrupos==='cargando' && <p className="text-xs text-contenido-secundario mt-1">Cargando grupos...</p>}
            </div>
            <Campo id="crear-marca" titulo="Marca" value={datosCrear.marca} onChange={v=>setDatosCrear(x=>({...x,marca:v}))} placeholder="Opcional" />
            <SelectorUnidadMedida id="crear-unidad" value={datosCrear.unidad_medida} onChange={(v) => setDatosCrear((x) => ({ ...x, unidad_medida: v }))} required />
            <div className="flex items-center pt-6"><label htmlFor="crear-fraccionable" className="flex items-center gap-2 text-sm font-medium text-contenido"><input id="crear-fraccionable" type="checkbox" checked={datosCrear.es_fraccionable} onChange={(e) => setDatosCrear((x) => ({ ...x, es_fraccionable: e.target.checked }))} className="h-4 w-4" /> ¿Es fraccionable?</label></div>
            <Campo id="crear-stock-actual" titulo="Stock actual" type="number" min="0" step={datosCrear.es_fraccionable ? '0.01' : '1'} required placeholder="Ej: 0" value={datosCrear.stock_actual} onChange={(v) => setDatosCrear((x) => ({ ...x, stock_actual: v }))} />
            <Campo id="crear-stock-minimo" titulo="Stock mínimo" type="number" min="0" step={datosCrear.es_fraccionable ? '0.01' : '1'} required placeholder="Ej: 2" value={datosCrear.stock_minimo} onChange={(v) => setDatosCrear((x) => ({ ...x, stock_minimo: v }))} />
            <Campo id="crear-costo" titulo="Precio costo unitario ($)" type="number" min="0.01" step="0.01" required placeholder="Ej: 1500.00" value={datosCrear.precio_costo_unidad} onChange={(v) => setDatosCrear((x) => ({ ...x, precio_costo_unidad: v }))} />
            <Campo id="crear-venta" titulo="Precio venta unitario ($)" type="number" min="0.01" step="0.01" required placeholder="Ej: 2000.00" value={datosCrear.precio_venta_unidad} onChange={(v) => setDatosCrear((x) => ({ ...x, precio_venta_unidad: v }))} />
            <div className="form-acciones sm:col-span-2">
              <button type="submit" disabled={procesando} className="btn btn-primary w-full md:w-auto">
                <PackagePlus size={18} /> {procesando ? 'Registrando...' : 'Registrar repuesto o insumo'}
              </button>
            </div>
          </form>
        </section>
      )}

      {repuestoAEditar && datosEditar && (
        <div className="modal-fondo" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="modal-edicion-titulo" className="modal sm:max-w-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 id="modal-edicion-titulo" className="modal-titulo">Modificar repuesto o insumo</h3>
                <p className="text-xs text-contenido-secundario">{repuestoAEditar.codigo} · CUIT {repuestoAEditar.cuit_proveedor}</p>
              </div>
              <button type="button" onClick={() => { setRepuestoAEditar(null); setMensaje(null); }} aria-label="Cerrar modificación" className="btn btn-secondary btn-icon border-transparent"><X size={20} /></button>
            </div>
            {mensaje?.tipo === 'error' && <p role="alert" className="aviso aviso-error">{mensaje.texto}</p>}
            <form onSubmit={guardarEdicion} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Campo id="editar-descripcion" titulo="Descripción" value={datosEditar.descripcion} onChange={(v) => setDatosEditar((x) => ({ ...x, descripcion: v }))} /></div>
              <SelectorUnidadMedida id="editar-unidad" required value={datosEditar.unidad_medida} onChange={(v) => setDatosEditar((x) => ({ ...x, unidad_medida: v }))} />
              <div className="flex items-center pt-5"><label htmlFor="editar-fraccionable" className="flex items-center gap-2 text-sm font-medium text-contenido"><input id="editar-fraccionable" type="checkbox" checked={datosEditar.es_fraccionable} onChange={(e) => setDatosEditar((x) => ({ ...x, es_fraccionable: e.target.checked }))} /> ¿Es fraccionable?</label></div>
              <Campo id="editar-stock-actual" titulo="Stock actual (solo lectura)" value={repuestoAEditar.stock_actual} readOnly />
              <Campo id="editar-stock-minimo" titulo="Stock mínimo" type="number" min="0" step={datosEditar.es_fraccionable ? '0.01' : '1'} required value={datosEditar.stock_minimo} onChange={(v) => setDatosEditar((x) => ({ ...x, stock_minimo: v }))} />
              <div className="form-acciones sm:col-span-2">
                <button type="button" disabled={procesando} onClick={() => { setRepuestoAEditar(null); setMensaje(null); }} className="btn btn-secondary">Cancelar</button>
                <button type="submit" disabled={procesando} className="btn btn-primary"><Save size={17} /> {procesando ? 'Guardando...' : 'Guardar cambios'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {repuestoReservas && <ReservasRepuesto repuesto={repuestoReservas} onClose={() => setRepuestoReservas(null)} />}
      {repuestoIngreso && <IngresoStock repuesto={repuestoIngreso} onClose={() => setRepuestoIngreso(null)} onSaved={async (respuesta) => {
        setRepuestoIngreso(null); setCargando(true);
        const actualizado = await refrescarCatalogo();
        if (actualizado) notificar(respuesta.mensaje);
        else notificar('El ingreso quedó registrado, pero no se pudo recargar el catálogo. Actualizá el catálogo.', 'error');
      }} />}

      {repuestoPrecios && <PreciosRepuesto repuesto={repuestoPrecios} onClose={() => setRepuestoPrecios(null)} onSaved={(respuesta) => {
        setCatalogo((actual) => actual.map((r) => claveDe(r) === claveDe(respuesta.data) ? { ...r, ...respuesta.data } : r));
        setRepuestoPrecios(null);
        if (vista === 'agrupado') setRevision(r => r + 1);
        notificar(respuesta.mensaje);
      }} />}

      {repuestoABaja && (
        <div className="modal-fondo" role="presentation">
          <div role="alertdialog" aria-modal="true" aria-labelledby="modal-baja-titulo" className="modal sm:max-w-md">
            <h3 id="modal-baja-titulo" className="modal-titulo mb-2">Confirmar baja de repuesto</h3>
            <p className="text-contenido-apoyo text-sm mb-2">¿Querés dar de baja <strong>{repuestoABaja.codigo}</strong> (proveedor {repuestoABaja.cuit_proveedor})?</p>
            <p className="text-contenido-secundario text-sm mb-6">No se borrará de la base de datos. Dejará de figurar en el catálogo activo y se conservará para registros históricos.</p>
            {mensaje?.tipo === 'error' && <p role="alert" className="aviso aviso-error">{mensaje.texto}</p>}
            <div className="form-acciones">
              <button type="button" disabled={procesando} onClick={() => { setRepuestoABaja(null); setMensaje(null); }} className="btn btn-secondary">Cancelar</button>
              <button type="button" disabled={procesando} onClick={confirmarBaja} className="btn btn-danger">{procesando ? 'Procesando...' : 'Sí, dar de baja'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RepuestosInsumos;
