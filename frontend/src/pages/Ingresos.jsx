import { useEffect, useState } from 'react';
import { Search, RefreshCw, LogIn, Stethoscope, ClipboardCheck } from 'lucide-react';
import { ingresoService } from '../services/ingresoService';
import { Aviso, ConfirmDialog, PageHeader, Patente } from '../components/ui';

const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '-';

const inputClase = 'field';
const tabClase = (activa) => `tab ${activa ? 'tab-activa' : ''}`;

const NIVELES_COMBUSTIBLE = ['Reserva', '1/4', '1/2', '3/4', 'Lleno'];

const FORM_VACIO = { dni: '', patente: '', motivo: '', kilometraje: '', nivelCombustible: '', estadoVisual: '' };

const formatoKm = (valor) =>
  valor !== null && valor !== undefined ? `${Number(valor).toLocaleString('es-AR')} km` : '-';

const mensajeDeError = (error, porDefecto) => {
  const detalle = error.response?.data?.errores?.join(' · ');
  return `${error.response?.data?.mensaje || porDefecto}${detalle ? `: ${detalle}` : ''}`;
};

function Ingresos({ onRevisionRegistrada, tabInicial = 'registrar' }) {
  const [activeTab, setActiveTab] = useState(tabInicial);
  const [mensaje, setMensaje] = useState({ texto: '', error: false });
  const mostrar = (texto, error = false) => setMensaje({ texto, error });
  const limpiarMensaje = () => setMensaje({ texto: '', error: false });

  // --- Registrar ingreso (SCRUM-17) ---
  const [form, setForm] = useState(FORM_VACIO);
  const [cliente, setCliente] = useState(null);
  const [vehiculos, setVehiculos] = useState([]);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [confirmandoIngreso, setConfirmandoIngreso] = useState(false);
  const [guardandoIngreso, setGuardandoIngreso] = useState(false);

  // --- Registrar revisión técnica (SCRUM-18) ---
  const [filtros, setFiltros] = useState({ patente: '', documento: '' });
  const [pendientes, setPendientes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [listaConsultada, setListaConsultada] = useState(false);
  const [ingresoEnRevision, setIngresoEnRevision] = useState(null);
  const [diagnostico, setDiagnostico] = useState('');
  const [guardandoRevision, setGuardandoRevision] = useState(false);

  // --- HANDLERS REGISTRAR INGRESO ---
  const buscarCliente = async (e) => {
    e.preventDefault();
    limpiarMensaje();
    setCliente(null);
    setVehiculos([]);
    setForm({ ...form, patente: '' });
    if (!form.dni.trim()) return;

    setBuscandoCliente(true);
    try {
      const respuesta = await ingresoService.obtenerVehiculosPorDni(form.dni);
      setCliente(respuesta.cliente);
      setVehiculos(respuesta.data);
      if (respuesta.data.length === 0) {
        mostrar('El cliente no tiene vehículos registrados. Registrá uno desde el módulo de Vehículos.', true);
      }
    } catch (error) {
      mostrar(mensajeDeError(error, 'Error al buscar el cliente'), true);
    } finally {
      setBuscandoCliente(false);
    }
  };

  const vehiculoSeleccionado = vehiculos.find((v) => v.patente === form.patente);

  const solicitarConfirmacionIngreso = (e) => {
    e.preventDefault();
    if (!cliente) return mostrar('Buscá al cliente por DNI antes de registrar el ingreso', true);
    if (!form.patente) return mostrar('Seleccioná el vehículo que ingresa al taller', true);
    if (!form.motivo.trim()) return mostrar('El motivo de consulta es obligatorio', true);
    const km = Number(form.kilometraje);
    if (form.kilometraje === '' || !Number.isInteger(km) || km < 0) {
      return mostrar('El kilometraje debe ser un número entero mayor o igual a 0', true);
    }
    if (!form.nivelCombustible) return mostrar('Seleccioná el nivel de combustible', true);
    if (!form.estadoVisual.trim()) return mostrar('El estado visual inicial es obligatorio', true);
    limpiarMensaje();
    setConfirmandoIngreso(true);
  };

  const resetearFormulario = () => {
    setForm(FORM_VACIO);
    setCliente(null);
    setVehiculos([]);
  };

  const confirmarIngreso = async () => {
    setGuardandoIngreso(true);
    try {
      const respuesta = await ingresoService.registrar({
        documento: form.dni.trim(),
        patente: form.patente,
        motivo: form.motivo.trim(),
        kilometraje: Number(form.kilometraje),
        nivel_combustible: form.nivelCombustible,
        estado_visual: form.estadoVisual.trim()
      });
      resetearFormulario();
      setConfirmandoIngreso(false);
      mostrar(respuesta.mensaje);
    } catch (error) {
      setConfirmandoIngreso(false);
      mostrar(mensajeDeError(error, 'Error al registrar el ingreso'), true);
    } finally {
      setGuardandoIngreso(false);
    }
  };

  // --- HANDLERS REGISTRAR REVISIÓN ---
  const cargarPendientes = async (filtrosActuales = filtros) => {
    setCargando(true);
    try {
      const respuesta = await ingresoService.listarPendientesRevision(filtrosActuales);
      setPendientes(respuesta.data);
      setListaConsultada(true);
      if (respuesta.data.length === 0) {
        mostrar('No hay vehículos pendientes de revisión técnica');
      } else {
        limpiarMensaje();
      }
    } catch (error) {
      setPendientes([]);
      mostrar(mensajeDeError(error, 'Error al consultar los ingresos pendientes de revisión'), true);
    } finally {
      setCargando(false);
    }
  };

  const handleBuscar = (e) => {
    e.preventDefault();
    cargarPendientes(filtros);
  };

  const handleLimpiarFiltros = () => {
    const vacios = { patente: '', documento: '' };
    setFiltros(vacios);
    cargarPendientes(vacios);
  };

  const abrirRevision = (ingreso) => {
    setIngresoEnRevision(ingreso);
    setDiagnostico('');
    limpiarMensaje();
  };

  const cerrarRevision = () => {
    setIngresoEnRevision(null);
    setDiagnostico('');
  };

  const confirmarRevision = async () => {
    if (!diagnostico.trim()) return;
    setGuardandoRevision(true);
    try {
      const respuesta = await ingresoService.registrarRevision(ingresoEnRevision.id, diagnostico.trim());
      cerrarRevision();
      // Si la pantalla está dentro del Dashboard, se pasa directo a Presupuestos
      if (onRevisionRegistrada) {
        onRevisionRegistrada(respuesta.mensaje);
        return;
      }
      await cargarPendientes();
      mostrar(respuesta.mensaje);
    } catch (error) {
      cerrarRevision();
      await cargarPendientes(); // el ingreso pudo haber cambiado mientras tanto
      mostrar(mensajeDeError(error, 'Error al registrar la revisión técnica'), true);
    } finally {
      setGuardandoRevision(false);
    }
  };

  // Si se llega desde el tablero de inicio, la lista de revisión abre ya cargada.
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- carga inicial al abrir */
  useEffect(() => {
    if (tabInicial === 'revision') cargarPendientes();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  const irARegistrar = () => {
    setActiveTab('registrar');
    limpiarMensaje();
  };

  const irARevision = () => {
    setActiveTab('revision');
    limpiarMensaje();
    cargarPendientes();
  };

  // --- RENDER ---
  return (
    <div className="pagina">
      <PageHeader titulo="Ingresos" descripcion="Registrá los vehículos que llegan al taller y el resultado de su revisión." />

      <div className="tabs">
        <button onClick={irARegistrar} className={tabClase(activeTab === 'registrar')}>
          <LogIn aria-hidden="true" className="h-4 w-4" /> Registrar ingreso
        </button>
        <button onClick={irARevision} className={tabClase(activeTab === 'revision')}>
          <Stethoscope aria-hidden="true" className="h-4 w-4" /> Revisión técnica
        </button>
      </div>

      {mensaje.texto && (
        <Aviso tipo={mensaje.error ? 'error' : 'info'}>{mensaje.texto}</Aviso>
      )}

      {/* Pestaña: Registrar ingreso (SCRUM-17) */}
      {activeTab === 'registrar' && (
        <div className="panel form-angosto">
          <form onSubmit={buscarCliente} className="form-busqueda mb-4">
            <div className="flex-1">
              <label htmlFor="ing-campo-1" className="label">DNI del cliente *</label>
              <input id="ing-campo-1" type="text" required value={form.dni} onChange={(e) => setForm({ ...form, dni: e.target.value })} className={inputClase} placeholder="Ej: 35123456" />
            </div>
            <button type="submit" disabled={buscandoCliente} className="btn btn-secondary w-full sm:w-auto">
                <Search aria-hidden="true" className="h-4 w-4" /> {buscandoCliente ? 'Buscando...' : 'Buscar'}
              </button>
          </form>

          {cliente && vehiculos.length > 0 && (
            <form onSubmit={solicitarConfirmacionIngreso} className="form-grid border-t border-borde pt-4">
              <div>
                <p className="text-sm font-medium text-contenido mb-1">Cliente</p>
                <p className="text-contenido-fuerte">{cliente.apellido}, {cliente.nombre}</p>
              </div>
              <div>
                <label htmlFor="ing-campo-2" className="label">Vehículo *</label>
                <select id="ing-campo-2" value={form.patente} onChange={(e) => setForm({ ...form, patente: e.target.value })} className={inputClase}>
                  <option value="">Seleccionar...</option>
                  {vehiculos.map((v) => (
                    <option key={v.id} value={v.patente}>{v.patente} · {v.marca} {v.modelo}{v.anio ? ` (${v.anio})` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="ing-campo-3" className="label">Motivo de consulta *</label>
                <textarea id="ing-campo-3" rows="2" maxLength={2000} value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} className={inputClase} placeholder="Ej: Ruido al frenar, pierde aceite, service de los 10.000 km" />
              </div>
              <div>
                <label htmlFor="ing-campo-4" className="label">Kilometraje *</label>
                <input id="ing-campo-4" type="number" min="0" step="1" value={form.kilometraje} onChange={(e) => setForm({ ...form, kilometraje: e.target.value })} className={inputClase} placeholder="Ej: 85000" />
              </div>
              <div>
                <label htmlFor="ing-campo-5" className="label">Nivel de combustible *</label>
                <select id="ing-campo-5" value={form.nivelCombustible} onChange={(e) => setForm({ ...form, nivelCombustible: e.target.value })} className={inputClase}>
                  <option value="">Seleccionar...</option>
                  {NIVELES_COMBUSTIBLE.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="ing-campo-6" className="label">Estado visual inicial *</label>
                <textarea id="ing-campo-6" rows="3" maxLength={2000} value={form.estadoVisual} onChange={(e) => setForm({ ...form, estadoVisual: e.target.value })} className={inputClase} placeholder="Ej: Rayón en puerta trasera derecha, faro izquierdo fisurado, sin abolladuras" />
              </div>
              <div className="form-acciones md:col-span-2">
                <button type="submit" className="btn btn-primary">
                  <LogIn aria-hidden="true" className="h-4 w-4" /> Registrar ingreso
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Pestaña: Registrar revisión técnica (SCRUM-18) */}
      {activeTab === 'revision' && (
        <div className="panel">
          <form onSubmit={handleBuscar} className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <div>
              <label htmlFor="ing-campo-7" className="label">Patente</label>
              <input id="ing-campo-7" type="text" value={filtros.patente} onChange={(e) => setFiltros({ ...filtros, patente: e.target.value })} className={`${inputClase} field-patente`} placeholder="Ej: AB123CD" />
            </div>
            <div>
              <label htmlFor="ing-campo-8" className="label">DNI del cliente</label>
              <input id="ing-campo-8" type="text" value={filtros.documento} onChange={(e) => setFiltros({ ...filtros, documento: e.target.value })} className={inputClase} placeholder="Ej: 35123456" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-secondary flex-1">
                <Search aria-hidden="true" className="h-4 w-4" /> Buscar
              </button>
              <button type="button" onClick={handleLimpiarFiltros} title="Limpiar filtros" className="btn btn-secondary px-3" aria-label="Limpiar filtros">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </form>

          {cargando && <p className="text-sm text-contenido-secundario">Cargando ingresos...</p>}

          {!cargando && !listaConsultada && (
            <p className="text-sm text-contenido-secundario">Usá “Buscar” para listar los vehículos pendientes de revisión.</p>
          )}

          {!cargando && pendientes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>Ingreso</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pendientes.map((ingreso) => (
                    <tr key={ingreso.id}>
                      <td data-label="Ingreso">
                        <p className="font-semibold text-contenido-titulo">#{ingreso.id}</p>
                        <p className="text-xs text-contenido-secundario">{formatoFecha(ingreso.fecha_hora_inicio)}</p>
                      </td>
                      <td data-label="Vehículo">
                        <Patente valor={ingreso.vehiculo?.patente} />
                        <p className="text-xs text-contenido-secundario">{ingreso.vehiculo?.marca} {ingreso.vehiculo?.modelo}</p>
                        <p className="text-xs text-contenido-secundario">{formatoKm(ingreso.kilometraje)}</p>
                      </td>
                      <td data-label="Cliente">
                        <p className="text-contenido-fuerte">{ingreso.cliente?.apellido}, {ingreso.cliente?.nombre}</p>
                        <p className="text-xs text-contenido-secundario">DNI {ingreso.cliente?.documento}</p>
                      </td>
                      <td data-label="Motivo" className="max-w-xs text-contenido">{ingreso.motivo}</td>
                      <td className="text-right whitespace-nowrap">
                        <button onClick={() => abrirRevision(ingreso)} className="btn btn-primary btn-sm">
                          <ClipboardCheck aria-hidden="true" className="h-4 w-4" /> Registrar revisión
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

      {/* Modal de confirmación de ingreso */}
      {confirmandoIngreso && (
        <ConfirmDialog
          tono="info"
          titulo="Confirmar ingreso"
          textoConfirmar={guardandoIngreso ? 'Registrando...' : 'Sí, registrar'}
          ocupado={guardandoIngreso}
          onConfirmar={confirmarIngreso}
          onCancelar={() => setConfirmandoIngreso(false)}
        >
          <p>
                Vas a registrar el ingreso del vehículo{' '}
                <span className="font-bold text-contenido-fuerte uppercase">{form.patente}</span>
                {vehiculoSeleccionado && <> ({vehiculoSeleccionado.marca} {vehiculoSeleccionado.modelo})</>} de{' '}
                <span className="font-bold text-contenido-fuerte">{cliente?.apellido}, {cliente?.nombre}</span>, con{' '}
                <span className="font-bold text-contenido-fuerte">{formatoKm(form.kilometraje)}</span> y combustible{' '}
                <span className="font-bold text-contenido-fuerte">{form.nivelCombustible}</span>.
                Quedará pendiente de revisión técnica.
              </p>
        </ConfirmDialog>
      )}

      {/* Modal de revisión técnica */}
      {ingresoEnRevision && (
        <div className="modal-fondo">
          <div role="dialog" aria-modal="true" aria-labelledby="ing-revision-titulo" className="modal sm:max-w-lg">
            <div>
              <h3 id="ing-revision-titulo" className="modal-titulo mb-2">Revisión técnica del ingreso #{ingresoEnRevision.id}</h3>
              <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-contenido-apoyo">
                <Patente valor={ingresoEnRevision.vehiculo?.patente} /> {ingresoEnRevision.vehiculo?.marca} {ingresoEnRevision.vehiculo?.modelo}
              </p>
              <dl className="mb-4 space-y-1 rounded-lg bg-superficie-suave p-3 text-sm">
                <div><dt className="inline font-medium text-contenido">Motivo: </dt><dd className="inline text-contenido-apoyo">{ingresoEnRevision.motivo}</dd></div>
                <div><dt className="inline font-medium text-contenido">Kilometraje: </dt><dd className="inline text-contenido-apoyo">{formatoKm(ingresoEnRevision.kilometraje)}</dd></div>
                <div><dt className="inline font-medium text-contenido">Combustible: </dt><dd className="inline text-contenido-apoyo">{ingresoEnRevision.nivel_combustible || '-'}</dd></div>
                <div><dt className="inline font-medium text-contenido">Estado visual: </dt><dd className="inline text-contenido-apoyo">{ingresoEnRevision.estado_visual || '-'}</dd></div>
              </dl>
              <label htmlFor="ing-campo-9" className="label">Resultado de la revisión y diagnóstico preliminar *</label>
              <textarea id="ing-campo-9" rows="5" maxLength={2000} value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} className={inputClase} placeholder="Ej: Pastillas de freno delanteras gastadas al 90%, discos en buen estado" autoFocus />
              <p className="text-xs text-contenido-secundario mt-1">Una vez registrado, el ingreso queda pendiente de presupuesto y no se puede modificar.</p>
              <div className="form-acciones mt-5">
                <button type="button" onClick={cerrarRevision} disabled={guardandoRevision} className="btn btn-secondary">
                  Cancelar
                </button>
                <button onClick={confirmarRevision} disabled={guardandoRevision || !diagnostico.trim()} className="btn btn-primary">
                  {guardandoRevision ? 'Guardando...' : 'Registrar revisión'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Ingresos;