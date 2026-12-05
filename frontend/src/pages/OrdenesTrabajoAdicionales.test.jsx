import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import OrdenesTrabajo from './OrdenesTrabajo';
import { ordenTrabajoService as api } from '../services/ordenTrabajoService';
import { getServicios } from '../services/servicioService';
import { listarRepuestos } from '../services/repuestoService';
vi.mock('../services/ordenTrabajoService', () => ({ ordenTrabajoService: {
  listar: vi.fn(), listarPorGenerar: vi.fn(), listarHistorial: vi.fn(), reporteCostos: vi.fn(), obtener: vi.fn(), generar: vi.fn(), actualizarEstado: vi.fn(), agregarServicio: vi.fn(), agregarRepuesto: vi.fn()
} }));
vi.mock('../services/servicioService', () => ({ getServicios: vi.fn() }));
vi.mock('../services/repuestoService', () => ({ listarRepuestos: vi.fn() }));
const orden = { id: 7, presupuesto_id: 3, estado: 'En proceso', servicios: [{ id: 1, nombre: 'Original', subtotal: 100, cantidad: 1 }], repuestos: [], historial: [], transiciones: [], totales: { total: 100 } };
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear();
  api.listar.mockResolvedValue({ data: [] });
  api.obtener.mockResolvedValue({ data: orden });
  getServicios.mockResolvedValue({ data: [{ id: 2, nombre: 'Catálogo', activo: true, precio_base: 200 }] });
});
const abrir = async () => {
  render(<OrdenesTrabajo inicial={{ otId: 7 }} />);
  return screen.findByRole('dialog', { name: 'Orden de trabajo #7' });
};
it('agrega desde el detalle, marca adicional y actualiza total y listado', async () => {
  const user = userEvent.setup();
  api.agregarServicio.mockResolvedValue({ mensaje: 'Adicional registrado', data: { ...orden, servicios: [...orden.servicios, { id: 2, nombre: 'Catálogo', cantidad: 1, subtotal: 200, es_adicional: true }], totales: { total: 300 } } });
  const detalle = await abrir();
  await user.click(within(detalle).getByRole('button', { name: 'Agregar servicio adicional' }));
  await user.selectOptions(await screen.findByLabelText('Servicio'), '0');
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  const actualizado = await screen.findByRole('dialog', { name: 'Orden de trabajo #7' });
  expect(within(actualizado).getByText('Adicional')).toBeInTheDocument();
  expect(within(actualizado).getByText(/300,00/)).toBeInTheDocument();
  expect(api.listar).toHaveBeenCalledTimes(2);
});
it('cancelar formulario vuelve al detalle sin alterar el total', async () => {
  const user = userEvent.setup(); await abrir();
  await user.click(screen.getByRole('button', { name: 'Agregar servicio adicional' }));
  await user.click(await screen.findByRole('button', { name: 'Cancelar' }));
  expect(await screen.findByRole('dialog', { name: 'Orden de trabajo #7' })).toHaveTextContent(/100,00/);
  expect(api.agregarServicio).not.toHaveBeenCalled();
});
it.each(['Pendiente', 'Finalizada', 'Cancelada'])('no ofrece altas en %s', async (estado) => {
  api.obtener.mockResolvedValue({ data: { ...orden, estado } });
  const detalle = await abrir();
  expect(within(detalle).queryByRole('button', { name: 'Agregar servicio adicional' })).not.toBeInTheDocument();
  expect(within(detalle).queryByRole('button', { name: 'Agregar repuesto adicional' })).not.toBeInTheDocument();
});
it('permite recuperar UUID pendiente aun si la OT fue finalizada', async () => {
  localStorage.setItem('scrum24:pendiente:7:servicio', JSON.stringify({ etiqueta: 'Catálogo', datos: { solicitud_id: 'b1b08ad2-45d7-4da2-bafd-87475d6c2177', servicio_id: 2, cantidad: 1, precio_unitario_esperado: 200 } }));
  api.obtener.mockResolvedValue({ data: { ...orden, estado: 'Finalizada' } });
  const user = userEvent.setup(); await abrir();
  await user.click(screen.getByRole('button', { name: 'Recuperar solicitud de servicio pendiente' }));
  expect(await screen.findByRole('button', { name: 'Reintentar misma solicitud' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Servicio')).not.toBeInTheDocument();
});
it('muestra repuesto adicional con CUIT y explica su consumo pendiente', async () => {
  api.obtener.mockResolvedValue({ data: { ...orden, repuestos: [{ id: 3, codigo_repuesto: 'R1', descripcion: 'Filtro', cuit_proveedor: '30000000001', es_adicional: true, stock_descontado: false, cantidad: 2, subtotal: 300 }] } });
  const detalle = await abrir();
  expect(within(detalle).getByText('Adicional')).toBeInTheDocument();
  expect(within(detalle).getByText('CUIT 30000000001')).toBeInTheDocument();
  expect(within(detalle).getByText(/pendientes se descuentan al cerrar y entregar/)).toBeInTheDocument();
});
it('agrupa los consumos del detalle sin cambiar el total general ni las líneas recibidas', async () => {
  const repuestos = [
    { id: 1, codigo_repuesto: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', precio_unitario_historico: 150, cantidad: 2, subtotal: 300, es_adicional: true },
    { id: 2, codigo_repuesto: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', precio_unitario_historico: 150, cantidad: 4, subtotal: 600, es_adicional: true },
  ];
  api.obtener.mockResolvedValue({ data: { ...orden, repuestos, totales: { total: 1000 } } });
  const antes = JSON.stringify(repuestos), user = userEvent.setup();
  const detalle = await abrir();
  const tabla = within(detalle).getByRole('table', { name: 'Repuestos e insumos de la OT' });
  expect(within(tabla).getAllByRole('row')).toHaveLength(2);
  expect(within(tabla).getAllByRole('cell')[1]).toHaveTextContent(/^6$/);
  expect(within(tabla).getAllByRole('cell')[2]).toHaveTextContent(/900,00/);
  const total = within(detalle).getByText('Total').parentElement;
  expect(total).toHaveTextContent(/1.000,00/);
  await user.click(within(tabla).getByText('Ver 2 consumos de A7'));
  expect(total).toHaveTextContent(/1.000,00/);
  expect(JSON.stringify(repuestos)).toBe(antes);
  expect(api.agregarRepuesto).not.toHaveBeenCalled(); expect(api.actualizarEstado).not.toHaveBeenCalled();
});
it('selecciona por teclado el proveedor exacto y confirma sin cambiar el UUID al reintentar', async () => {
  listarRepuestos.mockResolvedValue({ data: [
    { codigo: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', activo: true, unidad_medida: 'Unidad', es_fraccionable: false, stock_actual: 10, precio_venta_unidad: 150 },
    { codigo: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000002', activo: true, unidad_medida: 'Litro', es_fraccionable: true, stock_actual: 10, precio_venta_unidad: 170 },
  ] });
  api.agregarRepuesto.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ mensaje: 'Adicional registrado', data: orden });
  const user = userEvent.setup(); await abrir();
  await user.click(screen.getByRole('button', { name: 'Agregar repuesto adicional' }));
  const campo = await screen.findByRole('combobox', { name: 'Repuesto' });
  await user.type(campo, 'a7 30000000002 litro');
  await user.keyboard('{ArrowDown}{Enter}');
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  const inicial = api.agregarRepuesto.mock.calls[0][1];
  expect(inicial).toMatchObject({ codigo_repuesto: 'A7', cuit_proveedor: '30000000002', cantidad: 1, precio_unitario_esperado: 170, unidad_medida_esperada: 'Litro', es_fraccionable_esperado: true });
  await user.click(await screen.findByRole('button', { name: 'Reintentar misma solicitud' }));
  expect(api.agregarRepuesto.mock.calls[1][1]).toEqual(inicial);
  expect(await screen.findByRole('dialog', { name: 'Orden de trabajo #7' })).toBeInTheDocument();
});
