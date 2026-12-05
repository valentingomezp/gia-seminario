import { useEffect, useState } from 'react';
import { consultarReservasRepuesto } from '../services/repuestoService';
import { Patente } from './ui';
import EstadoOt from './EstadoOt';

// SCRUM-164: reserva de repuestos en Órdenes de Trabajo.
// El stock físico se divide en lo reservado por OT abiertas y lo disponible para nuevas OT.

const cantidad = (v) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const fecha = (v) => (v ? new Date(v).toLocaleDateString('es-AR') : '-');

export function ReservasRepuesto({ repuesto, onClose }) {
  const [reservas, setReservas] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    consultarReservasRepuesto(repuesto.codigo, repuesto.cuit_proveedor)
      .then((r) => { if (vigente) setReservas(r.data); })
      .catch(() => { if (vigente) setError('No se pudieron consultar las reservas. Intentá nuevamente.'); });
    return () => { vigente = false; };
  }, [repuesto.codigo, repuesto.cuit_proveedor]);

  return (
    <div className="modal-fondo">
      <div role="dialog" aria-modal="true" aria-labelledby="reservas-titulo" className="modal space-y-4 sm:max-w-xl">
        <div className="flex justify-between gap-3">
          <div>
            <h3 id="reservas-titulo" className="modal-titulo">Stock reservado</h3>
            <p className="text-sm text-contenido-secundario">{repuesto.codigo} · {repuesto.descripcion}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar reservas" className="btn btn-secondary btn-sm">Cerrar</button>
        </div>
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-superficie-suave p-3 text-sm">
          <div><dt className="text-contenido-secundario">En stock</dt><dd className="font-semibold">{cantidad(repuesto.stock_actual)}</dd></div>
          <div><dt className="text-contenido-secundario">Reservado</dt><dd className="font-semibold">{cantidad(repuesto.stock_reservado)}</dd></div>
          <div><dt className="text-contenido-secundario">Disponible</dt><dd className="font-semibold">{cantidad(repuesto.stock_disponible)}</dd></div>
        </dl>
        <p className="text-sm text-contenido-secundario">
          Órdenes de trabajo abiertas que tienen apartado este artículo. Se descuenta del stock al cerrarlas y entregarlas;
          si se cancelan, la reserva se libera.
        </p>
        {error && <p role="alert" className="text-sm text-contenido-error-700">{error}</p>}
        {!error && reservas === null && <p className="text-sm text-contenido-secundario">Cargando reservas...</p>}
        {reservas?.length === 0 && <p className="vacio">No hay reservas para este artículo.</p>}
        {reservas?.length > 0 && (
          <ul className="divide-y divide-borde">
            {reservas.map((r) => (
              <li key={r.orden_trabajo_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-semibold text-contenido-titulo">OT #{r.orden_trabajo_id} <EstadoOt estado={r.estado} /></p>
                  <p className="text-xs text-contenido-secundario">
                    {r.cliente?.apellido}, {r.cliente?.nombre} · generada el {fecha(r.fecha_generacion)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Patente valor={r.vehiculo?.patente} />
                  <span className="font-semibold">{cantidad(r.cantidad)} {repuesto.unidad_medida}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Celda de stock: lo disponible destacado y, si hay reservas, cuánto hay en stock y cuánto está apartado.
export default function StockRepuesto({ repuesto, onVerReservas }) {
  const disponible = repuesto.stock_disponible ?? repuesto.stock_actual;
  const reservado = Number(repuesto.stock_reservado || 0);
  return (
    <>
      <strong>{cantidad(disponible)}</strong> <span className="text-contenido-secundario">{repuesto.unidad_medida}</span>
      {reservado > 0 && (
        <span className="block text-xs text-contenido-secundario">
          En stock {cantidad(repuesto.stock_actual)} ·{' '}
          {onVerReservas ? (
            <button type="button" onClick={() => onVerReservas(repuesto)} className="font-medium text-contenido-info-700 underline underline-offset-2 hover:text-contenido-info-800" aria-label={`Ver ${cantidad(reservado)} reservados de ${repuesto.codigo}`}>
              {cantidad(reservado)} reservado{reservado === 1 ? '' : 's'}
            </button>
          ) : `${cantidad(reservado)} reservado${reservado === 1 ? '' : 's'}`}
        </span>
      )}
    </>
  );
}
