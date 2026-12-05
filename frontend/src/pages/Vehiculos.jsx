import { Fragment, useEffect, useRef, useState } from 'react';
import { Trash2, PlusCircle, Edit, ChevronDown, ChevronRight } from 'lucide-react';
import axios from 'axios';
import { vehiculoService } from '../services/vehiculoService';
import api from '../services/api';
import { API_URL } from '../services/apiUrl';
import { Aviso, ConfirmDialog, Dato, PageHeader, Patente } from '../components/ui';
import FichaVehiculo from '../components/FichaVehiculo';
import { normalizarPatente, validarDatosVehiculo } from '../utils/vehiculos';

// Mensaje del servidor con el detalle de cada error de validación.
const mensajeDeError = (error, porDefecto) => {
  const datos = error.response?.data;
  const detalle = Array.isArray(datos?.errores) && datos.errores.length ? `: ${datos.errores.join(' · ')}` : '';
  return `${datos?.mensaje || porDefecto}${detalle}`;
};

function ErrorCampo({ id, mensaje }) {
  if (!mensaje) return null;
  return <p id={id} className="mt-1 text-sm text-contenido-error-700">{mensaje}</p>;
}

// Datos del vehículo, propietario y ficha técnica (SCRUM-44), desplegados debajo de su fila.
function DetalleVehiculo({ vehiculo, onVerOrden }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section>
          <h2 className="panel-titulo mb-3">Datos del vehículo</h2>
          <dl className="grid grid-cols-2 gap-4">
            <Dato etiqueta="Marca">{vehiculo.marca}</Dato>
            <Dato etiqueta="Modelo">{vehiculo.modelo}</Dato>
            <Dato etiqueta="Año">{vehiculo.anio || 'Sin datos'}</Dato>
            <Dato etiqueta="Color">{vehiculo.color || 'Sin datos'}</Dato>
          </dl>
        </section>
        {vehiculo.cliente && (
          <section>
            <h2 className="panel-titulo mb-3">Propietario</h2>
            <dl className="grid grid-cols-2 gap-4">
              <Dato etiqueta="Nombre">{vehiculo.cliente.nombre} {vehiculo.cliente.apellido}</Dato>
              <Dato etiqueta="DNI">{vehiculo.cliente.documento}</Dato>
              <Dato etiqueta="Teléfono">{vehiculo.cliente.telefono || 'No registrado'}</Dato>
              <Dato etiqueta="Email">{vehiculo.cliente.email || 'No registrado'}</Dato>
            </dl>
          </section>
        )}
      </div>
      <div className="mt-6 border-t border-borde pt-6">
        <FichaVehiculo patente={vehiculo.patente} onVerOrden={onVerOrden} />
      </div>
    </>
  );
}

function Vehiculos({ onVerOrden }) {
  const [modal, setModal] = useState(null);
  const [mensaje, setMensaje] = useState('');
  const [revision, setRevision] = useState(0);
  const [procesando, setProcesando] = useState(false);
  const [erroresCampos, setErroresCampos] = useState({});
  // Al corregir un campo se borra su error.
  const limpiarError = (campo) => setErroresCampos((actual) => (actual[campo] ? { ...actual, [campo]: undefined } : actual));

  // Estados Alta
  const [nuevoVehiculo, setNuevoVehiculo] = useState({
    patente: '', marca: '', modelo: '', anio: '', color: '', documento: ''
  });
  const [clientes, setClientes] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [cargandoClientes, setCargandoClientes] = useState(true);
  const [errorClientes, setErrorClientes] = useState('');
  const [clientesAbiertos, setClientesAbiertos] = useState(false);
  const [indiceCliente, setIndiceCliente] = useState(-1);

  useEffect(() => {
    if (modal !== 'registrar') return;
    let vigente = true;
    const cargarClientes = async () => {
      setCargandoClientes(true);
      setErrorClientes('');
      try {
        const response = await api.get('/clientes');
        if (!vigente) return;
        setClientes(response.data);
        setNuevoVehiculo((actual) => ({
          ...actual,
          documento: response.data.some((cliente) => cliente.documento === actual.documento) ? actual.documento : ''
        }));
      } catch (error) {
        if (vigente) setErrorClientes(error.response?.data?.mensaje || 'Error al cargar los clientes');
      } finally {
        if (vigente) setCargandoClientes(false);
      }
    };
    cargarClientes();
    return () => { vigente = false; };
  }, [modal]);

  const clientesFiltrados = clientes.filter((cliente) => {
    const busqueda = busquedaCliente.trim().toLowerCase();
    return `${cliente.nombre} ${cliente.apellido} — DNI ${cliente.documento || ''}`.toLowerCase().includes(busqueda) ||
      (cliente.documento || '').includes(busqueda);
  });
  const clienteSeleccionado = nuevoVehiculo.documento && clientes.find((cliente) => cliente.documento === nuevoVehiculo.documento);

  const seleccionarCliente = (cliente) => {
    setNuevoVehiculo((actual) => ({ ...actual, documento: cliente.documento }));
    limpiarError('documento');
    setBusquedaCliente(`${cliente.nombre} ${cliente.apellido} — DNI ${cliente.documento}`);
    setClientesAbiertos(false);
    setIndiceCliente(-1);
  };

  const handleTecladoCliente = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setClientesAbiertos(true);
      const siguiente = clientesFiltrados.length === 0 ? -1 : e.key === 'ArrowDown'
        ? Math.min(indiceCliente + 1, clientesFiltrados.length - 1)
        : Math.max(indiceCliente - 1, 0);
      setIndiceCliente(siguiente);
      e.currentTarget.parentElement.querySelectorAll('[role="option"]')[siguiente]?.scrollIntoView?.({ block: 'nearest' });
    } else if (e.key === 'Enter' && clientesAbiertos) {
      e.preventDefault();
      const cliente = clientesFiltrados[indiceCliente];
      if (cliente?.documento) seleccionarCliente(cliente);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setClientesAbiertos(false);
      setIndiceCliente(-1);
    }
  };

  // Estados Modificación por Dominio
  const [vehiculoAModificar, setVehiculoAModificar] = useState(null);
  const [formDataModificar, setFormDataModificar] = useState({
    patente: '', marca: '', modelo: '', anio: '', color: '', documento: ''
  });
  const [cargandoModificacion, setCargandoModificacion] = useState(false);

  // Estado de confirmación de baja
  const [vehiculoAEliminar, setVehiculoAEliminar] = useState(null);

  // Estados Consultar por Dominio
  const [patenteBusqueda, setPatenteBusqueda] = useState('');
  const [vehiculoEncontrado, setVehiculoEncontrado] = useState(null);
  const [listaVehiculos, setListaVehiculos] = useState([]);
  const [filtroMarca, setFiltroMarca] = useState('');
  const [filtroModelo, setFiltroModelo] = useState('');
  const [cargandoLista, setCargandoLista] = useState(true);
  const [errorLista, setErrorLista] = useState('');
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState('');
  const consultaDetalle = useRef(0);
  const refDetalle = useRef(null);

  // Patente cuyo detalle está desplegado en la lista.
  const [abierta, setAbierta] = useState(null);

  // SCRUM-44: al desplegar la ficha, se la acerca a la vista si quedó fuera.
  useEffect(() => {
    if (vehiculoEncontrado) refDetalle.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [vehiculoEncontrado]);

  useEffect(() => {
    let vigente = true;
    const cargarVehiculos = async () => {
      setCargandoLista(true);
      setErrorLista('');
      setListaVehiculos([]);
      try {
        const resultado = await vehiculoService.obtenerVehiculos();
        if (vigente) setListaVehiculos(resultado.data);
      } catch (error) {
        if (vigente) setErrorLista(error.response?.data?.mensaje || 'Error al cargar los vehículos');
      } finally {
        if (vigente) setCargandoLista(false);
      }
    };
    cargarVehiculos();
    return () => {
      vigente = false;
      consultaDetalle.current += 1;
    };
  }, [revision]);

  // Los tres filtros se aplican mientras se escribe; la patente admite coincidencias parciales.
  const filtrar = (lista, patente) => lista.filter((vehiculo) =>
    normalizarPatente(vehiculo.patente).includes(normalizarPatente(patente)) &&
    vehiculo.marca.toLowerCase().includes(filtroMarca.trim().toLowerCase()) &&
    vehiculo.modelo.toLowerCase().includes(filtroModelo.trim().toLowerCase())
  );
  const vehiculosFiltrados = filtrar(listaVehiculos, patenteBusqueda);

  const cerrarDetalle = () => {
    consultaDetalle.current += 1;
    setAbierta(null);
    setVehiculoEncontrado(null);
    setErrorDetalle('');
    setCargandoDetalle(false);
  };

  const alternarDetalle = (patente) => {
    if (abierta === patente) cerrarDetalle();
    else consultarVehiculo(patente);
  };

  // Al escribir la patente completa de un único vehículo, su detalle se despliega solo.
  const cambiarPatente = (valor) => {
    setPatenteBusqueda(valor);
    const coincidencias = filtrar(listaVehiculos, valor);
    if (coincidencias.length === 1 && normalizarPatente(coincidencias[0].patente) === normalizarPatente(valor)) {
      if (abierta !== coincidencias[0].patente) consultarVehiculo(coincidencias[0].patente);
    }
  };

  // --- HANDLERS ALTA ---
  const handleRegistrar = async (e) => {
    e.preventDefault();
    if (procesando || cargandoClientes || errorClientes) return;
    const errores = validarDatosVehiculo(nuevoVehiculo);
    setErroresCampos(errores);
    if (Object.keys(errores).length) {
      setMensaje('Revisá los datos marcados: ' + Object.values(errores).join(' '));
      return;
    }
    setProcesando(true);
    setMensaje('');
    try {
      const response = await axios.post(`${API_URL}/vehiculos`, { ...nuevoVehiculo, patente: normalizarPatente(nuevoVehiculo.patente) });
      setMensaje(response.data.mensaje);
      setNuevoVehiculo({ patente: '', marca: '', modelo: '', anio: '', color: '', documento: '' });
      setModal(null);
      cerrarDetalle();
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'Error al registrar vehículo'));
    } finally {
      setProcesando(false);
    }
  };

  // --- HANDLERS MODIFICACIÓN (PUT) ---
  const handleBuscarParaModificar = async (patente) => {
    setMensaje('');
    setVehiculoAModificar(null);
    setCargandoModificacion(true);

    try {
      const resultado = await vehiculoService.obtenerPorPatente(patente);
      const vehiculo = resultado.data;
      setVehiculoAModificar(vehiculo);
      setFormDataModificar({
        patente: vehiculo.patente || '',
        marca: vehiculo.marca || '',
        modelo: vehiculo.modelo || '',
        anio: vehiculo.anio || '',
        color: vehiculo.color || '',
        documento: vehiculo.cliente?.documento || ''
      });
      setErroresCampos({});
      setModal('modificar');
    } catch (error) {
      setMensaje(error.response?.data?.mensaje || 'No se encontró el vehículo para modificar');
    } finally {
      setCargandoModificacion(false);
    }
  };

  const handleModificarSubmit = async (e) => {
    e.preventDefault();
    if (cargandoModificacion) return;
    const errores = validarDatosVehiculo(formDataModificar, { alta: false });
    setErroresCampos(errores);
    if (Object.keys(errores).length) {
      setMensaje('Revisá los datos marcados: ' + Object.values(errores).join(' '));
      return;
    }
    setMensaje('');
    setCargandoModificacion(true);

    try {
      const resultado = await vehiculoService.modificarVehiculo(vehiculoAModificar.id, formDataModificar);
      setMensaje(resultado.mensaje || 'Vehículo actualizado exitosamente');
      setVehiculoAModificar(null);
      setModal(null);
      cerrarDetalle();
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'Error al actualizar el vehículo'));
    } finally {
      setCargandoModificacion(false);
    }
  };

  // --- HANDLERS BAJA ---
  const confirmarBaja = async () => {
    if (procesando) return;
    setProcesando(true);
    setMensaje('');
    try {
      const response = await axios.delete(`${API_URL}/vehiculos/${vehiculoAEliminar.id}`);
      setMensaje(response.data.mensaje);
      cerrarDetalle();
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'Error al dar de baja'));
    } finally {
      setVehiculoAEliminar(null);
      setProcesando(false);
    }
  };

  // --- HANDLERS CONSULTA ---
  const consultarVehiculo = async (patente) => {
    const consultaId = ++consultaDetalle.current;
    setAbierta(patente);
    setMensaje('');
    setVehiculoEncontrado(null);
    setErrorDetalle('');
    setCargandoDetalle(true);

    try {
      const resultado = await vehiculoService.obtenerPorPatente(patente);
      if (consultaId === consultaDetalle.current) setVehiculoEncontrado(resultado.data);
    } catch (error) {
      if (consultaId === consultaDetalle.current) setErrorDetalle(error.response?.data?.mensaje || 'Error al consultar el vehículo');
    } finally {
      if (consultaId === consultaDetalle.current) setCargandoDetalle(false);
    }
  };

  return (
    <div className="pagina">
      <PageHeader titulo="Vehículos" descripcion="Consultá, registrá y actualizá los vehículos del taller.">
        <button type="button" disabled={cargandoDetalle || cargandoModificacion || procesando} onClick={() => { setModal('registrar'); setMensaje(''); setErroresCampos({}); setBusquedaCliente(''); setNuevoVehiculo((actual) => ({ ...actual, documento: '' })); setClientesAbiertos(false); setIndiceCliente(-1); setCargandoClientes(true); }} className="btn btn-primary">
          <PlusCircle aria-hidden="true" className="h-4 w-4" /> Nuevo vehículo
        </button>
      </PageHeader>
      {mensaje && !modal && <Aviso>{mensaje}</Aviso>}
      {cargandoModificacion && !modal && <p className="vacio" role="status">Cargando datos para modificar...</p>}
      <div className="panel">
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="veh-filtro-patente" className="label">Buscar por patente</label>
            <input id="veh-filtro-patente" type="search" value={patenteBusqueda} onChange={(e) => cambiarPatente(e.target.value)} className="field field-patente" placeholder="Ej: AB123" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="veh-filtro-marca" className="label">Filtrar por marca</label>
            <input id="veh-filtro-marca" type="search" value={filtroMarca} onChange={(e) => setFiltroMarca(e.target.value)} className="field" placeholder="Ej: Ford" />
          </div>
          <div>
            <label htmlFor="veh-filtro-modelo" className="label">Filtrar por modelo</label>
            <input id="veh-filtro-modelo" type="search" value={filtroModelo} onChange={(e) => setFiltroModelo(e.target.value)} className="field" placeholder="Ej: Fiesta" />
          </div>
        </div>

        {cargandoLista ? (
          <p className="vacio" role="status">Cargando vehículos...</p>
        ) : errorLista ? (
          <Aviso tipo="error">{errorLista}</Aviso>
        ) : listaVehiculos.length === 0 ? (
          <p className="vacio">No hay vehículos activos registrados.</p>
        ) : vehiculosFiltrados.length === 0 ? (
          <p className="vacio">No hay vehículos que coincidan con la búsqueda.</p>
        ) : (
          <div className="overflow-x-auto">
            <p className="mb-2 text-sm text-contenido-secundario" role="status">
              {vehiculosFiltrados.length === listaVehiculos.length
                ? `${listaVehiculos.length} vehículos`
                : `${vehiculosFiltrados.length} de ${listaVehiculos.length} vehículos`}
            </p>
            <table className="tabla tabla-cards">
              <caption className="sr-only">Vehículos activos registrados</caption>
              <thead>
                <tr><th scope="col">Patente</th><th scope="col">Marca</th><th scope="col">Modelo</th><th scope="col">Año</th><th scope="col">Acciones</th><th scope="col"><span className="sr-only">Ver detalle</span></th></tr>
              </thead>
              <tbody>
                {vehiculosFiltrados.map((vehiculo) => {
                  const desplegado = abierta === vehiculo.patente;
                  const Flecha = desplegado ? ChevronDown : ChevronRight;
                  return (
                    <Fragment key={vehiculo.id}>
                      <tr className={desplegado ? 'bg-superficie-suave' : ''}>
                        <td data-label="Patente"><Patente valor={vehiculo.patente} /></td>
                        <td data-label="Marca">{vehiculo.marca}</td>
                        <td data-label="Modelo">{vehiculo.modelo}</td>
                        <td data-label="Año">{vehiculo.anio || 'Sin datos'}</td>
                        <td data-label="Acciones">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={cargandoModificacion || procesando} onClick={() => handleBuscarParaModificar(vehiculo.patente)} className="btn btn-secondary" aria-label={'Modificar vehículo ' + vehiculo.patente}><Edit aria-hidden="true" className="h-4 w-4" /> Modificar</button>
                            <button type="button" disabled={cargandoModificacion || procesando} onClick={() => { setMensaje(''); setVehiculoAEliminar({ id: vehiculo.id, patente: vehiculo.patente }); }} className="btn btn-danger-soft" aria-label={'Dar de baja vehículo ' + vehiculo.patente}><Trash2 aria-hidden="true" className="h-4 w-4" /> Dar de baja</button>
                          </div>
                        </td>
                        <td className="w-10 text-right">
                          <button
                            type="button"
                            onClick={() => alternarDetalle(vehiculo.patente)}
                            aria-expanded={desplegado}
                            aria-controls={`veh-detalle-${vehiculo.id}`}
                            aria-label={`${desplegado ? 'Ocultar' : 'Ver'} detalle de ${vehiculo.patente}`}
                            title={desplegado ? 'Ocultar detalle' : 'Ver detalle'}
                            className="btn btn-secondary md:btn-icon"
                          >
                            <Flecha aria-hidden="true" className="h-4 w-4" />
                            {/* En mobile (tarjetas) la flecha va acompañada de texto */}
                            <span aria-hidden="true" className="md:hidden">{desplegado ? 'Ocultar detalle' : 'Ver detalle'}</span>
                          </button>
                        </td>
                      </tr>
                      {desplegado && (
                        <tr id={`veh-detalle-${vehiculo.id}`}>
                          <td colSpan={6} className="bg-lienzo">
                            <div ref={refDetalle} className="scroll-mt-20 p-2 sm:p-4">
                              {cargandoDetalle && <p className="vacio" role="status">Cargando detalle del vehículo...</p>}
                              {errorDetalle && <Aviso tipo="error">{errorDetalle}</Aviso>}
                              {vehiculoEncontrado && <DetalleVehiculo vehiculo={vehiculoEncontrado} onVerOrden={onVerOrden} />}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && (
        <div className="modal-fondo" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="veh-modal-titulo" className="modal sm:max-w-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="veh-modal-titulo" className="modal-titulo">{modal === 'registrar' ? 'Nuevo vehículo' : 'Modificar vehículo'}</h2>
              <button type="button" disabled={procesando || cargandoModificacion} onClick={() => { setModal(null); setVehiculoAModificar(null); setMensaje(''); }} className="btn btn-secondary" aria-label="Cerrar formulario de vehículo">Cerrar</button>
            </div>
            {mensaje && <Aviso tipo="error">{mensaje}</Aviso>}
            {modal === 'registrar' ? (
              <form onSubmit={handleRegistrar} className="form-grid" noValidate>
                <fieldset disabled={procesando} className="contents">
                  <div className="md:col-span-2 space-y-3">
                    <div>
                      <label htmlFor="veh-campo-1" className="label">Cliente *</label>
                      <input
                        id="veh-campo-1" type="text" role="combobox" required autoComplete="off"
                        aria-autocomplete="list" aria-expanded={clientesAbiertos}
                        aria-controls="veh-resultados-clientes"
                        aria-activedescendant={clientesAbiertos && indiceCliente >= 0 ? `veh-cliente-${indiceCliente}` : undefined}
                        value={busquedaCliente}
                        onChange={(e) => {
                          setBusquedaCliente(e.target.value);
                          setNuevoVehiculo((actual) => ({ ...actual, documento: '' }));
                          setClientesAbiertos(true);
                          setIndiceCliente(-1);
                        }}
                        onFocus={() => { setClientesAbiertos(true); setIndiceCliente(-1); }}
                        onBlur={() => { setClientesAbiertos(false); setIndiceCliente(-1); }}
                        onKeyDown={handleTecladoCliente}
                        disabled={cargandoClientes || !!errorClientes || clientes.length === 0}
                        className="field" placeholder="Nombre, apellido o DNI"
                        aria-invalid={Boolean(erroresCampos.documento)} aria-describedby={erroresCampos.documento ? "veh-error-documento" : undefined}
                      />
                      <ErrorCampo id="veh-error-documento" mensaje={erroresCampos.documento} />
                      {clientesAbiertos && (
                        <div className="mt-1 rounded-lg border border-borde bg-superficie shadow-sm">
                          {/* En el flujo del modal: los resultados se desplazan sin tapar ni recortar los campos. */}
                          <ul id="veh-resultados-clientes" role="listbox" aria-label="Clientes coincidentes" className="max-h-48 overflow-y-auto">
                            {clientesFiltrados.map((cliente, indice) => (
                              <li
                                key={cliente.id} id={`veh-cliente-${indice}`} role="option"
                                aria-selected={cliente.documento === nuevoVehiculo.documento}
                                aria-disabled={!cliente.documento}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => { if (cliente.documento) seleccionarCliente(cliente); }}
                                className={`px-3 py-2 text-sm ${indice === indiceCliente ? 'bg-superficie-suave' : 'hover:bg-lienzo'} ${cliente.documento ? 'cursor-pointer text-contenido-fuerte' : 'text-contenido-tenue'}`}
                              >
                                {cliente.nombre} {cliente.apellido} — DNI {cliente.documento || 'Sin datos'}
                              </li>
                            ))}
                          </ul>
                          {clientesFiltrados.length === 0 && <p className="p-3 text-sm text-contenido-secundario" role="status">No hay clientes que coincidan con la búsqueda.</p>}
                        </div>
                      )}
                    </div>
                    {cargandoClientes ? (
                      <p className="vacio" role="status">Cargando clientes...</p>
                    ) : errorClientes ? (
                      <Aviso tipo="error">{errorClientes}</Aviso>
                    ) : clientes.length === 0 ? (
                      <p className="vacio">No hay clientes activos registrados.</p>
                    ) : null}
                    {!cargandoClientes && !errorClientes && clienteSeleccionado && (
                      <p className="text-sm text-contenido" role="status">Cliente seleccionado: <strong>{clienteSeleccionado.nombre} {clienteSeleccionado.apellido}</strong> — DNI {clienteSeleccionado.documento}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="veh-campo-2" className="label">Patente *</label>
                    <input id="veh-campo-2" type="text" required maxLength={9} value={nuevoVehiculo.patente} onChange={(e) => { setNuevoVehiculo({...nuevoVehiculo, patente: e.target.value}); limpiarError('patente'); }} className="field field-patente" placeholder="AB123CD" aria-invalid={Boolean(erroresCampos.patente)} aria-describedby={erroresCampos.patente ? "veh-error-patente" : undefined} />
                    <ErrorCampo id="veh-error-patente" mensaje={erroresCampos.patente} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-3" className="label">Marca *</label>
                    <input id="veh-campo-3" type="text" required value={nuevoVehiculo.marca} onChange={(e) => { setNuevoVehiculo({...nuevoVehiculo, marca: e.target.value}); limpiarError('marca'); }} className="field" placeholder="Ford" aria-invalid={Boolean(erroresCampos.marca)} aria-describedby={erroresCampos.marca ? "veh-error-marca" : undefined} />
                    <ErrorCampo id="veh-error-marca" mensaje={erroresCampos.marca} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-4" className="label">Modelo *</label>
                    <input id="veh-campo-4" type="text" required value={nuevoVehiculo.modelo} onChange={(e) => { setNuevoVehiculo({...nuevoVehiculo, modelo: e.target.value}); limpiarError('modelo'); }} className="field" placeholder="Fiesta" aria-invalid={Boolean(erroresCampos.modelo)} aria-describedby={erroresCampos.modelo ? "veh-error-modelo" : undefined} />
                    <ErrorCampo id="veh-error-modelo" mensaje={erroresCampos.modelo} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-5" className="label">Año</label>
                    <input id="veh-campo-5" type="number" value={nuevoVehiculo.anio} onChange={(e) => { setNuevoVehiculo({...nuevoVehiculo, anio: e.target.value}); limpiarError('anio'); }} className="field" placeholder="2015" aria-invalid={Boolean(erroresCampos.anio)} aria-describedby={erroresCampos.anio ? "veh-error-anio" : undefined} />
                    <ErrorCampo id="veh-error-anio" mensaje={erroresCampos.anio} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-6" className="label">Color</label>
                    <input id="veh-campo-6" type="text" value={nuevoVehiculo.color} onChange={(e) => setNuevoVehiculo({...nuevoVehiculo, color: e.target.value})} className="field" placeholder="Rojo" />
                  </div>
                  <div className="form-acciones md:col-span-2">
                    <button type="button" disabled={procesando} onClick={() => { setModal(null); setMensaje(''); }} className="btn btn-secondary">Cancelar</button>
                    <button type="submit" disabled={procesando || cargandoClientes || !!errorClientes} className="btn btn-primary w-full md:w-auto">
                      Registrar vehículo
                    </button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <form onSubmit={handleModificarSubmit} className="form-grid" noValidate>
                <fieldset disabled={cargandoModificacion} className="contents">
                  <div>
                    <label htmlFor="veh-campo-9" className="label">Patente</label>
                    <input id="veh-campo-9" type="text" required maxLength={9} value={formDataModificar.patente} onChange={(e) => { setFormDataModificar({...formDataModificar, patente: e.target.value}); limpiarError('patente'); }} className="field field-patente" aria-invalid={Boolean(erroresCampos.patente)} aria-describedby={erroresCampos.patente ? "veh-error-patente" : undefined} />
                    <ErrorCampo id="veh-error-patente" mensaje={erroresCampos.patente} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-10" className="label">DNI del propietario</label>
                    <input id="veh-campo-10" type="text" inputMode="numeric" value={formDataModificar.documento} onChange={(e) => { setFormDataModificar({...formDataModificar, documento: e.target.value}); limpiarError('documento'); }} className="field" placeholder="DNI del nuevo dueño" aria-invalid={Boolean(erroresCampos.documento)} aria-describedby={erroresCampos.documento ? "veh-error-documento" : undefined} />
                    <ErrorCampo id="veh-error-documento" mensaje={erroresCampos.documento} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-11" className="label">Marca</label>
                    <input id="veh-campo-11" type="text" value={formDataModificar.marca} onChange={(e) => setFormDataModificar({...formDataModificar, marca: e.target.value})} className="field" />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-12" className="label">Modelo</label>
                    <input id="veh-campo-12" type="text" value={formDataModificar.modelo} onChange={(e) => setFormDataModificar({...formDataModificar, modelo: e.target.value})} className="field" />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-13" className="label">Año</label>
                    <input id="veh-campo-13" type="number" value={formDataModificar.anio} onChange={(e) => { setFormDataModificar({...formDataModificar, anio: e.target.value}); limpiarError('anio'); }} className="field" aria-invalid={Boolean(erroresCampos.anio)} aria-describedby={erroresCampos.anio ? "veh-error-anio" : undefined} />
                    <ErrorCampo id="veh-error-anio" mensaje={erroresCampos.anio} />
                  </div>
                  <div>
                    <label htmlFor="veh-campo-14" className="label">Color</label>
                    <input id="veh-campo-14" type="text" value={formDataModificar.color} onChange={(e) => setFormDataModificar({...formDataModificar, color: e.target.value})} className="field" />
                  </div>

                  <div className="form-acciones md:col-span-2">
                    <button type="button" disabled={cargandoModificacion} onClick={() => { setModal(null); setVehiculoAModificar(null); setMensaje(''); }} className="btn btn-secondary">
                      Cancelar
                    </button>
                    <button type="submit" disabled={cargandoModificacion} className="btn btn-primary">
                      {cargandoModificacion ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </fieldset>
              </form>
            )}
          </div>
        </div>
      )}
      {vehiculoAEliminar && (
        <ConfirmDialog
          tono="peligro"
          titulo="Confirmar baja"
          textoConfirmar="Sí, dar de baja"
          ocupado={procesando}
          onConfirmar={confirmarBaja}
          onCancelar={() => setVehiculoAEliminar(null)}
        >
          <p>
                ¿Querés dar de baja el vehículo con patente <span className="font-bold text-contenido-fuerte uppercase">{vehiculoAEliminar.patente}</span>? Esta acción no se puede deshacer.
              </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Vehiculos;
