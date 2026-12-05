const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// SCRUM-153: usuarios que pueden ingresar al sistema. Por ahora el único rol es administrador.
// La contraseña nunca se guarda en texto plano: password_hash usa scrypt con sal propia.
const Usuario = sequelize.define('Usuario', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  usuario: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: { name: 'unique_usuario_nombre', msg: 'Ya existe un usuario con ese nombre' },
    set(val) {
      this.setDataValue('usuario', typeof val === 'string' ? val.trim().toLowerCase() : val);
    },
    validate: {
      notEmpty: { msg: 'El usuario es obligatorio' },
      len: { args: [3, 50], msg: 'El usuario debe tener entre 3 y 50 caracteres' }
    }
  },
  nombre: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { notEmpty: { msg: 'El nombre es obligatorio' } }
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  rol: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'administrador'
  },
  activo: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  ultimo_acceso: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'usuarios',
  underscored: true
});

module.exports = Usuario;
