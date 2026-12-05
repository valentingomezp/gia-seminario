// Dirección de la API. Se define en el .env del frontend (VITE_API_URL) y queda fija al compilar.
// Por defecto es "/api": el mismo dominio que sirve la página (en desarrollo, Vite la reenvía al backend).
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
