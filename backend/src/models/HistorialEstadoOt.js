const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Trazabilidad de la OT. estado_anterior_id es null en la fila de generación.
const HistorialEstadoOt = sequelize.define('HistorialEstadoOt', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  orden_trabajo_id: { type: DataTypes.INTEGER, allowNull: false },
  estado_anterior_id: { type: DataTypes.INTEGER, allowNull: true },
  estado_nuevo_id: { type: DataTypes.INTEGER, allowNull: false },
  fecha_hora: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  observacion: { type: DataTypes.TEXT, allowNull: true }
}, {
  tableName: 'historial_estados_ot',
  underscored: true
});

module.exports = HistorialEstadoOt;
