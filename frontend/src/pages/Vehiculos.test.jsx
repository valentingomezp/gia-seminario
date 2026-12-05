import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import Vehiculos from './Vehiculos';
import { vehiculoService } from '../services/vehiculoService';
import api from '../services/api';

vi.mock('axios', () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('../services/vehiculoService', () => ({
  vehiculoService: { obtenerVehiculos: vi.fn(), obtenerPorPatente: vi.fn(), obtenerFicha: vi.fn(), modificarVehiculo: vi.fn() },
}));

const VEHICULOS = [
  { id: 1, patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos', anio: 2020 },
  { id: 2, patente: 'AB456EF', marca: 'Ford', modelo: 'Fiesta', anio: 2015 },
  { id: 3, patente: 'XYZ789', marca: 'Peugeot', modelo: '208', anio: 2018 },
];
const filas = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const patentesVisibles = () => filas().map((f) => f.textContent).filter((t) => /[A-Z]{2,3}\d/.test(t)).map((t) => t.match(/[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]{3}\d{3}/)[0]);

beforeEach(() => {
  vi.resetAllMocks();
  vehiculoService.obtenerVehiculos.mockResolvedValue({ data: VEHICULOS });
  vehiculoService.obtenerPorPatente.mockImplementation(async (patente) => ({
    data: { ...VEHICULOS.find((v) => v.patente === patente), color: 'Gris', cliente: { nombre: 'Ana', apellido: 'Paz', documento: '35123456' } },
  }));
  vehiculoService.obtenerFicha.mockResolvedValue({ data: { resumen: { cantidad_visitas: 0 }, ultimos_servicios: [], historial: [] } });
  api.get.mockResolvedValue({ data: [{ id: 9, nombre: 'Ana', apellido: 'Paz', documento: '35123456' }] });
});

describe('Búsqueda de vehículos', () => {
  it('filtra por patente parcial mientras se escribe, sin importar mayúsculas ni espacios', async () => {
    const usuario = userEvent.setup();
    render(<Vehiculos />);
    await screen.findByRole('table');
    await usuario.type(screen.getByLabelText('Buscar por patente'), 'ab 1');
    expect(patentesVisibles()).toEqual(['AB123CD']);
    expect(screen.getByText('1 de 3 vehículos')).toBeInTheDocument();
    await usuario.clear(screen.getByLabelText('Buscar por patente'));
    await usuario.type(screen.getByLabelText('Buscar por patente'), 'ab');
    expect(patentesVisibles()).toEqual(['AB123CD', 'AB456EF']);
  });

  it('la flecha despliega el detalle debajo de su fila y lo vuelve a ocultar', async () => {
    const usuario = userEvent.setup();
    render(<Vehiculos />);
    const flecha = await screen.findByRole('button', { name: 'Ver detalle de AB456EF' });
    await usuario.click(flecha);
    expect(flecha).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Datos del vehículo')).toBeInTheDocument();
    // El detalle está en la fila siguiente a la del vehículo, no al final del listado.
    const indice = filas().findIndex((f) => f.textContent.includes('AB456EF'));
    expect(filas()[indice + 1]).toHaveTextContent('Datos del vehículo');
    expect(filas()[indice + 2]).toHaveTextContent('XYZ789');
    await usuario.click(screen.getByRole('button', { name: 'Ocultar detalle de AB456EF' }));
    expect(screen.queryByText('Datos del vehículo')).not.toBeInTheDocument();
  });

  it('al escribir la patente completa despliega el detalle solo', async () => {
    const usuario = userEvent.setup();
    render(<Vehiculos />);
    await screen.findByRole('table');
    await usuario.type(screen.getByLabelText('Buscar por patente'), 'xyz789');
    expect(await screen.findByText('Datos del vehículo')).toBeInTheDocument();
    expect(vehiculoService.obtenerPorPatente).toHaveBeenCalledWith('XYZ789');
  });
});

describe('Alta de vehículo', () => {
  const abrir = async (usuario) => {
    render(<Vehiculos />);
    await usuario.click(await screen.findByRole('button', { name: /Nuevo vehículo/ }));
    return screen.findByRole('dialog');
  };

  it('marca cada campo con error antes de enviar', async () => {
    const usuario = userEvent.setup();
    const dialogo = await abrir(usuario);
    await usuario.type(within(dialogo).getByLabelText('Patente *'), 'A1');
    await usuario.type(within(dialogo).getByLabelText('Año'), '1800');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Registrar vehículo' }));
    expect(axios.post).not.toHaveBeenCalled();
    expect(within(dialogo).getByLabelText('Patente *')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialogo).getByLabelText('Patente *')).toHaveAccessibleDescription(/entre 5 y 10 caracteres/);
    expect(within(dialogo).getByLabelText('Marca *')).toHaveAccessibleDescription('Ingresá la marca.');
    expect(within(dialogo).getByLabelText('Año')).toHaveAccessibleDescription(/entre 1900 y/);
    expect(within(dialogo).getByLabelText('Cliente *')).toHaveAccessibleDescription('Elegí el cliente dueño del vehículo.');
  });

  it('muestra el detalle de los errores que devuelve el servidor', async () => {
    axios.post.mockRejectedValue({ response: { data: { mensaje: 'Errores de validación', errores: ['La patente debe contener entre 5 y 10 caracteres'] } } });
    const usuario = userEvent.setup();
    const dialogo = await abrir(usuario);
    await usuario.click(within(dialogo).getByLabelText('Cliente *'));
    await usuario.click(await within(dialogo).findByRole('option', { name: /Ana Paz/ }));
    await usuario.type(within(dialogo).getByLabelText('Patente *'), 'AB123CD');
    await usuario.type(within(dialogo).getByLabelText('Marca *'), 'Fiat');
    await usuario.type(within(dialogo).getByLabelText('Modelo *'), 'Cronos');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Registrar vehículo' }));
    expect(await within(dialogo).findByText('Errores de validación: La patente debe contener entre 5 y 10 caracteres')).toBeInTheDocument();
  });
});
