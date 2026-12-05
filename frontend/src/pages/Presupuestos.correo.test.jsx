import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Presupuestos from './Presupuestos';
import { presupuestoService } from '../services/presupuestoService';

vi.mock('../services/presupuestoService', () => ({
  presupuestoService: { listarPendientes: vi.fn(), enviarPorCorreo: vi.fn() },
}));

// SCRUM-158: enviar presupuestos a los clientes por correo electrónico.
const ingreso = (extra = {}) => ({
  id: 12, situacion: 'PRESUPUESTADO', motivo: 'Ruido al frenar', total: 83200, fecha_hora_inicio: '2026-11-20T10:00:00Z', fecha_vigencia: '2026-12-10T10:00:00Z',
  vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' },
  cliente: { nombre: 'Ana', apellido: 'Paz', documento: '35123456', email: 'ana@correo.com' },
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  presupuestoService.listarPendientes.mockResolvedValue({ data: [ingreso()] });
});

describe('Enviar presupuesto por correo', () => {
  it('reenvía el presupuesto y muestra a quién se envió, con la vista previa en modo prueba', async () => {
    presupuestoService.enviarPorCorreo.mockResolvedValue({
      mensaje: 'El presupuesto se envió por correo a ana@correo.com (modo prueba)',
      correo: { enviado: true, vista_previa: 'https://ethereal.email/message/xyz' },
    });
    const usuario = userEvent.setup();
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    const boton = await screen.findByRole('button', { name: 'Enviar por correo el presupuesto #12' });
    expect(boton).toHaveAttribute('title', 'Enviar a ana@correo.com');
    await usuario.click(boton);
    expect(presupuestoService.enviarPorCorreo).toHaveBeenCalledWith(12);
    const aviso = await screen.findByText(/se envió por correo a ana@correo.com/);
    expect(within(aviso).getByRole('link', { name: 'Ver el correo enviado (modo prueba)' })).toHaveAttribute('href', 'https://ethereal.email/message/xyz');
  });

  it('sin email del cliente el botón queda deshabilitado y lo explica', async () => {
    presupuestoService.listarPendientes.mockResolvedValue({ data: [ingreso({ cliente: { nombre: 'Ana', apellido: 'Paz', documento: '1', email: null } })] });
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    const boton = await screen.findByRole('button', { name: 'Enviar por correo el presupuesto #12' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAttribute('title', 'El cliente no tiene email registrado');
  });

  it('muestra el error si el servidor no pudo enviarlo', async () => {
    presupuestoService.enviarPorCorreo.mockRejectedValue({ response: { data: { mensaje: 'El presupuesto no se envió por correo: No se pudo enviar el correo.' } } });
    const usuario = userEvent.setup();
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    await usuario.click(await screen.findByRole('button', { name: 'Enviar por correo el presupuesto #12' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar el correo');
  });
});

describe('Búsqueda parcial mientras se escribe', () => {
  it('consulta sola al dejar de escribir, con la patente o el DNI parciales', async () => {
    const usuario = userEvent.setup();
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    await screen.findByRole('button', { name: 'Enviar por correo el presupuesto #12' });
    presupuestoService.listarPendientes.mockClear();

    await usuario.type(screen.getByLabelText('Patente'), 'ab1');
    // Una sola consulta tras la pausa, no una por tecla.
    await vi.waitFor(() => expect(presupuestoService.listarPendientes).toHaveBeenCalledTimes(1));
    expect(presupuestoService.listarPendientes).toHaveBeenLastCalledWith(expect.objectContaining({ patente: 'ab1' }));

    await usuario.type(screen.getByLabelText('DNI del cliente'), '351');
    await vi.waitFor(() => expect(presupuestoService.listarPendientes).toHaveBeenLastCalledWith(expect.objectContaining({ patente: 'ab1', documento: '351' })));
  });
});

describe('Indicador de presupuesto ya enviado', () => {
  const ENVIO = { fecha: '2026-12-02T15:30:00Z', destinatario: 'ana@correo.com', modo: 'real', cantidad: 1 };

  it('muestra "Sin enviar por correo" y, al enviarlo, pasa a "Enviado" sin recargar', async () => {
    presupuestoService.enviarPorCorreo.mockResolvedValue({ mensaje: 'El presupuesto se envió por correo a ana@correo.com', correo: { enviado: true }, envio_correo: ENVIO });
    const usuario = userEvent.setup();
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    expect(await screen.findByText('Sin enviar por correo')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Enviar por correo el presupuesto #12' }));
    expect(await screen.findByText(/^Enviado /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar por correo el presupuesto #12' })).toBeInTheDocument();
    expect(presupuestoService.listarPendientes).toHaveBeenCalledTimes(1);
  });

  it('si ya se envió, pide confirmación antes de reenviar y "Cancelar" no envía nada', async () => {
    presupuestoService.listarPendientes.mockResolvedValue({ data: [ingreso({ envio_correo: { ...ENVIO, cantidad: 2 } })] });
    presupuestoService.enviarPorCorreo.mockResolvedValue({ mensaje: 'ok', correo: { enviado: true }, envio_correo: { ...ENVIO, cantidad: 3 } });
    const usuario = userEvent.setup();
    render(<Presupuestos inicial={{ tab: 'pendientes' }} />);
    expect(await screen.findByText(/Enviado .* · 2 veces/)).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Reenviar por correo el presupuesto #12' }));
    const dialogo = screen.getByRole('alertdialog');
    expect(dialogo).toHaveTextContent('Este presupuesto ya se envió');
    expect(dialogo).toHaveTextContent('ana@correo.com');
    expect(dialogo).toHaveTextContent('2 envíos en total');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(presupuestoService.enviarPorCorreo).not.toHaveBeenCalled();

    await usuario.click(screen.getByRole('button', { name: 'Reenviar por correo el presupuesto #12' }));
    await usuario.click(screen.getByRole('button', { name: 'Sí, reenviar' }));
    expect(presupuestoService.enviarPorCorreo).toHaveBeenCalledWith(12);
    expect(await screen.findByText(/· 3 veces/)).toBeInTheDocument();
  });
});
