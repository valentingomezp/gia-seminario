// SCRUM-159: datos para los gráficos del reporte de costos. Funciones puras, sin React.

// Colores de las series (definidos en index.css para modo claro y oscuro).
export const COLORES = {
  venta: 'rgb(var(--grafico-venta))',
  costo: 'rgb(var(--grafico-costo))',
  aqua: 'rgb(var(--grafico-3))',
  otros: 'rgb(var(--grafico-otros))',
};

// Orden fijo de colores para las porciones de una torta (nunca se generan colores nuevos).
export const COLORES_TORTA = [
  'rgb(var(--grafico-venta))', 'rgb(var(--grafico-costo))', 'rgb(var(--grafico-3))',
  'rgb(var(--grafico-4))', 'rgb(var(--grafico-5))', 'rgb(var(--grafico-6))',
];
// El texto dentro de la porción amarilla va oscuro; en el resto, blanco.
export const TEXTO_SOBRE = (color) => (color.includes('grafico-4') ? '#0b0b0b' : '#ffffff');

/**
 * Porciones para una torta: las primeras `maximo` y el resto sumado en "Otros".
 * - items: [{ clave, nombre, valor }] ya ordenados de mayor a menor
 */
export const porcionesTorta = (items, maximo = 5) => {
  const positivos = items.filter((i) => Number(i.valor) > 0);
  const principales = positivos.slice(0, maximo).map((i, n) => ({ ...i, color: COLORES_TORTA[n] }));
  const resto = positivos.slice(maximo);
  if (resto.length) {
    principales.push({
      clave: 'otros', nombre: `Otros (${resto.length})`, color: COLORES.otros,
      valor: resto.reduce((acc, i) => acc + Number(i.valor), 0)
    });
  }
  return principales;
};

const DIA_MS = 24 * 60 * 60 * 1000;

const claveMes = (fecha) => {
  const f = new Date(fecha);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
};

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const etiquetaMes = (clave, conAnio = true) => {
  const [anio, mes] = clave.split('-');
  return conAnio ? `${MESES[Number(mes) - 1]} ${anio.slice(2)}` : MESES[Number(mes) - 1];
};

const siguienteMes = (clave) => {
  const [anio, mes] = clave.split('-').map(Number);
  return mes === 12 ? `${anio + 1}-01` : `${anio}-${String(mes + 1).padStart(2, '0')}`;
};

const centavos = (v) => Math.round(Number(v || 0) * 100);

/**
 * Cobrado, costo de repuestos, ganancia y margen por mes de cierre.
 * Los meses sin órdenes intermedios aparecen en cero para que el eje de tiempo sea continuo.
 */
export const agruparPorMes = (ordenes = []) => {
  const conFecha = ordenes.filter((o) => o.fecha_cierre);
  if (conFecha.length === 0) return [];
  const acumulado = new Map();
  for (const o of conFecha) {
    const clave = claveMes(o.fecha_cierre);
    const m = acumulado.get(clave) || { cobrado: 0, costo: 0, ganancia: 0, cantidad: 0 };
    m.cobrado += centavos(o.total_cobrado);
    m.costo += centavos(o.costo_repuestos);
    m.ganancia += centavos(o.ganancia);
    m.cantidad += 1;
    acumulado.set(clave, m);
  }
  const claves = [...acumulado.keys()].sort();
  const meses = [];
  for (let clave = claves[0]; clave <= claves[claves.length - 1]; clave = siguienteMes(clave)) {
    const m = acumulado.get(clave) || { cobrado: 0, costo: 0, ganancia: 0, cantidad: 0 };
    meses.push({
      mes: clave,
      total_cobrado: m.cobrado / 100,
      costo_repuestos: m.costo / 100,
      ganancia: m.ganancia / 100,
      cantidad_ordenes: m.cantidad,
      margen_porcentaje: m.cobrado > 0 ? Math.round((m.ganancia * 1000) / m.cobrado) / 10 : null
    });
  }
  return meses;
};

/**
 * Serie escalonada de precios de un repuesto a partir de su historial de cambios.
 * - historial: cambios en cualquier orden ({ fecha_actualizacion, costo_anterior, costo_nuevo, venta_anterior, venta_nueva }).
 * - actual: precios vigentes { costo, venta } (se usan si no hubo cambios).
 * - hoy: fin de la serie.
 * El precio se mantiene hasta el siguiente cambio; la serie arranca un poco antes del primer
 * cambio para mostrar el precio que tenía antes.
 */
export const serieDePrecios = (historial = [], actual = {}, hoy = new Date()) => {
  const cambios = [...historial].sort((a, b) => new Date(a.fecha_actualizacion) - new Date(b.fecha_actualizacion));
  const fin = new Date(hoy);
  if (cambios.length === 0) {
    if (actual.costo === null || actual.costo === undefined) return [];
    const inicio = new Date(fin.getTime() - 90 * DIA_MS);
    const punto = (fecha) => ({ fecha, costo: Number(actual.costo), venta: Number(actual.venta) });
    return [punto(inicio), punto(fin)];
  }
  const primero = new Date(cambios[0].fecha_actualizacion);
  const ultimo = new Date(cambios[cambios.length - 1].fecha_actualizacion);
  const margen = Math.max(15 * DIA_MS, (Math.max(fin, ultimo) - primero) * 0.08);
  const puntos = [{ fecha: new Date(primero.getTime() - margen), costo: Number(cambios[0].costo_anterior), venta: Number(cambios[0].venta_anterior) }];
  for (const c of cambios) {
    puntos.push({ fecha: new Date(c.fecha_actualizacion), costo: Number(c.costo_nuevo), venta: Number(c.venta_nueva), cambio: true });
  }
  const vigente = puntos[puntos.length - 1];
  if (fin > vigente.fecha) puntos.push({ fecha: fin, costo: vigente.costo, venta: vigente.venta });
  return puntos;
};

// Variación porcentual con un decimal; null si no se puede calcular.
export const variacion = (desde, hasta) => {
  if (!Number(desde)) return null;
  return Math.round(((Number(hasta) - Number(desde)) / Number(desde)) * 1000) / 10;
};

// Marcas "redondas" para un eje que va de 0 (o de un mínimo negativo) a max.
export const marcasEje = (max, min = 0, cantidad = 4) => {
  const rango = Math.max(max - min, 1e-9);
  const crudo = rango / cantidad;
  const potencia = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10].map((f) => f * potencia).find((p) => rango / p <= cantidad) || 10 * potencia;
  const desde = Math.floor(min / paso) * paso;
  const hasta = Math.ceil(max / paso) * paso;
  const marcas = [];
  for (let v = desde; v <= hasta + paso / 2; v += paso) marcas.push(Math.round(v * 1e6) / 1e6);
  return marcas;
};
