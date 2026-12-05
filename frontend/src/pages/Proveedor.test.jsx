import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import Proveedores from './Proveedor';

vi.mock('axios');

const PROVEEDORES = [
  { cuit: '30712345016', razon_social: 'Lubricantes Mediterránea S.R.L.', telefono: '351 472-1180', email: 'ventas@lub.com.ar', direccion: 'Av. Circunvalación 2450' },
  { cuit: '30712345024', razon_social: 'Autopartes La Docta S.A.', telefono: null, email: null, direccion: null },
];

beforeEach(() => {
  vi.resetAllMocks();
  axios.get.mockImplementation((url) => {
    if (url.endsWith('/api/proveedores')) return Promise.resolve({ data: { success: true, data: PROVEEDORES } });
    const cuit = url.split('/').pop();
    return Promise.resolve({ data: { success: true, data: PROVEEDORES.find((p) => p.cuit === cuit) } });
  });
});

describe('Proveedores', () => {
  it('lista los proveedores activos y filtra por razón social o CUIT', async () => {
    const usuario = userEvent.setup();
    render(<Proveedores />);

    expect(await screen.findByText('Lubricantes Mediterránea S.R.L.')).toBeInTheDocument();
    expect(screen.getByText('Autopartes La Docta S.A.')).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Filtrar por razón social o CUIT'), 'docta');
    expect(screen.queryByText('Lubricantes Mediterránea S.R.L.')).not.toBeInTheDocument();
    expect(screen.getByText('Autopartes La Docta S.A.')).toBeInTheDocument();
  });

  it('registra un proveedor desde el modal y recarga la lista', async () => {
    const usuario = userEvent.setup();
    axios.post.mockResolvedValue({ data: { mensaje: 'Proveedor registrado exitosamente' } });
    render(<Proveedores />);
    await screen.findByText('Autopartes La Docta S.A.');

    await usuario.click(screen.getByRole('button', { name: /nuevo proveedor/i }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo proveedor' });
    await usuario.type(within(dialogo).getByLabelText('CUIT *'), '30712345032');
    await usuario.type(within(dialogo).getByLabelText('Razón social *'), 'Frenos Córdoba S.R.L.');
    await usuario.click(within(dialogo).getByRole('button', { name: /registrar proveedor/i }));

    expect(axios.post).toHaveBeenCalledWith('http://localhost:3000/api/proveedores', expect.objectContaining({ cuit: '30712345032', razon_social: 'Frenos Córdoba S.R.L.' }));
    expect(await screen.findByText('Proveedor registrado exitosamente')).toBeInTheDocument();
    expect(axios.get.mock.calls.filter(([url]) => url.endsWith('/api/proveedores'))).toHaveLength(2);
  });

  it('modifica sin enviar el CUIT y da de baja con confirmación', async () => {
    const usuario = userEvent.setup();
    axios.put.mockResolvedValue({ data: { mensaje: 'Proveedor actualizado' } });
    axios.delete.mockResolvedValue({ data: { mensaje: 'Baja de proveedor registrada correctamente' } });
    render(<Proveedores />);
    await screen.findByText('Autopartes La Docta S.A.');

    await usuario.click(screen.getByRole('button', { name: 'Modificar proveedor Autopartes La Docta S.A.' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Modificar proveedor' });
    await usuario.type(within(dialogo).getByLabelText('Teléfono'), '351 455-3321');
    await usuario.click(within(dialogo).getByRole('button', { name: /guardar cambios/i }));
    expect(axios.put).toHaveBeenCalledWith('http://localhost:3000/api/proveedores/30712345024', expect.not.objectContaining({ cuit: expect.anything() }));

    await usuario.click(await screen.findByRole('button', { name: 'Dar de baja proveedor Autopartes La Docta S.A.' }));
    await usuario.click(screen.getByRole('button', { name: 'Sí, dar de baja' }));
    expect(axios.delete).toHaveBeenCalledWith('http://localhost:3000/api/proveedores/30712345024');
    expect(await screen.findByText('Baja de proveedor registrada correctamente')).toBeInTheDocument();
  });
});
