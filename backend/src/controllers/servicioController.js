const { Servicio } = require('../models');

const servicioController = {
  // SCRUM-28: Registrar tipo de servicio
  registrarServicio: async (req, res, next) => {
    try {
      const { nombre, descripcion, precio_base } = req.body;

      if (!nombre || precio_base === undefined || precio_base === null) {
        return res.status(400).json({
          success: false,
          mensaje: 'El nombre y el precio base son obligatorios'
        });
      }

      if (Number(precio_base) < 0) {
        return res.status(400).json({
          success: false,
          mensaje: 'El precio base no puede ser negativo'
        });
      }

      // Validar si ya existe un servicio activo con ese nombre
      const servicioExistente = await Servicio.findOne({
        where: { nombre: nombre.trim(), activo: true }
      });

      if (servicioExistente) {
        return res.status(409).json({
          success: false,
          mensaje: 'Ya existe un servicio activo con este nombre'
        });
      }

      const nuevoServicio = await Servicio.create({
        nombre: nombre.trim(),
        descripcion,
        precio_base,
        activo: true
      });

      return res.status(201).json({
        success: true,
        mensaje: 'Servicio registrado exitosamente',
        data: nuevoServicio
      });
    } catch (error) {
      next(error);
    }
  },

  // SCRUM-31: Consultar lista de servicios y precios (solo activos)
  consultarServicios: async (req, res, next) => {
    try {
      const servicios = await Servicio.findAll({
        where: { activo: true },
        order: [['nombre', 'ASC']]
      });

      return res.status(200).json({
        success: true,
        data: servicios
      });
    } catch (error) {
      next(error);
    }
  },

  // Consultar servicio por ID (solo activo)
  consultarServicioPorId: async (req, res, next) => {
    try {
      const { id } = req.params;
      const servicio = await Servicio.findOne({
        where: { id, activo: true }
      });

      if (!servicio) {
        return res.status(404).json({
          success: false,
          mensaje: 'Servicio no encontrado o inactivo'
        });
      }

      return res.status(200).json({
        success: true,
        data: servicio
      });
    } catch (error) {
      next(error);
    }
  },

  // SCRUM-29: Modificar tipo de servicio
  modificarServicio: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { nombre, descripcion, precio_base } = req.body;

      const servicio = await Servicio.findOne({
        where: { id, activo: true }
      });

      if (!servicio) {
        return res.status(404).json({
          success: false,
          mensaje: 'Servicio no encontrado'
        });
      }

      if (precio_base !== undefined && Number(precio_base) < 0) {
        return res.status(400).json({
          success: false,
          mensaje: 'El precio base no puede ser negativo'
        });
      }

      // Si cambian el nombre, verificar que no colisione con otro existente activo
      if (nombre && nombre.trim().toLowerCase() !== servicio.nombre.toLowerCase()) {
        const servicioConMismoNombre = await Servicio.findOne({
          where: { nombre: nombre.trim(), activo: true }
        });
        if (servicioConMismoNombre) {
          return res.status(409).json({
            success: false,
            mensaje: 'Ya existe otro servicio activo con este nombre'
          });
        }
      }

      await servicio.update({
        ...(nombre && { nombre: nombre.trim() }),
        ...(descripcion !== undefined && { descripcion }),
        ...(precio_base !== undefined && { precio_base })
      });

      return res.status(200).json({
        success: true,
        mensaje: 'Servicio actualizado exitosamente',
        data: servicio
      });
    } catch (error) {
      next(error);
    }
  },

  // SCRUM-30: Registrar baja del servicio (baja lógica)
  bajaServicio: async (req, res, next) => {
    try {
      const { id } = req.params;

      const servicio = await Servicio.findOne({
        where: { id, activo: true }
      });

      if (!servicio) {
        return res.status(404).json({
          success: false,
          mensaje: 'Servicio no encontrado o ya dado de baja'
        });
      }

      await servicio.update({ activo: false });

      return res.status(200).json({
        success: true,
        mensaje: 'Baja de servicio registrada correctamente'
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = servicioController;