import axios from 'axios';
import { API_URL } from './apiUrl';

export { API_URL };

// Cliente HTTP centralizado para todo el proyecto.
// Cualquier servicio (clienteService, vehiculoService, etc.) debe
// importar esta instancia en vez de usar axios directamente.
const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// El token de sesión se agrega en services/sesion.js.

// Interceptor de response: manejo global de errores.
// Cada componente puede seguir usando try/catch para su lógica
// específica, pero acá centralizamos el logueo y casos comunes
// (servidor caído, no autorizado, etc.).
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;

      switch (status) {
        case 401:
          console.error('No autorizado. Revisar sesión/token.');
          break;
        case 404:
          console.error('Recurso no encontrado:', data?.mensaje || error.message);
          break;
        case 500:
          console.error('Error interno del servidor:', data?.mensaje || error.message);
          break;
        default:
          console.error(`Error ${status}:`, data?.mensaje || error.message);
      }
    } else if (error.request) {
      // La request se hizo pero no hubo respuesta (servidor caído, CORS, etc.)
      console.error('No hubo respuesta del servidor:', error.message);
    } else {
      console.error('Error al configurar la request:', error.message);
    }

    return Promise.reject(error);
  }
);

export default api;