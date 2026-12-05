const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Línea de servicio de un presupuesto. Guarda un "snapshot" del nombre y del precio
// para que cambios posteriores en el catálogo no alteren presupuestos ya emitidos.
const DetalleServicio = sequelize.define('DetalleServicio', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  presupuesto_id: { type: DataTypes.INTEGER, allowNull: false },
  servicio_id: { type: DataTypes.INTEGER, allowNull: false },
  numero_item: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(150), allowNull: false },
  cantidad: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: { args: [1], msg: 'La cantidad debe ser mayor a 0' } }
  },
  precio_unitario_historico: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  // Porcentaje: positivo = recargo, negativo = descuento
  recargo_descuento: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false }
}, {
  tableName: 'detalle_servicios',
  underscored: true,
  indexes: [
    { unique: true, name: 'unique_detalle_servicio_item', fields: ['presupuesto_id', 'numero_item'] }
  ]
});

module.exports = DetalleServicio;
