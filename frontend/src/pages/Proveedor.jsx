import { useEffect, useState } from 'react';
import { Building2, Pencil, Save, Search, Trash2 } from 'lucide-react';
import axios from 'axios';
import { API_URL } from '../services/apiUrl';
import { Aviso, ConfirmDialog, Dato, PageHeader } from '../components/ui';

const API = `${API_URL}/proveedores`;
const FORM_VACIO = { cuit: '', razon_social: '', telefono: '', email: '', direccion: '' };

function Proveedores() {
  const [modal, setModal] = useState(null); // 'crear' | 'modificar' | null
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' });
  const [errorModal, setErrorModal] = useState('');
  const [lista, setLista] = useState([]);
  const [filtro, setFiltro] = useState('');
  const [cargandoLista, setCargandoLista] = useState(true);
  const [errorLista, setErrorLista] = useState('');
  const [revision, setRevision] = useState(0);
  const [procesando, setProcesando] = useState(false);
  const [buscando, setBuscando] = useState(false);

  const [cuitConsulta, setCuitConsulta] = useState('');
  const [proveedorConsultado, setProveedorConsultado] = useState(null);
  const [form, setForm] = useState(FORM_VACIO);
  const [proveedorBaja, setProveedorBaja] = useState(null);

  useEffect(() => {
    let vigente = true;
    const cargar = async () => {
      setCargandoLista(true);
      setErrorLista('');
      try {
        const res = await axios.get(API);
        if (vigente) setLista(res.data.data || []);
      } catch (error) {
        if (vigente) setErrorLista(error.response?.data?.mensaje || 'Error al cargar los proveedores');
      } finally {
        if (vigente) setCargandoLista(false);
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [revision]);

  const texto = filtro.trim().toLowerCase();
  const filtrados = lista.filter((p) =>
    p.razon_social.toLowerCase().includes(texto) || p.cuit.includes(texto)
  );

  const avisar = (textoAviso, tipo = 'exito') => setMensaje({ texto: textoAviso, tipo });
  const limpiar = () => setMensaje({ texto: '', tipo: '' });

  const abrirCrear = () => {
    limpiar();
    setErrorModal('');
    setForm(FORM_VACIO);
    setModal('crear');
  };

  const cerrarModal = () => {
    setModal(null);
    setErrorModal('');
  };

  const consultarProveedor = async (cuit, editar = false) => {
    limpiar();
    if (!editar) setProveedorConsultado(null);
    setBuscando(true);
    try {
      const res = await axios.get(`${API}/${encodeURIComponent(cuit)}`);
      const prov = res.data.data;
      if (editar) {
        setForm({
          cuit: prov.cuit,
          razon_social: prov.razon_social || '',
          telefono: prov.telefono || '',
          email: prov.email || '',
          direccion: prov.direccion || '',
        });
        setErrorModal('');
        setModal('modificar');
      } else {
        setProveedorConsultado(prov);
      }
    } catch (error) {
      avisar(error.response?.data?.mensaje || 'Proveedor no encontrado o dado de baja', 'error');
    } finally {
      setBuscando(false);
    }
  };

  const handleConsultar = async (e) => {
    e.preventDefault();
    const cuit = cuitConsulta.trim();
    if (!cuit) return avisar('Ingresá el CUIT a consultar.', 'error');
    await consultarProveedor(cuit);
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    if (procesando) return;
    setProcesando(true);
    setErrorModal('');
    try {
      const { cuit, ...datos } = form;
      const res = modal === 'crear'
        ? await axios.post(API, form)
        : await axios.put(`${API}/${encodeURIComponent(cuit)}`, datos);
      avisar(res.data.mensaje || 'Proveedor guardado');
      setModal(null);
      setForm(FORM_VACIO);
      setProveedorConsultado(null);
      setRevision((actual) => actual + 1);
    } catch (error) {
      setErrorModal(error.response?.data?.mensaje || (modal === 'crear' ? 'Error al registrar el proveedor' : 'Error al modificar el proveedor'));
    } finally {
      setProcesando(false);
    }
  };

  const confirmarBaja = async () => {
    if (procesando) return;
    setProcesando(true);
    limpiar();
    try {
      const res = await axios.delete(`${API}/${encodeURIComponent(proveedorBaja.cuit)}`);
      avisar(res.data.mensaje);
      setProveedorConsultado(null);
      setRevision((actual) => actual + 1);
    } catch (error) {
      avisar(error.response?.data?.mensaje || 'Error al dar de baja al proveedor', 'error');
    } finally {
      setProveedorBaja(null);
      setProcesando(false);
    }
  };

  const campo = (clave) => ({
    value: form[clave],
    onChange: (e) => setForm({ ...form, [clave]: e.target.value }),
    className: 'field',
  });

  return (
    <div className="pagina">
      <PageHeader titulo="Proveedores" descripcion="Datos de contacto de quienes le venden repuestos e insumos al taller.">
        <button type="button" disabled={buscando || procesando} onClick={abrirCrear} className="btn btn-primary">
          <Building2 aria-hidden="true" className="h-4 w-4" /> Nuevo proveedor
        </button>
      </PageHeader>
      {mensaje.texto && !modal && (
        <Aviso tipo={mensaje.tipo === 'error' ? 'error' : 'exito'}>{mensaje.texto}</Aviso>
      )}
      <div className="panel space-y-6">
        <form onSubmit={handleConsultar} className="form-busqueda">
          <div className="w-full">
            <label htmlFor="prov-consulta" className="label">CUIT del proveedor</label>
            <input
              id="prov-consulta"
              type="text"
              required
              value={cuitConsulta}
              onChange={(e) => setCuitConsulta(e.target.value)}
              className="field"
              placeholder="Ej: 30712345016"
            />
          </div>
          <button type="submit" disabled={buscando || procesando} className="btn btn-secondary w-full sm:w-auto">
            <Search aria-hidden="true" className="h-4 w-4" />
            {buscando ? 'Buscando...' : 'Buscar'}
          </button>
        </form>
        <div>
          <label htmlFor="prov-filtro" className="label">Filtrar por razón social o CUIT</label>
          <input id="prov-filtro" type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="field" placeholder="Razón social o CUIT" />
        </div>
        {cargandoLista ? (
          <p className="vacio" role="status">Cargando proveedores...</p>
        ) : errorLista ? (
          <Aviso tipo="error">{errorLista}</Aviso>
        ) : lista.length === 0 ? (
          <p className="vacio">No hay proveedores activos registrados.</p>
        ) : filtrados.length === 0 ? (
          <p className="vacio">No hay proveedores que coincidan con el filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla tabla-cards">
              <caption className="sr-only">Proveedores activos registrados</caption>
              <thead>
                <tr>
                  <th scope="col">CUIT</th><th scope="col">Razón social</th><th scope="col">Teléfono</th>
                  <th scope="col">Email</th><th scope="col">Dirección</th><th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((p) => (
                  <tr key={p.cuit}>
                    <td data-label="CUIT">{p.cuit}</td>
                    <td data-label="Razón social">{p.razon_social}</td>
                    <td data-label="Teléfono">{p.telefono || '-'}</td>
                    <td data-label="Email">{p.email || '-'}</td>
                    <td data-label="Dirección">{p.direccion || '-'}</td>
                    <td data-label="Acciones">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={buscando || procesando} onClick={() => consultarProveedor(p.cuit)} className="btn btn-secondary" aria-label={'Ver detalle de ' + p.razon_social}>Ver detalle</button>
                        <button type="button" disabled={buscando || procesando} onClick={() => consultarProveedor(p.cuit, true)} className="btn btn-secondary" aria-label={'Modificar proveedor ' + p.razon_social}><Pencil aria-hidden="true" className="h-4 w-4" /> Modificar</button>
                        <button type="button" disabled={buscando || procesando} onClick={() => { limpiar(); setProveedorBaja(p); }} className="btn btn-danger-soft" aria-label={'Dar de baja proveedor ' + p.razon_social}><Trash2 aria-hidden="true" className="h-4 w-4" /> Dar de baja</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {buscando && <p className="vacio" role="status">Buscando proveedor...</p>}
        {proveedorConsultado && (
          <div className="panel">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-separador pb-4">
              <h2 className="panel-titulo">{proveedorConsultado.razon_social}</h2>
              <span className="badge border-borde-exito-200 bg-superficie-exito-50 text-contenido-exito-700">Activo</span>
            </div>
            <dl className="datos-grid">
              <Dato etiqueta="CUIT">{proveedorConsultado.cuit}</Dato>
              <Dato etiqueta="Teléfono">{proveedorConsultado.telefono || 'No registrado'}</Dato>
              <Dato etiqueta="Email">{proveedorConsultado.email || 'No registrado'}</Dato>
              <Dato etiqueta="Dirección">{proveedorConsultado.direccion || 'No registrada'}</Dato>
            </dl>
          </div>
        )}
      </div>

      {modal && (
        <div className="modal-fondo" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="prov-modal-titulo" className="modal sm:max-w-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="prov-modal-titulo" className="modal-titulo">{modal === 'crear' ? 'Nuevo proveedor' : 'Modificar proveedor'}</h2>
              <button type="button" disabled={procesando} onClick={cerrarModal} className="btn btn-secondary" aria-label="Cerrar formulario de proveedor">Cerrar</button>
            </div>
            {errorModal && <Aviso tipo="error">{errorModal}</Aviso>}
            <form onSubmit={handleGuardar} className="form-grid">
              <fieldset disabled={procesando} className="contents">
                <div className="md:col-span-2">
                  <label htmlFor="prov-campo-cuit" className="label">{modal === 'crear' ? 'CUIT *' : 'CUIT (no modificable)'}</label>
                  <input id="prov-campo-cuit" type="text" required readOnly={modal !== 'crear'} placeholder="Sin guiones" {...campo('cuit')} />
                </div>
                <div>
                  <label htmlFor="prov-campo-razon" className="label">Razón social *</label>
                  <input id="prov-campo-razon" type="text" required {...campo('razon_social')} />
                </div>
                <div>
                  <label htmlFor="prov-campo-tel" className="label">Teléfono</label>
                  <input id="prov-campo-tel" type="text" {...campo('telefono')} />
                </div>
                <div>
                  <label htmlFor="prov-campo-email" className="label">Email</label>
                  <input id="prov-campo-email" type="email" {...campo('email')} />
                </div>
                <div>
                  <label htmlFor="prov-campo-dir" className="label">Dirección</label>
                  <input id="prov-campo-dir" type="text" {...campo('direccion')} />
                </div>
                <div className="form-acciones md:col-span-2">
                  <button type="button" disabled={procesando} onClick={cerrarModal} className="btn btn-secondary">Cancelar</button>
                  <button type="submit" disabled={procesando} className="btn btn-primary w-full md:w-auto">
                    {modal === 'crear'
                      ? <><Building2 aria-hidden="true" className="h-4 w-4" /> Registrar proveedor</>
                      : <><Save aria-hidden="true" className="h-4 w-4" /> Guardar cambios</>}
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      )}

      {proveedorBaja && (
        <ConfirmDialog
          tono="peligro"
          titulo="Confirmar baja"
          textoConfirmar="Sí, dar de baja"
          ocupado={procesando}
          onConfirmar={confirmarBaja}
          onCancelar={() => setProveedorBaja(null)}
        >
          <p>
            ¿Querés dar de baja al proveedor <span className="font-bold text-contenido-fuerte">{proveedorBaja.razon_social}</span> (CUIT {proveedorBaja.cuit})?
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Proveedores;
