// SCRUM-158: envío de presupuestos y aviso de "listo para retirar" por correo electrónico.
jest.mock('../../src/models', () => ({
  sequelize: { transaction: jest.fn() },
  Presupuesto: { findByPk: jest.fn() },
  Cliente: {}, Vehiculo: {}, Estado: { findByPk: jest.fn(), obtenerPorNombre: jest.fn() },
  DetalleServicio: {}, DetalleRepuestoInsumo: {}, RepuestoInsumo: { findAll: jest.fn() }, Servicio: {},
  OrdenTrabajo: { findByPk: jest.fn() }, DetalleOtServicio: {}, DetalleOtRepuesto: { findAll: jest.fn(), count: jest.fn(), update: jest.fn() },
  HistorialEstadoOt: { create: jest.fn() },
  EnvioCorreo: { create: jest.fn(), findAll: jest.fn() }
}));
jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), reservadoDe: () => 0n, disponibleDe: () => 0n }));

const models = require('../../src/models');
const { enviarCorreo } = require('../../src/services/correoService');
const { correoPresupuesto, correoListoParaRetirar } = require('../../src/utils/plantillasCorreo');
const notificaciones = require('../../src/services/notificacionesService');
const { actualizarEstado, reenviarAvisoRetiro } = require('../../src/services/ordenTrabajoService');
const { TRANSICIONES_ORDEN_TRABAJO, ESTADOS_ABIERTOS_ORDEN_TRABAJO } = require('../../src/constants/ordenTrabajoConstants');

const presupuesto = (extra = {}) => ({
  id: 12, motivo: 'Ruido al frenar', diagnostico: 'Pastillas gastadas', fecha_vigencia: '2026-12-10T12:00:00',
  estado: { nombre: 'Pendiente' },
  cliente: { nombre: 'Ana', apellido: 'Paz', email: 'ana@correo.com' },
  vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' },
  detalleServicios: [{ nombre: 'Cambio de pastillas', cantidad: '1.00', subtotal: '30000.00' }],
  detalleRepuestos: [{ descripcion: 'Pastillas Fras-le <PD580>', cantidad: '1.00', subtotal: '53200.00' }],
  ...extra
});
const orden = (extra = {}) => ({
  id: 94, estado: 'Lista para retirar',
  cliente: { nombre: 'Agustín', email: 'agustin@correo.com' },
  vehiculo: { patente: 'AC181YC', marca: 'Peugeot', modelo: '308' },
  servicios: [{ nombre: 'Service completo' }], totales: { total: 173000 },
  ...extra
});

beforeEach(() => jest.resetAllMocks());

describe('contenido de los correos', () => {
  it('el presupuesto lista cada línea, el total y la vigencia, escapando el HTML', () => {
    const { asunto, html, texto } = correoPresupuesto({ ...presupuesto(), totales: { total: 83200 } });
    expect(asunto).toBe('Presupuesto #12 - Fiat Cronos (AB123CD) - Taller El Palomo');
    expect(html).toContain('Cambio de pastillas');
    expect(html).toContain('Pastillas Fras-le &lt;PD580&gt;');
    expect(html).not.toContain('<PD580>');
    expect(texto).toMatch(/TOTAL: \$\s?83\.200,00/);
    expect(texto).toContain('válido hasta el 10/12/2026');
  });

  it('el aviso de retiro nombra el vehículo, los trabajos y el total', () => {
    const { asunto, texto } = correoListoParaRetirar(orden());
    expect(asunto).toBe('Tu Peugeot 308 (AC181YC) está listo para retirar - Taller El Palomo');
    expect(texto).toContain('ya podés pasar a retirarlo');
    expect(texto).toContain('- Service completo');
    expect(texto).toMatch(/Total a abonar: \$\s?173\.000,00/);
  });
});

describe('envío', () => {
  it('en los tests arma el correo sin enviarlo a nadie', async () => {
    expect(await enviarCorreo({ para: 'ana@correo.com', asunto: 'x', texto: 'y' }))
      .toEqual({ enviado: true, destinatario: 'ana@correo.com', modo: 'test' });
  });

  it('si el cliente no tiene email no lo intenta y lo informa', async () => {
    expect(await enviarCorreo({ para: null, asunto: 'x', texto: 'y' }))
      .toMatchObject({ enviado: false, motivo: 'El cliente no tiene un email registrado' });
  });

  it('describe el resultado para el mensaje de la pantalla', () => {
    expect(notificaciones.describirEnvio({ enviado: true, destinatario: 'a@b.com', modo: 'prueba' }, 'El presupuesto'))
      .toBe('El presupuesto se envió por correo a a@b.com (modo prueba)');
    expect(notificaciones.describirEnvio({ enviado: false, motivo: 'Sin email' }, 'El presupuesto'))
      .toBe('El presupuesto no se envió por correo: Sin email');
  });
});

describe('reenviar un presupuesto', () => {
  const cargar = (datos) => models.Presupuesto.findByPk.mockResolvedValue(datos && { toJSON: () => datos });

  it('envía un presupuesto pendiente al email del cliente', async () => {
    cargar(presupuesto());
    expect(await notificaciones.enviarPresupuesto(12)).toMatchObject({ enviado: true, destinatario: 'ana@correo.com' });
  });

  it.each([
    ['inexistente', null, 404],
    ['sin emitir (ingreso sin presupuestar)', presupuesto({ fecha_vigencia: null, detalleServicios: [], detalleRepuestos: [] }), 409],
    ['vencido', presupuesto({ estado: { nombre: 'Vencido' } }), 409],
    ['rechazado', presupuesto({ estado: { nombre: 'Rechazado' } }), 409]
  ])('rechaza un presupuesto %s', async (_caso, datos, codigo) => {
    cargar(datos);
    await expect(notificaciones.enviarPresupuesto(12)).rejects.toMatchObject({ statusCode: codigo });
  });
});

describe('OT lista para retirar', () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const detalleOt = (estado, cliente = { nombre: 'Agustín', email: 'agustin@correo.com' }) => ({
    toJSON: () => ({ id: 94, estado: { nombre: estado }, presupuesto: {}, cliente, vehiculo: { patente: 'AC181YC' }, servicios: [], repuestos: [], historial: [] })
  });

  it('es un estado abierto al que se llega desde En proceso y que termina en Finalizada', () => {
    expect(TRANSICIONES_ORDEN_TRABAJO['En proceso']).toContain('Lista para retirar');
    expect(TRANSICIONES_ORDEN_TRABAJO['Lista para retirar']).toEqual(['Finalizada', 'En proceso']);
    expect(ESTADOS_ABIERTOS_ORDEN_TRABAJO).toContain('Lista para retirar');
  });

  it('al pasar a Lista para retirar avisa al cliente por correo', async () => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    const fila = { id: 94, estado_id: 2, update: jest.fn() };
    models.OrdenTrabajo.findByPk.mockImplementation(async (_id, opciones) => (opciones?.lock ? fila : detalleOt('Lista para retirar')));
    models.Estado.findByPk.mockResolvedValue({ id: 2, nombre: 'En proceso' });
    models.Estado.obtenerPorNombre.mockResolvedValue({ id: 6, nombre: 'Lista para retirar' });

    const resultado = await actualizarEstado(94, { estado: 'Lista para retirar' });
    expect(resultado.correo).toMatchObject({ enviado: true, destinatario: 'agustin@correo.com' });
    // No se cierra ni se descuenta stock: el vehículo sigue en el taller.
    expect(fila.update.mock.calls[0][0]).not.toHaveProperty('fecha_cierre');
    expect(models.DetalleOtRepuesto.update).not.toHaveBeenCalled();
  });

  it('un cliente sin email no impide el cambio de estado', async () => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    const fila = { id: 94, estado_id: 2, update: jest.fn() };
    models.OrdenTrabajo.findByPk.mockImplementation(async (_id, opciones) => (opciones?.lock ? fila : detalleOt('Lista para retirar', { nombre: 'Sin', email: null })));
    models.Estado.findByPk.mockResolvedValue({ id: 2, nombre: 'En proceso' });
    models.Estado.obtenerPorNombre.mockResolvedValue({ id: 6, nombre: 'Lista para retirar' });

    const resultado = await actualizarEstado(94, { estado: 'Lista para retirar' });
    expect(fila.update).toHaveBeenCalled();
    expect(resultado.correo).toMatchObject({ enviado: false });
  });

  it('el aviso solo se reenvía si la OT está Lista para retirar', async () => {
    models.OrdenTrabajo.findByPk.mockResolvedValue(detalleOt('Lista para retirar'));
    expect((await reenviarAvisoRetiro(94)).correo.enviado).toBe(true);
    models.OrdenTrabajo.findByPk.mockResolvedValue(detalleOt('En proceso'));
    await expect(reenviarAvisoRetiro(94)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('otros cambios de estado no envían correo', async () => {
    models.sequelize.transaction.mockImplementation((callback) => callback(transaction));
    const fila = { id: 94, estado_id: 2, update: jest.fn() };
    models.OrdenTrabajo.findByPk.mockImplementation(async (_id, opciones) => (opciones?.lock ? fila : detalleOt('En espera')));
    models.Estado.findByPk.mockResolvedValue({ id: 2, nombre: 'En proceso' });
    models.Estado.obtenerPorNombre.mockResolvedValue({ id: 3, nombre: 'En espera' });
    expect((await actualizarEstado(94, { estado: 'En espera' })).correo).toBeUndefined();
  });
});


describe('logo en los correos', () => {
  it('el HTML muestra el logo de GIA adjunto dentro del correo', () => {
    const { html } = correoPresupuesto({ ...presupuesto(), totales: { total: 1 } });
    expect(html).toContain('src="cid:logo-gia"');
    expect(html).toContain('alt="GIA - Gestión Integral Automotriz"');
  });

  it('el envío adjunta la imagen del logo', async () => {
    const nodemailer = require('nodemailer');
    const enviados = [];
    const original = nodemailer.createTransport;
    nodemailer.createTransport = (opciones) => {
      const t = original(opciones);
      const sendMail = t.sendMail.bind(t);
      t.sendMail = (mail) => { enviados.push({ ...mail, attachments: mail.attachments.map((a) => ({ ...a })) }); return sendMail(mail); };
      return t;
    };
    try {
      const { html } = correoListoParaRetirar(orden());
      expect((await enviarCorreo({ para: 'a@b.com', asunto: 'x', html, texto: 'y' })).enviado).toBe(true);
      expect(enviados[0].attachments).toEqual([expect.objectContaining({ cid: 'logo-gia', contentType: 'image/png' })]);
      expect(require('fs').existsSync(enviados[0].attachments[0].path)).toBe(true);
    } finally {
      nodemailer.createTransport = original;
    }
  });
});

describe('registro de envíos', () => {
  const cargar = (datos) => models.Presupuesto.findByPk.mockResolvedValue({ toJSON: () => datos });

  it('cada envío exitoso queda registrado con destinatario, modo y fecha', async () => {
    cargar(presupuesto());
    const fecha = new Date('2026-12-02T15:30:00Z');
    models.EnvioCorreo.create.mockResolvedValue({ fecha });
    const correo = await notificaciones.enviarPresupuesto(12);
    expect(models.EnvioCorreo.create).toHaveBeenCalledWith({ tipo: 'presupuesto', referencia_id: 12, destinatario: 'ana@correo.com', modo: 'test' });
    expect(correo).toMatchObject({ enviado: true, fecha });
  });

  it('un envío fallido (cliente sin email) no se registra', async () => {
    cargar(presupuesto({ cliente: { nombre: 'Ana', email: null } }));
    expect((await notificaciones.enviarPresupuesto(12)).enviado).toBe(false);
    expect(models.EnvioCorreo.create).not.toHaveBeenCalled();
  });

  it('si no se puede registrar, el envío igual se informa como hecho', async () => {
    cargar(presupuesto());
    models.EnvioCorreo.create.mockRejectedValue(new Error('sin tabla'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await notificaciones.enviarPresupuesto(12)).enviado).toBe(true);
  });

  it('resume el último envío y la cantidad por presupuesto', async () => {
    models.EnvioCorreo.findAll.mockResolvedValue([
      { referencia_id: 12, fecha: 'f3', destinatario: 'nuevo@correo.com', modo: 'real' },
      { referencia_id: 12, fecha: 'f1', destinatario: 'viejo@correo.com', modo: 'prueba' },
      { referencia_id: 15, fecha: 'f2', destinatario: 'otro@correo.com', modo: 'real' }
    ]);
    const envios = await notificaciones.enviosPorReferencia('presupuesto', [12, 15, 20]);
    expect(envios.get(12)).toEqual({ fecha: 'f3', destinatario: 'nuevo@correo.com', modo: 'real', cantidad: 2 });
    expect(envios.get(15).cantidad).toBe(1);
    expect(envios.has(20)).toBe(false);
    expect(models.EnvioCorreo.findAll).toHaveBeenCalledWith(expect.objectContaining({ where: { tipo: 'presupuesto', referencia_id: [12, 15, 20] } }));
  });
});
