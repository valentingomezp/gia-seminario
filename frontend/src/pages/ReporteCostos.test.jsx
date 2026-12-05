import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReporteCostos from './ReporteCostos';
import { ordenTrabajoService as servicio } from '../services/ordenTrabajoService';

vi.mock('../services/ordenTrabajoService', () => ({
  ordenTrabajoService: { reporteCostos: vi.fn() },
}));

describe('Sección Reporte de costos', () => {
  it('muestra el reporte con su título y "Ver OT" avisa qué orden abrir', async () => {
    const usuario = userEvent.setup();
    const onVerOrden = vi.fn();
    servicio.reporteCostos.mockResolvedValue({
      data: {
        resumen: { cantidad_ordenes: 1, cobrado_servicios: 1100, cobrado_repuestos: 300, total_cobrado: 1400, costo_repuestos: 200, ganancia: 1200, margen_porcentaje: 85.7, repuestos_sin_costo: 0 },
        ordenes: [{ id: 9, fecha_cierre: '2026-11-05T15:00:00Z', vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' }, cliente: { apellido: 'Paz', nombre: 'Ana' }, total_cobrado: 1400, costo_repuestos: 200, ganancia: 1200, margen_porcentaje: 85.7 }],
      },
    });
    render(<ReporteCostos onVerOrden={onVerOrden} />);

    expect(screen.getByRole('heading', { name: 'Reporte de costos' })).toBeInTheDocument();
    await usuario.click(await screen.findByRole('button', { name: 'Ver OT #9' }));
    expect(onVerOrden).toHaveBeenCalledWith(9);
  });
});
