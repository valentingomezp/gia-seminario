const tipoColumna = (tipo) => {
  const sql = tipo.toString();
  if (/^VARCHAR\((\d+)\)$/.test(sql)) return { tipo: 'character varying', largo: Number(sql.match(/\d+/)[0]) };
  if (/^DECIMAL\((\d+),(\d+)\)$/.test(sql)) { const [, precision, escala] = sql.match(/\((\d+),(\d+)\)/); return { tipo: 'numeric', precision: Number(precision), escala: Number(escala) }; }
  const tipos = { INTEGER: 'integer', BIGINT: 'bigint', BOOLEAN: 'boolean', TEXT: 'text', UUID: 'uuid', 'TIMESTAMP WITH TIME ZONE': 'timestamp with time zone' };
  if (!tipos[sql]) throw new Error('Tipo sin contrato de esquema: ' + sql);
  return { tipo: tipos[sql] };
};
const obtenerContrato = () => {
  const { Cliente, Proveedor, Servicio, Vehiculo, RepuestoInsumo, RepuestoGeneral } = require('../models');
  const Configuracion = require('../models/ConfiguracionPrecios');
  const Historial = require('../models/HistorialPrecioRepuesto');
  const contrato = {};
  for (const modelo of [Cliente, Proveedor, Servicio, Vehiculo, RepuestoInsumo, RepuestoGeneral, Configuracion, Historial]) {
    const atributos = Object.values(modelo.getAttributes());
    contrato[modelo.getTableName()] = {
      columnas: Object.fromEntries(atributos.map(a => [a.field, { ...tipoColumna(a.type), obligatorio: a.allowNull === false || a.primaryKey === true, auto: a.autoIncrement === true, defecto: a.defaultValue }])),
      primaria: atributos.filter(a => a.primaryKey).map(a => a.field),
      unicas: atributos.filter(a => a.unique).map(a => [a.field]),
      referencias: atributos.filter(a => a.references).map(a => ({ columnas: [a.field], tabla: a.references.model, claves: [a.references.key] })),
      checks: [],
    };
  }
  // Los artículos anteriores deben seguir siendo válidos sin clasificar.
  for (const campo of ['repuesto_general_id', 'marca']) contrato.repuestos_insumos.columnas[campo].nullable = true;
  contrato.repuestos_insumos.referencias.find(fk => fk.columnas[0] === 'repuesto_general_id').restringir = true;
  const referenciaCompuesta = { columnas: ['codigo', 'cuit_proveedor'], tabla: 'repuestos_insumos', claves: ['codigo', 'cuit_proveedor'], restringir: true };
  contrato.historial_precios_repuestos.referencias.push(referenciaCompuesta);
  contrato.historial_precios_repuestos.checks = ['costo_nuevo > 0', 'venta_nueva >= costo_nuevo'];
  contrato.configuracion_precios.checks = ['id = 1', 'porcentaje_recargo >= 0'];
  contrato.solicitudes_incremento_stock = {
    columnas: {
      solicitud_id: { tipo: 'uuid', obligatorio: true },
      codigo: { tipo: 'character varying', largo: 255, obligatorio: true },
      cuit_proveedor: { tipo: 'character varying', largo: 255, obligatorio: true },
      cantidad: { tipo: 'numeric', precision: 10, escala: 2, obligatorio: true },
      stock_resultante: { tipo: 'numeric', precision: 10, escala: 2, obligatorio: true },
    },
    primaria: ['solicitud_id'], unicas: [], referencias: [referenciaCompuesta],
    checks: ['cantidad > 0', 'stock_resultante >= 0'],
  };
  return contrato;
};
module.exports = { obtenerContrato, tipoColumna };
