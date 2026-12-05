import { useEffect, useState } from 'react';
import { UserPen, UserRoundX, Search, Save, UserPlus } from 'lucide-react';
import axios from 'axios';
import { Aviso, ConfirmDialog, Dato, PageHeader } from '../components/ui';

function Clientes() {
  const [modal, setModal] = useState(null);
  const [mensaje, setMensaje] = useState('');
  const [listaClientes, setListaClientes] = useState([]);
  const [filtroNombre, setFiltroNombre] = useState('');
  const [cargandoLista, setCargandoLista] = useState(true);
  const [errorLista, setErrorLista] = useState('');
  const [revision, setRevision] = useState(0);
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    let vigente = true;
    const cargarClientes = async () => {
      setCargandoLista(true);
      setErrorLista('');
      try {
        const response = await axios.get('http://localhost:3000/api/clientes');
        if (vigente) setListaClientes(response.data);
      } catch (error) {
        if (vigente) setErrorLista(error.response?.data?.mensaje || 'Error al cargar los clientes');
      } finally {
        if (vigente) setCargandoLista(false);
      }
    };
    cargarClientes();
    return () => { vigente = false; };
  }, [revision]);

  const [datosCrear, setDatosCrear] = useState({
    documento: '', nombre: '', apellido: '', telefono: '', email: '',
  });
  const [documentoConsulta, setDocumentoConsulta] = useState('');
  const [clientesConsultados, setClientesConsultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [datosModificar, setDatosModificar] = useState({
    documento: '', nombre: '', apellido: '', telefono: '', email: '',
  });
  const [clienteAEliminar, setClienteAEliminar] = useState(null);

  const handleCrear = async (e) => {
    e.preventDefault();
    if (procesando) return;
    setProcesando(true);
    setMensaje('');
    try {
      const response = await axios.post('http://localhost:3000/api/clientes', datosCrear);
      setMensaje(response.data.mensaje || 'Cliente creado exitosamente');
      setDatosCrear({ documento: '', nombre: '', apellido: '', telefono: '', email: '' });
      setModal(null);
      setClientesConsultados([]);
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(error.response?.data?.mensaje || 'Error al crear el cliente');
    } finally {
      setProcesando(false);
    }
  };

  const handleConsultar = async (e) => {
    e.preventDefault();
    const docLimpio = documentoConsulta.trim();
    if (!docLimpio) {
      return setMensaje('Ingresá el número de documento a consultar.');
    }
    await consultarCliente(docLimpio);
  };

  const handleConsultarNombre = (e) => {
    e.preventDefault();
    if (buscando || procesando || cargandoLista || errorLista) return;
    const nombreLimpio = filtroNombre.trim().toLowerCase();
    if (!nombreLimpio) {
      return setMensaje('Ingresá el nombre o apellido a consultar.');
    }
    const coincidencias = listaClientes.filter((cliente) =>
      cliente.nombre.toLowerCase().includes(nombreLimpio) ||
      cliente.apellido.toLowerCase().includes(nombreLimpio)
    );
    setClientesConsultados(coincidencias);
    setMensaje(coincidencias.length ? '' : 'No hay clientes que coincidan con la búsqueda.');
  };

  const consultarCliente = async (documento, editar = false) => {
    setMensaje('');
    if (!editar) setClientesConsultados([]);
    setBuscando(true);
    try {
      const response = await axios.get(`http://localhost:3000/api/clientes/${encodeURIComponent(documento)}`);
      if (editar) {
        const cliente = response.data;
        setDatosModificar({
          documento: cliente.documento,
          nombre: cliente.nombre || '',
          apellido: cliente.apellido || '',
          telefono: cliente.telefono || '',
          email: cliente.email || '',
        });
        setModal('modificar');
      } else {
        setClientesConsultados([response.data]);
      }
    } catch (error) {
      setMensaje(error.response?.data?.mensaje || 'Cliente no encontrado o dado de baja');
    } finally {
      setBuscando(false);
    }
  };

  const handleModificar = async (e) => {
    e.preventDefault();
    if (procesando) return;
    setMensaje('');
    if (!datosModificar.documento) {
      return setMensaje('El número de documento es obligatorio para identificar al cliente.');
    }
    const payload = {};
    if (datosModificar.nombre) payload.nombre = datosModificar.nombre;
    if (datosModificar.apellido) payload.apellido = datosModificar.apellido;
    if (datosModificar.telefono) payload.telefono = datosModificar.telefono;
    if (datosModificar.email) payload.email = datosModificar.email;
    if (Object.keys(payload).length === 0) {
      return setMensaje('Tenés que completar al menos un campo para actualizar.');
    }
    setProcesando(true);
    try {
      const response = await axios.put(
        `http://localhost:3000/api/clientes/${datosModificar.documento}`, payload
      );
      setMensaje(response.data.mensaje);
      setDatosModificar({ documento: '', nombre: '', apellido: '', telefono: '', email: '' });
      setModal(null);
      setClientesConsultados([]);
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(error.response?.data?.mensaje || 'Error al modificar el cliente');
    } finally {
      setProcesando(false);
    }
  };

  const confirmarBaja = async () => {
    if (procesando) return;
    setProcesando(true);
    setMensaje('');
    try {
      const response = await axios.patch(`http://localhost:3000/api/clientes/${clienteAEliminar}/baja`);
      setMensaje(response.data.mensaje);
      setClientesConsultados([]);
      setRevision((actual) => actual + 1);
    } catch (error) {
      setMensaje(error.response?.data?.mensaje || 'Error al dar de baja al cliente');
    } finally {
      setClienteAEliminar(null);
      setProcesando(false);
    }
  };

  return (
    <div className="pagina">
      <PageHeader titulo="Clientes" descripcion="Consultá, registrá y actualizá los datos de tus clientes.">
        <button type="button" disabled={buscando || procesando} onClick={() => { setModal('crear'); setMensaje(''); }} className="btn btn-primary">
          <UserPlus aria-hidden="true" className="h-4 w-4" /> Nuevo cliente
        </button>
      </PageHeader>
      <div className="panel space-y-6">
          <form onSubmit={handleConsultar} className="form-busqueda" aria-label="Buscar cliente por DNI">
              <div className="w-full">
                <label htmlFor="cli-campo-6" className="label">
                  Número de documento (DNI)
                </label>
                <input id="cli-campo-6"
                  type="text"
                  required
                  value={documentoConsulta}
                  onChange={(e) => setDocumentoConsulta(e.target.value)}
                  className="field"
                  placeholder="Ej: 35123456"
                />
              </div>
              <button
                type="submit"
                disabled={buscando || procesando}
                className="btn btn-secondary w-full sm:w-auto"
              >
                <Search aria-hidden="true" className="h-4 w-4" />
                {buscando ? 'Buscando...' : 'Buscar'}
              </button>
            </form>
        <form onSubmit={handleConsultarNombre} className="form-busqueda" aria-label="Buscar cliente por nombre o apellido">
          <div className="w-full">
            <label htmlFor="cli-filtro-nombre" className="label">Nombre o apellido</label>
            <input id="cli-filtro-nombre" type="search" required value={filtroNombre} onChange={(e) => setFiltroNombre(e.target.value)} className="field" placeholder="Nombre o apellido" />
          </div>
          <button type="submit" disabled={buscando || procesando || cargandoLista || !!errorLista} className="btn btn-secondary w-full sm:w-auto">
            <Search aria-hidden="true" className="h-4 w-4" /> Buscar
          </button>
        </form>
        {mensaje && !modal && <Aviso>{mensaje}</Aviso>}
        {buscando && <p className="vacio" role="status">Buscando cliente...</p>}
        {clientesConsultados.map((clienteConsultado) => (
          <div key={clienteConsultado.documento} className="panel">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-separador pb-4">
              <h2 className="panel-titulo">{clienteConsultado.apellido}, {clienteConsultado.nombre}</h2>
              <span className="badge border-borde-exito-200 bg-superficie-exito-50 text-contenido-exito-700">Activo</span>
            </div>
            <dl className="datos-grid">
              <Dato etiqueta="Documento">{clienteConsultado.documento}</Dato>
              <Dato etiqueta="Teléfono">{clienteConsultado.telefono || '-'}</Dato>
              <Dato etiqueta="Correo electrónico">{clienteConsultado.email || '-'}</Dato>
            </dl>
          </div>
        ))}
        {cargandoLista ? (
          <p className="vacio" role="status">Cargando clientes...</p>
        ) : errorLista ? (
          <Aviso tipo="error">{errorLista}</Aviso>
        ) : listaClientes.length === 0 ? (
          <p className="vacio">No hay clientes activos registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla tabla-cards">
              <caption className="sr-only">Clientes activos registrados</caption>
              <thead><tr><th scope="col">Documento</th><th scope="col">Apellido</th><th scope="col">Nombre</th><th scope="col">Teléfono</th><th scope="col">Email</th><th scope="col">Acciones</th></tr></thead>
              <tbody>
                {listaClientes.map((cliente) => (
                  <tr key={cliente.id}>
                    <td data-label="Documento">{cliente.documento || 'Sin datos'}</td>
                    <td data-label="Apellido">{cliente.apellido}</td>
                    <td data-label="Nombre">{cliente.nombre}</td>
                    <td data-label="Teléfono">{cliente.telefono || '-'}</td>
                    <td data-label="Email">{cliente.email || '-'}</td>
                    <td data-label="Acciones">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={buscando || procesando || !cliente.documento} onClick={() => consultarCliente(cliente.documento)} className="btn btn-secondary" aria-label={'Ver detalle de ' + cliente.documento}>Ver detalle</button>
                        <button type="button" disabled={buscando || procesando || !cliente.documento} onClick={() => consultarCliente(cliente.documento, true)} className="btn btn-secondary" aria-label={'Modificar cliente ' + cliente.documento}><UserPen aria-hidden="true" className="h-4 w-4" /> Modificar</button>
                        <button type="button" disabled={buscando || procesando || !cliente.documento} onClick={() => { setMensaje(''); setClienteAEliminar(cliente.documento); }} className="btn btn-danger-soft" aria-label={'Dar de baja cliente ' + cliente.documento}><UserRoundX aria-hidden="true" className="h-4 w-4" /> Dar de baja</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && (
        <div className="modal-fondo" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="cli-modal-titulo" className="modal sm:max-w-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="cli-modal-titulo" className="modal-titulo">{modal === 'crear' ? 'Nuevo cliente' : 'Modificar cliente'}</h2>
              <button type="button" disabled={procesando} onClick={() => { setModal(null); setMensaje(''); }} className="btn btn-secondary" aria-label="Cerrar formulario de cliente">Cerrar</button>
            </div>
            {mensaje && <Aviso tipo="error">{mensaje}</Aviso>}
            {modal === 'crear' ? (
              <form onSubmit={handleCrear} className="form-grid">
                <fieldset disabled={procesando} className="contents">
                  <div className="md:col-span-2">
                    <label htmlFor="cli-campo-1" className="label">Número de documento *</label>
                    <input id="cli-campo-1"
                      type="text"
                      required
                      value={datosCrear.documento}
                      onChange={(e) => setDatosCrear({ ...datosCrear, documento: e.target.value })}
                      className="field"
                      placeholder="Ej: 35123456"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-2" className="label">Nombre *</label>
                    <input id="cli-campo-2"
                      type="text"
                      required
                      value={datosCrear.nombre}
                      onChange={(e) => setDatosCrear({ ...datosCrear, nombre: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-3" className="label">Apellido *</label>
                    <input id="cli-campo-3"
                      type="text"
                      required
                      value={datosCrear.apellido}
                      onChange={(e) => setDatosCrear({ ...datosCrear, apellido: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-4" className="label">Teléfono</label>
                    <input id="cli-campo-4"
                      type="text"
                      value={datosCrear.telefono}
                      onChange={(e) => setDatosCrear({ ...datosCrear, telefono: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-5" className="label">Email</label>
                    <input id="cli-campo-5"
                      type="email"
                      value={datosCrear.email}
                      onChange={(e) => setDatosCrear({ ...datosCrear, email: e.target.value })}
                      className="field"
                    />
                  </div>

                  <div className="form-acciones md:col-span-2">
                    <button type="button" disabled={procesando} onClick={() => { setModal(null); setMensaje(''); }} className="btn btn-secondary">Cancelar</button>
                    <button
                      type="submit"
                      disabled={procesando} className="btn btn-primary w-full md:w-auto"
                    >
                      <UserPlus aria-hidden="true" className="h-4 w-4" /> Registrar cliente
                    </button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <form onSubmit={handleModificar} className="form-grid">
                <fieldset disabled={procesando} className="contents">
                  <div className="md:col-span-2">
                    <label htmlFor="cli-campo-7" className="label">Número de documento *</label>
                    <input id="cli-campo-7"
                      type="text"
                      required
                      value={datosModificar.documento}
                      readOnly
                      className="field"
                      placeholder="Ej: 35123456"
                    />
                  </div>

                  <div>
                    <label htmlFor="cli-campo-8" className="label">Nuevo nombre</label>
                    <input id="cli-campo-8"
                      type="text"
                      value={datosModificar.nombre}
                      onChange={(e) => setDatosModificar({ ...datosModificar, nombre: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-9" className="label">Nuevo apellido</label>
                    <input id="cli-campo-9"
                      type="text"
                      value={datosModificar.apellido}
                      onChange={(e) => setDatosModificar({ ...datosModificar, apellido: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-10" className="label">Nuevo teléfono</label>
                    <input id="cli-campo-10"
                      type="text"
                      value={datosModificar.telefono}
                      onChange={(e) => setDatosModificar({ ...datosModificar, telefono: e.target.value })}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="cli-campo-11" className="label">Nuevo email</label>
                    <input id="cli-campo-11"
                      type="email"
                      value={datosModificar.email}
                      onChange={(e) => setDatosModificar({ ...datosModificar, email: e.target.value })}
                      className="field"
                    />
                  </div>

                  <div className="form-acciones md:col-span-2">
                    <button type="button" disabled={procesando} onClick={() => { setModal(null); setMensaje(''); }} className="btn btn-secondary">Cancelar</button>
                    <button
                      type="submit"
                      disabled={procesando} className="btn btn-primary w-full md:w-auto"
                    >
                      <Save aria-hidden="true" className="h-4 w-4" /> Guardar cambios
                    </button>
                  </div>
                </fieldset>
              </form>
            )}
          </div>
        </div>
      )}
      {clienteAEliminar && (
        <ConfirmDialog
          tono="peligro"
          titulo="Confirmar baja"
          textoConfirmar="Sí, dar de baja"
          ocupado={procesando}
          onConfirmar={confirmarBaja}
          onCancelar={() => setClienteAEliminar(null)}
        >
          <p>
                ¿Querés dar de baja al cliente con documento{' '}
                <span className="font-bold text-contenido-fuerte">{clienteAEliminar}</span>?
              </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Clientes;
