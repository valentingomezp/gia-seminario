import { useEffect, useState } from 'react';
import { ChevronDown, Eye, History, Wrench } from 'lucide-react';
import { vehiculoService } from '../services/vehiculoService';
import { Aviso, Dato } from './ui';
import EstadoOt from './EstadoOt';

// SCRUM-44: ficha técnica e historial de servicios del vehículo.
// Todo sale de las órdenes de trabajo: qué se le hizo, cuándo, con cuántos km y cuánto se cobró.

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleDateString('es-AR', { dateStyle: 'short' }) : '-';
const formatoKm = (valor) =>
  valor !== null && valor !== undefined ? `${Number(valor).toLocaleString('es-AR')} km` : '-';
const formatoCantidad = (valor) => Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 });

function Indicador({ etiqueta, valor, detalle }) {
  return (
    <div className="rounded-lg border border-borde p-3">
      <p className="text-xs text-contenido-secundario">{etiqueta}</p>
      <p className="mt-0.5 text-lg font-bold text-contenido-titulo">{valor}</p>
      {detalle && <p className="text-xs text-contenido-secundario">{detalle}</p>}
    </div>
  );
}

const Adicional = () => (
  <span className="badge ml-2 border-borde-control bg-superficie-suave text-contenido">Adicional</span>
);

function TrabajoRealizado({ orden, onVerOrden }) {
  return (
    <details className="group rounded-lg border border-borde">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-3 hover:bg-lienzo [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-contenido-secundario transition-transform group-open:rotate-180" />
        <span className="font-semibold text-contenido-titulo">{formatoFecha(orden.fecha_cierre || orden.fecha_generacion)}</span>
        <span className="text-sm text-contenido-secundario">OT #{orden.id}</span>
        <EstadoOt estado={orden.estado} />
        <span className="text-sm text-contenido-secundario">{formatoKm(orden.kilometraje)}</span>
        <span className="min-w-0 flex-1 truncate text-sm">{orden.motivo}</span>
        <span className="font-semibold text-contenido-titulo">{formatoMoneda(orden.totales.total)}</span>
      </summary>
      <div className="space-y-4 border-t border-borde p-3 sm:p-4">
        <dl className="datos-grid">
          <Dato etiqueta="Ingreso">{formatoFecha(orden.fecha_ingreso)}</Dato>
          <Dato etiqueta="Entrega">{formatoFecha(orden.fecha_entrega)}</Dato>
          <Dato etiqueta="Diagnóstico">{orden.diagnostico || '-'}</Dato>
          {orden.observaciones && <Dato etiqueta="Observaciones">{orden.observaciones}</Dato>}
        </dl>
        {orden.servicios.length > 0 && (
          <div className="overflow-x-auto">
            <table className="tabla">
              <caption className="sr-only">Servicios de la OT #{orden.id}</caption>
              <thead><tr><th scope="col">Servicio</th><th scope="col" className="text-right">Cant.</th><th scope="col" className="text-right">Subtotal</th></tr></thead>
              <tbody>
                {orden.servicios.map((s, i) => (
                  <tr key={`s${i}`}>
                    <td>{s.nombre}{s.es_adicional && <Adicional />}</td>
                    <td className="text-right">{s.cantidad}</td>
                    <td className="text-right">{formatoMoneda(s.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {orden.repuestos.length > 0 && (
          <div className="overflow-x-auto">
            <table className="tabla">
              <caption className="sr-only">Repuestos de la OT #{orden.id}</caption>
              <thead><tr><th scope="col">Repuesto / insumo</th><th scope="col" className="text-right">Cant.</th><th scope="col" className="text-right">Subtotal</th></tr></thead>
              <tbody>
                {orden.repuestos.map((r, i) => (
                  <tr key={`r${i}`}>
                    <td>{r.descripcion} <span className="text-xs text-contenido-secundario">({r.codigo})</span>{r.es_adicional && <Adicional />}</td>
                    <td className="text-right">{formatoCantidad(r.cantidad)}</td>
                    <td className="text-right">{formatoMoneda(r.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {onVerOrden && (
          <div className="flex justify-end">
            <button type="button" onClick={() => onVerOrden(orden.id)} className="btn btn-secondary btn-sm" aria-label={`Ver OT #${orden.id}`}>
              <Eye aria-hidden="true" className="h-4 w-4" /> Ver OT
            </button>
          </div>
        )}
      </div>
    </details>
  );
}

function FichaVehiculo({ patente, onVerOrden }) {
  const [ficha, setFicha] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    const cargar = async () => {
      setCargando(true);
      setError('');
      try {
        const respuesta = await vehiculoService.obtenerFicha(patente);
        if (vigente) setFicha(respuesta.data);
      } catch (e) {
        if (vigente) setError(e.response?.data?.mensaje || 'No se pudo cargar el historial del vehículo');
      } finally {
        if (vigente) setCargando(false);
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [patente]);

  if (cargando) return <p className="vacio" role="status">Cargando historial del vehículo...</p>;
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!ficha) return null;

  const { resumen, ultimos_servicios: ultimos, historial } = ficha;

  return (
    <div className="space-y-6">
      <section aria-labelledby="ficha-resumen">
        <h2 id="ficha-resumen" className="panel-titulo mb-3">Ficha técnica</h2>
        {resumen.ot_abierta && (
          <Aviso tipo="info">
            El vehículo está en el taller: OT #{resumen.ot_abierta.id} ({resumen.ot_abierta.estado}).
            {onVerOrden && (
              <> <button type="button" onClick={() => onVerOrden(resumen.ot_abierta.id)} className="btn-link">Ver OT</button></>
            )}
          </Aviso>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Indicador etiqueta="Último kilometraje" valor={formatoKm(resumen.kilometraje_actual)} />
          <Indicador etiqueta="Trabajos realizados" valor={resumen.trabajos_finalizados} detalle={resumen.trabajos_cancelados ? `${resumen.trabajos_cancelados} cancelado${resumen.trabajos_cancelados === 1 ? '' : 's'}` : null} />
          <Indicador etiqueta="Última visita" valor={formatoFecha(resumen.ultima_visita)} detalle={resumen.primera_visita ? `Cliente desde ${formatoFecha(resumen.primera_visita)}` : null} />
          <Indicador etiqueta="Total invertido" valor={formatoMoneda(resumen.total_invertido)} detalle="En trabajos finalizados" />
        </div>
      </section>

      <section aria-labelledby="ficha-ultimos">
        <h2 id="ficha-ultimos" className="panel-titulo mb-3 flex items-center gap-2">
          <Wrench aria-hidden="true" className="h-5 w-5" /> Últimos servicios realizados
        </h2>
        {ultimos.length === 0 ? (
          <p className="vacio">Todavía no hay trabajos finalizados para este vehículo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla tabla-cards">
              <caption className="sr-only">Última vez que se realizó cada servicio</caption>
              <thead><tr><th scope="col">Servicio</th><th scope="col">Última vez</th><th scope="col">Kilometraje</th><th scope="col">Veces</th></tr></thead>
              <tbody>
                {ultimos.map((s) => (
                  <tr key={s.servicio_id}>
                    <td data-label="Servicio">{s.nombre}</td>
                    <td data-label="Última vez">{formatoFecha(s.fecha)} <span className="text-xs text-contenido-secundario">(OT #{s.orden_trabajo_id})</span></td>
                    <td data-label="Kilometraje">{formatoKm(s.kilometraje)}</td>
                    <td data-label="Veces">{s.veces}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="ficha-historial">
        <h2 id="ficha-historial" className="panel-titulo mb-3 flex items-center gap-2">
          <History aria-hidden="true" className="h-5 w-5" /> Historial de servicios
        </h2>
        {historial.length === 0 ? (
          <p className="vacio">El vehículo no tiene órdenes de trabajo registradas.</p>
        ) : (
          <div className="space-y-2">
            {historial.map((orden) => <TrabajoRealizado key={orden.id} orden={orden} onVerOrden={onVerOrden} />)}
          </div>
        )}
      </section>
    </div>
  );
}

export default FichaVehiculo;
