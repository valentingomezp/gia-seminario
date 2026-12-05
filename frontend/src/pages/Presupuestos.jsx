import { useState, useMemo, useEffect, useRef } from 'react';
import { Search, Trash2, PlusCircle, RefreshCw, Send, ClipboardList, History, CheckCircle2, XCircle, Calculator, FilePlus2, Mail, MailCheck, MailX } from 'lucide-react';
import { presupuestoService } from '../services/presupuestoService';
import { Aviso, ConfirmDialog, PageHeader, Patente, VistaPreviaCorreo } from '../components/ui';
import SelectorCatalogo from '../components/SelectorCatalogo';

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '-';

const redondear = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

const SITUACIONES = {
  PENDIENTE_REVISION: { texto: 'Pendiente de revisión', clase: 'border-borde-alerta-200 bg-superficie-alerta-50 text-contenido-alerta-800' },
  PENDIENTE_PRESUPUESTO: { texto: 'Pendiente de presupuesto', clase: 'border-borde-info-200 bg-superficie-info-50 text-contenido-info-800' },
  PRESUPUESTADO: { texto: 'Espera aprobación', clase: 'border-borde-exito-200 bg-superficie-exito-50 text-contenido-exito-700' }
};

const ESTADOS = {
  Aprobado: 'border-borde-exito-200 bg-superficie-exito-50 text-contenido-exito-700',
  Rechazado: 'border-borde-error-200 bg-superficie-error-50 text-contenido-error-700',
  Vencido: 'border-borde bg-superficie-suave text-contenido-apoyo'
};

const inputClase = 'field';
const tabClase = (activa) => `tab ${activa ? 'tab-activa' : ''}`;

const FORM_VACIO = {
  dni: '', patente: '', motivo: '', diagnostico: '', diasVigencia: 10
};

const formatoKm = (valor) =>
  valor !== null && valor !== undefined ? `${Number(valor).toLocaleString('es-AR')} km` : '-';

/**
 * inicial (opcional, lo manda el Dashboard al navegar desde otro módulo):
 *   { tab: 'pendientes', filtros, mensaje }  -> abre la lista ya filtrada
 *   { tab: 'nuevo', dni, patente }            -> abre "Generar presupuesto" con el cliente y el auto cargados
 */
const formatoFechaHora = (valor) => new Date(valor).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });

// SCRUM-158: muestra si el presupuesto ya se envió por correo al cliente.
function EstadoEnvio({ envio, presupuestado }) {
  if (!presupuestado) return null;
  if (!envio) {
    return <p className="mt-1 flex items-center gap-1 text-xs text-contenido-secundario"><MailX aria-hidden="true" className="h-3.5 w-3.5" /> Sin enviar por correo</p>;
  }
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-contenido-exito-700" title={`Enviado a ${envio.destinatario}${envio.cantidad > 1 ? ` · ${envio.cantidad} envíos` : ''}`}>
      <MailCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      Enviado {formatoFechaHora(envio.fecha)}{envio.modo === 'prueba' ? ' (prueba)' : ''}{envio.cantidad > 1 ? ` · ${envio.cantidad} veces` : ''}
    </p>
  );
}

function Presupuestos({ inicial = null, onVerOrdenes }) {
  const [activeTab, setActiveTab] = useState(inicial?.tab || 'pendientes');
  const [mensaje, setMensaje] = useState({ texto: '', error: false });
  // vistaPrevia: link al correo cuando el envío está en modo prueba (SCRUM-158)
  const mostrar = (texto, error = false, vistaPrevia = null) => setMensaje({ texto, error, vistaPrevia });
  const [enviandoCorreo, setEnviandoCorreo] = useState(null);
  // Presupuesto ya enviado que se quiere reenviar: se pide confirmación.
  const [aReenviar, setAReenviar] = useState(null);

  // SCRUM-158: enviar (o reenviar) el presupuesto por correo
  const pedirEnvio = (ingreso) => (ingreso.envio_correo ? setAReenviar(ingreso) : enviarPorCorreo(ingreso));
  const enviarPorCorreo = async (ingreso) => {
    setAReenviar(null);
    setEnviandoCorreo(ingreso.id);
    try {
      const respuesta = await presupuestoService.enviarPorCorreo(ingreso.id);
      // La fila muestra el nuevo envío sin volver a consultar la lista.
      if (respuesta.envio_correo) {
        setIngresos((lista) => lista.map((i) => (i.id === ingreso.id ? { ...i, envio_correo: respuesta.envio_correo } : i)));
      }
      mostrar(respuesta.mensaje, false, respuesta.correo?.vista_previa);
    } catch (error) {
      mostrar(error.response?.data?.mensaje || 'No se pudo enviar el presupuesto por correo', true);
    } finally {
      setEnviandoCorreo(null);
    }
  };
  const limpiarMensaje = () => setMensaje({ texto: '', error: false });

  // --- Ingresos pendientes (SCRUM-19) ---
  const [filtros, setFiltros] = useState(() => ({
    situacion: '', patente: '', documento: '',
    ...(inicial?.tab === 'pendientes' ? inicial.filtros : {})
  }));
  const [ingresos, setIngresos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [listaConsultada, setListaConsultada] = useState(false);

  // --- Historial (aprobados, rechazados, vencidos) ---
  const [filtrosHistorial, setFiltrosHistorial] = useState({ estado: '', patente: '', documento: '' });
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [historialConsultado, setHistorialConsultado] = useState(false);

  // --- Aprobar / rechazar (DTE) ---
  const [accion, setAccion] = useState(null); // { tipo: 'aprobar' | 'rechazar', ingreso }
  const [procesando, setProcesando] = useState(false);

  // --- Generar y emitir presupuesto (SCRUM-20) ---
  const [form, setForm] = useState(FORM_VACIO);
  const [cliente, setCliente] = useState(null);
  const [vehiculos, setVehiculos] = useState([]);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [catalogo, setCatalogo] = useState({ servicios: [], repuestos: [] });
  const [lineasServicios, setLineasServicios] = useState([]);
  const [lineasRepuestos, setLineasRepuestos] = useState([]);
  const [nuevoServicio, setNuevoServicio] = useState({ servicio_id: '', cantidad: 1, recargo_descuento: 0 });
  const [nuevoRepuesto, setNuevoRepuesto] = useState({ clave: '', cantidad: 1 });
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  // Ingreso previo del vehículo (SCRUM-17/18): si existe, motivo y diagnóstico salen de ahí
  const [ingresoPrevio, setIngresoPrevio] = useState(null);
  const [buscandoIngreso, setBuscandoIngreso] = useState(false);

  // Búsqueda mientras se escribe: se espera una pausa breve antes de consultar y se descartan
  // las respuestas de consultas anteriores que lleguen tarde.
  const temporizador = useRef(null);
  const ultimaConsulta = useRef(0);
  useEffect(() => () => clearTimeout(temporizador.current), []);
  const buscarAlEscribir = (cargar, nuevos, demora = 300) => {
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => cargar(nuevos), demora);
  };
  const cambiarFiltros = (cambios, demora) => {
    const nuevos = { ...filtros, ...cambios };
    setFiltros(nuevos);
    buscarAlEscribir(cargarIngresos, nuevos, demora);
  };
  const cambiarFiltrosHistorial = (cambios, demora) => {
    const nuevos = { ...filtrosHistorial, ...cambios };
    setFiltrosHistorial(nuevos);
    buscarAlEscribir(cargarHistorial, nuevos, demora);
  };

  // --- HANDLERS LISTADO ---
  const cargarIngresos = async (filtrosActuales = filtros) => {
    const consulta = ++ultimaConsulta.current;
    setCargando(true);
    try {
      const respuesta = await presupuestoService.listarPendientes(filtrosActuales);
      if (consulta !== ultimaConsulta.current) return;
      setIngresos(respuesta.data);
      setListaConsultada(true);
      if (respuesta.data.length === 0) {
        mostrar(respuesta.mensaje || 'No hay ingresos pendientes de revisión/presupuesto');
      } else {
        limpiarMensaje();
      }
    } catch (error) {
      if (consulta !== ultimaConsulta.current) return;
      setIngresos([]);
      mostrar(error.response?.data?.mensaje || 'Error al consultar los ingresos pendientes', true);
    } finally {
      if (consulta === ultimaConsulta.current) setCargando(false);
    }
  };

  const handleBuscar = (e) => {
    e.preventDefault();
    clearTimeout(temporizador.current);
    cargarIngresos(filtros);
  };

  const handleLimpiarFiltros = () => {
    const vacios = { situacion: '', patente: '', documento: '' };
    clearTimeout(temporizador.current);
    setFiltros(vacios);
    cargarIngresos(vacios);
  };

  // --- HANDLERS HISTORIAL ---
  const cargarHistorial = async (filtrosActuales = filtrosHistorial) => {
    const consulta = ++ultimaConsulta.current;
    setCargandoHistorial(true);
    try {
      const respuesta = await presupuestoService.listarHistorial(filtrosActuales);
      if (consulta !== ultimaConsulta.current) return;
      setHistorial(respuesta.data);
      setHistorialConsultado(true);
      if (respuesta.data.length === 0) {
        mostrar(respuesta.mensaje || 'No hay presupuestos en el historial');
      } else {
        limpiarMensaje();
      }
    } catch (error) {
      if (consulta !== ultimaConsulta.current) return;
      setHistorial([]);
      mostrar(error.response?.data?.mensaje || 'Error al consultar el historial', true);
    } finally {
      if (consulta === ultimaConsulta.current) setCargandoHistorial(false);
    }
  };

  const handleBuscarHistorial = (e) => {
    e.preventDefault();
    clearTimeout(temporizador.current);
    cargarHistorial(filtrosHistorial);
  };

  const handleLimpiarHistorial = () => {
    const vacios = { estado: '', patente: '', documento: '' };
    clearTimeout(temporizador.current);
    setFiltrosHistorial(vacios);
    cargarHistorial(vacios);
  };

  const irAHistorial = () => {
    setActiveTab('historial');
    limpiarMensaje();
    cargarHistorial();
  };

  // --- HANDLERS APROBAR / RECHAZAR ---
  const confirmarAccion = async () => {
    setProcesando(true);
    try {
      const ejecutar = accion.tipo === 'aprobar' ? presupuestoService.aprobar : presupuestoService.rechazar;
      const respuesta = await ejecutar(accion.ingreso.id);
      setAccion(null);
      // Un presupuesto aprobado sigue su camino hacia la orden de trabajo
      if (accion.tipo === 'aprobar' && onVerOrdenes) {
        onVerOrdenes({
          tab: 'por-generar',
          patente: accion.ingreso.vehiculo?.patente || '',
          mensaje: `${respuesta.mensaje}. Ya podés generar la orden de trabajo.`
        });
        return;
      }
      await cargarIngresos();
      mostrar(respuesta.mensaje);
    } catch (error) {
      setAccion(null);
      await cargarIngresos(); // el presupuesto pudo haber vencido o cambiado de estado
      mostrar(error.response?.data?.mensaje || 'Error al cambiar el estado del presupuesto', true);
    } finally {
      setProcesando(false);
    }
  };

  const irAPendientes = () => {
    setActiveTab('pendientes');
    limpiarMensaje();
    cargarIngresos();
  };

  const cargarCatalogo = async () => {
    if (catalogo.servicios.length > 0 || catalogo.repuestos.length > 0) return;
    try {
      const respuesta = await presupuestoService.obtenerCatalogo();
      setCatalogo(respuesta.data);
    } catch (error) {
      mostrar(error.response?.data?.mensaje || 'No se pudo cargar el catálogo de servicios y repuestos', true);
    }
  };

  const irANuevo = async () => {
    setActiveTab('nuevo');
    limpiarMensaje();
    await cargarCatalogo();
  };

  // --- HANDLERS NUEVO PRESUPUESTO ---

  // Trae el ingreso pendiente del vehículo y, si tiene revisión, completa motivo y diagnóstico
  const cargarIngresoPrevio = async (patente, formBase) => {
    setIngresoPrevio(null);
    if (!patente) return;
    setBuscandoIngreso(true);
    try {
      const respuesta = await presupuestoService.obtenerIngresoAbierto(patente);
      const ingreso = respuesta.data;
      setIngresoPrevio(ingreso);
      if (ingreso && ingreso.diagnostico) {
        setForm({ ...formBase, patente, motivo: ingreso.motivo || '', diagnostico: ingreso.diagnostico || '' });
        limpiarMensaje();
      } else if (ingreso) {
        setForm({ ...formBase, patente });
        mostrar(`El vehículo ${patente} tiene el ingreso #${ingreso.id} pendiente de revisión técnica. Registrá la revisión desde el módulo de Ingresos antes de presupuestar.`, true);
      } else {
        setForm({ ...formBase, patente, motivo: '', diagnostico: '' });
      }
    } catch (error) {
      setForm({ ...formBase, patente });
      mostrar(error.response?.data?.mensaje || 'No se pudo consultar el ingreso del vehículo', true);
    } finally {
      setBuscandoIngreso(false);
    }
  };

  const seleccionarVehiculo = (patente) => cargarIngresoPrevio(patente, { ...form, patente });

  // Busca al cliente y sus vehículos; si viene una patente, la selecciona y trae su ingreso
  const cargarCliente = async (dni, patente = '') => {
    limpiarMensaje();
    setCliente(null);
    setVehiculos([]);
    setIngresoPrevio(null);
    const formBase = { ...FORM_VACIO, dni, diasVigencia: form.diasVigencia };
    setForm(formBase);
    if (!dni.trim()) return;

    setBuscandoCliente(true);
    try {
      const respuesta = await presupuestoService.obtenerVehiculosPorDni(dni);
      setCliente(respuesta.cliente);
      setVehiculos(respuesta.data);
      if (respuesta.data.length === 0) {
        mostrar('El cliente no tiene vehículos registrados. Registrá uno desde el módulo de Vehículos.', true);
      } else if (patente) {
        await cargarIngresoPrevio(patente, formBase);
      }
    } catch (error) {
      mostrar(error.response?.data?.mensaje || 'Error al buscar el cliente', true);
    } finally {
      setBuscandoCliente(false);
    }
  };

  const buscarCliente = (e) => {
    e.preventDefault();
    cargarCliente(form.dni);
  };

  // Botón "Generar presupuesto" de la lista de pendientes
  const generarDesdeIngreso = async (ingreso) => {
    setActiveTab('nuevo');
    setLineasServicios([]);
    setLineasRepuestos([]);
    await cargarCatalogo();
    await cargarCliente(String(ingreso.cliente?.documento || ''), ingreso.vehiculo?.patente || '');
  };

  // Apertura con datos precargados (navegación desde otro módulo)
    // Apertura con datos precargados (navegación desde otro módulo).
  // Es una carga inicial de datos al abrir la pantalla: el linter no puede saberlo,
  // por eso se desactivan sus avisos solo en este bloque.
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!inicial) return;
    if (inicial.tab === 'pendientes') {
      cargarIngresos(filtros).then(() => {
        if (inicial.mensaje) mostrar(inicial.mensaje);
      });
    } else if (inicial.tab === 'nuevo') {
      cargarCatalogo();
      cargarCliente(inicial.dni || '', inicial.patente || '');
    }
  }, []);

  const agregarServicio = () => {
    const servicio = catalogo.servicios.find((s) => String(s.id) === String(nuevoServicio.servicio_id));
    if (!servicio) return mostrar('Seleccioná un servicio', true);

    const cantidad = Number(nuevoServicio.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      return mostrar('La cantidad del servicio debe ser un entero mayor a 0', true);
    }
    const recargo = Number(nuevoServicio.recargo_descuento || 0);
    if (!Number.isFinite(recargo) || recargo < -100 || recargo > 100) {
      return mostrar('El recargo/descuento debe estar entre -100 y 100', true);
    }
    if (lineasServicios.some((l) => l.servicio_id === servicio.id)) {
      return mostrar('Ese servicio ya está en el presupuesto', true);
    }

    setLineasServicios([...lineasServicios, {
      servicio_id: servicio.id,
      nombre: servicio.nombre,
      precio: Number(servicio.precio_base),
      cantidad,
      recargo_descuento: recargo
    }]);
    setNuevoServicio({ servicio_id: '', cantidad: 1, recargo_descuento: 0 });
    limpiarMensaje();
  };

  const agregarRepuesto = () => {
    const repuesto = catalogo.repuestos.find((r) => `${r.codigo}|${r.cuit_proveedor}` === nuevoRepuesto.clave);
    if (!repuesto) return mostrar('Seleccioná un repuesto/insumo', true);

    const cantidad = Number(nuevoRepuesto.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return mostrar('La cantidad del repuesto debe ser mayor a 0', true);
    }
    if (!repuesto.es_fraccionable && !Number.isInteger(cantidad)) {
      return mostrar(`'${repuesto.descripcion}' no es fraccionable: ingresá una cantidad entera`, true);
    }
    if (lineasRepuestos.some((l) => l.codigo === repuesto.codigo && l.cuit_proveedor === repuesto.cuit_proveedor)) {
      return mostrar('Ese repuesto/insumo ya está en el presupuesto', true);
    }

    setLineasRepuestos([...lineasRepuestos, {
      codigo: repuesto.codigo,
      cuit_proveedor: repuesto.cuit_proveedor,
      descripcion: repuesto.descripcion,
      stock: Number(repuesto.stock_disponible ?? repuesto.stock_actual),
      precio: Number(repuesto.precio_venta_unidad),
      cantidad
    }]);
    setNuevoRepuesto({ clave: '', cantidad: 1 });
    limpiarMensaje();
  };

  const quitarServicio = (servicioId) =>
    setLineasServicios(lineasServicios.filter((l) => l.servicio_id !== servicioId));

  const quitarRepuesto = (codigo, cuit) =>
    setLineasRepuestos(lineasRepuestos.filter((l) => !(l.codigo === codigo && l.cuit_proveedor === cuit)));

  // Estimación en pantalla; el total definitivo lo calcula el servidor
  const totales = useMemo(() => {
    const totalServicios = redondear(lineasServicios.reduce(
      (acc, l) => acc + l.precio * l.cantidad * (1 + l.recargo_descuento / 100), 0
    ));
    const totalRepuestos = redondear(lineasRepuestos.reduce((acc, l) => acc + l.precio * l.cantidad, 0));
    return { totalServicios, totalRepuestos, total: redondear(totalServicios + totalRepuestos) };
  }, [lineasServicios, lineasRepuestos]);

  const sinLineas = lineasServicios.length === 0 && lineasRepuestos.length === 0;

  const solicitarConfirmacion = () => {
    if (!cliente) return mostrar('Buscá al cliente por DNI antes de generar el presupuesto', true);
    if (!form.patente) return mostrar('Seleccioná el vehículo del cliente', true);
    if (ingresoPrevio && !ingresoPrevio.diagnostico) {
      return mostrar(`El ingreso #${ingresoPrevio.id} todavía no tiene revisión técnica registrada`, true);
    }
    if (!form.motivo.trim()) return mostrar('El motivo del ingreso es obligatorio', true);
    if (sinLineas) return mostrar('Agregá al menos un servicio o repuesto/insumo', true);
    const dias = Number(form.diasVigencia);
    if (!Number.isInteger(dias) || dias < 1 || dias > 90) {
      return mostrar('Los días de vigencia deben ser un entero entre 1 y 90', true);
    }
    limpiarMensaje();
    setConfirmando(true);
  };

  const resetearFormulario = () => {
    setForm(FORM_VACIO);
    setCliente(null);
    setVehiculos([]);
    setIngresoPrevio(null);
    setLineasServicios([]);
    setLineasRepuestos([]);
    setNuevoServicio({ servicio_id: '', cantidad: 1, recargo_descuento: 0 });
    setNuevoRepuesto({ clave: '', cantidad: 1 });
  };

  const confirmarEmision = async () => {
    setGuardando(true);
    try {
      const respuesta = await presupuestoService.crear({
        documento: form.dni.trim(),
        patente: form.patente,
        motivo: form.motivo.trim(),
        diagnostico: form.diagnostico.trim() || undefined,
        dias_vigencia: Number(form.diasVigencia),
        servicios: lineasServicios.map(({ servicio_id, cantidad, recargo_descuento }) => ({ servicio_id, cantidad, recargo_descuento })),
        repuestos: lineasRepuestos.map(({ codigo, cuit_proveedor, cantidad }) => ({ codigo, cuit_proveedor, cantidad }))
      });
      const advertencias = respuesta.advertencias?.length ? ` Advertencias: ${respuesta.advertencias.join(' | ')}` : '';
      const total = respuesta.data?.totales?.total;
      resetearFormulario();
      setConfirmando(false);
      mostrar(`${respuesta.mensaje} (presupuesto #${respuesta.data?.id}, total ${formatoMoneda(total)}).${advertencias}`, false, respuesta.correo?.vista_previa);
    } catch (error) {
      setConfirmando(false);
      const detalle = error.response?.data?.errores?.join(' · ');
      mostrar(`${error.response?.data?.mensaje || 'Error al generar el presupuesto'}${detalle ? `: ${detalle}` : ''}`, true);
    } finally {
      setGuardando(false);
    }
  };

  // --- RENDER ---
  return (
    <div className="pagina">
      <PageHeader titulo="Presupuestos" descripcion="Generá presupuestos y seguí su aprobación." />

      <div className="tabs">
        <button onClick={irAPendientes} className={tabClase(activeTab === 'pendientes')}>
          <ClipboardList aria-hidden="true" className="h-4 w-4" /> Ingresos pendientes
        </button>
        <button onClick={irANuevo} className={tabClase(activeTab === 'nuevo')}>
          <PlusCircle aria-hidden="true" className="h-4 w-4" /> Generar presupuesto
        </button>
        <button onClick={irAHistorial} className={tabClase(activeTab === 'historial')}>
          <History aria-hidden="true" className="h-4 w-4" /> Historial
        </button>
      </div>

      {mensaje.texto && (
        <Aviso tipo={mensaje.error ? 'error' : 'info'}>{mensaje.texto}<VistaPreviaCorreo url={mensaje.vistaPrevia} /></Aviso>
      )}

      {/* Pestaña: Ingresos pendientes (SCRUM-19) */}
      {activeTab === 'pendientes' && (
        <div className="panel">
          <form onSubmit={handleBuscar} className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-4">
            <div>
              <label htmlFor="pres-campo-1" className="label">Situación</label>
              <select id="pres-campo-1" value={filtros.situacion} onChange={(e) => cambiarFiltros({ situacion: e.target.value }, 0)} className={inputClase}>
                <option value="">Todas</option>
                <option value="PENDIENTE_REVISION">Pendiente de revisión</option>
                <option value="PENDIENTE_PRESUPUESTO">Pendiente de presupuesto</option>
                <option value="PRESUPUESTADO">Espera aprobación</option>
              </select>
            </div>
            <div>
              <label htmlFor="pres-campo-2" className="label">Patente</label>
              <input id="pres-campo-2" type="text" value={filtros.patente} onChange={(e) => cambiarFiltros({ patente: e.target.value })} autoComplete="off" className={`${inputClase} field-patente`} placeholder="Ej: AB12 (parcial)" />
            </div>
            <div>
              <label htmlFor="pres-campo-3" className="label">DNI del cliente</label>
              <input id="pres-campo-3" type="text" value={filtros.documento} onChange={(e) => cambiarFiltros({ documento: e.target.value })} inputMode="numeric" autoComplete="off" className={inputClase} placeholder="Ej: 3512 (parcial)" />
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
            <p className="text-sm text-contenido-secundario">Usá “Buscar” para listar los ingresos pendientes.</p>
          )}

          {!cargando && ingresos.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>Ingreso</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th>Situación</th>
                    <th className="text-right">Total</th>
                    <th><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {ingresos.map((ingreso) => {
                    const situacion = SITUACIONES[ingreso.situacion];
                    return (
                      <tr key={ingreso.id}>
                        <td data-label="Ingreso">
                          <p className="font-semibold text-contenido-titulo">#{ingreso.id}</p>
                          <p className="text-xs text-contenido-secundario">{formatoFecha(ingreso.fecha_hora_inicio)}</p>
                        </td>
                        <td data-label="Vehículo">
                          <Patente valor={ingreso.vehiculo?.patente} />
                          <p className="text-xs text-contenido-secundario">{ingreso.vehiculo?.marca} {ingreso.vehiculo?.modelo}</p>
                        </td>
                        <td data-label="Cliente">
                          <p className="text-contenido-fuerte">{ingreso.cliente?.apellido}, {ingreso.cliente?.nombre}</p>
                          <p className="text-xs text-contenido-secundario">DNI {ingreso.cliente?.documento}</p>
                        </td>
                        <td data-label="Motivo" className="max-w-xs">
                          <p className="text-contenido">{ingreso.motivo}</p>
                          {ingreso.diagnostico && <p className="text-xs text-contenido-secundario mt-1">Diagnóstico: {ingreso.diagnostico}</p>}
                        </td>
                        <td data-label="Situación">
                          <span className={`badge ${situacion?.clase}`}>{situacion?.texto}</span>
                          {ingreso.fecha_vigencia && <p className="text-xs text-contenido-secundario mt-1">Vigente hasta {formatoFecha(ingreso.fecha_vigencia)}</p>}
                          <EstadoEnvio envio={ingreso.envio_correo} presupuestado={ingreso.situacion === 'PRESUPUESTADO'} />
                        </td>
                        <td data-label="Total" className="text-right font-medium text-contenido-fuerte">
                          {ingreso.situacion === 'PRESUPUESTADO' ? formatoMoneda(ingreso.total) : '-'}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {ingreso.situacion === 'PENDIENTE_PRESUPUESTO' && (
                            <button onClick={() => generarDesdeIngreso(ingreso)} title="Generar presupuesto" className="btn btn-primary btn-sm">
                              <Calculator aria-hidden="true" className="h-4 w-4" /> Generar presupuesto
                            </button>
                          )}
                          {ingreso.situacion === 'PRESUPUESTADO' && (
                            <div className="flex flex-wrap justify-end gap-2 md:flex-nowrap">
                              <button onClick={() => setAccion({ tipo: 'aprobar', ingreso })} title="Aprobar" className="btn btn-success btn-sm">
                                <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> Aprobar
                              </button>
                              <button onClick={() => setAccion({ tipo: 'rechazar', ingreso })} title="Rechazar" className="btn btn-danger-soft btn-sm">
                                <XCircle aria-hidden="true" className="h-4 w-4" /> Rechazar
                              </button>
                              <button
                                onClick={() => pedirEnvio(ingreso)}
                                disabled={enviandoCorreo === ingreso.id || !ingreso.cliente?.email}
                                title={!ingreso.cliente?.email ? 'El cliente no tiene email registrado'
                                  : ingreso.envio_correo ? `Ya enviado. Reenviar a ${ingreso.cliente.email}` : `Enviar a ${ingreso.cliente.email}`}
                                aria-label={`${ingreso.envio_correo ? 'Reenviar' : 'Enviar'} por correo el presupuesto #${ingreso.id}`}
                                className="btn btn-secondary btn-sm"
                              >
                                <Mail aria-hidden="true" className="h-4 w-4" /> {enviandoCorreo === ingreso.id ? 'Enviando...' : ingreso.envio_correo ? 'Reenviar' : 'Enviar'}
                              </button>
                            </div>
                          )}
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

      {/* Pestaña: Generar y emitir presupuesto (SCRUM-20) */}
      {activeTab === 'nuevo' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="min-w-0 space-y-4">
          {/* Cliente y vehículo */}
          <div className="panel">
            <h2 className="panel-titulo mb-4">Cliente y vehículo</h2>
            <form onSubmit={buscarCliente} className="form-busqueda mb-4">
              <div className="flex-1">
                <label htmlFor="pres-campo-4" className="label">DNI del cliente *</label>
                <input id="pres-campo-4" type="text" required value={form.dni} onChange={(e) => setForm({ ...form, dni: e.target.value })} className={inputClase} placeholder="Ej: 35123456" />
              </div>
              <button type="submit" disabled={buscandoCliente} className="btn btn-secondary w-full sm:w-auto">
                  <Search aria-hidden="true" className="h-4 w-4" /> {buscandoCliente ? 'Buscando...' : 'Buscar'}
                </button>
            </form>

            {cliente && vehiculos.length > 0 && (
              <div className="form-grid border-t border-borde pt-4">
                <div>
                  <p className="text-sm font-medium text-contenido mb-1">Cliente</p>
                  <p className="text-contenido-fuerte">{cliente.apellido}, {cliente.nombre}</p>
                </div>
                <div>
                  <label htmlFor="pres-campo-5" className="label">Vehículo *</label>
                  <select id="pres-campo-5" value={form.patente} onChange={(e) => seleccionarVehiculo(e.target.value)} disabled={buscandoIngreso} className={inputClase}>
                    <option value="">Seleccionar...</option>
                    {vehiculos.map((v) => (
                      <option key={v.id} value={v.patente}>{v.patente} · {v.marca} {v.modelo}{v.anio ? ` (${v.anio})` : ''}</option>
                    ))}
                  </select>
                </div>
                {buscandoIngreso && (
                  <p className="md:col-span-2 text-sm text-contenido-secundario">Buscando el ingreso del vehículo...</p>
                )}

                {!buscandoIngreso && ingresoPrevio && ingresoPrevio.diagnostico && (
                  <div className="rounded-lg border border-borde bg-superficie-suave p-3 text-sm md:col-span-2">
                    <p className="font-semibold text-contenido-titulo mb-2">
                      Ingreso #{ingresoPrevio.id} · {formatoFecha(ingresoPrevio.fecha_hora_inicio)}
                    </p>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-contenido">
                      <div className="sm:col-span-2"><dt className="inline font-medium">Motivo: </dt><dd className="inline">{ingresoPrevio.motivo}</dd></div>
                      <div className="sm:col-span-2"><dt className="inline font-medium">Diagnóstico: </dt><dd className="inline">{ingresoPrevio.diagnostico}</dd></div>
                      <div><dt className="inline font-medium">Kilometraje: </dt><dd className="inline">{formatoKm(ingresoPrevio.kilometraje)}</dd></div>
                      <div><dt className="inline font-medium">Combustible: </dt><dd className="inline">{ingresoPrevio.nivel_combustible || '-'}</dd></div>
                      {ingresoPrevio.estado_visual && (
                        <div className="sm:col-span-2"><dt className="inline font-medium">Estado visual: </dt><dd className="inline">{ingresoPrevio.estado_visual}</dd></div>
                      )}
                    </dl>
                  </div>
                )}

                {!buscandoIngreso && !ingresoPrevio && form.patente && (
                  <>
                    <div className="md:col-span-2">
                      <label htmlFor="pres-campo-6" className="label">Motivo del ingreso *</label>
                      <textarea id="pres-campo-6" rows="2" value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} className={inputClase} placeholder="Ej: Ruido al frenar" />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="pres-campo-7" className="label">Diagnóstico</label>
                      <textarea id="pres-campo-7" rows="2" value={form.diagnostico} onChange={(e) => setForm({ ...form, diagnostico: e.target.value })} className={inputClase} placeholder="Opcional" />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Servicios */}
          <div className="panel">
            <h2 className="panel-titulo mb-4">Servicios</h2>
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-6 sm:items-end">
              <div className="sm:col-span-3">
                <SelectorCatalogo etiqueta="Servicio" placeholder="Escribí el nombre del servicio"
                  ayudaId="pres-servicio-ayuda"
                  value={nuevoServicio.servicio_id}
                  onChange={(servicio_id) => setNuevoServicio({ ...nuevoServicio, servicio_id })}
                  opciones={catalogo.servicios.map((s) => ({
                    value: String(s.id), texto: `${s.nombre} — ${formatoMoneda(s.precio_base)}`
                  }))} />
              </div>
              <div>
                <label htmlFor="pres-campo-9" className="label">Cantidad</label>
                <input id="pres-campo-9" type="number" min="1" step="1" value={nuevoServicio.cantidad} onChange={(e) => setNuevoServicio({ ...nuevoServicio, cantidad: e.target.value })} className={inputClase} />
              </div>
              <div>
                <label htmlFor="pres-campo-10" className="label">Recargo / desc. %</label>
                <input id="pres-campo-10" type="number" min="-100" max="100" step="0.01" value={nuevoServicio.recargo_descuento} onChange={(e) => setNuevoServicio({ ...nuevoServicio, recargo_descuento: e.target.value })} className={inputClase} />
              </div>
              <div>
                <button type="button" onClick={agregarServicio} className="btn btn-secondary w-full">
                  <PlusCircle aria-hidden="true" className="h-4 w-4" /> Agregar
                </button>
              </div>
            </div>

            <p id="pres-servicio-ayuda" className="-mt-2 mb-4 text-xs text-contenido-secundario">Escribí para buscar o elegí de la lista. Usá las flechas y Enter para seleccionar.</p>

            {lineasServicios.length === 0 ? (
              <p className="text-sm text-contenido-secundario">Todavía no agregaste servicios.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla tabla-cards">
                  <thead>
                    <tr>
                      <th>Servicio</th>
                      <th className="text-right">Precio</th>
                      <th className="text-right">Cant.</th>
                      <th className="text-right">Rec./desc.</th>
                      <th className="text-right">Subtotal</th>
                      <th><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineasServicios.map((l) => (
                      <tr key={l.servicio_id}>
                        <td data-label="Servicio" className="text-contenido-fuerte">{l.nombre}</td>
                        <td data-label="Precio" className="text-right">{formatoMoneda(l.precio)}</td>
                        <td data-label="Cant." className="text-right">{l.cantidad}</td>
                        <td data-label="Rec./desc." className="text-right">{l.recargo_descuento}%</td>
                        <td data-label="Subtotal" className="text-right font-medium">{formatoMoneda(l.precio * l.cantidad * (1 + l.recargo_descuento / 100))}</td>
                        <td className="text-right">
                          <button onClick={() => quitarServicio(l.servicio_id)} type="button" title="Quitar" aria-label="Quitar" className="btn btn-danger-soft btn-icon"><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Repuestos e insumos */}
          <div className="panel">
            <h2 className="panel-titulo mb-4">Repuestos e insumos</h2>
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-6 sm:items-end">
              <div className="sm:col-span-4">
                <SelectorCatalogo etiqueta="Repuesto / insumo" placeholder="Escribí código, descripción o CUIT del proveedor"
                  ayudaId="pres-repuesto-ayuda"
                  value={nuevoRepuesto.clave}
                  onChange={(clave) => setNuevoRepuesto({ ...nuevoRepuesto, clave })}
                  opciones={catalogo.repuestos.map((r) => ({
                    value: `${r.codigo}|${r.cuit_proveedor}`,
                    texto: `${r.codigo} · ${r.descripcion} · CUIT ${r.cuit_proveedor} — ${formatoMoneda(r.precio_venta_unidad)} (disponible: ${Number(r.stock_disponible ?? r.stock_actual)})`
                  }))} />
              </div>
              <div>
                <label htmlFor="pres-campo-12" className="label">Cantidad</label>
                <input id="pres-campo-12" type="number" min="0" step="any" value={nuevoRepuesto.cantidad} onChange={(e) => setNuevoRepuesto({ ...nuevoRepuesto, cantidad: e.target.value })} className={inputClase} />
              </div>
              <div>
                <button type="button" onClick={agregarRepuesto} className="btn btn-secondary w-full">
                  <PlusCircle aria-hidden="true" className="h-4 w-4" /> Agregar
                </button>
              </div>
            </div>

            <p id="pres-repuesto-ayuda" className="-mt-2 mb-4 text-xs text-contenido-secundario">Escribí para buscar o elegí de la lista. Usá las flechas y Enter para seleccionar.</p>

            {lineasRepuestos.length === 0 ? (
              <p className="text-sm text-contenido-secundario">Todavía no agregaste repuestos ni insumos.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla tabla-cards">
                  <thead>
                    <tr>
                      <th>Repuesto / insumo</th>
                      <th className="text-right">Precio</th>
                      <th className="text-right">Cant.</th>
                      <th className="text-right">Subtotal</th>
                      <th><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineasRepuestos.map((l) => (
                      <tr key={`${l.codigo}|${l.cuit_proveedor}`} className="border-b border-separador">
                        <td data-label="Repuesto / insumo" className="text-contenido-fuerte">
                          {l.codigo} · {l.descripcion}
                          {l.cantidad > l.stock && <span className="ml-2 text-xs text-contenido-alerta-700">Stock insuficiente ({l.stock})</span>}
                        </td>
                        <td data-label="Precio" className="text-right">{formatoMoneda(l.precio)}</td>
                        <td data-label="Cant." className="text-right">{l.cantidad}</td>
                        <td data-label="Subtotal" className="text-right font-medium">{formatoMoneda(l.precio * l.cantidad)}</td>
                        <td className="text-right">
                          <button onClick={() => quitarRepuesto(l.codigo, l.cuit_proveedor)} type="button" title="Quitar" aria-label="Quitar" className="btn btn-danger-soft btn-icon"><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          </div>

          {/* Resumen y emisión */}
          <aside className="panel lg:sticky lg:top-6">
            <h2 className="panel-titulo mb-4">Resumen</h2>
            <dl className="space-y-2 text-sm text-contenido-apoyo">
              <div className="flex justify-between gap-4"><dt>Servicios</dt><dd className="font-medium text-contenido-titulo">{formatoMoneda(totales.totalServicios)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Repuestos e insumos</dt><dd className="font-medium text-contenido-titulo">{formatoMoneda(totales.totalRepuestos)}</dd></div>
              <div className="flex items-baseline justify-between gap-4 border-t border-borde pt-3 text-contenido-titulo"><dt className="font-semibold">Total</dt><dd className="text-2xl font-bold">{formatoMoneda(totales.total)}</dd></div>
            </dl>
            <div className="mt-4">
              <label htmlFor="pres-vigencia" className="label">Vigencia (días)</label>
              <input id="pres-vigencia" type="number" min="1" max="90" step="1" value={form.diasVigencia} onChange={(e) => setForm({ ...form, diasVigencia: e.target.value })} className={inputClase} />
            </div>
            <button type="button" onClick={solicitarConfirmacion} className="btn btn-primary mt-4 w-full">
              <Send aria-hidden="true" className="h-4 w-4" /> Generar presupuesto
            </button>
          </aside>
        </div>
      )}

      {/* Pestaña: Historial */}
      {activeTab === 'historial' && (
        <div className="panel">
          <form onSubmit={handleBuscarHistorial} className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-4">
            <div>
              <label htmlFor="pres-campo-14" className="label">Estado</label>
              <select id="pres-campo-14" value={filtrosHistorial.estado} onChange={(e) => cambiarFiltrosHistorial({ estado: e.target.value }, 0)} className={inputClase}>
                <option value="">Todos</option>
                <option value="Aprobado">Aprobado</option>
                <option value="Rechazado">Rechazado</option>
                <option value="Vencido">Vencido</option>
              </select>
            </div>
            <div>
              <label htmlFor="pres-campo-15" className="label">Patente</label>
              <input id="pres-campo-15" type="text" value={filtrosHistorial.patente} onChange={(e) => cambiarFiltrosHistorial({ patente: e.target.value })} autoComplete="off" className={`${inputClase} field-patente`} placeholder="Ej: AB12 (parcial)" />
            </div>
            <div>
              <label htmlFor="pres-campo-16" className="label">DNI del cliente</label>
              <input id="pres-campo-16" type="text" value={filtrosHistorial.documento} onChange={(e) => cambiarFiltrosHistorial({ documento: e.target.value })} inputMode="numeric" autoComplete="off" className={inputClase} placeholder="Ej: 3512 (parcial)" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-secondary flex-1">
                <Search aria-hidden="true" className="h-4 w-4" /> Buscar
              </button>
              <button type="button" onClick={handleLimpiarHistorial} title="Limpiar filtros" className="btn btn-secondary px-3" aria-label="Limpiar filtros">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </form>

          {cargandoHistorial && <p className="text-sm text-contenido-secundario">Cargando historial...</p>}

          {!cargandoHistorial && !historialConsultado && (
            <p className="text-sm text-contenido-secundario">Usá “Buscar” para listar el historial.</p>
          )}

          {!cargandoHistorial && historial.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tabla tabla-cards">
                <thead>
                  <tr>
                    <th>Presupuesto</th>
                    <th>Vehículo</th>
                    <th>Cliente</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                    <th className="text-right">Total</th>
                    <th>Orden de trabajo</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.map((p) => (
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
                      <td data-label="Motivo" className="max-w-xs text-contenido">{p.motivo}</td>
                      <td data-label="Estado">
                        <span className={`badge ${ESTADOS[p.estado] || ''}`}>{p.estado}</span>
                      </td>
                      <td data-label="Total" className="text-right font-medium text-contenido-fuerte">{formatoMoneda(p.total)}</td>
                      <td data-label="Orden de trabajo" className="whitespace-nowrap">
                        {p.orden_trabajo_id && (
                          <button type="button" onClick={() => onVerOrdenes?.({ tab: 'ordenes', otId: p.orden_trabajo_id })} className="btn-link">
                            OT #{p.orden_trabajo_id}
                          </button>
                        )}
                        {!p.orden_trabajo_id && p.estado === 'Aprobado' && (
                          <button type="button" onClick={() => onVerOrdenes?.({ tab: 'por-generar', patente: p.vehiculo?.patente || '' })} className="btn btn-primary btn-sm">
                            <FilePlus2 aria-hidden="true" className="h-4 w-4" /> Generar OT
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SCRUM-158: confirmar el reenvío de un presupuesto que ya se envió */}
      {aReenviar && (
        <ConfirmDialog
          tono="info"
          titulo="Este presupuesto ya se envió"
          textoConfirmar="Sí, reenviar"
          ocupado={enviandoCorreo === aReenviar.id}
          onConfirmar={() => enviarPorCorreo(aReenviar)}
          onCancelar={() => setAReenviar(null)}
        >
          <p>
            El presupuesto #{aReenviar.id} se envió el <span className="font-bold text-contenido-fuerte">{formatoFechaHora(aReenviar.envio_correo.fecha)}</span> a{' '}
            <span className="font-bold text-contenido-fuerte">{aReenviar.envio_correo.destinatario}</span>
            {aReenviar.envio_correo.cantidad > 1 && ` (${aReenviar.envio_correo.cantidad} envíos en total)`}.
          </p>
          <p>¿Querés enviárselo de nuevo a {aReenviar.cliente?.email}?</p>
        </ConfirmDialog>
      )}

      {/* Modal de aprobar / rechazar */}
      {accion && (
        <ConfirmDialog
          tono={accion.tipo === 'aprobar' ? 'exito' : 'peligro'}
          titulo={accion.tipo === 'aprobar' ? 'Confirmar aprobación' : 'Confirmar rechazo'}
          textoConfirmar={procesando ? 'Procesando...' : accion.tipo === 'aprobar' ? 'Sí, aprobar' : 'Sí, rechazar'}
          ocupado={procesando}
          onConfirmar={confirmarAccion}
          onCancelar={() => setAccion(null)}
        >
          <p>
                ¿Seguro que querés {accion.tipo === 'aprobar' ? 'aprobar' : 'rechazar'} el presupuesto{' '}
                <span className="font-bold text-contenido-fuerte">#{accion.ingreso.id}</span> de{' '}
                <span className="font-bold text-contenido-fuerte uppercase">{accion.ingreso.vehiculo?.patente}</span> por{' '}
                <span className="font-bold text-contenido-fuerte">{formatoMoneda(accion.ingreso.total)}</span>?
                Esta acción no se puede deshacer.
              </p>
        </ConfirmDialog>
      )}

      {/* Modal de confirmación */}
      {confirmando && (
        <ConfirmDialog
          tono="info"
          titulo="Confirmar presupuesto"
          textoConfirmar={guardando ? 'Generando...' : 'Sí, generar'}
          ocupado={guardando}
          onConfirmar={confirmarEmision}
          onCancelar={() => setConfirmando(false)}
        >
          <p>
                Vas a generar el presupuesto del vehículo <span className="font-bold text-contenido-fuerte uppercase">{form.patente}</span> por{' '}
                <span className="font-bold text-contenido-fuerte">{formatoMoneda(totales.total)}</span>, con {form.diasVigencia} días de vigencia.
                Los precios quedan fijados a hoy.
              </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Presupuestos;
