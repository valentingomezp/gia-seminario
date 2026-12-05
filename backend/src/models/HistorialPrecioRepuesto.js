const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

module.exports = sequelize.define('HistorialPrecioRepuesto', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  codigo: { type: DataTypes.STRING, allowNull: false },
  cuit_proveedor: { type: DataTypes.STRING, allowNull: false },
  costo_anterior: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  costo_nuevo: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  venta_anterior: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  venta_nueva: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  fecha_actualizacion: { type: DataTypes.DATE, allowNull: false },
}, {
  tableName: 'historial_precios_repuestos', timestamps: false,
  indexes: [{ name: 'historial_precios_repuesto_fecha_idx', fields: ['codigo', 'cuit_proveedor', { name: 'fecha_actualizacion', order: 'DESC' }, { name: 'id', order: 'DESC' }] }],
});
