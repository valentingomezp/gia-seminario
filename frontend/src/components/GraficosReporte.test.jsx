import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GraficosReporte from './GraficosReporte';
import { consultarHistorialPrecios } from '../services/repuestoService';

vi.mock('../services/repuestoService', () => ({ consultarHistorialPrecios: vi.fn() }));

// SCRUM-159: gráficos de evolución en el reporte de costos.
const orden = (id, fecha, cobrado, costo) => ({ id, fecha_cierre: `${fecha}T12:00:00`, total_cobrado: cobrado, costo_repuestos: costo, ganancia: cobrado - costo });
const REPORTE = {
  resumen: { cobrado_servicios: 1700, cobrado_repuestos: 1200, costo_repuestos: 750 },
  ordenes: [orden(1, '2026-09-10', 1000, 400), orden(2, '2026-10-10', 2000, 500)],
  repuestos: [
    { codigo: 'A', cuit_proveedor: '30', descripcion: 'Kit de distribución', cantidad: 2, cobrado: 900, costo: 600, precio_costo_actual: 300, precio_venta_actual: 450 },
    { codigo: 'B', cuit_proveedor: '30', descripcion: 'Filtro de aceite', cantidad: 3, cobrado: 300, costo: 150, precio_costo_actual: 50, precio_venta_actual: 100 },
  ],
};

beforeEach(() => {
  consultarHistorialPrecios.mockReset();
  consultarHistorialPrecios.mockResolvedValue({ data: [
    { fecha_actualizacion: '2026-06-01T10:00:00', costo_anterior: '200.00', costo_nuevo: '300.00', venta_anterior: '300.00', venta_nueva: '450.00' },
  ] });
});

describe('GraficosReporte', () => {
  it('muestra los cuatro gráficos con sus títulos', async () => {
    render(<GraficosReporte reporte={REPORTE} />);
    expect(screen.getByRole('img', { name: /Cobrado por mes/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Margen por mes/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Repuestos con mayor costo en el período' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /Evolución de precios de Kit de distribución/ })).toBeInTheDocument();
  });

  it('la evolución de precios arranca con el repuesto de mayor costo e informa la variación', async () => {
    render(<GraficosReporte reporte={REPORTE} />);
    // costo y venta suben 50 % (resumen) y el cambio aparece en la tabla
    expect(await screen.findAllByText('+50 %')).toHaveLength(3);
    expect(consultarHistorialPrecios).toHaveBeenCalledWith('A', '30');
  });

  it('elegir un repuesto del ranking cambia el gráfico de precios', async () => {
    consultarHistorialPrecios.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [] });
    render(<GraficosReporte reporte={REPORTE} />);
    const ranking = screen.getByRole('list', { name: 'Repuestos con mayor costo en el período' });
    await userEvent.click(within(ranking).getByRole('button', { name: /Filtro de aceite/ }));
    expect(consultarHistorialPrecios).toHaveBeenLastCalledWith('B', '30');
    expect(await screen.findByText('El precio no cambió desde que se registró el repuesto.')).toBeInTheDocument();
  });

  it('los datos de cada gráfico también están en una tabla', () => {
    render(<GraficosReporte reporte={REPORTE} />);
    const tabla = screen.getByRole('table', { name: 'Cobrado por mes', hidden: true });
    expect(within(tabla).getAllByRole('row', { hidden: true })).toHaveLength(3);
  });

  it('con un solo mes avisa que no hay evolución para mostrar', () => {
    render(<GraficosReporte reporte={{ ...REPORTE, ordenes: [REPORTE.ordenes[0]] }} />);
    expect(screen.getAllByText('Se necesitan órdenes en al menos dos meses para ver la evolución.')).toHaveLength(2);
  });

  it('sin órdenes no muestra gráficos', () => {
    const { container } = render(<GraficosReporte reporte={{ ordenes: [], repuestos: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Buscador del repuesto a graficar', () => {
  it('filtra escribiendo parte de la descripción, sin acentos ni orden de palabras, y elige con Enter', async () => {
    consultarHistorialPrecios.mockResolvedValue({ data: [] });
    const usuario = userEvent.setup();
    render(<GraficosReporte reporte={REPORTE} />);
    const buscador = screen.getByRole('combobox', { name: 'Repuesto' });
    expect(buscador).toHaveValue('A · Kit de distribución');

    await usuario.click(buscador);
    await usuario.type(buscador, 'aceite fil');
    const opciones = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(opciones).toHaveLength(1);
    expect(opciones[0]).toHaveTextContent('B · Filtro de aceite');

    await usuario.keyboard('{Enter}');
    expect(consultarHistorialPrecios).toHaveBeenLastCalledWith('B', '30');
    expect(buscador).toHaveValue('B · Filtro de aceite');
  });

  it('avisa si nada coincide y Escape vuelve al repuesto elegido', async () => {
    const usuario = userEvent.setup();
    render(<GraficosReporte reporte={REPORTE} />);
    const buscador = screen.getByRole('combobox', { name: 'Repuesto' });
    await usuario.click(buscador);
    await usuario.type(buscador, 'bujía');
    expect(screen.getByText('No hay repuestos que coincidan con “bujía”.')).toBeInTheDocument();
    await usuario.keyboard('{Escape}');
    expect(buscador).toHaveValue('A · Kit de distribución');
  });
});

describe('Vista en torta (opcional)', () => {
  it('la composición de lo cobrado reparte mano de obra, margen y costo de repuestos', async () => {
    const usuario = userEvent.setup();
    render(<GraficosReporte reporte={REPORTE} />);
    const panel = screen.getByText('Cobrado por mes').closest('section');
    await usuario.click(within(panel).getByRole('button', { name: 'Torta' }));
    expect(within(panel).getByText('Composición de lo cobrado')).toBeInTheDocument();
    const torta = within(panel).getByRole('img', { name: /Composición de lo cobrado en el período/ });
    // 1700 + 450 + 750 = 2900
    expect(torta).toHaveAccessibleName(/Mano de obra 58,6 %, Margen de repuestos 15,5 %, Costo de repuestos 25,9 %/);
    expect(within(panel).getByText('Total')).toBeInTheDocument();
    await usuario.click(within(panel).getByRole('button', { name: 'Por mes' }));
    expect(within(panel).getByRole('img', { name: /Cobrado por mes/ })).toBeInTheDocument();
  });

  it('el costo de repuestos se puede ver como torta con el porcentaje de cada uno', async () => {
    const usuario = userEvent.setup();
    render(<GraficosReporte reporte={REPORTE} />);
    const panel = screen.getByText('Repuestos con mayor costo').closest('section');
    expect(within(panel).getByRole('button', { name: 'Barras' })).toHaveAttribute('aria-pressed', 'true');
    await usuario.click(within(panel).getByRole('button', { name: 'Torta' }));
    expect(within(panel).getByRole('img', { name: /Kit de distribución 80 %, Filtro de aceite 20 %/ })).toBeInTheDocument();
  });
});
