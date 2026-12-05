import axios from 'axios';

// Misma base que usan Vehiculos.jsx y RepuestoInsumo.jsx
const API_URL = 'http://localhost:3000/api';

export const presupuestoService = {
  // SCRUM-19: ingresos pendientes de revisión/presupuesto
  listarPendientes: async ({ situacion, patente, documento } = {}) => {
    const params = {};
    if (situacion) params.situacion = situacion;
    if (patente && patente.trim()) params.patente = patente.trim();
    if (documento && documento.trim()) params.documento = documento.trim();
    const response = await axios.get(`${API_URL}/presupuestos/pendientes`, { params });
    return response.data;
  },

  // Presupuestos que ya salieron de Pendiente (Aprobado, Rechazado, Vencido)
  listarHistorial: async ({ estado, patente, documento } = {}) => {
    const params = {};
    if (estado) params.estado = estado;
    if (patente && patente.trim()) params.patente = patente.trim();
    if (documento && documento.trim()) params.documento = documento.trim();
    const response = await axios.get(`${API_URL}/presupuestos/historial`, { params });
    return response.data;
  },

  // SCRUM-158: (re)enviar el presupuesto por correo al cliente
  enviarPorCorreo: async (id) => {
    const response = await axios.post(`${API_URL}/presupuestos/${id}/correo`);
    return response.data;
  },

  // DTE: Pendiente -> Aprobado
  aprobar: async (id) => {
    const response = await axios.put(`${API_URL}/presupuestos/${id}/aprobar`);
    return response.data;
  },

  // DTE: Pendiente -> Rechazado
  rechazar: async (id) => {
    const response = await axios.put(`${API_URL}/presupuestos/${id}/rechazar`);
    return response.data;
  },

  // Servicios y repuestos activos para armar el presupuesto
  obtenerCatalogo: async () => {
    const response = await axios.get(`${API_URL}/presupuestos/catalogo`);
    return response.data;
  },

  // Reutiliza el endpoint existente de vehículos para elegir el vehículo del cliente
  obtenerVehiculosPorDni: async (dni) => {
    const response = await axios.get(`${API_URL}/vehiculos/cliente/${encodeURIComponent(dni.trim())}`);
    return response.data;
  },

  // Ingreso del vehículo pendiente de presupuestar (motivo, diagnóstico, km...) o null
  obtenerIngresoAbierto: async (patente) => {
    const response = await axios.get(`${API_URL}/ingresos/abierto`, { params: { patente: patente.trim() } });
    return response.data;
  },

  // SCRUM-20: generar y emitir presupuesto
  crear: async (payload) => {
    const response = await axios.post(`${API_URL}/presupuestos`, payload);
    return response.data;
  }
};