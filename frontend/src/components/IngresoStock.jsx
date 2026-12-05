import { useEffect, useRef, useState } from 'react';
import Campo from './CampoRepuesto';
import { consultarRepuesto, registrarIngresoStock } from '../services/repuestoService';
const textoError = (e) => e?.response?.data?.mensaje || 'No se pudo confirmar la respuesta. Reintentá esta misma solicitud; no se enviará otro aumento.';
const cantidadTexto = (v) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const centesimas = (v) => { const [e,d=''] = String(v).split('.'); return BigInt(e)*100n + BigInt(d.padEnd(2,'0')); };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nuevoId = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // getRandomValues también permite generar UUID v4 en navegadores sin randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
};
const boton = 'btn btn-primary';

export default function IngresoStock({ repuesto, onClose, onSaved }) {
  const almacenamiento = 'scrum50:pendiente:' + JSON.stringify([repuesto.codigo, repuesto.cuit_proveedor]);
  const [actual, setActual] = useState(null);
  const [cantidad, setCantidad] = useState('');
  const [revision, setRevision] = useState(false);
  const [pendiente, setPendiente] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const bloqueo = useRef(false);
  useEffect(() => {
    let vigente = true;
    consultarRepuesto(repuesto.codigo, repuesto.cuit_proveedor).then((r) => {
      if (!vigente) return;
      const guardada = localStorage.getItem(almacenamiento);
      if (guardada) {
        const solicitud = JSON.parse(guardada);
        if (!UUID.test(solicitud.solicitud_id) || typeof solicitud.cantidad !== 'number' || !Number.isFinite(solicitud.cantidad) || solicitud.cantidad <= 0) throw new Error('Solicitud pendiente inválida.');
        setPendiente(solicitud); setCantidad(String(solicitud.cantidad)); setRevision(true);
      }
      setActual(r.data);
    }).catch((e) => { if (vigente) setError(e?.response?.data?.mensaje || 'No se pudo abrir el ingreso o recuperar su solicitud pendiente. No se enviaron cambios.'); });
    return () => { vigente = false; };
  }, [almacenamiento, repuesto.codigo, repuesto.cuit_proveedor]);

  const previsualizar = (e) => {
    e.preventDefault(); setError('');
    if (!/^\d+(\.\d{1,2})?$/.test(cantidad) || !Number.isFinite(Number(cantidad)) || Number(cantidad) <= 0 || Number(cantidad) > 99999999.99) return setError('Ingrese una cantidad positiva, con hasta dos decimales y dentro del máximo de 99999999.99.');
    if (!actual.es_fraccionable && !Number.isInteger(Number(cantidad))) return setError('El artículo no es fraccionable: ingrese una cantidad entera.');
    if (centesimas(actual.stock_actual) + centesimas(cantidad) > 9999999999n) return setError('El aumento supera el stock máximo de 99999999.99.');
    setRevision(true);
  };
  const confirmar = async () => {
    if (bloqueo.current) return;
    bloqueo.current = true; setOcupado(true); setError('');
    let solicitud = pendiente;
    let enviado = false;
    try {
      if (!solicitud) {
        const guardada = localStorage.getItem(almacenamiento);
        if (guardada) {
          const previa = JSON.parse(guardada);
          if (!UUID.test(previa.solicitud_id) || typeof previa.cantidad !== 'number' || !Number.isFinite(previa.cantidad) || previa.cantidad <= 0) throw new Error('Solicitud pendiente inválida.');
          solicitud = previa; setPendiente(previa); setCantidad(String(previa.cantidad));
          if (previa.cantidad !== Number(cantidad)) {
            setError('Hay otra cantidad pendiente. Resuelva esa misma solicitud antes de registrar un nuevo aumento.');
            return;
          }
        }
      }
      if (!solicitud) {
        solicitud = { solicitud_id: nuevoId(), cantidad: Number(cantidad), confirmado: true, unidad_medida_esperada: actual.unidad_medida, es_fraccionable_esperado: actual.es_fraccionable };
        // Persistir antes de enviar: un timeout o recarga reutiliza exactamente el UUID.
        localStorage.setItem(almacenamiento, JSON.stringify(solicitud));
        setPendiente(solicitud);
      }
      enviado = true;
      const r = await registrarIngresoStock(repuesto.codigo, repuesto.cuit_proveedor, solicitud);
      // Si falla la limpieza local, conservar el UUID sigue siendo seguro al reabrir.
      try { localStorage.removeItem(almacenamiento); } catch { /* sin nuevo incremento */ }
      await onSaved(r);
    } catch (e) {
      const status = e?.response?.status, codigo = e?.response?.data?.codigo;
      if (status === 400 || status === 404 || codigo === 'UNIDAD_CAMBIADA' || codigo === 'STOCK_INCOMPATIBLE') {
        try {
          localStorage.removeItem(almacenamiento); setPendiente(null); setRevision(false);
        } catch { /* Mantener UUID ante almacenamiento inaccesible. */ }
      }
      setError(enviado ? textoError(e) : 'No se pudo preparar o conservar el identificador de la solicitud. No se envió ningún aumento. Revise el almacenamiento del navegador.');
    } finally { bloqueo.current = false; setOcupado(false); }
  };
  const previsto = actual && cantidad && /^\d+(\.\d{1,2})?$/.test(cantidad) ? Number(centesimas(actual.stock_actual) + centesimas(cantidad)) / 100 : null;
  return <div className="modal-fondo">
    <div role="dialog" aria-modal="true" aria-labelledby="ingreso-stock-titulo" className="modal space-y-4 sm:max-w-lg">
      <div className="flex justify-between gap-3"><div><h3 id="ingreso-stock-titulo" className="modal-titulo">Registrar ingreso de stock</h3><p className="text-sm text-contenido-secundario">{repuesto.codigo} · CUIT {repuesto.cuit_proveedor}</p></div><button type="button" disabled={ocupado} onClick={onClose} aria-label="Cerrar ingreso de stock" className="btn btn-secondary btn-sm">Cerrar</button></div>
      {error && <p role="alert" className="aviso aviso-error mb-0">{error}</p>}
      {!actual && !error && <p role="status">Cargando stock vigente...</p>}
      {actual && <>
        <p className="rounded-lg bg-superficie-suave p-3 text-sm">Stock actual consultado: <strong>{cantidadTexto(actual.stock_actual)} {actual.unidad_medida}</strong></p>
        {!revision ? <form onSubmit={previsualizar} className="space-y-4" noValidate>
          <Campo id="cantidad-ingreso" titulo="Cantidad a ingresar" type="number" required min={actual.es_fraccionable ? '0.01' : '1'} step={actual.es_fraccionable ? '0.01' : '1'} value={cantidad} onChange={setCantidad} />
          <p className="text-sm text-contenido-secundario">{actual.es_fraccionable ? 'Admite hasta dos decimales.' : 'Solo cantidades enteras.'} Unidad: {actual.unidad_medida}.</p>
          <div className="form-acciones"><button type="button" onClick={onClose} className="btn btn-secondary">Cancelar</button><button type="submit" className={boton}>Previsualizar ingreso</button></div>
        </form> : <section aria-label="Confirmación del ingreso" className="space-y-3">
          <p>Aumento: <strong>{cantidadTexto(cantidad)} {actual.unidad_medida}</strong></p>
          {!pendiente && <p>Nuevo stock previsto: <strong>{cantidadTexto(previsto)} {actual.unidad_medida}</strong></p>}
          <p className="text-sm text-contenido-secundario">{pendiente ? 'El reintento consultará o completará la misma solicitud. Si ya se registró, no volverá a sumar.' : 'El servidor sumará sobre el stock vigente al confirmar. Otro ingreso concurrente puede cambiar el saldo previsto.'}</p>
          {pendiente && <p role="status" className="aviso aviso-alerta mb-0">Solicitud pendiente de respuesta. Reintentar conserva el identificador y evita duplicar el aumento. Cerrar conserva esta solicitud en este navegador.</p>}
          <div className="form-acciones">{!pendiente && <button type="button" disabled={ocupado} onClick={() => setRevision(false)} className="btn btn-secondary">Volver sin guardar</button>}<button type="button" disabled={ocupado} className={boton} onClick={confirmar}>{ocupado ? 'Guardando...' : pendiente ? 'Reintentar misma solicitud' : 'Confirmar ingreso'}</button></div>
        </section>}
      </>}
    </div>
  </div>;
}
