import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StockRepuesto, { ReservasRepuesto } from './StockRepuesto';
import RepuestosDetalleOt from './RepuestosDetalleOt';
import { consultarReservasRepuesto } from '../services/repuestoService';

vi.mock('../services/repuestoService', () => ({ consultarReservasRepuesto: vi.fn() }));

// SCRUM-164: reserva de repuestos en Órdenes de Trabajo.
const articulo = { codigo: 'FIL-01', cuit_proveedor: '30', descripcion: 'Filtro', unidad_medida: 'Unidad', stock_actual: '7.00', stock_reservado: '2.00', stock_disponible: '5.00' };

describe('StockRepuesto', () => {
  it('destaca lo disponible y avisa cuánto está reservado', async () => {
    const onVer = vi.fn();
    render(<StockRepuesto repuesto={articulo} onVerReservas={onVer} />);
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText(/En stock 7/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver 2 reservados de FIL-01' }));
    expect(onVer).toHaveBeenCalledWith(articulo);
  });

  it('sin reservas muestra solo el stock', () => {
    render(<StockRepuesto repuesto={{ ...articulo, stock_reservado: '0.00', stock_disponible: '7.00' }} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.queryByText(/reservad/)).not.toBeInTheDocument();
  });
});

describe('ReservasRepuesto', () => {
  it('lista las OT abiertas que tienen reservado el artículo', async () => {
    consultarReservasRepuesto.mockResolvedValue({ data: [
      { orden_trabajo_id: 89, estado: 'En espera', fecha_generacion: '2026-11-05', cantidad: 1, vehiculo: { patente: 'AD525HT' }, cliente: { apellido: 'Vaca', nombre: 'Gabriela' } },
    ] });
    render(<ReservasRepuesto repuesto={articulo} onClose={() => {}} />);
    expect(await screen.findByText('OT #89')).toBeInTheDocument();
    expect(screen.getByText('En espera')).toBeInTheDocument();
    expect(consultarReservasRepuesto).toHaveBeenCalledWith('FIL-01', '30');
  });
});

describe('estado de stock en el detalle de la OT', () => {
  const linea = (id, estado_stock) => ({ id, numero_item: id, codigo_repuesto: `R${id}`, descripcion: 'X', cuit_proveedor: '30', precio_unitario_historico: '10.00', cantidad: 1, subtotal: 10, estado_stock });
  it('muestra si cada repuesto está reservado, descontado o liberado', () => {
    render(<RepuestosDetalleOt repuestos={[linea(1, 'reservado'), linea(2, 'descontado'), linea(3, 'liberado')]} />);
    expect(screen.getByText('Reservado')).toBeInTheDocument();
    expect(screen.getByText('Descontado')).toBeInTheDocument();
    expect(screen.getByText('Reserva liberada')).toBeInTheDocument();
  });
});
