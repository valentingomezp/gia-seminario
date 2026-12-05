import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RepuestosInsumos from './RepuestoInsumo';
import {
  clasificarRepuesto, listarRepuestosGenerales, listarRepuestos, registrarRepuesto, modificarRepuesto, darDeBajaRepuesto,
  registrarIngresoStock, consultarRepuesto, consultarRecargo, consultarHistorialPrecios, actualizarPreciosRepuesto,
} from '../services/repuestoService';

vi.mock('../services/repuestoService', () => ({
  registrarIngresoStock: vi.fn(),
  consultarRepuesto: vi.fn(),
  consultarRecargo: vi.fn(),
  consultarHistorialPrecios: vi.fn(),
  actualizarPreciosRepuesto: vi.fn(),
  guardarRecargo: vi.fn(),
  sugerirPrecio: vi.fn(),
  clasificarRepuesto: vi.fn(),
  listarRepuestosGenerales: vi.fn(),
  listarRepuestos: vi.fn(),
  registrarRepuesto: vi.fn(),
  modificarRepuesto: vi.fn(),
  darDeBajaRepuesto: vi.fn(),
}));

const repuesto = {
  codigo: 'REP-001', cuit_proveedor: '20123456789', descripcion: 'Filtro de aceite',
  es_fraccionable: false, unidad_medida: 'Unidad', stock_actual: '3.00',
  stock_minimo: '5.00', precio_costo_unidad: '100.00', precio_venta_unidad: '180.00',
  activo: true, estado_stock: 'reponer', necesita_reposicion: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  clasificarRepuesto.mockResolvedValue({success:true});
  listarRepuestosGenerales.mockResolvedValue({success:true,data:[]});
  listarRepuestos.mockResolvedValue({ success: true, data: [repuesto], resumen: { total: 1, disponibles: 0, necesitan_reposicion: 1, sin_stock: 0 } });
  registrarRepuesto.mockResolvedValue({ success: true, mensaje: 'Registrado' });
  modificarRepuesto.mockResolvedValue({ success: true, mensaje: 'Actualizado' });
  darDeBajaRepuesto.mockResolvedValue({ success: true, mensaje: 'Baja realizada' });
  consultarRepuesto.mockResolvedValue({ success: true, data: repuesto });
  consultarRecargo.mockResolvedValue({ success: true, data: { porcentaje_recargo: '0.00' } });
  consultarHistorialPrecios.mockResolvedValue({ success: true, data: [] });
});

describe('Módulo Repuestos e Insumos', () => {

it('en Registrar, la unidad de medida se selecciona de un desplegable', async () => {
  const user = userEvent.setup();
  render(<RepuestosInsumos vistaInicial="plano" />);
  await user.click(screen.getByRole('button', { name: 'Registrar repuesto o insumo' }));
  const unidad = screen.getByRole('combobox', { name: /Unidad de medida/ });
  expect(unidad).toBeRequired();
  expect(unidad).toHaveValue('');
  expect(within(unidad).getByRole('option', { name: 'Litros' })).toBeInTheDocument();
  expect(within(unidad).getByRole('option', { name: 'Unidad' })).toBeInTheDocument();
  await user.selectOptions(unidad, 'Litros');
  expect(unidad).toHaveValue('Litros');
});

it('en Modificar, conserva una unidad de medida cargada previamente', async () => {
  const user = userEvent.setup();
  listarRepuestos.mockResolvedValue({
    success: true,
    data: [{ ...repuesto, unidad_medida: 'Bidón' }],
  });
  render(<RepuestosInsumos vistaInicial="plano" />);
  const editar = await screen.findByRole('button', { name: 'Más acciones' });
  await user.click(editar);
  await user.click(screen.getByRole('menuitem', { name: 'Modificar repuesto' }));
  const unidad = within(screen.getByRole('dialog')).getByRole('combobox', { name: /Unidad de medida/ });
  expect(unidad).toHaveValue('Bidón');
  await user.selectOptions(unidad, 'Unidad');
  expect(unidad).toHaveValue('Unidad');
});

  it('muestra catálogo y estado de stock a partir de GET /repuestos', async () => {
    render(<RepuestosInsumos vistaInicial="plano" />);
    expect(await screen.findByRole('button', { name: 'Dar de baja' })).toBeInTheDocument();
    expect(listarRepuestos).toHaveBeenCalled();
    expect(screen.getByText('Reponer')).toBeInTheDocument();
  });

  it('consulta, modifica y da de baja desde la misma pestaña', async () => {
    const user = userEvent.setup();
    render(<RepuestosInsumos vistaInicial="plano" />);
    await screen.findByRole('button', { name: 'Más acciones' });
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    await user.click(screen.getByRole('menuitem', { name: 'Modificar repuesto' }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).queryByLabelText('Precio venta unitario ($)')).not.toBeInTheDocument();
    const descripcion = within(dialogo).getByLabelText('Descripción');
    await user.clear(descripcion);
    await user.type(descripcion, 'Filtro nuevo');
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(modificarRepuesto).toHaveBeenCalledWith(
      'REP-001', '20123456789', expect.objectContaining({ descripcion: 'Filtro nuevo' })
    ));

    expect(modificarRepuesto.mock.calls[0][2]).not.toHaveProperty('stock_actual');
    expect(modificarRepuesto.mock.calls[0][2]).not.toHaveProperty('precio_costo_unidad');
    expect(modificarRepuesto.mock.calls[0][2]).not.toHaveProperty('precio_venta_unidad');
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }));
    const alerta = screen.getByRole('alertdialog');
    await user.click(within(alerta).getByRole('button', { name: 'Sí, dar de baja' }));
    await waitFor(() => expect(darDeBajaRepuesto).toHaveBeenCalledWith('REP-001', '20123456789'));
  });
});

it('abre precios desde el catálogo y actualiza la fila solo al confirmar', async () => {
  const user = userEvent.setup();
  actualizarPreciosRepuesto.mockResolvedValue({ success: true, mensaje: 'Precios actualizados.', data: { ...repuesto, precio_venta_unidad: '210.00' } });
  render(<RepuestosInsumos vistaInicial="plano" />);
  await user.click(await screen.findByRole('button', { name: 'Actualizar precios' }));
  const venta = await screen.findByLabelText('Nuevo precio de venta ($) *');
  await user.clear(venta); await user.type(venta, '210');
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(actualizarPreciosRepuesto).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirmar y guardar' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('table')).toHaveTextContent('210,00');
  expect(screen.getByRole('alert')).toHaveTextContent('Precios actualizados.');
  expect(modificarRepuesto).not.toHaveBeenCalled();
});

const stockDisponible = { ...repuesto, codigo: 'DISP-1', stock_actual: '9.00', estado_stock: 'disponible', necesita_reposicion: false };
const stockCero = { ...repuesto, codigo: 'CERO-1', stock_actual: '0.00', stock_minimo: '0.00', estado_stock: 'sin_stock', necesita_reposicion: true };
const stockDecimal = { ...repuesto, codigo: 'FRAC-1', stock_actual: '0.75', stock_minimo: '1.25', unidad_medida: 'Litros', es_fraccionable: true };
const resumenStock = { total: 4, disponibles: 1, necesitan_reposicion: 3, sin_stock: 1 };
const respuestaStock = (data) => ({ success: true, data, resumen: resumenStock });

describe('SCRUM-51: Catálogo y stock', () => {
  it('muestra cantidades decimales, unidad, punto de reposición, estados y resumen del servidor', async () => {
    listarRepuestos.mockResolvedValue(respuestaStock([repuesto, stockDisponible, stockCero, stockDecimal]));
    render(<RepuestosInsumos vistaInicial="plano" />);
    const tabla = await screen.findByRole('table');
    expect(within(tabla).getByRole('columnheader', { name: 'Punto de reposición' })).toBeInTheDocument();
    const fila = within(tabla).getByText('FRAC-1').closest('tr');
    expect(fila).toHaveTextContent('0,75 Litros'); expect(fila).toHaveTextContent('1,25 Litros');
    expect(within(tabla).getByText('Disponible')).toBeInTheDocument(); expect(within(tabla).getByText('Sin stock')).toBeInTheDocument();
    const resumen = screen.getByRole('region', { name: 'Resumen de stock' });
    expect(within(resumen).getByText('Necesitan reposición').parentElement).toHaveTextContent('3');
    expect(within(resumen).getByText('Agotados').parentElement).toHaveTextContent('1');
    expect(resumen).toHaveTextContent('Incluye artículos sin stock');
  });
  it('filtra sin stock y reposición a través de GET, manteniendo el resumen previo al estado', async () => {
    const user = userEvent.setup();
    listarRepuestos.mockResolvedValueOnce(respuestaStock([repuesto, stockDisponible, stockCero, stockDecimal]));
    render(<RepuestosInsumos vistaInicial="plano" />); await screen.findByRole('table');
    listarRepuestos.mockResolvedValueOnce(respuestaStock([stockCero]));
    await user.selectOptions(screen.getByLabelText('Estado de stock'), 'sin_stock');
    await waitFor(() => expect(listarRepuestos).toHaveBeenLastCalledWith({ buscar: '', estado: 'sin_stock', orden: 'descripcion' }));
    expect(await screen.findByRole('table')).toHaveTextContent('CERO-1'); expect(screen.queryByText('DISP-1')).not.toBeInTheDocument();
    listarRepuestos.mockResolvedValueOnce(respuestaStock([repuesto, stockCero, stockDecimal]));
    await user.selectOptions(screen.getByLabelText('Estado de stock'), 'reponer');
    await waitFor(() => expect(listarRepuestos).toHaveBeenLastCalledWith({ buscar: '', estado: 'reponer', orden: 'descripcion' }));
    expect(await screen.findByRole('table')).toHaveTextContent('CERO-1');
    expect(screen.getByRole('region', { name: 'Resumen de stock' })).toHaveTextContent('Resumen de 4 artículos');
    expect(modificarRepuesto).not.toHaveBeenCalled(); expect(actualizarPreciosRepuesto).not.toHaveBeenCalled();
  });
  it('envía búsqueda al confirmar el formulario y combina búsqueda con el estado', async () => {
    const user = userEvent.setup();render(<RepuestosInsumos vistaInicial="plano" />);await screen.findByRole('table');
    await user.type(screen.getByLabelText('Filtrar repuestos'), ' Filtro ');
    expect(listarRepuestos).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
    await waitFor(() => expect(listarRepuestos).toHaveBeenLastCalledWith({ buscar: 'Filtro', estado: 'todos', orden: 'descripcion' }));
    await user.selectOptions(screen.getByLabelText('Estado de stock'), 'reponer');
    await waitFor(() => expect(listarRepuestos).toHaveBeenLastCalledWith({ buscar: 'Filtro', estado: 'reponer', orden: 'descripcion' }));
    expect(registrarRepuesto).not.toHaveBeenCalled(); expect(darDeBajaRepuesto).not.toHaveBeenCalled();
  });
  it('permite priorizar reposición y presenta el orden recibido', async () => {
    const user = userEvent.setup();render(<RepuestosInsumos vistaInicial="plano" />);await screen.findByRole('table');
    listarRepuestos.mockResolvedValueOnce(respuestaStock([stockCero, repuesto, stockDisponible]));
    await user.selectOptions(screen.getByLabelText('Ordenar artículos'), 'reposicion');
    await waitFor(() => expect(listarRepuestos).toHaveBeenLastCalledWith({ buscar:'',estado:'todos',orden:'reposicion' }));
    const tabla = await screen.findByRole('table');const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas[0]).toHaveTextContent('CERO-1'); expect(filas[1]).toHaveTextContent('REP-001');expect(filas[2]).toHaveTextContent('DISP-1');
  });
  it('conserva dos filas y selecciones para igual código con proveedores distintos', async () => {
    listarRepuestos.mockResolvedValue(respuestaStock([repuesto, { ...stockCero, codigo: repuesto.codigo, cuit_proveedor: '20999999999' }]));
    render(<RepuestosInsumos vistaInicial="plano" />); const tabla = await screen.findByRole('table');
    expect(within(tabla).getAllByText('REP-001')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name:'Actualizar precios' })).toHaveLength(2);
    expect(screen.queryByLabelText(/Seleccionar repuesto/)).not.toBeInTheDocument();
  });
  it('informa consultas vacías y permite recuperarse de un error de carga', async () => {
    const user = userEvent.setup();render(<RepuestosInsumos vistaInicial="plano" />);await screen.findByRole('table');
    listarRepuestos.mockResolvedValueOnce({ success:true,data:[],resumen:{total:0,disponibles:0,necesitan_reposicion:0,sin_stock:0} });
    await user.type(screen.getByLabelText('Filtrar repuestos'), 'inexistente');await user.click(screen.getByRole('button',{name:'Buscar',exact:true}));
    expect(await screen.findByText('No se encontraron repuestos que coincidan con la búsqueda y el estado.')).toBeInTheDocument();
    listarRepuestos.mockRejectedValueOnce({ response:{data:{mensaje:'No se pudo consultar stock.'}} });
    await user.click(screen.getByRole('button',{name:'Actualizar catálogo'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo consultar stock.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    listarRepuestos.mockResolvedValueOnce(respuestaStock([repuesto]));
    await user.click(screen.getByRole('button', { name:'Actualizar catálogo' }));
    expect(await screen.findByRole('table')).toHaveTextContent('REP-001');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

it('descarta una respuesta vieja que llega después de cambiar el filtro de stock', async () => {
  let resolverAnterior;
  listarRepuestos.mockImplementationOnce(() => new Promise((resolve) => { resolverAnterior = resolve; }));
  listarRepuestos.mockResolvedValueOnce(respuestaStock([stockCero]));
  render(<RepuestosInsumos vistaInicial="plano" />); const user = userEvent.setup();
  await user.selectOptions(screen.getByLabelText('Estado de stock'), 'sin_stock');
  expect(await screen.findByRole('table')).toHaveTextContent('CERO-1');
  await act(async () => resolverAnterior(respuestaStock([stockDisponible])));
  expect(screen.getByRole('table')).toHaveTextContent('CERO-1');
  expect(within(screen.getByRole('table')).queryByText('DISP-1')).not.toBeInTheDocument();
});

it('ingreso confirmado recarga el catálogo y los indicadores desde el backend',async()=>{
 const user=userEvent.setup();render(<RepuestosInsumos vistaInicial="plano"/>);await user.click(await screen.findByRole('button',{name:'Ingresar stock'}));
 await user.type(await screen.findByLabelText('Cantidad a ingresar *'),'3');await user.click(screen.getByRole('button',{name:'Previsualizar ingreso'}));
 expect(registrarIngresoStock).not.toHaveBeenCalled();
 registrarIngresoStock.mockResolvedValue({success:true,mensaje:'Ingreso registrado.',data:{stock_resultante:'6.00'}});
 listarRepuestos.mockResolvedValue({success:true,data:[{...repuesto,stock_actual:'6.00',estado_stock:'disponible',necesita_reposicion:false}],resumen:{total:1,disponibles:1,necesitan_reposicion:0,sin_stock:0}});
 await user.click(screen.getByRole('button',{name:'Confirmar ingreso'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 expect(await screen.findByRole('table')).toHaveTextContent('Disponible');
 expect(within(screen.getByRole('region',{name:'Resumen de stock'})).getByText('Necesitan reposición').parentElement).toHaveTextContent('0');
 expect(listarRepuestos).toHaveBeenCalledTimes(2);expect(modificarRepuesto).not.toHaveBeenCalled();
});

it('el catalogo plano conserva busqueda y filtros sin consulta rapida ni selector',async()=>{
 render(<RepuestosInsumos vistaInicial="plano"/>);await screen.findByRole('table');
 expect(screen.queryByText(/Consulta rápida/)).not.toBeInTheDocument();expect(screen.queryByLabelText(/Seleccionar repuesto/)).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:/^Consultar /})).not.toBeInTheDocument();
 expect(screen.getByLabelText('Filtrar repuestos')).toBeInTheDocument();expect(screen.getByLabelText('Estado de stock')).toBeInTheDocument();
 expect(listarRepuestos).toHaveBeenCalledTimes(1);expect(consultarRepuesto).not.toHaveBeenCalled();
});

it('vista plana comparte las cuatro acciones y clasifica con codigo y proveedor completos',async()=>{
 const user=userEvent.setup();listarRepuestos.mockResolvedValue({data:[repuesto,{...repuesto,cuit_proveedor:'20999999999',marca:null,repuesto_general_id:null}]});
 listarRepuestosGenerales.mockResolvedValue({data:[{id:7,nombre:'Filtros',activo:true},{id:8,nombre:'Grupo inactivo',activo:false}]});
 render(<RepuestosInsumos vistaInicial="plano"/>);
 const acciones=await screen.findByRole('group',{name:'Acciones de REP-001 proveedor 20999999999'});
 expect(within(acciones).getAllByRole('button').map(b=>b.getAttribute('aria-label'))).toEqual(['Ingresar stock','Actualizar precios','Dar de baja','Más acciones']);
 await user.click(within(acciones).getByRole('button',{name:'Más acciones'}));await user.click(screen.getByRole('menuitem',{name:'Grupo y marca'}));
 const grupo=await screen.findByLabelText('Repuesto general');await waitFor(()=>expect(grupo).not.toBeDisabled());
 expect(within(grupo).queryByRole('option',{name:'Grupo inactivo'})).not.toBeInTheDocument();
 await user.selectOptions(grupo,'7');await user.type(screen.getByLabelText('Marca'),'Bosch');
 await user.click(screen.getByRole('button',{name:'Guardar clasificación'}));
 await waitFor(()=>expect(clasificarRepuesto).toHaveBeenCalledWith('REP-001','20999999999',{repuesto_general_id:7,marca:'Bosch'}));
 await waitFor(()=>expect(listarRepuestos).toHaveBeenCalledTimes(2));expect(modificarRepuesto).not.toHaveBeenCalled();
});
