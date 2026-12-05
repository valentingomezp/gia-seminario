import { useEffect, useState } from 'react';
import {
  Ban, BellRing, CheckCircle2, ClipboardList, Eye, FilePlus2, History, Mail, Package, PauseCircle, PlayCircle, RefreshCw, Search, X, Zap,
} from 'lucide-react';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import { Aviso, ConfirmDialog, Dato, PageHeader, Patente, VistaPreviaCorreo } from '../components/ui';
import EstadoOt from '../components/EstadoOt';
import AdicionalOt from '../components/AdicionalOt';
import RepuestosDetalleOt from '../components/RepuestosDetalleOt';
import OtDirecta from '../components/OtDirecta';

// Marca de las OT generadas sin presupuesto previo (mantenimiento rápido).
const MarcaDirecta = () => (
  <span className="badge bg-superficie-info-100 text-contenido-info-800">Directa</span>
);

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '-';

const formatoKm = (valor) =>
  valor !== null && valor !== undefined ? `${Number(valor).toLocaleString('es-AR')} km` : '-';

const tabClase = (activa) => `tab ${activa ? 'tab-activa' : ''}`;

const mensajeDeError = (error, porDefecto) => {
  const detalle = error.response?.data?.errores?.join(' · ');
  return `${error.response?.data?.mensaje || porDefecto}${detalle ? `: ${detalle}` : ''}`;
};

const ESTADOS = ['Pendiente', 'En proceso', 'En espera', 'Lista para retirar', 'Finalizada', 'Cancelada'];
const ESTADOS_FINALES = ['Finalizada', 'Cancelada'];
const FILTRO_ABIERTAS = 'abiertas';
const FILTROS_VACIOS = { estado: FILTRO_ABIERTAS, patente: '', documento: '' };
// SCRUM-26: el historial muestra solo OT cerradas; las fechas filtran por fecha de cierre.
const FILTROS_HISTORIAL_VACIOS = { estado: '', patente: '', documento: '', desde: '', hasta: '' };

// Cómo se presenta cada transición del DTE que informa el servidor.
const accionDe = (destino, estadoActual) => {
  if (destino === 'En proceso') {
    return estadoActual === 'En espera' || estadoActual === 'Lista para retirar'
      ? { texto: 'Retomar trabajo', icono: PlayCircle, clase: estadoActual === 'Lista para retirar' ? 'btn-secondary' : 'btn-primary', tono: 'info' }
      : { texto: 'Iniciar trabajo', icono: PlayCircle, clase: 'btn-primary', tono: 'info' };
  }
  if (destino === 'En espera') return { texto: 'Poner en espera', icono: PauseCircle, clase: 'btn-secondary', tono: 'info' };
  // SCRUM-158: el trabajo terminó; se avisa al cliente por correo que puede retirar el vehículo.
  if (destino === 'Lista para retirar') return { texto: 'Lista para retirar', icono: BellRing, clase: 'btn-primary', tono: 'info' };
  if (destino === 'Finalizada') return { texto: 'Cerrar y entregar', icono: CheckCircle2, clase: 'btn-success', tono: 'exito' };
  return { texto: 'Cancelar OT', icono: Ban, clase: 'btn-danger-soft', tono: 'peligro' };
};

function FiltrosVehiculo({ prefijo, filtros, onCambiar }) {
  return (
    <>
      <div>
        <label htmlFor={`${prefijo}-patente`} className="label">Patente</label>
        <input id={`${prefijo}-patente`} type="text" value={filtros.patente} onChange={(e) => onCambiar({ ...filtros, patente: e.target.value })} className="field field-patente" placeholder="Ej: AB123CD" />
      </div>
      <div>
        <label htmlFor={`${prefijo}-documento`} className="label">DNI del cliente</label>
        <input id={`${prefijo}-documento`} type="text" value={filtros.documento} onChange={(e) => onCambiar({ ...filtros, documento: e.target.value })} className="field" placeholder="Ej: 35123456" />
      </div>
    </>
  );
}

function BotonesFiltro({ onLimpiar }) {
  return (
    <div className="flex gap-2">
      <button type="submit" className="btn btn-secondary flex-1">
        <Search aria-hidden="true" className="h-4 w-4" /> Buscar
      </button>
      <button type="button" onClick={onLimpiar} title="Limpiar filtros" aria-label="Limpiar filtros" className="btn btn-secondary px-3">
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}

function DetalleOrden({ orden, onCerrar, onCambiarEstado, onAgregar, onReenviarAviso, reenviando }) {
  const [pendientes] = useState(() => {
    try { return ['servicio', 'repuesto'].filter((tipo) => localStorage.getItem(`scrum24:pendiente:${orden.id}:${tipo}`)); }
    catch { return []; }
  });
  const admiteAdicionales = ['En proceso', 'En espera'].includes(orden.estado);
  useEffect(() => {
    const teclado = (event) => {
      if (event.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', teclado);
    return () => document.removeEventListener('keydown', teclado);
  }, [onCerrar]);

  const { presupuesto, vehiculo, cliente } = orden;

  return (
    <div className="modal-fondo">
      <div role="dialog" aria-modal="true" aria-labelledby="ot-detalle-titulo" className="modal sm:max-w-3xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 id="ot-detalle-titulo" className="modal-titulo">Orden de trabajo #{orden.id}</h3>
            <p className="mt-1 text-sm text-contenido-secundario">
              {orden.es_directa ? 'OT directa (mantenimiento rápido, sin presupuesto previo)' : `Presupuesto #${orden.presupuesto_id}`} · generada {formatoFecha(orden.fecha_generacion)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <EstadoOt estado={orden.estado} />
            <button type="button" onClick={onCerrar} aria-label="Cerrar" className="btn btn-secondary btn-icon">
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>

        {orden.estado === 'Lista para retirar' && (
          <div className="mb-4 flex flex-col gap-2 rounded-lg border border-borde-exito-200 bg-superficie-exito-50 p-3 text-sm text-contenido-exito-800 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2">
              <BellRing aria-hidden="true" className="h-4 w-4 shrink-0" />
              {cliente?.email ? `El vehículo está listo. Se avisó por correo a ${cliente.email}.` : 'El vehículo está listo. El cliente no tiene email: avisale por teléfono.'}
            </p>
            {cliente?.email && (
              <button type="button" onClick={onReenviarAviso} disabled={reenviando} className="btn btn-secondary btn-sm shrink-0">
                <Mail aria-hidden="true" className="h-4 w-4" /> {reenviando ? 'Enviando...' : 'Reenviar aviso'}
              </button>
            )}
          </div>
        )}

        {orden.transiciones.length > 0 && (
          <div className="mb-5 flex flex-col gap-2 border-y border-borde py-3 sm:flex-row sm:flex-wrap">
            {orden.transiciones.map((destino) => {
              const accion = accionDe(destino, orden.estado);
              const Icono = accion.icono;
              return (
                <button key={destino} type="button" onClick={() => onCambiarEstado(destino)} className={`btn ${accion.clase}`}>
                  <Icono aria-hidden="true" className="h-4 w-4" /> {accion.texto}
                </button>
              );
            })}
          </div>
        )}

        {(admiteAdicionales || pendientes.length > 0) && (
          <div className="mb-5 flex flex-wrap gap-2">
            {['servicio', 'repuesto'].filter((tipo) => admiteAdicionales || pendientes.includes(tipo)).map((tipo) => (
              <button key={tipo} type="button" className="btn btn-secondary" onClick={() => onAgregar(tipo)}>
                {pendientes.includes(tipo) ? `Recuperar solicitud de ${tipo} pendiente` : `Agregar ${tipo} adicional`}
              </button>
            ))}
          </div>
        )}

        <dl className="datos-grid mb-5">
          <Dato etiqueta="Vehículo">
            <Patente valor={vehiculo?.patente} /> <span className="ml-1">{vehiculo?.marca} {vehiculo?.modelo}</span>
          </Dato>
          <Dato etiqueta="Cliente">{cliente?.apellido}, {cliente?.nombre} · DNI {cliente?.documento}</Dato>
          <Dato etiqueta="Teléfono">{cliente?.telefono || '-'}</Dato>
          <Dato etiqueta="Kilometraje">{formatoKm(presupuesto?.kilometraje)}</Dato>
          <Dato etiqueta="Combustible">{presupuesto?.nivel_combustible || '-'}</Dato>
          <Dato etiqueta="Inicio del trabajo">{formatoFecha(orden.fecha_inicio_trabajo)}</Dato>
          {orden.fecha_entrega && <Dato etiqueta="Entrega">{formatoFecha(orden.fecha_entrega)}</Dato>}
          <div className="sm:col-span-2 lg:col-span-3"><Dato etiqueta="Motivo del ingreso">{presupuesto?.motivo}</Dato></div>
          {!orden.es_directa && (
            <div className="sm:col-span-2 lg:col-span-3"><Dato etiqueta="Diagnóstico">{presupuesto?.diagnostico || '-'}</Dato></div>
          )}
          {presupuesto?.estado_visual && (
            <div className="sm:col-span-2 lg:col-span-3"><Dato etiqueta="Estado visual al ingresar">{presupuesto.estado_visual}</Dato></div>
          )}
          {orden.observaciones && (
            <div className="sm:col-span-2 lg:col-span-3"><Dato etiqueta="Observaciones">{orden.observaciones}</Dato></div>
          )}
        </dl>

        <h4 className="panel-titulo mb-2">Trabajos a realizar</h4>
        {orden.servicios.length === 0 ? (
          <p className="mb-5 text-sm text-contenido-secundario">Sin servicios.</p>
        ) : (
          <table className="tabla mb-5">
            <thead><tr><th>Servicio</th><th className="text-right">Cant.</th><th className="text-right">Subtotal</th></tr></thead>
            <tbody>
              {orden.servicios.map((s) => (
                <tr key={s.id}>
                  <td>{s.nombre} {s.es_adicional && <span className="badge bg-superficie-alerta-100 text-contenido-alerta-800">Adicional</span>}</td>
                  <td className="text-right">{s.cantidad}</td>
                  <td className="text-right font-medium">{formatoMoneda(s.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h4 className="panel-titulo mb-2">Repuestos e insumos</h4>
        {orden.repuestos.length === 0 ? (
          <p className="mb-5 text-sm text-contenido-secundario">Sin repuestos.</p>
        ) : (
          <>
            <RepuestosDetalleOt repuestos={orden.repuestos} />
            <p className="mb-5 mt-2 flex items-center gap-1.5 text-xs text-contenido-secundario">
              <Package aria-hidden="true" className="h-3.5 w-3.5" />
              {orden.stock_devuelto ? 'Los repuestos previamente descontados volvieron al stock al cancelar.'
                : orden.repuestos.some((r) => r.estado_stock === 'reservado') ? 'Los repuestos están reservados para esta OT: no se pueden usar en otra y se descuentan del stock al cerrar y entregar.'
                : orden.repuestos.some((r) => r.estado_stock === 'liberado') ? 'La OT se canceló: la reserva de repuestos se liberó y volvieron a estar disponibles.'
                : orden.repuestos.some((r) => !r.stock_descontado) ? 'Los repuestos pendientes se descuentan al cerrar y entregar la OT. Las líneas ya descontadas no se vuelven a consumir.'
                : 'Estas líneas ya fueron descontadas del stock.'}
            </p>
          </>
        )}

        <p className="mb-5 flex items-baseline justify-between border-t border-borde pt-3">
          <span className="font-semibold text-contenido-titulo">Total</span>
          <span className="text-2xl font-bold text-contenido-titulo">{formatoMoneda(orden.totales.total)}</span>
        </p>

        <h4 className="panel-titulo mb-2">Historial de estados</h4>
        <ol className="mb-5 space-y-2 text-sm">
          {orden.historial.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <EstadoOt estado={h.estado_nuevo} />
              <span className="text-contenido-secundario">{formatoFecha(h.fecha_hora)}</span>
              {h.observacion && <span className="w-full text-contenido sm:w-auto">{h.observacion}</span>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/**
 * inicial (opcional, lo manda el Dashboard al navegar desde otro módulo):
 *   { tab: 'por-generar', patente, mensaje } -> lista de presupuestos aprobados sin OT
 *   { tab: 'ordenes', otId }                 -> órdenes, con el detalle de esa OT abierto
 *   { tab: 'historial' }                     -> historial de OT cerradas (SCRUM-26)
 */
function OrdenesTrabajo({ inicial = null }) {
  const [activeTab, setActiveTab] = useState(inicial?.tab || 'ordenes');
  const [mensaje, setMensaje] = useState({ texto: '', tipo: 'info' });
  // vistaPrevia: link al correo cuando el envío está en modo prueba (SCRUM-158)
  const mostrar = (texto, tipo = 'info', vistaPrevia = null) => setMensaje({ texto, tipo, vistaPrevia });
  const [reenviando, setReenviando] = useState(false);
  const limpiarMensaje = () => mostrar('');

  // --- Órdenes ---
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [ordenes, setOrdenes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [adicional, setAdicional] = useState(null);

  // --- Actualizar estado (SCRUM-22) ---
  const [cambio, setCambio] = useState(null); // { destino, observacion, error }
  const [cambiando, setCambiando] = useState(false);

  // --- Generar OT (SCRUM-21) ---
  const [filtrosGenerar, setFiltrosGenerar] = useState({ patente: inicial?.patente || '', documento: '' });
  const [porGenerar, setPorGenerar] = useState([]);
  const [cargandoGenerar, setCargandoGenerar] = useState(false);
  const [aGenerar, setAGenerar] = useState(null); // { presupuesto, observaciones }
  const [generando, setGenerando] = useState(false);

  // --- Historial (SCRUM-26) ---
  const [filtrosHistorial, setFiltrosHistorial] = useState(FILTROS_HISTORIAL_VACIOS);
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  const cargarOrdenes = async (filtrosActuales = filtros) => {
    setCargando(true);
    try {
      const { estado, patente, documento } = filtrosActuales;
      const respuesta = await ordenTrabajoService.listar({
        abiertas: estado === FILTRO_ABIERTAS,
        estado: estado === FILTRO_ABIERTAS ? '' : estado,
        patente,
        documento,
      });
      setOrdenes(respuesta.data);
    } catch (error) {
      setOrdenes([]);
      mostrar(mensajeDeError(error, 'Error al consultar las órdenes de trabajo'), 'error');
    } finally {
      setCargando(false);
    }
  };

  const cargarPorGenerar = async (filtrosActuales = filtrosGenerar) => {
    setCargandoGenerar(true);
    try {
      const respuesta = await ordenTrabajoService.listarPorGenerar(filtrosActuales);
      setPorGenerar(respuesta.data);
    } catch (error) {
      setPorGenerar([]);
      mostrar(mensajeDeError(error, 'Error al consultar los presupuestos aprobados'), 'error');
    } finally {
      setCargandoGenerar(false);
    }
  };

  const cargarHistorial = async (filtrosActuales = filtrosHistorial) => {
    const { desde, hasta } = filtrosActuales;
    if (desde && hasta && desde > hasta) {
      mostrar('La fecha "desde" no puede ser posterior a la fecha "hasta".', 'error');
      return;
    }
    setCargandoHistorial(true);
    try {
      const respuesta = await ordenTrabajoService.listarHistorial(filtrosActuales);
      setHistorial(respuesta.data);
    } catch (error) {
      setHistorial([]);
      mostrar(mensajeDeError(error, 'Error al consultar el historial de órdenes de trabajo'), 'error');
    } finally {
      setCargandoHistorial(false);
    }
  };

  const abrirDetalle = async (id) => {
    try {
      const respuesta = await ordenTrabajoService.obtener(id);
      setDetalle(respuesta.data);
    } catch (error) {
      mostrar(mensajeDeError(error, 'No se pudo abrir la orden de trabajo'), 'error');
    }
  };

  // Carga inicial al abrir la pantalla, según desde dónde se haya llegado.
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- carga inicial al abrir */
  useEffect(() => {
    if (inicial?.mensaje) mostrar(inicial.mensaje, 'exito');
    if (activeTab === 'por-generar') {
      cargarPorGenerar();
    } else if (activeTab === 'historial') {
      cargarHistorial();
    } else {
      cargarOrdenes(inicial?.otId ? { ...FILTROS_VACIOS, estado: '' } : filtros);
      if (inicial?.otId) {
        setFiltros({ ...FILTROS_VACIOS, estado: '' });
        abrirDetalle(inicial.otId);
      }
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  const irAOrdenes = () => {
    setActiveTab('ordenes');
    limpiarMensaje();
    cargarOrdenes();
  };

  const irAPorGenerar = () => {
    setActiveTab('por-generar');
    limpiarMensaje();
    cargarPorGenerar();
  };

  const irADirecta = () => {
    setActiveTab('directa');
    limpiarMensaje();
  };

  // OT directa generada: se muestra en la lista de órdenes con su detalle abierto.
  const alGenerarDirecta = async (respuesta) => {
    setActiveTab('ordenes');
    setFiltros(FILTROS_VACIOS);
    await cargarOrdenes(FILTROS_VACIOS);
    setDetalle(respuesta.data);
    mostrar(`${respuesta.mensaje}.`, 'exito');
  };

  const irAHistorial = () => {
    setActiveTab('historial');
    limpiarMensaje();
    cargarHistorial();
  };

  const confirmarGeneracion = async () => {
    setGenerando(true);
    try {
      const { presupuesto, observaciones } = aGenerar;
      const respuesta = await ordenTrabajoService.generar(presupuesto.id, observaciones);
      setAGenerar(null);
      setActiveTab('ordenes');
      setFiltros(FILTROS_VACIOS);
      await cargarOrdenes(FILTROS_VACIOS);
      const avisos = respuesta.advertencias?.length ? ` Atención: ${respuesta.advertencias.join(' | ')}` : '';
      mostrar(`${respuesta.mensaje}.${avisos}`, 'exito');
    } catch (error) {
      setAGenerar(null);
      await cargarPorGenerar(); // el stock o el presupuesto pudieron cambiar mientras tanto
      mostrar(mensajeDeError(error, 'Error al generar la orden de trabajo'), 'error');
    } finally {
      setGenerando(false);
    }
  };

  const confirmarCambio = async () => {
    if (cambiando) return;
    if (cambio.destino === 'Cancelada' && !cambio.observacion.trim()) {
      setCambio({ ...cambio, error: 'Indicá el motivo de la cancelación' });
      return;
    }
    setCambiando(true);
    try {
      const respuesta = await ordenTrabajoService.actualizarEstado(detalle.id, cambio.destino, cambio.observacion);
      setDetalle(respuesta.data);
      setCambio(null);
      mostrar(respuesta.mensaje, respuesta.correo && !respuesta.correo.enviado ? 'alerta' : 'exito', respuesta.correo?.vista_previa);
      await cargarOrdenes();
      if (ESTADOS_FINALES.includes(cambio.destino)) await cargarHistorial();
    } catch (error) {
      // El COMMIT puede haber sucedido aunque se haya perdido la respuesta.
      if (cambio.destino === 'Finalizada') {
        try {
          const respuesta = await ordenTrabajoService.obtener(detalle.id);
          if (respuesta.data.estado === 'Finalizada' && respuesta.data.fecha_entrega) {
            setDetalle(respuesta.data);
            setCambio(null);
            mostrar(`La OT #${detalle.id} está cerrada y entregada. Se recuperó el resultado confirmado.`, 'exito');
            await cargarOrdenes();
            await cargarHistorial();
            return;
          }
        } catch {
          setCambio(null);
          setDetalle(null);
          mostrar('No se pudo confirmar el resultado del cierre y entrega. Volvé a consultar la OT antes de reintentar.', 'error');
          await cargarOrdenes();
          return;
        }
      }
      setCambio(null);
      mostrar(mensajeDeError(error, 'Error al actualizar el estado'), 'error');
      setDetalle(null);
      await cargarOrdenes(); // otra persona pudo haberla cambiado
    } finally {
      setCambiando(false);
    }
  };

  const accionCambio = cambio && detalle ? accionDe(cambio.destino, detalle.estado) : null;

  return (
    <div className="pagina">
      <PageHeader titulo="Órdenes de trabajo" descripcion="Generá la OT de cada presupuesto aprobado, o una OT directa para mantenimiento rápido, y seguí el avance del trabajo." />

      <div className="tabs">
        <button onClick={irAOrdenes} className={tabClase(activeTab === 'ordenes')}>
          <ClipboardList aria-hidden="true" className="h-4 w-4" /> Órdenes
        </button>
        <button onClick={irAPorGenerar} className={tabClase(activeTab === 'por-generar')}>
          <FilePlus2 aria-hidden="true" className="h-4 w-4" /> Generar OT
        </button>
        <button onClick={irADirecta} className={tabClase(activeTab === 'directa')}>
          <Zap aria-hidden="true" className="h-4 w-4" /> OT directa
        </button>
        <button onClick={irAHistorial} className={tabClase(activeTab === 'historial')}>
          <History aria-hidden="true" className="h-4 w-4" /> Historial
        </button>
      </div>

      {mensaje.texto && <Aviso tipo={mensaje.tipo}>{mensaje.texto}<VistaPreviaCorreo url={mensaje.vistaPrevia} /></Aviso>}

      {activeTab === 'ordenes' && (
        <div className="panel">
          <form
            onSubmit={(e) => { e.preventDefault(); limpiarMensaje(); cargarOrdenes(); }}
            className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-4"
          >
            <div>
              <label htmlFor="ot-estado" className="label">Estado</label>
              <select id="ot-estado" value={filtros.estado} onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })} className="field">
                <option value="">Todas</option>
                <option value={FILTRO_ABIERTAS}>Abiertas</option>
                {ESTADOS.map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            <FiltrosVehiculo prefijo="ot" filtros={filtros} onCambiar={setFiltros} />
            <BotonesFiltro onLimpiar={() => { setFiltros(FILTROS_VACIOS); limpiarMensaje(); cargarOrdenes(FILTROS_VACIOS); }} />
          </form>

          {cargando && <p className="text-sm text-contenido-secundario">Cargando órdenes...</p>}
          {!cargando && ordenes.length === 0 && <p className="vacio">No hay órdenes de trabajo para mostrar.</p>}

          {!cargando && ordenes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>OT</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                    <th className="text-right">Total</th>
                    <th><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {ordenes.map((o) => (
                    <tr key={o.id}>
                      <td data-label="OT">
                        <p className="font-semibold text-contenido-titulo">#{o.id} {o.es_directa && <MarcaDirecta />}</p>
                        <p className="text-xs text-contenido-secundario">{formatoFecha(o.fecha_generacion)}</p>
                      </td>
                      <td data-label="Vehículo">
                        <Patente valor={o.vehiculo?.patente} />
                        <p className="text-xs text-contenido-secundario">{o.vehiculo?.marca} {o.vehiculo?.modelo}</p>
                      </td>
                      <td data-label="Cliente">
                        <p className="text-contenido-fuerte">{o.cliente?.apellido}, {o.cliente?.nombre}</p>
                        <p className="text-xs text-contenido-secundario">DNI {o.cliente?.documento}</p>
                      </td>
                      <td data-label="Motivo" className="max-w-xs text-contenido">{o.motivo}</td>
                      <td data-label="Estado"><EstadoOt estado={o.estado} /></td>
                      <td data-label="Total" className="text-right font-medium text-contenido-fuerte">{formatoMoneda(o.total)}</td>
                      <td className="text-right whitespace-nowrap">
                        <button onClick={() => abrirDetalle(o.id)} className="btn btn-primary btn-sm">
                          <Eye aria-hidden="true" className="h-4 w-4" /> {ESTADOS_FINALES.includes(o.estado) ? 'Ver' : 'Ver y actualizar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'por-generar' && (
        <div className="panel">
          <form
            onSubmit={(e) => { e.preventDefault(); limpiarMensaje(); cargarPorGenerar(); }}
            className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
          >
            <FiltrosVehiculo prefijo="gen" filtros={filtrosGenerar} onCambiar={setFiltrosGenerar} />
            <BotonesFiltro onLimpiar={() => { const vacios = { patente: '', documento: '' }; setFiltrosGenerar(vacios); limpiarMensaje(); cargarPorGenerar(vacios); }} />
          </form>

          {cargandoGenerar && <p className="text-sm text-contenido-secundario">Cargando presupuestos aprobados...</p>}
          {!cargandoGenerar && porGenerar.length === 0 && <p className="vacio">No hay presupuestos aprobados esperando su orden de trabajo.</p>}

          {!cargandoGenerar && porGenerar.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>Presupuesto</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Trabajos y repuestos</th>
                    <th className="text-right">Total</th>
                    <th><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {porGenerar.map((p) => {
                    const faltaStock = p.repuestos.some((r) => !r.alcanza);
                    return (
                      <tr key={p.id}>
                        <td data-label="Presupuesto">
                          <p className="font-semibold text-contenido-titulo">#{p.id}</p>
                          <p className="text-xs text-contenido-secundario">{formatoFecha(p.fecha_hora_inicio)}</p>
                        </td>
                        <td data-label="Vehículo">
                          <Patente valor={p.vehiculo?.patente} />
                          <p className="text-xs text-contenido-secundario">{p.vehiculo?.marca} {p.vehiculo?.modelo}</p>
                        </td>
                        <td data-label="Cliente">
                          <p className="text-contenido-fuerte">{p.cliente?.apellido}, {p.cliente?.nombre}</p>
                          <p className="text-xs text-contenido-secundario">DNI {p.cliente?.documento}</p>
                        </td>
                        <td data-label="Trabajos" className="max-w-xs">
                          <ul className="space-y-0.5 text-contenido">
                            {p.servicios.map((s) => <li key={`s${s.id}`}>{s.nombre} × {s.cantidad}</li>)}
                            {p.repuestos.map((r) => (
                              <li key={`r${r.id}`} className={r.alcanza ? '' : 'font-semibold text-contenido-error-700'}>
                                {r.descripcion} × {r.cantidad}
                                {!r.alcanza && ` (disponibles ${r.stock_disponible ?? r.stock_actual}${r.stock_reservado ? `; ${r.stock_reservado} reservados en otras OT` : ''})`}
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td data-label="Total" className="text-right font-medium text-contenido-fuerte">{formatoMoneda(p.total)}</td>
                        <td className="text-right whitespace-nowrap">
                          <button
                            onClick={() => setAGenerar({ presupuesto: p, observaciones: '' })}
                            disabled={faltaStock}
                            title={faltaStock ? 'Falta stock: cargalo desde Repuestos e insumos' : 'Generar orden de trabajo'}
                            className="btn btn-primary btn-sm"
                          >
                            <FilePlus2 aria-hidden="true" className="h-4 w-4" /> Generar OT
                          </button>
                          {faltaStock && <p className="mt-1 whitespace-normal text-xs text-contenido-error-700">Falta stock</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'directa' && <OtDirecta onGenerada={alGenerarDirecta} onMensaje={mostrar} />}

      {activeTab === 'historial' && (
        <div className="panel">
          <form
            onSubmit={(e) => { e.preventDefault(); limpiarMensaje(); cargarHistorial(); }}
            className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-3"
          >
            <div>
              <label htmlFor="hist-estado" className="label">Estado</label>
              <select id="hist-estado" value={filtrosHistorial.estado} onChange={(e) => setFiltrosHistorial({ ...filtrosHistorial, estado: e.target.value })} className="field">
                <option value="">Todas</option>
                {ESTADOS_FINALES.map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            <FiltrosVehiculo prefijo="hist" filtros={filtrosHistorial} onCambiar={setFiltrosHistorial} />
            <div>
              <label htmlFor="hist-desde" className="label">Cerradas desde</label>
              <input id="hist-desde" type="date" value={filtrosHistorial.desde} onChange={(e) => setFiltrosHistorial({ ...filtrosHistorial, desde: e.target.value })} className="field" />
            </div>
            <div>
              <label htmlFor="hist-hasta" className="label">Cerradas hasta</label>
              <input id="hist-hasta" type="date" value={filtrosHistorial.hasta} onChange={(e) => setFiltrosHistorial({ ...filtrosHistorial, hasta: e.target.value })} className="field" />
            </div>
            <BotonesFiltro onLimpiar={() => { setFiltrosHistorial(FILTROS_HISTORIAL_VACIOS); limpiarMensaje(); cargarHistorial(FILTROS_HISTORIAL_VACIOS); }} />
          </form>

          {cargandoHistorial && <p className="text-sm text-contenido-secundario">Cargando historial...</p>}
          {!cargandoHistorial && historial.length === 0 && <p className="vacio">No hay órdenes de trabajo cerradas para mostrar.</p>}

          {!cargandoHistorial && historial.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>OT</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                    <th>Cierre</th>
                    <th className="text-right">Total</th>
                    <th><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {historial.map((o) => (
                    <tr key={o.id}>
                      <td data-label="OT">
                        <p className="font-semibold text-contenido-titulo">#{o.id} {o.es_directa && <MarcaDirecta />}</p>
                        <p className="text-xs text-contenido-secundario">{formatoFecha(o.fecha_generacion)}</p>
                      </td>
                      <td data-label="Vehículo">
                        <Patente valor={o.vehiculo?.patente} />
                        <p className="text-xs text-contenido-secundario">{o.vehiculo?.marca} {o.vehiculo?.modelo}</p>
                      </td>
                      <td data-label="Cliente">
                        <p className="text-contenido-fuerte">{o.cliente?.apellido}, {o.cliente?.nombre}</p>
                        <p className="text-xs text-contenido-secundario">DNI {o.cliente?.documento}</p>
                      </td>
                      <td data-label="Motivo" className="max-w-xs text-contenido">{o.motivo}</td>
                      <td data-label="Estado"><EstadoOt estado={o.estado} /></td>
                      <td data-label="Cierre" className="whitespace-nowrap text-contenido">{formatoFecha(o.fecha_cierre)}</td>
                      <td data-label="Total" className="text-right font-medium text-contenido-fuerte">{formatoMoneda(o.total)}</td>
                      <td className="text-right whitespace-nowrap">
                        <button onClick={() => abrirDetalle(o.id)} className="btn btn-secondary btn-sm">
                          <Eye aria-hidden="true" className="h-4 w-4" /> Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {aGenerar && (
        <ConfirmDialog
          tono="info"
          titulo={`Generar OT del presupuesto #${aGenerar.presupuesto.id}`}
          textoConfirmar={generando ? 'Generando...' : 'Sí, generar OT'}
          textoCancelar="Volver"
          ocupado={generando}
          onConfirmar={confirmarGeneracion}
          onCancelar={() => setAGenerar(null)}
        >
          <p>
            Vehículo <span className="font-bold uppercase text-contenido-fuerte">{aGenerar.presupuesto.vehiculo?.patente}</span> por{' '}
            <span className="font-bold text-contenido-fuerte">{formatoMoneda(aGenerar.presupuesto.total)}</span>.
          </p>
          {aGenerar.presupuesto.repuestos.length > 0 && (
            <>
              <p>Estos repuestos quedarán reservados para la OT y se descontarán del stock al cerrarla y entregarla:</p>
              <ul className="list-inside list-disc">
                {aGenerar.presupuesto.repuestos.map((r) => (
                  <li key={r.id}>{r.descripcion}: {r.cantidad} (disponibles {r.stock_disponible ?? r.stock_actual})</li>
                ))}
              </ul>
            </>
          )}
          <div>
            <label htmlFor="ot-observaciones" className="label">Observaciones</label>
            <textarea
              id="ot-observaciones"
              rows="2"
              maxLength={2000}
              value={aGenerar.observaciones}
              onChange={(e) => setAGenerar({ ...aGenerar, observaciones: e.target.value })}
              className="field"
              placeholder="Opcional"
            />
          </div>
        </ConfirmDialog>
      )}

      {detalle && !adicional && (
        <DetalleOrden
          orden={detalle}
          onCerrar={() => setDetalle(null)}
          onCambiarEstado={(destino) => setCambio({ destino, observacion: '', error: '' })}
          onAgregar={setAdicional}
          reenviando={reenviando}
          onReenviarAviso={async () => {
            setReenviando(true);
            try {
              const respuesta = await ordenTrabajoService.reenviarAvisoRetiro(detalle.id);
              mostrar(respuesta.mensaje, 'exito', respuesta.correo?.vista_previa);
            } catch (error) {
              mostrar(mensajeDeError(error, 'No se pudo reenviar el aviso'), 'error');
            } finally {
              setReenviando(false);
            }
          }}
        />
      )}

      {detalle && adicional && (
        <AdicionalOt ordenId={detalle.id} tipo={adicional}
          onClose={() => setAdicional(null)}
          onSaved={async (respuesta) => {
            setDetalle(respuesta.data); setAdicional(null);
            mostrar(respuesta.mensaje, 'exito');
            await cargarOrdenes();
          }}
        />
      )}

      {cambio && detalle && (
        <ConfirmDialog
          tono={accionCambio.tono}
          titulo={`${accionCambio.texto} #${detalle.id}`}
          textoConfirmar={cambiando ? 'Guardando...' : `Sí, ${accionCambio.texto.toLowerCase()}`}
          textoCancelar="Volver"
          ocupado={cambiando}
          onConfirmar={confirmarCambio}
          onCancelar={() => setCambio(null)}
        >
          <p>
            La OT pasa de <span className="font-bold text-contenido-fuerte">{detalle.estado}</span> a{' '}
            <span className="font-bold text-contenido-fuerte">{cambio.destino}</span>.
            {(cambio.destino === 'Finalizada' || cambio.destino === 'Cancelada') && ' Después no se puede volver a cambiar.'}
          </p>
          {cambio.destino === 'Cancelada' && detalle.repuestos.length > 0 && (
            <p>
              {!detalle.repuestos.some((r) => r.stock_descontado)
                ? 'Se libera la reserva de repuestos: vuelven a estar disponibles para otras OT.'
                : detalle.estado === 'Pendiente'
                  ? 'Solo los repuestos previamente descontados vuelven al stock. Los pendientes no modifican el stock.'
                  : 'Los repuestos previamente descontados no se devuelven automáticamente. Los pendientes no modifican el stock.'}
            </p>
          )}
          {cambio.destino === 'Lista para retirar' && (
            <p>
              {detalle.cliente?.email
                ? <>Se le avisará por correo a <span className="font-bold text-contenido-fuerte">{detalle.cliente.email}</span> que puede retirar el vehículo. Los repuestos siguen reservados hasta que se cierre y entregue.</>
                : 'El cliente no tiene email registrado: no se le puede avisar por correo. Avisale por teléfono.'}
            </p>
          )}
          {cambio.destino === 'Finalizada' && <p>Al confirmar se registran el cierre y la entrega y los repuestos reservados se descuentan del stock. Si falta stock, no se realiza ningún cambio.</p>}
          <div>
            <label htmlFor="ot-observacion" className="label">
              {cambio.destino === 'Cancelada' ? 'Motivo de la cancelación *' : 'Observación'}
            </label>
            <textarea
              id="ot-observacion"
              rows="2"
              maxLength={2000}
              value={cambio.observacion}
              onChange={(e) => setCambio({ ...cambio, observacion: e.target.value, error: '' })}
              className="field"
              placeholder={cambio.destino === 'Cancelada' ? 'Ej: El cliente retiró el vehículo' : 'Opcional'}
            />
            {cambio.error && <p role="alert" className="mt-1 text-sm font-medium text-contenido-error-700">{cambio.error}</p>}
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default OrdenesTrabajo;
