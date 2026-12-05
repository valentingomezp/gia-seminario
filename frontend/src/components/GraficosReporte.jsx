import { useEffect, useMemo, useState } from 'react';
import { consultarHistorialPrecios } from '../services/repuestoService';
import BuscadorRepuesto from './BuscadorRepuesto';
import { GraficoTorta, SelectorVista, GraficoBarras, GraficoColumnas, GraficoLineas, Leyenda, TablaDatos } from './Graficos';
import { COLORES, TEXTO_SOBRE, porcionesTorta, agruparPorMes, etiquetaMes, serieDePrecios, variacion } from '../utils/graficosReporte';

// SCRUM-159: gráficos del reporte de costos.
//  1. Cobrado por mes, separado en costo de repuestos y ganancia.
//  2. Margen por mes.
//  3. Repuestos con mayor costo en el período (elegir uno lo muestra en el gráfico 4).
//  4. Evolución de precios (costo y venta) del repuesto elegido.

const moneda = (v) => Number(v || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const monedaExacta = (v) => Number(v || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 });
const monedaEje = (v) => `$ ${compacto.format(v)}`;
const porcentaje = (v) => (v === null || v === undefined ? '-' : `${Number(v).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`);
const conSigno = (v) => (v === null ? '-' : `${v > 0 ? '+' : ''}${porcentaje(v)}`);
const fechaCorta = (v) => new Date(v).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });

const SERIES_MES = [
  { clave: 'costo_repuestos', nombre: 'Costo de repuestos', color: COLORES.costo },
  { clave: 'ganancia', nombre: 'Ganancia', color: COLORES.venta },
];
const SERIES_PRECIO = [
  { clave: 'venta', nombre: 'Precio de venta', color: COLORES.venta },
  { clave: 'costo', nombre: 'Precio de costo', color: COLORES.costo },
];

function Panel({ titulo, descripcion, accion, children, className = '' }) {
  return (
    <section className={`panel min-w-0 break-inside-avoid ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="panel-titulo">{titulo}</h3>
        {accion}
      </div>
      {descripcion && <p className="mb-3 mt-0.5 text-xs text-contenido-secundario">{descripcion}</p>}
      {children}
    </section>
  );
}

const claveRepuesto = (r) => `${r.codigo}|${r.cuit_proveedor}`;

function EvolucionPrecios({ repuesto }) {
  const [estado, setEstado] = useState({ clave: null, historial: [], error: '' });
  const clave = claveRepuesto(repuesto);

  useEffect(() => {
    let vigente = true;
    consultarHistorialPrecios(repuesto.codigo, repuesto.cuit_proveedor)
      .then((r) => { if (vigente) setEstado({ clave, historial: r.data || [], error: '' }); })
      .catch(() => { if (vigente) setEstado({ clave, historial: [], error: 'No se pudo consultar el historial de precios.' }); });
    return () => { vigente = false; };
  }, [clave, repuesto.codigo, repuesto.cuit_proveedor]);

  const cargando = estado.clave !== clave;
  const puntos = useMemo(() => serieDePrecios(
    estado.historial,
    { costo: repuesto.precio_costo_actual, venta: repuesto.precio_venta_actual }
  ).map((p) => ({ ...p, x: p.fecha })), [estado.historial, repuesto.precio_costo_actual, repuesto.precio_venta_actual]);

  if (cargando) return <p className="text-sm text-contenido-secundario">Cargando historial de precios...</p>;
  if (estado.error) return <p role="alert" className="text-sm text-contenido-error-700">{estado.error}</p>;
  if (puntos.length === 0) return <p className="vacio">Este repuesto no tiene precios registrados.</p>;

  const cambios = [...estado.historial].sort((a, b) => new Date(a.fecha_actualizacion) - new Date(b.fecha_actualizacion));
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];

  return (
    <>
      {cambios.length === 0 ? (
        <p className="mb-3 text-sm text-contenido-secundario">El precio no cambió desde que se registró el repuesto.</p>
      ) : (
        <dl className="mb-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-contenido-secundario">Costo desde {fechaCorta(cambios[0].fecha_actualizacion)}</dt>
            <dd className="font-semibold text-contenido-titulo">{conSigno(variacion(primero.costo, ultimo.costo))}</dd>
          </div>
          <div>
            <dt className="text-xs text-contenido-secundario">Venta desde {fechaCorta(cambios[0].fecha_actualizacion)}</dt>
            <dd className="font-semibold text-contenido-titulo">{conSigno(variacion(primero.venta, ultimo.venta))}</dd>
          </div>
          <div>
            <dt className="text-xs text-contenido-secundario">Cambios de precio</dt>
            <dd className="font-semibold text-contenido-titulo">{cambios.length}</dd>
          </div>
        </dl>
      )}
      <Leyenda series={SERIES_PRECIO} forma="linea" />
      <div className="mt-2">
        <GraficoLineas
          titulo={`Evolución de precios de ${repuesto.descripcion}`}
          puntos={puntos}
          series={SERIES_PRECIO}
          escalonado
          formato={monedaExacta}
          formatoEje={monedaEje}
          etiquetaX={fechaCorta}
        />
      </div>
      {cambios.length > 0 && (
        <TablaDatos
          titulo={`Cambios de precio de ${repuesto.descripcion}`}
          columnas={['Fecha', 'Costo anterior', 'Costo nuevo', 'Venta anterior', 'Venta nueva', 'Variación costo']}
          filas={cambios.map((c) => [
            fechaCorta(c.fecha_actualizacion), monedaExacta(c.costo_anterior), monedaExacta(c.costo_nuevo),
            monedaExacta(c.venta_anterior), monedaExacta(c.venta_nueva), conSigno(variacion(c.costo_anterior, c.costo_nuevo)),
          ])}
        />
      )}
    </>
  );
}

const MAXIMO_RANKING = 8;

function GraficosReporte({ reporte }) {
  const ordenes = useMemo(() => reporte?.ordenes || [], [reporte]);
  const repuestos = useMemo(() => reporte?.repuestos || [], [reporte]);
  const meses = useMemo(() => {
    const lista = agruparPorMes(ordenes);
    const variosAnios = new Set(lista.map((m) => m.mes.slice(0, 4))).size > 1;
    return lista.map((m) => ({ ...m, etiqueta: etiquetaMes(m.mes, variosAnios) }));
  }, [ordenes]);
  const [elegido, setElegido] = useState(null);
  const [vistaMes, setVistaMes] = useState('barras');
  const [vistaRepuestos, setVistaRepuestos] = useState('barras');

  if (ordenes.length === 0) return null;

  // Si el repuesto elegido no está en este período, se muestra el de mayor costo.
  const repuesto = repuestos.find((r) => claveRepuesto(r) === elegido) || repuestos[0];
  const ranking = repuestos.slice(0, MAXIMO_RANKING);

  // Vista opcional en torta: solo para los gráficos que reparten un total en partes.
  const resumen = reporte?.resumen || {};
  const margenRepuestos = Number(resumen.cobrado_repuestos || 0) - Number(resumen.costo_repuestos || 0);
  const composicion = [
    { clave: 'mano', nombre: 'Mano de obra', valor: Number(resumen.cobrado_servicios || 0), color: COLORES.venta },
    { clave: 'margen', nombre: 'Margen de repuestos', valor: Math.max(0, margenRepuestos), color: COLORES.aqua },
    { clave: 'costo', nombre: 'Costo de repuestos', valor: Number(resumen.costo_repuestos || 0), color: COLORES.costo },
  ].filter((p) => p.valor > 0);
  const porcionesRepuestos = porcionesTorta(repuestos.map((r) => ({ clave: claveRepuesto(r), nombre: r.descripcion || r.codigo, valor: r.costo })));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-2">
      <Panel
        titulo={vistaMes === 'torta' ? 'Composición de lo cobrado' : 'Cobrado por mes'}
        descripcion={vistaMes === 'torta'
          ? 'Cómo se reparte el total cobrado en el período: lo que costaron los repuestos y lo que quedó de ganancia.'
          : 'Cada columna es lo cobrado en el mes, separado en costo de repuestos y ganancia.'}
        accion={<SelectorVista vista={vistaMes} onCambiar={setVistaMes} etiquetas={{ barras: 'Por mes', torta: 'Torta' }} />}
      >
        {vistaMes === 'torta' ? (
          <>
            <GraficoTorta titulo="Composición de lo cobrado en el período" datos={composicion} formato={moneda} textoSobre={TEXTO_SOBRE} />
            {margenRepuestos < 0 && (
              <p className="mt-3 text-xs text-contenido-secundario">Los repuestos se vendieron por debajo de su costo: la diferencia ({moneda(-margenRepuestos)}) se descuenta de la ganancia.</p>
            )}
          </>
        ) : meses.length < 2 ? (
          <p className="vacio">Se necesitan órdenes en al menos dos meses para ver la evolución.</p>
        ) : (
          <>
            <Leyenda series={SERIES_MES} />
            <div className="mt-2">
              <GraficoColumnas
                titulo="Cobrado por mes, separado en costo de repuestos y ganancia"
                datos={meses}
                series={SERIES_MES}
                formato={moneda}
                formatoEje={monedaEje}
                total={(m) => m.total_cobrado}
                detalle={(m) => <p className="mt-1 text-contenido-secundario">{m.cantidad_ordenes} {m.cantidad_ordenes === 1 ? 'orden' : 'órdenes'} · margen {porcentaje(m.margen_porcentaje)}</p>}
              />
            </div>
          </>
        )}
        {vistaMes === 'barras' && meses.length >= 2 && (
          <TablaDatos
            titulo="Cobrado por mes"
            columnas={['Mes', 'Órdenes', 'Cobrado', 'Costo repuestos', 'Ganancia', 'Margen']}
            filas={meses.map((m) => [m.etiqueta, m.cantidad_ordenes, moneda(m.total_cobrado), moneda(m.costo_repuestos), moneda(m.ganancia), porcentaje(m.margen_porcentaje)])}
          />
        )}
      </Panel>

      <Panel titulo="Margen por mes" descripcion="Ganancia sobre lo cobrado en cada mes.">
        {meses.filter((m) => m.margen_porcentaje !== null).length < 2 ? (
          <p className="vacio">Se necesitan órdenes en al menos dos meses para ver la evolución.</p>
        ) : (
          <GraficoLineas
            titulo="Margen por mes"
            puntos={meses.map((m, i) => ({ x: i, margen: m.margen_porcentaje }))}
            series={[{ clave: 'margen', nombre: 'Margen', color: COLORES.venta }]}
            formato={porcentaje}
            formatoEje={(v) => `${v} %`}
            etiquetaX={(i) => meses[i]?.etiqueta ?? ''}
            marcasX={meses.map((_, i) => i).filter((i) => i % Math.ceil(meses.length / 8) === 0)}
            rotulosFinales={false}
          />
        )}
      </Panel>

      <Panel
        titulo="Repuestos con mayor costo"
        descripcion={vistaRepuestos === 'torta'
          ? 'Qué parte del costo total en repuestos se llevó cada uno en el período.'
          : 'Costo total de cada repuesto usado en el período. Elegí uno para ver cómo evolucionó su precio.'}
        accion={ranking.length > 0 && <SelectorVista vista={vistaRepuestos} onCambiar={setVistaRepuestos} />}
      >
        {ranking.length === 0 ? (
          <p className="vacio">No se usaron repuestos en el período.</p>
        ) : (
          <>
            {vistaRepuestos === 'torta' ? (
              <GraficoTorta titulo="Reparto del costo de repuestos en el período" datos={porcionesRepuestos} formato={moneda} textoSobre={TEXTO_SOBRE} />
            ) : (
            <GraficoBarras
              titulo="Repuestos con mayor costo en el período"
              datos={ranking.map((r) => ({
                clave: claveRepuesto(r),
                etiqueta: r.descripcion || r.codigo,
                valor: r.costo,
                detalle: `${r.codigo} · ${r.cantidad} usados · cobrado ${moneda(r.cobrado)}`,
              }))}
              color={COLORES.costo}
              formato={moneda}
              seleccionado={repuesto ? claveRepuesto(repuesto) : null}
              onElegir={setElegido}
            />
            )}
            <TablaDatos
              titulo="Repuestos usados en el período"
              columnas={['Repuesto', 'Cantidad', 'Cobrado', 'Costo', 'Ganancia']}
              filas={repuestos.map((r) => [`${r.codigo} · ${r.descripcion}`, r.cantidad.toLocaleString('es-AR'), moneda(r.cobrado), moneda(r.costo), moneda(r.cobrado - r.costo)])}
            />
          </>
        )}
      </Panel>

      <Panel titulo="Evolución de precios" descripcion="Precio de costo y de venta del repuesto a lo largo del tiempo, según su historial de actualizaciones.">
        {!repuesto ? (
          <p className="vacio">No se usaron repuestos en el período.</p>
        ) : (
          <>
            <BuscadorRepuesto repuestos={repuestos} clave={claveRepuesto(repuesto)} claveDe={claveRepuesto} onElegir={setElegido} />
            <p className="mb-2 hidden text-sm font-medium text-contenido-titulo print:block">{repuesto.codigo} · {repuesto.descripcion}</p>
            <EvolucionPrecios key={claveRepuesto(repuesto)} repuesto={repuesto} />
          </>
        )}
      </Panel>
    </div>
  );
}

export default GraficosReporte;
