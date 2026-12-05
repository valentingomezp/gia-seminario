import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReporteCostosOt from './ReporteCostosOt';
import { ordenTrabajoService as servicio } from '../services/ordenTrabajoService';

vi.mock('../services/ordenTrabajoService', () => ({
  ordenTrabajoService: { reporteCostos: vi.fn() },
}));

const FILA = {
  id: 7,
  fecha_cierre: '2026-11-05T15:00:00Z',
  vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Cronos' },
  cliente: { apellido: 'Paz', nombre: 'Ana' },
  cobrado_servicios: 1100,
  cobrado_repuestos: 300,
  total_cobrado: 1400,
  costo_repuestos: 200,
  ganancia: 1200,
  margen_porcentaje: 85.7,
  repuestos_sin_costo: 0,
};

const REPORTE = {
  resumen: { cantidad_ordenes: 1, cobrado_servicios: 1100, cobrado_repuestos: 300, total_cobrado: 1400, costo_repuestos: 200, ganancia: 1200, margen_porcentaje: 85.7, repuestos_sin_costo: 0 },
  ordenes: [FILA],
};

beforeEach(() => {
  vi.resetAllMocks();
  servicio.reporteCostos.mockResolvedValue({ data: REPORTE });
});

describe('Reporte de costos (SCRUM-26)', () => {
  it('al abrir muestra el resumen y el detalle de cada OT finalizada', async () => {
    render(<ReporteCostosOt />);

    expect(await screen.findByText('Total cobrado')).toBeInTheDocument();
    expect(servicio.reporteCostos).toHaveBeenCalledWith({ desde: '', hasta: '' });
    expect(screen.getByText('1 orden finalizada')).toBeInTheDocument();
    expect(screen.getAllByText('85,7 %')).toHaveLength(2);

    const fila = within(screen.getByRole('table')).getAllByRole('row')[1];
    const celdas = within(fila).getAllByRole('cell');
    expect(celdas[0]).toHaveTextContent('#7');
    expect(celdas[4]).toHaveTextContent(/1\.400,00/);
    expect(celdas[5]).toHaveTextContent(/^\D*200,00$/);
    expect(celdas[6]).toHaveTextContent(/1\.200,00/);
    expect(celdas[7]).toHaveTextContent('85,7 %');
  });

  it('aclara cómo se calcula: solo finalizadas, costo al usarse y mano de obra sin costo', async () => {
    render(<ReporteCostosOt />);
    await screen.findByText('Total cobrado');

    expect(screen.getByText(/solo órdenes finalizadas/i)).toHaveTextContent(/mano de obra no tiene costo/i);
  });

  it('filtra por período de cierre', async () => {
    const usuario = userEvent.setup();
    render(<ReporteCostosOt />);
    await screen.findByText('Total cobrado');

    await usuario.type(screen.getByLabelText('Cerradas desde'), '2026-11-01');
    await usuario.type(screen.getByLabelText('Cerradas hasta'), '2026-11-30');
    await usuario.click(screen.getByRole('button', { name: /generar reporte/i }));

    expect(servicio.reporteCostos).toHaveBeenLastCalledWith({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('no consulta si "desde" es posterior a "hasta"', async () => {
    const usuario = userEvent.setup();
    render(<ReporteCostosOt />);
    await screen.findByText('Total cobrado');

    await usuario.type(screen.getByLabelText('Cerradas desde'), '2026-11-30');
    await usuario.type(screen.getByLabelText('Cerradas hasta'), '2026-11-01');
    await usuario.click(screen.getByRole('button', { name: /generar reporte/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('no puede ser posterior');
    expect(servicio.reporteCostos).toHaveBeenCalledTimes(1);
  });

  it('avisa si no hay OT finalizadas en el período', async () => {
    servicio.reporteCostos.mockResolvedValue({
      data: { resumen: { ...REPORTE.resumen, cantidad_ordenes: 0, total_cobrado: 0, ganancia: 0, margen_porcentaje: null }, ordenes: [] },
    });
    render(<ReporteCostosOt />);

    expect(await screen.findByText('No hay órdenes de trabajo finalizadas en el período.')).toBeInTheDocument();
  });

  it('avisa si hay repuestos sin costo conocido', async () => {
    servicio.reporteCostos.mockResolvedValue({ data: { ...REPORTE, resumen: { ...REPORTE.resumen, repuestos_sin_costo: 2 } } });
    render(<ReporteCostosOt />);

    expect(await screen.findByText(/no se pudo determinar el costo de 2 repuesto/i)).toBeInTheDocument();
  });

  it('muestra el error del servidor', async () => {
    servicio.reporteCostos.mockRejectedValue({
      response: { data: { mensaje: 'Filtros inválidos para el reporte de costos', errores: ['La fecha "desde" debe tener el formato AAAA-MM-DD'] } },
    });
    render(<ReporteCostosOt />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Filtros inválidos para el reporte de costos: La fecha "desde"');
  });

  it('el botón Ver abre la OT', async () => {
    const usuario = userEvent.setup();
    const onVer = vi.fn();
    render(<ReporteCostosOt onVer={onVer} />);

    await usuario.click(await screen.findByRole('button', { name: 'Ver OT #7' }));

    expect(onVer).toHaveBeenCalledWith(7);
  });
});

describe('Exportar e imprimir (SCRUM-27)', () => {
  it('descarga el CSV del período generado, aunque se hayan cambiado las fechas sin aplicar', async () => {
    const usuario = userEvent.setup();
    const crearUrl = vi.fn(() => 'blob:reporte');
    globalThis.URL.createObjectURL = crearUrl;
    globalThis.URL.revokeObjectURL = vi.fn();
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<ReporteCostosOt />);
    await screen.findByText('Total cobrado');

    await usuario.type(screen.getByLabelText('Cerradas desde'), '2026-01-01'); // sin "Generar reporte"
    await usuario.click(screen.getByRole('button', { name: /descargar excel/i }));

    expect(clic).toHaveBeenCalledTimes(1);
    const enlace = clic.mock.contexts[0];
    expect(enlace.download).toMatch(/^reporte-costos-ot_al_\d{4}-\d{2}-\d{2}\.csv$/);
    const contenido = await crearUrl.mock.calls[0][0].text();
    expect(contenido).toContain('Período;Todas las órdenes finalizadas');
    expect(contenido).toContain('AB123CD');
    clic.mockRestore();
  });

  it('imprime en modo claro y después restaura el tema', async () => {
    const usuario = userEvent.setup();
    document.documentElement.dataset.theme = 'dark';
    window.print = vi.fn(() => {
      window.dispatchEvent(new Event('beforeprint'));
      expect(document.documentElement.dataset.theme).toBe('light');
      window.dispatchEvent(new Event('afterprint'));
    });
    render(<ReporteCostosOt />);
    await screen.findByText('Total cobrado');

    await usuario.click(screen.getByRole('button', { name: /imprimir/i }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.theme).toBe('dark');
    delete document.documentElement.dataset.theme;
  });

  it('sin órdenes en el período no se puede exportar', async () => {
    servicio.reporteCostos.mockResolvedValue({ data: { resumen: { ...REPORTE.resumen, cantidad_ordenes: 0 }, ordenes: [] } });
    render(<ReporteCostosOt />);
    expect(await screen.findByRole('button', { name: /descargar excel/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /imprimir/i })).toBeDisabled();
  });
});

describe('Pestaña de gráficos (SCRUM-159)', () => {
  it('el reporte no muestra gráficos; la pestaña Gráficos sí, con el mismo período', async () => {
    render(<ReporteCostosOt />);
    expect(await screen.findByText('Total cobrado')).toBeInTheDocument();
    expect(screen.queryByText('Cobrado por mes')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Gráficos/ }));
    expect(screen.getByText('Cobrado por mes')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Total cobrado')).not.toBeInTheDocument();
    expect(servicio.reporteCostos).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('tab', { name: /Reporte/ }));
    expect(screen.getByText('Total cobrado')).toBeInTheDocument();
  });
});
