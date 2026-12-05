const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RepuestoGeneral = sequelize.define('RepuestoGeneral', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
  nombre: { type: DataTypes.STRING, allowNull: false },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'repuestos_generales', timestamps: true });

module.exports = RepuestoGeneral;
