const sequelize = require('../config/database');
const Repuesto = require('../models/Repuesto_Insumo');
const Historial = require('../models/HistorialPrecioRepuesto');
const Configuracion = require('../models/ConfiguracionPrecios');
const { validarDatosModificados, CAMPOS_EDITABLES } = require('../middlewares/validarRepuesto');
const { errorDeNegocio, validarPrecios, validarRecargo, centavos } = require('../utils/precios');

const conRepuestoBloqueado = (clave, operacion) => sequelize.transaction(async (transaction) => {
  const repuesto = await Repuesto.findOne({
    where: { codigo: clave.codigo, cuit_proveedor: clave.cuit_proveedor, activo: true },
    transaction, lock: transaction.LOCK.UPDATE,
  });
  if (!repuesto) throw errorDeNegocio('Repuesto o insumo activo no encontrado.', 404);
  return operacion(repuesto, transaction);
});

const actualizarPrecios = (clave, datos) => conRepuestoBloqueado(clave, async (repuesto, transaction) => {
  if (datos.confirmado !== true) throw errorDeNegocio('Debe confirmar explícitamente la actualización de precios.');
  const campos = ['precio_costo_unidad', 'precio_venta_unidad'];
  if (!campos.some((campo) => Object.hasOwn(datos, campo))) throw errorDeNegocio('Ingrese al menos un precio.');
  const costo = Object.hasOwn(datos, campos[0]) ? datos[campos[0]] : Number(repuesto[campos[0]]);
  const venta = Object.hasOwn(datos, campos[1]) ? datos[campos[1]] : Number(repuesto[campos[1]]);
  validarPrecios(costo, venta);

  // Compara el par que el encargado revisó para evitar sobrescribir otra confirmación.
  if (datos.precios_anteriores && campos.some((campo) =>
    Number(datos.precios_anteriores[campo]) !== Number(repuesto[campo]))) {
    throw errorDeNegocio('Los precios cambiaron durante la edición. Cierre y vuelva a abrir la actualización.', 409);
  }
  if (centavos(costo) === centavos(repuesto[campos[0]]) && centavos(venta) === centavos(repuesto[campos[1]])) {
    return { data: repuesto, cambiado: false };
  }
  const fecha = new Date();
  await Historial.create({
    codigo: repuesto.codigo, cuit_proveedor: repuesto.cuit_proveedor,
    costo_anterior: repuesto[campos[0]], costo_nuevo: costo,
    venta_anterior: repuesto[campos[1]], venta_nueva: venta,
    fecha_actualizacion: fecha,
  }, { transaction });
  await repuesto.update({ precio_costo_unidad: costo, precio_venta_unidad: venta, fecha_actualizacion_precios: fecha }, { transaction });
  return { data: repuesto, cambiado: true };
});

const actualizarDatos = (clave, datos) => conRepuestoBloqueado(clave, async (repuesto, transaction) => {
  const errores = validarDatosModificados(datos, repuesto);
  if (errores.length) throw errorDeNegocio(errores.join(' '));
  const cambios = Object.fromEntries(CAMPOS_EDITABLES.filter((campo) => Object.hasOwn(datos, campo)).map((campo) => [campo, datos[campo]]));
  for (const campo of ['descripcion', 'unidad_medida']) if (typeof cambios[campo] === 'string') cambios[campo] = cambios[campo].trim();
  await repuesto.update(cambios, { transaction });
  return repuesto;
});

const darDeBaja = (clave) => conRepuestoBloqueado(clave, (repuesto, transaction) => repuesto.update({ activo: false }, { transaction }));

const consultarConfiguracion = async () => {
  const configuracion = await Configuracion.findByPk(1);
  if (!configuracion) throw errorDeNegocio('Falta aplicar la migración de configuración de precios SCRUM-49.', 503);
  return configuracion;
};

const guardarRecargo = async (datos) => {
  if (datos.confirmado !== true) throw errorDeNegocio('Debe confirmar explícitamente el cambio de recargo.');
  validarRecargo(datos.porcentaje_recargo);
  const configuracion = await consultarConfiguracion();
  return configuracion.update({ porcentaje_recargo: datos.porcentaje_recargo });
};

module.exports = { actualizarPrecios, actualizarDatos, darDeBaja, consultarConfiguracion, guardarRecargo };
