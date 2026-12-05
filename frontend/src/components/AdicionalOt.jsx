import { useEffect, useRef, useState } from 'react';
import { getServicios } from '../services/servicioService';
import { listarRepuestos } from '../services/repuestoService';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import SelectorRepuestoOt from './SelectorRepuestoOt';

const moneda = (valor) => Number(valor).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const cantidadTexto = (valor) => Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nuevoId = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const recuperar = (clave) => {
  const valor = localStorage.getItem(clave);
  if (!valor) return null;
  const guardada = JSON.parse(valor);
  if (!UUID.test(guardada.datos?.solicitud_id) || !Number.isFinite(guardada.datos?.cantidad) || guardada.datos.cantidad <= 0 ||
      !Number.isFinite(guardada.datos?.precio_unitario_esperado) || guardada.datos.precio_unitario_esperado < 0 || typeof guardada.etiqueta !== 'string') {
    throw new Error('Solicitud pendiente inválida');
  }
  return guardada;
};

export default function AdicionalOt({ ordenId, tipo, onClose, onSaved }) {
  const esServicio = tipo === 'servicio';
  const clave = `scrum24:pendiente:${ordenId}:${tipo}`;
  const [catalogo, setCatalogo] = useState([]);
  const [seleccion, setSeleccion] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [revision, setRevision] = useState(null);
  const [pendiente, setPendiente] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const bloqueo = useRef(false);

  useEffect(() => {
    let vigente = true;
    // Recuperar primero: el reintento no depende de que el catálogo siga disponible.
    Promise.resolve().then(async () => {
      const guardada = recuperar(clave);
      if (guardada) {
        if (vigente) { setPendiente(guardada); setRevision(guardada); }
        return;
      }
      const respuesta = await (esServicio ? getServicios() : listarRepuestos());
      if (vigente) setCatalogo(respuesta.data.filter((c) => c.activo === true));
    }).catch(() => {
      if (vigente) { setError('No se pudo cargar el catálogo o recuperar la solicitud pendiente. No se enviaron cambios.'); setBloqueado(true); }
    }).finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [clave, esServicio]);

  const concepto = catalogo.find((_, i) => String(i) === seleccion);
  // SCRUM-164: lo que importa es lo disponible (stock menos lo reservado por otras OT).
  const disponibleDe = (c) => c.stock_disponible ?? c.stock_actual;
  const stockConocido = (c) => disponibleDe(c) !== null && disponibleDe(c) !== undefined && Number.isFinite(Number(disponibleDe(c)));
  const etiquetaDe = (c) => esServicio ? c.nombre : `${c.codigo} · ${c.descripcion || c.codigo} · CUIT ${c.cuit_proveedor}`;
  const precio = concepto ? Number(esServicio ? concepto.precio_base : concepto.precio_venta_unidad) : 0;
  const fraccionable = !esServicio && concepto?.es_fraccionable === true;
  const mensajeCantidad = esServicio ? 'Ingresá una cantidad entera mayor que 0.' : fraccionable ?
    'Ingresá una cantidad mayor que 0, con hasta dos decimales.' : 'Este repuesto solo permite unidades enteras mayores que 0.';
  const n = Number(cantidad);
  const errorCantidad = !/^\d+(\.\d{1,2})?$/.test(cantidad) || !Number.isFinite(n) || n <= 0 || (!fraccionable && !Number.isInteger(n)) ? mensajeCantidad :
    n > 99999999.99 ? `La cantidad máxima permitida es ${cantidadTexto(fraccionable ? 99999999.99 : 99999999)}.` :
      !esServicio && concepto && stockConocido(concepto) && n > Number(disponibleDe(concepto)) ?
        `Stock insuficiente. Disponible: ${cantidadTexto(disponibleDe(concepto))} ${concepto.unidad_medida}.` : '';
  const subtotal = (p, c) => Math.round((p * c + Number.EPSILON) * 100) / 100;
  const importeEstimado = !errorCantidad && Number.isFinite(precio) && precio >= 0 && subtotal(precio, n) <= 9999999999.99 ? subtotal(precio, n) : null;
  const previsualizar = (event) => {
    event.preventDefault(); setError('');
    if (!concepto) return setError('Seleccione un concepto del catálogo.');
    if (errorCantidad) return setError(errorCantidad);
    if (importeEstimado === null) return setError('El importe requiere revisión.');
    setRevision({
      etiqueta: etiquetaDe(concepto), datos: {
        cantidad: n, precio_unitario_esperado: precio,
        ...(esServicio ? { servicio_id: concepto.id } : {
          codigo_repuesto: concepto.codigo, cuit_proveedor: concepto.cuit_proveedor,
          unidad_medida_esperada: concepto.unidad_medida, es_fraccionable_esperado: concepto.es_fraccionable,
        }),
      },
    });
  };

  const confirmar = async () => {
    if (bloqueo.current) return;
    bloqueo.current = true; setOcupado(true); setError('');
    let enviada = false;
    try {
      const guardada = recuperar(clave);
      const solicitud = guardada || pendiente || { ...revision, datos: { ...revision.datos, solicitud_id: nuevoId() } };
      if (guardada && guardada.datos.solicitud_id !== pendiente?.datos.solicitud_id) {
        setPendiente(guardada); setRevision(guardada);
        setError('Se recuperó una solicitud pendiente. Revísela antes de reintentar.');
        return;
      }
      localStorage.setItem(clave, JSON.stringify(solicitud));
      setPendiente(solicitud); setRevision(solicitud);
      enviada = true;
      const operacion = esServicio ? ordenTrabajoService.agregarServicio : ordenTrabajoService.agregarRepuesto;
      const respuesta = await operacion(ordenId, solicitud.datos);
      try { localStorage.removeItem(clave); } catch { /* Un reintento seguirá usando el UUID confirmado. */ }
      await onSaved(respuesta);
    } catch (e) {
      const status = e.response?.status;
      const codigo = e.response?.data?.codigo;
      // Solo respuestas que aseguran que no hubo alta permiten reemplazar el UUID.
      if ([400, 404, 409].includes(status) && codigo !== 'SOLICITUD_CONFLICTO') {
        try {
          localStorage.removeItem(clave); setPendiente(null);
          if (codigo === 'PRECIO_CAMBIADO' && Number.isFinite(e.response.data.precio_unitario_actual)) {
            setRevision((previa) => ({ ...previa, datos: { ...previa.datos, solicitud_id: undefined, precio_unitario_esperado: e.response.data.precio_unitario_actual } }));
          } else { setRevision(null); }
        } catch { setBloqueado(true); }
      }
      setError(enviada ? e.response?.data?.mensaje || 'No se pudo confirmar la respuesta. Reintente la misma solicitud para evitar duplicados.' :
        'No se pudo conservar el UUID de la solicitud. No se enviaron cambios. Revise el almacenamiento del navegador.');
    } finally { bloqueo.current = false; setOcupado(false); }
  };

  return <div className="modal-fondo">
    <div role="dialog" aria-modal="true" aria-labelledby="adicional-titulo" className="modal space-y-4 sm:max-w-lg">
      <div className="flex items-start justify-between gap-3">
        <h3 id="adicional-titulo" className="modal-titulo">Agregar {esServicio ? 'servicio' : 'repuesto'} adicional · OT #{ordenId}</h3>
        <button type="button" disabled={ocupado} onClick={onClose} className="btn btn-secondary btn-sm">Cerrar adicional</button>
      </div>
      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      {cargando && <p role="status">Cargando catálogo...</p>}
      {!cargando && !bloqueado && (!revision ? <form onSubmit={previsualizar} noValidate className="space-y-4">
        {esServicio ? <div><label htmlFor="adicional-concepto" className="label">Servicio</label>
          <select id="adicional-concepto" className="field" value={seleccion} onChange={(e) => { setSeleccion(e.target.value); setError(''); }}>
            <option value="">Seleccione del catálogo</option>
            {catalogo.map((c, i) => <option key={i} value={i}>{c.nombre}</option>)}
          </select>
        </div> : <SelectorRepuestoOt repuestos={catalogo} value={seleccion} onChange={(valor) => { setSeleccion(valor); setError(''); }} />}
        {catalogo.length === 0 && <p>No hay conceptos activos disponibles.</p>}
        <div><label htmlFor="adicional-cantidad" className="label">Cantidad</label>
          <input id="adicional-cantidad" type="number" className="field" min={fraccionable ? '0.01' : '1'} step={fraccionable ? '0.01' : '1'}
            max={fraccionable ? '99999999.99' : '99999999'} aria-describedby="adicional-cantidad-ayuda" aria-invalid={Boolean(errorCantidad)}
            value={cantidad} onChange={(e) => { setCantidad(e.target.value); setError(''); }} />
          <p id="adicional-cantidad-ayuda" className="mt-1 text-sm text-contenido-secundario">{fraccionable ? 'Mayor que 0, con hasta dos decimales.' : 'Solo cantidades enteras mayores que 0.'}</p>
        </div>
        {concepto && <div className="space-y-1 text-sm">
          {!esServicio && <p>Stock disponible: {Number(disponibleDe(concepto))} {concepto.unidad_medida}{Number(concepto.stock_reservado) > 0 ? ` (${Number(concepto.stock_reservado)} reservados en OT abiertas)` : ''}. {concepto.es_fraccionable ? 'Admite fracciones de hasta dos decimales.' : 'Solo unidades enteras.'}</p>}
          <p>Precio unitario estimado: {moneda(precio)}</p>
          <p>Subtotal estimado: {importeEstimado === null ? '—' : moneda(importeEstimado)}</p>
        </div>}
        <div className="form-acciones"><button type="button" onClick={onClose} className="btn btn-secondary">Cancelar</button><button type="submit" className="btn btn-primary">Revisar adicional</button></div>
      </form> : <section aria-label="Confirmación del adicional" className="space-y-3">
        <p>{revision.etiqueta}</p>
        <p>Cantidad: {revision.datos.cantidad} {revision.datos.unidad_medida_esperada}</p>
        <p>Precio unitario: {moneda(revision.datos.precio_unitario_esperado)}</p>
        <p>Subtotal a confirmar: <strong>{moneda(subtotal(revision.datos.precio_unitario_esperado, revision.datos.cantidad))}</strong></p>
        <p className="text-sm text-contenido-secundario">Se conserva el presupuesto aprobado. El servidor valida el precio al confirmar.{!esServicio && ' Los repuestos adicionales se descontarán al cerrar y entregar la OT.'}</p>
        {pendiente && <p role="status" className="aviso aviso-alerta">Solicitud pendiente de respuesta. Cerrar conserva el UUID en este navegador. Reintentar consulta o completa la misma operación.</p>}
        <div className="form-acciones">
          {!pendiente && <button type="button" disabled={ocupado} onClick={() => setRevision(null)} className="btn btn-secondary">Volver sin guardar</button>}
          <button type="button" disabled={ocupado} onClick={confirmar} className="btn btn-primary">{ocupado ? 'Guardando...' : pendiente ? 'Reintentar misma solicitud' : 'Confirmar adicional'}</button>
        </div>
      </section>)}
    </div>
  </div>;
}
