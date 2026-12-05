const { Sequelize } = require('sequelize');
const { cargarEntorno, opcionesBase } = require('./databaseOptions');
module.exports = new Sequelize(opcionesBase(cargarEntorno()));
