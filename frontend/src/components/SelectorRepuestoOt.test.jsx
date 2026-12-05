import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import SelectorRepuestoOt from './SelectorRepuestoOt';

const repuestos = [
  { codigo: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000001', unidad_medida: 'Litro', stock_actual: '10.25', precio_venta_unidad: '150.00' },
  { codigo: 'A7', descripcion: 'Aceite', cuit_proveedor: '30000000002', unidad_medida: 'Unidad', stock_actual: '4', precio_venta_unidad: '160.00' },
  { codigo: 'F1', descripcion: 'Filtro', cuit_proveedor: '30000000001', unidad_medida: 'Unidad', stock_actual: '2', precio_venta_unidad: '300.00' },
];
function Formulario({ onSelect = () => {}, onSubmit = () => {} }) {
  const [value, setValue] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
    <SelectorRepuestoOt repuestos={repuestos} value={value} onChange={(v) => { setValue(v); onSelect(v); }} />
    <label>Cantidad<input type="number" /></label>
    <button type="submit">Revisar</button>
  </form>;
}
it('un único control editable con relaciones ARIA y opciones con stock, unidad, venta y CUIT', async () => {
  const user = userEvent.setup(); render(<Formulario />);
  const campo = screen.getByRole('combobox', { name: 'Repuesto' });
  expect(screen.getAllByRole('combobox')).toHaveLength(1);
  expect(campo).toHaveAttribute('aria-autocomplete', 'list');
  expect(campo).toHaveAttribute('aria-expanded', 'false');
  await user.click(campo);
  const lista = screen.getByRole('listbox', { name: 'Repuestos disponibles' });
  expect(campo).toHaveAttribute('aria-controls', lista.id);
  const opcion = within(lista).getByRole('option', { name: /A7.*30000000001/ });
  expect(opcion).toHaveTextContent('Litro');
  expect(opcion).toHaveTextContent(/Disponible 10,25 · Venta.*150,00/);
});
it.each(['a7', 'ACEITE', '30000000002', 'litro', 'a7 30000000001 litro'])('busca por %s sin confundir variantes', async (busqueda) => {
  const user = userEvent.setup(); render(<Formulario />);
  await user.type(screen.getByRole('combobox'), busqueda);
  const opciones = screen.getAllByRole('option');
  expect(opciones.length).toBeGreaterThan(0);
  expect(opciones.every((o) => o.textContent.includes('A7'))).toBe(true);
  if (busqueda === '30000000002') expect(opciones).toHaveLength(1);
});
it('flechas, Home/End y Enter eligen una opción exacta sin enviar el formulario', async () => {
  const user = userEvent.setup(), onSelect = vi.fn(), onSubmit = vi.fn();
  render(<Formulario onSelect={onSelect} onSubmit={onSubmit} />);
  const campo = screen.getByRole('combobox');
  await user.click(campo); await user.keyboard('{ArrowDown}');
  expect(campo).toHaveFocus();
  expect(campo).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0].id);
  await user.keyboard('{End}');
  expect(campo).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[2].id);
  await user.keyboard('{Home}{ArrowDown}{Enter}');
  expect(onSelect).toHaveBeenLastCalledWith('1');
  expect(campo).toHaveValue('A7 · Aceite · CUIT 30000000002');
  expect(campo).toHaveAttribute('aria-expanded', 'false');
  expect(campo).not.toHaveAttribute('aria-activedescendant');
  expect(onSubmit).not.toHaveBeenCalled();
});
it('ArrowUp desde el inicio apunta al último; Escape cierra sin confirmar y Tab continúa', async () => {
  const user = userEvent.setup(), onSelect = vi.fn(); render(<Formulario onSelect={onSelect} />);
  const campo = screen.getByRole('combobox');
  await user.click(campo); await user.keyboard('{ArrowUp}');
  expect(campo).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[2].id);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(onSelect).not.toHaveBeenCalled();
  await user.keyboard('{ArrowDown}'); expect(screen.getByRole('listbox')).toBeInTheDocument();
  await user.tab(); expect(screen.getByRole('spinbutton')).toHaveFocus();
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(onSelect).not.toHaveBeenCalled();
});
it('escribir después de elegir invalida la selección anterior y solo el nuevo artículo se confirma', async () => {
  const user = userEvent.setup(), onSelect = vi.fn(); render(<Formulario onSelect={onSelect} />);
  const campo = screen.getByRole('combobox');
  await user.click(campo); await user.click(screen.getByRole('option', { name: /F1/ }));
  expect(onSelect).toHaveBeenLastCalledWith('2');
  await user.clear(campo); await user.type(campo, 'A7 30000000002');
  expect(onSelect).toHaveBeenLastCalledWith('');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  await user.keyboard('{ArrowDown}{Enter}');
  expect(onSelect).toHaveBeenLastCalledWith('1');
});
it('sin coincidencias no selecciona ni envía al pulsar Enter', async () => {
  const user = userEvent.setup(), onSelect = vi.fn(), onSubmit = vi.fn(); render(<Formulario onSelect={onSelect} onSubmit={onSubmit} />);
  await user.type(screen.getByRole('combobox'), 'INEXISTENTE'); onSelect.mockClear();
  expect(screen.getByRole('status')).toHaveTextContent('No hay repuestos que coincidan con la búsqueda.');
  await user.keyboard('{ArrowDown}{Enter}');
  expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-activedescendant');
  expect(onSelect).not.toHaveBeenCalled(); expect(onSubmit).not.toHaveBeenCalled();
});
