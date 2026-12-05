
const sequelize = require('../config/database');
const Cliente = require('./Cliente');
const Vehiculo = require('./Vehiculo');
const Proveedor = require('./Proveedor');
const Servicio = require('./Servicio');
const RepuestoInsumo = require('./Repuesto_Insumo');
const RepuestoGeneral = require('./RepuestoGeneral');
const Estado = require('./Estado');
const Presupuesto = require('./Presupuesto');
const DetalleServicio = require('./DetalleServicio');
const DetalleRepuestoInsumo = require('./DetalleRepuestoInsumo');
const OrdenTrabajo = require('./OrdenTrabajo');
const DetalleOtServicio = require('./DetalleOtServicio');
const DetalleOtRepuesto = require('./DetalleOtRepuesto');
const HistorialEstadoOt = require('./HistorialEstadoOt');
const Usuario = require('./Usuario');
const EnvioCorreo = require('./EnvioCorreo');

// Relaciones Cliente y Vehículo
Cliente.hasMany(Vehiculo, {
  foreignKey: 'cliente_id',
  as: 'vehiculos',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

Vehiculo.belongsTo(Cliente, {
  foreignKey: 'cliente_id',
  as: 'cliente',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

// Relaciones Proveedor y RepuestoInsumo
Proveedor.hasMany(RepuestoInsumo, {
  foreignKey: 'cuit_proveedor',
  sourceKey: 'cuit',
  as: 'repuestos',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

RepuestoInsumo.belongsTo(Proveedor, {
  foreignKey: 'cuit_proveedor',
  targetKey: 'cuit',
  as: 'proveedor',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

// Relaciones RepuestoGeneral y RepuestoInsumo
RepuestoGeneral.hasMany(RepuestoInsumo, {
  foreignKey: 'repuesto_general_id',
  as: 'variantes',
  onDelete: 'RESTRICT',
  onUpdate: 'RESTRICT'
});

RepuestoInsumo.belongsTo(RepuestoGeneral, {
  foreignKey: 'repuesto_general_id',
  as: 'repuesto_general',
  onDelete: 'RESTRICT',
  onUpdate: 'RESTRICT'
});

// Relaciones Presupuesto con Cliente, Vehículo y Estado
// RESTRICT: no se borra físicamente un registro con presupuestos asociados
Cliente.hasMany(Presupuesto, {
  foreignKey: 'cliente_id',
  as: 'presupuestos',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

Presupuesto.belongsTo(Cliente, {
  foreignKey: 'cliente_id',
  as: 'cliente',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

Vehiculo.hasMany(Presupuesto, {
  foreignKey: 'vehiculo_id',
  as: 'presupuestos',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

Presupuesto.belongsTo(Vehiculo, {
  foreignKey: 'vehiculo_id',
  as: 'vehiculo',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

Estado.hasMany(Presupuesto, {
  foreignKey: 'estado_id',
  as: 'presupuestos',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

Presupuesto.belongsTo(Estado, {
  foreignKey: 'estado_id',
  as: 'estado',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

// Relaciones DetalleServicio con Presupuesto y Servicio
Presupuesto.hasMany(DetalleServicio, {
  foreignKey: 'presupuesto_id',
  as: 'detalleServicios',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

DetalleServicio.belongsTo(Presupuesto, {
  foreignKey: 'presupuesto_id',
  as: 'presupuesto',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

Servicio.hasMany(DetalleServicio, {
  foreignKey: 'servicio_id',
  as: 'detallesPresupuesto',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

DetalleServicio.belongsTo(Servicio, {
  foreignKey: 'servicio_id',
  as: 'servicio',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE'
});

// Relaciones DetalleRepuestoInsumo con Presupuesto
// Sin FK compuesta hacia RepuestoInsumo: se guarda una copia de los datos del artículo
Presupuesto.hasMany(DetalleRepuestoInsumo, {
  foreignKey: 'presupuesto_id',
  as: 'detalleRepuestos',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

DetalleRepuestoInsumo.belongsTo(Presupuesto, {
  foreignKey: 'presupuesto_id',
  as: 'presupuesto',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE'
});

// Relaciones de la Orden de Trabajo (RESTRICT: la OT conserva su trazabilidad)
const fkRestringida = (foreignKey, as) => ({ foreignKey, as, onDelete: 'RESTRICT', onUpdate: 'CASCADE' });

Presupuesto.hasOne(OrdenTrabajo, fkRestringida('presupuesto_id', 'ordenTrabajo'));
OrdenTrabajo.belongsTo(Presupuesto, fkRestringida('presupuesto_id', 'presupuesto'));

Cliente.hasMany(OrdenTrabajo, fkRestringida('cliente_id', 'ordenesTrabajo'));
OrdenTrabajo.belongsTo(Cliente, fkRestringida('cliente_id', 'cliente'));

Vehiculo.hasMany(OrdenTrabajo, fkRestringida('vehiculo_id', 'ordenesTrabajo'));
OrdenTrabajo.belongsTo(Vehiculo, fkRestringida('vehiculo_id', 'vehiculo'));

Estado.hasMany(OrdenTrabajo, fkRestringida('estado_id', 'ordenesTrabajo'));
OrdenTrabajo.belongsTo(Estado, fkRestringida('estado_id', 'estado'));

OrdenTrabajo.hasMany(DetalleOtServicio, fkRestringida('orden_trabajo_id', 'servicios'));
DetalleOtServicio.belongsTo(OrdenTrabajo, fkRestringida('orden_trabajo_id', 'ordenTrabajo'));
Servicio.hasMany(DetalleOtServicio, fkRestringida('servicio_id', 'detallesOrdenTrabajo'));
DetalleOtServicio.belongsTo(Servicio, fkRestringida('servicio_id', 'servicio'));

// Sin FK compuesta hacia RepuestoInsumo, igual que DetalleRepuestoInsumo: la línea guarda su copia
OrdenTrabajo.hasMany(DetalleOtRepuesto, fkRestringida('orden_trabajo_id', 'repuestos'));
DetalleOtRepuesto.belongsTo(OrdenTrabajo, fkRestringida('orden_trabajo_id', 'ordenTrabajo'));

OrdenTrabajo.hasMany(HistorialEstadoOt, fkRestringida('orden_trabajo_id', 'historial'));
HistorialEstadoOt.belongsTo(OrdenTrabajo, fkRestringida('orden_trabajo_id', 'ordenTrabajo'));
HistorialEstadoOt.belongsTo(Estado, fkRestringida('estado_anterior_id', 'estadoAnterior'));
HistorialEstadoOt.belongsTo(Estado, fkRestringida('estado_nuevo_id', 'estadoNuevo'));

module.exports = {
  sequelize,
  Cliente,
  Vehiculo,
  Proveedor,
  Servicio,
  RepuestoInsumo,
  RepuestoGeneral,
  Estado,
  Presupuesto,
  DetalleServicio,
  DetalleRepuestoInsumo,
  OrdenTrabajo,
  DetalleOtServicio,
  DetalleOtRepuesto,
  HistorialEstadoOt,
  Usuario,
  EnvioCorreo
};
