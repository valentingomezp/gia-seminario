import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FichaVehiculo from './FichaVehiculo';
import { vehiculoService } from '../services/vehiculoService';

vi.mock('../services/vehiculoService', () => ({ vehiculoService: { obtenerFicha: vi.fn() } }));

const FICHA = {
  vehiculo: { patente: 'AB123CD' },
  resumen: {
    kilometraje_actual: 66000, primera_visita: '2026-02-01T09:00:00Z', ultima_visita: '2026-11-10T09:00:00Z',
    cantidad_visitas: 3, trabajos_finalizados: 2, trabajos_cancelados: 1, total_invertido: 125000,
    ot_abierta: { id: 4, estado: 'En proceso' },
  },
  ultimos_servicios: [
    { servicio_id: 10, nombre: 'Cambio de aceite y filtro', fecha: '2026-07-02T12:00:00Z', kilometraje: 60000, orden_trabajo_id: 3, veces: 2 },
  ],
  historial: [
    {
      id: 3, estado: 'Finalizada', fecha_ingreso: '2026-07-01T10:00:00Z', fecha_generacion: '2026-07-01T10:00:00Z', fecha_cierre: '2026-07-02T12:00:00Z', fecha_entrega: '2026-07-02T12:00:00Z',
      kilometraje: 60000, motivo: 'Service de los 60.000 km', diagnostico: 'Aceite oscuro', observaciones: null,
      servicios: [{ servicio_id: 10, nombre: 'Cambio de aceite y filtro', cantidad: 1, subtotal: 25000, es_adicional: false }, { servicio_id: 11, nombre: 'Alineación y balanceo', cantidad: 1, subtotal: 30000, es_adicional: true }],
      repuestos: [{ codigo: 'FRAM-PH5949', descripcion: 'Filtro de aceite Fram', cantidad: 1, subtotal: 10000, es_adicional: false }],
      totales: { totalServicios: 55000, totalRepuestosEInsumos: 10000, total: 65000 },
    },
  ],
};

beforeEach(() => vi.resetAllMocks());

describe('Ficha técnica del vehículo (SCRUM-44)', () => {
  it('muestra el resumen, los últimos servicios y el historial con su detalle', async () => {
    const usuario = userEvent.setup();
    vehiculoService.obtenerFicha.mockResolvedValue({ data: FICHA });
    render(<FichaVehiculo patente="AB123CD" />);

    expect(await screen.findByRole('heading', { name: 'Ficha técnica' })).toBeInTheDocument();
    expect(vehiculoService.obtenerFicha).toHaveBeenCalledWith('AB123CD');
    expect(screen.getByText('Último kilometraje').nextSibling).toHaveTextContent('66.000 km');
    expect(screen.getByText('1 cancelado')).toBeInTheDocument();
    expect(screen.getByText(/El vehículo está en el taller: OT #4/)).toBeInTheDocument();

    const ultimos = screen.getByRole('table', { name: 'Última vez que se realizó cada servicio' });
    expect(within(ultimos).getByText('Cambio de aceite y filtro')).toBeInTheDocument();
    expect(within(ultimos).getByText('60.000 km')).toBeInTheDocument();

    await usuario.click(screen.getByText('Service de los 60.000 km'));
    const servicios = screen.getByRole('table', { name: 'Servicios de la OT #3' });
    expect(within(servicios).getByText('Alineación y balanceo')).toBeInTheDocument();
    expect(within(servicios).getByText('Adicional')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Repuestos de la OT #3' })).toHaveTextContent('Filtro de aceite Fram');
  });

  it('"Ver OT" avisa qué orden abrir, tanto en el historial como en la OT abierta', async () => {
    const usuario = userEvent.setup();
    const onVerOrden = vi.fn();
    vehiculoService.obtenerFicha.mockResolvedValue({ data: FICHA });
    render(<FichaVehiculo patente="AB123CD" onVerOrden={onVerOrden} />);

    await usuario.click(await screen.findByText('Service de los 60.000 km'));
    await usuario.click(screen.getByRole('button', { name: 'Ver OT #3' }));
    expect(onVerOrden).toHaveBeenCalledWith(3);
    await usuario.click(screen.getByRole('button', { name: 'Ver OT' }));
    expect(onVerOrden).toHaveBeenCalledWith(4);
  });

  it('un vehículo sin trabajos muestra mensajes vacíos', async () => {
    vehiculoService.obtenerFicha.mockResolvedValue({
      data: { ...FICHA, resumen: { ...FICHA.resumen, ot_abierta: null, trabajos_finalizados: 0, trabajos_cancelados: 0 }, ultimos_servicios: [], historial: [] },
    });
    render(<FichaVehiculo patente="AB123CD" />);
    expect(await screen.findByText('Todavía no hay trabajos finalizados para este vehículo.')).toBeInTheDocument();
    expect(screen.getByText('El vehículo no tiene órdenes de trabajo registradas.')).toBeInTheDocument();
  });

  it('informa el error si no se puede cargar', async () => {
    vehiculoService.obtenerFicha.mockRejectedValue({ response: { data: { mensaje: 'No se encontró ningún vehículo con la patente AB123CD' } } });
    render(<FichaVehiculo patente="AB123CD" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró ningún vehículo');
  });
});
