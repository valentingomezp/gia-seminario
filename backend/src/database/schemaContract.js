// Contrato del esquema MySQL: qué tablas, columnas, claves y restricciones necesita el backend.
// Se arma a partir de los modelos de Sequelize, así no puede quedar desactualizado respecto del código,
// y se completa con las tablas técnicas que no tienen modelo (idempotencia y bloqueos).

// Tipo de Sequelize -> DATA_TYPE de information_schema en MySQL/MariaDB.
const tipoColumna = (tipo) => {
  const clave = tipo.key, opciones = tipo.options || {};
  switch (clave) {
    case 'STRING': return { tipo: 'varchar', largo: opciones.length || 255 };
    case 'CHAR': return { tipo: 'char', largo: opciones.length || 255 };
    case 'UUID': return { tipo: 'char', largo: 36 };
    case 'DECIMAL': return { tipo: 'decimal', precision: opciones.precision, escala: opciones.scale };
    case 'INTEGER': return { tipo: 'int' };
    case 'BIGINT': return { tipo: 'bigint' };
    case 'BOOLEAN': return { tipo: 'tinyint' };
    case 'TEXT': return { tipo: 'text' };
    case 'DATE': return { tipo: 'datetime' };
    case 'DATEONLY': return { tipo: 'date' };
    default: throw new Error('Tipo sin contrato de esquema: ' + clave);
  }
};

const esRestrictiva = (accion) => !accion || ['RESTRICT', 'NO ACTION'].includes(String(accion).toUpperCase());

const contratoDeModelo = (modelo) => {
  const atributos = Object.values(modelo.getAttributes());
  const unicas = [
    ...Object.values(modelo.uniqueKeys || {}).map((u) => u.fields),
    ...(modelo.options.indexes || []).filter((i) => i.unique).map((i) => i.fields.map((f) => (typeof f === 'string' ? f : f.name))),
  ];
  return {
    columnas: Object.fromEntries(atributos.map((a) => [a.field, {
      ...tipoColumna(a.type),
      obligatorio: a.allowNull === false || a.primaryKey === true,
      auto: a.autoIncrement === true,
      defecto: a.defaultValue,
    }])),
    primaria: atributos.filter((a) => a.primaryKey).map((a) => a.field),
    unicas,
    referencias: atributos.filter((a) => a.references).map((a) => ({
      columnas: [a.field],
      tabla: typeof a.references.model === 'string' ? a.references.model : a.references.model.tableName,
      claves: [a.references.key],
    })),
    checks: [],
  };
};

const obtenerContrato = () => {
  const { sequelize } = require('../models');
  require('../models/ConfiguracionPrecios');
  require('../models/HistorialPrecioRepuesto');
  const contrato = {};
  for (const modelo of Object.values(sequelize.models)) contrato[modelo.getTableName()] = contratoDeModelo(modelo);

  // Los artículos anteriores deben seguir siendo válidos sin clasificar.
  for (const campo of ['repuesto_general_id', 'marca']) contrato.repuestos_insumos.columnas[campo].nullable = true;
  contrato.repuestos_insumos.referencias.find((fk) => fk.columnas[0] === 'repuesto_general_id').restringir = true;

  const referenciaCompuesta = { columnas: ['codigo', 'cuit_proveedor'], tabla: 'repuestos_insumos', claves: ['codigo', 'cuit_proveedor'], restringir: true };
  contrato.historial_precios_repuestos.referencias.push(referenciaCompuesta);
  contrato.historial_precios_repuestos.checks = [
    { nombre: 'historial_precios_costo_check', expresion: 'costo_nuevo > 0' },
    { nombre: 'historial_precios_venta_check', expresion: 'venta_nueva >= costo_nuevo' },
  ];
  contrato.configuracion_precios.checks = [
    { nombre: 'configuracion_precios_id_check', expresion: 'id = 1' },
    { nombre: 'configuracion_precios_porcentaje_check', expresion: 'porcentaje_recargo >= 0' },
  ];
  contrato.solicitudes_incremento_stock = {
    columnas: {
      solicitud_id: { tipo: 'char', largo: 36, obligatorio: true },
      codigo: { tipo: 'varchar', largo: 255, obligatorio: true },
      cuit_proveedor: { tipo: 'varchar', largo: 255, obligatorio: true },
      cantidad: { tipo: 'decimal', precision: 10, escala: 2, obligatorio: true },
      stock_resultante: { tipo: 'decimal', precision: 10, escala: 2, obligatorio: true },
    },
    primaria: ['solicitud_id'], unicas: [], referencias: [referenciaCompuesta],
    checks: [
      { nombre: 'solicitud_stock_cantidad_check', expresion: 'cantidad > 0' },
      { nombre: 'solicitud_stock_resultante_check', expresion: 'stock_resultante >= 0' },
    ],
  };
  contrato.bloqueos_solicitud = {
    columnas: {
      id: { tipo: 'int', obligatorio: true },
      usos: { tipo: 'bigint', obligatorio: true },
    },
    primaria: ['id'], unicas: [], referencias: [], checks: [],
  };
  return contrato;
};

module.exports = { obtenerContrato, tipoColumna, esRestrictiva };
