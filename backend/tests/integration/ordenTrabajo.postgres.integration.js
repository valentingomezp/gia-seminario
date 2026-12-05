// SCRUM-21 y SCRUM-22 contra PostgreSQL real: stock, transacciones, bloqueos y FK.
// Solo corre con opt-in y una base descartable nueva, nunca sobre una base habitual.
const baseScrum24 = process.env.SCRUM24_ISOLATED_DB;
const descartableScrum24 = baseScrum24 === process.env.DB_NAME && /^scrum24_\d+_[0-9a-f]{8}_test$/.test(baseScrum24 || '');
if (process.env.NODE_ENV !== 'test' || !descartableScrum24 || process.env.OT_PG_INTEGRATION !== '1') {
  throw new Error('La integración de OT requiere opt-in y una base descartable nueva identificada por SCRUM24_ISOLATED_DB.');
}

const request = require('supertest');
const app = require('../../src/index');
const {
  sequelize, Cliente, Vehiculo, Proveedor, Servicio, RepuestoInsumo, Estado, Presupuesto,
  DetalleServicio, DetalleRepuestoInsumo, OrdenTrabajo, DetalleOtServicio, DetalleOtRepuesto, HistorialEstadoOt
} = require('../../src/models');

const RUTA = '/api/ordenes-trabajo';
const CUIT = '30000000001';
let contador = 0;
let estados;
let servicio;

const siguiente = () => ++contador;
const estadoPresupuesto = (nombre) => Estado.obtenerPorNombre(nombre, 'Presupuesto');

const crearRepuesto = (extra = {}) => RepuestoInsumo.create({
  codigo: `R${siguiente()}`, cuit_proveedor: CUIT, descripcion: 'Filtro de aceite', unidad_medida: 'Unidad',
  stock_actual: 10, stock_minimo: 2, precio_costo_unidad: 100, precio_venta_unidad: 150, ...extra
});

const crearVehiculo = async () => {
  const n = siguiente();
  const cliente = await Cliente.create({ nombre: 'Ana', apellido: 'Paz', documento: `D${n}`, telefono: '351', email: `a${n}@x.com` });
  const vehiculo = await Vehiculo.create({ patente: `AA${String(n).padStart(3, '0')}BB`, marca: 'Fiat', modelo: 'Cronos', cliente_id: cliente.id });
  return { cliente, vehiculo };
};

const crearPresupuesto = async ({ repuestos = [], estado = estados.aprobado, vehiculo: base } = {}) => {
  const { cliente, vehiculo } = base || await crearVehiculo();
  const presupuesto = await Presupuesto.create({
    cliente_id: cliente.id, vehiculo_id: vehiculo.id, estado_id: estado.id, motivo: 'Ruido al frenar',
    diagnostico: 'Pastillas gastadas', kilometraje: 85000, nivel_combustible: '1/2', estado_visual: 'Sin daños'
  });
  await DetalleServicio.create({
    presupuesto_id: presupuesto.id, servicio_id: servicio.id, numero_item: 1, nombre: servicio.nombre,
    cantidad: 1, precio_unitario_historico: 1000, recargo_descuento: 10, subtotal: 1100
  });
  await Promise.all(repuestos.map(({ articulo, cantidad }, i) => DetalleRepuestoInsumo.create({
    presupuesto_id: presupuesto.id, codigo_repuesto: articulo.codigo, cuit_proveedor: articulo.cuit_proveedor,
    numero_item: i + 1, descripcion: articulo.descripcion, cantidad, precio_unitario_historico: 150, subtotal: 150 * cantidad
  })));
  return { presupuesto, cliente, vehiculo };
};

const generar = (presupuesto_id, extra = {}) => request(app).post(RUTA).send({ presupuesto_id, ...extra });
const cambiar = (id, estado, observacion) => request(app).put(`${RUTA}/${id}/estado`).send({ estado, observacion });
const stockDe = async (articulo) => Number((await articulo.reload()).stock_actual);

beforeAll(async () => {
  const [{ base }] = await sequelize.query('SELECT current_database() AS base', { type: sequelize.QueryTypes.SELECT });
  if (base !== (descartableScrum24 ? baseScrum24 : 'taller_palomo_test')) throw new Error('Base efectiva no autorizada.');
  const [{ cantidad }] = await sequelize.query("SELECT COUNT(*)::int AS cantidad FROM pg_tables WHERE schemaname = 'public'", { type: sequelize.QueryTypes.SELECT });
  if (cantidad !== 0) throw new Error('La suite requiere una base nueva vacía; no se eliminarán tablas existentes.');
  await sequelize.sync();
  await Proveedor.create({ cuit: CUIT, razon_social: 'Proveedor' });
  servicio = await Servicio.create({ nombre: 'Cambio de pastillas', precio_base: 1000 });
  estados = {
    aprobado: await estadoPresupuesto('Aprobado'),
    pendiente: await estadoPresupuesto('Pendiente'),
    rechazado: await estadoPresupuesto('Rechazado')
  };
});

afterAll(async () => {
  await sequelize.close();
});

it('migración SCRUM-25 clasifica históricos y al repetirse conserva pendientes y saldos', async () => {
  const articulo = await crearRepuesto();
  const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });
  const orden = (await generar(presupuesto.id)).body.data;
  const anterior = await DetalleOtRepuesto.findOne({ where: { orden_trabajo_id: orden.id } });
  await articulo.update({ stock_actual: 8 }); // Fixture del circuito anterior.
  const conservados = anterior.toJSON();
  const qi = sequelize.getQueryInterface();
  await qi.removeColumn('detalle_ot_repuestos', 'stock_descontado');
  await qi.removeColumn('ordenes_trabajo', 'fecha_entrega');
  const sql = require('fs').readFileSync(require('path').resolve(__dirname, '../../migrations/20261111_scrum25.sql'), 'utf8');
  await sequelize.query(sql);
  // Omitir el marcador en SQL verifica el DEFAULT de PostgreSQL, no solo el del modelo.
  const [insertadas] = await sequelize.query(`INSERT INTO detalle_ot_repuestos
    (orden_trabajo_id, codigo_repuesto, cuit_proveedor, numero_item, descripcion, cantidad,
     precio_unitario_historico, subtotal, es_adicional, created_at, updated_at)
    VALUES (:orden, :codigo, :cuit, 2, 'Adicional nuevo', 1, 150, 150, TRUE, NOW(), NOW()) RETURNING id`,
  { replacements: { orden: orden.id, codigo: articulo.codigo, cuit: CUIT } });
  const nueva = await DetalleOtRepuesto.findByPk(insertadas[0].id);
  expect(nueva.stock_descontado).toBe(false);
  await sequelize.query(sql);
  expect((await anterior.reload()).toJSON()).toEqual({ ...conservados, stock_descontado: true });
  expect((await nueva.reload()).stock_descontado).toBe(false);
  expect((await OrdenTrabajo.findByPk(orden.id)).fecha_entrega).toBeNull();
  expect(await stockDe(articulo)).toBe(8);
});

describe('POST /api/ordenes-trabajo (SCRUM-21)', () => {
  it('genera la OT asociada a todo el trámite sin descontar el stock', async () => {
    const articulo = await crearRepuesto({ stock_actual: 10 });
    const { presupuesto, cliente, vehiculo } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 3 }] });

    const res = await generar(presupuesto.id, { observaciones: '  Entregar el viernes ' });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      presupuesto_id: presupuesto.id, cliente_id: cliente.id, vehiculo_id: vehiculo.id, estado: 'Pendiente',
      observaciones: 'Entregar el viernes', transiciones: ['En proceso', 'Cancelada'],
      totales: { totalServicios: 1100, totalRepuestosEInsumos: 450, total: 1550 }
    });
    expect(res.body.data.presupuesto).toMatchObject({ motivo: 'Ruido al frenar', diagnostico: 'Pastillas gastadas', kilometraje: 85000 });
    expect(res.body.data.cliente.documento).toBe(cliente.documento);
    expect(res.body.data.vehiculo.patente).toBe(vehiculo.patente);
    expect(res.body.data.servicios).toHaveLength(1);
    expect(res.body.data.repuestos[0]).toMatchObject({ codigo_repuesto: articulo.codigo, cantidad: 3, subtotal: 450 });
    expect(res.body.data.historial).toEqual([expect.objectContaining({ estado_anterior: null, estado_nuevo: 'Pendiente' })]);
    expect(await stockDe(articulo)).toBe(10);
    expect(res.body.data.repuestos[0].stock_descontado).toBe(false);
    expect(res.body.mensaje).not.toMatch(/descontó/);
  });

  it('avisa al cerrar si el repuesto queda en el punto de reposición', async () => {
    const articulo = await crearRepuesto({ stock_actual: 3, stock_minimo: 2 });
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 1 }] });

    const res = await generar(presupuesto.id);

    expect(res.body.advertencias).toEqual([]);
    expect(await stockDe(articulo)).toBe(3);
    await cambiar(res.body.data.id, 'En proceso');
    const cierre = await cambiar(res.body.data.id, 'Finalizada');
    expect(cierre.body.mensaje).toContain('necesita reposición');
    expect(await stockDe(articulo)).toBe(2);
  });

  it('respeta cantidades fraccionarias sin errores de redondeo', async () => {
    const articulo = await crearRepuesto({ es_fraccionable: true, stock_actual: 0.3 });
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 0.1 }] });

    const creada = await generar(presupuesto.id);
    expect(creada.status).toBe(201);
    expect(await stockDe(articulo)).toBe(0.3);
    await cambiar(creada.body.data.id, 'En proceso');
    expect((await cambiar(creada.body.data.id, 'Finalizada')).status).toBe(200);
    expect(await stockDe(articulo)).toBe(0.2);
  });

  it('sin stock no crea nada ni descuenta ningún artículo', async () => {
    const alcanza = await crearRepuesto({ stock_actual: 10 });
    const falta = await crearRepuesto({ stock_actual: 1 });
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo: alcanza, cantidad: 2 }, { articulo: falta, cantidad: 5 }] });

    const res = await generar(presupuesto.id);

    expect(res.status).toBe(409);
    expect(res.body.errores).toEqual([expect.stringContaining('se necesitan 5 y hay 1')]);
    expect(await stockDe(alcanza)).toBe(10);
    expect(await stockDe(falta)).toBe(1);
    expect(await OrdenTrabajo.findOne({ where: { presupuesto_id: presupuesto.id } })).toBeNull();
  });

  it.each(['pendiente', 'rechazado'])('rechaza un presupuesto %s', async (nombre) => {
    const { presupuesto } = await crearPresupuesto({ estado: estados[nombre] });
    const res = await generar(presupuesto.id);
    expect(res.status).toBe(409);
    expect(res.body.mensaje).toMatch(/debe estar Aprobado/);
  });

  it('un presupuesto genera una sola OT y no descuenta dos veces', async () => {
    const articulo = await crearRepuesto({ stock_actual: 10 });
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });

    const respuestas = await Promise.all([generar(presupuesto.id), generar(presupuesto.id), generar(presupuesto.id)]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await OrdenTrabajo.count({ where: { presupuesto_id: presupuesto.id } })).toBe(1);
    expect(await stockDe(articulo)).toBe(10);
  });

  it('dos OT simultáneas no pueden sobregirar el stock compartido', async () => {
    const articulo = await crearRepuesto({ stock_actual: 3 });
    const a = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });
    const b = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });

    const respuestas = await Promise.all([generar(a.presupuesto.id), generar(b.presupuesto.id)]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 201]);
    expect(await stockDe(articulo)).toBe(3);
    await Promise.all(respuestas.map((r) => cambiar(r.body.data.id, 'En proceso')));
    const cierres = await Promise.all(respuestas.map((r) => cambiar(r.body.data.id, 'Finalizada')));
    expect(cierres.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stockDe(articulo)).toBe(1);
  });

  it('el vehículo no puede tener dos OT abiertas, y al cerrarse admite otra', async () => {
    const base = await crearVehiculo();
    const primero = await crearPresupuesto({ vehiculo: base });
    const segundo = await crearPresupuesto({ vehiculo: base });

    const creada = await generar(primero.presupuesto.id);
    const rechazada = await generar(segundo.presupuesto.id);
    expect(rechazada.status).toBe(409);
    expect(rechazada.body.mensaje).toContain(`OT #${creada.body.data.id}`);

    await cambiar(creada.body.data.id, 'Cancelada', 'El cliente desistió');
    expect((await generar(segundo.presupuesto.id)).status).toBe(201);
  });

  it('rechaza si el vehículo fue dado de baja', async () => {
    const { presupuesto, vehiculo } = await crearPresupuesto();
    await vehiculo.update({ activo: false });
    expect((await generar(presupuesto.id)).status).toBe(409);
  });

  it('cambios posteriores del catálogo no alteran la OT', async () => {
    const articulo = await crearRepuesto();
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 1 }] });
    const { body } = await generar(presupuesto.id);

    await articulo.update({ precio_venta_unidad: 999, descripcion: 'Otro nombre' });

    const detalle = await request(app).get(`${RUTA}/${body.data.id}`);
    expect(detalle.body.data.repuestos[0]).toMatchObject({ precio_unitario_historico: 150, descripcion: 'Filtro de aceite' });
  });

  it('valida el cuerpo y el presupuesto inexistente', async () => {
    expect((await generar('abc')).status).toBe(400);
    expect((await generar(99999999)).status).toBe(404);
  });
});

describe('PUT /api/ordenes-trabajo/:id/estado (SCRUM-22)', () => {
  const crearOrden = async (repuestos = []) => {
    const { presupuesto } = await crearPresupuesto({ repuestos });
    return (await generar(presupuesto.id)).body.data;
  };

  it('recorre el ciclo completo y registra fechas e historial', async () => {
    const orden = await crearOrden();

    const enProceso = await cambiar(orden.id, 'En proceso');
    expect(enProceso.status).toBe(200);
    expect(enProceso.body.data.fecha_inicio_trabajo).toBeTruthy();
    const inicio = enProceso.body.data.fecha_inicio_trabajo;

    const enEspera = await cambiar(orden.id, 'En espera', 'Falta repuesto');
    expect(enEspera.body.data.transiciones).toEqual(['En proceso', 'Cancelada']);

    const retomada = await cambiar(orden.id, 'En proceso');
    expect(retomada.body.data.fecha_inicio_trabajo).toBe(inicio);

    const final = await cambiar(orden.id, 'Finalizada');
    expect(final.body.data).toMatchObject({ estado: 'Finalizada', transiciones: [] });
    expect(final.body.data.fecha_cierre).toBeTruthy();
    expect(final.body.data.fecha_entrega).toBe(final.body.data.fecha_cierre);
    expect(final.body.data.historial.map((h) => h.estado_nuevo)).toEqual(['Pendiente', 'En proceso', 'En espera', 'En proceso', 'Finalizada']);
    expect(final.body.data.historial[2]).toMatchObject({ estado_anterior: 'En proceso', observacion: 'Falta repuesto' });
  });

  it.each([
    ['Pendiente', 'Finalizada'],
    ['Pendiente', 'En espera'],
    ['Pendiente', 'Pendiente']
  ])('rechaza pasar de %s a %s sin dejar rastro', async (_origen, destino) => {
    const orden = await crearOrden();
    const res = await cambiar(orden.id, destino);
    expect(res.status).toBe(409);
    expect(res.body.mensaje).toContain('Puede pasar a: En proceso, Cancelada');
    expect(await HistorialEstadoOt.count({ where: { orden_trabajo_id: orden.id } })).toBe(1);
  });

  it('los estados finales no admiten cambios', async () => {
    const orden = await crearOrden();
    await cambiar(orden.id, 'En proceso');
    await cambiar(orden.id, 'Finalizada');
    const res = await cambiar(orden.id, 'En proceso');
    expect(res.status).toBe(409);
    expect(res.body.mensaje).toContain('Es un estado final');
  });

  it('cancelar sin iniciar devuelve el stock una sola vez', async () => {
    const articulo = await crearRepuesto({ stock_actual: 10 });
    const orden = await crearOrden([{ articulo, cantidad: 4 }]);
    // Simular exclusivamente en esta base aislada una línea del circuito histórico.
    await DetalleOtRepuesto.update({ stock_descontado: true }, { where: { orden_trabajo_id: orden.id } });
    await articulo.update({ stock_actual: 6 });
    expect(await stockDe(articulo)).toBe(6);

    const respuestas = await Promise.all([
      cambiar(orden.id, 'Cancelada', 'Desistió'),
      cambiar(orden.id, 'Cancelada', 'Desistió')
    ]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stockDe(articulo)).toBe(10);
    const detalle = await request(app).get(`${RUTA}/${orden.id}`);
    expect(detalle.body.data).toMatchObject({ estado: 'Cancelada', stock_devuelto: true });
  });

  it('cancelar con el trabajo iniciado no devuelve el stock', async () => {
    const articulo = await crearRepuesto({ stock_actual: 10 });
    const orden = await crearOrden([{ articulo, cantidad: 4 }]);
    await DetalleOtRepuesto.update({ stock_descontado: true }, { where: { orden_trabajo_id: orden.id } });
    await articulo.update({ stock_actual: 6 });
    await cambiar(orden.id, 'En proceso');

    const res = await cambiar(orden.id, 'Cancelada', 'Se rompió otra pieza');

    expect(res.status).toBe(200);
    expect(res.body.data.stock_devuelto).toBe(false);
    expect(await stockDe(articulo)).toBe(6);
  });

  it('cancelar exige motivo y el estado debe ser válido', async () => {
    const orden = await crearOrden();
    expect((await cambiar(orden.id, 'Cancelada')).status).toBe(400);
    expect((await cambiar(orden.id, 'Cancelada', '   ')).status).toBe(400);
    expect((await cambiar(orden.id, 'Inventado')).status).toBe(400);
    expect((await cambiar(99999999, 'En proceso')).status).toBe(404);
  });
});

describe('Consultas de OT', () => {
  it('por-generar solo trae aprobados sin OT y señala el stock', async () => {
    const articulo = await crearRepuesto({ stock_actual: 1 });
    const sinOt = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 5 }] });
    const conOt = await crearPresupuesto();
    await generar(conOt.presupuesto.id);

    const res = await request(app).get(`${RUTA}/por-generar`);
    const ids = res.body.data.map((p) => p.id);

    expect(ids).toContain(sinOt.presupuesto.id);
    expect(ids).not.toContain(conOt.presupuesto.id);
    const fila = res.body.data.find((p) => p.id === sinOt.presupuesto.id);
    expect(fila.repuestos[0]).toMatchObject({ cantidad: 5, stock_actual: 1, alcanza: false });
  });

  it('filtra por estado, abiertas, patente y DNI', async () => {
    const a = await crearPresupuesto();
    const b = await crearPresupuesto();
    const ordenA = (await generar(a.presupuesto.id)).body.data;
    const ordenB = (await generar(b.presupuesto.id)).body.data;
    await cambiar(ordenB.id, 'En proceso');
    await cambiar(ordenB.id, 'Finalizada');

    const idsDe = async (query) => (await request(app).get(RUTA).query(query)).body.data.map((o) => o.id);

    expect(await idsDe({ patente: a.vehiculo.patente.toLowerCase() })).toEqual([ordenA.id]);
    expect(await idsDe({ documento: b.cliente.documento })).toEqual([ordenB.id]);
    expect(await idsDe({ estado: 'Finalizada', patente: b.vehiculo.patente })).toEqual([ordenB.id]);
    expect(await idsDe({ abiertas: 'true', patente: b.vehiculo.patente })).toEqual([]);
    expect((await request(app).get(RUTA).query({ estado: 'Inventado' })).status).toBe(400);
    expect((await request(app).get(`${RUTA}/abc`)).status).toBe(400);
    expect((await request(app).get(`${RUTA}/99999999`)).status).toBe(404);
  });

  it('el historial de presupuestos informa su OT', async () => {
    const { presupuesto, vehiculo } = await crearPresupuesto();
    const orden = (await generar(presupuesto.id)).body.data;

    const res = await request(app).get('/api/presupuestos/historial').query({ patente: vehiculo.patente });

    expect(res.body.data[0].orden_trabajo_id).toBe(orden.id);
  });

  it('la OT queda protegida frente a borrados físicos', async () => {
    const articulo = await crearRepuesto();
    const { presupuesto, vehiculo } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 1 }] });
    const orden = (await generar(presupuesto.id)).body.data;

    await expect(presupuesto.destroy()).rejects.toThrow();
    await expect(vehiculo.destroy()).rejects.toThrow();
    expect(await DetalleOtServicio.count({ where: { orden_trabajo_id: orden.id } })).toBe(1);
    expect(await DetalleOtRepuesto.count({ where: { orden_trabajo_id: orden.id } })).toBe(1);
  });
});

describe('Historial de OT (SCRUM-26)', () => {
  const historial = (query = {}) => request(app).get(`${RUTA}/historial`).query(query);

  it('solo trae OT finalizadas o canceladas, la última cerrada primero', async () => {
    const abierta = await crearPresupuesto();
    const aFinalizar = await crearPresupuesto();
    const aCancelar = await crearPresupuesto();
    const ordenAbierta = (await generar(abierta.presupuesto.id)).body.data;
    const ordenFinalizada = (await generar(aFinalizar.presupuesto.id)).body.data;
    const ordenCancelada = (await generar(aCancelar.presupuesto.id)).body.data;
    await cambiar(ordenFinalizada.id, 'En proceso');
    await cambiar(ordenFinalizada.id, 'Finalizada');
    await cambiar(ordenCancelada.id, 'Cancelada', 'El cliente desistió');

    const res = await historial();
    const ids = res.body.data.map((o) => o.id);

    expect(res.status).toBe(200);
    expect(ids).not.toContain(ordenAbierta.id);
    expect(ids.indexOf(ordenCancelada.id)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(ordenCancelada.id)).toBeLessThan(ids.indexOf(ordenFinalizada.id));
    const fila = res.body.data.find((o) => o.id === ordenFinalizada.id);
    expect(fila).toMatchObject({ estado: 'Finalizada', motivo: 'Ruido al frenar', total: 1100 });
    expect(fila.fecha_cierre).toBeTruthy();
    expect(fila.vehiculo.patente).toBe(aFinalizar.vehiculo.patente);
  });

  it('filtra por estado, patente y DNI', async () => {
    const a = await crearPresupuesto();
    const b = await crearPresupuesto();
    const ordenA = (await generar(a.presupuesto.id)).body.data;
    const ordenB = (await generar(b.presupuesto.id)).body.data;
    await cambiar(ordenA.id, 'Cancelada', 'Sin repuesto');
    await cambiar(ordenB.id, 'En proceso');
    await cambiar(ordenB.id, 'Finalizada');

    const idsDe = async (query) => (await historial(query)).body.data.map((o) => o.id);

    expect(await idsDe({ patente: a.vehiculo.patente.toLowerCase() })).toEqual([ordenA.id]);
    expect(await idsDe({ documento: b.cliente.documento })).toEqual([ordenB.id]);
    expect(await idsDe({ estado: 'Cancelada', patente: b.vehiculo.patente })).toEqual([]);
    expect(await idsDe({ estado: 'Finalizada', patente: b.vehiculo.patente })).toEqual([ordenB.id]);
  });

  it('filtra por fecha de cierre e incluye el día completo de "hasta"', async () => {
    const { presupuesto, vehiculo } = await crearPresupuesto();
    const orden = (await generar(presupuesto.id)).body.data;
    await cambiar(orden.id, 'Cancelada', 'Prueba de fechas');
    await OrdenTrabajo.update({ fecha_cierre: new Date('2026-03-15T22:30:00') }, { where: { id: orden.id } });

    const idsDe = async (query) => (await historial({ patente: vehiculo.patente, ...query })).body.data.map((o) => o.id);

    expect(await idsDe({ desde: '2026-03-15', hasta: '2026-03-15' })).toEqual([orden.id]);
    expect(await idsDe({ desde: '2026-03-01' })).toEqual([orden.id]);
    expect(await idsDe({ hasta: '2026-03-15' })).toEqual([orden.id]);
    expect(await idsDe({ desde: '2026-03-16' })).toEqual([]);
    expect(await idsDe({ hasta: '2026-03-14' })).toEqual([]);
  });

  it('sin resultados avisa y con filtros inválidos responde 400', async () => {
    const vacio = await historial({ patente: 'ZZ999ZZ' });
    expect(vacio.status).toBe(200);
    expect(vacio.body).toMatchObject({ total: 0, data: [], mensaje: 'No hay órdenes de trabajo en el historial' });

    expect((await historial({ estado: 'En proceso' })).status).toBe(400);
    expect((await historial({ desde: '2026-02-30' })).status).toBe(400);
    expect((await historial({ desde: '2026-03-10', hasta: '2026-03-01' })).status).toBe(400);
  });
});

describe('Reporte de costos (SCRUM-26)', () => {
  const HistorialPrecioRepuesto = require('../../src/models/HistorialPrecioRepuesto');
  const reporte = (query = {}) => request(app).get(`${RUTA}/reporte-costos`).query(query);

  const finalizar = async (id) => {
    await cambiar(id, 'En proceso');
    await cambiar(id, 'Finalizada');
  };

  it('calcula cobrado, costo y ganancia con el costo del repuesto al usarlo', async () => {
    const articulo = await crearRepuesto({ stock_actual: 10, precio_costo_unidad: 100, precio_venta_unidad: 150 });
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });
    const orden = (await generar(presupuesto.id)).body.data;
    await finalizar(orden.id);

    // El costo sube después de usar el repuesto: la OT se sigue valuando a 100.
    await HistorialPrecioRepuesto.create({
      codigo: articulo.codigo, cuit_proveedor: CUIT, costo_anterior: 100, costo_nuevo: 130,
      venta_anterior: 150, venta_nueva: 150, fecha_actualizacion: new Date(Date.now() + 1000)
    });
    await articulo.update({ precio_costo_unidad: 130 });

    const res = await reporte();
    const fila = res.body.data.ordenes.find((o) => o.id === orden.id);

    expect(res.status).toBe(200);
    expect(fila).toMatchObject({
      cobrado_servicios: 1100, cobrado_repuestos: 300, total_cobrado: 1400,
      costo_repuestos: 200, ganancia: 1200, margen_porcentaje: 85.7, repuestos_sin_costo: 0
    });
  });

  it('solo cuenta OT finalizadas y el resumen suma sus filas', async () => {
    const abierta = await crearPresupuesto();
    const cancelada = await crearPresupuesto();
    const finalizada = await crearPresupuesto();
    const ordenAbierta = (await generar(abierta.presupuesto.id)).body.data;
    const ordenCancelada = (await generar(cancelada.presupuesto.id)).body.data;
    const ordenFinalizada = (await generar(finalizada.presupuesto.id)).body.data;
    await cambiar(ordenCancelada.id, 'Cancelada', 'No vino a buscarlo');
    await finalizar(ordenFinalizada.id);

    const { resumen, ordenes } = (await reporte()).body.data;
    const ids = ordenes.map((o) => o.id);

    expect(ids).toContain(ordenFinalizada.id);
    expect(ids).not.toContain(ordenAbierta.id);
    expect(ids).not.toContain(ordenCancelada.id);
    expect(resumen.cantidad_ordenes).toBe(ordenes.length);
    expect(resumen.total_cobrado).toBeCloseTo(ordenes.reduce((acc, o) => acc + o.total_cobrado, 0), 2);
    expect(resumen.ganancia).toBeCloseTo(ordenes.reduce((acc, o) => acc + o.ganancia, 0), 2);
  });

  it('filtra por fecha de cierre y valida el período', async () => {
    const { presupuesto } = await crearPresupuesto();
    const orden = (await generar(presupuesto.id)).body.data;
    await finalizar(orden.id);
    await OrdenTrabajo.update({ fecha_cierre: new Date('2025-08-20T18:00:00') }, { where: { id: orden.id } });

    const idsDe = async (query) => (await reporte(query)).body.data.ordenes.map((o) => o.id);

    expect(await idsDe({ desde: '2025-08-20', hasta: '2025-08-20' })).toEqual([orden.id]);
    expect(await idsDe({ desde: '2025-08-21', hasta: '2025-08-31' })).toEqual([]);
    expect((await reporte({ desde: '2025-08-31', hasta: '2025-08-01' })).status).toBe(400);
  });
});


describe('SCRUM-25: cierre y entrega transaccional', () => {
  const preparar = async (repuestos = []) => {
    const { presupuesto } = await crearPresupuesto({ repuestos });
    const generada = await generar(presupuesto.id);
    expect(generada.status).toBe(201);
    expect((await cambiar(generada.body.data.id, 'En proceso')).status).toBe(200);
    return generada.body.data.id;
  };

  it('cierre simultáneo descuenta una sola vez y entrega con la misma fecha de cierre', async () => {
    const articulo = await crearRepuesto();
    const id = await preparar([{ articulo, cantidad: 3 }]);
    const respuestas = await Promise.all([cambiar(id, 'Finalizada'), cambiar(id, 'Finalizada')]);
    expect(respuestas.map(r => r.status).sort()).toEqual([200, 409]);
    expect(await stockDe(articulo)).toBe(7);
    const orden = await OrdenTrabajo.findByPk(id);
    expect(orden.fecha_entrega.getTime()).toBe(orden.fecha_cierre.getTime());
    expect(await HistorialEstadoOt.count({ where: { orden_trabajo_id: id, estado_nuevo_id: orden.estado_id } })).toBe(1);
    expect((await DetalleOtRepuesto.findOne({ where: { orden_trabajo_id: id } })).stock_descontado).toBe(true);
  });

  it('agrupa originales y adicionales y rechaza un faltante total sin cambios parciales', async () => {
    const articulo = await crearRepuesto({ stock_actual: 5 });
    const otro = await crearRepuesto();
    const id = await preparar([{ articulo, cantidad: 3 }, { articulo: otro, cantidad: 1 }]);
    await DetalleOtRepuesto.create({ orden_trabajo_id: id, codigo_repuesto: articulo.codigo, cuit_proveedor: CUIT, numero_item: 3, descripcion: 'Adicional', cantidad: 3, precio_unitario_historico: 150, subtotal: 450, es_adicional: true, stock_descontado: false });
    const antes = await HistorialEstadoOt.count({ where: { orden_trabajo_id: id } });
    const rechazo = await cambiar(id, 'Finalizada');
    expect(rechazo.status).toBe(409);
    expect(rechazo.body.errores[0]).toContain('se necesitan 6.00');
    expect(await stockDe(articulo)).toBe(5); expect(await stockDe(otro)).toBe(10);
    const orden = await OrdenTrabajo.findByPk(id);
    expect(orden.fecha_cierre).toBeNull(); expect(orden.fecha_entrega).toBeNull();
    expect(await HistorialEstadoOt.count({ where: { orden_trabajo_id: id } })).toBe(antes);
    expect(await DetalleOtRepuesto.count({ where: { orden_trabajo_id: id, stock_descontado: true } })).toBe(0);
  });

  it('una OT mixta consume solo líneas nuevas aunque el histórico ya no tenga stock', async () => {
    const historico = await crearRepuesto({ stock_actual: 3 });
    const nuevo = await crearRepuesto();
    const id = await preparar([{ articulo: historico, cantidad: 3 }, { articulo: nuevo, cantidad: 2 }]);
    await DetalleOtRepuesto.update({ stock_descontado: true }, { where: { orden_trabajo_id: id, codigo_repuesto: historico.codigo } });
    await historico.update({ stock_actual: 0, activo: false });
    expect((await cambiar(id, 'Finalizada')).status).toBe(200);
    expect(await stockDe(historico)).toBe(0); expect(await stockDe(nuevo)).toBe(8);
    const antes = (await OrdenTrabajo.findByPk(id)).fecha_entrega.getTime();
    expect((await cambiar(id, 'Finalizada')).status).toBe(409);
    expect((await OrdenTrabajo.findByPk(id)).fecha_entrega.getTime()).toBe(antes);
    expect(await stockDe(nuevo)).toBe(8);
  });

  it('cierra sin consumir nuevamente una OT exclusivamente histórica', async () => {
    const articulo = await crearRepuesto();
    const id = await preparar([{ articulo, cantidad: 2 }]);
    await DetalleOtRepuesto.update({ stock_descontado: true }, { where: { orden_trabajo_id: id } });
    await articulo.update({ stock_actual: 8 });
    expect((await cambiar(id, 'Finalizada')).status).toBe(200);
    expect(await stockDe(articulo)).toBe(8);
  });

  it.each(['Pendiente', 'En proceso', 'En espera'])('cancelación nueva desde %s no descuenta ni devuelve', async estado => {
    const articulo = await crearRepuesto();
    const { presupuesto } = await crearPresupuesto({ repuestos: [{ articulo, cantidad: 2 }] });
    const id = (await generar(presupuesto.id)).body.data.id;
    if (estado !== 'Pendiente') await cambiar(id, 'En proceso');
    if (estado === 'En espera') await cambiar(id, 'En espera');
    expect((await cambiar(id, 'Cancelada', 'Desistió')).status).toBe(200);
    expect(await stockDe(articulo)).toBe(10);
    const orden = await OrdenTrabajo.findByPk(id);
    expect(orden.stock_devuelto).toBe(false); expect(orden.fecha_entrega).toBeNull();
  });

  it.each(['stock', 'marcador', 'orden', 'historial'])('rollback real ante fallo de %s; el reintento consume una vez', async punto => {
    const articulo = await crearRepuesto();
    const id = await preparar([{ articulo, cantidad: 2 }]);
    const historialAntes = await HistorialEstadoOt.count({ where: { orden_trabajo_id: id } });
    const [modelo, evento] = { stock: [RepuestoInsumo, 'beforeUpdate'], marcador: [DetalleOtRepuesto, 'beforeBulkUpdate'], orden: [OrdenTrabajo, 'beforeUpdate'], historial: [HistorialEstadoOt, 'beforeCreate'] }[punto];
    const hook = () => { throw new Error('Fallo SCRUM-25'); };
    modelo.addHook(evento, 'scrum25-rollback', hook);
    try { expect((await cambiar(id, 'Finalizada')).status).toBe(500); }
    finally { modelo.removeHook(evento, 'scrum25-rollback'); }
    expect(await stockDe(articulo)).toBe(10);
    expect((await DetalleOtRepuesto.findOne({ where: { orden_trabajo_id: id } })).stock_descontado).toBe(false);
    const orden = await OrdenTrabajo.findByPk(id);
    expect(orden.fecha_cierre).toBeNull(); expect(orden.fecha_entrega).toBeNull();
    expect(await HistorialEstadoOt.count({ where: { orden_trabajo_id: id } })).toBe(historialAntes);
    expect((await cambiar(id, 'Finalizada')).status).toBe(200);
    expect(await stockDe(articulo)).toBe(8);
  });

  it('respuesta perdida después del COMMIT se recupera consultando, sin otro descuento', async () => {
    const articulo = await crearRepuesto(); const id = await preparar([{ articulo, cantidad: 2 }]);
    OrdenTrabajo.addHook('afterFind', 'scrum25-respuesta', (_orden, opciones) => { if (opciones.include?.length) throw new Error('Respuesta perdida'); });
    try { expect((await cambiar(id, 'Finalizada')).status).toBe(500); }
    finally { OrdenTrabajo.removeHook('afterFind', 'scrum25-respuesta'); }
    expect(await stockDe(articulo)).toBe(8);
    const detalle = await request(app).get(RUTA + '/' + id);
    expect(detalle.body.data.fecha_entrega).toBeTruthy();
    expect((await cambiar(id, 'Finalizada')).status).toBe(409);
    expect(await stockDe(articulo)).toBe(8);
  });

  it('un ingreso concurrente y el cierre conservan ambos cambios de stock', async () => {
    const articulo = await crearRepuesto(); const id = await preparar([{ articulo, cantidad: 3 }]);
    const sql = require('fs').readFileSync(require('path').resolve(__dirname, '../../migrations/20261026_scrum50.sql'), 'utf8');
    await sequelize.query(sql); // Solo en la base descartable autorizada de esta suite.
    const { registrarIngresoStock } = require('../../src/services/ingresoStockService');
    const [cierre] = await Promise.all([
      cambiar(id, 'Finalizada'),
      registrarIngresoStock({ codigo: articulo.codigo, cuit_proveedor: CUIT }, { confirmado: true, solicitud_id: require('crypto').randomUUID(), cantidad: 5 })
    ]);
    expect(cierre.status).toBe(200); expect(await stockDe(articulo)).toBe(12);
  });
});
