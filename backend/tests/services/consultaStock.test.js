jest.mock('../../src/services/reservaStockService', () => ({ reservasPorArticulo: jest.fn(async () => new Map()), conDisponibilidad: (a) => a, listarReservas: jest.fn(async () => []), reservadoDe: () => 0n, disponibleDe: (a) => { const [e, d = ''] = String(a.stock_actual).split('.'); return BigInt(e) * 100n + BigInt(d.padEnd(2, '0')); } }));
jest.mock('../../src/config/database', () => ({}));
jest.mock('../../src/models/Repuesto_Insumo', () => ({ findAll: jest.fn() }));
jest.mock('../../src/services/preciosRepuestoService', () => ({}));
const { consultarStock, validarConsultaStock, estadoDeStock } = require('../../src/services/consultaStockService');
const { listarRepuestosInsumos } = require('../../src/controllers/repuestoController');
const Repuesto = require('../../src/models/Repuesto_Insumo');
const articulo = (codigo, actual, minimo, extra = {}) => ({ codigo, cuit_proveedor: '20123456789', descripcion: codigo, stock_actual: String(actual), stock_minimo: String(minimo), unidad_medida: 'Unidad', es_fraccionable: false, activo: true, ...extra });
const casos = [articulo('A', 6, 2), articulo('B', 2, 5), articulo('C', 3, 3), articulo('D', 0, 2), articulo('E', 0, 0), articulo('F', 0.75, 1.25, { es_fraccionable: true, unidad_medida: 'Litros' }), articulo('G', 0, 1, { activo: false }), articulo('A', 0, 2, { cuit_proveedor: '20999999999' })];
const consulta = (q = {}) => consultarStock(casos, validarConsultaStock(q));
test.each([[6, 2, 'disponible'], [2, 5, 'reponer'], [3, 3, 'reponer'], [0, 2, 'sin_stock'], [0, 0, 'sin_stock'], [0.75, 1.25, 'reponer'], [1.26, 1.25, 'disponible']])('clasifica actual %p y mínimo %p como %p', (a, m, e) => expect(estadoDeStock(articulo('X', a, m))).toBe(e));
test('lista activos, conserva ambas claves y cantidades decimales sin sumar proveedores', () => {
  const r = consulta(); expect(r.data).toHaveLength(7); expect(r.data.some(a => a.codigo === 'G')).toBe(false);
  expect(r.data.filter(a => a.codigo === 'A')).toHaveLength(2);
  expect(r.data.find(a => a.codigo === 'F')).toMatchObject({ stock_actual: '0.75', stock_minimo: '1.25', unidad_medida: 'Litros', es_fraccionable: true });
});
test('resumen cuenta artículos y agotados están incluidos en reposición', () => {
  expect(consulta().resumen).toEqual({ total: 7, disponibles: 1, necesitan_reposicion: 6, sin_stock: 3 });
});
test.each([['disponible', 1], ['reponer', 6], ['sin_stock', 3]])('filtra %s con %p artículos y resumen previo al estado', (estado, n) => {
  const r = consulta({ estado }); expect(r.data).toHaveLength(n); expect(r.total_filtrados).toBe(n); expect(r.resumen.total).toBe(7);
});
test('busca código, descripción y CUIT sin distinguir mayúsculas', () => {
  expect(consulta({ buscar: ' a ' }).data).toHaveLength(2);
  expect(consultarStock([articulo('X', 2, 1, { descripcion: 'Filtro de ACEITE' })], validarConsultaStock({ buscar: 'aceite' })).data).toHaveLength(1);
  expect(consulta({ buscar: '20999999999' }).data).toHaveLength(1);
  expect(consulta({ buscar: 'inexistente' }).resumen).toEqual({ total: 0, disponibles: 0, necesitan_reposicion: 0, sin_stock: 0 });
});
test('prioriza agotados, luego reposición positiva, luego disponibles', () => {
  expect(consulta({ orden: 'reposicion' }).data.map(r => r.estado_stock)).toEqual(['sin_stock','sin_stock','sin_stock','reponer','reponer','reponer','disponible']);
  expect(consulta({ orden: 'codigo' }).data.slice(0,2).map(r => r.cuit_proveedor)).toEqual(['20123456789','20999999999']);
});
test('consultar no muta artículos ni orden original', () => {
  const antes = JSON.stringify(casos); consulta({ orden: 'reposicion' }); expect(JSON.stringify(casos)).toBe(antes);
});
test.each([{ estado: 'otro' }, { orden: 'stock' }, { buscar: [] }, { buscar: {} }, { buscar: 'x'.repeat(201) }, { estado: ['reponer'] }])('rechaza consulta inválida %p', q => expect(() => validarConsultaStock(q)).toThrow());
test('GET usa una sola lectura de activos y devuelve metadata sin escrituras', async () => {
  Repuesto.findAll.mockResolvedValue(casos);
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() }, next = jest.fn();
  await listarRepuestosInsumos({ query: { estado: 'reponer' } }, res, next);
  expect(Repuesto.findAll).toHaveBeenCalledWith(expect.objectContaining({ raw: true, where: { activo: true } }));
  expect(res.status).toHaveBeenCalledWith(200); expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, total_filtrados: 6 })); expect(next).not.toHaveBeenCalled();
});
