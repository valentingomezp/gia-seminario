const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Cliente = sequelize.define('Cliente', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  nombre: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: {
      notEmpty: {
        msg: 'El nombre del cliente no puede estar vacío'
      }
    }
  },
  apellido: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: {
      notEmpty: {
        msg: 'El apellido del cliente no puede estar vacío'
      }
    }
  },
  documento: {
    type: DataTypes.STRING(20),
    allowNull: true,
    unique: {
      name: 'unique_cliente_documento',
      msg: 'Ya existe un cliente con ese número de documento'
    }
  },
  telefono: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  email:{
    type: DataTypes.STRING(100),
    allowNull: true,
    validate: {
      isEmail: {
        msg: 'El formato del correo electrónico no es válido'
      }
    }
  },
  activo: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'clientes',
  underscored: true
});

module.exports = Cliente;

