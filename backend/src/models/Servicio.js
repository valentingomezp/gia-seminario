const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Servicio = sequelize.define('Servicio', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  nombre: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: {
      name: 'unique_servicio_nombre',
      msg: 'Ya existe un servicio registrado con este nombre'
    },
    set(val) {
      if (typeof val === 'string') {
        this.setDataValue('nombre', val.trim());
      } else {
        this.setDataValue('nombre', val);
      }
    },
    validate: {
      notNull: {
        msg: 'El nombre del servicio es obligatorio'
      },
      notEmpty: {
        msg: 'El nombre del servicio no puede estar vacío'
      },
      len: {
        args: [2, 100],
        msg: 'El nombre debe tener entre 2 y 100 caracteres'
      }
    }
  },
  descripcion: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  precio_base: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El precio base es obligatorio'
      },
      isDecimal: {
        msg: 'El precio base debe ser un número decimal válido'
      },
      min: {
        args: [0],
        msg: 'El precio base no puede ser negativo'
      }
    }
  },
  activo: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'servicios',
  underscored: true
});

module.exports = Servicio;