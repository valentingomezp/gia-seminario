import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Presupuestos from './Presupuestos';
import { presupuestoService } from '../services/presupuestoService';

vi.mock('../services/presupuestoService', () => ({
  presupuestoService: {
    obtenerCatalogo: vi.fn(), obtenerVehiculosPorDni: vi.fn(),
    obtenerIngresoAbierto: vi.fn(), crear: vi.fn(),
  },
}));

const CATALOGO = {
  servicios: [
    { id: 1, nombre: 'Alineación', precio_base: 5000 },
    { id: 2, nombre: 'Cambio de aceite', precio_base: 3000 },
  ],
  repuestos: [
    { codigo: 'F1', descripcion: 'Filtro de aceite', cuit_proveedor: '30000000001', precio_venta_unidad: 150, stock_actual: 10 },
    { codigo: 'F1', descripcion: 'Filtro de aceite', cuit_proveedor: '30000000002', precio_venta_unidad: 160, stock_actual: 4 },
    { codigo: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', precio_venta_unidad: 300, stock_actual: 20, es_fraccionable: true },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  presupuestoService.obtenerCatalogo.mockResolvedValue({ data: CATALOGO });
  presupuestoService.obtenerVehiculosPorDni.mockResolvedValue({
    cliente: { nombre: 'Ana', apellido: 'Pérez', documento: '35123456' },
    data: [{ id: 1, patente: 'AB123CD', marca: 'Ford', modelo: 'Fiesta' }],
  });
  presupuestoService.obtenerIngresoAbierto.mockResolvedValue({ data: null });
  presupuestoService.crear.mockResolvedValue({ mensaje: 'Presupuesto generado', data: { id: 1, totales: { total: 5160 } } });
});

async function abrirFormulario(usuario) {
  render(<Presupuestos />);
  await usuario.click(screen.getByRole('button', { name: 'Generar presupuesto' }));
  return {
    servicios: screen.getByRole('heading', { name: 'Servicios' }).parentElement,
    repuestos: screen.getByRole('heading', { name: 'Repuestos e insumos' }).parentElement,
  };
}

describe('Selección de servicios y repuestos en presupuestos', () => {
  it('busca un servicio escribiendo sin depender de mayúsculas o tildes y lo agrega con cantidad y recargo', async () => {
    const usuario = userEvent.setup();
    const { servicios } = await abrirFormulario(usuario);
    const campo = screen.getByRole('combobox', { name: 'Servicio' });
    await usuario.type(campo, 'ALINEACION');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await usuario.keyboard('{Enter}');
    expect(campo.value).toContain('Alineación');
    await usuario.clear(within(servicios).getByLabelText('Cantidad'));
    await usuario.type(within(servicios).getByLabelText('Cantidad'), '2');
    await usuario.clear(within(servicios).getByLabelText('Recargo / desc. %'));
    await usuario.type(within(servicios).getByLabelText('Recargo / desc. %'), '10');
    await usuario.click(within(servicios).getByRole('button', { name: 'Agregar' }));
    const fila = within(servicios).getAllByRole('row')[1];
    expect(fila).toHaveTextContent('Alineación');
    expect(fila).toHaveTextContent('11.000,00');
    expect(campo).toHaveValue('');
  });

  it('permite elegir de la lista sin escribir y rechaza texto sin coincidencias sin agregar la selección anterior', async () => {
    const usuario = userEvent.setup();
    const { servicios } = await abrirFormulario(usuario);
    const campo = screen.getByRole('combobox', { name: 'Servicio' });
    await usuario.click(campo);
    await usuario.click(screen.getByRole('option', { name: /Cambio de aceite/ }));
    expect(campo.value).toContain('Cambio de aceite');
    await usuario.clear(campo);
    await usuario.type(campo, 'inexistente');
    expect(screen.getByRole('status')).toHaveTextContent('No hay coincidencias.');
    await usuario.keyboard('{ArrowDown}{Enter}');
    await usuario.click(within(servicios).getByRole('button', { name: 'Agregar' }));
    expect(screen.getByText('Seleccioná un servicio')).toBeInTheDocument();
    expect(within(servicios).queryByRole('table')).not.toBeInTheDocument();
  });

  it('busca repuestos por descripción o código y proveedor, y permite elegir con el teclado', async () => {
    const usuario = userEvent.setup();
    const { repuestos } = await abrirFormulario(usuario);
    const campo = screen.getByRole('combobox', { name: 'Repuesto / insumo' });
    await usuario.type(campo, 'filtro');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    await usuario.clear(campo);
    await usuario.type(campo, 'f1 30000000002');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('disponible: 4');
    await usuario.keyboard('{ArrowDown}{Enter}');
    expect(campo.value).toContain('CUIT 30000000002');
    await usuario.click(within(repuestos).getByRole('button', { name: 'Agregar' }));
    expect(within(repuestos).getAllByRole('row')[1]).toHaveTextContent('160,00');
    expect(campo).toHaveValue('');
  });

  it('emite el presupuesto con los identificadores y el proveedor de las opciones elegidas al escribir', async () => {
    const usuario = userEvent.setup();
    const { servicios, repuestos } = await abrirFormulario(usuario);
    await usuario.type(screen.getByLabelText('DNI del cliente *'), '35123456');
    await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
    const vehiculo = await screen.findByRole('option', { name: /AB123CD/ });
    await usuario.selectOptions(screen.getByLabelText('Vehículo *'), vehiculo);
    await usuario.type(await screen.findByLabelText('Motivo del ingreso *'), 'Revisión general');

    await usuario.type(screen.getByRole('combobox', { name: 'Servicio' }), 'alineacion{Enter}');
    await usuario.click(within(servicios).getByRole('button', { name: 'Agregar' }));
    await usuario.type(screen.getByRole('combobox', { name: 'Repuesto / insumo' }), 'f1 30000000002{Enter}');
    await usuario.click(within(repuestos).getByRole('button', { name: 'Agregar' }));
    await usuario.click(screen.getAllByRole('button', { name: 'Generar presupuesto' })[1]);
    const dialogo = screen.getByRole('alertdialog', { name: 'Confirmar presupuesto' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Sí, generar' }));

    expect(presupuestoService.crear).toHaveBeenCalledWith(expect.objectContaining({
      documento: '35123456', patente: 'AB123CD', motivo: 'Revisión general',
      servicios: [{ servicio_id: 1, cantidad: 1, recargo_descuento: 0 }],
      repuestos: [{ codigo: 'F1', cuit_proveedor: '30000000002', cantidad: 1 }],
    }));
  });
});
