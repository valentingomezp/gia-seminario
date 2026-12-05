import { useState, useEffect } from 'react';
import { Search, Trash2, PlusCircle, Edit, FileText, X } from 'lucide-react';
import { Aviso, ConfirmDialog, PageHeader } from '../components/ui';
import { 
  getServicios, 
  createServicio, 
  updateServicio, 
  deleteServicio 
} from '../services/servicioService';

function Servicios() {
  const [activeTab, setActiveTab] = useState('lista');
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' });

  // Listado y selección
  const [listaServicios, setListaServicios] = useState([]);
  const [filtroTexto, setFiltroTexto] = useState('');
  const [cargandoLista, setCargandoLista] = useState(false);
  const [servicioConsultado, setServicioConsultado] = useState(null);

  // Formulario: Registrar nuevo servicio (SCRUM-28)
  const [formRegistro, setFormRegistro] = useState({
    nombre: '',
    descripcion: '',
    precio_base: ''
  });

  // Modal: Modificar servicio (SCRUM-29)
  const [servicioAModificar, setServicioAModificar] = useState(null);
  const [mostrarModalModificar, setMostrarModalModificar] = useState(false);
  const [formDataModificar, setFormDataModificar] = useState({
    nombre: '',
    descripcion: '',
    precio_base: ''
  });

  // Modal: Baja lógica de servicio (SCRUM-30)
  const [servicioBaja, setServicioBaja] = useState(null);
  const [mostrarModalBaja, setMostrarModalBaja] = useState(false);

  const mostrarMensaje = (texto, tipo = 'success') => {
    setMensaje({ texto, tipo });
    setTimeout(() => setMensaje({ texto: '', tipo: '' }), 4000);
  };

  const cargarListaServicios = async () => {
    setCargandoLista(true);
    try {
      const res = await getServicios();
      setListaServicios(res.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setCargandoLista(false);
    }
  };

  useEffect(() => {
    let montado = true;
    const fetchServicios = async () => {
      setCargandoLista(true);
      try {
        const res = await getServicios();
        if (montado) setListaServicios(res.data || []);
      } catch (error) {
        console.error(error);
      } finally {
        if (montado) setCargandoLista(false);
      }
    };

    fetchServicios();
    return () => { montado = false; };
  }, [activeTab]);

  // --- HANDLER REGISTRAR (SCRUM-28) ---
  const handleRegistrar = async (e) => {
    e.preventDefault();
    try {
      const res = await createServicio({
        ...formRegistro,
        precio_base: parseFloat(formRegistro.precio_base)
      });
      mostrarMensaje(res.mensaje || 'Servicio registrado exitosamente');
      setFormRegistro({ nombre: '', descripcion: '', precio_base: '' });
      cargarListaServicios();
      setActiveTab('lista');
    } catch (error) {
      mostrarMensaje(error.response?.data?.mensaje || 'Error al registrar el servicio', 'error');
    }
  };

  // --- ACCIÓN MODIFICAR (SCRUM-29) ---
  const iniciarModificacion = (servicio) => {
    setServicioAModificar(servicio);
    setFormDataModificar({
      nombre: servicio.nombre || '',
      descripcion: servicio.descripcion || '',
      precio_base: servicio.precio_base || ''
    });
    setMostrarModalModificar(true);
  };

  const handleModificarSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await updateServicio(servicioAModificar.id, {
        ...formDataModificar,
        precio_base: parseFloat(formDataModificar.precio_base)
      });
      mostrarMensaje(res.mensaje || 'Servicio actualizado correctamente');
      setMostrarModalModificar(false);
      setServicioAModificar(null);
      cargarListaServicios();
      if (servicioConsultado?.id === servicioAModificar.id) {
        setServicioConsultado(null);
      }
    } catch (error) {
      mostrarMensaje(error.response?.data?.mensaje || 'Error al modificar el servicio', 'error');
    }
  };

  // --- ACCIÓN DAR DE BAJA (SCRUM-30) ---
  const iniciarBaja = (servicio) => {
    setServicioBaja(servicio);
    setMostrarModalBaja(true);
  };

  const confirmarBaja = async () => {
    try {
      const res = await deleteServicio(servicioBaja.id);
      mostrarMensaje(res.mensaje || 'Servicio dado de baja correctamente');
      setMostrarModalBaja(false);
      setServicioBaja(null);
      if (servicioConsultado?.id === servicioBaja?.id) {
        setServicioConsultado(null);
      }
      cargarListaServicios();
    } catch (error) {
      mostrarMensaje(error.response?.data?.mensaje || 'Error al dar de baja', 'error');
      setMostrarModalBaja(false);
    }
  };

  // Filtro de catálogo por texto
  const serviciosFiltrados = listaServicios.filter((s) =>
    s.nombre.toLowerCase().includes(filtroTexto.toLowerCase()) ||
    (s.descripcion && s.descripcion.toLowerCase().includes(filtroTexto.toLowerCase()))
  );

  return (
    <div className="pagina">
      <PageHeader titulo="Servicios y tarifas" descripcion="Los trabajos que ofrece el taller y su precio base." />

      {/* Pestañas de Navegación */}
      <div className="tabs">
        <button 
          onClick={() => { setActiveTab('lista'); setMensaje({texto: '', tipo: ''}); }}
          className={`tab ${activeTab === 'lista' ? 'tab-activa' : ''}`}
        >
          <FileText aria-hidden="true" className="h-4 w-4"/> Lista y tarifas
        </button>
        <button 
          onClick={() => { setActiveTab('registrar'); setMensaje({texto: '', tipo: ''}); }}
          className={`tab ${activeTab === 'registrar' ? 'tab-activa' : ''}`}
        >
          <PlusCircle aria-hidden="true" className="h-4 w-4"/> Nuevo servicio
        </button>
      </div>

      {mensaje.texto && (
        <Aviso tipo={mensaje.tipo === 'error' ? 'error' : 'exito'}>{mensaje.texto}</Aviso>
      )}

      {/* Vista: Lista, Consulta Rápida y Tarifas (SCRUM-31) */}
      {activeTab === 'lista' && (
        <div className="space-y-6">
          {/* Bloque 1: Consulta Rápida para el mostrador */}
          <div className="panel">
            <h2 className="panel-titulo mb-3 flex items-center gap-2">
              Consulta rápida
            </h2>
            
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <label htmlFor="serv-campo-1" className="label">
                  Seleccionar servicio
                </label>
                <select id="serv-campo-1"
                  className="field"
                  onChange={(e) => {
                    const sel = listaServicios.find(s => s.id === parseInt(e.target.value));
                    setServicioConsultado(sel || null);
                  }}
                  defaultValue=""
                >
                  <option value="" disabled>Seleccioná un servicio del listado...</option>
                  {listaServicios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre} - ${Number(s.precio_base).toLocaleString('es-AR')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex md:justify-end">
                <button 
                  onClick={cargarListaServicios} 
                  className="btn btn-secondary"
                >
                  Actualizar catálogo
                </button>
              </div>
            </div>

            {/* Ficha destacada del servicio elegido */}
            {servicioConsultado && (
              <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-lg border border-borde bg-superficie-suave p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <h3 className="panel-titulo">{servicioConsultado.nombre}</h3>
                  <p className="text-xs text-contenido-secundario">ID #{servicioConsultado.id}</p>
                  <p className="text-sm text-contenido-apoyo max-w-xl">
                    {servicioConsultado.descripcion || 'Sin descripción detallada.'}
                  </p>
                </div>
                
                <div className="shrink-0 sm:text-right">
                  <span className="block text-sm text-contenido-secundario">Precio base</span>
                  <span className="text-2xl font-bold text-contenido-titulo">
                    ${Number(servicioConsultado.precio_base).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Bloque 2: Catálogo general y acciones */}
          <div className="panel space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <h2 className="panel-titulo">Catálogo completo</h2>
              <div className="relative w-full sm:w-72">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-contenido-tenue" />
                <input 
                  type="text" 
                  value={filtroTexto} 
                  onChange={(e) => setFiltroTexto(e.target.value)} 
                  placeholder="Filtrar por texto..." 
                  aria-label="Filtrar servicios" className="field pl-9"
                />
              </div>
            </div>

            {cargandoLista ? (
              <p className="vacio">Cargando servicios...</p>
            ) : serviciosFiltrados.length === 0 ? (
              <p className="vacio">No se encontraron servicios activos.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla tabla-cards">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Servicio</th>
                      <th>Descripción</th>
                      <th className="text-right">Precio base</th>
                      <th className="text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serviciosFiltrados.map((s) => (
                      <tr key={s.id} className="hover:bg-lienzo">
                        <td data-label="ID" className="text-contenido-secundario">#{s.id}</td>
                        <td data-label="Servicio" className="font-semibold text-contenido-titulo">{s.nombre}</td>
                        <td data-label="Descripción" className="text-contenido-apoyo">{s.descripcion || '-'}</td>
                        <td data-label="Precio base" className="whitespace-nowrap text-right font-semibold text-contenido-titulo">
                          ${Number(s.precio_base).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="text-center">
                          <div className="flex justify-end gap-2 md:justify-center">
                            <button 
                              onClick={() => iniciarModificacion(s)} 
                              title="Modificar servicio"
                              className="btn btn-secondary btn-icon"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => iniciarBaja(s)} 
                              title="Dar de baja servicio"
                              className="btn btn-danger-soft btn-icon"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Vista: Nuevo servicio (SCRUM-28) */}
      {activeTab === 'registrar' && (
        <div className="panel form-angosto">
          <form onSubmit={handleRegistrar} className="form-grid">
            <div className="md:col-span-2">
              <label htmlFor="serv-campo-2" className="label">Nombre del servicio *</label>
              <input id="serv-campo-2" 
                required 
                type="text" 
                value={formRegistro.nombre} 
                onChange={e => setFormRegistro({...formRegistro, nombre: e.target.value})} 
                className="field" 
                placeholder="Ej. Cambio de Pastillas de Freno" 
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="serv-campo-precio" className="label">Precio base ($) *</label>
              <div className="relative">
                <span aria-hidden="true" className="absolute inset-y-0 left-0 flex items-center pl-3 font-semibold text-contenido-tenue">$</span>
                <input 
                  id="serv-campo-precio"
                  required 
                  type="number" 
                  step="0.01" 
                  min="0"
                  value={formRegistro.precio_base} 
                  onChange={e => setFormRegistro({...formRegistro, precio_base: e.target.value})} 
                  className="field pl-8" 
                  placeholder="0.00" 
                />
              </div>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="serv-campo-3" className="label">Descripción</label>
              <textarea id="serv-campo-3" 
                rows="3"
                value={formRegistro.descripcion} 
                onChange={e => setFormRegistro({...formRegistro, descripcion: e.target.value})} 
                className="field" 
                placeholder="Detalle o alcance del servicio..." 
              />
            </div>
            <div className="form-acciones md:col-span-2">
              <button type="submit" className="btn btn-primary w-full md:w-auto">
                Registrar servicio
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Modificar servicio (SCRUM-29) */}
      {mostrarModalModificar && servicioAModificar && (
        <div className="modal-fondo">
          <div role="dialog" aria-modal="true" aria-labelledby="serv-modificar-titulo" className="modal sm:max-w-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 id="serv-modificar-titulo" className="modal-titulo">Modificar servicio</h3>
              <button type="button" aria-label="Cerrar" onClick={() => setMostrarModalModificar(false)} className="btn btn-secondary btn-icon border-transparent"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleModificarSubmit} className="space-y-4">
              <div>
                <label htmlFor="serv-campo-4" className="label">Nombre del servicio *</label>
                <input id="serv-campo-4" 
                  type="text" 
                  required 
                  value={formDataModificar.nombre} 
                  onChange={e => setFormDataModificar({...formDataModificar, nombre: e.target.value})} 
                  className="field" 
                />
              </div>
              <div>
                <label htmlFor="serv-campo-5" className="label">Precio base ($) *</label>
                <input id="serv-campo-5" 
                  type="number" 
                  step="0.01" 
                  min="0" 
                  required 
                  value={formDataModificar.precio_base} 
                  onChange={e => setFormDataModificar({...formDataModificar, precio_base: e.target.value})} 
                  className="field" 
                />
              </div>
              <div>
                <label htmlFor="serv-campo-6" className="label">Descripción</label>
                <textarea id="serv-campo-6" 
                  rows="3" 
                  value={formDataModificar.descripcion} 
                  onChange={e => setFormDataModificar({...formDataModificar, descripcion: e.target.value})} 
                  className="field" 
                />
              </div>
              <div className="form-acciones">
                <button 
                  type="button" 
                  onClick={() => setMostrarModalModificar(false)} 
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                >
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmación de Baja Lógica (SCRUM-30) */}
      {mostrarModalBaja && servicioBaja && (
        <ConfirmDialog
          tono="peligro"
          titulo="Confirmar baja"
          textoConfirmar="Sí, dar de baja"
          onConfirmar={confirmarBaja}
          onCancelar={() => setMostrarModalBaja(false)}
        >
          <p>
                ¿Querés dar de baja el servicio <span className="font-bold text-contenido-fuerte">{servicioBaja.nombre}</span>?
              </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default Servicios;