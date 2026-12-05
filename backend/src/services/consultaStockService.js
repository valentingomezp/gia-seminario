const { errorDeNegocio } = require('../utils/precios');
const ESTADOS = ['todos', 'disponible', 'reponer', 'sin_stock'];
const ORDENES = ['descripcion', 'codigo', 'reposicion'];

const validarConsultaStock = (query = {}) => {
  const { buscar = '', estado = 'todos', orden = 'descripcion' } = query;
  if (typeof buscar !== 'string' || buscar.length > 200) throw errorDeNegocio('La búsqueda debe ser texto de hasta 200 caracteres.');
  if (!ESTADOS.includes(estado)) throw errorDeNegocio('Estado de stock inválido. Use todos, disponible, reponer o sin_stock.');
  if (!ORDENES.includes(orden)) throw errorDeNegocio('Orden inválido. Use descripcion, codigo o reposicion.');
  return { buscar: buscar.trim().toLocaleLowerCase('es-AR'), estado, orden };
};
// SCRUM-164: si se conoce lo disponible (stock menos reservas de OT abiertas), el estado se mide con eso.
const estadoDeStock = (articulo) => {
  const disponible = articulo.stock_disponible ?? articulo.stock_actual;
  const actual = Number(disponible), minimo = Number(articulo.stock_minimo);
  if (actual <= 0) return 'sin_stock';
  return actual <= minimo ? 'reponer' : 'disponible';
};
const comparar = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'es', { sensitivity: 'base' });

// Consulta pura: nunca escribe cantidades ni otros atributos del artículo.
const consultarStock = (articulos, consulta) => {
  const encontrados = articulos.filter((r) => r.activo === true &&
    [r.codigo, r.descripcion, r.cuit_proveedor].some((v) => String(v ?? '').toLocaleLowerCase('es-AR').includes(consulta.buscar)))
    .map((r) => {
      const estado_stock = estadoDeStock(r);
      return { ...r, estado_stock, necesita_reposicion: estado_stock !== 'disponible' };
    });
  // El resumen responde a la búsqueda, antes del filtro de estado.
  const resumen = { total: encontrados.length, disponibles: 0, necesitan_reposicion: 0, sin_stock: 0 };
  for (const r of encontrados) {
    if (r.necesita_reposicion) resumen.necesitan_reposicion += 1;
    else resumen.disponibles += 1;
    if (r.estado_stock === 'sin_stock') resumen.sin_stock += 1;
  }
  const prioridad = { sin_stock: 0, reponer: 1, disponible: 2 };
  const data = encontrados.filter((r) => consulta.estado === 'todos' ||
    (consulta.estado === 'reponer' ? r.necesita_reposicion : r.estado_stock === consulta.estado));
  data.sort((a, b) => {
    if (consulta.orden === 'reposicion' && prioridad[a.estado_stock] !== prioridad[b.estado_stock]) return prioridad[a.estado_stock] - prioridad[b.estado_stock];
    if (consulta.orden === 'codigo') return comparar(a.codigo, b.codigo) || comparar(a.cuit_proveedor, b.cuit_proveedor);
    return comparar(a.descripcion, b.descripcion) || comparar(a.codigo, b.codigo) || comparar(a.cuit_proveedor, b.cuit_proveedor);
  });
  return { data, resumen, total_filtrados: data.length };
};
module.exports = { validarConsultaStock, estadoDeStock, consultarStock };
