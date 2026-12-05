import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import Clientes from './Clientes';

vi.mock('axios');

const CLIENTES = [
  { id: 1, documento: '35123456', nombre: 'Ana', apellido: 'Pérez', telefono: '3511234567', email: 'ana@example.com' },
  { id: 2, documento: '36123456', nombre: 'Juan', apellido: 'Pérez' },
  { id: 3, documento: '37123456', nombre: 'Luis', apellido: 'Gómez' },
];

beforeEach(() => {
  vi.resetAllMocks();
  axios.get.mockImplementation((url) => {
    if (url.endsWith('/api/clientes')) return Promise.resolve({ data: CLIENTES });
    return Promise.resolve({ data: CLIENTES.find((cliente) => url.endsWith(`/${cliente.documento}`)) });
  });
});

describe('Búsqueda de clientes', () => {
  it('busca por nombre o apellido al enviar y muestra las coincidencias debajo de ambos buscadores', async () => {
    const usuario = userEvent.setup();
    render(<Clientes />);
    const tabla = await screen.findByRole('table');
    const formularioNombre = screen.getByRole('form', { name: 'Buscar cliente por nombre o apellido' });

    await usuario.type(within(formularioNombre).getByLabelText('Nombre o apellido'), '  PÉREZ  ');
    expect(screen.queryByRole('heading', { name: 'Pérez, Ana' })).not.toBeInTheDocument();
    expect(within(tabla).getAllByRole('row')).toHaveLength(4);

    await usuario.click(within(formularioNombre).getByRole('button', { name: 'Buscar' }));
    const resultado = screen.getByRole('heading', { name: 'Pérez, Ana' });
    expect(screen.getByRole('heading', { name: 'Pérez, Juan' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gómez, Luis' })).not.toBeInTheDocument();
    expect(formularioNombre.compareDocumentPosition(resultado) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(resultado.compareDocumentPosition(tabla) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await usuario.clear(within(formularioNombre).getByLabelText('Nombre o apellido'));
    await usuario.type(within(formularioNombre).getByLabelText('Nombre o apellido'), 'luis{Enter}');
    expect(screen.getByRole('heading', { name: 'Gómez, Luis' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pérez, Ana' })).not.toBeInTheDocument();
  });

  it('permite alternar búsquedas independientes por DNI y por nombre en el mismo lugar', async () => {
    const usuario = userEvent.setup();
    render(<Clientes />);
    await screen.findByRole('table');
    const formularioNombre = screen.getByRole('form', { name: 'Buscar cliente por nombre o apellido' });
    const formularioDni = screen.getByRole('form', { name: 'Buscar cliente por DNI' });

    await usuario.type(within(formularioNombre).getByLabelText('Nombre o apellido'), 'ana{Enter}');
    expect(screen.getByRole('heading', { name: 'Pérez, Ana' })).toBeInTheDocument();

    await usuario.type(within(formularioDni).getByLabelText('Número de documento (DNI)'), '37123456{Enter}');
    const resultadoDni = await screen.findByRole('heading', { name: 'Gómez, Luis' });
    expect(screen.queryByRole('heading', { name: 'Pérez, Ana' })).not.toBeInTheDocument();
    expect(formularioNombre.compareDocumentPosition(resultadoDni) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(axios.get).toHaveBeenCalledWith('http://localhost:3000/api/clientes/37123456');

    await usuario.click(within(formularioNombre).getByRole('button', { name: 'Buscar' }));
    expect(screen.getByRole('heading', { name: 'Pérez, Ana' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gómez, Luis' })).not.toBeInTheDocument();
  });

  it('reemplaza resultados anteriores por un aviso cuando el nombre no tiene coincidencias', async () => {
    const usuario = userEvent.setup();
    render(<Clientes />);
    await screen.findByRole('table');
    const campoNombre = screen.getByLabelText('Nombre o apellido');
    await usuario.type(campoNombre, 'ana{Enter}');
    expect(screen.getByRole('heading', { name: 'Pérez, Ana' })).toBeInTheDocument();

    await usuario.clear(campoNombre);
    await usuario.type(campoNombre, 'inexistente{Enter}');
    const aviso = screen.getByText('No hay clientes que coincidan con la búsqueda.');
    expect(screen.queryByRole('heading', { name: 'Pérez, Ana' })).not.toBeInTheDocument();
    expect(campoNombre.compareDocumentPosition(aviso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
  });
});
