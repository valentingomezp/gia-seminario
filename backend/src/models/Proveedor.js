// backend/src/models/Proveedor.js
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Proveedor = sequelize.define('Proveedor', {
  cuit: {
    type: DataTypes.STRING(15),
    primaryKey: true,
    allowNull: false,
    validate: {
      notEmpty: { msg: 'El CUIT no puede estar vacío' }
    }
  },
  razon_social: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: {
      notEmpty: { msg: 'La razón social es obligatoria' }
    }
  },
  telefono: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: true,
    validate: {
      isEmail: { msg: 'El formato del correo electrónico no es válido' }
    }
  },
  direccion: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  activo: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'proveedores',
  underscored: true
});

module.exports = Proveedor;