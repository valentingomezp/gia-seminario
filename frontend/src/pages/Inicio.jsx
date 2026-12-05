import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Calculator, FileCheck2, FilePlus2, Hammer, LogIn, PackageSearch, RefreshCw } from 'lucide-react';
import { presupuestoService } from '../services/presupuestoService';
import { listarRepuestos } from '../services/repuestoService';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import { Aviso, Patente } from '../components/ui';
import EstadoOt from '../components/EstadoOt';

const MAXIMO_POR_ETAPA = 5;

const formatoMoneda = (valor) =>
  Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

const formatoFecha = (valor) =>
  valor ? new Date(valor).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '';

const ETAPAS = [
  {
    situacion: 'PENDIENTE_REVISION',
    numero: 1,
    titulo: 'Esperan revisión',
    vacio: 'Ningún vehículo espera revisión.',
    accion: 'Registrar revisión',
    icono: ClipboardCheck,
  },
  {
    situacion: 'PENDIENTE_PRESUPUESTO',
    numero: 2,
    titulo: 'Para presupuestar',
    vacio: 'No hay presupuestos por generar.',
    accion: 'Generar presupuesto',
    icono: Calculator,
  },
  {
    situacion: 'PRESUPUESTADO',
    numero: 3,
    titulo: 'Esperan aprobación',
    vacio: 'No hay presupuestos por aprobar.',
    accion: 'Aprobar o rechazar',
    icono: FileCheck2,
  },
];

function TarjetaIngreso({ ingreso, etapa, onAbrir }) {
  const Icono = etapa.icono;
  return (
    <li>
      <button
        type="button"
        onClick={() => onAbrir(etapa.situacion, ingreso)}
        className="w-full rounded-lg border border-borde bg-superficie p-3 text-left transition-colors hover:border-borde-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco"
      >
        <span className="flex items-center justify-between gap-2">
          <Patente valor={ingreso.vehiculo?.patente} />
          <span className="text-xs text-contenido-secundario">{formatoFecha(ingreso.fecha_hora_inicio)}</span>
        </span>
        <span className="mt-2 block truncate font-medium text-contenido-titulo">
          {ingreso.vehiculo?.marca} {ingreso.vehiculo?.modelo}
        </span>
        <span className="block truncate text-sm text-contenido-secundario">
          {ingreso.cliente?.apellido}, {ingreso.cliente?.nombre}
        </span>
        {etapa.situacion === 'PRESUPUESTADO' && (
          <span className="mt-1 block font-semibold text-contenido-titulo">{formatoMoneda(ingreso.total)}</span>
        )}
        <span className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-contenido-fuerte">
          <Icono aria-hidden="true" className="h-4 w-4" /> {etapa.accion}
        </span>
      </button>
    </li>
  );
}

function TarjetaOt({ vehiculo, cliente, fecha, onAbrir, children }) {
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="w-full rounded-lg border border-borde bg-superficie p-3 text-left transition-colors hover:border-borde-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco"
      >
        <span className="flex items-center justify-between gap-2">
          <Patente valor={vehiculo?.patente} />
          <span className="text-xs text-contenido-secundario">{formatoFecha(fecha)}</span>
        </span>
        <span className="mt-2 block truncate font-medium text-contenido-titulo">{vehiculo?.marca} {vehiculo?.modelo}</span>
        <span className="block truncate text-sm text-contenido-secundario">{cliente?.apellido}, {cliente?.nombre}</span>
        <span className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-contenido-fuerte">{children}</span>
      </button>
    </li>
  );
}

function ColumnaOt({ numero, titulo, cantidad, cargando, vacio, verTodas, onVerTodas, children }) {
  const id = `etapa-${numero}`;
  return (
    <section aria-labelledby={id} className="rounded-xl bg-superficie-suave p-3">
      <h2 id={id} className="mb-3 flex items-center gap-2 px-1 font-semibold">
        <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-accion text-xs font-bold text-white">{numero}</span>
        <span className="flex-1">{titulo}</span>
        <span className="text-lg font-bold">{cargando ? '–' : cantidad}</span>
      </h2>
      {cargando && <p className="px-1 py-4 text-sm text-contenido-secundario">Cargando...</p>}
      {!cargando && cantidad === 0 && <p className="px-1 py-4 text-sm text-contenido-secundario">{vacio}</p>}
      {!cargando && cantidad > 0 && <ul className="space-y-2">{children}</ul>}
      {cantidad > MAXIMO_POR_ETAPA && (
        <button type="button" onClick={onVerTodas} className="btn-link mt-3 px-1">{verTodas}</button>
      )}
    </section>
  );
}

function Inicio({ onRegistrarIngreso, onAbrirIngreso, onVerEtapa, onVerStock, onVerOrdenes }) {
  const [ingresos, setIngresos] = useState(null);
  const [porGenerar, setPorGenerar] = useState([]);
  const [ordenesAbiertas, setOrdenesAbiertas] = useState([]);
  const [aReponer, setAReponer] = useState(0);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    try {
      const [pendientes, stock, aGenerar, abiertas] = await Promise.allSettled([
        presupuestoService.listarPendientes(),
        listarRepuestos({ buscar: '', estado: 'todos', orden: 'descripcion' }),
        ordenTrabajoService.listarPorGenerar(),
        ordenTrabajoService.listar({ abiertas: true }),
      ]);
      for (const resultado of [pendientes, aGenerar, abiertas]) {
        if (resultado.status === 'rejected') throw resultado.reason;
      }
      setIngresos(pendientes.value.data ?? []);
      setPorGenerar(aGenerar.value.data ?? []);
      setOrdenesAbiertas(abiertas.value.data ?? []);
      setAReponer(stock.status === 'fulfilled' ? (stock.value.resumen?.necesitan_reposicion ?? 0) : 0);
    } catch {
      setIngresos([]);
      setError('No se pudo cargar el tablero. Revisá que el servidor esté en marcha y actualizá.');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial del tablero
    cargar();
  }, [cargar]);

  const hoy = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const cargando = ingresos === null;

  return (
    <div className="pagina">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="pagina-titulo">En el taller</h1>
          <p className="pagina-descripcion first-letter:uppercase">{hoy}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={cargar} disabled={cargando} className="btn btn-secondary">
            <RefreshCw aria-hidden="true" className="h-4 w-4" /> Actualizar
          </button>
          <button type="button" onClick={onRegistrarIngreso} className="btn btn-primary flex-1 sm:flex-none">
            <LogIn aria-hidden="true" className="h-4 w-4" /> Registrar ingreso
          </button>
        </div>
      </header>

      {error && <Aviso tipo="error">{error}</Aviso>}

      {aReponer > 0 && (
        <div className="aviso aviso-alerta items-center justify-between">
          <span className="flex items-center gap-3">
            <PackageSearch aria-hidden="true" className="h-4 w-4 shrink-0" />
            {aReponer === 1 ? '1 repuesto necesita reposición.' : `${aReponer} repuestos necesitan reposición.`}
          </span>
          <button type="button" onClick={onVerStock} className="shrink-0 font-semibold underline underline-offset-2">Ver stock</button>
        </div>
      )}

      <div aria-busy={cargando} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {ETAPAS.map((etapa) => {
          const lista = (ingresos ?? []).filter((i) => i.situacion === etapa.situacion);
          const titulo = `etapa-${etapa.numero}`;
          return (
            <section key={etapa.situacion} aria-labelledby={titulo} className="rounded-xl bg-superficie-suave p-3">
              <h2 id={titulo} className="mb-3 flex items-center gap-2 px-1 font-semibold">
                <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-accion text-xs font-bold text-white">{etapa.numero}</span>
                <span className="flex-1">{etapa.titulo}</span>
                <span className="text-lg font-bold">{cargando ? '–' : lista.length}</span>
              </h2>
              {cargando && <p className="px-1 py-4 text-sm text-contenido-secundario">Cargando...</p>}
              {!cargando && lista.length === 0 && <p className="px-1 py-4 text-sm text-contenido-secundario">{etapa.vacio}</p>}
              {!cargando && lista.length > 0 && (
                <ul className="space-y-2">
                  {lista.slice(0, MAXIMO_POR_ETAPA).map((ingreso) => (
                    <TarjetaIngreso key={ingreso.id} ingreso={ingreso} etapa={etapa} onAbrir={onAbrirIngreso} />
                  ))}
                </ul>
              )}
              {lista.length > MAXIMO_POR_ETAPA && (
                <button type="button" onClick={() => onVerEtapa(etapa.situacion)} className="btn-link mt-3 px-1">
                  Ver los {lista.length}
                </button>
              )}
            </section>
          );
        })}
      </div>

      <div aria-busy={cargando} className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ColumnaOt
          numero={4}
          titulo="Para generar OT"
          cantidad={porGenerar.length}
          cargando={cargando}
          vacio="No hay presupuestos aprobados sin OT."
          verTodas={`Ver los ${porGenerar.length}`}
          onVerTodas={() => onVerOrdenes({ tab: 'por-generar' })}
        >
          {porGenerar.slice(0, MAXIMO_POR_ETAPA).map((p) => (
            <TarjetaOt
              key={p.id}
              vehiculo={p.vehiculo}
              cliente={p.cliente}
              fecha={p.fecha_hora_inicio}
              onAbrir={() => onVerOrdenes({ tab: 'por-generar', patente: p.vehiculo?.patente || '' })}
            >
              <span className="flex items-center gap-1.5"><FilePlus2 aria-hidden="true" className="h-4 w-4" /> Generar OT</span>
              <span>{formatoMoneda(p.total)}</span>
            </TarjetaOt>
          ))}
        </ColumnaOt>
        <ColumnaOt
          numero={5}
          titulo="Órdenes en curso"
          cantidad={ordenesAbiertas.length}
          cargando={cargando}
          vacio="No hay órdenes de trabajo abiertas."
          verTodas={`Ver las ${ordenesAbiertas.length}`}
          onVerTodas={() => onVerOrdenes({ tab: 'ordenes' })}
        >
          {ordenesAbiertas.slice(0, MAXIMO_POR_ETAPA).map((o) => (
            <TarjetaOt
              key={o.id}
              vehiculo={o.vehiculo}
              cliente={o.cliente}
              fecha={o.fecha_generacion}
              onAbrir={() => onVerOrdenes({ tab: 'ordenes', otId: o.id })}
            >
              <span className="flex items-center gap-1.5"><Hammer aria-hidden="true" className="h-4 w-4" /> OT #{o.id}</span>
              <EstadoOt estado={o.estado} />
            </TarjetaOt>
          ))}
        </ColumnaOt>
      </div>
    </div>
  );
}

export default Inicio;
