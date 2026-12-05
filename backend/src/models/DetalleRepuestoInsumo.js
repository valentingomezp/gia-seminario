const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Línea de repuesto/insumo de un presupuesto (snapshot de descripción y precio).
// El repuesto se identifica por (codigo, cuit_proveedor), igual que en la UI de Repuestos.
const DetalleRepuestoInsumo = sequelize.define('DetalleRepuestoInsumo', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  presupuesto_id: { type: DataTypes.INTEGER, allowNull: false },
  codigo_repuesto: { type: DataTypes.STRING(50), allowNull: false },
  cuit_proveedor: { type: DataTypes.STRING(20), allowNull: false },
  numero_item: { type: DataTypes.INTEGER, allowNull: false },
  descripcion: { type: DataTypes.STRING(255), allowNull: false },
  cantidad: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: { min: { args: [0.01], msg: 'La cantidad debe ser mayor a 0' } }
  },
  precio_unitario_historico: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false }
}, {
  tableName: 'detalle_repuestos_insumos',
  underscored: true,
  indexes: [
    { unique: true, name: 'unique_detalle_repuesto_item', fields: ['presupuesto_id', 'numero_item'] }
  ]
});

module.exports = DetalleRepuestoInsumo;
