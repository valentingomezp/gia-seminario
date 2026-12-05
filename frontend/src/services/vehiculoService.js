import api from './api';

export const vehiculoService = {
  obtenerVehiculos: async () => {
    const response = await api.get('/vehiculos');
    return response.data;
  },
  obtenerPorPatente: async (patente) => {
    const response = await api.get(`/vehiculos/patente/${encodeURIComponent(patente.trim())}`);
    return response.data;
  },
  // SCRUM-44: ficha técnica e historial de servicios
  obtenerFicha: async (patente) => {
    const response = await api.get(`/vehiculos/patente/${encodeURIComponent(patente.trim())}/ficha`);
    return response.data;
  },
  // Modificar vehículo por ID
  modificarVehiculo: async (id, datosVehiculo) => {
    const response = await api.put(`/vehiculos/${id}`, datosVehiculo);
    return response.data;
  }
};