import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OrdenesTrabajo from './OrdenesTrabajo';
import { ordenTrabajoService as servicio } from '../services/ordenTrabajoService';

vi.mock('../services/ordenTrabajoService', () => ({
  ordenTrabajoService: {
    listar: vi.fn(),
    listarPorGenerar: vi.fn(),
    listarHistorial: vi.fn(),
    reporteCostos: vi.fn(),
    obtener: vi.fn(),
    generar: vi.fn(),
    actualizarEstado: vi.fn(),
    reenviarAvisoRetiro: vi.fn(),
  },
}));

const VEHICULO = { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' };
const CLIENTE = { apellido: 'Paz', nombre: 'Ana', documento: '35123456', telefono: '351' };

const FILA = { id: 7, estado: 'Pendiente', motivo: 'Ruido', fecha_generacion: '2026-11-01T10:00:00Z', total: 1550, vehiculo: VEHICULO, cliente: CLIENTE };

const detalle = (extra = {}) => ({
  ...FILA,
  presupuesto_id: 3,
  presupuesto: { motivo: 'Ruido al frenar', diagnostico: 'Pastillas gastadas', kilometraje: 85000, nivel_combustible: '1/2', estado_visual: 'Sin daños' },
  servicios: [{ id: 1, nombre: 'Cambio de pastillas', cantidad: 1, subtotal: 1100 }],
  repuestos: [{ id: 1, codigo_repuesto: 'R1', descripcion: 'Pastilla', cantidad: 3, subtotal: 450, stock_descontado: false }],
  totales: { total: 1550 },
  historial: [{ id: 1, estado_anterior: null, estado_nuevo: 'Pendiente', fecha_hora: '2026-11-01T10:00:00Z', observacion: 'Generada desde el presupuesto #3' }],
  transiciones: ['En proceso', 'Cancelada'],
  stock_devuelto: false,
  ...extra,
});

const APROBADO = {
  id: 3,
  fecha_hora_inicio: '2026-11-01T10:00:00Z',
  total: 1550,
  vehiculo: VEHICULO,
  cliente: CLIENTE,
  servicios: [{ id: 1, nombre: 'Cambio de pastillas', cantidad: 1 }],
  repuestos: [{ id: 1, codigo: 'R1', descripcion: 'Pastilla', cantidad: 3, stock_actual: 10, alcanza: true }],
};

const abrirDetalle = async (usuario) => {
  await usuario.click(await screen.findByRole('button', { name: /ver y actualizar/i }));
  return screen.findByRole('dialog', { name: /orden de trabajo #7/i });
};

describe('SCRUM-25: cerrar y entregar', () => {
  const enProceso = () => detalle({ estado: 'En proceso', transiciones: ['En espera', 'Finalizada', 'Cancelada'] });
  const entregada = () => detalle({ estado: 'Finalizada', transiciones: [], fecha_cierre: '2026-11-11T15:00:00Z', fecha_entrega: '2026-11-11T15:00:00Z', repuestos: [{ id: 1, codigo_repuesto: 'R1', cantidad: 3, subtotal: 450, stock_descontado: true }] });
  const confirmar = async (usuario) => {
    await usuario.click(screen.getByRole('button', { name: 'Cerrar y entregar' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('los repuestos reservados se descuentan del stock');
    await usuario.click(screen.getByRole('button', { name: 'Sí, cerrar y entregar' }));
  };

  it('confirma cierre conjunto, muestra entrega y refresca listado e historial', async () => {
    servicio.obtener.mockResolvedValue({ data: enProceso() });
    servicio.actualizarEstado.mockResolvedValue({ mensaje: 'La OT #7 se cerró y entregó', data: entregada() });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await confirmar(usuario);
    expect(servicio.actualizarEstado).toHaveBeenCalledWith(7, 'Finalizada', '');
    expect(await screen.findByText('Entrega')).toBeInTheDocument();
    expect(screen.getByText(new Date('2026-11-11T15:00:00Z').toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }))).toBeInTheDocument();
    expect(servicio.listar).toHaveBeenCalledTimes(2);
    expect(servicio.listarHistorial).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Cerrar y entregar' })).not.toBeInTheDocument();
  });

  it('volver desde la confirmación no envía una actualización', async () => {
    servicio.obtener.mockResolvedValue({ data: enProceso() });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Cerrar y entregar' }));
    await usuario.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Volver' }));
    expect(servicio.actualizarEstado).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('recupera el cierre persistido tras perder la respuesta sin reenviar el PUT', async () => {
    servicio.obtener.mockResolvedValueOnce({ data: enProceso() }).mockResolvedValueOnce({ data: entregada() });
    servicio.actualizarEstado.mockRejectedValue(new Error('timeout'));
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await confirmar(usuario);
    expect(await screen.findByText(/Se recuperó el resultado confirmado/)).toBeInTheDocument();
    expect(screen.getByText('Entrega')).toBeInTheDocument();
    expect(servicio.actualizarEstado).toHaveBeenCalledTimes(1);
    expect(servicio.obtener).toHaveBeenCalledTimes(2);
    expect(servicio.listarHistorial).toHaveBeenCalledTimes(1);
  });

  it('muestra el faltante si la consulta confirma que la OT sigue abierta', async () => {
    servicio.obtener.mockResolvedValue({ data: enProceso() });
    servicio.actualizarEstado.mockRejectedValue({ response: { status: 409, data: { mensaje: 'No hay stock suficiente', errores: ['R1: se necesitan 3 y hay 1'] } } });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await confirmar(usuario);
    expect(await screen.findByRole('alert')).toHaveTextContent('se necesitan 3 y hay 1');
    expect(servicio.obtener).toHaveBeenCalledTimes(2);
    expect(servicio.listarHistorial).not.toHaveBeenCalled();
  });

  it('un resultado incierto no se informa como cierre fallido ni se reenvía', async () => {
    servicio.obtener.mockResolvedValueOnce({ data: enProceso() }).mockRejectedValueOnce(new Error('sin red'));
    servicio.actualizarEstado.mockRejectedValue(new Error('timeout'));
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await confirmar(usuario);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo confirmar el resultado');
    expect(servicio.actualizarEstado).toHaveBeenCalledTimes(1);
  });

  it('no presume entrega de una OT histórica finalizada sin fecha', async () => {
    servicio.obtener.mockResolvedValue({ data: detalle({ estado: 'Finalizada', transiciones: [], fecha_entrega: null }) });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); const dialogo = await abrirDetalle(usuario);
    expect(within(dialogo).queryByText('Entrega')).not.toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: 'Cerrar y entregar' })).not.toBeInTheDocument();
  });
});

beforeEach(() => {
  vi.resetAllMocks();
  servicio.listar.mockResolvedValue({ data: [FILA] });
  servicio.listarPorGenerar.mockResolvedValue({ data: [APROBADO] });
  servicio.listarHistorial.mockResolvedValue({ data: [] });
  servicio.obtener.mockResolvedValue({ data: detalle() });
});

describe('Órdenes de trabajo', () => {
  describe('Generar OT (SCRUM-21)', () => {
    const irAGenerar = async (usuario) => {
      render(<OrdenesTrabajo />);
      await usuario.click(screen.getByRole('button', { name: 'Generar OT' }));
      return screen.findByText('Cambio de pastillas × 1');
    };

    it('genera la OT con observaciones sin anunciar consumo y vuelve a las órdenes', async () => {
      const usuario = userEvent.setup();
      servicio.generar.mockResolvedValue({ mensaje: 'Orden de trabajo #7 generada', advertencias: [], data: detalle() });
      await irAGenerar(usuario);

      await usuario.click(within(screen.getByRole('table')).getByRole('button', { name: /generar ot/i }));
      const dialogo = screen.getByRole('alertdialog');
      expect(dialogo).toHaveTextContent('se descontarán del stock al cerrarla y entregarla');
      expect(within(dialogo).getByText(/Pastilla: 3 \(disponibles 10\)/)).toBeInTheDocument();
      await usuario.type(within(dialogo).getByLabelText('Observaciones'), 'Entregar el viernes');
      await usuario.click(within(dialogo).getByRole('button', { name: /sí, generar ot/i }));

      expect(servicio.generar).toHaveBeenCalledWith(3, 'Entregar el viernes');
      expect(await screen.findByText(/Orden de trabajo #7 generada/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /ver y actualizar/i })).toBeInTheDocument();
    });

    it('no deja generar si falta stock y lo señala', async () => {
      const usuario = userEvent.setup();
      servicio.listarPorGenerar.mockResolvedValue({
        data: [{ ...APROBADO, repuestos: [{ ...APROBADO.repuestos[0], stock_actual: 1, alcanza: false }] }],
      });
      await irAGenerar(usuario);

      expect(screen.getByText(/\(disponibles 1\)/)).toBeInTheDocument();
      expect(screen.getByText('Falta stock')).toBeInTheDocument();
      expect(within(screen.getByRole('table')).getByRole('button', { name: /generar ot/i })).toBeDisabled();
    });

    it('muestra el detalle del rechazo del servidor y recarga la lista', async () => {
      const usuario = userEvent.setup();
      servicio.generar.mockRejectedValue({
        response: { data: { mensaje: 'No se puede generar la OT: no hay stock suficiente', errores: ['R1 (Pastilla): se necesitan 3 y hay 1'] } },
      });
      await irAGenerar(usuario);

      await usuario.click(within(screen.getByRole('table')).getByRole('button', { name: /generar ot/i }));
      await usuario.click(screen.getByRole('button', { name: /sí, generar ot/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('se necesitan 3 y hay 1');
      expect(servicio.listarPorGenerar).toHaveBeenCalledTimes(2);
    });
  });

  describe('Actualizar estado (SCRUM-22)', () => {
    it('muestra todo lo asociado a la OT y solo las transiciones permitidas', async () => {
      const usuario = userEvent.setup();
      render(<OrdenesTrabajo />);
      const dialogo = await abrirDetalle(usuario);

      for (const texto of ['Ruido al frenar', 'Pastillas gastadas', '85.000 km', 'Cambio de pastillas', 'R1 · Pastilla', 'Generada desde el presupuesto #3']) {
        expect(within(dialogo).getByText(texto)).toBeInTheDocument();
      }
      expect(within(dialogo).getByRole('button', { name: 'Iniciar trabajo' })).toBeInTheDocument();
      expect(within(dialogo).getByRole('button', { name: 'Cancelar OT' })).toBeInTheDocument();
      expect(within(dialogo).queryByRole('button', { name: 'Cerrar y entregar' })).not.toBeInTheDocument();
    });

    it('actualiza el estado y refresca detalle y lista', async () => {
      const usuario = userEvent.setup();
      servicio.actualizarEstado.mockResolvedValue({
        mensaje: 'La OT #7 pasó a estado En proceso',
        data: detalle({ estado: 'En proceso', transiciones: ['En espera', 'Finalizada', 'Cancelada'] }),
      });
      render(<OrdenesTrabajo />);
      const dialogo = await abrirDetalle(usuario);

      await usuario.click(within(dialogo).getByRole('button', { name: 'Iniciar trabajo' }));
      await usuario.type(screen.getByLabelText('Observación'), 'Arranca Juan');
      await usuario.click(screen.getByRole('button', { name: /sí, iniciar trabajo/i }));

      expect(servicio.actualizarEstado).toHaveBeenCalledWith(7, 'En proceso', 'Arranca Juan');
      expect(await within(dialogo).findByRole('button', { name: 'Cerrar y entregar' })).toBeInTheDocument();
      expect(servicio.listar).toHaveBeenCalledTimes(2);
    });

    it('exige motivo para cancelar y no devuelve stock pendiente', async () => {
      const usuario = userEvent.setup();
      servicio.actualizarEstado.mockResolvedValue({ mensaje: 'Cancelada', data: detalle({ estado: 'Cancelada', transiciones: [] }) });
      render(<OrdenesTrabajo />);
      const dialogo = await abrirDetalle(usuario);

      await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar OT' }));
      expect(screen.getByText('Se libera la reserva de repuestos: vuelven a estar disponibles para otras OT.')).toBeInTheDocument();

      await usuario.click(screen.getByRole('button', { name: /sí, cancelar ot/i }));
      expect(screen.getByRole('alert')).toHaveTextContent('Indicá el motivo');
      expect(servicio.actualizarEstado).not.toHaveBeenCalled();

      await usuario.type(screen.getByLabelText(/motivo de la cancelación/i), 'Desistió');
      await usuario.click(screen.getByRole('button', { name: /sí, cancelar ot/i }));
      expect(servicio.actualizarEstado).toHaveBeenCalledWith(7, 'Cancelada', 'Desistió');
    });

    it('avisa que el stock histórico no vuelve si el trabajo ya empezó', async () => {
      const usuario = userEvent.setup();
      servicio.obtener.mockResolvedValue({ data: detalle({ estado: 'En proceso', transiciones: ['En espera', 'Finalizada', 'Cancelada'], repuestos: [{ id: 1, codigo_repuesto: 'R1', cantidad: 3, subtotal: 450, stock_descontado: true }] }) });
      render(<OrdenesTrabajo />);
      const dialogo = await abrirDetalle(usuario);

      await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar OT' }));

      expect(screen.getByText(/previamente descontados no se devuelven automáticamente/)).toBeInTheDocument();
    });

    it('una OT cerrada no ofrece acciones', async () => {
      const usuario = userEvent.setup();
      servicio.obtener.mockResolvedValue({ data: detalle({ estado: 'Finalizada', transiciones: [] }) });
      render(<OrdenesTrabajo />);
      const dialogo = await abrirDetalle(usuario);

      expect(within(dialogo).queryByRole('button', { name: /trabajo|finalizar|cancelar/i })).not.toBeInTheDocument();
    });
  });

  describe('Consulta', () => {
    it('muestra las abiertas por defecto y filtra por estado y patente', async () => {
      const usuario = userEvent.setup();
      render(<OrdenesTrabajo />);

      await screen.findByRole('button', { name: /ver y actualizar/i });
      expect(servicio.listar).toHaveBeenCalledWith(expect.objectContaining({ abiertas: true, estado: '' }));

      await usuario.selectOptions(screen.getByLabelText('Estado'), 'Finalizada');
      await usuario.type(screen.getByLabelText('Patente'), 'AB123CD');
      await usuario.click(screen.getByRole('button', { name: /buscar/i }));

      expect(servicio.listar).toHaveBeenLastCalledWith(expect.objectContaining({ abiertas: false, estado: 'Finalizada', patente: 'AB123CD' }));
    });

    it('ofrece primero Todas y después Abiertas en el filtro de estado', async () => {
      render(<OrdenesTrabajo />);
      await screen.findByRole('button', { name: /ver y actualizar/i });

      const opciones = within(screen.getByLabelText('Estado')).getAllByRole('option').map((o) => o.textContent);

      expect(opciones).toEqual(['Todas', 'Abiertas', 'Pendiente', 'En proceso', 'En espera', 'Lista para retirar', 'Finalizada', 'Cancelada']);
    });

    it.each(['Finalizada', 'Cancelada'])('una OT %s solo se puede ver', async (estado) => {
      servicio.listar.mockResolvedValue({ data: [{ ...FILA, estado }] });
      render(<OrdenesTrabajo />);

      expect(await screen.findByRole('button', { name: 'Ver' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /ver y actualizar/i })).not.toBeInTheDocument();
    });

    it.each(['Pendiente', 'En proceso', 'En espera'])('una OT %s se puede ver y actualizar', async (estado) => {
      servicio.listar.mockResolvedValue({ data: [{ ...FILA, estado }] });
      render(<OrdenesTrabajo />);

      expect(await screen.findByRole('button', { name: 'Ver y actualizar' })).toBeInTheDocument();
    });

    it('abre directo la OT pedida desde otro módulo, aunque esté cerrada', async () => {
      servicio.obtener.mockResolvedValue({ data: detalle({ estado: 'Finalizada', transiciones: [] }) });
      render(<OrdenesTrabajo inicial={{ tab: 'ordenes', otId: 7 }} />);

      expect(await screen.findByRole('dialog', { name: /orden de trabajo #7/i })).toBeInTheDocument();
      expect(servicio.obtener).toHaveBeenCalledWith(7);
      expect(servicio.listar).toHaveBeenCalledWith(expect.objectContaining({ abiertas: false, estado: '' }));
    });

    it('llega a Generar OT filtrada por patente al aprobar un presupuesto', async () => {
      render(<OrdenesTrabajo inicial={{ tab: 'por-generar', patente: 'AB123CD', mensaje: 'Presupuesto #3 aprobado' }} />);

      expect(await screen.findByText('Presupuesto #3 aprobado')).toBeInTheDocument();
      expect(servicio.listarPorGenerar).toHaveBeenCalledWith({ patente: 'AB123CD', documento: '' });
    });

    it('informa si el servidor no responde', async () => {
      servicio.listar.mockRejectedValue(new Error('Network Error'));
      render(<OrdenesTrabajo />);

      expect(await screen.findByRole('alert')).toHaveTextContent('Error al consultar las órdenes de trabajo');
    });
  });

  describe('Historial (SCRUM-26)', () => {
    const CERRADA = { ...FILA, id: 9, estado: 'Finalizada', fecha_cierre: '2026-11-05T15:00:00Z' };

    const irAHistorial = async (usuario) => {
      render(<OrdenesTrabajo />);
      await screen.findByRole('button', { name: /ver y actualizar/i });
      await usuario.click(screen.getByRole('button', { name: 'Historial' }));
      return screen.findByRole('button', { name: 'Ver' });
    };

    beforeEach(() => {
      servicio.listarHistorial.mockResolvedValue({ data: [CERRADA] });
    });

    it('lista las OT cerradas con su fecha de cierre y solo permite verlas', async () => {
      const usuario = userEvent.setup();
      await irAHistorial(usuario);

      expect(servicio.listarHistorial).toHaveBeenCalledWith({ estado: '', patente: '', documento: '', desde: '', hasta: '' });
      const fila = within(screen.getByRole('table')).getAllByRole('row')[1];
      expect(within(fila).getByText('#9')).toBeInTheDocument();
      expect(within(fila).getByText('Finalizada')).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Cierre' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /ver y actualizar/i })).not.toBeInTheDocument();
    });

    it('el filtro de estado solo ofrece estados finales', async () => {
      const usuario = userEvent.setup();
      await irAHistorial(usuario);

      const opciones = within(screen.getByLabelText('Estado')).getAllByRole('option').map((o) => o.textContent);

      expect(opciones).toEqual(['Todas', 'Finalizada', 'Cancelada']);
    });

    it('filtra por estado, patente y rango de fechas de cierre', async () => {
      const usuario = userEvent.setup();
      await irAHistorial(usuario);

      await usuario.selectOptions(screen.getByLabelText('Estado'), 'Cancelada');
      await usuario.type(screen.getByLabelText('Patente'), 'AB123CD');
      await usuario.type(screen.getByLabelText('Cerradas desde'), '2026-11-01');
      await usuario.type(screen.getByLabelText('Cerradas hasta'), '2026-11-30');
      await usuario.click(screen.getByRole('button', { name: /buscar/i }));

      expect(servicio.listarHistorial).toHaveBeenLastCalledWith({
        estado: 'Cancelada', patente: 'AB123CD', documento: '', desde: '2026-11-01', hasta: '2026-11-30',
      });
    });

    it('no consulta si "desde" es posterior a "hasta"', async () => {
      const usuario = userEvent.setup();
      await irAHistorial(usuario);
      const llamadas = servicio.listarHistorial.mock.calls.length;

      await usuario.type(screen.getByLabelText('Cerradas desde'), '2026-11-30');
      await usuario.type(screen.getByLabelText('Cerradas hasta'), '2026-11-01');
      await usuario.click(screen.getByRole('button', { name: /buscar/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('no puede ser posterior');
      expect(servicio.listarHistorial).toHaveBeenCalledTimes(llamadas);
    });

    it('abre el detalle de una OT cerrada sin acciones de estado', async () => {
      const usuario = userEvent.setup();
      servicio.obtener.mockResolvedValue({ data: detalle({ id: 9, estado: 'Finalizada', transiciones: [] }) });
      await irAHistorial(usuario);

      await usuario.click(screen.getByRole('button', { name: 'Ver' }));
      const dialogo = await screen.findByRole('dialog', { name: /orden de trabajo #9/i });

      expect(servicio.obtener).toHaveBeenCalledWith(9);
      expect(within(dialogo).queryByRole('button', { name: /trabajo|finalizar|cancelar/i })).not.toBeInTheDocument();
    });

    it('avisa si no hay OT cerradas', async () => {
      const usuario = userEvent.setup();
      servicio.listarHistorial.mockResolvedValue({ data: [] });
      render(<OrdenesTrabajo />);
      await screen.findByRole('button', { name: /ver y actualizar/i });

      await usuario.click(screen.getByRole('button', { name: 'Historial' }));

      expect(await screen.findByText('No hay órdenes de trabajo cerradas para mostrar.')).toBeInTheDocument();
    });

    it('muestra el error del servidor', async () => {
      servicio.listarHistorial.mockRejectedValue({ response: { data: { mensaje: 'Filtros inválidos para el historial', errores: ['La fecha "desde" debe tener el formato AAAA-MM-DD'] } } });
      render(<OrdenesTrabajo inicial={{ tab: 'historial' }} />);

      expect(await screen.findByRole('alert')).toHaveTextContent('Filtros inválidos para el historial: La fecha "desde"');
      expect(servicio.listar).not.toHaveBeenCalled();
    });
  });

  describe('Reporte de costos (SCRUM-26)', () => {
    it('ya no es una pestaña de Órdenes: vive en su propia sección del menú', async () => {
      render(<OrdenesTrabajo />);
      await screen.findByRole('button', { name: /ver y actualizar/i });

      expect(screen.queryByRole('button', { name: 'Reporte de costos' })).not.toBeInTheDocument();
      expect(servicio.reporteCostos).not.toHaveBeenCalled();
    });
  });
});

describe('SCRUM-158: lista para retirar y aviso al cliente', () => {
  const CON_EMAIL = { ...CLIENTE, email: 'ana@correo.com' };
  const enProceso = () => detalle({ estado: 'En proceso', cliente: CON_EMAIL, transiciones: ['En espera', 'Lista para retirar', 'Finalizada', 'Cancelada'] });
  const lista = () => detalle({ estado: 'Lista para retirar', cliente: CON_EMAIL, transiciones: ['Finalizada', 'En proceso'] });

  it('al marcarla lista avisa a quién se le envía el correo y muestra el resultado con la vista previa', async () => {
    servicio.obtener.mockResolvedValue({ data: enProceso() });
    servicio.actualizarEstado.mockResolvedValue({
      mensaje: 'La OT #7 pasó a estado Lista para retirar. El aviso de retiro se envió por correo a ana@correo.com (modo prueba)',
      data: lista(),
      correo: { enviado: true, destinatario: 'ana@correo.com', modo: 'prueba', vista_previa: 'https://ethereal.email/message/abc' },
    });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Lista para retirar' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Se le avisará por correo a ana@correo.com');
    await usuario.click(screen.getByRole('button', { name: 'Sí, lista para retirar' }));
    expect(servicio.actualizarEstado).toHaveBeenCalledWith(7, 'Lista para retirar', '');
    expect(await screen.findByText(/se envió por correo a ana@correo.com/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el correo enviado (modo prueba)' })).toHaveAttribute('href', 'https://ethereal.email/message/abc');
    expect(screen.getByText('El vehículo está listo. Se avisó por correo a ana@correo.com.')).toBeInTheDocument();
  });

  it('desde Lista para retirar se puede reenviar el aviso, entregar o retomar el trabajo', async () => {
    servicio.obtener.mockResolvedValue({ data: lista() });
    servicio.reenviarAvisoRetiro.mockResolvedValue({ mensaje: 'El aviso de retiro se envió por correo a ana@correo.com', correo: { enviado: true } });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    expect(screen.getByRole('button', { name: 'Cerrar y entregar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retomar trabajo' })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: /Reenviar aviso/ }));
    expect(servicio.reenviarAvisoRetiro).toHaveBeenCalledWith(7);
    expect(await screen.findByText('El aviso de retiro se envió por correo a ana@correo.com')).toBeInTheDocument();
  });

  it('si el cliente no tiene email lo advierte antes de confirmar', async () => {
    servicio.obtener.mockResolvedValue({ data: { ...enProceso(), cliente: CLIENTE } });
    const usuario = userEvent.setup(); render(<OrdenesTrabajo />); await abrirDetalle(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Lista para retirar' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('El cliente no tiene email registrado');
  });
});
