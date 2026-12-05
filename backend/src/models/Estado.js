const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Estado = sequelize.define('Estado', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  nombre: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      notNull: { msg: 'El nombre del estado es obligatorio' },
      notEmpty: { msg: 'El nombre del estado no puede estar vacío' }
    }
  },
  ambito: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      notNull: { msg: 'El ámbito del estado es obligatorio' },
      notEmpty: { msg: 'El ámbito del estado no puede estar vacío' }
    }
  },
  descripcion: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  tableName: 'estados',
  underscored: true,
  indexes: [
    { unique: true, name: 'unique_estado_nombre_ambito', fields: ['nombre', 'ambito'] }
  ]
});

/**
 * Devuelve el estado (lo crea si todavía no existe en el catálogo).
 * Evita depender de un seed previo para que el módulo funcione desde el primer uso.
 */
Estado.obtenerPorNombre = async (nombre, ambito, options = {}) => {
  const [estado] = await Estado.findOrCreate({
    where: { nombre, ambito },
    defaults: { descripcion: nombre },
    ...options
  });
  return estado;
};

module.exports = Estado;
