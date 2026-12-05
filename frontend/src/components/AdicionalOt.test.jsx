import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import AdicionalOt from './AdicionalOt';
import { getServicios } from '../services/servicioService';
import { listarRepuestos } from '../services/repuestoService';
import { ordenTrabajoService as api } from '../services/ordenTrabajoService';
vi.mock('../services/servicioService', () => ({ getServicios: vi.fn() }));
vi.mock('../services/repuestoService', () => ({ listarRepuestos: vi.fn() }));
vi.mock('../services/ordenTrabajoService', () => ({ ordenTrabajoService: { agregarServicio: vi.fn(), agregarRepuesto: vi.fn() } }));
const r = { codigo: 'R1', cuit_proveedor: '30000000001', descripcion: 'Filtro', activo: true, precio_venta_unidad: '150.00', stock_actual: '10.00', unidad_medida: 'Unidad', es_fraccionable: false };
const s = { id: 2, nombre: 'Cambio de aceite', precio_base: '1000.00', activo: true };
const clave = (tipo = 'servicio') => `scrum24:pendiente:7:${tipo}`;
let cerrar, guardado;
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear(); cerrar = vi.fn(); guardado = vi.fn();
  getServicios.mockResolvedValue({ data: [s, { ...s, id: 3, nombre: 'Inactivo', activo: false }] });
  listarRepuestos.mockResolvedValue({ data: [r, { ...r, cuit_proveedor: '30000000002' }] });
  api.agregarServicio.mockResolvedValue({ data: { id: 7 }, mensaje: 'Adicional registrado' });
  api.agregarRepuesto.mockResolvedValue({ data: { id: 7 }, mensaje: 'Adicional registrado' });
});
const abrir = async (tipo = 'servicio') => {
  render(<AdicionalOt ordenId={7} tipo={tipo} onClose={cerrar} onSaved={guardado} />);
  await screen.findByLabelText(tipo === 'servicio' ? 'Servicio' : 'Repuesto');
  const user = userEvent.setup();
  if (tipo === 'repuesto') await user.click(screen.getByRole('combobox', { name: 'Repuesto' }));
  return user;
};
const elegirRepuesto = async (user, indice = 0) => {
  await user.click(screen.getByRole('combobox', { name: 'Repuesto' }));
  await user.click(screen.getAllByRole('option')[indice]);
};
const revisar = async (user, tipo = 'servicio', cantidad = '2') => {
  if (tipo === 'servicio') await user.selectOptions(screen.getByLabelText('Servicio'), '0');
  else await elegirRepuesto(user);
  await user.clear(screen.getByLabelText('Cantidad'));
  await user.type(screen.getByLabelText('Cantidad'), cantidad);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
};
it('selección y cantidad calculan estimación; no envía antes de confirmar', async () => {
  const user = await abrir();
  expect(screen.queryByRole('option', { name: 'Inactivo' })).not.toBeInTheDocument();
  await revisar(user);
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent(/Subtotal a confirmar:.*2.000/);
  expect(api.agregarServicio).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarServicio).toHaveBeenCalledWith(7, expect.objectContaining({ servicio_id: 2, cantidad: 2, precio_unitario_esperado: 1000, solicitud_id: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
  expect(guardado).toHaveBeenCalled();
  expect(localStorage.getItem(clave())).toBeNull();
});
it('mismo código con dos proveedores es seleccionable por CUIT', async () => {
  const user = await abrir('repuesto');
  expect(screen.getByRole('option', { name: /CUIT 30000000001/ })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: /CUIT 30000000002/ })).toBeInTheDocument();
  await elegirRepuesto(user, 1);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarRepuesto).toHaveBeenCalledWith(7, expect.objectContaining({ codigo_repuesto: 'R1', cuit_proveedor: '30000000002', unidad_medida_esperada: 'Unidad', es_fraccionable_esperado: false }));
});
it('volver y cancelar no escriben', async () => {
  const user = await abrir(); await revisar(user);
  await user.click(screen.getByRole('button', { name: 'Volver sin guardar' }));
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(cerrar).toHaveBeenCalled(); expect(api.agregarServicio).not.toHaveBeenCalled();
});
it.each(['0', '-1', '0.5', '1.001', '100000000'])('servicio rechaza cantidad %s', async (n) => {
  const user = await abrir(); await revisar(user, 'servicio', n);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(api.agregarServicio).not.toHaveBeenCalled();
});
it('requiere selección', async () => {
  const user = await abrir(); await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Seleccione');
});
it('stock insuficiente y fracciones de no fraccionable se rechazan', async () => {
  const user = await abrir('repuesto'); await revisar(user, 'repuesto', '11');
  expect(screen.getByRole('alert')).toHaveTextContent('Stock insuficiente. Disponible: 10 Unidad.');
  await revisar(user, 'repuesto', '0.5');
  expect(screen.getByRole('alert')).toHaveTextContent('entera');
  expect(api.agregarRepuesto).not.toHaveBeenCalled();
});
it('admite cantidades fraccionarias según unidad', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, es_fraccionable: true, unidad_medida: 'Litro' }] });
  const user = await abrir('repuesto'); await revisar(user, 'repuesto', '0.25');
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent('0.25 Litro');
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarRepuesto).toHaveBeenCalledWith(7, expect.objectContaining({ cantidad: 0.25, es_fraccionable_esperado: true }));
});
it('precio cambiado muestra nuevo importe y exige otra confirmación con nuevo UUID', async () => {
  api.agregarServicio.mockRejectedValueOnce({ response: { status: 409, data: { codigo: 'PRECIO_CAMBIADO', mensaje: 'El precio cambió. Revise el nuevo importe.', precio_unitario_actual: 1200 } } });
  const user = await abrir(); await revisar(user);
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('precio cambió');
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent(/Subtotal a confirmar:.*2.400/);
  expect(api.agregarServicio).toHaveBeenCalledTimes(1);
  const primero = api.agregarServicio.mock.calls[0][1];
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarServicio.mock.calls[1][1].precio_unitario_esperado).toBe(1200);
  expect(api.agregarServicio.mock.calls[1][1].solicitud_id).not.toBe(primero.solicitud_id);
});
it('timeout y recarga conservan exactamente el UUID y cuerpo; no necesita catálogo al recuperar', async () => {
  api.agregarServicio.mockRejectedValueOnce(new Error('timeout'));
  const user = await abrir(); await revisar(user); await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('misma solicitud');
  const primera = api.agregarServicio.mock.calls[0][1];
  await user.click(screen.getByRole('button', { name: 'Reintentar misma solicitud' }));
  expect(api.agregarServicio.mock.calls[1][1]).toEqual(primera);
  expect(guardado).toHaveBeenCalled();
});
it('recupera solicitud pendiente aun con catálogo caído', async () => {
  const datos = { solicitud_id: 'b1b08ad2-45d7-4da2-bafd-87475d6c2177', servicio_id: 2, cantidad: 2, precio_unitario_esperado: 1000 };
  localStorage.setItem(clave(), JSON.stringify({ datos, etiqueta: 'Cambio de aceite' }));
  getServicios.mockRejectedValue(new Error('sin red'));
  render(<AdicionalOt ordenId={7} tipo="servicio" onClose={cerrar} onSaved={guardado} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Reintentar misma solicitud' }));
  expect(api.agregarServicio).toHaveBeenCalledWith(7, datos);
  expect(getServicios).not.toHaveBeenCalled();
});
it('doble clic no duplica la solicitud en curso', async () => {
  let resolver; api.agregarServicio.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  const user = await abrir(); await revisar(user);
  await user.dblClick(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarServicio).toHaveBeenCalledTimes(1);
  await act(async () => resolver({ data: { id: 7 } }));
});
it('rechazo definitivo permite corregir; UUID conflictivo se conserva', async () => {
  api.agregarServicio.mockRejectedValueOnce({ response: { status: 400, data: { mensaje: 'Cantidad inválida' } } });
  const user = await abrir(); await revisar(user); await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(await screen.findByLabelText('Cantidad')).toBeInTheDocument();
  expect(localStorage.getItem(clave())).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  api.agregarServicio.mockRejectedValueOnce({ response: { status: 409, data: { codigo: 'SOLICITUD_CONFLICTO', mensaje: 'UUID en conflicto' } } });
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('UUID en conflicto');
  expect(localStorage.getItem(clave())).not.toBeNull();
});
it('fallo al persistir UUID impide enviar', async () => {
  const user = await abrir(); await revisar(user);
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('sin espacio'); });
  try {
    await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se enviaron cambios');
    expect(api.agregarServicio).not.toHaveBeenCalled();
  } finally { spy.mockRestore(); }
});
it('JSON corrupto o carga fallida bloquean nueva solicitud', async () => {
  localStorage.setItem(clave(), '{');
  render(<AdicionalOt ordenId={7} tipo="servicio" onClose={cerrar} onSaved={guardado} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('recuperar');
  expect(screen.queryByRole('button', { name: 'Confirmar adicional' })).not.toBeInTheDocument();
});
it('catálogo fallido informa error y no habilita envío', async () => {
  getServicios.mockRejectedValue(new Error('sin red'));
  render(<AdicionalOt ordenId={7} tipo="servicio" onClose={cerrar} onSaved={guardado} />);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(api.agregarServicio).not.toHaveBeenCalled();
});
it('genera UUID v4 con getRandomValues si randomUUID no está disponible', async () => {
  const original = crypto; vi.stubGlobal('crypto', { getRandomValues: original.getRandomValues.bind(original) });
  try {
    const user = await abrir(); await revisar(user); await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
    await waitFor(() => expect(guardado).toHaveBeenCalled());
    expect(api.agregarServicio.mock.calls[0][1].solicitud_id).toMatch(UUID_V4);
  } finally { vi.unstubAllGlobals(); }
});
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

it('explica que el repuesto adicional se descuenta al cerrar y entregar', async () => {
  const usuario = await abrir('repuesto');
  await revisar(usuario, 'repuesto');
  expect(screen.getByText(/Los repuestos adicionales se descontarán al cerrar y entregar la OT/)).toBeInTheDocument();
  expect(screen.queryByText(/descuenta el stock al confirmar/)).not.toBeInTheDocument();
});

// jsdom no ejecuta las flechas de un input number al simular ArrowUp/ArrowDown.
// Usar el algoritmo nativo stepUp/stepDown y emitir input, como hace el navegador.
const escalonar = (campo, direccion) => act(() => {
  campo[direccion === 'subir' ? 'stepUp' : 'stepDown']();
  fireEvent.input(campo);
});

it.each(['servicio', 'repuesto'])('%s entero: flechas 1 → 2 → 3 y regreso a 1, sin desplazar a .01', async (tipo) => {
  const user = await abrir(tipo);
  if (tipo === 'servicio') await user.selectOptions(screen.getByLabelText('Servicio'), '0');
  else await elegirRepuesto(user);
  const campo = screen.getByRole('spinbutton', { name: 'Cantidad' });
  expect(campo).toHaveAttribute('type', 'number');
  expect(campo).toHaveAttribute('min', '1');
  expect(campo).toHaveAttribute('step', '1');
  expect(campo).toHaveValue(1);
  escalonar(campo, 'subir'); expect(campo).toHaveValue(2);
  escalonar(campo, 'subir'); expect(campo).toHaveValue(3);
  escalonar(campo, 'bajar'); expect(campo).toHaveValue(2);
  escalonar(campo, 'bajar'); expect(campo).toHaveValue(1);
  escalonar(campo, 'bajar'); expect(campo).toHaveValue(1);
  escalonar(campo, 'subir');
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent('Cantidad: 2');
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(tipo === 'servicio' ? api.agregarServicio : api.agregarRepuesto).toHaveBeenCalledWith(7, expect.objectContaining({ cantidad: 2 }));
});
it('repuesto fraccionable: pasos de 0.01, mínimo positivo y cantidad enviada iguales a lo mostrado', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, es_fraccionable: true, unidad_medida: 'Litro' }] });
  const user = await abrir('repuesto');
  await elegirRepuesto(user);
  const campo = screen.getByLabelText('Cantidad');
  expect(campo).toHaveAttribute('min', '0.01');
  expect(campo).toHaveAttribute('step', '0.01');
  await user.clear(campo); await user.type(campo, '0.01');
  escalonar(campo, 'bajar'); expect(campo).toHaveValue(0.01);
  escalonar(campo, 'subir'); expect(campo).toHaveValue(0.02);
  escalonar(campo, 'subir'); expect(campo).toHaveValue(0.03);
  escalonar(campo, 'bajar'); expect(campo).toHaveValue(0.02);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent('Cantidad: 0.02 Litro');
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarRepuesto).toHaveBeenCalledWith(7, expect.objectContaining({ cantidad: 0.02, es_fraccionable_esperado: true }));
});

it.each([
  ['servicio', false, '0', 'Ingresá una cantidad entera mayor que 0.'],
  ['servicio', false, '-1', 'Ingresá una cantidad entera mayor que 0.'],
  ['servicio', false, '1.5', 'Ingresá una cantidad entera mayor que 0.'],
  ['servicio', false, '1.001', 'Ingresá una cantidad entera mayor que 0.'],
  ['repuesto', false, '0', 'Este repuesto solo permite unidades enteras mayores que 0.'],
  ['repuesto', false, '-1', 'Este repuesto solo permite unidades enteras mayores que 0.'],
  ['repuesto', false, '1.5', 'Este repuesto solo permite unidades enteras mayores que 0.'],
  ['repuesto', false, '1.001', 'Este repuesto solo permite unidades enteras mayores que 0.'],
  ['repuesto', true, '0', 'Ingresá una cantidad mayor que 0, con hasta dos decimales.'],
  ['repuesto', true, '-1', 'Ingresá una cantidad mayor que 0, con hasta dos decimales.'],
  ['repuesto', true, '0.001', 'Ingresá una cantidad mayor que 0, con hasta dos decimales.'],
])('%s fraccionable=%s rechaza %s con mensaje específico y sin subtotal monetario', async (tipo, es_fraccionable, cantidad, mensaje) => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, es_fraccionable }] });
  const user = await abrir(tipo); await revisar(user, tipo, cantidad);
  expect(screen.getByRole('alert')).toHaveTextContent(mensaje);
  expect(screen.getByText('Subtotal estimado: —')).toBeInTheDocument();
  expect(screen.getByRole('spinbutton', { name: 'Cantidad' })).toHaveAttribute('aria-invalid', 'true');
  expect(screen.queryByRole('region', { name: 'Confirmación del adicional' })).not.toBeInTheDocument();
  expect(api.agregarServicio).not.toHaveBeenCalled(); expect(api.agregarRepuesto).not.toHaveBeenCalled();
});
it.each([['servicio', false, '99.999.999'], ['repuesto', false, '99.999.999'], ['repuesto', true, '99.999.999,99']])('%s fraccionable=%s distingue desborde del máximo de otros errores', async (tipo, es_fraccionable, maximo) => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, es_fraccionable }] });
  const user = await abrir(tipo); await revisar(user, tipo, '100000000');
  expect(screen.getByRole('alert')).toHaveTextContent(`La cantidad máxima permitida es ${maximo}.`);
  expect(screen.getByText('Subtotal estimado: —')).toBeInTheDocument();
});
it('cantidad vacía no se cotiza como cero y puede corregirse sin perder la selección', async () => {
  const user = await abrir();
  await user.selectOptions(screen.getByLabelText('Servicio'), '0');
  const campo = screen.getByLabelText('Cantidad');
  await user.clear(campo);
  expect(screen.getByText('Subtotal estimado: —')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Ingresá una cantidad entera mayor que 0.');
  await user.type(campo, '2');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Servicio')).toHaveValue('0');
  expect(screen.getByText(/Subtotal estimado:/)).toHaveTextContent(/2.000,00/);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Volver sin guardar' }));
  expect(screen.getByLabelText('Cantidad')).toHaveValue(2);
  expect(api.agregarServicio).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarServicio).toHaveBeenCalledWith(7, expect.objectContaining({ servicio_id: 2, cantidad: 2 }));
});
it('corregir de -1 a una cantidad válida elimina el error y no cambia la cantidad al enviar', async () => {
  const user = await abrir(); await revisar(user, 'servicio', '-1');
  const campo = screen.getByLabelText('Cantidad');
  await user.clear(campo); await user.type(campo, '3');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText(/Subtotal estimado:/)).toHaveTextContent(/3.000,00/);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('region', { name: 'Confirmación del adicional' })).toHaveTextContent('Cantidad: 3');
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarServicio).toHaveBeenCalledWith(7, expect.objectContaining({ cantidad: 3 }));
});
it('stock insuficiente muestra disponibilidad fraccionaria y oculta el subtotal', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, es_fraccionable: true, unidad_medida: 'Litro', stock_actual: '0.25' }] });
  const user = await abrir('repuesto'); await revisar(user, 'repuesto', '0.26');
  expect(screen.getByRole('alert')).toHaveTextContent('Stock insuficiente. Disponible: 0,25 Litro.');
  expect(screen.getByText('Subtotal estimado: —')).toBeInTheDocument();
});
it('pasar de artículo fraccionable a entero revalida sin redondear silenciosamente', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, codigo: 'L1', es_fraccionable: true }, r] });
  const user = await abrir('repuesto');
  await elegirRepuesto(user);
  await user.clear(screen.getByLabelText('Cantidad')); await user.type(screen.getByLabelText('Cantidad'), '0.5');
  await elegirRepuesto(user, 1);
  expect(screen.getByLabelText('Cantidad')).toHaveValue(0.5);
  expect(screen.getByLabelText('Cantidad')).toHaveAttribute('min', '1');
  expect(screen.getByLabelText('Cantidad')).toHaveAttribute('step', '1');
  expect(screen.getByText('Subtotal estimado: —')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Este repuesto solo permite unidades enteras mayores que 0.');
  expect(api.agregarRepuesto).not.toHaveBeenCalled();
});
it('selector identifica código, descripción, CUIT, unidad, stock y venta sin agrupar artículos', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, codigo: 'A11', descripcion: 'Aceite' }, { ...r, codigo: 'A13', descripcion: 'Aceite', unidad_medida: 'Litro', stock_actual: '0.25', es_fraccionable: true }] });
  await abrir('repuesto');
  const a11 = screen.getByRole('option', { name: /^A11 · Aceite/ });
  const a13 = screen.getByRole('option', { name: /^A13 · Aceite/ });
  expect(a11).toHaveTextContent('CUIT 30000000001 · Unidad');
  expect(a11).toHaveTextContent(/Disponible 10 · Venta.*150,00/);
  expect(a13).toHaveTextContent('CUIT 30000000001 · Litro');
  expect(a13).toHaveTextContent(/Disponible 0,25 · Venta.*150,00/);
  expect(screen.getAllByRole('option')).toHaveLength(2);
});
it('la revisión del repuesto no arrastra el precio anterior de la etiqueta del selector', async () => {
  api.agregarRepuesto.mockRejectedValueOnce({ response: { status: 409, data: { codigo: 'PRECIO_CAMBIADO', mensaje: 'El precio cambió. Revise el nuevo importe.', precio_unitario_actual: 200 } } });
  const user = await abrir('repuesto'); await revisar(user, 'repuesto', '2');
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  await screen.findByRole('alert');
  const revision = screen.getByRole('region', { name: 'Confirmación del adicional' });
  expect(revision).toHaveTextContent('R1 · Filtro · CUIT 30000000001');
  expect(revision).toHaveTextContent(/Precio unitario:.*200,00/);
  expect(revision).toHaveTextContent(/Subtotal a confirmar:.*400,00/);
  expect(revision).not.toHaveTextContent(/150,00/);
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarRepuesto.mock.calls[1][1]).toMatchObject({ cantidad: 2, precio_unitario_esperado: 200 });
});
it('buscar combina código, descripción, CUIT y unidad sin cambiar el índice ni la identidad enviada', async () => {
  listarRepuestos.mockResolvedValue({ data: [{ ...r, codigo: 'A11', descripcion: 'Aceite' }, { ...r, codigo: 'A13', descripcion: 'Aceite', cuit_proveedor: '30000000002', unidad_medida: 'Litro', es_fraccionable: true }] });
  const user = await abrir('repuesto');
  await user.type(screen.getByRole('combobox', { name: 'Repuesto' }), '  a13 ACEITE 30000000002 litro  ');
  expect(screen.queryByRole('option', { name: /^A11/ })).not.toBeInTheDocument();
  const opcion = screen.getByRole('option', { name: /^A13/ });
  await user.click(opcion);
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar adicional' }));
  expect(api.agregarRepuesto).toHaveBeenCalledWith(7, expect.objectContaining({ codigo_repuesto: 'A13', cuit_proveedor: '30000000002', cantidad: 1 }));
  expect(listarRepuestos).toHaveBeenCalledTimes(1);
});
it('cambiar la búsqueda limpia la selección para no enviar un artículo oculto', async () => {
  const user = await abrir('repuesto');
  await elegirRepuesto(user);
  await user.clear(screen.getByRole('combobox', { name: 'Repuesto' }));
  await user.type(screen.getByRole('combobox', { name: 'Repuesto' }), 'NO-EXISTE');
  expect(screen.getByLabelText('Repuesto')).toHaveValue('NO-EXISTE');
  expect(screen.getByText('No hay repuestos que coincidan con la búsqueda.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Revisar adicional' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Seleccione un concepto');
  expect(api.agregarRepuesto).not.toHaveBeenCalled();
  await user.clear(screen.getByRole('combobox', { name: 'Repuesto' }));
  expect(screen.getAllByRole('option')).toHaveLength(2);
});
