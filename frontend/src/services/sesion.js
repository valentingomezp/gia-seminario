import axios from 'axios';
import api from './api';

// SCRUM-153: sesión del administrador.
// El token se guarda en localStorage para no pedir el ingreso en cada recarga y se agrega
// a todas las llamadas a la API, tanto de la instancia `api` como de axios directo.

const CLAVE = 'elpalomo:sesion';
let alExpirar = null;

export const leerSesion = () => {
  try {
    const sesion = JSON.parse(localStorage.getItem(CLAVE));
    return sesion?.token ? sesion : null;
  } catch {
    return null;
  }
};

export const guardarSesion = (sesion) => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(sesion));
  } catch { /* sin almacenamiento, la sesión dura mientras la pestaña esté abierta */ }
  sesionEnMemoria = sesion;
};

export const borrarSesion = () => {
  try {
    localStorage.removeItem(CLAVE);
  } catch { /* nada que borrar */ }
  sesionEnMemoria = null;
};

let sesionEnMemoria = leerSesion();
const tokenActual = () => (sesionEnMemoria ?? leerSesion())?.token;

// App registra qué hacer cuando la API rechaza la sesión (venció o fue dada de baja).
export const alExpirarSesion = (callback) => { alExpirar = callback; };

const esLogin = (config) => String(config?.url || '').includes('/auth/login');

const agregarToken = (config) => {
  const token = tokenActual();
  if (token && !esLogin(config)) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
};

const detectarExpiracion = (error) => {
  if (error.response?.status === 401 && !esLogin(error.config) && tokenActual()) {
    borrarSesion();
    alExpirar?.();
  }
  return Promise.reject(error);
};

for (const instancia of [axios, api]) {
  instancia.interceptors.request.use(agregarToken);
  instancia.interceptors.response.use((r) => r, detectarExpiracion);
}

export const authService = {
  iniciarSesion: async (usuario, password) => {
    const { data } = await api.post('/auth/login', { usuario, password });
    guardarSesion({ token: data.data.token, expira: data.data.expira, usuario: data.data.usuario });
    return data.data.usuario;
  },
  // Confirma con el servidor que la sesión guardada sigue vigente.
  verificarSesion: async () => {
    if (!tokenActual()) return null;
    const { data } = await api.get('/auth/sesion');
    return data.data;
  },
  cerrarSesion: () => borrarSesion(),
};
