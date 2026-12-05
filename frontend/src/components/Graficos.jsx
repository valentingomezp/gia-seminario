import { useEffect, useRef, useState } from 'react';
import { marcasEje } from '../utils/graficosReporte';

// SCRUM-159: gráficos SVG livianos para el reporte de costos (sin librerías externas).
// Criterios: trazos finos, columnas de hasta 24px con punta redondeada, grilla tenue,
// leyenda siempre presente con 2 o más series, tooltip al pasar el mouse o con el teclado,
// y una tabla con los mismos datos para no depender del color ni del mouse.

const ALTO = 240;
const MARGEN = { arriba: 16, derecha: 16, abajo: 28, izquierda: 64 };

// Ancho real del contenedor para dibujar el SVG en píxeles (texto nítido, sin deformar).
function useAncho(inicial = 640) {
  const ref = useRef(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    const nodo = ref.current;
    if (!nodo || typeof ResizeObserver === 'undefined') return undefined;
    const observador = new ResizeObserver(([entrada]) => {
      const w = Math.floor(entrada.contentRect.width);
      if (w > 0) setAncho(w);
    });
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);
  return [ref, ancho];
}

function Tooltip({ visible, x, y, ancho, children }) {
  if (!visible) return null;
  // Se ubica a la derecha del punto, o a la izquierda si no entra.
  const izquierda = x + 200 > ancho ? Math.max(0, x - 196) : x + 12;
  return (
    <div role="status" className="pointer-events-none absolute z-10 min-w-40 rounded-lg border border-borde bg-superficie px-3 py-2 text-xs shadow-lg" style={{ left: izquierda, top: Math.max(0, y - 10) }}>
      {children}
    </div>
  );
}

// Fila del tooltip: valor destacado, nombre de la serie secundario, con una línea del color.
export function FilaTooltip({ color, nombre, valor }) {
  return (
    <p className="flex items-center gap-2 whitespace-nowrap">
      {color && <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded" style={{ background: color }} />}
      <strong className="text-contenido-titulo">{valor}</strong>
      <span className="text-contenido-secundario">{nombre}</span>
    </p>
  );
}

export function Leyenda({ series, forma = 'rect' }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-contenido-secundario">
      {series.map((s) => (
        <li key={s.clave} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={forma === 'linea' ? 'inline-block h-0.5 w-4 rounded' : 'inline-block h-2.5 w-2.5 rounded-sm'} style={{ background: s.color }} />
          {s.nombre}
        </li>
      ))}
    </ul>
  );
}

export function TablaDatos({ titulo, columnas, filas }) {
  return (
    <details className="mt-3 text-sm print:hidden">
      <summary className="cursor-pointer text-xs text-contenido-secundario hover:text-contenido">Ver datos en tabla</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="tabla" aria-label={titulo}>
          <thead><tr>{columnas.map((c, i) => <th key={c} className={i ? 'text-right' : ''}>{c}</th>)}</tr></thead>
          <tbody>
            {filas.map((fila, i) => (
              <tr key={i}>{fila.map((v, j) => <td key={j} className={j ? 'text-right tabular-nums' : ''}>{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Rectángulo con las esquinas de arriba redondeadas y la base recta.
const columnaRedondeada = (x, y, w, h, r = 4) => {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
};

const Grilla = ({ marcas, escala, ancho, formato }) => (
  <g>
    {marcas.map((m) => (
      <g key={m}>
        <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={escala(m)} y2={escala(m)} stroke="rgb(var(--color-borde))" strokeWidth="1" />
        <text x={MARGEN.izquierda - 8} y={escala(m)} dy="0.32em" textAnchor="end" className="fill-contenido-secundario text-[11px] tabular-nums">{formato(m)}</text>
      </g>
    ))}
  </g>
);

/**
 * Columnas apiladas por categoría (por ejemplo, meses).
 * - datos: [{ etiqueta, ...valores }]
 * - series: [{ clave, nombre, color }] de abajo hacia arriba
 * - total: (dato) => número que se rotula sobre la columna (opcional)
 * - detalle: (dato) => contenido extra del tooltip
 */
export function GraficoColumnas({ titulo, datos, series, formato, formatoEje, total, detalle }) {
  const [ref, ancho] = useAncho();
  const [activo, setActivo] = useState(null);
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const maximo = Math.max(1, ...datos.map((d) => series.reduce((acc, s) => acc + Math.max(0, d[s.clave]), 0)));
  const marcas = marcasEje(maximo);
  const tope = marcas[marcas.length - 1];
  const escala = (v) => MARGEN.arriba + altoUtil - (v / tope) * altoUtil;
  const banda = (ancho - MARGEN.izquierda - MARGEN.derecha) / Math.max(datos.length, 1);
  const anchoColumna = Math.max(4, Math.min(24, banda * 0.6));
  const centro = (i) => MARGEN.izquierda + banda * i + banda / 2;
  // Con muchas columnas se rotula un mes de cada tantos para que no se pisen.
  const salto = Math.ceil(datos.length / Math.max(1, Math.floor((ancho - MARGEN.izquierda) / 44)));

  return (
    <div ref={ref} className="relative">
      <svg width={ancho} height={ALTO} role="img" aria-label={titulo} className="block max-w-full overflow-visible">
        <Grilla marcas={marcas} escala={escala} ancho={ancho} formato={formatoEje} />
        {datos.map((d, i) => {
          let base = 0;
          const x = centro(i) - anchoColumna / 2;
          const visibles = series.filter((s) => d[s.clave] > 0);
          return (
            <g
              key={d.etiqueta}
              tabIndex={0}
              aria-label={`${d.etiqueta}: ${series.map((s) => `${s.nombre} ${formato(d[s.clave])}`).join(', ')}`}
              onPointerEnter={() => setActivo(i)}
              onPointerLeave={() => setActivo(null)}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
              className="outline-none"
            >
              {/* zona sensible más grande que la columna */}
              <rect x={centro(i) - banda / 2} y={MARGEN.arriba} width={banda} height={altoUtil} fill="transparent" />
              {activo === i && <rect x={centro(i) - banda / 2 + 2} y={MARGEN.arriba} width={banda - 4} height={altoUtil} rx="4" fill="rgb(var(--color-superficie-suave))" />}
              {visibles.map((s, k) => {
                const valor = Math.max(0, d[s.clave]);
                const y0 = escala(base);
                const y1 = escala(base + valor);
                base += valor;
                const ultimo = k === visibles.length - 1;
                // 2px de separación entre segmentos apilados
                const alto = Math.max(0, y0 - y1 - (k > 0 ? 2 : 0));
                return ultimo
                  ? <path key={s.clave} d={columnaRedondeada(x, y1, anchoColumna, alto)} fill={s.color} />
                  : <rect key={s.clave} x={x} y={y1} width={anchoColumna} height={alto} fill={s.color} />;
              })}
              {i % salto === 0 && (
                <text x={centro(i)} y={ALTO - 8} textAnchor="middle" className="fill-contenido-secundario text-[11px]">{d.etiqueta}</text>
              )}
            </g>
          );
        })}
        <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={escala(0)} y2={escala(0)} stroke="rgb(var(--color-borde-control))" strokeWidth="1" />
      </svg>
      <Tooltip visible={activo !== null} x={activo !== null ? centro(activo) : 0} y={MARGEN.arriba} ancho={ancho}>
        {activo !== null && (
          <>
            <p className="mb-1 font-semibold text-contenido-titulo">{datos[activo].etiqueta}</p>
            {total && <FilaTooltip nombre="cobrado" valor={formato(total(datos[activo]))} />}
            {[...series].reverse().map((s) => <FilaTooltip key={s.clave} color={s.color} nombre={s.nombre.toLowerCase()} valor={formato(datos[activo][s.clave])} />)}
            {detalle && detalle(datos[activo])}
          </>
        )}
      </Tooltip>
    </div>
  );
}

/**
 * Líneas sobre un eje de tiempo (fechas) o de categorías (índices).
 * - puntos: [{ x: Date | número, ...valores }]
 * - series: [{ clave, nombre, color }]
 * - escalonado: el valor se mantiene hasta el punto siguiente (precios)
 * - etiquetaX: (x) => texto del eje y del tooltip
 */
export function GraficoLineas({ titulo, puntos, series, formato, formatoEje, etiquetaX, escalonado = false, rotulosFinales = true, marcasX }) {
  const [ref, ancho] = useAncho();
  const [activo, setActivo] = useState(null);
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const valores = puntos.flatMap((p) => series.map((s) => p[s.clave])).filter((v) => v !== null && v !== undefined);
  const marcas = marcasEje(Math.max(1, ...valores), Math.min(0, ...valores));
  const [piso, tope] = [marcas[0], marcas[marcas.length - 1]];
  const escalaY = (v) => MARGEN.arriba + altoUtil - ((v - piso) / (tope - piso)) * altoUtil;
  const derecha = MARGEN.derecha + (rotulosFinales ? 72 : 0);
  const xs = puntos.map((p) => Number(p.x));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const escalaX = (x) => MARGEN.izquierda + (x1 === x0 ? 0.5 : (Number(x) - x0) / (x1 - x0)) * (ancho - MARGEN.izquierda - derecha);

  const trazo = (clave) => {
    const validos = puntos.filter((p) => p[clave] !== null && p[clave] !== undefined);
    return validos.map((p, i) => {
      const [x, y] = [escalaX(p.x), escalaY(p[clave])];
      if (i === 0) return `M${x},${y}`;
      return escalonado ? `H${x}V${y}` : `L${x},${y}`;
    }).join('');
  };

  const masCercano = (px) => puntos.reduce((mejor, p, i) => (Math.abs(escalaX(p.x) - px) < Math.abs(escalaX(puntos[mejor].x) - px) ? i : mejor), 0);
  const alMover = (e) => {
    const caja = e.currentTarget.getBoundingClientRect();
    setActivo(masCercano(e.clientX - caja.left));
  };
  const alTeclear = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setActivo((a) => Math.min(puntos.length - 1, (a ?? -1) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setActivo((a) => Math.max(0, (a ?? puntos.length) - 1)); }
  };

  // Rótulos al final de cada línea; si quedan muy juntos se omiten (la leyenda ya identifica).
  const finales = series.map((s) => ({ ...s, valor: puntos[puntos.length - 1]?.[s.clave] })).filter((s) => s.valor !== null && s.valor !== undefined);
  const separados = finales.every((a, i) => finales.every((b, j) => i === j || Math.abs(escalaY(a.valor) - escalaY(b.valor)) >= 14));
  const ejeX = marcasX || [puntos[0], puntos[Math.floor((puntos.length - 1) / 2)], puntos[puntos.length - 1]].filter(Boolean).map((p) => p.x);

  return (
    <div ref={ref} className="relative">
      <svg
        width={ancho}
        height={ALTO}
        role="img"
        aria-label={`${titulo}. Usá las flechas izquierda y derecha para recorrer los valores.`}
        tabIndex={0}
        onPointerMove={alMover}
        onPointerLeave={() => setActivo(null)}
        onKeyDown={alTeclear}
        onBlur={() => setActivo(null)}
        className="block max-w-full overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-foco rounded"
      >
        <Grilla marcas={marcas} escala={escalaY} ancho={ancho - (rotulosFinales ? 72 : 0)} formato={formatoEje} />
        {ejeX.map((x) => (
          <text key={Number(x)} x={escalaX(x)} y={ALTO - 8} textAnchor="middle" className="fill-contenido-secundario text-[11px]">{etiquetaX(x)}</text>
        ))}
        {activo !== null && (
          <line x1={escalaX(puntos[activo].x)} x2={escalaX(puntos[activo].x)} y1={MARGEN.arriba} y2={MARGEN.arriba + altoUtil} stroke="rgb(var(--color-borde-control))" strokeWidth="1" />
        )}
        {series.map((s) => (
          <path key={s.clave} d={trazo(s.clave)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {/* Marcas en los cambios de precio / puntos de datos */}
        {series.map((s) => puntos.map((p, i) => ((p.cambio || !escalonado) && p[s.clave] !== null && p[s.clave] !== undefined ? (
          <circle key={`${s.clave}${i}`} cx={escalaX(p.x)} cy={escalaY(p[s.clave])} r={activo === i ? 5 : 4} fill={s.color} stroke="rgb(var(--color-superficie))" strokeWidth="2" />
        ) : null)))}
        {rotulosFinales && separados && finales.map((s) => (
          <text key={s.clave} x={ancho - derecha + 8} y={escalaY(s.valor)} dy="0.32em" className="fill-contenido text-[11px] font-medium tabular-nums">{formatoEje(s.valor)}</text>
        ))}
      </svg>
      <Tooltip visible={activo !== null} x={activo !== null ? escalaX(puntos[activo].x) : 0} y={MARGEN.arriba} ancho={ancho}>
        {activo !== null && (
          <>
            <p className="mb-1 font-semibold text-contenido-titulo">{etiquetaX(puntos[activo].x)}</p>
            {series.map((s) => (
              <FilaTooltip key={s.clave} color={s.color} nombre={s.nombre.toLowerCase()} valor={puntos[activo][s.clave] === null || puntos[activo][s.clave] === undefined ? '-' : formato(puntos[activo][s.clave])} />
            ))}
          </>
        )}
      </Tooltip>
    </div>
  );
}

/**
 * Barras horizontales (ranking). Cada barra es un botón: elegirla selecciona el elemento.
 * - datos: [{ clave, etiqueta, valor, detalle }]
 */
export function GraficoBarras({ titulo, datos, color, formato, seleccionado, onElegir }) {
  const maximo = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <ul aria-label={titulo} className="space-y-2.5">
      {datos.map((d) => {
        const elegido = d.clave === seleccionado;
        return (
          <li key={d.clave}>
            <button
              type="button"
              onClick={() => onElegir?.(d.clave)}
              aria-pressed={elegido}
              title={d.detalle}
              className={`group w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-superficie-suave focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foco ${elegido ? 'bg-superficie-suave' : ''}`}
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className={`min-w-0 truncate ${elegido ? 'font-semibold text-contenido-titulo' : 'text-contenido'}`}>{d.etiqueta}</span>
                <span className="shrink-0 font-medium tabular-nums text-contenido-titulo">{formato(d.valor)}</span>
              </span>
              <span className="mt-1 flex h-2.5 items-center">
                <span className="h-2.5 rounded-r" style={{ width: `${Math.max(1, (d.valor / maximo) * 100)}%`, background: color }} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Torta (opcional, para ver cómo se reparte un total). Hasta 6 porciones; el resto va en "Otros".
 * - datos: [{ clave, nombre, valor, color }]
 * Cada porción tiene leyenda con su importe y porcentaje (no depende solo del color).
 */
export function GraficoTorta({ titulo, datos, formato, textoSobre }) {
  const [activo, setActivo] = useState(null);
  const total = datos.reduce((acc, d) => acc + d.valor, 0);
  const R = 100;
  const C = 110;
  const porcentaje = (v) => (total ? `${(Math.round((v / total) * 1000) / 10).toLocaleString('es-AR')} %` : '-');

  // Empieza arriba y avanza en sentido horario; cada porción arranca donde terminó la anterior.
  const porciones = datos.reduce((acc, d) => {
    const desde = acc.length ? acc[acc.length - 1].hasta : -Math.PI / 2;
    const barrido = total ? (d.valor / total) * Math.PI * 2 : 0;
    return [...acc, { ...d, desde, hasta: desde + barrido, barrido, medio: desde + barrido / 2 }];
  }, []);

  const punto = (a, r = R) => [C + r * Math.cos(a), C + r * Math.sin(a)];
  const trazo = (p) => {
    if (p.barrido >= Math.PI * 2 - 1e-6) return `M${C - R},${C}a${R},${R} 0 1,0 ${R * 2},0a${R},${R} 0 1,0 ${-R * 2},0`;
    const [x1, y1] = punto(p.desde);
    const [x2, y2] = punto(p.hasta);
    return `M${C},${C}L${x1},${y1}A${R},${R} 0 ${p.barrido > Math.PI ? 1 : 0},1 ${x2},${y2}Z`;
  };

  return (
    // La leyenda va debajo de la torta para que los nombres entren completos.
    <div className="flex flex-col items-center gap-4">
      <div className="relative shrink-0">
        <svg width={C * 2} height={C * 2} viewBox={`0 0 ${C * 2} ${C * 2}`} role="img" aria-label={`${titulo}: ${datos.map((d) => `${d.nombre} ${porcentaje(d.valor)}`).join(', ')}`} className="block max-w-full">
          {porciones.map((p, i) => (
            <path
              key={p.clave}
              d={trazo(p)}
              fill={p.color}
              // 2px del color de la superficie separan las porciones
              stroke="rgb(var(--color-superficie))"
              strokeWidth="2"
              strokeLinejoin="round"
              tabIndex={0}
              aria-label={`${p.nombre}: ${formato(p.valor)} (${porcentaje(p.valor)})`}
              onPointerEnter={() => setActivo(i)}
              onPointerLeave={() => setActivo(null)}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
              opacity={activo === null || activo === i ? 1 : 0.55}
              className="cursor-default outline-none transition-opacity"
            />
          ))}
          {/* El porcentaje se escribe dentro solo si la porción es lo bastante grande */}
          {porciones.filter((p) => p.barrido > 0.75).map((p) => {
            const [x, y] = punto(p.medio, p.barrido >= Math.PI * 2 - 1e-6 ? 0 : R * 0.62);
            return (
              <text key={`t${p.clave}`} x={x} y={y} dy="0.35em" textAnchor="middle" fill={textoSobre(p.color)} className="pointer-events-none text-[12px] font-semibold tabular-nums">
                {porcentaje(p.valor)}
              </text>
            );
          })}
        </svg>
        {activo !== null && (
          <div role="status" className="pointer-events-none absolute left-1/2 top-1/2 z-10 min-w-40 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-borde bg-superficie px-3 py-2 text-xs shadow-lg">
            <p className="mb-1 font-semibold text-contenido-titulo">{datos[activo].nombre}</p>
            <FilaTooltip color={datos[activo].color} nombre={porcentaje(datos[activo].valor)} valor={formato(datos[activo].valor)} />
          </div>
        )}
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {datos.map((d, i) => (
          <li key={d.clave} className={`flex items-center gap-2 rounded px-1 ${activo === i ? 'bg-superficie-suave' : ''}`}
            onPointerEnter={() => setActivo(i)} onPointerLeave={() => setActivo(null)}>
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />
            <span className="min-w-0 flex-1 truncate text-contenido" title={d.nombre}>{d.nombre}</span>
            <span className="shrink-0 tabular-nums text-contenido-secundario">{porcentaje(d.valor)}</span>
            <span className="w-24 shrink-0 text-right font-medium tabular-nums text-contenido-titulo">{formato(d.valor)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 border-t border-borde px-1 pt-1.5">
          <span className="flex-1 text-contenido-secundario">Total</span>
          <span className="w-24 shrink-0 text-right font-semibold tabular-nums text-contenido-titulo">{formato(total)}</span>
        </li>
      </ul>
    </div>
  );
}

// Selector "Barras / Torta" para los gráficos que admiten las dos vistas.
export function SelectorVista({ vista, onCambiar, etiquetas = { barras: 'Barras', torta: 'Torta' } }) {
  return (
    <div role="group" aria-label="Tipo de gráfico" className="inline-flex shrink-0 rounded-lg border border-borde bg-superficie-suave p-0.5 text-xs print:hidden">
      {['barras', 'torta'].map((v) => (
        <button key={v} type="button" aria-pressed={vista === v} onClick={() => onCambiar(v)}
          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${vista === v ? 'bg-superficie text-contenido-titulo shadow-sm' : 'text-contenido-secundario hover:text-contenido'}`}>
          {etiquetas[v]}
        </button>
      ))}
    </div>
  );
}
