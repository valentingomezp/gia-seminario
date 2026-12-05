const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// SCRUM-158: registro de cada correo enviado a un cliente (presupuesto o aviso de retiro).
// Sirve para mostrar si ya se envió y evitar reenvíos por error.
const EnvioCorreo = sequelize.define('EnvioCorreo', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  // 'presupuesto' | 'aviso_retiro'
  tipo: { type: DataTypes.STRING(30), allowNull: false },
  // id del presupuesto o de la orden de trabajo
  referencia_id: { type: DataTypes.INTEGER, allowNull: false },
  destinatario: { type: DataTypes.STRING(255), allowNull: false },
  // 'real' (casilla del taller) | 'prueba' (Ethereal, no llega al cliente)
  modo: { type: DataTypes.STRING(10), allowNull: false },
  fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'envios_correo',
  underscored: true,
  timestamps: false,
  indexes: [{ name: 'envios_correo_referencia_idx', fields: ['tipo', 'referencia_id'] }]
});

module.exports = EnvioCorreo;
