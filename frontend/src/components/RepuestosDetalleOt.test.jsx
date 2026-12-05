import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import RepuestosDetalleOt from './RepuestosDetalleOt';

const linea = (extra = {}) => ({ id: 1, numero_item: 1, codigo_repuesto: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', precio_unitario_historico: '150.00', cantidad: 2, subtotal: 300, es_adicional: true, solicitud_id: 'b1b08ad2-45d7-4da2-bafd-87475d6c2177', createdAt: '2026-11-09T12:00:00Z', ...extra });
const filas = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
it('agrupa dos consumos A7 de 2 y 4 en una fila con 6 y $900 sin mutar sus datos', () => {
  const repuestos = Object.freeze([Object.freeze(linea()), Object.freeze(linea({ id: 2, numero_item: 2, cantidad: 4, subtotal: 600, solicitud_id: 'e23543fb-90e5-4aae-9b94-746d057fe88f', createdAt: '2026-11-09T13:00:00Z' }))]);
  const antes = JSON.stringify(repuestos); render(<RepuestosDetalleOt repuestos={repuestos} />);
  expect(filas()).toHaveLength(1);
  const celdas = within(filas()[0]).getAllByRole('cell');
  expect(celdas[1]).toHaveTextContent(/^6$/); expect(celdas[2]).toHaveTextContent(/900,00/);
  expect(JSON.stringify(repuestos)).toBe(antes);
});
it('suma centésimas y subtotales persistidos sin recalcular ni introducir redondeo binario', () => {
  render(<RepuestosDetalleOt repuestos={[linea({ cantidad: '0.10', subtotal: '0.10', precio_unitario_historico: '0.33' }), linea({ id: 2, cantidad: '0.20', subtotal: '0.20', precio_unitario_historico: 0.33 })]} />);
  const celdas = within(filas()[0]).getAllByRole('cell');
  expect(celdas[1]).toHaveTextContent(/^0,3$/); expect(celdas[2]).toHaveTextContent(/0,30/);
});
it.each([{ codigo_repuesto: 'OTRO' }, { cuit_proveedor: '30000000002' }, { precio_unitario_historico: '160.00' }, { es_adicional: false }])('mantiene grupos separados al diferir %p', (extra) => {
  render(<RepuestosDetalleOt repuestos={[linea(), linea({ id: 2, ...extra })]} />);
  expect(filas()).toHaveLength(2);
});
it('originales y adicionales llevan identificación explícita y no se mezclan', () => {
  render(<RepuestosDetalleOt repuestos={[linea({ es_adicional: false }), linea({ id: 2 }), linea({ id: 3, cantidad: 4, subtotal: 600 })]} />);
  expect(filas()).toHaveLength(2);
  expect(within(filas()[0]).getByText('Original')).toBeInTheDocument();
  expect(within(filas()[1]).getByText('Adicional')).toBeInTheDocument();
  expect(within(filas()[0]).getAllByRole('cell')[1]).toHaveTextContent(/^2$/);
  expect(within(filas()[1]).getAllByRole('cell')[1]).toHaveTextContent(/^6$/);
});
it('permite expandir y contraer los consumos con sus cantidades, subtotales, ítems y fechas', async () => {
  const user = userEvent.setup();
  render(<RepuestosDetalleOt repuestos={[linea(), linea({ id: 2, numero_item: 2, cantidad: 4, subtotal: 600, createdAt: '2026-11-09T13:00:00Z' })]} />);
  const detalle = screen.getByText('Ver 2 consumos de A7').closest('details');
  expect(detalle).not.toHaveAttribute('open');
  expect(screen.getByRole('list')).not.toBeVisible();
  await user.click(screen.getByText('Ver 2 consumos de A7'));
  const consumos = screen.getByRole('list', { name: 'Consumos de A7, CUIT 30000000001' });
  expect(detalle).toHaveAttribute('open');
  expect(consumos).toBeVisible();
  expect(within(consumos).getAllByRole('listitem')).toHaveLength(2);
  expect(consumos).toHaveTextContent(/Ítem 1 · Adicional · Aceite/);
  expect(consumos).toHaveTextContent(/Cantidad: 2 · Subtotal:.*300,00/);
  expect(consumos).toHaveTextContent(/Cantidad: 4 · Subtotal:.*600,00/);
  expect(within(consumos).getAllByText(/Registrado:/)).toHaveLength(2);
  await user.click(screen.getByText('Ver 2 consumos de A7'));
  expect(detalle).not.toHaveAttribute('open');
  expect(consumos).not.toBeVisible();
});
it('si falta precio o clave histórica conserva cada línea independiente', () => {
  render(<RepuestosDetalleOt repuestos={[linea({ precio_unitario_historico: undefined }), linea({ id: 2, precio_unitario_historico: undefined })]} />);
  expect(filas()).toHaveLength(2);
});
