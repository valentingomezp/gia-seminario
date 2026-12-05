const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

module.exports = sequelize.define('ConfiguracionPrecios', {
  id: { type: DataTypes.INTEGER, primaryKey: true },
  porcentaje_recargo: { type: DataTypes.DECIMAL(8, 2), allowNull: false, defaultValue: 0 },
}, { tableName: 'configuracion_precios', timestamps: false });
