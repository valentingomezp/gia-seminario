const request = require('supertest');
const app = require('../../src/index');
const { sequelize, Servicio } = require('../../src/models');

const RUTA = '/api/servicios';

// Body válido; se puede pisar con overrides
const servicioValido = (overrides = {}) => ({
  nombre: 'Cambio de aceite',
  descripcion: 'Cambio de aceite y filtro',
  precio_base: 15000,
  ...overrides,
});

// Crea directo en la base (sin pasar por la API) para preparar datos
const crearEnBD = (overrides = {}) => Servicio.create(servicioValido(overrides));

beforeAll(async () => {
  await sequelize.sync({ force: true });
});

beforeEach(async () => {
  await Servicio.destroy({ where: {}, truncate: true, cascade: true, restartIdentity: true });
});

afterAll(async () => {
  await sequelize.close();
});

describe('Módulo Servicios', () => {
  // ----------------------------------------------------------
  // SCRUM-28: Registrar tipo de servicio
  // ----------------------------------------------------------
  describe(`POST ${RUTA} (SCRUM-28)`, () => {
    it('registra un servicio con datos válidos', async () => {
      const res = await request(app).post(RUTA).send(servicioValido());

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.mensaje).toBe('Servicio registrado exitosamente');
      expect(res.body.data.nombre).toBe('Cambio de aceite');

      const guardado = await Servicio.findOne({ where: { nombre: 'Cambio de aceite' } });
      expect(guardado).not.toBeNull();
      expect(Number(guardado.precio_base)).toBe(15000);
      expect(guardado.activo).toBe(true);
    });

    it('elimina los espacios sobrantes del nombre al guardar', async () => {
      const res = await request(app)
        .post(RUTA)
        .send(servicioValido({ nombre: '  Alineación  ' }));

      expect(res.status).toBe(201);
      expect(res.body.data.nombre).toBe('Alineación');
    });

    it('acepta un precio base igual a 0', async () => {
      const res = await request(app)
        .post(RUTA)
        .send(servicioValido({ precio_base: 0 }));

      expect(res.status).toBe(201);
    });

    it('rechaza el registro si falta el nombre', async () => {
      const body = servicioValido();
      delete body.nombre;

      const res = await request(app).post(RUTA).send(body);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.mensaje).toBe('El nombre y el precio base son obligatorios');
      expect(await Servicio.count()).toBe(0);
    });

    it('rechaza el registro si falta el precio base', async () => {
      const body = servicioValido();
      delete body.precio_base;

      const res = await request(app).post(RUTA).send(body);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(await Servicio.count()).toBe(0);
    });

    // El controller deja pasar '   ' (es truthy) y la validación la hace el modelo.
    // El status depende de cómo el errorHandler traduzca el error de Sequelize.
    it('rechaza un nombre compuesto solo por espacios', async () => {
      const res = await request(app)
        .post(RUTA)
        .send(servicioValido({ nombre: '   ' }));

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(await Servicio.count()).toBe(0);
    });

    it('rechaza un precio base negativo', async () => {
      const res = await request(app)
        .post(RUTA)
        .send(servicioValido({ precio_base: -100 }));

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.mensaje).toBe('El precio base no puede ser negativo');
      expect(await Servicio.count()).toBe(0);
    });

    it('rechaza un servicio duplicado (mismo nombre activo)', async () => {
      await crearEnBD();

      const res = await request(app).post(RUTA).send(servicioValido());

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.mensaje).toBe('Ya existe un servicio activo con este nombre');
      expect(await Servicio.count()).toBe(1);
    });

    it('detecta el duplicado aunque el nombre llegue con espacios', async () => {
      await crearEnBD();

      const res = await request(app)
        .post(RUTA)
        .send(servicioValido({ nombre: '  Cambio de aceite  ' }));

      expect(res.status).toBe(409);
      expect(await Servicio.count()).toBe(1);
    });

    // POSIBLE BUG: el controller solo busca duplicados entre servicios ACTIVOS,
    // pero el modelo tiene unique sobre "nombre". Tras una baja lógica, volver a
    // registrar el mismo nombre choca con la restricción de la base de datos.
    // Se deja en skip hasta confirmar con el equipo qué comportamiento se espera.
    it.skip('permite registrar de nuevo un nombre cuyo servicio fue dado de baja', async () => {
      await crearEnBD({ activo: false });

      const res = await request(app).post(RUTA).send(servicioValido());

      expect(res.status).toBe(201);
    });
  });

  // ----------------------------------------------------------
  // SCRUM-29: Modificar tipo de servicio
  // ----------------------------------------------------------
  describe(`PUT ${RUTA}/:id (SCRUM-29)`, () => {
    it('modifica un servicio existente', async () => {
      const servicio = await crearEnBD();

      const res = await request(app)
        .put(`${RUTA}/${servicio.id}`)
        .send({ nombre: 'Cambio de aceite sintético', precio_base: 22000 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.mensaje).toBe('Servicio actualizado exitosamente');

      const actualizado = await Servicio.findByPk(servicio.id);
      expect(actualizado.nombre).toBe('Cambio de aceite sintético');
      expect(Number(actualizado.precio_base)).toBe(22000);
    });

    it('permite modificar solo un campo y conserva los demás', async () => {
      const servicio = await crearEnBD();

      const res = await request(app)
        .put(`${RUTA}/${servicio.id}`)
        .send({ precio_base: 18000 });

      expect(res.status).toBe(200);

      const actualizado = await Servicio.findByPk(servicio.id);
      expect(actualizado.nombre).toBe('Cambio de aceite');
      expect(actualizado.descripcion).toBe('Cambio de aceite y filtro');
      expect(Number(actualizado.precio_base)).toBe(18000);
    });

    it('devuelve 404 si el servicio no existe', async () => {
      const res = await request(app)
        .put(`${RUTA}/99999`)
        .send({ precio_base: 20000 });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.mensaje).toBe('Servicio no encontrado');
    });

    it('devuelve 404 si el servicio está dado de baja', async () => {
      const servicio = await crearEnBD({ activo: false });

      const res = await request(app)
        .put(`${RUTA}/${servicio.id}`)
        .send({ precio_base: 20000 });

      expect(res.status).toBe(404);
    });

    it('rechaza un precio base negativo y no modifica el registro', async () => {
      const servicio = await crearEnBD();

      const res = await request(app)
        .put(`${RUTA}/${servicio.id}`)
        .send({ precio_base: -50 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.mensaje).toBe('El precio base no puede ser negativo');

      const sinCambios = await Servicio.findByPk(servicio.id);
      expect(Number(sinCambios.precio_base)).toBe(15000);
    });

    it('rechaza cambiar el nombre por el de otro servicio activo', async () => {
      await crearEnBD({ nombre: 'Alineación' });
      const otro = await crearEnBD({ nombre: 'Balanceo' });

      const res = await request(app)
        .put(`${RUTA}/${otro.id}`)
        .send({ nombre: 'Alineación' });

      expect(res.status).toBe(409);
      expect(res.body.mensaje).toBe('Ya existe otro servicio activo con este nombre');

      const sinCambios = await Servicio.findByPk(otro.id);
      expect(sinCambios.nombre).toBe('Balanceo');
    });
  });

  // ----------------------------------------------------------
  // SCRUM-30: Baja de tipo de servicio (BAJA LÓGICA)
  // ----------------------------------------------------------
  describe(`DELETE ${RUTA}/:id (SCRUM-30)`, () => {
    it('realiza la baja lógica: el registro sigue existiendo con activo = false', async () => {
      const servicio = await crearEnBD();

      const res = await request(app).delete(`${RUTA}/${servicio.id}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.mensaje).toBe('Baja de servicio registrada correctamente');

      // No se borró físicamente
      const enBD = await Servicio.findByPk(servicio.id);
      expect(enBD).not.toBeNull();
      expect(enBD.activo).toBe(false);
    });

    it('devuelve 404 si el servicio no existe', async () => {
      const res = await request(app).delete(`${RUTA}/99999`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('devuelve 404 si el servicio ya estaba dado de baja', async () => {
      const servicio = await crearEnBD();

      await request(app).delete(`${RUTA}/${servicio.id}`);
      const res = await request(app).delete(`${RUTA}/${servicio.id}`);

      expect(res.status).toBe(404);
      expect(res.body.mensaje).toBe('Servicio no encontrado o ya dado de baja');
    });

    it('un servicio dado de baja deja de aparecer en la consulta por id', async () => {
      const servicio = await crearEnBD();

      await request(app).delete(`${RUTA}/${servicio.id}`);
      const res = await request(app).get(`${RUTA}/${servicio.id}`);

      expect(res.status).toBe(404);
    });
  });

  // ----------------------------------------------------------
  // SCRUM-31: Consultar lista de precios
  // ----------------------------------------------------------
  describe(`GET ${RUTA} (SCRUM-31)`, () => {
    it('devuelve lista vacía cuando no hay servicios', async () => {
      const res = await request(app).get(RUTA);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
    });

    it('devuelve únicamente los servicios activos', async () => {
      await crearEnBD({ nombre: 'Alineación', precio_base: 12000 });
      await crearEnBD({ nombre: 'Balanceo', precio_base: 9000 });
      await crearEnBD({ nombre: 'Servicio dado de baja', activo: false });

      const res = await request(app).get(RUTA);

      expect(res.status).toBe(200);

      const nombres = res.body.data.map((s) => s.nombre);
      expect(res.body.data).toHaveLength(2);
      expect(nombres).toEqual(expect.arrayContaining(['Alineación', 'Balanceo']));
      expect(nombres).not.toContain('Servicio dado de baja');
    });

    it('devuelve los servicios ordenados por nombre ascendente', async () => {
      await crearEnBD({ nombre: 'Balanceo' });
      await crearEnBD({ nombre: 'Alineación' });
      await crearEnBD({ nombre: 'Cambio de aceite' });

      const res = await request(app).get(RUTA);

      expect(res.body.data.map((s) => s.nombre)).toEqual([
        'Alineación',
        'Balanceo',
        'Cambio de aceite',
      ]);
    });

    it('incluye el precio base de cada servicio', async () => {
      await crearEnBD({ nombre: 'Alineación', precio_base: 12000 });

      const res = await request(app).get(RUTA);

      expect(Number(res.body.data[0].precio_base)).toBe(12000);
    });

    it('un servicio dado de baja deja de aparecer en la lista', async () => {
      const servicio = await crearEnBD();

      await request(app).delete(`${RUTA}/${servicio.id}`);
      const res = await request(app).get(RUTA);

      expect(res.body.data).toHaveLength(0);
    });
  });

  // ----------------------------------------------------------
  // Consulta por id (endpoint extra del módulo)
  // ----------------------------------------------------------
  describe(`GET ${RUTA}/:id`, () => {
    it('devuelve el servicio activo solicitado', async () => {
      const servicio = await crearEnBD();

      const res = await request(app).get(`${RUTA}/${servicio.id}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(servicio.id);
      expect(res.body.data.nombre).toBe('Cambio de aceite');
    });

    it('devuelve 404 si no existe', async () => {
      const res = await request(app).get(`${RUTA}/99999`);

      expect(res.status).toBe(404);
      expect(res.body.mensaje).toBe('Servicio no encontrado o inactivo');
    });
  });
});
