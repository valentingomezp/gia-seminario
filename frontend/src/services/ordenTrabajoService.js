import api from './api';

const textoLimpio = (valor) => (valor && valor.trim() ? valor.trim() : undefined);

export const ordenTrabajoService = {
  listar: async ({ estado, abiertas, patente, documento } = {}) => {
    const params = {
      estado: estado || undefined,
      abiertas: abiertas ? 'true' : undefined,
      patente: textoLimpio(patente),
      documento: textoLimpio(documento),
    };
    return (await api.get('/ordenes-trabajo', { params })).data;
  },

  // SCRUM-26: OT cerradas (Finalizada o Cancelada). Fechas en formato AAAA-MM-DD.
  listarHistorial: async ({ estado, patente, documento, desde, hasta } = {}) => {
    const params = {
      estado: estado || undefined,
      patente: textoLimpio(patente),
      documento: textoLimpio(documento),
      desde: desde || undefined,
      hasta: hasta || undefined,
    };
    return (await api.get('/ordenes-trabajo/historial', { params })).data;
  },

  // SCRUM-26: costos y margen de las OT finalizadas, por fecha de cierre (AAAA-MM-DD).
  reporteCostos: async ({ desde, hasta } = {}) => {
    const params = { desde: desde || undefined, hasta: hasta || undefined };
    return (await api.get('/ordenes-trabajo/reporte-costos', { params })).data;
  },

  // Presupuestos aprobados que todavía no tienen OT
  listarPorGenerar: async ({ patente, documento } = {}) => {
    const params = { patente: textoLimpio(patente), documento: textoLimpio(documento) };
    return (await api.get('/ordenes-trabajo/por-generar', { params })).data;
  },

  obtener: async (id) => (await api.get(`/ordenes-trabajo/${id}`)).data,

  agregarServicio: async (id, datos) =>
    (await api.post(`/ordenes-trabajo/${id}/servicios-adicionales`, datos)).data,
  agregarRepuesto: async (id, datos) =>
    (await api.post(`/ordenes-trabajo/${id}/repuestos-adicionales`, datos)).data,

  // SCRUM-21: generar orden de trabajo
  generar: async (presupuestoId, observaciones) =>
    (await api.post('/ordenes-trabajo', {
      presupuesto_id: presupuestoId,
      observaciones: textoLimpio(observaciones),
    })).data,

  // OT directa para mantenimiento rápido (sin presupuesto previo)
  generarDirecta: async ({ observaciones, ...datos }) =>
    (await api.post('/ordenes-trabajo/directa', {
      ...datos,
      observaciones: textoLimpio(observaciones),
    })).data,

  // SCRUM-22: actualizar estado de la orden de trabajo
  // SCRUM-158: reenviar al cliente el aviso de que el vehículo está listo para retirar
  reenviarAvisoRetiro: async (id) => (await api.post(`/ordenes-trabajo/${id}/aviso-retiro`)).data,

  actualizarEstado: async (id, estado, observacion) =>
    (await api.put(`/ordenes-trabajo/${id}/estado`, {
      estado,
      observacion: textoLimpio(observacion),
    })).data,
};
