
const express = require('express');
const router = express.Router();

const vehiculoRoutes = require('./vehiculoRoutes');
const clienteRoutes = require('./clienteRoutes');
const repuestoRoutes = require('./repuestoRoutes');
const repuestoGeneralRoutes = require('./repuestoGeneralRoutes');
const servicioRoutes = require('./servicioRoutes');
const proveedorRoutes = require('./proveedorRoutes');
const presupuestoRoutes = require('./presupuestoRoutes');
const ingresoRoutes = require('./ingresoRoutes');
const ordenTrabajoRoutes = require('./ordenTrabajoRoutes');
const authRoutes = require('./authRoutes');
const requerirSesion = require('../middlewares/requerirSesion');

// SCRUM-153: el inicio de sesión es público; todo lo demás requiere sesión de administrador.
router.use('/auth', authRoutes);
router.use(requerirSesion);

// Rutas de repuestos
router.use('/repuestos', repuestoRoutes);
router.use('/repuestos-generales', repuestoGeneralRoutes);

// Rutas de vehículos
router.use('/vehiculos', vehiculoRoutes);

// Rutas de servicios
router.use('/servicios', servicioRoutes);

// Rutas de clientes
router.use('/clientes', clienteRoutes);

// Rutas de proveedores
router.use('/proveedores', proveedorRoutes);

// Rutas de presupuestos
router.use('/presupuestos', presupuestoRoutes);

// Rutas de ingresos
router.use('/ingresos', ingresoRoutes);

// Rutas de órdenes de trabajo
router.use('/ordenes-trabajo', ordenTrabajoRoutes);

module.exports = router;
