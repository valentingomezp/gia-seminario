import { useEffect, useMemo, useState } from 'react';
import { PlusCircle, Search, Trash2, Zap } from 'lucide-react';
import { presupuestoService } from '../services/presupuestoService';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import { ConfirmDialog } from './ui';

// OT directa para mantenimiento rápido (cambio de aceite, filtros, etc.): el trabajo se carga
// y la OT se genera sin pasar por revisión técnica ni presupuesto.

const NIVELES_COMBUSTIBLE = ['Reserva', '1/4', '1/2', '3/4', 'Lleno'];
const FORM_VACIO = { dni: '', patente: '', motivo: '', kilometraje: '', combustible: '', observaciones: '' };

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const redondear = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
const claveDe = (r) => `${r.codigo}|${r.cuit_proveedor}`;

const mensajeDeError = (error, porDefecto) => {
  const detalle = error.response?.data?.errores?.join(' · ');
  return `${error.response?.data?.mensaje || porDefecto}${detalle ? `: ${detalle}` : ''}`;
};

function OtDirecta({ onGenerada, onMensaje }) {
  const [form, setForm] = useState(FORM_VACIO);
  const [cliente, setCliente] = useState(null);
  const [vehiculos, setVehiculos] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [catalogo, setCatalogo] = useState({ servicios: [], repuestos: [] });
  const [servicios, setServicios] = useState([]);
  const [repuestos, setRepuestos] = useState([]);
  const [nuevoServicio, setNuevoServicio] = useState({ servicio_id: '', cantidad: 1 });
  const [nuevoRepuesto, setNuevoRepuesto] = useState({ clave: '', cantidad: 1 });
  const [confirmando, setConfirmando] = useState(false);
  const [generando, setGenerando] = useState(false);

  // Carga el catálogo una sola vez, al abrir el formulario.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    presupuestoService.obtenerCatalogo()
      .then((respuesta) => setCatalogo(respuesta.data))
      .catch((error) => onMensaje(mensajeDeError(error, 'No se pudo cargar el catálogo de servicios y repuestos'), 'error'));
  }, []);
  /* eslint-enable react-hooks/exhaustive-deps */

  const buscarCliente = async (e) => {
    e.preventDefault();
    onMensaje('');
    setCliente(null);
    setVehiculos([]);
    setForm({ ...form, patente: '' });
    if (!form.dni.trim()) return;
    setBuscando(true);
    try {
      const respuesta = await presupuestoService.obtenerVehiculosPorDni(form.dni);
      setCliente(respuesta.cliente);
      setVehiculos(respuesta.data);
      if (respuesta.data.length === 0) onMensaje('El cliente no tiene vehículos registrados. Registrá uno desde el módulo de Vehículos.', 'error');
    } catch (error) {
      onMensaje(mensajeDeError(error, 'Error al buscar el cliente'), 'error');
    } finally {
      setBuscando(false);
    }
  };

  const agregarServicio = () => {
    const servicio = catalogo.servicios.find((s) => String(s.id) === String(nuevoServicio.servicio_id));
    if (!servicio) return onMensaje('Seleccioná un servicio', 'error');
    const cantidad = Number(nuevoServicio.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) return onMensaje('La cantidad del servicio debe ser un entero mayor a 0', 'error');
    if (servicios.some((l) => l.servicio_id === servicio.id)) return onMensaje('Ese servicio ya está en la orden', 'error');
    setServicios([...servicios, { servicio_id: servicio.id, nombre: servicio.nombre, precio: Number(servicio.precio_base), cantidad }]);
    setNuevoServicio({ servicio_id: '', cantidad: 1 });
    onMensaje('');
  };

  const agregarRepuesto = () => {
    const repuesto = catalogo.repuestos.find((r) => claveDe(r) === nuevoRepuesto.clave);
    if (!repuesto) return onMensaje('Seleccioná un repuesto/insumo', 'error');
    const cantidad = Number(nuevoRepuesto.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) return onMensaje('La cantidad del repuesto debe ser mayor a 0', 'error');
    if (!repuesto.es_fraccionable && !Number.isInteger(cantidad)) {
      return onMensaje(`'${repuesto.descripcion}' no es fraccionable: ingresá una cantidad entera`, 'error');
    }
    if (repuestos.some((l) => claveDe(l) === claveDe(repuesto))) return onMensaje('Ese repuesto/insumo ya está en la orden', 'error');
    setRepuestos([...repuestos, {
      codigo: repuesto.codigo,
      cuit_proveedor: repuesto.cuit_proveedor,
      descripcion: repuesto.descripcion,
      stock: Number(repuesto.stock_disponible ?? repuesto.stock_actual),
      precio: Number(repuesto.precio_venta_unidad),
      cantidad
    }]);
    setNuevoRepuesto({ clave: '', cantidad: 1 });
    onMensaje('');
  };

  // Estimación en pantalla; el total definitivo lo calcula el servidor con el precio vigente.
  const total = useMemo(() => redondear(
    servicios.reduce((acc, l) => acc + l.precio * l.cantidad, 0) + repuestos.reduce((acc, l) => acc + l.precio * l.cantidad, 0)
  ), [servicios, repuestos]);

  const faltaStock = repuestos.some((l) => l.cantidad > l.stock);

  const solicitarConfirmacion = () => {
    if (!cliente) return onMensaje('Buscá al cliente por DNI', 'error');
    if (!form.patente) return onMensaje('Seleccioná el vehículo del cliente', 'error');
    if (!form.motivo.trim()) return onMensaje('Indicá el trabajo a realizar', 'error');
    if (servicios.length === 0 && repuestos.length === 0) return onMensaje('Agregá al menos un servicio o un repuesto', 'error');
    if (faltaStock) return onMensaje('No hay stock suficiente de alguno de los repuestos', 'error');
    onMensaje('');
    setConfirmando(true);
  };

  const generar = async () => {
    setGenerando(true);
    try {
      const respuesta = await ordenTrabajoService.generarDirecta({
        documento: form.dni,
        patente: form.patente,
        motivo: form.motivo,
        kilometraje: form.kilometraje === '' ? undefined : Number(form.kilometraje),
        nivel_combustible: form.combustible || undefined,
        observaciones: form.observaciones,
        servicios: servicios.map(({ servicio_id, cantidad }) => ({ servicio_id, cantidad })),
        repuestos: repuestos.map(({ codigo, cuit_proveedor, cantidad }) => ({ codigo, cuit_proveedor, cantidad })),
      });
      setConfirmando(false);
      setForm(FORM_VACIO);
      setCliente(null);
      setVehiculos([]);
      setServicios([]);
      setRepuestos([]);
      onGenerada(respuesta);
    } catch (error) {
      setConfirmando(false);
      onMensaje(mensajeDeError(error, 'Error al generar la orden de trabajo'), 'error');
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <div className="panel">
          <h2 className="panel-titulo mb-1">Cliente y vehículo</h2>
          <p className="mb-4 text-sm text-contenido-secundario">
            Para trabajos de mantenimiento rápido: la orden se genera directamente, sin revisión técnica ni presupuesto.
          </p>
          <form onSubmit={buscarCliente} className="form-busqueda mb-4">
            <div className="flex-1">
              <label htmlFor="otd-dni" className="label">DNI del cliente *</label>
              <input id="otd-dni" type="text" required value={form.dni} onChange={(e) => setForm({ ...form, dni: e.target.value })} className="field" placeholder="Ej: 35123456" />
            </div>
            <button type="submit" disabled={buscando} className="btn btn-secondary w-full sm:w-auto">
              <Search aria-hidden="true" className="h-4 w-4" /> {buscando ? 'Buscando...' : 'Buscar'}
            </button>
          </form>

          {cliente && vehiculos.length > 0 && (
            <div className="form-grid border-t border-borde pt-4">
              <div>
                <p className="mb-1 text-sm font-medium text-contenido">Cliente</p>
                <p className="text-contenido-fuerte">{cliente.apellido}, {cliente.nombre}</p>
              </div>
              <div>
                <label htmlFor="otd-vehiculo" className="label">Vehículo *</label>
                <select id="otd-vehiculo" value={form.patente} onChange={(e) => setForm({ ...form, patente: e.target.value })} className="field">
                  <option value="">Seleccionar...</option>
                  {vehiculos.map((v) => (
                    <option key={v.id} value={v.patente}>{v.patente} · {v.marca} {v.modelo}{v.anio ? ` (${v.anio})` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="otd-motivo" className="label">Trabajo a realizar *</label>
                <textarea id="otd-motivo" rows="2" maxLength={2000} value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} className="field" placeholder="Ej: Cambio de aceite y filtro" />
              </div>
              <div>
                <label htmlFor="otd-km" className="label">Kilometraje</label>
                <input id="otd-km" type="number" min="0" step="1" value={form.kilometraje} onChange={(e) => setForm({ ...form, kilometraje: e.target.value })} className="field" placeholder="Opcional" />
              </div>
              <div>
                <label htmlFor="otd-combustible" className="label">Combustible</label>
                <select id="otd-combustible" value={form.combustible} onChange={(e) => setForm({ ...form, combustible: e.target.value })} className="field">
                  <option value="">Sin registrar</option>
                  {NIVELES_COMBUSTIBLE.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="panel">
          <h2 className="panel-titulo mb-4">Servicios</h2>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
            <div className="sm:col-span-3">
              <label htmlFor="otd-servicio" className="label">Servicio</label>
              <select id="otd-servicio" value={nuevoServicio.servicio_id} onChange={(e) => setNuevoServicio({ ...nuevoServicio, servicio_id: e.target.value })} className="field">
                <option value="">Seleccionar...</option>
                {catalogo.servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} — {formatoMoneda(s.precio_base)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="otd-servicio-cant" className="label">Cantidad</label>
              <input id="otd-servicio-cant" type="number" min="1" step="1" value={nuevoServicio.cantidad} onChange={(e) => setNuevoServicio({ ...nuevoServicio, cantidad: e.target.value })} className="field" />
            </div>
            <button type="button" onClick={agregarServicio} className="btn btn-secondary w-full">
              <PlusCircle aria-hidden="true" className="h-4 w-4" /> Agregar
            </button>
          </div>
          {servicios.length === 0 ? (
            <p className="text-sm text-contenido-secundario">Todavía no agregaste servicios.</p>
          ) : (
            <ul className="divide-y divide-separador">
              {servicios.map((l) => (
                <li key={l.servicio_id} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-contenido-fuerte">{l.nombre} × {l.cantidad}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-medium">{formatoMoneda(l.precio * l.cantidad)}</span>
                    <button type="button" onClick={() => setServicios(servicios.filter((s) => s.servicio_id !== l.servicio_id))} title="Quitar" aria-label={`Quitar ${l.nombre}`} className="btn btn-danger-soft btn-icon">
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <h2 className="panel-titulo mb-4">Repuestos e insumos</h2>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
            <div className="sm:col-span-3">
              <label htmlFor="otd-repuesto" className="label">Repuesto / insumo</label>
              <select id="otd-repuesto" value={nuevoRepuesto.clave} onChange={(e) => setNuevoRepuesto({ ...nuevoRepuesto, clave: e.target.value })} className="field">
                <option value="">Seleccionar...</option>
                {catalogo.repuestos.map((r) => (
                  <option key={claveDe(r)} value={claveDe(r)}>
                    {r.codigo} · {r.descripcion} — {formatoMoneda(r.precio_venta_unidad)} (disponible: {Number(r.stock_disponible ?? r.stock_actual)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="otd-repuesto-cant" className="label">Cantidad</label>
              <input id="otd-repuesto-cant" type="number" min="0" step="any" value={nuevoRepuesto.cantidad} onChange={(e) => setNuevoRepuesto({ ...nuevoRepuesto, cantidad: e.target.value })} className="field" />
            </div>
            <button type="button" onClick={agregarRepuesto} className="btn btn-secondary w-full">
              <PlusCircle aria-hidden="true" className="h-4 w-4" /> Agregar
            </button>
          </div>
          {repuestos.length === 0 ? (
            <p className="text-sm text-contenido-secundario">Todavía no agregaste repuestos ni insumos.</p>
          ) : (
            <ul className="divide-y divide-separador">
              {repuestos.map((l) => (
                <li key={claveDe(l)} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-contenido-fuerte">
                    {l.codigo} · {l.descripcion} × {l.cantidad}
                    {l.cantidad > l.stock && <span className="ml-2 text-xs font-semibold text-contenido-error-700">Stock insuficiente ({l.stock})</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-medium">{formatoMoneda(l.precio * l.cantidad)}</span>
                    <button type="button" onClick={() => setRepuestos(repuestos.filter((r) => claveDe(r) !== claveDe(l)))} title="Quitar" aria-label={`Quitar ${l.descripcion}`} className="btn btn-danger-soft btn-icon">
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <aside className="panel lg:sticky lg:top-6">
        <h2 className="panel-titulo mb-4">Resumen</h2>
        <p className="flex items-baseline justify-between gap-4 text-contenido-titulo">
          <span className="font-semibold">Total estimado</span>
          <span className="text-2xl font-bold">{formatoMoneda(total)}</span>
        </p>
        <div className="mt-4">
          <label htmlFor="otd-observaciones" className="label">Observaciones</label>
          <textarea id="otd-observaciones" rows="2" maxLength={2000} value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} className="field" placeholder="Opcional" />
        </div>
        <button type="button" onClick={solicitarConfirmacion} className="btn btn-primary mt-4 w-full">
          <Zap aria-hidden="true" className="h-4 w-4" /> Generar OT directa
        </button>
        <p className="mt-2 text-xs text-contenido-secundario">Los repuestos quedan reservados para esta OT y se descuentan del stock al cerrarla y entregarla.</p>
      </aside>

      {confirmando && (
        <ConfirmDialog
          tono="info"
          titulo="Generar OT directa"
          textoConfirmar={generando ? 'Generando...' : 'Sí, generar OT'}
          textoCancelar="Volver"
          ocupado={generando}
          onConfirmar={generar}
          onCancelar={() => setConfirmando(false)}
        >
          <p>
            Vehículo <span className="font-bold uppercase text-contenido-fuerte">{form.patente}</span> por{' '}
            <span className="font-bold text-contenido-fuerte">{formatoMoneda(total)}</span>.
          </p>
          <p>La orden se genera sin presupuesto previo, con los precios vigentes del catálogo.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default OtDirecta;
