// SCRUM-27: exportación del reporte de costos de OT finalizadas.
// El CSV usa el formato regional argentino (separador ";" y coma decimal) para que Excel
// lo abra directamente en columnas, y lleva BOM para que respete los acentos.

const SEPARADOR = ';';
const SALTO = '\r\n';

// 'AAAA-MM-DD' -> 'DD/MM/AAAA' sin pasar por Date (evita corrimientos por zona horaria).
const fechaIso = (valor) => {
  const [anio, mes, dia] = String(valor).split('-');
  return `${dia}/${mes}/${anio}`;
};

// DD/MM/AAAA completo: con el año en dos cifras Excel puede interpretar mal la fecha.
const fecha = (valor) => {
  if (!valor) return '';
  const f = new Date(valor);
  return [String(f.getDate()).padStart(2, '0'), String(f.getMonth() + 1).padStart(2, '0'), f.getFullYear()].join('/');
};

const fechaHora = (valor) => {
  const f = new Date(valor);
  return `${fecha(f)} ${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')} h`;
};

export const describirPeriodo = ({ desde = '', hasta = '' } = {}) => {
  if (desde && hasta) return `Del ${fechaIso(desde)} al ${fechaIso(hasta)}`;
  if (desde) return `Desde el ${fechaIso(desde)}`;
  if (hasta) return `Hasta el ${fechaIso(hasta)}`;
  return 'Todas las órdenes finalizadas';
};

// Importe sin separador de miles y con coma decimal: Excel (es-AR) lo toma como número.
const importe = (valor) => (valor === null || valor === undefined ? '' : Number(valor).toFixed(2).replace('.', ','));
const porcentaje = (valor) => (valor === null || valor === undefined ? '' : Number(valor).toFixed(1).replace('.', ','));

const celda = (valor) => {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

const fila = (valores) => valores.map(celda).join(SEPARADOR);

const COLUMNAS = ['OT', 'Fecha de cierre', 'Patente', 'Vehículo', 'Cliente', 'Motivo', 'Cobrado servicios', 'Cobrado repuestos',
  'Total cobrado', 'Costo repuestos', 'Ganancia', 'Margen %'];

export const generarCsv = (reporte, periodo, generado = new Date()) => {
  const { resumen, ordenes = [] } = reporte;
  const lineas = [
    fila(['Taller El Palomo - Reporte de costos de órdenes de trabajo']),
    fila(['Período', describirPeriodo(periodo)]),
    fila(['Generado', fechaHora(generado)]),
    '',
    fila(COLUMNAS),
    ...ordenes.map((o) => fila([
      o.id,
      fecha(o.fecha_cierre),
      o.vehiculo?.patente,
      [o.vehiculo?.marca, o.vehiculo?.modelo].filter(Boolean).join(' '),
      o.cliente ? `${o.cliente.apellido}, ${o.cliente.nombre}` : '',
      o.motivo,
      importe(o.cobrado_servicios),
      importe(o.cobrado_repuestos),
      importe(o.total_cobrado),
      importe(o.costo_repuestos),
      importe(o.ganancia),
      porcentaje(o.margen_porcentaje),
    ])),
    '',
    fila([
      `TOTAL (${resumen.cantidad_ordenes} ${resumen.cantidad_ordenes === 1 ? 'orden' : 'órdenes'})`, '', '', '', '', '',
      importe(resumen.cobrado_servicios),
      importe(resumen.cobrado_repuestos),
      importe(resumen.total_cobrado),
      importe(resumen.costo_repuestos),
      importe(resumen.ganancia),
      porcentaje(resumen.margen_porcentaje),
    ]),
  ];
  if (resumen.repuestos_sin_costo > 0) {
    lineas.push('', fila([`Atención: ${resumen.repuestos_sin_costo} repuesto(s) sin costo conocido; no se restaron de la ganancia.`]));
  }
  return '﻿' + lineas.join(SALTO) + SALTO;
};

export const nombreArchivo = ({ desde = '', hasta = '' } = {}, generado = new Date()) => {
  const hoy = [generado.getFullYear(), String(generado.getMonth() + 1).padStart(2, '0'), String(generado.getDate()).padStart(2, '0')].join('-');
  const rango = desde || hasta ? `_${desde || 'inicio'}_a_${hasta || hoy}` : `_al_${hoy}`;
  return `reporte-costos-ot${rango}.csv`;
};

export const descargarArchivo = (nombre, contenido, tipo = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
