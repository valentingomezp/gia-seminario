import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OtDirecta from './OtDirecta';
import { ordenTrabajoService } from '../services/ordenTrabajoService';
import { presupuestoService } from '../services/presupuestoService';

vi.mock('../services/ordenTrabajoService', () => ({ ordenTrabajoService: { generarDirecta: vi.fn() } }));
vi.mock('../services/presupuestoService', () => ({
  presupuestoService: { obtenerCatalogo: vi.fn(), obtenerVehiculosPorDni: vi.fn() },
}));

const CATALOGO = {
  servicios: [{ id: 4, nombre: 'Cambio de aceite', precio_base: '1000.00' }],
  repuestos: [{ codigo: 'FIL-01', cuit_proveedor: '30111111118', descripcion: 'Filtro de aceite', precio_venta_unidad: '500.00', stock_actual: '1.00', es_fraccionable: false }],
};

const cargarClienteYVehiculo = async (usuario) => {
  await usuario.type(screen.getByLabelText(/DNI del cliente/i), '35123456');
  await usuario.click(screen.getByRole('button', { name: /buscar/i }));
  await usuario.selectOptions(await screen.findByLabelText(/Vehículo \*/i), 'AB123CD');
  await usuario.type(screen.getByLabelText(/Trabajo a realizar/i), 'Cambio de aceite');
};

describe('OT directa (mantenimiento rápido)', () => {
  let onGenerada;
  let onMensaje;

  beforeEach(() => {
    vi.resetAllMocks();
    onGenerada = vi.fn();
    onMensaje = vi.fn();
    presupuestoService.obtenerCatalogo.mockResolvedValue({ data: CATALOGO });
    presupuestoService.obtenerVehiculosPorDni.mockResolvedValue({
      cliente: { nombre: 'Ana', apellido: 'Paz' },
      data: [{ id: 20, patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' }],
    });
    ordenTrabajoService.generarDirecta.mockResolvedValue({ mensaje: 'Orden de trabajo #50 generada de forma directa', data: { id: 50 } });
  });

  it('genera la OT sin presupuesto con los datos cargados', async () => {
    const usuario = userEvent.setup();
    render(<OtDirecta onGenerada={onGenerada} onMensaje={onMensaje} />);

    await cargarClienteYVehiculo(usuario);
    await usuario.type(screen.getByLabelText(/Kilometraje/i), '85000');
    await usuario.selectOptions(screen.getByLabelText(/^Servicio$/i), '4');
    await usuario.click(screen.getAllByRole('button', { name: /agregar/i })[0]);
    await usuario.selectOptions(screen.getByLabelText(/Repuesto \/ insumo/i), 'FIL-01|30111111118');
    await usuario.click(screen.getAllByRole('button', { name: /agregar/i })[1]);

    expect(screen.getByText('$ 1.500,00', { exact: false })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: /generar ot directa/i }));
    await usuario.click(await screen.findByRole('button', { name: /sí, generar ot/i }));

    expect(ordenTrabajoService.generarDirecta).toHaveBeenCalledWith({
      documento: '35123456',
      patente: 'AB123CD',
      motivo: 'Cambio de aceite',
      kilometraje: 85000,
      nivel_combustible: undefined,
      observaciones: '',
      servicios: [{ servicio_id: 4, cantidad: 1 }],
      repuestos: [{ codigo: 'FIL-01', cuit_proveedor: '30111111118', cantidad: 1 }],
    });
    expect(onGenerada).toHaveBeenCalledWith(expect.objectContaining({ data: { id: 50 } }));
  });

  it('no deja generar sin servicios ni repuestos', async () => {
    const usuario = userEvent.setup();
    render(<OtDirecta onGenerada={onGenerada} onMensaje={onMensaje} />);

    await cargarClienteYVehiculo(usuario);
    await usuario.click(screen.getByRole('button', { name: /generar ot directa/i }));

    expect(onMensaje).toHaveBeenLastCalledWith('Agregá al menos un servicio o un repuesto', 'error');
    expect(ordenTrabajoService.generarDirecta).not.toHaveBeenCalled();
  });

  it('avisa y bloquea si no alcanza el stock de un repuesto', async () => {
    const usuario = userEvent.setup();
    render(<OtDirecta onGenerada={onGenerada} onMensaje={onMensaje} />);

    await cargarClienteYVehiculo(usuario);
    await usuario.selectOptions(screen.getByLabelText(/Repuesto \/ insumo/i), 'FIL-01|30111111118');
    const cantidad = screen.getAllByLabelText(/Cantidad/i)[1];
    await usuario.clear(cantidad);
    await usuario.type(cantidad, '3');
    await usuario.click(screen.getAllByRole('button', { name: /agregar/i })[1]);

    expect(screen.getByText(/Stock insuficiente \(1\)/)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: /generar ot directa/i }));
    expect(onMensaje).toHaveBeenLastCalledWith('No hay stock suficiente de alguno de los repuestos', 'error');
    expect(ordenTrabajoService.generarDirecta).not.toHaveBeenCalled();
  });
});
