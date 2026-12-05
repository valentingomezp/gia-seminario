const { Cliente } = require('../models');

/*
Crea un nuevo cliente en la base de datos.
*/

const createCliente = async (req, res) => {
  try {
    const { documento, nombre, apellido, telefono, email } = req.body;

    // 1. Validar que se introduzcan todos los campos obligatorios
    if (!documento || !nombre || !apellido || !telefono || !email) {
      return res.status(400).json({ 
        mensaje: 'Todos los campos (documento, nombre, apellido, telefono, email) son obligatorios' 
      });
    }

    // 2. Evaluar si el cliente ya existe usando su documento
    const clienteExistente = await Cliente.findOne({ where: { documento } });
    
    if (clienteExistente) {
      if (!clienteExistente.activo) {
        await clienteExistente.update({
          nombre,
          apellido,
          telefono,
          email,
          activo: true,
        });

        return res.status(200).json({
          mensaje: 'Cliente reactivado correctamente',
          cliente: clienteExistente,
        });
      }

      return res.status(409).json({ 
        mensaje: 'Ya existe un cliente registrado con ese documento' 
      });
    }

    // 3. Creación del cliente si pasa las validaciones 
    const cliente = await Cliente.create({
      documento,
      nombre,
      apellido,
      telefono,
      email,
    });

    return res.status(201).json({
      mensaje: 'Cliente creado correctamente',
      cliente,
    });
  } catch (error) {
    console.error('Error en createCliente:', error);
    return res.status(500).json({
      mensaje: 'Error interno al crear el cliente',
      error: error.message,
    });
  }
};

/*
Consulta y lista todos los clientes activos del sistema (SCRUM-39).
*/
const getClientes = async (req, res) => {
  try {
    const clientes = await Cliente.findAll({
      where: {
        activo: true,
      },
      order: [['apellido', 'ASC'], ['nombre', 'ASC']],
    });

    return res.status(200).json(clientes);
  } catch (error) {
    console.error('Error en getClientes:', error);
    return res.status(500).json({
      mensaje: 'Error interno al consultar los clientes',
      error: error.message,
    });
  }
};

/*
Consulta un cliente específico por su documento (SCRUM-39).
*/
const getClienteByDoc = async (req, res) => {
  try {
    const { documento } = req.params;

    const cliente = await Cliente.findOne({
      where: {
        documento,
        activo: true,
      },
    });

    if (!cliente) {
      return res.status(404).json({
        mensaje: 'Cliente no encontrado o dado de baja',
      });
    }

    return res.status(200).json(cliente);
  } catch (error) {
    console.error('Error en getClienteByDoc:', error);
    return res.status(500).json({
      mensaje: 'Error interno al consultar el cliente',
      error: error.message,
    });
  }
};
/*
Modifica los datos de un cliente existente.
Busca al cliente por su clave primaria compuesta (nroDoc)
y actualiza únicamente los campos enviados en el body.
*/

const updateCliente = async (req, res) => {
  try {
    const { documento } = req.params;

    const cliente = await Cliente.findOne({ where: { documento } });

    if (!cliente) {
      return res.status(404).json({ mensaje: 'Cliente no encontrado' });
    }

    const { nombre, apellido, telefono, email } = req.body;

    await cliente.update({
      ...(nombre !== undefined && { nombre }),
      ...(apellido !== undefined && { apellido }),
      ...(telefono !== undefined && { telefono }),
      ...(email !== undefined && { email }),
    });

    return res.status(200).json({
      mensaje: 'Cliente actualizado correctamente',
      cliente,
    });
  } catch (error) {
    console.error('Error en updateCliente:', error);
    return res.status(500).json({
      mensaje: 'Error interno al actualizar el cliente',
      error: error.message,
    });
  }
};

const deleteCliente = async (req, res) => {
  try {
    const { documento } = req.params;

    const cliente = await Cliente.findOne({ where: { documento } });

    if (!cliente) {
      return res.status(404).json({ mensaje: 'Cliente no encontrado' });
    }

    await cliente.update({ activo: false });

    return res.status(200).json({
      mensaje: 'Cliente dado de baja correctamente',
      cliente,
    });
  } catch (error) {
    console.error('Error en deleteCliente:', error);
    return res.status(500).json({
      mensaje: 'Error interno al dar de baja el cliente',
      error: error.message,
    });
  }
};

module.exports = {
  createCliente,
  getClientes,
  getClienteByDoc,
  updateCliente,
  deleteCliente,
};