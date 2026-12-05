import api from './api';

const recurso = (codigo, cuitProveedor) =>
  `/repuestos/${encodeURIComponent(codigo)}/${encodeURIComponent(cuitProveedor)}`;

export const listarRepuestos = async (params = {}) => (await api.get('/repuestos', { params })).data;
export const consultarRepuesto = async (codigo, cuitProveedor) =>
  (await api.get(recurso(codigo, cuitProveedor))).data;
export const registrarRepuesto = async (datos) => (await api.post('/repuestos', datos)).data;
export const modificarRepuesto = async (codigo, cuitProveedor, datos) =>
  (await api.put(recurso(codigo, cuitProveedor), datos)).data;
export const darDeBajaRepuesto = async (codigo, cuitProveedor) =>
  (await api.delete(recurso(codigo, cuitProveedor))).data;

export const actualizarPreciosRepuesto = async (codigo, cuitProveedor, datos) =>
  (await api.patch(recurso(codigo, cuitProveedor) + '/precios', datos)).data;
export const consultarHistorialPrecios = async (codigo, cuitProveedor) =>
  (await api.get(recurso(codigo, cuitProveedor) + '/precios/historial')).data;
export const consultarRecargo = async () => (await api.get('/repuestos/configuracion/precios')).data;
export const guardarRecargo = async (datos) => (await api.put('/repuestos/configuracion/precios', datos)).data;
export const sugerirPrecio = async (datos) => (await api.post('/repuestos/precios/sugerencia', datos)).data;

// SCRUM-164: OT abiertas que tienen reservado el artículo.
export const consultarReservasRepuesto = async (codigo, cuitProveedor) =>
  (await api.get(recurso(codigo, cuitProveedor) + '/reservas')).data;

export const registrarIngresoStock = async (codigo, cuitProveedor, datos) =>
  (await api.post(recurso(codigo, cuitProveedor) + '/stock/ingresos', datos)).data;

export const listarRepuestosGenerales = async () => (await api.get('/repuestos-generales')).data;
export const consultarCatalogoAgrupado = async () => (await api.get('/repuestos-generales/catalogo')).data;
export const crearRepuestoGeneral = async (datos) => (await api.post('/repuestos-generales', datos)).data;
export const clasificarRepuesto = async (codigo, cuitProveedor, datos) =>
  (await api.patch(recurso(codigo, cuitProveedor) + '/clasificacion', datos)).data;
