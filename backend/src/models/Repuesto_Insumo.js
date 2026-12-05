const { DataTypes } = require('sequelize');
const sequelize = require('../config/database'); 

const RepuestoInsumo = sequelize.define('RepuestoInsumo', {
  codigo: {
    type: DataTypes.STRING, 
    primaryKey: true,
    allowNull: false
  },
  cuit_proveedor: {
    type: DataTypes.STRING, 
    primaryKey: true,
    allowNull: false,
    // Definición de la Foreign Key (FK) a la tabla Proveedores
    references: {
      model: 'proveedores', // Nombre de la tabla a la que referencia
      key: 'cuit'
    }
  },
  repuesto_general_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'repuestos_generales', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  },
  marca: { type: DataTypes.STRING, allowNull: true },
  descripcion: {
    type: DataTypes.STRING,
    allowNull: true
  },
  es_fraccionable: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  unidad_medida: {
    type: DataTypes.STRING, 
    allowNull: false
  },
  stock_actual: {
    type: DataTypes.DECIMAL(10, 2), // Permite decimales por si es fraccionable
    allowNull: false,
    defaultValue: 0
  },
  stock_minimo: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  precio_costo_unidad: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  precio_venta_unidad: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  fecha_actualizacion_precios: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  // Baja lógica: mantener el registro en la BD para preservar el historial.
  activo: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'repuestos_insumos',
  timestamps: true, // Sequelize agregará automáticamente createdAt y updatedAt
});

module.exports = RepuestoInsumo;
