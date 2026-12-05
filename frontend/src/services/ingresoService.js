import api from './api';

export const ingresoService = {
  // SCRUM-17: registrar ingreso de vehículo
  registrar: async (payload) => {
    // payload: { documento, patente, motivo, kilometraje, nivel_combustible, estado_visual }
    const response = await api.post('/ingresos', payload);
    return response.data;
  },

  // SCRUM-18: registrar resultado de la revisión técnica
  registrarRevision: async (id, diagnostico) => {
    const response = await api.put(`/ingresos/${id}/revision`, { diagnostico });
    return response.data;
  },

  // Reutiliza SCRUM-19: ingresos que todavía esperan la revisión técnica
  listarPendientesRevision: async ({ patente, documento } = {}) => {
    const params = { situacion: 'PENDIENTE_REVISION' };
    if (patente && patente.trim()) params.patente = patente.trim();
    if (documento && documento.trim()) params.documento = documento.trim();
    const response = await api.get('/presupuestos/pendientes', { params });
    return response.data;
  },

  // Reutiliza el endpoint existente de vehículos para elegir el vehículo del cliente
  obtenerVehiculosPorDni: async (dni) => {
    const response = await api.get(`/vehiculos/cliente/${encodeURIComponent(dni.trim())}`);
    return response.data;
  }
};