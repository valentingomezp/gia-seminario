const { Presupuesto, Cliente, Vehiculo, Estado, DetalleServicio, DetalleRepuestoInsumo, EnvioCorreo } = require('../models');
const { calcularTotales } = require('../utils/calculosPresupuesto');
const { ESTADOS_PRESUPUESTO } = require('../constants/presupuestoConstants');
const { ESTADOS_ORDEN_TRABAJO } = require('../constants/ordenTrabajoConstants');
const { enviarCorreo } = require('./correoService');
const { correoPresupuesto, correoListoParaRetirar } = require('../utils/plantillasCorreo');

// SCRUM-158: avisos por correo al cliente.
//  - Presupuesto emitido: se envía al emitirlo y se puede reenviar.
//  - OT "Lista para retirar": se envía al pasar a ese estado y se puede reenviar.

const TIPO_PRESUPUESTO = 'presupuesto';
const TIPO_AVISO_RETIRO = 'aviso_retiro';

// Deja constancia de un envío exitoso. Si no se puede registrar, el correo igual salió:
// se informa en el log pero no se trata como error del envío.
const registrarEnvio = async (tipo, referenciaId, correo) => {
  if (!correo?.enviado) return correo;
  try {
    const envio = await EnvioCorreo.create({ tipo, referencia_id: referenciaId, destinatario: correo.destinatario, modo: correo.modo });
    return { ...correo, fecha: envio.fecha };
  } catch (error) {
    console.error('No se pudo registrar el envío del correo:', error.message);
    return correo;
  }
};

/**
 * Último envío y cantidad de envíos por referencia, en una sola consulta.
 * => Map(referencia_id -> { fecha, destinatario, modo, cantidad })
 */
const enviosPorReferencia = async (tipo, ids) => {
  if (!ids.length) return new Map();
  try {
    const envios = await EnvioCorreo.findAll({ where: { tipo, referencia_id: ids }, order: [['fecha', 'DESC'], ['id', 'DESC']] });
    const resumen = new Map();
    for (const e of envios) {
      const previo = resumen.get(e.referencia_id);
      if (previo) previo.cantidad += 1;
      else resumen.set(e.referencia_id, { fecha: e.fecha, destinatario: e.destinatario, modo: e.modo, cantidad: 1 });
    }
    return resumen;
  } catch (error) {
    console.error('No se pudieron consultar los envíos de correo:', error.message);
    return new Map();
  }
};

const errorAviso = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

const ESTADOS_PRESUPUESTO_ENVIABLES = [ESTADOS_PRESUPUESTO.PENDIENTE, ESTADOS_PRESUPUESTO.APROBADO];

const cargarPresupuesto = async (id) => {
  const presupuesto = await Presupuesto.findByPk(id, {
    include: [
      { model: Cliente, as: 'cliente', attributes: ['id', 'nombre', 'apellido', 'email'] },
      { model: Vehiculo, as: 'vehiculo', attributes: ['id', 'patente', 'marca', 'modelo'] },
      { model: Estado, as: 'estado', attributes: ['nombre'] },
      { model: DetalleServicio, as: 'detalleServicios' },
      { model: DetalleRepuestoInsumo, as: 'detalleRepuestos' }
    ],
    order: [
      [{ model: DetalleServicio, as: 'detalleServicios' }, 'numero_item', 'ASC'],
      [{ model: DetalleRepuestoInsumo, as: 'detalleRepuestos' }, 'numero_item', 'ASC']
    ]
  });
  if (!presupuesto) return null;
  const json = presupuesto.toJSON();
  return { ...json, totales: calcularTotales(json.detalleServicios || [], json.detalleRepuestos || []) };
};

/** Envía (o reenvía) el presupuesto por correo al cliente. */
const enviarPresupuesto = async (id, { validar = true } = {}) => {
  const presupuesto = await cargarPresupuesto(id);
  if (!presupuesto) throw errorAviso(`No existe el presupuesto #${id}`, 404);
  if (validar) {
    const lineas = (presupuesto.detalleServicios?.length || 0) + (presupuesto.detalleRepuestos?.length || 0);
    if (!presupuesto.fecha_vigencia || lineas === 0) {
      throw errorAviso(`El presupuesto #${id} todavía no fue emitido: no hay nada para enviar`, 409);
    }
    if (!ESTADOS_PRESUPUESTO_ENVIABLES.includes(presupuesto.estado?.nombre)) {
      throw errorAviso(`El presupuesto #${id} está ${presupuesto.estado?.nombre}: solo se envían presupuestos pendientes o aprobados`, 409);
    }
  }
  const correo = await enviarCorreo({ para: presupuesto.cliente?.email, ...correoPresupuesto(presupuesto) });
  return registrarEnvio(TIPO_PRESUPUESTO, presupuesto.id, correo);
};

/**
 * Avisa al cliente que el vehículo está listo para retirar.
 * - orden: detalle de la OT ya serializado (con cliente, vehículo, servicios y totales).
 */
const avisarListoParaRetirar = async (orden) => {
  if (orden.estado !== ESTADOS_ORDEN_TRABAJO.LISTA_PARA_RETIRAR) {
    throw errorAviso(`La OT #${orden.id} está ${orden.estado}: el aviso de retiro se envía cuando está Lista para retirar`, 409);
  }
  const correo = await enviarCorreo({ para: orden.cliente?.email, ...correoListoParaRetirar(orden) });
  return registrarEnvio(TIPO_AVISO_RETIRO, orden.id, correo);
};

// Texto para sumar al mensaje de la respuesta.
const describirEnvio = (correo, que) => {
  if (!correo) return '';
  if (correo.enviado) return `${que} se envió por correo a ${correo.destinatario}${correo.modo === 'prueba' ? ' (modo prueba)' : ''}`;
  return `${que} no se envió por correo: ${correo.motivo}`;
};

module.exports = {
  enviarPresupuesto, avisarListoParaRetirar, describirEnvio, enviosPorReferencia, TIPO_PRESUPUESTO, TIPO_AVISO_RETIRO
};
