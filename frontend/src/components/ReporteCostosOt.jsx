import { useEffect, useState } from 'react';
import { ChartColumn, Download, Eye, Printer, RefreshCw, Search, Table2 } from 'lucide-react';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import { Aviso, Patente } from './ui';
import Logo from './Logo';
import GraficosReporte from './GraficosReporte';
import { describirPeriodo, descargarArchivo, generarCsv, nombreArchivo } from '../utils/exportarReporte';

// SCRUM-26: reporte de costos y margen de las OT finalizadas.
// La OT no guarda costos: el costo de los repuestos lo calcula el backend con el precio
// de costo que tenía cada repuesto cuando se usó.

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleDateString('es-AR', { dateStyle: 'short' }) : '-';

const formatoMargen = (valor) =>
  valor === null || valor === undefined ? '-' : `${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`;

const claseGanancia = (valor) => (Number(valor) < 0 ? 'text-contenido-error-700' : 'text-contenido-exito-700');

const mensajeDeError = (error) => {
  const detalle = error.response?.data?.errores?.join(' · ');
  return `${error.response?.data?.mensaje || 'Error al generar el reporte de costos'}${detalle ? `: ${detalle}` : ''}`;
};

const PERIODO_VACIO = { desde: '', hasta: '' };

function Indicador({ etiqueta, valor, detalle, clase = 'text-contenido-titulo' }) {
  return (
    <div className="panel">
      <p className="text-sm text-contenido-secundario">{etiqueta}</p>
      <p className={`mt-1 text-2xl font-bold ${clase}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-contenido-secundario">{detalle}</p>}
    </div>
  );
}

function ReporteCostosOt({ onVer }) {
  const [periodo, setPeriodo] = useState(PERIODO_VACIO);
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  // SCRUM-27: lo exportado corresponde al período del reporte generado, no a fechas sin aplicar.
  const [periodoAplicado, setPeriodoAplicado] = useState(PERIODO_VACIO);
  const [generado, setGenerado] = useState(null);
  // SCRUM-159: los gráficos van en una pestaña aparte; el filtro de fechas es común a las dos.
  const [pestana, setPestana] = useState('reporte');

  const cargar = async (periodoActual = periodo) => {
    const { desde, hasta } = periodoActual;
    if (desde && hasta && desde > hasta) {
      setError('La fecha "desde" no puede ser posterior a la fecha "hasta".');
      return;
    }
    setError('');
    setCargando(true);
    try {
      const respuesta = await ordenTrabajoService.reporteCostos(periodoActual);
      setReporte(respuesta.data);
      setPeriodoAplicado(periodoActual);
      setGenerado(new Date());
    } catch (e) {
      setReporte(null);
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  };

  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- carga inicial al abrir */
  useEffect(() => { cargar(); }, []);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  // La impresión siempre sale en modo claro (en modo oscuro saldría texto claro sobre papel blanco).
  // Vale tanto para el botón como para Ctrl+P; al terminar se restaura el tema elegido.
  useEffect(() => {
    const raiz = document.documentElement;
    let temaPrevio = null;
    const antes = () => { temaPrevio = raiz.dataset.theme ?? null; raiz.dataset.theme = 'light'; };
    const despues = () => {
      if (temaPrevio === null) delete raiz.dataset.theme; else raiz.dataset.theme = temaPrevio;
    };
    window.addEventListener('beforeprint', antes);
    window.addEventListener('afterprint', despues);
    return () => { window.removeEventListener('beforeprint', antes); window.removeEventListener('afterprint', despues); };
  }, []);

  const descargarExcel = () => {
    descargarArchivo(nombreArchivo(periodoAplicado, generado || new Date()), generarCsv(reporte, periodoAplicado, generado || new Date()));
  };

  const resumen = reporte?.resumen;
  const ordenes = reporte?.ordenes || [];

  return (
    <div className="space-y-4">
      <div className="tabs print:hidden" role="tablist" aria-label="Vista del reporte de costos">
        <button type="button" role="tab" aria-selected={pestana === 'reporte'} onClick={() => setPestana('reporte')} className={`tab ${pestana === 'reporte' ? 'tab-activa' : ''}`}>
          <Table2 aria-hidden="true" size={17} /> Reporte
        </button>
        <button type="button" role="tab" aria-selected={pestana === 'graficos'} onClick={() => setPestana('graficos')} className={`tab ${pestana === 'graficos' ? 'tab-activa' : ''}`}>
          <ChartColumn aria-hidden="true" size={17} /> Gráficos
        </button>
      </div>

      {/* Encabezado que solo aparece en la hoja impresa / PDF */}
      {resumen && pestana === 'reporte' && (
        <div className="hidden print:mb-4 print:flex print:items-center print:gap-4 print:border-b print:border-borde print:pb-4">
          <Logo titulo="" className="h-20 w-auto" />
          <div>
            <p className="text-xl font-bold text-contenido-titulo">Taller El Palomo — Reporte de costos de órdenes de trabajo</p>
            <p className="text-sm text-contenido-secundario">
              {describirPeriodo(periodoAplicado)} · Generado el {generado ? generado.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : ''}
            </p>
          </div>
        </div>
      )}
      <div className="panel print:hidden">
        <form
          onSubmit={(e) => { e.preventDefault(); cargar(); }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label htmlFor="rep-desde" className="label">Cerradas desde</label>
            <input id="rep-desde" type="date" value={periodo.desde} onChange={(e) => setPeriodo({ ...periodo, desde: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="rep-hasta" className="label">Cerradas hasta</label>
            <input id="rep-hasta" type="date" value={periodo.hasta} onChange={(e) => setPeriodo({ ...periodo, hasta: e.target.value })} className="field" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-secondary flex-1">
              <Search aria-hidden="true" className="h-4 w-4" /> Generar reporte
            </button>
            <button type="button" onClick={() => { setPeriodo(PERIODO_VACIO); cargar(PERIODO_VACIO); }} title="Limpiar período" aria-label="Limpiar período" className="btn btn-secondary px-3">
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-contenido-secundario">
          Incluye solo órdenes finalizadas. El costo de cada repuesto es el que tenía cuando se usó.
          La mano de obra no tiene costo cargado: cuenta completa como ganancia.
        </p>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {cargando && <p className="text-sm text-contenido-secundario">Generando reporte...</p>}

      {!cargando && resumen && pestana === 'graficos' && (
        ordenes.length === 0
          ? <div className="panel"><p className="vacio">No hay órdenes de trabajo finalizadas en el período.</p></div>
          : (
            <>
              <p className="text-sm text-contenido-secundario">
                {describirPeriodo(periodoAplicado)} · {resumen.cantidad_ordenes} {resumen.cantidad_ordenes === 1 ? 'orden' : 'órdenes'}
              </p>
              <GraficosReporte reporte={reporte} />
            </>
          )
      )}

      {!cargando && resumen && pestana === 'reporte' && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <p className="text-sm text-contenido-secundario">
              {describirPeriodo(periodoAplicado)} · {resumen.cantidad_ordenes} {resumen.cantidad_ordenes === 1 ? 'orden' : 'órdenes'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={descargarExcel} disabled={ordenes.length === 0} className="btn btn-secondary">
                <Download aria-hidden="true" className="h-4 w-4" /> Descargar Excel
              </button>
              <button type="button" onClick={() => window.print()} disabled={ordenes.length === 0} className="btn btn-secondary">
                <Printer aria-hidden="true" className="h-4 w-4" /> Imprimir / PDF
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
            <Indicador
              etiqueta="Total cobrado"
              valor={formatoMoneda(resumen.total_cobrado)}
              detalle={`${resumen.cantidad_ordenes} ${resumen.cantidad_ordenes === 1 ? 'orden finalizada' : 'órdenes finalizadas'}`}
            />
            <Indicador
              etiqueta="Costo de repuestos"
              valor={formatoMoneda(resumen.costo_repuestos)}
              detalle={`Cobrado en repuestos: ${formatoMoneda(resumen.cobrado_repuestos)}`}
            />
            <Indicador
              etiqueta="Ganancia"
              valor={formatoMoneda(resumen.ganancia)}
              detalle={`Mano de obra: ${formatoMoneda(resumen.cobrado_servicios)}`}
              clase={claseGanancia(resumen.ganancia)}
            />
            <Indicador etiqueta="Margen" valor={formatoMargen(resumen.margen_porcentaje)} detalle="Ganancia sobre lo cobrado" />
          </div>

          {resumen.repuestos_sin_costo > 0 && (
            <Aviso tipo="alerta">
              No se pudo determinar el costo de {resumen.repuestos_sin_costo} repuesto(s); no se restaron de la ganancia.
            </Aviso>
          )}

          <div className="panel">
            {ordenes.length === 0 ? (
              <p className="vacio">No hay órdenes de trabajo finalizadas en el período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla tabla-cards">
                  <thead>
                    <tr>
                      <th>OT</th>
                      <th>Vehículo</th>
                      <th>Cliente</th>
                      <th>Cierre</th>
                      <th className="text-right">Cobrado</th>
                      <th className="text-right">Costo repuestos</th>
                      <th className="text-right">Ganancia</th>
                      <th className="text-right">Margen</th>
                      <th className="print:hidden"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordenes.map((o) => (
                      <tr key={o.id}>
                        <td data-label="OT"><p className="font-semibold text-contenido-titulo">#{o.id}</p></td>
                        <td data-label="Vehículo">
                          <Patente valor={o.vehiculo?.patente} />
                          <p className="text-xs text-contenido-secundario">{o.vehiculo?.marca} {o.vehiculo?.modelo}</p>
                        </td>
                        <td data-label="Cliente">{o.cliente?.apellido}, {o.cliente?.nombre}</td>
                        <td data-label="Cierre" className="whitespace-nowrap">{formatoFecha(o.fecha_cierre)}</td>
                        <td data-label="Cobrado" className="text-right">{formatoMoneda(o.total_cobrado)}</td>
                        <td data-label="Costo repuestos" className="text-right">{formatoMoneda(o.costo_repuestos)}</td>
                        <td data-label="Ganancia" className={`text-right font-medium ${claseGanancia(o.ganancia)}`}>{formatoMoneda(o.ganancia)}</td>
                        <td data-label="Margen" className="text-right">{formatoMargen(o.margen_porcentaje)}</td>
                        <td className="text-right whitespace-nowrap print:hidden">
                          {onVer && (
                            <button onClick={() => onVer(o.id)} className="btn btn-secondary btn-sm" aria-label={`Ver OT #${o.id}`}>
                              <Eye aria-hidden="true" className="h-4 w-4" /> Ver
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
        </>
      )}
    </div>
  );
}

export default ReporteCostosOt;
