const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Documento central del taller: reúne cliente, vehículo, presupuesto aprobado, trabajos,
// repuestos consumidos e historial de estados. Las FK se crean desde models/index.js.
const OrdenTrabajo = sequelize.define('OrdenTrabajo', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  // Un presupuesto aprobado genera, como máximo, una OT.
  presupuesto_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: { name: 'unique_orden_trabajo_presupuesto' }
  },
  cliente_id: { type: DataTypes.INTEGER, allowNull: false },
  vehiculo_id: { type: DataTypes.INTEGER, allowNull: false },
  estado_id: { type: DataTypes.INTEGER, allowNull: false },
  observaciones: { type: DataTypes.TEXT, allowNull: true },
  fecha_generacion: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  // Primera vez que la OT pasa a En proceso.
  fecha_inicio_trabajo: { type: DataTypes.DATE, allowNull: true },
  // Fecha en que llegó a Finalizada o Cancelada.
  fecha_cierre: { type: DataTypes.DATE, allowNull: true },
  // Constancia explícita de la entrega conjunta con el cierre; históricos sin constancia: null.
  fecha_entrega: { type: DataTypes.DATE, allowNull: true },
  // true si al cancelar se devolvieron al stock los repuestos descontados al generarla.
  stock_devuelto: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, {
  tableName: 'ordenes_trabajo',
  underscored: true
});

module.exports = OrdenTrabajo;
