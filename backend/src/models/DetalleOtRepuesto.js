const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Repuesto/insumo de la OT: el cierre aplica los descuentos pendientes por línea.
const DetalleOtRepuesto = sequelize.define('DetalleOtRepuesto', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  orden_trabajo_id: { type: DataTypes.INTEGER, allowNull: false },
  codigo_repuesto: { type: DataTypes.STRING(255), allowNull: false },
  cuit_proveedor: { type: DataTypes.STRING(255), allowNull: false },
  numero_item: { type: DataTypes.INTEGER, allowNull: false },
  descripcion: { type: DataTypes.STRING(255), allowNull: false },
  cantidad: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  stock_descontado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  es_adicional: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  solicitud_id: { type: DataTypes.UUID, allowNull: true },
  precio_unitario_historico: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false }
}, {
  tableName: 'detalle_ot_repuestos',
  underscored: true,
  indexes: [
    { unique: true, name: 'unique_ot_repuesto_solicitud', fields: ['solicitud_id'] },
    { unique: true, name: 'unique_detalle_ot_repuesto_item', fields: ['orden_trabajo_id', 'numero_item'] }
  ]
});

module.exports = DetalleOtRepuesto;
