const {
  Cliente,
  Vehiculo,
  Estado,
  Presupuesto,
  OrdenTrabajo,
  DetalleOtServicio,
  DetalleOtRepuesto
} = require('../models');
const { ESTADOS_ORDEN_TRABAJO, ESTADOS_ABIERTOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { calcularTotales, redondear } = require('../utils/calculosPresupuesto');

// SCRUM-44: ficha técnica e historial de servicios de un vehículo.
// Reúne todo lo que se le hizo al vehículo a partir de sus órdenes de trabajo; los importes
// son los cobrados en cada OT (precios históricos), nunca los del catálogo actual.

const errorFicha = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

const numero = (valor) => (valor === null || valor === undefined ? null : Number(valor));
const fecha = (valor) => (valor ? new Date(valor) : null);
const masReciente = (a, b) => (!a ? b : !b ? a : (a > b ? a : b));
const masAntigua = (a, b) => (!a ? b : !b ? a : (a < b ? a : b));

const lineaServicio = (l) => ({
  servicio_id: l.servicio_id,
  nombre: l.nombre,
  cantidad: Number(l.cantidad),
  precio_unitario: Number(l.precio_unitario_historico),
  recargo_descuento: Number(l.recargo_descuento || 0),
  subtotal: Number(l.subtotal),
  es_adicional: Boolean(l.es_adicional)
});

const lineaRepuesto = (l) => ({
  codigo: l.codigo_repuesto,
  cuit_proveedor: l.cuit_proveedor,
  descripcion: l.descripcion,
  cantidad: Number(l.cantidad),
  precio_unitario: Number(l.precio_unitario_historico),
  subtotal: Number(l.subtotal),
  es_adicional: Boolean(l.es_adicional)
});

const porNumeroItem = (a, b) => a.numero_item - b.numero_item;

/**
 * Arma la ficha a partir de datos planos (sin acceso a la base, para poder probarla aislada).
 * - vehiculo: datos del vehículo con su cliente.
 * - ordenes: OT del vehículo con estado (nombre), presupuesto, servicios y repuestos.
 * - visitas: ingresos del vehículo ({ fecha_hora_inicio, kilometraje }), con o sin OT.
 */
const armarFicha = ({ vehiculo, ordenes = [], visitas = [] }) => {
  const historial = ordenes
    .map((o) => {
      const servicios = [...(o.servicios || [])].sort(porNumeroItem).map(lineaServicio);
      const repuestos = [...(o.repuestos || [])].sort(porNumeroItem).map(lineaRepuesto);
      return {
        id: o.id,
        estado: o.estado,
        fecha_ingreso: fecha(o.presupuesto?.fecha_hora_inicio),
        fecha_generacion: fecha(o.fecha_generacion),
        fecha_cierre: fecha(o.fecha_cierre),
        fecha_entrega: fecha(o.fecha_entrega),
        kilometraje: numero(o.presupuesto?.kilometraje),
        motivo: o.presupuesto?.motivo || null,
        diagnostico: o.presupuesto?.diagnostico || null,
        observaciones: o.observaciones || null,
        servicios,
        repuestos,
        totales: calcularTotales(servicios, repuestos)
      };
    })
    .sort((a, b) => (b.fecha_generacion - a.fecha_generacion) || (b.id - a.id));

  const finalizadas = historial.filter((o) => o.estado === ESTADOS_ORDEN_TRABAJO.FINALIZADA);

  // Último registro de cada servicio realizado (solo trabajos terminados).
  const ultimos = new Map();
  for (const orden of finalizadas) {
    const cuando = orden.fecha_cierre || orden.fecha_generacion;
    for (const s of orden.servicios) {
      const previo = ultimos.get(s.servicio_id);
      if (!previo) {
        ultimos.set(s.servicio_id, { servicio_id: s.servicio_id, nombre: s.nombre, fecha: cuando, kilometraje: orden.kilometraje, orden_trabajo_id: orden.id, veces: 1 });
      } else {
        previo.veces += 1;
        if (cuando > previo.fecha) Object.assign(previo, { nombre: s.nombre, fecha: cuando, kilometraje: orden.kilometraje, orden_trabajo_id: orden.id });
      }
    }
  }

  let kilometraje = null;
  let primera = null;
  let ultima = null;
  for (const v of visitas) {
    const km = numero(v.kilometraje);
    if (km !== null && (kilometraje === null || km > kilometraje)) kilometraje = km;
    primera = masAntigua(primera, fecha(v.fecha_hora_inicio));
    ultima = masReciente(ultima, fecha(v.fecha_hora_inicio));
  }

  const abierta = historial.find((o) => ESTADOS_ABIERTOS_ORDEN_TRABAJO.includes(o.estado));

  return {
    vehiculo,
    resumen: {
      kilometraje_actual: kilometraje,
      primera_visita: primera,
      ultima_visita: ultima,
      cantidad_visitas: visitas.length,
      trabajos_finalizados: finalizadas.length,
      trabajos_cancelados: historial.filter((o) => o.estado === ESTADOS_ORDEN_TRABAJO.CANCELADA).length,
      total_invertido: redondear(finalizadas.reduce((acc, o) => acc + o.totales.total, 0)),
      ot_abierta: abierta ? { id: abierta.id, estado: abierta.estado } : null
    },
    ultimos_servicios: [...ultimos.values()].sort((a, b) => b.fecha - a.fecha),
    historial
  };
};

// GET /api/vehiculos/patente/:patente/ficha
const obtenerFicha = async (patente) => {
  const patenteNormalizada = String(patente || '').trim().toUpperCase();
  const vehiculo = await Vehiculo.findOne({
    where: { patente: patenteNormalizada },
    attributes: ['id', 'patente', 'marca', 'modelo', 'anio', 'color', 'activo', 'createdAt'],
    include: [{ model: Cliente, as: 'cliente', attributes: ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email'] }]
  });
  if (!vehiculo) throw errorFicha(`No se encontró ningún vehículo con la patente ${patenteNormalizada}`, 404);

  const [ordenes, visitas] = await Promise.all([
    OrdenTrabajo.findAll({
      where: { vehiculo_id: vehiculo.id },
      include: [
        { model: Estado, as: 'estado', attributes: ['nombre'] },
        { model: Presupuesto, as: 'presupuesto', attributes: ['id', 'motivo', 'diagnostico', 'kilometraje', 'fecha_hora_inicio'] },
        { model: DetalleOtServicio, as: 'servicios', required: false },
        { model: DetalleOtRepuesto, as: 'repuestos', required: false }
      ]
    }),
    Presupuesto.findAll({ where: { vehiculo_id: vehiculo.id }, attributes: ['fecha_hora_inicio', 'kilometraje'] })
  ]);

  return armarFicha({
    vehiculo: vehiculo.toJSON(),
    ordenes: ordenes.map((o) => ({ ...o.toJSON(), estado: o.estado.nombre })),
    visitas: visitas.map((v) => v.toJSON())
  });
};

module.exports = { armarFicha, obtenerFicha };
