import { describe, it, expect, vi, beforeEach } from 'vitest';

// Se prueban los interceptores reales sobre una instancia de axios aislada.
const { instancia } = vi.hoisted(() => ({ instancia: { req: [], res: [] } }));
vi.mock('axios', () => {
  const crear = () => ({
    interceptors: {
      request: { use: (fn) => instancia.req.push(fn) },
      response: { use: (ok, err) => instancia.res.push(err) },
    },
  });
  return { default: { ...crear(), create: crear } };
});
vi.mock('./api', () => ({
  default: {
    interceptors: { request: { use: (fn) => instancia.req.push(fn) }, response: { use: (ok, err) => instancia.res.push(err) } },
    post: vi.fn(), get: vi.fn(),
  },
}));

const sesion = await import('./sesion');
const api = (await import('./api')).default;

beforeEach(() => { localStorage.clear(); sesion.borrarSesion(); vi.clearAllMocks(); });

describe('sesion (SCRUM-153)', () => {
  it('al iniciar sesión guarda el token y lo agrega a las llamadas, salvo al login', async () => {
    api.post.mockResolvedValue({ data: { data: { token: 'tok-1', expira: 'x', usuario: { nombre: 'Dueño' } } } });
    expect(await sesion.authService.iniciarSesion('admin', 'clave')).toEqual({ nombre: 'Dueño' });
    expect(sesion.leerSesion().token).toBe('tok-1');

    const [agregar] = instancia.req;
    expect(agregar({ url: 'http://localhost:3000/api/clientes', headers: {} }).headers.Authorization).toBe('Bearer tok-1');
    expect(agregar({ url: '/auth/login', headers: {} }).headers.Authorization).toBeUndefined();
  });

  it('un 401 de la API borra la sesión y avisa a la app', async () => {
    sesion.guardarSesion({ token: 'tok-1' });
    const avisar = vi.fn();
    sesion.alExpirarSesion(avisar);
    const [detectar] = instancia.res;
    await expect(detectar({ response: { status: 401 }, config: { url: '/clientes' } })).rejects.toBeTruthy();
    expect(sesion.leerSesion()).toBeNull();
    expect(avisar).toHaveBeenCalledTimes(1);
  });

  it('un 401 del propio login no se trata como sesión vencida', async () => {
    sesion.guardarSesion({ token: 'tok-1' });
    const avisar = vi.fn();
    sesion.alExpirarSesion(avisar);
    const [detectar] = instancia.res;
    await expect(detectar({ response: { status: 401 }, config: { url: '/auth/login' } })).rejects.toBeTruthy();
    expect(avisar).not.toHaveBeenCalled();
    expect(sesion.leerSesion().token).toBe('tok-1');
  });
});
