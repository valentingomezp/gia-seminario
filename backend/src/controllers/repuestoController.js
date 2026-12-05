const registro = require('../services/registroRepuestoService');
const RepuestoInsumo = require('../models/Repuesto_Insumo');
const precios = require('../services/preciosRepuestoService');
const { validarConsultaStock, consultarStock } = require('../services/consultaStockService');
const { reservasPorArticulo, conDisponibilidad, listarReservas } = require('../services/reservaStockService');

const identidad = (req) => ({
  codigo: req.params.codigo,
  cuit_proveedor: req.params.cuit_proveedor,
  activo: true,
});

// SCRUM-45: registrar. Una clave existente, aunque esté inactiva, no se vuelve a insertar.
const createRepuestoInsumo = async (req, res, next) => {
  try {
    const data = await registro.registrar(req.body);
    return res.status(201).json({ success: true, mensaje: 'Repuesto/Insumo registrado correctamente.', data });
  } catch (error) {
    if (error.statusCode === 409) return res.status(409).json({success:false,mensaje:error.message});
    return next(error);
  }
};

// Nuevo: catálogo para buscar y operar desde una sola pantalla.
const listarRepuestosInsumos = async (req, res, next) => {
  try {
    const consulta = validarConsultaStock(req.query);
    const articulos = await RepuestoInsumo.findAll({
      raw: true,
      where: { activo: true },
      order: [['descripcion', 'ASC'], ['codigo', 'ASC'], ['cuit_proveedor', 'ASC']],
    });
    // SCRUM-164: cada artículo informa también lo reservado por OT abiertas y lo disponible.
    const reservas = await reservasPorArticulo();
    return res.status(200).json({ success: true, ...consultarStock(articulos.map((a) => conDisponibilidad(a, reservas)), consulta) });
  } catch (error) {
    return next(error);
  }
};

const getRepuestoInsumo = async (req, res, next) => {
  try {
    const data = await RepuestoInsumo.findOne({ where: identidad(req) });
    if (!data) return res.status(404).json({ success: false, mensaje: 'Repuesto o insumo activo no encontrado.' });
    const reservas = await reservasPorArticulo([data]);
    return res.status(200).json({ success: true, data: conDisponibilidad(data, reservas) });
  } catch (error) {
    return next(error);
  }
};

const updateRepuestoInsumo = async (req, res, next) => {
  try {
    const repuesto = await precios.actualizarDatos(req.params, req.body || {});
    return res.status(200).json({ success: true, mensaje: 'Repuesto/Insumo actualizado correctamente.', data: repuesto });
  } catch (error) {
    return next(error);
  }
};

// SCRUM-47: baja LÓGICA. No se elimina la fila, preservando referencias históricas.
const deleteRepuestoInsumo = async (req, res, next) => {
  try {
    await precios.darDeBaja(req.params);
    return res.status(200).json({ success: true, mensaje: 'Repuesto/Insumo dado de baja correctamente.' });
  } catch (error) {
    return next(error);
  }
};

// SCRUM-164: OT abiertas que tienen reservado este artículo.
const reservasRepuestoInsumo = async (req, res, next) => {
  try {
    const data = await listarReservas({ codigo: req.params.codigo, cuit_proveedor: req.params.cuit_proveedor });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  reservasRepuestoInsumo,
  createRepuestoInsumo,
  listarRepuestosInsumos,
  getRepuestoInsumo,
  updateRepuestoInsumo,
  deleteRepuestoInsumo,
};
