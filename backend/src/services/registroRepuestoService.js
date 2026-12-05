const db = require('../config/database');
const Repuesto = require('../models/Repuesto_Insumo');
const { normalizarClasificacion, validarGrupoActivo } = require('./repuestoGeneralService');
const { errorDeNegocio } = require('../utils/precios');

const registrar = async datos => {
  const clasificacion = normalizarClasificacion(datos);
  const clave = { codigo:datos.codigo.trim(), cuit_proveedor:datos.cuit_proveedor.trim() };
  return db.transaction(async transaction => {
    // Mismo bloqueo que la edicion del grupo, antes de insertar el articulo.
    await validarGrupoActivo(clasificacion.repuesto_general_id, transaction);
    const existente = await Repuesto.findOne({where:clave,transaction});
    if (existente) throw errorDeNegocio(existente.activo
      ? 'Ya existe un repuesto con ese código y proveedor.'
      : 'El repuesto ya existe pero está dado de baja. No se puede registrar otra vez con la misma clave.',409);
    return Repuesto.create({
      ...clave, descripcion:datos.descripcion?.trim() || null,
      unidad_medida:datos.unidad_medida.trim(), es_fraccionable:datos.es_fraccionable,
      stock_actual:datos.stock_actual, stock_minimo:datos.stock_minimo,
      precio_costo_unidad:datos.precio_costo_unidad, precio_venta_unidad:datos.precio_venta_unidad,
      repuesto_general_id:clasificacion.repuesto_general_id ?? null, marca:clasificacion.marca ?? null,
      activo:true,
    },{transaction});
  });
};
module.exports = { registrar };
