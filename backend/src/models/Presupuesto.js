const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Las FK (cliente, vehículo, estado) se crean desde las asociaciones en models/index.js
const Presupuesto = sequelize.define('Presupuesto', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  cliente_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { notNull: { msg: 'El cliente del presupuesto es obligatorio' } }
  },
  vehiculo_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { notNull: { msg: 'El vehículo del presupuesto es obligatorio' } }
  },
  estado_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { notNull: { msg: 'El estado del presupuesto es obligatorio' } }
  },
  motivo: {
    type: DataTypes.TEXT,
    allowNull: false,
    validate: {
      notNull: { msg: 'El motivo del ingreso es obligatorio' },
      notEmpty: { msg: 'El motivo del ingreso no puede estar vacío' }
    }
  },
  diagnostico: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  fecha_hora_inicio: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  fecha_vigencia: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // SCRUM-17: condiciones de entrada del vehículo (null en presupuestos generados sin ingreso previo)
  kilometraje: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      isInt: { msg: 'El kilometraje debe ser un número entero' },
      min: { args: [0], msg: 'El kilometraje no puede ser negativo' }
    }
  },
  nivel_combustible: {
    type: DataTypes.STRING(10),
    allowNull: true
  },
  estado_visual: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'presupuestos',
  underscored: true
});

module.exports = Presupuesto;
