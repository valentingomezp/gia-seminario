const { Vehiculo, Cliente } = require('../models');
const { obtenerFicha } = require('../services/fichaVehiculoService');

/**
 * Controlador para la lógica de negocio de vehículos
 */
const vehiculoController = {
  obtenerVehiculos: async (req, res, next) => {
    try {
      const vehiculos = await Vehiculo.findAll({
        where: { activo: true },
        attributes: ['id', 'patente', 'marca', 'modelo', 'anio'],
        order: [['patente', 'ASC']]
      });
      return res.status(200).json({ success: true, data: vehiculos });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Registra un nuevo vehículo asociado a un cliente
   * POST /api/vehiculos
   */
  registrarVehiculo: async (req, res, next) => {
    try {
      const { patente, marca, modelo, anio, color, documento } = req.body;

      // 1. Buscar al cliente por su DNI
      const cliente = await Cliente.findOne({ where: { documento, activo: true } });
      if (!cliente) {
        return res.status(404).json({
          success: false,
          mensaje: `No se puede registrar el vehículo: el cliente con DNI ${documento} no existe`
        });
      }

      // 2. Verificar que no exista otro vehículo con la misma patente
      const patenteNormalizada = patente.trim().toUpperCase();
      const vehiculoExistente = await Vehiculo.findOne({
        where: { patente: patenteNormalizada }
      });

      if (vehiculoExistente) {
        if (vehiculoExistente.activo) {
          return res.status(409).json({
            success: false,
            mensaje: `Ya existe un vehículo registrado con la patente '${patenteNormalizada}'`
          });
        }

        await vehiculoExistente.update({
          marca,
          modelo,
          anio: anio || null,
          color: color ? color.trim() : null,
          cliente_id: cliente.id,
          activo: true
        });

        const vehiculoReactivado = await Vehiculo.findByPk(vehiculoExistente.id, {
          include: [{
            model: Cliente,
            as: 'cliente',
            attributes: ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email']
          }]
        });

        return res.status(200).json({
          success: true,
          mensaje: 'Vehículo reactivado exitosamente',
          data: vehiculoReactivado
        });
      }

      // 3. Crear el vehículo asociado al cliente
      const nuevoVehiculo = await Vehiculo.create({
        patente: patenteNormalizada,
        marca,
        modelo,
        anio: anio || null,
        color: color ? color.trim() : null,
        cliente_id: cliente.id
      });

      // 4. Retornar el vehículo recién registrado junto con los datos del cliente asociado
      const vehiculoConCliente = await Vehiculo.findByPk(nuevoVehiculo.id, {
        include: [{
          model: Cliente,
          as: 'cliente',
          attributes: ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email']
        }]
      });

      return res.status(201).json({
        success: true,
        mensaje: 'Vehículo registrado exitosamente',
        data: vehiculoConCliente
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Modifica los datos de un vehículo existente
   * PUT /api/vehiculos/:id
   */
  modificarVehiculo: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { patente, marca, modelo, anio, color, documento } = req.body;

      // 1. Buscar el vehículo existente
      const vehiculo = await Vehiculo.findOne({ where: { id, activo: true } });
      if (!vehiculo) {
        return res.status(404).json({
          success: false,
          mensaje: 'No se puede modificar: el vehículo no existe.'
        });
      }

      // 2. Validar que la nueva patente no entre en conflicto con otro vehículo
      if (patente) {
        const patenteNormalizada = patente.trim().toUpperCase();
        if (patenteNormalizada !== vehiculo.patente) {
          const vehiculoExistente = await Vehiculo.findOne({
            where: { patente: patenteNormalizada }
          });

          if (vehiculoExistente) {
            return res.status(409).json({
              success: false,
              mensaje: `Ya existe otro vehículo registrado con la patente '${patenteNormalizada}'`
            });
          }
          vehiculo.patente = patenteNormalizada;
        }
      }

      // 3. Si se proporciona un nuevo documento de cliente, verificar que exista
      if (documento) {
        const clienteNuevo = await Cliente.findOne({ where: { documento, activo: true } });
        if (!clienteNuevo) {
          return res.status(404).json({
            success: false,
            mensaje: `No se encontró ningún cliente con el DNI ${documento} para asociar al vehículo`
          });
        }
        vehiculo.cliente_id = clienteNuevo.id;
      }

      // 4. Actualizar campos recibidos
      if (marca !== undefined) vehiculo.marca = marca;
      if (modelo !== undefined) vehiculo.modelo = modelo;
      if (anio !== undefined) vehiculo.anio = anio || null;
      if (color !== undefined) vehiculo.color = color ? color.trim() : null;

      // 5. Guardar los cambios
      await vehiculo.save();

      // 6. Obtener el vehículo actualizado junto con la relación del cliente
      const vehiculoActualizado = await Vehiculo.findByPk(vehiculo.id, {
        include: [{
          model: Cliente,
          as: 'cliente',
          attributes: ['id', 'nombre', 'apellido', 'documento', 'telefono', 'email']
        }]
      });

      return res.status(200).json({
        success: true,
        mensaje: 'Vehículo actualizado exitosamente',
        data: vehiculoActualizado
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Elimina un vehículo por su ID
   * DELETE /api/vehiculos/:id
   */
  eliminarVehiculo: async (req, res, next) => {
    try {
      const { id } = req.params;

      const vehiculo = await Vehiculo.findByPk(id);

      if (!vehiculo) {
        return res.status(404).json({
          success: false,
          mensaje: 'No se puede dar de baja: el vehículo no existe.'
        });
      }

      await vehiculo.update({ activo: false });

      return res.status(200).json({
        success: true,
        mensaje: 'Vehículo dado de baja correctamente.'
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Obtiene los vehículos pertenecientes a un cliente mediante su documento
   * GET /api/vehiculos/cliente/:documento
   */
  obtenerPorClienteDoc: async (req, res, next) => {
    try {
      const { documento } = req.params;

      const cliente = await Cliente.findOne({ where: { documento } });

      if (!cliente) {
        return res.status(404).json({
          success: false,
          mensaje: `No se encontró ningún cliente con el DNI ${documento}`
        });
      }

      const vehiculos = await Vehiculo.findAll({ where: { cliente_id: cliente.id, activo: true } });

      return res.status(200).json({
        success: true,
        data: vehiculos,
        cliente: { nombre: cliente.nombre, apellido: cliente.apellido }
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Obtiene la información de un vehículo y su dueño por patente
   * GET /api/vehiculos/patente/:patente
   */
  obtenerPorPatente: async (req, res, next) => {
    try {
      const { patente } = req.params;
      const patenteNormalizada = patente.trim().toUpperCase();

      const vehiculo = await Vehiculo.findOne({
        where: { patente: patenteNormalizada, activo: true },
        include: [{
          model: Cliente,
          as: 'cliente',
          attributes: ['nombre', 'apellido', 'documento', 'telefono', 'email']
        }]
      });

      if (!vehiculo) {
        return res.status(404).json({
          success: false,
          mensaje: `No se encontró ningún vehículo con el dominio/patente ${patenteNormalizada}`
        });
      }

      return res.status(200).json({
        success: true,
        data: vehiculo
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * SCRUM-44: ficha técnica e historial de servicios del vehículo
   * GET /api/vehiculos/patente/:patente/ficha
   */
  obtenerFicha: async (req, res, next) => {
    try {
      const ficha = await obtenerFicha(req.params.patente);
      return res.status(200).json({ success: true, data: ficha });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, mensaje: error.message });
      next(error);
    }
  }
};

module.exports = vehiculoController;