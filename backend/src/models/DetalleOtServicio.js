const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Servicio a realizar en la OT. Copia de la línea del presupuesto aprobado.
const DetalleOtServicio = sequelize.define('DetalleOtServicio', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  orden_trabajo_id: { type: DataTypes.INTEGER, allowNull: false },
  servicio_id: { type: DataTypes.INTEGER, allowNull: false },
  numero_item: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(150), allowNull: false },
  cantidad: { type: DataTypes.INTEGER, allowNull: false },
  es_adicional: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  solicitud_id: { type: DataTypes.UUID, allowNull: true },
  precio_unitario_historico: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  recargo_descuento: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false }
}, {
  tableName: 'detalle_ot_servicios',
  underscored: true,
  indexes: [
    { unique: true, name: 'unique_ot_servicio_solicitud', fields: ['solicitud_id'] },
    { unique: true, name: 'unique_detalle_ot_servicio_item', fields: ['orden_trabajo_id', 'numero_item'] }
  ]
});

module.exports = DetalleOtServicio;
