const { Op } = require('sequelize');
const {
  Cliente,
  Vehiculo,
  Estado,
  Presupuesto,
  RepuestoInsumo,
  OrdenTrabajo,
  DetalleOtServicio,
  DetalleOtRepuesto
} = require('../models');
const HistorialPrecioRepuesto = require('../models/HistorialPrecioRepuesto');
const { AMBITO_ORDEN_TRABAJO, ESTADOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');

// SCRUM-26: reporte de costos y margen de las OT finalizadas.
// La OT no guarda costos (es el registro del trabajo, no un documento económico): el costo
// de cada repuesto se calcula acá, con el precio de costo vigente cuando se usó.

const ATRIBUTOS_CLIENTE = ['id', 'nombre', 'apellido', 'documento'];
const ATRIBUTOS_VEHICULO = ['id', 'patente', 'marca', 'modelo'];

// Todo el cálculo se hace en centavos enteros para no acumular errores de redondeo.
const aCentavos = (valor) => Math.round(Number(valor) * 100);
const aPesos = (centavos) => centavos / 100;
const claveRepuesto = (codigo, cuit) => `${codigo}|${cuit}`;

// Ganancia sobre lo cobrado, en porcentaje con un decimal. Sin cobro no hay margen.
const margenPorcentaje = (gananciaCentavos, totalCentavos) =>
  totalCentavos > 0 ? Math.round((gananciaCentavos * 1000) / totalCentavos) / 10 : null;

/**
 * Costo unitario de un repuesto en una fecha, a partir de sus cambios de precio.
 * - cambios: historial del repuesto ordenado del más viejo al más nuevo.
 * - Si hubo un cambio hasta esa fecha, vale el costo nuevo del último.
 * - Si todos los cambios son posteriores, vale el costo anterior del primero.
 * - Si el precio nunca cambió, vale el costo actual del repuesto.
 * Devuelve null si no hay forma de saberlo.
 */
const costoUnitarioEn = (fecha, cambios = [], costoActual = null) => {
  const momento = new Date(fecha).getTime();
  let vigente = null;
  for (const cambio of cambios) {
    if (new Date(cambio.fecha_actualizacion).getTime() <= momento) {
      vigente = Number(cambio.costo_nuevo);
    } else {
      return vigente !== null ? vigente : Number(cambio.costo_anterior);
    }
  }
  if (vigente !== null) return vigente;
  return costoActual === null || costoActual === undefined ? null : Number(costoActual);
};

/**
 * Cobrado, costo y ganancia de una OT.
 * - servicios y repuestos: líneas de la OT con su subtotal cobrado.
 * - Cada repuesto trae costo_unitario (null si no se pudo determinar).
 * La mano de obra no tiene costo cargado: cuenta completa como lo cobrado.
 */
const calcularRentabilidad = ({ servicios = [], repuestos = [] }) => {
  const cobradoServicios = servicios.reduce((acc, s) => acc + aCentavos(s.subtotal), 0);
  const cobradoRepuestos = repuestos.reduce((acc, r) => acc + aCentavos(r.subtotal), 0);
  let costoRepuestos = 0;
  let repuestosSinCosto = 0;
  for (const r of repuestos) {
    if (r.costo_unitario === null || r.costo_unitario === undefined) {
      repuestosSinCosto += 1;
    } else {
      costoRepuestos += Math.round(aCentavos(r.costo_unitario) * Number(r.cantidad));
    }
  }
  const total = cobradoServicios + cobradoRepuestos;
  const ganancia = total - costoRepuestos;
  return {
    centavos: { cobradoServicios, cobradoRepuestos, total, costoRepuestos, ganancia },
    repuestos_sin_costo: repuestosSinCosto
  };
};

const enPesos = ({ cobradoServicios, cobradoRepuestos, total, costoRepuestos, ganancia }) => ({
  cobrado_servicios: aPesos(cobradoServicios),
  cobrado_repuestos: aPesos(cobradoRepuestos),
  total_cobrado: aPesos(total),
  costo_repuestos: aPesos(costoRepuestos),
  ganancia: aPesos(ganancia),
  margen_porcentaje: margenPorcentaje(ganancia, total)
});

const inicioDelDia = (fecha) => new Date(`${fecha}T00:00:00`);
const finDelDia = (fecha) => new Date(`${fecha}T23:59:59.999`);

// Costo actual e historial de precios de todos los repuestos usados, en dos consultas.
const cargarPrecios = async (lineas) => {
  const claves = [...new Map(lineas.map((l) => [
    claveRepuesto(l.codigo_repuesto, l.cuit_proveedor),
    { codigo: l.codigo_repuesto, cuit_proveedor: l.cuit_proveedor }
  ])).values()];
  if (claves.length === 0) return { actuales: new Map(), ventas: new Map(), historial: new Map() };

  const [repuestos, cambios] = await Promise.all([
    RepuestoInsumo.findAll({ where: { [Op.or]: claves }, attributes: ['codigo', 'cuit_proveedor', 'precio_costo_unidad', 'precio_venta_unidad'] }),
    HistorialPrecioRepuesto.findAll({
      where: { [Op.or]: claves },
      attributes: ['codigo', 'cuit_proveedor', 'costo_anterior', 'costo_nuevo', 'fecha_actualizacion'],
      order: [['fecha_actualizacion', 'ASC'], ['id', 'ASC']]
    })
  ]);

  const actuales = new Map(repuestos.map((r) => [claveRepuesto(r.codigo, r.cuit_proveedor), r.precio_costo_unidad]));
  const ventas = new Map(repuestos.map((r) => [claveRepuesto(r.codigo, r.cuit_proveedor), r.precio_venta_unidad]));
  const historial = new Map();
  for (const c of cambios) {
    const clave = claveRepuesto(c.codigo, c.cuit_proveedor);
    if (!historial.has(clave)) historial.set(clave, []);
    historial.get(clave).push(c);
  }
  return { actuales, ventas, historial };
};

/**
 * GET /api/ordenes-trabajo/reporte-costos?desde=&hasta=
 * Solo OT Finalizadas; el rango se aplica sobre la fecha de cierre.
 */
const reporteCostos = async ({ desde, hasta } = {}) => {
  const fechaCierre = {};
  if (desde) fechaCierre[Op.gte] = inicioDelDia(desde);
  if (hasta) fechaCierre[Op.lte] = finDelDia(hasta);

  const ordenes = await OrdenTrabajo.findAll({
    where: desde || hasta ? { fecha_cierre: fechaCierre } : {},
    include: [
      {
        model: Estado,
        as: 'estado',
        attributes: ['nombre'],
        where: { nombre: ESTADOS_ORDEN_TRABAJO.FINALIZADA, ambito: AMBITO_ORDEN_TRABAJO },
        required: true
      },
      { model: Cliente, as: 'cliente', attributes: ATRIBUTOS_CLIENTE },
      { model: Vehiculo, as: 'vehiculo', attributes: ATRIBUTOS_VEHICULO },
      { model: Presupuesto, as: 'presupuesto', attributes: ['id', 'motivo'] },
      { model: DetalleOtServicio, as: 'servicios', attributes: ['id', 'subtotal'], required: false },
      {
        model: DetalleOtRepuesto,
        as: 'repuestos',
        attributes: ['id', 'codigo_repuesto', 'cuit_proveedor', 'descripcion', 'cantidad', 'subtotal', 'createdAt'],
        required: false
      }
    ],
    order: [['fecha_cierre', 'DESC'], ['id', 'DESC']]
  });

  const { actuales, ventas, historial } = await cargarPrecios(ordenes.flatMap((o) => o.repuestos || []));
  // SCRUM-159: totales por repuesto en el período, para los gráficos del reporte.
  const porRepuesto = new Map();

  const acumulado = { cobradoServicios: 0, cobradoRepuestos: 0, total: 0, costoRepuestos: 0, ganancia: 0 };
  let repuestosSinCosto = 0;

  const filas = ordenes.map((orden) => {
    // Cada repuesto se valúa al costo del momento en que se cargó en la OT.
    const repuestos = (orden.repuestos || []).map((r) => {
      const clave = claveRepuesto(r.codigo_repuesto, r.cuit_proveedor);
      const costoUnitario = costoUnitarioEn(r.createdAt || orden.fecha_generacion, historial.get(clave), actuales.get(clave));
      const total = porRepuesto.get(clave) || {
        codigo: r.codigo_repuesto, cuit_proveedor: r.cuit_proveedor, descripcion: r.descripcion,
        cantidad: 0, cobrado: 0, costo: 0, sin_costo: false
      };
      total.cantidad += Number(r.cantidad);
      total.cobrado += aCentavos(r.subtotal);
      if (costoUnitario === null) total.sin_costo = true;
      else total.costo += Math.round(aCentavos(costoUnitario) * Number(r.cantidad));
      porRepuesto.set(clave, total);
      return { cantidad: r.cantidad, subtotal: r.subtotal, costo_unitario: costoUnitario };
    });
    const { centavos, repuestos_sin_costo } = calcularRentabilidad({ servicios: orden.servicios || [], repuestos });
    Object.keys(acumulado).forEach((k) => { acumulado[k] += centavos[k]; });
    repuestosSinCosto += repuestos_sin_costo;

    return {
      id: orden.id,
      fecha_generacion: orden.fecha_generacion,
      fecha_cierre: orden.fecha_cierre,
      motivo: orden.presupuesto ? orden.presupuesto.motivo : null,
      cliente: orden.cliente,
      vehiculo: orden.vehiculo,
      ...enPesos(centavos),
      repuestos_sin_costo
    };
  });

  // Del de mayor costo al de menor: los que más pesan en el período van primero.
  const repuestos = [...porRepuesto.entries()]
    .map(([clave, t]) => ({
      ...t,
      cantidad: Math.round(t.cantidad * 100) / 100,
      cobrado: aPesos(t.cobrado),
      costo: aPesos(t.costo),
      precio_costo_actual: actuales.has(clave) ? Number(actuales.get(clave)) : null,
      precio_venta_actual: ventas.has(clave) ? Number(ventas.get(clave)) : null
    }))
    .sort((a, b) => b.costo - a.costo || b.cantidad - a.cantidad || a.codigo.localeCompare(b.codigo));

  return {
    resumen: { cantidad_ordenes: filas.length, ...enPesos(acumulado), repuestos_sin_costo: repuestosSinCosto },
    ordenes: filas,
    repuestos
  };
};

module.exports = { reporteCostos, costoUnitarioEn, calcularRentabilidad, margenPorcentaje };
