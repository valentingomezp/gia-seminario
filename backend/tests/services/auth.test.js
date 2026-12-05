jest.mock('../../src/models/Usuario', () => ({ findOne: jest.fn(), findByPk: jest.fn() }));

const express = require('express');
const request = require('supertest');
const Usuario = require('../../src/models/Usuario');
const { hashearPassword, verificarPassword, crearToken, leerToken, DURACION_SESION_MS } = require('../../src/utils/autenticacion');
const { iniciarSesion, reiniciarIntentos, MAX_INTENTOS, MENSAJE_CREDENCIALES } = require('../../src/services/authService');
const requerirSesion = require('../../src/middlewares/requerirSesion');

let HASH;
const admin = (extra = {}) => ({ id: 1, usuario: 'admin', nombre: 'Dueño', rol: 'administrador', activo: true, password_hash: HASH, update: jest.fn(), ...extra });

const crearApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../../src/routes/authRoutes'));
  app.use('/api', requerirSesion);
  app.get('/api/clientes', (req, res) => res.json({ ok: true, usuario: req.usuario.usuario }));
  return app;
};

beforeAll(async () => { HASH = await hashearPassword('clave-segura-1'); });
beforeEach(() => reiniciarIntentos());

describe('SCRUM-153: contraseñas y token', () => {
  it('el hash no contiene la contraseña y solo valida la correcta', async () => {
    expect(HASH).not.toContain('clave-segura-1');
    expect(await verificarPassword('clave-segura-1', HASH)).toBe(true);
    expect(await verificarPassword('otra-clave', HASH)).toBe(false);
    expect(await hashearPassword('clave-segura-1')).not.toBe(HASH); // sal distinta
  });

  it('rechaza contraseñas cortas al crear', async () => {
    await expect(hashearPassword('corta')).rejects.toThrow('al menos 8');
  });

  it('el token vence y no se puede alterar', () => {
    const ahora = Date.now();
    const token = crearToken({ id: 1, rol: 'administrador' }, ahora);
    expect(leerToken(token, ahora + 1000).sub).toBe(1);
    expect(leerToken(token, ahora + DURACION_SESION_MS + 1)).toBeNull();
    const [payload, firma] = token.split('.');
    const otro = Buffer.from(JSON.stringify({ sub: 2, rol: 'administrador', exp: ahora + 1e9 })).toString('base64url');
    expect(leerToken(`${otro}.${firma}`, ahora)).toBeNull();
    expect(leerToken(`${payload}.x`, ahora)).toBeNull();
    expect(leerToken('basura', ahora)).toBeNull();
  });
});

describe('SCRUM-153: inicio de sesión', () => {
  it('con credenciales correctas devuelve token y datos públicos', async () => {
    const usuario = admin();
    Usuario.findOne.mockResolvedValue(usuario);
    const sesion = await iniciarSesion({ usuario: '  ADMIN ', password: 'clave-segura-1' });
    expect(Usuario.findOne).toHaveBeenCalledWith({ where: { usuario: 'admin' } });
    expect(sesion.usuario).toEqual({ id: 1, usuario: 'admin', nombre: 'Dueño', rol: 'administrador' });
    expect(sesion.usuario).not.toHaveProperty('password_hash');
    expect(leerToken(sesion.token).sub).toBe(1);
    expect(usuario.update).toHaveBeenCalledWith({ ultimo_acceso: expect.any(Date) });
  });

  it.each([
    ['contraseña incorrecta', () => admin(), 'mala-clave'],
    ['usuario inexistente', () => null, 'clave-segura-1'],
    ['usuario inactivo', () => admin({ activo: false }), 'clave-segura-1'],
    ['rol que no es administrador', () => admin({ rol: 'mecanico' }), 'clave-segura-1'],
  ])('%s: mismo mensaje genérico', async (_caso, usuario, password) => {
    Usuario.findOne.mockResolvedValue(usuario());
    await expect(iniciarSesion({ usuario: 'admin', password })).rejects.toMatchObject({ statusCode: 401, message: MENSAJE_CREDENCIALES });
  });

  it('pide ambos datos', async () => {
    await expect(iniciarSesion({ usuario: 'admin' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(iniciarSesion({ password: 'x' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it(`bloquea temporalmente tras ${MAX_INTENTOS} intentos fallidos, aun con la clave correcta`, async () => {
    Usuario.findOne.mockResolvedValue(admin());
    const ahora = Date.now();
    for (let i = 0; i < MAX_INTENTOS; i += 1) {
      await expect(iniciarSesion({ usuario: 'admin', password: 'mala-clave' }, ahora)).rejects.toMatchObject({ statusCode: 401 });
    }
    await expect(iniciarSesion({ usuario: 'admin', password: 'clave-segura-1' }, ahora)).rejects.toMatchObject({ statusCode: 429 });
    await expect(iniciarSesion({ usuario: 'admin', password: 'clave-segura-1' }, ahora + 6 * 60000)).resolves.toHaveProperty('token');
  });
});

describe('SCRUM-153: rutas y protección de la API', () => {
  it('POST /api/auth/login responde 200 con el token, y 401 con credenciales malas', async () => {
    Usuario.findOne.mockResolvedValue(admin());
    const ok = await request(crearApp()).post('/api/auth/login').send({ usuario: 'admin', password: 'clave-segura-1' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.token).toEqual(expect.any(String));
    const mal = await request(crearApp()).post('/api/auth/login').send({ usuario: 'admin', password: 'nope-nope' });
    expect(mal.status).toBe(401);
    expect(mal.body.mensaje).toBe(MENSAJE_CREDENCIALES);
  });

  it('sin token la API responde 401; con token válido deja pasar', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/clientes')).status).toBe(401);
    expect((await request(app).get('/api/clientes').set('Authorization', 'Bearer inventado')).status).toBe(401);

    Usuario.findByPk.mockResolvedValue(admin());
    const token = crearToken({ id: 1, rol: 'administrador' });
    const res = await request(app).get('/api/clientes').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.usuario).toBe('admin');
    const sesion = await request(app).get('/api/auth/sesion').set('Authorization', `Bearer ${token}`);
    expect(sesion.body.data).toMatchObject({ usuario: 'admin', rol: 'administrador' });
  });

  it('un token de un usuario dado de baja deja de servir', async () => {
    Usuario.findByPk.mockResolvedValue(admin({ activo: false }));
    const token = crearToken({ id: 1, rol: 'administrador' });
    expect((await request(crearApp()).get('/api/clientes').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
});
