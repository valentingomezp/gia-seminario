import api from './api';

export const getServicios = async () => {
  const res = await api.get('/servicios');
  return res.data;
};

export const getServicioById = async (id) => {
  const res = await api.get(`/servicios/${id}`);
  return res.data;
};

export const createServicio = async (servicioData) => {
  const res = await api.post('/servicios', servicioData);
  return res.data;
};

export const updateServicio = async (id, servicioData) => {
  const res = await api.put(`/servicios/${id}`, servicioData);
  return res.data;
};

export const deleteServicio = async (id) => {
  const res = await api.delete(`/servicios/${id}`);
  return res.data;
};