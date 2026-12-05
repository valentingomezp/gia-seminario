// backend/src/controllers/proveedorController.js
const { Proveedor } = require('../models');

const proveedorController = {
  // Listar proveedores activos (para la grilla de la pantalla de Proveedores)
  listarProveedores: async (req, res, next) => {
    try {
      const proveedores = await Proveedor.findAll({ where: { activo: true }, order: [['razon_social', 'ASC']] });
      return res.status(200).json({ success: true, data: proveedores });
    } catch (error) {
      next(error);
    }
  },

  // Registrar Proveedor
  registrarProveedor: async (req, res, next) => {
    try {
      const { cuit, razon_social, telefono, email, direccion } = req.body;

      const proveedorExistente = await Proveedor.findByPk(cuit);
      if (proveedorExistente) {
        return res.status(409).json({ success: false, mensaje: 'Ya existe un proveedor con este CUIT' });
      }

      const nuevoProveedor = await Proveedor.create({ cuit, razon_social, telefono, email, direccion });
      
      return res.status(201).json({ success: true, mensaje: 'Proveedor registrado exitosamente', data: nuevoProveedor });
    } catch (error) {
      next(error);
    }
  },

  // Consultar Proveedor por CUIT (Solo activos)
  consultarProveedor: async (req, res, next) => {
    try {
      const { cuit } = req.params;
      const proveedor = await Proveedor.findOne({ where: { cuit, activo: true } });

      if (!proveedor) {
        return res.status(404).json({ success: false, mensaje: 'Proveedor no encontrado o inactivo' });
      }

      return res.status(200).json({ success: true, data: proveedor });
    } catch (error) {
      next(error);
    }
  },

  // Modificar Datos del Proveedor
  modificarProveedor: async (req, res, next) => {
    try {
      const { cuit } = req.params;
      const { razon_social, telefono, email, direccion } = req.body;

      const proveedor = await Proveedor.findOne({ where: { cuit, activo: true } });
      if (!proveedor) {
        return res.status(404).json({ success: false, mensaje: 'Proveedor no encontrado' });
      }

      await proveedor.update({
        ...(razon_social && { razon_social }),
        ...(telefono && { telefono }),
        ...(email && { email }),
        ...(direccion && { direccion })
      });

      return res.status(200).json({ success: true, mensaje: 'Proveedor actualizado', data: proveedor });
    } catch (error) {
      next(error);
    }
  },

  // Registrar Baja del Proveedor (Baja Lógica)
  bajaProveedor: async (req, res, next) => {
    try {
      const { cuit } = req.params;

      const proveedor = await Proveedor.findOne({ where: { cuit, activo: true } });
      if (!proveedor) {
        return res.status(404).json({ success: false, mensaje: 'Proveedor no encontrado o ya dado de baja' });
      }

      await proveedor.update({ activo: false });

      return res.status(200).json({ success: true, mensaje: 'Baja de proveedor registrada correctamente' });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = proveedorController;