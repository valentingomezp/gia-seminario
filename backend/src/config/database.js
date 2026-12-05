const { Sequelize } = require('sequelize');
const { cargarEntorno, opcionesBase } = require('./databaseOptions');

const sequelize = new Sequelize(opcionesBase(cargarEntorno()));

// MySQL guarda los booleanos como TINYINT(1). Los modelos ya los convierten, pero las consultas
// con raw: true o SQL directo recibirían 0/1. Acá se convierten siempre a true/false (como hacía
// PostgreSQL) y el resto de los tipos sigue pasando por la conversión normal de Sequelize.
const manager = sequelize.connectionManager;
const conversionSequelize = manager.constructor._typecast;
const convertir = function (field, next) {
  if (field.type === 'TINY' && field.length === 1) {
    const valor = field.string();
    return valor === null ? null : valor !== '0';
  }
  return conversionSequelize.call(manager, field, next);
};
manager.config.dialectOptions = { ...manager.config.dialectOptions, typeCast: convertir };

module.exports = sequelize;
